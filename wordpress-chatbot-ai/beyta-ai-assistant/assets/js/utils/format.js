/** Currency and number helpers (₪, M/K shorthand). */

const CURRENCY = '₪';

function trimNumber(n) {
  return String(Math.round(n * 100) / 100);
}

/** 2000000 → "₪2M", 7500 → "₪7.5K" */
export function formatCompact(amount) {
  if (amount >= 1e6) return `${CURRENCY}${trimNumber(amount / 1e6)}M`;
  if (amount >= 1e3) return `${CURRENCY}${trimNumber(amount / 1e3)}K`;
  return `${CURRENCY}${amount}`;
}

/** 2350000 → "₪2,350,000" */
export function formatPrice(amount) {
  return `${CURRENCY}${Number(amount).toLocaleString('en-US')}`;
}

/** (2e6, 2.5e6) → "₪2M – ₪2.5M"; (0, 2e6) → "Up to ₪2M" */
export function formatRange(min, max, separator = ' – ') {
  if (min && max) return `${formatCompact(min)}${separator}${formatCompact(max)}`;
  if (max) return `Up to ${formatCompact(max)}`;
  if (min) return `${formatCompact(min)}+`;
  return '';
}

/** "2.5M" | "2,500,000" | "800k" | "₪2m" → number, or null */
export function parseAmount(input) {
  const match = String(input)
    .replace(/[,\s₪]/g, '')
    .match(/^(\d+(?:\.\d+)?)([mk])?$/i);
  if (!match) return null;
  let value = parseFloat(match[1]);
  const unit = (match[2] || '').toLowerCase();
  if (unit === 'm') value *= 1e6;
  if (unit === 'k') value *= 1e3;
  return Math.round(value);
}

/** Free text like "between 2M and 2.5M" or "under 3m" → { min, max } or null */
export function parseBudget(text) {
  const numbers = [...String(text).replace(/,/g, '').matchAll(/(\d+(?:\.\d+)?)\s*([mk])?\b/gi)]
    .map((m) => parseAmount(m[1] + (m[2] || '')))
    .filter((n) => n > 0);
  if (!numbers.length) return null;
  if (numbers.length === 1) return { min: 0, max: numbers[0] };
  const [a, b] = numbers;
  return { min: Math.min(a, b), max: Math.max(a, b) };
}
