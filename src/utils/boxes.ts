/**
 * Boxes — helpers.
 *
 * The built-in boxes (`src/data/boxes.ts`) are shown by the same block as the
 * sheet deals, so every box is turned into the `Deal` shape here.
 *
 * On the store itself the widget also asks the store for the current title,
 * price and first picture of every box (Shopify's public product data,
 * `/products/<handle>.js`). That keeps the widget equal to the product page
 * when something is changed there, and a box whose page no longer exists is
 * not shown. Everywhere else (test page, demo) the built-in copy is used.
 *
 * The "What's included" list of a box is always the one written in
 * `src/data/boxes.ts`: it is shown exactly as it stands there. The colour of
 * a box is also written there.
 */
import { cleanUrl } from './deals';
import type { Deal } from './deals';
import type { PromoBox } from '../data/boxes';

/** What the store says about a box right now. */
export interface StoreBox {
  title: string;
  image: string;
  price: string;
  regularPrice: string;
}

/** `'gone'`: the product page does not exist any more, so the box is not shown. */
export type StoreBoxState = StoreBox | 'gone';

/** A dash between spaces separates the name of a box from its tagline. */
const TITLE_SEPARATOR = /\s+[–—-]\s+/;

/** "The Gold Box – The Ultimate Wellness Collection" -> name "The Gold Box", tagline "The Ultimate Wellness Collection". */
export function splitBoxTitle(title: string): { name: string; tagline: string } {
  const text: string = title.replace(/\s+/g, ' ').trim();
  const match: RegExpExecArray | null = TITLE_SEPARATOR.exec(text);
  if (!match || match.index === 0) return { name: text, tagline: '' };
  const name: string = text.slice(0, match.index).trim();
  const tagline: string = text.slice(match.index + match[0].length).trim();
  return tagline ? { name, tagline } : { name: text, tagline: '' };
}

/** 105000 (cents) -> "$1,050.00": the way the store prints its prices. */
export function formatUsd(cents: number): string {
  const total: number = Math.round(cents);
  const dollars: string = String(Math.floor(total / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const rest: number = total % 100;
  return `$${dollars}.${rest < 10 ? '0' : ''}${rest}`;
}

/** "$1,050.00" -> 105000 (cents); -1 when the text holds no price. */
export function priceCents(text: unknown): number {
  const match: RegExpExecArray | null = /(\d[\d,]*)(?:\.(\d{1,2}))?/.exec(typeof text === 'string' ? text : '');
  if (!match) return -1;
  const dollars: number = Number(match[1].replace(/,/g, ''));
  if (!Number.isFinite(dollars)) return -1;
  const cents: number = match[2] ? Number(match[2].length === 1 ? `${match[2]}0` : match[2]) : 0;
  return dollars * 100 + cents;
}

/**
 * The boxes in the order they are shown: the most expensive first, by the price
 * that is on screen (the store's price when it is known). Boxes with the same
 * price keep their order; a box whose price cannot be read comes last.
 */
export function sortByPrice(deals: readonly Deal[]): Deal[] {
  return deals
    .map((deal: Deal, index: number) => ({ deal, index, cents: priceCents(deal.salePrice) }))
    .sort((a, b): number => b.cents - a.cents || a.index - b.index)
    .map((entry): Deal => entry.deal);
}

/** `https://healthyline.com/products/gold-box?variant=1` -> `gold-box`; '' when the link is not a product page. */
export function productHandle(url: string): string {
  const match: RegExpMatchArray | null = String(url || '').match(/^https?:\/\/[^/?#]+(?:\/[^?#]*)?\/products\/([^/?#]+)/i);
  return match ? match[1].toLowerCase() : '';
}

/** True when this page belongs to the store the box links to: only there its product data can be read. */
export function isOnStore(link: string): boolean {
  try {
    return new URL(link).origin === window.location.origin;
  } catch {
    return false;
  }
}

export function isStoreBox(value: unknown): value is StoreBox {
  if (typeof value !== 'object' || value === null) return false;
  const box = value as Record<string, unknown>;
  return (
    typeof box.title === 'string' &&
    box.title !== '' &&
    typeof box.image === 'string' &&
    typeof box.price === 'string' &&
    box.price !== '' &&
    typeof box.regularPrice === 'string'
  );
}

/**
 * Reads Shopify's product data (`/products/<handle>.js`: prices in cents).
 * Returns null when the answer is not a product, so the built-in copy stays.
 */
export function parseStoreProduct(data: unknown): StoreBox | null {
  if (typeof data !== 'object' || data === null) return null;
  const product = data as Record<string, unknown>;

  const title: string = typeof product.title === 'string' ? product.title.replace(/\s+/g, ' ').trim() : '';
  const price: unknown = product.price;
  if (!title || typeof price !== 'number' || !Number.isFinite(price) || price < 0) return null;

  // The crossed-out price is shown only when it is higher than the price, as on the product page
  const compareAt: unknown = product.compare_at_price;
  const regularPrice: string =
    typeof compareAt === 'number' && Number.isFinite(compareAt) && compareAt > price ? formatUsd(compareAt) : '';

  // First picture of the product page
  let image = '';
  if (typeof product.featured_image === 'string') {
    image = product.featured_image;
  } else if (Array.isArray(product.images) && typeof product.images[0] === 'string') {
    image = product.images[0];
  }

  return { title, image: cleanUrl(image), price: formatUsd(price), regularPrice };
}

/**
 * Asks the store about one box. `'gone'` = the product page answers 404.
 * Any other problem (no network, an error page, an unexpected answer) gives
 * null: nothing is known, so nothing changes on screen.
 */
export async function fetchStoreBox(handle: string, timeoutMs = 8000): Promise<StoreBoxState | null> {
  const controller: AbortController | null = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer: ReturnType<typeof setTimeout> | null = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const response: Response = await fetch(`/products/${encodeURIComponent(handle)}.js`, {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      signal: controller ? controller.signal : undefined,
    });
    if (response.status === 404) return 'gone';
    if (!response.ok) return null;
    const data: unknown = await response.json();
    return parseStoreProduct(data);
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** The list of a box without empty lines; spaces are tidied up. */
export function cleanIncludes(items: readonly string[] | undefined): string[] {
  if (!Array.isArray(items)) return [];
  return items
    .map((item: string): string => (typeof item === 'string' ? item.replace(/\s+/g, ' ').trim() : ''))
    .filter((item: string): boolean => item !== '');
}

/** `#1F6B4A`, `1f6b4a`, `#fff` -> `#1f6b4a`; '' when the value is not a hex colour. */
export function cleanColor(value: unknown): string {
  if (typeof value !== 'string') return '';
  const match: RegExpExecArray | null = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value.trim());
  if (!match) return '';
  const digits: string = match[1].toLowerCase();
  const full: string = digits.length === 3 ? digits.replace(/./g, (digit: string): string => digit + digit) : digits;
  return `#${full}`;
}

/** How light a colour is, 0 (black) to 1 (white): the relative luminance of WCAG. -1 when it is not a colour. */
export function colorLuminance(value: unknown): number {
  const color: string = cleanColor(value);
  if (!color) return -1;
  const channel = (index: number): number => {
    const part: number = parseInt(color.slice(index, index + 2), 16) / 255;
    return part <= 0.03928 ? part / 12.92 : Math.pow((part + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

/** Contrast of white text on that colour, 1 to 21 (WCAG); 0 when it is not a colour. */
export function contrastWithWhite(value: unknown): number {
  const luminance: number = colorLuminance(value);
  return luminance < 0 ? 0 : 1.05 / (luminance + 0.05);
}

/** White text of normal size is readable from this contrast on (WCAG AA). */
export const READABLE_CONTRAST = 4.5;

/**
 * How the texts stand on a card of that colour:
 * `'dark'`  = a dark colour, the texts are white;
 * `'light'` = a light colour (white, cream ...), the texts stay dark;
 * `''`      = no colour of its own.
 */
export function colorTone(value: unknown): 'dark' | 'light' | '' {
  if (!cleanColor(value)) return '';
  return contrastWithWhite(value) >= READABLE_CONTRAST ? 'dark' : 'light';
}

/**
 * A box as an item of the Deals block: it launches on `startDate` at the daily
 * launch time and stays through `endDate`. The store's answer, when there is
 * one, replaces the built-in title, price and picture.
 */
export function boxToDeal(box: PromoBox, store: StoreBoxState | undefined, startDate: string, endDate: string): Deal {
  const live: StoreBox | null = store && store !== 'gone' ? store : null;
  const { name, tagline } = splitBoxTitle(live ? live.title : box.title);
  return {
    id: `box-${box.handle}`,
    row: 0,
    date: startDate,
    endDate,
    kind: 'box',
    name,
    description: tagline,
    image: (live && live.image) || box.image,
    link: box.link,
    regularPrice: live ? live.regularPrice : box.regularPrice,
    salePrice: live ? live.price : box.price,
    includes: cleanIncludes(box.includes),
    color: cleanColor(box.color) || undefined,
  };
}
