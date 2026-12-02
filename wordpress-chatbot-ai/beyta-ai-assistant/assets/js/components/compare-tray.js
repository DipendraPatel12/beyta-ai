/**
 * Compare tray — sits between the conversation and the input box.
 *   1 selected  → pill "Select one more property to compare."
 *   2+ selected → "Are You Ready to get Comparison…" + Skip / Continue to Comparison →
 * (Figma: "Chat Bot Full View - select property for compare")
 */
import { h, icon } from '../utils/dom.js';
import { t } from '../i18n/index.js';
import { MAX_COMPARE } from '../store.js';

export function CompareTray({ onContinue, onSkip }) {
  const hintText = h('span', null);
  const hint = h('p', { class: 'bai-tray__hint', role: 'status' }, icon('select-window', 11), hintText);

  const ready = h(
    'div',
    { class: 'bai-tray__ready' },
    h('p', { class: 'bai-tray__label' }, t.compareReady),
    h(
      'div',
      { class: 'bai-actions bai-tray__actions' },
      h('button', { type: 'button', class: 'bai-btn bai-btn--ghost', onClick: onSkip }, t.compareSkip),
      h(
        'button',
        { type: 'button', class: 'bai-btn bai-btn--primary', onClick: onContinue },
        t.compareContinue,
        h('span', { class: 'bai-btn__icon' }, icon('arrow-right', 11.9583, 9.625)),
      ),
    ),
  );

  const el = h('div', { class: 'bai-tray', hidden: true, 'aria-live': 'polite' }, hint, ready);
  let flashTimer;

  return {
    el,
    /** count = selected properties; busy hides the tray while a reply is loading */
    update({ count, busy }) {
      clearTimeout(flashTimer);
      el.hidden = busy || count === 0;
      el.classList.toggle('is-ready', count >= 2);
      hint.hidden = count >= 2;
      ready.hidden = count < 2;
      hintText.textContent = count === 1 ? t.compareHintOne : t.compareHintNone;
    },
    /** Briefly show a message in the pill (e.g. the 3-property limit). */
    flash(message, restore) {
      el.hidden = false;
      hint.hidden = false;
      ready.hidden = true;
      hintText.textContent = message || t.compareLimit(MAX_COMPARE);
      clearTimeout(flashTimer);
      flashTimer = setTimeout(restore, 2600);
    },
  };
}
