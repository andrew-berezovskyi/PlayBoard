<script setup lang="ts">
import type { Product, Language } from './catalog';

defineProps<{
  product: Product;
  language: Language;
  category: string;
  addLabel: string;
  playLabel: string;
  price: string;
}>();
defineEmits<{ add: [id: string]; play: [game: NonNullable<Product['game']>] }>();
</script>

<template>
  <article class="shop-product">
    <img :src="product.image" alt="" width="400" height="232" loading="lazy" />
    <div class="shop-product-info">
      <small>{{ category }}</small>
      <h2>{{ product.name[language] }}</h2>
      <p>{{ product.description[language] }}</p>
      <div class="shop-product-actions">
        <strong>{{ price }}</strong>
        <button class="shop-primary" type="button" @click="$emit('add', product.id)">
          {{ addLabel }}
        </button>
      </div>
      <a
        v-if="product.game"
        class="shop-play"
        :href="'/games/' + product.game"
        @click.prevent="$emit('play', product.game)"
        >{{ playLabel }} ↗</a
      >
    </div>
  </article>
</template>
