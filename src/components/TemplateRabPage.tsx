import React from 'react';
import { Check, FileSpreadsheet, Lock, MessageCircle, ShieldCheck } from 'lucide-react';

interface TemplateRabPageProps {
  isSignedIn: boolean;
  userEmail?: string | null;
  onRequireAuth: () => void;
}

const WHATSAPP_NUMBER = '6288989999677';

export const TemplateRabPage: React.FC<TemplateRabPageProps> = ({
  isSignedIn,
  userEmail,
  onRequireAuth,
}) => {
  const orderText = [
    'Halo Seven Architect, saya ingin memesan Template RAB (Rp30.000/bulan).',
    userEmail ? `Email akun saya: ${userEmail}` : '',
    'Mohon info pembayaran dan aksesnya. Terima kasih.',
  ]
    .filter(Boolean)
    .join('\n');
  const whatsappUrl = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(orderText)}`;

  return (
    <section className="mx-auto w-full max-w-5xl px-4 pb-24 pt-6 sm:px-6 sm:pt-10">
      <div className="overflow-hidden rounded-[28px] border border-emerald-900/10 bg-white/90 shadow-[0_24px_70px_-30px_rgba(6,78,59,0.35)] dark:border-emerald-300/15 dark:bg-[#0F1C16]/92">
        <div className="grid gap-0 md:grid-cols-[1.25fr_0.75fr]">
          <div className="p-6 sm:p-10">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-300">
              Seven Architect
            </p>
            <h1 className="font-serif-display mt-3 text-4xl font-semibold leading-tight text-[#171B18] dark:text-[#EEF1EF] sm:text-5xl">
              Template RAB
            </h1>
            <p className="mt-4 max-w-xl text-left text-sm leading-7 text-[#515C55] dark:text-[#B8C4BC] sm:text-base">
              Format RAB yang rapi untuk membantu menyusun volume, harga satuan,
              dan rekap biaya proyek. Tinggal sesuaikan isi proyekmu.
            </p>

            <ul className="mt-7 space-y-3 text-sm text-[#334139] dark:text-[#D7E2DA]">
              {[
                'Struktur RAB siap isi',
                'Rekap biaya lebih mudah dicek',
                'Cocok untuk proyek rumah dan bangunan kecil',
              ].map((item) => (
                <li key={item} className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-200">
                    <Check className="h-3.5 w-3.5" />
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <div className="mt-8 rounded-2xl bg-emerald-50 p-4 text-sm leading-6 text-emerald-950 dark:bg-emerald-400/10 dark:text-emerald-50">
              <div className="flex gap-3">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0" />
                <p className="text-left">
                  Checkout otomatis sedang disiapkan di layanan terpisah.
                  Untuk saat ini pemesanan dibantu manual lewat WhatsApp.
                  Akses template diberikan setelah pembayaran terverifikasi.
                </p>
              </div>
            </div>
          </div>

          <aside className="flex flex-col justify-between gap-8 bg-[#064E3B] p-6 text-white sm:p-10">
            <div>
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/12">
                <FileSpreadsheet className="h-6 w-6" />
              </div>
              <p className="mt-8 text-sm text-emerald-100/80">Harga</p>
              <p className="mt-1 text-4xl font-bold tracking-tight">
                Rp30.000
                <span className="text-base font-medium text-emerald-100/80">/bulan</span>
              </p>
              <p className="mt-3 text-left text-sm leading-6 text-emerald-50/85">
                Perpanjangan manual. Tidak ada pemotongan otomatis.
              </p>
            </div>

            <div className="space-y-3">
              {isSignedIn ? (
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-white px-5 py-3.5 text-sm font-bold text-[#064E3B] transition hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#064E3B]"
                >
                  <MessageCircle className="h-4 w-4" />
                  Pesan via WhatsApp
                </a>
              ) : (
                <button
                  type="button"
                  onClick={onRequireAuth}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-white px-5 py-3.5 text-sm font-bold text-[#064E3B] transition hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#064E3B]"
                >
                  <Lock className="h-4 w-4" />
                  Masuk untuk Memesan
                </button>
              )}
              <p className="text-center text-xs leading-5 text-emerald-50/75">
                File template tidak dibuka untuk publik.
              </p>
            </div>
          </aside>
        </div>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        {[
          ['1. Masuk akun', 'Gunakan akun Google atau email.'],
          ['2. Pesan', 'Konfirmasi pemesanan lewat WhatsApp.'],
          ['3. Terima akses', 'Akses dibuka setelah pembayaran terverifikasi.'],
        ].map(([title, text]) => (
          <div
            key={title}
            className="rounded-2xl border border-emerald-900/10 bg-white/75 p-5 dark:border-emerald-300/15 dark:bg-[#0F1C16]/80"
          >
            <h2 className="text-sm font-bold text-[#171B18] dark:text-[#EEF1EF]">{title}</h2>
            <p className="mt-2 text-left text-sm leading-6 text-[#647068] dark:text-[#A9BBB1]">{text}</p>
          </div>
        ))}
      </div>
    </section>
  );
};
