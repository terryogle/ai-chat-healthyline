/**
 * Message preview — helpers.
 *
 * A reply that arrives while the chat window is closed is announced next to
 * the launcher with its first lines. Replies are written in Markdown, so the
 * text is reduced to plain words here (no stars, no link addresses, no tags).
 */

/** Longest preview that is kept; the bubble itself shows three lines at most. */
export const PREVIEW_MAX_CHARS = 160;

/** Markdown (as the chat renders it) -> plain text on one line. */
export function plainText(markdown: string): string {
  let text: string = String(markdown || '');
  // code blocks and inline code: keep the words, drop the fences
  text = text.replace(/```[a-z0-9]*\n?/gi, ' ').replace(/`+/g, '');
  // pictures and links: keep what is written, drop the address
  text = text.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
  // tags of any kind, including the action tags of the bot
  text = text.replace(/<[^>]+>/g, ' ').replace(/\[ACTION:[^\]]*\]/gi, ' ');
  // headings, quotes and list marks at the start of a line
  text = text.replace(/^\s{0,3}(#{1,6}\s+|>\s?|[-*+]\s+|\d{1,3}[.)]\s+)/gm, '');
  // table bars and rulers
  text = text.replace(/^\s*[-=*_|:\s]{3,}\s*$/gm, ' ').replace(/\s*\|\s*/g, ' ');
  // bold, italic, strike-through: the marks go, the words stay
  // (written without look-behind, which older Safari cannot read)
  text = text.replace(/(\*\*|__|~~)(\S(?:.*?\S)?)\1/g, '$2');
  text = text.replace(/(^|[\s(])[*_](\S(?:.*?\S)?)[*_](?=$|[\s).,!?:;])/g, '$1$2');
  text = text.replace(/\*\*|__|~~/g, '');
  return text.replace(/\s+/g, ' ').trim();
}

/** The first lines of a reply for the bubble next to the launcher; cut at a word, with "…". */
export function messagePreview(markdown: string, maxChars: number = PREVIEW_MAX_CHARS): string {
  const text: string = plainText(markdown);
  const limit: number = Math.max(20, Math.floor(maxChars));
  if (text.length <= limit) return text;
  const cut: string = text.slice(0, limit);
  const lastSpace: number = cut.lastIndexOf(' ');
  const head: string = lastSpace > limit * 0.6 ? cut.slice(0, lastSpace) : cut;
  return `${head.replace(/[\s.,;:!?–—-]+$/, '')}…`;
}

/** "New message", "2 new messages". */
export function unreadLabel(count: number): string {
  const whole: number = Math.max(1, Math.floor(count));
  return whole === 1 ? 'New message' : `${whole} new messages`;
}
