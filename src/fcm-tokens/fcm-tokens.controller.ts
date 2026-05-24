import { Headers, Controller, Body, Post } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { FCMTokensService } from "./fcm-tokens.service";
import { RegisterFCMTokenDto } from "./dto/register-fcm-token.dto";

@ApiTags("fcm-tokens")
@Controller("fcm-tokens")
export class FCMTokensController {
  constructor(private readonly service: FCMTokensService) {}

  @Post()
  async registerDeviceFCMToken(
    @Headers("X-User-Id") userId: string,
    @Body() registerDto: RegisterFCMTokenDto,
  ) {
    return this.service.registerFCMToken(userId, registerDto.token);
  }
}
