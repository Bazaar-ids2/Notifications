import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { HydratedDocument } from "mongoose";

export type UserFCMTokensDocument = HydratedDocument<UserFCMTokens>;

@Schema()
class DeviceToken {
  @Prop({ required: true, unique: true, sparse: true })
  token!: string;

  @Prop({ required: true })
  updatedAt!: Date;
}

@Schema({ timestamps: true, collection: "fcm_tokens" })
export class UserFCMTokens {
  @Prop({ type: String })
  _id!: string;

  @Prop({ type: [DeviceToken], default: [] })
  tokens!: DeviceToken[];
}

export const UserFCMTokensSchema = SchemaFactory.createForClass(UserFCMTokens);
