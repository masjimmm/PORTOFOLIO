// Checkout Template RAB Seven Architect.
// Harga selalu dari server. File template hanya dari R2 privat setelah
// webhook Midtrans terverifikasi dan masa akses masih aktif.

export interface Env {
  DB?: D1Database;
  TEMPLATE_BUCKET?: R2Bucket;
  MIDTRANS_SERVER_KEY?: string;
  MIDTRANS_SIGNATURE_SECRET_KEY?: string;
  DOWNLOAD_SIGNING_SECRET?: string;
  PRODUCT_PRICE_IDR?: string;
  ACCESS_DAYS?: string;
  TEMPLATE_OBJECT_KEY?: string;
  MIDTRANS_IS_PRODUCTION?: string;
  CHECKOUT_ENABLED?: string;
  FIREBASE_PROJECT_ID?: string;
  ALLOWED_ORIGINS?: string;
  STOREFRONT_URL?: string;
  PUBLIC_BASE_URL?: string;
}

interface Buyer { uid: string; email: string; name: string }
interface OrderRow {
  id: string;
  buyer_uid: string | null;
  buyer_email: string;
  amount_idr: number;
  status: string;
  access_until: string | null;
  created_at: string;
  paid_at: string | null;
}

const DEFAULT_PRICE_IDR = 30_000;
const DEFAULT_ACCESS_DAYS = 30;
const DEFAULT_FIREBASE_PROJECT_ID = 'bright-talon-9drm3';
const DEFAULT_STOREFRONT_URL = 'https://jimmyjuan.com/template-rab';
const DEFAULT_PUBLIC_BASE_URL = 'https://seven-architect-template-rab.seven-architect.workers.dev';
const DEFAULT_ALLOWED_ORIGINS = [
  'https://jimmyjuan.com',
  'https://www.jimmyjuan.com',
  'https://greenbuildinglab.vercel.app',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
];
const FIREBASE_JWKS_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
let firebaseKeysCache: { expiresAt: number; keys: Map<string, JsonWebKey> } | null = null;

function allowedOrigins(env: Env): string[] {
  const configured = (env.ALLOWED_ORIGINS || '').split(',').map((o) => o.trim()).filter(Boolean);
  return configured.length ? configured : DEFAULT_ALLOWED_ORIGINS;
}
function corsHeaders(request: Request, env: Env): HeadersInit {
  const origin = request.headers.get('origin') || '';
  if (!allowedOrigins(env).includes(origin)) return {};
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': 'authorization, content-type',
    'access-control-max-age': '86400',
    vary: 'Origin',
  };
}
function json(request: Request, env: Env, body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      ...corsHeaders(request, env),
    },
  });
}
function priceIdr(env: Env): number {
  const value = Number(env.PRODUCT_PRICE_IDR || DEFAULT_PRICE_IDR);
  return Number.isSafeInteger(value) && value > 0 ? value : DEFAULT_PRICE_IDR;
}
function accessDays(env: Env): number {
  const value = Number(env.ACCESS_DAYS || DEFAULT_ACCESS_DAYS);
  return Number.isSafeInteger(value) && value > 0 && value <= 366 ? value : DEFAULT_ACCESS_DAYS;
}
function isProduction(env: Env): boolean {
  return (env.MIDTRANS_IS_PRODUCTION || '').toLowerCase() === 'true';
}
function missingConfiguration(env: Env): string[] {
  const missing: string[] = [];
  if (!env.DB) missing.push('database');
  if (!env.TEMPLATE_BUCKET) missing.push('private_file_storage');
  if (!env.MIDTRANS_SERVER_KEY) missing.push('midtrans_server_key');
  if (!env.MIDTRANS_SIGNATURE_SECRET_KEY) missing.push('midtrans_signature_secret');
  if (!env.DOWNLOAD_SIGNING_SECRET) missing.push('download_signing_secret');
  if ((env.CHECKOUT_ENABLED || '').toLowerCase() !== 'true') missing.push('checkout_activation');
  if (!isProduction(env)) missing.push('midtrans_production_mode');
  return missing;
}
function checkoutReady(env: Env): boolean { return missingConfiguration(env).length === 0; }

async function sha512Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-512', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
async function hmacHex(secret: string, text: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(text));
  return [...new Uint8Array(signature)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
  const binary = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
function decodeJwtPart<T>(value: string): T {
  return JSON.parse(new TextDecoder().decode(base64UrlToBytes(value))) as T;
}
async function firebasePublicKeys(): Promise<Map<string, JsonWebKey>> {
  if (firebaseKeysCache && firebaseKeysCache.expiresAt > Date.now()) return firebaseKeysCache.keys;
  const response = await fetch(FIREBASE_JWKS_URL, { headers: { accept: 'application/json' } });
  if (!response.ok) throw new Error('firebase-keys-unavailable');
  const body = (await response.json()) as { keys?: Array<JsonWebKey & { kid?: string }> };
  const keys = new Map<string, JsonWebKey>();
  for (const key of body.keys || []) if (key.kid) keys.set(key.kid, key);
  if (!keys.size) throw new Error('firebase-keys-empty');
  const maxAge = Number((response.headers.get('cache-control') || '').match(/max-age=(\d+)/)?.[1] || 3600);
  firebaseKeysCache = { keys, expiresAt: Date.now() + Math.max(60, Math.min(maxAge, 86400)) * 1000 };
  return keys;
}
async function verifyBuyer(request: Request, env: Env): Promise<Buyer | null> {
  const token = (request.headers.get('authorization') || '').match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const header = decodeJwtPart<{ alg?: string; kid?: string }>(parts[0]);
    const payload = decodeJwtPart<{
      aud?: string; iss?: string; sub?: string; email?: string; name?: string;
      exp?: number; iat?: number; auth_time?: number;
    }>(parts[1]);
    const projectId = env.FIREBASE_PROJECT_ID || DEFAULT_FIREBASE_PROJECT_ID;
    const nowSeconds = Math.floor(Date.now() / 1000);
    if (
      header.alg !== 'RS256' || !header.kid ||
      payload.aud !== projectId ||
      payload.iss !== `https://securetoken.google.com/${projectId}` ||
      !payload.sub || payload.sub.length > 128 || !payload.email ||
      !payload.exp || payload.exp <= nowSeconds ||
      !payload.iat || payload.iat > nowSeconds + 60 ||
      !payload.auth_time || payload.auth_time > nowSeconds + 60
    ) return null;
    const jwk = (await firebasePublicKeys()).get(header.kid);
    if (!jwk) return null;
    const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    const valid = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, base64UrlToBytes(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
    if (!valid) return null;
    return {
      uid: payload.sub,
      email: payload.email.toLowerCase(),
      name: (payload.name || payload.email.split('@')[0] || 'Pembeli').slice(0, 120),
    };
  } catch { return null; }
}
function publicBaseUrl(request: Request, env: Env): string {
  return (env.PUBLIC_BASE_URL || new URL(request.url).origin || DEFAULT_PUBLIC_BASE_URL).replace(/\/+$/, '');
}
function storefrontUrl(env: Env): string {
  return (env.STOREFRONT_URL || DEFAULT_STOREFRONT_URL).replace(/\/+$/, '');
}
async function downloadUrl(request: Request, env: Env, orderId: string): Promise<string> {
  const expires = Date.now() + 15 * 60_000;
  const signature = await hmacHex(env.DOWNLOAD_SIGNING_SECRET || '', `${orderId}.${expires}`);
  return `${publicBaseUrl(request, env)}/download?token=${encodeURIComponent(`${orderId}.${expires}.${signature}`)}`;
}
async function orderPayload(request: Request, env: Env, order: OrderRow) {
  const accessActive = order.status === 'paid' && Boolean(order.access_until) && Date.parse(order.access_until || '') > Date.now();
  return {
    order_id: order.id,
    status: order.status,
    amount_idr: order.amount_idr,
    access_until: order.access_until,
    access_active: accessActive,
    download_url: accessActive ? await downloadUrl(request, env, order.id) : null,
  };
}
async function findOrder(env: Env, orderId: string): Promise<OrderRow | null> {
  if (!env.DB) return null;
  return env.DB.prepare(
    `SELECT id, buyer_uid, buyer_email, amount_idr, status, access_until, created_at, paid_at FROM orders WHERE id = ?`,
  ).bind(orderId).first<OrderRow>();
}
async function activeOrder(env: Env, buyer: Buyer): Promise<OrderRow | null> {
  if (!env.DB) return null;
  return env.DB.prepare(
    `SELECT id, buyer_uid, buyer_email, amount_idr, status, access_until, created_at, paid_at
       FROM orders WHERE buyer_uid = ? AND status = 'paid' AND access_until > ?
      ORDER BY access_until DESC LIMIT 1`,
  ).bind(buyer.uid, new Date().toISOString()).first<OrderRow>();
}
function newOrderId(): string {
  const random = crypto.randomUUID().replace(/-/g, '').slice(0, 20).toUpperCase();
  return `TRAB-${Date.now().toString(36).toUpperCase()}-${random}`;
}

async function createCheckout(request: Request, env: Env): Promise<Response> {
  if (!checkoutReady(env) || !env.DB || !env.TEMPLATE_BUCKET || !env.MIDTRANS_SERVER_KEY) {
    return json(request, env, {
      error: 'Checkout otomatis belum aktif. Pemesanan sementara lewat WhatsApp.',
      checkout_enabled: false,
      missing: missingConfiguration(env),
    }, 503);
  }
  const buyer = await verifyBuyer(request, env);
  if (!buyer) return json(request, env, { error: 'Masuk akun dulu untuk membeli.' }, 401);
  const existing = await activeOrder(env, buyer);
  if (existing) return json(request, env, { ok: true, already_active: true, ...(await orderPayload(request, env, existing)) });

  const objectKey = env.TEMPLATE_OBJECT_KEY || 'template-rab/template-rab.xlsx';
  if (!(await env.TEMPLATE_BUCKET.head(objectKey))) {
    return json(request, env, { error: 'File template final belum tersedia, checkout belum dibuka.' }, 503);
  }

  const orderId = newOrderId();
  const amount = priceIdr(env);
  const now = new Date().toISOString();
  await env.DB.prepare(
    `INSERT INTO orders (id, buyer_uid, buyer_email, amount_idr, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'pending', ?, ?)`,
  ).bind(orderId, buyer.uid, buyer.email, amount, now, now).run();

  const callbackBase = `${publicBaseUrl(request, env)}/payment/callback?order_id=${encodeURIComponent(orderId)}`;
  const finishUrl = `${storefrontUrl(env)}?payment=finish&order_id=${encodeURIComponent(orderId)}`;
  const snapUrl = isProduction(env)
    ? 'https://app.midtrans.com/snap/v1/transactions'
    : 'https://app.sandbox.midtrans.com/snap/v1/transactions';

  let snapResponse: Response;
  try {
    snapResponse = await fetch(snapUrl, {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
        authorization: `Basic ${btoa(`${env.MIDTRANS_SERVER_KEY}:`)}`,
      },
      body: JSON.stringify({
        transaction_details: { order_id: orderId, gross_amount: amount },
        item_details: [{ id: 'template-rab-30-hari', price: amount, quantity: 1, name: 'Template RAB Seven Architect 30 hari' }],
        customer_details: { first_name: buyer.name, email: buyer.email },
        enabled_payments: ['dana'],
        dana: { callback_url: callbackBase },
        callbacks: {
          finish: finishUrl,
          error: `${storefrontUrl(env)}?payment=error&order_id=${encodeURIComponent(orderId)}`,
          pending: `${storefrontUrl(env)}?payment=pending&order_id=${encodeURIComponent(orderId)}`,
        },
        expiry: { unit: 'minutes', duration: 60 },
        custom_field1: buyer.uid,
        custom_field2: 'template-rab',
      }),
    });
  } catch {
    await env.DB.prepare(
      `UPDATE orders SET status = 'failed', updated_at = ?, failure_reason = ? WHERE id = ? AND status = 'pending'`,
    ).bind(new Date().toISOString(), 'midtrans_network_error', orderId).run();
    return json(request, env, { error: 'Midtrans belum bisa dihubungi. Coba lagi.' }, 502);
  }

  const snap = (await snapResponse.json().catch(() => null)) as { token?: string; redirect_url?: string } | null;
  if (!snapResponse.ok || !snap?.redirect_url) {
    await env.DB.prepare(
      `UPDATE orders SET status = 'failed', updated_at = ?, failure_reason = ? WHERE id = ? AND status = 'pending'`,
    ).bind(new Date().toISOString(), `midtrans_http_${snapResponse.status}`, orderId).run();
    return json(request, env, {
      error: 'Checkout Midtrans belum berhasil dibuat. DANA mungkin belum aktif untuk transaksi production.',
      order_id: orderId,
    }, 502);
  }

  await env.DB.prepare(`UPDATE orders SET snap_redirect_url = ?, updated_at = ? WHERE id = ?`)
    .bind(snap.redirect_url, new Date().toISOString(), orderId).run();
  return json(request, env, {
    ok: true,
    order_id: orderId,
    amount_idr: amount,
    payment_method: 'dana',
    redirect_url: snap.redirect_url,
  });
}

async function handleWebhook(request: Request, env: Env): Promise<Response> {
  if (!env.DB || !env.MIDTRANS_SIGNATURE_SECRET_KEY) {
    return json(request, env, { error: 'Webhook belum dikonfigurasi.' }, 503);
  }
  const raw = await request.text();
  if (raw.length > 64_000) return json(request, env, { error: 'Payload terlalu besar.' }, 413);
  let body: Record<string, string>;
  try { body = JSON.parse(raw) as Record<string, string>; }
  catch { return json(request, env, { error: 'Payload tidak valid.' }, 400); }
  if (!body.order_id || !body.status_code || !body.gross_amount || !body.signature_key) {
    return json(request, env, { error: 'Payload tidak lengkap.' }, 400);
  }
  const expected = await sha512Hex(`${body.order_id}${body.status_code}${body.gross_amount}${env.MIDTRANS_SIGNATURE_SECRET_KEY}`);
  if (!timingSafeEqual(expected, String(body.signature_key).toLowerCase())) {
    return json(request, env, { error: 'Tanda tangan tidak valid.' }, 403);
  }
  const order = await findOrder(env, body.order_id);
  if (!order) return json(request, env, { ok: true, ignored: 'unknown_order' });
  if (Number(body.gross_amount) !== order.amount_idr || order.amount_idr !== priceIdr(env)) {
    return json(request, env, { error: 'Nominal tidak sesuai.' }, 400);
  }

  const now = new Date().toISOString();
  const paid = body.status_code === '200' && (
    body.transaction_status === 'settlement' ||
    (body.transaction_status === 'capture' && body.fraud_status === 'accept')
  );
  if (paid) {
    const accessUntil = new Date(Date.now() + accessDays(env) * 86400_000).toISOString();
    // Idempoten: webhook berulang tidak memperpanjang akses berkali-kali.
    await env.DB.prepare(
      `UPDATE orders
          SET status = 'paid', paid_at = ?, access_until = ?, updated_at = ?, payment_type = ?, transaction_id = ?
        WHERE id = ? AND amount_idr = ? AND status IN ('pending', 'failed', 'expired')`,
    ).bind(now, accessUntil, now, body.payment_type || null, body.transaction_id || null, body.order_id, order.amount_idr).run();
    return json(request, env, { ok: true });
  }
  if (body.transaction_status === 'pending') {
    await env.DB.prepare(
      `UPDATE orders SET updated_at = ?, payment_type = ?, transaction_id = ? WHERE id = ? AND status = 'pending'`,
    ).bind(now, body.payment_type || null, body.transaction_id || null, body.order_id).run();
    return json(request, env, { ok: true });
  }
  if (['refund', 'partial_refund', 'chargeback', 'partial_chargeback'].includes(body.transaction_status)) {
    await env.DB.prepare(
      `UPDATE orders SET status = 'refunded', access_until = ?, updated_at = ?, payment_type = ?, transaction_id = ?
        WHERE id = ? AND status = 'paid'`,
    ).bind(now, now, body.payment_type || null, body.transaction_id || null, body.order_id).run();
    return json(request, env, { ok: true });
  }
  if (['deny', 'cancel', 'failure'].includes(body.transaction_status)) {
    await env.DB.prepare(
      `UPDATE orders SET status = 'failed', updated_at = ?, payment_type = ?, transaction_id = ? WHERE id = ? AND status = 'pending'`,
    ).bind(now, body.payment_type || null, body.transaction_id || null, body.order_id).run();
  } else if (body.transaction_status === 'expire') {
    await env.DB.prepare(
      `UPDATE orders SET status = 'expired', updated_at = ?, payment_type = ?, transaction_id = ? WHERE id = ? AND status = 'pending'`,
    ).bind(now, body.payment_type || null, body.transaction_id || null, body.order_id).run();
  }
  return json(request, env, { ok: true });
}

async function handleDownload(request: Request, env: Env): Promise<Response> {
  if (!env.DB || !env.TEMPLATE_BUCKET || !env.DOWNLOAD_SIGNING_SECRET) {
    return json(request, env, { error: 'Unduhan belum dikonfigurasi.' }, 503);
  }
  const token = new URL(request.url).searchParams.get('token') || '';
  const [orderId, expiresRaw, signature] = token.split('.');
  const expires = Number(expiresRaw);
  if (!orderId || !signature || !Number.isFinite(expires) || expires < Date.now()) {
    return json(request, env, { error: 'Tautan unduhan tidak valid atau kedaluwarsa.' }, 403);
  }
  const expected = await hmacHex(env.DOWNLOAD_SIGNING_SECRET, `${orderId}.${expires}`);
  if (!timingSafeEqual(expected, signature)) {
    return json(request, env, { error: 'Tautan unduhan tidak valid.' }, 403);
  }
  const order = await findOrder(env, orderId);
  if (!order || order.status !== 'paid' || !order.access_until || Date.parse(order.access_until) <= Date.now()) {
    return json(request, env, { error: 'Akses belum aktif atau sudah berakhir.' }, 403);
  }
  const object = await env.TEMPLATE_BUCKET.get(env.TEMPLATE_OBJECT_KEY || 'template-rab/template-rab.xlsx');
  if (!object) return json(request, env, { error: 'File template belum tersedia.' }, 404);
  return new Response(object.body, {
    headers: {
      'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'content-disposition': 'attachment; filename="Template-RAB-Seven-Architect.xlsx"',
      'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff',
      ...corsHeaders(request, env),
    },
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(request, env) });
    }
    if (request.method === 'GET' && url.pathname === '/health') {
      const missing = missingConfiguration(env);
      return json(request, env, {
        ok: true,
        service: 'seven-architect-template-rab',
        checkout_enabled: missing.length === 0,
        payment_methods: ['dana'],
        price_idr: priceIdr(env),
        access_days: accessDays(env),
        missing,
      });
    }
    if (request.method === 'POST' && url.pathname === '/checkout') return createCheckout(request, env);
    if (request.method === 'POST' && url.pathname === '/midtrans/webhook') return handleWebhook(request, env);
    if (request.method === 'GET' && url.pathname === '/access') {
      const buyer = await verifyBuyer(request, env);
      if (!buyer) return json(request, env, { error: 'Masuk akun dulu.' }, 401);
      const order = await activeOrder(env, buyer);
      return json(request, env, {
        ok: true,
        access_active: Boolean(order),
        ...(order ? await orderPayload(request, env, order) : {}),
      });
    }
    const orderMatch = url.pathname.match(/^\/orders\/([^/]+)$/);
    if (request.method === 'GET' && orderMatch) {
      const buyer = await verifyBuyer(request, env);
      if (!buyer) return json(request, env, { error: 'Masuk akun dulu.' }, 401);
      const order = await findOrder(env, decodeURIComponent(orderMatch[1]));
      if (!order || order.buyer_uid !== buyer.uid) {
        return json(request, env, { error: 'Pesanan tidak ditemukan.' }, 404);
      }
      return json(request, env, { ok: true, ...(await orderPayload(request, env, order)) });
    }
    if (request.method === 'GET' && url.pathname === '/payment/callback') {
      const orderId = url.searchParams.get('order_id') || '';
      return Response.redirect(`${storefrontUrl(env)}?payment=finish&order_id=${encodeURIComponent(orderId)}`, 302);
    }
    if (request.method === 'GET' && url.pathname === '/download') return handleDownload(request, env);
    return json(request, env, { error: 'Tidak ditemukan.' }, 404);
  },
};
