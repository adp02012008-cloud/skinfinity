import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { RequirePermissions } from '../../common/decorators/auth-metadata.decorators';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import { AdminAccessGuard } from '../admin/admin-access.guard';
import { JwtAuthGuard, PermissionsGuard, type AuthContext } from '../auth/guards/auth.guards';
import { SellerContextGuard, type SellerRequestContext } from '../sellers/seller-context.guard';
import { CommerceService } from './commerce.service';
import {
  AddCartItemDto,
  ApplyCouponDto,
  CancelOrderDto,
  CheckoutQuoteDto,
  PlaceOrderDto,
  SellerRejectOrderDto,
  SimulatePaymentDto,
  UpdateCartItemDto,
} from './dto/commerce.dto';

function getRequestId(req: Request): string | undefined {
  return (req as Request & { requestId?: string }).requestId;
}

@ApiTags('commerce-buyer')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class BuyerCommerceController {
  constructor(private readonly commerceService: CommerceService) {}

  @Get('cart')
  getCart(@Req() req: Request & { user: AuthContext }) {
    return this.commerceService.getCart(req.user.userId);
  }

  @Post('cart/items')
  addCartItem(@Req() req: Request & { user: AuthContext }, @Body() dto: AddCartItemDto) {
    return this.commerceService.addCartItem(req.user.userId, dto.listingId, dto.quantity, getRequestId(req));
  }

  @Patch('cart/items/:listingId')
  updateCartItem(
    @Req() req: Request & { user: AuthContext },
    @Param('listingId', ParseObjectIdPipe) listingId: string,
    @Body() dto: UpdateCartItemDto,
  ) {
    return this.commerceService.updateCartItem(req.user.userId, listingId, dto.quantity);
  }

  @Delete('cart/items/:listingId')
  removeCartItem(
    @Req() req: Request & { user: AuthContext },
    @Param('listingId', ParseObjectIdPipe) listingId: string,
  ) {
    return this.commerceService.removeCartItem(req.user.userId, listingId);
  }

  @Post('cart/coupon')
  applyCoupon(@Req() req: Request & { user: AuthContext }, @Body() dto: ApplyCouponDto) {
    return this.commerceService.applyCartCoupon(req.user.userId, dto.code);
  }

  @Delete('cart/coupon')
  removeCoupon() {
    return { removed: true };
  }

  @Post('checkout/quote')
  createQuote(@Req() req: Request & { user: AuthContext }, @Body() dto: CheckoutQuoteDto) {
    return this.commerceService.createCheckoutQuote(req.user.userId, dto, getRequestId(req));
  }

  @Get('checkout/sessions/:id')
  getSession(@Req() req: Request & { user: AuthContext }, @Param('id', ParseObjectIdPipe) id: string) {
    return this.commerceService.getCheckoutSession(req.user.userId, id);
  }

  @Post('checkout/sessions/:id/cancel')
  cancelSession(@Req() req: Request & { user: AuthContext }, @Param('id', ParseObjectIdPipe) id: string) {
    return this.commerceService.cancelCheckoutSession(req.user.userId, id);
  }

  @Post('checkout')
  placeOrder(
    @Req() req: Request & { user: AuthContext },
    @Body() dto: PlaceOrderDto,
    @Headers('idempotency-key') idempotencyKey: string,
  ) {
    return this.commerceService.placeOrder(req.user.userId, dto.sessionId, idempotencyKey, getRequestId(req));
  }

  @Get('orders')
  listOrders(
    @Req() req: Request & { user: AuthContext },
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('status') status?: string,
  ) {
    return this.commerceService.listBuyerOrders(
      req.user.userId,
      Math.max(1, Number(page) || 1),
      Math.min(50, Math.max(1, Number(limit) || 20)),
      status || undefined,
    );
  }

  @Get('orders/:id')
  getOrder(@Req() req: Request & { user: AuthContext }, @Param('id', ParseObjectIdPipe) id: string) {
    return this.commerceService.getBuyerOrderById(req.user.userId, id);
  }

  @Post('orders/:id/cancel')
  cancelOrder(
    @Req() req: Request & { user: AuthContext },
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: CancelOrderDto,
  ) {
    return this.commerceService.cancelBuyerOrder(req.user.userId, id, dto.reason, getRequestId(req));
  }

  @Post('orders/:id/seller-orders/:sellerOrderId/cancel')
  cancelSellerOrder(
    @Req() req: Request & { user: AuthContext },
    @Param('id', ParseObjectIdPipe) id: string,
    @Param('sellerOrderId', ParseObjectIdPipe) sellerOrderId: string,
    @Body() dto: CancelOrderDto,
  ) {
    return this.commerceService.cancelBuyerSellerOrder(
      req.user.userId,
      id,
      sellerOrderId,
      dto.reason,
      getRequestId(req),
    );
  }

  @Post('dev/payments/:orderId/simulate')
  simulatePayment(
    @Req() req: Request & { user: AuthContext },
    @Param('orderId', ParseObjectIdPipe) orderId: string,
    @Body() dto: SimulatePaymentDto,
  ) {
    return this.commerceService.simulatePayment(req.user.userId, orderId, dto.outcome, getRequestId(req));
  }
}

@ApiTags('commerce-seller')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, SellerContextGuard, PermissionsGuard)
@Controller('seller/orders')
export class SellerOrderController {
  constructor(private readonly commerceService: CommerceService) {}

  @Get()
  @RequirePermissions('order.read')
  listOrders(
    @Req() req: Request & { user: SellerRequestContext },
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('status') status?: string,
  ) {
    return this.commerceService.listSellerOrders(
      req.user.sellerId,
      Math.max(1, Number(page) || 1),
      Math.min(50, Math.max(1, Number(limit) || 20)),
      status || undefined,
    );
  }

  @Get(':id')
  @RequirePermissions('order.read')
  getOrder(
    @Req() req: Request & { user: SellerRequestContext },
    @Param('id', ParseObjectIdPipe) id: string,
  ) {
    return this.commerceService.getSellerOrderById(req.user.sellerId, id);
  }

  @Post(':id/accept')
  @RequirePermissions('order.manage')
  acceptOrder(
    @Req() req: Request & { user: SellerRequestContext },
    @Param('id', ParseObjectIdPipe) id: string,
  ) {
    return this.commerceService.transitionSellerOrder(
      req.user.sellerId,
      req.user.userId,
      id,
      'ACCEPTED',
      'Seller accepted order',
      getRequestId(req),
    );
  }

  @Post(':id/reject')
  @RequirePermissions('order.manage')
  rejectOrder(
    @Req() req: Request & { user: SellerRequestContext },
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: SellerRejectOrderDto,
  ) {
    return this.commerceService.transitionSellerOrder(
      req.user.sellerId,
      req.user.userId,
      id,
      'CANCELLED',
      dto.reason,
      getRequestId(req),
    );
  }

  @Post(':id/pack')
  @RequirePermissions('order.manage')
  packOrder(
    @Req() req: Request & { user: SellerRequestContext },
    @Param('id', ParseObjectIdPipe) id: string,
  ) {
    return this.commerceService.transitionSellerOrder(
      req.user.sellerId,
      req.user.userId,
      id,
      'PACKING',
      'Packing started',
      getRequestId(req),
    );
  }
}

@ApiTags('commerce-admin')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, AdminAccessGuard, PermissionsGuard)
@Controller('admin')
export class AdminOrderController {
  constructor(private readonly commerceService: CommerceService) {}

  @Get('orders')
  @RequirePermissions('order.read')
  listOrders(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('status') status?: string,
  ) {
    return this.commerceService.listAdminOrders(
      Math.max(1, Number(page) || 1),
      Math.min(50, Math.max(1, Number(limit) || 20)),
      status || undefined,
    );
  }

  @Get('orders/:id')
  @RequirePermissions('order.read')
  getOrder(@Param('id', ParseObjectIdPipe) id: string) {
    return this.commerceService.getAdminOrderById(id);
  }

  @Get('orders/:id/history')
  @RequirePermissions('order.read')
  async getOrderHistory(@Param('id', ParseObjectIdPipe) id: string) {
    const order = await this.commerceService.getAdminOrderById(id);
    return order.history ?? [];
  }

  @Post('orders/:id/cancel')
  @RequirePermissions('order.manage')
  cancelOrder(
    @Req() req: Request & { user: AuthContext },
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: CancelOrderDto,
  ) {
    return this.commerceService.cancelAdminOrder(req.user.userId, id, dto.reason, getRequestId(req));
  }

  @Get('inventory/reservations')
  @RequirePermissions('order.read')
  listReservations(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('status') status?: string,
  ) {
    return this.commerceService.listAdminReservations(
      Math.max(1, Number(page) || 1),
      Math.min(50, Math.max(1, Number(limit) || 20)),
      status || undefined,
    );
  }
}
