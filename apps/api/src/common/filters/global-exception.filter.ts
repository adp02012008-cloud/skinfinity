import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import type { Response } from 'express';
import { Error as MongooseError } from 'mongoose';
import { ERROR_CODES, type ErrorCode } from '../constants/error-codes';
import type { RequestWithId } from '../middleware/request-id.middleware';

interface ErrorDetail {
  field?: string;
  message: string;
}

interface MongoDuplicateKeyError {
  code: number;
  keyPattern?: Record<string, unknown>;
}

function isMongoDuplicateKeyError(error: unknown): error is MongoDuplicateKeyError {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === 11000
  );
}

function statusToDefaultCode(statusCode: number): ErrorCode {
  switch (statusCode) {
    case HttpStatus.BAD_REQUEST:
      return ERROR_CODES.INVALID_REQUEST;
    case HttpStatus.UNAUTHORIZED:
      return ERROR_CODES.UNAUTHENTICATED;
    case HttpStatus.FORBIDDEN:
      return ERROR_CODES.FORBIDDEN;
    case HttpStatus.NOT_FOUND:
      return ERROR_CODES.RESOURCE_NOT_FOUND;
    case HttpStatus.CONFLICT:
      return ERROR_CODES.CONFLICT;
    case HttpStatus.TOO_MANY_REQUESTS:
      return ERROR_CODES.RATE_LIMIT_EXCEEDED;
    case HttpStatus.SERVICE_UNAVAILABLE:
      return ERROR_CODES.DATABASE_UNAVAILABLE;
    default:
      return ERROR_CODES.INTERNAL_SERVER_ERROR;
  }
}

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<RequestWithId>();
    const requestId = request.requestId ?? 'unknown';

    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let code: ErrorCode = ERROR_CODES.INTERNAL_SERVER_ERROR;
    let message = 'An unexpected server error occurred.';
    let details: ErrorDetail[] | undefined;

    if (exception instanceof ThrottlerException) {
      statusCode = HttpStatus.TOO_MANY_REQUESTS;
      code = ERROR_CODES.RATE_LIMIT_EXCEEDED;
      message = 'Too many requests. Please try again later.';
    } else if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      code = statusToDefaultCode(statusCode);
      const body = exception.getResponse();

      if (typeof body === 'string') {
        message = body;
      } else if (typeof body === 'object' && body !== null) {
        const record = body as Record<string, unknown>;
        if (typeof record.code === 'string' && record.code in ERROR_CODES) {
          code = record.code as ErrorCode;
        }
        if (Array.isArray(record.message)) {
          code = ERROR_CODES.VALIDATION_ERROR;
          message = 'The request contains invalid fields.';
          details = record.message.map((item) => ({ message: String(item) }));
        } else if (typeof record.message === 'string') {
          message = record.message;
        }
      }
    } else if (isMongoDuplicateKeyError(exception)) {
      statusCode = HttpStatus.CONFLICT;
      code = ERROR_CODES.DUPLICATE_RESOURCE;
      const fields = Object.keys(exception.keyPattern ?? {});
      message =
        fields.length > 0
          ? `A record with the same ${fields.join(', ')} already exists.`
          : 'A duplicate record already exists.';
      details = fields.map((field) => ({ field, message: 'Must be unique.' }));
    } else if (exception instanceof MongooseError.CastError) {
      statusCode = HttpStatus.BAD_REQUEST;
      code = ERROR_CODES.INVALID_IDENTIFIER;
      message = `Invalid identifier format for field "${exception.path}".`;
    } else if (exception instanceof MongooseError.ValidationError) {
      statusCode = HttpStatus.BAD_REQUEST;
      code = ERROR_CODES.VALIDATION_ERROR;
      message = 'Document validation failed.';
      details = Object.entries(exception.errors).map(([field, err]) => ({
        field,
        message: err.message,
      }));
    } else if (exception instanceof Error) {
      this.logger.error(`[${requestId}] ${exception.message}`, exception.stack);
    }

    response.status(statusCode).json({
      success: false,
      error: {
        code,
        message,
        ...(details ? { details } : {}),
      },
      requestId,
      timestamp: new Date().toISOString(),
    });
  }
}
