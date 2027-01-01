import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Query, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { Types } from 'mongoose';
import { RequirePermissions } from '../../common/decorators/auth-metadata.decorators';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import { CurrentUser, JwtAuthGuard, PermissionsGuard, type AuthContext } from '../auth/guards/auth.guards';
import { AdminAccessGuard } from './admin-access.guard';
import { AdminService } from './admin.service';
import {
  CommissionPreviewDto,
  CreateBrandDto,
  CreateCategoryDto,
  CreateCommissionRuleDto,
  CreatePromotionDto,
  ReasonDto,
  UpdateBrandDto,
  UpdateCategoryDto,
  UpdatePromotionDto,
  UpdateSettingDto,
} from './dto/admin.dto';

@ApiTags('Admin')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, AdminAccessGuard, PermissionsGuard)
@Controller('admin')
export class AdminController {
  constructor(private readonly service: AdminService) {}

  @Get('dashboard')
  async getDashboard() {
    return { success: true, data: await this.service.getDashboard() };
  }

  @RequirePermissions('user.read')
  @Get('users')
  async listUsers(@Query('status') status?: string, @Query('search') search?: string, @Query('page') page?: string, @Query('limit') limit?: string) {
    const res = await this.service.listUsers({ status, search, page: Number(page) || 1, limit: Number(limit) || 20 });
    return { success: true, data: res.items, meta: res.meta };
  }

  @RequirePermissions('user.manage')
  @Post('users/:id/suspend')
  @HttpCode(HttpStatus.OK)
  async suspendUser(@CurrentUser() actor: AuthContext, @Param('id', ParseObjectIdPipe) id: Types.ObjectId, @Body() dto: ReasonDto) {
    return { success: true, data: await this.service.suspendUser(actor, id, dto.reason) };
  }

  @RequirePermissions('user.manage')
  @Post('users/:id/reactivate')
  @HttpCode(HttpStatus.OK)
  async reactivateUser(@CurrentUser() actor: AuthContext, @Param('id', ParseObjectIdPipe) id: Types.ObjectId, @Body() dto: ReasonDto) {
    return { success: true, data: await this.service.reactivateUser(actor, id, dto.reason) };
  }

  @RequirePermissions('seller.read')
  @Get('sellers')
  async listSellers(
    @Query('verificationStatus') verificationStatus?: string,
    @Query('accountStatus') accountStatus?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const res = await this.service.listSellers({ verificationStatus, accountStatus, page: Number(page) || 1, limit: Number(limit) || 20 });
    return { success: true, data: res.items, meta: res.meta };
  }

  @RequirePermissions('seller.read')
  @Get('sellers/:id')
  async getSellerDetails(@Param('id', ParseObjectIdPipe) id: Types.ObjectId) {
    return { success: true, data: await this.service.getSellerDetails(id) };
  }

  @RequirePermissions('seller.approve')
  @Get('sellers/:id/documents')
  async getSellerDocuments(@Param('id', ParseObjectIdPipe) id: Types.ObjectId) {
    return { success: true, data: await this.service.getSellerDocuments(id) };
  }

  @RequirePermissions('seller.approve')
  @Get('sellers/:id/documents/:documentId/download')
  async downloadSellerDocument(
    @CurrentUser() actor: AuthContext,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Param('documentId', ParseObjectIdPipe) documentId: Types.ObjectId,
    @Res() res: Response,
  ) {
    const { asset, stream, originalFilename } = await this.service.getSellerDocumentDownload(actor, id, documentId);
    const safeDownloadName = (originalFilename || asset.storedFilename).replace(/[^a-zA-Z0-9._-]/g, '_');
    res.setHeader('Content-Type', asset.mimeType);
    res.setHeader('Content-Length', String(asset.storedSize));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Disposition', `attachment; filename="${safeDownloadName}"`);
    stream.on('error', () => {
      if (!res.headersSent) res.status(404).end();
    });
    stream.pipe(res);
  }

  @RequirePermissions('seller.approve')
  @Post('sellers/:id/documents/:documentId/accept')
  @HttpCode(HttpStatus.OK)
  async acceptDocument(
    @CurrentUser() actor: AuthContext,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Param('documentId', ParseObjectIdPipe) documentId: Types.ObjectId,
  ) {
    return { success: true, data: await this.service.reviewSellerDocument(actor, id, documentId, 'APPROVED') };
  }

  @RequirePermissions('seller.reject')
  @Post('sellers/:id/documents/:documentId/reject')
  @HttpCode(HttpStatus.OK)
  async rejectDocument(
    @CurrentUser() actor: AuthContext,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Param('documentId', ParseObjectIdPipe) documentId: Types.ObjectId,
    @Body() dto: ReasonDto,
  ) {
    return { success: true, data: await this.service.reviewSellerDocument(actor, id, documentId, 'REJECTED', dto.reason) };
  }

  @RequirePermissions('seller.approve')
  @Post('sellers/:id/approve')
  @HttpCode(HttpStatus.OK)
  async approveSeller(@CurrentUser() actor: AuthContext, @Param('id', ParseObjectIdPipe) id: Types.ObjectId) {
    return { success: true, data: await this.service.approveSeller(actor, id) };
  }

  @RequirePermissions('seller.reject')
  @Post('sellers/:id/reject')
  @HttpCode(HttpStatus.OK)
  async rejectSeller(@CurrentUser() actor: AuthContext, @Param('id', ParseObjectIdPipe) id: Types.ObjectId, @Body() dto: ReasonDto) {
    return { success: true, data: await this.service.rejectSeller(actor, id, dto.reason) };
  }

  @RequirePermissions('seller.suspend')
  @Post('sellers/:id/suspend')
  @HttpCode(HttpStatus.OK)
  async suspendSeller(@CurrentUser() actor: AuthContext, @Param('id', ParseObjectIdPipe) id: Types.ObjectId, @Body() dto: ReasonDto) {
    return { success: true, data: await this.service.setSellerAccountStatus(actor, id, 'SUSPENDED', dto.reason) };
  }

  @RequirePermissions('seller.suspend')
  @Post('sellers/:id/reactivate')
  @HttpCode(HttpStatus.OK)
  async reactivateSeller(@CurrentUser() actor: AuthContext, @Param('id', ParseObjectIdPipe) id: Types.ObjectId, @Body() dto: ReasonDto) {
    return { success: true, data: await this.service.setSellerAccountStatus(actor, id, 'ACTIVE', dto.reason) };
  }

  @RequirePermissions('product.read')
  @Get('products')
  async listProducts(@Query('status') status?: string, @Query('page') page?: string, @Query('limit') limit?: string) {
    const res = await this.service.listProducts({ status, page: Number(page) || 1, limit: Number(limit) || 20 });
    return { success: true, data: res.items, meta: res.meta };
  }

  @RequirePermissions('product.read')
  @Get('products/:id')
  async getProductDetails(@Param('id', ParseObjectIdPipe) id: Types.ObjectId) {
    return { success: true, data: await this.service.getProductDetails(id) };
  }

  @RequirePermissions('product.read')
  @Get('products/:id/images/:fileId')
  async getProductImage(
    @CurrentUser() actor: AuthContext,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Param('fileId', ParseObjectIdPipe) fileId: Types.ObjectId,
    @Res() res: Response,
  ) {
    const { asset, stream } = await this.service.getProductImageStream(actor, id, fileId);
    res.setHeader('Content-Type', asset.mimeType);
    res.setHeader('Content-Length', String(asset.storedSize));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=300');
    stream.on('error', () => {
      if (!res.headersSent) res.status(404).end();
    });
    stream.pipe(res);
  }

  @RequirePermissions('product.approve')
  @Post('products/:id/approve')
  @HttpCode(HttpStatus.OK)
  async approveProduct(@CurrentUser() actor: AuthContext, @Param('id', ParseObjectIdPipe) id: Types.ObjectId) {
    return { success: true, data: await this.service.approveProduct(actor, id) };
  }

  @RequirePermissions('product.reject')
  @Post('products/:id/reject')
  @HttpCode(HttpStatus.OK)
  async rejectProduct(@CurrentUser() actor: AuthContext, @Param('id', ParseObjectIdPipe) id: Types.ObjectId, @Body() dto: ReasonDto) {
    return { success: true, data: await this.service.rejectProduct(actor, id, dto.reason) };
  }

  @RequirePermissions('product.approve')
  @Post('products/:id/archive')
  @HttpCode(HttpStatus.OK)
  async archiveProduct(@CurrentUser() actor: AuthContext, @Param('id', ParseObjectIdPipe) id: Types.ObjectId, @Body() dto: ReasonDto) {
    return { success: true, data: await this.service.archiveProduct(actor, id, dto.reason) };
  }

  @RequirePermissions('product.read')
  @Get('revisions/:revisionId/images/:fileId')
  async getRevisionImage(
    @CurrentUser() actor: AuthContext,
    @Param('revisionId', ParseObjectIdPipe) revisionId: Types.ObjectId,
    @Param('fileId', ParseObjectIdPipe) fileId: Types.ObjectId,
    @Res() res: Response,
  ) {
    const { asset, stream } = await this.service.getRevisionImageStream(actor, revisionId, fileId);
    res.setHeader('Content-Type', asset.mimeType);
    res.setHeader('Content-Length', String(asset.storedSize));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=300');
    stream.on('error', () => {
      if (!res.headersSent) res.status(404).end();
    });
    stream.pipe(res);
  }

  @RequirePermissions('product.approve')
  @Post('revisions/:revisionId/approve')
  @HttpCode(HttpStatus.OK)
  async approveProductRevision(@CurrentUser() actor: AuthContext, @Param('revisionId', ParseObjectIdPipe) revisionId: Types.ObjectId) {
    return { success: true, data: await this.service.approveProductRevision(actor, revisionId) };
  }

  @RequirePermissions('product.reject')
  @Post('revisions/:revisionId/reject')
  @HttpCode(HttpStatus.OK)
  async rejectProductRevision(
    @CurrentUser() actor: AuthContext,
    @Param('revisionId', ParseObjectIdPipe) revisionId: Types.ObjectId,
    @Body() dto: ReasonDto,
  ) {
    return { success: true, data: await this.service.rejectProductRevision(actor, revisionId, dto.reason) };
  }

  @RequirePermissions('audit.read')
  @Get('storage/usage')
  async getStorageUsage() {
    return { success: true, data: await this.service.getStorageUsage() };
  }

  @RequirePermissions('audit.read')
  @Get('storage/files')
  async listStorageFiles(@Query('page') page?: string, @Query('limit') limit?: string) {
    return { success: true, data: await this.service.listStorageFiles(Number(page) || 1, Number(limit) || 20) };
  }

  @RequirePermissions('settings.manage')
  @Post('storage/cleanup')
  @HttpCode(HttpStatus.OK)
  async cleanupStorageOrphans(@Body() body?: { olderThanHours?: number; dryRun?: boolean; limit?: number }) {
    return { success: true, data: await this.service.cleanupStorageOrphans({ olderThanHours: body?.olderThanHours, dryRun: body?.dryRun ?? true, limit: body?.limit }) };
  }

  @RequirePermissions('product.read')
  @Get('listings')
  async listListings(@Query('page') page?: string, @Query('limit') limit?: string) {
    const res = await this.service.listListings(Number(page) || 1, Number(limit) || 20);
    return { success: true, data: res.items, meta: res.meta };
  }

  @RequirePermissions('product.approve')
  @Post('listings/:id/suspend')
  @HttpCode(HttpStatus.OK)
  async suspendListing(@CurrentUser() actor: AuthContext, @Param('id', ParseObjectIdPipe) id: Types.ObjectId, @Body() dto: ReasonDto) {
    return { success: true, data: await this.service.setListingModeration(actor, id, 'SUSPENDED', dto.reason) };
  }

  @RequirePermissions('product.approve')
  @Post('listings/:id/restore')
  @HttpCode(HttpStatus.OK)
  async restoreListing(@CurrentUser() actor: AuthContext, @Param('id', ParseObjectIdPipe) id: Types.ObjectId, @Body() dto: ReasonDto) {
    return { success: true, data: await this.service.setListingModeration(actor, id, 'ACTIVE', dto.reason) };
  }

  @RequirePermissions('product.read')
  @Get('categories')
  async listCategories() {
    return { success: true, data: await this.service.listCategories() };
  }

  @RequirePermissions('product.approve')
  @Post('categories')
  async createCategory(@CurrentUser() actor: AuthContext, @Body() dto: CreateCategoryDto) {
    return { success: true, data: await this.service.createCategory(actor, dto) };
  }

  @RequirePermissions('product.approve')
  @Patch('categories/:id')
  async updateCategory(@CurrentUser() actor: AuthContext, @Param('id', ParseObjectIdPipe) id: Types.ObjectId, @Body() dto: UpdateCategoryDto) {
    return { success: true, data: await this.service.updateCategory(actor, id, dto) };
  }

  @RequirePermissions('product.approve')
  @Delete('categories/:id')
  async deleteCategory(@CurrentUser() actor: AuthContext, @Param('id', ParseObjectIdPipe) id: Types.ObjectId) {
    return { success: true, data: await this.service.deleteCategory(actor, id) };
  }

  @RequirePermissions('product.read')
  @Get('brands')
  async listBrands() {
    return { success: true, data: await this.service.listBrands() };
  }

  @RequirePermissions('product.approve')
  @Post('brands')
  async createBrand(@CurrentUser() actor: AuthContext, @Body() dto: CreateBrandDto) {
    return { success: true, data: await this.service.createBrand(actor, dto) };
  }

  @RequirePermissions('product.approve')
  @Patch('brands/:id')
  async updateBrand(@CurrentUser() actor: AuthContext, @Param('id', ParseObjectIdPipe) id: Types.ObjectId, @Body() dto: UpdateBrandDto) {
    return { success: true, data: await this.service.updateBrand(actor, id, dto) };
  }

  @RequirePermissions('order.read')
  @Get('inventory')
  async listInventory(@Query('status') status?: string, @Query('page') page?: string, @Query('limit') limit?: string) {
    const res = await this.service.listInventory(status, Number(page) || 1, Number(limit) || 20);
    return { success: true, data: res.items, meta: res.meta };
  }

  @RequirePermissions('settlement.read')
  @Get('commission-rules')
  async listCommissionRules() {
    return { success: true, data: await this.service.listCommissionRules() };
  }

  @RequirePermissions('settlement.process')
  @Post('commission-rules')
  async createCommissionRule(@CurrentUser() actor: AuthContext, @Body() dto: CreateCommissionRuleDto) {
    return { success: true, data: await this.service.createCommissionRule(actor, dto) };
  }

  @RequirePermissions('settlement.read')
  @Post('commission-rules/preview')
  @HttpCode(HttpStatus.OK)
  previewCommission(@Body() dto: CommissionPreviewDto) {
    return { success: true, data: this.service.previewCommission(dto) };
  }

  @RequirePermissions('settings.manage')
  @Get('settings')
  async listSettings() {
    return { success: true, data: await this.service.listSettings() };
  }

  @RequirePermissions('settings.manage')
  @Patch('settings/:key')
  async updateSetting(@CurrentUser() actor: AuthContext, @Param('key') key: string, @Body() dto: UpdateSettingDto) {
    return { success: true, data: await this.service.updateSetting(actor, key, dto) };
  }

  @RequirePermissions('role.read')
  @Get('administrators')
  async listAdministrators() {
    return { success: true, data: await this.service.listAdministrators() };
  }

  @RequirePermissions('role.read')
  @Get('roles')
  async listRoles() {
    return { success: true, data: await this.service.listRoles() };
  }

  @RequirePermissions('role.read')
  @Get('permissions')
  async listPermissions() {
    return { success: true, data: await this.service.listPermissions() };
  }

  @RequirePermissions('audit.read')
  @Get('audit-logs')
  async listAuditLogs(@Query('page') page?: string, @Query('limit') limit?: string) {
    const res = await this.service.listAuditLogs(Number(page) || 1, Number(limit) || 30);
    return { success: true, data: res.items, meta: res.meta };
  }

  @RequirePermissions('settings.manage')
  @Get('promotions')
  async listPromotions() {
    return { success: true, data: await this.service.listPromotions() };
  }

  @RequirePermissions('settings.manage')
  @Post('promotions')
  async createPromotion(@CurrentUser() actor: AuthContext, @Body() dto: CreatePromotionDto) {
    return { success: true, data: await this.service.createPromotion(actor, dto) };
  }

  @RequirePermissions('settings.manage')
  @Patch('promotions/:id')
  async updatePromotion(
    @CurrentUser() actor: AuthContext,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Body() dto: UpdatePromotionDto,
  ) {
    return { success: true, data: await this.service.updatePromotion(actor, id, dto) };
  }

  @RequirePermissions('settings.manage')
  @Delete('promotions/:id')
  async deletePromotion(@CurrentUser() actor: AuthContext, @Param('id', ParseObjectIdPipe) id: Types.ObjectId) {
    return { success: true, data: await this.service.deletePromotion(actor, id) };
  }
}
