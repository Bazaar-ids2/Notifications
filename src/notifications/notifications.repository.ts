import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import {
  NotificationData,
  UserNotifications,
  UserNotificationsDocument,
} from "./schemas/user-notifications.schema";
import { Model } from "mongoose";
import { NotificationBase } from "./base/notification.base";
import { NotificationStatus } from "./enums/notification-status.enum";

@Injectable()
export class NotificationsRepository {
  constructor(
    @InjectModel(UserNotifications.name)
    private userNotificationsModel: Model<UserNotificationsDocument>,
  ) {}

  async upsertNotification(
    userId: string,
    notification: NotificationBase,
    status: NotificationStatus,
  ) {
    const result = await this.userNotificationsModel.updateOne(
      { _id: userId, "notifications._id": notification._id },
      { $set: { "notifications.$": { ...notification, status } } },
    );

    if (result.matchedCount === 0) {
      return this.userNotificationsModel.updateOne(
        { _id: userId },
        { $push: { notifications: { ...notification, status } } },
        { upsert: true },
      );
    }
    return result;
  }
}
