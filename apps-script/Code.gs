/**
 * SIM-AHSP RAB 13 Divisi, Kurva S, Laporan Harian & Green Building (OTTV/RTTV)
 * Backend Google Apps Script (V8) — mendukung Spreadsheet-bound & Standalone.
 */

var PROP_SS_ID_KEY = 'SIM_AHSP_SS_ID';
var DB_SHEET_NAME = 'DB_STATE';
var CHUNK_SIZE = 45000;

var DIVISIONS_META = [
  { id: 'DIV_I', roman: 'I', name: 'Pekerjaan Persiapan' },
  { id: 'DIV_II', roman: 'II', name: 'Pekerjaan Tanah & Galian' },
  { id: 'DIV_III', roman: 'III', name: 'Pekerjaan Pondasi' },
  { id: 'DIV_IV', roman: 'IV', name: 'Pekerjaan Struktur Beton' },
  { id: 'DIV_V', roman: 'V', name: 'Pekerjaan Pasangan & Plesteran' },
  { id: 'DIV_VI', roman: 'VI', name: 'Pekerjaan Kusen, Pintu & Jendela' },
  { id: 'DIV_VII', roman: 'VII', name: 'Pekerjaan Atap & Rangka' },
  { id: 'DIV_VIII', roman: 'VIII', name: 'Pekerjaan Plafon' },
  { id: 'DIV_IX', roman: 'IX', name: 'Pekerjaan Penutup Lantai & Dinding' },
  { id: 'DIV_X', roman: 'X', name: 'Pekerjaan Sanitair & Plumbing' },
  { id: 'DIV_XI', roman: 'XI', name: 'Pekerjaan Mekanikal, Elektrikal & HVAC' },
  { id: 'DIV_XII', roman: 'XII', name: 'Pekerjaan Luar & Infrastruktur' },
  { id: 'DIV_XIII', roman: 'XIII', name: 'Pekerjaan Finishing & Pengecatan' }
];

function onOpen() {
  try {
    SpreadsheetApp.getUi()
      .createMenu('RAB & Kurva S AHSP')
      .addItem('Buka Aplikasi Web (Dialog)', 'openWebAppDialog')
      .addItem('Sinkronkan Ulang Sheet', 'syncSheetsFromMenu')
      .addToUi();
  } catch (err) {}
}

function openWebAppDialog() {
  var html = HtmlService.createHtmlOutputFromFile('Index').setWidth(1360).setHeight(840);
  SpreadsheetApp.getUi().showModalDialog(html, 'Rencana Anggaran Biaya — 13 Divisi & Kurva S');
}

function syncSheetsFromMenu() {
  var loaded = loadProjectState();
  if (loaded && loaded.ok && loaded.state) {
    saveProjectState(loaded.state);
    SpreadsheetApp.getUi().alert('Seluruh sheet RAB 13 Divisi, Lantai, Kurva S, Laporan Harian & Green Building berhasil disinkronkan.');
  } else {
    SpreadsheetApp.getUi().alert('Belum ada data di DB_STATE. Buka aplikasi dan klik "Simpan ke Sheets" terlebih dahulu.');
  }
}

function doGet(e) {
  if (e && e.parameter && e.parameter.mode === 'json') {
    return ContentService.createTextOutput(JSON.stringify(loadProjectState())).setMimeType(ContentService.MimeType.JSON);
  }
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('Rencana Anggaran Biaya — 13 Divisi, Kurva S & Laporan Harian')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function doPost(e) {
  try {
    var body = (e && e.postData && e.postData.contents) ? JSON.parse(e.postData.contents) : {};
    if (body.action === 'save_full_state' && body.state) {
      return ContentService.createTextOutput(JSON.stringify(saveProjectState(body.state))).setMimeType(ContentService.MimeType.JSON);
    }
    var ss = getOrCreateSpreadsheet_();
    var logSh = getOrCreateSheet_(ss, 'WEBHOOK_LOG');
    if (logSh.getLastRow() === 0) logSh.appendRow(['Timestamp', 'Action', 'Payload']);
    logSh.appendRow([new Date().toISOString(), body.action || 'log', JSON.stringify(body).slice(0, 45000)]);
    return ContentService.createTextOutput(JSON.stringify({ ok: true, spreadsheetUrl: ss.getUrl() })).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: String(err) })).setMimeType(ContentService.MimeType.JSON);
  }
}

function getOrCreateSpreadsheet_() {
  var ss = null;
  try { ss = SpreadsheetApp.getActiveSpreadsheet(); } catch (e) { ss = null; }
  if (ss) return ss;
  var props = PropertiesService.getScriptProperties();
  var savedId = props.getProperty(PROP_SS_ID_KEY);
  if (savedId) {
    try { return SpreadsheetApp.openById(savedId); } catch (e) {}
  }
  ss = SpreadsheetApp.create('SIM-AHSP RAB 13 Divisi & Kurva S');
  props.setProperty(PROP_SS_ID_KEY, ss.getId());
  return ss;
}

function getOrCreateSheet_(ss, name) {
  return ss.getSheetByName(name) || ss.insertSheet(name);
}

function sanitizeSheetName_(name) {
  var cleaned = String(name || 'Lantai').replace(/[\[\]\*\/\\\?\:]/g, '').trim() || 'Lantai';
  var full = 'LT_' + cleaned;
  return full.length > 31 ? full.substring(0, 31) : full;
}

function loadProjectState() {
  try {
    var ss = getOrCreateSpreadsheet_();
    var sh = ss.getSheetByName(DB_SHEET_NAME);
    if (!sh || sh.getLastRow() < 2) {
      return { ok: true, state: null, spreadsheetUrl: ss.getUrl(), spreadsheetName: ss.getName() };
    }
    var vals = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues();
    var jsonStr = '';
    for (var i = 0; i < vals.length; i++) if (vals[i][0]) jsonStr += String(vals[i][0]);
    return { ok: true, state: jsonStr ? JSON.parse(jsonStr) : null, spreadsheetUrl: ss.getUrl(), spreadsheetName: ss.getName() };
  } catch (err) {
    return { ok: false, error: String(err) };
  }
}

function saveProjectState(state) {
  try {
    if (!state || typeof state !== 'object') throw new Error('Payload state tidak valid.');
    var ss = getOrCreateSpreadsheet_();
    var dbSheet = getOrCreateSheet_(ss, DB_SHEET_NAME);
    dbSheet.clear();
    dbSheet.getRange(1, 1, 1, 2).setValues([['CHUNK_DATA', 'UPDATED_AT']]);
    var serialized = JSON.stringify(state);
    var chunks = [];
    for (var pos = 0; pos < serialized.length; pos += CHUNK_SIZE) {
      chunks.push([serialized.substring(pos, pos + CHUNK_SIZE), pos === 0 ? new Date().toISOString() : '']);
    }
    if (chunks.length > 0) dbSheet.getRange(2, 1, chunks.length, 2).setValues(chunks);
    try { dbSheet.hideSheet(); } catch (e) {}

    writeMasterSheet_(ss, state);
    writeSummarySheet_(ss, state);
    writeMatrixSheet_(ss, state);
    writeDetail13DivSheet_(ss, state);
    writeFloorSheets_(ss, state);
    writeKurvaSSheet_(ss, state);
    writeDailyReportsSheet_(ss, state);
    writeGreenBuildingSheet_(ss, state);

    SpreadsheetApp.flush();
    return { ok: true, spreadsheetUrl: ss.getUrl(), spreadsheetName: ss.getName(), sheetsCount: ss.getSheets().length, savedAt: new Date().toISOString() };
  } catch (err) {
    return { ok: false, error: String(err) };
  }
}

function calcItemPrice_(item, city, overheadPct) {
  if (item.isManual) return Number(item.manualPrice || 0);
  var c = city || { upah: 1, bahan: 1, alat: 1 };
  var base = (Number(item.upah || 0) * Number(c.upah || 1)) +
             (Number(item.bahan || 0) * Number(c.bahan || 1)) +
             (Number(item.alat || 0) * Number(c.alat || 1));
  return Math.round(base * (1 + Number(overheadPct || 0) / 100));
}

function getFloorsFromState_(state) {
  var list = Array.isArray(state.floors) && state.floors.length ? state.floors.slice() : ['Pondasi', 'Lantai 1', 'Lantai 2', 'Lantai Atap', 'Halaman'];
  var items = Array.isArray(state.rabItems) ? state.rabItems : [];
  for (var i = 0; i < items.length; i++) {
    var f = items[i].floor || 'Lantai 1';
    if (list.indexOf(f) === -1) list.push(f);
  }
  return list;
}

function styleHdr_(range, bg) {
  range.setBackground(bg || '#1e3a8a').setFontColor('#ffffff').setFontWeight('bold').setVerticalAlignment('middle');
}

function writeMasterSheet_(ss, state) {
  var sh = getOrCreateSheet_(ss, 'M_MASTER');
  sh.clear();
  var p = state.project || {}, c = state.selectedCity || { name: 'Kota Jakarta Pusat', province: 'DKI Jakarta', ikk: 100, upah: 1, bahan: 1, alat: 1 };
  var items = Array.isArray(state.rabItems) ? state.rabItems : [], netto = 0;
  for (var i = 0; i < items.length; i++) netto += Number(items[i].volume || 0) * calcItemPrice_(items[i], c, p.overhead);
  var ppn = Math.round(netto * 0.11), bruto = netto + ppn, rounded = Math.round(bruto / 1000) * 1000, area = Number(p.area || 0);
  var rows = [
    ['PARAMETER PROYEK & INDEKS AHSP', 'NILAI'],
    ['Nama Proyek', p.name || '-'], ['Kota / Wilayah AHSP', c.name || '-'], ['Provinsi', c.province || '-'],
    ['IKK', Number(c.ikk || 100)], ['Faktor Upah', Number(c.upah || 1)], ['Faktor Bahan', Number(c.bahan || 1)], ['Faktor Alat', Number(c.alat || 1)],
    ['Luas Bangunan (m2)', area], ['Overhead & Profit (%)', Number(p.overhead || 0)], ['Tahun Anggaran', p.year || new Date().getFullYear()],
    ['PPK', p.ppk || '-'], ['Pelaksana', p.contractor || '-'], ['Pengawas', p.supervisor || '-'], ['', ''],
    ['RINGKASAN NILAI RAB UTAMA', 'NILAI (Rp)'],
    ['Total Biaya Netto', netto], ['PPN 11%', ppn], ['Total Bruto', bruto], ['Total Dibulatkan', rounded],
    ['Biaya per m2', area > 0 ? Math.round(rounded / area) : 0], ['Terakhir Disinkronkan', new Date().toLocaleString('id-ID')]
  ];
  sh.getRange(1, 1, rows.length, 2).setValues(rows);
  styleHdr_(sh.getRange(1, 1, 1, 2), '#0f172a');
  styleHdr_(sh.getRange(16, 1, 1, 2), '#1d4ed8');
  sh.getRange(17, 2, 5, 1).setNumberFormat('#,##0');
  sh.autoResizeColumns(1, 2);
}

function writeSummarySheet_(ss, state) {
  var sh = getOrCreateSheet_(ss, 'RINGKASAN_PROYEK');
  sh.clear();
  var p = state.project || {}, c = state.selectedCity || { name: 'Kota Jakarta Pusat', upah: 1, bahan: 1, alat: 1 };
  var items = Array.isArray(state.rabItems) ? state.rabItems : [], floors = getFloorsFromState_(state);
  var divT = {}, divC = {}, flT = {}, flC = {};
  for (var d = 0; d < DIVISIONS_META.length; d++) { divT[DIVISIONS_META[d].id] = 0; divC[DIVISIONS_META[d].id] = 0; }
  for (var f = 0; f < floors.length; f++) { flT[floors[f]] = 0; flC[floors[f]] = 0; }
  for (var i = 0; i < items.length; i++) {
    var it = items[i], sub = Number(it.volume || 0) * calcItemPrice_(it, c, p.overhead), fl = it.floor || 'Lantai 1';
    if (divT[it.divisionId] !== undefined) { divT[it.divisionId] += sub; divC[it.divisionId]++; }
    flT[fl] = (flT[fl] || 0) + sub; flC[fl] = (flC[fl] || 0) + 1;
  }
  sh.getRange(1, 1, 1, 5).merge().setValue('REKAPITULASI RENCANA ANGGARAN BIAYA — 13 DIVISI (' + (c.name || '') + ')');
  styleHdr_(sh.getRange(1, 1, 1, 5), '#0f172a');
  sh.getRange(2, 1, 1, 5).merge().setValue('Proyek: ' + (p.name || '-') + ' | Luas: ' + (p.area || 0) + ' m2 | Overhead: ' + (p.overhead || 0) + '%');
  sh.getRange(4, 1, 1, 5).setValues([['DIVISI', 'URAIAN DIVISI', 'JML ITEM', 'SUBTOTAL (Rp)', 'BOBOT (%)']]);
  styleHdr_(sh.getRange(4, 1, 1, 5), '#1e40af');
  var divRows = DIVISIONS_META.map(function(dm, j) {
    var r = 5 + j;
    return ['Divisi ' + dm.roman, dm.name, divC[dm.id] || 0, divT[dm.id] || 0, '=IF($D$18>0, D' + r + '/$D$18, 0)'];
  });
  sh.getRange(5, 1, divRows.length, 5).setValues(divRows);
  sh.getRange(18, 1, 4, 5).setValues([
    ['TOTAL NETTO', '', '=SUM(C5:C17)', '=SUM(D5:D17)', '=SUM(E5:E17)'],
    ['PPN 11%', '', '', '=ROUND(D18*0.11,0)', ''],
    ['TOTAL BRUTO', '', '', '=D18+D19', ''],
    ['TOTAL DIBULATKAN', '', '', '=ROUND(D20,-3)', '']
  ]).setFontWeight('bold').setBackground('#eff6ff');
  sh.getRange(5, 4, 17, 1).setNumberFormat('#,##0');
  sh.getRange(5, 5, 14, 1).setNumberFormat('0.00%');

  var sf = 24, ftRow = sf + 1 + floors.length;
  sh.getRange(sf, 1, 1, 5).setValues([['NO', 'LANTAI / ZONA', 'JML ITEM', 'SUBTOTAL (Rp)', 'BOBOT (%)']]);
  styleHdr_(sh.getRange(sf, 1, 1, 5), '#0369a1');
  var flRows = floors.map(function(fn, k) {
    var r = sf + 1 + k;
    return [k + 1, fn, flC[fn] || 0, flT[fn] || 0, '=IF($D$' + ftRow + '>0, D' + r + '/$D$' + ftRow + ', 0)'];
  });
  if (flRows.length) sh.getRange(sf + 1, 1, flRows.length, 5).setValues(flRows);
  sh.getRange(ftRow, 1, 1, 5).setValues([['TOTAL', 'Seluruh Lantai', '=SUM(C' + (sf + 1) + ':C' + (ftRow - 1) + ')', '=SUM(D' + (sf + 1) + ':D' + (ftRow - 1) + ')', '=SUM(E' + (sf + 1) + ':E' + (ftRow - 1) + ')']])
    .setFontWeight('bold').setBackground('#ecfeff');
  sh.getRange(sf + 1, 4, floors.length + 1, 1).setNumberFormat('#,##0');
  sh.getRange(sf + 1, 5, floors.length + 1, 1).setNumberFormat('0.00%');
  sh.autoResizeColumns(1, 5);
}

function writeMatrixSheet_(ss, state) {
  var sh = getOrCreateSheet_(ss, 'MATRIKS_13DIV_LANTAI');
  sh.clear();
  var p = state.project || {}, c = state.selectedCity || { upah: 1, bahan: 1, alat: 1 };
  var items = Array.isArray(state.rabItems) ? state.rabItems : [], floors = getFloorsFromState_(state);
  var hdr = ['DIVISI', 'URAIAN DIVISI'].concat(floors).concat(['TOTAL DIVISI (Rp)', 'BOBOT (%)']);
  sh.getRange(1, 1, 1, hdr.length).merge().setValue('MATRIKS BIAYA 13 DIVISI x LANTAI — ' + (p.name || ''));
  styleHdr_(sh.getRange(1, 1, 1, hdr.length), '#0f172a');
  sh.getRange(3, 1, 1, hdr.length).setValues([hdr]);
  styleHdr_(sh.getRange(3, 1, 1, hdr.length), '#1d4ed8');
  var map = {};
  for (var i = 0; i < items.length; i++) {
    var it = items[i], k = (it.divisionId || 'DIV_I') + '||' + (it.floor || 'Lantai 1');
    map[k] = (map[k] || 0) + Number(it.volume || 0) * calcItemPrice_(it, c, p.overhead);
  }
  var firstL = colToLetter_(3), lastL = colToLetter_(2 + floors.length), totIdx = 3 + floors.length, totL = colToLetter_(totIdx), grandR = 4 + DIVISIONS_META.length;
  var rows = DIVISIONS_META.map(function(dm, d) {
    var r = 4 + d, row = ['Divisi ' + dm.roman, dm.name];
    for (var fi = 0; fi < floors.length; fi++) row.push(map[dm.id + '||' + floors[fi]] || 0);
    row.push('=SUM(' + firstL + r + ':' + lastL + r + ')');
    row.push('=IF($' + totL + '$' + grandR + '>0, ' + totL + r + '/$' + totL + '$' + grandR + ', 0)');
    return row;
  });
  sh.getRange(4, 1, rows.length, hdr.length).setValues(rows);
  var totRow = ['TOTAL', 'SUBTOTAL PER LANTAI'];
  for (var fj = 0; fj < floors.length; fj++) {
    var cl = colToLetter_(3 + fj);
    totRow.push('=SUM(' + cl + '4:' + cl + (grandR - 1) + ')');
  }
  totRow.push('=SUM(' + totL + '4:' + totL + (grandR - 1) + ')');
  totRow.push('=SUM(' + colToLetter_(totIdx + 1) + '4:' + colToLetter_(totIdx + 1) + (grandR - 1) + ')');
  sh.getRange(grandR, 1, 1, hdr.length).setValues([totRow]).setFontWeight('bold').setBackground('#eff6ff');
  sh.getRange(4, 3, DIVISIONS_META.length + 1, floors.length + 1).setNumberFormat('#,##0');
  sh.getRange(4, totIdx + 1, DIVISIONS_META.length + 1, 1).setNumberFormat('0.00%');
  sh.autoResizeColumns(1, hdr.length);
}

function writeDetail13DivSheet_(ss, state) {
  var sh = getOrCreateSheet_(ss, 'DETAIL_13_DIVISI');
  sh.clear();
  var p = state.project || {}, c = state.selectedCity || { name: 'Kota Jakarta Pusat', upah: 1, bahan: 1, alat: 1 };
  var items = Array.isArray(state.rabItems) ? state.rabItems : [], totalNetto = 0;
  for (var t = 0; t < items.length; t++) totalNetto += Number(items[t].volume || 0) * calcItemPrice_(items[t], c, p.overhead);
  sh.getRange(1, 1, 1, 9).merge().setValue('DAFTAR PEKERJAAN RAB — 13 DIVISI (' + (c.name || '') + ')');
  styleHdr_(sh.getRange(1, 1, 1, 9), '#0f172a');
  sh.getRange(3, 1, 1, 9).setValues([['NO', 'KODE AHSP', 'URAIAN PEKERJAAN', 'LANTAI', 'SATUAN', 'VOLUME', 'HARGA SATUAN (Rp)', 'JUMLAH HARGA (Rp)', 'BOBOT (%)']]);
  styleHdr_(sh.getRange(3, 1, 1, 9), '#1e40af');
  var out = [], meta = [], r = 4;
  DIVISIONS_META.forEach(function(dm) {
    var dItems = items.filter(function(x) { return x.divisionId === dm.id; });
    out.push(['DIVISI ' + dm.roman, '', dm.name.toUpperCase(), '', '', '', '', '', '']); meta.push({ r: r++, t: 'div' });
    var startR = r;
    if (!dItems.length) {
      out.push(['-', '-', '(Belum ada item)', '-', '-', 0, 0, 0, 0]); meta.push({ r: r++, t: 'empty' });
    } else {
      dItems.forEach(function(it, k) {
        var pr = calcItemPrice_(it, c, p.overhead);
        out.push([k + 1, it.code || 'MANUAL', it.name + (it.concreteSubGroup ? ' [' + it.concreteSubGroup + ']' : ''), it.floor || 'Lantai 1', it.unit || 'ls', Number(it.volume || 0), pr, '=F' + r + '*G' + r, totalNetto > 0 ? '=H' + r + '/' + totalNetto : 0]);
        meta.push({ r: r++, t: 'item' });
      });
    }
    var endR = r - 1;
    out.push(['', '', 'SUBTOTAL DIVISI ' + dm.roman + ' — ' + dm.name, '', '', '', '', '=SUM(H' + startR + ':H' + endR + ')', totalNetto > 0 ? '=H' + r + '/' + totalNetto : 0]);
    meta.push({ r: r++, t: 'sub' });
  });
  sh.getRange(4, 1, out.length, 9).setValues(out);
  sh.getRange(4, 6, out.length, 1).setNumberFormat('#,##0.00');
  sh.getRange(4, 7, out.length, 2).setNumberFormat('#,##0');
  sh.getRange(4, 9, out.length, 1).setNumberFormat('0.00%');
  meta.forEach(function(m) {
    if (m.t === 'div') sh.getRange(m.r, 1, 1, 9).setBackground('#dbeafe').setFontWeight('bold');
    else if (m.t === 'sub') sh.getRange(m.r, 1, 1, 9).setBackground('#f1f5f9').setFontWeight('bold');
  });
  sh.autoResizeColumns(1, 9);
}

function writeFloorSheets_(ss, state) {
  var p = state.project || {}, c = state.selectedCity || { upah: 1, bahan: 1, alat: 1 };
  var items = Array.isArray(state.rabItems) ? state.rabItems : [], floors = getFloorsFromState_(state);
  var totalNetto = items.reduce(function(a, it) { return a + Number(it.volume || 0) * calcItemPrice_(it, c, p.overhead); }, 0);
  var active = {};
  floors.forEach(function(flName) {
    var flItems = items.filter(function(it) { return (it.floor || 'Lantai 1') === flName; });
    if (!flItems.length) return;
    var sName = sanitizeSheetName_(flName);
    active[sName] = true;
    var sh = getOrCreateSheet_(ss, sName);
    sh.clear();
    sh.getRange(1, 1, 1, 10).merge().setValue('RINCIAN RAB LANTAI: ' + flName.toUpperCase() + ' — ' + (p.name || ''));
    styleHdr_(sh.getRange(1, 1, 1, 10), '#0f172a');
    sh.getRange(3, 1, 1, 10).setValues([['NO', 'DIVISI', 'KODE', 'URAIAN PEKERJAAN', 'SATUAN', 'VOLUME', 'HARGA SATUAN (Rp)', 'JUMLAH HARGA (Rp)', 'BOBOT LANTAI (%)', 'BOBOT PROYEK (%)']]);
    styleHdr_(sh.getRange(3, 1, 1, 10), '#0369a1');
    var totRow = 4 + flItems.length, divRecap = {};
    var rows = flItems.map(function(it, k) {
      var r = 4 + k, pr = calcItemPrice_(it, c, p.overhead), div = findDiv_(it.divisionId);
      divRecap[it.divisionId] = (divRecap[it.divisionId] || 0) + Number(it.volume || 0) * pr;
      return [k + 1, 'Divisi ' + div.roman, it.code || 'MANUAL', it.name + (it.concreteSubGroup ? ' [' + it.concreteSubGroup + ']' : ''), it.unit || 'ls', Number(it.volume || 0), pr, '=F' + r + '*G' + r, '=IF($H$' + totRow + '>0, H' + r + '/$H$' + totRow + ', 0)', totalNetto > 0 ? '=H' + r + '/' + totalNetto : 0];
    });
    sh.getRange(4, 1, rows.length, 10).setValues(rows);
    sh.getRange(totRow, 1, 1, 10).setValues([['', '', '', 'TOTAL ' + flName.toUpperCase(), '', '', '', '=SUM(H4:H' + (totRow - 1) + ')', '=SUM(I4:I' + (totRow - 1) + ')', '=SUM(J4:J' + (totRow - 1) + ')']]).setFontWeight('bold').setBackground('#ecfeff');
    sh.getRange(4, 6, flItems.length, 1).setNumberFormat('#,##0.00');
    sh.getRange(4, 7, flItems.length + 1, 2).setNumberFormat('#,##0');
    sh.getRange(4, 9, flItems.length + 1, 2).setNumberFormat('0.00%');
    var rs = totRow + 2;
    sh.getRange(rs, 1, 1, 5).setValues([['DIVISI', 'URAIAN DIVISI', 'SUBTOTAL LANTAI (Rp)', 'BOBOT LANTAI (%)', 'BOBOT PROYEK (%)']]);
    styleHdr_(sh.getRange(rs, 1, 1, 5), '#334155');
    var recRows = DIVISIONS_META.map(function(dm, d) {
      var rr = rs + 1 + d;
      return ['Divisi ' + dm.roman, dm.name, divRecap[dm.id] || 0, '=IF($H$' + totRow + '>0, C' + rr + '/$H$' + totRow + ', 0)', totalNetto > 0 ? '=C' + rr + '/' + totalNetto : 0];
    });
    sh.getRange(rs + 1, 1, recRows.length, 5).setValues(recRows);
    sh.getRange(rs + 1, 3, recRows.length, 1).setNumberFormat('#,##0');
    sh.getRange(rs + 1, 4, recRows.length, 2).setNumberFormat('0.00%');
    sh.autoResizeColumns(1, 10);
  });
  var all = ss.getSheets();
  for (var s = 0; s < all.length; s++) {
    var nm = all[s].getName();
    if (nm.indexOf('LT_') === 0 && !active[nm] && all.length > 1) ss.deleteSheet(all[s]);
  }
}

function writeKurvaSSheet_(ss, state) {
  var sh = getOrCreateSheet_(ss, 'KURVA_S');
  sh.clear();
  var weekly = (state.kurvaS && Array.isArray(state.kurvaS.weeklyComputed)) ? state.kurvaS.weeklyComputed : [];
  sh.getRange(1, 1, 1, 7).merge().setValue('KURVA S — RENCANA VS REALISASI KUMULATIF MINGGUAN');
  styleHdr_(sh.getRange(1, 1, 1, 7), '#0f172a');
  sh.getRange(3, 1, 1, 7).setValues([['MINGGU', 'RENCANA MINGGUAN (%)', 'REALISASI MINGGUAN (%)', 'RENCANA KUMULATIF (%)', 'REALISASI KUMULATIF (%)', 'DEVIASI (+/- %)', 'STATUS']]);
  styleHdr_(sh.getRange(3, 1, 1, 7), '#1d4ed8');
  if (weekly.length) {
    var rows = weekly.map(function(w) {
      var dev = Number(w.cumActual || 0) - Number(w.cumPlan || 0);
      return ['Minggu ' + w.week, Number(w.planWeekly || 0) / 100, Number(w.actualWeekly || 0) / 100, Number(w.cumPlan || 0) / 100, Number(w.cumActual || 0) / 100, dev / 100, dev >= 2 ? 'Ahead' : (dev < -5 ? 'Terlambat' : 'On-Track')];
    });
    sh.getRange(4, 1, rows.length, 7).setValues(rows);
    sh.getRange(4, 2, rows.length, 5).setNumberFormat('0.00%');
  }
  sh.autoResizeColumns(1, 7);
}

function writeDailyReportsSheet_(ss, state) {
  var sh = getOrCreateSheet_(ss, 'LAPORAN_HARIAN');
  sh.clear();
  var reports = Array.isArray(state.dailyReports) ? state.dailyReports : [];
  sh.getRange(1, 1, 1, 10).merge().setValue('REKAP LAPORAN HARIAN PROYEK (SINKRON KE KURVA S)');
  styleHdr_(sh.getRange(1, 1, 1, 10), '#0f172a');
  sh.getRange(3, 1, 1, 10).setValues([['TANGGAL', 'HARI KE', 'MINGGU KE', 'JAM EFEKTIF', 'CUACA (P/S/Sr)', 'TENAGA KERJA', 'ALAT', 'MATERIAL', 'PROGRES HARIAN', 'CATATAN K3 & KENDALA']]);
  styleHdr_(sh.getRange(3, 1, 1, 10), '#0f766e');
  if (reports.length) {
    var rows = reports.map(function(r) {
      var tk = (r.manpower || []).reduce(function(a, b) { return a + Number(b.count || 0); }, 0);
      var prog = (r.progressEntries || []).map(function(pe) { return (pe.floor || '') + ': ' + pe.itemName + ' (' + pe.volumeToday + ' ' + pe.unit + ')'; }).join('; ');
      return [r.date || '-', Number(r.dayNumber || 1), Number(r.weekNumber || 1), Number(r.effectiveHours || 8), [r.weatherMorning, r.weatherNoon, r.weatherAfternoon].join('/'), tk, (r.equipment || []).length, (r.materials || []).length, prog || '-', 'K3: ' + (r.k3Notes || '-') + ' | Kendala: ' + (r.issues || '-')];
    });
    sh.getRange(4, 1, rows.length, 10).setValues(rows);
  }
  sh.autoResizeColumns(1, 10);
}

function writeGreenBuildingSheet_(ss, state) {
  var sh = getOrCreateSheet_(ss, 'RAB_GREEN_BUILDING');
  sh.clear();
  var gb = state.greenBuilding || {}, ottv = gb.ottvResult || {}, items = Array.isArray(gb.items) ? gb.items : [];
  var p = state.project || {}, c = state.selectedCity || { name: 'Kota Jakarta Pusat', upah: 1, bahan: 1, alat: 1 };
  sh.getRange(1, 1, 1, 8).merge().setValue('RAB GREEN BUILDING & ANALISIS OTTV / RTTV (SNI 6389:2020)');
  styleHdr_(sh.getRange(1, 1, 1, 8), '#065f46');
  sh.getRange(3, 1, 3, 4).setValues([
    ['OTTV Total (W/m2)', Number(ottv.ottv || 0), 'Status SNI (<=35)', ottv.ottvPass ? 'MEMENUHI' : 'BELUM MEMENUHI'],
    ['RTTV Total (W/m2)', Number(ottv.rttv || 0), 'Status SNI (<=35)', ottv.rttvPass ? 'MEMENUHI' : 'BELUM MEMENUHI'],
    ['Luas Dinding / Kaca (m2)', (ottv.totalWallArea || 0) + ' / ' + (ottv.totalGlassArea || 0), 'Luas Atap (m2)', Number(ottv.roofArea || 0)]
  ]);
  sh.getRange(7, 1, 1, 8).setValues([['NO', 'KODE', 'URAIAN GREEN BUILDING', 'KATEGORI', 'SATUAN', 'VOLUME', 'HARGA SATUAN (Rp)', 'JUMLAH HARGA (Rp)']]);
  styleHdr_(sh.getRange(7, 1, 1, 8), '#047857');
  if (items.length) {
    var rows = items.map(function(it, i) {
      var r = 8 + i;
      return [i + 1, it.code || 'GB', it.name || '-', it.category || 'Selubung', it.unit || 'ls', Number(it.volume || 0), calcItemPrice_(it, c, p.overhead), '=F' + r + '*G' + r];
    });
    sh.getRange(8, 1, rows.length, 8).setValues(rows);
    var tr = 8 + rows.length;
    sh.getRange(tr, 1, 1, 8).setValues([['', '', 'TOTAL NETTO RAB GREEN BUILDING', '', '', '', '', '=SUM(H8:H' + (tr - 1) + ')']]).setFontWeight('bold').setBackground('#d1fae5');
    sh.getRange(8, 6, rows.length, 1).setNumberFormat('#,##0.00');
    sh.getRange(8, 7, rows.length + 1, 2).setNumberFormat('#,##0');
  }
  sh.autoResizeColumns(1, 8);
}

function findDiv_(id) {
  for (var i = 0; i < DIVISIONS_META.length; i++) if (DIVISIONS_META[i].id === id) return DIVISIONS_META[i];
  return DIVISIONS_META[0];
}

function colToLetter_(col) {
  var letter = '', t = col;
  while (t > 0) { var rem = (t - 1) % 26; letter = String.fromCharCode(65 + rem) + letter; t = Math.floor((t - 1) / 26); }
  return letter;
}
