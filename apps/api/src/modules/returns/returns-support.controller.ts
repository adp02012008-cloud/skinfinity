import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { RequirePermissions } from '../../common/decorators/auth-metadata.decorators';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import { AdminAccessGuard } from '../admin/admin-access.guard';
import { JwtAuthGuard, PermissionsGuard, type AuthContext } from '../auth/guards/auth.guards';
import { SellerContextGuard, type SellerRequestContext } from '../sellers/seller-context.guard';
import {
  CreateDisputeDto,
  CreateReturnDto,
  CreateSupportMessageDto,
  CreateSupportTicketDto,
  InspectReturnDto,
  ResolveDisputeDto,
  ResolveTicketDto,
  ReviewReturnDto,
  SchedulePickupDto,
} from './dto/returns.dto';
import { ReturnsSupportService } from './returns-support.service';

function getRequestId(req: Request): string | undefined {
  return (req as Request & { requestId?: string }).requestId;
}

@ApiTags('returns-support-buyer')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class BuyerReturnsSupportController {
  constructor(private readonly service: ReturnsSupportService) {}

  @Get('returns')
  listReturns(@Req() req: Request & { user: AuthContext }) {
    return this.service.listBuyerReturns(req.user.userId);
  }

  @Get('returns/:id')
  getReturn(@Req() req: Request & { user: AuthContext }, @Param('id', ParseObjectIdPipe) id: string) {
    return this.service.getBuyerReturnById(req.user.userId, id);
  }

  @Post('returns')
  createReturn(@Req() req: Request & { user: AuthContext }, @Body() dto: CreateReturnDto) {
    return this.service.createReturnRequest(req.user.userId, dto, getRequestId(req));
  }

  @Get('refunds')
  listRefunds(@Req() req: Request & { user: AuthContext }) {
    return this.service.listBuyerRefunds(req.user.userId);
  }

  @Get('support/tickets')
  listTickets(@Req() req: Request & { user: AuthContext }) {
    return this.service.listUserTickets(req.user.userId, 'BUYER');
  }

  @Post('support/tickets')
  createTicket(@Req() req: Request & { user: AuthContext }, @Body() dto: CreateSupportTicketDto) {
    return this.service.createTicket(req.user.userId, 'BUYER', dto);
  }

  @Get('support/tickets/:id/messages')
  getMessages(@Req() req: Request & { user: AuthContext }, @Param('id', ParseObjectIdPipe) id: string) {
    return this.service.getTicketMessages(id, req.user.userId, false);
  }

  @Post('support/tickets/:id/messages')
  addMessage(
    @Req() req: Request & { user: AuthContext },
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: CreateSupportMessageDto,
  ) {
    return this.service.addTicketMessage(id, req.user.userId, dto.content, false, false);
  }

  @Post('disputes')
  createDispute(@Req() req: Request & { user: AuthContext }, @Body() dto: CreateDisputeDto) {
    return this.service.createDispute(req.user.userId, dto);
  }
}

@ApiTags('returns-support-seller')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, SellerContextGuard, PermissionsGuard)
@Controller('seller')
export class SellerReturnsSupportController {
  constructor(private readonly service: ReturnsSupportService) {}

  @Get('returns')
  @RequirePermissions('order.read')
  listReturns(@Req() req: Request & { user: SellerRequestContext }) {
    return this.service.listSellerReturns(req.user.sellerId);
  }

  @Post('returns/:id/approve')
  @RequirePermissions('order.manage')
  approve(@Req() req: Request & { user: SellerRequestContext }, @Param('id', ParseObjectIdPipe) id: string) {
    return this.service.approveReturn(req.user.sellerId, req.user.userId, id, getRequestId(req));
  }

  @Post('returns/:id/reject')
  @RequirePermissions('order.manage')
  reject(
    @Req() req: Request & { user: SellerRequestContext },
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: ReviewReturnDto,
  ) {
    return this.service.rejectReturn(req.user.sellerId, req.user.userId, id, dto.reason ?? 'Rejected by seller', getRequestId(req));
  }

  @Post('returns/:id/schedule-pickup')
  @RequirePermissions('order.manage')
  schedulePickup(
    @Req() req: Request & { user: SellerRequestContext },
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: SchedulePickupDto,
  ) {
    return this.service.schedulePickup(req.user.sellerId, id, dto);
  }

  @Post('returns/:id/receive')
  @RequirePermissions('order.manage')
  receive(@Req() req: Request & { user: SellerRequestContext }, @Param('id', ParseObjectIdPipe) id: string) {
    return this.service.markReturnReceived(req.user.sellerId, id);
  }

  @Post('returns/:id/inspect')
  @RequirePermissions('order.manage')
  inspect(
    @Req() req: Request & { user: SellerRequestContext },
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: InspectReturnDto,
  ) {
    return this.service.inspectReturn(req.user.sellerId, req.user.userId, id, dto, getRequestId(req));
  }

  @Get('support/tickets')
  @RequirePermissions('order.read')
  listTickets(@Req() req: Request & { user: SellerRequestContext }) {
    return this.service.listUserTickets(req.user.userId, 'SELLER');
  }

  @Post('support/tickets')
  @RequirePermissions('order.read')
  createTicket(@Req() req: Request & { user: SellerRequestContext }, @Body() dto: CreateSupportTicketDto) {
    return this.service.createTicket(req.user.userId, 'SELLER', dto);
  }

  @Get('support/tickets/:id/messages')
  @RequirePermissions('order.read')
  getMessages(@Req() req: Request & { user: SellerRequestContext }, @Param('id', ParseObjectIdPipe) id: string) {
    return this.service.getTicketMessages(id, req.user.userId, false);
  }

  @Post('support/tickets/:id/messages')
  @RequirePermissions('order.read')
  addMessage(
    @Req() req: Request & { user: SellerRequestContext },
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: CreateSupportMessageDto,
  ) {
    return this.service.addTicketMessage(id, req.user.userId, dto.content, false, false);
  }
}

@ApiTags('returns-support-admin')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, AdminAccessGuard, PermissionsGuard)
@Controller('admin')
export class AdminReturnsSupportController {
  constructor(private readonly service: ReturnsSupportService) {}

  @Get('returns')
  @RequirePermissions('refund.review')
  listReturns() {
    return this.service.listAdminReturns();
  }

  @Get('support/tickets')
  @RequirePermissions('support.read')
  listTickets() {
    return this.service.listAdminTickets();
  }

  @Get('support/tickets/:id/messages')
  @RequirePermissions('support.read')
  getMessages(@Req() req: Request & { user: AuthContext }, @Param('id', ParseObjectIdPipe) id: string) {
    return this.service.getTicketMessages(id, req.user.userId, true);
  }

  @Post('support/tickets/:id/messages')
  @RequirePermissions('support.manage')
  addReply(
    @Req() req: Request & { user: AuthContext },
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: CreateSupportMessageDto,
  ) {
    return this.service.addTicketMessage(id, req.user.userId, dto.content, true, false);
  }

  @Post('support/tickets/:id/internal-notes')
  @RequirePermissions('support.manage')
  addInternalNote(
    @Req() req: Request & { user: AuthContext },
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: CreateSupportMessageDto,
  ) {
    return this.service.addTicketMessage(id, req.user.userId, dto.content, true, true);
  }

  @Post('support/tickets/:id/resolve')
  @RequirePermissions('support.manage')
  resolveTicket(
    @Req() req: Request & { user: AuthContext },
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: ResolveTicketDto,
  ) {
    return this.service.resolveAdminTicket(req.user.userId, id, dto.resolution);
  }

  @Get('disputes')
  @RequirePermissions('support.read')
  listDisputes() {
    return this.service.listAdminDisputes();
  }

  @Post('disputes/:id/resolve')
  @RequirePermissions('support.manage')
  resolveDispute(
    @Req() req: Request & { user: AuthContext },
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: ResolveDisputeDto,
  ) {
    return this.service.resolveDispute(req.user.userId, id, dto.resolution);
  }
}
