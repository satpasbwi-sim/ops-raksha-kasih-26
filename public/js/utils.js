/* ==========================================================================
   UTILITAS OPERASIONAL SKB NATARU 2026/2027, AGING CAP, WA REPORT & CSV
   ========================================================================== */

import { BUFFER_ZONES, BZ_ORDER, TRUCK_BZ_ORDER, LINTASAN_LIST } from './config.js';

export function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatTimeWIB(ms) {
  if (!ms) return '--:--';
  const d = new Date(ms);
  return d.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Jakarta'
  }) + ' WIB';
}

export function formatDateTimeWIB(ms) {
  if (!ms) return '-';
  const d = new Date(ms);
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Jakarta'
  }) + ' ' + formatTimeWIB(ms);
}

/**
 * Tanggal kalender WIB (YYYY-MM-DD) — tidak pernah meleset karena zona UTC.
 */
export function formatDateWIB(ms = Date.now()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(new Date(ms));
  const map = {};
  for (const p of parts) map[p.type] = p.value;
  return `${map.year}-${map.month}-${map.day}`;
}

/**
 * Tentukan Shift Dinas WIB (SIANG 07-19 / MALAM 19-07) & Tanggal Dinas Shift.
 * Transaksi pukul 00.00–06.59 WIB masuk ke Shift MALAM tanggal sebelumnya agar rekap shift konsisten.
 */
export function getOperationalShiftWIB(ms = Date.now()) {
  const hourParts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    hour12: false
  }).formatToParts(new Date(ms));
  const hour = Number(hourParts.find((p) => p.type === 'hour')?.value ?? 0);
  const calendarDate = formatDateWIB(ms);

  if (hour >= 7 && hour < 19) {
    return { dateStr: calendarDate, calendarDate, shift: 'SIANG (07-19)', hour };
  }
  const shiftDate = hour < 7 ? formatDateWIB(ms - 24 * 3600000) : calendarDate;
  return { dateStr: shiftDate, calendarDate, shift: 'MALAM (19-07)', hour };
}

export function minutesSince(ms, now = Date.now()) {
  if (!ms) return 0;
  return Math.max(0, Math.round((now - ms) / 60000));
}

export function formatDuration(mins) {
  if (mins < 60) return `${mins} mnt`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h}j ${m}m` : `${h} jam`;
}

/**
 * Bangun kode kartu ASDP / Stiker Global:
 * H-0001 (Hermanto), B-0005 (Bulusan), P-0003 (Pusri), S-0002 (Sritanjung), G-0009 (GWD)
 */
export function buildCardCode(bzCode, seq, cardType) {
  const bz = BUFFER_ZONES[bzCode] || BUFFER_ZONES.HRM;
  const padded = String(seq).padStart(4, '0');
  if (cardType === 'HIJAU') return `${bz.cardPrefix}-P-${padded}`;
  if (cardType === 'PENUMPANG') return `${bz.cardPrefix}-K-${padded}`;
  if (cardType === 'TAHAN') return `${bz.cardPrefix}-T-${padded}`;
  return `${bz.cardPrefix}-${padded}`;
}

/**
 * Deteksi Fase Operasi & SKB Resmi (24 Nov 2026) berdasarkan tanggal saat ini
 */
export function getOperationPhase(now = new Date()) {
  const t = now.getTime();
  const d = (iso) => new Date(iso).getTime();

  const projStopStart = d('2026-12-15T00:00:00+07:00');
  const skbStart = d('2026-12-18T00:00:00+07:00');
  const opsStart = d('2026-12-23T00:00:00+07:00');
  const twEnd = d('2026-12-30T12:00:00+07:00');
  const jkrEnd = d('2026-12-31T12:00:00+07:00');
  const opsEnd = d('2027-01-03T23:59:59+07:00');
  const skbEnd = d('2027-01-05T23:59:59+07:00');

  if (t < projStopStart) {
    return {
      code: 'PERSIAPAN',
      badge: 'PERSIAPAN / GLADI',
      tone: 'info',
      title: 'Masa Persiapan Ops Raksha Kasih-2026',
      detail: 'Penghentian proyek jalan mulai 15 Des • SKB Pembatasan berlaku 18 Des 2026 – 5 Jan 2027 • Ops Raksha Kasih 23 Des – 3 Jan.'
    };
  }
  if (t < skbStart) {
    return {
      code: 'PRA_SKB',
      badge: 'PROYEK JALAN STOP',
      tone: 'info',
      title: 'H-3 Menuju SKB Nataru (Proyek Jalan Dihentikan)',
      detail: 'Pembatasan angkutan barang & pengalihan Vb/VIb mulai berlaku 18 Des 00.00 WIB; pengaturan penyeberangan 18 Des 15.00 WIB.'
    };
  }
  if (t < opsStart) {
    return {
      code: 'PRA_OPS_SKB',
      badge: 'SKB AKTIF (KRYD)',
      tone: 'warn',
      title: 'SKB Berlaku Penuh (Masa Pra-Operasi / KRYD 18–22 Des)',
      detail: 'Pembatasan truk sumbu 3+ & pengalihan Gol. Vb/VIb (Jember→T. Wangi, Situbondo→Jangkar) sudah aktif!'
    };
  }
  if (t < twEnd) {
    return {
      code: 'INTI_OPS',
      badge: 'OPS RAKSHA KASIH AKTIF',
      tone: 'success',
      title: 'Operasi Terpusat Raksha Kasih-2026 & SKB 3 Lintasan Aktif',
      detail: 'Pengalihan Vb/VIb aktif: arah Jember → Tanjung Wangi (s.d. 30 Des 12.00) • arah Situbondo → Jangkar (s.d. 31 Des 12.00).'
    };
  }
  if (t < jkrEnd) {
    return {
      code: 'TRANSISI_TW',
      badge: 'PERHATIAN: T. WANGI BERAKHIR',
      tone: 'warn',
      title: 'Pengalihan Tanjung Wangi Berakhir (30 Des 12.00 WIB)',
      detail: 'Truk Vb/VIb dari arah Jember mulai kembali ke Ketapang. Pengalihan Jangkar masih berlaku s.d. 31 Des 12.00 WIB.'
    };
  }
  if (t <= skbEnd) {
    return {
      code: 'FASE_KRITIS',
      badge: 'FASE KRITIS 31 DES – 5 JAN',
      tone: 'danger',
      title: 'FASE PALING KRITIS: Truk Vb/VIb Kembali ke Ketapang + Puncak Arus Balik',
      detail: t <= opsEnd
        ? 'Siagakan penuh 4 BZ truk + TBB 24 jam + ajukan tiket Cross Boarding bila perlu pengalihan situasional.'
        : 'Pasca Ops Raksha Kasih (4–5 Jan): SKB pembatasan tetap berlaku s.d. 5 Jan 24.00 WIB (laksanakan KRYD).'
    };
  }
  return {
    code: 'SELESAI',
    badge: 'PASCA OPERASI',
    tone: 'info',
    title: 'Masa SKB & Ops Raksha Kasih-2026 Selesai',
    detail: 'Sistem tetap dapat digunakan untuk evaluasi data, ekspor rekap, atau siaga arus balik lanjutan.'
  };
}

/**
 * Rekomendasi lintasan otomatis sesuai SKB Final 24 Nov 2026 (berbasis Golongan + Arah + Tanggal)
 */
export function getSkbRoutingAdvice(golongan, direction, now = new Date()) {
  const t = now.getTime();
  const twEnd = new Date('2026-12-30T12:00:00+07:00').getTime();
  const jkrEnd = new Date('2026-12-31T12:00:00+07:00').getTime();

  if (golongan === 'Gol. Vb' || golongan === 'Gol. VIb') {
    if (direction === 'SELATAN') {
      if (t <= twEnd) {
        return {
          recommendedLintasan: 'TANJUNG_WANGI',
          tone: 'warn',
          message: 'SKB Resmi (Arah Jember/Selatan): Alihkan Truk Gol. Vb/VIb ke Pelabuhan TANJUNG WANGI – Celukan Bawang (berlaku s.d. 30 Des 12.00 WIB).'
        };
      }
      return {
        recommendedLintasan: 'KETAPANG',
        tone: 'danger',
        message: 'Masa pengalihan Tanjung Wangi sudah berakhir (30 Des 12.00). Truk Vb/VIb masuk Ketapang (LCM) — koordinasikan Cross Boarding bila padat.'
      };
    }
    if (direction === 'UTARA') {
      if (t <= jkrEnd) {
        return {
          recommendedLintasan: 'JANGKAR',
          tone: 'warn',
          message: 'SKB Resmi (Arah Situbondo/Utara): Alihkan Truk Gol. Vb/VIb ke Pelabuhan JANGKAR – Celukan Bawang (berlaku s.d. 31 Des 12.00 WIB).'
        };
      }
      return {
        recommendedLintasan: 'KETAPANG',
        tone: 'danger',
        message: 'Masa pengalihan Jangkar sudah berakhir (31 Des 12.00). Truk Vb/VIb masuk Ketapang (LCM) — siapkan pola TBB.'
      };
    }
  }

  if (golongan === 'Gol. VII' || golongan === 'Gol. VIII' || golongan === 'Gol. IX') {
    return {
      recommendedLintasan: 'KETAPANG',
      tone: 'warn',
      message: 'Truk Sumbu 3+ (Gol. VII–IX): WAJIB pemilahan di Pos H (Hermanto). Hanya muatan pengecualian (15 bahan pokok/BBM/ternak/uang + Surat Muatan/SUMBA + bebas ODOL) diberi KARTU HIJAU ke LCM Ketapang.'
    };
  }

  if (golongan === 'Gol. I–III' || golongan === 'Gol. IVa' || golongan === 'Gol. Va/VIa') {
    return {
      recommendedLintasan: 'KETAPANG',
      tone: 'success',
      message: 'Prioritas Penumpang (Dermaga MB Ketapang). Normalnya langsung ke pelabuhan; alihkan ke GWD hanya jika antrean memanjang. Ingatkan EV baterai <50%.'
    };
  }

  return {
    recommendedLintasan: 'KETAPANG',
    tone: 'info',
    message: 'Dilayani melalui Pelabuhan ASDP Ketapang (Dermaga LCM/MB). Pastikan sudah bertiket Ferizy sebelum batas Geofencing 2,65 km (Terminal Sritanjung).'
  };
}

/**
 * Ekstrak ID Zona parkir dari field golongan (mis. "ZONA 1 • Gol. VII" -> "ZONA 1")
 */
export function extractZoneId(entry, bzCode) {
  const bz = BUFFER_ZONES[bzCode || entry.bz];
  const zones = bz?.zones || [];
  if (zones.length === 0) return 'ZONA 1';
  const g = String(entry.golongan || '').toUpperCase();
  for (const z of zones) {
    if (g.includes(z.id)) return z.id;
  }
  // Pemetaan otomatis berbasis video simulasi untuk data lama tanpa tag ZONA
  if (bzCode === 'PSR') {
    if (g.includes('VII') || g.includes('VIII') || g.includes('IX') || entry.cardType === 'HIJAU') return 'ZONA 1';
    return 'ZONA 2';
  }
  if (bzCode === 'HRM') {
    if (g.includes('VII') || g.includes('VIII') || g.includes('IX')) return 'ZONA 2';
    return 'ZONA 1';
  }
  return zones[0].id;
}

/**
 * Hitung jumlah unit per zona di satu Buffer Zone
 */
export function computeZoneBreakdown(entries, bzCode) {
  const bz = BUFFER_ZONES[bzCode];
  if (!bz || !bz.zones) return [];
  const active = (entries || []).filter(
    (e) => e.bz === bzCode && (e.status === 'ANTRE' || e.status === 'SIAGA_JALAN')
  );
  return bz.zones.map((z) => {
    const units = active
      .filter((e) => extractZoneId(e, bzCode) === z.id)
      .reduce((s, e) => s + Number(e.units || 0), 0);
    return { ...z, units };
  });
}

/**
 * Hitung ringkasan metrik 5 Buffer Zone & KPI global (identik rumus Spreadsheet Papan Pantau)
 */
export function computeMetrics(state, now = Date.now()) {
  const params = state.ops.params;
  const entries = state.entries || [];

  const bzStats = {};
  for (const code of BZ_ORDER) {
    const cap = Number(params.capacities?.[code] || BUFFER_ZONES[code].defaultCapacity);
    const active = entries.filter((e) => e.bz === code && (e.status === 'ANTRE' || e.status === 'SIAGA_JALAN'));
    const antre = active.filter((e) => e.status === 'ANTRE');
    const siaga = active.filter((e) => e.status === 'SIAGA_JALAN');
    const ditahan = entries.filter((e) => e.bz === code && e.status === 'DITAHAN');

    const antreUnits = antre.reduce((s, e) => s + Number(e.units || 0), 0);
    const siagaUnits = siaga.reduce((s, e) => s + Number(e.units || 0), 0);
    const ditahanUnits = ditahan.reduce((s, e) => s + Number(e.units || 0), 0);
    const totalActive = antreUnits + siagaUnits;
    const occupancyPct = cap > 0 ? Math.round((totalActive / cap) * 100) : 0;

    let maxWaitMin = 0;
    for (const e of antre) {
      const m = minutesSince(e.enteredAt, now);
      if (m > maxWaitMin) maxWaitMin = m;
    }

    const overAgingUnits = antre
      .filter((e) => minutesSince(e.enteredAt, now) >= params.agingCapMin)
      .reduce((s, e) => s + Number(e.units || 0), 0);

    let statusCode = 'LANCAR';
    let statusLabel = 'LANCAR';
    let tone = 'green';
    let recommendation = 'Kondisi arus lancar — operasional normal.';

    if (maxWaitMin >= params.agingCapMin) {
      statusCode = 'AGING_CAP';
      statusLabel = `PRIORITAS PANGGIL (≥${params.agingCapMin} MNT)`;
      tone = 'red';
      recommendation = code === 'GWD'
        ? 'Segera masukkan gelombang panggil kendaraan kecil ke Dermaga MB ASDP.'
        : 'Segera masukkan gelombang Pre-Call T-20 / geser estafet agar tidak mengendap!';
    } else if (occupancyPct >= params.fullThresholdPct) {
      statusCode = 'PADAT';
      statusLabel = `PADAT (≥${params.fullThresholdPct}%)`;
      tone = 'red';
      recommendation = code === 'GWD'
        ? 'GWD penuh! Alihkan kendaraan kecil ke kantong cadangan UPPKB Watudodol.'
        : 'Tutup pintu masuk sementara, alihkan kendaraan hulu ke buffer zone alternatif.';
    } else if (occupancyPct >= params.warnThresholdPct) {
      statusCode = 'WASPADA';
      statusLabel = `WASPADA (${params.warnThresholdPct}–${params.fullThresholdPct - 1}%)`;
      tone = 'amber';
      recommendation = 'Pantau ketat arus masuk & siapkan pergeseran estafet via HT.';
    }

    bzStats[code] = {
      code,
      cap,
      antreUnits,
      siagaUnits,
      ditahanUnits,
      totalActive,
      occupancyPct,
      maxWaitMin,
      overAgingUnits,
      statusCode,
      statusLabel,
      tone,
      recommendation
    };
  }

  const totalTruckCap = TRUCK_BZ_ORDER.reduce((s, c) => s + bzStats[c].cap, 0);
  const totalTruckActive = TRUCK_BZ_ORDER.reduce((s, c) => s + bzStats[c].totalActive, 0);
  const totalCap = totalTruckCap + bzStats.GWD.cap;

  const totalAntre = BZ_ORDER.reduce((s, c) => s + bzStats[c].antreUnits, 0);
  const totalSiaga = BZ_ORDER.reduce((s, c) => s + bzStats[c].siagaUnits, 0);
  const totalActive = totalAntre + totalSiaga;
  const totalDitahan = BZ_ORDER.reduce((s, c) => s + bzStats[c].ditahanUnits, 0);
  const totalDeparted = entries
    .filter((e) => e.status === 'BERANGKAT')
    .reduce((s, e) => s + Number(e.units || 0), 0);
  const totalRedirected = entries
    .filter((e) => e.status === 'DIALIHKAN')
    .reduce((s, e) => s + Number(e.units || 0), 0);

  const maxWaitGlobal = Math.max(0, ...BZ_ORDER.map((c) => bzStats[c].maxWaitMin));
  const totalOverAging = BZ_ORDER.reduce((s, c) => s + bzStats[c].overAgingUnits, 0);

  const dockGapMin = minutesSince(state.ops.lastDockConfirmAt, now);
  const dripReleaseNeeded = dockGapMin > params.dripReleaseMin;

  // Lintasan breakdown
  const lintasanTotals = {};
  for (const l of LINTASAN_LIST) lintasanTotals[l.id] = 0;
  for (const e of entries) {
    if (e.status !== 'DITAHAN') {
      lintasanTotals[e.lintasan] = (lintasanTotals[e.lintasan] || 0) + Number(e.units || 0);
    }
  }

  // FIFO & Priority dispatch list (sorted: Aging Cap first, then Kartu Hijau, then longest wait)
  const dispatchQueue = entries
    .filter((e) => e.status === 'ANTRE')
    .map((e) => ({
      ...e,
      waitMin: minutesSince(e.enteredAt, now),
      isOverAging: minutesSince(e.enteredAt, now) >= params.agingCapMin
    }))
    .sort((a, b) => {
      if (a.isOverAging !== b.isOverAging) return a.isOverAging ? -1 : 1;
      if ((a.cardType === 'HIJAU') !== (b.cardType === 'HIJAU')) return a.cardType === 'HIJAU' ? -1 : 1;
      return b.waitMin - a.waitMin;
    });

  // Sembako ratio across waves
  const waves = state.waves || [];
  const totalWaveUnits = waves.reduce((s, w) => s + Number(w.totalUnits || 0), 0);
  const totalWavePriority = waves.reduce((s, w) => s + Number(w.priorityUnits || 0), 0);
  const sembakoRatioPct = totalWaveUnits > 0 ? Math.round((totalWavePriority / totalWaveUnits) * 1000) / 10 : 0;

  return {
    bzStats,
    totalTruckCap,
    totalTruckActive,
    totalCap,
    totalAntre,
    totalSiaga,
    totalActive,
    totalDitahan,
    totalDeparted,
    totalRedirected,
    maxWaitGlobal,
    totalOverAging,
    dockGapMin,
    dripReleaseNeeded,
    lintasanTotals,
    dispatchQueue,
    sembakoRatioPct
  };
}

/**
 * Generator Laporan WhatsApp 1-Klik untuk Grup Posko Terpadu & Pimpinan
 */
export function generateWaReport(state, metrics, now = Date.now()) {
  const phase = getOperationPhase(new Date(now));
  const ops = state.ops;

  const lines = [
    `*LAPORAN PANTAU ANTREAN GLOBAL 5 BUFFER ZONE*`,
    `*OPS RAKSHA KASIH-2026 • SATLANTAS POLRESTA BANYUWANGI*`,
    `Waktu: ${formatDateTimeWIB(now)}`,
    `Fase: ${phase.badge}`,
    `Status Pelabuhan: *${ops.portStatus}*${ops.weatherAlert ? ' ⚠️ (CUACA EKSTREM BMKG)' : ''}`,
    `Kesiapan: ${ops.activeVessels} Kapal • ${ops.activeDocks} Dermaga Aktif`,
    ``,
    `*1. RINGKASAN GLOBAL*`,
    `• Total Aktif (Antre + Siaga): *${metrics.totalActive} unit* (${Math.round((metrics.totalActive / Math.max(1, metrics.totalCap)) * 100)}% dari ${metrics.totalCap})`,
    `• Siaga Jalan (Pre-Call T-20): *${metrics.totalSiaga} unit*`,
    `• Sudah Masuk Kapal: *${metrics.totalDeparted} unit*`,
    `• Ditahan SKB (Non-Prioritas): *${metrics.totalDitahan} unit*`,
    `• Waktu Tunggu Terlama: *${metrics.maxWaitGlobal} menit* (${formatDuration(metrics.maxWaitGlobal)})`,
    `• Melewati Aging Cap (≥${ops.params.agingCapMin} mnt): *${metrics.totalOverAging} unit*`,
    ``,
    `*2. KONDISI 5 BUFFER ZONE*`
  ];

  for (const code of BZ_ORDER) {
    const bz = BUFFER_ZONES[code];
    const st = metrics.bzStats[code];
    const icon = st.tone === 'red' ? '🔴' : st.tone === 'amber' ? '🟡' : '🟢';
    lines.push(
      `${icon} *${bz.cardPrefix} - ${bz.shortName}*: ${st.totalActive}/${st.cap} (${st.occupancyPct}%) | Antre: ${st.antreUnits} | Siaga: ${st.siagaUnits} | Max Tunggu: ${st.maxWaitMin} mnt → _${st.statusLabel}_`
    );
  }

  lines.push(
    ``,
    `*3. SINKRONISASI DERMAGA ASDP/KSOP*`,
    `• Update Terakhir: ${formatTimeWIB(ops.lastDockConfirmAt)} (Jeda: *${metrics.dockGapMin} mnt*)`,
    `• Protokol: ${metrics.dripReleaseNeeded ? '⚠️ *AKTIFKAN DRIP RELEASE (10-15 unit/gelombang)*' : '✅ Normal / Terkoneksi'}`,
    ``,
    `*4. DISTRIBUSI 3 LINTASAN JAWA-BALI*`,
    `• Ketapang–Gilimanuk: ${metrics.lintasanTotals.KETAPANG || 0} unit`,
    `• Jangkar–C. Bawang (Utara): ${metrics.lintasanTotals.JANGKAR || 0} unit`,
    `• T. Wangi–C. Bawang (Selatan): ${metrics.lintasanTotals.TANJUNG_WANGI || 0} unit`,
    `• Lintas Lombok/NTB: ${metrics.lintasanTotals.LOMBOK || 0} unit`
  );

  const activeWarnings = (state.warnings || []).filter(
    (w) => w.status === 'AKTIF' && !String(w.sourceLabel || '').startsWith('CATATAN_POS:')
  );
  if (activeWarnings.length > 0) {
    lines.push(``, `*5. INFO LONJAKAN ARUS LUAR KOTA (EARLY WARNING)*`);
    for (const w of activeWarnings) {
      const rem = Math.max(0, Math.round(((w.etaAt || now) - now) / 60000));
      lines.push(`• ${w.sourceLabel}: ±${w.estVehicles} unit (${w.vehicleType}) • ETA ${rem > 0 ? `${rem} mnt` : 'Tiba'}${w.note ? ` — ${w.note}` : ''}`);
    }
  }

  lines.push(
    ``,
    `Live CCTV: https://live.banyuwangikab.go.id`,
    `Layanan Darurat Polri: 110 • ASDP: 191`
  );

  return lines.join('\n');
}

/**
 * Ekspor CSV yang kompatibel dengan Excel / Google Sheets "Log Antrean Global"
 */
export function exportEntriesToCsv(entries, now = Date.now()) {
  const headers = [
    'No. Urut Global',
    'Kode Kartu / Stiker',
    'Kode Buffer Zone',
    'Asal Pos',
    'Jenis Kartu',
    'Kategori Kendaraan',
    'Golongan',
    'Arah Datang',
    'Lintasan Tujuan',
    'Identitas / Nopol / Batch',
    'Jumlah Unit',
    'Jam Masuk',
    'Durasi Tunggu (Menit)',
    'Status Operasional',
    'Gelombang Pre-Call',
    'Catatan Petugas'
  ];

  const rows = entries.map((e) => {
    const dur = (e.status === 'ANTRE' || e.status === 'SIAGA_JALAN')
      ? minutesSince(e.enteredAt, now)
      : (e.departedAt ? Math.max(0, Math.round((e.departedAt - e.enteredAt) / 60000)) : 0);
    return [
      e.seq,
      e.cardCode,
      e.bz,
      e.originBz,
      e.cardType,
      e.category,
      e.golongan || '-',
      e.direction || '-',
      e.lintasan || 'KETAPANG',
      e.plateInfo || '-',
      e.units,
      formatDateTimeWIB(e.enteredAt),
      dur,
      e.status,
      e.preCallWave || '-',
      e.note || '-'
    ];
  });

  const csvCell = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const csvBody = [headers, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n');
  const blob = new Blob(['\uFEFF' + csvBody], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const stamp = new Date(now).toISOString().slice(0, 16).replace(/[:T]/g, '-');
  a.href = url;
  a.download = `Log-Antrean-5BZ-RakshaKasih26-${stamp}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Beep alert ringan (Web Audio API — tanpa file audio eksternal)
 */
export function playAlertBeep(type = 'info') {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = type === 'danger' ? 'sawtooth' : 'sine';
    osc.frequency.value = type === 'danger' ? 880 : 660;
    gain.gain.value = 0.08;
    osc.start();
    setTimeout(() => {
      osc.stop();
      ctx.close();
    }, type === 'danger' ? 280 : 140);
  } catch {
    // Abaikan jika browser membatasi autoplay audio
  }
}

/**
 * Konfirmasi & Peringatan Suara Bahasa Indonesia (Hands-Free Pendamping HT)
 */
export function speakIndonesian(text, enabled = true, vibratePattern = null) {
  try {
    if (vibratePattern && typeof navigator.vibrate === 'function') {
      navigator.vibrate(vibratePattern);
    }
    if (!enabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(String(text));
    utter.lang = 'id-ID';
    utter.rate = 1.06;
    utter.pitch = 1.0;
    window.speechSynthesis.speak(utter);
  } catch {
    // Abaikan jika browser membatasi TTS
  }
}

/**
 * Parser Perintah Suara Bahasa Indonesia ("Masuk 10 prioritas", "Keluar 8 reguler", "Setengah penuh", "Tahan 2")
 */
export function parseVoiceCommand(transcript, isGwd = false, isHrm = false) {
  const raw = String(transcript || '').toLowerCase().trim();
  if (!raw) return null;

  // Cek perintah persentase fisik langsung
  if (raw.includes('kosong') || raw.includes('0%') || raw.includes('nol persen')) {
    return { action: 'PHYSICAL_PCT', pct: 0, raw };
  }
  if (raw.includes('seperempat') || raw.includes('25%') || raw.includes('dua puluh lima persen')) {
    return { action: 'PHYSICAL_PCT', pct: 25, raw };
  }
  if (raw.includes('setengah') || raw.includes('50%') || raw.includes('lima puluh persen')) {
    return { action: 'PHYSICAL_PCT', pct: 50, raw };
  }
  if (raw.includes('tiga perempat') || raw.includes('75%') || raw.includes('tujuh puluh lima persen')) {
    return { action: 'PHYSICAL_PCT', pct: 75, raw };
  }
  if (raw.includes('penuh') || raw.includes('100%') || raw.includes('seratus persen')) {
    return { action: 'PHYSICAL_PCT', pct: 100, raw };
  }

  // Ekstrak angka (digit atau kata bilangan Indonesia)
  let units = null;
  const digitMatch = raw.match(/\b(\d{1,3})\b/);
  if (digitMatch) {
    units = Number(digitMatch[1]);
  } else {
    const wordMap = [
      ['seratus', 100], ['lima puluh', 50], ['empat puluh', 40], ['tiga puluh', 30],
      ['dua puluh lima', 25], ['dua puluh', 20], ['sembilan belas', 19], ['delapan belas', 18],
      ['tujuh belas', 17], ['enam belas', 16], ['lima belas', 15], ['empat belas', 14],
      ['tiga belas', 13], ['dua belas', 12], ['sebelas', 11], ['sepuluh', 10],
      ['sembilan', 9], ['delapan', 8], ['tujuh', 7], ['enam', 6], ['lima', 5],
      ['empat', 4], ['tiga', 3], ['dua', 2], ['satu', 1], ['sebuah', 1]
    ];
    for (const [word, val] of wordMap) {
      if (raw.includes(word)) {
        units = val;
        break;
      }
    }
  }

  // Tentukan aksi: OUT / HOLD / IN
  const isOut = /(keluar|lepas|geser|berangkat|kurang|kurangi)/.test(raw);
  const isHold = isHrm && /(tahan|larang|kamuflase|stop)/.test(raw);

  // Tentukan kategori
  let kind = 'CAMPUR';
  if (/(campur|semua|acak)/.test(raw)) kind = isOut ? 'ANY' : 'CAMPUR';
  else if (/(prioritas|sembako|bbm|hijau|beras)/.test(raw)) kind = 'HIJAU';
  else if (/(listrik|ev)/.test(raw)) kind = 'EV';
  else if (/(mobil|pribadi|penumpang|bus|kecil)/.test(raw)) kind = 'PENUMPANG';
  else if (isHold) kind = 'TAHAN';
  else if (/(reguler|truk|umum)/.test(raw)) kind = 'REGULER';
  else if (isOut) kind = 'ANY';
  else if (isGwd) kind = 'CAMPUR';

  if (!units || units < 1) {
    // Jika menyebut aksi jelas tanpa angka, anggap 1 unit
    if (isOut || isHold || /(masuk|tambah|datang)/.test(raw)) {
      units = 1;
    } else {
      return null;
    }
  }

  return {
    action: isOut ? 'OUT' : isHold ? 'HOLD' : 'IN',
    kind,
    units: Math.min(500, units),
    raw
  };
}
