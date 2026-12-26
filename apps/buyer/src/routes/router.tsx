import { RouteErrorBoundary, Skeleton } from '@marketplace/ui';
import { Suspense, lazy } from 'react';
import { Navigate, createBrowserRouter } from 'react-router-dom';
import { BuyerLayout } from '../layouts/BuyerLayout';
import { HomePage, PlaceholderPage } from '../pages/Pages';
import { useAuthStore } from '../stores/authStore';

const BuyerLoginPage = lazy(() => import('../pages/AuthPages').then((m) => ({ default: m.BuyerLoginPage })));
const BuyerRegisterPage = lazy(() => import('../pages/AuthPages').then((m) => ({ default: m.BuyerRegisterPage })));
const CatalogueSectionPage = lazy(() => import('../pages/CataloguePages').then((m) => ({ default: m.CatalogueSectionPage })));
const InfoPolicyPage = lazy(() => import('../pages/CataloguePages').then((m) => ({ default: m.InfoPolicyPage })));
const ProductDetailPage = lazy(() => import('../pages/CataloguePages').then((m) => ({ default: m.ProductDetailPage })));
const SearchPage = lazy(() => import('../pages/CataloguePages').then((m) => ({ default: m.SearchPage })));
const BuyerOrderDetailPage = lazy(() => import('../pages/CommercePages').then((m) => ({ default: m.BuyerOrderDetailPage })));
const BuyerOrdersPage = lazy(() => import('../pages/CommercePages').then((m) => ({ default: m.BuyerOrdersPage })));
const CartPage = lazy(() => import('../pages/CommercePages').then((m) => ({ default: m.CartPage })));
const CheckoutPage = lazy(() => import('../pages/CommercePages').then((m) => ({ default: m.CheckoutPage })));
const CheckoutPaymentPage = lazy(() => import('../pages/CommercePages').then((m) => ({ default: m.CheckoutPaymentPage })));
const OrderConfirmationPage = lazy(() => import('../pages/CommercePages').then((m) => ({ default: m.OrderConfirmationPage })));
const BuyerNotificationsPage = lazy(() => import('../pages/NotificationsPage').then((m) => ({ default: m.BuyerNotificationsPage })));
const BuyerRefundsPage = lazy(() => import('../pages/ReturnsSupportPages').then((m) => ({ default: m.BuyerRefundsPage })));
const BuyerReturnsPage = lazy(() => import('../pages/ReturnsSupportPages').then((m) => ({ default: m.BuyerReturnsPage })));
const BuyerSupportPage = lazy(() => import('../pages/ReturnsSupportPages').then((m) => ({ default: m.BuyerSupportPage })));
const OrderTrackingPage = lazy(() => import('../pages/TrackingPage').then((m) => ({ default: m.OrderTrackingPage })));

function RouteFallback() {
  return (
    <div className="space-y-4 py-6" aria-busy="true" aria-label="Loading page">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-32 w-full" />
      <Skeleton className="h-32 w-full" />
    </div>
  );
}

function LazyPage({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<RouteFallback />}>{children}</Suspense>;
}

function ProtectedBuyerRoute({ children }: { children: React.ReactNode }) {
  const user = useAuthStore((state) => state.user);
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <LazyPage>{children}</LazyPage>;
}

export const router = createBrowserRouter([
  {
    path: '/',
    element: <RouteErrorBoundary><BuyerLayout /></RouteErrorBoundary>,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'products', element: <LazyPage><CatalogueSectionPage title="All Products" description="Approved products from eligible sellers on Sk infinity." emptyTitle="No approved products yet" emptyDescription="Connect MongoDB Atlas and approve seller products in Admin Portal to see live listings." /></LazyPage> },
      { path: 'product/:slug', element: <LazyPage><ProductDetailPage /></LazyPage> },
      { path: 'categories', element: <LazyPage><CatalogueSectionPage title="Categories" description="Browse products by administrator-managed categories." emptyTitle="No categories loaded" emptyDescription="Powered by GET /api/v1/categories." /></LazyPage> },
      { path: 'category/:slug', element: <LazyPage><CatalogueSectionPage title="Category" description="Products in this category." emptyTitle="No products in this category yet" emptyDescription="Approved products will appear here automatically." /></LazyPage> },
      { path: 'brands', element: <LazyPage><CatalogueSectionPage title="Brands" description="Explore verified brands available on Sk infinity." emptyTitle="No brands loaded" emptyDescription="Powered by GET /api/v1/brands." /></LazyPage> },
      { path: 'brand/:slug', element: <LazyPage><CatalogueSectionPage title="Brand" description="Eligible products from this brand." emptyTitle="No products for this brand yet" emptyDescription="Approved products will appear here automatically." /></LazyPage> },
      { path: 'search', element: <LazyPage><SearchPage /></LazyPage> },
      { path: 'offers', element: <LazyPage><CatalogueSectionPage title="Offers & Promotions" description="Active administrator-configured deals and promotions." emptyTitle="No active promotions" emptyDescription="No fake discounts or countdown timers are displayed." /></LazyPage> },
      { path: 'store/:sellerSlug', element: <LazyPage><CatalogueSectionPage title="Seller Storefront" description="Public approved seller storefront." emptyTitle="Storefront unavailable" emptyDescription="Powered by GET /api/v1/sellers/:slug." /></LazyPage> },
      { path: 'cart', element: <LazyPage><CartPage /></LazyPage> },
      { path: 'checkout', element: <ProtectedBuyerRoute><CheckoutPage /></ProtectedBuyerRoute> },
      { path: 'checkout/address', element: <ProtectedBuyerRoute><CheckoutPage /></ProtectedBuyerRoute> },
      { path: 'checkout/review', element: <ProtectedBuyerRoute><CheckoutPage /></ProtectedBuyerRoute> },
      { path: 'checkout/payment/:orderId', element: <ProtectedBuyerRoute><CheckoutPaymentPage /></ProtectedBuyerRoute> },
      { path: 'order-confirmation/:id', element: <ProtectedBuyerRoute><OrderConfirmationPage /></ProtectedBuyerRoute> },
      { path: 'account/orders', element: <ProtectedBuyerRoute><BuyerOrdersPage /></ProtectedBuyerRoute> },
      { path: 'account/orders/:id', element: <ProtectedBuyerRoute><BuyerOrderDetailPage /></ProtectedBuyerRoute> },
      { path: 'account/orders/:id/track', element: <ProtectedBuyerRoute><OrderTrackingPage /></ProtectedBuyerRoute> },
      { path: 'account/returns', element: <ProtectedBuyerRoute><BuyerReturnsPage /></ProtectedBuyerRoute> },
      { path: 'account/refunds', element: <ProtectedBuyerRoute><BuyerRefundsPage /></ProtectedBuyerRoute> },
      { path: 'account/support', element: <ProtectedBuyerRoute><BuyerSupportPage /></ProtectedBuyerRoute> },
      { path: 'login', element: <LazyPage><BuyerLoginPage /></LazyPage> },
      { path: 'register', element: <LazyPage><BuyerRegisterPage /></LazyPage> },
      { path: 'wishlist', element: <ProtectedBuyerRoute><CatalogueSectionPage title="Wishlist" description="Your saved products stored in MongoDB." emptyTitle="Your wishlist is empty" emptyDescription="Powered by GET/POST/DELETE /api/v1/wishlist." /></ProtectedBuyerRoute> },
      { path: 'account', element: <ProtectedBuyerRoute><PlaceholderPage title="My Account" description="Manage your profile, addresses, security, sessions, and future orders." /></ProtectedBuyerRoute> },
      { path: 'account/profile', element: <ProtectedBuyerRoute><PlaceholderPage title="Profile" description="Manage your Sk infinity buyer profile and profile image." /></ProtectedBuyerRoute> },
      { path: 'account/addresses', element: <ProtectedBuyerRoute><PlaceholderPage title="Saved Addresses" description="Manage your delivery addresses." /></ProtectedBuyerRoute> },
      { path: 'account/security', element: <ProtectedBuyerRoute><PlaceholderPage title="Security" description="Change password and request account deletion." /></ProtectedBuyerRoute> },
      { path: 'account/sessions', element: <ProtectedBuyerRoute><PlaceholderPage title="Active Sessions" description="View and revoke active login sessions." /></ProtectedBuyerRoute> },
      { path: 'notifications', element: <ProtectedBuyerRoute><BuyerNotificationsPage /></ProtectedBuyerRoute> },
      { path: 'account/notifications', element: <ProtectedBuyerRoute><BuyerNotificationsPage /></ProtectedBuyerRoute> },
      { path: 'about', element: <LazyPage><InfoPolicyPage title="About Sk infinity" summary="Sk infinity is a multi-vendor e-commerce marketplace connecting independent sellers with customers across India." /></LazyPage> },
      { path: 'contact', element: <LazyPage><InfoPolicyPage title="Contact Us" summary="Official customer support contact details will be added by the marketplace owner prior to launch." /></LazyPage> },
      { path: 'help', element: <LazyPage><InfoPolicyPage title="Help Centre" summary="Guidance on browsing products, managing your account, and seller-managed delivery." /></LazyPage> },
      { path: 'faq', element: <LazyPage><InfoPolicyPage title="Frequently Asked Questions" summary="Common questions regarding accounts, wishlist, orders, and returns." /></LazyPage> },
      { path: 'privacy-policy', element: <LazyPage><InfoPolicyPage title="Privacy Policy" summary="Draft privacy policy outline covering account data, addresses, and uploaded files." /></LazyPage> },
      { path: 'terms-and-conditions', element: <LazyPage><InfoPolicyPage title="Terms & Conditions" summary="Draft terms of use for buyers browsing and purchasing on Sk infinity." /></LazyPage> },
      { path: 'shipping-policy', element: <LazyPage><InfoPolicyPage title="Shipping Policy" summary="Sellers manage their own deliveries and configure serviceable PIN codes and shipping charges." /></LazyPage> },
      { path: 'return-refund-policy', element: <LazyPage><InfoPolicyPage title="Return & Refund Policy" summary="Item-level returns and refunds are supported for delivered orders within the configured return window." /></LazyPage> },
    ],
  },
]);
