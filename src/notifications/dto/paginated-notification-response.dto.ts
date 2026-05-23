import { ApiProperty } from "@nestjs/swagger";
import { NotificationData } from "../schemas/user-notifications.schema";

export class PaginatedNotificationResponseDto {
  @ApiProperty({ type: [NotificationData] })
  data!: NotificationData[];

  @ApiProperty({ example: 100 })
  total!: number;

  @ApiProperty({ example: 1 })
  page!: number;

  @ApiProperty({ example: 10 })
  limit!: number;

  @ApiProperty({ example: 10 })
  totalPages!: number;
}
