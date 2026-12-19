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
export const BOXES_TITLE = 'Gift Boxes';

/** Label of the tab (option `boxesTabLabel`). */
export const BOXES_TAB_LABEL = 'Boxes';

/** First day, ISO `YYYY-MM-DD` (Friday, December 4, 2026). */
export const BOXES_START_DATE = '2026-12-04';

/** Last day, ISO `YYYY-MM-DD`, inclusive. */
export const BOXES_END_DATE = '2026-12-31';

/**
 * Home: the card of a box is the card of an offer (OfferCard.vue), the same one
 * the holiday deals use: picture with the mark "Save N%", name, line, the two
 * prices and the button. The list of what is included is shown in the tab.
 *
 * `false` = the cards are white, like the cards of the holiday deals.
 * `true`  = every card is filled with the colour of its box (`color` below).
 * The list of the tab is always drawn in the colours of the boxes.
 */
export const BOX_HOME_CARDS_IN_COLOR = false;

/** The boxes, in the order they are shown (see "Order on screen" above). */
export const BOXES: PromoBox[] = [
  {
    handle: 'silver-box',
    link: 'https://healthyline.com/products/silver-box',
    title: 'The Silver Box – The Next Generation of Wellness',
    image: 'https://cdn.shopify.com/s/files/1/0639/6172/7028/files/hl-gift-box-silver.webp?v=1796354270',
    price: '$2,300.00',
    regularPrice: '$3,190.00',
    color: '#70727a',
    includes: [
      'Jet Full-Body Mat (72 x 24 in) × 2',
      'Jet Pillow',
      'Magnetic Energy Silk Comforter, Queen (winter weight)',
      'ION50 Negative Ion Generator',
      'Energy Bracelet × 2 (1 steel + 1 silicone, random styles)',
    ],
  },
  {
    handle: 'white-box',
    link: 'https://healthyline.com/products/white-box',
    title: 'The White Box – A Little Wellness for Everyone',
    image: 'https://cdn.shopify.com/s/files/1/0639/6172/7028/files/hl-gift-box-white.webp?v=1796353669',
    price: '$500.00',
    regularPrice: '$900.00',
    color: '#ffffff',
    includes: [
      'Amethyst Far Infrared Heating Pad 18" x 18" (formerly TAO 18" x 18")',
      'MESH JT Mat 32" x 20"',
      'Negative Ion Generator',
      'Tourmaline Magnetic Energy Cotton Comforter – Full',
      'Portable Heated Gemstone Pad – Belt',
      '2 Energy Bracelets: 1 steel, 1 silicone (random style/color)',
    ],
  },
  {
    handle: 'green-box',
    link: 'https://healthyline.com/products/green-box',
    title: 'The Green Box – Something for Everyone',
    image: 'https://cdn.shopify.com/s/files/1/0639/6172/7028/files/hl-gift-box-green.webp?v=1796355832',
    price: '$850.00',
    regularPrice: '$1,460.00',
    color: '#1f6b4a',
    includes: [
      'TAJ Mat (20 x 20 in)',
      'TAJ Mat (32 x 20 in)',
      'Portable Heated Gemstone Pad – Shoulder',
      'Magnetic Energy Cotton Comforter, Full (lightweight)',
      'ION50 Negative Ion Generator',
      'Energy Bracelet × 2 (1 steel + 1 silicone, random styles)',
    ],
  },
  {
    handle: 'red-winter-box',
    link: 'https://healthyline.com/products/red-winter-box',
    title: 'The Red Box – One for You. Ten to Share.',
    image: 'https://cdn.shopify.com/s/files/1/0639/6172/7028/files/hl-gift-box-red.webp?v=1796356626',
    price: '$1,050.00',
    regularPrice: '$1,490.00',
    color: '#a51d2f',
    includes: [
      'TAJ Full-Body Mat (72 x 24 in)',
      'Energy Bracelet, silicone × 5 (random styles)',
      'Energy Bracelet, steel × 3 (random styles)',
      'Natural Gemstone Bracelets × 2 (random styles)',
    ],
  },
  {
    handle: 'the-orange-box',
    link: 'https://healthyline.com/products/the-orange-box',
    title: 'The Orange Box - For Those Who Know PEMF',
    image: 'https://cdn.shopify.com/s/files/1/0639/6172/7028/files/The_orange_box_1000x1000_f620b8f4-7246-43ef-8693-800cd9ed42e5.webp?v=1796353570',
    price: '$1,300.00',
    regularPrice: '$1,750.00',
    color: '#c05010',
    includes: [
      'Platinum PEMF Chair Mat (40 x 18 in)',
      'Portable Heated Gemstone Pad – Hand',
      'ION50 Negative Ion Generator',
      'Energy Bracelet × 2 (1 steel + 1 silicone, random styles)',
    ],
  },
  {
    handle: 'gold-box',
    link: 'https://healthyline.com/products/gold-box',
    title: 'The Gold Box – The Ultimate Wellness Collection',
    image: 'https://cdn.shopify.com/s/files/1/0639/6172/7028/files/hl-gift-box-gold.webp?v=1796354714',
    price: '$3,300.00',
    regularPrice: '$4,300.00',
    color: '#8f6c26',
    includes: [
      'Jet Mat Pro Plus (74 x 28 in, our largest) × 2',
      'Jet Pillow',
      'Jet Mat (20 x 20 in, compact)',
      'ION50 Negative Ion Generator',
      'Energy Bracelet × 2 (1 steel + 1 silicone, random styles)',
    ],
  },
];
