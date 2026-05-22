import { Injectable } from "@nestjs/common";
import { FCMTokensRepository } from "./fcm-tokens.repository";

@Injectable()
export class FCMTokensService {
  constructor(private readonly repository: FCMTokensRepository) {}

  async registerFCMToken(userId: string, token: string) {
    return this.repository.addFCMTokenToUser(userId, token);
  }

  async getTokens(userId: string): Promise<string[]> {
    return this.repository.getTokensOfUser(userId);
  }

  async removeToken(userId: string, token: string) {
    return this.repository.removeTokenOfUser(userId, token);
  }
}
