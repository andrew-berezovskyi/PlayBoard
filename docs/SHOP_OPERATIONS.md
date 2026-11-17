# Playboard shop operations

The shop is a practice checkout. Order records keep the cart, total and pickup selection for signed-in shoppers. Guest checkout stays in the current browser session. Customers can find signed-in orders under Shop → My orders. A verified account receives an order confirmation by email through the configured mail provider.

## Order administration

Set the server-only environment variable `SHOP_ADMIN_EMAILS` to a comma-separated list of verified Playboard account email addresses. An empty list disables administrative access. The allowlist is checked on the server for every request. After signing in, open Shop → My orders → Manage orders.

An administrator may move an order from Received to Processing, then Completed, or cancel it before completion. The update and audit event are recorded together. The storefront recomputes the subtotal from its catalog and validates the selected pickup point before writing a record. Retrying the same submission reuses the existing record.

## External services

Set `LIQPAY_PUBLIC_KEY` and `LIQPAY_PRIVATE_KEY` in the server environment. Checkout requires both keys to have the `sandbox_` prefix. Signed-in shoppers can open the hosted checkout and verify the result in My orders. The server checks the sandbox status, merchant key, amount, currency and order ID with LiqPay. The test payment status stays separate from order handling.

Set `NOVA_POSHTA_API_KEY` in the server environment to use the carrier's pickup-point directory for Kyiv, Lviv, and Dnipro. The catalog uses sample points when the key is absent. Delivery prices are illustrative. The API integration only looks up locations. Real shipments, tracking numbers, and carrier billing require separate integration.

- [LiqPay test documentation](https://www.liqpay.ua/doc/api/testing)
- [Nova Posta API integration](https://novaposhta.ua/for-business/cooperation/integration/)
- [Photo credits](../apps/web/public/shop/photo-credits.txt)
