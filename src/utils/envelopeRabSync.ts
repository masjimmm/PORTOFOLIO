import {
  computeAhspBreakdown,
  HSPK_ITEMS,
  type RabRegionKey,
} from '../data/rabAhspData';
import type { RabBoqLineItem } from './rabExcelExport';

export interface EnvelopeFacadeSyncItem {
  dir: string;
  dirName: string;
  totalAreaM2: number;
  wallAreaM2: number;
  glassAreaM2: number;
  wwrPct: number;
  glassName: string;
  glassShgc: number;
  glassUf: number;
  shadingName: string;
  shadingScEff: number;
  wallUw: number;
  ottv: number;
  pass: boolean;
}

export interface EnvelopeRabSyncData {
  source: 'live-calculator' | 'default-sni';
  city: string;
  typologyName: string;
  ottvValue: number;
  ottvTarget: number;
  ottvPass: boolean;
  rttvValue: number;
  rttvTarget: number;
  rttvPass: boolean;
  activeFacadesCount: number;
  totalFacadeAreaM2: number;
  totalWallOpaqueAreaM2: number;
  totalGlazingAreaM2: number;
  avgWwrPct: number;
  dominantGlassName: string;
  avgGlassShgc: number;
  avgGlassUValue: number;
  dominantShadingName: string;
  avgShadingScEff: number;
  hasExternalShading: boolean;
  shadingAreaM2: number;
  avgWallUValue: number;
  avgWallAlpha: number;
  roofOpaqueAreaM2: number;
  skylightAreaM2: number;
  totalRoofAreaM2: number;
  roofUValue: number;
  roofAlpha: number;
  skylightUValue: number;
  skylightSc: number;
  facades: EnvelopeFacadeSyncItem[];
  updatedAtIso: string;
}

const STORAGE_KEY = 'gbl_envelope_rab_sync_v1';

export function createDefaultEnvelopeRabSync(): EnvelopeRabSyncData {
  return {
    source: 'default-sni',
    city: 'Semarang',
    typologyName: 'Gedung Kantor & Komersial (SNI 6389:2020)',
    ottvValue: 22.8,
    ottvTarget: 35.0,
    ottvPass: true,
    rttvValue: 16.4,
    rttvTarget: 35.0,
    rttvPass: true,
    activeFacadesCount: 4,
    totalFacadeAreaM2: 480,
    totalWallOpaqueAreaM2: 343.2,
    totalGlazingAreaM2: 136.8,
    avgWwrPct: 28.5,
    dominantGlassName: 'Stopray 6mm VISION 40T + 12A + 6mm',
    avgGlassShgc: 0.22,
    avgGlassUValue: 1.6,
    dominantShadingName: 'Egg-crate / selubung sekunder',
    avgShadingScEff: 0.58,
    hasExternalShading: true,
    shadingAreaM2: 120.5,
    avgWallUValue: 1.55,
    avgWallAlpha: 0.45,
    roofOpaqueAreaM2: 950,
    skylightAreaM2: 50,
    totalRoofAreaM2: 1000,
    roofUValue: 0.8,
    roofAlpha: 0.5,
    skylightUValue: 2.8,
    skylightSc: 0.4,
    facades: [
      {
        dir: 'N',
        dirName: 'Utara',
        totalAreaM2: 120,
        wallAreaM2: 81.6,
        glassAreaM2: 38.4,
        wwrPct: 32,
        glassName: 'Stopray 6mm VISION 40T + 12A + 6mm',
        glassShgc: 0.22,
        glassUf: 1.6,
        shadingName: 'Egg-crate / selubung sekunder',
        shadingScEff: 0.55,
        wallUw: 1.55,
        ottv: 23.1,
        pass: true,
      },
      {
        dir: 'E',
        dirName: 'Timur',
        totalAreaM2: 120,
        wallAreaM2: 88.8,
        glassAreaM2: 31.2,
        wwrPct: 26,
        glassName: 'Stopray 6mm VISION 40T + 12A + 6mm',
        glassShgc: 0.22,
        glassUf: 1.6,
        shadingName: 'Egg-crate / selubung sekunder',
        shadingScEff: 0.55,
        wallUw: 1.55,
        ottv: 22.9,
        pass: true,
      },
      {
        dir: 'S',
        dirName: 'Selatan',
        totalAreaM2: 120,
        wallAreaM2: 79.2,
        glassAreaM2: 40.8,
        wwrPct: 34,
        glassName: 'Stopray 6mm VISION 40T + 12A + 6mm',
        glassShgc: 0.22,
        glassUf: 1.6,
        shadingName: 'Sirip peneduh horizontal',
        shadingScEff: 0.65,
        wallUw: 1.55,
        ottv: 23.8,
        pass: true,
      },
      {
        dir: 'W',
        dirName: 'Barat',
        totalAreaM2: 120,
        wallAreaM2: 93.6,
        glassAreaM2: 26.4,
        wwrPct: 22,
        glassName: 'Stopray 6mm VISION 40T + 12A + 6mm',
        glassShgc: 0.22,
        glassUf: 1.6,
        shadingName: 'Secondary skin louver rapat',
        shadingScEff: 0.45,
        wallUw: 1.55,
        ottv: 21.4,
        pass: true,
      },
    ],
    updatedAtIso: new Date().toISOString(),
  };
}

export function loadLatestEnvelopeRabSync(): EnvelopeRabSyncData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultEnvelopeRabSync();
    const parsed = JSON.parse(raw) as Partial<EnvelopeRabSyncData>;
    if (
      typeof parsed.ottvValue === 'number' &&
      typeof parsed.rttvValue === 'number' &&
      typeof parsed.totalFacadeAreaM2 === 'number'
    ) {
      return {
        ...createDefaultEnvelopeRabSync(),
        ...parsed,
      };
    }
    return createDefaultEnvelopeRabSync();
  } catch {
    return createDefaultEnvelopeRabSync();
  }
}

export function saveLatestEnvelopeRabSync(data: EnvelopeRabSyncData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

export function mapSniCityToRabRegion(city: string): RabRegionKey {
  const c = city.toLowerCase();
  if (c.includes('jakarta')) return 'dki_jakarta';
  if (c.includes('bandung') || c.includes('bogor') || c.includes('bekasi')) return 'jawa_barat';
  if (c.includes('semarang') || c.includes('solo') || c.includes('purwokerto')) return 'jawa_tengah';
  if (c.includes('yogya')) return 'di_yogyakarta';
  if (c.includes('surabaya') || c.includes('malang')) return 'jawa_timur';
  if (c.includes('denpasar') || c.includes('bali')) return 'bali';
  if (c.includes('medan')) return 'sumatera_utara';
  if (c.includes('padang')) return 'sumatera_barat';
  if (c.includes('pekanbaru')) return 'riau';
  if (c.includes('batam')) return 'kep_riau';
  if (c.includes('palembang')) return 'sumatera_selatan';
  if (c.includes('lampung')) return 'lampung';
  if (c.includes('aceh')) return 'aceh';
  if (c.includes('pontianak')) return 'kalimantan_barat';
  if (c.includes('banjarmasin')) return 'kalimantan_selatan';
  if (c.includes('balikpapan') || c.includes('samarinda') || c.includes('ikn')) return 'kalimantan_timur';
  if (c.includes('manado')) return 'sulawesi_utara';
  if (c.includes('makassar')) return 'sulawesi_selatan';
  if (c.includes('kupang')) return 'ntt';
  if (c.includes('mataram') || c.includes('lombok')) return 'ntb';
  if (c.includes('ambon')) return 'maluku';
  if (c.includes('jayapura')) return 'papua';
  return 'jawa_tengah';
}

/**
 * Generates an energy-efficient Green Building Envelope BoQ automatically
 * from live OTTV & RTTV calculator quantities and thermal material specs.
 */
export function buildGreenBuildingEnvelopeBoq(
  sync: EnvelopeRabSyncData,
  region: RabRegionKey,
  coefOverrides?: Record<string, number>,
  cityProfile?: import('../data/rabAhspData').RabCityAhspProfile,
  overheadPctOverride?: number
): RabBoqLineItem[] {
  const items: RabBoqLineItem[] = [];

  const pushFromHspk = (
    idSuffix: string,
    hspkId: string,
    volume: number,
    customLabel?: string,
    contractMult = 1.02,
    floorOverride?: string
  ) => {
    const cleanVol = Number(Math.max(0, volume).toFixed(1));
    if (cleanVol <= 0) return;
    const hspk = HSPK_ITEMS.find((h) => h.id === hspkId);
    if (!hspk) return;
    const calc = computeAhspBreakdown(hspk, region, coefOverrides, cityProfile, overheadPctOverride);
    const defaultFloor =
      floorOverride ||
      (idSuffix.startsWith('rttv') ? 'Lantai Atap' : 'Lantai 1');
    items.push({
      id: `gb-${idSuffix}-${hspk.id}`,
      hspkId: hspk.id,
      code: hspk.code,
      name: customLabel || hspk.name,
      spec: hspk.components.find((c) => c.group === 'B_BAHAN')?.sniSpec || 'SNI 6389:2020',
      category: hspk.category,
      division: hspk.division,
      concreteSubGroup: hspk.concreteSubGroup,
      floor: defaultFloor,
      unit: hspk.unit,
      volumeHps: cleanVol,
      unitPriceHps: calc.hargaSatuanPekerjaan,
      contractUnitPrice: Math.round(calc.hargaSatuanPekerjaan * contractMult),
      auditPhysicalVolume: cleanVol,
    });
  };

  // 1. Dinding Opak Selubung (OTTV) — Bata Ringan AAC + Plesteran + Cat SRI Tinggi
  if (sync.totalWallOpaqueAreaM2 > 0) {
    pushFromHspk(
      'ottv-wall-aac',
      'hspk-09',
      sync.totalWallOpaqueAreaM2,
      `[OTTV] Dinding Opak Bata Ringan AAC 10 cm (U=${sync.avgWallUValue.toFixed(2)} W/m²K · ${sync.activeFacadesCount} tampak)`,
      1.02
    );
    pushFromHspk(
      'ottv-wall-plaster',
      'hspk-10',
      sync.totalWallOpaqueAreaM2 * 2,
      `[OTTV] Plesteran Dinding Selubung 2 Sisi (Eksterior & Interior · ${sync.totalWallOpaqueAreaM2.toFixed(1)} m² × 2)`,
      1.01
    );
    pushFromHspk(
      'ottv-wall-paint',
      'hspk-16',
      sync.totalWallOpaqueAreaM2,
      `[OTTV] Cat Eksterior Reflektif SRI Tinggi Low-VOC (Absorptansi α=${sync.avgWallAlpha.toFixed(2)})`,
      1.02
    );

    // Jika U-value dinding rendah (≤ 1.35 W/m²K), tambahkan lapisan insulasi termal dinding Rockwool
    if (sync.avgWallUValue <= 1.35) {
      pushFromHspk(
        'ottv-wall-insul',
        'hspk-gb-02',
        sync.totalWallOpaqueAreaM2,
        `[OTTV] Insulasi Termal Dinding Rockwool 50 mm (Mencapai U=${sync.avgWallUValue.toFixed(2)} W/m²K)`,
        1.03
      );
    }
  }

  // 2. Bukaan Kaca Efisien Energi (OTTV) — IGU Double Glazing Low-E vs Single Low-E Stopray
  if (sync.totalGlazingAreaM2 > 0) {
    const isHighPerfIgu = sync.avgGlassUValue <= 2.4 || sync.avgGlassShgc <= 0.28;
    const glassHspkId = isHighPerfIgu ? 'hspk-gb-03' : 'hspk-14';
    pushFromHspk(
      'ottv-glazing',
      glassHspkId,
      sync.totalGlazingAreaM2,
      `[OTTV] Fasad Kaca ${sync.dominantGlassName} (WWR ${sync.avgWwrPct.toFixed(1)}% · U=${sync.avgGlassUValue.toFixed(2)} · SHGC=${sync.avgGlassShgc.toFixed(2)})`,
      1.03
    );
  }

  // 3. Peneduh Luar / Secondary Skin Louver Aluminium (OTTV)
  if (sync.hasExternalShading && sync.shadingAreaM2 > 0) {
    pushFromHspk(
      'ottv-shading',
      'hspk-gb-01',
      sync.shadingAreaM2,
      `[OTTV] Peneduh Eksternal — ${sync.dominantShadingName} (SCeff rata-rata ${sync.avgShadingScEff.toFixed(2)})`,
      1.03
    );
  }

  // 4. Atap Opak & Insulasi Termal Atap (RTTV)
  if (sync.roofOpaqueAreaM2 > 0) {
    pushFromHspk(
      'rttv-roof-cover',
      'hspk-15',
      sync.roofOpaqueAreaM2,
      `[RTTV] Konstruksi Penutup Atap Opak Reflektif (α=${sync.roofAlpha.toFixed(2)} · Ur=${sync.roofUValue.toFixed(2)} W/m²K)`,
      1.02
    );
    if (sync.roofUValue <= 1.2) {
      pushFromHspk(
        'rttv-roof-insul',
        'hspk-gb-04',
        sync.roofOpaqueAreaM2,
        `[RTTV] Insulasi Termal Atap Rockwool Blanket 50 mm + Foil Bubble (Ur=${sync.roofUValue.toFixed(2)} W/m²K)`,
        1.02
      );
    }
    pushFromHspk(
      'rttv-roof-waterproof',
      'hspk-17',
      Number((sync.roofOpaqueAreaM2 * 0.25).toFixed(1)),
      `[RTTV] Waterproofing Membran & Flashing Talang / Dak Perimeter Atap (25% Luas Atap)`,
      1.02
    );
  }

  // 5. Skylight Kaca Laminated Low-E (RTTV)
  if (sync.skylightAreaM2 > 0) {
    pushFromHspk(
      'rttv-skylight',
      'hspk-gb-05',
      sync.skylightAreaM2,
      `[RTTV] Skylight Kaca Tempered Laminated Low-E (Us=${sync.skylightUValue.toFixed(2)} W/m²K · SC=${sync.skylightSc.toFixed(2)})`,
      1.03
    );
  }

  return items;
}
