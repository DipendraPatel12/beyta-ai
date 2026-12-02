import { assetUrl } from '../config.js';

/**
 * Tiny element builder.
 *   h('button', { class: 'x', onClick: fn, 'aria-label': 'Close' }, 'Text', childEl)
 * Strings are always inserted as text (never HTML), so API content is safe.
 */
export function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [key, value] of Object.entries(attrs)) {
      if (value == null || value === false) continue;
      if (key === 'class') el.className = value;
      else if (key === 'style' && typeof value === 'object') {
        for (const [prop, v] of Object.entries(value)) el.style.setProperty(prop, v);
      } else if (key.startsWith('on') && typeof value === 'function') {
        el.addEventListener(key.slice(2).toLowerCase(), value);
      } else if (value === true) el.setAttribute(key, '');
      else el.setAttribute(key, String(value));
    }
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const child of children) {
    if (child == null || child === false) continue;
    if (Array.isArray(child)) append(el, child);
    else el.append(child instanceof Node ? child : String(child));
  }
}

/** <img> icon from /assets/icons/, rendered at its design size. */
export function icon(name, width, height = width, attrs = {}) {
  return h('img', {
    src: assetUrl(`icons/${name}.svg`),
    width,
    height,
    alt: '',
    'aria-hidden': 'true',
    draggable: 'false',
    ...attrs,
  });
}

/** Icon drawn as a CSS mask, so it follows the current text color. */
export function maskIcon(name, size) {
  return h('span', {
    class: 'bai-mask',
    'aria-hidden': 'true',
    style: { '--src': `url("${assetUrl(`icons/${name}.svg`)}")`, width: `${size}px`, height: `${size}px` },
  });
}

/** Turns "**bold** rest" into [<strong>bold</strong>, " rest"] — text only, no HTML. */
export function rich(text) {
  if (!text) return null;
  return String(text)
    .split(/\*\*(.+?)\*\*/g)
    .map((part, i) => (i % 2 ? h('strong', null, part) : part))
    .filter((part) => part !== '');
}

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const prefersReducedMotion = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export const isPhone = () => window.matchMedia('(max-width: 480px)').matches;
