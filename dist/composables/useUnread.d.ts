import { Ref } from 'vue';
import { ChatMessage } from '../types';

export declare const UNREAD_KEY = "tt-chat-unread";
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
export declare function useUnread(): Unread;
