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
import {
  PrometheusModule,
  makeCounterProvider,
  makeGaugeProvider,
} from "@willsoto/nestjs-prometheus";

@Module({
  imports: [
    MongodbModule,
    RedisModule,
    FCMTokensModule,
    PrometheusModule,
    MongooseModule.forFeature([
      {
        name: UserNotifications.name,
        schema: UserNotificationsSchema,
      },
    ]),
  ],
  controllers: [NotificationsController],
  providers: [
    NotificationsRepository,
    NotificationsService,
    makeCounterProvider({
      name: "notifications_total",
      help: "Total number of notifications processed",
      labelNames: ["status", "category"],
    }),
    makeGaugeProvider({
      name: "active_notifications_processing",
      help: "Number of notifications currently being processed",
    }),
  ],
  exports: [NotificationsService],
})
export class NotificationsModule {}
