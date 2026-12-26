import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import * as jwt from 'jsonwebtoken';
import type { PortalContext } from '@marketplace/shared-types';
import { ERROR_CODES } from '../../../common/constants/error-codes';
import type { AppEnv } from '../../../config/env.validation';

export interface AccessTokenPayload {
  sub: string;
  sid: string;
  portal: PortalContext;
  typ: 'access' | 'mfa_challenge';
  jti: string;
  iss: string;
  aud: string;
  iat?: number;
  exp?: number;
}

@Injectable()
export class TokenService {
  constructor(private readonly configService: ConfigService<AppEnv, true>) {}

  private getAccessSecret(): string {
    const secret = this.configService.get('JWT_ACCESS_SECRET', { infer: true });
    if (!secret || secret.length < 32) {
      throw new Error('JWT_ACCESS_SECRET must be configured with at least 32 characters');
    }
    return secret;
  }

  private getIssuer(): string {
    return 'skinfinity-api';
  }

  private getAudience(portal: PortalContext): string {
    return `skinfinity-${portal.toLowerCase()}`;
  }

  signAccessToken(userId: string, sessionId: string, portal: PortalContext): { token: string; expiresInSeconds: number } {
    const expiresInSeconds = portal === 'ADMIN' ? 600 : 900; // 10m admin, 15m buyer/seller
    const token = jwt.sign(
      {
        sid: sessionId,
        portal,
        typ: 'access',
      },
      this.getAccessSecret(),
      {
        algorithm: 'HS256',
        subject: userId,
        issuer: this.getIssuer(),
        audience: this.getAudience(portal),
        jwtid: randomUUID(),
        expiresIn: expiresInSeconds,
      },
    );
    return { token, expiresInSeconds };
  }

  signMfaChallengeToken(userId: string): string {
    return jwt.sign(
      {
        sid: 'mfa-pending',
        portal: 'ADMIN',
        typ: 'mfa_challenge',
      },
      this.getAccessSecret(),
      {
        algorithm: 'HS256',
        subject: userId,
        issuer: this.getIssuer(),
        audience: this.getAudience('ADMIN'),
        jwtid: randomUUID(),
        expiresIn: 300, // 5 min single-purpose MFA challenge
      },
    );
  }

  verifyAccessToken(token: string, expectedPortal?: PortalContext): AccessTokenPayload {
    try {
      const options: jwt.VerifyOptions = {
        algorithms: ['HS256'],
        issuer: this.getIssuer(),
        ...(expectedPortal ? { audience: this.getAudience(expectedPortal) } : {}),
      };
      const payload = jwt.verify(token, this.getAccessSecret(), options) as AccessTokenPayload;
      if (payload.typ !== 'access' || !payload.sub || !payload.sid) {
        throw new Error('Invalid token type');
      }
      return payload;
    } catch {
      throw new UnauthorizedException({
        code: ERROR_CODES.UNAUTHENTICATED,
        message: 'Invalid or expired access token.',
      });
    }
  }

  verifyMfaChallengeToken(token: string): AccessTokenPayload {
    try {
      const payload = jwt.verify(token, this.getAccessSecret(), {
        algorithms: ['HS256'],
        issuer: this.getIssuer(),
        audience: this.getAudience('ADMIN'),
      }) as AccessTokenPayload;
      if (payload.typ !== 'mfa_challenge' || !payload.sub) {
        throw new Error('Invalid MFA challenge token');
      }
      return payload;
    } catch {
      throw new UnauthorizedException({
        code: ERROR_CODES.UNAUTHENTICATED,
        message: 'Invalid or expired MFA challenge token.',
      });
    }
  }
}
