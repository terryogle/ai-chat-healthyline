<script setup lang="ts">
import { hasDiscount, mainPrice } from '../utils/deals';
import type { Deal } from '../utils/deals';
import DealImage from './DealImage.vue';

/**
 * One row of the Deals tab: picture, name, line and prices.
 * The row itself is the link to the product page when the deal has one.
 * (Its styles live in DealsList.vue, next to the styles of the list.)
 */
defineProps<{ deal: Deal }>();

function linkAttrs(deal: Deal): Record<string, string> {
  return deal.link ? { href: deal.link, target: '_blank', rel: 'noopener noreferrer' } : {};
}

function priceLabel(deal: Deal): string {
  const price = mainPrice(deal);
  if (!price) return '';
  return hasDiscount(deal) ? `Sale price ${price}, regular price ${deal.regularPrice}` : `Price ${price}`;
}
</script>

<template>
  <component
    :is="deal.link ? 'a' : 'div'"
    class="tt-deal-row"
    :class="{ 'is-link': !!deal.link }"
    v-bind="linkAttrs(deal)"
  >
    <DealImage class="tt-deal-row-thumb" :src="deal.image" :width="160" />

    <span class="tt-deal-row-text">
      <span class="tt-deal-row-title">{{ deal.name }}</span>
      <span v-if="deal.description" class="tt-deal-row-desc">{{ deal.description }}</span>
    </span>

    <span v-if="mainPrice(deal)" class="tt-deal-row-prices" role="group" :aria-label="priceLabel(deal)">
      <span class="tt-deal-price" aria-hidden="true">{{ mainPrice(deal) }}</span>
      <span v-if="hasDiscount(deal)" class="tt-deal-old-price" aria-hidden="true">{{ deal.regularPrice }}</span>
    </span>
  </component>
</template>
