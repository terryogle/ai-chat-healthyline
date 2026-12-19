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
export declare const HOLIDAY_TITLE = "Holiday Deals";
/** First day, ISO `YYYY-MM-DD`. */
export declare const HOLIDAY_START_DATE = "2026-12-18";
/** Last day, ISO `YYYY-MM-DD`, inclusive. */
export declare const HOLIDAY_END_DATE = "2026-12-31";
/** The deals, in the order they are shown. */
export declare const HOLIDAY_DEALS: HolidayDeal[];
