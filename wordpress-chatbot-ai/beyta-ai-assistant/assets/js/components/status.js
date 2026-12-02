/** Small system blocks: analyzing, suggestions, plain text, error, user. */
import { h, rich } from '../utils/dom.js';
import { t } from '../i18n/index.js';
import { botRow, botBubble, userBubble } from './bubble.js';
import { chipGroup } from './option-chips.js';

/** `text` — plain bot message (supports **bold**), optional small caption under it. */
export function Text(message) {
  const { text, hint, caption } = message.block;
  return botRow([botBubble({ text, hint }), caption && h('p', { class: 'bai-caption' }, rich(caption))]);
}

/** `user` — the visitor's own message. */
export function User(message) {
  return userBubble(message.block.text);
}

/**
 * `analyzing` — "Analyzing..." line. If the block carries `next`, the UI
 * immediately sends that payload (e.g. { action: 'search' }) and removes
 * this line once the answer arrives.
 */
export function Analyzing(message, ctx) {
  if (message.settled) return null;
  queueMicrotask(() => ctx.followUp(message));
  return h('p', { class: 'bai-status-line', role: 'status' }, message.block.text || 'Analyzing');
}

/** `suggestions` — quick follow-up chips ("Compare Top 2", "Refine Search"…). */
export function Suggestions(message, ctx) {
  const { block, settled, answer } = message;
  return h(
    'div',
    { class: `bai-suggestions${settled ? ' is-settled' : ''}` },
    block.text && h('p', { class: 'bai-suggestions__text' }, rich(block.text)),
    chipGroup({
      options: block.items.map((item, i) => ({ ...item, value: item.value ?? i })),
      selected: answer?.value,
      settled,
      onSelect: (item) => ctx.suggest(message, item),
    }),
  );
}

/** `error` — friendly failure message with a retry button. */
export function ErrorBlock(message, ctx) {
  return botRow([
    botBubble({ text: message.block.text || t.errorGeneric, variant: 'error' }),
    message.block.retry &&
      h('button', { type: 'button', class: 'bai-btn bai-btn--ghost', onClick: () => ctx.retry(message) }, t.retry),
  ]);
}
