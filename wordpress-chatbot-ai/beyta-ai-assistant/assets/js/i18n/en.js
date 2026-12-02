/**
 * All fixed UI text in one place.
 * Conversation content (questions, options) comes from the API.
 * Override any key via window.BeytaAI.strings.
 */
export default {
  // Launcher
  launcherLabel: 'Open Beyta AI Assistant',
  pillLead: 'Find your dream home with',
  pillBrand: 'Beyta AI',
  pillExtra: ' • Ask me anything',
  pillDismiss: 'Dismiss message',

  // Header
  title: 'Beyta AI',
  online: 'Online',
  subtitle: 'Your Personal Property Advisor',
  close: 'Close assistant',

  // Conversation
  logLabel: 'Conversation with Beyta AI',
  avatar: 'AI',
  typing: 'Beyta AI is typing',
  selectedCount: (n) => `${n} selected`,

  // Budget
  customBudget: 'Custom Budget',
  min: 'Min',
  max: 'Max',
  set: 'Set',
  budgetInvalid: 'Enter amounts like 2M or 2,000,000 (Min lower than Max).',

  // Amenities
  skip: 'Skip',
  continue: 'Continue',
  noAmenities: 'No specific amenities',

  // Property results
  resultsLabel: 'Recommended properties',
  bestMatch: 'Best Match',
  matchLabel: (pct) => `${pct}% Match`,
  viewProperty: 'View Property',
  compare: 'Compare',
  selected: 'Selected',
  showMore: 'show more →',
  loading: 'Loading…',
  perMonth: 'mo',
  studio: 'Studio',
  bed: 'Bed',
  beds: 'Beds',
  bath: 'Bath',
  baths: 'Baths',

  // Compare tray
  compareHintOne: 'Select one more property to compare.',
  compareHintNone: 'Select properties to compare.',
  compareLimit: (n) => `You can compare up to ${n} properties at a time.`,
  compareReady: 'Are You Ready to get Comparison for your selected properties.',
  compareContinue: 'Continue to Comparison',
  compareSkip: 'Skip',
  compareReply: (titles) => `Yes, Compare ${titles.join(' vs ')}`,

  // Comparison report
  recommendationTitle: 'Beyta Recommendation',
  reportSections: 'Comparison sections',
  tabDifferences: 'Key Differences',
  tabFinancial: 'Financial Comparison',
  tabLocation: 'Location & Neighborhood',
  tabDetails: 'All Property Details',
  feature: 'Feature',
  difference: 'Difference',
  netVariance: 'Net Variance',
  diffOnly: 'Show differences only',
  diffBadge: 'Diff',
  viewOnMap: 'View on Map',
  openMap: 'Open map',
  mapOf: (place) => `Map of ${place}`,
  save: 'Save',
  saveProperty: (title) => `Save ${title}`,

  // Views
  expand: 'Open full view',
  collapse: 'Back to compact view',

  // Composer
  placeholder: 'Type your answer...',
  inputLabel: 'Message Beyta AI',
  send: 'Send message',
  privacy: 'Private & Encrypted',
  poweredBy: 'Powered by',
  brand: 'Beyta AI',

  // Login gate (shown to guests when they type or click)
  loginTitle: 'Log in to continue',
  loginText: 'Create a free account or log in so Beyta AI can remember your preferences and find the right homes for you.',
  loginButton: 'Log in',
  registerButton: 'Create account',
  loginLater: 'Not now',

  // Errors
  errorGeneric: 'Something went wrong. Please try again.',
  errorNetwork: "I can't reach the server right now. Check your connection and try again.",
  retry: 'Try again',
};
