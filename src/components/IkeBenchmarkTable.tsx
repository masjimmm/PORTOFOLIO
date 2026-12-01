import React, { useMemo, useState } from 'react';
import { Check, Columns3, LayoutGrid, Table2 } from 'lucide-react';
import { IKE_CRITERIA, type IkeCriteriaItem, type IkeTypeKey } from '../data/sniData';
import { getUnitLabels, toDisplayIke, type UnitSystem } from '../utils/units';

interface IkeBenchmarkTableProps {
  activeType: IkeTypeKey;
  currentIkeMonthSi: number; // canonical kWh/m²/month
  areaM2: number;
  tariffRpPerKwh: number;
  unitSystem: UnitSystem;
  onSelectTypology: (typeKey: IkeTypeKey) => void;
  period?: BenchmarkPeriod;
  onPeriodChange?: (next: BenchmarkPeriod) => void;
}

type BenchmarkPeriod = 'monthly' | 'annual';
type MatrixViewMode = 'table' | 'side-by-side';

interface EvaluatedRow {
  crit: IkeCriteriaItem;
  status: 'Sangat Efisien' | 'Efisien' | 'Cukup Efisien' | 'Boros';
  tone: 'good' | 'info' | 'warn' | 'bad';
  deltaToEfSi: number;
  deltaPct: number;
  positionPct: number;
}

function evaluateAgainstCriteria(ikeMonthSi: number, crit: IkeCriteriaItem): EvaluatedRow {
  let status: EvaluatedRow['status'] = 'Boros';
  let tone: EvaluatedRow['tone'] = 'bad';

  if (ikeMonthSi <= crit.se) {
    status = 'Sangat Efisien';
    tone = 'good';
  } else if (ikeMonthSi <= crit.ef) {
    status = 'Efisien';
    tone = 'info';
  } else if (ikeMonthSi <= crit.ce) {
    status = 'Cukup Efisien';
    tone = 'warn';
  }

  const deltaToEfSi = ikeMonthSi - crit.ef;
  const deltaPct = crit.ef > 0 ? (deltaToEfSi / crit.ef) * 100 : 0;

  let positionPct = 0;
  if (ikeMonthSi <= crit.se) {
    positionPct = (ikeMonthSi / Math.max(0.1, crit.se)) * 25;
  } else if (ikeMonthSi <= crit.ef) {
    positionPct = 25 + ((ikeMonthSi - crit.se) / Math.max(0.1, crit.ef - crit.se)) * 25;
  } else if (ikeMonthSi <= crit.ce) {
    positionPct = 50 + ((ikeMonthSi - crit.ef) / Math.max(0.1, crit.ce - crit.ef)) * 25;
  } else {
    const overSpan = Math.max(2, crit.ce * 0.45);
    positionPct = 75 + Math.min(1, (ikeMonthSi - crit.ce) / overSpan) * 25;
  }

  return {
    crit,
    status,
    tone,
    deltaToEfSi,
    deltaPct,
    positionPct: Math.min(98, Math.max(2, positionPct)),
  };
}

function getToneTextClass(tone: EvaluatedRow['tone']): string {
  switch (tone) {
    case 'good':
      return 'text-[#1E5643] dark:text-[#34D399]';
    case 'info':
      return 'text-[#0E7490] dark:text-[#38BDF8]';
    case 'warn':
      return 'text-[#B45309] dark:text-[#FBBF24]';
    case 'bad':
    default:
      return 'text-[#B85D38] dark:text-[#F09A79]';
  }
}

function getToneBadgeClass(tone: EvaluatedRow['tone']): string {
  switch (tone) {
    case 'good':
      return 'bg-[#EDF5F1] dark:bg-[#152821] text-[#1E5643] dark:text-[#6EE7B7] border-[#D4E6DD] dark:border-[#244336]';
    case 'info':
      return 'bg-[#EEF6F9] dark:bg-[#10242C] text-[#0E7490] dark:text-[#38BDF8] border-[#CFE4EC] dark:border-[#1E4454]';
    case 'warn':
      return 'bg-[#FEF7EC] dark:bg-[#291F10] text-[#B45309] dark:text-[#FBBF24] border-[#F3DFBC] dark:border-[#4F3B1B]';
    case 'bad':
    default:
      return 'bg-[#FDF3EE] dark:bg-[#2B1B15] text-[#B85D38] dark:text-[#F09A79] border-[#EED3C6] dark:border-[#533024]';
  }
}

function formatRupiahCompact(amount: number): string {
  if (amount >= 1e9) return `Rp ${(amount / 1e9).toFixed(2)} M/thn`;
  if (amount >= 1e6) return `Rp ${Math.round(amount / 1e6).toLocaleString('id-ID')} Jt/thn`;
  return `Rp ${Math.round(amount).toLocaleString('id-ID')}/thn`;
}

export const IkeBenchmarkTable: React.FC<IkeBenchmarkTableProps> = ({
  activeType,
  currentIkeMonthSi,
  areaM2,
  tariffRpPerKwh,
  unitSystem,
  onSelectTypology,
  period: controlledPeriod,
  onPeriodChange,
}) => {
  const [internalPeriod, setInternalPeriod] = useState<BenchmarkPeriod>('monthly');
  const [viewMode, setViewMode] = useState<MatrixViewMode>('table');
  const [comparedKeys, setComparedKeys] = useState<IkeTypeKey[]>(() =>
    IKE_CRITERIA.map((c) => c.key)
  );

  const period = controlledPeriod ?? internalPeriod;
  const setPeriod = (next: BenchmarkPeriod) => {
    setInternalPeriod(next);
    onPeriodChange?.(next);
  };

  const toggleComparedKey = (key: IkeTypeKey) => {
    setComparedKeys((prev) => {
      if (prev.includes(key)) {
        // Keep at least 1 typology visible
        if (prev.length <= 1) return prev;
        return prev.filter((k) => k !== key);
      }
      return [...prev, key];
    });
  };

  const selectAllTypologies = () => {
    setComparedKeys(IKE_CRITERIA.map((c) => c.key));
  };

  const focusActiveAndPeers = () => {
    const peers: IkeTypeKey[] = [activeType];
    for (const c of IKE_CRITERIA) {
      if (peers.length >= 3) break;
      if (!peers.includes(c.key)) peers.push(c.key);
    }
    setComparedKeys(peers);
  };

  const lbl = getUnitLabels(unitSystem);
  const mult = period === 'annual' ? 12 : 1;
  const unitLabel = period === 'annual' ? lbl.ikeYear : lbl.ikeMonth;
  const dec = period === 'annual' ? 1 : unitSystem === 'metric' ? 1 : 2;
  const currentDec = period === 'annual' ? 1 : 2;

  const evaluatedRows = useMemo(
    () => IKE_CRITERIA.map((c) => evaluateAgainstCriteria(currentIkeMonthSi, c)),
    [currentIkeMonthSi]
  );

  const visibleRows = useMemo(
    () => evaluatedRows.filter((r) => comparedKeys.includes(r.crit.key)),
    [evaluatedRows, comparedKeys]
  );

  const activeEval =
    evaluatedRows.find((r) => r.crit.key === activeType) || evaluatedRows[0];

  const currentDisp = toDisplayIke(currentIkeMonthSi * mult, unitSystem);
  const activeEfDisp = toDisplayIke(activeEval.crit.ef * mult, unitSystem);
  const activeSeDisp = toDisplayIke(activeEval.crit.se * mult, unitSystem);
  const activeDeltaDisp = toDisplayIke(activeEval.deltaToEfSi * mult, unitSystem);

  const excessKwhYear =
    activeEval.deltaToEfSi > 0 ? activeEval.deltaToEfSi * Math.max(1, areaM2) * 12 : 0;
  const savingsOpportunityRp = excessKwhYear * Math.max(1, tariffRpPerKwh);

  return (
    <div className="rounded-2xl border border-[#E4DFD5] dark:border-[#242D28] bg-white dark:bg-[#141A17] shadow-sm overflow-hidden">
      {/* Header + View Mode & Monthly/Annual Period Controls */}
      <div className="px-6 py-4 border-b border-[#E4DFD5] dark:border-[#222B26] flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]">
            <Columns3 className="w-4 h-4 text-[#1E5643] dark:text-[#34D399]" />
            <span>Matriks Perbandingan Interaktif 6 Tipologi — Permen ESDM 13/2012</span>
          </div>
          <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
            Satuan aktif: <span className="font-mono-data">{unitLabel}</span> · Pilih tipologi di bawah untuk perbandingan berdampingan atau klik baris untuk mengubah acuan kalkulator.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Table vs Side-by-Side Cards Switcher */}
          <div
            role="group"
            aria-label="Mode tampilan matriks IKE"
            className="flex items-center gap-1 p-1 rounded-xl bg-[#F7F5F0] dark:bg-[#0D110F] border border-[#E4DFD5] dark:border-[#242D28]"
          >
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-white dark:bg-[#1A221E] text-[#1E5643] dark:text-[#34D399] shadow-xs'
                  : 'text-[#515C55] dark:text-[#96A39B] hover:text-[#171B18] dark:hover:text-[#EEF1EF]'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" />
              <span>Matriks</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('side-by-side')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                viewMode === 'side-by-side'
                  ? 'bg-white dark:bg-[#1A221E] text-[#1E5643] dark:text-[#34D399] shadow-xs'
                  : 'text-[#515C55] dark:text-[#96A39B] hover:text-[#171B18] dark:hover:text-[#EEF1EF]'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Berdampingan</span>
            </button>
          </div>

          {/* Monthly / Annual Switcher */}
          <div
            role="group"
            aria-label="Pilih periode acuan IKE"
            className="flex items-center gap-1 p-1 rounded-xl bg-[#F7F5F0] dark:bg-[#0D110F] border border-[#E4DFD5] dark:border-[#242D28]"
          >
            {(
              [
                { key: 'monthly', label: 'Bulanan' },
                { key: 'annual', label: 'Tahunan (×12)' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setPeriod(opt.key)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  period === opt.key
                    ? 'bg-white dark:bg-[#1A221E] text-[#1E5643] dark:text-[#34D399] shadow-xs'
                    : 'text-[#515C55] dark:text-[#96A39B] hover:text-[#171B18] dark:hover:text-[#EEF1EF]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Interactive 6-Typology Toggle Strip */}
      <div className="px-6 py-3.5 bg-[#FAF8F4] dark:bg-[#101613] border-b border-[#E4DFD5] dark:border-[#222B26] space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span className="font-medium text-[#515C55] dark:text-[#A4B0A9]">
            Bandingkan Tipologi Permen ESDM 13/2012 ({comparedKeys.length}/6 tampil)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={selectAllTypologies}
              className="text-[11px] font-medium text-[#1E5643] dark:text-[#34D399] hover:underline cursor-pointer"
            >
              Semua 6 Tipologi
            </button>
            <span className="text-[#C8C0B2]" aria-hidden="true">
              ·
            </span>
            <button
              type="button"
              onClick={focusActiveAndPeers}
              className="text-[11px] font-medium text-[#647068] dark:text-[#8E9B93] hover:text-[#171B18] dark:hover:text-white cursor-pointer"
            >
              Top 3 Pembanding
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-nowrap sm:flex-wrap pb-0.5">
          {IKE_CRITERIA.map((c) => {
            const isShown = comparedKeys.includes(c.key);
            const isActive = c.key === activeType;
            const shortName = c.name.replace(' (Ber-AC)', '');
            return (
              <button
                key={c.key}
                type="button"
                aria-pressed={isShown}
                onClick={() => toggleComparedKey(c.key)}
                className={`px-3 py-1.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
                  isShown
                    ? isActive
                      ? 'bg-[#1E5643] dark:bg-[#34D399] border-[#1E5643] dark:border-[#34D399] text-white dark:text-[#0B1411]'
                      : 'bg-[#EDF5F1] dark:bg-[#152821] border-[#BFD9CD] dark:border-[#264739] text-[#1E5643] dark:text-[#6EE7B7]'
                    : 'bg-white dark:bg-[#141A17] border-[#E4DFD5] dark:border-[#242D28] text-[#647068] dark:text-[#8E9B93] hover:border-[#1E5643]/50'
                }`}
              >
                {isShown && <Check className="w-3 h-3 shrink-0" />}
                <span>{shortName}</span>
                {isActive && (
                  <span className="font-mono-data text-[9.5px] opacity-90">· Aktif</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Typology Live Performance vs Regulated Target Summary Strip */}
      <div className="px-6 py-4 bg-[#F7F5F0] dark:bg-[#0D110F] border-b border-[#E4DFD5] dark:border-[#222B26] grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="space-y-0.5">
          <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
            Kinerja aktual vs target Efisien ({activeEval.crit.name.replace(' (Ber-AC)', '')})
          </p>
          <p className="font-mono-data tabular-nums text-sm font-semibold text-[#171B18] dark:text-[#EEF1EF]">
            {currentDisp.toFixed(currentDec)}{' '}
            <span className="font-normal text-[#647068] dark:text-[#8E9B93]">
              / ≤ {activeEfDisp.toFixed(dec)} {unitLabel}
            </span>
          </p>
          <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
            Target Sangat Efisien: ≤ {activeSeDisp.toFixed(dec)} {unitLabel}
          </p>
        </div>

        <div className="space-y-0.5">
          <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
            Selisih terhadap ambang Efisien
          </p>
          <p
            className={`font-mono-data tabular-nums text-sm font-semibold ${
              activeEval.deltaToEfSi <= 0
                ? 'text-[#1E5643] dark:text-[#34D399]'
                : 'text-[#B85D38] dark:text-[#F09A79]'
            }`}
          >
            {activeEval.deltaToEfSi <= 0
              ? `−${Math.abs(activeDeltaDisp).toFixed(currentDec)}`
              : `+${activeDeltaDisp.toFixed(currentDec)}`}{' '}
            {unitLabel} ({activeEval.deltaToEfSi <= 0 ? '' : '+'}
            {activeEval.deltaPct.toFixed(1)}%)
          </p>
          <p className={`text-[11px] font-medium ${getToneTextClass(activeEval.tone)}`}>
            Klasifikasi: {activeEval.status}
          </p>
        </div>

        <div className="space-y-0.5">
          <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
            {excessKwhYear > 0
              ? 'Potensi penghematan ke target Efisien'
              : 'Status kepatuhan target regulasi'}
          </p>
          {excessKwhYear > 0 ? (
            <>
              <p className="font-mono-data tabular-nums text-sm font-semibold text-[#B85D38] dark:text-[#F09A79]">
                {Math.round(excessKwhYear).toLocaleString('id-ID')} kWh/thn
              </p>
              <p className="font-mono-data tabular-nums text-[11px] text-[#647068] dark:text-[#8E9B93]">
                Estimasi {formatRupiahCompact(savingsOpportunityRp)}
              </p>
            </>
          ) : (
            <>
              <p className="font-mono-data tabular-nums text-sm font-semibold text-[#1E5643] dark:text-[#34D399]">
                Memenuhi target Efisien
              </p>
              <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
                {activeEval.tone === 'good'
                  ? 'Berada pada pita terbaik (Sangat Efisien)'
                  : `Margin ${Math.abs(activeDeltaDisp).toFixed(currentDec)} ${unitLabel} di bawah batas`}
              </p>
            </>
          )}
        </div>
      </div>

      {/* View 1: Side-by-Side Comparison Cards */}
      {viewMode === 'side-by-side' ? (
        <div className="p-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {visibleRows.map((row) => {
            const { crit, status, tone, deltaToEfSi, deltaPct, positionPct } = row;
            const isActive = crit.key === activeType;
            const se = toDisplayIke(crit.se * mult, unitSystem).toFixed(dec);
            const ef = toDisplayIke(crit.ef * mult, unitSystem).toFixed(dec);
            const ce = toDisplayIke(crit.ce * mult, unitSystem).toFixed(dec);
            const deltaDisp = toDisplayIke(deltaToEfSi * mult, unitSystem);

            return (
              <div
                key={crit.key}
                role="button"
                tabIndex={0}
                onClick={() => onSelectTypology(crit.key)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectTypology(crit.key);
                  }
                }}
                className={`rounded-2xl border p-4 space-y-3.5 transition-all cursor-pointer ${
                  isActive
                    ? 'border-[#1E5643] dark:border-[#34D399] bg-[#EDF5F1]/60 dark:bg-[#13241D] shadow-xs'
                    : 'border-[#E4DFD5] dark:border-[#242D28] bg-[#FAF8F4] dark:bg-[#0F1412] hover:border-[#1E5643]/60'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                      {crit.name}
                    </p>
                    <p className="text-[10.5px] font-mono-data text-[#647068] dark:text-[#8E9B93]">
                      {isActive ? 'Tipologi Aktif Kalkulator' : 'Klik untuk jadikan acuan'}
                    </p>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border whitespace-nowrap ${getToneBadgeClass(
                      tone
                    )}`}
                  >
                    {status}
                  </span>
                </div>

                {/* Current Project vs Target Efisien Side-by-Side Readout */}
                <div className="grid grid-cols-2 gap-2.5 p-2.5 rounded-xl bg-white dark:bg-[#141A17] border border-[#E4DFD5] dark:border-[#222B26] font-mono-data tabular-nums">
                  <div>
                    <span className="block text-[10px] text-[#647068] dark:text-[#8E9B93]">
                      Proyek Saat Ini
                    </span>
                    <span className="text-sm font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                      {currentDisp.toFixed(currentDec)}
                    </span>
                  </div>
                  <div className="border-l border-[#ECE7DD] dark:border-[#222B26] pl-2.5">
                    <span className="block text-[10px] text-[#647068] dark:text-[#8E9B93]">
                      Target Efisien
                    </span>
                    <span className="text-sm font-semibold text-[#1E5643] dark:text-[#34D399]">
                      ≤ {ef}
                    </span>
                  </div>
                </div>

                {/* 4-Band Regulatory Position Track */}
                <div className="space-y-1">
                  <div className="flex justify-between text-[10px] font-mono-data text-[#647068] dark:text-[#8E9B93]">
                    <span>SE ≤{se}</span>
                    <span>CE ≤{ce}</span>
                    <span
                      className={
                        deltaToEfSi <= 0
                          ? 'text-[#1E5643] dark:text-[#34D399] font-semibold'
                          : 'text-[#B85D38] dark:text-[#F09A79] font-semibold'
                      }
                    >
                      {deltaToEfSi <= 0
                        ? `−${Math.abs(deltaDisp).toFixed(dec)}`
                        : `+${deltaDisp.toFixed(dec)}`}{' '}
                      ({deltaToEfSi <= 0 ? '' : '+'}
                      {deltaPct.toFixed(0)}%)
                    </span>
                  </div>
                  <div
                    className="relative h-2 w-full rounded-full overflow-visible flex bg-[#ECE7DD] dark:bg-[#1E2722]"
                    aria-hidden="true"
                  >
                    <div className="w-1/4 h-full bg-[#1E5643]/75 rounded-l-full" />
                    <div className="w-1/4 h-full bg-[#0E7490]/75" />
                    <div className="w-1/4 h-full bg-[#C98A2C]/75" />
                    <div className="w-1/4 h-full bg-[#B85D38]/80 rounded-r-full" />
                    <span
                      className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-[#171B18] dark:bg-[#EEF1EF] border-2 border-white dark:border-[#141A17]"
                      style={{ left: `${positionPct.toFixed(1)}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* View 2: Mobile Card Grid (< md) + Full Interactive 6-Typology Matrix Table (md+) */
        <>
          <div className="md:hidden p-4 grid grid-cols-1 gap-3">
            {visibleRows.map((row) => {
              const { crit, status, tone, deltaToEfSi, deltaPct, positionPct } = row;
              const isActive = crit.key === activeType;
              const ef = toDisplayIke(crit.ef * mult, unitSystem).toFixed(dec);
              const se = toDisplayIke(crit.se * mult, unitSystem).toFixed(dec);
              const deltaDisp = toDisplayIke(deltaToEfSi * mult, unitSystem);
              return (
                <button
                  key={`mob-${crit.key}`}
                  type="button"
                  onClick={() => onSelectTypology(crit.key)}
                  className={`w-full text-left rounded-xl border p-3.5 space-y-2.5 transition-colors cursor-pointer ${
                    isActive
                      ? 'border-[#1E5643] dark:border-[#34D399] bg-[#EDF5F1]/70 dark:bg-[#13241D]'
                      : 'border-[#E4DFD5] dark:border-[#242D28] bg-[#FAF8F4] dark:bg-[#0F1412]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                        {crit.name}
                      </p>
                      <p className="font-mono-data text-[10.5px] text-[#647068] dark:text-[#8E9B93]">
                        SE ≤{se} · Efisien ≤{ef} {unitLabel}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border whitespace-nowrap ${getToneBadgeClass(
                        tone
                      )}`}
                    >
                      {status}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-mono-data">
                    <span className="text-[#515C55] dark:text-[#A4B0A9]">
                      Aktual: <strong className="text-[#171B18] dark:text-[#EEF1EF]">{currentDisp.toFixed(currentDec)}</strong>
                    </span>
                    <span
                      className={
                        deltaToEfSi <= 0
                          ? 'text-[#1E5643] dark:text-[#34D399] font-semibold'
                          : 'text-[#B85D38] dark:text-[#F09A79] font-semibold'
                      }
                    >
                      {deltaToEfSi <= 0
                        ? `−${Math.abs(deltaDisp).toFixed(dec)}`
                        : `+${deltaDisp.toFixed(dec)}`}{' '}
                      ({deltaToEfSi <= 0 ? '' : '+'}{deltaPct.toFixed(0)}%)
                    </span>
                  </div>
                  <div className="relative h-1.5 w-full rounded-full overflow-visible flex bg-[#ECE7DD] dark:bg-[#1E2722]">
                    <div className="w-1/4 h-full bg-[#1E5643]/75 rounded-l-full" />
                    <div className="w-1/4 h-full bg-[#0E7490]/75" />
                    <div className="w-1/4 h-full bg-[#C98A2C]/75" />
                    <div className="w-1/4 h-full bg-[#B85D38]/80 rounded-r-full" />
                    <span
                      className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-[#171B18] dark:bg-[#EEF1EF] border-[1.5px] border-white dark:border-[#141A17]"
                      style={{ left: `${positionPct.toFixed(1)}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
          <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#E4DFD5] dark:border-[#222B26] text-[11px] text-[#647068] dark:text-[#8E9B93]">
                <th className="py-3 px-5 font-medium whitespace-nowrap">Tipologi Bangunan</th>
                <th className="py-3 px-2.5 text-right font-medium font-mono-data whitespace-nowrap">
                  Sangat Efisien
                </th>
                <th className="py-3 px-2.5 text-right font-medium font-mono-data whitespace-nowrap">
                  Efisien
                </th>
                <th className="py-3 px-2.5 text-right font-medium font-mono-data whitespace-nowrap">
                  Cukup Efisien
                </th>
                <th className="py-3 px-2.5 text-right font-medium font-mono-data whitespace-nowrap">
                  Boros
                </th>
                <th className="py-3 px-3 text-right font-medium font-mono-data whitespace-nowrap">
                  Δ vs Efisien
                </th>
                <th className="py-3 px-5 font-medium whitespace-nowrap min-w-[155px]">
                  Posisi Kinerja Saat Ini
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECE7DD] dark:divide-[#202924]">
              {visibleRows.map((row) => {
                const { crit, status, tone, deltaToEfSi, deltaPct, positionPct } = row;
                const isActive = crit.key === activeType;
                const se = toDisplayIke(crit.se * mult, unitSystem).toFixed(dec);
                const ef = toDisplayIke(crit.ef * mult, unitSystem).toFixed(dec);
                const ce = toDisplayIke(crit.ce * mult, unitSystem).toFixed(dec);
                const deltaDisp = toDisplayIke(deltaToEfSi * mult, unitSystem);

                return (
                  <tr
                    key={crit.key}
                    tabIndex={0}
                    role="button"
                    aria-pressed={isActive}
                    onClick={() => onSelectTypology(crit.key)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectTypology(crit.key);
                      }
                    }}
                    className={`cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#1E5643] dark:focus-visible:outline-[#34D399] ${
                      isActive
                        ? 'bg-[#EDF5F1] dark:bg-[#152821]'
                        : 'hover:bg-[#F7F5F0] dark:hover:bg-[#111714]'
                    }`}
                  >
                    <td className="py-3.5 px-5 align-middle">
                      <div className="flex items-center gap-2 whitespace-nowrap">
                        <span
                          className={`text-xs ${
                            isActive
                              ? 'font-semibold text-[#171B18] dark:text-[#EEF1EF]'
                              : 'font-medium text-[#39433D] dark:text-[#C5D0C9]'
                          }`}
                        >
                          {crit.name}
                        </span>
                        {isActive && (
                          <span className="text-[10.5px] font-mono-data text-[#1E5643] dark:text-[#34D399]">
                            · Aktif
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="py-3.5 px-2.5 text-right font-mono-data tabular-nums text-[#1E5643] dark:text-[#6EE7B7] whitespace-nowrap">
                      ≤ {se}
                    </td>

                    <td className="py-3.5 px-2.5 text-right font-mono-data tabular-nums text-[#0E7490] dark:text-[#38BDF8] whitespace-nowrap">
                      {se}–{ef}
                    </td>

                    <td className="py-3.5 px-2.5 text-right font-mono-data tabular-nums text-[#B45309] dark:text-[#FBBF24] whitespace-nowrap">
                      {ef}–{ce}
                    </td>

                    <td className="py-3.5 px-2.5 text-right font-mono-data tabular-nums text-[#B85D38] dark:text-[#F09A79] whitespace-nowrap">
                      &gt; {ce}
                    </td>

                    <td
                      className={`py-3.5 px-3 text-right font-mono-data tabular-nums whitespace-nowrap ${
                        deltaToEfSi <= 0
                          ? 'text-[#1E5643] dark:text-[#34D399] font-medium'
                          : 'text-[#B85D38] dark:text-[#F09A79] font-medium'
                      }`}
                    >
                      <div>
                        {deltaToEfSi <= 0
                          ? `−${Math.abs(deltaDisp).toFixed(dec)}`
                          : `+${deltaDisp.toFixed(dec)}`}
                      </div>
                      <div className="text-[10px] font-normal text-[#647068] dark:text-[#8E9B93]">
                        {deltaToEfSi <= 0 ? '' : '+'}
                        {deltaPct.toFixed(0)}%
                      </div>
                    </td>

                    <td className="py-3.5 px-5 align-middle">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-[10.5px]">
                          <span className={`font-medium whitespace-nowrap ${getToneTextClass(tone)}`}>
                            {status}
                          </span>
                          <span className="font-mono-data tabular-nums text-[#647068] dark:text-[#8E9B93]">
                            {currentDisp.toFixed(currentDec)}
                          </span>
                        </div>
                        <div
                          className="relative h-1.5 w-full rounded-full overflow-visible flex bg-[#ECE7DD] dark:bg-[#1E2722]"
                          aria-hidden="true"
                        >
                          <div className="w-1/4 h-full bg-[#1E5643]/75 rounded-l-full" />
                          <div className="w-1/4 h-full bg-[#0E7490]/75" />
                          <div className="w-1/4 h-full bg-[#C98A2C]/75" />
                          <div className="w-1/4 h-full bg-[#B85D38]/80 rounded-r-full" />
                          <span
                            className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-[#171B18] dark:bg-[#EEF1EF] border-[1.5px] border-white dark:border-[#141A17]"
                            style={{ left: `${positionPct.toFixed(1)}%` }}
                          />
                        </div>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
        </>
      )}
    </div>
  );
};
