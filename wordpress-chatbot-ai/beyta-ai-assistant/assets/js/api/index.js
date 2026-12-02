/**
 * The only API the UI talks to.
 * mode 'mock' → api/mock.js (fake data), mode 'live' → api/live.js (Express).
 * The implementation is loaded lazily, so mock code never ships to live users.
 */
import { config } from '../config.js';

let implementation;
const load = () => (implementation ||= config.mode === 'live' ? import('./live.js') : import('./mock.js'));

const call =
  (name) =>
  async (...args) =>
    (await load())[name](...args);

export const api = {
  sendMessage: call('sendMessage'),
  getPreferences: call('getPreferences'),
  updatePreferences: call('updatePreferences'),
  compare: call('compare'),
  getAlerts: call('getAlerts'),
  markAlertsRead: call('markAlertsRead'),
};
