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

@Controller()
export class NotificationsController {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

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
    //TODO: get fcmTokens of user from db
    //TODO: persist the notification with "PENDING" status in db
    //TODO: build payload for FCM
    //TODO: send notification to FCM with sendEachForMulticast
    //TODO: handle FCM errors (if some token is invalid, remove it from the db)
    //TODO: update notification status to "SENT" in db
    await this.redis.setex(data.id, 3600, 1);
    //TODO: ack manually to rabbitMQ
  }
}
