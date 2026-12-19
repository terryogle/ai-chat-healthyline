/**
 * Offer cards and holiday deals — helpers.
 *
 * The card of an offer (OfferCard.vue: the holiday deals, and the boxes on
 * Home) writes whole-dollar prices without cents and works out its mark
 * "Save N%" from the two prices it shows.
 *
 * The built-in holiday deals (`src/data/holidayDeals.ts`) are shown in the
 * `Deal` shape, like everything else in the block.
 *
 * On the store itself the widget asks the store for the current prices of
 * every deal (Shopify's public product data, `/products/<handle>.js`, read by
 * `fetchStoreBox` of `./boxes`). Only the two prices are taken from the answer:
 * name, line and picture stay the ones written in the widget. A deal whose
 * product page no longer exists is not shown.
 */
import type { Deal } from './deals';
import type { StoreBox, StoreBoxState } from './boxes';
import type { HolidayDeal } from '../data/holidayDeals';

/** "$1,800.00" -> "$1,800": the store page of the deals writes whole dollars without cents. */
export function shortUsd(price: string): string {
  return String(price || '').trim().replace(/\.00$/, '');
}

/** "$1,800" -> 1800; NaN when the text is not a price. */
export function priceNumber(price: string): number {
  const text: string = String(price || '').replace(/[^0-9.]/g, '');
  return text === '' ? NaN : Number(text);
}

/**
 * How much is saved, in whole percent: "$1,500" of "$2,050" -> 27.
 * 0 when there is nothing to compare or nothing is saved.
 */
export function savePercent(price: string, regularPrice: string): number {
  const now: number = priceNumber(price);
  const before: number = priceNumber(regularPrice);
  if (!Number.isFinite(now) || !Number.isFinite(before) || before <= 0 || now < 0 || now >= before) return 0;
  return Math.round((1 - now / before) * 100);
}

/** The mark on the picture of a deal: "Save 50%"; '' when nothing is saved. */
export function saveBadge(price: string, regularPrice: string): string {
  const percent: number = savePercent(price, regularPrice);
  return percent > 0 ? `Save ${percent}%` : '';
}

/** The largest saving among the deals, in percent (0 when none saves anything). */
export function largestSaving(deals: readonly Deal[]): number {
  let largest = 0;
  for (const deal of deals) {
    const percent: number = savePercent(deal.salePrice, deal.regularPrice);
    if (percent > largest) largest = percent;
  }
  return largest;
}

/**
 * A holiday deal as an item of the block: it is shown from `startDate` at the
 * daily launch time through `endDate`. The store's answer, when there is one,
 * replaces the two built-in prices and nothing else.
 */
export function holidayToDeal(
  deal: HolidayDeal,
  store: StoreBoxState | undefined,
  startDate: string,
  endDate: string,
): Deal {
  const live: StoreBox | null = store && store !== 'gone' ? store : null;
  const salePrice: string = live ? shortUsd(live.price) : deal.price;
  const regularPrice: string = live ? shortUsd(live.regularPrice) : deal.regularPrice;
  return {
    id: `holiday-${deal.handle}`,
    row: 0,
    date: startDate,
    endDate,
    kind: 'holiday',
    name: deal.name.replace(/\s+/g, ' ').trim(),
    description: deal.offer.replace(/\s+/g, ' ').trim(),
    image: deal.image,
    link: deal.link,
    regularPrice,
    salePrice,
  };
}
