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
export declare function readHistory(data: unknown): HistoryEntry[];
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
export declare function findReply(entries: readonly HistoryEntry[], question: string, askedBefore: number): string[] | null;
