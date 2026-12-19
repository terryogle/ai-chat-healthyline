<script setup lang="ts">
import { computed } from 'vue';
import { hasDiscount, mainPrice, viewLabel } from '../utils/deals';
import type { Deal } from '../utils/deals';
import { colorTone } from '../utils/boxes';
import { saveBadge, shortUsd } from '../utils/offers';
import DealImage from './DealImage.vue';

/**
 * The card of an offer: the picture with the mark "Save N%" on its corner; on
 * its right the name, a line about the offer, the two prices and the button.
 * The whole card opens the product page in a new tab.
 *
 * One card for everything that is on sale, so that the blocks look the same:
 * the holiday deals (Home slider and the tab) and the boxes (Home slider).
 *
 * The mark is worked out from the two prices that are shown, and whole-dollar
 * prices are written without cents ("$2,300"), as on the store page.
 *
 * `inColor`: the card is filled with the own colour of the item (a box), with
 * white texts on a dark colour. Without it every card is white.
 *
 * The line and the button of a holiday deal are green (the green of the
 * brand), those of a box are the red of the sale: the two kinds are told apart
 * at a glance, on Home and in the tab. The mark "Save N%" is red on both.
 */
const props = withDefaults(defineProps<{ deal: Deal; inColor?: boolean }>(), { inColor: false });

const price = computed<string>(() => shortUsd(mainPrice(props.deal)));
const oldPrice = computed<string>(() => (hasDiscount(props.deal) ? shortUsd(props.deal.regularPrice) : ''));
const badge = computed<string>(() => (oldPrice.value ? saveBadge(price.value, oldPrice.value) : ''));
const priceLabel = computed<string>(() => {
  if (!price.value) return '';
  return oldPrice.value ? `Sale price ${price.value}, regular price ${oldPrice.value}` : `Price ${price.value}`;
});

const tone = computed<'dark' | 'light' | ''>(() => (props.inColor ? colorTone(props.deal.color) : ''));
const cardStyle = computed<Record<string, string> | undefined>(() =>
  tone.value !== '' && props.deal.color ? { '--tt-box-color': props.deal.color } : undefined,
);
</script>

<template>
  <article
    class="tt-offer-card"
    :class="{
      'is-link': !!deal.link,
      'is-holiday': deal.kind === 'holiday',
      'has-color': tone !== '',
      'is-dark': tone === 'dark',
    }"
    :style="cardStyle"
  >
    <div class="tt-offer-card-media">
      <DealImage class="tt-offer-card-image" :src="deal.image" :width="360" />
      <span v-if="badge" class="tt-offer-card-badge">{{ badge }}</span>
    </div>

    <div class="tt-offer-card-body">
      <div class="tt-offer-card-text">
        <div class="tt-offer-card-title">{{ deal.name }}</div>
        <div v-if="deal.description" class="tt-offer-card-line">{{ deal.description }}</div>

        <div v-if="price" class="tt-offer-card-prices" role="group" :aria-label="priceLabel">
          <span class="tt-offer-price" aria-hidden="true">{{ price }}</span>
          <span v-if="oldPrice" class="tt-offer-old-price" aria-hidden="true">{{ oldPrice }}</span>
        </div>
      </div>

      <!-- The link to the product page. Its ::after covers the whole card, so a
           click anywhere on the card opens the offer. -->
      <a
        v-if="deal.link"
        class="tt-offer-card-cta"
        :href="deal.link"
        target="_blank"
        rel="noopener noreferrer"
        :aria-label="`${viewLabel(deal)}: ${deal.name}`"
      >
        <span>{{ viewLabel(deal) }}</span>
        <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
          <polyline points="15 3 21 3 21 9" />
          <line x1="10" y1="14" x2="21" y2="3" />
        </svg>
      </a>
    </div>
  </article>
</template>

<style lang="scss">
/* The colour of the card: the red of the sale; a holiday deal sets its own
   (`.is-holiday` below). */
$deal-accent: var(--tt-offer-accent, #7b1f25);
$deal-accent-dark: var(--tt-offer-accent-dark, #641920);
/* the red of the "Save" mark on the store page */
$offer-badge: #b3202b;

.tt-offer-card {
  /* the link of the button stretches over the whole card (see ::after below) */
  position: relative;
  display: grid;
  grid-template-columns: 34% minmax(0, 1fr);
  grid-template-columns: clamp(96px, 34%, 128px) minmax(0, 1fr);
  column-gap: 12px;
  align-items: stretch;
  min-width: 0;
  margin: 0;
  padding: 10px;
  background: #ffffff;
  border: 1px solid #e8ecf1;
  border-radius: 16px;
  box-shadow: 0 2px 8px rgba(15, 23, 42, 0.03);
  box-sizing: border-box;
  color: #0f172a;
  text-align: left;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;

  &.is-link {
    cursor: pointer;

    &:hover {
      border-color: var(--tt-offer-accent-soft, #e3c9cb);
      box-shadow: 0 4px 14px var(--tt-offer-accent-glow, rgba(123, 31, 37, 0.08));
    }

    &:hover .tt-offer-card-cta {
      background: $deal-accent-dark;
    }
  }

  /* The picture: a square at least, as tall as the texts on its right when
     they are taller (it is cut at its sides then, never squeezed). */
  .tt-offer-card-media {
    position: relative;
    min-width: 0;
    overflow: hidden;
    border-radius: 12px;
    background: #f4f1ee;

    &::before {
      content: '';
      display: block;
      padding-top: 100%;
    }
  }

  .tt-offer-card-image {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: none;
    border: 0;
    border-radius: 0;

    img {
      object-fit: cover;
    }
  }

  /* the mark "Save 50%": on the top left corner of the picture, as on the store page */
  .tt-offer-card-badge {
    position: absolute;
    top: 6px;
    left: 6px;
    z-index: 1;
    max-width: calc(100% - 12px);
    padding: 3px 7px;
    background: $offer-badge;
    border-radius: 6px;
    box-shadow: 0 1px 3px rgba(15, 23, 42, 0.25);
    box-sizing: border-box;
    color: #ffffff;
    font-size: 10px;
    font-weight: 800;
    line-height: 1.3;
    letter-spacing: 0.5px;
    text-transform: uppercase;
    white-space: nowrap;
    pointer-events: none;
  }

  .tt-offer-card-body {
    display: flex;
    flex-direction: column;
    min-width: 0;
    padding: 1px 0 0;
  }

  .tt-offer-card-text {
    min-width: 0;
    margin: 0 0 8px;
  }

  .tt-offer-card-title {
    margin: 0;
    font-size: 14px;
    font-weight: 700;
    line-height: 1.3;
    letter-spacing: -0.15px;
    color: #0f172a;
    overflow-wrap: anywhere;
  }

  /* the line under the name: the offer in a few words ("Buy one, get one free") */
  .tt-offer-card-line {
    margin: 3px 0 0;
    font-size: 12.5px;
    font-weight: 600;
    line-height: 1.35;
    color: $deal-accent;
    overflow-wrap: anywhere;
  }

  .tt-offer-card-prices {
    display: flex;
    align-items: baseline;
    flex-wrap: wrap;
    gap: 2px 8px;
    margin: 5px 0 0;
  }

  .tt-offer-price {
    font-size: 16px;
    font-weight: 800;
    line-height: 1.25;
    letter-spacing: -0.2px;
    color: #0f172a;
    white-space: nowrap;
  }

  .tt-offer-old-price {
    font-size: 12.5px;
    font-weight: 500;
    line-height: 1.25;
    color: #64748b;
    text-decoration: line-through;
    white-space: nowrap;
  }

  /* the button: at the bottom of the card, whatever the height of the texts */
  .tt-offer-card-cta {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    width: 100%;
    margin: auto 0 0;
    padding: 7px 12px;
    background: $deal-accent;
    border: none;
    border-radius: 11px;
    box-sizing: border-box;
    color: #ffffff;
    font-family: inherit;
    font-size: 13px;
    font-weight: 700;
    line-height: 1.3;
    text-decoration: none;
    cursor: pointer;
    transition: background 0.15s ease;

    /* the whole card is the link */
    &::after {
      content: '';
      position: absolute;
      top: 0;
      right: 0;
      bottom: 0;
      left: 0;
      z-index: 2;
      border-radius: 16px;
    }

    &:hover {
      background: $deal-accent-dark;
      color: #ffffff;
      text-decoration: none;
    }

    &:focus-visible {
      outline: none;
    }

    &:focus-visible::after {
      outline: 2px solid $deal-accent;
      outline-offset: 2px;
    }

    svg {
      flex-shrink: 0;
    }
  }

  /* A holiday deal: the green of the brand */
  &.is-holiday {
    --tt-offer-accent: #255457;
    --tt-offer-accent-dark: #1a3b3d;
    --tt-offer-accent-soft: #bdd2d3;
    --tt-offer-accent-glow: rgba(26, 59, 61, 0.1);
  }

  /* A card in the colour of its item (`inColor`, a box): the whole card is
     filled with that colour. */
  &.has-color {
    background-color: var(--tt-box-color, #ffffff);
  }

  /* A dark colour: the texts are white and the button is white with the colour
     of the box. (A light colour, like the White Box, keeps the dark texts.) */
  &.has-color.is-dark {
    background-image: linear-gradient(160deg, rgba(0, 0, 0, 0) 0%, rgba(0, 0, 0, 0.16) 100%);
    background-origin: border-box;
    border-color: rgba(0, 0, 0, 0.1);
    box-shadow: 0 3px 10px rgba(15, 23, 42, 0.1);

    &.is-link:hover {
      border-color: rgba(0, 0, 0, 0.24);
      box-shadow: 0 6px 18px rgba(15, 23, 42, 0.2);
    }

    .tt-offer-card-title,
    .tt-offer-card-line,
    .tt-offer-price {
      color: #ffffff;
    }

    .tt-offer-old-price {
      color: rgba(255, 255, 255, 0.82);
    }

    .tt-offer-card-media {
      background: #ffffff;
    }

    .tt-offer-card-cta,
    &.is-link:hover .tt-offer-card-cta {
      background: #ffffff;
      color: var(--tt-box-color, #7b1f25);
    }

    .tt-offer-card-cta:hover,
    &.is-link:hover .tt-offer-card-cta {
      background: rgba(255, 255, 255, 0.9);
    }

    .tt-offer-card-cta:focus-visible::after {
      outline-color: #ffffff;
      outline-offset: -3px;
    }
  }
}

/* Narrow phones: a little less room around the picture */
@media (max-width: 360px) {
  .tt-offer-card {
    grid-template-columns: 88px minmax(0, 1fr);
    column-gap: 10px;
    padding: 9px;
  }
}
</style>
