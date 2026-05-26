import { NestFactory } from "@nestjs/core";
import { SwaggerModule, DocumentBuilder } from "@nestjs/swagger";
import { AppModule } from "./app.module";
import { ConfigService } from "@nestjs/config";
import { EnvKey } from "./config/env.enum";
import { Transport, MicroserviceOptions } from "@nestjs/microservices";
import { ValidationPipe } from "@nestjs/common";

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    }),
  );

  const configService = app.get(ConfigService);
  const port = configService.get(EnvKey.PORT);
  const rabbitUrl = configService.get(EnvKey.RABBITMQ_URL);

  app.connectMicroservice<MicroserviceOptions>({
    transport: Transport.RMQ,
    options: {
      urls: [rabbitUrl],
      queue: "notifications_queue",
      queueOptions: { durable: false },
      noAck: false,
      deserializer: {
        deserialize(value) {
          if (value && value.pattern === undefined && value.data === undefined) {
            return { pattern: "send_notification", data: value };
          }
          return value;
        },
      },
    },
  });

  const config = new DocumentBuilder()
    .setTitle("Notifications Service")
    .setDescription("The Notifications microservice API description")
    .setVersion("1.0")
    .addTag("notifications")
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup("api", app, document);

  await app.startAllMicroservices();

  console.log("Notifications service (NestJS) starting...");
  await app.listen(port, "0.0.0.0");
  console.log(`Application is running on port: ${port}`);
  console.log(`Deployment URL: https://notifications-ovqf.onrender.com`);
}
bootstrap();
