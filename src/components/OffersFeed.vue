<script setup lang="ts">
import { computed } from 'vue';
import { useDeals } from '../composables/useDeals';
import type { Deal } from '../utils/deals';
import BoxIcon from './BoxIcon.vue';
import OfferCard from './OfferCard.vue';
import TagIcon from './TagIcon.vue';

/**
 * The tab while the holiday deals are live: everything that is on sale in one
 * feed. The holiday deals come first, then the boxes (or the deals of a
 * sheet); each part stands under its own heading: its name, how many offers it
 * holds and its last day. Every offer is the same card (OfferCard.vue), and
 * the whole card opens the product page.
 *
 * The two parts are told apart as on the Home view: the holiday deals are
 * green on white, the boxes are red on a band of light grey.
 *
 * Option `dealsLayout`: `'grid'` (default) puts the cards two in a row with
 * the picture on top, like the store page on a phone; `'list'` puts them one
 * under another. In the grid every offer is the same tile; a part with an odd
 * number of offers ends with one tile alone in its row, as on the store page.
 */
const deals = useDeals();
const { offersLayout } = deals;

interface FeedPart {
  key: 'holiday' | 'main';
  title: string;
  /** e.g. `Ends Dec 31`; '' when the part has no last day */
  note: string;
  icon: 'tag' | 'box' | '';
  offers: Deal[];
}

function endNote(lastDay: string): string {
  return lastDay ? `Ends ${lastDay}` : '';
}

const parts = computed<FeedPart[]>(() => {
  const list: FeedPart[] = [];
  const holiday: Deal[] = deals.holidayDeals.value;
  if (holiday.length > 0) {
    list.push({
      key: 'holiday',
      title: deals.holidayTitle.value,
      note: endNote(deals.holidayEndLabel.value),
      icon: 'tag',
      offers: holiday,
    });
  }
  const main: Deal[] = deals.groups.value.reduce<Deal[]>((all, group) => all.concat(group.deals), []);
  if (main.length > 0) {
    list.push({
      key: 'main',
      title: deals.title.value,
      note: endNote(deals.endLabel.value),
      icon: deals.boxesOnly.value ? 'box' : '',
      offers: main,
    });
  }
  return list;
});
</script>

<template>
  <div class="tt-offers-feed" :class="{ 'is-grid': offersLayout === 'grid' }">
    <section
      v-for="part in parts"
      :key="part.key"
      class="tt-offers-part"
      :class="{ 'is-holiday': part.key === 'holiday', 'is-shaded': part.key === 'main' && parts.length > 1 }"
      :aria-label="part.title"
    >
      <div class="tt-offers-head">
        <span class="tt-offers-title" :class="{ 'has-icon': part.icon !== '' }" role="heading" aria-level="2">
          <TagIcon v-if="part.icon === 'tag'" class="tt-offers-icon" :size="14" />
          <BoxIcon v-else-if="part.icon === 'box'" class="tt-offers-icon" :size="14" />
          {{ part.title }}
          <span class="tt-offers-count">{{ part.offers.length }}</span>
        </span>
        <span v-if="part.note" class="tt-offers-note">{{ part.note }}</span>
      </div>

      <div class="tt-offers-list" role="list">
        <div
          v-for="offer in part.offers"
          :key="offer.id"
          class="tt-offers-item"
          role="listitem"
        >
          <OfferCard :deal="offer" />
        </div>
      </div>
    </section>
  </div>
</template>

<style lang="scss">
/* The colour of a part: the red of the sale (the boxes, the deals of a sheet);
   the holiday deals set their green (`.is-holiday` below). The same colours as
   on the Home view (DealsCarousel.vue) and in the cards (OfferCard.vue). */
$part-accent: var(--tt-offers-accent, #7b1f25);

.tt-offers-feed {
  display: flex;
  flex-direction: column;
  width: 100%;
  min-width: 0;
  margin: 0;
  padding: 0;
  text-align: left;

  .tt-offers-part {
    display: flex;
    flex-direction: column;
    gap: 10px;
    min-width: 0;
    margin: 0;
    padding: 0 0 18px;

    &.is-holiday {
      --tt-offers-accent: #255457;
    }

    &:last-child {
      padding-bottom: 4px;
    }

    /* The part under the holiday deals (the boxes): a band of light grey from
       edge to edge of the panel and down to its end (the panel has 16px of
       padding on every side). */
    &.is-shaded {
      margin: 0 -16px;
      padding: 14px 16px 18px;
      background: #f3f5f8;
      border-top: 1px solid #e8ecf1;
      box-sizing: border-box;

      &:last-child {
        margin-bottom: -16px;
      }
    }
  }

  /* the heading of a part: as the heading of a block of the Home view */
  .tt-offers-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 10px;
    margin: 0;
    padding: 0 2px;
  }

  .tt-offers-title {
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: 7px;
    min-width: 0;
    margin: 0;
    padding: 0;
    font-size: 11.5px;
    font-weight: 800;
    line-height: 1.3;
    letter-spacing: 0.7px;
    text-transform: uppercase;
    color: $part-accent;

    /* the icon is taken out of the line, so that the note on the right stays on the baseline of the title */
    &.has-icon {
      padding-left: 20px;
    }
  }

  .tt-offers-icon {
    position: absolute;
    top: 50%;
    left: 0;
    width: 14px;
    height: 14px;
    margin: -7px 0 0;
    color: $part-accent;
  }

  /* how many offers the part holds, in a small round mark after its name */
  .tt-offers-count {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    min-width: 17px;
    height: 17px;
    /* the mark does not make the line of the title taller */
    margin: -2px 0 -2px -1px;
    padding: 0 4px;
    background: $part-accent;
    border-radius: 9px;
    box-sizing: border-box;
    color: #ffffff;
    font-size: 10.5px;
    font-weight: 800;
    line-height: 1;
    letter-spacing: 0;
    font-variant-numeric: tabular-nums;
  }

  .tt-offers-note {
    flex-shrink: 0;
    font-size: 11.5px;
    font-weight: 500;
    line-height: 1.3;
    color: #64748b;
    white-space: nowrap;
  }

  /* the list (option `dealsLayout: 'list'`): one card under another */
  .tt-offers-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
    min-width: 0;
    margin: 0;
    padding: 0;
  }

  .tt-offers-item {
    display: flex;
    min-width: 0;
    margin: 0;
    padding: 0;

    > .tt-offer-card {
      flex: 1 1 auto;
      width: 100%;
    }
  }

  /* The grid (the default): two cards in a row, the cards of a row are equally
     tall. */
  &.is-grid {
    .tt-offers-list {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px;
    }

    /* A tile: the picture on top (a square, as on the store page), the texts
       and the button under it. Every offer of the grid is such a tile. */
    .tt-offers-item > .tt-offer-card {
      display: flex;
      flex-direction: column;
      padding: 8px;

      .tt-offer-card-media {
        flex: 0 0 auto;
        margin: 0 0 8px;
        border-radius: 10px;
      }

      .tt-offer-card-body {
        flex: 1 1 auto;
        padding: 0 2px 2px;
      }

      /* The prices stand right over the button, whatever the height of the
         texts: they are on one line in the two tiles of a row. */
      .tt-offer-card-text {
        display: flex;
        flex-direction: column;
        flex: 1 1 auto;
      }

      .tt-offer-card-title {
        font-size: 13.5px;
      }

      .tt-offer-card-line {
        font-size: 12px;
      }

      .tt-offer-card-prices {
        gap: 0 6px;
        margin: auto 0 0;
        padding: 5px 0 0;
      }

      .tt-offer-price {
        font-size: 15px;
      }

      .tt-offer-old-price {
        font-size: 12px;
      }

      .tt-offer-card-cta {
        gap: 6px;
        padding: 7px 6px;
        font-size: 12.5px;
      }
    }
  }
}
</style>
