import { Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { RequirePermissions } from '../../common/decorators/auth-metadata.decorators';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import { AdminAccessGuard } from '../admin/admin-access.guard';
import { JwtAuthGuard, PermissionsGuard, type AuthContext } from '../auth/guards/auth.guards';
import { JobsService } from './jobs.service';

@ApiTags('notifications')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly jobsService: JobsService) {}

  @Get()
  list(@Req() req: Request & { user: AuthContext }, @Query('page') page?: string, @Query('limit') limit?: string) {
    return this.jobsService.listUserNotifications(
      req.user.userId,
      Math.max(1, Number(page) || 1),
      Math.min(50, Math.max(1, Number(limit) || 30)),
    );
  }

  @Get('unread-count')
  async unreadCount(@Req() req: Request & { user: AuthContext }) {
    const res = await this.jobsService.listUserNotifications(req.user.userId, 1, 1);
    return { unreadCount: res.unreadCount };
  }

  @Patch(':id/read')
  markRead(@Req() req: Request & { user: AuthContext }, @Param('id', ParseObjectIdPipe) id: string) {
    return this.jobsService.markNotificationRead(req.user.userId, id);
  }

  @Post('read-all')
  markAllRead(@Req() req: Request & { user: AuthContext }) {
    return this.jobsService.markAllNotificationsRead(req.user.userId);
  }
}

@ApiTags('system-admin')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, AdminAccessGuard, PermissionsGuard)
@Controller('admin/system')
export class AdminSystemController {
  constructor(private readonly jobsService: JobsService) {}

  @Get('jobs/summary')
  @RequirePermissions('audit.read')
  getSummary() {
    return this.jobsService.getJobsSummary();
  }

  @Get('jobs')
  @RequirePermissions('audit.read')
  listJobs(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('status') status?: string,
  ) {
    return this.jobsService.listAdminJobs(
      Math.max(1, Number(page) || 1),
      Math.min(50, Math.max(1, Number(limit) || 30)),
      status || undefined,
    );
  }

  @Post('jobs/:id/retry')
  @RequirePermissions('settings.manage')
  retryJob(@Req() req: Request & { user: AuthContext }, @Param('id', ParseObjectIdPipe) id: string) {
    return this.jobsService.retryDeadLetterJob(req.user.userId, id);
  }

  @Post('jobs/:id/cancel')
  @RequirePermissions('settings.manage')
  cancelJob(@Req() req: Request & { user: AuthContext }, @Param('id', ParseObjectIdPipe) id: string) {
    return this.jobsService.cancelJob(req.user.userId, id);
  }

  @Get('outbox')
  @RequirePermissions('audit.read')
  listOutbox(@Query('page') page?: string, @Query('limit') limit?: string) {
    return this.jobsService.listAdminOutbox(
      Math.max(1, Number(page) || 1),
      Math.min(50, Math.max(1, Number(limit) || 30)),
    );
  }

  @Get('health')
  @RequirePermissions('audit.read')
  async getHealth() {
    const summary = await this.jobsService.getJobsSummary();
    return { status: 'ok', queueSummary: summary, checkedAt: new Date().toISOString() };
  }
}
