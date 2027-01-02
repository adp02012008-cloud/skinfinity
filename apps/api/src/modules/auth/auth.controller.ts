import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { Types } from 'mongoose';
import { Public } from '../../common/decorators/auth-metadata.decorators';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import type { RequestWithId } from '../../common/middleware/request-id.middleware';
import {
  AddressDto,
  ChangePasswordDto,
  ForgotPasswordDto,
  LoginDto,
  MfaConfirmDto,
  MfaVerifyDto,
  RegisterDto,
  ResetPasswordDto,
  SellerRegisterDto,
  UpdateProfileDto,
} from './dto/auth.dto';
import { CurrentUser, JwtAuthGuard, type AuthContext } from './guards/auth.guards';
import { AuthService } from './services/auth.service';
import type { PortalContext } from '@marketplace/shared-types';

const REFRESH_COOKIE_BY_PORTAL: Record<PortalContext, string> = {
  BUYER: 'skinfinity_buyer_rt',
  SELLER: 'skinfinity_seller_rt',
  ADMIN: 'skinfinity_admin_rt',
};

function getRefreshCookieName(portal: PortalContext): string {
  return REFRESH_COOKIE_BY_PORTAL[portal] ?? REFRESH_COOKIE_BY_PORTAL.BUYER;
}

function setRefreshCookie(res: Response, portal: PortalContext, token: string | undefined): void {
  if (!token) return;
  res.cookie(getRefreshCookieName(portal), token, {
    httpOnly: true,
    secure: process.env.AUTH_COOKIE_SECURE === 'true' || process.env.NODE_ENV === 'production',
    sameSite: (process.env.AUTH_COOKIE_SAME_SITE as 'lax' | 'strict' | 'none') || 'lax',
    path: '/api/v1/auth',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

function clearRefreshCookie(res: Response, portal: PortalContext): void {
  res.clearCookie(getRefreshCookieName(portal), {
    httpOnly: true,
    secure: process.env.AUTH_COOKIE_SECURE === 'true' || process.env.NODE_ENV === 'production',
    sameSite: (process.env.AUTH_COOKIE_SAME_SITE as 'lax' | 'strict' | 'none') || 'lax',
    path: '/api/v1/auth',
  });
}

function parsePortalHeader(raw: string | string[] | undefined): PortalContext {
  const value = (Array.isArray(raw) ? raw[0] : raw)?.toUpperCase();
  if (value === 'SELLER' || value === 'ADMIN') {
    return value;
  }
  return 'BUYER';
}

function isNativeKeystoreTransport(req: Request, portal: PortalContext): boolean {
  if (portal === 'ADMIN') {
    // Admin stays strictly web-only HttpOnly cookie + MFA.
    return false;
  }
  const raw = req.headers['x-auth-transport'];
  const value = (Array.isArray(raw) ? raw[0] : raw)?.toLowerCase();
  return value === 'native-keystore';
}

@ApiTags('Authentication')
@Controller()
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @Post('auth/register')
  @ApiOperation({ summary: 'Register a new buyer account' })
  async register(@Body() dto: RegisterDto, @Req() req: RequestWithId & Request, @Res({ passthrough: true }) res: Response) {
    const result = await this.authService.registerBuyer(dto, req.headers['user-agent'], req.requestId);
    setRefreshCookie(res, 'BUYER', result.rawRefreshToken);
    const data = isNativeKeystoreTransport(req, 'BUYER')
      ? { ...result.response, refreshToken: result.rawRefreshToken }
      : result.response;
    return { success: true, data };
  }

  @Public()
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @Post('auth/login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Sign in (buyer portal)' })
  async login(@Body() dto: LoginDto, @Req() req: RequestWithId & Request, @Res({ passthrough: true }) res: Response) {
    const result = await this.authService.login(dto, 'BUYER', req.headers['user-agent'], req.requestId);
    setRefreshCookie(res, 'BUYER', result.rawRefreshToken);
    const data = isNativeKeystoreTransport(req, 'BUYER')
      ? { ...result.response, refreshToken: result.rawRefreshToken }
      : result.response;
    return { success: true, data };
  }

  @Public()
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @Post('seller/register')
  @ApiOperation({ summary: 'Register a new seller store (pending admin approval)' })
  async registerSeller(
    @Body() dto: SellerRegisterDto,
    @Req() req: RequestWithId & Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.registerSeller(dto, undefined, req.headers['user-agent'], req.requestId);
    setRefreshCookie(res, 'SELLER', result.rawRefreshToken);
    const base = { ...result.response, seller: result.seller };
    const data = isNativeKeystoreTransport(req, 'SELLER')
      ? { ...base, refreshToken: result.rawRefreshToken }
      : base;
    return { success: true, data };
  }

  @Public()
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @Post('seller/auth/login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Sign in (seller portal)' })
  async sellerLogin(@Body() dto: LoginDto, @Req() req: RequestWithId & Request, @Res({ passthrough: true }) res: Response) {
    const result = await this.authService.login(dto, 'SELLER', req.headers['user-agent'], req.requestId);
    setRefreshCookie(res, 'SELLER', result.rawRefreshToken);
    const data = isNativeKeystoreTransport(req, 'SELLER')
      ? { ...result.response, refreshToken: result.rawRefreshToken }
      : result.response;
    return { success: true, data };
  }

  @Public()
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @Post('admin/auth/login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Sign in (admin portal — initiates MFA challenge)' })
  async adminLogin(@Body() dto: LoginDto, @Req() req: RequestWithId) {
    const result = await this.authService.login(dto, 'ADMIN', req.headers['user-agent'], req.requestId);
    return { success: true, data: result.response };
  }

  @Public()
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @Post('admin/auth/mfa/setup')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Generate TOTP QR secret for initial admin MFA enrollment' })
  async setupAdminMfa(@Body('challengeToken') challengeToken: string) {
    const data = await this.authService.setupAdminMfa(challengeToken);
    return { success: true, data };
  }

  @Public()
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @Post('admin/auth/mfa/confirm')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Confirm TOTP enrollment and issue recovery codes + admin session' })
  async confirmAdminMfa(
    @Body() dto: MfaConfirmDto,
    @Req() req: RequestWithId,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.confirmAdminMfaEnrollment(dto, req.headers['user-agent'], req.requestId);
    setRefreshCookie(res, 'ADMIN', result.rawRefreshToken);
    return { success: true, data: { ...result.response, recoveryCodes: result.recoveryCodes } };
  }

  @Public()
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @Post('admin/auth/mfa/verify')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify TOTP or single-use recovery code for admin login' })
  async verifyAdminMfa(
    @Body() dto: MfaVerifyDto,
    @Req() req: RequestWithId,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.verifyAdminMfa(dto, req.headers['user-agent'], req.requestId);
    setRefreshCookie(res, 'ADMIN', result.rawRefreshToken);
    return { success: true, data: result.response };
  }

  @Public()
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @Post('auth/refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rotate refresh token and issue new access token' })
  async refresh(@Req() req: RequestWithId & Request, @Res({ passthrough: true }) res: Response) {
    const portal = parsePortalHeader(req.headers['x-portal-context']);
    const nativeMode = isNativeKeystoreTransport(req, portal);
    const cookies = (req as Request & { cookies?: Record<string, string> }).cookies;
    const bodyToken =
      nativeMode && typeof req.body?.refreshToken === 'string' ? req.body.refreshToken.trim() : undefined;
    const rawToken = bodyToken || cookies?.[getRefreshCookieName(portal)];
    const result = await this.authService.rotateRefreshToken(rawToken, req.headers['user-agent'], req.requestId);
    setRefreshCookie(res, result.response.portalContext, result.rawRefreshToken);
    const data =
      nativeMode && result.response.portalContext !== 'ADMIN'
        ? { ...result.response, refreshToken: result.rawRefreshToken }
        : result.response;
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post('auth/logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke current session and clear cookie' })
  async logout(@CurrentUser() user: AuthContext, @Req() req: RequestWithId, @Res({ passthrough: true }) res: Response) {
    await this.authService.logout(user.sessionId, user.userId, req.requestId);
    clearRefreshCookie(res, user.portal);
    return { success: true, data: { loggedOut: true } };
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post('auth/logout-all')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke all active sessions for current user' })
  async logoutAll(@CurrentUser() user: AuthContext, @Req() req: RequestWithId, @Res({ passthrough: true }) res: Response) {
    await this.authService.logoutAll(user.userId, req.requestId);
    clearRefreshCookie(res, 'BUYER');
    clearRefreshCookie(res, 'SELLER');
    clearRefreshCookie(res, 'ADMIN');
    return { success: true, data: { loggedOutAll: true } };
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get('auth/me')
  @ApiOperation({ summary: 'Get authenticated user profile & seller memberships' })
  async getMe(@CurrentUser() user: AuthContext) {
    const data = await this.authService.getMe(user.userId);
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get('users/me')
  async getUserMe(@CurrentUser() user: AuthContext) {
    const data = await this.authService.getMe(user.userId);
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Patch('users/me')
  async updateProfile(@CurrentUser() user: AuthContext, @Body() dto: UpdateProfileDto) {
    const data = await this.authService.updateProfile(user.userId, dto);
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post('auth/change-password')
  @HttpCode(HttpStatus.OK)
  async changePassword(@CurrentUser() user: AuthContext, @Body() dto: ChangePasswordDto, @Req() req: RequestWithId) {
    await this.authService.changePassword(user.userId, user.sessionId, dto, req.requestId);
    return { success: true, data: { changed: true } };
  }

  @Public()
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @Post('auth/forgot-password')
  @HttpCode(HttpStatus.OK)
  async forgotPassword(@Body() dto: ForgotPasswordDto, @Req() req: RequestWithId) {
    const data = await this.authService.forgotPassword(dto.email, req.requestId);
    return { success: true, data };
  }

  @Public()
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @Post('auth/reset-password')
  @HttpCode(HttpStatus.OK)
  async resetPassword(@Body() dto: ResetPasswordDto, @Req() req: RequestWithId) {
    await this.authService.resetPassword(dto, req.requestId);
    return { success: true, data: { reset: true } };
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get('auth/sessions')
  async listSessions(@CurrentUser() user: AuthContext) {
    const data = await this.authService.listSessions(user.userId, user.sessionId);
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Delete('auth/sessions/:id')
  async revokeSession(@CurrentUser() user: AuthContext, @Param('id', ParseObjectIdPipe) id: Types.ObjectId) {
    await this.authService.revokeSession(user.userId, id.toString());
    return { success: true, data: { revoked: true } };
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get('users/me/addresses')
  async listAddresses(@CurrentUser() user: AuthContext) {
    const data = await this.authService.listAddresses(user.userId);
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post('users/me/addresses')
  async createAddress(@CurrentUser() user: AuthContext, @Body() dto: AddressDto) {
    const data = await this.authService.createAddress(user.userId, dto);
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Patch('users/me/addresses/:id')
  async updateAddress(
    @CurrentUser() user: AuthContext,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Body() dto: AddressDto,
  ) {
    const data = await this.authService.updateAddress(user.userId, id, dto);
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Delete('users/me/addresses/:id')
  async deleteAddress(@CurrentUser() user: AuthContext, @Param('id', ParseObjectIdPipe) id: Types.ObjectId) {
    await this.authService.deleteAddress(user.userId, id);
    return { success: true, data: { deleted: true } };
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post('users/me/deletion-request')
  @HttpCode(HttpStatus.OK)
  async requestDeletion(@CurrentUser() user: AuthContext, @Req() req: RequestWithId) {
    await this.authService.requestAccountDeletion(user.userId, req.requestId);
    return { success: true, data: { deletionStatus: 'REQUESTED' } };
  }
}
