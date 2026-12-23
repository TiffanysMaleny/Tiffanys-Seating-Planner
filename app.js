/* Tiffany's Maleny – wedding seating planner
   Plain JavaScript, no build step. Two storage modes:
   - DEMO  (no Supabase keys in config.js): everything is kept in this browser's localStorage.
   - LIVE  (Supabase keys set): couples sign in with an emailed link, data is stored in Supabase.
*/
{
const CFG = window.TM_CONFIG || {};
const APP_VERSION = '1.8 (23 Dec 2026)';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = (p = '') => p + Math.random().toString(36).slice(2, 9);
const clone = o => JSON.parse(JSON.stringify(o));
let toastT;
function toast(msg, ms = 2600) { const t = $('#toast'); t.textContent = msg; t.classList.remove('hidden'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.add('hidden'), ms); }
function fmtDate(d) { if (!d) return ''; const [y, m, dd] = d.split('-').map(Number); return new Date(y, m - 1, dd).toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }); }

/* ---------- guest attributes ---------- */
const ROLES = ['MC', 'VIP', 'Mother of the Bride', 'Father of the Bride', 'Mother of the Groom', 'Father of the Groom', 'Best Man', 'Maid of Honour', 'Couple'];
const ROLE_CODE = { 'MC': 'MC', 'VIP': 'VIP', 'Mother of the Bride': 'MOB', 'Father of the Bride': 'FOB', 'Mother of the Groom': 'MOG', 'Father of the Groom': 'FOG', 'Best Man': 'BEST MAN', 'Maid of Honour': 'MOH', 'Couple': 'COUPLE' };
const AGES = ['Adult', 'Adolescent', 'Child', 'Infant'];
const AGE_CODE = { Adult: '', Adolescent: 'ADOL', Child: 'CHILD', Infant: 'INFANT' };
const DIETS = ['Vegetarian', 'Vegan', 'Gluten free', 'Coeliac', 'Dairy free', 'Nut allergy', 'Seafood allergy', 'Halal', 'Kosher', 'Pescatarian'];
const DIET_CODE = { vegetarian: 'VEG', vegan: 'VEGAN', 'gluten free': 'GF', coeliac: 'COELIAC', 'dairy free': 'DF', 'nut allergy': 'NUT', 'seafood allergy': 'SEAFOOD', halal: 'HALAL', kosher: 'KOSHER', pescatarian: 'PESC' };
const hasDiet = g => g.diet && !/^(none|nil|n\/a|no|-)$/i.test(g.diet.trim());
const dietCode = g => hasDiet(g) ? (DIET_CODE[g.diet.trim().toLowerCase()] || g.diet.trim().toUpperCase().slice(0, 9)) : '';
const DIET_COLORS = { 'gluten free': '#f7d84a', 'dairy free': '#5b9bd5', vegetarian: '#8bc34a', vegan: '#2e7d32', coeliac: '#ff9f43', 'nut allergy': '#a569bd', 'seafood allergy': '#26a69a', halal: '#f06292', kosher: '#8d6e63', pescatarian: '#90a4ae' };
const EXTRA_COLORS = ['#ef5350', '#ffcc80', '#80deea', '#f8bbd0', '#c5e1a5', '#b39ddb', '#ffab91', '#bcaaa4', '#81d4fa', '#e6ee9c', '#ce93d8', '#ffe082', '#4db6ac', '#ff8a65', '#9fa8da'];
let customDiets = [];
const dietKey = g => g.diet.trim().toLowerCase();
function refreshDiets(guests) { customDiets = [...new Set(guests.filter(hasDiet).map(dietKey).filter(k => !DIET_COLORS[k]))].sort(); }
function dietColor(g) { if (!hasDiet(g)) return null; const k = dietKey(g); return DIET_COLORS[k] || EXTRA_COLORS[Math.max(0, customDiets.indexOf(k)) % EXTRA_COLORS.length]; }
function inkOn(hex) { const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255; return (0.299 * r + 0.587 * g + 0.114 * b) / 255 < 0.55 ? '#fff' : '#111'; }
function dietList(guests) {
  const m = new Map();
  for (const g of guests.filter(hasDiet)) { const k = dietKey(g); if (!m.has(k)) m.set(k, { label: g.diet.trim(), color: dietColor(g), n: 0 }); m.get(k).n++; }
  const order = Object.keys(DIET_COLORS);
  return [...m.entries()].sort((a, b) => { const ia = order.indexOf(a[0]), ib = order.indexOf(b[0]); return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a[0].localeCompare(b[0]); }).map(e => e[1]);
}
const shortName = g => `${g.first || ''}${g.last ? ' ' + g.last.trim()[0].toUpperCase() + '.' : ''}`.trim();
const fullName = g => `${g.first} ${g.last}`.trim();
const initials = g => ((g.first || ' ')[0] + (g.last || ' ')[0]).toUpperCase().trim();
function guestTags(g) {
  const t = [];
  if (g.role) t.push(['r', g.role]);
  if (hasDiet(g)) t.push(['d', g.diet]);
  if (g.age && g.age !== 'Adult') t.push(['a', g.age]);
  if (g.highchair) t.push(['h', 'Highchair']);
  if (g.wheelchair) t.push(['h', 'Wheelchair – no chair']);
  return t;
}
const tagsHtml = g => `<div class="tags">${guestTags(g).map(([k, v]) => { const c = k === 'd' && dietColor(g); return `<span class="tag ${k}" ${c ? `style="background:${c};color:${inkOn(c)}"` : ''}>${esc(v)}</span>`; }).join('')}</div>`;

/* ---------- storage ---------- */
const LS_KEY = 'tm-seating-demo-v1';
const DemoStore = {
  mode: 'demo', db: null,
  load() {
    if (this.db) return this.db;
    try { this.db = JSON.parse(localStorage.getItem(LS_KEY)); } catch (e) { this.db = null; }
    if (!this.db || !Array.isArray(this.db.events)) this.db = { events: [sampleEvent()], session: null };
    return this.db;
  },
  persist() { try { localStorage.setItem(LS_KEY, JSON.stringify(this.db)); } catch (e) { } },
  async session() { return this.load().session; },
  async signInCouple(email, code) {
    const ev = this.load().events.find(e => e.email.toLowerCase() === email.trim().toLowerCase() && e.code === code.trim().toUpperCase());
    if (!ev) throw new Error('That email and access code don\u2019t match a booking. Check with the Tiffany\u2019s team.');
    this.db.session = { email: ev.email, role: 'couple', eventId: ev.id }; this.persist(); return this.db.session;
  },
  async signInStaff() { this.load().session = { email: 'staff', role: 'staff' }; this.persist(); return this.db.session; },
  async signOut() { this.load().session = null; this.persist(); },
  async listEvents() { return clone(this.load().events); },
  async getEvent(id) { const e = this.load().events.find(e => e.id === id); return e ? clone(e) : null; },
  async createEvent(ev) { ev.id = uid('ev'); ev.code = Math.random().toString(36).slice(2, 8).toUpperCase(); this.load().events.push(clone(ev)); this.persist(); return ev; },
  async updateEvent(ev) { const db = this.load(); const i = db.events.findIndex(e => e.id === ev.id); if (i > -1) db.events[i] = clone(ev); this.persist(); },
  async saveData(id, data) { const e = this.load().events.find(e => e.id === id); if (e) { e.data = clone(data); e.updatedAt = Date.now(); this.persist(); } },
  async deleteEvent(id) { const db = this.load(); db.events = db.events.filter(e => e.id !== id); this.persist(); },
  async invite() { }
};

const SupaStore = {
  mode: 'live', sb: null,
  init() { this.sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, { auth: { flowType: 'implicit', persistSession: true, detectSessionInUrl: true } }); this.sb.auth.onAuthStateChange(ev => { if (ev === 'SIGNED_IN' || ev === 'SIGNED_OUT') { if (/access_token|error_description/.test(location.hash)) history.replaceState(null, '', location.pathname); route(); } }); },
  row2ev: r => ({ id: r.id, coupleNames: r.couple_names, email: r.couple_email, date: r.wedding_date, layoutId: r.layout_id, data: r.data || {}, updatedAt: r.updated_at }),
  async session() {
    const { data: { session } } = await this.sb.auth.getSession();
    if (!session) return null;
    const email = session.user.email;
    const { data: staff } = await this.sb.rpc('is_staff');
    if (staff) return { email, role: 'staff' };
    const { data } = await this.sb.from('events').select('id').limit(1);
    return { email, role: 'couple', eventId: data && data[0] && data[0].id };
  },
  async sendLink(email) {
    const { error } = await this.sb.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: location.href.split('#')[0] } });
    if (error) throw error;
  },
  async signOut() { await this.sb.auth.signOut(); },
  async listEvents() { const { data, error } = await this.sb.from('events').select('*').order('wedding_date'); if (error) throw error; return data.map(this.row2ev); },
  async getEvent(id) { const { data } = await this.sb.from('events').select('*').eq('id', id).maybeSingle(); return data ? this.row2ev(data) : null; },
  async createEvent(ev) {
    const { data, error } = await this.sb.from('events').insert({ couple_names: ev.coupleNames, couple_email: ev.email.trim().toLowerCase(), wedding_date: ev.date || null, layout_id: ev.layoutId, data: ev.data }).select().single();
    if (error) throw error; return this.row2ev(data);
  },
  async updateEvent(ev) {
    const { error } = await this.sb.from('events').update({ couple_names: ev.coupleNames, couple_email: ev.email.trim().toLowerCase(), wedding_date: ev.date || null, layout_id: ev.layoutId, data: ev.data }).eq('id', ev.id);
    if (error) throw error;
  },
  async saveData(id, data) { const { error } = await this.sb.from('events').update({ data }).eq('id', id); if (error) throw error; },
  async deleteEvent(id) { const { error } = await this.sb.from('events').delete().eq('id', id); if (error) throw error; },
  async invite(ev) { await this.sendLink(ev.email); }
};
const LIVE = !!(CFG.supabaseUrl && CFG.supabaseAnonKey && window.supabase);
const store = LIVE ? SupaStore : DemoStore;
if (LIVE) store.init();

/* ---------- app state ---------- */
const S = { layouts: [], byId: {}, session: null, ev: null, view: 'chart', zoom: 1, showNames: true, showMarks: true, filter: 'all', q: '', sel: null, hist: [], newOpen: false, pick: null };
const emptyData = () => ({ removed: [], added: [], names: {}, guests: [], seats: {}, seatCount: {} });

/* ---------- layout geometry ---------- */
function prepLayout(L) {
  const guestT = L.tables.filter(t => t.type !== 'bridal').slice().sort((a, b) => (Math.round(a.y / 70) - Math.round(b.y / 70)) || (a.x - b.x));
  guestT.forEach((t, i) => t.defName = 'Table ' + (i + 1));
  L.tables.forEach(t => { if (t.type === 'bridal') t.defName = 'Bridal table'; });
  L.baseGuestSeats = guestT.reduce((s, t) => s + t.seats, 0);
  const seen = {}; L.templates = [];
  guestT.forEach(t => {
    const k = t.type === 'round' ? 'round' : `long-${t.w > t.h ? 'h' : 'v'}-${t.seats}`;
    if (seen[k]) return; seen[k] = 1;
    L.templates.push({ key: k, type: t.type, w: t.w, h: t.h, seats: t.seats, sides: t.sides && clone(t.sides), double: t.double,
      label: t.type === 'round' ? 'Round · 10' : `Long · ${Object.values(t.sides).join('/')}` });
  });
}
function tablesOf(ev) {
  const L = S.byId[ev.layoutId]; const d = ev.data;
  const base = L.tables.filter(t => !d.removed.includes(t.id)).map(t => ({ ...t }));
  const all = base.concat(d.added.map(t => ({ ...t, added: true })));
  all.forEach(t => {
    t.name = d.names[t.id] || t.defName || 'Table';
    t.baseSeats = t.seats;
    const n = (d.seatCount || {})[t.id];
    if (n && n < t.seats) {
      if (t.type === 'long') t.sides = reduceSides(t.sides, n);
      t.seats = n;
    }
  });
  return all;
}
function reduceSides(sides, n) {
  const o = { ...sides }; let tot = Object.values(o).reduce((a, b) => a + b, 0);
  while (tot > n) { const k = Object.keys(o).reduce((a, b) => (o[b] >= o[a] ? b : a)); o[k]--; tot--; }
  return o;
}
function setSeatCount(tid, n) {
  change(d => {
    d.seatCount = d.seatCount || {};
    const oldT = tablesOf(S.ev).find(t => t.id === tid), old = seatsFor(oldT);
    const occ = old.map(p => [p, d.seats[`${tid}:${p.i}`]]).filter(x => x[1]);
    if (n >= oldT.baseSeats) delete d.seatCount[tid]; else d.seatCount[tid] = n;
    const neu = seatsFor(tablesOf(S.ev).find(t => t.id === tid)), taken = {};
    clearTableSeats(d, tid);
    const left = [];
    for (const [p, g] of occ) { const q = neu.find(q => q.side === p.side && q.k === p.k && !taken[q.i]); if (q) { taken[q.i] = 1; d.seats[`${tid}:${q.i}`] = g; } else left.push([p, g]); }
    for (const [p, g] of left) { const q = neu.find(q => q.side === p.side && !taken[q.i]) || neu.find(q => !taken[q.i]); taken[q.i] = 1; d.seats[`${tid}:${q.i}`] = g; }
  });
}
const SR = 12;
function freeSpace(t, side, others) {
  let d = 30;
  for (const o of others || []) {
    if (o.id === t.id) continue;
    const ox = Math.min(t.x + t.w, o.x + o.w) - Math.max(t.x, o.x), oy = Math.min(t.y + t.h, o.y + o.h) - Math.max(t.y, o.y);
    if ((side === 'top' || side === 'bottom') && ox > 5) { const g = side === 'top' ? t.y - (o.y + o.h) : o.y - (t.y + t.h); if (g >= -1) d = Math.min(d, g); }
    if ((side === 'left' || side === 'right') && oy > 5) { const g = side === 'left' ? t.x - (o.x + o.w) : o.x - (t.x + t.w); if (g >= -1) d = Math.min(d, g); }
  }
  return Math.max(d, 8);
}
function seatsFor(t, others) {
  const out = [];
  if (t.type === 'round') {
    const cx = t.x + t.w / 2, cy = t.y + t.h / 2, R0 = t.w / 2, n = t.seats;
    const r0 = Math.min(SR, Math.PI * (R0 + 6) / n * .92), rounds = (others || []).filter(o => o.id !== t.id && o.type === 'round');
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + 2 * Math.PI * i / n, c = Math.cos(a), sn = Math.sin(a);
      let r = r0;
      const px = cx + (R0 + r0 * .45) * c, py = cy + (R0 + r0 * .45) * sn;
      for (const o of rounds) { const dd = Math.hypot(o.x + o.w / 2 - px, o.y + o.h / 2 - py); r = Math.min(r, (dd - o.w / 2) / 2.3); }
      r = Math.max(7, r); const R = R0 + r * .45;
      out.push({ i, side: 'round', k: i, r, x: cx + R * c, y: cy + R * sn });
    }
    return out;
  }
  const sides = t.type === 'bridal' ? { [t.side]: t.seats } : t.sides;
  let i = 0;
  for (const side of ['top', 'bottom', 'left', 'right']) {
    const n = sides[side]; if (!n) continue;
    const horiz = side === 'top' || side === 'bottom', step = (horiz ? t.w : t.h) / n;
    const d = t.type === 'bridal' ? 24 : freeSpace(t, side, others);
    const r = Math.max(5, Math.min(SR, step * .48, d / 2.1));
    const o = Math.max(-r * .3, Math.min(r * .8, d / 2 - r));
    for (let k = 0; k < n; k++) {
      const along = (horiz ? t.x : t.y) + step * (k + .5);
      const x = horiz ? along : side === 'left' ? t.x - o : t.x + t.w + o;
      const y = horiz ? (side === 'top' ? t.y - o : t.y + t.h + o) : along;
      out.push({ i: i++, side, k, r, x, y });
    }
  }
  return out;
}
const seatKey = (t, s) => `${t.id}:${s.i}`;
function seatLabel(ev, key) {
  if (!key) return 'Not seated';
  const [tid, i] = key.split(':'); const t = tablesOf(ev).find(t => t.id === tid);
  return t ? `${t.name} · seat ${+i + 1}` : 'Not seated';
}
function seatIndex(ev) { const m = {}; for (const [k, g] of Object.entries(ev.data.seats)) m[g] = k; return m; }

/* ---------- routing ---------- */
async function route() {
  closePop();
  try { S.session = await store.session(); } catch (e) { S.session = null; }
  const h = location.hash.slice(1);
  $('#signOut').classList.toggle('hidden', !S.session);
  $('#who').textContent = S.session ? (S.session.role === 'staff' ? 'Venue staff' : S.session.email) : '';
  if (!S.session) return viewLogin();
  if (S.session.role === 'staff') {
    if (h.startsWith('plan-')) return openPlanner(h.slice(5));
    return viewStaff();
  }
  if (!S.session.eventId) return viewMessage('We couldn\u2019t find a wedding for this email', 'Please contact the Tiffany\u2019s team so we can link your booking.');
  return openPlanner(S.session.eventId);
}
function setTop(title, sub) { $('#topEv').innerHTML = `<b>${esc(title)}</b><span>${esc(sub)}</span>`; }
function viewMessage(t, p) { setTop('Seating planner', ''); $('#view').innerHTML = `<div class="dash"><h1>${esc(t)}</h1><p class="muted">${esc(p)}</p></div>`; }

/* ---------- login ---------- */
function viewLogin(tab = 'couple', sent = false) {
  setTop('Seating planner', 'Plan who sits where at your reception');
  const demo = store.mode === 'demo';
  $('#view').innerHTML = `<div class="login">
    <div class="art"><img src="login-photo.jpg" alt="Guests at a long table under fairy lights at Tiffany's Maleny"><h1>Your reception, table by table.</h1><p>Your floor plan is already set up from your planning meeting. Add your guests, then place each one at their table.</p></div>
    <form id="loginForm" novalidate>
      <h2>Sign in</h2><p class="muted">Use the email you gave us at your planning meeting.</p>
      <div class="tabs"><button type="button" data-tab="couple" class="${tab === 'couple' ? 'on' : ''}">Couples</button><button type="button" data-tab="staff" class="${tab === 'staff' ? 'on' : ''}">Tiffany's staff</button></div>
      ${tab === 'couple' ? `
        <div class="field"><label for="lgEmail">Email</label><input id="lgEmail" type="email" autocomplete="email" required></div>
        ${demo ? `<div class="field"><label for="lgCode">Access code</label><input id="lgCode" type="text" autocomplete="off" style="text-transform:uppercase"></div>` : ''}
        <button class="btn" style="width:100%">${demo ? 'Open my seating plan' : 'Email me a sign-in link'}</button>
        ${sent ? `<p class="demo">Check your inbox – we\u2019ve sent you a sign-in link.</p>` : ''}
        ${demo ? `<p class="demo"><b>Demo mode.</b> Sample couple: <b>kelly@example.com</b>, code <b>TIFF26</b>. In the live version couples get a one-tap sign-in link by email instead of a code.</p>` : ''}`
      : `${demo ? `<p>Open the venue dashboard to set up couples, choose their floor plan and send their invitation.</p><button class="btn" style="width:100%">Open venue dashboard</button><p class="demo"><b>Demo mode.</b> In the live version staff sign in with their own email link too, and only emails on your staff list get the dashboard.</p>`
          : `<div class="field"><label for="lgEmail">Staff email</label><input id="lgEmail" type="email" autocomplete="email"></div><button class="btn" style="width:100%">Email me a sign-in link</button>${sent ? `<p class="demo">Check your inbox for the sign-in link.</p>` : ''}`}`}
    </form></div>`;
  $$('.tabs button').forEach(b => b.onclick = () => viewLogin(b.dataset.tab));
  $('#loginForm').onsubmit = async e => {
    e.preventDefault();
    try {
      if (demo && tab === 'staff') { await store.signInStaff(); location.hash = 'staff'; return route(); }
      const email = $('#lgEmail').value;
      if (!/^\S+@\S+\.\S+$/.test(email)) return toast('Please enter your email address');
      if (demo) { await store.signInCouple(email, $('#lgCode').value); location.hash = 'plan'; return route(); }
      await store.sendLink(email); viewLogin(tab, true);
    } catch (err) { toast(err.message || 'Sign-in failed', 4500); }
  };
}

/* ---------- staff dashboard ---------- */
async function viewStaff() {
  setTop('Venue dashboard', store.mode === 'demo' ? 'Demo mode – data is kept in this browser only' : 'Couples and their floor plans');
  let evs = [];
  try { evs = await store.listEvents(); } catch (e) { toast(e.message); }
  const np = S.newOpen;
  $('#view').innerHTML = `<div class="dash">
    <div class="head"><div><h1>Couples</h1><p class="muted" style="margin:4px 0 0">Set each couple up after their planning meeting. They only ever see their own floor plan.</p></div>
      <button class="btn" id="newBtn">${np ? 'Close' : 'New couple'}</button></div>
    ${np ? newCoupleForm() : ''}
    <div class="couples">${evs.length ? evs.map(coupleRow).join('') : '<p class="muted" style="padding:20px 0">No couples yet.</p>'}</div>
  </div>`;
  $('#newBtn').onclick = () => { S.newOpen = !S.newOpen; S.pick = null; viewStaff(); };
  if (np) bindNewCouple();
  $$('[data-open]').forEach(b => b.onclick = () => { location.hash = 'plan-' + b.dataset.open; });
  $$('[data-del]').forEach(b => b.onclick = () => {
    const ev = evs.find(e => e.id === b.dataset.del);
    confirmBox('Delete this couple?', `${ev.coupleNames} and their whole guest list will be deleted. This can\u2019t be undone.`, 'Delete', async () => { await store.deleteEvent(ev.id); viewStaff(); });
  });
  $$('[data-inv]').forEach(b => b.onclick = () => showInvite(evs.find(e => e.id === b.dataset.inv)));
  $$('[data-lay]').forEach(b => b.onclick = () => changeLayout(evs.find(e => e.id === b.dataset.lay)));
}
function coupleRow(ev) {
  const L = S.byId[ev.layoutId]; const d = ev.data || emptyData();
  const n = (d.guests || []).length, seated = Object.keys(d.seats || {}).length;
  return `<div class="crow"><div><b>${esc(ev.coupleNames)}</b><div class="muted" style="font-size:13px">${esc(ev.email)}</div></div>
    <div style="font-size:13px">${esc(fmtDate(ev.date)) || '<span class="muted">No date</span>'}</div>
    <div style="font-size:13px">${L ? `<b style="font-family:var(--sans);font-size:13px">${esc(L.section)}</b><br>${esc(L.style)} · max ${L.maxGuests}${L.plusBridal ? ' + bridal' : ''} <span class="muted">(PDF p.${L.page})</span>` : 'Unknown layout'}</div>
    <div style="font-size:13px">${seated}/${n} seated<div class="bar"><i style="width:${n ? Math.round(seated / n * 100) : 0}%"></i></div></div>
    <div class="acts"><button class="btn small" data-open="${esc(ev.id)}">Open planner</button><button class="btn ghost small" data-lay="${esc(ev.id)}">Change layout</button><button class="btn ghost small" data-inv="${esc(ev.id)}">${store.mode === 'demo' ? 'Access code' : 'Resend invite'}</button><button class="btn danger small" data-del="${esc(ev.id)}">Delete</button></div></div>`;
}
function newCoupleForm() {
  return `<div class="panel"><h2 style="font-size:28px;margin-bottom:14px">New couple</h2>
    <div class="grid2">
      <div><label for="ncNames">Couple names</label><input id="ncNames" type="text" placeholder="e.g. Kelly &amp; Sam"></div>
      <div><label for="ncEmail">Email for sign-in</label><input id="ncEmail" type="email"></div>
      <div><label for="ncDate">Wedding date</label><input id="ncDate" type="date"></div>
    </div>
    <h3 style="font-size:22px;margin:22px 0 4px">Floor plan</h3><p class="muted" style="margin:0 0 10px;font-size:13px">Filter by guest numbers and style, then pick the layout you agreed at the planning meeting.</p>
    <div id="pickWrap"></div>
    <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:18px"><button class="btn" id="ncCreate">${store.mode === 'demo' ? 'Create couple' : 'Create couple & email invite'}</button></div></div>`;
}
function bindNewCouple() {
  renderPicker($('#pickWrap'), S.pick, id => { S.pick = id; });
  $('#ncCreate').onclick = async () => {
    const names = $('#ncNames').value.trim(), email = $('#ncEmail').value.trim(), date = $('#ncDate').value;
    if (!names || !/^\S+@\S+\.\S+$/.test(email)) return toast('Add the couple\u2019s names and a valid email');
    if (!S.pick) return toast('Choose a floor plan');
    try {
      const ev = await store.createEvent({ coupleNames: names, email, date, layoutId: S.pick, data: emptyData() });
      await store.invite(ev);
      S.newOpen = false; S.pick = null; await viewStaff(); showInvite(ev);
    } catch (e) { toast(e.message || 'Could not create couple', 4500); }
  };
}
const pf = { section: '', style: '', guests: '' };
function renderPicker(wrap, selected, onPick) {
  const secs = [...new Set(S.layouts.map(l => l.section))], styles = [...new Set(S.layouts.map(l => l.style))];
  wrap.innerHTML = `<div class="filters">
      <div><label for="pfG">Guest numbers</label><input id="pfG" type="number" min="1" inputmode="numeric" value="${esc(pf.guests)}" placeholder="e.g. 85"></div>
      <div><label for="pfS">Bridal table position</label><select id="pfS"><option value="">All</option>${secs.map(s => `<option ${pf.section === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></div>
      <div><label for="pfT">Table style</label><select id="pfT"><option value="">All</option>${styles.map(s => `<option ${pf.style === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></div>
      <div class="muted" style="font-size:13px" id="pfCount"></div></div><div class="picker" id="pickGrid"></div>`;
  const draw = () => {
    const g = +pf.guests || 0;
    let list = S.layouts.filter(l => (!pf.section || l.section === pf.section) && (!pf.style || l.style === pf.style));
    list = list.map(l => ({ l, fits: !g || l.maxGuests >= g })).sort((a, b) => (b.fits - a.fits) || (g ? a.l.maxGuests - b.l.maxGuests : a.l.page - b.l.page));
    $('#pfCount', wrap).textContent = `${list.filter(x => x.fits).length} layout${list.length === 1 ? '' : 's'} fit`;
    $('#pickGrid', wrap).innerHTML = list.map(({ l, fits }) => `<button type="button" class="lay ${l.id === selected ? 'on' : ''}" data-l="${l.id}" style="${fits ? '' : 'opacity:.4'}">
      <img src="plans/${l.id}-thumb.jpg" data-alt="${l.id}-thumb.jpg" alt="Floor plan, PDF page ${l.page}" loading="lazy"><div><b>Max ${l.maxGuests}${l.plusBridal ? ' + bridal' : ''}</b>${esc(l.section)}<br>${esc(l.style)} · ${l.tables.filter(t => t.type !== 'bridal').length} tables <span class="muted">· PDF p.${l.page}</span></div></button>`).join('');
    $$('.lay img', wrap).forEach(im => imgFallback(im, () => { im.replaceWith(Object.assign(document.createElement('div'), { className: 'nothumb', textContent: `Picture missing: plans/${im.dataset.alt}` })); }));
    $$('.lay', wrap).forEach(b => b.onclick = () => { selected = b.dataset.l; onPick(selected); $$('.lay', wrap).forEach(x => x.classList.toggle('on', x === b)); });
  };
  $('#pfG', wrap).oninput = e => { pf.guests = e.target.value; draw(); };
  $('#pfS', wrap).onchange = e => { pf.section = e.target.value; draw(); };
  $('#pfT', wrap).onchange = e => { pf.style = e.target.value; draw(); };
  draw();
}
function showInvite(ev) {
  const demo = store.mode === 'demo';
  const url = location.href.split('#')[0];
  openModal(`<h2>${esc(ev.coupleNames)} are set up</h2>
    ${demo ? `<p>Share these details with the couple:</p><p style="font-size:17px;line-height:1.8">Email: <b>${esc(ev.email)}</b><br>Access code: <b style="letter-spacing:.1em">${esc(ev.code)}</b></p><p class="muted" style="font-size:13px">Demo mode: in the live version the couple is emailed a one-tap sign-in link instead of a code.</p>`
      : `<p>We\u2019ve emailed a sign-in link to <b>${esc(ev.email)}</b>. They can also sign in any time at:</p><p><b>${esc(url)}</b></p>`}
    <div class="acts"><button class="btn ghost" id="mCopy">Copy message</button><button class="btn" data-close>Done</button></div>`);
  $('#mCopy').onclick = async () => {
    const msg = `Hi ${ev.coupleNames},\n\nYour Tiffany's Maleny seating planner is ready, with the floor plan from your planning meeting already loaded.\n\nSign in at ${url}\nwith ${ev.email}${demo ? `\nAccess code: ${ev.code}` : ' – we\u2019ll email you a sign-in link.'}\n\nYou can upload your guest list from Excel and drag each guest to their seat.`;
    try { await navigator.clipboard.writeText(msg); toast('Message copied'); } catch (e) { toast('Copy isn\u2019t available here'); }
  };
}
function changeLayout(ev) {
  let pick = ev.layoutId;
  openModal(`<h2>Change floor plan</h2><p class="muted">The guest list is kept. Seat allocations and table changes are cleared because the tables are different.</p><div id="clPick"></div>
    <div class="acts"><button class="btn ghost" data-close>Cancel</button><button class="btn" id="clSave">Use this floor plan</button></div>`, true);
  renderPicker($('#clPick'), pick, id => pick = id);
  $('#clSave').onclick = async () => {
    if (pick === ev.layoutId) return closeModal();
    ev.layoutId = pick; ev.data = { ...emptyData(), guests: ev.data.guests || [] };
    await store.updateEvent(ev); closeModal(); toast('Floor plan changed'); viewStaff();
  };
}

/* ---------- planner ---------- */
async function openPlanner(id) {
  const ev = await store.getEvent(id);
  if (!ev) return viewMessage('Wedding not found', 'It may have been deleted.');
  ev.data = Object.assign(emptyData(), ev.data || {});
  if (!S.byId[ev.layoutId]) return viewMessage('Floor plan missing', 'This couple\u2019s floor plan isn\u2019t in the app any more. Please choose a new one from the dashboard.');
  if (!S.ev || S.ev.id !== ev.id) { S.hist = []; S.sel = null; }
  S.ev = ev;
  const L = S.byId[ev.layoutId];
  setTop(ev.coupleNames, `${fmtDate(ev.date)}${ev.date ? ' · ' : ''}${L.section} · max ${L.maxGuests}${L.plusBridal ? ' + bridal' : ''}`);
  $('#view').innerHTML = `<div class="planner" id="planner">
    <aside class="side" id="side">
      ${S.session.role === 'staff' ? `<section style="padding:8px 16px"><a href="#staff" style="color:inherit;font-size:13px">\u2190 Back to all couples</a></section>` : ''}
      <section><h3>Tables</h3><div class="addt" id="addT"></div><div id="removedT" style="font-size:13px;margin-top:8px"></div></section>
      <section><div class="gh"><h3>Guests</h3><div class="seg"><button data-f="all">All</button>|<button data-f="unseated">Unseated</button></div></div>
        <div class="gbtns"><button class="btn wide" id="addG">Add guest</button>
          <button class="btn ghost" id="upX">Upload Excel</button><a class="btn ghost" href="guest-template.xlsx" download="Tiffanys Maleny guest list template.xlsx">Excel template</a></div>
        <input type="file" id="fileX" accept=".xlsx,.xls,.csv" class="hidden">
        <input type="search" id="gq" placeholder="Search guests" style="margin-top:10px" value="${esc(S.q)}"></section>
      <div class="glist" id="glist"></div>
    </aside>
    <div class="main" id="mainP">
      <div class="tool">
        <div class="seg2"><button data-v="chart">Chart</button><button data-v="list">List</button></div>
        <div class="seg2"><button id="zOut" aria-label="Zoom out">\u2212</button><button id="zFit">Fit</button><button id="zIn" aria-label="Zoom in">+</button></div>
        <label class="chk" style="margin:0;font-size:13px"><input type="checkbox" id="names" ${S.showNames ? 'checked' : ''}> Names</label>
        <label class="chk" style="margin:0;font-size:13px"><input type="checkbox" id="marks" ${S.showMarks ? 'checked' : ''}> Room labels</label>
        <button class="btn ghost small" id="undo">Undo</button>
        <button class="btn small" id="print">Print / PDF</button>
        <div class="stats" id="stats"></div>
      </div>
      <div class="canvas" id="canvas"></div>
      <div class="listv hidden" id="listv"></div>
      <div class="legend noprint"><span>Drag guests onto seats \u00b7 tap a guest, then a seat \u00b7 tap a table or an empty seat to change places, rename or remove the table</span><span style="margin-left:auto">Version ${APP_VERSION}</span></div>
      <div class="notes" id="lnotes">${L.notes.length ? '<b>Floor plan notes:</b> ' + L.notes.map(esc).join(' \u00b7 ') : ''}</div>
    </div></div>`;
  bindPlanner();
  renderAll();
}
function renderAll() { renderTablesSide(); renderGuests(); renderStats(); renderChart(); renderList(); syncTool(); }
function syncTool() {
  $$('[data-v]').forEach(b => b.classList.toggle('on', b.dataset.v === S.view));
  $$('[data-f]').forEach(b => b.classList.toggle('on', b.dataset.f === S.filter));
  $('#canvas').classList.toggle('hidden', S.view !== 'chart');
  $('#listv').classList.toggle('hidden', S.view !== 'list');
  $('#undo').disabled = !S.hist.length;
}
function renderTablesSide() {
  const ev = S.ev, L = S.byId[ev.layoutId];
  $('#addT').innerHTML = L.templates.map(t => `<button data-add="${t.key}" title="Add a ${esc(t.label)} table">${tplIcon(t)}<span>+ ${esc(t.label)}</span></button>`).join('');
  const rem = L.tables.filter(t => ev.data.removed.includes(t.id));
  $('#removedT').innerHTML = rem.length ? `<span class="muted">Removed:</span> ${rem.map(t => `<button class="btn ghost small" data-restore="${t.id}" style="margin:3px 3px 0 0">Restore ${esc(ev.data.names[t.id] || t.defName)}</button>`).join('')}` : '';
}
function tplIcon(t) {
  if (t.type === 'round') return `<svg viewBox="0 0 40 26"><circle cx="20" cy="13" r="8" fill="none" stroke="#111"/>${[...Array(10)].map((_, i) => { const a = i / 10 * 6.283; return `<circle cx="${20 + 11.5 * Math.cos(a)}" cy="${13 + 11.5 * Math.sin(a)}" r="1.6" fill="#111"/>`; }).join('')}</svg>`;
  const v = t.h > t.w;
  return v ? `<svg viewBox="0 0 40 26"><rect x="16" y="2" width="8" height="22" fill="none" stroke="#111"/>${[...Array(5)].map((_, i) => `<circle cx="13" cy="${4.5 + i * 4.3}" r="1.4"/><circle cx="27" cy="${4.5 + i * 4.3}" r="1.4"/>`).join('')}</svg>`
    : `<svg viewBox="0 0 40 26"><rect x="3" y="9" width="34" height="8" fill="none" stroke="#111"/>${[...Array(6)].map((_, i) => `<circle cx="${6 + i * 5.6}" cy="6" r="1.4"/><circle cx="${6 + i * 5.6}" cy="20" r="1.4"/>`).join('')}</svg>`;
}
function renderGuests() {
  const ev = S.ev, si = seatIndex(ev), q = S.q.trim().toLowerCase();
  let gs = ev.data.guests.slice().sort((a, b) => (a.last || '').localeCompare(b.last || '') || (a.first || '').localeCompare(b.first || ''));
  if (S.filter === 'unseated') gs = gs.filter(g => !si[g.id]);
  if (q) gs = gs.filter(g => (fullName(g) + ' ' + (g.diet || '') + ' ' + (g.role || '')).toLowerCase().includes(q));
  const el = $('#glist'), top = el.scrollTop;
  el.innerHTML = gs.length ? gs.map(g => `<div class="guest ${S.sel === g.id ? 'sel' : ''}" data-g="${g.id}" data-row="1">
      <div class="av ${si[g.id] ? '' : 'empty'} ${g.role ? 'r' : ''}">${esc(initials(g))}</div>
      <div class="nm">${esc(fullName(g))}<small>${esc(seatLabel(ev, si[g.id]))}</small>${tagsHtml(g)}</div></div>`).join('')
    : `<div class="empty-note">${ev.data.guests.length ? (q ? 'No guests match your search.' : 'Everyone has a seat.') : '<b>No guests yet</b><br>Upload your Excel guest list, or add guests one at a time.'}</div>`;
  el.scrollTop = top;
}
function renderStats() {
  const ev = S.ev, L = S.byId[ev.layoutId], ts = tablesOf(ev);
  const gSeats = ts.filter(t => t.type !== 'bridal').reduce((s, t) => s + t.seats, 0), bSeats = ts.filter(t => t.type === 'bridal').reduce((s, t) => s + t.seats, 0);
  const n = ev.data.guests.length, seated = Object.keys(ev.data.seats).length;
  const over = gSeats > Math.max(L.maxGuests, L.baseGuestSeats);
  $('#stats').innerHTML = `<span><b>${seated}</b>/${n} seated</span><span><b>${gSeats + bSeats}</b> seats${bSeats ? ` (bridal ${bSeats})` : ''}</span>
    <span class="${n > gSeats + bSeats ? 'warn' : ''}">Layout max <b>${L.maxGuests}</b>${L.plusBridal ? ' + bridal' : ''}</span>${over ? '<span class="warn">Over the layout maximum</span>' : ''}`;
}
function renderChart() {
  const ev = S.ev, L = S.byId[ev.layoutId], cv = $('#canvas');
  const sl = cv.scrollLeft, st = cv.scrollTop;
  const all = ev.data.guests;
  refreshDiets(all);
  const guests = Object.fromEntries(all.map(g => [g.id, g]));
  const key = keySvg(all), HEAD = 46, VBH = HEAD + 540 + key.h;
  const fitW = Math.max(320, Math.min((cv.clientWidth || 900) - 32, ((cv.clientHeight || 700) - 32) * 720 / VBH)), w = Math.round(fitW * S.zoom);
  const ts = tablesOf(ev);
  let s = `${S.sel ? `<div class="tapbar"><span>Tap a seat for <b>${esc(fullName(guests[S.sel] || {}))}</b></span><button id="tapX">Cancel</button></div>` : ''}
    <svg id="plan" viewBox="0 0 720 ${VBH}" width="${w}" height="${Math.round(w * VBH / 720)}" xmlns="http://www.w3.org/2000/svg" font-family="Jost,sans-serif">
    <rect width="720" height="${VBH}" fill="#fff"/>${headSvg(ev, all)}
    <g id="planG" transform="translate(0 ${HEAD})">
    <image id="planImg" href="plans/${L.id}.jpg" data-alt="${L.id}.jpg" x="0" y="0" width="720" height="540" preserveAspectRatio="none"/>
    <g id="planMissing" class="hidden"><rect x="0" y="0" width="720" height="540" fill="#f6f5f2"/><text x="360" y="262" text-anchor="middle" font-size="12" fill="#a33">Floor plan picture not found: plans/${esc(L.id)}.jpg</text><text x="360" y="280" text-anchor="middle" font-size="8.5" fill="#666">Check the plans folder was uploaded to the website as a folder named "plans".</text></g>`;
  if (S.showMarks) s += markersSvg(L);
  for (const t of ts) s += tableSvg(t, ev, guests, ts);
  s += `</g><g transform="translate(0 ${HEAD + 540})">${key.svg}</g></svg>`;
  cv.innerHTML = s;
  cv.scrollLeft = sl; cv.scrollTop = st;
  imgFallback($('#planImg'), () => $('#planMissing').classList.remove('hidden'));
  const x = $('#tapX'); if (x) x.onclick = () => { S.sel = null; renderGuests(); renderChart(); };
}
function headSvg(ev, all) {
  const c = a => all.filter(g => (g.age || 'Adult') === a).length, nd = all.filter(hasDiet).length;
  const parts = [[c('Adult'), 'adult'], [c('Adolescent'), 'adolescent'], [c('Child'), 'child', 'children'], [c('Infant'), 'infant']].filter(p => p[0]).map(([n, a, pl]) => `${n} ${n === 1 ? a : pl || a + 's'}`);
  const L = S.byId[ev.layoutId];
  return `<image href="logo.png" x="8" y="6" width="100" height="34.3"/><line x1="116" y1="8" x2="116" y2="38" stroke="#ccc" stroke-width=".7"/>
    <text x="124" y="20" font-family="'Cormorant Garamond',Georgia,serif" font-size="17" font-weight="600" fill="#111">${esc(ev.coupleNames)}</text>
    <text x="124" y="35" font-size="8.5" fill="#444">${esc(fmtDate(ev.date))}${ev.date ? '  \u00b7  ' : ''}${esc(L.section)} \u00b7 ${esc(L.style)} \u00b7 max ${L.maxGuests}${L.plusBridal ? ' + bridal' : ''}</text>
    <text x="710" y="19" text-anchor="end" font-size="9.5" font-weight="600" fill="#111">${esc(parts.join('  \u00b7  ') || 'No guests yet')}</text>
    <text x="710" y="34" text-anchor="end" font-size="8.5" fill="#444">${all.length} guests \u00b7 ${Object.keys(ev.data.seats).length} seated \u00b7 ${nd} special dietary requirement${nd === 1 ? '' : 's'}</text>`;
}
function badge(x, y, r, fill, txt, ink = '#fff') {
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="#fff" stroke-width=".6"/><text x="${x}" y="${y + r * .38}" text-anchor="middle" font-size="${r * (txt.length > 1 ? .95 : 1.15)}" font-weight="700" fill="${ink}">${txt}</text>`;
}
const AGE_BADGE = { Adolescent: ['#00acc1', 'A'], Child: ['#7e57c2', 'C'], Infant: ['#ec407a', 'I'] };
function keySvg(all) {
  const items = [];
  for (const d of dietList(all)) items.push({ w: 0, label: `${d.label} (${d.n})`, icon: (x, y) => `<circle cx="${x}" cy="${y}" r="5.5" fill="${d.color}" stroke="#333" stroke-width=".6"/>` });
  const mcs = all.filter(g => g.role === 'MC').map(shortName);
  const marks = [
    { label: mcs.length ? `MC: ${mcs.join(', ')}` : 'MC', icon: (x, y) => `<circle cx="${x}" cy="${y}" r="5.5" fill="#fff" stroke="#d32f2f" stroke-width="2"/>` },
    { label: 'Family role / VIP', icon: (x, y) => `<circle cx="${x}" cy="${y}" r="5.5" fill="#fff" stroke="#b8860b" stroke-width="1.8"/>` },
    ...Object.entries(AGE_BADGE).map(([a, [c, t]]) => ({ label: a, icon: (x, y) => badge(x, y, 4, c, t) })),
    { label: 'Highchair', icon: (x, y) => badge(x, y, 4, '#555', 'HC') },
    { label: 'Wheelchair (no chair)', icon: (x, y) => `<rect x="${x - 5.5}" y="${y - 5.5}" width="11" height="11" rx="2" fill="#fff" stroke="#333" stroke-width=".7"/>` }];
  const fs = 7.5, rows = [];
  const flow = (list, x0) => { let x = x0, y = rows.length ? rows[rows.length - 1] : 0; const out = []; for (const it of list) { const w = 16 + it.label.length * fs * .55 + 12; if (x + w > 712) { x = x0; y += 15; } out.push([it, x, y]); x += w; } rows.push(y); return out; };
  let svg = `<rect x="0" y="0" width="720" height="1" fill="#ddd"/><text x="10" y="16" font-size="8" font-weight="700" fill="#111">DIETARY KEY</text>`;
  const dItems = items.length ? flow(items, 80) : [];
  if (!items.length) svg += `<text x="80" y="16" font-size="${fs}" fill="#777">No special dietary requirements yet</text>`;
  const top2 = (dItems.length ? Math.max(...dItems.map(d => d[2])) : 0) + 17;
  rows.push(top2);
  svg += `<text x="10" y="${top2 + 16}" font-size="8" font-weight="700" fill="#111">SEAT MARKERS</text>`;
  const mItems = flow(marks, 80);
  for (const [it, x, y] of dItems.concat(mItems)) svg += it.icon(x + 6, y + 13.5) + `<text x="${x + 15}" y="${y + 16}" font-size="${fs}" fill="#111">${esc(it.label)}</text>`;
  const h = Math.max(...mItems.map(m => m[2])) + 26;
  return { svg, h };
}
function markersSvg(L) {
  const st = { zone: ['#111', '#fff', '#111'], door: ['#fff', '#111', '#111'], feature: ['#fff', '#7a5f2c', '#a8884f'] };
  return '<g pointer-events="none">' + (L.markers || []).map(m => {
    const fs = m.k === 'zone' ? 8 : m.t === 'DANCE FLOOR' ? 9.5 : 7, w = m.t.length * fs * .66 + 8, h = fs + 5;
    const x0 = m.a === 'start' ? m.x : m.a === 'end' ? m.x - w : m.x - w / 2, [bg, fg, line] = st[m.k] || st.feature;
    return `<rect x="${x0}" y="${m.y - h / 2}" width="${w}" height="${h}" rx="2" fill="${bg}" stroke="${line}" stroke-width=".7" opacity=".95"/><text x="${x0 + w / 2}" y="${m.y + fs * .36}" text-anchor="middle" font-size="${fs}" font-weight="600" letter-spacing=".3" fill="${fg}" font-family="Jost,sans-serif">${esc(m.t)}</text>`;
  }).join('') + '</g>';
}
function imgFallback(el, fail) {
  if (!el) return;
  const isSvg = el.tagName.toLowerCase() === 'image';
  el.addEventListener('error', () => {
    const alt = el.dataset.alt;
    if (alt && !el.dataset.tried) { el.dataset.tried = 1; isSvg ? el.setAttribute('href', alt) : (el.src = alt); }
    else fail && fail();
  });
}
function fitText(str, max, fs) { const n = Math.max(2, Math.floor(max / (fs * .56))); return str.length > n ? str.slice(0, n - 1) + '\u2026' : str; }
function tableSvg(t, ev, guests, ts) {
  const seats = seatsFor(t, ts);
  const filled = seats.filter(p => ev.data.seats[seatKey(t, p)]).length;
  let s = `<g class="tb ${t.type === 'bridal' ? 'bridal' : ''} ${t.added ? 'added' : ''}" data-t="${t.id}">`;
  s += t.type === 'round' ? `<circle class="shape" cx="${t.x + t.w / 2}" cy="${t.y + t.h / 2}" r="${t.w / 2}"/>` : `<rect class="shape" x="${t.x}" y="${t.y}" width="${t.w}" height="${t.h}" rx="1.5"/>`;
  s += nameLabel(t, filled) + '</g>';
  for (const p of seats) s += seatSvg(p, t, guests[ev.data.seats[seatKey(t, p)]]);
  return s;
}
function seatSvg(p, t, g) {
  const { x, y, r } = p, key = seatKey(t, p);
  let s = `<g class="seat ${g ? 'f' : ''}" data-seat="${key}" ${g ? `data-g="${g.id}"` : ''}>`;
  if (!g) return s + `<circle class="c" cx="${x}" cy="${y}" r="${r}"/><text x="${x}" y="${y + r * .2}" text-anchor="middle" font-size="${r * .55}" fill="#aaa" pointer-events="none">${p.i + 1}</text></g>`;
  const fill = dietColor(g) || '#fff', ink = dietColor(g) ? inkOn(fill) : '#111';
  if (g.role === 'MC') s += `<circle cx="${x}" cy="${y}" r="${r + 1.8}" fill="none" stroke="#d32f2f" stroke-width="2.2"/>`;
  else if (g.role) s += `<circle cx="${x}" cy="${y}" r="${r + 1.6}" fill="none" stroke="#b8860b" stroke-width="1.8"/>`;
  s += g.wheelchair ? `<rect class="c" x="${x - r}" y="${y - r}" width="${r * 2}" height="${r * 2}" rx="2" style="fill:${fill}"/>` : `<circle class="c" cx="${x}" cy="${y}" r="${r}" style="fill:${fill}"/>`;
  // name: first name + last initial, as large as fits
  const maxW = r * 1.86, cw = .57;
  let lines, fs = Math.min(6.6, r * .62);
  if (!S.showNames) { lines = [initials(g)]; fs = r * .7; }
  else {
    const one = shortName(g);
    if (one.length * fs * cw <= maxW) lines = [one];
    else {
      const first = g.first || '', ini = g.last ? g.last.trim()[0].toUpperCase() + '.' : '';
      lines = ini ? [first, ini] : [first];
      fs = Math.min(fs, maxW / (Math.max(...lines.map(l => l.length)) * cw));
      if (fs < 3.8) { fs = 3.8; const n = Math.floor(maxW / (fs * cw)); lines[0] = first.length > n ? first.slice(0, n - 1) + '\u2026' : first; }
    }
  }
  const role = g.role ? ROLE_CODE[g.role] : '', rfs = Math.max(3.2, fs * .66);
  const lh = fs * 1.05, total = lines.length * lh + (role ? rfs * 1.1 : 0);
  let ty = y - total / 2 + fs * .8;
  s += `<text text-anchor="middle" pointer-events="none" font-weight="600" fill="${ink}">` + lines.map((l, i) => `<tspan x="${x}" y="${ty + i * lh}" font-size="${fs}">${esc(l)}</tspan>`).join('') +
    (role ? `<tspan x="${x}" y="${ty + lines.length * lh - fs * .05 + rfs * .25}" font-size="${role.length > 4 ? rfs * .8 : rfs}" font-weight="700" fill="${ink === '#fff' ? '#fff' : g.role === 'MC' ? '#c62828' : '#8a5a00'}">${esc(role)}</tspan>` : '') + '</text>';
  const br = Math.max(2.6, r * .34);
  if (AGE_BADGE[g.age]) s += badge(x + r * .74, y + r * .74, br, ...AGE_BADGE[g.age]);
  if (g.highchair) s += badge(x - r * .74, y + r * .74, br, '#555', 'HC');
  return s + '</g>';
}
function nameLabel(t, filled) {
  const cx = t.x + t.w / 2, cy = t.y + t.h / 2;
  const rot = t.type !== 'round' && t.h > t.w * 1.6 && t.w < 60;
  const span = rot ? t.h : t.w, thick = rot ? t.w : t.h;
  const fs = Math.max(5, Math.min(t.type === 'round' ? 10 : 11, span / (t.name.length * .62 + 1), thick * .42));
  const tr = rot ? `transform="rotate(-90 ${cx} ${cy})"` : '';
  return `<text class="lbl" x="${cx}" y="${cy + fs * .2}" text-anchor="middle" font-size="${fs}" font-weight="700" ${tr}>${esc(t.name)}<tspan x="${cx}" dy="${fs * .95}" font-size="${fs * .55}" font-weight="400" fill="#777">${filled}/${t.seats}</tspan></text>`;
}
function renderList() {
  const ev = S.ev, ts = tablesOf(ev), guests = Object.fromEntries(ev.data.guests.map(g => [g.id, g])), si = seatIndex(ev);
  const all = ev.data.guests, cnt = f => all.filter(f).length;
  const diets = {}; all.filter(hasDiet).forEach(g => { const k = g.diet.trim(); diets[k] = (diets[k] || 0) + 1; });
  let h = `<div class="summary">
    <div><b>${all.length}</b><span>Guests</span></div><div><b>${Object.keys(ev.data.seats).length}</b><span>Seated</span></div>
    <div><b>${cnt(hasDiet)}</b><span>Dietary requirements</span></div><div><b>${cnt(g => g.highchair)}</b><span>Highchairs</span></div>
    <div><b>${cnt(g => g.wheelchair)}</b><span>Wheelchairs (no chair)</span></div>
    <div><b>${cnt(g => g.age === 'Child')} / ${cnt(g => g.age === 'Adolescent')} / ${cnt(g => g.age === 'Infant')}</b><span>Children / adolescents / infants</span></div>
    ${Object.keys(diets).length ? `<div style="flex-basis:100%;font-size:13px;color:inherit">${Object.entries(diets).map(([k, v]) => `${esc(k)} \u00d7 ${v}`).join(' \u00b7 ')}</div>` : ''}</div>`;
  const num = t => t.type === 'bridal' ? -1 : +((t.name.match(/(\d+)/) || [])[1] || 999);
  for (const t of ts.slice().sort((a, b) => num(a) - num(b) || a.name.localeCompare(b.name))) {
    const rows = seatsFor(t).map(p => [p.i + 1, guests[ev.data.seats[seatKey(t, p)]]]).filter(r => r[1]);
    h += `<div class="card"><h4>${esc(t.name)}<span>${rows.length}/${t.seats} seated</span></h4><table>${rows.map(([n, g]) => `<tr><td>${n}</td><td><b>${esc(fullName(g))}</b>${tagsHtml(g)}${g.notes ? `<div class="muted" style="font-size:12px">${esc(g.notes)}</div>` : ''}</td></tr>`).join('') || '<tr><td></td><td class="muted">No one seated yet</td></tr>'}</table></div>`;
  }
  const un = all.filter(g => !si[g.id]);
  if (un.length) h += `<div class="card"><h4>Not seated yet<span>${un.length}</span></h4><table>${un.map(g => `<tr><td></td><td><b>${esc(fullName(g))}</b>${tagsHtml(g)}</td></tr>`).join('')}</table></div>`;
  $('#listv').innerHTML = h;
}

/* ---------- changes, undo, saving ---------- */
let saveT;
function change(fn) {
  S.hist.push(clone(S.ev.data)); if (S.hist.length > 60) S.hist.shift();
  fn(S.ev.data);
  queueSave(); renderAll();
}
function queueSave() {
  $('#saveState').textContent = 'Saving\u2026';
  clearTimeout(saveT);
  saveT = setTimeout(async () => {
    try { await store.saveData(S.ev.id, S.ev.data); $('#saveState').textContent = 'All changes saved'; }
    catch (e) { $('#saveState').textContent = 'Not saved – check your connection'; }
  }, 500);
}
function undo() { if (!S.hist.length) return; S.ev.data = S.hist.pop(); queueSave(); renderAll(); toast('Undone'); }
function assign(gid, key) {
  change(d => {
    const cur = d.seats[key]; if (cur === gid) return;
    const prev = Object.keys(d.seats).find(k => d.seats[k] === gid);
    if (prev) delete d.seats[prev];
    if (cur && prev) d.seats[prev] = cur;
    d.seats[key] = gid;
  });
}
function unseat(gid) { change(d => { for (const k in d.seats) if (d.seats[k] === gid) delete d.seats[k]; }); }
function clearTableSeats(d, tid) { for (const k in d.seats) if (k.startsWith(tid + ':')) delete d.seats[k]; }
function addTable(key) {
  const ev = S.ev, L = S.byId[ev.layoutId], tp = L.templates.find(t => t.key === key);
  const gSeats = tablesOf(ev).filter(t => t.type !== 'bridal').reduce((s, t) => s + t.seats, 0);
  const cap = Math.max(L.maxGuests, L.baseGuestSeats);
  if (gSeats + tp.seats > cap) return openModal(`<h2>That\u2019s over this floor plan\u2019s limit</h2><p>This layout is approved for a maximum of <b>${L.maxGuests} guests${L.plusBridal ? ' plus the bridal table' : ''}</b>. Adding another ${tp.seats}-seat table would take you to ${gSeats + tp.seats} seats.</p><p class="muted">Please talk to the Tiffany\u2019s team${CFG.venueEmail ? ` (${esc(CFG.venueEmail)})` : ''} – they can suggest a floor plan that fits.</p><div class="acts"><button class="btn" data-close>OK</button></div>`);
  const nums = tablesOf(ev).map(t => +((t.name.match(/^Table (\d+)$/) || [])[1] || 0));
  const id = uid('a');
  change(d => {
    const k = d.added.length % 5;
    d.added.push({ id, type: tp.type, w: tp.w, h: tp.h, seats: tp.seats, sides: tp.sides && clone(tp.sides), double: tp.double, x: 360 - tp.w / 2 + k * 14, y: 270 - tp.h / 2 + k * 14 });
    d.names[id] = 'Table ' + (Math.max(0, ...nums) + 1);
  });
  toast('Table added in the middle of the room – drag it into place');
}
function removeTable(tid) {
  const ev = S.ev, t = tablesOf(ev).find(t => t.id === tid);
  const n = Object.keys(ev.data.seats).filter(k => k.startsWith(tid + ':')).length;
  confirmBox(`Remove ${t.name}?`, n ? `${n} guest${n > 1 ? 's' : ''} seated here will go back to your unseated list.` : 'You can restore it later from the Tables panel.', 'Remove table', () => {
    change(d => { clearTableSeats(d, tid); if (t.added) { d.added = d.added.filter(a => a.id !== tid); delete d.names[tid]; } else d.removed.push(tid); });
  });
}

/* ---------- guest editing & Excel ---------- */
function guestForm(g) {
  const isNew = !g; g = g || { id: uid('g'), first: '', last: '', diet: '', age: 'Adult', highchair: false, wheelchair: false, role: '', notes: '' };
  const dietSel = !hasDiet(g) ? '' : (DIETS.find(d => d.toLowerCase() === g.diet.trim().toLowerCase()) || 'other');
  openModal(`<h2>${isNew ? 'Add guest' : 'Edit guest'}</h2><form id="gf" novalidate>
    <div class="row"><div class="field"><label for="gFirst">First name</label><input id="gFirst" type="text" value="${esc(g.first)}" required></div>
      <div class="field"><label for="gLast">Last name</label><input id="gLast" type="text" value="${esc(g.last)}"></div></div>
    <div class="row"><div class="field"><label for="gDiet">Dietary requirement</label><select id="gDiet"><option value="">None</option>${DIETS.map(d => `<option ${dietSel === d ? 'selected' : ''}>${d}</option>`).join('')}<option value="other" ${dietSel === 'other' ? 'selected' : ''}>Other – please specify</option></select></div>
      <div class="field"><label for="gAge">Age group</label><select id="gAge">${AGES.map(a => `<option ${g.age === a ? 'selected' : ''}>${a}</option>`).join('')}</select></div></div>
    <div class="field ${dietSel === 'other' ? '' : 'hidden'}" id="gDietOtherF"><label for="gDietOther">Please describe the dietary requirement</label><input id="gDietOther" type="text" maxlength="120" value="${dietSel === 'other' ? esc(g.diet) : ''}" placeholder="e.g. No mushrooms, low FODMAP, allergic to sesame"></div>
    <div class="field"><label for="gRole">Role</label><select id="gRole"><option value="">Guest</option>${ROLES.map(r => `<option ${g.role === r ? 'selected' : ''}>${r}</option>`).join('')}</select></div>
    <label class="chk"><input type="checkbox" id="gHigh" ${g.highchair ? 'checked' : ''}> Needs a highchair (takes one place)</label>
    <label class="chk"><input type="checkbox" id="gWheel" ${g.wheelchair ? 'checked' : ''}> In a wheelchair – no chair needed (takes one place)</label>
    <div class="field" style="margin-top:10px"><label for="gNotes">Notes for the venue</label><input id="gNotes" type="text" value="${esc(g.notes)}"></div>
    <div class="acts">${isNew ? '' : '<button type="button" class="btn danger" id="gDel" style="margin-right:auto">Delete guest</button>'}<button type="button" class="btn ghost" data-close>Cancel</button>
      ${isNew ? '<button type="button" class="btn ghost" id="gMore">Save & add another</button>' : ''}<button class="btn">Save</button></div></form>`);
  const read = () => ({ ...g, first: $('#gFirst').value.trim(), last: $('#gLast').value.trim(), diet: $('#gDiet').value === 'other' ? $('#gDietOther').value.trim() : $('#gDiet').value, age: $('#gAge').value, role: $('#gRole').value, highchair: $('#gHigh').checked, wheelchair: $('#gWheel').checked, notes: $('#gNotes').value.trim() });
  const save = again => {
    const ng = read(); if (!ng.first && !ng.last) return toast('Add a name');
    if ($('#gDiet').value === 'other' && !ng.diet) return toast('Please describe the dietary requirement');
    change(d => { const i = d.guests.findIndex(x => x.id === ng.id); if (i > -1) d.guests[i] = ng; else d.guests.push(ng); });
    closeModal(); if (again) guestForm(); else toast(isNew ? 'Guest added' : 'Guest saved');
  };
  $('#gDiet').onchange = e => { const o = e.target.value === 'other'; $('#gDietOtherF').classList.toggle('hidden', !o); if (o) $('#gDietOther').focus(); };
  $('#gf').onsubmit = e => { e.preventDefault(); save(false); };
  if (isNew) $('#gMore').onclick = () => save(true);
  else $('#gDel').onclick = () => { closeModal(); confirmBox(`Delete ${fullName(g)}?`, 'They\u2019ll be removed from the guest list and their seat.', 'Delete', () => change(d => { d.guests = d.guests.filter(x => x.id !== g.id); for (const k in d.seats) if (d.seats[k] === g.id) delete d.seats[k]; })); };
  setTimeout(() => $('#gFirst') && $('#gFirst').focus(), 30);
}
const yes = v => /^(y|yes|true|1|x|\u2713)$/i.test(String(v).trim());
function normAge(v) { v = String(v).toLowerCase(); return /inf|baby/.test(v) ? 'Infant' : /adol|teen|youth/.test(v) ? 'Adolescent' : /child|kid/.test(v) ? 'Child' : 'Adult'; }
function normRole(v) {
  v = String(v).trim(); if (!v) return '';
  const lc = v.toLowerCase().replace(/[^a-z ]/g, '');
  const hit = ROLES.find(r => r.toLowerCase() === lc) || Object.entries(ROLE_CODE).find(([, c]) => c.toLowerCase() === lc)?.[0];
  if (hit) return hit;
  if (/maid|matron/.test(lc)) return 'Maid of Honour';
  if (/best ?man/.test(lc)) return 'Best Man';
  for (const r of ROLES.slice(1, 5)) { const [p, , side] = r.toLowerCase().split(' ').filter(w => w !== 'the'); if (lc.includes(p) && lc.includes(side)) return r; }
  if (/vip/.test(lc)) return 'VIP';
  if (/^(mc|emcee|m c)$|master of ceremon/.test(lc)) return 'MC';
  return '';
}
async function importExcel(file) {
  if (!window.XLSX) return toast('The Excel reader didn\u2019t load – check your connection');
  try {
    const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
    const sh = wb.Sheets['Guests'] || wb.Sheets[wb.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(sh, { defval: '' });
    if (!rows.length) return toast('That sheet has no rows');
    const keys = Object.keys(rows[0]);
    const col = (...pats) => keys.find(k => pats.some(p => p.test(k.toLowerCase())));
    const C = { first: col(/first/, /given/), last: col(/last/, /surname/, /family/), name: col(/^name$/, /full ?name/, /guest/), diet: col(/diet/, /allerg/), age: col(/age/), high: col(/high ?chair/), wheel: col(/wheel/), role: col(/role/, /vip/), notes: col(/note/, /comment/) };
    let added = 0, updated = 0, skipped = 0;
    change(d => {
      for (const r of rows) {
        let first = C.first ? String(r[C.first]).trim() : '', last = C.last ? String(r[C.last]).trim() : '';
        if (!first && !last && C.name) { const p = String(r[C.name]).trim().split(/\s+/); first = p.shift() || ''; last = p.join(' '); }
        if (!first && !last) { skipped++; continue; }
        if (first === 'Example' && last === 'Guest') { skipped++; continue; }
        const g = { first, last, diet: C.diet ? String(r[C.diet]).trim() : '', age: C.age ? normAge(r[C.age]) : 'Adult', highchair: C.high ? yes(r[C.high]) : false, wheelchair: C.wheel ? yes(r[C.wheel]) : false, role: C.role ? normRole(r[C.role]) : '', notes: C.notes ? String(r[C.notes]).trim() : '' };
        if (/^none$/i.test(g.diet)) g.diet = '';
        const ex = d.guests.find(x => x.first.toLowerCase() === first.toLowerCase() && x.last.toLowerCase() === last.toLowerCase());
        if (ex) { Object.assign(ex, g); updated++; } else { d.guests.push({ id: uid('g'), ...g }); added++; }
      }
    });
    openModal(`<h2>Guest list uploaded</h2><p style="font-size:17px"><b>${added}</b> new guest${added === 1 ? '' : 's'} added${updated ? `, <b>${updated}</b> updated (same name already on your list)` : ''}${skipped ? `, ${skipped} empty row${skipped === 1 ? '' : 's'} skipped` : ''}.</p>
      <p class="muted">Now drag each guest from the list onto a seat. You can upload the file again later – existing guests are updated, not doubled up.</p><div class="acts"><button class="btn" data-close>Start seating</button></div>`);
  } catch (e) { toast('We couldn\u2019t read that file. Please use the Excel template.', 4500); }
}

/* ---------- popovers & modals ---------- */
function openModal(html, wide) { const m = $('#modal'); m.innerHTML = `<div class="box" role="dialog" aria-modal="true" style="${wide ? 'max-width:1000px' : ''}">${html}</div>`; m.classList.remove('hidden'); $$('[data-close]', m).forEach(b => b.onclick = closeModal); }
function closeModal() { $('#modal').classList.add('hidden'); $('#modal').innerHTML = ''; }
function confirmBox(title, text, okLabel, ok) {
  openModal(`<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="acts"><button class="btn ghost" data-close>Cancel</button><button class="btn" id="cOk">${esc(okLabel)}</button></div>`);
  $('#cOk').onclick = () => { closeModal(); ok(); };
}
function openPop(html, x, y) {
  const p = $('#pop'); p.innerHTML = html; p.classList.remove('hidden');
  const r = p.getBoundingClientRect();
  p.style.left = Math.max(8, Math.min(innerWidth - r.width - 8, x + 12)) + 'px';
  p.style.top = Math.max(8, Math.min(innerHeight - r.height - 8, y + 12)) + 'px';
}
function closePop() { $('#pop').classList.add('hidden'); }
function guestPop(gid, x, y) {
  const ev = S.ev, g = ev.data.guests.find(g => g.id === gid); if (!g) return;
  const key = seatIndex(ev)[gid];
  openPop(`<h4>${esc(fullName(g))}</h4><div class="muted" style="font-size:13px">${esc(seatLabel(ev, key))}</div>${tagsHtml(g)}${g.notes ? `<p style="margin:6px 0 0;font-size:13px">${esc(g.notes)}</p>` : ''}
    <div class="acts"><button class="btn small" id="pEdit">Edit</button>${key ? '<button class="btn ghost small" id="pUn">Unseat</button>' : ''}<button class="btn ghost small" id="pX">Close</button></div>`, x, y);
  $('#pEdit').onclick = () => { closePop(); guestForm(g); };
  if (key) $('#pUn').onclick = () => { closePop(); unseat(gid); };
  $('#pX').onclick = closePop;
}
function tablePop(tid, x, y) {
  const ev = S.ev, t = tablesOf(ev).find(t => t.id === tid); if (!t) return;
  const n = Object.keys(ev.data.seats).filter(k => k.startsWith(tid + ':')).length;
  openPop(`<h4>${esc(t.name)}</h4><div class="muted" style="font-size:13px">${n}/${t.seats} seated${t.added ? ' \u00b7 added table – drag to move' : ''}${t.note ? '<br>' + esc(t.note) : ''}</div>
    <div class="field" style="margin-top:10px"><label>Places at this table</label><div style="display:flex;align-items:center;gap:10px"><button class="btn ghost small" id="pMinus" aria-label="One less place" ${t.seats <= Math.max(1, n) ? 'disabled' : ''}>−</button><b style="font-size:18px;min-width:24px;text-align:center">${t.seats}</b><button class="btn ghost small" id="pPlus" aria-label="One more place" ${t.seats >= t.baseSeats ? 'disabled' : ''}>+</button><span class="muted" style="font-size:12px">of ${t.baseSeats}</span></div>${n >= t.seats && t.seats > 1 ? '<div class="muted" style="font-size:12px;margin-top:4px">Unseat someone first to remove a place.</div>' : ''}</div>
    <div class="field"><label for="pName">Table name</label><input id="pName" type="text" value="${esc(t.name)}"></div>
    <div class="acts"><button class="btn small" id="pSave">Rename</button>${n ? '<button class="btn ghost small" id="pClr">Clear seats</button>' : ''}${t.type === 'bridal' ? '' : '<button class="btn danger small" id="pRem">Remove table</button>'}</div>`, x, y);
  const step = v => { closePop(); setSeatCount(tid, t.seats + v); tablePop(tid, x, y); };
  $('#pMinus').onclick = () => step(-1);
  $('#pPlus').onclick = () => step(1);
  $('#pSave').onclick = () => { const v = $('#pName').value.trim(); closePop(); if (v && v !== t.name) change(d => { d.names[tid] = v; }); };
  if (n) $('#pClr').onclick = () => { closePop(); change(d => clearTableSeats(d, tid)); };
  const rb = $('#pRem'); if (rb) rb.onclick = () => { closePop(); removeTable(tid); };
}

/* ---------- planner events (pointer drag works with mouse, pen and touch) ---------- */
let D = null;
function svgPt(e) { const svg = $('#plan'); const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; return pt.matrixTransform($('#planG').getScreenCTM().inverse()); }
function hiSeat(el) { $$('.seat.hot').forEach(s => s.classList.remove('hot')); if (el) el.classList.add('hot'); }
function bindPlanner() {
  const P = $('#planner');
  $$('[data-v]').forEach(b => b.onclick = () => { S.view = b.dataset.v; syncTool(); if (S.view === 'chart') renderChart(); });
  $$('[data-f]').forEach(b => b.onclick = () => { S.filter = b.dataset.f; syncTool(); renderGuests(); });
  $('#gq').oninput = e => { S.q = e.target.value; renderGuests(); };
  $('#addG').onclick = () => guestForm();
  $('#upX').onclick = () => $('#fileX').click();
  $('#fileX').onchange = e => { const f = e.target.files[0]; if (f) importExcel(f); e.target.value = ''; };
  $('#zIn').onclick = () => { S.zoom = Math.min(4, S.zoom * 1.3); renderChart(); };
  $('#zOut').onclick = () => { S.zoom = Math.max(.6, S.zoom / 1.3); renderChart(); };
  $('#zFit').onclick = () => { S.zoom = 1; renderChart(); };
  $('#names').onchange = e => { S.showNames = e.target.checked; renderChart(); };
  $('#marks').onchange = e => { S.showMarks = e.target.checked; renderChart(); };
  $('#undo').onclick = undo;
  $('#print').onclick = () => { document.body.classList.add('printboth'); try { window.print(); } catch (e) { toast('Printing isn\u2019t available in this preview'); } setTimeout(() => document.body.classList.remove('printboth'), 500); };
  $('#addT').onclick = e => { const b = e.target.closest('[data-add]'); if (b) addTable(b.dataset.add); };
  $('#removedT').onclick = e => { const b = e.target.closest('[data-restore]'); if (b) change(d => { d.removed = d.removed.filter(x => x !== b.dataset.restore); }); };
  $('#glist').onclick = e => {
    const row = e.target.closest('[data-row]'); if (!row || (D && D.moved)) return;
    S.sel = S.sel === row.dataset.g ? null : row.dataset.g; renderGuests(); renderChart();
    if (S.sel && innerWidth < 860) $('#mainP').scrollIntoView({ behavior: 'smooth' });
  };
  $('#glist').ondblclick = e => { const row = e.target.closest('[data-row]'); if (row) guestForm(S.ev.data.guests.find(g => g.id === row.dataset.g)); };
  P.addEventListener('pointerdown', e => {
    if (e.button > 0) return;
    const seat = e.target.closest('[data-seat]'), tb = e.target.closest('[data-t]'), row = e.target.closest('[data-row]');
    if (row && e.pointerType === 'touch') return; // touch: tap to select, list scrolls normally
    if (row || (seat && seat.dataset.g)) D = { kind: 'guest', gid: (row || seat).dataset.g, from: seat && seat.dataset.seat, x: e.clientX, y: e.clientY, moved: false, row: !!row };
    else if (seat) D = { kind: 'seat', key: seat.dataset.seat, x: e.clientX, y: e.clientY, moved: false };
    else if (tb) { const t = tablesOf(S.ev).find(t => t.id === tb.dataset.t); D = { kind: 'table', tid: t.id, added: t.added, x: e.clientX, y: e.clientY, moved: false, p0: svgPt(e), ox: t.x, oy: t.y, el: tb }; }
    else return;
    e.preventDefault(); // stops the browser selecting text while dragging
  });
  window.onpointermove = e => {
    if (!D) return;
    if (!D.moved && Math.hypot(e.clientX - D.x, e.clientY - D.y) < 6) return;
    if (D.kind === 'guest') {
      if (!D.moved) { const g = S.ev.data.guests.find(g => g.id === D.gid); const gh = $('#ghost'); gh.textContent = fullName(g); gh.classList.remove('hidden'); closePop(); }
      D.moved = true;
      const gh = $('#ghost'); gh.style.left = e.clientX + 'px'; gh.style.top = e.clientY + 'px';
      const el = document.elementFromPoint(e.clientX, e.clientY); hiSeat(el && el.closest('[data-seat]'));
    } else if (D.kind === 'table' && D.added) {
      D.moved = true; const p = svgPt(e);
      D.nx = Math.max(0, Math.min(720 - 20, D.ox + p.x - D.p0.x)); D.ny = Math.max(0, Math.min(540 - 20, D.oy + p.y - D.p0.y));
      const dx = D.nx - D.ox, dy = D.ny - D.oy;
      D.el.setAttribute('transform', `translate(${dx} ${dy})`);
      $$(`[data-seat^="${D.tid}:"]`).forEach(s => s.setAttribute('transform', `translate(${dx} ${dy})`));
    } else D.moved = true;
  };
  window.onpointercancel = () => { D = null; $('#ghost').classList.add('hidden'); hiSeat(null); };
  window.onpointerup = e => {
    if (!D) return;
    const d = D; setTimeout(() => { if (D === d) D = null; }, 0);
    $('#ghost').classList.add('hidden'); hiSeat(null);
    const under = document.elementFromPoint(e.clientX, e.clientY);
    if (d.kind === 'guest' && d.moved) {
      const seat = under && under.closest('[data-seat]');
      if (seat) assign(d.gid, seat.dataset.seat);
      else if (d.from && under && under.closest('#side')) unseat(d.gid);
      return;
    }
    if (d.kind === 'table' && d.moved && d.added) { change(x => { const a = x.added.find(a => a.id === d.tid); a.x = Math.round(d.nx); a.y = Math.round(d.ny); }); return; }
    if (d.moved || d.row) return;
    if (d.kind === 'guest') { if (S.sel && S.sel !== d.gid) { const g = S.sel; S.sel = null; assign(g, d.from); } else guestPop(d.gid, e.clientX, e.clientY); }
    else if (d.kind === 'seat') { if (S.sel) { const g = S.sel; S.sel = null; assign(g, d.key); } else tablePop(d.key.split(':')[0], e.clientX, e.clientY); }
    else if (d.kind === 'table') tablePop(d.tid, e.clientX, e.clientY);
  };
}
document.addEventListener('pointerdown', e => { if (!$('#pop').classList.contains('hidden') && !e.target.closest('#pop')) closePop(); }, true);
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { closePop(); closeModal(); if (S.sel) { S.sel = null; if ($('#glist')) { renderGuests(); renderChart(); } } }
  if ((e.ctrlKey || e.metaKey) && e.key === 'z' && $('#planner') && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); undo(); }
});
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });
$('#signOut').onclick = async () => { await store.signOut(); S.ev = null; location.hash = ''; route(); };
window.addEventListener('hashchange', route);
let rT; window.addEventListener('resize', () => { clearTimeout(rT); rT = setTimeout(() => { if ($('#plan')) renderChart(); }, 150); });

/* ---------- sample data (demo only) ---------- */
function sampleEvent() {
  const raw = `Kelly,Tilse,,Adult,,,Couple|Sam,Rowe,,Adult,,,Couple|Jess,Tilse,,Adult,,,Maid of Honour|Liam,Carter,,Adult,,,Best Man|Anne,Tilse,Gluten free,Adult,,,Mother of the Bride|Graham,Tilse,,Adult,,,Father of the Bride|Margaret,Rowe,,Adult,,,Mother of the Groom|Peter,Rowe,,Adult,,,Father of the Groom|Nana,Joyce,Dairy free,Adult,,yes,VIP|Grandad,Bill,,Adult,,,VIP|Chloe,Nguyen,Vegetarian,Adult|Daniel,Nguyen,,Adult|Mia,Nguyen,,Infant,yes|Ethan,Nguyen,,Child|Sophie,Martin,Vegan,Adult|Josh,Martin,,Adult|Ruby,Martin,,Adolescent|Olivia,Brown,Coeliac,Adult|Tom,Brown,,Adult|Hannah,Walsh,,Adult|Ben,Walsh,Nut allergy,Adult|Emily,Clarke,,Adult|Jack,Clarke,,Adult|Zoe,Patel,Halal,Adult|Arjun,Patel,Halal,Adult|Grace,Kelly,,Adult|Noah,Kelly,,Adult|Isla,Fraser,Pescatarian,Adult|Lachlan,Fraser,,Adult|Amelia,Stone,,Adult|Harry,Stone,,Adult|Lucy,Evans,,Adult|Oscar,Evans,,Child|Ella,Reid,Vegetarian,Adult|Sean,Reid,,Adult|Kate,Murphy,,Adult|Ryan,Murphy,Seafood allergy,Adult|Leah,Wood,,Adult|Matt,Wood,,Adult|Sarah,Hughes,,Adult|Luke,De Gee,,Adult,,,MC|Ava,Walsh,No mushrooms,Child`;
  const guests = raw.split('|').map((r, i) => { const [first, last, diet, age, hc, wc, role] = r.split(','); return { id: 'sg' + i, first, last, diet: diet || '', age: age || 'Adult', highchair: !!hc, wheelchair: !!wc, role: role || '', notes: '' }; });
  const seats = {};
  // bridal table t0 (14 seats): couple + wedding party in the middle
  [[2, 'sg9'], [3, 'sg4'], [4, 'sg5'], [5, 'sg2'], [6, 'sg0'], [7, 'sg1'], [8, 'sg3'], [9, 'sg6'], [10, 'sg7']].forEach(([i, g]) => seats['t0:' + i] = g);
  ['sg8', 'sg10', 'sg11', 'sg12', 'sg13', 'sg14', 'sg15', 'sg16'].forEach((g, i) => seats['t1:' + i] = g);
  ['sg17', 'sg18', 'sg19', 'sg20', 'sg21', 'sg22', 'sg23', 'sg24', 'sg25', 'sg26'].forEach((g, i) => seats['t10:' + i] = g);
  ['sg27', 'sg28', 'sg29', 'sg30'].forEach((g, i) => seats['t3:' + i] = g);
  return { id: 'sample', coupleNames: 'Kelly & Sam', email: 'kelly@example.com', code: 'TIFF26', date: '2027-03-20', layoutId: 'L26', data: { removed: [], added: [], names: {}, guests, seats } };
}

/* ---------- start ---------- */
async function start() {
  try {
    const r = await fetch('layouts.json'); S.layouts = await r.json();
    S.layouts.forEach(l => { prepLayout(l); S.byId[l.id] = l; });
  } catch (e) { $('#view').innerHTML = '<p style="padding:40px">The floor plans could not be loaded. Please refresh the page.</p>'; return; }
  route();
}
start();
}
