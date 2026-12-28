import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Armchair,
  Box,
  Building2,
  Calculator,
  Check,
  Clapperboard,
  BookOpenCheck,
  ClipboardCheck,
  CreditCard,
  Download,
  Droplets,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  Hammer,
  Image,
  Layers,
  LayoutGrid,
  Leaf,
  Lightbulb,
  Lock,
  MessageCircle,
  Microscope,
  PackageCheck,
  PencilRuler,
  ScanLine,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sigma,
  Sofa,
  Wind,
  Wrench,
  Zap,
  type LucideIcon,
} from 'lucide-react';

interface TemplateRabPageProps {
  isSignedIn: boolean;
  userEmail?: string | null;
  onRequireAuth: () => void;
  getIdToken?: () => Promise<string>;
}

type Category =
  | 'Semua'
  | 'Produk Digital'
  | 'Arsitektur'
  | 'DED & Dokumen'
  | '3D & Render'
  | 'Struktur & Sipil'
  | 'MEP & Energi'
  | 'Penelitian & Jurnal';

interface Service {
  name: string;
  category: Exclude<Category, 'Semua'>;
  description: string;
  deliverables: string[];
  icon: LucideIcon;
  featured?: boolean;
}

const WHATSAPP_NUMBER = '6288989999677';

const CATEGORIES: Category[] = [
  'Semua',
  'Produk Digital',
  'Arsitektur',
  'DED & Dokumen',
  '3D & Render',
  'Struktur & Sipil',
  'MEP & Energi',
  'Penelitian & Jurnal',
];

const SERVICES: Service[] = [
  {
    name: 'Template RAB',
    category: 'Produk Digital',
    description: 'Format RAB rapi untuk menyusun volume, harga satuan, dan rekap biaya proyek.',
    deliverables: ['Struktur RAB siap isi', 'Rekap biaya mudah dicek', 'Untuk rumah & bangunan kecil'],
    icon: FileSpreadsheet,
    featured: true,
  },
  {
    name: 'Konsep & Desain Bangunan',
    category: 'Arsitektur',
    description: 'Konsep awal bangunan sesuai kebutuhan, lahan, dan arah gaya yang diinginkan.',
    deliverables: ['Konsep desain', 'Sketsa massa & ruang', 'Arah material dan fasad'],
    icon: PencilRuler,
  },
  {
    name: 'Denah & Tata Ruang',
    category: 'Arsitektur',
    description: 'Penataan ruang yang nyaman, efisien, dan sesuai aktivitas penghuni atau pengguna.',
    deliverables: ['Denah lantai', 'Zonasi ruang', 'Sirkulasi dan bukaan'],
    icon: LayoutGrid,
  },
  {
    name: 'Desain Fasad',
    category: 'Arsitektur',
    description: 'Tampilan depan bangunan yang proporsional, bersih, dan sesuai karakter proyek.',
    deliverables: ['Konsep fasad', 'Komposisi material', 'Detail elemen tampak'],
    icon: Building2,
  },
  {
    name: 'Desain Interior',
    category: 'Arsitektur',
    description: 'Rancangan interior untuk rumah, kantor, ruko, dan ruang komersial.',
    deliverables: ['Layout interior', 'Konsep material & warna', 'Detail furnitur tetap'],
    icon: Sofa,
  },
  {
    name: 'Desain Renovasi',
    category: 'Arsitektur',
    description: 'Pengembangan bangunan lama agar fungsi, tampilan, dan kenyamanannya meningkat.',
    deliverables: ['Analisis kondisi awal', 'Usulan perubahan ruang', 'Gambar renovasi'],
    icon: Hammer,
  },
  {
    name: 'DED / Gambar Kerja',
    category: 'DED & Dokumen',
    description: 'Gambar teknis lengkap sebagai acuan pelaksanaan pembangunan di lapangan.',
    deliverables: ['Denah, tampak & potongan', 'Detail arsitektur', 'Gambar siap pelaksanaan'],
    icon: FileCheck2,
  },
  {
    name: 'Penyusunan RAB',
    category: 'DED & Dokumen',
    description: 'Perhitungan volume dan estimasi biaya berdasarkan gambar serta lingkup pekerjaan.',
    deliverables: ['Volume pekerjaan', 'Analisa harga satuan', 'Rekap anggaran biaya'],
    icon: Calculator,
  },
  {
    name: 'Penyusunan RKS',
    category: 'DED & Dokumen',
    description: 'Dokumen syarat teknis dan spesifikasi pekerjaan untuk pelaksanaan proyek.',
    deliverables: ['Syarat umum & teknis', 'Spesifikasi material', 'Ketentuan pelaksanaan'],
    icon: FileText,
  },
  {
    name: 'Paket DED + RAB + RKS',
    category: 'DED & Dokumen',
    description: 'Paket dokumen proyek terpadu dari gambar kerja sampai biaya dan spesifikasi.',
    deliverables: ['DED / gambar kerja', 'RAB proyek', 'RKS dan spesifikasi'],
    icon: PackageCheck,
  },
  {
    name: '3D Modeling',
    category: '3D & Render',
    description: 'Model tiga dimensi bangunan atau interior untuk pengembangan desain.',
    deliverables: ['Model 3D eksterior/interior', 'Penyesuaian desain', 'File model sesuai kesepakatan'],
    icon: Box,
  },
  {
    name: 'Render Eksterior',
    category: '3D & Render',
    description: 'Visualisasi tampak luar bangunan dengan material, cahaya, dan lingkungan.',
    deliverables: ['Render sudut utama', 'Material dan pencahayaan', 'Gambar presentasi'],
    icon: Image,
  },
  {
    name: 'Render Interior',
    category: '3D & Render',
    description: 'Visualisasi ruang dalam untuk melihat suasana, material, dan furnitur.',
    deliverables: ['Render ruang terpilih', 'Material dan dekorasi', 'Gambar presentasi'],
    icon: Armchair,
  },
  {
    name: 'Animasi & Walkthrough',
    category: '3D & Render',
    description: 'Video pergerakan kamera untuk presentasi desain bangunan atau interior.',
    deliverables: ['Video walkthrough', 'Urutan ruang/bangunan', 'Format siap presentasi'],
    icon: Clapperboard,
  },
  {
    name: 'Perhitungan Struktur',
    category: 'Struktur & Sipil',
    description: 'Analisis dan perencanaan struktur bangunan sesuai fungsi dan bentang proyek.',
    deliverables: ['Model & analisis struktur', 'Dimensi elemen utama', 'Rekomendasi penulangan'],
    icon: Sigma,
  },
  {
    name: 'Pondasi & Sloof',
    category: 'Struktur & Sipil',
    description: 'Perencanaan pondasi dan sloof berdasarkan beban bangunan dan kondisi tanah.',
    deliverables: ['Jenis & dimensi pondasi', 'Detail sloof', 'Gambar penulangan'],
    icon: Layers,
  },
  {
    name: 'Kolom, Balok, Pelat & Tangga',
    category: 'Struktur & Sipil',
    description: 'Perhitungan dan detail elemen struktur beton bertulang untuk gambar kerja.',
    deliverables: ['Dimensi elemen struktur', 'Detail tulangan', 'Gambar struktur'],
    icon: Building2,
  },
  {
    name: 'Drainase & Pekerjaan Sipil',
    category: 'Struktur & Sipil',
    description: 'Perencanaan saluran, kemiringan, dan elemen sipil pendukung kawasan/bangunan.',
    deliverables: ['Jalur drainase', 'Dimensi saluran', 'Detail pekerjaan sipil'],
    icon: Droplets,
  },
  {
    name: 'Plumbing & Sanitasi',
    category: 'MEP & Energi',
    description: 'Perencanaan air bersih, air kotor, vent, dan titik sanitasi bangunan.',
    deliverables: ['Denah plumbing', 'Diagram pipa', 'Detail titik sanitasi'],
    icon: Wrench,
  },
  {
    name: 'Elektrikal & Lighting',
    category: 'MEP & Energi',
    description: 'Titik lampu, sakelar, stop kontak, dan jalur instalasi listrik bangunan.',
    deliverables: ['Denah titik lampu', 'Sakelar & stop kontak', 'Jalur dan grup beban'],
    icon: Zap,
  },
  {
    name: 'AC & HVAC',
    category: 'MEP & Energi',
    description: 'Penempatan AC, kebutuhan kapasitas, dan perencanaan kenyamanan termal ruang.',
    deliverables: ['Titik indoor/outdoor', 'Estimasi kapasitas', 'Jalur pipa dan drainase'],
    icon: Wind,
  },
  {
    name: 'OTTV, RTTV & IKE',
    category: 'MEP & Energi',
    description: 'Perhitungan selubung bangunan dan intensitas konsumsi energi untuk desain hemat energi.',
    deliverables: ['Nilai OTTV/RTTV', 'Analisis IKE', 'Rekomendasi perbaikan'],
    icon: Leaf,
  },
  {
    name: 'As-Built Drawing',
    category: 'Arsitektur',
    description: 'Penggambaran kondisi bangunan terbangun sebagai dokumen acuan pemilik.',
    deliverables: ['Denah kondisi terbangun', 'Tampak dan potongan', 'Dokumen gambar akhir'],
    icon: ScanLine,
  },
  {
    name: 'Pendampingan Teknis',
    category: 'Arsitektur',
    description: 'Konsultasi dan pendampingan teknis selama perencanaan atau pelaksanaan proyek.',
    deliverables: ['Review gambar/dokumen', 'Masukan teknis', 'Koordinasi kebutuhan proyek'],
    icon: ClipboardCheck,
  },
  {
    name: 'Pendampingan Penelitian',
    category: 'Penelitian & Jurnal',
    description: 'Pendampingan menyusun arah penelitian agar topik, rumusan masalah, dan tujuan selaras.',
    deliverables: ['Pemetaan topik & masalah', 'Kerangka penelitian', 'Rencana tahapan kerja'],
    icon: Microscope,
  },
  {
    name: 'Proposal & Metodologi',
    category: 'Penelitian & Jurnal',
    description: 'Penyusunan dan penyuntingan proposal serta metode penelitian yang runtut dan terukur.',
    deliverables: ['Latar belakang & tujuan', 'Metode dan variabel', 'Instrumen dan tahapan analisis'],
    icon: FileText,
  },
  {
    name: 'Pengolahan & Analisis Data',
    category: 'Penelitian & Jurnal',
    description: 'Pengolahan data penelitian dan penyajian hasil analisis sesuai kebutuhan naskah.',
    deliverables: ['Tabulasi dan grafik', 'Analisis hasil', 'Interpretasi temuan'],
    icon: Calculator,
  },
  {
    name: 'Pembuatan Naskah Jurnal / Paper',
    category: 'Penelitian & Jurnal',
    description: 'Pendampingan menyusun naskah jurnal atau paper dari hasil penelitian yang tersedia.',
    deliverables: ['Struktur artikel ilmiah', 'Abstrak dan pembahasan', 'Kesimpulan dan rekomendasi'],
    icon: BookOpenCheck,
  },
  {
    name: 'Penyuntingan Jurnal / Paper',
    category: 'Penelitian & Jurnal',
    description: 'Perbaikan bahasa, alur, format, tabel, gambar, dan sitasi agar naskah lebih rapi.',
    deliverables: ['Editing bahasa & struktur', 'Format tabel dan gambar', 'Kerapian sitasi'],
    icon: PencilRuler,
  },
  {
    name: 'Persiapan Submit Jurnal',
    category: 'Penelitian & Jurnal',
    description: 'Penyesuaian naskah dengan template dan ketentuan jurnal tujuan sebelum pengiriman.',
    deliverables: ['Cek template jurnal', 'Kelengkapan berkas submit', 'Penyesuaian format akhir'],
    icon: ClipboardCheck,
  },
];

const whatsappUrl = (text: string) =>
  `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;

const CHECKOUT_API_URL =
  'https://seven-architect-template-rab.seven-architect.workers.dev';

interface CheckoutState {
  ready: boolean;
  checking: boolean;
  accessActive: boolean;
  downloadUrl: string | null;
  accessUntil: string | null;
  message: string;
}

export const TemplateRabPage: React.FC<TemplateRabPageProps> = ({
  isSignedIn,
  userEmail,
  onRequireAuth,
  getIdToken,
}) => {
  const [category, setCategory] = useState<Category>('Semua');
  const [query, setQuery] = useState('');
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkout, setCheckout] = useState<CheckoutState>({
    ready: false,
    checking: true,
    accessActive: false,
    downloadUrl: null,
    accessUntil: null,
    message: 'Memeriksa checkout otomatis...',
  });

  const refreshCheckout = useCallback(async () => {
    try {
      const healthResponse = await fetch(`${CHECKOUT_API_URL}/health`, {
        headers: { accept: 'application/json' },
      });
      const health = (await healthResponse.json().catch(() => null)) as {
        checkout_enabled?: boolean;
      } | null;
      const ready = Boolean(healthResponse.ok && health?.checkout_enabled);

      if (!isSignedIn || !getIdToken) {
        setCheckout({
          ready,
          checking: false,
          accessActive: false,
          downloadUrl: null,
          accessUntil: null,
          message: ready
            ? 'Bayar otomatis via Midtrans (DANA). Akses aktif setelah pembayaran terverifikasi.'
            : 'Checkout otomatis menunggu aktivasi Midtrans. Pemesanan sementara lewat WhatsApp.',
        });
        return;
      }

      const token = await getIdToken();
      const params = new URLSearchParams(window.location.search);
      const returnedOrderId = params.get('order_id');
      const endpoint = returnedOrderId
        ? `${CHECKOUT_API_URL}/orders/${encodeURIComponent(returnedOrderId)}`
        : `${CHECKOUT_API_URL}/access`;
      const accessResponse = await fetch(endpoint, {
        headers: { accept: 'application/json', authorization: `Bearer ${token}` },
      });
      const access = (await accessResponse.json().catch(() => null)) as {
        access_active?: boolean;
        download_url?: string | null;
        access_until?: string | null;
        status?: string;
      } | null;
      const accessActive = Boolean(accessResponse.ok && access?.access_active);
      setCheckout({
        ready,
        checking: false,
        accessActive,
        downloadUrl: accessActive ? access?.download_url || null : null,
        accessUntil: access?.access_until || null,
        message: accessActive
          ? 'Pembayaran terverifikasi. Template siap diunduh.'
          : returnedOrderId && access?.status === 'pending'
            ? 'Pembayaran masih menunggu verifikasi Midtrans. Muat ulang halaman ini sebentar lagi.'
            : ready
              ? 'Bayar otomatis via Midtrans (DANA). Akses aktif setelah pembayaran terverifikasi.'
              : 'Checkout otomatis menunggu aktivasi Midtrans. Pemesanan sementara lewat WhatsApp.',
      });
    } catch {
      setCheckout({
        ready: false,
        checking: false,
        accessActive: false,
        downloadUrl: null,
        accessUntil: null,
        message: 'Checkout otomatis belum bisa diperiksa. Pemesanan sementara lewat WhatsApp.',
      });
    }
  }, [getIdToken, isSignedIn]);

  useEffect(() => {
    void refreshCheckout();
  }, [refreshCheckout]);

  const startCheckout = useCallback(async () => {
    if (!isSignedIn || !getIdToken) {
      onRequireAuth();
      return;
    }
    if (checkout.accessActive && checkout.downloadUrl) {
      window.location.href = checkout.downloadUrl;
      return;
    }
    if (!checkout.ready || checkoutLoading) return;
    setCheckoutLoading(true);
    try {
      const token = await getIdToken();
      const response = await fetch(`${CHECKOUT_API_URL}/checkout`, {
        method: 'POST',
        headers: {
          accept: 'application/json',
          authorization: `Bearer ${token}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ product: 'template-rab' }),
      });
      const result = (await response.json().catch(() => null)) as {
        redirect_url?: string;
        download_url?: string;
        error?: string;
      } | null;
      if (response.ok && result?.redirect_url) {
        window.location.href = result.redirect_url;
        return;
      }
      if (response.ok && result?.download_url) {
        window.location.href = result.download_url;
        return;
      }
      setCheckout((current) => ({
        ...current,
        message:
          result?.error ||
          'Checkout Midtrans belum berhasil dibuat. Coba lagi atau pesan lewat WhatsApp.',
      }));
    } catch {
      setCheckout((current) => ({
        ...current,
        message: 'Checkout Midtrans belum bisa dihubungi. Coba lagi atau pesan lewat WhatsApp.',
      }));
    } finally {
      setCheckoutLoading(false);
    }
  }, [checkout.accessActive, checkout.downloadUrl, checkout.ready, checkoutLoading, getIdToken, isSignedIn, onRequireAuth]);

  const visibleServices = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return SERVICES.filter((service) => {
      const categoryMatches = category === 'Semua' || service.category === category;
      const keywordMatches =
        !keyword ||
        [service.name, service.category, service.description, ...service.deliverables]
          .join(' ')
          .toLowerCase()
          .includes(keyword);
      return categoryMatches && keywordMatches;
    });
  }, [category, query]);

  const templateOrderUrl = whatsappUrl(
    [
      'Halo Seven Architect, saya ingin memesan Template RAB (Rp30.000/bulan).',
      userEmail ? `Email akun saya: ${userEmail}` : '',
      'Mohon info pembayaran dan aksesnya. Terima kasih.',
    ]
      .filter(Boolean)
      .join('\n'),
  );

  return (
    <section className="mx-auto w-full max-w-7xl px-4 pb-24 pt-6 sm:px-6 sm:pt-10">
      <div className="overflow-hidden rounded-[28px] border border-emerald-900/10 bg-white/90 shadow-[0_24px_70px_-30px_rgba(6,78,59,0.35)] dark:border-emerald-300/15 dark:bg-[#0F1C16]/92">
        <div className="grid gap-0 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="p-6 sm:p-10">
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-300">
              <ShoppingBag className="h-4 w-4" />
              Seven Architect Store
            </p>
            <h1 className="font-serif-display mt-3 text-4xl font-semibold leading-tight text-[#171B18] dark:text-[#EEF1EF] sm:text-5xl">
              Jasa Arsitektur & Sipil
            </h1>
            <p className="mt-4 max-w-2xl text-left text-sm leading-7 text-[#515C55] dark:text-[#B8C4BC] sm:text-base">
              Desain, DED, RAB, RKS, 3D, render, struktur, MEP, energi, penelitian,
              dan jurnal dalam satu tempat. Pilih layanan, konsultasikan kebutuhan,
              lalu terima penawaran sesuai lingkup pekerjaan.
            </p>

            <div className="mt-7 flex flex-wrap gap-2 text-xs font-semibold text-emerald-900 dark:text-emerald-100">
              {['Arsitektur', 'DED · RAB · RKS', '3D & Render', 'Struktur', 'MEP & Energi', 'Penelitian & Jurnal'].map(
                (item) => (
                  <span
                    key={item}
                    className="rounded-full bg-emerald-50 px-3 py-1.5 dark:bg-emerald-400/10"
                  >
                    {item}
                  </span>
                ),
              )}
            </div>
          </div>

          <aside className="flex flex-col justify-between gap-8 bg-[#064E3B] p-6 text-white sm:p-10">
            <div>
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/12">
                <FileSpreadsheet className="h-6 w-6" />
              </div>
              <p className="mt-8 text-sm text-emerald-100/80">Produk digital unggulan</p>
              <h2 className="mt-1 text-2xl font-bold">Template RAB</h2>
              <p className="mt-3 text-4xl font-bold tracking-tight">
                Rp30.000
                <span className="text-base font-medium text-emerald-100/80">/bulan</span>
              </p>
              <p className="mt-3 text-left text-sm leading-6 text-emerald-50/85">
                Perpanjangan manual. Akses diberikan setelah pembayaran terverifikasi.
              </p>
            </div>

            <div className="space-y-3">
              {!isSignedIn ? (
                <button
                  type="button"
                  onClick={onRequireAuth}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-white px-5 py-3.5 text-sm font-bold text-[#064E3B] transition hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#064E3B]"
                >
                  <Lock className="h-4 w-4" />
                  Masuk untuk Memesan
                </button>
              ) : checkout.accessActive && checkout.downloadUrl ? (
                <a
                  href={checkout.downloadUrl}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-white px-5 py-3.5 text-sm font-bold text-[#064E3B] transition hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#064E3B]"
                >
                  <Download className="h-4 w-4" />
                  Unduh Template RAB
                </a>
              ) : checkout.ready ? (
                <button
                  type="button"
                  onClick={() => void startCheckout()}
                  disabled={checkoutLoading}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-white px-5 py-3.5 text-sm font-bold text-[#064E3B] transition hover:bg-emerald-50 disabled:cursor-wait disabled:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#064E3B]"
                >
                  <CreditCard className="h-4 w-4" />
                  {checkoutLoading ? 'Membuka Midtrans...' : 'Bayar via Midtrans'}
                </button>
              ) : (
                <a
                  href={templateOrderUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-white px-5 py-3.5 text-sm font-bold text-[#064E3B] transition hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#064E3B]"
                >
                  <MessageCircle className="h-4 w-4" />
                  Pesan Template RAB
                </a>
              )}
              <p className="text-center text-xs leading-5 text-emerald-50/75">
                {checkout.checking ? 'Memeriksa checkout otomatis...' : checkout.message}
              </p>
            </div>
          </aside>
        </div>
      </div>

      <div className="mt-8 rounded-[24px] border border-emerald-900/10 bg-white/80 p-4 dark:border-emerald-300/15 dark:bg-[#0F1C16]/85 sm:p-5">
        <label className="relative block">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#647068] dark:text-[#A9BBB1]" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Cari jasa: DED, render, struktur..."
            className="w-full rounded-2xl border border-emerald-900/10 bg-white py-3.5 pl-11 pr-4 text-sm text-[#171B18] outline-none transition placeholder:text-[#8A968E] focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 dark:border-emerald-300/15 dark:bg-[#13231B] dark:text-[#EEF1EF]"
          />
        </label>

        <div className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
          {CATEGORIES.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setCategory(item)}
              className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold transition ${
                category === item
                  ? 'bg-[#064E3B] text-white dark:bg-emerald-400 dark:text-[#041A12]'
                  : 'bg-emerald-50 text-emerald-900 hover:bg-emerald-100 dark:bg-emerald-400/10 dark:text-emerald-100 dark:hover:bg-emerald-400/20'
              }`}
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-6 flex items-end justify-between gap-4">
        <div>
          <h2 className="font-serif-display text-3xl font-semibold text-[#171B18] dark:text-[#EEF1EF]">
            Katalog Layanan
          </h2>
          <p className="mt-1 text-left text-sm text-[#647068] dark:text-[#A9BBB1]">
            {visibleServices.length} layanan tersedia
          </p>
        </div>
        <p className="hidden max-w-xs text-right text-xs leading-5 text-[#647068] dark:text-[#A9BBB1] sm:block">
          Harga jasa mengikuti luas, kompleksitas, dan target waktu pengerjaan.
        </p>
      </div>

      {visibleServices.length > 0 ? (
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visibleServices.map((service) => {
            const Icon = service.icon;
            const isTemplate = service.featured;
            const consultUrl = whatsappUrl(
              `Halo Seven Architect, saya ingin konsultasi dan meminta penawaran untuk jasa ${service.name}. Mohon info kebutuhan data, estimasi biaya, dan waktu pengerjaannya. Terima kasih.`,
            );

            return (
              <article
                key={service.name}
                className="flex min-w-0 flex-col rounded-[24px] border border-emerald-900/10 bg-white/90 p-5 shadow-[0_18px_45px_-32px_rgba(6,78,59,0.45)] dark:border-emerald-300/15 dark:bg-[#0F1C16]/90"
              >
                <div className="flex items-start justify-between gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-200">
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-200">
                    {service.category}
                  </span>
                </div>

                <h3 className="mt-4 text-lg font-bold leading-snug text-[#171B18] dark:text-[#EEF1EF]">
                  {service.name}
                </h3>
                <p className="mt-2 text-left text-sm leading-6 text-[#515C55] dark:text-[#B8C4BC]">
                  {service.description}
                </p>

                <ul className="mt-4 space-y-2 text-sm text-[#334139] dark:text-[#D7E2DA]">
                  {service.deliverables.map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-300" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>

                <div className="mt-auto pt-6">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#647068] dark:text-[#A9BBB1]">
                    {isTemplate ? 'Harga' : 'Biaya'}
                  </p>
                  <p className="mt-1 text-xl font-bold text-[#064E3B] dark:text-emerald-300">
                    {isTemplate ? (
                      <>
                        Rp30.000
                        <span className="text-sm font-medium text-[#647068] dark:text-[#A9BBB1]">
                          /bulan
                        </span>
                      </>
                    ) : (
                      'Minta penawaran'
                    )}
                  </p>

                  {isTemplate && !isSignedIn ? (
                    <button
                      type="button"
                      onClick={onRequireAuth}
                      className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#064E3B] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#047857] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2 dark:bg-emerald-400 dark:text-[#041A12] dark:hover:bg-emerald-300"
                    >
                      <Lock className="h-4 w-4" />
                      Masuk untuk Memesan
                    </button>
                  ) : isTemplate && checkout.accessActive && checkout.downloadUrl ? (
                    <a
                      href={checkout.downloadUrl}
                      className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#064E3B] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#047857] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2 dark:bg-emerald-400 dark:text-[#041A12] dark:hover:bg-emerald-300"
                    >
                      <Download className="h-4 w-4" />
                      Unduh Template
                    </a>
                  ) : isTemplate && checkout.ready ? (
                    <button
                      type="button"
                      onClick={() => void startCheckout()}
                      disabled={checkoutLoading}
                      className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#064E3B] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#047857] disabled:cursor-wait disabled:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2 dark:bg-emerald-400 dark:text-[#041A12] dark:hover:bg-emerald-300"
                    >
                      <CreditCard className="h-4 w-4" />
                      {checkoutLoading ? 'Membuka Midtrans...' : 'Bayar via Midtrans'}
                    </button>
                  ) : (
                    <a
                      href={isTemplate ? templateOrderUrl : consultUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#064E3B] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#047857] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2 dark:bg-emerald-400 dark:text-[#041A12] dark:hover:bg-emerald-300"
                    >
                      <MessageCircle className="h-4 w-4" />
                      {isTemplate ? 'Pesan Sekarang' : 'Konsultasi & Penawaran'}
                    </a>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="mt-5 rounded-[24px] border border-dashed border-emerald-900/20 bg-white/70 p-8 text-center dark:border-emerald-300/20 dark:bg-[#0F1C16]/70">
          <p className="font-bold text-[#171B18] dark:text-[#EEF1EF]">Layanan tidak ditemukan</p>
          <p className="mt-2 text-sm text-[#647068] dark:text-[#A9BBB1]">
            Coba kata kunci lain atau pilih kategori Semua.
          </p>
        </div>
      )}

      <div className="mt-8 grid gap-3 md:grid-cols-3">
        {[
          ['1. Pilih layanan', 'Cari jasa yang sesuai kebutuhan proyek.'],
          ['2. Konsultasi', 'Kirim lokasi, luas, gambar, dan target waktu.'],
          ['3. Terima penawaran', 'Biaya dan hasil kerja disepakati sebelum mulai.'],
        ].map(([title, text]) => (
          <div
            key={title}
            className="rounded-2xl border border-emerald-900/10 bg-white/75 p-5 dark:border-emerald-300/15 dark:bg-[#0F1C16]/80"
          >
            <h2 className="text-sm font-bold text-[#171B18] dark:text-[#EEF1EF]">{title}</h2>
            <p className="mt-2 text-left text-sm leading-6 text-[#647068] dark:text-[#A9BBB1]">
              {text}
            </p>
          </div>
        ))}
      </div>

      <div className="mt-6 flex gap-3 rounded-2xl bg-emerald-50 p-5 text-sm leading-6 text-emerald-950 dark:bg-emerald-400/10 dark:text-emerald-50">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0" />
        <p className="text-left">
          Setiap proyek memiliki kebutuhan berbeda. Penawaran diberikan setelah lingkup
          pekerjaan, data awal, hasil yang diminta, dan jadwal pengerjaan jelas.
        </p>
      </div>
    </section>
  );
};
