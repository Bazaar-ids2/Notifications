import { Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { MongooseModule } from "@nestjs/mongoose";
import { EnvKey } from "../config/env.enum";

@Module({
  imports: [
    MongooseModule.forRootAsync({
      useFactory: (configService: ConfigService) => ({
        uri: configService.get(EnvKey.MONGO_URI),
      }),
      inject: [ConfigService],
    }),
  ],
})
export class MongodbModule {}
