import { Injectable } from "@nestjs/common";
import { NotificationsRepository } from "./notifications.repository";
import { NotificationBase } from "./base/notification.base";
import { NotificationStatus } from "./enums/notification-status.enum";

@Injectable()
export class NotificationsService {
  constructor(
    private readonly notificationsRepository: NotificationsRepository,
  ) {}

  async upsertNotification(
    userId: string,
    notification: NotificationBase,
    status: NotificationStatus,
  ) {
    return this.notificationsRepository.upsertNotification(
      userId,
      notification,
      status,
    );
  }

  async getUserNotifications(userId: string, page: number, limit: number) {
    return this.notificationsRepository.getUserNotifications(
      userId,
      page,
      limit,
    );
  }

  async getNotificationById(userId: string, notificationId: string) {
    return this.notificationsRepository.getNotificationById(
      userId,
      notificationId,
    );
  }

  async updateNotificationStatus(
    userId: string,
    notificationId: string,
    status: NotificationStatus,
  ) {
    return this.notificationsRepository.updateNotificationStatus(
      userId,
      notificationId,
      status,
    );
  }

  async markAllNotificationsAsRead(userId: string) {
    return this.notificationsRepository.markAllNotificationsAsRead(userId);
  }

  async getSentNotifications(userId: string): Promise<number> {
    return this.notificationsRepository.getSentNotifications(userId);
  }
}
