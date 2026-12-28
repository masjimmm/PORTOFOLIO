import architectPortraitImg from '../assets/images/jimmy-portrait-ungu.svg';
import grabaganUtamaImg from '../assets/images/pabrik-kayu-grabagan-tampak-utama.svg';
import grabaganDepanImg from '../assets/images/pabrik-kayu-grabagan-tampak-depan-jalan-utama.svg';
import tlogosariPlazaImg from '../assets/images/rumah-pintar-tlogosari-plaza-gazebo.svg';
import tlogosariUdaraImg from '../assets/images/rumah-pintar-tlogosari-tampak-udara-kawasan.svg';
import tlogosariDepanImg from '../assets/images/rumah-pintar-tlogosari-tampak-depan-pintu-masuk.svg';
import homestayPilahanUtamaImg from '../assets/images/homestay-pilahan-tampak-utama.svg';
import homestayPilahanMiringImg from '../assets/images/homestay-pilahan-tampak-miring-jalan-lingkungan.svg';
import rukoPlatinumGardenImg from '../assets/images/ruko-platinum-garden-render.svg';

export interface SiteProfileData {
  brand: string;
  heroTitle: string;
  educationLine: string;
  bioText: string;
  portraitUrl: string;
  heroBgUrl: string;
}

export const DEFAULT_PORTRAIT_URL = architectPortraitImg;
// No dummy/seed photo anywhere: an empty photo stays empty until Jimmy
// inputs a real one (cloud record, gallery upload, or image slot override).
export const DEFAULT_HERO_BG_URL = '';

const DUMMY_PHOTO_PATTERNS = [
  'showcase-green-campus',
  'showcase_green_campus',
  'showcase-tropical-residence',
  'showcase_tropical_residence',
  'construction-steel-concrete',
  'construction_steel_concrete',
  'construction-facade-envelope',
  'construction_facade_envelope',
  'construction-bamboo-coastal',
  'construction_bamboo_coastal',
  'render-commercial-cafe',
  'render_commercial_cafe',
  'render-warm-interior',
  'render_warm_interior',
  'hero-tropis',
  'tropical_architecture_hero_bg',
  'rab-hsb-',
  'rab_hsb_',
  'rab-hsd-',
  'rab_hsd_',
];

/** True for every former dummy/seed photo URL, incl. old bundled or
 *  root-relative copies that may still sit in cloud records or caches. */
export function isDummyPhotoUrl(url: string | undefined | null): boolean {
  if (!url) return false;
  const lower = url.toLowerCase();
  return DUMMY_PHOTO_PATTERNS.some((pat) => lower.includes(pat));
}

/** Real input photo passes through; a dummy photo URL becomes empty. */
export function sanitizePhotoUrl(url: string | undefined | null): string {
  const trimmed = typeof url === 'string' ? url.trim() : '';
  if (!trimmed || isDummyPhotoUrl(trimmed)) return '';
  if (trimmed.startsWith('/src/assets/')) return '';
  return trimmed;
}

/**
 * Sanitizes stale root-relative '/src/assets/images/...' URLs from legacy
 * Firestore docs. The old studio portrait maps to Jimmy's purple portrait;
 * dummy photos become empty, never a substitute image.
 */
export function sanitizeLegacyAssetUrl(url: string | undefined | null, fallback: string): string {
  const trimmed = typeof url === 'string' ? url.trim() : '';
  if (trimmed.includes('architect_portrait_studio')) return DEFAULT_PORTRAIT_URL;
  if (!trimmed) return isDummyPhotoUrl(fallback) ? '' : fallback;
  if (isDummyPhotoUrl(trimmed)) return '';
  if (trimmed.startsWith('/src/assets/')) return isDummyPhotoUrl(fallback) ? '' : fallback;
  return trimmed;
}


export const DEFAULT_PROFILE: SiteProfileData = {
  brand: 'Jimmy Juan Rubino Lamia, S.Tr.T., IAI',
  heroTitle: 'Green Architecture & Facility Management.',
  educationLine:
    'Teknik Infrastruktur Sipil dan Perancangan Arsitektur · S.Tr.T. · Universitas Diponegoro',
  bioText:
    'Berfokus pada perancangan arsitektur hijau yang hemat energi dan evaluasi termal selubung bangunan secara menyeluruh mengacu pada SNI 6389:2020, serta pengelolaan operasional harian, keandalan utilitas gedung, dan pemeliharaan infrastruktur bangunan secara terencana.',
  portraitUrl: DEFAULT_PORTRAIT_URL,
  heroBgUrl: DEFAULT_HERO_BG_URL,
};

export type ProjectPhotoPhase = 'construction' | 'render';

export interface ProjectGalleryPhoto {
  id: string;
  url: string;
  phase: ProjectPhotoPhase;
  categoryLabel?: string;
  stageLabel: string;
  stageLabelEn: string;
  caption: string;
  captionEn: string;
  takenDate: string;
}

export interface GreenPerformanceSpec {
  id?: string;
  label: string;
  value: string;
  note: string;
}

export interface PerformanceMetricItem {
  id?: string;
  label: string;
  value: string;
}

export interface PortfolioProject {
  id: number;
  title: string;
  category: string;
  location: string;
  year: string;
  status: string;
  tools: string;
  desc: string;
  rev: string;
  image?: string;
  gallery: ProjectGalleryPhoto[];
  greenSpecs?: GreenPerformanceSpec[];
  performanceBadge?: string;
  performanceMetrics?: PerformanceMetricItem[];
  performanceNote?: string;
}

export const PORTFOLIO_PROJECTS: PortfolioProject[] = [
  {
    id: 1,
    title: 'Redesain Selubung FISIP UNSOED',
    category: 'Pendidikan',
    location: 'Kab. Banyumas, Jawa Tengah',
    year: '2025',
    status: 'Desain/Visualisasi',
    tools: 'Revit · Lumion 12 · OTTV SNI',
    desc: 'Strategi peningkatan kinerja selubung bangunan (OTTV) Fakultas Ilmu Sosial dan Ilmu Politik Universitas Jenderal Soedirman berbasis tolok ukur GREENSHIP New Building v1.2 (EEC, WAC, IHC).',
    rev: 'Optimasi sirip peneduh dan kaca Low-E menurunkan nilai OTTV hingga di bawah 35 W/m², dilengkapi integrasi sistem pemanenan air hujan.',
    gallery: [
      {
        id: 'p1-render-1',
        url: '',
        phase: 'render',
        stageLabel: 'Render Fasad Akhir (OTTV < 35 W/m²)',
        stageLabelEn: 'Final Facade Render (OTTV < 35 W/m²)',
        caption: 'Perspektif eksterior akhir menampilkan kisi peneduh vertikal, kaca Low-E, dan taman resapan tropis sesuai tolok ukur GREENSHIP.',
        captionEn: 'Final exterior perspective showcasing vertical shading fins, Low-E glazing, and tropical bioswale plaza calibrated to GREENSHIP benchmarks.',
        takenDate: 'Render Final · 2025',
      },
      {
        id: 'p1-const-1',
        url: '',
        phase: 'construction',
        stageLabel: 'Tahap Pemasangan Braket Selubung Sekunder',
        stageLabelEn: 'Secondary Facade Bracket Installation Phase',
        caption: 'Dokumentasi referensi struktur beton bertulang dan pemasangan rangka braket baja peneduh pada tepi pelat lantai.',
        captionEn: 'Structural reinforced concrete frame and steel shading louver bracket installation along floor slab edges.',
        takenDate: 'Tahap Struktur · 2025',
      },
      {
        id: 'p1-render-2',
        url: '',
        phase: 'render',
        stageLabel: 'Studi Pencahayaan Alami & Peneduh Tropis',
        stageLabelEn: 'Tropical Daylight & Shading Study Render',
        caption: 'Visualisasi integrasi vegetasi vertikal dan koridor teduh untuk menurunkan beban pendinginan ruang kuliah.',
        captionEn: 'Visualization of integrated vertical greenery and shaded arcades reducing lecture hall cooling loads.',
        takenDate: 'Studi Fasad · 2025',
      },
    ],
  },
  {
    id: 2,
    title: 'Universitas Pekalongan Gedung D & E',
    category: 'Pendidikan',
    location: 'Kota Pekalongan, Jawa Tengah',
    year: '2025',
    status: 'Terbangun Sebagian',
    tools: 'SketchUp · Lumion 12 · DED',
    desc: 'Perancangan gedung perkuliahan kembar dengan jembatan penghubung dan mahkota atap limasan tropis berbukaan ventilasi atas.',
    rev: 'Revisi fasad curtain wall serta kanopi drop-off melengkung untuk pengendalian silau matahari.',
    gallery: [
      {
        id: 'p2-const-1',
        url: '',
        phase: 'construction',
        stageLabel: 'Progres Struktur Bertingkat & Perancah',
        stageLabelEn: 'Multi-Story Structure & Scaffolding Progress',
        caption: 'Pengecoran kolom-balok beton bertulang lantai atas serta persiapan angkur jembatan penghubung antar gedung D dan E.',
        captionEn: 'Upper-level reinforced concrete frame casting and anchor preparation for the skybridge linking Buildings D and E.',
        takenDate: 'Progres Lapangan · Q1 2025',
      },
      {
        id: 'p2-render-1',
        url: '',
        phase: 'render',
        stageLabel: 'Render Eksterior Fasad Kuliah Kembar',
        stageLabelEn: 'Twin Academic Facade Final Render',
        caption: 'Visualisasi akhir fasad curtain wall berpeneduh dengan area drop-off teduh untuk sirkulasi mahasiswa.',
        captionEn: 'Final visualization of shaded curtain-wall elevation and protected student drop-off court.',
        takenDate: 'Render DED · 2025',
      },
      {
        id: 'p2-const-2',
        url: '',
        phase: 'construction',
        stageLabel: 'Pemasangan Dinding Bata Ringan & Kusen',
        stageLabelEn: 'AAC Block Masonry & Window Frame Fitting',
        caption: 'Pekerjaan pasangan dinding bata ringan AAC dan penyetelan kusen aluminium untuk mempercepat jadwal penutupan selubung.',
        captionEn: 'AAC block infill wall masonry and aluminum mullion frame alignment accelerating building envelope closure.',
        takenDate: 'Tahap Arsitektur · 2025',
      },
    ],
  },
  {
    id: 3,
    title: 'Redesain Bangunan Hijau Gedung A SV UNDIP',
    category: 'Pendidikan',
    location: 'Kota Semarang, Jawa Tengah',
    year: '2025',
    status: 'Desain/Visualisasi',
    tools: 'SketchUp · Lumion 12 · Solar PV',
    desc: 'Redesain fasad hijau Gedung A Sekolah Vokasi Universitas Diponegoro dengan selubung sekunder sirip merah, kisi vertikal, serta panel surya atap.',
    rev: 'Penambahan panel surya atap dan taman resapan untuk mendukung efisiensi energi kawasan kampus.',
    gallery: [
      {
        id: 'p3-render-1',
        url: '',
        phase: 'render',
        stageLabel: 'Render Konsep Selubung Hijau & Vegetasi',
        stageLabelEn: 'Green Envelope & Biophilic Facade Concept',
        caption: 'Konsep pembayangan pasif dan selubung sekunder berventilasi alami yang dipadukan dengan taman resapan kampus.',
        captionEn: 'Passive solar shading concept with ventilated secondary skin integrated with campus retention gardens.',
        takenDate: 'Render Konsep · 2025',
      },
      {
        id: 'p3-render-2',
        url: '',
        phase: 'render',
        stageLabel: 'Perspektif Koridor & Kisi Vertikal',
        stageLabelEn: 'Corridor & Vertical Louver Perspective',
        caption: 'Simulasi ritme kisi vertikal sepanjang fasad barat untuk menekan perolehan panas radiasi sore.',
        captionEn: 'Simulation of vertical louver rhythm along the west elevation curbing late-afternoon solar gain.',
        takenDate: 'Studi Termal · 2025',
      },
      {
        id: 'p3-const-1',
        url: '',
        phase: 'construction',
        stageLabel: 'Detail Konstruksi Dudukan Sirip Fasad',
        stageLabelEn: 'Facade Fin Mounting Structure Reference',
        caption: 'Detail pemasangan dudukan baja profil siku pada tepi pelat eksisting untuk retrofit selubung sekunder.',
        captionEn: 'Steel outrigger bracket assembly on existing slab edges for secondary envelope retrofit.',
        takenDate: 'Detail Teknis · 2025',
      },
    ],
  },
  {
    id: 4,
    title: 'Asrama KAI Bandung',
    category: 'Publik',
    location: 'Kota Bandung, Jawa Barat',
    year: '2024',
    status: 'Terbangun',
    tools: 'Revit · SketchUp · Enscape',
    desc: 'Proyek infrastruktur asrama PT Kereta Api Indonesia bersama PT Virama Karya (Persero), memadukan karakter arsitektur lokal dengan efisiensi ruang hunian.',
    rev: 'Koordinasi prarancangan, pemilihan material fasad, revisi denah kamar, serta pemodelan BIM 3D.',
    gallery: [
      {
        id: 'p4-const-1',
        url: '',
        phase: 'construction',
        stageLabel: 'Fase Struktur Utama & Pekerjaan Fasad',
        stageLabelEn: 'Primary Structure & Facade Works Phase',
        caption: 'Pelaksanaan pekerjaan struktur utama multi-lantai dan koordinasi lapangan bersama tim manajemen konstruksi.',
        captionEn: 'Multi-story structural frame execution and site coordination with construction management engineers.',
        takenDate: 'Lapangan · Jul 2024',
      },
      {
        id: 'p4-render-1',
        url: '',
        phase: 'render',
        stageLabel: 'Render Eksterior Akhir Asrama',
        stageLabelEn: 'Final Dormitory Exterior Render',
        caption: 'Tampak akhir massa bangunan asrama dengan ventilasi silang koridor dan proporsi jendela modular yang rapi.',
        captionEn: 'Final dormitory massing with cross-ventilated corridors and disciplined modular fenestration.',
        takenDate: 'Render Enscape · 2024',
      },
      {
        id: 'p4-render-2',
        url: '',
        phase: 'render',
        stageLabel: 'Render Interior Ruang Bersama & Pantry',
        stageLabelEn: 'Common Lounge & Pantry Interior Render',
        caption: 'Penataan area komunal penghuni bernuansa kayu hangat dan pencahayaan alami maksimal.',
        captionEn: 'Resident communal lounge styled with warm timber finishes and generous natural daylight.',
        takenDate: 'Interior Final · 2024',
      },
    ],
  },
  {
    id: 5,
    title: 'Rencana Induk Wisata & Dok Perahu Timbulsloko',
    category: 'Masterplan',
    location: 'Kab. Demak, Jawa Tengah',
    year: '2025',
    status: 'Terbangun',
    tools: 'SketchUp · Lumion 12 · Bambu Petung',
    desc: 'Perancangan kawasan wisata pesisir, rumah apung, serta konstruksi Dok Perahu nelayan berbahan bambu petung bersama Tim KKN-T UNDIP yang diliput RRI Semarang.',
    rev: 'Penguatan sambungan kunci kayu lokal agar tahan terhadap cuaca pesisir dan pasang rob.',
    gallery: [
      {
        id: 'p5-const-1',
        url: '',
        phase: 'construction',
        stageLabel: 'Perakitan Kuda-Kuda Bambu Petung & Dermaga',
        stageLabelEn: 'Bamboo Petung Truss & Jetty Assembly',
        caption: 'Pemasangan rangka struktural bambu petung dengan sambungan pasak kayu lokal dan geladak kayu di atas perairan pesisir.',
        captionEn: 'On-site erection of structural bamboo petung trusses using pegged timber joinery over the elevated coastal deck.',
        takenDate: 'Konstruksi · Feb 2025',
      },
      {
        id: 'p5-render-1',
        url: '',
        phase: 'render',
        stageLabel: 'Render Paviliun Wisata & Tepian Air',
        stageLabelEn: 'Waterfront Tourism Pavilion Render',
        caption: 'Visualisasi fasilitas singgah wisatawan dan ruang kuliner pesisir dengan atap lebar tahan hujan angin.',
        captionEn: 'Final visualization of waterfront visitor pavilion featuring deep eaves resilient against coastal wind and rain.',
        takenDate: 'Render Masterplan · 2025',
      },
      {
        id: 'p5-render-2',
        url: '',
        phase: 'render',
        stageLabel: 'Integrasi Lanskap Pesisir Adaptif Rob',
        stageLabelEn: 'Tidal-Adaptive Coastal Landscape Integration',
        caption: 'Konsep penataan jalur pedestrian panggung dan koridor vegetasi mangrove sebagai penyangga iklim mikro.',
        captionEn: 'Elevated boardwalk circulation integrated with coastal mangrove buffers for microclimate moderation.',
        takenDate: 'Masterplan · 2025',
      },
    ],
  },
  {
    id: 6,
    title: 'Puskesmas & Madrasah Timbulsloko',
    category: 'Publik',
    location: 'Kab. Demak, Jawa Tengah',
    year: '2025',
    status: 'Terbangun Sebagian',
    tools: 'SketchUp · Lumion 12 · DED',
    desc: 'Redesain fasilitas layanan kesehatan masyarakat dan madrasah pesisir dengan pergola peneduh serta halaman dalam vegetatif yang teduh.',
    rev: 'Penyesuaian elevasi lantai terhadap pasang rob dan sirkulasi ramah pasien.',
    gallery: [
      {
        id: 'p6-const-1',
        url: '',
        phase: 'construction',
        stageLabel: 'Peninggian Lantai & Pasangan Dinding AAC',
        stageLabelEn: 'Elevated Floor Slab & AAC Masonry Phase',
        caption: 'Pelaksanaan elevasi lantai adaptif rob dan pasangan bata ringan untuk meredam rambatan panas siang di pesisir.',
        captionEn: 'Flood-resilient floor elevation and lightweight AAC block wall construction mitigating coastal midday heat gain.',
        takenDate: 'Progres Lapangan · 2025',
      },
      {
        id: 'p6-render-1',
        url: '',
        phase: 'render',
        stageLabel: 'Render Eksterior Fasilitas Publik & Halaman Dalam',
        stageLabelEn: 'Public Facility & Shaded Courtyard Render',
        caption: 'Tampak akhir ruang tunggu pasien dan selasar madrasah yang terlindung dari panas matahari langsung.',
        captionEn: 'Final render of patient waiting verandas and school walkways sheltered from direct tropical glare.',
        takenDate: 'Render DED · 2025',
      },
      {
        id: 'p6-const-2',
        url: '',
        phase: 'construction',
        stageLabel: 'Struktur Naungan Material Lokal Pesisir',
        stageLabelEn: 'Local Timber & Bamboo Canopy Construction',
        caption: 'Pemasangan elemen peneduh luar berbahan lokal yang mudah dirawat masyarakat sekitar.',
        captionEn: 'Assembly of locally sourced shading canopies engineered for community maintainability.',
        takenDate: 'Tahap Naungan · 2025',
      },
    ],
  },
  {
    id: 7,
    title: 'Auditorium UIN Walisongo (BIM & MEP)',
    category: 'Pendidikan',
    location: 'Kota Semarang, Jawa Tengah',
    year: '2025',
    status: 'Terbangun Sebagian',
    tools: 'Autodesk Revit · MEP · Drafting',
    desc: 'Pemodelan BIM 3D dan perancangan sistem MEP terintegrasi untuk gedung auditorium berkapasitas besar di UIN Walisongo Semarang.',
    rev: 'Deteksi benturan jalur ducting tata udara, pemipaan, dan struktur bentang lebar.',
    gallery: [
      {
        id: 'p7-const-1',
        url: '',
        phase: 'construction',
        stageLabel: 'Konstruksi Struktur Bentang Lebar & Zona MEP',
        stageLabelEn: 'Long-Span Frame & MEP Rough-In Phase',
        caption: 'Koordinasi elevasi balok struktural untuk memberi ruang bebas jalur ducting HVAC dan pemipaan proteksi kebakaran.',
        captionEn: 'Structural beam coordination preserving clear plenum zones for HVAC ducting and fire-protection risers.',
        takenDate: 'Konstruksi · 2025',
      },
      {
        id: 'p7-render-1',
        url: '',
        phase: 'render',
        stageLabel: 'Render Eksterior Massa Auditorium',
        stageLabelEn: 'Auditorium Massing Final Render',
        caption: 'Visualisasi arsitektur eksterior pasca koordinasi BIM 3D antara disiplin struktur, arsitektur, dan MEP.',
        captionEn: 'Post-BIM coordination exterior render harmonizing structural, architectural, and MEP requirements.',
        takenDate: 'Render BIM · 2025',
      },
      {
        id: 'p7-render-2',
        url: '',
        phase: 'render',
        stageLabel: 'Selasar Foyer & Pengendalian Termal',
        stageLabelEn: 'Foyer Gallery & Thermal Control Study',
        caption: 'Transisi foyer berventilasi alami yang menyaring beban panas sebelum pengunjung memasuki ruang auditorium ber-AC.',
        captionEn: 'Naturally ventilated foyer buffer moderating thermal loads prior to entering the conditioned auditorium.',
        takenDate: 'Studi Foyer · 2025',
      },
    ],
  },
  {
    id: 8,
    title: 'Rumah Pintar Tlogosari',
    category: 'Publik',
    location: 'Kota Semarang, Jawa Tengah',
    year: '2025',
    status: 'Desain/Visualisasi',
    tools: 'SketchUp · DED · Perencanaan Hijau',
    desc: 'Perancangan bangunan edukasi komunitas berbasis prinsip perencanaan hijau, ventilasi silang optimal, dan material rendah emisi, dilengkapi plaza, gazebo, dan ruang terbuka warga.',
    rev: 'Penyusunan prarancangan, gambar kerja, dan strategi pencahayaan alami.',
    image: tlogosariPlazaImg,
    gallery: [
      {
        id: 'p8-plaza-1',
        url: tlogosariPlazaImg,
        phase: 'render',
        stageLabel: 'Plaza, Gazebo, dan Tampak Samping Bangunan',
        stageLabelEn: 'Plaza, Gazebo, and Building Side View',
        caption: 'Plaza terbuka dengan gazebo dan penanda kawasan sebagai ruang berkumpul warga di sisi bangunan utama.',
        captionEn: 'Open plaza with a gazebo and district marker as a community gathering space beside the main building.',
        takenDate: 'Visualisasi · 2025',
      },
      {
        id: 'p8-udara-2',
        url: tlogosariUdaraImg,
        phase: 'render',
        stageLabel: 'Tampak Udara Kawasan',
        stageLabelEn: 'Aerial View of the Site',
        caption: 'Tampak udara kawasan Rumah Pintar Tlogosari di tengah permukiman, memperlihatkan bangunan utama, plaza, dan area bermain.',
        captionEn: 'Aerial view of the Rumah Pintar Tlogosari site within the neighbourhood, showing the main building, plaza, and play area.',
        takenDate: 'Visualisasi · 2025',
      },
      {
        id: 'p8-depan-3',
        url: tlogosariDepanImg,
        phase: 'render',
        stageLabel: 'Tampak Depan Pintu Masuk',
        stageLabelEn: 'Front Entrance View',
        caption: 'Tampak depan pintu masuk dengan teras beratap lebar dan bukaan kaca yang membuka bangunan ke ruang publik.',
        captionEn: 'Front entrance view with a wide-roofed terrace and glazed openings connecting the building to public space.',
        takenDate: 'Visualisasi · 2025',
      },
    ],
  },
  {
    id: 9,
    title: 'F**** Residence Tembalang',
    category: 'Hunian',
    location: 'Kota Semarang, Jawa Tengah',
    year: '2024',
    status: 'Terbangun',
    tools: 'SketchUp · D5 Render · DED',
    desc: 'Hunian tropis modern dua lantai dengan atap limasan lebar, kisi vertikal gelap sebagai peneduh matahari, dan bukaan jendela sudut penuh.',
    rev: 'Gambar kerja pelaksanaan fasad depan, kanopi kaca tempered, dan detail kusen aluminium.',
    gallery: [
      {
        id: 'p9-render-1',
        url: '',
        phase: 'render',
        stageLabel: 'Render Fasad Akhir Hunian Tropis Modern',
        stageLabelEn: 'Final Modern Tropical Residence Render',
        caption: 'Tampak depan akhir menonjolkan atap limasan lebar, kisi peneduh gelap, dan komposisi bukaan sudut yang lapang.',
        captionEn: 'Final front elevation highlighting wide hipped eaves, dark vertical louvers, and expansive corner glazing.',
        takenDate: 'Render D5 · 2024',
      },
      {
        id: 'p9-const-1',
        url: '',
        phase: 'construction',
        stageLabel: 'Tahap Pasangan Bata Ringan & Pemasangan Kusen',
        stageLabelEn: 'AAC Blockwork & Aluminum Frame Installation',
        caption: 'Foto progres lapangan saat pekerjaan dinding lantai dua, pengecoran kanopi kantilever, dan pemasangan kusen aluminium.',
        captionEn: 'Site progress photo during second-story AAC masonry, cantilevered concrete canopy curing, and window frame installation.',
        takenDate: 'Konstruksi · Sep 2024',
      },
      {
        id: 'p9-render-2',
        url: '',
        phase: 'render',
        stageLabel: 'Render Ruang Keluarga & Dapur Terbuka',
        stageLabelEn: 'Open-Plan Living & Kitchen Interior Render',
        caption: 'Koneksi visual langsung antara ruang keluarga, pulau dapur marmer, dan taman belakang melalui pintu geser kayu.',
        captionEn: 'Seamless indoor-outdoor flow connecting the family lounge, honed marble island, and rear tropical garden.',
        takenDate: 'Interior Final · 2024',
      },
    ],
  },
  {
    id: 10,
    title: 'Warung Bakmi Jawa Mbok Dharmi',
    category: 'Komersial',
    location: 'Kota Yogyakarta, DI Yogyakarta',
    year: '2024',
    status: 'Terbangun',
    tools: 'SketchUp · D5 Render',
    desc: 'Ruang kuliner bernuansa tropis vernakular dengan material bata ekspos, kisi kayu, dan pendopo semi-terbuka tanpa pendingin udara.',
    rev: 'Optimalisasi sirkulasi udara alami pada area dapur dan ruang makan pelanggan.',
    gallery: [
      {
        id: 'p10-render-1',
        url: '',
        phase: 'render',
        stageLabel: 'Render Suasana Senja Ruang Makan Terbuka',
        stageLabelEn: 'Twilight Open-Air Dining Pavilion Render',
        caption: 'Perpaduan dinding bata ekspos, kisi kayu hangat, dan pencahayaan lembut menciptakan suasana kuliner tropis yang akrab.',
        captionEn: 'Exposed terracotta brick, warm timber louvers, and soft evening lighting create an inviting vernacular dining pavilion.',
        takenDate: 'Render D5 · 2024',
      },
      {
        id: 'p10-const-1',
        url: '',
        phase: 'construction',
        stageLabel: 'Tahap Perakitan Rangka Kayu & Material Alami',
        stageLabelEn: 'Timber Frame & Natural Material Assembly',
        caption: 'Pengerjaan rangka peneduh alami oleh perajin lokal guna menghadirkan sirkulasi udara pasif tanpa AC.',
        captionEn: 'Local craftspersons assembling natural structural roof framing engineered for passive non-AC ventilation.',
        takenDate: 'Konstruksi · Mei 2024',
      },
      {
        id: 'p10-render-2',
        url: '',
        phase: 'render',
        stageLabel: 'Detail Area Sajian & Pencahayaan Hangat',
        stageLabelEn: 'Service Counter & Warm Lighting Detail',
        caption: 'Penggunaan elemen serat kayu dan lampu gantung anyaman untuk memperkuat identitas ruang kuliner Yogyakarta.',
        captionEn: 'Warm timber cabinetry and woven pendant luminaires anchoring the Yogyakarta culinary identity.',
        takenDate: 'Render Interior · 2024',
      },
    ],
  },
  {
    id: 11,
    title: 'Coffee Bar ALT4 Cafe',
    category: 'Komersial',
    location: 'Kota Yogyakarta, DI Yogyakarta',
    year: '2024',
    status: 'Terbangun',
    tools: 'SketchUp · Enscape',
    desc: 'Kafe paviliun berangka baja dan dinding kaca lebar dengan overstek atap dalam yang menaungi area duduk luar ruang.',
    rev: 'Detail meja bar marmer, plafon industrial, dan tata cahaya aksen track light.',
    gallery: [
      {
        id: 'p11-render-1',
        url: '',
        phase: 'render',
        stageLabel: 'Render Eksterior Paviliun Baja & Kaca',
        stageLabelEn: 'Steel & Glass Pavilion Final Render',
        caption: 'Paviliun rangka baja hitam dengan tritisan dalam, kolam refleksi, dan dinding kaca penuh yang menyatu dengan taman.',
        captionEn: 'Dark structural steel pavilion with deep eaves, reflecting pond, and full-height glazing opening to the garden.',
        takenDate: 'Render Enscape · 2024',
      },
      {
        id: 'p11-const-1',
        url: '',
        phase: 'construction',
        stageLabel: 'Tahap Konstruksi Dinding & Kusen Bukaan Lebar',
        stageLabelEn: 'Wall Enclosure & Wide Glazing Frame Stage',
        caption: 'Pemasangan kusen bukaan penuh dan pengecoran lantai teras untuk mendukung operasional duduk indoor-outdoor.',
        captionEn: 'Full-width frame fitting and terrace slab finishing supporting seamless indoor-outdoor cafe seating.',
        takenDate: 'Konstruksi · Agu 2024',
      },
      {
        id: 'p11-render-2',
        url: '',
        phase: 'render',
        stageLabel: 'Render Area Coffee Bar Marmer & Lounge',
        stageLabelEn: 'Marble Coffee Bar & Lounge Interior Render',
        caption: 'Tampilan meja bar berlapis batu alam hangat dengan pencahayaan cove plafon dan kisi kayu.',
        captionEn: 'Honed stone coffee bar island paired with warm concealed ceiling coves and vertical timber slats.',
        takenDate: 'Interior Final · 2024',
      },
    ],
  },
  {
    id: 12,
    title: 'Mixue Telaga Bodas',
    category: 'Komersial',
    location: 'Kota Semarang, Jawa Tengah',
    year: '2024',
    status: 'Terbangun',
    tools: 'SketchUp · Enscape',
    desc: 'Perancangan gerai ritel komersial yang efisien dari sisi sirkulasi pengunjung serta identitas merek.',
    rev: 'Penyesuaian fasad kaca lipat dan penataan area parkir pelanggan.',
    gallery: [
      {
        id: 'p12-render-1',
        url: '',
        phase: 'render',
        stageLabel: 'Render Fasad Gerai Ritel & Teras Pengunjung',
        stageLabelEn: 'Retail Storefront & Customer Terrace Render',
        caption: 'Pengolahan bukaan transparan penuh di muka jalan guna memaksimalkan visibilitas gerai dan kenyamanan antrean.',
        captionEn: 'Transparent street-facing storefront maximizing brand visibility and comfortable customer flow.',
        takenDate: 'Render Akhir · 2024',
      },
      {
        id: 'p12-const-1',
        url: '',
        phase: 'construction',
        stageLabel: 'Renovasi Bukaan Fasad & Pengerjaan Kusen',
        stageLabelEn: 'Storefront Retrofit & Framing Construction',
        caption: 'Tahap pemasangan rangka kusen kaca lipat dan penyesuaian kanopi pelindung hujan pada area depan gerai.',
        captionEn: 'Folding glass storefront framing and weather-protective front canopy fabrication on site.',
        takenDate: 'Konstruksi · Okt 2024',
      },
      {
        id: 'p12-render-2',
        url: '',
        phase: 'render',
        stageLabel: 'Render Tata Ruang Counter & Area Duduk',
        stageLabelEn: 'Service Counter & Seating Area Render',
        caption: 'Penataan sirkulasi pemesanan yang ringkas dengan material mudah dibersihkan untuk operasional bervolume tinggi.',
        captionEn: 'Compact ordering circulation and durable easy-clean finishes tailored for high-turnover retail.',
        takenDate: 'Interior · 2024',
      },
    ],
  },
  {
    id: 21,
    title: 'F***S Project',
    category: 'Komersial',
    location: 'DKI Jakarta',
    year: '2024',
    status: 'Terbangun',
    tools: 'SketchUp · Enscape',
    desc: 'Perancangan ruang makan modern yang efisien dari sisi sirkulasi pengunjung serta identitas merek.',
    rev: 'Penyesuaian fasad kaca lipat dan penataan area parkir pelanggan.',
    gallery: [
      {
        id: 'p21-render-1',
        url: '',
        phase: 'render',
        stageLabel: 'Render Fasad Gerai Ritel & Teras Pengunjung',
        stageLabelEn: 'Retail Storefront & Customer Terrace Render',
        caption: 'Pengolahan bukaan transparan penuh di muka jalan guna memaksimalkan visibilitas gerai dan kenyamanan antrean.',
        captionEn: 'Transparent street-facing storefront maximizing brand visibility and comfortable customer flow.',
        takenDate: 'Render Akhir · 2024',
      },
      {
        id: 'p21-const-1',
        url: '',
        phase: 'construction',
        stageLabel: 'Renovasi Bukaan Fasad & Pengerjaan Kusen',
        stageLabelEn: 'Storefront Retrofit & Framing Construction',
        caption: 'Tahap pemasangan rangka kusen kaca lipat dan penyesuaian kanopi pelindung hujan pada area depan gerai.',
        captionEn: 'Folding glass storefront framing and weather-protective front canopy fabrication on site.',
        takenDate: 'Konstruksi · Okt 2024',
      },
      {
        id: 'p21-render-2',
        url: '',
        phase: 'render',
        stageLabel: 'Render Tata Ruang Counter & Area Duduk',
        stageLabelEn: 'Service Counter & Seating Area Render',
        caption: 'Penataan sirkulasi pemesanan yang ringkas dengan material mudah dibersihkan untuk operasional bervolume tinggi.',
        captionEn: 'Compact ordering circulation and durable easy-clean finishes tailored for high-turnover retail.',
        takenDate: 'Interior · 2024',
      },
    ],
  },
  {
    id: 13,
    title: 'Interior Godean',
    category: 'Interior',
    location: 'Kab. Sleman, DI Yogyakarta',
    year: '2024',
    status: 'Terbangun',
    tools: '3ds Max · Corona Render',
    desc: 'Perancangan interior kamar tidur utama bernuansa kayu hangat dengan pencahayaan cove LED.',
    rev: 'Gambar kerja furnitur built-in dan detail HPL serat kayu.',
    gallery: [
      {
        id: 'p13-render-1',
        url: '',
        phase: 'render',
        stageLabel: 'Render Akhir Dapur Bersih & Ruang Keluarga',
        stageLabelEn: 'Final Clean Kitchen & Living Space Render',
        caption: 'Kabinet kisi kayu jati vertikal, island marmer travertine, dan pencahayaan cove LED hangat yang terintegrasi rapi.',
        captionEn: 'Vertical teak cabinetry, honed travertine island, and concealed warm LED ceiling coves rendered in Corona.',
        takenDate: 'Corona Render · 2024',
      },
      {
        id: 'p13-const-1',
        url: '',
        phase: 'construction',
        stageLabel: 'Tahap Persiapan Ruang, Plafon & Titik MEP',
        stageLabelEn: 'Interior Shell, Ceiling & MEP Preparation',
        caption: 'Koordinasi titik instalasi listrik, jalur pipa air bersih-kotor dapur, serta pelurusan dinding sebelum pemasangan kabinet.',
        captionEn: 'Pre-millwork coordination of electrical points, kitchen plumbing risers, and wall leveling on site.',
        takenDate: 'Lapangan · Nov 2024',
      },
      {
        id: 'p13-render-2',
        url: '',
        phase: 'render',
        stageLabel: 'Konteks Hunian & Koneksi Cahaya Alami',
        stageLabelEn: 'Residential Context & Daylight Connection',
        caption: 'Keselarasan palet kayu hangat interior dengan bukaan lebar eksterior agar ruang tetap terang sepanjang hari.',
        captionEn: 'Harmonized warm timber palette aligned with expansive openings for balanced daytime illumination.',
        takenDate: 'Studi Cahaya · 2024',
      },
    ],
  },
  {
    id: 22,
    title: 'Kitchen Set Pilahan',
    category: 'Interior',
    location: 'Kota Yogyakarta, DI Yogyakarta',
    year: '2024',
    status: 'Terbangun',
    tools: '3ds Max · Corona Render',
    desc: 'Perancangan dapur bersih-kotor bernuansa kayu hangat dengan pencahayaan cove LED.',
    rev: 'Gambar kerja furnitur built-in, detail HPL serat kayu, dan backsplash marmer.',
    gallery: [
      {
        id: 'p22-render-1',
        url: '',
        phase: 'render',
        stageLabel: 'Render Akhir Dapur Bersih & Ruang Keluarga',
        stageLabelEn: 'Final Clean Kitchen & Living Space Render',
        caption: 'Kabinet kisi kayu jati vertikal, island marmer travertine, dan pencahayaan cove LED hangat yang terintegrasi rapi.',
        captionEn: 'Vertical teak cabinetry, honed travertine island, and concealed warm LED ceiling coves rendered in Corona.',
        takenDate: 'Corona Render · 2024',
      },
      {
        id: 'p22-const-1',
        url: '',
        phase: 'construction',
        stageLabel: 'Tahap Persiapan Ruang, Plafon & Titik MEP',
        stageLabelEn: 'Interior Shell, Ceiling & MEP Preparation',
        caption: 'Koordinasi titik instalasi listrik, jalur pipa air bersih-kotor dapur, serta pelurusan dinding sebelum pemasangan kabinet.',
        captionEn: 'Pre-millwork coordination of electrical points, kitchen plumbing risers, and wall leveling on site.',
        takenDate: 'Lapangan · Nov 2024',
      },
    ],
  },
  {
    id: 14,
    title: 'Pabrik Kayu Grabagan',
    category: 'Industri',
    location: 'Kab. Magelang, Jawa Tengah',
    year: '2025',
    status: 'Terbangun Sebagian',
    tools: 'SketchUp · DED · BoQ · RAB · Visualisasi 3D',
    desc: 'Perancangan bangunan gudang dan pabrik pengolahan kayu dengan struktur bentang lebar, ventilasi atap, serta perhitungan volume pekerjaan lengkap.',
    rev: 'Penyusunan prarancangan, gambar kerja struktur dan arsitektur, serta Bill of Quantities.',
    image: grabaganUtamaImg,
    gallery: [
      {
        id: 'p14-utama-1',
        url: grabaganUtamaImg,
        phase: 'render',
        stageLabel: 'Pabrik Kayu Grabagan — Tampak Utama',
        stageLabelEn: 'Pabrik Kayu Grabagan — Main View',
        caption: 'Tampak udara depan pabrik dari jalan utama, memperlihatkan massa gudang bentang lebar dan bangunan pendukung.',
        captionEn: 'Aerial front view of the factory from the main road, showing the wide-span warehouse mass and support building.',
        takenDate: 'Visualisasi · 2025',
      },
      {
        id: 'p14-depan-3',
        url: grabaganDepanImg,
        phase: 'render',
        stageLabel: 'Tampak Depan dari Jalan Utama',
        stageLabelEn: 'Front View from the Main Road',
        caption: 'Tampak depan pabrik dari jalan utama dengan area bongkar-muat dan akses kendaraan.',
        captionEn: 'Front view of the factory from the main road with its loading area and vehicle access.',
        takenDate: 'Visualisasi · 2025',
      },
    ],
  },
  {
    id: 19,
    title: 'Homestay Pilahan',
    category: 'Komersial',
    location: 'Kota Yogyakarta, DI Yogyakarta',
    year: '2026',
    status: 'Desain/Visualisasi',
    tools: 'SketchUp · Visualisasi 3D',
    desc: 'Perancangan homestay modern dua lantai di lingkungan permukiman Yogyakarta dengan massa kubus sederhana, bidang dinding aksen, dan taman miring sebagai transisi ke jalan lingkungan.',
    rev: 'Penyusunan konsep massa, fasad, dan visualisasi eksterior.',
    image: homestayPilahanUtamaImg,
    gallery: [
      {
        id: 'p19-utama-1',
        url: homestayPilahanUtamaImg,
        phase: 'render',
        stageLabel: 'Homestay Pilahan — Tampak Utama',
        stageLabelEn: 'Homestay Pilahan — Main View',
        caption: 'Tampak depan homestay dengan massa putih dan bidang aksen, carport, serta taman miring di sisi bangunan.',
        captionEn: 'Front view of the homestay with its white mass and accent wall, carport, and sloped garden beside the building.',
        takenDate: 'Visualisasi · 2026',
      },
      {
        id: 'p19-miring-2',
        url: homestayPilahanMiringImg,
        phase: 'render',
        stageLabel: 'Tampak Miring dari Jalan Lingkungan',
        stageLabelEn: 'Angled View from the Neighbourhood Street',
        caption: 'Tampak miring homestay dari jalan lingkungan, memperlihatkan hubungan bangunan dengan rumah-rumah di sekitarnya.',
        captionEn: 'Angled view of the homestay from the neighbourhood street, showing its relationship to surrounding houses.',
        takenDate: 'Visualisasi · 2026',
      },
    ],
  },
  {
    id: 20,
    title: 'Ruko Platinum Garden',
    category: 'Komersial',
    location: 'Kota Pekanbaru, Riau',
    year: '2026',
    status: 'Desain/Visualisasi',
    tools: 'DED · RKS · RAB · Visualisasi 3D',
    desc: 'Bangunan komersial dan residensial 6 lantai seluas 2.560 m² bergaya modern minimalis, dengan dua massa terpisah namun identik yang dihubungkan void tengah, kaca besar di lantai bawah, serta fasad kisi-kisi dan ACP berpanel perforated dengan tanaman rambat.',
    rev: 'Redesain melalui optimalisasi sistem proteksi kebakaran pasif dan keselamatan gedung, dilengkapi dokumen DED, RKS, dan RAB.',
    image: rukoPlatinumGardenImg,
    gallery: [
      {
        id: 'p20-render-1',
        url: rukoPlatinumGardenImg,
        phase: 'render',
        stageLabel: 'Ruko Platinum Garden — Tampak Utama',
        stageLabelEn: 'Ruko Platinum Garden — Main View',
        caption: 'Render tampak utama dari jalan, memperlihatkan dua massa bangunan, void tengah, fasad kisi-kisi dan ACP, balkon bervegetasi, serta area parkir depan.',
        captionEn: 'Main street-level render showing the twin building masses, central void, louver and ACP facade, planted balconies, and front parking court.',
        takenDate: 'Visualisasi · 2026',
      },
    ],
  },
];

export interface SniCity {
  city: string;
  N: number;
  NE: number;
  E: number;
  SE: number;
  S: number;
  SW: number;
  W: number;
  NW: number;
  roof: number;
}

export const SNI_CITIES: SniCity[] = [
  { city: 'Aceh', N: 121, NE: 138, E: 151, SE: 130, S: 112, SW: 145, W: 175, NW: 158, roof: 412 },
  { city: 'Ambon', N: 142, NE: 158, E: 171, SE: 144, S: 115, SW: 152, W: 194, NW: 175, roof: 426 },
  { city: 'Balikpapan', N: 132, NE: 149, E: 162, SE: 136, S: 116, SW: 152, W: 188, NW: 169, roof: 418 },
  { city: 'Bandung', N: 144, NE: 156, E: 165, SE: 134, S: 108, SW: 148, W: 190, NW: 174, roof: 414 },
  { city: 'Banjarmasin', N: 142, NE: 158, E: 170, SE: 140, S: 114, SW: 153, W: 196, NW: 176, roof: 424 },
  { city: 'Batam', N: 128, NE: 144, E: 156, SE: 134, S: 118, SW: 148, W: 180, NW: 162, roof: 416 },
  { city: 'Bekasi', N: 148, NE: 161, E: 171, SE: 138, S: 112, SW: 152, W: 197, NW: 181, roof: 427 },
  { city: 'Bogor', N: 145, NE: 157, E: 166, SE: 135, S: 109, SW: 149, W: 191, NW: 175, roof: 415 },
  { city: 'Denpasar', N: 165, NE: 176, E: 184, SE: 142, S: 108, SW: 158, W: 214, NW: 198, roof: 446 },
  { city: 'Jakarta', N: 148, NE: 161, E: 171, SE: 138, S: 112, SW: 152, W: 197, NW: 181, roof: 427 },
  { city: 'Jayapura', N: 138, NE: 154, E: 166, SE: 140, S: 116, SW: 151, W: 190, NW: 172, roof: 422 },
  { city: 'Kupang', N: 174, NE: 185, E: 192, SE: 146, S: 106, SW: 164, W: 226, NW: 208, roof: 458 },
  { city: 'Makassar', N: 154, NE: 168, E: 179, SE: 144, S: 114, SW: 158, W: 208, NW: 190, roof: 438 },
  { city: 'Malang', N: 156, NE: 168, E: 176, SE: 138, S: 109, SW: 154, W: 204, NW: 188, roof: 430 },
  { city: 'Manado', N: 129, NE: 146, E: 159, SE: 135, S: 118, SW: 149, W: 184, NW: 165, roof: 418 },
  { city: 'Medan', N: 124, NE: 141, E: 154, SE: 132, S: 115, SW: 146, W: 178, NW: 160, roof: 414 },
  { city: 'Padang', N: 131, NE: 147, E: 160, SE: 136, S: 117, SW: 149, W: 184, NW: 166, roof: 416 },
  { city: 'Palembang', N: 138, NE: 154, E: 166, SE: 138, S: 115, SW: 150, W: 190, NW: 172, roof: 421 },
  { city: 'Pontianak', N: 130, NE: 146, E: 159, SE: 136, S: 118, SW: 149, W: 184, NW: 165, roof: 418 },
  { city: 'Semarang', N: 156, NE: 170, E: 177, SE: 138, S: 111, SW: 155, W: 205, NW: 191, roof: 434 },
  { city: 'Solo (Surakarta)', N: 158, NE: 171, E: 178, SE: 139, S: 110, SW: 156, W: 207, NW: 192, roof: 436 },
  { city: 'Surabaya', N: 160, NE: 173, E: 181, SE: 141, S: 110, SW: 157, W: 211, NW: 195, roof: 442 },
  { city: 'Tangerang', N: 148, NE: 161, E: 171, SE: 138, S: 112, SW: 152, W: 197, NW: 181, roof: 427 },
  { city: 'Yogyakarta', N: 159, NE: 172, E: 179, SE: 139, S: 110, SW: 156, W: 208, NW: 193, roof: 437 },
];

export const DIRECTIONS: { key: keyof Omit<SniCity, 'city' | 'roof'>; name: string; short: string }[] = [
  { key: 'N', name: 'Utara', short: 'U' },
  { key: 'NE', name: 'Timur Laut', short: 'TL' },
  { key: 'E', name: 'Timur', short: 'T' },
  { key: 'SE', name: 'Tenggara', short: 'TGR' },
  { key: 'S', name: 'Selatan', short: 'S' },
  { key: 'SW', name: 'Barat Daya', short: 'BD' },
  { key: 'W', name: 'Barat', short: 'B' },
  { key: 'NW', name: 'Barat Laut', short: 'BL' },
];

export const SNI_TABEL_1 = [
  { name: 'Beton berat', alpha: 0.91 },
  { name: 'Bata merah', alpha: 0.89 },
  { name: 'Beton ringan', alpha: 0.86 },
  { name: 'Beton ekspos', alpha: 0.61 },
  { name: 'Ubin putih', alpha: 0.58 },
  { name: 'Atap putih', alpha: 0.5 },
  { name: 'Cat aluminium', alpha: 0.4 },
  { name: 'Bata glazur putih', alpha: 0.25 },
];

export const SNI_TABEL_2: { name: string; alpha: number | null }[] = [
  { name: 'Tanpa cat (ekspos)', alpha: null },
  { name: 'Hitam merata', alpha: 0.95 },
  { name: 'Abu-abu tua', alpha: 0.91 },
  { name: 'Cokelat medium', alpha: 0.84 },
  { name: 'Hijau medium', alpha: 0.59 },
  { name: 'Hijau muda', alpha: 0.47 },
  { name: 'Putih semikilap', alpha: 0.3 },
  { name: 'Putih kilap', alpha: 0.25 },
  { name: 'Pernis putih', alpha: 0.21 },
];

export const SNI_TABEL_3 = [
  { name: 'Tanpa kusen (frameless)', u: 0, frameless: true },
  { name: 'Aluminium / logam (U = 8,0)', u: 8.0, frameless: false },
  { name: 'Kayu (U = 3,0)', u: 3.0, frameless: false },
  { name: 'Vinil / plastik (U = 2,0)', u: 2.0, frameless: false },
];

export const SNI_TABEL_4_RUP = [
  { name: 'Permukaan dalam · Emisivitas tinggi (0,120)', r: 0.12 },
  { name: 'Permukaan dalam · Emisivitas rendah / aluminium foil (0,299)', r: 0.299 },
];

export const SNI_TABEL_5 = [
  { name: 'Beton', density: 2400, k: 1.448 },
  { name: 'Beton ringan (AAC)', density: 960, k: 0.303 },
  { name: 'Bata dengan plesteran', density: 1760, k: 0.807 },
  { name: 'Plesteran pasir semen', density: 1837, k: 0.533 },
  { name: 'Papan gipsum', density: 880, k: 0.17 },
  { name: 'Glasswool (insulasi)', density: 32, k: 0.035 },
  { name: 'Granit', density: 2640, k: 2.927 },
];

export const SNI_TABEL_6 = [
  { name: 'Tanpa rongga udara (0)', r: 0, gapMm: 0 },
  { name: 'Emisivitas tinggi · 5 mm (0,110)', r: 0.11, gapMm: 5 },
  { name: 'Emisivitas tinggi · 10 mm (0,148)', r: 0.148, gapMm: 10 },
  { name: 'Emisivitas tinggi · 100 mm (0,160)', r: 0.16, gapMm: 100 },
  { name: 'Emisivitas rendah · 10 mm (0,578)', r: 0.578, gapMm: 10 },
  { name: 'Emisivitas rendah · 100 mm (0,606)', r: 0.606, gapMm: 100 },
];

export interface GlassSpec {
  group: string;
  name: string;
  lt: number;
  sfPct: number;
  sck: number;
  uf: number;
  badgeType?: 'bipv' | 'fire';
  extra?: string;
}

export const GLASS_SPECS: GlassSpec[] = [
  { group: '1. IndoFlot — Clear Float', name: 'IndoFlot Clear (FL) 5 mm', lt: 89, sfPct: 85, sck: 0.97, uf: 5.8 },
  { group: '1. IndoFlot — Clear Float', name: 'IndoFlot Clear (FL) 6 mm', lt: 89, sfPct: 83, sck: 0.96, uf: 5.7 },
  { group: '1. IndoFlot — Clear Float', name: 'IndoFlot Clear (FL) 8 mm', lt: 88, sfPct: 81, sck: 0.93, uf: 5.7 },
  { group: '1. IndoFlot — Clear Float', name: 'IndoFlot Clear (FL) 10 mm', lt: 87, sfPct: 79, sck: 0.91, uf: 5.6 },
  { group: '2. Panasap — Tinted Float', name: 'Panasap Cool Green (CNFL) 6 mm', lt: 77, sfPct: 61, sck: 0.7, uf: 5.7 },
  { group: '2. Panasap — Tinted Float', name: 'Panasap Lite Grey (LGFL) 6 mm', lt: 66, sfPct: 74, sck: 0.85, uf: 5.7 },
  { group: '2. Panasap — Tinted Float', name: 'Panasap Dark Blue (DHFL) 8 mm', lt: 50, sfPct: 52, sck: 0.6, uf: 5.7 },
  { group: '2. Panasap — Tinted Float', name: 'Panasap Euro Grey (GEFL) 8 mm', lt: 36, sfPct: 52, sck: 0.59, uf: 5.7 },
  { group: '3. Stopsol — Reflective', name: 'Stopsol SSBNF 6 mm (#1 Ext)', lt: 43, sfPct: 41, sck: 0.48, uf: 5.7 },
  { group: '3. Stopsol — Reflective', name: 'Stopsol SSDHF 8 mm (#1 Ext)', lt: 34, sfPct: 39, sck: 0.45, uf: 5.7 },
  { group: '3. Stopsol — Reflective', name: 'Stopsol Euro Grey 8 mm (#1 Ext)', lt: 25, sfPct: 40, sck: 0.46, uf: 5.7 },
  { group: '4. Sunergy — Solar Control Low-E', name: 'Sunergy Clear (SNFL) 6 mm (#2)', lt: 69, sfPct: 59, sck: 0.68, uf: 4.0 },
  { group: '4. Sunergy — Solar Control Low-E', name: 'Sunergy Blue Green (SNBN) 8 mm (#2)', lt: 42, sfPct: 36, sck: 0.41, uf: 4.1 },
  { group: '5. Planibel G — Pyrolytic Low-E', name: 'Planibel G (PNGFL) 6 mm (#2)', lt: 81, sfPct: 71, sck: 0.81, uf: 3.7 },
  { group: '6. T-Sunlux — Magnetron Reflective', name: 'T-Sunlux CS-120 On Clear 6 mm (#2)', lt: 22, sfPct: 32, sck: 0.37, uf: 4.9 },
  { group: '6. T-Sunlux — Magnetron Reflective', name: 'T-Sunlux CS-720 On Cool Green 6 mm (#2)', lt: 17, sfPct: 27, sck: 0.31, uf: 5.0 },
  { group: '7. Sunlux Gold — Reflective', name: 'Sunlux Gold SS 30/35 Tempered 6 mm (#2)', lt: 30, sfPct: 36, sck: 0.41, uf: 4.5 },
  { group: '8. Stopray — Double Glazing Low-E', name: 'Stopray 6mm VISION 40T + 12AS + 6Clear', lt: 40, sfPct: 22, sck: 0.25, uf: 1.6 },
  { group: '8. Stopray — Double Glazing Low-E', name: 'Stopray 6mm VISION 52T + 12AS + 6Clear', lt: 50, sfPct: 27, sck: 0.32, uf: 1.6 },
  { group: '8. Stopray — Double Glazing Low-E', name: 'Stopray 8mm VISION 38T + 12AS + 6Clear', lt: 37, sfPct: 21, sck: 0.24, uf: 1.5 },
  {
    group: '9. SUNJOULE — BIPV Glazing (AGC)',
    name: 'SUNJOULE Vision (Semitransparan · 180 Wp/m²)',
    lt: 35,
    sfPct: 28,
    sck: 0.32,
    uf: 5.2,
    badgeType: 'bipv',
    extra:
      'BIPV Semitransparan · Daya maks. 180 Wp/m² · Reduksi CO₂ ~85 kg/m²/tahun · Sertifikasi SNI IEC 61215 · Garansi daya 90% (tahun 1–10).',
  },
  {
    group: '9. SUNJOULE — BIPV Glazing (AGC)',
    name: 'SUNJOULE Colour (Buram Kustom · 150 Wp/m²)',
    lt: 0,
    sfPct: 14,
    sck: 0.16,
    uf: 5.1,
    badgeType: 'bipv',
    extra:
      'BIPV Buram warna kustom · Daya maks. 150 Wp/m² · Reduksi CO₂ ~40 kg/m²/tahun · Aplikasi spandrel, cladding, dan atap · SNI IEC 61215.',
  },
  {
    group: '10. Pyrobel — Fire-Resistant Glass',
    name: 'Pyrobel(ite) EI30 / EI60 (Tahan Api 30–60 Menit)',
    lt: 82,
    sfPct: 62,
    sck: 0.71,
    uf: 4.7,
    badgeType: 'fire',
    extra:
      'Kaca tahan api penuh EI30–EI60 (EN 13501-2: rata-rata T ≤ 140 °C) · Dua arah · C2C Silver · EN 12600.',
  },
  {
    group: '10. Pyrobel — Fire-Resistant Glass',
    name: 'Pyrobel-T XXL EW20–120 (LT 87%, 100% HST)',
    lt: 87,
    sfPct: 66,
    sck: 0.76,
    uf: 4.8,
    badgeType: 'fire',
    extra:
      'Kaca tahan api tempered ukuran besar (2 m × 4,5 m) · LT 87% · 100% Heat Soak Tested · EN 12600 Kelas 1B1.',
  },
];

export const SHADING_OPTIONS = [
  { name: 'Tanpa peneduh luar (1,00)', sceff: 1.0 },
  { name: 'Overstek horizontal 90 cm (0,72)', sceff: 0.72 },
  { name: 'Sirip vertikal / balkon 1,2 m (0,56)', sceff: 0.56 },
  { name: 'Egg-crate / selubung sekunder (0,44)', sceff: 0.44 },
  { name: 'Kisi peneduh kinerja tinggi (0,34)', sceff: 0.34 },
];

export type EnvelopeTypologyKey =
  | 'office'
  | 'hospital'
  | 'residential'
  | 'hotel'
  | 'retail'
  | 'education';

export interface EnvelopeTypologySpec {
  key: EnvelopeTypologyKey;
  name: string;
  shortName: string;
  ottvTarget: number; // W/m² (SI)
  rttvTarget: number; // W/m² with skylight (SI)
  rttvOpaqueTarget: number; // W/m² without skylight / opaque roof (SI)
  wwrBenchmark: string;
  standardRef: string;
  note: string;
}

export const SNI_ENVELOPE_TYPOLOGIES: EnvelopeTypologySpec[] = [
  {
    key: 'office',
    name: 'Perkantoran (Office)',
    shortName: 'Perkantoran',
    ottvTarget: 35,
    rttvTarget: 35,
    rttvOpaqueTarget: 10,
    wwrBenchmark: '30%–40%',
    standardRef: 'SNI 6389:2020 Pasal 4.3 & 4.4',
    note: 'Ambang standar nasional gedung ber-AC operasional siang hari (batas atas SNI 35 W/m²).',
  },
  {
    key: 'hospital',
    name: 'Rumah Sakit (Hospital)',
    shortName: 'Rumah Sakit',
    ottvTarget: 30,
    rttvTarget: 25,
    rttvOpaqueTarget: 8,
    wwrBenchmark: '20%–30%',
    standardRef: 'SNI 6389:2020 · Kalibrasi Klinis 24/7',
    note: 'Operasional HVAC klinis 24 jam menuntut target selubung lebih ketat dari batas atas 35 W/m².',
  },
  {
    key: 'residential',
    name: 'Hunian / Apartemen (Residential)',
    shortName: 'Hunian / Apartemen',
    ottvTarget: 32,
    rttvTarget: 30,
    rttvOpaqueTarget: 10,
    wwrBenchmark: '25%–35%',
    standardRef: 'SNI 6389:2020 · Target Hunian Tropis',
    note: 'Mengurangi akumulasi panas sore–malam pada unit hunian bertingkat dan ruang tidur.',
  },
  {
    key: 'hotel',
    name: 'Hotel & Akomodasi (Hotel)',
    shortName: 'Hotel',
    ottvTarget: 33,
    rttvTarget: 30,
    rttvOpaqueTarget: 9,
    wwrBenchmark: '30%–40%',
    standardRef: 'SNI 6389:2020 · Kalibrasi Perhotelan',
    note: 'Okupansi 24 jam dengan puncak beban pendinginan sore–malam; prioritaskan kontrol radiasi barat.',
  },
  {
    key: 'retail',
    name: 'Pusat Perbelanjaan / Ritel (Commercial)',
    shortName: 'Ritel / Mal',
    ottvTarget: 35,
    rttvTarget: 35,
    rttvOpaqueTarget: 10,
    wwrBenchmark: '20%–35%',
    standardRef: 'SNI 6389:2020 Pasal 4.3 & 4.4',
    note: 'Batas standar SNI 6389:2020 untuk bangunan komersial ritel dan atrium ber-skylight.',
  },
  {
    key: 'education',
    name: 'Pendidikan / Kampus (Education)',
    shortName: 'Pendidikan',
    ottvTarget: 32,
    rttvTarget: 28,
    rttvOpaqueTarget: 9,
    wwrBenchmark: '25%–35%',
    standardRef: 'SNI 6389:2020 · Target Kampus Hijau',
    note: 'Menyeimbangkan pencahayaan alami ruang kelas dengan peneduh eksternal rendah radiasi.',
  },
];

export type IkeTypeKey = 'office' | 'hospital' | 'mall' | 'hotel' | 'edu' | 'nonac';

export interface IkeCriteriaItem {
  key: IkeTypeKey;
  name: string;
  se: number;
  ef: number;
  ce: number;
}

export const IKE_CRITERIA: IkeCriteriaItem[] = [
  { key: 'office', name: 'Perkantoran (Ber-AC)', se: 8.5, ef: 14.0, ce: 18.5 },
  { key: 'hospital', name: 'Rumah Sakit (Ber-AC)', se: 15.0, ef: 20.0, ce: 25.0 },
  { key: 'mall', name: 'Pusat Perbelanjaan (Ber-AC)', se: 14.5, ef: 19.5, ce: 24.5 },
  { key: 'hotel', name: 'Hotel / Apartemen (Ber-AC)', se: 12.0, ef: 16.5, ce: 21.0 },
  { key: 'edu', name: 'Gedung Pendidikan / Kampus (Ber-AC)', se: 7.5, ef: 12.5, ce: 17.0 },
  { key: 'nonac', name: 'Bangunan Non-AC (Ventilasi Alami)', se: 1.5, ef: 3.5, ce: 5.5 },
];

export interface LoadDbItem {
  name: string;
  watt: number;
  qty: number;
  hours: number;
  days: number;
}

export const IKE_LOAD_DATABASE: Record<IkeTypeKey, { equip: LoadDbItem[]; util: LoadDbItem[] }> = {
  hospital: {
    equip: [
      { name: 'MRI 1,5 Tesla (operasional dan chiller)', watt: 18000, qty: 1, hours: 10, days: 26 },
      { name: 'CT Scan Multi-Slice', watt: 8500, qty: 1, hours: 8, days: 26 },
      { name: 'Autoklaf sterilisasi CSSD', watt: 12000, qty: 2, hours: 6, days: 30 },
      { name: 'Mesin hemodialisis (HD)', watt: 1500, qty: 10, hours: 10, days: 26 },
      { name: 'Ventilator dan monitor pasien ICU', watt: 350, qty: 16, hours: 24, days: 30 },
      { name: 'Inkubator NICU dan penghangat bayi', watt: 650, qty: 6, hours: 24, days: 30 },
      { name: 'Freezer vaksin dan bank darah', watt: 900, qty: 4, hours: 24, days: 30 },
    ],
    util: [
      { name: 'Lift pasien / bed elevator (15 kW)', watt: 15000, qty: 2, hours: 12, days: 30 },
      { name: 'Sentral gas medis dan pompa vakum', watt: 5500, qty: 2, hours: 18, days: 30 },
      { name: 'Pengolahan air RO (HD dan laboratorium)', watt: 4200, qty: 1, hours: 14, days: 30 },
      { name: 'IPAL medis dan blower aerasi', watt: 3800, qty: 1, hours: 24, days: 30 },
      { name: 'Exhaust ruang isolasi / ruang operasi HEPA', watt: 2200, qty: 4, hours: 24, days: 30 },
    ],
  },
  office: {
    equip: [
      { name: 'Komputer kerja dan monitor LED', watt: 180, qty: 80, hours: 9, days: 22 },
      { name: 'Rak server, penyimpanan data, dan UPS', watt: 3500, qty: 2, hours: 24, days: 30 },
      { name: 'Printer laser / mesin fotokopi multifungsi', watt: 900, qty: 5, hours: 4, days: 22 },
      { name: 'Dispenser air dan peralatan pantry', watt: 450, qty: 6, hours: 10, days: 22 },
    ],
    util: [
      { name: 'Lift penumpang (11 kW)', watt: 11000, qty: 2, hours: 8, days: 22 },
      { name: 'Pompa pendorong air bersih', watt: 2200, qty: 2, hours: 6, days: 26 },
      { name: 'Exhaust fan basemen dan toilet', watt: 1500, qty: 4, hours: 10, days: 22 },
      { name: 'STP dan pompa air limbah', watt: 1800, qty: 1, hours: 12, days: 30 },
    ],
  },
  mall: {
    equip: [
      { name: 'Pendingin etalase / chiller gerai F&B', watt: 1200, qty: 20, hours: 16, days: 30 },
      { name: 'Videotron dan papan informasi digital atrium', watt: 4500, qty: 2, hours: 12, days: 30 },
      { name: 'Perangkat kasir POS dan audio sentral', watt: 300, qty: 35, hours: 12, days: 30 },
    ],
    util: [
      { name: 'Eskalator (7,5 kW)', watt: 7500, qty: 6, hours: 12, days: 30 },
      { name: 'Lift pengunjung dan lift barang', watt: 12000, qty: 3, hours: 12, days: 30 },
      { name: 'Pompa hidran / jockey dan STP', watt: 3500, qty: 2, hours: 12, days: 30 },
    ],
  },
  hotel: {
    equip: [
      { name: 'Minibar, TV, dan ketel listrik kamar', watt: 120, qty: 120, hours: 12, days: 30 },
      { name: 'Peralatan dapur komersial dan ruang pendingin', watt: 8500, qty: 2, hours: 14, days: 30 },
      { name: 'Mesin cuci dan pengering industri', watt: 6500, qty: 2, hours: 8, days: 30 },
    ],
    util: [
      { name: 'Pompa kalor air panas sentral', watt: 9000, qty: 2, hours: 12, days: 30 },
      { name: 'Lift tamu dan lift servis', watt: 11000, qty: 2, hours: 12, days: 30 },
      { name: 'Pompa kolam renang dan booster', watt: 3000, qty: 2, hours: 10, days: 30 },
    ],
  },
  edu: {
    equip: [
      { name: 'Komputer laboratorium dan proyektor kelas', watt: 220, qty: 60, hours: 7, days: 22 },
      { name: 'Server akademik dan jaringan Wi-Fi kampus', watt: 2200, qty: 1, hours: 24, days: 30 },
    ],
    util: [
      { name: 'Lift gedung perkuliahan', watt: 9000, qty: 1, hours: 7, days: 22 },
      { name: 'Pompa air bersih dan exhaust laboratorium', watt: 1800, qty: 2, hours: 8, days: 22 },
    ],
  },
  nonac: {
    equip: [
      { name: 'Kipas angin dinding / plafon', watt: 65, qty: 24, hours: 8, days: 24 },
      { name: 'Komputer dan peralatan administrasi', watt: 160, qty: 10, hours: 8, days: 22 },
    ],
    util: [{ name: 'Pompa sumur dan tandon air', watt: 750, qty: 2, hours: 4, days: 30 }],
  },
};
