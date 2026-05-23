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

  @IsString()
  @Prop({ required: true })
  userId!: string;

  @IsNotEmpty()
  @IsString()
  @Prop({ required: true })
  title!: string;

  @IsOptional()
  @IsString()
  @Prop()
  body?: string;

  @IsEnum(NotificationCategory)
  @Prop({ enum: NotificationCategory, required: true })
  category!: NotificationCategory;

  @IsObject()
  @Prop()
  metadata!: Record<string, any>;
}
