/** Intro block: glow, sparkle icon, greeting, Buy / Rent choice (Figma: "Welcome Modal"). */
import { h, icon } from '../utils/dom.js';
import { chipGroup } from './option-chips.js';

export function Welcome(message, ctx) {
  const { block, settled, answer } = message;

  return h(
    'div',
    { class: `bai-welcome${settled ? ' is-settled' : ''}` },
    h('div', { class: 'bai-welcome__glow', 'aria-hidden': 'true' }, icon('welcome-glow', 250)),
    h('div', { class: 'bai-welcome__icon', 'aria-hidden': 'true' }, icon('sparkle-navy', 25.5, 24)),
    h(
      'div',
      { class: 'bai-welcome__content' },
      h(
        'div',
        { class: 'bai-welcome__bubble' },
        h('p', { class: 'bai-welcome__text' }, `${block.greeting} `, h('strong', null, block.name), '.', h('br'), block.text),
        h('p', { class: 'bai-welcome__question' }, block.question),
      ),
      chipGroup({
        options: block.options,
        selected: answer?.value,
        settled,
        variant: 'welcome',
        label: block.question,
        onSelect: (opt) => ctx.answer(message, { value: opt.value, label: opt.reply || opt.label }),
      }),
    ),
  );
}
