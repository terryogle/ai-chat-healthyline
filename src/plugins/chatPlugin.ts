// src/plugins/chatPlugin.ts - Versione refactored
import type { App, Plugin } from 'vue';
import { ref, computed } from 'vue';

import { sendMessage, isMockAnswer } from '../utils/api';
import { ChatSymbol } from '../composables/useChat';
import { OptionsSymbol } from '../composables/useOptions';
import { SessionManager } from '../composables/sessionManager';
import { MessageProcessor } from '../composables/messageProcessor';
import { startDeals, stopDeals } from '../composables/useDeals';
import { useUnread } from '../composables/useUnread';
import { rememberQuestion, forgetQuestion, watchPendingQuestion } from '../composables/pendingReply';
import type { PendingQuestion } from '../composables/pendingReply';
import type { ChatOptions, ChatMessage, Chat } from '../types';
import { generateId } from '../utils/helpers';

/**
 * Plugin Vue per inizializzare lo stato della chat
 */
export const ChatPlugin: Plugin = {
  install(app: App, options: ChatOptions) {
    // Opzioni di default
    const defaultOptions: ChatOptions = {
      webhookUrl: 'https://app.healthyline.com/webhook/ai-chat',
      webhookConfig: {
        method: 'POST',
        headers: {},
      },
      mode: 'window',
      loadPreviousSession: true,
      chatInputKey: 'chatInput',
      chatSessionKey: 'sessionId',
      theme: {},
      allowFileUploads: false,
      showTooltip: true,
      tooltipText: "Got questions? We're here 24/7",
      initialMessages: [
        "Welcome to HealthyLine! How can I help you today?"
      ],
      placeholder: 'Type your message...',
      title: 'HealthyLine',
      subtitle: 'Chat with AI Assistant',
    };

    // Unisce le opzioni fornite con i default
    const mergedOptions = {
      ...defaultOptions,
      ...options,
    };

    // Forza la sostituzione se viene passato il vecchio sottotitolo "24/7 AI Wellness Concierge"
    if (mergedOptions.subtitle === "24/7 AI Wellness Concierge" || !mergedOptions.subtitle) {
      mergedOptions.subtitle = "Chat with AI Assistant";
    }

    const resolvedOptions = ref<ChatOptions>({
      ...mergedOptions,
      webhookConfig: {
        ...defaultOptions.webhookConfig,
        ...options.webhookConfig,
      },
      theme: {
        ...defaultOptions.theme,
        ...options.theme,
      },
      icons: {
        ...defaultOptions.icons,
        ...options.icons,
      }
    });

    // Fornisce le opzioni come injection
    app.provide(OptionsSymbol, resolvedOptions);

    // Deals tab: start reading the Google Sheet (no-op when `showDeals` is false)
    startDeals(resolvedOptions.value);
    const appWithHooks = app as App & { onUnmount?: (cleanup: () => void) => void };
    if (typeof appWithHooks.onUnmount === 'function') {
      appWithHooks.onUnmount(stopDeals);
    }

    // Stato della chat
    const messages = ref<ChatMessage[]>([]);
    const currentSessionId = ref<string | null>(null);
    const waitingForResponse = ref(false);
    const pendingCallbackValue = ref<string | null>(null);

    // Messaggi iniziali computati
    const initialMessages = computed<ChatMessage[]>(() =>
      (resolvedOptions.value.initialMessages || []).map((text) => ({
        id: generateId(),
        text,
        sender: 'bot',
        createdAt: new Date().toISOString(),
      }))
    );

    // Inizializza i manager
    const sessionManager = new SessionManager(
      currentSessionId,
      messages,
      resolvedOptions.value,
      initialMessages.value
    );

    const messageProcessor = new MessageProcessor(
      messages,
      pendingCallbackValue
    );

    // Replies that arrive while the chat window is closed are announced on the launcher
    const unread = useUnread();

    /**
     * The answer to a question that an earlier page of the site left unanswered
     * (the visitor went on before it arrived) was found in the conversation.
     */
    function showFoundReply(question: PendingQuestion, replies: string[]): void {
      if (!unread.windowOpen.value) {
        // the chat is closed: number and bubble; the chat loads the conversation when it is opened
        const now: string = new Date().toISOString();
        unread.add(
          replies.map((text: string): ChatMessage => ({ id: generateId(), text, sender: 'bot', createdAt: now })),
          question.session,
        );
        return;
      }
      // The chat is open on this page: show the answer there, unless the conversation it loaded already holds it
      const list: ChatMessage[] = messages.value;
      let asked = -1;
      let seen = 0;
      for (let index = 0; index < list.length && asked < 0; index += 1) {
        if (list[index].sender !== 'user' || list[index].text !== question.text) continue;
        seen += 1;
        if (seen === question.askedBefore + 1) asked = index;
      }
      if (asked < 0) {
        messageProcessor.addUserMessage(question.text);
        messageProcessor.addBotMessages(replies);
      } else if (!list.slice(asked + 1).some((message: ChatMessage): boolean => message.sender === 'bot')) {
        messageProcessor.addBotMessages(replies);
      }
    }

    const stopPendingWatch = watchPendingQuestion(resolvedOptions.value, showFoundReply);
    if (typeof appWithHooks.onUnmount === 'function') {
      appWithHooks.onUnmount(stopPendingWatch);
    }

    /**
     * Invia un messaggio al server
     */
    async function sendMessageHandler(
        text: string,
        files: File[] = [],
        privacy?: boolean
    ): Promise<void> {
      const userMessageText = text.trim();
      const callbackToSend = pendingCallbackValue.value;

      // Verifica se c'è qualcosa da inviare
      if (!userMessageText && !files.length && privacy === undefined && !callbackToSend) {
        console.log("sendMessageHandler: Nessun contenuto da inviare.");
        return;
      }

      try {
        // Assicura che esista un ID di sessione
        const sessionId = await sessionManager.ensureSessionId();

        // The question is remembered until its answer is there: if the visitor leaves
        // this page first, the next page looks for the answer (see pendingReply.ts)
        const askedBefore: number = messages.value.filter(
          (message: ChatMessage): boolean => message.sender === 'user' && message.text === userMessageText,
        ).length;

        // Aggiunge il messaggio dell'utente all'UI solo se c'è contenuto effettivo
        messageProcessor.addUserMessage(userMessageText, files);
        const questionMark: number = userMessageText ? rememberQuestion(sessionId, userMessageText, askedBefore) : 0;
        
        waitingForResponse.value = true;

        // Invia il messaggio al server
        const response = await sendMessage(
          userMessageText,
          files,
          sessionId,
          resolvedOptions.value,
          privacy,
          callbackToSend
        );

        // Reset del callback se inviato con successo
        if (callbackToSend) {
          pendingCallbackValue.value = null;
        }

        // Estrae e processa la risposta
        const responseTexts = messageProcessor.extractResponseTexts(response);
        const shownBefore: number = messages.value.length;
        messageProcessor.addBotMessages(responseTexts, response.actions);

        // A reply of the server (not an error text, not the stand-in answer of a test page
        // without a server): the question is answered, and with the chat window closed the
        // launcher announces the reply.
        if (!isMockAnswer(response)) {
          if (questionMark) forgetQuestion(questionMark);
          unread.add(messages.value.slice(shownBefore), sessionId);
        }

      } catch (error) {
        console.error('Invio messaggio fallito:', error);
        messageProcessor.addErrorMessage('Sorry, something went wrong while processing your request. Please try again.');
      } finally {
        waitingForResponse.value = false;
      }
    }

    // Crea lo store della chat
    const chatStore: Chat = {
      messages,
      currentSessionId,
      waitingForResponse,
      pendingCallbackValue,
      loadPreviousSession: () => sessionManager.loadPreviousSession(),
      startNewSession: () => sessionManager.startNewSession(),
      sendMessage: sendMessageHandler,
    };

    // Fornisce lo store come injection
    app.provide(ChatSymbol, chatStore);
  },
};
