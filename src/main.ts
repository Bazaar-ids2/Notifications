import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  console.log('Notifications service (NestJS) starting...');
  await app.listen(3001);
  console.log('Application is running on: http://localhost:3001');
}
bootstrap();
