/** `pref_summary` block — "Preferences Saved" card with label/value tags. */
import { h, icon } from '../utils/dom.js';

export function PrefSummary(message) {
  const { block } = message;
  return h(
    'section',
    { class: 'bai-summary', 'aria-label': block.title },
    h('div', { class: 'bai-summary__head' }, icon('check-circle', 16), block.title),
    h(
      'div',
      { class: 'bai-summary__tags' },
      block.items.map((item) => h('span', { class: 'bai-tag' }, `${item.label}:`, h('strong', null, item.value))),
    ),
  );
}
