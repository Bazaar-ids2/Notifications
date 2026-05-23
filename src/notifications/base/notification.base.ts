import { Prop } from "@nestjs/mongoose";
import {
  IsEnum,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
} from "class-validator";
import { NotificationCategory } from "../enums/notification-category.enum";

export class NotificationBase {
  @IsUUID("4")
  @Prop({ required: true, _id: true, unique: true })
  _id!: string;

  @IsNotEmpty()
  @IsString()
  @Prop({ required: true })
  title!: string;

  @IsOptional()
  @IsString()
  @Prop()
  body?: string;

  @IsEnum(NotificationCategory)
  @Prop({ type: String, enum: NotificationCategory, required: true })
  category!: NotificationCategory;

  @IsObject()
  @Prop({ type: Object })
  metadata!: Record<string, any>;
}
