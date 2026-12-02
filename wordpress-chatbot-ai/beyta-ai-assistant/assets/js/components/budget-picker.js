/**
 * `budget` block — preset ranges in a 2-column grid, plus a Custom Budget
 * option that opens Min / Max fields (Figma: budget + custom budget states).
 */
import { h, icon } from '../utils/dom.js';
import { t } from '../i18n/index.js';
import { formatRange, parseAmount } from '../utils/format.js';
import { botRow, botBubble, section } from './bubble.js';

export function BudgetPicker(message, ctx) {
  const { block, settled, answer } = message;
  const chosen = answer?.value;
  const isChosen = (r) => chosen && Number(chosen.min) === r.min && Number(chosen.max) === r.max;
  const customChosen = Boolean(answer?.custom);

  const ranges = block.ranges.map((range) => {
    const selected = !customChosen && isChosen(range);
    return h(
      'button',
      {
        type: 'button',
        class: `bai-range${selected ? ' is-selected' : ''}`,
        'aria-pressed': String(selected),
        disabled: settled,
        onClick: () => ctx.answer(message, { value: { min: range.min, max: range.max }, label: range.label }),
      },
      h('span', null, range.label),
      selected ? h('span', { 'aria-hidden': 'true' }, '✓') : h('span', { class: 'bai-range__dot', 'aria-hidden': 'true' }),
    );
  });

  /* Custom budget */
  const customLabel = block.custom?.label || t.customBudget;
  const customButton = h(
    'button',
    {
      type: 'button',
      class: `bai-range bai-range--custom${customChosen ? ' is-selected' : ''}`,
      'aria-expanded': 'false',
      disabled: settled,
    },
    h('span', null, customChosen ? answer.label : customLabel),
    customChosen ? h('span', { 'aria-hidden': 'true' }, '✓') : icon('plus', 14),
  );

  const minInput = h('input', { type: 'text', inputmode: 'decimal', class: 'bai-input', placeholder: t.min, 'aria-label': `${customLabel} ${t.min}` });
  const maxInput = h('input', { type: 'text', inputmode: 'decimal', class: 'bai-input', placeholder: t.max, 'aria-label': `${customLabel} ${t.max}` });
  const error = h('p', { class: 'bai-field-error', role: 'alert', hidden: true });

  const submitCustom = (event) => {
    event.preventDefault();
    const min = minInput.value.trim() ? parseAmount(minInput.value) : 0;
    const max = parseAmount(maxInput.value);
    if (min == null || !max || min >= max) {
      error.textContent = t.budgetInvalid;
      error.hidden = false;
      return;
    }
    ctx.answer(message, { value: { min, max }, label: formatRange(min, max), custom: true });
  };

  const customPanel = h(
    'form',
    { class: 'bai-custom bai-interactive', hidden: true, novalidate: true, onSubmit: submitCustom },
    h('p', { class: 'bai-custom__label' }, customLabel),
    h('div', { class: 'bai-custom__row' }, minInput, maxInput, h('button', { type: 'submit', class: 'bai-btn bai-btn--primary bai-btn--set' }, t.set)),
    error,
  );

  customButton.addEventListener('click', () => {
    customButton.hidden = true;
    customButton.setAttribute('aria-expanded', 'true');
    customPanel.hidden = false;
    minInput.focus();
  });

  const grid = h('div', { class: 'bai-grid', role: 'group', 'aria-label': block.label }, ranges, customButton);

  return botRow(
    [
      botBubble(block),
      section(block.label, grid),
      block.help && h('p', { class: 'bai-help bai-interactive' }, icon('info', 12), block.help),
      !settled && customPanel,
    ],
    { wide: true, settled },
  );
}
