/**
 * Block renderer — maps each API block `type` to a component.
 *
 * Adding a feature = add a block type in the API contract, write a
 * component, register it here. Nothing else changes.
 */
import { Welcome } from './components/welcome.js';
import { Options } from './components/option-chips.js';
import { BudgetPicker } from './components/budget-picker.js';
import { PrefSummary } from './components/pref-summary.js';
import { Text, User, Analyzing, Suggestions, ErrorBlock } from './components/status.js';
import { PropertyResults } from './components/property-results.js';
import { Comparison } from './components/comparison.js';

const registry = {
  welcome: Welcome,
  text: Text,
  options: Options,
  budget: BudgetPicker,
  pref_summary: PrefSummary,
  analyzing: Analyzing,
  suggestions: Suggestions,
  error: ErrorBlock,
  user: User,
  property_results: PropertyResults,
  comparison: Comparison,
  // M6: alerts, preferences
};

/** Returns a DOM node for the message (a comment node if nothing to show). */
export function renderMessage(message, ctx) {
  const component = registry[message.block?.type];
  if (!component) {
    console.warn('[Beyta AI] Unknown block type:', message.block?.type);
    return document.createComment(`unknown block ${message.block?.type}`);
  }
  const node = component(message, ctx) || document.createComment(message.block.type);
  if (node.nodeType === Node.ELEMENT_NODE) node.dataset.messageId = message.id;
  return node;
}
