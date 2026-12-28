# Template RAB Worker

Checkout komersial terpisah dari portofolio Vercel Hobby. Jimmy memilih
**Cloudflare** pada 28 Desember 2026.

- Worker: `seven-architect-template-rab`
- URL: `https://seven-architect-template-rab.seven-architect.workers.dev`
- D1: `seven-architect-template-rab`
- R2 privat yang direncanakan: `seven-architect-template-rab-private`
- Etalase: `https://jimmyjuan.com/template-rab`
- Harga server: Rp30.000 untuk akses 30 hari
- Metode pertama: Midtrans Snap DANA (`enabled_payments: ["dana"]`)

## Endpoint

- `GET /health` — kesiapan checkout tanpa membuka nilai secret.
- `POST /checkout` — pembeli login Firebase; membuat pesanan D1 dan
  transaksi Snap Midtrans.
- `POST /midtrans/webhook` — verifikasi SHA-512 dengan Signature Secret
  Key; hanya `settlement` atau `capture` yang diterima mengaktifkan akses.
- `GET /access` — akses aktif milik pembeli login.
- `GET /orders/:order_id` — status pesanan milik pembeli login.
- `GET /payment/callback` — kembali ke etalase; bukan bukti pembayaran.
- `GET /download?token=...` — token HMAC 15 menit, cek D1, lalu ambil
  file dari R2 privat.

Webhook bersifat idempoten: notifikasi settlement berulang tidak
memperpanjang akses. Refund/chargeback mencabut akses.

## Status aktivasi

Checkout sengaja nonaktif sampai semuanya lengkap:

1. R2 diaktifkan Jimmy di Dashboard Cloudflare dan bucket privat dibuat.
2. Binding `TEMPLATE_BUCKET` dipasang ke Worker.
3. File template final Jimmy diunggah ke
   `template-rab/template-rab.xlsx` di R2 privat.
4. Secret dimasukkan lewat Dashboard/`wrangler secret put`, bukan chat/repo:
   `MIDTRANS_SERVER_KEY`, `MIDTRANS_SIGNATURE_SECRET_KEY`, dan
   `DOWNLOAD_SIGNING_SECRET`.
5. Payment Notification URL Midtrans production diisi:
   `https://seven-architect-template-rab.seven-architect.workers.dev/midtrans/webhook`
6. `CHECKOUT_ENABLED=true` dan `MIDTRANS_IS_PRODUCTION=true`.
7. Satu transaksi uji DANA production hanya setelah Jimmy menyetujuinya.

DNS `jimmyjuan.com` tidak perlu diubah untuk memakai alamat `workers.dev`.
Subdomain `template.jimmyjuan.com` hanya dipasang setelah Jimmy menyetujui
delegasi DNS subdomain ke Cloudflare.

## Uji lokal

```bash
npx tsx test/worker.test.mjs
npx tsc --noEmit -p tsconfig.json
```

Uji memakai Firebase, Midtrans, D1, dan R2 tiruan; tidak membuat transaksi
sungguhan.
