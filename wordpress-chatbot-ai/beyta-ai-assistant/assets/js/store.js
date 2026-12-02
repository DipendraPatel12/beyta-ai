/**
 * Widget state + persistence.
 *
 * messages: [{ id, role: 'bot' | 'user', block: {type, ...}, settled, answer }]
 *   - block   what to render (comes from the API, see docs/api-contract.md)
 *   - settled true once the user answered that block
 *   - answer  what they picked ({ value, label, note })
 *
 * Chat history lives in sessionStorage (survives page navigation,
 * cleared when the tab closes). Pill dismissal lives in localStorage.
 */
import { config } from './config.js';

const SESSION_KEY = 'beyta-ai:session:v1';
const PILL_KEY = 'beyta-ai:pill-dismissed';

const listeners = new Set();

function uid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function read(storage, key, fallback) {
  try {
    const raw = storage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function write(storage, key, value) {
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or blocked (private mode) — the widget still works */
  }
}

let saved = read(sessionStorage, SESSION_KEY, null);
// Logging in or out starts a fresh chat: never show one account's conversation to a guest or another user.
if (saved && saved.loggedIn !== config.loggedIn) {
  saved = null;
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    /* storage blocked: nothing to clear */
  }
}

const state = {
  sessionId: saved?.sessionId || uid(),
  open: Boolean(saved?.open),
  messages: Array.isArray(saved?.messages) ? saved.messages : [],
  preferences: saved?.preferences || {},
  compare: Array.isArray(saved?.compare) ? saved.compare : [], // property ids picked for comparison
  view: saved?.view === 'full' ? 'full' : 'compact', // popup or full-page chat
  pillDismissed: Boolean(read(localStorage, PILL_KEY, false)),
};

function persist() {
  write(sessionStorage, SESSION_KEY, {
    sessionId: state.sessionId,
    loggedIn: config.loggedIn,
    open: state.open,
    messages: state.messages,
    preferences: state.preferences,
    compare: state.compare,
    view: state.view,
  });
}

export const MAX_COMPARE = 3;

function emit(event) {
  persist();
  listeners.forEach((fn) => fn(event, state));
}

export const store = {
  get state() {
    return state;
  },

  subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },

  find(id) {
    return state.messages.find((m) => m.id === id);
  },

  /** Latest unanswered bot question, optionally for a given step. */
  openQuestion(step) {
    for (let i = state.messages.length - 1; i >= 0; i--) {
      const m = state.messages[i];
      if (m.role === 'bot' && m.block.step && !m.settled && (!step || m.block.step === step)) return m;
    }
    return null;
  },

  addMessage({ role, block }, meta) {
    const message = { id: uid(), role, block, settled: false, answer: null };
    state.messages.push(message);
    emit({ type: 'add', message, meta });
    return message;
  },

  updateMessage(id, patch, meta) {
    const message = this.find(id);
    if (!message) return;
    Object.assign(message, patch);
    emit({ type: 'update', message, meta });
  },

  removeMessage(id) {
    const index = state.messages.findIndex((m) => m.id === id);
    if (index === -1) return;
    const [message] = state.messages.splice(index, 1);
    emit({ type: 'remove', message });
  },

  setOpen(open) {
    if (state.open === open) return;
    state.open = open;
    emit({ type: 'open' });
  },

  setPreferences(preferences) {
    state.preferences = { ...state.preferences, ...preferences };
    emit({ type: 'preferences' });
  },

  /** Latest message of a block type (e.g. the newest property_results). */
  lastOfType(type) {
    for (let i = state.messages.length - 1; i >= 0; i--) {
      if (state.messages[i].block.type === type) return state.messages[i];
    }
    return null;
  },

  findResults(resultsId) {
    return state.messages.find((m) => m.block.type === 'property_results' && m.block.results_id === resultsId) || null;
  },

  /** Property object from any results list in the conversation. */
  findProperty(id) {
    for (const m of state.messages) {
      const hit = m.block.type === 'property_results' && m.block.items.find((p) => String(p.id) === String(id));
      if (hit) return hit;
    }
    return null;
  },

  isCompared(id) {
    return state.compare.some((x) => String(x) === String(id));
  },

  /** Returns false when the limit is reached and nothing changed. */
  toggleCompare(id) {
    if (this.isCompared(id)) {
      state.compare = state.compare.filter((x) => String(x) !== String(id));
    } else {
      if (state.compare.length >= MAX_COMPARE) {
        emit({ type: 'compare', limit: true });
        return false;
      }
      state.compare = [...state.compare, id];
    }
    emit({ type: 'compare' });
    return true;
  },

  clearCompare() {
    if (!state.compare.length) return;
    state.compare = [];
    emit({ type: 'compare' });
  },

  setView(view) {
    if (state.view === view) return;
    state.view = view;
    emit({ type: 'view' });
  },

  dismissPill() {
    state.pillDismissed = true;
    write(localStorage, PILL_KEY, true);
    emit({ type: 'pill' });
  },

  /** Clear the conversation (keeps the same session id). */
  reset() {
    state.messages = [];
    state.preferences = {};
    state.compare = [];
    emit({ type: 'reset' });
  },
};
