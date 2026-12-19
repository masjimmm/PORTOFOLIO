import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Droplets,
  Fan,
  RotateCcw,
  Save,
  Shirt,
  Thermometer,
  UserCheck,
  Wind,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { SiteClimateSummary } from '../utils/siteClimateFetcher';
import { logCalculatorSubmissionToAdminDb, syncToGoogleSheets } from '../utils/ottvSync';
import { recordSilentActivityAudit } from '../utils/silentAuditLog';

interface ThermalComfortModuleProps {
  syncedSiteClimate?: SiteClimateSummary | null;
  ottvCity: string;
  userUid?: string | null;
  userEmail?: string | null;
  userName?: string;
  isSignedIn: boolean;
  onRequireAuthForExport?: (label: string) => boolean;
  onNotify?: (title: string, msg: string) => void;
}

interface ClothingOption {
  id: string;
  label: string;
  sublabel: string;
  clo: number;
}

const TOP_GARMENTS: ClothingOption[] = [
  { id: 'kaos_tipis_pendek', label: 'Kaos Tipis Lengan Pendek', sublabel: 'Katun ringan / t-shirt tropis', clo: 0.09 },
  { id: 'kemeja_pendek', label: 'Kemeja Kerja Lengan Pendek', sublabel: 'Kemeja batik / kantor ringan', clo: 0.15 },
  { id: 'kaos_tebal_pendek', label: 'Kaos Tebal / Polo Berat', sublabel: 'Kain tebal / polo rajut', clo: 0.20 },
  { id: 'kemeja_panjang', label: 'Kemeja Lengan Panjang', sublabel: 'Kemeja kerja formal / flanel', clo: 0.25 },
  { id: 'sweater_tebal', label: 'Kaos Tebal + Sweater / Jaket', sublabel: 'Lapisan hangat lengan panjang', clo: 0.36 },
  { id: 'jas_blazer', label: 'Kemeja + Jas / Blazer Kantor', sublabel: 'Setelan formal ruang ber-AC dingin', clo: 0.48 },
];

const BOTTOM_GARMENTS: ClothingOption[] = [
  { id: 'celana_pendek', label: 'Celana Pendek / Santai', sublabel: 'Rumah tinggal / area semi-terbuka', clo: 0.06 },
  { id: 'celana_tipis_rok', label: 'Celana Kain Tipis / Rok', sublabel: 'Bahan ringan bernapas', clo: 0.15 },
  { id: 'celana_panjang_kerja', label: 'Celana Panjang Kerja / Chino', sublabel: 'Standar perkantoran tropis', clo: 0.24 },
  { id: 'celana_jeans_tebal', label: 'Celana Jeans / Bahan Tebal', sublabel: 'Insulasi kaki lebih tinggi', clo: 0.28 },
];

const FOOTWEAR_CHAIR: ClothingOption[] = [
  { id: 'sandal_tanpa', label: 'Tanpa Alas Kaki / Sandal', sublabel: 'Rumah / ruang santai', clo: 0.02 },
  { id: 'sepatu_kauskaki', label: 'Sepatu + Kaus Kaki Tipis', sublabel: 'Kantor / kampus', clo: 0.05 },
  { id: 'sepatu_kursi_busa', label: 'Sepatu + Kursi Kantor Berbusa', sublabel: 'Duduk lama di kursi berlapis', clo: 0.15 },
];

const ACTIVITY_OPTIONS = [
  { id: 'duduk_santai', label: 'Duduk Santai / Istirahat', met: 1.0, desc: 'Membaca, rapat pasif, ruang tunggu' },
  { id: 'kerja_kantor', label: 'Kerja Meja / Mengetik', met: 1.2, desc: 'Arsitek, staf kantor, mahasiswa' },
  { id: 'berdiri_ringan', label: 'Berdiri Santai / Mengajar', met: 1.4, desc: 'Presentasi, dosen, resepsionis' },
  { id: 'berjalan_ruang', label: 'Berjalan di Dalam Ruang', met: 1.7, desc: 'Inspeksi ruang, aktivitas klinis' },
  { id: 'aktivitas_aktif', label: 'Aktivitas Fisik Ringan', met: 2.0, desc: 'Workshop, laboratorium aktif, dapur' },
];

const THERMAL_SENSATION_SCALE = [
  { val: -3, label: 'Dingin', short: '-3', tone: 'text-sky-700 dark:text-sky-300' },
  { val: -2, label: 'Sejuk', short: '-2', tone: 'text-cyan-700 dark:text-cyan-300' },
  { val: -1, label: 'Agak Sejuk', short: '-1', tone: 'text-teal-700 dark:text-teal-300' },
  { val: 0, label: 'Nyaman / Netral', short: '0', tone: 'text-[#1E5643] dark:text-[#34D399]' },
  { val: 1, label: 'Agak Hangat', short: '+1', tone: 'text-amber-700 dark:text-amber-300' },
  { val: 2, label: 'Hangat', short: '+2', tone: 'text-orange-700 dark:text-orange-300' },
  { val: 3, label: 'Panas', short: '+3', tone: 'text-[#B85D38] dark:text-[#F09A79]' },
];

/**
 * Exact ISO 7730 / ASHRAE 55 Fanger PMV & PPD solver.
 */
function calculateFangerPmvPpd(
  ta: number,
  tr: number,
  vel: number,
  rh: number,
  met: number,
  clo: number
): { pmv: number; ppd: number; top: number; tcl: number } {
  const pa = (rh / 100) * 10 * Math.exp(16.6536 - 4030.183 / (ta + 235));
  const icl = 0.155 * clo;
  const m = met * 58.15;
  const w = 0; // external work ~0 for office/indoor occupants
  const mw = m - w;
  const fcl = icl <= 0.078 ? 1 + 1.29 * icl : 1.05 + 0.645 * icl;
  const hcf = 12.1 * Math.sqrt(Math.max(0.01, vel));
  const taa = ta + 273;
  const tra = tr + 273;

  // Iterative clothing surface temperature solver (ISO 7730 Annex D)
  let tcla = taa + (35.5 - ta) / (3.5 * icl + 0.1);
  const p1 = icl * fcl;
  const p2 = p1 * 3.96;
  const p3 = p1 * 100;
  const p4 = p1 * taa;
  const p5 = 308.7 - 0.028 * mw + p2 * Math.pow(tra / 100, 4);

  let xn = tcla / 100;
  let xf = xn;
  let hc = hcf;
  for (let i = 0; i < 150; i++) {
    xf = (xf + xn) / 2;
    const hcn = 2.38 * Math.pow(Math.abs(100 * xf - taa), 0.25);
    hc = hcf > hcn ? hcf : hcn;
    xn = (p5 + p4 * hc - p2 * Math.pow(xf, 4)) / (100 + p3 * hc);
    if (Math.abs(xn - xf) < 0.00015) break;
  }
  const tcl = 100 * xn - 273;

  const hl1 = 3.05 * 0.001 * (5733 - 6.99 * mw - pa);
  const hl2 = mw > 58.15 ? 0.42 * (mw - 58.15) : 0;
  const hl3 = 1.7 * 0.00001 * m * (5867 - pa);
  const hl4 = 0.0014 * m * (34 - ta);
  const hl5 = 3.96 * fcl * (Math.pow(xn, 4) - Math.pow(tra / 100, 4));
  const hl6 = fcl * hc * (tcl - ta);

  const ts = 0.303 * Math.exp(-0.036 * m) + 0.028;
  const pmvRaw = ts * (mw - hl1 - hl2 - hl3 - hl4 - hl5 - hl6);
  const pmv = Math.max(-3.0, Math.min(3.0, pmvRaw));
  const ppd = 100 - 95 * Math.exp(-0.03353 * Math.pow(pmv, 4) - 0.2179 * Math.pow(pmv, 2));

  // Operative temperature weighted by air speed (ASHRAE 55)
  const aFactor = vel < 0.2 ? 0.5 : vel <= 0.6 ? 0.6 : 0.7;
  const top = aFactor * ta + (1 - aFactor) * tr;

  return {
    pmv: Number(pmv.toFixed(2)),
    ppd: Number(Math.min(100, Math.max(5, ppd)).toFixed(1)),
    top: Number(top.toFixed(1)),
    tcl: Number(tcl.toFixed(1)),
  };
}

export const ThermalComfortModule: React.FC<ThermalComfortModuleProps> = ({
  syncedSiteClimate,
  ottvCity,
  userUid,
  userEmail,
  userName,
  isSignedIn,
  onRequireAuthForExport,
  onNotify,
}) => {
  // Room & microclimate inputs
  const [spaceName, setSpaceName] = useState('Ruang Kerja Studio Tropis');
  const [ventilationMode, setVentilationMode] = useState<'ac' | 'hybrid' | 'natural'>('hybrid');
  const [airTempC, setAirTempC] = useState<number>(() =>
    syncedSiteClimate ? Math.min(32, Math.max(22, Number((syncedSiteClimate.avgTempC - 2.5).toFixed(1)))) : 26.2
  );
  const [mrtC, setMrtC] = useState<number>(() =>
    syncedSiteClimate ? Math.min(34, Math.max(22, Number((syncedSiteClimate.avgTempC - 1.5).toFixed(1)))) : 27.0
  );
  const [relHumidity, setRelHumidity] = useState<number>(() =>
    syncedSiteClimate ? Math.min(85, Math.max(40, Math.round(syncedSiteClimate.avgHumidityPct - 10))) : 62
  );
  const [airVelMs, setAirVelMs] = useState<number>(0.35);

  // Occupant interactive questionnaire (clothing, activity, subjective comfort vote)
  const [topId, setTopId] = useState<string>('kemeja_pendek');
  const [bottomId, setBottomId] = useState<string>('celana_panjang_kerja');
  const [footId, setFootId] = useState<string>('sepatu_kursi_busa');
  const [activityId, setActivityId] = useState<string>('kerja_kantor');
  const [manualCloOverride, setManualCloOverride] = useState<number | null>(null);
  const [manualMetOverride, setManualMetOverride] = useState<number | null>(null);
  const [subjectiveVote, setSubjectiveVote] = useState<number>(0);
  const [airPreference, setAirPreference] = useState<'more_air' | 'keep' | 'less_air'>('keep');
  const [savingLog, setSavingLog] = useState(false);

  const selectedTop = TOP_GARMENTS.find((g) => g.id === topId) || TOP_GARMENTS[1];
  const selectedBottom = BOTTOM_GARMENTS.find((g) => g.id === bottomId) || BOTTOM_GARMENTS[2];
  const selectedFoot = FOOTWEAR_CHAIR.find((g) => g.id === footId) || FOOTWEAR_CHAIR[2];
  const selectedActivity = ACTIVITY_OPTIONS.find((a) => a.id === activityId) || ACTIVITY_OPTIONS[1];

  // Underwear baseline 0.04 clo + top + bottom + footwear/chair (or fine-tuned ASHRAE 55 clo)
  const garmentClo = useMemo(
    () => Number((0.04 + selectedTop.clo + selectedBottom.clo + selectedFoot.clo).toFixed(2)),
    [selectedTop, selectedBottom, selectedFoot]
  );
  const totalClo = manualCloOverride !== null ? manualCloOverride : garmentClo;
  const effectiveMet = manualMetOverride !== null ? manualMetOverride : selectedActivity.met;

  const fanger = useMemo(
    () =>
      calculateFangerPmvPpd(
        airTempC,
        mrtC,
        airVelMs,
        relHumidity,
        effectiveMet,
        totalClo
      ),
    [airTempC, mrtC, airVelMs, relHumidity, effectiveMet, totalClo]
  );

  // Dynamic Visual Clothing Adjustment Engine (short sleeves vs long sleeves for tropical conditions)
  const clothingAdvisor = useMemo(() => {
    const candidates: {
      id: string;
      topId: string;
      bottomId: string;
      sleeveMode: 'short' | 'breathable' | 'long' | 'layered';
      badge: string;
      headline: string;
      detail: string;
      clo: number;
    }[] = [
      {
        id: 'ultra_short',
        topId: 'kaos_tipis_pendek',
        bottomId: 'celana_pendek',
        sleeveMode: 'short',
        badge: 'Lengan Pendek · Kaos Tipis',
        headline: 'Ganti ke Kaos Tipis Lengan Pendek & Celana Ringan',
        detail: 'Suhu tropis cukup hangat; kurangi lapisan kain untuk melepas panas tubuh lebih cepat.',
        clo: Number((0.04 + 0.09 + 0.06 + selectedFoot.clo).toFixed(2)),
      },
      {
        id: 'tropical_short',
        topId: 'kemeja_pendek',
        bottomId: 'celana_tipis_rok',
        sleeveMode: 'breathable',
        badge: 'Lengan Pendek · Kemeja Tropis',
        headline: 'Gunakan Kemeja/Batik Lengan Pendek & Bahan Bernapas',
        detail: 'Kombinasi ideal perkantoran tropis Indonesia dengan AC 25–27 °C atau ventilasi hibrida.',
        clo: Number((0.04 + 0.15 + 0.15 + selectedFoot.clo).toFixed(2)),
      },
      {
        id: 'office_long',
        topId: 'kemeja_panjang',
        bottomId: 'celana_panjang_kerja',
        sleeveMode: 'long',
        badge: 'Lengan Panjang · Kemeja Kerja',
        headline: 'Kenakan Kemeja Lengan Panjang & Celana Panjang',
        detail: 'Udara ruang cukup sejuk; lengan panjang menjaga kenyamanan tanpa menaikkan konsumsi AC.',
        clo: Number((0.04 + 0.25 + 0.24 + selectedFoot.clo).toFixed(2)),
      },
      {
        id: 'cool_layered',
        topId: 'sweater_tebal',
        bottomId: 'celana_panjang_kerja',
        sleeveMode: 'layered',
        badge: 'Lengan Panjang · Lapisan Hangat',
        headline: 'Tambahkan Sweater / Outerwear Lengan Panjang',
        detail: 'Ruang ber-AC sangat dingin (over-cooled); lapisan hangat mencegah sensasi kedinginan.',
        clo: Number((0.04 + 0.36 + 0.24 + selectedFoot.clo).toFixed(2)),
      },
    ];

    let best = candidates[1];
    let bestResult = calculateFangerPmvPpd(airTempC, mrtC, airVelMs, relHumidity, effectiveMet, best.clo);

    for (const cand of candidates) {
      const res = calculateFangerPmvPpd(airTempC, mrtC, airVelMs, relHumidity, effectiveMet, cand.clo);
      if (Math.abs(res.pmv) < Math.abs(bestResult.pmv)) {
        best = cand;
        bestResult = res;
      }
    }

    const direction: 'cooler' | 'warmer' | 'optimal' =
      fanger.pmv > 0.5 ? 'cooler' : fanger.pmv < -0.5 ? 'warmer' : 'optimal';

    return {
      direction,
      best,
      projectedPmv: bestResult.pmv,
      projectedPpd: bestResult.ppd,
      deltaClo: Number((best.clo - totalClo).toFixed(2)),
      alreadyMatched:
        manualCloOverride === null && topId === best.topId && bottomId === best.bottomId,
    };
  }, [airTempC, mrtC, airVelMs, relHumidity, effectiveMet, selectedFoot.clo, fanger.pmv, totalClo, manualCloOverride, topId, bottomId]);

  // Adaptive Tropical Neutral Temperature (Humphreys-Nicol / SNI 03-6572)
  const outdoorMeanTemp = syncedSiteClimate?.avgTempC ?? 28.4;
  const adaptiveNeutralC = Number((17.6 + 0.31 * outdoorMeanTemp).toFixed(1));
  const adaptiveMinC = Number((adaptiveNeutralC - 2.5).toFixed(1));
  const adaptiveMaxC = Number((adaptiveNeutralC + 2.5).toFixed(1));
  const withinAshrae55 = Math.abs(fanger.pmv) <= 0.5 && fanger.ppd <= 10;
  const withinTropicalBand = fanger.top >= adaptiveMinC && fanger.top <= adaptiveMaxC;
  const overallPass = ventilationMode === 'natural' ? withinTropicalBand : withinAshrae55;

  const sensationText = useMemo(() => {
    if (fanger.pmv <= -2.0) return 'Terlalu Dingin (Over-cooled)';
    if (fanger.pmv < -0.5) return 'Agak Sejuk';
    if (fanger.pmv <= 0.5) return 'Nyaman Termal (Ideal ASHRAE 55)';
    if (fanger.pmv <= 1.2) return 'Agak Hangat (Batas Adaptif Tropis)';
    if (fanger.pmv <= 2.0) return 'Hangat (Butuh Kipas / Peneduh)';
    return 'Panas (Risiko Stres Termal)';
  }, [fanger.pmv]);

  const comfortAuditInitRef = React.useRef(false);
  React.useEffect(() => {
    if (!comfortAuditInitRef.current) {
      comfortAuditInitRef.current = true;
      return;
    }
    const timer = window.setTimeout(() => {
      void recordSilentActivityAudit({
        actionType: 'CALC_UPDATE',
        calcType: 'COMFORT',
        city: syncedSiteClimate?.locationName || ottvCity,
        typologyName: `${ventilationMode.toUpperCase()} · ${selectedTop.label}`,
        areaM2: 0,
        primaryMetric: fanger.pmv,
        metricLabel: `PMV ${fanger.pmv.toFixed(2)} · PPD ${fanger.ppd}%`,
        pass: overallPass,
        summary: `Termal ${spaceName} · PMV ${fanger.pmv.toFixed(2)} · Top ${fanger.top}°C · ${totalClo} clo`,
        parameters: {
          spaceName,
          ventilationMode,
          airTempC,
          mrtC,
          relHumidity,
          airVelMs,
          totalClo,
          met: effectiveMet,
          pmv: fanger.pmv,
          ppd: fanger.ppd,
        },
      });
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [
    syncedSiteClimate?.locationName,
    ottvCity,
    ventilationMode,
    selectedTop.label,
    fanger.pmv,
    fanger.ppd,
    fanger.top,
    overallPass,
    spaceName,
    airTempC,
    mrtC,
    relHumidity,
    airVelMs,
    totalClo,
    effectiveMet,
  ]);

  // PMV vs PPD curve data for Recharts
  const pmvCurveData = useMemo(() => {
    const pts: { pmv: number; ppd: number }[] = [];
    for (let x = -3.0; x <= 3.01; x += 0.2) {
      const p = Number(x.toFixed(1));
      const ppdVal =
        100 - 95 * Math.exp(-0.03353 * Math.pow(p, 4) - 0.2179 * Math.pow(p, 2));
      pts.push({ pmv: p, ppd: Number(ppdVal.toFixed(1)) });
    }
    return pts;
  }, []);

  const recommendations = useMemo(() => {
    const list: string[] = [];
    if (fanger.pmv > 0.5) {
      if (airVelMs < 0.6) {
        list.push(
          `Tingkatkan kecepatan angin ruang dari ${airVelMs.toFixed(2)} m/s menjadi 0.60–0.80 m/s (kipas langit-langit / cross-ventilation) untuk menurunkan sensasi suhu efektif sebesar 1.8–2.5 °C tanpa menurunkan setpoint AC.`
        );
      }
      if (mrtC > airTempC + 1.0) {
        list.push(
          `Suhu radiasi rata-rata (${mrtC.toFixed(1)} °C) lebih tinggi dari suhu udara (${airTempC.toFixed(1)} °C). Tambahkan sirip peneduh luar / kaca Low-E untuk menekan beban radiasi selubung.`
        );
      }
      if (totalClo > 0.65) {
        list.push(
          `Insulasi pakaian saat ini cukup tebal (${totalClo} clo). Kebijakan busana tropis (kaos tipis/kemeja lengan pendek ~0.45 clo) akan langsung menurunkan PMV secara signifikan.`
        );
      }
      if (relHumidity > 65) {
        list.push(
          `Kelembapan relatif ${relHumidity}% tergolong tinggi; aktifkan mode dehumidifikasi atau tingkatkan pertukaran udara segar terukur.`
        );
      }
    } else if (fanger.pmv < -0.5) {
      list.push(
        `Ruang cenderung terlalu dingin (PMV ${fanger.pmv.toFixed(2)}). Naikkan setpoint AC ke 25.0–26.0 °C sesuai SNI 03-6572 untuk menghemat listrik HVAC hingga 12–18%.`
      );
    } else {
      list.push(
        `Kondisi ruang berada di zona nyaman ASHRAE 55 (PMV ${fanger.pmv.toFixed(2)}, PPD ${fanger.ppd}%). Pertahankan kombinasi suhu operatif ${fanger.top} °C dan aliran udara ${airVelMs.toFixed(2)} m/s.`
      );
    }
    const voteDiff = Math.abs(subjectiveVote - fanger.pmv);
    if (voteDiff >= 1.0) {
      list.push(
        `Persepsi subjektif penghuni (${subjectiveVote > 0 ? `+${subjectiveVote}` : subjectiveVote}) berbeda ${voteDiff.toFixed(1)} poin dari prediksi Fanger (${fanger.pmv.toFixed(2)}). Pertimbangkan aklimatisasi tropis & kontrol personal (kipas meja / bukaan jendela).`
      );
    }
    return list;
  }, [fanger, airVelMs, mrtC, airTempC, totalClo, relHumidity, subjectiveVote]);

  const applyPreset = (mode: 'ac' | 'hybrid' | 'natural') => {
    setVentilationMode(mode);
    if (mode === 'ac') {
      setAirTempC(24.5);
      setMrtC(25.2);
      setRelHumidity(54);
      setAirVelMs(0.15);
    } else if (mode === 'hybrid') {
      setAirTempC(26.5);
      setMrtC(27.0);
      setRelHumidity(60);
      setAirVelMs(0.55);
    } else {
      setAirTempC(28.5);
      setMrtC(29.2);
      setRelHumidity(70);
      setAirVelMs(0.85);
    }
  };

  const handleSaveAssessment = async () => {
    if (!isSignedIn || !userUid) {
      onRequireAuthForExport?.('Simpan Survei Kenyamanan Termal');
      return;
    }
    setSavingLog(true);
    try {
      const payloadJson = JSON.stringify({
        spaceName,
        ventilationMode,
        airTempC,
        mrtC,
        relHumidity,
        airVelMs,
        topGarment: selectedTop.label,
        bottomGarment: selectedBottom.label,
        footwearChair: selectedFoot.label,
        totalClo,
        activity: selectedActivity.label,
        met: effectiveMet,
        subjectiveVote,
        airPreference,
        pmv: fanger.pmv,
        ppd: fanger.ppd,
        top: fanger.top,
      });

      await logCalculatorSubmissionToAdminDb({
        userId: userUid,
        userEmail: userEmail || 'pengguna@greenbuildinglab.id',
        userName: userName || 'Pengguna Lab',
        calcType: 'COMFORT',
        projectName: spaceName.trim() || 'Audit Kenyamanan Termal',
        city: syncedSiteClimate?.locationName || ottvCity,
        typologyName: `${ventilationMode.toUpperCase()} · ${selectedTop.label}`,
        primaryMetric: fanger.pmv,
        targetMetric: 0.5,
        pass: overallPass,
        activeFacadesCount: 0,
        totalAreaM2: 0,
        summary: `PMV ${fanger.pmv} · PPD ${fanger.ppd}% · Top ${fanger.top}°C · ${totalClo} clo · Vote ${subjectiveVote >= 0 ? `+${subjectiveVote}` : subjectiveVote}`,
        facadesPayload: payloadJson,
      });

      void recordSilentActivityAudit({
        actionType: 'SAVE_PROJECT',
        calcType: 'COMFORT',
        city: syncedSiteClimate?.locationName || ottvCity,
        typologyName: `${ventilationMode.toUpperCase()} · ${selectedTop.label}`,
        areaM2: 0,
        primaryMetric: fanger.pmv,
        metricLabel: `PMV ${fanger.pmv.toFixed(2)} · PPD ${fanger.ppd}%`,
        pass: overallPass,
        summary: `Simpan survei termal ${spaceName} · PMV ${fanger.pmv}`,
        parameters: payloadJson,
      });

      void syncToGoogleSheets('THERMAL_COMFORT_SAVE', {
        userEmail,
        userName,
        spaceName,
        pmv: fanger.pmv,
        ppd: fanger.ppd,
        totalClo,
        subjectiveVote,
      });

      onNotify?.(
        'Survei Kenyamanan Termal Tersimpan',
        `Hasil PMV ${fanger.pmv} · PPD ${fanger.ppd}% & parameter pakaian ${totalClo} clo berhasil disimpan.`
      );
    } finally {
      setSavingLog(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Info Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 py-3.5 px-5 rounded-2xl border border-[#DFDDD6] dark:border-[#242D28] bg-white dark:bg-[#141A17]">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono-data text-[#1E5643] dark:text-[#34D399]">
            <span>ASHRAE Standard 55 · ISO 7730 · SNI 03-6572</span>
          </div>
          <p className="text-xs text-[#515C55] dark:text-[#96A39B]">
            Evaluasi kenyamanan termal penghuni berdasarkan pakaian, aktivitas, iklim mikro ruang, dan persepsi kenyamanan langsung.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex p-1 rounded-xl bg-[#ECEAE3] dark:bg-[#0D110F] text-xs">
            {(
              [
                { id: 'ac', label: 'Ruang Ber-AC' },
                { id: 'hybrid', label: 'Hibrida + Kipas' },
                { id: 'natural', label: 'Ventilasi Alami' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => applyPreset(m.id)}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  ventilationMode === m.id
                    ? 'bg-white dark:bg-[#141A17] text-[#1E5643] dark:text-[#34D399] shadow-xs'
                    : 'text-[#515C55] dark:text-[#96A39B] hover:text-[#171B18] dark:hover:text-white'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={savingLog}
            onClick={handleSaveAssessment}
            className="px-3.5 py-2 rounded-xl bg-[#1E5643] hover:bg-[#164233] dark:bg-[#34D399] dark:hover:bg-[#10B981] text-white dark:text-[#0B1411] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{savingLog ? 'Menyimpan...' : 'Simpan Survei Termal'}</span>
          </button>
        </div>
      </div>

      {/* Main Balanced 12-Col Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN (6 cols): Interactive Occupant Comfort & Clothing Questionnaire */}
        <div className="xl:col-span-6 space-y-5">
          {/* Card 1: Kuesioner Kenyamanan Subjektif & Pakaian */}
          <article className="rounded-2xl border border-[#DFDDD6] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#ECEAE3] dark:border-[#222B26]">
              <div className="flex items-center gap-2.5">
                <Shirt className="w-4 h-4 text-[#1E5643] dark:text-[#34D399]" />
                <div>
                  <h2 className="font-serif-display text-xl font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                    Kuesioner Pakaian &amp; Kenyamanan Penghuni
                  </h2>
                  <p className="text-xs text-[#647068] dark:text-[#8E9B93]">
                    Pilih pakaian yang biasa dikenakan penghuni untuk menghitung insulasi termal otomatis
                  </p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">Total Insulasi</p>
                <p className="font-mono-data text-base font-semibold text-[#1E5643] dark:text-[#34D399]">
                  {totalClo.toFixed(2)} clo
                </p>
              </div>
            </div>

            {/* Ruang / Zona */}
            <div>
              <label className="block text-xs font-medium text-[#424D46] dark:text-[#B9C4BD] mb-1.5">
                Nama Ruang / Zona Evaluasi
              </label>
              <input
                type="text"
                value={spaceName}
                onChange={(e) => setSpaceName(e.target.value)}
                placeholder="Misal: Ruang Kerja Lantai 2, Ruang Kuliah, Kamar Tidur Utama"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F5F0]/60 dark:bg-[#0D110F] text-sm text-[#171B18] dark:text-[#EEF1EF]"
              />
            </div>

            {/* Question 1: Seberapa nyaman penghuni? */}
            <div className="space-y-2.5">
              <label className="block text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                1. Seberapa nyaman orang / penghuni merasa berada di ruangan ini sekarang?
              </label>
              <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
                {THERMAL_SENSATION_SCALE.map((item) => {
                  const active = subjectiveVote === item.val;
                  return (
                    <button
                      key={item.val}
                      type="button"
                      onClick={() => setSubjectiveVote(item.val)}
                      className={`p-2 rounded-xl border text-center transition-all cursor-pointer ${
                        active
                          ? 'border-[#1E5643] dark:border-[#34D399] bg-[#EDF5F1] dark:bg-[#152821] ring-1 ring-[#1E5643]/25'
                          : 'border-[#E4DFD5] dark:border-[#242D28] bg-[#F7F5F0]/70 dark:bg-[#0D110F]/80 hover:border-[#1E5643]/50'
                      }`}
                    >
                      <p className={`font-mono-data text-sm font-bold ${item.tone}`}>{item.short}</p>
                      <p className="text-[10px] leading-tight text-[#515C55] dark:text-[#96A39B] mt-0.5 break-words">
                        {item.label}
                      </p>
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
                Pilihan saat ini:{' '}
                <span className="font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                  {THERMAL_SENSATION_SCALE.find((s) => s.val === subjectiveVote)?.label}
                </span>
              </p>
            </div>

            {/* Question 2: Jenis Pakaian Atasan (Kaos tipis/tebal, lengan pendek/panjang) */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                2. Pakaian atasan apa yang dikenakan?
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {TOP_GARMENTS.map((item) => {
                  const active = topId === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setTopId(item.id);
                        setManualCloOverride(null);
                      }}
                      className={`text-left px-3 py-2.5 rounded-xl border transition-all cursor-pointer ${
                        active
                          ? 'border-[#1E5643] dark:border-[#34D399] bg-[#EDF5F1] dark:bg-[#152821]'
                          : 'border-[#E4DFD5] dark:border-[#242D28] bg-[#F7F5F0]/50 dark:bg-[#0D110F]/60 hover:border-[#1E5643]/50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                          {item.label}
                        </span>
                        <span className="font-mono-data text-[11px] text-[#1E5643] dark:text-[#34D399] shrink-0">
                          +{item.clo.toFixed(2)}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#647068] dark:text-[#8E9B93] mt-0.5">
                        {item.sublabel}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Question 3: Celana / Bawahan & Kursi */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                  3. Bawahan / Celana
                </label>
                <div className="space-y-1.5">
                  {BOTTOM_GARMENTS.map((item) => {
                    const active = bottomId === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setBottomId(item.id);
                          setManualCloOverride(null);
                        }}
                        className={`w-full text-left px-3 py-2 rounded-xl border text-xs transition-all cursor-pointer flex items-center justify-between gap-2 ${
                          active
                            ? 'border-[#1E5643] dark:border-[#34D399] bg-[#EDF5F1] dark:bg-[#152821] font-semibold text-[#171B18] dark:text-[#EEF1EF]'
                            : 'border-[#E4DFD5] dark:border-[#242D28] bg-[#F7F5F0]/50 dark:bg-[#0D110F]/60 text-[#424D46] dark:text-[#B9C4BD]'
                        }`}
                      >
                        <span className="break-words text-left">{item.label}</span>
                        <span className="font-mono-data text-[11px] text-[#1E5643] dark:text-[#34D399] shrink-0">
                          +{item.clo.toFixed(2)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                  4. Alas Kaki &amp; Jenis Kursi
                </label>
                <div className="space-y-1.5">
                  {FOOTWEAR_CHAIR.map((item) => {
                    const active = footId === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setFootId(item.id)}
                        className={`w-full text-left px-3 py-2 rounded-xl border text-xs transition-all cursor-pointer flex items-center justify-between gap-2 ${
                          active
                            ? 'border-[#1E5643] dark:border-[#34D399] bg-[#EDF5F1] dark:bg-[#152821] font-semibold text-[#171B18] dark:text-[#EEF1EF]'
                            : 'border-[#E4DFD5] dark:border-[#242D28] bg-[#F7F5F0]/50 dark:bg-[#0D110F]/60 text-[#424D46] dark:text-[#B9C4BD]'
                        }`}
                      >
                        <span className="break-words text-left">{item.label}</span>
                        <span className="font-mono-data text-[11px] text-[#1E5643] dark:text-[#34D399] shrink-0">
                          +{item.clo.toFixed(2)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Question 5: Aktivitas & Preferensi Angin */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div>
                <label className="block text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF] mb-1.5">
                  5. Tingkat Aktivitas Penghuni
                </label>
                <select
                  value={activityId}
                  onChange={(e) => {
                    setActivityId(e.target.value);
                    setManualMetOverride(null);
                  }}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#D8D5CD] dark:border-[#2A352F] bg-[#F7F5F0]/70 dark:bg-[#0D110F] text-xs text-[#171B18] dark:text-[#EEF1EF]"
                >
                  {ACTIVITY_OPTIONS.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.label} · {a.met.toFixed(1)} met
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-[#647068] dark:text-[#8E9B93] mt-1">
                  {selectedActivity.desc}
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#171B18] dark:text-[#EEF1EF] mb-1.5">
                  6. Preferensi Pergerakan Udara
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'more_air', label: 'Lebih Sejuk' },
                      { id: 'keep', label: 'Sudah Pas' },
                      { id: 'less_air', label: 'Kurangi Angin' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setAirPreference(opt.id)}
                      className={`px-2 py-2.5 rounded-xl border text-[11px] font-medium transition-colors cursor-pointer ${
                        airPreference === opt.id
                          ? 'border-[#1E5643] dark:border-[#34D399] bg-[#EDF5F1] dark:bg-[#152821] text-[#1E5643] dark:text-[#34D399]'
                          : 'border-[#E4DFD5] dark:border-[#242D28] text-[#515C55] dark:text-[#96A39B]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Direct ASHRAE 55 Fine-Tune Controls for Metabolic Rate (met) & Clothing Insulation (clo) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[#ECEAE3] dark:border-[#222B26]">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#424D46] dark:text-[#B9C4BD]">
                    Penyesuaian Halus Pakaian
                  </span>
                  <span className="font-mono-data font-semibold text-[#1E5643] dark:text-[#34D399]">
                    {totalClo.toFixed(2)} clo
                  </span>
                </div>
                <input
                  type="range"
                  min={0.2}
                  max={1.4}
                  step={0.02}
                  value={totalClo}
                  onChange={(e) => setManualCloOverride(Number(e.target.value))}
                  className="w-full"
                />
                <div className="flex justify-between text-[10px] text-[#647068] dark:text-[#8E9B93]">
                  <span>0.20</span>
                  <span>0.55</span>
                  <span>1.40</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#424D46] dark:text-[#B9C4BD]">
                    Laju Metabolisme ASHRAE 55
                  </span>
                  <span className="font-mono-data font-semibold text-[#1E5643] dark:text-[#34D399]">
                    {effectiveMet.toFixed(2)} met
                  </span>
                </div>
                <input
                  type="range"
                  min={0.8}
                  max={2.6}
                  step={0.05}
                  value={effectiveMet}
                  onChange={(e) => setManualMetOverride(Number(e.target.value))}
                  className="w-full"
                />
                <div className="flex justify-between text-[10px] text-[#647068] dark:text-[#8E9B93]">
                  <span>0.8</span>
                  <span>1.2</span>
                  <span>2.6</span>
                </div>
              </div>
            </div>
          </article>

          {/* Card 2: Parameter Iklim Mikro Ruang */}
          <article className="rounded-2xl border border-[#DFDDD6] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#ECEAE3] dark:border-[#222B26]">
              <div className="flex items-center gap-2">
                <Thermometer className="w-4 h-4 text-[#1E5643] dark:text-[#34D399]" />
                <h3 className="font-serif-display text-lg font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                  Parameter Iklim Mikro Ruang
                </h3>
              </div>
              <button
                type="button"
                onClick={() => applyPreset('hybrid')}
                className="text-xs text-[#515C55] dark:text-[#96A39B] hover:text-[#1E5643] inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Tropis</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-[#424D46] dark:text-[#B9C4BD]">Suhu Udara Ruang</span>
                  <span className="font-mono-data font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                    {airTempC.toFixed(1)} °C
                  </span>
                </div>
                <input
                  type="range"
                  min={18}
                  max={36}
                  step={0.2}
                  value={airTempC}
                  onChange={(e) => setAirTempC(Number(e.target.value))}
                  className="w-full"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-[#424D46] dark:text-[#B9C4BD]">Suhu Radiasi Rata-rata</span>
                  <span className="font-mono-data font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                    {mrtC.toFixed(1)} °C
                  </span>
                </div>
                <input
                  type="range"
                  min={18}
                  max={40}
                  step={0.2}
                  value={mrtC}
                  onChange={(e) => setMrtC(Number(e.target.value))}
                  className="w-full"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-[#424D46] dark:text-[#B9C4BD] inline-flex items-center gap-1">
                    <Droplets className="w-3.5 h-3.5 text-[#1E5643] dark:text-[#34D399]" />
                    Kelembapan Relatif
                  </span>
                  <span className="font-mono-data font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                    {relHumidity}%
                  </span>
                </div>
                <input
                  type="range"
                  min={30}
                  max={90}
                  step={1}
                  value={relHumidity}
                  onChange={(e) => setRelHumidity(Number(e.target.value))}
                  className="w-full"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-[#424D46] dark:text-[#B9C4BD] inline-flex items-center gap-1">
                    <Wind className="w-3.5 h-3.5 text-[#1E5643] dark:text-[#34D399]" />
                    Kecepatan Angin
                  </span>
                  <span className="font-mono-data font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                    {airVelMs.toFixed(2)} m/s
                  </span>
                </div>
                <input
                  type="range"
                  min={0.05}
                  max={1.5}
                  step={0.05}
                  value={airVelMs}
                  onChange={(e) => setAirVelMs(Number(e.target.value))}
                  className="w-full"
                />
              </div>
            </div>
          </article>
        </div>

        {/* RIGHT COLUMN (6 cols): Real-Time Fanger PMV/PPD Dashboard, Bell Curve & Recommendations */}
        <div className="xl:col-span-6 space-y-5">
          {/* KPI Result Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <article className="rounded-2xl border border-[#DFDDD6] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-4 space-y-1">
              <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">Indeks PMV</p>
              <p
                className={`font-mono-data text-2xl sm:text-3xl font-bold ${
                  Math.abs(fanger.pmv) <= 0.5
                    ? 'text-[#1E5643] dark:text-[#34D399]'
                    : Math.abs(fanger.pmv) <= 1.0
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-[#B85D38] dark:text-[#F09A79]'
                }`}
              >
                {fanger.pmv > 0 ? `+${fanger.pmv.toFixed(2)}` : fanger.pmv.toFixed(2)}
              </p>
              <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">Target −0.5 s/d +0.5</p>
            </article>

            <article className="rounded-2xl border border-[#DFDDD6] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-4 space-y-1">
              <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">PPD Ketidakpuasan</p>
              <p
                className={`font-mono-data text-2xl sm:text-3xl font-bold ${
                  fanger.ppd <= 10
                    ? 'text-[#1E5643] dark:text-[#34D399]'
                    : fanger.ppd <= 20
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-[#B85D38] dark:text-[#F09A79]'
                }`}
              >
                {fanger.ppd.toFixed(1)}%
              </p>
              <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
                {(100 - fanger.ppd).toFixed(0)}% merasa nyaman
              </p>
            </article>

            <article className="rounded-2xl border border-[#DFDDD6] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-4 space-y-1">
              <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">Suhu Operatif</p>
              <p className="font-mono-data text-2xl sm:text-3xl font-bold text-[#171B18] dark:text-[#EEF1EF]">
                {fanger.top.toFixed(1)}°C
              </p>
              <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">
                Adaptif {adaptiveMinC}–{adaptiveMaxC}°C
              </p>
            </article>

            <article className="rounded-2xl border border-[#DFDDD6] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-4 space-y-1">
              <p className="text-[11px] text-[#647068] dark:text-[#8E9B93]">Status Standar</p>
              <p
                className={`font-serif-display text-lg font-bold leading-snug pt-0.5 ${
                  overallPass
                    ? 'text-[#1E5643] dark:text-[#34D399]'
                    : 'text-[#B85D38] dark:text-[#F09A79]'
                }`}
              >
                {overallPass ? 'Memenuhi Nyaman' : 'Perlu Optimasi'}
              </p>
              <p className="text-[11px] text-[#647068] dark:text-[#8E9B93] break-words">{sensationText}</p>
            </article>
          </div>

          {/* Dynamic Visual Clothing Adjustment Indicator (Short Sleeves vs Long Sleeves) */}
          <article
            className={`rounded-2xl border p-5 space-y-4 transition-colors ${
              clothingAdvisor.direction === 'optimal'
                ? 'border-[#1E5643]/35 dark:border-[#34D399]/35 bg-[#EDF5F1]/70 dark:bg-[#13241D]'
                : clothingAdvisor.direction === 'cooler'
                ? 'border-[#B85D38]/40 dark:border-[#F09A79]/35 bg-[#FDF4EE]/80 dark:bg-[#241712]'
                : 'border-sky-600/35 dark:border-sky-400/35 bg-sky-50/70 dark:bg-sky-950/35'
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div
                  className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 border ${
                    clothingAdvisor.direction === 'optimal'
                      ? 'bg-[#1E5643] dark:bg-[#34D399] text-white dark:text-[#0B1411] border-transparent'
                      : clothingAdvisor.direction === 'cooler'
                      ? 'bg-[#B85D38] text-white border-transparent'
                      : 'bg-sky-700 text-white border-transparent'
                  }`}
                >
                  <Shirt className="w-5 h-5" />
                </div>
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-mono-data uppercase tracking-wider font-semibold text-[#1E5643] dark:text-[#34D399]">
                      Indikator Penyesuaian Pakaian Tropis
                    </span>
                    <span className="text-[11px] font-mono-data px-2 py-0.5 rounded-md bg-white/80 dark:bg-[#0D110F]/70 border border-[#E4DFD5] dark:border-white/10 text-[#171B18] dark:text-[#EEF1EF]">
                      {clothingAdvisor.best.badge}
                    </span>
                  </div>
                  <h3 className="font-serif-display text-lg font-semibold text-[#171B18] dark:text-[#EEF1EF] leading-snug">
                    {clothingAdvisor.direction === 'optimal'
                      ? 'Pakaian Saat Ini Sudah Sesuai Zona Nyaman Tropis'
                      : clothingAdvisor.best.headline}
                  </h3>
                  <p className="text-xs text-[#424D46] dark:text-[#B9C4BD] leading-relaxed">
                    {clothingAdvisor.best.detail}
                  </p>
                </div>
              </div>

              {!clothingAdvisor.alreadyMatched && (
                <button
                  type="button"
                  onClick={() => {
                    setTopId(clothingAdvisor.best.topId);
                    setBottomId(clothingAdvisor.best.bottomId);
                    setManualCloOverride(null);
                    onNotify?.(
                      'Pakaian Tropis Diterapkan',
                      `${clothingAdvisor.best.badge} · ${clothingAdvisor.best.clo.toFixed(2)} clo diterapkan — proyeksi PMV ${clothingAdvisor.projectedPmv}.`
                    );
                  }}
                  className="px-3.5 py-2 rounded-xl bg-[#1E5643] hover:bg-[#164233] dark:bg-[#34D399] dark:hover:bg-[#10B981] text-white dark:text-[#0B1411] text-xs font-semibold cursor-pointer shrink-0 transition-colors"
                >
                  Terapkan Rekomendasi Pakaian
                </button>
              )}
            </div>

            {/* Visual Sleeve & Insulation Spectrum Bar (Short Sleeves <-> Long Sleeves) */}
            <div className="grid grid-cols-4 gap-1.5 text-center">
              {(
                [
                  {
                    mode: 'short',
                    title: 'Kaos Tipis',
                    sub: 'Lengan Pendek',
                    cloTag: '~0.25–0.35',
                  },
                  {
                    mode: 'breathable',
                    title: 'Kemeja Tropis',
                    sub: 'Lengan Pendek',
                    cloTag: '~0.45–0.55',
                  },
                  {
                    mode: 'long',
                    title: 'Kemeja Kerja',
                    sub: 'Lengan Panjang',
                    cloTag: '~0.65–0.75',
                  },
                  {
                    mode: 'layered',
                    title: 'Lapisan Hangat',
                    sub: 'Lengan Panjang+',
                    cloTag: '~0.80–1.05',
                  },
                ] as const
              ).map((step) => {
                const isSuggested = clothingAdvisor.best.sleeveMode === step.mode;
                return (
                  <div
                    key={step.mode}
                    className={`rounded-xl px-2 py-2 border transition-all ${
                      isSuggested
                        ? 'bg-white dark:bg-[#141A17] border-[#1E5643] dark:border-[#34D399] shadow-xs ring-1 ring-[#1E5643]/25'
                        : 'bg-white/50 dark:bg-[#0D110F]/45 border-[#E4DFD5]/80 dark:border-white/10 opacity-70'
                    }`}
                  >
                    <p
                      className={`text-[11px] font-semibold leading-tight ${
                        isSuggested
                          ? 'text-[#1E5643] dark:text-[#34D399]'
                          : 'text-[#424D46] dark:text-[#96A39B]'
                      }`}
                    >
                      {step.title}
                    </p>
                    <p className="text-[10px] text-[#647068] dark:text-[#8E9B93] mt-0.5">
                      {step.sub}
                    </p>
                    <p className="font-mono-data text-[9.5px] text-[#647068] dark:text-[#8E9B93] mt-0.5">
                      {step.cloTag} clo
                    </p>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-data text-[#515C55] dark:text-[#A4B0A9] pt-1 border-t border-black/8 dark:border-white/10">
              <span>
                Aktual: {totalClo.toFixed(2)} clo → Target: {clothingAdvisor.best.clo.toFixed(2)} clo · 
                {clothingAdvisor.deltaClo >= 0 ? `+${clothingAdvisor.deltaClo.toFixed(2)}` : clothingAdvisor.deltaClo.toFixed(2)}
              </span>
              <span>
                Proyeksi PMV: {clothingAdvisor.projectedPmv > 0 ? `+${clothingAdvisor.projectedPmv.toFixed(2)}` : clothingAdvisor.projectedPmv.toFixed(2)} · PPD {clothingAdvisor.projectedPpd.toFixed(1)}%
              </span>
            </div>
          </article>

          {/* Chart: Kurva ISO 7730 PMV vs PPD */}
          <article className="rounded-2xl border border-[#DFDDD6] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-5 sm:p-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-serif-display text-lg font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                  Kurva Distribusi Kenyamanan Fanger
                </h3>
                <p className="text-xs text-[#647068] dark:text-[#8E9B93]">
                  Titik hijau/tembaga menandai posisi aktual ruang Anda terhadap zona nyaman ASHRAE 55
                </p>
              </div>
              <span className="font-mono-data text-xs text-[#515C55] dark:text-[#96A39B]">
                Icl {totalClo.toFixed(2)} clo · {effectiveMet.toFixed(2)} met
              </span>
            </div>

            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={pmvCurveData} margin={{ top: 14, right: 18, left: -8, bottom: 4 }}>
                  <defs>
                    <linearGradient id="ppdAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#1E5643" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#1E5643" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E4DFD5" strokeOpacity={0.55} />
                  <XAxis
                    dataKey="pmv"
                    type="number"
                    domain={[-3, 3]}
                    ticks={[-3, -2, -1, -0.5, 0, 0.5, 1, 2, 3]}
                    tick={{ fontSize: 11, fill: '#647068' }}
                  />
                  <YAxis
                    domain={[0, 100]}
                    unit="%"
                    tick={{ fontSize: 11, fill: '#647068' }}
                  />
                  <Tooltip
                    formatter={(val) => [`${val ?? 0}% ketidakpuasan`, 'PPD']}
                    labelFormatter={(lbl) => `PMV: ${lbl}`}
                    contentStyle={{
                      borderRadius: 12,
                      borderColor: '#E4DFD5',
                      fontSize: 12,
                    }}
                  />
                  <ReferenceLine x={-0.5} stroke="#1E5643" strokeDasharray="4 4" />
                  <ReferenceLine x={0.5} stroke="#1E5643" strokeDasharray="4 4" />
                  <ReferenceLine y={10} stroke="#B85D38" strokeDasharray="3 3" />
                  <Area
                    type="monotone"
                    dataKey="ppd"
                    stroke="#1E5643"
                    strokeWidth={2.2}
                    fill="url(#ppdAreaGrad)"
                  />
                  <ReferenceDot
                    x={fanger.pmv}
                    y={fanger.ppd}
                    r={7}
                    fill={overallPass ? '#1E5643' : '#B85D38'}
                    stroke="#FFFFFF"
                    strokeWidth={2.5}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </article>

          {/* Subjective vs Objective Alignment + Passive Recommendations */}
          <article className="rounded-2xl border border-[#DFDDD6] dark:border-[#242D28] bg-white dark:bg-[#141A17] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ClipboardCheck className="w-4 h-4 text-[#1E5643] dark:text-[#34D399]" />
                <h3 className="font-serif-display text-lg font-semibold text-[#171B18] dark:text-[#EEF1EF]">
                  Komparasi Persepsi Penghuni &amp; Rekomendasi Desain Pasif
                </h3>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-mono-data text-[#515C55] dark:text-[#96A39B]">
                <UserCheck className="w-3.5 h-3.5 text-[#1E5643] dark:text-[#34D399]" />
                Vote {subjectiveVote >= 0 ? `+${subjectiveVote}` : subjectiveVote} vs PMV{' '}
                {fanger.pmv >= 0 ? `+${fanger.pmv}` : fanger.pmv}
              </span>
            </div>

            {/* 7-point thermal bar comparison */}
            <div className="p-3.5 rounded-xl bg-[#F7F5F0] dark:bg-[#0D110F] border border-[#E4DFD5] dark:border-[#222B26] space-y-2">
              <div className="flex items-center justify-between text-[11px] font-mono-data text-[#647068] dark:text-[#8E9B93]">
                <span>−3 Dingin</span>
                <span>0 Netral</span>
                <span>+3 Panas</span>
              </div>
              <div className="relative h-3 rounded-full bg-gradient-to-r from-sky-500 via-emerald-500 to-[#B85D38]">
                <div
                  title={`Prediksi PMV: ${fanger.pmv}`}
                  style={{ left: `${((fanger.pmv + 3) / 6) * 100}%` }}
                  className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-white border-2 border-[#171B18] shadow-md"
                />
                <div
                  title={`Vote Subjektif Penghuni: ${subjectiveVote}`}
                  style={{ left: `${((subjectiveVote + 3) / 6) * 100}%` }}
                  className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-[#34D399] border-2 border-white shadow-sm"
                />
              </div>
              <div className="flex flex-wrap items-center gap-4 text-[11px] text-[#515C55] dark:text-[#96A39B]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-white border border-[#171B18] inline-block" />
                  Prediksi Fisika PMV · {fanger.pmv}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#34D399] inline-block" />
                  Kuesioner Penghuni · {subjectiveVote >= 0 ? `+${subjectiveVote}` : subjectiveVote}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Fan className="w-3 h-3 text-[#1E5643] dark:text-[#34D399]" />
                  Netral Tropis {syncedSiteClimate?.locationName || ottvCity}: {adaptiveNeutralC} °C
                </span>
              </div>
            </div>

            <ul className="space-y-2.5">
              {recommendations.map((rec, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 text-xs sm:text-[13px] text-[#39433D] dark:text-[#C5D0C9] leading-relaxed"
                >
                  <CheckCircle2 className="w-4 h-4 text-[#1E5643] dark:text-[#34D399] shrink-0 mt-0.5" />
                  <span>{rec}</span>
                </li>
              ))}
            </ul>
          </article>
        </div>
      </div>
    </div>
  );
};
