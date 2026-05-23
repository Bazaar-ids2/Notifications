import { Injectable } from "@nestjs/common";
import { NotificationsRepository } from "./notifications.repository";
import { NotificationBase } from "./base/notification.base";
import { NotificationStatus } from "./enums/notification-status.enum";

@Injectable()
export class NotificationsService {
  constructor(private readonly notificationsRepository: NotificationsRepository) {}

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
}
