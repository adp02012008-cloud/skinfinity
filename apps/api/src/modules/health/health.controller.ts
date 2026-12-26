import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiServiceUnavailableResponse, ApiTags } from '@nestjs/swagger';
import type { HealthResponse } from '@marketplace/shared-types';
import type { Response } from 'express';
import { Public } from '../../common/decorators/auth-metadata.decorators';
import { DatabaseHealthService } from '../../database/database-health.service';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(private readonly databaseHealth: DatabaseHealthService) {}

  @Public()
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

  @Public()
  @Get('ready')
  @ApiOperation({ summary: 'Check API readiness including database status' })
  @ApiOkResponse({ description: 'API and database are ready' })
  @ApiServiceUnavailableResponse({ description: 'Database is not connected' })
  getReadiness(@Res({ passthrough: true }) res?: Response) {
    const db = this.databaseHealth.getHealth();
    const ready = db.status === 'connected';
    if (res && !ready) {
      res.status(HttpStatus.SERVICE_UNAVAILABLE);
    }
    return {
      status: ready ? 'ok' : 'degraded',
      service: 'skinfinity-api',
      database: db.status,
    };
  }
}
