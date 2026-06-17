let currentView = 'overview';
let map = null;
let mapMarkers = [];
let refreshTimer = null;
let logCurrentPage = 1;

// ── TOAST ─────────────────────────────────────────────────────────────────────
function toast(msg, type = '') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  document.getElementById('toast-container').appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

// ── NAVIGATION ────────────────────────────────────────────────────────────────
function switchView(name, btn) {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  document.getElementById(`view-${name}`).classList.add('active');
  btn.classList.add('active');
  currentView = name;

  if (name === 'livemap') initMap();
  loadCurrentView();
}

function loadCurrentView() {
  if (currentView === 'overview') { loadStats(); loadRecentLogs(); loadActiveNow(); }
  else if (currentView === 'livemap') loadLiveMap();
  else if (currentView === 'logs') loadLogs(logCurrentPage);
  else if (currentView === 'employees') loadEmployees();
}

// ── REVERSE GEOCODE ───────────────────────────────────────────────────────────
const geocodeCache = {};
async function reverseGeocode(lat, lng) {
  const key = `${lat.toFixed(4)},${lng.toFixed(4)}`;
  if (geocodeCache[key]) return geocodeCache[key];
  try {
    const res = await fetch(`/api/util/reverse-geocode?lat=${lat}&lng=${lng}`);
    const data = await res.json();
    geocodeCache[key] = data.address;
    return data.address;
  } catch { return '—'; }
}

// ── UTILS ─────────────────────────────────────────────────────────────────────
function fmtDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleDateString('id-ID', { day:'2-digit', month:'short', year:'numeric' }) + ' ' +
    d.toLocaleTimeString('id-ID', { hour:'2-digit', minute:'2-digit' });
}

function fmtDuration(startedAt, endedAt) {
  if (!startedAt) return '—';
  const ms = (endedAt ? new Date(endedAt) : new Date()) - new Date(startedAt);
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h}j ${m}m`;
  return `${m}m`;
}

function statusBadge(status) {
  if (status === 'active') return '<span class="badge badge-green">Aktif</span>';
  if (status === 'ended') return '<span class="badge badge-blue">Selesai</span>';
  return `<span class="badge">${status}</span>`;
}

// ── STATS ─────────────────────────────────────────────────────────────────────
async function loadStats() {
  try {
    const res = await fetch('/api/admin/stats');
    const d = await res.json();
    document.getElementById('s-active').textContent = d.activeNow;
    document.getElementById('s-today').textContent = d.todayTotal;
    document.getElementById('s-ended').textContent = d.todayEnded;
    document.getElementById('s-unique').textContent = d.uniqueEmployees;
  } catch {}
}

// ── RECENT LOGS (Overview) ────────────────────────────────────────────────────
async function loadRecentLogs() {
  try {
    const res = await fetch('/api/admin/logs?page=1&limit=5');
    const { data } = await res.json();
    const wrap = document.getElementById('recent-logs-body');
    if (!data.length) { wrap.innerHTML = '<div class="empty-state">Belum ada sesi.</div>'; return; }
    wrap.innerHTML = `<table>
      <thead><tr><th>User</th><th>Mulai</th><th>Durasi</th><th>Status</th></tr></thead>
      <tbody>${data.map(r => `
        <tr>
          <td><div style="font-size:13px;color:var(--text-primary);font-weight:500;">${r.employeeName}</div>
              <div class="mono" style="font-size:11px;color:var(--text-muted);">${r.employeeId}</div></td>
          <td class="mono" style="font-size:12px;">${fmtDate(r.startedAt)}</td>
          <td>${fmtDuration(r.startedAt, r.endedAt)}</td>
          <td>${statusBadge(r.status)}</td>
        </tr>`).join('')}
      </tbody>
    </table>`;
  } catch {}
}

// ── ACTIVE NOW (Overview) ─────────────────────────────────────────────────────
async function loadActiveNow() {
  try {
    const res = await fetch('/api/admin/live');
    const data = await res.json();
    const wrap = document.getElementById('active-now-body');
    if (!data.length) { wrap.innerHTML = '<div class="empty-state">Tidak ada karyawan aktif.</div>'; return; }

    wrap.innerHTML = `<div class="live-list">${data.map(r => `
      <div class="live-item" id="live-item-${r.id}">
        <div class="pulse-dot"></div>
        <div class="live-item-info">
          <div class="live-item-name">${r.employeeName}</div>
          <div class="live-item-meta" id="addr-${r.id}">${r.lastPing?.lat ? 'Memuat alamat...' : r.city || '—'}</div>
          <div class="live-item-meta">${r.isp || '—'}</div>
        </div>
        <button class="btn btn-danger btn-sm" onclick="adminEndShift('${r.id}')">Akhiri</button>
      </div>`).join('')}
    </div>`;

    // Load alamat untuk setiap karyawan yang punya koordinat
    for (const r of data) {
      if (!r.lastPing?.lat) continue;
      reverseGeocode(r.lastPing.lat, r.lastPing.lng).then(address => {
        const el = document.getElementById(`addr-${r.id}`);
        if (el) el.textContent = address;
      });
    }
  } catch {}
}

async function adminEndShift(shiftId) {
  if (!confirm('Akhiri shift karyawan ini?')) return;
  try {
    const res = await fetch(`/api/admin/shifts/${shiftId}/end`, { method: 'POST' });
    if (res.ok) { toast('Shift diakhiri.', 'success'); loadCurrentView(); }
    else toast('Gagal mengakhiri shift.', 'error');
  } catch { toast('Gagal mengakhiri shift.', 'error'); }
}

// ── LIVE MAP ──────────────────────────────────────────────────────────────────
function initMap() {
  if (map) return;
  map = L.map('map').setView([-2.5, 118], 5);
  L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
    attribution: '© OpenStreetMap contributors © CARTO',
    maxZoom: 19,
  }).addTo(map);
}

async function loadLiveMap() {
  if (!map) return;
  try {
    const res = await fetch('/api/admin/live');
    const data = await res.json();

    mapMarkers.forEach(m => map.removeLayer(m));
    mapMarkers = [];

    const sidebar = document.getElementById('map-sidebar');
    if (!data.length) {
      sidebar.innerHTML = '<div class="empty-state">Tidak ada karyawan aktif.</div>';
      return;
    }

    sidebar.innerHTML = data.map(r => `
      <div class="live-item" style="flex-direction:column;align-items:flex-start;gap:6px;">
        <div style="display:flex;align-items:center;gap:8px;width:100%;">
          <div class="pulse-dot"></div>
          <div class="live-item-name" style="flex:1;">${r.employeeName}</div>
          <span class="badge badge-green" style="font-size:10px;">Aktif</span>
        </div>
        <div class="live-item-meta">${r.city || '—'} · ${r.isp || '—'}</div>
        ${r.lastPing?.lat ? `<div class="live-item-meta">${r.lastPing.lat.toFixed(5)}, ${r.lastPing.lng.toFixed(5)}</div>` : '<div class="live-item-meta">GPS belum tersedia</div>'}
      </div>`).join('');

    const bounds = [];
    for (const r of data) {
      if (!r.lastPing?.lat) continue;
      const icon = L.divIcon({ className: '', html: '<div class="custom-marker"></div>', iconSize: [16,16], iconAnchor: [8,8] });
      const marker = L.marker([r.lastPing.lat, r.lastPing.lng], { icon }).addTo(map);

      // Popup awal
      marker.bindPopup(`<div style="font-family:Inter,sans-serif;font-size:13px;min-width:220px;">
        <div style="font-weight:600;margin-bottom:4px;">${r.employeeName}</div>
        <div style="color:#888;font-size:12px;margin-bottom:8px;">${r.employeeId}</div>
        <div style="color:#aaa;font-size:12px;">Memuat alamat...</div>
      </div>`);

      // Saat popup dibuka, load alamat
      marker.on('popupopen', async () => {
        const address = await reverseGeocode(r.lastPing.lat, r.lastPing.lng);
        const gmapsUrl = `https://www.google.com/maps?q=${r.lastPing.lat},${r.lastPing.lng}`;
        marker.setPopupContent(`<div style="font-family:Inter,sans-serif;font-size:13px;min-width:220px;">
          <div style="font-weight:600;margin-bottom:4px;">${r.employeeName}</div>
          <div style="color:#888;font-size:12px;margin-bottom:8px;">${r.employeeId}</div>
          <hr style="border-color:#333;margin:6px 0;">
          <div style="margin-bottom:6px;">${address}</div>
          <a href="${gmapsUrl}" target="_blank" style="display:inline-block;font-size:11px;color:#00e5cc;text-decoration:none;border:1px solid rgba(0,229,204,0.3);border-radius:4px;padding:3px 8px;margin-bottom:6px;">Buka di Google Maps ↗</a>
          <div style="font-family:monospace;font-size:11px;color:#888;">${r.lastPing.lat.toFixed(6)}, ${r.lastPing.lng.toFixed(6)}</div>
          <div style="color:#888;font-size:11px;margin-top:6px;">ISP: ${r.isp || '—'}</div>
          <div style="color:#888;font-size:11px;">${fmtDate(r.lastPing.timestamp)}</div>
        </div>`);
      });

      mapMarkers.push(marker);
      bounds.push([r.lastPing.lat, r.lastPing.lng]);
    }

    if (bounds.length) map.fitBounds(bounds, { padding: [40,40], maxZoom: 14 });
  } catch {}
}

// ── LOGS ──────────────────────────────────────────────────────────────────────
async function loadLogs(page = 1) {
  logCurrentPage = page;
  const empFilter = document.getElementById('log-filter-emp')?.value.trim() || '';
  const dateFrom = document.getElementById('log-filter-from')?.value || '';
  const dateTo = document.getElementById('log-filter-to')?.value || '';

  const params = new URLSearchParams({ page, limit: 20 });
  if (empFilter) params.set('employeeId', empFilter);
  if (dateFrom) params.set('dateFrom', dateFrom);
  if (dateTo) params.set('dateTo', dateTo);

  try {
    const res = await fetch(`/api/admin/logs?${params}`);
    const { data, total, pages } = await res.json();
    const wrap = document.getElementById('logs-table-wrap');

    if (!data.length) { wrap.innerHTML = '<div class="empty-state">Tidak ada log ditemukan.</div>'; return; }

    const from = (page - 1) * 20 + 1;
    const to = Math.min(page * 20, total);

    wrap.innerHTML = `
      <table>
        <thead><tr>
          <th>User</th><th>Mulai</th><th>Selesai</th><th>Durasi</th>
          <th>IP</th><th>ISP</th><th>Kota</th><th>Operator</th><th>Ping</th><th>Status</th><th></th>
        </tr></thead>
        <tbody>${data.map(r => `
          <tr>
            <td><div style="font-size:13px;color:var(--text-primary);font-weight:500;">${r.employeeName}</div>
                <div class="mono" style="font-size:11px;color:var(--text-muted);">${r.employeeId}</div></td>
            <td class="mono" style="font-size:12px;">${fmtDate(r.startedAt)}</td>
            <td class="mono" style="font-size:12px;">${r.endedAt ? fmtDate(r.endedAt) : '—'}</td>
            <td>${fmtDuration(r.startedAt, r.endedAt)}</td>
            <td class="mono" style="font-size:11px;">${r.ip || '—'}</td>
            <td style="font-size:12px;">${r.isp || '—'}</td>
            <td style="font-size:12px;">${r.city || '—'}</td>
            <td style="font-size:12px;">${r.operator || '—'}</td>
            <td style="font-size:12px;">${r.pingCount ?? 0}</td>
            <td>${statusBadge(r.status)}</td>
            <td><button class="btn btn-ghost btn-sm" onclick="deleteLog('${r.id}')">Hapus</button></td>
          </tr>`).join('')}
        </tbody>
      </table>
      <div class="table-footer">
        <span class="showing-text">SHOWING <strong>${from}–${to}</strong> OF <strong>${total}</strong></span>
        <div class="pagination">
          <button class="pg-btn" onclick="loadLogs(${page - 1})" ${page <= 1 ? 'disabled' : ''}>‹</button>
          ${Array.from({length: Math.min(pages, 7)}, (_, i) => {
            const p = i + 1;
            return `<button class="pg-btn ${p === page ? 'active' : ''}" onclick="loadLogs(${p})">${p}</button>`;
          }).join('')}
          <button class="pg-btn" onclick="loadLogs(${page + 1})" ${page >= pages ? 'disabled' : ''}>›</button>
        </div>
      </div>`;
  } catch {}
}

async function deleteLog(id) {
  if (!confirm('Hapus log ini?')) return;
  try {
    const res = await fetch(`/api/admin/logs/${id}`, { method: 'DELETE' });
    if (res.ok) { toast('Log dihapus.', 'success'); loadLogs(logCurrentPage); }
    else toast('Gagal hapus log.', 'error');
  } catch { toast('Gagal hapus log.', 'error'); }
}

function clearLogFilters() {
  document.getElementById('log-filter-emp').value = '';
  document.getElementById('log-filter-from').value = '';
  document.getElementById('log-filter-to').value = '';
  loadLogs(1);
}

// ── EMPLOYEES ─────────────────────────────────────────────────────────────────
async function loadEmployees() {
  try {
    const res = await fetch('/api/admin/employees');
    const data = await res.json();
    const wrap = document.getElementById('employees-table-wrap');
    if (!data.length) { wrap.innerHTML = '<div class="empty-state">Belum ada karyawan.</div>'; return; }

    wrap.innerHTML = `
      <table>
        <thead><tr><th>ID</th><th>Nama</th><th>Role</th><th>Status</th><th>Dibuat</th><th>Link</th></tr></thead>
        <tbody>${data.map(e => `
          <tr>
            <td class="mono" style="font-size:12px;">${e.id}</td>
            <td style="font-size:13px;color:var(--text-primary);font-weight:500;">${e.name}</td>
            <td><span class="badge badge-cyan">${e.role}</span></td>
            <td>${e.active ? '<span class="badge badge-green">Aktif</span>' : '<span class="badge badge-red">Nonaktif</span>'}</td>
            <td class="mono" style="font-size:12px;">${e.createdAt ? fmtDate(e.createdAt) : '—'}</td>
            <td style="display:flex;gap:6px;">
              <button class="btn btn-ghost btn-sm" onclick="copyShiftLink('${e.name}')">
                Copy Link
              </button>
              <button class="btn btn-ghost btn-sm" onclick="toggleEmployee('${e.id}', ${!e.active})">
                ${e.active ? 'Nonaktifkan' : 'Aktifkan'}
              </button>
            </td>
          </tr>`).join('')}
        </tbody>
      </table>`;
  } catch {}
}

function copyShiftLink(name) {
  const baseUrlInput = document.getElementById('base-url').value.trim().replace(/\/$/, '');
  if (!baseUrlInput) {
    toast('Isi Base URL dulu (URL tunnel/domain kamu).', 'error');
    document.getElementById('base-url').focus();
    return;
  }
  const url = `${baseUrlInput}/auto?name=${encodeURIComponent(name)}`;
  navigator.clipboard.writeText(url).then(() => {
    toast(`Link ${name} disalin!`, 'success');
  }).catch(() => {
    prompt('Copy link ini:', url);
  });
}

async function toggleEmployee(id, active) {
  try {
    const res = await fetch(`/api/admin/employees/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ active }),
    });
    if (res.ok) { toast(`User ${active ? 'diaktifkan' : 'dinonaktifkan'}.`, 'success'); loadEmployees(); }
    else toast('Gagal mengubah status.', 'error');
  } catch { toast('Gagal mengubah status.', 'error'); }
}

// ── MODAL TAMBAH KARYAWAN ─────────────────────────────────────────────────────
function openAddModal() {
  document.getElementById('add-modal').classList.add('open');
  document.getElementById('modal-error').classList.remove('show');
  document.getElementById('new-id').value = '';
  document.getElementById('new-name').value = '';
  document.getElementById('new-role').value = 'driver';
}
function closeAddModal() {
  document.getElementById('add-modal').classList.remove('open');
}
document.getElementById('add-modal').addEventListener('click', e => {
  if (e.target === e.currentTarget) closeAddModal();
});

async function addEmployee() {
  const id = document.getElementById('new-id').value.trim();
  const name = document.getElementById('new-name').value.trim();
  const role = document.getElementById('new-role').value;
  const errEl = document.getElementById('modal-error');

  if (!id || !name) { errEl.textContent = 'ID dan nama wajib diisi.'; errEl.classList.add('show'); return; }

  try {
    const res = await fetch('/api/admin/employees', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, name, role }),
    });
    const data = await res.json();
    if (!res.ok) { errEl.textContent = data.error || 'Gagal menambah karyawan.'; errEl.classList.add('show'); return; }
    closeAddModal();
    toast('User berhasil ditambahkan.', 'success');
    loadEmployees();
  } catch { errEl.textContent = 'Tidak dapat menghubungi server.'; errEl.classList.add('show'); }
}

// ── SETTINGS ──────────────────────────────────────────────────────────────────
async function clearOldLogs() {
  if (!confirm('Hapus semua log shift yang lebih dari 30 hari? Aksi ini tidak dapat dibatalkan.')) return;
  try {
    const res = await fetch('/api/admin/logs?limit=9999');
    const { data } = await res.json();
    const cutoff = new Date(Date.now() - 30 * 24 * 3600 * 1000);
    const old = data.filter(l => new Date(l.startedAt) < cutoff);
    let deleted = 0;
    for (const l of old) {
      const r = await fetch(`/api/admin/logs/${l.id}`, { method: 'DELETE' });
      if (r.ok) deleted++;
    }
    toast(`${deleted} log dihapus.`, 'success');
  } catch { toast('Gagal menghapus log.', 'error'); }
}

// ── DATA BREACH & OSINT ───────────────────────────────────────────────────────

function generateEmails(name) {
  const parts = name.trim().toLowerCase().replace(/[^a-z\s]/g, '').split(/\s+/);
  const first = parts[0] || '';
  const last = parts[parts.length - 1] || '';
  const domains = ['gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'icloud.com', 'protonmail.com'];
  const patterns = new Set();
  if (first && last && first !== last) {
    patterns.add(`${first}.${last}`);
    patterns.add(`${first}${last}`);
    patterns.add(`${first}_${last}`);
    patterns.add(`${first[0]}${last}`);
    patterns.add(`${first}.${last[0]}`);
    patterns.add(`${last}.${first}`);
  }
  if (first) patterns.add(first);
  if (last) patterns.add(last);
  const emails = [];
  for (const d of domains) for (const p of patterns) emails.push(`${p}@${d}`);
  return emails;
}

function osintLink(label, url, color = '') {
  return `<a href="${url}" target="_blank" rel="noopener" class="breach-link" style="${color ? `border-color:${color};color:${color};` : ''}">${label} ↗</a>`;
}

async function runBreachSearch() {
  const name = document.getElementById('breach-name').value.trim();
  if (!name) { toast('Masukkan nama target.', 'error'); return; }

  const btn = document.getElementById('breach-btn');
  btn.disabled = true;
  btn.innerHTML = '<div class="spinner"></div> Mencari...';

  document.getElementById('breach-results').style.display = 'block';
  const enc = encodeURIComponent(name);
  const nameQ = encodeURIComponent(`"${name}"`);

  // ① Email permutasi
  const emails = generateEmails(name);
  document.getElementById('email-count').textContent = `${emails.length} variasi`;
  document.getElementById('email-list').innerHTML = emails.map(e =>
    `<div class="breach-email-item">
      <span style="font-family:var(--font-mono);font-size:12px;color:var(--text-primary);">${e}</span>
      <button class="btn btn-ghost btn-sm" style="padding:3px 8px;font-size:10px;" onclick="navigator.clipboard.writeText('${e}').then(()=>toast('Disalin!','success'))">copy</button>
    </div>`
  ).join('');

  // ④ Google Dorks
  const dorks = [
    [`Pastebin leak`, `https://www.google.com/search?q=${nameQ}+site:pastebin.com`],
    [`Paste sites`, `https://www.google.com/search?q=${nameQ}+site:paste.ee+OR+site:ghostbin.com+OR+site:hastebin.com`],
    [`Leaked DB`, `https://www.google.com/search?q=${nameQ}+"leaked"+OR+"breach"+OR+"dump"+filetype:txt`],
    [`PDF dokumen`, `https://www.google.com/search?q=${nameQ}+filetype:pdf`],
    [`Spreadsheet`, `https://www.google.com/search?q=${nameQ}+filetype:xls+OR+filetype:csv`],
    [`Forum leak`, `https://www.google.com/search?q=${nameQ}+site:raidforums.com+OR+site:breachforums.com`],
    [`Cache Google`, `https://www.google.com/search?q=cache:${enc}`],
  ];
  document.getElementById('dork-list').innerHTML = dorks.map(([l, u]) => osintLink(l, u, 'var(--accent)')).join('');

  // ⑤ Social Media
  const social = [
    [`LinkedIn`, `https://www.linkedin.com/search/results/people/?keywords=${enc}`],
    [`Facebook`, `https://www.facebook.com/search/people/?q=${enc}`],
    [`Instagram`, `https://www.instagram.com/explore/search/keyword/?q=${enc}`],
    [`Twitter/X`, `https://twitter.com/search?q=${nameQ}&f=user`],
    [`TikTok`, `https://www.tiktok.com/search/user?q=${enc}`],
    [`Webmii`, `https://webmii.com/people?n=${enc}`],
    [`Peekyou`, `https://www.peekyou.com/${enc.replace(/%20/g, '_')}`],
    [`Pipl`, `https://pipl.com/search/?q=${enc}`],
  ];
  document.getElementById('social-list').innerHTML = social.map(([l, u]) => osintLink(l, u, 'var(--blue)')).join('');

  // ⑥ Indonesia Specific
  const indo = [
    [`KPU/NIK dork`, `https://www.google.com/search?q=${nameQ}+site:kpu.go.id+OR+"NIK"+OR+"KTP"`],
    [`Tokopedia leak`, `https://www.google.com/search?q=${nameQ}+"tokopedia"+leak`],
    [`BPJS dork`, `https://www.google.com/search?q=${nameQ}+"BPJS"+leak`],
    [`Bukalapak leak`, `https://www.google.com/search?q=${nameQ}+"bukalapak"+breach`],
    [`IndiHome dork`, `https://www.google.com/search?q=${nameQ}+"IndiHome"+OR+"Telkom"+leak`],
    [`Forum Indo`, `https://www.google.com/search?q=${nameQ}+site:kaskus.co.id`],
  ];
  document.getElementById('indo-list').innerHTML = indo.map(([l, u]) => osintLink(l, u, 'var(--green)')).join('');

  // ⑦ OSINT Aggregators
  const osint = [
    [`IntelligenceX`, `https://intelx.io/?s=${enc}`],
    [`Ahmia (Tor)`, `https://ahmia.fi/search/?q=${enc}`],
    [`DuckDuckGo`, `https://duckduckgo.com/?q=${nameQ}`],
    [`Bing`, `https://www.bing.com/search?q=${nameQ}`],
    [`GitHub Search`, `https://github.com/search?q=${nameQ}&type=code`],
    [`Wayback Machine`, `https://web.archive.org/web/*/${enc}`],
    [`Shodan`, `https://www.shodan.io/search?query=${enc}`],
    [`Have I Been Pwned`, `https://haveibeenpwned.com/`],
  ];
  document.getElementById('osint-list').innerHTML = osint.map(([l, u]) => osintLink(l, u, 'var(--yellow)')).join('');

  // ② GitHub (fetch otomatis)
  try {
    const ghRes = await fetch(`/api/breach/search?name=${enc}&type=github`);
    const ghData = await ghRes.json();
    const ghCount = ghData.github?.length || 0;
    document.getElementById('github-count').textContent = `${ghCount} hasil`;
    document.getElementById('github-count').className = `badge ${ghCount > 0 ? 'badge-red' : 'badge-green'}`;
    if (ghCount > 0) {
      document.getElementById('github-list').innerHTML = `<table>
        <thead><tr><th>File</th><th>Repository</th><th>Path</th></tr></thead>
        <tbody>${ghData.github.map(r => `
          <tr>
            <td><a href="${r.url}" target="_blank" style="color:var(--accent);text-decoration:none;">${r.file}</a></td>
            <td><a href="${r.repoUrl}" target="_blank" style="color:var(--text-secondary);text-decoration:none;font-size:12px;">${r.repo}</a></td>
            <td style="font-size:11px;color:var(--text-muted);">${r.path}</td>
          </tr>`).join('')}
        </tbody>
      </table>`;
    } else {
      document.getElementById('github-list').innerHTML = '<div class="empty-state" style="color:var(--green);">Tidak ditemukan di GitHub.</div>';
    }
  } catch {
    document.getElementById('github-count').textContent = 'Error';
    document.getElementById('github-list').innerHTML = '<div class="empty-state">Gagal fetch GitHub.</div>';
  }

  // ③ Wayback Machine (fetch otomatis)
  try {
    const wbRes = await fetch(`/api/breach/search?name=${enc}&type=wayback`);
    const wbData = await wbRes.json();
    const wbCount = wbData.wayback?.length || 0;
    document.getElementById('wayback-count').textContent = `${wbCount} hasil`;
    document.getElementById('wayback-count').className = `badge ${wbCount > 0 ? 'badge-red' : 'badge-green'}`;
    if (wbCount > 0) {
      document.getElementById('wayback-list').innerHTML = `<table>
        <thead><tr><th>URL</th><th>Tanggal Arsip</th></tr></thead>
        <tbody>${wbData.wayback.map(r => `
          <tr>
            <td><a href="${r.archived}" target="_blank" style="color:var(--accent);text-decoration:none;font-size:12px;">${r.url.substring(0, 60)}${r.url.length > 60 ? '...' : ''}</a></td>
            <td class="mono" style="font-size:11px;">${r.timestamp.substring(0,4)}-${r.timestamp.substring(4,6)}-${r.timestamp.substring(6,8)}</td>
          </tr>`).join('')}
        </tbody>
      </table>`;
    } else {
      document.getElementById('wayback-list').innerHTML = '<div class="empty-state" style="color:var(--green);">Tidak ditemukan di Wayback Machine.</div>';
    }
  } catch {
    document.getElementById('wayback-count').textContent = 'Error';
    document.getElementById('wayback-list').innerHTML = '<div class="empty-state">Gagal fetch Wayback Machine.</div>';
  }

  btn.disabled = false;
  btn.textContent = 'Investigasi';
}

// ── AUTO REFRESH ──────────────────────────────────────────────────────────────
function startAutoRefresh() {
  clearInterval(refreshTimer);
  refreshTimer = setInterval(() => loadCurrentView(), 30000);
}

// ── INIT ──────────────────────────────────────────────────────────────────────
loadCurrentView();
startAutoRefresh();

document.getElementById('breach-name')?.addEventListener('keydown', e => {
  if (e.key === 'Enter') runBreachSearch();
});
