import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { HydratedDocument } from "mongoose";
import { NotificationStatus } from "../enums/notification-status.enum";
import { NotificationBase } from "../base/notification.base";

export type UserNotificationsDocument = HydratedDocument<UserNotifications>;

@Schema()
export class NotificationData extends NotificationBase {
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
