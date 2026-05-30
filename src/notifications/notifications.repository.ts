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
    const maxRetries = 3;
    let delay = 100;

    for (let i = 0; i < maxRetries; i++) {
      try {
        const result = await this.userNotificationsModel.updateOne(
          { _id: userId, "notifications._id": notification._id },
          { $set: { "notifications.$": { ...notification, status } } },
        );

        if (result.matchedCount === 0) {
          return await this.userNotificationsModel.updateOne(
            { _id: userId },
            { $push: { notifications: { ...notification, status } } },
            { upsert: true },
          );
        }
        return result;
      } catch (error: any) {
        if (error.code === 11000 && i < maxRetries - 1) {
          await new Promise((resolve) => setTimeout(resolve, delay));
          delay *= 2;
          continue;
        }
        throw error;
      }
    }
  }

  async getUserNotifications(
    userId: string,
    page: number,
    limit: number,
  ): Promise<{
    data: NotificationData[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const skip = (page - 1) * limit;

    const aggregationResults = await this.userNotificationsModel.aggregate([
      { $match: { _id: userId } },
      {
        $project: {
          total: { $size: "$notifications" },
          data: { $slice: ["$notifications", skip, limit] },
        },
      },
    ]);

    if (!aggregationResults || aggregationResults.length === 0) {
      return {
        data: [],
        total: 0,
        page,
        limit,
        totalPages: 0,
      };
    }

    const { data, total } = aggregationResults[0];

    return {
      data,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async getNotificationById(
    userId: string,
    notificationId: string,
  ): Promise<NotificationData | null> {
    const userDoc = await this.userNotificationsModel.findOne(
      { _id: userId, "notifications._id": notificationId },
      { "notifications.$": 1 },
    );

    if (
      !userDoc ||
      !userDoc.notifications ||
      userDoc.notifications.length === 0
    ) {
      return null;
    }

    return userDoc.notifications[0];
  }

  async updateNotificationStatus(
    userId: string,
    notificationId: string,
    status: NotificationStatus,
  ) {
    return this.userNotificationsModel.updateOne(
      { _id: userId, "notifications._id": notificationId },
      { $set: { "notifications.$.status": status } },
    );
  }

  async markAllNotificationsAsRead(userId: string) {
    return this.userNotificationsModel.updateOne(
      { _id: userId },
      { $set: { "notifications.$[].status": NotificationStatus.READ } },
    );
  }

  async getSentNotifications(userId: string): Promise<number> {
    const result = await this.userNotificationsModel.aggregate([
      { $match: { _id: userId } },
      {
        $project: {
          count: {
            $size: {
              $filter: {
                input: "$notifications",
                as: "notification",
                cond: { $eq: ["$$notification.status", NotificationStatus.SENT] },
              },
            },
          },
        },
      },
    ]);

    return result.length > 0 ? result[0].count : 0;
  }
}
