/* ==========================================================================
   PWA PANTAU RAKSHA KASIH '26 — VERSI LAPANGAN SEDERHANA (2 KETUKAN SELESAI)
   Khusus Anggota Satlantas Polresta Banyuwangi
   ========================================================================== */

import {
  BUFFER_ZONES,
  BZ_ORDER,
  LINTASAN_LIST,
  EXEMPT_GOODS_15,
  EMERGENCY_CONTACTS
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
  adminUnlocked: false
};

let activeRecognition = null;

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

/* ===================== TOPBAR ===================== */

function renderTopbar(role, status) {
  const dotClass = status.mode === 'FIREBASE' ? (status.online ? 'online' : 'offline') : 'local';
  const syncText = status.mode === 'FIREBASE' ? (status.online ? 'Online' : 'Offline') : 'Lokal';

  return `
    <header class="topbar">
      <div class="topbar-brand">
        <img src="./icons/icon.svg" alt="Satlantas" />
        <div style="min-width:0">
          <div class="topbar-title">${role ? escapeHtml(role.name) : "Satlantas Polresta Banyuwangi"}</div>
          <div class="topbar-sub">
            <span><span class="sync-dot ${dotClass}"></span> ${syncText}</span>
            <span>•</span>
            <span>${formatTimeWIB(Date.now())}</span>
          </div>
        </div>
      </div>
      <div class="topbar-actions">
        ${ui.deferredInstallPrompt ? `<button class="icon-btn install-btn" data-action="install-pwa">⬇ Pasang</button>` : ''}
        <button class="icon-btn" data-action="toggle-voice-audio" title="Suara Peringatan Otomatis">${ui.voiceEnabled ? '🔊' : '🔇'}</button>
        <button class="icon-btn" data-action="toggle-theme">${ui.theme === 'dark' ? '☀️ Siang' : '🌙 Malam'}</button>
        ${role ? `<button class="icon-btn" data-action="switch-role">⇄ Ganti Pos</button>` : ''}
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
        <h1>Ops Raksha Kasih '26</h1>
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

  return `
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

      ${bz.zones && bz.zones.length > 1 ? `
        <div class="zone-strip">
          ${computeZoneBreakdown(state.entries, bzCode).map((z) => `
            <button type="button" class="zone-tile ${ui.selectedZone === z.id ? 'selected' : ''}" data-action="pick-zone" data-val="${z.id}">
              <div class="zone-tile-head">${escapeHtml(z.label)}</div>
              <div class="zone-tile-num">${z.units}</div>
              <div class="zone-tile-sub">${escapeHtml(z.sub)}</div>
            </button>
          `).join('')}
        </div>
        <div class="text-sm text-muted mt-8" style="text-align:center">
          📌 ${escapeHtml(bz.releaseOrderNote)}
        </div>
      ` : ''}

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
          ? '🔴 MENDENGARKAN... Ucapkan: "Masuk 10 prioritas" / "Keluar 5 reguler"'
          : '🎙️ LAPOR SUARA (SEPERTI HT) — Ketuk & Ucapkan'}
      </button>
      ${ui.lastVoiceHeard ? `
        <div class="text-sm text-muted mb-8" style="text-align:center">Terakhir terdengar: <em>"${escapeHtml(ui.lastVoiceHeard)}"</em></div>
      ` : ''}

      <!-- 3 Mode Cepat: Masuk | Keluar / Geser | Isi Fisik (%) -->
      <div class="mode-tabs">
        <button type="button" class="mode-tab ${ui.fieldMode === 'IN' ? 'active-in' : ''}" data-action="set-field-mode" data-val="IN">➕ Masuk</button>
        <button type="button" class="mode-tab ${ui.fieldMode === 'OUT' ? 'active-out' : ''}" data-action="set-field-mode" data-val="OUT">➖ Keluar / Geser</button>
        <button type="button" class="mode-tab ${ui.fieldMode === 'PHYS' ? 'active-phys' : ''}" data-action="set-field-mode" data-val="PHYS">⏱️ Isi Fisik (%)</button>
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
      ` : ui.fieldMode === 'OUT' ? `
        <!-- MODE KELUAR ACAK / SEBAGIAN (OTOMATIS POTONG FIFO) -->
        <div class="banner banner-info mb-8" style="padding:9px 12px;font-size:12.5px">
          <div class="banner-text">
            <strong>Keluar Acak / Sebagian:</strong> Pilih jenis yang keluar gerbang lalu ketuk jumlahnya. Sistem otomatis memotong antrean terlama (FIFO) dan memindahkannya ke <strong>${escapeHtml(nextDest)}</strong>.
          </div>
        </div>
        ${!isGwd ? `
          <div class="chip-row cols-3 mb-8">
            <button type="button" class="chip-btn ${ui.outFilter === 'ANY' ? 'active-amber' : ''}" data-action="pick-out-filter" data-val="ANY">
              <span>🔀 Campur / Semua</span>
              <span style="font-size:11px;font-weight:600;opacity:0.85">Terlama dulu</span>
            </button>
            <button type="button" class="chip-btn ${ui.outFilter === 'HIJAU' ? 'active-green' : ''}" data-action="pick-out-filter" data-val="HIJAU">
              <span>🟢 Prioritas</span>
              <span style="font-size:11px;font-weight:600;opacity:0.85">Kartu Hijau</span>
            </button>
            <button type="button" class="chip-btn ${ui.outFilter === 'REGULER' ? 'active' : ''}" data-action="pick-out-filter" data-val="REGULER">
              <span>🔵 Truk Reguler</span>
              <span style="font-size:11px;font-weight:600;opacity:0.85">Muatan Umum</span>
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
      `}

      ${store.getStatus().lastUndo ? `
        <button type="button" class="btn btn-sm btn-outline btn-block mt-12" data-action="undo-last">
          ↩ Batalkan Terakhir: ${escapeHtml(store.getStatus().lastUndo.label)}
        </button>
      ` : ''}
    </section>

    <!-- KARTU 3: CATATAN MASUK (MODE MASUK) / ANTREAN SIAP DILEPAS & GESER (MODE KELUAR) -->
    <section class="card">
      <div class="card-header">
        <h2 class="card-title">${ui.fieldMode === 'OUT' ? `➡ Antrean Siap Dilepas / Geser (${activeList.length})` : `📋 Catatan Parkir di Pos Ini (${activeList.length})`}</h2>
        <button class="btn btn-sm btn-green" data-action="open-pos-wa">📲 Lapor WA</button>
      </div>

      ${activeList.length === 0 ? `
        <div class="banner banner-success" style="margin-bottom:0">✅ Kantung parkir ${escapeHtml(bz.shortName)} sedang kosong / lancar.</div>
      ` : `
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
                  <div class="flex-gap">
                    <span class="text-sm font-mono"><strong>${formatDuration(waitMin)}</strong></span>
                    ${ui.fieldMode !== 'OUT' ? `<button class="btn btn-outline btn-sm" data-action="delete-entry" data-id="${e.id}" title="Hapus jika salah input">🗑</button>` : ''}
                  </div>
                </div>
                <div class="text-sm text-muted">
                  ${escapeHtml(e.category)} • <strong>${escapeHtml(extractZoneId(e, bzCode))}</strong> • Masuk ${formatTimeWIB(e.enteredAt)}
                </div>
                ${ui.fieldMode === 'OUT' ? `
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
                ` : ''}
              </div>
            `;
          }).join('')}
        </div>
      `}
    </section>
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
          <div class="card-sub">Sesuai simulasi: Hermanto (Z1→Z2) → Sritanjung → Pusri (Z1→Z4) → Bulusan (Z1→Z3) → ASDP • R4: GWD → ASDP.</div>
        </div>
        ${allowExitToggle ? `
          <button class="btn btn-sm ${exitGateClosed ? 'btn-red' : 'btn-outline'}" data-action="toggle-asdp-exit">
            🚦 ${exitGateClosed ? 'Buka Arus (Keluar ASDP Selesai)' : 'Tutup Sementara: Keluar Kapal ASDP'}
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
        <svg class="corridor-svg" viewBox="0 0 920 355" xmlns="http://www.w3.org/2000/svg">
          <!-- Background Grid / Sea -->
          <rect x="0" y="0" width="920" height="355" rx="10" fill="#081529"/>
          <!-- Ring Road Block -->
          <rect x="74" y="40" width="380" height="122" rx="10" fill="#10291c" stroke="#22c55e" stroke-opacity="0.35" stroke-width="2"/>
          <text x="264" y="29" fill="#93c5fd" font-size="12" font-weight="800" text-anchor="middle">JALAN LINGKAR (UMUM BWI ↔ SBY • LARANG &gt;4M DI FARLY)</text>

          <!-- Main Roads -->
          <path d="M 18 184 L 560 184 Q 618 184 648 228 Q 674 268 725 268 L 902 268" fill="none" stroke="#334155" stroke-width="26" stroke-linecap="round"/>
          <path d="M 18 184 L 560 184 Q 618 184 648 228 Q 674 268 725 268 L 902 268" fill="none" stroke="#fbbf24" stroke-width="2" stroke-dasharray="10 8"/>
          <!-- Ring Road Path -->
          <path d="M 60 184 L 60 44 L 468 44 L 468 184" fill="none" stroke="#334155" stroke-width="18" stroke-linejoin="round"/>
          <path d="M 60 184 L 60 44 L 468 44 L 468 184" fill="none" stroke="#38bdf8" stroke-width="1.5" stroke-dasharray="8 6"/>

          <!-- Direction Labels -->
          <text x="22" y="164" fill="#cbd5e1" font-size="10.5" font-weight="800">← KOTA BWI</text>
          <text x="904" y="294" fill="#cbd5e1" font-size="10" font-weight="800" text-anchor="end">SURABAYA / SITUBONDO →</text>

          <!-- Simp 3 Farly & KP3 -->
          <rect x="14" y="112" width="84" height="32" rx="7" fill="${exitGateClosed ? '#7f1d1d' : '#1e3a8a'}" stroke="${exitGateClosed ? '#ef4444' : '#60a5fa'}" stroke-width="2"/>
          <text x="56" y="132" fill="#fff" font-size="10.5" font-weight="900" text-anchor="middle">SIMP 3 FARLY</text>
          ${exitGateClosed ? '<circle cx="60" cy="184" r="10" fill="#ef4444" stroke="#fff" stroke-width="2"/><text x="60" y="188" fill="#fff" font-size="10" font-weight="900" text-anchor="middle">✕</text>' : ''}

          <rect x="422" y="112" width="88" height="32" rx="7" fill="#1e3a8a" stroke="#60a5fa" stroke-width="2"/>
          <text x="466" y="132" fill="#fff" font-size="10.5" font-weight="900" text-anchor="middle">SIMP 3 KP3</text>

          <!-- BULUSAN (Bottom Left) -->
          <g class="corridor-node" data-action="inspect-pos-map" data-bz="BLS">
            <rect x="28" y="218" width="132" height="96" rx="10" fill="${bls.fill}" stroke="${bls.stroke}" stroke-width="2.5"/>
            <text x="94" y="238" fill="#fff" font-size="11.5" font-weight="900" text-anchor="middle">B • BULUSAN</text>
            <text x="94" y="262" fill="${bls.badge}" font-size="16" font-weight="900" text-anchor="middle">${bls.st.totalActive}/${bls.st.cap}</text>
            <text x="94" y="280" fill="#cbd5e1" font-size="9.5" text-anchor="middle">Urut: ZONA 1→2→3</text>
            <text x="94" y="298" fill="${bls.badge}" font-size="10" font-weight="800" text-anchor="middle">${bls.fs.text}</text>
          </g>

          <!-- LCM -->
          <rect x="172" y="226" width="52" height="78" rx="8" fill="#172554" stroke="#64748b" stroke-width="1.5"/>
          <text x="198" y="268" fill="#cbd5e1" font-size="11" font-weight="900" text-anchor="middle">LCM</text>

          <!-- ASDP KETAPANG -->
          <rect x="236" y="218" width="132" height="96" rx="10" fill="#1e293b" stroke="#fbbf24" stroke-width="2.5"/>
          <text x="302" y="242" fill="#fbbf24" font-size="12" font-weight="900" text-anchor="middle">⚓ ASDP KETAPANG</text>
          <text x="302" y="263" fill="#fff" font-size="11" font-weight="800" text-anchor="middle">STATUS: ${state.ops.portStatus}</text>
          <text x="302" y="282" fill="#cbd5e1" font-size="9.5" text-anchor="middle">Masuk Kapal: ${metrics.totalDeparted} unit</text>
          <text x="302" y="299" fill="#93c5fd" font-size="9.5" text-anchor="middle">${state.ops.activeVessels} Kapal • ${state.ops.activeDocks} Dermaga</text>
          ${exitGateClosed ? '<circle cx="268" cy="184" r="10" fill="#ef4444" stroke="#fff" stroke-width="2"/><text x="268" y="188" fill="#fff" font-size="10" font-weight="900" text-anchor="middle">✕</text>' : ''}

          <!-- PT. PUSRI -->
          <g class="corridor-node" data-action="inspect-pos-map" data-bz="PSR">
            <rect x="380" y="218" width="138" height="96" rx="10" fill="${psr.fill}" stroke="${psr.stroke}" stroke-width="2.5"/>
            <text x="449" y="238" fill="#fff" font-size="11.5" font-weight="900" text-anchor="middle">P • PT. PUSRI</text>
            <text x="449" y="262" fill="${psr.badge}" font-size="16" font-weight="900" text-anchor="middle">${psr.st.totalActive}/${psr.st.cap}</text>
            <text x="449" y="280" fill="#cbd5e1" font-size="9.5" text-anchor="middle">Z1:Tronton • Z2-4:Gol.VI</text>
            <text x="449" y="298" fill="${psr.badge}" font-size="10" font-weight="800" text-anchor="middle">${psr.fs.text}</text>
          </g>

          <!-- TERMINAL SRITANJUNG (Top Right, Kanan Jalan) -->
          <g class="corridor-node" data-action="inspect-pos-map" data-bz="SRT">
            <rect x="526" y="48" width="160" height="96" rx="10" fill="${srt.fill}" stroke="${srt.stroke}" stroke-width="2.5"/>
            <text x="606" y="68" fill="#fff" font-size="11.5" font-weight="900" text-anchor="middle">S • SRITANJUNG</text>
            <text x="606" y="92" fill="${srt.badge}" font-size="16" font-weight="900" text-anchor="middle">${srt.st.totalActive}/${srt.st.cap}</text>
            <text x="606" y="110" fill="#cbd5e1" font-size="9.5" text-anchor="middle">Jalur Linear • Batas 2,65km</text>
            <text x="606" y="128" fill="${srt.badge}" font-size="10" font-weight="800" text-anchor="middle">${srt.fs.text}</text>
          </g>

          <!-- LAHAN PAK HERMANTO (Far Right, Kanan Jalan) -->
          <g class="corridor-node" data-action="inspect-pos-map" data-bz="HRM">
            <rect x="742" y="140" width="162" height="96" rx="10" fill="${hrm.fill}" stroke="${hrm.stroke}" stroke-width="2.5"/>
            <text x="823" y="160" fill="#fff" font-size="11.5" font-weight="900" text-anchor="middle">H • HERMANTO</text>
            <text x="823" y="184" fill="${hrm.badge}" font-size="16" font-weight="900" text-anchor="middle">${hrm.st.totalActive}/${hrm.st.cap}</text>
            <text x="823" y="202" fill="#cbd5e1" font-size="9.5" text-anchor="middle">Filter SKB • Z1:VI / Z2:VII</text>
            <text x="823" y="220" fill="${hrm.badge}" font-size="10" font-weight="800" text-anchor="middle">${hrm.fs.text}</text>
          </g>

          <!-- GRAND WATU DODOL / GWD (Bottom Right, Kiri Jalan) -->
          <g class="corridor-node" data-action="inspect-pos-map" data-bz="GWD">
            <rect x="576" y="254" width="154" height="86" rx="10" fill="${gwd.fill}" stroke="${gwd.stroke}" stroke-width="2.5"/>
            <text x="653" y="274" fill="#fff" font-size="11.5" font-weight="900" text-anchor="middle">G • GWD (R4/KK)</text>
            <text x="653" y="297" fill="${gwd.badge}" font-size="16" font-weight="900" text-anchor="middle">${gwd.st.totalActive}/${gwd.st.cap}</text>
            <text x="653" y="314" fill="#cbd5e1" font-size="9.5" text-anchor="middle">Mobil Pribadi • EV &lt;50%</text>
            <text x="653" y="330" fill="${gwd.badge}" font-size="10" font-weight="800" text-anchor="middle">${gwd.fs.text}</text>
          </g>

          <!-- Relay Arrows (Estafet Flow) -->
          <text x="720" y="164" fill="#fbbf24" font-size="11" font-weight="900" text-anchor="middle">← Estafet</text>
          <text x="530" y="176" fill="#fbbf24" font-size="11" font-weight="900" text-anchor="middle">↙ Pusri</text>
          <text x="355" y="210" fill="#fbbf24" font-size="10.5" font-weight="900" text-anchor="middle">← Ke Bulusan</text>
          <text x="166" y="210" fill="#4ade80" font-size="10.5" font-weight="900" text-anchor="middle">ASDP →</text>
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
        <button class="btn btn-sm btn-green" data-action="open-wa-modal">📲 Laporan WA</button>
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
      <div class="flex-gap">
        <a href="https://live.banyuwangikab.go.id" target="_blank" rel="noopener" class="btn btn-primary" style="flex:1">📹 Buka CCTV</a>
        <a href="tel:110" class="btn btn-red" style="flex:1">📞 Polri 110</a>
        <a href="tel:191" class="btn btn-gold" style="flex:1">⚓ ASDP 191</a>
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
        <div class="queue-item"><strong>1. Batas Tiket Online:</strong> Dilarang beli tiket dalam radius <strong>2,65 km</strong> (batas Terminal Sritanjung). Belum bertiket → arahkan keluar ke kantung parkir.</div>
        <div class="queue-item"><strong>2. Mobil Listrik (EV):</strong> Baterai WAJIB <strong>di bawah 50%</strong> sebelum masuk kapal. Jika >50%, bantu koordinasi jadwalkan ulang tiket dengan ramah.</div>
        <div class="queue-item"><strong>3. Tinggi > 4 Meter:</strong> DILARANG lewat Jalur Lingkar Farly karena ada rel kereta api.</div>
        <div class="queue-item"><strong>4. Pos Hermanto & Sritanjung (Kanan Jalan):</strong> Lepas/masukkan truk per konvoi <strong>10–15 unit</strong> dengan 2 petugas hentikan arus 2 arah.</div>
        <div class="queue-item"><strong>5. GWD Penuh / Cuaca Buruk:</strong> Alihkan mobil pribadi ke rest area cadangan <strong>UPPKB Watudodol</strong> (selatan: UPPKB Kalibaru Manis).</div>
        <div class="queue-item"><strong>Barang Boleh Melintas (Wajib Surat Muatan / <a href="https://emanifest-hubdat.kemenhub.go.id" target="_blank" rel="noopener">SUMBA</a> + Bebas ODOL):</strong><br/><span class="text-muted">${EXEMPT_GOODS_15.join(' • ')}</span></div>
      </div>
    </section>

    <section class="card">
      <h2 class="card-title mb-8">☎️ Nomor Penting Lainnya</h2>
      <div class="queue-list">
        ${EMERGENCY_CONTACTS.map((c) => `
          <a href="${c.href}" target="${c.href.startsWith('http') ? '_blank' : '_self'}" rel="noopener" class="queue-item" style="flex-direction:row;justify-content:space-between;align-items:center">
            <strong>${escapeHtml(c.label)}</strong>
            <span class="pill pill-green">${escapeHtml(c.number)}</span>
          </a>
        `).join('')}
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
          <div class="flex-gap">
            <button class="btn btn-sm btn-green" data-action="open-wa-modal">📲 Laporan WA</button>
            <button class="btn btn-sm btn-outline" data-action="export-csv">📥 Excel/CSV</button>
          </div>
        </div>
        <div class="chip-row cols-3 mb-8">
          <button class="chip-btn ${ops.portStatus === 'HIJAU' ? 'active-green' : ''}" data-action="set-port-status" data-val="HIJAU"><span>🟢 HIJAU</span><span style="font-size:11px;font-weight:600">Normal</span></button>
          <button class="chip-btn ${ops.portStatus === 'KUNING' ? 'active-amber' : ''}" data-action="set-port-status" data-val="KUNING"><span>🟡 KUNING</span><span style="font-size:11px;font-weight:600">Antre ≥1 km</span></button>
          <button class="chip-btn ${ops.portStatus === 'MERAH' ? 'active-red' : ''}" data-action="set-port-status" data-val="MERAH"><span>🔴 MERAH</span><span style="font-size:11px;font-weight:600">Antre ≥2 km</span></button>
        </div>
        <button class="btn btn-sm btn-block ${ops.weatherAlert ? 'btn-red' : 'btn-outline'}" data-action="toggle-weather">
          ⛈️ ${ops.weatherAlert ? 'Matikan Status Cuaca Buruk / Kapal Tunda' : 'Aktifkan Status Cuaca Buruk / Kapal Tunda'}
        </button>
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
        <button class="btn btn-primary btn-block" data-action="confirm-dock">⚓ Konfirmasi Info Dermaga Baru Masuk</button>
      </section>
    </div>

    <section class="card">
      <h2 class="card-title mb-8">🅿️ Pantauan 5 Kantung Parkir (Klik Panggil untuk Perintah Pos)</h2>
      <div class="bz-grid">
        ${BZ_ORDER.map((code) => {
          const bz = BUFFER_ZONES[code];
          const st = metrics.bzStats[code];
          const fs = friendlyStatus(st, ops.params.agingCapMin);
          const zBreak = computeZoneBreakdown(state.entries, code);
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
              ${zBreak.length > 1 ? `
                <div class="text-sm text-muted">${zBreak.map((z) => `${z.label}: <strong>${z.units}</strong>`).join(' • ')}</div>
              ` : ''}
              <div class="text-sm text-muted">Paling lama menunggu: <strong>${formatDuration(st.maxWaitMin)}</strong></div>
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

function renderLintasanTab(metrics) {
  return `
    <section class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">🗺️ Pembagian 3 Lintasan Jawa–Bali (SKB Final)</h2>
          <div class="card-sub">Pembagian truk Gol. Vb & VIb berdasarkan <strong>arah kedatangan</strong> sesuai SKB 24 Nov 2026.</div>
        </div>
      </div>
      <div class="queue-list">
        ${LINTASAN_LIST.map((l) => `
          <div class="queue-item">
            <div class="flex-between">
              <strong>${escapeHtml(l.short)}</strong>
              <span class="pill pill-blue">${metrics.lintasanTotals[l.id] || 0} unit</span>
            </div>
            <div class="text-sm text-muted">${escapeHtml(l.detail)}</div>
          </div>
        `).join('')}
      </div>
      <div class="banner banner-warn mt-12" style="margin-bottom:0">
        <div class="banner-text">
          <strong>Batas Pengalihan Truk Vb/VIb:</strong> Arah Jember → Tanjung Wangi s.d. <strong>30 Des (12.00 WIB)</strong> • Arah Situbondo → Jangkar s.d. <strong>31 Des (12.00 WIB)</strong>.
        </div>
      </div>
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
            <label>Masukkan PIN Admin (Default: 2026)</label>
            <input type="password" inputmode="numeric" maxlength="4" id="admin-pin-input" class="input pin-input" value="2026" required />
          </div>
          <button type="submit" class="btn btn-gold btn-block">🔓 Buka Pengaturan Admin</button>
        </form>
      </section>
    `;
  }

  const p = state.ops.params;
  const savedCfg = store.getSavedFirebaseConfig();

  return `
    <div class="two-col-desktop">
      <section class="card">
        <h2 class="card-title mb-8">⚙️ Atur Kapasitas 5 Pos & Batas Waktu</h2>
        <form id="params-form">
          <div class="form-grid mb-8">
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
          <div class="flex-gap">
            <button type="submit" class="btn btn-green" style="flex:1">🔌 Aktifkan Online</button>
            ${savedCfg ? `<button type="button" class="btn btn-gold" style="flex:1" data-action="copy-autoconnect-link">🔗 Salin Link Auto-Konek (WA)</button>` : ''}
            ${savedCfg ? `<button type="button" class="btn btn-outline" data-action="disconnect-fb">Putuskan</button>` : ''}
          </div>
        </form>
        ${status.mode === 'LOCAL' ? `
          <div class="flex-gap mt-12">
            <button class="btn btn-sm btn-outline" data-action="reset-demo-seed">🔄 Isi Data Contoh</button>
            <button class="btn btn-sm btn-red" data-action="reset-demo-empty">🧹 Kosongkan Semua Data</button>
          </div>
        ` : ''}
      </section>
    </div>

    <section class="card">
      <div class="card-header">
        <h2 class="card-title">📊 Rekapitulasi Otomatis ke Google Sheets (Folder Ops Raksha Kasih '26)</h2>
        <span class="pill pill-${status.sheetsWebhookUrl ? 'green' : 'gray'}">${status.sheetsWebhookUrl ? 'OTOMATIS AKTIF' : 'BELUM TERSAMBUNG'}</span>
      </div>
      <p class="text-sm text-muted mb-8">
        Setiap tombol <strong>Masuk / Keluar / Estafet / Hapus</strong> di 5 posko otomatis terkirim ke Google Sheets <em>Rekapitulasi Otomatis PWA</em> di latar belakang tanpa memperlambat HP. Pasang kode dari file <code>scripts/google-sheets-webhook.gs</code> pada Apps Script Spreadsheet lalu tempel URL Web App-nya di bawah.
      </p>
      <form id="sheets-webhook-form">
        <div class="field mb-8">
          <label>URL Web App Google Apps Script</label>
          <input type="url" id="sheets-webhook-url" class="input font-mono" style="font-size:12.5px" placeholder="https://script.google.com/macros/s/.../exec" value="${escapeHtml(status.sheetsWebhookUrl || '')}" />
        </div>
        <div class="flex-gap">
          <button type="submit" class="btn btn-green" style="flex:1">💾 Simpan URL Rekap Otomatis</button>
          ${status.sheetsWebhookUrl ? `<button type="button" class="btn btn-primary" data-action="sync-now-sheets">📤 Kirim Semua Data Sekarang</button>` : ''}
        </div>
      </form>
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
      { id: 'lintasan', ico: '🗺️', label: '3 Lintasan' },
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
    else if (ui.tab === 'lintasan') bodyHtml = renderLintasanTab(metrics);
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

  const baseGol = (kind === 'PENUMPANG' || kind === 'EV' || (kind === 'CAMPUR' && bzCode === 'GWD'))
    ? 'Gol. IVa'
    : (bzCode === 'PSR' && ui.selectedZone === 'ZONA 1') || (bzCode === 'HRM' && ui.selectedZone === 'ZONA 2')
      ? 'Gol. VII'
      : (bzCode === 'PSR' || bzCode === 'HRM')
        ? 'Gol. VI'
        : 'Gol. VII';

  const zonePrefix = (BUFFER_ZONES[bzCode]?.zones?.length > 1 && ui.selectedZone) ? `${ui.selectedZone} • ` : '';
  const golongan = `${zonePrefix}${baseGol}`.slice(0, 24);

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
      showToast(!current ? '🚦 Penutupan sementara Keluar Kapal ASDP AKTIF!' : '✅ Arus depan ASDP dibuka normal kembali.', !current ? 'danger' : 'success');
      return;
    }

    if (action === 'inspect-pos-map') {
      const bzCode = btn.dataset.bz;
      const bz = BUFFER_ZONES[bzCode];
      if (!bz) return;
      const zBreak = computeZoneBreakdown(store.state.entries, bzCode);
      const st = computeMetrics(store.state).bzStats[bzCode];
      openModal(`${bz.cardPrefix} — ${bz.name}`, `
        <p class="text-sm text-muted mb-8">${escapeHtml(bz.purpose)} • Jarak ${bz.distance} (${bz.travelMin} mnt)</p>
        <div class="banner banner-info mb-8"><div class="banner-text"><strong>Urutan Operasi Video Simulasi:</strong> ${escapeHtml(bz.releaseOrderNote)}</div></div>
        <div class="zone-strip mb-8">
          ${zBreak.map((z) => `
            <div class="zone-tile">
              <div class="zone-tile-head">${escapeHtml(z.label)}</div>
              <div class="zone-tile-num">${z.units}</div>
              <div class="zone-tile-sub">${escapeHtml(z.sub)}</div>
            </div>
          `).join('')}
        </div>
        <div class="text-sm text-muted">Total aktif: <strong>${st.totalActive}/${st.cap} unit</strong> (${st.occupancyPct}%) • Paling lama antre: <strong>${formatDuration(st.maxWaitMin)}</strong></div>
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
      await store.updateOpsState({ portStatus: btn.dataset.val }, 'Posko Terpadu');
      showToast(`Status Pelabuhan: ${btn.dataset.val}`, btn.dataset.val === 'MERAH' ? 'danger' : 'success');
      return;
    }

    if (action === 'toggle-weather') {
      const next = !store.state.ops.weatherAlert;
      await store.updateOpsState({ weatherAlert: next }, 'Posko Terpadu');
      if (next) playAlertBeep('danger');
      showToast(next ? '⛈️ Status Cuaca Buruk diaktifkan!' : 'Status Cuaca Buruk dimatikan.', next ? 'danger' : 'info');
      return;
    }

    if (action === 'confirm-dock') {
      await store.updateOpsState({
        lastDockConfirmAt: Date.now(),
        lastDockConfirmBy: 'Posko Terpadu',
        lastDockNote: 'Konfirmasi dermaga ASDP/KSOP OK'
      }, 'Posko Terpadu');
      showToast('⚓ Info dermaga dikonfirmasi! Timer kembali 0 menit.', 'success');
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
      await store.updateOpsState({ params: nextParams }, 'Admin Posko');
      showToast('💾 Pengaturan kapasitas disimpan!', 'success');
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
