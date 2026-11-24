import { MongoClient } from 'mongodb';

let cachedClient = null;

async function getMongoClient() {
  if (cachedClient) return cachedClient;
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI is not configured in Vercel Environment Variables.');
  }
  const client = new MongoClient(uri);
  await client.connect();
  cachedClient = client;
  return client;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const action = req.query.action || 'find';
    const {
      database = process.env.MONGODB_DATABASE || 'pulak_hub_nosql',
      collection = process.env.MONGODB_COLLECTION || 'documents',
      document,
      filter,
      update
    } = req.body || {};

    const client = await getMongoClient();
    const col = client.db(database).collection(collection);

    if (action === 'insertOne') {
      const result = await col.updateOne(
        { id: document.id },
        { $set: document },
        { upsert: true }
      );
      return res.status(200).json(result);
    }

    if (action === 'updateOne') {
      const result = await col.updateOne(filter, update, { upsert: true });
      return res.status(200).json(result);
    }

    if (action === 'deleteOne') {
      const result = await col.deleteOne(filter);
      return res.status(200).json(result);
    }

    const documents = await col.find(filter || {}).sort({ _id: -1 }).toArray();
    return res.status(200).json({ documents });
  } catch (err) {
    console.error('MongoDB API Error:', err);
    return res.status(500).json({ error: err.message });
  }
}
