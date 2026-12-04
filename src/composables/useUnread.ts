/**
 * New replies while the chat window is closed.
 *
 * A visitor asks something and closes the window before the answer is there.
 * When the answer arrives, the launcher says so, the way chats usually do: a
 * number on the round button and a small bubble with the first lines of the
 * reply. Opening the chat shows the reply (the window opens on Messages) and
 * clears the number.
 *
 * What is waiting is kept in `localStorage` (24 hours at most), so the number
 * and the bubble are still there on the next page of the site, and in other
 * tabs of the same site.
 *
 * Only real replies are announced: the answer of the server to a question
 * (also when the visitor left the page before it arrived, see
 * `pendingReply.ts`). An error text or the stand-in answer of a test page is
 * never announced.
 */
import { ref } from 'vue';
import type { Ref } from 'vue';
import type { ChatMessage } from '../types';
import { LOCAL_STORAGE_SESSION_KEY } from '../utils/api';
import { messagePreview } from '../utils/preview';

export const UNREAD_KEY = 'tt-chat-unread';
const UNREAD_MAX_AGE_MS = 24 * 60 * 60 * 1000;
/** A reply without words (only a button or a form) is announced with this line. */
const WORDLESS_REPLY = 'You have a new message';

interface UnreadRecord {
  /** Conversation the replies belong to (the session id of the chat). */
  session: string;
  count: number;
  /** First lines of the newest reply, as plain text. */
  text: string;
  /** Moment the newest reply arrived, in milliseconds. */
  at: number;
  /** The visitor closed the bubble with its cross: only the number stays. */
  closed: boolean;
}

const count = ref(0);
const text = ref('');
const previewClosed = ref(false);
/**
 * The chat window is open: a reply is read at once, nothing is announced.
 * It starts as "open" and the launcher sets it to "closed" when it is on the
 * page: without a launcher (full-screen mode) there is nothing to announce on.
 */
const windowOpen = ref(true);
let session = '';
let started = false;

function storedSession(): string {
  try {
    return window.localStorage.getItem(LOCAL_STORAGE_SESSION_KEY) || '';
  } catch {
    return '';
  }
}

function readRecord(): UnreadRecord | null {
  try {
    const raw: string | null = window.localStorage.getItem(UNREAD_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const record = parsed as Record<string, unknown>;
    const total: unknown = record.count;
    const at: unknown = record.at;
    if (typeof total !== 'number' || !Number.isFinite(total) || total < 1) return null;
    if (typeof at !== 'number' || !Number.isFinite(at)) return null;
    const age: number = Date.now() - at;
    if (age < 0 || age >= UNREAD_MAX_AGE_MS) return null;
    const owner: string = typeof record.session === 'string' ? record.session : '';
    // Replies of another conversation (a new chat was started since) are not announced
    if (!owner || owner !== storedSession()) return null;
    return {
      session: owner,
      count: Math.floor(total),
      text: typeof record.text === 'string' ? record.text : '',
      at,
      closed: record.closed === true,
    };
  } catch {
    // No storage (private mode, sandboxed frame) or a broken value: nothing is waiting
    return null;
  }
}

function writeRecord(): void {
  try {
    if (count.value < 1) {
      window.localStorage.removeItem(UNREAD_KEY);
      return;
    }
    const record: UnreadRecord = {
      session,
      count: count.value,
      text: text.value,
      at: Date.now(),
      closed: previewClosed.value,
    };
    window.localStorage.setItem(UNREAD_KEY, JSON.stringify(record));
  } catch {
    // No storage: the number still works on this page
  }
}

function applyRecord(record: UnreadRecord | null): void {
  count.value = record ? record.count : 0;
  text.value = record ? record.text : '';
  previewClosed.value = record ? record.closed : false;
  session = record ? record.session : '';
}

// Read or opened in another tab of the same site: follow it here, without a reload
function onStorage(event: StorageEvent): void {
  if (event.key === UNREAD_KEY || event.key === null) applyRecord(readRecord());
}

// A page that the browser brings back as it was (Back button) missed what happened meanwhile
function onPageShow(event: PageTransitionEvent): void {
  if (event.persisted) applyRecord(readRecord());
}

function start(): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  applyRecord(readRecord());
  window.addEventListener('storage', onStorage);
  window.addEventListener('pageshow', onPageShow);
}

function setWindowOpen(open: boolean): void {
  windowOpen.value = open;
}

/**
 * Replies arrived. They are announced only while the chat window is closed;
 * messages of the visitor are not counted.
 */
function add(messages: readonly ChatMessage[], sessionId: string | null): void {
  if (windowOpen.value) return;
  const replies: ChatMessage[] = messages.filter((message: ChatMessage): boolean => message.sender === 'bot');
  if (replies.length === 0) return;
  const owner: string = sessionId || storedSession();
  // A reply of another conversation starts the count again
  if (owner !== session) count.value = 0;
  session = owner;
  count.value += replies.length;
  text.value = messagePreview(replies[replies.length - 1].text) || WORDLESS_REPLY;
  // a newer reply brings the bubble back, also after its cross
  previewClosed.value = false;
  writeRecord();
}

/** The chat was opened: everything is read. */
function markRead(): void {
  if (count.value === 0 && !previewClosed.value) return;
  applyRecord(null);
  writeRecord();
}

/** The cross on the bubble: the number on the round button stays. */
function closePreview(): void {
  if (previewClosed.value) return;
  previewClosed.value = true;
  writeRecord();
}

export interface Unread {
  /** How many replies are waiting. */
  count: Ref<number>;
  /** First lines of the newest one. */
  text: Ref<string>;
  /** The bubble was closed with its cross. */
  previewClosed: Ref<boolean>;
  /** The chat window is open (nothing is announced then). */
  windowOpen: Ref<boolean>;
  setWindowOpen: (open: boolean) => void;
  add: (messages: readonly ChatMessage[], sessionId: string | null) => void;
  markRead: () => void;
  closePreview: () => void;
}

export function useUnread(): Unread {
  start();
  return { count, text, previewClosed, windowOpen, setWindowOpen, add, markRead, closePreview };
}
