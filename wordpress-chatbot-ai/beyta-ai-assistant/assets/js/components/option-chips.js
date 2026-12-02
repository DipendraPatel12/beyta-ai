/**
 * `options` block — a question with choices.
 *   layout 'chips' + mode 'single'  → location, property type, bedrooms
 *   layout 'grid'  + mode 'multi'   → amenities (icon tiles + checkboxes, note, Skip/Continue)
 */
import { h, icon, maskIcon } from '../utils/dom.js';
import { t } from '../i18n/index.js';
import { botRow, botBubble, section } from './bubble.js';

const same = (a, b) => a === b || (a != null && b != null && String(a) === String(b));

/** Row of single-choice chips. Selected chip shows a ✓. */
export function chipGroup({ options, selected, settled, variant = 'default', label, onSelect }) {
  return h(
    'div',
    { class: `bai-chips bai-chips--${variant} bai-interactive`, role: 'group', 'aria-label': label || null },
    options.map((opt) => {
      const isSelected = same(selected, opt.value);
      return h(
        'button',
        {
          type: 'button',
          class: `bai-chip${isSelected ? ' is-selected' : ''}`,
          'aria-pressed': String(isSelected),
          disabled: settled,
          onClick: () => onSelect(opt),
        },
        isSelected && (variant === 'welcome' ? icon('check-chip', 14) : h('span', { 'aria-hidden': 'true' }, '✓')),
        opt.label,
      );
    }),
  );
}

export function Options(message, ctx) {
  const { block } = message;
  return block.layout === 'grid' && block.mode === 'multi' ? amenityQuestion(message, ctx) : chipQuestion(message, ctx);
}

function chipQuestion(message, ctx) {
  const { block, settled, answer } = message;
  const chips = chipGroup({
    options: block.options,
    selected: answer?.value,
    settled,
    label: block.label || block.title || block.text,
    onSelect: (opt) => ctx.answer(message, { value: opt.value, label: opt.reply || opt.label }),
  });

  return botRow([botBubble(block), block.label ? section(block.label, chips) : chips], { settled });
}

function amenityQuestion(message, ctx) {
  const { block, settled, answer } = message;
  const selected = new Set(Array.isArray(answer?.value) ? answer.value : []);

  const count = h('span', { class: 'bai-count', 'aria-live': 'polite' });
  const updateCount = () => {
    count.textContent = selected.size ? t.selectedCount(selected.size) : '';
  };

  const tiles = block.options.map((opt) => {
    const tile = h(
      'button',
      {
        type: 'button',
        class: `bai-tile${selected.has(opt.value) ? ' is-selected' : ''}`,
        role: 'checkbox',
        'aria-checked': String(selected.has(opt.value)),
        disabled: settled,
      },
      h(
        'span',
        { class: 'bai-tile__main' },
        opt.icon && h('span', { class: 'bai-tile__icon' }, maskIcon(opt.icon, 14)),
        h('span', { class: 'bai-tile__label' }, opt.label),
      ),
      h('span', { class: 'bai-check', 'aria-hidden': 'true' }, icon('checkbox-tick', 10)),
    );
    tile.addEventListener('click', () => {
      if (selected.has(opt.value)) selected.delete(opt.value);
      else selected.add(opt.value);
      const on = selected.has(opt.value);
      tile.classList.toggle('is-selected', on);
      tile.setAttribute('aria-checked', String(on));
      updateCount();
    });
    return tile;
  });
  updateCount();

  const noteId = `bai-note-${message.id}`;
  const note =
    block.note &&
    h('input', {
      id: noteId,
      type: 'text',
      class: 'bai-input bai-input--soft',
      placeholder: block.note.placeholder || '',
      value: answer?.note || '',
      maxlength: '300',
      disabled: settled,
    });

  const submit = (skip) => {
    const values = skip ? [] : [...selected];
    const labels = block.options.filter((o) => values.includes(o.value)).map((o) => o.label);
    const noteText = skip ? '' : note?.value.trim() || '';
    ctx.answer(
      message,
      { value: values, note: noteText, label: labels.length ? labels.join(', ') : t.noAmenities },
      { echo: block.echo !== false },
    );
  };

  const content = [
    botBubble(block),
    section(block.label, h('div', { class: 'bai-grid bai-grid--amenities', role: 'group', 'aria-label': block.label }, tiles), count),
    note &&
      h(
        'div',
        { class: 'bai-note bai-interactive' },
        h('label', { class: 'bai-note__label', for: noteId }, block.note.label),
        note,
      ),
    h(
      'div',
      { class: 'bai-actions bai-interactive' },
      h('button', { type: 'button', class: 'bai-btn bai-btn--ghost', disabled: settled, onClick: () => submit(true) }, t.skip),
      h(
        'button',
        { type: 'button', class: 'bai-btn bai-btn--primary', disabled: settled, onClick: () => submit(false) },
        t.continue,
        h('span', { class: 'bai-btn__icon' }, icon('arrow-right', 11.9583, 9.625)),
      ),
    ),
  ];

  return botRow(content, { wide: true, settled });
}
