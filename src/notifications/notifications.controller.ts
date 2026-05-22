import { Controller, Inject } from "@nestjs/common";
import {
  MessagePattern,
  Payload,
  Ctx,
  RmqContext,
} from "@nestjs/microservices";
import { NotificationRequestDto } from "./dto/notification-request.dto";
import { REDIS_CLIENT } from "../redis/redis.module";
import { Redis } from "@upstash/redis";
import { FCMTokensService } from "../fcm-tokens/fcm-tokens.service";
import * as admin from "firebase-admin";

@Controller()
export class NotificationsController {
  constructor(
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    private readonly fcmTokensService: FCMTokensService,
  ) {}

  @MessagePattern("send_notification")
  async handleNotification(
    @Payload() data: NotificationRequestDto,
    @Ctx() context: RmqContext,
  ) {
    const channel = context.getChannelRef();
    const originalMsg = context.getMessage();

    console.debug("Received notification request: ", data);

    const exists = await this.redis.exists(`notif:${data.id}`);
    if (exists) {
      console.info("Notification already sent: ", data.id);
      return;
    }

    const fcmTokens = await this.fcmTokensService.getTokens(data.userId);
    //TODO: persist the notification with "PENDING" status in db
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
        },
      },
    };
    const response = await admin.messaging().sendEachForMulticast(fcmPayload);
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

      for (const token of failedTokens) {
        this.fcmTokensService.removeToken(data.userId, token);
      }
    }
    //TODO: update notification status to "SENT" in db
    await this.redis.setex(data.id, 3600, 1);
    //TODO: ack manually to rabbitMQ
  }
}
