import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { api, ApiError } from '../api';
import {
  pickupPoints,
  shopStatuses,
  transitions,
  type ManagedShopOrder,
  type ShopStatus,
} from '../../../../packages/shared/src/shop-orders';

const statuses = {
  uk: {
    received: 'Отримано',
    processing: 'В обробці',
    completed: 'Завершено',
    cancelled: 'Скасовано',
  },
  en: {
    received: 'Received',
    processing: 'Processing',
    completed: 'Completed',
    cancelled: 'Cancelled',
  },
};

type Payment = { data: string; signature: string };
const orderNumber = (id: string) => 'PB-' + id.slice(0, 8).toUpperCase();

export default function ShopOrders({ admin = false }: { admin?: boolean }) {
  const { i18n, t } = useTranslation();
  const lang = i18n.language === 'uk' ? 'uk' : 'en';
  const uk = lang === 'uk';
  const [orders, setOrders] = useState<ManagedShopOrder[] | null>(null);
  const [allowed, setAllowed] = useState(false);
  const [error, setError] = useState('');
  const [updateError, setUpdateError] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [status, setStatus] = useState<ShopStatus | ''>('');
  const [search, setSearch] = useState('');
  const [payment, setPayment] = useState<Payment | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const path = admin ? '/shop/admin/orders' : '/shop/orders';
  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const result = await api<{ orders: ManagedShopOrder[]; admin?: boolean }>(path);
        if (!active) return;
        setOrders(result.orders);
        setAllowed(Boolean(result.admin));
        setError('');
        if (
          admin ||
          result.orders.some(
            (order) => order.payment_status === 'pending' && order.status !== 'cancelled',
          )
        )
          timer = setTimeout(() => {
            if (active) void load();
          }, 10000);
      } catch (cause) {
        if (!active) return;
        const code = cause instanceof ApiError ? cause.code : 'UNKNOWN';
        setError(code);
        if (code !== 'UNAUTHORIZED' && code !== 'FORBIDDEN')
          timer = setTimeout(() => {
            if (active) void load();
          }, 10000);
      }
    }
    void load();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [path, revision, admin]);
  useEffect(() => {
    if (payment) form.current?.requestSubmit();
  }, [payment]);
  function refresh() {
    setUpdateError(false);
    setRevision((value) => value + 1);
  }
  async function act(order: ManagedShopOrder, next?: ShopStatus) {
    setBusy(order.id);
    setUpdateError(false);
    try {
      if (next)
        await api('/shop/admin/status', { id: order.id, before: order.status, status: next });
      else {
        const result = await api<{ payment: Payment | null }>('/shop/payment/checkout', {
          id: order.id,
        });
        if (result.payment) setPayment(result.payment);
      }
      refresh();
    } catch {
      setUpdateError(true);
    } finally {
      setBusy(null);
    }
  }
  const money = new Intl.NumberFormat(uk ? 'uk-UA' : 'en-UA', {
    style: 'currency',
    currency: 'UAH',
    maximumFractionDigits: 0,
  });
  const filtered = orders?.filter(
    (order) =>
      (!status || order.status === status) &&
      orderNumber(order.id).toLowerCase().includes(search.trim().toLowerCase()),
  );
  return (
    <section className="shop-document shop-orders">
      <nav
        className="control-row shop-order-nav"
        aria-label={uk ? 'Навігація магазину' : 'Shop navigation'}
      >
        <Link className="button secondary" to="/shop">
          {uk ? 'До магазину' : 'Back to shop'}
        </Link>
        {admin && (
          <Link className="button secondary" to="/shop/orders">
            {uk ? 'Мої замовлення' : 'My orders'}
          </Link>
        )}
        {!admin && allowed && (
          <Link className="button secondary" to="/shop/manage">
            {uk ? 'Керувати замовленнями' : 'Manage orders'}
          </Link>
        )}
      </nav>
      <h1>
        {admin
          ? uk
            ? 'Керування замовленнями'
            : 'Manage orders'
          : uk
            ? 'Мої замовлення'
            : 'My orders'}
      </h1>
      {admin && orders && (
        <div className="shop-order-filters">
          <label>
            {uk ? 'Номер замовлення' : 'Order number'}
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          <label htmlFor="shop-order-status-filter">
            {uk ? 'Статус' : 'Status'}
            <select
              id="shop-order-status-filter"
              aria-label={uk ? 'Статус' : 'Status'}
              value={status}
              onChange={(event) => setStatus(event.target.value as ShopStatus | '')}
            >
              <option value="">{uk ? 'Усі статуси' : 'All statuses'}</option>
              {shopStatuses.map((key) => (
                <option key={key} value={key}>
                  {statuses[lang][key]}
                </option>
              ))}
            </select>
          </label>
          <button className="button secondary" onClick={refresh}>
            {uk ? 'Оновити список' : 'Refresh list'}
          </button>
        </div>
      )}
      {error && (
        <p role="alert">
          {error === 'FORBIDDEN'
            ? uk
              ? 'Цей розділ доступний адміністраторам магазину.'
              : 'This section is available to shop administrators.'
            : error === 'UNAUTHORIZED'
              ? uk
                ? 'Увійди, щоб переглянути замовлення.'
                : 'Sign in to view orders.'
              : uk
                ? 'Не вдалося завантажити замовлення.'
                : 'Unable to load orders.'}
        </p>
      )}
      {error === 'UNAUTHORIZED' && (
        <Link className="button primary" to="/login?next=shop">
          {t('auth.login')}
        </Link>
      )}
      {error && error !== 'UNAUTHORIZED' && error !== 'FORBIDDEN' && (
        <button className="button secondary" onClick={refresh}>
          {uk ? 'Спробувати ще раз' : 'Try again'}
        </button>
      )}
      {updateError && (
        <p role="alert">
          {uk
            ? 'Не вдалося оновити замовлення. Спробуй ще раз.'
            : 'Unable to update the order. Try again.'}
        </p>
      )}
      {!error && !orders && <p role="status">{t('common.loading')}</p>}
      {filtered?.length === 0 && <p>{uk ? 'Замовлень не знайдено.' : 'No orders found.'}</p>}
      {payment && (
        <form ref={form} action="https://www.liqpay.ua/api/3/checkout" method="post" hidden>
          <input type="hidden" name="data" value={payment.data} readOnly />
          <input type="hidden" name="signature" value={payment.signature} readOnly />
        </form>
      )}
      {filtered?.map((order) => {
        const legacyCity = Object.hasOwn(pickupPoints, order.city)
          ? pickupPoints[order.city as keyof typeof pickupPoints].name[lang]
          : order.city;
        const details = order.branch_label ?? (uk ? 'відділення № ' : 'branch No. ') + order.branch;
        const pending = order.payment_status === 'pending' && order.status !== 'cancelled';
        return (
          <article key={order.id} className="shop-order-entry">
            <header className="shop-order-header">
              <div>
                <h2>{orderNumber(order.id)}</h2>
                <time dateTime={order.created_at}>
                  {new Date(order.created_at).toLocaleDateString(lang)}
                </time>
              </div>
              <span className="shop-status">{statuses[lang][order.status]}</span>
              <strong>{money.format(order.subtotal + order.shipping)}</strong>
            </header>
            <p>
              {legacyCity} · {details}
            </p>
            <ul>
              {order.items.map((item) => (
                <li key={item.id}>
                  {item.name[lang]} × {item.quantity}
                </li>
              ))}
            </ul>
            {order.payment_status === 'verified' && (
              <p className="shop-pay-status">{uk ? 'Оплачено через LiqPay' : 'Paid with LiqPay'}</p>
            )}
            {pending && (
              <p className="shop-pay-status">{uk ? 'Очікує оплати' : 'Awaiting payment'}</p>
            )}
            {!admin && pending && (
              <button
                className="button secondary"
                disabled={busy !== null}
                onClick={() => void act(order)}
              >
                {uk ? 'Оплатити через LiqPay' : 'Pay with LiqPay'}
              </button>
            )}
            {admin && (
              <>
                {(order.recipient_name || order.recipient_phone) && (
                  <details className="shop-order-contact">
                    <summary>{uk ? 'Дані отримувача' : 'Recipient details'}</summary>
                    <p>
                      {order.recipient_name} · {order.recipient_phone}
                    </p>
                  </details>
                )}
                <div className="control-row shop-order-controls">
                  {transitions[order.status].map((next) => (
                    <button
                      key={next}
                      className="button secondary"
                      disabled={busy !== null}
                      onClick={() => void act(order, next)}
                    >
                      {next === 'processing'
                        ? uk
                          ? 'Взяти в обробку'
                          : 'Start processing'
                        : next === 'completed'
                          ? uk
                            ? 'Завершити'
                            : 'Complete order'
                          : uk
                            ? 'Скасувати'
                            : 'Cancel order'}
                    </button>
                  ))}
                </div>
              </>
            )}
          </article>
        );
      })}
    </section>
  );
}
