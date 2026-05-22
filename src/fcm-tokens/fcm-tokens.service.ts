import { Injectable } from "@nestjs/common";
import { FCMTokensRepository } from "./fcm-tokens.repository";

@Injectable()
export class FCMTokensService {
  constructor(private readonly repository: FCMTokensRepository) {}
  async registerFCMToken(userId: string, token: string) {
    return this.repository.addFCMTokenToUser(userId, token);
  }
}
