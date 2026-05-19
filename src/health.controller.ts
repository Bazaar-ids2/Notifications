import { Controller, Get } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';

@ApiTags('health')
@Controller('health')
export class HealthController {
  @Get()
  @ApiOperation({ summary: 'Check the status of the service' })
  check() {
    return { status: 'ok', timestamp: new Date().toISOString() };
  }
}
