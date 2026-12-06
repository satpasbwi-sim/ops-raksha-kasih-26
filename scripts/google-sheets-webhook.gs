/**
 * WEBHOOK REKAPITULASI OTOMATIS PWA "PANTAU RAKSHA KASIH '26"
 * Satlantas Polresta Banyuwangi — 5 Buffer Zone ASDP Ketapang
 *
 * Cara Pasang (2 Menit, Gratis):
 * 1. Buka Spreadsheet "Rekapitulasi Otomatis PWA - Ops Raksha Kasih 2026" di folder Drive Ops Raksha Kasih'26.
 * 2. Klik menu: Ekstensi (Extensions) -> Apps Script.
 * 3. Hapus kode bawaan, tempel seluruh kode ini, lalu tekan Ctrl+S (Simpan).
 * 4. Klik Terapkan (Deploy) -> Deployment Baru (New deployment) -> pilih jenis: Aplikasi Web (Web app).
 *    - Jalankan sebagai (Execute as): Saya (Me)
 *    - Yang memiliki akses (Who has access): Siapa saja (Anyone)
 * 5. Klik Terapkan -> Izinkan akses -> salin URL Web App (berakhiran /exec).
 * 6. Tempel URL tersebut di PWA: Posko Terpadu -> Pengaturan (PIN 2026) -> URL Rekap Otomatis Google Sheets.
 */

var LOG_SHEET_NAME = 'Log Transaksi Otomatis';

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(LOG_SHEET_NAME) || ss.insertSheet(LOG_SHEET_NAME);

    if (sheet.getLastRow() === 0) {
      sheet.appendRow([
        'Waktu WIB', 'Tanggal', 'Shift', 'Aksi', 'Kode Kartu',
        'Pos', 'Zona', 'Jenis Kartu', 'Kategori', 'Jumlah Unit',
        'Status', 'Tujuan', 'Petugas', 'Catatan'
      ]);
    }

    var raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    var data = JSON.parse(raw);

    sheet.appendRow([
      data.timestamp || Utilities.formatDate(new Date(), 'Asia/Jakarta', 'dd MMM yyyy HH:mm') + ' WIB',
      data.date || Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd'),
      data.shift || '-',
      data.action || 'MASUK',
      data.cardCode || '-',
      data.bz || '-',
      data.zone || '-',
      data.cardType || '-',
      data.category || '-',
      Number(data.units || 0),
      data.status || '-',
      data.target || '-',
      data.officer || '-',
      data.note || ''
    ]);

    return ContentService
      .createTextOutput(JSON.stringify({ ok: true }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  } finally {
    lock.releaseLock();
  }
}

function doGet() {
  return ContentService
    .createTextOutput(JSON.stringify({
      ok: true,
      service: 'Webhook Rekapitulasi Otomatis PWA Ops Raksha Kasih 2026 — Satlantas Polresta Banyuwangi'
    }))
    .setMimeType(ContentService.MimeType.JSON);
}
