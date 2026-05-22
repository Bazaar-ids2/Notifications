import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import {
  UserFCMTokens,
  UserFCMTokensDocument,
} from "./schemas/user-fcm-tokens.schema";
import { Model } from "mongoose";

@Injectable()
export class FCMTokensRepository {
  constructor(
    @InjectModel(UserFCMTokens.name)
    private userFCMModel: Model<UserFCMTokensDocument>,
  ) {}

  async addFCMTokenToUser(userId: string, token: string) {
    return this.userFCMModel
      .findByIdAndUpdate(
        userId,
        {
          $addToSet: {
            tokens: { token, updatedAt: new Date() },
          },
        },
        { upsert: true, new: true },
      )
      .exec();
  }
}
