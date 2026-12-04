import { useEffect } from "react";
import { useLocation, matchPath } from "react-router-dom";
const pages = {
  "/": ["Personalised Gifts", "Discover personalised gifts, engraved keepsakes and thoughtful presents from GiftAimers."],
  "/shop": ["Shop Gifts", "Browse personalised gifts and find your favourite by category, price or occasion."],
  "/cart": ["Your Cart", "Review your personalised gifts and quantities before checkout."],
  "/checkout": ["Checkout", "Enter your delivery details and review your GiftAimers order."],
  "/signin": ["Sign In", "Sign in to your GiftAimers account to place orders and view your purchases."],
  "/signup": ["Create an Account", "Create your GiftAimers account for personalised gifting and order tracking."],
  "/account": ["Your Account", "Manage your GiftAimers account and view your orders."],
  "/track-order": ["Track Your Order", "Check the latest status of your GiftAimers order using your order number."],
};
export function setPageMetadata(title, description) {
  document.title = `${title} | GiftAimers`;
  document.querySelector('meta[name="description"]').setAttribute("content", description);
}
export default function PageMetadata() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    const product = matchPath("/product/:slug", pathname);
    const success = matchPath("/order-success/:orderNumber", pathname);
    const admin = pathname === "/admin" || pathname.startsWith("/admin/");
    const adminPage = [
      ["/admin", "Dashboard"], ["/admin/login", "Sign In"], ["/admin/products", "Products"],
      ["/admin/products/new", "Add Product"], ["/admin/products/:id/edit", "Edit Product"],
      ["/admin/orders", "Orders"], ["/admin/orders/:id", "Order Details"],
      ["/admin/customers/:id", "Customer Details"], ["/admin/shipping-quotes", "Courier Quotes"],
    ].find(([path]) => matchPath(path, pathname))?.[1];
    const entry = pages[pathname] || (product ? ["Personalised Gift", "Explore this personalised gift and choose your customisation options."] : success ? ["Order Confirmation", "View your GiftAimers order confirmation and track delivery progress."] : adminPage ? [`${adminPage} ? Admin`, "Manage GiftAimers products, orders and courier quotes."] : ["Page Not Found", "This page could not be found. Explore GiftAimers gifts or return home."]);
    setPageMetadata(...entry);
    let robots = document.querySelector('meta[name="robots"]');
    if (!robots) { robots = document.createElement("meta"); robots.name = "robots"; document.head.appendChild(robots); }
    robots.content = admin || success || !pages[pathname] && !product || ["/cart", "/checkout", "/account"].includes(pathname) ? "noindex, nofollow" : "index, follow";
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
    else window.scrollTo(0, 0);
  }, [pathname, hash]);
  return null;
}
