/* ==========================================================================
   KONFIGURASI OPERASIONAL OPS RAKSHA KASIH-2026 / NATARU 2026/2027
   Acuan: Paparan 5 Buffer Zone, Renops ASDP Ketapang, & SKB Resmi 24 Nov 2026
   ========================================================================== */

export const APP_VERSION = '1.0.0-raksha26';

/**
 * Tempel konfigurasi proyek Firebase Anda di sini (atau atur langsung dari menu
 * Admin -> Koneksi Firebase di dalam aplikasi PWA tanpa edit kode).
 */
export const DEFAULT_FIREBASE_CONFIG = null;
/* Contoh format jika ingin langsung hardcode sebelum deploy:
export const DEFAULT_FIREBASE_CONFIG = {
  apiKey: "...",
  authDomain: "proyek-anda.firebaseapp.com",
  projectId: "proyek-anda",
  storageBucket: "proyek-anda.firebasestorage.app",
  messagingSenderId: "...",
  appId: "..."
};
*/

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
    purpose: 'Pintu Pemilahan Truk Gol. VII–IX & Prioritas Sembako',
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
    fieldWarning: 'Lakukan Checklist 30 Detik & Spot-Check Fisik Bak untuk cegah kamuflase muatan. Pelepasan konvoi terukur 10–15 unit karena manuver crossing kanan jalan.'
  },
  SRT: {
    code: 'SRT',
    cardPrefix: 'S',
    name: 'Terminal Sritanjung',
    shortName: 'Sritanjung',
    purpose: 'Urutan 3 Logistik Prioritas & Acuan Geofencing 2,65 km',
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
    fieldWarning: 'Acuan radius larangan tiket online (Geofencing 2,65 km). Amankan manuver crossing kanan jalan secara konvoi 10–15 unit & larang kendaraan >4 m masuk Jalur Lingkar Farly.'
  },
  PSR: {
    code: 'PSR',
    cardPrefix: 'P',
    name: 'PT. Pusri / UPP Meneng',
    shortName: 'Pusri',
    purpose: 'Urutan 2 Logistik Prioritas (Gol. VI Sumbu 2 & Gol. VII Tronton)',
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
    fieldWarning: 'Menampung limpahan dari Bulusan. Kendaraan ber-Kartu Hijau (Prioritas) tetap didahulukan saat pergeseran estafet ke Bulusan.'
  },
  BLS: {
    code: 'BLS',
    cardPrefix: 'B',
    name: 'Dermaga Bulusan',
    shortName: 'Bulusan',
    purpose: 'Urutan 1 Logistik Siap Muat & Penyangga Arah Selatan (Jember)',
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
    fieldWarning: 'Kantong terdekat pelabuhan (±1 menit). Dermaga Bulusan TIDAK beroperasi sandar kapal—fokus pelepasan bertahap ke gerbang ASDP sesuai slot dermaga.'
  },
  GWD: {
    code: 'GWD',
    cardPrefix: 'G',
    name: 'Grand Watu Dodol (GWD)',
    shortName: 'GWD',
    purpose: 'Khusus Kendaraan Kecil / Penumpang (Mobil Pribadi, Travel, Bus)',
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
    fieldWarning: 'Normalnya mobil penumpang langsung ke pelabuhan; alihkan ke GWD saat antrean padat. Cek kendaraan listrik (EV) baterai WAJIB <50%. Jika GWD penuh/cuaca buruk, alihkan ke UPPKB Watudodol.'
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
