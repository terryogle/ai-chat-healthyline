/**
 * Message preview — helpers.
 *
 * A reply that arrives while the chat window is closed is announced next to
 * the launcher with its first lines. Replies are written in Markdown, so the
 * text is reduced to plain words here (no stars, no link addresses, no tags).
 */
/** Longest preview that is kept; the bubble itself shows three lines at most. */
export declare const PREVIEW_MAX_CHARS = 160;
/** Markdown (as the chat renders it) -> plain text on one line. */
export declare function plainText(markdown: string): string;
/** The first lines of a reply for the bubble next to the launcher; cut at a word, with "…". */
export declare function messagePreview(markdown: string, maxChars?: number): string;
/** "New message", "2 new messages". */
export declare function unreadLabel(count: number): string;
