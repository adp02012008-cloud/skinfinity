import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Public, RequirePermissions } from '../../common/decorators/auth-metadata.decorators';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import { AdminAccessGuard } from '../admin/admin-access.guard';
import { JwtAuthGuard, PermissionsGuard, type AuthContext } from '../auth/guards/auth.guards';
import { SellerContextGuard, type SellerRequestContext } from '../sellers/seller-context.guard';
import { CreateRefundDto, CreateSettlementDto, VerifyPaymentDto } from './dto/finance.dto';
import { FinanceService } from './finance.service';

@ApiTags('payments-buyer')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('payments/orders')
export class BuyerPaymentsController {
  constructor(private readonly financeService: FinanceService) {}

  @Get(':orderId/status')
  getStatus(
    @Req() req: Request & { user: AuthContext },
    @Param('orderId', ParseObjectIdPipe) orderId: string,
  ) {
    return this.financeService.getPaymentStatus(req.user.userId, orderId);
  }

  @Post(':orderId/initiate')
  initiate(
    @Req() req: Request & { user: AuthContext },
    @Param('orderId', ParseObjectIdPipe) orderId: string,
  ) {
    return this.financeService.initiateGatewayPayment(req.user.userId, orderId);
  }

  @Post(':orderId/verify')
  verify(
    @Req() req: Request & { user: AuthContext },
    @Param('orderId', ParseObjectIdPipe) orderId: string,
    @Body() dto: VerifyPaymentDto,
  ) {
    return this.financeService.verifyGatewayPayment(req.user.userId, orderId, dto);
  }

  @Post(':orderId/retry')
  retry(
    @Req() req: Request & { user: AuthContext },
    @Param('orderId', ParseObjectIdPipe) orderId: string,
  ) {
    return this.financeService.initiateGatewayPayment(req.user.userId, orderId);
  }
}

@ApiTags('webhooks')
@Controller('webhooks')
export class PaymentWebhooksController {
  constructor(private readonly financeService: FinanceService) {}

  @Public()
  @Post('razorpay')
  handleRazorpay(
    @Req() req: Request & { rawBody?: Buffer },
    @Headers('x-razorpay-signature') signature: string,
    @Headers('x-razorpay-event-id') eventId: string,
  ) {
    const rawBody = req.rawBody ?? Buffer.from(JSON.stringify(req.body ?? {}));
    return this.financeService.handleRazorpayWebhook(rawBody, signature ?? '', eventId ?? '');
  }
}

@ApiTags('finance-seller')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, SellerContextGuard, PermissionsGuard)
@Controller('seller/finance')
export class SellerFinanceController {
  constructor(private readonly financeService: FinanceService) {}

  @Get('summary')
  @RequirePermissions('finance.read')
  getSummary(@Req() req: Request & { user: SellerRequestContext }) {
    return this.financeService.getSellerFinanceSummary(req.user.sellerId);
  }

  @Get('earnings')
  @RequirePermissions('finance.read')
  getEarnings(@Req() req: Request & { user: SellerRequestContext }) {
    return this.financeService.getSellerFinanceSummary(req.user.sellerId);
  }

  @Get('ledger')
  @RequirePermissions('finance.read')
  getLedger(
    @Req() req: Request & { user: SellerRequestContext },
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.financeService.getSellerLedger(
      req.user.sellerId,
      Math.max(1, Number(page) || 1),
      Math.min(50, Math.max(1, Number(limit) || 30)),
    );
  }

  @Get('settlements')
  @RequirePermissions('settlement.read')
  getSettlements(@Req() req: Request & { user: SellerRequestContext }) {
    return this.financeService.getSellerSettlements(req.user.sellerId);
  }
}

@ApiTags('finance-admin')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, AdminAccessGuard, PermissionsGuard)
@Controller('admin')
export class AdminFinanceController {
  constructor(private readonly financeService: FinanceService) {}

  @Get('finance/summary')
  @RequirePermissions('finance.read')
  getSummary() {
    return this.financeService.getAdminFinanceSummary();
  }

  @Get('payments')
  @RequirePermissions('payment.read')
  listPayments(@Query('page') page?: string, @Query('limit') limit?: string) {
    return this.financeService.listAdminPayments(
      Math.max(1, Number(page) || 1),
      Math.min(50, Math.max(1, Number(limit) || 30)),
    );
  }

  @Get('ledger')
  @RequirePermissions('finance.read')
  listLedger(@Query('page') page?: string, @Query('limit') limit?: string) {
    return this.financeService.listAdminLedger(
      Math.max(1, Number(page) || 1),
      Math.min(50, Math.max(1, Number(limit) || 30)),
    );
  }

  @Post('ledger/orders/:orderId/post-capture')
  @RequirePermissions('finance.read')
  postCapture(
    @Req() req: Request & { user: AuthContext },
    @Param('orderId', ParseObjectIdPipe) orderId: string,
  ) {
    return this.financeService.postOrderCaptureLedger(orderId, req.user.userId);
  }

  @Get('settlements')
  @RequirePermissions('settlement.read')
  listSettlements() {
    return this.financeService.listAdminSettlements();
  }

  @Post('settlements')
  @RequirePermissions('settlement.process')
  createSettlement(@Req() req: Request & { user: AuthContext }, @Body() dto: CreateSettlementDto) {
    return this.financeService.createDraftSettlement(req.user.userId, dto);
  }

  @Get('refunds')
  @RequirePermissions('refund.review')
  listRefunds() {
    return this.financeService.listAdminRefunds();
  }

  @Post('refunds')
  @RequirePermissions('refund.process')
  createRefund(@Req() req: Request & { user: AuthContext }, @Body() dto: CreateRefundDto) {
    return this.financeService.createSandboxRefund(req.user.userId, dto);
  }

  @Get('finance/reconciliation')
  @RequirePermissions('finance.read')
  getReconciliation() {
    return this.financeService.getReconciliationIssues();
  }
}
