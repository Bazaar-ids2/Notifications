import { Module } from "@nestjs/common";
import { NotificationsController } from "./notifications.controller";
import { MongodbModule } from "../mongodb/mongodb.module";
import { RedisModule } from "../redis/redis.module";
import { FCMTokensModule } from "../fcm-tokens/fcm-tokens.module";
import { MongooseModule } from "@nestjs/mongoose";
import {
  NotificationData,
  NotificationSchema,
} from "./schemas/notification.schema";

@Module({
  imports: [
    MongodbModule,
    RedisModule,
    FCMTokensModule,
    MongooseModule.forFeature([
      {
        name: NotificationData.name,
        schema: NotificationSchema,
      },
    ]),
  ],
  controllers: [NotificationsController],
})
export class NotificationsModule {}
