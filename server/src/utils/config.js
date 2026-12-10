// The browser address of the website, without a trailing slash.
// Used for CORS, the CSRF origin check and the links inside emails.
exports.clientUrl = () => (process.env.CLIENT_URL || 'http://localhost:5173').replace(/\/+$/, '');
