<script setup lang="ts">
defineProps<{
  id: string;
  name: string;
  image: string;
  quantity: number;
  subtotal: string;
  decrease: string;
  increase: string;
  remove: string;
}>();
defineEmits<{ change: [id: string, delta: number]; remove: [id: string] }>();
</script>

<template>
  <li class="shop-line">
    <img :src="image" alt="" width="72" height="48" />
    <div class="shop-line-body">
      <strong>{{ name }}</strong>
      <span>{{ subtotal }}</span>
      <div class="shop-stepper">
        <button type="button" :aria-label="decrease + ': ' + name" @click="$emit('change', id, -1)">
          −
        </button>
        <span>{{ quantity }}</span>
        <button
          type="button"
          :aria-label="increase + ': ' + name"
          :disabled="quantity >= 99"
          @click="$emit('change', id, 1)"
        >
          +
        </button>
        <button
          type="button"
          class="shop-remove"
          :aria-label="remove + ': ' + name"
          @click="$emit('remove', id)"
        >
          {{ remove }}
        </button>
      </div>
    </div>
  </li>
</template>
