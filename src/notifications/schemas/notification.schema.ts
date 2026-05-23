import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { HydratedDocument } from "mongoose";
import { NotificationStatus } from "../enums/notification-status.enum";
import { NotificationBase } from "../base/notification.base";

export type NotificationDocument = HydratedDocument<Notification>;

@Schema({ timestamps: true, collection: "notifications" })
export class Notification extends NotificationBase {
  @Prop({ required: true, enum: NotificationStatus })
  status!: NotificationStatus;
}
export const NotificationSchema = SchemaFactory.createForClass(Notification);
