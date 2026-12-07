# RENCANA KERJA DAN TEKNIS PELAKSANAAN
## Sistem Aplikasi PWA "Pantau Raksha Kasih '26" — Pengendalian 5 Buffer Zone Pelabuhan ASDP Ketapang
**Satlantas Polresta Banyuwangi • Operasi Kepolisian Terpusat "Raksha Kasih-2026" & Nataru 2026/2027**

---

## 1. Latar Belakang & Dasar Hukum

Pelabuhan Penyeberangan ASDP Ketapang merupakan simpul utama pergerakan Jawa–Bali dengan proyeksi kenaikan volume kendaraan **+5% (Ketapang)** dan **+3% (Gilimanuk)** pada masa libur Natal 2026 dan Tahun Baru 2027. Sementara itu, kapasitas sandar dermaga masih menghadapi keterbatasan akibat belum beroperasinya Dermaga Bulusan untuk sandar kapal, pembangunan Dermaga MB V Ketapang, serta perbaikan Dermaga MB II Gilimanuk.

Guna mencegah penumpukan kendaraan di depan gerbang pelabuhan serta menghilangkan ketergantungan tunggal pada komunikasi radio HT, Satlantas Polresta Banyuwangi mengembangkan aplikasi **Progressive Web App (PWA) "Pantau Raksha Kasih '26"** sebagai kontrol ganda (*real-time digital monitoring*) yang sederhana, cepat (2 ketukan selesai), dan dapat dioperasikan langsung dari HP anggota di 5 kantung parkir (*buffer zone*) serta monitor Posko Terpadu.

**Dasar Operasional & Hukum:**
1. **SKB Resmi Nataru 2026/2027 (24 November 2026):** Dirjen Hubdat `KP-DRJD 7091 Tahun 2026`, Plt. Dirjen Hubla `HK.201/11/14/DJPL/2026`, Dirjen Bina Marga `67/KPTS/Db/2026`, dan Kakorlantas Polri `Kep/157/XI/2026`.
2. **Paparan Kesiapan 5 Buffer Zone** Satlantas Polresta Banyuwangi.
3. **Rencana Operasional PT ASDP Indonesia Ferry (Persero) Cabang Ketapang** Nataru 2026/2027.
4. **PPRN Kesiapan Pengamanan Natal 2026 & Tahun Baru 2027** Polresta Banyuwangi.

---

## 2. Alamat Sistem & Arsitektur Teknis (Biaya Rp 0 / Gratis)

| Komponen | Spesifikasi Teknis | Biaya |
| :--- | :--- | :---: |
| **Aplikasi PWA Publik** | `https://satpasbwi-sim.github.io/ops-raksha-kasih-26/` (GitHub Pages HTTPS) | **Rp 0** |
| **Repository Kode Sumber** | `https://github.com/satpasbwi-sim/ops-raksha-kasih-26` | **Rp 0** |
| **Database Real-Time** | **Firebase Cloud Firestore — Spark Plan** (kuota gratis 50.000 baca & 20.000 tulis/hari; kebutuhan riil 66–100 personel hanya ~1.500–5.000/hari) | **Rp 0** |
| **Keamanan & Akses** | Firebase Anonymous Authentication + `firestore.rules` (validasi ketat struktur data & perlindungan audit) | **Rp 0** |
| **Ketahanan Lapangan** | **Offline-First** (Service Worker v2.1 + `persistentLocalCache` Firestore): jika sinyal BTS di Wongsorejo/GWD/Hermanto putus, input tetap tersimpan di HP dan tersinkronisasi otomatis saat sinyal pulih | **Bawaan** |
| **Perangkat Anggota** | HP Android (Chrome) atau iPhone (Safari) tanpa instalasi Play Store/App Store (< 500 KB) | **HP Personel** |

---

## 3. Pembagian 5 Kantung Parkir, Kekuatan Personel & Alur Estafet

Total kekuatan pengamanan kawasan Ketapang: **66 personel** (3 regu × 22 personel, sistem shift 12 jam: Dinas Siang `07.00–19.00 WIB` & Dinas Malam `19.00–07.00 WIB`) + **12 personel Tim Urai** bermotor + BKO Ditlantas Polda Jatim.

| Kode Pos | Lokasi Kantung Parkir | Jarak ke ASDP | Kapasitas Target | Peruntukan & Fungsi Lapangan | Arah Pergeseran Estafet |
| :---: | :--- | :---: | :---: | :--- | :--- |
| **Pos H** | Lahan Pak Hermanto *(Kanan Jalan)* | ±7,1 km (15 mnt) | 375 Truk | **Pintu Pemilahan Gol. VII–IX:** Kartu Hijau (sembako/BBM) lolos; non-prioritas/kamuflase **ditahan**. Wajib pengamanan *crossing* kanan jalan. | → Pos S (Sritanjung) |
| **Pos S** | Terminal Sritanjung *(Kanan Jalan)* | ±4,0 km (6 mnt) | 60–200 Truk | **Urutan 3 Logistik** & titik acuan **Geofencing Tiket 2,65 km**. Wajib pengamanan *crossing* kanan jalan & larangan >4 m di Lingkar Farly. | → Pos P (Pusri) |
| **Pos P** | PT. Pusri / UPP Meneng *(Kiri Jalan)* | ±1,6 km (5 mnt) | 227–250 Truk | **Urutan 2 Logistik Prioritas** (menampung limpahan dari Bulusan). | → Pos B (Bulusan) |
| **Pos B** | Dermaga Bulusan *(Kiri Jalan)* | ±500 m (1 mnt) | 350–450 Truk | **Urutan 1 Siap Muat ASDP** & penyangga arah Selatan (Jember). *(Dermaga Bulusan tidak untuk sandar kapal).* | → Pelabuhan ASDP Ketapang |
| **Pos G** | Grand Watu Dodol / GWD *(Kiri Jalan)* | ±7,0 km (13 mnt) | 150 Mobil | **Khusus Kendaraan Kecil / Penumpang** saat antrean padat. Edukasi **baterai EV <50%**. Cadangan jika penuh/cuaca buruk: **UPPKB Watudodol**. | → Pelabuhan ASDP Ketapang |

**Pembagian 3 Lintasan Jawa–Bali (SKB Final 24 Nov 2026 — Berbasis Arah Kedatangan):**
1. **Ketapang – Gilimanuk:** Penumpang (Gol. I–VIa prioritas Dermaga MB) & barang pengecualian/Gol. IVb (Dermaga LCM).
2. **Tanjung Wangi – Celukan Bawang:** Pengalihan Truk **Gol. Vb & VIb dari arah Jember/Selatan** (`18 Des 00.00 WIB – 30 Des 12.00 WIB`).
3. **Jangkar – Celukan Bawang:** Pengalihan Truk **Gol. Vb & VIb dari arah Situbondo/Utara** (`18 Des 00.00 WIB – 31 Des 12.00 WIB`).

---

## 4. Rencana Kerja & Jadwal Pelaksanaan (6 Desember 2026 – 6 Januari 2027)

| Tahap | Periode | Kegiatan Utama | Penanggung Jawab | Target Keluaran |
| :--- | :--- | :--- | :--- | :--- |
| **Tahap 1: Persiapan & Aktivasi Cloud** | 6 – 10 Des 2026 | Pembuatan proyek Firebase gratis, aktivasi Firestore + Anonymous Auth, pemasangan `firestore.rules`, dan uji koneksi antar-HP via **Link Auto-Konek WA**. | Operator Posko / Tim IT Satlantas | Link PWA aktif sinkron real-time <1 detik di semua HP uji coba. |
| **Tahap 2: FGD, Sosialisasi & Gladi Posko** | 11 – 14 Des 2026 | FGD internal & simulasi 2-ketukan di HP seluruh 66 personel posko + 12 Tim Urai + operator rekap; penyelarasan angka kapasitas final bersama ASDP/KSOP. | Kasatlantas / Kanit Turjawali / Danru | 100% personel sudah memasang ikon PWA di HP & paham tombol pos masing-masing. |
| **Tahap 3: Penghentian Proyek & Siaga Awal** | 15 – 17 Des 2026 | Pembersihan data simulasi (`Kosongkan Semua Data`), verifikasi kesiapan jalur lingkar Farly–KP3, UPPKB Watudodol & Kalibaru Manis. | Operator Posko & Tim Urai | Sistem bersih (`0 unit`) siap pencatatan resmi Hari-H. |
| **Tahap 4: Pra-Operasi / KRYD (SKB Aktif)** | 18 – 22 Des 2026 | SKB pembatasan angkutan barang & pengalihan Vb/VIb berlaku penuh (18 Des). Pengoperasian penuh PWA di 5 posko & pelaporan WA per jam. | Seluruh Regu Shift 1–3 | Arus terkendali sejak awal; data harian terekam lengkap. |
| **Tahap 5: Inti Ops Raksha Kasih-2026** | 23 – 30 Des 2026 | Pengamanan puncak Natal & liburan. Pemantauan *Info Hulu 2–3 Jam* (Tol Besuki/Situbondo/Jember), *Panggil Pos*, & batas antre 3 jam. | Posko Terpadu, 5 Pos BZ, Tim Urai | Nol kemacetan mengunci jalan nasional; tidak ada antrean mengendap >3 jam. |
| **Tahap 6: FASE PALING KRITIS** | **31 Des siang – 5 Jan 2027** | Pengalihan Tanjung Wangi (30 Des 12.00) & Jangkar (31 Des 12.00) berakhir — truk Vb/VIb kembali ke Ketapang bersamaan puncak arus balik. Aktifkan TBB 24 jam & koordinasi *tiket cross boarding*. | Posko Terpadu, ASDP, KSOP, Lintas Polres | Beban 5 BZ seimbang; transisi pasca-Ops (4–5 Jan via KRYD) tetap terjaga. |
| **Tahap 7: Evaluasi & Pelaporan Akhir** | 6 – 8 Jan 2027 | Unduh seluruh rekapitulasi CSV/Excel dari PWA, penyusunan laporan akhir Anev Ops Raksha Kasih-2026 kepada Pimpinan Polri. | Operator Rekapitulasi & Kasatlantas | Laporan data kuantitatif lengkap berbasis log digital. |

---

## 5. Teknis Aktivasi Sinkronisasi Real-Time Firebase Gratis (3 Menit — Sekali Saja oleh Admin)

Agar seluruh HP anggota di 5 kantung parkir dan layar monitor Posko Terpadu terhubung **real-time (<1 detik)** tanpa biaya:

1. **Buat Proyek Firebase Gratis (Akun Google `satpasbwi@gmail.com`):**
   - Buka `https://console.firebase.google.com/` → klik **Create a project** → beri nama misal `raksha-kasih-bwi-26` → pilih paket **Spark (Gratis, tanpa kartu kredit)**.
2. **Aktifkan 2 Layanan Utama:**
   - Menu **Build → Authentication → Sign-in method** → aktifkan **Anonymous** → klik **Save**.
   - Menu **Build → Firestore Database → Create database** → pilih lokasi **`asia-southeast2` (Jakarta)** atau **`asia-southeast1` (Singapore)** → klik **Create**.
3. **Pasang Aturan Keamanan (`firestore.rules`):**
   - Pada Firestore Database, buka tab **Rules** → salin seluruh isi file `firestore.rules` dari repository GitHub (`satpasbwi-sim/ops-raksha-kasih-26`) → tempel → klik **Publish**.
4. **Ambil Kode Konfigurasi Web:**
   - Klik ikon gerigi **Project Settings → Your apps → ikon Web (`</>`)** → daftarkan nama `PWA Raksha Kasih 26` → salin blok `const firebaseConfig = { ... };`.
5. **Hubungkan Otomatis ke Semua HP Anggota (1 Klik):**
   - Buka `https://satpasbwi-sim.github.io/ops-raksha-kasih-26/` → pilih **Posko Terpadu / Pimpinan** → tab **Pengaturan** → masukkan PIN Admin **`2026`**.
   - Tempel blok `firebaseConfig` ke kotak **Sinkronisasi Online Antar-HP** → klik **🔌 Aktifkan Online**.
   - Setelah status berubah menjadi hijau **`ONLINE`**, klik tombol **🔗 Salin Link Auto-Konek (WA)** lalu kirimkan link tersebut ke grup WA anggota 5 Posko.
   - Setiap anggota yang mengetuk link dari grup WA akan **otomatis tersambung online ke Firebase** tanpa perlu membuka menu Pengaturan!
   - *(Opsional Permanen)*: Admin juga dapat menempelkan `firebaseConfig` ke `DEFAULT_FIREBASE_CONFIG` di file `public/js/config.js` pada repository GitHub agar alamat utama langsung online secara permanen.

---

## 6. Protokol Pengendalian & Kontingensi Lapangan

| Kondisi Pemicu | Indikator di PWA | Tindakan Wajib Posko & Anggota |
| :--- | :--- | :--- |
| **Antrean 1–3 km (Siaga Internal)** | Status Pelabuhan **KUNING** | Siagakan gerbang 5 BZ, kartu antrean, dan petugas *crossing* sebelum ekor melebihi 3 km. |
| **Antrean > 3 km (Resmi SKB)** | Status Pelabuhan **MERAH** | Aktifkan *delaying system* penuh, tutup akses selatan Simp. 3 Farly, berlakukan 1 arah depan pelabuhan, koordinasi penyekatan Polres Situbondo/Jember/Tol Gending. |
| **Waktu Tunggu ≥ 180 Menit (3 Jam)** | Kotak tunggu berkedip **MERAH (`ANTRE >3 JAM!`)** | Posko wajib menekan **📣 Panggil Pos** untuk memprioritaskan gelombang tersebut agar tidak terjadi kecemburuan/blokade sopir. |
| **Jeda Info Dermaga > 15 Menit** | Badge merah **`LEPAS BERTAHAP!`** | Posko langsung jalankan **Pelepasan Bertahap (10–15 unit/gelombang)** agar dermaga tidak kosong sekaligus tidak meluap. |
| **Cuaca Buruk BMKG / Kapal Tunda** | Banner merah **Cuaca Buruk Aktif** | (1) Koordinasi ASDP/KSOP tutup tiket sementara, (2) Alihkan limpahan GWD ke **UPPKB Watudodol**, (3) Aktifkan Jalan Lingkar Farly–KP3, (4) Kerahkan 12 Tim Urai Watu Dodol–Selogiri. |
| **Info Lonjakan Arus Luar Kota** | Banner **Info Arus Luar Kota** + hitung mundur 2–3 jam | Posko memanfaatkan jeda 2–3 jam untuk mempercepat pengosongan Pos Bulusan & pola TBB sebelum konvoi tiba di Ketapang. |
