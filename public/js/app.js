/* ==========================================================================
   APLIKASI UTAMA PWA PANTAU RAKSHA KASIH '26
   Satlantas Polresta Banyuwangi — 5 Buffer Zone, Kartu ASDP & 3 Lintasan
   ========================================================================== */

import {
  APP_VERSION,
  ROLES,
  BUFFER_ZONES,
  BZ_ORDER,
  LINTASAN_LIST,
  GOLONGAN_LIST,
  EARLY_WARNING_SOURCES,
  EXEMPT_GOODS_15,
  EMERGENCY_CONTACTS
} from './config.js';
import {
  escapeHtml,
  formatTimeWIB,
  formatDateTimeWIB,
  minutesSince,
  formatDuration,
  getOperationPhase,
  getSkbRoutingAdvice,
  computeMetrics,
  generateWaReport,
  exportEntriesToCsv,
  playAlertBeep
} from './utils.js';
import { store } from './store.js';

const ROLE_STORAGE_KEY = 'rk26_active_role_v1';
const THEME_STORAGE_KEY = 'rk26_theme_v1';

const ui = {
  roleId: localStorage.getItem(ROLE_STORAGE_KEY) || null,
  tab: 'main',
  theme: localStorage.getItem(THEME_STORAGE_KEY) || 'dark',
  deferredInstallPrompt: null,
  selectedUnitQuick: 10,
  selectedCardType: null,
  selectedGolongan: null,
  selectedDirection: 'UTARA',
  selectedLintasan: 'KETAPANG',
  lastPreCallCount: 0
};

/* ===================== INIT & SERVICE WORKER ===================== */

function applyTheme(theme) {
  ui.theme = theme;
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem(THEME_STORAGE_KEY, theme);
}

function showToast(msg, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.25s';
    setTimeout(() => el.remove(), 260);
  }, 3600);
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

function getCurrentRole() {
  return ROLES.find((r) => r.id === ui.roleId) || null;
}

function resetPosFormDefaults(role) {
  if (!role || !role.bz) return;
  if (role.bz === 'GWD') {
    ui.selectedCardType = 'PENUMPANG';
    ui.selectedGolongan = 'Gol. IVa';
    ui.selectedUnitQuick = 5;
  } else if (role.bz === 'HRM') {
    ui.selectedCardType = 'HIJAU';
    ui.selectedGolongan = 'Gol. VII';
    ui.selectedUnitQuick = 10;
  } else {
    ui.selectedCardType = 'REGULER';
    ui.selectedGolongan = 'Gol. VII';
    ui.selectedUnitQuick = 15;
  }
  ui.selectedDirection = role.bz === 'BLS' ? 'SELATAN' : 'UTARA';
  ui.selectedLintasan = 'KETAPANG';
}

/* ===================== RENDERERS ===================== */

function renderTopbar(role, status) {
  const syncLabel = status.mode === 'FIREBASE'
    ? (status.online ? 'Cloud Live' : 'Offline Cache')
    : 'Mode Uji Lokal';
  const dotClass = status.mode === 'FIREBASE'
    ? (status.online ? 'online' : 'offline')
    : 'local';

  return `
    <header class="topbar">
      <div class="topbar-brand">
        <img src="./icons/icon.svg" alt="RK26" />
        <div style="min-width:0">
          <div class="topbar-title">${role ? escapeHtml(role.name) : "Pantau Raksha Kasih '26"}</div>
          <div class="topbar-sub">
            <span><span class="sync-dot ${dotClass}"></span> ${syncLabel}</span>
            <span>•</span>
            <span>${formatTimeWIB(Date.now())}</span>
          </div>
        </div>
      </div>
      <div class="topbar-actions">
        ${ui.deferredInstallPrompt ? `<button class="icon-btn install-btn" data-action="install-pwa">⬇ Install</button>` : ''}
        <button class="icon-btn" data-action="toggle-theme" title="Ganti Mode Siang/Malam">
          ${ui.theme === 'dark' ? '☀️ Siang' : '🌙 Malam'}
        </button>
        ${role ? `<button class="icon-btn" data-action="switch-role">⇄ Ganti Pos</button>` : ''}
      </div>
    </header>
  `;
}

function renderRoleSelection(state, metrics, status) {
  const phase = getOperationPhase();
  return `
    ${renderTopbar(null, status)}
    <main class="main-content">
      <section class="role-hero">
        <div class="flex-between mb-8">
          <span class="pill pill-${phase.tone === 'danger' ? 'red' : phase.tone === 'warn' ? 'amber' : 'green'}">${escapeHtml(phase.badge)}</span>
          <span class="pill pill-blue">SKB 24 Nov 2026 • v${APP_VERSION}</span>
        </div>
        <h1>Papan Pantau Antrean Global 5 Buffer Zone</h1>
        <p>Satlantas Polresta Banyuwangi — Pilih pos tugas Anda untuk tampilan input cepat lapangan atau Dashboard Posko Terpadu.</p>
      </section>

      ${status.mode === 'LOCAL' ? `
        <div class="banner banner-warn">
          <div>
            <strong>Mode Uji Coba Lokal Aktif:</strong> Data tersimpan di perangkat ini (sinkron antar-tab). Untuk sinkronisasi real-time antar HP 5 Posko, sambungkan Firebase gratis di menu <strong>Posko Terpadu → Admin</strong>.
          </div>
        </div>
      ` : ''}

      <div class="role-grid">
        ${ROLES.map((r) => {
          let extraPill = '';
          if (r.bz && metrics.bzStats[r.bz]) {
            const st = metrics.bzStats[r.bz];
            extraPill = `<span class="pill pill-${st.tone}">${st.totalActive}/${st.cap} (${st.occupancyPct}%)</span>`;
          } else if (r.isPosko) {
            extraPill = `<span class="pill pill-${state.ops.portStatus === 'MERAH' ? 'red' : state.ops.portStatus === 'KUNING' ? 'amber' : 'green'}">Pelabuhan: ${state.ops.portStatus}</span>`;
          } else if (r.isTimUrai) {
            const ewCount = (state.warnings || []).filter((w) => w.status === 'AKTIF').length;
            extraPill = `<span class="pill pill-${ewCount > 0 ? 'red' : 'blue'}">Early Warning: ${ewCount}</span>`;
          }
          return `
            <button class="role-card ${r.isPosko ? 'posko-card' : ''}" data-action="select-role" data-role="${r.id}">
              <div class="role-card-top">
                <div class="role-badge ${r.badgeClass}">${escapeHtml(r.short)}</div>
                ${extraPill}
              </div>
              <h3>${escapeHtml(r.name)}</h3>
              <p>${escapeHtml(r.subtitle)}</p>
            </button>
          `;
        }).join('')}
      </div>

      <div class="card mt-12">
        <div class="flex-between">
          <div>
            <strong>Cara Pasang di HP (PWA):</strong>
            <div class="text-sm text-muted">Android Chrome: Ketuk tombol <strong>Install</strong> di kanan atas / menu ⋮ → <em>Instal aplikasi</em>. iPhone Safari: Ketuk ikon Bagikan (↑) → <em>Tambahkan ke Layar Utama</em>.</div>
          </div>
          <a href="https://live.banyuwangikab.go.id" target="_blank" rel="noopener" class="btn btn-sm btn-outline">📹 Live CCTV Banyuwangi</a>
        </div>
      </div>
    </main>
  `;
}

function renderPhaseBanner(state) {
  const phase = getOperationPhase();
  const weather = state.ops.weatherAlert;
  return `
    <div class="banner banner-${phase.tone}">
      <div>
        <strong>${escapeHtml(phase.title)}</strong><br/>
        <span style="font-weight:500">${escapeHtml(phase.detail)}</span>
      </div>
      <span class="pill pill-${state.ops.portStatus === 'MERAH' ? 'red' : state.ops.portStatus === 'KUNING' ? 'amber' : 'green'}">
        Status Pelabuhan: ${state.ops.portStatus}
      </span>
    </div>
    ${weather ? `
      <div class="banner banner-danger">
        <div>
          <strong>⚠️ MODE CUACA EKSTREM BMKG / PENUNDAAN KAPAL AKTIF!</strong><br/>
          Aktifkan kontingensi 4 langkah: (1) Tutup tiket sementara KSOP/ASDP, (2) Alihkan limpahan GWD ke UPPKB Watudodol, (3) Sterilkan Jalan Lingkar Farly–KP3, (4) Kerahkan 12 Tim Urai Watu Dodol–Selogiri.
        </div>
      </div>
    ` : ''}
  `;
}

/* ===================== FIELD OFFICER VIEW (5 BUFFER ZONES) ===================== */

function renderPosInputTab(role, state, metrics) {
  const bzCode = role.bz;
  const bz = BUFFER_ZONES[bzCode];
  const st = metrics.bzStats[bzCode];
  const siagaEntries = state.entries.filter((e) => e.bz === bzCode && e.status === 'SIAGA_JALAN');
  const routingAdvice = getSkbRoutingAdvice(ui.selectedGolongan || 'Gol. VII', ui.selectedDirection);

  const isGwd = bzCode === 'GWD';
  const isHrm = bzCode === 'HRM';
  const nextLabel = bz.nextBz === 'ASDP' ? 'Pelabuhan ASDP Ketapang' : BUFFER_ZONES[bz.nextBz].shortName;

  return `
    ${renderPhaseBanner(state)}

    ${siagaEntries.length > 0 ? `
      <div class="banner banner-danger">
        <div>
          <strong>🚨 SINYAL PRE-CALL T-20 DARI POSKO TERPADU!</strong><br/>
          Ada <strong>${siagaEntries.reduce((s, e) => s + Number(e.units), 0)} unit</strong> (${siagaEntries.length} gelombang) berstatus <strong>SIAGA JALAN</strong> menuju <strong>${escapeHtml(nextLabel)}</strong>.
        </div>
        <button class="btn btn-sm btn-gold" data-action="set-tab" data-tab="queue">Lihat & Berangkatkan →</button>
      </div>
    ` : ''}

    <!-- Ringkasan Cepat Kantung Parkir Ini -->
    <section class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">🅿️ ${escapeHtml(bz.name)} (${bz.cardPrefix})</h2>
          <div class="card-sub">Jarak ASDP: ${bz.distance} (±${bz.travelMin} mnt) • ${escapeHtml(bz.roadSide)}</div>
        </div>
        <span class="pill pill-${st.tone}">${escapeHtml(st.statusLabel)}</span>
      </div>

      <div class="progress-track mb-8">
        <div class="progress-fill ${st.tone}" style="width:${Math.min(100, st.occupancyPct)}%"></div>
      </div>

      <div class="kpi-grid" style="margin-bottom:8px">
        <div class="kpi-card">
          <div class="kpi-label">Terisi / Kapasitas</div>
          <div class="kpi-value">${st.totalActive}<span class="text-sm text-muted">/${st.cap}</span></div>
          <div class="kpi-meta">Keterisian ${st.occupancyPct}%</div>
        </div>
        <div class="kpi-card ${st.siagaUnits > 0 ? 'warn' : ''}">
          <div class="kpi-label">Siaga Jalan</div>
          <div class="kpi-value">${st.siagaUnits}</div>
          <div class="kpi-meta">Pre-Call T-20</div>
        </div>
        <div class="kpi-card ${st.maxWaitMin >= state.ops.params.agingCapMin ? 'danger' : ''}">
          <div class="kpi-label">Tunggu Terlama</div>
          <div class="kpi-value">${st.maxWaitMin}<span class="text-sm"> mnt</span></div>
          <div class="kpi-meta">Batas ${state.ops.params.agingCapMin} mnt</div>
        </div>
        ${isHrm ? `
          <div class="kpi-card ${st.ditahanUnits > 0 ? 'danger' : ''}">
            <div class="kpi-label">Ditahan SKB</div>
            <div class="kpi-value">${st.ditahanUnits}</div>
            <div class="kpi-meta">Non-Prioritas</div>
          </div>
        ` : ''}
      </div>

      <div class="banner banner-${bz.crossingRisk ? 'warn' : 'info'}" style="margin-bottom:0">
        <div><strong>Catatan Pos ${bz.cardPrefix}:</strong> ${escapeHtml(bz.fieldWarning)}</div>
      </div>
    </section>

    <!-- Form Input 3 Ketukan -->
    <section class="card">
      <div class="card-header">
        <h2 class="card-title">➕ Input Cepat Kedatangan & Kartu ASDP</h2>
        <span class="pill pill-blue">No. Urut Berikutnya: #${state.ops.nextSeq}</span>
      </div>

      <form id="pos-entry-form">
        <!-- Ketukan 1: Jenis Kartu -->
        <div class="field mb-8">
          <label>1. Pilih Jenis Kartu Antrean</label>
          <div class="chip-row">
            ${!isGwd ? `
              <button type="button" class="chip-btn ${ui.selectedCardType === 'HIJAU' ? 'active-green' : ''}" data-action="pick-card-type" data-val="HIJAU">
                🟢 KARTU HIJAU (Prioritas Sembako/BBM)
              </button>
              <button type="button" class="chip-btn ${ui.selectedCardType === 'REGULER' ? 'active' : ''}" data-action="pick-card-type" data-val="REGULER">
                🔵 REGULER (Truk / Umum)
              </button>
            ` : ''}
            <button type="button" class="chip-btn ${ui.selectedCardType === 'PENUMPANG' ? 'active' : ''}" data-action="pick-card-type" data-val="PENUMPANG">
              🚗 PENUMPANG / KENDARAAN KECIL
            </button>
            ${isHrm ? `
              <button type="button" class="chip-btn ${ui.selectedCardType === 'TAHAN' ? 'active-red' : ''}" data-action="pick-card-type" data-val="TAHAN">
                🛑 TAHAN SKB (Non-Prioritas / Kamuflase)
              </button>
            ` : ''}
          </div>
        </div>

        <!-- Ketukan 2: Jumlah Unit Cepat -->
        <div class="field mb-8">
          <label>2. Jumlah Unit (Ketuk Cepat / Batch)</label>
          <div class="chip-row mb-8">
            ${[1, 5, 10, 15, 25].map((n) => `
              <button type="button" class="chip-btn ${ui.selectedUnitQuick === n ? 'active' : ''}" data-action="pick-units" data-val="${n}">+${n} Unit</button>
            `).join('')}
          </div>
          <input type="number" id="inp-units" class="input" min="1" max="500" value="${ui.selectedUnitQuick}" required />
        </div>

        <!-- Ketukan 3: Golongan, Arah & Lintasan SKB -->
        <div class="form-grid mb-8">
          <div class="field">
            <label>3. Golongan Kendaraan (SKB)</label>
            <select id="inp-golongan" class="select">
              ${GOLONGAN_LIST.map((g) => `<option value="${g.code}" ${ui.selectedGolongan === g.code ? 'selected' : ''}>${escapeHtml(g.label)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label>Arah Kedatangan</label>
            <div class="chip-row">
              <button type="button" class="chip-btn ${ui.selectedDirection === 'UTARA' ? 'active' : ''}" data-action="pick-dir" data-val="UTARA">Situbondo (Utara)</button>
              <button type="button" class="chip-btn ${ui.selectedDirection === 'SELATAN' ? 'active' : ''}" data-action="pick-dir" data-val="SELATAN">Jember (Selatan)</button>
            </div>
          </div>
          <div class="field">
            <label>Lintasan Tujuan</label>
            <select id="inp-lintasan" class="select">
              ${LINTASAN_LIST.map((l) => `<option value="${l.id}" ${ui.selectedLintasan === l.id ? 'selected' : ''}>${escapeHtml(l.short)}</option>`).join('')}
            </select>
          </div>
        </div>

        <!-- Banner Panduan SKB Otomatis -->
        <div class="banner banner-${routingAdvice.tone} mb-8">
          <div>
            <strong>Panduan SKB Otomatis:</strong> ${escapeHtml(routingAdvice.message)}
          </div>
          ${routingAdvice.recommendedLintasan !== 'KETAPANG' ? `
            <button type="button" class="btn btn-sm btn-amber" data-action="apply-skb-redirect" data-lintasan="${routingAdvice.recommendedLintasan}">
              ↪ Catat Dialihkan ke ${routingAdvice.recommendedLintasan === 'JANGKAR' ? 'Jangkar' : 'Tanjung Wangi'}
            </button>
          ` : ''}
        </div>

        <!-- Checklist Khusus Pos -->
        <div class="field mb-8">
          <label>${isHrm ? 'Checklist 30 Detik Pos Hermanto (Anti-Kamuflase & ODOL)' : isGwd ? 'Checklist Keselamatan GWD & EV' : 'Verifikasi Cepat Lapangan'}</label>
          <div class="checklist">
            <label class="check-item"><input type="checkbox" id="chk-tiket" checked /> Tiket Ferizy OK (Luar Radius 2,65 km)</label>
            ${!isGwd ? `
              <label class="check-item"><input type="checkbox" id="chk-surat" ${ui.selectedCardType === 'HIJAU' ? 'checked' : ''} /> Surat Muatan / Aplikasi SUMBA</label>
              <label class="check-item"><input type="checkbox" id="chk-odol" ${ui.selectedCardType === 'HIJAU' ? 'checked' : ''} /> Bebas ODOL (Dokumen Kontrak)</label>
            ` : `
              <label class="check-item"><input type="checkbox" id="chk-ev" checked /> Baterai Mobil Listrik (EV) &lt;50%</label>
            `}
            ${isHrm ? `
              <label class="check-item"><input type="checkbox" id="chk-bak" ${ui.selectedCardType === 'HIJAU' ? 'checked' : ''} /> Spot-Check Fisik Bak (Bukan Kamuflase)</label>
            ` : ''}
          </div>
        </div>

        <div class="form-grid mb-8">
          <div class="field">
            <label>Identitas / Nopol Depan (Opsional)</label>
            <input type="text" id="inp-plate" class="input" maxlength="95" placeholder="Contoh: DK 8210 AC (atau kosongkan utk Batch)" />
          </div>
          <div class="field">
            <label>Catatan Petugas (Opsional)</label>
            <input type="text" id="inp-note" class="input" maxlength="280" placeholder="${isHrm ? 'Mis: Muatan beras/BBM atau kamuflase semen' : 'Keterangan singkat lapangan'}" />
          </div>
        </div>

        <button type="submit" class="btn btn-lg btn-block ${ui.selectedCardType === 'TAHAN' ? 'btn-red' : ui.selectedCardType === 'HIJAU' ? 'btn-green' : 'btn-gold'}">
          ${ui.selectedCardType === 'TAHAN' ? '🛑 SIMPAN & TAHAN DI HERMANTO (SKB)' : '✅ SIMPAN & TERBITKAN KARTU ANTREAN GLOBAL'}
        </button>
      </form>
    </section>

    <!-- Rantai Estafet -->
    <section class="card">
      <div class="card-title mb-8">🔗 Rantai Estafet Pergeseran (Koordinasi HT + PWA)</div>
      ${isGwd ? `
        <div class="relay-flow">
          <span class="relay-node current">G: GWD</span> → <span class="relay-node">ASDP Ketapang (Dermaga MB)</span>
          <span class="text-muted text-sm">(Jika penuh/cuaca buruk → cadangan <strong>UPPKB Watudodol</strong>)</span>
        </div>
      ` : `
        <div class="relay-flow">
          ${['HRM', 'SRT', 'PSR', 'BLS'].map((c) => `
            <span class="relay-node ${c === bzCode ? 'current' : ''}">${BUFFER_ZONES[c].cardPrefix}: ${BUFFER_ZONES[c].shortName}</span> →
          `).join('')}
          <span class="relay-node">ASDP Ketapang</span>
        </div>
      `}
    </section>
  `;
}

function renderPosQueueTab(role, state) {
  const bzCode = role.bz;
  const bz = BUFFER_ZONES[bzCode];
  const agingCap = state.ops.params.agingCapMin;
  const now = Date.now();

  const items = state.entries
    .filter((e) => e.bz === bzCode && e.status !== 'BERANGKAT' && e.status !== 'DIALIHKAN')
    .sort((a, b) => {
      if (a.status === 'SIAGA_JALAN' && b.status !== 'SIAGA_JALAN') return -1;
      if (b.status === 'SIAGA_JALAN' && a.status !== 'SIAGA_JALAN') return 1;
      if (a.status === 'DITAHAN' && b.status !== 'DITAHAN') return 1;
      if (b.status === 'DITAHAN' && a.status !== 'DITAHAN') return -1;
      return a.enteredAt - b.enteredAt;
    });

  const nextTargetName = bz.nextBz === 'ASDP' ? 'Pelabuhan ASDP' : BUFFER_ZONES[bz.nextBz].shortName;

  return `
    <section class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">📋 Antrean Aktif di ${escapeHtml(bz.name)}</h2>
          <div class="card-sub">Urutan: Siaga Jalan dulu, lalu FIFO (Aging Cap ≥${agingCap} mnt bertanda merah).</div>
        </div>
        <button class="btn btn-sm btn-gold" data-action="set-tab" data-tab="main">➕ Input Baru</button>
      </div>

      ${items.length === 0 ? `
        <div class="banner banner-success">Tidak ada antrean aktif di ${escapeHtml(bz.shortName)} saat ini.</div>
      ` : `
        <div class="queue-list">
          ${items.map((e) => {
            const waitMin = minutesSince(e.enteredAt, now);
            const overAging = e.status === 'ANTRE' && waitMin >= agingCap;
            const itemClass = [
              'queue-item',
              e.cardType === 'HIJAU' ? 'priority' : '',
              e.status === 'SIAGA_JALAN' ? 'siaga' : '',
              e.status === 'DITAHAN' ? 'ditahan' : '',
              overAging ? 'aging-alert' : ''
            ].join(' ');
            const codeClass = e.cardType === 'HIJAU' ? 'hijau' : e.cardType === 'TAHAN' ? 'tahan' : '';

            return `
              <div class="${itemClass}">
                <div class="queue-head">
                  <div class="flex-gap">
                    <span class="card-code ${codeClass}">${escapeHtml(e.cardCode)}</span>
                    <strong>${e.units} Unit</strong>
                    <span class="pill pill-${e.status === 'SIAGA_JALAN' ? 'amber' : e.status === 'DITAHAN' ? 'red' : overAging ? 'red' : 'blue'}">
                      ${e.status === 'SIAGA_JALAN' ? '🚨 SIAGA JALAN' : e.status === 'DITAHAN' ? '🛑 DITAHAN SKB' : overAging ? `⚠️ >${agingCap} MNT` : 'ANTRE'}
                    </span>
                  </div>
                  <span class="font-mono text-sm"><strong>${formatDuration(waitMin)}</strong> (Masuk ${formatTimeWIB(e.enteredAt)})</span>
                </div>
                <div class="queue-meta">
                  <span>🚛 ${escapeHtml(e.category)} (${escapeHtml(e.golongan || '-')})</span>
                  <span>🔖 ${escapeHtml(e.plateInfo)}</span>
                  <span>🧭 ${escapeHtml(e.lintasan)}</span>
                </div>
                ${e.note ? `<div class="text-sm text-muted">Catatan: ${escapeHtml(e.note)}</div>` : ''}
                <div class="queue-actions">
                  ${e.status !== 'DITAHAN' ? `
                    <button class="btn btn-sm btn-green" data-action="relay-entry" data-id="${e.id}">
                      ➡ ${bz.nextBz === 'ASDP' ? 'Masuk Kapal / ASDP' : `Geser Estafet → ${escapeHtml(nextTargetName)}`}
                    </button>
                    ${e.status === 'ANTRE' ? `
                      <button class="btn btn-sm btn-amber" data-action="set-entry-status" data-id="${e.id}" data-status="SIAGA_JALAN">
                        📣 Siaga Jalan (Pre-Call)
                      </button>
                    ` : `
                      <button class="btn btn-sm btn-outline" data-action="set-entry-status" data-id="${e.id}" data-status="ANTRE">
                        ↩ Kembali Antre
                      </button>
                    `}
                    ${bz.nextBz !== 'ASDP' ? `
                      <button class="btn btn-sm btn-primary" data-action="set-entry-status" data-id="${e.id}" data-status="BERANGKAT">
                        🚢 Langsung Masuk Kapal
                      </button>
                    ` : ''}
                  ` : `
                    <button class="btn btn-sm btn-green" data-action="release-held" data-id="${e.id}">
                      ✅ Bebaskan / Masuk Antrean
                    </button>
                  `}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `}
    </section>
  `;
}

/* ===================== POSKO TERPADU / PIMPINAN VIEW ===================== */

function renderPoskoDashboardTab(state, metrics) {
  const ops = state.ops;
  const activeWarnings = (state.warnings || []).filter((w) => w.status === 'AKTIF');
  const now = Date.now();

  return `
    ${renderPhaseBanner(state)}

    ${activeWarnings.length > 0 ? `
      <div class="banner banner-danger">
        <div>
          <strong>🚨 EARLY WARNING HULU AKTIF (${activeWarnings.length}):</strong>
          ${activeWarnings.map((w) => {
            const rem = Math.max(0, Math.round((w.etaAt - now) / 60000));
            return `<br/>• <strong>${escapeHtml(w.sourceLabel)}</strong>: ±${w.estVehicles} ${escapeHtml(w.vehicleType)} — estimasi tiba <strong>${formatDuration(rem)} lagi</strong>`;
          }).join('')}
        </div>
        <button class="btn btn-sm btn-gold" data-action="set-tab" data-tab="hulu">Kelola Hulu →</button>
      </div>
    ` : ''}

    <!-- 5 KPI Utama -->
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">Total Aktif (5 BZ)</div>
        <div class="kpi-value">${metrics.totalActive}</div>
        <div class="kpi-meta">Dari kapasitas ${metrics.totalCap} unit (${Math.round((metrics.totalActive / Math.max(1, metrics.totalCap)) * 100)}%)</div>
      </div>
      <div class="kpi-card ${metrics.totalSiaga > 0 ? 'warn' : ''}">
        <div class="kpi-label">Siaga Jalan (Pre-Call)</div>
        <div class="kpi-value">${metrics.totalSiaga}</div>
        <div class="kpi-meta">Gelombang T-20 menuju dermaga</div>
      </div>
      <div class="kpi-card success">
        <div class="kpi-label">Sudah Masuk Kapal</div>
        <div class="kpi-value">${metrics.totalDeparted}</div>
        <div class="kpi-meta">Dialihkan lintas lain: ${metrics.totalRedirected}</div>
      </div>
      <div class="kpi-card ${metrics.maxWaitGlobal >= ops.params.agingCapMin ? 'danger' : ''}">
        <div class="kpi-label">Tunggu Terlama</div>
        <div class="kpi-value">${metrics.maxWaitGlobal}<span class="text-sm"> mnt</span></div>
        <div class="kpi-meta">Batas Aging Cap: ${ops.params.agingCapMin} mnt</div>
      </div>
      <div class="kpi-card ${metrics.totalOverAging > 0 ? 'danger' : ''}">
        <div class="kpi-label">Lewat Aging Cap</div>
        <div class="kpi-value">${metrics.totalOverAging}</div>
        <div class="kpi-meta">Unit menunggu ≥${ops.params.agingCapMin} menit</div>
      </div>
    </div>

    <!-- Kontrol Status Pelabuhan, Cuaca Ekstrem & Dermaga ASDP/KSOP -->
    <div class="two-col-desktop">
      <section class="card">
        <div class="card-header">
          <h2 class="card-title">🚦 Kendali Status Pelabuhan & Kontingensi</h2>
          <div class="flex-gap">
            <button class="btn btn-sm btn-green" data-action="open-wa-modal">📲 Laporan WA 1-Klik</button>
            <button class="btn btn-sm btn-outline" data-action="export-csv">📥 CSV/Excel</button>
          </div>
        </div>

        <div class="field mb-8">
          <label>Status Kepadatan Pelabuhan Ketapang</label>
          <div class="chip-row">
            <button class="chip-btn ${ops.portStatus === 'HIJAU' ? 'active-green' : ''}" data-action="set-port-status" data-val="HIJAU">
              🟢 HIJAU<br/><span style="font-size:11px;font-weight:500">Dalam Pelabuhan</span>
            </button>
            <button class="chip-btn ${ops.portStatus === 'KUNING' ? 'active-amber' : ''}" data-action="set-port-status" data-val="KUNING">
              🟡 KUNING<br/><span style="font-size:11px;font-weight:500">Siaga Internal ≥1 km</span>
            </button>
            <button class="chip-btn ${ops.portStatus === 'MERAH' ? 'active-red' : ''}" data-action="set-port-status" data-val="MERAH">
              🔴 MERAH<br/><span style="font-size:11px;font-weight:500">Delaying SKB ≥2 km</span>
            </button>
          </div>
        </div>

        <div class="flex-between mt-8">
          <button class="btn btn-sm ${ops.weatherAlert ? 'btn-red' : 'btn-outline'}" data-action="toggle-weather">
            ⛈️ ${ops.weatherAlert ? 'Matikan Mode Cuaca Ekstrem BMKG' : 'Aktifkan Mode Cuaca Ekstrem BMKG'}
          </button>
          <span class="text-sm text-muted">Armada: <strong>${ops.activeVessels} Kapal</strong> • <strong>${ops.activeDocks} Dermaga</strong> (24 Jam)</span>
        </div>

        ${ops.weatherAlert ? `
          <div class="checklist mt-12">
            <label class="check-item ${ops.weatherChecklist?.closeTicket ? 'checked' : ''}">
              <input type="checkbox" data-action="toggle-weather-step" data-step="closeTicket" ${ops.weatherChecklist?.closeTicket ? 'checked' : ''} />
              1. Tutup sementara tiket Ferizy (ASDP/KSOP)
            </label>
            <label class="check-item ${ops.weatherChecklist?.activateUppkb ? 'checked' : ''}">
              <input type="checkbox" data-action="toggle-weather-step" data-step="activateUppkb" ${ops.weatherChecklist?.activateUppkb ? 'checked' : ''} />
              2. Alihkan limpahan GWD ke UPPKB Watudodol
            </label>
            <label class="check-item ${ops.weatherChecklist?.ringRoad ? 'checked' : ''}">
              <input type="checkbox" data-action="toggle-weather-step" data-step="ringRoad" ${ops.weatherChecklist?.ringRoad ? 'checked' : ''} />
              3. Aktifkan Jalan Lingkar Farly – KP3
            </label>
            <label class="check-item ${ops.weatherChecklist?.timUrai ? 'checked' : ''}">
              <input type="checkbox" data-action="toggle-weather-step" data-step="timUrai" ${ops.weatherChecklist?.timUrai ? 'checked' : ''} />
              4. Kerahkan 12 Tim Urai Watu Dodol – Selogiri
            </label>
          </div>
        ` : ''}
      </section>

      <!-- Sinkronisasi Dermaga ASDP & KSOP -->
      <section class="card">
        <div class="card-header">
          <h2 class="card-title">⚓ Sinkronisasi Dermaga ASDP & KSOP</h2>
          <span class="pill pill-${metrics.dripReleaseNeeded ? 'red' : 'green'}">
            ${metrics.dripReleaseNeeded ? '⚠️ DRIP RELEASE' : '✅ TERKONEKSI'}
          </span>
        </div>

        <div class="banner banner-${metrics.dripReleaseNeeded ? 'danger' : 'success'}">
          <div>
            <strong>Jeda Informasi Dermaga: ${metrics.dockGapMin} Menit</strong> (Batas: ${ops.params.dripReleaseMin} mnt)<br/>
            <span style="font-weight:500">
              ${metrics.dripReleaseNeeded
                ? 'Peringatan! Jeda >15 menit tanpa kabar ASDP/KSOP. Terapkan Pelepasan Bertahap (Drip Release) 10–15 unit/gelombang.'
                : `Terakhir dikonfirmasi ${formatTimeWIB(ops.lastDockConfirmAt)} (${escapeHtml(ops.lastDockConfirmBy || 'ASDP/KSOP')}).`}
            </span>
          </div>
        </div>

        <div class="field mb-8">
          <input type="text" id="dock-note-input" class="input" maxlength="190" placeholder="Info kapal/dermaga (mis: KMP Portlink sandar MB IV)" value="${escapeHtml(ops.lastDockNote || '')}" />
        </div>
        <button class="btn btn-primary btn-block" data-action="confirm-dock">
          ⚓ Konfirmasi Slot Dermaga OK Sekarang
        </button>
      </section>
    </div>

    <!-- Papan Keseimbangan 5 Buffer Zone -->
    <section class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">📊 Papan Keseimbangan Beban 5 Buffer Zone</h2>
          <div class="card-sub">Subtotal Truk (4 BZ): ${metrics.totalTruckActive}/${metrics.totalTruckCap} • GWD (KK): ${metrics.bzStats.GWD.totalActive}/${metrics.bzStats.GWD.cap} • Ditahan SKB: ${metrics.totalDitahan} unit</div>
        </div>
      </div>

      <div class="bz-grid">
        ${BZ_ORDER.map((code) => {
          const bz = BUFFER_ZONES[code];
          const st = metrics.bzStats[code];
          return `
            <div class="bz-card status-${st.tone}">
              <div class="flex-between">
                <div>
                  <strong>${bz.cardPrefix} — ${escapeHtml(bz.shortName)}</strong>
                  <div class="text-sm text-muted">${bz.distance} (${bz.travelMin} mnt) ${bz.crossingRisk ? '• ⚠️ Crossing' : ''}</div>
                </div>
                <span class="pill pill-${st.tone}">${st.occupancyPct}%</span>
              </div>
              <div class="progress-track">
                <div class="progress-fill ${st.tone}" style="width:${Math.min(100, st.occupancyPct)}%"></div>
              </div>
              <div class="flex-between text-sm">
                <span>Antre: <strong>${st.antreUnits}</strong> • Siaga: <strong>${st.siagaUnits}</strong></span>
                <span>Kap: <strong>${st.cap}</strong></span>
              </div>
              <div class="flex-between text-sm">
                <span>Max Tunggu: <strong style="color:${st.maxWaitMin >= ops.params.agingCapMin ? 'var(--red)' : 'inherit'}">${st.maxWaitMin} mnt</strong></span>
                <span class="pill pill-${st.tone}" style="font-size:10.5px">${escapeHtml(st.statusCode === 'AGING_CAP' ? 'AGING CAP!' : st.statusCode)}</span>
              </div>
              <div class="text-sm text-muted">${escapeHtml(st.recommendation)}</div>
              <div class="flex-gap mt-8">
                <button class="btn btn-sm btn-gold" style="flex:1" data-action="quick-precall-bz" data-bz="${code}">📣 Pre-Call T-20</button>
                <button class="btn btn-sm btn-outline" data-action="inspect-bz" data-bz="${code}">Detail</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </section>
  `;
}

function renderDispatchTab(state, metrics) {
  const agingCap = state.ops.params.agingCapMin;
  return `
    <section class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">📣 Daftar Prioritas Panggil Global (Aging Cap → Kartu Hijau → FIFO)</h2>
          <div class="card-sub">Otomatis mengurutkan antrean dari 5 kantung parkir agar tidak ada kantong jauh (Hermanto/Sritanjung) yang mengendap >${agingCap} menit.</div>
        </div>
        <span class="pill pill-blue">Rasio Sembako Gelombang: ${metrics.sembakoRatioPct}% (Target ${state.ops.params.sembakoQuotaPct}%)</span>
      </div>

      ${metrics.dispatchQueue.length === 0 ? `
        <div class="banner banner-success">Tidak ada antrean berstatus ANTRE saat ini.</div>
      ` : `
        <div class="queue-list">
          ${metrics.dispatchQueue.map((e) => {
            const bz = BUFFER_ZONES[e.bz];
            const codeClass = e.cardType === 'HIJAU' ? 'hijau' : '';
            return `
              <div class="queue-item ${e.cardType === 'HIJAU' ? 'priority' : ''} ${e.isOverAging ? 'aging-alert' : ''}">
                <div class="queue-head">
                  <div class="flex-gap">
                    <span class="card-code ${codeClass}">${escapeHtml(e.cardCode)}</span>
                    <strong>${escapeHtml(bz.shortName)}</strong>
                    <span>• <strong>${e.units} Unit</strong></span>
                    ${e.cardType === 'HIJAU' ? `<span class="pill pill-green">KARTU HIJAU</span>` : ''}
                    ${e.isOverAging ? `<span class="pill pill-red">⚠️ AGING CAP (${e.waitMin} mnt)</span>` : ''}
                  </div>
                  <span class="font-mono text-sm"><strong>${formatDuration(e.waitMin)}</strong></span>
                </div>
                <div class="queue-meta">
                  <span>${escapeHtml(e.category)} (${escapeHtml(e.golongan || '-')})</span>
                  <span>${escapeHtml(e.plateInfo)}</span>
                  <span>Tujuan Estafet: <strong>${escapeHtml(bz.nextLabel)}</strong></span>
                </div>
                <div class="queue-actions">
                  <button class="btn btn-sm btn-gold" data-action="dispatch-precall" data-id="${e.id}">
                    📣 Kirim Pre-Call T-20 (Siaga Jalan)
                  </button>
                  <button class="btn btn-sm btn-green" data-action="relay-entry" data-id="${e.id}">
                    ➡ ${bz.nextBz === 'ASDP' ? 'Masuk Kapal' : `Geser ke ${BUFFER_ZONES[bz.nextBz].shortName}`}
                  </button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `}
    </section>

    <section class="card">
      <div class="card-header">
        <h2 class="card-title">🚢 Log Gelombang Panggil Dermaga & Estafet</h2>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Gelombang</th>
              <th>Asal → Tujuan</th>
              <th>Unit (Reg/Prio)</th>
              <th>Kapal / Slot</th>
              <th>Jam Pre-Call</th>
              <th>Status</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            ${(state.waves || []).length === 0 ? `<tr><td colspan="7" class="text-muted">Belum ada gelombang tercatat.</td></tr>` : (state.waves || []).map((w) => `
              <tr>
                <td><strong>${escapeHtml(w.waveCode)}</strong></td>
                <td>${escapeHtml(w.fromBz)} → ${escapeHtml(w.toTarget)}</td>
                <td><strong>${w.totalUnits}</strong> (${w.regularUnits}/${w.priorityUnits})</td>
                <td>${escapeHtml(w.shipInfo)}</td>
                <td>${formatTimeWIB(w.preCallAt)}</td>
                <td><span class="pill pill-${w.status === 'SELESAI' ? 'green' : w.status === 'SIAGA_JALAN' ? 'amber' : 'blue'}">${escapeHtml(w.status)}</span></td>
                <td>
                  ${w.status !== 'SELESAI' ? `<button class="btn btn-sm btn-green" data-action="finish-wave" data-id="${w.id}">✓ Selesai</button>` : '—'}
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </section>
  `;
}

function renderHuluAndLintasanTab(state, metrics) {
  const now = Date.now();
  const warnings = state.warnings || [];
  return `
    <div class="two-col-desktop">
      <!-- Early Warning Hulu 2-3 Jam -->
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">📡 Early Warning Hulu (Jeda 2–3 Jam)</h2>
            <div class="card-sub">Koordinasi Polres Situbondo, Probolinggo/Tol Besuki, Jember, & UPPKB Kalibaru Manis (Strategi FGD Q18).</div>
          </div>
        </div>

        <form id="early-warning-form" class="mb-8">
          <div class="form-grid mb-8">
            <div class="field">
              <label>Sumber Pantauan Hulu</label>
              <select id="ew-source" class="select">
                ${EARLY_WARNING_SOURCES.map((s) => `<option value="${s.id}">${escapeHtml(s.label)}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label>Perkiraan Jumlah Kendaraan</label>
              <input type="number" id="ew-units" class="input" min="1" max="2000" value="35" required />
            </div>
            <div class="field">
              <label>Estimasi Tiba di Ketapang (Menit)</label>
              <input type="number" id="ew-eta" class="input" min="30" max="360" value="140" required />
            </div>
            <div class="field">
              <label>Jenis Konvoi</label>
              <input type="text" id="ew-type" class="input" maxlength="55" value="Konvoi Truk Logistik & Bus" />
            </div>
          </div>
          <div class="field mb-8">
            <input type="text" id="ew-note" class="input" maxlength="280" placeholder="Catatan koordinasi (mis: keluar Tol Besuki padat, kosongkan Bulusan)" />
          </div>
          <button type="submit" class="btn btn-red btn-block">🚨 Kirim Early Warning ke Posko Ketapang</button>
        </form>

        <div class="queue-list">
          ${warnings.length === 0 ? `<div class="text-sm text-muted">Belum ada laporan Early Warning Hulu.</div>` : warnings.map((w) => {
            const rem = Math.max(0, Math.round((w.etaAt - now) / 60000));
            return `
              <div class="queue-item ${w.status === 'AKTIF' ? 'aging-alert' : ''}">
                <div class="queue-head">
                  <strong>${escapeHtml(w.sourceLabel)}</strong>
                  <span class="pill pill-${w.status === 'AKTIF' ? 'red' : 'green'}">${w.status === 'AKTIF' ? `ETA ${formatDuration(rem)}` : w.status}</span>
                </div>
                <div class="queue-meta">
                  <span>🚛 ±${w.estVehicles} unit (${escapeHtml(w.vehicleType)})</span>
                  <span>⏱ Lapor ${formatTimeWIB(w.reportedAt)}</span>
                </div>
                ${w.note ? `<div class="text-sm text-muted">${escapeHtml(w.note)}</div>` : ''}
                ${w.status === 'AKTIF' ? `
                  <div class="queue-actions">
                    <button class="btn btn-sm btn-green" data-action="finish-ew" data-id="${w.id}">✓ Gelombang Sudah Tiba / Tertangani</button>
                  </div>
                ` : ''}
              </div>
            `;
          }).join('')}
        </div>
      </section>

      <!-- 3 Lintasan Jawa - Bali + Lombok -->
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">🗺️ Distribusi 3 Lintasan Jawa–Bali (SKB Final)</h2>
            <div class="card-sub">Pembagian truk Gol. Vb & VIb berdasarkan <strong>arah kedatangan</strong> sesuai SKB 24 Nov 2026.</div>
          </div>
        </div>

        <div class="queue-list">
          ${LINTASAN_LIST.map((l) => `
            <div class="queue-item">
              <div class="flex-between">
                <strong>${escapeHtml(l.name)}</strong>
                <span class="pill pill-blue">${metrics.lintasanTotals[l.id] || 0} Unit Terdata</span>
              </div>
              <div class="text-sm text-muted">${escapeHtml(l.detail)}</div>
            </div>
          `).join('')}
        </div>

        <div class="banner banner-warn mt-12">
          <div>
            <strong>Batas Pengalihan Truk Vb/VIb:</strong><br/>
            • Arah Jember → Tanjung Wangi berakhir <strong>30 Des 2026 (12.00 WIB)</strong><br/>
            • Arah Situbondo → Jangkar berakhir <strong>31 Des 2026 (12.00 WIB)</strong><br/>
            • Mulai 31 Des siang – 5 Jan: siapkan lonjakan balik ke Ketapang & skema <strong>Tiket Cross Boarding</strong>!
          </div>
        </div>
      </section>
    </div>
  `;
}

/* ===================== SHARED SOP, CCTV & TIM URAI ===================== */

function renderSopAndCctvTab() {
  return `
    <div class="two-col-desktop">
      <section class="card">
        <div class="card-header">
          <h2 class="card-title">📹 Akses Cepat CCTV, SUMBA & Darurat</h2>
        </div>
        <div class="flex-gap mb-8">
          <a href="https://live.banyuwangikab.go.id" target="_blank" rel="noopener" class="btn btn-primary" style="flex:1">📹 Live CCTV Banyuwangi</a>
          <a href="https://emanifest-hubdat.kemenhub.go.id" target="_blank" rel="noopener" class="btn btn-gold" style="flex:1">📄 Cek e-Manifest SUMBA</a>
        </div>
        <div class="queue-list">
          ${EMERGENCY_CONTACTS.map((c) => `
            <a href="${c.href}" target="${c.href.startsWith('http') ? '_blank' : '_self'}" rel="noopener" class="queue-item" style="flex-direction:row;align-items:center;justify-content:space-between">
              <strong>${escapeHtml(c.label)}</strong>
              <span class="pill pill-green">${escapeHtml(c.number)}</span>
            </a>
          `).join('')}
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <h2 class="card-title">📖 Pedoman Cepat SKB 24 Nov 2026 di Lapangan</h2>
        </div>
        <div class="queue-list text-sm">
          <div class="queue-item">
            <strong>1. Jadwal Resmi:</strong> Proyek jalan stop <strong>15 Des–5 Jan</strong> • Pembatasan truk <strong>18 Des (00.00)–5 Jan (24.00)</strong> • Penyeberangan <strong>18 Des (15.00)–5 Jan</strong> • Ops Terpusat Raksha Kasih <strong>23 Des–3 Jan</strong>.
          </div>
          <div class="queue-item">
            <strong>2. Geofencing & Delaying System:</strong> Larangan beli tiket online radius <strong>2,65 km</strong> (acuan Terminal Sritanjung). <em>Early warning</em> internal saat antrean <strong>1 km</strong>; <em>delaying system</em> resmi SKB saat antrean <strong>2 km</strong>.
          </div>
          <div class="queue-item">
            <strong>3. Aturan Mobil Listrik (EV) di Kapal:</strong> Daya baterai WAJIB <strong>&lt;50%</strong> dan kondisi fisik aman. Jika &gt;50%, arahkan humanis ke area istirahat & bantu <em>reschedule</em> tiket ASDP.
          </div>
          <div class="queue-item">
            <strong>4. Jalur Lingkar & Batas Tinggi:</strong> Arus umum Banyuwangi–Surabaya (PP) lewat Jalan Lingkar (Simp. 3 Farly ↔ Simp. 3 KP3). <strong>DILARANG kendaraan tinggi &gt;4 meter masuk Jalur Lingkar Farly</strong> (perlintasan rel KA).
          </div>
          <div class="queue-item">
            <strong>5. Alih Fungsi UPPKB jadi Rest Area (18 Des–5 Jan):</strong> <strong>UPPKB Watudodol</strong> (utara / cadangan GWD) & <strong>UPPKB Kalibaru Manis</strong> (selatan).
          </div>
          <div class="queue-item">
            <strong>6. Barang Pengecualian (Boleh Melintas dgn Surat Muatan/SUMBA + Bebas ODOL):</strong><br/>
            <span class="text-muted">${EXEMPT_GOODS_15.join(' • ')}</span>
          </div>
        </div>
      </section>
    </div>
  `;
}

function renderTimUraiTab(state, metrics) {
  return `
    ${renderPhaseBanner(state)}
    <section class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">🏍️ Pusat Tugas Tim Urai (12 Personel Mobile)</h2>
          <div class="card-sub">Patroli koridor ASDP Ketapang, Tanjung Wangi, Watu Dodol–Selogiri, dan titik crossing kanan jalan.</div>
        </div>
        <a href="https://live.banyuwangikab.go.id" target="_blank" rel="noopener" class="btn btn-sm btn-primary">📹 Buka CCTV</a>
      </div>

      <div class="queue-list text-sm mb-8">
        <div class="queue-item priority">
          <strong>Titik Rawan Crossing (Malam & Padat):</strong> Pintu masuk/keluar <strong>Pos H (Hermanto)</strong> & <strong>Pos S (Sritanjung)</strong> berada di kanan jalan arah Surabaya — hentikan arus dua arah bergantian saat konvoi 10–15 truk keluar/masuk.
        </div>
        <div class="queue-item">
          <strong>Cegah Ngeblong & Parkir Liar:</strong> Amankan bahu jalan Watu Dodol–Selogiri saat GWD padat; cegah truk habis kuota Ferizy parkir di bahu jalan nasional.
        </div>
        <div class="queue-item">
          <strong>Pengawalan Darurat & Batas Tinggi:</strong> Kawal ambulans/damkar di jalur padat; pastikan kendaraan tinggi <strong>&gt;4 m</strong> tidak masuk Jalur Lingkar Farly.
        </div>
      </div>

      <div class="bz-grid">
        ${BZ_ORDER.map((c) => {
          const bz = BUFFER_ZONES[c];
          const st = metrics.bzStats[c];
          return `
            <div class="bz-card status-${st.tone}">
              <div class="flex-between">
                <strong>${bz.cardPrefix} — ${escapeHtml(bz.shortName)}</strong>
                <span class="pill pill-${st.tone}">${st.totalActive}/${st.cap} (${st.occupancyPct}%)</span>
              </div>
              <div class="text-sm text-muted">Max Tunggu: ${st.maxWaitMin} mnt • ${escapeHtml(st.statusLabel)}</div>
            </div>
          `;
        }).join('')}
      </div>
    </section>

    ${renderHuluAndLintasanTab(state, metrics)}
  `;
}

/* ===================== ADMIN & FIREBASE SETUP TAB ===================== */

function renderAdminTab(state, status) {
  const p = state.ops.params;
  const savedCfg = store.getSavedFirebaseConfig();

  return `
    <div class="two-col-desktop">
      <section class="card">
        <div class="card-header">
          <h2 class="card-title">⚙️ Parameter Operasional & Kapasitas 5 BZ</h2>
        </div>
        <form id="params-form">
          <div class="form-grid mb-8">
            <div class="field">
              <label>Batas Aging Cap (Menit)</label>
              <input type="number" id="p-aging" class="input" min="30" max="720" value="${p.agingCapMin}" />
            </div>
            <div class="field">
              <label>Ambang Padat (%)</label>
              <input type="number" id="p-full" class="input" min="50" max="100" value="${p.fullThresholdPct}" />
            </div>
            <div class="field">
              <label>Ambang Waspada (%)</label>
              <input type="number" id="p-warn" class="input" min="30" max="95" value="${p.warnThresholdPct}" />
            </div>
            <div class="field">
              <label>Jeda Drip Release (Menit)</label>
              <input type="number" id="p-drip" class="input" min="5" max="120" value="${p.dripReleaseMin}" />
            </div>
            <div class="field">
              <label>Kapal Beroperasi</label>
              <input type="number" id="p-vessels" class="input" min="0" max="100" value="${state.ops.activeVessels}" />
            </div>
            <div class="field">
              <label>Dermaga Aktif</label>
              <input type="number" id="p-docks" class="input" min="0" max="20" value="${state.ops.activeDocks}" />
            </div>
          </div>

          <div class="field mb-8">
            <label>Kapasitas Target 5 Buffer Zone (Bisa diselaraskan sesuai kondisi lapangan)</label>
            <div class="form-grid">
              <div class="field"><label>BLS — Bulusan (350 / 450)</label><input type="number" id="cap-BLS" class="input" min="10" max="2000" value="${p.capacities.BLS}" /></div>
              <div class="field"><label>PSR — Pusri (227 / 250)</label><input type="number" id="cap-PSR" class="input" min="10" max="2000" value="${p.capacities.PSR}" /></div>
              <div class="field"><label>SRT — Sritanjung (60 / 200)</label><input type="number" id="cap-SRT" class="input" min="10" max="2000" value="${p.capacities.SRT}" /></div>
              <div class="field"><label>HRM — Hermanto (375)</label><input type="number" id="cap-HRM" class="input" min="10" max="2000" value="${p.capacities.HRM}" /></div>
              <div class="field"><label>GWD — Kend. Kecil (150)</label><input type="number" id="cap-GWD" class="input" min="10" max="2000" value="${p.capacities.GWD}" /></div>
            </div>
          </div>

          <button type="submit" class="btn btn-primary btn-block">💾 Simpan Parameter Operasional</button>
        </form>
      </section>

      <section class="card">
        <div class="card-header">
          <h2 class="card-title">☁️ Koneksi Firebase Real-Time (Gratis Spark Plan)</h2>
          <span class="pill pill-${status.mode === 'FIREBASE' ? 'green' : 'amber'}">${status.mode === 'FIREBASE' ? 'TERHUBUNG CLOUD' : 'MODE LOKAL'}</span>
        </div>

        <p class="text-sm text-muted">
          Tempel objek JSON <code>firebaseConfig</code> dari Firebase Console (aktifkan <strong>Authentication → Anonymous</strong> & <strong>Cloud Firestore</strong>) agar semua HP di 5 kantung parkir & TV Posko sinkron &lt;1 detik dan tahan offline.
        </p>

        <form id="firebase-config-form">
          <div class="field mb-8">
            <label>Firebase Config JSON</label>
            <textarea id="fb-config-json" class="textarea font-mono" style="min-height:130px;font-size:12px" placeholder='{"apiKey":"...","authDomain":"...","projectId":"...","appId":"..."}'>${savedCfg ? escapeHtml(JSON.stringify(savedCfg, null, 2)) : ''}</textarea>
          </div>
          <div class="flex-gap">
            <button type="submit" class="btn btn-green" style="flex:1">🔌 Hubungkan Firebase</button>
            ${savedCfg ? `<button type="button" class="btn btn-outline" data-action="disconnect-fb">Putuskan (Kembali Lokal)</button>` : ''}
          </div>
        </form>

        ${status.mode === 'LOCAL' ? `
          <hr style="border:none;border-top:1px solid var(--border);margin:14px 0" />
          <div class="card-title mb-8">🧪 Data Uji Coba Lokal</div>
          <div class="flex-gap">
            <button class="btn btn-sm btn-outline" data-action="reset-demo-seed">🔄 Muat Ulang Data Simulasi</button>
            <button class="btn btn-sm btn-red" data-action="reset-demo-empty">🧹 Kosongkan Data (Siap Hari-H)</button>
          </div>
        ` : ''}
      </section>
    </div>
  `;
}

/* ===================== BOTTOM NAVIGATION ===================== */

function renderBottomNav(role, state, metrics) {
  if (!role) return '';
  let tabs = [];
  if (role.isPosko) {
    tabs = [
      { id: 'main', ico: '📊', label: 'Dashboard' },
      { id: 'dispatch', ico: '📣', label: `Dispatch (${metrics.dispatchQueue.length})` },
      { id: 'hulu', ico: '📡', label: 'Hulu & Lintasan' },
      { id: 'sop', ico: '📹', label: 'SOP & CCTV' },
      { id: 'admin', ico: '⚙️', label: 'Admin' }
    ];
  } else if (role.isTimUrai) {
    tabs = [
      { id: 'main', ico: '🏍️', label: 'Tim Urai & Hulu' },
      { id: 'sop', ico: '📹', label: 'SOP & CCTV' }
    ];
  } else {
    const posCount = state.entries.filter((e) => e.bz === role.bz && (e.status === 'ANTRE' || e.status === 'SIAGA_JALAN')).length;
    tabs = [
      { id: 'main', ico: '➕', label: `Input Pos ${BUFFER_ZONES[role.bz].cardPrefix}` },
      { id: 'queue', ico: '📋', label: `Antrean (${posCount})` },
      { id: 'overview', ico: '📊', label: '5 Buffer Zone' },
      { id: 'sop', ico: '📹', label: 'SOP & CCTV' }
    ];
  }

  return `
    <nav class="bottom-nav" aria-label="Navigasi Utama">
      ${tabs.map((t) => `
        <button class="nav-tab ${ui.tab === t.id ? 'active' : ''}" data-action="set-tab" data-tab="${t.id}">
          <span class="nav-ico">${t.ico}</span>
          <span>${escapeHtml(t.label)}</span>
        </button>
      `).join('')}
    </nav>
  `;
}

/* ===================== MAIN RENDER LOOP ===================== */

function render() {
  const root = document.getElementById('app');
  if (!root) return;

  const state = store.state;
  const status = store.getStatus();
  const metrics = computeMetrics(state);
  const role = getCurrentRole();

  // Audio beep if new Pre-Call arrives for current field pos
  if (role && role.bz) {
    const siagaCount = state.entries.filter((e) => e.bz === role.bz && e.status === 'SIAGA_JALAN').length;
    if (siagaCount > ui.lastPreCallCount) {
      playAlertBeep('danger');
      showToast(`🚨 PRE-CALL T-20 BARU untuk Pos ${BUFFER_ZONES[role.bz].shortName}!`, 'danger');
    }
    ui.lastPreCallCount = siagaCount;
  }

  if (!role) {
    root.innerHTML = renderRoleSelection(state, metrics, status);
    return;
  }

  let bodyHtml = '';
  if (role.isPosko) {
    if (ui.tab === 'dispatch') bodyHtml = renderDispatchTab(state, metrics);
    else if (ui.tab === 'hulu') bodyHtml = renderHuluAndLintasanTab(state, metrics);
    else if (ui.tab === 'sop') bodyHtml = renderSopAndCctvTab();
    else if (ui.tab === 'admin') bodyHtml = renderAdminTab(state, status);
    else bodyHtml = renderPoskoDashboardTab(state, metrics);
  } else if (role.isTimUrai) {
    if (ui.tab === 'sop') bodyHtml = renderSopAndCctvTab();
    else bodyHtml = renderTimUraiTab(state, metrics);
  } else {
    if (ui.tab === 'queue') bodyHtml = renderPosQueueTab(role, state);
    else if (ui.tab === 'overview') bodyHtml = renderPoskoDashboardTab(state, metrics);
    else if (ui.tab === 'sop') bodyHtml = renderSopAndCctvTab();
    else bodyHtml = renderPosInputTab(role, state, metrics);
  }

  root.innerHTML = `
    ${renderTopbar(role, status)}
    <main class="main-content">${bodyHtml}</main>
    ${renderBottomNav(role, state, metrics)}
  `;
}

/* ===================== INTERACTION HANDLERS ===================== */

function promptRolePin(role) {
  openModal(`Masuk ${role.name}`, `
    <p class="text-sm text-muted">Masukkan PIN 4 digit petugas untuk mencegah salah pilih kantung parkir.</p>
    <div class="banner banner-info mb-8">
      <div>PIN Default Pos ini: <strong class="font-mono">${role.defaultPin}</strong> (bisa diubah saat operasional resmi).</div>
    </div>
    <form id="pin-form" data-role="${role.id}">
      <input type="password" inputmode="numeric" maxlength="4" id="pin-code-input" class="input pin-input mb-8" placeholder="••••" value="${role.defaultPin}" required autofocus />
      <button type="submit" class="btn btn-lg btn-gold btn-block">🔓 Masuk ke ${escapeHtml(role.short)}</button>
    </form>
  `);
}

function openWaReportModal() {
  const metrics = computeMetrics(store.state);
  const text = generateWaReport(store.state, metrics);
  const waUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
  openModal('Laporan WhatsApp 1-Klik', `
    <div class="wa-preview mb-8" id="wa-report-text">${escapeHtml(text)}</div>
    <div class="flex-gap">
      <button class="btn btn-gold" style="flex:1" data-action="copy-wa-text">📋 Salin Teks Laporan</button>
      <a href="${waUrl}" target="_blank" rel="noopener" class="btn btn-green" style="flex:1">💬 Buka WhatsApp</a>
    </div>
  `);
}

function openInspectBzModal(bzCode) {
  const bz = BUFFER_ZONES[bzCode];
  const entries = store.state.entries.filter((e) => e.bz === bzCode && e.status !== 'BERANGKAT' && e.status !== 'DIALIHKAN');
  openModal(`Detail ${bz.cardPrefix} — ${bz.name}`, `
    <p class="text-sm text-muted mb-8">${escapeHtml(bz.purpose)} • ${escapeHtml(bz.personnel)} • ${escapeHtml(bz.roadSide)}</p>
    ${entries.length === 0 ? `<div class="banner banner-success">Kantong parkir ini kosong/lancar.</div>` : `
      <div class="queue-list">
        ${entries.map((e) => `
          <div class="queue-item">
            <div class="flex-between">
              <span class="card-code ${e.cardType === 'HIJAU' ? 'hijau' : ''}">${escapeHtml(e.cardCode)}</span>
              <strong>${e.units} Unit • ${formatDuration(minutesSince(e.enteredAt))}</strong>
            </div>
            <div class="text-sm text-muted">${escapeHtml(e.category)} • ${escapeHtml(e.plateInfo)} • Status: <strong>${e.status}</strong></div>
          </div>
        `).join('')}
      </div>
    `}
  `);
}

document.addEventListener('click', async (ev) => {
  const btn = ev.target.closest('[data-action]');
  if (!btn) return;
  const action = btn.dataset.action;

  try {
    if (action === 'close-modal') {
      closeModal();
      return;
    }

    if (action === 'toggle-theme') {
      applyTheme(ui.theme === 'dark' ? 'light' : 'dark');
      render();
      return;
    }

    if (action === 'install-pwa' && ui.deferredInstallPrompt) {
      ui.deferredInstallPrompt.prompt();
      const choice = await ui.deferredInstallPrompt.userChoice;
      if (choice.outcome === 'accepted') showToast('✅ Aplikasi Pantau Raksha Kasih \'26 terpasang di HP!', 'success');
      ui.deferredInstallPrompt = null;
      render();
      return;
    }

    if (action === 'select-role') {
      const role = ROLES.find((r) => r.id === btn.dataset.role);
      if (role) promptRolePin(role);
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

    if (action === 'pick-card-type') {
      ui.selectedCardType = btn.dataset.val;
      render();
      return;
    }

    if (action === 'pick-units') {
      ui.selectedUnitQuick = Number(btn.dataset.val);
      const inp = document.getElementById('inp-units');
      if (inp) inp.value = String(ui.selectedUnitQuick);
      render();
      return;
    }

    if (action === 'pick-dir') {
      ui.selectedDirection = btn.dataset.val;
      const advice = getSkbRoutingAdvice(ui.selectedGolongan || 'Gol. VII', ui.selectedDirection);
      ui.selectedLintasan = advice.recommendedLintasan;
      render();
      return;
    }

    if (action === 'apply-skb-redirect') {
      const role = getCurrentRole();
      const targetLintasan = btn.dataset.lintasan;
      const units = Number(document.getElementById('inp-units')?.value || ui.selectedUnitQuick || 1);
      const plateInfo = document.getElementById('inp-plate')?.value.trim() || `Batch ${units} Unit (Dialihkan SKB)`;
      const res = await store.addQueueEntry({
        bz: role.bz,
        cardType: 'REGULER',
        category: `Dialihkan SKB (${ui.selectedGolongan})`,
        golongan: ui.selectedGolongan || 'Gol. Vb',
        direction: ui.selectedDirection,
        lintasan: targetLintasan,
        plateInfo,
        units,
        status: 'DIALIHKAN',
        note: `Pengalihan otomatis sesuai SKB 24 Nov 2026 ke ${targetLintasan}`,
        skbChecks: { tiketFerizy: true }
      }, role.short);
      playAlertBeep('info');
      showToast(`↪ Tercatat dialihkan ke ${targetLintasan} (${res.cardCode}, ${units} unit)`, 'success');
      return;
    }

    if (action === 'relay-entry') {
      const entry = store.state.entries.find((e) => e.id === btn.dataset.id);
      const role = getCurrentRole();
      if (!entry) return;
      const nextBz = await store.relayEntryToNextBz(entry, role?.short || 'POSKO');
      playAlertBeep('info');
      showToast(
        nextBz === 'ASDP'
          ? `🚢 ${entry.cardCode} (${entry.units} unit) selesai masuk Pelabuhan ASDP Ketapang!`
          : `➡ ${entry.cardCode} (${entry.units} unit) berhasil digeser estafet ke ${BUFFER_ZONES[nextBz].shortName}!`,
        'success'
      );
      return;
    }

    if (action === 'set-entry-status') {
      const statusVal = btn.dataset.status;
      const patch = { status: statusVal };
      if (statusVal === 'BERANGKAT') patch.departedAt = Date.now();
      await store.updateQueueEntry(btn.dataset.id, patch);
      showToast(`Status diperbarui menjadi ${statusVal.replace('_', ' ')}`, 'success');
      return;
    }

    if (action === 'release-held') {
      await store.updateQueueEntry(btn.dataset.id, { status: 'ANTRE', cardType: 'REGULER' });
      showToast('✅ Kendaraan dibebaskan masuk antrean reguler.', 'success');
      return;
    }

    if (action === 'set-port-status') {
      const role = getCurrentRole();
      await store.updateOpsState({ portStatus: btn.dataset.val }, role?.short || 'POSKO');
      showToast(`Status Pelabuhan diubah menjadi ${btn.dataset.val}`, btn.dataset.val === 'MERAH' ? 'danger' : 'success');
      return;
    }

    if (action === 'toggle-weather') {
      const role = getCurrentRole();
      const next = !store.state.ops.weatherAlert;
      await store.updateOpsState({ weatherAlert: next }, role?.short || 'POSKO');
      if (next) playAlertBeep('danger');
      showToast(next ? '⛈️ Mode Cuaca Ekstrem BMKG DIAKTIFKAN!' : 'Mode Cuaca Ekstrem dinonaktifkan.', next ? 'danger' : 'info');
      return;
    }

    if (action === 'confirm-dock') {
      const role = getCurrentRole();
      const note = document.getElementById('dock-note-input')?.value.trim() || 'Konfirmasi slot dermaga ASDP/KSOP OK';
      await store.updateOpsState({
        lastDockConfirmAt: Date.now(),
        lastDockConfirmBy: role?.name || 'Posko Terpadu',
        lastDockNote: note
      }, role?.short || 'POSKO');
      showToast('⚓ Slot dermaga dikonfirmasi! Timer Drip Release direset ke 0 menit.', 'success');
      return;
    }

    if (action === 'quick-precall-bz') {
      const bzCode = btn.dataset.bz;
      const metrics = computeMetrics(store.state);
      const candidate = metrics.dispatchQueue.find((e) => e.bz === bzCode);
      if (!candidate) {
        showToast(`Tidak ada antrean ANTRE di ${BUFFER_ZONES[bzCode].shortName}.`, 'info');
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

    if (action === 'finish-wave') {
      await store.updateWaveStatus(btn.dataset.id, 'SELESAI');
      showToast('✅ Gelombang ditandai SELESAI.', 'success');
      return;
    }

    if (action === 'finish-ew') {
      await store.updateEarlyWarningStatus(btn.dataset.id, 'SELESAI');
      showToast('✅ Early Warning Hulu ditandai selesai.', 'success');
      return;
    }

    if (action === 'open-wa-modal') {
      openWaReportModal();
      return;
    }

    if (action === 'copy-wa-text') {
      const txt = document.getElementById('wa-report-text')?.textContent || '';
      await navigator.clipboard.writeText(txt);
      showToast('📋 Laporan WA berhasil disalin! Siap ditempel ke grup Posko.', 'success');
      return;
    }

    if (action === 'export-csv') {
      exportEntriesToCsv(store.state.entries);
      showToast('📥 File CSV (Excel) berhasil diunduh.', 'success');
      return;
    }

    if (action === 'inspect-bz') {
      openInspectBzModal(btn.dataset.bz);
      return;
    }

    if (action === 'disconnect-fb') {
      store.saveFirebaseConfig(null);
      showToast('Konfigurasi Firebase dihapus. Memuat ulang dalam Mode Lokal...', 'info');
      setTimeout(() => location.reload(), 700);
      return;
    }

    if (action === 'reset-demo-seed') {
      await store.resetLocalDemo(false);
      showToast('🔄 Data simulasi lokal dimuat ulang.', 'success');
      return;
    }

    if (action === 'reset-demo-empty') {
      await store.resetLocalDemo(true);
      showToast('🧹 Semua data uji coba dikosongkan. Siap operasi Hari-H!', 'success');
      return;
    }
  } catch (err) {
    console.error(err);
    showToast(`Terjadi kendala: ${err.message || err}`, 'danger');
  }
});

document.addEventListener('change', async (ev) => {
  const el = ev.target;
  if (el.id === 'inp-golongan') {
    ui.selectedGolongan = el.value;
    const advice = getSkbRoutingAdvice(ui.selectedGolongan, ui.selectedDirection);
    ui.selectedLintasan = advice.recommendedLintasan;
    render();
    return;
  }
  if (el.id === 'inp-lintasan') {
    ui.selectedLintasan = el.value;
    return;
  }
  if (el.id === 'ew-source') {
    const src = EARLY_WARNING_SOURCES.find((s) => s.id === el.value);
    const etaInp = document.getElementById('ew-eta');
    if (src && etaInp) etaInp.value = String(src.defaultEta);
    return;
  }
  if (el.dataset.action === 'toggle-weather-step') {
    const step = el.dataset.step;
    const nextChecklist = { ...(store.state.ops.weatherChecklist || {}), [step]: el.checked };
    await store.updateOpsState({ weatherChecklist: nextChecklist }, getCurrentRole()?.short || 'POSKO');
  }
});

document.addEventListener('submit', async (ev) => {
  const form = ev.target;
  ev.preventDefault();

  try {
    if (form.id === 'pin-form') {
      const role = ROLES.find((r) => r.id === form.dataset.role);
      const pinVal = document.getElementById('pin-code-input')?.value.trim();
      if (!role || pinVal !== role.defaultPin) {
        showToast('PIN tidak sesuai! Cek PIN default yang tertera.', 'danger');
        return;
      }
      ui.roleId = role.id;
      ui.tab = 'main';
      ui.lastPreCallCount = 0;
      localStorage.setItem(ROLE_STORAGE_KEY, role.id);
      resetPosFormDefaults(role);
      closeModal();
      render();
      showToast(`✅ Masuk sebagai ${role.name}`, 'success');
      return;
    }

    if (form.id === 'pos-entry-form') {
      const role = getCurrentRole();
      const bzCode = role.bz;
      const units = Math.max(1, Math.min(500, Number(document.getElementById('inp-units')?.value || 1)));
      const golongan = document.getElementById('inp-golongan')?.value || 'Gol. VII';
      const lintasan = document.getElementById('inp-lintasan')?.value || 'KETAPANG';
      const plateInfo = document.getElementById('inp-plate')?.value.trim() || `Batch ${units} Unit`;
      const note = document.getElementById('inp-note')?.value.trim() || '';

      const cardType = ui.selectedCardType || (bzCode === 'GWD' ? 'PENUMPANG' : 'REGULER');
      const category =
        cardType === 'HIJAU' ? 'Truk Prioritas Sembako/BBM' :
        cardType === 'PENUMPANG' ? 'Kendaraan Kecil (Pribadi/Bus)' :
        cardType === 'TAHAN' ? 'Ditahan SKB (Non-Prioritas)' :
        'Truk Besar (Reguler)';

      const skbChecks = {
        tiketFerizy: Boolean(document.getElementById('chk-tiket')?.checked)
      };
      if (document.getElementById('chk-surat')) skbChecks.suratMuatan = Boolean(document.getElementById('chk-surat').checked);
      if (document.getElementById('chk-odol')) skbChecks.bebasOdol = Boolean(document.getElementById('chk-odol').checked);
      if (document.getElementById('chk-bak')) skbChecks.spotCheckBak = Boolean(document.getElementById('chk-bak').checked);
      if (document.getElementById('chk-ev')) skbChecks.evUnder50 = Boolean(document.getElementById('chk-ev').checked);

      const res = await store.addQueueEntry({
        bz: bzCode,
        cardType,
        category,
        golongan,
        direction: ui.selectedDirection,
        lintasan,
        plateInfo,
        units,
        status: cardType === 'TAHAN' ? 'DITAHAN' : 'ANTRE',
        note,
        skbChecks
      }, role.short);

      playAlertBeep('info');
      showToast(`✅ Kartu ${res.cardCode} (${units} unit) berhasil dicatat!`, 'success');
      return;
    }

    if (form.id === 'early-warning-form') {
      const sourceId = document.getElementById('ew-source').value;
      const src = EARLY_WARNING_SOURCES.find((s) => s.id === sourceId);
      const estVehicles = Number(document.getElementById('ew-units').value || 20);
      const etaMinutes = Number(document.getElementById('ew-eta').value || 120);
      const vehicleType = document.getElementById('ew-type').value.trim() || 'Konvoi Truk & Bus';
      const note = document.getElementById('ew-note').value.trim() || '';
      const role = getCurrentRole();

      await store.addEarlyWarning({
        source: sourceId,
        sourceLabel: src ? src.label : sourceId,
        estVehicles,
        vehicleType,
        etaMinutes,
        note,
        reportedBy: role?.name || 'Posko'
      });
      playAlertBeep('danger');
      showToast(`🚨 Early Warning dari ${src?.label || sourceId} terkirim ke Posko!`, 'danger');
      return;
    }

    if (form.id === 'params-form') {
      const nextParams = {
        agingCapMin: Number(document.getElementById('p-aging').value || 180),
        fullThresholdPct: Number(document.getElementById('p-full').value || 80),
        warnThresholdPct: Number(document.getElementById('p-warn').value || 60),
        dripReleaseMin: Number(document.getElementById('p-drip').value || 15),
        sembakoQuotaPct: store.state.ops.params.sembakoQuotaPct || 30,
        capacities: {
          BLS: Number(document.getElementById('cap-BLS').value || 450),
          PSR: Number(document.getElementById('cap-PSR').value || 227),
          SRT: Number(document.getElementById('cap-SRT').value || 60),
          HRM: Number(document.getElementById('cap-HRM').value || 375),
          GWD: Number(document.getElementById('cap-GWD').value || 150)
        }
      };
      await store.updateOpsState({
        params: nextParams,
        activeVessels: Number(document.getElementById('p-vessels').value || 28),
        activeDocks: Number(document.getElementById('p-docks').value || 7)
      }, 'Admin Posko');
      showToast('💾 Parameter operasional & kapasitas 5 BZ diperbarui!', 'success');
      return;
    }

    if (form.id === 'firebase-config-form') {
      const raw = document.getElementById('fb-config-json').value.trim();
      const parsed = JSON.parse(raw);
      if (!parsed.apiKey || !parsed.projectId) {
        throw new Error('JSON harus memiliki minimal apiKey dan projectId.');
      }
      store.saveFirebaseConfig(parsed);
      showToast('🔌 Konfigurasi Firebase disimpan! Menghubungkan ke Cloud Firestore...', 'success');
      setTimeout(() => location.reload(), 800);
      return;
    }
  } catch (err) {
    console.error(err);
    showToast(`Gagal memproses: ${err.message || err}`, 'danger');
  }
});

async function triggerPreCall(entry) {
  const bz = BUFFER_ZONES[entry.bz];
  const waveCode = `Gel-${bz.cardPrefix}-${new Date().toTimeString().slice(0, 5)}`;
  const isPrio = entry.cardType === 'HIJAU';

  await store.updateQueueEntry(entry.id, {
    status: 'SIAGA_JALAN',
    preCallWave: waveCode
  });

  await store.addDispatchWave({
    waveCode,
    type: bz.code === 'GWD' ? 'MOBIL_KECIL' : bz.nextBz === 'ASDP' ? 'DERMAGA' : 'ESTAFET',
    fromBz: entry.bz,
    toTarget: bz.nextLabel,
    regularUnits: isPrio ? 0 : entry.units,
    priorityUnits: isPrio ? entry.units : 0,
    totalUnits: entry.units,
    shipInfo: bz.nextBz === 'ASDP' ? 'Pre-Call T-20 Menuju Pelabuhan ASDP' : `Pergeseran Estafet ke ${bz.nextLabel}`,
    status: 'SIAGA_JALAN',
    note: `Kartu ${entry.cardCode} (${entry.plateInfo})`
  });

  playAlertBeep('danger');
  showToast(`📣 Pre-Call T-20 terkirim ke Pos ${bz.shortName} untuk ${entry.cardCode} (${entry.units} unit)!`, 'success');
}

/* ===================== BOOTSTRAP ===================== */

async function bootstrap() {
  applyTheme(ui.theme);

  // Support PWA shortcut query ?pos=POSKO|HRM|BLS
  const qs = new URLSearchParams(window.location.search);
  const posParam = qs.get('pos');
  if (posParam && ROLES.some((r) => r.id === posParam) && !ui.roleId) {
    ui.roleId = posParam;
    localStorage.setItem(ROLE_STORAGE_KEY, posParam);
  }

  const activeRole = getCurrentRole();
  if (activeRole) resetPosFormDefaults(activeRole);

  // Register PWA Service Worker
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch((err) => {
      console.warn('Service Worker registration failed:', err);
    });
  }

  // Capture Android/Desktop Install Prompt
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    ui.deferredInstallPrompt = e;
    render();
  });

  window.addEventListener('online', () => {
    showToast('🌐 Koneksi internet kembali online — data tersinkronisasi.', 'success');
    render();
  });
  window.addEventListener('offline', () => {
    showToast('📴 Sinyal terputus — Mode Offline aktif, input tetap tersimpan.', 'danger');
    render();
  });

  store.subscribe(() => render());

  try {
    await store.init();
  } catch {
    showToast('Gagal konek Firebase, berjalan dalam Mode Lokal sementara.', 'danger');
  }

  render();

  // Refresh durasi tunggu & jam WIB setiap 30 detik (hanya jika tidak sedang mengetik di form input)
  setInterval(() => {
    const activeEl = document.activeElement;
    const isTyping = activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || activeEl.tagName === 'SELECT');
    if (!isTyping) render();
  }, 30000);
}

bootstrap();
