import { Test, TestingModule } from "@nestjs/testing";
import { INestApplication } from "@nestjs/common";
import { GenericContainer, StartedTestContainer, Wait } from "testcontainers";
import { AppModule } from "../src/app.module";
import { EnvKey } from "../src/config/env.enum";
import { describe, beforeAll, afterAll, it, expect, vi } from "vitest";
import {
  Transport,
  MicroserviceOptions,
  ClientProxy,
  ClientProxyFactory,
} from "@nestjs/microservices";
import { REDIS_CLIENT } from "../src/redis/redis.module";
import { FCMTokensService } from "../src/fcm-tokens/fcm-tokens.service";
import { getModelToken } from "@nestjs/mongoose";
import { UserNotifications } from "../src/notifications/schemas/user-notifications.schema";
import { Model } from "mongoose";
import request from "supertest";
import { ValidationPipe } from "@nestjs/common";

// 1. MOCK FIREBASE ADMIN MODULE
const mockSendEachForMulticast = vi.fn().mockResolvedValue({
  failureCount: 0,
  successCount: 1,
  responses: [{ success: true }],
});

vi.mock("firebase-admin", () => {
  return {
    default: {
      apps: [],
      initializeApp: vi.fn(),
      credential: { cert: vi.fn() },
      messaging: vi.fn(() => ({
        sendEachForMulticast: mockSendEachForMulticast,
      })),
    },
    apps: [],
    initializeApp: vi.fn(),
    credential: { cert: vi.fn() },
    messaging: vi.fn(() => ({
      sendEachForMulticast: mockSendEachForMulticast,
    })),
  };
});

describe("NotificationsController E2E", () => {
  let app: INestApplication;
  let mongodbContainer: StartedTestContainer;
  let rabbitmqContainer: StartedTestContainer;
  let rmqClient: ClientProxy;
  let userNotificationsModel: Model<any>;
  let fcmService: FCMTokensService;

  // 2. MOCK UPSTASH REDIS IN-MEMORY
  const mockRedisStore = new Map<string, string>();
  const mockRedisClient = {
    exists: vi.fn(async (key: string) => (mockRedisStore.has(key) ? 1 : 0)),
    setex: vi.fn(async (key: string, _ttl: number, val: string) => {
      mockRedisStore.set(key, val);
      return "OK";
    }),
  };

  beforeAll(async () => {
    // 3. START TEST CONTAINERS
    mongodbContainer = await new GenericContainer("mongo:latest")
      .withExposedPorts(27017)
      .withWaitStrategy(Wait.forLogMessage(/Waiting for connections/))
      .start();

    rabbitmqContainer = await new GenericContainer("rabbitmq:3-management")
      .withExposedPorts(5672)
      .withWaitStrategy(Wait.forLogMessage(/Server startup complete/))
      .start();

    const mongoUri = `mongodb://${mongodbContainer.getHost()}:${mongodbContainer.getMappedPort(27017)}/notifications_e2e_test`;
    const rabbitUrl = `amqp://${rabbitmqContainer.getHost()}:${rabbitmqContainer.getMappedPort(5672)}`;

    process.env[EnvKey.MONGO_URI] = mongoUri;
    process.env[EnvKey.RABBITMQ_URL] = rabbitUrl;
    // Provide dummy JSON so the parser doesn't crash during init
    process.env[EnvKey.FIREBASE_SERVICE_ACCOUNT] = JSON.stringify({
      project_id: "test",
    });

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(REDIS_CLIENT)
      .useValue(mockRedisClient) // Inject our in-memory Redis mock
      .compile();

    app = moduleFixture.createNestApplication();

    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
      }),
    );

    app.connectMicroservice<MicroserviceOptions>({
      transport: Transport.RMQ,
      options: {
        urls: [rabbitUrl],
        queue: "notifications_queue",
        queueOptions: { durable: false },
      },
    });

    await app.startAllMicroservices();
    await app.init();

    // 4. SETUP RABBITMQ CLIENT FOR TESTING
    rmqClient = ClientProxyFactory.create({
      transport: Transport.RMQ,
      options: {
        urls: [rabbitUrl],
        queue: "notifications_queue",
        queueOptions: { durable: false },
      },
    });
    await rmqClient.connect();

    userNotificationsModel = app.get(getModelToken(UserNotifications.name));
    fcmService = app.get(FCMTokensService);
  }, 120000);

  afterAll(async () => {
    if (rmqClient) rmqClient.close();
    if (app) await app.close();
    if (mongodbContainer) await mongodbContainer.stop();
    if (rabbitmqContainer) await rabbitmqContainer.stop();
  });

  it("should process notification, persist it, and invoke firebase multicast", async () => {
    const userId = "user-123";
    const notificationId = "550e8400-e29b-41d4-a716-446655440000";
    await fcmService.registerFCMToken(userId, "fcm-token-test");

    const payload = {
      id: notificationId,
      userId: userId,
      title: "Test Title",
      body: "Test Body",
      category: "promotion",
      metadata: { key: "value" },
    };

    rmqClient.emit("send_notification", payload);

    // Wait briefly for the microservice to process the RMQ message
    await new Promise((resolve) => setTimeout(resolve, 2000));

    // Verify Firebase FCM was called with correct payload
    expect(mockSendEachForMulticast).toHaveBeenCalled();
    const fcmCallArg = mockSendEachForMulticast.mock.calls[0][0];
    expect(fcmCallArg.tokens).toContain("fcm-token-test");
    expect(fcmCallArg.notification.title).toBe("Test Title");

    // Verify DB Persistence
    const userNotifs = await userNotificationsModel.findById(userId).exec();
    expect(userNotifs).toBeDefined();
    expect(userNotifs.notifications).toHaveLength(1);
    expect(userNotifs.notifications[0].title).toBe("Test Title");
    expect(userNotifs.notifications[0].status).toBe("sent");

    // Verify duplicate prevention flag in Redis
    expect(mockRedisStore.has(`notif:${notificationId}`)).toBe(true);
  });

  it("should return paginated notifications for a user", async () => {
    const userId = "user-paginated";

    // Seed notifications directly in the DB
    const notifications = Array.from({ length: 15 }, (_, i) => ({
      _id: `notif-${i}`,
      title: `Title ${i}`,
      body: `Body ${i}`,
      category: "low_stock",
      status: "sent",
      metadata: {},
    }));

    await userNotificationsModel.create({
      _id: userId,
      notifications,
    });

    // Test first page
    const res1 = await request(app.getHttpServer())
      .get("/notifications")
      .set("X-User-Id", userId)
      .query({ page: 1, limit: 10 });

    expect(res1.status).toBe(200);
    expect(res1.body.data).toHaveLength(10);
    expect(res1.body.total).toBe(15);
    expect(res1.body.totalPages).toBe(2);
    expect(res1.body.page).toBe(1);
    expect(res1.body.limit).toBe(10);

    // Test second page
    const res2 = await request(app.getHttpServer())
      .get("/notifications")
      .set("X-User-Id", userId)
      .query({ page: 2, limit: 10 });

    expect(res2.status).toBe(200);
    expect(res2.body.data).toHaveLength(5);
    expect(res2.body.total).toBe(15);
    expect(res2.body.page).toBe(2);

    // Test default pagination (limit 10)
    const resDefault = await request(app.getHttpServer())
      .get("/notifications")
      .set("X-User-Id", userId);

    expect(resDefault.status).toBe(200);
    expect(resDefault.body.data).toHaveLength(10);
  });

  it("should return empty results if user has no notifications", async () => {
    const res = await request(app.getHttpServer())
      .get("/notifications")
      .set("X-User-Id", "non-existent")
      .query({ page: 1, limit: 10 });

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
    expect(res.body.total).toBe(0);
    expect(res.body.totalPages).toBe(0);
  });

  it("should return a specific notification by ID", async () => {
    const userId = "user-single";
    const notificationId = "single-notif-id";
    const notification = {
      _id: notificationId,
      title: "Single Title",
      body: "Single Body",
      category: "low_stock",
      status: "sent",
      metadata: { key: "value" },
    };

    await userNotificationsModel.create({
      _id: userId,
      notifications: [notification],
    });

    const res = await request(app.getHttpServer())
      .get(`/notifications/${notificationId}`)
      .set("X-User-Id", userId);

    expect(res.status).toBe(200);
    expect(res.body._id).toBe(notificationId);
    expect(res.body.title).toBe("Single Title");
  });

  it("should return 404 if notification not found", async () => {
    const res = await request(app.getHttpServer())
      .get("/notifications/non-existent-id")
      .set("X-User-Id", "some-user");

    expect(res.status).toBe(404);
  });

  it("should update a notification status", async () => {
    const userId = "user-update-status";
    const notificationId = "notif-to-update";
    const notification = {
      _id: notificationId,
      title: "Update Me",
      body: "Status will change",
      category: "low_stock",
      status: "sent",
      metadata: {},
    };

    await userNotificationsModel.create({
      _id: userId,
      notifications: [notification],
    });

    const res = await request(app.getHttpServer())
      .patch(`/notifications/${notificationId}/status`)
      .set("X-User-Id", userId)
      .send({ status: "read" });

    expect(res.status).toBe(200);
    expect(res.body.message).toBe("Notification status updated successfully");

    const updatedUser = await userNotificationsModel.findById(userId).exec();
    expect(updatedUser.notifications[0].status).toBe("read");
  });

  it("should return 400 for invalid status update", async () => {
    const res = await request(app.getHttpServer())
      .patch("/notifications/any-id/status")
      .set("X-User-Id", "any-user")
      .send({ status: "invalid-status" });

    expect(res.status).toBe(400);
  });

  it("should NOT process notification if it already exists in redis (deduplication)", async () => {
    // Arrange
    const userId = "user-duplicate";
    const notificationId = "duplicate-uuid-123";

    // Simulate notification already processed in Redis
    mockRedisStore.set(`notif:${notificationId}`, "1");

    // Reset mock to track new calls
    mockSendEachForMulticast.mockClear();

    const payload = {
      id: notificationId,
      userId: userId,
      title: "Duplicate Title",
      body: "Duplicate Body",
      category: "promotion",
      metadata: {},
    };

    // Act
    rmqClient.emit("send_notification", payload);
    await new Promise((resolve) => setTimeout(resolve, 1500));

    // Assert
    expect(mockSendEachForMulticast).not.toHaveBeenCalled();

    // Verify it wasn't added to DB again (optional but good practice)
    const userNotifs = await userNotificationsModel.findById(userId).exec();
    expect(userNotifs).toBeNull(); // No user doc should have been created for this duplicate
  });
});
