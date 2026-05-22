import { Headers, Controller, Body, Post } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { FCMTokensService } from "./fcm-tokens.service";

@ApiTags("fcm-tokens")
@Controller("fcm-tokens")
export class FCMTokensController {
  constructor(private readonly service: FCMTokensService) {}

  @Post()
  async registerDeviceFCMToken(
    @Headers("X-User-Id") userId: string,
    @Body("token") token: string,
  ) {
    return this.service.registerFCMToken(userId, token);
  }
}
