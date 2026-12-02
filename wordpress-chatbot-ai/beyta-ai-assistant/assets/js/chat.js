/**
 * Conversation controller — the glue between UI events, the store and the API.
 * Components never call the API directly; they call these methods.
 */
import { store } from './store.js';
import { api } from './api/index.js';
import { t } from './i18n/index.js';
import { sleep } from './utils/dom.js';

const RESTART = /^(start over|restart|reset)$/i;

export function createChat({ onBusyChange, onCompareStart }) {
  let pending = 0; // requests in flight (a follow-up can start while another finishes)
  let busy = false;
  const followUps = new Set();

  const track = (delta) => {
    pending += delta;
    const next = pending > 0;
    if (next !== busy) {
      busy = next;
      onBusyChange?.(busy);
    }
  };

  /** Send one request to POST /chat and append the returned blocks. */
  async function call(payload) {
    track(+1);
    try {
      const res = await api.sendMessage({ session_id: store.state.sessionId, ...payload });
      if (res?.preferences) store.setPreferences(res.preferences);

      // Typed text that answered an open question → mark that question answered
      if (res?.resolved) {
        const question = store.openQuestion(res.resolved.step);
        if (question) store.updateMessage(question.id, { settled: true, answer: res.resolved });
      }

      const blocks = res?.blocks || [];
      let added = 0;
      for (const block of blocks) {
        // "show more": extra cards are merged into the existing results list
        if (block.type === 'property_results' && block.mode === 'append') {
          const target = store.findResults(block.results_id) || store.lastOfType('property_results');
          if (target) {
            const from = target.block.items.length;
            store.updateMessage(
              target.id,
              { block: { ...target.block, items: [...target.block.items, ...block.items], more: block.more, total: block.total ?? target.block.total } },
              { revealFrom: from },
            );
            continue;
          }
        }
        if (added > 0) await sleep(140);
        store.addMessage({ role: 'bot', block }, { scroll: added === 0 });
        added++;
      }
      return true;
    } catch (err) {
      console.error('[Beyta AI]', err);
      store.addMessage({
        role: 'bot',
        block: { type: 'error', text: err?.code === 'network' ? t.errorNetwork : t.errorGeneric, retry: payload },
      });
      return false;
    } finally {
      track(-1);
    }
  }

  function restart() {
    store.reset();
    return call({ action: 'start', reset: true });
  }

  return {
    get busy() {
      return busy;
    },

    /** First open: ask the API for the welcome block. */
    start() {
      if (!store.state.messages.length && !busy) call({ action: 'start' });
    },

    /** User picked an answer in a question block. */
    answer(message, answer, { echo = true } = {}) {
      if (busy || message.settled) return;
      store.updateMessage(message.id, { settled: true, answer });
      if (echo) store.addMessage({ role: 'user', block: { type: 'user', text: answer.label } });
      call({ step: message.block.step, value: answer.value, note: answer.note || undefined });
    },

    /** User typed in the composer. Returns false to keep the text in the input. */
    send(text) {
      if (busy) return false;
      if (RESTART.test(text)) {
        restart();
        return true;
      }
      const open = store.openQuestion();
      store.addMessage({ role: 'user', block: { type: 'user', text } });
      call({ message: text, step: open?.block.step });
      return true;
    },

    /** A block asked for an automatic follow-up request (e.g. analyzing → search). */
    async followUp(message) {
      if (followUps.has(message.id) || message.settled || !message.block.next) return;
      followUps.add(message.id);
      await call(message.block.next);
      store.updateMessage(message.id, { settled: true });
      followUps.delete(message.id);
    },

    /** "show more →" under a results list. */
    loadMore(message) {
      const { more, results_id: resultsId } = message.block;
      if (busy || !more) return Promise.resolve(false);
      return call({ action: more.action || 'show_more', cursor: more.cursor, results_id: resultsId });
    },

    /** Compare button on a property card. */
    toggleCompare(propertyId) {
      return store.toggleCompare(propertyId);
    },

    /**
     * Start a comparison: user bubble "Yes, Compare A vs B", then POST /chat
     * { action: 'compare', value: [ids] }. The reply (analyzing → report) is
     * shown in the full view, which the UI opens via onCompareStart.
     */
    compare(ids) {
      if (busy || !ids?.length || ids.length < 2) return false;
      const titles = ids.map((id) => store.findProperty(id)?.title || `#${id}`);
      store.addMessage({ role: 'user', block: { type: 'user', text: t.compareReply(titles) } });
      onCompareStart?.();
      call({ action: 'compare', value: ids }).then(() => store.clearCompare());
      return true;
    },

    /** Suggestion chip clicked. */
    suggest(message, item) {
      if (busy || message.settled) return;
      // "Show more" just expands the latest list; the chips stay usable
      if (item.action === 'show_more') {
        const results = store.lastOfType('property_results');
        if (results?.block.more) this.loadMore(results);
        return;
      }
      if (item.action === 'compare') {
        if (this.compare(item.value)) store.updateMessage(message.id, { settled: true, answer: { value: item.value } });
        return;
      }
      store.updateMessage(message.id, { settled: true, answer: { value: item.value } });
      if (item.action === 'restart') {
        restart();
        return;
      }
      store.addMessage({ role: 'user', block: { type: 'user', text: item.label } });
      call({ action: item.action, value: item.value });
    },

    /** Retry a failed request. */
    retry(message) {
      if (busy) return;
      store.removeMessage(message.id);
      call(message.block.retry);
    },
  };
}
