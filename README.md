# Jimmy Juan, S.Tr.T., IAI — Portofolio Arsitektur & Green Building Lab

Website portofolio pribadi Jimmy Juan, S.Tr.T., IAI, yang menggabungkan portofolio arsitektur dengan Green Building Lab: kumpulan modul simulasi dan analisis bangunan hijau yang bisa dicoba langsung di browser.

## Isi / Fitur

- **Portofolio arsitektur** — tampilan portofolio dengan galeri foto proyek, galeri sertifikat, dan statistik portofolio.
- **Green Building Lab**, antara lain:
  - Analisis OTTV (selubung bangunan) dengan database material.
  - Embodied carbon, termasuk tampilan 3D dan panel carbon payback.
  - Benchmark IKE, simulasi retrofit, dan proyeksi musiman.
  - Daylight autonomy dan heatmap pencahayaan alami.
  - Kenyamanan termal, simulasi desain pasif, dan ventilasi alami.
  - Shading fasad 3D dan jalur matahari tropis.
  - Potensi solar PV dan analisis iklim tapak (termasuk perbandingan lokasi).
  - Database material dengan perbandingan cepat antar-material.
- **Modul RAB** — simulasi AHSP, kurva S, dan laporan harian, dengan ekspor PDF.
- Ekspor laporan ke PDF dari modul-modul lab.
- Konten dikelola sebagai data terstruktur di `src/data/` (termasuk data SNI dan koordinat kota), dengan integrasi Firebase/Firestore untuk data dinamis dan folder `apps-script/` untuk skrip pendukung Google Apps Script.

## Teknologi

- React + TypeScript, dibangun dengan Vite, Tailwind CSS untuk antarmuka
- Three.js untuk visualisasi 3D, D3 dan Recharts untuk grafik/heatmap
- Leaflet, Google Maps, dan deck.gl untuk peta dan analisis tapak
- Firebase / Firestore, Google Apps Script
- jsPDF untuk ekspor PDF, SheetJS (xlsx) untuk spreadsheet
- Bun sebagai package manager, ESLint untuk linting

## Menjalankan secara lokal

Prasyarat: [Bun](https://bun.sh) (repo ini memakai `bun.lock`).

```bash
bun install
bun run dev      # Vite di port 3000
bun run build    # build produksi
bun run preview  # pratinjau hasil build
bun run lint     # pemeriksaan TypeScript (tsc --noEmit)
```

Siapkan variabel lingkungan sendiri sebelum menjalankan aplikasi. Jangan pernah meng-commit file `.env` yang berisi kredensial.

## Catatan

- Aturan keamanan Firestore ada di `firestore.rules`, dengan spesifikasi keamanan di `security_spec.md`.
- Hasil simulasi bersifat estimasi untuk pembelajaran dan eksplorasi desain, bukan pengganti perhitungan teknis resmi.

## Status

Dalam pengembangan. Terakhir diperbarui Desember 2026.
