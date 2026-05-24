import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { GenericContainer, StartedTestContainer, Wait } from 'testcontainers';
import { AppModule } from '../src/app.module';
import { FCMTokensService } from '../src/fcm-tokens/fcm-tokens.service';
import { EnvKey } from '../src/config/env.enum';
import { describe, beforeAll, afterAll, it, expect, vi } from 'vitest';

vi.mock("firebase-admin", () => {
  return {
    default: {
      apps: [],
      initializeApp: vi.fn(),
      credential: { cert: vi.fn() },
      messaging: vi.fn(() => ({
        sendEachForMulticast: vi.fn(),
      })),
    },
    apps: [],
    initializeApp: vi.fn(),
    credential: { cert: vi.fn() },
    messaging: vi.fn(() => ({
      sendEachForMulticast: vi.fn(),
    })),
  };
});

describe('FCMTokens Integration (Testcontainers)', () => {
  let app: INestApplication;
  let mongodbContainer: StartedTestContainer;
  let fcmService: FCMTokensService;

  beforeAll(async () => {
    // Provide dummy environment variables for Redis and Firebase
    process.env[EnvKey.REDIS_REST_URL] = 'http://localhost:8080';
    process.env[EnvKey.REDIS_REST_TOKEN] = 'dummy';
    process.env[EnvKey.FIREBASE_SERVICE_ACCOUNT] = JSON.stringify({ project_id: "test" });

    // Use GenericContainer to have more control over the wait strategy
    mongodbContainer = await new GenericContainer('mongo:latest')
      .withExposedPorts(27017)
      .withWaitStrategy(Wait.forLogMessage(/Waiting for connections/))
      .start();
    
    const port = mongodbContainer.getMappedPort(27017);
    const host = mongodbContainer.getHost();
    const mongoUri = `mongodb://${host}:${port}/notifications_test`;

    // Set environment variable for the app to pick up
    process.env[EnvKey.MONGO_URI] = mongoUri;

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();

    fcmService = moduleFixture.get<FCMTokensService>(FCMTokensService);
  }, 120000); // Higher timeout for container start

  afterAll(async () => {
    if (app) {
      await app.close();
    }
    if (mongodbContainer) {
      await mongodbContainer.stop();
    }
  });

  describe('POST /fcm-tokens', () => {
    it('should register an FCM token for a user', async () => {
      const userId = 'user-1';
      const token = 'token-123';

      const response = await request(app.getHttpServer())
        .post('/fcm-tokens')
        .set('X-User-Id', userId)
        .send({ token });

      expect(response.status).toBe(201);

      const tokens = await fcmService.getTokens(userId);
      expect(tokens).toContain(token);
    });

    it('should register multiple tokens for the same user', async () => {
      const userId = 'user-2';
      const token1 = 'token-multi-1';
      const token2 = 'token-multi-2';

      await request(app.getHttpServer())
        .post('/fcm-tokens')
        .set('X-User-Id', userId)
        .send({ token: token1 })
        .expect(201);

      await request(app.getHttpServer())
        .post('/fcm-tokens')
        .set('X-User-Id', userId)
        .send({ token: token2 })
        .expect(201);

      const tokens = await fcmService.getTokens(userId);
      expect(tokens).toHaveLength(2);
      expect(tokens).toContain(token1);
      expect(tokens).toContain(token2);
    });

    it('should allow different users to register the same token (transferring it)', async () => {
      const user1 = 'user-1-transfer';
      const user2 = 'user-2-transfer';
      const token = 'shared-token';

      // User 1 registers the token
      await request(app.getHttpServer())
        .post('/fcm-tokens')
        .set('X-User-Id', user1)
        .send({ token })
        .expect(201);

      // User 2 registers the SAME token
      await request(app.getHttpServer())
        .post('/fcm-tokens')
        .set('X-User-Id', user2)
        .send({ token })
        .expect(201);

      // Verify User 2 has the token
      const tokens2 = await fcmService.getTokens(user2);
      expect(tokens2).toContain(token);

      // Verify User 1 NO LONGER has the token (because it was transferred)
      const tokens1 = await fcmService.getTokens(user1);
      expect(tokens1).not.toContain(token);
    });

    it('should be idempotent (not add the same token twice)', async () => {
      const userId = 'user-idempotent';
      const token = 'same-token';

      // First registration
      await request(app.getHttpServer())
        .post('/fcm-tokens')
        .set('X-User-Id', userId)
        .send({ token })
        .expect(201);

      // Second registration
      await request(app.getHttpServer())
        .post('/fcm-tokens')
        .set('X-User-Id', userId)
        .send({ token })
        .expect(201);

      const tokens = await fcmService.getTokens(userId);
      expect(tokens).toHaveLength(1);
      expect(tokens[0]).toBe(token);
    });
  });

  describe('FCMTokensService Logic', () => {
    it('should return all tokens for a user', async () => {
      const userId = 'user-getter';
      const tokensToSeed = ['t1', 't2', 't3'];

      for (const t of tokensToSeed) {
        await fcmService.registerFCMToken(userId, t);
      }

      const result = await fcmService.getTokens(userId);
      expect(result).toHaveLength(3);
      expect(result).toEqual(expect.arrayContaining(tokensToSeed));
    });

    it('should remove a specific token for a user', async () => {
      const userId = 'user-remover';
      const tokenToRemove = 'remove-me';
      const tokenToKeep = 'keep-me';

      await fcmService.registerFCMToken(userId, tokenToRemove);
      await fcmService.registerFCMToken(userId, tokenToKeep);

      await fcmService.removeToken(userId, tokenToRemove);

      const tokens = await fcmService.getTokens(userId);
      expect(tokens).not.toContain(tokenToRemove);
      expect(tokens).toContain(tokenToKeep);
      expect(tokens).toHaveLength(1);
    });

    it('should return empty array for user with no tokens', async () => {
      const result = await fcmService.getTokens('non-existent-user');
      expect(result).toEqual([]);
    });
  });
});
