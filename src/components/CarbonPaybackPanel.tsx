import React, { useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, Flame, Leaf, TrendingDown } from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

interface CarbonPaybackPanelProps {
  gfaM2: number;
  currentEmbodiedA1A3Tons: number;
}

export const CarbonPaybackPanel: React.FC<CarbonPaybackPanelProps> = ({
  gfaM2,
  currentEmbodiedA1A3Tons,
}) => {
  // Operational & Low-E/Green Upgrade parameters
  const [baselineIkeKwhM2Yr, setBaselineIkeKwhM2Yr] = useState<number>(175); // kWh/m²/yr standard commercial
  const [operationalSavingPct, setOperationalSavingPct] = useState<number>(28); // % annual HVAC+lighting reduction via Low-E + shading
  const [upfrontPremiumKgM2, setUpfrontPremiumKgM2] = useState<number>(48); // extra A1-A5 embodied carbon for double Low-E + louvers

  const GRID_EMISSION_FACTOR = 0.87; // kgCO2e/kWh (Java-Bali grid)

  const analysis = useMemo(() => {
    const safeArea = Math.max(100, gfaM2);
    // A4-A5 transport & construction ~ 12% of A1-A3
    const baseA1A3Tons = Math.max(120, currentEmbodiedA1A3Tons);
    const baseA4A5Tons = baseA1A3Tons * 0.12;
    const baseUpfrontTons = baseA1A3Tons + baseA4A5Tons;

    // High-performance envelope (Low-E / Green Building Certified) starts with modest upfront embodied carbon debt
    const premiumTons = (upfrontPremiumKgM2 * safeArea) / 1000;
    const greenUpfrontTons = baseUpfrontTons + premiumTons;

    // Annual Operational Carbon (B6) in tCO2e/year
    const baseAnnualOpTons = (safeArea * baselineIkeKwhM2Yr * GRID_EMISSION_FACTOR) / 1000;
    const greenAnnualOpTons = baseAnnualOpTons * (1 - operationalSavingPct / 100);
    const annualOpSavingsTons = Math.max(0.1, baseAnnualOpTons - greenAnnualOpTons);

    // Exact Carbon Payback Year (Titik Impas)
    const exactPaybackYear = premiumTons / annualOpSavingsTons;
    const paybackYearRounded = Number(exactPaybackYear.toFixed(1));
    const paybackWithin25 = exactPaybackYear <= 25;

    const points: {
      year: number;
      label: string;
      baseline: number;
      highPerf: number;
      netSaving: number;
    }[] = [];

    for (let yr = 0; yr <= 25; yr++) {
      const baselineCum = baseUpfrontTons + baseAnnualOpTons * yr;
      const greenCum = greenUpfrontTons + greenAnnualOpTons * yr;
      points.push({
        year: yr,
        label: `Th ${yr}`,
        baseline: Number(baselineCum.toFixed(1)),
        highPerf: Number(greenCum.toFixed(1)),
        netSaving: Number((baselineCum - greenCum).toFixed(1)),
      });
    }

    const total25YrSavingTons = points[25].baseline - points[25].highPerf;
    const paybackCumTons = Number((baseUpfrontTons + baseAnnualOpTons * exactPaybackYear).toFixed(1));

    return {
      baseA1A3Tons,
      baseA4A5Tons,
      baseUpfrontTons,
      greenUpfrontTons,
      premiumTons,
      baseAnnualOpTons,
      greenAnnualOpTons,
      annualOpSavingsTons,
      exactPaybackYear,
      paybackYearRounded,
      paybackWithin25,
      paybackCumTons,
      total25YrSavingTons,
      points,
    };
  }, [gfaM2, currentEmbodiedA1A3Tons, baselineIkeKwhM2Yr, operationalSavingPct, upfrontPremiumKgM2]);

  return (
    <section className="rounded-2xl ios-glass-card p-5 sm:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#E4DFD5] dark:border-[#24302A]">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-[11px] font-mono-data uppercase tracking-[0.15em] text-[#1E5643] dark:text-[#34D399]">
            <TrendingDown className="w-3.5 h-3.5" />
            <span>Whole-Life Carbon (EN 15978) · Carbon Payback 0–25 Tahun</span>
          </div>
          <h3 className="text-lg sm:text-xl font-serif-editorial font-semibold text-[#171B18] dark:text-[#EEF1EF]">
            Alur Siklus Hidup Karbon &amp; Grafik Titik Impas (Carbon Payback)
          </h3>
          <p className="text-xs text-[#647068] dark:text-[#96A39B] max-w-3xl leading-relaxed">
            Memetakan keseimbangan antara <strong>Embodied Carbon</strong> (utang karbon awal material A1–A5) dengan penghematan <strong>Operational Carbon (B6)</strong> selama 25 tahun operasional bangunan.
          </p>
        </div>

        <div
          className={`px-3.5 py-2 rounded-xl border text-xs font-mono-data tabular-nums ${
            analysis.paybackWithin25
              ? 'bg-[#EDF6F2] dark:bg-[#152821] border-[#C6E1D5] dark:border-[#244739] text-[#1E5643] dark:text-[#6EE7B7]'
              : 'bg-[#FDF0EB] dark:bg-[#2A1913] border-[#F0C9B8] dark:border-[#4A291E] text-[#B85D38] dark:text-[#F09A79]'
          }`}
        >
          <span className="block text-[10px] uppercase tracking-wider opacity-80">
            Titik Impas Karbon (Carbon Payback)
          </span>
          <span className="text-base font-bold">
            {analysis.paybackWithin25
              ? `Tahun ke-${analysis.paybackYearRounded}`
              : '> 25 Tahun'}
          </span>
        </div>
      </div>

      {/* Building Whole-Life Carbon Lifecycle Flow Diagram */}
      <div className="grid grid-cols-1 md:grid-cols-11 gap-3 items-stretch">
        {/* Stage A1-A3 */}
        <div className="md:col-span-3 rounded-xl border border-[#E4DFD5] dark:border-[#24302A] bg-[#F7F5F0]/90 dark:bg-[#0D110F]/90 p-3.5 space-y-1.5">
          <div className="flex items-center justify-between text-[10px] font-mono-data uppercase tracking-wider text-[#B85D38] dark:text-[#F09A79]">
            <span>Tahap A1–A3</span>
            <span>Embodied</span>
          </div>
          <p className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]">
            Material &amp; Manufaktur
          </p>
          <p className="font-mono-data text-sm font-bold text-[#171B18] dark:text-[#EEF1EF]">
            {analysis.baseA1A3Tons.toFixed(0)} tCO₂e
          </p>
          <p className="text-[11px] text-[#647068] dark:text-[#8E9B93] leading-snug">
            Ekstraksi bahan baku, fabrikasi beton/baja/kaca Low-E di pabrik (cradle-to-gate).
          </p>
        </div>

        <div className="hidden md:flex md:col-span-1 items-center justify-center text-[#96A39B]">
          <ArrowRight className="w-4 h-4" />
        </div>

        {/* Stage A4-A5 */}
        <div className="md:col-span-3 rounded-xl border border-[#E4DFD5] dark:border-[#24302A] bg-[#F7F5F0]/90 dark:bg-[#0D110F]/90 p-3.5 space-y-1.5">
          <div className="flex items-center justify-between text-[10px] font-mono-data uppercase tracking-wider text-[#B85D38] dark:text-[#F09A79]">
            <span>Tahap A4–A5</span>
            <span>Utang Awal</span>
          </div>
          <p className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]">
            Transportasi &amp; Konstruksi
          </p>
          <p className="font-mono-data text-sm font-bold text-[#171B18] dark:text-[#EEF1EF]">
            +{analysis.baseA4A5Tons.toFixed(0)} tCO₂e (+{analysis.premiumTons.toFixed(0)} t opsi hijau)
          </p>
          <p className="text-[11px] text-[#647068] dark:text-[#8E9B93] leading-snug">
            Distribusi ke tapak &amp; instalasi fasad/struktur membentuk utang karbon Tahun ke-0.
          </p>
        </div>

        <div className="hidden md:flex md:col-span-1 items-center justify-center text-[#1E5643] dark:text-[#34D399]">
          <ArrowRight className="w-4 h-4" />
        </div>

        {/* Stage B6 Operational */}
        <div className="md:col-span-3 rounded-xl border border-[#C6E1D5] dark:border-[#244739] bg-[#EDF6F2]/85 dark:bg-[#13251E]/85 p-3.5 space-y-1.5">
          <div className="flex items-center justify-between text-[10px] font-mono-data uppercase tracking-wider text-[#1E5643] dark:text-[#34D399]">
            <span>Tahap B6 (Th 1–25)</span>
            <span>Operational</span>
          </div>
          <p className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]">
            Energi Operasional Gedung
          </p>
          <p className="font-mono-data text-sm font-bold text-[#1E5643] dark:text-[#34D399]">
            −{analysis.annualOpSavingsTons.toFixed(1)} tCO₂e / thn
          </p>
          <p className="text-[11px] text-[#424D46] dark:text-[#B4C0B9] leading-snug">
            Penghematan beban pendinginan &amp; listrik tahunan melunasi utang karbon awal secara kumulatif.
          </p>
        </div>
      </div>

      {/* Interactive Sliders + 25-Year Cumulative Carbon Chart */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-4 space-y-4 rounded-xl border border-[#E4DFD5] dark:border-[#24302A] bg-white/80 dark:bg-[#141A17]/80 p-4">
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="font-medium text-[#171B18] dark:text-[#EEF1EF]">
                Intensitas Energi Baseline (B6)
              </span>
              <span className="font-mono-data font-semibold text-[#B85D38] dark:text-[#F09A79]">
                {baselineIkeKwhM2Yr} kWh/m²/thn
              </span>
            </div>
            <input
              type="range"
              min={100}
              max={280}
              step={5}
              value={baselineIkeKwhM2Yr}
              onChange={(e) => setBaselineIkeKwhM2Yr(Number(e.target.value))}
              className="w-full cursor-pointer"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="font-medium text-[#171B18] dark:text-[#EEF1EF]">
                Reduksi Energi Selubung Low-E / Green
              </span>
              <span className="font-mono-data font-semibold text-[#1E5643] dark:text-[#34D399]">
                −{operationalSavingPct}% / thn
              </span>
            </div>
            <input
              type="range"
              min={8}
              max={50}
              step={2}
              value={operationalSavingPct}
              onChange={(e) => setOperationalSavingPct(Number(e.target.value))}
              className="w-full cursor-pointer"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="font-medium text-[#171B18] dark:text-[#EEF1EF]">
                Selisih Utang Karbon Awal (Low-E + Sirip)
              </span>
              <span className="font-mono-data font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                +{upfrontPremiumKgM2} kgCO₂e/m²
              </span>
            </div>
            <input
              type="range"
              min={10}
              max={140}
              step={4}
              value={upfrontPremiumKgM2}
              onChange={(e) => setUpfrontPremiumKgM2(Number(e.target.value))}
              className="w-full cursor-pointer"
            />
          </div>

          {/* Summary Box */}
          <div className="pt-3 border-t border-[#E4DFD5] dark:border-[#24302A] space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#647068] dark:text-[#8E9B93]">Penghematan Bersih (25 Thn)</span>
              <span className="font-mono-data font-bold text-[#1E5643] dark:text-[#34D399]">
                {analysis.total25YrSavingTons >= 0 ? '−' : '+'}
                {Math.abs(analysis.total25YrSavingTons).toFixed(0)} tCO₂e
              </span>
            </div>
            <div className="flex items-start gap-2 rounded-lg bg-[#EDF6F2] dark:bg-[#152821] p-2.5 text-[11px] text-[#39433D] dark:text-[#C5D0C9] leading-relaxed">
              {analysis.paybackWithin25 ? (
                <CheckCircle2 className="w-4 h-4 text-[#1E5643] dark:text-[#34D399] shrink-0 mt-0.5" />
              ) : (
                <Flame className="w-4 h-4 text-[#B85D38] shrink-0 mt-0.5" />
              )}
              <span>
                {analysis.paybackWithin25
                  ? `Utang karbon awal material Low-E & peneduh (+${analysis.premiumTons.toFixed(0)} tCO₂e) terbayar lunas pada Tahun ke-${analysis.paybackYearRounded}, lalu terus menghemat ${analysis.annualOpSavingsTons.toFixed(1)} tCO₂e setiap tahun.`
                  : 'Tambahan utang karbon awal belum terbayar dalam 25 tahun. Tingkatkan efisiensi operasional atau pilih material lebih rendah emisi.'}
              </span>
            </div>
          </div>
        </div>

        {/* Recharts 0-25 Year Cumulative Carbon LineChart */}
        <div className="xl:col-span-8 rounded-xl border border-[#E4DFD5] dark:border-[#24302A] bg-white/85 dark:bg-[#141A17]/85 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-medium text-[#171B18] dark:text-[#EEF1EF] inline-flex items-center gap-1.5">
              <Leaf className="w-3.5 h-3.5 text-[#1E5643] dark:text-[#34D399]" />
              <span>Akumulasi Emisi Whole-Life Carbon (Tahun 0 – 25, tCO₂e)</span>
            </span>
            <span className="font-mono-data text-[11px] text-[#647068] dark:text-[#8E9B93]">
              Luas lantai {gfaM2.toLocaleString('id-ID')} m² · Grid 0,87 kgCO₂e/kWh
            </span>
          </div>

          <div className="w-full h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={analysis.points} margin={{ top: 16, right: 20, left: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2DDD2" vertical={false} />
                <XAxis
                  dataKey="year"
                  type="number"
                  domain={[0, 25]}
                  ticks={[0, 5, 10, 15, 20, 25]}
                  tickFormatter={(v) => `Th ${v}`}
                  tick={{ fontSize: 11, fontFamily: 'JetBrains Mono', fill: '#647068' }}
                  axisLine={{ stroke: '#DFDDD6' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 10, fontFamily: 'JetBrains Mono', fill: '#647068' }}
                  axisLine={false}
                  tickLine={false}
                  width={54}
                  tickFormatter={(v) => `${Math.round(v)}t`}
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload || !payload[0]) return null;
                    const pt = payload[0].payload as {
                      year: number;
                      baseline: number;
                      highPerf: number;
                      netSaving: number;
                    };
                    return (
                      <div className="rounded-xl border border-[#D8D5CD] dark:border-[#2A352F] bg-white dark:bg-[#141A17] px-3.5 py-2.5 shadow-md text-xs space-y-1 font-mono-data">
                        <p className="font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                          Tahun Operasional ke-{pt.year}
                        </p>
                        <p className="text-[#B85D38] dark:text-[#F09A79]">
                          Standar (Baseline): {pt.baseline.toLocaleString('id-ID')} tCO₂e
                        </p>
                        <p className="text-[#1E5643] dark:text-[#34D399]">
                          Performa Tinggi (Low-E): {pt.highPerf.toLocaleString('id-ID')} tCO₂e
                        </p>
                        <p className="pt-1 border-t border-[#ECEAE3] dark:border-[#242D28] font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                          {pt.netSaving >= 0
                            ? `Net Hemat: −${pt.netSaving.toLocaleString('id-ID')} tCO₂e`
                            : `Sisa Utang Awal: +${Math.abs(pt.netSaving).toLocaleString('id-ID')} tCO₂e`}
                        </p>
                      </div>
                    );
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px', fontFamily: 'Inter' }} />
                {analysis.paybackWithin25 && (
                  <ReferenceLine
                    x={analysis.paybackYearRounded}
                    stroke="#0E7490"
                    strokeDasharray="4 4"
                    strokeWidth={1.6}
                    label={{
                      value: `Titik Impas: Th ${analysis.paybackYearRounded}`,
                      position: 'insideTopRight',
                      fill: '#0E7490',
                      fontSize: 10,
                      fontFamily: 'JetBrains Mono',
                    }}
                  />
                )}
                {analysis.paybackWithin25 && (
                  <ReferenceDot
                    x={analysis.paybackYearRounded}
                    y={analysis.paybackCumTons}
                    r={6}
                    fill="#0E7490"
                    stroke="#FFFFFF"
                    strokeWidth={2}
                  />
                )}
                <Line
                  type="monotone"
                  dataKey="baseline"
                  name="Selubung / Material Standar (Baseline)"
                  stroke="#B85D38"
                  strokeWidth={2.5}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="highPerf"
                  name="Performa Tinggi (Low-E / Green Certified)"
                  stroke="#1E5643"
                  strokeWidth={2.8}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </section>
  );
};
