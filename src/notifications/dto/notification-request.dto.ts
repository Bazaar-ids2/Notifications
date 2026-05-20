import { IsString, IsOptional, IsNotEmpty, IsEmail, IsEnum, IsObject } from "class-validator";
import { NotificationCategory } from "../enums/notification-category.enum";

export class NotificationRequestDto {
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
