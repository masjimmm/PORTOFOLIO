import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Compass,
  Leaf,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Sun,
  TrendingDown,
  Zap,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { IkeCriteriaItem } from '../data/sniData';
import {
  calculateSolarPvPotential,
  PV_ORIENTATIONS,
  PV_TECHNOLOGIES,
  type PassiveShadingSyncData,
  type PvMountingType,
  type PvOrientationKey,
} from '../utils/solarPvCalc';
import { formatRupiahCompact } from '../utils/ikeRetrofits';
import {
  getUnitLabels,
  toDisplayArea,
  toDisplayCo2Ton,
  toDisplayIke,
  type UnitSystem,
} from '../utils/units';
import { recordSilentActivityAudit } from '../utils/silentAuditLog';

interface SolarPvPotentialModuleProps {
  unitSystem: UnitSystem;
  siteCityName: string;
  siteLatDeg: number;
  siteLngDeg: number;
  siteAvgSolarMj: number | null;
  hasLiveSiteClimate: boolean;
  passiveShadingSync: PassiveShadingSyncData | null;
  ikeTotalMonthlyKwh: number;
  ikeAreaM2: number;
  ikeCriteria: IkeCriteriaItem;
  ikeTariffRpPerKwh: number;
  ikeEmissionFactor: number;
  onApplyPvOffsetToIke: (monthlyPvKwh: number, offsetPct: number) => void;
  onNotify?: (title: string, msg: string) => void;
}

export const SolarPvPotentialModule: React.FC<SolarPvPotentialModuleProps> = ({
  unitSystem,
  siteCityName,
  siteLatDeg,
  siteLngDeg,
  siteAvgSolarMj,
  hasLiveSiteClimate,
  passiveShadingSync,
  ikeTotalMonthlyKwh,
  ikeAreaM2,
  ikeCriteria,
  ikeTariffRpPerKwh,
  ikeEmissionFactor,
  onApplyPvOffsetToIke,
  onNotify,
}) => {
  const lbl = getUnitLabels(unitSystem);

  const [latInput, setLatInput] = useState<number>(() =>
    Number((passiveShadingSync?.signedLat ?? siteLatDeg).toFixed(2))
  );
  const [lngInput, setLngInput] = useState<number>(() => Number(siteLngDeg.toFixed(2)));
  const [mountingType, setMountingType] = useState<PvMountingType>('roof-tilted');
  const [orientation, setOrientation] = useState<PvOrientationKey>(() =>
    (passiveShadingSync?.signedLat ?? siteLatDeg) <= 0 ? 'N' : 'S'
  );
  const [tiltDeg, setTiltDeg] = useState<number>(() =>
    Math.max(5, Math.min(20, Math.round(Math.abs(passiveShadingSync?.signedLat ?? siteLatDeg) + 3)))
  );
  const [arrayAreaM2, setArrayAreaM2] = useState<number>(() =>
    Math.max(60, Math.min(800, Math.round(ikeAreaM2 * 0.14)))
  );
  const [panelTechId, setPanelTechId] = useState<string>('n-topcon');
  const [panelEfficiencyPct, setPanelEfficiencyPct] = useState<number>(22.8);
  const [performanceRatio, setPerformanceRatio] = useState<number>(0.8);
  const [manualObstructionLossPct, setManualObstructionLossPct] = useState<number>(5);
  const [overhangRatio, setOverhangRatio] = useState<number>(
    passiveShadingSync?.overhangRatio ?? 0.55
  );
  const [finRatio, setFinRatio] = useState<number>(passiveShadingSync?.finRatio ?? 0.4);

  // Keep coordinates & passive shading automatically synchronized when upstream site climate or passive simulator updates
  useEffect(() => {
    setLatInput(Number(siteLatDeg.toFixed(2)));
    setLngInput(Number(siteLngDeg.toFixed(2)));
  }, [siteLatDeg, siteLngDeg]);

  useEffect(() => {
    if (!passiveShadingSync) return;
    setOverhangRatio(passiveShadingSync.overhangRatio);
    setFinRatio(passiveShadingSync.finRatio);
  }, [passiveShadingSync]);

  const handleSelectTechPreset = (techId: string) => {
    setPanelTechId(techId);
    const preset = PV_TECHNOLOGIES.find((t) => t.id === techId);
    if (preset) {
      setPanelEfficiencyPct(Number((preset.efficiency * 100).toFixed(1)));
    }
  };

  const handleSyncFromPassive = () => {
    const nextLat = Number((passiveShadingSync?.signedLat ?? siteLatDeg).toFixed(2));
    const nextLng = Number(siteLngDeg.toFixed(2));
    const nextOverhang = passiveShadingSync?.overhangRatio ?? 0.55;
    const nextFin = passiveShadingSync?.finRatio ?? 0.4;
    setLatInput(nextLat);
    setLngInput(nextLng);
    setOverhangRatio(nextOverhang);
    setFinRatio(nextFin);
    setOrientation(nextLat <= 0 ? 'N' : 'S');
    setTiltDeg(Math.max(5, Math.min(20, Math.round(Math.abs(nextLat) + 3))));
    onNotify?.(
      'Data Tapak & Simulator Pasif Disinkronkan',
      `Koordinat ${nextLat.toFixed(2)}°, ${nextLng.toFixed(2)}° · Peneduhan P/H ${nextOverhang.toFixed(2)} / Pf/W ${nextFin.toFixed(2)} diterapkan.`
    );
  };

  const result = useMemo(
    () =>
      calculateSolarPvPotential({
        signedLatDeg: latInput,
        signedLngDeg: lngInput,
        mountingType,
        orientation,
        tiltDeg,
        arrayAreaM2,
        panelTechId,
        customEfficiencyPct: panelEfficiencyPct,
        performanceRatio,
        overhangRatio,
        finRatio,
        manualObstructionLossPct,
        measuredSolarMj: hasLiveSiteClimate ? siteAvgSolarMj : null,
        buildingMonthlyKwh: ikeTotalMonthlyKwh,
        buildingAreaM2: ikeAreaM2,
        tariffRpPerKwh: ikeTariffRpPerKwh,
        emissionFactorKgPerKwh: ikeEmissionFactor,
      }),
    [
      latInput,
      lngInput,
      mountingType,
      orientation,
      tiltDeg,
      arrayAreaM2,
      panelTechId,
      panelEfficiencyPct,
      performanceRatio,
      overhangRatio,
      finRatio,
      manualObstructionLossPct,
      hasLiveSiteClimate,
      siteAvgSolarMj,
      ikeTotalMonthlyKwh,
      ikeAreaM2,
      ikeTariffRpPerKwh,
      ikeEmissionFactor,
    ]
  );

  const selectedTech =
    PV_TECHNOLOGIES.find((t) => t.id === panelTechId) || PV_TECHNOLOGIES[0];
  const meetsEfAfterPv = result.netIkeMonthAfterPv <= ikeCriteria.ef;

  const solarAuditInitRef = React.useRef(false);
  useEffect(() => {
    if (!solarAuditInitRef.current) {
      solarAuditInitRef.current = true;
      return;
    }
    const timer = window.setTimeout(() => {
      void recordSilentActivityAudit({
        actionType: 'CALC_UPDATE',
        calcType: 'SOLAR',
        city: passiveShadingSync?.siteName || siteCityName,
        typologyName: `${selectedTech.name} · ${mountingType}`,
        areaM2: arrayAreaM2,
        primaryMetric: result.annualPvKwh,
        metricLabel: `${Math.round(result.annualPvKwh).toLocaleString('id-ID')} kWh/thn`,
        pass: meetsEfAfterPv,
        summary: `PLTS ${result.capacityKwp.toFixed(1)} kWp · ${Math.round(result.annualPvKwh).toLocaleString('id-ID')} kWh/thn · Offset ${result.solarOffsetPct.toFixed(1)}%`,
        parameters: {
          latInput,
          lngInput,
          mountingType,
          orientation,
          tiltDeg,
          arrayAreaM2,
          panelTechId,
          panelEfficiencyPct,
          performanceRatio,
        },
      });
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [
    passiveShadingSync?.siteName,
    siteCityName,
    selectedTech.name,
    mountingType,
    arrayAreaM2,
    result.annualPvKwh,
    result.capacityKwp,
    result.solarOffsetPct,
    meetsEfAfterPv,
    latInput,
    lngInput,
    orientation,
    tiltDeg,
    panelTechId,
    panelEfficiencyPct,
    performanceRatio,
  ]);

  return (
    <div className="space-y-6">
      {/* Live SiteClimateSummary + PassiveShadingSyncData Ribbon */}
      <div className="rounded-2xl border border-[#E4DFD5] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-4 sm:p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#1E5643] dark:text-[#34D399]">
            <Sun className="w-4 h-4 shrink-0" />
            <span>Sinkronisasi Koordinat Tapak, Insolasi Lokal &amp; Faktor Peneduhan Pasif</span>
          </div>
          <p className="text-xs text-[#515C55] dark:text-[#A4B0A9] font-mono-data">
            {passiveShadingSync?.siteName || siteCityName} · {latInput.toFixed(2)}°,{' '}
            {lngInput.toFixed(2)}° · Insolasi {result.localInsolationKwhM2Day.toFixed(2)} kWh/m²/hr
            {' · '}Faktor Bayangan {result.shadingFactor.toFixed(2)} · P/H {overhangRatio.toFixed(2)} / Pf/W {finRatio.toFixed(2)}
          </p>
        </div>

        <button
          type="button"
          onClick={handleSyncFromPassive}
          className="px-3.5 py-2 rounded-xl border border-[#1E5643]/35 dark:border-[#34D399]/35 bg-[#EDF5F1] dark:bg-[#152821] hover:border-[#1E5643] dark:hover:border-[#34D399] text-xs font-medium text-[#1E5643] dark:text-[#34D399] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Sinkronkan Tapak &amp; Pasif</span>
        </button>
      </div>

      {/* Main 12-Column Responsive Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN (5/12): Coordinates/Insolation, Geometry, Shading & User-Defined PV Specs */}
        <div className="xl:col-span-5 xl:sticky xl:top-20 space-y-5">
          {/* Card 1: Location Coordinates, Insolation & Geometry */}
          <div className="rounded-2xl border border-[#E4DFD5] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-5 sm:p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-[#ECE7DD] dark:border-[#222B26] pb-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                <Compass className="w-4 h-4 text-[#1E5643] dark:text-[#34D399]" />
                <span>Koordinat Insolasi, Orientasi &amp; Kemiringan</span>
              </div>
              <span className="font-mono-data text-[11px] text-[#1E5643] dark:text-[#34D399]">
                Optimal: {result.optimalTiltDeg}° {result.optimalAzimuthLabel}
              </span>
            </div>

            {/* Latitude & Longitude Inputs (Synced from SiteClimateSummary) */}
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1.5 text-xs">
                <span className="font-medium text-[#39433D] dark:text-[#C5D0C9] inline-flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-[#1E5643] dark:text-[#34D399]" />
                  <span>Lintang</span>
                </span>
                <input
                  type="number"
                  step="0.01"
                  min={-45}
                  max={45}
                  value={latInput}
                  onChange={(e) => setLatInput(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#F7F5F0] dark:bg-[#0D110F] border border-[#E4DFD5] dark:border-[#2A352F] font-mono-data text-sm text-[#171B18] dark:text-[#EEF1EF]"
                />
              </label>

              <label className="space-y-1.5 text-xs">
                <span className="font-medium text-[#39433D] dark:text-[#C5D0C9]">
                  Bujur
                </span>
                <input
                  type="number"
                  step="0.01"
                  min={-180}
                  max={180}
                  value={lngInput}
                  onChange={(e) => setLngInput(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#F7F5F0] dark:bg-[#0D110F] border border-[#E4DFD5] dark:border-[#2A352F] font-mono-data text-sm text-[#171B18] dark:text-[#EEF1EF]"
                />
              </label>
            </div>

            <div className="rounded-xl bg-[#FAF8F4] dark:bg-[#0F1412] border border-[#E4DFD5] dark:border-[#222B26] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
              <span className="text-[#515C55] dark:text-[#A4B0A9]">
                Insolasi Lokal Terhitung · {result.insolationSource === 'site-climate' ? 'Site Climate' : 'Model Geo'}
              </span>
              <span className="font-mono-data font-semibold text-[#1E5643] dark:text-[#34D399]">
                {result.localInsolationKwhM2Day.toFixed(2)} kWh/m²/hari
              </span>
            </div>

            {/* Mounting Type Selector */}
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-[#39433D] dark:text-[#C5D0C9]">
                Tipe Pemasangan PLTS
              </span>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { key: 'roof-tilted', label: 'Atap Miring' },
                    { key: 'roof-flat', label: 'Dak Datar (5°)' },
                    { key: 'bipv-facade', label: 'BIPV Fasad' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setMountingType(opt.key)}
                    className={`px-2.5 py-2.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                      mountingType === opt.key
                        ? 'bg-[#1E5643] dark:bg-[#34D399] border-[#1E5643] dark:border-[#34D399] text-white dark:text-[#0B1411]'
                        : 'bg-[#F7F5F0] dark:bg-[#0D110F] border-[#E4DFD5] dark:border-[#242D28] text-[#424D46] dark:text-[#A4B0A9] hover:border-[#1E5643]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-end">
              <label className="space-y-1.5 text-xs">
                <span className="font-medium text-[#39433D] dark:text-[#C5D0C9]">
                  Orientasi Permukaan Panel
                </span>
                <select
                  value={orientation}
                  onChange={(e) => setOrientation(e.target.value as PvOrientationKey)}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#F7F5F0] dark:bg-[#0D110F] border border-[#E4DFD5] dark:border-[#2A352F] text-sm text-[#171B18] dark:text-[#EEF1EF]"
                >
                  {PV_ORIENTATIONS.map((o) => (
                    <option key={o.key} value={o.key}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </label>

              {mountingType === 'roof-tilted' ? (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#39433D] dark:text-[#C5D0C9]">
                      Kemiringan
                    </span>
                    <span className="font-mono-data font-semibold text-[#1E5643] dark:text-[#34D399]">
                      {tiltDeg}°
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={45}
                    step={1}
                    value={tiltDeg}
                    onChange={(e) => setTiltDeg(Number(e.target.value))}
                    className="w-full"
                  />
                </div>
              ) : (
                <div className="rounded-xl bg-[#F7F5F0] dark:bg-[#0D110F] border border-[#E4DFD5] dark:border-[#222B26] px-3 py-2.5 text-xs font-mono-data text-[#515C55] dark:text-[#A4B0A9]">
                  Tilt tetap: {mountingType === 'roof-flat' ? '5° (Drainase)' : '90° (Vertikal)'}
                </div>
              )}
            </div>

            {/* Shading Factor Derived from PassiveShadingSyncData + Obstruction */}
            <div className="rounded-xl bg-[#F7F5F0] dark:bg-[#0D110F] border border-[#E4DFD5] dark:border-[#222B26] p-3.5 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                  Faktor Peneduhan
                </span>
                <span className="font-mono-data font-semibold text-[#B85D38] dark:text-[#F09A79]">
                  SF {result.shadingFactor.toFixed(2)} · −{result.shadingDeratePct}%
                </span>
              </div>
              <p className="text-[11px] text-[#515C55] dark:text-[#A4B0A9] leading-relaxed">
                Geometri Simulator Pasif · overstek P/H {overhangRatio.toFixed(2)}, sirip Pf/W{' '}
                {finRatio.toFixed(2)}
                {passiveShadingSync ? `, reduksi SHGC −${passiveShadingSync.avgShgcReductionPct}%` : ''}:{' '}
                <strong className="font-mono-data text-[#171B18] dark:text-[#EEF1EF]">
                  −{result.passiveShadingImpactPct}%
                </strong>
                .
              </p>
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[#515C55] dark:text-[#A4B0A9]">
                    Rugi bayangan gedung sekitar / debu
                  </span>
                  <span className="font-mono-data font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                    {manualObstructionLossPct}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={40}
                  step={1}
                  value={manualObstructionLossPct}
                  onChange={(e) => setManualObstructionLossPct(Number(e.target.value))}
                  className="w-full"
                />
              </div>
            </div>
          </div>

          {/* Card 2: User-Defined PV Area & Efficiency Specs */}
          <div className="rounded-2xl border border-[#E4DFD5] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-5 sm:p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-[#ECE7DD] dark:border-[#222B26] pb-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                <Zap className="w-4 h-4 text-[#1E5643] dark:text-[#34D399]" />
                <span>Luas Area &amp; Efisiensi Panel PV</span>
              </div>
              <span className="font-mono-data text-xs font-semibold text-[#1E5643] dark:text-[#34D399]">
                {result.capacityKwp.toFixed(1)} kWp
              </span>
            </div>

            <label className="block space-y-1.5 text-xs">
              <span className="font-medium text-[#39433D] dark:text-[#C5D0C9]">
                Preset Teknologi Modul
              </span>
              <select
                value={panelTechId}
                onChange={(e) => handleSelectTechPreset(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F5F0] dark:bg-[#0D110F] border border-[#E4DFD5] dark:border-[#2A352F] text-sm text-[#171B18] dark:text-[#EEF1EF]"
              >
                {PV_TECHNOLOGIES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-[#647068] dark:text-[#8E9B93] pt-0.5">
                {selectedTech.note}
              </p>
            </label>

            {/* User-Defined PV Area Input + Slider */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-[#39433D] dark:text-[#C5D0C9]">
                  Luas Panel PV · {lbl.area}
                </span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={10}
                    max={5000}
                    step={10}
                    value={arrayAreaM2}
                    onChange={(e) => setArrayAreaM2(Math.max(10, Number(e.target.value) || 10))}
                    className="w-24 px-2.5 py-1 rounded-lg bg-[#F7F5F0] dark:bg-[#0D110F] border border-[#E4DFD5] dark:border-[#2A352F] font-mono-data text-xs text-right text-[#171B18] dark:text-[#EEF1EF]"
                  />
                  <span className="font-mono-data text-[11px] text-[#647068]">m²</span>
                </div>
              </div>
              <input
                type="range"
                min={20}
                max={2000}
                step={10}
                value={Math.min(2000, arrayAreaM2)}
                onChange={(e) => setArrayAreaM2(Number(e.target.value))}
                className="w-full"
              />
              {unitSystem === 'imperial' && (
                <p className="font-mono-data text-[10.5px] text-[#647068] dark:text-[#8E9B93]">
                  ≈ {Math.round(toDisplayArea(arrayAreaM2, unitSystem)).toLocaleString('id-ID')} {lbl.area}
                </p>
              )}
            </div>

            {/* User-Defined Panel Efficiency (%) Slider */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#39433D] dark:text-[#C5D0C9]">
                  Efisiensi Modul PV
                </span>
                <span className="font-mono-data font-semibold text-[#1E5643] dark:text-[#34D399]">
                  {panelEfficiencyPct.toFixed(1)}%
                </span>
              </div>
              <input
                type="range"
                min={10}
                max={26}
                step={0.1}
                value={panelEfficiencyPct}
                onChange={(e) => setPanelEfficiencyPct(Number(e.target.value))}
                className="w-full"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#39433D] dark:text-[#C5D0C9]">
                  Performance Ratio Sistem
                </span>
                <span className="font-mono-data font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                  {(performanceRatio * 100).toFixed(0)}%
                </span>
              </div>
              <input
                type="range"
                min={70}
                max={86}
                step={1}
                value={Math.round(performanceRatio * 100)}
                onChange={(e) => setPerformanceRatio(Number(e.target.value) / 100)}
                className="w-full"
              />
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN (7/12): KPI Dashboard, Annual Output vs Building Load Comparison Chart, & 12-Month Seasonal Chart */}
        <div className="xl:col-span-7 space-y-5">
          {/* 4-Card KPI Strip (2-col on mobile, 4-col on lg+) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="rounded-2xl border border-[#E4DFD5] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-4 shadow-sm space-y-1">
              <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">Output PLTS Tahunan</p>
              <p className="font-mono-data text-lg sm:text-xl font-semibold text-[#1E5643] dark:text-[#34D399]">
                {Math.round(result.annualPvKwh).toLocaleString('id-ID')}
              </p>
              <p className="font-mono-data text-[10.5px] text-[#647068] dark:text-[#8E9B93]">
                kWh/thn · {Math.round(result.specificYieldKwhPerKwp)} kWh/kWp
              </p>
            </div>

            <div className="rounded-2xl border border-[#E4DFD5] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-4 shadow-sm space-y-1">
              <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">Offset Beban Gedung</p>
              <p className="font-mono-data text-lg sm:text-xl font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                {result.solarOffsetPct.toFixed(1)}%
              </p>
              <p className="font-mono-data text-[10.5px] text-[#647068] dark:text-[#8E9B93]">
                dari {(result.annualBuildingKwh / 1000).toFixed(1)} MWh/thn
              </p>
            </div>

            <div className="rounded-2xl border border-[#E4DFD5] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-4 shadow-sm space-y-1">
              <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">IKE Neto Pasca-PLTS</p>
              <p
                className={`font-mono-data text-lg sm:text-xl font-semibold ${
                  meetsEfAfterPv
                    ? 'text-[#1E5643] dark:text-[#34D399]'
                    : 'text-[#B85D38] dark:text-[#F09A79]'
                }`}
              >
                {toDisplayIke(result.netIkeMonthAfterPv, unitSystem).toFixed(2)}
              </p>
              <p className="font-mono-data text-[10.5px] text-[#647068] dark:text-[#8E9B93]">
                {lbl.ikeMonth} · ≤{toDisplayIke(ikeCriteria.ef, unitSystem).toFixed(1)}
              </p>
            </div>

            <div className="rounded-2xl border border-[#E4DFD5] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-4 shadow-sm space-y-1">
              <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">Hemat PLN &amp; Payback</p>
              <p className="font-mono-data text-base sm:text-lg font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                {formatRupiahCompact(result.annualSavingsRp)}
              </p>
              <p className="font-mono-data text-[10.5px] text-[#1E5643] dark:text-[#34D399]">
                Payback {result.paybackYears.toFixed(1)} thn · −
                {toDisplayCo2Ton(result.annualCo2AvoidedTon, unitSystem).toFixed(1)} {lbl.co2Ton}
              </p>
            </div>
          </div>

          {/* Chart 1: Direct Annual PV Output (kWh) vs Total Building Energy Load (kWh) Comparison */}
          <div className="rounded-2xl border border-[#E4DFD5] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-5 sm:p-6 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                  <BarChart3 className="w-4 h-4 text-[#1E5643] dark:text-[#34D399]" />
                  <span>Perbandingan Tahunan: Output PLTS vs Total Beban Energi Gedung</span>
                </div>
                <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
                  Membandingkan total produksi listrik PLTS terhadap beban tahunan dari kalkulator IKE · {ikeCriteria.name}.
                </p>
              </div>
              <span className="font-mono-data text-[11px] px-2.5 py-1 rounded-full bg-[#EDF5F1] dark:bg-[#152821] text-[#1E5643] dark:text-[#6EE7B7] font-semibold">
                Cakupan Surya {result.solarOffsetPct.toFixed(1)}%
              </span>
            </div>

            <div className="w-full h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={result.annualComparison}
                  layout="vertical"
                  margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E4DFD5" horizontal={false} />
                  <XAxis
                    type="number"
                    tick={{ fontSize: 10, fontFamily: 'JetBrains Mono', fill: '#647068' }}
                    axisLine={{ stroke: '#E4DFD5' }}
                    tickLine={false}
                    tickFormatter={(v: number) =>
                      v >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(v)
                    }
                  />
                  <YAxis
                    type="category"
                    dataKey="shortLabel"
                    width={96}
                    tick={{ fontSize: 11, fontFamily: 'Inter', fill: '#39433D', fontWeight: 500 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(30, 86, 67, 0.05)' }}
                    content={({ active, payload }) => {
                      if (!active || !payload || !payload[0]) return null;
                      const d = payload[0].payload as {
                        label: string;
                        kwh: number;
                        note: string;
                      };
                      return (
                        <div className="rounded-xl border border-[#E4DFD5] dark:border-[#2A352F] bg-white dark:bg-[#141A17] px-3.5 py-2.5 shadow-md text-xs space-y-1">
                          <p className="font-semibold text-[#171B18] dark:text-[#EEF1EF]">{d.label}</p>
                          <p className="font-mono-data font-bold text-[#1E5643] dark:text-[#34D399]">
                            {d.kwh.toLocaleString('id-ID')} kWh/thn
                          </p>
                          <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">{d.note}</p>
                        </div>
                      );
                    }}
                  />
                  <Bar dataKey="kwh" name="Energi Tahunan" radius={[0, 6, 6, 0]} barSize={28}>
                    {result.annualComparison.map((entry) => (
                      <Cell key={entry.shortLabel} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Chart 2: 12-Month Solar PV Production vs Building Seasonal Energy Demand */}
          <div className="rounded-2xl border border-[#E4DFD5] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-5 sm:p-6 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <p className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                  Profil Musiman 12 Bulan: Output PLTS vs Beban Listrik Gedung
                </p>
                <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
                  Fluktuasi radiasi tropis bulanan dibandingkan profil kebutuhan energi gedung.
                </p>
              </div>
              <span className="font-mono-data text-[11px] text-[#515C55] dark:text-[#A4B0A9]">
                η {result.panelEfficiencyPct.toFixed(1)}% · SF {result.shadingFactor.toFixed(2)}
              </span>
            </div>

            <div className="w-full h-60 sm:h-68">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={result.monthlySeries}
                  margin={{ top: 10, right: 10, left: 0, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E4DFD5" vertical={false} />
                  <XAxis
                    dataKey="month"
                    tick={{ fontSize: 11, fontFamily: 'JetBrains Mono', fill: '#647068' }}
                    axisLine={{ stroke: '#E4DFD5' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 10, fontFamily: 'JetBrains Mono', fill: '#647068' }}
                    axisLine={false}
                    tickLine={false}
                    width={48}
                    tickFormatter={(v: number) =>
                      v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(v)
                    }
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload || !payload[0]) return null;
                      const d = payload[0].payload as {
                        month: string;
                        poaKwhM2Day: number;
                        pvKwh: number;
                        buildingLoadKwh: number;
                        netGridKwh: number;
                        offsetPct: number;
                      };
                      return (
                        <div className="rounded-xl border border-[#E4DFD5] dark:border-[#2A352F] bg-white dark:bg-[#141A17] px-3.5 py-2.5 shadow-md text-xs space-y-1 font-mono-data">
                          <p className="font-sans font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                            Bulan {d.month} · Radiasi POA {d.poaKwhM2Day} kWh/m²/hr
                          </p>
                          <p className="text-[#1E5643] dark:text-[#34D399]">
                            Produksi PLTS: {d.pvKwh.toLocaleString('id-ID')} kWh
                          </p>
                          <p className="text-[#B85D38] dark:text-[#F09A79]">
                            Beban Gedung: {d.buildingLoadKwh.toLocaleString('id-ID')} kWh
                          </p>
                          <p className="text-[#515C55] dark:text-[#A4B0A9] pt-1 border-t border-[#ECE7DD] dark:border-[#222B26]">
                            Sisa Grid PLN: {d.netGridKwh.toLocaleString('id-ID')} kWh · Offset {d.offsetPct}%
                          </p>
                        </div>
                      );
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar
                    dataKey="pvKwh"
                    name="Produksi PLTS"
                    fill="#1E5643"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={26}
                  />
                  <Line
                    type="monotone"
                    dataKey="buildingLoadKwh"
                    name="Beban Listrik Gedung"
                    stroke="#B85D38"
                    strokeWidth={2.2}
                    dot={{ r: 3, fill: '#B85D38' }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Net-Zero Impact Summary + 1-Click Apply to IKE */}
          <div className="rounded-2xl border border-[#D4E6DD] dark:border-[#244336] bg-[#EDF5F1]/70 dark:bg-[#13241D] p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1 max-w-xl">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#1E5643] dark:text-[#6EE7B7]">
                <Leaf className="w-4 h-4 shrink-0" />
                <span>Dampak Energi Terbarukan terhadap Benchmark Permen ESDM 13/2012</span>
              </div>
              <p className="text-xs text-[#39433D] dark:text-[#C5D0C9] leading-relaxed">
                Sistem PLTS <strong className="font-mono-data">{result.capacityKwp.toFixed(1)} kWp</strong>{' '}
 · estimasi CapEx{' '}
                <strong className="font-mono-data">
                  {formatRupiahCompact(result.estimatedCapexRp).replace('/thn', '')}
                </strong>
                 menurunkan IKE bulanan dari{' '}
                <strong className="font-mono-data">
                  {toDisplayIke(result.baselineIkeMonth, unitSystem).toFixed(2)}
                </strong>{' '}
                menjadi{' '}
                <strong className="font-mono-data text-[#1E5643] dark:text-[#34D399]">
                  {toDisplayIke(result.netIkeMonthAfterPv, unitSystem).toFixed(2)} {lbl.ikeMonth}
                </strong>{' '}
 · {meetsEfAfterPv ? 'memenuhi zona Efisien' : 'mendekati target Efisien'}.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1 text-[11px] font-mono-data text-[#1E5643] dark:text-[#6EE7B7]">
                <TrendingDown className="w-3.5 h-3.5" />−
                {Math.round(result.monthlyAvgPvKwh).toLocaleString('id-ID')} kWh/bln
              </span>
              <button
                type="button"
                onClick={() =>
                  onApplyPvOffsetToIke(Math.round(result.monthlyAvgPvKwh), result.solarOffsetPct)
                }
                className="px-4 py-2.5 rounded-xl bg-[#1E5643] hover:bg-[#164233] dark:bg-[#34D399] dark:hover:bg-[#10B981] text-white dark:text-[#0B1411] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Terapkan Offset PLTS ke IKE</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
