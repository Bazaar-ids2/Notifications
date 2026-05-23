import { IsString, IsUUID } from "class-validator";
import { NotificationBase } from "../base/notification.base";
import { OmitType } from "@nestjs/swagger";

export class NotificationRequestDto extends OmitType(NotificationBase, [
  "_id",
] as const) {
  @IsUUID("4")
  id!: string;

  @IsString()
  userId!: string;
}
