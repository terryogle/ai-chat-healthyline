import { Deal } from './deals';
import { StoreBoxState } from './boxes';
import { HolidayDeal } from '../data/holidayDeals';

/** "$1,800.00" -> "$1,800": the store page of the deals writes whole dollars without cents. */
export declare function shortUsd(price: string): string;
/** "$1,800" -> 1800; NaN when the text is not a price. */
export declare function priceNumber(price: string): number;
/**
 * How much is saved, in whole percent: "$1,500" of "$2,050" -> 27.
 * 0 when there is nothing to compare or nothing is saved.
 */
export declare function savePercent(price: string, regularPrice: string): number;
/** The mark on the picture of a deal: "Save 50%"; '' when nothing is saved. */
export declare function saveBadge(price: string, regularPrice: string): string;
/** The largest saving among the deals, in percent (0 when none saves anything). */
export declare function largestSaving(deals: readonly Deal[]): number;
/**
 * A holiday deal as an item of the block: it is shown from `startDate` at the
 * daily launch time through `endDate`. The store's answer, when there is one,
 * replaces the two built-in prices and nothing else.
 */
export declare function holidayToDeal(deal: HolidayDeal, store: StoreBoxState | undefined, startDate: string, endDate: string): Deal;
