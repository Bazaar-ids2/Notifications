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
    // First, remove the token from ANY user that might have it (to ensure uniqueness and update timestamp)
    await this.userFCMModel.updateMany(
      { "tokens.token": token },
      { $pull: { tokens: { token } } },
    );

    // Then add it to the target user with the new timestamp
    return this.userFCMModel
      .findByIdAndUpdate(
        userId,
        {
          $push: {
            tokens: { token, updatedAt: new Date() },
          },
        },
        { upsert: true, returnDocument: "after" },
      )
      .exec();
  }

  async getTokensOfUser(userId: string): Promise<string[]> {
    const userDoc = await this.userFCMModel.findById(userId).exec();
    return userDoc ? userDoc.tokens.map((t) => t.token) : [];
  }

  async removeTokenOfUser(userId: string, token: string) {
    return this.userFCMModel
      .findByIdAndUpdate(
        userId,
        {
          $pull: { tokens: { token } },
        },
        { returnDocument: "after" },
      )
      .exec();
  }
}
