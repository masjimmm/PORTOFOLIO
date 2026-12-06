import {
  getAhspComponentPrice,
  getCityAhspById,
  getComponentTkdnInfo,
  HSPK_ITEMS,
  RAB_CONCRETE_SUBGROUPS,
  RAB_DIVISIONS,
  resolveConcreteSubGroup,
  resolveDivisionForItem,
  type AhspComponentGroup,
  type RabCityAhspProfile,
  type RabConcreteSubGroup,
  type RabDivisionId,
  type RabRegionKey,
} from '../data/rabAhspData';
import type { RabBoqLineItem, RabProjectMasterData } from './rabExcelExport';

/* ============================================================================
   10-SECTION EXECUTIVE RAB REPORT DATA ENGINE (READ-ONLY MIRROR OF EXCEL 10-SHEET)
   Preserves 100% identical AHSP coefficients, IKK BPS, TKDN, and RAB formulas:
   1. M            — Master Data Proyek & Kontrak
   2. V            — Back Up Perhitungan Volume (+ Sketsa Preview)
   3. D UBA        — Daftar Harga Upah / Bahan / Alat (Kota/Kabupaten)
   4. A            — Analisa Harga Satuan Pekerjaan (Blok A/B/C/D/E/F)
   5. AnT          — Analisa Terurai + Crosscheck 1 & 2
   6. DA           — Daftar Analisa Harga Satuan Pekerjaan
   7. R UBA        — Rekapitulasi Kebutuhan Upah / Bahan / Alat
   8. TKDN         — Rekapitulasi Tingkat Komponen Dalam Negeri
   9. RAB          — Rencana Anggaran Biaya (13 Divisi + 5 Sub-Beton + PPN 11%)
   10. REKAP LANTAI — Rekapitulasi Biaya per Lantai / Zona & 13 Divisi
   ============================================================================ */

export interface ReportResourceRow {
  key: string;
  group: AhspComponentGroup;
  code: string;
  name: string;
  unit: string;
  unitPrice: number;
  sniSpec: string;
  note: string;
  totalVolume: number;
  totalAmount: number;
  tkdnSpec: string;
  tkdnCertificate: string;
  tkdnFraction: number;
  kdnAmount: number;
  klnAmount: number;
}

export interface ReportAnalysisCompRow {
  resKey: string;
  group: AhspComponentGroup;
  code: string;
  name: string;
  unit: string;
  coef: number;
  unitPrice: number;
  amount: number;
}

export interface ReportAnalysisBlock {
  analysisKey: string;
  code: string;
  name: string;
  unit: string;
  overheadPct: number;
  upahRows: ReportAnalysisCompRow[];
  bahanRows: ReportAnalysisCompRow[];
  alatRows: ReportAnalysisCompRow[];
  subtotalUpah: number;
  subtotalBahan: number;
  subtotalAlat: number;
  jumlahABC: number;
  overheadAmount: number;
  finalUnitPrice: number;
}

export interface ReportVolumeRow {
  no: number;
  id: string;
  code: string;
  name: string;
  floor: string;
  unit: string;
  hasDims: boolean;
  p: number;
  l: number;
  t: number;
  jml: number;
  faktor: number;
  pengurang: number;
  formulaLabel: string;
  sketchNote: string;
  sketchImageDataUrl?: string;
  totalVolume: number;
}

export interface ReportAntCompLine {
  name: string;
  codeChar: 'u' | 'b' | 'a';
  unit: string;
  coef: number;
  volTotal: number;
  unitPrice: number;
  amount: number;
  upahCheck: number;
  bahanCheck: number;
  alatCheck: number;
}

export interface ReportAntWorkBlock {
  noLabel: string;
  workName: string;
  workCode: string;
  unit: string;
  workVolume: number;
  totalDirectCost: number;
  components: ReportAntCompLine[];
}

export interface ReportRabItemLine {
  noLabel: number;
  id: string;
  code: string;
  name: string;
  floor: string;
  spec: string;
  unit: string;
  volume: number;
  unitPrice: number;
  amount: number;
  weightPct: number;
  concreteSubGroup?: RabConcreteSubGroup;
}

export interface ReportRabConcreteGroup {
  code: string;
  label: string;
  items: ReportRabItemLine[];
}

export interface ReportRabDivisionGroup {
  id: RabDivisionId;
  roman: string;
  label: string;
  shortName: string;
  itemCount: number;
  subtotal: number;
  weightPct: number;
  items: ReportRabItemLine[];
  concreteSubGroups?: ReportRabConcreteGroup[];
}

export interface ReportFloorSummaryRow {
  floor: string;
  itemCount: number;
  subtotal: number;
  weightPct: number;
  estimatedAreaM2: number;
  costPerM2: number;
}

export interface RabExecutiveReportData {
  master: {
    namaPekerjaan: string;
    tahunAnggaran: string;
    kabupaten: string;
    provinsi: string;
    ppk: string;
    nipPpk: string;
    pelaksana: string;
    noSuratPerjanjian: string;
    paketPekerjaan: string;
    tanggalKontrak: string;
    noSpk: string;
    pengawas: string;
    overheadPct: number;
    ahspSource: string;
    wageIndex: number;
    materialIndex: number;
    equipmentIndex: number;
    ikk: number;
    buildingAreaM2: number;
    workspaceLabel: string;
  };
  volumes: ReportVolumeRow[];
  duba: {
    upah: ReportResourceRow[];
    bahan: ReportResourceRow[];
    alat: ReportResourceRow[];
  };
  analyses: ReportAnalysisBlock[];
  ant: {
    blocks: ReportAntWorkBlock[];
    totalUpah: number;
    totalBahan: number;
    totalAlat: number;
    totalDirect: number;
    roundedDirect: number;
  };
  ruba: {
    upah: ReportResourceRow[];
    bahan: ReportResourceRow[];
    alat: ReportResourceRow[];
    totalUpah: number;
    totalBahan: number;
    totalAlat: number;
    totalDirect: number;
    roundedDirect: number;
    upahPct: number;
    bahanPct: number;
    alatPct: number;
  };
  tkdn: {
    upah: ReportResourceRow[];
    bahan: ReportResourceRow[];
    alat: ReportResourceRow[];
    totalDirect: number;
    totalKdn: number;
    totalKln: number;
    roundedDirect: number;
    roundedKdn: number;
    roundedKln: number;
    tkdnPct: number;
    klnPct: number;
    targetMinPct: number;
    meetsTarget: boolean;
    upahKdn: number;
    bahanKdn: number;
    alatKdn: number;
  };
  rab: {
    divisions: ReportRabDivisionGroup[];
    all13DivisionsSummary: {
      id: RabDivisionId;
      roman: string;
      label: string;
      shortName: string;
      itemCount: number;
      subtotal: number;
      weightPct: number;
      active: boolean;
    }[];
    sortedActiveDivisions: {
      id: RabDivisionId;
      roman: string;
      label: string;
      shortName: string;
      itemCount: number;
      subtotal: number;
      weightPct: number;
    }[];
    totalItems: number;
    totalNetto: number;
    ppn11: number;
    totalBruto: number;
    totalRounded: number;
    costPerM2: number;
    totalWeightPct: number;
  };
  rekapLantai: {
    floors: ReportFloorSummaryRow[];
    totalItems: number;
    totalNetto: number;
    totalAreaM2: number;
    avgCostPerM2: number;
  };
}

export function formatJakartaPrintTimestamp(date: Date = new Date()): string {
  try {
    const datePart = new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    }).format(date);
    const timePart = new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
      .format(date)
      .replace('.', ':');
    return `Dicetak pada: ${datePart}, ${timePart} WIB`;
  } catch {
    const fallback = date.toISOString().slice(0, 16).replace('T', ', ');
    return `Dicetak pada: ${fallback} WIB`;
  }
}

export function buildRabExecutiveReportData(params: {
  master: RabProjectMasterData;
  region: RabRegionKey;
  cityProfile?: RabCityAhspProfile;
  items: RabBoqLineItem[];
  coefOverrides: Record<string, number>;
  floors: string[];
  buildingAreaM2: number;
  workspaceLabel: string;
}): RabExecutiveReportData {
  const { master, region, items, coefOverrides, floors, buildingAreaM2, workspaceLabel } = params;
  const city = params.cityProfile || getCityAhspById(undefined, region);
  const overheadPct = Number.isFinite(master.overheadPct) ? master.overheadPct : 10;

  // 1. Collect unique resources (D UBA) and unique analyses (A & DA) — exact mirror of rabExcelExport.ts
  const resourceMap = new Map<string, ReportResourceRow>();
  const analysisMap = new Map<string, ReportAnalysisBlock>();

  const ensureResource = (r: {
    key: string;
    group: AhspComponentGroup;
    code: string;
    name: string;
    unit: string;
    unitPrice: number;
    sniSpec: string;
    note: string;
  }) => {
    if (!resourceMap.has(r.key)) {
      const tkdnMeta = getComponentTkdnInfo(r.code, r.name, r.group, r.sniSpec);
      resourceMap.set(r.key, {
        ...r,
        totalVolume: 0,
        totalAmount: 0,
        tkdnSpec: tkdnMeta.spec,
        tkdnCertificate: tkdnMeta.certificate,
        tkdnFraction: tkdnMeta.tkdnFraction,
        kdnAmount: 0,
        klnAmount: 0,
      });
    }
  };

  for (const line of items) {
    const hspk = HSPK_ITEMS.find((h) => h.id === line.hspkId);
    const analysisKey = hspk ? hspk.id : `manual:${line.code}:${line.name}`;
    if (!analysisMap.has(analysisKey)) {
      if (hspk) {
        const comps: ReportAnalysisCompRow[] = hspk.components.map((comp) => {
          const ovKey = `${hspk.id}:${comp.id}`;
          const coef = ovKey in coefOverrides ? coefOverrides[ovKey] : comp.coef;
          const unitPrice = Math.round(getAhspComponentPrice(comp, region, city));
          const resKey = `${comp.group}:${comp.code}:${comp.name.toLowerCase()}`;
          ensureResource({
            key: resKey,
            group: comp.group,
            code: comp.code,
            name: comp.name,
            unit: comp.unit,
            unitPrice,
            sniSpec: comp.sniSpec,
            note: `${city.city} · ${comp.sniSpec}`,
          });
          return {
            resKey,
            group: comp.group,
            code: comp.code,
            name: comp.name,
            unit: comp.unit,
            coef,
            unitPrice,
            amount: coef * unitPrice,
          };
        });
        const upahRows = comps.filter((c) => c.group === 'A_TENAGA');
        const bahanRows = comps.filter((c) => c.group === 'B_BAHAN');
        const alatRows = comps.filter((c) => c.group === 'C_PERALATAN');
        const subtotalUpah = upahRows.reduce((s, c) => s + c.amount, 0);
        const subtotalBahan = bahanRows.reduce((s, c) => s + c.amount, 0);
        const subtotalAlat = alatRows.reduce((s, c) => s + c.amount, 0);
        const jumlahABC = subtotalUpah + subtotalBahan + subtotalAlat;
        const overheadAmount = jumlahABC * (overheadPct / 100);
        const finalUnitPrice = Math.round(jumlahABC + overheadAmount);
        analysisMap.set(analysisKey, {
          analysisKey,
          code: hspk.code,
          name: hspk.name,
          unit: hspk.unit,
          overheadPct,
          upahRows,
          bahanRows,
          alatRows,
          subtotalUpah,
          subtotalBahan,
          subtotalAlat,
          jumlahABC,
          overheadAmount,
          finalUnitPrice,
        });
      } else {
        const baseNoOv =
          overheadPct > 0
            ? Math.round(line.unitPriceHps / (1 + overheadPct / 100))
            : Math.round(line.unitPriceHps);
        const resKey = `B_BAHAN:${line.code}:${line.name.toLowerCase()}`;
        ensureResource({
          key: resKey,
          group: 'B_BAHAN',
          code: line.code,
          name: line.name,
          unit: line.unit,
          unitPrice: baseNoOv,
          sniSpec: line.spec || 'Spesifikasi Manual Proyek',
          note: `Item Manual · ${city.city}`,
        });
        const compRow: ReportAnalysisCompRow = {
          resKey,
          group: 'B_BAHAN',
          code: line.code,
          name: line.name,
          unit: line.unit,
          coef: 1,
          unitPrice: baseNoOv,
          amount: baseNoOv,
        };
        const overheadAmount = baseNoOv * (overheadPct / 100);
        analysisMap.set(analysisKey, {
          analysisKey,
          code: line.code,
          name: line.name,
          unit: line.unit,
          overheadPct,
          upahRows: [],
          bahanRows: [compRow],
          alatRows: [],
          subtotalUpah: 0,
          subtotalBahan: baseNoOv,
          subtotalAlat: 0,
          jumlahABC: baseNoOv,
          overheadAmount,
          finalUnitPrice: Math.round(baseNoOv + overheadAmount),
        });
      }
    }
  }

  // 2. Build Section V (Back Up Volume + Sketch preview metadata)
  const volumeByItemId = new Map<string, number>();
  const volumes: ReportVolumeRow[] = items.map((line, idx) => {
    const hasDims =
      (line.volLength ?? 0) > 0 || (line.volWidth ?? 0) > 0 || (line.volHeight ?? 0) > 0;
    const p = hasDims ? line.volLength ?? 0 : 0;
    const l = hasDims ? line.volWidth ?? 0 : 0;
    const t = hasDims ? line.volHeight ?? 0 : 0;
    const jml = hasDims ? line.volCount ?? 1 : Number(line.volumeHps.toFixed(3));
    const faktor = line.volFactor ?? 1;
    const pengurang = line.volDeduction ?? 0;

    const computedVol = hasDims
      ? Math.max(
          0,
          (p > 0 ? p : 1) * (l > 0 ? l : 1) * (t > 0 ? t : 1) * jml * faktor - pengurang
        )
      : Math.max(0, jml * faktor - pengurang);

    const totalVolume = Number(computedVol.toFixed(3));
    volumeByItemId.set(line.id, totalVolume);

    const dimStr = hasDims
      ? `${p > 0 ? `P=${p}` : ''}${l > 0 ? ` × L=${l}` : ''}${t > 0 ? ` × T=${t}` : ''} × ${jml} unit${
          pengurang > 0 ? ` − ${pengurang}` : ''
        }`.replace(/^ × /, '')
      : `Vol langsung ${jml}${faktor !== 1 ? ` × ${faktor}` : ''}${
          pengurang > 0 ? ` − ${pengurang}` : ''
        }`;

    return {
      no: idx + 1,
      id: line.id,
      code: line.code,
      name: line.name,
      floor: line.floor || 'Lantai 1',
      unit: line.unit,
      hasDims,
      p,
      l,
      t,
      jml,
      faktor,
      pengurang,
      formulaLabel: dimStr,
      sketchNote: line.volSketchNote || (hasDims ? `Sketsa ${dimStr}` : 'Volume input langsung'),
      sketchImageDataUrl: line.customSketchImage || line.volSketchImageDataUrl,
      totalVolume,
    };
  });

  // 3. Build Section AnT (Analisa Terurai) & accumulate R UBA + TKDN exact values
  const antBlocks: ReportAntWorkBlock[] = [];
  let antTotalUpah = 0;
  let antTotalBahan = 0;
  let antTotalAlat = 0;

  items.forEach((line, idx) => {
    const hspk = HSPK_ITEMS.find((h) => h.id === line.hspkId);
    const analysisKey = hspk ? hspk.id : `manual:${line.code}:${line.name}`;
    const block = analysisMap.get(analysisKey);
    if (!block) return;

    const workVol = volumeByItemId.get(line.id) ?? line.volumeHps;
    const allComps = [...block.upahRows, ...block.bahanRows, ...block.alatRows];
    let blockSum = 0;

    const compLines: ReportAntCompLine[] = allComps.map((c) => {
      const codeChar: 'u' | 'b' | 'a' =
        c.group === 'A_TENAGA' ? 'u' : c.group === 'B_BAHAN' ? 'b' : 'a';
      const volTotal = workVol * c.coef;
      const amount = volTotal * c.unitPrice;
      blockSum += amount;

      const upahCheck = codeChar === 'u' ? amount : 0;
      const bahanCheck = codeChar === 'b' ? amount : 0;
      const alatCheck = codeChar === 'a' ? amount : 0;
      antTotalUpah += upahCheck;
      antTotalBahan += bahanCheck;
      antTotalAlat += alatCheck;

      const res = resourceMap.get(c.resKey);
      if (res) {
        res.totalVolume += volTotal;
        res.totalAmount += amount;
      }

      return {
        name: c.name,
        codeChar,
        unit: c.unit,
        coef: c.coef,
        volTotal,
        unitPrice: c.unitPrice,
        amount,
        upahCheck,
        bahanCheck,
        alatCheck,
      };
    });

    antBlocks.push({
      noLabel: `${idx + 1}.0`,
      workName: line.name,
      workCode: block.code,
      unit: line.unit,
      workVolume: workVol,
      totalDirectCost: blockSum,
      components: compLines,
    });
  });

  // Finalize KDN/KLN on every resource (exact match to Sheet TKDN)
  const allResources = Array.from(resourceMap.values()).map((r) => {
    const kdnAmount = r.totalAmount * r.tkdnFraction;
    const klnAmount = Math.max(0, r.totalAmount - kdnAmount);
    return {
      ...r,
      kdnAmount,
      klnAmount,
    };
  });

  const upahResources = allResources.filter((r) => r.group === 'A_TENAGA');
  const bahanResources = allResources.filter((r) => r.group === 'B_BAHAN');
  const alatResources = allResources.filter((r) => r.group === 'C_PERALATAN');

  const rubaTotalUpah = upahResources.reduce((s, r) => s + r.totalAmount, 0);
  const rubaTotalBahan = bahanResources.reduce((s, r) => s + r.totalAmount, 0);
  const rubaTotalAlat = alatResources.reduce((s, r) => s + r.totalAmount, 0);
  const rubaTotalDirect = rubaTotalUpah + rubaTotalBahan + rubaTotalAlat;
  const rubaRoundedDirect = Math.round(rubaTotalDirect / 1000) * 1000;

  const tkdnTotalKdn = allResources.reduce((s, r) => s + r.kdnAmount, 0);
  const tkdnTotalKln = allResources.reduce((s, r) => s + r.klnAmount, 0);
  const tkdnPct = rubaTotalDirect > 0 ? (tkdnTotalKdn / rubaTotalDirect) * 100 : 0;
  const klnPct = rubaTotalDirect > 0 ? (tkdnTotalKln / rubaTotalDirect) * 100 : 0;
  const upahKdn = upahResources.reduce((s, r) => s + r.kdnAmount, 0);
  const bahanKdn = bahanResources.reduce((s, r) => s + r.kdnAmount, 0);
  const alatKdn = alatResources.reduce((s, r) => s + r.kdnAmount, 0);
  const targetMinPct = 40;

  // 4. Build Section RAB (13 Divisions + 5 Concrete Subgroups + PPN 11% + Dibulatkan)
  const itemsByDiv = new Map<RabDivisionId, RabBoqLineItem[]>();
  for (const line of items) {
    const div = resolveDivisionForItem({
      division: line.division,
      category: line.category,
      name: line.name,
    });
    const list = itemsByDiv.get(div.id) || [];
    list.push(line);
    itemsByDiv.set(div.id, list);
  }

  // First compute totalNetto using DA unit prices × V volumes (exact mirror of Sheet RAB)
  const itemEvaluatedMap = new Map<string, { vol: number; unitPrice: number; amount: number; spec: string }>();
  let totalNetto = 0;

  for (const line of items) {
    const hspk = HSPK_ITEMS.find((h) => h.id === line.hspkId);
    const analysisKey = hspk ? hspk.id : `manual:${line.code}:${line.name}`;
    const block = analysisMap.get(analysisKey);
    const vol = volumeByItemId.get(line.id) ?? line.volumeHps;
    const unitPrice = block ? block.finalUnitPrice : Math.round(line.unitPriceHps);
    const amount = vol * unitPrice;
    const spec =
      line.spec ||
      hspk?.components.find((c) => c.group === 'B_BAHAN')?.sniSpec ||
      'Sesuai SNI & RKS';
    itemEvaluatedMap.set(line.id, { vol, unitPrice, amount, spec });
    totalNetto += amount;
  }

  const divisions: ReportRabDivisionGroup[] = [];
  const all13DivisionsSummary: RabExecutiveReportData['rab']['all13DivisionsSummary'] = [];

  for (const div of RAB_DIVISIONS) {
    const divItems = itemsByDiv.get(div.id) || [];
    if (divItems.length === 0) {
      all13DivisionsSummary.push({
        id: div.id,
        roman: div.roman,
        label: div.label,
        shortName: div.shortName,
        itemCount: 0,
        subtotal: 0,
        weightPct: 0,
        active: false,
      });
      continue;
    }

    const toRabLine = (line: RabBoqLineItem, noLabel: number): ReportRabItemLine => {
      const ev = itemEvaluatedMap.get(line.id)!;
      return {
        noLabel,
        id: line.id,
        code: line.code,
        name: line.name,
        floor: line.floor || div.defaultFloor,
        spec: ev.spec,
        unit: line.unit,
        volume: ev.vol,
        unitPrice: ev.unitPrice,
        amount: ev.amount,
        weightPct: totalNetto > 0 ? (ev.amount / totalNetto) * 100 : 0,
        concreteSubGroup: line.concreteSubGroup,
      };
    };

    let concreteSubGroups: ReportRabConcreteGroup[] | undefined;
    let builtLines: ReportRabItemLine[] = [];

    if (div.id === 'div-4') {
      concreteSubGroups = [];
      for (const sg of RAB_CONCRETE_SUBGROUPS) {
        const sgItems = divItems.filter(
          (ln) =>
            resolveConcreteSubGroup({
              concreteSubGroup: ln.concreteSubGroup,
              name: ln.name,
            }) === sg.id
        );
        if (sgItems.length === 0) continue;
        const mapped = sgItems.map((ln, idx) => toRabLine(ln, idx + 1));
        concreteSubGroups.push({ code: sg.code, label: sg.label, items: mapped });
        builtLines = builtLines.concat(mapped);
      }
    } else {
      builtLines = divItems.map((ln, idx) => toRabLine(ln, idx + 1));
    }

    const subtotal = builtLines.reduce((s, it) => s + it.amount, 0);
    const weightPct = totalNetto > 0 ? (subtotal / totalNetto) * 100 : 0;

    divisions.push({
      id: div.id,
      roman: div.roman,
      label: div.label,
      shortName: div.shortName,
      itemCount: builtLines.length,
      subtotal,
      weightPct,
      items: builtLines,
      concreteSubGroups,
    });

    all13DivisionsSummary.push({
      id: div.id,
      roman: div.roman,
      label: div.label,
      shortName: div.shortName,
      itemCount: builtLines.length,
      subtotal,
      weightPct,
      active: true,
    });
  }

  const sortedActiveDivisions = divisions
    .map((d) => ({
      id: d.id,
      roman: d.roman,
      label: d.label,
      shortName: d.shortName,
      itemCount: d.itemCount,
      subtotal: d.subtotal,
      weightPct: d.weightPct,
    }))
    .sort((a, b) => b.subtotal - a.subtotal);

  const ppn11 = totalNetto * 0.11;
  const totalBruto = totalNetto + ppn11;
  const totalRounded = Math.round(totalBruto / 1000) * 1000;
  const safeArea = Math.max(1, buildingAreaM2 || 100);
  const costPerM2 = totalRounded / safeArea;

  // 5. Build Section REKAP LANTAI (with per-floor cost/m² comparison)
  const floorOrder: string[] = [];
  const floorTotals = new Map<string, { count: number; subtotal: number }>();

  for (const fl of floors) {
    if (!floorOrder.includes(fl)) floorOrder.push(fl);
  }
  for (const line of items) {
    const div = resolveDivisionForItem({
      division: line.division,
      category: line.category,
      name: line.name,
    });
    const fl = line.floor || div.defaultFloor;
    if (!floorOrder.includes(fl)) floorOrder.push(fl);
    const ev = itemEvaluatedMap.get(line.id);
    const prev = floorTotals.get(fl) || { count: 0, subtotal: 0 };
    prev.count += 1;
    prev.subtotal += ev ? ev.amount : 0;
    floorTotals.set(fl, prev);
  }

  const activeFloorsForArea = floorOrder.filter((fl) => (floorTotals.get(fl)?.count ?? 0) > 0);
  const perFloorArea =
    activeFloorsForArea.length > 0 ? safeArea / activeFloorsForArea.length : safeArea;

  const floorSummaryRows: ReportFloorSummaryRow[] = floorOrder
    .map((fl) => {
      const stat = floorTotals.get(fl) || { count: 0, subtotal: 0 };
      const weightPct = totalNetto > 0 ? (stat.subtotal / totalNetto) * 100 : 0;
      const estimatedAreaM2 = stat.count > 0 ? perFloorArea : 0;
      const floorCostPerM2 = estimatedAreaM2 > 0 ? stat.subtotal / estimatedAreaM2 : 0;
      return {
        floor: fl,
        itemCount: stat.count,
        subtotal: stat.subtotal,
        weightPct,
        estimatedAreaM2,
        costPerM2: floorCostPerM2,
      };
    })
    .filter((r) => r.itemCount > 0 || floorOrder.length <= 6);

  return {
    master: {
      namaPekerjaan: master.namaPekerjaan || 'Pekerjaan Konstruksi Gedung',
      tahunAnggaran: master.tahunAnggaran || String(new Date().getFullYear()),
      kabupaten: master.kabupaten || city.city,
      provinsi: master.provinsi || city.province,
      ppk: master.ppk || '-',
      nipPpk: master.nipPpk || '-',
      pelaksana: master.pelaksana || '-',
      noSuratPerjanjian: master.noSuratPerjanjian || '-',
      paketPekerjaan: master.paketPekerjaan || master.namaPekerjaan || '-',
      tanggalKontrak: master.tanggalKontrak || '-',
      noSpk: master.noSpk || '-',
      pengawas: master.pengawas || '-',
      overheadPct,
      ahspSource: city.ahspSource,
      wageIndex: city.wageIndex,
      materialIndex: city.materialIndex,
      equipmentIndex: city.equipmentIndex,
      ikk: city.ikk,
      buildingAreaM2: safeArea,
      workspaceLabel,
    },
    volumes,
    duba: {
      upah: upahResources,
      bahan: bahanResources,
      alat: alatResources,
    },
    analyses: Array.from(analysisMap.values()),
    ant: {
      blocks: antBlocks,
      totalUpah: antTotalUpah,
      totalBahan: antTotalBahan,
      totalAlat: antTotalAlat,
      totalDirect: antTotalUpah + antTotalBahan + antTotalAlat,
      roundedDirect: Math.round((antTotalUpah + antTotalBahan + antTotalAlat) / 1000) * 1000,
    },
    ruba: {
      upah: upahResources,
      bahan: bahanResources,
      alat: alatResources,
      totalUpah: rubaTotalUpah,
      totalBahan: rubaTotalBahan,
      totalAlat: rubaTotalAlat,
      totalDirect: rubaTotalDirect,
      roundedDirect: rubaRoundedDirect,
      upahPct: rubaTotalDirect > 0 ? (rubaTotalUpah / rubaTotalDirect) * 100 : 0,
      bahanPct: rubaTotalDirect > 0 ? (rubaTotalBahan / rubaTotalDirect) * 100 : 0,
      alatPct: rubaTotalDirect > 0 ? (rubaTotalAlat / rubaTotalDirect) * 100 : 0,
    },
    tkdn: {
      upah: upahResources,
      bahan: bahanResources,
      alat: alatResources,
      totalDirect: rubaTotalDirect,
      totalKdn: tkdnTotalKdn,
      totalKln: tkdnTotalKln,
      roundedDirect: rubaRoundedDirect,
      roundedKdn: Math.round(tkdnTotalKdn / 1000) * 1000,
      roundedKln: Math.round(tkdnTotalKln / 1000) * 1000,
      tkdnPct,
      klnPct,
      targetMinPct,
      meetsTarget: tkdnPct >= targetMinPct,
      upahKdn,
      bahanKdn,
      alatKdn,
    },
    rab: {
      divisions,
      all13DivisionsSummary,
      sortedActiveDivisions,
      totalItems: items.length,
      totalNetto,
      ppn11,
      totalBruto,
      totalRounded,
      costPerM2,
      totalWeightPct: totalNetto > 0 ? 100 : 0,
    },
    rekapLantai: {
      floors: floorSummaryRows,
      totalItems: items.length,
      totalNetto,
      totalAreaM2: safeArea,
      avgCostPerM2: totalNetto / safeArea,
    },
  };
}
