const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');
const { GoogleAuth } = require('google-auth-library');

async function deployToFirebaseHosting() {
  console.log('[Deploy] Starting Firebase Hosting deployment for project: teachers-pride...');
  const keyPath = path.resolve(__dirname, '../firebase-service-account.json');
  if (!fs.existsSync(keyPath)) {
    throw new Error('firebase-service-account.json not found in root directory.');
  }

  const distDir = path.resolve(__dirname, '../dist');
  if (!fs.existsSync(distDir)) {
    throw new Error('dist directory not found. Please run npm run build first.');
  }

  // 1. Authenticate with Service Account
  const auth = new GoogleAuth({
    keyFilename: keyPath,
    scopes: [
      'https://www.googleapis.com/auth/cloud-platform',
      'https://www.googleapis.com/auth/firebase',
    ],
  });
  const client = await auth.getClient();
  const token = (await client.getAccessToken()).token;
  const siteId = 'teachers-pride';

  // 2. Collect and gzip all files in dist/
  function getAllFiles(dir, base = '') {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    let files = [];
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      const relPath = path.posix.join(base, entry.name);
      if (entry.isDirectory()) {
        files = files.concat(getAllFiles(fullPath, relPath));
      } else {
        // Skip server-side bundles if any ended up in dist/
        if (entry.name.endsWith('.cjs') || entry.name.endsWith('.cjs.map')) {
          continue;
        }
        const rawContent = fs.readFileSync(fullPath);
        // Firebase Hosting API requires all uploaded files to be gzip-compressed
        const gzippedContent = zlib.gzipSync(rawContent, { level: 9 });
        const hash = crypto.createHash('sha256').update(gzippedContent).digest('hex');
        files.push({
          fullPath,
          relPath: '/' + relPath,
          hash,
          gzippedContent,
        });
      }
    }
    return files;
  }

  const files = getAllFiles(distDir);
  console.log(`[Deploy] Found ${files.length} static assets in dist/ directory.`);

  // 3. Create a new Hosting Version
  const versionRes = await fetch(
    `https://firebasehosting.googleapis.com/v1beta1/sites/${siteId}/versions`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        config: {
          headers: [
            {
              glob: '/assets/**',
              headers: { 'Cache-Control': 'public, max-age=31536000, immutable' },
            },
            {
              glob: 'index.html',
              headers: { 'Cache-Control': 'no-cache, no-store, must-revalidate' },
            },
          ],
          rewrites: [{ glob: '**', path: '/index.html' }],
        },
      }),
    }
  );

  if (!versionRes.ok) {
    const errText = await versionRes.text();
    throw new Error(`Failed to create version: ${versionRes.status} ${errText}`);
  }

  const versionData = await versionRes.json();
  const versionName = versionData.name;
  console.log(`[Deploy] Created version: ${versionName}`);

  // 4. Populate files with gzipped hashes
  const fileHashMap = {};
  const hashToContent = new Map();
  for (const f of files) {
    fileHashMap[f.relPath] = f.hash;
    hashToContent.set(f.hash, f.gzippedContent);
  }

  const populateRes = await fetch(
    `https://firebasehosting.googleapis.com/v1beta1/${versionName}:populateFiles`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ files: fileHashMap }),
    }
  );

  if (!populateRes.ok) {
    const errText = await populateRes.text();
    throw new Error(`Failed to populate files: ${populateRes.status} ${errText}`);
  }

  const populateData = await populateRes.json();
  const uploadUrl = populateData.uploadUrl;
  const requiredHashes = populateData.uploadRequiredHashes || [];
  console.log(`[Deploy] Files to upload: ${requiredHashes.length} of ${files.length}`);

  // 5. Upload required gzipped files
  for (let i = 0; i < requiredHashes.length; i++) {
    const hash = requiredHashes[i];
    const content = hashToContent.get(hash);
    const uploadRes = await fetch(`${uploadUrl}/${hash}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/octet-stream',
      },
      body: content,
    });
    if (!uploadRes.ok) {
      const errText = await uploadRes.text();
      throw new Error(`Failed to upload ${hash}: ${uploadRes.status} ${errText}`);
    }
    if ((i + 1) % 5 === 0 || i + 1 === requiredHashes.length) {
      console.log(`[Deploy] Uploaded ${i + 1}/${requiredHashes.length} files...`);
    }
  }

  // 6. Finalize Version
  const finalizeRes = await fetch(
    `https://firebasehosting.googleapis.com/v1beta1/${versionName}?update_mask=status`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ status: 'FINALIZED' }),
    }
  );

  if (!finalizeRes.ok) {
    const errText = await finalizeRes.text();
    throw new Error(`Failed to finalize version: ${finalizeRes.status} ${errText}`);
  }
  console.log('[Deploy] Version finalized.');

  // 7. Release Version to Live Site
  const releaseRes = await fetch(
    `https://firebasehosting.googleapis.com/v1beta1/sites/${siteId}/releases?versionName=${encodeURIComponent(versionName)}`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    }
  );

  if (!releaseRes.ok) {
    const errText = await releaseRes.text();
    throw new Error(`Failed to create release: ${releaseRes.status} ${errText}`);
  }

  console.log('✅ [Deploy] Deployment successful!');
  console.log(`🌐 Live URL: https://${siteId}.web.app`);
}

deployToFirebaseHosting().catch((err) => {
  console.error('❌ [Deploy] Deployment failed:', err);
  process.exit(1);
});
