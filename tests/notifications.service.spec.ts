import { Test, TestingModule } from '@nestjs/testing';
import { NotificationsService } from '../src/notifications/notifications.service';
import { NotificationsRepository } from '../src/notifications/notifications.repository';
import { describe, beforeEach, it, expect, vi } from 'vitest';
import { NotificationStatus } from '../src/notifications/enums/notification-status.enum';

describe('NotificationsService', () => {
  let service: NotificationsService;
  let repository: NotificationsRepository;

  const mockRepository = {
    upsertNotification: vi.fn(),
    getUserNotifications: vi.fn(),
    getNotificationById: vi.fn(),
    updateNotificationStatus: vi.fn(),
    markAllNotificationsAsRead: vi.fn(),
    getSentNotifications: vi.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationsService,
        {
          provide: NotificationsRepository,
          useValue: mockRepository,
        },
      ],
    }).compile();

    service = module.get<NotificationsService>(NotificationsService);
    repository = module.get<NotificationsRepository>(NotificationsRepository);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('upsertNotification', async () => {
    await service.upsertNotification('u1', {} as any, NotificationStatus.PENDING);
    expect(repository.upsertNotification).toHaveBeenCalled();
  });

  it('getUserNotifications', async () => {
    await service.getUserNotifications('u1', 1, 10);
    expect(repository.getUserNotifications).toHaveBeenCalledWith('u1', 1, 10);
  });

  it('getNotificationById', async () => {
    await service.getNotificationById('u1', 'n1');
    expect(repository.getNotificationById).toHaveBeenCalledWith('u1', 'n1');
  });

  it('updateNotificationStatus', async () => {
    await service.updateNotificationStatus('u1', 'n1', NotificationStatus.READ);
    expect(repository.updateNotificationStatus).toHaveBeenCalledWith('u1', 'n1', NotificationStatus.READ);
  });

  it('markAllNotificationsAsRead', async () => {
    await service.markAllNotificationsAsRead('u1');
    expect(repository.markAllNotificationsAsRead).toHaveBeenCalledWith('u1');
  });

  it('getSentNotifications', async () => {
    await service.getSentNotifications('u1');
    expect(repository.getSentNotifications).toHaveBeenCalledWith('u1');
  });
});
