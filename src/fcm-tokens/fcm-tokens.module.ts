import { Module } from "@nestjs/common";
import { FCMTokensController } from "./fcm-tokens.controller";
import { FCMTokensService } from "./fcm-tokens.service";
import { FCMTokensRepository } from "./fcm-tokens.repository";
import { MongooseModule } from "@nestjs/mongoose";
import {
  UserFCMTokens,
  UserFCMTokensSchema,
} from "./schemas/user-fcm-tokens.schema";

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: UserFCMTokens.name, schema: UserFCMTokensSchema },
    ]),
  ],
  controllers: [FCMTokensController],
  providers: [FCMTokensService, FCMTokensRepository],
  exports: [FCMTokensService],
})
export class FCMTokensModule {}
