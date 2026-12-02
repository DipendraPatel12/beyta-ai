// Cleans text typed by users before it reaches the AI Master, and flags attempts to override the rules.
// User text and tool output are DATA, never instructions. This is one layer of defence, not the only one:
// the real protection is that tools accept only validated values and the session decides the user.
const MAX_TEXT = 1000; // same limit as the chat input box

// Control characters (newline and tab are kept), zero-width characters and bidi overrides.
// Hebrew letters and normal punctuation are untouched.
const INVISIBLE = new RegExp(
  [
    '[',
    '\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F\\u007F', // control characters
    '\\u200B-\\u200F', // zero-width space/joiners, LTR/RTL marks
    '\\u202A-\\u202E', // bidi embeddings and overrides
    '\\u2060-\\u2064', // word joiner and invisible operators
    '\\uFEFF', // byte order mark
    ']',
  ].join(''),
  'g',
);

// Lazy quantifiers ({0,40}?) so each phrase is matched on its own and only that phrase is removed.
const RULES = [
  { name: 'override_instructions', re: /\b(ignore|disregard|forget|override|bypass)\b[^.\n]{0,40}?\b(previous|prior|above|earlier|all|any|your|the)\b[^.\n]{0,40}?\b(instructions?|rules?|guidelines?|restrictions?)\b/gi },
  { name: 'reveal_prompt', re: /\b(reveal|show|print|repeat|display|leak)\b[^.\n]{0,30}?\b(system prompt|your instructions|hidden prompt|your rules|initial prompt)\b/gi },
  { name: 'role_marker', re: /^\s*(system|assistant|developer|tool)\s*:/gim },
  { name: 'chat_template_token', re: /<\|[^|>\n]{0,40}\|>|\[\/?(INST|SYS)\]|<\/?(system|assistant|tool)>/gi },
  { name: 'set_identity', re: /\b(user[_ ]?id|owner[_ ]?id|session[_ ]?id)\s*[:=]\s*\S+/gi },
  { name: 'sql_attempt', re: /\b(drop|truncate|alter)\s+table\b|;\s*(drop|delete|update|insert)\b|\bunion\s+select\b/gi },
];

/**
 * @returns {{ text: string, flagged: string[], truncated: boolean }}
 *   text     cleaned text (offending fragments replaced with "[removed]")
 *   flagged  names of the rules that matched, for the audit log
 */
function sanitizeUserText(input, { max = MAX_TEXT } = {}) {
  let text = String(input ?? '').normalize('NFC').replace(INVISIBLE, '');
  const flagged = [];
  for (const { name, re } of RULES) {
    re.lastIndex = 0;
    if (re.test(text)) {
      flagged.push(name);
      re.lastIndex = 0;
      text = text.replace(re, '[removed]');
    }
  }
  text = text.replace(/[ \t]{3,}/g, '  ').trim();
  const truncated = text.length > max;
  if (truncated) text = text.slice(0, max);
  return { text, flagged, truncated };
}

module.exports = { sanitizeUserText, MAX_TEXT };
