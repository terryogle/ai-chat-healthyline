/**
 * The conversation as the server keeps it — helpers.
 *
 * Used to find the answer to a question whose page was left before the answer
 * arrived (see `src/composables/pendingReply.ts`). The entries are read the
 * same way the chat itself reads them when it shows a previous conversation.
 */

/** One entry of the conversation: who wrote it and its texts (an entry can hold several). */
export interface HistoryEntry {
  /** Written by the visitor (otherwise by the assistant). */
  human: boolean;
  texts: string[];
}

/** The `data` list of a "load previous session" answer -> entries. Anything unexpected gives no entries. */
export function readHistory(data: unknown): HistoryEntry[] {
  if (!Array.isArray(data)) return [];
  return data.map((item: unknown): HistoryEntry => {
    const record = (typeof item === 'object' && item !== null ? item : {}) as { id?: unknown; kwargs?: unknown };
    const ids: unknown[] = Array.isArray(record.id) ? record.id : [record.id];
    const human: boolean = ids.some((part: unknown): boolean => String(part).includes('HumanMessage'));
    const kwargs = (typeof record.kwargs === 'object' && record.kwargs !== null ? record.kwargs : {}) as { content?: unknown };
    const parts: unknown[] = Array.isArray(kwargs.content) ? kwargs.content : [kwargs.content];
    const texts: string[] = parts
      .filter((part: unknown): part is string => typeof part === 'string' && part.trim() !== '')
      .map((part: string): string => part.trim());
    return { human, texts };
  });
}

/**
 * The answer to a question in that conversation.
 *
 * `question` is the text the visitor sent; `askedBefore` says how many times
 * the very same text had been sent earlier in the conversation, so that an
 * older answer to the same words is not taken for the new one.
 *
 * Returns the texts of the assistant that follow the question (up to the next
 * message of the visitor), or null while the answer is not there.
 */
export function findReply(entries: readonly HistoryEntry[], question: string, askedBefore: number): string[] | null {
  const wanted: string = question.trim();
  if (wanted === '') return null;
  const skip: number = Number.isFinite(askedBefore) && askedBefore > 0 ? Math.floor(askedBefore) : 0;

  let seen = 0;
  let at = -1;
  for (let index = 0; index < entries.length; index += 1) {
    const entry: HistoryEntry = entries[index];
    if (!entry.human || entry.texts.join('\n').trim() !== wanted) continue;
    seen += 1;
    if (seen === skip + 1) {
      at = index;
      break;
    }
  }
  if (at < 0) return null;

  const replies: string[] = [];
  for (let index = at + 1; index < entries.length && !entries[index].human; index += 1) {
    replies.push(...entries[index].texts);
  }
  return replies.length > 0 ? replies : null;
}
