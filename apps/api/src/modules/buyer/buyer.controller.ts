import { Body, Controller, Delete, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Types } from 'mongoose';
import { Public } from '../../common/decorators/auth-metadata.decorators';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import { CurrentUser, JwtAuthGuard, type AuthContext } from '../auth/guards/auth.guards';
import { BuyerService } from './buyer.service';

@ApiTags('Products')
@Controller()
export class BuyerController {
  constructor(private readonly service: BuyerService) {}

  @Public()
  @Get('homepage')
  async getHomepage() {
    return { success: true, data: await this.service.getHomepage() };
  }

  @Public()
  @Get('categories')
  async listCategories() {
    return { success: true, data: await this.service.listCategories() };
  }

  @Public()
  @Get('categories/slug/:slug')
  async getCategoryBySlug(@Param('slug') slug: string) {
    return { success: true, data: await this.service.getCategoryBySlug(slug) };
  }

  @Public()
  @Get('brands')
  async listBrands() {
    return { success: true, data: await this.service.listBrands() };
  }

  @Public()
  @Get('brands/slug/:slug')
  async getBrandBySlug(@Param('slug') slug: string) {
    return { success: true, data: await this.service.getBrandBySlug(slug) };
  }

  @Public()
  @Get('products')
  async listProducts(
    @Query('q') q?: string,
    @Query('category') categoryId?: string,
    @Query('brand') brandId?: string,
    @Query('minPrice') minPrice?: string,
    @Query('maxPrice') maxPrice?: string,
    @Query('inStock') inStock?: string,
    @Query('sort') sort?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const res = await this.service.searchProducts({
      q,
      categoryId,
      brandId,
      minPricePaise: minPrice !== undefined && minPrice !== '' ? Math.max(0, Math.round(Number(minPrice) * 100)) : undefined,
      maxPricePaise: maxPrice !== undefined && maxPrice !== '' ? Math.max(0, Math.round(Number(maxPrice) * 100)) : undefined,
      inStockOnly: inStock === 'true' || inStock === '1',
      sort,
      page: Number(page) || 1,
      limit: Number(limit) || 20,
    });
    return { success: true, data: res.items, meta: res.meta };
  }

  @Public()
  @Get('search')
  async search(
    @Query('q') q?: string,
    @Query('category') categoryId?: string,
    @Query('brand') brandId?: string,
    @Query('minPrice') minPrice?: string,
    @Query('maxPrice') maxPrice?: string,
    @Query('inStock') inStock?: string,
    @Query('sort') sort?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const res = await this.service.searchProducts({
      q,
      categoryId,
      brandId,
      minPricePaise: minPrice !== undefined && minPrice !== '' ? Math.max(0, Math.round(Number(minPrice) * 100)) : undefined,
      maxPricePaise: maxPrice !== undefined && maxPrice !== '' ? Math.max(0, Math.round(Number(maxPrice) * 100)) : undefined,
      inStockOnly: inStock === 'true' || inStock === '1',
      sort,
      page: Number(page) || 1,
      limit: Number(limit) || 20,
    });
    return { success: true, data: res.items, meta: res.meta };
  }

  @Public()
  @Get('search/suggestions')
  async suggestions(@Query('q') q = '') {
    return { success: true, data: await this.service.getSearchSuggestions(q) };
  }

  @Public()
  @Get('products/slug/:slug')
  async getProductBySlug(@Param('slug') slug: string) {
    return { success: true, data: await this.service.getProductBySlug(slug) };
  }

  @Public()
  @Get('sellers/:slug')
  async getSellerStorefront(@Param('slug') slug: string) {
    return { success: true, data: await this.service.getSellerStorefront(slug) };
  }

  @Public()
  @Get('listings/:id/serviceability')
  async checkServiceability(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Query('pincode') pinCode = '',
  ) {
    return { success: true, data: await this.service.checkListingServiceability(id, pinCode.trim()) };
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get('wishlist')
  async getWishlist(@CurrentUser() user: AuthContext) {
    return { success: true, data: await this.service.getWishlist(user.userId) };
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post('wishlist/items')
  async addWishlistItem(
    @CurrentUser() user: AuthContext,
    @Body('productId', ParseObjectIdPipe) productId: Types.ObjectId,
    @Body('listingId') listingId?: string,
  ) {
    return { success: true, data: await this.service.addToWishlist(user.userId, productId, listingId) };
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Delete('wishlist/items/:id')
  async removeWishlistItem(
    @CurrentUser() user: AuthContext,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
  ) {
    return { success: true, data: await this.service.removeFromWishlist(user.userId, id) };
  }
}
