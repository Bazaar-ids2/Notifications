import {
  IsUUID,
  IsString,
  IsOptional,
  IsNotEmpty,
  IsEmail,
  IsEnum,
  IsObject,
} from "class-validator";
import { NotificationCategory } from "../enums/notification-category.enum";

export class NotificationRequestDto {
  @IsUUID("4")
  id!: string;

  @IsEmail()
  recipientEmail!: string;

  @IsNotEmpty()
  @IsString()
  title!: string;

  @IsOptional()
  @IsString()
  body?: string;

  @IsEnum(NotificationCategory)
  category!: NotificationCategory;

  @IsObject()
  metadata!: Record<string, any>;
}
