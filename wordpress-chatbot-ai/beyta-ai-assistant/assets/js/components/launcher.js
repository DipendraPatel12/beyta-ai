/** Floating launcher: welcome pill + 64px circular button (Figma: "Floating icon"). */
import { h, icon } from '../utils/dom.js';
import { t } from '../i18n/index.js';

export function Launcher({ onOpen, onDismissPill }) {
  const pill = h(
    'div',
    { class: 'bai-pill' },
    h(
      'button',
      { type: 'button', class: 'bai-pill__open', onClick: onOpen },
      h('span', { class: 'bai-pill__sparkle', 'aria-hidden': 'true' }, '✨'),
      h(
        'span',
        { class: 'bai-pill__text' },
        `${t.pillLead} `,
        h('strong', null, t.pillBrand),
        h('span', { class: 'bai-pill__extra' }, t.pillExtra),
      ),
    ),
    h(
      'button',
      { type: 'button', class: 'bai-pill__close', 'aria-label': t.pillDismiss, onClick: onDismissPill },
      icon('pill-close', 7.5, 11.5),
    ),
  );

  const fab = h(
    'button',
    { type: 'button', class: 'bai-fab', 'aria-label': t.launcherLabel, 'aria-haspopup': 'dialog', 'aria-expanded': 'false' },
    h('span', { class: 'bai-fab__icon' }, icon('sparkle-white', 25.5, 24)),
    h('span', { class: 'bai-fab__dot', 'aria-hidden': 'true' }),
  );
  fab.addEventListener('click', onOpen);

  const root = h('div', { class: 'bai-launcher' }, pill, fab);

  return {
    el: root,
    fab,
    update({ open, pillDismissed }) {
      root.classList.toggle('is-hidden', open);
      root.inert = open;
      fab.setAttribute('aria-expanded', String(open));
      pill.hidden = pillDismissed;
    },
  };
}
