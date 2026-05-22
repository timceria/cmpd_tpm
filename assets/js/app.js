// ================================================================
// CM PdM Motor Dashboard — app.js
// ================================================================

const API = 'api/motors.php';

// ─── State ─────────────────────────────────────────────────────
const state = {
  page: 'dashboard',
  motors: [],
  refs: { areas: [], tipes: [], ketList: [] },
  editId: null,
  charts: {},
  filterArea: '',
  filterKet: '',
  filterSearch: '',
};

// ─── Auth state (harus di atas apiFetch) ──────────────────────
const AAPI = 'api/auth.php';
const auth = {
  user:      null,
  depts:     [],
  activeDept: null,
  sessionId: null,
};


// ─── Format Helpers ────────────────────────────────────────────
const fRp = v => {
  const n = parseInt(v) || 0;
  if (Math.abs(n) >= 1e9) return 'Rp ' + (n/1e9).toFixed(2) + ' M';
  if (Math.abs(n) >= 1e6) return 'Rp ' + (n/1e6).toFixed(1) + ' jt';
  return 'Rp ' + n.toLocaleString('id-ID');
};
const fRpFull = v => 'Rp ' + (parseInt(v)||0).toLocaleString('id-ID');
const fPct    = v => (parseFloat(v)||0).toFixed(1) + '%';
const fKw     = v => (parseFloat(v)||0).toFixed(1) + ' kW';

// ─── Badge Helpers ─────────────────────────────────────────────
const ketClass = {
  'Normal': 'badge-normal', 'Bocor': 'badge-bocor',
  'Kasar': 'badge-kasar', 'Bocor & Kasar': 'badge-bocor',
  'Bocor, Kasar': 'badge-bocor', 'Gearbox Rusak': 'badge-gearbox',
  'Gearbox Bcr': 'badge-gearbox', 'Terbakar': 'badge-terbakar',
  'Dilepas': 'badge-dilepas', 'Stop': 'badge-dilepas',
};
const badgeKet = k => `<span class="badge ${ketClass[k]||'badge-normal'}">${k}</span>`;
const priClass = {'CRITICAL':'pri-critical','HIGH':'pri-high','MEDIUM':'pri-medium','LOW':'pri-low'};
const badgePri = p => p ? `<span class="badge ${priClass[p]||''}">${p||'-'}</span>` : '-';

// ─── API Fetch ─────────────────────────────────────────────────
async function apiFetch(url, opts = {}) {
  // Inject dept header otomatis ke semua request
  const deptId = auth?.activeDept?.id;
  const baseHeaders = { 'Content-Type': 'application/json' };
  if (deptId) baseHeaders['X-Dept-Id'] = String(deptId);

  try {
    const res = await fetch(url, {
      ...opts,
      headers: { ...baseHeaders, ...(opts.headers || {}) },
    });
    // Cek content-type sebelum parse JSON
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('application/json')) {
      // Server merespons tapi bukan JSON (kemungkinan PHP error/HTML)
      const text = await res.text();
      console.error('API non-JSON response:', text.slice(0, 300));
      toast('Server error: ' + (text.match(/Fatal error|Warning|Notice/)?.[0] || 'Response bukan JSON'), 'error');
      return { success: false, message: 'Server response error' };
    }
    return await res.json();
  } catch (e) {
    console.error('apiFetch error:', e);
    toast('Koneksi ke server gagal — pastikan PHP server aktif', 'error');
    return { success: false };
  }
}

// ─── Toast ─────────────────────────────────────────────────────
function toast(msg, type = 'info') {
  const c = document.getElementById('toast-container');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  const icon = type === 'success' ? '✅' : type === 'error' ? '❌' : 'ℹ️';
  el.innerHTML = `<span>${icon}</span><span>${msg}</span>`;
  c.appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

// ─── Navigate Pages ────────────────────────────────────────────
function navigate(page) {
  state.page = page;
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.sb-item').forEach(n => n.classList.remove('active'));
  const pg = document.getElementById('page-' + page);
  if (pg) pg.classList.add('active');
  const nav = document.querySelector(`.sb-item[data-page="${page}"]`);
  if (nav) nav.classList.add('active');
  const titles = {
    dashboard:'Dashboard Ringkasan', motors:'Data Motor',
    perbaikan:'Material Perbaikan Motor', winding:'Material Winding Motor', jam_ops:'Jam Operasional Mesin',
    rekap_area:'Rekap per Area', rekap_kerusakan:'Rekap per Kerusakan',
    action_plan:'Action Plan PdM', settings:'Pengaturan',
    users:'Manajemen User', log:'Log Aktivitas',
    tpm:'TPM Monitor',
  };
  const titleEl = document.getElementById('topbar-title');
  if (titleEl) titleEl.textContent = titles[page] || page;

  // Show/hide topbar elements contextually
  const isMotors = page === 'motors';
  const tsEl = document.querySelector('.topbar-search');
  const btnAdd = document.querySelector('.topbar .btn-primary');
  const btnExp = document.querySelector('.topbar .btn-ghost');
  if (tsEl)  tsEl.style.display  = isMotors ? 'flex' : 'none';
  if (btnAdd) btnAdd.style.display = isMotors ? 'inline-flex' : 'none';
  if (btnExp) btnExp.style.display = isMotors ? 'inline-flex' : 'none';

  // Update topbar dept pill
  const dp = document.getElementById('topbar-dept');
  if (dp && auth.activeDept) {
    dp.textContent = auth.activeDept.kode;
    dp.style.background = auth.activeDept.warna || '#2563EB';
    dp.style.display = 'inline-flex';
  }
  loadPage(page);
  if (window.innerWidth <= 768) closeSidebarMobile();
}

async function loadPage(page) {
  if (page === 'dashboard')       await loadDashboardPage();
  if (page === 'motors')          await loadMotorsPage();
  if (page === 'perbaikan')       await loadPerbaikanPage();
  if (page === 'winding')         await loadWindingPage();
  if (page === 'jam_ops')         await loadJamOpsPage();
  if (page === 'rekap_area')      await loadRekapArea();
  if (page === 'rekap_kerusakan') await loadRekapKerusakan();
  if (page === 'action_plan')     await loadActionPlan();
  if (page === 'settings')        await loadPage_settings();
  if (page === 'log')             await loadLog();
  if (page === 'tpm')             await initTpmPage();
}

// loadDashboardPage: refresh refs (filter dropdown) LALU load chart/KPI
async function loadDashboardPage() {
  await refreshRefs();
  await loadDashboard();
}

// loadMotorsPage: refresh refs (filter dropdown + modal dropdown) LALU load tabel
async function loadMotorsPage() {
  await refreshRefs();
  await loadMotors();
}

// refreshRefs: ambil ulang area/tipe/ketList sesuai dept aktif, isi filter dropdown
async function refreshRefs() {
  const r = await apiFetch(`${API}?ref=1`);
  if (!r.success) return;
  state.refs = r.data;
  const fa = document.getElementById('filter-area');
  if (fa) fa.innerHTML = '<option value="">Semua Area</option>' +
    r.data.areas.map(a => `<option value="${a.id}">${a.nama}</option>`).join('');
  const fk = document.getElementById('filter-ket');
  if (fk) fk.innerHTML = '<option value="">Semua Kerusakan</option>' +
    r.data.ketList.filter(k => k.nama !== 'Normal').map(k => `<option value="${k.nama}">${k.nama}</option>`).join('');
}

// ════════════════════════════════════════════════════════════════
// DASHBOARD
// ════════════════════════════════════════════════════════════════
async function loadDashboard() {
  const [sum, areaData, ketData, rekapArea] = await Promise.all([
    apiFetch(`${API}?summary=1`),
    apiFetch(`${API}?chart_area=1`),
    apiFetch(`${API}?chart_kerusakan=1`),
    apiFetch(`${API}?rekap_area=1`),
  ]);

  if (sum.success) {
    const d = sum.data;
    document.getElementById('kpi-total').textContent  = d.total_motor;
    document.getElementById('kpi-kasus').textContent  = d.total_kasus;
    document.getElementById('kpi-cm').textContent     = fRp(d.total_cm);
    document.getElementById('kpi-pdm').textContent    = fRp(d.total_pdm);
    document.getElementById('kpi-saving').textContent = fRp(d.total_saving);
    document.getElementById('kpi-pct').textContent    = fPct(d.avg_saving_pct);
    document.getElementById('kpi-kw').textContent     = fKw(d.total_kw);
  }

  if (areaData.success) renderChartArea(areaData.data);
  if (ketData.success)  renderChartKet(ketData.data);

  // Isi rekap cepat per area di dashboard
  const dashTbody = document.getElementById('rekap-area-tbody-dash');
  if (dashTbody && rekapArea.success) {
    const rows = rekapArea.data;
    if (!rows.length) {
      dashTbody.innerHTML = `<tr><td colspan="6"><div class="empty-state"><div class="icon">📊</div>Belum ada data area</div></td></tr>`;
    } else {
      dashTbody.innerHTML = rows.slice(0, 6).map(r => {
        const bar = Math.round(r.saving_pct || 0);
        const barColor = bar >= 60 ? '#16a34a' : bar >= 30 ? '#f97316' : '#dc2626';
        return `<tr>
          <td><strong>${r.area}</strong></td>
          <td class="text-center">${r.kasus}</td>
          <td class="text-right" style="color:var(--cm)">${fRp(r.cm_total)}</td>
          <td class="text-right" style="color:var(--pdm)">${fRp(r.pdm_total)}</td>
          <td class="text-right" style="color:var(--sav);font-weight:600">${fRp(r.saving)}</td>
          <td>
            <div style="display:flex;align-items:center;gap:6px">
              <div style="flex:1;background:#e2e8f0;border-radius:3px;height:6px">
                <div style="width:${bar}%;background:${barColor};border-radius:3px;height:6px"></div>
              </div>
              <span style="font-size:11px;font-weight:700;color:${barColor};min-width:32px">${bar}%</span>
            </div>
          </td>
        </tr>`;
      }).join('');
    }
  }
}

function renderChartArea(data) {
  const ctx = document.getElementById('chart-area');
  if (!ctx) return;
  if (state.charts.area) state.charts.area.destroy();
  state.charts.area = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: data.map(d => d.label.replace('SILO KOPRA ','SK ')),
      datasets: [
        { label: 'CM', data: data.map(d => Math.round(d.cm/1e6)), backgroundColor: '#C0392B', borderRadius: 4 },
        { label: 'PdM', data: data.map(d => Math.round(d.pdm/1e6)), backgroundColor: '#1E8449', borderRadius: 4 },
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false },
        tooltip: { callbacks: { label: c => `${c.dataset.label}: Rp ${c.raw.toLocaleString('id-ID')} jt` } }
      },
      scales: {
        x: { ticks: { font: { size: 11 } }, grid: { display: false } },
        y: { ticks: { callback: v => v + ' jt' }, grid: { color: '#F0F0F0' } }
      }
    }
  });
}

function renderChartKet(data) {
  const ctx = document.getElementById('chart-ket');
  if (!ctx) return;
  if (state.charts.ket) state.charts.ket.destroy();
  const colors = ['#2E6DB4','#E67E22','#C0392B','#7D3C98','#5D6D7E'];
  state.charts.ket = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: data.map(d => d.label),
      datasets: [{ data: data.map(d => d.jumlah),
        backgroundColor: colors, borderWidth: 2, borderColor: '#fff' }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: {
        legend: { position: 'right', labels: { font: { size: 12 }, padding: 12 } },
        tooltip: { callbacks: { label: c => ` ${c.label}: ${c.raw} unit` } }
      }
    }
  });
}

// ════════════════════════════════════════════════════════════════
// DATA MOTOR
// ════════════════════════════════════════════════════════════════
async function loadMotors() {
  const params = new URLSearchParams();
  if (state.filterArea)   params.set('area', state.filterArea);
  if (state.filterKet)    params.set('ket', state.filterKet);
  if (state.filterSearch) params.set('search', state.filterSearch);

  const tbody = document.getElementById('motor-tbody');
  tbody.innerHTML = `<tr><td colspan="9" class="text-center" style="padding:32px"><span class="spinner"></span></td></tr>`;

  const res = await apiFetch(`${API}?${params}`);
  if (!res.success) { tbody.innerHTML = '<tr><td colspan="9" class="text-center">Gagal memuat data</td></tr>'; return; }

  state.motors = res.data;
  renderMotorTable(res.data);
}

function renderMotorTable(rows) {
  const tbody = document.getElementById('motor-tbody');
  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="9"><div class="empty-state"><div class="icon">🔍</div><div>Tidak ada data motor</div></div></td></tr>`;
    return;
  }
  tbody.innerHTML = rows.map(r => `
    <tr>
      <td><strong>${r.id_motor}</strong></td>
      <td>${r.area_nama}</td>
      <td>${r.tipe_mesin_nama}</td>
      <td class="text-right">${fKw(r.daya_kw)}</td>
      <td>${badgeKet(r.ket_asal)}</td>
      <td class="text-right">${fRp(r.cm_total_cost)}</td>
      <td class="text-right">${fRp(r.pdm_total_cost)}</td>
      <td class="text-right"><strong class="${r.saving_rp>0?'pos':'neg'}">${fRp(r.saving_rp)}</strong><br><small>${fPct(r.saving_pct)}</small></td>
      <td>
        <div style="display:flex;gap:4px">
          <button class="btn btn-ghost btn-sm" onclick="openEdit(${r.id})" title="Edit">✏️</button>
          <button class="btn btn-danger btn-sm" onclick="confirmDelete(${r.id},'${r.id_motor}')" title="Hapus">🗑️</button>
        </div>
      </td>
    </tr>
  `).join('');
  document.getElementById('motor-count').textContent = `${rows.length} motor`;
}

// ════════════════════════════════════════════════════════════════
// MODAL FORM (Tambah / Edit)
// ════════════════════════════════════════════════════════════════
async function openModal(editId = null) {
  state.editId = editId;
  const modal = document.getElementById('modal-motor');
  const title = document.getElementById('modal-title');

  // Tampilkan badge dept aktif di modal header
  const deptInfo = document.getElementById('modal-dept-info');
  if (deptInfo && auth.activeDept) {
    deptInfo.textContent = auth.activeDept.kode + ' — ' + auth.activeDept.nama;
    deptInfo.style.display = 'inline-flex';
    deptInfo.style.background = (auth.activeDept.warna || '#2563EB') + '20';
    deptInfo.style.color = auth.activeDept.warna || '#2563EB';
  }

  // Force reload refs untuk dept aktif
  await refreshRefs();

  // Populate selects
  document.getElementById('f-area').innerHTML =
    state.refs.areas.map(a => `<option value="${a.id}">${a.nama}</option>`).join('');
  document.getElementById('f-tipe').innerHTML =
    state.refs.tipes.map(t => `<option value="${t.id}">${t.nama}</option>`).join('');
  document.getElementById('f-ket').innerHTML =
    state.refs.ketList.map(k => `<option value="${k.nama}">${k.nama}</option>`).join('');

  if (editId) {
    title.textContent = 'Edit Data Motor';
    const r = await apiFetch(`${API}?id=${editId}`);
    if (!r.success) { toast('Gagal memuat data', 'error'); return; }
    const d = r.data;
    document.getElementById('f-id-motor').value = d.id_motor;
    document.getElementById('f-area').value     = d.area_id;
    document.getElementById('f-tipe').value     = d.tipe_mesin_id;
    document.getElementById('f-kw').value       = d.daya_kw;
    document.getElementById('f-ket').value      = d.ket_asal;
    document.getElementById('f-catatan').value  = d.catatan || '';
    updatePreview();
  } else {
    title.textContent = 'Tambah Motor Baru';
    document.getElementById('form-motor').reset();
    clearPreview();
  }

  modal.classList.add('open');
}

function closeModal() {
  document.getElementById('modal-motor').classList.remove('open');
  state.editId = null;
}

async function updatePreview() {
  const kw  = parseFloat(document.getElementById('f-kw').value)  || 0;
  const ket = document.getElementById('f-ket').value;
  if (!kw || !ket || ket === 'Normal') { clearPreview(); return; }

  // ── Kalkulasi lokal terlebih dahulu (tidak perlu server) ──────
  // Cari data kerusakan dari refs yang sudah di-cache
  const ketData = state.refs.ketList?.find(k => k.nama === ket);

  // Konstanta (sama dengan config.php)
  const TARIF = 1600, JAM = 8, HARI = 1, LOSS_MAP = {
    'Bocor': 0.08, 'Kasar': 0.05, 'Bocor & Kasar': 0.08,
    'Bocor, Kasar': 0.08, 'Gearbox Rusak': 0.12, 'Gearbox Bcr': 0.12,
    'Terbakar': 1.0, 'Dilepas': 1.0, 'Stop': 1.0,
  };
  // Biaya base dari ref_kerusakan (fallback ke nilai umum jika belum ada di cache)
  const CM_BASE_MAP  = { 'Bocor':500000,'Kasar':300000,'Bocor & Kasar':800000,
    'Bocor, Kasar':800000,'Gearbox Rusak':1500000,'Gearbox Bcr':1500000,
    'Terbakar':6000000,'Dilepas':3000000,'Stop':3000000 };
  const CM_KW_MAP    = { 'Bocor':150000,'Kasar':100000,'Bocor & Kasar':150000,
    'Bocor, Kasar':150000,'Gearbox Rusak':200000,'Gearbox Bcr':200000,
    'Terbakar':500000,'Dilepas':0,'Stop':0 };
  const PDM_BASE_MAP = { 'Bocor':500000,'Kasar':400000,'Bocor & Kasar':700000,
    'Bocor, Kasar':700000,'Gearbox Rusak':800000,'Gearbox Bcr':800000,
    'Terbakar':600000,'Dilepas':300000,'Stop':300000 };
  const PDM_KW_MAP   = { 'Bocor':20000,'Kasar':15000,'Bocor & Kasar':20000,
    'Bocor, Kasar':20000,'Gearbox Rusak':30000,'Gearbox Bcr':30000,
    'Terbakar':25000,'Dilepas':0,'Stop':0 };
  const DT_CM_MAP    = { 'Bocor':16,'Kasar':12,'Bocor & Kasar':16,
    'Bocor, Kasar':16,'Gearbox Rusak':48,'Gearbox Bcr':48,
    'Terbakar':120,'Dilepas':8,'Stop':8 };
  const DT_PDM_MAP   = { 'Bocor':4,'Kasar':4,'Bocor & Kasar':4,
    'Bocor, Kasar':4,'Gearbox Rusak':8,'Gearbox Bcr':8,
    'Terbakar':0,'Dilepas':2,'Stop':2 };

  const loss    = LOSS_MAP[ket]    || 0;
  const dtCm    = DT_CM_MAP[ket]   || 0;
  const dtPdm   = DT_PDM_MAP[ket]  || 0;
  const cmBase  = CM_BASE_MAP[ket] || 0;
  const cmKw    = CM_KW_MAP[ket]   || 0;
  const pdmBase = PDM_BASE_MAP[ket]|| 0;
  const pdmKw   = PDM_KW_MAP[ket]  || 0;

  const cmRepair  = cmBase  + Math.round(kw * cmKw);
  const pdmRepair = pdmBase + Math.round(kw * pdmKw);
  const elLoss    = Math.round(kw * loss * JAM * HARI * TARIF);
  const cmDt      = Math.round(kw * TARIF * dtCm  * 2.5);
  const pdmDt     = Math.round(kw * TARIF * dtPdm * 2.5);
  const cmTotal   = cmRepair  + cmDt  + elLoss;
  const pdmTotal  = pdmRepair + pdmDt + Math.round(elLoss * 0.2);
  const saving    = cmTotal - pdmTotal;
  const pct       = cmTotal > 0 ? (saving / cmTotal * 100) : 0;

  showPreview({
    cm_biaya_perbaikan: cmRepair, cm_biaya_downtime: cmDt,
    cm_energy_loss_thn: elLoss,   cm_total_cost: cmTotal,
    pdm_total_cost: pdmTotal, saving_rp: saving, saving_pct: pct,
  });

  // ── Opsional: sinkron dengan server untuk akurasi data master ──
  try {
    const r = await apiFetch(`${API}?preview=1`, {
      method: 'POST',
      body: JSON.stringify({ daya_kw: kw, ket_asal: ket, area_id: 1, tipe_mesin_id: 1, id_motor: '_prev' })
    });
    if (r.success && r.data && r.data.cm_total_cost > 0) showPreview(r.data);
  } catch (_) { /* gunakan hasil lokal di atas */ }
}

function showPreview(d) {
  document.getElementById('prev-cm-repair').textContent  = fRpFull(d.cm_biaya_perbaikan);
  document.getElementById('prev-cm-dt').textContent      = fRpFull(d.cm_biaya_downtime);
  document.getElementById('prev-cm-el').textContent      = fRpFull(d.cm_energy_loss_thn);
  document.getElementById('prev-cm-total').textContent   = fRpFull(d.cm_total_cost);
  document.getElementById('prev-pdm-total').textContent  = fRpFull(d.pdm_total_cost);
  document.getElementById('prev-saving').textContent     = fRpFull(d.saving_rp);
  document.getElementById('prev-pct').textContent        = fPct(d.saving_pct);
  document.getElementById('biaya-preview').style.display = 'block';
}

function clearPreview() {
  document.getElementById('biaya-preview').style.display = 'none';
}

async function submitMotor() {
  const payload = {
    id_motor:     document.getElementById('f-id-motor').value.trim(),
    area_id:      document.getElementById('f-area').value,
    tipe_mesin_id:document.getElementById('f-tipe').value,
    daya_kw:      document.getElementById('f-kw').value,
    ket_asal:     document.getElementById('f-ket').value,
    catatan:      document.getElementById('f-catatan').value,
    dept_id:      auth.activeDept?.id || null,
  };

  if (!payload.id_motor || !payload.daya_kw) {
    toast('ID Motor dan Daya wajib diisi', 'error'); return;
  }

  const btn = document.getElementById('btn-save');
  btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Menyimpan...';

  let res;
  if (state.editId) {
    res = await apiFetch(`${API}?id=${state.editId}`, { method: 'PUT', body: JSON.stringify(payload) });
  } else {
    res = await apiFetch(API, { method: 'POST', body: JSON.stringify(payload) });
  }

  btn.disabled = false; btn.textContent = 'Simpan';

  if (res.success) {
    toast(res.message || 'Berhasil disimpan', 'success');
    closeModal();
    if (state.page === 'motors') loadMotors();
    if (state.page === 'dashboard') loadDashboard();
  } else {
    toast(res.message || 'Terjadi kesalahan', 'error');
  }
}

async function openEdit(id) { openModal(id); }

function confirmDelete(id, label) {
  if (!confirm(`Hapus motor "${label}"? Tindakan ini tidak dapat dibatalkan.`)) return;
  deleteMotor(id, label);
}

async function deleteMotor(id, label) {
  const res = await apiFetch(`${API}?id=${id}`, { method: 'DELETE' });
  if (res.success) {
    toast(`Motor ${label} berhasil dihapus`, 'success');
    loadMotors();
    if (state.page === 'dashboard') loadDashboard();
  } else {
    toast(res.message || 'Gagal menghapus', 'error');
  }
}

// ════════════════════════════════════════════════════════════════
// REKAP AREA
// ════════════════════════════════════════════════════════════════
async function loadRekapArea() {
  const res = await apiFetch(`${API}?rekap_area=1`);
  const tbody = document.getElementById('rekap-area-tbody');
  if (!res.success) { tbody.innerHTML = '<tr><td colspan="7" class="text-center" style="padding:32px;color:var(--text-2)">⚠️ Gagal memuat data rekap area</td></tr>'; return; }

  const rows = res.data;
  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="7"><div class="empty-state"><div class="icon">🏭</div>Belum ada data motor untuk departemen ini</div></td></tr>`;
    return;
  }

  let totKasus=0, totCm=0, totPdm=0, totSav=0;

  tbody.innerHTML = rows.map((r,i) => {
    totKasus += parseInt(r.kasus)||0;
    totCm    += parseInt(r.cm_total)||0;
    totPdm   += parseInt(r.pdm_total)||0;
    totSav   += parseInt(r.saving)||0;
    const bar = Math.round((r.saving_pct||0));
    const barColor = bar >= 60 ? '#16a34a' : bar >= 30 ? '#f97316' : '#dc2626';
    return `<tr>
      <td><strong>${r.area}</strong></td>
      <td class="text-center"><span class="badge ${r.kasus>0?'badge-bocor':'badge-normal'}">${r.kasus}</span></td>
      <td class="text-right">${fKw(r.total_kw)}</td>
      <td class="text-right" style="color:var(--cm)">${fRp(r.cm_total)}</td>
      <td class="text-right" style="color:var(--pdm)">${fRp(r.pdm_total)}</td>
      <td class="text-right" style="color:var(--sav);font-weight:600">${fRp(r.saving)}</td>
      <td>
        <div style="display:flex;align-items:center;gap:8px">
          <div style="flex:1;background:#e2e8f0;border-radius:3px;height:8px">
            <div style="width:${bar}%;background:${barColor};border-radius:3px;height:8px;transition:width .4s"></div>
          </div>
          <span style="font-size:12px;font-weight:700;color:${barColor};min-width:36px">${bar}%</span>
        </div>
      </td>
    </tr>`;
  }).join('');

  // Total row
  const pctTotal = totCm > 0 ? Math.round(totSav/totCm*100) : 0;
  tbody.innerHTML += `<tr style="background:var(--accent-lt);font-weight:700;border-top:2px solid var(--accent)">
    <td>TOTAL (${rows.length} Area)</td><td class="text-center">${totKasus}</td><td>—</td>
    <td class="text-right" style="color:var(--cm)">${fRp(totCm)}</td>
    <td class="text-right" style="color:var(--pdm)">${fRp(totPdm)}</td>
    <td class="text-right" style="color:var(--sav)">${fRp(totSav)}</td>
    <td><span style="color:var(--pdm);font-size:13px;font-weight:700">${pctTotal}% efisiensi</span></td>
  </tr>`;
}

async function exportRekapAreaCSV() {
  const res = await apiFetch(`${API}?rekap_area=1`);
  if (!res.success || !res.data.length) { toast('Tidak ada data untuk diexport','error'); return; }
  const dept = auth.activeDept?.kode || 'ALL';
  const headers = ['Area','Kasus','Total kW','CM Total','PdM Total','Saving','Efisiensi%'];
  const rows = res.data.map(r => [
    r.area, r.kasus, parseFloat(r.total_kw).toFixed(1),
    parseInt(r.cm_total), parseInt(r.pdm_total), parseInt(r.saving),
    parseFloat(r.saving_pct||0).toFixed(1)
  ]);
  const csv = [headers, ...rows].map(r => r.join(',')).join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href = url; a.download = `Rekap_Area_${dept}_${new Date().toISOString().slice(0,10)}.csv`;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(url);
  toast('Export rekap area berhasil','success');
}

// ════════════════════════════════════════════════════════════════
// REKAP KERUSAKAN
// ════════════════════════════════════════════════════════════════
async function loadRekapKerusakan() {
  const res = await apiFetch(`${API}?rekap_kerusakan=1`);
  const tbody = document.getElementById('rekap-ket-tbody');
  if (!res.success) { tbody.innerHTML = '<tr><td colspan="12" class="text-center" style="padding:32px;color:var(--text-2)">⚠️ Gagal memuat data rekap kerusakan</td></tr>'; return; }

  if (!res.data.length) {
    tbody.innerHTML = `<tr><td colspan="12"><div class="empty-state"><div class="icon">✅</div>Tidak ada kerusakan di departemen ini</div></td></tr>`;
    return;
  }

  let totKasus=0, totCmTotal=0, totPdmTotal=0, totSaving=0;

  tbody.innerHTML = res.data.map(r => {
    totKasus    += parseInt(r.kasus)||0;
    totCmTotal  += parseInt(r.cm_total)||0;
    totPdmTotal += parseInt(r.pdm_total)||0;
    totSaving   += parseInt(r.saving)||0;
    return `<tr>
      <td>${badgeKet(r.jenis)}</td>
      <td class="text-center"><strong>${r.kasus}</strong></td>
      <td class="text-right">${fRp(r.cm_repair)}</td>
      <td class="text-right">${fRp(r.cm_dt)}</td>
      <td class="text-right">${fRp(r.cm_el)}</td>
      <td class="text-right" style="color:var(--cm);font-weight:600">${fRp(r.cm_total)}</td>
      <td class="text-right">${fRp(r.pdm_repair)}</td>
      <td class="text-right">${fRp(r.pdm_dt)}</td>
      <td class="text-right">${fRp(r.pdm_el)}</td>
      <td class="text-right" style="color:var(--pdm);font-weight:600">${fRp(r.pdm_total)}</td>
      <td class="text-right" style="color:var(--sav);font-weight:700">${fRp(r.saving)}</td>
      <td class="text-right" style="color:var(--pdm)">${fPct(r.saving_pct)}</td>
    </tr>`;
  }).join('');

  // Total row
  const pctTotal = totCmTotal > 0 ? (totSaving/totCmTotal*100).toFixed(1) : 0;
  tbody.innerHTML += `<tr style="background:var(--accent-lt);font-weight:700;border-top:2px solid var(--accent)">
    <td>TOTAL</td>
    <td class="text-center">${totKasus}</td>
    <td colspan="3">—</td>
    <td class="text-right" style="color:var(--cm)">${fRp(totCmTotal)}</td>
    <td colspan="3">—</td>
    <td class="text-right" style="color:var(--pdm)">${fRp(totPdmTotal)}</td>
    <td class="text-right" style="color:var(--sav)">${fRp(totSaving)}</td>
    <td class="text-right" style="color:var(--pdm)">${pctTotal}%</td>
  </tr>`;
}

async function exportRekapKerusakanCSV() {
  const res = await apiFetch(`${API}?rekap_kerusakan=1`);
  if (!res.success || !res.data.length) { toast('Tidak ada data untuk diexport','error'); return; }
  const dept = auth.activeDept?.kode || 'ALL';
  const headers = ['Kerusakan','Kasus','CM Perbaikan','CM Downtime','CM EnergyLoss','CM Total','PdM Intervensi','PdM Downtime','PdM EnergyLoss','PdM Total','Saving','Efisiensi%'];
  const rows = res.data.map(r => [
    r.jenis, r.kasus, r.cm_repair, r.cm_dt, r.cm_el, r.cm_total,
    r.pdm_repair, r.pdm_dt, r.pdm_el, r.pdm_total, r.saving,
    parseFloat(r.saving_pct||0).toFixed(1)
  ]);
  const csv = [headers, ...rows].map(r => r.join(',')).join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href = url; a.download = `Rekap_Kerusakan_${dept}_${new Date().toISOString().slice(0,10)}.csv`;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(url);
  toast('Export rekap kerusakan berhasil','success');
}

// ════════════════════════════════════════════════════════════════
// ACTION PLAN
// ════════════════════════════════════════════════════════════════
async function loadActionPlan() {
  const res = await apiFetch(`${API}?action_plan=1`);
  const tbody = document.getElementById('action-tbody');
  if (!res.success) { tbody.innerHTML = '<tr><td colspan="8" class="text-center" style="padding:32px;color:var(--text-2)">⚠️ Gagal memuat action plan</td></tr>'; return; }

  if (!res.data.length) {
    tbody.innerHTML = `<tr><td colspan="8"><div class="empty-state"><div class="icon">✅</div>Tidak ada action plan — semua motor dalam kondisi Normal</div></td></tr>`;
    return;
  }

  tbody.innerHTML = res.data.map(r => `
    <tr>
      <td><strong>${r.id_motor}</strong></td>
      <td style="max-width:140px;white-space:normal;font-size:12px">${r.area}</td>
      <td>${badgeKet(r.jenis_kerusakan)}</td>
      <td style="max-width:200px;white-space:normal;font-size:12px">${r.aksi_pdm||'<span style="color:var(--text-2)">—</span>'}</td>
      <td style="max-width:180px;white-space:normal;font-size:12px">${r.tools_sensor||'<span style="color:var(--text-2)">—</span>'}</td>
      <td>${r.frekuensi||'<span style="color:var(--text-2)">—</span>'}</td>
      <td>${badgePri(r.prioritas)}</td>
      <td class="text-right" style="color:var(--sav);font-weight:600">${fRp(r.saving_rp)}</td>
    </tr>
  `).join('');
}

async function exportActionPlanCSV() {
  const res = await apiFetch(`${API}?action_plan=1`);
  if (!res.success || !res.data.length) { toast('Tidak ada data action plan untuk diexport','error'); return; }
  const dept = auth.activeDept?.kode || 'ALL';
  const headers = ['ID Motor','Area','Kerusakan','Aksi PdM','Tools/Sensor','Frekuensi','Prioritas','Saving'];
  const rows = res.data.map(r => [
    r.id_motor, r.area, r.jenis_kerusakan,
    (r.aksi_pdm||'').replace(/,/g,';'),
    (r.tools_sensor||'').replace(/,/g,';'),
    r.frekuensi||'', r.prioritas||'', parseInt(r.saving_rp)||0
  ]);
  const csv = [headers, ...rows].map(r => r.join(',')).join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href = url; a.download = `ActionPlan_PdM_${dept}_${new Date().toISOString().slice(0,10)}.csv`;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(url);
  toast('Export action plan berhasil','success');
}

// ════════════════════════════════════════════════════════════════
// LOG AKTIVITAS
// ════════════════════════════════════════════════════════════════
async function exportJamOpsCSV() {
  const area   = document.getElementById('jo-filter-area')?.value  || '';
  const ket    = document.getElementById('jo-filter-ket')?.value   || '';
  const search = document.getElementById('jo-filter-search')?.value|| '';

  const params = new URLSearchParams({ action:'rekap' });
  if (area)   params.set('area', area);
  if (ket)    params.set('ket', ket);
  if (search) params.set('search', search);

  const res = await apiFetch(`${JAPI}?${params}`);
  if (!res.success || !res.data.length) { toast('Tidak ada data untuk diexport','error'); return; }

  const dept = auth.activeDept?.kode || 'ALL';
  const headers = ['Status Nyala','ID Motor','Area','Tipe Mesin','Operasional (jam)','Ref (jam)','Sch (jam)','Deviasi','Keterangan','Last Update'];
  const rows = res.data.map(r => [
    parseInt(r.sedang_nyala) > 0 ? 'Nyala' : 'Mati',
    r.id_motor,
    r.area,
    r.tipe_mesin,
    parseFloat(r.operasional_jam).toFixed(1),
    parseFloat(r.ref_jam || 250).toFixed(0),
    parseFloat(r.sch_jam).toFixed(0),
    parseFloat(r.deviasi).toFixed(1),
    r.ket,
    r.last_update ? new Date(r.last_update).toLocaleString('id-ID') : '—',
  ]);
  const csv  = [headers, ...rows].map(r => r.join(',')).join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href = url;
  a.download = `JamOperasional_${dept}_${new Date().toISOString().slice(0,10)}.csv`;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(url);
  toast('Export jam operasional berhasil — ' + res.data.length + ' motor', 'success');
}

async function loadLog() {
  const res = await apiFetch(`${API}?log=1`);
  const tbody = document.getElementById('log-tbody');
  if (!res.success) return;

  const icons = { CREATE: '➕', UPDATE: '✏️', DELETE: '🗑️' };
  const cls   = { CREATE: 'badge-saving', UPDATE: 'badge-bocor', DELETE: 'badge-gearbox' };
  tbody.innerHTML = res.data.length ? res.data.map(r => `
    <tr>
      <td>${new Date(r.created_at).toLocaleString('id-ID')}</td>
      <td>${r.id_motor || r.motor_id || '-'}</td>
      <td><span class="badge ${cls[r.aksi]||''}">${icons[r.aksi]||''} ${r.aksi}</span></td>
      <td style="font-size:12px;color:var(--text-2)">${r.detail||'-'}</td>
      <td style="font-size:12px">${r.user_ip||'-'}</td>
    </tr>
  `).join('') :
  `<tr><td colspan="5"><div class="empty-state"><div class="icon">📋</div>Belum ada aktivitas</div></td></tr>`;
}

// ─── Filter listeners ──────────────────────────────────────────
function initFilters() {
  document.getElementById('filter-area')?.addEventListener('change', e => {
    state.filterArea = e.target.value; loadMotors();
  });
  document.getElementById('filter-ket')?.addEventListener('change', e => {
    state.filterKet = e.target.value; loadMotors();
  });
  document.getElementById('filter-search')?.addEventListener('input', e => {
    state.filterSearch = e.target.value;
    clearTimeout(window._st);
    window._st = setTimeout(loadMotors, 350);
  });
}

// ─── Export CSV ────────────────────────────────────────────────
async function exportCSV() {
  // Selalu fetch data terbaru dari server (bukan dari cache)
  const btnExport = document.querySelector('[onclick="exportCSV()"]');
  if (btnExport) { btnExport.disabled = true; btnExport.textContent = '⏳ Mengambil data...'; }

  try {
    const res = await apiFetch(API);
    if (!res.success || !res.data || !res.data.length) {
      toast('Tidak ada data motor untuk diekspor', 'error');
      return;
    }

    const rows = res.data;
    // Update cache
    state.motors = rows;

    // Header kolom
    const headers = [
      'ID Motor', 'Area', 'Tipe Mesin', 'Daya (kW)', 'Kondisi',
      'CM - Biaya Perbaikan (Rp)', 'CM - Biaya Downtime (Rp)',
      'CM - Energy Loss/thn (Rp)', 'CM - Total Cost (Rp)',
      'PdM - Biaya Intervensi (Rp)', 'PdM - Biaya Downtime (Rp)',
      'PdM - Energy Loss/thn (Rp)', 'PdM - Total Cost (Rp)',
      'Saving (Rp)', 'Saving (%)', 'Prioritas'
    ];

    // Fungsi escape nilai agar aman di CSV (tangani koma dan kutip)
    const esc = v => {
      if (v === null || v === undefined) return '';
      const s = String(v);
      if (s.includes(',') || s.includes('"') || s.includes('\n')) {
        return '"' + s.replace(/"/g, '""') + '"';
      }
      return s;
    };

    const csvRows = rows.map(r => [
      r.id_motor, r.area_nama, r.tipe_mesin_nama, r.daya_kw, r.ket_asal,
      r.cm_biaya_perbaikan   ?? 0,
      r.cm_biaya_downtime    ?? 0,
      r.cm_energy_loss_thn   ?? 0,
      r.cm_total_cost        ?? 0,
      r.pdm_biaya_intervensi ?? 0,
      r.pdm_biaya_downtime   ?? 0,
      r.pdm_energy_loss_thn  ?? 0,
      r.pdm_total_cost       ?? 0,
      r.saving_rp            ?? 0,
      r.saving_pct           ?? 0,
      r.prioritas            ?? '-'
    ].map(esc));

    const csv = [headers, ...csvRows].map(r => r.join(',')).join('\n');

    // Download file dengan BOM agar Excel baca karakter Indonesia
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href     = url;
    a.download = 'CM_PdM_Motor_' + new Date().toISOString().slice(0,10) + '.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    toast('Export CSV berhasil — ' + rows.length + ' motor', 'success');

  } catch (err) {
    console.error('exportCSV error:', err);
    toast('Gagal export: ' + err.message, 'error');
  } finally {
    if (btnExport) { btnExport.disabled = false; btnExport.textContent = '⬇️ Export CSV'; }
  }
}

// ─── Init ──────────────────────────────────────────────────────
async function initDashboard() {
  // Pastikan ada dept aktif sebelum load data
  if (!auth.activeDept && auth.depts.length > 0) {
    auth.activeDept = auth.depts[0];
  }
  initFilters();
  navigate('dashboard');
}

window.addEventListener('DOMContentLoaded', initApp);

// ════════════════════════════════════════════════════════════════
// SETTINGS
// ════════════════════════════════════════════════════════════════

const SAPI = 'api/settings.php';
const fRpN = v => (parseInt(v)||0).toLocaleString('id-ID');

// ─── Tab switching ─────────────────────────────────────────────
function switchTab(tab) {
  document.querySelectorAll('.stab').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  document.querySelectorAll('.stab-panel').forEach(p => p.classList.remove('active'));
  const panel = document.getElementById('stab-' + tab);
  if (panel) panel.classList.add('active');
  if (tab === 'area')      loadAreaTable();
  if (tab === 'tipe')      loadTipeTable();
  if (tab === 'kerusakan') loadKerusakanTable();
  if (tab === 'material')  loadMaterialTable();
  if (tab === 'mat_motor') loadMatMotorTable();
}

async function loadPage_settings() {
  // Update label dept di area tab
  const lbl = document.getElementById('area-dept-label');
  if (lbl && auth.activeDept) lbl.textContent = auth.activeDept.kode;
  switchTab('area');
}

// ════════════════════════════════════════════════════════════════
// AREA
// ════════════════════════════════════════════════════════════════
let _areaEditId = null;

async function loadAreaTable() {
  const tbody = document.getElementById('area-tbody');
  tbody.innerHTML = '<tr><td colspan="4" class="text-center" style="padding:24px"><span class="spinner"></span></td></tr>';
  const res = await apiFetch(`${SAPI}?entity=area`);
  if (!res.success) { tbody.innerHTML = '<tr><td colspan="4">Gagal memuat</td></tr>'; return; }

  const katColor = { SILO:'badge-bocor', 'HAMMER MILL':'badge-kasar', PRESS:'badge-gearbox', CONVEYOR:'badge-saving', LAINNYA:'badge-normal' };
  tbody.innerHTML = res.data.map(r => `
    <tr>
      <td><strong>${r.nama}</strong></td>
      <td><span class="badge ${katColor[r.kategori]||'badge-normal'}">${r.kategori}</span></td>
      <td class="text-center">${r.motor_count}</td>
      <td>
        <div style="display:flex;gap:4px">
          <button class="btn btn-ghost btn-sm" onclick="openAreaModal(${r.id},'${r.nama.replace(/'/g,"\\'")}','${r.kategori}')">✏️ Edit</button>
          ${r.motor_count == 0 ? `<button class="btn btn-danger btn-sm" onclick="deleteEntity('area',${r.id},'${r.nama.replace(/'/g,"\\'")}',loadAreaTable)">🗑️</button>` : `<span style="font-size:11px;color:var(--text-2);padding:5px 8px">${r.motor_count} motor</span>`}
        </div>
      </td>
    </tr>`).join('');
}

function openAreaModal(id=null, nama='', kat='LAINNYA') {
  _areaEditId = id;
  document.getElementById('modal-area-title').textContent = id ? 'Edit Area' : 'Tambah Area';
  document.getElementById('fa-nama').value    = nama;
  document.getElementById('fa-kategori').value = kat;
  document.getElementById('modal-area').classList.add('open');
}
function closeAreaModal() { document.getElementById('modal-area').classList.remove('open'); _areaEditId=null; }

function fillAreaPreset(nama, kat) {
  document.getElementById('fa-nama').value     = nama;
  document.getElementById('fa-kategori').value = kat;
}

async function submitArea() {
  const nama   = document.getElementById('fa-nama').value.trim();
  const kat    = document.getElementById('fa-kategori').value;
  const deptId = auth.activeDept?.id || null;
  if (!nama) { toast('Nama area wajib diisi','error'); return; }

  const btn = document.getElementById('btn-save-area');
  btn.disabled = true; btn.textContent = 'Menyimpan...';

  let res;
  if (_areaEditId) {
    res = await apiFetch(`${SAPI}?entity=area&id=${_areaEditId}`, { method:'PUT', body: JSON.stringify({nama,kategori:kat}) });
  } else {
    res = await apiFetch(`${SAPI}?entity=area`, { method:'POST', body: JSON.stringify({nama,kategori:kat}) });
  }

  btn.disabled = false; btn.textContent = '💾 Simpan';
  if (res.success) {
    toast(res.message, 'success');
    closeAreaModal();
    loadAreaTable();
    await refreshRefs();
  } else {
    toast(res.message || 'Gagal menyimpan', 'error');
  }
}

// ════════════════════════════════════════════════════════════════
// TIPE MESIN
// ════════════════════════════════════════════════════════════════
let _tipeEditId = null;

async function loadTipeTable() {
  const tbody = document.getElementById('tipe-tbody');
  tbody.innerHTML = '<tr><td colspan="3" class="text-center" style="padding:24px"><span class="spinner"></span></td></tr>';
  const res = await apiFetch(`${SAPI}?entity=tipe`);
  if (!res.success) { tbody.innerHTML = '<tr><td colspan="3">Gagal memuat</td></tr>'; return; }

  tbody.innerHTML = res.data.map((r,i) => `
    <tr>
      <td><strong>${r.nama}</strong></td>
      <td class="text-center">${r.motor_count}</td>
      <td>
        <div style="display:flex;gap:4px">
          <button class="btn btn-ghost btn-sm" onclick="openTipeModal(${r.id},'${r.nama.replace(/'/g,"\\'")}')">✏️ Edit</button>
          ${r.motor_count == 0 ? `<button class="btn btn-danger btn-sm" onclick="deleteEntity('tipe',${r.id},'${r.nama.replace(/'/g,"\\'")}',loadTipeTable)">🗑️</button>` : `<span style="font-size:11px;color:var(--text-2);padding:5px 8px">${r.motor_count} motor</span>`}
        </div>
      </td>
    </tr>`).join('');
}

function openTipeModal(id=null, nama='') {
  _tipeEditId = id;
  document.getElementById('modal-tipe-title').textContent = id ? 'Edit Tipe Mesin' : 'Tambah Tipe Mesin';
  document.getElementById('ft-nama').value = nama;
  document.getElementById('modal-tipe').classList.add('open');
}
function closeTipeModal() { document.getElementById('modal-tipe').classList.remove('open'); _tipeEditId=null; }

async function submitTipe() {
  const nama = document.getElementById('ft-nama').value.trim();
  if (!nama) { toast('Nama tipe mesin wajib diisi','error'); return; }

  const btn = document.getElementById('btn-save-tipe');
  btn.disabled = true; btn.textContent = 'Menyimpan...';

  let res;
  if (_tipeEditId) {
    res = await apiFetch(`${SAPI}?entity=tipe&id=${_tipeEditId}`, { method:'PUT', body: JSON.stringify({nama}) });
  } else {
    res = await apiFetch(`${SAPI}?entity=tipe`, { method:'POST', body: JSON.stringify({nama}) });
  }

  btn.disabled = false; btn.textContent = '💾 Simpan';
  if (res.success) { toast(res.message,'success'); closeTipeModal(); loadTipeTable(); }
  else             { toast(res.message||'Gagal','error'); }
}

// ════════════════════════════════════════════════════════════════
// KERUSAKAN & BIAYA
// ════════════════════════════════════════════════════════════════
let _ketEditId = null;

async function loadKerusakanTable() {
  const tbody = document.getElementById('kerusakan-tbody');
  tbody.innerHTML = '<tr><td colspan="11" class="text-center" style="padding:24px"><span class="spinner"></span></td></tr>';
  const res = await apiFetch(`${SAPI}?entity=kerusakan`);
  if (!res.success) { tbody.innerHTML = '<tr><td colspan="11">Gagal memuat</td></tr>'; return; }

  tbody.innerHTML = res.data.map(r => `
    <tr>
      <td><strong>${r.nama}</strong></td>
      <td class="text-right">${(parseFloat(r.loss_efisiensi)*100).toFixed(1)}%</td>
      <td class="text-right">${r.downtime_cm_jam}</td>
      <td class="text-right">${r.downtime_pdm_jam}</td>
      <td class="text-right" style="color:var(--cm)">${fRpN(r.biaya_cm_base)}</td>
      <td class="text-right" style="color:var(--cm)">${fRpN(r.biaya_cm_perkw)}</td>
      <td class="text-right" style="color:var(--pdm)">${fRpN(r.biaya_pdm_base)}</td>
      <td class="text-right" style="color:var(--pdm)">${fRpN(r.biaya_pdm_perkw)}</td>
      <td>${badgePri(r.prioritas)}</td>
      <td class="text-center">${r.motor_count}</td>
      <td>
        <div style="display:flex;gap:4px">
          <button class="btn btn-ghost btn-sm" onclick="openKerusakanModal(${r.id})">✏️ Edit</button>
          ${r.motor_count == 0 && r.nama !== 'Normal' ? `<button class="btn btn-danger btn-sm" onclick="deleteEntity('kerusakan',${r.id},'${r.nama.replace(/'/g,"\\'")}',loadKerusakanTable)">🗑️</button>` : ''}
        </div>
      </td>
    </tr>`).join('');
}

async function openKerusakanModal(id=null) {
  _ketEditId = id;
  document.getElementById('modal-ket-title').textContent = id ? 'Edit Jenis Kerusakan' : 'Tambah Jenis Kerusakan';

  if (id) {
    const res = await apiFetch(`${SAPI}?entity=kerusakan_one&id=${id}`);
    if (!res.success) { toast('Gagal memuat data','error'); return; }
    const d = res.data;
    document.getElementById('fk-nama').value     = d.nama;
    document.getElementById('fk-loss').value     = +(parseFloat(d.loss_efisiensi)*100).toFixed(2);
    document.getElementById('fk-dt-cm').value    = d.downtime_cm_jam;
    document.getElementById('fk-dt-pdm').value   = d.downtime_pdm_jam;
    document.getElementById('fk-cm-base').value  = d.biaya_cm_base;
    document.getElementById('fk-cm-perkw').value = d.biaya_cm_perkw;
    document.getElementById('fk-pdm-base').value = d.biaya_pdm_base;
    document.getElementById('fk-pdm-perkw').value= d.biaya_pdm_perkw;
    document.getElementById('fk-aksi').value     = d.aksi_pdm   || '';
    document.getElementById('fk-tools').value    = d.tools_sensor|| '';
    document.getElementById('fk-frekuensi').value= d.frekuensi  || '';
    document.getElementById('fk-prioritas').value= d.prioritas  || 'MEDIUM';
  } else {
    document.getElementById('fk-nama').value=''; document.getElementById('fk-loss').value=0;
    document.getElementById('fk-dt-cm').value=0; document.getElementById('fk-dt-pdm').value=0;
    document.getElementById('fk-cm-base').value=0; document.getElementById('fk-cm-perkw').value=0;
    document.getElementById('fk-pdm-base').value=0; document.getElementById('fk-pdm-perkw').value=0;
    document.getElementById('fk-aksi').value=''; document.getElementById('fk-tools').value='';
    document.getElementById('fk-frekuensi').value=''; document.getElementById('fk-prioritas').value='MEDIUM';
  }
  calcPreviewKet();
  document.getElementById('modal-kerusakan').classList.add('open');
}
function closeKerusakanModal() { document.getElementById('modal-kerusakan').classList.remove('open'); _ketEditId=null; }

function calcPreviewKet() {
  // Preview untuk motor contoh 10 kW
  const kw     = 10;
  const TARIF  = 1600; const JAM = 8; const HARI = 1;
  const loss   = (parseFloat(document.getElementById('fk-loss').value)||0) / 100;
  const dtCm   = parseInt(document.getElementById('fk-dt-cm').value)||0;
  const dtPdm  = parseInt(document.getElementById('fk-dt-pdm').value)||0;
  const cmBase = parseInt(document.getElementById('fk-cm-base').value)||0;
  const cmKw   = parseInt(document.getElementById('fk-cm-perkw').value)||0;
  const pdmBase= parseInt(document.getElementById('fk-pdm-base').value)||0;
  const pdmKw  = parseInt(document.getElementById('fk-pdm-perkw').value)||0;

  const cmRepair  = cmBase  + kw * cmKw;
  const pdmRepair = pdmBase + kw * pdmKw;
  const elLoss    = Math.round(kw * loss * JAM * HARI * TARIF);
  const cmDt      = Math.round(kw * TARIF * dtCm  * 2.5);
  const pdmDt     = Math.round(kw * TARIF * dtPdm * 2.5);
  const cmTotal   = cmRepair  + cmDt  + elLoss;
  const pdmTotal  = pdmRepair + pdmDt + Math.round(elLoss * 0.2);
  const saving    = cmTotal - pdmTotal;

  document.getElementById('pk-cm').textContent  = fRp(cmTotal);
  document.getElementById('pk-pdm').textContent = fRp(pdmTotal);
  document.getElementById('pk-sav').textContent = fRp(saving);
}

async function submitKerusakan() {
  const nama = document.getElementById('fk-nama').value.trim();
  if (!nama) { toast('Nama kerusakan wajib diisi','error'); return; }

  const payload = {
    nama,
    loss_efisiensi:  (parseFloat(document.getElementById('fk-loss').value)||0) / 100,
    downtime_cm_jam: parseInt(document.getElementById('fk-dt-cm').value)||0,
    downtime_pdm_jam:parseInt(document.getElementById('fk-dt-pdm').value)||0,
    biaya_cm_base:   parseInt(document.getElementById('fk-cm-base').value)||0,
    biaya_cm_perkw:  parseInt(document.getElementById('fk-cm-perkw').value)||0,
    biaya_pdm_base:  parseInt(document.getElementById('fk-pdm-base').value)||0,
    biaya_pdm_perkw: parseInt(document.getElementById('fk-pdm-perkw').value)||0,
    aksi_pdm:    document.getElementById('fk-aksi').value,
    tools_sensor:document.getElementById('fk-tools').value,
    frekuensi:   document.getElementById('fk-frekuensi').value,
    prioritas:   document.getElementById('fk-prioritas').value,
  };

  const btn = document.getElementById('btn-save-ket');
  btn.disabled = true; btn.textContent = 'Menyimpan & Recalculate...';

  let res;
  if (_ketEditId) {
    res = await apiFetch(`${SAPI}?entity=kerusakan&id=${_ketEditId}`, { method:'PUT', body: JSON.stringify(payload) });
  } else {
    res = await apiFetch(`${SAPI}?entity=kerusakan`, { method:'POST', body: JSON.stringify(payload) });
  }

  btn.disabled = false; btn.textContent = '💾 Simpan & Recalculate';
  if (res.success) {
    const recalc = res.data?.recalculated ?? 0;
    toast(`${res.message}${recalc ? ` (${recalc} motor direcalculate)` : ''}`, 'success');
    closeKerusakanModal();
    loadKerusakanTable();
    await refreshRefs();
  } else {
    toast(res.message||'Gagal','error');
  }
}

// ─── Generic Delete ────────────────────────────────────────────
async function deleteEntity(entity, id, nama, reloadFn) {
  if (!confirm(`Hapus "${nama}"? Pastikan tidak ada motor yang menggunakan data ini.`)) return;
  const res = await apiFetch(`${SAPI}?entity=${entity}&id=${id}`, { method: 'DELETE' });
  if (res.success) { toast(res.message, 'success'); reloadFn(); }
  else             { toast(res.message || 'Gagal menghapus', 'error'); }
}

// [navigate hook merged into main navigate function]

// ════════════════════════════════════════════════════════════════
// MATERIAL WINDING MOTOR
// ════════════════════════════════════════════════════════════════

const WAPI  = 'api/winding.php';
const MAPI  = 'api/settings_material.php';
let _windingEditId  = null;
let _windingMasters = [];   // cache master material
let _materialEditId = null;

// [winding navigate hook merged into main navigate function]

// ─── Load page utama winding ───────────────────────────────────
async function loadWindingPage() {
  await Promise.all([loadWindingSummary(), loadWinding()]);
}

async function loadWindingSummary() {
  const res = await apiFetch(`${WAPI}?action=summary`);
  if (!res.success) return;
  const d = res.data;
  document.getElementById('w-kpi-total').textContent   = d.total_job  || 0;
  document.getElementById('w-kpi-proses').textContent  = d.on_progress|| 0;
  document.getElementById('w-kpi-selesai').textContent = d.selesai     || 0;
  document.getElementById('w-kpi-nilai').textContent   = fRp(d.total_nilai || 0);
}

let _windingDebounce;
function debounceWinding() {
  clearTimeout(_windingDebounce);
  _windingDebounce = setTimeout(loadWinding, 350);
}

async function loadWinding() {
  const tbody  = document.getElementById('winding-tbody');
  const status = document.getElementById('w-filter-status')?.value || '';
  const search = document.getElementById('w-filter-search')?.value || '';
  tbody.innerHTML = '<tr><td colspan="8" class="text-center" style="padding:28px"><span class="spinner"></span></td></tr>';

  const params = new URLSearchParams({ action:'jobs' });
  if (status) params.set('status', status);
  if (search) params.set('search', search);

  const res = await apiFetch(`${WAPI}?${params}`);
  if (!res.success) { tbody.innerHTML = '<tr><td colspan="8" class="text-center">Gagal memuat data</td></tr>'; return; }

  document.getElementById('w-count').textContent = `${res.data.length} job`;

  const statusBadge = {
    'Draft'  : 'badge-normal',
    'Proses' : 'badge-bocor',
    'Selesai': 'badge-saving',
    'Batal'  : 'badge-dilepas',
  };

  tbody.innerHTML = res.data.length ? res.data.map(r => `
    <tr>
      <td><strong style="color:var(--blue)">${r.no_job}</strong></td>
      <td>${r.motor_label || r.nama_motor || '—'}</td>
      <td>${r.tgl_masuk ? r.tgl_masuk.slice(0,10) : '—'}</td>
      <td>${r.teknisi || '—'}</td>
      <td class="text-center">${r.item_count}</td>
      <td class="text-right" style="font-weight:600;color:var(--sav)">${fRp(r.total_biaya)}</td>
      <td><span class="badge ${statusBadge[r.status]||'badge-normal'}">${r.status}</span></td>
      <td>
        <div style="display:flex;gap:4px">
          <button class="btn btn-ghost btn-sm" onclick="openWindingModal(${r.id})" title="Edit">✏️</button>
          <button class="btn btn-ghost btn-sm" onclick="printWindingDirect(${r.id})" title="Cetak">🖨️</button>
          <button class="btn btn-danger btn-sm" onclick="deleteWindingJob(${r.id},'${r.no_job}')" title="Hapus">🗑️</button>
        </div>
      </td>
    </tr>`).join('') :
    `<tr><td colspan="8"><div class="empty-state"><div class="icon">🧵</div>Belum ada job winding</div></td></tr>`;
}

// ─── Open/Close Winding Modal ──────────────────────────────────
async function openWindingModal(editId = null) {
  _windingEditId = editId;

  // Load master material (cache)
  if (!_windingMasters.length) {
    const rm = await apiFetch(`${WAPI}?action=materials`);
    if (rm.success) _windingMasters = rm.data.filter(m => m.aktif == 1);
  }

  document.getElementById('modal-winding-title').textContent = editId ? 'Edit Job Winding' : 'Job Winding Baru';
  document.getElementById('btn-print-winding').style.display = editId ? 'inline-flex' : 'none';

  if (editId) {
    const res = await apiFetch(`${WAPI}?action=job&id=${editId}`);
    if (!res.success) { toast('Gagal memuat job','error'); return; }
    const j = res.data;
    document.getElementById('wf-nojob').value       = j.no_job;
    document.getElementById('wf-tgl').value         = j.tgl_masuk?.slice(0,10) || '';
    document.getElementById('wf-motor').value       = j.motor_label || j.nama_motor || '';
    document.getElementById('wf-teknisi').value     = j.teknisi || '';
    document.getElementById('wf-status').value      = j.status;
    document.getElementById('wf-tgl-selesai').value = j.tgl_selesai?.slice(0,10) || '';
    document.getElementById('wf-ket').value         = j.keterangan || '';
    renderWindingItems(j.items || []);
  } else {
    // Auto-generate nomor job
    const rn = await apiFetch(`${WAPI}?action=next_no`);
    document.getElementById('wf-nojob').value       = rn.success ? rn.data.no_job : '';
    document.getElementById('wf-tgl').value         = new Date().toISOString().slice(0,10);
    document.getElementById('wf-motor').value       = '';
    document.getElementById('wf-teknisi').value     = '';
    document.getElementById('wf-status').value      = 'Draft';
    document.getElementById('wf-tgl-selesai').value = '';
    document.getElementById('wf-ket').value         = '';
    renderWindingItems([]);
  }

  document.getElementById('modal-winding').classList.add('open');
}

function closeWindingModal() {
  document.getElementById('modal-winding').classList.remove('open');
  _windingEditId = null;
}

// ─── Render tabel item dalam modal ────────────────────────────
function renderWindingItems(items) {
  const tbody = document.getElementById('winding-item-tbody');
  tbody.innerHTML = '';
  if (items.length === 0) {
    // Tambah 5 baris kosong default (dari master)
    const defaults = _windingMasters.slice(0, Math.min(5, _windingMasters.length));
    defaults.forEach(m => addWindingRow(m));
    if (defaults.length === 0) addWindingRow();
  } else {
    items.forEach(it => addWindingRow(null, it));
  }
  calcWindingTotal();
}

let _rowIdx = 0;
function addWindingRow(master = null, existing = null) {
  const idx    = _rowIdx++;
  const tbody  = document.getElementById('winding-item-tbody');
  const tr     = document.createElement('tr');
  tr.dataset.idx = idx;

  // Build material select options
  const opts = _windingMasters.map(m =>
    `<option value="${m.id}" data-harga="${m.harga_satuan}" data-satuan="${m.satuan}"
     ${(existing?.material_id == m.id || master?.id == m.id) ? 'selected' : ''}>${m.nama}</option>`
  ).join('');

  const selId      = existing?.material_id || master?.id   || '';
  const namaCustom = existing?.nama_custom || master?.nama  || '';
  // const qty        = existing?.qty         || '';
  const qty = existing?.qty ? parseFloat(existing.qty).toFixed(2) : '';
  const satuan     = existing?.satuan      || master?.satuan || 'pcs';
  const harga      = existing?.harga_satuan != null ? existing.harga_satuan
                   : (master?.harga_satuan || 0);

  tr.innerHTML = `
    <td style="padding:6px 8px;color:var(--text-2);font-size:12px">${idx+1}</td>
    <td style="padding:4px 6px;min-width:200px">
      <select class="form-control" style="font-size:12px;padding:5px 8px" onchange="onMaterialChange(this,${idx})" data-idx="${idx}">
        <option value="">— Pilih Material —</option>
        ${opts}
        <option value="__custom" ${!selId && namaCustom ? 'selected' : ''}>✏️ Ketik manual...</option>
      </select>
      <input type="text" class="form-control w-custom-${idx}" style="font-size:12px;padding:5px 8px;margin-top:3px;display:${!selId && namaCustom ? 'block' : 'none'}"
             placeholder="Nama material..." value="${namaCustom}">
    </td>
    <td style="padding:4px 6px">
      <input type="number" class="form-control w-qty-${idx}" style="font-size:12px;padding:5px 8px;text-align:right;width:80px"
             placeholder="0" min="0" step="0.001" value="${qty}"
             oninput="calcWindingRow(${idx})">
    </td>
    <td style="padding:4px 6px">
      <input type="text" class="form-control w-sat-${idx}" style="font-size:12px;padding:5px 8px;width:70px;text-align:center"
             value="${satuan}">
    </td>
    <td style="padding:4px 6px">
      <input type="number" class="form-control w-hrg-${idx}" style="font-size:12px;padding:5px 8px;text-align:right;width:130px"
             value="${harga}" min="0" oninput="calcWindingRow(${idx})">
    </td>
    <td style="padding:4px 8px;text-align:right;font-weight:600;min-width:120px" id="w-sub-${idx}">Rp 0</td>
    <td style="padding:4px 6px;text-align:center">
      <button style="border:none;background:none;cursor:pointer;color:var(--cm);font-size:16px;padding:2px 6px" onclick="removeWindingRow(this)">×</button>
    </td>`;
  tbody.appendChild(tr);
  calcWindingRow(idx);
}

function onMaterialChange(sel, idx) {
  const opt    = sel.options[sel.selectedIndex];
  const custom = document.querySelector(`.w-custom-${idx}`);
  if (sel.value === '__custom') {
    if (custom) custom.style.display = 'block';
    return;
  }
  if (custom) custom.style.display = 'none';
  if (opt && opt.dataset.harga) {
    const hrgEl = document.querySelector(`.w-hrg-${idx}`);
    const satEl = document.querySelector(`.w-sat-${idx}`);
    if (hrgEl) hrgEl.value = opt.dataset.harga;
    if (satEl) satEl.value = opt.dataset.satuan || 'pcs';
    calcWindingRow(idx);
  }
}

function calcWindingRow(idx) {
  const qty  = parseFloat(document.querySelector(`.w-qty-${idx}`)?.value) || 0;
  const hrg  = parseInt(document.querySelector(`.w-hrg-${idx}`)?.value)   || 0;
  const sub  = Math.round(qty * hrg);
  const el   = document.getElementById(`w-sub-${idx}`);
  if (el) el.textContent = fRpFull(sub);
  calcWindingTotal();
}

function calcWindingTotal() {
  let total = 0;
  document.querySelectorAll('#winding-item-tbody tr').forEach(tr => {
    const idx = tr.dataset.idx;
    const qty = parseFloat(document.querySelector(`.w-qty-${idx}`)?.value) || 0;
    const hrg = parseInt(document.querySelector(`.w-hrg-${idx}`)?.value)   || 0;
    total += Math.round(qty * hrg);
  });
  const el = document.getElementById('winding-grand-total');
  if (el) { el.textContent = fRpFull(total); el.style.color = total > 0 ? 'var(--sav)' : 'var(--text-2)'; }
}

function removeWindingRow(btn) {
  btn.closest('tr').remove();
  calcWindingTotal();
}

function fillAllMaterials() {
  document.getElementById('winding-item-tbody').innerHTML = '';
  _rowIdx = 0;
  _windingMasters.filter(m => m.aktif == 1).forEach(m => addWindingRow(m));
  calcWindingTotal();
}

// ─── Collect items dari tabel ──────────────────────────────────
function collectWindingItems() {
  const items = [];
  document.querySelectorAll('#winding-item-tbody tr').forEach(tr => {
    const idx = tr.dataset.idx;
    const sel = tr.querySelector('select');
    const qty = parseFloat(document.querySelector(`.w-qty-${idx}`)?.value) || 0;
    if (qty <= 0) return;

    const matId = sel?.value && sel.value !== '__custom' ? parseInt(sel.value) : null;
    const custom = document.querySelector(`.w-custom-${idx}`)?.value?.trim() || null;
    items.push({
      material_id: matId,
      nama_custom: matId ? null : custom,
      satuan:      document.querySelector(`.w-sat-${idx}`)?.value || 'pcs',
      qty,
      harga_satuan: parseInt(document.querySelector(`.w-hrg-${idx}`)?.value) || 0,
    });
  });
  return items;
}

// ─── Submit job ────────────────────────────────────────────────
async function submitWindingJob() {
  const noJob = document.getElementById('wf-nojob').value.trim();
  const tgl   = document.getElementById('wf-tgl').value;
  if (!noJob || !tgl) { toast('No. Job dan Tgl Masuk wajib diisi','error'); return; }

  const motorRaw = document.getElementById('wf-motor').value.trim();
  const payload  = {
    action:       'save_job',
    id:           _windingEditId || undefined,
    no_job:       noJob,
    id_motor_ext: motorRaw,
    nama_motor:   motorRaw,
    tgl_masuk:    tgl,
    tgl_selesai:  document.getElementById('wf-tgl-selesai').value || null,
    teknisi:      document.getElementById('wf-teknisi').value.trim(),
    status:       document.getElementById('wf-status').value,
    keterangan:   document.getElementById('wf-ket').value.trim(),
    items:        collectWindingItems(),
    dept_id:      auth.activeDept?.id || null,
  };

  const btn = document.getElementById('btn-save-winding');
  btn.disabled = true; btn.textContent = 'Menyimpan...';

  const res = await apiFetch(WAPI, { method:'POST', body: JSON.stringify(payload) });
  btn.disabled = false; btn.textContent = '💾 Simpan Job';

  if (res.success) {
    toast(res.message, 'success');
    closeWindingModal();
    loadWindingPage();
  } else {
    toast(res.message || 'Gagal menyimpan','error');
  }
}

async function deleteWindingJob(id, noJob) {
  if (!confirm(`Hapus job "${noJob}"? Data material di dalamnya juga akan terhapus.`)) return;
  const res = await apiFetch(`${WAPI}?action=job&id=${id}`, { method:'DELETE' });
  if (res.success) { toast(res.message,'success'); loadWindingPage(); }
  else             { toast(res.message||'Gagal','error'); }
}

// ─── Print / Cetak ─────────────────────────────────────────────
async function printWindingDirect(id) {
  const res = await apiFetch(`${WAPI}?action=job&id=${id}`);
  if (!res.success) { toast('Gagal memuat data cetak','error'); return; }
  printWindingDoc(res.data);
}

function printWindingJob() {
  const noJob  = document.getElementById('wf-nojob').value;
  const motor  = document.getElementById('wf-motor').value;
  const tgl    = document.getElementById('wf-tgl').value;
  const items  = collectWindingItems();
  let total = 0;
  items.forEach(it => { total += Math.round(it.qty * it.harga_satuan); });
  printWindingDoc({ no_job: noJob, nama_motor: motor, tgl_masuk: tgl,
    teknisi: document.getElementById('wf-teknisi').value,
    status:  document.getElementById('wf-status').value,
    items, total_biaya: total });
}

function printWindingDoc(job) {
  const rows = (job.items||[]).map((it,i) => `
    <tr>
      <td style="padding:5px 8px;border:1px solid #ddd;text-align:center">${i+1}</td>
      <td style="padding:5px 8px;border:1px solid #ddd">${it.nama_display||it.nama_custom||'—'}</td>
      <td style="padding:5px 8px;border:1px solid #ddd;text-align:right">${parseFloat(it.qty).toFixed(2)}</td>
      <td style="padding:5px 8px;border:1px solid #ddd;text-align:center">${it.satuan}</td>
      <td style="padding:5px 8px;border:1px solid #ddd;text-align:right">${parseInt(it.harga_satuan).toLocaleString('id-ID')}</td>
      <td style="padding:5px 8px;border:1px solid #ddd;text-align:right;font-weight:600">${Math.round(it.qty*it.harga_satuan).toLocaleString('id-ID')}</td>
    </tr>`).join('');

  const html = `<!DOCTYPE html><html><head><meta charset="UTF-8">
  <title>Winding ${job.no_job}</title>
  <style>body{font-family:Arial,sans-serif;font-size:13px;margin:20px}
    h2{margin:0 0 4px}table{width:100%;border-collapse:collapse}
    th{background:#1B3A6B;color:#fff;padding:7px 8px;text-align:left;border:1px solid #ddd}
    .total{background:#F0F8FF;font-weight:700}
    @media print{body{margin:10mm}}</style></head>
  <body>
  <h2>FORM MATERIAL WINDING MOTOR</h2>
  <p style="margin:0 0 12px;color:#666">PT Pulau Sambu Kuala Enok</p>
  <table style="margin-bottom:12px;border:1px solid #ddd;width:auto">
    <tr><td style="padding:4px 10px"><b>No. Job</b></td><td style="padding:4px 10px">${job.no_job}</td>
        <td style="padding:4px 10px"><b>Motor</b></td><td style="padding:4px 10px">${job.nama_motor||job.motor_label||'—'}</td></tr>
    <tr><td style="padding:4px 10px"><b>Tgl Masuk</b></td><td style="padding:4px 10px">${job.tgl_masuk?.slice(0,10)||'—'}</td>
        <td style="padding:4px 10px"><b>Teknisi</b></td><td style="padding:4px 10px">${job.teknisi||'—'}</td></tr>
    <tr><td style="padding:4px 10px"><b>Status</b></td><td style="padding:4px 10px">${job.status||'—'}</td>
        <td colspan="2"></td></tr>
  </table>
  <table><thead><tr>
    <th style="width:35px">No.</th><th>Material</th><th style="width:80px;text-align:right">Qty</th>
    <th style="width:70px;text-align:center">Satuan</th>
    <th style="width:130px;text-align:right">Harga/Satuan</th>
    <th style="width:130px;text-align:right">Subtotal (Rp)</th>
  </tr></thead><tbody>${rows}</tbody>
  <tfoot><tr class="total">
    <td colspan="5" style="padding:7px 8px;border:1px solid #ddd;text-align:right">TOTAL</td>
    <td style="padding:7px 8px;border:1px solid #ddd;text-align:right">${parseInt(job.total_biaya||0).toLocaleString('id-ID')}</td>
  </tr></tfoot></table>
  <p style="margin-top:40px;font-size:11px;color:#888">Dicetak: ${new Date().toLocaleString('id-ID')}</p>
  <script>window.onload=()=>window.print()<\/script>
  </body></html>`;

  const w = window.open('','_blank','width=800,height=600');
  w.document.write(html);
  w.document.close();
}

// ════════════════════════════════════════════════════════════════
// SETTINGS: TAB MATERIAL
// ════════════════════════════════════════════════════════════════

// [switchTab hook merged]

async function loadMaterialTable() {
  const tbody = document.getElementById('material-tbody');
  if (!tbody) return;
  tbody.innerHTML = '<tr><td colspan="7" class="text-center" style="padding:24px"><span class="spinner"></span></td></tr>';
  const res = await apiFetch(MAPI);
  if (!res.success) { tbody.innerHTML = '<tr><td colspan="7">Gagal memuat</td></tr>'; return; }

  tbody.innerHTML = res.data.map(r => `
    <tr>
      <td><strong>${r.nama}</strong></td>
      <td class="text-center">${r.satuan}</td>
      <td class="text-right" style="color:var(--navy);font-weight:600">${fRpFull(r.harga_satuan)}</td>
      <td style="font-size:12px;color:var(--text-2)">${r.keterangan||'—'}</td>
      <td class="text-center">
        <span class="badge ${r.aktif=='1'||r.aktif===1?'badge-saving':'badge-dilepas'}">
          ${r.aktif=='1'||r.aktif===1?'Aktif':'Nonaktif'}
        </span>
      </td>
      <td class="text-center">${r.urutan}</td>
      <td>
        <div style="display:flex;gap:4px">
          <button class="btn btn-ghost btn-sm" onclick="openMaterialModal(${r.id})">✏️ Edit</button>
          <button class="btn btn-danger btn-sm" onclick="deleteMaterial(${r.id},'${r.nama.replace(/'/g,"\\'")}')">🗑️</button>
        </div>
      </td>
    </tr>`).join('');
}

async function openMaterialModal(id = null) {
  _materialEditId = id;
  document.getElementById('modal-material-title').textContent = id ? 'Edit Material' : 'Tambah Material';
  if (id) {
    const res = await apiFetch(`${MAPI}?id=${id}`);
    // GET semua lalu cari by id (endpoint GET mengembalikan semua)
    const all = await apiFetch(MAPI);
    const d   = all.success ? all.data.find(m => m.id == id) : null;
    if (!d) { toast('Data tidak ditemukan','error'); return; }
    document.getElementById('fm-nama').value    = d.nama;
    document.getElementById('fm-satuan').value  = d.satuan;
    document.getElementById('fm-harga').value   = d.harga_satuan;
    document.getElementById('fm-ket').value     = d.keterangan || '';
    document.getElementById('fm-urutan').value  = d.urutan;
    document.getElementById('fm-aktif').checked = (d.aktif == 1);
  } else {
    document.getElementById('fm-nama').value    = '';
    document.getElementById('fm-satuan').value  = 'pcs';
    document.getElementById('fm-harga').value   = 0;
    document.getElementById('fm-ket').value     = '';
    document.getElementById('fm-urutan').value  = 0;
    document.getElementById('fm-aktif').checked = true;
  }
  document.getElementById('modal-material').classList.add('open');
}

function closeMaterialModal() {
  document.getElementById('modal-material').classList.remove('open');
  _materialEditId = null;
}

async function submitMaterial() {
  const nama = document.getElementById('fm-nama').value.trim();
  if (!nama) { toast('Nama material wajib diisi','error'); return; }
  const payload = {
    nama,
    satuan:       document.getElementById('fm-satuan').value,
    harga_satuan: parseInt(document.getElementById('fm-harga').value) || 0,
    keterangan:   document.getElementById('fm-ket').value.trim(),
    urutan:       parseInt(document.getElementById('fm-urutan').value) || 0,
    aktif:        document.getElementById('fm-aktif').checked ? 1 : 0,
  };
  const btn = document.getElementById('btn-save-material');
  btn.disabled = true; btn.textContent = 'Menyimpan...';

  let res;
  if (_materialEditId) {
    res = await apiFetch(`${MAPI}?id=${_materialEditId}`, { method:'PUT', body: JSON.stringify(payload) });
  } else {
    res = await apiFetch(MAPI, { method:'POST', body: JSON.stringify(payload) });
  }

  btn.disabled = false; btn.textContent = '💾 Simpan';
  if (res.success) {
    toast(res.message, 'success');
    closeMaterialModal();
    loadMaterialTable();
    _windingMasters = []; // Reset cache agar next job load ulang
  } else {
    toast(res.message||'Gagal menyimpan','error');
  }
}

async function deleteMaterial(id, nama) {
  if (!confirm(`Hapus material "${nama}"?`)) return;
  const res = await apiFetch(`${MAPI}?id=${id}`, { method:'DELETE' });
  if (res.success) { toast(res.message,'success'); loadMaterialTable(); }
  else             { toast(res.message||'Gagal','error'); }
}

// ════════════════════════════════════════════════════════════════
// JAM OPERASIONAL MESIN
// ════════════════════════════════════════════════════════════════

const JAPI = 'api/jam_operasional.php';
let _joAutoRefresh = null;
let _joDebounce    = null;

// ─── Load halaman utama ────────────────────────────────────────
async function loadJamOpsPage() {
  await Promise.all([loadJamSummary(), loadJamOps(), loadJamAreaRekap()]);
  populateJamAreaFilter();
  startJamAutoRefresh();
}

async function loadJamSummary() {
  // Baca filter aktif — KPI card harus mencerminkan area/ket yang sedang dipilih
  const area   = document.getElementById('jo-filter-area')?.value  || '';
  const ket    = document.getElementById('jo-filter-ket')?.value   || '';
  const params = new URLSearchParams({ action: 'summary' });
  if (area) params.set('area', area);
  if (ket)  params.set('ket',  ket);

  const res = await apiFetch(`${JAPI}?${params}`);
  if (!res.success) return;
  const d = res.data;
  document.getElementById('jo-kpi-total').textContent = d.total_motor || 0;
  document.getElementById('jo-kpi-nyala').textContent = d.sedang_nyala || 0;
  document.getElementById('jo-kpi-onsch').textContent = (parseInt(d.on_schedule||0) + parseInt(d.over_target||0));
  document.getElementById('jo-kpi-under').textContent = d.under_target || 0;
  document.getElementById('jo-kpi-avg').textContent   = (parseFloat(d.avg_jam)||0).toFixed(0) + ' jam';

  // Badge di nav
  const badge = document.getElementById('nav-badge-nyala');
  if (badge) {
    badge.textContent = d.sedang_nyala || 0;
    badge.style.display = parseInt(d.sedang_nyala) > 0 ? 'inline-block' : 'none';
  }

  // Update timestamp
  const ts = document.getElementById('jo-last-update');
  if (ts) ts.textContent = 'Update: ' + new Date().toLocaleTimeString('id-ID');
}

function debounceJamOps() {
  clearTimeout(_joDebounce);
  _joDebounce = setTimeout(loadJamOps, 350);
}

async function loadJamOps() {
  const tbody  = document.getElementById('jam-ops-tbody');
  if (!tbody) return;
  const area   = document.getElementById('jo-filter-area')?.value  || '';
  const ket    = document.getElementById('jo-filter-ket')?.value   || '';
  const search = document.getElementById('jo-filter-search')?.value|| '';

  tbody.innerHTML = '<tr><td colspan="10" class="text-center" style="padding:28px"><span class="spinner"></span></td></tr>';

  const params = new URLSearchParams({ action:'rekap' });
  if (area)   params.set('area', area);
  if (ket)    params.set('ket', ket);
  if (search) params.set('search', search);

  const res = await apiFetch(`${JAPI}?${params}`);
  if (!res.success) {
    tbody.innerHTML = '<tr><td colspan="10" class="text-center">Gagal memuat data. Pastikan tabel <code>v_jam_operasional</code> sudah dibuat dari database.sql</td></tr>';
    return;
  }

  document.getElementById('jo-count').textContent = res.data.length + ' motor';

  const ketBadge = {
    'Over Target':  '<span class="badge badge-over">▲ Over Target</span>',
    'On Schedule':  '<span class="badge badge-onsch">✓ On Schedule</span>',
    'Under Target': '<span class="badge badge-under">▼ Under Target</span>',
  };

  tbody.innerHTML = res.data.length ? res.data.map(r => {
    const pct    = r.sch_jam > 0 ? Math.min(Math.round(r.operasional_jam / r.sch_jam * 100), 120) : 0;
    const cls    = r.ket === 'Over Target' ? 'over' : r.ket === 'On Schedule' ? 'onsch' : 'under';
    const nyala  = parseInt(r.sedang_nyala) > 0;
    const devClr = parseFloat(r.deviasi) >= 0 ? 'var(--pdm)' : 'var(--cm)';
    const lastUpd = r.last_update ? new Date(r.last_update).toLocaleString('id-ID',{dateStyle:'short',timeStyle:'short'}) : '—';

    return `<tr>
      <td><span class="status-dot ${nyala?'nyala':'mati'}">${nyala?'Nyala':'Mati'}</span></td>
      <td><strong>${r.id_motor}</strong></td>
      <td style="font-size:12px">${r.area}</td>
      <td style="font-size:12px">${r.tipe_mesin}</td>
      <td class="text-right">
        <strong>${parseFloat(r.operasional_jam).toLocaleString('id-ID',{minimumFractionDigits:1,maximumFractionDigits:1})}</strong>
        <div class="progress-bar-wrap" style="margin-top:3px">
          <div class="progress-bar-fill ${cls}" style="width:${Math.min(pct,100)}%"></div>
        </div>
        <small style="color:var(--text-2)">${pct}%</small>
      </td>
      <td class="text-right" style="color:var(--gray);font-size:12px">
        ±${parseFloat(r.ref_jam||250).toLocaleString('id-ID',{minimumFractionDigits:0})}
      </td>
      <td class="text-right">${parseFloat(r.sch_jam).toLocaleString('id-ID',{minimumFractionDigits:0})}</td>
      <td class="text-right" style="color:${devClr};font-weight:600">
        ${parseFloat(r.deviasi)>=0?'+':''}${parseFloat(r.deviasi).toLocaleString('id-ID',{minimumFractionDigits:1,maximumFractionDigits:1})}
      </td>
      <td>${ketBadge[r.ket]||r.ket}</td>
      <td style="font-size:11px;color:var(--text-2)">${lastUpd}</td>
      <td>
        <div style="display:flex;gap:4px">
          <button class="btn btn-ghost btn-sm"
            onclick="openJamEdit(${r.motor_id},'${r.id_motor}',${r.operasional_jam},${r.sch_jam},${r.ref_jam||250},'${r.last_update||''}')"
            title="Edit jam operasional">✏️</button>
          <button class="btn btn-ghost btn-sm" onclick="openJamDetail(${r.motor_id},'${r.id_motor}')" title="Detail log">📋</button>
        </div>
      </td>
    </tr>`;
  }).join('') :
  `<tr><td colspan="10"><div class="empty-state"><div class="icon">⏱️</div>Belum ada data jam operasional</div></td></tr>`;
}

async function loadJamAreaRekap() {
  const tbody = document.getElementById('jam-area-tbody');
  if (!tbody) return;

  const area = document.getElementById('jo-filter-area')?.value  || '';
  const ket  = document.getElementById('jo-filter-ket')?.value   || '';
  // Rekap area hanya filter by area — ket dipakai untuk highlight kolom di frontend
  // bukan filter WHERE agar semua breakdown Over/On/Under tetap tampil per area
  const params = new URLSearchParams({ action: 'rekap_area' });
  if (area) params.set('area', area);

  tbody.innerHTML = `<tr><td colspan="9" class="text-center" style="padding:20px"><span class="spinner"></span></td></tr>`;
  const res = await apiFetch(`${JAPI}?${params}`);
  if (!res.success) {
    tbody.innerHTML = `<tr><td colspan="9" class="text-center" style="padding:20px;color:var(--text-2)">⚠️ Gagal memuat rekap area</td></tr>`;
    return;
  }
  if (!res.data.length) {
    tbody.innerHTML = `<tr><td colspan="9" class="text-center" style="padding:20px;color:var(--text-2)">Tidak ada data untuk filter ini</td></tr>`;
    return;
  }

  // Highlight kolom sesuai filter ket yang aktif
  const hlOver  = ket === 'Over Target'  ? 'background:var(--pdm-bg,#e8f8f0);font-weight:700' : '';
  const hlOn    = ket === 'On Schedule'  ? 'background:var(--onsch-bg,#e8f4fd);font-weight:700' : '';
  const hlUnder = ket === 'Under Target' ? 'background:var(--cm-bg,#fdf0f0);font-weight:700'   : '';

  tbody.innerHTML = res.data.map(r => `
    <tr>
      <td><strong>${r.area}</strong></td>
      <td class="text-center">${r.total_motor}</td>
      <td class="text-center">
        <span style="color:#27AE60;font-weight:600">${r.nyala}</span>
        <span style="color:var(--text-2);font-size:11px"> nyala</span>
      </td>
      <td class="text-right">${parseFloat(r.avg_jam||0).toFixed(1)} jam</td>
      <td class="text-right">${parseFloat(r.avg_sch||0).toFixed(0)} jam</td>
      <td class="text-right" style="color:${parseFloat(r.avg_deviasi||0)>=0?'var(--pdm)':'var(--cm)'}">
        ${parseFloat(r.avg_deviasi||0)>=0?'+':''}${parseFloat(r.avg_deviasi||0).toFixed(1)}
      </td>
      <td class="text-center" style="${hlOver}"><span class="badge badge-over">${r.over_t}</span></td>
      <td class="text-center" style="${hlOn}"><span class="badge badge-onsch">${r.on_sch}</span></td>
      <td class="text-center" style="${hlUnder}"><span class="badge badge-under">${r.under_t}</span></td>
    </tr>`).join('');
}

async function populateJamAreaFilter() {
  const sel = document.getElementById('jo-filter-area');
  if (!sel || sel.options.length > 1) return;
  const res = await apiFetch(`${JAPI}?action=areas`);
  if (res.success) {
    res.data.forEach(a => sel.innerHTML += `<option value="${a}">${a}</option>`);
  }
}

// ─── Auto-refresh setiap 30 detik ─────────────────────────────
function startJamAutoRefresh() {
  if (_joAutoRefresh) clearInterval(_joAutoRefresh);
  _joAutoRefresh = setInterval(() => {
    if (state.page === 'jam_ops') {
      loadJamSummary();
      loadJamOps();
      loadJamAreaRekap();
    } else {
      clearInterval(_joAutoRefresh);
    }
  }, 30000);
}

// ─── Detail log motor ─────────────────────────────────────────
async function openJamDetail(motorId, idMotor) {
  document.getElementById('modal-jam-detail-title').textContent = `Log Operasional: ${idMotor}`;
  document.getElementById('modal-jam-detail').classList.add('open');
  document.getElementById('jam-detail-info').innerHTML = '<span class="spinner"></span>';
  document.getElementById('jam-detail-tbody').innerHTML = '<tr><td colspan="6" class="text-center"><span class="spinner"></span></td></tr>';

  const res = await apiFetch(`${JAPI}?action=detail&id=${motorId}`);
  if (!res.success) { toast('Gagal memuat detail','error'); return; }
  const d = res.data;

  const pct = d.sch_jam > 0 ? Math.min(Math.round(d.operasional_jam / d.sch_jam * 100), 120) : 0;
  document.getElementById('jam-detail-info').innerHTML = `
    <div class="kpi-card blue" style="padding:12px">
      <div class="kpi-label">Operasional</div>
      <div class="kpi-value" style="font-size:18px">${parseFloat(d.operasional_jam||0).toFixed(1)} jam</div>
      <div class="kpi-sub">${pct}% dari target</div>
    </div>
    <div class="kpi-card amber" style="padding:12px">
      <div class="kpi-label">Target (Sch)</div>
      <div class="kpi-value" style="font-size:18px">${parseFloat(d.sch_jam||0).toFixed(0)} jam</div>
      <div class="kpi-sub">${d.target?.periode||'TAHUNAN'}</div>
    </div>
    <div class="kpi-card ${parseFloat(d.deviasi||0)>=0?'green':'red'}" style="padding:12px">
      <div class="kpi-label">Deviasi</div>
      <div class="kpi-value" style="font-size:18px">${parseFloat(d.deviasi||0)>=0?'+':''}${parseFloat(d.deviasi||0).toFixed(1)}</div>
      <div class="kpi-sub">${d.ket||'—'}</div>
    </div>`;

  const sumberBadge = { NODERED:'badge-bocor', MANUAL:'badge-normal', IMPORT:'badge-saving' };
  document.getElementById('jam-detail-tbody').innerHTML = (d.logs||[]).length ?
    (d.logs||[]).map(l => `<tr>
      <td style="font-size:12px">${l.jam_nyala ? new Date(l.jam_nyala).toLocaleString('id-ID') : '—'}</td>
      <td style="font-size:12px">${l.jam_mati  ? new Date(l.jam_mati).toLocaleString('id-ID')  : '<span style="color:var(--pdm)">Sedang Nyala</span>'}</td>
      <td class="text-right">${l.durasi_menit !== null ? l.durasi_menit + ' mnt' : '—'}</td>
      <td><span class="badge ${sumberBadge[l.sumber]||'badge-normal'}">${l.sumber}</span></td>
      <td style="font-size:11px;color:var(--text-2)">${l.plc_tag||'—'}</td>
      <td>
        <button class="btn btn-danger btn-sm" onclick="deleteJamLog(${l.id},${motorId},'${idMotor}')">🗑️</button>
      </td>
    </tr>`).join('') :
    '<tr><td colspan="6" class="text-center" style="padding:20px">Belum ada log sesi</td></tr>';
}

function closeJamDetail() {
  document.getElementById('modal-jam-detail').classList.remove('open');
}

async function deleteJamLog(logId, motorId, idMotor) {
  if (!confirm('Hapus log sesi ini?')) return;
  const res = await apiFetch(`${JAPI}?action=del_log&id=${logId}`, { method:'DELETE' });
  if (res.success) { toast('Log dihapus','success'); openJamDetail(motorId, idMotor); }
  else             { toast(res.message||'Gagal','error'); }
}

// ─── Set target jam ────────────────────────────────────────────
async function openSetTarget(motorId, schJam, idMotor) {
  const newSch = prompt(`Set target jam untuk motor ${idMotor}:`, schJam);
  if (newSch === null) return;
  const val = parseFloat(newSch);
  if (isNaN(val) || val <= 0) { toast('Nilai tidak valid','error'); return; }
  const res = await apiFetch(`${JAPI}?action=set_target`, {
    method:'POST', body: JSON.stringify({ motor_id: motorId, sch_jam: val, periode:'TAHUNAN' })
  });
  if (res.success) { toast('Target berhasil disimpan','success'); loadJamOps(); }
  else             { toast(res.message||'Gagal','error'); }
}

// ─── Modal Edit Jam Operasional ───────────────────────────────
function openJamEdit(motorId, idMotor, opsJam, schJam, refJam, lastUpdate) {
  document.getElementById('je-motor-id').value     = motorId;
  document.getElementById('je-motor-label').value  = idMotor;
  document.getElementById('je-ops-jam').value      = parseFloat(opsJam)||0;
  document.getElementById('je-sch-jam').value      = parseFloat(schJam)||20750;
  document.getElementById('je-ref-jam').value      = parseFloat(refJam)||250;
  document.getElementById('modal-jam-edit-title').textContent = `Edit: ${idMotor}`;

  // Set last update
  if (lastUpdate && lastUpdate !== 'null' && lastUpdate !== '') {
    const dt = new Date(lastUpdate);
    const local = new Date(dt.getTime() - dt.getTimezoneOffset()*60000)
                    .toISOString().slice(0,16);
    document.getElementById('je-last-update').value = local;
  } else {
    document.getElementById('je-last-update').value = '';
  }

  calcJamDeviasi();
  document.getElementById('modal-jam-edit').classList.add('open');
}

function closeJamEdit() {
  document.getElementById('modal-jam-edit').classList.remove('open');
}

function calcJamDeviasi() {
  const ops = parseFloat(document.getElementById('je-ops-jam')?.value)||0;
  const sch = parseFloat(document.getElementById('je-sch-jam')?.value)||20750;
  const ref = parseFloat(document.getElementById('je-ref-jam')?.value)||250;
  const dev = ops - sch;

  let ket, ketColor;
  if (dev >= ref)       { ket = '▲ Over Target';  ketColor = 'var(--pdm)'; }
  else if (dev < -ref)  { ket = '▼ Under Target'; ketColor = 'var(--cm)'; }
  else                  { ket = '✓ On Schedule';  ketColor = 'var(--blue)'; }

  const devEl = document.getElementById('je-prev-deviasi');
  const ketEl = document.getElementById('je-prev-ket');
  if (devEl) {
    devEl.textContent = (dev >= 0 ? '+' : '') + dev.toLocaleString('id-ID',{minimumFractionDigits:1,maximumFractionDigits:1}) + ' jam';
    devEl.style.color = dev >= 0 ? 'var(--pdm)' : 'var(--cm)';
  }
  if (ketEl) {
    ketEl.textContent  = ket;
    ketEl.style.color  = ketColor;
    ketEl.style.fontWeight = '700';
  }
}

async function submitJamEdit() {
  const motorId = document.getElementById('je-motor-id').value;
  const opsJam  = parseFloat(document.getElementById('je-ops-jam').value)||0;
  const schJam  = parseFloat(document.getElementById('je-sch-jam').value)||20750;
  const refJam  = parseFloat(document.getElementById('je-ref-jam').value)||250;
  const luVal   = document.getElementById('je-last-update').value;

  if (!motorId)       { toast('Motor tidak valid','error'); return; }
  if (opsJam < 0)     { toast('Operasional jam tidak boleh negatif','error'); return; }
  if (schJam <= 0)    { toast('Sch jam harus > 0','error'); return; }
  if (refJam <= 0)    { toast('Ref harus > 0','error'); return; }

  const btn = document.getElementById('btn-save-jam-edit');
  btn.disabled = true; btn.textContent = 'Menyimpan...';

  const payload = {
    motor_id:        parseInt(motorId),
    operasional_jam: opsJam,
    sch_jam:         schJam,
    ref_jam:         refJam,
    last_update:     luVal ? luVal.replace('T',' ') + ':00' : null,
  };

  const res = await apiFetch(`${JAPI}?action=edit_ops`, { method:'POST', body: JSON.stringify(payload) });
  btn.disabled = false; btn.textContent = '💾 Simpan';

  if (res.success) {
    toast('Data berhasil disimpan', 'success');
    closeJamEdit();
    loadJamOpsPage();
  } else {
    toast(res.message || 'Gagal menyimpan', 'error');
  }
}

// ─── Modal input manual ────────────────────────────────────────
async function openJamManualModal() {
  // Populate motor dropdown
  const sel = document.getElementById('jm-motor');
  if (sel.options.length <= 1) {
    const res = await apiFetch(`${API}?ref_motors=1`) || await apiFetch(API);
    if (res.success && res.data) {
      res.data.slice(0,200).forEach(m => {
        sel.innerHTML += `<option value="${m.id}">[${m.area_nama}] ${m.id_motor} — ${m.tipe_mesin_nama}</option>`;
      });
    }
  }
  document.getElementById('jm-mode').value = 'total';
  document.getElementById('jm-jam-total').value = 0;
  toggleJamMode();
  document.getElementById('modal-jam-manual').classList.add('open');
}

function closeJamManualModal() {
  document.getElementById('modal-jam-manual').classList.remove('open');
}

function toggleJamMode() {
  const mode = document.getElementById('jm-mode').value;
  document.getElementById('jm-total-group').style.display  = mode==='total' ? 'flex' : 'none';
  document.getElementById('jm-sesi-group').style.display   = mode==='sesi'  ? 'block': 'none';
}

async function submitJamManual() {
  const motorId = document.getElementById('jm-motor').value;
  if (!motorId) { toast('Pilih motor terlebih dahulu','error'); return; }
  const mode = document.getElementById('jm-mode').value;
  let payload = { motor_id: parseInt(motorId) };

  if (mode === 'total') {
    const jam = parseFloat(document.getElementById('jm-jam-total').value)||0;
    if (jam <= 0) { toast('Jam operasional harus > 0','error'); return; }
    payload.jam_total = jam;
  } else {
    payload.jam_nyala = document.getElementById('jm-nyala').value;
    payload.jam_mati  = document.getElementById('jm-mati').value;
    if (!payload.jam_nyala) { toast('Waktu nyala wajib diisi','error'); return; }
  }

  const btn = document.getElementById('btn-save-jam');
  btn.disabled = true; btn.textContent = 'Menyimpan...';

  const res = await apiFetch(`${JAPI}?action=log_manual`, { method:'POST', body: JSON.stringify(payload) });
  btn.disabled = false; btn.textContent = '💾 Simpan';

  if (res.success) {
    toast('Data jam berhasil disimpan','success');
    closeJamManualModal();
    loadJamOpsPage();
  } else {
    toast(res.message||'Gagal menyimpan','error');
  }
}

// ════════════════════════════════════════════════════════════════
// AUTH, MULTI-DEPT, RBAC, SIDEBAR, THEME
// ════════════════════════════════════════════════════════════════

// ─── App entry point ──────────────────────────────────────────
async function initApp() {
  // Cek session yang tersimpan
  const saved = localStorage.getItem('cmpd_session');
  if (saved) auth.sessionId = saved;

  const res = await apiFetch(`${AAPI}?action=me`);
  if (res.success && res.data) {
    auth.user  = res.data;
    auth.depts = res.data.depts || [];
    applyTheme(res.data.theme || 'light');
    showDashboard();
  } else {
    showLogin();
  }
}

// ─── Login ────────────────────────────────────────────────────
function showLogin() {
  document.getElementById('login-screen').style.display = 'block';
  document.querySelector('.app').style.display = 'none';
  setTimeout(() => document.getElementById('login-username').focus(), 100);
}

function showDashboard() {
  document.getElementById('login-screen').style.display = 'none';
  document.querySelector('.app').style.display = 'flex';
  buildSidebar();      // set auth.activeDept lewat setActiveDeptSilent — TIDAK trigger loadPage
  checkSidebarSize();
  initDashboard();     // navigate('dashboard') → loadPage → refreshRefs + loadDashboard
}

async function doLogin() {
  const username = document.getElementById('login-username').value.trim();
  const password = document.getElementById('login-password').value;
  const errEl    = document.getElementById('login-error');
  const btn      = document.getElementById('btn-login');

  if (!username || !password) {
    errEl.textContent = 'Username dan password wajib diisi';
    errEl.style.display = 'block'; return;
  }

  btn.disabled = true; btn.textContent = '⏳ Memproses...';
  errEl.style.display = 'none';

  const res = await apiFetch(`${AAPI}?action=login`, {
    method: 'POST',
    body: JSON.stringify({ username, password })
  });

  btn.disabled = false; btn.textContent = '🔐 Masuk';

  if (res.success) {
    auth.user      = res.data;
    auth.depts     = res.data.depts || [];
    auth.sessionId = res.data.session_id;
    if (res.data.session_id) localStorage.setItem('cmpd_session', res.data.session_id);
    applyTheme(res.data.theme || 'light');
    showDashboard();
  } else {
    errEl.textContent = res.message || 'Login gagal';
    errEl.style.display = 'block';
  }
}

function toggleLoginPwd() {
  const inp = document.getElementById('login-password');
  const btn = document.getElementById('btn-show-pwd');
  if (inp.type === 'password') { inp.type = 'text'; btn.textContent = '🙈'; }
  else                         { inp.type = 'password'; btn.textContent = '👁️'; }
}

async function doLogout() {
  if (!confirm('Yakin ingin keluar?')) return;
  await apiFetch(`${AAPI}?action=logout`, {
    method: 'POST',
    body: JSON.stringify({ session_id: auth.sessionId })
  });
  auth.user = null; auth.depts = []; auth.sessionId = null;
  localStorage.removeItem('cmpd_session');
  showLogin();
}

// ─── Sidebar Builder ──────────────────────────────────────────
function buildSidebar() {
  const user = auth.user;
  if (!user) return;

  // User info
  const unEl = document.getElementById('user-name-sidebar');
  const urEl = document.getElementById('user-role-sidebar');
  const avEl = document.getElementById('user-avatar');
  if (unEl) unEl.textContent = user.nama_lengkap;
  if (urEl) urEl.textContent = user.role.toUpperCase();
  if (avEl) avEl.textContent = user.nama_lengkap.charAt(0).toUpperCase();

  // Show/hide admin nav
  const navUsers = document.getElementById('nav-users');
  if (navUsers) navUsers.style.display = (user.role === 'admin' || user.role === 'superadmin') ? 'flex' : 'none';
  // Show topbar dept pill if multiple depts
  const deptPill = document.getElementById('topbar-dept');
  if (deptPill) deptPill.style.display = auth.depts.length > 1 ? 'inline-flex' : 'none';

  // Set dept aktif TANPA trigger loadPage (biar initDashboard yang handle)
  if (auth.depts.length > 0) {
    setActiveDeptSilent(auth.depts[0]);
  }

  // Build menu dropdown dept
  buildDeptMenu();
}

function buildDeptMenu() {
  const menu = document.getElementById('dept-menu');
  if (!menu) return;
  menu.innerHTML = auth.depts.map(d => `
    <div class="sb-dept-item ${auth.activeDept?.id === d.id ? 'active' : ''}"
         onclick="setActiveDept(${JSON.stringify(d).replace(/"/g,'&quot;')})">
      <span class="sb-dept-item-badge" style="background:${d.warna||'#2563EB'}">${d.kode}</span>
      <span>${d.nama}</span>
    </div>`).join('');
}

// ─── setActiveDeptSilent: hanya set dept + update UI, TANPA trigger loadPage ───
// Dipakai oleh buildSidebar() saat inisialisasi awal
function setActiveDeptSilent(dept) {
  if (typeof dept === 'string') dept = JSON.parse(dept);
  auth.activeDept = dept;
  _applyDeptUI(dept);
}

// ─── setActiveDept: set dept + update UI + reload data ──────────────────────
// Dipanggil HANYA saat user klik manual ganti dept di sidebar
function setActiveDept(dept) {
  if (typeof dept === 'string') dept = JSON.parse(dept);
  auth.activeDept = dept;
  _applyDeptUI(dept);

  // Reset semua filter agar tidak ada data antar-dept yang bercampur
  state.filterArea   = '';
  state.filterKet    = '';
  state.filterSearch = '';
  const fa = document.getElementById('filter-area');
  const fk = document.getElementById('filter-ket');
  const fs = document.getElementById('filter-search');
  if (fa) fa.value = '';
  if (fk) fk.value = '';
  if (fs) fs.value = '';

  // Reset cache winding
  _windingMasters = [];

  toast(`Beralih ke: ${dept.nama}`, 'info');

  // Reload halaman aktif dengan dept baru
  loadPage(state.page);
}

// ─── _applyDeptUI: update semua elemen UI yang menampilkan dept aktif ────────
function _applyDeptUI(dept) {
  const dp = document.getElementById('topbar-dept');
  if (dp) { dp.textContent = dept.kode; dp.style.background = dept.warna || '#2563EB'; }

  const badgeEl = document.getElementById('dept-badge-text');
  const nameEl  = document.getElementById('dept-name-text');
  if (badgeEl) { badgeEl.textContent = dept.kode; badgeEl.style.background = dept.warna || '#2563EB'; }
  if (nameEl)  nameEl.textContent = dept.nama;

  const lbl = document.getElementById('area-dept-label');
  if (lbl) lbl.textContent = dept.kode;

  const menu  = document.getElementById('dept-menu');
  const arrow = document.getElementById('dept-arrow');
  if (menu)  menu.style.display = 'none';
  if (arrow) arrow.classList.remove('open');

  buildDeptMenu();
}

function toggleDeptMenu() {
  const menu  = document.getElementById('dept-menu');
  const arrow = document.getElementById('dept-arrow');
  if (!menu) return;
  const isOpen = menu.style.display !== 'none';
  menu.style.display  = isOpen ? 'none' : 'block';
  if (arrow) arrow.classList.toggle('open', !isOpen);
}

// ─── Sidebar Collapse / Responsive ────────────────────────────
function toggleSidebar() {
  const sb = document.getElementById('sidebar');
  const main = document.querySelector('.main');
  if (!sb) return;
  const collapsed = sb.classList.toggle('collapsed');
  if (main) main.classList.toggle('collapsed', collapsed);
  localStorage.setItem('sb_collapsed', collapsed ? '1' : '0');
}

function toggleSidebarMobile() {
  const sb = document.getElementById('sidebar');
  const overlay = document.getElementById('sb-overlay');
  if (!sb) return;
  sb.classList.toggle('mobile-open');
  if (overlay) overlay.classList.toggle('active');
}

function closeSidebarMobile() {
  document.getElementById('sidebar')?.classList.remove('mobile-open');
  document.getElementById('sb-overlay')?.classList.remove('active');
}

function checkSidebarSize() {
  const sb   = document.getElementById('sidebar');
  const main = document.querySelector('.main');
  if (!sb) return;

  if (window.innerWidth <= 768) {
    sb.classList.remove('collapsed', 'mobile-open');
    if (main) { main.classList.remove('collapsed'); main.style.marginLeft = ''; }
    document.getElementById('sb-overlay')?.classList.remove('active');
  } else {
    // Restore desktop collapse state
    const saved = localStorage.getItem('sb_collapsed') === '1';
    if (saved) { sb.classList.add('collapsed'); if (main) main.classList.add('collapsed'); }
    else       { sb.classList.remove('collapsed'); if (main) main.classList.remove('collapsed'); }
  }
}

window.addEventListener('resize', checkSidebarSize);
document.addEventListener('click', e => {
  if (!e.target.closest('#sb-dept')) {
    const m = document.getElementById('dept-menu');
    const a = document.getElementById('dept-arrow');
    if (m) m.style.display = 'none';
    if (a) a.classList.remove('open');
  }
});

// ─── Theme ────────────────────────────────────────────────────
function applyTheme(theme) {
  const isDark = theme === 'dark';
  document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
  const cb = document.getElementById('theme-toggle-cb');
  if (cb) cb.checked = isDark;
}

async function toggleTheme(isDark) {
  const theme = isDark ? 'dark' : 'light';
  applyTheme(theme);
  await apiFetch(`${AAPI}?action=change_theme`, { method:'POST', body: JSON.stringify({theme}) });
}

// Keep openThemeModal as no-op (modal removed, now using toggle)
function openThemeModal()  {}
function closeThemeModal() {}
function selectTheme(t)    { toggleTheme(t === 'dark'); }

async function changePassword() {
  const oldP = document.getElementById('cp-old').value;
  const newP = document.getElementById('cp-new').value;
  if (!oldP || !newP) { toast('Isi password lama dan baru','error'); return; }
  const res = await apiFetch(`${AAPI}?action=change_password`, {
    method:'POST', body: JSON.stringify({ old_password:oldP, new_password:newP })
  });
  if (res.success) {
    toast('Password berhasil diubah','success');
    document.getElementById('cp-old').value = '';
    document.getElementById('cp-new').value = '';
  } else {
    toast(res.message||'Gagal','error');
  }
}

// ─── User Management Page ─────────────────────────────────────
let _allDepts = [];

async function loadUsersPage() {
  await Promise.all([loadUserTable(), loadDeptTable()]);
  // Show add dept btn only for superadmin
  const btnDept = document.getElementById('btn-add-dept');
  if (btnDept) btnDept.style.display = auth.user?.role === 'superadmin' ? 'inline-flex' : 'none';
}

async function loadUserTable() {
  const tbody = document.getElementById('users-tbody');
  if (!tbody) return;
  tbody.innerHTML = '<tr><td colspan="7" class="text-center" style="padding:24px"><span class="spinner"></span></td></tr>';
  const res = await apiFetch(`${AAPI}?action=users`);
  if (!res.success) { tbody.innerHTML = '<tr><td colspan="7" class="text-center">Gagal memuat</td></tr>'; return; }

  const roleColor = { superadmin:'badge-gearbox', admin:'badge-bocor', user:'badge-normal' };
  tbody.innerHTML = res.data.map(u => `
    <tr>
      <td><strong>${u.username}</strong></td>
      <td>${u.nama_lengkap}</td>
      <td><span class="badge ${roleColor[u.role]||'badge-normal'}">${u.role}</span></td>
      <td style="font-size:12px">${u.depts || '—'}</td>
      <td class="text-center">
        <span class="badge ${u.aktif=='1'?'badge-saving':'badge-dilepas'}">${u.aktif=='1'?'Aktif':'Nonaktif'}</span>
      </td>
      <td style="font-size:12px;color:var(--text-2)">${u.last_login ? new Date(u.last_login).toLocaleString('id-ID',{dateStyle:'short',timeStyle:'short'}) : '—'}</td>
      <td>
        <div style="display:flex;gap:4px">
          <button class="btn btn-ghost btn-sm" onclick="openUserModal(${u.id})">✏️</button>
          ${u.username !== 'superadmin' ? `<button class="btn btn-danger btn-sm" onclick="deleteUser(${u.id},'${u.username}')">🗑️</button>` : ''}
        </div>
      </td>
    </tr>`).join('');
}

async function loadDeptTable() {
  const tbody = document.getElementById('depts-tbody');
  if (!tbody) return;
  const res = await apiFetch(`${AAPI}?action=depts`);
  if (!res.success) return;
  _allDepts = res.data;

  tbody.innerHTML = res.data.map(d => `
    <tr>
      <td><span class="badge" style="background:${d.warna||'#1B3A6B'};color:#fff">${d.kode}</span></td>
      <td><strong>${d.nama}</strong></td>
      <td style="font-size:12px;color:var(--text-2)">${d.deskripsi||'—'}</td>
      <td class="text-center"><span class="badge ${d.aktif=='1'?'badge-saving':'badge-dilepas'}">${d.aktif=='1'?'Aktif':'Nonaktif'}</span></td>
      <td>
        ${auth.user?.role==='superadmin' ? `<button class="btn btn-ghost btn-sm" onclick="openDeptModal(${d.id})">✏️</button>` : ''}
      </td>
    </tr>`).join('');
}

// User Modal
let _userEditId = null;
async function openUserModal(id=null) {
  _userEditId = id;
  document.getElementById('modal-user-title').textContent = id ? 'Edit User' : 'Tambah User';
  document.getElementById('mu-pass-hint').textContent = id ? '(kosongkan jika tidak diubah)' : '(wajib)';

  // Load depts for checkboxes
  if (_allDepts.length === 0) {
    const rd = await apiFetch(`${AAPI}?action=depts`);
    if (rd.success) _allDepts = rd.data;
  }

  let checkedIds = [];
  if (id) {
    const res = await apiFetch(`${AAPI}?action=users`);
    const u = res.success ? res.data.find(x=>x.id==id) : null;
    if (u) {
      document.getElementById('mu-username').value = u.username;
      document.getElementById('mu-nama').value     = u.nama_lengkap;
      document.getElementById('mu-email').value    = u.email||'';
      document.getElementById('mu-role').value     = u.role;
      document.getElementById('mu-aktif').value    = u.aktif;
    }
    const ra = await apiFetch(`${AAPI}?action=access&id=${id}`);
    if (ra.success) checkedIds = ra.data.map(Number);
    document.getElementById('mu-password').value = '';
  } else {
    document.getElementById('mu-username').value = '';
    document.getElementById('mu-nama').value=''; document.getElementById('mu-email').value='';
    document.getElementById('mu-role').value='user'; document.getElementById('mu-aktif').value='1';
    document.getElementById('mu-password').value='';
  }

  // Show superadmin option only if current user is superadmin
  document.getElementById('mu-role-sa').style.display = auth.user?.role==='superadmin' ? '' : 'none';

  // Dept checkboxes
  document.getElementById('mu-depts').innerHTML = _allDepts.map(d => `
    <label class="dept-checkbox ${checkedIds.includes(d.id)?'checked':''}">
      <input type="checkbox" value="${d.id}" ${checkedIds.includes(d.id)?'checked':''}
             onchange="this.closest('.dept-checkbox').classList.toggle('checked',this.checked)">
      <span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${d.warna||'#1B3A6B'}"></span>
      ${d.kode}
    </label>`).join('');

  document.getElementById('modal-user').classList.add('open');
}
function closeUserModal() { document.getElementById('modal-user').classList.remove('open'); _userEditId=null; }

async function submitUser() {
  const deptIds = [...document.querySelectorAll('#mu-depts input:checked')].map(i=>parseInt(i.value));
  const payload = {
    username:     document.getElementById('mu-username').value.trim(),
    nama_lengkap: document.getElementById('mu-nama').value.trim(),
    email:        document.getElementById('mu-email').value.trim(),
    role:         document.getElementById('mu-role').value,
    aktif:        parseInt(document.getElementById('mu-aktif').value),
    password:     document.getElementById('mu-password').value,
    dept_ids:     deptIds,
  };
  const btn = document.getElementById('btn-save-user');
  btn.disabled=true; btn.textContent='Menyimpan...';
  let res;
  if (_userEditId) {
    res = await apiFetch(`${AAPI}?action=user&id=${_userEditId}`, { method:'PUT', body:JSON.stringify(payload) });
  } else {
    res = await apiFetch(`${AAPI}?action=user`, { method:'POST', body:JSON.stringify(payload) });
  }
  btn.disabled=false; btn.textContent='💾 Simpan';
  if (res.success) { toast(res.message,'success'); closeUserModal(); loadUserTable(); }
  else             { toast(res.message||'Gagal','error'); }
}

async function deleteUser(id, username) {
  if (!confirm(`Hapus user "${username}"?`)) return;
  const res = await apiFetch(`${AAPI}?action=user&id=${id}`, { method:'DELETE' });
  if (res.success) { toast(res.message,'success'); loadUserTable(); }
  else             { toast(res.message||'Gagal','error'); }
}

// Dept Modal
let _deptEditId = null;
async function openDeptModal(id=null) {
  _deptEditId = id;
  document.getElementById('modal-dept-title').textContent = id ? 'Edit Departemen' : 'Tambah Departemen';
  if (id) {
    const d = _allDepts.find(x=>x.id==id);
    if (d) {
      document.getElementById('md-kode').value     = d.kode;
      document.getElementById('md-nama').value     = d.nama;
      document.getElementById('md-deskripsi').value= d.deskripsi||'';
      document.getElementById('md-warna').value    = d.warna||'#1B3A6B';
      document.getElementById('md-urutan').value   = d.urutan;
      document.getElementById('md-aktif').value    = d.aktif;
    }
  } else {
    document.getElementById('md-kode').value=''; document.getElementById('md-nama').value='';
    document.getElementById('md-deskripsi').value=''; document.getElementById('md-warna').value='#1B3A6B';
    document.getElementById('md-urutan').value=0; document.getElementById('md-aktif').value=1;
  }
  document.getElementById('modal-dept').classList.add('open');
}
function closeDeptModal() { document.getElementById('modal-dept').classList.remove('open'); _deptEditId=null; }

async function submitDept() {
  const payload = {
    kode:      document.getElementById('md-kode').value.trim().toUpperCase(),
    nama:      document.getElementById('md-nama').value.trim(),
    deskripsi: document.getElementById('md-deskripsi').value.trim(),
    warna:     document.getElementById('md-warna').value,
    urutan:    parseInt(document.getElementById('md-urutan').value)||0,
    aktif:     parseInt(document.getElementById('md-aktif').value),
  };
  const url = _deptEditId ? `${AAPI}?action=dept&id=${_deptEditId}` : `${AAPI}?action=dept`;
  const res = await apiFetch(url, { method:'POST', body:JSON.stringify(payload) });
  if (res.success) {
    toast(res.message,'success'); closeDeptModal();
    loadDeptTable();
    // Refresh dept list
    const rd = await apiFetch(`${AAPI}?action=me`);
    if (rd.success) { auth.depts = rd.data.depts||[]; buildDeptMenu(); }
  } else { toast(res.message||'Gagal','error'); }
}

// Hook loadPage to add users + dept-aware data
const _prevLoadPage = loadPage;
loadPage = async function(page) {
  if (page === 'users') { await loadUsersPage(); return; }
  await _prevLoadPage(page);
};

// ════════════════════════════════════════════════════════════════

// ════════════════════════════════════════════════════════════════
// TPM MODULE — Fixed
// ════════════════════════════════════════════════════════════════

const TPM_API = 'api/tpm.php';
let _tpmTab = 'identifikasi';
let _tpmHcPage = 1;
let _tpmHcTotal = 0;
const TPM_HC_LIMIT = 25;

// ── Helper: ambil dept ID dari auth (sama seperti app.js) ────
function tpmDeptId() { return auth?.activeDept?.id || null; }

// ── Helper: wrapper apiFetch yang menerima (url, method, body) ──
// apiFetch asli pakai signature (url, opts), TPM butuh (url, method, body)
async function tpmFetch(url, method, body) {
  const opts = { method: method || 'GET' };
  if (body !== undefined) {
    // Selalu inject dept_id ke body POST agar PHP getDeptFilter bisa baca
    const deptId = tpmDeptId();
    const enriched = (typeof body === 'object' && body !== null)
      ? { ...body, dept_id: body.dept_id ?? deptId ?? 0 }
      : body;
    opts.body = JSON.stringify(enriched);
  }
  return apiFetch(url, opts);
}

// ── Helper: alias showToast → toast (nama fungsi asli = toast) ──
function showToast(msg, type, duration) { toast(msg, type || 'success'); }

// ── Helper: shortcut getElementById ─────────────────────────
function el(id) { return document.getElementById(id); }

// ── dept param for GET requests ──────────────────────────────
function tpmDeptParam() {
  const d = tpmDeptId();
  return d ? `&dept_id=${d}` : '';
}

// ════════════════════════════════════════════════════════════════
// INIT & SUMMARY
// ════════════════════════════════════════════════════════════════
function initTpmPage() {
  const now = new Date();
  const bln = now.getMonth() + 1;
  const thn = now.getFullYear();
  const rtBulan = el('tpm-rt-bulan');
  const rtTahun = el('tpm-rt-tahun');
  if (rtBulan) rtBulan.value = bln;
  if (rtTahun) rtTahun.value = thn;
  loadTpmSummary();
  loadTpmIdentifikasi();
}

async function loadTpmSummary() {
  const res = await tpmFetch(`${TPM_API}?action=summary${tpmDeptParam()}`);
  if (!res?.success) return;
  const d = res.data;
  const setEl = (id, val) => { const e = el(id); if (e) e.textContent = val ?? 0; };
  setEl('tpm-kpi-id', d.tpm_identifikasi);
  setEl('tpm-kpi-pw', d.tpm_skedul_perawatan);
  setEl('tpm-kpi-rt', d.tpm_skedul_pengecekan_rutin);
  setEl('tpm-kpi-bk', d.tpm_skedul_pengecekan_berkala);
  setEl('tpm-kpi-hc', d.tpm_history_card);
}

function switchTpmTab(tab) {
  _tpmTab = tab;
  const tabs = ['identifikasi','perawatan','rutin','berkala','history'];
  document.querySelectorAll('.tpm-tab').forEach((t, i) => t.classList.toggle('active', tabs[i] === tab));
  document.querySelectorAll('.tpm-section').forEach(s => s.classList.remove('active'));
  const sec = el('tpm-' + tab);
  if (sec) sec.classList.add('active');
  switch(tab) {
    case 'identifikasi': loadTpmIdentifikasi(); break;
    case 'perawatan':    loadTpmPerawatan();    break;
    case 'rutin':        loadTpmRutin();        break;
    case 'berkala':      loadTpmBerkala();      break;
    case 'history':      loadTpmHistory();      break;
  }
}

// ── Safe HTML escape ─────────────────────────────────────────
function esc(s) {
  return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

// ════════════════════════════════════════════════════════════════
// 1. IDENTIFIKASI & PETUNJUK SARANA TPM
// ════════════════════════════════════════════════════════════════
async function loadTpmIdentifikasi() {
  const search = el('tpm-id-search')?.value || '';
  const res = await tpmFetch(`${TPM_API}?action=identifikasi_list${tpmDeptParam()}&search=${encodeURIComponent(search)}`);
  const tb = el('tpm-id-tbody');
  if (!tb) return;
  if (!res?.success) { tb.innerHTML = `<tr><td colspan="7" class="text-center" style="padding:24px;color:var(--danger)">Gagal memuat data — cek koneksi server</td></tr>`; return; }
  const rows = res.data;
  if (!rows.length) {
    tb.innerHTML = `<tr><td colspan="7" class="text-center" style="padding:24px;color:var(--text-3)">Belum ada data. Klik ➕ Tambah untuk mulai.</td></tr>`; return;
  }
  tb.innerHTML = rows.map(r => `
    <tr>
      <td class="text-center">${r.no}</td>
      <td><strong>${esc(r.sub_mesin)}</strong></td>
      <td style="color:var(--text-2)">${esc(r.bagian_mesin || '—')}</td>
      <td class="text-center">${r.perawatan_berkala?.length
        ? `<span style="color:var(--pdm);font-weight:600">${r.perawatan_berkala.length} item</span>`
        : '<span style="color:var(--text-3)">—</span>'}</td>
      <td class="text-center">${r.pengecekan_berkala?.length
        ? `<span style="color:var(--accent);font-weight:600">${r.pengecekan_berkala.length} item</span>`
        : '<span style="color:var(--text-3)">—</span>'}</td>
      <td class="text-center">${r.pengecekan_rutin?.length
        ? `<span style="color:var(--warning);font-weight:600">${r.pengecekan_rutin.length} item</span>`
        : '<span style="color:var(--text-3)">—</span>'}</td>
      <td>
        <button class="btn btn-ghost btn-sm" onclick="editTpmId(${r.id})">✏️</button>
        <button class="btn btn-ghost btn-sm" style="color:var(--danger)" onclick="deleteTpmId(${r.id})">🗑️</button>
      </td>
    </tr>`).join('');
}

function openTpmIdModal(data) {
  el('tpm-id-modal-title').textContent = data ? 'Edit Identifikasi' : 'Tambah Identifikasi Sarana TPM';
  el('tpm-id-id').value  = data?.id || '';
  el('tpm-id-no').value  = data?.no || 1;
  el('tpm-id-sub').value = data?.sub_mesin || '';
  el('tpm-id-bag').value = data?.bagian_mesin || '';
  el('tpm-id-pb-rows').innerHTML = '';
  el('tpm-id-bk-rows').innerHTML = '';
  el('tpm-id-rt-rows').innerHTML = '';
  if (data) {
    (data.perawatan_berkala || []).forEach(i => addTpmSubItemRow('pb', i));
    (data.pengecekan_berkala || []).forEach(i => addTpmSubItemRow('bk', i));
    (data.pengecekan_rutin || []).forEach(i => addTpmSubItemRow('rt', i));
  }
  el('modal-tpm-id').style.display = 'flex';
}
function closeTpmIdModal() { el('modal-tpm-id').style.display = 'none'; }

function addTpmSubItem(type) { addTpmSubItemRow(type, {aktivitas:'', frekuensi:''}); }
function addTpmSubItemRow(type, data) {
  const tb = el(`tpm-id-${type}-rows`);
  if (!tb) return;
  const tr = document.createElement('tr');
  tr.innerHTML = `
    <td><input type="text" class="form-control" value="${esc(data.aktivitas || '')}" placeholder="Aktivitas..." style="width:100%"></td>
    <td><input type="text" class="form-control" value="${esc(data.frekuensi || '')}" placeholder="3 bulan..."></td>
    <td><button class="btn btn-ghost btn-sm" style="color:var(--danger)" onclick="this.closest('tr').remove()">✕</button></td>`;
  tb.appendChild(tr);
}
function getTpmSubItems(tbodyId) {
  return [...document.querySelectorAll(`#${tbodyId} tr`)].map(tr => ({
    aktivitas: tr.cells[0]?.querySelector('input')?.value?.trim() || '',
    frekuensi: tr.cells[1]?.querySelector('input')?.value?.trim() || ''
  })).filter(i => i.aktivitas);
}

async function submitTpmId() {
  const sub = el('tpm-id-sub').value.trim();
  if (!sub) { showToast('Sub Mesin wajib diisi', 'error'); return; }
  const body = {
    id:           el('tpm-id-id').value,
    no:           el('tpm-id-no').value,
    sub_mesin:    sub,
    bagian_mesin: el('tpm-id-bag').value.trim(),
    dept_id:      tpmDeptId() || 0,
    perawatan_berkala:  getTpmSubItems('tpm-id-pb-rows'),
    pengecekan_berkala: getTpmSubItems('tpm-id-bk-rows'),
    pengecekan_rutin:   getTpmSubItems('tpm-id-rt-rows'),
  };
  const res = await tpmFetch(`${TPM_API}?action=identifikasi_save`, 'POST', body);
  if (res?.success) { closeTpmIdModal(); loadTpmIdentifikasi(); loadTpmSummary(); showToast('Identifikasi disimpan'); }
  else showToast(res?.message || 'Gagal menyimpan', 'error');
}

async function editTpmId(id) {
  const res = await tpmFetch(`${TPM_API}?action=identifikasi_detail&id=${id}`);
  if (res?.success) openTpmIdModal(res.data);
  else showToast('Gagal memuat data', 'error');
}

async function deleteTpmId(id) {
  if (!confirm('Hapus identifikasi ini? Data sub-item juga akan dihapus.')) return;
  const res = await tpmFetch(`${TPM_API}?action=identifikasi_delete`, 'POST', {id});
  if (res?.success) { loadTpmIdentifikasi(); loadTpmSummary(); showToast('Dihapus'); }
  else showToast(res?.message || 'Gagal menghapus', 'error');
}

// ════════════════════════════════════════════════════════════════
// 2. SKEDUL PERAWATAN BERKALA
// ════════════════════════════════════════════════════════════════
async function loadTpmPerawatan() {
  const tahun  = el('tpm-pw-tahun')?.value || 2026;
  const search = el('tpm-pw-search')?.value || '';
  const res = await tpmFetch(`${TPM_API}?action=perawatan_list${tpmDeptParam()}&tahun=${tahun}&search=${encodeURIComponent(search)}`);
  const tb = el('tpm-pw-tbody');
  if (!tb) return;
  if (!res?.success) { tb.innerHTML = `<tr><td colspan="18" class="text-center" style="padding:24px;color:var(--danger)">Gagal memuat data</td></tr>`; return; }
  const rows = res.data;
  const blns = ['jan','feb','mar','apr','mei','jun','jul','ags','sep','okt','nov','des'];
  if (!rows.length) { tb.innerHTML = `<tr><td colspan="18" class="text-center" style="padding:24px;color:var(--text-3)">Belum ada data. Klik ➕ Tambah.</td></tr>`; return; }
  tb.innerHTML = rows.map(r => `
    <tr>
      <td>${r.no}</td>
      <td><strong>${esc(r.kode_mesin)}</strong></td>
      <td style="color:var(--text-2)">${esc(r.bagian_mesin || '—')}</td>
      <td class="text-center"><span class="badge" style="background:var(--accent-lt);color:var(--accent)">${r.frekuensi} bln</span></td>
      ${blns.map(b => `<td class="text-center">${r[b]
        ? `<span class="history-badge terencana">${esc(r[b])}</span>`
        : '<span style="color:var(--text-3)">—</span>'}</td>`).join('')}
      <td style="color:var(--text-2);font-size:12px">${esc(r.keterangan || '')}</td>
      <td>
        <button class="btn btn-ghost btn-sm" onclick="editTpmPw(${r.id})">✏️</button>
        <button class="btn btn-ghost btn-sm" style="color:var(--danger)" onclick="deleteTpmPw(${r.id})">🗑️</button>
      </td>
    </tr>`).join('');
}

function openTpmPwModal(data) {
  el('tpm-pw-modal-title').textContent = data ? 'Edit Skedul Perawatan Berkala' : 'Tambah Skedul Perawatan Berkala';
  el('tpm-pw-id').value    = data?.id || '';
  el('tpm-pw-no').value    = data?.no || 1;
  el('tpm-pw-kode').value  = data?.kode_mesin || '';
  el('tpm-pw-bag').value   = data?.bagian_mesin || '';
  el('tpm-pw-frek').value  = data?.frekuensi || 3;
  el('tpm-pw-tahun2').value = data?.tahun || 2026;
  el('tpm-pw-ket').value   = data?.keterangan || '';
  ['jan','feb','mar','apr','mei','jun','jul','ags','sep','okt','nov','des'].forEach(b => {
    const inp = el('tpm-pw-' + b);
    if (inp) inp.value = data?.[b] || '';
  });
  el('modal-tpm-pw').style.display = 'flex';
}
function closeTpmPwModal() { el('modal-tpm-pw').style.display = 'none'; }

async function submitTpmPw() {
  const kode = el('tpm-pw-kode').value.trim();
  if (!kode) { showToast('Kode Mesin wajib diisi', 'error'); return; }
  const blns = ['jan','feb','mar','apr','mei','jun','jul','ags','sep','okt','nov','des'];
  const body = {
    id:          el('tpm-pw-id').value,
    no:          el('tpm-pw-no').value,
    kode_mesin:  kode,
    bagian_mesin:el('tpm-pw-bag').value.trim(),
    frekuensi:   el('tpm-pw-frek').value,
    tahun:       el('tpm-pw-tahun2').value,
    keterangan:  el('tpm-pw-ket').value.trim(),
    dept_id:     tpmDeptId() || 0,
  };
  blns.forEach(b => { body[b] = el('tpm-pw-' + b)?.value?.trim() || null; });
  const res = await tpmFetch(`${TPM_API}?action=perawatan_save`, 'POST', body);
  if (res?.success) { closeTpmPwModal(); loadTpmPerawatan(); loadTpmSummary(); showToast('Skedul perawatan disimpan'); }
  else showToast(res?.message || 'Gagal menyimpan', 'error');
}

async function editTpmPw(id) {
  const tahun = el('tpm-pw-tahun')?.value || 2026;
  const res = await tpmFetch(`${TPM_API}?action=perawatan_list${tpmDeptParam()}&tahun=${tahun}&search=`);
  if (res?.success) { const d = res.data.find(r => r.id == id); if (d) openTpmPwModal(d); }
}
async function deleteTpmPw(id) {
  if (!confirm('Hapus skedul perawatan ini?')) return;
  const res = await tpmFetch(`${TPM_API}?action=perawatan_delete`, 'POST', {id});
  if (res?.success) { loadTpmPerawatan(); loadTpmSummary(); showToast('Dihapus'); }
  else showToast(res?.message || 'Gagal menghapus', 'error');
}

// ════════════════════════════════════════════════════════════════
// 3. SKEDUL PENGECEKAN RUTIN
// ════════════════════════════════════════════════════════════════
async function loadTpmRutin() {
  const bulan  = el('tpm-rt-bulan')?.value || (new Date().getMonth() + 1);
  const tahun  = el('tpm-rt-tahun')?.value || new Date().getFullYear();
  const search = el('tpm-rt-search')?.value || '';
  const res = await tpmFetch(`${TPM_API}?action=rutin_list${tpmDeptParam()}&bulan=${bulan}&tahun=${tahun}&search=${encodeURIComponent(search)}`);
  const tb = el('tpm-rt-tbody');
  if (!tb) return;
  if (!res?.success) { tb.innerHTML = `<tr><td colspan="38" class="text-center" style="padding:24px;color:var(--danger)">Gagal memuat data</td></tr>`; return; }
  const rows = res.data;
  const daysInMonth = new Date(tahun, bulan, 0).getDate();
  if (!rows.length) { tb.innerHTML = `<tr><td colspan="${4 + daysInMonth + 2}" class="text-center" style="padding:24px;color:var(--text-3)">Belum ada data. Klik ➕ Tambah.</td></tr>`; return; }
  tb.innerHTML = rows.map(r => {
    const days = Array.from({length: 31}, (_, i) => {
      const tgl = i + 1;
      const key = 'tgl_' + String(tgl).padStart(2, '0');
      const checked = r[key] == 1;
      if (tgl > daysInMonth) return '<td style="background:var(--surface-3)"></td>';
      return `<td class="text-center" style="padding:2px;cursor:pointer"
        onclick="toggleTpmRutin(${r.id},${tgl},${checked ? 0 : 1},this)" title="Tgl ${tgl}">
        <div class="tpm-check-cell ${checked ? 'checked' : ''}" data-n="${tgl}"></div></td>`;
    }).join('');
    return `<tr>
      <td>${r.no}</td>
      <td><strong>${esc(r.kode_mesin)}</strong></td>
      <td>${esc(r.no_bagian || '')}</td>
      <td>${esc(r.bagian_mesin || '—')}</td>
      ${days}
      <td style="font-size:12px;color:var(--text-2)">${esc(r.keterangan || '')}</td>
      <td>
        <button class="btn btn-ghost btn-sm" onclick="editTpmRt(${r.id})">✏️</button>
        <button class="btn btn-ghost btn-sm" style="color:var(--danger)" onclick="deleteTpmRt(${r.id})">🗑️</button>
      </td></tr>`;
  }).join('');
}

async function toggleTpmRutin(id, tgl, val, cellEl) {
  const res = await tpmFetch(`${TPM_API}?action=rutin_check`, 'POST', {id, tgl, val});
  if (res?.success) {
    const div = cellEl.querySelector('.tpm-check-cell');
    if (div) div.classList.toggle('checked', val == 1);
  }
}

function openTpmRtModal(data) {
  const now = new Date();
  el('tpm-rt-modal-title').textContent = data ? 'Edit Item Pengecekan Rutin' : 'Tambah Item Pengecekan Rutin';
  el('tpm-rt-id').value     = data?.id || '';
  el('tpm-rt-no').value     = data?.no || 1;
  el('tpm-rt-kode').value   = data?.kode_mesin || '';
  el('tpm-rt-nobag').value  = data?.no_bagian || '';
  el('tpm-rt-bag').value    = data?.bagian_mesin || '';
  el('tpm-rt-ket').value    = data?.keterangan || '';
  el('tpm-rt-bulan2').value = data?.bulan || (now.getMonth() + 1);
  el('tpm-rt-tahun2').value = data?.tahun || now.getFullYear();
  el('modal-tpm-rt').style.display = 'flex';
}
function closeTpmRtModal() { el('modal-tpm-rt').style.display = 'none'; }

async function submitTpmRt() {
  const kode = el('tpm-rt-kode').value.trim();
  if (!kode) { showToast('Kode Mesin wajib diisi', 'error'); return; }
  const body = {
    id:          el('tpm-rt-id').value,
    no:          el('tpm-rt-no').value,
    kode_mesin:  kode,
    no_bagian:   el('tpm-rt-nobag').value.trim(),
    bagian_mesin:el('tpm-rt-bag').value.trim(),
    keterangan:  el('tpm-rt-ket').value.trim(),
    bulan:       el('tpm-rt-bulan2').value,
    tahun:       el('tpm-rt-tahun2').value,
    dept_id:     tpmDeptId() || 0,
  };
  const res = await tpmFetch(`${TPM_API}?action=rutin_save`, 'POST', body);
  if (res?.success) { closeTpmRtModal(); loadTpmRutin(); loadTpmSummary(); showToast('Skedul rutin disimpan'); }
  else showToast(res?.message || 'Gagal menyimpan', 'error');
}

async function editTpmRt(id) {
  const bulan = el('tpm-rt-bulan')?.value || (new Date().getMonth() + 1);
  const tahun = el('tpm-rt-tahun')?.value || new Date().getFullYear();
  const res = await tpmFetch(`${TPM_API}?action=rutin_list${tpmDeptParam()}&bulan=${bulan}&tahun=${tahun}&search=`);
  if (res?.success) { const d = res.data.find(r => r.id == id); if (d) openTpmRtModal(d); }
}
async function deleteTpmRt(id) {
  if (!confirm('Hapus item pengecekan rutin ini?')) return;
  const res = await tpmFetch(`${TPM_API}?action=rutin_delete`, 'POST', {id});
  if (res?.success) { loadTpmRutin(); loadTpmSummary(); showToast('Dihapus'); }
  else showToast(res?.message || 'Gagal menghapus', 'error');
}

// ════════════════════════════════════════════════════════════════
// 4. SKEDUL PENGECEKAN BERKALA
// ════════════════════════════════════════════════════════════════
const MONTHS_LABEL = ['JAN','FEB','MAR','APR','MEI','JUN','JUL','AGS','SEP','OKT','NOV','DES'];
const MONTH_WEEKS  = [4,4,5,4,4,5,4,4,5,4,4,5];

async function loadTpmBerkala() {
  const tahun  = el('tpm-bk-tahun')?.value || 2026;
  const search = el('tpm-bk-search')?.value || '';
  const res = await tpmFetch(`${TPM_API}?action=berkala_list${tpmDeptParam()}&tahun=${tahun}&search=${encodeURIComponent(search)}`);
  const con = el('tpm-bk-container');
  if (!con) return;
  if (!res?.success) { con.innerHTML = `<div class="text-center" style="padding:32px;color:var(--danger)">Gagal memuat data</div>`; return; }
  const rows = res.data;
  if (!rows.length) { con.innerHTML = `<div class="text-center" style="padding:32px;color:var(--text-3)">Belum ada data. Klik ➕ Tambah.</div>`; return; }
  con.innerHTML = rows.map(r => {
    const checks = Array.isArray(r.minggu_check) ? r.minggu_check : Array(52).fill(false);
    let weekIdx = 0;
    const monthCols = MONTHS_LABEL.map((m, mi) => {
      const wks = MONTH_WEEKS[mi];
      const cells = Array.from({length: wks}, (_, wi) => {
        const w = weekIdx + wi + 1;
        const checked = checks[weekIdx + wi] === true;
        return `<div class="tpm-week-cell ${checked ? 'checked' : ''}"
          onclick="toggleTpmBerkala(${r.id},${w},${!checked},this)" title="Minggu ${w}">${w}</div>`;
      }).join('');
      weekIdx += wks;
      return `<div><div class="tpm-month-header">${m}</div>
        <div style="display:grid;grid-template-columns:repeat(${wks},1fr);gap:2px">${cells}</div></div>`;
    }).join('');
    return `<div style="border:1px solid var(--border);border-radius:8px;padding:12px;margin-bottom:10px;background:var(--surface)">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
        <div>
          <strong>${esc(r.kode_mesin)}</strong>
          ${r.bagian_mesin ? `<span style="color:var(--text-2);font-size:12px"> — ${esc(r.bagian_mesin)}</span>` : ''}
          ${r.frekuensi ? `<span class="badge" style="margin-left:6px;background:var(--accent-lt);color:var(--accent);font-size:11px">${esc(r.frekuensi)}</span>` : ''}
          ${r.keterangan ? `<span style="color:var(--text-3);font-size:11px;margin-left:8px">${esc(r.keterangan)}</span>` : ''}
        </div>
        <div style="display:flex;gap:4px">
          <button class="btn btn-ghost btn-sm" onclick="editTpmBk(${r.id})">✏️</button>
          <button class="btn btn-ghost btn-sm" style="color:var(--danger)" onclick="deleteTpmBk(${r.id})">🗑️</button>
        </div>
      </div>
      <div style="display:grid;grid-template-columns:repeat(12,1fr);gap:6px">${monthCols}</div>
    </div>`;
  }).join('');
}

async function toggleTpmBerkala(id, minggu, val, cellEl) {
  const res = await tpmFetch(`${TPM_API}?action=berkala_check`, 'POST', {id, minggu, val: !!val});
  if (res?.success) {
    cellEl.classList.toggle('checked', !!val);
    // Update onclick untuk toggle berikutnya
    cellEl.setAttribute('onclick', `toggleTpmBerkala(${id},${minggu},${!val},this)`);
  }
}

function openTpmBkModal(data) {
  el('tpm-bk-modal-title').textContent = data ? 'Edit Item Pengecekan Berkala' : 'Tambah Item Pengecekan Berkala';
  el('tpm-bk-id').value    = data?.id || '';
  el('tpm-bk-no').value    = data?.no || 1;
  el('tpm-bk-kode').value  = data?.kode_mesin || '';
  el('tpm-bk-nobag').value = data?.no_bagian || '';
  el('tpm-bk-bag').value   = data?.bagian_mesin || '';
  el('tpm-bk-frek').value  = data?.frekuensi || '3 bln';
  el('tpm-bk-tahun2').value= data?.tahun || 2026;
  el('tpm-bk-ket').value   = data?.keterangan || '';
  el('modal-tpm-bk').style.display = 'flex';
}
function closeTpmBkModal() { el('modal-tpm-bk').style.display = 'none'; }

async function submitTpmBk() {
  const kode = el('tpm-bk-kode').value.trim();
  if (!kode) { showToast('Kode Mesin wajib diisi', 'error'); return; }
  const body = {
    id:          el('tpm-bk-id').value,
    no:          el('tpm-bk-no').value,
    kode_mesin:  kode,
    no_bagian:   el('tpm-bk-nobag').value.trim(),
    bagian_mesin:el('tpm-bk-bag').value.trim(),
    frekuensi:   el('tpm-bk-frek').value,
    tahun:       el('tpm-bk-tahun2').value,
    keterangan:  el('tpm-bk-ket').value.trim(),
    dept_id:     tpmDeptId() || 0,
    minggu_check: Array(52).fill(false),
  };
  const res = await tpmFetch(`${TPM_API}?action=berkala_save`, 'POST', body);
  if (res?.success) { closeTpmBkModal(); loadTpmBerkala(); loadTpmSummary(); showToast('Skedul berkala disimpan'); }
  else showToast(res?.message || 'Gagal menyimpan', 'error');
}

async function editTpmBk(id) {
  const tahun = el('tpm-bk-tahun')?.value || 2026;
  const res = await tpmFetch(`${TPM_API}?action=berkala_list${tpmDeptParam()}&tahun=${tahun}&search=`);
  if (res?.success) { const d = res.data.find(r => r.id == id); if (d) openTpmBkModal(d); }
}
async function deleteTpmBk(id) {
  if (!confirm('Hapus item pengecekan berkala ini?')) return;
  const res = await tpmFetch(`${TPM_API}?action=berkala_delete`, 'POST', {id});
  if (res?.success) { loadTpmBerkala(); loadTpmSummary(); showToast('Dihapus'); }
  else showToast(res?.message || 'Gagal menghapus', 'error');
}

// ════════════════════════════════════════════════════════════════
// 5. HISTORY CARD
// ════════════════════════════════════════════════════════════════
async function loadTpmHistory() {
  const kode   = el('tpm-hc-kode')?.value || '';
  const dari   = el('tpm-hc-dari')?.value || '';
  const sampai = el('tpm-hc-sampai')?.value || '';
  const search = el('tpm-hc-search')?.value || '';
  const url = `${TPM_API}?action=history_list${tpmDeptParam()}`
    + `&kode_mesin=${encodeURIComponent(kode)}`
    + `&tgl_dari=${dari}&tgl_sampai=${sampai}`
    + `&search=${encodeURIComponent(search)}`
    + `&page=${_tpmHcPage}&limit=${TPM_HC_LIMIT}`;
  const res = await tpmFetch(url);
  const tb = el('tpm-hc-tbody');
  if (!tb) return;
  if (!res?.success) { tb.innerHTML = `<tr><td colspan="9" class="text-center" style="padding:24px;color:var(--danger)">Gagal memuat data</td></tr>`; return; }
  const { rows, total } = res.data;
  _tpmHcTotal = total;
  if (!rows.length) {
    tb.innerHTML = `<tr><td colspan="9" class="text-center" style="padding:24px;color:var(--text-3)">Tidak ada rekaman. Klik ➕ Tambah untuk mulai mencatat.</td></tr>`;
  } else {
    tb.innerHTML = rows.map(r => {
      const badges = [
        r.status_terencana_jam != null ? `<span class="history-badge terencana">T:${r.status_terencana_jam}j</span>` : '',
        r.status_abnormal_jam  != null ? `<span class="history-badge abnormal">A:${r.status_abnormal_jam}j</span>` : '',
        r.status_darurat_jam   != null ? `<span class="history-badge darurat">D:${r.status_darurat_jam}j</span>` : '',
      ].filter(Boolean).join(' ');
      return `<tr>
        <td><strong>${esc(r.tanggal)}</strong></td>
        <td><span style="font-weight:600;color:var(--accent)">${esc(r.kode_mesin)}</span></td>
        <td style="max-width:220px">${esc(r.aktivitas)}</td>
        <td class="text-center" style="white-space:nowrap">${badges || '<span style="color:var(--text-3)">—</span>'}</td>
        <td style="max-width:140px;color:var(--text-2);font-size:12px">${esc(r.penyebab || '—')}</td>
        <td style="max-width:180px;font-size:12px">${esc(r.tindakan || '—')}</td>
        <td style="max-width:120px;font-size:12px;color:var(--pdm)">${esc(r.hasil || '—')}</td>
        <td style="font-size:12px">${esc(r.pelaksana || '—')}</td>
        <td>
          <button class="btn btn-ghost btn-sm" onclick="editTpmHc(${r.id})">✏️</button>
          <button class="btn btn-ghost btn-sm" style="color:var(--danger)" onclick="deleteTpmHc(${r.id})">🗑️</button>
        </td></tr>`;
    }).join('');
  }
  const from = Math.min((_tpmHcPage - 1) * TPM_HC_LIMIT + 1, total);
  const to   = Math.min(_tpmHcPage * TPM_HC_LIMIT, total);
  const info = el('tpm-hc-info');
  const prev = el('tpm-hc-prev');
  const next = el('tpm-hc-next');
  if (info) info.textContent = total ? `Menampilkan ${from}–${to} dari ${total} rekaman` : 'Tidak ada rekaman';
  if (prev) prev.disabled = _tpmHcPage <= 1;
  if (next) next.disabled = to >= total;
}

function tpmHcPage(dir) {
  _tpmHcPage = Math.max(1, _tpmHcPage + dir);
  loadTpmHistory();
}

function openTpmHcModal(data) {
  el('tpm-hc-modal-title').textContent = data ? 'Edit Rekaman History Card' : 'Tambah Rekaman History Card';
  el('tpm-hc-id').value       = data?.id || '';
  el('tpm-hc-kode2').value    = data?.kode_mesin || '';
  el('tpm-hc-tgl').value      = data?.tanggal || new Date().toISOString().substring(0, 10);
  el('tpm-hc-akt').value      = data?.aktivitas || '';
  el('tpm-hc-terencana').value= data?.status_terencana_jam ?? '';
  el('tpm-hc-abnormal').value = data?.status_abnormal_jam  ?? '';
  el('tpm-hc-darurat').value  = data?.status_darurat_jam   ?? '';
  el('tpm-hc-penyebab').value = data?.penyebab    || '';
  el('tpm-hc-tindakan').value = data?.tindakan    || '';
  el('tpm-hc-teknis').value   = data?.data_teknis || '';
  el('tpm-hc-hasil').value    = data?.hasil       || '';
  el('tpm-hc-pelaksana').value= data?.pelaksana   || '';
  el('modal-tpm-hc').style.display = 'flex';
}
function closeTpmHcModal() { el('modal-tpm-hc').style.display = 'none'; }

async function submitTpmHc() {
  const kode = el('tpm-hc-kode2').value.trim();
  const tgl  = el('tpm-hc-tgl').value;
  const akt  = el('tpm-hc-akt').value.trim();
  if (!kode || !tgl || !akt) {
    showToast('Kode Mesin, Tanggal, dan Aktivitas wajib diisi', 'error'); return;
  }
  const nullableNum = id => { const v = el(id)?.value; return (v !== '' && v != null) ? parseFloat(v) : null; };
  const body = {
    id:          el('tpm-hc-id').value,
    kode_mesin:  kode,
    tanggal:     tgl,
    aktivitas:   akt,
    status_terencana_jam: nullableNum('tpm-hc-terencana'),
    status_abnormal_jam:  nullableNum('tpm-hc-abnormal'),
    status_darurat_jam:   nullableNum('tpm-hc-darurat'),
    penyebab:    el('tpm-hc-penyebab').value.trim(),
    tindakan:    el('tpm-hc-tindakan').value.trim(),
    data_teknis: el('tpm-hc-teknis').value.trim(),
    hasil:       el('tpm-hc-hasil').value.trim(),
    pelaksana:   el('tpm-hc-pelaksana').value.trim(),
    dept_id:     tpmDeptId() || 0,
  };
  const res = await tpmFetch(`${TPM_API}?action=history_save`, 'POST', body);
  if (res?.success) { closeTpmHcModal(); loadTpmHistory(); loadTpmSummary(); showToast('Rekaman disimpan'); }
  else showToast(res?.message || 'Gagal menyimpan', 'error');
}

async function editTpmHc(id) {
  const kode   = el('tpm-hc-kode')?.value || '';
  const dari   = el('tpm-hc-dari')?.value || '';
  const sampai = el('tpm-hc-sampai')?.value || '';
  const search = el('tpm-hc-search')?.value || '';
  const res = await tpmFetch(
    `${TPM_API}?action=history_list${tpmDeptParam()}&kode_mesin=${encodeURIComponent(kode)}&tgl_dari=${dari}&tgl_sampai=${sampai}&search=${encodeURIComponent(search)}&page=${_tpmHcPage}&limit=${TPM_HC_LIMIT}`
  );
  if (res?.success) { const d = res.data.rows.find(r => r.id == id); if (d) openTpmHcModal(d); }
}

async function deleteTpmHc(id) {
  if (!confirm('Hapus rekaman history ini?')) return;
  const res = await tpmFetch(`${TPM_API}?action=history_delete`, 'POST', {id});
  if (res?.success) { loadTpmHistory(); loadTpmSummary(); showToast('Dihapus'); }
  else showToast(res?.message || 'Gagal menghapus', 'error');
}

// navigate TPM: initTpmPage is called via loadPage() hooked above

// ════════════════════════════════════════════════════════════════
// TPM EXPORT CSV & CETAK
// ════════════════════════════════════════════════════════════════

// ── Shared helper: download CSV ──────────────────────────────
function tpmDownloadCSV(filename, headers, rows) {
  const BOM = '\uFEFF'; // UTF-8 BOM agar Excel bisa baca karakter Indonesia
  const escape = v => {
    const s = String(v ?? '').replace(/"/g, '""');
    return /[",\n\r]/.test(s) ? `"${s}"` : s;
  };
  const lines = [
    headers.map(escape).join(','),
    ...rows.map(r => r.map(escape).join(','))
  ];
  const blob = new Blob([BOM + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ── Shared helper: buka jendela cetak dengan HTML ────────────
function tpmOpenPrint(title, htmlContent) {
  const dept = auth?.activeDept?.nama || '';
  const now  = new Date().toLocaleDateString('id-ID', { day:'2-digit', month:'long', year:'numeric' });
  const win  = window.open('', '_blank', 'width=1100,height=700');
  win.document.write(`<!DOCTYPE html><html lang="id"><head>
    <meta charset="UTF-8">
    <title>${title}</title>
    <style>
      * { box-sizing:border-box; margin:0; padding:0; }
      body { font-family: Arial, sans-serif; font-size: 12px; color: #000; background:#fff; padding:16px; }
      .print-header { border-bottom: 2px solid #1B3A6B; padding-bottom:10px; margin-bottom:14px; display:flex; justify-content:space-between; align-items:flex-start; }
      .print-header h1 { font-size:15px; font-weight:700; color:#1B3A6B; margin-bottom:4px; }
      .print-header .meta { font-size:11px; color:#555; }
      .print-badge { font-size:11px; font-weight:600; padding:3px 10px; border-radius:4px; background:#EFF6FF; color:#1B3A6B; border:1px solid #BFDBFE; }
      table { width:100%; border-collapse:collapse; margin-top:8px; }
      th { background:#1B3A6B; color:#fff; padding:6px 8px; text-align:left; font-size:11px; }
      td { padding:5px 8px; border-bottom:1px solid #E2E8F0; font-size:11px; vertical-align:top; }
      tr:nth-child(even) td { background:#F8FAFC; }
      .badge-ok  { display:inline-block; padding:1px 7px; border-radius:99px; background:#DCFCE7; color:#16A34A; font-weight:600; font-size:10px; }
      .badge-no  { display:inline-block; padding:1px 7px; border-radius:99px; background:#FEE2E2; color:#DC2626; font-weight:600; font-size:10px; }
      .badge-sch { display:inline-block; padding:1px 7px; border-radius:99px; background:#DBEAFE; color:#1D4ED8; font-weight:600; font-size:10px; }
      .print-footer { margin-top:16px; font-size:10px; color:#888; text-align:right; }
      .sub-section { margin-top:6px; padding-left:12px; }
      .sub-section strong { color:#1B3A6B; }
      .week-grid { display:flex; flex-wrap:wrap; gap:2px; margin-top:4px; }
      .week-box { width:22px; height:18px; border:1px solid #CBD5E1; border-radius:2px; font-size:9px; display:flex; align-items:center; justify-content:center; }
      .week-box.done { background:#DCFCE7; border-color:#16A34A; color:#16A34A; font-weight:700; }
      @media print {
        body { padding:8px; }
        button { display:none; }
      }
    </style>
  </head><body>
    <div class="print-header">
      <div>
        <h1>PT PULAU SAMBU (KUALA ENOK)</h1>
        <div class="meta">${title}${dept ? ' &mdash; ' + dept : ''}</div>
        <div class="meta" style="margin-top:3px">No.: ${dept ? '' + dept : ''}-IMS-24012026-001 &nbsp;|&nbsp; Revisi: 00</div>
      </div>
      <div style="text-align:right">
        <div class="print-badge">Bagian: ${dept ? '' + dept : ''}</div>
        <div class="meta" style="margin-top:6px">Dicetak: ${now}</div>
      </div>
    </div>
    ${htmlContent}
    <div class="print-footer">Dicetak oleh sistem CM &amp; PdM Monitor &mdash; ${now}</div>
    <div style="margin-top:12px;text-align:center">
      <button onclick="window.print()" style="padding:8px 24px;background:#1B3A6B;color:#fff;border:none;border-radius:6px;cursor:pointer;font-size:13px">🖨️ Cetak</button>
      &nbsp;
      <button onclick="window.close()" style="padding:8px 24px;background:#eee;color:#333;border:none;border-radius:6px;cursor:pointer;font-size:13px">✕ Tutup</button>
    </div>
  </body></html>`);
  win.document.close();
}

// ════════════════════════════════════════════════════════════════
// 1. IDENTIFIKASI — Export CSV & Cetak
// ════════════════════════════════════════════════════════════════
async function exportTpmIdCSV() {
  const search = el('tpm-id-search')?.value || '';
  const res = await tpmFetch(`${TPM_API}?action=identifikasi_list${tpmDeptParam()}&search=${encodeURIComponent(search)}`);
  if (!res?.success) { showToast('Gagal mengambil data', 'error'); return; }
  const headers = ['No','Sub Mesin','Bagian Mesin','Perawatan Berkala (Aktivitas | Frekuensi)','Pengecekan Berkala (Aktivitas | Frekuensi)','Pengecekan Rutin (Aktivitas | Frekuensi)'];
  const rows = res.data.map(r => [
    r.no,
    r.sub_mesin,
    r.bagian_mesin || '',
    (r.perawatan_berkala || []).map(i => `${i.aktivitas} [${i.frekuensi || '-'}]`).join('; '),
    (r.pengecekan_berkala || []).map(i => `${i.aktivitas} [${i.frekuensi || '-'}]`).join('; '),
    (r.pengecekan_rutin || []).map(i => `${i.aktivitas} [${i.frekuensi || '-'}]`).join('; '),
  ]);
  tpmDownloadCSV(`TPM_Identifikasi_Sarana_${new Date().toISOString().slice(0,10)}.csv`, headers, rows);
  showToast('CSV berhasil diunduh');
}

async function printTpmId() {
  const search = el('tpm-id-search')?.value || '';
  const res = await tpmFetch(`${TPM_API}?action=identifikasi_list${tpmDeptParam()}&search=${encodeURIComponent(search)}`);
  if (!res?.success) { showToast('Gagal mengambil data', 'error'); return; }
  const rows = res.data;

  // ── GROUP by sub_mesin (format Excel: satu baris per sub_mesin,
  //    bagian_mesin dilist dengan nomor urut di kolom BAGIAN MESIN) ──
  const groups = [];
  const groupMap = {};
  rows.forEach(r => {
    const key = r.sub_mesin;
    if (!groupMap[key]) {
      groupMap[key] = { no: r.no, sub_mesin: key, items: [] };
      groups.push(groupMap[key]);
    }
    groupMap[key].items.push(r);
  });

  const buildList = (items, numbered) => {
    if (!items?.length) return '<span style="color:#aaa">—</span>';
    return items.map((it, i) =>
      `<div style="margin-bottom:2px">${numbered ? `<span style="color:#1B3A6B;font-weight:600">${i+1}.</span> ` : ''}${it.aktivitas}${it.frekuensi ? ` <em style="color:#888;font-size:10px">(${it.frekuensi})</em>` : ''}</div>`
    ).join('');
  };

  let tableRows = '';
  groups.forEach(g => {
    const rowspan = g.items.length;
    g.items.forEach((r, idx) => {
      // Each bagian_mesin is its own row, with sub_mesin spanning all bagian rows
      const bagLabel = r.bagian_mesin
        ? `<strong style="color:#1B3A6B">${idx+1}. ${r.bagian_mesin}</strong>`
        : `<span style="color:#aaa">—</span>`;

      if (idx === 0) {
        tableRows += `<tr style="border-top:1.5px solid #94A3B8">
          <td rowspan="${rowspan}" style="text-align:center;vertical-align:middle;font-weight:700;border-right:1px solid #E2E8F0">${g.no}</td>
          <td rowspan="${rowspan}" style="vertical-align:middle;font-weight:700;border-right:1px solid #E2E8F0;min-width:110px">${g.sub_mesin}</td>
          <td style="vertical-align:top;padding:6px 8px">${bagLabel}</td>
          <td style="vertical-align:top;font-size:11px">${buildList(r.perawatan_berkala, true)}</td>
          <td style="vertical-align:top;font-size:11px">${buildList(r.pengecekan_berkala, true)}</td>
          <td style="vertical-align:top;font-size:11px">${buildList(r.pengecekan_rutin, true)}</td>
        </tr>`;
      } else {
        tableRows += `<tr>
          <td style="vertical-align:top;padding:6px 8px">${bagLabel}</td>
          <td style="vertical-align:top;font-size:11px">${buildList(r.perawatan_berkala, true)}</td>
          <td style="vertical-align:top;font-size:11px">${buildList(r.pengecekan_berkala, true)}</td>
          <td style="vertical-align:top;font-size:11px">${buildList(r.pengecekan_rutin, true)}</td>
        </tr>`;
      }
    });
  });

  const html = `
    <table>
      <thead><tr>
        <th style="width:35px">No</th>
        <th style="width:130px">Sub Mesin</th>
        <th style="width:140px">Bagian Mesin</th>
        <th>Perawatan Berkala</th>
        <th>Pengecekan Berkala</th>
        <th>Pengecekan Rutin</th>
      </tr></thead>
      <tbody>${tableRows}</tbody>
    </table>`;
  tpmOpenPrint('IDENTIFIKASI DAN PETUNJUK SARANA TPM', html);
}

// ════════════════════════════════════════════════════════════════
// 2. PERAWATAN BERKALA — Export CSV & Cetak
// ════════════════════════════════════════════════════════════════
async function exportTpmPwCSV() {
  const tahun  = el('tpm-pw-tahun')?.value || 2026;
  const search = el('tpm-pw-search')?.value || '';
  const res = await tpmFetch(`${TPM_API}?action=perawatan_list${tpmDeptParam()}&tahun=${tahun}&search=${encodeURIComponent(search)}`);
  if (!res?.success) { showToast('Gagal mengambil data', 'error'); return; }
  const headers = ['No','Kode Mesin','Bagian Mesin','Frekuensi (bln)','Tahun','JAN','FEB','MAR','APR','MEI','JUN','JUL','AGS','SEP','OKT','NOV','DES','Keterangan'];
  const blns = ['jan','feb','mar','apr','mei','jun','jul','ags','sep','okt','nov','des'];
  const rows = res.data.map(r => [
    r.no, r.kode_mesin, r.bagian_mesin || '', r.frekuensi, r.tahun,
    ...blns.map(b => r[b] || ''),
    r.keterangan || ''
  ]);
  tpmDownloadCSV(`TPM_Perawatan_Berkala_${tahun}_${new Date().toISOString().slice(0,10)}.csv`, headers, rows);
  showToast('CSV berhasil diunduh');
}

async function printTpmPw() {
  const tahun  = el('tpm-pw-tahun')?.value || 2026;
  const search = el('tpm-pw-search')?.value || '';
  const res = await tpmFetch(`${TPM_API}?action=perawatan_list${tpmDeptParam()}&tahun=${tahun}&search=${encodeURIComponent(search)}`);
  if (!res?.success) { showToast('Gagal mengambil data', 'error'); return; }

  const blns = ['jan','feb','mar','apr','mei','jun','jul','ags','sep','okt','nov','des'];
  const blnLabel = ['JAN','FEB','MAR','APR','MEI','JUN','JUL','AGS','SEP','OKT','NOV','DES'];

  // ── GROUP by kode_mesin (format Excel: satu baris per bagian, kode_mesin di-rowspan) ──
  const groups = [];
  const groupMap = {};
  res.data.forEach(r => {
    const key = r.kode_mesin;
    if (!groupMap[key]) {
      groupMap[key] = { kode_mesin: key, no: r.no, items: [] };
      groups.push(groupMap[key]);
    }
    groupMap[key].items.push(r);
  });

  const bHeaders = blnLabel.map(b =>
    `<th style="width:40px;text-align:center;font-size:10px">${b}</th>`
  ).join('');

  let tableRows = '';
  groups.forEach(g => {
    const rowspan = g.items.length;
    g.items.forEach((r, idx) => {
      const bCells = blns.map(b => r[b]
        ? `<td style="text-align:center"><span class="badge-sch" style="font-size:10px">${r[b]}</span></td>`
        : `<td style="text-align:center;color:#CBD5E1">—</td>`).join('');

      if (idx === 0) {
        tableRows += `<tr style="border-top:1.5px solid #94A3B8">
          <td rowspan="${rowspan}" style="text-align:center;vertical-align:middle;font-weight:700;border-right:1px solid #E2E8F0">${g.no}</td>
          <td rowspan="${rowspan}" style="vertical-align:middle;font-weight:700;color:#1B3A6B;white-space:pre-line;border-right:1px solid #E2E8F0;min-width:110px">${g.kode_mesin.replace(/\\n/g,'\n')}</td>
          <td style="font-size:11px">${r.bagian_mesin || '—'}</td>
          <td style="text-align:center;font-size:11px">${r.frekuensi} bln</td>
          ${bCells}
          <td rowspan="${rowspan}" style="font-size:10px;color:#555;vertical-align:top;border-left:1px solid #E2E8F0">${r.keterangan || ''}</td>
        </tr>`;
      } else {
        tableRows += `<tr>
          <td style="font-size:11px">${r.bagian_mesin || '—'}</td>
          <td style="text-align:center;font-size:11px">${r.frekuensi} bln</td>
          ${bCells}
        </tr>`;
      }
    });
  });

  const html = `
    <div style="font-size:11px;color:#555;margin-bottom:6px">Tahun: <strong>${tahun}</strong></div>
    <table>
      <thead>
        <tr>
          <th rowspan="2" style="width:30px">No</th>
          <th rowspan="2" style="min-width:110px">Kode Mesin</th>
          <th rowspan="2">Bagian Mesin</th>
          <th rowspan="2" style="text-align:center;width:55px">Frekuensi</th>
          ${bHeaders}
          <th rowspan="2" style="min-width:60px">Keterangan</th>
        </tr>
        <tr></tr>
      </thead>
      <tbody>${tableRows}</tbody>
    </table>
    <div style="margin-top:24px;display:grid;grid-template-columns:1fr 1fr 1fr;gap:40px">
      <div style="text-align:center;border-top:1px solid #ccc;padding-top:8px;font-size:11px">Pelaksana</div>
      <div style="text-align:center;border-top:1px solid #ccc;padding-top:8px;font-size:11px">Diketahui Oleh</div>
      <div style="text-align:center;border-top:1px solid #ccc;padding-top:8px;font-size:11px">Kepala Departemen</div>
    </div>`;
  tpmOpenPrint(`SKEDUL PERAWATAN BERKALA ${tahun}`, html);
}

// ════════════════════════════════════════════════════════════════
// 3. PENGECEKAN RUTIN — Export CSV & Cetak
// ════════════════════════════════════════════════════════════════
const NAMA_BULAN = ['','Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];

async function exportTpmRtCSV() {
  const bulan  = el('tpm-rt-bulan')?.value || (new Date().getMonth() + 1);
  const tahun  = el('tpm-rt-tahun')?.value || new Date().getFullYear();
  const search = el('tpm-rt-search')?.value || '';
  const res = await tpmFetch(`${TPM_API}?action=rutin_list${tpmDeptParam()}&bulan=${bulan}&tahun=${tahun}&search=${encodeURIComponent(search)}`);
  if (!res?.success) { showToast('Gagal mengambil data', 'error'); return; }
  const daysInMonth = new Date(tahun, bulan, 0).getDate();
  const tglHeaders = Array.from({length: daysInMonth}, (_, i) => String(i + 1));
  const headers = ['No','Kode Mesin','No. Bagian','Bagian Mesin',...tglHeaders,'Keterangan'];
  const rows = res.data.map(r => {
    const days = Array.from({length: daysInMonth}, (_, i) => {
      const key = 'tgl_' + String(i + 1).padStart(2, '0');
      return r[key] == 1 ? '✓' : '';
    });
    return [r.no, r.kode_mesin, r.no_bagian || '', r.bagian_mesin || '', ...days, r.keterangan || ''];
  });
  tpmDownloadCSV(`TPM_Pengecekan_Rutin_${NAMA_BULAN[bulan]}_${tahun}.csv`, headers, rows);
  showToast('CSV berhasil diunduh');
}

async function printTpmRt() {
  const bulan  = el('tpm-rt-bulan')?.value || (new Date().getMonth() + 1);
  const tahun  = el('tpm-rt-tahun')?.value || new Date().getFullYear();
  const search = el('tpm-rt-search')?.value || '';
  const res = await tpmFetch(`${TPM_API}?action=rutin_list${tpmDeptParam()}&bulan=${bulan}&tahun=${tahun}&search=${encodeURIComponent(search)}`);
  if (!res?.success) { showToast('Gagal mengambil data', 'error'); return; }

  const rows = res.data;
  const daysInMonth = new Date(tahun, bulan, 0).getDate();

  // ── GROUP rows by kode_mesin (sama dengan format Excel) ──────
  const groups = [];
  const groupMap = {};
  rows.forEach(r => {
    const key = r.kode_mesin;
    if (!groupMap[key]) {
      groupMap[key] = { kode_mesin: key, no: r.no, keterangan: r.keterangan || '', items: [] };
      groups.push(groupMap[key]);
    }
    groupMap[key].items.push(r);
  });

  const tglTh = Array.from({length: daysInMonth}, (_, i) =>
    `<th style="width:18px;text-align:center;font-size:9px;padding:3px 1px">${i + 1}</th>`).join('');

  // ── Build table rows with rowspan for kode_mesin ─────────────
  let tableRows = '';
  groups.forEach(g => {
    const rowspan = g.items.length;
    g.items.forEach((r, idx) => {
      const dayCells = Array.from({length: daysInMonth}, (_, i) => {
        const key = 'tgl_' + String(i + 1).padStart(2, '0');
        return r[key] == 1
          ? `<td style="text-align:center;background:#DCFCE7;color:#16A34A;font-weight:700;padding:2px">✓</td>`
          : `<td style="text-align:center;color:#CBD5E1;padding:2px">·</td>`;
      }).join('');

      if (idx === 0) {
        // First row of group: render No + Kode Mesin with rowspan
        tableRows += `<tr style="border-top:1.5px solid #94A3B8">
          <td rowspan="${rowspan}" style="text-align:center;vertical-align:middle;font-weight:700;border-right:1px solid #E2E8F0">${g.no}</td>
          <td rowspan="${rowspan}" style="vertical-align:middle;font-weight:700;color:#1B3A6B;white-space:pre-line;border-right:1px solid #E2E8F0">${g.kode_mesin.replace(/\\n/g,'\n')}</td>
          <td style="text-align:center">${r.no_bagian || ''}</td>
          <td>${r.bagian_mesin || '—'}</td>
          ${dayCells}
          <td rowspan="${rowspan}" style="vertical-align:top;font-size:10px;color:#666;border-left:1px solid #E2E8F0">${g.keterangan}</td>
        </tr>`;
      } else {
        // Subsequent rows: no No + Kode Mesin cells
        tableRows += `<tr>
          <td style="text-align:center">${r.no_bagian || ''}</td>
          <td>${r.bagian_mesin || '—'}</td>
          ${dayCells}
        </tr>`;
      }
    });
  });

  const html = `
    <div style="font-size:11px;color:#555;margin-bottom:6px">
      Bulan: <strong>${NAMA_BULAN[bulan]} ${tahun}</strong>
    </div>
    <div style="overflow-x:auto">
    <table style="min-width:900px">
      <thead>
        <tr>
          <th rowspan="2" style="width:30px">No</th>
          <th rowspan="2" style="min-width:110px">Kode Mesin</th>
          <th colspan="2">Bagian Mesin</th>
          <th colspan="${daysInMonth}" style="text-align:center">Tanggal — ${NAMA_BULAN[bulan].toUpperCase()} ${tahun}</th>
          <th rowspan="2" style="min-width:60px">Keterangan</th>
        </tr>
        <tr>
          <th style="width:28px;text-align:center">No.</th>
          <th style="min-width:90px">Nama Bagian</th>
          ${tglTh}
        </tr>
      </thead>
      <tbody>${tableRows}</tbody>
    </table></div>
    <div style="margin-top:10px;font-size:10px;color:#777;padding:6px;border:1px solid #E2E8F0;border-radius:4px">
      <strong>Keterangan:</strong> &nbsp; ✓ = Normal/OK &nbsp;|&nbsp; X = Ketidaknormalan &nbsp;|&nbsp; — = Tidak dipakai
    </div>
    <div style="margin-top:24px;display:grid;grid-template-columns:1fr 1fr 1fr;gap:40px">
      <div style="text-align:center;border-top:1px solid #ccc;padding-top:8px;font-size:11px">Pelaksana</div>
      <div style="text-align:center;border-top:1px solid #ccc;padding-top:8px;font-size:11px">Diketahui Oleh</div>
      <div style="text-align:center;border-top:1px solid #ccc;padding-top:8px;font-size:11px">Kepala Departemen</div>
    </div>`;
  tpmOpenPrint(`SKEDUL PENGECEKAN RUTIN — ${NAMA_BULAN[bulan].toUpperCase()} ${tahun}`, html);
}

// ════════════════════════════════════════════════════════════════
// 4. PENGECEKAN BERKALA — Export CSV & Cetak
// ════════════════════════════════════════════════════════════════
async function exportTpmBkCSV() {
  const tahun  = el('tpm-bk-tahun')?.value || 2026;
  const search = el('tpm-bk-search')?.value || '';
  const res = await tpmFetch(`${TPM_API}?action=berkala_list${tpmDeptParam()}&tahun=${tahun}&search=${encodeURIComponent(search)}`);
  if (!res?.success) { showToast('Gagal mengambil data', 'error'); return; }
  const wHeaders = Array.from({length: 52}, (_, i) => `W${i + 1}`);
  const headers  = ['No','Kode Mesin','No. Bagian','Bagian Mesin','Frekuensi','Tahun',...wHeaders,'Keterangan'];
  const rows = res.data.map(r => {
    const checks = Array.isArray(r.minggu_check) ? r.minggu_check : Array(52).fill(false);
    return [
      r.no, r.kode_mesin, r.no_bagian || '', r.bagian_mesin || '', r.frekuensi || '', r.tahun,
      ...Array.from({length: 52}, (_, i) => checks[i] ? '✓' : ''),
      r.keterangan || ''
    ];
  });
  tpmDownloadCSV(`TPM_Pengecekan_Berkala_${tahun}_${new Date().toISOString().slice(0,10)}.csv`, headers, rows);
  showToast('CSV berhasil diunduh');
}

async function printTpmBk() {
  const tahun  = el('tpm-bk-tahun')?.value || 2026;
  const search = el('tpm-bk-search')?.value || '';
  const res = await tpmFetch(`${TPM_API}?action=berkala_list${tpmDeptParam()}&tahun=${tahun}&search=${encodeURIComponent(search)}`);
  if (!res?.success) { showToast('Gagal mengambil data', 'error'); return; }

  const ML = ['JAN','FEB','MAR','APR','MEI','JUN','JUL','AGS','SEP','OKT','NOV','DES'];
  const MW = [4,4,5,4,4,5,4,4,5,4,4,5]; // weeks per month

  // ── GROUP rows by kode_mesin (sama dengan format Excel) ──────
  const groups = [];
  const groupMap = {};
  res.data.forEach(r => {
    const key = r.kode_mesin;
    if (!groupMap[key]) {
      groupMap[key] = { kode_mesin: key, no: r.no, items: [] };
      groups.push(groupMap[key]);
    }
    groupMap[key].items.push(r);
  });

  // ── Build month+week header ──────────────────────────────────
  // Row 1: Month group headers
  // Row 2: Week numbers within each month
  const mHeaderRow1 = ML.map((m, mi) =>
    `<th colspan="${MW[mi] * 2}" style="text-align:center;background:#1B3A6B;color:#fff;font-size:10px;border:1px solid #2563EB">${m}</th>`
  ).join('');

  let weekNum = 0;
  const mHeaderRow2 = ML.map((m, mi) => {
    const cells = Array.from({length: MW[mi]}, (_, k) => {
      weekNum++;
      return `<th style="text-align:center;font-size:9px;background:#2563EB;color:#fff;padding:3px 1px;border:1px solid #3B82F6">M${weekNum}</th>
              <th style="text-align:center;font-size:8px;background:#1E40AF;color:#93C5FD;padding:3px 1px;border:1px solid #3B82F6">A</th>`;
    }).join('');
    return cells;
  }).join('');

  // ── Build table rows with rowspan for kode_mesin ─────────────
  let tableRows = '';
  groups.forEach(g => {
    const rowspan = g.items.length;
    g.items.forEach((r, idx) => {
      const checks = Array.isArray(r.minggu_check) ? r.minggu_check : Array(52).fill(false);
      let wi = 0;
      const weekCells = ML.map((m, mi) => {
        const cells = Array.from({length: MW[mi]}, (_, k) => {
          const done = checks[wi + k] === true;
          const sch = done
            ? `<td style="text-align:center;background:#DCFCE7;color:#16A34A;font-weight:700;font-size:10px;padding:2px">✓</td>`
            : `<td style="text-align:center;color:#CBD5E1;padding:2px;font-size:10px">·</td>`;
          const act = `<td style="background:#F8FAFC;border-left:1px dashed #E2E8F0;padding:2px"></td>`;
          return sch + act;
        }).join('');
        wi += MW[mi];
        return cells;
      }).join('');

      if (idx === 0) {
        tableRows += `<tr style="border-top:1.5px solid #94A3B8">
          <td rowspan="${rowspan}" style="text-align:center;vertical-align:middle;font-weight:700;border-right:1px solid #E2E8F0">${g.no}</td>
          <td rowspan="${rowspan}" style="vertical-align:middle;font-weight:700;color:#1B3A6B;white-space:pre-line;border-right:1px solid #E2E8F0;min-width:100px">${g.kode_mesin.replace(/\\n/g,'\n')}</td>
          <td style="text-align:center;font-size:10px">${r.no_bagian || ''}</td>
          <td style="font-size:10px">${r.bagian_mesin || '—'}</td>
          <td style="text-align:center;font-size:10px"><span style="padding:2px 6px;background:#DBEAFE;color:#1D4ED8;border-radius:4px">${r.frekuensi || '—'}</span></td>
          ${weekCells}
          <td rowspan="${rowspan}" style="vertical-align:top;font-size:10px;color:#666;border-left:1px solid #E2E8F0">${r.keterangan || ''}</td>
        </tr>`;
      } else {
        tableRows += `<tr>
          <td style="text-align:center;font-size:10px">${r.no_bagian || ''}</td>
          <td style="font-size:10px">${r.bagian_mesin || '—'}</td>
          <td style="text-align:center;font-size:10px"><span style="padding:2px 6px;background:#DBEAFE;color:#1D4ED8;border-radius:4px">${r.frekuensi || '—'}</span></td>
          ${weekCells}
        </tr>`;
      }
    });
  });

  const html = `
    <div style="font-size:11px;color:#555;margin-bottom:6px">Tahun: <strong>${tahun}</strong></div>
    <div style="overflow-x:auto">
    <table style="min-width:1200px;font-size:11px">
      <thead>
        <tr>
          <th rowspan="3" style="width:30px">No</th>
          <th rowspan="3" style="min-width:110px">Kode Mesin</th>
          <th colspan="3">Bagian Mesin</th>
          ${mHeaderRow1}
          <th rowspan="3" style="min-width:55px">Ket</th>
        </tr>
        <tr>
          <th style="width:28px;text-align:center">No.</th>
          <th style="min-width:80px">Nama</th>
          <th style="min-width:50px;text-align:center">Frek</th>
          ${mHeaderRow2}
        </tr>
        <tr>
          <th colspan="3" style="text-align:center;font-size:9px;color:#94A3B8;background:#F1F5F9;font-weight:400">—</th>
          ${ML.map((m, mi) => Array.from({length: MW[mi]}, () =>
            `<th style="text-align:center;font-size:8px;background:#EFF6FF;color:#1D4ED8;padding:2px">SCH</th>
             <th style="text-align:center;font-size:8px;background:#F0FDF4;color:#16A34A;padding:2px">ACT</th>`
          ).join('')).join('')}
        </tr>
      </thead>
      <tbody>${tableRows}</tbody>
    </table></div>
    <div style="margin-top:10px;font-size:10px;color:#777;padding:6px;border:1px solid #E2E8F0;border-radius:4px">
      <strong>Keterangan:</strong> &nbsp;
      SCH = Scheduled (Rencana) &nbsp;|&nbsp; ACT = Actual (Realisasi) &nbsp;|&nbsp;
      ✓ = Terlaksana &nbsp;|&nbsp; X = Ketidaknormalan
    </div>
    <div style="margin-top:24px;display:grid;grid-template-columns:1fr 1fr 1fr;gap:40px">
      <div style="text-align:center;border-top:1px solid #ccc;padding-top:8px;font-size:11px">Pelaksana</div>
      <div style="text-align:center;border-top:1px solid #ccc;padding-top:8px;font-size:11px">Diketahui Oleh</div>
      <div style="text-align:center;border-top:1px solid #ccc;padding-top:8px;font-size:11px">Kepala Departemen</div>
    </div>`;
  tpmOpenPrint(`SKEDUL PENGECEKAN BERKALA ${tahun}`, html);
}

// ════════════════════════════════════════════════════════════════
// 5. HISTORY CARD — Export CSV & Cetak
// ════════════════════════════════════════════════════════════════
async function _fetchAllTpmHistory() {
  // Ambil semua data history sesuai filter aktif (limit besar)
  const kode   = el('tpm-hc-kode')?.value || '';
  const dari   = el('tpm-hc-dari')?.value || '';
  const sampai = el('tpm-hc-sampai')?.value || '';
  const search = el('tpm-hc-search')?.value || '';
  return tpmFetch(
    `${TPM_API}?action=history_list${tpmDeptParam()}`
    + `&kode_mesin=${encodeURIComponent(kode)}`
    + `&tgl_dari=${dari}&tgl_sampai=${sampai}`
    + `&search=${encodeURIComponent(search)}`
    + `&page=1&limit=999`
  );
}

async function exportTpmHcCSV() {
  const res = await _fetchAllTpmHistory();
  if (!res?.success) { showToast('Gagal mengambil data', 'error'); return; }
  const headers = [
    'Tanggal','Kode Mesin','Aktivitas / Kerusakan',
    'Status Terencana (jam)','Status Abnormal (jam)','Status Darurat (jam)',
    'Penyebab Abnormal/Darurat','Tindakan Korektif / Perawatan',
    'Data Teknis / Alat Ukur','Hasil / Sesudah Perbaikan','Pelaksana'
  ];
  const rows = res.data.rows.map(r => [
    r.tanggal, r.kode_mesin, r.aktivitas,
    r.status_terencana_jam ?? '', r.status_abnormal_jam ?? '', r.status_darurat_jam ?? '',
    r.penyebab || '', r.tindakan || '', r.data_teknis || '', r.hasil || '', r.pelaksana || ''
  ]);
  const dari   = el('tpm-hc-dari')?.value || '';
  const sampai = el('tpm-hc-sampai')?.value || '';
  const suffix = (dari || sampai) ? `_${dari || 'all'}_sd_${sampai || 'now'}` : `_${new Date().toISOString().slice(0,10)}`;
  tpmDownloadCSV(`TPM_History_Card${suffix}.csv`, headers, rows);
  showToast(`CSV diunduh — ${res.data.total} rekaman`);
}

async function printTpmHc() {
  const res = await _fetchAllTpmHistory();
  if (!res?.success) { showToast('Gagal mengambil data', 'error'); return; }
  const rows = res.data.rows;
  const kode   = el('tpm-hc-kode')?.value || '';
  const dari   = el('tpm-hc-dari')?.value || '';
  const sampai = el('tpm-hc-sampai')?.value || '';
  const filterInfo = [
    kode ? `Mesin: <strong>${kode}</strong>` : '',
    dari ? `Dari: <strong>${dari}</strong>` : '',
    sampai ? `s/d: <strong>${sampai}</strong>` : '',
  ].filter(Boolean).join(' &nbsp;|&nbsp; ');

  const tableRows = rows.map(r => {
    const statusBadges = [
      r.status_terencana_jam != null ? `<span class="badge-sch">T: ${r.status_terencana_jam}j</span>` : '',
      r.status_abnormal_jam  != null ? `<span class="badge-ok">A: ${r.status_abnormal_jam}j</span>` : '',
      r.status_darurat_jam   != null ? `<span style="display:inline-block;padding:1px 6px;border-radius:99px;background:#FEE2E2;color:#DC2626;font-size:10px;font-weight:600">D: ${r.status_darurat_jam}j</span>` : '',
    ].filter(Boolean).join(' ');
    return `<tr>
      <td style="white-space:nowrap"><strong>${r.tanggal}</strong></td>
      <td style="font-weight:600;color:#1B3A6B">${r.kode_mesin}</td>
      <td>${r.aktivitas}</td>
      <td style="white-space:nowrap">${statusBadges || '—'}</td>
      <td style="color:#666">${r.penyebab || '—'}</td>
      <td>${r.tindakan || '—'}</td>
      <td style="color:#666">${r.data_teknis || '—'}</td>
      <td style="color:#16A34A">${r.hasil || '—'}</td>
      <td>${r.pelaksana || '—'}</td>
    </tr>`;
  }).join('');

  const html = `
    ${filterInfo ? `<div style="font-size:11px;color:#555;margin-bottom:6px">${filterInfo}</div>` : ''}
    <div style="font-size:11px;color:#555;margin-bottom:8px">Total rekaman: <strong>${rows.length}</strong></div>
    <table>
      <thead>
        <tr>
          <th>Tanggal</th><th>Kode Mesin</th><th>Aktivitas / Kerusakan</th>
          <th>Status (Jam)</th><th>Penyebab</th><th>Tindakan Korektif</th>
          <th>Data Teknis</th><th>Hasil</th><th>Pelaksana</th>
        </tr>
        <tr style="background:#2563EB">
          <th colspan="3" style="font-size:10px;color:#BFDBFE;font-weight:400">Identitas & Aktivitas</th>
          <th style="font-size:10px;color:#BFDBFE;font-weight:400">T=Terencana A=Abnormal D=Darurat</th>
          <th colspan="5" style="font-size:10px;color:#BFDBFE;font-weight:400">Detail Penanganan</th>
        </tr>
      </thead>
      <tbody>${tableRows}</tbody>
    </table>
    <div style="margin-top:24px;display:grid;grid-template-columns:1fr 1fr 1fr;gap:40px">
      <div style="text-align:center;border-top:1px solid #ccc;padding-top:8px;font-size:11px">Pelaksana</div>
      <div style="text-align:center;border-top:1px solid #ccc;padding-top:8px;font-size:11px">Pengawas</div>
      <div style="text-align:center;border-top:1px solid #ccc;padding-top:8px;font-size:11px">Kepala Departemen</div>
    </div>`;
  tpmOpenPrint('REKAMAN PERAWATAN DAN PERBAIKAN MESIN (HISTORY CARD)', html);
}

// ════════════════════════════════════════════════════════════════
// MATERIAL PERBAIKAN MOTOR
// ════════════════════════════════════════════════════════════════
const PRBAPI  = 'api/material_perbaikan.php';
const MMAAPI  = 'api/material_motor.php';
let _perbaikanEditId  = null;
let _matMotorMasters  = [];   // cache master material motor
let _matMotorEditId   = null;
let _perbaikanDebounce;

async function loadPerbaikanPage() {
  await Promise.all([loadPerbaikanSummary(), loadPerbaikan()]);
}

async function loadPerbaikanSummary() {
  const res = await apiFetch(`${PRBAPI}?action=summary`);
  if (!res.success) return;
  const d = res.data;
  document.getElementById('prb-kpi-total').textContent   = d.total_job   || 0;
  document.getElementById('prb-kpi-proses').textContent  = d.on_progress || 0;
  document.getElementById('prb-kpi-selesai').textContent = d.selesai     || 0;
  document.getElementById('prb-kpi-nilai').textContent   = fRp(d.total_nilai || 0);
  // Rekap grid
  document.getElementById('prb-rek-sp').textContent   = fRp(d.total_sparepart || 0);
  document.getElementById('prb-rek-jasa').textContent  = fRp(d.total_jasa     || 0);
  document.getElementById('prb-rek-mat').textContent   = fRp(d.total_material || 0);
}

function debouncePerbaikan() {
  clearTimeout(_perbaikanDebounce);
  _perbaikanDebounce = setTimeout(loadPerbaikan, 350);
}

async function loadPerbaikan() {
  const tbody   = document.getElementById('perbaikan-tbody');
  const status  = document.getElementById('prb-filter-status')?.value  || '';
  const kondisi = document.getElementById('prb-filter-kondisi')?.value || '';
  const search  = document.getElementById('prb-filter-search')?.value  || '';
  if (tbody) tbody.innerHTML = '<tr><td colspan="10" class="text-center" style="padding:24px"><span class="spinner"></span></td></tr>';

  const q = new URLSearchParams({action:'jobs'});
  if (status)  q.append('status',  status);
  if (kondisi) q.append('kondisi', kondisi);
  if (search)  q.append('search',  search);

  const res = await apiFetch(`${PRBAPI}?${q}`);
  if (!res.success) { if (tbody) tbody.innerHTML = `<tr><td colspan="10" class="text-center">Gagal load data</td></tr>`; return; }

  const count = document.getElementById('prb-count');
  if (count) count.textContent = `${res.data.length} job`;

  if (!res.data.length) {
    if (tbody) tbody.innerHTML = `<tr><td colspan="10"><div class="empty-state"><div class="icon">🔧</div>Belum ada job perbaikan</div></td></tr>`;
    return;
  }

  const statusBadge = s => {
    const m = {Selesai:'badge-success',Proses:'badge-warning',Draft:'badge-secondary',Batal:'badge-danger'};
    return `<span class="badge ${m[s]||'badge-secondary'}">${s}</span>`;
  };
  const kondisiBadge = k => {
    const colors = {Bocor:'amber',Kasar:'blue','Bocor & Kasar':'purple',Terbakar:'red','Gearbox Rusak':'red','Tidak Aktif':'secondary'};
    return k ? `<span class="badge pri-${colors[k]||'medium'}" style="font-size:10px">${k}</span>` : '—';
  };

  if (tbody) tbody.innerHTML = res.data.map(r => `
    <tr>
      <td><strong>${r.no_job}</strong></td>
      <td>${r.nama_motor||'—'}</td>
      <td>${kondisiBadge(r.kondisi)}</td>
      <td class="text-right">${r.daya_kw ? r.daya_kw+' kW' : '—'}</td>
      <td>${r.tgl_masuk||'—'}</td>
      <td>${r.teknisi||'—'}</td>
      <td class="text-center">${r.item_count||0}</td>
      <td class="text-right" style="font-weight:600;color:var(--sav)">${fRp(r.total_biaya)}</td>
      <td>${statusBadge(r.status)}</td>
      <td>
        <button class="btn btn-ghost btn-sm" onclick="openPerbaikanModal(${r.id})" title="Edit">✏️</button>
        <button class="btn btn-ghost btn-sm" style="color:var(--cm)" onclick="deletePerbaikanJob(${r.id},'${r.no_job}')" title="Hapus">🗑️</button>
      </td>
    </tr>`).join('');
}

async function openPerbaikanModal(editId = null) {
  _perbaikanEditId = editId;

  // Load master material motor (cache)
  if (!_matMotorMasters.length) {
    const rm = await apiFetch(`${MMAAPI}`);
    if (rm.success) _matMotorMasters = rm.data.filter(m => m.aktif == 1);
  }

  document.getElementById('modal-perbaikan-title').textContent = editId ? 'Edit Job Perbaikan' : 'Job Perbaikan Baru';

  if (!editId) {
    // Auto-generate no job
    const nj = await apiFetch(`${PRBAPI}?action=next_no`);
    document.getElementById('prbf-nojob').value       = nj.data?.no_job || '';
    document.getElementById('prbf-tgl').value         = new Date().toISOString().slice(0,10);
    document.getElementById('prbf-motor').value       = '';
    document.getElementById('prbf-kondisi').value     = '';
    document.getElementById('prbf-kw').value          = '';
    document.getElementById('prbf-teknisi').value     = '';
    document.getElementById('prbf-status').value      = 'Draft';
    document.getElementById('prbf-tgl-selesai').value = '';
    document.getElementById('prbf-ket').value         = '';
    document.getElementById('perbaikan-item-tbody').innerHTML = '';
    updatePerbaikanTotal();
  } else {
    const res = await apiFetch(`${PRBAPI}?action=job&id=${editId}`);
    if (!res.success) { toast('Gagal load data job','error'); return; }
    const j = res.data;
    document.getElementById('prbf-nojob').value       = j.no_job       || '';
    document.getElementById('prbf-tgl').value         = j.tgl_masuk    || '';
    document.getElementById('prbf-motor').value       = j.nama_motor   || '';
    document.getElementById('prbf-kondisi').value     = j.kondisi      || '';
    document.getElementById('prbf-kw').value          = j.daya_kw      || '';
    document.getElementById('prbf-teknisi').value     = j.teknisi      || '';
    document.getElementById('prbf-status').value      = j.status       || 'Draft';
    document.getElementById('prbf-tgl-selesai').value = j.tgl_selesai  || '';
    document.getElementById('prbf-ket').value         = j.keterangan   || '';
    document.getElementById('perbaikan-item-tbody').innerHTML = '';
    (j.items || []).forEach(it => addPerbaikanRow(it));
    updatePerbaikanTotal();
  }

  document.getElementById('modal-perbaikan').classList.add('open');
}

function closePerbaikanModal() {
  document.getElementById('modal-perbaikan').classList.remove('open');
  _perbaikanEditId = null;
}

function addPerbaikanRow(existing = null) {
  const tbody = document.getElementById('perbaikan-item-tbody');
  const idx   = tbody.rows.length + 1;

  // Build material select options
  const opts = _matMotorMasters.map(m =>
    `<option value="${m.id}" data-harga="${m.harga_satuan}" data-satuan="${m.satuan}" data-kat="${m.kategori}"
     ${existing?.nama_item === m.nama ? 'selected' : ''}>${m.nama}</option>`
  ).join('');

  const harga   = existing?.harga_satuan || 0;
  const qty     = existing?.qty     || 1;
  const satuan  = existing?.satuan  || 'pcs';
  const kat     = existing?.kategori|| 'Spare Part';
  const ket     = existing?.keterangan || '';
  const subtotal= Math.round(qty * harga);

  const katOpts = ['Spare Part','Jasa','Material'].map(k =>
    `<option value="${k}" ${k===kat?'selected':''}>${k}</option>`).join('');

  const tr = document.createElement('tr');
  tr.innerHTML = `
    <td style="padding:6px 8px;text-align:center;color:var(--text-2)">${idx}</td>
    <td style="padding:4px 6px">
      <div style="display:flex;gap:4px">
        <select class="form-control prb-mat-sel" style="flex:1;font-size:12px" onchange="onPerbaikanMatChange(this)">
          <option value="">— Pilih / Ketik —</option>
          ${opts}
        </select>
        <input type="text" class="form-control prb-nama" style="flex:1;font-size:12px" placeholder="Nama item..."
               value="${existing?.nama_item||''}">
      </div>
    </td>
    <td style="padding:4px 6px">
      <select class="form-control prb-kat" style="font-size:12px">${katOpts}</select>
    </td>
    <td style="padding:4px 6px">
      <input type="number" class="form-control prb-qty text-right" style="font-size:12px"
             value="${qty}" min="0.01" step="0.01" oninput="updatePerbaikanRow(this)">
    </td>
    <td style="padding:4px 6px">
      <input type="text" class="form-control prb-sat" style="font-size:12px" value="${satuan}">
    </td>
    <td style="padding:4px 6px">
      <input type="number" class="form-control prb-harga text-right" style="font-size:12px"
             value="${harga}" min="0" oninput="updatePerbaikanRow(this)">
    </td>
    <td style="padding:6px 8px;text-align:right;font-weight:600;font-size:12px" class="prb-sub">${fRp(subtotal)}</td>
    <td style="padding:4px 6px">
      <input type="text" class="form-control prb-ket" style="font-size:12px" value="${ket}" placeholder="Keterangan...">
    </td>
    <td style="padding:4px 6px;text-align:center">
      <button onclick="this.closest('tr').remove();updatePerbaikanTotal()"
              style="border:none;background:none;cursor:pointer;color:var(--cm);font-size:15px">✕</button>
    </td>`;
  tbody.appendChild(tr);
  updatePerbaikanTotal();
}

function onPerbaikanMatChange(sel) {
  const opt = sel.selectedOptions[0];
  if (!opt?.value) return;
  const tr = sel.closest('tr');
  const harga  = opt.dataset.harga  || 0;
  const satuan = opt.dataset.satuan || 'pcs';
  const kat    = opt.dataset.kat    || 'Spare Part';
  tr.querySelector('.prb-nama').value  = opt.text;
  tr.querySelector('.prb-harga').value = harga;
  tr.querySelector('.prb-sat').value   = satuan;
  const katSel = tr.querySelector('.prb-kat');
  if (katSel) katSel.value = kat;
  updatePerbaikanRow(tr.querySelector('.prb-qty'));
}

function updatePerbaikanRow(el) {
  const tr  = el.closest('tr');
  const qty   = parseFloat(tr.querySelector('.prb-qty')?.value)  || 0;
  const harga = parseInt(tr.querySelector('.prb-harga')?.value)  || 0;
  const sub   = Math.round(qty * harga);
  const subEl = tr.querySelector('.prb-sub');
  if (subEl) subEl.textContent = fRp(sub);
  updatePerbaikanTotal();
}

function updatePerbaikanTotal() {
  let total = 0;
  document.querySelectorAll('#perbaikan-item-tbody tr').forEach(tr => {
    const qty   = parseFloat(tr.querySelector('.prb-qty')?.value)  || 0;
    const harga = parseInt(tr.querySelector('.prb-harga')?.value)   || 0;
    total += Math.round(qty * harga);
  });
  const el = document.getElementById('perbaikan-grand-total');
  if (el) el.textContent = fRp(total);
}

function getPerbaikanItems() {
  const items = [];
  document.querySelectorAll('#perbaikan-item-tbody tr').forEach(tr => {
    const qty   = parseFloat(tr.querySelector('.prb-qty')?.value)  || 0;
    if (qty <= 0) return;
    const nama  = tr.querySelector('.prb-nama')?.value?.trim() || '';
    const kat   = tr.querySelector('.prb-kat')?.value  || 'Spare Part';
    const sat   = tr.querySelector('.prb-sat')?.value  || 'pcs';
    const harga = parseInt(tr.querySelector('.prb-harga')?.value)   || 0;
    const ket   = tr.querySelector('.prb-ket')?.value  || '';
    const selId = tr.querySelector('.prb-mat-sel')?.value;
    items.push({ nama_item:nama, kategori:kat, satuan:sat, qty, harga_satuan:harga, keterangan:ket });
  });
  return items;
}

async function submitPerbaikanJob() {
  const noJob   = document.getElementById('prbf-nojob').value.trim();
  const tglMsk  = document.getElementById('prbf-tgl').value;
  if (!noJob || !tglMsk) { toast('No. Job dan Tanggal Masuk wajib diisi','error'); return; }

  const payload = {
    action:      'save_job',
    no_job:      noJob,
    nama_motor:  document.getElementById('prbf-motor').value.trim()    || null,
    kondisi:     document.getElementById('prbf-kondisi').value         || null,
    daya_kw:     document.getElementById('prbf-kw').value             || null,
    tgl_masuk:   tglMsk,
    tgl_selesai: document.getElementById('prbf-tgl-selesai').value     || null,
    teknisi:     document.getElementById('prbf-teknisi').value.trim()  || null,
    keterangan:  document.getElementById('prbf-ket').value.trim()     || null,
    status:      document.getElementById('prbf-status').value,
    items:       getPerbaikanItems(),
  };
  if (_perbaikanEditId) payload.id = _perbaikanEditId;

  const btn = document.getElementById('btn-save-perbaikan');
  if (btn) { btn.disabled = true; btn.textContent = '⏳ Menyimpan...'; }

  const res = await apiFetch(PRBAPI, { method:'POST', body: JSON.stringify(payload) });
  if (btn) { btn.disabled = false; btn.textContent = '💾 Simpan Job'; }

  if (res.success) {
    toast(res.message, 'success');
    closePerbaikanModal();
    loadPerbaikanPage();
  } else {
    toast(res.message || 'Gagal menyimpan', 'error');
  }
}

async function deletePerbaikanJob(id, noJob) {
  if (!confirm(`Hapus job "${noJob}"? Semua item di dalamnya juga akan terhapus.`)) return;
  const res = await apiFetch(`${PRBAPI}?action=job&id=${id}`, { method:'DELETE' });
  if (res.success) { toast(res.message,'success'); loadPerbaikanPage(); }
  else toast(res.message||'Gagal hapus','error');
}

// ════════════════════════════════════════════════════════════════
// MASTER MATERIAL MOTOR (Pengaturan → Tab Material Motor)
// ════════════════════════════════════════════════════════════════

async function loadMatMotorTable() {
  const tbody = document.getElementById('mat-motor-tbody');
  if (tbody) tbody.innerHTML = '<tr><td colspan="8" class="text-center" style="padding:20px"><span class="spinner"></span></td></tr>';
  const res = await apiFetch(MMAAPI);
  if (!res.success) return;

  const katBadge = k => {
    const col = {' Spare Part':'blue', 'Jasa':'amber', 'Material':'green'};
    return `<span class="badge pri-${col[k]||'medium'}" style="font-size:10px">${k}</span>`;
  };

  if (tbody) tbody.innerHTML = res.data.length
    ? res.data.map(r => `
      <tr>
        <td><strong>${r.nama}</strong></td>
        <td>${r.satuan}</td>
        <td>${katBadge(r.kategori)}</td>
        <td class="text-right" style="font-weight:600">${fRp(r.harga_satuan)}</td>
        <td style="font-size:12px;color:var(--text-2)">${r.keterangan||'—'}</td>
        <td class="text-center">${r.aktif ? '<span class="badge badge-success">Aktif</span>' : '<span class="badge badge-secondary">Nonaktif</span>'}</td>
        <td class="text-center">${r.urutan}</td>
        <td>
          <button class="btn btn-ghost btn-sm" onclick="openMatMotorModal(${r.id})">✏️ Edit</button>
          <button class="btn btn-ghost btn-sm" style="color:var(--cm)" onclick="deleteMatMotor(${r.id},'${r.nama.replace(/'/g,"\\'")}')">🗑️</button>
        </td>
      </tr>`).join('')
    : '<tr><td colspan="8" class="text-center" style="padding:20px">Belum ada master material motor</td></tr>';

  // Refresh cache
  _matMotorMasters = res.data.filter(m => m.aktif == 1);
}

async function openMatMotorModal(id = null) {
  _matMotorEditId = id;
  document.getElementById('modal-mat-motor-title').textContent = id ? 'Edit Material Motor' : 'Tambah Material Motor';

  if (id) {
    const res = await apiFetch(MMAAPI);
    if (res.success) {
      const r = res.data.find(m => m.id == id);
      if (r) {
        document.getElementById('fmm-nama').value     = r.nama;
        document.getElementById('fmm-kategori').value = r.kategori;
        document.getElementById('fmm-satuan').value   = r.satuan;
        document.getElementById('fmm-harga').value    = r.harga_satuan;
        document.getElementById('fmm-ket').value      = r.keterangan || '';
        document.getElementById('fmm-urutan').value   = r.urutan;
        document.getElementById('fmm-aktif').checked  = r.aktif == 1;
      }
    }
  } else {
    document.getElementById('fmm-nama').value     = '';
    document.getElementById('fmm-kategori').value = 'Spare Part';
    document.getElementById('fmm-satuan').value   = 'pcs';
    document.getElementById('fmm-harga').value    = 0;
    document.getElementById('fmm-ket').value      = '';
    document.getElementById('fmm-urutan').value   = 0;
    document.getElementById('fmm-aktif').checked  = true;
  }
  document.getElementById('modal-mat-motor').classList.add('open');
}

function closeMatMotorModal() {
  document.getElementById('modal-mat-motor').classList.remove('open');
}

async function submitMatMotor() {
  const nama = document.getElementById('fmm-nama').value.trim();
  if (!nama) { toast('Nama material wajib diisi','error'); return; }
  const payload = {
    nama,
    kategori:    document.getElementById('fmm-kategori').value,
    satuan:      document.getElementById('fmm-satuan').value,
    harga_satuan:parseInt(document.getElementById('fmm-harga').value)||0,
    keterangan:  document.getElementById('fmm-ket').value.trim()||null,
    urutan:      parseInt(document.getElementById('fmm-urutan').value)||0,
    aktif:       document.getElementById('fmm-aktif').checked ? 1 : 0,
  };
  const method = _matMotorEditId ? 'PUT' : 'POST';
  const url    = _matMotorEditId ? `${MMAAPI}?id=${_matMotorEditId}` : MMAAPI;
  const res = await apiFetch(url, { method, body: JSON.stringify(payload) });
  if (res.success) {
    toast(res.message,'success');
    closeMatMotorModal();
    loadMatMotorTable();
    _matMotorMasters = []; // invalidate cache
  } else toast(res.message||'Gagal simpan','error');
}

async function deleteMatMotor(id, nama) {
  if (!confirm(`Hapus material "${nama}"?`)) return;
  const res = await apiFetch(`${MMAAPI}?id=${id}`, { method:'DELETE' });
  if (res.success) { toast(res.message,'success'); loadMatMotorTable(); _matMotorMasters=[]; }
  else toast(res.message||'Gagal hapus','error');
}
