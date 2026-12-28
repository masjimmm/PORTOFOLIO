# Template RAB — arsitektur penjualan

## Keputusan saat ini

- `https://jimmyjuan.com/template-rab` adalah etalase produk Seven Architect.
- Harga: **Rp30.000/bulan**, perpanjangan manual.
- Jimmy memilih checkout **Cloudflare Workers + D1 + R2 privat + Midtrans**.
- Worker dan D1 sudah dibuat di Cloudflare. Checkout tetap nonaktif sampai
  R2, file final, secret production, dan aktivasi Midtrans lengkap.
- Selama checkout belum aktif, etalase tetap memakai pemesanan WhatsApp.
  Setelah `/health` menyatakan siap, tombol etalase otomatis berubah menjadi
  **Bayar via Midtrans**; pembeli aktif melihat tombol unduh.
- File template final menunggu Jimmy dan tidak disimpan sebagai aset publik.
- Instagram `@seven_architect` diarahkan ke `https://jimmyjuan.com/template-rab`.
- Shopify tidak dilanjutkan untuk jalur ini.

## Kenapa checkout dipisah

Vercel Hobby hanya untuk penggunaan personal/non-komersial. Karena itu checkout
dan unduhan berbayar tidak dipaksakan di deployment portofolio saat ini.

### Cloudflare

- Worker: `seven-architect-template-rab`
- URL awal: `https://seven-architect-template-rab.seven-architect.workers.dev`
- D1 untuk pesanan dan masa akses.
- R2 privat untuk file template; unduhan hanya lewat token bertanda tangan
  berumur 15 menit setelah pembayaran terverifikasi.
- Midtrans Snap dengan **DANA sebagai jalur pertama**. Dashboard production
  pada 28 Desember 2026 menunjukkan DANA Active, sedangkan QRIS/GoPay/VA
  masih Pending Approval dan Business review masih In progress.
- Alamat `workers.dev` dapat dipakai tanpa mengubah DNS domain utama.
  Subdomain `template.jimmyjuan.com` menunggu persetujuan delegasi DNS Jimmy.

## Alur checkout

1. Pembeli masuk akun Firebase di etalase.
2. Etalase memeriksa `GET /health`; tombol Midtrans hanya tampil bila Worker
   menyatakan checkout siap.
3. Worker memverifikasi Firebase ID token, lalu membuat pesanan `pending`
   di D1 dengan harga server Rp30.000.
4. Worker memastikan file ada di R2 privat, lalu membuat transaksi Snap
   server-side dengan `enabled_payments: ["dana"]`.
5. Callback DANA hanya mengembalikan pembeli ke etalase, bukan bukti bayar.
6. Webhook Midtrans diverifikasi dengan SHA-512
   `order_id + status_code + gross_amount + Signature Secret Key`.
   Sejak 28 Oktober 2026 Midtrans memakai Signature Secret Key terpisah,
   bukan Server Key, untuk `signature_key` notifikasi.
7. Hanya `settlement` atau `capture` yang diterima dan nominal tepat yang
   mengaktifkan akses 30 hari. Webhook berulang tidak memperpanjang akses.
8. Refund/chargeback mencabut akses.
9. Unduhan memeriksa token HMAC dan masa akses di D1, lalu mengambil objek
   dari R2 privat.

Payment Notification URL production:

`https://seven-architect-template-rab.seven-architect.workers.dev/midtrans/webhook`

## Secret

Masukkan hanya lewat secret store Cloudflare, jangan lewat chat atau repo:

- `MIDTRANS_SERVER_KEY`
- `MIDTRANS_SIGNATURE_SECRET_KEY`
- `DOWNLOAD_SIGNING_SECRET`

Binding:

- D1 `DB`
- R2 `TEMPLATE_BUCKET`

Client Key Midtrans tidak diperlukan karena etalase memakai redirect URL Snap
yang dibuat server-side, bukan Snap.js popup.

## Yang masih menunggu Jimmy

1. Aktifkan R2 di Dashboard Cloudflare dan buat bucket privat
   `seven-architect-template-rab-private`.
2. Berikan file template RAB final untuk diunggah ke R2 privat.
3. Masukkan Server Key dan Signature Secret Key production lewat secure
   entry/secret store, bukan chat.
4. Isi Payment Notification URL Midtrans production dengan URL webhook di atas.
5. Setujui perubahan `CHECKOUT_ENABLED=true` dan
   `MIDTRANS_IS_PRODUCTION=true` setelah langkah 1–4 selesai.
6. Setujui satu transaksi uji DANA production untuk membuktikan jalur bayar,
   webhook, akses, dan unduhan.
7. Opsional: setujui delegasi DNS subdomain `template` bila ingin memakai
   `template.jimmyjuan.com`; tidak wajib untuk checkout awal.
