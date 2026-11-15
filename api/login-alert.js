/**
 * Vercel Serverless Function: /api/login-alert.js
 * Automatically sends a login security alert email via Resend
 * whenever someone signs into Pulak Chakma Personal Information Hub.
 */

export default async function handler(req, res) {
  // Set CORS headers so your frontend can call this endpoint without restrictions
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed. Use POST.' });
  }

  try {
    const {
      email,
      ip,
      macAddress,
      location,
      isp,
      userAgent,
      loginTime
    } = req.body || {};

    // 1. Extract IP from client body OR fallback to Vercel's Edge network headers.
    // If neither is found, leave it blank ("") and still send the alert email.
    const headerIp = (req.headers['x-forwarded-for'] || req.headers['x-real-ip'] || '')
      .toString()
      .split(',')[0]
      .trim();

    const cleanClientIp = (ip && ip !== 'Detecting...' && ip !== 'Blank (Alert Only)')
      ? String(ip).trim()
      : '';

    const resolvedIp = cleanClientIp || headerIp || '';

    // 2. Extract Geo Location from client or Vercel headers (if available)
    const vercelCity = req.headers['x-vercel-ip-city']
      ? decodeURIComponent(req.headers['x-vercel-ip-city'])
      : '';
    const vercelCountry = req.headers['x-vercel-ip-country'] || '';
    const cleanClientLoc = (location && location !== 'Detecting...' && location !== '-')
      ? String(location).trim()
      : '';
    const resolvedLocation = cleanClientLoc || [vercelCity, vercelCountry].filter(Boolean).join(', ') || '';

    // 3. Hardcoded Resend Credentials (as requested)
    const RESEND_API_KEY = "re_TMoiLvfA_3FcyEFHfL3DUnRarf2ZTsSrz";
    const RESEND_FROM_EMAIL = "noreply@pulakchakma.dev.cv";
    const OWNER_ALERT_EMAIL = "pulakchakma336@gmail.com";

    // Build subject line (works with or without IP)
    const subjectLine = resolvedIp
      ? `🚨 Security Login Alert: IP ${resolvedIp} (MAC: ${macAddress || 'Scanned'})`
      : `🚨 Security Login Alert: New Login Detected (MAC: ${macAddress || 'Scanned'})`;

    const emailHtml = `
      <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 540px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 16px; background-color: #ffffff; color: #1e293b;">
        <div style="border-bottom: 2px solid #1a64f0; padding-bottom: 12px; margin-bottom: 16px;">
          <h2 style="color: #1a64f0; margin: 0; font-size: 20px;">🔐 New Login to Pulak Chakma Hub</h2>
          <p style="margin: 4px 0 0 0; font-size: 12px; color: #64748b;">Personal Information Hub · Security Telemetry Alert</p>
        </div>

        <p style="font-size: 14px; line-height: 1.5;">
          A device just signed into your <strong>Personal Information Hub</strong> vault:
        </p>

        <table style="width: 100%; border-collapse: collapse; background: #f8fafc; border-radius: 12px; overflow: hidden; font-size: 13px; margin: 16px 0;">
          <tbody>
            <tr style="border-bottom: 1px solid #e2e8f0;">
              <td style="padding: 10px 14px; font-weight: 600; color: #475569; width: 38%;">Login User:</td>
              <td style="padding: 10px 14px; color: #0f172a; font-weight: 700;">${email || 'Pulak Chakma'}</td>
            </tr>
            <tr style="border-bottom: 1px solid #e2e8f0;">
              <td style="padding: 10px 14px; font-weight: 600; color: #475569;">Device IP Address:</td>
              <td style="padding: 10px 14px; color: #dc2626; font-weight: 700; font-family: monospace;">${resolvedIp || ''}</td>
            </tr>
            <tr style="border-bottom: 1px solid #e2e8f0;">
              <td style="padding: 10px 14px; font-weight: 600; color: #475569;">Scanned MAC ID:</td>
              <td style="padding: 10px 14px; color: #059669; font-weight: 700; font-family: monospace;">${macAddress || ''}</td>
            </tr>
            <tr style="border-bottom: 1px solid #e2e8f0;">
              <td style="padding: 10px 14px; font-weight: 600; color: #475569;">Location:</td>
              <td style="padding: 10px 14px; color: #0f172a;">${resolvedLocation || ''}</td>
            </tr>
            <tr style="border-bottom: 1px solid #e2e8f0;">
              <td style="padding: 10px 14px; font-weight: 600; color: #475569;">ISP / Network:</td>
              <td style="padding: 10px 14px; color: #0f172a;">${(isp && isp !== 'Detecting...' && isp !== '-') ? isp : ''}</td>
            </tr>
            <tr style="border-bottom: 1px solid #e2e8f0;">
              <td style="padding: 10px 14px; font-weight: 600; color: #475569;">Browser / OS:</td>
              <td style="padding: 10px 14px; color: #334155; font-size: 11px;">${userAgent || ''}</td>
            </tr>
            <tr>
              <td style="padding: 10px 14px; font-weight: 600; color: #475569;">Login Time:</td>
              <td style="padding: 10px 14px; color: #0f172a;">${loginTime || new Date().toUTCString()}</td>
            </tr>
          </tbody>
        </table>

        <p style="font-size: 11px; color: #94a3b8; text-align: center; margin-top: 20px;">
          Automated Security Alert · Pulak Chakma Personal Information Hub
        </p>
      </div>
    `;

    // 4. Try sending from custom domain first; if unverified, automatically fall back to onboarding@resend.dev
    let response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${RESEND_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: `Pulak Security Hub <${RESEND_FROM_EMAIL}>`,
        to: [OWNER_ALERT_EMAIL],
        subject: subjectLine,
        html: emailHtml
      })
    });

    if (!response.ok) {
      response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${RESEND_API_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          from: `Pulak Security Hub <onboarding@resend.dev>`,
          to: [OWNER_ALERT_EMAIL],
          subject: subjectLine,
          html: emailHtml
        })
      });
    }

    const data = await response.json();
    return res.status(response.ok ? 200 : 400).json(data);
  } catch (error) {
    return res.status(500).json({ error: error.message || 'Internal Server Error' });
  }
}
