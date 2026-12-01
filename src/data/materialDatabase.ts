import { GLASS_SPECS, SNI_TABEL_5 } from './sniData';

export type MaterialCategory = 'glass' | 'wall' | 'roof';

export interface GlassMaterialItem {
  id: string;
  category: 'glass';
  name: string;
  subtitle: string;
  glassIdx?: number; // index in GLASS_SPECS when built-in; undefined for custom/imported or extended glass
  uValue: number; // W/m²K
  sc: number; // Shading coefficient (SNI 6389:2020)
  shgc: number; // Solar Heat Gain Coefficient (≈ SC × 0.87)
  vlt: number; // %
  tags: string[];
  isCustom?: boolean;
  author?: string;
}

export interface WallMaterialItem {
  id: string;
  category: 'wall';
  wallSubgroup?: 'masonry' | 'insulation' | 'cladding';
  name: string;
  subtitle: string;
  matIdx?: number; // index in SNI_TABEL_5 when built-in; undefined for extended Indonesian / custom wall material
  wallMatIdx?: number; // optional index in SNI_TABEL_1 for surface absorptance α auto-fill
  alpha?: number; // typical exterior solar absorptance α
  defaultThickMm: number;
  kValue: number; // W/mK
  density: number; // kg/m³
  layerU: number; // approx assembly/layer U = 1 / (0.164 + d/k) or k/d
  tags: string[];
  isCustom?: boolean;
  author?: string;
}

export interface RoofMaterialItem {
  id: string;
  category: 'roof';
  roofRole: 'opaque' | 'skylight';
  name: string;
  subtitle: string;
  uValue: number; // Ur or Us (W/m²K)
  alpha?: number; // for opaque roof
  weightKgM2?: number; // Wr for opaque roof
  sc?: number; // for skylight
  tags: string[];
  isCustom?: boolean;
  author?: string;
}

export type MaterialDbItem = GlassMaterialItem | WallMaterialItem | RoofMaterialItem;

export interface MaterialSetExportFile {
  schema: 'gbl-material-set/v1';
  exportedAt: string;
  setName: string;
  author?: string;
  materials: MaterialDbItem[];
}

export const CUSTOM_MATERIALS_STORAGE_KEY = 'gbl_custom_materials_v1';

const EXTRA_INDONESIAN_GLASS_ITEMS: GlassMaterialItem[] = [
  {
    id: 'glass-id-mulia-clear-6',
    category: 'glass',
    name: 'Kaca Polos Mulia Clear Float 6 mm',
    subtitle: 'Kaca tunggal standar bangunan residensial & ruko Indonesia',
    uValue: 5.7,
    sc: 0.95,
    shgc: 0.83,
    vlt: 89,
    tags: ['kaca', 'glass', 'mulia', 'polos', 'clear', 'indonesia', 'shgc', 'standar'],
  },
  {
    id: 'glass-id-riben-6',
    category: 'glass',
    name: 'Kaca Riben / Tinted Rayban Gelap 6 mm',
    subtitle: 'Kaca absorpsi panas populer untuk ruko & perkantoran tropis',
    uValue: 5.7,
    sc: 0.71,
    shgc: 0.62,
    vlt: 44,
    tags: ['kaca', 'glass', 'riben', 'rayban', 'tinted', 'gelap', 'indonesia', 'shgc'],
  },
  {
    id: 'glass-id-laminated-10',
    category: 'glass',
    name: 'Kaca Laminated Clear 10,38 mm (5+PVB+5)',
    subtitle: 'Kaca pengaman berlapis PVB untuk fasad & kanopi komersial',
    uValue: 5.3,
    sc: 0.84,
    shgc: 0.73,
    vlt: 84,
    tags: ['kaca', 'glass', 'laminated', 'pvb', 'safety', 'indonesia', 'shgc'],
  },
  {
    id: 'glass-id-igu-clear',
    category: 'glass',
    name: 'Double Glazing Clear IGU (6+12Air+6)',
    subtitle: 'Kaca ganda rongga udara 12 mm · tekan konduksi U-value',
    uValue: 2.8,
    sc: 0.8,
    shgc: 0.7,
    vlt: 79,
    tags: ['kaca', 'glass', 'double glazing', 'igu', 'insulated', 'indonesia', 'shgc'],
  },
  {
    id: 'glass-id-igu-lowe-tropis',
    category: 'glass',
    name: 'Double Glazing Low-E Tropis Argon (6+12Ar+6)',
    subtitle: 'Spesifikasi menara perkantoran GREENSHIP & gedung RS modern',
    uValue: 1.45,
    sc: 0.32,
    shgc: 0.28,
    vlt: 54,
    tags: ['kaca', 'glass', 'double glazing', 'low-e', 'argon', 'greenship', 'tropis', 'shgc'],
  },
  {
    id: 'glass-id-film-nanoceramic',
    category: 'glass',
    name: 'Kaca Clear 6 mm + Kaca Film Nano-Ceramic 60%',
    subtitle: 'Solusi retrofit gedung eksisting di Indonesia (SHGC rendah)',
    uValue: 5.5,
    sc: 0.48,
    shgc: 0.42,
    vlt: 58,
    tags: ['kaca', 'glass', 'kaca film', 'nano ceramic', 'retrofit', 'indonesia', 'shgc'],
  },
];

const GLASS_DB_ITEMS: GlassMaterialItem[] = [
  ...GLASS_SPECS.map((g, idx) => ({
    id: `glass-${idx}`,
    category: 'glass' as const,
    name: g.name,
    subtitle: g.group.replace(/^\d+\.\s*/, ''),
    glassIdx: idx,
    uValue: g.uf,
    sc: g.sck,
    shgc: Number((g.sfPct / 100).toFixed(2)),
    vlt: g.lt,
    tags: [
      'kaca',
      'glass',
      'asahimas',
      'agc',
      'shgc',
      g.group.toLowerCase(),
      g.sck <= 0.35 ? 'low-e efisiensi tinggi' : '',
      g.badgeType === 'bipv' ? 'solar pv bipv' : '',
      g.badgeType === 'fire' ? 'tahan api fire' : '',
    ].filter(Boolean),
  })),
  ...EXTRA_INDONESIAN_GLASS_ITEMS,
];

interface WallPresetDef {
  id: string;
  name: string;
  subtitle: string;
  wallSubgroup: 'masonry' | 'insulation' | 'cladding';
  matIdx?: number;
  wallMatIdx?: number;
  alpha?: number;
  defaultThickMm: number;
  kValue?: number;
  density?: number;
  tags: string[];
}

const WALL_PRESETS: WallPresetDef[] = [
  {
    id: 'wall-aac-100',
    name: 'Bata Ringan Hebel / Citicon AAC 100 mm',
    subtitle: 'Dinding bata ringan aerasi paling populer di Indonesia · isolasi baik',
    wallSubgroup: 'masonry',
    matIdx: 1,
    wallMatIdx: 2,
    alpha: 0.86,
    defaultThickMm: 100,
    tags: ['hebel', 'citicon', 'aac', 'bata ringan', 'beton ringan', 'dinding', 'indonesia'],
  },
  {
    id: 'wall-aac-150',
    name: 'Bata Ringan Hebel / Citicon AAC 150 mm',
    subtitle: 'Dinding eksterior bata ringan tebal untuk fasad beban surya tinggi',
    wallSubgroup: 'masonry',
    matIdx: 1,
    wallMatIdx: 2,
    alpha: 0.86,
    defaultThickMm: 150,
    tags: ['hebel', 'citicon', 'aac', 'bata ringan', 'eksterior', 'indonesia'],
  },
  {
    id: 'wall-brick-120',
    name: 'Bata Merah Press Lokal + Plester 120 mm',
    subtitle: 'Pasangan bata merah konvensional Indonesia · massa termal sedang',
    wallSubgroup: 'masonry',
    matIdx: 2,
    wallMatIdx: 1,
    alpha: 0.89,
    defaultThickMm: 120,
    tags: ['bata merah', 'brick', 'plester', 'dinding', 'lokal', 'indonesia'],
  },
  {
    id: 'wall-brick-150',
    name: 'Bata Merah Utuh + Plester 2 Sisi 150 mm',
    subtitle: 'Dinding bata merah penuh standar rumah & gedung pemerintahan',
    wallSubgroup: 'masonry',
    matIdx: 2,
    wallMatIdx: 1,
    alpha: 0.89,
    defaultThickMm: 150,
    tags: ['bata merah', 'brick', 'plester', 'dinding', 'indonesia'],
  },
  {
    id: 'wall-batako-100',
    name: 'Batako Press Beton Berongga 100 mm',
    subtitle: 'Pasangan batako semen lokal ekonomis · konduktivitas moderat',
    wallSubgroup: 'masonry',
    wallMatIdx: 2,
    alpha: 0.86,
    defaultThickMm: 100,
    kValue: 0.65,
    density: 1350,
    tags: ['batako', 'beton berongga', 'hollow block', 'dinding', 'ekonomis', 'indonesia'],
  },
  {
    id: 'wall-clc-100',
    name: 'Bata Ringan CLC (Cellular Lightweight Concrete) 100 mm',
    subtitle: 'Beton ringan busa (non-autoclaved) umum pada proyek perumahan',
    wallSubgroup: 'masonry',
    wallMatIdx: 2,
    alpha: 0.84,
    defaultThickMm: 100,
    kValue: 0.34,
    density: 850,
    tags: ['clc', 'bata ringan', 'cellular concrete', 'dinding', 'indonesia'],
  },
  {
    id: 'wall-concrete-150',
    name: 'Beton Bertulang / Precast Struktural 150 mm',
    subtitle: 'Dinding geser (shear wall) & panel precast gedung bertingkat',
    wallSubgroup: 'masonry',
    matIdx: 0,
    wallMatIdx: 0,
    alpha: 0.91,
    defaultThickMm: 150,
    tags: ['beton', 'concrete', 'precast', 'shear wall', 'struktur', 'indonesia'],
  },
  {
    id: 'wall-roster-100',
    name: 'Bata Terakota / Roster Beton 100 mm',
    subtitle: 'Lapisan selubung sekunder / dinding bata ekspos tropis Nusantara',
    wallSubgroup: 'masonry',
    wallMatIdx: 1,
    alpha: 0.85,
    defaultThickMm: 100,
    kValue: 0.72,
    density: 1650,
    tags: ['roster', 'terakota', 'bata ekspos', 'tropis', 'indonesia'],
  },
  {
    id: 'wall-glasswool-50',
    name: 'Insulasi Glasswool Blanket 50 mm (32 kg/m³)',
    subtitle: 'Insulasi termal rongga dinding standar SNI Tabel 5 · k sangat rendah',
    wallSubgroup: 'insulation',
    matIdx: 5,
    defaultThickMm: 50,
    tags: ['insulasi', 'insulation', 'glasswool', 'wool', 'peredam panas', 'sni'],
  },
  {
    id: 'wall-glasswool-75',
    name: 'Insulasi Glasswool Blanket 75 mm (Tinggi)',
    subtitle: 'Insulasi dinding Barat/Timur berbeban radiasi surya tinggi',
    wallSubgroup: 'insulation',
    matIdx: 5,
    defaultThickMm: 75,
    tags: ['insulasi', 'insulation', 'glasswool', 'barat', 'hemat energi'],
  },
  {
    id: 'wall-rockwool-50',
    name: 'Insulasi Rockwool Slab 50 mm (60 kg/m³)',
    subtitle: 'Wol mineral tahan api & kedap suara populer pada gedung bertingkat',
    wallSubgroup: 'insulation',
    defaultThickMm: 50,
    kValue: 0.038,
    density: 60,
    tags: ['insulasi', 'insulation', 'rockwool', 'mineral wool', 'tahan api', 'indonesia'],
  },
  {
    id: 'wall-xps-30',
    name: 'Insulasi XPS Foam Board 30 mm',
    subtitle: 'Extruded polystyrene kaku tahan lembap untuk insulasi dinding luar',
    wallSubgroup: 'insulation',
    defaultThickMm: 30,
    kValue: 0.03,
    density: 35,
    tags: ['insulasi', 'insulation', 'xps', 'foam', 'polystyrene', 'tahan lembap'],
  },
  {
    id: 'wall-pu-40',
    name: 'Panel Insulasi Polyurethane (PU) 40 mm',
    subtitle: 'Insulasi komposit kinerja tertinggi · konduktivitas ultra-rendah',
    wallSubgroup: 'insulation',
    defaultThickMm: 40,
    kValue: 0.024,
    density: 40,
    tags: ['insulasi', 'insulation', 'pu', 'polyurethane', 'sandwich panel'],
  },
  {
    id: 'wall-grc-9',
    name: 'Papan GRC / Kalsiboard Eksterior 9 mm',
    subtitle: 'Papan serat semen (fiber cement) umum untuk partisi & fasad ringan',
    wallSubgroup: 'cladding',
    wallMatIdx: 4,
    alpha: 0.58,
    defaultThickMm: 9,
    kValue: 0.25,
    density: 1300,
    tags: ['grc', 'kalsiboard', 'fiber cement', 'cladding', 'partisi', 'indonesia'],
  },
  {
    id: 'wall-acp-4',
    name: 'Aluminium Composite Panel (ACP) PVDF 4 mm',
    subtitle: 'Cladding fasad komersial modern (Seven / Alucobond)',
    wallSubgroup: 'cladding',
    wallMatIdx: 6,
    alpha: 0.4,
    defaultThickMm: 4,
    kValue: 0.38,
    density: 1500,
    tags: ['acp', 'aluminium composite', 'seven', 'alucobond', 'cladding', 'fasad', 'indonesia'],
  },
  {
    id: 'wall-gypsum-12',
    name: 'Papan Gipsum (Jayaboard / Knauf) 12 mm',
    subtitle: 'Lapisan pelapis dalam & partisi drywall',
    wallSubgroup: 'cladding',
    matIdx: 4,
    defaultThickMm: 12,
    tags: ['gipsum', 'gypsum', 'jayaboard', 'knauf', 'drywall', 'interior', 'indonesia'],
  },
  {
    id: 'wall-plaster-15',
    name: 'Plesteran Pasir Semen + Acian 15 mm',
    subtitle: 'Lapisan plester standar eksterior/interior (SNI Tabel 5)',
    wallSubgroup: 'cladding',
    matIdx: 3,
    defaultThickMm: 15,
    tags: ['plester', 'semen', 'mortar', 'acian', 'sni'],
  },
  {
    id: 'wall-andesit-25',
    name: 'Cladding Batu Andesit / Paras Jogja 25 mm',
    subtitle: 'Finishing batu alam lokal tropis untuk aksen dinding eksterior',
    wallSubgroup: 'cladding',
    wallMatIdx: 3,
    alpha: 0.78,
    defaultThickMm: 25,
    kValue: 1.85,
    density: 2350,
    tags: ['andesit', 'paras jogja', 'batu alam', 'cladding', 'fasad', 'indonesia'],
  },
  {
    id: 'wall-granite-20',
    name: 'Pelapis Granit Cladding 20 mm',
    subtitle: 'Finishing fasad granit alam eksterior (SNI Tabel 5)',
    wallSubgroup: 'cladding',
    matIdx: 6,
    wallMatIdx: 3,
    alpha: 0.61,
    defaultThickMm: 20,
    tags: ['granit', 'batu', 'cladding', 'fasad'],
  },
  {
    id: 'wall-merbau-20',
    name: 'Cladding Kayu Merbau / Ulin Eksterior 20 mm',
    subtitle: 'Pelapis kayu keras tropis Indonesia berkonduktivitas rendah',
    wallSubgroup: 'cladding',
    wallMatIdx: 3,
    alpha: 0.72,
    defaultThickMm: 20,
    kValue: 0.16,
    density: 820,
    tags: ['kayu', 'merbau', 'ulin', 'bengkirai', 'timber', 'cladding', 'indonesia'],
  },
];

const WALL_DB_ITEMS: WallMaterialItem[] = WALL_PRESETS.map((p) => {
  const mat = typeof p.matIdx === 'number' ? SNI_TABEL_5[p.matIdx] : undefined;
  const kValue = p.kValue ?? mat?.k ?? 0.5;
  const density = p.density ?? mat?.density ?? 1200;
  const thickM = p.defaultThickMm / 1000;
  // Approximate standalone wall assembly U-value including film resistances (Rul 0.044 + Rup 0.12 = 0.164)
  const assemblyU = 1 / (0.164 + thickM / kValue);
  return {
    id: p.id,
    category: 'wall',
    wallSubgroup: p.wallSubgroup,
    name: p.name,
    subtitle: p.subtitle,
    matIdx: p.matIdx,
    wallMatIdx: p.wallMatIdx,
    alpha: p.alpha,
    defaultThickMm: p.defaultThickMm,
    kValue,
    density,
    layerU: Number(assemblyU.toFixed(2)),
    tags: p.tags,
  };
});

const ROOF_DB_ITEMS: RoofMaterialItem[] = [
  {
    id: 'roof-beton-xps',
    category: 'roof',
    roofRole: 'opaque',
    name: 'Dak Beton + Insulasi XPS 50 mm + Cat SRI',
    subtitle: 'Atap datar tropis kinerja tinggi (Ur & α rendah)',
    uValue: 0.45,
    alpha: 0.3,
    weightKgM2: 330,
    tags: ['atap', 'roof', 'dak beton', 'xps', 'insulasi', 'sri', 'putih'],
  },
  {
    id: 'roof-green',
    category: 'roof',
    roofRole: 'opaque',
    name: 'Atap Hijau Ekstensif (Green Roof)',
    subtitle: 'Dak beton + media tanam vegetasi + drainase',
    uValue: 0.38,
    alpha: 0.45,
    weightKgM2: 260,
    tags: ['green roof', 'atap hijau', 'taman atap', 'vegetasi'],
  },
  {
    id: 'roof-metal-glasswool',
    category: 'roof',
    roofRole: 'opaque',
    name: 'Atap Metal Putih + Glasswool 50 mm',
    subtitle: 'Atap bentang lebar / gudang berinsulasi ringan',
    uValue: 0.58,
    alpha: 0.35,
    weightKgM2: 38,
    tags: ['metal', 'spandek', 'zincalume', 'glasswool', 'ringan'],
  },
  {
    id: 'roof-genteng-foil',
    category: 'roof',
    roofRole: 'opaque',
    name: 'Genteng Keramik + Aluminium Foil',
    subtitle: 'Atap miring residensial & kampus berinsulasi reflektif',
    uValue: 0.85,
    alpha: 0.65,
    weightKgM2: 68,
    tags: ['genteng', 'keramik', 'foil', 'miring'],
  },
  {
    id: 'roof-beton-bare',
    category: 'roof',
    roofRole: 'opaque',
    name: 'Dak Beton Ekspos Tanpa Insulasi',
    subtitle: 'Baseline atap beton konvensional (beban panas tinggi)',
    uValue: 2.8,
    alpha: 0.86,
    weightKgM2: 320,
    tags: ['beton', 'ekspos', 'baseline', 'tanpa insulasi'],
  },
  {
    id: 'roof-sky-lowe',
    category: 'roof',
    roofRole: 'skylight',
    name: 'Skylight Double Glazing Low-E',
    subtitle: 'Atap kaca performa tinggi · SC & Us rendah',
    uValue: 1.8,
    sc: 0.32,
    tags: ['skylight', 'kaca atap', 'low-e', 'double glazing'],
  },
  {
    id: 'roof-sky-poly',
    category: 'roof',
    roofRole: 'skylight',
    name: 'Skylight Polycarbonate Twinwall 10 mm',
    subtitle: 'Atap transparan ringan untuk atrium & kanopi',
    uValue: 3.0,
    sc: 0.52,
    tags: ['skylight', 'polycarbonate', 'kanopi', 'atrium'],
  },
  {
    id: 'roof-sky-laminated',
    category: 'roof',
    roofRole: 'skylight',
    name: 'Skylight Kaca Laminated Tinted 12 mm',
    subtitle: 'Kaca pengaman berlapis untuk bukaan atap',
    uValue: 4.8,
    sc: 0.58,
    tags: ['skylight', 'laminated', 'tinted', 'kaca atap'],
  },
];

export const MATERIAL_DATABASE: MaterialDbItem[] = [
  ...GLASS_DB_ITEMS,
  ...WALL_DB_ITEMS,
  ...ROOF_DB_ITEMS,
];

const BUILTIN_ID_SET = new Set(MATERIAL_DATABASE.map((m) => m.id));

function clampFinite(val: unknown, min: number, max: number): number | null {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return null;
  if (num < min || num > max) return null;
  return num;
}

function cleanText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().replace(/\s+/g, ' ').slice(0, maxLen);
}

function normalizeMaterialItem(
  raw: unknown,
  fallbackAuthor?: string,
  index = 0
): MaterialDbItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const category = obj.category;
  const name = cleanText(obj.name, 96);
  if (!name) return null;

  const subtitle = cleanText(obj.subtitle, 140) || 'Material kolaborasi kustom';
  const author = cleanText(obj.author, 64) || fallbackAuthor || undefined;
  const rawTags = Array.isArray(obj.tags)
    ? obj.tags
        .map((t) => cleanText(t, 36).toLowerCase())
        .filter(Boolean)
        .slice(0, 10)
    : [];

  const rawId = cleanText(obj.id, 80);
  const safeId =
    rawId && !BUILTIN_ID_SET.has(rawId)
      ? rawId
      : `custom-${category}-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`;

  if (category === 'glass') {
    const uValue = clampFinite(obj.uValue, 0.2, 12);
    const sc = clampFinite(obj.sc, 0.05, 1.2);
    const vlt = clampFinite(obj.vlt ?? 50, 0, 100);
    if (uValue === null || sc === null || vlt === null) return null;
    const shgcRaw = clampFinite(obj.shgc, 0.04, 1.0);
    const shgc = shgcRaw !== null ? shgcRaw : Math.min(1, sc * 0.87);
    const rawGlassIdx =
      typeof obj.glassIdx === 'number' &&
      Number.isInteger(obj.glassIdx) &&
      obj.glassIdx >= 0 &&
      obj.glassIdx < GLASS_SPECS.length
        ? obj.glassIdx
        : undefined;
    return {
      id: safeId,
      category: 'glass',
      name,
      subtitle,
      glassIdx: rawGlassIdx,
      uValue: Number(uValue.toFixed(2)),
      sc: Number(sc.toFixed(2)),
      shgc: Number(shgc.toFixed(2)),
      vlt: Math.round(vlt),
      tags: Array.from(new Set(['kaca', 'custom', 'shgc', ...rawTags])),
      isCustom: true,
      author,
    };
  }

  if (category === 'wall') {
    const defaultThickMm = clampFinite(obj.defaultThickMm, 1, 1000);
    const kValue = clampFinite(obj.kValue, 0.01, 20);
    const density = clampFinite(obj.density ?? 100, 5, 5000);
    if (defaultThickMm === null || kValue === null || density === null) return null;
    const rawMatIdx =
      typeof obj.matIdx === 'number' &&
      Number.isInteger(obj.matIdx) &&
      obj.matIdx >= 0 &&
      obj.matIdx < SNI_TABEL_5.length
        ? obj.matIdx
        : undefined;
    const layerU = Number((1 / (0.164 + defaultThickMm / 1000 / kValue)).toFixed(2));
    return {
      id: safeId,
      category: 'wall',
      name,
      subtitle,
      matIdx: rawMatIdx,
      defaultThickMm: Math.round(defaultThickMm),
      kValue: Number(kValue.toFixed(3)),
      density: Math.round(density),
      layerU,
      tags: Array.from(new Set(['dinding', 'custom', ...rawTags])),
      isCustom: true,
      author,
    };
  }

  if (category === 'roof') {
    const roofRole = obj.roofRole === 'skylight' ? 'skylight' : 'opaque';
    const uValue = clampFinite(obj.uValue, 0.08, 12);
    if (uValue === null) return null;

    if (roofRole === 'opaque') {
      const alpha = clampFinite(obj.alpha ?? 0.5, 0.05, 1);
      const weightKgM2 = clampFinite(obj.weightKgM2 ?? 180, 5, 2000);
      if (alpha === null || weightKgM2 === null) return null;
      return {
        id: safeId,
        category: 'roof',
        roofRole: 'opaque',
        name,
        subtitle,
        uValue: Number(uValue.toFixed(2)),
        alpha: Number(alpha.toFixed(2)),
        weightKgM2: Math.round(weightKgM2),
        tags: Array.from(new Set(['atap', 'roof', 'custom', ...rawTags])),
        isCustom: true,
        author,
      };
    }

    const sc = clampFinite(obj.sc ?? 0.4, 0.05, 1.2);
    if (sc === null) return null;
    return {
      id: safeId,
      category: 'roof',
      roofRole: 'skylight',
      name,
      subtitle,
      uValue: Number(uValue.toFixed(2)),
      sc: Number(sc.toFixed(2)),
      tags: Array.from(new Set(['skylight', 'atap', 'custom', ...rawTags])),
      isCustom: true,
      author,
    };
  }

  return null;
}

export function loadCustomMaterials(): MaterialDbItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CUSTOM_MATERIALS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item, idx) => normalizeMaterialItem(item, undefined, idx))
      .filter((item): item is MaterialDbItem => item !== null);
  } catch {
    return [];
  }
}

export function saveCustomMaterials(items: MaterialDbItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CUSTOM_MATERIALS_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors silently
  }
}

export function buildMaterialSetJson(
  items: MaterialDbItem[],
  meta?: { setName?: string; author?: string }
): string {
  const payload: MaterialSetExportFile = {
    schema: 'gbl-material-set/v1',
    exportedAt: new Date().toISOString(),
    setName: meta?.setName?.trim() || 'Set Material Termal Green Building Lab',
    author: meta?.author?.trim() || undefined,
    materials: items.map((item) => ({
      ...item,
      isCustom: true,
      author: item.author || meta?.author?.trim() || undefined,
    })),
  };
  return JSON.stringify(payload, null, 2);
}

export function downloadMaterialSetJson(
  items: MaterialDbItem[],
  filename: string,
  meta?: { setName?: string; author?: string }
): void {
  const json = buildMaterialSetJson(items, meta);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.json') ? filename : `${filename}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export interface ParsedMaterialImport {
  materials: MaterialDbItem[];
  setName?: string;
  author?: string;
  skippedCount: number;
}

export function parseAndValidateMaterialSetJson(rawJson: string): ParsedMaterialImport {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Berkas JSON tidak valid atau rusak. Pastikan format JSON benar.');
  }

  let rawList: unknown[] = [];
  let setName: string | undefined;
  let author: string | undefined;

  if (Array.isArray(parsed)) {
    rawList = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (!Array.isArray(obj.materials)) {
      throw new Error('Berkas JSON harus memiliki array "materials" yang berisi spesifikasi material.');
    }
    rawList = obj.materials;
    setName = cleanText(obj.setName, 100) || undefined;
    author = cleanText(obj.author, 64) || undefined;
  } else {
    throw new Error('Format berkas material tidak dikenali.');
  }

  if (rawList.length === 0) {
    throw new Error('Berkas JSON tidak berisi item material apa pun.');
  }

  const materials: MaterialDbItem[] = [];
  let skippedCount = 0;

  rawList.forEach((entry, idx) => {
    const valid = normalizeMaterialItem(entry, author, idx);
    if (valid) {
      materials.push(valid);
    } else {
      skippedCount += 1;
    }
  });

  if (materials.length === 0) {
    throw new Error(
      'Tidak ada material yang valid ditemukan. Periksa properti termal (U-value, SC, k, atau tebal).'
    );
  }

  return { materials, setName, author, skippedCount };
}
