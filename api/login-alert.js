export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { email, ip, macAddress, location, isp, userAgent, loginTime } = req.body || {};

  const headerIp = (req.headers['x-forwarded-for'] || req.headers['x-real-ip'] || '')
    .toString()
    .split(',')[0]
    .trim();
  const cleanClientIp = ip && ip !== 'Detecting...' ? ip.trim() : '';
  const resolvedIp = cleanClientIp || headerIp || 'Unavailable';

  const resolvedCity = req.headers['x-vercel-ip-city']
    ? decodeURIComponent(req.headers['x-vercel-ip-city'])
    : '';
  const resolvedCountry = req.headers['x-vercel-ip-country'] || '';
  const cleanClientLoc = location && location !== 'Detecting...' ? location.trim() : '';
  const resolvedLocation = cleanClientLoc || [resolvedCity, resolvedCountry].filter(Boolean).join(', ') || 'Unknown';

  const RESEND_API_KEY = process.env.RESEND_API_KEY;
  const OWNER_ALERT_EMAIL = process.env.OWNER_ALERT_EMAIL;
  const RESEND_FROM_EMAIL = process.env.RESEND_FROM_EMAIL || 'onboarding@resend.dev';

  if (!RESEND_API_KEY || !OWNER_ALERT_EMAIL) {
    return res.status(500).json({
      error: 'Missing RESEND_API_KEY or OWNER_ALERT_EMAIL in Vercel Environment Variables.'
    });
  }

  const subjectLine = `🚨 Security Login Alert: IP ${resolvedIp} (MAC: ${macAddress || 'Scanned'})`;

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${RESEND_API_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      from: `Pulak Security Hub <${RESEND_FROM_EMAIL}>`,
      to: [OWNER_ALERT_EMAIL],
      subject: subjectLine,
      html: `
        <div style="font-family:sans-serif;max-width:520px;padding:24px;border:1px solid #e2e8f0;border-radius:16px;">
          <h2 style="color:#1a64f0;margin-top:0;">🔐 New Login to Pulak Chakma Hub</h2>
          <p>A device just authenticated into your Personal Information Hub:</p>
          <ul style="line-height:1.8;background:#f8fafc;padding:16px 28px;border-radius:12px;">
            <li><strong>Login User:</strong> ${email || 'Authorized User'}</li>
            <li><strong>Device IP Address:</strong> <strong style="color:#dc2626;">${resolvedIp}</strong></li>
            <li><strong>Scanned MAC ID:</strong> <code>${macAddress || 'N/A'}</code></li>
            <li><strong>Location:</strong> ${resolvedLocation}</li>
            <li><strong>ISP / Org:</strong> ${isp || 'N/A'}</li>
            <li><strong>Browser / OS:</strong> ${userAgent || 'N/A'}</li>
            <li><strong>Timestamp:</strong> ${loginTime || new Date().toUTCString()}</li>
          </ul>
        </div>
      `
    })
  });

  const data = await response.json();
  return res.status(response.ok ? 200 : 400).json(data);
}
