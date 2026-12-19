<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, nextTick, computed, watch } from 'vue';
import ChatMessage from './ChatMessage.vue';
import ProductCatalog from './ProductCatalog.vue';
import SeriesComparison from './SeriesComparison.vue';
import ChatInput from './input/ChatInput.vue';
import ConfirmPrivacy from './input/ConfirmPrivacy.vue';
import SelectProvince from './input/SelectProvince.vue';
import Datepicker from './input/Datepicker.vue';
import SpecialInput from './input/SpecialInput.vue';
import OrderAuthCard from './OrderAuthCard.vue';
import DealsList from './DealsList.vue';
import OffersFeed from './OffersFeed.vue';
import DealsCarousel from './DealsCarousel.vue';
import DealsAllButton from './DealsAllButton.vue';
import DealsBanner from './DealsBanner.vue';
import BoxIcon from './BoxIcon.vue';
import { useChat } from '../composables/useChat';
import { useOptions } from '../composables/useOptions';
import { useDeals } from '../composables/useDeals';
import type { ChatAction, ChatMessage as ChatMessageType } from '../types';
import { pollLiveMessages as fetchLiveMessages } from '../utils/api';

type ChatTab = 'home' | 'messages' | 'catalog' | 'compare' | 'deals';

const props = defineProps<{
  /** Open on the Messages tab: the window was opened to read a reply that arrived while it was closed. */
  startOnMessages?: boolean;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
}>();

const chatBodyRef = ref<HTMLElement | null>(null);
const menuRef = ref<HTMLElement | null>(null);
const isMenuOpen = ref(false);

const chatStore = useChat();
const options = useOptions();
const { messages, currentSessionId, waitingForResponse, sendMessage, startNewSession } = chatStore;

const activeTab = ref<ChatTab>(props.startOnMessages ? 'messages' : 'home');
const unreadMessagesCount = computed(() => messages.value.length);
const compareInitialA = ref<string>('jet');
const compareInitialB = ref<string>('');
const showOrderAuthCard = ref(false);
const authTriggerSource = ref<'menu' | 'rag'>('menu');
const isBetaStripVisible = ref(true);

// Feature flags to hide/show Best Sellers, Compare & My Orders without deleting components or code
const showBestSellers = computed(() => options.value?.showBestSellers ?? options.value?.showCatalog ?? true);
const showCompare = computed(() => options.value?.showCompare ?? true);
const showMyOrders = computed(() => options.value?.showMyOrders ?? false);

// Deals tab: shown only while something is live (deals from the Google Sheet,
// or the built-in boxes: then the tab carries their name and the icon of a present)
const deals = useDeals();
// The holiday deals count as well: the tab and the Home blocks are there while any of the two halves is live
const showDeals = computed(() => deals.hasAny.value);
const dealsTabLabel = computed(() => deals.tabLabel.value);
const boxesOnly = computed(() => deals.boxesOnly.value);
/** The holiday deals are live: their block stands on Home, and the tab is one feed of everything on sale. */
const hasHoliday = computed(() => deals.hasHoliday.value);
/** The tab is the tab of the boxes alone: their name, the icon of a present. */
const boxesTab = computed(() => boxesOnly.value && !hasHoliday.value);
// The sale title and its last day are shown by the banner right under the tabs,
// so the header line says what is new today (all numbers come from what is live).
// The boxes are never "new today": their line is simply how many there are.
// With the holiday deals the tab is one feed without a banner: the line tells how
// many offers the feed holds and, when all of them end on one day, that day.
const dealsSubtitle = computed(() => {
  if (hasHoliday.value) {
    const main = deals.groups.value.reduce((sum, group) => sum + group.deals.length, 0);
    const total = deals.holidayDeals.value.length + main;
    const what = main === 0 ? (total === 1 ? 'deal' : 'deals') : total === 1 ? 'offer' : 'offers';
    const lastDay = deals.holidayEndLabel.value;
    const oneLastDay = !!lastDay && (main === 0 || deals.endLabel.value === lastDay);
    return oneLastDay ? `${total} ${what} · ends ${lastDay}` : `${total} ${what}`;
  }
  const noun = deals.noun.value;
  const today = deals.newTodayCount.value;
  if (today > 0) return `${today} new ${today === 1 ? noun.one : noun.many} today`;
  const total = deals.groups.value.reduce((sum, group) => sum + group.deals.length, 0);
  return total > 0 ? `${total} ${total === 1 ? noun.one : noun.many}` : deals.title.value;
});

function dismissBetaStrip() {
  isBetaStripVisible.value = false;
  try {
    sessionStorage.setItem('tt-chat-hide-beta-strip', 'true');
  } catch {
    // Ignore storage issues
  }
}

const hasUserMessages = computed(() => messages.value.some(m => m.sender === 'user'));

const starterSuggestions = [
  { icon: '🎯', title: 'Help me choose my HealthyLine mat', desc: '', query: 'Help me choose my HealthyLine mat' },
  { icon: '🌿', title: 'What can a HealthyLine mat do for me?', desc: '', query: 'What can a HealthyLine mat do for me?' },
  { icon: '⭐', title: 'Why HealthyLine, not another brand?', desc: '', query: 'Why HealthyLine, not another brand?' }
];

// Temporarily hidden per user request
const showStarterTopics = ref(false);

const showPrivacyForm = ref(false);
const currentPrivacyAction = ref<ChatAction | null>(null);

const showProvinceForm = ref(false);
const currentProvinceAction = ref<ChatAction | null>(null);

const showDatePicker = ref(false);
const currentDatePickerAction = ref<ChatAction | null>(null);

const showInputComponent = ref(false);
const currentInputAction = ref<ChatAction | null>(null);

const lastProcessedMessageId = ref<string | null>(null);

// Pull agent replies from n8n while the chat window is open.
let livePollTimer: ReturnType<typeof setTimeout> | null = null;
let livePollStopped = false;
let livePollSessionId = '';
let lastLivePollId = 0;

function scheduleLivePoll(delay = 2500) {
  if (livePollStopped) return;
  if (livePollTimer) clearTimeout(livePollTimer);
  livePollTimer = setTimeout(pollForAgentReplies, delay);
}

async function pollForAgentReplies() {
  if (livePollStopped) return;
  const sessionId = currentSessionId.value;

  if (!sessionId) {
    scheduleLivePoll();
    return;
  }

  if (sessionId !== livePollSessionId) {
    livePollSessionId = sessionId;
    lastLivePollId = 0;
  }

  try {
    const pollOptions = options.value;
    if (!pollOptions) {
      scheduleLivePoll();
      return;
    }
    const result = await fetchLiveMessages(sessionId, lastLivePollId, pollOptions);
    const rows = Array.isArray(result?.messages) ? result.messages : [];

    for (const row of rows) {
      const rowId = Number(row.id);
      if (Number.isFinite(rowId)) lastLivePollId = Math.max(lastLivePollId, rowId);
      if (row.role !== 'agent') continue;

      const body = String(row.text || '').trim();
      if (!body) continue;
      // History may already contain this reply; avoid showing it twice after reopening the widget.
      const alreadyShown = messages.value.some(
        message => message.sender === 'bot' && message.text.includes(body)
      );
      if (alreadyShown) continue;

      const author = String(row.author || '').trim();
      messages.value.push({
        id: `gorgias-${row.id}`,
        text: author ? `**${author} · HealthyLine Support**\n\n${body}` : body,
        sender: 'bot',
        createdAt: row.created_at || new Date().toISOString(),
      });
    }

    const responseLastId = Number(result?.lastId || 0);
    if (Number.isFinite(responseLastId)) {
      lastLivePollId = Math.max(lastLivePollId, responseLastId);
    }
  } catch (error) {
    // Keep the chat usable if a poll temporarily fails; the next poll will retry.
    console.warn('[HealthyLine chat] livePoll failed:', error);
  } finally {
    scheduleLivePoll();
  }
}

const headerTitle = computed(() => options.value?.title || 'HealthyLine');
const headerSubtitle = computed(() => {
  if (activeTab.value === 'deals') return dealsSubtitle.value;
  if (activeTab.value === 'compare') return 'Series & Technology Matrix';
  if (activeTab.value === 'catalog') return 'Best Sellers & Gemstone Mats';
  if (activeTab.value === 'messages') return 'How can we help?';
  const sub = options.value?.subtitle;
  if (!sub || sub === '24/7 AI Wellness Concierge') {
    return 'Chat with AI Assistant';
  }
  return sub;
});

function scrollToBottom() {
  nextTick(() => {
    if (chatBodyRef.value) {
      chatBodyRef.value.scrollTop = chatBodyRef.value.scrollHeight;
    }
  });
}

function scrollToTop() {
  nextTick(() => {
    if (chatBodyRef.value) {
      chatBodyRef.value.scrollTop = 0;
    }
  });
}

async function handleSendMessage(text: string, files: File[] = []) {
  activeTab.value = 'messages';
  if (!currentSessionId.value && startNewSession) {
    try {
      await startNewSession();
    } catch (error) {
      console.error("startNewSession():", error);
    }
  }
  
  try {
    await sendMessage(text, files);
  } catch (error) {
    console.error("sendMessage():", error);
  }
}

function checkMessageForSpecialActions(message: ChatMessageType): void {
  if (message.id === lastProcessedMessageId.value) {
    return;
  }
  
  if (message?.actions && Array.isArray(message.actions)) {
    const customerAuthAction = message.actions.find(
      action => action && (action.type === 'customer_auth' || action.action === 'customer_auth')
    );
    
    if (customerAuthAction) {
      showOrderAuthCard.value = true;
      authTriggerSource.value = 'rag';
      lastProcessedMessageId.value = message.id;
      scrollToBottom();
      return;
    }

    const privacyAction = message.actions.find(
      action => action && action.type === 'privacy'
    );
    
    if (privacyAction) {
      currentPrivacyAction.value = privacyAction;
      showPrivacyForm.value = true;
      lastProcessedMessageId.value = message.id;
      return;
    }
    
    const provinceAction = message.actions.find(
      action => action && action.type === 'select_province'
    );
    
    if (provinceAction) {
      currentProvinceAction.value = provinceAction;
      showProvinceForm.value = true;
      lastProcessedMessageId.value = message.id;
      return;
    }
    
    const datePickerAction = message.actions.find(
      action => action && action.type === 'datepicker'
    );
    
    if (datePickerAction) {
      currentDatePickerAction.value = datePickerAction;
      showDatePicker.value = true;
      lastProcessedMessageId.value = message.id;
      return;
    }
    
    const inputAction = message.actions.find(
      action => action && action.type.startsWith('input_type_')
    );
    
    if (inputAction) {
      currentInputAction.value = inputAction;
      showInputComponent.value = true;
      lastProcessedMessageId.value = message.id;
      return;
    }
  }
}

async function handlePrivacyConfirm(privacyAccepted: boolean) {
  if (!currentSessionId.value && startNewSession) {
    try { await startNewSession(); } catch (error) { console.error(error); }
  }
  try {
    await sendMessage('', [], privacyAccepted);
    showPrivacyForm.value = false;
    currentPrivacyAction.value = null;
  } catch (error) { console.error(error); }
}

async function handleProvinceSelect(province: string) {
  if (!currentSessionId.value && startNewSession) {
    try { await startNewSession(); } catch (error) { console.error(error); }
  }
  try {
    await sendMessage(province, []);
    showProvinceForm.value = false;
    currentProvinceAction.value = null;
  } catch (error) { console.error(error); }
}

async function handleDateSelect(date: string) {
  if (!currentSessionId.value && startNewSession) {
    try { await startNewSession(); } catch (error) { console.error(error); }
  }
  try {
    await sendMessage(date, []);
    showDatePicker.value = false;
    currentDatePickerAction.value = null;
  } catch (error) { console.error(error); }
}

async function handleInputSubmit(value: string) {
  if (!currentSessionId.value && startNewSession) {
    try { await startNewSession(); } catch (error) { console.error(error); }
  }
  try {
    await sendMessage(value, []);
    showInputComponent.value = false;
    currentInputAction.value = null;
  } catch (error) { console.error(error); }
}

function handleOrderAuthSubmit(data: { mode: 'email', value: string, verificationCode?: string }) {
  showOrderAuthCard.value = false;
  activeTab.value = 'messages';
  if (authTriggerSource.value === 'rag') {
    handleSendMessage(`I've verified my account (${data.value})`);
  } else {
    const text = `I'd like to check orders for ${data.value}`;
    handleSendMessage(text);
  }
}

function handleOrderAuthCancel() {
  showOrderAuthCard.value = false;
}

async function handleReload() {
  if (startNewSession) {
    try {
      await startNewSession();
      showOrderAuthCard.value = false;
      showPrivacyForm.value = false;
      showProvinceForm.value = false;
      showDatePicker.value = false;
      showInputComponent.value = false;
      currentPrivacyAction.value = null;
      currentProvinceAction.value = null;
      currentDatePickerAction.value = null;
      currentInputAction.value = null;
      lastProcessedMessageId.value = null;
      activeTab.value = 'home';
      scrollToBottom();
    } catch (error) {
      console.error("handleReload error:", error);
    }
  }
}

function toggleMenu() {
  isMenuOpen.value = !isMenuOpen.value;
}

async function handleNewChat() {
  isMenuOpen.value = false;
  await handleReload();
}

function handleClickOutside(event: MouseEvent) {
  if (menuRef.value && !menuRef.value.contains(event.target as Node)) {
    isMenuOpen.value = false;
  }
}

/** Opens the tab of the sale (from the buttons of the Home view). */
function openDeals() {
  switchTab('deals');
}

function switchTab(tab: ChatTab) {
  if (tab === 'catalog' && !showBestSellers.value) {
    activeTab.value = 'home';
    return;
  }
  if (tab === 'deals') {
    if (!showDeals.value) {
      activeTab.value = 'home';
      return;
    }
    // Opening the tab re-reads the sheet, so recent edits are picked up
    deals.refresh();
  }
  if (tab === 'compare' && !showCompare.value) {
    activeTab.value = 'home';
    return;
  }
  activeTab.value = tab;
  if (tab === 'messages') {
    scrollToBottom();
  } else {
    scrollToTop();
  }
}

function handleOpenCompare(seriesName?: string) {
  if (!showCompare.value) {
    if (seriesName) {
      handleSendMessage(`Can you tell me more about ${seriesName} mats and features?`);
    }
    return;
  }
  if (seriesName) {
    const s = seriesName.toLowerCase();
    if (s.includes('rainbow') || s.includes('chakra')) {
      compareInitialA.value = 'rainbow-chakra';
    } else if (s.includes('jet')) {
      compareInitialA.value = 'jet';
    } else if (s.includes('soft')) {
      compareInitialA.value = 'soft';
    } else if (s.includes('mesh')) {
      compareInitialA.value = 'mesh';
    } else if (s.includes('tao')) {
      compareInitialA.value = 'tao';
    } else if (s.includes('platinum')) {
      compareInitialA.value = 'platinum';
    } else {
      compareInitialA.value = 'taj';
    }
  }
  switchTab('compare');
}

watch(messages, (newMessages) => {
  if (activeTab.value === 'messages') {
    scrollToBottom();
  }
  
  if (newMessages.length > 0) {
    const latestMessage = newMessages[newMessages.length - 1];
    checkMessageForSpecialActions(latestMessage);
  }
}, { deep: true });

onMounted(async () => {
  try {
    if (sessionStorage.getItem('tt-chat-hide-beta-strip') === 'true') {
      isBetaStripVisible.value = false;
    }
  } catch {
    // Ignore storage issues
  }
  document.addEventListener('click', handleClickOutside);
  if (deals.isEnabled.value) {
    deals.refresh();
    deals.markSeen();
  }
  try {
    if (options.value?.loadPreviousSession !== false && chatStore.loadPreviousSession) {
      await chatStore.loadPreviousSession();
    } 
    else if (chatStore.startNewSession) {
      await chatStore.startNewSession();
    }

    if (!currentSessionId.value && startNewSession) {
      await startNewSession();
    }
    
    if (messages.value.length > 0) {
      const latestMessage = messages.value[messages.value.length - 1];
      checkMessageForSpecialActions(latestMessage);
    }

    // Opened to read a new reply: the newest messages are in view
    if (activeTab.value === 'messages') scrollToBottom();
  } catch (error) {
    console.error('Error initializing chat:', error);
    if (chatStore.startNewSession) {
      await chatStore.startNewSession();
    }
  }

  livePollStopped = false;
  scheduleLivePoll(0);
});

onBeforeUnmount(() => {
  livePollStopped = true;
  if (livePollTimer) clearTimeout(livePollTimer);
  livePollTimer = null;
  document.removeEventListener('click', handleClickOutside);
});

// A new daily drop (or the start of the boxes) that arrives while the panel is open counts as seen
watch(() => deals.hasUnseen.value, (unseen) => {
  if (unseen) deals.markSeen();
});

</script>

<template>
  <div class="tt-chat">
    <!-- Top Unobtrusive Banner / Accent Bar -->
    <div class="tt-chat-top-bar" id="ttChatTopBar">
      <div class="top-bar-accent"></div>
    </div>

    <!-- Header -->
    <div class="tt-chat-header">
      <div class="header-brand-box">
        <div class="online-status-dot" title="Online">
          <span class="dot-pulse"></span>
          <span class="dot-core"></span>
        </div>
        <div class="header-info">
          <div class="title-row">
            <h2>{{ headerTitle }}</h2>
            <span class="verified-pill">
              <svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 24 24" fill="currentColor">
                <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/>
              </svg>
              AI
            </span>
          </div>
          <p>{{ headerSubtitle }}</p>
        </div>
      </div>

      <div class="header-actions">
        <!-- 3-Dots Menu Container -->
        <div ref="menuRef" class="header-menu-container">
          <button 
            class="header-action-btn more-btn" 
            :class="{ active: isMenuOpen }"
            @click.stop="toggleMenu" 
            title="More options" 
            aria-label="More options"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
              <circle cx="5" cy="12" r="2"/>
              <circle cx="12" cy="12" r="2"/>
              <circle cx="19" cy="12" r="2"/>
            </svg>
          </button>

          <!-- Dropdown Popover -->
          <transition name="menu-pop">
            <div v-if="isMenuOpen" class="header-dropdown-menu">
              <button class="dropdown-item" @click="handleNewChat">
                <span class="dropdown-item-label">New Chat</span>
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="dropdown-item-icon">
                  <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                  <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                </svg>
              </button>

              <button class="dropdown-item" @click="switchTab('home'); isMenuOpen = false">
                <span class="dropdown-item-label">Home</span>
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="dropdown-item-icon">
                  <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
                  <polyline points="9 22 9 12 15 12 15 22"/>
                </svg>
              </button>

              <button class="dropdown-item" @click="switchTab('messages'); isMenuOpen = false">
                <span class="dropdown-item-label">Messages</span>
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="dropdown-item-icon">
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
                </svg>
              </button>

              <button v-if="showDeals" class="dropdown-item" @click="switchTab('deals'); isMenuOpen = false">
                <span class="dropdown-item-label">{{ dealsTabLabel }}</span>
                <BoxIcon v-if="boxesTab" class="dropdown-item-icon" :size="16" />
                <svg v-else xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="dropdown-item-icon">
                  <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/>
                  <line x1="7" y1="7" x2="7.01" y2="7"/>
                </svg>
              </button>

              <button v-if="showBestSellers" class="dropdown-item" @click="switchTab('catalog'); isMenuOpen = false">
                <span class="dropdown-item-label">Best Sellers</span>
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="dropdown-item-icon">
                  <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
                </svg>
              </button>

              <button v-if="showCompare" class="dropdown-item" @click="switchTab('compare'); isMenuOpen = false">
                <span class="dropdown-item-label">Compare Matrix</span>
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="dropdown-item-icon">
                  <path d="M16 3h5v5"/>
                  <path d="M4 20L21 3"/>
                  <path d="M21 16v5h-5"/>
                  <path d="M15 15l6 6"/>
                  <path d="M4 4l5 5"/>
                </svg>
              </button>

              <a 
                class="dropdown-item" 
                href="https://healthyline.com/pages/frequently-asked-questions" 
                target="_blank" 
                rel="noopener noreferrer"
                @click="isMenuOpen = false"
              >
                <span class="dropdown-item-label">FAQ</span>
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="dropdown-item-icon">
                  <circle cx="12" cy="12" r="10"></circle>
                  <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path>
                  <line x1="12" y1="17" x2="12.01" y2="17"></line>
                </svg>
              </a>

              <a 
                class="dropdown-item" 
                href="https://healthyline.com/pages/support" 
                target="_blank" 
                rel="noopener noreferrer"
                @click="isMenuOpen = false"
              >
                <span class="dropdown-item-label">Support</span>
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="dropdown-item-icon">
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
                </svg>
              </a>
            </div>
          </transition>
        </div>

        <!-- Close Button -->
        <button class="header-action-btn close-btn" @click="emit('close')" title="Close chat" aria-label="Close chat">
          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#1e293b" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </button>
      </div>
    </div>

    <!-- TOP NAVIGATION MENU BAR (Visible only on inner tabs, hidden on Homepage) -->
    <nav v-if="activeTab !== 'home'" class="tt-chat-top-nav" :class="{ 'has-deals': showDeals }" aria-label="Top Menu Navigation">
      <button 
        class="nav-tab-btn" 
        @click="switchTab('home')"
        title="Home"
      >
        <div class="nav-icon-box">
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
            <polyline points="9 22 9 12 15 12 15 22"/>
          </svg>
        </div>
        <span>Home</span>
      </button>

      <button 
        class="nav-tab-btn" 
        :class="{ active: activeTab === 'messages' }"
        @click="switchTab('messages')"
        title="Messages"
      >
        <div class="nav-icon-box">
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
          </svg>
        </div>
        <span>Messages <template v-if="unreadMessagesCount > 0">({{ unreadMessagesCount }})</template></span>
      </button>

      <button 
        v-if="showDeals"
        class="nav-tab-btn nav-deals-btn"
        :class="{ active: activeTab === 'deals', 'is-promo': (boxesOnly || hasHoliday) && activeTab !== 'deals' }"
        @click="switchTab('deals')"
        :title="dealsTabLabel"
      >
        <div class="nav-icon-box">
          <!-- the icon of a present while only the boxes are live, price tag for the deals -->
          <BoxIcon v-if="boxesTab" :size="16" />
          <svg v-else xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/>
            <line x1="7" y1="7" x2="7.01" y2="7"/>
          </svg>
        </div>
        <span>{{ dealsTabLabel }}</span>
      </button>

      <button 
        v-if="showBestSellers"
        class="nav-tab-btn nav-catalog-btn"
        :class="{ active: activeTab === 'catalog' }"
        @click="switchTab('catalog')"
        title="Best Sellers"
      >
        <div class="nav-icon-box">
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
          </svg>
        </div>
        <span>Best Sellers</span>
      </button>

      <button 
        v-if="showCompare"
        class="nav-tab-btn nav-compare-btn"
        :class="{ active: activeTab === 'compare' }"
        @click="switchTab('compare')"
        title="Compare"
      >
        <div class="nav-icon-box">
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M16 3h5v5"/>
            <path d="M4 20L21 3"/>
            <path d="M21 16v5h-5"/>
            <path d="M15 15l6 6"/>
            <path d="M4 4l5 5"/>
          </svg>
        </div>
        <span>Compare</span>
      </button>
    </nav>

    <!-- Sale banner (Deals tab, only while deals are live). Not with the holiday deals:
         the tab is a feed then, and each of its parts has its own heading. -->
    <DealsBanner v-if="activeTab === 'deals' && showDeals && !hasHoliday" />

    <!-- Official Beta & Trust Strip -->
    <div 
      v-if="isBetaStripVisible" 
      class="tt-chat-beta-strip" 
      id="ttChatBetaStrip" 
      role="status" 
      aria-label="Beta preview status"
    >
      <div class="beta-strip-badge">
        <span class="beta-strip-dot"></span>
        <span class="beta-strip-label">BETA</span>
      </div>
      <p class="beta-strip-text">
        Currently in testing. Verified &amp; 100% secure.
      </p>
      <div class="beta-strip-shield" title="HealthyLine Verified & Encrypted Session">
        <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm-2 16l-4-4 1.41-1.41L10 14.17l6.59-6.59L18 9l-8 8z"/>
        </svg>
      </div>
      <button 
        type="button" 
        class="beta-strip-close" 
        id="closeBetaStripBtn" 
        @click="dismissBetaStrip" 
        aria-label="Close beta banner"
        title="Dismiss notification"
      >
        <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <line x1="18" y1="6" x2="6" y2="18"></line>
          <line x1="6" y1="6" x2="18" y2="18"></line>
        </svg>
      </button>
    </div>
    
    <!-- Body Scroll Container -->
    <div ref="chatBodyRef" class="tt-chat-body" :class="{ 'is-compare-tab': activeTab === 'compare' }">
      <!-- HOME VIEW -->
      <div v-if="activeTab === 'home'" class="tt-chat-home-view" :class="{ 'has-deals': showDeals && !showOrderAuthCard }">
        <div class="welcome-box" :class="{ 'has-deals': showDeals && !showOrderAuthCard }">
          <!-- Order Auth Card Modal when My Orders is clicked -->
          <OrderAuthCard 
            v-if="showOrderAuthCard" 
            @submit="handleOrderAuthSubmit" 
            @cancel="showOrderAuthCard = false" 
          />

          <!-- "Ask a question" Hero Card (Pinterest Spotlight): opens the Messages tab -->
          <div 
            v-if="!showOrderAuthCard" 
            class="spotlight-card" 
            role="button"
            tabindex="0"
            @click="switchTab('messages')"
            @keydown.enter="switchTab('messages')"
            @keydown.space.prevent="switchTab('messages')"
          >
            <div class="spotlight-content is-online">
              <strong class="spotlight-title"><span class="spotlight-online" aria-hidden="true"><span class="spotlight-online-pulse"></span><span class="spotlight-online-core"></span></span>Ask a question</strong>
              <p class="spotlight-desc">✦ AI Agent and team can help</p>
            </div>
            <!-- A round button with a speech bubble, in place of the thin arrow: the banner
                 is seen to be pressed, and to start a dialogue. The bubble "writes" its two
                 lines and pops, once in a few seconds (styles at the end of this file).
                 Next to the stylesheet of an earlier version it is a small still bubble. -->
            <span class="spotlight-bubble" aria-hidden="true">
              <svg class="spotlight-bubble-icon" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">
                <path class="spotlight-bubble-shape" fill="currentColor" d="M6.5 3h11A4.5 4.5 0 0 1 22 7.5v5a4.5 4.5 0 0 1-4.5 4.5H9.2l-5.6 4.2A1 1 0 0 1 2 20.4V7.5A4.5 4.5 0 0 1 6.5 3z"/>
                <rect class="spotlight-bubble-line is-first" fill="#1a3b3d" x="6.5" y="7" width="11" height="2" rx="1"/>
                <rect class="spotlight-bubble-line is-second" fill="#1a3b3d" x="6.5" y="11" width="7" height="2" rx="1"/>
              </svg>
            </span>
          </div>

          <!-- Daily deals from the Google Sheet, or the built-in boxes (rendered only while something is live) -->
          <!-- Holiday deals (built in): a block of their own, above the boxes -->
          <DealsCarousel
            v-if="!showOrderAuthCard && hasHoliday"
            set="holiday"
            @showAll="openDeals()"
          />

          <!-- under the holiday deals the boxes stand on a band of light grey: two blocks, told apart -->
          <DealsCarousel 
            v-if="!showOrderAuthCard && showDeals" 
            :shaded="hasHoliday"
            :more="!hasHoliday"
            @showAll="openDeals()" 
          />

          <!-- while the holiday deals are live: one button under the sale blocks, it opens the tab (the feed starts with the holiday deals) -->
          <DealsAllButton
            v-if="!showOrderAuthCard && hasHoliday"
            @open="openDeals()"
          />

          <!-- POPULAR QUESTIONS / STARTER CHIPS (temporarily hidden) -->
          <div v-if="!showOrderAuthCard && showStarterTopics" class="starter-topics-section">
            <div class="section-label">Recommended Topics</div>
            <div class="starter-grid">
              <button 
                v-for="(item, idx) in starterSuggestions"
                :key="idx"
                class="topic-chip-card"
                @click="handleSendMessage(item.title)"
              >
                <div class="topic-chip-header">
                  <span class="topic-icon">{{ item.icon }}</span>
                  <span class="topic-title">{{ item.title }}</span>
                </div>
                <p v-if="item.desc" class="topic-desc">{{ item.desc }}</p>
                <svg class="topic-arrow" xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="9 18 15 12 9 6"/>
                </svg>
              </button>
            </div>
          </div>

           <!-- Quick Navigation Cards Grid (4 side-by-side / 2x2 grid) -->
          <div v-if="!showOrderAuthCard" class="pinterest-cards-section">
            <div class="section-label">Explore &amp; Services</div>

            <div class="cards-duo-grid trio-layout">
              <!-- BEST SELLERS -->
              <button v-if="showBestSellers" class="duo-card" @click="switchTab('catalog')">
                <div class="duo-icon-box best-sellers-icon">
                  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M12 2l2.4 7.2h7.6l-6.1 4.5 2.3 7.3-6.2-4.6-6.2 4.6 2.3-7.3-6.1-4.5h7.6z"/>
                  </svg>
                </div>
                <div class="duo-info">
                  <strong>Best Sellers</strong>
                  <small>Top mats</small>
                </div>
              </button>

              <!-- COMPARE SERIES -->
              <button v-if="showCompare" class="duo-card" @click="switchTab('compare')">
                <div class="duo-icon-box compare-icon">
                  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M16 3h5v5"/>
                    <path d="M4 20L21 3"/>
                    <path d="M21 16v5h-5"/>
                    <path d="M15 15l6 6"/>
                    <path d="M4 4l5 5"/>
                  </svg>
                </div>
                <div class="duo-info">
                  <strong>Compare</strong>
                  <small>Side-by-side</small>
                </div>
              </button>

              <!-- MY ORDERS -->
              <button v-if="showMyOrders" class="duo-card" @click="showOrderAuthCard = true">
                <div class="duo-icon-box order-icon">
                  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                    <polyline points="14 2 14 8 20 8"></polyline>
                    <line x1="16" y1="13" x2="8" y2="13"></line>
                    <line x1="16" y1="17" x2="8" y2="17"></line>
                    <polyline points="10 9 9 9 8 9"></polyline>
                  </svg>
                </div>
                <div class="duo-info">
                  <strong>My Orders</strong>
                  <small>Track shipments</small>
                </div>
              </button>

              <!-- PARTNERSHIP -->
              <button class="duo-card" @click="handleSendMessage('I want to partner with HealthyLine')">
                <div class="duo-icon-box partner-icon">
                  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
                    <circle cx="9" cy="7" r="4"></circle>
                    <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
                    <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
                  </svg>
                </div>
                <div class="duo-info">
                  <strong>Partnership</strong>
                  <small>Collab inquiries</small>
                </div>
              </button>
            </div>
          </div>

        </div>
      </div>
      
      <!-- CATALOG VIEW -->
      <div v-else-if="activeTab === 'catalog' && showBestSellers" class="tt-chat-catalog-view">
        <ProductCatalog 
          @askQuestion="handleSendMessage" 
          @compareSeries="handleOpenCompare"
        />
      </div>

      <!-- SERIES COMPARISON VIEW -->
      <div v-else-if="activeTab === 'compare' && showCompare" class="tt-chat-compare-view">
        <SeriesComparison 
          :initialSeriesIdA="compareInitialA" 
          :initialSeriesIdB="compareInitialB" 
          @askQuestion="handleSendMessage" 
          @selectCatalogSeries="handleOpenCompare"
        />
      </div>

      <!-- DEALS VIEW (deals from the Google Sheet and the built-in boxes) -->
      <div v-else-if="activeTab === 'deals'" class="tt-chat-deals-view" :class="{ 'has-feed': hasHoliday }">
        <!-- with the holiday deals: one feed of everything on sale; otherwise the list of the boxes / of the sheet -->
        <OffersFeed v-if="hasHoliday" />
        <DealsList v-else />
      </div>

      <!-- MESSAGES VIEW -->
      <div v-else class="tt-chat-messages-view">
        <ChatMessage
          v-for="message in messages"
          :key="message.id"
          :message="message"
          @openCustomerAuth="showOrderAuthCard = true; authTriggerSource = 'rag'; scrollToBottom()"
        />

        <!-- Customer Authentication Card within Chat flow -->
        <div v-if="showOrderAuthCard" class="chat-auth-card-inline-container">
          <OrderAuthCard 
            @submit="handleOrderAuthSubmit" 
            @cancel="handleOrderAuthCancel" 
          />
        </div>

        <div v-if="false" class="empty-messages-prompt">
          <div class="starter-header">
            <h3>How can we help you today?</h3>
            <p>Select a quick topic or type your message below:</p>
          </div>

          <div class="starter-suggestions">
            <button 
              v-for="(suggestion, idx) in starterSuggestions" 
              :key="idx"
              class="suggestion-chip"
              @click="handleSendMessage(suggestion.query)"
            >
              <span class="chip-icon">{{ suggestion.icon }}</span>
              <div class="chip-text-group">
                <span class="chip-title">{{ suggestion.title }}</span>
                <span class="chip-sub">{{ suggestion.desc }}</span>
              </div>
              <svg class="chip-arrow" xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="9 18 15 12 9 6"/>
              </svg>
            </button>
          </div>
        </div>
        
        <div v-if="waitingForResponse" class="tt-chat-typing">
          <div class="tt-chat-typing-dot"></div>
          <div class="tt-chat-typing-dot"></div>
          <div class="tt-chat-typing-dot"></div>
        </div>
      </div>
    </div>
    
    <!-- Footer (Messages Tab Input) -->
    <div v-if="activeTab === 'messages'" class="tt-chat-footer">
      <div class="footer-input-section">
        <div v-if="showPrivacyForm" class="tt-chat-privacy-container">
          <ConfirmPrivacy 
            :privacyUrl="currentPrivacyAction?.action"
            @confirm="handlePrivacyConfirm"
          />
        </div>
        
        <div v-else-if="showProvinceForm" class="tt-chat-province-container">
          <SelectProvince 
            @select="handleProvinceSelect"
          />
        </div>
        
        <div v-else-if="showDatePicker" class="tt-chat-datepicker-container">
          <Datepicker 
            :label="currentDatePickerAction?.label"
            @select="handleDateSelect"
          />
        </div>
        
        <div v-else-if="showInputComponent" class="tt-chat-input-component-container">
          <SpecialInput 
            :inputType="currentInputAction?.type || 'input_type_text'"
            :label="currentInputAction?.label"
            @submit="handleInputSubmit"
          />
        </div>
        
        <div v-else class="tt-chat-input-container">
          <ChatInput @send="handleSendMessage" />
        </div>
      </div>
    </div>
  </div>
</template>

<style lang="scss">
.tt-chat {
  display: flex;
  flex-direction: column;
  height: 100%;
  width: 100%;
  background: #ffffff;
  font-family: var(--tt-chat-font-family);
  z-index: 99;
  
  &-top-bar {
    width: 100%;
    height: 24px;
    background: #f1f5f9;
    border-bottom: 1px solid #e2e8f0;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;

    .top-bar-accent {
      width: 34px;
      height: 3.5px;
      border-radius: 9999px;
      background: #cbd5e1;
      opacity: 0.85;
    }
  }

  &-header {
    position: relative;
    z-index: 600;
    padding: 14px 18px;
    background: #ffffff;
    border-bottom: 1px solid #f1f5f9;
    display: flex;
    align-items: center;
    justify-content: space-between;

    .header-brand-box {
      display: flex;
      align-items: center;
      gap: 10px;

      .online-status-dot {
        position: relative;
        width: 12px;
        height: 12px;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        transform: translateY(-4px);

        .dot-core {
          position: relative;
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: #10b981;
          box-shadow: 0 0 6px rgba(16, 185, 129, 0.6);
          z-index: 2;
        }

        .dot-pulse {
          position: absolute;
          width: 12px;
          height: 12px;
          border-radius: 50%;
          background: rgba(16, 185, 129, 0.45);
          animation: status-ping 2.8s cubic-bezier(0, 0, 0.2, 1) infinite;
          z-index: 1;
        }
      }

      .header-info {
        display: flex;
        flex-direction: column;

        .title-row {
          display: flex;
          align-items: center;
          gap: 6px;

          h2 {
            margin: 0;
            font-size: 16.5px;
            font-weight: 700;
            color: #0f172a;
            letter-spacing: -0.2px;
            line-height: 1.2;
          }

          .verified-pill {
            display: inline-flex;
            align-items: center;
            gap: 2px;
            background: #eef7f8;
            border: 1px solid #d4ebed;
            color: #1a3b3d;
            font-size: 10px;
            font-weight: 700;
            padding: 1px 6px;
            border-radius: 10px;
          }
        }

        p {
          margin: 2px 0 0;
          font-size: 12px;
          color: #64748b;
          line-height: 1.2;
        }
      }
    }

    .header-actions {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-shrink: 0;
      position: relative;
      z-index: 650;

      .header-menu-container {
        position: relative;
        z-index: 700;
      }

      .header-action-btn {
        background: #f1f5f9;
        border: 1px solid #e2e8f0;
        color: #334155;
        width: 36px;
        height: 36px;
        border-radius: 10px;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
        padding: 0;

        svg {
          display: block;
          width: 18px;
          height: 18px;
        }

        &.more-btn {
          color: #334155;

          &:hover, &.active {
            background: #e2e8f0;
            color: #0f172a;
            border-color: #cbd5e1;
          }
        }

        &.close-btn {
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          color: #475569;
          box-shadow: 0 1px 3px rgba(15, 23, 42, 0.06);

          svg {
            display: block;
            width: 17px;
            height: 17px;
            stroke: #475569;
            transition: stroke 0.15s ease, transform 0.15s ease;
          }

          &:hover {
            background: #ef4444;
            color: #ffffff;
            border-color: #ef4444;
            box-shadow: 0 2px 8px rgba(239, 68, 68, 0.3);
            transform: scale(1.06);

            svg {
              stroke: #ffffff;
              transform: rotate(90deg);
            }
          }

          &:active {
            transform: scale(0.94);
          }
        }
      }

      .header-dropdown-menu {
        position: absolute;
        top: calc(100% + 8px);
        right: 0;
        width: 170px;
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 12px;
        box-shadow: 0 12px 36px -4px rgba(15, 23, 42, 0.2), 0 6px 16px -2px rgba(15, 23, 42, 0.12);
        padding: 4px;
        display: flex;
        flex-direction: column;
        z-index: 9999;

        .dropdown-item {
          width: 100%;
          background: transparent;
          border: none;
          border-radius: 8px;
          padding: 9px 12px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          text-align: left;
          text-decoration: none;
          box-sizing: border-box;
          cursor: pointer;
          transition: background 0.15s ease, color 0.15s ease;

          .dropdown-item-label {
            font-size: 13.5px;
            font-weight: 500;
            color: #1e293b;
          }

          .dropdown-item-icon {
            color: #64748b;
            flex-shrink: 0;
            transition: color 0.15s ease;
          }

          &:hover {
            background: #f1f5f9;

            .dropdown-item-label {
              color: #0f172a;
              font-weight: 600;
            }

            .dropdown-item-icon {
              color: #1a3b3d;
            }
          }

          &:active {
            background: #e2e8f0;
          }
        }
      }
    }
  }

  &-beta-strip {
    background: #f0fdfa;
    border-bottom: 1px solid #ccfbf1;
    padding: 7px 14px;
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 12px;
    line-height: 1.35;
    color: #134e4a;
    flex-shrink: 0;

    .beta-strip-badge {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      background: #0d9488;
      color: #ffffff;
      font-size: 9.5px;
      font-weight: 700;
      letter-spacing: 0.5px;
      padding: 2px 6px;
      border-radius: 9999px;
      flex-shrink: 0;
      line-height: 1;

      .beta-strip-dot {
        width: 4.5px;
        height: 4.5px;
        background-color: #5eead4;
        border-radius: 50%;
        display: inline-block;
      }
    }

    .beta-strip-text {
      margin: 0;
      flex: 1;
      font-size: 11.5px;
      color: #134e4a;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;

      strong {
        font-weight: 600;
        color: #042f2e;
      }
    }

    .beta-strip-shield {
      color: #0d9488;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .beta-strip-close {
      background: transparent;
      border: none;
      color: #0d9488;
      cursor: pointer;
      padding: 3px;
      margin-left: 2px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border-radius: 4px;
      flex-shrink: 0;
      transition: background 0.15s ease, color 0.15s ease, transform 0.15s ease;

      &:hover {
        background: rgba(13, 148, 136, 0.15);
        color: #0f766e;
      }

      &:active {
        background: rgba(13, 148, 136, 0.25);
        transform: scale(0.92);
      }

      &:focus-visible {
        outline: 2px solid #0d9488;
        outline-offset: 1px;
      }
    }
  }
  
  &-body {
    flex: 1;
    overflow-y: auto;
    padding: 16px;
    display: flex;
    flex-direction: column;
    background: #ffffff;
    position: relative;
    z-index: 1;

    &.is-compare-tab {
      padding: 0;
    }
  }
  
  &-catalog-view {
    width: 100%;
    max-width: 480px;
    margin: 0 auto;
    padding: 4px 0 20px;
  }

  &-compare-view {
    width: 100%;
    max-width: 480px;
    margin: 0 auto;
    padding: 0 0 20px;
  }

  &-deals-view {
    width: 100%;
    max-width: 480px;
    margin: 0 auto;
    padding: 0 0 20px;

    /* the feed of the offers ends with a band that runs down to the end of the panel (OffersFeed.vue) */
    &.has-feed {
      padding-bottom: 0;
    }
  }

  &-messages-view {
    display: flex;
    flex-direction: column;
    width: 100%;
  }

  &-footer {
    border-top: 1px solid #f1f5f9;
    background: #ffffff;

    .footer-input-section {
      padding: 12px 16px;
    }
  }
  
  &-typing {
    display: flex;
    align-items: center;
    padding: 10px 14px;
    width: fit-content;
    background: #ffffff;
    border: 1px solid #e2e8f0;
    border-radius: 16px 16px 16px 4px;
    margin-bottom: 12px;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.03);
    
    &-dot {
      width: 6px;
      height: 6px;
      background: #1a3b3d;
      border-radius: 50%;
      margin: 0 3px;
      animation: tt-chat-typing 1.2s infinite ease-in-out;
      
      &:nth-child(2) { animation-delay: 0.2s; }
      &:nth-child(3) { animation-delay: 0.4s; }
    }
  }
  
  &-privacy-container,
  &-province-container,
  &-datepicker-container,
  &-input-component-container,
  &-input-container {
    width: 100%;
  }
}

@keyframes tt-chat-typing {
  0%, 100% { transform: translateY(0); opacity: 0.4; }
  50% { transform: translateY(-4px); opacity: 1; }
}

.tt-chat-home-view {
  height: 100%;
  display: flex;
  flex-direction: column;

  /* With the deals block the Home view is taller than the panel: let it grow, the body scrolls */
  &.has-deals {
    height: auto;
    min-height: 100%;
    flex-shrink: 0;
  }
}

.welcome-box {
  width: 100%;
  max-width: 460px;
  margin: 0 auto;
  height: 100%;
  padding: 4px 0 12px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  box-sizing: border-box;

  /* Top AI status badge */
  .home-top-badge-row {
    display: flex;
    align-items: center;
    width: 100%;
    padding: 0;

    .home-top-badge {
      width: 100%;
      box-sizing: border-box;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 7px;
      font-size: 12px;
      font-weight: 600;
      color: #132e30;
      background: rgba(19, 46, 48, 0.06);
      border: 1px solid rgba(19, 46, 48, 0.1);
      padding: 7px 14px;
      border-radius: 12px;
      letter-spacing: 0.1px;
      text-align: center;

      .sparkle-icon {
        font-size: 13px;
        color: #d4af37;
      }
    }
  }

  /* Spotlight Ask Hero Card (~40%) */
  .spotlight-card {
    position: relative;
    width: 100%;
    flex: 0 0 38%;
    background: linear-gradient(135deg, #0f2728 0%, #1a3b3d 50%, #245255 100%);
    color: #ffffff;
    border-radius: 20px;
    padding: 16px 20px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    cursor: pointer;
    border: 1px solid rgba(255, 255, 255, 0.18);
    box-shadow: 0 12px 28px -4px rgba(19, 46, 48, 0.42), 0 0 0 1px rgba(255, 255, 255, 0.1);
    transition: all 0.25s cubic-bezier(0.16, 1, 0.3, 1);
    overflow: hidden;
    box-sizing: border-box;

    &::before {
      content: '';
      position: absolute;
      top: -40%;
      right: -15%;
      width: 220px;
      height: 220px;
      background: radial-gradient(circle, rgba(212, 175, 55, 0.2) 0%, rgba(26, 59, 61, 0) 70%);
      pointer-events: none;
    }

    &:hover {
      transform: translateY(-2px);
      box-shadow: 0 16px 34px -4px rgba(19, 46, 48, 0.55), 0 0 0 1.5px rgba(212, 175, 55, 0.4);

      .spotlight-arrow {
        color: #ffffff;
        transform: translateX(3px);
      }
    }

    &:focus-visible {
      outline: 2px solid #5eead4;
      outline-offset: 2px;
    }

    .spotlight-arrow {
      color: rgba(255, 255, 255, 0.7);
      flex-shrink: 0;
      transition: transform 0.2s ease, color 0.2s ease;
      z-index: 1;
    }

    .spotlight-content {
      display: flex;
      flex-direction: column;
      gap: 3px;
      text-align: left;
      z-index: 1;

      .spotlight-badge {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        font-size: 11px;
        font-weight: 800;
        text-transform: uppercase;
        letter-spacing: 0.6px;
        color: #5eead4;
        background: rgba(94, 234, 212, 0.12);
        border: 1px solid rgba(94, 234, 212, 0.25);
        padding: 2px 8px;
        border-radius: 20px;
        width: fit-content;
        margin-bottom: 2px;

        .sparkle-icon {
          font-size: 12px;
          color: #d4af37;
        }
      }

      .spotlight-title {
        font-size: 17px;
        font-weight: 800;
        line-height: 1.2;
        color: #ffffff;
        letter-spacing: -0.2px;
      }

      .spotlight-desc {
        margin: 0;
        font-size: 12.5px;
        color: rgba(255, 255, 255, 0.9);
      }

      /* "Online" pulse in front of the title: the same signal as the dot in the header.
         The dot hangs to the left of both text lines. */
      &.is-online {
        position: relative;
        padding-left: 23px; /* same distance between dot and text as in the header */
      }

      .spotlight-online {
        position: absolute;
        left: 0;
        top: 4px; /* middle of the title line (17px x 1.2) */
        width: 12px;
        height: 12px;
        display: flex;
        align-items: center;
        justify-content: center;
        pointer-events: none;
      }

      .spotlight-online-core {
        position: relative;
        width: 9px;
        height: 9px;
        border-radius: 50%;
        background: #34d399;
        box-shadow: 0 0 8px rgba(52, 211, 153, 0.75);
        z-index: 2;
      }

      .spotlight-online-pulse {
        position: absolute;
        width: 13px;
        height: 13px;
        border-radius: 50%;
        background: rgba(52, 211, 153, 0.5);
        animation: status-ping 2.8s cubic-bezier(0, 0, 0.2, 1) infinite;
        z-index: 1;
      }
    }
  }

  .section-label {
    font-size: 11.5px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.6px;
    color: #64748b;
    margin-bottom: 6px;
    text-align: left;
  }

  .pinterest-cards-section {
    flex: 0 0 58%;
    display: flex;
    flex-direction: column;
    justify-content: space-between;

    .cards-duo-grid {
      display: flex;
      flex-direction: column;
      flex: 1;
      gap: 8px;

      &.trio-layout {
        display: flex;
        flex-direction: column;
        grid-template-columns: none;
      }

      .duo-card {
        background: #ffffff;
        border: 1px solid #e8ecf1;
        border-radius: 12px;
        padding: 8px 14px;
        display: flex;
        flex-direction: row;
        align-items: center;
        text-align: left;
        gap: 12px;
        cursor: pointer;
        box-shadow: 0 2px 6px rgba(15, 23, 42, 0.02);
        transition: all 0.22s cubic-bezier(0.16, 1, 0.3, 1);
        width: 100%;
        flex: 1;
        box-sizing: border-box;

        &:hover {
          transform: translateY(-1px);
          box-shadow: 0 4px 12px rgba(15, 23, 42, 0.06);
          border-color: #cbd5e1;
        }

        &:active {
          transform: translateY(0);
        }

        .duo-icon-box {
          width: 36px;
          height: 36px;
          border-radius: 10px;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;

          &.best-sellers-icon {
            background: #fef3c7;
            color: #d97706;
            border: 1px solid #fde68a;
          }

          &.compare-icon {
            background: #e6f4f1;
            color: #0d655f;
            border: 1px solid #ccebe6;
          }

          &.order-icon {
            background: #eef7f8;
            color: #1a3b3d;
            border: 1px solid #d4ebed;
          }

          &.partner-icon {
            background: #f1f5f9;
            color: #475569;
            border: 1px solid #e2e8f0;
          }
        }

        .duo-info {
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          text-align: left;
          gap: 3px;
          flex: 1;
          min-width: 0;

          strong {
            font-size: 13.5px;
            font-weight: 700;
            color: #0f172a;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            max-width: 100%;
            line-height: 1.25;
          }

          small {
            font-size: 11.5px;
            color: #475569;
            line-height: 1.25;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            max-width: 100%;
            font-weight: 500;
          }
        }
      }
    }
  }

  /* With the deals block the Home view scrolls, so its blocks take their
     natural height instead of 38% / 58% of the panel. */
  &.has-deals {
    height: auto;
    flex: 1 0 auto;
    justify-content: flex-start;
    gap: 16px;

    .spotlight-card {
      flex: 0 0 auto;
      min-height: 84px;
    }

    .pinterest-cards-section {
      flex: 0 0 auto;

      .cards-duo-grid {
        flex: 0 0 auto;

        .duo-card {
          flex: 0 0 auto;
          min-height: 54px;
        }
      }
    }
  }

  .starter-topics-section {
    display: flex;
    flex-direction: column;

    .starter-grid {
      display: flex;
      flex-direction: column;
      gap: 8px;

      .topic-chip-card {
        background: #ffffff;
        border: 1px solid #e8ecf1;
        border-radius: 12px;
        padding: 12px 14px;
        text-align: left;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        width: 100%;
        box-sizing: border-box;
        transition: all 0.2s ease;

        &:hover {
          background: #f8fafc;
          border-color: #1a3b3d;
          transform: translateY(-1px);

          .topic-arrow {
            color: #1a3b3d;
            transform: translateX(2px);
          }
        }

        .topic-chip-header {
          display: flex;
          align-items: center;
          gap: 10px;
          flex: 1;

          .topic-icon {
            font-size: 16px;
            line-height: 1;
            flex-shrink: 0;
          }

          .topic-title {
            font-size: 13.5px;
            font-weight: 500;
            color: #0f172a;
            line-height: 1.35;
          }
        }

        .topic-desc {
          margin: 0;
          font-size: 11px;
          color: #64748b;
          line-height: 1.3;
        }

        .topic-arrow {
          color: #94a3b8;
          flex-shrink: 0;
          transition: all 0.2s ease;
        }
      }
    }
  }
}

.empty-messages-prompt {
  padding: 20px 12px 12px;
  text-align: center;

  .starter-header {
    margin-bottom: 18px;

    .starter-icon-badge {
      width: 36px;
      height: 36px;
      border-radius: 50%;
      background: #eef7f8;
      color: #1a3b3d;
      font-size: 16px;
      font-weight: 700;
      display: flex;
      align-items: center;
      justify-content: center;
      margin: 0 auto 10px;
    }

    h3 {
      font-size: 16px;
      font-weight: 700;
      color: #0f172a;
      margin: 0 0 4px;
    }

    p {
      font-size: 12.5px;
      color: #64748b;
      margin: 0;
    }
  }

  .starter-suggestions {
    display: flex;
    flex-direction: column;
    gap: 8px;

    .suggestion-chip {
      display: flex;
      align-items: center;
      gap: 12px;
      background: #ffffff;
      border: 1px solid #e8ecf1;
      border-radius: 14px;
      padding: 11px 14px;
      text-align: left;
      cursor: pointer;
      transition: all 0.2s ease;
      box-shadow: 0 2px 6px rgba(0, 0, 0, 0.02);

      &:hover {
        border-color: #1a3b3d;
        background: #f8fafc;
        transform: translateY(-1px);

        .chip-arrow {
          color: #1a3b3d;
          transform: translateX(2px);
        }
      }

      .chip-icon {
        font-size: 18px;
        flex-shrink: 0;
      }

      .chip-text-group {
        flex: 1;
        display: flex;
        flex-direction: column;

        .chip-title {
          font-size: 13.5px;
          font-weight: 700;
          color: #0f172a;
        }

        .chip-sub {
          font-size: 11.5px;
          color: #64748b;
        }
      }

      .chip-arrow {
        color: #cbd5e1;
        flex-shrink: 0;
        transition: all 0.2s ease;
      }
    }
  }
}

.tt-chat-top-nav {
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: #ffffff;
  border-bottom: 1px solid #e2e8f0;
  padding: 0 12px;
  gap: 2px;
  position: relative;
  z-index: 50;
  flex-shrink: 0;

  .nav-tab-btn {
    flex: 1;
    min-width: 0;
    white-space: nowrap;
    display: inline-flex;
    flex-direction: row;
    align-items: center;
    justify-content: center;
    gap: 4px;
    background: transparent;
    border: none;
    color: #64748b;
    font-size: 11px;
    font-weight: 500;
    cursor: pointer;
    padding: 10px 2px;
    border-radius: 0;
    position: relative;
    box-shadow: none;
    transition: all 0.2s ease;
    -webkit-tap-highlight-color: transparent;

    &:hover {
      color: #0f172a;
      background: #f8fafc;
    }

    &:active {
      transform: scale(0.97);
    }

    &.active {
      background: transparent;
      border: none;
      color: #0f172a;
      font-weight: 600;

      &::after {
        content: '';
        position: absolute;
        bottom: 0;
        left: 8px;
        right: 8px;
        height: 2.5px;
        background: #0f172a;
        border-radius: 2px 2px 0 0;
      }

      .nav-icon-box {
        color: #0f172a;
      }

      span {
        color: #0f172a;
        font-weight: 600;
      }
    }

    .nav-icon-box {
      position: relative;
      width: 16px;
      height: 16px;
      display: flex;
      align-items: center;
      justify-content: center;
      color: inherit;
      flex-shrink: 0;
      transition: all 0.2s ease;

      svg {
        width: 15px;
        height: 15px;
        transition: transform 0.2s ease;
      }
    }

    /* Deals tab: sale accent colour when selected */
    &.nav-deals-btn.active {
      color: #7b1f25;

      &::after {
        background: #7b1f25;
      }

      .nav-icon-box,
      span {
        color: #7b1f25;
      }
    }

    /* The tab of the boxes while another tab is open: it stands out, so that
       the offer is not missed: the sale colour on a soft tint that slowly
       breathes. Only colours change, so the five tabs fit as before. */
    &.nav-deals-btn.is-promo {
      color: #7b1f25;

      &::before {
        content: '';
        position: absolute;
        top: 6px;
        right: 1px;
        bottom: 6px;
        left: 1px;
        z-index: -1;
        border-radius: 9px;
        background-color: rgba(123, 31, 37, 0.1);
        animation: tt-chat-promo-tab 2.4s ease-in-out infinite;
      }

      .nav-icon-box,
      span {
        color: #7b1f25;
        font-weight: 600;
      }

      &:hover {
        color: #641920;
        background: transparent;

        &::before {
          background-color: rgba(123, 31, 37, 0.2);
          animation: none;
        }
      }
    }
  }

  /* Five tabs: each one is sized by its label so that all of them fit
     (if they ever do not, the bar scrolls sideways instead of clipping) */
  &.has-deals {
    padding: 0 6px;
    overflow-x: auto;
    scrollbar-width: none;

    &::-webkit-scrollbar {
      display: none;
    }

    .nav-tab-btn {
      flex: 1 0 auto;
      gap: 3px;
      padding: 10px 2px;
    }
  }
}

@keyframes tt-chat-promo-tab {
  0%,
  100% {
    background-color: rgba(123, 31, 37, 0.07);
  }

  50% {
    background-color: rgba(123, 31, 37, 0.2);
  }
}

/* less motion asked in the system: the tint stays, it does not breathe */
@media (prefers-reduced-motion: reduce) {
  .tt-chat-top-nav .nav-tab-btn.nav-deals-btn.is-promo::before {
    animation: none;
  }
}

/* Phones: five tabs fit as text-only labels */
@media (max-width: 430px) {
  .tt-chat-top-nav.has-deals {
    padding: 0 6px;
    gap: 0;

    .nav-tab-btn {
      padding: 10px 3px;

      .nav-icon-box {
        display: none;
      }
    }
  }
}

@media (max-width: 360px) {
  .tt-chat-top-nav.has-deals {
    padding: 0 4px;

    .nav-tab-btn {
      padding: 10px 2px;
    }
  }
}

.bottom-nav-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: #ffffff;
  border-bottom: 1px solid #e2e8f0;
  padding: 8px 12px;
  gap: 6px;
  box-shadow: 0 1px 4px rgba(15, 23, 42, 0.03);
  position: relative;
  z-index: 50;
  flex-shrink: 0;

  .nav-tab-btn {
    flex: 1;
    min-width: 0;
    white-space: nowrap;
    display: inline-flex;
    flex-direction: row;
    align-items: center;
    justify-content: center;
    gap: 4px;
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    color: #475569;
    font-size: 11px;
    font-weight: 600;
    cursor: pointer;
    padding: 7px 3px;
    border-radius: 9px;
    position: relative;
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.03);
    transition: all 0.18s cubic-bezier(0.16, 1, 0.3, 1);
    -webkit-tap-highlight-color: transparent;

    &:hover {
      background: #f1f5f9;
      border-color: #cbd5e1;
      color: #0f172a;
    }

    &:active {
      transform: scale(0.96);
      background: #e2e8f0;
    }

    &.active {
      background: #132e30;
      border-color: #132e30;
      color: #ffffff;
      box-shadow: 0 2px 6px rgba(19, 46, 48, 0.25);

      .nav-icon-box {
        color: #d4af37;
      }

      span {
        color: #ffffff;
        font-weight: 700;
      }
    }

    .nav-icon-box {
      position: relative;
      width: 16px;
      height: 16px;
      display: flex;
      align-items: center;
      justify-content: center;
      color: inherit;
      flex-shrink: 0;
      transition: all 0.2s ease;

      svg {
        width: 15px;
        height: 15px;
        transition: transform 0.2s ease;
      }

    .messages-badge {
      margin-left: 4px;
      min-width: 17px;
      height: 17px;
      background: #ef4444;
      color: #ffffff;
      font-size: 9.5px;
      font-weight: 700;
      padding: 0 5px;
      border-radius: 9999px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      line-height: 1;
      box-shadow: 0 1px 3px rgba(239, 68, 68, 0.3);
      flex-shrink: 0;
    }
    }

    span {
      letter-spacing: 0.1px;
      transition: color 0.2s ease;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 100%;
    }
  }
}

.menu-pop-enter-active,
.menu-pop-leave-active {
  transition: opacity 0.18s cubic-bezier(0.16, 1, 0.3, 1), transform 0.18s cubic-bezier(0.16, 1, 0.3, 1);
  transform-origin: top right;
}

.menu-pop-enter-from,
.menu-pop-leave-to {
  opacity: 0;
  transform: scale(0.92) translateY(-6px);
}

@keyframes status-ping {
  0% {
    transform: scale(0.9);
    opacity: 0.8;
  }
  50% {
    transform: scale(2.3);
    opacity: 0;
  }
  100% {
    transform: scale(2.3);
    opacity: 0;
  }
}

/* Less motion asked for in the system settings: the dot stays, with a still halo.
   (Same selector as the rule above, so that this one wins.) */
@media (prefers-reduced-motion: reduce) {
  .welcome-box .spotlight-card .spotlight-content .spotlight-online-pulse {
    animation: none;
  }
}

.chat-auth-card-inline-container {
  margin: 12px 0 16px;
  animation: slide-up 0.25s cubic-bezier(0.16, 1, 0.3, 1);
}
/* The banner "Ask a question": a round button with a speech bubble stands in
   place of the thin arrow, so that the banner is seen to be pressed and to start
   a dialogue. The selectors repeat `.welcome-box .spotlight-card` so that these
   rules win over the block above. (The rules of `.spotlight-arrow` stay there
   for an earlier `widget.js` next to this stylesheet.) */
.welcome-box .spotlight-card {
  /* a press is felt on a phone as well, where nothing hovers */
  &:active {
    transform: scale(0.985);
  }

  .spotlight-bubble {
    position: relative;
    z-index: 1;
    flex: 0 0 auto;
    width: 40px;
    height: 40px;
    margin-left: 12px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    background: #ffffff;
    color: #1a3b3d;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.28);
    transition: transform 0.2s cubic-bezier(0.16, 1, 0.3, 1);
  }

  &:hover .spotlight-bubble {
    transform: scale(1.08);
  }

  /* The bubble is alive: its two lines are written one after the other, then
     the bubble pops from its tail, as a message that has just been sent; a
     rest, and again. */
  .spotlight-bubble-icon {
    display: block;
    overflow: visible;
    transform-origin: 12% 88%;
    animation: tt-ask-pop 4.8s ease-in-out infinite;
  }

  .spotlight-bubble-line {
    fill: #ffffff;
    transform-box: fill-box;
    transform-origin: 0 50%;

    &.is-first {
      animation: tt-ask-line-first 4.8s ease-in-out infinite;
    }

    &.is-second {
      animation: tt-ask-line-second 4.8s ease-in-out infinite;
    }
  }
}

/* Narrow phones (under 360): the round button and the second line are a little
   smaller, so that the second line stays on one line */
@media (max-width: 359px) {
  .welcome-box .spotlight-card {
    padding: 16px 12px 16px 14px;

    .spotlight-content .spotlight-desc {
      font-size: 12px;
    }

    .spotlight-bubble {
      width: 32px;
      height: 32px;
      margin-left: 6px;
    }

    .spotlight-bubble-icon {
      width: 20px;
      height: 20px;
    }
  }
}

@keyframes tt-ask-line-first {
  0%, 6% {
    transform: scaleX(0);
    opacity: 1;
  }
  22%, 92% {
    transform: scaleX(1);
    opacity: 1;
  }
  98%, 100% {
    transform: scaleX(1);
    opacity: 0;
  }
}

@keyframes tt-ask-line-second {
  0%, 26% {
    transform: scaleX(0);
    opacity: 1;
  }
  38%, 92% {
    transform: scaleX(1);
    opacity: 1;
  }
  98%, 100% {
    transform: scaleX(1);
    opacity: 0;
  }
}

@keyframes tt-ask-pop {
  0%, 38%, 50%, 100% {
    transform: scale(1);
  }
  43% {
    transform: scale(1.16);
  }
}

/* Less motion asked for in the system settings: the bubble stands still, with both lines */
@media (prefers-reduced-motion: reduce) {
  .welcome-box .spotlight-card .spotlight-bubble-icon,
  .welcome-box .spotlight-card .spotlight-bubble-line.is-first,
  .welcome-box .spotlight-card .spotlight-bubble-line.is-second {
    animation: none;
  }
}
</style>
