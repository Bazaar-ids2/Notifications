import { Module, Global } from "@nestjs/common";
import { Redis } from "@upstash/redis";

export const REDIS_CLIENT = "REDIS_CLIENT";

@Global()
@Module({
  providers: [
    {
      provide: REDIS_CLIENT,
      useFactory: () => {
        if (process.env.MOCK_SERVICES === "true") {
          console.info("MOCK_SERVICES is enabled. Initializing mock Redis client.");
          const mockStore = new Map<string, any>();
          return {
            exists: async (key: string) => {
              await new Promise((resolve) => setTimeout(resolve, 15)); // Simulate 15ms REST API latency
              return mockStore.has(key) ? 1 : 0;
            },
            setex: async (key: string, ttl: number, value: any) => {
              await new Promise((resolve) => setTimeout(resolve, 15)); // Simulate 15ms REST API latency
              mockStore.set(key, value);
              setTimeout(() => mockStore.delete(key), ttl * 1000);
              return "OK";
            },
            ping: async () => {
              await new Promise((resolve) => setTimeout(resolve, 5)); // Simulate 5ms REST API latency
              return "PONG";
            },
          } as unknown as Redis;
        }
        return Redis.fromEnv();
      },
    },
  ],
  exports: [REDIS_CLIENT],
})
export class RedisModule {}
