import { Test, TestingModule } from '@nestjs/testing';
import { NotificationsController } from '../src/notifications/notifications.controller';
import { NotificationsService } from '../src/notifications/notifications.service';
import { FCMTokensService } from '../src/fcm-tokens/fcm-tokens.service';
import { REDIS_CLIENT } from '../src/redis/redis.module';
import { ConfigService } from '@nestjs/config';
import { describe, beforeEach, it, expect, vi } from 'vitest';
import { RmqContext } from '@nestjs/microservices';
import { NotificationStatus } from '../src/notifications/enums/notification-status.enum';
import { getToken } from '@willsoto/nestjs-prometheus';

// Mock Firebase Admin
const { mockApps } = vi.hoisted(() => ({
  mockApps: [] as any[],
}));

vi.mock('firebase-admin', () => {
  const sendEachForMulticast = vi.fn();
  return {
    apps: mockApps,
    initializeApp: vi.fn(() => {
      mockApps.push({});
    }),
    credential: { cert: vi.fn() },
    messaging: vi.fn(() => ({
      sendEachForMulticast,
    })),
  };
});

import * as admin from 'firebase-admin';

describe('NotificationsController', () => {
  let controller: NotificationsController;
  let notificationsService: NotificationsService;
  let fcmTokensService: FCMTokensService;
  let redis: any;

  const mockRedis = {
    exists: vi.fn(),
    setex: vi.fn(),
  };

  const mockNotificationsService = {
    upsertNotification: vi.fn(),
    getSentNotifications: vi.fn(),
    getUserNotifications: vi.fn(),
    getNotificationById: vi.fn(),
    updateNotificationStatus: vi.fn(),
    markAllNotificationsAsRead: vi.fn(),
  };

  const mockFCMTokensService = {
    getTokens: vi.fn(),
    removeToken: vi.fn(),
  };

  const mockConfigService = {
    get: vi.fn().mockReturnValue('{}'),
  };

  const mockCounter = {
    inc: vi.fn(),
  };

  const mockGauge = {
    inc: vi.fn(),
    dec: vi.fn(),
  };

  const mockRmqContext = {
    getChannelRef: vi.fn().mockReturnValue({
      ack: vi.fn(),
      nack: vi.fn(),
    }),
    getMessage: vi.fn().mockReturnValue({
      fields: { redelivered: false },
    }),
  } as unknown as RmqContext;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [NotificationsController],
      providers: [
        { provide: REDIS_CLIENT, useValue: mockRedis },
        { provide: NotificationsService, useValue: mockNotificationsService },
        { provide: FCMTokensService, useValue: mockFCMTokensService },
        { provide: ConfigService, useValue: mockConfigService },
        { provide: getToken('notifications_total'), useValue: mockCounter },
        { provide: getToken('active_notifications_processing'), useValue: mockGauge },
      ],
    }).compile();

    controller = module.get<NotificationsController>(NotificationsController);
    notificationsService = module.get<NotificationsService>(NotificationsService);
    fcmTokensService = module.get<FCMTokensService>(FCMTokensService);
    redis = module.get(REDIS_CLIENT);
  });

  describe('handleNotification', () => {
    const payload = {
      id: 'n1',
      userId: 'u1',
      title: 'T',
      body: 'B',
      category: 'C',
      metadata: {},
    };

    it('should return early if notification already exists in redis', async () => {
      redis.exists.mockResolvedValue(1);
      
      await controller.handleNotification(payload, mockRmqContext);

      expect(redis.exists).toHaveBeenCalledWith('notif:n1');
      expect(mockRmqContext.getChannelRef().ack).toHaveBeenCalled();
      expect(mockFCMTokensService.getTokens).not.toHaveBeenCalled();
    });

    it('should skip firebase delivery if user has no tokens', async () => {
      redis.exists.mockResolvedValue(0);
      mockFCMTokensService.getTokens.mockResolvedValue([]);
      
      await controller.handleNotification(payload, mockRmqContext);

      expect(admin.messaging().sendEachForMulticast).not.toHaveBeenCalled();
      expect(notificationsService.upsertNotification).toHaveBeenCalledWith(
        'u1',
        expect.anything(),
        NotificationStatus.SENT
      );
    });

    it('should handle partial failures in firebase delivery', async () => {
      redis.exists.mockResolvedValue(0);
      mockFCMTokensService.getTokens.mockResolvedValue(['t1', 't2']);
      (admin.messaging().sendEachForMulticast as any).mockResolvedValue({
        failureCount: 1,
        responses: [
          { success: true },
          { success: false, error: { code: 'messaging/invalid-registration-token' } },
        ],
      });

      await controller.handleNotification(payload, mockRmqContext);

      expect(mockFCMTokensService.removeToken).toHaveBeenCalledWith('u1', 't2');
      expect(mockFCMTokensService.removeToken).not.toHaveBeenCalledWith('u1', 't1');
    });

    it('should requeue on first error', async () => {
      redis.exists.mockRejectedValue(new Error('Redis error'));
      const nackSpy = vi.spyOn(mockRmqContext.getChannelRef(), 'nack');
      (mockRmqContext.getMessage as any).mockReturnValue({ fields: { redelivered: false } });

      await controller.handleNotification(payload, mockRmqContext);

      expect(nackSpy).toHaveBeenCalledWith(expect.anything(), false, true);
    });

    it('should discard on redelivered error', async () => {
      redis.exists.mockRejectedValue(new Error('Redis error'));
      const nackSpy = vi.spyOn(mockRmqContext.getChannelRef(), 'nack');
      (mockRmqContext.getMessage as any).mockReturnValue({ fields: { redelivered: true } });

      await controller.handleNotification(payload, mockRmqContext);

      expect(nackSpy).toHaveBeenCalledWith(expect.anything(), false, false);
    });
  });

  describe('other methods', () => {
    it('getSentNotifications', async () => {
      mockNotificationsService.getSentNotifications.mockResolvedValue(10);
      const result = await controller.getSentNotifications('u1');
      expect(result).toEqual({ amount: 10 });
    });

    it('markAllAsRead', async () => {
      mockNotificationsService.markAllNotificationsAsRead.mockResolvedValue({ matchedCount: 1 });
      const result = await controller.markAllAsRead('u1');
      expect(result.message).toBeDefined();
      expect(mockNotificationsService.markAllNotificationsAsRead).toHaveBeenCalledWith('u1');
    });

    it('getUserNotifications', async () => {
      const expected = { data: [], total: 0 };
      mockNotificationsService.getUserNotifications.mockResolvedValue(expected);
      const result = await controller.getUserNotifications('u1', { page: 1, limit: 10 });
      expect(result).toBe(expected);
    });

    it('getNotificationById', async () => {
      const expected = { _id: 'n1' };
      mockNotificationsService.getNotificationById.mockResolvedValue(expected);
      const result = await controller.getNotificationById('u1', 'n1');
      expect(result).toBe(expected);
    });

    it('getNotificationById - not found', async () => {
      mockNotificationsService.getNotificationById.mockResolvedValue(null);
      await expect(controller.getNotificationById('u1', 'n1')).rejects.toThrow();
    });

    it('updateNotificationStatus', async () => {
      mockNotificationsService.updateNotificationStatus.mockResolvedValue({ matchedCount: 1 });
      const result = await controller.updateNotificationStatus('u1', 'n1', { status: NotificationStatus.READ });
      expect(result.message).toBeDefined();
    });

    it('updateNotificationStatus - not found', async () => {
      mockNotificationsService.updateNotificationStatus.mockResolvedValue({ matchedCount: 0 });
      await expect(controller.updateNotificationStatus('u1', 'n1', { status: NotificationStatus.READ })).rejects.toThrow();
    });
  });
});
