/**
 * Deals tab — shared reactive store.
 *
 * One module-level store is shared by the launcher (tooltip line + dot) and by
 * the chat panel (Deals tab, Home carousel, header subtitle).
 *
 * The store keeps the whole sheet in memory and derives what is live "now"
 * from a ticking clock, so a new daily drop appears on its own at launch time
 * and edits made in the Google Sheet show up without rebuilding the widget.
 *
 * The December boxes (`src/data/boxes.ts`) are built into the widget and join
 * the same block on their start day; while they are the only thing that is
 * live, the block carries their name. They are a standing special, not a
 * daily drop: nothing about them is counted as "new today".
 *
 * The holiday deals (`src/data/holidayDeals.ts`) are a second built-in set.
 * They are kept apart from everything above: they have their own list and
 * their own block on Home. While they are live the tab is one feed of
 * everything on sale (OffersFeed.vue): the holiday deals first, then the boxes
 * (or the deals of a sheet), each part under its own heading.
 */
import { computed, ref } from 'vue';
import type { ChatOptions } from '../types';
import { BOXES, BOXES_END_DATE, BOXES_START_DATE, BOXES_TAB_LABEL, BOXES_TITLE } from '../data/boxes';
import { HOLIDAY_DEALS, HOLIDAY_END_DATE, HOLIDAY_START_DATE, HOLIDAY_TITLE } from '../data/holidayDeals';
import { boxToDeal, fetchStoreBox, isOnStore, isStoreBox, productHandle } from '../utils/boxes';
import type { StoreBoxState } from '../utils/boxes';
import { holidayToDeal, largestSaving } from '../utils/offers';
import {
  extractSheetGid,
  extractSheetId,
  fetchDeals,
  formatShortDate,
  getDealEndDate,
  getSaleDay,
  getWallClock,
  groupDealsByDay,
  parseLaunchTime,
  parsePreviewClock,
  selectLiveDeals,
  toIsoDate,
} from '../utils/deals';
import type { Deal, DealsGroup, DealsSchedule, WallClock } from '../utils/deals';

/**
 * Google Sheet that feeds the Deals tab unless `dealsSheetUrl` / `dealsSheetId`
 * names one. Empty since v1.3.2: the widget reads no sheet. It sends no request
 * to Google and keeps no copy of a sheet in the browser; only the built-in boxes
 * are shown. To show deals from a sheet again, put its ID here (and rebuild) or
 * pass `dealsSheetId` in the options of the site snippet.
 */
export const DEFAULT_DEALS_SHEET_ID = '';
export const DEFAULT_DEALS_TIME_ZONE = 'America/New_York';
export const DEFAULT_DEALS_LAUNCH_TIME = '09:00';
export const DEFAULT_DEALS_TITLE = 'Holiday Sale';
export const DEFAULT_DEALS_TAB_LABEL = 'Deals';
/** URL parameter for previewing another day, e.g. `?hl_deals_date=2026-11-18`. */
export const DEALS_PREVIEW_PARAM = 'hl_deals_date';

/**
 * `widget.js` and `widget.css` are two files with separate caches (CDN, browser),
 * so a visitor can receive this script next to an older stylesheet. The Deals
 * blocks are shown only when the loaded stylesheet carries this mark; until then
 * the widget stays exactly as it was before Deals existed, instead of showing
 * blocks without their styles.
 *
 * Must equal `--tt-chat-deals-styles` in `src/style.scss`. Change both together
 * whenever the Deals markup or its styles change.
 *
 * An addition that stays out of sight without its styles needs no new mark: the
 * button of a box in the tab (v1.3.3) carries `hidden` and is shown by the
 * stylesheet that draws it, so the boxes stay on screen next to the stylesheet
 * of v1.3.2 as well.
 */
export const DEALS_STYLES_MARK = '5';
const DEALS_STYLES_PROPERTY = '--tt-chat-deals-styles';
/**
 * The cards of the offers (OfferCard.vue: the holiday deals, and the boxes on
 * Home) have a mark of their own (`--tt-chat-offer-styles` in `src/style.scss`):
 * they are used only when the loaded stylesheet draws them. Next to the
 * stylesheet of an earlier version the widget shows the boxes on their earlier
 * cards and no holiday deals; the mark of the Deals styles above stays as it
 * is, so an earlier `widget.js` keeps showing the boxes next to this stylesheet.
 */
export const OFFER_STYLES_MARK = '1';
const OFFER_STYLES_PROPERTY = '--tt-chat-offer-styles';
/** Waits between the checks for a stylesheet that is still loading; later the minute tick takes over. */
const STYLES_CHECK_DELAYS_MS = [60, 140, 300, 500, 1000, 2000, 3000, 5000, 8000];

const DEFAULT_REFRESH_SECONDS = 300;
const MIN_REFRESH_SECONDS = 30;
/**
 * After a daily launch every open page re-reads the sheet (to catch last-minute
 * edits) at a random moment within this window, not all at the same second.
 */
const LAUNCH_REFRESH_SPREAD_MS = 45 * 1000;
/** Saved copies older than this are never shown, even if the sheet cannot be reached. */
const CACHE_MAX_AGE_MS = 24 * 60 * 60 * 1000;
/** Minimum pause between two requests triggered by the visitor (chat opened, tab focused). */
const MIN_REQUEST_GAP_MS = 20 * 1000;

/** The store is asked about the boxes (title, price, first picture) at most this often. */
const BOXES_REFRESH_MS = 10 * 60 * 1000;
const BOXES_CACHE_KEY = 'tt-chat-boxes:v1';
/** What the store answered about the holiday deals (their prices), kept for the next pages. */
const HOLIDAY_CACHE_KEY = 'tt-chat-holiday:v1';

const CACHE_KEY_PREFIX = 'tt-chat-deals:v2:';
/** Copies saved by earlier versions of the widget (other reading rules): removed on start. */
const OLD_CACHE_KEY_PREFIXES = ['tt-chat-deals:v1:'];
const SEEN_KEY = 'tt-chat-deals-seen';

export type DealsStatus = 'idle' | 'loading' | 'ready' | 'error';

/**
 * The two sets of the block: `'holiday'` = the holiday deals, `'main'` =
 * everything else (the boxes and the deals of a sheet).
 */
export type DealsSet = 'holiday' | 'main';

/** How the feed of the tab puts its cards: two in a row (default), or one under another (option `dealsLayout`). */
export type OffersLayout = 'list' | 'grid';

interface DealsConfig {
  enabled: boolean;
  /** The built-in boxes are switched on (option `showBoxes`). */
  boxes: boolean;
  /** Name of the boxes (option `boxesTitle`) and label of their tab (option `boxesTabLabel`). */
  boxesTitle: string;
  boxesTabLabel: string;
  /** The built-in holiday deals are switched on (option `showHolidayDeals`) and their name (option `holidayTitle`). */
  holiday: boolean;
  holidayTitle: string;
  /** How the feed of the tab puts its cards (option `dealsLayout`). */
  layout: OffersLayout;
  sheetId: string;
  gid: string;
  timeZone: string;
  launchHour: number;
  launchMinute: number;
  endDate: string | null;
  title: string;
  tabLabel: string;
  refreshMs: number;
  previewClock: WallClock | null;
}

function emptyConfig(): DealsConfig {
  return {
    enabled: false,
    boxes: true,
    boxesTitle: BOXES_TITLE,
    boxesTabLabel: BOXES_TAB_LABEL,
    holiday: true,
    holidayTitle: HOLIDAY_TITLE,
    layout: 'grid',
    sheetId: '',
    gid: '0',
    timeZone: DEFAULT_DEALS_TIME_ZONE,
    launchHour: 9,
    launchMinute: 0,
    endDate: null,
    title: DEFAULT_DEALS_TITLE,
    tabLabel: DEFAULT_DEALS_TAB_LABEL,
    refreshMs: DEFAULT_REFRESH_SECONDS * 1000,
    previewClock: null,
  };
}

/* ------------------------------- state ----------------------------------- */

const config = ref<DealsConfig>(emptyConfig());
const allDeals = ref<Deal[]>([]);
/** Merged blocks found in the sheet; null = that part could not be read (or nothing is loaded yet). */
const mergedBlocks = ref<number | null>(null);
const status = ref<DealsStatus>('idle');
const nowMs = ref(Date.now());
const seenDay = ref('');
/** Preview moment set at runtime (URL parameter or `setDealsPreviewDate`). */
const runtimePreview = ref<WallClock | null>(null);
/** The stylesheet with the Deals styles is loaded (see DEALS_STYLES_MARK). */
const stylesReady = ref(false);
/** What the store answered about the boxes; a box without an answer is shown from its built-in copy. */
const storeBoxes = ref<Record<string, StoreBoxState>>({});
/** The stylesheet that draws the cards of the offers is loaded (see OFFER_STYLES_MARK). */
const offerStylesReady = ref(false);
/** What the store answered about the holiday deals; a deal without an answer keeps its built-in prices. */
const storeHoliday = ref<Record<string, StoreBoxState>>({});

let lastSuccessAt = 0;
let lastAttemptAt = 0;
let inFlight: Promise<void> | null = null;
let clockTimer: ReturnType<typeof setTimeout> | null = null;
let launchRefreshTimer: ReturnType<typeof setTimeout> | null = null;
let refreshTimer: ReturnType<typeof setInterval> | null = null;
let visibilityHandler: (() => void) | null = null;
let stylesTimer: ReturnType<typeof setTimeout> | null = null;
let stylesLoadHandler: (() => void) | null = null;
let lastSaleDay = '';
let boxesCheckedAt = 0;
let boxesInFlight = false;
let holidayCheckedAt = 0;
let holidayInFlight = false;

/* ------------------------------ derived ---------------------------------- */

const clock = computed<WallClock>(
  () => runtimePreview.value || config.value.previewClock || getWallClock(nowMs.value, config.value.timeZone),
);

const schedule = computed<DealsSchedule>(() => ({
  launchHour: config.value.launchHour,
  launchMinute: config.value.launchMinute,
  endDate: config.value.endDate,
}));

/** The day whose drop is the latest one (changes at launch time, not at midnight). */
const saleDay = computed(() => getSaleDay(clock.value, schedule.value));

function isBox(deal: Deal): boolean {
  return deal.kind === 'box';
}

/**
 * The built-in boxes as items of the block: they launch on their start day and
 * stay through their last day. They keep the order of `BOXES` in
 * src/data/boxes.ts: the widget does not sort them.
 */
const boxDeals = computed<Deal[]>(() =>
  config.value.boxes
    ? BOXES.map((box) => boxToDeal(box, storeBoxes.value[box.handle], BOXES_START_DATE, BOXES_END_DATE))
    : [],
);

/** The boxes that are inside their dates right now. */
const scheduledBoxes = computed<Deal[]>(() => selectLiveDeals(boxDeals.value, clock.value, schedule.value));

const liveDeals = computed<Deal[]>(() => {
  if (!config.value.enabled || !stylesReady.value) return [];
  const sheet: Deal[] = selectLiveDeals(allDeals.value, clock.value, schedule.value);
  const boxes: Deal[] = scheduledBoxes.value;
  if (boxes.length === 0) return sheet;
  // A sheet row that links to one of the boxes would show that box twice: the box is shown once
  const handles = new Set<string>(boxes.map((box) => productHandle(box.link)));
  const isGone = (box: Deal): boolean => storeBoxes.value[productHandle(box.link)] === 'gone';
  return [
    ...sheet.filter((deal) => !handles.has(productHandle(deal.link))),
    ...boxes.filter((box) => !isGone(box)),
  ];
});

/** The boxes that are on screen right now. */
const liveBoxes = computed<Deal[]>(() => liveDeals.value.filter(isBox));

/** Only boxes are live right now: the block (tab, title, wording, icon) is named after them. */
const boxesOnly = computed<boolean>(() => liveDeals.value.length > 0 && liveBoxes.value.length === liveDeals.value.length);

/**
 * Live items by launch day, newest first. The boxes are a group of their own
 * that carries their name instead of a date; it stands at the place of their
 * start day, after the daily drop of that day (the same order as on Home).
 */
const groups = computed<DealsGroup[]>(() => {
  const boxes: Deal[] = liveBoxes.value;
  if (boxes.length === 0) return groupDealsByDay(liveDeals.value);
  const result: DealsGroup[] = groupDealsByDay(liveDeals.value.filter((deal) => !isBox(deal)));
  const group: DealsGroup = { date: boxes[0].date, label: config.value.boxesTitle, deals: boxes };
  const at: number = result.findIndex((other) => other.date < group.date);
  result.splice(at < 0 ? result.length : at, 0, group);
  return result;
});

/** Everything launched in the latest daily drop (the boxes too, on their start day). */
const todayDeals = computed<Deal[]>(() => liveDeals.value.filter((deal) => deal.date === saleDay.value));

/**
 * What the Home carousel shows: today's drop, or the most recent one.
 * The boxes are a standing special: on every day they are live they stay on
 * Home, after a newer drop of the sheet when there is one.
 */
const featuredDeals = computed<Deal[]>(() => {
  const latest: Deal[] =
    todayDeals.value.length > 0 ? todayDeals.value : groups.value.length > 0 ? groups.value[0].deals : [];
  const boxes: Deal[] = liveBoxes.value;
  if (boxes.length === 0 || latest.some(isBox)) return latest;
  return [...latest, ...boxes];
});

const hasDeals = computed(() => liveDeals.value.length > 0);
/** Sheet deals launched in the latest daily drop. The boxes are never counted as "new today". */
const newTodayCount = computed(() => todayDeals.value.filter((deal) => !isBox(deal)).length);

/** Last day of the sale for the deals that are live now, e.g. `Nov 30`. */
const endLabel = computed(() => {
  let end = '';
  for (const deal of liveDeals.value) {
    const dealEnd = getDealEndDate(deal, schedule.value);
    if (dealEnd > end) end = dealEnd;
  }
  return end ? formatShortDate(end) : '';
});

/* ---- the holiday deals: a set of their own, apart from everything above ---- */

/** The built-in holiday deals as items of the block, in the order of `HOLIDAY_DEALS`. */
const holidayAll = computed<Deal[]>(() =>
  config.value.holiday
    ? HOLIDAY_DEALS.map((deal) =>
        holidayToDeal(deal, storeHoliday.value[deal.handle], HOLIDAY_START_DATE, HOLIDAY_END_DATE),
      )
    : [],
);

/** The holiday deals that are inside their dates right now. */
const scheduledHoliday = computed<Deal[]>(() => selectLiveDeals(holidayAll.value, clock.value, schedule.value));

/** The holiday deals that are on screen right now (none while their styles are not loaded). */
const liveHoliday = computed<Deal[]>(() => {
  if (!config.value.enabled || !stylesReady.value || !offerStylesReady.value) return [];
  return scheduledHoliday.value.filter((deal) => storeHoliday.value[productHandle(deal.link)] !== 'gone');
});

const hasHoliday = computed<boolean>(() => liveHoliday.value.length > 0);
/** Something of the block is live: the holiday deals, the boxes or the deals of a sheet. */
const hasAny = computed<boolean>(() => hasHoliday.value || liveDeals.value.length > 0);
/** How the feed of the tab puts its cards: two in a row, or one under another. */
const offersLayout = computed<OffersLayout>(() => config.value.layout);

const holidayTitle = computed<string>(() => config.value.holidayTitle);
/** Last day of the holiday deals, e.g. `Dec 31`. */
const holidayEndLabel = computed<string>(() => {
  let end = '';
  for (const deal of liveHoliday.value) {
    const dealEnd: string = getDealEndDate(deal, schedule.value);
    if (dealEnd > end) end = dealEnd;
  }
  return end ? formatShortDate(end) : '';
});
/** The largest saving among the holiday deals on screen, in percent (0 = none). */
const holidayUpTo = computed<number>(() => largestSaving(liveHoliday.value));

/** The holiday deals are on and the visitor has not opened the chat since they started. */
const holidayUnseen = computed<boolean>(() => hasHoliday.value && seenDay.value < HOLIDAY_START_DATE);

/** Launch day of the newest thing the launcher announces; '' while nothing is live. */
const latestDrop = computed<string>(() => {
  const main: string = liveDeals.value.length > 0 && groups.value.length > 0 ? groups.value[0].date : '';
  const holiday: string = hasHoliday.value ? HOLIDAY_START_DATE : '';
  return holiday > main ? holiday : main;
});

const title = computed(() => (boxesOnly.value ? config.value.boxesTitle : config.value.title));
// The tab is named after the boxes only while they are all there is in it
const tabLabel = computed(() =>
  boxesOnly.value && !hasHoliday.value ? config.value.boxesTabLabel : config.value.tabLabel,
);
/** What one item of the block is called in the wording of the widget. */
const noun = computed<{ one: string; many: string }>(() =>
  boxesOnly.value ? { one: 'box', many: 'boxes' } : { one: 'deal', many: 'deals' },
);
const isEnabled = computed(() => config.value.enabled);
const isPreview = computed(() => !!(runtimePreview.value || config.value.previewClock));

/** The boxes are on and the visitor has not opened the chat since they started. */
const boxesUnseen = computed(() => liveBoxes.value.length > 0 && seenDay.value < BOXES_START_DATE);

/** True until the visitor has opened the chat after the latest drop (or since the boxes or the holiday deals started). */
const hasUnseen = computed(
  () => (newTodayCount.value > 0 && seenDay.value !== saleDay.value) || boxesUnseen.value || holidayUnseen.value,
);

/* ------------------------------ storage ---------------------------------- */

function cacheKey(): string {
  return `${CACHE_KEY_PREFIX}${config.value.sheetId}:${config.value.gid}`;
}

function readCache(): { at: number; deals: Deal[]; mergedBlocks: number | null } | null {
  try {
    const raw = window.localStorage.getItem(cacheKey());
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.at !== 'number' || !Array.isArray(parsed.deals)) return null;
    const age = Date.now() - parsed.at;
    if (age < 0 || age > CACHE_MAX_AGE_MS) return null;
    const deals = (parsed.deals as Deal[]).filter(
      (deal) => deal && typeof deal.date === 'string' && typeof deal.name === 'string' && typeof deal.id === 'string',
    );
    return { at: parsed.at, deals, mergedBlocks: typeof parsed.merged === 'number' ? parsed.merged : null };
  } catch {
    return null;
  }
}

function writeCache(deals: Deal[], merged: number | null): void {
  try {
    window.localStorage.setItem(cacheKey(), JSON.stringify({ at: Date.now(), deals, merged }));
  } catch {
    // Storage may be blocked or full: the widget simply refetches next time.
  }
}

/**
 * No sheet is read: removes every copy of a sheet that this or an earlier
 * version of the widget saved in this browser (the deals of a past sale).
 */
function dropSheetCaches(): void {
  try {
    const storage = window.localStorage;
    const prefixes = [CACHE_KEY_PREFIX, ...OLD_CACHE_KEY_PREFIXES];
    const stale: string[] = [];
    for (let index = 0; index < storage.length; index++) {
      const key = storage.key(index);
      if (key && prefixes.some((prefix) => key.startsWith(prefix))) stale.push(key);
    }
    for (const key of stale) storage.removeItem(key);
  } catch {
    // Storage may be blocked: then nothing was saved either.
  }
}

function dropOldCaches(): void {
  try {
    const suffix = `${config.value.sheetId}:${config.value.gid}`;
    for (const prefix of OLD_CACHE_KEY_PREFIXES) window.localStorage.removeItem(`${prefix}${suffix}`);
  } catch {
    // Ignore storage issues
  }
}

function readSeenDay(): string {
  try {
    return window.localStorage.getItem(SEEN_KEY) || '';
  } catch {
    return '';
  }
}

function readBoxesCache(): { at: number; boxes: Record<string, StoreBoxState> } | null {
  try {
    const raw: string | null = window.localStorage.getItem(BOXES_CACHE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const record = parsed as { at?: unknown; boxes?: unknown };
    if (typeof record.at !== 'number' || typeof record.boxes !== 'object' || record.boxes === null) return null;
    const age: number = Date.now() - record.at;
    if (age < 0 || age > CACHE_MAX_AGE_MS) return null;
    const saved = record.boxes as Record<string, unknown>;
    const boxes: Record<string, StoreBoxState> = {};
    for (const box of BOXES) {
      const value: unknown = saved[box.handle];
      if (value === 'gone') boxes[box.handle] = 'gone';
      else if (isStoreBox(value)) boxes[box.handle] = value;
    }
    return { at: record.at, boxes };
  } catch {
    return null;
  }
}

function writeBoxesCache(boxes: Record<string, StoreBoxState>): void {
  try {
    window.localStorage.setItem(BOXES_CACHE_KEY, JSON.stringify({ at: Date.now(), boxes }));
  } catch {
    // Storage may be blocked or full: the store is simply asked again on the next page.
  }
}

function readHolidayCache(): { at: number; deals: Record<string, StoreBoxState> } | null {
  try {
    const raw: string | null = window.localStorage.getItem(HOLIDAY_CACHE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const record = parsed as { at?: unknown; deals?: unknown };
    if (typeof record.at !== 'number' || typeof record.deals !== 'object' || record.deals === null) return null;
    const age: number = Date.now() - record.at;
    if (age < 0 || age > CACHE_MAX_AGE_MS) return null;
    const saved = record.deals as Record<string, unknown>;
    const deals: Record<string, StoreBoxState> = {};
    for (const deal of HOLIDAY_DEALS) {
      const value: unknown = saved[deal.handle];
      if (value === 'gone') deals[deal.handle] = 'gone';
      else if (isStoreBox(value)) deals[deal.handle] = value;
    }
    return { at: record.at, deals };
  } catch {
    return null;
  }
}

function writeHolidayCache(deals: Record<string, StoreBoxState>): void {
  try {
    window.localStorage.setItem(HOLIDAY_CACHE_KEY, JSON.stringify({ at: Date.now(), deals }));
  } catch {
    // Storage may be blocked or full: the store is simply asked again on the next page.
  }
}

/* ------------------------------ loading ---------------------------------- */

/**
 * Reloads the sheet. Without `force` the call is skipped when the data was
 * requested a few seconds ago.
 */
export function refreshDeals(force = false): Promise<void> {
  const current = config.value;
  if (!current.enabled || !current.sheetId || typeof fetch !== 'function') return Promise.resolve();
  if (inFlight) return inFlight;
  if (!force && Date.now() - lastAttemptAt < MIN_REQUEST_GAP_MS) return Promise.resolve();

  lastAttemptAt = Date.now();
  if (status.value !== 'ready') status.value = 'loading';
  const requestedSheet = `${current.sheetId}:${current.gid}`;
  const year = Number(clock.value.date.slice(0, 4));

  inFlight = fetchDeals(current.sheetId, current.gid, year)
    .then((sheet) => {
      // Ignore the answer if the widget was reconfigured in the meantime.
      if (`${config.value.sheetId}:${config.value.gid}` !== requestedSheet) return;
      allDeals.value = sheet.deals;
      mergedBlocks.value = sheet.mergedBlocks;
      status.value = 'ready';
      lastSuccessAt = Date.now();
      writeCache(sheet.deals, sheet.mergedBlocks);
    })
    .catch(() => {
      // Keep whatever is already on screen; report an error only if there is nothing.
      if (`${config.value.sheetId}:${config.value.gid}` !== requestedSheet) return;
      if (status.value !== 'ready') status.value = 'error';
    })
    .then(() => {
      inFlight = null;
    });
  return inFlight;
}

function isPageVisible(): boolean {
  return typeof document === 'undefined' || document.visibilityState !== 'hidden';
}

/* -------------------------------- boxes ---------------------------------- */

/** The store prints prices in US dollars for this visitor (the built-in prices are in dollars). */
function storeShowsUsd(): boolean {
  const shop = (window as Window & { Shopify?: { currency?: { active?: unknown } } }).Shopify;
  const active: unknown = shop && shop.currency ? shop.currency.active : undefined;
  return typeof active !== 'string' || active.toUpperCase() === 'USD';
}

/**
 * On the store itself: re-reads title, price and first picture of every box
 * from its product page, so the widget follows what is changed there.
 * A box whose page is gone (404) is no longer shown. When the store cannot be
 * asked (other site, no network, error page) the built-in copy stays.
 */
export function refreshBoxes(force = false): Promise<void> {
  const current = config.value;
  if (!current.enabled || !current.boxes) return Promise.resolve();
  if (typeof window === 'undefined' || typeof fetch !== 'function') return Promise.resolve();
  // Only while the boxes are inside their dates (by the real or the previewed clock)
  if (boxesInFlight || scheduledBoxes.value.length === 0) return Promise.resolve();
  if (!force && Date.now() - boxesCheckedAt < BOXES_REFRESH_MS) return Promise.resolve();
  const boxes = BOXES.filter((box) => isOnStore(box.link));
  if (boxes.length === 0 || !storeShowsUsd()) return Promise.resolve();

  boxesInFlight = true;
  boxesCheckedAt = Date.now();
  return Promise.all(boxes.map((box) => fetchStoreBox(box.handle)))
    .then((answers) => {
      const next: Record<string, StoreBoxState> = { ...storeBoxes.value };
      let known = 0;
      answers.forEach((answer, index) => {
        if (answer === null) return;
        next[boxes[index].handle] = answer;
        known += 1;
      });
      if (known > 0) {
        storeBoxes.value = next;
        writeBoxesCache(next);
      }
    })
    .catch(() => {
      // Nothing is known: whatever is on screen stays.
    })
    .then(() => {
      boxesInFlight = false;
    });
}

/**
 * On the store itself: re-reads the prices of every holiday deal from its
 * product page, so the widget follows what is changed there. A deal whose page
 * is gone (404) is no longer shown. When the store cannot be asked (other
 * site, no network, error page) the built-in prices stay.
 */
export function refreshHoliday(force = false): Promise<void> {
  const current = config.value;
  if (!current.enabled || !current.holiday) return Promise.resolve();
  if (typeof window === 'undefined' || typeof fetch !== 'function') return Promise.resolve();
  // Only while the deals are inside their dates (by the real or the previewed clock)
  if (holidayInFlight || scheduledHoliday.value.length === 0) return Promise.resolve();
  if (!force && Date.now() - holidayCheckedAt < BOXES_REFRESH_MS) return Promise.resolve();
  const deals = HOLIDAY_DEALS.filter((deal) => isOnStore(deal.link));
  if (deals.length === 0 || !storeShowsUsd()) return Promise.resolve();

  holidayInFlight = true;
  holidayCheckedAt = Date.now();
  return Promise.all(deals.map((deal) => fetchStoreBox(deal.handle)))
    .then((answers) => {
      const next: Record<string, StoreBoxState> = { ...storeHoliday.value };
      let known = 0;
      answers.forEach((answer, index) => {
        if (answer === null) return;
        next[deals[index].handle] = answer;
        known += 1;
      });
      if (known > 0) {
        storeHoliday.value = next;
        writeHolidayCache(next);
      }
    })
    .catch(() => {
      // Nothing is known: whatever is on screen stays.
    })
    .then(() => {
      holidayInFlight = false;
    });
}

/** Everything the block shows: the sheet and, on the store, the boxes and the holiday deals. */
function refreshAll(force = false): Promise<void> {
  refreshBoxes();
  refreshHoliday();
  return refreshDeals(force);
}

/* ------------------------------- styles ---------------------------------- */

/**
 * True once the loaded stylesheet carries the mark of this script's styles.
 * Also used by the launcher before it shows something an older cached
 * `widget.css` has no styles for (the number and the bubble of a new reply).
 */
export function checkStyles(): boolean {
  if (stylesReady.value) return true;
  if (typeof document === 'undefined' || typeof getComputedStyle !== 'function') return false;
  try {
    const style: CSSStyleDeclaration = getComputedStyle(document.documentElement);
    const mark = style.getPropertyValue(DEALS_STYLES_PROPERTY).trim();
    if (mark === DEALS_STYLES_MARK) {
      // both marks stand in the same stylesheet: they are read at the same moment
      offerStylesReady.value = style.getPropertyValue(OFFER_STYLES_PROPERTY).trim() === OFFER_STYLES_MARK;
      stylesReady.value = true;
    }
  } catch {
    /* not readable now: checked again later */
  }
  return stylesReady.value;
}

function stopStylesWatch(): void {
  if (stylesTimer) clearTimeout(stylesTimer);
  stylesTimer = null;
  if (stylesLoadHandler && typeof window !== 'undefined') {
    window.removeEventListener('load', stylesLoadHandler);
  }
  stylesLoadHandler = null;
}

/** The stylesheet may still be on its way (it is a separate file): look again a few times. */
function watchStyles(): void {
  stopStylesWatch();
  if (checkStyles()) return;

  let attempt = 0;
  const again = (): void => {
    stylesTimer = null;
    if (checkStyles()) {
      stopStylesWatch();
      return;
    }
    if (attempt < STYLES_CHECK_DELAYS_MS.length) {
      stylesTimer = setTimeout(again, STYLES_CHECK_DELAYS_MS[attempt]);
      attempt += 1;
    }
  };
  stylesLoadHandler = () => {
    if (checkStyles()) stopStylesWatch();
  };
  window.addEventListener('load', stylesLoadHandler);
  again();
}

/**
 * Re-reads the clock. All rows of the sheet are already in memory, so when the
 * launch time passes the new drop shows up at once, without a request.
 */
function tick(): void {
  nowMs.value = Date.now();
  checkStyles();
  if (lastSaleDay && saleDay.value !== lastSaleDay) {
    // A new drop just went live (or the sale just ended): also pick up any
    // last-minute edits made in the sheet.
    if (launchRefreshTimer) clearTimeout(launchRefreshTimer);
    launchRefreshTimer = setTimeout(() => {
      launchRefreshTimer = null;
      if (isPageVisible()) refreshAll(true);
    }, 1000 + Math.random() * LAUNCH_REFRESH_SPREAD_MS);
  }
  lastSaleDay = saleDay.value;
}

/** Wakes up right after every full minute, so a drop appears exactly at launch time. */
function scheduleTick(): void {
  const untilNextMinute = 60000 - (Date.now() % 60000);
  clockTimer = setTimeout(() => {
    tick();
    scheduleTick();
  }, untilNextMinute + 200);
}

/* ------------------------------ lifecycle -------------------------------- */

export function stopDeals(): void {
  if (clockTimer) clearTimeout(clockTimer);
  if (launchRefreshTimer) clearTimeout(launchRefreshTimer);
  if (refreshTimer) clearInterval(refreshTimer);
  clockTimer = null;
  launchRefreshTimer = null;
  refreshTimer = null;
  stopStylesWatch();
  if (visibilityHandler && typeof document !== 'undefined') {
    document.removeEventListener('visibilitychange', visibilityHandler);
  }
  visibilityHandler = null;
}

function readPreviewFromUrl(): WallClock | null {
  try {
    const value = new URLSearchParams(window.location.search).get(DEALS_PREVIEW_PARAM);
    return parsePreviewClock(value);
  } catch {
    return null;
  }
}

function buildConfig(options: ChatOptions): DealsConfig {
  const base = emptyConfig();
  const source = (options.dealsSheetUrl || options.dealsSheetId || DEFAULT_DEALS_SHEET_ID).trim();
  const sheetId = extractSheetId(source);
  const gid = String(options.dealsSheetGid ?? '').trim() || extractSheetGid(source) || '0';
  const [launchHour, launchMinute] = parseLaunchTime(options.dealsLaunchTime || DEFAULT_DEALS_LAUNCH_TIME);

  let endDate: string | null = null;
  const endMatch = String(options.dealsEndDate ?? '').trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (endMatch) endDate = toIsoDate(Number(endMatch[1]), Number(endMatch[2]), Number(endMatch[3]));

  const refreshSeconds = Number(options.dealsRefreshSeconds ?? DEFAULT_REFRESH_SECONDS);
  const refreshMs =
    Number.isFinite(refreshSeconds) && refreshSeconds > 0
      ? Math.max(MIN_REFRESH_SECONDS, refreshSeconds) * 1000
      : 0;

  return {
    ...base,
    // The block is on when it has something to show: a sheet to read, the built-in boxes or the holiday deals.
    enabled:
      options.showDeals !== false &&
      (!!sheetId || options.showBoxes !== false || options.showHolidayDeals !== false),
    boxes: options.showBoxes !== false,
    boxesTitle: (options.boxesTitle || '').trim() || BOXES_TITLE,
    boxesTabLabel: (options.boxesTabLabel || '').trim() || BOXES_TAB_LABEL,
    holiday: options.showHolidayDeals !== false,
    holidayTitle: (options.holidayTitle || '').trim() || HOLIDAY_TITLE,
    layout: options.dealsLayout === 'list' ? 'list' : 'grid',
    sheetId,
    gid,
    timeZone: (options.dealsTimeZone || '').trim() || DEFAULT_DEALS_TIME_ZONE,
    launchHour,
    launchMinute,
    endDate,
    title: (options.dealsTitle || '').trim() || DEFAULT_DEALS_TITLE,
    tabLabel: (options.dealsTabLabel || '').trim() || DEFAULT_DEALS_TAB_LABEL,
    refreshMs,
    previewClock: parsePreviewClock(options.dealsPreviewDate),
  };
}

/** Called once by the chat plugin when the widget is created. */
export function startDeals(options: ChatOptions): void {
  stopDeals();

  const next = buildConfig(options);
  const sheetChanged = next.sheetId !== config.value.sheetId || next.gid !== config.value.gid;
  config.value = next;

  if (sheetChanged) {
    allDeals.value = [];
    mergedBlocks.value = null;
    status.value = 'idle';
    lastSuccessAt = 0;
    lastAttemptAt = 0;
  }

  // No sheet (the default): there is nothing to load, and the deals that an
  // earlier version saved in this browser are not kept any longer.
  if (!next.sheetId) {
    allDeals.value = [];
    mergedBlocks.value = null;
    status.value = 'ready';
    if (typeof window !== 'undefined') dropSheetCaches();
  }

  if (!next.enabled || typeof window === 'undefined') return;

  watchStyles();
  runtimePreview.value = options.dealsAllowUrlPreview === false ? null : readPreviewFromUrl();
  seenDay.value = readSeenDay();
  nowMs.value = Date.now();
  lastSaleDay = saleDay.value;

  // Boxes: start from what the store answered on the previous page, then ask again when that is old
  const savedBoxes = readBoxesCache();
  if (savedBoxes) {
    storeBoxes.value = savedBoxes.boxes;
    boxesCheckedAt = savedBoxes.at;
  }
  refreshBoxes();

  // Holiday deals: the same, with their own saved answers
  const savedHoliday = readHolidayCache();
  if (savedHoliday) {
    storeHoliday.value = savedHoliday.deals;
    holidayCheckedAt = savedHoliday.at;
  }
  refreshHoliday();

  // While browsing from page to page a visitor re-reads the sheet at most once
  // per refresh interval: the copy saved by the previous page is shown at once
  // and is only refreshed when it is older than that. (Opening the chat and the
  // daily launch moment always ask for the latest sheet, see below.)
  const freshMs = next.refreshMs > 0 ? next.refreshMs : DEFAULT_REFRESH_SECONDS * 1000;
  let cacheIsFresh = false;
  if (sheetChanged) {
    dropOldCaches();
    const cached = readCache();
    if (cached) {
      allDeals.value = cached.deals;
      mergedBlocks.value = cached.mergedBlocks;
      status.value = 'ready';
      lastSuccessAt = cached.at;
      cacheIsFresh = Date.now() - cached.at < freshMs;
    }
  }
  if (!cacheIsFresh) refreshDeals(true);

  scheduleTick();
  if (next.refreshMs > 0) {
    refreshTimer = setInterval(() => {
      if (isPageVisible()) refreshAll(true);
    }, next.refreshMs);
  }

  visibilityHandler = () => {
    if (!isPageVisible()) return;
    tick();
    // Coming back to the page after a while: make sure the list is current.
    refreshBoxes();
    refreshHoliday();
    if (Date.now() - lastSuccessAt > freshMs) refreshDeals();
  };
  document.addEventListener('visibilitychange', visibilityHandler);
}

/**
 * Preview helper for testing: pretend "now" is another moment in the sale
 * time zone. Accepts `YYYY-MM-DD` or `YYYY-MM-DDTHH:mm`; `null` returns to the
 * real clock. Returns false when the value could not be understood.
 */
export function setDealsPreviewDate(value: string | null | undefined): boolean {
  if (value === null || value === undefined || value === '') {
    runtimePreview.value = null;
    nowMs.value = Date.now();
    lastSaleDay = saleDay.value;
    return true;
  }
  const parsed = parsePreviewClock(value);
  if (!parsed) return false;
  runtimePreview.value = parsed;
  lastSaleDay = saleDay.value;
  refreshBoxes();
  refreshHoliday();
  return true;
}

/** Remembers that the visitor has seen the latest drop and the boxes (hides the launcher dot). */
function markSeen(): void {
  if (!hasUnseen.value) return;
  seenDay.value = saleDay.value;
  // A previewed day must not change what the visitor has really seen.
  if (isPreview.value) return;
  try {
    window.localStorage.setItem(SEEN_KEY, saleDay.value);
  } catch {
    // Ignore storage issues
  }
}

export interface DealsSnapshot {
  enabled: boolean;
  status: DealsStatus;
  sheetId: string;
  gid: string;
  timeZone: string;
  launchTime: string;
  /** "Now" in the sale time zone (the previewed moment when a preview is active). */
  clock: WallClock;
  isPreview: boolean;
  /** Merged blocks found in the sheet; null when they could not be read. */
  mergedBlocks: number | null;
  /** False while the loaded stylesheet has no Deals styles: nothing is shown then. */
  stylesReady: boolean;
  /** Rows read from the sheet / items that are live at `clock` (sheet rows and boxes). */
  totalDeals: number;
  liveDeals: number;
  /** Built-in boxes that are switched on (0 when `showBoxes` is false). */
  boxes: number;
  /** Boxes that are shown at `clock`. */
  liveBoxes: number;
  /** Only boxes are live at `clock`: the block is named after them. */
  boxesOnly: boolean;
  /** First and last day of the boxes (ISO). */
  boxesStart: string;
  boxesEnd: string;
  /** Name of the boxes and label of their tab. */
  boxesTitle: string;
  boxesTabLabel: string;
  /** Built-in holiday deals that are switched on (0 when `showHolidayDeals` is false). */
  holiday: number;
  /** Holiday deals that are shown at `clock`. */
  liveHoliday: number;
  /** First and last day of the holiday deals (ISO) and their name. */
  holidayStart: string;
  holidayEnd: string;
  holidayTitle: string;
  /** Label of the tab at `clock`. */
  tabLabel: string;
  /** Sheet deals launched in the latest daily drop (the boxes are not counted). */
  newToday: number;
  endLabel: string;
  /** Every launch day (sheet rows and the start day of the boxes) with its number of items. */
  days: Array<{ date: string; label: string; count: number }>;
}

/** Plain, non-reactive summary for the test page and for troubleshooting. */
export function getDealsSnapshot(): DealsSnapshot {
  const current = config.value;
  const counts = new Map<string, number>();
  for (const deal of allDeals.value) counts.set(deal.date, (counts.get(deal.date) || 0) + 1);
  for (const box of boxDeals.value) counts.set(box.date, (counts.get(box.date) || 0) + 1);
  for (const deal of holidayAll.value) counts.set(deal.date, (counts.get(deal.date) || 0) + 1);
  const pad = (n: number) => (n < 10 ? `0${n}` : String(n));
  return {
    enabled: current.enabled,
    status: status.value,
    sheetId: current.sheetId,
    gid: current.gid,
    timeZone: current.timeZone,
    launchTime: `${pad(current.launchHour)}:${pad(current.launchMinute)}`,
    clock: { ...clock.value },
    isPreview: isPreview.value,
    mergedBlocks: mergedBlocks.value,
    stylesReady: checkStyles(),
    totalDeals: allDeals.value.length,
    liveDeals: liveDeals.value.length,
    boxes: boxDeals.value.length,
    liveBoxes: liveBoxes.value.length,
    boxesOnly: boxesOnly.value,
    boxesStart: BOXES_START_DATE,
    boxesEnd: BOXES_END_DATE,
    boxesTitle: current.boxesTitle,
    boxesTabLabel: current.boxesTabLabel,
    holiday: holidayAll.value.length,
    liveHoliday: liveHoliday.value.length,
    holidayStart: HOLIDAY_START_DATE,
    holidayEnd: HOLIDAY_END_DATE,
    holidayTitle: current.holidayTitle,
    tabLabel: tabLabel.value,
    newToday: newTodayCount.value,
    endLabel: endLabel.value,
    days: Array.from(counts.keys())
      .sort()
      .map((date) => ({ date, label: formatShortDate(date), count: counts.get(date) as number })),
  };
}

export function useDeals() {
  return {
    /** Deals feature is switched on (it may still have nothing live). */
    isEnabled,
    status,
    title,
    tabLabel,
    /** Only the built-in boxes are live: title, tab label and icon are theirs. */
    boxesOnly,
    /** "deal" / "deals", or "box" / "boxes" while only the boxes are live. */
    noun,
    /** At least one deal is live right now. */
    hasDeals,
    /** Live deals grouped by launch day, newest first. */
    groups,
    /** Deals from the latest drop, or from the most recent day that had one. */
    featuredDeals,
    /** Number of sheet deals launched in the latest daily drop (the boxes are not counted). */
    newTodayCount,
    endLabel,
    hasUnseen,
    isPreview,
    markSeen,
    refresh: refreshAll,
    /** The holiday deals that are on screen, in the order of the store page. */
    holidayDeals: liveHoliday,
    hasHoliday,
    holidayTitle,
    holidayEndLabel,
    /** The largest saving among them, in percent (0 = none). */
    holidayUpTo,
    /** Something of the block is live: the holiday deals, the boxes or the deals of a sheet. */
    hasAny,
    /** How the feed of the tab puts its cards: `'grid'` or `'list'` (option `dealsLayout`). */
    offersLayout,
    /** Launch day of the newest thing the launcher announces; '' while nothing is live. */
    latestDrop,
    /** The loaded stylesheet draws the cards of the offers (OfferCard.vue). */
    offerCards: offerStylesReady,
  };
}
