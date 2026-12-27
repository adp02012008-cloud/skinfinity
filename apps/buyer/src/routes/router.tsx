import { RouteErrorBoundary } from '@marketplace/ui';
import { lazy } from 'react';
import { createBrowserRouter } from 'react-router-dom';
import { BuyerLayout } from '../layouts/BuyerLayout';
import { HomePage } from '../pages/Pages';
import { LazyPage, ProtectedBuyerRoute } from './RouteGuards';

const BuyerLoginPage = lazy(() => import('../pages/AuthPages').then((m) => ({ default: m.BuyerLoginPage })));
const BuyerRegisterPage = lazy(() => import('../pages/AuthPages').then((m) => ({ default: m.BuyerRegisterPage })));
const BuyerAccountHomePage = lazy(() => import('../pages/AccountPages').then((m) => ({ default: m.BuyerAccountHomePage })));
const BuyerProfilePage = lazy(() => import('../pages/AccountPages').then((m) => ({ default: m.BuyerProfilePage })));
const BuyerAddressesPage = lazy(() => import('../pages/AccountPages').then((m) => ({ default: m.BuyerAddressesPage })));
const BuyerSecurityPage = lazy(() => import('../pages/AccountPages').then((m) => ({ default: m.BuyerSecurityPage })));
const BuyerSessionsPage = lazy(() => import('../pages/AccountPages').then((m) => ({ default: m.BuyerSessionsPage })));
const BrandsPage = lazy(() => import('../pages/CataloguePages').then((m) => ({ default: m.BrandsPage })));
const CatalogueSectionPage = lazy(() => import('../pages/CataloguePages').then((m) => ({ default: m.CatalogueSectionPage })));
const CategoriesPage = lazy(() => import('../pages/CataloguePages').then((m) => ({ default: m.CategoriesPage })));
const InfoPolicyPage = lazy(() => import('../pages/CataloguePages').then((m) => ({ default: m.InfoPolicyPage })));
const ProductDetailPage = lazy(() => import('../pages/CataloguePages').then((m) => ({ default: m.ProductDetailPage })));
const ProductsPage = lazy(() => import('../pages/CataloguePages').then((m) => ({ default: m.ProductsPage })));
const SearchPage = lazy(() => import('../pages/CataloguePages').then((m) => ({ default: m.SearchPage })));
const WishlistPage = lazy(() => import('../pages/CataloguePages').then((m) => ({ default: m.WishlistPage })));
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

export const router = createBrowserRouter([
  {
    path: '/',
    element: <RouteErrorBoundary><BuyerLayout /></RouteErrorBoundary>,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'products', element: <LazyPage><ProductsPage /></LazyPage> },
      { path: 'product/:slug', element: <LazyPage><ProductDetailPage /></LazyPage> },
      { path: 'categories', element: <LazyPage><CategoriesPage /></LazyPage> },
      { path: 'category/:slug', element: <LazyPage><ProductsPage title="Category" description="Products in this category." /></LazyPage> },
      { path: 'brands', element: <LazyPage><BrandsPage /></LazyPage> },
      { path: 'brand/:slug', element: <LazyPage><ProductsPage title="Brand" description="Eligible products from this brand." /></LazyPage> },
      { path: 'search', element: <LazyPage><SearchPage /></LazyPage> },
      { path: 'offers', element: <LazyPage><CatalogueSectionPage title="Offers & Promotions" description="Active deals and promotions across Sk infinity." emptyTitle="No active promotions right now" emptyDescription="Check back soon for new offers." /></LazyPage> },
      { path: 'store/:sellerSlug', element: <LazyPage><ProductsPage title="Seller Storefront" description="Approved products from this seller." /></LazyPage> },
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
      { path: 'wishlist', element: <ProtectedBuyerRoute><WishlistPage /></ProtectedBuyerRoute> },
      { path: 'account', element: <ProtectedBuyerRoute><BuyerAccountHomePage /></ProtectedBuyerRoute> },
      { path: 'account/profile', element: <ProtectedBuyerRoute><BuyerProfilePage /></ProtectedBuyerRoute> },
      { path: 'account/addresses', element: <ProtectedBuyerRoute><BuyerAddressesPage /></ProtectedBuyerRoute> },
      { path: 'account/security', element: <ProtectedBuyerRoute><BuyerSecurityPage /></ProtectedBuyerRoute> },
      { path: 'account/sessions', element: <ProtectedBuyerRoute><BuyerSessionsPage /></ProtectedBuyerRoute> },
      { path: 'notifications', element: <ProtectedBuyerRoute><BuyerNotificationsPage /></ProtectedBuyerRoute> },
      { path: 'account/notifications', element: <ProtectedBuyerRoute><BuyerNotificationsPage /></ProtectedBuyerRoute> },
      { path: 'about', element: <LazyPage><InfoPolicyPage title="About Sk infinity" summary="Sk infinity is a multi-vendor e-commerce marketplace connecting independent sellers with customers across India." /></LazyPage> },
      { path: 'contact', element: <LazyPage><InfoPolicyPage title="Contact Us" summary="Official customer support contact details will be added prior to commercial launch." /></LazyPage> },
      { path: 'help', element: <LazyPage><InfoPolicyPage title="Help Centre" summary="Guidance on browsing products, managing your account, and seller-managed delivery." /></LazyPage> },
      { path: 'faq', element: <LazyPage><InfoPolicyPage title="Frequently Asked Questions" summary="Common questions regarding accounts, wishlist, orders, and returns." /></LazyPage> },
      { path: 'privacy-policy', element: <LazyPage><InfoPolicyPage title="Privacy Policy" summary="Draft privacy policy outline covering account data, addresses, and uploaded files." /></LazyPage> },
      { path: 'terms-and-conditions', element: <LazyPage><InfoPolicyPage title="Terms & Conditions" summary="Draft terms of use for buyers browsing and purchasing on Sk infinity." /></LazyPage> },
      { path: 'shipping-policy', element: <LazyPage><InfoPolicyPage title="Shipping Policy" summary="Sellers manage their own deliveries and configure serviceable PIN codes and shipping charges." /></LazyPage> },
      { path: 'return-refund-policy', element: <LazyPage><InfoPolicyPage title="Return & Refund Policy" summary="Item-level returns and refunds are supported for delivered orders within the configured return window." /></LazyPage> },
    ],
  },
]);
