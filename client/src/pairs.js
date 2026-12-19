// A "cross" pair has no USD in it (EUR/GBP, EUR/JPY...). Its pip value needs the USD value
// of the quote currency. Returns that quote code (e.g. "GBP"), or null for USD pairs.
export function crossQuote(pair) {
  const letters = String(pair || '').toUpperCase().replace(/[^A-Z]/g, '');
  if (letters.length !== 6) return null;
  const [base, quote] = [letters.slice(0, 3), letters.slice(3)];
  return base !== 'USD' && quote !== 'USD' ? quote : null;
}

// Pair filters on the API expect a full 6-letter pair (e.g. EUR/USD or EURUSD).
// While the user is still typing ("EUR"), omit `pair` from the query so we don't trigger a 400 error mid-word.
export function readyFilterParams(filters, extra = {}) {
  const clean = { ...filters, ...extra };
  const letters = String(clean.pair || '').replace(/[^A-Za-z]/g, '');
  if (letters.length > 0 && letters.length !== 6) {
    delete clean.pair;
  }
  return clean;
}

// Approximate USD value per pip for 1.00 standard lot used by the Quick Pip Estimator widget.
const APPROX_PIP_USD = {
  'USD/JPY': 6.49,
  'USD/CAD': 7.2,
  'USD/CHF': 11.3,
  'XAU/USD': 1
};

export function estimatePipValuePerLot(pair) {
  return APPROX_PIP_USD[String(pair || '').toUpperCase()] ?? 10;
}
