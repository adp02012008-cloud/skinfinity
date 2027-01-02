import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Minus, Package, Plus, ShoppingCart, Trash2 } from 'lucide-react';
import { Badge, Button, Card, CopyableReference, Input } from '@marketplace/ui';
import type {
  Cart,
  CheckoutAddress,
  CheckoutQuote,
  Order,
  SimulatedPaymentOutcome,
} from '@marketplace/shared-types';
import { apiClient } from '../lib/api';
import { useAuthStore } from '../stores/authStore';

function formatInr(paise: number): string {
  return `₹${(paise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function useAuthHeaders(): Record<string, string> {
  const token = useAuthStore((s) => s.accessToken);
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export function CartPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const headers = useAuthHeaders();
  const user = useAuthStore((s) => s.user);
  const [couponInput, setCouponInput] = useState('');
  const [couponMessage, setCouponMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [appliedCouponCode, setAppliedCouponCode] = useState('');
  const [actionError, setActionError] = useState('');

  const { data: cart, isLoading, error } = useQuery<Cart>({
    queryKey: ['cart'],
    queryFn: () => apiClient.getCart(headers),
    enabled: Boolean(user),
  });

  const updateMutation = useMutation({
    mutationFn: ({ listingId, quantity }: { listingId: string; quantity: number }) =>
      apiClient.updateCartItem(listingId, { quantity }, headers),
    onSuccess: (updated) => {
      setActionError('');
      qc.setQueryData(['cart'], updated);
    },
    onError: (err: Error) => setActionError(err.message),
  });

  const removeMutation = useMutation({
    mutationFn: (listingId: string) => apiClient.removeCartItem(listingId, headers),
    onSuccess: (updated) => {
      setActionError('');
      qc.setQueryData(['cart'], updated);
    },
    onError: (err: Error) => setActionError(err.message),
  });

  const couponMutation = useMutation({
    mutationFn: (code: string) => apiClient.applyCartCoupon({ code }, headers),
    onSuccess: (res) => {
      setAppliedCouponCode(res.code);
      setCouponMessage({ ok: true, text: `Coupon ${res.code} saves ${formatInr(res.discountAmountPaise)}.` });
    },
    onError: (err: Error) => {
      setAppliedCouponCode('');
      setCouponMessage({ ok: false, text: err.message });
    },
  });

  if (!user) {
    return (
      <Card className="mx-auto max-w-lg text-center">
        <ShoppingCart className="mx-auto mb-3 h-10 w-10 text-slate-400" />
        <h1 className="text-xl font-bold text-slate-900">Sign in to view your cart</h1>
        <p className="mt-2 text-sm text-slate-600">
          Sk infinity stores your shopping cart securely in MongoDB across sessions.
        </p>
        <div className="mt-5 flex justify-center gap-3">
          <Link to="/login"><Button>Sign in</Button></Link>
          <Link to="/register"><Button variant="secondary">Create account</Button></Link>
        </div>
      </Card>
    );
  }

  if (isLoading) return <div className="py-12 text-center text-sm text-slate-500">Loading your cart...</div>;
  if (error) return <div className="rounded-lg bg-red-50 p-4 text-sm text-red-700">{(error as Error).message}</div>;

  const hasItems = cart && cart.items.length > 0;
  const hasIneligible = cart?.items.some((i) => !i.isEligible);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Shopping Cart</h1>
          <p className="text-sm text-slate-600">Grouped by seller. Prices and availability are verified at checkout.</p>
        </div>
        <Link to="/products" className="text-sm font-medium text-indigo-600 hover:underline">
          Continue shopping
        </Link>
      </div>

      {actionError && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{actionError}</div>}

      {!hasItems ? (
        <Card className="py-12 text-center">
          <ShoppingCart className="mx-auto mb-3 h-10 w-10 text-slate-400" />
          <h2 className="text-lg font-semibold text-slate-900">Your cart is empty</h2>
          <p className="mt-1 text-sm text-slate-600">Browse approved products from independent sellers on Sk infinity.</p>
          <div className="mt-5">
            <Link to="/products"><Button>Explore Products</Button></Link>
          </div>
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            {cart.sellerGroups.map((group) => (
              <Card key={group.sellerId} className="space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Sold by</p>
                    <h2 className="text-base font-semibold text-slate-900">{group.sellerName}</h2>
                  </div>
                  <Badge tone="neutral">{formatInr(group.subtotalPaise)}</Badge>
                </div>

                <div className="divide-y divide-slate-100">
                  {group.items.map((item) => (
                    <div key={item.listingId} className="flex flex-col gap-4 py-4 sm:flex-row sm:items-center">
                      <div className="h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                        {item.imageUrl ? (
                          <img src={item.imageUrl} alt={item.productTitle} className="h-full w-full object-cover" />
                        ) : (
                          <div className="flex h-full items-center justify-center text-slate-400">
                            <Package className="h-6 w-6" />
                          </div>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <Link to={`/product/${item.productSlug}`} className="font-semibold text-slate-900 hover:text-indigo-600">
                          {item.productTitle}
                        </Link>
                        {item.variantLabel && <p className="text-xs text-slate-500">{item.variantLabel}</p>}
                        <div className="mt-1 flex items-center gap-2">
                          <span className="font-semibold text-slate-900">{formatInr(item.unitSellingPricePaise)}</span>
                          {item.unitMrpPaise > item.unitSellingPricePaise && (
                            <>
                              <span className="text-xs text-slate-600 line-through">{formatInr(item.unitMrpPaise)}</span>
                              <Badge tone="success">
                                {Math.round(((item.unitMrpPaise - item.unitSellingPricePaise) / item.unitMrpPaise) * 100)}% off
                              </Badge>
                            </>
                          )}
                        </div>
                        {!item.isEligible && (
                          <p className="mt-1 flex items-center gap-1 text-xs font-medium text-amber-700">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            {item.unavailableReason}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="flex items-center rounded-lg border border-slate-200">
                          <button
                            type="button"
                            className="p-2 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                            disabled={item.quantity <= 1 || updateMutation.isPending}
                            onClick={() => updateMutation.mutate({ listingId: item.listingId, quantity: item.quantity - 1 })}
                            aria-label="Decrease quantity"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="w-8 text-center text-sm font-medium">{item.quantity}</span>
                          <button
                            type="button"
                            className="p-2 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                            disabled={item.quantity >= Math.min(20, item.availableQuantity) || updateMutation.isPending}
                            onClick={() => updateMutation.mutate({ listingId: item.listingId, quantity: item.quantity + 1 })}
                            aria-label="Increase quantity"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <button
                          type="button"
                          className="rounded-lg p-2 text-red-600 hover:bg-red-50"
                          onClick={() => removeMutation.mutate(item.listingId)}
                          aria-label="Remove item"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            ))}
          </div>

          <div className="space-y-4">
            <Card className="space-y-4">
              <h2 className="text-lg font-semibold text-slate-900">Order Summary</h2>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Eligible items ({cart.summary.eligibleItemCount})</span>
                  <span>{formatInr(cart.summary.subtotalPaise)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Shipping</span>
                  <span>Calculated at checkout</span>
                </div>
                <div className="flex justify-between border-t border-slate-100 pt-2 text-base font-bold text-slate-900">
                  <span>Estimated subtotal</span>
                  <span>{formatInr(cart.summary.estimatedTotalPaise)}</span>
                </div>
              </div>

              <div className="space-y-2 border-t border-slate-100 pt-4">
                <label className="text-xs font-medium text-slate-600">Have a coupon code?</label>
                <div className="flex gap-2">
                  <Input
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    placeholder="SAVE100"
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={!couponInput.trim() || couponMutation.isPending}
                    onClick={() => couponMutation.mutate(couponInput.trim())}
                  >
                    Apply
                  </Button>
                </div>
                {couponMessage && (
                  <p className={`text-xs ${couponMessage.ok ? 'text-emerald-700' : 'text-red-600'}`}>
                    {couponMessage.text}
                  </p>
                )}
              </div>

              {hasIneligible && (
                <p className="rounded-lg bg-amber-50 p-2.5 text-xs text-amber-800">
                  Remove or update unavailable items before proceeding to checkout.
                </p>
              )}

              <Button
                className="w-full"
                disabled={cart.summary.eligibleItemCount === 0 || Boolean(hasIneligible)}
                onClick={() =>
                  navigate(appliedCouponCode ? `/checkout?coupon=${encodeURIComponent(appliedCouponCode)}` : '/checkout')
                }
              >
                Proceed to Checkout
              </Button>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}

export function CheckoutPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const headers = useAuthHeaders();
  const user = useAuthStore((s) => s.user);
  const couponParam = searchParams.get('coupon') ?? '';
  const buyNowListingId = searchParams.get('buyNowListingId');
  const buyNowQty = Number(searchParams.get('qty') || 1);

  const [selectedAddressId, setSelectedAddressId] = useState('');
  const [couponCode, setCouponCode] = useState(couponParam);
  const [quote, setQuote] = useState<CheckoutQuote | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [idemKey] = useState(() => `ord-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);

  const { data: addresses = [], isLoading: loadingAddresses } = useQuery<CheckoutAddress[]>({
    queryKey: ['buyer-addresses'],
    queryFn: async () => {
      const res = await apiClient.request<{ success?: boolean; data?: Array<CheckoutAddress & { _id?: string; isDefault?: boolean }> } | Array<CheckoutAddress & { _id?: string; isDefault?: boolean }>>(
        '/users/me/addresses',
        { headers },
      );
      const raw = Array.isArray(res) ? res : (res?.data ?? []);
      return raw.map((a) => ({ ...a, id: a.id || a._id || '' }));
    },
    enabled: Boolean(user),
  });

  // Auto-select default (or first) saved address for convenience
  useEffect(() => {
    if (!selectedAddressId && addresses.length > 0) {
      const preferred = addresses.find((a) => (a as CheckoutAddress & { isDefault?: boolean }).isDefault) ?? addresses[0];
      setSelectedAddressId(preferred.id);
    }
  }, [addresses, selectedAddressId]);

  const quoteMutation = useMutation({
    mutationFn: () =>
      apiClient.createCheckoutQuote(
        {
          addressId: selectedAddressId,
          couponCode: couponCode.trim() || undefined,
          ...(buyNowListingId ? { buyNowItem: { listingId: buyNowListingId, quantity: buyNowQty } } : {}),
        },
        headers,
      ),
    onSuccess: (q) => {
      setErrorMsg('');
      setQuote(q);
    },
    onError: (err: Error) => {
      setQuote(null);
      setErrorMsg(err.message);
    },
  });

  const placeOrderMutation = useMutation({
    mutationFn: (sessionId: string) => apiClient.placeOrder({ sessionId }, idemKey, headers),
    onSuccess: (order) => navigate(`/checkout/payment/${order.id}`),
    onError: (err: Error) => setErrorMsg(err.message),
  });

  if (!user) {
    return (
      <Card className="mx-auto max-w-lg text-center">
        <p className="text-sm text-slate-600">Sign in to complete checkout.</p>
        <div className="mt-4"><Link to="/login"><Button>Sign in</Button></Link></div>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="warning">Development Test Checkout — No Real Money Charged</Badge>
          {buyNowListingId ? <Badge tone="info">Buy Now — Existing cart preserved</Badge> : null}
        </div>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">Checkout</h1>
      </div>

      {errorMsg && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{errorMsg}</div>}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">1. Select Delivery Address</h2>
              <Link to="/account/addresses" className="text-xs font-medium text-indigo-600 hover:underline">
                Manage addresses
              </Link>
            </div>
            {loadingAddresses ? (
              <p className="text-sm text-slate-500">Loading saved addresses...</p>
            ) : addresses.length === 0 ? (
              <p className="text-sm text-slate-600">
                No saved addresses yet. Add one in{' '}
                <Link to="/account/addresses" className="font-medium text-indigo-600 underline">Saved Addresses</Link>.
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {addresses.map((addr) => (
                  <button
                    key={addr.id}
                    type="button"
                    onClick={() => {
                      setSelectedAddressId(addr.id);
                      setQuote(null);
                    }}
                    className={`rounded-xl border p-3 text-left transition ${
                      selectedAddressId === addr.id
                        ? 'border-indigo-600 bg-indigo-50/50 ring-1 ring-indigo-600'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <p className="font-semibold text-slate-900">{addr.recipientName}</p>
                    <p className="mt-0.5 text-xs text-slate-600">{addr.addressLine1}, {addr.city}</p>
                    <p className="text-xs text-slate-600">{addr.state} — {addr.pinCode}</p>
                    <p className="mt-1 text-xs text-slate-500">{addr.phone}</p>
                  </button>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-end gap-3 pt-2">
              <div className="w-48">
                <label className="text-xs font-medium text-slate-600">Coupon code (optional)</label>
                <Input
                  value={couponCode}
                  onChange={(e) => {
                    setCouponCode(e.target.value.toUpperCase());
                    setQuote(null);
                  }}
                  placeholder="SAVE100"
                />
              </div>
              <Button
                type="button"
                variant="secondary"
                disabled={!selectedAddressId || quoteMutation.isPending}
                onClick={() => quoteMutation.mutate()}
              >
                {quoteMutation.isPending ? 'Calculating...' : 'Review Quote'}
              </Button>
            </div>
          </Card>

          {quote && (
            <Card className="space-y-4">
              <h2 className="text-base font-semibold text-slate-900">2. Seller Order Breakdown & Delivery</h2>
              {quote.sellerGroups.map((group) => (
                <div key={group.sellerId} className="rounded-lg border border-slate-200 p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold text-slate-900">{group.sellerName}</p>
                    {group.serviceable ? (
                      <Badge tone="success">
                        Est. {group.estimatedMinDays}–{group.estimatedMaxDays} business days
                      </Badge>
                    ) : (
                      <Badge tone="danger">{group.serviceabilityMessage || 'Unserviceable'}</Badge>
                    )}
                  </div>
                  <div className="divide-y divide-slate-100 text-sm">
                    {group.items.map((item) => (
                      <div key={item.listingId} className="flex justify-between py-1.5">
                        <span className="text-slate-700">{item.productTitle} × {item.quantity}</span>
                        <span className="font-medium text-slate-900">{formatInr(item.lineSubtotalPaise)}</span>
                      </div>
                    ))}
                  </div>
                  <div className="flex justify-between border-t border-slate-100 pt-2 text-xs text-slate-600">
                    <span>Seller shipping</span>
                    <span>{group.shippingPaise === 0 ? 'Free' : formatInr(group.shippingPaise)}</span>
                  </div>
                </div>
              ))}
              <p className="text-xs text-slate-500">{quote.taxPolicyNote}</p>
            </Card>
          )}
        </div>

        <div>
          <Card className="space-y-4">
            <h2 className="text-lg font-semibold text-slate-900">Final Payable</h2>
            {!quote ? (
              <p className="text-sm text-slate-500">Select an address and click Review Quote to calculate authoritative totals.</p>
            ) : (
              <>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between text-slate-600"><span>Product subtotal</span><span>{formatInr(quote.subtotalPaise)}</span></div>
                  <div className="flex justify-between text-emerald-700"><span>Coupon discount</span><span>-{formatInr(quote.discountPaise)}</span></div>
                  <div className="flex justify-between text-slate-600"><span>Shipping</span><span>{formatInr(quote.shippingPaise)}</span></div>
                  <div className="flex justify-between border-t border-slate-100 pt-2 text-base font-bold text-slate-900">
                    <span>Grand Total</span>
                    <span>{formatInr(quote.grandTotalPaise)}</span>
                  </div>
                </div>
                <Button
                  className="w-full"
                  disabled={quote.hasUnserviceableItems || quote.hasUnavailableItems || placeOrderMutation.isPending}
                  onClick={() => placeOrderMutation.mutate(quote.sessionId)}
                >
                  {placeOrderMutation.isPending ? 'Placing order...' : 'Place Order'}
                </Button>
              </>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

export function CheckoutPaymentPage() {
  const { orderId } = useParams<{ orderId: string }>();
  const navigate = useNavigate();
  const headers = useAuthHeaders();
  const [errorMsg, setErrorMsg] = useState('');

  const { data: order, isLoading } = useQuery<Order>({
    queryKey: ['order', orderId],
    queryFn: () => apiClient.getOrder(orderId!, headers),
    enabled: Boolean(orderId),
  });

  const payMutation = useMutation({
    mutationFn: (outcome: SimulatedPaymentOutcome) =>
      apiClient.simulatePayment(orderId!, { outcome }, headers),
    onSuccess: (res) => {
      setErrorMsg('');
      if (res.paymentStatus === 'CAPTURED') {
        navigate(`/order-confirmation/${orderId}`);
      } else {
        setErrorMsg(`Simulated payment result: ${res.attemptStatus}`);
      }
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  if (isLoading || !order) return <div className="py-12 text-center text-sm text-slate-500">Loading order...</div>;

  return (
    <Card className="mx-auto max-w-xl space-y-5">
      <Badge tone="warning">Development Test Payment — No Real Money Will Be Charged</Badge>
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Order {order.orderNumber}</h1>
        <p className="mt-1 text-sm text-slate-600">
          Amount to simulate: <strong className="text-slate-900">{formatInr(order.grandTotalPaise)}</strong>
        </p>
      </div>

      {errorMsg && <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">{errorMsg}</div>}

      <div className="grid gap-3 sm:grid-cols-2">
        <Button disabled={payMutation.isPending} onClick={() => payMutation.mutate('SIMULATED_SUCCESS')}>
          Simulate Payment Success
        </Button>
        <Button variant="secondary" disabled={payMutation.isPending} onClick={() => payMutation.mutate('SIMULATED_FAILURE')}>
          Simulate Failure
        </Button>
        <Button variant="secondary" disabled={payMutation.isPending} onClick={() => payMutation.mutate('SIMULATED_PENDING')}>
          Simulate Pending
        </Button>
        <Button variant="secondary" disabled={payMutation.isPending} onClick={() => payMutation.mutate('SIMULATED_TIMEOUT')}>
          Simulate Timeout
        </Button>
      </div>
    </Card>
  );
}

export function OrderConfirmationPage() {
  const { id } = useParams<{ id: string }>();
  const headers = useAuthHeaders();

  const { data: order, isLoading } = useQuery<Order>({
    queryKey: ['order', id],
    queryFn: () => apiClient.getOrder(id!, headers),
    enabled: Boolean(id),
  });

  if (isLoading || !order) return <div className="py-12 text-center text-sm text-slate-500">Loading confirmation...</div>;

  return (
    <Card className="mx-auto max-w-2xl space-y-5">
      <div className="flex items-center gap-3">
        <CheckCircle2 className="h-9 w-9 text-emerald-600" />
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Order Confirmed (Development Test)</h1>
          <div className="mt-1"><CopyableReference label="Order" value={order.orderNumber} /></div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Badge tone={order.orderStatus === 'CONFIRMED' ? 'success' : 'warning'}>{order.orderStatus}</Badge>
        <Badge tone={order.paymentStatus === 'CAPTURED' ? 'success' : 'neutral'}>Payment: {order.paymentStatus}</Badge>
        <Badge tone="warning">Simulated — No real money charged</Badge>
      </div>

      <div className="space-y-3 border-t border-slate-100 pt-4">
        <h2 className="text-sm font-semibold text-slate-900">Seller Orders ({order.sellerOrders?.length ?? 0})</h2>
        {order.sellerOrders?.map((so) => (
          <div key={so.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm">
            <div>
              <p className="font-medium text-slate-900">{so.sellerOrderNumber}</p>
              <p className="text-xs text-slate-500">{so.itemSnapshots.length} item(s)</p>
            </div>
            <Badge tone="neutral">{so.orderStatus}</Badge>
          </div>
        ))}
      </div>

      <div className="flex justify-between border-t border-slate-100 pt-4 text-base font-bold text-slate-900">
        <span>Total Payable</span>
        <span>{formatInr(order.grandTotalPaise)}</span>
      </div>

      <div className="flex gap-3">
        <Link to={`/account/orders/${order.id}`}><Button>View Order Details</Button></Link>
        <Link to="/products"><Button variant="secondary">Continue Shopping</Button></Link>
      </div>
    </Card>
  );
}

export function BuyerOrdersPage() {
  const headers = useAuthHeaders();
  const { data, isLoading } = useQuery({
    queryKey: ['buyer-orders'],
    queryFn: () => apiClient.listOrders({ page: 1, limit: 20 }, headers),
  });

  if (isLoading) return <div className="py-12 text-center text-sm text-slate-500">Loading orders...</div>;

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold text-slate-900">My Orders</h1>
      {!data || data.items.length === 0 ? (
        <Card className="py-10 text-center">
          <p className="text-sm text-slate-600">You have not placed any orders yet.</p>
          <div className="mt-4"><Link to="/products"><Button>Start shopping</Button></Link></div>
        </Card>
      ) : (
        <div className="space-y-3">
          {data.items.map((order) => (
            <Card key={order.id} className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <Link to={`/account/orders/${order.id}`} className="font-semibold text-indigo-600 hover:underline">
                  {order.orderNumber}
                </Link>
                <p className="text-xs text-slate-500">
                  {new Date(order.createdAt).toLocaleString()} · {order.sellerOrders?.length ?? 0} seller order(s)
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-semibold text-slate-900">{formatInr(order.grandTotalPaise)}</span>
                <Badge tone={order.orderStatus === 'CANCELLED' ? 'danger' : order.orderStatus === 'CONFIRMED' ? 'success' : 'warning'}>
                  {order.orderStatus}
                </Badge>
                <Link to={`/account/orders/${order.id}`}><Button variant="secondary" size="sm">View</Button></Link>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export function BuyerOrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const headers = useAuthHeaders();
  const qc = useQueryClient();
  const [errorMsg, setErrorMsg] = useState('');

  const { data: order, isLoading } = useQuery<Order>({
    queryKey: ['order', id],
    queryFn: () => apiClient.getOrder(id!, headers),
    enabled: Boolean(id),
  });

  const cancelMutation = useMutation({
    mutationFn: () => apiClient.cancelOrder(id!, { reason: 'Cancelled by buyer' }, headers),
    onSuccess: (updated) => {
      setErrorMsg('');
      qc.setQueryData(['order', id], updated);
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  if (isLoading || !order) return <div className="py-12 text-center text-sm text-slate-500">Loading order...</div>;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{order.orderNumber}</h1>
          <p className="text-sm text-slate-500">Placed on {new Date(order.createdAt).toLocaleString()}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={order.orderStatus === 'CANCELLED' ? 'danger' : 'success'}>{order.orderStatus}</Badge>
          <Badge tone="neutral">Payment: {order.paymentStatus}</Badge>
          <Link to={`/account/orders/${order.id}/tracking`}><Button size="sm" variant="outline">Track Shipments</Button></Link>
          <Link to={`/account/support?orderId=${encodeURIComponent(order.id)}`}><Button size="sm" variant="outline">Need Help?</Button></Link>
          {order.orderStatus === 'PENDING_PAYMENT' && (
            <Link to={`/checkout/payment/${order.id}`}><Button size="sm">Complete Test Payment</Button></Link>
          )}
          {['PENDING_PAYMENT', 'CONFIRMED'].includes(order.orderStatus) && (
            <Button size="sm" variant="secondary" disabled={cancelMutation.isPending} onClick={() => cancelMutation.mutate()}>
              Cancel Order
            </Button>
          )}
        </div>
      </div>

      {errorMsg && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{errorMsg}</div>}

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {order.sellerOrders?.map((so) => (
            <Card key={so.id} className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold text-slate-900">{so.sellerOrderNumber}</h2>
                <Badge tone={so.orderStatus === 'CANCELLED' ? 'danger' : 'neutral'}>{so.orderStatus}</Badge>
              </div>
              <div className="divide-y divide-slate-100 text-sm">
                {so.itemSnapshots.map((item) => (
                  <div key={item.listingId} className="flex justify-between py-2">
                    <div>
                      <p className="font-medium text-slate-900">{item.productTitle}</p>
                      <p className="text-xs text-slate-500">Qty {item.quantity} × {formatInr(item.unitSellingPricePaise)}</p>
                    </div>
                    <span className="font-medium text-slate-900">{formatInr(item.lineSubtotalPaise)}</span>
                  </div>
                ))}
              </div>
            </Card>
          ))}
        </div>

        <div className="space-y-4">
          <Card className="space-y-2 text-sm">
            <h2 className="font-semibold text-slate-900">Price Breakdown</h2>
            <div className="flex justify-between text-slate-600"><span>Subtotal</span><span>{formatInr(order.subtotalPaise)}</span></div>
            <div className="flex justify-between text-emerald-700"><span>Discount</span><span>-{formatInr(order.discountPaise)}</span></div>
            <div className="flex justify-between text-slate-600"><span>Shipping</span><span>{formatInr(order.shippingPaise)}</span></div>
            <div className="flex justify-between border-t border-slate-100 pt-2 font-bold text-slate-900">
              <span>Grand Total</span><span>{formatInr(order.grandTotalPaise)}</span>
            </div>
          </Card>

          <Card className="space-y-2 text-sm">
            <h2 className="font-semibold text-slate-900">Timeline</h2>
            <ul className="space-y-2">
              {order.history?.map((h) => (
                <li key={h.id} className="border-l-2 border-indigo-200 pl-3">
                  <p className="font-medium text-slate-800">{h.newStatus}</p>
                  {h.reason && <p className="text-xs text-slate-500">{h.reason}</p>}
                  <p className="text-[11px] text-slate-600">{new Date(h.createdAt).toLocaleString()}</p>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
