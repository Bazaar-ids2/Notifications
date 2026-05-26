import { Test, TestingModule } from "@nestjs/testing";
import { INestApplication } from "@nestjs/common";
import { GenericContainer, StartedTestContainer, Wait } from "testcontainers";
import { AppModule } from "../src/app.module";
import { EnvKey } from "../src/config/env.enum";
import { describe, beforeAll, beforeEach, afterAll, it, expect, vi } from "vitest";
import {
  Transport,
  MicroserviceOptions,
  ClientProxy,
  ClientProxyFactory,
} from "@nestjs/microservices";
import { REDIS_CLIENT } from "../src/redis/redis.module";
import { FCMTokensService } from "../src/fcm-tokens/fcm-tokens.service";
import { FCMTokensRepository } from "../src/fcm-tokens/fcm-tokens.repository";
import { getModelToken } from "@nestjs/mongoose";
import { UserNotifications } from "../src/notifications/schemas/user-notifications.schema";
import { Model } from "mongoose";
import request from "supertest";
import { ValidationPipe } from "@nestjs/common";

// 1. MOCK FIREBASE ADMIN MODULE
const mockSendEachForMulticast = vi.fn();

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
  let fcmRepo: FCMTokensRepository;

  // 2. MOCK UPSTASH REDIS IN-MEMORY
  const mockRedisStore = new Map<string, string>();
  const mockRedisClient = {
    exists: vi.fn(),
    setex: vi.fn(),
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
    process.env[EnvKey.FIREBASE_SERVICE_ACCOUNT] = JSON.stringify({
      project_id: "test",
    });

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(REDIS_CLIENT)
      .useValue(mockRedisClient)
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
        noAck: false,
      },
    });

    await app.startAllMicroservices();
    await app.init();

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
    fcmRepo = app.get(FCMTokensRepository);
  }, 120000);

  beforeEach(() => {
    vi.resetAllMocks();
    mockRedisStore.clear();

    mockRedisClient.exists.mockImplementation(async (key: string) => {
      return mockRedisStore.has(key) ? 1 : 0;
    });
    mockRedisClient.setex.mockImplementation(
      async (key: string, _ttl: number, val: string) => {
        mockRedisStore.set(key, val);
        return "OK";
      },
    );

    mockSendEachForMulticast.mockResolvedValue({
      failureCount: 0,
      successCount: 1,
      responses: [{ success: true }],
    });
  });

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
      category: "low_stock",
      metadata: { key: "value" },
    };

    rmqClient.emit("send_notification", payload);

    await vi.waitFor(
      async () => {
        const userNotifs = await userNotificationsModel.findById(userId).exec();
        if (!userNotifs || userNotifs.notifications.length === 0) {
          throw new Error("Notification not persisted yet");
        }
        expect(userNotifs.notifications[0].status).toBe("sent");
      },
      { timeout: 5000, interval: 200 },
    );

    expect(mockSendEachForMulticast).toHaveBeenCalled();
  });

  it("should register an FCM token via HTTP", async () => {
    const userId = "user-http";
    const token = "token-http";
    const res = await request(app.getHttpServer())
      .post("/fcm-tokens")
      .set("X-User-Id", userId)
      .send({ token });

    expect(res.status).toBe(201);
    const tokens = await fcmService.getTokens(userId);
    expect(tokens).toContain(token);
  });

  it("should return paginated notifications for a user", async () => {
    const userId = "user-paginated";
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

    const res1 = await request(app.getHttpServer())
      .get("/notifications")
      .set("X-User-Id", userId)
      .query({ page: 1, limit: 10 });

    expect(res1.status).toBe(200);
    expect(res1.body.data).toHaveLength(10);
  });

  it("should return empty results if user has no notifications", async () => {
    const res = await request(app.getHttpServer())
      .get("/notifications")
      .set("X-User-Id", "non-existent")
      .query({ page: 1, limit: 10 });

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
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

  it("should return 404 for status update of non-existent notification", async () => {
    const res = await request(app.getHttpServer())
      .patch("/notifications/non-existent-id/status")
      .set("X-User-Id", "some-user")
      .send({ status: "read" });

    expect(res.status).toBe(404);
  });

  it("should remove invalid FCM tokens if Firebase returns error", async () => {
    const userId = "user-fcm-error";
    const notificationId = "fcm-error-id";
    const invalidToken = "invalid-token";
    await fcmService.registerFCMToken(userId, invalidToken);

    const removeSpy = vi.spyOn(fcmRepo, "removeTokenOfUser");

    mockSendEachForMulticast.mockResolvedValueOnce({
      failureCount: 1,
      successCount: 0,
      responses: [{ success: false, error: { code: "messaging/invalid-registration-token" } }],
    });

    rmqClient.emit("send_notification", { id: notificationId, userId, title: "T", body: "B", category: "low_stock", metadata: {} });

    await vi.waitFor(
      () => {
        expect(removeSpy).toHaveBeenCalledWith(userId, invalidToken);
      },
      { timeout: 10000, interval: 500 },
    );

    const tokens = await fcmService.getTokens(userId);
    expect(tokens).not.toContain(invalidToken);
  }, 15000);

  it("should NOT process notification if it already exists in redis (deduplication)", async () => {
    const userId = "user-duplicate";
    const notificationId = "duplicate-uuid-123";
    mockRedisStore.set(`notif:${notificationId}`, "1");

    rmqClient.emit("send_notification", { id: notificationId, userId, title: "T", body: "B", category: "low_stock", metadata: {} });

    await new Promise((resolve) => setTimeout(resolve, 2000));

    expect(mockSendEachForMulticast).not.toHaveBeenCalled();
    const userNotifs = await userNotificationsModel.findById(userId).exec();
    expect(userNotifs).toBeNull();
  });

  describe("GET /notifications/sent-count", () => {
    it("should return the count of sent notifications for a user", async () => {
      const userId = "user-count-sent";
      const notifications = [
        { _id: "n1", title: "T1", body: "B1", category: "low_stock", status: "sent", metadata: {} },
        { _id: "n2", title: "T2", body: "B2", category: "low_stock", status: "sent", metadata: {} },
        { _id: "n3", title: "T3", body: "B3", category: "low_stock", status: "read", metadata: {} },
      ];

      await userNotificationsModel.create({
        _id: userId,
        notifications,
      });

      const res = await request(app.getHttpServer())
        .get("/notifications/sent-count")
        .set("X-User-Id", userId);

      expect(res.status).toBe(200);
      expect(res.body.amount).toBe(2);
    });

    it("should return 0 if the user has no sent notifications", async () => {
      const userId = "user-no-sent";
      await userNotificationsModel.create({
        _id: userId,
        notifications: [
          { _id: "n4", title: "T4", body: "B4", category: "low_stock", status: "read", metadata: {} },
        ],
      });

      const res = await request(app.getHttpServer())
        .get("/notifications/sent-count")
        .set("X-User-Id", userId);

      expect(res.status).toBe(200);
      expect(res.body.amount).toBe(0);
    });

    it("should return 0 if the user does not exist", async () => {
      const res = await request(app.getHttpServer())
        .get("/notifications/sent-count")
        .set("X-User-Id", "non-existent-user");

      expect(res.status).toBe(200);
      expect(res.body.amount).toBe(0);
    });
  });
});
