/** Shared message pieces: bot row (avatar + column), bubbles, typing dots. */
import { h, rich } from '../utils/dom.js';
import { t } from '../i18n/index.js';

/** Bot turn: "AI" avatar on the left, content column on the right. */
export function botRow(content, { wide = false, settled = false } = {}) {
  return h(
    'div',
    { class: `bai-row bai-row--bot${settled ? ' is-settled' : ''}` },
    h('div', { class: 'bai-avatar', 'aria-hidden': 'true' }, t.avatar),
    h('div', { class: `bai-col${wide ? ' bai-col--wide' : ''}` }, content),
  );
}

/** Grey bot bubble: optional bold title, body text, and a 💡 hint box. */
export function botBubble({ title, text, hint, variant } = {}) {
  return h(
    'div',
    { class: `bai-bubble--bot${variant ? ` bai-bubble--${variant}` : ''}` },
    title && h('p', { class: 'bai-bubble__title' }, rich(title)),
    text && h('p', { class: title ? 'bai-bubble__sub' : 'bai-bubble__text' }, rich(text)),
    hint && h('div', { class: 'bai-hint' }, h('span', { 'aria-hidden': 'true' }, '💡 '), h('em', null, hint)),
  );
}

export function userBubble(text) {
  return h('div', { class: 'bai-row bai-row--user' }, h('div', { class: 'bai-bubble--user' }, text));
}

export function typingIndicator() {
  return botRow(
    h('div', { class: 'bai-typing', role: 'status', 'aria-label': t.typing }, h('span'), h('span'), h('span')),
  );
}

/** Uppercase section label ("SELECT A RANGE") with an optional right-side element. */
export function section(label, body, aside) {
  return h(
    'div',
    { class: 'bai-section bai-interactive' },
    label && h('div', { class: 'bai-section__head' }, h('p', { class: 'bai-label' }, label), aside),
    body,
  );
}
