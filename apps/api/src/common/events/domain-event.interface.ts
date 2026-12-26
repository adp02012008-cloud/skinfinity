export const DOMAIN_EVENT_NAMES = [
  'UserRegistered',
  'SellerRegistered',
  'SellerApproved',
  'ProductSubmitted',
  'ProductApproved',
  'InventoryReserved',
  'OrderCreated',
  'PaymentConfirmed',
  'OrderCancelled',
  'ShipmentDispatched',
  'OrderDelivered',
  'ReturnRequested',
  'RefundProcessed',
  'SettlementCompleted',
] as const;

export type DomainEventName = (typeof DOMAIN_EVENT_NAMES)[number];

export interface DomainEvent<TPayload extends Record<string, unknown> = Record<string, unknown>> {
  eventId: string;
  eventName: DomainEventName;
  version: number;
  aggregateType: string;
  aggregateId: string;
  occurredAt: string;
  correlationId?: string;
  payload: TPayload;
}
