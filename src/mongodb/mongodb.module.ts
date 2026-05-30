import { Module, OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { MongooseModule, InjectConnection } from "@nestjs/mongoose";
import { EnvKey } from "../config/env.enum";
import { Connection } from "mongoose";
import { monitorMongoDBDriver } from "@christiangalsterer/mongodb-driver-prometheus-exporter";
import * as promClient from "prom-client";

@Module({
  imports: [
    MongooseModule.forRootAsync({
      useFactory: (configService: ConfigService) => ({
        uri: configService.get(EnvKey.MONGO_URI),
        monitorCommands: true,
      }),
      inject: [ConfigService],
    }),
  ],
})
export class MongodbModule implements OnModuleInit {
  constructor(@InjectConnection() private readonly connection: Connection) {}

  onModuleInit() {
    const client = this.connection.getClient();
    monitorMongoDBDriver(client, promClient.register, {
      prefix: "mongodb_",
    });
  }
}
