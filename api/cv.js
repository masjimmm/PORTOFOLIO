// CV Jimmy — hanya untuk pengguna yang sudah masuk akun.
//
// PDF tidak disimpan sebagai aset publik: file api/_cv.enc.b64 adalah
// ciphertext AES-256-GCM, dan kunci dekripsinya hanya ada di environment
// variable server (CV_ENCRYPTION_KEY). Endpoint ini memeriksa ID token
// Firebase (tanda tangan RS256 + aud/iss/exp) sebelum mendekripsi dan
// menyajikan PDF, jadi URL langsung tanpa login tidak menampilkan isi CV.

import { createDecipheriv, verify as cryptoVerify } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const FIREBASE_PROJECT_ID = 'bright-talon-9drm3';
const CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let certCache = { certs: null, expiresAt: 0 };

async function fetchGoogleCerts() {
  const now = Date.now();
  if (certCache.certs && certCache.expiresAt > now) return certCache.certs;
  const res = await fetch(CERTS_URL);
  if (!res.ok) throw new Error('cert fetch failed');
  const certs = await res.json();
  const maxAge = Number(
    (res.headers.get('cache-control') || '').match(/max-age=(\d+)/)?.[1] || 3600
  );
  certCache = { certs, expiresAt: now + Math.max(60, maxAge - 60) * 1000 };
  return certs;
}

function base64UrlDecode(segment) {
  return Buffer.from(segment.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
}

/** Verifikasi ID token Firebase; mengembalikan payload atau null. */
async function verifyFirebaseIdToken(token) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) return null;
  let header;
  let payload;
  try {
    header = JSON.parse(base64UrlDecode(parts[0]).toString('utf8'));
    payload = JSON.parse(base64UrlDecode(parts[1]).toString('utf8'));
  } catch {
    return null;
  }
  if (header.alg !== 'RS256' || !header.kid) return null;

  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.aud !== FIREBASE_PROJECT_ID) return null;
  if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) return null;
  if (!payload.sub || typeof payload.sub !== 'string') return null;
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) return null;
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) return null;
  if (typeof payload.auth_time !== 'number' || payload.auth_time > nowSec + 300) return null;
  // Akun anonim tidak dihitung "masuk akun".
  if (payload.firebase?.sign_in_provider === 'anonymous') return null;

  const certs = await fetchGoogleCerts();
  const certPem = certs[header.kid];
  if (!certPem) return null;
  const signed = Buffer.from(`${parts[0]}.${parts[1]}`, 'utf8');
  const signature = base64UrlDecode(parts[2]);
  const ok = cryptoVerify('RSA-SHA256', signed, certPem, signature);
  return ok ? payload : null;
}

async function loadDecryptedCv() {
  const keyB64 = process.env.CV_ENCRYPTION_KEY;
  if (!keyB64) throw new Error('CV_ENCRYPTION_KEY missing');
  const key = Buffer.from(keyB64, 'base64');
  if (key.length !== 32) throw new Error('CV_ENCRYPTION_KEY invalid');
  const encPath = path.join(process.cwd(), 'api', '_cv.enc.b64');
  const data = Buffer.from((await readFile(encPath, 'utf8')).replace(/\s+/g, ''), 'base64');
  const decipher = createDecipheriv('aes-256-gcm', key, data.subarray(0, 12));
  decipher.setAuthTag(data.subarray(12, 28));
  return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]);
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store, max-age=0');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');

  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
  if (!token) {
    res.status(401).json({ error: 'Masuk akun dulu untuk melihat CV.' });
    return;
  }

  let payload;
  try {
    payload = await verifyFirebaseIdToken(token);
  } catch {
    payload = null;
  }
  if (!payload) {
    res.status(401).json({ error: 'Sesi tidak valid. Masuk akun dulu untuk melihat CV.' });
    return;
  }

  try {
    const pdf = await loadDecryptedCv();
    const download = req.query?.download === '1';
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `${download ? 'attachment' : 'inline'}; filename="Jimmy-Juan-CV.pdf"`
    );
    res.setHeader('Content-Length', String(pdf.length));
    res.status(200).send(pdf);
  } catch (err) {
    console.error('CV serve failed:', err?.message || err);
    res.status(500).json({ error: 'CV belum bisa dimuat. Coba lagi sebentar.' });
  }
}
