import { ApiProperty } from "@nestjs/swagger";
import { IsEnum } from "class-validator";
import { NotificationStatus } from "../enums/notification-status.enum";

export class UpdateNotificationStatusDto {
  @ApiProperty({ enum: NotificationStatus, example: NotificationStatus.READ })
  @IsEnum(NotificationStatus)
  status!: NotificationStatus;
}
