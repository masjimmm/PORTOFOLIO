// Kerangka checkout Template RAB — BELUM dideploy.
// Harga selalu dari server. File template hanya dari R2 privat setelah
// webhook Midtrans terverifikasi dan masa akses masih aktif.

export interface Env {
  DB: D1Database;
  TEMPLATE_BUCKET: R2Bucket;
  MIDTRANS_SERVER_KEY: string;
  MIDTRANS_SIGNATURE_SECRET_KEY: string;
  DOWNLOAD_SIGNING_SECRET: string;
  PRODUCT_PRICE_IDR: string;
  ACCESS_DAYS: string;
  TEMPLATE_OBJECT_KEY: string;
  MIDTRANS_IS_PRODUCTION: string;
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

async function sha512Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-512', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function hmacHex(secret: string, text: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(text));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === 'GET' && url.pathname === '/health') {
      return json({ ok: true, checkout: 'not-deployed-skeleton' });
    }

    // Membuat pesanan + token Snap DANA (enabled_payments: ["dana"],
    // dana.callback_url ke subdomain checkout). Autentikasi pembeli harus diverifikasi
    // di lapisan ini sebelum deploy (mis. Firebase ID token), dan email
    // diambil dari token terverifikasi, bukan dipercaya dari body.
    if (request.method === 'POST' && url.pathname === '/checkout') {
      return json(
        { error: 'Checkout belum dibuka. Menunggu aktivasi Midtrans dan keputusan platform.' },
        503
      );
    }

    if (request.method === 'POST' && url.pathname === '/midtrans/webhook') {
      const body = (await request.json().catch(() => null)) as Record<string, string> | null;
      if (!body?.order_id || !body?.status_code || !body?.gross_amount || !body?.signature_key) {
        return json({ error: 'Payload tidak lengkap.' }, 400);
      }
      const expected = await sha512Hex(
        `${body.order_id}${body.status_code}${body.gross_amount}${env.MIDTRANS_SIGNATURE_SECRET_KEY}`
      );
      if (!timingSafeEqual(expected, body.signature_key.toLowerCase())) {
        return json({ error: 'Tanda tangan tidak valid.' }, 403);
      }

      const paid =
        body.transaction_status === 'settlement' ||
        (body.transaction_status === 'capture' && body.fraud_status === 'accept');
      if (paid) {
        const accessDays = Number(env.ACCESS_DAYS || '30');
        const accessUntil = new Date(Date.now() + accessDays * 86400_000).toISOString();
        await env.DB.prepare(
          `UPDATE orders
             SET status = 'paid', paid_at = ?, access_until = ?
           WHERE id = ? AND amount_idr = ?`
        )
          .bind(new Date().toISOString(), accessUntil, body.order_id, Number(env.PRODUCT_PRICE_IDR))
          .run();
      }
      return json({ ok: true });
    }

    // Unduhan: token = orderId.expires.signature, umur pendek, lalu cek D1.
    if (request.method === 'GET' && url.pathname === '/download') {
      const token = url.searchParams.get('token') || '';
      const [orderId, expiresRaw, signature] = token.split('.');
      const expires = Number(expiresRaw);
      if (!orderId || !signature || !Number.isFinite(expires) || expires < Date.now()) {
        return json({ error: 'Tautan unduhan tidak valid atau kedaluwarsa.' }, 403);
      }
      const expected = await hmacHex(env.DOWNLOAD_SIGNING_SECRET, `${orderId}.${expires}`);
      if (!timingSafeEqual(expected, signature)) {
        return json({ error: 'Tautan unduhan tidak valid.' }, 403);
      }
      const order = await env.DB.prepare(
        `SELECT status, access_until FROM orders WHERE id = ?`
      )
        .bind(orderId)
        .first<{ status: string; access_until: string | null }>();
      if (!order || order.status !== 'paid' || !order.access_until || Date.parse(order.access_until) < Date.now()) {
        return json({ error: 'Akses belum aktif atau sudah berakhir.' }, 403);
      }
      const object = await env.TEMPLATE_BUCKET.get(env.TEMPLATE_OBJECT_KEY);
      if (!object) return json({ error: 'File template belum tersedia.' }, 404);
      return new Response(object.body, {
        headers: {
          'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'content-disposition': 'attachment; filename="Template-RAB-Seven-Architect.xlsx"',
          'cache-control': 'private, no-store',
        },
      });
    }

    return json({ error: 'Tidak ditemukan.' }, 404);
  },
};
