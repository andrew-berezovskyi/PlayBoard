<script setup lang="ts">
import { onUnmounted, ref } from 'vue';
import type { Product, Language } from '../../../../packages/shared/src/shop-catalog';

const props = defineProps<{
  product: Product;
  language: Language;
  category: string;
  addLabel: string;
  quantity: number;
  playLabel: string;
  price: string;
}>();
const emit = defineEmits<{ add: [id: string]; play: [game: NonNullable<Product['game']>] }>();
const added = ref(false);
let timer: ReturnType<typeof setTimeout>;
function add() {
  if (props.quantity >= 99) return;
  emit('add', props.product.id);
  added.value = true;
  clearTimeout(timer);
  timer = setTimeout(() => {
    added.value = false;
  }, 1600);
}
onUnmounted(() => clearTimeout(timer));
</script>

<template>
  <article class="shop-product">
    <div class="shop-photo">
      <img :src="product.image" alt="" width="400" height="232" loading="lazy" />
      <img
        v-if="!product.image.endsWith('.svg')"
        class="shop-photo-mark"
        src="/brand-mark.svg"
        alt=""
        width="31"
        height="31"
      />
    </div>
    <div class="shop-product-info">
      <small>{{ category }}</small>
      <h2>{{ product.name[language] }}</h2>
      <p>{{ product.description[language] }}</p>
      <div class="shop-product-actions">
        <strong>{{ price }}</strong>
        <button
          class="shop-primary shop-add"
          :class="{ 'is-added': added }"
          type="button"
          :disabled="quantity >= 99"
          @click="add"
        >
          {{ added ? (language === 'uk' ? '✓ Додано' : '✓ Added') : addLabel }}
        </button>
      </div>
      <a
        v-if="product.game"
        class="shop-play shop-play-link"
        :href="'/games/' + product.game"
        @click.prevent="$emit('play', product.game)"
        ><svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          width="15"
          height="15"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
        >
          <path d="M8 5l12 7-12 7z" />
        </svg>
        {{ playLabel }}</a
      >
    </div>
  </article>
</template>
