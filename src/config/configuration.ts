import { EnvKey } from "./env.enum";

export default () => ({
  [EnvKey.PORT]: parseInt(process.env[EnvKey.PORT] || "3001"),
  [EnvKey.RABBITMQ_URL]: process.env[EnvKey.RABBITMQ_URL],
  [EnvKey.REDIS_REST_TOKEN]: process.env[EnvKey.REDIS_REST_TOKEN],
  [EnvKey.REDIS_REST_URL]: process.env[EnvKey.REDIS_REST_URL],
  [EnvKey.MONGO_URI]: process.env[EnvKey.MONGO_URI],
  [EnvKey.FIREBASE_SERVICE_ACCOUNT]:
    process.env[EnvKey.FIREBASE_SERVICE_ACCOUNT],
});
