import assert from 'node:assert/strict';
import worker from '../src/index.ts';

const orders = new Map();

function statement(sql) {
  let values = [];
  return {
    bind(...next) {
      values = next;
      return this;
    },
    async first() {
      if (sql.includes('WHERE buyer_uid = ?')) {
        const [uid, now] = values;
        return [...orders.values()]
          .filter((order) => order.buyer_uid === uid && order.status === 'paid' && order.access_until > now)
          .sort((a, b) => b.access_until.localeCompare(a.access_until))[0] || null;
      }
      if (sql.includes('WHERE id = ?')) return orders.get(values[0]) || null;
      return null;
    },
    async run() {
      if (sql.includes('INSERT INTO orders')) {
        const [id, buyer_uid, buyer_email, amount_idr, created_at, updated_at] = values;
        orders.set(id, {
          id, buyer_uid, buyer_email, amount_idr, status: 'pending',
          access_until: null, created_at, paid_at: null, updated_at,
          payment_type: null, transaction_id: null, snap_redirect_url: null,
          failure_reason: null,
        });
        return { success: true };
      }
      if (sql.includes("SET status = 'paid'")) {
        const [paid_at, access_until, updated_at, payment_type, transaction_id, id] = values;
        const order = orders.get(id);
        if (order && ['pending', 'failed', 'expired'].includes(order.status)) {
          Object.assign(order, { status: 'paid', paid_at, access_until, updated_at, payment_type, transaction_id });
        }
        return { success: true };
      }
      if (sql.includes("SET status = 'refunded'")) {
        const [access_until, updated_at, payment_type, transaction_id, id] = values;
        const order = orders.get(id);
        if (order?.status === 'paid') {
          Object.assign(order, { status: 'refunded', access_until, updated_at, payment_type, transaction_id });
        }
        return { success: true };
      }
      if (sql.includes('snap_redirect_url = ?')) {
        const [snap_redirect_url, updated_at, id] = values;
        Object.assign(orders.get(id), { snap_redirect_url, updated_at });
        return { success: true };
      }
      if (sql.includes("SET status = 'failed'")) {
        const [updated_at, failure_reason, id] = values;
        const order = orders.get(id);
        if (order?.status === 'pending') Object.assign(order, { status: 'failed', updated_at, failure_reason });
        return { success: true };
      }
      return { success: true };
    },
  };
}

const db = { prepare: statement };
const bucket = {
  async head() { return { key: 'template-rab/template-rab.xlsx', size: 123 }; },
  async get() { return { body: new Response('template-test').body }; },
};

const keyPair = await crypto.subtle.generateKey(
  { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
  true,
  ['sign', 'verify'],
);
const publicJwk = await crypto.subtle.exportKey('jwk', keyPair.publicKey);
publicJwk.kid = 'test-kid';
publicJwk.alg = 'RS256';
publicJwk.use = 'sig';

function base64Url(bytes) {
  return Buffer.from(bytes).toString('base64url');
}
async function buyerToken() {
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(new TextEncoder().encode(JSON.stringify({ alg: 'RS256', kid: 'test-kid', typ: 'JWT' })));
  const payload = base64Url(new TextEncoder().encode(JSON.stringify({
    aud: 'bright-talon-9drm3',
    iss: 'https://securetoken.google.com/bright-talon-9drm3',
    sub: 'buyer-1',
    email: 'buyer@example.com',
    name: 'Buyer Test',
    iat: now - 10,
    auth_time: now - 10,
    exp: now + 3600,
  })));
  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    keyPair.privateKey,
    new TextEncoder().encode(`${header}.${payload}`),
  );
  return `${header}.${payload}.${base64Url(new Uint8Array(signature))}`;
}

let snapPayload = null;
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init = {}) => {
  const target = String(url);
  if (target.includes('service_accounts/v1/jwk')) {
    return Response.json({ keys: [publicJwk] }, { headers: { 'cache-control': 'public, max-age=3600' } });
  }
  if (target.includes('app.midtrans.com/snap/v1/transactions')) {
    snapPayload = JSON.parse(init.body);
    assert.match(init.headers.authorization, /^Basic /);
    return Response.json({ token: 'snap-test', redirect_url: 'https://app.midtrans.com/snap/v2/vtweb/test' });
  }
  return realFetch(url, init);
};

const env = {
  DB: db,
  TEMPLATE_BUCKET: bucket,
  MIDTRANS_SERVER_KEY: 'test-server-key',
  MIDTRANS_SIGNATURE_SECRET_KEY: 'test-signature-secret',
  DOWNLOAD_SIGNING_SECRET: 'test-download-secret',
  PRODUCT_PRICE_IDR: '30000',
  ACCESS_DAYS: '30',
  TEMPLATE_OBJECT_KEY: 'template-rab/template-rab.xlsx',
  MIDTRANS_IS_PRODUCTION: 'true',
  CHECKOUT_ENABLED: 'true',
  FIREBASE_PROJECT_ID: 'bright-talon-9drm3',
  STOREFRONT_URL: 'https://jimmyjuan.com/template-rab',
  PUBLIC_BASE_URL: 'https://seven-architect-template-rab.seven-architect.workers.dev',
};

const origin = { origin: 'https://jimmyjuan.com' };
let response = await worker.fetch(new Request('https://worker.test/health', { headers: origin }), env);
let body = await response.json();
assert.equal(response.status, 200);
assert.equal(body.checkout_enabled, true);
assert.deepEqual(body.payment_methods, ['dana']);

response = await worker.fetch(new Request('https://worker.test/health', { headers: origin }), {
  ...env,
  TEMPLATE_BUCKET: undefined,
  CHECKOUT_ENABLED: 'false',
});
body = await response.json();
assert.equal(body.checkout_enabled, false);
assert.ok(body.missing.includes('private_file_storage'));
assert.ok(body.missing.includes('checkout_activation'));

const token = await buyerToken();
response = await worker.fetch(new Request('https://worker.test/checkout', {
  method: 'POST',
  headers: { ...origin, authorization: `Bearer ${token}`, 'content-type': 'application/json' },
  body: JSON.stringify({ product: 'template-rab', amount_idr: 1 }),
}), env);
body = await response.json();
assert.equal(response.status, 200, JSON.stringify(body));
assert.equal(body.amount_idr, 30000);
assert.deepEqual(snapPayload.enabled_payments, ['dana']);
assert.equal(snapPayload.transaction_details.gross_amount, 30000);
assert.equal(snapPayload.customer_details.email, 'buyer@example.com');
const orderId = body.order_id;
assert.equal(orders.get(orderId).status, 'pending');

async function webhook(transactionStatus, signatureSecret = env.MIDTRANS_SIGNATURE_SECRET_KEY) {
  const payload = {
    order_id: orderId,
    status_code: '200',
    gross_amount: '30000.00',
    transaction_status: transactionStatus,
    payment_type: 'dana',
    transaction_id: 'midtrans-test-1',
    fraud_status: 'accept',
  };
  const digest = await crypto.subtle.digest(
    'SHA-512',
    new TextEncoder().encode(`${payload.order_id}${payload.status_code}${payload.gross_amount}${signatureSecret}`),
  );
  payload.signature_key = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
  return worker.fetch(new Request('https://worker.test/midtrans/webhook', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  }), env);
}

response = await webhook('settlement', 'wrong-secret');
assert.equal(response.status, 403);
assert.equal(orders.get(orderId).status, 'pending');

response = await webhook('settlement');
assert.equal(response.status, 200);
assert.equal(orders.get(orderId).status, 'paid');
const firstAccessUntil = orders.get(orderId).access_until;
assert.ok(Date.parse(firstAccessUntil) > Date.now() + 29 * 86400_000);

response = await webhook('settlement');
assert.equal(response.status, 200);
assert.equal(orders.get(orderId).access_until, firstAccessUntil);

response = await worker.fetch(new Request('https://worker.test/access', {
  headers: { ...origin, authorization: `Bearer ${token}` },
}), env);
body = await response.json();
assert.equal(body.access_active, true);
assert.ok(body.download_url.includes('/download?token='));

response = await worker.fetch(new Request(body.download_url), env);
assert.equal(response.status, 200);
assert.equal(await response.text(), 'template-test');

response = await webhook('refund');
assert.equal(response.status, 200);
assert.equal(orders.get(orderId).status, 'refunded');

response = await worker.fetch(new Request('https://worker.test/access', {
  headers: { ...origin, authorization: `Bearer ${token}` },
}), env);
body = await response.json();
assert.equal(body.access_active, false);

console.log('Worker checkout tests passed');
