import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { HealthResponse } from '@marketplace/shared-types';
import { DatabaseHealthService } from '../../database/database-health.service';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(private readonly databaseHealth: DatabaseHealthService) {}

  @Get()
  @ApiOperation({ summary: 'Check API service liveness' })
  @ApiOkResponse({
    description: 'API process is healthy',
    schema: {
      type: 'object',
      properties: {
        status: { type: 'string', example: 'ok' },
        service: { type: 'string', example: 'skinfinity-api' },
      },
    },
  })
  getHealth(): HealthResponse {
    return {
      status: 'ok',
      service: 'skinfinity-api',
    };
  }

  @Get('ready')
  @ApiOperation({ summary: 'Check API readiness including database status' })
  getReadiness() {
    const db = this.databaseHealth.getHealth();
    return {
      status: db.status === 'connected' ? 'ok' : 'degraded',
      service: 'skinfinity-api',
      database: db.status,
    };
  }
}
