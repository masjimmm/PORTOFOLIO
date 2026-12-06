import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { sendEmailVerification, signOut, type User } from 'firebase/auth';
import { BookmarkPlus, CheckCircle2, LogOut, RefreshCw, Search, Trash2, X } from 'lucide-react';
import { auth } from '../firebase';

export interface SavedSnapshot {
  id: string;
  userId: string;
  calcType: 'OTTV' | 'RTTV' | 'IKE';
  summary: string;
  detail: string;
  displayTime: string;
}

interface AccountModalProps {
  open: boolean;
  user: User | null;
  profession: string;
  snapshots: SavedSnapshot[];
  onClose: () => void;
  onSaveSnapshot: (type: 'OTTV' | 'RTTV' | 'IKE', projectName?: string) => Promise<void>;
  onDeleteSnapshot: (id: string) => Promise<void>;
  onNotify: (title: string, msg: string) => void;
  onRefreshVerification: () => Promise<void>;
}

type SnapshotFilterType = 'ALL' | 'OTTV' | 'RTTV' | 'IKE';

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] || '') + (parts[1]?.[0] || parts[0]?.[1] || '')).toUpperCase() || 'U';
}

function parseSnapshotDetail(detail: string): { projectName: string | null; rest: string } {
  const match = detail.match(/^\[([^\]]+)\]\s*·\s*(.*)$/);
  if (match) {
    return { projectName: match[1].trim(), rest: match[2].trim() };
  }
  return { projectName: null, rest: detail };
}

export const AccountModal: React.FC<AccountModalProps> = ({
  open,
  user,
  profession,
  snapshots,
  onClose,
  onSaveSnapshot,
  onDeleteSnapshot,
  onNotify,
  onRefreshVerification,
}) => {
  const [busyType, setBusyType] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const [projectName, setProjectName] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<SnapshotFilterType>('ALL');

  const filteredSnapshots = useMemo(() => {
    const tokens = searchQuery
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

    return snapshots.filter((snap) => {
      if (typeFilter !== 'ALL' && snap.calcType !== typeFilter) return false;
      if (tokens.length === 0) return true;
      const haystack = `${snap.calcType} ${snap.summary} ${snap.detail} ${snap.displayTime}`.toLowerCase();
      return tokens.every((tok) => haystack.includes(tok));
    });
  }, [snapshots, searchQuery, typeFilter]);

  if (!open || !user) return null;

  const displayName = user.displayName || user.email?.split('@')[0] || 'Pengguna';
  const verified = user.emailVerified;
  const isFiltering = searchQuery.trim().length > 0 || typeFilter !== 'ALL';

  const handleSave = async (type: 'OTTV' | 'RTTV' | 'IKE') => {
    if (!verified) {
      onNotify(
        'Verifikasi Diperlukan',
        'Silakan verifikasi alamat email Anda terlebih dahulu untuk menyimpan riwayat ke cloud.'
      );
      return;
    }
    setBusyType(type);
    try {
      await onSaveSnapshot(type, projectName.trim() || undefined);
    } finally {
      setBusyType(null);
    }
  };

  const handleResendVerification = async () => {
    setResending(true);
    try {
      await sendEmailVerification(user);
      onNotify(
        'Email Verifikasi Terkirim',
        'Periksa kotak masuk atau folder spam Anda lalu klik tautan verifikasi.'
      );
    } catch {
      onNotify(
        'Tunggu Sebentar',
        'Tautan verifikasi baru saja dikirim. Silakan cek email Anda atau coba lagi beberapa menit lagi.'
      );
    } finally {
      setResending(false);
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    onClose();
    onNotify('Berhasil Keluar', `Sesi akun ${displayName} telah ditutup.`);
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      className="no-print fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/45 backdrop-blur-md p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-modal-title"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 10 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        className="w-[95vw] sm:w-full max-w-lg max-h-[88vh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] bg-white/80 dark:bg-[#0F1C16]/90 backdrop-blur-2xl border border-white/80 dark:border-emerald-400/20 shadow-[0_20px_50px_-15px_rgba(15,23,42,0.18)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-[#ECEAE3] dark:border-[#222B26] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-full bg-[#1F5C46] dark:bg-[#34D399] text-white dark:text-[#0B1411] flex items-center justify-center font-mono-data text-sm font-semibold shrink-0">
              {getInitials(displayName)}
            </div>
            <div className="min-w-0">
              <h2
                id="account-modal-title"
                className="font-serif-display text-2xl font-semibold text-[#171B18] dark:text-[#EEF1EF] truncate"
              >
                {displayName}
              </h2>
              <p className="text-xs text-[#647068] dark:text-[#8E9B93] truncate">
                {profession} · {user.email}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup akun"
            className="w-9 h-9 rounded-lg border border-[#DFDDD6] dark:border-[#2A352F] flex items-center justify-center text-[#515C55] dark:text-[#A4B0A9] hover:text-[#171B18] dark:hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          {!verified ? (
            <div className="p-4 rounded-lg bg-[#FDF8EC] dark:bg-[#241E11] border border-[#E9D7AA] dark:border-[#4C3E1E] space-y-2.5">
              <p className="text-xs font-medium text-[#8B6215] dark:text-[#F3CE7B]">
                Email belum diverifikasi
              </p>
              <p className="text-xs text-[#6B5A33] dark:text-[#C9B689] leading-relaxed">
                Klik tautan verifikasi yang telah dikirim ke {user.email} untuk mengaktifkan penyimpanan riwayat kalkulasi lintas perangkat.
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  disabled={resending}
                  onClick={handleResendVerification}
                  className="px-3 py-1.5 rounded-md bg-[#1F5C46] text-white text-xs font-medium hover:bg-[#174836] cursor-pointer disabled:opacity-60"
                >
                  {resending ? 'Mengirim...' : 'Kirim Ulang Email'}
                </button>
                <button
                  type="button"
                  onClick={onRefreshVerification}
                  className="px-3 py-1.5 rounded-md border border-[#D8D5CD] dark:border-[#3A4740] text-xs font-medium text-[#171B18] dark:text-[#EEF1EF] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Muat Ulang Status</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-xs text-[#1F5C46] dark:text-[#6EE7B7]">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Akun terverifikasi · Sinkronisasi cloud aktif lintas perangkat</span>
            </div>
          )}

          {/* Save Active Calculation */}
          <div className="space-y-2.5">
            <p className="text-xs font-medium text-[#515C55] dark:text-[#A4B0A9]">
              Simpan hasil kalkulasi aktif ke cloud
            </p>
            <input
              type="text"
              maxLength={80}
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="Label / nama proyek opsional"
              aria-label="Nama proyek untuk catatan tersimpan"
              className="w-full px-3 py-2 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-xs text-[#171B18] dark:text-[#EEF1EF] focus:outline-none focus:border-[#1F5C46] dark:focus:border-[#34D399]"
            />
            <div className="grid grid-cols-3 gap-2">
              {(['OTTV', 'RTTV', 'IKE'] as const).map((type) => (
                <button
                  key={type}
                  type="button"
                  disabled={busyType !== null}
                  onClick={() => handleSave(type)}
                  className="py-2 px-3 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] hover:border-[#1F5C46] dark:hover:border-[#34D399] text-xs font-medium text-[#171B18] dark:text-[#EEF1EF] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                >
                  <BookmarkPlus className="w-3.5 h-3.5 text-[#1F5C46] dark:text-[#34D399]" />
                  <span>{busyType === type ? '...' : `Simpan ${type}`}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Saved History with Search & Type Filter */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[#515C55] dark:text-[#A4B0A9]">
                Riwayat simulasi tersimpan
              </span>
              <span className="font-mono-data text-[#647068] dark:text-[#8E9B93]">
                {isFiltering
                  ? `${filteredSnapshots.length} dari ${snapshots.length} catatan`
                  : `${snapshots.length} catatan`}
              </span>
            </div>

            {/* Search Bar & Module Filter */}
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-[#737F78] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama proyek, kota, tanggal..."
                  aria-label="Cari riwayat simulasi tersimpan"
                  className="w-full pl-8 pr-8 py-2 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] text-xs text-[#171B18] dark:text-[#EEF1EF] focus:outline-none focus:border-[#1F5C46] dark:focus:border-[#34D399]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Bersihkan pencarian"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#737F78] hover:text-[#171B18] dark:hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-0.5 p-1 rounded-lg bg-[#ECEAE3] dark:bg-[#171E1B] shrink-0">
                {(['ALL', 'OTTV', 'RTTV', 'IKE'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setTypeFilter(tab)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                      typeFilter === tab
                        ? 'bg-white dark:bg-[#141A17] text-[#1F5C46] dark:text-[#34D399] shadow-xs'
                        : 'text-[#515C55] dark:text-[#96A39B] hover:text-[#171B18] dark:hover:text-white'
                    }`}
                  >
                    {tab === 'ALL' ? 'Semua' : tab}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
              {snapshots.length === 0 ? (
                <div className="p-4 rounded-lg border border-dashed border-[#D8D5CD] dark:border-[#2A352F] text-center text-xs text-[#647068] dark:text-[#8E9B93]">
                  Belum ada hasil kalkulasi tersimpan. Gunakan tombol di atas untuk menyimpan nilai OTTV, RTTV, atau IKE aktif.
                </div>
              ) : filteredSnapshots.length === 0 ? (
                <div className="p-4 rounded-lg border border-dashed border-[#D8D5CD] dark:border-[#2A352F] text-center text-xs text-[#647068] dark:text-[#8E9B93] space-y-2">
                  <p>
                    Tidak ada riwayat yang cocok dengan filter
                    {searchQuery.trim() ? ` "${searchQuery.trim()}"` : ''}
                    {typeFilter !== 'ALL' ? ` (${typeFilter})` : ''}.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setTypeFilter('ALL');
                    }}
                    className="px-3 py-1 rounded-md border border-[#D8D5CD] dark:border-[#2A352F] text-[#1F5C46] dark:text-[#34D399] font-medium cursor-pointer"
                  >
                    Reset Filter
                  </button>
                </div>
              ) : (
                filteredSnapshots.map((snap) => {
                  const parsed = parseSnapshotDetail(snap.detail);
                  return (
                    <div
                      key={snap.id}
                      className="p-3 rounded-lg bg-[#F7F6F3] dark:bg-[#0D110F] border border-[#ECEAE3] dark:border-[#222B26] flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        {parsed.projectName && (
                          <p className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF] truncate mb-0.5">
                            {parsed.projectName}
                          </p>
                        )}
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-mono-data font-semibold text-[#1F5C46] dark:text-[#34D399]">
                            {snap.calcType}
                          </span>
                          <span aria-hidden="true" className="text-[#9CA7A0]">
                            ·
                          </span>
                          <span className="font-medium text-[#171B18] dark:text-[#EEF1EF] truncate">
                            {snap.summary}
                          </span>
                        </div>
                        <p className="text-xs text-[#647068] dark:text-[#8E9B93] truncate mt-0.5">
                          {parsed.rest} · {snap.displayTime}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteSnapshot(snap.id)}
                        aria-label="Hapus catatan"
                        className="p-1.5 rounded-md text-[#9E4A2A] dark:text-[#F09A79] hover:bg-[#FDF2EE] dark:hover:bg-[#2C1B16] transition-colors cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Footer Action */}
          <div className="pt-4 border-t border-[#ECEAE3] dark:border-[#222B26] flex items-center justify-end">
            <button
              type="button"
              onClick={handleLogout}
              className="px-4 py-2 rounded-lg border border-[#E7C2B4] dark:border-[#5D3326] text-xs font-medium text-[#9E4A2A] dark:text-[#F09A79] hover:bg-[#FDF2EE] dark:hover:bg-[#2C1B16] inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Keluar Akun</span>
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
};
