export default function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  res.setHeader('Cache-Control', 'no-store, max-age=0');

  return res.status(200).json({
    DATABASE_URL: process.env.DATABASE_URL || '',
    DATABASE_ANON_KEY: process.env.DATABASE_ANON_KEY || '',
    STORAGE_BUCKET: process.env.STORAGE_BUCKET || 'documents',
    TABLE_NAME: process.env.TABLE_NAME || 'documents',
    MONGODB_DATABASE: process.env.MONGODB_DATABASE || 'pulak_hub_nosql',
    MONGODB_COLLECTION: process.env.MONGODB_COLLECTION || 'documents'
  });
}
