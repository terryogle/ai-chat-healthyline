import type { Ref } from 'vue';

export interface ChatMessage {
  id: string;
  text: string;
  sender: 'user' | 'bot';
  createdAt: string;
  files?: File[];
  actions?: ChatAction[];
}

export interface ChatOptions {
  // Webhook configuration
  webhookUrl: string;
  webhookConfig?: {
    method?: 'GET' | 'POST';
    headers?: Record<string, string>;
  };
  
  // UI configuration
  target?: string | Element;
  mode?: 'window' | 'fullscreen';
  initialMessages?: string[];
  
  // Chat configuration
  chatInputKey?: string;
  chatSessionKey?: string;
  loadPreviousSession?: boolean;
  
  // Customization
  showTooltip?: boolean;
  tooltipText?: string;
  /**
   * A reply that arrives while the chat window is closed is announced next to the
   * launcher: a number on the round button and a bubble with the first lines of the
   * reply. Set to false to keep only the number (no bubble). Default: true.
   */
  showMessagePreview?: boolean;
  theme?: {
    primaryColor?: string;
    secondaryColor?: string;
    backgroundColor?: string;
    textColor?: string;
    userMessageColor?: string;
    botMessageColor?: string;
    userTextColor?: string;
    botTextColor?: string;
    headerColor?: string;
    headerTextColor?: string;
    toggleBackground?: string; // Aggiunto per coerenza con helpers.ts
  };
  
  // Icons customization (Base64 encoded SVG)
  icons?: {
    openChat?: string;
    closeChat?: string;
    send?: string;
    headerLogo?: string;
  };

  // i18n
  placeholder?: string;
  title?: string;
  subtitle?: string;
  
  // Optional features
  allowFileUploads?: boolean;
  showBestSellers?: boolean;
  showCatalog?: boolean;
  showCompare?: boolean;
  showMyOrders?: boolean;

  // Deals tab. All deal content is read from a Google Sheet (one row = one deal);
  // a row goes live at `dealsLaunchTime` on the day in its "Date" cell and stays
  // until the end of that month.
  /** Set to false to switch the Deals tab off completely. Default: true. */
  showDeals?: boolean;
  /**
   * Built-in December boxes (`src/data/boxes.ts`): they join the Deals block on
   * their start day. Set to false to switch them off. Default: true.
   */
  showBoxes?: boolean;
  /** Name of the boxes in the launcher line, the banner and the Home block. Default: "Gift Boxes". */
  boxesTitle?: string;
  /** Label of the tab while only the boxes are live. Default: "Boxes". */
  boxesTabLabel?: string;
  /**
   * Built-in holiday deals (`src/data/holidayDeals.ts`): a block of their own
   * on Home, above the boxes. While they are live the tab is one feed of
   * everything on sale: the holiday deals first, then the boxes. Set to false
   * to switch them off. Default: true.
   */
  showHolidayDeals?: boolean;
  /**
   * How the feed of the tab puts its cards while the holiday deals are live:
   * `'grid'` = two in a row with the picture on top, `'list'` = one under
   * another. The Home view is not changed by it. Default: `'grid'`.
   */
  dealsLayout?: 'list' | 'grid';
  /** Name of the holiday deals in the launcher line, the banner and the Home block. Default: "Holiday Deals". */
  holidayTitle?: string;
  /**
   * Google Sheet with the deals: full URL or just the sheet ID. Default: none.
   * Without it the widget reads no sheet and shows only the built-in boxes.
   */
  dealsSheetUrl?: string;
  /** Same as `dealsSheetUrl` (kept for readability when only the ID is passed). */
  dealsSheetId?: string;
  /** Tab inside the sheet (the `gid` from its URL). Default: taken from the URL, else 0. */
  dealsSheetGid?: string | number;
  /** Sale name used in the tooltip, header and Home block. Default: "Holiday Sale". */
  dealsTitle?: string;
  /** Label of the tab. Default: "Deals". */
  dealsTabLabel?: string;
  /** Line under the sale pill in the launcher tooltip while deals are live. Default: "We're here 24/7"; "" hides it. */
  dealsTooltipText?: string;
  /**
   * Seconds between two automatic slides of the Home slider (minimum 2). Default: 4; 0 turns it off.
   * It stops for good once the visitor presses an arrow or a dot, or swipes the cards sideways.
   * A box stays one second longer for every line of its "What's included" list.
   */
  dealsAutoSlideSeconds?: number;
  /** IANA time zone of the sale. Default: "America/New_York". */
  dealsTimeZone?: string;
  /** Daily launch time in that zone, 24h "HH:mm". Default: "09:00". */
  dealsLaunchTime?: string;
  /** Optional hard end date "YYYY-MM-DD". Default: last day of each deal's month. */
  dealsEndDate?: string;
  /**
   * How often a visitor's browser re-reads the sheet, in seconds (minimum 30). Default: 300.
   * The sheet is also re-read when the chat is opened and at the daily launch time.
   * 0 = no periodic re-reading while a page stays open.
   */
  dealsRefreshSeconds?: number;
  /** Testing: pretend it is this day/time in the sale zone ("YYYY-MM-DD" or "YYYY-MM-DDTHH:mm"). */
  dealsPreviewDate?: string;
  /** Testing: allow the `?hl_deals_date=YYYY-MM-DD` URL parameter. Default: true. */
  dealsAllowUrlPreview?: boolean;
}

export interface Chat {
  messages: Ref<ChatMessage[]>;
  currentSessionId: Ref<string | null>;
  waitingForResponse: Ref<boolean>;
  pendingCallbackValue: Ref<string | null>;
  loadPreviousSession?: () => Promise<string | undefined>;
  startNewSession?: () => Promise<string>;
  sendMessage: (text: string, files: File[], privacy?: boolean) => Promise<void>;
}

// API response types
export interface LoadPreviousSessionResponseItem {
  id: string | string[];
  kwargs: {
    content: string;
    additional_kwargs?: Record<string, unknown>;
  };
}

export interface LoadPreviousSessionResponse {
  data: LoadPreviousSessionResponseItem[];
}

// Actions
export interface ChatAction {
  type: string;
  label: string;
  action: string;
  value?: string;
}

export interface SendMessageResponse {
  output?: string | string[];
  text?: string;
  actions?: ChatAction[];
}

/** Messages returned by the n8n livePoll branch. */
export interface LivePollMessage {
  id: number | string;
  role: 'visitor' | 'agent' | 'system';
  author?: string;
  text?: string;
  created_at?: string;
}

export interface LivePollResponse {
  messages: LivePollMessage[];
  lastId: number;
  live?: boolean;
}

// Catalog (products) response types
export interface CatalogProduct {
  id: string;
  name: string;
  category: string;
  description: string;
  image: string;
  link: string;
  search_tags?: string;
}

export interface CatalogResponse {
  items: CatalogProduct[];
  categories: string[];
  total?: number;
}

export interface OtpResponse {
  success: boolean;
  message?: string;
  email?: string;
  [key: string]: any;
}
