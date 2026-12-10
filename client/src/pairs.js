// A "cross" pair has no USD in it (EUR/GBP, EUR/JPY...). Its pip value needs the USD value
// of the quote currency. Returns that quote code (e.g. "GBP"), or null for USD pairs.
export function crossQuote(pair) {
  const letters = String(pair || '').toUpperCase().replace(/[^A-Z]/g, '');
  if (letters.length !== 6) return null;
  const [base, quote] = [letters.slice(0, 3), letters.slice(3)];
  return base !== 'USD' && quote !== 'USD' ? quote : null;
}
