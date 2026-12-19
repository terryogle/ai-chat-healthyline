<script lang="ts">
// Shared by every appearance of the block on the page: once the visitor has moved
// the slider by hand, it does not slide by itself again until the page is reloaded.
let visitorTookOver = false;
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useDeals } from '../composables/useDeals';
import type { DealsSet } from '../composables/useDeals';
import { useOptions } from '../composables/useOptions';
import { hasDiscount, mainPrice, viewLabel } from '../utils/deals';
import type { Deal } from '../utils/deals';
import { colorTone } from '../utils/boxes';
import { BOX_HOME_CARDS_IN_COLOR } from '../data/boxes';
import DealImage from './DealImage.vue';
import DealIncludes from './DealIncludes.vue';
import BoxIcon from './BoxIcon.vue';
import OfferCard from './OfferCard.vue';
import TagIcon from './TagIcon.vue';

/**
 * Home block: the latest daily drop as a slider of compact, numbered cards
 * (picture on the left, name, description and price on the right) with dots
 * under it. The slider moves by itself until the visitor moves it by hand.
 * Every text, price, picture and link is taken from the Google Sheet.
 *
 * The built-in boxes and the holiday deals (`set="holiday"`, a second block of
 * the same kind) use the same slider with the card of an offer (OfferCard.vue):
 * picture with the mark "Save N%", name, line, the two prices and the button.
 * Both blocks look the same. The boxes carry no numbers on their cards: how
 * many there are stands next to the title. What is included in a box is shown
 * in the tab ("View all boxes"), not on Home.
 *
 * Next to the stylesheet of an earlier version (it does not draw the card of an
 * offer) the boxes keep their earlier card: the list of what is included is the
 * lower part of the card, and the card is filled with the colour of the box.
 */
/**
 * `set`: which block this is (the boxes / the deals of a sheet, or the holiday deals).
 * `shaded`: the block stands on a band of light grey from edge to edge. It is
 * used for the second block of two, so that the two read as two.
 * `more`: the block ends with its own button to the tab ("View all boxes").
 * Without it the Home view shows one button for the whole sale under its blocks
 * (DealsAllButton.vue).
 */
const props = withDefaults(defineProps<{ set?: DealsSet; shaded?: boolean; more?: boolean }>(), {
  set: 'main',
  shaded: false,
  more: true,
});

const emit = defineEmits<{
  (e: 'showAll'): void;
}>();

const deals = useDeals();
const { groups, newTodayCount, boxesOnly } = deals;
const options = useOptions();

/** This block shows the holiday deals (otherwise: the boxes and the deals of a sheet). */
const isHoliday = computed<boolean>(() => props.set === 'holiday');
/** The cards of the slider. */
const featuredDeals = computed<Deal[]>(() => (isHoliday.value ? deals.holidayDeals.value : deals.featuredDeals.value));
const title = computed<string>(() => (isHoliday.value ? deals.holidayTitle.value : deals.title.value));
const endLabel = computed<string>(() => (isHoliday.value ? deals.holidayEndLabel.value : deals.endLabel.value));
const noun = computed<{ one: string; many: string }>(() =>
  isHoliday.value ? { one: 'deal', many: 'deals' } : deals.noun.value,
);
/** The title carries an icon and the number of cards (the boxes and the holiday deals). */
const hasCount = computed<boolean>(() => isHoliday.value || boxesOnly.value);
/** The slides are the cards of the offers: the holiday deals, and the boxes while they are alone in their block. */
const offerCards = computed<boolean>(() => deals.offerCards.value && (isHoliday.value || boxesOnly.value));
/** The cards of the boxes are filled with the colours of the boxes (see `src/data/boxes.ts`). */
const cardsInColor: boolean = BOX_HOME_CARDS_IN_COLOR;

const trackRef = ref<HTMLElement | null>(null);
const canScrollPrev = ref(false);
const canScrollNext = ref(false);
/**
 * Height of the upper part of a card (picture, text, button) in pixels: when
 * the cards also hold a list, the arrows stay at the level of that part.
 */
const cardTopHeight = ref(0);

const slideCount = computed(() => featuredDeals.value.length);
// Changes only when the cards themselves change (not on every re-read of the sheet)
const slideKey = computed(() => featuredDeals.value.map((deal) => deal.id).join('|'));
/** Card nearest to the left edge. */
const activeIndex = ref(0);
/** Card a smooth scroll is heading to (so the dots and arrows answer at once). */
const targetIndex = ref<number | null>(null);
const shownIndex = computed(() => targetIndex.value ?? activeIndex.value);

/** Pause between two automatic slides (option `dealsAutoSlideSeconds`, default 4; 0 = off). */
const autoSlideMs = computed(() => {
  const seconds = Number(options.value?.dealsAutoSlideSeconds ?? 4);
  return Number.isFinite(seconds) && seconds > 0 ? Math.max(2, seconds) * 1000 : 0;
});

let slideTimer: number | undefined;
let settleTimer: number | undefined;
let hovered = false;
let touchX = 0;
let touchY = 0;

const headerNote = computed(() => {
  const parts: string[] = [];
  if (!isHoliday.value && newTodayCount.value > 0) parts.push('New today');
  if (endLabel.value) parts.push(`${parts.length > 0 ? 'ends' : 'Ends'} ${endLabel.value}`);
  return parts.join(' · ');
});

// The picture area is drawn only when at least one of these deals has an image in the sheet
const hasImages = computed(() => featuredDeals.value.some((deal) => !!deal.image));

/** The lines of "What's included" of a card; empty for a deal from the sheet. */
function includedItems(deal: Deal): string[] {
  return deal.includes && deal.includes.length > 0 ? deal.includes : [];
}

/** Own colour of a card (the boxes); the texts are white on a dark colour. */
function cardStyle(deal: Deal): Record<string, string> | undefined {
  return deal.color && colorTone(deal.color) !== '' ? { '--tt-box-color': deal.color } : undefined;
}

// At least one card holds a list: all cards share their rows (text, button, list)
const hasIncludes = computed(
  () => !offerCards.value && featuredDeals.value.some((deal) => includedItems(deal).length > 0),
);
const carouselStyle = computed(() =>
  hasIncludes.value && cardTopHeight.value > 0 ? { '--tt-deal-card-top': `${cardTopHeight.value}px` } : undefined,
);

const totalDeals = computed(() =>
  isHoliday.value ? featuredDeals.value.length : groups.value.reduce((sum, group) => sum + group.deals.length, 0),
);
/** The block ends with its own button to the tab (the holiday deals never do). */
const hasMore = computed<boolean>(() => !isHoliday.value && props.more);
const showAllLabel = computed(() =>
  totalDeals.value > featuredDeals.value.length ? `Show more ${noun.value.many}` : `View all ${noun.value.many}`,
);

function priceLabel(deal: Deal): string {
  const price = mainPrice(deal);
  if (!price) return '';
  return hasDiscount(deal) ? `Sale price ${price}, regular price ${deal.regularPrice}` : `Price ${price}`;
}

function reducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function cardElements(): HTMLElement[] {
  return trackRef.value
    ? Array.from(trackRef.value.querySelectorAll<HTMLElement>('.tt-deal-card, .tt-offer-card'))
    : [];
}

/** Reads the scroll position: which arrows are needed and which card is shown. */
function updatePosition() {
  const track = trackRef.value;
  const cards = cardElements();
  if (!track || cards.length === 0) {
    canScrollPrev.value = false;
    canScrollNext.value = false;
    activeIndex.value = 0;
    cardTopHeight.value = 0;
    return;
  }
  // where the list starts inside its card = the height of the part above it
  const firstList = track.querySelector<HTMLElement>('.tt-deal-card-includes');
  cardTopHeight.value = firstList ? firstList.offsetTop : cards[0].offsetHeight;
  canScrollPrev.value = track.scrollLeft > 4;
  canScrollNext.value = track.scrollLeft + track.clientWidth < track.scrollWidth - 4;

  let nearest = 0;
  if (!canScrollNext.value) {
    // the last card cannot reach the left edge: the end of the row is the last card
    nearest = canScrollPrev.value ? cards.length - 1 : 0;
  } else {
    let smallest = Infinity;
    cards.forEach((card, index) => {
      const distance = Math.abs(card.offsetLeft - cards[0].offsetLeft - track.scrollLeft);
      if (distance < smallest) {
        smallest = distance;
        nearest = index;
      }
    });
  }
  activeIndex.value = nearest;
}

/** A smooth scroll has arrived when no scroll event came for a moment. */
function armSettle(delay: number) {
  window.clearTimeout(settleTimer);
  settleTimer = window.setTimeout(() => {
    targetIndex.value = null;
  }, delay);
}

function onScroll() {
  updatePosition();
  armSettle(160);
}

function goTo(index: number) {
  const track = trackRef.value;
  const cards = cardElements();
  if (!track || cards.length === 0) return;
  const next = Math.min(Math.max(index, 0), cards.length - 1);
  targetIndex.value = next;
  // only the row itself is scrolled (never the chat or the page)
  track.scrollTo({ left: cards[next].offsetLeft - cards[0].offsetLeft, behavior: reducedMotion() ? 'auto' : 'smooth' });
  armSettle(500);
}

function stopAuto() {
  window.clearTimeout(slideTimer);
  slideTimer = undefined;
}

/**
 * How long the card that is shown now stays before the slider moves on.
 * A card with a list under it stays one second longer for every line of the
 * list, so that the list can be read.
 */
function pauseFor(index: number): number {
  const deal: Deal | undefined = featuredDeals.value[index];
  return autoSlideMs.value + (deal ? includedItems(deal).length : 0) * 1000;
}

/** Slides by itself, last card -> first card, until the visitor takes over. */
function startAuto() {
  stopAuto();
  if (visitorTookOver || hovered || autoSlideMs.value === 0 || slideCount.value < 2 || reducedMotion()) return;
  slideTimer = window.setTimeout(() => {
    slideTimer = undefined;
    if (document.visibilityState === 'visible') goTo((shownIndex.value + 1) % slideCount.value);
    startAuto();
  }, pauseFor(shownIndex.value));
}

/** The visitor moved the slider (arrow, dot, sideways swipe): from now on it only moves by hand. */
function takeOver() {
  visitorTookOver = true;
  stopAuto();
}

/** Sideways scrolling with a trackpad or a wheel. */
function onWheel(event: WheelEvent) {
  if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) takeOver();
}

/** A finger is on the slider: nothing moves under it. */
function onTouchStart(event: TouchEvent) {
  const touch = event.touches[0];
  if (!touch) return;
  touchX = touch.clientX;
  touchY = touch.clientY;
  stopAuto();
}

/** A sideways swipe takes the slider over; scrolling the chat up or down does not. */
function onTouchMove(event: TouchEvent) {
  const touch = event.touches[0];
  if (!touch) return;
  const sideways = Math.abs(touch.clientX - touchX);
  if (sideways > 10 && sideways > Math.abs(touch.clientY - touchY)) takeOver();
}

/** Keyboard users: nothing moves once the focus is inside the slider. */
function onFocusIn(event: FocusEvent) {
  try {
    if (event.target instanceof Element && event.target.matches(':focus-visible')) takeOver();
  } catch {
    takeOver();
  }
}

/** The mouse rests on the block: wait, so that the card does not run away. */
function onPointerHover(event: PointerEvent, value: boolean) {
  if (event.pointerType !== 'mouse') return;
  hovered = value;
  if (value) stopAuto();
  else startAuto();
}

function step(direction: 1 | -1) {
  takeOver();
  goTo(shownIndex.value + direction);
}

function pick(index: number) {
  takeOver();
  goTo(index);
}

watch(slideKey, () => {
  nextTick(() => {
    if (trackRef.value) trackRef.value.scrollLeft = 0;
    targetIndex.value = null;
    updatePosition();
    startAuto();
  });
});

watch(autoSlideMs, startAuto);

// The cards change their height (a font arrives, the panel is resized): measure again
let sizeObserver: ResizeObserver | null = null;

function watchSize() {
  if (sizeObserver || typeof ResizeObserver === 'undefined' || !trackRef.value) return;
  sizeObserver = new ResizeObserver(() => updatePosition());
  sizeObserver.observe(trackRef.value);
}

onMounted(() => {
  nextTick(() => {
    updatePosition();
    watchSize();
    startAuto();
  });
  window.addEventListener('resize', updatePosition);
});

onBeforeUnmount(() => {
  window.removeEventListener('resize', updatePosition);
  if (sizeObserver) sizeObserver.disconnect();
  sizeObserver = null;
  window.clearTimeout(settleTimer);
  stopAuto();
});
</script>

<template>
  <section
    v-if="featuredDeals.length > 0"
    class="tt-deals-home"
    :class="{ 'is-holiday': isHoliday, 'is-shaded': shaded, 'has-more': hasMore }"
    :aria-label="title"
    @pointerenter="onPointerHover($event, true)"
    @pointerleave="onPointerHover($event, false)"
  >
    <div class="tt-deals-home-head">
      <span class="tt-deals-home-title" :class="{ 'has-icon': hasCount }">
        <TagIcon v-if="isHoliday" class="tt-deals-home-icon" :size="14" />
        <BoxIcon v-else-if="boxesOnly" class="tt-deals-home-icon" :size="14" />
        <span v-else class="tt-deals-home-dot" aria-hidden="true"></span>
        {{ title }}
        <!-- the boxes and the holiday deals: how many there are, next to their name -->
        <span v-if="hasCount" class="tt-deals-home-count">{{ slideCount }}</span>
      </span>
      <span v-if="headerNote" class="tt-deals-home-note">{{ headerNote }}</span>
    </div>

    <div
      class="tt-deals-home-slider"
      @touchstart.passive="onTouchStart"
      @touchmove.passive="onTouchMove"
      @touchend.passive="startAuto"
      @touchcancel.passive="startAuto"
      @wheel.passive="onWheel"
      @focusin="onFocusIn"
    >
    <div class="tt-deals-home-carousel" :class="{ 'has-includes': hasIncludes }" :style="carouselStyle">
      <div
        ref="trackRef"
        class="tt-deals-home-track"
        :class="{ 'is-single': slideCount === 1, 'has-includes': hasIncludes }"
        @scroll.passive="onScroll"
      >
        <!-- the holiday deals and the boxes: the card of an offer -->
        <template v-if="offerCards">
          <OfferCard
            v-for="deal in featuredDeals"
            :key="deal.id"
            :deal="deal"
            :in-color="cardsInColor"
          />
        </template>

        <article
          v-for="(deal, index) in featuredDeals"
          v-else
          :key="deal.id"
          class="tt-deal-card"
          :class="{
            'is-link': !!deal.link,
            'has-includes': includedItems(deal).length > 0,
            'has-color': colorTone(deal.color) !== '',
            'is-dark': colorTone(deal.color) === 'dark',
          }"
          :style="cardStyle(deal)"
        >
          <!-- picture on the left, name / description / price on the right -->
          <div class="tt-deal-card-main">
            <DealImage v-if="hasImages" class="tt-deal-card-image" :src="deal.image" :width="240" />
            <!-- number of the slide: on the corner of the picture, or before the text -->
            <span
              v-if="slideCount > 1 && !boxesOnly"
              class="tt-deal-card-num"
              :class="{ 'is-inline': !hasImages }"
              aria-hidden="true"
            >{{ index + 1 }}</span>

            <div class="tt-deal-card-body">
              <div class="tt-deal-card-title">{{ deal.name }}</div>
              <div v-if="deal.description" class="tt-deal-card-desc">{{ deal.description }}</div>

              <div v-if="mainPrice(deal)" class="tt-deal-card-prices" role="group" :aria-label="priceLabel(deal)">
                <span class="tt-deal-price" aria-hidden="true">{{ mainPrice(deal) }}</span>
                <span v-if="hasDiscount(deal)" class="tt-deal-old-price" aria-hidden="true">{{ deal.regularPrice }}</span>
              </div>
            </div>
          </div>

          <!-- The link from the sheet ("Frontend" column). Its ::after covers the
               whole card, so a click anywhere on the card opens the deal. -->
          <a
            v-if="deal.link"
            class="tt-deal-card-cta"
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

          <!-- what is in the box: the lower part of the same card, under a thin line -->
          <DealIncludes
            v-if="includedItems(deal).length > 0"
            class="tt-deal-card-includes"
            :name="deal.name"
            :items="includedItems(deal)"
          />
        </article>
      </div>

      <button
        v-if="canScrollPrev"
        type="button"
        class="tt-deals-home-arrow is-prev"
        :aria-label="`Previous ${noun.one}`"
        @click="step(-1)"
      >
        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <polyline points="15 18 9 12 15 6" />
        </svg>
      </button>

      <button
        v-if="canScrollNext"
        type="button"
        class="tt-deals-home-arrow is-next"
        :aria-label="`Next ${noun.one}`"
        @click="step(1)"
      >
        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <polyline points="9 18 15 12 9 6" />
        </svg>
      </button>
    </div>

    <!-- one dot per slide; the long one is the slide on screen -->
    <div v-if="slideCount > 1" class="tt-deals-home-pager">
      <button
        v-for="(deal, index) in featuredDeals"
        :key="deal.id"
        type="button"
        class="tt-deals-home-page"
        :class="{ 'is-active': index === shownIndex }"
        :aria-label="`Show ${noun.one} ${index + 1} of ${slideCount}`"
        :aria-current="index === shownIndex ? 'true' : undefined"
        @click="pick(index)"
      ></button>
    </div>
    </div>

    <!-- the holiday deals have no button here: every deal is a slide of the slider above.
         While they are live the boxes have none either (`more`): one button stands under both blocks. -->
    <button v-if="hasMore" type="button" class="tt-deals-home-more" @click="emit('showAll')">
      <span>{{ showAllLabel }}</span>
      <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <polyline points="6 9 12 15 18 9" />
      </svg>
    </button>
  </section>
</template>

<style lang="scss">
/* The colour of the block: the red of the sale (the boxes, the deals of a
   sheet). The block of the holiday deals sets its own (`.is-holiday` below). */
$deal-accent: var(--tt-deals-accent, #7b1f25);
$deal-accent-dark: var(--tt-deals-accent-dark, #641920);

.tt-deals-home {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 100%;
  min-width: 0;
  margin: 0;
  padding: 0;
  text-align: left;

  /* The holiday deals: the green of the brand (the banner "Ask a question",
     the round button), so that the block is told apart from the boxes under it
     at a glance: title, number, arrows and dots. Its cards: OfferCard.vue. */
  &.is-holiday {
    --tt-deals-accent: #255457;
    --tt-deals-accent-dark: #1a3b3d;
    --tt-deals-dot: #8fadaf;
    --tt-deals-dot-hover: #6b8f92;
  }

  /* The second block of two (the boxes under the holiday deals): a band of
     light grey from edge to edge of the panel (the panel has 16px at its
     sides, like the row of cards below takes back). */
  &.is-shaded {
    width: calc(100% + 32px);
    margin: 0 -16px;
    padding: 14px 16px 16px;
    background: #f3f5f8;
    border-top: 1px solid #e8ecf1;
    border-bottom: 1px solid #e8ecf1;
    box-sizing: border-box;

    /* Without its button the band ends with the dots, which carry space of
       their own: the band stays even at its top and its bottom. */
    &:not(.has-more) {
      padding-bottom: 10px;
    }
  }

  .tt-deals-home-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 10px;
    padding: 0 2px;
  }

  .tt-deals-home-title {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    min-width: 0;
    font-size: 11.5px;
    font-weight: 800;
    line-height: 1.3;
    letter-spacing: 0.7px;
    text-transform: uppercase;
    color: $deal-accent;
  }

  .tt-deals-home-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: $deal-accent;
    box-shadow: 0 0 0 0 rgba(123, 31, 37, 0.55);
    flex-shrink: 0;
    animation: ttDealsHomePulse 2s cubic-bezier(0.4, 0, 0.2, 1) infinite;
  }

  /* the boxes: the icon of a present stands in the place of the dot. It is taken out of the
     line, so that the note on the right stays on the baseline of the title. */
  .tt-deals-home-title.has-icon {
    position: relative;
    padding-left: 20px;
  }

  .tt-deals-home-icon {
    position: absolute;
    top: 50%;
    left: 0;
    width: 14px;
    height: 14px;
    margin: -7px 0 0;
    color: $deal-accent;
  }

  /* the boxes: how many there are, in a small round mark after the name */
  .tt-deals-home-count {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    min-width: 17px;
    height: 17px;
    /* the mark does not make the line of the title taller */
    margin: -2px 0 -2px -1px;
    padding: 0 4px;
    background: $deal-accent;
    border-radius: 9px;
    box-sizing: border-box;
    color: #ffffff;
    font-size: 10.5px;
    font-weight: 800;
    line-height: 1;
    letter-spacing: 0;
    font-variant-numeric: tabular-nums;
  }

  .tt-deals-home-note {
    flex-shrink: 0;
    font-size: 11.5px;
    font-weight: 500;
    line-height: 1.3;
    color: #64748b;
    white-space: nowrap;
  }

  .tt-deals-home-slider {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .tt-deals-home-carousel {
    position: relative;
    min-width: 0;
  }

  .tt-deals-home-track {
    display: flex;
    align-items: stretch;
    gap: 10px;
    margin: 0 -16px;
    padding: 2px 16px 6px;
    overflow-x: auto;
    overflow-y: hidden;
    scroll-snap-type: x mandatory;
    scroll-padding: 0 16px;
    overscroll-behavior-x: contain;
    -webkit-overflow-scrolling: touch;
    scrollbar-width: none;

    &::-webkit-scrollbar {
      display: none;
    }
  }

  .tt-deal-card {
    /* the "View Deal" link stretches over the whole card (see ::after below) */
    position: relative;
    display: flex;
    flex-direction: column;
    flex: 0 0 88%;
    min-width: 0;
    margin: 0;
    padding: 12px;
    background: #ffffff;
    border: 1px solid #e8ecf1;
    border-radius: 16px;
    box-shadow: 0 2px 8px rgba(15, 23, 42, 0.03);
    box-sizing: border-box;
    scroll-snap-align: start;
    transition: border-color 0.15s ease, box-shadow 0.15s ease;

    &.is-link:hover {
      border-color: #e3c9cb;
      box-shadow: 0 4px 14px rgba(123, 31, 37, 0.08);
    }
  }

  .tt-deals-home-track.is-single .tt-deal-card {
    flex-basis: 100%;
  }

  /* The holiday deals and the boxes: the cards of OfferCard.vue are the slides */
  .tt-deals-home-track > .tt-offer-card {
    flex: 0 0 88%;
    scroll-snap-align: start;
  }

  .tt-deals-home-track.is-single > .tt-offer-card {
    flex-basis: 100%;
  }

  /* Boxes: the list of what is included is the lower part of the card itself.
     One frame goes around the box and its list, a thin line stands between
     them, and the whole block is the link (see .tt-deal-card-cta::after). */
  .tt-deal-card.has-includes {
    /* the upper part keeps its own height, the list takes the rest of the card */
    .tt-deal-card-main {
      flex: 0 0 auto;
    }

    /* the link lies over the lines of the list as well: a click on a line opens the box */
    .tt-deal-card-cta::after {
      z-index: 1;
    }
  }

  .tt-deal-card-includes {
    flex: 1 1 auto;
    margin: 12px 0 0;
    padding: 11px 2px 2px;
    border-top: 1px solid #e8ecf1;
  }

  /* A box in its own colour (`color` in src/data/boxes.ts): the whole card is
     filled with it, so that the offers are told apart at a glance. */
  .tt-deal-card.has-color {
    background-color: var(--tt-box-color, #ffffff);
  }

  /* A dark colour: the texts are white and the button is white with the colour
     of the box. (A light colour, like the White Box, keeps the usual dark texts.) */
  .tt-deal-card.has-color.is-dark {
    background-image: linear-gradient(160deg, rgba(0, 0, 0, 0) 0%, rgba(0, 0, 0, 0.16) 100%);
    background-origin: border-box;
    border-color: rgba(0, 0, 0, 0.1);
    box-shadow: 0 3px 10px rgba(15, 23, 42, 0.1);

    &.is-link:hover {
      border-color: rgba(0, 0, 0, 0.24);
      box-shadow: 0 6px 18px rgba(15, 23, 42, 0.2);
    }

    .tt-deal-card-title,
    .tt-deal-card-desc,
    .tt-deal-price {
      color: #ffffff;
    }

    .tt-deal-old-price {
      color: rgba(255, 255, 255, 0.78);
    }

    .tt-deal-card-cta {
      background: #ffffff;
      color: var(--tt-box-color, #7b1f25);

      &:hover {
        background: rgba(255, 255, 255, 0.9);
        color: var(--tt-box-color, #7b1f25);
      }

      &:focus-visible {
        outline-color: #ffffff;
      }
    }

    .tt-deal-card-includes {
      border-top-color: rgba(255, 255, 255, 0.3);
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

  /* A deal of the sheet in the same row as the boxes has no list: its card ends
     under its button instead of being stretched to the height of the boxes. */
  .tt-deals-home-track.has-includes .tt-deal-card:not(.has-includes) {
    align-self: flex-start;
  }

  /* All cards of the row share three lines (text, button, list): the buttons
     stand on one line and the lists start on one line in every card, whatever
     the length of the texts. Browsers without subgrid keep the cards as plain
     columns of equal height. */
  @supports (grid-template-rows: subgrid) {
    .tt-deals-home-track.has-includes {
      display: grid;
      grid-auto-flow: column;
      grid-auto-columns: 88%;
      grid-template-rows: auto auto auto;
      align-items: stretch;
      gap: 0 10px;

      &.is-single {
        grid-auto-columns: 100%;
      }

      .tt-deal-card {
        display: grid;
        grid-row: 1 / span 3;
        grid-template-rows: subgrid;
        row-gap: 0;
      }

      /* a card without a list keeps its own column layout (see above) */
      .tt-deal-card:not(.has-includes) {
        display: flex;
      }

      .tt-deal-card-main {
        grid-row: 1;
      }

      .tt-deal-card-cta {
        grid-row: 2;
      }

      .tt-deal-card-includes {
        grid-row: 3;
        align-self: start;
      }
    }
  }

  /* Boxes: a large picture stands on the left, as tall as the texts and the
     button together; name, line, price and the button stand on its right.
     The picture and the texts are children of .tt-deal-card-main, which gets
     no box of its own here, so that all of them are placed on the grid of the
     card: picture | texts over button, and the list under both.
     Very narrow phones (under 360px) and browsers without `display: contents`
     keep the picture beside the texts and the button under both. */
  @media (min-width: 360px) {
    @supports (display: contents) {
      .tt-deal-card.has-includes {
        display: grid;
        grid-template-columns: 40% minmax(0, 1fr);
        grid-template-columns: clamp(92px, 40%, 132px) minmax(0, 1fr);
        grid-template-rows: auto auto 1fr;
        column-gap: 12px;
        row-gap: 0;

        .tt-deal-card-main {
          display: contents;
        }

        .tt-deal-card-image {
          grid-column: 1;
          grid-row: 1 / span 2;
          /* as tall as the two rows on its right (never lower than 104px), without stretching them further */
          width: auto;
          height: 0;
          min-height: 100%;
          min-height: max(100%, 104px);

          img {
            object-fit: cover;
          }
        }

        .tt-deal-card-body {
          grid-column: 2;
          grid-row: 1;
        }

        .tt-deal-card-cta {
          grid-column: 2;
          grid-row: 2;
          align-self: end;
          padding-left: 10px;
          padding-right: 10px;
        }

        .tt-deal-card-includes {
          grid-column: 1 / -1;
          grid-row: 3;
          align-self: start;
        }
      }
    }
  }

  /* cards with lists are tall: the arrows stay at the level of the upper part (picture, text, button) */
  .tt-deals-home-carousel.has-includes .tt-deals-home-arrow {
    top: calc(2px + var(--tt-deal-card-top, 160px) / 2);
  }

  /* grows so that the button sits at the bottom of every card */
  .tt-deal-card-main {
    display: flex;
    align-items: flex-start;
    gap: 12px;
    flex: 1 1 auto;
    min-width: 0;
  }

  .tt-deal-card-image {
    width: 96px;
    height: 96px;
    border-radius: 12px;
  }

  /* number of the slide, on the top left corner of the picture */
  .tt-deal-card-num {
    position: absolute;
    top: 5px;
    left: 5px;
    z-index: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    min-width: 20px;
    height: 20px;
    margin: 0;
    padding: 0 3px;
    background: $deal-accent;
    border: 2px solid #ffffff;
    border-radius: 10px;
    box-shadow: 0 1px 3px rgba(15, 23, 42, 0.25);
    box-sizing: border-box;
    color: #ffffff;
    font-size: 11px;
    font-weight: 800;
    line-height: 1;
    font-variant-numeric: tabular-nums;
    pointer-events: none;

    /* cards without pictures: the number stands before the text */
    &.is-inline {
      position: static;
      flex-shrink: 0;
      margin: -1px -2px 0 0;
      border-width: 0;
      box-shadow: none;
    }
  }

  .tt-deal-card-body {
    display: flex;
    flex-direction: column;
    flex: 1 1 0;
    min-width: 0;
  }

  .tt-deal-card-title {
    margin: 0;
    font-size: 14px;
    font-weight: 700;
    line-height: 1.3;
    letter-spacing: -0.15px;
    color: #0f172a;
    overflow-wrap: anywhere;
  }

  .tt-deal-card-desc {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    overflow: hidden;
    margin: 3px 0 0;
    font-size: 12.5px;
    font-weight: 400;
    line-height: 1.4;
    color: #475569;
    overflow-wrap: anywhere;
  }

  .tt-deal-card-prices {
    display: flex;
    align-items: baseline;
    flex-wrap: wrap;
    gap: 2px 8px;
    margin: 6px 0 0;
  }

  .tt-deal-price {
    font-size: 16px;
    font-weight: 800;
    line-height: 1.25;
    letter-spacing: -0.2px;
    color: $deal-accent;
    white-space: nowrap;
  }

  .tt-deal-old-price {
    font-size: 12.5px;
    font-weight: 500;
    line-height: 1.25;
    color: #94a3b8;
    text-decoration: line-through;
    white-space: nowrap;
  }

  .tt-deal-card-cta {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    width: 100%;
    margin: 10px 0 0;
    padding: 8px 14px;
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
      border-radius: 16px;
    }

    &:hover {
      background: $deal-accent-dark;
      color: #ffffff;
      text-decoration: none;
    }

    &:focus-visible {
      outline: 2px solid $deal-accent;
      outline-offset: 2px;
    }

    svg {
      flex-shrink: 0;
    }
  }

  .tt-deals-home-arrow {
    position: absolute;
    /* vertical centre of the cards (the track has 2px / 6px of padding) */
    top: calc(50% - 2px);
    z-index: 2;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 34px;
    height: 34px;
    margin: 0;
    padding: 0;
    transform: translateY(-50%);
    background: $deal-accent;
    border: 2px solid #ffffff;
    border-radius: 50%;
    box-shadow: 0 4px 12px rgba(15, 23, 42, 0.22);
    color: #ffffff;
    cursor: pointer;
    transition: background 0.15s ease;

    &.is-prev {
      left: -8px;
    }

    &.is-next {
      right: -8px;
    }

    &:hover {
      background: $deal-accent-dark;
    }

    &:focus-visible {
      outline: 2px solid $deal-accent;
      outline-offset: 2px;
    }
  }

  /* dots under the slider */
  .tt-deals-home-pager {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    margin: 0 0 -4px;
    padding: 0;
  }

  .tt-deals-home-page {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 20px;
    min-width: 0;
    min-height: 0;
    margin: 0;
    padding: 0;
    background: none;
    border: none;
    border-radius: 6px;
    box-shadow: none;
    appearance: none;
    cursor: pointer;

    &::before {
      content: '';
      display: block;
      width: 6px;
      height: 6px;
      border-radius: 3px;
      background: var(--tt-deals-dot, #b0868a);
      transition: width 0.25s ease, background 0.25s ease;
    }

    &:hover::before {
      background: var(--tt-deals-dot-hover, #96666b);
    }

    &.is-active::before {
      width: 18px;
      background: $deal-accent;
    }

    &:focus-visible {
      outline: 2px solid $deal-accent;
      outline-offset: -2px;
    }
  }

  .tt-deals-home-more {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    width: 100%;
    margin: 0;
    padding: 9px 14px;
    background: #ffffff;
    border: 1px solid #e3c9cb;
    border-radius: 12px;
    box-sizing: border-box;
    color: $deal-accent;
    font-family: inherit;
    font-size: 13px;
    font-weight: 700;
    line-height: 1.3;
    cursor: pointer;
    transition: background 0.15s ease, border-color 0.15s ease;

    &:hover {
      background: #fbf4f4;
      border-color: #d1a9ac;
    }

    &:focus-visible {
      outline: 2px solid $deal-accent;
      outline-offset: 2px;
    }

    svg {
      flex-shrink: 0;
    }
  }
}

@keyframes ttDealsHomePulse {
  0% {
    box-shadow: 0 0 0 0 rgba(123, 31, 37, 0.55);
  }
  70% {
    box-shadow: 0 0 0 6px rgba(123, 31, 37, 0);
  }
  100% {
    box-shadow: 0 0 0 0 rgba(123, 31, 37, 0);
  }
}

/* Phones: a little more room for the text */
@media (max-width: 430px) {
  .tt-deals-home {
    .tt-deal-card {
      flex-basis: 90%;
      padding: 10px;
    }

    .tt-deals-home-track > .tt-offer-card {
      flex-basis: 90%;
    }

    .tt-deals-home-track.has-includes:not(.is-single) {
      grid-auto-columns: 90%;
    }

    .tt-deal-card-main {
      gap: 10px;
    }

    .tt-deal-card-image {
      width: 80px;
      height: 80px;
      border-radius: 10px;
    }
  }
}

/* Narrow phones: a smaller picture, so that the description is not cut */
@media (max-width: 360px) {
  .tt-deals-home {
    .tt-deal-card {
      flex-basis: 92%;
    }

    .tt-deals-home-track > .tt-offer-card {
      flex-basis: 92%;
    }

    .tt-deals-home-track.has-includes:not(.is-single) {
      grid-auto-columns: 92%;
    }

    .tt-deal-card-image {
      width: 64px;
      height: 64px;
    }

    .tt-deal-card-desc {
      -webkit-line-clamp: 4;
      line-clamp: 4;
    }
  }
}

@media (prefers-reduced-motion: reduce) {
  .tt-deals-home .tt-deals-home-dot {
    animation: none;
  }

  .tt-deals-home .tt-deals-home-page::before {
    transition: none;
  }
}
</style>
