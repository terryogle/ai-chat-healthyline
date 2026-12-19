/**
 * Holiday deals — a second promotion that is built into the widget, next to
 * the boxes (`src/data/boxes.ts`).
 *
 * The list is a copy of the block "Holiday deals" of the store page
 * https://healthyline.com/pages/holiday-gift-boxes, taken on December 19, 2026:
 * the name, the line under the name, the picture and the link of every card,
 * in the order of the page. The pictures are the ones of the cards of that
 * page (not always the first picture of the product page).
 *
 * Prices: the price and the crossed-out regular price of the product itself
 * (what the buyer pays), written the way the page writes prices: without
 * cents. On December 19, 2026 they equal the cards of the page, except for the
 * Rainbow Chakra Chair 5718: its card on the page reads "$1,250 / $2,500", its
 * product page reads "$1,300.00 / $2,600.00".
 *
 * The mark "Save N%" is not written here: the widget works it out from the two
 * prices that are shown (it gives the marks of the page: 50, 75, 20, 10, 50,
 * 27, 50, 50, 50), so it stays true when a price is changed in the store.
 *
 * Schedule: the deals are shown from HOLIDAY_START_DATE at the daily launch
 * time of the widget (9:00 AM New York time) through HOLIDAY_END_DATE (the
 * page: "Sale ends Dec 31").
 *
 * On the store itself the widget re-reads the two prices of every deal from
 * its product page (`/products/<handle>.js`), and a deal whose product page no
 * longer exists is not shown. Name, line and picture are always the ones
 * written here: the product titles of the store are working titles
 * ("Rainbow Mat 7428 3rd edition BOGO"). To change them, edit this file and
 * rebuild.
 *
 * Order on screen: exactly the order of the list below (the order of the page).
 */
export interface HolidayDeal {
  /** Last part of the product page address: `/products/<handle>`. */
  handle: string;
  /** Product page the deal links to. */
  link: string;
  /** Name, as on the card of the store page. */
  name: string;
  /** The offer in a few words: the line under the name on the card. */
  offer: string;
  /** Picture of the card on the store page. */
  image: string;
  /** Price, written as on the store page (no cents). */
  price: string;
  /** Crossed-out regular price; '' when there is none. */
  regularPrice: string;
}

/** Name of the promotion: launcher line, block title, banner (option `holidayTitle`). */
export const HOLIDAY_TITLE = 'Holiday Deals';

/** First day, ISO `YYYY-MM-DD`. */
export const HOLIDAY_START_DATE = '2026-12-18';

/** Last day, ISO `YYYY-MM-DD`, inclusive. */
export const HOLIDAY_END_DATE = '2026-12-31';

const FILES = 'https://cdn.shopify.com/s/files/1/0639/6172/7028/files/';
const PRODUCTS = 'https://healthyline.com/products/';

/** The deals, in the order they are shown. */
export const HOLIDAY_DEALS: HolidayDeal[] = [
  {
    handle: 'rainbow-mat-7428-3rd-edition-bogo',
    link: `${PRODUCTS}rainbow-mat-7428-3rd-edition-bogo`,
    name: 'Rainbow Chakra Mat™ 7428 3rd edition',
    offer: 'Buy one, get one free',
    image: `${FILES}Rainbow_Chakra_7428_BOGO_deal_2.webp?v=1797618497`,
    price: '$1,800',
    regularPrice: '$3,600',
  },
  {
    handle: 'amethyst-far-infrared-heating-mat-7428',
    link: `${PRODUCTS}amethyst-far-infrared-heating-mat-7428`,
    name: 'Amethyst Mat 7428',
    offer: '75% off',
    image: `${FILES}American_Choice_Mat_7428_deal_1.webp?v=1797625018`,
    price: '$200',
    regularPrice: '$800',
  },
  {
    handle: 'taj-chair-4018-50-gift-card',
    link: `${PRODUCTS}taj-chair-4018-50-gift-card`,
    name: 'TAJ Chair 4018',
    offer: '20% off + $50 gift card for your next purchase',
    image: `${FILES}TAJ_4018_Chair_deal_1.webp?v=1797622621`,
    price: '$480',
    regularPrice: '$600',
  },
  {
    handle: 'platinum-mat-3220-pemf-photon-gemstone-inframat-pro',
    link: `${PRODUCTS}platinum-mat-3220-pemf-photon-gemstone-inframat-pro`,
    name: 'Platinum Mat™ 3220',
    offer: '10% off',
    image: `${FILES}Platinum_Mat_3220_deal_3.webp?v=1797624747`,
    price: '$900',
    regularPrice: '$1,000',
  },
  {
    handle: 'rainbow-mat-4020-3rd-edition-bogo',
    link: `${PRODUCTS}rainbow-mat-4020-3rd-edition-bogo`,
    name: 'Rainbow Chakra Mat™ 4020 3rd edition',
    offer: 'Buy one, get one free',
    image: `${FILES}Rainbow_Chakra_4020_BOGO_deal_4.webp?v=1797618952`,
    price: '$810',
    regularPrice: '$1,620',
  },
  {
    handle: 'tao-mat-7428-free-tao-chair-december',
    link: `${PRODUCTS}tao-mat-7428-free-tao-chair-december`,
    name: 'TAO Mat™ Pro PLUS 7428 + TAO Chair 4018',
    offer: 'TAO Chair 4018 free',
    image: `${FILES}TAO_7482_and_chair_deal_3.webp?v=1797623451`,
    price: '$1,500',
    regularPrice: '$2,050',
  },
  {
    handle: 'rainbow-chair-5318-bogo',
    link: `${PRODUCTS}rainbow-chair-5318-bogo`,
    name: 'Rainbow Chakra Chair 5318 3rd edition',
    offer: 'Buy one, get one free',
    image: `${FILES}Rainbow_Chakra_Chair_BOGO_deal_2.webp?v=1797619693`,
    price: '$1,250',
    regularPrice: '$2,500',
  },
  {
    handle: 'soft-mat-7428-bogo',
    link: `${PRODUCTS}soft-mat-7428-bogo`,
    name: 'SOFT Mat™ Pro 7428',
    offer: 'Buy one, get one free',
    image: `${FILES}SOFT_7428_Mat_bogo.webp?v=1797623227`,
    price: '$950',
    regularPrice: '$1,900',
  },
  {
    handle: 'rainbow-chair-5718-bogo',
    link: `${PRODUCTS}rainbow-chair-5718-bogo`,
    name: 'Rainbow Chakra Chair 5718 3rd edition',
    offer: 'Buy one, get one free',
    image: `${FILES}Rainbow_Chakra_Chair_BOGO_deal_3.webp?v=1797619693`,
    price: '$1,300',
    regularPrice: '$2,600',
  },
];
