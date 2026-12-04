import { Deal } from './deals';
import { PromoBox } from '../data/boxes';

/** What the store says about a box right now. */
export interface StoreBox {
    title: string;
    image: string;
    price: string;
    regularPrice: string;
}
/** `'gone'`: the product page does not exist any more, so the box is not shown. */
export type StoreBoxState = StoreBox | 'gone';
/** "The Gold Box – The Ultimate Wellness Collection" -> name "The Gold Box", tagline "The Ultimate Wellness Collection". */
export declare function splitBoxTitle(title: string): {
    name: string;
    tagline: string;
};
/** 105000 (cents) -> "$1,050.00": the way the store prints its prices. */
export declare function formatUsd(cents: number): string;
/** "$1,050.00" -> 105000 (cents); -1 when the text holds no price. */
export declare function priceCents(text: unknown): number;
/**
 * The boxes in the order they are shown: the most expensive first, by the price
 * that is on screen (the store's price when it is known). Boxes with the same
 * price keep their order; a box whose price cannot be read comes last.
 */
export declare function sortByPrice(deals: readonly Deal[]): Deal[];
/** `https://healthyline.com/products/gold-box?variant=1` -> `gold-box`; '' when the link is not a product page. */
export declare function productHandle(url: string): string;
/** True when this page belongs to the store the box links to: only there its product data can be read. */
export declare function isOnStore(link: string): boolean;
export declare function isStoreBox(value: unknown): value is StoreBox;
/**
 * Reads Shopify's product data (`/products/<handle>.js`: prices in cents).
 * Returns null when the answer is not a product, so the built-in copy stays.
 */
export declare function parseStoreProduct(data: unknown): StoreBox | null;
/**
 * Asks the store about one box. `'gone'` = the product page answers 404.
 * Any other problem (no network, an error page, an unexpected answer) gives
 * null: nothing is known, so nothing changes on screen.
 */
export declare function fetchStoreBox(handle: string, timeoutMs?: number): Promise<StoreBoxState | null>;
/** The list of a box without empty lines; spaces are tidied up. */
export declare function cleanIncludes(items: readonly string[] | undefined): string[];
/** `#1F6B4A`, `1f6b4a`, `#fff` -> `#1f6b4a`; '' when the value is not a hex colour. */
export declare function cleanColor(value: unknown): string;
/** How light a colour is, 0 (black) to 1 (white): the relative luminance of WCAG. -1 when it is not a colour. */
export declare function colorLuminance(value: unknown): number;
/** Contrast of white text on that colour, 1 to 21 (WCAG); 0 when it is not a colour. */
export declare function contrastWithWhite(value: unknown): number;
/** White text of normal size is readable from this contrast on (WCAG AA). */
export declare const READABLE_CONTRAST = 4.5;
/**
 * How the texts stand on a card of that colour:
 * `'dark'`  = a dark colour, the texts are white;
 * `'light'` = a light colour (white, cream ...), the texts stay dark;
 * `''`      = no colour of its own.
 */
export declare function colorTone(value: unknown): 'dark' | 'light' | '';
/**
 * A box as an item of the Deals block: it launches on `startDate` at the daily
 * launch time and stays through `endDate`. The store's answer, when there is
 * one, replaces the built-in title, price and picture.
 */
export declare function boxToDeal(box: PromoBox, store: StoreBoxState | undefined, startDate: string, endDate: string): Deal;
