# Template RAB — arsitektur penjualan

## Keputusan saat ini

- `https://jimmyjuan.com/template-rab` adalah etalase produk Seven Architect.
- Harga: **Rp30.000/bulan**, perpanjangan manual.
- Checkout otomatis **belum dibuka**. Pemesanan sementara dibantu manual lewat WhatsApp setelah pembeli masuk akun.
- File template final **menunggu Jimmy** dan tidak disimpan sebagai aset publik.
- Instagram `@seven_architect` diarahkan ke `https://jimmyjuan.com/template-rab`.
- Shopify tidak dilanjutkan untuk jalur ini.

## Kenapa checkout dipisah

Vercel Hobby hanya untuk penggunaan personal/non-komersial. Karena itu checkout
dan unduhan berbayar tidak dipaksakan di deployment portofolio saat ini.

### Pilihan yang direkomendasikan: Cloudflare

- Subdomain terpisah, misalnya `template.jimmyjuan.com`.
- Cloudflare Workers untuk checkout, webhook, dan otorisasi unduhan.
- Cloudflare D1 untuk pesanan dan masa akses.
- Cloudflare R2 privat untuk file template; unduhan hanya lewat token bertanda
  tangan berumur pendek setelah pembayaran terverifikasi.
- Midtrans Snap dengan **DANA sebagai jalur pertama** (dashboard production Jimmy menunjukkan DANA Active; QRIS/GoPay/VA masih Pending Approval) dan webhook terverifikasi tanda tangan.
- Workers Paid mulai sekitar **US$5/bulan** bila batas gratis tidak cukup.
  Cloudflare mengizinkan penggunaan komersial.

### Pilihan lain: Vercel Pro

- Tetap di Vercel dengan paket Pro sekitar **US$20/bulan**.
- Checkout dan file privat tetap harus memakai penyimpanan privat dan webhook
  terverifikasi; jangan menaruh file template di `public/`.

Belum ada migrasi domain/DNS dan belum ada paket yang dibeli. Pilihan platform
menunggu keputusan Jimmy.

## Alur checkout yang disiapkan

1. Pembeli masuk akun di etalase.
2. Worker membuat pesanan `pending` di D1 dengan harga dari server
   (`30000`), bukan dari browser.
3. Worker membuat transaksi Midtrans memakai server key dari secret store.
4. Token Snap dibuat server-side dengan `enabled_payments: ["dana"]` dan
   `dana.callback_url` ke subdomain checkout. Callback hanya untuk kembali
   ke web, bukan bukti pembayaran.
5. Webhook Midtrans diverifikasi dengan SHA-512
   `order_id + status_code + gross_amount + Signature Secret Key`.
   Sejak 28 Oktober 2026 Midtrans memakai Signature Secret Key terpisah,
   bukan Server Key, untuk `signature_key` notifikasi.
6. Hanya status `settlement` (DANA) atau `capture` yang diterima yang mengaktifkan
   akses 30 hari.
7. Unduhan memeriksa masa akses lalu mengambil objek dari R2 privat.
   URL unduhan tidak permanen dan tidak dapat ditebak.

Kerangka Worker ada di `commerce/template-rab-worker/`. Kerangka ini belum
dideploy dan belum mempunyai kredensial.

## Secret yang diperlukan nanti

Masukkan hanya lewat secret store platform, jangan lewat chat atau repo:

- `MIDTRANS_SERVER_KEY` (membuat transaksi Snap)
- `MIDTRANS_SIGNATURE_SECRET_KEY` (verifikasi webhook)
- `MIDTRANS_CLIENT_KEY` (publik untuk Snap, tetap dikelola sebagai konfigurasi)
- `DOWNLOAD_SIGNING_SECRET`
- binding D1 `DB`
- binding R2 `TEMPLATE_BUCKET`

## Yang masih menunggu

1. Keputusan Jimmy: Cloudflare Workers atau Vercel Pro.
2. Business review Midtrans selesai dan satu transaksi uji DANA production disetujui Jimmy. DANA Active di dashboard adalah sinyal siap, tetapi belum bukti transaksi production berhasil selama business review masih In progress.
3. File template RAB final dari Jimmy untuk diunggah ke R2 privat.
4. Persetujuan perubahan DNS untuk subdomain checkout bila memilih Cloudflare.
