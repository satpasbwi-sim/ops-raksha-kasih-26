/* ==========================================================================
   KONFIGURASI OPERASIONAL OPS RAKSHA KASIH-2026 / NATARU 2026/2027
   Acuan: Paparan 5 Buffer Zone, Renops ASDP Ketapang, & SKB Resmi 24 Nov 2026
   ========================================================================== */

export const APP_VERSION = '1.0.0-raksha26';

/**
 * Konfigurasi proyek Firebase Cloud Firestore (ops-raksha-kasih-26, Region Jakarta asia-southeast2)
 * tertanam permanen agar seluruh HP 5 Posko & Posko Terpadu otomatis sinkron real-time.
 */
export const DEFAULT_FIREBASE_CONFIG = {
  apiKey: 'AIzaSyAagefOLCwakN_k3G3A3TZyPiNj0lQFOGQ',
  authDomain: 'ops-raksha-kasih-26.firebaseapp.com',
  projectId: 'ops-raksha-kasih-26',
  storageBucket: 'ops-raksha-kasih-26.firebasestorage.app',
  messagingSenderId: '375235777778',
  appId: '1:375235777778:web:4884c49ef73ab515bdec6b'
};

/**
 * URL Web App Google Apps Script untuk Rekapitulasi Otomatis ke Spreadsheet
 * "Rekapitulasi Otomatis PWA - Ops Raksha Kasih 2026 (5 Buffer Zone)" di Drive Ops Raksha Kasih'26.
 */
export const DEFAULT_SHEETS_WEBHOOK_URL = 'https://script.google.com/macros/s/AKfycbxZ3Z8xcReEAH9r107AP4kH_W4OZOWOwoTUXvEiVzsQCk3G9gV3AkaD_kcFnFjX9PCu/exec';

/**
 * URL langsung Google Spreadsheet Rekapitulasi Otomatis PWA (untuk tombol pintas Posko Terpadu).
 */
export const DEFAULT_SHEETS_SPREADSHEET_URL = 'https://docs.google.com/spreadsheets/d/1YVZokH2nxBPGpCukSeGe1ZvU0wi_J-aJ2DDuh2Z-5Ss/edit';

export const ROLES = [
  {
    id: 'POSKO',
    short: 'POSKO',
    name: 'Posko Terpadu / Pimpinan',
    subtitle: 'Dashboard Global 5 BZ, Dispatch Pre-Call T-20, Early Warning & Parameter',
    badgeClass: 'gold',
    isPosko: true,
    defaultPin: '2026'
  },
  {
    id: 'HRM',
    short: 'POS H',
    name: 'Pos H — Lahan Pak Hermanto',
    subtitle: 'Pintu Pemilahan Gol. VII–IX (±7,1 km • 375 Truk • Kanan Jalan / Crossing)',
    badgeClass: 'red',
    bz: 'HRM',
    defaultPin: '1111'
  },
  {
    id: 'SRT',
    short: 'POS S',
    name: 'Pos S — Terminal Sritanjung',
    subtitle: 'Urutan 3 Logistik & Batas Geofencing 2,65 km (±4 km • Kanan Jalan / Crossing)',
    badgeClass: 'amber',
    bz: 'SRT',
    defaultPin: '2222'
  },
  {
    id: 'PSR',
    short: 'POS P',
    name: 'Pos P — PT. Pusri / UPP Meneng',
    subtitle: 'Urutan 2 Logistik Prioritas (±1,6 km • 227–250 Truk • Kiri Jalan)',
    badgeClass: '',
    bz: 'PSR',
    defaultPin: '3333'
  },
  {
    id: 'BLS',
    short: 'POS B',
    name: 'Pos B — Dermaga Bulusan',
    subtitle: 'Urutan 1 Siap Muat ASDP (±500 m • 350–450 Truk • Kiri Jalan)',
    badgeClass: 'green',
    bz: 'BLS',
    defaultPin: '4444'
  },
  {
    id: 'GWD',
    short: 'POS G',
    name: 'Pos G — Grand Watu Dodol (GWD)',
    subtitle: 'Khusus Kendaraan Kecil / Penumpang (±7 km • 150 KK • EV <50% + UPPKB)',
    badgeClass: 'green',
    bz: 'GWD',
    defaultPin: '5555'
  },
  {
    id: 'TIM_URAI',
    short: 'URAI',
    name: 'Tim Urai & Penyekatan Mobile',
    subtitle: '12 Personel Patroli • Cegah Ngeblong, Kawal Darurat, & Early Warning Hulu',
    badgeClass: '',
    isTimUrai: true,
    defaultPin: '1100'
  }
];

export const BUFFER_ZONES = {
  HRM: {
    code: 'HRM',
    cardPrefix: 'H',
    name: 'Lahan Pak Hermanto',
    shortName: 'Hermanto',
    purpose: 'Filter Prioritas SKB, Zona 1 (Gol. VI Sumbu 2) & Zona 2 (Gol. VII Tronton)',
    defaultCapacity: 375,
    capacityNote: '±375 Truk Besar',
    distance: '7,1 km',
    travelMin: 15,
    roadSide: 'KANAN jalan dari arah Surabaya (Wajib Pengamanan Crossing)',
    crossingRisk: true,
    personnel: '6 Personel (1 Posko)',
    nextBz: 'SRT',
    nextLabel: 'Terminal Sritanjung (SRT)',
    vehicleGroup: 'TRUK',
    zones: [
      { id: 'ZONA 1', label: 'ZONA 1', sub: 'Gol. VI (Sumbu 2)', color: 'red', order: 1 },
      { id: 'ZONA 2', label: 'ZONA 2', sub: 'Gol. VII (Tronton)', color: 'green', order: 2 }
    ],
    releaseOrderNote: 'Prioritas SKB lolos langsung ke ASDP. Pelepasan parkir ke Sritanjung wajib urut: ZONA 1 → ZONA 2.',
    fieldWarning: 'Filter SKB di gerbang: Prioritas lolos langsung ke ASDP. Parkir: Gol. VI → ZONA 1, Gol. VII → ZONA 2. Keluar/masuk konvoi 10–15 truk (kanan jalan).'
  },
  SRT: {
    code: 'SRT',
    cardPrefix: 'S',
    name: 'Terminal Sritanjung',
    shortName: 'Sritanjung',
    purpose: 'Antrean Jalur Linear Truk Besar & Batas Geofencing 2,65 km',
    defaultCapacity: 60,
    capacityNote: '60 Truk (Peta ASDP: s.d. 200 Truk — bisa diubah di Parameter)',
    distance: '4,0 km',
    travelMin: 6,
    roadSide: 'KANAN jalan dari arah Surabaya (Wajib Pengamanan Crossing)',
    crossingRisk: true,
    personnel: '12 Personel (2 Posko: Masuk & Keluar)',
    nextBz: 'PSR',
    nextLabel: 'PT. Pusri / UPP Meneng (PSR)',
    vehicleGroup: 'TRUK',
    zones: [
      { id: 'JALUR 1', label: 'JALUR ANTRE', sub: 'Masuk → Parkir → Keluar Pusri', color: 'red', order: 1 }
    ],
    releaseOrderNote: 'Antrean linear mengikuti jalur petugas dari Pintu Masuk ke Pintu Keluar menuju Pusri.',
    fieldWarning: 'Acuan batas tiket 2,65 km. Ikuti jalur linear Pintu Masuk → Area Parkir → Pintu Keluar ke Pusri. Larang >4 m masuk Jalur Lingkar Farly.'
  },
  PSR: {
    code: 'PSR',
    cardPrefix: 'P',
    name: 'PT. Pusri / UPP Meneng',
    shortName: 'Pusri',
    purpose: 'Zona 1 (Gol. VII Tronton) & Zona 2–4 (Gol. VI Sumbu 2)',
    defaultCapacity: 227,
    capacityNote: '227 Truk (Puncak 250 Truk)',
    distance: '1,6 km',
    travelMin: 5,
    roadSide: 'Kiri jalan dari arah Surabaya',
    crossingRisk: false,
    personnel: '6 Personel (1 Posko)',
    nextBz: 'BLS',
    nextLabel: 'Dermaga Bulusan (BLS)',
    vehicleGroup: 'TRUK',
    zones: [
      { id: 'ZONA 1', label: 'ZONA 1', sub: 'Gol. VII (Tronton)', color: 'green', order: 1 },
      { id: 'ZONA 2', label: 'ZONA 2', sub: 'Gol. VI (Sumbu 2)', color: 'red', order: 2 },
      { id: 'ZONA 3', label: 'ZONA 3', sub: 'Gol. VI (Sumbu 2)', color: 'red', order: 3 },
      { id: 'ZONA 4', label: 'ZONA 4', sub: 'Gol. VI (Sumbu 2)', color: 'red', order: 4 }
    ],
    releaseOrderNote: 'Masuk: Gol. VII → ZONA 1; Gol. VI → ZONA 2, 3, 4. Pelepasan ke Bulusan wajib urut: ZONA 1 → 2 → 3 → 4.',
    fieldWarning: 'Penempatan: Gol. VII Tronton di ZONA 1; Gol. VI Sumbu 2 di ZONA 2–4. Pelepasan menuju Bulusan wajib berurutan mulai ZONA 1 sampai ZONA 4.'
  },
  BLS: {
    code: 'BLS',
    cardPrefix: 'B',
    name: 'Dermaga Bulusan',
    shortName: 'Bulusan',
    purpose: '3 Zona Siap Muat ASDP Ketapang (Zona 1 → Zona 2 → Zona 3)',
    defaultCapacity: 450,
    capacityNote: '350 Truk normal / 450 Truk puncak (Tidak untuk sandar kapal)',
    distance: '500 m',
    travelMin: 1,
    roadSide: 'Kiri jalan dari arah Surabaya',
    crossingRisk: false,
    personnel: '6 Personel (1 Posko)',
    nextBz: 'ASDP',
    nextLabel: 'Pelabuhan ASDP Ketapang',
    vehicleGroup: 'TRUK',
    zones: [
      { id: 'ZONA 1', label: 'ZONA 1', sub: 'Keluar Pertama', color: 'red', order: 1 },
      { id: 'ZONA 2', label: 'ZONA 2', sub: 'Keluar Kedua', color: 'red', order: 2 },
      { id: 'ZONA 3', label: 'ZONA 3', sub: 'Keluar Ketiga', color: 'red', order: 3 }
    ],
    releaseOrderNote: 'Saat ASDP lengang, pelepasan wajib berurutan: ZONA 1 terlebih dahulu → ZONA 2 → ZONA 3.',
    fieldWarning: 'Pelepasan menuju Pelabuhan ASDP wajib berurutan mulai ZONA 1, diikuti ZONA 2 dan ZONA 3. Dermaga Bulusan tidak untuk sandar kapal.'
  },
  GWD: {
    code: 'GWD',
    cardPrefix: 'G',
    name: 'Grand Watu Dodol (GWD)',
    shortName: 'GWD',
    purpose: 'Khusus Kendaraan Kecil / Roda 4 (Pintu Masuk → Jalur GWD → ASDP)',
    defaultCapacity: 150,
    capacityNote: '±150 Kendaraan Kecil (+ Cadangan UPPKB Watudodol)',
    distance: '7,0 km',
    travelMin: 13,
    roadSide: 'Kiri jalan dari arah Surabaya',
    crossingRisk: false,
    personnel: '6 Personel (1 Posko)',
    nextBz: 'ASDP',
    nextLabel: 'Pelabuhan ASDP Ketapang',
    vehicleGroup: 'KECIL',
    zones: [
      { id: 'JALUR R4', label: 'JALUR R4', sub: 'Kendaraan Kecil / EV', color: 'amber', order: 1 }
    ],
    releaseOrderNote: 'Diisi saat parkiran R4 ASDP padat; dilepas bertahap ke ASDP begitu parkiran R4 lengang.',
    fieldWarning: 'Cek baterai mobil listrik (EV) wajib <50%. Jika GWD penuh/cuaca buruk, alihkan ke UPPKB Watudodol.'
  }
};

export const BZ_ORDER = ['HRM', 'SRT', 'PSR', 'BLS', 'GWD'];
export const TRUCK_BZ_ORDER = ['HRM', 'SRT', 'PSR', 'BLS'];

export const LINTASAN_LIST = [
  {
    id: 'KETAPANG',
    name: 'Lintasan 1: Ketapang – Gilimanuk',
    short: 'Ketapang–Gilimanuk',
    detail: 'Gol. I–VIa (Prioritas MB) & Gol. IVb/VII–IX Prioritas (LCM)'
  },
  {
    id: 'JANGKAR',
    name: 'Lintasan 2: Jangkar – Celukan Bawang',
    short: 'Jangkar–C. Bawang',
    detail: 'Pengalihan Truk Gol. Vb & VIb dari arah SITUBONDO (18–31 Des 12.00 WIB)'
  },
  {
    id: 'TANJUNG_WANGI',
    name: 'Lintasan 3: Tanjung Wangi – Celukan Bawang',
    short: 'T. Wangi–C. Bawang',
    detail: 'Pengalihan Truk Gol. Vb & VIb dari arah JEMBER (18–30 Des 12.00 WIB)'
  },
  {
    id: 'LOMBOK',
    name: 'Lintas NTB: Tanjung Wangi–Gilimas / Jangkar–Lembar',
    short: 'T. Wangi/Jangkar–Lombok',
    detail: 'Angkutan barang tujuan NTB/Lombok'
  }
];

export const GOLONGAN_LIST = [
  { code: 'Gol. I–III', label: 'Gol. I–III (Sepeda / Motor / Roda 3)', isPassenger: true },
  { code: 'Gol. IVa', label: 'Gol. IVa (Mobil Penumpang / Sedan / MPV ≤5m)', isPassenger: true },
  { code: 'Gol. IVb', label: 'Gol. IVb (Pikap / Boks ≤5m)', isPassenger: false },
  { code: 'Gol. Va/VIa', label: 'Gol. Va / VIa (Bus Sedang & Bus Besar)', isPassenger: true },
  { code: 'Gol. Vb', label: 'Gol. Vb (Truk Sedang / Tangki 5–7m)', isRedirectable: true },
  { code: 'Gol. VIb', label: 'Gol. VIb (Truk Besar / Tangki 7–10m)', isRedirectable: true },
  { code: 'Gol. VII', label: 'Gol. VII (Truk Tronton 10–12m • SKB)', isRestricted: true },
  { code: 'Gol. VIII', label: 'Gol. VIII (Truk Tronton / Alat Berat 12–16m • SKB)', isRestricted: true },
  { code: 'Gol. IX', label: 'Gol. IX (Tronton / Gandengan >16m • SKB)', isRestricted: true }
];

export const EARLY_WARNING_SOURCES = [
  { id: 'TOL_BESUKI', label: 'Exit Tol Fungsional SS Besuki / Paiton', defaultEta: 150 },
  { id: 'SITUBONDO', label: 'Polres Situbondo / Jalur Pantura Baluran', defaultEta: 120 },
  { id: 'JEMBER', label: 'Polres Jember / Jalur Selatan Gumitir', defaultEta: 150 },
  { id: 'KALIBARU', label: 'Pos UPPKB Kalibaru Manis (Rest Area Selatan)', defaultEta: 110 },
  { id: 'PROBOLINGGO', label: 'Polres Probolinggo / Exit Tol Gending', defaultEta: 180 }
];

export const EXEMPT_GOODS_15 = [
  'Beras', 'Tepung Terigu/Gandum/Tapioka', 'Jagung', 'Gula',
  'Sayur & Buah-buahan', 'Daging', 'Ikan', 'Daging Unggas',
  'Minyak Goreng & Mentega', 'Susu', 'Telur', 'Garam',
  'Kedelai', 'Bawang', 'Cabai',
  'BBM / BBG', 'Hantaran Uang', 'Hewan Ternak', 'Pupuk',
  'Penanganan Bencana Alam', 'Pakan Ternak'
];

export const EMERGENCY_CONTACTS = [
  { label: 'Call Center Polri (24 Jam)', number: '110', href: 'tel:110' },
  { label: 'PT ASDP Indonesia Ferry', number: '191', href: 'tel:191' },
  { label: 'NTMC Korlantas Polri', number: '1500669', href: 'tel:1500669' },
  { label: 'Kementerian Perhubungan', number: '151', href: 'tel:151' },
  { label: 'Kementerian PU', number: '158', href: 'tel:158' },
  { label: 'Command Center Bina Marga (WA)', number: '0822-8885-8884', href: 'https://wa.me/6282288858884' },
  { label: 'PT Jasa Marga', number: '133', href: 'tel:133' }
];

export const DEFAULT_PARAMS = {
  agingCapMin: 180,
  fullThresholdPct: 80,
  warnThresholdPct: 60,
  dripReleaseMin: 15,
  sembakoQuotaPct: 30,
  capacities: {
    BLS: 450,
    PSR: 227,
    SRT: 60,
    HRM: 375,
    GWD: 150
  }
};
