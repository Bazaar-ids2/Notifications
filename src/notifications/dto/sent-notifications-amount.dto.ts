import { ApiProperty } from "@nestjs/swagger";
import { IsInt } from "class-validator";

export class SentNotificationsAmountDTO {
  @ApiProperty({ example: 10 })
  @IsInt()
  amount!: number;
}
