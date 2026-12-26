import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ERROR_CODES } from '../../../common/constants/error-codes';
import type { AppEnv } from '../../../config/env.validation';
import {
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from '../finance-rules';
import type {
  CreateGatewayOrderInput,
  CreateGatewayOrderOutput,
  CreateGatewayRefundOutput,
  GatewayPaymentStatusOutput,
  PaymentProviderAdapter,
} from './payment-provider.interface';

const RAZORPAY_API_BASE = 'https://api.razorpay.com/v1';

@Injectable()
export class RazorpayPaymentProvider implements PaymentProviderAdapter {
  readonly providerName = 'razorpay';

  constructor(private readonly configService: ConfigService<AppEnv, true>) {}

  private getCredentials(): { keyId: string; keySecret: string; webhookSecret: string; mode: 'sandbox' | 'live' } {
    const keyId = this.configService.get('RAZORPAY_KEY_ID', { infer: true }) || '';
    const keySecret = this.configService.get('RAZORPAY_KEY_SECRET', { infer: true }) || '';
    const webhookSecret = this.configService.get('RAZORPAY_WEBHOOK_SECRET', { infer: true }) || '';
    const mode = this.configService.get('PAYMENT_MODE', { infer: true }) || 'sandbox';
    return { keyId, keySecret, webhookSecret, mode };
  }

  private getAuthHeader(keyId: string, keySecret: string): string {
    return `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`;
  }

  isConfigured(): boolean {
    const { keyId, keySecret } = this.getCredentials();
    return Boolean(keyId && keySecret);
  }

  async createOrder(input: CreateGatewayOrderInput): Promise<CreateGatewayOrderOutput> {
    const { keyId, keySecret, mode } = this.getCredentials();
    if (!keyId || !keySecret) {
      throw new ServiceUnavailableException({
        code: ERROR_CODES.PAYMENT_VERIFICATION_FAILED,
        message: 'Razorpay credentials are not configured in apps/api/.env.',
      });
    }
    if (mode === 'sandbox' && !keyId.startsWith('rzp_test_')) {
      throw new ServiceUnavailableException({
        code: ERROR_CODES.PAYMENT_VERIFICATION_FAILED,
        message: 'Sandbox mode requires a Razorpay Test key (rzp_test_...).',
      });
    }

    const res = await fetch(`${RAZORPAY_API_BASE}/orders`, {
      method: 'POST',
      headers: {
        Authorization: this.getAuthHeader(keyId, keySecret),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: input.amountPaise,
        currency: input.currency.toUpperCase(),
        receipt: input.receipt,
        notes: input.notes ?? {},
      }),
    });

    if (!res.ok) {
      throw new ServiceUnavailableException({
        code: ERROR_CODES.PAYMENT_VERIFICATION_FAILED,
        message: `Razorpay order creation failed with status ${res.status}.`,
      });
    }

    const data = (await res.json()) as { id: string; amount: number; currency: string };
    return {
      provider: this.providerName,
      providerOrderId: data.id,
      amountPaise: data.amount,
      currency: data.currency,
      publicKeyId: keyId,
      environment: mode === 'live' ? 'LIVE' : 'SANDBOX',
    };
  }

  verifyCheckoutSignature(params: {
    orderId: string;
    paymentId: string;
    signature: string;
  }): boolean {
    const { keySecret } = this.getCredentials();
    return verifyRazorpayPaymentSignature({ ...params, keySecret });
  }

  verifyWebhookSignature(rawBody: Buffer, signature: string): boolean {
    const { webhookSecret } = this.getCredentials();
    return verifyRazorpayWebhookSignature({ rawBody, signature, webhookSecret });
  }

  async fetchPayment(providerPaymentId: string): Promise<GatewayPaymentStatusOutput> {
    const { keyId, keySecret } = this.getCredentials();
    if (!keyId || !keySecret) {
      throw new ServiceUnavailableException({
        code: ERROR_CODES.PAYMENT_VERIFICATION_FAILED,
        message: 'Razorpay credentials are not configured.',
      });
    }

    const res = await fetch(`${RAZORPAY_API_BASE}/payments/${encodeURIComponent(providerPaymentId)}`, {
      method: 'GET',
      headers: { Authorization: this.getAuthHeader(keyId, keySecret) },
    });
    if (!res.ok) {
      throw new ServiceUnavailableException({
        code: ERROR_CODES.PAYMENT_VERIFICATION_FAILED,
        message: `Razorpay payment fetch failed with status ${res.status}.`,
      });
    }
    const data = (await res.json()) as {
      id: string;
      order_id?: string;
      status: string;
      amount: number;
      currency: string;
      captured?: boolean;
    };
    return {
      providerPaymentId: data.id,
      providerOrderId: data.order_id,
      status: data.status,
      amountPaise: data.amount,
      currency: data.currency,
      captured: Boolean(data.captured || data.status === 'captured'),
    };
  }

  async createRefund(params: {
    providerPaymentId: string;
    amountPaise: number;
    receipt: string;
  }): Promise<CreateGatewayRefundOutput> {
    const { keyId, keySecret } = this.getCredentials();
    const res = await fetch(
      `${RAZORPAY_API_BASE}/payments/${encodeURIComponent(params.providerPaymentId)}/refund`,
      {
        method: 'POST',
        headers: {
          Authorization: this.getAuthHeader(keyId, keySecret),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ amount: params.amountPaise, receipt: params.receipt }),
      },
    );
    if (!res.ok) {
      throw new ServiceUnavailableException({
        code: ERROR_CODES.PAYMENT_VERIFICATION_FAILED,
        message: `Razorpay refund failed with status ${res.status}.`,
      });
    }
    const data = (await res.json()) as { id: string; status: string; amount: number };
    return {
      providerRefundId: data.id,
      status: data.status,
      amountPaise: data.amount,
    };
  }
}
