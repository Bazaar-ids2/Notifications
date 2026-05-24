import { Prop } from "@nestjs/mongoose";
import { ApiProperty } from "@nestjs/swagger";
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
  @ApiProperty({ example: "550e8400-e29b-41d4-a716-446655440000" })
  @IsUUID("4")
  @Prop({ required: true, _id: true, unique: true, sparse: true })
  _id!: string;

  @ApiProperty({ example: "Order Shipped" })
  @IsNotEmpty()
  @IsString()
  @Prop({ required: true })
  title!: string;

  @ApiProperty({ example: "Your order #123 has been shipped.", required: false })
  @IsOptional()
  @IsString()
  @Prop()
  body?: string;

  @ApiProperty({ enum: NotificationCategory, example: NotificationCategory.ORDER_STATUS_CHANGED })
  @IsEnum(NotificationCategory)
  @Prop({ type: String, enum: NotificationCategory, required: true })
  category!: NotificationCategory;

  @ApiProperty({ example: { orderId: "123" } })
  @IsObject()
  @Prop({ type: Object })
  metadata!: Record<string, any>;
}
