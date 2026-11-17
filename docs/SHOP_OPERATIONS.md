# Playboard shop operations

The shop is a practice checkout. Signed-in order records keep the cart, total, recipient full name, normalized Ukrainian phone number, and pickup selection. Guests can browse and keep their cart, and sign in to place an order. Customers can find orders under Shop → My orders. A verified account receives an order confirmation by email through the configured mail provider.

## Order administration

Set the server-only environment variable `SHOP_ADMIN_EMAILS` to a comma-separated list of verified Playboard account email addresses. An empty list disables administrative access. The allowlist is checked on the server for every request. After signing in, open Shop → My orders → Manage orders.

An administrator may move an order from Received to Processing, then Completed, or cancel it before completion. The update and audit event are recorded together. The storefront recomputes the subtotal from its catalog and validates the selected pickup point before writing a record. Retrying the same submission reuses the existing record.

## External services

Set `LIQPAY_PUBLIC_KEY` and `LIQPAY_PRIVATE_KEY` in the server environment. Checkout requires both keys to have the `sandbox_` prefix. Signed-in shoppers can open the hosted checkout from checkout confirmation or My orders. LiqPay sends a signed callback to `/api/shop/payment/callback`. The server checks the signature, merchant, status, amount, currency and order ID before updating PostgreSQL. A replay of an accepted callback is harmless. The order list also reconciles pending payments through authenticated server-to-server requests, with a one-minute interval per order. The payment status stays separate from order handling.

Set `NOVA_POSHTA_API_KEY` in the server environment to search the carrier's nationwide settlement directory. Search results and pickup points support pagination. The server verifies the selected pickup point and keeps its reference and label in the order. Delivery prices are illustrative. The API integration only looks up locations. Real shipments, tracking numbers, and carrier billing require separate integration.

Recipient details are returned only by the administrator endpoint. Administrators can filter the list by status and order number and return to their personal orders or the storefront. Existing orders without recipient fields remain readable.

- [LiqPay test documentation](https://www.liqpay.ua/doc/api/testing)
- [Nova Posta API integration](https://novaposhta.ua/for-business/cooperation/integration/)
- [Photo credits](../apps/web/public/shop/photo-credits.txt)
