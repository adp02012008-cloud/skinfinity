import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuditLogSchema } from '../audit/schemas/audit-log.schema';
import { AuthModule } from '../auth/auth.module';
import { NotificationSchema } from '../notifications/schemas/notification.schema';
import { SessionSchema } from '../users/schemas/session.schema';
import { UserSchema } from '../users/schemas/user.schema';
import { AdminSystemController, NotificationsController } from './jobs.controller';
import { JobsService } from './jobs.service';
import { JobSchema } from './schemas/job.schema';
import { OutboxEventSchema } from './schemas/outbox-event.schema';

const hasMongoUri = Boolean(process.env.MONGODB_URI && process.env.MONGODB_URI.trim().length > 0);

@Module({
  imports: [
    AuthModule,
    ...(hasMongoUri
      ? [
          MongooseModule.forFeature([
            { name: 'Job', schema: JobSchema },
            { name: 'OutboxEvent', schema: OutboxEventSchema },
            { name: 'Notification', schema: NotificationSchema },
            { name: 'AuditLog', schema: AuditLogSchema },
            { name: 'Session', schema: SessionSchema },
            { name: 'User', schema: UserSchema },
          ]),
        ]
      : []),
  ],
  controllers: [NotificationsController, AdminSystemController],
  providers: [JobsService],
  exports: [JobsService],
})
export class JobsModule {}
