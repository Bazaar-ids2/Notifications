import { Injectable, Inject, OnModuleInit } from "@nestjs/common";
import {
  HealthCheckService,
  MongooseHealthIndicator,
  MicroserviceHealthIndicator,
} from "@nestjs/terminus";
import { InjectMetric } from "@willsoto/nestjs-prometheus";
import { Gauge } from "prom-client";
import { REDIS_CLIENT } from "../redis/redis.module";
import { Redis } from "@upstash/redis";
import { ConfigService } from "@nestjs/config";
import { EnvKey } from "../config/env.enum";
import { Transport } from "@nestjs/microservices";

@Injectable()
export class HealthService implements OnModuleInit {
  constructor(
    private health: HealthCheckService,
    private mongoose: MongooseHealthIndicator,
    private microservice: MicroserviceHealthIndicator,
    private configService: ConfigService,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    @InjectMetric("service_health_status")
    private readonly healthGauge: Gauge,
  ) {}

  onModuleInit() {
    // Start periodic health checks to keep Prometheus metrics updated
    setInterval(() => this.runChecks(), 30000);
    this.runChecks();
  }

  async runChecks() {
    const checks = [
      { name: "mongodb", check: () => this.mongoose.pingCheck("mongodb") },
      {
        name: "rabbitmq",
        check: () =>
          this.microservice.pingCheck("rabbitmq", {
            transport: Transport.RMQ,
            options: {
              urls: [this.configService.get(EnvKey.RABBITMQ_URL)],
            },
          }),
      },
      { name: "redis", check: () => this.checkRedis() },
    ];

    for (const { name, check } of checks) {
      try {
        await check();
        this.healthGauge.set({ service: name }, 1);
      } catch (error) {
        this.healthGauge.set({ service: name }, 0);
      }
    }
  }

  private async checkRedis() {
    try {
      const res = await this.redis.ping();
      if (res !== "PONG") {
        throw new Error("Redis ping failed");
      }
      return { redis: { status: "up" as const } };
    } catch (error) {
      throw new Error(
        `Redis check failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async getHealth() {
    return this.health.check([
      () => this.mongoose.pingCheck("mongodb"),
      () =>
        this.microservice.pingCheck("rabbitmq", {
          transport: Transport.RMQ,
          options: {
            urls: [this.configService.get(EnvKey.RABBITMQ_URL)],
          },
        }),
      () => this.checkRedis(),
    ]);
  }
}
