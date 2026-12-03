/**
 * Live API — real calls to the Express server.
 * Same function names and shapes as mock.js (see docs/api-contract.md).
 */
import { request } from './client.js';

export const sendMessage = (payload) => request('/chat', { method: 'POST', body: payload });

export const getPreferences = () => request('/preferences');

export const updatePreferences = (patch) => request('/preferences', { method: 'PATCH', body: patch });

export const compare = (propertyIds) =>
  request('/compare', { method: 'POST', body: { property_ids: propertyIds } });

export const getAlerts = () => request('/alerts');

export const markAlertsRead = (ids) => request('/alerts/read', { method: 'POST', body: { ids } });
