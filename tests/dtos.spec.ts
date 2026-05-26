import { describe, it, expect } from 'vitest';
import { RegisterFCMTokenDto } from '../src/fcm-tokens/dto/register-fcm-token.dto';
import { NotificationBase } from '../src/notifications/base/notification.base';
import { SentNotificationsAmountDTO } from '../src/notifications/dto/sent-notifications-amount.dto';
import { UpdateNotificationStatusDto } from '../src/notifications/dto/update-notification-status.dto';
import { NotificationCategory } from '../src/notifications/enums/notification-category.enum';
import { NotificationStatus } from '../src/notifications/enums/notification-status.enum';

describe('DTOs and Base Classes', () => {
  it('should instantiate RegisterFCMTokenDto', () => {
    const dto = new RegisterFCMTokenDto();
    dto.token = 'test';
    expect(dto.token).toBe('test');
  });

  it('should instantiate NotificationBase', () => {
    const base = new NotificationBase();
    base._id = 'uuid';
    base.title = 'title';
    base.category = NotificationCategory.LOW_STOCK;
    base.metadata = {};
    expect(base.title).toBe('title');
  });

  it('should instantiate SentNotificationsAmountDTO', () => {
    const dto = new SentNotificationsAmountDTO();
    dto.amount = 10;
    expect(dto.amount).toBe(10);
  });

  it('should instantiate UpdateNotificationStatusDto', () => {
    const dto = new UpdateNotificationStatusDto();
    dto.status = NotificationStatus.READ;
    expect(dto.status).toBe(NotificationStatus.READ);
  });
});
