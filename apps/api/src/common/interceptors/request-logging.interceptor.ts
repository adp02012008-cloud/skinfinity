import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import type { Response } from 'express';
import { Observable, tap } from 'rxjs';
import type { RequestWithId } from '../middleware/request-id.middleware';

function sanitizePath(url: string): string {
  // Strip query string to avoid logging tokens or personal search params
  return url.split('?')[0] || '/';
}

@Injectable()
export class RequestLoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const http = context.switchToHttp();
    const request = http.getRequest<RequestWithId>();
    const response = http.getResponse<Response>();
    const startTime = Date.now();

    const logCompletion = () => {
      const durationMs = Date.now() - startTime;
      const entry = {
        requestId: request.requestId ?? 'unknown',
        method: request.method,
        path: sanitizePath(request.originalUrl || request.url),
        statusCode: response.statusCode,
        durationMs,
        timestamp: new Date().toISOString(),
      };
      this.logger.log(JSON.stringify(entry));
    };

    return next.handle().pipe(
      tap({
        next: logCompletion,
        error: logCompletion,
      }),
    );
  }
}
