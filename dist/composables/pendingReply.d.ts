import { ChatOptions } from '../types';

export declare const PENDING_KEY = "tt-chat-pending";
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
export declare function readQuestion(): PendingQuestion | null;
/** A question was sent from this page. Returns the mark to forget it with. */
export declare function rememberQuestion(session: string, text: string, askedBefore: number): number;
/** The answer is there (or was found by another page). Only the question with that mark is forgotten. */
export declare function forgetQuestion(at: number): void;
/**
 * Looks for the answer to a question that an earlier page left unanswered.
 * `onFound` gets the question and the texts of the answer. Returns the function that stops the looking.
 */
export declare function watchPendingQuestion(options: ChatOptions, onFound: (question: PendingQuestion, replies: string[]) => void): () => void;
