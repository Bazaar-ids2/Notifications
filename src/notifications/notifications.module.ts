import { Module } from "@nestjs/common";
import { NotificationsController } from "./notifications.controller";
import { MongodbModule } from "../mongodb/mongodb.module";
import { RedisModule } from "../redis/redis.module";
import { FCMTokensModule } from "../fcm-tokens/fcm-tokens.module";
import { MongooseModule } from "@nestjs/mongoose";
import {
  UserNotifications,
  UserNotificationsSchema,
} from "./schemas/user-notifications.schema";
import { NotificationsRepository } from "./notifications.repository";
import { NotificationsService } from "./notifications.service";

@Module({
  imports: [
    MongodbModule,
    RedisModule,
    FCMTokensModule,
    MongooseModule.forFeature([
      {
        name: UserNotifications.name,
        schema: UserNotificationsSchema,
      },
    ]),
  ],
  controllers: [NotificationsController],
  providers: [NotificationsRepository, NotificationsService],
  exports: [NotificationsService],
})
export class NotificationsModule {}
