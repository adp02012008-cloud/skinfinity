import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type ClientSession, type Model } from 'mongoose';
import { ERROR_CODES } from '../../common/constants/error-codes';
import type { AppEnv } from '../../config/env.validation';
import { TransactionService } from '../../database/transaction.service';
import type { AuditLogDocument } from '../audit/schemas/audit-log.schema';
import type { ProductVariantDocument } from '../catalog/schemas/product-variant.schema';
import type { ProductDocument } from '../catalog/schemas/product.schema';
import type { SellerListingDocument } from '../catalog/schemas/seller-listing.schema';
import type { InventoryMovementDocument } from '../inventory/schemas/inventory-movement.schema';
import type { InventoryReservationDocument } from '../inventory/schemas/inventory-reservation.schema';
import type { InventoryDocument } from '../inventory/schemas/inventory.schema';
import type { OutboxEventDocument } from '../jobs/schemas/outbox-event.schema';
import type { NotificationDocument } from '../notifications/schemas/notification.schema';
import type { OrderStatusHistoryDocument } from '../orders/schemas/order-status-history.schema';
import type { OrderDocument } from '../orders/schemas/order.schema';
import type { SellerOrderDocument } from '../orders/schemas/seller-order.schema';
import type { PaymentAttemptDocument } from '../payments/schemas/payment-attempt.schema';
import type { PaymentDocument } from '../payments/schemas/payment.schema';
import type { CouponRedemptionDocument } from '../promotions/schemas/coupon-redemption.schema';
import type { CouponDocument } from '../promotions/schemas/coupon.schema';
import type { SellerServiceabilityDocument } from '../sellers/schemas/seller-serviceability.schema';
import type { SellerDocument } from '../sellers/schemas/seller.schema';
import type { CartDocument } from '../shopping/schemas/cart.schema';
import type { CheckoutSessionDocument } from '../shopping/schemas/checkout-session.schema';
import type { AddressDocument } from '../users/schemas/address.schema';
import type { UserDocument } from '../users/schemas/user.schema';
import {
  allocateDiscountPaise,
  assertValidSellerOrderTransition,
  calculateCouponDiscountPaise,
  calculateSellerShippingPaise,
  deriveParentOrderStatus,
  generateOrderNumber,
  generateSellerOrderNumber,
} from './commerce-rules';
import type { CheckoutQuoteDto } from './dto/commerce.dto';

export interface EnrichedCartItem {
  listingId: string;
  productId: string;
  variantId: string | null;
  sellerId: string;
  sellerName: string;
  sellerSlug?: string;
  productTitle: string;
  productSlug: string;
  imageUrl: string | null;
  variantLabel: string | null;
  sellerSku?: string;
  quantity: number;
  unitSellingPricePaise: number;
  unitMrpPaise: number;
  lineSubtotalPaise: number;
  availableQuantity: number;
  isEligible: boolean;
  unavailableReason?: string;
  currency: string;
  returnWindowDays: number;
  categoryId?: string;
  addedAt: string;
}

@Injectable()
export class CommerceService {
  constructor(
    private readonly configService: ConfigService<AppEnv, true>,
    private readonly transactionService: TransactionService,
    @Optional() @InjectModel('Cart') private readonly cartModel?: Model<CartDocument>,
    @Optional() @InjectModel('CheckoutSession') private readonly checkoutSessionModel?: Model<CheckoutSessionDocument>,
    @Optional() @InjectModel('Order') private readonly orderModel?: Model<OrderDocument>,
    @Optional() @InjectModel('SellerOrder') private readonly sellerOrderModel?: Model<SellerOrderDocument>,
    @Optional() @InjectModel('OrderStatusHistory') private readonly orderHistoryModel?: Model<OrderStatusHistoryDocument>,
    @Optional() @InjectModel('SellerListing') private readonly listingModel?: Model<SellerListingDocument>,
    @Optional() @InjectModel('Product') private readonly productModel?: Model<ProductDocument>,
    @Optional() @InjectModel('ProductVariant') private readonly variantModel?: Model<ProductVariantDocument>,
    @Optional() @InjectModel('Seller') private readonly sellerModel?: Model<SellerDocument>,
    @Optional() @InjectModel('SellerServiceability') private readonly serviceabilityModel?: Model<SellerServiceabilityDocument>,
    @Optional() @InjectModel('Inventory') private readonly inventoryModel?: Model<InventoryDocument>,
    @Optional() @InjectModel('InventoryReservation') private readonly reservationModel?: Model<InventoryReservationDocument>,
    @Optional() @InjectModel('InventoryMovement') private readonly movementModel?: Model<InventoryMovementDocument>,
    @Optional() @InjectModel('Payment') private readonly paymentModel?: Model<PaymentDocument>,
    @Optional() @InjectModel('PaymentAttempt') private readonly paymentAttemptModel?: Model<PaymentAttemptDocument>,
    @Optional() @InjectModel('Coupon') private readonly couponModel?: Model<CouponDocument>,
    @Optional() @InjectModel('CouponRedemption') private readonly couponRedemptionModel?: Model<CouponRedemptionDocument>,
    @Optional() @InjectModel('Address') private readonly addressModel?: Model<AddressDocument>,
    @Optional() @InjectModel('User') private readonly userModel?: Model<UserDocument>,
    @Optional() @InjectModel('Notification') private readonly notificationModel?: Model<NotificationDocument>,
    @Optional() @InjectModel('AuditLog') private readonly auditModel?: Model<AuditLogDocument>,
    @Optional() @InjectModel('OutboxEvent') private readonly outboxModel?: Model<OutboxEventDocument>,
  ) {}

  private requireDb() {
    if (
      !this.cartModel ||
      !this.checkoutSessionModel ||
      !this.orderModel ||
      !this.sellerOrderModel ||
      !this.orderHistoryModel ||
      !this.listingModel ||
      !this.productModel ||
      !this.variantModel ||
      !this.sellerModel ||
      !this.serviceabilityModel ||
      !this.inventoryModel ||
      !this.reservationModel ||
      !this.movementModel ||
      !this.paymentModel ||
      !this.paymentAttemptModel ||
      !this.couponModel ||
      !this.couponRedemptionModel ||
      !this.addressModel ||
      !this.userModel ||
      !this.notificationModel ||
      !this.auditModel ||
      !this.outboxModel
    ) {
      throw new ServiceUnavailableException({
        code: ERROR_CODES.DATABASE_UNAVAILABLE,
        message: 'Database is not configured. Add MONGODB_URI to apps/api/.env.',
      });
    }
    return {
      cartModel: this.cartModel,
      checkoutSessionModel: this.checkoutSessionModel,
      orderModel: this.orderModel,
      sellerOrderModel: this.sellerOrderModel,
      orderHistoryModel: this.orderHistoryModel,
      listingModel: this.listingModel,
      productModel: this.productModel,
      variantModel: this.variantModel,
      sellerModel: this.sellerModel,
      serviceabilityModel: this.serviceabilityModel,
      inventoryModel: this.inventoryModel,
      reservationModel: this.reservationModel,
      movementModel: this.movementModel,
      paymentModel: this.paymentModel,
      paymentAttemptModel: this.paymentAttemptModel,
      couponModel: this.couponModel,
      couponRedemptionModel: this.couponRedemptionModel,
      addressModel: this.addressModel,
      userModel: this.userModel,
      notificationModel: this.notificationModel,
      auditModel: this.auditModel,
      outboxModel: this.outboxModel,
    };
  }

  private get currency(): string {
    return this.configService.get('ORDER_CURRENCY', { infer: true }) || 'INR';
  }

  private get maxCartItems(): number {
    return this.configService.get('CART_MAX_ITEMS', { infer: true }) || 50;
  }

  private get maxQtyPerItem(): number {
    return this.configService.get('CART_MAX_QUANTITY_PER_ITEM', { infer: true }) || 20;
  }

  private get quoteExpiryMs(): number {
    return (this.configService.get('CHECKOUT_QUOTE_EXPIRY_MINUTES', { infer: true }) || 10) * 60_000;
  }

  private get reservationExpiryMs(): number {
    return (this.configService.get('INVENTORY_RESERVATION_EXPIRY_MINUTES', { infer: true }) || 15) * 60_000;
  }

  private assertSimulatorEnabled(): void {
    const nodeEnv = this.configService.get('NODE_ENV', { infer: true });
    const enabled = this.configService.get('ENABLE_PAYMENT_SIMULATOR', { infer: true });
    if (nodeEnv === 'production' || !enabled) {
      throw new ForbiddenException({
        code: ERROR_CODES.PAYMENT_SIMULATOR_DISABLED,
        message: 'Development payment simulator is disabled in this environment.',
      });
    }
  }

  private async enrichListings(
    rawItems: Array<{ listingId: Types.ObjectId; quantity: number; addedAt?: Date }>,
    session?: ClientSession,
  ): Promise<EnrichedCartItem[]> {
    const db = this.requireDb();
    if (rawItems.length === 0) return [];

    const listingIds = rawItems.map((i) => i.listingId);
    const listings = await db.listingModel.find({ _id: { $in: listingIds } }).session(session ?? null).lean();
    const listingMap = new Map(listings.map((l) => [l._id.toString(), l]));

    const productIds = Array.from(new Set(listings.map((l) => l.productId.toString()))).map(
      (id) => new Types.ObjectId(id),
    );
    const variantIds = Array.from(
      new Set(listings.map((l) => l.variantId?.toString()).filter((v): v is string => Boolean(v))),
    ).map((id) => new Types.ObjectId(id));
    const sellerIds = Array.from(new Set(listings.map((l) => l.sellerId.toString()))).map(
      (id) => new Types.ObjectId(id),
    );

    const [products, variants, sellers, inventories] = await Promise.all([
      db.productModel.find({ _id: { $in: productIds } }).session(session ?? null).lean(),
      variantIds.length
        ? db.variantModel.find({ _id: { $in: variantIds } }).session(session ?? null).lean()
        : [],
      db.sellerModel.find({ _id: { $in: sellerIds } }).session(session ?? null).lean(),
      db.inventoryModel.find({ listingId: { $in: listingIds } }).session(session ?? null).lean(),
    ]);

    const productMap = new Map(products.map((p) => [p._id.toString(), p]));
    const variantMap = new Map(variants.map((v) => [v._id.toString(), v]));
    const sellerMap = new Map(sellers.map((s) => [s._id.toString(), s]));
    const inventoryMap = new Map(inventories.map((inv) => [inv.listingId.toString(), inv]));

    return rawItems.map((raw) => {
      const listing = listingMap.get(raw.listingId.toString());
      if (!listing) {
        return {
          listingId: raw.listingId.toString(),
          productId: '',
          variantId: null,
          sellerId: '',
          sellerName: 'Unavailable seller',
          productTitle: 'Product no longer available',
          productSlug: '',
          imageUrl: null,
          variantLabel: null,
          quantity: raw.quantity,
          unitSellingPricePaise: 0,
          unitMrpPaise: 0,
          lineSubtotalPaise: 0,
          availableQuantity: 0,
          isEligible: false,
          unavailableReason: 'Listing no longer exists',
          currency: this.currency,
          returnWindowDays: 0,
          addedAt: (raw.addedAt ?? new Date()).toISOString(),
        };
      }

      const product = productMap.get(listing.productId.toString());
      const variant = listing.variantId ? variantMap.get(listing.variantId.toString()) : undefined;
      const seller = sellerMap.get(listing.sellerId.toString());
      const inv = inventoryMap.get(listing._id.toString());
      const availableQuantity = inv?.availableQuantity ?? 0;

      let unavailableReason: string | undefined;
      if (!product || product.approvalStatus !== 'APPROVED') {
        unavailableReason = 'Product is not currently approved for sale';
      } else if (listing.variantId && (!variant || variant.isActive === false)) {
        unavailableReason = 'This product variant is no longer available';
      } else if (!seller || seller.verificationStatus !== 'APPROVED' || seller.accountStatus !== 'ACTIVE') {
        unavailableReason = 'Seller is currently unavailable';
      } else if (listing.listingStatus !== 'ACTIVE') {
        unavailableReason = 'This seller offer is currently inactive';
      } else if (availableQuantity <= 0) {
        unavailableReason = 'Out of stock';
      } else if (availableQuantity < raw.quantity) {
        unavailableReason = `Only ${availableQuantity} unit(s) available`;
      }

      const firstImg =
        Array.isArray(product?.imageAssetIds) && product.imageAssetIds.length > 0
          ? `/api/v1/files/public/${product.imageAssetIds[0].toString()}`
          : null;

      const variantLabel = variant?.attributes
        ? Object.entries(variant.attributes as Record<string, unknown>)
            .map(([k, v]) => `${k}: ${String(v)}`)
            .join(', ')
        : null;

      const unitPrice = listing.sellingPricePaise;
      return {
        listingId: listing._id.toString(),
        productId: listing.productId.toString(),
        variantId: listing.variantId ? listing.variantId.toString() : null,
        sellerId: listing.sellerId.toString(),
        sellerName: seller?.storeName ?? 'Unknown Seller',
        sellerSlug: seller?.storeSlug,
        productTitle: product?.name ?? 'Unavailable product',
        productSlug: product?.slug ?? '',
        imageUrl: firstImg,
        variantLabel,
        sellerSku: listing.sellerSku,
        quantity: raw.quantity,
        unitSellingPricePaise: unitPrice,
        unitMrpPaise: listing.mrpPaise,
        lineSubtotalPaise: unitPrice * raw.quantity,
        availableQuantity,
        isEligible: !unavailableReason,
        unavailableReason,
        currency: listing.currency || this.currency,
        returnWindowDays: listing.returnWindowDays ?? 7,
        categoryId: product?.categoryId?.toString(),
        addedAt: (raw.addedAt ?? new Date()).toISOString(),
      };
    });
  }

  private buildCartResponse(buyerId: string, cartId: string | null, items: EnrichedCartItem[]) {
    const groupMap = new Map<
      string,
      { sellerId: string; sellerName: string; sellerSlug?: string; items: EnrichedCartItem[]; subtotalPaise: number; eligibleItemCount: number }
    >();

    let subtotalPaise = 0;
    let eligibleItemCount = 0;

    for (const item of items) {
      let group = groupMap.get(item.sellerId);
      if (!group) {
        group = {
          sellerId: item.sellerId,
          sellerName: item.sellerName,
          sellerSlug: item.sellerSlug,
          items: [],
          subtotalPaise: 0,
          eligibleItemCount: 0,
        };
        groupMap.set(item.sellerId, group);
      }
      group.items.push(item);
      if (item.isEligible) {
        group.subtotalPaise += item.lineSubtotalPaise;
        group.eligibleItemCount += item.quantity;
        subtotalPaise += item.lineSubtotalPaise;
        eligibleItemCount += item.quantity;
      }
    }

    return {
      id: cartId,
      buyerId,
      items,
      sellerGroups: Array.from(groupMap.values()),
      appliedCoupon: null,
      summary: {
        itemCount: items.reduce((s, i) => s + i.quantity, 0),
        eligibleItemCount,
        subtotalPaise,
        discountPaise: 0,
        estimatedTotalPaise: subtotalPaise,
        currency: this.currency,
      },
    };
  }

  async getCart(buyerId: string) {
    const db = this.requireDb();
    const cart = await db.cartModel.findOne({ buyerId: new Types.ObjectId(buyerId) }).lean();
    if (!cart) {
      return this.buildCartResponse(buyerId, null, []);
    }
    const items = await this.enrichListings(cart.items);
    return this.buildCartResponse(buyerId, cart._id.toString(), items);
  }

  async addCartItem(buyerId: string, listingId: string, quantity: number, requestId?: string) {
    const db = this.requireDb();
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > this.maxQtyPerItem) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: `Quantity must be an integer between 1 and ${this.maxQtyPerItem}.`,
      });
    }

    const listingObjId = new Types.ObjectId(listingId);
    const enrichedCheck = await this.enrichListings([{ listingId: listingObjId, quantity }]);
    const itemInfo = enrichedCheck[0];
    if (!itemInfo || !itemInfo.isEligible) {
      throw new BadRequestException({
        code: ERROR_CODES.ITEM_UNAVAILABLE,
        message: itemInfo?.unavailableReason ?? 'Selected listing is not available for purchase.',
      });
    }

    const buyerObjId = new Types.ObjectId(buyerId);
    let cart = await db.cartModel.findOne({ buyerId: buyerObjId });
    if (!cart) {
      cart = await db.cartModel.create({
        buyerId: buyerObjId,
        items: [
          {
            listingId: listingObjId,
            productId: new Types.ObjectId(itemInfo.productId),
            variantId: itemInfo.variantId ? new Types.ObjectId(itemInfo.variantId) : null,
            quantity,
            addedAt: new Date(),
          },
        ],
      });
    } else {
      const existing = cart.items.find((i) => i.listingId.toString() === listingId);
      if (existing) {
        const nextQty = existing.quantity + quantity;
        if (nextQty > this.maxQtyPerItem) {
          throw new BadRequestException({
            code: ERROR_CODES.CART_LIMIT_EXCEEDED,
            message: `Maximum ${this.maxQtyPerItem} units allowed per item.`,
          });
        }
        if (nextQty > itemInfo.availableQuantity) {
          throw new ConflictException({
            code: ERROR_CODES.INSUFFICIENT_STOCK,
            message: `Only ${itemInfo.availableQuantity} unit(s) available in stock.`,
          });
        }
        existing.quantity = nextQty;
      } else {
        if (cart.items.length >= this.maxCartItems) {
          throw new BadRequestException({
            code: ERROR_CODES.CART_LIMIT_EXCEEDED,
            message: `Cart cannot exceed ${this.maxCartItems} distinct items.`,
          });
        }
        cart.items.push({
          listingId: listingObjId,
          productId: new Types.ObjectId(itemInfo.productId),
          variantId: itemInfo.variantId ? new Types.ObjectId(itemInfo.variantId) : null,
          quantity,
          addedAt: new Date(),
        });
      }
      await cart.save();
    }

    await db.auditModel.create({
      actorUserId: buyerObjId,
      actorRole: 'BUYER',
      action: 'CART_ITEM_ADDED',
      resourceType: 'carts',
      resourceId: cart._id.toString(),
      requestId,
      outcome: 'SUCCESS',
      metadata: { listingId, quantity },
    });

    return this.getCart(buyerId);
  }

  async updateCartItem(buyerId: string, listingId: string, quantity: number) {
    const db = this.requireDb();
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > this.maxQtyPerItem) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: `Quantity must be an integer between 1 and ${this.maxQtyPerItem}.`,
      });
    }
    const cart = await db.cartModel.findOne({ buyerId: new Types.ObjectId(buyerId) });
    if (!cart) {
      throw new NotFoundException({ code: ERROR_CODES.CART_EMPTY, message: 'Cart not found.' });
    }
    const existing = cart.items.find((i) => i.listingId.toString() === listingId);
    if (!existing) {
      throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Item not found in cart.' });
    }

    const enrichedCheck = await this.enrichListings([
      { listingId: new Types.ObjectId(listingId), quantity },
    ]);
    if (!enrichedCheck[0]?.isEligible) {
      throw new ConflictException({
        code: ERROR_CODES.INSUFFICIENT_STOCK,
        message: enrichedCheck[0]?.unavailableReason ?? 'Requested quantity is not available.',
      });
    }

    existing.quantity = quantity;
    await cart.save();
    return this.getCart(buyerId);
  }

  async removeCartItem(buyerId: string, listingId: string) {
    const db = this.requireDb();
    await db.cartModel.updateOne(
      { buyerId: new Types.ObjectId(buyerId) },
      { $pull: { items: { listingId: new Types.ObjectId(listingId) } } },
    );
    return this.getCart(buyerId);
  }

  async evaluateCoupon(
    buyerId: string,
    code: string,
    items: EnrichedCartItem[],
    session?: ClientSession,
  ) {
    const db = this.requireDb();
    const normalized = code.trim().toUpperCase();
    const coupon = await db.couponModel
      .findOne({ code: normalized })
      .session(session ?? null)
      .lean();

    if (!coupon || !coupon.isActive) {
      return { valid: false, discountAmountPaise: 0, message: 'Coupon code is invalid or inactive.' };
    }
    const now = Date.now();
    if (coupon.startsAt.getTime() > now || coupon.expiresAt.getTime() < now) {
      return { valid: false, discountAmountPaise: 0, message: 'Coupon is not valid at this time.' };
    }

    const [globalUsed, buyerUsed] = await Promise.all([
      db.couponRedemptionModel
        .countDocuments({ couponId: coupon._id, status: { $in: ['RESERVED', 'APPLIED'] } })
        .session(session ?? null),
      db.couponRedemptionModel
        .countDocuments({
          couponId: coupon._id,
          buyerId: new Types.ObjectId(buyerId),
          status: { $in: ['RESERVED', 'APPLIED'] },
        })
        .session(session ?? null),
    ]);

    if (coupon.usageLimit !== undefined && globalUsed >= coupon.usageLimit) {
      return { valid: false, discountAmountPaise: 0, message: 'Coupon usage limit has been reached.' };
    }
    if (buyerUsed >= coupon.perUserLimit) {
      return { valid: false, discountAmountPaise: 0, message: 'You have already used this coupon.' };
    }

    const sellerSet = new Set(coupon.eligibleSellerIds.map((id) => id.toString()));
    const categorySet = new Set(coupon.eligibleCategoryIds.map((id) => id.toString()));

    const eligibleItems = items.filter((item) => {
      if (!item.isEligible) return false;
      if (sellerSet.size > 0 && !sellerSet.has(item.sellerId)) return false;
      if (categorySet.size > 0 && (!item.categoryId || !categorySet.has(item.categoryId))) return false;
      return true;
    });

    const eligibleSubtotalPaise = eligibleItems.reduce((s, i) => s + i.lineSubtotalPaise, 0);
    const calc = calculateCouponDiscountPaise({
      discountType: coupon.discountType as 'PERCENTAGE' | 'FIXED',
      discountValue: coupon.discountValue,
      minOrderAmountPaise: coupon.minOrderAmountPaise,
      maxDiscountPaise: coupon.maxDiscountPaise,
      eligibleSubtotalPaise,
    });

    if (!calc.valid) {
      return { valid: false, discountAmountPaise: 0, message: calc.reason };
    }

    return {
      couponId: coupon._id.toString(),
      code: coupon.code,
      discountType: coupon.discountType as 'PERCENTAGE' | 'FIXED',
      discountValue: coupon.discountValue,
      discountAmountPaise: calc.discountPaise,
      eligibleSubtotalPaise,
      eligibleListingIds: eligibleItems.map((i) => i.listingId),
      fundingSource: sellerSet.size > 0 ? ('SELLER' as const) : ('MARKETPLACE' as const),
      valid: true,
    };
  }

  async applyCartCoupon(buyerId: string, code: string) {
    const cart = await this.getCart(buyerId);
    if (cart.items.length === 0) {
      throw new BadRequestException({ code: ERROR_CODES.CART_EMPTY, message: 'Your cart is empty.' });
    }
    const result = await this.evaluateCoupon(buyerId, code, cart.items as EnrichedCartItem[]);
    if (!result.valid) {
      throw new BadRequestException({
        code: ERROR_CODES.COUPON_INVALID,
        message: result.message ?? 'Coupon cannot be applied.',
      });
    }
    return {
      code: result.code,
      discountType: result.discountType,
      discountValue: result.discountValue,
      discountAmountPaise: result.discountAmountPaise,
      eligibleSubtotalPaise: result.eligibleSubtotalPaise,
      fundingSource: result.fundingSource,
      valid: true,
    };
  }

  private async resolveSellerServiceability(
    sellerId: string,
    pinCode: string,
    state: string,
    sellerSubtotalPaise: number,
    session?: ClientSession,
  ) {
    const db = this.requireDb();
    const rules = await db.serviceabilityModel
      .find({ sellerId: new Types.ObjectId(sellerId), isActive: true })
      .session(session ?? null)
      .lean();

    if (rules.length === 0) {
      return {
        serviceable: false,
        message: 'Seller has not configured delivery rules for this address.',
        shippingPaise: 0,
        estimatedMinDays: null,
        estimatedMaxDays: null,
      };
    }

    const normalizedPin = pinCode.trim();
    const normalizedState = state.trim().toLowerCase();

    const matched =
      rules.find((r) => (r.pinCodes ?? []).includes(normalizedPin)) ??
      rules.find((r) => (r.states ?? []).some((s) => s.trim().toLowerCase() === normalizedState)) ??
      rules.find((r) => (r.pinCodes ?? []).length === 0 && (r.states ?? []).length === 0);

    if (!matched) {
      return {
        serviceable: false,
        message: `Seller does not deliver to PIN code ${normalizedPin}.`,
        shippingPaise: 0,
        estimatedMinDays: null,
        estimatedMaxDays: null,
      };
    }

    const shippingPaise = calculateSellerShippingPaise({
      sellerSubtotalPaise,
      shippingChargePaise: matched.shippingChargePaise,
      freeShippingThresholdPaise: matched.freeShippingThresholdPaise,
    });

    return {
      serviceable: true,
      shippingPaise,
      estimatedMinDays: matched.estimatedMinDays,
      estimatedMaxDays: matched.estimatedMaxDays,
    };
  }

  async createCheckoutQuote(buyerId: string, dto: CheckoutQuoteDto, requestId?: string) {
    const db = this.requireDb();
    const buyerObjId = new Types.ObjectId(buyerId);

    const address = await db.addressModel
      .findOne({ _id: new Types.ObjectId(dto.addressId), userId: buyerObjId })
      .lean();
    if (!address) {
      throw new NotFoundException({
        code: ERROR_CODES.RESOURCE_NOT_FOUND,
        message: 'Delivery address not found.',
      });
    }

    let rawItems: Array<{ listingId: Types.ObjectId; quantity: number; addedAt?: Date }> = [];
    if (dto.buyNowItem) {
      rawItems = [{ listingId: new Types.ObjectId(dto.buyNowItem.listingId), quantity: dto.buyNowItem.quantity }];
    } else {
      const cart = await db.cartModel.findOne({ buyerId: buyerObjId }).lean();
      if (!cart || cart.items.length === 0) {
        throw new BadRequestException({ code: ERROR_CODES.CART_EMPTY, message: 'Your cart is empty.' });
      }
      rawItems = dto.selectedListingIds?.length
        ? cart.items.filter((i) => dto.selectedListingIds?.includes(i.listingId.toString()))
        : cart.items;
      if (rawItems.length === 0) {
        throw new BadRequestException({
          code: ERROR_CODES.CART_EMPTY,
          message: 'Select at least one cart item to proceed.',
        });
      }
    }

    const enrichedItems = await this.enrichListings(rawItems);
    const hasUnavailableItems = enrichedItems.some((i) => !i.isEligible);

    let appliedCoupon: {
      couponId?: string;
      code: string;
      discountType: 'PERCENTAGE' | 'FIXED';
      discountValue: number;
      discountAmountPaise: number;
      eligibleSubtotalPaise: number;
      eligibleListingIds?: string[];
      fundingSource: 'MARKETPLACE' | 'SELLER';
      valid: boolean;
    } | null = null;

    if (dto.couponCode?.trim()) {
      const evaluated = await this.evaluateCoupon(buyerId, dto.couponCode, enrichedItems);
      if (!evaluated.valid) {
        throw new BadRequestException({
          code: ERROR_CODES.COUPON_INVALID,
          message: evaluated.message ?? 'Coupon cannot be applied.',
        });
      }
      appliedCoupon = {
        couponId: evaluated.couponId,
        code: evaluated.code!,
        discountType: evaluated.discountType!,
        discountValue: evaluated.discountValue!,
        discountAmountPaise: evaluated.discountAmountPaise,
        eligibleSubtotalPaise: evaluated.eligibleSubtotalPaise!,
        eligibleListingIds: evaluated.eligibleListingIds,
        fundingSource: evaluated.fundingSource!,
        valid: true,
      };
    }

    const couponListingIds = appliedCoupon?.eligibleListingIds ?? [];
    const couponDiscountPaise = appliedCoupon?.discountAmountPaise ?? 0;
    const eligibleCouponSet = new Set(couponListingIds);
    const discountMap = allocateDiscountPaise(
      enrichedItems.map((i) => ({
        key: i.listingId,
        lineSubtotalPaise: i.lineSubtotalPaise,
        eligible: i.isEligible && eligibleCouponSet.has(i.listingId),
      })),
      couponDiscountPaise,
    );

    const sellerGroupMap = new Map<string, EnrichedCartItem[]>();
    for (const item of enrichedItems) {
      const existing = sellerGroupMap.get(item.sellerId) ?? [];
      existing.push(item);
      sellerGroupMap.set(item.sellerId, existing);
    }

    const sellerGroups = [];
    let hasUnserviceableItems = false;
    let subtotalPaise = 0;
    let discountPaise = 0;
    let shippingPaise = 0;
    const taxPaise = 0;

    for (const [sellerId, groupItems] of sellerGroupMap.entries()) {
      const groupSubtotal = groupItems.reduce((s, i) => s + i.lineSubtotalPaise, 0);
      const groupDiscount = groupItems.reduce((s, i) => s + (discountMap.get(i.listingId) ?? 0), 0);
      const serviceability = sellerId
        ? await this.resolveSellerServiceability(sellerId, address.pinCode, address.state, groupSubtotal)
        : { serviceable: false, message: 'Seller unavailable', shippingPaise: 0, estimatedMinDays: null, estimatedMaxDays: null };

      if (!serviceability.serviceable) {
        hasUnserviceableItems = true;
      }

      const groupTotal = groupSubtotal - groupDiscount + serviceability.shippingPaise;
      subtotalPaise += groupSubtotal;
      discountPaise += groupDiscount;
      shippingPaise += serviceability.shippingPaise;

      sellerGroups.push({
        sellerId,
        sellerName: groupItems[0]?.sellerName ?? 'Seller',
        serviceable: serviceability.serviceable,
        serviceabilityMessage: serviceability.message,
        estimatedMinDays: serviceability.estimatedMinDays,
        estimatedMaxDays: serviceability.estimatedMaxDays,
        items: groupItems.map((i) => ({
          ...i,
          allocatedDiscountPaise: discountMap.get(i.listingId) ?? 0,
        })),
        subtotalPaise: groupSubtotal,
        allocatedDiscountPaise: groupDiscount,
        shippingPaise: serviceability.shippingPaise,
        taxPaise: 0,
        totalPaise: groupTotal,
      });
    }

    const grandTotalPaise = Math.max(0, subtotalPaise - discountPaise + shippingPaise + taxPaise);
    const expiresAt = new Date(Date.now() + this.quoteExpiryMs);
    const quoteIdemKey = `quote-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

    const addressSnapshot = {
      id: address._id.toString(),
      recipientName: address.recipientName,
      phone: address.phone,
      addressLine1: address.addressLine1,
      addressLine2: address.addressLine2,
      landmark: address.landmark,
      city: address.city,
      district: address.district,
      state: address.state,
      pinCode: address.pinCode,
      country: address.country,
      addressType: address.addressType,
      isDefault: address.isDefault,
    };

    const sessionDoc = await db.checkoutSessionModel.create({
      buyerId: buyerObjId,
      idempotencyKey: quoteIdemKey,
      cartSnapshot: {
        source: dto.buyNowItem ? 'BUY_NOW' : 'CART',
        items: enrichedItems.map((i) => ({
          listingId: i.listingId,
          productId: i.productId,
          variantId: i.variantId,
          sellerId: i.sellerId,
          quantity: i.quantity,
          unitSellingPricePaise: i.unitSellingPricePaise,
        })),
      },
      pricingSnapshot: {
        currency: this.currency,
        subtotalPaise,
        discountPaise,
        shippingPaise,
        taxPaise,
        grandTotalPaise,
        appliedCoupon,
        sellerGroups,
      },
      addressSnapshot,
      status: 'OPEN',
      expiresAt,
    });

    await db.auditModel.create({
      actorUserId: buyerObjId,
      actorRole: 'BUYER',
      action: 'CHECKOUT_QUOTE_CREATED',
      resourceType: 'checkout_sessions',
      resourceId: sessionDoc._id.toString(),
      requestId,
      outcome: 'SUCCESS',
    });

    return {
      sessionId: sessionDoc._id.toString(),
      status: sessionDoc.status,
      expiresAt: expiresAt.toISOString(),
      currency: this.currency,
      address: addressSnapshot,
      sellerGroups,
      appliedCoupon,
      subtotalPaise,
      discountPaise,
      shippingPaise,
      taxPaise,
      grandTotalPaise,
      hasUnserviceableItems,
      hasUnavailableItems,
      taxPolicyNote: 'Development pricing mode: tax rules are not yet configured for commercial invoicing.',
    };
  }

  async getCheckoutSession(buyerId: string, sessionId: string) {
    const db = this.requireDb();
    const doc = await db.checkoutSessionModel
      .findOne({ _id: new Types.ObjectId(sessionId), buyerId: new Types.ObjectId(buyerId) })
      .lean();
    if (!doc) {
      throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Checkout session not found.' });
    }
    return {
      id: doc._id.toString(),
      buyerId: doc.buyerId.toString(),
      status: doc.status,
      expiresAt: doc.expiresAt.toISOString(),
      orderId: doc.orderId?.toString(),
      pricingSnapshot: doc.pricingSnapshot,
      addressSnapshot: doc.addressSnapshot,
      cartSnapshot: doc.cartSnapshot,
    };
  }

  async cancelCheckoutSession(buyerId: string, sessionId: string) {
    const db = this.requireDb();
    const doc = await db.checkoutSessionModel.findOneAndUpdate(
      { _id: new Types.ObjectId(sessionId), buyerId: new Types.ObjectId(buyerId), status: 'OPEN' },
      { $set: { status: 'CANCELLED' } },
      { new: true },
    );
    if (!doc) {
      throw new ConflictException({
        code: ERROR_CODES.INVALID_STATE_TRANSITION,
        message: 'Checkout session cannot be cancelled.',
      });
    }
    return { id: doc._id.toString(), status: doc.status };
  }

  async placeOrder(buyerId: string, sessionId: string, idempotencyKey: string, requestId?: string) {
    const db = this.requireDb();
    const trimmedKey = idempotencyKey?.trim();
    if (!trimmedKey || trimmedKey.length < 8) {
      throw new BadRequestException({
        code: ERROR_CODES.INVALID_REQUEST,
        message: 'Idempotency-Key header (min 8 chars) is required to place an order.',
      });
    }

    const buyerObjId = new Types.ObjectId(buyerId);
    const sessionObjId = new Types.ObjectId(sessionId);
    const scopedIdemKey = `${buyerId}:${trimmedKey}`;

    const resolveExistingIdempotency = async () => {
      const existingPayment = await db.paymentModel.findOne({ idempotencyKey: scopedIdemKey }).lean();
      if (!existingPayment) return null;
      const requestedSession = await db.checkoutSessionModel
        .findOne({ _id: sessionObjId, buyerId: buyerObjId })
        .select('orderId')
        .lean();
      if (!requestedSession?.orderId || requestedSession.orderId.toString() !== existingPayment.parentOrderId.toString()) {
        throw new ConflictException({
          code: ERROR_CODES.CONFLICT,
          message: 'Idempotency key has already been used for a different checkout session.',
        });
      }
      return this.getBuyerOrderById(buyerId, existingPayment.parentOrderId.toString());
    };

    const existingOrder = await resolveExistingIdempotency();
    if (existingOrder) {
      return existingOrder;
    }

    let createdOrderId: string;
    try {
      createdOrderId = await this.transactionService.runInTransaction(async (txSession) => {
      const checkoutDoc = await db.checkoutSessionModel
        .findOne({ _id: sessionObjId, buyerId: buyerObjId })
        .session(txSession);

      if (!checkoutDoc) {
        throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Checkout session not found.' });
      }
      if (checkoutDoc.status === 'ORDER_CREATED' && checkoutDoc.orderId) {
        return checkoutDoc.orderId.toString();
      }
      if (checkoutDoc.status !== 'OPEN') {
        throw new ConflictException({
          code: ERROR_CODES.INVALID_STATE_TRANSITION,
          message: `Checkout session is ${checkoutDoc.status}.`,
        });
      }
      if (checkoutDoc.expiresAt.getTime() <= Date.now()) {
        checkoutDoc.status = 'EXPIRED';
        await checkoutDoc.save({ session: txSession });
        throw new ConflictException({
          code: ERROR_CODES.CHECKOUT_SESSION_EXPIRED,
          message: 'Checkout quote has expired. Please request a fresh quote.',
        });
      }

      const cartSnap = checkoutDoc.cartSnapshot as {
        source?: string;
        items: Array<{ listingId: string; quantity: number; unitSellingPricePaise: number }>;
      };
      const pricingSnap = checkoutDoc.pricingSnapshot as {
        appliedCoupon?: { couponId?: string; code: string; discountAmountPaise: number } | null;
        sellerGroups?: Array<{ sellerId: string; shippingPaise: number }>;
      };
      const addressSnap = checkoutDoc.addressSnapshot as {
        pinCode: string;
        state: string;
        recipientName: string;
        phone: string;
      };

      // Re-enrich authoritatively inside the transaction
      const rawItems = cartSnap.items.map((i) => ({
        listingId: new Types.ObjectId(i.listingId),
        quantity: i.quantity,
      }));
      const freshItems = await this.enrichListings(rawItems, txSession);

      for (const item of freshItems) {
        if (!item.isEligible) {
          throw new ConflictException({
            code: ERROR_CODES.ITEM_UNAVAILABLE,
            message: `${item.productTitle}: ${item.unavailableReason ?? 'Unavailable'}`,
          });
        }
        const quoted = cartSnap.items.find((q) => q.listingId === item.listingId);
        if (quoted && quoted.unitSellingPricePaise !== item.unitSellingPricePaise) {
          throw new ConflictException({
            code: ERROR_CODES.PRICE_CHANGED,
            message: `Price changed for ${item.productTitle}. Please review an updated quote.`,
          });
        }
      }

      // Revalidate coupon inside transaction if present
      let couponEval: Awaited<ReturnType<CommerceService['evaluateCoupon']>> | null = null;
      if (pricingSnap.appliedCoupon?.code) {
        couponEval = await this.evaluateCoupon(buyerId, pricingSnap.appliedCoupon.code, freshItems, txSession);
        if (!couponEval.valid) {
          throw new ConflictException({
            code: ERROR_CODES.COUPON_LIMIT_REACHED,
            message: couponEval.message ?? 'Coupon is no longer eligible.',
          });
        }
      }

      const eligibleCouponSet = new Set((couponEval as { eligibleListingIds?: string[] } | null)?.eligibleListingIds ?? []);
      const discountMap = allocateDiscountPaise(
        freshItems.map((i) => ({
          key: i.listingId,
          lineSubtotalPaise: i.lineSubtotalPaise,
          eligible: couponEval ? eligibleCouponSet.has(i.listingId) : false,
        })),
        couponEval?.discountAmountPaise ?? 0,
      );

      // Group by seller and validate serviceability
      const sellerMap = new Map<string, EnrichedCartItem[]>();
      for (const item of freshItems) {
        const list = sellerMap.get(item.sellerId) ?? [];
        list.push(item);
        sellerMap.set(item.sellerId, list);
      }

      let orderSubtotalPaise = 0;
      let orderDiscountPaise = 0;
      let orderShippingPaise = 0;
      const sellerOrderDrafts: Array<{
        sellerId: string;
        items: EnrichedCartItem[];
        subtotalPaise: number;
        allocatedDiscountPaise: number;
        shippingPaise: number;
      }> = [];

      for (const [sellerId, groupItems] of sellerMap.entries()) {
        const sub = groupItems.reduce((s, i) => s + i.lineSubtotalPaise, 0);
        const disc = groupItems.reduce((s, i) => s + (discountMap.get(i.listingId) ?? 0), 0);
        const svc = await this.resolveSellerServiceability(
          sellerId,
          addressSnap.pinCode,
          addressSnap.state,
          sub,
          txSession,
        );
        if (!svc.serviceable) {
          throw new ConflictException({
            code: ERROR_CODES.ADDRESS_UNSERVICEABLE,
            message: svc.message ?? 'Selected address is not serviceable by one or more sellers.',
          });
        }
        const quotedGroup = pricingSnap.sellerGroups?.find((g) => g.sellerId === sellerId);
        if (quotedGroup && quotedGroup.shippingPaise !== svc.shippingPaise) {
          throw new ConflictException({
            code: ERROR_CODES.PRICE_CHANGED,
            message: 'Delivery fee has changed since your quote was created. Please review an updated quote.',
          });
        }
        orderSubtotalPaise += sub;
        orderDiscountPaise += disc;
        orderShippingPaise += svc.shippingPaise;
        sellerOrderDrafts.push({
          sellerId,
          items: groupItems,
          subtotalPaise: sub,
          allocatedDiscountPaise: disc,
          shippingPaise: svc.shippingPaise,
        });
      }

      const grandTotalPaise = Math.max(0, orderSubtotalPaise - orderDiscountPaise + orderShippingPaise);
      const orderNumber = generateOrderNumber();
      const buyer = await db.userModel.findById(buyerObjId).session(txSession).lean();

      const itemSnapshots = freshItems.map((i) => {
        const allocatedDiscountPaise = discountMap.get(i.listingId) ?? 0;
        return {
          listingId: i.listingId,
          productId: i.productId,
          variantId: i.variantId,
          sellerId: i.sellerId,
          sellerName: i.sellerName,
          productTitle: i.productTitle,
          productSlug: i.productSlug,
          imageUrl: i.imageUrl,
          variantLabel: i.variantLabel,
          sellerSku: i.sellerSku,
          quantity: i.quantity,
          unitSellingPricePaise: i.unitSellingPricePaise,
          unitMrpPaise: i.unitMrpPaise,
          lineSubtotalPaise: i.lineSubtotalPaise,
          allocatedDiscountPaise,
          taxPaise: 0,
          lineTotalPaise: i.lineSubtotalPaise - allocatedDiscountPaise,
          returnWindowDays: i.returnWindowDays,
        };
      });

      const [parentOrder] = await db.orderModel.create(
        [
          {
            orderNumber,
            buyerId: buyerObjId,
            contactSnapshot: {
              fullName: buyer?.fullName ?? addressSnap.recipientName,
              email: buyer?.email ?? '',
              phone: buyer?.phone ?? addressSnap.phone,
            },
            billingAddressSnapshot: addressSnap,
            deliveryAddressSnapshot: addressSnap,
            itemSnapshots,
            currency: this.currency,
            subtotalPaise: orderSubtotalPaise,
            discountPaise: orderDiscountPaise,
            shippingPaise: orderShippingPaise,
            taxPaise: 0,
            grandTotalPaise,
            paymentStatus: 'PENDING',
            orderStatus: 'PENDING_PAYMENT',
          },
        ],
        { session: txSession },
      );

      // Atomic conditional stock reservation for every item
      const resExpiry = new Date(Date.now() + this.reservationExpiryMs);
      for (const item of freshItems) {
        const updatedInv = await db.inventoryModel.findOneAndUpdate(
          {
            listingId: new Types.ObjectId(item.listingId),
            availableQuantity: { $gte: item.quantity },
          },
          {
            $inc: {
              availableQuantity: -item.quantity,
              reservedQuantity: item.quantity,
              version: 1,
            },
          },
          { new: true, session: txSession },
        );

        if (!updatedInv) {
          throw new ConflictException({
            code: ERROR_CODES.INSUFFICIENT_STOCK,
            message: `Insufficient stock for ${item.productTitle}. Please update your cart.`,
          });
        }

        const [reservation] = await db.reservationModel.create(
          [
            {
              reservationKey: `${parentOrder._id.toString()}:${item.listingId}`,
              buyerId: buyerObjId,
              checkoutSessionId: checkoutDoc._id,
              orderId: parentOrder._id,
              sellerId: new Types.ObjectId(item.sellerId),
              listingId: new Types.ObjectId(item.listingId),
              reservedQuantity: item.quantity,
              status: 'ACTIVE',
              expiresAt: resExpiry,
            },
          ],
          { session: txSession },
        );

        await db.movementModel.create(
          [
            {
              inventoryId: updatedInv._id,
              sellerId: updatedInv.sellerId,
              listingId: updatedInv.listingId,
              movementType: 'RESERVATION',
              quantity: -item.quantity,
              previousQuantity: updatedInv.availableQuantity + item.quantity,
              newQuantity: updatedInv.availableQuantity,
              orderId: parentOrder._id,
              reservationId: reservation._id,
              reason: `Reserved for order ${orderNumber}`,
              performedBy: buyerObjId,
            },
          ],
          { session: txSession },
        );
      }

      // Create separate SellerOrders
      for (let idx = 0; idx < sellerOrderDrafts.length; idx++) {
        const draft = sellerOrderDrafts[idx];
        const sellerOrderNumber = generateSellerOrderNumber(orderNumber, idx);
        const childSnapshots = itemSnapshots.filter((i) => i.sellerId === draft.sellerId);
        const sellerPayablePaise = draft.subtotalPaise - draft.allocatedDiscountPaise + draft.shippingPaise;

        const [sellerOrder] = await db.sellerOrderModel.create(
          [
            {
              parentOrderId: parentOrder._id,
              sellerOrderNumber,
              sellerId: new Types.ObjectId(draft.sellerId),
              buyerId: buyerObjId,
              itemSnapshots: childSnapshots,
              subtotalPaise: draft.subtotalPaise,
              allocatedDiscountPaise: draft.allocatedDiscountPaise,
              shippingPaise: draft.shippingPaise,
              taxPaise: 0,
              commissionPaise: 0,
              commissionBasisPoints: 0,
              sellerPayablePaise,
              currency: this.currency,
              orderStatus: 'PENDING_PAYMENT',
            },
          ],
          { session: txSession },
        );

        await db.orderHistoryModel.create(
          [
            {
              entityType: 'SELLER_ORDER',
              entityId: sellerOrder._id,
              newStatus: 'PENDING_PAYMENT',
              changedBy: buyerObjId,
              reason: 'Seller order created awaiting payment',
            },
          ],
          { session: txSession },
        );
      }

      // Reserve coupon redemption inside transaction if applied
      if (couponEval && (couponEval as { couponId?: string }).couponId) {
        await db.couponRedemptionModel.create(
          [
            {
              couponId: new Types.ObjectId((couponEval as { couponId: string }).couponId),
              buyerId: buyerObjId,
              orderId: parentOrder._id,
              discountAmountPaise: orderDiscountPaise,
              status: 'RESERVED',
            },
          ],
          { session: txSession },
        );
      }

      // Create initial pending simulated payment record
      await db.paymentModel.create(
        [
          {
            parentOrderId: parentOrder._id,
            buyerId: buyerObjId,
            provider: 'simulated',
            providerPaymentId: `PENDING-${parentOrder._id.toString()}`,
            amountPaise: grandTotalPaise,
            currency: this.currency,
            methodCategory: 'SIMULATED',
            status: 'PENDING',
            idempotencyKey: `${buyerId}:${trimmedKey}`,
            verified: false,
          },
        ],
        { session: txSession },
      );

      // Record parent order history
      await db.orderHistoryModel.create(
        [
          {
            entityType: 'ORDER',
            entityId: parentOrder._id,
            newStatus: 'PENDING_PAYMENT',
            changedBy: buyerObjId,
            reason: 'Order placed awaiting development test payment',
          },
        ],
        { session: txSession },
      );

      // Mark checkout session ORDER_CREATED
      checkoutDoc.status = 'ORDER_CREATED';
      checkoutDoc.orderId = parentOrder._id;
      await checkoutDoc.save({ session: txSession });

      // Remove purchased items from cart (preserve unselected items & Buy Now leaves cart intact)
      if (cartSnap.source !== 'BUY_NOW') {
        const purchasedListingIds = freshItems.map((i) => new Types.ObjectId(i.listingId));
        await db.cartModel.updateOne(
          { buyerId: buyerObjId },
          { $pull: { items: { listingId: { $in: purchasedListingIds } } } },
          { session: txSession },
        );
      }

      // Record buyer notification + outbox event
      await db.notificationModel.create(
        [
          {
            recipientUserId: buyerObjId,
            notificationType: 'ORDER_CREATED',
            title: `Order ${orderNumber} placed`,
            message: 'Complete the development test payment to confirm your order.',
            resourceType: 'orders',
            resourceId: parentOrder._id,
          },
        ],
        { session: txSession },
      );

      await db.outboxModel.create(
        [
          {
            eventType: 'ORDER_CREATED',
            aggregateType: 'ORDER',
            aggregateId: parentOrder._id,
            payload: { orderNumber, buyerId, grandTotalPaise, sellerCount: sellerOrderDrafts.length },
          },
        ],
        { session: txSession },
      );

      await db.auditModel.create(
        [
          {
            actorUserId: buyerObjId,
            actorRole: 'BUYER',
            action: 'ORDER_CREATED',
            resourceType: 'orders',
            resourceId: parentOrder._id.toString(),
            requestId,
            outcome: 'SUCCESS',
            metadata: { orderNumber, grandTotalPaise, isSimulated: true },
          },
        ],
        { session: txSession },
      );

      return parentOrder._id.toString();
      });
    } catch (error) {
      if (error && typeof error === 'object' && (error as { code?: number }).code === 11000) {
        const winningOrder = await resolveExistingIdempotency();
        if (winningOrder) {
          return winningOrder;
        }
      }
      throw error;
    }

    return this.getBuyerOrderById(buyerId, createdOrderId);
  }

  async simulatePayment(
    buyerId: string,
    orderId: string,
    outcome: 'SIMULATED_SUCCESS' | 'SIMULATED_FAILURE' | 'SIMULATED_PENDING' | 'SIMULATED_TIMEOUT',
    requestId?: string,
  ) {
    this.assertSimulatorEnabled();
    const db = this.requireDb();
    const buyerObjId = new Types.ObjectId(buyerId);
    const orderObjId = new Types.ObjectId(orderId);

    const attemptRef = `SIM-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

    await this.transactionService.runInTransaction(async (txSession) => {
      const order = await db.orderModel
        .findOne({ _id: orderObjId, buyerId: buyerObjId })
        .session(txSession);
      if (!order) {
        throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Order not found.' });
      }

      const payment = await db.paymentModel
        .findOne({ parentOrderId: orderObjId, provider: 'simulated' })
        .session(txSession);
      if (!payment) {
        throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Simulated payment record not found.' });
      }

      if (payment.status === 'CAPTURED' && order.paymentStatus === 'CAPTURED') {
        return; // Idempotent repeat confirmation
      }
      if (order.orderStatus === 'CANCELLED') {
        throw new ConflictException({
          code: ERROR_CODES.RESERVATION_EXPIRED,
          message: 'Order has been cancelled or expired. Cannot confirm payment.',
        });
      }

      if (outcome === 'SIMULATED_FAILURE' || outcome === 'SIMULATED_TIMEOUT') {
        payment.status = outcome === 'SIMULATED_FAILURE' ? 'FAILED' : 'PENDING';
        await payment.save({ session: txSession });
        await db.paymentAttemptModel.create(
          [
            {
              paymentId: payment._id,
              orderId: order._id,
              attemptRef,
              status: 'FAILED',
              failureCode: outcome,
              failureDescription: `Development simulator returned ${outcome}.`,
            },
          ],
          { session: txSession },
        );
        await db.orderHistoryModel.create(
          [
            {
              entityType: 'ORDER',
              entityId: order._id,
              previousStatus: order.orderStatus,
              newStatus: order.orderStatus,
              changedBy: buyerObjId,
              reason: `Development payment attempt ${outcome}`,
            },
          ],
          { session: txSession },
        );
        await db.auditModel.create(
          [
            {
              actorUserId: buyerObjId,
              actorRole: 'BUYER',
              action: 'SIMULATED_PAYMENT_FAILED',
              resourceType: 'orders',
              resourceId: order._id.toString(),
              requestId,
              outcome: 'FAILURE',
              metadata: { outcome },
            },
          ],
          { session: txSession },
        );
        return;
      }

      if (outcome === 'SIMULATED_PENDING') {
        payment.status = 'PENDING';
        await payment.save({ session: txSession });
        await db.paymentAttemptModel.create(
          [{ paymentId: payment._id, orderId: order._id, attemptRef, status: 'INITIATED' }],
          { session: txSession },
        );
        return;
      }

      // SIMULATED_SUCCESS: verify all reservations are still ACTIVE and unexpired
      const reservations = await db.reservationModel
        .find({ orderId: order._id })
        .session(txSession);

      if (reservations.length === 0) {
        throw new ConflictException({
          code: ERROR_CODES.RESERVATION_EXPIRED,
          message: 'No inventory reservations found for this order.',
        });
      }

      const now = Date.now();
      for (const res of reservations) {
        if (res.status !== 'ACTIVE' || res.expiresAt.getTime() <= now) {
          throw new ConflictException({
            code: ERROR_CODES.RESERVATION_EXPIRED,
            message: 'Inventory reservation has expired. Reconciliation required before confirming.',
          });
        }
      }

      // Commit reservations (decrement reservedQuantity ONLY; availableQuantity was already reduced)
      for (const res of reservations) {
        const updatedInv = await db.inventoryModel.findOneAndUpdate(
          {
            listingId: res.listingId,
            reservedQuantity: { $gte: res.reservedQuantity },
          },
          { $inc: { reservedQuantity: -res.reservedQuantity, version: 1 } },
          { new: true, session: txSession },
        );
        if (!updatedInv) {
          throw new ConflictException({
            code: ERROR_CODES.CONFLICT,
            message: 'Inventory state inconsistency detected during confirmation.',
          });
        }
        res.status = 'CONFIRMED';
        res.confirmedAt = new Date();
        await res.save({ session: txSession });

        await db.movementModel.create(
          [
            {
              inventoryId: updatedInv._id,
              sellerId: updatedInv.sellerId,
              listingId: updatedInv.listingId,
              movementType: 'ORDER_CONFIRM',
              quantity: 0,
              previousQuantity: updatedInv.availableQuantity,
              newQuantity: updatedInv.availableQuantity,
              orderId: order._id,
              reservationId: res._id,
              reason: `Confirmed simulated payment for order ${order.orderNumber}`,
              performedBy: buyerObjId,
            },
          ],
          { session: txSession },
        );
      }

      // Finalise payment, parent order, seller orders, and coupon redemption
      payment.status = 'CAPTURED';
      payment.verified = true;
      payment.providerPaymentId = attemptRef;
      payment.paidAt = new Date();
      await payment.save({ session: txSession });

      await db.paymentAttemptModel.create(
        [{ paymentId: payment._id, orderId: order._id, attemptRef, providerRef: attemptRef, status: 'SUCCEEDED' }],
        { session: txSession },
      );

      order.paymentStatus = 'CAPTURED';
      order.orderStatus = 'CONFIRMED';
      await order.save({ session: txSession });

      const sellerOrders = await db.sellerOrderModel
        .find({ parentOrderId: order._id })
        .session(txSession);
      for (const so of sellerOrders) {
        so.orderStatus = 'CONFIRMED';
        await so.save({ session: txSession });
        await db.orderHistoryModel.create(
          [
            {
              entityType: 'SELLER_ORDER',
              entityId: so._id,
              previousStatus: 'PENDING_PAYMENT',
              newStatus: 'CONFIRMED',
              changedBy: buyerObjId,
              reason: 'Payment confirmed (Development Test Payment)',
            },
          ],
          { session: txSession },
        );

        const seller = await db.sellerModel.findById(so.sellerId).select('ownerUserId').session(txSession).lean();
        if (seller?.ownerUserId) {
          await db.notificationModel.create(
            [
              {
                recipientUserId: seller.ownerUserId,
                sellerId: so.sellerId,
                notificationType: 'SELLER_ORDER_CONFIRMED',
                title: `New test order ${so.sellerOrderNumber}`,
                message: 'A simulated test order has been confirmed and is ready for acceptance.',
                resourceType: 'seller_orders',
                resourceId: so._id,
              },
            ],
            { session: txSession },
          );
        }
      }

      await db.couponRedemptionModel.updateMany(
        { orderId: order._id, status: 'RESERVED' },
        { $set: { status: 'APPLIED' } },
        { session: txSession },
      );

      await db.orderHistoryModel.create(
        [
          {
            entityType: 'ORDER',
            entityId: order._id,
            previousStatus: 'PENDING_PAYMENT',
            newStatus: 'CONFIRMED',
            changedBy: buyerObjId,
            reason: 'Payment confirmed — Development Test Payment (no real money charged)',
          },
        ],
        { session: txSession },
      );

      await db.notificationModel.create(
        [
          {
            recipientUserId: buyerObjId,
            notificationType: 'PAYMENT_CONFIRMED',
            title: `Order ${order.orderNumber} confirmed (Test)`,
            message: 'Your development test payment succeeded. Sellers have been notified.',
            resourceType: 'orders',
            resourceId: order._id,
          },
        ],
        { session: txSession },
      );

      await db.auditModel.create(
        [
          {
            actorUserId: buyerObjId,
            actorRole: 'BUYER',
            action: 'SIMULATED_PAYMENT_CONFIRMED',
            resourceType: 'orders',
            resourceId: order._id.toString(),
            requestId,
            outcome: 'SUCCESS',
            metadata: { attemptRef, amountPaise: order.grandTotalPaise, isSimulated: true },
          },
        ],
        { session: txSession },
      );
    });

    const updatedOrder = await this.getBuyerOrderById(buyerId, orderId);
    return {
      order: updatedOrder,
      paymentStatus: updatedOrder.paymentStatus,
      attemptStatus: outcome,
      isSimulated: true as const,
    };
  }

  private async releaseSellerReservations(
    orderId: Types.ObjectId,
    sellerId: Types.ObjectId | null,
    targetStatus: 'RELEASED' | 'EXPIRED' | 'CANCELLED',
    reason: string,
    actorId: Types.ObjectId | undefined,
    txSession: ClientSession,
  ): Promise<number> {
    const db = this.requireDb();
    const filter: Record<string, unknown> = { orderId, status: 'ACTIVE' };
    if (sellerId) {
      filter.sellerId = sellerId;
    }

    const activeReservations = await db.reservationModel.find(filter).session(txSession);
    let releasedCount = 0;

    for (const res of activeReservations) {
      const transitioned = await db.reservationModel.findOneAndUpdate(
        { _id: res._id, status: 'ACTIVE' },
        { $set: { status: targetStatus, releasedAt: new Date() } },
        { new: true, session: txSession },
      );
      if (!transitioned) continue;

      const updatedInv = await db.inventoryModel.findOneAndUpdate(
        { listingId: res.listingId, reservedQuantity: { $gte: res.reservedQuantity } },
        {
          $inc: {
            availableQuantity: res.reservedQuantity,
            reservedQuantity: -res.reservedQuantity,
            version: 1,
          },
        },
        { new: true, session: txSession },
      );
      if (updatedInv) {
        await db.movementModel.create(
          [
            {
              inventoryId: updatedInv._id,
              sellerId: updatedInv.sellerId,
              listingId: updatedInv.listingId,
              movementType: 'RESERVATION_RELEASE',
              quantity: res.reservedQuantity,
              previousQuantity: updatedInv.availableQuantity - res.reservedQuantity,
              newQuantity: updatedInv.availableQuantity,
              orderId,
              reservationId: res._id,
              reason,
              performedBy: actorId,
            },
          ],
          { session: txSession },
        );
      }
      releasedCount += 1;
    }
    return releasedCount;
  }

  private async restockConfirmedSellerItems(
    sellerOrder: SellerOrderDocument,
    reason: string,
    actorId: Types.ObjectId | undefined,
    txSession: ClientSession,
  ): Promise<void> {
    const db = this.requireDb();
    for (const snap of sellerOrder.itemSnapshots as Array<{ listingId: string; quantity: number }>) {
      const updatedInv = await db.inventoryModel.findOneAndUpdate(
        { listingId: new Types.ObjectId(snap.listingId) },
        { $inc: { availableQuantity: snap.quantity, version: 1 } },
        { new: true, session: txSession },
      );
      if (updatedInv) {
        await db.movementModel.create(
          [
            {
              inventoryId: updatedInv._id,
              sellerId: updatedInv.sellerId,
              listingId: updatedInv.listingId,
              movementType: 'RESERVATION_RELEASE',
              quantity: snap.quantity,
              previousQuantity: updatedInv.availableQuantity - snap.quantity,
              newQuantity: updatedInv.availableQuantity,
              orderId: sellerOrder.parentOrderId,
              reason,
              performedBy: actorId,
            },
          ],
          { session: txSession },
        );
      }
    }
  }

  async cancelBuyerOrder(buyerId: string, orderId: string, reason: string, requestId?: string) {
    const db = this.requireDb();
    const buyerObjId = new Types.ObjectId(buyerId);
    const orderObjId = new Types.ObjectId(orderId);

    await this.transactionService.runInTransaction(async (txSession) => {
      const order = await db.orderModel
        .findOne({ _id: orderObjId, buyerId: buyerObjId })
        .session(txSession);
      if (!order) {
        throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Order not found.' });
      }
      if (order.orderStatus === 'CANCELLED') {
        return; // Idempotent
      }

      const sellerOrders = await db.sellerOrderModel.find({ parentOrderId: order._id }).session(txSession);
      const blocked = sellerOrders.some((so) => ['PACKING', 'READY_TO_SHIP', 'SHIPPED', 'DELIVERED'].includes(so.orderStatus));
      if (blocked) {
        throw new ConflictException({
          code: ERROR_CODES.INVALID_STATE_TRANSITION,
          message: 'One or more seller orders have already entered packing or shipping.',
        });
      }

      const wasPaid = order.paymentStatus === 'CAPTURED';
      if (!wasPaid) {
        await this.releaseSellerReservations(order._id, null, 'CANCELLED', `Order cancelled: ${reason}`, buyerObjId, txSession);
        await db.paymentModel.updateMany({ parentOrderId: order._id, status: 'PENDING' }, { $set: { status: 'CANCELLED' } }, { session: txSession });
        await db.couponRedemptionModel.updateMany({ orderId: order._id, status: 'RESERVED' }, { $set: { status: 'REVERSED' } }, { session: txSession });
      }

      for (const so of sellerOrders) {
        if (so.orderStatus === 'CANCELLED') continue;
        const prev = so.orderStatus;
        so.orderStatus = 'CANCELLED';
        so.cancellationReason = reason;
        so.cancelledAt = new Date();
        await so.save({ session: txSession });

        if (wasPaid) {
          await this.restockConfirmedSellerItems(so, `Cancelled confirmed order: ${reason}`, buyerObjId, txSession);
        }

        await db.orderHistoryModel.create(
          [{ entityType: 'SELLER_ORDER', entityId: so._id, previousStatus: prev, newStatus: 'CANCELLED', changedBy: buyerObjId, reason }],
          { session: txSession },
        );
      }

      const prevOrderStatus = order.orderStatus;
      order.orderStatus = 'CANCELLED';
      order.cancellationReason = reason;
      order.cancelledAt = new Date();
      await order.save({ session: txSession });

      await db.orderHistoryModel.create(
        [{ entityType: 'ORDER', entityId: order._id, previousStatus: prevOrderStatus, newStatus: 'CANCELLED', changedBy: buyerObjId, reason }],
        { session: txSession },
      );

      await db.auditModel.create(
        [{ actorUserId: buyerObjId, actorRole: 'BUYER', action: 'ORDER_CANCELLED', resourceType: 'orders', resourceId: order._id.toString(), requestId, outcome: 'SUCCESS', metadata: { reason } }],
        { session: txSession },
      );
    });

    return this.getBuyerOrderById(buyerId, orderId);
  }

  async cancelBuyerSellerOrder(buyerId: string, orderId: string, sellerOrderId: string, reason: string, requestId?: string) {
    const db = this.requireDb();
    const buyerObjId = new Types.ObjectId(buyerId);
    const orderObjId = new Types.ObjectId(orderId);
    const soObjId = new Types.ObjectId(sellerOrderId);

    await this.transactionService.runInTransaction(async (txSession) => {
      const order = await db.orderModel.findOne({ _id: orderObjId, buyerId: buyerObjId }).session(txSession);
      if (!order) throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Order not found.' });

      const so = await db.sellerOrderModel.findOne({ _id: soObjId, parentOrderId: order._id, buyerId: buyerObjId }).session(txSession);
      if (!so) throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Seller order not found.' });
      if (so.orderStatus === 'CANCELLED') return;

      if (!assertValidSellerOrderTransition(so.orderStatus, 'CANCELLED')) {
        throw new ConflictException({
          code: ERROR_CODES.INVALID_STATE_TRANSITION,
          message: `Cannot cancel seller order in state ${so.orderStatus}.`,
        });
      }

      const prevSoStatus = so.orderStatus;
      so.orderStatus = 'CANCELLED';
      so.cancellationReason = reason;
      so.cancelledAt = new Date();
      await so.save({ session: txSession });

      if (order.paymentStatus === 'CAPTURED') {
        await this.restockConfirmedSellerItems(so, `Seller order cancelled: ${reason}`, buyerObjId, txSession);
      } else {
        await this.releaseSellerReservations(order._id, so.sellerId, 'CANCELLED', `Seller order cancelled: ${reason}`, buyerObjId, txSession);
      }

      const siblingOrders = await db.sellerOrderModel.find({ parentOrderId: order._id }).session(txSession);
      const nextParentStatus = deriveParentOrderStatus(siblingOrders.map((s) => s.orderStatus));
      const prevParentStatus = order.orderStatus;
      order.orderStatus = nextParentStatus;
      if (nextParentStatus === 'CANCELLED') {
        order.cancellationReason = reason;
        order.cancelledAt = new Date();
        await db.couponRedemptionModel.updateMany({ orderId: order._id, status: 'RESERVED' }, { $set: { status: 'REVERSED' } }, { session: txSession });
      }
      await order.save({ session: txSession });

      await db.orderHistoryModel.create(
        [
          { entityType: 'SELLER_ORDER', entityId: so._id, previousStatus: prevSoStatus, newStatus: 'CANCELLED', changedBy: buyerObjId, reason },
          { entityType: 'ORDER', entityId: order._id, previousStatus: prevParentStatus, newStatus: nextParentStatus, changedBy: buyerObjId, reason: `Seller order ${so.sellerOrderNumber} cancelled` },
        ],
        { session: txSession, ordered: true },
      );

      await db.auditModel.create(
        [{ actorUserId: buyerObjId, actorRole: 'BUYER', action: 'SELLER_ORDER_CANCELLED', resourceType: 'seller_orders', resourceId: so._id.toString(), requestId, outcome: 'SUCCESS', metadata: { reason } }],
        { session: txSession },
      );
    });

    return this.getBuyerOrderById(buyerId, orderId);
  }

  private mapOrder(doc: Record<string, unknown>, sellerOrders: Array<Record<string, unknown>> = [], history: Array<Record<string, unknown>> = []) {
    return {
      id: (doc._id as Types.ObjectId).toString(),
      orderNumber: doc.orderNumber,
      buyerId: (doc.buyerId as Types.ObjectId).toString(),
      contactSnapshot: doc.contactSnapshot,
      deliveryAddressSnapshot: doc.deliveryAddressSnapshot,
      itemSnapshots: doc.itemSnapshots,
      currency: doc.currency,
      subtotalPaise: doc.subtotalPaise,
      discountPaise: doc.discountPaise,
      shippingPaise: doc.shippingPaise,
      taxPaise: doc.taxPaise,
      grandTotalPaise: doc.grandTotalPaise,
      paymentStatus: doc.paymentStatus,
      orderStatus: doc.orderStatus,
      isSimulatedOrder: true,
      cancellationReason: doc.cancellationReason,
      cancelledAt: doc.cancelledAt ? (doc.cancelledAt as Date).toISOString() : undefined,
      createdAt: (doc.createdAt as Date).toISOString(),
      updatedAt: (doc.updatedAt as Date).toISOString(),
      sellerOrders: sellerOrders.map((so) => ({
        id: (so._id as Types.ObjectId).toString(),
        parentOrderId: (so.parentOrderId as Types.ObjectId).toString(),
        sellerOrderNumber: so.sellerOrderNumber,
        sellerId: (so.sellerId as Types.ObjectId).toString(),
        buyerId: (so.buyerId as Types.ObjectId).toString(),
        itemSnapshots: so.itemSnapshots,
        subtotalPaise: so.subtotalPaise,
        allocatedDiscountPaise: so.allocatedDiscountPaise,
        shippingPaise: so.shippingPaise,
        taxPaise: so.taxPaise,
        sellerPayablePaise: so.sellerPayablePaise,
        currency: so.currency,
        orderStatus: so.orderStatus,
        cancellationReason: so.cancellationReason,
        cancelledAt: so.cancelledAt ? (so.cancelledAt as Date).toISOString() : undefined,
        createdAt: (so.createdAt as Date).toISOString(),
        updatedAt: (so.updatedAt as Date).toISOString(),
      })),
      history: history.map((h) => ({
        id: (h._id as Types.ObjectId).toString(),
        entityType: h.entityType,
        entityId: (h.entityId as Types.ObjectId).toString(),
        previousStatus: h.previousStatus,
        newStatus: h.newStatus,
        changedBy: h.changedBy ? (h.changedBy as Types.ObjectId).toString() : undefined,
        reason: h.reason,
        createdAt: (h.createdAt as Date).toISOString(),
      })),
    };
  }

  async listBuyerOrders(buyerId: string, page = 1, limit = 20, status?: string) {
    const db = this.requireDb();
    const filter: Record<string, unknown> = { buyerId: new Types.ObjectId(buyerId) };
    if (status) filter.orderStatus = status;

    const skip = (page - 1) * limit;
    const [docs, total] = await Promise.all([
      db.orderModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      db.orderModel.countDocuments(filter),
    ]);

    const orderIds = docs.map((d) => d._id);
    const sellerOrders = orderIds.length
      ? await db.sellerOrderModel.find({ parentOrderId: { $in: orderIds } }).lean()
      : [];

    const items = docs.map((doc) =>
      this.mapOrder(
        doc as unknown as Record<string, unknown>,
        sellerOrders.filter((so) => so.parentOrderId.toString() === doc._id.toString()) as unknown as Array<Record<string, unknown>>,
      ),
    );

    return { items, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
  }

  async getBuyerOrderById(buyerId: string, orderId: string) {
    const db = this.requireDb();
    const doc = await db.orderModel
      .findOne({ _id: new Types.ObjectId(orderId), buyerId: new Types.ObjectId(buyerId) })
      .lean();
    if (!doc) {
      throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Order not found.' });
    }
    const [sellerOrders, history] = await Promise.all([
      db.sellerOrderModel.find({ parentOrderId: doc._id }).sort({ createdAt: 1 }).lean(),
      db.orderHistoryModel.find({ entityType: 'ORDER', entityId: doc._id }).sort({ createdAt: 1 }).lean(),
    ]);
    return this.mapOrder(
      doc as unknown as Record<string, unknown>,
      sellerOrders as unknown as Array<Record<string, unknown>>,
      history as unknown as Array<Record<string, unknown>>,
    );
  }

  // --- Seller Order Management ---

  async listSellerOrders(sellerId: string, page = 1, limit = 20, status?: string) {
    const db = this.requireDb();
    const filter: Record<string, unknown> = { sellerId: new Types.ObjectId(sellerId) };
    if (status) {
      filter.orderStatus = status;
    } else {
      // Do not surface unpaid pending orders as fulfilment-ready by default
      filter.orderStatus = { $ne: 'PENDING_PAYMENT' };
    }

    const skip = (page - 1) * limit;
    const [docs, total] = await Promise.all([
      db.sellerOrderModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      db.sellerOrderModel.countDocuments(filter),
    ]);

    return {
      items: docs.map((so) => ({
        id: so._id.toString(),
        parentOrderId: so.parentOrderId.toString(),
        sellerOrderNumber: so.sellerOrderNumber,
        sellerId: so.sellerId.toString(),
        buyerId: so.buyerId.toString(),
        itemSnapshots: so.itemSnapshots,
        subtotalPaise: so.subtotalPaise,
        allocatedDiscountPaise: so.allocatedDiscountPaise,
        shippingPaise: so.shippingPaise,
        taxPaise: so.taxPaise,
        sellerPayablePaise: so.sellerPayablePaise,
        currency: so.currency,
        orderStatus: so.orderStatus,
        cancellationReason: so.cancellationReason,
        cancelledAt: so.cancelledAt?.toISOString(),
        createdAt: (so as unknown as { createdAt: Date }).createdAt.toISOString(),
        updatedAt: (so as unknown as { updatedAt: Date }).updatedAt.toISOString(),
      })),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async getSellerOrderById(sellerId: string, sellerOrderId: string) {
    const db = this.requireDb();
    const so = await db.sellerOrderModel
      .findOne({ _id: new Types.ObjectId(sellerOrderId), sellerId: new Types.ObjectId(sellerId) })
      .lean();
    if (!so) {
      throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Seller order not found.' });
    }
    const [parent, history] = await Promise.all([
      db.orderModel.findById(so.parentOrderId).select('deliveryAddressSnapshot paymentStatus').lean(),
      db.orderHistoryModel.find({ entityType: 'SELLER_ORDER', entityId: so._id }).sort({ createdAt: 1 }).lean(),
    ]);

    return {
      id: so._id.toString(),
      parentOrderId: so.parentOrderId.toString(),
      sellerOrderNumber: so.sellerOrderNumber,
      sellerId: so.sellerId.toString(),
      buyerId: so.buyerId.toString(),
      itemSnapshots: so.itemSnapshots,
      subtotalPaise: so.subtotalPaise,
      allocatedDiscountPaise: so.allocatedDiscountPaise,
      shippingPaise: so.shippingPaise,
      taxPaise: so.taxPaise,
      sellerPayablePaise: so.sellerPayablePaise,
      currency: so.currency,
      orderStatus: so.orderStatus,
      paymentStatus: parent?.paymentStatus,
      deliveryAddressSnapshot: parent?.deliveryAddressSnapshot,
      cancellationReason: so.cancellationReason,
      cancelledAt: so.cancelledAt?.toISOString(),
      createdAt: (so as unknown as { createdAt: Date }).createdAt.toISOString(),
      updatedAt: (so as unknown as { updatedAt: Date }).updatedAt.toISOString(),
      history: history.map((h) => ({
        id: h._id.toString(),
        entityType: h.entityType,
        entityId: h.entityId.toString(),
        previousStatus: h.previousStatus,
        newStatus: h.newStatus,
        reason: h.reason,
        createdAt: (h as unknown as { createdAt: Date }).createdAt.toISOString(),
      })),
    };
  }

  async transitionSellerOrder(
    sellerId: string,
    actorUserId: string,
    sellerOrderId: string,
    nextStatus: 'ACCEPTED' | 'PACKING' | 'CANCELLED',
    reason: string,
    requestId?: string,
  ) {
    const db = this.requireDb();
    const actorObjId = new Types.ObjectId(actorUserId);

    await this.transactionService.runInTransaction(async (txSession) => {
      const so = await db.sellerOrderModel
        .findOne({ _id: new Types.ObjectId(sellerOrderId), sellerId: new Types.ObjectId(sellerId) })
        .session(txSession);
      if (!so) {
        throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Seller order not found.' });
      }
      if (so.orderStatus === nextStatus) return; // Idempotent

      const parent = await db.orderModel.findById(so.parentOrderId).session(txSession);
      if (!parent) {
        throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Parent order not found.' });
      }

      if (nextStatus !== 'CANCELLED' && parent.paymentStatus !== 'CAPTURED') {
        throw new ConflictException({
          code: ERROR_CODES.INVALID_STATE_TRANSITION,
          message: 'Cannot accept or pack an order before payment is confirmed.',
        });
      }

      if (!assertValidSellerOrderTransition(so.orderStatus, nextStatus)) {
        throw new ConflictException({
          code: ERROR_CODES.INVALID_STATE_TRANSITION,
          message: `Cannot transition seller order from ${so.orderStatus} to ${nextStatus}.`,
        });
      }

      const prevSoStatus = so.orderStatus;
      so.orderStatus = nextStatus;
      if (nextStatus === 'CANCELLED') {
        so.cancellationReason = reason;
        so.cancelledAt = new Date();
        if (parent.paymentStatus === 'CAPTURED') {
          await this.restockConfirmedSellerItems(so, `Seller rejected: ${reason}`, actorObjId, txSession);
        } else {
          await this.releaseSellerReservations(parent._id, so.sellerId, 'CANCELLED', `Seller rejected: ${reason}`, actorObjId, txSession);
        }
      }
      await so.save({ session: txSession });

      const siblings = await db.sellerOrderModel.find({ parentOrderId: parent._id }).session(txSession);
      const prevParentStatus = parent.orderStatus;
      const nextParentStatus = deriveParentOrderStatus(siblings.map((s) => s.orderStatus));
      parent.orderStatus = nextParentStatus;
      await parent.save({ session: txSession });

      await db.orderHistoryModel.create(
        [
          { entityType: 'SELLER_ORDER', entityId: so._id, previousStatus: prevSoStatus, newStatus: nextStatus, changedBy: actorObjId, reason },
          ...(prevParentStatus !== nextParentStatus
            ? [{ entityType: 'ORDER', entityId: parent._id, previousStatus: prevParentStatus, newStatus: nextParentStatus, changedBy: actorObjId, reason: `Seller order ${so.sellerOrderNumber} -> ${nextStatus}` }]
            : []),
        ],
        { session: txSession, ordered: true },
      );

      await db.notificationModel.create(
        [
          {
            recipientUserId: parent.buyerId,
            notificationType: nextStatus === 'CANCELLED' ? 'SELLER_ORDER_REJECTED' : 'SELLER_ORDER_UPDATED',
            title: `Update on order ${parent.orderNumber}`,
            message: `Seller order ${so.sellerOrderNumber} is now ${nextStatus.toLowerCase().replace(/_/g, ' ')}.`,
            resourceType: 'seller_orders',
            resourceId: so._id,
          },
        ],
        { session: txSession },
      );

      await db.auditModel.create(
        [
          {
            actorUserId: actorObjId,
            actorRole: 'SELLER_OWNER',
            action: nextStatus === 'ACCEPTED' ? 'SELLER_ORDER_ACCEPTED' : nextStatus === 'CANCELLED' ? 'SELLER_ORDER_REJECTED' : 'SELLER_ORDER_PACKING',
            resourceType: 'seller_orders',
            resourceId: so._id.toString(),
            requestId,
            outcome: 'SUCCESS',
            metadata: { reason },
          },
        ],
        { session: txSession },
      );
    });

    return this.getSellerOrderById(sellerId, sellerOrderId);
  }

  // --- Admin Order & Reservation Management ---

  async listAdminOrders(page = 1, limit = 20, status?: string) {
    const db = this.requireDb();
    const filter: Record<string, unknown> = {};
    if (status) filter.orderStatus = status;

    const skip = (page - 1) * limit;
    const [docs, total] = await Promise.all([
      db.orderModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      db.orderModel.countDocuments(filter),
    ]);

    const orderIds = docs.map((d) => d._id);
    const sellerOrders = orderIds.length
      ? await db.sellerOrderModel.find({ parentOrderId: { $in: orderIds } }).lean()
      : [];

    const items = docs.map((doc) =>
      this.mapOrder(
        doc as unknown as Record<string, unknown>,
        sellerOrders.filter((so) => so.parentOrderId.toString() === doc._id.toString()) as unknown as Array<Record<string, unknown>>,
      ),
    );
    return { items, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
  }

  async getAdminOrderById(orderId: string) {
    const db = this.requireDb();
    const doc = await db.orderModel.findById(new Types.ObjectId(orderId)).lean();
    if (!doc) {
      throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Order not found.' });
    }
    const [sellerOrders, history] = await Promise.all([
      db.sellerOrderModel.find({ parentOrderId: doc._id }).sort({ createdAt: 1 }).lean(),
      db.orderHistoryModel.find({ entityType: 'ORDER', entityId: doc._id }).sort({ createdAt: 1 }).lean(),
    ]);
    return this.mapOrder(
      doc as unknown as Record<string, unknown>,
      sellerOrders as unknown as Array<Record<string, unknown>>,
      history as unknown as Array<Record<string, unknown>>,
    );
  }

  async listAdminReservations(page = 1, limit = 20, status?: string) {
    const db = this.requireDb();
    const filter: Record<string, unknown> = {};
    if (status) filter.status = status;

    const skip = (page - 1) * limit;
    const [docs, total] = await Promise.all([
      db.reservationModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      db.reservationModel.countDocuments(filter),
    ]);

    return {
      items: docs.map((r) => ({
        id: r._id.toString(),
        reservationKey: r.reservationKey,
        buyerId: r.buyerId.toString(),
        checkoutSessionId: r.checkoutSessionId?.toString(),
        orderId: r.orderId?.toString(),
        sellerId: r.sellerId.toString(),
        listingId: r.listingId.toString(),
        reservedQuantity: r.reservedQuantity,
        status: r.status,
        expiresAt: r.expiresAt.toISOString(),
        releasedAt: r.releasedAt?.toISOString(),
        confirmedAt: r.confirmedAt?.toISOString(),
        createdAt: (r as unknown as { createdAt: Date }).createdAt.toISOString(),
      })),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async cancelAdminOrder(adminUserId: string, orderId: string, reason: string, requestId?: string) {
    const db = this.requireDb();
    const order = await db.orderModel.findById(new Types.ObjectId(orderId)).lean();
    if (!order) {
      throw new NotFoundException({ code: ERROR_CODES.RESOURCE_NOT_FOUND, message: 'Order not found.' });
    }
    const result = await this.cancelBuyerOrder(order.buyerId.toString(), orderId, `Admin: ${reason}`, requestId);
    await db.auditModel.create({
      actorUserId: new Types.ObjectId(adminUserId),
      actorRole: 'ADMIN',
      action: 'ORDER_CANCELLED',
      resourceType: 'orders',
      resourceId: orderId,
      requestId,
      outcome: 'SUCCESS',
      metadata: { reason, adminOverride: true },
    });
    return result;
  }

  async expireOverdueReservations(batchSize?: number): Promise<{ processed: number; expired: number }> {
    const db = this.requireDb();
    const limit = batchSize ?? (this.configService.get('INVENTORY_EXPIRY_BATCH_SIZE', { infer: true }) || 50);
    const now = new Date();

    const overdue = await db.reservationModel
      .find({ status: 'ACTIVE', expiresAt: { $lte: now } })
      .sort({ expiresAt: 1 })
      .limit(limit)
      .select('_id orderId sellerId')
      .lean();

    const orderIds = Array.from(
      new Set(overdue.map((r) => r.orderId?.toString()).filter((id): id is string => Boolean(id))),
    );

    let expired = 0;
    for (const orderIdStr of orderIds) {
      await this.transactionService.runInTransaction(async (txSession) => {
        const orderId = new Types.ObjectId(orderIdStr);
        const order = await db.orderModel.findById(orderId).session(txSession);
        if (order && order.paymentStatus === 'CAPTURED') {
          return; // Never expire a paid order
        }
        const count = await this.releaseSellerReservations(
          orderId,
          null,
          'EXPIRED',
          'Reservation expired due to unpaid timeout',
          undefined,
          txSession,
        );
        if (count > 0 && order && order.orderStatus === 'PENDING_PAYMENT') {
          order.orderStatus = 'CANCELLED';
          order.cancellationReason = 'Reservation expired';
          order.cancelledAt = new Date();
          await order.save({ session: txSession });
          await db.sellerOrderModel.updateMany(
            { parentOrderId: orderId, orderStatus: 'PENDING_PAYMENT' },
            { $set: { orderStatus: 'CANCELLED', cancellationReason: 'Reservation expired', cancelledAt: new Date() } },
            { session: txSession },
          );
          await db.couponRedemptionModel.updateMany(
            { orderId, status: 'RESERVED' },
            { $set: { status: 'REVERSED' } },
            { session: txSession },
          );
          await db.paymentModel.updateMany(
            { parentOrderId: orderId, status: 'PENDING' },
            { $set: { status: 'CANCELLED' } },
            { session: txSession },
          );
          await db.orderHistoryModel.create(
            [{ entityType: 'ORDER', entityId: orderId, previousStatus: 'PENDING_PAYMENT', newStatus: 'CANCELLED', reason: 'Reservation expired' }],
            { session: txSession },
          );
          expired += count;
        }
      });
    }

    return { processed: overdue.length, expired };
  }
}
