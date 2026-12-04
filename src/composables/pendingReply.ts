/**
 * A question whose answer has not arrived yet.
 *
 * The answer to a question comes back on the request that sent it. When the
 * visitor goes to another page of the site first, the browser cuts that
 * request off, while the server still writes its answer into the conversation.
 * So the question is remembered here (five minutes at most), and the next page
 * looks into the conversation a few times until the answer is there. Then the
 * answer is announced on the launcher like any reply that arrives while the
 * chat window is closed.
 *
 * Only a visitor who left a page with an unanswered question causes these
 * requests; they stop as soon as the answer is found, and after five minutes
 * at the latest.
 */
import type { ChatOptions } from '../types';
import { LOCAL_STORAGE_SESSION_KEY, loadPreviousSession, isMockAnswer } from '../utils/api';
import { findReply, readHistory } from '../utils/history';

export const PENDING_KEY = 'tt-chat-pending';
const PENDING_MAX_AGE_MS = 5 * 60 * 1000;
/** Pauses between two looks into the conversation; the last one repeats. */
const LOOK_DELAYS_MS = [1500, 3000, 4000, 5000, 6000, 8000, 10000, 12000, 15000, 20000, 30000];

export interface PendingQuestion {
  /** Conversation the question belongs to (the session id of the chat). */
  session: string;
  /** The text that was sent. */
  text: string;
  /** How many times the same text had been sent before in this conversation. */
  askedBefore: number;
  /** Moment it was sent, in milliseconds. */
  at: number;
}

/** The question sent from this very page: its own request brings the answer. */
let ownQuestionAt = 0;

export function readQuestion(): PendingQuestion | null {
  try {
    const raw: string | null = window.localStorage.getItem(PENDING_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const record = parsed as Record<string, unknown>;
    const session: unknown = record.session;
    const text: unknown = record.text;
    const at: unknown = record.at;
    const askedBefore: unknown = record.askedBefore;
    if (typeof session !== 'string' || session === '' || typeof text !== 'string' || text === '') return null;
    if (typeof at !== 'number' || !Number.isFinite(at)) return null;
    const age: number = Date.now() - at;
    if (age < 0 || age >= PENDING_MAX_AGE_MS) return null;
    // A new chat was started since: that question belongs to a conversation that is over
    if (session !== window.localStorage.getItem(LOCAL_STORAGE_SESSION_KEY)) return null;
    const before: number =
      typeof askedBefore === 'number' && Number.isFinite(askedBefore) && askedBefore > 0 ? Math.floor(askedBefore) : 0;
    return { session, text, askedBefore: before, at };
  } catch {
    // No storage (private mode, sandboxed frame) or a broken value: nothing is waiting
    return null;
  }
}

/** A question was sent from this page. Returns the mark to forget it with. */
export function rememberQuestion(session: string, text: string, askedBefore: number): number {
  const at: number = Date.now();
  ownQuestionAt = at;
  try {
    const record: PendingQuestion = { session, text, askedBefore, at };
    window.localStorage.setItem(PENDING_KEY, JSON.stringify(record));
  } catch {
    // No storage: the answer still arrives on this page
  }
  return at;
}

/** The answer is there (or was found by another page). Only the question with that mark is forgotten. */
export function forgetQuestion(at: number): void {
  try {
    const raw: string | null = window.localStorage.getItem(PENDING_KEY);
    if (!raw) return;
    const parsed: unknown = JSON.parse(raw);
    const stored: unknown = typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>).at : undefined;
    if (stored === at) window.localStorage.removeItem(PENDING_KEY);
  } catch {
    // No storage: nothing was remembered
  }
}

/**
 * Looks for the answer to a question that an earlier page left unanswered.
 * `onFound` gets the question and the texts of the answer. Returns the function that stops the looking.
 */
export function watchPendingQuestion(
  options: ChatOptions,
  onFound: (question: PendingQuestion, replies: string[]) => void,
): () => void {
  if (typeof window === 'undefined') return (): void => undefined;

  let timer: number | undefined;
  let attempt = 0;
  let stopped = false;
  let looking = false;

  const again = (): void => {
    if (stopped) return;
    const delay: number = LOOK_DELAYS_MS[Math.min(attempt, LOOK_DELAYS_MS.length - 1)];
    attempt += 1;
    timer = window.setTimeout(look, delay);
  };

  async function look(): Promise<void> {
    if (stopped || looking) return;
    const question: PendingQuestion | null = readQuestion();
    // Nothing to look for: answered, found by another page or too old.
    // A question of this very page is left to its own request.
    if (!question || question.at === ownQuestionAt) return;

    looking = true;
    try {
      const response = await loadPreviousSession(question.session, options);
      if (stopped) return;
      const current: PendingQuestion | null = readQuestion();
      if (current && current.at === question.at && !isMockAnswer(response)) {
        const replies: string[] | null = findReply(readHistory(response?.data), question.text, question.askedBefore);
        if (replies) {
          forgetQuestion(question.at);
          onFound(question, replies);
          return;
        }
      }
    } catch {
      // The server did not answer: asked again after the next pause
    } finally {
      looking = false;
    }
    again();
  }

  const start = (): void => {
    window.clearTimeout(timer);
    attempt = 0;
    if (readQuestion()) again();
  };

  // A page that the browser brings back as it was (Back button): look again
  const onPageShow = (event: PageTransitionEvent): void => {
    if (event.persisted) start();
  };

  window.addEventListener('pageshow', onPageShow);
  start();

  return (): void => {
    stopped = true;
    window.clearTimeout(timer);
    window.removeEventListener('pageshow', onPageShow);
  };
}
