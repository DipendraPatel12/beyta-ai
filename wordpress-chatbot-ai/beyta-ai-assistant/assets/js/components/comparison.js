/**
 * `comparison` block — the full comparison report
 * (Figma: "Chat Bot Full View - Property Comparison").
 *
 *   intro · property cards · Beyta Recommendation · section tabs ·
 *   Key Differences · Financial · Location & Neighborhood · All Property Details
 *
 * All values arrive pre-formatted from the API; this file only lays them out.
 * Layout adapts to the report width (container query `bai-cmp`), so it works
 * in the full view, the 440px popup and on phones.
 */
import { config } from '../config.js';
import { h, icon, rich, prefersReducedMotion } from '../utils/dom.js';
import { t } from '../i18n/index.js';
import { botRow } from './bubble.js';

/* Icon names + design sizes (assets/icons/cmp-*.svg) */
const ICONS = {
  bed: ['cmp-bed', 13.3333, 9.33333],
  bath: ['cmp-bath', 13.3333, 13.3333],
  area: ['cmp-area', 11.345, 11.345],
  outdoor: ['cmp-outdoor', 13.3333, 13.3333],
  none: ['cmp-none', 9.33333, 9.33333],
  pin: ['cmp-pin', 10, 12.5],
  arrow: ['cmp-arrow', 10.6667, 10.6667],
  heart: ['cmp-heart', 15, 13.7625],
  badge: ['cmp-badge', 16.5, 15.75],
  thumb: ['cmp-thumb', 14, 13.3333],
  piggy: ['cmp-piggy', 13.3333, 12.6667],
  checkPrimary: ['cmp-check-blue', 10.8667, 8.01667],
  checkNeutral: ['cmp-check-green', 10.8667, 8.01667],
  scale: ['cmp-scale', 15, 14.25],
  money: ['cmp-money', 18.3333, 13.3333],
  map: ['cmp-map', 15, 15],
  list: ['cmp-list', 15, 15],
  tag: ['cmp-tag', 13.3167, 13.3333],
  ruler: ['cmp-ruler', 13.3333, 8],
  outdoor2: ['cmp-outdoor2', 12, 13.3333],
  building: ['cmp-building', 12, 12],
  chevron: ['cmp-chevron', 9, 5.55],
  linkArrow: ['cmp-link-arrow', 8.28516, 3.28125],
};
const ic = (key) => {
  const spec = ICONS[key];
  return spec ? icon(spec[0], spec[1], spec[2]) : null;
};

const isExternal = (url) => /^https?:\/\//i.test(url || '');
const linkAttrs = (url) => ({ href: url || '#', target: isExternal(url) ? '_blank' : null, rel: isExternal(url) ? 'noopener' : null });

/** A table cell value: string or { text, strong, muted, faint, mono, tone, dot } */
function value(v) {
  const c = typeof v === 'string' ? { text: v } : v || { text: '—' };
  const cls = ['bai-val', c.strong && 'is-strong', c.muted && 'is-muted', c.faint && 'is-faint', c.mono && 'is-mono', c.tone && `tone-${c.tone}`]
    .filter(Boolean)
    .join(' ');
  return h('span', { class: cls, dir: 'auto' }, c.dot && h('span', { class: 'bai-val__dot', 'aria-hidden': 'true' }), c.text);
}

function sectionHead(iconKey, title, aside) {
  return h('div', { class: 'bai-cmp-section__head' }, h('h4', { class: 'bai-cmp-section__title' }, ic(iconKey), title), aside);
}

/* ---------- Property cards ---------- */
function propertyCards(block) {
  return h(
    'div',
    { class: 'bai-cmp__cards', role: 'list', style: { '--n': String(block.properties.length) } },
    block.properties.map((p) => {
      const saved = h(
        'button',
        { type: 'button', class: 'bai-cmp-card__save', 'aria-pressed': 'false', 'aria-label': t.saveProperty(p.title), title: t.save },
        ic('heart'),
      );
      saved.addEventListener('click', () => saved.setAttribute('aria-pressed', String(saved.getAttribute('aria-pressed') !== 'true')));

      return h(
        'article',
        { class: 'bai-cmp-card', role: 'listitem' },
        h(
          'div',
          { class: 'bai-cmp-card__media' },
          p.image && h('img', { src: p.image, alt: p.title, loading: 'lazy', decoding: 'async' }),
          h('span', { class: 'bai-cmp-card__label' }, p.label),
          p.match != null && h('span', { class: 'bai-cmp-card__match' }, t.matchLabel(p.match)),
        ),
        h(
          'div',
          { class: 'bai-cmp-card__body' },
          h('h3', { class: 'bai-cmp-card__title' }, p.title),
          p.subtitle && h('p', { class: 'bai-cmp-card__sub' }, ic('pin'), h('span', { dir: 'auto' }, p.subtitle)),
          h('p', { class: 'bai-cmp-card__price' }, p.price),
          h(
            'ul',
            { class: 'bai-cmp-card__specs' },
            (p.specs || []).map((s) =>
              h(
                'li',
                { class: `${s.strong ? 'is-strong' : ''}${s.muted ? ' is-muted' : ''}`, title: s.text },
                h('span', { class: 'bai-cmp-card__spec-icon' }, ic(s.icon)),
                h('span', { class: 'bai-cmp-card__spec-text' }, s.text),
              ),
            ),
          ),
        ),
        h(
          'div',
          { class: 'bai-cmp-card__actions' },
          h('a', { class: 'bai-cmp-card__view', ...linkAttrs(p.url) }, t.viewProperty, ic('arrow')),
          saved,
        ),
      );
    }),
  );
}

/* ---------- Recommendation ---------- */
function recommendation(rec) {
  if (!rec) return null;
  return h(
    'section',
    { class: 'bai-cmp-rec', 'aria-label': t.recommendationTitle },
    h(
      'div',
      { class: 'bai-cmp-rec__head' },
      h('h3', { class: 'bai-cmp-rec__title' }, h('span', { class: 'bai-cmp-rec__icon' }, ic('badge')), t.recommendationTitle),
      rec.badge && h('span', { class: 'bai-cmp-rec__badge' }, rec.badge),
    ),
    rec.summary && h('p', { class: 'bai-cmp-rec__summary' }, rich(rec.summary)),
    h(
      'div',
      { class: 'bai-cmp-rec__grid' },
      (rec.highlights || []).map((hl) =>
        h(
          'div',
          { class: `bai-cmp-hl bai-cmp-hl--${hl.tone || 'neutral'}` },
          h('p', { class: 'bai-cmp-hl__title' }, ic(hl.icon), hl.title),
          h(
            'ul',
            { class: 'bai-cmp-hl__list' },
            hl.points.map((pt) => h('li', null, ic(hl.tone === 'primary' ? 'checkPrimary' : 'checkNeutral'), h('span', null, rich(pt)))),
          ),
        ),
      ),
    ),
  );
}

/* ---------- Key differences ---------- */
function differences(d, sectionId) {
  if (!d) return null;
  return h(
    'section',
    { class: 'bai-cmp-section bai-cmp-section--table', id: sectionId, 'aria-label': d.title },
    sectionHead('scale', d.title, d.source && h('span', { class: 'bai-cmp-section__note' }, d.source)),
    h(
      'div',
      { class: 'bai-table-wrap' },
      h(
        'table',
        { class: 'bai-matrix' },
        h(
          'thead',
          null,
          h('tr', null, h('th', { scope: 'col' }, t.feature), d.columns.map((c) => h('th', { scope: 'col' }, c)), h('th', { scope: 'col', class: 'is-diff' }, t.difference)),
        ),
        h(
          'tbody',
          null,
          d.rows.map((r) =>
            h(
              'tr',
              null,
              h('th', { scope: 'row' }, r.feature),
              r.values.map((v, i) => h('td', { 'data-label': d.columns[i] }, value(v))),
              h('td', { class: 'is-diff', 'data-label': t.difference }, value({ text: r.difference?.text || '—', tone: r.difference?.tone })),
            ),
          ),
        ),
      ),
    ),
  );
}

/* ---------- Financial ---------- */
function financial(f, sectionId) {
  if (!f) return null;
  return h(
    'section',
    { class: 'bai-cmp-section bai-cmp-section--padded', id: sectionId, 'aria-label': f.title },
    sectionHead(
      'money',
      f.title,
      f.variance && h('span', { class: 'bai-cmp-pill' }, `${f.variance_label || t.netVariance}: `, h('strong', null, f.variance)),
    ),
    h(
      'div',
      { class: 'bai-cmp__pair', style: { '--n': String(f.cards.length) } },
      f.cards.map((card) =>
        h(
          'div',
          { class: 'bai-fin' },
          h('div', { class: 'bai-fin__head' }, h('span', null, card.title), h('span', null, card.price)),
          h(
            'dl',
            { class: 'bai-fin__rows' },
            card.rows.map((r) => h('div', { class: 'bai-fin__row' }, h('dt', null, r.label), h('dd', null, r.value))),
            card.total &&
              h(
                'div',
                { class: 'bai-fin__row bai-fin__row--total' },
                h('dt', null, card.total.label),
                h('dd', { class: `tone-${card.total.tone || 'primary'}` }, card.total.value),
              ),
          ),
        ),
      ),
    ),
    f.disclaimer && h('p', { class: 'bai-cmp-note' }, f.disclaimer),
  );
}

/* ---------- Location ---------- */
function mapUrls(map) {
  const q = map?.lat != null && map?.lng != null ? `${map.lat},${map.lng}` : map?.query || '';
  return {
    embed: map?.embed_url || `https://maps.google.com/maps?q=${encodeURIComponent(q)}&z=15&output=embed`,
    open: map?.url || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`,
  };
}

function location(loc, sectionId) {
  if (!loc) return null;
  return h(
    'section',
    { class: 'bai-cmp-section bai-cmp-section--padded', id: sectionId, 'aria-label': loc.title },
    sectionHead('map', loc.title, loc.region && h('span', { class: 'bai-cmp-section__link' }, loc.region)),
    h(
      'div',
      { class: 'bai-cmp__pair', style: { '--n': String(loc.items.length) } },
      loc.items.map((item) => {
        const urls = mapUrls(item.map);
        return h(
          'div',
          { class: 'bai-loc' },
          h('div', { class: 'bai-loc__head' }, h('h4', { class: 'bai-loc__title', dir: 'auto' }, item.heading), item.tag && h('span', { class: 'bai-loc__tag' }, item.tag)),
          h(
            'div',
            { class: 'bai-loc__map' },
            config.maps
              ? h('iframe', {
                  src: urls.embed,
                  title: t.mapOf(item.heading),
                  loading: 'lazy',
                  referrerpolicy: 'no-referrer-when-downgrade',
                  allowfullscreen: true,
                })
              : h('a', { class: 'bai-loc__placeholder', ...linkAttrs(urls.open) }, ic('map'), t.openMap),
          ),
          h(
            'dl',
            { class: 'bai-loc__facts' },
            item.facts.map((f) => h('div', { class: 'bai-loc__fact' }, h('dt', null, `${f.label}:`), h('dd', { dir: 'auto' }, f.value))),
          ),
          h('a', { class: 'bai-loc__link', href: urls.open, target: '_blank', rel: 'noopener' }, t.viewOnMap, ic('linkArrow')),
        );
      }),
    ),
  );
}

/* ---------- All details (collapsible groups) ---------- */
function details(d, sectionId, columns) {
  if (!d) return null;
  const toggle = h('input', { type: 'checkbox', class: 'bai-cmp-toggle__box' });
  const sectionEl = h(
    'section',
    { class: 'bai-cmp-section bai-cmp-section--padded', id: sectionId, 'aria-label': d.title },
    sectionHead('list', d.title, h('label', { class: 'bai-cmp-toggle' }, t.diffOnly, toggle)),
    h(
      'div',
      { class: 'bai-groups' },
      d.groups.map((g) =>
        h(
          'details',
          { class: 'bai-group', open: g.open || null },
          h('summary', { class: 'bai-group__summary' }, h('span', { class: 'bai-group__title' }, ic(g.icon), g.title), h('span', { class: 'bai-group__chevron' }, ic('chevron'))),
          h(
            'div',
            { class: 'bai-table-wrap' },
            h(
              'table',
              { class: 'bai-dtable', style: { '--n': String(columns.length) } },
              h(
                'tbody',
                null,
                g.rows.map((r) =>
                  h(
                    'tr',
                    { class: r.diff ? 'is-diff' : '' },
                    h('th', { scope: 'row' }, h('span', null, r.label), r.diff && h('span', { class: 'bai-diff-badge' }, t.diffBadge)),
                    r.values.map((v, i) => h('td', { 'data-label': columns[i] }, value(v))),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    ),
  );
  toggle.addEventListener('change', () => sectionEl.classList.toggle('is-diff-only', toggle.checked));
  return sectionEl;
}

/* ---------- Tabs (jump to section) ---------- */
function tabs(items) {
  const buttons = items.map((item, i) =>
    h('button', { type: 'button', class: `bai-cmp-tab${i === 0 ? ' is-active' : ''}`, 'aria-controls': item.id, 'data-target': item.id }, item.label),
  );
  const bar = h('nav', { class: 'bai-cmp-tabs', 'aria-label': t.reportSections }, buttons);
  const setActive = (button) => {
    buttons.forEach((b) => {
      b.classList.toggle('is-active', b === button);
      if (b === button) b.setAttribute('aria-current', 'true');
      else b.removeAttribute('aria-current');
    });
  };
  let lockUntil = 0; // ignore scroll-spy while a tab click is scrolling

  bar.addEventListener('click', (event) => {
    const button = event.target.closest('.bai-cmp-tab');
    if (!button) return;
    setActive(button);
    lockUntil = Date.now() + 900;
    const target = bar.getRootNode().getElementById?.(button.dataset.target);
    target?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
  });

  // Scroll-spy: highlight the section under the tab bar while the user scrolls
  const attach = () => {
    const log = bar.closest('.bai-log');
    if (!log) return;
    const root = bar.getRootNode();
    let ticking = false;
    const onScroll = () => {
      if (!bar.isConnected) return log.removeEventListener('scroll', onScroll);
      if (ticking || Date.now() < lockUntil) return;
      ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        const line = bar.getBoundingClientRect().bottom + 8;
        let current = buttons[0];
        for (const b of buttons) {
          const section = root.getElementById?.(b.dataset.target);
          if (section && section.getBoundingClientRect().top <= line) current = b;
        }
        if (!current.classList.contains('is-active')) setActive(current);
      });
    };
    log.addEventListener('scroll', onScroll, { passive: true });
  };
  // The bar is created before it is inserted into the chat; attach once it is
  requestAnimationFrame(() => (bar.isConnected ? attach() : setTimeout(attach, 300)));
  return bar;
}

export function Comparison(message) {
  const { block } = message;
  const base = `bai-cmp-${(block.comparison_id || message.id).replace(/[^a-z0-9-]/gi, '')}`;
  const ids = { diff: `${base}-diff`, fin: `${base}-fin`, loc: `${base}-loc`, all: `${base}-all` };
  const columns = block.differences?.columns || block.properties.map((p) => p.title);

  const sections = [
    block.differences && { id: ids.diff, label: t.tabDifferences },
    block.financial && { id: ids.fin, label: t.tabFinancial },
    block.location && { id: ids.loc, label: t.tabLocation },
    block.details && { id: ids.all, label: t.tabDetails },
  ].filter(Boolean);

  return botRow(
    h(
      'div',
      { class: 'bai-cmp', style: { '--n': String(block.properties.length) } },
      block.intro && h('div', { class: 'bai-cmp__intro' }, rich(block.intro)),
      propertyCards(block),
      recommendation(block.recommendation),
      sections.length > 1 && tabs(sections),
      differences(block.differences, ids.diff),
      financial(block.financial, ids.fin),
      location(block.location, ids.loc),
      details(block.details, ids.all, columns),
    ),
    { wide: true },
  );
}
