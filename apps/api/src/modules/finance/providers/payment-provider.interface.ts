export interface CreateGatewayOrderInput {
  amountPaise: number;
  currency: string;
  receipt: string;
  notes?: Record<string, string>;
}

export interface CreateGatewayOrderOutput {
  provider: string;
  providerOrderId: string;
  amountPaise: number;
  currency: string;
  publicKeyId?: string;
  environment: 'SIMULATED' | 'SANDBOX' | 'LIVE';
}

export interface GatewayPaymentStatusOutput {
  providerPaymentId: string;
  providerOrderId?: string;
  status: string;
  amountPaise: number;
  currency: string;
  captured: boolean;
}

export interface CreateGatewayRefundOutput {
  providerRefundId: string;
  status: string;
  amountPaise: number;
}

export interface PaymentProviderAdapter {
  readonly providerName: string;
  createOrder(input: CreateGatewayOrderInput): Promise<CreateGatewayOrderOutput>;
  verifyCheckoutSignature(params: {
    orderId: string;
    paymentId: string;
    signature: string;
  }): boolean;
  verifyWebhookSignature(rawBody: Buffer, signature: string): boolean;
  fetchPayment?(providerPaymentId: string): Promise<GatewayPaymentStatusOutput>;
  createRefund?(params: {
    providerPaymentId: string;
    amountPaise: number;
    receipt: string;
  }): Promise<CreateGatewayRefundOutput>;
}
