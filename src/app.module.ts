import { Module } from "@nestjs/common";

import { HealthModule } from "./health/health.module";
import { ConfigModule } from "@nestjs/config";
import { RedisModule } from "./redis/redis.module";

import configuration from "./config/configuration";

@Module({
  imports: [
    ConfigModule.forRoot({ load: [configuration], isGlobal: true }),
    HealthModule,
    RedisModule,
  ],
  controllers: [],
  providers: [],
})
export class AppModule {}
