import { RouteErrorBoundary } from '@marketplace/ui';
import { Navigate, createBrowserRouter } from 'react-router-dom';
import { BuyerLayout } from '../layouts/BuyerLayout';
import { BuyerLoginPage, BuyerRegisterPage } from '../pages/AuthPages';
import {
  CatalogueSectionPage,
  InfoPolicyPage,
  ProductDetailPage,
  SearchPage,
} from '../pages/CataloguePages';
import {
  BuyerOrderDetailPage,
  BuyerOrdersPage,
  CartPage,
  CheckoutPage,
  CheckoutPaymentPage,
  OrderConfirmationPage,
} from '../pages/CommercePages';
import { BuyerNotificationsPage } from '../pages/NotificationsPage';
import { HomePage, PlaceholderPage } from '../pages/Pages';
import { BuyerRefundsPage, BuyerReturnsPage, BuyerSupportPage } from '../pages/ReturnsSupportPages';
import { OrderTrackingPage } from '../pages/TrackingPage';
import { useAuthStore } from '../stores/authStore';

function ProtectedBuyerRoute({ children }: { children: React.ReactNode }) {
  const user = useAuthStore((state) => state.user);
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

export const router = createBrowserRouter([
  {
    path: '/',
    element: <RouteErrorBoundary><BuyerLayout /></RouteErrorBoundary>,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'products', element: <CatalogueSectionPage title="All Products" description="Approved products from eligible sellers on Sk infinity." emptyTitle="No approved products yet" emptyDescription="Connect MongoDB Atlas and approve seller products in Admin Portal to see live listings." /> },
      { path: 'product/:slug', element: <ProductDetailPage /> },
      { path: 'categories', element: <CatalogueSectionPage title="Categories" description="Browse products by administrator-managed categories." emptyTitle="No categories loaded" emptyDescription="Powered by GET /api/v1/categories." /> },
      { path: 'category/:slug', element: <CatalogueSectionPage title="Category" description="Products in this category." emptyTitle="No products in this category yet" emptyDescription="Approved products will appear here automatically." /> },
      { path: 'brands', element: <CatalogueSectionPage title="Brands" description="Explore verified brands available on Sk infinity." emptyTitle="No brands loaded" emptyDescription="Powered by GET /api/v1/brands." /> },
      { path: 'brand/:slug', element: <CatalogueSectionPage title="Brand" description="Eligible products from this brand." emptyTitle="No products for this brand yet" emptyDescription="Approved products will appear here automatically." /> },
      { path: 'search', element: <SearchPage /> },
      { path: 'offers', element: <CatalogueSectionPage title="Offers & Promotions" description="Active administrator-configured deals and promotions." emptyTitle="No active promotions" emptyDescription="No fake discounts or countdown timers are displayed." /> },
      { path: 'store/:sellerSlug', element: <CatalogueSectionPage title="Seller Storefront" description="Public approved seller storefront." emptyTitle="Storefront unavailable" emptyDescription="Powered by GET /api/v1/sellers/:slug." /> },
      { path: 'cart', element: <CartPage /> },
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
      { path: 'login', element: <BuyerLoginPage /> },
      { path: 'register', element: <BuyerRegisterPage /> },
      { path: 'wishlist', element: <ProtectedBuyerRoute><CatalogueSectionPage title="Wishlist" description="Your saved products stored in MongoDB." emptyTitle="Your wishlist is empty" emptyDescription="Powered by GET/POST/DELETE /api/v1/wishlist." /></ProtectedBuyerRoute> },
      { path: 'account', element: <ProtectedBuyerRoute><PlaceholderPage title="My Account" description="Manage your profile, addresses, security, sessions, and future orders." /></ProtectedBuyerRoute> },
      { path: 'account/profile', element: <ProtectedBuyerRoute><PlaceholderPage title="Profile" description="Manage your Sk infinity buyer profile and profile image." /></ProtectedBuyerRoute> },
      { path: 'account/addresses', element: <ProtectedBuyerRoute><PlaceholderPage title="Saved Addresses" description="Manage your delivery addresses." /></ProtectedBuyerRoute> },
      { path: 'account/security', element: <ProtectedBuyerRoute><PlaceholderPage title="Security" description="Change password and request account deletion." /></ProtectedBuyerRoute> },
      { path: 'account/sessions', element: <ProtectedBuyerRoute><PlaceholderPage title="Active Sessions" description="View and revoke active login sessions." /></ProtectedBuyerRoute> },
      { path: 'notifications', element: <ProtectedBuyerRoute><BuyerNotificationsPage /></ProtectedBuyerRoute> },
      { path: 'account/notifications', element: <ProtectedBuyerRoute><BuyerNotificationsPage /></ProtectedBuyerRoute> },
      { path: 'about', element: <InfoPolicyPage title="About Sk infinity" summary="Sk infinity is a multi-vendor e-commerce marketplace connecting independent sellers with customers across India." /> },
      { path: 'contact', element: <InfoPolicyPage title="Contact Us" summary="Official customer support contact details will be added by the marketplace owner prior to launch." /> },
      { path: 'help', element: <InfoPolicyPage title="Help Centre" summary="Guidance on browsing products, managing your account, and seller-managed delivery." /> },
      { path: 'faq', element: <InfoPolicyPage title="Frequently Asked Questions" summary="Common questions regarding accounts, wishlist, orders, and returns." /> },
      { path: 'privacy-policy', element: <InfoPolicyPage title="Privacy Policy" summary="Draft privacy policy outline covering account data, addresses, and uploaded files." /> },
      { path: 'terms-and-conditions', element: <InfoPolicyPage title="Terms & Conditions" summary="Draft terms of use for buyers browsing and purchasing on Sk infinity." /> },
      { path: 'shipping-policy', element: <InfoPolicyPage title="Shipping Policy" summary="Sellers manage their own deliveries and configure serviceable PIN codes and shipping charges." /> },
      { path: 'return-refund-policy', element: <InfoPolicyPage title="Return & Refund Policy" summary="Draft policy outline. Item-level return workflows open in Phase 13." /> },
    ],
  },
]);
