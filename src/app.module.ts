import { Module } from "@nestjs/common";

import { HealthModule } from "./health/health.module";
import { ConfigModule } from "@nestjs/config";
import { RedisModule } from "./redis/redis.module";
import {
  PrometheusModule,
  makeHistogramProvider,
  makeGaugeProvider,
} from "@willsoto/nestjs-prometheus";

import configuration from "./config/configuration";
import { FCMTokensModule } from "./fcm-tokens/fcm-tokens.module";
import { MongodbModule } from "./mongodb/mongodb.module";
import { NotificationsModule } from "./notifications/notifications.module";
import { APP_INTERCEPTOR } from "@nestjs/core";
import { MetricsInterceptor } from "./common/interceptors/metrics.interceptor";

@Module({
  imports: [
    ConfigModule.forRoot({ load: [configuration], isGlobal: true }),
    HealthModule,
    RedisModule,
    FCMTokensModule,
    MongodbModule,
    NotificationsModule,
    PrometheusModule.register({
      path: "/metrics",
      defaultLabels: {
        app: "notifications-service",
      },
    }),
  ],
  controllers: [],
  providers: [
    makeHistogramProvider({
      name: "http_request_duration_seconds",
      help: "Duration of HTTP requests in seconds",
      labelNames: ["method", "route", "status_code"],
      buckets: [0.1, 0.3, 0.5, 0.7, 1, 3, 5, 10],
    }),
    makeGaugeProvider({
      name: "active_requests",
      help: "Number of active HTTP requests",
    }),
    makeGaugeProvider({
      name: "active_notifications_processing",
      help: "Number of notifications currently being processed",
    }),
    makeGaugeProvider({
      name: "service_health_status",
      help: "Health status of external services (1 for up, 0 for down)",
      labelNames: ["service"],
    }),
    {
      provide: APP_INTERCEPTOR,
      useClass: MetricsInterceptor,
    },
  ],
})
export class AppModule {}
