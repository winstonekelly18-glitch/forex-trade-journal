// Sends the password reset email. With SMTP_* settings it uses nodemailer.
// Without them (local development) it prints the link in the server terminal instead.
const nodemailer = require('nodemailer');

let transport;
function getTransport() {
  if (!process.env.SMTP_HOST) return null;
  if (!transport) {
    transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT) || 587,
      secure: Number(process.env.SMTP_PORT) === 465,
      disableFileAccess: true,
      disableUrlAccess: true,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined
    });
  }
  return transport;
}

exports.sendPasswordReset = async function sendPasswordReset(to, link) {
  const t = getTransport();
  if (!t) {
    if (process.env.NODE_ENV === 'production') {
      console.warn('[mail not configured] Password reset requested, but SMTP is not set up.');
    } else {
      console.log(`[mail not configured] Password reset link for ${to}: ${link}`);
    }
    return;
  }
  await t.sendMail({
    from: process.env.MAIL_FROM || process.env.SMTP_USER,
    to,
    subject: 'Reset your Trade Journal password',
    text:
      `Someone asked to reset the password for this account.\n\n` +
      `Open this link within 1 hour to choose a new password:\n${link}\n\n` +
      `If this was not you, ignore this email. Your password stays the same.`
  });
};
