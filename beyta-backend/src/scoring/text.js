// Wording for the "met" and "missed" lists. Every sentence is built from a real value in the listing
// or the preferences, never written freely. This is what keeps the AI from praising a feature
// the listing does not have: it may only repeat these sentences.
const { currencySymbol } = require('./config');

const AMENITY_LABELS = {
  elevator: 'an elevator',
  shabbat_elevator: 'a Shabbat elevator',
  mamad: 'a safe room (mamad)',
  air_conditioning: 'air conditioning',
  window_bars: 'window bars',
  window_screens: 'window screens',
  door_screens: 'door screens',
  accessibility: 'accessible access',
  security: 'a security system',
  balcony: 'a balcony',
  parking: 'parking',
  storage: 'a storage room',
  pool: 'a pool',
};

const label = (key) => AMENITY_LABELS[key] || key.replace(/_/g, ' ');
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const money = (n) => `${currencySymbol}${Math.round(n).toLocaleString('en-US')}`;
const percent = (n) => `${Math.round(n * 100)}%`;
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const sqm = (n) => `${Number(n).toLocaleString('en-US', { maximumFractionDigits: 1 })} m²`;

module.exports = { AMENITY_LABELS, label, capital, money, percent, plural, sqm };
