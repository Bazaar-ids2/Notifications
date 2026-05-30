import { Module } from "@nestjs/common";
import { TerminusModule } from "@nestjs/terminus";
import { HealthController } from "./health.controller";
import { HealthService } from "./health.service";
import { RedisModule } from "../redis/redis.module";
import {
  PrometheusModule,
  makeGaugeProvider,
} from "@willsoto/nestjs-prometheus";

@Module({
  imports: [TerminusModule, RedisModule, PrometheusModule],
  controllers: [HealthController],
  providers: [
    HealthService,
    makeGaugeProvider({
      name: "service_health_status",
      help: "Health status of external services (1 for up, 0 for down)",
      labelNames: ["service"],
    }),
  ],
})
export class HealthModule {}
