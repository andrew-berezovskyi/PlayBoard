# Playboard shop operations

The shop is a practice checkout. Its city and pickup-point list is illustrative. Enter sample names, as the checkout does not need a real recipient. Order records keep the cart, total and pickup selection for signed-in shoppers. Guest checkout stays in the current browser session. Customers can find signed-in orders under Shop → My orders.

## Order administration

Set the server-only environment variable `SHOP_ADMIN_EMAILS` to a comma-separated list of verified Playboard account email addresses. An empty list disables administrative access. The allowlist is checked on the server for every request. After signing in, open Shop → My orders → Manage orders.

An administrator may move an order from Received to Processing, then Completed, or cancel it before completion. The update and audit event are recorded together. The storefront recomputes the subtotal from its catalog and validates the selected pickup point before writing a record. Retrying the same submission reuses the existing record.

## External services

Automated payment and delivery are future integrations. LiqPay sandbox uses merchant test keys and does not charge test cards. Store test keys only in the server environment. Verify provider callbacks and compare amount, currency and order ID before marking a payment as accepted. Keep payment state separate from order handling.

Nova Posta offers a free API key in its cabinet. Start with address and pickup-point lookup and keep sample orders separate from any shipment-creation endpoints. Live shipping uses the carrier's rates.

- [LiqPay test documentation](https://www.liqpay.ua/doc/api/testing)
- [Nova Posta API integration](https://novaposhta.ua/for-business/cooperation/integration/)
- [Photo credits](../apps/web/public/shop/photo-credits.txt)
