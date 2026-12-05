const nodemailer = require('nodemailer');
const User = require('../models/User');

let cachedTransporter = null;
const lastAlertSentAt = new Map();

function getTransporter() {
  if (cachedTransporter) return cachedTransporter;

  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!user || !pass) return null;

  const port = Number(process.env.SMTP_PORT || 587);
  cachedTransporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port,
    secure: port === 465,
    auth: { user, pass },
  });

  return cachedTransporter;
}

/**
 * Verifies SMTP connectivity with configured environment credentials.
 */
async function verifyEmailTransport() {
  const transporter = getTransporter();
  if (!transporter) {
    throw new Error('SMTP_USER or SMTP_PASS is not configured in backend/.env');
  }
  await transporter.verify();
  return true;
}

/**
 * Sends a cyclone alert email in private BCC batches to all opted-in registered users.
 */
async function sendCycloneAlertToAllUsers({
  alertKey = 'cyclone_prediction',
  prediction,
  probability = null,
  confidence = null,
  category = null,
  windSpeed = null,
  inputParameters = null,
}) {
  const transporter = getTransporter();
  if (!transporter) {
    console.warn('[EmailService] SMTP credentials missing in .env; skipping email alert.');
    return { sent: false, reason: 'missing_credentials' };
  }

  const cooldownMs = Number(process.env.ALERT_COOLDOWN_MS || 60000);
  const now = Date.now();
  const prevSent = lastAlertSentAt.get(alertKey) || 0;
  if (now - prevSent < cooldownMs) {
    console.log(`[EmailService] Cooldown active for ${alertKey}; skipping duplicate email.`);
    return { sent: false, reason: 'cooldown' };
  }

  const users = await User.find({ emailAlerts: { $ne: false } }, 'email name').lean();
  const recipients = [...new Set(users.map((u) => u.email).filter(Boolean))];
  if (recipients.length === 0) {
    console.log('[EmailService] No subscribed users found for cyclone alert.');
    return { sent: false, reason: 'no_recipients' };
  }

  lastAlertSentAt.set(alertKey, now);

  const riskSummary = category
    ? `${category}${windSpeed ? ` • ${windSpeed} km/h` : ''}`
    : `${prediction}${probability !== null ? ` (${probability}% Risk)` : ''}`;

  const subject = `Cyclone Alert: ${riskSummary} — OceanFusion AI`;
  const issuedAt = new Date().toUTCString();

  const detailRows = [];
  if (probability !== null) {
    detailRows.push(`<tr><td style="padding:6px 0;color:#64748b;">Cyclone Probability</td><td style="padding:6px 0;font-weight:700;color:#dc2626;text-align:right;">${probability}%</td></tr>`);
  }
  if (category) {
    detailRows.push(`<tr><td style="padding:6px 0;color:#64748b;">Storm Category</td><td style="padding:6px 0;font-weight:700;color:#dc2626;text-align:right;">${category}</td></tr>`);
  }
  if (confidence !== null) {
    detailRows.push(`<tr><td style="padding:6px 0;color:#64748b;">AI Confidence</td><td style="padding:6px 0;font-weight:600;color:#0f172a;text-align:right;">${confidence}%</td></tr>`);
  }
  if (windSpeed !== null || inputParameters?.wind_speed !== undefined) {
    const w = windSpeed ?? inputParameters.wind_speed;
    detailRows.push(`<tr><td style="padding:6px 0;color:#64748b;">Sustained Wind</td><td style="padding:6px 0;font-weight:600;color:#0f172a;text-align:right;">${w} km/h</td></tr>`);
  }
  if (inputParameters?.atmospheric_pressure !== undefined) {
    detailRows.push(`<tr><td style="padding:6px 0;color:#64748b;">Central Pressure</td><td style="padding:6px 0;font-weight:600;color:#0f172a;text-align:right;">${inputParameters.atmospheric_pressure} hPa</td></tr>`);
  }
  if (inputParameters?.sea_surface_temperature !== undefined) {
    detailRows.push(`<tr><td style="padding:6px 0;color:#64748b;">Sea Surface Temp</td><td style="padding:6px 0;font-weight:600;color:#0f172a;text-align:right;">${inputParameters.sea_surface_temperature} °C</td></tr>`);
  }
  if (inputParameters?.latitude !== undefined && inputParameters?.longitude !== undefined) {
    detailRows.push(`<tr><td style="padding:6px 0;color:#64748b;">Coordinates</td><td style="padding:6px 0;font-weight:600;color:#0f172a;text-align:right;">${inputParameters.latitude}°, ${inputParameters.longitude}°</td></tr>`);
  }

  const html = `
    <div style="font-family:'Segoe UI',Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#f8fafc;border-radius:16px;border:1px solid #e2e8f0;">
      <div style="background:linear-gradient(135deg,#023e8a,#0077b6);color:#ffffff;padding:18px 20px;border-radius:12px;">
        <div style="font-size:11px;letter-spacing:1.4px;text-transform:uppercase;opacity:0.85;">OceanFusion AI Early Warning</div>
        <h2 style="margin:6px 0 0;font-size:20px;">Cyclone Prediction Alert</h2>
      </div>
      <div style="background:#ffffff;padding:18px 20px;border-radius:12px;margin-top:14px;border:1px solid #e2e8f0;">
        <p style="margin:0 0 12px;color:#0f172a;font-size:14px;">
          Our AI ocean monitoring system detected elevated cyclone risk: <strong>${riskSummary}</strong>.
        </p>
        <table style="width:100%;border-collapse:collapse;font-size:13px;border-top:1px solid #f1f5f9;">
          ${detailRows.join('')}
        </table>
      </div>
      <p style="margin:14px 0 0;font-size:11px;color:#64748b;text-align:center;">
        Issued at ${issuedAt} • Open the OceanFusion AI Live GIS Map to inspect storm tracks and radar.
      </p>
    </div>
  `;

  const from = process.env.ALERT_FROM_EMAIL || process.env.SMTP_USER;
  const chunkSize = 50;
  let totalSent = 0;

  for (let i = 0; i < recipients.length; i += chunkSize) {
    const bccBatch = recipients.slice(i, i + chunkSize);
    await transporter.sendMail({
      from,
      to: process.env.SMTP_USER,
      bcc: bccBatch,
      subject,
      html,
    });
    totalSent += bccBatch.length;
  }

  console.log(`[EmailService] Sent cyclone alert email to ${totalSent} user(s).`);
  return { sent: true, recipientCount: totalSent };
}

module.exports = {
  verifyEmailTransport,
  sendCycloneAlertToAllUsers,
};

