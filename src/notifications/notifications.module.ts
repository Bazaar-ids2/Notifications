import { Module } from "@nestjs/common";
import { NotificationsController } from "./notifications.controller";
import { MongodbModule } from "../mongodb/mongodb.module";
import { RedisModule } from "../redis/redis.module";
import { FCMTokensModule } from "../fcm-tokens/fcm-tokens.module";

@Module({
  imports: [MongodbModule, RedisModule, FCMTokensModule],
  controllers: [NotificationsController],
})
export class NotificationsModule {}
