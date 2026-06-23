import {
  Body,
  Controller,
  Get,
  Headers,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
} from "@nestjs/common";
import { EventPattern, Payload, Ctx, RmqContext } from "@nestjs/microservices";
import { NotificationRequestDto } from "./dto/notification-request.dto";
import { REDIS_CLIENT } from "../redis/redis.module";
import { Redis } from "@upstash/redis";
import { FCMTokensService } from "../fcm-tokens/fcm-tokens.service";
import * as admin from "firebase-admin";
import { NotificationsService } from "./notifications.service";
import { NotificationBase } from "./base/notification.base";
import { NotificationStatus } from "./enums/notification-status.enum";
import { ConfigService } from "@nestjs/config";
import { EnvKey } from "../config/env.enum";
import { ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { PaginationQueryDto } from "./dto/pagination-query.dto";
import { PaginatedNotificationResponseDto } from "./dto/paginated-notification-response.dto";
import { NotificationData } from "./schemas/user-notifications.schema";
import { UpdateNotificationStatusDto } from "./dto/update-notification-status.dto";
import { SentNotificationsAmountDTO } from "./dto/sent-notifications-amount.dto";
import { InjectMetric } from "@willsoto/nestjs-prometheus";
import { Counter, Gauge } from "prom-client";

@ApiTags("notifications")
@Controller("notifications")
export class NotificationsController {
  constructor(
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    private readonly fcmTokensService: FCMTokensService,
    private readonly notificationsService: NotificationsService,
    private readonly configService: ConfigService,
    @InjectMetric("notifications_total")
    private readonly notificationsCounter: Counter,
    @InjectMetric("active_notifications_processing")
    private readonly activeNotificationsGauge: Gauge,
  ) {
    const isMock =
      this.configService.get("MOCK_SERVICES") === "true" ||
      process.env.MOCK_SERVICES === "true";
    if (admin.apps.length === 0) {
      if (isMock) {
        console.info(
          "MOCK_SERVICES is enabled. Skipping Firebase Admin initialization.",
        );
      } else {
        const serviceAccountStr = this.configService.get(EnvKey.FIREBASE_SERVICE_ACCOUNT);
        const serviceAccount = JSON.parse(serviceAccountStr || "{}");
        admin.initializeApp({
          credential: admin.credential.cert(serviceAccount),
        });
      }
    }
  }

  @EventPattern("send_notification")
  async handleNotification(
    @Payload() data: NotificationRequestDto,
    @Ctx() context: RmqContext,
  ) {
    const channel = context.getChannelRef();
    const originalMsg = context.getMessage();

    this.activeNotificationsGauge.inc();

    try {
      console.debug("Received notification request: ", data);

      const exists = await this.redis.exists(`notif:${data.id}`);
      if (exists) {
        console.info("Notification already sent: ", data.id);
        this.notificationsCounter.inc({
          status: "duplicate",
          category: data.category,
        });
        channel.ack(originalMsg);
        return;
      }

      const fcmTokens = await this.fcmTokensService.getTokens(data.userId);

      const notification: NotificationBase = {
        _id: data.id,
        title: data.title,
        body: data.body,
        category: data.category,
        metadata: data.metadata,
      };

      await this.notificationsService.upsertNotification(
        data.userId,
        notification,
        NotificationStatus.PENDING,
      );

      if (fcmTokens.length === 0) {
        console.info(
          `User ${data.userId} has no FCM tokens. Skipping Firebase delivery.`,
        );
      } else {
        const fcmPayload: admin.messaging.MulticastMessage = {
          tokens: fcmTokens,
          notification: {
            title: data.title,
            body: data.body,
          },
          data: {
            category: data.category,
            metadata: JSON.stringify(data.metadata),
          },
          android: {
            priority: "high",
            notification: {
              channelId: "default_channel",
              sound: "default",
            },
          },
        };

        let response: admin.messaging.BatchResponse;
        if (
          this.configService.get("MOCK_SERVICES") === "true" ||
          process.env.MOCK_SERVICES === "true"
        ) {
          // Simulate 100ms Firebase API latency
          await new Promise((resolve) => setTimeout(resolve, 100));
          response = {
            responses: fcmTokens.map(() => ({
              success: true,
              messageId: `mock_msg_${Math.random().toString(36).substring(2, 9)}`,
            })),
            successCount: fcmTokens.length,
            failureCount: 0,
          } as any;
        } else {
          response = await admin
            .messaging()
            .sendEachForMulticast(fcmPayload);
        }
        if (response.failureCount > 0) {
          const failedTokens: string[] = [];
          response.responses.forEach((resp, idx) => {
            if (
              !resp.success &&
              resp.error?.code == "messaging/invalid-registration-token"
            ) {
              failedTokens.push(fcmTokens[idx]);
            }
          });

          await Promise.all(
            failedTokens.map((token) =>
              this.fcmTokensService.removeToken(data.userId, token),
            ),
          );
        }
      }

      await this.notificationsService.upsertNotification(
        data.userId,
        notification,
        NotificationStatus.SENT,
      );

      this.notificationsCounter.inc({
        status: "success",
        category: data.category,
      });

      this.redis.setex(`notif:${data.id}`, 3600, 1);

      channel.ack(originalMsg);
    } catch (error) {
      console.error("Error processing notification: ", error);

      this.notificationsCounter.inc({
        status: "error",
        category: data.category,
      });

      // Requeue once if it's not already a redelivery to handle transient errors
      const isRedelivered = originalMsg.fields.redelivered;
      channel.nack(originalMsg, false, !isRedelivered);
    } finally {
      this.activeNotificationsGauge.dec();
    }
  }

  @Get("sent-count")
  @ApiOperation({ summary: "Get amount of notifications with SENT state" })
  @ApiResponse({
    status: 200,
    description: "Returns amount of notifications",
    type: SentNotificationsAmountDTO,
  })
  async getSentNotifications(
    @Headers("X-User-Id") userId: string,
  ): Promise<SentNotificationsAmountDTO> {
    const amount = await this.notificationsService.getSentNotifications(userId);
    return { amount };
  }

  @Post("read-all")
  @ApiOperation({ summary: "Mark all user notifications as READ" })
  @ApiResponse({
    status: 200,
    description: "All notifications marked as read",
  })
  async markAllAsRead(@Headers("X-User-Id") userId: string) {
    await this.notificationsService.markAllNotificationsAsRead(userId);
    return { message: "All notifications marked as read successfully" };
  }

  @Get()
  @ApiOperation({ summary: "Get paginated user notifications" })
  @ApiResponse({
    status: 200,
    description: "Returns paginated notifications",
    type: PaginatedNotificationResponseDto,
  })
  async getUserNotifications(
    @Headers("X-User-Id") userId: string,
    @Query() query: PaginationQueryDto,
  ) {
    return this.notificationsService.getUserNotifications(
      userId,
      query.page,
      query.limit,
    );
  }

  @Get(":id")
  @ApiOperation({ summary: "Get a specific notification by ID" })
  @ApiResponse({
    status: 200,
    description: "Returns the notification",
    type: NotificationData,
  })
  @ApiResponse({ status: 404, description: "Notification not found" })
  async getNotificationById(
    @Headers("X-User-Id") userId: string,
    @Param("id") notificationId: string,
  ) {
    const notification = await this.notificationsService.getNotificationById(
      userId,
      notificationId,
    );
    if (!notification) {
      throw new NotFoundException(
        `Notification ${notificationId} not found for user ${userId}`,
      );
    }
    return notification;
  }

  @Patch(":id/status")
  @ApiOperation({ summary: "Update a notification status" })
  @ApiResponse({
    status: 200,
    description: "Notification status updated",
  })
  @ApiResponse({ status: 404, description: "Notification not found" })
  async updateNotificationStatus(
    @Headers("X-User-Id") userId: string,
    @Param("id") notificationId: string,
    @Body() updateDto: UpdateNotificationStatusDto,
  ) {
    const result = await this.notificationsService.updateNotificationStatus(
      userId,
      notificationId,
      updateDto.status,
    );

    if (result.matchedCount === 0) {
      throw new NotFoundException(
        `Notification ${notificationId} not found for user ${userId}`,
      );
    }

    return { message: "Notification status updated successfully" };
  }
}
