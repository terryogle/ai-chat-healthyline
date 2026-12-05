import { ChatOptions } from '../types';
import { Deal, DealsGroup, WallClock } from '../utils/deals';

/**
 * Google Sheet that feeds the Deals tab unless `dealsSheetUrl` / `dealsSheetId`
 * names one. Empty since v1.3.2: the widget reads no sheet. It sends no request
 * to Google and keeps no copy of a sheet in the browser; only the built-in boxes
 * are shown. To show deals from a sheet again, put its ID here (and rebuild) or
 * pass `dealsSheetId` in the options of the site snippet.
 */
export declare const DEFAULT_DEALS_SHEET_ID = "";
export declare const DEFAULT_DEALS_TIME_ZONE = "America/New_York";
export declare const DEFAULT_DEALS_LAUNCH_TIME = "09:00";
export declare const DEFAULT_DEALS_TITLE = "Holiday Sale";
export declare const DEFAULT_DEALS_TAB_LABEL = "Deals";
/** URL parameter for previewing another day, e.g. `?hl_deals_date=2026-11-18`. */
export declare const DEALS_PREVIEW_PARAM = "hl_deals_date";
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
export declare const DEALS_STYLES_MARK = "5";
export type DealsStatus = 'idle' | 'loading' | 'ready' | 'error';
/**
 * Reloads the sheet. Without `force` the call is skipped when the data was
 * requested a few seconds ago.
 */
export declare function refreshDeals(force?: boolean): Promise<void>;
/**
 * On the store itself: re-reads title, price and first picture of every box
 * from its product page, so the widget follows what is changed there.
 * A box whose page is gone (404) is no longer shown. When the store cannot be
 * asked (other site, no network, error page) the built-in copy stays.
 */
export declare function refreshBoxes(force?: boolean): Promise<void>;
/** Everything the block shows: the sheet and, on the store, the boxes. */
declare function refreshAll(force?: boolean): Promise<void>;
/**
 * True once the loaded stylesheet carries the mark of this script's styles.
 * Also used by the launcher before it shows something an older cached
 * `widget.css` has no styles for (the number and the bubble of a new reply).
 */
export declare function checkStyles(): boolean;
export declare function stopDeals(): void;
/** Called once by the chat plugin when the widget is created. */
export declare function startDeals(options: ChatOptions): void;
/**
 * Preview helper for testing: pretend "now" is another moment in the sale
 * time zone. Accepts `YYYY-MM-DD` or `YYYY-MM-DDTHH:mm`; `null` returns to the
 * real clock. Returns false when the value could not be understood.
 */
export declare function setDealsPreviewDate(value: string | null | undefined): boolean;
/** Remembers that the visitor has seen the latest drop and the boxes (hides the launcher dot). */
declare function markSeen(): void;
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
    /** Sheet deals launched in the latest daily drop (the boxes are not counted). */
    newToday: number;
    endLabel: string;
    /** Every launch day (sheet rows and the start day of the boxes) with its number of items. */
    days: Array<{
        date: string;
        label: string;
        count: number;
    }>;
}
/** Plain, non-reactive summary for the test page and for troubleshooting. */
export declare function getDealsSnapshot(): DealsSnapshot;
export declare function useDeals(): {
    /** Deals feature is switched on (it may still have nothing live). */
    isEnabled: import('vue').ComputedRef<boolean>;
    status: import('vue').Ref<DealsStatus, DealsStatus>;
    title: import('vue').ComputedRef<string>;
    tabLabel: import('vue').ComputedRef<string>;
    /** Only the built-in boxes are live: title, tab label and icon are theirs. */
    boxesOnly: import('vue').ComputedRef<boolean>;
    /** "deal" / "deals", or "box" / "boxes" while only the boxes are live. */
    noun: import('vue').ComputedRef<{
        one: string;
        many: string;
    }>;
    /** At least one deal is live right now. */
    hasDeals: import('vue').ComputedRef<boolean>;
    /** Live deals grouped by launch day, newest first. */
    groups: import('vue').ComputedRef<DealsGroup[]>;
    /** Deals from the latest drop, or from the most recent day that had one. */
    featuredDeals: import('vue').ComputedRef<Deal[]>;
    /** Number of sheet deals launched in the latest daily drop (the boxes are not counted). */
    newTodayCount: import('vue').ComputedRef<number>;
    endLabel: import('vue').ComputedRef<string>;
    hasUnseen: import('vue').ComputedRef<boolean>;
    isPreview: import('vue').ComputedRef<boolean>;
    markSeen: typeof markSeen;
    refresh: typeof refreshAll;
};
export {};
