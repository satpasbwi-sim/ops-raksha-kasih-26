/* ==========================================================================
   UNIFIED DATA STORE: FIREBASE CLOUD FIRESTORE (REAL-TIME + OFFLINE)
   + FALLBACK DEMO LOKAL (LOCALSTORAGE + BROADCASTCHANNEL ANTAR-TAB)
   ========================================================================== */

import { DEFAULT_FIREBASE_CONFIG, DEFAULT_PARAMS, BUFFER_ZONES } from './config.js';
import { buildCardCode, extractZoneId } from './utils.js';

const STORAGE_STATE_KEY = 'rk26_local_state_v1';
const STORAGE_FB_CFG_KEY = 'rk26_firebase_config_v1';
const CHANNEL_NAME = 'rk26_sync_channel';

const FIREBASE_CDN = 'https://www.gstatic.com/firebasejs/10.14.1';

function createInitialSeedState() {
  const now = Date.now();
  const min = (m) => now - m * 60000;

  return {
    ops: {
      portStatus: 'KUNING',
      weatherAlert: false,
      weatherChecklist: {
        closeTicket: false,
        activateUppkb: false,
        ringRoad: false,
        timUrai: false
      },
      lastDockConfirmAt: min(18),
      lastDockConfirmBy: 'Operator ASDP Ketapang',
      lastDockNote: 'Update slot Dermaga MB III & LCM — KMP Dharma Rucitra sandar',
      nextSeq: 13,
      activeVessels: 28,
      activeDocks: 7,
      params: structuredClone(DEFAULT_PARAMS),
      updatedAt: now,
      updatedBy: 'Sistem Awal (Simulasi)'
    },
    entries: [
      {
        id: 'seed-1',
        seq: 1,
        cardCode: 'G-K-0001',
        bz: 'GWD',
        originBz: 'GWD',
        cardType: 'PENUMPANG',
        category: 'Kendaraan Kecil (Pribadi)',
        golongan: 'Gol. IVa',
        direction: 'UTARA',
        lintasan: 'KETAPANG',
        plateInfo: 'L 9102 UB (Batch 10 Unit)',
        units: 10,
        status: 'ANTRE',
        enteredAt: min(210),
        updatedAt: min(210),
        departedAt: null,
        preCallWave: '',
        note: 'Pos GWD — Tunggu >3 Jam (Wajib Prioritas Dermaga MB)',
        officerPos: 'GWD',
        createdByUid: 'local-demo',
        skbChecks: { tiketFerizy: true, evUnder50: true }
      },
      {
        id: 'seed-2',
        seq: 2,
        cardCode: 'S-0002',
        bz: 'SRT',
        originBz: 'SRT',
        cardType: 'REGULER',
        category: 'Truk Besar (Reguler)',
        golongan: 'Gol. VIb',
        direction: 'UTARA',
        lintasan: 'KETAPANG',
        plateInfo: 'N 8421 UQ (Batch 15 Unit)',
        units: 15,
        status: 'ANTRE',
        enteredAt: min(195),
        updatedAt: min(195),
        departedAt: null,
        preCallWave: '',
        note: 'Pos Sri Tanjung — Tunggu >3 Jam (Siap Geser ke Pusri)',
        officerPos: 'SRT',
        createdByUid: 'local-demo',
        skbChecks: { tiketFerizy: true }
      },
      {
        id: 'seed-3',
        seq: 3,
        cardCode: 'P-0003',
        bz: 'PSR',
        originBz: 'PSR',
        cardType: 'REGULER',
        category: 'Truk Besar (Reguler)',
        golongan: 'Gol. VII',
        direction: 'UTARA',
        lintasan: 'KETAPANG',
        plateInfo: 'P 8812 UY (Batch 25 Unit)',
        units: 25,
        status: 'SIAGA_JALAN',
        enteredAt: min(160),
        updatedAt: min(10),
        departedAt: null,
        preCallWave: 'Gel. T-02 (Truk)',
        note: 'Batch Siaga Pre-Call T-20 Menuju Bulusan / Pelabuhan',
        officerPos: 'PSR',
        createdByUid: 'local-demo',
        skbChecks: { suratMuatan: true, bebasOdol: true, tiketFerizy: true }
      },
      {
        id: 'seed-4',
        seq: 4,
        cardCode: 'H-P-0004',
        bz: 'HRM',
        originBz: 'HRM',
        cardType: 'HIJAU',
        category: 'Truk Prioritas Sembako',
        golongan: 'Gol. VII',
        direction: 'UTARA',
        lintasan: 'KETAPANG',
        plateInfo: 'B 9304 KXT (Batch 8 Unit)',
        units: 8,
        status: 'SIAGA_JALAN',
        enteredAt: min(140),
        updatedAt: min(12),
        departedAt: null,
        preCallWave: 'Gel. T-02 (Truk)',
        note: 'Kartu Hijau Prioritas — Muatan Sembako & BBM Terverifikasi SUMBA',
        officerPos: 'HRM',
        createdByUid: 'local-demo',
        skbChecks: { suratMuatan: true, bebasOdol: true, tiketFerizy: true, spotCheckBak: true }
      },
      {
        id: 'seed-5',
        seq: 5,
        cardCode: 'B-0005',
        bz: 'BLS',
        originBz: 'BLS',
        cardType: 'REGULER',
        category: 'Truk Besar (Reguler)',
        golongan: 'Gol. VII',
        direction: 'SELATAN',
        lintasan: 'KETAPANG',
        plateInfo: 'DK 8210 AC (Batch 25 Unit)',
        units: 25,
        status: 'ANTRE',
        enteredAt: min(130),
        updatedAt: min(130),
        departedAt: null,
        preCallWave: '',
        note: 'Pos Bulusan — Siap Masuk Dermaga LCM ASDP',
        officerPos: 'BLS',
        createdByUid: 'local-demo',
        skbChecks: { suratMuatan: true, bebasOdol: true, tiketFerizy: true }
      },
      {
        id: 'seed-6',
        seq: 6,
        cardCode: 'P-0006',
        bz: 'PSR',
        originBz: 'PSR',
        cardType: 'REGULER',
        category: 'Truk Besar (Reguler)',
        golongan: 'Gol. VIb',
        direction: 'UTARA',
        lintasan: 'KETAPANG',
        plateInfo: 'W 9045 NY (Batch 25 Unit)',
        units: 25,
        status: 'ANTRE',
        enteredAt: min(115),
        updatedAt: min(115),
        departedAt: null,
        preCallWave: '',
        note: 'Pos PT. Pusri — Menunggu Pergeseran ke Bulusan',
        officerPos: 'PSR',
        createdByUid: 'local-demo',
        skbChecks: { tiketFerizy: true }
      },
      {
        id: 'seed-7',
        seq: 7,
        cardCode: 'H-P-0007',
        bz: 'HRM',
        originBz: 'HRM',
        cardType: 'HIJAU',
        category: 'Truk Prioritas Sembako',
        golongan: 'Gol. VII',
        direction: 'UTARA',
        lintasan: 'KETAPANG',
        plateInfo: 'AG 8711 UT (Batch 6 Unit)',
        units: 6,
        status: 'ANTRE',
        enteredAt: min(100),
        updatedAt: min(100),
        departedAt: null,
        preCallWave: '',
        note: 'Lahan Hermanto — Muatan Beras & Minyak Goreng (Spot-Check OK)',
        officerPos: 'HRM',
        createdByUid: 'local-demo',
        skbChecks: { suratMuatan: true, bebasOdol: true, tiketFerizy: true, spotCheckBak: true }
      },
      {
        id: 'seed-8',
        seq: 8,
        cardCode: 'S-0008',
        bz: 'SRT',
        originBz: 'SRT',
        cardType: 'REGULER',
        category: 'Truk Besar (Reguler)',
        golongan: 'Gol. VIb',
        direction: 'UTARA',
        lintasan: 'KETAPANG',
        plateInfo: 'S 9120 UX (Batch 20 Unit)',
        units: 20,
        status: 'ANTRE',
        enteredAt: min(85),
        updatedAt: min(85),
        departedAt: null,
        preCallWave: '',
        note: 'Pos Sri Tanjung — Antrean Truk Koridor Utara',
        officerPos: 'SRT',
        createdByUid: 'local-demo',
        skbChecks: { tiketFerizy: true }
      },
      {
        id: 'seed-9',
        seq: 9,
        cardCode: 'G-K-0009',
        bz: 'GWD',
        originBz: 'GWD',
        cardType: 'PENUMPANG',
        category: 'Kendaraan Kecil (Pribadi)',
        golongan: 'Gol. IVa',
        direction: 'UTARA',
        lintasan: 'KETAPANG',
        plateInfo: 'L 8553 UG (Batch 15 Unit)',
        units: 15,
        status: 'ANTRE',
        enteredAt: min(70),
        updatedAt: min(70),
        departedAt: null,
        preCallWave: '',
        note: 'Pos GWD — Antrean Roda 4 Menunggu Slot MB',
        officerPos: 'GWD',
        createdByUid: 'local-demo',
        skbChecks: { tiketFerizy: true, evUnder50: true }
      },
      {
        id: 'seed-10',
        seq: 10,
        cardCode: 'B-0010',
        bz: 'BLS',
        originBz: 'BLS',
        cardType: 'REGULER',
        category: 'Truk Besar (Reguler)',
        golongan: 'Gol. VII',
        direction: 'SELATAN',
        lintasan: 'KETAPANG',
        plateInfo: 'P 9401 UZ (Batch 20 Unit)',
        units: 20,
        status: 'ANTRE',
        enteredAt: min(55),
        updatedAt: min(55),
        departedAt: null,
        preCallWave: '',
        note: 'Pos Bulusan Selatan — Penampungan Dekat Pelabuhan',
        officerPos: 'BLS',
        createdByUid: 'local-demo',
        skbChecks: { tiketFerizy: true }
      },
      {
        id: 'seed-11',
        seq: 11,
        cardCode: 'P-0011',
        bz: 'PSR',
        originBz: 'PSR',
        cardType: 'REGULER',
        category: 'Truk Besar (Reguler)',
        golongan: 'Gol. VII',
        direction: 'UTARA',
        lintasan: 'KETAPANG',
        plateInfo: 'N 9211 UJ (Batch 25 Unit)',
        units: 25,
        status: 'BERANGKAT',
        enteredAt: min(255),
        updatedAt: min(90),
        departedAt: min(90),
        preCallWave: 'Gel. T-01 (Truk)',
        note: 'Sudah Masuk Kapal (KMP Pratitha IV)',
        officerPos: 'PSR',
        createdByUid: 'local-demo',
        skbChecks: { suratMuatan: true, bebasOdol: true, tiketFerizy: true }
      },
      {
        id: 'seed-12',
        seq: 12,
        cardCode: 'H-P-0012',
        bz: 'HRM',
        originBz: 'HRM',
        cardType: 'HIJAU',
        category: 'Truk Prioritas Sembako',
        golongan: 'Gol. VII',
        direction: 'UTARA',
        lintasan: 'KETAPANG',
        plateInfo: 'B 9772 KXR (Batch 7 Unit)',
        units: 7,
        status: 'BERANGKAT',
        enteredAt: min(240),
        updatedAt: min(90),
        departedAt: min(90),
        preCallWave: 'Gel. T-01 (Truk)',
        note: 'Sudah Masuk Kapal (KMP Pratitha IV)',
        officerPos: 'HRM',
        createdByUid: 'local-demo',
        skbChecks: { suratMuatan: true, bebasOdol: true, tiketFerizy: true, spotCheckBak: true }
      }
    ],
    waves: [
      {
        id: 'wave-1',
        waveCode: 'Gel. T-01 (Truk)',
        type: 'DERMAGA',
        fromBz: 'PSR',
        toTarget: 'Pelabuhan ASDP Ketapang',
        regularUnits: 25,
        priorityUnits: 7,
        totalUnits: 32,
        shipInfo: 'KMP Pratitha IV (Dermaga LCM)',
        status: 'SELESAI',
        preCallAt: min(110),
        releaseAt: min(90),
        note: 'Pelepasan truk lancar, muatan sembako 3 sumbu terakomodir.',
        createdByUid: 'local-demo',
        createdAt: min(110)
      },
      {
        id: 'wave-2',
        waveCode: 'Gel. T-02 (Truk)',
        type: 'DERMAGA',
        fromBz: 'PSR',
        toTarget: 'Dermaga Bulusan / ASDP',
        regularUnits: 25,
        priorityUnits: 8,
        totalUnits: 33,
        shipInfo: 'KMP Dharma Rucitra (Pre-Call T-20 OK)',
        status: 'SIAGA_JALAN',
        preCallAt: min(20),
        releaseAt: now,
        note: 'Truk bergerak dari Pusri & Hermanto menuju jalur penuntun dermaga.',
        createdByUid: 'local-demo',
        createdAt: min(20)
      }
    ],
    warnings: []
  };
}

class OpsDataStore {
  constructor() {
    this.mode = 'LOCAL'; // 'FIREBASE' | 'LOCAL'
    this.connected = false;
    this.uid = 'local-demo';
    this.state = this._loadLocalState();
    this.listeners = new Set();
    this.unsubs = [];
    this.fb = null;
    this.channel = null;

    if (typeof BroadcastChannel !== 'undefined') {
      this.channel = new BroadcastChannel(CHANNEL_NAME);
      this.channel.onmessage = (ev) => {
        if (this.mode === 'LOCAL' && ev.data?.type === 'STATE_UPDATED') {
          this.state = this._loadLocalState();
          this._notify();
        }
      };
    }
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  _notify() {
    for (const fn of this.listeners) fn(this.state, this.getStatus());
  }

  getStatus() {
    return {
      mode: this.mode,
      connected: this.connected,
      online: navigator.onLine,
      uid: this.uid,
      hasFirebaseConfig: Boolean(this.getSavedFirebaseConfig())
    };
  }

  getSavedFirebaseConfig() {
    try {
      const raw = localStorage.getItem(STORAGE_FB_CFG_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.apiKey && parsed.projectId) return parsed;
      }
    } catch {
      // ignore invalid JSON
    }
    return DEFAULT_FIREBASE_CONFIG;
  }

  saveFirebaseConfig(cfgObj) {
    if (!cfgObj) {
      localStorage.removeItem(STORAGE_FB_CFG_KEY);
    } else {
      localStorage.setItem(STORAGE_FB_CFG_KEY, JSON.stringify(cfgObj));
    }
  }

  _loadLocalState() {
    try {
      const raw = localStorage.getItem(STORAGE_STATE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.ops && Array.isArray(parsed.entries)) return parsed;
      }
    } catch {
      // fallback to seed
    }
    const seed = createInitialSeedState();
    localStorage.setItem(STORAGE_STATE_KEY, JSON.stringify(seed));
    return seed;
  }

  _saveLocalState() {
    localStorage.setItem(STORAGE_STATE_KEY, JSON.stringify(this.state));
    if (this.channel) {
      this.channel.postMessage({ type: 'STATE_UPDATED' });
    }
    this._notify();
  }

  async init() {
    const cfg = this.getSavedFirebaseConfig();
    if (!cfg) {
      this.mode = 'LOCAL';
      this.connected = true;
      this._notify();
      return;
    }

    try {
      const [appMod, authMod, fsMod] = await Promise.all([
        import(`${FIREBASE_CDN}/firebase-app.js`),
        import(`${FIREBASE_CDN}/firebase-auth.js`),
        import(`${FIREBASE_CDN}/firebase-firestore.js`)
      ]);

      const app = appMod.getApps().length ? appMod.getApps()[0] : appMod.initializeApp(cfg);
      const auth = authMod.getAuth(app);
      let db;
      try {
        db = fsMod.initializeFirestore(app, {
          localCache: fsMod.persistentLocalCache({
            tabManager: fsMod.persistentMultipleTabManager()
          })
        });
      } catch {
        db = fsMod.getFirestore(app);
      }

      const cred = await authMod.signInAnonymously(auth);
      this.uid = cred.user.uid;
      this.fb = { db, fs: fsMod };
      this.mode = 'FIREBASE';
      this.connected = true;

      await this._ensureOpsStateDoc();
      this._attachFirestoreListeners();
      this._notify();
    } catch (err) {
      console.error('Firebase init failed, falling back to local mode:', err);
      this.mode = 'LOCAL';
      this.connected = false;
      this._notify();
      throw err;
    }
  }

  async _ensureOpsStateDoc() {
    const { db, fs } = this.fb;
    const ref = fs.doc(db, 'ops_state', 'current');
    const snap = await fs.getDoc(ref);
    if (!snap.exists()) {
      const now = Date.now();
      await fs.setDoc(ref, {
        portStatus: 'HIJAU',
        weatherAlert: false,
        weatherChecklist: {
          closeTicket: false,
          activateUppkb: false,
          ringRoad: false,
          timUrai: false
        },
        lastDockConfirmAt: now,
        lastDockConfirmBy: 'Posko Terpadu',
        lastDockNote: 'Inisialisasi awal sistem Papan Pantau Raksha Kasih 26',
        nextSeq: 1,
        activeVessels: 28,
        activeDocks: 7,
        params: structuredClone(DEFAULT_PARAMS),
        updatedAt: now,
        updatedBy: 'Admin Posko'
      });
    }
  }

  _attachFirestoreListeners() {
    this._detachListeners();
    const { db, fs } = this.fb;

    const u1 = fs.onSnapshot(fs.doc(db, 'ops_state', 'current'), (snap) => {
      if (snap.exists()) {
        this.state.ops = snap.data();
        this._notify();
      }
    });

    const u2 = fs.onSnapshot(
      fs.query(fs.collection(db, 'queue_entries'), fs.orderBy('enteredAt', 'asc')),
      (qs) => {
        this.state.entries = qs.docs.map((d) => ({ id: d.id, ...d.data() }));
        this._notify();
      }
    );

    const u3 = fs.onSnapshot(
      fs.query(fs.collection(db, 'dispatch_waves'), fs.orderBy('createdAt', 'desc')),
      (qs) => {
        this.state.waves = qs.docs.map((d) => ({ id: d.id, ...d.data() }));
        this._notify();
      }
    );

    const u4 = fs.onSnapshot(
      fs.query(fs.collection(db, 'early_warnings'), fs.orderBy('reportedAt', 'desc')),
      (qs) => {
        this.state.warnings = qs.docs.map((d) => ({ id: d.id, ...d.data() }));
        this._notify();
      }
    );

    this.unsubs = [u1, u2, u3, u4];
  }

  _detachListeners() {
    for (const u of this.unsubs) {
      try { u(); } catch { /* ignore */ }
    }
    this.unsubs = [];
  }

  /* ===================== MUTATIONS ===================== */

  async updateOpsState(patch, updatedBy = 'Posko') {
    const now = Date.now();
    const merged = {
      ...this.state.ops,
      ...patch,
      updatedAt: now,
      updatedBy: String(updatedBy).slice(0, 80)
    };

    if (this.mode === 'FIREBASE') {
      const { db, fs } = this.fb;
      await fs.setDoc(fs.doc(db, 'ops_state', 'current'), merged);
    } else {
      this.state.ops = merged;
      this._saveLocalState();
    }
  }

  async addQueueEntry(input, officerPos) {
    const now = Date.now();
    let seq = Number(this.state.ops.nextSeq || 1);

    if (this.mode === 'FIREBASE') {
      const { db, fs } = this.fb;
      const opsRef = fs.doc(db, 'ops_state', 'current');
      seq = await fs.runTransaction(db, async (tx) => {
        const snap = await tx.get(opsRef);
        const currentSeq = snap.exists() ? Number(snap.data().nextSeq || 1) : 1;
        tx.update(opsRef, {
          nextSeq: currentSeq + 1,
          updatedAt: now,
          updatedBy: String(officerPos).slice(0, 80)
        });
        return currentSeq;
      });
    } else {
      this.state.ops.nextSeq = seq + 1;
      this.state.ops.updatedAt = now;
    }

    const cardCode = buildCardCode(input.bz, seq, input.cardType);
    const payload = {
      seq,
      cardCode,
      bz: input.bz,
      originBz: input.bz,
      cardType: input.cardType,
      category: String(input.category || 'Kendaraan').slice(0, 60),
      golongan: String(input.golongan || '').slice(0, 24),
      direction: input.direction || 'UTARA',
      lintasan: input.lintasan || 'KETAPANG',
      plateInfo: String(input.plateInfo || `Batch ${input.units} Unit`).slice(0, 100),
      units: Math.max(1, Math.min(500, Number(input.units) || 1)),
      status: input.status || 'ANTRE',
      enteredAt: now,
      updatedAt: now,
      departedAt: input.status === 'DIALIHKAN' ? now : null,
      preCallWave: '',
      note: String(input.note || '').slice(0, 300),
      officerPos: String(officerPos || input.bz).slice(0, 40),
      createdByUid: this.uid,
      skbChecks: input.skbChecks || {}
    };

    if (this.mode === 'FIREBASE') {
      const { db, fs } = this.fb;
      const docRef = await fs.addDoc(fs.collection(db, 'queue_entries'), payload);
      return { id: docRef.id, seq, cardCode };
    } else {
      const id = `loc-${now}-${Math.random().toString(36).slice(2, 6)}`;
      this.state.entries.push({ id, ...payload });
      this._saveLocalState();
      return { id, seq, cardCode };
    }
  }

  async deleteQueueEntry(id) {
    if (!id) return;
    if (this.mode === 'FIREBASE') {
      const { db, fs } = this.fb;
      await fs.deleteDoc(fs.doc(db, 'queue_entries', id));
    } else {
      this.state.entries = this.state.entries.filter((e) => e.id !== id);
      this._saveLocalState();
    }
  }

  /**
   * Lepas / kurangi kendaraan secara acak atau sebagian dengan metode FIFO otomatis.
   * Memotong antrean terlama terlebih dahulu dan memindahkannya ke pos berikutnya / ASDP.
   */
  async releaseUnitsFifo(bzCode, cardTypeFilter = 'ANY', count = 1, officerName = 'Pos') {
    const bzInfo = BUFFER_ZONES[bzCode];
    if (!bzInfo) return { movedTotal: 0, nextBz: 'ASDP' };
    let remaining = Math.max(1, Math.min(500, Number(count) || 1));

    const zoneRank = (e) => {
      const zid = extractZoneId(e, bzCode);
      const found = (bzInfo.zones || []).find((z) => z.id === zid);
      return found ? found.order : 99;
    };

    const getCandidates = (filter) =>
      this.state.entries
        .filter((e) => {
          if (e.bz !== bzCode) return false;
          if (e.status !== 'ANTRE' && e.status !== 'SIAGA_JALAN') return false;
          if (filter === 'ANY') return e.cardType !== 'TAHAN';
          if (filter.startsWith('ZONA ')) return e.cardType !== 'TAHAN' && extractZoneId(e, bzCode) === filter;
          return e.cardType === filter;
        })
        .sort((a, b) => {
          if (a.status === 'SIAGA_JALAN' && b.status !== 'SIAGA_JALAN') return -1;
          if (b.status === 'SIAGA_JALAN' && a.status !== 'SIAGA_JALAN') return 1;
          const zr = zoneRank(a) - zoneRank(b);
          if (zr !== 0) return zr;
          return a.enteredAt - b.enteredAt;
        });

    let candidates = getCandidates(cardTypeFilter);
    if (candidates.length === 0 && cardTypeFilter !== 'ANY') {
      candidates = getCandidates('ANY');
    }

    let movedTotal = 0;
    const now = Date.now();

    for (const entry of candidates) {
      if (remaining <= 0) break;
      const avail = Number(entry.units || 0);
      if (avail <= 0) continue;

      if (avail <= remaining) {
        // Move entire batch
        await this.relayEntryToNextBz(entry, officerName);
        movedTotal += avail;
        remaining -= avail;
      } else {
        // Partial split: reduce current entry (keeping original enteredAt) & record relayed portion
        const leftUnits = avail - remaining;
        await this.updateQueueEntry(entry.id, {
          units: leftUnits,
          note: `${entry.note ? entry.note + ' | ' : ''}Lepas sebagian ${remaining} unit (${officerName})`.slice(0, 300)
        });

        // Create downstream / departed portion record
        const targetBz = bzInfo.nextBz === 'ASDP' ? bzCode : bzInfo.nextBz;
        const targetStatus = bzInfo.nextBz === 'ASDP' ? 'BERANGKAT' : 'ANTRE';
        const nextZoneTag = targetBz === 'PSR'
          ? (String(entry.golongan || '').includes('VII') ? 'ZONA 1 • Gol. VII' : 'ZONA 2 • Gol. VI')
          : targetBz === 'BLS'
            ? 'ZONA 1'
            : (entry.golongan || 'Gol. VII');
        await this.addQueueEntry({
          bz: targetBz,
          cardType: entry.cardType,
          category: entry.category,
          golongan: nextZoneTag.slice(0, 24),
          direction: entry.direction || 'UTARA',
          lintasan: entry.lintasan || 'KETAPANG',
          plateInfo: `Pecahan ${entry.cardCode} (${remaining} Unit)`,
          units: remaining,
          status: targetStatus,
          note: bzInfo.nextBz === 'ASDP'
            ? `Masuk Pelabuhan ASDP dari ${bzInfo.shortName} (Lepas sebagian ${entry.cardCode})`
            : `Estafet parsial dari ${bzInfo.shortName} (${entry.cardCode})`,
          skbChecks: entry.skbChecks || {}
        }, officerName);

        // Ensure departedAt is set if ASDP
        if (targetStatus === 'BERANGKAT') {
          const newest = this.state.entries[this.state.entries.length - 1];
          if (newest && !newest.departedAt) {
            await this.updateQueueEntry(newest.id, { departedAt: now });
          }
        }

        movedTotal += remaining;
        remaining = 0;
      }
    }

    return { movedTotal, nextBz: bzInfo.nextBz };
  }

  /**
   * Mode Update Kondisi Fisik Cepat (0% / 25% / 50% / 75% / 100% atau taksiran jumlah unit)
   * Agar saat arus sangat padat, anggota cukup ketuk 1 tombol tiap 15-30 menit.
   */
  async setPhysicalUnits(bzCode, targetUnits, labelNote = 'Update fisik cepat', officerName = 'Pos') {
    const bz = BUFFER_ZONES[bzCode];
    if (!bz) return { targetUnits: 0, delta: 0 };
    const cleanTarget = Math.max(0, Math.min(2000, Math.round(Number(targetUnits) || 0)));

    const currentActive = this.state.entries
      .filter((e) => e.bz === bzCode && (e.status === 'ANTRE' || e.status === 'SIAGA_JALAN'))
      .reduce((s, e) => s + Number(e.units || 0), 0);

    const delta = cleanTarget - currentActive;
    if (delta > 0) {
      const isGwd = bzCode === 'GWD';
      await this.addQueueEntry({
        bz: bzCode,
        cardType: isGwd ? 'PENUMPANG' : 'REGULER',
        category: isGwd ? 'Mobil Pribadi (Update Fisik)' : 'Truk (Update Kondisi Fisik)',
        golongan: isGwd ? 'Gol. IVa' : 'Gol. VII',
        direction: bzCode === 'BLS' ? 'SELATAN' : 'UTARA',
        lintasan: 'KETAPANG',
        plateInfo: `${labelNote} (+${delta} Unit)`,
        units: Math.min(500, delta),
        status: 'ANTRE',
        note: `Penyesuaian fisik lapangan oleh ${officerName}`,
        skbChecks: { tiketFerizy: true }
      }, officerName);
    } else if (delta < 0) {
      await this.releaseUnitsFifo(bzCode, 'ANY', Math.abs(delta), officerName);
    }

    return { targetUnits: cleanTarget, delta };
  }

  async updateQueueEntry(id, patch) {
    const now = Date.now();
    const existing = this.state.entries.find((e) => e.id === id);
    if (!existing) return;

    const updated = {
      ...existing,
      ...patch,
      updatedAt: now
    };
    delete updated.id;

    if (this.mode === 'FIREBASE') {
      const { db, fs } = this.fb;
      await fs.setDoc(fs.doc(db, 'queue_entries', id), updated);
    } else {
      const idx = this.state.entries.findIndex((e) => e.id === id);
      this.state.entries[idx] = { id, ...updated };
      this._saveLocalState();
    }
  }

  async relayEntryToNextBz(entry, officerPos) {
    const bzInfo = BUFFER_ZONES[entry.bz];
    if (!bzInfo) return;
    if (bzInfo.nextBz === 'ASDP') {
      await this.updateQueueEntry(entry.id, {
        status: 'BERANGKAT',
        departedAt: Date.now(),
        note: `${entry.note ? entry.note + ' | ' : ''}Masuk Pelabuhan ASDP dari ${bzInfo.shortName} (${officerPos})`.slice(0, 300)
      });
      return 'ASDP';
    } else {
      const nextInfo = BUFFER_ZONES[bzInfo.nextBz];
      await this.updateQueueEntry(entry.id, {
        bz: bzInfo.nextBz,
        status: 'ANTRE',
        preCallWave: '',
        note: `${entry.note ? entry.note + ' | ' : ''}Estafet dari ${bzInfo.shortName} → ${nextInfo.shortName}`.slice(0, 300)
      });
      return bzInfo.nextBz;
    }
  }

  async addDispatchWave(waveInput) {
    const now = Date.now();
    const payload = {
      waveCode: String(waveInput.waveCode || `Gel-${new Date(now).toTimeString().slice(0, 5)}`).slice(0, 40),
      type: waveInput.type || 'DERMAGA',
      fromBz: waveInput.fromBz,
      toTarget: String(waveInput.toTarget || 'Pelabuhan ASDP Ketapang').slice(0, 60),
      regularUnits: Math.max(0, Number(waveInput.regularUnits || 0)),
      priorityUnits: Math.max(0, Number(waveInput.priorityUnits || 0)),
      totalUnits: Math.max(1, Number(waveInput.totalUnits || 1)),
      shipInfo: String(waveInput.shipInfo || 'Konfirmasi Slot Dermaga OK').slice(0, 100),
      status: waveInput.status || 'SIAGA_JALAN',
      preCallAt: now,
      releaseAt: now + 20 * 60000,
      note: String(waveInput.note || '').slice(0, 300),
      createdByUid: this.uid,
      createdAt: now
    };

    if (this.mode === 'FIREBASE') {
      const { db, fs } = this.fb;
      await fs.addDoc(fs.collection(db, 'dispatch_waves'), payload);
    } else {
      this.state.waves.unshift({ id: `wave-${now}`, ...payload });
      this._saveLocalState();
    }
  }

  async updateWaveStatus(id, status) {
    const existing = this.state.waves.find((w) => w.id === id);
    if (!existing) return;
    const updated = { ...existing, status };
    delete updated.id;
    if (this.mode === 'FIREBASE') {
      const { db, fs } = this.fb;
      await fs.setDoc(fs.doc(db, 'dispatch_waves', id), updated);
    } else {
      const idx = this.state.waves.findIndex((w) => w.id === id);
      this.state.waves[idx] = { id, ...updated };
      this._saveLocalState();
    }
  }

  async addEarlyWarning(warnInput) {
    const now = Date.now();
    const etaMin = Math.max(30, Math.min(360, Number(warnInput.etaMinutes || 120)));
    const payload = {
      source: warnInput.source,
      sourceLabel: String(warnInput.sourceLabel || warnInput.source).slice(0, 80),
      estVehicles: Math.max(1, Math.min(2000, Number(warnInput.estVehicles || 20))),
      vehicleType: String(warnInput.vehicleType || 'Konvoi Truk & Bus').slice(0, 60),
      etaMinutes: etaMin,
      reportedAt: now,
      etaAt: now + etaMin * 60000,
      status: 'AKTIF',
      note: String(warnInput.note || '').slice(0, 300),
      reportedBy: String(warnInput.reportedBy || 'Posko / Lintas Polres').slice(0, 80),
      createdByUid: this.uid
    };

    if (this.mode === 'FIREBASE') {
      const { db, fs } = this.fb;
      await fs.addDoc(fs.collection(db, 'early_warnings'), payload);
    } else {
      this.state.warnings.unshift({ id: `ew-${now}`, ...payload });
      this._saveLocalState();
    }
  }

  async updateEarlyWarningStatus(id, status) {
    const existing = this.state.warnings.find((w) => w.id === id);
    if (!existing) return;
    const updated = { ...existing, status };
    delete updated.id;
    if (this.mode === 'FIREBASE') {
      const { db, fs } = this.fb;
      await fs.setDoc(fs.doc(db, 'early_warnings', id), updated);
    } else {
      const idx = this.state.warnings.findIndex((w) => w.id === id);
      this.state.warnings[idx] = { id, ...updated };
      this._saveLocalState();
    }
  }

  async resetLocalDemo(empty = false) {
    if (this.mode !== 'LOCAL') return;
    if (empty) {
      const now = Date.now();
      this.state = {
        ops: {
          portStatus: 'HIJAU',
          weatherAlert: false,
          weatherChecklist: { closeTicket: false, activateUppkb: false, ringRoad: false, timUrai: false },
          lastDockConfirmAt: now,
          lastDockConfirmBy: 'Posko Terpadu',
          lastDockNote: 'Data bersih siap operasi Hari-H',
          nextSeq: 1,
          activeVessels: 28,
          activeDocks: 7,
          params: structuredClone(DEFAULT_PARAMS),
          updatedAt: now,
          updatedBy: 'Admin Posko'
        },
        entries: [],
        waves: [],
        warnings: []
      };
    } else {
      this.state = createInitialSeedState();
    }
    this._saveLocalState();
  }
}

export const store = new OpsDataStore();
