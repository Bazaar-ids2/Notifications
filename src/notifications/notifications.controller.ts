import { Controller } from "@nestjs/common";
import {
  MessagePattern,
  Payload,
  Ctx,
  RmqContext,
} from "@nestjs/microservices";
import { NotificationRequestDto } from "./dto/notification-request.dto";

@Controller()
export class NotificationsController {
  @MessagePattern("send_notification")
  async handleNotification(
    @Payload() data: NotificationRequestDto,
    @Ctx() context: RmqContext,
  ) {
    const channel = context.getChannelRef();
    const originalMsg = context.getMessage();

    console.debug("Received notification request: ", data);

    //TODO: check if the notification was already sent using Redis
    //TODO: get fcmTokens of user from db
    //TODO: persist the notification with "PENDING" status in db
    //TODO: build payload for FCM
    //TODO: send notification to FCM with sendEachForMulticast
    //TODO: handle FCM errors (if some token is invalid, remove it from the db)
    //TODO: persist the notification with "SENT" status in db
    //TODO: mark the notification as sent in Redis
    //TODO: ack manually to rabbitMQ
  }
}
