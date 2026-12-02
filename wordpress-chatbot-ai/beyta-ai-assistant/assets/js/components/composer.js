/** Input footer — rounded text field, send button, privacy + "Powered by". */
import { h, icon } from '../utils/dom.js';
import { t } from '../i18n/index.js';

export function Composer({ onSend, onBeforeInput }) {
  const input = h('input', {
    type: 'text',
    class: 'bai-composer__input',
    placeholder: t.placeholder,
    'aria-label': t.inputLabel,
    autocomplete: 'off',
    enterkeyhint: 'send',
    maxlength: '1000',
  });
  const send = h('button', { type: 'submit', class: 'bai-send', 'aria-label': t.send, disabled: true }, icon('send', 16));

  const sync = () => {
    send.disabled = !input.value.trim();
  };
  input.addEventListener('input', sync);
  // Guests: don't let them type; the caller shows the login prompt instead
  input.addEventListener('focus', () => {
    if (onBeforeInput && onBeforeInput() === false) input.blur();
  });

  const form = h('form', { class: 'bai-composer', novalidate: true }, input, send);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    if (onSend(text) !== false) {
      input.value = '';
      sync();
    }
  });

  const el = h(
    'footer',
    { class: 'bai-footer' },
    form,
    h(
      'div',
      { class: 'bai-meta' },
      h('span', { class: 'bai-meta__privacy' }, icon('lock', 12), t.privacy),
      h('span', { class: 'bai-meta__brand' }, `${t.poweredBy} `, h('strong', null, t.brand)),
    ),
  );

  return { el, input };
}
