// xlsx diimpor dinamis di fungsi ekspor agar tidak membebani bundle awal/reload.
import {
  computeAhspBreakdown,
  getAhspComponentPrice,
  getCityAhspById,
  getComponentTkdnInfo,
  getHsbPerM2,
  HSPK_ITEMS,
  RAB_CONCRETE_SUBGROUPS,
  RAB_DIVISIONS,
  RAB_REGIONS,
  resolveConcreteSubGroup,
  resolveDivisionForItem,
  type AhspComponentGroup,
  type HsbPrototypeItem,
  type RabCityAhspProfile,
  type RabConcreteSubGroup,
  type RabDivisionId,
  type RabRegionKey,
} from '../data/rabAhspData';

export interface RabBoqLineItem {
  id: string;
  hspkId: string;
  code: string;
  name: string;
  spec?: string;
  category: string;
  division: RabDivisionId;
  concreteSubGroup?: RabConcreteSubGroup;
  floor: string;
  unit: string;
  volumeHps: number;
  unitPriceHps: number;
  contractUnitPrice: number;
  auditPhysicalVolume: number;
  // Optional Back Up Perhitungan Volume (Sheet V)
  volLength?: number;
  volWidth?: number;
  volHeight?: number;
  volCount?: number;
  volFactor?: number;
  volDeduction?: number;
  volSketchNote?: string;
  volSketchImageDataUrl?: string;
  customSketchImage?: string;
}

export interface RabProjectMasterData {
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
}

export interface AhspOverrideAuditEntry {
  id: string;
  timestampIso: string;
  userEmail: string;
  hspkCode: string;
  hspkName: string;
  componentCode: string;
  componentName: string;
  oldCoef: number;
  newCoef: number;
  justification: string;
}

type ExcelCell = string | number | { f: string; t?: 'n' | 's'; z?: string };

interface ResolvedResource {
  key: string;
  group: AhspComponentGroup;
  code: string;
  name: string;
  unit: string;
  unitPrice: number;
  sniSpec: string;
  note: string;
}

interface ResolvedAnalysisComp {
  resKey: string;
  group: AhspComponentGroup;
  code: string;
  name: string;
  unit: string;
  coef: number;
  unitPrice: number;
}

interface ResolvedAnalysisBlock {
  analysisKey: string;
  code: string;
  name: string;
  unit: string;
  overheadPct: number;
  components: ResolvedAnalysisComp[];
}

/**
 * Menghitung estimasi ringkasan TKDN proyek secara live untuk ditampilkan di web UI
 * (menggunakan rumus identik dengan Sheet TKDN pada ekspor Excel).
 */
export function computeProjectTkdnSummary(params: {
  items: RabBoqLineItem[];
  region: RabRegionKey;
  cityProfile?: RabCityAhspProfile;
  coefOverrides?: Record<string, number>;
}): { totalDirectCost: number; totalKdn: number; totalKln: number; tkdnPct: number } {
  const { items, region, cityProfile, coefOverrides } = params;
  let totalDirect = 0;
  let totalKdn = 0;

  for (const line of items) {
    const hspk = HSPK_ITEMS.find((h) => h.id === line.hspkId);
    if (hspk) {
      for (const comp of hspk.components) {
        const k = `${hspk.id}:${comp.id}`;
        const coef = coefOverrides && k in coefOverrides ? coefOverrides[k] : comp.coef;
        const price = getAhspComponentPrice(comp, region, cityProfile);
        const amount = line.volumeHps * coef * price;
        const tkdn = getComponentTkdnInfo(comp.code, comp.name, comp.group, comp.sniSpec);
        totalDirect += amount;
        totalKdn += amount * tkdn.tkdnFraction;
      }
    } else {
      const amount = line.volumeHps * line.unitPriceHps;
      const tkdn = getComponentTkdnInfo(line.code, line.name, 'B_BAHAN', line.spec);
      totalDirect += amount;
      totalKdn += amount * tkdn.tkdnFraction;
    }
  }

  const totalKln = Math.max(0, totalDirect - totalKdn);
  const tkdnPct = totalDirect > 0 ? (totalKdn / totalDirect) * 100 : 0;
  return {
    totalDirectCost: Math.round(totalDirect),
    totalKdn: Math.round(totalKdn),
    totalKln: Math.round(totalKln),
    tkdnPct,
  };
}

/**
 * EKSPOR WORKBOOK EXCEL FORMAT RESMI 9 SHEET BERUMUS AKTIF:
 * 1. M      (DATA Master Proyek & Kontrak)
 * 2. V      (BACK UP PERHITUNGAN VOLUME)
 * 3. D UBA  (DAFTAR HARGA UPAH / BAHAN / ALAT — Sesuai Kota/Kabupaten)
 * 4. A      (ANALISA HARGA SATUAN PEKERJAAN — Detail Blok A/B/C/D/E/F)
 * 5. AnT    (ANALISA HARGA SATUAN PEKERJAAN TERURAI + Crosscheck 1 & 2)
 * 6. DA     (DAFTAR ANALISA HARGA SATUAN PEKERJAAN)
 * 7. R UBA  (REKAPITULASI KEBUTUHAN UPAH/BAHAN/ALAT)
 * 8. TKDN   (REKAPITULASI TINGKAT KOMPONEN DALAM NEGERI)
 * 9. RAB    (RENCANA ANGGARAN BIAYA + PPN 11% + DIBULATKAN)
 */
export async function exportOfficial9SheetRabExcel(params: {
  master: RabProjectMasterData;
  region: RabRegionKey;
  cityProfile?: RabCityAhspProfile;
  items: RabBoqLineItem[];
  coefOverrides: Record<string, number>;
}): Promise<string> {
  const XLSX = await import('xlsx');
  const { master, region, items, coefOverrides } = params;
  const city = params.cityProfile || getCityAhspById(undefined, region);
  const wb = XLSX.utils.book_new();

  // 1. Collect all unique resources (for D UBA, R UBA, TKDN) & unique analyses (for A, DA)
  const resourceMap = new Map<string, ResolvedResource>();
  const analysisMap = new Map<string, ResolvedAnalysisBlock>();

  const registerResource = (res: ResolvedResource) => {
    if (!resourceMap.has(res.key)) {
      resourceMap.set(res.key, res);
    }
  };

  for (const line of items) {
    const hspk = HSPK_ITEMS.find((h) => h.id === line.hspkId);
    const analysisKey = hspk ? hspk.id : `manual:${line.code}:${line.name}`;
    if (!analysisMap.has(analysisKey)) {
      if (hspk) {
        const comps: ResolvedAnalysisComp[] = hspk.components.map((comp) => {
          const ovKey = `${hspk.id}:${comp.id}`;
          const coef = ovKey in coefOverrides ? coefOverrides[ovKey] : comp.coef;
          const unitPrice = getAhspComponentPrice(comp, region, city);
          const resKey = `${comp.group}:${comp.code}:${comp.name.toLowerCase()}`;
          registerResource({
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
          };
        });
        analysisMap.set(analysisKey, {
          analysisKey,
          code: hspk.code,
          name: hspk.name,
          unit: hspk.unit,
          overheadPct: master.overheadPct,
          components: comps,
        });
      } else {
        // Manual item without HSPK template -> treat as single direct unit resource so all 9 sheets stay 100% balanced
        const baseNoOv =
          master.overheadPct > 0
            ? Math.round(line.unitPriceHps / (1 + master.overheadPct / 100))
            : Math.round(line.unitPriceHps);
        const resKey = `B_BAHAN:${line.code}:${line.name.toLowerCase()}`;
        registerResource({
          key: resKey,
          group: 'B_BAHAN',
          code: line.code,
          name: line.name,
          unit: line.unit,
          unitPrice: baseNoOv,
          sniSpec: line.spec || 'Spesifikasi Manual Proyek',
          note: `Item Manual · ${city.city}`,
        });
        analysisMap.set(analysisKey, {
          analysisKey,
          code: line.code,
          name: line.name,
          unit: line.unit,
          overheadPct: master.overheadPct,
          components: [
            {
              resKey,
              group: 'B_BAHAN',
              code: line.code,
              name: line.name,
              unit: line.unit,
              coef: 1,
              unitPrice: baseNoOv,
            },
          ],
        });
      }
    }
  }

  const allResources = Array.from(resourceMap.values());
  const upahResources = allResources.filter((r) => r.group === 'A_TENAGA');
  const bahanResources = allResources.filter((r) => r.group === 'B_BAHAN');
  const alatResources = allResources.filter((r) => r.group === 'C_PERALATAN');
  const analysisList = Array.from(analysisMap.values());

  // =========================================================================
  // SHEET 1: M (MASTER DATA PROYEK)
  // =========================================================================
  const mRows: ExcelCell[][] = [
    ['DATA', '', ''],
    ['NAMA PEKERJAAN', ':', master.namaPekerjaan || 'Pekerjaan Konstruksi Gedung'],
    ['TAHUN ANGGARAN', ':', master.tahunAnggaran || String(new Date().getFullYear())],
    ['KABUPATEN / KOTA', ':', master.kabupaten || city.city],
    ['PROVINSI', ':', master.provinsi || city.province],
    ['PPK', ':', master.ppk || '-'],
    ['NIP PPK', ':', master.nipPpk || '-'],
    ['PELAKSANA', ':', master.pelaksana || '-'],
    ['NO. SURAT PERJANJIAN KERJASAMA', ':', master.noSuratPerjanjian || '-'],
    ['PAKET PEKERJAAN', ':', master.paketPekerjaan || master.namaPekerjaan || '-'],
    ['TANGGAL KONTRAK', ':', master.tanggalKontrak || '-'],
    ['NO. SPK / KONTRAK', ':', master.noSpk || '-'],
    ['PENGAWAS', ':', master.pengawas || '-'],
    [],
    ['ACUAN AHSP KOTA', ':', `${city.city} (${city.ahspSource})`],
    ['INDEKS UPAH / BAHAN / ALAT', ':', `Upah ${city.wageIndex.toFixed(2)} · Bahan ${city.materialIndex.toFixed(2)} · Alat ${city.equipmentIndex.toFixed(2)} · IKK ${city.ikk.toFixed(3)}`],
    ['OVERHEAD & PROFIT (%)', ':', { f: `${(master.overheadPct / 100).toFixed(4)}`, t: 'n', z: '0.0%' }],
  ];
  const wsM = XLSX.utils.aoa_to_sheet(mRows);
  wsM['!cols'] = [{ wch: 34 }, { wch: 3 }, { wch: 52 }];
  wsM['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 2 } }];
  XLSX.utils.book_append_sheet(wb, wsM, 'M');

  // Helper to generate standard top project metadata rows (rows 5–8) linked to Sheet M
  const makeStandardHeaderRows = (title: string): ExcelCell[][] => [
    [],
    ['', '', title],
    [],
    [],
    ['NAMA PEKERJAAN', ':', { f: 'M!C2' }],
    ['LOKASI', ':', { f: 'M!C4&", "&M!C5' }],
    ['PEMILIK PROYEK', ':', { f: 'M!C6' }],
    ['TAHUN ANGGARAN', ':', { f: 'M!C3' }],
    [],
  ];

  // =========================================================================
  // SHEET 2: V (BACK UP PERHITUNGAN VOLUME)
  // =========================================================================
  const vRows: ExcelCell[][] = [
    ...makeStandardHeaderRows('BACK UP PERHITUNGAN VOLUME'),
    [
      'NO',
      'SKETSA / CATATAN',
      'URAIAN PEKERJAAN',
      'SATUAN',
      'P (m)',
      'L (m)',
      'T (m)',
      'JML / VOL',
      'FAKTOR',
      'PENGURANG',
      'RUMUS / CATATAN',
      'TOTAL VOLUME',
    ],
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 14],
  ];

  const vRowByItemId = new Map<string, number>();
  let vCurRow = 12; // 1-indexed Excel row (rows 1..11 are header)
  items.forEach((line, idx) => {
    const hasDims =
      (line.volLength ?? 0) > 0 || (line.volWidth ?? 0) > 0 || (line.volHeight ?? 0) > 0;
    const p = hasDims ? line.volLength ?? 0 : 0;
    const l = hasDims ? line.volWidth ?? 0 : 0;
    const t = hasDims ? line.volHeight ?? 0 : 0;
    const jml = hasDims ? line.volCount ?? 1 : Number(line.volumeHps.toFixed(3));
    const faktor = line.volFactor ?? 1;
    const pengurang = line.volDeduction ?? 0;
    const note =
      line.volSketchNote ||
      (hasDims ? `Dimensi ${p}×${l}${t > 0 ? `×${t}` : ''} (${jml} unit)` : 'Input volume langsung');

    const totalFormula = hasDims
      ? `MAX(0,(IF(E${vCurRow}>0,E${vCurRow},1)*IF(F${vCurRow}>0,F${vCurRow},1)*IF(G${vCurRow}>0,G${vCurRow},1)*IF(H${vCurRow}>0,H${vCurRow},1)*IF(I${vCurRow}>0,I${vCurRow},1))-J${vCurRow})`
      : `MAX(0,(H${vCurRow}*I${vCurRow})-J${vCurRow})`;

    vRows.push([
      idx + 1,
      line.volSketchNote || '-',
      line.name,
      line.unit,
      p,
      l,
      t,
      jml,
      faktor,
      pengurang,
      note,
      { f: totalFormula },
    ]);
    vRowByItemId.set(line.id, vCurRow);
    vCurRow++;
  });

  const wsV = XLSX.utils.aoa_to_sheet(vRows);
  wsV['!cols'] = [
    { wch: 5 },
    { wch: 22 },
    { wch: 44 },
    { wch: 9 },
    { wch: 9 },
    { wch: 9 },
    { wch: 9 },
    { wch: 11 },
    { wch: 9 },
    { wch: 11 },
    { wch: 26 },
    { wch: 15 },
  ];
  XLSX.utils.book_append_sheet(wb, wsV, 'V');

  // =========================================================================
  // SHEET 3: D UBA (DAFTAR HARGA UPAH / BAHAN / ALAT — PER KOTA)
  // =========================================================================
  const dubaRows: ExcelCell[][] = [
    ...makeStandardHeaderRows('DAFTAR HARGA UPAH / BAHAN / ALAT'),
    ['NO', 'URAIAN', 'SATUAN', 'HARGA SATUAN (Rp.)', 'KETERANGAN'],
    [1, 2, 3, 4, 5],
  ];

  const dubaRowByResKey = new Map<string, number>();
  let dubaCurRow = 12;

  const pushDubaGroup = (groupLetter: string, groupTitle: string, list: ResolvedResource[]) => {
    dubaRows.push([groupLetter, groupTitle, '', '', `${city.city} · ${city.ahspSource}`]);
    dubaCurRow++;
    list.forEach((res, idx) => {
      dubaRows.push([idx + 1, res.name, res.unit, Math.round(res.unitPrice), res.note]);
      dubaRowByResKey.set(res.key, dubaCurRow);
      dubaCurRow++;
    });
  };

  pushDubaGroup('A', 'UPAH TENAGA KERJA', upahResources);
  pushDubaGroup('B', 'BAHAN / MATERIAL', bahanResources);
  pushDubaGroup('C', 'PERALATAN', alatResources);

  const wsDuba = XLSX.utils.aoa_to_sheet(dubaRows);
  wsDuba['!cols'] = [{ wch: 6 }, { wch: 44 }, { wch: 10 }, { wch: 20 }, { wch: 38 }];
  XLSX.utils.book_append_sheet(wb, wsDuba, 'D UBA');

  // =========================================================================
  // SHEET 4: A (ANALISA HARGA SATUAN PEKERJAAN — BLOK PER KODE AHSP)
  // =========================================================================
  const aRows: ExcelCell[][] = [
    ...makeStandardHeaderRows('ANALISA HARGA SATUAN PEKERJAAN'),
  ];
  const aFinalRowByKey = new Map<string, number>();
  let aCurRow = 10; // next row (1-indexed)

  analysisList.forEach((block) => {
    aRows.push(['KODE', block.code, block.name, '', '', `Satuan: 1 ${block.unit}`, '']);
    aCurRow++;
    aRows.push([
      'NO',
      'URAIAN',
      'KODE',
      'SATUAN',
      'KOEFISIEN',
      'HARGA SATUAN (Rp.)',
      'JUMLAH HARGA (Rp.)',
    ]);
    aCurRow++;
    aRows.push([1, 2, 3, 4, 5, 6, 7]);
    aCurRow++;

    const writeCompSection = (
      letter: string,
      sectionTitle: string,
      totalLabel: string,
      list: ResolvedAnalysisComp[]
    ): number => {
      aRows.push([letter, sectionTitle, '', '', '', '', '']);
      aCurRow++;
      const startR = aCurRow;
      if (list.length === 0) {
        aRows.push([1, '-', '-', '-', 0, 0, 0]);
        aCurRow++;
      } else {
        list.forEach((comp, idx) => {
          const dubaR = dubaRowByResKey.get(comp.resKey) ?? 12;
          aRows.push([
            idx + 1,
            comp.name,
            comp.code,
            comp.unit,
            comp.coef,
            { f: `'D UBA'!D${dubaR}` },
            { f: `E${aCurRow}*F${aCurRow}` },
          ]);
          aCurRow++;
        });
      }
      const endR = aCurRow - 1;
      const sumR = aCurRow;
      aRows.push(['', '', '', '', totalLabel, '', { f: `SUM(G${startR}:G${endR})` }]);
      aCurRow++;
      return sumR;
    };

    const sumARow = writeCompSection(
      'A',
      'TENAGA',
      'JUMLAH HARGA TENAGA KERJA',
      block.components.filter((c) => c.group === 'A_TENAGA')
    );
    const sumBRow = writeCompSection(
      'B',
      'BAHAN',
      'JUMLAH HARGA BAHAN',
      block.components.filter((c) => c.group === 'B_BAHAN')
    );
    const sumCRow = writeCompSection(
      'C',
      'PERALATAN',
      'JUMLAH HARGA PERALATAN',
      block.components.filter((c) => c.group === 'C_PERALATAN')
    );

    const rowD = aCurRow;
    aRows.push(['D', 'JUMLAH HARGA (A+B+C)', '', '', '', '', { f: `G${sumARow}+G${sumBRow}+G${sumCRow}` }]);
    aCurRow++;

    const rowE = aCurRow;
    aRows.push([
      'E',
      `OVERHEAD & PROFIT`,
      '',
      '',
      '',
      { f: 'M!$C$17', t: 'n', z: '0.0%' },
      { f: `G${rowD}*F${rowE}`, t: 'n', z: '#,##0' },
    ]);
    aCurRow++;

    const rowF = aCurRow;
    aRows.push([
      'F',
      'JUMLAH HARGA SATUAN PEKERJAAN (D+E)',
      '',
      '',
      '',
      '',
      { f: `G${rowD}+G${rowE}`, t: 'n', z: '#,##0' },
    ]);
    aFinalRowByKey.set(block.analysisKey, rowF);
    aCurRow++;

    aRows.push([]);
    aCurRow++;
  });

  const wsA = XLSX.utils.aoa_to_sheet(aRows);
  wsA['!cols'] = [
    { wch: 7 },
    { wch: 44 },
    { wch: 12 },
    { wch: 10 },
    { wch: 14 },
    { wch: 20 },
    { wch: 22 },
  ];
  XLSX.utils.book_append_sheet(wb, wsA, 'A');

  // =========================================================================
  // SHEET 5: AnT (ANALISA HARGA SATUAN PEKERJAAN TERURAI + CROSSCHECK 1 & 2)
  // =========================================================================
  const antRows: ExcelCell[][] = [
    ...makeStandardHeaderRows('ANALISA HARGA SATUAN PEKERJAAN (TERURAI)'),
    [
      'NO',
      'URAIAN',
      'KODE',
      'SATUAN',
      'KOEF.',
      'VOLUME TOTAL',
      'HARGA SATUAN (Rp.)',
      'JUMLAH HARGA (Rp.)',
      'TOTAL HARGA (Rp.)',
      '',
      'Crosscheck 1 — Upah',
      'Crosscheck 1 — Bahan',
      'Crosscheck 1 — Alat',
      'Crosscheck 1 — Total',
      'Crosscheck 2',
    ],
    [1, 2, 3, 4, 5, 6, 7, '8=6x7', '9=Σ8', '', '', '', '', '', ''],
  ];

  let antCurRow = 12;
  const antStartRow = 12;
  const antWorkHeaderRows: number[] = [];

  items.forEach((line, idx) => {
    const hspk = HSPK_ITEMS.find((h) => h.id === line.hspkId);
    const analysisKey = hspk ? hspk.id : `manual:${line.code}:${line.name}`;
    const block = analysisMap.get(analysisKey);
    if (!block) return;

    const vRow = vRowByItemId.get(line.id) ?? 12;
    const headerRow = antCurRow;
    const firstCompRow = headerRow + 1;
    const lastCompRow = headerRow + block.components.length;

    antRows.push([
      `${idx + 1}.0`,
      line.name,
      block.code,
      line.unit,
      '',
      { f: `V!L${vRow}` },
      '',
      '',
      { f: `SUM(H${firstCompRow}:H${lastCompRow})` },
      '',
      '',
      '',
      '',
      '',
      { f: `I${headerRow}` },
    ]);
    antWorkHeaderRows.push(headerRow);
    antCurRow++;

    block.components.forEach((comp) => {
      const codeChar = comp.group === 'A_TENAGA' ? 'u' : comp.group === 'B_BAHAN' ? 'b' : 'a';
      const dubaR = dubaRowByResKey.get(comp.resKey) ?? 12;
      antRows.push([
        '',
        comp.name,
        codeChar,
        comp.unit,
        comp.coef,
        { f: `F$${headerRow}*E${antCurRow}` },
        { f: `'D UBA'!D${dubaR}` },
        { f: `F${antCurRow}*G${antCurRow}` },
        '',
        '',
        { f: `IF(C${antCurRow}="u",H${antCurRow},0)` },
        { f: `IF(C${antCurRow}="b",H${antCurRow},0)` },
        { f: `IF(C${antCurRow}="a",H${antCurRow},0)` },
        { f: `SUM(K${antCurRow}:M${antCurRow})` },
        '',
      ]);
      antCurRow++;
    });
  });

  const antLastDataRow = Math.max(antStartRow, antCurRow - 1);
  const antSumRow = antCurRow;
  antRows.push([
    '',
    '',
    '',
    '',
    '',
    '',
    'JUMLAH (Rp.)',
    { f: items.length > 0 ? `SUM(H${antStartRow}:H${antLastDataRow})` : '0', t: 'n', z: '#,##0' },
    { f: items.length > 0 ? `SUM(I${antStartRow}:I${antLastDataRow})` : '0', t: 'n', z: '#,##0' },
    'HARUS = R UBA',
    { f: items.length > 0 ? `SUM(K${antStartRow}:K${antLastDataRow})` : '0', t: 'n', z: '#,##0' },
    { f: items.length > 0 ? `SUM(L${antStartRow}:L${antLastDataRow})` : '0', t: 'n', z: '#,##0' },
    { f: items.length > 0 ? `SUM(M${antStartRow}:M${antLastDataRow})` : '0', t: 'n', z: '#,##0' },
    { f: items.length > 0 ? `SUM(N${antStartRow}:N${antLastDataRow})` : '0', t: 'n', z: '#,##0' },
    { f: items.length > 0 ? `SUM(O${antStartRow}:O${antLastDataRow})` : '0', t: 'n', z: '#,##0' },
  ]);
  antCurRow++;
  antRows.push([
    '',
    '',
    '',
    '',
    '',
    '',
    'DIBULATKAN (Rp.)',
    { f: `ROUND(H${antSumRow},-3)`, t: 'n', z: '#,##0' },
    { f: `ROUND(I${antSumRow},-3)`, t: 'n', z: '#,##0' },
    '',
    '',
    '',
    '',
    '',
    '',
  ]);

  // Populate top Crosscheck 1 & Crosscheck 2 live totals in row 11 (matching Excel template screenshot)
  if (antRows[10]) {
    antRows[10][10] = { f: `K${antSumRow}`, t: 'n', z: '#,##0' };
    antRows[10][11] = { f: `L${antSumRow}`, t: 'n', z: '#,##0' };
    antRows[10][12] = { f: `M${antSumRow}`, t: 'n', z: '#,##0' };
    antRows[10][13] = { f: `N${antSumRow}`, t: 'n', z: '#,##0' };
    antRows[10][14] = { f: `O${antSumRow}`, t: 'n', z: '#,##0' };
  }
  void antWorkHeaderRows;

  const wsAnt = XLSX.utils.aoa_to_sheet(antRows);
  wsAnt['!cols'] = [
    { wch: 7 },
    { wch: 42 },
    { wch: 11 },
    { wch: 9 },
    { wch: 10 },
    { wch: 14 },
    { wch: 18 },
    { wch: 20 },
    { wch: 20 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
    { wch: 18 },
    { wch: 18 },
  ];
  XLSX.utils.book_append_sheet(wb, wsAnt, 'AnT');

  // =========================================================================
  // SHEET 6: DA (DAFTAR ANALISA HARGA SATUAN PEKERJAAN)
  // =========================================================================
  const daRows: ExcelCell[][] = [
    ...makeStandardHeaderRows('DAFTAR ANALISA HARGA SATUAN PEKERJAAN'),
    ['NO', 'URAIAN PEKERJAAN', 'KODE', 'SATUAN', 'HARGA SATUAN (Rp.)'],
    [1, 2, 3, 4, 5],
  ];

  const daRowByAnalysisKey = new Map<string, number>();
  let daCurRow = 12;
  analysisList.forEach((block, idx) => {
    const aRow = aFinalRowByKey.get(block.analysisKey) ?? 12;
    daRows.push([idx + 1, block.name, block.code, block.unit, { f: `A!G${aRow}` }]);
    daRowByAnalysisKey.set(block.analysisKey, daCurRow);
    daCurRow++;
  });

  const wsDa = XLSX.utils.aoa_to_sheet(daRows);
  wsDa['!cols'] = [{ wch: 6 }, { wch: 48 }, { wch: 14 }, { wch: 10 }, { wch: 22 }];
  XLSX.utils.book_append_sheet(wb, wsDa, 'DA');

  // =========================================================================
  // SHEET 7: R UBA (REKAPITULASI KEBUTUHAN UPAH/BAHAN/ALAT)
  // =========================================================================
  const rubaRows: ExcelCell[][] = [
    ...makeStandardHeaderRows('REKAPITULASI KEBUTUHAN UPAH/BAHAN/ALAT'),
    ['NO', 'URAIAN', 'SATUAN', 'VOLUME TEORITIS', 'HARGA SATUAN (Rp.)', 'JUMLAH HARGA (Rp.)', 'KETERANGAN'],
    [1, 2, 3, 4, 5, 6, 7],
  ];

  const rubaRowByResKey = new Map<string, number>();
  let rubaCurRow = 12;
  const rubaStartRow = 12;

  const pushRubaGroup = (letter: string, title: string, codeChar: 'u' | 'b' | 'a', list: ResolvedResource[]) => {
    rubaRows.push([letter, title, '', '', '', '', '']);
    rubaCurRow++;
    list.forEach((res, idx) => {
      const dubaR = dubaRowByResKey.get(res.key) ?? 12;
      rubaRows.push([
        idx + 1,
        res.name,
        res.unit,
        {
          f:
            items.length > 0
              ? `SUMIFS(AnT!$F$${antStartRow}:$F$${antLastDataRow},AnT!$B$${antStartRow}:$B$${antLastDataRow},B${rubaCurRow},AnT!$C$${antStartRow}:$C$${antLastDataRow},"${codeChar}")`
              : '0',
          t: 'n',
          z: '#,##0.000',
        },
        { f: `'D UBA'!D${dubaR}`, t: 'n', z: '#,##0' },
        { f: `D${rubaCurRow}*E${rubaCurRow}`, t: 'n', z: '#,##0' },
        res.note,
      ]);
      rubaRowByResKey.set(res.key, rubaCurRow);
      rubaCurRow++;
    });
  };

  pushRubaGroup('A', 'UPAH', 'u', upahResources);
  pushRubaGroup('B', 'BAHAN', 'b', bahanResources);
  pushRubaGroup('C', 'ALAT', 'a', alatResources);

  const rubaLastDataRow = Math.max(rubaStartRow, rubaCurRow - 1);
  const rubaSumRow = rubaCurRow;
  rubaRows.push([
    '',
    '',
    '',
    '',
    'JUMLAH (Rp.)',
    { f: `SUM(F${rubaStartRow}:F${rubaLastDataRow})` },
    'HARUS = RAB (Direct) & AnT',
  ]);
  rubaCurRow++;
  rubaRows.push([
    '',
    '',
    '',
    '',
    'DIBULATKAN (Rp.)',
    { f: `ROUND(F${rubaSumRow},-3)` },
    '',
  ]);

  const wsRuba = XLSX.utils.aoa_to_sheet(rubaRows);
  wsRuba['!cols'] = [
    { wch: 6 },
    { wch: 42 },
    { wch: 10 },
    { wch: 16 },
    { wch: 20 },
    { wch: 22 },
    { wch: 30 },
  ];
  XLSX.utils.book_append_sheet(wb, wsRuba, 'R UBA');

  // =========================================================================
  // SHEET 8: TKDN (REKAPITULASI TINGKAT KOMPONEN DALAM NEGERI)
  // =========================================================================
  const tkdnRows: ExcelCell[][] = [
    ...makeStandardHeaderRows('REKAPITULASI TINGKAT KOMPONEN DALAM NEGERI (TKDN)'),
    [
      'NO',
      'URAIAN',
      'SPESIFIKASI (Merk/Tipe/Jenis)',
      'SERTIFIKAT TKDN',
      'NILAI TKDN',
      'SATUAN',
      'VOLUME TEORITIS',
      'JUMLAH HARGA (Rp.)',
      'KOMPONEN DALAM NEGERI (KDN)',
      'KOMPONEN LUAR NEGERI (KLN)',
    ],
    [1, 2, 3, 4, 5, 6, 7, 9, 10, 11],
  ];

  let tkdnCurRow = 12;
  const tkdnStartRow = 12;

  const pushTkdnGroup = (letter: string, title: string, list: ResolvedResource[]) => {
    tkdnRows.push([letter, title, '', '', '', '', '', '', '', '']);
    tkdnCurRow++;
    list.forEach((res, idx) => {
      const rubaR = rubaRowByResKey.get(res.key) ?? 12;
      const meta = getComponentTkdnInfo(res.code, res.name, res.group, res.sniSpec);
      tkdnRows.push([
        idx + 1,
        res.name,
        meta.spec,
        meta.certificate,
        meta.tkdnFraction,
        res.unit,
        { f: `'R UBA'!D${rubaR}` },
        { f: `'R UBA'!F${rubaR}` },
        { f: `H${tkdnCurRow}*E${tkdnCurRow}` },
        { f: `H${tkdnCurRow}-I${tkdnCurRow}` },
      ]);
      tkdnCurRow++;
    });
  };

  pushTkdnGroup('A', 'UPAH', upahResources);
  pushTkdnGroup('B', 'BAHAN', bahanResources);
  pushTkdnGroup('C', 'ALAT', alatResources);

  const tkdnLastRow = Math.max(tkdnStartRow, tkdnCurRow - 1);
  const tkdnSumRow = tkdnCurRow;
  tkdnRows.push([
    '',
    '',
    '',
    '',
    '',
    '',
    'JUMLAH (Rp.)',
    { f: `SUM(H${tkdnStartRow}:H${tkdnLastRow})` },
    { f: `SUM(I${tkdnStartRow}:I${tkdnLastRow})` },
    { f: `SUM(J${tkdnStartRow}:J${tkdnLastRow})` },
  ]);
  tkdnCurRow++;
  tkdnRows.push([
    '',
    '',
    '',
    '',
    '',
    '',
    'DIBULATKAN (Rp.)',
    { f: `ROUND(H${tkdnSumRow},-3)` },
    { f: `ROUND(I${tkdnSumRow},-3)` },
    { f: `ROUND(J${tkdnSumRow},-3)` },
  ]);
  tkdnCurRow++;
  tkdnRows.push([
    '',
    '',
    '',
    '',
    '',
    '',
    'PERSENTASE (%)',
    { f: `IF(H${tkdnSumRow}>0,(I${tkdnSumRow}+J${tkdnSumRow})/H${tkdnSumRow},0)`, t: 'n', z: '0.0%' },
    { f: `IF(H${tkdnSumRow}>0,I${tkdnSumRow}/H${tkdnSumRow},0)`, t: 'n', z: '0.0%' },
    { f: `IF(H${tkdnSumRow}>0,J${tkdnSumRow}/H${tkdnSumRow},0)`, t: 'n', z: '0.0%' },
  ]);

  const wsTkdn = XLSX.utils.aoa_to_sheet(tkdnRows);
  wsTkdn['!cols'] = [
    { wch: 6 },
    { wch: 36 },
    { wch: 30 },
    { wch: 24 },
    { wch: 12 },
    { wch: 9 },
    { wch: 15 },
    { wch: 20 },
    { wch: 24 },
    { wch: 24 },
  ];
  XLSX.utils.book_append_sheet(wb, wsTkdn, 'TKDN');

  // =========================================================================
  // SHEET 9: RAB (RENCANA ANGGARAN BIAYA — 13 DIVISI, 5 SUB-BETON & LANTAI)
  // =========================================================================
  const rabRows: ExcelCell[][] = [
    ...makeStandardHeaderRows('RENCANA ANGGARAN BIAYA (13 DIVISI & PER LANTAI)'),
    [
      'NO',
      'URAIAN PEKERJAAN',
      'LANTAI / ZONA',
      'SPESIFIKASI',
      'KODE ANALISA',
      'VOLUME',
      'SATUAN',
      'HARGA SATUAN (Rp.)',
      'JUMLAH HARGA (Rp.)',
      'BOBOT (%)',
    ],
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  ];

  let rabCurRow = 12;
  const rabFirstDataRow = 12;
  const rabItemRows: number[] = [];
  const divisionSubtotalRows = new Map<RabDivisionId, number>();

  // First pass: map items into the 13 official divisions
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

  // Reserve a placeholder for rabJumRow, fill bobot formulas once total row is known
  const itemBobotRowIndices: { rowIdx: number; excelRow: number }[] = [];
  const divSubtotalIndices: { rowIdx: number; excelRow: number }[] = [];

  for (const div of RAB_DIVISIONS) {
    const divItems = itemsByDiv.get(div.id);
    if (!divItems || divItems.length === 0) continue;

    rabRows.push([
      div.roman,
      div.label.toUpperCase(),
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
    ]);
    rabCurRow++;

    const divAmountRefs: string[] = [];

    const pushRabLine = (line: RabBoqLineItem, itemNo: number | string) => {
      const hspk = HSPK_ITEMS.find((h) => h.id === line.hspkId);
      const analysisKey = hspk ? hspk.id : `manual:${line.code}:${line.name}`;
      const vRow = vRowByItemId.get(line.id) ?? 12;
      const daRow = daRowByAnalysisKey.get(analysisKey) ?? 12;
      const specText =
        line.spec ||
        hspk?.components.find((c) => c.group === 'B_BAHAN')?.sniSpec ||
        'Sesuai SNI & RKS';

      const rowIdx = rabRows.length;
      rabRows.push([
        itemNo,
        line.name,
        line.floor || div.defaultFloor,
        specText,
        line.code,
        { f: `V!L${vRow}`, t: 'n', z: '#,##0.00' },
        line.unit,
        { f: `DA!E${daRow}`, t: 'n', z: '#,##0' },
        { f: `F${rabCurRow}*H${rabCurRow}`, t: 'n', z: '#,##0' },
        0, // populated with formula after rabJumRow is known
      ]);
      itemBobotRowIndices.push({ rowIdx, excelRow: rabCurRow });
      divAmountRefs.push(`I${rabCurRow}`);
      rabItemRows.push(rabCurRow);
      rabCurRow++;
    };

    if (div.id === 'div-4') {
      // Divisi IV: Pekerjaan Beton — pisahkan 5 sub-kelompok: Pelat/Plat, Lantai, Kolom, Balok, Tangga
      for (const sg of RAB_CONCRETE_SUBGROUPS) {
        const sgItems = divItems.filter(
          (ln) =>
            resolveConcreteSubGroup({
              concreteSubGroup: ln.concreteSubGroup,
              name: ln.name,
            }) === sg.id
        );
        if (sgItems.length === 0) continue;
        rabRows.push([sg.code, sg.label, '', '', '', '', '', '', '', '']);
        rabCurRow++;
        sgItems.forEach((line, idx) => pushRabLine(line, idx + 1));
      }
    } else {
      divItems.forEach((line, idx) => pushRabLine(line, idx + 1));
    }

    const subRowIdx = rabRows.length;
    rabRows.push([
      '',
      `SUBTOTAL ${div.label.toUpperCase()}`,
      '',
      '',
      '',
      '',
      '',
      '',
      {
        f: divAmountRefs.length > 0 ? `SUM(${divAmountRefs.join(',')})` : '0',
        t: 'n',
        z: '#,##0',
      },
      0, // populated below
    ]);
    divisionSubtotalRows.set(div.id, rabCurRow);
    divSubtotalIndices.push({ rowIdx: subRowIdx, excelRow: rabCurRow });
    rabCurRow++;
  }

  const rabLastDataRow = Math.max(rabFirstDataRow, rabCurRow - 1);
  const rabSumFormula =
    rabItemRows.length > 0 ? `SUM(${rabItemRows.map((r) => `I${r}`).join(',')})` : '0';
  const rabJumRow = rabCurRow;
  rabRows.push([
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    'JUMLAH (Rp.)',
    { f: rabSumFormula, t: 'n', z: '#,##0' },
    { f: `IF(I${rabJumRow}>0,1,0)`, t: 'n', z: '0.00%' },
  ]);
  rabCurRow++;
  const rabPpnRow = rabCurRow;
  rabRows.push([
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    'PPN 11%',
    { f: `I${rabJumRow}*0.11`, t: 'n', z: '#,##0' },
    '',
  ]);
  rabCurRow++;
  const rabTotRow = rabCurRow;
  rabRows.push([
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    'TOTAL (Rp.)',
    { f: `I${rabJumRow}+I${rabPpnRow}`, t: 'n', z: '#,##0' },
    '',
  ]);
  rabCurRow++;
  rabRows.push([
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    'DIBULATKAN (Rp.)',
    { f: `ROUND(I${rabTotRow},-3)`, t: 'n', z: '#,##0' },
    '',
  ]);

  // Patch live Bobot (%) formulas referencing rabJumRow
  for (const { rowIdx, excelRow } of itemBobotRowIndices) {
    rabRows[rowIdx][9] = {
      f: `IF(I$${rabJumRow}>0,I${excelRow}/I$${rabJumRow},0)`,
      t: 'n',
      z: '0.00%',
    };
  }
  for (const { rowIdx, excelRow } of divSubtotalIndices) {
    rabRows[rowIdx][9] = {
      f: `IF(I$${rabJumRow}>0,I${excelRow}/I$${rabJumRow},0)`,
      t: 'n',
      z: '0.00%',
    };
  }

  const wsRab = XLSX.utils.aoa_to_sheet(rabRows);
  wsRab['!cols'] = [
    { wch: 7 },
    { wch: 44 },
    { wch: 16 },
    { wch: 28 },
    { wch: 14 },
    { wch: 12 },
    { wch: 10 },
    { wch: 20 },
    { wch: 22 },
    { wch: 12 },
  ];
  XLSX.utils.book_append_sheet(wb, wsRab, 'RAB');

  // =========================================================================
  // SHEET 10: REKAP LANTAI & 13 DIVISI (TERHUBUNG SUMIFS KE SHEET RAB)
  // =========================================================================
  const uniqueFloors = Array.from(
    new Set(
      items.map((it) => {
        const div = resolveDivisionForItem({
          division: it.division,
          category: it.category,
          name: it.name,
        });
        return it.floor || div.defaultFloor;
      })
    )
  );
  if (uniqueFloors.length === 0) {
    uniqueFloors.push('Pondasi', 'Lantai 1', 'Lantai 2', 'Lantai Atap', 'Halaman');
  }

  const rekapRows: ExcelCell[][] = [
    ...makeStandardHeaderRows('REKAPITULASI BIAYA PER LANTAI & 13 DIVISI PEKERJAAN'),
    ['A. REKAPITULASI BIAYA PER LANTAI / ZONA (TERHUBUNG RUMUS SUMIFS KE SHEET RAB)', '', '', '', ''],
    ['NO', 'LANTAI / ZONA', 'JUMLAH ITEM', 'TOTAL BIAYA NETTO (Rp.)', 'PORSI BIAYA (%)'],
  ];

  let rekapCurRow = 13;
  const floorStartRow = rekapCurRow;
  uniqueFloors.forEach((fl, idx) => {
    rekapRows.push([
      idx + 1,
      fl,
      {
        f:
          items.length > 0
            ? `COUNTIF(RAB!$C$${rabFirstDataRow}:$C$${rabLastDataRow},B${rekapCurRow})`
            : '0',
        t: 'n',
        z: '#,##0',
      },
      {
        f:
          items.length > 0
            ? `SUMIFS(RAB!$I$${rabFirstDataRow}:$I$${rabLastDataRow},RAB!$C$${rabFirstDataRow}:$C$${rabLastDataRow},B${rekapCurRow})`
            : '0',
        t: 'n',
        z: '#,##0',
      },
      {
        f: `IF(RAB!$I$${rabJumRow}>0,D${rekapCurRow}/RAB!$I$${rabJumRow},0)`,
        t: 'n',
        z: '0.00%',
      },
    ]);
    rekapCurRow++;
  });
  const floorEndRow = Math.max(floorStartRow, rekapCurRow - 1);
  rekapRows.push([
    '',
    'TOTAL PER LANTAI (HARUS = JUMLAH RAB)',
    { f: `SUM(C${floorStartRow}:C${floorEndRow})`, t: 'n', z: '#,##0' },
    { f: `SUM(D${floorStartRow}:D${floorEndRow})`, t: 'n', z: '#,##0' },
    { f: `SUM(E${floorStartRow}:E${floorEndRow})`, t: 'n', z: '0.00%' },
  ]);
  rekapCurRow += 2;
  rekapRows.push(['', '', '', '', '']);
  rekapRows.push(['B. REKAPITULASI 13 DIVISI PEKERJAAN (WBS)', '', '', '', '']);
  rekapCurRow++;
  rekapRows.push(['DIVISI', 'URAIAN DIVISI PEKERJAAN', 'STATUS', 'SUBTOTAL DIVISI (Rp.)', 'BOBOT (%)']);
  rekapCurRow++;
  const divStartRow = rekapCurRow;
  RAB_DIVISIONS.forEach((div) => {
    const subExcelRow = divisionSubtotalRows.get(div.id);
    rekapRows.push([
      div.roman,
      div.label,
      subExcelRow ? 'Aktif di RAB' : 'Belum ada item',
      subExcelRow ? { f: `RAB!I${subExcelRow}`, t: 'n', z: '#,##0' } : 0,
      subExcelRow ? { f: `RAB!J${subExcelRow}`, t: 'n', z: '0.00%' } : 0,
    ]);
    rekapCurRow++;
  });
  const divEndRow = rekapCurRow - 1;
  rekapRows.push([
    '',
    'TOTAL 13 DIVISI (NETTO)',
    '',
    { f: `SUM(D${divStartRow}:D${divEndRow})`, t: 'n', z: '#,##0' },
    { f: `SUM(E${divStartRow}:E${divEndRow})`, t: 'n', z: '0.00%' },
  ]);

  const wsRekap = XLSX.utils.aoa_to_sheet(rekapRows);
  wsRekap['!cols'] = [
    { wch: 10 },
    { wch: 42 },
    { wch: 18 },
    { wch: 24 },
    { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(wb, wsRekap, 'REKAP LANTAI');

  const safeSlug = (master.namaPekerjaan || 'estimasi_biaya')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 28);
  const safeCity = city.city
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 18);
  const fileName = `RAB_10Sheet_${safeSlug || 'gedung'}_${safeCity}_${master.tahunAnggaran || '2026'}.xlsx`;
  XLSX.writeFile(wb, fileName);
  return fileName;
}

/* ============================================================================
   EKSPOR EXCEL JADWAL & KURVA S + LAPORAN HARIAN LAPANGAN
   ============================================================================ */
export interface KurvaSWeekExportRow {
  week: number;
  planWeeklyPct: number;
  planCumPct: number;
  actualWeeklyPct: number;
  actualCumPct: number;
  deviationPct: number;
}

export interface KurvaSDivisionExportRow {
  roman: string;
  label: string;
  subtotal: number;
  weightPct: number;
  startWeek: number;
  endWeek: number;
  actualProgressPct: number;
}

export async function exportKurvaSExcel(params: {
  projectName: string;
  cityLabel: string;
  totalWeeks: number;
  totalRabNetto: number;
  divisions: KurvaSDivisionExportRow[];
  weeks: KurvaSWeekExportRow[];
}): Promise<string> {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  const wsCurve = XLSX.utils.aoa_to_sheet([
    ['JADWAL PELAKSANAAN & KURVA S (RENCANA VS REALISASI)'],
    ['Proyek', params.projectName, 'Lokasi', params.cityLabel],
    ['Durasi', `${params.totalWeeks} Minggu`, 'Total RAB Netto', params.totalRabNetto],
    [],
    [
      'MINGGU KE',
      'RENCANA MINGGUAN (%)',
      'RENCANA KUMULATIF (%)',
      'REALISASI MINGGUAN (%)',
      'REALISASI KUMULATIF (%)',
      'DEVIASI (+/- %)',
    ],
    ...params.weeks.map((w) => [
      `Minggu ${w.week}`,
      Number(w.planWeeklyPct.toFixed(2)),
      Number(w.planCumPct.toFixed(2)),
      Number(w.actualWeeklyPct.toFixed(2)),
      Number(w.actualCumPct.toFixed(2)),
      Number(w.deviationPct.toFixed(2)),
    ]),
  ]);
  wsCurve['!cols'] = [
    { wch: 14 },
    { wch: 22 },
    { wch: 22 },
    { wch: 22 },
    { wch: 24 },
    { wch: 18 },
  ];
  XLSX.utils.book_append_sheet(wb, wsCurve, 'KURVA S');

  const wsDiv = XLSX.utils.aoa_to_sheet([
    ['BOBOT & JADWAL 13 DIVISI PEKERJAAN'],
    ['DIVISI', 'URAIAN DIVISI', 'SUBTOTAL (Rp.)', 'BOBOT (%)', 'MINGGU MULAI', 'MINGGU SELESAI', 'REALISASI FISIK (%)'],
    ...params.divisions.map((d) => [
      d.roman,
      d.label,
      Math.round(d.subtotal),
      Number(d.weightPct.toFixed(2)),
      d.startWeek,
      d.endWeek,
      Number(d.actualProgressPct.toFixed(2)),
    ]),
  ]);
  wsDiv['!cols'] = [
    { wch: 10 },
    { wch: 36 },
    { wch: 22 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 20 },
  ];
  XLSX.utils.book_append_sheet(wb, wsDiv, 'BOBOT DIVISI');

  const safeSlug = (params.projectName || 'proyek')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .slice(0, 24);
  const fileName = `KurvaS_${safeSlug}_${params.totalWeeks}Mgg.xlsx`;
  XLSX.writeFile(wb, fileName);
  return fileName;
}

export interface DailyReportExportPayload {
  projectName: string;
  cityLabel: string;
  reportDate: string;
  dayNumber: number;
  weekNumber: number;
  effectiveHours: number;
  weatherMorning: string;
  weatherNoon: string;
  weatherAfternoon: string;
  k3Notes: string;
  fieldIssues: string;
  supervisorNote: string;
  k3Checklist: { label: string; checked: boolean }[];
  progressEntries: {
    floor: string;
    code: string;
    name: string;
    unit: string;
    rabVolume: number;
    prevVolume: number;
    todayVolume: number;
    cumVolume: number;
    remainingVolume: number;
    weightContributionPct: number;
  }[];
  workforce: { role: string; count: number; note: string }[];
  equipment: { name: string; qty: number; unit: string; status: string }[];
  materials: { name: string; volume: number; unit: string; supplier: string; qcStatus: string }[];
}

export async function exportDailyFieldReportExcel(payload: DailyReportExportPayload): Promise<string> {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();

  const wsSummary = XLSX.utils.aoa_to_sheet([
    ['LAPORAN HARIAN LAPANGAN PROYEK KONSTRUKSI'],
    ['Nama Proyek', payload.projectName, 'Lokasi', payload.cityLabel],
    ['Tanggal Laporan', payload.reportDate, 'Hari / Minggu Ke', `Hari ke-${payload.dayNumber} · Minggu ke-${payload.weekNumber}`],
    ['Jam Kerja Efektif', `${payload.effectiveHours} Jam`, 'Cuaca (Pagi / Siang / Sore)', `${payload.weatherMorning} / ${payload.weatherNoon} / ${payload.weatherAfternoon}`],
    [],
    ['INSPEKSI K3 KONSTRUKSI HARIAN', 'STATUS'],
    ...payload.k3Checklist.map((c) => [c.label, c.checked ? 'TERPENUHI (OK)' : 'PERLU TINDAK LANJUT']),
    [],
    ['Catatan K3', payload.k3Notes || '-'],
    ['Kendala / Hambatan Lapangan', payload.fieldIssues || '-'],
    ['Instruksi Direksi / Pengawas', payload.supervisorNote || '-'],
  ]);
  wsSummary['!cols'] = [{ wch: 36 }, { wch: 38 }, { wch: 24 }, { wch: 32 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'LAPORAN HARIAN');

  const wsProg = XLSX.utils.aoa_to_sheet([
    ['PROGRES VOLUME PEKERJAAN HARIAN PER LANTAI (TERHUBUNG KE KURVA S)'],
    [
      'NO',
      'LANTAI / ZONA',
      'KODE AHSP',
      'URAIAN PEKERJAAN',
      'SAT',
      'VOL RAB',
      'VOL SEBELUMNYA',
      'VOL HARI INI',
      'VOL KUMULATIF',
      'SISA VOL',
      'BOBOT KUMULATIF (%)',
    ],
    ...payload.progressEntries.map((p, idx) => [
      idx + 1,
      p.floor,
      p.code,
      p.name,
      p.unit,
      p.rabVolume,
      p.prevVolume,
      p.todayVolume,
      p.cumVolume,
      p.remainingVolume,
      Number(p.weightContributionPct.toFixed(3)),
    ]),
  ]);
  wsProg['!cols'] = [
    { wch: 6 },
    { wch: 15 },
    { wch: 13 },
    { wch: 42 },
    { wch: 8 },
    { wch: 12 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 12 },
    { wch: 18 },
  ];
  XLSX.utils.book_append_sheet(wb, wsProg, 'PROGRES VOLUME');

  const wsCrew = XLSX.utils.aoa_to_sheet([
    ['REKAP TENAGA KERJA LAPANGAN'],
    ['JABATAN / KEAHLIAN', 'JUMLAH PERSONIL', 'KETERANGAN'],
    ...payload.workforce.map((w) => [w.role, w.count, w.note]),
    [],
    ['REKAP PERALATAN BEROPERASI'],
    ['NAMA ALAT', 'JUMLAH', 'SATUAN', 'KONDISI / STATUS'],
    ...payload.equipment.map((e) => [e.name, e.qty, e.unit, e.status]),
  ]);
  wsCrew['!cols'] = [{ wch: 32 }, { wch: 16 }, { wch: 16 }, { wch: 24 }];
  XLSX.utils.book_append_sheet(wb, wsCrew, 'TENAGA & ALAT');

  const wsMat = XLSX.utils.aoa_to_sheet([
    ['LOG MATERIAL MASUK & KONTROL MUTU (QC)'],
    ['NO', 'NAMA MATERIAL', 'VOLUME', 'SATUAN', 'PEMASOK / VENDOR', 'STATUS QC'],
    ...payload.materials.map((m, idx) => [idx + 1, m.name, m.volume, m.unit, m.supplier, m.qcStatus]),
  ]);
  wsMat['!cols'] = [{ wch: 6 }, { wch: 34 }, { wch: 12 }, { wch: 10 }, { wch: 24 }, { wch: 16 }];
  XLSX.utils.book_append_sheet(wb, wsMat, 'MATERIAL MASUK');

  const safeDate = (payload.reportDate || '2026-01-01').replace(/[^0-9-]/g, '');
  const fileName = `Laporan_Harian_Mgg${payload.weekNumber}_${safeDate}.xlsx`;
  XLSX.writeFile(wb, fileName);
  return fileName;
}

/**
 * Legacy / Audit 3-Stage comparison Excel export (retained for Audit Mode)
 */
export async function exportRabAuditExcelXlsx(params: {
  projectName: string;
  region: RabRegionKey;
  cityProfile?: RabCityAhspProfile;
  prototype: HsbPrototypeItem;
  buildingAreaM2: number;
  items: RabBoqLineItem[];
  coefOverrides: Record<string, number>;
  overrideLogs: AhspOverrideAuditEntry[];
  auditorName: string;
}): Promise<string> {
  const XLSX = await import('xlsx');
  const {
    projectName,
    region,
    cityProfile,
    prototype,
    buildingAreaM2,
    items,
    coefOverrides,
    overrideLogs,
    auditorName,
  } = params;
  const regionMeta = RAB_REGIONS[region];
  const city = cityProfile || getCityAhspById(undefined, region);
  const hsbCeiling = getHsbPerM2(prototype, region);
  const wb = XLSX.utils.book_new();

  const boqRows: (string | number | { f: string })[][] = [
    ['SIM-AHSP & AUDIT GEDUNG — REKAPITULASI BOQ & KOMPARASI 3 TAHAP'],
    [
      'Proyek:',
      projectName,
      'Kota / Provinsi:',
      `${city.city}, ${regionMeta.province}`,
      'Auditor/QS:',
      auditorName,
    ],
    [
      'Acuan HSBGN:',
      prototype.name,
      'Luas Bangunan (m²):',
      buildingAreaM2,
      'Plafon HSBGN (Rp/m²):',
      hsbCeiling,
    ],
    [
      'Dasar Regulasi:',
      `Permen PUPR No. 8 Tahun 2023 Lampiran B · ${city.ahspSource}`,
    ],
    [],
    [
      'No',
      'Kode AHSP',
      'Uraian Pekerjaan',
      'Sat',
      'Vol HPS',
      'Harga Satuan HPS (Rp)',
      'Jumlah HPS (Rp)',
      'Harga Satuan Kontrak (Rp)',
      'Jumlah Kontrak (Rp)',
      'Deviasi Harga (%)',
      'Flag Mark-Up >10%',
      'Vol Audit Fisik',
      'Nilai Audit Fisik (Rp)',
      'Selisih Kontrak vs Audit (Rp)',
    ],
  ];

  const startRow = 7;
  items.forEach((line, idx) => {
    const r = startRow + idx;
    boqRows.push([
      idx + 1,
      line.code,
      line.name,
      line.unit,
      Number(line.volumeHps.toFixed(2)),
      Math.round(line.unitPriceHps),
      { f: `E${r}*F${r}` },
      Math.round(line.contractUnitPrice),
      { f: `E${r}*H${r}` },
      { f: `IF(F${r}>0,(H${r}-F${r})/F${r},0)` },
      { f: `IF(J${r}>0.1,"RED FLAG (>10%)","WAJAR")` },
      Number(line.auditPhysicalVolume.toFixed(2)),
      { f: `L${r}*H${r}` },
      { f: `I${r}-M${r}` },
    ]);
  });

  const endRow = startRow + Math.max(0, items.length - 1);
  const subRow = endRow + 1;
  const ppnRow = endRow + 2;
  const grandRow = endRow + 3;
  const m2Row = endRow + 4;

  boqRows.push([
    '',
    '',
    'SUBTOTAL PEKERJAAN FISIK',
    '',
    '',
    '',
    { f: `SUM(G${startRow}:G${endRow})` },
    '',
    { f: `SUM(I${startRow}:I${endRow})` },
    '',
    '',
    '',
    { f: `SUM(M${startRow}:M${endRow})` },
    { f: `SUM(N${startRow}:N${endRow})` },
  ]);
  boqRows.push([
    '',
    '',
    'PPN 11%',
    '',
    '',
    '',
    { f: `G${subRow}*0.11` },
    '',
    { f: `I${subRow}*0.11` },
    '',
    '',
    '',
    { f: `M${subRow}*0.11` },
    { f: `N${subRow}*0.11` },
  ]);
  boqRows.push([
    '',
    '',
    'TOTAL NILAI PROYEK (TERMASUK PPN 11%)',
    '',
    '',
    '',
    { f: `G${subRow}+G${ppnRow}` },
    '',
    { f: `I${subRow}+I${ppnRow}` },
    '',
    '',
    '',
    { f: `M${subRow}+M${ppnRow}` },
    { f: `N${subRow}+N${ppnRow}` },
  ]);
  boqRows.push([
    '',
    '',
    'BIAYA PER M² BANGUNAN (Rp/m²)',
    '',
    '',
    '',
    { f: `IF(D3>0,G${grandRow}/D3,0)` },
    '',
    { f: `IF(D3>0,I${grandRow}/D3,0)` },
    '',
    '',
    '',
    { f: `IF(D3>0,M${grandRow}/D3,0)` },
    '',
  ]);
  boqRows.push([
    '',
    '',
    'STATUS KEWAJARAN TERHADAP PLAFON HSBGN',
    '',
    '',
    '',
    { f: `IF(G${m2Row}>F3,"RED FLAG: MELEBIHI PLAFON HSBGN","WAJAR (SESUAI PLAFON)")` },
    '',
    { f: `IF(I${m2Row}>F3,"RED FLAG: MELEBIHI PLAFON HSBGN","WAJAR (SESUAI PLAFON)")` },
    '',
    '',
    '',
    { f: `IF(M${m2Row}>F3,"RED FLAG: MELEBIHI PLAFON HSBGN","WAJAR (SESUAI PLAFON)")` },
    '',
  ]);

  const wsBoq = XLSX.utils.aoa_to_sheet(boqRows);
  wsBoq['!cols'] = [
    { wch: 5 },
    { wch: 13 },
    { wch: 44 },
    { wch: 8 },
    { wch: 10 },
    { wch: 18 },
    { wch: 20 },
    { wch: 18 },
    { wch: 20 },
    { wch: 14 },
    { wch: 18 },
    { wch: 12 },
    { wch: 20 },
    { wch: 22 },
  ];
  XLSX.utils.book_append_sheet(wb, wsBoq, 'BoQ_Audit_3_Tahap');

  const logRows: (string | number)[][] = [
    ['JEJAK AUDIT OVERRIDE KOEFISIEN AHSP (SE DJBK NO. 47/SE/DK/2026)'],
    [],
    ['Waktu ISO', 'User / Auditor', 'Kode HSPK', 'Pekerjaan', 'Komponen', 'Koef Standar', 'Koef Baru', 'Justifikasi Teknis'],
    ...overrideLogs.map((l) => [
      l.timestampIso,
      l.userEmail,
      l.hspkCode,
      l.hspkName,
      `${l.componentCode} ${l.componentName}`,
      l.oldCoef,
      l.newCoef,
      l.justification,
    ]),
  ];
  const wsLog = XLSX.utils.aoa_to_sheet(logRows);
  wsLog['!cols'] = [{ wch: 22 }, { wch: 26 }, { wch: 12 }, { wch: 34 }, { wch: 24 }, { wch: 13 }, { wch: 13 }, { wch: 44 }];
  XLSX.utils.book_append_sheet(wb, wsLog, 'Log_Override');

  void computeAhspBreakdown;
  const safeSlug = projectName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 32);
  const fileName = `SIM_AHSP_Audit_${safeSlug || 'gedung'}_${region}_${new Date()
    .toISOString()
    .slice(0, 10)}.xlsx`;
  XLSX.writeFile(wb, fileName);
  return fileName;
}

/**
 * EKSPOR PROYEK DETAIL 13 DIVISI PER LANTAI (.xlsx)
 * - Sheet 1: RINGKASAN PROYEK (Identitas + Rekap per Lantai + Rekap 13 Divisi + PPN 11%)
 * - Sheet 2: MATRIKS 13 DIV x LANTAI (Matriks biaya 13 Divisi × Seluruh Lantai dengan SUMIFS)
 * - Sheet 3: DETAIL 13 DIVISI (Rincian BoQ lengkap Divisi I – XIII dengan bobot %)
 * - Sheet 4..N: Lembar terpisah untuk setiap lantai aktif (LT_Pondasi, LT_Lantai_1, dst.)
 */
export async function exportProject13DivisionsExcel(params: {
  master: RabProjectMasterData;
  region: RabRegionKey;
  cityProfile?: RabCityAhspProfile;
  floors: string[];
  items: RabBoqLineItem[];
}): Promise<string> {
  const XLSX = await import('xlsx');
  const { master, region, items } = params;
  const city = params.cityProfile || getCityAhspById(undefined, region);
  const wb = XLSX.utils.book_new();

  const normalized = items.map((it) => {
    const div = resolveDivisionForItem({
      division: it.division,
      category: it.category,
      name: it.name,
    });
    const floor = it.floor?.trim() || div.defaultFloor || 'Lantai 1';
    const concreteSub =
      div.id === 'div-4'
        ? resolveConcreteSubGroup({ concreteSubGroup: it.concreteSubGroup, name: it.name })
        : undefined;
    const concreteLabel = concreteSub
      ? RAB_CONCRETE_SUBGROUPS.find((g) => g.id === concreteSub)?.label || ''
      : '';
    return {
      ...it,
      division: div.id,
      divRoman: div.roman,
      divLabel: div.label,
      divShort: div.shortName,
      floor,
      concreteLabel,
      subtotal: it.volumeHps * it.unitPriceHps,
    };
  });

  const floorOrder = Array.from(
    new Set([
      ...(params.floors.length > 0
        ? params.floors
        : ['Pondasi', 'Lantai 1', 'Lantai 2', 'Lantai Atap', 'Halaman']),
      ...normalized.map((it) => it.floor),
    ])
  );

  // =========================================================================
  // SHEET 3 FIRST (DATA SOURCE FOR FORMULAS): DETAIL 13 DIVISI
  // =========================================================================
  const detailRows: ExcelCell[][] = [
    ['LAPORAN DETAIL PEKERJAAN RAB — 13 DIVISI PER LANTAI'],
    ['Proyek', master.namaPekerjaan || 'Proyek Konstruksi Gedung', '', 'Kota AHSP', `${city.city}, ${city.province}`],
    ['Tahun Anggaran', master.tahunAnggaran || '2026', '', 'Overhead & Profit', `${master.overheadPct}%`],
    ['PPK / Pemilik', master.ppk || '-', '', 'Pelaksana', master.pelaksana || '-'],
    [],
    [
      'NO',
      'DIVISI',
      'LANTAI / ZONA',
      'SUB-KELOMPOK',
      'KODE AHSP',
      'URAIAN PEKERJAAN',
      'VOLUME',
      'SAT',
      'HARGA SATUAN (Rp)',
      'JUMLAH HARGA (Rp)',
      'BOBOT (%)',
    ],
  ];

  let curRow = 7; // 1-indexed Excel row
  const firstDataRow = curRow;
  const itemRowRefs: { rowIdx: number; excelRow: number }[] = [];
  const divSubtotalRefs: { divId: RabDivisionId; rowIdx: number; excelRow: number }[] = [];
  let seqNo = 1;

  for (const divMeta of RAB_DIVISIONS) {
    const divItems = normalized.filter((it) => it.division === divMeta.id);
    detailRows.push([
      divMeta.roman,
      divMeta.label.toUpperCase(),
      '',
      '',
      '',
      `${divItems.length} item pekerjaan`,
      '',
      '',
      '',
      '',
      '',
    ]);
    curRow++;

    const divStart = curRow;
    for (const item of divItems) {
      const rowIdx = detailRows.length;
      detailRows.push([
        seqNo++,
        divMeta.roman,
        item.floor,
        item.concreteLabel || '-',
        item.code,
        item.name,
        Number(item.volumeHps.toFixed(3)),
        item.unit,
        Math.round(item.unitPriceHps),
        { f: `G${curRow}*I${curRow}`, t: 'n', z: '#,##0' },
        '', // patched after totalRow known
      ]);
      itemRowRefs.push({ rowIdx, excelRow: curRow });
      curRow++;
    }
    const divEnd = curRow - 1;
    const subIdx = detailRows.length;
    detailRows.push([
      '',
      divMeta.roman,
      '',
      '',
      '',
      `SUBTOTAL ${divMeta.label.toUpperCase()}`,
      '',
      '',
      '',
      divItems.length > 0
        ? { f: `SUM(J${divStart}:J${divEnd})`, t: 'n', z: '#,##0' }
        : 0,
      '', // patched
    ]);
    divSubtotalRefs.push({ divId: divMeta.id, rowIdx: subIdx, excelRow: curRow });
    curRow++;
  }

  const lastDataRow = Math.max(firstDataRow, curRow - 1);
  detailRows.push([]);
  curRow++;

  const totalNettoRow = curRow;
  const subtotalExpr = divSubtotalRefs.map((d) => `J${d.excelRow}`).join('+');
  detailRows.push([
    '',
    '',
    '',
    '',
    '',
    'TOTAL RAB NETTO (13 DIVISI)',
    '',
    '',
    '',
    { f: subtotalExpr || '0', t: 'n', z: '#,##0' },
    { f: `IF(J${totalNettoRow}>0,1,0)`, t: 'n', z: '0.00%' },
  ]);
  curRow++;

  const ppnRow = curRow;
  detailRows.push([
    '',
    '',
    '',
    '',
    '',
    'PPN 11%',
    '',
    '',
    '',
    { f: `J${totalNettoRow}*0.11`, t: 'n', z: '#,##0' },
    '',
  ]);
  curRow++;

  const brutoRow = curRow;
  detailRows.push([
    '',
    '',
    '',
    '',
    '',
    'TOTAL RAB BRUTO (TERMASUK PPN 11%)',
    '',
    '',
    '',
    { f: `J${totalNettoRow}+J${ppnRow}`, t: 'n', z: '#,##0' },
    '',
  ]);
  curRow++;

  detailRows.push([
    '',
    '',
    '',
    '',
    '',
    'TOTAL DIBULATKAN',
    '',
    '',
    '',
    { f: `ROUND(J${brutoRow},-3)`, t: 'n', z: '#,##0' },
    '',
  ]);

  // Patch live % weight formulas on Detail sheet
  for (const r of itemRowRefs) {
    detailRows[r.rowIdx][10] = {
      f: `IF(J$${totalNettoRow}>0,J${r.excelRow}/J$${totalNettoRow},0)`,
      t: 'n',
      z: '0.00%',
    };
  }
  for (const d of divSubtotalRefs) {
    detailRows[d.rowIdx][10] = {
      f: `IF(J$${totalNettoRow}>0,J${d.excelRow}/J$${totalNettoRow},0)`,
      t: 'n',
      z: '0.00%',
    };
  }

  // =========================================================================
  // SHEET 1: RINGKASAN PROYEK
  // =========================================================================
  const summaryRows: ExcelCell[][] = [
    ['RINGKASAN PROYEK — LAPORAN RAB 13 DIVISI PER LANTAI'],
    ['Nama Proyek', master.namaPekerjaan || 'Proyek Konstruksi Gedung'],
    ['Lokasi & Acuan AHSP', `${city.city}, ${city.province} (TA ${master.tahunAnggaran || '2026'})`],
    ['PPK / Pemilik', master.ppk || '-'],
    ['Pelaksana / Kontraktor', master.pelaksana || '-'],
    ['Overhead & Profit', `${master.overheadPct}%`],
    [],
    ['A. REKAPITULASI BIAYA PER LANTAI / ZONA'],
    ['NO', 'LANTAI / ZONA', 'JUMLAH ITEM', 'SUBTOTAL NETTO (Rp)', 'PORSI BIAYA (%)'],
  ];

  let sRow = 10;
  const flStart = sRow;
  floorOrder.forEach((fl, idx) => {
    summaryRows.push([
      idx + 1,
      fl,
      {
        f: `COUNTIF('DETAIL 13 DIVISI'!$C$${firstDataRow}:$C$${lastDataRow},B${sRow})`,
        t: 'n',
        z: '#,##0',
      },
      {
        f: `SUMIFS('DETAIL 13 DIVISI'!$J$${firstDataRow}:$J$${lastDataRow},'DETAIL 13 DIVISI'!$C$${firstDataRow}:$C$${lastDataRow},B${sRow})`,
        t: 'n',
        z: '#,##0',
      },
      {
        f: `IF('DETAIL 13 DIVISI'!$J$${totalNettoRow}>0,D${sRow}/'DETAIL 13 DIVISI'!$J$${totalNettoRow},0)`,
        t: 'n',
        z: '0.00%',
      },
    ]);
    sRow++;
  });
  const flEnd = Math.max(flStart, sRow - 1);
  summaryRows.push([
    '',
    'TOTAL PER LANTAI (NETTO)',
    { f: `SUM(C${flStart}:C${flEnd})`, t: 'n', z: '#,##0' },
    { f: `SUM(D${flStart}:D${flEnd})`, t: 'n', z: '#,##0' },
    { f: `SUM(E${flStart}:E${flEnd})`, t: 'n', z: '0.00%' },
  ]);
  sRow += 2;
  summaryRows.push([]);
  summaryRows.push(['B. REKAPITULASI 13 DIVISI PEKERJAAN (DIVISI I – XIII)']);
  sRow++;
  summaryRows.push(['DIVISI', 'URAIAN DIVISI PEKERJAAN', 'JUMLAH ITEM', 'SUBTOTAL NETTO (Rp)', 'BOBOT (%)']);
  sRow++;

  const divStartSummary = sRow;
  RAB_DIVISIONS.forEach((divMeta) => {
    const ref = divSubtotalRefs.find((d) => d.divId === divMeta.id);
    const count = normalized.filter((it) => it.division === divMeta.id).length;
    summaryRows.push([
      divMeta.roman,
      divMeta.label,
      count,
      ref ? { f: `'DETAIL 13 DIVISI'!J${ref.excelRow}`, t: 'n', z: '#,##0' } : 0,
      ref ? { f: `'DETAIL 13 DIVISI'!K${ref.excelRow}`, t: 'n', z: '0.00%' } : 0,
    ]);
    sRow++;
  });
  const divEndSummary = sRow - 1;
  const sumNetRow = sRow;
  summaryRows.push([
    '',
    'JUMLAH TOTAL NETTO (13 DIVISI)',
    { f: `SUM(C${divStartSummary}:C${divEndSummary})`, t: 'n', z: '#,##0' },
    { f: `SUM(D${divStartSummary}:D${divEndSummary})`, t: 'n', z: '#,##0' },
    { f: `SUM(E${divStartSummary}:E${divEndSummary})`, t: 'n', z: '0.00%' },
  ]);
  sRow++;
  summaryRows.push([
    '',
    'PPN 11%',
    '',
    { f: `D${sumNetRow}*0.11`, t: 'n', z: '#,##0' },
    '',
  ]);
  sRow++;
  summaryRows.push([
    '',
    'TOTAL BRUTO (TERMASUK PPN 11%)',
    '',
    { f: `D${sumNetRow}+D${sumNetRow + 1}`, t: 'n', z: '#,##0' },
    '',
  ]);
  sRow++;
  summaryRows.push([
    '',
    'TOTAL DIBULATKAN',
    '',
    { f: `ROUND(D${sumNetRow + 2},-3)`, t: 'n', z: '#,##0' },
    '',
  ]);

  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 10 }, { wch: 44 }, { wch: 14 }, { wch: 24 }, { wch: 16 }];
  wsSummary['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 4 } },
    { s: { r: 7, c: 0 }, e: { r: 7, c: 4 } },
  ];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'RINGKASAN PROYEK');

  // =========================================================================
  // SHEET 2: MATRIKS 13 DIVISI x LANTAI (SUMIFS)
  // =========================================================================
  const matrixHeader: ExcelCell[] = [
    'DIVISI',
    'URAIAN DIVISI',
    ...floorOrder,
    'TOTAL DIVISI (Rp)',
    'BOBOT (%)',
  ];
  const matrixRows: ExcelCell[][] = [
    ['MATRIKS BIAYA 13 DIVISI PEKERJAAN × LANTAI / ZONA'],
    ['Proyek', master.namaPekerjaan || 'Proyek Konstruksi Gedung', 'Kota AHSP', city.city],
    [],
    matrixHeader,
  ];
  const firstFlColIdx = 2; // Col C
  const lastFlColIdx = firstFlColIdx + floorOrder.length - 1;
  const totalColLetter = XLSX.utils.encode_col(lastFlColIdx + 1);
  const startMatRow = 5;
  const endMatRow = startMatRow + RAB_DIVISIONS.length - 1;
  const grandMatRow = endMatRow + 1;

  RAB_DIVISIONS.forEach((divMeta, idx) => {
    const r = startMatRow + idx;
    const row: ExcelCell[] = [divMeta.roman, divMeta.label];
    floorOrder.forEach((_fl, fIdx) => {
      const colL = XLSX.utils.encode_col(firstFlColIdx + fIdx);
      row.push({
        f: `SUMIFS('DETAIL 13 DIVISI'!$J$${firstDataRow}:$J$${lastDataRow},'DETAIL 13 DIVISI'!$B$${firstDataRow}:$B$${lastDataRow},$A${r},'DETAIL 13 DIVISI'!$C$${firstDataRow}:$C$${lastDataRow},${colL}$4)`,
        t: 'n',
        z: '#,##0',
      });
    });
    const firstColL = XLSX.utils.encode_col(firstFlColIdx);
    const lastColL = XLSX.utils.encode_col(lastFlColIdx);
    row.push({ f: `SUM(${firstColL}${r}:${lastColL}${r})`, t: 'n', z: '#,##0' });
    row.push({
      f: `IF($${totalColLetter}$${grandMatRow}>0,${totalColLetter}${r}/$${totalColLetter}$${grandMatRow},0)`,
      t: 'n',
      z: '0.00%',
    });
    matrixRows.push(row);
  });

  const totalMatRowCells: ExcelCell[] = ['', 'TOTAL PER LANTAI (NETTO)'];
  floorOrder.forEach((_fl, fIdx) => {
    const colL = XLSX.utils.encode_col(firstFlColIdx + fIdx);
    totalMatRowCells.push({
      f: `SUM(${colL}${startMatRow}:${colL}${endMatRow})`,
      t: 'n',
      z: '#,##0',
    });
  });
  totalMatRowCells.push({
    f: `SUM(${totalColLetter}${startMatRow}:${totalColLetter}${endMatRow})`,
    t: 'n',
    z: '#,##0',
  });
  const pctColLetter = XLSX.utils.encode_col(lastFlColIdx + 2);
  totalMatRowCells.push({
    f: `SUM(${pctColLetter}${startMatRow}:${pctColLetter}${endMatRow})`,
    t: 'n',
    z: '0.00%',
  });
  matrixRows.push(totalMatRowCells);

  const wsMatrix = XLSX.utils.aoa_to_sheet(matrixRows);
  wsMatrix['!cols'] = [
    { wch: 9 },
    { wch: 36 },
    ...floorOrder.map(() => ({ wch: 18 })),
    { wch: 22 },
    { wch: 13 },
  ];
  wsMatrix['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: lastFlColIdx + 2 } }];
  XLSX.utils.book_append_sheet(wb, wsMatrix, 'MATRIKS 13 DIV x LANTAI');

  // Append Sheet 3: DETAIL 13 DIVISI
  const wsDetail = XLSX.utils.aoa_to_sheet(detailRows);
  wsDetail['!cols'] = [
    { wch: 7 },
    { wch: 10 },
    { wch: 16 },
    { wch: 20 },
    { wch: 15 },
    { wch: 44 },
    { wch: 12 },
    { wch: 9 },
    { wch: 19 },
    { wch: 22 },
    { wch: 12 },
  ];
  wsDetail['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 10 } }];
  XLSX.utils.book_append_sheet(wb, wsDetail, 'DETAIL 13 DIVISI');

  // =========================================================================
  // SHEETS 4..N: PER-FLOOR DETAIL SHEETS
  // =========================================================================
  const usedSheetNames = new Set(['RINGKASAN PROYEK', 'MATRIKS 13 DIV x LANTAI', 'DETAIL 13 DIVISI']);
  floorOrder.forEach((fl) => {
    const flItems = normalized.filter((it) => it.floor === fl);
    if (flItems.length === 0) return;

    const flRows: ExcelCell[][] = [
      [`RINCIAN RAB 13 DIVISI — ${fl.toUpperCase()}`],
      ['Proyek', master.namaPekerjaan || 'Proyek Konstruksi Gedung', '', 'Kota AHSP', city.city],
      [],
      [
        'NO',
        'DIVISI',
        'KODE AHSP',
        'URAIAN PEKERJAAN',
        'VOLUME',
        'SAT',
        'HARGA SATUAN (Rp)',
        'JUMLAH HARGA (Rp)',
        'BOBOT LANTAI (%)',
        'BOBOT PROYEK (%)',
      ],
    ];
    let r = 5;
    let fSeq = 1;
    const flSubRows: number[] = [];
    const flDivSubtotalMap = new Map<RabDivisionId, number>();
    const flWeightRowRefs: { rowIdx: number; excelRow: number }[] = [];

    RAB_DIVISIONS.forEach((divMeta) => {
      const matched = flItems.filter((it) => it.division === divMeta.id);
      if (matched.length === 0) return;
      flRows.push([divMeta.roman, divMeta.label.toUpperCase(), '', '', '', '', '', '', '', '']);
      r++;
      const sStart = r;
      matched.forEach((it) => {
        const idx = flRows.length;
        flRows.push([
          fSeq++,
          divMeta.roman,
          it.code,
          it.concreteLabel ? `[${it.concreteLabel}] ${it.name}` : it.name,
          Number(it.volumeHps.toFixed(3)),
          it.unit,
          Math.round(it.unitPriceHps),
          { f: `E${r}*G${r}`, t: 'n', z: '#,##0' },
          '',
          '',
        ]);
        flWeightRowRefs.push({ rowIdx: idx, excelRow: r });
        r++;
      });
      const sEnd = r - 1;
      const subIdx = flRows.length;
      flRows.push([
        '',
        divMeta.roman,
        '',
        `SUBTOTAL ${divMeta.shortName.toUpperCase()} (${fl})`,
        '',
        '',
        '',
        { f: `SUM(H${sStart}:H${sEnd})`, t: 'n', z: '#,##0' },
        '',
        '',
      ]);
      flWeightRowRefs.push({ rowIdx: subIdx, excelRow: r });
      flDivSubtotalMap.set(divMeta.id, r);
      flSubRows.push(r);
      r++;
    });

    flRows.push([]);
    r++;
    const flNetRow = r;
    flRows.push([
      '',
      '',
      '',
      `TOTAL NETTO ${fl.toUpperCase()}`,
      '',
      '',
      '',
      { f: flSubRows.map((x) => `H${x}`).join('+') || '0', t: 'n', z: '#,##0' },
      { f: `IF(H${flNetRow}>0,1,0)`, t: 'n', z: '0.00%' },
      {
        f: `IF('DETAIL 13 DIVISI'!$J$${totalNettoRow}>0,H${flNetRow}/'DETAIL 13 DIVISI'!$J$${totalNettoRow},0)`,
        t: 'n',
        z: '0.00%',
      },
    ]);
    r++;
    flRows.push([
      '',
      '',
      '',
      'PPN 11%',
      '',
      '',
      '',
      { f: `H${flNetRow}*0.11`, t: 'n', z: '#,##0' },
      '',
      '',
    ]);
    r++;
    flRows.push([
      '',
      '',
      '',
      `TOTAL BRUTO ${fl.toUpperCase()}`,
      '',
      '',
      '',
      { f: `H${flNetRow}+H${flNetRow + 1}`, t: 'n', z: '#,##0' },
      '',
      '',
    ]);
    r++;

    for (const ref of flWeightRowRefs) {
      flRows[ref.rowIdx][8] = {
        f: `IF(H$${flNetRow}>0,H${ref.excelRow}/H$${flNetRow},0)`,
        t: 'n',
        z: '0.00%',
      };
      flRows[ref.rowIdx][9] = {
        f: `IF('DETAIL 13 DIVISI'!$J$${totalNettoRow}>0,H${ref.excelRow}/'DETAIL 13 DIVISI'!$J$${totalNettoRow},0)`,
        t: 'n',
        z: '0.00%',
      };
    }

    // Complete 13-Division Summary Block on this Floor
    flRows.push([]);
    r++;
    flRows.push([`REKAPITULASI 13 DIVISI PADA ${fl.toUpperCase()} (DIVISI I – XIII)`]);
    r++;
    flRows.push([
      'DIVISI',
      'URAIAN DIVISI PEKERJAAN',
      '',
      'STATUS',
      'ITEM',
      '',
      '',
      'SUBTOTAL LANTAI (Rp)',
      'BOBOT LANTAI (%)',
      'BOBOT PROYEK (%)',
    ]);
    r++;
    const flRecapStart = r;
    RAB_DIVISIONS.forEach((divMeta) => {
      const subRow = flDivSubtotalMap.get(divMeta.id);
      const cnt = flItems.filter((it) => it.division === divMeta.id).length;
      flRows.push([
        divMeta.roman,
        divMeta.label,
        '',
        cnt > 0 ? 'Aktif' : '-',
        cnt,
        '',
        '',
        subRow ? { f: `H${subRow}`, t: 'n', z: '#,##0' } : 0,
        subRow ? { f: `I${subRow}`, t: 'n', z: '0.00%' } : 0,
        subRow ? { f: `J${subRow}`, t: 'n', z: '0.00%' } : 0,
      ]);
      r++;
    });
    const flRecapEnd = r - 1;
    flRows.push([
      '',
      `TOTAL 13 DIVISI — ${fl.toUpperCase()}`,
      '',
      '',
      { f: `SUM(E${flRecapStart}:E${flRecapEnd})`, t: 'n', z: '#,##0' },
      '',
      '',
      { f: `SUM(H${flRecapStart}:H${flRecapEnd})`, t: 'n', z: '#,##0' },
      { f: `SUM(I${flRecapStart}:I${flRecapEnd})`, t: 'n', z: '0.00%' },
      { f: `SUM(J${flRecapStart}:J${flRecapEnd})`, t: 'n', z: '0.00%' },
    ]);

    const rawName = `LT_${fl.replace(/[\\/*?:[\]]/g, '').trim().replace(/\s+/g, '_')}`.slice(0, 28);
    let sheetName = rawName || 'LT_ZONA';
    let suffix = 2;
    while (usedSheetNames.has(sheetName)) {
      sheetName = `${rawName.slice(0, 25)}_${suffix++}`;
    }
    usedSheetNames.add(sheetName);

    const wsFl = XLSX.utils.aoa_to_sheet(flRows);
    wsFl['!cols'] = [
      { wch: 8 },
      { wch: 28 },
      { wch: 15 },
      { wch: 44 },
      { wch: 11 },
      { wch: 9 },
      { wch: 19 },
      { wch: 22 },
      { wch: 16 },
      { wch: 16 },
    ];
    wsFl['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 9 } }];
    XLSX.utils.book_append_sheet(wb, wsFl, sheetName);
  });

  const safeSlug = (master.namaPekerjaan || 'proyek_rab')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 28);
  const safeCity = city.city
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 18);
  const fileName = `Laporan_RAB_13Divisi_PerLantai_${safeSlug || 'gedung'}_${safeCity}_${master.tahunAnggaran || '2026'}.xlsx`;
  XLSX.writeFile(wb, fileName);
  return fileName;
}

