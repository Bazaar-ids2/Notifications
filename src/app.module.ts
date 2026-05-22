import { Module } from "@nestjs/common";

import { HealthModule } from "./health/health.module";
import { ConfigModule } from "@nestjs/config";
import { RedisModule } from "./redis/redis.module";

import configuration from "./config/configuration";
import { FCMTokensModule } from "./fcm-tokens/fcm-tokens.module";
import { MongodbModule } from "./mongodb/mongodb.module";
import { NotificationsModule } from "./notifications/notifications.module";

@Module({
  imports: [
    ConfigModule.forRoot({ load: [configuration], isGlobal: true }),
    HealthModule,
    RedisModule,
    FCMTokensModule,
    MongodbModule,
    NotificationsModule,
  ],
  controllers: [],
  providers: [],
})
export class AppModule {}
