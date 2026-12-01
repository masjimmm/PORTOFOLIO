export type AssemblyCategory =
  | 'foundation'
  | 'structure'
  | 'facade'
  | 'roof'
  | 'interior';

export type MaterialCategory = 'concrete' | 'steel' | 'timber' | 'glass' | 'other';

export type CarbonUnit = 'm3' | 'm2' | 'ton';

export type VisualFinishKind =
  | 'concrete-opc'
  | 'concrete-ggbs'
  | 'steel-bof'
  | 'steel-eaf'
  | 'timber-clt'
  | 'brick-red'
  | 'aac-block'
  | 'curtain-alu'
  | 'curtain-lowe'
  | 'facade-timber'
  | 'roof-concrete'
  | 'roof-metal'
  | 'roof-green'
  | 'roof-tile'
  | 'interior-gypsum'
  | 'interior-mineral'
  | 'interior-foam'
  | 'interior-bio'
  | 'interior-ceramic'
  | 'interior-wood';

export interface EmbodiedCarbonMaterial {
  id: string;
  assembly: AssemblyCategory;
  materialCategory: MaterialCategory;
  name: string;
  subtitle: string;
  unit: CarbonUnit;
  /** Upfront embodied carbon factor (EN 15978 Modules A1-A3) in kg CO₂e per unit */
  factorKgCo2PerUnit: number;
  /** Optional biogenic carbon sequestered in timber/bio materials (negative kg CO₂e per unit, Module A1) */
  biogenicKgCo2PerUnit?: number;
  /** Source / standard note */
  source: string;
  visualFinish: VisualFinishKind;
}

export interface CarbonLineItem {
  id: string;
  assembly: AssemblyCategory;
  materialId: string;
  quantity: number;
}

export interface CarbonPreset {
  id: string;
  name: string;
  subtitle: string;
  gfaM2: number;
  storeys: number;
  items: Omit<CarbonLineItem, 'id'>[];
}

export const ASSEMBLY_META: Record<
  AssemblyCategory,
  { label: string; shortLabel: string; color: string; description: string }
> = {
  foundation: {
    label: 'Fondasi & Substruktur',
    shortLabel: 'Fondasi',
    color: '#5C574F',
    description: 'Pile cap, sloof, pelat dasar, dan tiang pancang bawah tanah.',
  },
  structure: {
    label: 'Struktur Utama',
    shortLabel: 'Struktur',
    color: '#1F5C46',
    description: 'Kolom, balok, inti geser, dan pelat lantai struktur atas.',
  },
  facade: {
    label: 'Dinding & Selubung Fasad',
    shortLabel: 'Fasad',
    color: '#0E7490',
    description: 'Dinding eksterior, curtain wall, bingkai kusen, dan kaca fasad.',
  },
  roof: {
    label: 'Struktur & Penutup Atap',
    shortLabel: 'Atap',
    color: '#C98A2C',
    description: 'Pelat atap, rangka penutup atap, insulasi atap, atau atap hijau.',
  },
  interior: {
    label: 'Interior & Insulasi',
    shortLabel: 'Interior',
    color: '#9E4A2A',
    description: 'Partisi, plafon, insulasi rongga, dan finishing lantai interior.',
  },
};

export const ASSEMBLY_ORDER: AssemblyCategory[] = [
  'foundation',
  'structure',
  'facade',
  'roof',
  'interior',
];

export const MATERIAL_CATEGORY_META: Record<
  MaterialCategory,
  { label: string; shortLabel: string; color: string; defaultMaterialId: string; defaultQty: number }
> = {
  concrete: {
    label: 'Beton (Concrete)',
    shortLabel: 'Beton',
    color: '#5C574F',
    defaultMaterialId: 'str-ggbs-rc',
    defaultQty: 450,
  },
  steel: {
    label: 'Baja (Steel)',
    shortLabel: 'Baja',
    color: '#B85D38',
    defaultMaterialId: 'str-steel-eaf',
    defaultQty: 40,
  },
  timber: {
    label: 'Kayu (Timber)',
    shortLabel: 'Kayu',
    color: '#1E5643',
    defaultMaterialId: 'str-clt',
    defaultQty: 180,
  },
  glass: {
    label: 'Kaca (Glass)',
    shortLabel: 'Kaca',
    color: '#0E7490',
    defaultMaterialId: 'fac-glass-dgu-lowe',
    defaultQty: 420,
  },
  other: {
    label: 'Pasangan & Interior',
    shortLabel: 'Lainnya',
    color: '#C98A2C',
    defaultMaterialId: 'fac-aac',
    defaultQty: 350,
  },
};

export const MATERIAL_CATEGORY_ORDER: MaterialCategory[] = [
  'concrete',
  'steel',
  'timber',
  'glass',
  'other',
];

export const EMBODIED_CARBON_MATERIALS: EmbodiedCarbonMaterial[] = [
  // ===== FOUNDATION =====
  {
    id: 'fnd-opc',
    assembly: 'foundation',
    materialCategory: 'concrete',
    name: 'Beton Fondasi OPC K-300',
    subtitle: 'Semen Portland biasa + tulangan besi standar',
    unit: 'm3',
    factorKgCo2PerUnit: 355,
    source: 'ICE v3 EPD · RC C30/37',
    visualFinish: 'concrete-opc',
  },
  {
    id: 'fnd-ggbs',
    assembly: 'foundation',
    materialCategory: 'concrete',
    name: 'Beton Fondasi Rendah Karbon (GGBS 50%)',
    subtitle: 'Substitusi terak tanur / fly ash — hemat ~38% karbon',
    unit: 'm3',
    factorKgCo2PerUnit: 218,
    source: 'ICE v3 EPD · 50% GGBS Blend',
    visualFinish: 'concrete-ggbs',
  },
  {
    id: 'fnd-steel-pile',
    assembly: 'foundation',
    materialCategory: 'steel',
    name: 'Tiang Pancang Baja (BOF)',
    subtitle: 'Profil baja pancang konvensional',
    unit: 'ton',
    factorKgCo2PerUnit: 2350,
    source: 'ICE v3 EPD · Structural Steel',
    visualFinish: 'steel-bof',
  },

  // ===== STRUCTURE =====
  {
    id: 'str-opc-rc',
    assembly: 'structure',
    materialCategory: 'concrete',
    name: 'Beton Bertulang OPC K-350',
    subtitle: 'Rangka kolom-balok & pelat beton bertulang konvensional',
    unit: 'm3',
    factorKgCo2PerUnit: 392,
    source: 'ICE v3 EPD · RC C35/45 + Rebar',
    visualFinish: 'concrete-opc',
  },
  {
    id: 'str-ggbs-rc',
    assembly: 'structure',
    materialCategory: 'concrete',
    name: 'Beton Bertulang Rendah Karbon (GGBS/FA)',
    subtitle: 'Beton blended semen + baja tulangan daur ulang EAF',
    unit: 'm3',
    factorKgCo2PerUnit: 242,
    source: 'ICE v3 EPD · Low-Carbon RC',
    visualFinish: 'concrete-ggbs',
  },
  {
    id: 'str-steel-bof',
    assembly: 'structure',
    materialCategory: 'steel',
    name: 'Baja Struktural Konvensional (BOF)',
    subtitle: 'Profil WF/H-Beam produksi tanur tinggi primer',
    unit: 'ton',
    factorKgCo2PerUnit: 2460,
    source: 'ICE v3 EPD · Primary Steel',
    visualFinish: 'steel-bof',
  },
  {
    id: 'str-steel-eaf',
    assembly: 'structure',
    materialCategory: 'steel',
    name: 'Baja Struktural Daur Ulang (EAF 85%)',
    subtitle: 'Baja electric-arc furnace berkandungan skrap tinggi',
    unit: 'ton',
    factorKgCo2PerUnit: 680,
    source: 'ICE v3 EPD · Recycled EAF Steel',
    visualFinish: 'steel-eaf',
  },
  {
    id: 'str-clt',
    assembly: 'structure',
    materialCategory: 'timber',
    name: 'Kayu Rekayasa CLT / Glulam (FSC)',
    subtitle: 'Struktur mass timber bersertifikat · menyimpan karbon biogenik',
    unit: 'm3',
    factorKgCo2PerUnit: 132,
    biogenicKgCo2PerUnit: -725,
    source: 'EN 15804 EPD · Cross-Laminated Timber',
    visualFinish: 'timber-clt',
  },

  // ===== FACADE =====
  {
    id: 'fac-curtain-alu',
    assembly: 'facade',
    materialCategory: 'glass',
    name: 'Curtain Wall Aluminium Primer + Kaca DGU',
    subtitle: 'Rangka aluminium konvensional + double glazing standar',
    unit: 'm2',
    factorKgCo2PerUnit: 148,
    source: 'EN 15804 EPD · Unitized CW',
    visualFinish: 'curtain-alu',
  },
  {
    id: 'fac-curtain-recycled',
    assembly: 'facade',
    materialCategory: 'glass',
    name: 'Curtain Wall Aluminium Daur Ulang + Low-E',
    subtitle: 'Aluminium 75% daur ulang (Hydro/CIRCAL) + kaca Low-E',
    unit: 'm2',
    factorKgCo2PerUnit: 74,
    source: 'EN 15804 EPD · Low-C CW',
    visualFinish: 'curtain-lowe',
  },
  {
    id: 'fac-glass-dgu-lowe',
    assembly: 'facade',
    materialCategory: 'glass',
    name: 'Kaca Double Glazing Low-E (DGU 6+12+6 mm)',
    subtitle: 'Unit kaca insulasi termal dengan lapisan selektif spektral',
    unit: 'm2',
    factorKgCo2PerUnit: 46,
    source: 'EN 15804 EPD · Insulated Glazing Unit',
    visualFinish: 'curtain-lowe',
  },
  {
    id: 'fac-glass-float-10',
    assembly: 'facade',
    materialCategory: 'glass',
    name: 'Kaca Float / Tempered 10 mm (Single Glazing)',
    subtitle: 'Panel kaca arsitektural monolitik tempered 10 mm',
    unit: 'm2',
    factorKgCo2PerUnit: 33,
    source: 'ICE v3 EPD · Toughened Float Glass',
    visualFinish: 'curtain-alu',
  },
  {
    id: 'fac-brick',
    assembly: 'facade',
    materialCategory: 'other',
    name: 'Dinding Bata Merah Plester (150 mm)',
    subtitle: 'Pasangan bata tanah liat bakar + plester pasir semen',
    unit: 'm2',
    factorKgCo2PerUnit: 66,
    source: 'ICE v3 EPD · Fired Clay Brick Wall',
    visualFinish: 'brick-red',
  },
  {
    id: 'fac-aac',
    assembly: 'facade',
    materialCategory: 'concrete',
    name: 'Dinding Bata Ringan AAC / Hebel (150 mm)',
    subtitle: 'Massa lebih ringan · emisi per m² lebih rendah dari bata bakar',
    unit: 'm2',
    factorKgCo2PerUnit: 42,
    source: 'ICE v3 EPD · Autoclaved Aerated Concrete',
    visualFinish: 'aac-block',
  },
  {
    id: 'fac-timber-screen',
    assembly: 'facade',
    materialCategory: 'timber',
    name: 'Panel Fasad Kayu / Bambu Laminasi + Bukaan',
    subtitle: 'Kisi-kisi peneduh tropis & panel bio-based rendah karbon',
    unit: 'm2',
    factorKgCo2PerUnit: 26,
    biogenicKgCo2PerUnit: -38,
    source: 'EN 15804 EPD · Timber Rainscreen',
    visualFinish: 'facade-timber',
  },

  // ===== ROOF =====
  {
    id: 'roof-rc-slab',
    assembly: 'roof',
    materialCategory: 'concrete',
    name: 'Dak Beton Bertulang + Waterproofing',
    subtitle: 'Pelat atap beton OPC 150 mm + membran aspal/bitumen',
    unit: 'm2',
    factorKgCo2PerUnit: 78,
    source: 'ICE v3 EPD · RC Flat Roof',
    visualFinish: 'roof-concrete',
  },
  {
    id: 'roof-metal-truss',
    assembly: 'roof',
    materialCategory: 'steel',
    name: 'Atap Metal Zincalume + Rangka Baja Ringan',
    subtitle: 'Penutup atap baja lapis + rangka truss ringan',
    unit: 'm2',
    factorKgCo2PerUnit: 54,
    source: 'ICE v3 EPD · Steel Sheet + Truss',
    visualFinish: 'roof-metal',
  },
  {
    id: 'roof-green',
    assembly: 'roof',
    materialCategory: 'other',
    name: 'Atap Hijau Ekstensif (Green Roof)',
    subtitle: 'Substrat vegetasi + drainase di atas dek rendah karbon',
    unit: 'm2',
    factorKgCo2PerUnit: 44,
    biogenicKgCo2PerUnit: -14,
    source: 'EN 15804 EPD · Extensive Green Roof',
    visualFinish: 'roof-green',
  },
  {
    id: 'roof-timber-tile',
    assembly: 'roof',
    materialCategory: 'timber',
    name: 'Rangka Kayu Rekayasa + Genteng Keramik',
    subtitle: 'Atap miring tropis rendah karbon dengan ventilasi atap',
    unit: 'm2',
    factorKgCo2PerUnit: 32,
    biogenicKgCo2PerUnit: -28,
    source: 'ICE v3 EPD · Timber Frame + Tile',
    visualFinish: 'roof-tile',
  },

  // ===== INTERIOR =====
  {
    id: 'int-gypsum',
    assembly: 'interior',
    materialCategory: 'other',
    name: 'Partisi & Plafon Papan Gipsum Standar',
    subtitle: 'Rangka hollow metal + papan gipsum 12 mm + cat interior',
    unit: 'm2',
    factorKgCo2PerUnit: 17.5,
    source: 'ICE v3 EPD · Plasterboard Partition',
    visualFinish: 'interior-gypsum',
  },
  {
    id: 'int-ceramic',
    assembly: 'interior',
    materialCategory: 'other',
    name: 'Penutup Lantai Keramik / Homogeneous Tile',
    subtitle: 'Ubin keramik bakar + perekat semen instan',
    unit: 'm2',
    factorKgCo2PerUnit: 29.0,
    source: 'ICE v3 EPD · Ceramic Floor Tile',
    visualFinish: 'interior-ceramic',
  },
  {
    id: 'int-wood-floor',
    assembly: 'interior',
    materialCategory: 'timber',
    name: 'Lantai Kayu Rekayasa / Bambu FSC',
    subtitle: 'Finishing lantai rendah karbon dengan penyimpanan biogenik',
    unit: 'm2',
    factorKgCo2PerUnit: 11.2,
    biogenicKgCo2PerUnit: -19,
    source: 'EN 15804 EPD · Engineered Wood',
    visualFinish: 'interior-wood',
  },
  {
    id: 'int-mineral-wool',
    assembly: 'interior',
    materialCategory: 'other',
    name: 'Insulasi Glasswool / Rockwool (50 mm)',
    subtitle: 'Insulasi termal & akustik rongga dinding / plafon',
    unit: 'm2',
    factorKgCo2PerUnit: 5.4,
    source: 'ICE v3 EPD · Mineral Wool Insulation',
    visualFinish: 'interior-mineral',
  },
  {
    id: 'int-xps-foam',
    assembly: 'interior',
    materialCategory: 'other',
    name: 'Insulasi Busa XPS / PIR (50 mm)',
    subtitle: 'Insulasi petrokimia berkinerja tinggi namun beremisi tinggi',
    unit: 'm2',
    factorKgCo2PerUnit: 14.8,
    source: 'ICE v3 EPD · Extruded Polystyrene',
    visualFinish: 'interior-foam',
  },
  {
    id: 'int-bio-insul',
    assembly: 'interior',
    materialCategory: 'timber',
    name: 'Insulasi Serat Kayu / Hemp (50 mm)',
    subtitle: 'Insulasi bio-based penyerap karbon',
    unit: 'm2',
    factorKgCo2PerUnit: 3.1,
    biogenicKgCo2PerUnit: -6.5,
    source: 'EN 15804 EPD · Wood-Fiber Insulation',
    visualFinish: 'interior-bio',
  },
];

export const CARBON_PRESETS: CarbonPreset[] = [
  {
    id: 'conventional',
    name: 'Baseline Konvensional',
    subtitle: 'Beton OPC + Curtain Wall Aluminium Primer + Dak Beton',
    gfaM2: 3600,
    storeys: 6,
    items: [
      { assembly: 'foundation', materialId: 'fnd-opc', quantity: 580 },
      { assembly: 'structure', materialId: 'str-opc-rc', quantity: 2150 },
      { assembly: 'structure', materialId: 'str-steel-bof', quantity: 95 },
      { assembly: 'facade', materialId: 'fac-curtain-alu', quantity: 1450 },
      { assembly: 'facade', materialId: 'fac-brick', quantity: 900 },
      { assembly: 'roof', materialId: 'roof-rc-slab', quantity: 620 },
      { assembly: 'interior', materialId: 'int-gypsum', quantity: 2800 },
      { assembly: 'interior', materialId: 'int-ceramic', quantity: 3400 },
      { assembly: 'interior', materialId: 'int-xps-foam', quantity: 1200 },
    ],
  },
  {
    id: 'hybrid-low-carbon',
    name: 'Hibrida Rendah Karbon',
    subtitle: 'Beton GGBS 50% + Baja EAF + AAC + Curtain Wall Daur Ulang',
    gfaM2: 3600,
    storeys: 6,
    items: [
      { assembly: 'foundation', materialId: 'fnd-ggbs', quantity: 540 },
      { assembly: 'structure', materialId: 'str-ggbs-rc', quantity: 1950 },
      { assembly: 'structure', materialId: 'str-steel-eaf', quantity: 85 },
      { assembly: 'facade', materialId: 'fac-curtain-recycled', quantity: 1250 },
      { assembly: 'facade', materialId: 'fac-aac', quantity: 1100 },
      { assembly: 'roof', materialId: 'roof-green', quantity: 620 },
      { assembly: 'interior', materialId: 'int-gypsum', quantity: 2600 },
      { assembly: 'interior', materialId: 'int-wood-floor', quantity: 3400 },
      { assembly: 'interior', materialId: 'int-mineral-wool', quantity: 1200 },
    ],
  },
  {
    id: 'mass-timber',
    name: 'Mass Timber CLT (Net-Zero)',
    subtitle: 'Struktur Kayu CLT + Fasad Kayu/Low-E + Atap Hijau',
    gfaM2: 3600,
    storeys: 6,
    items: [
      { assembly: 'foundation', materialId: 'fnd-ggbs', quantity: 390 },
      { assembly: 'structure', materialId: 'str-clt', quantity: 1120 },
      { assembly: 'structure', materialId: 'str-steel-eaf', quantity: 32 },
      { assembly: 'facade', materialId: 'fac-timber-screen', quantity: 1400 },
      { assembly: 'facade', materialId: 'fac-curtain-recycled', quantity: 950 },
      { assembly: 'roof', materialId: 'roof-green', quantity: 620 },
      { assembly: 'interior', materialId: 'int-wood-floor', quantity: 3400 },
      { assembly: 'interior', materialId: 'int-bio-insul', quantity: 1400 },
    ],
  },
];

export const RIBA_BENCHMARK_INTENSITY_KG_M2 = 500; // RIBA 2030 Climate Challenge target (upfront A1-A5)
export const BASELINE_INTENSITY_KG_M2 = 680; // Typical commercial reinforced concrete baseline

export function getCarbonRating(intensityKgM2: number): {
  label: string;
  tier: string;
  tone: 'good' | 'info' | 'warn' | 'bad';
  guidance: string;
} {
  if (intensityKgM2 <= 350) {
    return {
      label: 'Sangat Rendah (A+)',
      tier: 'Target Net-Zero / RIBA 2030+',
      tone: 'good',
      guidance: 'Melampaui target karbon rendah RIBA 2030 & LETI A+.',
    };
  }
  if (intensityKgM2 <= 500) {
    return {
      label: 'Efisien (RIBA 2030)',
      tier: 'Lulus Target <= 500 kgCO₂e/m²',
      tone: 'info',
      guidance: 'Memenuhi ambang batas upfront embodied carbon RIBA 2030.',
    };
  }
  if (intensityKgM2 <= 650) {
    return {
      label: 'Cukup / Moderat',
      tier: 'LETI Band B–C',
      tone: 'warn',
      guidance: 'Pertimbangkan substitusi semen GGBS/fly ash atau aluminium daur ulang.',
    };
  }
  return {
    label: 'Emisi Tinggi',
    tier: 'Di atas Baseline Konvensional',
    tone: 'bad',
    guidance: 'Dominasi beton OPC / baja primer tinggi. Optimalkan struktur & fasad.',
  };
}
