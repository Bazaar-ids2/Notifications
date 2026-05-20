import { EnvKey } from "./env.enum";

export default () => ({
  [EnvKey.PORT]: parseInt(process.env[EnvKey.PORT] || "3001"),
  [EnvKey.RABBITMQ_URL]: process.env[EnvKey.RABBITMQ_URL],
});
