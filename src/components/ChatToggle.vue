<script setup lang="ts">
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue';
import { useOptions } from '../composables/useOptions';
import { useDeals, checkStyles } from '../composables/useDeals';
import { useUnread } from '../composables/useUnread';
import { unreadLabel } from '../utils/preview';
import IconLoader from './IconLoader.vue';
import BoxIcon from './BoxIcon.vue';
import TagIcon from './TagIcon.vue';
import PercentIcon from './PercentIcon.vue';

const options = useOptions();
const deals = useDeals();

const tooltipClosed = ref(false);

/*
 * The cross on the tooltip is remembered for the other pages of the site.
 *
 * A visitor who closed the tooltip keeps seeing only the round button (with its dot
 * when there are new deals) on every page, instead of the opened tooltip again.
 * The tooltip comes back when a newer drop of deals goes live, and after 24 hours
 * at the latest. Opening the chat is not remembered: only the cross is.
 */
const TOOLTIP_CLOSED_KEY = 'tt-chat-tooltip-closed';
const TOOLTIP_REST_MS = 24 * 60 * 60 * 1000;

interface TooltipDismissal {
  /** Moment of the click on the cross, in milliseconds. */
  at: number;
  /** Launch day (`YYYY-MM-DD`) of the newest deals shown at that moment; empty when none were shown. */
  drop: string;
}

function readDismissal(): TooltipDismissal | null {
  try {
    const raw: string | null = window.localStorage.getItem(TOOLTIP_CLOSED_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const record = parsed as { at?: unknown; drop?: unknown };
    if (typeof record.at !== 'number' || !Number.isFinite(record.at)) return null;
    const drop: string = typeof record.drop === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(record.drop) ? record.drop : '';
    return { at: record.at, drop };
  } catch {
    // No storage (private mode, sandboxed frame) or a broken value: nothing is remembered
    return null;
  }
}

function writeDismissal(value: TooltipDismissal): void {
  try {
    window.localStorage.setItem(TOOLTIP_CLOSED_KEY, JSON.stringify(value));
  } catch {
    // No storage: the cross still works on this page
  }
}

const dismissal = ref<TooltipDismissal | null>(readDismissal());
/** The cross was pressed on this very page. */
let closedOnThisPage = false;

/**
 * Launch day of the newest thing the tooltip is announcing (the deals, the boxes
 * or the holiday deals); empty while there is no sale line.
 */
const latestDrop = computed<string>(() => deals.latestDrop.value);

const tooltipDismissed = computed<boolean>(() => {
  const record: TooltipDismissal | null = dismissal.value;
  if (!record) return false;
  const age: number = Date.now() - record.at;
  if (age < 0 || age >= TOOLTIP_REST_MS) return false;
  // Deals newer than the ones the visitor closed: show the tooltip once more
  return !(latestDrop.value !== '' && latestDrop.value > record.drop);
});

// The cross was pressed before the sale line arrived (the sheet or the stylesheet was still
// loading): the click also stands for the sale line this page was about to show.
watch(latestDrop, (drop: string) => {
  const record: TooltipDismissal | null = dismissal.value;
  if (!closedOnThisPage || !record || record.drop !== '' || drop === '') return;
  const updated: TooltipDismissal = { at: record.at, drop };
  dismissal.value = updated;
  writeDismissal(updated);
});

// Closed in another tab of the same site: collapse here as well, without a reload
function onStorage(event: StorageEvent): void {
  if (event.key === TOOLTIP_CLOSED_KEY || event.key === null) dismissal.value = readDismissal();
}

onMounted(() => {
  window.addEventListener('storage', onStorage);
  awaitStyles();
});

onBeforeUnmount(() => {
  window.removeEventListener('storage', onStorage);
  window.clearTimeout(stylesTimer);
  stopTurns();
});

const tooltip = computed(() => ({
  show: options.value?.showTooltip && !tooltipClosed.value && !tooltipDismissed.value,
  text: options.value?.tooltipText || "Got questions? We're here 24/7"
}));

const props = defineProps<{
  isOpen: boolean;
}>();

const emit = defineEmits<{
  (e: 'toggle'): void;
}>();

const iconName = computed(() => props.isOpen ? 'closeChat' : 'openChat');

/*
 * A reply that arrived while the chat window was closed.
 *
 * The round button carries the number of waiting replies, and a bubble with the
 * first lines of the newest one takes the place of the tooltip. A click on either
 * opens the chat on Messages. The cross on the bubble leaves only the number.
 * Both are shown only with the stylesheet of this version: an older cached
 * `widget.css` has no styles for them.
 */
const unread = useUnread();
const unreadCount = computed<number>(() =>
  !props.isOpen && unread.count.value > 0 && checkStyles() ? unread.count.value : 0,
);
const unreadBadge = computed<string>(() => (unreadCount.value > 9 ? '9+' : String(unreadCount.value)));
const previewTitle = computed<string>(() => unreadLabel(unreadCount.value));
const showPreview = computed<boolean>(
  () => unreadCount.value > 0 && !unread.previewClosed.value && options.value?.showMessagePreview !== false,
);

// The stylesheet is a separate file and can arrive after the script (and after a
// reply that waits from the previous page): look for it again a few times.
const STYLES_WAITS_MS = [100, 300, 600, 1000, 2000, 4000, 8000];
let stylesTimer: number | undefined;

function awaitStyles(attempt = 0): void {
  window.clearTimeout(stylesTimer);
  if (unread.count.value === 0 || checkStyles() || attempt >= STYLES_WAITS_MS.length) return;
  stylesTimer = window.setTimeout(() => awaitStyles(attempt + 1), STYLES_WAITS_MS[attempt]);
}

watch(
  () => unread.count.value,
  () => awaitStyles(),
);

// Sale pill at the top of the tooltip. Its lines are built from what is live,
// and it disappears when nothing is.
//
// One thing on sale: one line, e.g. "Holiday Sale · 3 new deals today". While
// only the built-in boxes are live, the line says how many there are and their
// name, next to the icon of a present: "6 Gift Boxes". Nothing about them is
// counted as "new today".
//
// The holiday deals and the boxes together: short lines that take turns in the
// one pill: "Holiday Deals", "Gift Boxes", "Up to 75% off" (see "The turns").
const boxesOnly = computed(() => deals.boxesOnly.value);
/** The boxes that are live right now (0 while the line is the one of the deals). */
const boxesCount = computed<number>(() =>
  boxesOnly.value ? deals.groups.value.reduce((sum: number, group): number => sum + group.deals.length, 0) : 0,
);
const dealsNote = computed(() => {
  if (!deals.hasDeals.value || boxesOnly.value) return '';
  const count = deals.newTodayCount.value;
  if (count > 0) return `${count} new ${count === 1 ? 'deal' : 'deals'} today`;
  return deals.endLabel.value ? `ends ${deals.endLabel.value}` : '';
});

const holidayTitle = computed<string>(() => (deals.hasHoliday.value ? deals.holidayTitle.value : ''));
/** The largest saving among the holiday deals on screen, as a line of its own: "Up to 75% off". */
const holidaySaving = computed<string>(() => {
  const upTo: number = holidayTitle.value ? deals.holidayUpTo.value : 0;
  return upTo > 0 ? `Up to ${upTo}% off` : '';
});

/** One line of the sale pill. */
interface SaleLine {
  kind: 'holiday' | 'boxes' | 'deals' | 'saving';
  /** The bold part. */
  title: string;
  /** The quiet part after the title ("3 new deals today"); '' when there is none. */
  note: string;
}

/** The lines of the sale pill, in the order they are shown. */
const saleLineList = computed<SaleLine[]>(() => {
  const lines: SaleLine[] = [];
  if (holidayTitle.value) {
    // without a saving to name, the line of the holiday deals says when they end
    const ends: string =
      !holidaySaving.value && deals.holidayEndLabel.value ? `ends ${deals.holidayEndLabel.value}` : '';
    lines.push({ kind: 'holiday', title: holidayTitle.value, note: ends });
  }
  if (deals.hasDeals.value) {
    const title: string = deals.title.value;
    if (boxesOnly.value) {
      // Alone, the boxes are counted: "6 Gift Boxes" (a single box has no number:
      // "1 Gift Boxes" would read wrong). Next to the holiday deals their name is enough.
      const counted: boolean = !holidayTitle.value && boxesCount.value > 1;
      lines.push({ kind: 'boxes', title: counted ? `${boxesCount.value} ${title}` : title, note: '' });
    } else {
      lines.push({ kind: 'deals', title, note: dealsNote.value });
    }
  }
  if (holidaySaving.value) lines.push({ kind: 'saving', title: holidaySaving.value, note: '' });
  return lines;
});
/** The only line, when there is just one: the pill stands still. */
const singleLine = computed<SaleLine | null>(() => (saleLineList.value.length === 1 ? saleLineList.value[0] : null));
/** Everything the sale lines say, for screen readers. */
const saleLines = computed<string>(() =>
  saleLineList.value
    .map((line: SaleLine): string => (line.note ? `${line.title} · ${line.note}` : line.title))
    .join('. '),
);

/*
 * The turns. Several lines: there is one pill, and the lines take turns in it
 * ("Holiday Deals", then "Gift Boxes", then "Up to 75% off", and round again).
 * The pill keeps the width of the longest line, so the tooltip does not move
 * while the lines change.
 *
 * The turns stop while the pointer is over the tooltip or the pill has the
 * keyboard focus, and while the tooltip is not on screen.
 */
/** How long a line stays, in milliseconds. */
const SALE_TURN_MS = 2600;
const hasTurns = computed<boolean>(() => saleLineList.value.length > 1);
/** Index of the line that is shown now. */
const shownLine = ref<number>(0);
/** Index of the line that left last; -1 before the first turn (the first line stands still when the tooltip appears). */
const leftLine = ref<number>(-1);
const pointerOver = ref<boolean>(false);
const pillFocused = ref<boolean>(false);
let turnTimer: number | undefined;

/** The pill with its turning lines is on screen (the conditions of the template). */
const turnsOnScreen = computed<boolean>(
  () => hasTurns.value && !showPreview.value && !!tooltip.value.show && !props.isOpen,
);
const turnsRunning = computed<boolean>(() => turnsOnScreen.value && !pointerOver.value && !pillFocused.value);

function stopTurns(): void {
  window.clearTimeout(turnTimer);
  turnTimer = undefined;
}

function armTurn(): void {
  stopTurns();
  if (!turnsRunning.value) return;
  turnTimer = window.setTimeout(() => {
    const count: number = saleLineList.value.length;
    leftLine.value = shownLine.value;
    shownLine.value = count > 1 ? (shownLine.value + 1) % count : 0;
    armTurn();
  }, SALE_TURN_MS);
}

function firstLine(): void {
  shownLine.value = 0;
  leftLine.value = -1;
}

// On screen (again): the first line first. Off screen: nothing is held back.
watch(turnsOnScreen, () => {
  firstLine();
  pointerOver.value = false;
  pillFocused.value = false;
});
// Other lines than a moment ago (something went live or ended): the first line again.
watch(
  () => saleLineList.value.map((line: SaleLine): string => line.kind).join(' '),
  () => {
    firstLine();
    armTurn();
  },
);
watch(turnsRunning, () => armTurn(), { immediate: true });

function lineClass(index: number): Record<string, boolean> {
  const shown: boolean = shownLine.value === index;
  return {
    'is-shown': shown,
    'is-entering': shown && leftLine.value >= 0,
    'is-leaving': !shown && leftLine.value === index,
  };
}

// Line under the sale pill. While a sale is on, the usual greeting gives way to
// this shorter one (option `dealsTooltipText`; an empty string hides the line).
const DEFAULT_DEALS_TOOLTIP_TEXT = "We're here 24/7";
const tooltipLine = computed(() => {
  if (!saleLines.value) return tooltip.value.text;
  const custom = options.value?.dealsTooltipText;
  return (typeof custom === 'string' ? custom : DEFAULT_DEALS_TOOLTIP_TEXT).trim();
});

// Dot on the launcher until the visitor has opened the chat after the latest drop
// (for the boxes: until the chat has been opened once since they started)
const showDealsDot = computed(() => deals.hasUnseen.value && !props.isOpen);

const toggleLabel = computed(() => {
  if (props.isOpen) return 'Close chat';
  if (unreadCount.value > 0) return `Open chat. ${unreadLabel(unreadCount.value)}`;
  return showDealsDot.value && saleLines.value ? `Open chat. ${saleLines.value}` : 'Open chat';
});

function toggleChat() {
  emit('toggle');
  tooltipClosed.value = true;
}

function closeTooltip(e: Event) {
  e.stopPropagation();
  tooltipClosed.value = true;
  closedOnThisPage = true;
  const record: TooltipDismissal = { at: Date.now(), drop: latestDrop.value };
  dismissal.value = record;
  writeDismissal(record);
}

/**
 * The cross on the bubble of a new reply: the bubble goes, the number stays.
 * A cross next to the launcher means "not now", so the usual tooltip does not
 * take the place of the bubble either (it is remembered like its own cross).
 */
function closePreview(e: Event) {
  unread.closePreview();
  closeTooltip(e);
}
</script>

<template>
  <div class="tt-chat-toggle-container">
    <transition name="tooltip-fade" mode="out-in">
      <!-- A reply arrived while the chat was closed: its first lines, in the place of the tooltip -->
      <div v-if="showPreview" key="message" class="tt-chat-tooltip is-message" role="status" aria-live="polite" @click="toggleChat">
        <div class="tooltip-badge">
          <span class="pulse-dot"></span>
          <span>{{ previewTitle }}</span>
        </div>
        <p class="tooltip-text tooltip-message">{{ unread.text.value }}</p>
        <button class="tooltip-close" @click="closePreview" title="Close" aria-label="Close message preview">
          <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </button>
      </div>

      <div v-else-if="tooltip.show && !isOpen" key="tooltip" class="tt-chat-tooltip" :class="{ 'has-deals': !!saleLines }" @click="toggleChat" @mouseenter="pointerOver = true" @mouseleave="pointerOver = false">
        <!-- several sale lines: one pill, the lines take turns in it -->
        <button v-if="hasTurns" type="button" class="tooltip-deals is-turning" :aria-label="saleLines" @click.stop="toggleChat" @focus="pillFocused = true" @blur="pillFocused = false">
          <span v-for="(line, index) in saleLineList" :key="line.kind" class="tooltip-deals-line" :class="lineClass(index)" aria-hidden="true">
            <TagIcon v-if="line.kind === 'holiday'" class="tooltip-deals-icon" :size="15" />
            <BoxIcon v-else-if="line.kind === 'boxes'" class="tooltip-deals-icon" :size="15" />
            <PercentIcon v-else-if="line.kind === 'saving'" class="tooltip-deals-icon" :size="15" />
            <span v-else class="tooltip-deals-dot"></span>
            <span class="tooltip-deals-text"><strong>{{ line.title }}</strong><template v-if="line.note"> · {{ line.note }}</template></span>
          </span>
        </button>
        <!-- one sale line: the pill stands still -->
        <button v-else-if="singleLine" type="button" class="tooltip-deals" :class="{ 'is-holiday': singleLine.kind === 'holiday', 'is-boxes': singleLine.kind === 'boxes' }" :aria-label="saleLines" @click.stop="toggleChat">
          <TagIcon v-if="singleLine.kind === 'holiday'" class="tooltip-deals-icon" :size="15" />
          <BoxIcon v-else-if="singleLine.kind === 'boxes'" class="tooltip-deals-icon" :size="15" />
          <span v-else class="tooltip-deals-dot" aria-hidden="true"></span>
          <span class="tooltip-deals-text"><strong>{{ singleLine.title }}</strong><template v-if="singleLine.note"> · {{ singleLine.note }}</template></span>
        </button>
        <div class="tooltip-badge">
          <span class="pulse-dot"></span>
          <span>Online</span>
        </div>
        <p v-if="tooltipLine" class="tooltip-text">{{ tooltipLine }}</p>
        <button class="tooltip-close" @click="closeTooltip" title="Close" aria-label="Close tooltip">
          <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </button>
      </div>
    </transition>

    <button 
      class="tt-chat-toggle" 
      :class="{ 'is-open': isOpen }" 
      @click="toggleChat"
      :aria-label="toggleLabel"
    >
      <span class="toggle-glow"></span>
      <span v-if="unreadCount > 0" class="toggle-unread-badge" aria-hidden="true">{{ unreadBadge }}</span>
      <span v-else-if="showDealsDot" class="toggle-deals-dot" aria-hidden="true"></span>
      <div class="icon-box">
        <IconLoader :name="iconName" className="tt-chat-toggle-icon" />
      </div>
    </button>
  </div>
</template>

<style lang="scss">
.tt-chat-toggle-container {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 12px;
  position: relative;
}

.tt-chat-tooltip {
  position: relative;
  background: #ffffff;
  border: 1px solid rgba(0, 0, 0, 0.08);
  border-radius: 18px;
  padding: 12px 14px 12px 16px;
  max-width: 260px;
  box-shadow: 0 12px 30px -4px rgba(15, 23, 42, 0.12), 0 4px 12px -2px rgba(0, 0, 0, 0.06);
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 6px;
  transition: all 0.25s cubic-bezier(0.16, 1, 0.3, 1);
  margin-right: 4px;

  &:hover {
    transform: translateY(-2px);
    box-shadow: 0 16px 36px -4px rgba(15, 23, 42, 0.16);
  }

  /* Triangle Pointer */
  &:after {
    content: '';
    position: absolute;
    bottom: -7px;
    right: 22px;
    width: 14px;
    height: 14px;
    background: #ffffff;
    border-right: 1px solid rgba(0, 0, 0, 0.08);
    border-bottom: 1px solid rgba(0, 0, 0, 0.08);
    transform: rotate(45deg);
  }

  .tooltip-badge {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.6px;
    color: #0d9488;

    .pulse-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: #10b981;
      box-shadow: 0 0 0 0 rgba(16, 185, 129, 0.6);
      animation: pulseGreen 2s infinite;
    }
  }

  .tooltip-text {
    margin: 0;
    font-size: 13.5px;
    line-height: 1.35;
    font-weight: 600;
    color: #1e293b;
    padding-right: 16px;
  }

  /* Sale line, e.g. "Holiday Sale · 3 new deals today": highlighted, pulsing,
     first in the tooltip. A click opens the chat, like the rest of the tooltip. */
  .tooltip-deals {
    display: inline-flex;
    align-items: center;
    align-self: flex-start;
    gap: 8px;
    /* the right margin keeps the pill clear of the close button */
    margin: 0 18px 2px 0;
    padding: 6px 12px 6px 10px;
    background: #7b1f25;
    border: none;
    border-radius: 15px;
    box-sizing: border-box;
    box-shadow: 0 0 0 0 rgba(123, 31, 37, 0.5);
    color: #ffffff;
    font-family: inherit;
    font-size: 12.5px;
    font-weight: 500;
    line-height: 1.35;
    text-align: left;
    cursor: pointer;
    animation: ttDealsPulse 2s cubic-bezier(0.4, 0, 0.2, 1) infinite;
    transition: background 0.15s ease;

    &:hover {
      background: #641920;
    }

    &:focus-visible {
      outline: 2px solid #7b1f25;
      outline-offset: 2px;
    }

    strong {
      font-weight: 700;
    }

    .tooltip-deals-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: #ffffff;
      box-shadow: 0 0 0 0 rgba(255, 255, 255, 0.7);
      flex-shrink: 0;
      animation: ttDealsDotPulse 2s cubic-bezier(0.4, 0, 0.2, 1) infinite;
    }

    /* the boxes: the icon of a present stands in the place of the dot */
    &.is-boxes,
    &.is-holiday {
      gap: 7px;
      padding-left: 11px;
    }

    .tooltip-deals-icon {
      width: 15px;
      height: 15px;
      margin: 0;
      color: #ffffff;
    }

    /* Several sale lines (the holiday deals and the boxes together): one pill,
       and the lines take turns in it. All lines stand in the same cell, so the
       pill is as wide as the longest line and does not change while they take
       turns; a shorter line stands in the middle. */
    &.is-turning {
      display: inline-grid;
      grid-template-columns: minmax(0, auto);
      align-items: center;
      justify-items: center;
      gap: 0;
      padding-left: 11px;
      /* the line that leaves and the line that comes are cut at the edge of the pill */
      overflow: hidden;
    }

    .tooltip-deals-line {
      grid-area: 1 / 1;
      display: inline-flex;
      align-items: center;
      gap: 7px;
      min-width: 0;
      opacity: 0;

      &.is-shown {
        opacity: 1;
      }

      /* the new line rolls in from below while the old one rolls out at the top */
      &.is-entering {
        animation: ttSaleLineIn 0.55s cubic-bezier(0.22, 0.61, 0.36, 1) both;
      }

      &.is-leaving {
        animation: ttSaleLineOut 0.55s cubic-bezier(0.22, 0.61, 0.36, 1) both;
      }
    }
  }

  /* With the sale line on top: one quiet row under it, the short text on the
     left and a very small green "Online" on the right */
  &.has-deals {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: 6px 10px;
    max-width: min(300px, calc(100vw - 32px));

    .tooltip-deals {
      grid-column: 1 / -1;
      grid-row: 1;
      justify-self: start;
    }

    .tooltip-text {
      grid-column: 1;
      grid-row: 2;
      padding-right: 0;
    }

    .tooltip-badge {
      grid-column: 2;
      grid-row: 2;
      justify-self: end;
      gap: 4px;
      font-size: 9px;
      line-height: 1.2;
      letter-spacing: 0.5px;
      color: #059669;
      white-space: nowrap;

      .pulse-dot {
        width: 5px;
        height: 5px;
        animation: none;
      }
    }

    .tooltip-close {
      top: 15px;
    }
  }

  .tooltip-close {
    position: absolute;
    top: 8px;
    right: 8px;
    background: transparent;
    border: none;
    color: #94a3b8;
    width: 22px;
    height: 22px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: all 0.15s ease;

    &:hover {
      color: #0f172a;
      background: #f1f5f9;
    }
  }
}

/* A reply arrived while the chat was closed: the bubble shows its first lines
   (three at most) under a small "New message" */
.tt-chat-tooltip.is-message {
  gap: 5px;
  max-width: min(300px, calc(100vw - 32px));

  .tooltip-badge {
    /* clear of the close button */
    padding-right: 22px;
  }

  .tooltip-message {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    overflow: hidden;
    padding-right: 0;
    font-weight: 500;
    overflow-wrap: anywhere;
  }
}

@keyframes ttDealsPulse {
  0% {
    box-shadow: 0 0 0 0 rgba(123, 31, 37, 0.5);
  }
  70% {
    box-shadow: 0 0 0 8px rgba(123, 31, 37, 0);
  }
  100% {
    box-shadow: 0 0 0 0 rgba(123, 31, 37, 0);
  }
}

@keyframes ttDealsDotPulse {
  0% {
    box-shadow: 0 0 0 0 rgba(255, 255, 255, 0.7);
  }
  70% {
    box-shadow: 0 0 0 5px rgba(255, 255, 255, 0);
  }
  100% {
    box-shadow: 0 0 0 0 rgba(255, 255, 255, 0);
  }
}

/* The sale lines taking turns in the pill (`.tooltip-deals.is-turning`) */
@keyframes ttSaleLineIn {
  0% {
    opacity: 0;
    transform: translateY(170%);
  }
  100% {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes ttSaleLineOut {
  0% {
    opacity: 1;
    transform: translateY(0);
  }
  100% {
    opacity: 0;
    transform: translateY(-170%);
  }
}

@media (prefers-reduced-motion: reduce) {
  .tt-chat-tooltip .tooltip-deals,
  .tt-chat-tooltip .tooltip-deals .tooltip-deals-dot {
    animation: none;
  }

  /* the lines still take turns, without the movement */
  .tt-chat-tooltip .tooltip-deals .tooltip-deals-line.is-entering,
  .tt-chat-tooltip .tooltip-deals .tooltip-deals-line.is-leaving {
    animation: none;
  }
}

@keyframes pulseGreen {
  0% {
    transform: scale(0.95);
    box-shadow: 0 0 0 0 rgba(16, 185, 129, 0.7);
  }
  70% {
    transform: scale(1);
    box-shadow: 0 0 0 6px rgba(16, 185, 129, 0);
  }
  100% {
    transform: scale(0.95);
    box-shadow: 0 0 0 0 rgba(16, 185, 129, 0);
  }
}

.tooltip-fade-enter-active,
.tooltip-fade-leave-active {
  transition: all 0.25s cubic-bezier(0.16, 1, 0.3, 1);
}

.tooltip-fade-enter-from,
.tooltip-fade-leave-to {
  opacity: 0;
  transform: translateY(8px) scale(0.96);
}

.tt-chat-toggle {
  position: relative;
  width: 58px;
  height: 58px;
  border-radius: 50%;
  background: linear-gradient(145deg, #1a3b3d, #255457);
  border: 1.5px solid rgba(255, 255, 255, 0.2);
  color: #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  box-shadow: 0 10px 25px -4px rgba(26, 59, 61, 0.4), 0 4px 10px -2px rgba(26, 59, 61, 0.25);
  transition: all 0.25s cubic-bezier(0.16, 1, 0.3, 1);
  padding: 0;

  &:hover {
    transform: scale(1.06) translateY(-2px);
    box-shadow: 0 14px 30px -4px rgba(26, 59, 61, 0.5), 0 6px 14px -2px rgba(26, 59, 61, 0.3);
  }

  &:active {
    transform: scale(0.96);
  }

  &.is-open {
    background: #0f172a;
    box-shadow: 0 8px 20px -2px rgba(15, 23, 42, 0.3);
  }

  .icon-box {
    display: flex;
    align-items: center;
    justify-content: center;
    transition: transform 0.2s ease;
  }

  /* New deals today: dot on the launcher */
  .toggle-deals-dot {
    position: absolute;
    top: 0;
    right: 0;
    width: 15px;
    height: 15px;
    border-radius: 50%;
    background: #7b1f25;
    border: 2px solid #ffffff;
    box-sizing: border-box;
    pointer-events: none;
  }

  /* Replies that arrived while the chat was closed: how many are waiting */
  .toggle-unread-badge {
    position: absolute;
    top: -4px;
    right: -4px;
    display: flex;
    align-items: center;
    justify-content: center;
    min-width: 22px;
    height: 22px;
    margin: 0;
    padding: 0 5px;
    background: #dc2626;
    border: 2px solid #ffffff;
    border-radius: 11px;
    box-shadow: 0 2px 6px rgba(15, 23, 42, 0.25);
    box-sizing: border-box;
    color: #ffffff;
    font-size: 12px;
    font-weight: 800;
    line-height: 1;
    font-variant-numeric: tabular-nums;
    pointer-events: none;
    animation: ttUnreadPop 0.35s cubic-bezier(0.16, 1, 0.3, 1);
  }

  .tt-chat-toggle-icon {
    width: 26px;
    height: 26px;
    display: block;
    color: #ffffff;
    filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.2));
  }
}

@keyframes ttUnreadPop {
  0% {
    transform: scale(0.4);
    opacity: 0;
  }
  100% {
    transform: scale(1);
    opacity: 1;
  }
}

@media (prefers-reduced-motion: reduce) {
  .tt-chat-toggle .toggle-unread-badge {
    animation: none;
  }
}
</style>