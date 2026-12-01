/**
 * SIM-AHSP & AUDIT GEDUNG — Dataset Nasional Seluruh Indonesia (38 Provinsi)
 * Regulasi Acuan:
 * - Permen PUPR No. 8 Tahun 2023 (Lampiran B Bidang Cipta Karya)
 * - SE Dirjen Bina Konstruksi No. 47/SE/DK/2026
 * - Indeks Kemahalan Konstruksi (IKK) BPS Nasional 2025/2026
 */

import rabOfficeTowerImg from '../assets/images/rab_hsb_office_tower_1795945450025.jpg';
import rabHospitalClinicImg from '../assets/images/rab_hsb_hospital_clinic_1795945450656.jpg';
import rabSchoolCampusImg from '../assets/images/rab_hsb_school_campus_1795945450928.jpg';
import rabTropicalHouseImg from '../assets/images/rab_hsb_tropical_house_1795945450316.jpg';
import rabConcreteSteelImg from '../assets/images/rab_hsd_concrete_steel_1795945451329.jpg';
import rabGlassAacImg from '../assets/images/rab_hsd_glass_aac_1795945450697.jpg';
import {
  CONSTRUCTION_BAMBOO_URL,
  CONSTRUCTION_CAMPUS_URL,
  CONSTRUCTION_RESIDENCE_URL,
  RENDER_COMMERCIAL_CAFE_URL,
  RENDER_WARM_INTERIOR_URL,
  SHOWCASE_CAMPUS_URL,
  SHOWCASE_RESIDENCE_URL,
} from './sniData';

export type IndonesiaIslandGroup =
  | 'Sumatera'
  | 'Jawa & Bali'
  | 'Nusa Tenggara'
  | 'Kalimantan'
  | 'Sulawesi'
  | 'Maluku & Papua';

export type RabRegionKey =
  | 'aceh'
  | 'sumatera_utara'
  | 'sumatera_barat'
  | 'riau'
  | 'kep_riau'
  | 'jambi'
  | 'sumatera_selatan'
  | 'bangka_belitung'
  | 'bengkulu'
  | 'lampung'
  | 'dki_jakarta'
  | 'banten'
  | 'jawa_barat'
  | 'jawa_tengah'
  | 'di_yogyakarta'
  | 'jawa_timur'
  | 'bali'
  | 'ntb'
  | 'ntt'
  | 'kalimantan_barat'
  | 'kalimantan_tengah'
  | 'kalimantan_selatan'
  | 'kalimantan_timur'
  | 'kalimantan_utara'
  | 'sulawesi_utara'
  | 'gorontalo'
  | 'sulawesi_tengah'
  | 'sulawesi_barat'
  | 'sulawesi_selatan'
  | 'sulawesi_tenggara'
  | 'maluku'
  | 'maluku_utara'
  | 'papua'
  | 'papua_barat'
  | 'papua_barat_daya'
  | 'papua_selatan'
  | 'papua_tengah'
  | 'papua_pegunungan';

export interface RabRegionMeta {
  key: RabRegionKey;
  label: string;
  province: string;
  island: IndonesiaIslandGroup;
  ikk: number;
  hsbgnRef: string;
  surveyPeriod: string;
}

export const RAB_REGION_LIST: RabRegionMeta[] = [
  // JAWA & BALI
  { key: 'dki_jakarta', label: 'DKI Jakarta (Jakarta)', province: 'DKI Jakarta', island: 'Jawa & Bali', ikk: 1.0, hsbgnRef: 'Acuan Nasional IKK 1.00 · SE DJBK 47/2026', surveyPeriod: 'Triwulan IV 2026' },
  { key: 'banten', label: 'Serang / Tangerang', province: 'Banten', island: 'Jawa & Bali', ikk: 0.945, hsbgnRef: 'HSBGN Provinsi Banten · IKK 0.945', surveyPeriod: 'Triwulan IV 2026' },
  { key: 'jawa_barat', label: 'Bandung & Sekitarnya', province: 'Jawa Barat', island: 'Jawa & Bali', ikk: 0.925, hsbgnRef: 'HSBGN Provinsi Jawa Barat · IKK 0.925', surveyPeriod: 'Triwulan IV 2026' },
  { key: 'jawa_tengah', label: 'Semarang & Sekitarnya', province: 'Jawa Tengah', island: 'Jawa & Bali', ikk: 0.885, hsbgnRef: 'HSBGN Provinsi Jawa Tengah · IKK 0.885', surveyPeriod: 'Triwulan IV 2026' },
  { key: 'di_yogyakarta', label: 'Yogyakarta', province: 'DI Yogyakarta', island: 'Jawa & Bali', ikk: 0.88, hsbgnRef: 'HSBGN DI Yogyakarta · IKK 0.880', surveyPeriod: 'Triwulan IV 2026' },
  { key: 'jawa_timur', label: 'Surabaya & Sekitarnya', province: 'Jawa Timur', island: 'Jawa & Bali', ikk: 0.91, hsbgnRef: 'HSBGN Provinsi Jawa Timur · IKK 0.910', surveyPeriod: 'Triwulan IV 2026' },
  { key: 'bali', label: 'Denpasar & Badung', province: 'Bali', island: 'Jawa & Bali', ikk: 0.965, hsbgnRef: 'HSBGN Provinsi Bali · IKK 0.965', surveyPeriod: 'Triwulan IV 2026' },

  // SUMATERA
  { key: 'aceh', label: 'Banda Aceh', province: 'Aceh', island: 'Sumatera', ikk: 0.96, hsbgnRef: 'HSBGN Provinsi Aceh · IKK 0.960', surveyPeriod: 'Triwulan IV 2026' },
  { key: 'sumatera_utara', label: 'Medan & Deli Serdang', province: 'Sumatera Utara', island: 'Sumatera', ikk: 0.95, hsbgnRef: 'HSBGN Sumatera Utara · IKK 0.950', surveyPeriod: 'Triwulan IV 2026' },
  { key: 'sumatera_barat', label: 'Padang', province: 'Sumatera Barat', island: 'Sumatera', ikk: 0.935, hsbgnRef: 'HSBGN Sumatera Barat · IKK 0.935', surveyPeriod: 'Triwulan IV 2026' },
  { key: 'riau', label: 'Pekanbaru', province: 'Riau', island: 'Sumatera', ikk: 0.975, hsbgnRef: 'HSBGN Provinsi Riau · IKK 0.975', surveyPeriod: 'Triwulan IV 2026' },
  { key: 'kep_riau', label: 'Batam & Tanjungpinang', province: 'Kepulauan Riau', island: 'Sumatera', ikk: 1.075, hsbgnRef: 'HSBGN Kepulauan Riau · IKK 1.075', surveyPeriod: 'Triwulan IV 2026' },
  { key: 'jambi', label: 'Jambi', province: 'Jambi', island: 'Sumatera', ikk: 0.92, hsbgnRef: 'HSBGN Provinsi Jambi · IKK 0.920', surveyPeriod: 'Triwulan IV 2026' },
  { key: 'sumatera_selatan', label: 'Palembang', province: 'Sumatera Selatan', island: 'Sumatera', ikk: 0.93, hsbgnRef: 'HSBGN Sumatera Selatan · IKK 0.930', surveyPeriod: 'Triwulan IV 2026' },
  { key: 'bangka_belitung', label: 'Pangkalpinang', province: 'Kep. Bangka Belitung', island: 'Sumatera', ikk: 0.99, hsbgnRef: 'HSBGN Bangka Belitung · IKK 0.990', surveyPeriod: 'Triwulan IV 2026' },
  { key: 'bengkulu', label: 'Bengkulu', province: 'Bengkulu', island: 'Sumatera', ikk: 0.915, hsbgnRef: 'HSBGN Provinsi Bengkulu · IKK 0.915', surveyPeriod: 'Triwulan IV 2026' },
  { key: 'lampung', label: 'Bandar Lampung', province: 'Lampung', island: 'Sumatera', ikk: 0.895, hsbgnRef: 'HSBGN Provinsi Lampung · IKK 0.895', surveyPeriod: 'Triwulan IV 2026' },

  // NUSA TENGGARA
  { key: 'ntb', label: 'Mataram & Lombok', province: 'Nusa Tenggara Barat', island: 'Nusa Tenggara', ikk: 0.94, hsbgnRef: 'HSBGN NTB · IKK 0.940', surveyPeriod: 'Triwulan IV 2026' },
  { key: 'ntt', label: 'Kupang & Labuan Bajo', province: 'Nusa Tenggara Timur', island: 'Nusa Tenggara', ikk: 0.985, hsbgnRef: 'HSBGN NTT · IKK 0.985', surveyPeriod: 'Triwulan IV 2026' },

  // KALIMANTAN
  { key: 'kalimantan_barat', label: 'Pontianak', province: 'Kalimantan Barat', island: 'Kalimantan', ikk: 1.015, hsbgnRef: 'HSBGN Kalimantan Barat · IKK 1.015', surveyPeriod: 'Triwulan IV 2026' },
  { key: 'kalimantan_tengah', label: 'Palangka Raya', province: 'Kalimantan Tengah', island: 'Kalimantan', ikk: 1.03, hsbgnRef: 'HSBGN Kalimantan Tengah · IKK 1.030', surveyPeriod: 'Triwulan IV 2026' },
  { key: 'kalimantan_selatan', label: 'Banjarmasin & Banjarbaru', province: 'Kalimantan Selatan', island: 'Kalimantan', ikk: 0.995, hsbgnRef: 'HSBGN Kalimantan Selatan · IKK 0.995', surveyPeriod: 'Triwulan IV 2026' },
  { key: 'kalimantan_timur', label: 'Balikpapan, Samarinda & IKN', province: 'Kalimantan Timur', island: 'Kalimantan', ikk: 1.085, hsbgnRef: 'HSBGN Kalimantan Timur / IKN · IKK 1.085', surveyPeriod: 'Triwulan IV 2026' },
  { key: 'kalimantan_utara', label: 'Tanjung Selor & Tarakan', province: 'Kalimantan Utara', island: 'Kalimantan', ikk: 1.11, hsbgnRef: 'HSBGN Kalimantan Utara · IKK 1.110', surveyPeriod: 'Triwulan IV 2026' },

  // SULAWESI
  { key: 'sulawesi_utara', label: 'Manado & Bitung', province: 'Sulawesi Utara', island: 'Sulawesi', ikk: 0.99, hsbgnRef: 'HSBGN Sulawesi Utara · IKK 0.990', surveyPeriod: 'Triwulan IV 2026' },
  { key: 'gorontalo', label: 'Gorontalo', province: 'Gorontalo', island: 'Sulawesi', ikk: 0.93, hsbgnRef: 'HSBGN Provinsi Gorontalo · IKK 0.930', surveyPeriod: 'Triwulan IV 2026' },
  { key: 'sulawesi_tengah', label: 'Palu', province: 'Sulawesi Tengah', island: 'Sulawesi', ikk: 0.945, hsbgnRef: 'HSBGN Sulawesi Tengah · IKK 0.945', surveyPeriod: 'Triwulan IV 2026' },
  { key: 'sulawesi_barat', label: 'Mamuju', province: 'Sulawesi Barat', island: 'Sulawesi', ikk: 0.895, hsbgnRef: 'HSBGN Sulawesi Barat · IKK 0.895', surveyPeriod: 'Triwulan IV 2026' },
  { key: 'sulawesi_selatan', label: 'Makassar', province: 'Sulawesi Selatan', island: 'Sulawesi', ikk: 0.935, hsbgnRef: 'HSBGN Sulawesi Selatan · IKK 0.935', surveyPeriod: 'Triwulan IV 2026' },
  { key: 'sulawesi_tenggara', label: 'Kendari', province: 'Sulawesi Tenggara', island: 'Sulawesi', ikk: 0.96, hsbgnRef: 'HSBGN Sulawesi Tenggara · IKK 0.960', surveyPeriod: 'Triwulan IV 2026' },

  // MALUKU & PAPUA
  { key: 'maluku', label: 'Ambon', province: 'Maluku', island: 'Maluku & Papua', ikk: 1.135, hsbgnRef: 'HSBGN Provinsi Maluku · IKK 1.135', surveyPeriod: 'Triwulan IV 2026' },
  { key: 'maluku_utara', label: 'Ternate & Sofifi', province: 'Maluku Utara', island: 'Maluku & Papua', ikk: 1.16, hsbgnRef: 'HSBGN Maluku Utara · IKK 1.160', surveyPeriod: 'Triwulan IV 2026' },
  { key: 'papua', label: 'Jayapura', province: 'Papua', island: 'Maluku & Papua', ikk: 1.32, hsbgnRef: 'HSBGN Provinsi Papua · IKK 1.320', surveyPeriod: 'Triwulan IV 2026' },
  { key: 'papua_barat', label: 'Manokwari', province: 'Papua Barat', island: 'Maluku & Papua', ikk: 1.24, hsbgnRef: 'HSBGN Papua Barat · IKK 1.240', surveyPeriod: 'Triwulan IV 2026' },
  { key: 'papua_barat_daya', label: 'Sorong', province: 'Papua Barat Daya', island: 'Maluku & Papua', ikk: 1.21, hsbgnRef: 'HSBGN Papua Barat Daya · IKK 1.210', surveyPeriod: 'Triwulan IV 2026' },
  { key: 'papua_selatan', label: 'Merauke', province: 'Papua Selatan', island: 'Maluku & Papua', ikk: 1.38, hsbgnRef: 'HSBGN Papua Selatan · IKK 1.380', surveyPeriod: 'Triwulan IV 2026' },
  { key: 'papua_tengah', label: 'Nabire & Timika', province: 'Papua Tengah', island: 'Maluku & Papua', ikk: 1.54, hsbgnRef: 'HSBGN Papua Tengah · IKK 1.540', surveyPeriod: 'Triwulan IV 2026' },
  { key: 'papua_pegunungan', label: 'Wamena / Jayawijaya', province: 'Papua Pegunungan', island: 'Maluku & Papua', ikk: 2.15, hsbgnRef: 'HSBGN Papua Pegunungan · IKK 2.150', surveyPeriod: 'Triwulan IV 2026' },
];

export const RAB_REGIONS: Record<RabRegionKey, RabRegionMeta> = RAB_REGION_LIST.reduce(
  (acc, item) => {
    acc[item.key] = item;
    return acc;
  },
  {} as Record<RabRegionKey, RabRegionMeta>
);

export const INDONESIA_ISLAND_GROUPS: IndonesiaIslandGroup[] = [
  'Jawa & Bali',
  'Sumatera',
  'Kalimantan',
  'Sulawesi',
  'Nusa Tenggara',
  'Maluku & Papua',
];

/* ============================================================================
   PROFIL AHSP PER KOTA / KABUPATEN DI SELURUH INDONESIA (UPAH / BAHAN / ALAT)
   Setiap kota memiliki faktor UMP/UMK (Upah), logistik material (Bahan), & Alat
   ============================================================================ */
export interface RabCityAhspProfile {
  id: string;
  city: string;
  regionKey: RabRegionKey;
  province: string;
  ikk: number;
  wageIndex: number; // Relatif terhadap DKI Jakarta (1.00)
  materialIndex: number; // Relatif terhadap DKI Jakarta (1.00)
  equipmentIndex: number; // Relatif terhadap DKI Jakarta (1.00)
  ahspSource: string;
}

export const INDONESIA_CITY_AHSP_LIST: RabCityAhspProfile[] = [
  // DKI JAKARTA
  { id: 'kota-jakarta-pusat', city: 'Kota Jakarta Pusat', regionKey: 'dki_jakarta', province: 'DKI Jakarta', ikk: 1.0, wageIndex: 1.0, materialIndex: 1.0, equipmentIndex: 1.0, ahspSource: 'HSPK DKI Jakarta 2026 (Acuan 1.00)' },
  { id: 'kota-jakarta-selatan', city: 'Kota Jakarta Selatan', regionKey: 'dki_jakarta', province: 'DKI Jakarta', ikk: 1.015, wageIndex: 1.02, materialIndex: 1.015, equipmentIndex: 1.01, ahspSource: 'HSPK DKI Jakarta Selatan 2026' },
  { id: 'kota-jakarta-barat', city: 'Kota Jakarta Barat', regionKey: 'dki_jakarta', province: 'DKI Jakarta', ikk: 0.995, wageIndex: 1.0, materialIndex: 0.99, equipmentIndex: 1.0, ahspSource: 'HSPK DKI Jakarta Barat 2026' },
  { id: 'kota-jakarta-timur', city: 'Kota Jakarta Timur', regionKey: 'dki_jakarta', province: 'DKI Jakarta', ikk: 0.99, wageIndex: 0.99, materialIndex: 0.985, equipmentIndex: 0.995, ahspSource: 'HSPK DKI Jakarta Timur 2026' },
  { id: 'kota-jakarta-utara', city: 'Kota Jakarta Utara', regionKey: 'dki_jakarta', province: 'DKI Jakarta', ikk: 1.005, wageIndex: 1.01, materialIndex: 1.0, equipmentIndex: 1.005, ahspSource: 'HSPK DKI Jakarta Utara 2026' },
  // BANTEN
  { id: 'kota-tangerang', city: 'Kota Tangerang', regionKey: 'banten', province: 'Banten', ikk: 0.96, wageIndex: 0.95, materialIndex: 0.965, equipmentIndex: 0.96, ahspSource: 'HSPK Kota Tangerang 2026' },
  { id: 'kota-tangsel', city: 'Kota Tangerang Selatan', regionKey: 'banten', province: 'Banten', ikk: 0.975, wageIndex: 0.97, materialIndex: 0.98, equipmentIndex: 0.97, ahspSource: 'HSPK Kota Tangerang Selatan 2026' },
  { id: 'kota-serang', city: 'Kota Serang', regionKey: 'banten', province: 'Banten', ikk: 0.925, wageIndex: 0.89, materialIndex: 0.94, equipmentIndex: 0.93, ahspSource: 'HSPK Kota Serang / Banten 2026' },
  { id: 'kota-cilegon', city: 'Kota Cilegon', regionKey: 'banten', province: 'Banten', ikk: 0.95, wageIndex: 0.96, materialIndex: 0.945, equipmentIndex: 0.95, ahspSource: 'HSPK Kota Cilegon 2026' },
  // JAWA BARAT
  { id: 'kota-bandung', city: 'Kota Bandung', regionKey: 'jawa_barat', province: 'Jawa Barat', ikk: 0.935, wageIndex: 0.90, materialIndex: 0.945, equipmentIndex: 0.94, ahspSource: 'HSPK Kota Bandung 2026' },
  { id: 'kota-bekasi', city: 'Kota Bekasi', regionKey: 'jawa_barat', province: 'Jawa Barat', ikk: 0.98, wageIndex: 1.01, materialIndex: 0.965, equipmentIndex: 0.97, ahspSource: 'HSPK Kota Bekasi 2026' },
  { id: 'kota-depok', city: 'Kota Depok', regionKey: 'jawa_barat', province: 'Jawa Barat', ikk: 0.965, wageIndex: 0.96, materialIndex: 0.97, equipmentIndex: 0.96, ahspSource: 'HSPK Kota Depok 2026' },
  { id: 'kota-bogor', city: 'Kota Bogor', regionKey: 'jawa_barat', province: 'Jawa Barat', ikk: 0.945, wageIndex: 0.94, materialIndex: 0.95, equipmentIndex: 0.945, ahspSource: 'HSPK Kota Bogor 2026' },
  { id: 'kab-karawang', city: 'Kab. Karawang', regionKey: 'jawa_barat', province: 'Jawa Barat', ikk: 0.955, wageIndex: 0.99, materialIndex: 0.94, equipmentIndex: 0.95, ahspSource: 'HSPK Kab. Karawang 2026' },
  { id: 'kota-cirebon', city: 'Kota Cirebon', regionKey: 'jawa_barat', province: 'Jawa Barat', ikk: 0.89, wageIndex: 0.82, materialIndex: 0.915, equipmentIndex: 0.905, ahspSource: 'HSPK Kota Cirebon 2026' },
  // JAWA TENGAH
  { id: 'kota-semarang', city: 'Kota Semarang', regionKey: 'jawa_tengah', province: 'Jawa Tengah', ikk: 0.895, wageIndex: 0.84, materialIndex: 0.915, equipmentIndex: 0.91, ahspSource: 'HSPK Kota Semarang 2026' },
  { id: 'kota-surakarta', city: 'Kota Surakarta (Solo)', regionKey: 'jawa_tengah', province: 'Jawa Tengah', ikk: 0.875, wageIndex: 0.79, materialIndex: 0.905, equipmentIndex: 0.895, ahspSource: 'HSPK Kota Surakarta 2026' },
  { id: 'kab-banyumas', city: 'Kab. Banyumas (Purwokerto)', regionKey: 'jawa_tengah', province: 'Jawa Tengah', ikk: 0.86, wageIndex: 0.76, materialIndex: 0.895, equipmentIndex: 0.885, ahspSource: 'HSPK Kab. Banyumas 2026' },
  { id: 'kota-magelang', city: 'Kota Magelang', regionKey: 'jawa_tengah', province: 'Jawa Tengah', ikk: 0.865, wageIndex: 0.77, materialIndex: 0.90, equipmentIndex: 0.89, ahspSource: 'HSPK Kota Magelang 2026' },
  { id: 'kota-tegal', city: 'Kota Tegal', regionKey: 'jawa_tengah', province: 'Jawa Tengah', ikk: 0.87, wageIndex: 0.78, materialIndex: 0.905, equipmentIndex: 0.895, ahspSource: 'HSPK Kota Tegal 2026' },
  { id: 'kab-cilacap', city: 'Kab. Cilacap', regionKey: 'jawa_tengah', province: 'Jawa Tengah', ikk: 0.88, wageIndex: 0.80, materialIndex: 0.91, equipmentIndex: 0.90, ahspSource: 'HSPK Kab. Cilacap 2026' },
  // DI YOGYAKARTA
  { id: 'kota-yogyakarta', city: 'Kota Yogyakarta', regionKey: 'di_yogyakarta', province: 'DI Yogyakarta', ikk: 0.885, wageIndex: 0.80, materialIndex: 0.915, equipmentIndex: 0.905, ahspSource: 'SHBJ Kota Yogyakarta 2026' },
  { id: 'kab-sleman', city: 'Kab. Sleman', regionKey: 'di_yogyakarta', province: 'DI Yogyakarta', ikk: 0.878, wageIndex: 0.79, materialIndex: 0.91, equipmentIndex: 0.90, ahspSource: 'SHBJ Kab. Sleman 2026' },
  { id: 'kab-bantul', city: 'Kab. Bantul', regionKey: 'di_yogyakarta', province: 'DI Yogyakarta', ikk: 0.868, wageIndex: 0.775, materialIndex: 0.90, equipmentIndex: 0.89, ahspSource: 'SHBJ Kab. Bantul 2026' },
  // JAWA TIMUR
  { id: 'kota-surabaya', city: 'Kota Surabaya', regionKey: 'jawa_timur', province: 'Jawa Timur', ikk: 0.93, wageIndex: 0.94, materialIndex: 0.925, equipmentIndex: 0.935, ahspSource: 'HSPK Kota Surabaya 2026' },
  { id: 'kab-sidoarjo', city: 'Kab. Sidoarjo', regionKey: 'jawa_timur', province: 'Jawa Timur', ikk: 0.92, wageIndex: 0.925, materialIndex: 0.915, equipmentIndex: 0.925, ahspSource: 'HSPK Kab. Sidoarjo 2026' },
  { id: 'kab-gresik', city: 'Kab. Gresik', regionKey: 'jawa_timur', province: 'Jawa Timur', ikk: 0.915, wageIndex: 0.92, materialIndex: 0.91, equipmentIndex: 0.92, ahspSource: 'HSPK Kab. Gresik 2026' },
  { id: 'kota-malang', city: 'Kota Malang', regionKey: 'jawa_timur', province: 'Jawa Timur', ikk: 0.895, wageIndex: 0.84, materialIndex: 0.915, equipmentIndex: 0.91, ahspSource: 'HSPK Kota Malang 2026' },
  { id: 'kota-kediri', city: 'Kota Kediri', regionKey: 'jawa_timur', province: 'Jawa Timur', ikk: 0.875, wageIndex: 0.80, materialIndex: 0.90, equipmentIndex: 0.895, ahspSource: 'HSPK Kota Kediri 2026' },
  // BALI
  { id: 'kota-denpasar', city: 'Kota Denpasar', regionKey: 'bali', province: 'Bali', ikk: 0.965, wageIndex: 0.88, materialIndex: 0.995, equipmentIndex: 0.98, ahspSource: 'HSPK Kota Denpasar 2026' },
  { id: 'kab-badung', city: 'Kab. Badung', regionKey: 'bali', province: 'Bali', ikk: 0.99, wageIndex: 0.92, materialIndex: 1.02, equipmentIndex: 1.0, ahspSource: 'HSPK Kab. Badung 2026' },
  { id: 'kab-gianyar', city: 'Kab. Gianyar', regionKey: 'bali', province: 'Bali', ikk: 0.955, wageIndex: 0.86, materialIndex: 0.99, equipmentIndex: 0.97, ahspSource: 'HSPK Kab. Gianyar 2026' },
  // SUMATERA
  { id: 'kota-banda-aceh', city: 'Kota Banda Aceh', regionKey: 'aceh', province: 'Aceh', ikk: 0.96, wageIndex: 0.88, materialIndex: 0.99, equipmentIndex: 0.98, ahspSource: 'HSPK Kota Banda Aceh 2026' },
  { id: 'kota-medan', city: 'Kota Medan', regionKey: 'sumatera_utara', province: 'Sumatera Utara', ikk: 0.955, wageIndex: 0.90, materialIndex: 0.975, equipmentIndex: 0.97, ahspSource: 'HSPK Kota Medan 2026' },
  { id: 'kab-deli-serdang', city: 'Kab. Deli Serdang', regionKey: 'sumatera_utara', province: 'Sumatera Utara', ikk: 0.94, wageIndex: 0.88, materialIndex: 0.96, equipmentIndex: 0.955, ahspSource: 'HSPK Kab. Deli Serdang 2026' },
  { id: 'kota-padang', city: 'Kota Padang', regionKey: 'sumatera_barat', province: 'Sumatera Barat', ikk: 0.935, wageIndex: 0.86, materialIndex: 0.965, equipmentIndex: 0.955, ahspSource: 'HSPK Kota Padang 2026' },
  { id: 'kota-pekanbaru', city: 'Kota Pekanbaru', regionKey: 'riau', province: 'Riau', ikk: 0.975, wageIndex: 0.91, materialIndex: 1.0, equipmentIndex: 0.99, ahspSource: 'HSPK Kota Pekanbaru 2026' },
  { id: 'kota-batam', city: 'Kota Batam', regionKey: 'kep_riau', province: 'Kepulauan Riau', ikk: 1.085, wageIndex: 1.04, materialIndex: 1.11, equipmentIndex: 1.09, ahspSource: 'HSPK Kota Batam 2026' },
  { id: 'kota-tanjungpinang', city: 'Kota Tanjungpinang', regionKey: 'kep_riau', province: 'Kepulauan Riau', ikk: 1.055, wageIndex: 0.97, materialIndex: 1.09, equipmentIndex: 1.06, ahspSource: 'HSPK Kota Tanjungpinang 2026' },
  { id: 'kota-jambi', city: 'Kota Jambi', regionKey: 'jambi', province: 'Jambi', ikk: 0.92, wageIndex: 0.86, materialIndex: 0.945, equipmentIndex: 0.935, ahspSource: 'HSPK Kota Jambi 2026' },
  { id: 'kota-palembang', city: 'Kota Palembang', regionKey: 'sumatera_selatan', province: 'Sumatera Selatan', ikk: 0.935, wageIndex: 0.89, materialIndex: 0.955, equipmentIndex: 0.945, ahspSource: 'HSPK Kota Palembang 2026' },
  { id: 'kota-pangkalpinang', city: 'Kota Pangkalpinang', regionKey: 'bangka_belitung', province: 'Kep. Bangka Belitung', ikk: 0.99, wageIndex: 0.93, materialIndex: 1.02, equipmentIndex: 1.0, ahspSource: 'HSPK Kota Pangkalpinang 2026' },
  { id: 'kota-bengkulu', city: 'Kota Bengkulu', regionKey: 'bengkulu', province: 'Bengkulu', ikk: 0.915, wageIndex: 0.83, materialIndex: 0.95, equipmentIndex: 0.935, ahspSource: 'HSPK Kota Bengkulu 2026' },
  { id: 'kota-bandar-lampung', city: 'Kota Bandar Lampung', regionKey: 'lampung', province: 'Lampung', ikk: 0.895, wageIndex: 0.84, materialIndex: 0.92, equipmentIndex: 0.91, ahspSource: 'HSPK Kota Bandar Lampung 2026' },
  // NUSA TENGGARA
  { id: 'kota-mataram', city: 'Kota Mataram', regionKey: 'ntb', province: 'Nusa Tenggara Barat', ikk: 0.94, wageIndex: 0.83, materialIndex: 0.985, equipmentIndex: 0.965, ahspSource: 'HSPK Kota Mataram 2026' },
  { id: 'kab-lombok-barat', city: 'Kab. Lombok Barat', regionKey: 'ntb', province: 'Nusa Tenggara Barat', ikk: 0.95, wageIndex: 0.82, materialIndex: 1.0, equipmentIndex: 0.975, ahspSource: 'HSPK Kab. Lombok Barat 2026' },
  { id: 'kota-kupang', city: 'Kota Kupang', regionKey: 'ntt', province: 'Nusa Tenggara Timur', ikk: 0.985, wageIndex: 0.84, materialIndex: 1.045, equipmentIndex: 1.015, ahspSource: 'HSPK Kota Kupang 2026' },
  { id: 'kab-manggarai-barat', city: 'Kab. Manggarai Barat (Labuan Bajo)', regionKey: 'ntt', province: 'Nusa Tenggara Timur', ikk: 1.06, wageIndex: 0.89, materialIndex: 1.13, equipmentIndex: 1.09, ahspSource: 'HSPK Labuan Bajo / NTT 2026' },
  // KALIMANTAN
  { id: 'kota-pontianak', city: 'Kota Pontianak', regionKey: 'kalimantan_barat', province: 'Kalimantan Barat', ikk: 1.015, wageIndex: 0.90, materialIndex: 1.06, equipmentIndex: 1.04, ahspSource: 'HSPK Kota Pontianak 2026' },
  { id: 'kota-palangka-raya', city: 'Kota Palangka Raya', regionKey: 'kalimantan_tengah', province: 'Kalimantan Tengah', ikk: 1.03, wageIndex: 0.93, materialIndex: 1.07, equipmentIndex: 1.05, ahspSource: 'HSPK Kota Palangka Raya 2026' },
  { id: 'kota-banjarmasin', city: 'Kota Banjarmasin', regionKey: 'kalimantan_selatan', province: 'Kalimantan Selatan', ikk: 0.995, wageIndex: 0.92, materialIndex: 1.03, equipmentIndex: 1.01, ahspSource: 'HSPK Kota Banjarmasin 2026' },
  { id: 'kota-banjarbaru', city: 'Kota Banjarbaru', regionKey: 'kalimantan_selatan', province: 'Kalimantan Selatan', ikk: 1.005, wageIndex: 0.925, materialIndex: 1.04, equipmentIndex: 1.02, ahspSource: 'HSPK Kota Banjarbaru 2026' },
  { id: 'kota-balikpapan', city: 'Kota Balikpapan', regionKey: 'kalimantan_timur', province: 'Kalimantan Timur', ikk: 1.075, wageIndex: 1.02, materialIndex: 1.10, equipmentIndex: 1.08, ahspSource: 'HSPK Kota Balikpapan 2026' },
  { id: 'kota-samarinda', city: 'Kota Samarinda', regionKey: 'kalimantan_timur', province: 'Kalimantan Timur', ikk: 1.06, wageIndex: 0.99, materialIndex: 1.09, equipmentIndex: 1.07, ahspSource: 'HSPK Kota Samarinda 2026' },
  { id: 'ikn-nusantara', city: 'IKN Nusantara (Penajam Paser Utara)', regionKey: 'kalimantan_timur', province: 'Kalimantan Timur', ikk: 1.14, wageIndex: 1.08, materialIndex: 1.17, equipmentIndex: 1.14, ahspSource: 'HSPK Otorita IKN Nusantara 2026' },
  { id: 'kota-tarakan', city: 'Kota Tarakan', regionKey: 'kalimantan_utara', province: 'Kalimantan Utara', ikk: 1.11, wageIndex: 1.03, materialIndex: 1.15, equipmentIndex: 1.12, ahspSource: 'HSPK Kota Tarakan 2026' },
  // SULAWESI
  { id: 'kota-manado', city: 'Kota Manado', regionKey: 'sulawesi_utara', province: 'Sulawesi Utara', ikk: 0.99, wageIndex: 0.95, materialIndex: 1.01, equipmentIndex: 1.0, ahspSource: 'HSPK Kota Manado 2026' },
  { id: 'kota-gorontalo', city: 'Kota Gorontalo', regionKey: 'gorontalo', province: 'Gorontalo', ikk: 0.93, wageIndex: 0.85, materialIndex: 0.965, equipmentIndex: 0.95, ahspSource: 'HSPK Kota Gorontalo 2026' },
  { id: 'kota-palu', city: 'Kota Palu', regionKey: 'sulawesi_tengah', province: 'Sulawesi Tengah', ikk: 0.945, wageIndex: 0.87, materialIndex: 0.98, equipmentIndex: 0.965, ahspSource: 'HSPK Kota Palu 2026' },
  { id: 'kab-mamuju', city: 'Kab. Mamuju', regionKey: 'sulawesi_barat', province: 'Sulawesi Barat', ikk: 0.895, wageIndex: 0.83, materialIndex: 0.93, equipmentIndex: 0.915, ahspSource: 'HSPK Kab. Mamuju 2026' },
  { id: 'kota-makassar', city: 'Kota Makassar', regionKey: 'sulawesi_selatan', province: 'Sulawesi Selatan', ikk: 0.94, wageIndex: 0.91, materialIndex: 0.955, equipmentIndex: 0.95, ahspSource: 'HSPK Kota Makassar 2026' },
  { id: 'kota-kendari', city: 'Kota Kendari', regionKey: 'sulawesi_tenggara', province: 'Sulawesi Tenggara', ikk: 0.96, wageIndex: 0.88, materialIndex: 0.995, equipmentIndex: 0.98, ahspSource: 'HSPK Kota Kendari 2026' },
  // MALUKU & PAPUA
  { id: 'kota-ambon', city: 'Kota Ambon', regionKey: 'maluku', province: 'Maluku', ikk: 1.135, wageIndex: 0.97, materialIndex: 1.21, equipmentIndex: 1.16, ahspSource: 'HSPK Kota Ambon 2026' },
  { id: 'kota-ternate', city: 'Kota Ternate', regionKey: 'maluku_utara', province: 'Maluku Utara', ikk: 1.16, wageIndex: 0.99, materialIndex: 1.24, equipmentIndex: 1.19, ahspSource: 'HSPK Kota Ternate 2026' },
  { id: 'kota-jayapura', city: 'Kota Jayapura', regionKey: 'papua', province: 'Papua', ikk: 1.32, wageIndex: 1.14, materialIndex: 1.40, equipmentIndex: 1.35, ahspSource: 'HSPK Kota Jayapura 2026' },
  { id: 'kab-manokwari', city: 'Kab. Manokwari', regionKey: 'papua_barat', province: 'Papua Barat', ikk: 1.24, wageIndex: 1.07, materialIndex: 1.32, equipmentIndex: 1.27, ahspSource: 'HSPK Kab. Manokwari 2026' },
  { id: 'kota-sorong', city: 'Kota Sorong', regionKey: 'papua_barat_daya', province: 'Papua Barat Daya', ikk: 1.21, wageIndex: 1.05, materialIndex: 1.28, equipmentIndex: 1.24, ahspSource: 'HSPK Kota Sorong 2026' },
  { id: 'kab-merauke', city: 'Kab. Merauke', regionKey: 'papua_selatan', province: 'Papua Selatan', ikk: 1.38, wageIndex: 1.16, materialIndex: 1.48, equipmentIndex: 1.42, ahspSource: 'HSPK Kab. Merauke 2026' },
  { id: 'kab-mimika', city: 'Kab. Mimika (Timika)', regionKey: 'papua_tengah', province: 'Papua Tengah', ikk: 1.54, wageIndex: 1.30, materialIndex: 1.65, equipmentIndex: 1.58, ahspSource: 'HSPK Kab. Mimika / Timika 2026' },
  { id: 'kab-jayawijaya', city: 'Kab. Jayawijaya (Wamena)', regionKey: 'papua_pegunungan', province: 'Papua Pegunungan', ikk: 2.15, wageIndex: 1.55, materialIndex: 2.42, equipmentIndex: 2.25, ahspSource: 'HSPK Kab. Jayawijaya / Wamena 2026' },
];

export function getCitiesForProvince(regionKey: RabRegionKey): RabCityAhspProfile[] {
  const list = INDONESIA_CITY_AHSP_LIST.filter((c) => c.regionKey === regionKey);
  if (list.length > 0) return list;
  const meta = RAB_REGIONS[regionKey];
  return [
    {
      id: `city-${regionKey}`,
      city: meta.label,
      regionKey,
      province: meta.province,
      ikk: meta.ikk,
      wageIndex: Number((0.2 + 0.8 * meta.ikk).toFixed(3)),
      materialIndex: meta.ikk,
      equipmentIndex: meta.ikk,
      ahspSource: meta.hsbgnRef,
    },
  ];
}

export function getCityAhspById(
  cityId: string | undefined,
  fallbackRegion: RabRegionKey
): RabCityAhspProfile {
  if (cityId) {
    const found = INDONESIA_CITY_AHSP_LIST.find((c) => c.id === cityId);
    if (found) return found;
  }
  return getCitiesForProvince(fallbackRegion)[0];
}

/* ============================================================================
   MODUL 1: 8 PROTOTIPE HSB UMUM (TANPA LABEL JUMLAH LANTAI — LANTAI DIATUR DI INPUT)
   ============================================================================ */
export interface HsbCategoryWeight {
  siteWorkPct: number;
  strukturPct: number;
  arsitekturPct: number;
  plumbingPct: number;
  mePct: number;
}

export interface HsbPrototypeItem {
  id: string;
  code: string;
  name: string;
  klasifikasi: 'Gedung Tidak Sederhana' | 'Gedung Sederhana' | 'Hunian / Residensial' | 'Khusus / Green';
  floorsDefault: number;
  defaultAreaM2: number;
  imageUrl: string;
  summary: string;
  baseHsbPerM2: number; // Acuan IKK 1.00 (DKI Jakarta)
  weights: HsbCategoryWeight;
  specHighlight: string;
}

export const HSB_PROTOTYPES: HsbPrototypeItem[] = [
  {
    id: 'hsb-kantor-bertingkat',
    code: 'HSB-GN-01',
    name: 'Gedung Kantor & Perkantoran',
    klasifikasi: 'Gedung Tidak Sederhana',
    floorsDefault: 4,
    defaultAreaM2: 2400,
    imageUrl: rabOfficeTowerImg,
    summary: 'Struktur beton bertulang K-350, fasad kaca Low-E dengan sirip peneduh aluminium, utilitas lift & tata udara VRF.',
    baseHsbPerM2: 9650000,
    weights: { siteWorkPct: 7, strukturPct: 36, arsitekturPct: 31, plumbingPct: 9, mePct: 17 },
    specHighlight: 'SNI 2847 · OTTV ≤ 35 W/m² · BGH Madya',
  },
  {
    id: 'hsb-rs-klinik',
    code: 'HSB-KH-02',
    name: 'Rumah Sakit & Fasilitas Kesehatan',
    klasifikasi: 'Khusus / Green',
    floorsDefault: 3,
    defaultAreaM2: 2000,
    imageUrl: rabHospitalClinicImg,
    summary: 'Tata udara ruang klinis, instalasi gas medis sentral, lantai vinyl antibakteri, genset sinkron & IPAL.',
    baseHsbPerM2: 12450000,
    weights: { siteWorkPct: 6, strukturPct: 31, arsitekturPct: 27, plumbingPct: 13, mePct: 23 },
    specHighlight: 'Permenkes 40/2022 · K3RS & Gas Medis',
  },
  {
    id: 'hsb-sekolah-kampus',
    code: 'HSB-PD-03',
    name: 'Gedung Pendidikan & Kampus Tropis',
    klasifikasi: 'Gedung Sederhana',
    floorsDefault: 3,
    defaultAreaM2: 1600,
    imageUrl: rabSchoolCampusImg,
    summary: 'Koridor berpeneduh silang, roster terakota ventilasi alami, struktur beton K-300, pencahayaan alami sDA > 65%.',
    baseHsbPerM2: 7480000,
    weights: { siteWorkPct: 8, strukturPct: 38, arsitekturPct: 34, plumbingPct: 9, mePct: 11 },
    specHighlight: 'Permen PUPR 8/2023 · Ventilasi Alami',
  },
  {
    id: 'hsb-rumah-tropis',
    code: 'HSB-RN-04',
    name: 'Rumah Tinggal Tropis / Hunian Pribadi',
    klasifikasi: 'Hunian / Residensial',
    floorsDefault: 2,
    defaultAreaM2: 240,
    imageUrl: rabTropicalHouseImg,
    summary: 'Dinding bata ringan AAC, batu alam limestone, kisi kayu tropis, atap tritisan lebar & sumur resapan air hujan.',
    baseHsbPerM2: 8150000,
    weights: { siteWorkPct: 8, strukturPct: 34, arsitekturPct: 39, plumbingPct: 9, mePct: 10 },
    specHighlight: 'SNI 6389 · Material Lokal Tropis',
  },
  {
    id: 'hsb-green-lab',
    code: 'HSB-GB-05',
    name: 'Gedung Laboratorium & Green Building Hub',
    klasifikasi: 'Khusus / Green',
    floorsDefault: 3,
    defaultAreaM2: 1800,
    imageUrl: SHOWCASE_CAMPUS_URL,
    summary: 'Double-skin shading facade, panel surya atap PLTS, sistem BAS pintar & daur ulang greywater.',
    baseHsbPerM2: 11200000,
    weights: { siteWorkPct: 6, strukturPct: 33, arsitekturPct: 30, plumbingPct: 10, mePct: 21 },
    specHighlight: 'Greenship Platinum · Net-Zero Ready',
  },
  {
    id: 'hsb-komersial-retail',
    code: 'HSB-KM-06',
    name: 'Gedung Layanan Publik & Komersial',
    klasifikasi: 'Gedung Sederhana',
    floorsDefault: 2,
    defaultAreaM2: 950,
    imageUrl: RENDER_COMMERCIAL_CAFE_URL,
    summary: 'Bentang kolom lebar, curtain wall kaca Stopray, ruang layanan publik terbuka, AC cassette inverter & hydrant.',
    baseHsbPerM2: 8650000,
    weights: { siteWorkPct: 7, strukturPct: 35, arsitekturPct: 34, plumbingPct: 9, mePct: 15 },
    specHighlight: 'SNI 03-6572 · Aksesibilitas Difabel',
  },
  {
    id: 'hsb-hunian-tipe-b',
    code: 'HSB-RN-07',
    name: 'Rumah Klaster & Hunian Standar',
    klasifikasi: 'Hunian / Residensial',
    floorsDefault: 1,
    defaultAreaM2: 140,
    imageUrl: SHOWCASE_RESIDENCE_URL,
    summary: 'Struktur praktis beton K-250, rangka atap baja ringan SNI, kusen aluminium powder coating & sanitair standar.',
    baseHsbPerM2: 6750000,
    weights: { siteWorkPct: 9, strukturPct: 35, arsitekturPct: 38, plumbingPct: 9, mePct: 9 },
    specHighlight: 'HSBGN Hunian Standar · SNI',
  },
  {
    id: 'hsb-aula-baja',
    code: 'HSB-BJ-08',
    name: 'Gedung Serbaguna / Aula Struktur Baja',
    klasifikasi: 'Gedung Tidak Sederhana',
    floorsDefault: 1,
    defaultAreaM2: 1600,
    imageUrl: CONSTRUCTION_CAMPUS_URL,
    summary: 'Portal baja WF SNI bebas kolom, insulasi atap rockwool akustik, tata suara & tata udara ducting.',
    baseHsbPerM2: 9120000,
    weights: { siteWorkPct: 7, strukturPct: 42, arsitekturPct: 26, plumbingPct: 8, mePct: 17 },
    specHighlight: 'SNI 1729 Baja · Akustik & Ruang Bebas Kolom',
  },
];

/**
 * Menghitung Harga Satuan Bangunan per m² sesuai IKK Provinsi terpilih di seluruh Indonesia
 */
export function getHsbPerM2(
  prototype: HsbPrototypeItem,
  region: RabRegionKey,
  cityProfile?: RabCityAhspProfile
): number {
  const ikk = cityProfile?.ikk ?? RAB_REGIONS[region]?.ikk ?? 1.0;
  return Math.round((prototype.baseHsbPerM2 * ikk) / 10000) * 10000;
}

/* ============================================================================
   MODUL 3: KATALOG HSD (HARGA SATUAN DASAR) NASIONAL & SURVEI REGIONAL
   ============================================================================ */
export type HsdCategory = 'Bahan' | 'Upah' | 'Peralatan';

export interface HsdCatalogItem {
  code: string;
  name: string;
  category: HsdCategory;
  unit: string;
  sniSpec: string;
  imageUrl: string;
  basePrice: number; // Harga acuan nasional IKK 1.00
  vendorChannel: string; // Deskripsi kanal pasokan umum nasional
  notes: string;
}

export const HSD_CATALOG: HsdCatalogItem[] = [
  // UPAH TENAGA KERJA (L)
  {
    code: 'L.01',
    name: 'Pekerja Konstruksi Umum',
    category: 'Upah',
    unit: 'OH',
    sniSpec: 'Permen PUPR 8/2023 · 8 Jam Kerja',
    imageUrl: CONSTRUCTION_RESIDENCE_URL,
    basePrice: 185000,
    vendorChannel: 'Survei UMP/UMK & Asosiasi Kontraktor Daerah',
    notes: 'Termasuk kelengkapan dasar APD K3 proyek gedung.',
  },
  {
    code: 'L.02',
    name: 'Tukang Batu / Kayu / Besi / Cat / MEP',
    category: 'Upah',
    unit: 'OH',
    sniSpec: 'SKK Konstruksi Jenjang 2–3 · 8 Jam',
    imageUrl: CONSTRUCTION_CAMPUS_URL,
    basePrice: 225000,
    vendorChannel: 'Survei Mandiri Tenaga Kerja Terampil Daerah',
    notes: 'Tukang terampil bersertifikat kompetensi kerja (SKK).',
  },
  {
    code: 'L.03',
    name: 'Kepala Tukang Konstruksi Gedung',
    category: 'Upah',
    unit: 'OH',
    sniSpec: 'SKK Konstruksi Jenjang 4 · 8 Jam',
    imageUrl: CONSTRUCTION_BAMBOO_URL,
    basePrice: 255000,
    vendorChannel: 'Standar HSPK Dinas PUPR Provinsi/Kota',
    notes: 'Pengarah teknis mutu pasangan, pembesian, dan finishing.',
  },
  {
    code: 'L.04',
    name: 'Mandor Lapangan',
    category: 'Upah',
    unit: 'OH',
    sniSpec: 'Permen PUPR 8/2023 · Pengawas Regu',
    imageUrl: RENDER_WARM_INTERIOR_URL,
    basePrice: 275000,
    vendorChannel: 'Standar HSPK Dinas PUPR Provinsi/Kota',
    notes: 'Koordinasi harian produktivitas regu & keselamatan kerja.',
  },

  // BAHAN MATERIAL (M)
  {
    code: 'M.01',
    name: 'Semen Portland Komposit (PCC) 50 kg',
    category: 'Bahan',
    unit: 'kg',
    sniSpec: 'SNI 7064:2022 · SIG / Tiga Roda / Conch',
    imageUrl: rabConcreteSteelImg,
    basePrice: 1620,
    vendorChannel: 'Distributor Resmi Semen & Toko Bangunan Utama',
    notes: 'Harga per kg disesuaikan IKK regional (setara 50 kg/zak).',
  },
  {
    code: 'M.02',
    name: 'Pasir Beton / Pasang Lokal Bergradasi',
    category: 'Bahan',
    unit: 'm³',
    sniSpec: 'SNI 03-2834 · Kadar Lumpur < 5%',
    imageUrl: rabConcreteSteelImg,
    basePrice: 385000,
    vendorChannel: 'Quarry & Pemasok Agregat Regional',
    notes: 'Sudah termasuk ongkos angkut truk sampai lokasi proyek.',
  },
  {
    code: 'M.03',
    name: 'Beton Ready Mix K-300 (fc\' 25 MPa) Slump 12±2',
    category: 'Bahan',
    unit: 'm³',
    sniSpec: 'SNI 2847:2019 · Batching Plant FA',
    imageUrl: rabConcreteSteelImg,
    basePrice: 1185000,
    vendorChannel: 'Batching Plant Ready Mix Regional',
    notes: 'Termasuk uji slump & pembuatan benda uji silinder 28 hari.',
  },
  {
    code: 'M.04',
    name: 'Besi Beton Ulir BJTS 420B (SNI Full)',
    category: 'Bahan',
    unit: 'kg',
    sniSpec: 'SNI 2052:2017 · Krakatau / Master Steel',
    imageUrl: rabConcreteSteelImg,
    basePrice: 15800,
    vendorChannel: 'Pusat Distribusi Baja & Besi SNI Regional',
    notes: 'Toleransi diameter sesuai SNI, bersertifikat mill test certificate.',
  },
  {
    code: 'M.05',
    name: 'Bata Ringan AAC Tebal 10 cm (60×20×10)',
    category: 'Bahan',
    unit: 'm³',
    sniSpec: 'SNI 8640:2018 · Hebel / Grand Elephant / Blesscon',
    imageUrl: rabGlassAacImg,
    basePrice: 835000,
    vendorChannel: 'Distributor Bata Ringan AAC Nasional',
    notes: '1 m³ berisi 83 buah bata ringan (efektif ±10 m² dinding).',
  },
  {
    code: 'M.06',
    name: 'Mortar Instan Perekat & Plester (40 kg)',
    category: 'Bahan',
    unit: 'kg',
    sniSpec: 'SNI 6882 · MU-380 / Drymix / Sika',
    imageUrl: rabGlassAacImg,
    basePrice: 3150,
    vendorChannel: 'Depo Material & Distributor Mortar',
    notes: 'Daya rekat tinggi khusus pemasangan bata ringan AAC.',
  },
  {
    code: 'M.07',
    name: 'Homogeneous Tile / Granit 60×60 Polished SNI',
    category: 'Bahan',
    unit: 'm²',
    sniSpec: 'SNI ISO 13006 · Niro / Roman Granit',
    imageUrl: RENDER_WARM_INTERIOR_URL,
    basePrice: 245000,
    vendorChannel: 'Showroom Keramik & Granit Modern',
    notes: 'Permukaan presisi cutting laser, daya serap air < 0.5%.',
  },
  {
    code: 'M.08',
    name: 'Kaca Stopray Low-E 8 mm + Kusen Aluminium 4"',
    category: 'Bahan',
    unit: 'm²',
    sniSpec: 'SNI 15-0047 · Asahimas / AGC Low-E',
    imageUrl: rabGlassAacImg,
    basePrice: 1125000,
    vendorChannel: 'Aplikator Fasad Kaca & Aluminium SNI',
    notes: 'SHGC 0.28–0.35 mendukung pemenuhan OTTV SNI 6389:2020.',
  },
  {
    code: 'M.09',
    name: 'Baja Profil WF / H-Beam SS400 SNI',
    category: 'Bahan',
    unit: 'kg',
    sniSpec: 'SNI 07-7178 · Gunung Garuda / GRP',
    imageUrl: rabGlassAacImg,
    basePrice: 19200,
    vendorChannel: 'Stockist Baja Profil & Struktur Nasional',
    notes: 'Baja struktural mutu BJ 37 / SS400 untuk portal & rangka atap.',
  },
  {
    code: 'M.10',
    name: 'Cat Tembok Eksterior Weatherproof Low-VOC',
    category: 'Bahan',
    unit: 'kg',
    sniSpec: 'SNI 3564 · Dulux Weathershield / Jotashield',
    imageUrl: CONSTRUCTION_RESIDENCE_URL,
    basePrice: 118000,
    vendorChannel: 'Jaringan Studio Cat Resmi Nasional',
    notes: 'Solar reflective index (SRI) tinggi untuk menurunkan absorptansi panas dinding.',
  },
  {
    code: 'M.11',
    name: 'Pipa PVC Kelas AW Ø 4" + Fitting SNI',
    category: 'Bahan',
    unit: 'm\'',
    sniSpec: 'SNI 06-0084 · Rucika / Wavin AW',
    imageUrl: CONSTRUCTION_CAMPUS_URL,
    basePrice: 96000,
    vendorChannel: 'Distributor Perpipaan & Sanitasi Regional',
    notes: 'Tekanan kerja 10 kg/cm² untuk air bersih & saluran air buangan.',
  },
  {
    code: 'M.12',
    name: 'Kabel NYM 3×2.5 mm² & Pipa Conduit Clipsal',
    category: 'Bahan',
    unit: 'm\'',
    sniSpec: 'SNI 04-6629 · Supreme / Kabelmetal',
    imageUrl: RENDER_COMMERCIAL_CAFE_URL,
    basePrice: 26500,
    vendorChannel: 'Distributor Elektrikal & Panel LMK-PLN',
    notes: 'Standar PUIL 2020 lengkap dengan sertifikat LMK-PLN.',
  },

  // PERALATAN (E)
  {
    code: 'E.01',
    name: 'Sewa Concrete Vibrator & Pompa Beton Mini',
    category: 'Peralatan',
    unit: 'jam',
    sniSpec: 'SE DJBK 47/2026 · Kapasitas 25 m³/jam',
    imageUrl: CONSTRUCTION_CAMPUS_URL,
    basePrice: 165000,
    vendorChannel: 'Penyewaan Alat Konstruksi Regional',
    notes: 'Sudah termasuk operator alat dan bahan bakar standar.',
  },
  {
    code: 'E.02',
    name: 'Sewa Scaffolding / Perancah Main Frame Set',
    category: 'Peralatan',
    unit: 'set/hari',
    sniSpec: 'SNI 8958 · Pipa Galvanis Ø 42 mm',
    imageUrl: CONSTRUCTION_RESIDENCE_URL,
    basePrice: 28000,
    vendorChannel: 'Vendor Scaffolding & Perancah K3',
    notes: 'Lengkap dengan cross brace, joint pin, dan catwalk K3.',
  },
];

export function getHsdUnitPrice(
  basePrice: number,
  region: RabRegionKey,
  category?: HsdCategory,
  cityProfile?: RabCityAhspProfile
): number {
  let effectiveMult: number;
  if (cityProfile) {
    effectiveMult =
      category === 'Upah'
        ? cityProfile.wageIndex
        : category === 'Peralatan'
        ? cityProfile.equipmentIndex
        : cityProfile.materialIndex;
  } else {
    const ikk = RAB_REGIONS[region]?.ikk ?? 1.0;
    // Upah & material lokal sedikit berbeda sensitivitasnya terhadap IKK di luar Jawa
    effectiveMult = category === 'Upah' ? 0.2 + 0.8 * ikk : ikk;
  }
  const raw = basePrice * effectiveMult;
  if (raw >= 100000) return Math.round(raw / 1000) * 1000;
  if (raw >= 10000) return Math.round(raw / 100) * 100;
  return Math.round(raw / 10) * 10;
}

export function getHsdVendorInfo(
  item: HsdCatalogItem,
  region: RabRegionKey,
  cityProfile?: RabCityAhspProfile
) {
  const meta = RAB_REGIONS[region];
  return {
    name: item.vendorChannel,
    district: cityProfile
      ? `${cityProfile.city}, ${cityProfile.province}`
      : `${meta.label}, ${meta.province}`,
    surveyDate: meta.surveyPeriod,
  };
}

/* ============================================================================
   STRUKTUR 13 DIVISI PEKERJAAN (WBS RESMI) & 5 SUB-KELOMPOK BETON (DIVISI IV)
   ============================================================================ */
export type RabDivisionId =
  | 'div-1'
  | 'div-2'
  | 'div-3'
  | 'div-4'
  | 'div-5'
  | 'div-6'
  | 'div-7'
  | 'div-8'
  | 'div-9'
  | 'div-10'
  | 'div-11'
  | 'div-12'
  | 'div-13';

export type RabConcreteSubGroup =
  | 'Pelat / Plat'
  | 'Lantai'
  | 'Kolom'
  | 'Balok'
  | 'Tangga';

export interface RabDivisionMeta {
  id: RabDivisionId;
  order: number;
  roman: string;
  shortName: string;
  label: string;
  defaultFloor: string;
}

export const RAB_DIVISIONS: RabDivisionMeta[] = [
  { id: 'div-1', order: 1, roman: 'I', shortName: 'Persiapan', label: 'Divisi I: Pekerjaan Persiapan', defaultFloor: 'Pondasi' },
  { id: 'div-2', order: 2, roman: 'II', shortName: 'Tanah', label: 'Divisi II: Pekerjaan Tanah', defaultFloor: 'Pondasi' },
  { id: 'div-3', order: 3, roman: 'III', shortName: 'Pondasi', label: 'Divisi III: Pekerjaan Pondasi', defaultFloor: 'Pondasi' },
  { id: 'div-4', order: 4, roman: 'IV', shortName: 'Beton', label: 'Divisi IV: Pekerjaan Beton', defaultFloor: 'Lantai 1' },
  { id: 'div-5', order: 5, roman: 'V', shortName: 'Dinding', label: 'Divisi V: Pekerjaan Dinding', defaultFloor: 'Lantai 1' },
  { id: 'div-6', order: 6, roman: 'VI', shortName: 'Atap', label: 'Divisi VI: Pekerjaan Atap', defaultFloor: 'Lantai Atap' },
  { id: 'div-7', order: 7, roman: 'VII', shortName: 'Plafond', label: 'Divisi VII: Pekerjaan Plafond', defaultFloor: 'Lantai 1' },
  { id: 'div-8', order: 8, roman: 'VIII', shortName: 'Plumbing', label: 'Divisi VIII: Pekerjaan Plumbing', defaultFloor: 'Lantai 1' },
  { id: 'div-9', order: 9, roman: 'IX', shortName: 'Elektrikal', label: 'Divisi IX: Pekerjaan Elektrikal', defaultFloor: 'Lantai 1' },
  { id: 'div-10', order: 10, roman: 'X', shortName: 'Pengecatan', label: 'Divisi X: Pekerjaan Pengecatan', defaultFloor: 'Lantai 1' },
  { id: 'div-11', order: 11, roman: 'XI', shortName: 'Fasad', label: 'Divisi XI: Pekerjaan Fasad', defaultFloor: 'Lantai 1' },
  { id: 'div-12', order: 12, roman: 'XII', shortName: 'Halaman', label: 'Divisi XII: Pekerjaan Halaman', defaultFloor: 'Halaman' },
  { id: 'div-13', order: 13, roman: 'XIII', shortName: 'Finishing', label: 'Divisi XIII: Pekerjaan Finishing', defaultFloor: 'Lantai 1' },
];

export const RAB_CONCRETE_SUBGROUPS: { id: RabConcreteSubGroup; code: string; label: string }[] = [
  { id: 'Pelat / Plat', code: 'IV.A', label: 'IV.A. Beton Pelat / Plat Lantai & Dak' },
  { id: 'Lantai', code: 'IV.B', label: 'IV.B. Beton Lantai Kerja & Rabat' },
  { id: 'Kolom', code: 'IV.C', label: 'IV.C. Beton Kolom Struktur & Praktis' },
  { id: 'Balok', code: 'IV.D', label: 'IV.D. Beton Balok Induk, Anak & Ring Balk' },
  { id: 'Tangga', code: 'IV.E', label: 'IV.E. Beton Tangga & Bordes' },
];

export const DEFAULT_RAB_FLOORS: string[] = [
  'Pondasi',
  'Lantai 1',
  'Lantai 2',
  'Lantai Atap',
  'Halaman',
];

export function getDivisionById(id?: string): RabDivisionMeta {
  return RAB_DIVISIONS.find((d) => d.id === id) || RAB_DIVISIONS[0];
}

export function resolveDivisionForItem(params: {
  division?: RabDivisionId;
  category?: string;
  name?: string;
}): RabDivisionMeta {
  if (params.division) {
    const exact = RAB_DIVISIONS.find((d) => d.id === params.division);
    if (exact) return exact;
  }
  const text = `${params.category || ''} ${params.name || ''}`.toLowerCase();
  const byLabel = RAB_DIVISIONS.find(
    (d) =>
      text.includes(d.label.toLowerCase()) ||
      (params.category && params.category.toLowerCase().includes(d.shortName.toLowerCase()))
  );
  if (byLabel) return byLabel;

  if (text.includes('bouwplank') || text.includes('persiapan') || text.includes('k3') || text.includes('direksi')) return RAB_DIVISIONS[0];
  if (text.includes('galian') || text.includes('urugan') || text.includes('tanah')) return RAB_DIVISIONS[1];
  if (text.includes('pondasi') || text.includes('footplat') || text.includes('bore pile') || text.includes('sloof')) return RAB_DIVISIONS[2];
  if (text.includes('beton') || text.includes('besi') || text.includes('bekisting') || text.includes('kolom') || text.includes('balok') || text.includes('pelat') || text.includes('tangga')) return RAB_DIVISIONS[3];
  if (text.includes('dinding') || text.includes('bata') || text.includes('plester') || text.includes('acian')) return RAB_DIVISIONS[4];
  if (text.includes('atap') || text.includes('baja ringan') || text.includes('waterproofing') || text.includes('baja profil')) return RAB_DIVISIONS[5];
  if (text.includes('plafon') || text.includes('gypsum')) return RAB_DIVISIONS[6];
  if (text.includes('pipa') || text.includes('plumbing') || text.includes('sanitasi') || text.includes('kloset') || text.includes('air ')) return RAB_DIVISIONS[7];
  if (text.includes('listrik') || text.includes('lampu') || text.includes('kabel') || text.includes('panel') || text.includes('ac ') || text.includes('elektrikal')) return RAB_DIVISIONS[8];
  if (text.includes('cat ') || text.includes('pengecatan')) return RAB_DIVISIONS[9];
  if (text.includes('fasad') || text.includes('kaca') || text.includes('louver') || text.includes('skylight') || text.includes('glazing') || text.includes('kusen')) return RAB_DIVISIONS[10];
  if (text.includes('paving') || text.includes('halaman') || text.includes('drainase') || text.includes('taman') || text.includes('pagar')) return RAB_DIVISIONS[11];
  return RAB_DIVISIONS[12];
}

export function resolveConcreteSubGroup(params: {
  concreteSubGroup?: RabConcreteSubGroup;
  name?: string;
}): RabConcreteSubGroup {
  if (params.concreteSubGroup) return params.concreteSubGroup;
  const n = (params.name || '').toLowerCase();
  if (n.includes('pelat') || n.includes('plat') || n.includes('dak')) return 'Pelat / Plat';
  if (n.includes('lantai kerja') || n.includes('rabat')) return 'Lantai';
  if (n.includes('balok') || n.includes('ring balk') || n.includes('sloof')) return 'Balok';
  if (n.includes('tangga') || n.includes('bordes')) return 'Tangga';
  return 'Kolom';
}

/* ============================================================================
   MODUL 2: KATALOG HSPK & RINCIAN ANALISA AHSP RESMI 13 DIVISI (PERMEN PUPR 8/2023)
   ============================================================================ */
export type AhspComponentGroup = 'A_TENAGA' | 'B_BAHAN' | 'C_PERALATAN';

export interface AhspComponentLine {
  id: string;
  group: AhspComponentGroup;
  code: string; // L.01, M.01, E.01
  name: string;
  sniSpec: string;
  unit: string;
  coef: number;
  baseUnitPrice: number; // Harga dasar nasional IKK 1.00
}

export interface HspkWorkItem {
  id: string;
  code: string;
  division: RabDivisionId;
  concreteSubGroup?: RabConcreteSubGroup;
  category: string; // Label 13 Divisi (misal: "Divisi IV: Pekerjaan Beton")
  name: string;
  unit: string;
  overheadPct: number; // default 10%
  components: AhspComponentLine[];
}

export const HSPK_ITEMS: HspkWorkItem[] = [
  // =========================================================================
  // DIVISI I: PEKERJAAN PERSIAPAN
  // =========================================================================
  {
    id: 'hspk-01',
    code: 'A.2.2.1.4',
    division: 'div-1',
    category: 'Divisi I: Pekerjaan Persiapan',
    name: 'Pengukuran dan Pemasangan 1 m\' Bouwplank Proyek Gedung',
    unit: 'm\'',
    overheadPct: 10,
    components: [
      { id: 'c1', group: 'A_TENAGA', code: 'L.01', name: 'Pekerja', sniSpec: 'Permen PUPR 8/2023', unit: 'OH', coef: 0.1, baseUnitPrice: 185000 },
      { id: 'c2', group: 'A_TENAGA', code: 'L.02', name: 'Tukang Kayu', sniSpec: 'SKK Jenjang 2', unit: 'OH', coef: 0.1, baseUnitPrice: 225000 },
      { id: 'c3', group: 'A_TENAGA', code: 'L.03', name: 'Kepala Tukang', sniSpec: 'SKK Jenjang 4', unit: 'OH', coef: 0.01, baseUnitPrice: 255000 },
      { id: 'c4', group: 'A_TENAGA', code: 'L.04', name: 'Mandor', sniSpec: 'Pengawas Regu', unit: 'OH', coef: 0.005, baseUnitPrice: 275000 },
      { id: 'c5', group: 'B_BAHAN', code: 'M.21', name: 'Kayu Kaso 5/7 & Papan Bekisting', sniSpec: 'SNI 7973 Kayu Kelas III', unit: 'm³', coef: 0.019, baseUnitPrice: 3450000 },
      { id: 'c6', group: 'B_BAHAN', code: 'M.22', name: 'Paku Biasa 2"–3"', sniSpec: 'SNI 07-0040', unit: 'kg', coef: 0.02, baseUnitPrice: 24000 },
      { id: 'c7', group: 'C_PERALATAN', code: 'E.03', name: 'Alat Ukur Waterpass & Theodolite (Alokasi)', sniSpec: 'Kalibrasi Standar', unit: 'ls', coef: 0.02, baseUnitPrice: 250000 },
    ],
  },
  {
    id: 'hspk-21',
    code: 'A.2.2.1.9',
    division: 'div-1',
    category: 'Divisi I: Pekerjaan Persiapan',
    name: 'Pembersihan Lapangan, Perataan Awal & Kelengkapan K3 Konstruksi (1 m²)',
    unit: 'm²',
    overheadPct: 10,
    components: [
      { id: 'c1', group: 'A_TENAGA', code: 'L.01', name: 'Pekerja', sniSpec: 'Permen PUPR 8/2023', unit: 'OH', coef: 0.1, baseUnitPrice: 185000 },
      { id: 'c2', group: 'A_TENAGA', code: 'L.04', name: 'Mandor / Petugas K3', sniSpec: 'Permen PUPR 10/2021 SMKK', unit: 'OH', coef: 0.05, baseUnitPrice: 275000 },
      { id: 'c3', group: 'B_BAHAN', code: 'M.51', name: 'Alokasi Rambu K3, Pagar Seng & APD Dasar', sniSpec: 'SMKK Permen PUPR 10/2021', unit: 'm²', coef: 1.0, baseUnitPrice: 18500 },
    ],
  },

  // =========================================================================
  // DIVISI II: PEKERJAAN TANAH
  // =========================================================================
  {
    id: 'hspk-02',
    code: 'A.2.3.1.1',
    division: 'div-2',
    category: 'Divisi II: Pekerjaan Tanah',
    name: 'Penggalian 1 m³ Tanah Biasa Sedalam 1 s/d 2 Meter',
    unit: 'm³',
    overheadPct: 10,
    components: [
      { id: 'c1', group: 'A_TENAGA', code: 'L.01', name: 'Pekerja', sniSpec: 'Permen PUPR 8/2023', unit: 'OH', coef: 0.9, baseUnitPrice: 185000 },
      { id: 'c2', group: 'A_TENAGA', code: 'L.04', name: 'Mandor', sniSpec: 'Pengawas Regu', unit: 'OH', coef: 0.045, baseUnitPrice: 275000 },
      { id: 'c3', group: 'C_PERALATAN', code: 'E.04', name: 'Alat Bantu Gali & Dewatering Ringan', sniSpec: 'K3 Galian Tanah', unit: 'ls', coef: 0.05, baseUnitPrice: 140000 },
    ],
  },
  {
    id: 'hspk-03',
    code: 'A.2.3.1.11',
    division: 'div-2',
    category: 'Divisi II: Pekerjaan Tanah',
    name: 'Pengurugan 1 m³ Pasir Urug Bawah Pondasi & Lantai Dipadatkan',
    unit: 'm³',
    overheadPct: 10,
    components: [
      { id: 'c1', group: 'A_TENAGA', code: 'L.01', name: 'Pekerja', sniSpec: 'Permen PUPR 8/2023', unit: 'OH', coef: 0.3, baseUnitPrice: 185000 },
      { id: 'c2', group: 'A_TENAGA', code: 'L.04', name: 'Mandor', sniSpec: 'Pengawas Regu', unit: 'OH', coef: 0.01, baseUnitPrice: 275000 },
      { id: 'c3', group: 'B_BAHAN', code: 'M.02', name: 'Pasir Urug Padat', sniSpec: 'SNI 03-2834', unit: 'm³', coef: 1.2, baseUnitPrice: 340000 },
      { id: 'c4', group: 'C_PERALATAN', code: 'E.05', name: 'Stamper Kuda / Plate Compactor', sniSpec: 'SE DJBK 47/2026', unit: 'jam', coef: 0.25, baseUnitPrice: 85000 },
    ],
  },
  {
    id: 'hspk-22',
    code: 'A.2.3.1.9',
    division: 'div-2',
    category: 'Divisi II: Pekerjaan Tanah',
    name: 'Pengurugan Kembali 1 m³ Galian Tanah & Pemadatan Lapis per Lapis',
    unit: 'm³',
    overheadPct: 10,
    components: [
      { id: 'c1', group: 'A_TENAGA', code: 'L.01', name: 'Pekerja', sniSpec: 'Permen PUPR 8/2023', unit: 'OH', coef: 0.5, baseUnitPrice: 185000 },
      { id: 'c2', group: 'A_TENAGA', code: 'L.04', name: 'Mandor', sniSpec: 'Pengawas Regu', unit: 'OH', coef: 0.05, baseUnitPrice: 275000 },
      { id: 'c3', group: 'C_PERALATAN', code: 'E.05', name: 'Stamper Kuda / Compactor', sniSpec: 'SE DJBK 47/2026', unit: 'jam', coef: 0.3, baseUnitPrice: 85000 },
    ],
  },

  // =========================================================================
  // DIVISI III: PEKERJAAN PONDASI
  // =========================================================================
  {
    id: 'hspk-04',
    code: 'A.3.2.1.2',
    division: 'div-3',
    category: 'Divisi III: Pekerjaan Pondasi',
    name: 'Pemasangan 1 m³ Pondasi Batu Belah Campuran 1SP : 4PP',
    unit: 'm³',
    overheadPct: 10,
    components: [
      { id: 'c1', group: 'A_TENAGA', code: 'L.01', name: 'Pekerja', sniSpec: 'Permen PUPR 8/2023', unit: 'OH', coef: 1.5, baseUnitPrice: 185000 },
      { id: 'c2', group: 'A_TENAGA', code: 'L.02', name: 'Tukang Batu', sniSpec: 'SKK Jenjang 2', unit: 'OH', coef: 0.75, baseUnitPrice: 225000 },
      { id: 'c3', group: 'A_TENAGA', code: 'L.03', name: 'Kepala Tukang', sniSpec: 'SKK Jenjang 4', unit: 'OH', coef: 0.075, baseUnitPrice: 255000 },
      { id: 'c4', group: 'A_TENAGA', code: 'L.04', name: 'Mandor', sniSpec: 'Pengawas Regu', unit: 'OH', coef: 0.075, baseUnitPrice: 275000 },
      { id: 'c5', group: 'B_BAHAN', code: 'M.23', name: 'Batu Belah 15/20 cm', sniSpec: 'SNI 03-0394', unit: 'm³', coef: 1.2, baseUnitPrice: 395000 },
      { id: 'c6', group: 'B_BAHAN', code: 'M.01', name: 'Semen Portland Komposit', sniSpec: 'SNI 7064:2022', unit: 'kg', coef: 163, baseUnitPrice: 1620 },
      { id: 'c7', group: 'B_BAHAN', code: 'M.02', name: 'Pasir Pasang', sniSpec: 'SNI 03-2834', unit: 'm³', coef: 0.52, baseUnitPrice: 385000 },
    ],
  },
  {
    id: 'hspk-23',
    code: 'A.4.1.1.35',
    division: 'div-3',
    category: 'Divisi III: Pekerjaan Pondasi',
    name: 'Pekerjaan 1 m³ Pondasi Footplat / Sloof Beton Bertulang K-300 (150 kg Besi + Bekisting)',
    unit: 'm³',
    overheadPct: 10,
    components: [
      { id: 'c1', group: 'A_TENAGA', code: 'L.01', name: 'Pekerja Struktur', sniSpec: 'Permen PUPR 8/2023', unit: 'OH', coef: 3.8, baseUnitPrice: 185000 },
      { id: 'c2', group: 'A_TENAGA', code: 'L.02', name: 'Tukang Besi & Batu', sniSpec: 'SKK Jenjang 3', unit: 'OH', coef: 2.1, baseUnitPrice: 225000 },
      { id: 'c3', group: 'A_TENAGA', code: 'L.04', name: 'Mandor', sniSpec: 'Pengawas Regu', unit: 'OH', coef: 0.19, baseUnitPrice: 275000 },
      { id: 'c4', group: 'B_BAHAN', code: 'M.03', name: 'Beton Ready Mix K-300', sniSpec: 'SNI 2847:2019', unit: 'm³', coef: 1.03, baseUnitPrice: 1185000 },
      { id: 'c5', group: 'B_BAHAN', code: 'M.04', name: 'Besi Beton Ulir BJTS 420B', sniSpec: 'SNI 2052:2017', unit: 'kg', coef: 155, baseUnitPrice: 15800 },
      { id: 'c6', group: 'B_BAHAN', code: 'M.25', name: 'Bekisting Papan / Phenolic', sniSpec: 'SNI 01-5008', unit: 'm²', coef: 3.2, baseUnitPrice: 145000 },
      { id: 'c7', group: 'C_PERALATAN', code: 'E.01', name: 'Concrete Vibrator', sniSpec: 'SE DJBK 47/2026', unit: 'jam', coef: 0.4, baseUnitPrice: 165000 },
    ],
  },

  // =========================================================================
  // DIVISI IV: PEKERJAAN BETON (5 SUB-KELOMPOK: PELAT, LANTAI, KOLOM, BALOK, TANGGA)
  // =========================================================================
  {
    id: 'hspk-24',
    code: 'A.4.1.1.38',
    division: 'div-4',
    concreteSubGroup: 'Pelat / Plat',
    category: 'Divisi IV: Pekerjaan Beton',
    name: '[Pelat/Plat] Beton Pelat Lantai & Dak K-300 t=12 cm Lengkap Besi 135 kg + Bekisting (1 m³)',
    unit: 'm³',
    overheadPct: 10,
    components: [
      { id: 'c1', group: 'A_TENAGA', code: 'L.01', name: 'Pekerja Struktur', sniSpec: 'Permen PUPR 8/2023', unit: 'OH', coef: 4.1, baseUnitPrice: 185000 },
      { id: 'c2', group: 'A_TENAGA', code: 'L.02', name: 'Tukang Besi & Kayu', sniSpec: 'SKK Jenjang 3', unit: 'OH', coef: 2.4, baseUnitPrice: 225000 },
      { id: 'c3', group: 'A_TENAGA', code: 'L.04', name: 'Mandor', sniSpec: 'Pengawas Regu', unit: 'OH', coef: 0.2, baseUnitPrice: 275000 },
      { id: 'c4', group: 'B_BAHAN', code: 'M.03', name: 'Beton Ready Mix K-300', sniSpec: 'SNI 2847:2019', unit: 'm³', coef: 1.03, baseUnitPrice: 1185000 },
      { id: 'c5', group: 'B_BAHAN', code: 'M.04', name: 'Besi Beton Ulir / Wiremesh M8', sniSpec: 'SNI 2052:2017', unit: 'kg', coef: 138, baseUnitPrice: 15800 },
      { id: 'c6', group: 'B_BAHAN', code: 'M.25', name: 'Bekisting Pelat Phenolic 18 mm', sniSpec: 'SNI 01-5008', unit: 'm²', coef: 8.3, baseUnitPrice: 165000 },
      { id: 'c7', group: 'C_PERALATAN', code: 'E.01', name: 'Pompa Beton & Concrete Vibrator', sniSpec: 'SE DJBK 47/2026', unit: 'jam', coef: 0.55, baseUnitPrice: 165000 },
    ],
  },
  {
    id: 'hspk-25',
    code: 'A.4.1.1.4',
    division: 'div-4',
    concreteSubGroup: 'Lantai',
    category: 'Divisi IV: Pekerjaan Beton',
    name: '[Lantai] Beton Lantai Kerja / Rabat Beton Mutu K-175 Tebal 7–10 cm (1 m³)',
    unit: 'm³',
    overheadPct: 10,
    components: [
      { id: 'c1', group: 'A_TENAGA', code: 'L.01', name: 'Pekerja Cor', sniSpec: 'Permen PUPR 8/2023', unit: 'OH', coef: 1.2, baseUnitPrice: 185000 },
      { id: 'c2', group: 'A_TENAGA', code: 'L.02', name: 'Tukang Batu', sniSpec: 'SKK Jenjang 2', unit: 'OH', coef: 0.25, baseUnitPrice: 225000 },
      { id: 'c3', group: 'A_TENAGA', code: 'L.04', name: 'Mandor', sniSpec: 'Pengawas Regu', unit: 'OH', coef: 0.06, baseUnitPrice: 275000 },
      { id: 'c4', group: 'B_BAHAN', code: 'M.01', name: 'Semen Portland Komposit', sniSpec: 'SNI 7064:2022', unit: 'kg', coef: 276, baseUnitPrice: 1620 },
      { id: 'c5', group: 'B_BAHAN', code: 'M.02', name: 'Pasir Beton', sniSpec: 'SNI 03-2834', unit: 'm³', coef: 0.54, baseUnitPrice: 385000 },
      { id: 'c6', group: 'B_BAHAN', code: 'M.23', name: 'Kerikil / Split 1/2', sniSpec: 'SNI 03-2834', unit: 'm³', coef: 0.78, baseUnitPrice: 410000 },
    ],
  },
  {
    id: 'hspk-05',
    code: 'A.4.1.1.7',
    division: 'div-4',
    concreteSubGroup: 'Kolom',
    category: 'Divisi IV: Pekerjaan Beton',
    name: '[Kolom] Pengecoran 1 m³ Beton Struktur Kolom Mutu K-300 (fc\' 25 MPa) Ready Mix',
    unit: 'm³',
    overheadPct: 10,
    components: [
      { id: 'c1', group: 'A_TENAGA', code: 'L.01', name: 'Pekerja Cor', sniSpec: 'Permen PUPR 8/2023', unit: 'OH', coef: 1.0, baseUnitPrice: 185000 },
      { id: 'c2', group: 'A_TENAGA', code: 'L.02', name: 'Tukang Batu / Finish', sniSpec: 'SKK Jenjang 3', unit: 'OH', coef: 0.25, baseUnitPrice: 225000 },
      { id: 'c3', group: 'A_TENAGA', code: 'L.03', name: 'Kepala Tukang', sniSpec: 'SKK Jenjang 4', unit: 'OH', coef: 0.025, baseUnitPrice: 255000 },
      { id: 'c4', group: 'A_TENAGA', code: 'L.04', name: 'Mandor', sniSpec: 'Pengawas Regu', unit: 'OH', coef: 0.05, baseUnitPrice: 275000 },
      { id: 'c5', group: 'B_BAHAN', code: 'M.03', name: 'Beton Ready Mix K-300 (Waste 3%)', sniSpec: 'SNI 2847:2019', unit: 'm³', coef: 1.03, baseUnitPrice: 1185000 },
      { id: 'c6', group: 'C_PERALATAN', code: 'E.01', name: 'Concrete Vibrator & Pompa Beton', sniSpec: 'SE DJBK 47/2026', unit: 'jam', coef: 0.35, baseUnitPrice: 165000 },
    ],
  },
  {
    id: 'hspk-06',
    code: 'A.4.1.1.17',
    division: 'div-4',
    concreteSubGroup: 'Kolom',
    category: 'Divisi IV: Pekerjaan Beton',
    name: '[Kolom] Pembesian 10 kg Kolom & Struktur dengan Besi Ulir BJTS 420B (SNI)',
    unit: '10 kg',
    overheadPct: 10,
    components: [
      { id: 'c1', group: 'A_TENAGA', code: 'L.01', name: 'Pekerja', sniSpec: 'Permen PUPR 8/2023', unit: 'OH', coef: 0.07, baseUnitPrice: 185000 },
      { id: 'c2', group: 'A_TENAGA', code: 'L.02', name: 'Tukang Besi', sniSpec: 'SKK Jenjang 3', unit: 'OH', coef: 0.07, baseUnitPrice: 225000 },
      { id: 'c3', group: 'A_TENAGA', code: 'L.03', name: 'Kepala Tukang', sniSpec: 'SKK Jenjang 4', unit: 'OH', coef: 0.007, baseUnitPrice: 255000 },
      { id: 'c4', group: 'A_TENAGA', code: 'L.04', name: 'Mandor', sniSpec: 'Pengawas Regu', unit: 'OH', coef: 0.004, baseUnitPrice: 275000 },
      { id: 'c5', group: 'B_BAHAN', code: 'M.04', name: 'Besi Beton Ulir BJTS 420B', sniSpec: 'SNI 2052:2017', unit: 'kg', coef: 10.5, baseUnitPrice: 15800 },
      { id: 'c6', group: 'B_BAHAN', code: 'M.24', name: 'Kawat Bendrat', sniSpec: 'SNI 07-6401', unit: 'kg', coef: 0.15, baseUnitPrice: 24500 },
      { id: 'c7', group: 'C_PERALATAN', code: 'E.06', name: 'Bar Bender & Bar Cutter', sniSpec: 'Alokasi per 10 kg', unit: 'jam', coef: 0.08, baseUnitPrice: 65000 },
    ],
  },
  {
    id: 'hspk-07',
    code: 'A.4.1.1.22',
    division: 'div-4',
    concreteSubGroup: 'Kolom',
    category: 'Divisi IV: Pekerjaan Beton',
    name: '[Kolom] Pemasangan 1 m² Bekisting Kolom Struktur (Phenolic Film 18 mm, 2× Pakai)',
    unit: 'm²',
    overheadPct: 10,
    components: [
      { id: 'c1', group: 'A_TENAGA', code: 'L.01', name: 'Pekerja', sniSpec: 'Permen PUPR 8/2023', unit: 'OH', coef: 0.66, baseUnitPrice: 185000 },
      { id: 'c2', group: 'A_TENAGA', code: 'L.02', name: 'Tukang Kayu', sniSpec: 'SKK Jenjang 3', unit: 'OH', coef: 0.33, baseUnitPrice: 225000 },
      { id: 'c3', group: 'A_TENAGA', code: 'L.03', name: 'Kepala Tukang', sniSpec: 'SKK Jenjang 4', unit: 'OH', coef: 0.033, baseUnitPrice: 255000 },
      { id: 'c4', group: 'A_TENAGA', code: 'L.04', name: 'Mandor', sniSpec: 'Pengawas Regu', unit: 'OH', coef: 0.033, baseUnitPrice: 275000 },
      { id: 'c5', group: 'B_BAHAN', code: 'M.25', name: 'Plywood Phenolic Film 18 mm', sniSpec: 'SNI 01-5008', unit: 'lbr', coef: 0.35, baseUnitPrice: 345000 },
      { id: 'c6', group: 'B_BAHAN', code: 'M.26', name: 'Balok Kayu & Minyak Bekisting', sniSpec: 'SNI 7973', unit: 'ls', coef: 1.0, baseUnitPrice: 42000 },
      { id: 'c7', group: 'C_PERALATAN', code: 'E.02', name: 'Sewa Scaffolding Support', sniSpec: 'SNI 8958', unit: 'set/hr', coef: 1.2, baseUnitPrice: 28000 },
    ],
  },
  {
    id: 'hspk-26',
    code: 'A.4.1.1.37',
    division: 'div-4',
    concreteSubGroup: 'Balok',
    category: 'Divisi IV: Pekerjaan Beton',
    name: '[Balok] Beton Balok Induk, Balok Anak & Ring Balk K-300 Lengkap Besi 180 kg + Bekisting (1 m³)',
    unit: 'm³',
    overheadPct: 10,
    components: [
      { id: 'c1', group: 'A_TENAGA', code: 'L.01', name: 'Pekerja Struktur', sniSpec: 'Permen PUPR 8/2023', unit: 'OH', coef: 4.5, baseUnitPrice: 185000 },
      { id: 'c2', group: 'A_TENAGA', code: 'L.02', name: 'Tukang Besi & Kayu', sniSpec: 'SKK Jenjang 3', unit: 'OH', coef: 2.7, baseUnitPrice: 225000 },
      { id: 'c3', group: 'A_TENAGA', code: 'L.04', name: 'Mandor', sniSpec: 'Pengawas Regu', unit: 'OH', coef: 0.22, baseUnitPrice: 275000 },
      { id: 'c4', group: 'B_BAHAN', code: 'M.03', name: 'Beton Ready Mix K-300', sniSpec: 'SNI 2847:2019', unit: 'm³', coef: 1.03, baseUnitPrice: 1185000 },
      { id: 'c5', group: 'B_BAHAN', code: 'M.04', name: 'Besi Beton Ulir BJTS 420B', sniSpec: 'SNI 2052:2017', unit: 'kg', coef: 185, baseUnitPrice: 15800 },
      { id: 'c6', group: 'B_BAHAN', code: 'M.25', name: 'Bekisting Balok Phenolic 18 mm', sniSpec: 'SNI 01-5008', unit: 'm²', coef: 7.5, baseUnitPrice: 175000 },
      { id: 'c7', group: 'C_PERALATAN', code: 'E.02', name: 'Scaffolding & Concrete Vibrator', sniSpec: 'SNI 8958', unit: 'set/hr', coef: 2.5, baseUnitPrice: 45000 },
    ],
  },
  {
    id: 'hspk-27',
    code: 'A.4.1.1.40',
    division: 'div-4',
    concreteSubGroup: 'Tangga',
    category: 'Divisi IV: Pekerjaan Beton',
    name: '[Tangga] Beton Struktur Tangga & Bordes K-300 Lengkap Besi 165 kg + Bekisting Trap (1 m³)',
    unit: 'm³',
    overheadPct: 10,
    components: [
      { id: 'c1', group: 'A_TENAGA', code: 'L.01', name: 'Pekerja Struktur', sniSpec: 'Permen PUPR 8/2023', unit: 'OH', coef: 4.8, baseUnitPrice: 185000 },
      { id: 'c2', group: 'A_TENAGA', code: 'L.02', name: 'Tukang Kayu & Besi', sniSpec: 'SKK Jenjang 3', unit: 'OH', coef: 3.1, baseUnitPrice: 225000 },
      { id: 'c3', group: 'A_TENAGA', code: 'L.04', name: 'Mandor', sniSpec: 'Pengawas Regu', unit: 'OH', coef: 0.24, baseUnitPrice: 275000 },
      { id: 'c4', group: 'B_BAHAN', code: 'M.03', name: 'Beton Ready Mix K-300', sniSpec: 'SNI 2847:2019', unit: 'm³', coef: 1.04, baseUnitPrice: 1185000 },
      { id: 'c5', group: 'B_BAHAN', code: 'M.04', name: 'Besi Beton Ulir BJTS 420B', sniSpec: 'SNI 2052:2017', unit: 'kg', coef: 170, baseUnitPrice: 15800 },
      { id: 'c6', group: 'B_BAHAN', code: 'M.25', name: 'Bekisting Anak Tangga & Bordes', sniSpec: 'SNI 01-5008', unit: 'm²', coef: 8.5, baseUnitPrice: 185000 },
      { id: 'c7', group: 'C_PERALATAN', code: 'E.01', name: 'Concrete Vibrator & Perancah', sniSpec: 'SE DJBK 47/2026', unit: 'jam', coef: 0.6, baseUnitPrice: 165000 },
    ],
  },

  // =========================================================================
  // DIVISI V: PEKERJAAN DINDING
  // =========================================================================
  {
    id: 'hspk-09',
    code: 'A.4.4.1.24',
    division: 'div-5',
    category: 'Divisi V: Pekerjaan Dinding',
    name: 'Pemasangan 1 m² Dinding Bata Ringan AAC Tebal 10 cm (Mortar Instan)',
    unit: 'm²',
    overheadPct: 10,
    components: [
      { id: 'c1', group: 'A_TENAGA', code: 'L.01', name: 'Pekerja', sniSpec: 'Permen PUPR 8/2023', unit: 'OH', coef: 0.2, baseUnitPrice: 185000 },
      { id: 'c2', group: 'A_TENAGA', code: 'L.02', name: 'Tukang Batu', sniSpec: 'SKK Jenjang 2', unit: 'OH', coef: 0.1, baseUnitPrice: 225000 },
      { id: 'c3', group: 'A_TENAGA', code: 'L.03', name: 'Kepala Tukang', sniSpec: 'SKK Jenjang 4', unit: 'OH', coef: 0.01, baseUnitPrice: 255000 },
      { id: 'c4', group: 'A_TENAGA', code: 'L.04', name: 'Mandor', sniSpec: 'Pengawas Regu', unit: 'OH', coef: 0.01, baseUnitPrice: 275000 },
      { id: 'c5', group: 'B_BAHAN', code: 'M.05', name: 'Bata Ringan AAC 10 cm', sniSpec: 'SNI 8640:2018', unit: 'm³', coef: 0.105, baseUnitPrice: 835000 },
      { id: 'c6', group: 'B_BAHAN', code: 'M.06', name: 'Mortar Perekat Thinbed', sniSpec: 'SNI 6882', unit: 'kg', coef: 4.5, baseUnitPrice: 3150 },
      { id: 'c7', group: 'C_PERALATAN', code: 'E.02', name: 'Scaffolding & Roskam Bergerigi', sniSpec: 'SNI 8958', unit: 'set/hr', coef: 0.2, baseUnitPrice: 28000 },
    ],
  },
  {
    id: 'hspk-10',
    code: 'A.4.4.2.4',
    division: 'div-5',
    category: 'Divisi V: Pekerjaan Dinding',
    name: 'Pemasangan 1 m² Plesteran 1SP : 4PP Tebal 15 mm (Dinding Interior/Eksterior)',
    unit: 'm²',
    overheadPct: 10,
    components: [
      { id: 'c1', group: 'A_TENAGA', code: 'L.01', name: 'Pekerja', sniSpec: 'Permen PUPR 8/2023', unit: 'OH', coef: 0.3, baseUnitPrice: 185000 },
      { id: 'c2', group: 'A_TENAGA', code: 'L.02', name: 'Tukang Batu', sniSpec: 'SKK Jenjang 2', unit: 'OH', coef: 0.15, baseUnitPrice: 225000 },
      { id: 'c3', group: 'A_TENAGA', code: 'L.03', name: 'Kepala Tukang', sniSpec: 'SKK Jenjang 4', unit: 'OH', coef: 0.015, baseUnitPrice: 255000 },
      { id: 'c4', group: 'A_TENAGA', code: 'L.04', name: 'Mandor', sniSpec: 'Pengawas Regu', unit: 'OH', coef: 0.015, baseUnitPrice: 275000 },
      { id: 'c5', group: 'B_BAHAN', code: 'M.01', name: 'Semen Portland Komposit', sniSpec: 'SNI 7064:2022', unit: 'kg', coef: 6.24, baseUnitPrice: 1620 },
      { id: 'c6', group: 'B_BAHAN', code: 'M.02', name: 'Pasir Pasang Ayak', sniSpec: 'SNI 03-2834', unit: 'm³', coef: 0.024, baseUnitPrice: 385000 },
    ],
  },
  {
    id: 'hspk-11',
    code: 'A.4.4.2.27',
    division: 'div-5',
    category: 'Divisi V: Pekerjaan Dinding',
    name: 'Pemasangan 1 m² Acian Permukaan Dinding Semen / Mortar Halus',
    unit: 'm²',
    overheadPct: 10,
    components: [
      { id: 'c1', group: 'A_TENAGA', code: 'L.01', name: 'Pekerja', sniSpec: 'Permen PUPR 8/2023', unit: 'OH', coef: 0.2, baseUnitPrice: 185000 },
      { id: 'c2', group: 'A_TENAGA', code: 'L.02', name: 'Tukang Batu', sniSpec: 'SKK Jenjang 2', unit: 'OH', coef: 0.1, baseUnitPrice: 225000 },
      { id: 'c3', group: 'A_TENAGA', code: 'L.04', name: 'Mandor', sniSpec: 'Pengawas Regu', unit: 'OH', coef: 0.01, baseUnitPrice: 275000 },
      { id: 'c4', group: 'B_BAHAN', code: 'M.01', name: 'Semen Acian / PCC', sniSpec: 'SNI 7064:2022', unit: 'kg', coef: 3.25, baseUnitPrice: 1620 },
    ],
  },
  {
    id: 'hspk-gb-02',
    code: 'GB.OTTV.02',
    division: 'div-5',
    category: 'Divisi V: Pekerjaan Dinding',
    name: 'Pemasangan 1 m² Insulasi Termal Dinding Rockwool 50 mm (D=60 kg/m³) + Panel Penutup',
    unit: 'm²',
    overheadPct: 10,
    components: [
      { id: 'c1', group: 'A_TENAGA', code: 'L.01', name: 'Pekerja', sniSpec: 'Permen PUPR 8/2023', unit: 'OH', coef: 0.22, baseUnitPrice: 185000 },
      { id: 'c2', group: 'A_TENAGA', code: 'L.02', name: 'Tukang Insulasi & Partisi', sniSpec: 'SKK Jenjang 3', unit: 'OH', coef: 0.28, baseUnitPrice: 225000 },
      { id: 'c3', group: 'B_BAHAN', code: 'M.43', name: 'Rockwool Slab 50 mm D60 (k = 0.035 W/mK)', sniSpec: 'ASTM C612 · SNI 6389', unit: 'm²', coef: 1.08, baseUnitPrice: 142000 },
      { id: 'c4', group: 'B_BAHAN', code: 'M.44', name: 'Rangka Furring Galvanis + GRC/Gypsum 9 mm', sniSpec: 'SNI 03-6384', unit: 'm²', coef: 1.05, baseUnitPrice: 138000 },
    ],
  },

  // =========================================================================
  // DIVISI VI: PEKERJAAN ATAP
  // =========================================================================
  {
    id: 'hspk-15',
    code: 'A.4.5.2.32',
    division: 'div-6',
    category: 'Divisi VI: Pekerjaan Atap',
    name: 'Pemasangan 1 m² Rangka Atap Baja Ringan C75.75 + Penutup Metal Insulasi',
    unit: 'm²',
    overheadPct: 10,
    components: [
      { id: 'c1', group: 'A_TENAGA', code: 'L.01', name: 'Pekerja', sniSpec: 'Permen PUPR 8/2023', unit: 'OH', coef: 0.35, baseUnitPrice: 185000 },
      { id: 'c2', group: 'A_TENAGA', code: 'L.02', name: 'Tukang Baja Ringan', sniSpec: 'SKK Jenjang 3', unit: 'OH', coef: 0.45, baseUnitPrice: 225000 },
      { id: 'c3', group: 'A_TENAGA', code: 'L.04', name: 'Mandor', sniSpec: 'Pengawas Regu', unit: 'OH', coef: 0.02, baseUnitPrice: 275000 },
      { id: 'c4', group: 'B_BAHAN', code: 'M.31', name: 'Canal C75.75 + Reng Galvalum SNI', sniSpec: 'SNI 8399:2017', unit: 'm²', coef: 1.0, baseUnitPrice: 195000 },
      { id: 'c5', group: 'B_BAHAN', code: 'M.32', name: 'Atap Metal Berpasir + Aluminium Foil Bubble', sniSpec: 'SNI 4096 · RTTV Ready', unit: 'm²', coef: 1.08, baseUnitPrice: 165000 },
    ],
  },
  {
    id: 'hspk-08',
    code: 'A.4.2.1.1',
    division: 'div-6',
    category: 'Divisi VI: Pekerjaan Atap',
    name: 'Pemasangan 1 kg Struktur Baja Profil WF / H-Beam SS400 (Kuda-Kuda & Portal Atap)',
    unit: 'kg',
    overheadPct: 10,
    components: [
      { id: 'c1', group: 'A_TENAGA', code: 'L.01', name: 'Pekerja Baja', sniSpec: 'Permen PUPR 8/2023', unit: 'OH', coef: 0.06, baseUnitPrice: 185000 },
      { id: 'c2', group: 'A_TENAGA', code: 'L.02', name: 'Tukang Las / Baja', sniSpec: 'SKK Juru Las', unit: 'OH', coef: 0.06, baseUnitPrice: 225000 },
      { id: 'c3', group: 'A_TENAGA', code: 'L.04', name: 'Mandor', sniSpec: 'Pengawas Regu', unit: 'OH', coef: 0.003, baseUnitPrice: 275000 },
      { id: 'c4', group: 'B_BAHAN', code: 'M.09', name: 'Baja Profil WF SS400 SNI', sniSpec: 'SNI 07-7178', unit: 'kg', coef: 1.15, baseUnitPrice: 19200 },
      { id: 'c5', group: 'B_BAHAN', code: 'M.27', name: 'Baut HTB A325 & Kawat Las', sniSpec: 'SNI 1729', unit: 'ls', coef: 1.0, baseUnitPrice: 2600 },
      { id: 'c6', group: 'C_PERALATAN', code: 'E.07', name: 'Mesin Las Inverter & Mobile Crane (Alokasi)', sniSpec: 'SE DJBK 47/2026', unit: 'jam', coef: 0.015, baseUnitPrice: 380000 },
    ],
  },
  {
    id: 'hspk-17',
    code: 'A.4.4.3.60',
    division: 'div-6',
    category: 'Divisi VI: Pekerjaan Atap',
    name: 'Pemasangan 1 m² Waterproofing Membran Bakar / Coating Dak Atap Beton',
    unit: 'm²',
    overheadPct: 10,
    components: [
      { id: 'c1', group: 'A_TENAGA', code: 'L.01', name: 'Pekerja', sniSpec: 'Permen PUPR 8/2023', unit: 'OH', coef: 0.18, baseUnitPrice: 185000 },
      { id: 'c2', group: 'A_TENAGA', code: 'L.02', name: 'Tukang Waterproofing', sniSpec: 'Aplikator Tersertifikasi', unit: 'OH', coef: 0.22, baseUnitPrice: 225000 },
      { id: 'c3', group: 'B_BAHAN', code: 'M.33', name: 'Membran Bitumen 3 mm + Primer', sniSpec: 'ASTM D6164 · Sika/Fosroc', unit: 'm²', coef: 1.12, baseUnitPrice: 148000 },
      { id: 'c4', group: 'C_PERALATAN', code: 'E.08', name: 'Torch Burner & Tabung Gas LPG', sniSpec: 'K3 Panas', unit: 'ls', coef: 1.0, baseUnitPrice: 16000 },
    ],
  },
  {
    id: 'hspk-gb-04',
    code: 'GB.RTTV.01',
    division: 'div-6',
    category: 'Divisi VI: Pekerjaan Atap',
    name: 'Pemasangan 1 m² Insulasi Termal Atap Rockwool Blanket 50 mm + Alumunium Foil Bubble',
    unit: 'm²',
    overheadPct: 10,
    components: [
      { id: 'c1', group: 'A_TENAGA', code: 'L.01', name: 'Pekerja Atap', sniSpec: 'Permen PUPR 8/2023', unit: 'OH', coef: 0.18, baseUnitPrice: 185000 },
      { id: 'c2', group: 'A_TENAGA', code: 'L.02', name: 'Tukang Insulasi Atap', sniSpec: 'SKK Jenjang 3', unit: 'OH', coef: 0.22, baseUnitPrice: 225000 },
      { id: 'c3', group: 'B_BAHAN', code: 'M.47', name: 'Rockwool Blanket 50 mm + Wiremesh Penahan', sniSpec: 'SNI 6389 · Penurun Ur Atap', unit: 'm²', coef: 1.08, baseUnitPrice: 118000 },
      { id: 'c4', group: 'B_BAHAN', code: 'M.48', name: 'Aluminium Foil Woven Bubble Double-Sided + Tape', sniSpec: 'Reflektivitas > 95%', unit: 'm²', coef: 1.1, baseUnitPrice: 52000 },
    ],
  },

  // =========================================================================
  // DIVISI VII: PEKERJAAN PLAFOND
  // =========================================================================
  {
    id: 'hspk-13',
    code: 'A.4.5.1.7',
    division: 'div-7',
    category: 'Divisi VII: Pekerjaan Plafond',
    name: 'Pemasangan 1 m² Plafon Gypsum Board 9 mm + Rangka Hollow Galvanis',
    unit: 'm²',
    overheadPct: 10,
    components: [
      { id: 'c1', group: 'A_TENAGA', code: 'L.01', name: 'Pekerja', sniSpec: 'Permen PUPR 8/2023', unit: 'OH', coef: 0.2, baseUnitPrice: 185000 },
      { id: 'c2', group: 'A_TENAGA', code: 'L.02', name: 'Tukang Plafon', sniSpec: 'SKK Jenjang 2', unit: 'OH', coef: 0.25, baseUnitPrice: 225000 },
      { id: 'c3', group: 'A_TENAGA', code: 'L.04', name: 'Mandor', sniSpec: 'Pengawas Regu', unit: 'OH', coef: 0.01, baseUnitPrice: 275000 },
      { id: 'c4', group: 'B_BAHAN', code: 'M.28', name: 'Gypsum Board 9 mm Jayaboard/Knauf', sniSpec: 'SNI 03-6384', unit: 'lbr', coef: 0.364, baseUnitPrice: 88000 },
      { id: 'c5', group: 'B_BAHAN', code: 'M.29', name: 'Rangka Hollow Galvanis 40/40 & Sekrup', sniSpec: 'SNI 4096', unit: 'm²', coef: 1.0, baseUnitPrice: 54000 },
      { id: 'c6', group: 'C_PERALATAN', code: 'E.02', name: 'Scaffolding Interior', sniSpec: 'SNI 8958', unit: 'set/hr', coef: 0.25, baseUnitPrice: 28000 },
    ],
  },

  // =========================================================================
  // DIVISI VIII: PEKERJAAN PLUMBING
  // =========================================================================
  {
    id: 'hspk-18',
    code: 'A.5.1.1.29',
    division: 'div-8',
    category: 'Divisi VIII: Pekerjaan Plumbing',
    name: 'Pemasangan 1 m\' Pipa PVC Kelas AW Ø 4" Air Buangan + Klem & Fitting',
    unit: 'm\'',
    overheadPct: 10,
    components: [
      { id: 'c1', group: 'A_TENAGA', code: 'L.01', name: 'Pekerja', sniSpec: 'Permen PUPR 8/2023', unit: 'OH', coef: 0.081, baseUnitPrice: 185000 },
      { id: 'c2', group: 'A_TENAGA', code: 'L.02', name: 'Tukang Pipa', sniSpec: 'SKK Plumbing', unit: 'OH', coef: 0.135, baseUnitPrice: 225000 },
      { id: 'c3', group: 'A_TENAGA', code: 'L.04', name: 'Mandor', sniSpec: 'Pengawas Regu', unit: 'OH', coef: 0.005, baseUnitPrice: 275000 },
      { id: 'c4', group: 'B_BAHAN', code: 'M.11', name: 'Pipa PVC AW Ø 4" + 35% Fitting', sniSpec: 'SNI 06-0084', unit: 'm\'', coef: 1.2, baseUnitPrice: 96000 },
    ],
  },
  {
    id: 'hspk-28',
    code: 'A.5.1.1.1',
    division: 'div-8',
    category: 'Divisi VIII: Pekerjaan Plumbing',
    name: 'Pemasangan 1 Unit Kloset Duduk Monoblok Dual-Flush Hemat Air + Jet Shower',
    unit: 'unit',
    overheadPct: 10,
    components: [
      { id: 'c1', group: 'A_TENAGA', code: 'L.01', name: 'Pekerja Plumbing', sniSpec: 'Permen PUPR 8/2023', unit: 'OH', coef: 1.5, baseUnitPrice: 185000 },
      { id: 'c2', group: 'A_TENAGA', code: 'L.02', name: 'Tukang Pipa / Sanitair', sniSpec: 'SKK Plumbing', unit: 'OH', coef: 1.1, baseUnitPrice: 225000 },
      { id: 'c3', group: 'B_BAHAN', code: 'M.52', name: 'Kloset Duduk Dual-Flush 3/4.5L SNI (Toto/American Std)', sniSpec: 'SNI 03-0797 · Water Saving', unit: 'unit', coef: 1.0, baseUnitPrice: 2450000 },
      { id: 'c4', group: 'B_BAHAN', code: 'M.53', name: 'Stop Kran, Flexible Hose, Sealant & Jet Washer', sniSpec: 'SNI 06-0084', unit: 'set', coef: 1.0, baseUnitPrice: 365000 },
    ],
  },

  // =========================================================================
  // DIVISI IX: PEKERJAAN ELEKTRIKAL
  // =========================================================================
  {
    id: 'hspk-19',
    code: 'A.8.4.6.1',
    division: 'div-9',
    category: 'Divisi IX: Pekerjaan Elektrikal',
    name: 'Pemasangan 1 Titik Instalasi Penerangan LED & Stop Kontak (Kabel NYM 3×2.5)',
    unit: 'titik',
    overheadPct: 10,
    components: [
      { id: 'c1', group: 'A_TENAGA', code: 'L.01', name: 'Pekerja Listrik', sniSpec: 'Permen PUPR 8/2023', unit: 'OH', coef: 0.25, baseUnitPrice: 185000 },
      { id: 'c2', group: 'A_TENAGA', code: 'L.02', name: 'Tukang Listrik', sniSpec: 'SKK Instalasi PUIL 2020', unit: 'OH', coef: 0.35, baseUnitPrice: 225000 },
      { id: 'c3', group: 'B_BAHAN', code: 'M.12', name: 'Kabel NYM 3×2.5 + Conduit Clipsal (12 m\')', sniSpec: 'SNI 04-6629 · LMK', unit: 'm\'', coef: 12.0, baseUnitPrice: 26500 },
      { id: 'c4', group: 'B_BAHAN', code: 'M.34', name: 'Inbow Doos, T-Doos & Klem', sniSpec: 'SNI IEC 60670', unit: 'set', coef: 1.0, baseUnitPrice: 42000 },
    ],
  },
  {
    id: 'hspk-20',
    code: 'A.8.5.2.4',
    division: 'div-9',
    category: 'Divisi IX: Pekerjaan Elektrikal',
    name: 'Pengadaan & Pemasangan 1 Unit AC Split Wall Inverter 2 PK (COP ≥ 4.2 + Pipa Tembaga)',
    unit: 'unit',
    overheadPct: 10,
    components: [
      { id: 'c1', group: 'A_TENAGA', code: 'L.01', name: 'Pembantu Teknisi HVAC', sniSpec: 'Permen PUPR 8/2023', unit: 'OH', coef: 0.5, baseUnitPrice: 185000 },
      { id: 'c2', group: 'A_TENAGA', code: 'L.02', name: 'Teknisi Tata Udara', sniSpec: 'SKK Tata Udara', unit: 'OH', coef: 0.75, baseUnitPrice: 225000 },
      { id: 'c3', group: 'B_BAHAN', code: 'M.35', name: 'Unit AC Inverter 2 PK R32 Hemat Energi', sniSpec: 'SNI 04-6292 · Bintang 5', unit: 'unit', coef: 1.0, baseUnitPrice: 8950000 },
      { id: 'c4', group: 'B_BAHAN', code: 'M.36', name: 'Pipa Refrigerant Tembaga 5 m + Bracket + Drain', sniSpec: 'ASTM B280', unit: 'set', coef: 1.0, baseUnitPrice: 785000 },
      { id: 'c5', group: 'C_PERALATAN', code: 'E.09', name: 'Vacuum Pump & Manifold Gauge Test', sniSpec: 'Commissioning HVAC', unit: 'ls', coef: 1.0, baseUnitPrice: 125000 },
    ],
  },
  {
    id: 'hspk-29',
    code: 'A.8.4.6.12',
    division: 'div-9',
    category: 'Divisi IX: Pekerjaan Elektrikal',
    name: 'Pengadaan & Pemasangan 1 Unit Panel Distribusi MCB / SDP 12 Group + Grounding',
    unit: 'unit',
    overheadPct: 10,
    components: [
      { id: 'c1', group: 'A_TENAGA', code: 'L.01', name: 'Pekerja Listrik', sniSpec: 'Permen PUPR 8/2023', unit: 'OH', coef: 0.8, baseUnitPrice: 185000 },
      { id: 'c2', group: 'A_TENAGA', code: 'L.02', name: 'Teknisi Panel Listrik', sniSpec: 'SKK PUIL 2020', unit: 'OH', coef: 1.2, baseUnitPrice: 225000 },
      { id: 'c3', group: 'B_BAHAN', code: 'M.54', name: 'Box Panel Powder Coated + MCCB/MCB Schneider 12 Grp', sniSpec: 'SNI IEC 61439', unit: 'unit', coef: 1.0, baseUnitPrice: 3650000 },
      { id: 'c4', group: 'B_BAHAN', code: 'M.55', name: 'Kabel BC 16 mm² & Rod Grounding Tembaga (< 2 Ohm)', sniSpec: 'PUIL 2020', unit: 'set', coef: 1.0, baseUnitPrice: 685000 },
    ],
  },

  // =========================================================================
  // DIVISI X: PEKERJAAN PENGECATAN
  // =========================================================================
  {
    id: 'hspk-16',
    code: 'A.4.7.1.10',
    division: 'div-10',
    category: 'Divisi X: Pekerjaan Pengecatan',
    name: 'Pengecatan 1 m² Dinding Eksterior Weatherproof Low-VOC (1 Plamir, 1 Primer, 2 Finish)',
    unit: 'm²',
    overheadPct: 10,
    components: [
      { id: 'c1', group: 'A_TENAGA', code: 'L.01', name: 'Pekerja', sniSpec: 'Permen PUPR 8/2023', unit: 'OH', coef: 0.028, baseUnitPrice: 185000 },
      { id: 'c2', group: 'A_TENAGA', code: 'L.02', name: 'Tukang Cat', sniSpec: 'SKK Jenjang 2', unit: 'OH', coef: 0.075, baseUnitPrice: 225000 },
      { id: 'c3', group: 'A_TENAGA', code: 'L.04', name: 'Mandor', sniSpec: 'Pengawas Regu', unit: 'OH', coef: 0.005, baseUnitPrice: 275000 },
      { id: 'c4', group: 'B_BAHAN', code: 'M.10', name: 'Cat Eksterior Weatherproof & Alkali Sealer', sniSpec: 'SNI 3564 · SRI Tinggi', unit: 'kg', coef: 0.38, baseUnitPrice: 118000 },
      { id: 'c5', group: 'C_PERALATAN', code: 'E.02', name: 'Scaffolding & Roller Cat', sniSpec: 'K3 Fasad', unit: 'set/hr', coef: 0.15, baseUnitPrice: 28000 },
    ],
  },
  {
    id: 'hspk-30',
    code: 'A.4.7.1.11',
    division: 'div-10',
    category: 'Divisi X: Pekerjaan Pengecatan',
    name: 'Pengecatan 1 m² Dinding Interior & Plafond Cat Emulsion Low-VOC (1 Sealer, 2 Lapis)',
    unit: 'm²',
    overheadPct: 10,
    components: [
      { id: 'c1', group: 'A_TENAGA', code: 'L.01', name: 'Pekerja', sniSpec: 'Permen PUPR 8/2023', unit: 'OH', coef: 0.02, baseUnitPrice: 185000 },
      { id: 'c2', group: 'A_TENAGA', code: 'L.02', name: 'Tukang Cat', sniSpec: 'SKK Jenjang 2', unit: 'OH', coef: 0.063, baseUnitPrice: 225000 },
      { id: 'c3', group: 'A_TENAGA', code: 'L.04', name: 'Mandor', sniSpec: 'Pengawas Regu', unit: 'OH', coef: 0.003, baseUnitPrice: 275000 },
      { id: 'c4', group: 'B_BAHAN', code: 'M.56', name: 'Cat Interior Emulsion Low-VOC + Wall Sealer', sniSpec: 'SNI 3564 · Green Label', unit: 'kg', coef: 0.36, baseUnitPrice: 78000 },
    ],
  },

  // =========================================================================
  // DIVISI XI: PEKERJAAN FASAD
  // =========================================================================
  {
    id: 'hspk-14',
    code: 'A.4.6.2.15',
    division: 'div-11',
    category: 'Divisi XI: Pekerjaan Fasad',
    name: 'Pemasangan 1 m² Fasad Kaca Stopray Low-E 8 mm & Kusen Aluminium 4"',
    unit: 'm²',
    overheadPct: 10,
    components: [
      { id: 'c1', group: 'A_TENAGA', code: 'L.01', name: 'Pekerja', sniSpec: 'Permen PUPR 8/2023', unit: 'OH', coef: 0.25, baseUnitPrice: 185000 },
      { id: 'c2', group: 'A_TENAGA', code: 'L.02', name: 'Tukang Aluminium & Kaca', sniSpec: 'SKK Jenjang 3', unit: 'OH', coef: 0.45, baseUnitPrice: 225000 },
      { id: 'c3', group: 'A_TENAGA', code: 'L.03', name: 'Kepala Tukang', sniSpec: 'SKK Jenjang 4', unit: 'OH', coef: 0.045, baseUnitPrice: 255000 },
      { id: 'c4', group: 'A_TENAGA', code: 'L.04', name: 'Mandor', sniSpec: 'Pengawas Regu', unit: 'OH', coef: 0.02, baseUnitPrice: 275000 },
      { id: 'c5', group: 'B_BAHAN', code: 'M.08', name: 'Kaca Low-E 8 mm + Profil Aluminium 4"', sniSpec: 'SNI 15-0047 · SHGC 0.30', unit: 'm²', coef: 1.05, baseUnitPrice: 1125000 },
      { id: 'c6', group: 'B_BAHAN', code: 'M.30', name: 'Sealant Netral Weatherproof & EPDM', sniSpec: 'ASTM C920', unit: 'tube', coef: 0.45, baseUnitPrice: 72000 },
      { id: 'c7', group: 'C_PERALATAN', code: 'E.02', name: 'Scaffolding Eksterior & Suction Lifter', sniSpec: 'K3 Ketinggian', unit: 'set/hr', coef: 0.4, baseUnitPrice: 28000 },
    ],
  },
  {
    id: 'hspk-gb-01',
    code: 'GB.OTTV.01',
    division: 'div-11',
    category: 'Divisi XI: Pekerjaan Fasad',
    name: 'Pemasangan 1 m² Sirip Peneduh / Secondary Skin Louver Aluminium Anodized (SCeff OTTV)',
    unit: 'm²',
    overheadPct: 10,
    components: [
      { id: 'c1', group: 'A_TENAGA', code: 'L.01', name: 'Pekerja Fasad', sniSpec: 'Permen PUPR 8/2023', unit: 'OH', coef: 0.3, baseUnitPrice: 185000 },
      { id: 'c2', group: 'A_TENAGA', code: 'L.02', name: 'Tukang Aluminium & Fasad', sniSpec: 'SKK Jenjang 3', unit: 'OH', coef: 0.45, baseUnitPrice: 225000 },
      { id: 'c3', group: 'A_TENAGA', code: 'L.04', name: 'Mandor K3 Ketinggian', sniSpec: 'Pengawas Regu', unit: 'OH', coef: 0.03, baseUnitPrice: 275000 },
      { id: 'c4', group: 'B_BAHAN', code: 'M.41', name: 'Profil Louver Aluminium Extruded 100×30 Powder Coat', sniSpec: 'SNI 07-0603 · Anti-Korosi', unit: 'm²', coef: 1.05, baseUnitPrice: 685000 },
      { id: 'c5', group: 'B_BAHAN', code: 'M.42', name: 'Bracket Baja Galvanis + Dynabolt Stainless 304', sniSpec: 'ASTM A123', unit: 'set', coef: 1.0, baseUnitPrice: 125000 },
      { id: 'c6', group: 'C_PERALATAN', code: 'E.02', name: 'Scaffolding Eksterior / Gondola K3', sniSpec: 'SNI 8958', unit: 'set/hr', coef: 0.45, baseUnitPrice: 28000 },
    ],
  },
  {
    id: 'hspk-gb-03',
    code: 'GB.OTTV.03',
    division: 'div-11',
    category: 'Divisi XI: Pekerjaan Fasad',
    name: 'Pemasangan 1 m² Fasad Double Glazing IGU Low-E 6+12A+6 mm + Kusen Thermal Break',
    unit: 'm²',
    overheadPct: 10,
    components: [
      { id: 'c1', group: 'A_TENAGA', code: 'L.01', name: 'Pekerja Fasad', sniSpec: 'Permen PUPR 8/2023', unit: 'OH', coef: 0.35, baseUnitPrice: 185000 },
      { id: 'c2', group: 'A_TENAGA', code: 'L.02', name: 'Tukang Curtain Wall & Kaca', sniSpec: 'SKK Jenjang 4', unit: 'OH', coef: 0.55, baseUnitPrice: 225000 },
      { id: 'c3', group: 'A_TENAGA', code: 'L.04', name: 'Mandor Fasad', sniSpec: 'Pengawas Regu', unit: 'OH', coef: 0.03, baseUnitPrice: 275000 },
      { id: 'c4', group: 'B_BAHAN', code: 'M.45', name: 'IGU Double Glazing Low-E (U ≤ 1.8 W/m²K · SHGC ≤ 0.28)', sniSpec: 'SNI 15-0047 · Asahimas/AGC', unit: 'm²', coef: 1.05, baseUnitPrice: 1685000 },
      { id: 'c5', group: 'B_BAHAN', code: 'M.46', name: 'Kusen Aluminium Thermal Break + Structural Sealant', sniSpec: 'ASTM C1184', unit: 'm²', coef: 1.0, baseUnitPrice: 385000 },
      { id: 'c6', group: 'C_PERALATAN', code: 'E.02', name: 'Scaffolding / Glass Vacuum Lifter K3', sniSpec: 'K3 Ketinggian', unit: 'set/hr', coef: 0.5, baseUnitPrice: 28000 },
    ],
  },
  {
    id: 'hspk-gb-05',
    code: 'GB.RTTV.02',
    division: 'div-11',
    category: 'Divisi XI: Pekerjaan Fasad',
    name: 'Pemasangan 1 m² Skylight Kaca Tempered Laminated Low-E 10 mm + Rangka Aluminium',
    unit: 'm²',
    overheadPct: 10,
    components: [
      { id: 'c1', group: 'A_TENAGA', code: 'L.01', name: 'Pekerja', sniSpec: 'Permen PUPR 8/2023', unit: 'OH', coef: 0.4, baseUnitPrice: 185000 },
      { id: 'c2', group: 'A_TENAGA', code: 'L.02', name: 'Tukang Kaca & Baja', sniSpec: 'SKK Jenjang 4', unit: 'OH', coef: 0.65, baseUnitPrice: 225000 },
      { id: 'c3', group: 'A_TENAGA', code: 'L.04', name: 'Mandor', sniSpec: 'Pengawas Regu', unit: 'OH', coef: 0.04, baseUnitPrice: 275000 },
      { id: 'c4', group: 'B_BAHAN', code: 'M.49', name: 'Kaca Tempered Laminated Low-E 5+5 mm PVB (SC ≤ 0.40)', sniSpec: 'SNI 15-0047 · Safety Roof', unit: 'm²', coef: 1.06, baseUnitPrice: 1920000 },
      { id: 'c5', group: 'B_BAHAN', code: 'M.50', name: 'Rangka Mullion Aluminium Skylight + Flashing Waterproof', sniSpec: 'ASTM C920', unit: 'm²', coef: 1.0, baseUnitPrice: 540000 },
      { id: 'c6', group: 'C_PERALATAN', code: 'E.02', name: 'Scaffolding Atap & Alat Angkat Kaca', sniSpec: 'K3 Ketinggian', unit: 'set/hr', coef: 0.6, baseUnitPrice: 28000 },
    ],
  },

  // =========================================================================
  // DIVISI XII: PEKERJAAN HALAMAN
  // =========================================================================
  {
    id: 'hspk-31',
    code: 'A.4.4.3.65',
    division: 'div-12',
    category: 'Divisi XII: Pekerjaan Halaman',
    name: 'Pemasangan 1 m² Perkerasan Paving Block K-300 Tebal 8 cm + Pasir Bedding',
    unit: 'm²',
    overheadPct: 10,
    components: [
      { id: 'c1', group: 'A_TENAGA', code: 'L.01', name: 'Pekerja', sniSpec: 'Permen PUPR 8/2023', unit: 'OH', coef: 0.25, baseUnitPrice: 185000 },
      { id: 'c2', group: 'A_TENAGA', code: 'L.02', name: 'Tukang Batu / Paving', sniSpec: 'SKK Jenjang 2', unit: 'OH', coef: 0.25, baseUnitPrice: 225000 },
      { id: 'c3', group: 'A_TENAGA', code: 'L.04', name: 'Mandor', sniSpec: 'Pengawas Regu', unit: 'OH', coef: 0.015, baseUnitPrice: 275000 },
      { id: 'c4', group: 'B_BAHAN', code: 'M.57', name: 'Paving Block K-300 t=8 cm (Porous / Bata)', sniSpec: 'SNI 03-0691 · Serapan Air', unit: 'm²', coef: 1.03, baseUnitPrice: 145000 },
      { id: 'c5', group: 'B_BAHAN', code: 'M.02', name: 'Pasir Bedding & Abu Batu', sniSpec: 'SNI 03-2834', unit: 'm³', coef: 0.07, baseUnitPrice: 385000 },
      { id: 'c6', group: 'C_PERALATAN', code: 'E.05', name: 'Plate Compactor / Stamper Kodok', sniSpec: 'SE DJBK 47/2026', unit: 'jam', coef: 0.12, baseUnitPrice: 85000 },
    ],
  },
  {
    id: 'hspk-32',
    code: 'A.4.4.3.70',
    division: 'div-12',
    category: 'Divisi XII: Pekerjaan Halaman',
    name: 'Pekerjaan 1 m\' Saluran Drainase Keliling U-Ditch 30×30 cm + Penutup Grill',
    unit: 'm\'',
    overheadPct: 10,
    components: [
      { id: 'c1', group: 'A_TENAGA', code: 'L.01', name: 'Pekerja', sniSpec: 'Permen PUPR 8/2023', unit: 'OH', coef: 0.45, baseUnitPrice: 185000 },
      { id: 'c2', group: 'A_TENAGA', code: 'L.02', name: 'Tukang Batu', sniSpec: 'SKK Jenjang 2', unit: 'OH', coef: 0.25, baseUnitPrice: 225000 },
      { id: 'c3', group: 'B_BAHAN', code: 'M.58', name: 'Saluran Precast U-Ditch 30×30 + Cover K-350', sniSpec: 'SNI Precast Beton', unit: 'm\'', coef: 1.02, baseUnitPrice: 425000 },
      { id: 'c4', group: 'B_BAHAN', code: 'M.02', name: 'Pasir Urug & Mortar Joint', sniSpec: 'SNI 03-2834', unit: 'ls', coef: 1.0, baseUnitPrice: 48000 },
    ],
  },

  // =========================================================================
  // DIVISI XIII: PEKERJAAN FINISHING
  // =========================================================================
  {
    id: 'hspk-12',
    code: 'A.4.4.3.36',
    division: 'div-13',
    category: 'Divisi XIII: Pekerjaan Finishing',
    name: 'Pemasangan 1 m² Lantai Homogeneous Tile / Granit 60×60 cm',
    unit: 'm²',
    overheadPct: 10,
    components: [
      { id: 'c1', group: 'A_TENAGA', code: 'L.01', name: 'Pekerja', sniSpec: 'Permen PUPR 8/2023', unit: 'OH', coef: 0.7, baseUnitPrice: 185000 },
      { id: 'c2', group: 'A_TENAGA', code: 'L.02', name: 'Tukang Batu / Keramik', sniSpec: 'SKK Jenjang 3', unit: 'OH', coef: 0.35, baseUnitPrice: 225000 },
      { id: 'c3', group: 'A_TENAGA', code: 'L.03', name: 'Kepala Tukang', sniSpec: 'SKK Jenjang 4', unit: 'OH', coef: 0.035, baseUnitPrice: 255000 },
      { id: 'c4', group: 'A_TENAGA', code: 'L.04', name: 'Mandor', sniSpec: 'Pengawas Regu', unit: 'OH', coef: 0.035, baseUnitPrice: 275000 },
      { id: 'c5', group: 'B_BAHAN', code: 'M.07', name: 'Homogeneous Tile 60×60 SNI', sniSpec: 'SNI ISO 13006', unit: 'm²', coef: 1.05, baseUnitPrice: 245000 },
      { id: 'c6', group: 'B_BAHAN', code: 'M.06', name: 'Tile Adhesive & Nat Fleksibel', sniSpec: 'SNI 6882', unit: 'kg', coef: 6.5, baseUnitPrice: 3150 },
    ],
  },
  {
    id: 'hspk-33',
    code: 'A.4.6.2.21',
    division: 'div-13',
    category: 'Divisi XIII: Pekerjaan Finishing',
    name: 'Pengadaan & Pemasangan 1 Unit Pintu Kayu Engineering + Kusen + Handle Kunci Stainless',
    unit: 'unit',
    overheadPct: 10,
    components: [
      { id: 'c1', group: 'A_TENAGA', code: 'L.01', name: 'Pekerja', sniSpec: 'Permen PUPR 8/2023', unit: 'OH', coef: 0.6, baseUnitPrice: 185000 },
      { id: 'c2', group: 'A_TENAGA', code: 'L.02', name: 'Tukang Kayu / Finishing', sniSpec: 'SKK Jenjang 3', unit: 'OH', coef: 1.2, baseUnitPrice: 225000 },
      { id: 'c3', group: 'B_BAHAN', code: 'M.59', name: 'Daun Pintu Engineering HPL + Kusen Finish', sniSpec: 'SNI Kayu Olahan', unit: 'unit', coef: 1.0, baseUnitPrice: 2350000 },
      { id: 'c4', group: 'B_BAHAN', code: 'M.60', name: 'Engsel Stainless 4" (3 bh) + Lockcase & Handle', sniSpec: 'SUS 304 Dekkson/Kend', unit: 'set', coef: 1.0, baseUnitPrice: 485000 },
    ],
  },
];

export function getAhspComponentPrice(
  comp: AhspComponentLine,
  region: RabRegionKey,
  cityProfile?: RabCityAhspProfile
): number {
  const cat: HsdCategory =
    comp.group === 'A_TENAGA' ? 'Upah' : comp.group === 'B_BAHAN' ? 'Bahan' : 'Peralatan';
  return getHsdUnitPrice(comp.baseUnitPrice, region, cat, cityProfile);
}

export interface AhspComputedBreakdown {
  subtotalTenaga: number;
  subtotalBahan: number;
  subtotalPeralatan: number;
  jumlahABC: number;
  overheadProfit: number;
  hargaSatuanPekerjaan: number;
}

export function computeAhspBreakdown(
  item: HspkWorkItem,
  region: RabRegionKey,
  coefOverrides?: Record<string, number>,
  cityProfile?: RabCityAhspProfile,
  overheadPctOverride?: number
): AhspComputedBreakdown {
  let a = 0;
  let b = 0;
  let c = 0;
  for (const comp of item.components) {
    const key = `${item.id}:${comp.id}`;
    const coef = coefOverrides && key in coefOverrides ? coefOverrides[key] : comp.coef;
    const price = getAhspComponentPrice(comp, region, cityProfile);
    const subtotal = coef * price;
    if (comp.group === 'A_TENAGA') a += subtotal;
    else if (comp.group === 'B_BAHAN') b += subtotal;
    else c += subtotal;
  }
  const effectiveOverhead =
    typeof overheadPctOverride === 'number' && !Number.isNaN(overheadPctOverride)
      ? Math.max(0, Math.min(25, overheadPctOverride))
      : item.overheadPct;
  const jumlahABC = a + b + c;
  const overheadProfit = jumlahABC * (effectiveOverhead / 100);
  const hargaSatuanPekerjaan = Math.round(jumlahABC + overheadProfit);
  return {
    subtotalTenaga: Math.round(a),
    subtotalBahan: Math.round(b),
    subtotalPeralatan: Math.round(c),
    jumlahABC: Math.round(jumlahABC),
    overheadProfit: Math.round(overheadProfit),
    hargaSatuanPekerjaan,
  };
}

export interface ComponentTkdnMeta {
  spec: string;
  certificate: string;
  tkdnFraction: number; // 0..1 (e.g. 1.0 = 100%, 0.85 = 85%)
}

export function getComponentTkdnInfo(
  code: string,
  name: string,
  group: AhspComponentGroup,
  sniSpec?: string
): ComponentTkdnMeta {
  if (group === 'A_TENAGA') {
    return {
      spec: sniSpec || 'Tenaga Kerja Lokal Indonesia (WNI)',
      certificate: 'P3DN / Tenaga Kerja Lokal',
      tkdnFraction: 1.0,
    };
  }
  const lower = `${code} ${name}`.toLowerCase();
  if (group === 'C_PERALATAN') {
    return {
      spec: sniSpec || 'Peralatan Konstruksi Sewa Lokal',
      certificate: 'Katalog Alat Dalam Negeri',
      tkdnFraction: lower.includes('scaffolding') || lower.includes('perancah') ? 0.72 : 0.55,
    };
  }
  // Bahan / Material — referensi umum TKDN Kemenperin RI
  if (lower.includes('pasir') || lower.includes('sirtu') || lower.includes('batu') || lower.includes('tanah') || lower.includes('air')) {
    return { spec: sniSpec || 'Material Alam Lokal Quarry', certificate: 'Material Alam Lokal (100%)', tkdnFraction: 1.0 };
  }
  if (lower.includes('bata') || lower.includes('aac') || lower.includes('hebel')) {
    return { spec: sniSpec || 'Bata Ringan AAC / Bata Merah SNI', certificate: 'TKDN Kemenperin (Bata/AAC)', tkdnFraction: 0.92 };
  }
  if (lower.includes('semen') || lower.includes('mortar') || lower.includes('plester') || lower.includes('acian')) {
    return { spec: sniSpec || 'Semen PCC / Mortar Instan SNI', certificate: 'TKDN Kemenperin (Semen SNI)', tkdnFraction: 0.85 };
  }
  if (lower.includes('beton') || lower.includes('ready mix')) {
    return { spec: sniSpec || 'Beton Ready Mix Batching Plant SNI', certificate: 'TKDN Kemenperin (Ready Mix)', tkdnFraction: 0.82 };
  }
  if (lower.includes('besi') || lower.includes('baja') || lower.includes('galvalum') || lower.includes('hollow') || lower.includes('kawat')) {
    return { spec: sniSpec || 'Baja Tulangan / Profil SNI 2052', certificate: 'TKDN Kemenperin (Baja SNI)', tkdnFraction: 0.65 };
  }
  if (lower.includes('granit') || lower.includes('tile') || lower.includes('keramik') || lower.includes('gypsum')) {
    return { spec: sniSpec || 'Homogeneous Tile / Gypsum SNI', certificate: 'TKDN Kemenperin (Keramik/Gypsum)', tkdnFraction: 0.76 };
  }
  if (lower.includes('cat') || lower.includes('waterproofing') || lower.includes('membran')) {
    return { spec: sniSpec || 'Cat Eksterior / Pelapis Kedap SNI', certificate: 'TKDN Kemenperin (Cat & Coating)', tkdnFraction: 0.74 };
  }
  if (lower.includes('pipa') || lower.includes('kabel') || lower.includes('pvc')) {
    return { spec: sniSpec || 'Pipa PVC / Kabel NYM SNI-LMK', certificate: 'TKDN Kemenperin (MEP SNI)', tkdnFraction: 0.8 };
  }
  if (lower.includes('kaca') || lower.includes('low-e') || lower.includes('igu') || lower.includes('skylight')) {
    return { spec: sniSpec || 'Kaca Arsitektural Asahimas / AGC SNI', certificate: 'TKDN Kemenperin (Kaca Lembaran)', tkdnFraction: 0.56 };
  }
  if (lower.includes('aluminium') || lower.includes('louver') || lower.includes('kusen')) {
    return { spec: sniSpec || 'Profil Aluminium Extruded SNI', certificate: 'TKDN Kemenperin (Aluminium)', tkdnFraction: 0.6 };
  }
  if (lower.includes('rockwool') || lower.includes('foil') || lower.includes('insulasi')) {
    return { spec: sniSpec || 'Insulasi Termal Mineral Wool / Foil', certificate: 'TKDN Insulasi Bangunan', tkdnFraction: 0.45 };
  }
  if (lower.includes('ac ') || lower.includes('inverter')) {
    return { spec: sniSpec || 'Unit Tata Udara Inverter SNI', certificate: 'TKDN Elektronika HVAC', tkdnFraction: 0.35 };
  }
  return {
    spec: sniSpec || 'Material Bangunan Standar SNI',
    certificate: 'Estimasi TKDN Konstruksi',
    tkdnFraction: 0.7,
  };
}

export function formatIdr(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Math.round(amount));
}
