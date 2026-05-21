import { Module } from "@nestjs/common";

import { HealthModule } from "./health/health.module";

import { ConfigModule } from "@nestjs/config";

import configuration from "./config/configuration";

@Module({
  imports: [
    ConfigModule.forRoot({ load: [configuration], isGlobal: true }),
    HealthModule,
  ],
  controllers: [],
  providers: [],
})
export class AppModule {}
