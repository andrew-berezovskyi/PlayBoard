<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import ProductCard from './ProductCard.vue';
import CartItem from './CartItem.vue';
import {
  products,
  type Category,
  type Language,
  type Product,
} from '../../../../packages/shared/src/shop-catalog';
import { api } from '../api';
import { pickupPoints, type ShopOrder } from '../../../../packages/shared/src/shop-orders';
import { copy } from './copy';
import './shop.css';

const props = defineProps<{
  language: Language;
  signedIn: boolean;
  go: (path: string) => void;
  play: (game: NonNullable<Product['game']>) => void;
}>();
const words = computed(() => copy[props.language]);
const categories: Category[] = ['sets', 'boards', 'accessories', 'merch'];
const storageKey = 'playboard-shop-cart';
const query = ref('');
const category = ref<Category | 'all'>('all');
const sort = ref('default');
const cart = ref(readCart());
const modal = ref<HTMLDialogElement | null>(null);
const panelHeading = ref<HTMLHeadingElement | null>(null);
const panel = ref<'cart' | 'checkout' | 'success'>('cart');
const announcement = ref('');
const recipient = ref('');
const city = ref('');
const branch = ref('');
const available = ref<{ number: number; label: string }[] | null>(null);
const payment = ref<{ data: string; signature: string } | null>(null);
const orderNumber = ref('');
const orderTotal = ref(0);
const submitting = ref(false);
const orderError = ref(false);
let attempt: { key: string; id: string } | undefined;

watch(
  panel,
  () => {
    if (modal.value?.open) panelHeading.value?.focus();
  },
  { flush: 'post' },
);
const demoBranches = pickupPoints;
const points = computed(
  () =>
    available.value ??
    (demoBranches[city.value as keyof typeof demoBranches]?.branches ?? []).map((number) => ({
      number,
      label: '№ ' + number,
    })),
);
watch(city, (value, _before, onCleanup) => {
  branch.value = '';
  available.value = null;
  if (!value) return;
  let current = true;
  onCleanup(() => {
    current = false;
  });
  void api<{ connected: boolean; points: { number: number; label: string }[] }>(
    '/shop/pickup/' + value,
  )
    .then((result) => {
      if (!current || !result.connected) return;
      available.value = result.points;
      if (!result.points.some((point) => point.number === Number(branch.value))) branch.value = '';
    })
    .catch(() => {});
});

function readCart(): Record<string, number> {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey) ?? '{}');
    if (!value || typeof value !== 'object') return {};
    return Object.fromEntries(
      products.flatMap(({ id }) => {
        const quantity = value[id];
        return Number.isInteger(quantity) && quantity > 0 && quantity <= 99 ? [[id, quantity]] : [];
      }),
    );
  } catch {
    return {};
  }
}
watch(
  cart,
  (value) => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(value));
    } catch {
      /* optional persistence */
    }
  },
  { deep: true },
);

const visible = computed(() => {
  const term = query.value.trim().toLocaleLowerCase(props.language);
  const result = products.filter(
    (product) =>
      (category.value === 'all' || product.category === category.value) &&
      product.name[props.language].toLocaleLowerCase(props.language).includes(term),
  );
  if (sort.value === 'up') return result.sort((a, b) => a.price - b.price);
  if (sort.value === 'down') return result.sort((a, b) => b.price - a.price);
  return result;
});
const lines = computed(() =>
  products.flatMap((product) => {
    const quantity = cart.value[product.id];
    return quantity ? [{ product, quantity, subtotal: quantity * product.price }] : [];
  }),
);
const count = computed(() => lines.value.reduce((sum, line) => sum + line.quantity, 0));
const total = computed(() => lines.value.reduce((sum, line) => sum + line.subtotal, 0));
const shipping = computed(
  () => pickupPoints[city.value as keyof typeof pickupPoints]?.shipping ?? 0,
);
const formatter = computed(
  () =>
    new Intl.NumberFormat(props.language === 'uk' ? 'uk-UA' : 'en-UA', {
      style: 'currency',
      currency: 'UAH',
      maximumFractionDigits: 0,
    }),
);
const price = (value: number) => formatter.value.format(value);

function remove(id: string) {
  delete cart.value[id];
}
function change(id: string, delta: number) {
  const quantity = (cart.value[id] ?? 0) + delta;
  if (quantity <= 0) remove(id);
  else cart.value[id] = Math.min(quantity, 99);
}
function add(id: string) {
  const before = cart.value[id] ?? 0;
  change(id, 1);
  if (before !== cart.value[id]) announcement.value = words.value.added + ' · ' + count.value;
}
function reset() {
  query.value = '';
  category.value = 'all';
  sort.value = 'default';
}
function openCart() {
  panel.value = 'cart';
  modal.value?.showModal();
}
async function order() {
  if (
    submitting.value ||
    !lines.value.length ||
    recipient.value.trim().length < 2 ||
    !points.value.some((point) => point.number === Number(branch.value))
  )
    return;
  const random = crypto.getRandomValues(new Uint32Array(1))[0];
  orderNumber.value = 'PB-' + random.toString(16).padStart(8, '0').toUpperCase();
  orderTotal.value = total.value + shipping.value;
  orderError.value = false;
  payment.value = null;
  if (props.signedIn) {
    const details = {
      city: city.value,
      branch: Number(branch.value),
      items: lines.value.map(({ product, quantity }) => ({ id: product.id, quantity })),
    };
    const key = JSON.stringify(details);
    if (!attempt || attempt.key !== key) attempt = { key, id: crypto.randomUUID() };
    submitting.value = true;
    try {
      const response = await api<{
        order: ShopOrder;
        payment: { data: string; signature: string } | null;
      }>('/shop/orders', {
        ...details,
        requestId: attempt.id,
      });
      const { order } = response;
      payment.value = response.payment;
      orderNumber.value = 'PB-' + order.id.slice(0, 8).toUpperCase();
      orderTotal.value = order.subtotal + order.shipping;
      attempt = undefined;
    } catch {
      orderError.value = true;
      return;
    } finally {
      submitting.value = false;
    }
  }
  cart.value = {};
  recipient.value = '';
  city.value = '';
  panel.value = 'success';
}
</script>

<template>
  <div class="shop-page">
    <header class="shop-heading">
      <div>
        <h1>{{ words.title }}</h1>
      </div>
      <div class="shop-head-actions">
        <a
          v-if="signedIn"
          class="button secondary"
          href="/shop/orders"
          @click.prevent="go('/shop/orders')"
          >{{ language === 'uk' ? 'Мої замовлення' : 'My orders' }}</a
        >
        <button class="shop-cart-trigger" type="button" @click="openCart">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            width="20"
            height="20"
            fill="none"
            stroke="currentColor"
            stroke-width="1.7"
          >
            <path d="M3 5h2l2.4 10h11.1l2-7H6" />
            <circle cx="9" cy="19" r="1" />
            <circle cx="18" cy="19" r="1" />
          </svg>
          {{ words.cart }} <span>{{ count }}</span>
        </button>
      </div>
    </header>
    <div class="shop-toolbar">
      <label>{{ words.search }}<input v-model="query" type="search" /></label>
      <label
        >{{ words.category
        }}<select v-model="category">
          <option value="all">{{ words.all }}</option>
          <option v-for="item in categories" :key="item" :value="item">{{ words[item] }}</option>
        </select></label
      >
      <label
        >{{ words.sort
        }}<select v-model="sort">
          <option value="default">{{ words.featured }}</option>
          <option value="up">{{ words.up }}</option>
          <option value="down">{{ words.down }}</option>
        </select></label
      >
    </div>
    <p class="sr-only" role="status">{{ announcement }}</p>
    <div v-if="visible.length" class="shop-grid">
      <ProductCard
        v-for="item in visible"
        :key="item.id"
        :product="item"
        :language="language"
        :category="words[item.category]"
        :add-label="words.add"
        :quantity="cart[item.id] ?? 0"
        :play-label="words.play"
        :price="price(item.price)"
        @add="add"
        @play="play"
      />
    </div>
    <div v-else class="shop-empty">
      <h2>{{ words.notFound }}</h2>
      <button type="button" @click="reset">{{ words.reset }}</button>
    </div>
    <dialog ref="modal" class="shop-dialog" aria-labelledby="shop-dialog-title">
      <header class="shop-dialog-head">
        <h2 id="shop-dialog-title" ref="panelHeading" tabindex="-1">
          {{ panel === 'cart' ? words.cart : panel === 'checkout' ? words.checkout : words.order }}
        </h2>
        <button type="button" :aria-label="words.close" @click="modal?.close()">×</button>
      </header>
      <template v-if="panel === 'cart'">
        <div v-if="!lines.length" class="shop-empty">{{ words.empty }}</div>
        <template v-else>
          <ul class="shop-lines">
            <CartItem
              v-for="line in lines"
              :key="line.product.id"
              :id="line.product.id"
              :name="line.product.name[language]"
              :image="line.product.image"
              :quantity="line.quantity"
              :subtotal="price(line.subtotal)"
              :decrease="words.decrease"
              :increase="words.increase"
              :remove="words.remove"
              @change="change"
              @remove="remove"
            />
          </ul>
          <div class="shop-total">
            <span>{{ words.total }}</span
            ><strong>{{ price(total) }}</strong>
          </div>
          <button class="shop-primary shop-wide" type="button" @click="panel = 'checkout'">
            {{ words.checkout }}
          </button>
        </template>
      </template>
      <form v-else-if="panel === 'checkout'" class="shop-form" @submit.prevent="order">
        <p class="shop-demo">{{ words.demo }}</p>
        <label
          >{{ words.fullName
          }}<input
            v-model.trim="recipient"
            type="text"
            :placeholder="words.demoName"
            autocomplete="off"
            minlength="2"
            maxlength="80"
            required
        /></label>
        <label
          >{{ words.city
          }}<select v-model="city" required>
            <option value="" disabled>{{ words.choose }}</option>
            <option v-for="(item, key) in demoBranches" :key="key" :value="key">
              {{ item.name[language] }}
            </option>
          </select></label
        >
        <label
          >{{ words.branch
          }}<select v-model="branch" required :disabled="!city">
            <option value="" disabled>{{ words.choose }}</option>
            <option v-for="point in points" :key="point.number" :value="String(point.number)">
              {{ point.label }}
            </option>
          </select></label
        >
        <div class="shop-total">
          <span>{{ words.delivery }}</span
          ><span>{{ city ? price(shipping) : '—' }}</span>
        </div>
        <div class="shop-total">
          <span>{{ words.grand }}</span
          ><strong>{{ price(total + (city ? shipping : 0)) }}</strong>
        </div>
        <p v-if="orderError" role="alert">
          {{
            language === 'uk'
              ? 'Замовлення не збережено. Спробуй ще раз.'
              : 'The order could not be saved. Try again.'
          }}
        </p>
        <button class="shop-primary" type="submit" :disabled="submitting">{{ words.pay }}</button>
        <button type="button" @click="panel = 'cart'">{{ words.cart }}</button>
      </form>
      <div v-else class="shop-empty">
        <p role="status">{{ orderNumber }}</p>
        <p>{{ words.grand }} · {{ price(orderTotal) }}</p>
        <form v-if="payment" action="https://www.liqpay.ua/api/3/checkout" method="post">
          <input type="hidden" name="data" :value="payment.data" />
          <input type="hidden" name="signature" :value="payment.signature" />
          <button type="submit" class="shop-primary">
            {{ language === 'uk' ? 'Тестова оплата LiqPay' : 'LiqPay test payment' }}
          </button>
        </form>
        <a
          v-if="signedIn"
          class="button secondary"
          href="/shop/orders"
          @click.prevent="go('/shop/orders')"
          >{{ language === 'uk' ? 'Мої замовлення' : 'My orders' }}</a
        >
        <button type="button" @click="modal?.close()">{{ words.back }}</button>
      </div>
    </dialog>
  </div>
</template>
