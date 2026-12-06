import React, { useMemo } from 'react';
import {
  Activity,
  BookmarkPlus,
  CheckCircle2,
  FolderKanban,
  LogIn,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type { SavedSnapshot } from './AccountModal';
import {
  BTU_H_FT2_PER_W_M2,
  getUnitLabels,
  toDisplayFlux,
  type UnitSystem,
} from '../utils/units';

interface PortfolioStatsPanelProps {
  snapshots: SavedSnapshot[];
  unitSystem: UnitSystem;
  isSignedIn: boolean;
  onOpenSnapshots: () => void;
  onQuickSave?: () => void;
}

/**
 * Extracts a canonical heat-flux value in W/m² from a saved snapshot summary
 * (handles both metric "W/m²" and imperial "BTU/h·ft²" formatted snapshots).
 */
function parseFluxWm2(summary: string): number | null {
  const numMatch = summary.match(/(-?\d+(?:[.,]\d+)?)/);
  if (!numMatch) return null;
  const raw = Number(numMatch[1].replace(',', '.'));
  if (!Number.isFinite(raw) || raw < 0) return null;

  const isImperial = /btu/i.test(summary);
  return isImperial ? raw / BTU_H_FT2_PER_W_M2 : raw;
}

function isSnapshotPassing(snap: SavedSnapshot, valueWm2: number): boolean {
  const detailLower = snap.detail.toLowerCase();
  if (detailLower.includes('lulus')) return true;
  if (detailLower.includes('melebihi')) return false;
  return valueWm2 <= 35;
}

const MiniSparkline: React.FC<{ values: number[]; color: string }> = ({ values, color }) => {
  if (values.length < 2) return null;
  const w = 72;
  const h = 24;
  const pad = 2.5;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(1, max - min);

  const pts = values.map((v, idx) => {
    const x = pad + (idx / (values.length - 1)) * (w - pad * 2);
    const y = h - pad - ((v - min) / span) * (h - pad * 2);
    return { x, y };
  });

  const pathD = pts
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(' ');
  const last = pts[pts.length - 1];

  return (
    <svg
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      aria-hidden="true"
      className="shrink-0 overflow-visible"
    >
      <path
        d={pathD}
        fill="none"
        stroke={color}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={last.x} cy={last.y} r="2.5" fill={color} />
    </svg>
  );
};

export const PortfolioStatsPanel: React.FC<PortfolioStatsPanelProps> = ({
  snapshots,
  unitSystem,
  isSignedIn,
  onOpenSnapshots,
  onQuickSave,
}) => {
  const lbl = getUnitLabels(unitSystem);
  const fluxDec = unitSystem === 'metric' ? 1 : 2;
  const sniLimitDisp = toDisplayFlux(35, unitSystem).toFixed(fluxDec);

  const stats = useMemo(() => {
    // Firestore snapshots arrive ordered newest-first; reverse for chronological sparkline trend
    const ottvEntries: { val: number; pass: boolean }[] = [];
    const rttvEntries: { val: number; pass: boolean }[] = [];
    let ikeCount = 0;

    for (const snap of snapshots) {
      if (snap.calcType === 'OTTV') {
        const val = parseFluxWm2(snap.summary);
        if (val !== null) {
          ottvEntries.push({ val, pass: isSnapshotPassing(snap, val) });
        }
      } else if (snap.calcType === 'RTTV') {
        const val = parseFluxWm2(snap.summary);
        if (val !== null) {
          rttvEntries.push({ val, pass: isSnapshotPassing(snap, val) });
        }
      } else if (snap.calcType === 'IKE') {
        ikeCount += 1;
      }
    }

    const summarize = (entries: { val: number; pass: boolean }[]) => {
      if (entries.length === 0) {
        return {
          count: 0,
          avg: null as number | null,
          best: null as number | null,
          latest: null as number | null,
          deltaVsPrev: null as number | null,
          passCount: 0,
          series: [] as number[],
        };
      }
      const avg = entries.reduce((s, e) => s + e.val, 0) / entries.length;
      const best = Math.min(...entries.map((e) => e.val));
      const latest = entries[0].val;
      const prev = entries.length >= 2 ? entries[1].val : null;
      const deltaVsPrev = prev !== null ? latest - prev : null;
      const passCount = entries.filter((e) => e.pass).length;
      // Oldest -> newest (max last 10 points)
      const series = entries
        .slice(0, 10)
        .reverse()
        .map((e) => e.val);

      return { count: entries.length, avg, best, latest, deltaVsPrev, passCount, series };
    };

    const ottv = summarize(ottvEntries);
    const rttv = summarize(rttvEntries);
    const envelopeTotal = ottv.count + rttv.count;
    const envelopePass = ottv.passCount + rttv.passCount;
    const compliancePct =
      envelopeTotal > 0 ? Math.round((envelopePass / envelopeTotal) * 100) : null;

    return {
      ottv,
      rttv,
      ikeCount,
      totalSnapshots: snapshots.length,
      envelopeTotal,
      envelopePass,
      compliancePct,
      latestTimestamp: snapshots[0]?.displayTime || null,
    };
  }, [snapshots]);

  const formatDelta = (deltaWm2: number | null) => {
    if (deltaWm2 === null) return null;
    const disp = toDisplayFlux(Math.abs(deltaWm2), unitSystem).toFixed(fluxDec);
    const improved = deltaWm2 <= 0;
    return {
      improved,
      text: `${deltaWm2 > 0 ? '+' : '−'}${disp} ${lbl.flux} vs sebelumnya`,
    };
  };

  const ottvDelta = formatDelta(stats.ottv.deltaVsPrev);
  const rttvDelta = formatDelta(stats.rttv.deltaVsPrev);

  return (
    <section
      aria-label="Ringkasan efisiensi portofolio dari snapshot tersimpan"
      className="rounded-xl border border-[#DFDDD6] dark:border-[#242D28] bg-white dark:bg-[#141A17] overflow-hidden"
    >
      {/* Subtle Top Strip */}
      <div className="px-5 py-3 border-b border-[#ECEAE3] dark:border-[#222B26] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-medium text-[#171B18] dark:text-[#EEF1EF]">
          <Activity className="w-4 h-4 text-[#1F5C46] dark:text-[#34D399] shrink-0" />
          <span>Ringkasan Tren Efisiensi Portofolio</span>
          <span className="text-[#647068] dark:text-[#8E9B93] font-normal">
            · Agregasi seluruh snapshot tersimpan · batas SNI ≤ {sniLimitDisp} {lbl.flux}
          </span>
        </div>

        <div className="no-print flex items-center gap-2">
          {isSignedIn ? (
            <>
              {stats.totalSnapshots === 0 && onQuickSave && (
                <button
                  type="button"
                  onClick={onQuickSave}
                  className="px-3 py-1.5 rounded-lg bg-[#1F5C46] hover:bg-[#174836] dark:bg-[#34D399] dark:hover:bg-[#10B981] text-white dark:text-[#0B1411] text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  <span>Simpan Snapshot Pertama</span>
                </button>
              )}
              <button
                type="button"
                onClick={onOpenSnapshots}
                className="px-3 py-1.5 rounded-lg border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F6F3] dark:bg-[#0D110F] hover:border-[#1F5C46] dark:hover:border-[#34D399] text-[11px] font-medium text-[#171B18] dark:text-[#EEF1EF] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
              >
                <FolderKanban className="w-3.5 h-3.5 text-[#1F5C46] dark:text-[#34D399]" />
                <span>Riwayat Snapshot · {stats.totalSnapshots}</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onOpenSnapshots}
              className="px-3 py-1.5 rounded-lg border border-[#1F5C46]/40 dark:border-[#34D399]/40 bg-[#EDF6F2] dark:bg-[#152821] hover:border-[#1F5C46] dark:hover:border-[#34D399] text-[11px] font-medium text-[#1F5C46] dark:text-[#6EE7B7] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Masuk untuk Lacak Portofolio</span>
            </button>
          )}
        </div>
      </div>

      {/* 4-Column Hairline KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#ECEAE3] dark:divide-[#202924]">
        {/* Metric 1: Portfolio Avg OTTV */}
        <div className="p-4 sm:px-5 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px] text-[#647068] dark:text-[#8E9B93]">
            <span>Rata-rata OTTV Tersimpan</span>
            <span className="font-mono-data">{stats.ottv.count} data</span>
          </div>

          <div className="flex items-end justify-between gap-3">
            <div>
              {stats.ottv.avg !== null ? (
                <p
                  className={`font-mono-data text-2xl font-semibold tabular-nums leading-tight ${
                    stats.ottv.avg <= 35
                      ? 'text-[#1F5C46] dark:text-[#34D399]'
                      : 'text-[#9E4A2A] dark:text-[#F09A79]'
                  }`}
                >
                  {toDisplayFlux(stats.ottv.avg, unitSystem).toFixed(fluxDec)}{' '}
                  <span className="text-xs font-normal text-[#647068] dark:text-[#8E9B93]">
                    {lbl.flux}
                  </span>
                </p>
              ) : (
                <p className="font-mono-data text-2xl font-semibold text-[#A0AAA4] dark:text-[#4D5A53]">
                  —
                </p>
              )}
            </div>
            <MiniSparkline
              values={stats.ottv.series}
              color={stats.ottv.avg !== null && stats.ottv.avg > 35 ? '#9E4A2A' : '#1F5C46'}
            />
          </div>

          <div className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
            {ottvDelta ? (
              <span
                className={`inline-flex items-center gap-1 font-mono-data ${
                  ottvDelta.improved
                    ? 'text-[#1F5C46] dark:text-[#6EE7B7]'
                    : 'text-[#9E4A2A] dark:text-[#F09A79]'
                }`}
              >
                {ottvDelta.improved ? (
                  <TrendingDown className="w-3 h-3" />
                ) : (
                  <TrendingUp className="w-3 h-3" />
                )}
                <span>{ottvDelta.text}</span>
              </span>
            ) : stats.ottv.best !== null ? (
              <span className="font-mono-data">
                Terbaik: {toDisplayFlux(stats.ottv.best, unitSystem).toFixed(fluxDec)} {lbl.flux}
              </span>
            ) : (
              <span>
                {isSignedIn
                  ? 'Simpan hasil OTTV untuk melacak rata-rata'
                  : 'Masuk akun untuk melihat rata-rata OTTV'}
              </span>
            )}
          </div>
        </div>

        {/* Metric 2: Portfolio Avg RTTV */}
        <div className="p-4 sm:px-5 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px] text-[#647068] dark:text-[#8E9B93]">
            <span>Rata-rata RTTV Tersimpan</span>
            <span className="font-mono-data">{stats.rttv.count} data</span>
          </div>

          <div className="flex items-end justify-between gap-3">
            <div>
              {stats.rttv.avg !== null ? (
                <p
                  className={`font-mono-data text-2xl font-semibold tabular-nums leading-tight ${
                    stats.rttv.avg <= 35
                      ? 'text-[#0E7490] dark:text-[#38BDF8]'
                      : 'text-[#9E4A2A] dark:text-[#F09A79]'
                  }`}
                >
                  {toDisplayFlux(stats.rttv.avg, unitSystem).toFixed(fluxDec)}{' '}
                  <span className="text-xs font-normal text-[#647068] dark:text-[#8E9B93]">
                    {lbl.flux}
                  </span>
                </p>
              ) : (
                <p className="font-mono-data text-2xl font-semibold text-[#A0AAA4] dark:text-[#4D5A53]">
                  —
                </p>
              )}
            </div>
            <MiniSparkline
              values={stats.rttv.series}
              color={stats.rttv.avg !== null && stats.rttv.avg > 35 ? '#9E4A2A' : '#0E7490'}
            />
          </div>

          <div className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
            {rttvDelta ? (
              <span
                className={`inline-flex items-center gap-1 font-mono-data ${
                  rttvDelta.improved
                    ? 'text-[#1F5C46] dark:text-[#6EE7B7]'
                    : 'text-[#9E4A2A] dark:text-[#F09A79]'
                }`}
              >
                {rttvDelta.improved ? (
                  <TrendingDown className="w-3 h-3" />
                ) : (
                  <TrendingUp className="w-3 h-3" />
                )}
                <span>{rttvDelta.text}</span>
              </span>
            ) : stats.rttv.best !== null ? (
              <span className="font-mono-data">
                Terbaik: {toDisplayFlux(stats.rttv.best, unitSystem).toFixed(fluxDec)} {lbl.flux}
              </span>
            ) : (
              <span>
                {isSignedIn
                  ? 'Simpan hasil RTTV untuk melacak rata-rata'
                  : 'Masuk akun untuk melihat rata-rata RTTV'}
              </span>
            )}
          </div>
        </div>

        {/* Metric 3: SNI Compliance Rate */}
        <div className="p-4 sm:px-5 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px] text-[#647068] dark:text-[#8E9B93]">
            <span>Kepatuhan Selubung SNI</span>
            <CheckCircle2 className="w-3.5 h-3.5 text-[#1F5C46] dark:text-[#34D399]" />
          </div>

          {stats.compliancePct !== null ? (
            <>
              <div className="flex items-baseline justify-between gap-2">
                <p className="font-mono-data text-2xl font-semibold tabular-nums leading-tight text-[#171B18] dark:text-[#EEF1EF]">
                  {stats.compliancePct}%
                </p>
                <span className="font-mono-data text-[11px] text-[#647068] dark:text-[#8E9B93]">
                  {stats.envelopePass}/{stats.envelopeTotal} lulus
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-[#ECEAE3] dark:bg-[#222B26] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#1F5C46] dark:bg-[#34D399] transition-all duration-300"
                  style={{ width: `${stats.compliancePct}%` }}
                />
              </div>
            </>
          ) : (
            <>
              <p className="font-mono-data text-2xl font-semibold text-[#A0AAA4] dark:text-[#4D5A53]">
                —
              </p>
              <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
                Persentase proyek lulus batas SNI 6389:2020
              </p>
            </>
          )}
        </div>

        {/* Metric 4: Snapshot Inventory & Latest Sync */}
        <div className="p-4 sm:px-5 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px] text-[#647068] dark:text-[#8E9B93]">
            <span>Total Arsip Cloud</span>
            <span className="font-mono-data">
              {stats.ottv.count} OTTV · {stats.rttv.count} RTTV · {stats.ikeCount} IKE
            </span>
          </div>

          <p className="font-mono-data text-2xl font-semibold tabular-nums leading-tight text-[#171B18] dark:text-[#EEF1EF]">
            {stats.totalSnapshots}{' '}
            <span className="text-xs font-normal text-[#647068] dark:text-[#8E9B93]">
              snapshot
            </span>
          </p>

          <p className="text-[11px] text-[#647068] dark:text-[#8E9B93] truncate">
            {stats.latestTimestamp
              ? `Pembaruan terakhir: ${stats.latestTimestamp}`
              : isSignedIn
              ? 'Belum ada snapshot tersimpan di cloud'
              : 'Sinkronisasi lintas perangkat via akun cloud'}
          </p>
        </div>
      </div>
    </section>
  );
};
