/**
 * December boxes — a promotion that is built into the widget.
 *
 * Unlike the daily deals, these boxes are not read from the Google Sheet:
 * their product pages are listed here. They appear in the same block as the
 * deals (launcher line, Home slider, tab) under their own name.
 *
 * Schedule: the boxes go live on BOXES_START_DATE at the daily launch time of
 * the widget (9:00 AM New York time unless `dealsLaunchTime` / `dealsTimeZone`
 * say otherwise) and stay through BOXES_END_DATE.
 *
 * Title, price and picture of every box are a copy of its product page (the
 * picture is the first one of the page), taken on December 4, 2026.
 *
 * The contents (`includes`) are written by hand: the "What's inside" list of
 * each box as the store sent it on December 4, 2026, without the prices. A
 * second line of an item (such as "Random styles") stands in brackets after
 * its name. The White Box carries the item names of its product page.
 *
 * On the store itself the widget re-reads title, price and picture from the
 * product page, so a later change there shows up without rebuilding the
 * widget. The contents are always shown exactly as written here: to change a
 * list, edit this file and rebuild.
 *
 * Every box has its own colour (`color`): its card on the Home screen and its
 * block in the tab are filled with it, so that the offers are told apart
 * at a glance. On a dark colour the texts are white; on a light one (the White
 * Box) they stay dark, because white on white cannot be read.
 *
 * Order on screen: exactly the order of the list below: Silver, White, Green,
 * Red, Orange, Gold (the order the store asked for on December 5, 2026). The
 * widget does not sort the boxes: a price that is changed in the store changes
 * the price on the card, not the place of the box. To change the order, move
 * the entries of the list and rebuild.
 */
export interface PromoBox {
    /** Last part of the product page address: `/products/<handle>`. */
    handle: string;
    /** Product page the box links to. */
    link: string;
    /** Product title exactly as on the product page. */
    title: string;
    /** First picture of the product page. */
    image: string;
    /** Price as shown on the product page. */
    price: string;
    /** Crossed-out regular price as shown on the product page; '' when there is none. */
    regularPrice: string;
    /** What is in the box, one line per item, in the order they are shown. No prices. */
    includes: string[];
    /**
     * Colour of the box, `#rrggbb`: the background of its card and of its block
     * in the tab. The texts turn white by themselves when the colour is dark
     * enough for white to be read, and stay dark otherwise. '' = the usual white card.
     */
    color: string;
}
/**
 * Name of the promotion: launcher line, block title, switch of the tab, banner
 * (option `boxesTitle`). It is the name the store page gives them ("Gift boxes").
 */
export declare const BOXES_TITLE = "Gift Boxes";
/** Label of the tab (option `boxesTabLabel`). */
export declare const BOXES_TAB_LABEL = "Boxes";
/** First day, ISO `YYYY-MM-DD` (Friday, December 4, 2026). */
export declare const BOXES_START_DATE = "2026-12-04";
/** Last day, ISO `YYYY-MM-DD`, inclusive. */
export declare const BOXES_END_DATE = "2026-12-31";
/**
 * Home: the card of a box is the card of an offer (OfferCard.vue), the same one
 * the holiday deals use: picture with the mark "Save N%", name, line, the two
 * prices and the button. The list of what is included is shown in the tab.
 *
 * `false` = the cards are white, like the cards of the holiday deals.
 * `true`  = every card is filled with the colour of its box (`color` below).
 * The list of the tab is always drawn in the colours of the boxes.
 */
export declare const BOX_HOME_CARDS_IN_COLOR = false;
/** The boxes, in the order they are shown (see "Order on screen" above). */
export declare const BOXES: PromoBox[];
