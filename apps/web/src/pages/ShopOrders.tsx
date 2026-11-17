import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { api } from '../api';
import {
  transitions,
  pickupPoints,
  type ShopOrder,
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

export default function ShopOrders({ admin = false }: { admin?: boolean }) {
  const { i18n, t } = useTranslation();
  const lang = i18n.language === 'uk' ? 'uk' : 'en';
  const uk = lang === 'uk';
  const [orders, setOrders] = useState<ShopOrder[] | null>(null);
  const [allowed, setAllowed] = useState(false);
  const [error, setError] = useState(false);
  const [updateError, setUpdateError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const path = admin ? '/shop/admin/orders' : '/shop/orders';
  useEffect(() => {
    let cancelled = false;
    void api<{ orders: ShopOrder[]; admin?: boolean }>(path).then(
      (result) => {
        if (cancelled) return;
        setOrders(result.orders);
        setAllowed(!!result.admin);
        setError(false);
      },
      () => {
        if (cancelled) return;
        setOrders(null);
        setAllowed(false);
        setError(true);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [path, revision]);
  function refresh() {
    setUpdateError(false);
    setRevision((value) => value + 1);
  }
  async function checkPayment(id: string) {
    setBusy(true);
    setUpdateError(false);
    try {
      await api('/shop/payment/status', { id });
      refresh();
    } catch {
      setUpdateError(true);
    } finally {
      setBusy(false);
    }
  }
  const money = new Intl.NumberFormat(uk ? 'uk-UA' : 'en-UA', {
    style: 'currency',
    currency: 'UAH',
    maximumFractionDigits: 0,
  });
  async function update(order: ShopOrder, status: ShopStatus) {
    setBusy(true);
    setUpdateError(false);
    try {
      await api('/shop/admin/status', { id: order.id, before: order.status, status });
    } catch {
      setUpdateError(true);
    } finally {
      setRevision((value) => value + 1);
      setBusy(false);
    }
  }
  return (
    <section className="shop-document">
      <Link className="text-link" to="/shop">
        {uk ? 'Магазин' : 'Shop'}
      </Link>
      <h1>
        {admin
          ? uk
            ? 'Керування замовленнями'
            : 'Manage orders'
          : uk
            ? 'Мої замовлення'
            : 'My orders'}
      </h1>
      {allowed && (
        <Link className="button secondary" to="/shop/manage">
          {uk ? 'Керування замовленнями' : 'Manage orders'}
        </Link>
      )}
      <button className="button secondary" onClick={refresh}>
        {uk ? 'Оновити статуси' : 'Refresh statuses'}
      </button>
      {(error || updateError) && (
        <p role="alert">
          {uk
            ? 'Не вдалося отримати або оновити замовлення.'
            : 'The orders could not be loaded or updated.'}{' '}
        </p>
      )}
      {!error && !orders && <p role="status">{t('common.loading')}</p>}
      {orders?.length === 0 && <p>{uk ? 'Ще немає замовлень.' : 'No orders yet.'}</p>}
      {orders?.map((order) => (
        <article key={order.id} className="shop-order-entry">
          <h2>PB-{order.id.slice(0, 8).toUpperCase()}</h2>
          <p>
            {statuses[lang][order.status]} · {new Date(order.created_at).toLocaleDateString(lang)} ·{' '}
            {pickupPoints[order.city].name[lang]} № {order.branch}
          </p>
          <ul>
            {order.items.map((item) => (
              <li key={item.id}>
                {item.name[lang]} × {item.quantity}
              </li>
            ))}
          </ul>
          <strong>{money.format(order.subtotal + order.shipping)}</strong>
          {order.payment_status === 'verified' && (
            <p>{uk ? 'Тестову оплату підтверджено' : 'Test payment verified'}</p>
          )}
          {!admin && order.payment_status === 'pending' && (
            <p>
              <button
                className="button secondary"
                disabled={busy}
                onClick={() => void checkPayment(order.id)}
              >
                {uk ? 'Перевірити тестову оплату' : 'Check test payment'}
              </button>
            </p>
          )}
          {admin && (
            <div className="shop-order-controls">
              {transitions[order.status].map((status) => (
                <button
                  key={status}
                  className="button secondary"
                  disabled={busy}
                  onClick={() => void update(order, status)}
                >
                  {statuses[lang][status]}
                </button>
              ))}
            </div>
          )}
        </article>
      ))}
    </section>
  );
}
