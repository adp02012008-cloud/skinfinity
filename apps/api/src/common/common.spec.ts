import { BadRequestException, HttpStatus, NotFoundException } from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import { Error as MongooseError, Types } from 'mongoose';
import { ERROR_CODES } from './constants/error-codes';
import { buildPaginationMeta } from './dto/pagination.dto';
import { GlobalExceptionFilter } from './filters/global-exception.filter';
import { sanitizeOrGenerateRequestId } from './middleware/request-id.middleware';
import { ParseObjectIdPipe } from './pipes/parse-object-id.pipe';
import { buildSortSpec, escapeRegex } from './utils/filter-safety.util';
import { resolveAllowedCorsOrigins, validateEnv } from '../config/env.validation';

function createMockHost() {
  const json = jest.fn();
  const status = jest.fn(() => ({ json }));
  const host = {
    switchToHttp: () => ({
      getResponse: () => ({ status }),
      getRequest: () => ({ requestId: 'req-12345678' }),
    }),
  };
  return { host: host as never, status, json };
}

describe('Phase 4 common API infrastructure', () => {
  it('validates or safely regenerates X-Request-ID', () => {
    expect(sanitizeOrGenerateRequestId('valid-req_12345')).toBe('valid-req_12345');
    const malicious = sanitizeOrGenerateRequestId('bad\r\nInjected: true');
    expect(malicious).not.toContain('\n');
    expect(malicious).toMatch(/^[a-f0-9-]{36}$/);
  });

  it('validates MongoDB ObjectId parameters via ParseObjectIdPipe', () => {
    const pipe = new ParseObjectIdPipe();
    const id = '507f1f77bcf86cd799439011';
    expect(pipe.transform(id)).toBeInstanceOf(Types.ObjectId);
    expect(() => pipe.transform('not-an-id')).toThrow(BadRequestException);
  });

  it('computes safe pagination metadata', () => {
    expect(buildPaginationMeta(1, 20, 0)).toEqual({ page: 1, limit: 20, total: 0, totalPages: 0 });
    expect(buildPaginationMeta(2, 10, 25)).toEqual({ page: 2, limit: 10, total: 25, totalPages: 3 });
    expect(buildPaginationMeta(-5, 999, 50)).toEqual({ page: 1, limit: 100, total: 50, totalPages: 1 });
  });

  it('escapes regex metacharacters and restricts sort fields to allowlist', () => {
    expect(escapeRegex('serum (30ml) + vit-c?')).toBe('serum \\(30ml\\) \\+ vit-c\\?');
    expect(buildSortSpec('price', 'asc', ['price', 'createdAt'])).toEqual({ price: 1 });
    expect(buildSortSpec('$where', 'desc', ['price', 'createdAt'])).toEqual({ createdAt: -1 });
  });

  it('formats standard error envelopes cleanly in GlobalExceptionFilter', () => {
    const filter = new GlobalExceptionFilter();

    const notFound = createMockHost();
    filter.catch(new NotFoundException('Product not found'), notFound.host);
    expect(notFound.status).toHaveBeenCalledWith(HttpStatus.NOT_FOUND);
    expect(notFound.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        requestId: 'req-12345678',
        error: expect.objectContaining({ code: ERROR_CODES.RESOURCE_NOT_FOUND }),
      }),
    );

    const rateLimit = createMockHost();
    filter.catch(new ThrottlerException(), rateLimit.host);
    expect(rateLimit.status).toHaveBeenCalledWith(HttpStatus.TOO_MANY_REQUESTS);
    expect(rateLimit.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        error: expect.objectContaining({ code: ERROR_CODES.RATE_LIMIT_EXCEEDED }),
      }),
    );

    const duplicate = createMockHost();
    filter.catch({ code: 11000, keyPattern: { normalizedEmail: 1 } }, duplicate.host);
    expect(duplicate.status).toHaveBeenCalledWith(HttpStatus.CONFLICT);
    expect(duplicate.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        error: expect.objectContaining({ code: ERROR_CODES.DUPLICATE_RESOURCE }),
      }),
    );

    const castErr = createMockHost();
    filter.catch(new MongooseError.CastError('ObjectId', 'bad', '_id'), castErr.host);
    expect(castErr.status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
    expect(castErr.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        error: expect.objectContaining({ code: ERROR_CODES.INVALID_IDENTIFIER }),
      }),
    );
  });

  it('enforces required production secrets and resolves CORS origins', () => {
    expect(() => validateEnv({ NODE_ENV: 'production' })).toThrow(/MONGODB_URI/);
    const devEnv = validateEnv({
      NODE_ENV: 'development',
      CORS_ALLOWED_ORIGINS: 'http://localhost:5173, http://localhost:5174',
    });
    expect(resolveAllowedCorsOrigins(devEnv)).toEqual([
      'http://localhost:5173',
      'http://localhost:5174',
      'http://localhost:5175',
    ]);
  });
});
