import express from 'express';
import cors from 'cors';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { readFile, writeFile, mkdir, stat } from 'fs/promises';
import { Low } from 'lowdb';
import { JSONFile } from 'lowdb/node';
import { v4 as uuidv4 } from 'uuid';

const __dirname = dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = 3000;

// Middleware
app.set('trust proxy', true);
app.use(cors({ origin: ['http://localhost:3000', 'http://127.0.0.1:3000'] }));
app.use(express.json());
app.use(express.static(join(__dirname, 'public')));

// Database setup
const dbFile = join(__dirname, 'data', 'db.json');
const adapter = new JSONFile(dbFile);
const defaultData = { employees: [], sessions: [], shifts: [] };
const db = new Low(adapter, defaultData);

await db.read();

// Seed data jika employees kosong
if (!db.data.employees || db.data.employees.length === 0) {
  db.data.employees = [
    { id: 'ADMIN001', name: 'Head of Office', role: 'admin', active: true, createdAt: new Date().toISOString() },
    { id: 'DRV001', name: 'Budi Santoso', role: 'driver', active: true, createdAt: new Date().toISOString() },
    { id: 'DRV002', name: 'Sari Dewi', role: 'driver', active: true, createdAt: new Date().toISOString() },
    { id: 'STF001', name: 'Andi Pratama', role: 'staff', active: true, createdAt: new Date().toISOString() },
  ];
  await db.write();
}

// Operator detection
const OPERATOR_PREFIXES = {
  '0811': 'Telkomsel', '0812': 'Telkomsel', '0813': 'Telkomsel',
  '0821': 'Telkomsel', '0822': 'Telkomsel', '0823': 'Telkomsel',
  '0851': 'Telkomsel', '0852': 'Telkomsel', '0853': 'Telkomsel',
  '0814': 'Indosat', '0815': 'Indosat', '0816': 'Indosat',
  '0855': 'Indosat', '0856': 'Indosat', '0857': 'Indosat', '0858': 'Indosat',
  '0817': 'XL Axiata', '0818': 'XL Axiata', '0819': 'XL Axiata',
  '0859': 'XL Axiata', '0877': 'XL Axiata', '0878': 'XL Axiata',
  '0895': 'Tri', '0896': 'Tri', '0897': 'Tri', '0898': 'Tri', '0899': 'Tri',
  '0881': 'Smartfren', '0882': 'Smartfren', '0883': 'Smartfren',
  '0884': 'Smartfren', '0885': 'Smartfren', '0886': 'Smartfren',
  '0887': 'Smartfren', '0888': 'Smartfren', '0889': 'Smartfren',
  '0831': 'Axis', '0832': 'Axis', '0833': 'Axis', '0838': 'Axis',
  '021': 'Telkom', '022': 'Telkom', '031': 'Telkom',
};

function detectOperator(phone) {
  const cleaned = phone.replace(/[\s\-\+]/g, '').replace(/^62/, '0');
  const prefix4 = cleaned.substring(0, 4);
  const prefix3 = cleaned.substring(0, 3);
  return OPERATOR_PREFIXES[prefix4] || OPERATOR_PREFIXES[prefix3] || 'Tidak Diketahui';
}

// Auth middleware
function requireAuth(req, res, next) {
  const authHeader = req.headers['authorization'];
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  const token = authHeader.slice(7);
  const session = db.data.sessions.find(s => s.token === token && s.status === 'active');
  if (!session) return res.status(401).json({ error: 'Session tidak valid atau sudah berakhir' });
  req.session = session;
  next();
}

// ── AUTH ──────────────────────────────────────────────────────────────────────

app.post('/api/auth/login', async (req, res) => {
  const { employeeId, name } = req.body;
  if (!name) return res.status(400).json({ error: 'Nama wajib diisi' });

  await db.read();
  const employee = db.data.employees.find(e => {
    const nameMatch = e.name.toLowerCase() === name.toLowerCase() && e.active;
    if (employeeId) return e.id === employeeId && nameMatch;
    return nameMatch;
  });
  if (!employee) return res.status(401).json({ error: 'ID atau nama tidak cocok' });

  const token = uuidv4();
  const session = {
    token,
    employeeId: employee.id,
    employeeName: employee.name,
    role: employee.role,
    loginAt: new Date().toISOString(),
    status: 'active',
  };
  db.data.sessions.push(session);
  await db.write();

  res.json({ token, employee: { id: employee.id, name: employee.name, role: employee.role } });
});

app.get('/api/auth/session/:token', async (req, res) => {
  await db.read();
  const session = db.data.sessions.find(s => s.token === req.params.token);
  if (!session) return res.status(404).json({ error: 'Session tidak ditemukan' });
  res.json(session);
});

// ── SHIFT ─────────────────────────────────────────────────────────────────────

app.post('/api/shift/start', requireAuth, async (req, res) => {
  const { phoneNumber, consentGiven } = req.body;
  if (!consentGiven) return res.status(400).json({ error: 'Consent diperlukan' });

  // IP lookup dari backend
  const clientIP = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.ip;
  let ipData = { ip: clientIP, country: '-', countryCode: '-', regionName: '-', city: '-', isp: '-', timezone: '-', lat: 0, lng: 0 };

  try {
    const lookupIP = clientIP === '::1' || clientIP === '127.0.0.1' ? '' : clientIP;
    const resp = await fetch(`http://ip-api.com/json/${lookupIP}?fields=status,country,countryCode,regionName,city,isp,timezone,lat,lon,query`);
    const data = await resp.json();
    if (data.status === 'success') {
      ipData = { ip: data.query, country: data.country, countryCode: data.countryCode, regionName: data.regionName, city: data.city, isp: data.isp, timezone: data.timezone, lat: data.lat, lng: data.lon };
    }
  } catch (_) { }

  const operator = detectOperator(phoneNumber || '');
  const shift = {
    id: uuidv4(),
    employeeId: req.session.employeeId,
    employeeName: req.session.employeeName,
    sessionToken: req.session.token,
    startedAt: new Date().toISOString(),
    endedAt: null,
    status: 'active',
    ip: ipData.ip,
    isp: ipData.isp,
    city: ipData.city,
    region: ipData.regionName,
    country: ipData.country,
    countryCode: ipData.countryCode,
    timezone: ipData.timezone,
    networkLat: ipData.lat,
    networkLng: ipData.lng,
    phone: phoneNumber || '',
    operator,
    pings: [],
  };

  db.data.shifts.push(shift);
  await db.write();

  res.json({ shiftId: shift.id, startedAt: shift.startedAt });
});

app.post('/api/shift/ping', requireAuth, async (req, res) => {
  const { shiftId, lat, lng, accuracy, heading, speed } = req.body;
  await db.read();
  const shift = db.data.shifts.find(s => s.id === shiftId && s.employeeId === req.session.employeeId && s.status === 'active');
  if (!shift) return res.status(404).json({ error: 'Shift tidak ditemukan' });

  shift.pings.push({
    timestamp: new Date().toISOString(),
    lat: lat ?? null,
    lng: lng ?? null,
    accuracy: accuracy ?? null,
    heading: heading ?? null,
    speed: speed ?? null,
  });
  await db.write();

  res.json({ ok: true, timestamp: new Date().toISOString() });
});

app.post('/api/shift/end', requireAuth, async (req, res) => {
  const { shiftId } = req.body;
  await db.read();
  const shift = db.data.shifts.find(s => s.id === shiftId && s.employeeId === req.session.employeeId && s.status === 'active');
  if (!shift) return res.status(404).json({ error: 'Shift tidak ditemukan' });

  shift.endedAt = new Date().toISOString();
  shift.status = 'ended';

  const session = db.data.sessions.find(s => s.token === req.session.token);
  if (session) session.status = 'completed';

  await db.write();

  const duration = Math.floor((new Date(shift.endedAt) - new Date(shift.startedAt)) / 1000);
  res.json({ ok: true, duration });
});

// ── ADMIN ─────────────────────────────────────────────────────────────────────

app.get('/api/admin/live', async (req, res) => {
  await db.read();
  const active = db.data.shifts
    .filter(s => s.status === 'active')
    .map(s => ({
      ...s,
      lastPing: s.pings.length > 0 ? s.pings[s.pings.length - 1] : null,
      pings: undefined,
    }));
  res.json(active);
});

app.get('/api/admin/logs', async (req, res) => {
  await db.read();
  let { page = 1, limit = 20, employeeId, dateFrom, dateTo } = req.query;
  page = parseInt(page);
  limit = parseInt(limit);

  let logs = [...db.data.shifts].sort((a, b) => new Date(b.startedAt) - new Date(a.startedAt));
  if (employeeId) logs = logs.filter(l => l.employeeId === employeeId);
  if (dateFrom) logs = logs.filter(l => new Date(l.startedAt) >= new Date(dateFrom));
  if (dateTo) logs = logs.filter(l => new Date(l.startedAt) <= new Date(dateTo + 'T23:59:59'));

  const total = logs.length;
  const pages = Math.ceil(total / limit);
  const data = logs.slice((page - 1) * limit, page * limit).map(s => ({ ...s, pings: undefined, pingCount: s.pings?.length ?? 0 }));

  res.json({ data, total, page, pages });
});

app.get('/api/admin/stats', async (req, res) => {
  await db.read();
  const today = new Date().toDateString();
  const activeNow = db.data.shifts.filter(s => s.status === 'active').length;
  const todayShifts = db.data.shifts.filter(s => new Date(s.startedAt).toDateString() === today);
  const uniqueEmployees = new Set(db.data.shifts.map(s => s.employeeId)).size;

  const cityCount = {};
  const ispCount = {};
  const opCount = {};
  for (const s of db.data.shifts) {
    if (s.city) cityCount[s.city] = (cityCount[s.city] || 0) + 1;
    if (s.isp) ispCount[s.isp] = (ispCount[s.isp] || 0) + 1;
    if (s.operator) opCount[s.operator] = (opCount[s.operator] || 0) + 1;
  }

  const topCities = Object.entries(cityCount).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([city, count]) => ({ city, count }));
  const topOperators = Object.entries(opCount).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([op, count]) => ({ operator: op, count }));
  const topISP = Object.entries(ispCount).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([isp, count]) => ({ isp, count }));

  res.json({
    totalSessions: db.data.shifts.length,
    activeNow,
    todayTotal: todayShifts.length,
    todayEnded: todayShifts.filter(s => s.status === 'ended').length,
    uniqueEmployees,
    topCities,
    topOperators,
    topISP,
  });
});

app.get('/api/admin/employees', async (req, res) => {
  await db.read();
  res.json(db.data.employees);
});

app.post('/api/admin/employees', async (req, res) => {
  const { id, name, role } = req.body;
  if (!id || !name || !role) return res.status(400).json({ error: 'ID, nama, dan role wajib diisi' });

  await db.read();
  if (db.data.employees.find(e => e.id === id)) return res.status(409).json({ error: 'ID sudah digunakan' });

  const employee = { id, name, role, active: true, createdAt: new Date().toISOString() };
  db.data.employees.push(employee);
  await db.write();

  res.json(employee);
});

app.patch('/api/admin/employees/:id', async (req, res) => {
  const { active } = req.body;
  await db.read();
  const emp = db.data.employees.find(e => e.id === req.params.id);
  if (!emp) return res.status(404).json({ error: 'Karyawan tidak ditemukan' });

  emp.active = active;
  await db.write();
  res.json(emp);
});

app.post('/api/admin/shifts/:id/end', async (req, res) => {
  await db.read();
  const shift = db.data.shifts.find(s => s.id === req.params.id && s.status === 'active');
  if (!shift) return res.status(404).json({ error: 'Shift aktif tidak ditemukan' });

  shift.endedAt = new Date().toISOString();
  shift.status = 'ended';

  const session = db.data.sessions.find(s => s.token === shift.sessionToken);
  if (session) session.status = 'completed';

  await db.write();
  const duration = Math.floor((new Date(shift.endedAt) - new Date(shift.startedAt)) / 1000);
  res.json({ ok: true, duration });
});

app.delete('/api/admin/logs/:id', async (req, res) => {
  await db.read();
  const idx = db.data.shifts.findIndex(s => s.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Log tidak ditemukan' });

  db.data.shifts.splice(idx, 1);
  await db.write();
  res.json({ ok: true });
});

// ── NAME REGION DETECTOR ──────────────────────────────────────────────────────
app.get('/api/breach/name-region', async (req, res) => {
  const { q } = req.query;
  if (!q) return res.json({ found: false });

  const parts = q.trim().toLowerCase().replace(/[^\w\s]/g, '').split(/\s+/);
  const first = parts[0] || '';
  const last = parts[parts.length - 1] || '';

  // ── Bali (prefix nama - akurasi sangat tinggi) ────────────────────────────
  const baliPrefix = ['wayan', 'made', 'nyoman', 'ketut', 'putu', 'kadek', 'komang', 'gede', 'ngurah', 'desak', 'ni', 'nengah'];
  if (baliPrefix.some(p => first === p || first.startsWith(p))) {
    return res.json({ found: true, region: 'Bali', province: 'Bali', lat: -8.340, lng: 115.092, zoom: 10, confidence: 'high', method: 'Bali Name Prefix', ethnicity: 'Bali' });
  }

  // ── Batak marga (surname - akurasi sangat tinggi) ─────────────────────────
  const batakMarga = ['sinaga', 'siahaan', 'manurung', 'tampubolon', 'nainggolan', 'simatupang', 'hutapea', 'panjaitan', 'saragih', 'purba', 'simanjuntak', 'tobing', 'sibarani', 'pakpahan', 'sitompul', 'situmorang', 'simbolon', 'gultom', 'pasaribu', 'samosir', 'sirait', 'lumbantobing', 'hutasoit', 'sihombing', 'silalahi', 'nababan', 'hutabarat', 'siregar', 'hasibuan', 'harahap', 'nasution', 'lubis', 'dalimunthe', 'rangkuti', 'matondang', 'tarigan', 'sembiring', 'ginting', 'karo', 'kaban', 'perangin'];
  if (batakMarga.some(m => parts.includes(m))) {
    return res.json({ found: true, region: 'Sumatera Utara', province: 'Sumatera Utara', lat: 2.150, lng: 99.540, zoom: 8, confidence: 'high', method: 'Batak Marga', ethnicity: 'Batak' });
  }

  // ── Bugis / Makassar (prefix - akurasi tinggi) ────────────────────────────
  const bugisPrefix = ['andi', 'daeng', 'karaeng', 'puang', 'mappasomba', 'sultan'];
  if (bugisPrefix.some(p => first === p || parts[0] === p)) {
    return res.json({ found: true, region: 'Sulawesi Selatan', province: 'Sulawesi Selatan', lat: -4.668, lng: 119.974, zoom: 8, confidence: 'high', method: 'Bugis/Makassar Prefix', ethnicity: 'Bugis' });
  }

  // ── Minangkabau (prefix gelar - akurasi tinggi) ───────────────────────────
  const minangPrefix = ['sutan', 'dt', 'datuak', 'rajo', 'malin', 'bagindo', 'puti', 'bundo', 'siti rahmah'];
  if (minangPrefix.some(p => first === p || parts[0] === p)) {
    return res.json({ found: true, region: 'Sumatera Barat', province: 'Sumatera Barat', lat: -0.744, lng: 100.373, zoom: 8, confidence: 'high', method: 'Minangkabau Gelar', ethnicity: 'Minang' });
  }

  // ── Sunda (nama depan khas - akurasi sedang) ──────────────────────────────
  const sundaFirst = ['asep', 'ujang', 'dede', 'yayan', 'cecep', 'endang', 'euis', 'tuti', 'dadang', 'dudung', 'dadan', 'neneng', 'neng', 'aa', 'akang', 'teteh', 'jajang', 'otong', 'entong', 'entin', 'mimin', 'momon', 'obon'];
  if (sundaFirst.some(p => first === p)) {
    return res.json({ found: true, region: 'Jawa Barat', province: 'Jawa Barat', lat: -6.917, lng: 107.619, zoom: 8, confidence: 'medium', method: 'Sundanese First Name', ethnicity: 'Sunda' });
  }

  // ── Madura (nama khas) ────────────────────────────────────────────────────
  const maduraNames = ['hosen', 'hosein', 'abdurrahman', 'matori', 'jakfar', 'rofik', 'su\'ud'];
  const maduraSurname = ['bin', 'binti'];
  if (maduraSurname.some(p => parts.includes(p)) && parts.some(p => p.startsWith('abd') || p.startsWith('moh'))) {
    return res.json({ found: true, region: 'Jawa Timur / Madura', province: 'Jawa Timur', lat: -7.100, lng: 113.700, zoom: 8, confidence: 'low', method: 'Madurese Pattern', ethnicity: 'Madura' });
  }

  // ── Jawa (nama khas umum - akurasi rendah, area luas) ────────────────────
  const javaFirst = ['budi', 'slamet', 'wahyu', 'agus', 'eko', 'heru', 'tri', 'nur', 'bambang', 'sutrisno', 'supriyanto', 'suharno', 'sugiyanto', 'supono', 'subandi', 'bambang', 'priyo', 'joko', 'suyono', 'mulyono', 'sriyanto', 'wiwit', 'dwi', 'tri', 'yuli', 'agustina'];
  const javaSuffix = ['anto', 'ono', 'adi', 'wati', 'sari', 'yanto', 'susanto', 'hartono', 'wibowo', 'santoso', 'setiawan', 'kusuma', 'purnomo', 'utomo', 'prasetyo', 'nugroho', 'saputro', 'wijaya'];
  const isJava = javaFirst.some(p => first === p) || javaSuffix.some(s => last.endsWith(s));
  if (isJava) {
    return res.json({ found: true, region: 'Jawa Tengah / Jawa Timur', province: 'Jawa', lat: -7.250, lng: 110.000, zoom: 7, confidence: 'medium', method: 'Javanese Name Pattern', ethnicity: 'Jawa' });
  }

  // Nama tidak teridentifikasi secara regional — tidak tampilkan pin daripada misleading
  return res.json({ found: false, reason: 'Nama terlalu umum atau tidak memiliki penanda etnis/regional yang jelas.' });
});

// ── KODEPOS LOCAL DB (scraped from public Indonesian postal data) ──────────────
// Sumber: data wilayah publik BPS/Kemendagri — prefix 3 digit → kota + koordinat
const KODEPOS_LOCAL = {
  // ── DKI Jakarta ──
  '101': { kota: 'Jakarta Pusat', prov: 'DKI Jakarta', lat: -6.186, lng: 106.834 },
  '102': { kota: 'Jakarta Barat', prov: 'DKI Jakarta', lat: -6.168, lng: 106.763 },
  '103': { kota: 'Jakarta Selatan', prov: 'DKI Jakarta', lat: -6.261, lng: 106.810 },
  '104': { kota: 'Jakarta Timur', prov: 'DKI Jakarta', lat: -6.225, lng: 106.900 },
  '105': { kota: 'Jakarta Utara', prov: 'DKI Jakarta', lat: -6.121, lng: 106.873 },
  '106': { kota: 'Jakarta Selatan', prov: 'DKI Jakarta', lat: -6.290, lng: 106.840 },
  '107': { kota: 'Jakarta Selatan', prov: 'DKI Jakarta', lat: -6.261, lng: 106.798 },
  '108': { kota: 'Jakarta Timur', prov: 'DKI Jakarta', lat: -6.270, lng: 106.930 },
  '109': { kota: 'Jakarta Timur', prov: 'DKI Jakarta', lat: -6.337, lng: 106.960 },
  '140': { kota: 'Kepulauan Seribu', prov: 'DKI Jakarta', lat: -5.618, lng: 106.571 },
  // ── Banten ──
  '155': { kota: 'Tangerang', prov: 'Banten', lat: -6.179, lng: 106.630 },
  '158': { kota: 'Tangerang Selatan', prov: 'Banten', lat: -6.289, lng: 106.668 },
  '420': { kota: 'Serang', prov: 'Banten', lat: -6.120, lng: 106.150 },
  '421': { kota: 'Pandeglang', prov: 'Banten', lat: -6.308, lng: 106.106 },
  '422': { kota: 'Lebak', prov: 'Banten', lat: -6.560, lng: 106.251 },
  '423': { kota: 'Tangerang (Kab)', prov: 'Banten', lat: -6.296, lng: 106.581 },
  // ── Jawa Barat ──
  '161': { kota: 'Bogor', prov: 'Jawa Barat', lat: -6.595, lng: 106.816 },
  '162': { kota: 'Bogor', prov: 'Jawa Barat', lat: -6.602, lng: 106.818 },
  '163': { kota: 'Bogor', prov: 'Jawa Barat', lat: -6.619, lng: 106.805 },
  '164': { kota: 'Bogor (Kab)', prov: 'Jawa Barat', lat: -6.590, lng: 106.789 },
  '165': { kota: 'Cibinong', prov: 'Jawa Barat', lat: -6.481, lng: 106.857 },
  '166': { kota: 'Citeureup', prov: 'Jawa Barat', lat: -6.430, lng: 106.887 },
  '167': { kota: 'Ciawi/Megamendung', prov: 'Jawa Barat', lat: -6.725, lng: 106.949 },
  '168': { kota: 'Sukabumi (Kab)', prov: 'Jawa Barat', lat: -6.919, lng: 106.929 },
  '171': { kota: 'Bekasi Barat', prov: 'Jawa Barat', lat: -6.238, lng: 107.007 },
  '172': { kota: 'Bekasi Timur', prov: 'Jawa Barat', lat: -6.296, lng: 107.027 },
  '173': { kota: 'Bekasi', prov: 'Jawa Barat', lat: -6.250, lng: 107.019 },
  '174': { kota: 'Cikarang', prov: 'Jawa Barat', lat: -6.341, lng: 107.147 },
  '175': { kota: 'Tambun/Cibitung', prov: 'Jawa Barat', lat: -6.279, lng: 107.085 },
  '401': { kota: 'Bandung', prov: 'Jawa Barat', lat: -6.921, lng: 107.607 },
  '402': { kota: 'Bandung', prov: 'Jawa Barat', lat: -6.942, lng: 107.625 },
  '403': { kota: 'Bandung', prov: 'Jawa Barat', lat: -6.906, lng: 107.593 },
  '404': { kota: 'Bandung', prov: 'Jawa Barat', lat: -6.874, lng: 107.576 },
  '405': { kota: 'Bandung', prov: 'Jawa Barat', lat: -6.940, lng: 107.555 },
  '406': { kota: 'Cimahi', prov: 'Jawa Barat', lat: -6.882, lng: 107.542 },
  '407': { kota: 'Bandung Barat', prov: 'Jawa Barat', lat: -6.835, lng: 107.507 },
  '408': { kota: 'Sumedang', prov: 'Jawa Barat', lat: -6.855, lng: 107.921 },
  '409': { kota: 'Garut', prov: 'Jawa Barat', lat: -7.211, lng: 107.906 },
  '410': { kota: 'Tasikmalaya', prov: 'Jawa Barat', lat: -7.328, lng: 108.219 },
  '411': { kota: 'Ciamis', prov: 'Jawa Barat', lat: -7.327, lng: 108.347 },
  '412': { kota: 'Majalengka', prov: 'Jawa Barat', lat: -6.838, lng: 108.228 },
  '430': { kota: 'Cirebon', prov: 'Jawa Barat', lat: -6.732, lng: 108.552 },
  '431': { kota: 'Kuningan', prov: 'Jawa Barat', lat: -6.975, lng: 108.485 },
  '432': { kota: 'Indramayu', prov: 'Jawa Barat', lat: -6.327, lng: 108.322 },
  '433': { kota: 'Subang', prov: 'Jawa Barat', lat: -6.570, lng: 107.762 },
  '434': { kota: 'Purwakarta', prov: 'Jawa Barat', lat: -6.556, lng: 107.436 },
  '435': { kota: 'Karawang', prov: 'Jawa Barat', lat: -6.321, lng: 107.338 },
  '436': { kota: 'Sukabumi', prov: 'Jawa Barat', lat: -6.926, lng: 106.929 },
  '437': { kota: 'Cianjur', prov: 'Jawa Barat', lat: -6.819, lng: 107.140 },
  '438': { kota: 'Depok', prov: 'Jawa Barat', lat: -6.402, lng: 106.794 },
  // ── Jawa Tengah ──
  '500': { kota: 'Semarang', prov: 'Jawa Tengah', lat: -6.993, lng: 110.420 },
  '501': { kota: 'Semarang', prov: 'Jawa Tengah', lat: -6.966, lng: 110.416 },
  '502': { kota: 'Semarang', prov: 'Jawa Tengah', lat: -7.010, lng: 110.441 },
  '503': { kota: 'Semarang', prov: 'Jawa Tengah', lat: -7.021, lng: 110.421 },
  '504': { kota: 'Semarang', prov: 'Jawa Tengah', lat: -6.976, lng: 110.393 },
  '505': { kota: 'Kendal', prov: 'Jawa Tengah', lat: -6.925, lng: 110.196 },
  '506': { kota: 'Demak', prov: 'Jawa Tengah', lat: -6.895, lng: 110.638 },
  '510': { kota: 'Kudus', prov: 'Jawa Tengah', lat: -6.804, lng: 110.838 },
  '511': { kota: 'Jepara', prov: 'Jawa Tengah', lat: -6.588, lng: 110.668 },
  '512': { kota: 'Pati', prov: 'Jawa Tengah', lat: -6.747, lng: 111.037 },
  '513': { kota: 'Rembang', prov: 'Jawa Tengah', lat: -6.707, lng: 111.342 },
  '514': { kota: 'Blora', prov: 'Jawa Tengah', lat: -6.962, lng: 111.414 },
  '520': { kota: 'Pekalongan', prov: 'Jawa Tengah', lat: -6.889, lng: 109.674 },
  '521': { kota: 'Pemalang', prov: 'Jawa Tengah', lat: -6.890, lng: 109.378 },
  '522': { kota: 'Tegal', prov: 'Jawa Tengah', lat: -6.869, lng: 109.125 },
  '523': { kota: 'Brebes', prov: 'Jawa Tengah', lat: -6.872, lng: 108.926 },
  '530': { kota: 'Purwokerto', prov: 'Jawa Tengah', lat: -7.431, lng: 109.244 },
  '531': { kota: 'Banyumas', prov: 'Jawa Tengah', lat: -7.529, lng: 109.150 },
  '532': { kota: 'Cilacap', prov: 'Jawa Tengah', lat: -7.727, lng: 109.015 },
  '533': { kota: 'Purbalingga', prov: 'Jawa Tengah', lat: -7.390, lng: 109.365 },
  '534': { kota: 'Banjarnegara', prov: 'Jawa Tengah', lat: -7.388, lng: 109.694 },
  '540': { kota: 'Magelang', prov: 'Jawa Tengah', lat: -7.470, lng: 110.218 },
  '541': { kota: 'Temanggung', prov: 'Jawa Tengah', lat: -7.320, lng: 110.172 },
  '542': { kota: 'Wonosobo', prov: 'Jawa Tengah', lat: -7.362, lng: 109.905 },
  '543': { kota: 'Purworejo', prov: 'Jawa Tengah', lat: -7.713, lng: 110.024 },
  '544': { kota: 'Kebumen', prov: 'Jawa Tengah', lat: -7.668, lng: 109.652 },
  '550': { kota: 'Salatiga', prov: 'Jawa Tengah', lat: -7.331, lng: 110.508 },
  '551': { kota: 'Boyolali', prov: 'Jawa Tengah', lat: -7.533, lng: 110.598 },
  '552': { kota: 'Klaten', prov: 'Jawa Tengah', lat: -7.706, lng: 110.605 },
  '553': { kota: 'Sukoharjo', prov: 'Jawa Tengah', lat: -7.684, lng: 110.836 },
  '554': { kota: 'Wonogiri', prov: 'Jawa Tengah', lat: -7.815, lng: 110.922 },
  '555': { kota: 'Karanganyar', prov: 'Jawa Tengah', lat: -7.604, lng: 111.022 },
  '556': { kota: 'Sragen', prov: 'Jawa Tengah', lat: -7.427, lng: 111.029 },
  '557': { kota: 'Grobogan', prov: 'Jawa Tengah', lat: -7.013, lng: 110.912 },
  '571': { kota: 'Solo/Surakarta', prov: 'Jawa Tengah', lat: -7.575, lng: 110.827 },
  '572': { kota: 'Solo/Surakarta', prov: 'Jawa Tengah', lat: -7.555, lng: 110.814 },
  // ── DI Yogyakarta ──
  '552': { kota: 'Kota Yogyakarta', prov: 'DI Yogyakarta', lat: -7.797, lng: 110.370 },
  '553': { kota: 'Sleman', prov: 'DI Yogyakarta', lat: -7.714, lng: 110.356 },
  '554': { kota: 'Bantul', prov: 'DI Yogyakarta', lat: -7.888, lng: 110.328 },
  '555': { kota: 'Gunung Kidul', prov: 'DI Yogyakarta', lat: -7.981, lng: 110.617 },
  '556': { kota: 'Kulon Progo', prov: 'DI Yogyakarta', lat: -7.832, lng: 110.164 },
  // ── Jawa Timur ──
  '600': { kota: 'Surabaya', prov: 'Jawa Timur', lat: -7.249, lng: 112.750 },
  '601': { kota: 'Surabaya Pusat', prov: 'Jawa Timur', lat: -7.249, lng: 112.740 },
  '602': { kota: 'Surabaya Timur', prov: 'Jawa Timur', lat: -7.268, lng: 112.780 },
  '603': { kota: 'Surabaya Barat', prov: 'Jawa Timur', lat: -7.250, lng: 112.708 },
  '604': { kota: 'Surabaya Utara', prov: 'Jawa Timur', lat: -7.213, lng: 112.741 },
  '605': { kota: 'Surabaya Selatan', prov: 'Jawa Timur', lat: -7.290, lng: 112.740 },
  '610': { kota: 'Gresik', prov: 'Jawa Timur', lat: -7.157, lng: 112.655 },
  '611': { kota: 'Lamongan', prov: 'Jawa Timur', lat: -7.117, lng: 112.415 },
  '612': { kota: 'Tuban', prov: 'Jawa Timur', lat: -6.895, lng: 112.051 },
  '613': { kota: 'Bojonegoro', prov: 'Jawa Timur', lat: -7.151, lng: 111.881 },
  '614': { kota: 'Sidoarjo', prov: 'Jawa Timur', lat: -7.449, lng: 112.718 },
  '615': { kota: 'Mojokerto', prov: 'Jawa Timur', lat: -7.471, lng: 112.434 },
  '616': { kota: 'Jombang', prov: 'Jawa Timur', lat: -7.547, lng: 112.238 },
  '617': { kota: 'Nganjuk', prov: 'Jawa Timur', lat: -7.606, lng: 111.908 },
  '618': { kota: 'Madiun', prov: 'Jawa Timur', lat: -7.629, lng: 111.524 },
  '619': { kota: 'Ngawi', prov: 'Jawa Timur', lat: -7.404, lng: 111.449 },
  '620': { kota: 'Kediri', prov: 'Jawa Timur', lat: -7.816, lng: 112.011 },
  '621': { kota: 'Tulungagung', prov: 'Jawa Timur', lat: -8.063, lng: 111.903 },
  '622': { kota: 'Blitar', prov: 'Jawa Timur', lat: -8.098, lng: 112.162 },
  '623': { kota: 'Trenggalek', prov: 'Jawa Timur', lat: -8.057, lng: 111.708 },
  '624': { kota: 'Pacitan', prov: 'Jawa Timur', lat: -8.194, lng: 111.102 },
  '630': { kota: 'Malang', prov: 'Jawa Timur', lat: -7.983, lng: 112.621 },
  '631': { kota: 'Malang', prov: 'Jawa Timur', lat: -7.980, lng: 112.630 },
  '632': { kota: 'Batu', prov: 'Jawa Timur', lat: -7.869, lng: 112.528 },
  '633': { kota: 'Pasuruan', prov: 'Jawa Timur', lat: -7.647, lng: 112.904 },
  '634': { kota: 'Probolinggo', prov: 'Jawa Timur', lat: -7.752, lng: 113.214 },
  '635': { kota: 'Lumajang', prov: 'Jawa Timur', lat: -8.138, lng: 113.224 },
  '636': { kota: 'Jember', prov: 'Jawa Timur', lat: -8.170, lng: 113.700 },
  '637': { kota: 'Bondowoso', prov: 'Jawa Timur', lat: -7.910, lng: 113.820 },
  '638': { kota: 'Situbondo', prov: 'Jawa Timur', lat: -7.707, lng: 114.002 },
  '639': { kota: 'Banyuwangi', prov: 'Jawa Timur', lat: -8.219, lng: 114.369 },
  '640': { kota: 'Madura/Bangkalan', prov: 'Jawa Timur', lat: -6.946, lng: 112.731 },
  '641': { kota: 'Sampang', prov: 'Jawa Timur', lat: -7.201, lng: 113.249 },
  '642': { kota: 'Pamekasan', prov: 'Jawa Timur', lat: -7.158, lng: 113.474 },
  '643': { kota: 'Sumenep', prov: 'Jawa Timur', lat: -7.003, lng: 113.863 },
  // ── Bali ──
  '800': { kota: 'Denpasar', prov: 'Bali', lat: -8.659, lng: 115.222 },
  '801': { kota: 'Denpasar', prov: 'Bali', lat: -8.656, lng: 115.216 },
  '802': { kota: 'Denpasar', prov: 'Bali', lat: -8.683, lng: 115.219 },
  '803': { kota: 'Badung/Kuta', prov: 'Bali', lat: -8.720, lng: 115.167 },
  '804': { kota: 'Gianyar', prov: 'Bali', lat: -8.540, lng: 115.333 },
  '805': { kota: 'Klungkung', prov: 'Bali', lat: -8.534, lng: 115.403 },
  '806': { kota: 'Bangli', prov: 'Bali', lat: -8.453, lng: 115.356 },
  '807': { kota: 'Karangasem', prov: 'Bali', lat: -8.452, lng: 115.613 },
  '808': { kota: 'Buleleng/Singaraja', prov: 'Bali', lat: -8.112, lng: 115.089 },
  '809': { kota: 'Tabanan', prov: 'Bali', lat: -8.541, lng: 115.127 },
  // ── NTB ──
  '830': { kota: 'Mataram', prov: 'NTB', lat: -8.583, lng: 116.117 },
  '831': { kota: 'Lombok Barat', prov: 'NTB', lat: -8.654, lng: 116.090 },
  '832': { kota: 'Lombok Tengah', prov: 'NTB', lat: -8.750, lng: 116.264 },
  '833': { kota: 'Lombok Timur', prov: 'NTB', lat: -8.611, lng: 116.510 },
  '840': { kota: 'Sumbawa', prov: 'NTB', lat: -8.489, lng: 117.424 },
  '841': { kota: 'Dompu', prov: 'NTB', lat: -8.533, lng: 118.465 },
  '842': { kota: 'Bima', prov: 'NTB', lat: -8.462, lng: 118.724 },
  // ── Sumatera Utara ──
  '200': { kota: 'Medan', prov: 'Sumatera Utara', lat: 3.585, lng: 98.674 },
  '201': { kota: 'Medan', prov: 'Sumatera Utara', lat: 3.590, lng: 98.672 },
  '202': { kota: 'Medan', prov: 'Sumatera Utara', lat: 3.575, lng: 98.662 },
  '203': { kota: 'Medan Belawan', prov: 'Sumatera Utara', lat: 3.784, lng: 98.684 },
  '204': { kota: 'Medan', prov: 'Sumatera Utara', lat: 3.556, lng: 98.698 },
  '205': { kota: 'Binjai', prov: 'Sumatera Utara', lat: 3.599, lng: 98.474 },
  '206': { kota: 'Langkat', prov: 'Sumatera Utara', lat: 3.787, lng: 98.473 },
  '207': { kota: 'Deli Serdang', prov: 'Sumatera Utara', lat: 3.468, lng: 98.701 },
  '210': { kota: 'Tebing Tinggi', prov: 'Sumatera Utara', lat: 3.327, lng: 99.162 },
  '211': { kota: 'Serdang Bedagai', prov: 'Sumatera Utara', lat: 3.300, lng: 99.057 },
  '212': { kota: 'Asahan/Kisaran', prov: 'Sumatera Utara', lat: 2.973, lng: 99.610 },
  '213': { kota: 'Tanjungbalai', prov: 'Sumatera Utara', lat: 2.966, lng: 99.798 },
  '220': { kota: 'Pematangsiantar', prov: 'Sumatera Utara', lat: 2.959, lng: 99.069 },
  '221': { kota: 'Simalungun', prov: 'Sumatera Utara', lat: 2.931, lng: 98.904 },
  '222': { kota: 'Batu Bara', prov: 'Sumatera Utara', lat: 3.075, lng: 99.454 },
  '223': { kota: 'Labuhanbatu', prov: 'Sumatera Utara', lat: 1.997, lng: 100.090 },
  '230': { kota: 'Tapanuli Utara', prov: 'Sumatera Utara', lat: 2.154, lng: 99.006 },
  '231': { kota: 'Samosir', prov: 'Sumatera Utara', lat: 2.611, lng: 98.829 },
  '232': { kota: 'Toba Samosir', prov: 'Sumatera Utara', lat: 2.387, lng: 99.013 },
  '233': { kota: 'Humbang', prov: 'Sumatera Utara', lat: 2.226, lng: 98.651 },
  '240': { kota: 'Padang Sidempuan', prov: 'Sumatera Utara', lat: 1.379, lng: 99.272 },
  '241': { kota: 'Tapanuli Selatan', prov: 'Sumatera Utara', lat: 1.358, lng: 99.273 },
  '242': { kota: 'Nias', prov: 'Sumatera Utara', lat: 1.073, lng: 97.530 },
  // ── Sumatera Barat ──
  '250': { kota: 'Padang', prov: 'Sumatera Barat', lat: -0.950, lng: 100.354 },
  '251': { kota: 'Padang', prov: 'Sumatera Barat', lat: -0.947, lng: 100.357 },
  '252': { kota: 'Pariaman', prov: 'Sumatera Barat', lat: -0.631, lng: 100.117 },
  '253': { kota: 'Padang Panjang', prov: 'Sumatera Barat', lat: -0.457, lng: 100.409 },
  '254': { kota: 'Bukittinggi', prov: 'Sumatera Barat', lat: -0.304, lng: 100.367 },
  '255': { kota: 'Agam', prov: 'Sumatera Barat', lat: -0.198, lng: 100.083 },
  '256': { kota: 'Payakumbuh', prov: 'Sumatera Barat', lat: -0.225, lng: 100.636 },
  '257': { kota: 'Solok', prov: 'Sumatera Barat', lat: -0.793, lng: 100.658 },
  '258': { kota: 'Sawahlunto', prov: 'Sumatera Barat', lat: -0.682, lng: 100.778 },
  // ── Riau ──
  '280': { kota: 'Pekanbaru', prov: 'Riau', lat: 0.507, lng: 101.448 },
  '281': { kota: 'Kampar', prov: 'Riau', lat: 0.352, lng: 101.464 },
  '282': { kota: 'Bengkalis', prov: 'Riau', lat: 1.481, lng: 102.112 },
  '283': { kota: 'Dumai', prov: 'Riau', lat: 1.671, lng: 101.451 },
  '284': { kota: 'Siak', prov: 'Riau', lat: 1.219, lng: 102.005 },
  '285': { kota: 'Rokan', prov: 'Riau', lat: 1.132, lng: 100.592 },
  '286': { kota: 'Indragiri', prov: 'Riau', lat: -0.338, lng: 102.534 },
  // ── Kepulauan Riau ──
  '290': { kota: 'Batam', prov: 'Kepulauan Riau', lat: 1.128, lng: 104.056 },
  '291': { kota: 'Tanjung Pinang', prov: 'Kepulauan Riau', lat: 0.918, lng: 104.462 },
  '292': { kota: 'Bintan', prov: 'Kepulauan Riau', lat: 1.063, lng: 104.539 },
  '293': { kota: 'Karimun', prov: 'Kepulauan Riau', lat: 1.034, lng: 103.383 },
  // ── Sumatera Selatan ──
  '300': { kota: 'Palembang', prov: 'Sumatera Selatan', lat: -2.976, lng: 104.775 },
  '301': { kota: 'Palembang', prov: 'Sumatera Selatan', lat: -2.985, lng: 104.763 },
  '302': { kota: 'Palembang', prov: 'Sumatera Selatan', lat: -2.955, lng: 104.741 },
  '303': { kota: 'Prabumulih', prov: 'Sumatera Selatan', lat: -3.433, lng: 104.232 },
  '304': { kota: 'Muara Enim', prov: 'Sumatera Selatan', lat: -3.667, lng: 103.767 },
  '305': { kota: 'Lahat', prov: 'Sumatera Selatan', lat: -3.793, lng: 103.533 },
  '306': { kota: 'Banyuasin', prov: 'Sumatera Selatan', lat: -2.833, lng: 104.850 },
  // ── Lampung ──
  '350': { kota: 'Bandar Lampung', prov: 'Lampung', lat: -5.429, lng: 105.261 },
  '351': { kota: 'Bandar Lampung', prov: 'Lampung', lat: -5.435, lng: 105.268 },
  '352': { kota: 'Metro', prov: 'Lampung', lat: -5.114, lng: 105.307 },
  '353': { kota: 'Lampung Selatan', prov: 'Lampung', lat: -5.641, lng: 105.472 },
  '354': { kota: 'Lampung Tengah', prov: 'Lampung', lat: -4.917, lng: 105.266 },
  '355': { kota: 'Lampung Utara', prov: 'Lampung', lat: -4.833, lng: 104.906 },
  // ── Kalimantan Selatan ──
  '700': { kota: 'Banjarmasin', prov: 'Kalimantan Selatan', lat: -3.320, lng: 114.591 },
  '701': { kota: 'Banjarmasin', prov: 'Kalimantan Selatan', lat: -3.317, lng: 114.590 },
  '702': { kota: 'Banjarbaru', prov: 'Kalimantan Selatan', lat: -3.442, lng: 114.834 },
  '703': { kota: 'Banjar', prov: 'Kalimantan Selatan', lat: -3.343, lng: 114.807 },
  '704': { kota: 'Barito Kuala', prov: 'Kalimantan Selatan', lat: -3.008, lng: 114.698 },
  // ── Kalimantan Barat ──
  '780': { kota: 'Pontianak', prov: 'Kalimantan Barat', lat: -0.027, lng: 109.342 },
  '781': { kota: 'Kubu Raya', prov: 'Kalimantan Barat', lat: -0.146, lng: 109.387 },
  '782': { kota: 'Sambas', prov: 'Kalimantan Barat', lat: 1.367, lng: 109.298 },
  '783': { kota: 'Singkawang', prov: 'Kalimantan Barat', lat: 0.907, lng: 108.984 },
  '784': { kota: 'Ketapang', prov: 'Kalimantan Barat', lat: -1.838, lng: 110.000 },
  // ── Kalimantan Timur ──
  '750': { kota: 'Samarinda', prov: 'Kalimantan Timur', lat: -0.502, lng: 117.154 },
  '751': { kota: 'Samarinda', prov: 'Kalimantan Timur', lat: -0.503, lng: 117.153 },
  '752': { kota: 'Balikpapan', prov: 'Kalimantan Timur', lat: -1.267, lng: 116.829 },
  '753': { kota: 'Balikpapan', prov: 'Kalimantan Timur', lat: -1.271, lng: 116.853 },
  '754': { kota: 'Bontang', prov: 'Kalimantan Timur', lat: 0.133, lng: 117.476 },
  '755': { kota: 'Kutai Kartanegara', prov: 'Kalimantan Timur', lat: -0.378, lng: 116.896 },
  // ── Sulawesi Selatan ──
  '900': { kota: 'Makassar', prov: 'Sulawesi Selatan', lat: -5.147, lng: 119.433 },
  '901': { kota: 'Makassar', prov: 'Sulawesi Selatan', lat: -5.143, lng: 119.425 },
  '902': { kota: 'Makassar', prov: 'Sulawesi Selatan', lat: -5.168, lng: 119.441 },
  '903': { kota: 'Gowa', prov: 'Sulawesi Selatan', lat: -5.205, lng: 119.481 },
  '904': { kota: 'Maros', prov: 'Sulawesi Selatan', lat: -5.001, lng: 119.573 },
  '905': { kota: 'Pangkep', prov: 'Sulawesi Selatan', lat: -4.769, lng: 119.527 },
  '910': { kota: 'Pare-Pare', prov: 'Sulawesi Selatan', lat: -4.013, lng: 119.624 },
  '911': { kota: 'Pinrang', prov: 'Sulawesi Selatan', lat: -3.787, lng: 119.641 },
  '912': { kota: 'Sidrap', prov: 'Sulawesi Selatan', lat: -3.912, lng: 119.977 },
  '913': { kota: 'Wajo/Sengkang', prov: 'Sulawesi Selatan', lat: -3.940, lng: 120.021 },
  '914': { kota: 'Bone/Watampone', prov: 'Sulawesi Selatan', lat: -4.539, lng: 120.344 },
  '920': { kota: 'Bulukumba', prov: 'Sulawesi Selatan', lat: -5.559, lng: 120.197 },
  '921': { kota: 'Sinjai', prov: 'Sulawesi Selatan', lat: -5.133, lng: 120.256 },
  '922': { kota: 'Bantaeng', prov: 'Sulawesi Selatan', lat: -5.532, lng: 119.977 },
  '923': { kota: 'Jeneponto', prov: 'Sulawesi Selatan', lat: -5.672, lng: 119.749 },
  '924': { kota: 'Takalar', prov: 'Sulawesi Selatan', lat: -5.429, lng: 119.454 },
  // ── Sulawesi Utara ──
  '950': { kota: 'Manado', prov: 'Sulawesi Utara', lat: 1.487, lng: 124.842 },
  '951': { kota: 'Manado', prov: 'Sulawesi Utara', lat: 1.489, lng: 124.837 },
  '952': { kota: 'Minahasa', prov: 'Sulawesi Utara', lat: 1.272, lng: 124.900 },
  '953': { kota: 'Bitung', prov: 'Sulawesi Utara', lat: 1.441, lng: 125.193 },
  '954': { kota: 'Tomohon', prov: 'Sulawesi Utara', lat: 1.323, lng: 124.841 },
  // ── Aceh ──
  '230': { kota: 'Banda Aceh', prov: 'Aceh', lat: 5.553, lng: 95.318 },
  '231': { kota: 'Aceh Besar', prov: 'Aceh', lat: 5.395, lng: 95.434 },
  '232': { kota: 'Pidie', prov: 'Aceh', lat: 5.108, lng: 96.013 },
  '233': { kota: 'Bireuen', prov: 'Aceh', lat: 5.201, lng: 96.696 },
  '234': { kota: 'Aceh Utara/Lhokseumawe', prov: 'Aceh', lat: 5.180, lng: 97.131 },
  '235': { kota: 'Langsa', prov: 'Aceh', lat: 4.467, lng: 97.967 },
  // ── Jambi ──
  '360': { kota: 'Jambi', prov: 'Jambi', lat: -1.610, lng: 103.614 },
  '361': { kota: 'Muaro Jambi', prov: 'Jambi', lat: -1.601, lng: 103.673 },
  '368': { kota: 'Merangin', prov: 'Jambi', lat: -2.380, lng: 102.380 },
  // ── Bengkulu ──
  '381': { kota: 'Bengkulu', prov: 'Bengkulu', lat: -3.800, lng: 102.265 },
  // ── Sulawesi Tengah ──
  '940': { kota: 'Palu', prov: 'Sulawesi Tengah', lat: -0.899, lng: 119.872 },
  '941': { kota: 'Donggala', prov: 'Sulawesi Tengah', lat: -0.671, lng: 119.748 },
  // ── Maluku ──
  '970': { kota: 'Ambon', prov: 'Maluku', lat: -3.658, lng: 128.190 },
  '971': { kota: 'Ambon', prov: 'Maluku', lat: -3.658, lng: 128.200 },
  '972': { kota: 'Maluku Tengah', prov: 'Maluku', lat: -3.343, lng: 128.175 },
  // ── Papua ──
  '990': { kota: 'Jayapura', prov: 'Papua', lat: -2.534, lng: 140.719 },
  '991': { kota: 'Jayapura', prov: 'Papua', lat: -2.532, lng: 140.717 },
  '994': { kota: 'Merauke', prov: 'Papua', lat: -8.494, lng: 140.401 },
  '981': { kota: 'Sorong', prov: 'Papua Barat', lat: -0.882, lng: 131.261 },
  '982': { kota: 'Manokwari', prov: 'Papua Barat', lat: -0.863, lng: 134.083 },
};

function lookupKodepos(kp) {
  if (!kp || !/^\d{5}$/.test(kp)) return null;
  // Cari exact prefix 3 digit dulu
  const p3 = kp.substring(0, 3);
  if (KODEPOS_LOCAL[p3]) {
    const d = KODEPOS_LOCAL[p3];
    return { found: true, kp, lat: d.lat, lng: d.lng, display: `${kp} — ${d.kota}, ${d.prov}`, kota: d.kota, prov: d.prov };
  }
  // Fallback prefix 2 digit
  const p2 = kp.substring(0, 2);
  const hit = Object.entries(KODEPOS_LOCAL).find(([k]) => k.startsWith(p2));
  if (hit) {
    return { found: true, kp, lat: hit[1].lat, lng: hit[1].lng, display: `${kp} — Area ${hit[1].prov}`, kota: hit[1].kota, prov: hit[1].prov };
  }
  return null;
}

app.get('/api/breach/geocode-kodepos', async (req, res) => {
  const { kp } = req.query;
  if (!kp || !/^\d{5}$/.test(kp)) return res.json({ found: false });

  // 1. Wilayah GitHub cache — PRIMARY, offline, presisi kelurahan
  if (WILAYAH_INDEX?.[kp]) {
    const e = WILAYAH_INDEX[kp];
    return res.json({ ...e, display: `${kp} — ${e.village}, ${e.district}, ${e.kabkota}, ${e.prov}` });
  }

  // 2. kodepos.vercel.app — scraped data publik, ada lat/lng per kelurahan
  try {
    const vr = await fetch(`https://kodepos.vercel.app/search/?q=${kp}`, {
      headers: { 'User-Agent': 'GeoDiag/1.0' },
      signal: AbortSignal.timeout(5000)
    });
    const vd = await vr.json();
    const v = vd?.data?.[0];
    if (v && v.latitude && v.longitude) {
      return res.json({
        found: true, kp,
        lat: parseFloat(v.latitude), lng: parseFloat(v.longitude),
        display: `${kp} — ${v.village}, ${v.district}, ${v.regency}, ${v.province}`,
        village: v.village, district: v.district,
        kabkota: v.regency, prov: v.province,
        elevation: v.elevation, timezone: v.timezone,
        source: 'kodepos.vercel.app'
      });
    }
  } catch { }

  // 3. Local DB — fallback instant jika vercel timeout/down
  const local = lookupKodepos(kp);
  if (local) return res.json({ ...local, source: 'local-db' });

  // 3. Fallback Nominatim langsung via postalcode
  try {
    const r = await fetch(
      `https://nominatim.openstreetmap.org/search?postalcode=${kp}&country=Indonesia&format=json&limit=1&accept-language=id`,
      { headers: { 'User-Agent': 'GeoDiag/1.0' } }
    );
    const d = await r.json();
    if (d[0]) {
      return res.json({ found: true, kp, lat: parseFloat(d[0].lat), lng: parseFloat(d[0].lon), display: d[0].display_name.split(',').slice(0, 3).join(',') });
    }
  } catch { }
  res.json({ found: false });
});

app.get('/api/breach/wilayah-status', (req, res) => {
  const count = WILAYAH_INDEX ? Object.keys(WILAYAH_INDEX).length : 0;
  res.json({ loaded: count > 0, count, source: count > 0 ? 'cahyadsn/wilayah_id (cached)' : 'not loaded' });
});

// ── GEMINI API KEYS (isi di environment atau langsung di sini) ────────────────
const GEMINI_KEYS = [
  process.env.GEMINI_KEY_1,
  process.env.GEMINI_KEY_2,
  process.env.GEMINI_KEY_3,
].filter(Boolean);

// ── NVIDIA NIM key (fallback jika Gemini habis quota) ─────────────────────────
const NVIDIA_NIM_KEYS = [
  process.env.NVIDIA_NIM_KEY,
].filter(Boolean);

let geminiKeyIndex = 0;
let nimKeyIndex = 0;

async function callGemini(prompt) {
  if (GEMINI_KEYS.length === 0) return { error: 'no_key' };
  const models = [
    { model: 'gemini-2.5-flash', tools: [{ google_search: {} }] },
    { model: 'gemini-2.0-flash', tools: [{ google_search: {} }] },
    { model: 'gemini-2.0-flash-lite', tools: [{ google_search: {} }] },
    { model: 'gemini-flash-latest', tools: [{ google_search: {} }] },
  ];
  const tried = new Set();
  while (tried.size < GEMINI_KEYS.length) {
    const key = GEMINI_KEYS[geminiKeyIndex % GEMINI_KEYS.length];
    tried.add(geminiKeyIndex % GEMINI_KEYS.length);
    for (const { model, tools } of models) {
      try {
        const r = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], tools }),
            signal: AbortSignal.timeout(30000),
          }
        );
        if (r.status === 429 || r.status === 503) continue;
        if (!r.ok) continue;
        const d = await r.json();
        const text = d.candidates?.[0]?.content?.parts?.[0]?.text || '';
        if (!text) continue;
        const chunks = d.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
        const sources = chunks.map(c => ({ title: c.web?.title || '', url: c.web?.uri || '' })).filter(s => s.url);
        return { text, sources, model };
      } catch { }
    }
    geminiKeyIndex++;
  }
  return { error: 'all_keys_failed' };
}

async function callNvidiaNim(prompt) {
  if (NVIDIA_NIM_KEYS.length === 0) return { error: 'no_key' };
  // Model fallback: nemotron (paling pintar) → llama-3.3-70b → llama-3.1-8b
  const models = [
    'nvidia/llama-3.1-nemotron-70b-instruct',
    'meta/llama-3.3-70b-instruct',
    'meta/llama-3.1-8b-instruct',
  ];
  const tried = new Set();
  while (tried.size < NVIDIA_NIM_KEYS.length) {
    const key = NVIDIA_NIM_KEYS[nimKeyIndex % NVIDIA_NIM_KEYS.length];
    tried.add(nimKeyIndex % NVIDIA_NIM_KEYS.length);
    for (const model of models) {
      try {
        const r = await fetch('https://integrate.api.nvidia.com/v1/chat/completions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${key}` },
          body: JSON.stringify({
            model,
            messages: [{ role: 'user', content: prompt }],
            max_tokens: 2048,
            temperature: 0.2,
          }),
          signal: AbortSignal.timeout(30000),
        });
        if (r.status === 429 || r.status === 503) continue;
        if (!r.ok) continue;
        const d = await r.json();
        const text = d.choices?.[0]?.message?.content || '';
        if (!text) continue;
        return { text, sources: [], model: `nim:${model}` }; // NIM tidak punya web grounding
      } catch { }
    }
    nimKeyIndex++;
  }
  return { error: 'all_keys_failed' };
}

// Coba Gemini dulu, fallback ke NVIDIA NIM jika quota habis
async function callAI(prompt) {
  const geminiResult = await callGemini(prompt);
  if (!geminiResult.error) return geminiResult;
  // Gemini gagal → coba NIM
  console.log(`[AI] Gemini failed (${geminiResult.error}), falling back to NVIDIA NIM...`);
  return callNvidiaNim(prompt);
}

// Cache Gemini results — hemat quota (TTL 24 jam)
const geminiCache = new Map();
const GEMINI_CACHE_TTL = 24 * 60 * 60 * 1000;

// Gemini OSINT deep search endpoint
app.get('/api/osint/gemini', async (req, res) => {
  const { q } = req.query;
  if (!q) return res.json({ error: 'no query' });
  if (GEMINI_KEYS.length === 0) return res.json({ error: 'no_key' });

  // Cek cache dulu
  const cacheKey = q.trim().toLowerCase();
  const cached = geminiCache.get(cacheKey);
  if (cached && (Date.now() - cached.ts) < GEMINI_CACHE_TTL) {
    return res.json({ ...cached.data, cached: true });
  }

  const prompt = `Lakukan OSINT deep search untuk "${q}". Gunakan Google Search untuk mencari semua informasi publik yang tersedia.

Berikan laporan lengkap dengan format berikut:

## Identitas & Profil
Nama lengkap, alias/nama panggilan, usia/tanggal lahir, jenis kelamin, kewarganegaraan.

## Lokasi & Domisili
Kota/kabupaten tinggal saat ini, provinsi, negara. Juga lokasi sebelumnya jika diketahui. Sebutkan spesifik (contoh: "Bandung, Jawa Barat" atau "Jakarta Selatan").

## Pendidikan
Riwayat pendidikan: nama sekolah/universitas, jurusan, tahun masuk/lulus. Apakah masih berkuliah?

## Pekerjaan & Karir
Profesi saat ini, perusahaan/instansi, jabatan, riwayat pekerjaan sebelumnya.

## Media Sosial
Semua akun yang ditemukan: Instagram, TikTok, YouTube, Twitter/X, Facebook, LinkedIn, GitHub, dll. Cantumkan URL/username lengkapnya.

## Kontak
Nomor telepon, email, atau kontak publik lainnya jika tersedia.

## Berita & Publikasi
Artikel, berita, atau publikasi yang menyebut nama ini.

## Informasi Tambahan
Apapun yang relevan: organisasi, komunitas, prestasi, dll.

---
Setelah narasi di atas, tambahkan blok JSON terstruktur berikut (WAJIB, gunakan nilai null jika tidak ditemukan):

\`\`\`json
{
  "nama_lengkap": "",
  "usia": null,
  "tahun_lahir": null,
  "lokasi_kota": "",
  "lokasi_provinsi": "",
  "lokasi_negara": "Indonesia",
  "sedang_kuliah": null,
  "institusi_pendidikan": [],
  "pekerjaan": "",
  "perusahaan": "",
  "telepon": null,
  "email": null,
  "sosmed": {
    "instagram": null,
    "tiktok": null,
    "youtube": null,
    "twitter": null,
    "facebook": null,
    "linkedin": null,
    "github": null
  }
}
\`\`\`

Jawab dalam Bahasa Indonesia. Jika informasi tidak ditemukan, tulis "Tidak ditemukan" di narasi dan null di JSON.`;

  const result = await callAI(prompt);
  if (result.error) return res.json(result);

  // Ekstrak JSON terstruktur dari response
  let structured = null;
  try {
    const jsonMatch = result.text.match(/```json\s*([\s\S]+?)\s*```/);
    if (jsonMatch) structured = JSON.parse(jsonMatch[1]);
  } catch { }

  // Bersihkan text dari blok JSON
  const cleanText = result.text.replace(/```json[\s\S]+?```/g, '').trim();

  const payload = { text: cleanText, sources: result.sources, structured };
  geminiCache.set(cacheKey, { data: payload, ts: Date.now() });
  res.json(payload);
});

// ── OSINT DOSSIER ENDPOINTS ───────────────────────────────────────────────────

// DuckDuckGo Instant Answer (gratis, no key)
app.get('/api/osint/duckduckgo', async (req, res) => {
  const { q } = req.query;
  if (!q) return res.json({ abstract: '', results: [], relatedTopics: [] });
  try {
    const r = await fetch(
      `https://api.duckduckgo.com/?q=${encodeURIComponent(q)}&format=json&no_html=1&skip_disambig=1`,
      { headers: { 'User-Agent': 'GeoDiag/1.0' }, signal: AbortSignal.timeout(8000) }
    );
    const d = await r.json();
    res.json({
      abstract: d.AbstractText || '',
      abstractUrl: d.AbstractURL || '',
      abstractSource: d.AbstractSource || '',
      image: d.Image ? `https://duckduckgo.com${d.Image}` : '',
      infobox: d.Infobox?.content?.length ? d.Infobox.content.slice(0, 8) : [],
      results: (d.Results || []).slice(0, 8).map(r => ({ title: r.Text, url: r.FirstURL })),
      relatedTopics: (d.RelatedTopics || []).filter(t => t.FirstURL && t.Text).slice(0, 6).map(t => ({ title: t.Text, url: t.FirstURL })),
    });
  } catch { res.json({ abstract: '', results: [], relatedTopics: [] }); }
});

// Wikipedia search (EN + ID)
app.get('/api/osint/wiki', async (req, res) => {
  const { q } = req.query;
  if (!q) return res.json({ en: [], id: [] });
  try {
    const [enR, idR] = await Promise.allSettled([
      fetch(`https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q)}&format=json&srlimit=3&origin=*`, { headers: { 'User-Agent': 'GeoDiag/1.0' }, signal: AbortSignal.timeout(6000) }).then(r => r.json()),
      fetch(`https://id.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q)}&format=json&srlimit=3&origin=*`, { headers: { 'User-Agent': 'GeoDiag/1.0' }, signal: AbortSignal.timeout(6000) }).then(r => r.json()),
    ]);
    const mapWiki = (d, lang) => (d?.query?.search || []).map(p => ({
      title: p.title,
      snippet: p.snippet.replace(/<[^>]+>/g, ''),
      url: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(p.title.replace(/ /g, '_'))}`,
      lang,
    }));
    res.json({
      en: enR.status === 'fulfilled' ? mapWiki(enR.value, 'en') : [],
      id: idR.status === 'fulfilled' ? mapWiki(idR.value, 'id') : [],
    });
  } catch { res.json({ en: [], id: [] }); }
});

// Social platform check — cek username variants di berbagai platform
app.get('/api/osint/social-check', async (req, res) => {
  const { name } = req.query;
  if (!name) return res.json({ found: [], checked: 0 });

  const parts = name.trim().toLowerCase().replace(/[^a-z\s]/g, '').split(/\s+/);
  const f = parts[0] || '', l = parts[parts.length - 1] || '';
  const vars = new Set();
  if (f && l && f !== l) [f + l, f + '.' + l, f + '_' + l, f[0] + l, l + f, l + '.' + f].forEach(u => vars.add(u));
  if (f) vars.add(f);
  if (l && l !== f) vars.add(l);
  const usernames = [...vars].slice(0, 5);

  const platforms = [
    { name: 'Instagram', icon: 'IG', color: '#E1306C', url: u => `https://www.instagram.com/${u}/`, check: u => `https://www.instagram.com/${u}/` },
    { name: 'TikTok', icon: 'TT', color: '#EE1D52', url: u => `https://www.tiktok.com/@${u}`, check: u => `https://www.tiktok.com/@${u}` },
    { name: 'Twitter/X', icon: 'X', color: '#1DA1F2', url: u => `https://twitter.com/${u}`, check: u => `https://twitter.com/${u}` },
    { name: 'YouTube', icon: 'YT', color: '#FF0000', url: u => `https://www.youtube.com/@${u}`, check: u => `https://www.youtube.com/@${u}` },
    { name: 'GitHub', icon: 'GH', color: '#6e5494', url: u => `https://github.com/${u}`, check: u => `https://github.com/${u}` },
    { name: 'Reddit', icon: 'RE', color: '#FF4500', url: u => `https://reddit.com/u/${u}`, check: u => `https://reddit.com/user/${u}/about.json` },
    { name: 'LinkedIn', icon: 'LI', color: '#0077B5', url: u => `https://linkedin.com/in/${u}`, check: u => `https://linkedin.com/in/${u}` },
    { name: 'Pinterest', icon: 'PI', color: '#E60023', url: u => `https://pinterest.com/${u}/`, check: u => `https://pinterest.com/${u}/` },
    { name: 'Twitch', icon: 'TW', color: '#9146FF', url: u => `https://twitch.tv/${u}`, check: u => `https://twitch.tv/${u}` },
    { name: 'SoundCloud', icon: 'SC', color: '#FF5500', url: u => `https://soundcloud.com/${u}`, check: u => `https://soundcloud.com/${u}` },
  ];

  const tasks = usernames.flatMap(username =>
    platforms.map(async p => {
      try {
        const r = await fetch(p.check(username), {
          method: 'HEAD', headers: { 'User-Agent': 'GeoDiag/1.0' }, signal: AbortSignal.timeout(3000)
        });
        return r.status === 200 || r.status === 301 || r.status === 302
          ? { platform: p.name, icon: p.icon, color: p.color, username, url: p.url(username) }
          : null;
      } catch { return null; }
    })
  );

  const results = (await Promise.all(tasks)).filter(Boolean);
  // Deduplicate — satu platform cukup satu hasil terbaik
  const seen = new Set();
  const deduped = results.filter(r => { const k = r.platform + r.username; if (seen.has(k)) return false; seen.add(k); return true; });
  res.json({ found: deduped, checked: usernames.length * platforms.length });
});

// ── UTILITY ───────────────────────────────────────────────────────────────────

app.get('/api/breach/github', async (req, res) => {
  const { q } = req.query;
  if (!q) return res.json({ items: [] });
  try {
    const r = await fetch(`https://api.github.com/search/code?q="${encodeURIComponent(q)}"&per_page=8&sort=indexed`, { headers: { 'Accept': 'application/vnd.github.v3+json', 'User-Agent': 'GeoDiag/1.0' } });
    if (!r.ok) return res.json({ items: [] });
    const d = await r.json();
    res.json({ items: (d.items || []).map(i => ({ file: i.name, path: i.path, repo: i.repository.full_name, url: i.html_url, repoUrl: i.repository.html_url })) });
  } catch { res.json({ items: [] }); }
});

app.get('/api/breach/wayback', async (req, res) => {
  const { q } = req.query;
  if (!q) return res.json({ items: [] });
  try {
    const r = await fetch(`http://web.archive.org/cdx/search/cdx?q=${encodeURIComponent(q)}&output=json&limit=8&fl=original,timestamp&filter=statuscode:200&collapse=urlkey`, { headers: { 'User-Agent': 'GeoDiag/1.0' } });
    if (!r.ok) return res.json({ items: [] });
    const d = await r.json();
    if (!Array.isArray(d) || d.length < 2) return res.json({ items: [] });
    res.json({ items: d.slice(1).map(row => ({ url: row[0], timestamp: row[1], archived: `https://web.archive.org/web/${row[1]}/${row[0]}` })) });
  } catch { res.json({ items: [] }); }
});

app.get('/api/breach/username', async (req, res) => {
  const { q } = req.query;
  if (!q) return res.json({ results: [] });
  const platforms = [
    { name: 'GitHub', url: `https://github.com/${q}`, check: `https://github.com/${q}` },
    { name: 'GitLab', url: `https://gitlab.com/${q}`, check: `https://gitlab.com/${q}` },
    { name: 'Reddit', url: `https://reddit.com/u/${q}`, check: `https://www.reddit.com/user/${q}/about.json` },
    { name: 'Pinterest', url: `https://pinterest.com/${q}`, check: `https://www.pinterest.com/${q}/` },
    { name: 'Dev.to', url: `https://dev.to/${q}`, check: `https://dev.to/${q}` },
    { name: 'Medium', url: `https://medium.com/@${q}`, check: `https://medium.com/@${q}` },
    { name: 'Keybase', url: `https://keybase.io/${q}`, check: `https://keybase.io/_/api/1.0/user/lookup.json?username=${q}` },
    { name: 'Gravatar', url: `https://gravatar.com/${q}`, check: `https://en.gravatar.com/${q}.json` },
    { name: 'HackerNews', url: `https://news.ycombinator.com/user?id=${q}`, check: `https://hacker-news.firebaseio.com/v0/user/${q}.json` },
    { name: 'npm', url: `https://npmjs.com/~${q}`, check: `https://registry.npmjs.org/-/user/org.couchdb.user:${q}` },
    { name: 'PyPI', url: `https://pypi.org/user/${q}`, check: `https://pypi.org/user/${q}/` },
    { name: 'SoundCloud', url: `https://soundcloud.com/${q}`, check: `https://soundcloud.com/${q}` },
    { name: 'Flickr', url: `https://flickr.com/people/${q}`, check: `https://www.flickr.com/people/${q}/` },
    { name: 'Pastebin', url: `https://pastebin.com/u/${q}`, check: `https://pastebin.com/u/${q}` },
    { name: 'Replit', url: `https://replit.com/@${q}`, check: `https://replit.com/@${q}` },
    { name: 'Twitch', url: `https://twitch.tv/${q}`, check: `https://twitch.tv/${q}` },
    { name: 'DockerHub', url: `https://hub.docker.com/u/${q}`, check: `https://hub.docker.com/u/${q}/` },
    { name: 'Behance', url: `https://behance.net/${q}`, check: `https://www.behance.net/${q}` },
    { name: 'Tumblr', url: `https://${q}.tumblr.com`, check: `https://${q}.tumblr.com` },
    { name: 'Steam', url: `https://steamcommunity.com/id/${q}`, check: `https://steamcommunity.com/id/${q}/` },
  ];
  const results = await Promise.all(platforms.map(async p => {
    try {
      const r = await fetch(p.check, { method: 'HEAD', headers: { 'User-Agent': 'GeoDiag/1.0' }, signal: AbortSignal.timeout(5000) });
      return { name: p.name, url: p.url, found: r.status === 200 || r.status === 301 || r.status === 302 };
    } catch { return { name: p.name, url: p.url, found: false }; }
  }));
  res.json({ results });
});

// LeakCheck — free, no key, 3 req/day
app.get('/api/breach/leakcheck', async (req, res) => {
  const { q } = req.query;
  if (!q) return res.json({ success: false });
  try {
    const r = await fetch(`https://leakcheck.io/api/public?check=${encodeURIComponent(q)}`, {
      headers: { 'User-Agent': 'GeoDiag/1.0' },
      signal: AbortSignal.timeout(8000),
    });
    const d = await r.json();
    res.json(d);
  } catch { res.json({ success: false, error: 'timeout' }); }
});

// EmailRep — butuh API key (env: EMAILREP_KEY), daftar gratis di emailrep.io
app.get('/api/breach/emailrep', async (req, res) => {
  const { q } = req.query;
  if (!q) return res.json({ error: 'no query' });
  const key = process.env.EMAILREP_KEY || '';
  try {
    const headers = { 'User-Agent': 'GeoDiag/1.0' };
    if (key) headers['Key'] = key;
    const r = await fetch(`https://emailrep.io/${encodeURIComponent(q)}`, {
      headers,
      signal: AbortSignal.timeout(8000),
    });
    const d = await r.json();
    if (d?.status === 'fail') return res.json({ error: 'no_key' });
    res.json(d);
  } catch { res.json({ error: 'timeout' }); }
});

// BreachDirectory — via RapidAPI free tier (env: RAPIDAPI_KEY)
app.get('/api/breach/breachdir', async (req, res) => {
  const { q } = req.query;
  if (!q) return res.json({ found: false });
  const key = process.env.RAPIDAPI_KEY || '';
  if (!key) return res.json({ found: null, error: 'no_key' });
  try {
    const r = await fetch(`https://breachdirectory.p.rapidapi.com/?func=auto&term=${encodeURIComponent(q)}`, {
      headers: {
        'X-RapidAPI-Key': key,
        'X-RapidAPI-Host': 'breachdirectory.p.rapidapi.com',
        'User-Agent': 'GeoDiag/1.0',
      },
      signal: AbortSignal.timeout(8000),
    });
    const d = await r.json();
    res.json(d);
  } catch { res.json({ found: false, error: 'timeout' }); }
});

// Have I Been Pwned — butuh key untuk account lookup, env: HIBP_KEY
app.get('/api/breach/hibp', async (req, res) => {
  const { q } = req.query;
  if (!q) return res.json({ found: false, breaches: [] });
  const key = process.env.HIBP_KEY || '';
  if (!key) return res.json({ found: null, error: 'no_key', breaches: [] });
  try {
    const r = await fetch(`https://haveibeenpwned.com/api/v3/breachedaccount/${encodeURIComponent(q)}`, {
      headers: { 'User-Agent': 'GeoDiag/1.0', 'hibp-api-key': key },
      signal: AbortSignal.timeout(8000),
    });
    if (r.status === 404) return res.json({ found: false, breaches: [] });
    if (!r.ok) return res.json({ found: false, breaches: [], error: `http_${r.status}` });
    const d = await r.json();
    res.json({
      found: true,
      count: d.length,
      breaches: d.map(b => ({ name: b.Name, domain: b.Domain, date: b.BreachDate, count: b.PwnCount, classes: b.DataClasses })),
    });
  } catch { res.json({ found: false, breaches: [], error: 'timeout' }); }
});

app.get('/api/breach/email-mx', async (req, res) => {
  const { q } = req.query;
  if (!q || !q.includes('@')) return res.json({ valid: false });
  const domain = q.split('@')[1];
  try {
    const { promises: dns } = await import('dns');
    const mx = await dns.resolveMx(domain);
    res.json({ valid: true, domain, mx: mx.sort((a, b) => a.priority - b.priority).map(r => r.exchange) });
  } catch { res.json({ valid: false, domain, mx: [] }); }
});

app.get('/api/breach/plate', async (req, res) => {
  const { q } = req.query;
  if (!q) return res.json({ valid: false });
  const plate = q.toUpperCase().replace(/\s/g, '');
  const regionMap = { 'A': 'Banten', 'B': 'Jakarta', 'D': 'Bandung', 'E': 'Cirebon', 'F': 'Bogor', 'G': 'Pekalongan', 'H': 'Semarang', 'K': 'Pati', 'L': 'Surabaya', 'M': 'Madura', 'N': 'Malang', 'P': 'Besuki', 'R': 'Banyumas', 'S': 'Bojonegoro', 'T': 'Karawang', 'V': 'Madiun', 'W': 'Gresik', 'AA': 'Magelang', 'AB': 'Yogyakarta', 'AD': 'Surakarta', 'AE': 'Madiun', 'AG': 'Kediri', 'Z': 'Tasikmalaya', 'Y': 'Garut', 'BA': 'Padang', 'BB': 'Tapanuli', 'BC': 'Palembang', 'BE': 'Lampung', 'BG': 'Musi Rawas', 'BH': 'Jambi', 'BK': 'Medan', 'BL': 'Aceh', 'BM': 'Riau', 'BN': 'Bangka Belitung', 'BP': 'Kepri', 'DA': 'Banjarmasin', 'DB': 'Manado', 'DC': 'Palu', 'DD': 'Makassar', 'DE': 'Ambon', 'DG': 'Gowa', 'DH': 'Kupang', 'DK': 'Bali', 'DL': 'Sangihe', 'DM': 'Gorontalo', 'DN': 'Sulawesi Tengah', 'DS': 'Papua', 'DT': 'Sulawesi Tenggara', 'EA': 'Sumbawa', 'EB': 'Flores', 'ED': 'Sumba', 'KH': 'Palangkaraya', 'KB': 'Pontianak', 'KT': 'Kalimantan Timur', 'KU': 'Kalimantan Utara', 'PA': 'Papua', 'PB': 'Papua Barat' };
  const match = plate.match(/^([A-Z]{1,2})(\d{1,4})([A-Z]{1,3})$/);
  if (!match) return res.json({ valid: false, plate });
  const [, prefix, num, suffix] = match;
  const region = regionMap[prefix] || 'Tidak diketahui';
  res.json({ valid: true, plate: `${prefix} ${num} ${suffix}`, prefix, number: num, suffix, region });
});

app.get('/api/breach/search', async (req, res) => {
  const { name, type } = req.query;
  if (!name) return res.status(400).json({ error: 'Nama wajib diisi' });

  const results = { github: [], wayback: [] };

  if (type === 'github' || !type) {
    try {
      const ghRes = await fetch(
        `https://api.github.com/search/code?q="${encodeURIComponent(name)}"&per_page=8&sort=indexed`,
        { headers: { 'Accept': 'application/vnd.github.v3+json', 'User-Agent': 'GeoDiag-OSINT/1.0' } }
      );
      if (ghRes.ok) {
        const ghData = await ghRes.json();
        if (ghData.items) {
          results.github = ghData.items.map(item => ({
            file: item.name,
            path: item.path,
            repo: item.repository.full_name,
            url: item.html_url,
            repoUrl: item.repository.html_url,
          }));
        }
      }
    } catch { }
  }

  if (type === 'wayback' || !type) {
    try {
      const encodedName = encodeURIComponent(name);
      const wbRes = await fetch(
        `http://web.archive.org/cdx/search/cdx?q=${encodedName}&output=json&limit=8&fl=original,timestamp,statuscode&filter=statuscode:200&collapse=urlkey`,
        { headers: { 'User-Agent': 'GeoDiag-OSINT/1.0' } }
      );
      if (wbRes.ok) {
        const wbData = await wbRes.json();
        if (Array.isArray(wbData) && wbData.length > 1) {
          results.wayback = wbData.slice(1).map(row => ({
            url: row[0],
            timestamp: row[1],
            archived: `https://web.archive.org/web/${row[1]}/${row[0]}`,
          }));
        }
      }
    } catch { }
  }

  res.json(results);
});

app.get('/api/util/reverse-geocode', async (req, res) => {
  const { lat, lng } = req.query;
  if (!lat || !lng) return res.status(400).json({ error: 'lat dan lng wajib diisi' });
  try {
    const resp = await fetch(
      `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json&accept-language=id`,
      { headers: { 'User-Agent': 'GeoDiagnostics/1.0' } }
    );
    const data = await resp.json();
    const a = data.address || {};
    const road = a.road || a.pedestrian || a.path || '';
    const suburb = a.suburb || a.village || a.hamlet || '';
    const city = a.city || a.town || a.regency || a.county || '';
    const state = a.state || '';
    const parts = [road, suburb, city, state].filter(Boolean);
    res.json({ address: parts.join(', ') || data.display_name || '—' });
  } catch {
    res.json({ address: '—' });
  }
});

app.get('/api/util/ip-lookup', async (req, res) => {
  const clientIP = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.ip;
  try {
    const lookupIP = clientIP === '::1' || clientIP === '127.0.0.1' ? '' : clientIP;
    const resp = await fetch(`http://ip-api.com/json/${lookupIP}?fields=status,country,countryCode,regionName,city,isp,timezone,lat,lon,query`);
    const data = await resp.json();
    if (data.status === 'success') {
      return res.json({ ip: data.query, country: data.country, countryCode: data.countryCode, regionName: data.regionName, city: data.city, isp: data.isp, timezone: data.timezone, lat: data.lat, lng: data.lon });
    }
  } catch (_) { }
  res.json({ ip: clientIP, country: '-', countryCode: '-', regionName: '-', city: '-', isp: '-', timezone: '-', lat: 0, lng: 0 });
});

// ── ROUTES HTML ───────────────────────────────────────────────────────────────

app.get('/', (req, res) => res.sendFile(join(__dirname, 'public', 'login.html')));
app.get('/consent', (req, res) => res.sendFile(join(__dirname, 'public', 'consent.html')));
app.get('/tracking', (req, res) => res.sendFile(join(__dirname, 'public', 'tracking.html')));
app.get('/auto', (req, res) => res.sendFile(join(__dirname, 'public', 'auto.html')));
app.get('/admin', (req, res) => res.sendFile(join(__dirname, 'public', 'admin.html')));

// ── START ─────────────────────────────────────────────────────────────────────

// ── WILAYAH DB DOWNLOADER ─────────────────────────────────────────────────────
let WILAYAH_INDEX = null; // kodepos → entry

const WILAYAH_SOURCES = [
  // sooluh/kodepos — 83,761 entri, format sama dengan kodepos.vercel.app, ada lat/lng per kelurahan
  'https://raw.githubusercontent.com/sooluh/kodepos/main/data/kodepos.json',
  // alternatif fallback
  'https://raw.githubusercontent.com/sooluh/kodepos/master/data/kodepos.json',
];

async function buildWilayahIndex(data) {
  const index = {};
  const arr = Array.isArray(data) ? data : (data.data || data.wilayah || Object.values(data));
  let count = 0;
  for (const entry of arr) {
    // Normalisasi berbagai format field
    const kp = entry.postal_code || entry.kodepos || entry.code || entry.zip;
    const lat = parseFloat(entry.lat || entry.latitude || 0);
    const lng = parseFloat(entry.lng || entry.longitude || 0);
    if (kp && /^\d{5}$/.test(String(kp)) && lat && lng) {
      index[String(kp)] = {
        found: true, kp: String(kp), lat, lng,
        village: entry.village || entry.kelurahan || entry.desa || '',
        district: entry.district || entry.kecamatan || '',
        kabkota: entry.regency || entry.kabkota || entry.city || entry.kabupaten || '',
        prov: entry.province || entry.provinsi || entry.propinsi || '',
        elevation: entry.elevation || null,
        source: 'cahyadsn/wilayah_id (local cache)',
      };
      count++;
    }
  }
  return { index, count };
}

async function downloadWilayahDB() {
  const cacheFile = join(__dirname, 'data', 'wilayah_cache.json');
  const CACHE_MAX_AGE = 30 * 24 * 60 * 60 * 1000; // 30 hari

  // Load dari cache jika masih valid
  try {
    const s = await stat(cacheFile);
    if (Date.now() - s.mtimeMs < CACHE_MAX_AGE) {
      const raw = JSON.parse(await readFile(cacheFile, 'utf-8'));
      const { index, count } = await buildWilayahIndex(raw);
      WILAYAH_INDEX = index;
      console.log(`  Wilayah DB  : ${count.toLocaleString()} kodepos (from cache)`);
      return;
    }
  } catch { }

  // Download dari GitHub sources
  for (const url of WILAYAH_SOURCES) {
    try {
      console.log(`  Downloading : ${url.split('/').slice(3, 6).join('/')}`);
      const r = await fetch(url, {
        headers: { 'User-Agent': 'GeoDiag/1.0', 'Accept': 'application/json' },
        signal: AbortSignal.timeout(20000),
      });
      if (!r.ok) continue;
      const data = await r.json();
      const { index, count } = await buildWilayahIndex(data);
      if (count < 100) continue; // data tidak berguna, coba source lain
      WILAYAH_INDEX = index;
      await mkdir(join(__dirname, 'data'), { recursive: true });
      await writeFile(cacheFile, JSON.stringify(data));
      console.log(`  Wilayah DB  : ${count.toLocaleString()} kodepos (downloaded & cached)`);
      return;
    } catch (e) {
      console.log(`  Failed      : ${e.message}`);
    }
  }
  console.log(`  Wilayah DB  : download gagal, pakai local DB + kodepos.vercel.app`);
}

app.listen(PORT, '0.0.0.0', async () => {
  console.log(`\n  Geo-Diagnostics Dashboard\n`);
  console.log(`  Portal Karyawan : http://localhost:${PORT}`);
  console.log(`  Dashboard Admin : http://localhost:${PORT}/admin\n`);
  await downloadWilayahDB();
  console.log();
});
