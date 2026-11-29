const nodemailer = require('nodemailer');

// If SMTP_HOST is empty, emails are printed to the console (handy for demos and development).
function createMailer(config) {
  if (!config.SMTP_HOST) {
    return { send: async (mail) => console.log('[email]', JSON.stringify(mail)) };
  }
  const transport = nodemailer.createTransport({
    host: config.SMTP_HOST, port: Number(config.SMTP_PORT) || 587,
    auth: config.SMTP_USER ? { user: config.SMTP_USER, pass: config.SMTP_PASS } : undefined,
  });
  return { send: (mail) => transport.sendMail({ from: config.MAIL_FROM, ...mail }) };
}
module.exports = { createMailer };
