import {
  IsUUID,
  IsString,
  IsOptional,
  IsNotEmpty,
  IsEnum,
  IsObject,
} from "class-validator";
import { NotificationCategory } from "../enums/notification-category.enum";

export class NotificationRequestDto {
  @IsUUID("4")
  id!: string;

  @IsString()
  userId!: string;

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
