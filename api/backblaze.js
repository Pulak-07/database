import crypto from 'crypto';

/**
 * Vercel Serverless Function: /api/backblaze
 * Zero-dependency Native Backblaze B2 Cloud Storage Bridge (Uploads, Metadata Index, Ping, Delete)
 * Uses native fetch & Node crypto (SHA-1) so no external npm packages are required.
 */

let cachedAuth = null;

async function authorizeBackblaze() {
  const keyId = process.env.B2_KEY_ID;
  const appKey = process.env.B2_APPLICATION_KEY;

  if (!keyId || !appKey) {
    throw new Error('Missing B2_KEY_ID or B2_APPLICATION_KEY in Vercel Environment Variables.');
  }

  // Reuse token for up to 12 hours for ultra-fast latency
  if (cachedAuth && Date.now() < cachedAuth.expiresAt) {
    return cachedAuth;
  }

  const basicAuth = Buffer.from(`${keyId}:${appKey}`).toString('base64');
  const res = await fetch('https://api.backblazeb2.com/b2api/v2/b2_authorize_account', {
    method: 'GET',
    headers: { Authorization: `Basic ${basicAuth}` }
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Backblaze Auth Failed (${res.status}): ${errText}`);
  }

  const data = await res.json();
  cachedAuth = {
    apiUrl: data.apiUrl,
    authorizationToken: data.authorizationToken,
    downloadUrl: data.downloadUrl,
    accountId: data.accountId,
    allowedBucketId: data.allowed?.bucketId || process.env.B2_BUCKET_ID || '',
    allowedBucketName: data.allowed?.bucketName || process.env.B2_BUCKET_NAME || 'pulak-chakma-vault',
    expiresAt: Date.now() + 12 * 60 * 60 * 1000
  };

  return cachedAuth;
}

async function resolveBucketId(auth, requestedBucketName) {
  if (process.env.B2_BUCKET_ID) return process.env.B2_BUCKET_ID;
  if (auth.allowedBucketId) return auth.allowedBucketId;

  const targetName = requestedBucketName || process.env.B2_BUCKET_NAME || 'pulak-chakma-vault';
  const res = await fetch(`${auth.apiUrl}/b2api/v2/b2_list_buckets`, {
    method: 'POST',
    headers: {
      Authorization: auth.authorizationToken,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      accountId: auth.accountId,
      bucketName: targetName
    })
  });

  const data = await res.json();
  const bucket = (data.buckets || []).find(b => b.bucketName === targetName) || (data.buckets || [])[0];
  if (!bucket) throw new Error(`Backblaze B2 bucket "${targetName}" not found.`);
  return bucket.bucketId;
}

async function uploadBufferToB2(auth, bucketId, bucketName, filePath, buffer, contentType = 'application/octet-stream') {
  const uploadUrlRes = await fetch(`${auth.apiUrl}/b2api/v2/b2_get_upload_url`, {
    method: 'POST',
    headers: {
      Authorization: auth.authorizationToken,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ bucketId })
  });

  if (!uploadUrlRes.ok) {
    throw new Error(`Failed to get B2 upload URL: ${await uploadUrlRes.text()}`);
  }

  const { uploadUrl, authorizationToken } = await uploadUrlRes.json();
  const sha1Hash = crypto.createHash('sha1').update(buffer).digest('hex');
  const encodedFileName = encodeURI(filePath);

  const upRes = await fetch(uploadUrl, {
    method: 'POST',
    headers: {
      Authorization: authorizationToken,
      'X-Bz-File-Name': encodedFileName,
      'Content-Type': contentType,
      'Content-Length': String(buffer.length),
      'X-Bz-Content-Sha1': sha1Hash
    },
    body: buffer
  });

  if (!upRes.ok) {
    throw new Error(`Backblaze B2 file upload failed: ${await upRes.text()}`);
  }

  const upData = await upRes.json();
  const publicUrl = `${auth.downloadUrl}/file/${bucketName}/${encodedFileName}`;
  return { fileId: upData.fileId, fileName: upData.fileName, url: publicUrl };
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method Not Allowed' });

  const action = req.query.action || req.body?.action || 'ping';

  try {
    const auth = await authorizeBackblaze();
    const bucketName = req.body?.bucket || process.env.B2_BUCKET_NAME || auth.allowedBucketName || 'pulak-chakma-vault';
    const bucketId = await resolveBucketId(auth, bucketName);

    // 1. PING HEALTH CHECK
    if (action === 'ping') {
      return res.status(200).json({
        ok: true,
        bucket: bucketName,
        bucketId,
        downloadUrl: auth.downloadUrl
      });
    }

    // 2. DIRECT BINARY FILE UPLOAD TO BACKBLAZE B2
    if (action === 'upload') {
      const { fileName, contentType, base64Data } = req.body || {};
      if (!fileName || !base64Data) {
        return res.status(400).json({ error: 'fileName and base64Data are required.' });
      }
      const buffer = Buffer.from(base64Data, 'base64');
      const uploaded = await uploadBufferToB2(auth, bucketId, bucketName, fileName, buffer, contentType);
      return res.status(200).json({ ok: true, ...uploaded });
    }

    // 3. UPSERT METADATA JSON RECORD INSIDE B2 (.pims_index/{id}.json)
    if (action === 'upsertMeta') {
      const { document } = req.body || {};
      if (!document || !document.id) {
        return res.status(400).json({ error: 'document with id is required.' });
      }
      const metaPath = `.pims_index/${document.id}.json`;
      const jsonBuffer = Buffer.from(JSON.stringify(document), 'utf8');
      await uploadBufferToB2(auth, bucketId, bucketName, metaPath, jsonBuffer, 'application/json');
      return res.status(200).json({ ok: true, id: document.id });
    }

    // 4. LIST ALL INDEXED METADATA RECORDS FROM B2
    if (action === 'list') {
      const listRes = await fetch(`${auth.apiUrl}/b2api/v2/b2_list_file_names`, {
        method: 'POST',
        headers: {
          Authorization: auth.authorizationToken,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          bucketId,
          prefix: '.pims_index/',
          maxFileCount: 500
        })
      });

      const listData = await listRes.json();
      const indexFiles = listData.files || [];

      const documents = await Promise.all(
        indexFiles.map(async (f) => {
          try {
            const fileUrl = `${auth.downloadUrl}/file/${bucketName}/${encodeURI(f.fileName)}`;
            const docRes = await fetch(fileUrl, {
              headers: { Authorization: auth.authorizationToken }
            });
            if (docRes.ok) return await docRes.json();
          } catch {}
          return null;
        })
      );

      return res.status(200).json({
        ok: true,
        documents: documents.filter(Boolean)
      });
    }

    // 5. DELETE FILE & METADATA FROM B2
    if (action === 'delete') {
      const { id, fileName } = req.body || {};
      const targets = [];
      if (id) targets.push(`.pims_index/${id}.json`);
      if (fileName) targets.push(fileName);

      for (const prefix of targets) {
        const listRes = await fetch(`${auth.apiUrl}/b2api/v2/b2_list_file_versions`, {
          method: 'POST',
          headers: {
            Authorization: auth.authorizationToken,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ bucketId, startFileName: prefix, prefix, maxFileCount: 10 })
        });
        const listData = await listRes.json();
        for (const ver of listData.files || []) {
          if (ver.fileName === prefix) {
            await fetch(`${auth.apiUrl}/b2api/v2/b2_delete_file_version`, {
              method: 'POST',
              headers: {
                Authorization: auth.authorizationToken,
                'Content-Type': 'application/json'
              },
              body: JSON.stringify({ fileName: ver.fileName, fileId: ver.fileId })
            });
          }
        }
      }

      return res.status(200).json({ ok: true });
    }

    return res.status(400).json({ error: `Unknown action: ${action}` });
  } catch (err) {
    console.error('Backblaze B2 Serverless Error:', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}
