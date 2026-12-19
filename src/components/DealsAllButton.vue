<script setup lang="ts">
import { computed } from 'vue';
import { useDeals } from '../composables/useDeals';

/**
 * The one button under the sale blocks of the Home view, shown while the
 * holiday deals are live: "View all Holiday Deals". It opens the tab: one feed
 * of everything on sale, which starts with the holiday deals and goes on with
 * the boxes (OffersFeed.vue).
 *
 * It names the holiday deals, so it is drawn in their green and stands on the
 * white of the panel, under the grey band of the boxes and not on it. While it
 * is shown the block of the boxes has no button of its own (`more` of
 * DealsCarousel.vue).
 */
const { holidayTitle } = useDeals();

const emit = defineEmits<{
  (e: 'open'): void;
}>();

const label = computed<string>(() => `View all ${holidayTitle.value}`);
</script>

<template>
  <button type="button" class="tt-deals-home-all" @click="emit('open')">
    <span class="tt-deals-home-all-label">{{ label }}</span>
    <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <polyline points="6 9 12 15 18 9" />
    </svg>
  </button>
</template>

<style lang="scss">
/* the green of the holiday deals (DealsCarousel.vue, OfferCard.vue) */
$holiday-accent: #255457;

/* The shape of the button of a block ("View all boxes", DealsCarousel.vue).
   The blocks of the Home view stand 16px apart: the button is kept a little
   nearer to the sale above it than to the section under it. */
.tt-chat-home-view .tt-deals-home-all {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  flex-shrink: 0;
  width: 100%;
  min-width: 0;
  min-height: 0;
  margin: -4px 0 4px;
  padding: 9px 14px;
  background: #ffffff;
  border: 1px solid #bdd2d3;
  border-radius: 12px;
  box-shadow: none;
  box-sizing: border-box;
  appearance: none;
  color: $holiday-accent;
  font-family: inherit;
  font-size: 13px;
  font-weight: 700;
  line-height: 1.3;
  letter-spacing: 0;
  text-align: center;
  text-transform: none;
  cursor: pointer;
  transition: background 0.15s ease, border-color 0.15s ease;

  &:hover {
    background: #f2f7f7;
    border-color: #8fadaf;
  }

  &:focus-visible {
    outline: 2px solid $holiday-accent;
    outline-offset: 2px;
  }

  .tt-deals-home-all-label {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  svg {
    flex-shrink: 0;
  }
}
</style>
