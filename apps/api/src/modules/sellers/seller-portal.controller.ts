import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Types } from 'mongoose';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import { CurrentUser, JwtAuthGuard, type AuthContext } from '../auth/guards/auth.guards';
import {
  AdjustInventoryDto,
  CreateListingDto,
  CreateProductDto,
  CreateProductRevisionDto,
  CreateUnifiedProductDto,
  CreateVariantDto,
  LinkSellerDocumentDto,
  UpdateInventorySettingsDto,
  UpdateListingDto,
  UpdateProductDto,
  UpdateSellerProfileDto,
  UpdateStaffRoleDto,
  UpdateUnifiedProductDto,
  UpsertServiceabilityDto,
} from './dto/seller-portal.dto';
import { SellerContextGuard, type SellerRequestContext } from './seller-context.guard';
import { SellerPortalService } from './seller-portal.service';

@ApiTags('Sellers')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class SellerPortalController {
  constructor(private readonly service: SellerPortalService) {}

  @UseGuards(SellerContextGuard)
  @Get('seller/profile')
  async getProfile(@CurrentUser() ctx: SellerRequestContext) {
    return { success: true, data: await this.service.getProfile(ctx) };
  }

  @UseGuards(SellerContextGuard)
  @Patch('seller/profile')
  async updateProfile(@CurrentUser() ctx: SellerRequestContext, @Body() dto: UpdateSellerProfileDto) {
    return { success: true, data: await this.service.updateProfile(ctx, dto) };
  }

  @UseGuards(SellerContextGuard)
  @Post('seller/onboarding/submit')
  @HttpCode(HttpStatus.OK)
  async submitOnboarding(@CurrentUser() ctx: SellerRequestContext) {
    return { success: true, data: await this.service.submitOnboarding(ctx) };
  }

  @UseGuards(SellerContextGuard)
  @Get('seller/documents')
  async listDocuments(@CurrentUser() ctx: SellerRequestContext) {
    return { success: true, data: await this.service.listDocuments(ctx) };
  }

  @UseGuards(SellerContextGuard)
  @Post('seller/documents')
  async linkDocument(@CurrentUser() ctx: SellerRequestContext, @Body() dto: LinkSellerDocumentDto) {
    return { success: true, data: await this.service.linkDocument(ctx, dto) };
  }

  @UseGuards(SellerContextGuard)
  @Get('seller/dashboard')
  async getDashboard(@CurrentUser() ctx: SellerRequestContext) {
    return { success: true, data: await this.service.getDashboard(ctx) };
  }

  @UseGuards(SellerContextGuard)
  @Get('seller/categories')
  async listCategories() {
    return { success: true, data: await this.service.listCategories() };
  }

  @UseGuards(SellerContextGuard)
  @Get('seller/brands')
  async listBrands() {
    return { success: true, data: await this.service.listBrands() };
  }

  @UseGuards(SellerContextGuard)
  @Get('seller/catalogue/search')
  async searchCatalogue(
    @Query('q') q = '',
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const res = await this.service.searchApprovedCatalogue(q, Number(page) || 1, Number(limit) || 20);
    return { success: true, data: res.items, meta: res.meta };
  }

  @UseGuards(SellerContextGuard)
  @Get('seller/products')
  async listProducts(
    @CurrentUser() ctx: SellerRequestContext,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('categoryId') categoryId?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const res = await this.service.listProducts(ctx, {
      status,
      search,
      categoryId,
      page: Number(page) || 1,
      limit: Number(limit) || 20,
    });
    return { success: true, data: res.items, meta: res.meta };
  }

  @UseGuards(SellerContextGuard)
  @Post('seller/products/unified')
  async createUnifiedProduct(@CurrentUser() ctx: SellerRequestContext, @Body() dto: CreateUnifiedProductDto) {
    return { success: true, data: await this.service.createUnifiedProduct(ctx, dto) };
  }

  @UseGuards(SellerContextGuard)
  @Post('seller/products')
  async createProduct(@CurrentUser() ctx: SellerRequestContext, @Body() dto: CreateProductDto) {
    return { success: true, data: await this.service.createProduct(ctx, dto) };
  }

  @UseGuards(SellerContextGuard)
  @Get('seller/products/:id/workspace')
  async getProductWorkspace(@CurrentUser() ctx: SellerRequestContext, @Param('id', ParseObjectIdPipe) id: Types.ObjectId) {
    return { success: true, data: await this.service.getProductWorkspace(ctx, id) };
  }

  @UseGuards(SellerContextGuard)
  @Patch('seller/products/:id/unified')
  async updateUnifiedProduct(
    @CurrentUser() ctx: SellerRequestContext,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Body() dto: UpdateUnifiedProductDto,
  ) {
    return { success: true, data: await this.service.updateUnifiedProduct(ctx, id, dto) };
  }

  @UseGuards(SellerContextGuard)
  @Post('seller/products/:id/revisions')
  async createProductRevision(
    @CurrentUser() ctx: SellerRequestContext,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Body() dto: CreateProductRevisionDto,
  ) {
    return { success: true, data: await this.service.createProductRevision(ctx, id, dto) };
  }

  @UseGuards(SellerContextGuard)
  @Get('seller/products/:id')
  async getProduct(@CurrentUser() ctx: SellerRequestContext, @Param('id', ParseObjectIdPipe) id: Types.ObjectId) {
    return { success: true, data: await this.service.getProduct(ctx, id) };
  }

  @UseGuards(SellerContextGuard)
  @Patch('seller/products/:id')
  async updateProduct(
    @CurrentUser() ctx: SellerRequestContext,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Body() dto: UpdateProductDto,
  ) {
    return { success: true, data: await this.service.updateProduct(ctx, id, dto) };
  }

  @UseGuards(SellerContextGuard)
  @Delete('seller/products/:id')
  async deleteDraftProduct(@CurrentUser() ctx: SellerRequestContext, @Param('id', ParseObjectIdPipe) id: Types.ObjectId) {
    return { success: true, data: await this.service.deleteDraftProduct(ctx, id) };
  }

  @UseGuards(SellerContextGuard)
  @Post('seller/products/:id/submit')
  @HttpCode(HttpStatus.OK)
  async submitProduct(@CurrentUser() ctx: SellerRequestContext, @Param('id', ParseObjectIdPipe) id: Types.ObjectId) {
    return { success: true, data: await this.service.submitProductForApproval(ctx, id) };
  }

  @UseGuards(SellerContextGuard)
  @Get('seller/products/:id/variants')
  async listVariants(@CurrentUser() ctx: SellerRequestContext, @Param('id', ParseObjectIdPipe) id: Types.ObjectId) {
    return { success: true, data: await this.service.listVariants(ctx, id) };
  }

  @UseGuards(SellerContextGuard)
  @Post('seller/products/:id/variants')
  async createVariant(
    @CurrentUser() ctx: SellerRequestContext,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Body() dto: CreateVariantDto,
  ) {
    return { success: true, data: await this.service.createVariant(ctx, id, dto) };
  }

  @UseGuards(SellerContextGuard)
  @Get('seller/listings')
  async listListings(
    @CurrentUser() ctx: SellerRequestContext,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const res = await this.service.listListings(ctx, Number(page) || 1, Number(limit) || 20);
    return { success: true, data: res.items, meta: res.meta };
  }

  @UseGuards(SellerContextGuard)
  @Post('seller/listings')
  async createListing(@CurrentUser() ctx: SellerRequestContext, @Body() dto: CreateListingDto) {
    return { success: true, data: await this.service.createListing(ctx, dto) };
  }

  @UseGuards(SellerContextGuard)
  @Patch('seller/listings/:id')
  async updateListing(
    @CurrentUser() ctx: SellerRequestContext,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Body() dto: UpdateListingDto,
  ) {
    return { success: true, data: await this.service.updateListing(ctx, id, dto) };
  }

  @UseGuards(SellerContextGuard)
  @Post('seller/listings/:id/activate')
  @HttpCode(HttpStatus.OK)
  async activateListing(@CurrentUser() ctx: SellerRequestContext, @Param('id', ParseObjectIdPipe) id: Types.ObjectId) {
    return { success: true, data: await this.service.setListingStatus(ctx, id, 'ACTIVE') };
  }

  @UseGuards(SellerContextGuard)
  @Post('seller/listings/:id/deactivate')
  @HttpCode(HttpStatus.OK)
  async deactivateListing(@CurrentUser() ctx: SellerRequestContext, @Param('id', ParseObjectIdPipe) id: Types.ObjectId) {
    return { success: true, data: await this.service.setListingStatus(ctx, id, 'INACTIVE') };
  }

  @UseGuards(SellerContextGuard)
  @Post('seller/listings/:id/archive')
  @HttpCode(HttpStatus.OK)
  async archiveListing(@CurrentUser() ctx: SellerRequestContext, @Param('id', ParseObjectIdPipe) id: Types.ObjectId) {
    return { success: true, data: await this.service.setListingStatus(ctx, id, 'ARCHIVED') };
  }

  @UseGuards(SellerContextGuard)
  @Get('seller/inventory')
  async listInventory(
    @CurrentUser() ctx: SellerRequestContext,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const res = await this.service.listInventory(ctx, {
      status,
      page: Number(page) || 1,
      limit: Number(limit) || 20,
    });
    return { success: true, data: res.items, meta: res.meta };
  }

  @UseGuards(SellerContextGuard)
  @Post('seller/inventory/:id/adjust')
  @HttpCode(HttpStatus.OK)
  async adjustInventory(
    @CurrentUser() ctx: SellerRequestContext,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Body() dto: AdjustInventoryDto,
  ) {
    return { success: true, data: await this.service.adjustInventory(ctx, id, dto) };
  }

  @UseGuards(SellerContextGuard)
  @Patch('seller/inventory/:id/settings')
  async updateInventorySettings(
    @CurrentUser() ctx: SellerRequestContext,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Body() dto: UpdateInventorySettingsDto,
  ) {
    return { success: true, data: await this.service.updateInventorySettings(ctx, id, dto) };
  }

  @UseGuards(SellerContextGuard)
  @Get('seller/inventory/:id/history')
  async getInventoryHistory(
    @CurrentUser() ctx: SellerRequestContext,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
  ) {
    return { success: true, data: await this.service.getInventoryHistory(ctx, id) };
  }

  @UseGuards(SellerContextGuard)
  @Get('seller/serviceability')
  async listServiceability(@CurrentUser() ctx: SellerRequestContext) {
    return { success: true, data: await this.service.listServiceability(ctx) };
  }

  @UseGuards(SellerContextGuard)
  @Post('seller/serviceability')
  async createServiceability(@CurrentUser() ctx: SellerRequestContext, @Body() dto: UpsertServiceabilityDto) {
    return { success: true, data: await this.service.createServiceability(ctx, dto) };
  }

  @UseGuards(SellerContextGuard)
  @Delete('seller/serviceability/:id')
  async deleteServiceability(@CurrentUser() ctx: SellerRequestContext, @Param('id', ParseObjectIdPipe) id: Types.ObjectId) {
    return { success: true, data: await this.service.deleteServiceability(ctx, id) };
  }

  @UseGuards(SellerContextGuard)
  @Get('seller/staff')
  async listStaff(@CurrentUser() ctx: SellerRequestContext) {
    return { success: true, data: await this.service.listStaff(ctx) };
  }

  @UseGuards(SellerContextGuard)
  @Patch('seller/staff/:id')
  async updateStaffRole(
    @CurrentUser() ctx: SellerRequestContext,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Body() dto: UpdateStaffRoleDto,
  ) {
    return { success: true, data: await this.service.updateStaffRole(ctx, id, dto) };
  }

  @UseGuards(SellerContextGuard)
  @Delete('seller/staff/:id')
  async revokeStaff(@CurrentUser() ctx: SellerRequestContext, @Param('id', ParseObjectIdPipe) id: Types.ObjectId) {
    return { success: true, data: await this.service.revokeStaff(ctx, id) };
  }

  @Get('notifications')
  async listNotifications(@CurrentUser() user: AuthContext) {
    return { success: true, data: await this.service.listNotifications(user.userId) };
  }

  @Post('notifications/:id/read')
  @HttpCode(HttpStatus.OK)
  async markNotificationRead(
    @CurrentUser() user: AuthContext,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
  ) {
    return { success: true, data: await this.service.markNotificationRead(user.userId, id) };
  }

  @Post('notifications/read-all')
  @HttpCode(HttpStatus.OK)
  async markAllNotificationsRead(@CurrentUser() user: AuthContext) {
    return { success: true, data: await this.service.markAllNotificationsRead(user.userId) };
  }
}
