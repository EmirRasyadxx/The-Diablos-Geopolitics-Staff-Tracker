// ── BREACH DATABASE (Open Source / Public Knowledge) ─────────────────────────
const BREACH_DB = [
  // Indonesia
  { id:'dukcapil2023', name:'Dukcapil', year:2023, country:'ID', org:'Kemendagri', records:'337 juta', fields:['nik','kk','name','address','dob','phone'], severity:'critical', desc:'Data kependudukan seluruh Indonesia' },
  { id:'bpjs2021', name:'BPJS Kesehatan', year:2021, country:'ID', org:'BPJS', records:'279 juta', fields:['nik','name','phone','address','email'], severity:'critical', desc:'Data peserta jaminan kesehatan nasional' },
  { id:'kpu2024', name:'KPU (Data Pemilih)', year:2024, country:'ID', org:'KPU', records:'204 juta', fields:['nik','name','address','dob','tps'], severity:'critical', desc:'Data daftar pemilih tetap Pemilu 2024' },
  { id:'indihome2023', name:'IndiHome / Telkom', year:2023, country:'ID', org:'Telkom Indonesia', records:'1.7 miliar baris', fields:['name','phone','browsing_history','nik'], severity:'critical', desc:'Data pelanggan & riwayat browsing IndiHome' },
  { id:'pdn2024', name:'PDNS (Pusat Data Nasional)', year:2024, country:'ID', org:'Kominfo', records:'Unknown', fields:['government_data','immigration','licensing'], severity:'critical', desc:'Serangan ransomware Lockbit ke PDN, data imigrasi & layanan publik' },
  { id:'tokopedia2020', name:'Tokopedia', year:2020, country:'ID', org:'Tokopedia', records:'91 juta', fields:['email','name','phone','dob','password_hash','username'], severity:'high', desc:'E-commerce terbesar Indonesia' },
  { id:'pln2021', name:'PLN', year:2021, country:'ID', org:'PLN', records:'17 juta', fields:['name','address','nik','phone','customer_id'], severity:'high', desc:'Data pelanggan PLN' },
  { id:'bri2021', name:'BRI Life', year:2021, country:'ID', org:'BRI Life', records:'2 juta', fields:['nik','name','address','financial','kk','passport'], severity:'high', desc:'Data nasabah asuransi BRI Life beserta dokumen' },
  { id:'bukalapak2020', name:'Bukalapak', year:2020, country:'ID', org:'Bukalapak', records:'13 juta', fields:['email','name','username','password_hash','phone'], severity:'high', desc:'E-commerce Indonesia' },
  { id:'facebook2021id', name:'Facebook Indonesia', year:2021, country:'ID', org:'Meta', records:'130 juta (ID)', fields:['phone','name','email','location','dob','uid'], severity:'high', desc:'Subset data 533 juta Facebook global, pengguna Indonesia included' },
  { id:'reddoorz2020', name:'RedDoorz', year:2020, country:'ID', org:'RedDoorz', records:'5.8 juta', fields:['email','name','phone','dob','address'], severity:'high', desc:'Platform booking hotel Asia Tenggara' },
  { id:'bhinneka2020', name:'Bhinneka', year:2020, country:'ID', org:'Bhinneka', records:'1.2 juta', fields:['email','name','phone','address','username'], severity:'medium', desc:'E-commerce elektronik Indonesia' },
  { id:'pertamina2021', name:'Pertamina', year:2021, country:'ID', org:'Pertamina', records:'~1 juta', fields:['name','nik','email','phone','position'], severity:'medium', desc:'Data karyawan dan mitra Pertamina' },
  { id:'kemenkes2021', name:'Kemenkes / eHAC', year:2021, country:'ID', org:'Kemenkes', records:'1.3 juta', fields:['name','nik','dob','address','pcr_result','hotel'], severity:'high', desc:'Data aplikasi eHAC (Electronic Health Alert Card) era COVID' },
  // Global
  { id:'collection2019', name:'Collection #1–5', year:2019, country:'Global', org:'Unknown', records:'2.2 miliar', fields:['email','password'], severity:'critical', desc:'Kompilasi breach dari ribuan sumber, beredar bebas di forum hacker' },
  { id:'yahoo2013', name:'Yahoo', year:2013, country:'Global', org:'Yahoo', records:'3 miliar', fields:['email','name','phone','dob','password_hash','security_q'], severity:'critical', desc:'Seluruh database Yahoo — breach terbesar sepanjang sejarah' },
  { id:'linkedin2021', name:'LinkedIn', year:2021, country:'Global', org:'LinkedIn', records:'700 juta', fields:['email','name','phone','username','location','job'], severity:'high', desc:'Data profil publik di-scrape & digabung dengan data breach lain' },
  { id:'facebook2021', name:'Facebook Global', year:2021, country:'Global', org:'Meta', records:'533 juta', fields:['phone','name','email','location','dob','uid'], severity:'high', desc:'Data dari celah scraping Facebook 2019, bocor 2021' },
  { id:'adobe2013', name:'Adobe', year:2013, country:'Global', org:'Adobe', records:'153 juta', fields:['email','username','password_hash','password_hint'], severity:'medium', desc:'Data pengguna Adobe Creative Suite' },
  { id:'canva2019', name:'Canva', year:2019, country:'Global', org:'Canva', records:'139 juta', fields:['email','name','username','city','password_hash'], severity:'medium', desc:'Platform desain grafis online' },
  { id:'twitter2022', name:'Twitter / X', year:2022, country:'Global', org:'Twitter', records:'235 juta', fields:['email','username','name','phone'], severity:'high', desc:'Data email & username pengguna Twitter dari API vulnerability' },
];

// ── STATE ─────────────────────────────────────────────────────────────────────
let breachType = 'name';
let breachMap2 = null;
let breachMarkers2 = [];

// ── USERNAME VARIANTS (Maltego pivot) ─────────────────────────────────────────
function genUsernames(name) {
  const parts = name.trim().toLowerCase().replace(/[^a-z\s]/g,'').split(/\s+/);
  const f = parts[0]||'', l = parts[parts.length-1]||'';
  const uns = new Set();
  if (f && l && f !== l) {
    [f+l, f+'.'+l, f+'_'+l, f[0]+l, f+l[0], l+f, l+'.'+f, f[0]+'.'+l].forEach(u => uns.add(u));
  }
  if (f) [f, f+'1', f+'_'].forEach(u => uns.add(u));
  if (l && l !== f) [l, l+'1'].forEach(u => uns.add(u));
  return [...uns].slice(0, 15);
}

// ── INTEL MATRIX (Maltego · Social Data · Metadata) ───────────────────────────
function renderIntelMatrix(type, q) {
  const body = document.getElementById('intel-matrix-body');
  const enc = encodeURIComponent(q);

  if (type === 'name') {
    body.innerHTML = `
      <div>
        <div class="intel-section-label">↳ PENCARIAN DOKUMEN & LEAK (Google Dorks)</div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px;">
          ${[
            ['PDF Mentions',    `https://www.google.com/search?q="${enc}"+filetype:pdf`,                       'var(--yellow)'],
            ['DOC/DOCX',        `https://www.google.com/search?q="${enc}"+filetype:doc+OR+filetype:docx`,      'var(--yellow)'],
            ['XLS/CSV Leak',    `https://www.google.com/search?q="${enc}"+filetype:xls+OR+filetype:csv`,       'var(--yellow)'],
            ['Pastebin Leak',   `https://www.google.com/search?q="${enc}"+site:pastebin.com`,                  'var(--yellow)'],
            ['Google Cache',    `https://www.google.com/search?q=cache:"${enc}"`,                             'var(--accent)'],
            ['Leak Dump Dork',  `https://www.google.com/search?q="${enc}"+"leaked"+"dump"`,                   'var(--red)'],
          ].map(([l,u,c])=>oLink(l,u,c)).join('')}
        </div>
      </div>
      <div style="margin-top:14px;border-top:1px solid var(--border-subtle);padding-top:14px;">
        <div class="intel-section-label">↳ OSINT TOOLS</div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px;">
          ${[
            ['Social Searcher', `https://www.social-searcher.com/social-buzz/?q5=${enc}`,   'var(--green)'],
            ['Yandex Images',   `https://yandex.com/images/search?text=${enc}`,             'var(--red)'],
            ['TinEye',          `https://tineye.com/`,                                      'var(--blue)'],
            ['Webmii',          `https://webmii.com/people?n=${enc}`,                       'var(--blue)'],
            ['Pipl',            `https://pipl.com/search/?q=${enc}`,                        'var(--blue)'],
            ['IntelligenceX',   `https://intelx.io/?s=${enc}`,                              'var(--accent)'],
            ['OSINT Framework', `https://osintframework.com/`,                              'var(--accent)'],
          ].map(([l,u,c])=>oLink(l,u,c)).join('')}
        </div>
      </div>`;

  } else if (type === 'phone') {
    const cleaned = q.replace(/[\s\-\+]/g,'').replace(/^62/,'0');
    const intl    = '62'+cleaned.substring(1);
    const op      = detectOp(q);
    const netType = ['Smartfren'].includes(op) ? 'CDMA / LTE' : op === 'Tidak Diketahui' ? 'Unknown' : 'GSM / WCDMA / LTE';
    body.innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:14px;">
        ${[['OPERATOR',op,'var(--accent)'],['FORMAT INT\'L','+'+intl,'var(--text-primary)'],['JARINGAN',netType,'var(--text-primary)'],['PREFIX',cleaned.substring(0,4),'var(--text-primary)']].map(([l,v,c])=>`
        <div style="background:var(--bg-tertiary);padding:10px;border-radius:6px;border:1px solid var(--border-subtle);">
          <div style="font-size:9px;color:var(--text-muted);text-transform:uppercase;letter-spacing:1px;">${l}</div>
          <div class="mono" style="font-size:13px;color:${c};margin-top:4px;font-weight:600;">${v}</div>
        </div>`).join('')}
      </div>
      <div style="border-top:1px solid var(--border-subtle);padding-top:14px;">
        <div class="intel-section-label">↳ SOCIAL DATA & CARRIER INTELLIGENCE</div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px;">
          ${[
            ['Truecaller',     `https://www.truecaller.com/search/id/${intl}`,                         'var(--accent)'],
            ['GetContact',     `https://getcontact.com/en/search-by-phone-number/${intl}`,             'var(--accent)'],
            ['Sync.me',        `https://sync.me/search/?number=${intl}`,                               'var(--blue)'],
            ['NumLookup',      `https://www.numlookup.com/?number=%2B${intl}`,                         'var(--blue)'],
            ['WhoCallsMe',     `https://whocallsme.com/Phone-Number.aspx/${cleaned}`,                  'var(--yellow)'],
            ['WA Check',       `https://wa.me/${intl}`,                                                'var(--green)'],
            ['Telegram',       `https://t.me/${intl}`,                                                 'var(--blue)'],
            ['CSV/XLS Dork',   `https://www.google.com/search?q="${cleaned}"+OR+"${intl}"+filetype:xls`,'var(--yellow)'],
            ['Pastebin Phone', `https://www.google.com/search?q="${cleaned}"+site:pastebin.com`,       'var(--red)'],
          ].map(([l,u,c])=>oLink(l,u,c)).join('')}
        </div>
      </div>`;

  } else if (type === 'email') {
    const domain = q.split('@')[1]||'';
    body.innerHTML = `
      <div style="border-bottom:1px solid var(--border-subtle);padding-bottom:14px;margin-bottom:14px;">
        <div class="intel-section-label">↳ EMAIL INTELLIGENCE & DOMAIN METADATA</div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px;">
          ${[
            ['WHOIS Domain',   `https://who.is/whois/${encodeURIComponent(domain)}`,                                              'var(--accent)'],
            ['DNS Lookup',     `https://dnslookup.online/dns.html?domain=${encodeURIComponent(domain)}`,                         'var(--blue)'],
            ['MX Toolbox',     `https://mxtoolbox.com/SuperTool.aspx?action=mx%3a${encodeURIComponent(domain)}&run=toolpage`,    'var(--yellow)'],
            ['SSL Labs',       `https://www.ssllabs.com/ssltest/analyze.html?d=${encodeURIComponent(domain)}`,                   'var(--green)'],
            ['Email Verify',   `https://hunter.io/email-verifier/${enc}`,                                                        'var(--blue)'],
            ['CSV/XLS Dork',   `https://www.google.com/search?q="${enc}"+filetype:xls+OR+filetype:csv`,                          'var(--yellow)'],
            ['Social Search',  `https://www.social-searcher.com/social-buzz/?q5=${enc}`,                                         'var(--green)'],
          ].map(([l,u,c])=>oLink(l,u,c)).join('')}
        </div>
      </div>
      <div>
        <div class="intel-section-label">↳ DOMAIN INFRASTRUCTURE (Maltego DNS Transforms)</div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px;">
          ${[
            ['Subdomains',      `https://www.google.com/search?q=site:${encodeURIComponent(domain)}`,        'var(--accent)'],
            ['Domain History',  `https://web.archive.org/web/*/${encodeURIComponent(domain)}`,               'var(--blue)'],
            ['Shodan',          `https://www.shodan.io/search?query=${encodeURIComponent(domain)}`,          'var(--red)'],
            ['crt.sh Certs',    `https://crt.sh/?q=%25.${encodeURIComponent(domain)}`,                       'var(--yellow)'],
            ['Breach Directory',`https://breachdirectory.org/`,                                              'var(--red)'],
          ].map(([l,u,c])=>oLink(l,u,c)).join('')}
        </div>
      </div>`;

  } else if (type === 'username') {
    body.innerHTML = `
      <div style="margin-bottom:14px;">
        <div class="intel-section-label">↳ CROSS-PLATFORM CORRELATION (Sherlock / WhatsMyName Approach)</div>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:8px;">
          ${[
            ['Namechk',         `https://namechk.com/`,                                       '100+ platform check'],
            ['KnowEm',          `https://knowem.com/checkusernames.php?u=${enc}`,             'Brand/username tracker'],
            ['WhatsMyName',     `https://whatsmyname.app/`,                                   'OSINT username finder'],
            ['Namecheckr',      `https://www.namecheckr.com/`,                                'Domain & social check'],
            ['Social Searcher', `https://www.social-searcher.com/social-buzz/?q5=${enc}`,     'Real-time social monitor'],
            ['Sherlock (CLI)',   `https://github.com/sherlock-project/sherlock`,               'Open-source tool 400+ sites'],
          ].map(([label,url,desc])=>`
            <a href="${url}" target="_blank" rel="noopener" style="background:var(--bg-tertiary);border:1px solid var(--border-subtle);border-radius:6px;padding:10px;text-decoration:none;display:block;">
              <div style="color:var(--accent);font-size:12px;font-weight:600;">${label} ↗</div>
              <div style="color:var(--text-muted);font-size:10px;margin-top:3px;">${desc}</div>
            </a>`).join('')}
        </div>
      </div>
      <div style="border-top:1px solid var(--border-subtle);padding-top:14px;">
        <div class="intel-section-label">↳ METADATA PIVOT DARI USERNAME</div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px;">
          ${[
            ['GitHub Code Search',`https://github.com/search?q=${enc}&type=code`,          'var(--accent)'],
            ['Pastebin Dork',     `https://www.google.com/search?q="${enc}"+site:pastebin.com`,'var(--yellow)'],
            ['Email Dork',        `https://www.google.com/search?q="${enc}"+email+contact`, 'var(--blue)'],
            ['IntelX',            `https://intelx.io/?s=${enc}`,                           'var(--yellow)'],
            ['PDF/DOC Dork',      `https://www.google.com/search?q="${enc}"+filetype:pdf+OR+filetype:doc`,'var(--yellow)'],
          ].map(([l,u,c])=>oLink(l,u,c)).join('')}
        </div>
      </div>`;

  } else if (type === 'plate') {
    body.innerHTML = `<div style="color:var(--text-muted);font-size:12px;">Lihat panel Hasil Analisis untuk data wilayah. Gunakan Search Links untuk penelusuran STNK & SAMSAT.</div>`;
  }
}

// ── HELPERS ───────────────────────────────────────────────────────────────────
function setBreachType(type, btn) {
  breachType = type;
  document.querySelectorAll('.breach-tab').forEach(t => t.classList.remove('active'));
  btn.classList.add('active');
  document.getElementById('breach-results').style.display = 'none';
  const q = document.getElementById('breach-query');
  const hints = {
    name: { label: 'Nama Target', placeholder: 'Contoh: Budi Santoso', hint: 'Cari nama di GitHub, Wayback, 15+ sumber OSINT & database breach.' },
    phone: { label: 'Nomor HP', placeholder: 'Contoh: 08123456789', hint: 'Deteksi operator, cari di breach database & OSINT sources.' },
    email: { label: 'Alamat Email', placeholder: 'Contoh: budi@gmail.com', hint: 'Cek domain MX, cari di breach database & OSINT sources.' },
    username: { label: 'Username', placeholder: 'Contoh: budisantoso', hint: 'Cek keberadaan username di 10+ platform secara otomatis.' },
    plate: { label: 'Plat Nomor', placeholder: 'Contoh: B 1234 ABC', hint: 'Deteksi wilayah & cari informasi terkait plat nomor.' },
  };
  const h = hints[type];
  document.getElementById('breach-input-label').textContent = h.label;
  q.placeholder = h.placeholder;
  document.getElementById('breach-hint').textContent = h.hint;

  // Show/hide cards berdasarkan tipe
  const isName = type === 'name';
  document.getElementById('breach-map-card').style.display      = (isName || type === 'plate') ? 'block' : 'none';
  document.getElementById('gemini-card').style.display          = isName ? 'block' : 'none';
  document.getElementById('dossier-card').style.display         = isName ? 'block' : 'none';
  document.getElementById('social-profiles-card').style.display = isName ? 'block' : 'none';
  document.getElementById('web-results-card').style.display     = isName ? 'block' : 'none';
  document.getElementById('type-results-card').style.display    = isName ? 'none'  : 'block';
  document.getElementById('intel-matrix-card').style.display    = isName ? 'none'  : 'block';
  document.getElementById('search-links-card').style.display    = isName ? 'none'  : 'block';
}

function oLink(label, url, color) {
  return `<a href="${url}" target="_blank" rel="noopener" class="breach-link" style="border-color:${color};color:${color};">${label} ↗</a>`;
}

function genEmails(name) {
  const parts = name.trim().toLowerCase().replace(/[^a-z\s]/g,'').split(/\s+/);
  const f = parts[0]||'', l = parts[parts.length-1]||'';
  const domains = ['gmail.com','yahoo.com','outlook.com','hotmail.com','icloud.com','ymail.com'];
  const pats = new Set();
  if (f && l && f !== l) {
    [f+'.'+l, f+l, f+'_'+l, f[0]+l, f+'.'+l[0], l+'.'+f, l+f].forEach(p => pats.add(p));
  }
  if (f) pats.add(f);
  if (l && l !== f) pats.add(l);
  const emails = [];
  for (const d of domains) for (const p of pats) emails.push(`${p}@${d}`);
  return emails;
}

function detectOp(phone) {
  const cleaned = phone.replace(/[\s\-\+]/g,'').replace(/^62/,'0');
  const p4 = cleaned.substring(0,4), p3 = cleaned.substring(0,3);
  const map = {'0811':'Telkomsel','0812':'Telkomsel','0813':'Telkomsel','0821':'Telkomsel','0822':'Telkomsel','0823':'Telkomsel','0851':'Telkomsel','0852':'Telkomsel','0853':'Telkomsel','0814':'Indosat','0815':'Indosat','0816':'Indosat','0855':'Indosat','0856':'Indosat','0857':'Indosat','0858':'Indosat','0817':'XL Axiata','0818':'XL Axiata','0819':'XL Axiata','0859':'XL Axiata','0877':'XL Axiata','0878':'XL Axiata','0895':'Tri','0896':'Tri','0897':'Tri','0898':'Tri','0899':'Tri','0881':'Smartfren','0882':'Smartfren','0883':'Smartfren','0884':'Smartfren','0885':'Smartfren','0886':'Smartfren','0887':'Smartfren','0888':'Smartfren','0889':'Smartfren','0831':'Axis','0832':'Axis','0833':'Axis','0838':'Axis'};
  return map[p4] || map[p3] || 'Tidak Diketahui';
}

function renderBreachDB(searchFields) {
  const list = document.getElementById('breach-db-list');
  let matchCount = 0;
  list.innerHTML = BREACH_DB.map(db => {
    const matchedFields = db.fields.filter(f => searchFields.includes(f));
    const isMatch = matchedFields.length > 0;
    if (isMatch) matchCount++;
    const sevColor = { critical:'var(--red)', high:'var(--yellow)', medium:'var(--blue)', low:'var(--green)' }[db.severity];
    const relevance = isMatch
      ? `<span class="breach-relevance" style="color:var(--red);">● KEMUNGKINAN ADA</span>`
      : `<span class="breach-relevance" style="color:var(--text-muted);">○ Tidak relevan</span>`;
    const fieldsHtml = db.fields.map(f =>
      `<span class="breach-db-field ${matchedFields.includes(f)?'match':''}">${f}</span>`
    ).join('');
    return `<div class="breach-db-row">
      <div class="breach-db-severity" style="background:${sevColor};"></div>
      <div class="breach-db-info">
        <div class="breach-db-name">${db.name} <span style="color:var(--text-muted);font-size:11px;font-weight:400;">${db.year} · ${db.country} · ${db.records} records</span></div>
        <div class="breach-db-meta">${db.desc}</div>
        <div class="breach-db-fields">${fieldsHtml}</div>
      </div>
      ${relevance}
    </div>`;
  }).join('');
  document.getElementById('breach-db-match').textContent = `${matchCount} database relevan`;
  document.getElementById('breach-db-match').className = `badge ${matchCount > 0 ? 'badge-red' : 'badge-green'}`;
}

function initBreachMap() {
  if (breachMap2) return;
  breachMap2 = L.map('breach-map').setView([-2.5, 118], 4);
  L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
    attribution: '© OpenStreetMap contributors © CARTO', maxZoom: 18
  }).addTo(breachMap2);
}

function addBreachPin(lat, lng, label, color = '#f87171') {
  if (!breachMap2) return;
  const icon = L.divIcon({
    className: '',
    html: `<div style="width:12px;height:12px;border-radius:50%;background:${color};border:2px solid #fff;box-shadow:0 0 0 3px ${color}44;"></div>`,
    iconSize: [12,12], iconAnchor: [6,6]
  });
  const m = L.marker([lat, lng], { icon }).bindPopup(`<div style="font-family:Inter,sans-serif;font-size:12px;">${label}</div>`).addTo(breachMap2);
  breachMarkers2.push(m);
}

function clearBreachMap() {
  breachMarkers2.forEach(m => breachMap2?.removeLayer(m));
  breachMarkers2 = [];
}

async function plotManualKodepos() {
  const kp = (document.getElementById('manual-kodepos').value || '').trim();
  if (!/^\d{5}$/.test(kp)) { toast('Masukkan kodepos 5 digit yang valid.', 'error'); return; }
  initBreachMap();
  document.getElementById('breach-map-nopin')?.remove();
  try {
    const r = await fetch(`/api/breach/geocode-kodepos?kp=${kp}`);
    const d = await r.json();
    if (d.found) {
      addBreachPin(d.lat, d.lng,
        `<div style="font-family:Inter,sans-serif;">
          <b>Kodepos ${d.kp}</b><br>
          <span style="color:#aaa;font-size:11px;">${d.display}</span><br>
          <span style="font-size:10px;color:#fbbf24;">● Input manual</span>
        </div>`, '#fbbf24');
      breachMap2.setView([d.lat, d.lng], 13);
      const cur = document.getElementById('breach-pin-count').textContent;
      const n = (parseInt(cur) || 0) + 1;
      document.getElementById('breach-pin-count').textContent = `${n} titik`;
      breachMap2.invalidateSize();
      document.getElementById('manual-kodepos').value = '';
      toast(`📍 ${d.display}`, 'success');
    } else {
      toast(`Kodepos ${kp} tidak ditemukan dalam database.`, 'error');
    }
  } catch { toast('Gagal lookup kodepos.', 'error'); }
}

// ── KODEPOS & NIK SCANNER ─────────────────────────────────────────────────────
const NIK_PROVINCE = {
  '11':{n:'Aceh',lat:4.695,lng:96.749},'12':{n:'Sumatera Utara',lat:2.150,lng:99.540},
  '13':{n:'Sumatera Barat',lat:-0.744,lng:100.373},'14':{n:'Riau',lat:0.293,lng:101.707},
  '15':{n:'Jambi',lat:-1.487,lng:102.438},'16':{n:'Sumatera Selatan',lat:-3.320,lng:104.039},
  '17':{n:'Bengkulu',lat:-3.796,lng:102.261},'18':{n:'Lampung',lat:-4.558,lng:105.406},
  '19':{n:'Bangka Belitung',lat:-2.741,lng:106.442},'21':{n:'Kepulauan Riau',lat:0.921,lng:104.530},
  '31':{n:'DKI Jakarta',lat:-6.208,lng:106.845},'32':{n:'Jawa Barat',lat:-6.917,lng:107.619},
  '33':{n:'Jawa Tengah',lat:-7.150,lng:110.140},'34':{n:'DI Yogyakarta',lat:-7.796,lng:110.370},
  '35':{n:'Jawa Timur',lat:-7.250,lng:112.752},'36':{n:'Banten',lat:-6.406,lng:106.064},
  '51':{n:'Bali',lat:-8.340,lng:115.092},'52':{n:'NTB',lat:-8.654,lng:117.361},
  '53':{n:'NTT',lat:-8.657,lng:121.079},'61':{n:'Kalimantan Barat',lat:0.003,lng:109.342},
  '62':{n:'Kalimantan Tengah',lat:-1.681,lng:113.382},'63':{n:'Kalimantan Selatan',lat:-3.094,lng:115.282},
  '64':{n:'Kalimantan Timur',lat:0.539,lng:116.419},'65':{n:'Kalimantan Utara',lat:3.073,lng:116.041},
  '71':{n:'Sulawesi Utara',lat:0.627,lng:123.975},'72':{n:'Sulawesi Tengah',lat:-1.431,lng:121.445},
  '73':{n:'Sulawesi Selatan',lat:-3.663,lng:119.972},'74':{n:'Sulawesi Tenggara',lat:-4.145,lng:122.174},
  '75':{n:'Gorontalo',lat:0.554,lng:123.062},'76':{n:'Sulawesi Barat',lat:-2.841,lng:119.232},
  '81':{n:'Maluku',lat:-3.238,lng:130.145},'82':{n:'Maluku Utara',lat:1.570,lng:127.808},
  '91':{n:'Papua Barat',lat:-1.336,lng:133.174},'94':{n:'Papua',lat:-4.269,lng:138.080},
};

function extractFromOsint(items, type) {
  const text = items.map(i =>
    type === 'github'
      ? `${i.path} ${i.file} ${i.repo}`
      : i.url
  ).join(' ');

  // Kodepos: 5 digit valid Indonesia (10110–99999)
  const kpMatches = [...new Set(text.match(/\b([1-9]\d{4})\b/g) || [])]
    .filter(k => parseInt(k) >= 10110 && parseInt(k) <= 99999);

  // NIK: 16 digit, 2 digit pertama = kode provinsi valid
  const nikMatches = [...new Set(text.match(/\b(\d{16})\b/g) || [])]
    .filter(n => NIK_PROVINCE[n.substring(0,2)]);

  return { kodepos: kpMatches.slice(0,5), nik: nikMatches.slice(0,5) };
}

async function geocodeKodepos(kp) {
  try {
    const r = await fetch(`/api/breach/geocode-kodepos?kp=${kp}`);
    const d = await r.json();
    return d.found ? d : null;
  } catch { return null; }
}

async function plotOsintLocations(ghItems, wbItems, targetName) {
  const ghExtract = extractFromOsint(ghItems, 'github');
  const wbExtract = extractFromOsint(wbItems, 'wayback');

  const allKodepos = [...new Set([...ghExtract.kodepos, ...wbExtract.kodepos])];
  const allNik     = [...new Set([...ghExtract.nik,     ...wbExtract.nik])];

  const pins = [];

  // Plot dari kodepos
  for (const kp of allKodepos) {
    const geo = await geocodeKodepos(kp);
    if (geo) {
      addBreachPin(geo.lat, geo.lng,
        `<div style="font-family:Inter,sans-serif;">
          <b>Kodepos: ${kp}</b><br>
          <span style="color:#aaa;font-size:11px;">${geo.display}</span><br>
          <span style="font-size:10px;color:#fbbf24;">Ditemukan dalam data OSINT</span>
        </div>`, '#fbbf24');
      pins.push({ type: 'kodepos', value: kp, display: geo.display, lat: geo.lat, lng: geo.lng });
    }
  }

  // Plot dari NIK
  for (const nik of allNik) {
    const prov = NIK_PROVINCE[nik.substring(0,2)];
    if (prov) {
      addBreachPin(prov.lat, prov.lng,
        `<div style="font-family:Inter,sans-serif;">
          <b>NIK: ${nik.substring(0,4)}xxxxxxxxxxxx</b><br>
          <span style="color:#aaa;font-size:11px;">Provinsi: ${prov.n}</span><br>
          <span style="color:#aaa;font-size:10px;">Tgl lahir kode: ${nik.substring(6,12)}</span><br>
          <span style="font-size:10px;color:#f87171;">● Ditemukan dalam data OSINT</span>
        </div>`, '#f87171');
      pins.push({ type: 'nik', value: nik.substring(0,4)+'xxxx...', region: prov.n });
    }
  }

  // Update badge & fit map
  if (pins.length > 0) {
    document.getElementById('breach-pin-count').textContent =
      `${pins.length} data lokasi ditemukan (${allKodepos.length} kodepos, ${allNik.length} NIK)`;
    if (breachMap2 && breachMarkers2.length > 0) {
      const group = L.featureGroup(breachMarkers2);
      breachMap2.fitBounds(group.getBounds().pad(0.3));
    }
  } else {
    breachMap2?.setView([-2.5, 118], 5);
    document.getElementById('breach-pin-count').textContent = 'Tidak ada data lokasi dalam hasil OSINT';
    const mapEl = document.getElementById('breach-map');
    const d = document.createElement('div');
    d.id = 'breach-map-nopin';
    d.style.cssText = 'position:absolute;bottom:10px;left:50%;transform:translateX(-50%);background:rgba(10,10,10,0.85);border:1px solid #333;border-radius:6px;padding:8px 14px;font-size:11px;color:#666;z-index:1000;white-space:nowrap;pointer-events:none;';
    d.textContent = 'Tidak ditemukan kodepos atau NIK dalam hasil pencarian GitHub & Wayback.';
    mapEl.parentElement.style.position = 'relative';
    document.getElementById('breach-map-nopin')?.remove();
    mapEl.parentElement.appendChild(d);
  }
  breachMap2?.invalidateSize();
  return pins;
}

// ── MAIN SEARCH ───────────────────────────────────────────────────────────────
async function runOsint() {
  const q = document.getElementById('breach-query').value.trim();
  if (!q) { toast('Masukkan data target.', 'error'); return; }
  const btn = document.getElementById('breach-btn');
  btn.disabled = true;
  btn.innerHTML = '<div class="spinner"></div>';
  document.getElementById('breach-results').style.display = 'block';

  const isName = breachType === 'name';

  // Pastikan card visibility benar setiap kali search
  document.getElementById('breach-map-card').style.display      = (isName || breachType === 'plate') ? 'block' : 'none';
  document.getElementById('gemini-card').style.display          = isName ? 'block' : 'none';
  document.getElementById('dossier-card').style.display         = isName ? 'block' : 'none';
  document.getElementById('social-profiles-card').style.display = isName ? 'block' : 'none';
  document.getElementById('web-results-card').style.display     = isName ? 'block' : 'none';
  document.getElementById('type-results-card').style.display    = isName ? 'none'  : 'block';
  document.getElementById('intel-matrix-card').style.display    = isName ? 'none'  : 'block';
  document.getElementById('search-links-card').style.display    = isName ? 'none'  : 'block';

  // Reset semua panel
  document.getElementById('gh-badge').textContent = '...';
  document.getElementById('wb-badge').textContent = '...';
  document.getElementById('gh-results').innerHTML = '<div class="empty-state">Mencari...</div>';
  document.getElementById('wb-results').innerHTML = '<div class="empty-state">Mencari...</div>';
  document.getElementById('breach-db-list').innerHTML = '<div class="empty-state">Menganalisis...</div>';

  if (isName) {
    document.getElementById('gemini-body').innerHTML = '<div class="empty-state">Menganalisis dengan Gemini AI + Google Search...</div>';
    document.getElementById('gemini-badge').textContent = 'Memproses...';
    document.getElementById('dossier-body').innerHTML = '<div class="empty-state">Mencari knowledge panel...</div>';
    document.getElementById('dossier-badge').textContent = '...';
    document.getElementById('social-profiles-body').innerHTML = '<div class="empty-state">Mengecek platform...</div>';
    document.getElementById('social-profiles-badge').textContent = 'Mengecek...';
    document.getElementById('web-results-body').innerHTML = '<div class="empty-state">Mencari hasil web...</div>';
    document.getElementById('web-results-badge').textContent = '...';
  } else {
    document.getElementById('search-links').innerHTML = '';
    document.getElementById('type-results-body').innerHTML = '';
    document.getElementById('intel-matrix-body').innerHTML = '<div class="empty-state">Menganalisis...</div>';
  }

  const enc = encodeURIComponent(q);

  if (isName) {
    await osintName(q, enc);
  } else {
    fetchGitHub(q);
    fetchWayback(q);
    if (breachType === 'phone') await osintPhone(q, enc);
    else if (breachType === 'email') await osintEmail(q, enc);
    else if (breachType === 'username') await osintUsername(q, enc);
    else if (breachType === 'plate') await osintPlate(q, enc);
  }

  btn.disabled = false;
  btn.textContent = 'Investigasi';
}

// ── GITHUB ────────────────────────────────────────────────────────────────────
async function fetchGitHub(q) {
  try {
    const r = await fetch(`/api/breach/github?q=${encodeURIComponent(q)}`);
    const d = await r.json();
    const items = d.items || [];
    const n = items.length;
    document.getElementById('gh-badge').textContent = `${n} hasil`;
    document.getElementById('gh-badge').className = `badge ${n > 0 ? 'badge-red' : 'badge-green'}`;
    document.getElementById('gh-results').innerHTML = n > 0
      ? `<table><thead><tr><th>File</th><th>Repository</th></tr></thead><tbody>${items.map(i=>`<tr><td><a href="${i.url}" target="_blank" style="color:var(--accent);text-decoration:none;font-size:12px;">${i.file}</a><div style="font-size:10px;color:var(--text-muted);">${i.path}</div></td><td style="font-size:11px;"><a href="${i.repoUrl}" target="_blank" style="color:var(--text-secondary);text-decoration:none;">${i.repo}</a></td></tr>`).join('')}</tbody></table>`
      : '<div class="empty-state" style="color:var(--green);">Tidak ditemukan di GitHub.</div>';
    return items;
  } catch {
    document.getElementById('gh-badge').textContent = 'Error';
    document.getElementById('gh-results').innerHTML = '<div class="empty-state">Gagal fetch.</div>';
    return [];
  }
}

// ── WAYBACK ───────────────────────────────────────────────────────────────────
async function fetchWayback(q) {
  try {
    const r = await fetch(`/api/breach/wayback?q=${encodeURIComponent(q)}`);
    const d = await r.json();
    const items = d.items || [];
    const n = items.length;
    document.getElementById('wb-badge').textContent = `${n} hasil`;
    document.getElementById('wb-badge').className = `badge ${n > 0 ? 'badge-red' : 'badge-green'}`;
    document.getElementById('wb-results').innerHTML = n > 0
      ? `<table><thead><tr><th>URL</th><th>Arsip</th></tr></thead><tbody>${items.map(i=>`<tr><td style="font-size:11px;"><a href="${i.archived}" target="_blank" style="color:var(--accent);text-decoration:none;">${i.url.substring(0,55)}${i.url.length>55?'...':''}</a></td><td class="mono" style="font-size:10px;white-space:nowrap;">${i.timestamp.substring(0,4)}-${i.timestamp.substring(4,6)}-${i.timestamp.substring(6,8)}</td></tr>`).join('')}</tbody></table>`
      : '<div class="empty-state" style="color:var(--green);">Tidak ditemukan di arsip web.</div>';
    return items;
  } catch {
    document.getElementById('wb-badge').textContent = 'Error';
    document.getElementById('wb-results').innerHTML = '<div class="empty-state">Gagal fetch.</div>';
    return [];
  }
}

// ── DOSSIER RENDER FUNCTIONS ──────────────────────────────────────────────────
async function renderGeminiPanel(geminiData, q) {
  if (!document.getElementById('gemini-card')) return;
  if (geminiData?.error === 'no_key') {
    document.getElementById('gemini-badge').textContent = 'API Key belum diset';
    document.getElementById('gemini-body').innerHTML = `
      <div style="font-size:12px;color:var(--yellow);padding:10px;border:1px solid rgba(251,191,36,0.3);border-radius:6px;background:rgba(251,191,36,0.05);">
        <strong>Gemini API Key belum dikonfigurasi.</strong><br>
        <span style="color:var(--text-muted);font-size:11px;margin-top:4px;display:block;">
          Dapatkan API key gratis di <a href="https://aistudio.google.com/apikey" target="_blank" style="color:var(--accent);">aistudio.google.com/apikey ↗</a>,
          lalu set environment variable <code>GEMINI_KEY_1</code>, <code>GEMINI_KEY_2</code>, atau <code>GEMINI_KEY_3</code> di server.
        </span>
      </div>`;
  } else if (geminiData?.text) {
    const s = geminiData.structured;
    const isNim = geminiData.model?.startsWith('nim:');
    const srcCount = (geminiData.sources||[]).length;
    const modelShort = isNim ? geminiData.model.replace('nim:','').split('/').pop() : 'Gemini';
    document.getElementById('gemini-card-title').textContent = isNim ? 'NVIDIA NIM Research' : 'Gemini AI Research';
    document.getElementById('gemini-badge').textContent = isNim
      ? `${modelShort}`
      : `${srcCount} sumber Google`;
    document.getElementById('gemini-badge').className = `badge ${isNim ? 'badge-yellow' : 'badge-red'}`;

    const infoCards = s ? `
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;margin-bottom:16px;padding-bottom:16px;border-bottom:1px solid var(--border-subtle);">
        ${[
          ['Nama',        s.nama_lengkap],
          ['Usia',        s.usia ? `${s.usia} tahun` : (s.tahun_lahir ? `Lahir ${s.tahun_lahir}` : null)],
          ['Lokasi',      [s.lokasi_kota, s.lokasi_provinsi].filter(Boolean).join(', ')],
          ['Pekerjaan',   s.pekerjaan],
          ['Perusahaan',  s.perusahaan],
          ['Pendidikan',  s.institusi_pendidikan?.length ? s.institusi_pendidikan[0] : null],
          ['Status',      s.sedang_kuliah === true ? 'Sedang Kuliah' : s.sedang_kuliah === false ? 'Tidak Kuliah' : null],
          ['Telepon',     s.telepon],
          ['Email',       s.email],
        ].filter(([,v])=>v).map(([k,v])=>`
          <div style="background:var(--bg-tertiary,#0d0d0d);border:1px solid var(--border-subtle);border-radius:6px;padding:8px 10px;">
            <div style="font-size:9px;color:var(--text-muted);text-transform:uppercase;letter-spacing:1px;margin-bottom:3px;">${k}</div>
            <div style="font-size:12px;color:var(--text-primary);word-break:break-all;">${v}</div>
          </div>`).join('')}
      </div>
      ${s.sosmed && Object.values(s.sosmed).some(Boolean) ? `
        <div style="margin-bottom:16px;padding-bottom:16px;border-bottom:1px solid var(--border-subtle);">
          <div class="intel-section-label" style="margin-bottom:8px;">↳ MEDIA SOSIAL TERDETEKSI</div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;">
            ${Object.entries(s.sosmed).filter(([,v])=>v).map(([k,v])=>`
              <a href="${v.startsWith('http')?v:'https://'+v}" target="_blank" rel="noopener" style="text-decoration:none;">
                <div style="background:var(--bg-tertiary,#0d0d0d);border:1px solid var(--border-subtle);border-radius:6px;padding:6px 12px;font-size:11px;color:var(--accent);">
                  ${k.charAt(0).toUpperCase()+k.slice(1)}: ${v}
                </div>
              </a>`).join('')}
          </div>
        </div>` : ''}
    ` : '';

    const formatted = geminiData.text
      .replace(/\*\*(.+?)\*\*/g, '<strong style="color:var(--text-primary);">$1</strong>')
      .replace(/^##\s+(.+)$/gm, '<div style="font-size:11px;font-weight:700;color:var(--accent);margin:14px 0 5px;letter-spacing:0.5px;text-transform:uppercase;">$1</div>')
      .replace(/^#\s+(.+)$/gm, '<div style="font-size:13px;font-weight:700;color:var(--text-primary);margin:8px 0 6px;">$1</div>')
      .replace(/^[-•]\s+(.+)$/gm, '<div style="font-size:12px;color:var(--text-secondary);padding-left:12px;margin:2px 0;">• $1</div>')
      .replace(/\n\n/g, '<br>')
      .replace(/\n/g, '<br>');

    const sourcesHtml = geminiData.sources?.length > 0 ? `
      <div style="margin-top:16px;padding-top:14px;border-top:1px solid var(--border-subtle);">
        <div class="intel-section-label" style="margin-bottom:8px;">↳ SUMBER GOOGLE (${geminiData.sources.length})</div>
        <div style="display:flex;flex-direction:column;gap:4px;">
          ${geminiData.sources.map((src,i)=>`
            <div style="display:flex;gap:8px;align-items:baseline;">
              <span style="font-size:10px;color:var(--text-muted);min-width:18px;">[${i+1}]</span>
              <a href="${src.url}" target="_blank" rel="noopener" style="font-size:11px;color:var(--accent);text-decoration:none;word-break:break-all;">${src.title||src.url} ↗</a>
            </div>`).join('')}
        </div>
      </div>` : '';

    document.getElementById('gemini-body').innerHTML = `
      ${infoCards}
      <div style="font-size:12px;color:var(--text-secondary);line-height:1.8;">${formatted}</div>
      ${sourcesHtml}`;

    // Pinpoint lokasi dari Gemini
    if (s?.lokasi_kota) {
      initBreachMap();
      const lokasiQuery = [s.lokasi_kota, s.lokasi_provinsi, s.lokasi_negara||'Indonesia'].filter(Boolean).join(', ');
      try {
        const gr = await fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(lokasiQuery)}&format=json&limit=1`, { headers:{'User-Agent':'GeoDiag/1.0'} });
        const gd = await gr.json();
        if (gd[0]) {
          addBreachPin(parseFloat(gd[0].lat), parseFloat(gd[0].lon),
            `<div style="font-family:Inter,sans-serif;">
              <b>${s.nama_lengkap||q}</b><br>
              <span style="color:#aaa;font-size:11px;">${lokasiQuery}</span><br>
              <span style="font-size:10px;color:#fbbf24;">● Sumber: Gemini AI</span>
            </div>`, '#fbbf24');
          breachMap2.setView([parseFloat(gd[0].lat), parseFloat(gd[0].lon)], 11);
          document.getElementById('breach-pin-count').textContent = '1 titik (Gemini)';
          breachMap2.invalidateSize();
        }
      } catch {}
    }
  } else {
    document.getElementById('gemini-badge').textContent = 'Gagal';
    document.getElementById('gemini-body').innerHTML = `<div style="font-size:12px;color:var(--text-muted);">Gemini tidak dapat memproses permintaan. Coba lagi nanti.</div>`;
  }
}

function renderDossierPanel(ddgData, wikiData, q) {
  if (!document.getElementById('dossier-card')) return;
  const hasAbstract = ddgData?.abstract?.length > 10;
  const wikiResults = [...(wikiData?.id || []), ...(wikiData?.en || [])];
  const hasInbox = ddgData?.infobox?.length > 0;

  document.getElementById('dossier-badge').textContent =
    hasAbstract ? ddgData.abstractSource : wikiResults.length > 0 ? 'Wikipedia' : 'Tidak ditemukan';

  document.getElementById('dossier-body').innerHTML = hasAbstract || hasInbox || wikiResults.length > 0 ? `
    ${hasAbstract ? `
      <div style="display:flex;gap:16px;margin-bottom:${hasInbox||wikiResults.length?'16px':'0'};padding-bottom:${hasInbox||wikiResults.length?'16px':'0'};${hasInbox||wikiResults.length?'border-bottom:1px solid var(--border-subtle)':''}">
        ${ddgData.image ? `<img src="${ddgData.image}" style="width:80px;height:80px;object-fit:cover;border-radius:6px;flex-shrink:0;border:1px solid var(--border-subtle);">` : ''}
        <div>
          <div style="font-size:13px;color:var(--text-primary);line-height:1.6;">${ddgData.abstract}</div>
          <a href="${ddgData.abstractUrl}" target="_blank" style="font-size:11px;color:var(--accent);margin-top:6px;display:inline-block;">Sumber: ${ddgData.abstractSource} ↗</a>
        </div>
      </div>` : ''}
    ${hasInbox ? `
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:8px;margin-bottom:${wikiResults.length?'16px':'0'};${wikiResults.length?'padding-bottom:16px;border-bottom:1px solid var(--border-subtle)':''}">
        ${ddgData.infobox.map(f=>`
          <div style="background:var(--bg-tertiary,#0d0d0d);border:1px solid var(--border-subtle);border-radius:4px;padding:8px;">
            <div style="font-size:9px;color:var(--text-muted);text-transform:uppercase;letter-spacing:1px;margin-bottom:3px;">${f.label||f.data_type||''}</div>
            <div style="font-size:12px;color:var(--text-primary);">${f.value||''}</div>
          </div>`).join('')}
      </div>` : ''}
    ${wikiResults.length > 0 ? `
      <div>
        <div class="intel-section-label" style="margin-bottom:8px;">↳ WIKIPEDIA</div>
        ${wikiResults.map(w=>`
          <div style="margin-bottom:10px;padding:10px;background:var(--bg-tertiary,#0d0d0d);border:1px solid var(--border-subtle);border-radius:4px;">
            <a href="${w.url}" target="_blank" style="font-size:13px;color:var(--accent);font-weight:600;text-decoration:none;">${w.title} ↗</a>
            <div style="font-size:11px;color:var(--text-muted);margin-top:4px;line-height:1.5;">${w.snippet}</div>
            <span style="font-size:9px;color:var(--text-muted);margin-top:4px;display:inline-block;">${w.lang === 'id' ? 'Wikipedia Indonesia' : 'Wikipedia English'}</span>
          </div>`).join('')}
      </div>` : ''}
  ` : `<div style="font-size:12px;color:var(--text-muted);">Tidak ada knowledge panel untuk "<strong>${q}</strong>" — nama ini tidak tercatat di DuckDuckGo atau Wikipedia.</div>`;
}

function renderSocialPanel(socialData, q) {
  if (!document.getElementById('social-profiles-card')) return;
  const found = socialData?.found || [];
  document.getElementById('social-profiles-badge').textContent =
    found.length > 0 ? `${found.length} akun ditemukan` : 'Tidak ditemukan';
  document.getElementById('social-profiles-badge').className =
    `badge ${found.length > 0 ? 'badge-red' : 'badge-green'}`;

  document.getElementById('social-profiles-body').innerHTML = found.length > 0 ? `
    <div style="display:flex;flex-wrap:wrap;gap:10px;">
      ${found.map(p=>`
        <a href="${p.url}" target="_blank" rel="noopener" style="text-decoration:none;">
          <div style="background:var(--bg-tertiary,#0d0d0d);border:1px solid ${p.color}44;border-radius:8px;padding:12px 16px;display:flex;flex-direction:column;gap:4px;min-width:130px;transition:border-color 0.15s;" onmouseover="this.style.borderColor='${p.color}'" onmouseout="this.style.borderColor='${p.color}44'">
            <div style="font-size:10px;font-weight:700;color:${p.color};letter-spacing:1px;">${p.platform}</div>
            <div style="font-size:12px;color:var(--text-primary);font-family:monospace;">@${p.username}</div>
            <div style="font-size:10px;color:var(--text-muted);">● Akun ditemukan</div>
          </div>
        </a>`).join('')}
    </div>` : `
    <div style="font-size:12px;color:var(--text-muted);">
      Tidak ditemukan akun publik terkait nama "<strong>${q}</strong>" di Instagram, TikTok, Twitter, YouTube, GitHub, Reddit, LinkedIn, Pinterest, Twitch, SoundCloud.
      <div style="margin-top:6px;font-size:11px;">Dicek ${socialData?.checked||0} kombinasi username × platform.</div>
    </div>`;
}

function renderWebResults(ddgData, q) {
  if (!document.getElementById('web-results-card')) return;
  const webResults = [...(ddgData?.results||[]), ...(ddgData?.relatedTopics||[])];
  document.getElementById('web-results-badge').textContent =
    webResults.length > 0 ? `${webResults.length} hasil` : 'Tidak ada';
  document.getElementById('web-results-badge').className =
    `badge ${webResults.length > 0 ? 'badge-yellow' : 'badge-green'}`;

  document.getElementById('web-results-body').innerHTML = webResults.length > 0 ? `
    <div style="display:flex;flex-direction:column;gap:12px;">
      ${webResults.map(r=>{
        const domain = (() => { try { return new URL(r.url).hostname; } catch { return r.url; } })();
        return `<div style="padding:12px;background:var(--bg-tertiary,#0d0d0d);border:1px solid var(--border-subtle);border-radius:6px;border-left:3px solid var(--accent);">
          <a href="${r.url}" target="_blank" rel="noopener" style="font-size:13px;color:var(--accent);font-weight:600;text-decoration:none;display:block;margin-bottom:4px;">${r.title||r.url} ↗</a>
          <div style="font-size:10px;color:var(--text-muted);margin-bottom:4px;">${domain}</div>
        </div>`;
      }).join('')}
    </div>
    <div style="margin-top:12px;font-size:11px;color:var(--text-muted);">Sumber: DuckDuckGo Instant Answer API</div>
  ` : `<div style="font-size:12px;color:var(--text-muted);">DuckDuckGo tidak menemukan hasil web langsung untuk "<strong>${q}</strong>". Nama ini mungkin bukan tokoh publik atau belum terindeks.</div>`;
}

// ── NAME — DOSSIER MODE ───────────────────────────────────────────────────────
async function osintName(q, enc) {
  // Progressive loading — setiap sumber tampil begitu ready, tidak tunggu yang lain

  // Jalankan semua sekaligus tapi proses hasilnya masing-masing
  const ghPromise      = fetchGitHub(q);
  const wbPromise      = fetchWayback(q);
  const ddgPromise     = fetch(`/api/osint/duckduckgo?q=${enc}`).then(r=>r.json()).catch(()=>null);
  const wikiPromise    = fetch(`/api/osint/wiki?q=${enc}`).then(r=>r.json()).catch(()=>null);
  const socialPromise  = fetch(`/api/osint/social-check?name=${enc}`).then(r=>r.json()).catch(()=>null);
  const geminiPromise  = fetch(`/api/osint/gemini?q=${enc}`).then(r=>r.json()).catch(()=>null);

  // Map init dulu (cepat, lokal)
  initBreachMap();
  clearBreachMap();
  document.getElementById('breach-map-nopin')?.remove();
  breachMap2.setView([-2.5, 118], 5);
  document.getElementById('breach-pin-count').textContent = 'Menunggu data lokasi...';

  // Render setiap card begitu datanya tiba (progressive)
  Promise.all([ddgPromise, wikiPromise]).then(([ddgData, wikiData]) => renderDossierPanel(ddgData, wikiData, q));
  socialPromise.then(data => renderSocialPanel(data, q));
  geminiPromise.then(data => renderGeminiPanel(data, q));
  ddgPromise.then(data => renderWebResults(data, q));
  Promise.all([ghPromise, wbPromise]).then(([ghItems, wbItems]) => plotOsintLocations(ghItems, wbItems, q));

  // Breach DB (instant, lokal)
  renderBreachDB(['name','nik','email','phone','dob','address','username']);

  // Tunggu semua selesai (untuk btn state)
  await Promise.allSettled([ghPromise, wbPromise, ddgPromise, wikiPromise, socialPromise, geminiPromise]);

}


// ── PHONE ─────────────────────────────────────────────────────────────────────
async function osintPhone(q, enc) {
  const operator = detectOp(q);
  const cleaned = q.replace(/[\s\-\+]/g,'').replace(/^62/,'0');
  const intl = '62' + cleaned.substring(1);

  document.getElementById('type-results-title').textContent = 'Analisis Nomor HP';
  document.getElementById('type-results-badge').textContent = operator;
  document.getElementById('type-results-body').innerHTML = `
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
      <div><div class="stat-label">Format Lokal</div><div class="mono" style="font-size:16px;color:var(--text-primary);margin-top:4px;">${cleaned}</div></div>
      <div><div class="stat-label">Format Internasional</div><div class="mono" style="font-size:16px;color:var(--text-primary);margin-top:4px;">+${intl}</div></div>
      <div><div class="stat-label">Operator</div><div style="font-size:16px;color:var(--accent);margin-top:4px;">${operator}</div></div>
      <div><div class="stat-label">Prefix</div><div class="mono" style="font-size:16px;color:var(--text-primary);margin-top:4px;">${cleaned.substring(0,4)}</div></div>
    </div>`;

  renderIntelMatrix('phone', q);

  document.getElementById('search-links').innerHTML = [
    oLink('Truecaller',       `https://www.truecaller.com/search/id/${intl}`,                       'var(--accent)'),
    oLink('GetContact',       `https://getcontact.com/en/search-by-phone-number/${intl}`,           'var(--accent)'),
    oLink('Google Cari Nomor',`https://www.google.com/search?q="${q}"+OR+"${intl}"`,                'var(--blue)'),
    oLink('WA Check',         `https://wa.me/${intl}`,                                              'var(--green)'),
    oLink('Pastebin Dork',    `https://www.google.com/search?q="${q}"+site:pastebin.com`,           'var(--yellow)'),
    oLink('IntelX',           `https://intelx.io/?s=${encodeURIComponent(intl)}`,                  'var(--yellow)'),
  ].join('');

  renderBreachDB(['phone','name','nik','address']);
}

// ── EMAIL ─────────────────────────────────────────────────────────────────────
async function osintEmail(q, enc) {
  document.getElementById('type-results-title').textContent = 'Analisis Email & Breach Lookup';
  document.getElementById('type-results-badge').textContent = 'Mengecek...';
  document.getElementById('type-results-body').innerHTML = '<div class="empty-state">Mengecek domain & breach database...</div>';

  // Panggil semua API sekaligus
  const [mxRes, lcRes, erRes, hibpRes, bdRes] = await Promise.allSettled([
    fetch(`/api/breach/email-mx?q=${enc}`).then(r => r.json()),
    fetch(`/api/breach/leakcheck?q=${enc}`).then(r => r.json()),
    fetch(`/api/breach/emailrep?q=${enc}`).then(r => r.json()),
    fetch(`/api/breach/hibp?q=${enc}`).then(r => r.json()),
    fetch(`/api/breach/breachdir?q=${enc}`).then(r => r.json()),
  ]);

  const mx   = mxRes.status  === 'fulfilled' ? mxRes.value  : null;
  const lc   = lcRes.status  === 'fulfilled' ? lcRes.value  : null;
  const er   = erRes.status  === 'fulfilled' ? erRes.value  : null;
  const hibp = hibpRes.status === 'fulfilled' ? hibpRes.value : null;
  const bd   = bdRes.status  === 'fulfilled' ? bdRes.value  : null;

  const domain = q.split('@')[1] || '';
  const lcSources = lc?.success && Array.isArray(lc?.sources) ? lc.sources : [];
  const hibpBreaches = hibp?.found ? (hibp.breaches || []) : [];
  const bdResults = bd?.found && Array.isArray(bd?.result) ? bd.result : [];
  const totalBreaches = lcSources.length + hibpBreaches.length + bdResults.length;

  document.getElementById('type-results-badge').textContent = totalBreaches > 0 ? `${totalBreaches} breach ditemukan` : 'Tidak ada breach';
  document.getElementById('type-results-badge').className = `badge ${totalBreaches > 0 ? 'badge-red' : 'badge-green'}`;

  document.getElementById('type-results-body').innerHTML = `
    <!-- MX Check -->
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:16px;padding-bottom:14px;border-bottom:1px solid var(--border-subtle);">
      <div><div class="stat-label">Domain</div><div class="mono" style="font-size:14px;color:var(--text-primary);margin-top:4px;">${domain}</div></div>
      <div><div class="stat-label">MX Records</div><div class="mono" style="font-size:13px;color:${mx?.valid?'var(--green)':'var(--red)'};margin-top:4px;">${mx?.valid ? (mx.mx?.slice(0,2).join(', ')||'Ada') : 'Tidak ditemukan'}</div></div>
    </div>

    <!-- LeakCheck -->
    <div style="margin-bottom:14px;padding-bottom:14px;border-bottom:1px solid var(--border-subtle);">
      <div class="intel-section-label">↳ LEAKCHECK.IO</div>
      ${lcSources.length > 0
        ? `<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;">
            ${lcSources.map(s=>`<span style="background:rgba(248,113,113,0.15);border:1px solid var(--red);border-radius:4px;padding:3px 8px;font-size:11px;color:var(--red);">${s}</span>`).join('')}
           </div>`
        : lc?.error
          ? `<div style="font-size:12px;color:var(--text-muted);margin-top:6px;">Timeout / tidak tersedia — coba lagi nanti</div>`
          : `<div style="font-size:12px;color:var(--green);margin-top:6px;">✓ Tidak ditemukan di LeakCheck</div>`
      }
    </div>

    <!-- EmailRep -->
    <div style="margin-bottom:14px;padding-bottom:14px;border-bottom:1px solid var(--border-subtle);">
      <div class="intel-section-label">↳ EMAILREP.IO — REPUTASI EMAIL</div>
      ${er && !er.error
        ? `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:8px;">
            <div><div class="stat-label">Reputasi</div><div style="font-size:13px;font-weight:600;color:${er.reputation==='high'?'var(--green)':er.reputation==='low'?'var(--red)':'var(--yellow)'};margin-top:4px;">${er.reputation||'-'}</div></div>
            <div><div class="stat-label">Suspicious</div><div style="font-size:13px;color:${er.suspicious?'var(--red)':'var(--green)'};margin-top:4px;">${er.suspicious?'Ya':'Tidak'}</div></div>
            <div><div class="stat-label">Ada di Breach</div><div style="font-size:13px;color:${er.details?.found_in_breach_db?'var(--red)':'var(--green)'};margin-top:4px;">${er.details?.found_in_breach_db?'Ya':'Tidak'}</div></div>
            <div><div class="stat-label">Credentials Bocor</div><div style="font-size:13px;color:${er.details?.credentials_leaked?'var(--red)':'var(--green)'};margin-top:4px;">${er.details?.credentials_leaked?'Ya':'Tidak'}</div></div>
            <div><div class="stat-label">Aktivitas Malicious</div><div style="font-size:13px;color:${er.details?.malicious_activity?'var(--red)':'var(--green)'};margin-top:4px;">${er.details?.malicious_activity?'Ya':'Tidak'}</div></div>
            <div><div class="stat-label">Email Aktif</div><div style="font-size:13px;color:${er.details?.deliverable?'var(--green)':'var(--red)'};margin-top:4px;">${er.details?.deliverable?'Ya':'Tidak'}</div></div>
           </div>`
        : er?.error === 'no_key'
          ? `<div style="font-size:12px;color:var(--yellow);margin-top:6px;">Butuh API key — <a href="https://emailrep.io/" target="_blank" style="color:var(--accent);">Daftar gratis di emailrep.io ↗</a> lalu set env <code>EMAILREP_KEY</code></div>`
          : `<div style="font-size:12px;color:var(--text-muted);margin-top:6px;">Tidak dapat mengambil data EmailRep</div>`
      }
    </div>

    <!-- HIBP -->
    <div style="margin-bottom:14px;padding-bottom:14px;border-bottom:1px solid var(--border-subtle);">
      <div class="intel-section-label">↳ HAVE I BEEN PWNED</div>
      ${hibpBreaches.length > 0
        ? `<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;">
            ${hibpBreaches.map(b=>`
              <div style="background:rgba(248,113,113,0.1);border:1px solid rgba(248,113,113,0.35);border-radius:4px;padding:6px 10px;font-size:11px;min-width:140px;">
                <div style="color:var(--red);font-weight:600;">${b.name}</div>
                <div style="color:var(--text-muted);font-size:10px;margin-top:2px;">${b.date||''} · ${(b.count||0).toLocaleString()} records</div>
                <div style="color:var(--text-muted);font-size:10px;">${(b.classes||[]).slice(0,3).join(', ')}</div>
              </div>`).join('')}
           </div>`
        : hibp?.error === 'no_key'
          ? `<div style="font-size:12px;color:var(--yellow);margin-top:6px;">Butuh API key ($3.50/bln) — <a href="https://haveibeenpwned.com/API/Key" target="_blank" style="color:var(--accent);">Daftar di HIBP ↗</a> lalu set env <code>HIBP_KEY</code></div>`
          : hibp?.found === false
            ? `<div style="font-size:12px;color:var(--green);margin-top:6px;">✓ Tidak ditemukan di HIBP</div>`
            : `<div style="font-size:12px;color:var(--text-muted);margin-top:6px;">Tidak dapat mengambil data HIBP</div>`
      }
    </div>

    <!-- BreachDirectory -->
    <div>
      <div class="intel-section-label">↳ BREACHDIRECTORY (via RapidAPI)</div>
      ${bdResults.length > 0
        ? `<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;">
            ${bdResults.map(r=>`<span style="background:rgba(248,113,113,0.15);border:1px solid var(--red);border-radius:4px;padding:3px 8px;font-size:11px;color:var(--red);">${r.sources||r}</span>`).join('')}
           </div>`
        : bd?.error === 'no_key'
          ? `<div style="font-size:12px;color:var(--yellow);margin-top:6px;">Butuh RapidAPI key (gratis) — <a href="https://rapidapi.com/rohan-patra/api/breachdirectory" target="_blank" style="color:var(--accent);">Daftar di RapidAPI ↗</a> lalu set env <code>RAPIDAPI_KEY</code></div>`
          : bd?.found === false
            ? `<div style="font-size:12px;color:var(--green);margin-top:6px;">✓ Tidak ditemukan di BreachDirectory</div>`
            : `<div style="font-size:12px;color:var(--text-muted);margin-top:6px;">Tidak dapat mengambil data BreachDirectory</div>`
      }
    </div>`;

  renderIntelMatrix('email', q);

  document.getElementById('search-links').innerHTML = [
    oLink('Have I Been Pwned',  `https://haveibeenpwned.com/account/${enc}`,                        'var(--red)'),
    oLink('DeHashed',           `https://dehashed.com/search?query=${enc}`,                         'var(--red)'),
    oLink('BreachDirectory',    `https://breachdirectory.org/`,                                     'var(--yellow)'),
    oLink('IntelligenceX',      `https://intelx.io/?s=${enc}`,                                     'var(--yellow)'),
    oLink('Google Pastebin',    `https://www.google.com/search?q="${enc}"+site:pastebin.com`,       'var(--accent)'),
    oLink('Hunter.io',          `https://hunter.io/email-verifier/${enc}`,                         'var(--blue)'),
  ].join('');

  renderBreachDB(['email','password','password_hash','username','name']);
}

// ── USERNAME ──────────────────────────────────────────────────────────────────
async function osintUsername(q, enc) {
  document.getElementById('type-results-title').textContent = 'Platform Check';
  document.getElementById('type-results-badge').textContent = 'Mengecek...';
  document.getElementById('type-results-body').innerHTML = '<div class="empty-state">Mengecek username di berbagai platform...</div>';

  try {
    const r = await fetch(`/api/breach/username?q=${enc}`);
    const d = await r.json();
    const found = d.results.filter(p => p.found).length;
    document.getElementById('type-results-badge').textContent = `${found} ditemukan`;
    document.getElementById('type-results-badge').className = `badge ${found > 0 ? 'badge-red' : 'badge-green'}`;
    document.getElementById('type-results-body').innerHTML = d.results.map(p => `
      <div class="platform-row">
        <span style="font-size:13px;color:var(--text-primary);">${p.name}</span>
        ${p.found
          ? `<a href="${p.url}" target="_blank" class="platform-status-found">● DITEMUKAN ↗</a>`
          : `<span class="platform-status-notfound">○ Tidak ada</span>`}
      </div>`).join('');
  } catch {
    document.getElementById('type-results-body').innerHTML = '<div class="empty-state">Gagal cek platform.</div>';
  }

  renderIntelMatrix('username', q);

  document.getElementById('search-links').innerHTML = [
    oLink('GitHub',         `https://github.com/${enc}`,                    'var(--blue)'),
    oLink('Twitter/X',      `https://twitter.com/${enc}`,                   'var(--blue)'),
    oLink('Instagram',      `https://instagram.com/${enc}`,                 'var(--blue)'),
    oLink('TikTok',         `https://tiktok.com/@${enc}`,                   'var(--blue)'),
    oLink('Reddit',         `https://reddit.com/u/${enc}`,                  'var(--blue)'),
    oLink('YouTube',        `https://youtube.com/@${enc}`,                  'var(--blue)'),
    oLink('Twitch',         `https://twitch.tv/${enc}`,                     'var(--blue)'),
    oLink('LinkedIn',       `https://linkedin.com/in/${enc}`,               'var(--blue)'),
    oLink('IntelX',         `https://intelx.io/?s=${enc}`,                  'var(--yellow)'),
    oLink('Sherlock (CLI)', `https://github.com/sherlock-project/sherlock`, 'var(--yellow)'),
  ].join('');

  renderBreachDB(['username','email','name','password_hash']);
}

// ── PLATE ─────────────────────────────────────────────────────────────────────
async function osintPlate(q, enc) {
  initBreachMap();
  clearBreachMap();

  try {
    const r = await fetch(`/api/breach/plate?q=${enc}`);
    const d = await r.json();

    document.getElementById('type-results-title').textContent = 'Analisis Plat Nomor';
    if (d.valid) {
      document.getElementById('type-results-badge').textContent = d.region;
      document.getElementById('type-results-badge').className = 'badge badge-cyan';
      document.getElementById('type-results-body').innerHTML = `
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;">
          <div><div class="stat-label">Plat</div><div class="mono" style="font-size:18px;color:var(--text-primary);margin-top:4px;">${d.plate}</div></div>
          <div><div class="stat-label">Kode Wilayah</div><div style="font-size:18px;color:var(--accent);margin-top:4px;">${d.prefix}</div></div>
          <div><div class="stat-label">Wilayah</div><div style="font-size:14px;color:var(--text-primary);margin-top:4px;">${d.region}</div></div>
        </div>`;
      // Geocode region
      try {
        const gr = await fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(d.region+', Indonesia')}&format=json&limit=1`, { headers:{'User-Agent':'GeoDiag/1.0'} });
        const gd = await gr.json();
        if (gd[0]) {
          addBreachPin(parseFloat(gd[0].lat), parseFloat(gd[0].lon), d.region, '#00e5cc');
          breachMap2.setView([parseFloat(gd[0].lat), parseFloat(gd[0].lon)], 10);
          document.getElementById('breach-pin-count').textContent = '1 titik';
          breachMap2.invalidateSize();
        }
      } catch {}
    } else {
      document.getElementById('type-results-badge').textContent = 'Format Tidak Valid';
      document.getElementById('type-results-badge').className = 'badge badge-red';
      document.getElementById('type-results-body').innerHTML = '<div style="color:var(--red);font-size:13px;">Format plat nomor tidak dikenali. Gunakan format: B 1234 ABC</div>';
    }
  } catch {
    document.getElementById('type-results-body').innerHTML = '<div class="empty-state">Gagal analisis.</div>';
  }

  renderIntelMatrix('plate', q);

  document.getElementById('search-links').innerHTML = [
    oLink('Google Cari Plat', `https://www.google.com/search?q="${enc}"+plat+nomor`,          'var(--accent)'),
    oLink('Cek STNK',         `https://www.google.com/search?q="${enc}"+STNK+pemilik`,        'var(--accent)'),
    oLink('Pastebin Dork',    `https://www.google.com/search?q="${enc}"+site:pastebin.com`,   'var(--yellow)'),
    oLink('Samsat Online',    `https://samsat-pkb2.jakarta.go.id/`,                           'var(--green)'),
    oLink('Tokopedia Dork',   `https://www.google.com/search?q="${enc}"+site:tokopedia.com`,  'var(--blue)'),
  ].join('');

  renderBreachDB(['name','address','nik']);
}
