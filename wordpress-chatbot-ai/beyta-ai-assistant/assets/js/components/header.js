/** Chat header — navy bar with AI badge, title, Online status, expand/collapse and close. */
import { h, icon } from '../utils/dom.js';
import { t } from '../i18n/index.js';

export function Header({ titleId, onClose, onToggleView }) {
  const viewIcon = icon('expand', 16);
  const viewButton = h(
    'button',
    { type: 'button', class: 'bai-icon-btn bai-header__view', 'aria-label': t.expand, title: t.expand, onClick: onToggleView },
    viewIcon,
  );

  const el = h(
    'header',
    { class: 'bai-header' },
    h(
      'div',
      { class: 'bai-header__brand' },
      h('div', { class: 'bai-badge', 'aria-hidden': 'true' }, icon('bolt', 20), h('span', { class: 'bai-badge__dot' })),
      h(
        'div',
        { class: 'bai-header__text' },
        h(
          'div',
          { class: 'bai-header__title-row' },
          h('h2', { class: 'bai-header__title', id: titleId }, t.title),
          h('span', { class: 'bai-status' }, t.online),
        ),
        h('p', { class: 'bai-header__subtitle' }, t.subtitle),
      ),
    ),
    h(
      'div',
      { class: 'bai-header__controls' },
      viewButton,
      h('button', { type: 'button', class: 'bai-icon-btn', 'aria-label': t.close, title: t.close, onClick: onClose }, icon('close', 16)),
    ),
  );

  return {
    el,
    update({ full }) {
      const label = full ? t.collapse : t.expand;
      viewIcon.src = viewIcon.src.replace(/(expand|collapse)\.svg/, full ? 'collapse.svg' : 'expand.svg');
      viewButton.setAttribute('aria-label', label);
      viewButton.title = label;
    },
  };
}
