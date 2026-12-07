/* ==========================================================================
   PWA PANTAU RAKSHA KASIH '26 — VERSI LAPANGAN SEDERHANA (2 KETUKAN SELESAI)
   Khusus Anggota Satlantas Polresta Banyuwangi
   ========================================================================== */

import {
  BUFFER_ZONES,
  BZ_ORDER,
  EXEMPT_GOODS_15,
  EARLY_WARNING_SOURCES,
  DEFAULT_SHEETS_SPREADSHEET_URL
} from './config.js';
import {
  escapeHtml,
  formatTimeWIB,
  minutesSince,
  formatDuration,
  getOperationPhase,
  getSkbRoutingAdvice,
  extractZoneId,
  computeZoneBreakdown,
  computeMetrics,
  generateWaReport,
  exportEntriesToCsv,
  playAlertBeep,
  speakIndonesian,
  parseVoiceCommand
} from './utils.js';
import { store } from './store.js';

const ROLE_STORAGE_KEY = 'rk26_active_role_v2';
const THEME_STORAGE_KEY = 'rk26_theme_v1';
const VOICE_STORAGE_KEY = 'rk26_voice_enabled_v1';

const SIMPLE_ROLES = [
  { id: 'HRM', letter: 'H', name: 'Pos Hermanto', desc: 'Truk Besar (Pintu Pemilahan)', color: 'red', bz: 'HRM' },
  { id: 'SRT', letter: 'S', name: 'Pos Sritanjung', desc: 'Truk Besar (Batas Tiket 2,65 km)', color: 'gold', bz: 'SRT' },
  { id: 'PSR', letter: 'P', name: 'Pos Pusri', desc: 'Truk Besar (Menuju Bulusan)', color: '', bz: 'PSR' },
  { id: 'BLS', letter: 'B', name: 'Pos Bulusan', desc: 'Truk Besar (Depan Pelabuhan)', color: 'green', bz: 'BLS' },
  { id: 'GWD', letter: 'G', name: 'Pos GWD', desc: 'Mobil Pribadi & Penumpang', color: 'green', bz: 'GWD' },
  { id: 'POSKO', letter: '★', name: 'Posko Terpadu / Pimpinan', desc: 'Pantau 5 Pos, Panggil Gelombang & Laporan WA', color: 'gold', isPosko: true },
  { id: 'TIM_URAI', letter: '🏍', name: 'Tim Urai / Patroli', desc: 'Pantau Macet, CCTV & Lapor Arus Jalan', color: '', isTimUrai: true }
];

const ui = {
  roleId: localStorage.getItem(ROLE_STORAGE_KEY) || null,
  tab: 'main',
  theme: localStorage.getItem(THEME_STORAGE_KEY) || 'dark',
  voiceEnabled: localStorage.getItem(VOICE_STORAGE_KEY) !== 'false',
  voiceListening: false,
  lastVoiceHeard: '',
  fieldMode: 'IN', // 'IN' | 'OUT' | 'PHYS'
  outFilter: 'ANY', // 'ANY' | 'HIJAU' | 'REGULER' | 'PENUMPANG'
  selectedZone: 'ZONA 1',
  deferredInstallPrompt: null,
  selectedKind: 'CAMPUR', // 'CAMPUR' | 'HIJAU' | 'REGULER' | 'TAHAN' | 'PENUMPANG' | 'EV'
  helperVehicle: 'Gol. Vb',
  helperDir: 'UTARA',
  lastPreCallCount: 0,
  adminUnlocked: false,
  wakeLockActive: false
};

let activeRecognition = null;
let wakeLockSentinel = null;

async function requestScreenWakeLock() {
  if (!('wakeLock' in navigator)) return false;
  try {
    wakeLockSentinel = await navigator.wakeLock.request('screen');
    wakeLockSentinel.addEventListener('release', () => {
      wakeLockSentinel = null;
      if (ui.wakeLockActive && document.visibilityState === 'visible') {
        // Released by OS
        ui.wakeLockActive = false;
        render();
      }
    });
    return true;
  } catch {
    return false;
  }
}

async function toggleWakeLock() {
  if (!('wakeLock' in navigator)) {
    showToast('Browser ini belum mendukung fitur Jaga Layar Tetap Nyala.', 'info');
    return;
  }
  if (ui.wakeLockActive) {
    ui.wakeLockActive = false;
    if (wakeLockSentinel) {
      try { await wakeLockSentinel.release(); } catch { /* ignore */ }
      wakeLockSentinel = null;
    }
    showToast('💡 Mode Jaga Layar Nyala dimatikan.', 'info');
  } else {
    const ok = await requestScreenWakeLock();
    if (ok) {
      ui.wakeLockActive = true;
      showToast('💡 Layar dijaga tetap menyala selama memantau pos.', 'success');
    } else {
      showToast('Tidak dapat mengaktifkan Jaga Layar Nyala.', 'info');
    }
  }
  render();
}

document.addEventListener('visibilitychange', () => {
  if (ui.wakeLockActive && document.visibilityState === 'visible' && !wakeLockSentinel) {
    requestScreenWakeLock();
  }
});

/* ===================== HELPERS ===================== */

function applyTheme(theme) {
  ui.theme = theme;
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem(THEME_STORAGE_KEY, theme);
}

function getRole() {
  return SIMPLE_ROLES.find((r) => r.id === ui.roleId) || null;
}

function setDefaultKindForRole(role) {
  if (!role || !role.bz) return;
  ui.selectedKind = 'CAMPUR';
  const zones = BUFFER_ZONES[role.bz]?.zones || [];
  ui.selectedZone = zones[0]?.id || 'ZONA 1';
}

function showToast(msg, type = 'info', showUndoBtn = false) {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `
    <span>${escapeHtml(msg)}</span>
    ${showUndoBtn ? `<button class="btn btn-sm btn-gold" data-action="undo-last" style="min-height:32px;padding:4px 10px">↩ Batalkan</button>` : ''}
  `;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.2s';
    setTimeout(() => el.remove(), 220);
  }, showUndoBtn ? 5500 : 2800);
}

function openModal(title, bodyHtml) {
  const root = document.getElementById('modal-root');
  if (!root) return;
  root.innerHTML = `
    <div class="modal-box">
      <div class="modal-header">
        <h3>${escapeHtml(title)}</h3>
        <button class="btn btn-sm btn-outline" data-action="close-modal">✕ Tutup</button>
      </div>
      <div>${bodyHtml}</div>
    </div>
  `;
  root.classList.remove('hidden');
}

function closeModal() {
  const root = document.getElementById('modal-root');
  if (!root) return;
  root.classList.add('hidden');
  root.innerHTML = '';
}

function friendlyStatus(st, agingCap) {
  if (st.maxWaitMin >= agingCap) return { text: 'ANTRE >3 JAM!', tone: 'red' };
  if (st.occupancyPct >= 80) return { text: 'PENUH', tone: 'red' };
  if (st.occupancyPct >= 60) return { text: 'HAMPIR PENUH', tone: 'amber' };
  return { text: 'LANCAR', tone: 'green' };
}

function generateSimplePosWaReport(role, state, metrics) {
  if (!role || !role.bz) return generateWaReport(state, metrics);
  const bz = BUFFER_ZONES[role.bz];
  const st = metrics.bzStats[role.bz];
  const fs = friendlyStatus(st, state.ops.params.agingCapMin);
  return [
    `*LAPORAN SITUASI ${bz.name.toUpperCase()}*`,
    `Satlantas Polresta Banyuwangi • Ops Raksha Kasih '26`,
    `Waktu: ${formatTimeWIB(Date.now())}`,
    ``,
    `• Status Kantung Parkir: *${fs.text}*`,
    `• Terisi Saat Ini: *${st.totalActive} / ${st.cap} unit* (${st.occupancyPct}%)`,
    `• Sedang Antre: ${st.antreUnits} unit`,
    `• Siap Jalan (Dipanggil Posko): ${st.siagaUnits} unit`,
    st.ditahanUnits > 0 ? `• Ditahan SKB (Non-Prioritas): ${st.ditahanUnits} unit` : null,
    `• Paling Lama Menunggu: *${formatDuration(st.maxWaitMin)}*`,
    ``,
    `Status Pelabuhan Ketapang: *${state.ops.portStatus}*`,
    `Demikian dilaporkan, komandan.`
  ].filter((x) => x !== null).join('\n');
}

function getActivePosNotes(state, bzCode = null) {
  return (state.warnings || [])
    .filter((w) => w.status === 'AKTIF' && String(w.sourceLabel || '').startsWith('CATATAN_POS:'))
    .map((w) => ({
      ...w,
      bz: String(w.sourceLabel).replace('CATATAN_POS:', '').trim()
    }))
    .filter((w) => !bzCode || w.bz === bzCode)
    .sort((a, b) => (b.reportedAt || 0) - (a.reportedAt || 0));
}

function getActiveEarlyWarnings(state) {
  return (state.warnings || [])
    .filter((w) => w.status === 'AKTIF' && !String(w.sourceLabel || '').startsWith('CATATAN_POS:'))
    .sort((a, b) => (b.reportedAt || 0) - (a.reportedAt || 0));
}

function renderEarlyWarningsCard(state, allowResolve = true) {
  const list = getActiveEarlyWarnings(state);
  if (list.length === 0) return '';
  const now = Date.now();
  return `
    <section class="card" style="border-color:var(--amber)">
      <div class="card-header">
        <div>
          <h2 class="card-title">🚨 Info Lonjakan Arus Luar Kota (${list.length})</h2>
          <div class="card-sub">Peringatan dini dari hulu / Tim Urai sebelum konvoi tiba di Ketapang.</div>
        </div>
      </div>
      <div class="queue-list">
        ${list.map((w) => {
          const remMin = Math.max(0, Math.round(((w.etaAt || now) - now) / 60000));
          return `
            <div class="queue-item siaga">
              <div class="flex-between">
                <strong>📍 ${escapeHtml(w.sourceLabel)} • ±${w.estVehicles} Unit</strong>
                <span class="pill pill-${remMin <= 30 ? 'red' : 'amber'}">${remMin > 0 ? `ETA ${formatDuration(remMin)}` : 'DIPERKIRAKAN TIBA'}</span>
              </div>
              <div class="text-sm text-muted">
                ${escapeHtml(w.vehicleType)} • Lapor ${formatTimeWIB(w.reportedAt)} oleh ${escapeHtml(w.reportedBy || 'Tim Urai')}
              </div>
              ${w.note ? `<div class="text-sm">${escapeHtml(w.note)}</div>` : ''}
              ${allowResolve ? `
                <div class="queue-actions">
                  <button class="btn btn-sm btn-green" data-action="resolve-warning" data-id="${w.id}">✓ Sudah Tiba / Selesai</button>
                </div>
              ` : ''}
            </div>
          `;
        }).join('')}
      </div>
    </section>
  `;
}

/* ===================== TOPBAR ===================== */

function renderTopbar(role, status) {
  const dotClass = status.mode === 'FIREBASE' ? (status.online ? 'online' : 'offline') : 'local';
  const syncText = status.mode === 'FIREBASE' ? (status.online ? 'Online' : 'Offline') : 'Lokal';

  return `
    <header class="topbar">
      <div class="topbar-brand">
        <img src="./icons/icon-192.png" alt="Logo Operasi Raksha Kasih" style="border-radius:10px" />
        <div style="min-width:0">
          <div class="topbar-title">${role ? escapeHtml(role.name) : "Satlantas Polresta Banyuwangi"}</div>
          <div class="topbar-sub">
            <span><span class="sync-dot ${dotClass}"></span> ${syncText}</span>
            <span>•</span>
            <span>${formatTimeWIB(Date.now())}</span>
            ${status.pendingSheetsCount > 0 ? `<span>• ⏳ ${status.pendingSheetsCount} antre Sheet</span>` : ''}
          </div>
        </div>
      </div>
      <div class="topbar-actions">
        ${ui.deferredInstallPrompt ? `<button class="icon-btn install-btn" data-action="install-pwa">⬇ Pasang</button>` : ''}
        <button class="icon-btn ${ui.wakeLockActive ? 'wake-on' : ''}" data-action="toggle-wakelock" title="Jaga Layar Tetap Nyala">💡</button>
        <button class="icon-btn" data-action="toggle-voice-audio" title="Suara Peringatan Otomatis">${ui.voiceEnabled ? '🔊' : '🔇'}</button>
        <button class="icon-btn" data-action="toggle-theme" title="Ubah Tema Siang / Malam">${ui.theme === 'dark' ? '☀️<span class="hide-xs"> Siang</span>' : '🌙<span class="hide-xs"> Malam</span>'}</button>
        ${role ? `<button class="icon-btn" data-action="switch-role">⇄ Ganti<span class="hide-xs"> Pos</span></button>` : ''}
      </div>
    </header>
  `;
}

/* ===================== 1. PILIH POS (1 KETUKAN LANGSUNG MASUK) ===================== */

function renderRolePicker(state, metrics, status) {
  const agingCap = state.ops.params.agingCapMin;
  const bzRoles = SIMPLE_ROLES.filter((r) => r.bz);
  const cmdRoles = SIMPLE_ROLES.filter((r) => !r.bz);

  return `
    ${renderTopbar(null, status)}
    <main class="main-content" style="max-width:680px">
      <section class="role-hero">
        <img src="./icons/icon-192.png" alt="Logo Operasi Raksha Kasih" width="76" height="76" style="border-radius:18px;margin-bottom:8px;box-shadow:0 6px 20px rgba(0,0,0,0.45)" />
        <h1>Operasi Raksha Kasih</h1>
        <p>Pilih <strong>pos tempat Anda bertugas</strong> hari ini (cukup 1 ketukan, langsung masuk):</p>
      </section>

      <div class="section-label">🅿️ 5 Kantung Parkir (Anggota Lapangan)</div>
      <div class="pos-list-simple">
        ${bzRoles.map((r) => {
          const st = metrics.bzStats[r.bz];
          const fs = friendlyStatus(st, agingCap);
          return `
            <button class="pos-pick-btn" data-action="enter-role" data-role="${r.id}">
              <div class="pos-pick-left">
                <div class="pos-letter ${r.color}">${r.letter}</div>
                <div style="min-width:0">
                  <div class="pos-pick-name">${escapeHtml(r.name)}</div>
                  <div class="pos-pick-desc">${escapeHtml(r.desc)}</div>
                </div>
              </div>
              <div class="pos-pick-right">
                <div class="pos-pick-count">${st.totalActive}<span class="text-sm text-muted">/${st.cap}</span></div>
                <span class="pill pill-${fs.tone}" style="font-size:10.5px">${fs.text}</span>
              </div>
            </button>
          `;
        }).join('')}
      </div>

      <div class="section-label">★ Posko Terpadu & Tim Urai</div>
      <div class="pos-list-simple">
        ${cmdRoles.map((r) => `
          <button class="pos-pick-btn" data-action="enter-role" data-role="${r.id}">
            <div class="pos-pick-left">
              <div class="pos-letter ${r.color}">${r.letter}</div>
              <div>
                <div class="pos-pick-name">${escapeHtml(r.name)}</div>
                <div class="pos-pick-desc">${escapeHtml(r.desc)}</div>
              </div>
            </div>
            <div class="pos-pick-right">
              <span class="pill pill-${r.isPosko ? (state.ops.portStatus === 'MERAH' ? 'red' : state.ops.portStatus === 'KUNING' ? 'amber' : 'green') : 'blue'}">
                ${r.isPosko ? state.ops.portStatus : 'PATROLI'}
              </span>
            </div>
          </button>
        `).join('')}
      </div>
    </main>
  `;
}

/* ===================== 2. LAYAR ANGGOTA DI KANTUNG PARKIR ===================== */

function renderFieldPosMainTab(role, state, metrics) {
  const bzCode = role.bz;
  const bz = BUFFER_ZONES[bzCode];
  const st = metrics.bzStats[bzCode];
  const agingCap = state.ops.params.agingCapMin;
  const fs = friendlyStatus(st, agingCap);
  const now = Date.now();

  const isHrm = bzCode === 'HRM';
  const isGwd = bzCode === 'GWD';
  const nextDest = bz.nextBz === 'ASDP' ? 'PELABUHAN ASDP' : `POS ${BUFFER_ZONES[bz.nextBz].shortName.toUpperCase()}`;

  const siagaList = state.entries.filter((e) => e.bz === bzCode && e.status === 'SIAGA_JALAN');
  const activeList = state.entries
    .filter((e) => e.bz === bzCode && e.status !== 'BERANGKAT' && e.status !== 'DIALIHKAN')
    .sort((a, b) => {
      if (a.status === 'SIAGA_JALAN' && b.status !== 'SIAGA_JALAN') return -1;
      if (b.status === 'SIAGA_JALAN' && a.status !== 'SIAGA_JALAN') return 1;
      if (a.status === 'DITAHAN' && b.status !== 'DITAHAN') return 1;
      if (b.status === 'DITAHAN' && a.status !== 'DITAHAN') return -1;
      return a.enteredAt - b.enteredAt;
    });

  const padColorClass =
    ui.selectedKind === 'HIJAU' ? 'is-green' :
    ui.selectedKind === 'TAHAN' ? 'is-red' :
    ui.selectedKind === 'REGULER' || ui.selectedKind === 'PENUMPANG' ? 'is-blue' : '';

  const recentPosEntries = [...activeList]
    .sort((a, b) => (b.enteredAt || 0) - (a.enteredAt || 0))
    .slice(0, 5);
  const exitGateClosed = Boolean(state.ops.weatherChecklist?.ringRoad);

  return `
    ${state.ops.portStatus === 'MERAH' ? `
      <div class="banner banner-danger">
        <div class="banner-text"><strong>🔴 PELABUHAN STATUS MERAH (Antre &gt;3 km)!</strong> Delaying system penuh aktif — tahan arus &amp; lepas hanya sesuai perintah HT Posko.</div>
      </div>
    ` : state.ops.portStatus === 'KUNING' ? `
      <div class="banner banner-warn">
        <div class="banner-text"><strong>🟡 PELABUHAN STATUS KUNING (Antre 1–3 km)</strong> — Siagakan gerbang &amp; pantau kepadatan kantung parkir.</div>
      </div>
    ` : ''}

    ${exitGateClosed ? `
      <div class="banner banner-danger">
        <div class="banner-text"><strong>🚦 PENUTUPAN SEMENTARA KELUAR ASDP AKTIF!</strong> Kapal sedang bongkar — arus depan ASDP &amp; Simp. 3 Farly ditutup sementara.</div>
      </div>
    ` : ''}

    ${state.ops.weatherAlert ? `
      <div class="banner banner-danger">
        <div class="banner-text"><strong>⛈️ CUACA BURUK / KAPAL TUNDA!</strong> ${isGwd ? 'Jika GWD penuh, alihkan mobil ke UPPKB Watudodol.' : 'Tahan pelepasan & tunggu arahan HT Posko.'}</div>
      </div>
    ` : ''}

    ${siagaList.length > 0 ? `
      <div class="banner banner-danger">
        <div class="banner-text">
          <strong>📣 PERINTAH POSKO: LEPAS SEKARANG!</strong><br/>
          Berangkatkan <strong>${siagaList.reduce((s, e) => s + Number(e.units), 0)} unit</strong> menuju <strong>${escapeHtml(nextDest)}</strong>.
        </div>
        ${ui.fieldMode !== 'OUT' ? `<button class="btn btn-sm btn-gold" data-action="set-field-mode" data-val="OUT">Menu Keluar →</button>` : ''}
      </div>
    ` : ''}

    <!-- KARTU 1: KONDISI POS SAYA -->
    <section class="card">
      <div class="flex-between mb-8">
        <div>
          <h2 class="card-title" style="font-size:18px">🅿️ ${escapeHtml(role.name)}</h2>
          <div class="text-sm text-muted">Arah selanjutnya: <strong>${escapeHtml(nextDest)}</strong> (${bz.distance})</div>
        </div>
        <span class="pill pill-${fs.tone}" style="font-size:12.5px;padding:5px 11px">${fs.text}</span>
      </div>

      <div class="progress-track">
        <div class="progress-fill ${fs.tone}" style="width:${Math.min(100, st.occupancyPct)}%"></div>
      </div>

      <div class="big-stat-box">
        <div class="big-stat">
          <div class="big-stat-num">${st.totalActive}<span class="big-stat-sub">/${st.cap}</span></div>
          <div class="big-stat-lbl">Terisi (${st.occupancyPct}%)</div>
        </div>
        <div class="big-stat ${st.maxWaitMin >= agingCap ? 'danger' : ''}">
          <div class="big-stat-num">${formatDuration(st.maxWaitMin)}</div>
          <div class="big-stat-lbl">${st.maxWaitMin >= agingCap ? '⚠️ SUDAH >3 JAM!' : 'Paling Lama Antre'}</div>
        </div>
      </div>

      ${bz.crossingRisk ? `
        <div class="banner banner-warn mt-12" style="margin-bottom:0">
          <div class="banner-text">⚠️ <strong>Posisi Kanan Jalan:</strong> Keluar/masuk konvoi 10–15 truk, hentikan arus 2 arah.</div>
        </div>
      ` : ''}
      ${isGwd ? `
        <div class="banner banner-info mt-12" style="margin-bottom:0">
          <div class="banner-text">⚡ <strong>Ingat:</strong> Baterai mobil listrik (EV) wajib <strong>&lt;50%</strong>. Jika GWD penuh → alihkan ke <strong>UPPKB Watudodol</strong>.</div>
        </div>
      ` : ''}
    </section>

    <!-- KARTU 2: OPERASI CEPAT POS (SUARA HT + MASUK / KELUAR ACAK / ISI FISIK %) -->
    <section class="card">
      <div class="card-header" style="margin-bottom:10px">
        <h2 class="card-title">⚡ Operasi Cepat Pos</h2>
        <span class="text-sm text-muted">Tanpa menatap layar / 2 ketukan</span>
      </div>

      <!-- Tombol Perintah Suara (Hands-Free Seperti HT) -->
      <button type="button" class="voice-btn ${ui.voiceListening ? 'listening' : ''}" data-action="start-voice">
        ${ui.voiceListening
          ? '🔴 MENDENGARKAN... Ucapkan jumlah & jenis'
          : '🎙️ LAPOR SUARA (HT) — Ketuk & Bicara'}
      </button>
      ${ui.lastVoiceHeard ? `
        <div class="text-sm text-muted mb-8" style="text-align:center">Terakhir terdengar: <em>"${escapeHtml(ui.lastVoiceHeard)}"</em></div>
      ` : ''}

      <!-- 3 Mode Cepat: Masuk | Keluar/Geser | Isi Fisik -->
      <div class="mode-tabs">
        <button type="button" class="mode-tab ${ui.fieldMode === 'IN' ? 'active-in' : ''}" data-action="set-field-mode" data-val="IN">➕ Masuk</button>
        <button type="button" class="mode-tab ${ui.fieldMode === 'OUT' ? 'active-out' : ''}" data-action="set-field-mode" data-val="OUT">➖ Keluar/Geser</button>
        <button type="button" class="mode-tab ${ui.fieldMode === 'PHYS' ? 'active-phys' : ''}" data-action="set-field-mode" data-val="PHYS">⏱️ Isi Fisik</button>
      </div>

      ${ui.fieldMode === 'IN' ? `
        <!-- MODE MASUK -->
        <div class="chip-row ${isHrm ? 'cols-2' : 'cols-3'} mb-8">
          <button type="button" class="chip-btn ${ui.selectedKind === 'CAMPUR' ? 'active-amber' : ''}" data-action="pick-kind" data-val="CAMPUR">
            <span>🔀 Campur / Semua</span>
          </button>
          ${isGwd ? `
            <button type="button" class="chip-btn ${ui.selectedKind === 'PENUMPANG' ? 'active' : ''}" data-action="pick-kind" data-val="PENUMPANG">
              <span>🚗 Mobil / Bus</span>
              <span style="font-size:11px;font-weight:600;opacity:0.85">Kendaraan Kecil</span>
            </button>
            <button type="button" class="chip-btn ${ui.selectedKind === 'EV' ? 'active-green' : ''}" data-action="pick-kind" data-val="EV">
              <span>⚡ Mobil Listrik</span>
              <span style="font-size:11px;font-weight:600;opacity:0.85">EV Baterai &lt;50%</span>
            </button>
          ` : `
            <button type="button" class="chip-btn ${ui.selectedKind === 'HIJAU' ? 'active-green' : ''}" data-action="pick-kind" data-val="HIJAU">
              <span>🟢 Prioritas</span>
              <span style="font-size:11px;font-weight:600;opacity:0.85">Sembako / BBM</span>
            </button>
            <button type="button" class="chip-btn ${ui.selectedKind === 'REGULER' ? 'active' : ''}" data-action="pick-kind" data-val="REGULER">
              <span>🔵 Truk Reguler</span>
              <span style="font-size:11px;font-weight:600;opacity:0.85">Muatan Umum</span>
            </button>
            ${isHrm ? `
              <button type="button" class="chip-btn ${ui.selectedKind === 'TAHAN' ? 'active-red' : ''}" data-action="pick-kind" data-val="TAHAN">
                <span>🛑 Tahan SKB</span>
                <span style="font-size:11px;font-weight:600;opacity:0.85">Dilarang Melintas</span>
              </button>
            ` : ''}
          `}
        </div>

        <div class="quick-pad">
          ${[1, 5, 10, 15, 25].map((n) => `
            <button type="button" class="quick-num-btn ${padColorClass}" data-action="quick-add" data-units="${n}">
              +${n}<span>unit</span>
            </button>
          `).join('')}
        </div>
        <form id="custom-in-form" class="custom-qty-row">
          <input type="number" id="custom-in-units" class="input" min="1" max="500" inputmode="numeric" placeholder="Jumlah lain (mis. 3, 7, 12)..." />
          <button type="submit" class="btn btn-sm btn-green">+ Masuk</button>
        </form>
      ` : ui.fieldMode === 'OUT' ? `
        <!-- MODE KELUAR ACAK / SEBAGIAN (OTOMATIS POTONG FIFO) -->
        <div class="banner banner-info mb-8" style="padding:9px 12px;font-size:12.5px">
          <div class="banner-text">
            <strong>Keluar / Geser Cepat:</strong> Pilih jenis yang keluar gerbang lalu ketuk jumlahnya. Otomatis potong antrean terlama (FIFO) → <strong>${escapeHtml(nextDest)}</strong>.
          </div>
        </div>
        ${!isGwd ? `
          <div class="chip-row cols-3 keep-row mb-8">
            <button type="button" class="chip-btn ${ui.outFilter === 'ANY' ? 'active-amber' : ''}" data-action="pick-out-filter" data-val="ANY">
              <span>🔀 Campur</span>
              <span style="font-size:10.5px;font-weight:600;opacity:0.85">Terlama</span>
            </button>
            <button type="button" class="chip-btn ${ui.outFilter === 'HIJAU' ? 'active-green' : ''}" data-action="pick-out-filter" data-val="HIJAU">
              <span>🟢 Prioritas</span>
              <span style="font-size:10.5px;font-weight:600;opacity:0.85">Sembako</span>
            </button>
            <button type="button" class="chip-btn ${ui.outFilter === 'REGULER' ? 'active' : ''}" data-action="pick-out-filter" data-val="REGULER">
              <span>🔵 Reguler</span>
              <span style="font-size:10.5px;font-weight:600;opacity:0.85">Umum</span>
            </button>
          </div>
        ` : ''}
        <div class="quick-pad">
          ${[1, 5, 10, 15, 25].map((n) => `
            <button type="button" class="quick-num-btn is-amber" data-action="quick-out" data-units="${n}">
              -${n}<span>keluar</span>
            </button>
          `).join('')}
        </div>
        <form id="custom-out-form" class="custom-qty-row">
          <input type="number" id="custom-out-units" class="input" min="1" max="500" inputmode="numeric" placeholder="Jumlah keluar lain (mis. 4, 8, 12)..." />
          <button type="submit" class="btn btn-sm btn-amber">- Keluar</button>
        </form>
      ` : `
        <!-- MODE UPDATE KONDISI FISIK CEPAT (15-30 MENIT SEKALI) -->
        <div class="banner banner-info mb-8" style="padding:9px 12px;font-size:12.5px">
          <div class="banner-text">
            <strong>Fokus Jalan Raya:</strong> Saat macet padat tidak perlu hitung satu-satu. Cukup ketuk kondisi fisik kantung parkir <strong>15–30 menit sekali</strong> saat jeda HT.
          </div>
        </div>
        <div class="phys-grid mb-8">
          <button type="button" class="phys-btn p-green" data-action="set-phys-pct" data-pct="0">0%<span>Kosong</span></button>
          <button type="button" class="phys-btn p-green" data-action="set-phys-pct" data-pct="25">25%<span>~${Math.round(st.cap * 0.25)}</span></button>
          <button type="button" class="phys-btn p-amber" data-action="set-phys-pct" data-pct="50">50%<span>~${Math.round(st.cap * 0.50)}</span></button>
          <button type="button" class="phys-btn p-amber" data-action="set-phys-pct" data-pct="75">75%<span>~${Math.round(st.cap * 0.75)}</span></button>
          <button type="button" class="phys-btn p-red" data-action="set-phys-pct" data-pct="100">100%<span>Penuh</span></button>
        </div>
        <form id="phys-custom-form" class="flex-gap mt-8">
          <input type="number" id="phys-custom-units" class="input" style="flex:1" min="0" max="2000" value="${st.totalActive}" placeholder="Atau ketik taksiran unit fisik..." />
          <button type="submit" class="btn btn-primary">✓ Sesuaikan</button>
        </form>
        <button type="button" class="btn btn-green btn-block mt-12" data-action="open-pos-wa">📲 Lapor WA Kondisi Pos Ini</button>
      `}

      ${store.getStatus().lastUndo ? `
        <button type="button" class="btn btn-sm btn-outline btn-block mt-12" data-action="undo-last">
          ↩ Batalkan Terakhir: ${escapeHtml(store.getStatus().lastUndo.label)}
        </button>
      ` : ''}
    </section>

    ${ui.fieldMode === 'IN' && recentPosEntries.length > 0 ? `
      <!-- RIWAYAT RINGKAS 5 INPUT TERAKHIR POS -->
      <section class="card">
        <div class="card-header" style="margin-bottom:8px">
          <h2 class="card-title" style="font-size:14.5px">🕒 5 Input Aktif Terbaru Pos ${escapeHtml(bz.shortName)}</h2>
          <span class="text-sm text-muted">Cek cepat &amp; koreksi</span>
        </div>
        <div class="recent-strip">
          ${recentPosEntries.map((e) => `
            <div class="recent-row">
              <div class="flex-gap" style="min-width:0">
                <span class="card-code ${e.cardType === 'HIJAU' ? 'hijau' : e.status === 'DITAHAN' ? 'tahan' : ''}" style="font-size:12.5px">${escapeHtml(e.cardCode)}</span>
                <strong>${e.units} unit</strong>
                <span class="text-sm text-muted">• ${formatTimeWIB(e.enteredAt)}</span>
              </div>
              <button type="button" class="btn btn-outline btn-sm" style="min-height:32px;padding:4px 8px" data-action="delete-entry" data-id="${e.id}" title="Hapus jika salah ketuk">🗑</button>
            </div>
          `).join('')}
        </div>
      </section>
    ` : ''}

    ${ui.fieldMode === 'OUT' && activeList.length > 0 ? `
      <!-- ANTREAN SIAP DILEPAS / GESER (KHUSUS MODE KELUAR) -->
      <section class="card">
        <div class="card-header">
          <h2 class="card-title">➡ Antrean Siap Dilepas / Geser (${activeList.length})</h2>
        </div>
        <div class="queue-list">
          ${activeList.map((e) => {
            const waitMin = minutesSince(e.enteredAt, now);
            const overAging = e.status === 'ANTRE' && waitMin >= agingCap;
            const isSiaga = e.status === 'SIAGA_JALAN';
            const isTahan = e.status === 'DITAHAN';
            const codeClass = e.cardType === 'HIJAU' ? 'hijau' : isTahan ? 'tahan' : '';
            return `
              <div class="queue-item ${e.cardType === 'HIJAU' ? 'priority' : ''} ${isSiaga ? 'siaga' : ''} ${overAging ? 'aging-alert' : ''} ${isTahan ? 'ditahan' : ''}">
                <div class="queue-head">
                  <div class="flex-gap">
                    <span class="card-code ${codeClass}">${escapeHtml(e.cardCode)}</span>
                    <strong style="font-size:17px">${e.units} Unit</strong>
                    ${isSiaga ? `<span class="pill pill-amber">📣 DIPANGGIL POSKO</span>` : ''}
                    ${overAging ? `<span class="pill pill-red">⚠️ >3 JAM</span>` : ''}
                    ${isTahan ? `<span class="pill pill-red">🛑 DITAHAN</span>` : ''}
                  </div>
                  <span class="text-sm font-mono"><strong>${formatDuration(waitMin)}</strong></span>
                </div>
                <div class="text-sm text-muted">
                  ${escapeHtml(e.category)} • Masuk ${formatTimeWIB(e.enteredAt)}
                </div>
                <div class="queue-actions">
                  ${!isTahan ? `
                    <button class="btn btn-green" style="flex:1" data-action="relay-entry" data-id="${e.id}">
                      ${bz.nextBz === 'ASDP' ? '🚢 MASUK PELABUHAN ASDP' : `➡ GESER KE ${escapeHtml(nextDest)}`}
                    </button>
                  ` : `
                    <button class="btn btn-amber" style="flex:1" data-action="release-held" data-id="${e.id}">
                      ✅ Bebaskan Masuk Antrean
                    </button>
                  `}
                  <button class="btn btn-outline btn-sm" data-action="delete-entry" data-id="${e.id}" title="Hapus jika salah input">🗑</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </section>
    ` : ''}

    <!-- KARTU 3: CATATAN PETUGAS DI POS INI (OPSIONAL & TERPANTAU LINTAS POS) -->
    ${(() => {
      const myNotes = getActivePosNotes(state, bzCode);
      const otherNotes = getActivePosNotes(state).filter((n) => n.bz !== bzCode);
      return `
        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">📝 Catatan Petugas di Pos Ini (Opsional)</h2>
              <div class="card-sub">Informasi situasi/kendala pos ini — otomatis terbaca oleh pos lain &amp; Posko Terpadu.</div>
            </div>
          </div>

          <form id="pos-note-form" class="flex-gap mb-8">
            <input type="text" id="pos-note-input" class="input" style="flex:1" maxlength="280" placeholder="Tulis info pos (mis. truk mogok, hujan deras, antrean meluber)..." />
            <button type="submit" class="btn btn-primary">💾 Kirim</button>
          </form>

          ${myNotes.length > 0 ? `
            <div class="queue-list mb-8">
              ${myNotes.map((n) => `
                <div class="queue-item siaga">
                  <div class="flex-between">
                    <strong class="text-sm">📌 Info Pos ${escapeHtml(bz.shortName)} • ${formatTimeWIB(n.reportedAt)}</strong>
                    <button type="button" class="btn btn-outline btn-sm" data-action="clear-pos-note" data-id="${n.id}">✓ Selesai</button>
                  </div>
                  <div class="text-sm">${escapeHtml(n.note)}</div>
                </div>
              `).join('')}
            </div>
          ` : `
            <div class="text-sm text-muted">Belum ada catatan kendala aktif di Pos ${escapeHtml(bz.shortName)}.</div>
          `}

          ${otherNotes.length > 0 ? `
            <div class="mt-12">
              <div class="text-sm" style="font-weight:800;margin-bottom:6px;color:var(--gold)">📡 Pantauan Catatan Pos Lain (${otherNotes.length})</div>
              <div class="queue-list">
                ${otherNotes.map((n) => {
                  const otherBz = BUFFER_ZONES[n.bz];
                  return `
                    <div class="queue-item" style="border-left:4px solid var(--gold)">
                      <div class="flex-between text-sm">
                        <strong>${otherBz ? `Pos ${escapeHtml(otherBz.shortName)}` : escapeHtml(n.reportedBy)}</strong>
                        <span class="text-muted">${formatTimeWIB(n.reportedAt)}</span>
                      </div>
                      <div class="text-sm">${escapeHtml(n.note)}</div>
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
          ` : ''}
        </section>
      `;
    })()}
  `;
}

/* ===================== PETA SKEMA INTERAKTIF (SESUAI VIDEO SIMULASI) ===================== */

function renderCorridorMapCard(state, metrics, allowExitToggle = false) {
  const agingCap = state.ops.params.agingCapMin;
  const exitGateClosed = Boolean(state.ops.weatherChecklist?.ringRoad);

  const toneColors = {
    green: { fill: '#113a27', stroke: '#22c55e', badge: '#4ade80' },
    amber: { fill: '#422c0c', stroke: '#f59e0b', badge: '#fbbf24' },
    red: { fill: '#471316', stroke: '#ef4444', badge: '#f87171' }
  };

  const getStyle = (code) => {
    const fs = friendlyStatus(metrics.bzStats[code], agingCap);
    return { ...toneColors[fs.tone], st: metrics.bzStats[code], fs };
  };

  const bls = getStyle('BLS');
  const psr = getStyle('PSR');
  const srt = getStyle('SRT');
  const hrm = getStyle('HRM');
  const gwd = getStyle('GWD');

  return `
    <section class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">🗺️ Peta Rekayasa Lalu Lintas & Estafet 5 Buffer Zone</h2>
          <div class="card-sub">Alur Truk: Hermanto → Sritanjung → Pusri → Bulusan → ASDP • Alur R4: GWD → ASDP.</div>
        </div>
        ${allowExitToggle ? `
          <button class="btn btn-sm ${exitGateClosed ? 'btn-red' : 'btn-outline'} btn-mobile-full" style="font-size:clamp(12px,3.2vw,13.5px);white-space:nowrap" data-action="toggle-asdp-exit">
            ${exitGateClosed ? '✅ Buka Arus Keluar ASDP' : '🚦 Tutup Sementara Keluar ASDP'}
          </button>
        ` : ''}
      </div>

      ${exitGateClosed ? `
        <div class="banner banner-danger mb-8">
          <div class="banner-text">
            <strong>🚦 PENUTUPAN SEMENTARA KELUAR PELABUHAN ASDP AKTIF:</strong><br/>
            • <strong>Pintu Keluar ASDP:</strong> Tutup arus Utara → Selatan • <strong>Simp. 3 Farly:</strong> Tutup arus Selatan → Utara.<br/>
            • Keluar ASDP: tujuan Banyuwangi arahkan ke <strong>Selatan</strong>, tujuan Surabaya belok kanan lurus ke <strong>Utara</strong>.
          </div>
        </div>
      ` : ''}

      <div class="corridor-map-wrap">
        <svg class="corridor-svg" viewBox="0 0 980 408" xmlns="http://www.w3.org/2000/svg">
          <!-- Background -->
          <rect x="0" y="0" width="980" height="408" rx="12" fill="#081529"/>

          <!-- Header Pill Jalan Lingkar -->
          <rect x="86" y="10" width="408" height="24" rx="12" fill="#0f2942" stroke="#38bdf8" stroke-width="1.2"/>
          <text x="290" y="26" fill="#93c5fd" font-size="11" font-weight="800" text-anchor="middle">JALAN LINGKAR • UMUM BWI ↔ SBY (LARANG &gt;4M DI FARLY)</text>

          <!-- Ring Road Path -->
          <path d="M 76 196 L 76 52 L 504 52 L 504 196" fill="none" stroke="#334155" stroke-width="16" stroke-linejoin="round"/>
          <path d="M 76 196 L 76 52 L 504 52 L 504 196" fill="none" stroke="#38bdf8" stroke-width="1.5" stroke-dasharray="8 6"/>

          <!-- Ring Road Interior Block -->
          <rect x="150" y="70" width="280" height="100" rx="10" fill="#0e261c" stroke="#22c55e" stroke-opacity="0.4" stroke-width="1.5"/>
          <text x="290" y="108" fill="#86efac" font-size="11.5" font-weight="800" text-anchor="middle">JALUR ALTERNATIF UMUM</text>
          <text x="290" y="128" fill="#cbd5e1" font-size="10.5" text-anchor="middle">Banyuwangi ↔ Surabaya</text>
          <text x="290" y="148" fill="#94a3b8" font-size="10" text-anchor="middle">Kendaraan &gt;4m dilarang lewat Farly</text>

          <!-- Main National Road (Straight, Zero Overlap) -->
          <path d="M 18 196 L 962 196" fill="none" stroke="#334155" stroke-width="24" stroke-linecap="round"/>
          <path d="M 18 196 L 962 196" fill="none" stroke="#fbbf24" stroke-width="2" stroke-dasharray="10 8"/>

          <!-- Simp 3 Farly & Simp 3 KP3 -->
          <rect x="14" y="106" width="124" height="32" rx="8" fill="${exitGateClosed ? '#7f1d1d' : '#1e3a8a'}" stroke="${exitGateClosed ? '#ef4444' : '#60a5fa'}" stroke-width="2"/>
          <text x="76" y="126" fill="#fff" font-size="10.5" font-weight="900" text-anchor="middle">SIMP. 3 FARLY</text>
          ${exitGateClosed ? '<circle cx="76" cy="196" r="10" fill="#ef4444" stroke="#fff" stroke-width="2"/><text x="76" y="200" fill="#fff" font-size="10" font-weight="900" text-anchor="middle">✕</text>' : ''}

          <rect x="442" y="106" width="124" height="32" rx="8" fill="#1e3a8a" stroke="#60a5fa" stroke-width="2"/>
          <text x="504" y="126" fill="#fff" font-size="10.5" font-weight="900" text-anchor="middle">SIMP. 3 KP3</text>

          <!-- TERMINAL SRITANJUNG (Top Right, Kanan Jalan) -->
          <g class="corridor-node" data-action="inspect-pos-map" data-bz="SRT">
            <rect x="582" y="42" width="176" height="106" rx="10" fill="${srt.fill}" stroke="${srt.stroke}" stroke-width="2.5"/>
            <text x="670" y="66" fill="#fff" font-size="12" font-weight="900" text-anchor="middle">S • SRITANJUNG</text>
            <text x="670" y="93" fill="${srt.badge}" font-size="18" font-weight="900" text-anchor="middle">${srt.st.totalActive}/${srt.st.cap}</text>
            <text x="670" y="114" fill="#cbd5e1" font-size="10" text-anchor="middle">Batas Geofencing 2,65 km</text>
            <text x="670" y="135" fill="${srt.badge}" font-size="10.5" font-weight="800" text-anchor="middle">${srt.fs.text}</text>
          </g>

          <!-- LAHAN PAK HERMANTO (Far Top Right, Kanan Jalan) -->
          <g class="corridor-node" data-action="inspect-pos-map" data-bz="HRM">
            <rect x="786" y="42" width="176" height="106" rx="10" fill="${hrm.fill}" stroke="${hrm.stroke}" stroke-width="2.5"/>
            <text x="874" y="66" fill="#fff" font-size="12" font-weight="900" text-anchor="middle">H • HERMANTO</text>
            <text x="874" y="93" fill="${hrm.badge}" font-size="18" font-weight="900" text-anchor="middle">${hrm.st.totalActive}/${hrm.st.cap}</text>
            <text x="874" y="114" fill="#cbd5e1" font-size="10" text-anchor="middle">Filter SKB • ±7,1 km</text>
            <text x="874" y="135" fill="${hrm.badge}" font-size="10.5" font-weight="800" text-anchor="middle">${hrm.fs.text}</text>
          </g>

          <!-- Top Lane Labels (y=154..178, Clear of Boxes & Road) -->
          <rect x="526" y="155" width="90" height="21" rx="10" fill="#1e293b" stroke="#fbbf24" stroke-opacity="0.5"/>
          <text x="571" y="169" fill="#fbbf24" font-size="10" font-weight="800" text-anchor="middle">↙ Ke Pusri</text>

          <rect x="702" y="155" width="96" height="21" rx="10" fill="#1e293b" stroke="#fbbf24" stroke-opacity="0.5"/>
          <text x="750" y="169" fill="#fbbf24" font-size="10" font-weight="800" text-anchor="middle">← Estafet</text>

          <text x="962" y="170" fill="#cbd5e1" font-size="10" font-weight="800" text-anchor="end">SURABAYA / SITUBONDO →</text>

          <!-- Bottom Lane Labels (y=216..240, Clear of Road & Boxes) -->
          <text x="18" y="232" fill="#cbd5e1" font-size="10" font-weight="800">← KOTA BWI</text>

          <rect x="182" y="217" width="88" height="21" rx="10" fill="#052e16" stroke="#4ade80" stroke-opacity="0.6"/>
          <text x="226" y="231" fill="#4ade80" font-size="10" font-weight="800" text-anchor="middle">ASDP →</text>

          <rect x="404" y="217" width="112" height="21" rx="10" fill="#1e293b" stroke="#fbbf24" stroke-opacity="0.5"/>
          <text x="460" y="231" fill="#fbbf24" font-size="10" font-weight="800" text-anchor="middle">← Ke Bulusan</text>

          <text x="867" y="232" fill="#93c5fd" font-size="10" font-weight="800" text-anchor="middle">KHUSUS MOBIL PRIBADI (R4)</text>

          <!-- BULUSAN (Bottom Left) -->
          <g class="corridor-node" data-action="inspect-pos-map" data-bz="BLS">
            <rect x="18" y="248" width="166" height="110" rx="10" fill="${bls.fill}" stroke="${bls.stroke}" stroke-width="2.5"/>
            <text x="101" y="272" fill="#fff" font-size="12" font-weight="900" text-anchor="middle">B • BULUSAN</text>
            <text x="101" y="299" fill="${bls.badge}" font-size="18" font-weight="900" text-anchor="middle">${bls.st.totalActive}/${bls.st.cap}</text>
            <text x="101" y="320" fill="#cbd5e1" font-size="10" text-anchor="middle">Siap Muat • ±500 m</text>
            <text x="101" y="341" fill="${bls.badge}" font-size="10.5" font-weight="800" text-anchor="middle">${bls.fs.text}</text>
          </g>

          <!-- LCM -->
          <rect x="198" y="258" width="56" height="90" rx="8" fill="#172554" stroke="#64748b" stroke-width="1.5"/>
          <text x="226" y="308" fill="#cbd5e1" font-size="12" font-weight="900" text-anchor="middle">LCM</text>

          <!-- ASDP KETAPANG -->
          <rect x="268" y="248" width="184" height="110" rx="10" fill="#1e293b" stroke="#fbbf24" stroke-width="2.5"/>
          <text x="360" y="272" fill="#fbbf24" font-size="12" font-weight="900" text-anchor="middle">⚓ ASDP KETAPANG</text>
          <text x="360" y="295" fill="#fff" font-size="11.5" font-weight="800" text-anchor="middle">STATUS: ${state.ops.portStatus}</text>
          <text x="360" y="317" fill="#cbd5e1" font-size="10.5" text-anchor="middle">Masuk Kapal: ${metrics.totalDeparted} unit</text>
          <text x="360" y="338" fill="#93c5fd" font-size="10.5" text-anchor="middle">${state.ops.activeVessels} Kapal • ${state.ops.activeDocks} Dermaga</text>
          ${exitGateClosed ? '<circle cx="360" cy="196" r="10" fill="#ef4444" stroke="#fff" stroke-width="2"/><text x="360" y="200" fill="#fff" font-size="10" font-weight="900" text-anchor="middle">✕</text>' : ''}

          <!-- PT. PUSRI -->
          <g class="corridor-node" data-action="inspect-pos-map" data-bz="PSR">
            <rect x="466" y="248" width="174" height="110" rx="10" fill="${psr.fill}" stroke="${psr.stroke}" stroke-width="2.5"/>
            <text x="553" y="272" fill="#fff" font-size="12" font-weight="900" text-anchor="middle">P • PT. PUSRI</text>
            <text x="553" y="299" fill="${psr.badge}" font-size="18" font-weight="900" text-anchor="middle">${psr.st.totalActive}/${psr.st.cap}</text>
            <text x="553" y="320" fill="#cbd5e1" font-size="10" text-anchor="middle">Logistik • ±1,6 km</text>
            <text x="553" y="341" fill="${psr.badge}" font-size="10.5" font-weight="800" text-anchor="middle">${psr.fs.text}</text>
          </g>

          <!-- Flow Badge GWD -> ASDP -->
          <rect x="652" y="292" width="108" height="22" rx="11" fill="#0f2942" stroke="#38bdf8" stroke-opacity="0.5"/>
          <text x="706" y="307" fill="#93c5fd" font-size="10" font-weight="800" text-anchor="middle">← R4 ke ASDP</text>

          <!-- GRAND WATU DODOL / GWD (Bottom Right, Kiri Jalan) -->
          <g class="corridor-node" data-action="inspect-pos-map" data-bz="GWD">
            <rect x="772" y="248" width="190" height="110" rx="10" fill="${gwd.fill}" stroke="${gwd.stroke}" stroke-width="2.5"/>
            <text x="867" y="272" fill="#fff" font-size="12" font-weight="900" text-anchor="middle">G • GWD (R4 / KK)</text>
            <text x="867" y="299" fill="${gwd.badge}" font-size="18" font-weight="900" text-anchor="middle">${gwd.st.totalActive}/${gwd.st.cap}</text>
            <text x="867" y="320" fill="#cbd5e1" font-size="10" text-anchor="middle">Mobil Pribadi • EV &lt;50%</text>
            <text x="867" y="341" fill="${gwd.badge}" font-size="10.5" font-weight="800" text-anchor="middle">${gwd.fs.text}</text>
          </g>

          <!-- Footer Legend -->
          <text x="490" y="388" fill="#94a3b8" font-size="10.5" font-weight="600" text-anchor="middle">🟢 Lancar   •   🟡 Hampir Penuh   •   🔴 Penuh / Antre &gt;3 Jam   •   Ketuk kotak Pos untuk detail</text>
        </svg>
      </div>
    </section>
  `;
}

/* ===================== 3. TAB SEMUA POS (RINGKAS UNTUK ANGGOTA) ===================== */

function renderAllPosSimpleTab(state, metrics) {
  const agingCap = state.ops.params.agingCapMin;
  return `
    ${renderCorridorMapCard(state, metrics, false)}
    <section class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">📊 Kondisi 5 Kantung Parkir</h2>
          <div class="card-sub">Total Antre: <strong>${metrics.totalActive} unit</strong> • Masuk Kapal: <strong>${metrics.totalDeparted} unit</strong></div>
        </div>
        <button class="btn btn-sm btn-green btn-mobile-full" data-action="open-wa-modal">📲 Laporan WA</button>
      </div>

      <div class="pos-list-simple">
        ${BZ_ORDER.map((code) => {
          const bz = BUFFER_ZONES[code];
          const st = metrics.bzStats[code];
          const fs = friendlyStatus(st, agingCap);
          return `
            <div class="bz-card status-${fs.tone}">
              <div class="flex-between">
                <div>
                  <strong style="font-size:16px">${bz.cardPrefix} — ${escapeHtml(bz.shortName)}</strong>
                  <div class="text-sm text-muted">Jarak pelabuhan ${bz.distance} • Tunggu terlama ${formatDuration(st.maxWaitMin)}</div>
                </div>
                <span class="pill pill-${fs.tone}">${fs.text}</span>
              </div>
              <div class="progress-track">
                <div class="progress-fill ${fs.tone}" style="width:${Math.min(100, st.occupancyPct)}%"></div>
              </div>
              <div class="flex-between text-sm">
                <span>Terisi: <strong>${st.totalActive} / ${st.cap}</strong> (${st.occupancyPct}%)</span>
                <span>Siap Jalan: <strong>${st.siagaUnits}</strong></span>
              </div>
              ${getActivePosNotes(state, code).map((n) => `
                <div class="banner banner-warn mt-8" style="margin-bottom:0;padding:7px 10px;font-size:12px">
                  <div class="banner-text"><strong>📝 ${formatTimeWIB(n.reportedAt)}:</strong> ${escapeHtml(n.note)}</div>
                </div>
              `).join('')}
            </div>
          `;
        }).join('')}
      </div>
    </section>
  `;
}

/* ===================== 4. TAB PANDUAN & CCTV ("TRUK INI LEWAT MANA?") ===================== */

function renderSimpleGuideTab() {
  const advice = getSkbRoutingAdvice(ui.helperVehicle, ui.helperDir);
  const ansTone = advice.tone === 'danger' ? 'red' : advice.tone === 'warn' ? 'amber' : 'green';

  return `
    <section class="card">
      <h2 class="card-title mb-8">📹 Akses Cepat Lapangan</h2>
      <div class="quick-links-3">
        <a href="https://live.banyuwangikab.go.id" target="_blank" rel="noopener" class="btn btn-primary">📹 CCTV</a>
        <a href="tel:110" class="btn btn-red">📞 Polri 110</a>
        <a href="tel:191" class="btn btn-gold">⚓ ASDP 191</a>
      </div>
    </section>

    <section class="card">
      <h2 class="card-title mb-8">🧭 Cek Cepat: Kendaraan Ini Lewat Mana?</h2>
      <div class="field mb-8">
        <label>1. Jenis Kendaraan</label>
        <div class="chip-row cols-3">
          <button type="button" class="chip-btn ${ui.helperVehicle === 'Gol. Vb' ? 'active' : ''}" data-action="helper-veh" data-val="Gol. Vb"><span>Truk Sedang</span><span style="font-size:11px;font-weight:600;opacity:0.85">Gol. Vb / VIb</span></button>
          <button type="button" class="chip-btn ${ui.helperVehicle === 'Gol. VII' ? 'active' : ''}" data-action="helper-veh" data-val="Gol. VII"><span>Tronton Sumbu 3+</span><span style="font-size:11px;font-weight:600;opacity:0.85">Gol. VII – IX</span></button>
          <button type="button" class="chip-btn ${ui.helperVehicle === 'Gol. IVa' ? 'active' : ''}" data-action="helper-veh" data-val="Gol. IVa"><span>Penumpang</span><span style="font-size:11px;font-weight:600;opacity:0.85">Mobil / Bus / Motor</span></button>
        </div>
      </div>
      <div class="field">
        <label>2. Datang Dari Arah</label>
        <div class="chip-row cols-2">
          <button type="button" class="chip-btn ${ui.helperDir === 'UTARA' ? 'active' : ''}" data-action="helper-dir" data-val="UTARA"><span>Situbondo (Utara)</span></button>
          <button type="button" class="chip-btn ${ui.helperDir === 'SELATAN' ? 'active' : ''}" data-action="helper-dir" data-val="SELATAN"><span>Jember (Selatan)</span></button>
        </div>
      </div>
      <div class="helper-answer ${ansTone}">
        ${escapeHtml(advice.message)}
      </div>
    </section>

    <section class="card">
      <h2 class="card-title mb-8">📌 5 Aturan Wajib Hafal di Lapangan (SKB)</h2>
      <div class="queue-list text-sm">
        <div class="queue-item" style="display:block;line-height:1.55"><strong>1. Batas Tiket Online:</strong> Dilarang beli tiket dalam radius <strong>2,65 km</strong> (batas Terminal Sritanjung). Belum bertiket → arahkan keluar ke kantung parkir.</div>
        <div class="queue-item" style="display:block;line-height:1.55"><strong>2. Mobil Listrik (EV):</strong> Baterai WAJIB <strong>di bawah 50%</strong> sebelum masuk kapal. Jika &gt;50%, bantu koordinasi jadwalkan ulang tiket dengan ramah.</div>
        <div class="queue-item" style="display:block;line-height:1.55"><strong>3. Tinggi &gt; 4 Meter:</strong> DILARANG lewat Jalur Lingkar Farly karena ada rel kereta api.</div>
        <div class="queue-item" style="display:block;line-height:1.55"><strong>4. Pos Hermanto &amp; Sritanjung (Kanan Jalan):</strong> Lepas/masukkan truk per konvoi <strong>10–15 unit</strong> dengan 2 petugas hentikan arus 2 arah.</div>
        <div class="queue-item" style="display:block;line-height:1.55"><strong>5. GWD Penuh / Cuaca Buruk:</strong> Alihkan mobil pribadi ke rest area cadangan <strong>UPPKB Watudodol</strong> (selatan: UPPKB Kalibaru Manis).</div>
        <div class="queue-item" style="display:block;line-height:1.55"><strong>Barang Boleh Melintas (Wajib Surat Muatan / <a href="https://emanifest-hubdat.kemenhub.go.id" target="_blank" rel="noopener">SUMBA</a> + Bebas ODOL):</strong><br/><span class="text-muted">${EXEMPT_GOODS_15.join(' • ')}</span></div>
      </div>
    </section>
  `;
}

/* ===================== 5. POSKO TERPADU / PIMPINAN ===================== */

function renderPoskoMainTab(state, metrics) {
  const ops = state.ops;
  const phase = getOperationPhase();

  return `
    <div class="banner banner-${phase.tone}">
      <div class="banner-text"><strong>${escapeHtml(phase.title)}</strong></div>
      <span class="pill pill-${ops.portStatus === 'MERAH' ? 'red' : ops.portStatus === 'KUNING' ? 'amber' : 'green'}">Pelabuhan: ${ops.portStatus}</span>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">Total Antre (5 Pos)</div>
        <div class="kpi-value">${metrics.totalActive}</div>
        <div class="kpi-meta">Dari kapasitas ${metrics.totalCap} unit</div>
      </div>
      <div class="kpi-card ${metrics.totalSiaga > 0 ? 'warn' : ''}">
        <div class="kpi-label">Siap Jalan</div>
        <div class="kpi-value">${metrics.totalSiaga}</div>
        <div class="kpi-meta">Sedang dipanggil Posko</div>
      </div>
      <div class="kpi-card success">
        <div class="kpi-label">Masuk Kapal</div>
        <div class="kpi-value">${metrics.totalDeparted}</div>
        <div class="kpi-meta">Unit selesai naik kapal</div>
      </div>
      <div class="kpi-card ${metrics.maxWaitGlobal >= ops.params.agingCapMin ? 'danger' : ''}">
        <div class="kpi-label">Tunggu Terlama</div>
        <div class="kpi-value">${formatDuration(metrics.maxWaitGlobal)}</div>
        <div class="kpi-meta">Lewat 3 jam: ${metrics.totalOverAging} unit</div>
      </div>
    </div>

    <div class="two-col-desktop">
      <section class="card">
        <div class="card-header">
          <h2 class="card-title">🚦 Status Pelabuhan & Laporan</h2>
          <div class="report-btn-row">
            <button class="btn btn-sm btn-green" data-action="open-wa-modal">📲 Laporan WA</button>
            <button class="btn btn-sm btn-primary" data-action="export-csv">📥 Excel/CSV</button>
          </div>
        </div>
        <div class="chip-row cols-3 keep-row mb-8">
          <button class="chip-btn ${ops.portStatus === 'HIJAU' ? 'active-green' : ''}" data-action="set-port-status" data-val="HIJAU"><span>🟢 HIJAU</span><span style="font-size:11px;font-weight:600">Normal</span></button>
          <button class="chip-btn ${ops.portStatus === 'KUNING' ? 'active-amber' : ''}" data-action="set-port-status" data-val="KUNING"><span>🟡 KUNING</span><span style="font-size:11px;font-weight:600">Antre 1–3 km</span></button>
          <button class="chip-btn ${ops.portStatus === 'MERAH' ? 'active-red' : ''}" data-action="set-port-status" data-val="MERAH"><span>🔴 MERAH</span><span style="font-size:11px;font-weight:600">Antre &gt;3 km</span></button>
        </div>
        <button class="btn btn-sm btn-block ${ops.weatherAlert ? 'btn-red' : 'btn-outline'}" data-action="toggle-weather">
          ⛈️ ${ops.weatherAlert ? 'Matikan Mode Cuaca Buruk' : 'Aktifkan Mode Cuaca Buruk'}
        </button>
        <a href="${DEFAULT_SHEETS_SPREADSHEET_URL}" target="_blank" rel="noopener" class="btn btn-sm btn-outline btn-block mt-8">
          📊 Buka Google Sheets Rekap Live
        </a>
      </section>

      <section class="card">
        <div class="card-header">
          <h2 class="card-title">⚓ Info Dermaga ASDP / KSOP</h2>
          <span class="pill pill-${metrics.dripReleaseNeeded ? 'red' : 'green'}">${metrics.dripReleaseNeeded ? 'LEPAS BERTAHAP!' : 'LANCAR'}</span>
        </div>
        <div class="banner banner-${metrics.dripReleaseNeeded ? 'danger' : 'success'}" style="padding:9px 12px">
          <div>
            <strong>Jeda Info: ${metrics.dockGapMin} menit</strong> (batas ${ops.params.dripReleaseMin} mnt)<br/>
            <span style="font-weight:500">${metrics.dripReleaseNeeded ? 'Belum ada info dermaga >15 mnt — lepas bertahap 10–15 unit.' : `Info terakhir pukul ${formatTimeWIB(ops.lastDockConfirmAt)}`}</span>
          </div>
        </div>
        <button class="btn btn-primary btn-block" data-action="confirm-dock">⚓ Konfirmasi Kapal / Dermaga Siap Muat</button>
      </section>
    </div>

    ${renderEarlyWarningsCard(state, true)}

    <section class="card">
      <h2 class="card-title mb-8">🅿️ Pantauan 5 Kantung Parkir (Klik Panggil untuk Perintah Pos)</h2>
      <div class="bz-grid">
        ${BZ_ORDER.map((code) => {
          const bz = BUFFER_ZONES[code];
          const st = metrics.bzStats[code];
          const fs = friendlyStatus(st, ops.params.agingCapMin);
          return `
            <div class="bz-card status-${fs.tone}">
              <div class="flex-between">
                <strong>${bz.cardPrefix} — ${escapeHtml(bz.shortName)}</strong>
                <span class="pill pill-${fs.tone}">${fs.text}</span>
              </div>
              <div class="progress-track"><div class="progress-fill ${fs.tone}" style="width:${Math.min(100, st.occupancyPct)}%"></div></div>
              <div class="flex-between text-sm">
                <span>Antre: <strong>${st.antreUnits}</strong> • Siap Jalan: <strong>${st.siagaUnits}</strong></span>
                <span><strong>${st.totalActive}/${st.cap}</strong></span>
              </div>
              <div class="text-sm text-muted">Paling lama menunggu: <strong>${formatDuration(st.maxWaitMin)}</strong></div>
              ${getActivePosNotes(state, code).map((n) => `
                <div class="banner banner-warn mt-8" style="margin-bottom:0;padding:6px 9px;font-size:12px">
                  <div class="banner-text"><strong>📝 ${formatTimeWIB(n.reportedAt)}:</strong> ${escapeHtml(n.note)}</div>
                </div>
              `).join('')}
              <button class="btn btn-sm btn-gold btn-block mt-8" data-action="quick-precall-bz" data-bz="${code}">📣 Panggil Pos ${escapeHtml(bz.shortName)}</button>
            </div>
          `;
        }).join('')}
      </div>
    </section>

    ${renderCorridorMapCard(state, metrics, true)}
  `;
}

function renderPoskoDispatchTab(state, metrics) {
  const agingCap = state.ops.params.agingCapMin;
  return `
    <section class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">📣 Urutan Panggil Prioritas (5 Pos)</h2>
          <div class="card-sub">Urutan otomatis: Antre ≥3 Jam dulu → Kartu Hijau → Paling Lama.</div>
        </div>
      </div>
      ${metrics.dispatchQueue.length === 0 ? `<div class="banner banner-success">Tidak ada antrean menunggu panggilan.</div>` : `
        <div class="queue-list">
          ${metrics.dispatchQueue.map((e) => {
            const bz = BUFFER_ZONES[e.bz];
            return `
              <div class="queue-item ${e.cardType === 'HIJAU' ? 'priority' : ''} ${e.isOverAging ? 'aging-alert' : ''}">
                <div class="queue-head">
                  <div class="flex-gap">
                    <span class="card-code ${e.cardType === 'HIJAU' ? 'hijau' : ''}">${escapeHtml(e.cardCode)}</span>
                    <strong>${escapeHtml(bz.shortName)} • ${e.units} Unit</strong>
                    ${e.isOverAging ? `<span class="pill pill-red">⚠️ >${Math.round(agingCap / 60)} JAM</span>` : ''}
                  </div>
                  <span class="font-mono text-sm"><strong>${formatDuration(e.waitMin)}</strong></span>
                </div>
                <div class="text-sm text-muted">${escapeHtml(e.category)} • Tujuan: <strong>${escapeHtml(bz.nextLabel)}</strong></div>
                <div class="queue-actions">
                  <button class="btn btn-sm btn-gold" data-action="dispatch-precall" data-id="${e.id}">📣 Panggil Pos Ini</button>
                  <button class="btn btn-sm btn-green" data-action="relay-entry" data-id="${e.id}">➡ ${bz.nextBz === 'ASDP' ? 'Masuk Kapal' : `Geser ke ${BUFFER_ZONES[bz.nextBz].shortName}`}</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `}
    </section>
  `;
}

function renderAdminSettingsTab(state, status) {
  if (!ui.adminUnlocked) {
    return `
      <section class="card" style="max-width:460px;margin:0 auto">
        <h2 class="card-title mb-8">🔒 Pengaturan Admin Posko</h2>
        <p class="text-sm text-muted">Khusus operator/admin Posko untuk mengubah kapasitas 5 pos, menghubungkan Firebase Real-Time, atau mengosongkan data uji coba.</p>
        <form id="admin-unlock-form">
          <div class="field mb-8">
            <label>Masukkan PIN Admin Posko</label>
            <input type="password" inputmode="numeric" maxlength="4" id="admin-pin-input" class="input pin-input" placeholder="••••" autocomplete="off" required />
          </div>
          <button type="submit" class="btn btn-gold btn-block">🔓 Buka Pengaturan Admin</button>
        </form>
      </section>
    `;
  }

  const p = state.ops.params;
  const savedCfg = store.getSavedFirebaseConfig();

  return `
    <div class="flex-between mb-8">
      <div class="text-sm text-muted">Mode Admin Terbuka — perubahan otomatis tersinkron ke seluruh 5 Posko.</div>
      <button type="button" class="btn btn-sm btn-outline" data-action="lock-admin">🔒 Kunci Pengaturan</button>
    </div>

    <div class="two-col-desktop">
      <section class="card">
        <h2 class="card-title mb-8">⚙️ Atur Kapasitas 5 Pos, Kapal &amp; Batas Waktu</h2>
        <form id="params-form">
          <div class="form-grid mb-8">
            <div class="field"><label>Kapal Beroperasi</label><input type="number" id="p-vessels" class="input" min="0" max="100" value="${state.ops.activeVessels ?? 28}" /></div>
            <div class="field"><label>Dermaga Aktif</label><input type="number" id="p-docks" class="input" min="0" max="20" value="${state.ops.activeDocks ?? 7}" /></div>
            <div class="field"><label>Batas Tunggu (Menit)</label><input type="number" id="p-aging" class="input" min="30" max="720" value="${p.agingCapMin}" /></div>
            <div class="field"><label>Jeda Info Dermaga (Menit)</label><input type="number" id="p-drip" class="input" min="5" max="120" value="${p.dripReleaseMin}" /></div>
            <div class="field"><label>Pos Bulusan (350/450)</label><input type="number" id="cap-BLS" class="input" min="10" max="2000" value="${p.capacities.BLS}" /></div>
            <div class="field"><label>Pos Pusri (227/250)</label><input type="number" id="cap-PSR" class="input" min="10" max="2000" value="${p.capacities.PSR}" /></div>
            <div class="field"><label>Pos Sritanjung (60/200)</label><input type="number" id="cap-SRT" class="input" min="10" max="2000" value="${p.capacities.SRT}" /></div>
            <div class="field"><label>Pos Hermanto (375)</label><input type="number" id="cap-HRM" class="input" min="10" max="2000" value="${p.capacities.HRM}" /></div>
            <div class="field"><label>Pos GWD (150)</label><input type="number" id="cap-GWD" class="input" min="10" max="2000" value="${p.capacities.GWD}" /></div>
          </div>
          <button type="submit" class="btn btn-primary btn-block">💾 Simpan Pengaturan</button>
        </form>
      </section>

      <section class="card">
        <div class="card-header">
          <h2 class="card-title">☁️ Sinkronisasi Online Antar-HP (Firebase Gratis)</h2>
          <span class="pill pill-${status.mode === 'FIREBASE' ? 'green' : 'amber'}">${status.mode === 'FIREBASE' ? 'ONLINE' : 'LOKAL'}</span>
        </div>
        <p class="text-sm text-muted mb-8">
          Tempel langsung cuplikan <code>firebaseConfig</code> dari Firebase Console (format JS maupun JSON langsung diterima). Setelah aktif, klik <strong>Salin Link Auto-Konek</strong> untuk dibagikan ke grup WA 5 Posko agar HP seluruh anggota langsung online tanpa setting manual.
        </p>
        <form id="firebase-config-form">
          <div class="field mb-8">
            <label>Tempel Firebase Config (JS atau JSON)</label>
            <textarea id="fb-config-json" class="textarea font-mono" style="min-height:115px;font-size:12px" placeholder='const firebaseConfig = { apiKey: "...", authDomain: "...", projectId: "...", appId: "..." };'>${savedCfg ? escapeHtml(JSON.stringify(savedCfg, null, 2)) : ''}</textarea>
          </div>
          <div class="btn-group-responsive">
            <button type="submit" class="btn btn-green">🔌 Aktifkan Online</button>
            ${savedCfg ? `<button type="button" class="btn btn-gold" data-action="copy-autoconnect-link">🔗 Salin Link Auto-Konek (WA)</button>` : ''}
            ${savedCfg ? `<button type="button" class="btn btn-outline btn-auto" data-action="disconnect-fb">Putuskan Koneksi</button>` : ''}
          </div>
        </form>
        <div class="btn-group-responsive mt-12">
          ${status.mode === 'LOCAL' ? `<button class="btn btn-sm btn-outline" data-action="reset-demo-seed">🔄 Isi Data Contoh</button>` : ''}
          <button type="button" class="btn btn-sm btn-red" data-action="open-reset-modal">🧹 Reset Bersih Data Uji Coba → Hari-H</button>
        </div>
      </section>
    </div>

    <section class="card">
      <div class="card-header">
        <h2 class="card-title">📊 Rekapitulasi Otomatis Google Sheets</h2>
        <span class="pill pill-${status.sheetsWebhookUrl ? 'green' : 'gray'}">${status.sheetsWebhookUrl ? 'OTOMATIS AKTIF' : 'BELUM TERSAMBUNG'}</span>
      </div>
      <p class="text-sm text-muted mb-8">
        Setiap tombol <strong>Masuk / Keluar / Estafet / Koreksi / Status Komando</strong> di 5 posko otomatis terkirim ke Google Sheets (termasuk antrean offline otomatis saat HP hilang sinyal).
      </p>
      ${status.pendingSheetsCount > 0 ? `
        <div class="banner banner-warn mb-8" style="padding:8px 12px">
          <div class="banner-text">⏳ Ada <strong>${status.pendingSheetsCount}</strong> log transaksi menunggu sinyal untuk dikirim ke Google Sheets.</div>
        </div>
      ` : ''}
      <form id="sheets-webhook-form">
        <div class="field mb-8">
          <label>URL Web App Google Apps Script</label>
          <input type="url" id="sheets-webhook-url" class="input font-mono" style="font-size:12.5px" placeholder="https://script.google.com/macros/s/.../exec" value="${escapeHtml(status.sheetsWebhookUrl || '')}" />
        </div>
        <div class="btn-group-responsive">
          <button type="submit" class="btn btn-green">💾 Simpan URL Rekap Otomatis</button>
          <a href="${DEFAULT_SHEETS_SPREADSHEET_URL}" target="_blank" rel="noopener" class="btn btn-gold">📊 Buka Google Sheets</a>
          ${status.sheetsWebhookUrl ? `<button type="button" class="btn btn-primary" data-action="sync-now-sheets">📤 Sinkron &amp; Uji Koneksi</button>` : ''}
        </div>
      </form>
    </section>

    <section class="card">
      <div class="card-header">
        <h2 class="card-title">📄 Lampiran Laporan Lengkap PDF (Otomatis Terbaru)</h2>
        <span class="pill pill-green">AUTO-UPDATE</span>
      </div>
      <p class="text-sm text-muted mb-8">
        Laporan rinci aplikasi (fitur anggota &amp; pimpinan, kapasitas 5 pos, analisis manfaat, keuntungan, kerugian &amp; mitigasi) yang diperbarui otomatis setiap kali aplikasi mengalami perubahan.
      </p>
      <a href="./Laporan_Lengkap_PWA_Operasi_Raksha_Kasih.pdf" target="_blank" rel="noopener" class="btn btn-gold btn-block">📥 Buka / Unduh Laporan PDF Terbaru</a>
    </section>
  `;
}

function renderTimUraiSimpleTab(state, metrics) {
  return `
    <section class="card">
      <div class="card-header">
        <h2 class="card-title">🏍️ Tim Urai / Patroli Lapangan</h2>
        <div class="flex-gap">
          <a href="https://live.banyuwangikab.go.id" target="_blank" rel="noopener" class="btn btn-sm btn-primary">📹 CCTV</a>
          <a href="tel:110" class="btn btn-sm btn-red">📞 110</a>
        </div>
      </div>
      <div class="queue-list text-sm">
        <div class="queue-item priority"><strong>Titik Rawan Potong Jalur:</strong> Pintu Pos Hermanto & Sritanjung (kanan jalan) — kawal keluar-masuk konvoi 10–15 truk.</div>
        <div class="queue-item"><strong>Cegah Ngeblong:</strong> Patroli koridor Watu Dodol – Selogiri & depan pelabuhan; kawal ambulans/damkar.</div>
        <div class="queue-item"><strong>Batas Tinggi:</strong> Larang kendaraan &gt;4 m masuk Jalur Lingkar Farly (rel KA).</div>
      </div>
    </section>

    <section class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">🚨 Lapor Lonjakan Arus Luar Kota (Early Warning)</h2>
          <div class="card-sub">Kirim peringatan dini ke Posko Terpadu jika terpantau konvoi besar / ekor antrean dari hulu.</div>
        </div>
      </div>
      <form id="early-warning-form">
        <div class="form-grid mb-8">
          <div class="field">
            <label>Sumber / Titik Pantau</label>
            <select id="ew-source" class="select">
              ${EARLY_WARNING_SOURCES.map((s) => `<option value="${s.id}" data-eta="${s.defaultEta}">${escapeHtml(s.label)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label>Estimasi Jumlah Unit</label>
            <input type="number" id="ew-units" class="input" min="1" max="2000" value="30" inputmode="numeric" required />
          </div>
          <div class="field">
            <label>Perkiraan Tiba / ETA (Menit)</label>
            <input type="number" id="ew-eta" class="input" min="30" max="360" value="120" inputmode="numeric" required />
          </div>
          <div class="field">
            <label>Jenis Arus / Catatan Singkat</label>
            <input type="text" id="ew-note" class="input" maxlength="250" placeholder="Mis. Konvoi truk besar + bus wisata padat..." />
          </div>
        </div>
        <button type="submit" class="btn btn-amber btn-block">🚨 Kirim Info Lonjakan Arus ke Posko</button>
      </form>
    </section>

    ${renderEarlyWarningsCard(state, true)}
    ${renderAllPosSimpleTab(state, metrics)}
  `;
}

/* ===================== BOTTOM NAV (MAX 3-4 TAB) ===================== */

function renderBottomNav(role) {
  if (!role) return '';
  let tabs = [];
  if (role.isPosko) {
    tabs = [
      { id: 'main', ico: '📊', label: 'Pantau 5 Pos' },
      { id: 'dispatch', ico: '📣', label: 'Panggil' },
      { id: 'admin', ico: '⚙️', label: 'Pengaturan' }
    ];
  } else if (role.isTimUrai) {
    tabs = [
      { id: 'main', ico: '🏍️', label: 'Patroli' },
      { id: 'guide', ico: '📖', label: 'Panduan' }
    ];
  } else {
    tabs = [
      { id: 'main', ico: '🏠', label: 'Pos Saya' },
      { id: 'all', ico: '📊', label: 'Semua Pos' },
      { id: 'guide', ico: '📖', label: 'Panduan & CCTV' }
    ];
  }

  return `
    <nav class="bottom-nav">
      ${tabs.map((t) => `
        <button class="nav-tab ${ui.tab === t.id ? 'active' : ''}" data-action="set-tab" data-tab="${t.id}">
          <span class="nav-ico">${t.ico}</span>
          <span>${escapeHtml(t.label)}</span>
        </button>
      `).join('')}
    </nav>
  `;
}

/* ===================== MAIN RENDER ===================== */

function render() {
  const root = document.getElementById('app');
  if (!root) return;

  const state = store.state;
  const status = store.getStatus();
  const metrics = computeMetrics(state);
  const role = getRole();

  if (role && role.bz) {
    const siagaEntries = state.entries.filter((e) => e.bz === role.bz && e.status === 'SIAGA_JALAN');
    const siagaCount = siagaEntries.length;
    if (siagaCount > ui.lastPreCallCount) {
      const totalSiaga = siagaEntries.reduce((s, e) => s + Number(e.units || 0), 0);
      const bz = BUFFER_ZONES[role.bz];
      const dest = bz.nextBz === 'ASDP' ? 'Pelabuhan Ketapang' : `Pos ${BUFFER_ZONES[bz.nextBz].shortName}`;
      playAlertBeep('danger');
      speakIndonesian(`Perhatian Pos ${bz.shortName}. Perintah Posko, segera lepas ${totalSiaga} unit menuju ${dest}.`, ui.voiceEnabled, [250, 100, 250]);
      showToast(`📣 PERINTAH POSKO: Lepas ${totalSiaga} unit dari Pos ${bz.shortName}!`, 'danger');
    }
    ui.lastPreCallCount = siagaCount;
  }

  if (!role) {
    root.innerHTML = renderRolePicker(state, metrics, status);
    return;
  }

  let bodyHtml = '';
  if (role.isPosko) {
    if (ui.tab === 'dispatch') bodyHtml = renderPoskoDispatchTab(state, metrics);
    else if (ui.tab === 'admin') bodyHtml = renderAdminSettingsTab(state, status);
    else bodyHtml = renderPoskoMainTab(state, metrics);
  } else if (role.isTimUrai) {
    if (ui.tab === 'guide') bodyHtml = renderSimpleGuideTab();
    else bodyHtml = renderTimUraiSimpleTab(state, metrics);
  } else {
    if (ui.tab === 'all') bodyHtml = renderAllPosSimpleTab(state, metrics);
    else if (ui.tab === 'guide') bodyHtml = renderSimpleGuideTab();
    else bodyHtml = renderFieldPosMainTab(role, state, metrics);
  }

  root.innerHTML = `
    ${renderTopbar(role, status)}
    <main class="main-content" style="${role.isPosko ? '' : 'max-width:720px'}">${bodyHtml}</main>
    ${renderBottomNav(role)}
  `;
}

/* ===================== QUICK ADD & ACTIONS ===================== */

async function quickAddVehicles(role, units, plateInfo = '', extraChecks = {}) {
  const bzCode = role.bz;
  const kind = ui.selectedKind;

  const cardType =
    kind === 'HIJAU' ? 'HIJAU' :
    kind === 'TAHAN' ? 'TAHAN' :
    (kind === 'PENUMPANG' || kind === 'EV' || (kind === 'CAMPUR' && bzCode === 'GWD')) ? 'PENUMPANG' : 'REGULER';

  const category =
    kind === 'CAMPUR' ? 'Campur / Semua (Masuk Cepat)' :
    kind === 'HIJAU' ? 'Truk Prioritas (Sembako/BBM)' :
    kind === 'TAHAN' ? 'Ditahan SKB (Non-Prioritas)' :
    kind === 'EV' ? 'Mobil Listrik EV (<50%)' :
    kind === 'PENUMPANG' ? 'Mobil Pribadi / Penumpang' : 'Truk Reguler';

  const golongan = (kind === 'PENUMPANG' || kind === 'EV' || (kind === 'CAMPUR' && bzCode === 'GWD'))
    ? 'Gol. IVa'
    : 'Gol. VII';

  const res = await store.addQueueEntry({
    bz: bzCode,
    cardType,
    category,
    golongan,
    direction: bzCode === 'BLS' ? 'SELATAN' : 'UTARA',
    lintasan: 'KETAPANG',
    plateInfo: plateInfo || `Batch ${units} Unit`,
    units,
    status: cardType === 'TAHAN' ? 'DITAHAN' : 'ANTRE',
    note: '',
    skbChecks: { tiketFerizy: true, ...extraChecks }
  }, role.name);

  playAlertBeep('info');
  const bzName = BUFFER_ZONES[bzCode]?.shortName || bzCode;
  speakIndonesian(`Tercatat, ${units} ${kind === 'HIJAU' ? 'prioritas' : kind === 'TAHAN' ? 'ditahan' : 'unit'} masuk Pos ${bzName}.`, ui.voiceEnabled, [50]);
  showToast(`✅ +${units} unit dicatat (${res.cardCode})`, 'success', true);
}

async function handleVoiceRecognition(role) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    showToast('Perintah suara membutuhkan Google Chrome di HP Android / Desktop.', 'danger');
    return;
  }
  if (ui.voiceListening && activeRecognition) {
    activeRecognition.stop();
    ui.voiceListening = false;
    render();
    return;
  }

  const rec = new SR();
  rec.lang = 'id-ID';
  rec.interimResults = false;
  rec.maxAlternatives = 1;
  activeRecognition = rec;
  ui.voiceListening = true;
  render();

  rec.onresult = async (event) => {
    ui.voiceListening = false;
    const transcript = event.results?.[0]?.[0]?.transcript || '';
    ui.lastVoiceHeard = transcript;
    const bzCode = role.bz;
    const cmd = parseVoiceCommand(transcript, bzCode === 'GWD', bzCode === 'HRM');
    if (!cmd) {
      speakIndonesian('Perintah tidak dikenali. Ucapkan contoh: masuk sepuluh prioritas, atau keluar lima reguler.', ui.voiceEnabled);
      showToast(`Tidak dikenali: "${transcript}". Contoh: "Masuk 10 prioritas" / "Keluar 5 reguler"`, 'danger');
      render();
      return;
    }

    const bzName = BUFFER_ZONES[bzCode].shortName;
    if (cmd.action === 'PHYSICAL_PCT') {
      const cap = Number(store.state.ops.params.capacities?.[bzCode] || BUFFER_ZONES[bzCode].defaultCapacity);
      const target = Math.round((cap * cmd.pct) / 100);
      await store.setPhysicalUnits(bzCode, target, `Suara ${cmd.pct}%`, role.name);
      speakIndonesian(`Kondisi Pos ${bzName} diperbarui menjadi ${cmd.pct} persen, sekitar ${target} unit.`, ui.voiceEnabled, [90]);
      showToast(`🎙️ Kondisi fisik diperbarui: ${cmd.pct}% (~${target} unit)`, 'success');
    } else if (cmd.action === 'OUT') {
      const filter = cmd.kind === 'HIJAU' || cmd.kind === 'REGULER' || cmd.kind === 'PENUMPANG' ? cmd.kind : 'ANY';
      const res = await store.releaseUnitsFifo(bzCode, filter, cmd.units, role.name);
      if (res.movedTotal > 0) {
        const dest = res.nextBz === 'ASDP' ? 'Pelabuhan Ketapang' : `Pos ${BUFFER_ZONES[res.nextBz].shortName}`;
        speakIndonesian(`${res.movedTotal} unit dilepas menuju ${dest}.`, ui.voiceEnabled, [80, 60, 80]);
        showToast(`🎙️ -${res.movedTotal} unit dilepas → ${dest}`, 'success');
      } else {
        speakIndonesian(`Antrean di Pos ${bzName} sudah kosong.`, ui.voiceEnabled);
        showToast(`Antrean Pos ${bzName} sudah kosong.`, 'info');
      }
    } else {
      ui.selectedKind = cmd.action === 'HOLD' ? 'TAHAN' : cmd.kind;
      await quickAddVehicles(role, cmd.units, `Suara: "${transcript}"`);
    }
    render();
  };

  rec.onerror = () => {
    ui.voiceListening = false;
    showToast('Suara tidak terdengar jelas. Ketuk mikrofon dan coba lagi.', 'info');
    render();
  };

  rec.onend = () => {
    ui.voiceListening = false;
    render();
  };

  rec.start();
}

function showWaModal(text, title = 'Laporan WhatsApp 1-Klik') {
  const waUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
  openModal(title, `
    <div class="wa-preview mb-8" id="wa-report-text">${escapeHtml(text)}</div>
    <div class="flex-gap">
      <button class="btn btn-gold" style="flex:1" data-action="copy-wa-text">📋 Salin Teks</button>
      <a href="${waUrl}" target="_blank" rel="noopener" class="btn btn-green" style="flex:1">💬 Kirim WA</a>
    </div>
  `);
}

async function triggerPreCall(entry) {
  const bz = BUFFER_ZONES[entry.bz];
  const waveCode = `Gel-${bz.cardPrefix}-${new Date().toTimeString().slice(0, 5)}`;
  const isPrio = entry.cardType === 'HIJAU';

  await store.updateQueueEntry(entry.id, { status: 'SIAGA_JALAN', preCallWave: waveCode });
  await store.addDispatchWave({
    waveCode,
    type: bz.code === 'GWD' ? 'MOBIL_KECIL' : bz.nextBz === 'ASDP' ? 'DERMAGA' : 'ESTAFET',
    fromBz: entry.bz,
    toTarget: bz.nextLabel,
    regularUnits: isPrio ? 0 : entry.units,
    priorityUnits: isPrio ? entry.units : 0,
    totalUnits: entry.units,
    shipInfo: 'Panggilan Posko Terpadu',
    status: 'SIAGA_JALAN',
    note: `Kartu ${entry.cardCode}`
  });
  playAlertBeep('danger');
  showToast(`📣 Perintah lepas terkirim ke Pos ${bz.shortName} (${entry.cardCode}, ${entry.units} unit)!`, 'success');
}

document.addEventListener('click', async (ev) => {
  const btn = ev.target.closest('[data-action]');
  if (!btn) return;
  const action = btn.dataset.action;

  try {
    if (action === 'close-modal') { closeModal(); return; }
    if (action === 'toggle-theme') { applyTheme(ui.theme === 'dark' ? 'light' : 'dark'); render(); return; }
    if (action === 'toggle-wakelock') { await toggleWakeLock(); return; }
    if (action === 'lock-admin') {
      ui.adminUnlocked = false;
      render();
      showToast('🔒 Pengaturan Admin dikunci kembali.', 'info');
      return;
    }
    if (action === 'resolve-warning') {
      await store.updateEarlyWarningStatus(btn.dataset.id, 'SELESAI');
      showToast('✓ Info lonjakan arus ditandai selesai / tiba.', 'success');
      return;
    }
    if (action === 'open-reset-modal') {
      openModal('⚠️ Konfirmasi Reset Bersih Hari-H', `
        <div class="banner banner-danger mb-8">
          <div class="banner-text">
            Tindakan ini akan <strong>menghapus seluruh data antrean, gelombang panggil, dan catatan uji coba</strong> di seluruh HP 5 Posko (${store.getStatus().mode === 'FIREBASE' ? 'Firebase Online' : 'Lokal'}) serta mereset nomor kartu kembali ke <strong>0001</strong>. Pengaturan kapasitas &amp; kapal tetap dipertahankan.
          </div>
        </div>
        <form id="confirm-reset-form">
          <div class="field mb-8">
            <label>Ketik kata <strong>RESET</strong> untuk mengonfirmasi</label>
            <input type="text" id="reset-confirm-input" class="input" placeholder="Ketik RESET" autocomplete="off" required />
          </div>
          <div class="flex-gap">
            <button type="button" class="btn btn-outline" style="flex:1" data-action="close-modal">Batal</button>
            <button type="submit" class="btn btn-red" style="flex:1">🧹 Ya, Kosongkan Sekarang</button>
          </div>
        </form>
      `);
      return;
    }
    if (action === 'toggle-voice-audio') {
      ui.voiceEnabled = !ui.voiceEnabled;
      localStorage.setItem(VOICE_STORAGE_KEY, String(ui.voiceEnabled));
      showToast(ui.voiceEnabled ? '🔊 Suara konfirmasi & peringatan AKTIF' : '🔇 Suara dimatikan (Hening)', 'info');
      render();
      return;
    }

    if (action === 'start-voice') {
      const role = getRole();
      if (role && role.bz) await handleVoiceRecognition(role);
      return;
    }

    if (action === 'set-field-mode') {
      ui.fieldMode = btn.dataset.val;
      render();
      return;
    }

    if (action === 'pick-out-filter') {
      ui.outFilter = btn.dataset.val;
      render();
      return;
    }

    if (action === 'quick-out') {
      const role = getRole();
      if (!role || !role.bz) return;
      const units = Number(btn.dataset.units || 1);
      const filter = role.bz === 'GWD' ? 'ANY' : ui.outFilter;
      const res = await store.releaseUnitsFifo(role.bz, filter, units, role.name);
      if (res.movedTotal === 0) {
        showToast('Tidak ada antrean aktif untuk dikeluarkan.', 'info');
        return;
      }
      const dest = res.nextBz === 'ASDP' ? 'Pelabuhan ASDP' : `Pos ${BUFFER_ZONES[res.nextBz].shortName}`;
      playAlertBeep('info');
      speakIndonesian(`${res.movedTotal} unit dilepas menuju ${dest}.`, ui.voiceEnabled, [60, 40, 60]);
      showToast(`➖ ${res.movedTotal} unit dilepas → ${dest}`, 'success', true);
      return;
    }

    if (action === 'set-phys-pct') {
      const role = getRole();
      if (!role || !role.bz) return;
      const pct = Number(btn.dataset.pct || 0);
      const cap = Number(store.state.ops.params.capacities?.[role.bz] || BUFFER_ZONES[role.bz].defaultCapacity);
      const target = Math.round((cap * pct) / 100);
      await store.setPhysicalUnits(role.bz, target, `Kondisi Fisik ${pct}%`, role.name);
      playAlertBeep('info');
      speakIndonesian(`Kondisi Pos ${BUFFER_ZONES[role.bz].shortName} diperbarui ${pct} persen.`, ui.voiceEnabled, [90]);
      showToast(`⏱️ Kondisi fisik diatur ke ${pct}% (~${target} unit)`, 'success');
      return;
    }

    if (action === 'install-pwa' && ui.deferredInstallPrompt) {
      ui.deferredInstallPrompt.prompt();
      await ui.deferredInstallPrompt.userChoice;
      ui.deferredInstallPrompt = null;
      render();
      return;
    }

    if (action === 'enter-role') {
      const role = SIMPLE_ROLES.find((r) => r.id === btn.dataset.role);
      if (!role) return;
      ui.roleId = role.id;
      ui.tab = 'main';
      ui.lastPreCallCount = 0;
      localStorage.setItem(ROLE_STORAGE_KEY, role.id);
      setDefaultKindForRole(role);
      render();
      showToast(`Masuk ke ${role.name}`, 'success');
      return;
    }

    if (action === 'switch-role') {
      ui.roleId = null;
      ui.tab = 'main';
      localStorage.removeItem(ROLE_STORAGE_KEY);
      render();
      return;
    }

    if (action === 'set-tab') {
      ui.tab = btn.dataset.tab;
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (action === 'pick-kind') {
      ui.selectedKind = btn.dataset.val;
      render();
      return;
    }

    if (action === 'pick-zone') {
      ui.selectedZone = btn.dataset.val;
      render();
      return;
    }

    if (action === 'toggle-asdp-exit') {
      const current = Boolean(store.state.ops.weatherChecklist?.ringRoad);
      const nextChecklist = { ...(store.state.ops.weatherChecklist || {}), ringRoad: !current };
      await store.updateOpsState({ weatherChecklist: nextChecklist }, 'Posko Terpadu');
      store.logCommandEvent(
        'Penutupan Sementara ASDP',
        !current ? 'DITUTUP' : 'DIBUKA',
        !current ? 'Penutupan sementara Pintu Keluar ASDP & Simp. 3 Farly diaktifkan' : 'Arus depan ASDP dibuka normal kembali'
      );
      showToast(!current ? '🚦 Penutupan sementara Keluar Kapal ASDP AKTIF!' : '✅ Arus depan ASDP dibuka normal kembali.', !current ? 'danger' : 'success');
      return;
    }

    if (action === 'inspect-pos-map') {
      const bzCode = btn.dataset.bz;
      const bz = BUFFER_ZONES[bzCode];
      if (!bz) return;
      const st = computeMetrics(store.state).bzStats[bzCode];
      const zones = computeZoneBreakdown(store.state.entries, bzCode);
      openModal(`${bz.cardPrefix} — ${bz.name}`, `
        <p class="text-sm text-muted mb-8">${escapeHtml(bz.purpose)} • Jarak ${bz.distance} (${bz.travelMin} mnt)</p>
        <div class="text-sm mb-8">Total aktif: <strong>${st.totalActive}/${st.cap} unit</strong> (${st.occupancyPct}%) • Siap Jalan: <strong>${st.siagaUnits}</strong> • Paling lama antre: <strong>${formatDuration(st.maxWaitMin)}</strong></div>
        <div class="zone-strip mb-8">
          ${zones.map((z) => `
            <div class="zone-tile">
              <div class="zone-tile-head">${escapeHtml(z.label)}</div>
              <div class="zone-tile-num">${z.units}</div>
              <div class="zone-tile-sub">${escapeHtml(z.sub)}</div>
            </div>
          `).join('')}
        </div>
        <div class="banner banner-info" style="margin-bottom:0;font-size:12.5px">
          <div class="banner-text"><strong>SOP Pelepasan:</strong> ${escapeHtml(bz.releaseOrderNote)}</div>
        </div>
      `);
      return;
    }

    if (action === 'quick-add') {
      const role = getRole();
      if (!role || !role.bz) return;
      const units = Number(btn.dataset.units || 1);
      await quickAddVehicles(role, units);
      return;
    }

    if (action === 'undo-last') {
      const undone = await store.undoLastAction();
      if (undone) {
        playAlertBeep('info');
        showToast(`↩ Dibatalkan: ${undone.label}`, 'info');
      }
      return;
    }

    if (action === 'clear-pos-note') {
      await store.clearPosNote(btn.dataset.id);
      showToast('✓ Catatan pos ditandai selesai.', 'info');
      return;
    }

    if (action === 'delete-entry') {
      const removed = await store.deleteQueueEntry(btn.dataset.id);
      if (removed) {
        showToast(`🗑 Dihapus: ${removed.cardCode} (${removed.units} unit)`, 'info', true);
      }
      return;
    }

    if (action === 'sync-now-sheets') {
      const count = await store.syncAllActiveToSheets();
      showToast(`📤 ${count} catatan dikirim ke Google Sheets Rekapitulasi!`, 'success');
      return;
    }

    if (action === 'relay-entry') {
      const entry = store.state.entries.find((e) => e.id === btn.dataset.id);
      const role = getRole();
      if (!entry) return;
      const nextBz = await store.relayEntryToNextBz(entry, role?.name || 'Posko');
      playAlertBeep('info');
      showToast(
        nextBz === 'ASDP'
          ? `🚢 ${entry.cardCode} (${entry.units} unit) masuk Pelabuhan ASDP!`
          : `➡ ${entry.cardCode} (${entry.units} unit) digeser ke Pos ${BUFFER_ZONES[nextBz].shortName}!`,
        'success'
      );
      return;
    }

    if (action === 'release-held') {
      await store.updateQueueEntry(btn.dataset.id, { status: 'ANTRE', cardType: 'REGULER' });
      showToast('✅ Kendaraan masuk antrean reguler.', 'success');
      return;
    }

    if (action === 'helper-veh') { ui.helperVehicle = btn.dataset.val; render(); return; }
    if (action === 'helper-dir') { ui.helperDir = btn.dataset.val; render(); return; }

    if (action === 'open-pos-wa') {
      const metrics = computeMetrics(store.state);
      showWaModal(generateSimplePosWaReport(getRole(), store.state, metrics), `Laporan WA ${getRole()?.name || ''}`);
      return;
    }

    if (action === 'open-wa-modal') {
      const metrics = computeMetrics(store.state);
      showWaModal(generateWaReport(store.state, metrics), 'Laporan Lengkap 5 Pos (WA)');
      return;
    }

    if (action === 'copy-wa-text') {
      const txt = document.getElementById('wa-report-text')?.textContent || '';
      await navigator.clipboard.writeText(txt);
      showToast('📋 Teks laporan tersalin — tinggal tempel di grup WA!', 'success');
      return;
    }

    if (action === 'export-csv') {
      exportEntriesToCsv(store.state.entries);
      showToast('📥 File Excel/CSV berhasil diunduh.', 'success');
      return;
    }

    if (action === 'set-port-status') {
      const val = btn.dataset.val;
      await store.updateOpsState({ portStatus: val }, 'Posko Terpadu');
      const desc = val === 'MERAH' ? 'Antre >3 km (Delaying System Penuh)' : val === 'KUNING' ? 'Antre 1–3 km (Siaga Internal)' : 'Normal';
      store.logCommandEvent('Status Pelabuhan', val, `Status pelabuhan ditetapkan ${val} — ${desc}`);
      showToast(`Status Pelabuhan: ${val}`, val === 'MERAH' ? 'danger' : 'success');
      return;
    }

    if (action === 'toggle-weather') {
      const next = !store.state.ops.weatherAlert;
      await store.updateOpsState({ weatherAlert: next }, 'Posko Terpadu');
      store.logCommandEvent('Mode Cuaca Buruk', next ? 'AKTIF' : 'NORMAL', next ? 'Peringatan cuaca buruk / kapal tunda diaktifkan ke seluruh pos' : 'Mode cuaca buruk dimatikan (normal)');
      if (next) playAlertBeep('danger');
      showToast(next ? '⛈️ Status Cuaca Buruk diaktifkan!' : 'Status Cuaca Buruk dimatikan.', next ? 'danger' : 'info');
      return;
    }

    if (action === 'confirm-dock') {
      await store.updateOpsState({
        lastDockConfirmAt: Date.now(),
        lastDockConfirmBy: 'Posko Terpadu',
        lastDockNote: 'Konfirmasi kapal / dermaga siap muat OK'
      }, 'Posko Terpadu');
      store.logCommandEvent('Konfirmasi Kapal / Dermaga', 'SIAP_MUAT', 'Konfirmasi kapal / dermaga siap muat diterima ASDP/KSOP (timer 0 mnt)');
      showToast('⚓ Kapal / dermaga siap muat dikonfirmasi! Timer kembali 0 menit.', 'success');
      return;
    }

    if (action === 'quick-precall-bz') {
      const metrics = computeMetrics(store.state);
      const candidate = metrics.dispatchQueue.find((e) => e.bz === btn.dataset.bz);
      if (!candidate) {
        showToast(`Tidak ada antrean di Pos ${BUFFER_ZONES[btn.dataset.bz].shortName}.`, 'info');
        return;
      }
      await triggerPreCall(candidate);
      return;
    }

    if (action === 'dispatch-precall') {
      const entry = store.state.entries.find((e) => e.id === btn.dataset.id);
      if (entry) await triggerPreCall(entry);
      return;
    }

    if (action === 'copy-autoconnect-link') {
      const cfg = store.getSavedFirebaseConfig();
      if (!cfg) return;
      const minimal = {
        apiKey: cfg.apiKey,
        authDomain: cfg.authDomain,
        projectId: cfg.projectId,
        storageBucket: cfg.storageBucket,
        messagingSenderId: cfg.messagingSenderId,
        appId: cfg.appId
      };
      const encoded = btoa(unescape(encodeURIComponent(JSON.stringify(minimal))));
      const sheetsUrl = store.getSheetsWebhookUrl();
      const baseUrl = `${window.location.origin}${window.location.pathname}`;
      const shareUrl = `${baseUrl}?fb=${encoded}${sheetsUrl ? '&sheets=' + encodeURIComponent(sheetsUrl) : ''}`;
      await navigator.clipboard.writeText(shareUrl);
      showToast('🔗 Link Auto-Konek (Firebase + Sheets) tersalin!', 'success');
      return;
    }

    if (action === 'disconnect-fb') {
      store.saveFirebaseConfig(null);
      location.reload();
      return;
    }

    if (action === 'reset-demo-seed') {
      await store.resetLocalDemo(false);
      showToast('🔄 Data contoh dimuat ulang.', 'success');
      return;
    }

    if (action === 'reset-demo-empty') {
      await store.resetLocalDemo(true);
      showToast('🧹 Semua data dikosongkan. Siap pakai!', 'success');
      return;
    }
  } catch (err) {
    console.error(err);
    showToast(`Kendala: ${err.message || err}`, 'danger');
  }
});

document.addEventListener('submit', async (ev) => {
  const form = ev.target;
  ev.preventDefault();

  try {
    if (form.id === 'custom-in-form') {
      const role = getRole();
      if (!role || !role.bz) return;
      const inputEl = document.getElementById('custom-in-units');
      const units = Math.max(1, Math.min(500, Math.round(Number(inputEl?.value || 0))));
      if (!inputEl?.value || units < 1) {
        showToast('Masukkan jumlah kendaraan masuk terlebih dahulu.', 'info');
        return;
      }
      await quickAddVehicles(role, units);
      inputEl.value = '';
      return;
    }

    if (form.id === 'custom-out-form') {
      const role = getRole();
      if (!role || !role.bz) return;
      const inputEl = document.getElementById('custom-out-units');
      const units = Math.max(1, Math.min(500, Math.round(Number(inputEl?.value || 0))));
      if (!inputEl?.value || units < 1) {
        showToast('Masukkan jumlah kendaraan keluar terlebih dahulu.', 'info');
        return;
      }
      const filter = role.bz === 'GWD' ? 'ANY' : ui.outFilter;
      const res = await store.releaseUnitsFifo(role.bz, filter, units, role.name);
      inputEl.value = '';
      if (res.movedTotal === 0) {
        showToast('Tidak ada antrean aktif untuk dikeluarkan.', 'info');
        return;
      }
      const dest = res.nextBz === 'ASDP' ? 'Pelabuhan ASDP' : `Pos ${BUFFER_ZONES[res.nextBz].shortName}`;
      playAlertBeep('info');
      speakIndonesian(`${res.movedTotal} unit dilepas menuju ${dest}.`, ui.voiceEnabled, [60, 40, 60]);
      showToast(`➖ ${res.movedTotal} unit dilepas → ${dest}`, 'success', true);
      return;
    }

    if (form.id === 'early-warning-form') {
      const srcEl = document.getElementById('ew-source');
      const source = srcEl?.value || 'SITUBONDO';
      const srcObj = EARLY_WARNING_SOURCES.find((s) => s.id === source);
      const estVehicles = Number(document.getElementById('ew-units')?.value || 20);
      const etaMinutes = Number(document.getElementById('ew-eta')?.value || srcObj?.defaultEta || 120);
      const note = (document.getElementById('ew-note')?.value || '').trim();
      await store.addEarlyWarning({
        source,
        sourceLabel: srcObj ? srcObj.label : source,
        estVehicles,
        vehicleType: 'Konvoi Arus Luar Kota',
        etaMinutes,
        note,
        reportedBy: getRole()?.name || 'Tim Urai / Patroli'
      });
      const noteEl = document.getElementById('ew-note');
      if (noteEl) noteEl.value = '';
      playAlertBeep('danger');
      showToast('🚨 Info lonjakan arus terkirim ke Posko Terpadu!', 'success');
      return;
    }

    if (form.id === 'confirm-reset-form') {
      const val = (document.getElementById('reset-confirm-input')?.value || '').trim().toUpperCase();
      if (val !== 'RESET') {
        showToast('Ketik kata RESET dengan benar untuk konfirmasi.', 'danger');
        return;
      }
      closeModal();
      showToast('🧹 Membersihkan data uji coba...', 'info');
      const res = await store.resetAllOperationalData('Admin Posko');
      showToast(`✅ Reset bersih selesai! (${res.entries} antrean dibersihkan — siap Hari-H)`, 'success');
      return;
    }

    if (form.id === 'phys-custom-form') {
      const role = getRole();
      if (!role || !role.bz) return;
      const target = Number(document.getElementById('phys-custom-units')?.value || 0);
      await store.setPhysicalUnits(role.bz, target, 'Koreksi Fisik', role.name);
      playAlertBeep('info');
      speakIndonesian(`Jumlah fisik Pos ${BUFFER_ZONES[role.bz].shortName} disesuaikan menjadi ${target} unit.`, ui.voiceEnabled, [80]);
      showToast(`✓ Jumlah fisik disesuaikan menjadi ${target} unit.`, 'success');
      return;
    }

    if (form.id === 'pos-note-form') {
      const role = getRole();
      if (!role || !role.bz) return;
      const inputEl = document.getElementById('pos-note-input');
      const text = (inputEl?.value || '').trim();
      if (!text) {
        showToast('Ketik catatan situasi pos terlebih dahulu.', 'info');
        return;
      }
      await store.addPosNote(role.bz, text, role.name);
      if (inputEl) inputEl.value = '';
      showToast('📝 Catatan petugas terkirim & terpantau semua pos!', 'success');
      return;
    }

    if (form.id === 'admin-unlock-form') {
      const pin = document.getElementById('admin-pin-input')?.value.trim();
      if (pin !== '2026') {
        showToast('PIN Admin salah (default: 2026).', 'danger');
        return;
      }
      ui.adminUnlocked = true;
      render();
      return;
    }

    if (form.id === 'params-form') {
      const nextVessels = Math.max(0, Math.min(100, Number(document.getElementById('p-vessels')?.value ?? 28)));
      const nextDocks = Math.max(0, Math.min(20, Number(document.getElementById('p-docks')?.value ?? 7)));
      const nextParams = {
        ...store.state.ops.params,
        agingCapMin: Number(document.getElementById('p-aging').value || 180),
        dripReleaseMin: Number(document.getElementById('p-drip').value || 15),
        capacities: {
          BLS: Number(document.getElementById('cap-BLS').value || 450),
          PSR: Number(document.getElementById('cap-PSR').value || 227),
          SRT: Number(document.getElementById('cap-SRT').value || 60),
          HRM: Number(document.getElementById('cap-HRM').value || 375),
          GWD: Number(document.getElementById('cap-GWD').value || 150)
        }
      };
      await store.updateOpsState({
        activeVessels: nextVessels,
        activeDocks: nextDocks,
        params: nextParams
      }, 'Admin Posko');
      store.logCommandEvent('Update Parameter Posko', 'PARAMS_OK', `Kapal: ${nextVessels}, Dermaga: ${nextDocks}, Kapasitas 5 Pos diperbarui`);
      showToast('💾 Pengaturan kapasitas, kapal & dermaga disimpan!', 'success');
      return;
    }

    if (form.id === 'sheets-webhook-form') {
      const urlVal = document.getElementById('sheets-webhook-url').value.trim();
      store.saveSheetsWebhookUrl(urlVal);
      showToast(urlVal ? '📊 Rekap Otomatis Google Sheets AKTIF!' : 'URL Rekap Sheets dikosongkan.', 'success');
      return;
    }

    if (form.id === 'firebase-config-form') {
      const raw = document.getElementById('fb-config-json').value.trim();
      const parsed = parseFirebaseConfigFlexible(raw);
      if (!parsed.apiKey || !parsed.projectId) throw new Error('Config harus berisi apiKey & projectId');
      store.saveFirebaseConfig(parsed);
      showToast('🔌 Tersimpan! Menghubungkan ke Firebase...', 'success');
      setTimeout(() => location.reload(), 700);
      return;
    }
  } catch (err) {
    console.error(err);
    showToast(`Gagal: ${err.message || err}`, 'danger');
  }
});

document.addEventListener('change', (ev) => {
  if (ev.target && ev.target.id === 'ew-source') {
    const opt = ev.target.selectedOptions?.[0];
    const etaEl = document.getElementById('ew-eta');
    if (opt?.dataset?.eta && etaEl) {
      etaEl.value = opt.dataset.eta;
    }
  }
});

function parseFirebaseConfigFlexible(raw) {
  try {
    return JSON.parse(raw);
  } catch {
    // Support pasting Firebase Console JS snippet: const firebaseConfig = { apiKey: "...", ... };
    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) throw new Error('Format tidak dikenali. Tempel blok { apiKey: "...", projectId: "..." }.');
    const objBody = match[0];
    const keys = ['apiKey', 'authDomain', 'projectId', 'storageBucket', 'messagingSenderId', 'appId', 'measurementId'];
    const result = {};
    for (const k of keys) {
      const rx = new RegExp(`["']?${k}["']?\\s*:\\s*["']([^"']+)["']`);
      const m = objBody.match(rx);
      if (m) result[k] = m[1].trim();
    }
    if (!result.apiKey || !result.projectId) {
      throw new Error('Tidak ditemukan apiKey dan projectId yang valid.');
    }
    return result;
  }
}

/* ===================== BOOTSTRAP ===================== */

async function bootstrap() {
  applyTheme(ui.theme);

  const qs = new URLSearchParams(window.location.search);
  const sheetsParam = qs.get('sheets');
  if (sheetsParam && sheetsParam.startsWith('https://script.google.com/')) {
    store.saveSheetsWebhookUrl(sheetsParam);
  }
  const fbParam = qs.get('fb');
  if (fbParam) {
    try {
      const decoded = JSON.parse(decodeURIComponent(escape(atob(fbParam))));
      if (decoded && decoded.apiKey && decoded.projectId) {
        store.saveFirebaseConfig(decoded);
        // Clean ?fb= from URL bar for neatness
        const cleanUrl = `${window.location.origin}${window.location.pathname}${qs.get('pos') ? '?pos=' + encodeURIComponent(qs.get('pos')) : ''}`;
        window.history.replaceState({}, '', cleanUrl);
      }
    } catch {
      // ignore invalid ?fb param
    }
  }

  const posParam = qs.get('pos');
  if (posParam && SIMPLE_ROLES.some((r) => r.id === posParam) && !ui.roleId) {
    ui.roleId = posParam;
    localStorage.setItem(ROLE_STORAGE_KEY, posParam);
  }

  const role = getRole();
  if (role) setDefaultKindForRole(role);

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    ui.deferredInstallPrompt = e;
    render();
  });

  store.subscribe(() => render());
  try { await store.init(); } catch { /* fallback local */ }
  render();

  setInterval(() => {
    const el = document.activeElement;
    const typing = el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT');
    if (!typing) render();
  }, 30000);
}

bootstrap();
