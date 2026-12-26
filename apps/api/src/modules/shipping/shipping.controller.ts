import { Body, Controller, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { RequirePermissions } from '../../common/decorators/auth-metadata.decorators';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import { AdminAccessGuard } from '../admin/admin-access.guard';
import { JwtAuthGuard, PermissionsGuard, type AuthContext } from '../auth/guards/auth.guards';
import { SellerContextGuard, type SellerRequestContext } from '../sellers/seller-context.guard';
import {
  AdminDeliveryReviewDto,
  AttachDeliveryProofDto,
  CreateShipmentDto,
  ReportDeliveryFailureDto,
  ReportDeliveryIssueDto,
  TrackingEventDto,
} from './dto/shipping.dto';
import { ShippingService } from './shipping.service';

function getRequestId(req: Request): string | undefined {
  return (req as Request & { requestId?: string }).requestId;
}

@ApiTags('shipping-seller')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, SellerContextGuard, PermissionsGuard)
@Controller('seller')
export class SellerShipmentsController {
  constructor(private readonly shippingService: ShippingService) {}

  @Get('shipments')
  @RequirePermissions('order.read')
  listShipments(
    @Req() req: Request & { user: SellerRequestContext },
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('status') status?: string,
  ) {
    return this.shippingService.listSellerShipments(
      req.user.sellerId,
      Math.max(1, Number(page) || 1),
      Math.min(50, Math.max(1, Number(limit) || 20)),
      status || undefined,
    );
  }

  @Get('shipments/:id')
  @RequirePermissions('order.read')
  getShipment(@Req() req: Request & { user: SellerRequestContext }, @Param('id', ParseObjectIdPipe) id: string) {
    return this.shippingService.getSellerShipmentById(req.user.sellerId, id);
  }

  @Post('orders/:sellerOrderId/shipments')
  @RequirePermissions('order.manage')
  createShipment(
    @Req() req: Request & { user: SellerRequestContext },
    @Param('sellerOrderId', ParseObjectIdPipe) sellerOrderId: string,
    @Body() dto: CreateShipmentDto,
  ) {
    return this.shippingService.createShipment(req.user.sellerId, req.user.userId, sellerOrderId, dto, getRequestId(req));
  }

  @Post('shipments/:id/ready-to-ship')
  @RequirePermissions('order.manage')
  readyToShip(@Req() req: Request & { user: SellerRequestContext }, @Param('id', ParseObjectIdPipe) id: string) {
    return this.shippingService.markReadyToShip(req.user.sellerId, req.user.userId, id, getRequestId(req));
  }

  @Post('shipments/:id/dispatch')
  @RequirePermissions('order.manage')
  dispatch(@Req() req: Request & { user: SellerRequestContext }, @Param('id', ParseObjectIdPipe) id: string) {
    return this.shippingService.dispatchShipment(req.user.sellerId, req.user.userId, id, getRequestId(req));
  }

  @Post('shipments/:id/tracking-events')
  @RequirePermissions('order.manage')
  addEvent(
    @Req() req: Request & { user: SellerRequestContext },
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: TrackingEventDto,
  ) {
    return this.shippingService.addTrackingEvent(req.user.sellerId, req.user.userId, id, dto, getRequestId(req));
  }

  @Post('shipments/:id/report-delivered')
  @RequirePermissions('order.manage')
  reportDelivered(@Req() req: Request & { user: SellerRequestContext }, @Param('id', ParseObjectIdPipe) id: string) {
    return this.shippingService.reportDelivered(req.user.sellerId, req.user.userId, id, getRequestId(req));
  }

  @Post('shipments/:id/delivery-proof')
  @RequirePermissions('order.manage')
  attachProof(
    @Req() req: Request & { user: SellerRequestContext },
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: AttachDeliveryProofDto,
  ) {
    return this.shippingService.attachDeliveryProof(req.user.sellerId, id, dto.fileAssetId);
  }

  @Post('shipments/:id/report-failure')
  @RequirePermissions('order.manage')
  reportFailure(
    @Req() req: Request & { user: SellerRequestContext },
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: ReportDeliveryFailureDto,
  ) {
    return this.shippingService.reportFailure(req.user.sellerId, req.user.userId, id, dto, getRequestId(req));
  }

  @Post('shipments/:id/reattempt')
  @RequirePermissions('order.manage')
  reattempt(@Req() req: Request & { user: SellerRequestContext }, @Param('id', ParseObjectIdPipe) id: string) {
    return this.shippingService.scheduleReattempt(req.user.sellerId, req.user.userId, id, getRequestId(req));
  }

  @Post('shipments/:id/return-to-origin')
  @RequirePermissions('order.manage')
  initiateRto(@Req() req: Request & { user: SellerRequestContext }, @Param('id', ParseObjectIdPipe) id: string) {
    return this.shippingService.initiateRto(req.user.sellerId, req.user.userId, id, getRequestId(req));
  }
}

@ApiTags('shipping-buyer')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('orders')
export class BuyerShipmentsController {
  constructor(private readonly shippingService: ShippingService) {}

  @Get(':orderId/shipments')
  listShipments(
    @Req() req: Request & { user: AuthContext },
    @Param('orderId', ParseObjectIdPipe) orderId: string,
  ) {
    return this.shippingService.listBuyerOrderShipments(req.user.userId, orderId);
  }

  @Post(':orderId/shipments/:shipmentId/confirm-delivery')
  confirmDelivery(
    @Req() req: Request & { user: AuthContext },
    @Param('orderId', ParseObjectIdPipe) orderId: string,
    @Param('shipmentId', ParseObjectIdPipe) shipmentId: string,
  ) {
    return this.shippingService.confirmDeliveryByBuyer(req.user.userId, orderId, shipmentId, getRequestId(req));
  }

  @Post(':orderId/shipments/:shipmentId/report-issue')
  reportIssue(
    @Req() req: Request & { user: AuthContext },
    @Param('orderId', ParseObjectIdPipe) orderId: string,
    @Param('shipmentId', ParseObjectIdPipe) shipmentId: string,
    @Body() dto: ReportDeliveryIssueDto,
  ) {
    return this.shippingService.reportIssueByBuyer(req.user.userId, orderId, shipmentId, dto.description, getRequestId(req));
  }
}

@ApiTags('shipping-admin')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, AdminAccessGuard, PermissionsGuard)
@Controller('admin')
export class AdminDeliveryController {
  constructor(private readonly shippingService: ShippingService) {}

  @Get('delivery/dashboard')
  @RequirePermissions('order.read')
  getDashboard() {
    return this.shippingService.getAdminDeliveryDashboard();
  }

  @Get('shipments')
  @RequirePermissions('order.read')
  listShipments(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('status') status?: string,
  ) {
    return this.shippingService.listAdminShipments(
      Math.max(1, Number(page) || 1),
      Math.min(50, Math.max(1, Number(limit) || 30)),
      status || undefined,
    );
  }

  @Post('shipments/:id/review-delivery')
  @RequirePermissions('order.manage')
  reviewDelivery(
    @Req() req: Request & { user: AuthContext },
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: AdminDeliveryReviewDto,
  ) {
    return this.shippingService.adminReviewDelivery(req.user.userId, id, dto, getRequestId(req));
  }
}
