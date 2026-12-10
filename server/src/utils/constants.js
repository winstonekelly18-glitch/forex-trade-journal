module.exports = {
  DIRECTIONS: ['LONG', 'SHORT'],
  SESSIONS: ['Asian', 'London', 'New York'],
  STATUSES: ['OPEN', 'CLOSED'],
  CURRENCIES: ['USD'], // v1 supports USD accounts only (see SRS Appendix B)
  // Currency codes accepted by the CSV importer (major pairs only)
  FX_CODES: ['USD', 'EUR', 'GBP', 'JPY', 'CHF', 'AUD', 'NZD', 'CAD'],
  MAX_IMAGE_BYTES: 5 * 1024 * 1024,
  COOKIE_NAME: 'fj_token',
  MAX_IMPORT_ROWS: 1000
};
