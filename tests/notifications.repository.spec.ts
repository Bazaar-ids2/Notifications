import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { NotificationsRepository } from '../src/notifications/notifications.repository';
import { UserNotifications } from '../src/notifications/schemas/user-notifications.schema';
import { Model } from 'mongoose';
import { describe, beforeEach, it, expect, vi, afterEach } from 'vitest';
import { NotificationStatus } from '../src/notifications/enums/notification-status.enum';

describe('NotificationsRepository', () => {
  let repository: NotificationsRepository;
  let model: Model<any>;

  const mockModel = {
    updateOne: vi.fn(),
    aggregate: vi.fn(),
    findOne: vi.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationsRepository,
        {
          provide: getModelToken(UserNotifications.name),
          useValue: mockModel,
        },
      ],
    }).compile();

    repository = module.get<NotificationsRepository>(NotificationsRepository);
    model = module.get<Model<any>>(getModelToken(UserNotifications.name));
    
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.useRealTimers();
  });

  describe('upsertNotification', () => {
    const userId = 'user1';
    const notification = { _id: 'notif1', title: 'T', body: 'B', category: 'C', metadata: {} } as any;
    const status = NotificationStatus.PENDING;

    it('should retry when a duplicate key error (11000) occurs', async () => {
      // First attempt: updateOne fails with 11000
      mockModel.updateOne.mockRejectedValueOnce({ code: 11000 });
      
      // Second attempt: updateOne succeeds
      mockModel.updateOne.mockResolvedValueOnce({ matchedCount: 1 });

      const promise = repository.upsertNotification(userId, notification, status);

      await vi.runAllTimersAsync();

      const result = await promise;

      expect(result).toEqual({ matchedCount: 1 });
      expect(mockModel.updateOne).toHaveBeenCalledTimes(2);
    });

    it('should push new notification if matchedCount is 0', async () => {
      // First updateOne (by ID) fails to find
      mockModel.updateOne.mockResolvedValueOnce({ matchedCount: 0 });
      
      // Second updateOne (push) succeeds
      mockModel.updateOne.mockResolvedValueOnce({ acknowledged: true });

      const result = await repository.upsertNotification(userId, notification, status);

      expect(result).toEqual({ acknowledged: true });
      expect(mockModel.updateOne).toHaveBeenCalledTimes(2);
    });

    it('should throw error if max retries reached', async () => {
      mockModel.updateOne.mockRejectedValue({ code: 11000 });

      const expectation = expect(repository.upsertNotification(userId, notification, status)).rejects.toMatchObject({ code: 11000 });
      
      await vi.runAllTimersAsync();
      await expectation;

      expect(mockModel.updateOne).toHaveBeenCalledTimes(3);
    });
  });

  describe('getUserNotifications', () => {
    it('should return paginated results', async () => {
      const userId = 'user1';
      const notifications = [{ _id: 'n1' }];
      mockModel.aggregate.mockResolvedValue([{ total: 1, data: notifications }]);

      const result = await repository.getUserNotifications(userId, 1, 10);
      
      expect(result).toEqual({
        data: notifications,
        total: 1,
        page: 1,
        limit: 10,
        totalPages: 1,
      });
    });

    it('should return empty results if no aggregation results', async () => {
      mockModel.aggregate.mockResolvedValue([]);
      const result = await repository.getUserNotifications('user1', 1, 10);
      expect(result.data).toEqual([]);
    });
  });

  describe('getNotificationById', () => {
    it('should return notification if found', async () => {
      const notif = { _id: 'n1' };
      mockModel.findOne.mockResolvedValue({ notifications: [notif] });

      const result = await repository.getNotificationById('u1', 'n1');
      expect(result).toEqual(notif);
    });

    it('should return null if not found', async () => {
      mockModel.findOne.mockResolvedValue(null);
      const result = await repository.getNotificationById('u1', 'n1');
      expect(result).toBeNull();
    });
  });

  describe('updateNotificationStatus', () => {
    it('should call updateOne', async () => {
      mockModel.updateOne.mockResolvedValue({ matchedCount: 1 });
      await repository.updateNotificationStatus('u1', 'n1', NotificationStatus.READ);
      expect(mockModel.updateOne).toHaveBeenCalled();
    });
  });

  describe('markAllNotificationsAsRead', () => {
    it('should call updateOne with $[].status', async () => {
      mockModel.updateOne.mockResolvedValue({ matchedCount: 1 });
      await repository.markAllNotificationsAsRead('u1');
      expect(mockModel.updateOne).toHaveBeenCalledWith(
        { _id: 'u1' },
        { $set: { 'notifications.$[].status': NotificationStatus.READ } }
      );
    });
  });

  describe('getSentNotifications', () => {
    it('should return count', async () => {
      mockModel.aggregate.mockResolvedValue([{ count: 5 }]);
      const result = await repository.getSentNotifications('u1');
      expect(result).toBe(5);
    });

    it('should return 0 if no results', async () => {
      mockModel.aggregate.mockResolvedValue([]);
      const result = await repository.getSentNotifications('u1');
      expect(result).toBe(0);
    });
  });
});
