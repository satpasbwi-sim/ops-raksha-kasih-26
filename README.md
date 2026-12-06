# Pantau Raksha Kasih '26 — PWA Pengendalian 5 Buffer Zone Ketapang

**Satlantas Polresta Banyuwangi — Operasi Kepolisian Terpusat "Raksha Kasih-2026" & SKB Nataru 2026/2027**

Aplikasi **Progressive Web App (PWA)** ringan, kontras tinggi (siang/malam), **tahan sinyal lemah (Offline-First)**, dan **real-time** melalui **Firebase Cloud Firestore + Hosting (Gratis Spark Plan)** untuk memudahkan anggota lalu lintas di 5 kantung parkir (*buffer zone*), Tim Urai, dan Posko Terpadu.

---

## Fitur Utama (Selaras SKB Final 24 November 2026 & SOP Gabungan)

1. **Layar Khusus Per Pos (1 Pos = 1 Layar Fokus):**
   - **Pos H — Lahan Pak Hermanto (`H-0001`)**: Pintu pemilahan Gol. VII–IX, **Checklist 30 Detik SKB** (Surat Muatan/SUMBA, Bebas ODOL, Tiket Ferizy, Spot-Check Fisik Bak Anti-Kamuflase), tombol **Kartu Hijau (Prioritas)** & **Tahan SKB**, serta pengingat pengamanan *crossing* kanan jalan.
   - **Pos S — Terminal Sritanjung (`S-0001`)**: Urutan 3 logistik prioritas, acuan **Geofencing Tiket 2,65 km**, pengingat *crossing* & larangan kendaraan **tinggi >4 m** masuk Jalur Lingkar Farly.
   - **Pos P — PT. Pusri / UPP Meneng (`P-0001`)**: Urutan 2 logistik prioritas.
   - **Pos B — Dermaga Bulusan (`B-0001`)**: Urutan 1 siap muat ke Pelabuhan ASDP Ketapang.
   - **Pos G — Grand Watu Dodol (`G-0001`)**: Khusus kendaraan kecil/penumpang, pengingat **baterai Mobil Listrik (EV) <50%**, & cadangan limpahan **UPPKB Watudodol**.
   - **Tim Urai (12 Personel)**: Pantauan cepat 5 BZ, Early Warning Hulu, titik *crossing*, & akses CCTV.
   - **Posko Terpadu / Pimpinan**: Dashboard keseimbangan 5 BZ real-time, **Pre-Call T-20**, timer **Drip Release (>15 menit)**, **Early Warning Hulu (2–3 jam)**, **Mode Cuaca Ekstrem BMKG**, **Laporan WA 1-Klik**, & **Ekspor CSV (Excel)**.
2. **Panduan Otomatis 3 Lintasan SKB (Berbasis Arah Kedatangan & Tanggal):**
   - Truk Gol. Vb/VIb dari arah **Jember (Selatan)** → otomatis diarahkan ke **Tanjung Wangi – Celukan Bawang** (s.d. 30 Des 2026 12.00 WIB).
   - Truk Gol. Vb/VIb dari arah **Situbondo (Utara)** → otomatis diarahkan ke **Jangkar – Celukan Bawang** (s.d. 31 Des 2026 12.00 WIB).
   - Deteksi otomatis **Fase Kritis 31 Des siang – 5 Jan 2027**.
3. **Mode Siang/Malam Kontras Tinggi & Installable di HP (Android/iOS):**
   - Bisa dipasang langsung ke layar utama HP tanpa Play Store/App Store, ukuran < 500 KB, tetap bisa input saat sinyal putus-nyambung.

---

## PIN Default Per Pos (Dapat Diubah Sebelum Hari-H di `public/js/config.js`)

| Posko / Peran | PIN Default |
| :--- | :---: |
| Posko Terpadu / Pimpinan | `2026` |
| Pos H — Lahan Pak Hermanto | `1111` |
| Pos S — Terminal Sritanjung | `2222` |
| Pos P — PT. Pusri / UPP Meneng | `3333` |
| Pos B — Dermaga Bulusan | `4444` |
| Pos G — Grand Watu Dodol | `5555` |
| Tim Urai & Penyekatan Mobile | `1100` |

---

## Cara Uji Coba Lokal di Komputer

```bash
# Menggunakan Python (sudah tersedia)
python -m http.server 8080 --directory public
```
Lalu buka `http://localhost:8080` di browser. Dalam **Mode Uji Lokal**, seluruh fitur sudah dapat dicoba langsung (sinkron otomatis antar-tab browser).

---

## Cara Aktifkan Gratis 100% di Firebase (Spark Plan — Tanpa Kartu Kredit)

1. Buka [Firebase Console](https://console.firebase.google.com/) menggunakan akun Google (mis. `satpasbwi@gmail.com`) → klik **Create a project** (pilih paket **Spark / Gratis**).
2. Aktifkan **Authentication → Sign-in method → Anonymous → Enable**.
3. Aktifkan **Firestore Database → Create database → Production mode** (pilih lokasi `asia-southeast2` Jakarta atau `asia-southeast1` Singapore).
4. Buka **Project Settings → Your apps → Web (`</>`)** → salin objek `firebaseConfig` lalu tempel ke `public/js/config.js` (`DEFAULT_FIREBASE_CONFIG`) **atau** langsung tempel lewat menu **Posko Terpadu → Admin → Koneksi Firebase** di dalam aplikasi.
5. Salin `.firebaserc.example` menjadi `.firebaserc` dan isi dengan Project ID Firebase Anda, lalu *deploy*:

```bash
npx -y firebase-tools@latest login
npx -y firebase-tools@latest deploy --only hosting,firestore:rules,firestore:indexes
```

Setelah *deploy* selesai, bagikan link HTTPS (`https://<project-id>.web.app`) ke grup WA Posko. Anggota cukup membuka link di Chrome/Safari lalu mengetuk **Install Aplikasi**.
