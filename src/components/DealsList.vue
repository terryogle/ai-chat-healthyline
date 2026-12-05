<script setup lang="ts">
import { useDeals } from '../composables/useDeals';
import { viewLabel } from '../utils/deals';
import type { Deal } from '../utils/deals';
import { colorTone } from '../utils/boxes';
import DealIncludes from './DealIncludes.vue';
import DealRow from './DealRow.vue';

/**
 * Deals tab: every live deal from the Google Sheet, grouped by launch day
 * (newest day first). Texts, prices, pictures and links come from the sheet.
 *
 * The built-in boxes are a group of their own. The row of a box and the list
 * of what is included in it stand in one frame, so that they read as one
 * block, and the whole block opens the product page. Under the list stands
 * the button "View Box", as on the Home card. The block of a box is
 * filled with the colour of that box. While only the boxes are live they are
 * listed without a heading: the tab itself carries their name.
 */
const { groups, status, refresh, boxesOnly } = useDeals();

/** The lines of "What's included" of a row; empty for a deal from the sheet. */
function includedItems(deal: Deal): string[] {
  return deal.includes && deal.includes.length > 0 ? deal.includes : [];
}

/** Own colour of a block (the boxes); the texts are white on a dark colour. */
function itemStyle(deal: Deal): Record<string, string> | undefined {
  return deal.color && colorTone(deal.color) !== '' ? { '--tt-box-color': deal.color } : undefined;
}
</script>

<template>
  <div class="tt-deals">
    <template v-if="groups.length > 0">
      <section v-for="group in groups" :key="group.date" class="tt-deals-group">
        <div v-if="!boxesOnly" class="tt-deals-date" role="heading" aria-level="3">{{ group.label }}</div>

        <template v-for="deal in group.deals" :key="deal.id">
          <!-- a box: its row and the list of what is included, in one frame -->
          <div
            v-if="includedItems(deal).length > 0"
            class="tt-deal-item"
            :class="{
              'is-link': !!deal.link,
              'has-color': colorTone(deal.color) !== '',
              'is-dark': colorTone(deal.color) === 'dark',
            }"
            :style="itemStyle(deal)"
          >
            <DealRow :deal="deal" />
            <DealIncludes class="tt-deal-row-includes" :name="deal.name" :items="includedItems(deal)" />
            <!-- The button of the box, under its list. The link of the row covers the
                 whole block, this button included, so the button is only drawn: the
                 block stays one link and one stop for the keyboard. It carries
                 `hidden` and is shown by the stylesheet that draws it: next to an
                 older widget.css (a separate cache) it stays hidden instead of
                 standing there as bare words. -->
            <span v-if="deal.link" class="tt-deal-row-cta" aria-hidden="true" hidden>
              <span>{{ viewLabel(deal) }}</span>
              <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                <polyline points="15 3 21 3 21 9" />
                <line x1="10" y1="14" x2="21" y2="3" />
              </svg>
            </span>
          </div>

          <!-- a deal of the sheet: the row alone -->
          <DealRow v-else :deal="deal" />
        </template>
      </section>
    </template>

    <div v-else-if="status === 'error'" class="tt-deals-state" role="status">
      <p>Deals can't be loaded right now.</p>
      <button type="button" class="tt-deals-retry" @click="refresh(true)">Try again</button>
    </div>

    <div v-else-if="status === 'ready'" class="tt-deals-state" role="status">
      <p>No deals are live right now.</p>
    </div>

    <div v-else class="tt-deals-state" role="status">
      <span class="tt-deals-spinner" aria-hidden="true"></span>
      <p>Loading deals…</p>
    </div>
  </div>
</template>

<style lang="scss">
$deal-accent: #7b1f25;
$deal-accent-dark: #641920;

.tt-deals {
  display: flex;
  flex-direction: column;
  gap: 16px;
  width: 100%;
  text-align: left;

  .tt-deals-group {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin: 0;
    padding: 0;
  }

  .tt-deals-date {
    margin: 0;
    padding: 0 2px;
    font-size: 11.5px;
    font-weight: 700;
    line-height: 1.3;
    letter-spacing: 0.6px;
    text-transform: uppercase;
    color: #8a97ab;
  }

  .tt-deal-row {
    display: flex;
    align-items: center;
    gap: 11px;
    width: 100%;
    margin: 0;
    padding: 9px 12px 9px 9px;
    background: #ffffff;
    border: 1px solid #e8ecf1;
    border-radius: 14px;
    box-shadow: 0 2px 6px rgba(15, 23, 42, 0.02);
    box-sizing: border-box;
    color: #0f172a;
    font-family: inherit;
    text-align: left;
    text-decoration: none;
    transition: transform 0.2s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.2s ease, border-color 0.2s ease;

    &.is-link {
      cursor: pointer;

      &:hover {
        transform: translateY(-1px);
        border-color: #dcc3c5;
        box-shadow: 0 6px 16px rgba(15, 23, 42, 0.07);
        text-decoration: none;
      }

      &:active {
        transform: translateY(0);
      }

      &:focus-visible {
        outline: 2px solid $deal-accent;
        outline-offset: 2px;
      }
    }
  }

  .tt-deal-row-thumb {
    width: 46px;
    height: 46px;
    border-radius: 9px;
  }

  /* A box: the row and the list of what is included are one framed block
     (the frame is the one a row has), and the whole block is the link. */
  .tt-deal-item {
    position: relative;
    display: flex;
    flex-direction: column;
    width: 100%;
    margin: 0;
    padding: 0;
    background: #ffffff;
    border: 1px solid #e8ecf1;
    border-radius: 14px;
    box-shadow: 0 2px 6px rgba(15, 23, 42, 0.02);
    box-sizing: border-box;
    transition: transform 0.2s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.2s ease, border-color 0.2s ease;

    &.is-link {
      cursor: pointer;

      &:hover {
        transform: translateY(-1px);
        border-color: #dcc3c5;
        box-shadow: 0 6px 16px rgba(15, 23, 42, 0.07);
      }

      &:active {
        transform: translateY(0);
      }
    }

    /* inside the frame the row has no frame of its own */
    .tt-deal-row {
      position: static;
      padding: 8px 11px 8px 8px;
      background: none;
      border: none;
      border-radius: 0;
      box-shadow: none;
      transition: none;

      &.is-link {
        &:hover,
        &:active {
          transform: none;
          box-shadow: none;
        }

        /* the link of the row covers the whole block, the list included
           (it lies over the lines of the list: a click on a line opens the box) */
        &::after {
          content: '';
          position: absolute;
          top: 0;
          right: 0;
          bottom: 0;
          left: 0;
          z-index: 1;
          border-radius: 13px;
        }

        &:focus-visible {
          outline: none;
        }

        &:focus-visible::after {
          outline: 2px solid $deal-accent;
          outline-offset: 2px;
        }
      }
    }

    /* the list: under a thin line, in line with the picture and the price of the row */
    .tt-deal-row-includes {
      margin: 0 11px 0 8px;
      padding: 10px 2px 11px;
      border-top: 1px solid #e8ecf1;
    }

    /* the button of the box: under the list, as wide as the line above the list
       (the look of the button on the Home card). It lies under the link of the
       row (see ::after above): a click on it opens the box, like a click
       anywhere else in the block.
       `!important`: the element carries the attribute `hidden` (see the
       template) and only this rule shows it. */
    .tt-deal-row-cta {
      display: flex !important;
      align-items: center;
      justify-content: center;
      gap: 7px;
      margin: 0 11px 10px 8px;
      padding: 8px 14px;
      background: $deal-accent;
      border-radius: 11px;
      box-sizing: border-box;
      color: #ffffff;
      font-size: 13px;
      font-weight: 700;
      line-height: 1.3;
      transition: background 0.15s ease;

      svg {
        flex-shrink: 0;
      }
    }

    &.is-link:hover .tt-deal-row-cta {
      background: $deal-accent-dark;
    }
  }

  /* A box in its own colour (`color` in src/data/boxes.ts): the whole block is
     filled with it, as its card on the Home screen. */
  .tt-deal-item.has-color {
    background-color: var(--tt-box-color, #ffffff);
  }

  /* A dark colour: white texts. (A light colour keeps the usual dark texts.) */
  .tt-deal-item.has-color.is-dark {
    background-image: linear-gradient(160deg, rgba(0, 0, 0, 0) 0%, rgba(0, 0, 0, 0.16) 100%);
    background-origin: border-box;
    border-color: rgba(0, 0, 0, 0.1);
    box-shadow: 0 3px 8px rgba(15, 23, 42, 0.08);

    &.is-link:hover {
      border-color: rgba(0, 0, 0, 0.24);
      box-shadow: 0 6px 16px rgba(15, 23, 42, 0.18);
    }

    .tt-deal-row,
    .tt-deal-row-title,
    .tt-deal-row-desc,
    .tt-deal-price {
      color: #ffffff;
    }

    .tt-deal-old-price {
      color: rgba(255, 255, 255, 0.78);
    }

    .tt-deal-row-includes {
      border-top-color: rgba(255, 255, 255, 0.3);
    }

    /* the button: white, with the colour of the box (as on the Home card) */
    .tt-deal-row-cta {
      background: #ffffff;
      color: var(--tt-box-color, #7b1f25);
    }

    &.is-link:hover .tt-deal-row-cta {
      background: rgba(255, 255, 255, 0.9);
    }

    .tt-deal-includes-title,
    .tt-deal-includes-item {
      color: #ffffff;
    }

    .tt-deal-includes-item::before {
      background: #ffffff;
    }

    .tt-deal-image {
      border-color: rgba(255, 255, 255, 0.35);
    }
  }

  .tt-deal-row-text {
    display: flex;
    flex-direction: column;
    gap: 2px;
    flex: 1;
    min-width: 0;
  }

  .tt-deal-row-title {
    font-size: 13.5px;
    font-weight: 700;
    line-height: 1.3;
    letter-spacing: -0.1px;
    color: #0f172a;
    overflow-wrap: anywhere;
  }

  .tt-deal-row-desc {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    overflow: hidden;
    font-size: 12px;
    font-weight: 400;
    line-height: 1.4;
    color: #475569;
    overflow-wrap: anywhere;
  }

  .tt-deal-row-prices {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 1px;
    flex-shrink: 0;
    max-width: 38%;
    text-align: right;
  }

  .tt-deal-price {
    font-size: 14.5px;
    font-weight: 800;
    line-height: 1.25;
    color: $deal-accent;
    white-space: nowrap;
  }

  .tt-deal-old-price {
    font-size: 11.5px;
    font-weight: 500;
    line-height: 1.25;
    color: #94a3b8;
    text-decoration: line-through;
    white-space: nowrap;
  }

  .tt-deals-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    padding: 36px 16px;
    background: #ffffff;
    border: 1px dashed #cbd5e1;
    border-radius: 16px;
    text-align: center;

    p {
      margin: 0;
      font-size: 14px;
      line-height: 1.4;
      color: #64748b;
    }
  }

  .tt-deals-spinner {
    width: 28px;
    height: 28px;
    border: 3px solid #e2e8f0;
    border-top-color: $deal-accent;
    border-radius: 50%;
    animation: tt-deals-spin 0.8s linear infinite;
  }

  .tt-deals-retry {
    padding: 8px 18px;
    background: $deal-accent;
    border: none;
    border-radius: 10px;
    color: #ffffff;
    font-family: inherit;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    transition: background 0.15s ease;

    &:hover {
      background: $deal-accent-dark;
    }
  }
}

@keyframes tt-deals-spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
