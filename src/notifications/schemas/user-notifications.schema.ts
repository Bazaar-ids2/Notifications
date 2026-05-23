import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { HydratedDocument } from "mongoose";
import { NotificationStatus } from "../enums/notification-status.enum";
import { NotificationBase } from "../base/notification.base";
import { ApiProperty } from "@nestjs/swagger";

export type UserNotificationsDocument = HydratedDocument<UserNotifications>;

@Schema()
export class NotificationData extends NotificationBase {
  @ApiProperty({ enum: NotificationStatus, example: NotificationStatus.SENT })
  @Prop({ required: true, type: String, enum: NotificationStatus })
  status!: NotificationStatus;
}

@Schema({ timestamps: true, collection: "user-notifications" })
export class UserNotifications {
  @Prop({ type: String })
  _id!: string;

  @Prop({ type: [NotificationData], default: [] })
  notifications!: NotificationData[];
}
export const UserNotificationsSchema =
  SchemaFactory.createForClass(UserNotifications);
