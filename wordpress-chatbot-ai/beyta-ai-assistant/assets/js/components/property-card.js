/**
 * Property card (Figma: results list in the chat).
 * Photo with "Best Match" badge · title + match % · price + flag ·
 * location · specs · ✨ reason · View Property / Compare.
 */
import { h, icon } from '../utils/dom.js';
import { t } from '../i18n/index.js';
import { formatPrice } from '../utils/format.js';

function specs(p) {
  const parts = [];
  if (p.beds != null) parts.push(p.beds === 0 ? t.studio : `${p.beds} ${p.beds === 1 ? t.bed : t.beds}`);
  if (p.baths != null) parts.push(`${p.baths} ${p.baths === 1 ? t.bath : t.baths}`);
  if (p.area_m2 != null) parts.push(`${p.area_m2} m²`);
  return parts.join(' · ');
}

const isExternal = (url) => /^https?:\/\//i.test(url || '');

export function compareButtonState(button, selected) {
  button.classList.toggle('is-selected', selected);
  button.closest('.bai-card')?.classList.toggle('is-selected', selected);
  button.setAttribute('aria-pressed', String(selected));
  button.textContent = selected ? `✓ ${t.selected}` : t.compare;
}

export function PropertyCard(p, ctx) {
  const titleId = `bai-prop-${p.id}-${Math.random().toString(36).slice(2, 7)}`;

  const compare = h('button', {
    type: 'button',
    class: 'bai-card__compare',
    'data-compare-id': p.id,
    'aria-describedby': titleId,
    onClick: () => ctx.toggleCompare(p.id),
  });
  const card = h(
    'article',
    { class: 'bai-card', 'aria-labelledby': titleId },
    h(
      'div',
      { class: 'bai-card__media' },
      p.image && h('img', { src: p.image, alt: p.title, loading: 'lazy', decoding: 'async' }),
      p.best_match && h('span', { class: 'bai-card__best' }, icon('star', 7.89258, 7.52344), t.bestMatch),
    ),
    h(
      'div',
      { class: 'bai-card__body' },
      h(
        'div',
        { class: 'bai-card__info' },
        h(
          'div',
          { class: 'bai-card__head' },
          h('h3', { class: 'bai-card__title', id: titleId, title: p.title }, p.title),
          p.match != null && h('span', { class: 'bai-match' }, t.matchLabel(p.match)),
        ),
        h(
          'div',
          { class: 'bai-card__price-row' },
          h(
            'p',
            { class: 'bai-card__price' },
            formatPrice(p.price),
            p.price_period && h('small', null, ` / ${p.price_period === 'month' ? t.perMonth : p.price_period}`),
          ),
          p.flag && h('span', { class: `bai-flag bai-flag--${p.flag.tone || 'success'}` }, p.flag.label),
        ),
        // Narrow cards: location and specs on two lines. Wide cards: one row with a dot between.
        h(
          'div',
          { class: 'bai-card__meta' },
          p.location &&
            h('p', { class: 'bai-card__loc' }, h('span', { class: 'bai-card__pin' }, icon('pin', 8.39969, 10.1394)), h('span', { dir: 'auto' }, p.location)),
          p.location && h('span', { class: 'bai-card__dot', 'aria-hidden': 'true' }, icon('dot', 6)),
          h('p', { class: 'bai-card__specs' }, specs(p)),
        ),
      ),
      p.reason && h('p', { class: 'bai-card__reason' }, h('span', { class: 'bai-card__sparkle', 'aria-hidden': 'true' }, '✨'), p.reason),
      h(
        'div',
        { class: 'bai-card__actions' },
        h(
          'a',
          {
            class: 'bai-card__view',
            href: p.url || '#',
            target: isExternal(p.url) ? '_blank' : null,
            rel: isExternal(p.url) ? 'noopener' : null,
            'aria-describedby': titleId,
          },
          t.viewProperty,
        ),
        compare,
      ),
    ),
  );
  compareButtonState(compare, ctx.isCompared(p.id));
  return card;
}
