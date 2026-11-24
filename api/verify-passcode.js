export default function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { passcode } = req.body || {};

  if (!passcode || typeof passcode !== 'string') {
    return res.status(400).json({ valid: false, message: 'Passcode is required.' });
  }

  const CONSTANT_DOWNLOAD_CODE = (process.env.DOWNLOAD_PASSCODE || '').trim();

  if (!CONSTANT_DOWNLOAD_CODE) {
    return res.status(500).json({
      valid: false,
      message: 'DOWNLOAD_PASSCODE is not configured in Vercel Environment Variables.'
    });
  }

  const isValid = passcode.trim() === CONSTANT_DOWNLOAD_CODE;

  if (!isValid) {
    return res.status(401).json({
      valid: false,
      message: 'Invalid security passcode. Access denied.'
    });
  }

  return res.status(200).json({ valid: true });
}
