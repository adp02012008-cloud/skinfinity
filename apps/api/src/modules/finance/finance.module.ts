import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuditLogSchema } from '../audit/schemas/audit-log.schema';
import { AuthModule } from '../auth/auth.module';
import { OrderSchema } from '../orders/schemas/order.schema';
import { SellerOrderSchema } from '../orders/schemas/seller-order.schema';
import { PaymentSchema } from '../payments/schemas/payment.schema';
import { RefundSchema } from '../payments/schemas/refund.schema';
import { WebhookEventSchema } from '../payments/schemas/webhook-event.schema';
import { SellerSchema } from '../sellers/schemas/seller.schema';
import { SellerMembershipSchema } from '../users/schemas/seller-membership.schema';
import { SessionSchema } from '../users/schemas/session.schema';
import { UserSchema } from '../users/schemas/user.schema';
import {
  AdminFinanceController,
  BuyerPaymentsController,
  PaymentWebhooksController,
  SellerFinanceController,
} from './finance.controller';
import { FinanceService } from './finance.service';
import { RazorpayPaymentProvider } from './providers/razorpay-payment.provider';
import { CommissionRuleSchema } from './schemas/commission-rule.schema';
import { FinancialAccountSchema } from './schemas/financial-account.schema';
import { LedgerEntrySchema } from './schemas/ledger-entry.schema';
import { LedgerTransactionSchema } from './schemas/ledger-transaction.schema';
import { SettlementItemSchema } from './schemas/settlement-item.schema';
import { SettlementSchema } from './schemas/settlement.schema';

const hasMongoUri = Boolean(process.env.MONGODB_URI && process.env.MONGODB_URI.trim().length > 0);

@Module({
  imports: [
    AuthModule,
    ...(hasMongoUri
      ? [
          MongooseModule.forFeature([
            { name: 'Order', schema: OrderSchema },
            { name: 'SellerOrder', schema: SellerOrderSchema },
            { name: 'Payment', schema: PaymentSchema },
            { name: 'Refund', schema: RefundSchema },
            { name: 'WebhookEvent', schema: WebhookEventSchema },
            { name: 'CommissionRule', schema: CommissionRuleSchema },
            { name: 'FinancialAccount', schema: FinancialAccountSchema },
            { name: 'LedgerTransaction', schema: LedgerTransactionSchema },
            { name: 'LedgerEntry', schema: LedgerEntrySchema },
            { name: 'Settlement', schema: SettlementSchema },
            { name: 'SettlementItem', schema: SettlementItemSchema },
            { name: 'AuditLog', schema: AuditLogSchema },
            { name: 'Seller', schema: SellerSchema },
            { name: 'SellerMembership', schema: SellerMembershipSchema },
            { name: 'Session', schema: SessionSchema },
            { name: 'User', schema: UserSchema },
          ]),
        ]
      : []),
  ],
  controllers: [
    BuyerPaymentsController,
    PaymentWebhooksController,
    SellerFinanceController,
    AdminFinanceController,
  ],
  providers: [FinanceService, RazorpayPaymentProvider],
  exports: [FinanceService, RazorpayPaymentProvider],
})
export class FinanceModule {}
