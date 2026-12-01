<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import ProductCard from './ProductCard.vue';
import CartItem from './CartItem.vue';
import {
  catalogSchema,
  type Category,
  type Language,
  type Product,
} from '../../../../packages/shared/src/shop-catalog';
import { api } from '../api';
import {
  normalizePhone,
  recipientPattern,
  type DeliveryCity,
  type DeliveryPage,
  type ShopOrder,
} from '../../../../packages/shared/src/shop-orders';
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
const products = ref<Product[]>([]);
const catalogLoading = ref(true);
const catalogError = ref(false);
let mounted = true;
async function loadCatalog() {
  catalogLoading.value = true;
  catalogError.value = false;
  try {
    const result = catalogSchema.parse(await api<unknown>('/shop/catalog'));
    if (!mounted) return;
    products.value = result.products;
    const ids = new Set(result.products.map((product) => product.id));
    cart.value = Object.fromEntries(Object.entries(cart.value).filter(([id]) => ids.has(id)));
  } catch {
    if (mounted) catalogError.value = true;
  } finally {
    if (mounted) catalogLoading.value = false;
  }
}
onMounted(loadCatalog);
onBeforeUnmount(() => {
  mounted = false;
});
const cart = ref(readCart());
const modal = ref<HTMLDialogElement | null>(null);
const panelHeading = ref<HTMLHeadingElement | null>(null);
const panel = ref<'cart' | 'checkout' | 'success'>('cart');
const announcement = ref('');
const recipient = ref('');
const phone = ref('');
const cityQuery = ref('');
const cityPage = ref(1);
const cities = ref<DeliveryCity[]>([]);
const moreCities = ref(false);
const city = ref('');
const pointPage = ref(1);
const pendingCity = ref(false);
const pendingPoints = ref(false);
const deliveryError = ref(false);
const branch = ref('');
const delivery = ref<DeliveryPage | null>(null);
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
const points = computed(() => delivery.value?.points ?? []);
watch([cityQuery, cityPage], ([term, page], _before, onCleanup) => {
  city.value = '';
  cities.value = [];
  moreCities.value = false;
  deliveryError.value = false;
  pendingCity.value = false;
  if (term.length < 2) return;
  pendingCity.value = true;
  let active = true;
  const timer = setTimeout(() => {
    void api<{ cities: DeliveryCity[]; more: boolean }>(
      '/shop/cities?' + new URLSearchParams({ q: term, page: String(page) }),
    )
      .then(
        (result) => {
          if (!active) return;
          cities.value = result.cities;
          moreCities.value = result.more;
        },
        () => {
          if (active) deliveryError.value = true;
        },
      )
      .finally(() => {
        if (active) pendingCity.value = false;
      });
  }, 250);
  onCleanup(() => {
    active = false;
    clearTimeout(timer);
  });
});
watch(city, () => {
  pointPage.value = 1;
});
watch([city, pointPage], ([value, page], _before, onCleanup) => {
  branch.value = '';
  delivery.value = null;
  pendingPoints.value = false;
  if (!value) return;
  deliveryError.value = false;
  pendingPoints.value = true;
  let active = true;
  void api<DeliveryPage>('/shop/pickup/' + encodeURIComponent(value) + '?page=' + page)
    .then(
      (result) => {
        if (active) delivery.value = result;
      },
      () => {
        if (active) deliveryError.value = true;
      },
    )
    .finally(() => {
      if (active) pendingPoints.value = false;
    });
  onCleanup(() => {
    active = false;
  });
});

function readCart(): Record<string, number> {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey) ?? '{}');
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    return Object.fromEntries(
      Object.entries(value)
        .flatMap(([id, quantity]) =>
          /^[a-z][a-z0-9-]{0,29}$/.test(id) &&
          Number.isInteger(quantity) &&
          typeof quantity === 'number' &&
          quantity > 0 &&
          quantity <= 99
            ? [[id, quantity] as const]
            : [],
        )
        .slice(0, 1000),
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
  const result = products.value.filter(
    (product) =>
      (category.value === 'all' || product.category === category.value) &&
      product.name[props.language].toLocaleLowerCase(props.language).includes(term),
  );
  if (sort.value === 'up') return result.sort((a, b) => a.price - b.price);
  if (sort.value === 'down') return result.sort((a, b) => b.price - a.price);
  return result;
});
const lines = computed(() =>
  products.value.flatMap((product) => {
    const quantity = cart.value[product.id];
    return quantity ? [{ product, quantity, subtotal: quantity * product.price }] : [];
  }),
);
const count = computed(() => lines.value.reduce((sum, line) => sum + line.quantity, 0));
const total = computed(() => lines.value.reduce((sum, line) => sum + line.subtotal, 0));
const shipping = computed(
  () =>
    delivery.value?.shipping ??
    cities.value.find((entry) => entry.ref === city.value)?.shipping ??
    0,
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
  const name = recipient.value.trim().replace(/\s+/g, ' ');
  const number = normalizePhone(phone.value);
  if (submitting.value || !props.signedIn || !lines.value.length) return;
  orderError.value = false;
  if (
    !recipientPattern.test(name) ||
    !number ||
    !points.value.some((point) => point.ref === branch.value)
  ) {
    orderError.value = true;
    return;
  }
  const details = {
    cityRef: city.value,
    branchRef: branch.value,
    branchPage: pointPage.value,
    recipientName: name,
    recipientPhone: number,
    items: lines.value.map(({ product, quantity }) => ({ id: product.id, quantity })),
  };
  const key = JSON.stringify(details);
  if (!attempt || attempt.key !== key) attempt = { key, id: crypto.randomUUID() };
  submitting.value = true;
  try {
    const response = await api<{
      order: ShopOrder;
      payment: { data: string; signature: string } | null;
    }>(
      '/shop/orders',
      {
        ...details,
        requestId: attempt.id,
      },
      22000,
    );
    payment.value = response.payment;
    orderNumber.value = 'PB-' + response.order.id.slice(0, 8).toUpperCase();
    orderTotal.value = response.order.subtotal + response.order.shipping;
    attempt = undefined;
  } catch {
    orderError.value = true;
    return;
  } finally {
    submitting.value = false;
  }
  cart.value = {};
  recipient.value = '';
  phone.value = '';
  cityQuery.value = '';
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
        <button
          class="shop-cart-trigger"
          type="button"
          :disabled="catalogLoading || catalogError"
          @click="openCart"
        >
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
    <p v-if="catalogLoading" class="shop-empty" role="status">{{ words.loading }}</p>
    <div v-else-if="catalogError" class="shop-empty" role="alert">
      <p>{{ words.catalogError }}</p>
      <button type="button" @click="loadCatalog">{{ words.retry }}</button>
    </div>
    <div v-else-if="visible.length" class="shop-grid">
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
          <a
            v-if="!signedIn"
            class="button primary shop-wide"
            href="/login?next=shop"
            @click.prevent="go('/login?next=shop')"
            >{{ words.signIn }}</a
          >
          <button v-else class="shop-primary shop-wide" type="button" @click="panel = 'checkout'">
            {{ words.checkout }}
          </button>
        </template>
      </template>
      <form v-else-if="panel === 'checkout'" class="shop-form" @submit.prevent="order">
        <label
          >{{ words.fullName }}
          <input
            v-model.trim="recipient"
            autocomplete="shipping name"
            minlength="3"
            maxlength="100"
            required
          />
        </label>
        <label
          >{{ words.phone }}
          <input
            v-model.trim="phone"
            type="tel"
            autocomplete="shipping tel"
            maxlength="30"
            required
          />
        </label>
        <label
          >{{ words.citySearch }}
          <input
            v-model.trim="cityQuery"
            type="search"
            maxlength="80"
            autocomplete="off"
            @input="cityPage = 1"
          />
        </label>
        <label
          >{{ words.city }}
          <select v-model="city" required :disabled="!cities.length">
            <option value="" disabled>{{ words.choose }}</option>
            <option v-for="item in cities" :key="item.ref" :value="item.ref">
              {{ item.label }}{{ item.region ? ' · ' + item.region : '' }}
            </option>
          </select>
        </label>
        <div v-if="cityPage > 1 || moreCities" class="control-row">
          <button type="button" :disabled="cityPage === 1" @click="cityPage--">
            {{ words.previous }}
          </button>
          <button type="button" :disabled="!moreCities" @click="cityPage++">
            {{ words.next }}
          </button>
        </div>
        <label
          >{{ words.branch }}
          <select v-model="branch" required :disabled="!points.length">
            <option value="" disabled>{{ words.choose }}</option>
            <option v-for="point in points" :key="point.ref" :value="point.ref">
              {{ point.label }}
            </option>
          </select>
        </label>
        <div v-if="pointPage > 1 || delivery?.more" class="control-row">
          <button type="button" :disabled="pointPage === 1" @click="pointPage--">
            {{ words.previous }}
          </button>
          <button type="button" :disabled="!delivery?.more" @click="pointPage++">
            {{ words.next }}
          </button>
        </div>
        <p v-if="pendingCity || pendingPoints" role="status">{{ words.loading }}</p>
        <p v-else-if="deliveryError" role="alert">{{ words.deliveryError }}</p>
        <p v-else-if="cityQuery.length >= 2 && !cities.length" role="status">
          {{ words.noCities }}
        </p>
        <p v-else-if="city && !points.length" role="status">{{ words.noPoints }}</p>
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
              ? 'Перевір ПІБ, номер українського телефону й пункт видачі. Якщо дані правильні, спробуй ще раз.'
              : 'Check your full name, Ukrainian phone number and pickup point. If they are correct, try again.'
          }}
        </p>
        <button class="shop-primary" type="submit" :disabled="submitting">{{ words.pay }}</button>
        <button type="button" @click="panel = 'cart'">{{ words.cart }}</button>
      </form>
      <div v-else class="shop-empty shop-confirmation">
        <p role="status">{{ orderNumber }}</p>
        <p>{{ words.grand }} · {{ price(orderTotal) }}</p>
        <form v-if="payment" action="https://www.liqpay.ua/api/3/checkout" method="post">
          <input type="hidden" name="data" :value="payment.data" />
          <input type="hidden" name="signature" :value="payment.signature" />
          <button type="submit" class="shop-primary">
            {{ language === 'uk' ? 'Оплатити через LiqPay' : 'Pay with LiqPay' }}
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
