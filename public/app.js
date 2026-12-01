{
const C = window.CHURCH, HY = window.HYMNS, DV = window.DEVOTIONS, GD = window.GUIDES, ST = window.STORIES, EW = window.EGW;
const app = document.getElementById('app'), tabs = document.getElementById('tabs'), layer = document.getElementById('layer');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DAY = 864e5;
const HYMNAL_BOOKS = [...window.HYMNAL_IMPORT.books,...window.BRIDGE_HYMNAL.books,...window.LUGANDA_HYMNAL.books];
HY.splice(0, HY.length, ...HymnCatalog.merge(HY, [...window.HYMNAL_IMPORT.hymns,...window.BRIDGE_HYMNAL.hymns,...window.LUGANDA_HYMNAL.hymns]).map(HymnAudio.prepareHymn));
const hymnId = h => HymnCatalog.key(h);
const savedHymnId = h => (h.book || 'SDAH') === 'SDAH' ? h.n : hymnId(h);
const findHymn = id => HY.find(h => hymnId(h) === String(id));
const hymnBookName = h => HYMNAL_BOOKS.find(b => b.id === (h.book || 'SDAH'))?.name || 'Seventh-day Adventist Hymnal';
const hymnPreview = h => { const first = (h.v[0]||'Lyrics awaiting correction').split('\n')[0]; return first.length > 100 ? first.slice(0,97).trimEnd() + '…' : first; };


/* ---------- saved personal data (this phone only) ---------- */
const dflt = PersonalData.defaults;
let S;
try { S = PersonalData.normalize(JSON.parse(localStorage.getItem('bukcc') || '{}')); } catch (e) { S = PersonalData.normalize({}); }
let storageWarned = false;
const save = () => { try { localStorage.setItem('bukcc', JSON.stringify(S)); return true; } catch (e) { if (!storageWarned) { toast('Storage is full or unavailable. Export a backup to keep your changes.'); storageWarned = true; } return false; } };

/* ---------- live church data (shared database; editors write, everyone reads) ---------- */
const C0 = JSON.parse(JSON.stringify(C)), HY0 = HY.slice();
let DB = null, ADMIN = false, CONNECTED = false;
const LIVE = { quarter: null, lessons: {}, qid: '' };
const str = (v, max) => String(v == null ? '' : v).slice(0, max || 20000);
const okUrl = u => /^https:\/\//i.test(String(u || ''));
function applyChurch(d) {
  for (const k of Object.keys(C)) if (!(k in C0)) delete C[k];
  Object.assign(C, JSON.parse(JSON.stringify(C0)));
  if (!d) return;
  for (const k of ['pastor', 'pastorRole', 'phone', 'whatsapp', 'email', 'livestream', 'momo', 'airtel']) if (d[k] != null && d[k] !== '') C[k] = str(d[k], 300);
  if (Array.isArray(d.schedule) && d.schedule.length) C.schedule = d.schedule.slice(0, 20).map(r => [str(r[0] ?? r.name, 80), str(r[1] ?? r.day, 80), str(r[2] ?? r.time, 40)]);
  if (Array.isArray(d.serviceHymns)) C.serviceHymns = d.serviceHymns.map(Number).filter(n => n > 0 && n < 1000).slice(0, 6);
  if (Array.isArray(d.ministries) && d.ministries.length) C.ministries = d.ministries.map(m => str(m, 60)).slice(0, 30);
}
function applyHymns(list) {
  const extra = list.map(h => ({ n: +h.n, book: 'SDAH', t: str(h.t, 120), s: str(h.s || 'Other', 40), r: h.r ? str(h.r, 3000) : '', v: Array.isArray(h.v) ? h.v.map(v => str(v, 3000)).filter(Boolean) : [] })).filter(h => h.n > 0 && h.t && h.v.length);
  const byId = new Map(HY0.map(h => [hymnId(h), h])); extra.forEach(h => byId.set(hymnId(h), h));
  HY.length = 0; [...byId.values()].sort((a,b)=>(a.book || 'SDAH').localeCompare(b.book || 'SDAH') || a.n-b.n).forEach(h => HY.push(HymnAudio.prepareHymn(h)));
}
const qidOf = (y, q) => `${y}-Q${q}`;
const pad2 = n => String(n).padStart(2, '0');
function softRender() {
  const h = (location.hash || '#home').slice(1);
  const typing = document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
  if (document.querySelector('[data-hymn-audio]') || h.startsWith('admin') || h.startsWith('community-edit-') || h === 'settings' || h === 'my-rhythm' || h.startsWith('rhythm-') || /^kneeling-(prayer|thanksgiving)$/.test(h) || document.getElementById('guardian-reminder') || typing || layer.innerHTML) return;
  render(true);
}
/* local server mode (node server.js): same document API over fetch, polled every 30 s */
let LOCAL = false, HOSTED = false;
const localSubs = new Set();
const rid = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), b => b.toString(16).padStart(2, '0')).join('');
function localDB() {
  const req = async (method, url, body) => {
    const r = await ReadingOffline.request(url, { method, credentials: 'same-origin', cache: 'no-store', headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify({ data: body }) : undefined });
    let j = {}; try { j = await r.json(); } catch (e) {}
    if (!r.ok) { const err = new Error(j.message || 'error'); err.code = j.code || 'unavailable'; throw err; }
    return j;
  };
  const snapD = (id, j) => ({ id, exists: !!j.exists, data: () => (j.exists ? JSON.parse(JSON.stringify(j.data)) : undefined), metadata: { fromCache: false, hasPendingWrites: false } });
  const snapC = j => { const docs = (j.docs || []).map(d => snapD(d.id, { exists: true, data: d.data })); return { docs, size: docs.length, empty: !docs.length, docChanges: () => [], metadata: { fromCache: false, hasPendingWrites: false } }; };
  const poke = () => localSubs.forEach(f => f());
  const watch = fn => { const run = () => fn().catch(() => {}); localSubs.add(run); run(); const t = setInterval(run, 30000); return () => { clearInterval(t); localSubs.delete(run); }; };
  const doc = p => ({ id: p.split('/').pop(), path: p,
    get: async () => snapD(p.split('/').pop(), await req('GET', 'api/doc?path=' + encodeURIComponent(p))),
    set: async d => { await req('PUT', 'api/doc?path=' + encodeURIComponent(p), d); poke(); },
    delete: async () => { await req('DELETE', 'api/doc?path=' + encodeURIComponent(p)); poke(); },
    onSnapshot: n => watch(async () => n(await doc(p).get())), collection: c => coll(p + '/' + c) });
  const coll = c => ({ path: c, doc: id => doc(c + '/' + (id || rid())), add: async d => { const r = doc(c + '/' + rid()); await r.set(d); return r; },
    get: async () => snapC(await req('GET', 'api/list?collection=' + encodeURIComponent(c))), onSnapshot: n => watch(async () => n(await coll(c).get())) });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') poke(); });
  return { doc, collection: coll };
}
async function localLogin(pw) {
  const r = await fetch('api/login', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: pw }) });
  if (r.ok) { ADMIN = true; return 'ok'; }
  return r.status === 429 ? 'wait' : 'wrong';
}
async function localLogout() { try { await fetch('api/logout', { method: 'POST', credentials: 'same-origin' }); } catch (e) {} ADMIN = false; }
async function connect() {
  if (!window.claude || typeof window.claude.use !== 'function') {
    try { const r = await fetch('api/me', { cache: 'no-store', credentials: 'same-origin' }); if (!r.ok) return; const j = await r.json(); LOCAL = true; HOSTED = !!j.hosted; ADMIN = !!j.editor; DB = localDB(); } catch (e) { LOCAL = true; HOSTED = true; ADMIN = false; DB = localDB(); }
  } else {
  try { const U = await window.claude.use('user'); ADMIN = U ? !!(await U.canEdit()) : false; } catch (e) { ADMIN = false; }
  try { DB = await window.claude.use('db'); } catch (e) { DB = null; }
  }
  if ((location.hash || '').startsWith('#admin') || location.hash === '#settings' || (location.hash||'').startsWith('#community')) render(); else if (/^ss(?:q|x)-/.test((location.hash||'').slice(1))) render(); else softRender();
  if (!DB) return;
  CONNECTED = true;
  const L = lessonInfo(); LIVE.qid = qidOf(L.y, L.q);
  const quiet = () => {};
  DB.doc('content/church').onSnapshot(s => { applyChurch(s.exists ? s.data() : null); softRender(); }, quiet);
  DB.collection('events').onSnapshot(qs => { khEvents = qs.docs.map(d=>({id:d.id,...d.data()})); khLoaded=true; C.events = qs.docs.map(d => { const x = d.data(); return [str(x.date, 10), str(x.title, 120), str(x.place, 120)]; }).filter(e => /^\d{4}-\d{2}-\d{2}$/.test(e[0])).sort((a, b) => a[0] < b[0] ? -1 : 1); softRender(); }, quiet);
  DB.collection('hymns').onSnapshot(qs => { applyHymns(qs.docs.map(d => d.data())); softRender(); }, quiet);
  DB.doc('quarters/' + LIVE.qid).onSnapshot(s => { LIVE.quarter = s.exists ? s.data() : null; softRender(); }, quiet);
  DB.collection(`quarters/${LIVE.qid}/lessons`).onSnapshot(qs => { LIVE.lessons = {}; qs.docs.forEach(d => { LIVE.lessons[d.id] = d.data(); }); softRender(); }, quiet);
}

/* ---------- icons ---------- */
const P = {
  community: '<circle cx="9" cy="7" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3M16 4a3 3 0 0 1 0 6M21 21v-3a6 6 0 0 0-4-5"/>',
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
  bible: '<path d="M4 4h11a3 3 0 0 1 3 3v13H7a3 3 0 0 1-3-3z"/><path d="M11 8v6M8 11h6"/>',
  music: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
  lesson: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  lib: '<path d="M4 19V5M9 19V5M14 19l3-14 4 1-3 13"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.5-4.5"/>',
  chev: '<path d="M9 6l6 6-6 6"/>', back: '<path d="M15 6l-6 6 6 6"/>', left: '<path d="M15 6l-6 6 6 6"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  heart: '<path d="M12 21s-7-4.5-9-9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c-2 4.5-9 9-9 9z"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/>',
  pen: '<path d="M4 20h16M7 16l9-9 3 3-9 9H7z"/>', note: '<path d="M5 4h14v12l-4 4H5z"/><path d="M9 9h6M9 13h4"/>',
  screen: '<rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  card: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h3"/>',
  mega: '<path d="M4 11v2a1 1 0 0 0 1 1h2l5 4V6L7 10H5a1 1 0 0 0-1 1z"/><path d="M16 9a4 4 0 0 1 0 6"/>',
  play: '<path d="M7 4v16l13-8z" fill="currentColor"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
  check: '<path d="M5 12l5 5 9-10"/>', speak: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12"/>',
  aplus: '<path d="M4 18l5-12 5 12M6 14h6M18 8v6M15 11h6"/>', aminus: '<path d="M4 18l5-12 5 12M6 14h6M15 11h6"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  star: '<path d="M12 3l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.4 6.8 19.1l1-5.8L3.5 9.2l5.9-.8z"/>'
};
const I = (n, cls) => `<svg viewBox="0 0 24 24" aria-hidden="true"${cls ? ` class="${cls}"` : ''}>${P[n]}</svg>`;
const chev = I('chev', 'chev');

/* ---------- dates in Kampala (UTC+3, no daylight saving) ---------- */
const DN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const kNow = () => new Date(Date.now() + C.utcOffset * 3600e3); // read with getUTC*
const today = () => { const k = kNow(); return Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate()); };
const dd = t => new Date(t);
const fmtD = (t, long) => { const d = dd(t); return `${long ? DN[d.getUTCDay()] + ', ' : DN[d.getUTCDay()].slice(0, 3) + ' '}${d.getUTCDate()} ${long ? MN[d.getUTCMonth()] : MN[d.getUTCMonth()].slice(0, 3)}`; };
const fmtT = inst => { const k = new Date(inst.getTime() + C.utcOffset * 3600e3); let h = k.getUTCHours(), m = k.getUTCMinutes(); const ap = h >= 12 ? 'pm' : 'am'; h = h % 12 || 12; return `${h}:${String(m).padStart(2, '0')} ${ap}`; };
function sunset(t) { // sunrise equation, returns the instant of sunset for the Kampala date t
  const r = Math.PI / 180, d = dd(t), lat = C.lat, lon = C.lon;
  const Jd = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 12) / DAY + 2440587.5;
  const n = Math.round(Jd - 2451545 + 0.0008), Js = n - lon / 360;
  const M = (357.5291 + 0.98560028 * Js) % 360;
  const Cc = 1.9148 * Math.sin(M * r) + 0.02 * Math.sin(2 * M * r) + 0.0003 * Math.sin(3 * M * r);
  const L = (M + Cc + 180 + 102.9372) % 360;
  const Jt = 2451545 + Js + 0.0053 * Math.sin(M * r) - 0.0069 * Math.sin(2 * L * r);
  const sd = Math.sin(L * r) * Math.sin(23.44 * r), cd = Math.cos(Math.asin(sd));
  const w = Math.acos((Math.sin(-0.833 * r) - Math.sin(lat * r) * sd) / (Math.cos(lat * r) * cd)) / r;
  return new Date((Jt + w / 360 - 2440587.5) * DAY);
}
function sabbath() {
  const t = today(), dow = dd(t).getUTCDay(), now = new Date();
  if (dow === 6 && now < sunset(t)) return { on: true, end: sunset(t) };
  if (dow === 5 && now >= sunset(t)) return { on: true, end: sunset(t + DAY) };
  const fri = t + ((5 - dow + 7) % 7) * DAY;
  return { on: false, fri, start: sunset(fri) };
}
function lessonInfo() {
  const t = today(), d = dd(t);
  const qStart = (y, q) => { const s = new Date(Date.UTC(y, q * 3, 1)); return s.getTime() - ((s.getUTCDay() + 1) % 7) * DAY; };
  let y = d.getUTCFullYear(), q = Math.floor(d.getUTCMonth() / 3);
  const ny = q === 3 ? y + 1 : y, nq = (q + 1) % 4;
  if (t >= qStart(ny, nq)) { y = ny; q = nq; }
  const start = qStart(y, q), n = Math.min(14, Math.floor((t - start) / (7 * DAY)) + 1);
  const ws = start + (n - 1) * 7 * DAY;
  return { y, q: q + 1, n, ws, we: ws + 6 * DAY, cls: ws + 7 * DAY, di: Math.round((t - ws) / DAY), key: `${y}Q${q + 1}L${n}` };
}

/* ---------- Bible data ---------- */
let BOOKS = [];
const cache = {};
const book = i => cache[i] || (cache[i] = ReadingOffline.bibleBook(i).catch(e => { delete cache[i]; throw e; }));
const bi = name => BOOKS.findIndex(b => b[0] === name);
const bname = i => (BOOKS[i] ? (BOOKS[i][0] === 'Psalms' ? 'Psalm' : BOOKS[i][0]) : '');
const vt = s => esc(s).replace(/\[(.+?)\]/g, '<i>$1</i>');
const plain = s => String(s).replace(/[\[\]]/g, '');
const refLabel = r => `${r[0] === 'Psalms' ? 'Psalm' : r[0]} ${r[1]}:${r[2]}${r[3] > r[2] ? '–' + r[3] : ''}`;
async function verses(r) { const bk = await book(bi(r[0])); return bk[r[1] - 1].slice(r[2] - 1, r[3]).map((t, k) => [r[2] + k, t]); }
function loadError(el, message, retry) {
  if (!el || !el.isConnected) return;
  el.innerHTML = `<div class="empty" role="alert"><p>${esc(message)}</p><button class="btn" type="button" data-retry>Try again</button></div>`;
  el.querySelector('[data-retry]').onclick = retry;
}
function fillVerses(el, r, cls) {
  verses(r).then(vs => { if (el.isConnected) el.innerHTML = vs.map(([n, t]) => `<p class="${cls || ''}" style="margin:0 0 8px"><sup>${n}</sup>${vt(t)}</p>`).join(''); })
    .catch(() => { loadError(el, 'Could not load this passage. Check your connection, then try again.', () => fillVerses(el, r, cls)); });
}
let FLAT = [];
function planToday() {
  const t = today(), d = dd(t), jan1 = Date.UTC(d.getUTCFullYear(), 0, 1), doy = Math.round((t - jan1) / DAY) + 1;
  const days = (Date.UTC(d.getUTCFullYear() + 1, 0, 1) - jan1) / DAY;
  const a = Math.floor((doy - 1) * FLAT.length / days), b = Math.floor(doy * FLAT.length / days);
  return { doy, days, ch: FLAT.slice(a, Math.max(b, a + 1)), key: `${d.getUTCFullYear()}-${doy}` };
}

/* ---------- small UI helpers ---------- */
function toast(msg) { const el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); el.textContent = msg; document.body.appendChild(el); setTimeout(() => el.remove(), 2200); }
function copy(text) { try { navigator.clipboard.writeText(text).then(() => toast('Copied'), () => toast('Copy is not allowed here')); } catch (e) { toast('Copy is not allowed here'); } }
function sheet(html, onMount) {
  close(); returnFocus = document.activeElement; app.inert = true; tabs.inert = true; document.body.style.overflow = 'hidden';
  layer.innerHTML = `<div class="sheet" id="sh"><div class="fade" role="dialog" aria-modal="true" aria-label="Church app dialog" tabindex="-1">${html}</div></div>`;
  const sh = document.getElementById('sh');
  sh.addEventListener('click', e => { if (e.target === sh || e.target.closest('[data-close]')) close(); });
  if (onMount) onMount(sh.firstElementChild);
  const f = sh.querySelector('button,textarea,input'); if (f) f.focus();
}
let returnFocus = null, modalCleanup = null;
function close() {
  if (modalCleanup) { modalCleanup(); modalCleanup = null; }
  const hadLayer = !!layer.innerHTML; layer.innerHTML = '';
  app.inert = false; tabs.inert = false; document.body.style.overflow = '';
  if (hadLayer && returnFocus && returnFocus.isConnected) returnFocus.focus();
}
document.addEventListener('keydown', e => {
  const dialog = layer.querySelector('[role="dialog"]'); if (!dialog) return;
  if (e.key === 'Escape') { e.preventDefault(); close(); return; }
  if (e.key !== 'Tab') return;
  const items = [...dialog.querySelectorAll('a[href],button:not(:disabled),input,textarea,select,[tabindex="0"]')].filter(el => !el.closest('[hidden]'));
  if (!items.length) { e.preventDefault(); dialog.focus(); return; }
  if (!dialog.contains(document.activeElement) || (e.shiftKey && document.activeElement === items[0])) { e.preventDefault(); items[items.length-1].focus(); }
  else if (!e.shiftKey && document.activeElement === items[items.length-1]) { e.preventDefault(); items[0].focus(); }
});
const go = h => { if (location.hash === '#' + h) render(); else location.hash = h; };
const top = (title, backTo, right) => `<div class="top">${backTo ? `<a class="ic" href="#${backTo}" aria-label="Back">${I('back')}</a>` : ''}<h1 class="sp">${title}</h1>${right || ''}</div>`;
const office = '<span class="mute">Ask the church office</span>';

/* ---------- HOME ---------- */
function vHome() {
  // The home heading names the purpose; personal names remain in the context label.
  const t = today(), dv = DV[Math.floor(t / DAY) % DV.length], sb = sabbath(), L = curLesson();
  const done = (S.ss[L.key] || []).filter(Boolean).length;
  const previousHymn=findHymn(S.hy), hy=previousHymn?.book==='SDAH'?previousHymn:findHymn(100);
  const pl = planToday(), pct = Math.round(pl.doy / pl.days * 100);
  let sbHtml;
  if (sb.on) sbHtml = `<div class="col sp"><span class="lab">Happy Sabbath</span><span style="font-weight:500">Sabbath is here</span><span class="mute sm">Ends at sunset, ${fmtT(sb.end)}</span></div>`;
  else {
    const ms = sb.start - new Date(), dys = Math.floor(ms / DAY), hrs = Math.floor(ms % DAY / 3600e3), mins = Math.floor(ms % 3600e3 / 60e3);
    sbHtml = `<div class="col sp"><span class="lab">Sabbath begins</span><span style="font-weight:500">${fmtD(sb.fri, true)}</span><span class="mute sm">Sunset in ${esc(C.city)}, ${fmtT(sb.start)}</span></div>
      <div style="width:1px;align-self:stretch;background:var(--line)"></div>
      <div class="col" style="align-items:flex-end"><span class="big" style="font-variant-numeric:tabular-nums">${dys ? dys + 'd ' + hrs + 'h' : hrs + 'h ' + mins + 'm'}</span><span class="mute xs">to go</span></div>`;
  }
  const upcoming = (C.events || []).filter(e => { const et = Date.parse(e[0] + 'T00:00:00Z'); return et >= t && et < t + 8 * DAY; });
  const week = upcoming.length ? upcoming.map(e => { const et = Date.parse(e[0] + 'T00:00:00Z'), d = dd(et);
      return `<div class="row"><div class="col" style="width:46px;align-items:center;gap:0"><span class="lab">${DN[d.getUTCDay()].slice(0, 3)}</span><span class="big" style="font-size:22px">${d.getUTCDate()}</span></div><div class="col" style="padding-left:16px;border-left:1px solid var(--line)"><span style="font-weight:500">${esc(e[1])}</span><span class="mute xs">${esc(e[2] || '')}</span></div></div>`; }).join('')
    : C.schedule.slice(0, 3).map(s => `<div class="row"><span class="sp" style="font-weight:500">${esc(s[0])}</span><span class="mute sm">${esc(s[1])}${s[2] ? ' · ' + esc(s[2]) : ''}</span></div>`).join('');
  return `
  <div class="row home-heading" style="align-items:flex-start;padding:12px 4px 4px">
    <div class="col sp" style="gap:8px"><span class="lab" style="font-size:14px">BU Kampala Campus Church${S.name ? ' · ' + esc(S.name) : ''}</span><h1>Daily worship</h1></div>
    <a class="ic" href="#settings" aria-label="Settings">${I('gear')}</a>
  </div>
  <div class="quick-links"><a href="#church">${I('home')} Church life</a><a href="#saved">${I('note')} My study</a><a href="#search">${I('search')} Find a verse</a></div>
  ${ChurchCompanion.home()}
  <a href="#devotion" class="gs card col fade devotion-card" style="border-radius:16px;padding:24px;gap:12px">
    <div class="row lab"><span class="sp">Today's devotion</span><span>${fmtD(t)}</span></div>
    <span style="font-size:18px;font-weight:500">${esc(dv.title)}</span>
    <p class="quote" id="hv" style="font-size:18px">…</p>
    <span class="mute sm">${refLabel(dv.ref)} · KJV</span>
    <span class="btn" style="align-self:flex-start">Read devotion</span>
  </a>
  <div class="g card sabbath-card" style="padding:16px 20px"><div class="row">${sbHtml}</div><div class="sabbath-journey" aria-hidden="true"><img class="sabbath-walker" src="sabbath-walker.svg" alt="" width="320" height="100"></div></div>
  <div class="bento cover-tiles">
    <a href="#bible" class="gs tile tall cover-tile" aria-label="Open the Bible"><img src="assets/covers/bible.webp" width="1200" height="1139" decoding="async" alt="Burgundy Holy Bible cover with gold lettering">
      <div class="cover-meta"><span class="cover-context">Holy Bible</span><strong>All 66 books</strong><span class="cover-context">Old &amp; New Testaments · KJV</span></div></a>
    <a href="#hymn-${hymnId(hy)}" class="g tile cover-tile" aria-label="Open the Seventh-day Adventist Hymnal"><img src="assets/covers/hymnal.webp" width="1200" height="555" decoding="async" alt="Seventh-day Adventist Hymnal burgundy and gold cover"><div class="cover-meta"><strong>No. ${hy.n}</strong><span class="cover-context">${esc(hy.t)}</span></div></a>
    <a href="#lessons" class="g tile cover-tile" aria-label="Open the Sabbath School quarterly"><img src="assets/covers/quarterly-2026-q4.webp" width="1200" height="555" decoding="async" alt="The Gift of Prophecy — Adult Sabbath School Bible Study Guide, October–December 2026"><div class="cover-meta"><strong>Lesson ${L.n}</strong><span class="cover-context">${DN[(L.di + 6) % 7].slice(0, 3)} · ${done} of 7 studied</span></div></a>
  </div>
  <div class="home-resources resource-banners">
    <a class="g resource-banner" href="#kids" aria-label="Children's corner"><img src="assets/banners/children.webp" width="1920" height="640" loading="lazy" decoding="async" alt="Children’s Corner — children reading the Bible together"><div class="resource-banner-meta"><span>Bible stories for little ones</span>${chev}</div></a>
    <a class="g resource-banner" href="#lessons-guides" aria-label="Bible study guides"><img src="assets/banners/study-guide.webp" width="1920" height="642" loading="lazy" decoding="async" alt="Bible Study Guide — an open Bible with a gold ribbon"><div class="resource-banner-meta"><span>${Object.keys(S.gd).length} of ${GD.length} completed</span>${chev}</div></a>
    <a class="g resource-banner" href="#library" aria-label="Ellen G. White writings"><img src="assets/banners/ellen-white.webp" width="1920" height="612" loading="lazy" decoding="async" alt="Ellen G. White Writings — her portrait beside a collection of books"><div class="resource-banner-meta"><span>${S.egw ? esc(S.egw) : 'Steps to Christ, The Desire of Ages and more'}</span>${chev}</div></a>
  </div>
  <a href="#church" class="g card col" style="gap:16px"><div class="row"><h2 class="sp">${upcoming.length ? 'This week at church' : 'Weekly services'}</h2><span class="sm" style="font-weight:500">Church life</span></div>${week}</a>`;
}
function afterHome() { ChurchCompanion.afterHome(); const el = document.getElementById('hv'), dv = DV[Math.floor(today() / DAY) % DV.length]; verses(dv.ref).then(vs => { el.textContent = '“' + plain(vs.map(v => v[1]).join(' ')) + '”'; }).catch(() => { el.textContent = refLabel(dv.ref); }); }

/* ---------- DEVOTION ---------- */
let dOff = 0;
function vDevotion() {
  const t = today() + dOff * DAY, dv = DV[((Math.floor(t / DAY) % DV.length) + DV.length) % DV.length];
  return `${top('Devotion', 'home')}
  <div class="gs card col fade" style="border-radius:16px;padding:24px;gap:16px">
    <div class="row lab"><span class="sp">${fmtD(t, true)}</span><span>${dOff === 0 ? 'Today' : ''}</span></div>
    <h2 style="font-size:24px">${esc(dv.title)}</h2>
    <div class="scripture" id="dvv" style="font-size:${S.fs}px">…</div>
    <span class="mute sm">${refLabel(dv.ref)} · KJV</span>
  </div>
  <div class="g card col" style="gap:8px"><span class="lab">Reflection</span><p style="margin:0;font-size:16px;line-height:1.65">${esc(dv.body)}</p></div>
  ${dv.egw ? `<div class="g card col" style="gap:8px"><span class="lab">Ellen G. White</span><p class="quote" style="font-size:18px">“${esc(dv.egw[0])}”</p><span class="mute sm">${esc(dv.egw[1])}</span></div>` : ''}
  <div class="row"><button class="btn gl sp" data-d="-1">${I('left')} Previous day</button><button class="btn gl sp" data-d="1">Next day ${I('chev')}</button></div>
  <a class="btn gl" href="#bible-${bi(dv.ref[0])}-${dv.ref[1]}">Read the whole chapter</a>`;
}
function afterDevotion() { const dv = DV[((Math.floor((today() + dOff * DAY) / DAY) % DV.length) + DV.length) % DV.length]; fillVerses(document.getElementById('dvv'), dv.ref);
  app.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { dOff += +b.dataset.d; render(); }); }

/* ---------- BIBLE ---------- */
let selV = null;
function vBibleContents() {
 const [b,c]=S.last;
 return `${top('The Bible','home')}<p class="section-note">King James Version · All 66 books</p>${ReadingOffline.bibleControls()}<a class="gs card bible-continue" href="#bible-${b}-${c}"><div><span class="mute sm">Continue reading</span><h2>${esc(BOOKS[b][0])} ${c}</h2><span class="mute sm">Return to your last opened chapter</span></div>${chev}</a>${[['Old Testament',0,39],['New Testament',39,66]].map(([title,start,end])=>`<section class="col"><h2>${title}</h2><div class="g list bible-contents" aria-label="${title}">${BOOKS.slice(start,end).map((book,i)=>`<a class="li" href="#bible-book-${start+i}"><span class="sp t">${esc(book[0])}</span><span class="mute sm">${book[1]} chapter${book[1]===1?'':'s'}</span>${chev}</a>`).join('')}</div></section>`).join('')}`;
}
function vBibleChapters(b) {
 const book=BOOKS[b];if(!book)return top('Book not found','bible');
 return `${top(book[0],'bible')}<p class="section-note">Choose a chapter · King James Version</p><div class="bible-chapter-grid" aria-label="${esc(book[0])} chapters">${Array.from({length:book[1]},(_,i)=>`<a class="g bible-chapter" href="#bible-${b}-${i+1}" aria-label="${esc(book[0])} chapter ${i+1}">${i+1}</a>`).join('')}</div>`;
}

function vBible() {
  const [b, c] = S.last;
  const pl = planToday(), pdone = !!S.plan[pl.key];
  return `${top('Bible','bible')}<div class="bible-toolbar" style="padding-top:8px">
    <button class="gs btn" style="background:rgba(255,255,255,.16);color:var(--ink)" id="pick">${bname(b)} ${c} <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>
    <span class="chip" style="padding:8px 12px">KJV</span><span class="sp"></span>
    <a class="ic" href="#search" aria-label="Search the Bible">${I('search')}</a>
    <div class="reader-size"><button class="ic" id="fsm" aria-label="Smaller text">${I('aminus')}</button><button class="ic" id="fsp" aria-label="Larger text">${I('aplus')}</button></div>
  </div>
  <article class="gs card fade" style="border-radius:16px;padding:24px">
    <div class="row lab" style="margin-bottom:12px"><span class="sp">${esc(BOOKS[b] ? BOOKS[b][0] : '')} · Chapter ${c}</span><span>Tap a verse</span></div>
    <div class="scripture" id="chap" style="font-size:${S.fs}px">Loading…</div>
  </article>
  <div class="row"><button class="btn gl sp" id="prv">${I('left')} Previous</button><button class="btn gl sp" id="nxt">Next ${I('chev')}</button></div>
  <div class="g card col" style="gap:12px">
    <div class="row"><h2 class="sp">Bible in a Year</h2><span class="mute xs">Day ${pl.doy} of ${pl.days}</span></div>
    <div class="bar"><i style="width:${Math.round(pl.doy / pl.days * 100)}%"></i></div>
    <div class="chips">${pl.ch.map(([bb, cc]) => `<a class="chip" href="#bible-${bb}-${cc}">${bname(bb)} ${cc}</a>`).join('')}</div>
    <button class="btn ${pdone ? 'gl' : ''}" id="pdone">${pdone ? I('check') + ' Today’s reading done' : 'Mark today’s reading done'}</button>
  </div>`;
}
async function afterBible() {
  const [b, c] = S.last, el = document.getElementById('chap');
  document.getElementById('fsm').onclick = () => { S.fs = Math.max(16, S.fs - 2); save(); el.style.fontSize = S.fs + 'px'; };
  document.getElementById('fsp').onclick = () => { S.fs = Math.min(30, S.fs + 2); save(); el.style.fontSize = S.fs + 'px'; };
  document.getElementById('pick').onclick = pickBook;
  const step = d => { let nb = b, nc = c + d; if (nc < 1) { nb = b - 1; if (nb < 0) return; nc = BOOKS[nb][1]; } if (nc > BOOKS[b][1]) { nb = b + 1; if (nb >= BOOKS.length) return; nc = 1; } go(`bible-${nb}-${nc}`); };
  document.getElementById('prv').onclick = () => step(-1); document.getElementById('nxt').onclick = () => step(1);
  document.getElementById('pdone').onclick = () => { const k = planToday().key; if (S.plan[k]) delete S.plan[k]; else S.plan[k] = 1; save(); render(); };
  document.getElementById('prv').disabled = b === 0 && c === 1;
  document.getElementById('nxt').disabled = b === 65 && c === BOOKS[65][1];
  let ch;
  try { ch = (await book(b))[c - 1]; } catch (e) { loadError(el, 'This book is not saved on this device yet. Connect once and use Save the Bible offline on the Bible tab.', afterBible); return; }
  if (!el.isConnected) return;
  const draw = () => {
    el.innerHTML = ch.map((t, i) => { const k = `${b}:${c}:${i + 1}`, n = S.notes[k];
      return `<p role="button" tabindex="0" aria-label="${esc(bname(b))} ${c}:${i+1}, highlight or add a note" id="v${i + 1}" data-v="${i + 1}" class="${S.hl[k] ? 'hl' : ''}"><sup>${i + 1}</sup>${vt(t)}${n ? `<span class="nt">${I('note')} ${esc(n)}</span>` : ''}</p>`; }).join('');
    if (selV) { const s = document.getElementById('v' + selV); if (s) { s.classList.add('sel'); s.scrollIntoView({ block: 'center' }); } selV = null; }
  };
  draw();
  el.onkeydown = e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-v]')) { e.preventDefault(); e.target.click(); } };
  el.onclick = e => { const p = e.target.closest('[data-v]'); if (!p) return; verseSheet(b, c, +p.dataset.v, ch[p.dataset.v - 1], draw); };
}
function verseSheet(b, c, v, text, redraw) {
  const k = `${b}:${c}:${v}`, ref = `${bname(b)} ${c}:${v}`;
  sheet(`<div class="row"><h2 class="sp">${esc(ref)}</h2><button class="ic" data-close aria-label="Close">${I('x')}</button></div>
    <p class="scripture" style="margin:0;font-size:17px">${vt(text)}</p>
    <div class="grid g3"><button class="btn gl" id="vh">${I('pen')} ${S.hl[k] ? 'Unmark' : 'Highlight'}</button><button class="btn gl" id="vc">${I('copy')} Copy</button><button class="btn gl" id="vs">${I('note')} Note</button></div>
    <div id="nbox" hidden><label class="lab" for="nt">My note</label><textarea id="nt" placeholder="What is God saying to you here?">${esc(S.notes[k] || '')}</textarea><button class="btn" id="nsave" style="width:100%;margin-top:8px">Save note</button></div>`, root => {
    root.querySelector('#vh').onclick = () => { if (S.hl[k]) delete S.hl[k]; else S.hl[k] = 1; save(); close(); redraw(); };
    root.querySelector('#vc').onclick = () => copy(`“${plain(text)}” ${ref} (KJV)`);
    root.querySelector('#vs').onclick = () => { root.querySelector('#nbox').hidden = false; root.querySelector('#nt').focus(); };
    root.querySelector('#nsave').onclick = () => { const val = root.querySelector('#nt').value.trim(); if (val) S.notes[k] = val; else delete S.notes[k]; save(); close(); redraw(); toast('Note saved'); };
  });
}
function pickBook() {
  const grid = (from, to) => BOOKS.slice(from, to).map((x, i) => `<button class="bk" data-b="${from + i}">${esc(x[0])}</button>`).join('');
  sheet(`<div class="row"><h2 class="sp">Choose a book</h2><button class="ic" data-close aria-label="Close">${I('x')}</button></div>
    <span class="lab">Old Testament</span><div class="grid g2">${grid(0, 39)}</div><span class="lab">New Testament</span><div class="grid g2">${grid(39, 66)}</div>`, root => {
    root.onclick = e => { const bt = e.target.closest('[data-b]'); if (!bt) return; const b = +bt.dataset.b;
      root.innerHTML = `<div class="row"><button class="ic" id="bk" aria-label="Back to books">${I('back')}</button><h2 class="sp">${esc(BOOKS[b][0])}</h2><button class="ic" data-close aria-label="Close">${I('x')}</button></div>
        <span class="lab">Chapter</span><div class="grid g6">${Array.from({ length: BOOKS[b][1] }, (_, i) => `<button class="cell${S.last[0] === b && S.last[1] === i + 1 ? ' on' : ''}" data-c="${i + 1}">${i + 1}</button>`).join('')}</div>`;
      root.onclick = e2 => { if (e2.target.closest('#bk')) { close(); pickBook(); return; } const cb = e2.target.closest('[data-c]'); if (cb) { close(); go(`bible-${b}-${cb.dataset.c}`); } };
    };
  });
}
function vSearch() {
  return `${top('Search the Bible', 'bible')}
  <label class="lab" for="sq">Word, phrase or Bible reference</label>
  <form class="gs field" id="sf"><label for="sq" class="sr" style="display:flex">${I('search').replace('<svg', '<svg style="width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.5"')}</label><input id="sq" type="search" aria-label="Word, phrase or Bible reference" placeholder="Word, phrase or John 3:16" value="${esc(lastQ)}" autocomplete="off" aria-describedby="search-help"><button class="ic" type="button" id="clear-bible-search" aria-label="Clear Bible search">${I('x')}</button><button class="btn" type="submit">Search</button></form>
  <p class="section-note" id="search-help">Try a word or phrase, or jump to a passage such as John 3:16.</p>
  <div class="chips"><button class="chip" data-s="all" aria-pressed="${sScope === 'all'}">Whole Bible</button><button class="chip" data-s="ot" aria-pressed="${sScope === 'ot'}">Old Testament</button><button class="chip" data-s="nt" aria-pressed="${sScope === 'nt'}">New Testament</button></div>
  <div id="sr" class="col" style="gap:12px"></div>`;
}
let lastQ = '', sScope = 'all', searchRun = 0;
function afterSearch() {
  const f = document.getElementById('sf'), q = document.getElementById('sq'), out = document.getElementById('sr');
  document.getElementById('clear-bible-search').onclick = () => { ++searchRun; q.value = ''; lastQ = ''; out.innerHTML = ''; q.focus(); };
  app.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { sScope = b.dataset.s; lastQ = q.value; render(); });
  f.onsubmit = async e => {
    e.preventDefault(); const term = q.value.trim(); lastQ = term;
    const run = ++searchRun;
    if (term.length < 2) { out.innerHTML = '<p class="mute">Enter at least two characters.</p>'; return; }
    const ref = term.match(/^(.+?)\s+(\d+)(?::(\d+))?$/);
    if (ref) {
      const name = ref[1].toLowerCase().replace(/\s/g, '');
      const b = BOOKS.findIndex(x => x[0].toLowerCase().replace(/\s/g, '') === name || (name === 'psalm' && x[0] === 'Psalms'));
      if (b >= 0) {
        const c = +ref[2], v = ref[3] ? +ref[3] : 1;
        if (c < 1 || c > BOOKS[b][1]) { out.textContent = 'That chapter does not exist.'; return; }
        try { const ch = (await book(b))[c-1]; if (run !== searchRun || !out.isConnected) return; if (v < 1 || v > ch.length) { out.textContent = 'That verse does not exist.'; return; } go(`bible-${b}-${c}-${v}`); } catch (err) { out.textContent = 'Could not load this passage. Try again.'; }
        return;
      }
    }
    const [a, z] = sScope === 'ot' ? [0, 39] : sScope === 'nt' ? [39, 66] : [0, 66];
    out.innerHTML = '<p class="mute">Searching…</p>';
    const res = [], low = term.toLowerCase();
    try {
      for (let i = a; i < z; i++) { if (run !== searchRun || !out.isConnected) return; const bk = await book(i); bk.forEach((ch, ci) => ch.forEach((t, vi) => { if (res.length < 200 && plain(t).toLowerCase().includes(low)) res.push([i, ci + 1, vi + 1, t]); })); if (res.length >= 200) break; }
    } catch (err) { if (run === searchRun) loadError(out, 'Could not complete the search. Check your connection, then try again.', () => f.requestSubmit()); return; }
    if (run !== searchRun || !out.isConnected) return;
    out.innerHTML = res.length ? `<span class="mute sm">${res.length >= 200 ? 'First 200' : res.length} verse${res.length === 1 ? '' : 's'} with “${esc(term)}”</span>` +
      `<div class="g list">${res.map(r => `<a class="li" href="#bible-${r[0]}-${r[1]}-${r[2]}"><div class="col sp" style="gap:2px"><span class="t">${bname(r[0])} ${r[1]}:${r[2]}</span><span class="sm scripture" style="line-height:1.5">${vt(r[3])}</span></div></a>`).join('')}</div>`
      : `<div class="g card empty">No verses found for “${esc(term)}”.</div>`;
  };
  if (lastQ) f.requestSubmit ? f.requestSubmit() : f.onsubmit(new Event('submit'));
}

/* ---------- HYMNS ---------- */
let hq = '', hsec = 'All';
function vHymns() {
  if(!HYMNAL_BOOKS.some(b=>b.id===S.hymnal))S.hymnal='SDAH';
  const collection = HY.filter(h=>(h.book||'SDAH')===S.hymnal),collectionName=HYMNAL_BOOKS.find(b=>b.id===S.hymnal).name;
  const secs = ['All', 'Favourites', ...new Set(collection.map(h => h.s))];
  const svc = (C.serviceHymns || []).map(n => findHymn(n) || { n, t: 'Hymn ' + n });
  const labels = ['Opening hymn', 'Hymn of praise', 'Closing hymn'];
  return `<div class="row" style="padding:12px 4px 0;align-items:flex-end"><h1 class="sp">Hymnals</h1></div><div class="hymnal-collections" role="group" aria-label="Hymn collection">${HYMNAL_BOOKS.map(b=>`<button class="g" data-hymnal="${b.id}" aria-pressed="${b.id===S.hymnal}"><span>${esc(b.id==='SDAH'?'SDA Hymnal':b.shortName||b.name)}</span><span class="mute sm">${HY.filter(h=>(h.book||'SDAH')===b.id).length} hymns</span></button>`).join('')}</div><h2>${esc(collectionName)}</h2>
  <form class="gs field" id="hf" onsubmit="return false"><label for="hq" class="sr-only">Search hymns</label><svg viewBox="0 0 24 24" aria-hidden="true" style="width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round">${P.search}</svg><input id="hq" type="search" inputmode="search" placeholder="Number, title or words" aria-label="Search hymns" value="${esc(hq)}" autocomplete="off"><button class="ic" type="button" id="clear-hymn-search" aria-label="Clear hymn search">${I('x')}</button></form>
  <div class="hymn-filters" role="group" aria-label="Hymn list"><button class="chip" data-sec="All" aria-pressed="${hsec === 'All'}">All hymns</button><button class="chip" data-sec="Favourites" aria-pressed="${hsec === 'Favourites'}">${I('heart').replace('<svg','<svg style="width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.5;margin-right:8px"')} Favourites</button></div>
  <details class="filter-details"${!['All','Favourites'].includes(hsec) ? ' open' : ''}><summary>Categories${!['All','Favourites'].includes(hsec) ? ' · ' + esc(hsec) : ''}</summary><div class="chips">${secs.filter(s => !['All','Favourites'].includes(s)).map(s => `<button class="chip" data-sec="${esc(s)}" aria-pressed="${s === hsec}">${esc(s)}</button>`).join('')}</div></details>
  <p class="search-caption" id="hymn-count" role="status" aria-atomic="true"></p>
  ${S.hymnal==='SDAH'&&svc.length ? `<div class="gs card col" style="gap:2px"><div class="row" style="padding-bottom:8px"><span class="lab sp">This Sabbath · SDA Hymnal</span><span class="lab">${fmtD(lessonInfo().cls)}</span></div>${svc.map((h,i) => `<a class="li" href="#hymn-${h.n}" style="min-height:46px"><span class="sp sm">${labels[i] || 'Hymn'}</span><span style="font-weight:500">No. ${h.n}</span></a>`).join('')}</div>` : ''}
  <div class="g list" id="hl"></div>
  <p class="mute xs" style="margin:0 8px">${collection.length} hymns · ${esc(collectionName)}</p>`;
}
function afterHymns() {
  const out = document.getElementById('hl'), q = document.getElementById('hq');
  const draw = () => {
    const s = hq.trim().toLowerCase();
    const list = HY.filter(h => (h.book||'SDAH')===S.hymnal &&
      (hsec === 'All' || (hsec === 'Favourites' ? S.fav.includes(savedHymnId(h)) : h.s === hsec)) &&
      (!s || String(h.n) === s || h.t.toLowerCase().includes(s) || [h.v.join(' '), h.r || '', ...(h.refrains || [])].join(' ').toLowerCase().includes(s)));
    out.innerHTML = list.length ? list.map(h => `<a class="li" href="#hymn-${hymnId(h)}"><span class="num">${String(h.n).padStart(3, '0')+(h.variant||'')}</span><div class="col sp" style="gap:0"><span class="t">${esc(h.t)}</span><span class="mute xs">${esc(hymnPreview(h))}</span></div>${S.fav.includes(savedHymnId(h)) ? I('heart', 'chev') : chev}</a>`).join('')
      : `<div class="empty"><h2>${hsec === 'Favourites' ? 'Save your favourite hymns' : 'No hymns found'}</h2><p class="mute">${hsec === 'Favourites' ? 'Open a hymn and tap its heart to keep it here.' : 'Try a hymn number, a title or a few words from the lyrics.'}</p><button class="btn" type="button" data-reset-hymns>Show all hymns</button></div>`;
    document.getElementById('hymn-count').textContent = `${list.length} ${list.length === 1 ? 'hymn' : 'hymns'}${s ? ' found' : hsec === 'Favourites' ? ' in favourites' : ''}`;
    const reset = out.querySelector('[data-reset-hymns]'); if (reset) reset.onclick = () => { hq = ''; hsec = 'All'; render(); };
  };
  document.getElementById('clear-hymn-search').onclick = () => { hq = ''; q.value = ''; draw(); q.focus(); };
  q.oninput = () => { hq = q.value; draw(); };
  app.querySelectorAll('[data-sec]').forEach(b => b.onclick = () => { hsec = b.dataset.sec; render(); });
  app.querySelectorAll('[data-hymnal]').forEach(b=>b.onclick=()=>{S.hymnal=b.dataset.hymnal;hq='';hsec='All';save();render();});
  draw();
}
let hfs = S.fs;
function vHymn(id) {
  const h = HymnAudio.prepareHymn(findHymn(id)); if (!h) return `${top('Hymn not found', 'hymns')}<div class="g card">This hymn is not in the app yet.</div>`;
  S.hy = savedHymnId(h);
  S.hymnal = h.book || 'SDAH'; save();
  hfs = S.fs;
  const fav = S.fav.includes(savedHymnId(h));
  return `${top((h.book === 'SDAH' ? '' : esc(h.book) + ' · ') + 'No. ' + h.n+(h.variant||''), 'hymns', `<button class="ic" id="hfav" aria-label="${fav ? 'Remove from favourites' : 'Add to favourites'}" aria-pressed="${fav}" style="${fav ? 'background:#fff;color:#1A3DB8' : ''}">${I('heart')}</button>`)}
  <div class="gs card col fade" style="border-radius:16px;padding:24px;gap:16px">
    <div class="col" style="gap:4px"><h2 style="font-size:24px">${esc(h.t)}</h2><span class="mute sm">${esc(hymnBookName(h))}${h.variant?' · Version '+esc(h.variant):''} · ${h.textPending?'Lyrics awaiting correction':h.v.length+' stanzas'}</span>${h.author || h.key ? `<span class="mute xs">${[h.author && esc(h.author),h.key && 'Key: ' + esc(h.key)].filter(Boolean).join(' · ')}</span>` : ''}</div>
    <div class="col" id="lyr" style="gap:20px;font-size:${hfs}px">${h.textPending?'<p class="mute">'+esc(h.textNote||'The previous text duplicated hymn 189. The correct recording is available below; lyrics for O Shepherd Divine are awaiting correction.')+'</p>':HymnCatalog.slides(h).map(([label,text]) => label.startsWith('Stanza') ? `<div class="row" style="align-items:flex-start;gap:12px;flex-wrap:nowrap"><span class="num" style="width:18px;font-size:14px;padding-top:4px">${label.split(' ')[1]}</span><p class="lyr" style="font-size:inherit">${esc(text)}</p></div>` : `<div style="padding-left:32px;color:var(--mute)"><span class="lab">${esc(label)}</span><p class="lyr" style="font-size:inherit;font-style:italic">${esc(text)}</p></div>`).join('')}</div>
  </div>
  ${HymnAudio.controls(h)}
  <div class="row"><button class="ic" id="hm" aria-label="Smaller text">${I('aminus')}</button><button class="ic" id="hp" aria-label="Larger text">${I('aplus')}</button><span class="sp"></span><button class="btn" id="stage" ${h.textPending ? 'disabled' : ''}>${I('screen')} Song service mode</button></div>`;
}
function afterHymn(id) {
  const h = findHymn(id); if (!h) return;
  HymnAudio.bind(app);
  const savedId = savedHymnId(h);
  const fav = document.getElementById('hfav'); fav.onclick = () => { const i = S.fav.indexOf(savedId); if (i >= 0) S.fav.splice(i, 1); else S.fav.push(savedId); save(); render(); };
  const ly = document.getElementById('lyr');
  document.getElementById('hm').onclick = () => { hfs = Math.max(16, hfs - 2); S.fs = hfs; save(); ly.style.fontSize = hfs + 'px'; };
  document.getElementById('hp').onclick = () => { hfs = Math.min(30, hfs + 2); S.fs = hfs; save(); ly.style.fontSize = hfs + 'px'; };
  document.getElementById('stage').onclick = () => stage(h);
}
function stage(h) {
  close(); returnFocus = document.activeElement; app.inert = true; tabs.inert = true; document.body.style.overflow = 'hidden';
  const slides = HymnCatalog.slides(h);
  let i = 0;
  const draw = () => { layer.innerHTML = `<div class="stage" role="dialog" aria-modal="true" aria-label="Song service mode"><div class="row"><span class="lab sp">No. ${h.n}${esc(h.variant||'')} · ${esc(h.t)} · ${esc(slides[i][0])}</span><button class="ic" id="sx" aria-label="Close">${I('x')}</button></div>
    <div class="ly">${esc(slides[i][1])}</div>
    <div class="row"><button class="btn gl sp" id="sp" ${i ? '' : 'disabled'}>${I('left')} Back</button><span class="mute sm">${i + 1} / ${slides.length}</span><button class="btn sp" id="sn" ${i < slides.length - 1 ? '' : 'disabled'}>Next ${I('chev')}</button></div></div>`;
    document.getElementById('sx').onclick = end; document.getElementById('sp').onclick = () => { if (i) { i--; draw(); } }; document.getElementById('sn').onclick = () => { if (i < slides.length - 1) { i++; draw(); } };
    document.getElementById('sn').focus(); };
  const key = e => { if (e.key === 'ArrowRight' && i < slides.length - 1) { i++; draw(); } else if (e.key === 'ArrowLeft' && i) { i--; draw(); } else if (e.key === 'Escape') end(); };
  const end = () => { document.removeEventListener('keydown', key); close(); };
  document.addEventListener('keydown', key); modalCleanup = () => document.removeEventListener('keydown', key); draw();
}

/* ---------- LESSONS ---------- */
function vLessons() {
  const L = curLesson(), wk = S.ss[L.key] || [], dn = ['SA', 'SU', 'MO', 'TU', 'WE', 'TH', 'FR'];
  const seg = `<div class="g seg" role="group" aria-label="Lesson type"><button data-lt="ss" aria-pressed="${S.lt === 'ss'}">Sabbath School</button><button data-lt="g" aria-pressed="${S.lt === 'g'}">Study guides</button></div>`;
  if (S.lt === 'g') {
    return `<div style="padding:12px 4px 0"><h1>Lessons</h1></div>${seg}
    <div class="g list"><div class="row" style="padding:16px 0 8px"><h2 class="sp">Bible study guides</h2><span class="mute xs">${Object.keys(S.gd).length} of ${GD.length} done</span></div>
    ${GD.map((g, i) => { const ans = g.q.filter((_, j) => S.ga[`${i}:${j}`]).length;
      return `<a class="li" href="#guide-${i}"><span class="big" style="font-size:20px;width:34px;flex:none;${S.gd[i] ? '' : 'color:var(--mute)'}">${S.gd[i] ? I('check').replace('<svg', '<svg style="width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.5"') : String(i + 1).padStart(2, '0')}</span><div class="col sp" style="gap:8px"><span class="t">${esc(g.t)}</span>${ans && !S.gd[i] ? `<div class="bar"><i style="width:${Math.round(ans / g.q.length * 100)}%"></i></div>` : `<span class="mute xs">${g.q.length} questions · answered from the Bible</span>`}</div>${chev}</a>`; }).join('')}
    </div>`;
  }
  const note = S.ssn[L.key + ':' + L.di] || '', ld = L.data, qd = L.qd;
  const week = `<div class="week" style="padding-top:12px;border-top:1px solid var(--line)">${dn.map((d, i) => `<button class="day${wk[i] ? ' done' : ''}${i === L.di ? ' today' : ''}" data-day="${i}" aria-pressed="${!!wk[i]}" aria-label="${DN[(i + 6) % 7]}${wk[i] ? ', studied' : ''}"><span>${d}</span><b>${wk[i] ? I('check').replace('<svg', '<svg style="width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:3"') : dd(L.ws + i * DAY).getUTCDate()}</b></button>`).join('')}</div>`;
  const others = Object.keys(LIVE.lessons).filter(k => +k !== L.n).sort();
  return `<div style="padding:12px 4px 0"><h1>Lessons</h1></div>${seg}
  ${ReadingOffline.controls('quarter',LIVE.qid||qidOf(L.y,L.q))}
  <div class="gs card col fade" style="border-radius:16px;padding:24px;gap:12px">
    <div class="row lab"><span class="sp">Q${L.q} ${L.y} · Lesson ${L.n}</span><span>${fmtD(L.ws)} – ${fmtD(L.we)}</span></div>
    ${ld ? `${qd && qd.title ? `<span class="mute sm">${esc(str(qd.title, 200))}</span>` : ''}<h2 class="serif" style="font-size:24px;font-weight:500;line-height:1.25">${esc(str(ld.title, 200))}</h2>
      ${ld.memory ? `<div class="col" style="gap:4px;padding:12px 16px;border-radius:16px;background:var(--soft)"><span class="lab">Memory text</span><span class="serif" style="font-size:16px;line-height:1.55">${inline(str(ld.memory, 800))}</span></div>` : ''}`
    : `<h2 class="serif" style="font-size:23px;font-weight:500;line-height:1.25">Prepare for Sabbath School on ${fmtD(L.cls, true)}</h2>`}
    <span class="mute sm">Tap each day as you study it. Your progress stays on this phone.</span>
    ${week}
    ${ld ? '' : `<a class="btn" href="https://sabbath-school.adventech.io/en" target="_blank" rel="noopener">${I('link')} Open this week's lesson</a>
    <span class="mute xs">${CONNECTED ? 'This week’s lesson has not been added to the app yet, so this opens the official Sabbath School reader.' : 'Opens the official Sabbath School reader by Adventech for the General Conference.'}</span>`}
  </div>
  ${ld ? lessonResources(ld) : ''}
  ${ld && (ld.days || []).some(day => day.body) ? `<div class="g list">${DAYN.map((nm, i) => { const dy = (ld.days || [])[i] || {}; return `<a class="li" href="#ssday-${L.n}-${i}"><span class="num" style="width:30px">${wk[i] ? I('check', 'chev') : dn[i]}</span><div class="col sp" style="gap:2px"><span class="t">${esc(str(dy.title, 160) || nm)}</span><span class="mute xs">${nm} · ${fmtD(L.ws + i * DAY)}</span></div>${chev}</a>`; }).join('')}
    ${ld.inside ? `<a class="li" href="#ssday-${L.n}-7"><span class="num" style="width:30px">${I('star', 'chev')}</span><div class="col sp"><span class="t">Inside Story</span></div>${chev}</a>` : ''}
    ${ld.teacher ? `<a class="li" href="#ssday-${L.n}-8"><span class="num" style="width:30px">${I('note', 'chev')}</span><div class="col sp"><span class="t">Teacher’s notes</span></div>${chev}</a>` : ''}</div>
    ${qd && qd.notice ? `<p class="mute xs" style="margin:0 8px">${esc(str(qd.notice, 600))}</p>` : ''}` : ''}
  ${others.length ? `<div class="g list"><div class="row" style="padding:16px 0 8px"><h2 class="sp">Other lessons this quarter</h2></div>${others.map(k => { const o = LIVE.lessons[k]; return `<a class="li" href="#ssday-${+k}-0"><span class="num">${k}</span><span class="sp t">${esc(str(o.title, 160))}</span>${chev}</a>`; }).join('')}</div>` : ''}
  <div id="oq"></div>
  <div class="g card col" style="gap:12px"><div class="row"><h2 class="sp">My notes for ${DN[(L.di + 6) % 7]}</h2><span class="mute xs" id="saved" role="status"></span></div>
    <label class="lab" for="ssn">Thoughts and questions to bring to class</label><textarea id="ssn" placeholder="What stood out in today's lesson?">${esc(note)}</textarea></div>`;
}
function afterLessons() {
  ReadingOffline.bind(app);
  app.querySelectorAll('[data-lt]').forEach(b => b.onclick = () => { S.lt = b.dataset.lt; save(); render(); });
  const L = curLesson();
  app.querySelectorAll('[data-day]').forEach(b => b.onclick = () => { const w = S.ss[L.key] || (S.ss[L.key] = []); w[+b.dataset.day] = !w[+b.dataset.day]; save(); render(); });
  const ta = document.getElementById('ssn'); if (ta) ta.oninput = () => { S.ssn[L.key + ':' + L.di] = ta.value; document.getElementById('saved').textContent = save() ? 'Saved on this device' : 'Not saved'; };
  const oq = document.getElementById('oq');
  if (oq && DB) DB.collection('quarters').get().then(qs => {
    if (!oq.isConnected) return;
    const docs = qs.docs.filter(d => d.id !== LIVE.qid && /^\d{4}-Q[1-4]$/.test(d.id)).sort((a, b) => a.id < b.id ? 1 : -1);
    if (docs.length) oq.innerHTML = `<div class="g list"><div class="row" style="padding:16px 0 8px"><h2 class="sp">Lesson archive</h2><span class="mute xs">${docs.length} quarter${docs.length === 1 ? '' : 's'}</span></div>${docs.map(d => { const x = d.data(); return `<a class="li" href="#ssq-${esc(d.id)}"><span class="num" style="width:auto;padding-right:8px">${esc(d.id.replace(/^(\d{4})-(Q\d)$/, '$2 $1'))}</span><span class="sp t">${esc(str(x.title, 160) || 'Untitled quarter')}</span>${chev}</a>`; }).join('')}</div>`;
  }).catch(() => {});
}
function vGuide(i) {
  const g = GD[i]; if (!g) return top('Not found', 'lessons');
  return `${top(String(i + 1).padStart(2, '0'), 'lessons-guides')}
  <div class="gs card col fade" style="border-radius:16px;gap:8px"><span class="lab">Bible study guide</span><h2 style="font-size:24px">${esc(g.t)}</h2><span class="mute sm">Read each passage, then write the answer in your own words.</span></div>
  ${g.q.map((q, j) => `<div class="g card col" style="gap:12px"><div class="row" style="align-items:flex-start"><span class="num" style="width:26px">${j + 1}</span><span class="sp" style="font-weight:500;font-size:16px">${esc(q[0])}</span></div>
    <button class="btn gl" data-show="${j}" style="align-self:flex-start">${I('bible')} ${refLabel(q[1])}</button>
    <div class="scripture" id="gv${j}" hidden style="font-size:16px"></div>
    <label class="lab" for="ga${j}">My answer</label><textarea id="ga${j}" data-ga="${j}" placeholder="Write what the verse says">${esc(S.ga[`${i}:${j}`] || '')}</textarea></div>`).join('')}
  <button class="btn" id="gdone">${S.gd[i] ? I('check') + ' Completed · tap to undo' : 'Mark this guide complete'}</button>`;
}
function afterGuide(i) {
  const g = GD[i]; if (!g) return;
  app.querySelectorAll('[data-show]').forEach(b => b.onclick = () => { const j = +b.dataset.show, el = document.getElementById('gv' + j); el.hidden = !el.hidden; if (!el.hidden && !el.innerHTML) { el.textContent = 'Loading…'; fillVerses(el, g.q[j][1]); } });
  app.querySelectorAll('[data-ga]').forEach(t => t.oninput = () => { const k = `${i}:${t.dataset.ga}`; if (t.value.trim()) S.ga[k] = t.value; else delete S.ga[k]; save(); });
  document.getElementById('gdone').onclick = () => { if (S.gd[i]) delete S.gd[i]; else { S.gd[i] = 1; toast('Well done!'); } save(); render(); };
}

/* ---------- LIBRARY ---------- */
const libraryBooks=window.LIBRARY_BOOKS;
const libraryBook=title=>libraryBooks.find(b=>b.title===title);
const coverFg = bg => (bg === '#FFFFFF' || bg === '#DCE5FF') ? '#0B1E66' : '#FFFFFF';
function vLibrary() {
  const cur = EW.find(b => b[0] === S.egw);
  return `<div class="row" style="padding:12px 4px 0"><h1 class="sp">Library</h1><a class="chip" href="#church">Church life</a></div>
  ${cur ? `<button class="gs card row fade" data-book="${EW.indexOf(cur)}" style="border-radius:16px;gap:16px;text-align:left;color:var(--ink)">
    ${libraryBook(cur[0])?`<img class="library-current-cover" src="${libraryBook(cur[0]).cover}" alt="${esc(cur[0])} cover">`:`<div class="cover" style="width:72px;height:100px;background:${cur[3]};color:${coverFg(cur[3])}"><span>${esc(cur[0])}</span></div>`}
    <div class="col sp"><span class="lab">My current book</span><span style="font-size:17px;font-weight:500">${esc(cur[0])}</span><span class="mute sm">Ellen G. White · ${cur[1]}</span></div>${chev}</button>` : ''}
  <div class="row" style="padding:0 4px"><h2 class="sp">Ellen G. White writings</h2><span class="mute xs">Free to read</span></div>
  <div class="shelf library-shelf" aria-label="Ellen G. White books">${EW.map((b, i) => { const fg=coverFg(b[3]),book=libraryBook(b[0]);
    return `<button class="book" data-book="${i}"><div class="cover" style="background:${b[3]};color:${fg}">${book?`<img src="${book.cover}" alt="${esc(book.title)} cover" loading="lazy">`:`<span>${esc(b[0])}</span>`}</div><span class="book-title">${esc(b[0])}</span><span class="mute xs">${esc(b[2])}</span></button>`; }).join('')}</div>
  <div class="gs card col" style="border-radius:16px;gap:12px">
    <div class="row" style="align-items:flex-start"><div class="col sp"><span class="lab">Children's corner</span><h2 style="font-size:20px">Stories for little hearts</h2></div><a class="btn" href="#kids" style="height:40px;padding:0 16px;font-size:13px">Kids mode</a></div>
    <div class="grid g2 story-shelf">${ST.map((s,i)=>storyTile(s,i,false)).join('')}</div>
    <span class="mute xs">Kids mode shows only the stories, with a grown-up check to leave.</span>
  </div>`;
}
function afterLibrary() {
  app.querySelectorAll('[data-book]').forEach(b => b.onclick = () => { const bk = EW[+b.dataset.book],uploaded=libraryBook(bk[0]);
    if(uploaded){go('egw-'+uploaded.id);return;}
    sheet(`<div class="row"><h2 class="sp">${esc(bk[0])}</h2><button class="ic" data-close aria-label="Close">${I('x')}</button></div>
      <span class="mute sm">Ellen G. White · first published ${bk[1]} · ${esc(bk[2])}</span>
      <a class="btn" href="https://egwwritings.org" target="_blank" rel="noopener">${I('link')} Read free on EGW Writings</a>
      <span class="mute xs">The Ellen G. White Estate publishes all her books free at egwwritings.org and in the “EGW Writings” app.</span>
      <button class="btn gl" id="setcur">${S.egw === bk[0] ? I('check') + ' My current book' : 'Set as my current book'}</button>`, root => {
      root.querySelector('#setcur').onclick = () => { S.egw = S.egw === bk[0] ? null : bk[0]; save(); close(); render(); }; });
  });
}

function vEgw(id,chapterId) {
 const book=libraryBooks.find(b=>b.id===id);if(!book)return top('Book not found','library');
 if(!chapterId) {
  const last=book.chapters.find(c=>c.id===S.egwc[id]);
  return `${top(book.title,'library')}${ReadingOffline.controls('book',id)}<section class="library-intro"><img src="${book.cover}" alt="${esc(book.title)} cover"><div><span class="mute sm">Ellen G. White · ${book.year}</span><h2>${esc(book.title)}</h2><p class="mute sm">${book.chapters.length-1} chapters · Complete uploaded edition</p><a class="btn" href="#egw-${id}-${last?.id||'01'}">${last?'Continue reading':'Start reading'}</a></div></section><div class="gs library-chapters">${book.chapters.map(c=>`<a class="li" href="#egw-${id}-${c.id}" ${last?.id===c.id?'aria-current="true"':''}><span class="chapter-number">${c.number||'—'}</span><span class="sp">${esc(c.title)}</span>${last?.id===c.id?'<span class="mute xs">Last read</span>':chev}</a>`).join('')}</div>`;
 }
 const chapter=book.chapters.find(c=>c.id===chapterId);if(!chapter)return top('Chapter not found','egw-'+id);
 const index=book.chapters.indexOf(chapter),prev=book.chapters[index-1],next=book.chapters[index+1];
 return `${top(book.title,'egw-'+id)}${ReadingOffline.controls('book',id)}<div class="library-reading-tools"><span class="mute sm">Text size</span><button class="chip" data-egw-size="-2" aria-label="Decrease text size">A−</button><button class="chip" data-egw-size="2" aria-label="Increase text size">A+</button></div><article class="egw-reading" id="egw-reading" style="font-size:${S.fs}px"><span class="mute sm">${chapter.number?'Chapter '+chapter.number:'About this edition'}</span><h2>${esc(chapter.title)}</h2><div id="egw-text" aria-live="polite"><p class="mute sm">Loading chapter…</p></div></article><nav class="library-chapter-nav" aria-label="Book chapters">${prev?`<a class="btn gl" href="#egw-${id}-${prev.id}">← ${esc(prev.title)}</a>`:'<span></span>'}${next?`<a class="btn gl" href="#egw-${id}-${next.id}">${esc(next.title)} →</a>`:`<a class="btn gl" href="#egw-${id}">Back to contents</a>`}</nav>`;
}
async function afterEgw(id,chapterId) {
 ReadingOffline.bind(app);
 const book=libraryBooks.find(b=>b.id===id);if(!book||!chapterId||!book.chapters.some(c=>c.id===chapterId))return;
 app.querySelectorAll('[data-egw-size]').forEach(b=>b.onclick=()=>{S.fs=Math.max(16,Math.min(30,S.fs+Number(b.dataset.egwSize)));save();document.getElementById('egw-reading').style.fontSize=S.fs+'px';});
 const target=document.getElementById('egw-text');
 try {
  const doc=await ReadingOffline.json('/api/doc?path='+encodeURIComponent(`library/${id}/chapters/${chapterId}`));if(!doc.exists||!Array.isArray(doc.data.paragraphs))throw Error('missing');
  if(!target.isConnected)return;
  target.innerHTML=doc.data.paragraphs.map(p=>`<p>${esc(p)}</p>`).join('');
  S.egw=book.title;S.egwc[id]=chapterId;save();
 } catch {if(target.isConnected)loadError(target,'This chapter is not saved on this device yet. Connect once, then use Save this book offline to read the whole book without internet.',()=>afterEgw(id,chapterId));}
}

function storyTile(s,i,kids) {
  return `<a href="#${kids?'kstory':'story'}-${i}" class="gs story-tile"><img src="${esc(s.cover)}" alt="Cover of ${esc(s.t)}" width="${s.width}" height="${s.height}" loading="lazy" decoding="async"><span class="story-tile-title">${esc(s.t)}</span><span class="mute sm">${s.pages.length} pages · Ages ${esc(s.age)}</span></a>`;
}
function vStory(i, kids) {
  const s=ST[i];if(!s)return top('Story not found',kids?'kids':'library');
  return `${top(s.t,kids?'kids':'library',`<button class="btn" id="say">${I('speak')} Read aloud</button>`)}
  <section class="story-reader" aria-label="${esc(s.t)} picture book"><img id="story-page" src="${esc(s.pages[0].image)}" width="${s.width}" height="${s.height}" alt="${esc(s.pages[0].text||s.t+' — cover page')}" decoding="async"><div class="g story-pager"><button class="btn gl" id="story-prev" disabled>Previous page</button><span id="story-count" role="status" aria-live="polite">1 / ${s.pages.length}</span><button class="btn gl" id="story-next">Next page</button></div><details class="g story-transcript"><summary>Read page text</summary><p id="story-text">${esc(s.pages[0].text)}</p></details></section>`;
}
function afterStory(i) {
  const s=ST[i];if(!s)return;
  let page=0;const image=document.getElementById('story-page'),previous=document.getElementById('story-prev'),next=document.getElementById('story-next'),count=document.getElementById('story-count'),say=document.getElementById('say');
  const stop=()=>{window.speechSynthesis?.cancel();say.innerHTML=I('speak')+' Read aloud';};
  const show=()=>{stop();const p=s.pages[page];image.src=p.image;image.alt=p.text||s.t+' — page '+(page+1);document.getElementById('story-text').textContent=p.text;previous.disabled=page===0;next.disabled=page===s.pages.length-1;count.textContent=(page+1)+' / '+s.pages.length;};
  previous.onclick=()=>{if(page>0){page--;show();}};next.onclick=()=>{if(page<s.pages.length-1){page++;show();}};
  say.onclick=()=>{try{const ss=window.speechSynthesis;if(!ss)throw Error();if(ss.speaking){stop();return;}const u=new SpeechSynthesisUtterance(s.pages[page].text||s.t);u.rate=.88;u.onend=()=>{if(say.isConnected)say.innerHTML=I('speak')+' Read aloud';};ss.speak(u);say.innerHTML=I('speak')+' Stop';}catch{toast('Reading aloud is not available on this phone');}};
}
function vKids() {
  return `<div class="row" style="padding:12px 4px 0"><h1 class="sp">Kids corner</h1><button class="chip" id="kexit">Grown-ups</button></div><div class="grid g2 story-shelf">${ST.map((s,i)=>storyTile(s,i,true)).join('')}</div>`;
}
function afterKids() {
  document.getElementById('kexit').onclick = () => {
    const a = 3 + Math.floor(Math.random() * 6), b = 4 + Math.floor(Math.random() * 5), ans = a + b, opts = [ans, ans + 2, ans - 1].sort(() => Math.random() - .5);
    sheet(`<div class="row"><h2 class="sp">Grown-up check</h2><button class="ic" data-close aria-label="Close">${I('x')}</button></div><p style="margin:0;font-size:18px">What is ${a} + ${b}?</p><div class="grid g3">${opts.map(o => `<button class="cell" data-a="${o}" style="height:56px;font-size:20px">${o}</button>`).join('')}</div>`, root => {
      root.querySelectorAll('[data-a]').forEach(x => x.onclick = () => { if (+x.dataset.a === ans) { S.kids = false; save(); close(); go('library'); } else { close(); toast('Ask a grown-up to help'); } }); });
  };
}

/* ---------- KNEELING HEARTS ---------- */
let khDate=KneelingHearts.selectedDate(window.KNEELING_DATA.readings), khSituation=0, khEvents=[], khLoaded=false;
const khReading=()=>window.KNEELING_DATA.readings.find(r=>r.date===khDate)||window.KNEELING_DATA.readings[0];
const khEvent=()=>khEvents.find(e=>e.id==='daily-devotional');
function khEventSummary(e) {return e ? `${e.repeat==='daily'?'Every day from ':''}${/^\d{4}-\d{2}-\d{2}$/.test(e.date||'')?fmtD(Date.parse(e.date+'T00:00:00Z'),false)+' '+e.date.slice(0,4):esc(e.date)}${e.time?' · '+esc(KneelingHearts.timeLabel(e)):''}${e.enabled===false?' · Paused':''}`:'The admin has not scheduled this event yet.';}
function khHeader(active) {
 const e=khEvent();
 return `${top('Kneeling Hearts','home')}<section class="gs card col kh-intro"><span class="lab">The Kneeling Heart Prayer Group</span><h2>${esc(window.KNEELING_DATA.title)}</h2><p>December 2026 · 31 daily readings</p></section>
 <nav class="kh-tabs" aria-label="Kneeling Hearts"><a href="#kneeling-devotional" ${active==='devotional'?'aria-current="page"':''}>Devotional</a><a href="#kneeling-affirmation" ${active==='affirmation'?'aria-current="page"':''}>Daily affirmation</a><a href="#kneeling-verses" ${active==='verses'?'aria-current="page"':''}>Verses for every situation</a><a href="#kneeling-prayer" ${active==='prayer'?'aria-current="page"':''}>Prayer requests</a><a href="#kneeling-thanksgiving" ${active==='thanksgiving'?'aria-current="page"':''}>Thanksgiving</a></nav>
 <section class="g card col kh-reminder"><div class="row"><div class="col sp"><strong>Daily Devotional</strong><span class="mute sm" id="kh-event-summary">${khEventSummary(e)}</span></div>${I('cal')}</div><div class="kh-actions"><button class="btn" id="kh-notify">Notify me</button><a class="btn gl" href="#events">View event</a></div><p class="mute sm" id="kh-reminder-status" role="status"></p></section>`;
}
function khDatePicker(){return `<div class="g card col kh-date-picker"><label for="kh-date" class="lab">${esc(window.KNEELING_DATA.title)} · December 2026</label><select class="ain g" id="kh-date">${window.KNEELING_DATA.readings.map(r=>`<option value="${r.date}" ${r.date===khDate?'selected':''}>${+r.date.slice(-2)} Dec · ${esc(r.title)}</option>`).join('')}</select>${new Date(today()).toISOString().slice(0,10)!==khDate?'<span class="mute sm">Choose a day from the December collection</span>':''}</div>`;}
function vKneeling(part='devotional') {
 if(part==='prayer'||part==='thanksgiving')return khHeader(part)+PrivatePrayers.form(part);
 const d=khReading();let body='';
 if(part==='devotional') body=`${khDatePicker()}<article class="gs card col kh-reading"><span class="lab">${esc(d.date)} · Daily devotional</span><h2>${esc(d.title)}</h2><div class="kh-key"><p>${esc(d.keyText)}</p></div><span class="mute sm">Scripture reading: ${esc(d.reading)}</span><button class="btn gl" id="kh-passage">Read the Scripture passage</button><a class="chip" href="#hymn-${d.hymn}">SDAH ${d.hymn} · ${esc(d.hymnTitle)}</a><div class="lesson" style="font-size:${S.fs}px">${d.body.map(p=>`<p>${esc(p)}</p>`).join('')}<h3>Today’s reflection</h3><p>${esc(d.reflection)}</p><h3>Today’s prayer</h3><p>${esc(d.prayer)}</p></div><a class="btn gl" href="#kneeling-affirmation">Read today’s affirmation</a><p class="mute sm">${esc(window.KNEELING_DATA.credit)} · December 2026</p></article><div class="kh-actions"><button class="btn gl" id="kh-prev" ${d===window.KNEELING_DATA.readings[0]?'disabled':''}>Previous day</button><button class="btn gl" id="kh-next" ${d===window.KNEELING_DATA.readings.at(-1)?'disabled':''}>Next day</button></div>`;
 else if(part==='affirmation') body=`${khDatePicker()}<article class="gs card col kh-reading kh-affirmation"><span class="lab">Daily affirmation · ${esc(d.date)}</span>${I('heart')}<h2>${esc(d.title)}</h2><blockquote>${esc(d.affirmation)}</blockquote><button class="btn gl" id="kh-copy">Copy affirmation</button><a class="btn gl" href="#kneeling-devotional">Read the full devotional</a><p class="mute sm">${esc(window.KNEELING_DATA.credit)}</p></article>`;
 else {const s=KneelingHearts.situations[khSituation];body=`<section class="g card col"><h2>A verse for this moment</h2><label class="lab" for="kh-situation">What are you facing?</label><select class="ain g" id="kh-situation">${KneelingHearts.situations.map((s,i)=>`<option value="${i}" ${i===khSituation?'selected':''}>${esc(s[0])}</option>`).join('')}</select></section><article class="gs card col kh-reading"><span class="lab">${esc(s[0])}</span><h2>${esc(s[1])}</h2><div class="scripture" id="kh-verse" style="font-size:${S.fs}px">Loading Scripture…</div><strong>${refLabel(s[2])} · KJV</strong><a class="btn gl" href="#bible-${bi(s[2][0])}-${s[2][1]}">Read the whole chapter</a></article>`;}
 return khHeader(part)+body;
}
async function khSubscriptionStatus() {
 const el=document.getElementById('kh-reminder-status');if(!el)return;
 if(!('serviceWorker'in navigator)||!('PushManager'in window)||!('Notification'in window)){el.textContent='For background reminders, open this app in a browser that supports notifications. On iPhone or iPad, add it to your Home Screen first.';return;}
 try {const reg=await navigator.serviceWorker.getRegistration();const sub=reg&&await reg.pushManager.getSubscription();if(!el.isConnected)return;
 let enabled=false;if(sub){const r=await fetch('/api/reminders/device',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({endpoint:sub.endpoint})});if(r.ok)enabled=!!(await r.json()).dailyEvent;}if(!el.isConnected)return;el.textContent=enabled?'Reminders on · following the event schedule':'Enable reminders on this device';
 const b=document.getElementById('kh-notify');if(b)b.textContent=enabled?'Manage reminders':'Notify me';
 } catch {el.textContent='Notification settings could not be checked. Try Notify me again.';}
}
function khNotify() {
 const e=khEvent();
 sheet(`<div class="row"><h2 class="sp">Daily Devotional reminders</h2><button class="ic" data-close aria-label="Close">${I('x')}</button></div><p>${khEventSummary(e)}</p><p class="sm">Receive a notification even when the app is closed. Reminders follow changes the admin makes to this event. Background checks run hourly, so delivery can take up to an hour after the saved time.</p><button class="btn" id="kh-enable">Enable notifications</button><button class="btn gl" id="kh-disable">Turn off on this device</button><p class="sm mute" id="kh-notify-result" role="status"></p><p class="sm mute">On iPhone or iPad, install this app on your Home Screen and open it there before enabling notifications.</p>`,root=>{
 const out=root.querySelector('#kh-notify-result');
 root.querySelector('#kh-enable').onclick=async ev=>{
 const b=ev.currentTarget;b.disabled=true;
 try {
 const me=await fetch('api/me',{cache:'no-store'}).then(r=>r.json());if(!me.signedIn){out.innerHTML='<a class="btn" href="/signin-with-chatgpt?return_to=%2F%23kneeling" target="_top">Sign in to enable reminders</a>';return;}
 if(!('Notification'in window)||!('serviceWorker'in navigator)||!('PushManager'in window))throw new Error('This browser does not support background reminders. Try Chrome, Edge, Firefox, or the installed Home Screen app.');
 const permission=await Notification.requestPermission();if(permission!=='granted')throw new Error(permission==='denied'?'Notifications are blocked. Allow notifications for this site in your browser settings, then try again.':'Notifications were not enabled. You can try again at any time.');
 const r=await fetch('api/reminders/config',{cache:'no-store'});if(!r.ok)throw new Error('Could not connect. Please try again.');const config=await r.json();if(!config.ready)throw new Error('Background reminders are still being set up. Please try again later.');
 const reg=await navigator.serviceWorker.register('sw.js');await navigator.serviceWorker.ready;
 const bytes=Uint8Array.from(atob(config.publicKey.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
 const existing=await reg.pushManager.getSubscription();const sub=existing||await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes});
 const saved=await fetch('api/reminders/subscription',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({endpoint:sub.endpoint})});
 if(!saved.ok){if(!existing)await sub.unsubscribe();throw new Error('Could not save your notification preference. Please try again.');}
 out.textContent='Notifications enabled on this device. They follow the Daily Devotional event, even when the app is closed.';khSubscriptionStatus();
 }catch(err){out.textContent=err.message||'Notifications could not be enabled. Please try again.';}finally{b.disabled=false;}
 };
 root.querySelector('#kh-disable').onclick=async ev=>{const b=ev.currentTarget;b.disabled=true;try{const reg=await navigator.serviceWorker.getRegistration(),sub=reg&&await reg.pushManager.getSubscription();if(sub){const r=await fetch('api/reminders/subscription',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({endpoint:sub.endpoint})});if(!r.ok)throw new Error('Could not turn off reminders. Please try again.');const result=await r.json();if(!result.keepDevice)await sub.unsubscribe();}out.textContent='Reminders are off on this device.';khSubscriptionStatus();}catch(err){out.textContent=err.message;}finally{b.disabled=false;}};
 });
}
function afterKneeling(part) {
 document.getElementById('kh-notify').onclick=khNotify;khSubscriptionStatus();
 if(part==='prayer'||part==='thanksgiving'){PrivatePrayers.afterForm(part);return;}
 const date=document.getElementById('kh-date');if(date)date.onchange=()=>{khDate=date.value;render();};
 if(part==='verses'){document.getElementById('kh-situation').onchange=e=>{khSituation=+e.target.value;render();};fillVerses(document.getElementById('kh-verse'),KneelingHearts.situations[khSituation][2]);}
 if(part==='affirmation')document.getElementById('kh-copy').onclick=()=>copy(khReading().affirmation);
 if(part==='devotional') {
 document.getElementById('kh-prev').onclick=()=>{khDate=window.KNEELING_DATA.readings[Math.max(0,window.KNEELING_DATA.readings.indexOf(khReading())-1)].date;render();};
 document.getElementById('kh-next').onclick=()=>{khDate=window.KNEELING_DATA.readings[Math.min(30,window.KNEELING_DATA.readings.indexOf(khReading())+1)].date;render();};
 document.getElementById('kh-passage').onclick=()=>{const d=khReading();sheet(`<div class="row"><h2 class="sp">${esc(d.reading)}</h2><button class="ic" data-close aria-label="Close">${I('x')}</button></div><div class="lesson" style="font-size:${S.fs}px">${inline(d.reading)}</div>`,root=>wireRefs(root));};
 }
}
function vEvents(){return `${top('Events','church')}<p class="mute sm">The church admin keeps this calendar up to date.</p><div class="g list">${khEvents.map(e=>`<article class="li"><div class="col sp"><h2>${esc(e.title)}</h2><span class="mute sm">${khEventSummary(e)}</span>${e.place?`<span class="sm">${esc(e.place)}</span>`:''}${e.description?`<p class="sm">${esc(e.description)}</p>`:''}${e.id==='daily-devotional'?'<a href="#kneeling-devotional" class="btn gl">Open Kneeling Hearts</a>':''}</div></article>`).join('')||'<p class="mute">No events have been posted yet.</p>'}</div>${ADMIN?'<a class="btn gl" href="#admin-events">Edit events</a>':''}`;}
function vDailyEventAdmin(){const e=khEvent()||{};return `<div class="gs card col"><h2>Daily Devotional</h2><p class="sm">This event controls the Kneeling Hearts reminder time. Changes apply to everyone who has chosen Notify me.</p><form id="kh-event-form" class="col">${fld('kh-start','Start date',e.date||'2026-12-01','','date')}${fld('kh-time','Time in Kampala',e.time||'06:00','','time')}${fld('kh-place','Where',e.place||'Kneeling Hearts')}${area('kh-description','Details',e.description||'')}<label class="row"><input type="checkbox" id="kh-enabled" ${e.enabled!==false?'checked':''}> Send daily reminders</label><button class="btn" type="submit">Save Daily Devotional event</button><p class="sm" id="kh-event-result" role="status"></p></form></div>`;}
function afterDailyEventAdmin(){const f=document.getElementById('kh-event-form');if(!f)return;f.onsubmit=async ev=>{ev.preventDefault();const b=f.querySelector('button');b.disabled=true;try{const date=val('kh-start'),time=val('kh-time');if(!date||!time)throw new Error('Choose the start date and time.');await DB.doc('events/daily-devotional').set({title:'Daily Devotional',date,time,timezone:'Africa/Kampala',repeat:'daily',place:val('kh-place'),description:val('kh-description'),enabled:document.getElementById('kh-enabled').checked});document.getElementById('kh-event-result').textContent='Saved. Kneeling Hearts reminders now use this schedule.';}catch(err){document.getElementById('kh-event-result').textContent=err.message||'Could not save. Please try again.';}finally{b.disabled=false;}};}

/* ---------- CHURCH ---------- */
function vChurch() {
  const contact = [C.phone && ['Phone', C.phone], C.whatsapp && ['WhatsApp', C.whatsapp], C.email && ['Email', C.email]].filter(Boolean);
  return `${top('Church life', 'home')}
  <div class="gs card col fade" style="border-radius:16px;padding:0;overflow:hidden">
    <div style="height:150px;background:#eef3fb;display:flex;align-items:center;justify-content:center;position:relative">
      <span class="chip" style="position:absolute;top:14px;left:14px;padding:4px 12px;font-size:11px">Sabbath livestream</span>
      ${okUrl(C.livestream) ? `<a href="${esc(C.livestream)}" target="_blank" rel="noopener" aria-label="Watch the livestream" style="width:60px;height:60px;border-radius:16px;background:#fff;color:#1A3DB8;display:flex;align-items:center;justify-content:center">${I('play').replace('<svg', '<svg style="width:22px;height:22px"')}</a>` : I('play').replace('<svg', '<svg style="width:40px;height:40px;opacity:.5"')}
    </div>
    <div class="col" style="padding:16px 20px"><span style="font-weight:500">Sermons &amp; livestream</span><span class="mute sm">${okUrl(C.livestream) ? 'Watch services live and catch up on past sermons.' : 'The media team will add the livestream link here.'}</span></div>
  </div>
  <div class="g card col" style="gap:0"><div class="row" style="padding-bottom:8px"><span class="lab sp">Weekly services</span>${C.schedule.some(s => s[2]) ? '' : '<span class="mute xs">Times: ask the church office</span>'}</div>
    ${C.schedule.map(s => `<div class="row" style="min-height:46px;border-top:1px solid var(--line)"><div class="col sp" style="gap:0"><span style="font-weight:500;font-size:14.5px">${esc(s[0])}</span><span class="mute xs">${esc(s[1])}</span></div><span class="sm" style="font-weight:500;white-space:nowrap">${s[2] ? esc(s[2]) : ''}</span></div>`).join('')}
  </div>
  <div class="g list">
    <button class="li" id="give">${I('card')}<div class="col sp" style="gap:2px"><span class="t">Tithe &amp; offerings</span><span class="mute xs">MTN MoMo · Airtel Money</span></div>${chev}</button>
    <button class="li" id="pray">${I('heart')}<div class="col sp" style="gap:2px"><span class="t">Prayer request</span><span class="mute xs">Write it here, then send it to the pastors</span></div>${chev}</button>
    <button class="li" id="evts">${I('cal')}<div class="col sp" style="gap:2px"><span class="t">Events calendar</span><span class="mute xs">${(C.events || []).length ? C.events.length + ' upcoming' : 'Vespers, weeks of prayer, camp meetings'}</span></div>${chev}</button>
  </div>
  <div class="col" style="gap:12px"><h2 style="padding:0 4px">Ministries</h2><div class="chips">${C.ministries.map(m => `<span class="chip">${esc(m)}</span>`).join('')}</div></div>
  <div class="gs card col" style="border-radius:16px;gap:12px">
    <div class="row"><div class="ic" style="background:#fff;color:#1A3DB8;font-weight:500" aria-hidden="true">${esc((C.pastor || 'C')[0])}</div><div class="col sp" style="gap:0"><span style="font-weight:500">${C.pastor ? esc(C.pastor) : 'Church office'}</span><span class="mute xs">${esc(C.pastorRole)} · Kampala Campus</span></div></div>
    ${contact.length ? contact.map(c => `<div class="row sm"><span class="mute" style="width:84px">${c[0]}</span><span style="font-weight:500">${esc(c[1])}</span></div>`).join('') : '<span class="mute sm">Contact details will appear here once the church office adds them.</span>'}
    ${C.phone ? `<a class="btn" href="tel:${esc(C.phone.replace(/\s/g, ''))}">Call ${esc(C.phone)}</a>` : ''}
  </div>`;
}
function afterChurch() {
  document.getElementById('give').onclick = () => sheet(`<div class="row"><h2 class="sp">Tithe &amp; offerings</h2><button class="ic" data-close aria-label="Close">${I('x')}</button></div>
    <div class="g list"><div class="li"><span class="sp t">MTN MoMo</span><span style="font-weight:500">${C.momo ? esc(C.momo) : office}</span></div><div class="li"><span class="sp t">Airtel Money</span><span style="font-weight:500">${C.airtel ? esc(C.airtel) : office}</span></div></div>
    <span class="mute sm">Use the church's official pay code in your mobile money menu, and put “Tithe” or “Offering” as the reason. Keep the confirmation SMS as your receipt. The app does not take payments itself.</span>`);
  document.getElementById('pray').onclick = () => sheet(`<div class="row"><h2 class="sp">Prayer request</h2><button class="ic" data-close aria-label="Close">${I('x')}</button></div>
    <label class="lab" for="pn">Your name (optional)</label><input id="pn" class="g field" style="height:48px;border-radius:16px;padding:0 16px;font-size:16px;outline:0" value="${esc(S.name)}">
    <label class="lab" for="pr">Your request</label><textarea id="pr" placeholder="How can we pray for you?"></textarea>
    <div class="chips"><button class="chip" data-pv="Pastors only" aria-pressed="true">Pastors only</button><button class="chip" data-pv="Share with the prayer team" aria-pressed="false">Share with the prayer team</button></div>
    <button class="btn" id="pc">${I('copy')} Copy my request</button>
    <span class="mute sm">${C.whatsapp || C.email ? 'Paste it to ' + esc([C.whatsapp && 'WhatsApp ' + C.whatsapp, C.email].filter(Boolean).join(' or ')) + '.' : 'Paste it into a message to the church office. Contact details appear on this page once the office adds them.'}</span>`, root => {
    let pv = 'Pastors only';
    root.querySelectorAll('[data-pv]').forEach(b => b.onclick = () => { pv = b.dataset.pv; root.querySelectorAll('[data-pv]').forEach(x => x.setAttribute('aria-pressed', x === b)); });
    root.querySelector('#pc').onclick = () => { const r = root.querySelector('#pr').value.trim(); if (!r) { toast('Write your request first'); return; } copy(`Prayer request (${pv})${root.querySelector('#pn').value.trim() ? ' from ' + root.querySelector('#pn').value.trim() : ''}:\n${r}`); };
  });
  document.getElementById('evts').onclick = () => go('events');
}

/* ---------- lesson text: formatting and Bible references ---------- */
const DAYN = ['Sabbath afternoon', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
function curLesson() {
  const L = lessonInfo(), q = LIVE.quarter, t = today();
  if (q && /^\d{4}-\d{2}-\d{2}$/.test(q.start || '')) {
    const st = Date.parse(q.start + 'T00:00:00Z'), n = Math.floor((t - st) / (7 * DAY)) + 1;
    if (n >= 1 && n <= 14) { const ws = st + (n - 1) * 7 * DAY; Object.assign(L, { n, ws, we: ws + 6 * DAY, cls: ws + 7 * DAY, di: Math.round((t - ws) / DAY), key: `${L.y}Q${L.q}L${n}` }); }
  }
  L.data = LIVE.lessons[pad2(L.n)] || null; L.qd = q; return L;
}
const BOOKALIAS = [['Genesis', 'Gen'], ['Exodus', 'Exod', 'Ex'], ['Leviticus', 'Lev'], ['Numbers', 'Num'], ['Deuteronomy', 'Deut'], ['Joshua', 'Josh'], ['Judges', 'Judg'], ['Ruth'], ['1 Samuel', '1 Sam'], ['2 Samuel', '2 Sam'], ['1 Kings', '1 Kgs'], ['2 Kings', '2 Kgs'], ['1 Chronicles', '1 Chron', '1 Chr'], ['2 Chronicles', '2 Chron', '2 Chr'], ['Ezra'], ['Nehemiah', 'Neh'], ['Esther', 'Esth'], ['Job'], ['Psalms', 'Psalm', 'Ps', 'Pss'], ['Proverbs', 'Prov'], ['Ecclesiastes', 'Eccles', 'Eccl'], ['Song of Solomon', 'Song of Sol', 'Song of Songs', 'Song'], ['Isaiah', 'Isa'], ['Jeremiah', 'Jer'], ['Lamentations', 'Lam'], ['Ezekiel', 'Ezek'], ['Daniel', 'Dan'], ['Hosea', 'Hos'], ['Joel'], ['Amos'], ['Obadiah', 'Obad'], ['Jonah', 'Jon'], ['Micah', 'Mic'], ['Nahum', 'Nah'], ['Habakkuk', 'Hab'], ['Zephaniah', 'Zeph'], ['Haggai', 'Hag'], ['Zechariah', 'Zech'], ['Malachi', 'Mal'], ['Matthew', 'Matt', 'Mt'], ['Mark', 'Mk'], ['Luke', 'Lk'], ['John', 'Jn'], ['Acts'], ['Romans', 'Rom'], ['1 Corinthians', '1 Cor'], ['2 Corinthians', '2 Cor'], ['Galatians', 'Gal'], ['Ephesians', 'Eph'], ['Philippians', 'Phil'], ['Colossians', 'Col'], ['1 Thessalonians', '1 Thess'], ['2 Thessalonians', '2 Thess'], ['1 Timothy', '1 Tim'], ['2 Timothy', '2 Tim'], ['Titus', 'Tit'], ['Philemon', 'Philem'], ['Hebrews', 'Heb'], ['James', 'Jas'], ['1 Peter', '1 Pet'], ['2 Peter', '2 Pet'], ['1 John'], ['2 John'], ['3 John'], ['Jude'], ['Revelation', 'Rev']];
const ALIAS = new Map(); BOOKALIAS.forEach((a, i) => a.forEach(x => ALIAS.set(x.toLowerCase(), i)));
const REFRE = new RegExp(`(?<![A-Za-z0-9])(${[...ALIAS.keys()].sort((a, b) => b.length - a.length).map(x => x.replace(/ /g, '\\s')).join('|')})\\.?\\s(\\d{1,3}):(\\d{1,3})(?:\\s?[–-]\\s?(\\d{1,3}))?`, 'gi');
const linkRefs = h => h.replace(REFRE, (m, bk, c, v1, v2) => { const i = ALIAS.get(bk.toLowerCase().replace(/\s+/g, ' ')); if (i == null) return m; return `<button class="ref" data-ref="${i}-${c}-${v1}-${v2 || v1}">${m}</button>`; });
const inline = s => linkRefs(esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[\s(“"])[_*]([^_*\n]+?)[_*](?=[\s).,;:!?”"]|$)/g, '$1<i>$2</i>'));
function md(src) {
  const lines = String(src || '').replace(/\r/g, '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/?(p|center|div|span)[^>]*>/gi, '').replace(/<[^>]+>/g, '').split('\n');
  let out = '', para = [], list = null, quote = [];
  const flush = () => { if (para.length) { out += `<p>${inline(para.join(' '))}</p>`; para = []; } if (list) { out += `<${list.t}>${list.items.map(x => `<li>${inline(x)}</li>`).join('')}</${list.t}>`; list = null; } if (quote.length) { out += `<blockquote>${quote.filter(Boolean).map(x => `<p>${inline(x)}</p>`).join('')}</blockquote>`; quote = []; } };
  for (const raw of lines) {
    const l = raw.trim();
    if (!l) { flush(); continue; }
    let m;
    if ((m = l.match(/^#{1,6}\s+(.*)$/))) { flush(); out += `<h3>${inline(m[1])}</h3>`; continue; }
    if (l.startsWith('>')) { if (para.length || list) { const q = quote; quote = []; flush(); quote = q; } quote.push(l.replace(/^>\s?/, '')); continue; }
    if (quote.length) flush();
    if ((m = l.match(/^(?:[-*•]|\d+[.)])\s+(.*)$/))) { const t = /^\d/.test(l) ? 'ol' : 'ul'; if (para.length) { const p = para; para = []; out += `<p>${inline(p.join(' '))}</p>`; } if (!list || list.t !== t) { if (list) flush(); list = { t, items: [] }; } list.items.push(m[1]); continue; }
    if (list) flush();
    para.push(l);
  }
  flush(); return out;
}
function refSheet(code) {
  const [i, c, v1, v2] = code.split('-').map(Number), name = BOOKALIAS[i][0];
  const r = [name, c, v1, Math.max(v1, v2)];
  sheet(`<div class="row"><h2 class="sp">${esc(refLabel(r))}</h2><button class="ic" data-close aria-label="Close">${I('x')}</button></div>
    <div class="scripture" id="rs" style="font-size:${S.fs}px">Loading…</div><span class="mute xs">King James Version</span>
    <a class="btn gl" href="#bible-${bi(name)}-${c}-${v1}">Open the whole chapter</a>`, root => {
    const el = root.querySelector('#rs'); const bix = bi(name);
    if (bix < 0) { el.textContent = 'This book could not be found.'; return; }
    book(bix).then(bk => { const ch = bk[c - 1]; if (!ch) { el.textContent = 'This chapter could not be found.'; return; } const vs = ch.slice(v1 - 1, Math.max(v1, v2)); el.innerHTML = vs.length ? vs.map((t, k) => `<p style="margin:0 0 8px"><sup>${v1 + k}</sup>${vt(t)}</p>`).join('') : '<p class="mute">These verses could not be found.</p>'; }).catch(() => { el.textContent = 'Could not load this passage.'; });
  });
}
function wireRefs(root) { root.addEventListener('click', e => { const b = e.target.closest('.ref'); if (b) refSheet(b.dataset.ref); }); }

/* ---------- lesson day reader ---------- */
const qkey = (qid, n) => qid.replace('-Q', 'Q') + 'L' + n;
function lessonResources(ld) {
  const resources = (Array.isArray(ld.resources) ? ld.resources : []).filter(r => r && okUrl(r.url)).slice(0, 30);
  if (!resources.length) return '';
  const hasText = (ld.days || []).some(day => day.body);
  return `<div class="g card col" style="gap:12px"><h2>Lesson resources</h2>${hasText ? '' : '<p class="mute sm" style="margin:0">This import contains titles, dates and resource links. Daily reading text was not included in the ZIP. Open a PDF below to study the lesson.</p>'}<div class="col" style="gap:8px">${resources.map(r => `<a class="btn gl" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">${I('link')} ${esc(str(r.title, 120) || 'Lesson PDF')}</a>`).join('')}</div><span class="mute xs">External PDFs need an internet connection. Link availability depends on the publisher.</span></div>`;
}
function dayHtml(qid, qd, ld, n, d, cur) {
  const pre = cur ? `ssday-${n}-` : `ssx-${qid}-${n}-`, back = cur ? 'lessons' : 'ssq-' + qid;
  const ws = qd && /^\d{4}-\d{2}-\d{2}$/.test(qd.start || '') ? Date.parse(qd.start + 'T00:00:00Z') + (n - 1) * 7 * DAY : null;
  const dy = d < 7 ? ((ld.days || [])[d] || {}) : { title: d === 7 ? 'Inside Story' : 'Teacher’s notes', body: d === 7 ? ld.inside : ld.teacher };
  const done = d < 7 && (S.ss[qkey(qid, n)] || [])[d];
  return `${top('Lesson ' + n, back)}
  <div class="reader-tools"><span>Reading text</span><div class="row"><button class="ic" type="button" data-reading-size="-2" aria-label="Smaller lesson text">${I('aminus')}</button><button class="ic" type="button" data-reading-size="2" aria-label="Larger lesson text">${I('aplus')}</button></div></div>
  <nav class="tabs" aria-label="Lesson days">${['Sabbath','Sunday','Monday','Tuesday','Wednesday','Thursday','Friday'].map((label,i) => `<a class="chip" href="#${pre}${i}"${i === d ? ' aria-current="page"' : ''}>${label}</a>`).join('')}</nav>
  ${cur ? '' : `<span class="mute sm" style="margin:-4px 8px 0">${esc(qid.replace(/^(\d{4})-(Q\d)$/, '$2 $1'))}${qd && qd.title ? ' · ' + esc(str(qd.title, 160)) : ''}</span>`}
  <article class="gs card col fade" style="border-radius:16px;padding:24px;gap:12px">
    <span class="lab">${d < 7 ? DAYN[d] : 'Lesson ' + n}${d < 7 && ws ? ' · ' + fmtD(ws + d * DAY, true).replace(/^[^,]+, /, '') : ''}</span>
    <h2 class="serif" style="font-size:25px;font-weight:500;line-height:1.25">${esc(str(dy.title || ld.title, 200))}</h2>
    ${d === 0 && ld.memory ? `<div class="col" style="gap:4px;padding:12px 16px;border-radius:16px;background:var(--soft)"><span class="lab">Memory text</span><span class="serif" style="font-size:16px;line-height:1.55">${inline(str(ld.memory, 800))}</span></div>` : ''}
    <div class="lesson" id="lb" style="font-size:${S.fs}px">${md(str(dy.body, 120000)) || '<p class="mute">Daily reading text was not included in this import.</p>'}</div>
  </article>
  ${lessonResources(ld)}
  ${d < 7 ? `<button class="btn ${done ? 'gl' : ''}" id="ldone">${done ? I('check') + ' Studied' : 'Mark as studied'}</button>` : ''}
  <div class="row">${d > 0 && d < 7 ? `<a class="btn gl sp" href="#${pre}${d - 1}">${I('left')} ${DAYN[d - 1].split(' ')[0]}</a>` : ''}${d < 6 ? `<a class="btn gl sp" href="#${pre}${d + 1}">${DAYN[d + 1].split(' ')[0]} ${I('chev')}</a>` : ''}</div>
  ${ld.inside || ld.teacher ? `<div class="g list">${ld.inside ? `<a class="li" href="#${pre}7"><span class="sp t">Inside Story</span>${chev}</a>` : ''}${ld.teacher ? `<a class="li" href="#${pre}8"><span class="sp t">Teacher’s notes</span>${chev}</a>` : ''}</div>` : ''}
  ${qd && qd.notice ? `<p class="mute xs" style="margin:0 8px">${esc(str(qd.notice, 600))}</p>` : ''}`;
}
function wireDay(qid, n, d) {
  app.querySelectorAll('[data-reading-size]').forEach(button => { button.onclick = () => { S.fs = Math.max(16, Math.min(30, S.fs + Number(button.dataset.readingSize))); save(); render(true); }; });
  const lb = document.getElementById('lb'); if (lb) wireRefs(lb);
  const b = document.getElementById('ldone'); if (!b) return;
  b.onclick = () => { const k = qkey(qid, n), w = S.ss[k] || (S.ss[k] = []); w[d] = !w[d]; save(); render(); };
}
function vSsDay(n, d) {
  const ld = LIVE.lessons[pad2(n)];
  if (!ld) return `${top('Lesson', 'lessons')}<div class="g card">${CONNECTED ? 'This lesson has not been added yet.' : 'Loading the lesson…'}</div>`;
  return dayHtml(LIVE.qid, LIVE.quarter, ld, n, d, true);
}
function afterSsDay(n, d) { if (LIVE.lessons[pad2(n)]) wireDay(LIVE.qid, n, d); }
/* archive: any other quarter, read on demand */
function vSsQ(qid) { return `${top(esc(qid.replace(/^(\d{4})-(Q\d)$/, '$2 $1')), 'lessons')}${ReadingOffline.controls('quarter',qid)}<div id="sq" class="col" style="gap:16px"><p class="mute">${DB ? 'Loading…' : 'The lesson archive is not reachable right now.'}</p></div>`; }
async function afterSsQ(qid) {
  ReadingOffline.bind(app);
  if (!DB) return; const box = document.getElementById('sq');
  try {
    const qs = await DB.doc('quarters/' + qid).get(), ls = await DB.collection(`quarters/${qid}/lessons`).get(); if (!box.isConnected) return;
    if (!qs.exists) { box.innerHTML = '<div class="g card">This quarter is not in the archive.</div>'; return; }
    const q = qs.data(), st = Date.parse((q.start || '') + 'T00:00:00Z');
    const docs = ls.docs.slice().sort((a, b) => a.id < b.id ? -1 : 1);
    box.innerHTML = `${q.title ? `<div class="gs card"><h2 class="serif" style="font-size:22px;font-weight:500">${esc(str(q.title, 200))}</h2></div>` : ''}
      <div class="g list">${docs.length ? docs.map(d => { const x = d.data(), n = +d.id, w = S.ss[qkey(qid, n)] || []; return `<a class="li" href="#ssx-${esc(qid)}-${n}-0"><span class="num">${pad2(n)}</span><div class="col sp" style="gap:2px"><span class="t">${esc(str(x.title, 160))}</span><span class="mute xs">${isNaN(st) ? '' : fmtD(st + (n - 1) * 7 * DAY) + ' – ' + fmtD(st + (n - 1) * 7 * DAY + 6 * DAY)}${w.filter(Boolean).length ? ' · ' + w.filter(Boolean).length + ' of 7 studied' : ''}</span></div>${chev}</a>`; }).join('') : '<p class="mute sm" style="padding:12px 0">No lessons in this quarter yet.</p>'}</div>
      ${q.notice ? `<p class="mute xs" style="margin:0 8px">${esc(str(q.notice, 600))}</p>` : ''}`;
  } catch (e) { if (box.isConnected) box.innerHTML = '<div class="g card">Could not load this quarter.</div>'; }
}
function vSsX(qid, n) { return `${top('Lesson ' + n, 'ssq-' + qid)}<div class="g card mute">${DB ? 'Loading…' : 'The lesson archive is not reachable right now.'}</div>`; }
async function afterSsX(qid, n, d) {
  if (!DB) return; const h = location.hash;
  try {
    const [qs, ls] = await Promise.all([DB.doc('quarters/' + qid).get(), DB.doc(`quarters/${qid}/lessons/${pad2(n)}`).get()]);
    if (location.hash !== h) return;
    if (!ls.exists) { app.innerHTML = `${top('Lesson ' + n, 'ssq-' + qid)}<div class="g card">This lesson is not in the archive.</div>`; return; }
    app.innerHTML = dayHtml(qid, qs.exists ? qs.data() : null, ls.data(), n, d, false); wireDay(qid, n, d);
  } catch (e) { if (location.hash === h) app.innerHTML = `${top('Lesson ' + n, 'ssq-' + qid)}<div class="g card">Could not load this lesson.</div>`; }
}

/* ---------- ADMIN (editors only; the database refuses writes from anyone else) ---------- */
const need = () => !ADMIN ? `${top('Admin', 'settings')}<div class="g card">Only the church's app editors can open this page.${LOCAL && !HOSTED ? ' Sign in with the editor password in Settings.' : ''}</div>` : !DB ? `${top('Admin', 'settings')}<div class="g card">The church database is not reachable right now. Check your connection and reload.</div>` : '';
const fld = (id, label, val, ph, type) => `<label class="lab" for="${id}">${label}</label><input id="${id}" class="g ain" type="${type || 'text'}" value="${esc(val == null ? '' : val)}" placeholder="${esc(ph || '')}">`;
const area = (id, label, val, ph, rows) => `<label class="lab" for="${id}">${label}</label><textarea id="${id}" rows="${rows || 4}" placeholder="${esc(ph || '')}">${esc(val || '')}</textarea>`;
const val = id => { const el = document.getElementById(id); return el ? el.value.trim() : ''; };
const failMsg = e => toast(e && e.code === 'quota_exceeded' ? 'Storage is full: delete old quarters first' : e && e.code === 'invalid_argument' ? 'Not allowed: only editors can save' : 'Could not save. Try again.');
async function saveDoc(path, data, btn) { if (btn) { btn.disabled = true; btn.dataset.t = btn.textContent; btn.textContent = 'Saving…'; } try { await DB.doc(path).set(data); toast('Saved'); return true; } catch (e) { failMsg(e); return false; } finally { if (btn) { btn.disabled = false; btn.textContent = btn.dataset.t; } } }
function confirmSheet(msg, yes, fn) { sheet(`<h2>${esc(msg)}</h2><div class="row"><button class="btn gl sp" data-close>Cancel</button><button class="btn sp" id="cy">${esc(yes)}</button></div>`, r => { r.querySelector('#cy').onclick = () => { close(); fn(); }; }); }
const dmy = s => { const m = String(s || '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/); return m ? `${m[3]}-${pad2(m[2])}-${pad2(m[1])}` : ''; };
function front(txt) { const m = String(txt).replace(/\r/g, '').match(/^﻿?---\s*\n([\s\S]*?)\n---\s*\n?/); const fm = {}; let body = String(txt); if (m) { m[1].split('\n').forEach(l => { const k = l.match(/^\s*([A-Za-z_]+):\s*(.*)$/); if (k) fm[k[1]] = k[2].trim().replace(/^["']|["']$/g, ''); }); body = body.slice(m[0].length); } return { fm, body: body.trim() }; }
const readFile = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsText(f); });

function vAdmin() {
  return need() || `${top('Church admin', 'settings')}<a class="btn gl" href="#admin-analytics">App usage dashboard</a>
  <p class="mute sm" style="margin:0 8px">${LOCAL && !HOSTED ? 'What you add here is saved on the computer running the app and shows for everyone who opens it.' : 'What you add here is saved online and shows for every member straight away.'}</p>
  <div class="g list">
    <a class="li" href="#admin-lessons">${I('lesson')}<div class="col sp" style="gap:2px"><span class="t">Sabbath School lessons</span><span class="mute xs">Quarters, weekly lessons, daily readings</span></div>${chev}</a>
    <a class="li" href="#admin-church">${I('home')}<div class="col sp" style="gap:2px"><span class="t">Church details</span><span class="mute xs">Pastor, contacts, service times, giving codes, livestream</span></div>${chev}</a>
    <a class="li" href="#admin-events">${I('cal')}<div class="col sp" style="gap:2px"><span class="t">Events</span><span class="mute xs">${(C.events || []).length} on the calendar</span></div>${chev}</a>
    <a class="li" href="#admin-prayers">${I('heart')}<div class="col sp"><span class="t">Private prayer inbox</span><span class="mute xs">Prayer requests and thanksgivings · admin only</span></div>${chev}</a>
    <a class="li" href="#community">${I('community')}<div class="col sp"><span class="t">Community</span><span class="mute xs">Announcements, flyers and photo albums</span></div>${chev}</a>
    <a class="li" href="#admin-hymns">${I('music')}<div class="col sp" style="gap:2px"><span class="t">Hymns</span><span class="mute xs">Add hymns to the hymnal</span></div>${chev}</a>
  </div>`;
}

/* importing lesson files: whole folders, picked or dragged; .yml files are optional */
const ymlFm = txt => front('---\n' + String(txt).replace(/^﻿?---\s*\n/, '').replace(/\n---\s*$/, '').replace(/^\s+/gm, '') + '\n---\n').fm;
const LESSON_FILE = /\.(md|ya?ml|txt)$/i;
function lessonFrom(files) {
  const l = { title: '', memory: '', days: Array.from({ length: 7 }, () => ({ title: '', body: '' })), inside: '', teacher: '' };
  let got = 0, ytitle = '';
  for (const f of files) {
    const name = f.name.toLowerCase(); let m;
    if ((m = name.match(/^0?([1-7])\.md$/))) {
      const i = +m[1] - 1, { fm, body } = front(f.text); l.days[i] = { title: fm.title || '', body }; got++;
      if (i === 0) { const mm = body.match(/>\s*(?:<p>)?\s*Memory Text:?\s*(?:<\/p>)?\s*\n((?:>.*\n?)+)/i); if (mm) l.memory = mm[1].split('\n').map(x => x.replace(/^>\s?/, '').replace(/<[^>]+>/g, '').trim()).filter(Boolean).join(' '); if (fm.title) l.title = l.title || fm.title; }
    } else if (/^info\.ya?ml$/.test(name)) { const fm = ymlFm(f.text); if (fm.title) ytitle = fm.title; }
    else if (name.startsWith('inside-story')) { l.inside = front(f.text).body; got++; }
    else if (name.startsWith('teacher-comments')) { l.teacher = front(f.text).body; got++; }
  }
  if (ytitle) l.title = ytitle;
  l.got = got; return l;
}
/* collect files without reading them; only the chosen quarter's files are read later */
function gatherInput(list) { return list.filter(f => LESSON_FILE.test(f.name) && f.size <= 3e6).map(f => ({ name: f.name, path: f.webkitRelativePath || f.name, file: f })); }
async function gatherDrop(dt) {
  const entries = [...(dt.items || [])].map(i => i.webkitGetAsEntry && i.webkitGetAsEntry()).filter(Boolean);
  if (!entries.length) return gatherInput([...dt.files]);
  const files = [];
  const walk = async (entry, pre) => {
    if (entry.isFile) { if (LESSON_FILE.test(entry.name)) { const f = await new Promise((res, rej) => entry.file(res, rej)); if (f.size <= 3e6) files.push({ name: f.name, path: pre + f.name, file: f }); } }
    else if (entry.isDirectory) { const r = entry.createReader(); let batch; do { batch = await new Promise((res, rej) => r.readEntries(res, rej)); for (const e of batch) await walk(e, pre + entry.name + '/'); } while (batch.length); }
  };
  for (const e of entries) await walk(e, '');
  return files;
}
async function loadTexts(list, st) {
  let i = 0;
  for (const e of list) { if (e.text == null) e.text = await readFile(e.file); i++; if (st && (i % 10 === 0 || i === list.length)) st.textContent = `Reading ${i} of ${list.length} files…`; }
  return list;
}
/* find standard-edition quarter folders (e.g. 2026-04), wherever they sit inside what was chosen */
function findQuarters(list) {
  const map = new Map();
  for (const e of list) {
    const s = e.path.split('/');
    for (let k = 0; k < s.length - 1; k++) if (/^\d{4}-0[1-4]$/.test(s[k])) {
      const key = s.slice(0, k + 1).join('/');
      if (!map.has(key)) map.set(key, { key, name: s[k], lang: k > 0 && /^[a-z]{2,3}$/.test(s[k - 1]) ? s[k - 1] : '', files: [], lessons: new Set() });
      const q = map.get(key); q.files.push(e); if (/^\d{2}$/.test(s[k + 1] || '') && k + 2 < s.length) q.lessons.add(s[k + 1]);
      break;
    }
  }
  return [...map.values()].filter(q => q.lessons.size);
}
const qName = q => { const m = q.name.match(/^(\d{4})-0(\d)$/); return m ? `Q${m[2]} ${m[1]}` : q.name; };
const dropZone = (id, label, hint) => `<div class="drop" id="${id}"><span style="font-weight:500;font-size:16px">${label}</span><span class="mute sm">${hint}</span>
  <div class="row" style="justify-content:center;flex-wrap:wrap;gap:8px"><label class="btn" style="cursor:pointer">${I('lib')} Choose folder<input type="file" webkitdirectory directory multiple hidden data-pick></label><label class="btn gl" style="cursor:pointer">Choose files<input type="file" multiple accept=".md,.yml,.yaml,.txt" hidden data-pick></label></div>
  <span class="sm" data-st style="font-weight:500"></span></div>`;
function wireDrop(id, onFiles) {
  const z = document.getElementById(id); if (!z) return;
  const st = z.querySelector('[data-st]');
  const take = async get => { st.textContent = 'Looking through the folder…'; try { const files = await get(); st.textContent = files.length ? '' : 'No lesson files (.md) were found in what you chose.'; if (files.length) await onFiles(files, st); } catch (e) { st.textContent = 'Could not read those files. Try again, or try from a computer.'; } };
  z.querySelectorAll('[data-pick]').forEach(inp => { inp.onchange = () => { const list = [...inp.files]; inp.value = ''; take(() => gatherInput(list)); }; });
  z.addEventListener('dragover', e => { e.preventDefault(); z.classList.add('over'); });
  z.addEventListener('dragleave', () => z.classList.remove('over'));
  z.addEventListener('drop', e => { e.preventDefault(); z.classList.remove('over'); const dt = e.dataTransfer; take(() => gatherDrop(dt)); });
}
function quarterFrom(files) {
  const groups = {}; let info = null, qname = '';
  for (const f of files) {
    const dirs = f.path.split('/').slice(0, -1); let li = -1;
    for (let k = dirs.length - 1; k >= 0; k--) if (/^\d{1,2}$/.test(dirs[k])) { li = k; break; }
    if (li >= 0) { const n = +dirs[li]; if (n >= 1 && n <= 14) { (groups[n] || (groups[n] = [])).push(f); if (!qname && li > 0) qname = dirs[li - 1]; } }
    else if (/^info\.ya?ml$/i.test(f.name) && (!info || dirs.length < info.depth)) info = { text: f.text, depth: dirs.length, dir: dirs[dirs.length - 1] || '' };
  }
  const fm = info ? ymlFm(info.text) : {};
  const lessons = Object.keys(groups).map(Number).sort((a, b) => a - b).map(n => Object.assign(lessonFrom(groups[n]), { n })).filter(l => l.got);
  let y = 0, q = 0; const m = (qname || (info && info.dir) || '').match(/^(\d{4})-0?([1-4])$/); if (m) { y = +m[1]; q = +m[2]; }
  const sd = dmy(fm.start_date);
  if (!y && sd) { const d = new Date(sd + 'T00:00:00Z'), mo = d.getUTCMonth(); y = mo === 11 ? d.getUTCFullYear() + 1 : d.getUTCFullYear(); q = mo === 11 ? 1 : Math.floor((mo + 1) / 3) + 1; }
  return { lessons, y, q, title: fm.title || '', start: sd || (y ? new Date(lessonStartFor(y, q)).toISOString().slice(0, 10) : '') };
}
const lessonDoc = l => ({ n: l.n, title: l.title || ('Lesson ' + l.n), memory: l.memory, days: l.days, inside: l.inside, teacher: l.teacher });
async function saveLessons(qid, lessons, st) {
  let i = 0;
  for (const l of lessons) {
    i++; st.textContent = `Saving lesson ${l.n} (${i} of ${lessons.length})…`;
    const data = lessonDoc(l);
    if (JSON.stringify(data).length > 250000) { toast(`Lesson ${l.n} is too long to save; it was skipped`); continue; }
    await DB.doc(`quarters/${qid}/lessons/${pad2(l.n)}`).set(data);
    await new Promise(r => setTimeout(r, 250));
  }
  st.textContent = '';
}

/* quarters */
function vAdminLessons() {
  const L = lessonInfo();
  return need() || `${top('Lessons', 'admin')}
  <div class="gs card col" style="border-radius:16px;gap:12px"><h2>Import a whole quarter</h2>
    ${dropZone('qdrop', 'Drag the quarter folder here', 'For example the folder named 2026-04 with the lesson folders 01 to 13 inside. Titles, dates and all the days fill in by themselves.')}
    <div id="qprev" class="col" style="gap:8px"></div></div>
  <div class="g list" id="ql"><p class="mute sm">Loading quarters…</p></div>
  <details class="g card"><summary style="font-weight:500;cursor:pointer;min-height:28px">Or add a quarter by hand</summary><div class="col" style="gap:8px;margin-top:12px">
    <div class="grid g2"><div class="col">${fld('qy', 'Year', L.y, '', 'number')}</div><div class="col"><label class="lab" for="qq">Quarter</label><select id="qq" class="g ain">${[1, 2, 3, 4].map(q => `<option value="${q}"${q === L.q ? ' selected' : ''}>Q${q}</option>`).join('')}</select></div></div>
    ${fld('qt', 'Quarter title', '', 'e.g. the title on the quarterly cover')}
    ${fld('qs', 'Lesson 1 starts (a Saturday)', new Date(lessonStartFor(L.y, L.q)).toISOString().slice(0, 10), '', 'date')}
    ${area('qn', 'Copyright notice shown to members', '© General Conference of Seventh-day Adventists®. Used by permission.', '', 2)}
    <button class="btn" id="qsave">Create quarter</button>
  </div></details>`;
}
function lessonStartFor(y, q) { const s = new Date(Date.UTC(y, (q - 1) * 3, 1)); return s.getTime() - ((s.getUTCDay() + 1) % 7) * DAY; }
async function afterAdminLessons() {
  if (!ADMIN || !DB) return;
  const ql = document.getElementById('ql');
  const syncStart = () => { const y = +val('qy'), q = +val('qq'); if (y > 2000) document.getElementById('qs').value = new Date(lessonStartFor(y, q)).toISOString().slice(0, 10); };
  document.getElementById('qy').onchange = syncStart; document.getElementById('qq').onchange = syncStart;
  wireDrop('qdrop', async (files, st0) => {
    const box = document.getElementById('qprev');
    const proceed = async list => { box.innerHTML = '<span class="sm" id="rst" style="font-weight:500">Reading files…</span>'; await loadTexts(list, document.getElementById('rst')); show(quarterFrom(list)); };
    const qs = findQuarters(files);
    if (qs.length > 1) {
      const cur = lessonInfo(), curName = `${cur.y}-0${cur.q}`;
      let opts = qs.slice().sort((a, b) => ((b.lang === 'en') - (a.lang === 'en')) || (a.name < b.name ? 1 : -1));
      const langs = new Set(opts.map(q => q.lang)); if (langs.size > 1 && langs.has('en')) opts = opts.filter(q => q.lang === 'en');
      box.innerHTML = `<div class="col" style="gap:8px;padding-top:8px;border-top:1px solid var(--line)"><span style="font-weight:500">That folder holds ${qs.length} quarters. Which one do you want?</span>${langs.size > 1 && langs.has('en') ? '<span class="mute xs">Showing the English ones.</span>' : ''}
        <span class="mute xs">${opts.some(q => q.name === curName) ? '' : 'This quarter (' + qName({ name: curName }) + ') is not in that folder.'}</span>
        <div class="g list" style="max-height:360px;overflow-y:auto">${opts.slice(0, 80).map((q, i) => `<button class="li" data-qi="${i}"><span class="sp t">${esc(qName(q))}${q.name === curName ? ' · this quarter' : ''}</span><span class="mute xs">${q.lessons.size} lessons${q.lang ? ' · ' + esc(q.lang) : ''}</span>${chev}</button>`).join('')}</div></div>`;
      box.querySelectorAll('[data-qi]').forEach(b => b.onclick = () => proceed(opts[+b.dataset.qi].files));
      box.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    await proceed(qs.length === 1 ? qs[0].files : files);
  });
  function show(P) {
    const box = document.getElementById('qprev');
    if (!P.lessons.length) { box.innerHTML = '<p class="sm" style="margin:0;font-weight:500">No lessons were found. Choose the quarter folder itself, the one that holds the folders 01, 02, 03 and so on.</p>'; return; }
    const L0 = lessonInfo();
    box.innerHTML = `<div class="col" style="gap:8px;padding-top:8px;border-top:1px solid var(--line)"><span style="font-weight:500">${P.lessons.length} lesson${P.lessons.length === 1 ? '' : 's'} found</span>
      <span class="mute xs">${P.lessons.map(l => esc(pad2(l.n) + ' ' + str(l.title, 60))).join(' · ')}</span>
      <div class="grid g2"><div class="col">${fld('iy', 'Year', P.y || L0.y, '', 'number')}</div><div class="col"><label class="lab" for="iq">Quarter</label><select id="iq" class="g ain">${[1, 2, 3, 4].map(q => `<option value="${q}"${q === (P.q || L0.q) ? ' selected' : ''}>Q${q}</option>`).join('')}</select></div></div>
      ${fld('it', 'Quarter title', P.title)}${fld('is', 'Lesson 1 starts (a Saturday)', P.start || new Date(lessonStartFor(L0.y, L0.q)).toISOString().slice(0, 10), '', 'date')}
      ${area('in', 'Copyright notice shown to members', '© General Conference of Seventh-day Adventists®. Used by permission.', '', 2)}
      <button class="btn" id="igo">Import ${P.lessons.length} lesson${P.lessons.length === 1 ? '' : 's'}</button><span class="mute xs" id="ist"></span></div>`;
    box.scrollIntoView({ behavior: 'smooth', block: 'start' });
    document.getElementById('igo').onclick = async e => {
      const y = +val('iy'), q = +val('iq'), start = val('is'), qid = qidOf(y, q), btn = e.currentTarget;
      if (!(y > 2000) || !start) { toast('Add the year and start date'); return; }
      if (new Date(start + 'T00:00:00Z').getUTCDay() !== 6) { toast('Lesson 1 should start on a Saturday'); return; }
      const run = async () => { btn.disabled = true; const st = document.getElementById('ist');
        try { st.textContent = 'Saving the quarter…'; await DB.doc('quarters/' + qid).set({ year: y, q, title: val('it'), start, notice: val('in') }); await saveLessons(qid, P.lessons, st); toast('Quarter imported'); go('admin-q-' + qid); }
        catch (err) { failMsg(err); btn.disabled = false; st.textContent = 'Stopped. Lessons saved so far are kept; import again to finish.'; } };
      let exists = false; try { exists = (await DB.doc('quarters/' + qid).get()).exists; } catch (err) {}
      if (exists) confirmSheet(`${qid} already exists. Replace its details and any lessons with the same numbers?`, 'Replace', run); else run();
    };
  }
  document.getElementById('qsave').onclick = async e => { const y = +val('qy'), q = +val('qq'), start = val('qs');
    if (!(y > 2000) || !start) { toast('Add the year and start date'); return; }
    if (new Date(start + 'T00:00:00Z').getUTCDay() !== 6) { toast('Lesson 1 should start on a Saturday'); return; }
    if (await saveDoc('quarters/' + qidOf(y, q), { year: y, q, title: val('qt'), start, notice: val('qn') }, e.currentTarget)) go('admin-q-' + qidOf(y, q)); };
  try { const qs = await DB.collection('quarters').get(); if (!ql.isConnected) return;
    const docs = qs.docs.slice().sort((a, b) => a.id < b.id ? 1 : -1);
    ql.innerHTML = docs.length ? `<div class="row" style="padding:16px 0 8px"><h2 class="sp">Quarters</h2></div>` + docs.map(d => { const x = d.data(); return `<a class="li" href="#admin-q-${esc(d.id)}"><span class="num" style="width:auto;padding-right:8px">${esc(d.id)}</span><span class="sp t">${esc(str(x.title, 160) || 'Untitled quarter')}</span>${chev}</a>`; }).join('')
      : '<p class="mute sm" style="padding:8px 0">No quarters yet. Add the current quarter below.</p>';
  } catch (e) { ql.innerHTML = '<p class="mute sm">Could not load quarters.</p>'; }
}

/* one quarter */
function vAdminQuarter(qid) {
  return need() || `${top(esc(qid), 'admin-lessons')}<div id="qa" class="col" style="gap:16px"><p class="mute">Loading…</p></div>`;
}
async function afterAdminQuarter(qid) {
  if (!ADMIN || !DB) return;
  const box = document.getElementById('qa');
  let q, lessons;
  try { const s = await DB.doc('quarters/' + qid).get(); if (!s.exists) { box.innerHTML = '<div class="g card">This quarter does not exist.</div>'; return; } q = s.data();
    lessons = {}; (await DB.collection(`quarters/${qid}/lessons`).get()).docs.forEach(d => { lessons[d.id] = d.data(); }); } catch (e) { box.innerHTML = '<div class="g card">Could not load this quarter.</div>'; return; }
  if (!box.isConnected) return;
  const st = Date.parse((q.start || '') + 'T00:00:00Z');
  box.innerHTML = `<div class="g list"><div class="row" style="padding:16px 0 8px"><h2 class="sp">Weekly lessons</h2><span class="mute xs">${Object.keys(lessons).length} added</span></div>
    ${Array.from({ length: 14 }, (_, i) => { const n = i + 1, l = lessons[pad2(n)]; return `<a class="li" href="#admin-l-${esc(qid)}-${n}"><span class="num">${pad2(n)}</span><div class="col sp" style="gap:2px"><span class="t">${l ? esc(str(l.title, 160)) : (n === 14 ? 'Lesson 14 (only some quarters)' : 'Not added yet')}</span><span class="mute xs">${isNaN(st) ? '' : fmtD(st + i * 7 * DAY) + ' – ' + fmtD(st + i * 7 * DAY + 6 * DAY)}</span></div>${l ? I('check', 'chev') : I('chev', 'chev')}</a>`; }).join('')}</div>
  <div class="gs card col" style="border-radius:16px;gap:12px"><h2>Add or update lessons from a folder</h2>${dropZone('qadd', 'Drag lesson folders here', 'The whole quarter folder, or one or more lesson folders (01, 02…). Lessons with the same number are replaced.')}<span class="mute xs" id="qast"></span></div>
  <div class="gs card col" style="border-radius:16px;gap:8px"><h2>Quarter details</h2>
    ${fld('qt', 'Quarter title', q.title || '')}${fld('qs', 'Lesson 1 starts (a Saturday)', q.start || '', '', 'date')}${area('qn', 'Copyright notice shown to members', q.notice || '', '', 2)}
    <button class="btn" id="qsave">Save details</button><button class="btn gl" id="qdel">Delete this quarter</button></div>`;
  document.getElementById('qsave').onclick = e => { const start = val('qs'); if (start && new Date(start + 'T00:00:00Z').getUTCDay() !== 6) { toast('Lesson 1 should start on a Saturday'); return; } saveDoc('quarters/' + qid, Object.assign({}, q, { title: val('qt'), start, notice: val('qn') }), e.currentTarget); };
  wireDrop('qadd', async files => { const st = document.getElementById('qast'), qs = findQuarters(files), want = qid.replace(/-Q(\d)$/, '-0$1');
    let list = files; if (qs.length) { const pick = qs.find(q => q.name === want && (q.lang === 'en' || !q.lang)) || qs.find(q => q.name === want) || (qs.length === 1 ? qs[0] : null); if (!pick) { st.textContent = `That folder does not hold ${qid}. Choose that quarter's own folder.`; return; } list = pick.files; }
    await loadTexts(list, st); const P = quarterFrom(list);
    if (!P.lessons.length) { st.textContent = 'No lessons found. Choose folders named 01, 02 and so on.'; return; }
    try { await saveLessons(qid, P.lessons, st); toast(`${P.lessons.length} lesson${P.lessons.length === 1 ? '' : 's'} saved`); render(); } catch (err) { failMsg(err); st.textContent = 'Stopped. Lessons saved so far are kept.'; } });
  document.getElementById('qdel').onclick = () => confirmSheet(`Delete ${qid} and all ${Object.keys(lessons).length} of its lessons? This cannot be undone.`, 'Delete', async () => {
    try { for (const k of Object.keys(lessons)) await DB.doc(`quarters/${qid}/lessons/${k}`).delete(); await DB.doc('quarters/' + qid).delete(); toast('Deleted'); go('admin-lessons'); } catch (e) { failMsg(e); } });
}

/* one lesson */
function vAdminLesson(qid, n) {
  return need() || `${top('Lesson ' + n, 'admin-q-' + esc(qid))}<div id="la" class="col" style="gap:16px"><p class="mute">Loading…</p></div>`;
}
async function afterAdminLesson(qid, n) {
  if (!ADMIN || !DB) return;
  const box = document.getElementById('la'), path = `quarters/${qid}/lessons/${pad2(n)}`;
  let l = {}, exists = false;
  try { const s = await DB.doc(path).get(); if (s.exists) { l = s.data(); exists = true; } } catch (e) { box.innerHTML = '<div class="g card">Could not load this lesson.</div>'; return; }
  if (!box.isConnected) return;
  const days = Array.from({ length: 7 }, (_, i) => (l.days || [])[i] || { title: '', body: '' });
  box.innerHTML = `<div class="gs card col" style="border-radius:16px;gap:8px">
      <h2>Import this lesson</h2>
      ${dropZone('ldrop', 'Drag the lesson folder here', 'For example the folder 10. Only the .md files are needed. The form below fills in; check it, then save.')}
    </div>
    <div class="g card col" style="gap:8px">${fld('lt', 'Lesson title', l.title || '')}${area('lm', 'Memory text', l.memory || '', 'The verse, with its reference', 3)}</div>
    ${days.map((d, i) => `<details class="g card" ${i === 0 && !exists ? 'open' : ''}><summary style="font-weight:500;cursor:pointer;min-height:28px">${DAYN[i]}${d.title ? ' · ' + esc(str(d.title, 80)) : ''}</summary><div class="col" style="gap:8px;margin-top:12px">${fld('dt' + i, 'Title', d.title || '')}${area('db' + i, 'Reading', d.body || '', 'Paste the day’s text. Blank lines start new paragraphs; ### makes a heading; > makes a quote; **bold**. Bible references like John 3:16 become tappable.', 12)}</div></details>`).join('')}
    <details class="g card"><summary style="font-weight:500;cursor:pointer">Inside Story (optional)</summary><div class="col" style="margin-top:12px">${area('li', 'Inside Story', l.inside || '', '', 10)}</div></details>
    <details class="g card"><summary style="font-weight:500;cursor:pointer">Teacher’s notes (optional, editors only)</summary><div class="col" style="margin-top:12px">${area('lte', 'Teacher’s notes', l.teacher || '', '', 10)}</div></details>
    <button class="btn" id="lsave">${exists ? 'Save changes' : 'Save lesson'}</button>
    ${exists ? `<button class="btn gl" id="ldel">Delete this lesson</button>` : ''}`;
  wireDrop('ldrop', async (files, st) => {
    const qs = findQuarters(files), want = qid.replace(/-Q(\d)$/, '-0$1');
    let list = files; if (qs.length) { const pick = qs.find(q => q.name === want && (q.lang === 'en' || !q.lang)) || qs.find(q => q.name === want) || qs[0]; list = pick.files; }
    const dirOf = f => f.path.split('/').slice(0, -1).pop() || '';
    const mine = list.filter(f => dirOf(f) === pad2(n) || dirOf(f) === String(n));
    const loose = list.filter(f => !/^\d{1,2}$/.test(dirOf(f)));
    const ldirs = new Set(list.map(dirOf).filter(d => /^\d{1,2}$/.test(d)));
    const use = mine.length ? mine : ldirs.size === 1 ? list.filter(f => /^\d{1,2}$/.test(dirOf(f))) : loose.filter(f => /^0?[1-7]\.md$|^inside-story|^teacher-comments|^info\.ya?ml$/i.test(f.name)).slice(0, 12);
    await loadTexts(use, st);
    const l2 = lessonFrom(use);
    if (!l2.got) { toast('No lesson files found (01.md to 07.md)'); return; }
    document.getElementById('lt').value = l2.title; document.getElementById('lm').value = l2.memory;
    l2.days.forEach((d, i) => { document.getElementById('dt' + i).value = d.title; document.getElementById('db' + i).value = d.body; });
    document.getElementById('li').value = l2.inside; document.getElementById('lte').value = l2.teacher;
    toast('Filled in. Check, then save.');
  });
  document.getElementById('lsave').onclick = async e => {
    const data = { ...l, n, title: val('lt'), memory: val('lm'), days: days.map((_, i) => ({ title: val('dt' + i), body: val('db' + i) })), inside: val('li'), teacher: val('lte') };
    if (!data.title) { toast('Add the lesson title'); return; }
    const size = JSON.stringify(data).length; if (size > 250000) { toast('This lesson is too long to save in one go'); return; }
    if (await saveDoc(path, data, e.currentTarget)) go('admin-q-' + qid);
  };
  const del = document.getElementById('ldel'); if (del) del.onclick = () => confirmSheet(`Delete lesson ${n}? This cannot be undone.`, 'Delete', async () => { try { await DB.doc(path).delete(); toast('Deleted'); go('admin-q-' + qid); } catch (err) { failMsg(err); } });
}

/* church details */
function vAdminChurch() {
  return need() || `${top('Church details', 'admin')}
  <div class="g card col" style="gap:8px"><h2>People and contacts</h2>
    ${fld('cp', 'Pastor or chaplain’s name', C.pastor)}${fld('cr', 'Their title', C.pastorRole)}${fld('cph', 'Phone', C.phone, '+256 …', 'tel')}${fld('cw', 'WhatsApp', C.whatsapp, '+256 …', 'tel')}${fld('ce', 'Email', C.email, '', 'email')}</div>
  <div class="g card col" style="gap:8px"><h2>Giving and livestream</h2>
    ${fld('cm', 'MTN MoMo pay code', C.momo)}${fld('ca', 'Airtel Money pay code', C.airtel)}${fld('cl', 'Livestream link (https://…)', C.livestream, 'https://www.youtube.com/@…', 'url')}</div>
  <div class="g card col" style="gap:8px"><h2>Weekly services</h2><div id="sch" class="col" style="gap:8px">${C.schedule.map((s, i) => schRow(s, i)).join('')}</div><button class="btn gl" id="addrow">Add a service</button></div>
  <div class="g card col" style="gap:8px"><h2>This Sabbath's hymns</h2><span class="mute xs">Hymn numbers for the opening hymn, hymn of praise and closing hymn.</span>
    <div class="grid g3">${[0, 1, 2].map(i => `<input id="sh${i}" class="g ain" type="number" inputmode="numeric" aria-label="${['Opening', 'Praise', 'Closing'][i]} hymn number" value="${esc((C.serviceHymns || [])[i] || '')}" placeholder="${['Opening', 'Praise', 'Closing'][i]}">`).join('')}</div></div>
  <div class="g card col" style="gap:8px">${area('cmin', 'Ministries (one per line)', C.ministries.join('\n'), '', 6)}</div>
  <button class="btn" id="csave">Save church details</button>`;
}
const schRow = (s, i) => `<div class="grid" style="grid-template-columns:minmax(0,1.3fr) minmax(0,1fr) minmax(0,.8fr) 44px;gap:8px" data-row><input class="g ain" aria-label="Service name" value="${esc(s[0])}" placeholder="Service"><input class="g ain" aria-label="Day" value="${esc(s[1])}" placeholder="Day"><input class="g ain" aria-label="Time" value="${esc(s[2])}" placeholder="Time"><button class="ic" data-rm aria-label="Remove">${I('x')}</button></div>`;
function afterAdminChurch() {
  if (!ADMIN || !DB) return;
  const sch = document.getElementById('sch');
  sch.onclick = e => { const b = e.target.closest('[data-rm]'); if (b) b.closest('[data-row]').remove(); };
  document.getElementById('addrow').onclick = () => sch.insertAdjacentHTML('beforeend', schRow(['', '', ''], 0));
  document.getElementById('csave').onclick = e => {
    const lv = val('cl'); if (lv && !okUrl(lv)) { toast('The livestream link must start with https://'); return; }
    const data = { pastor: val('cp'), pastorRole: val('cr') || C0.pastorRole, phone: val('cph'), whatsapp: val('cw'), email: val('ce'), momo: val('cm'), airtel: val('ca'), livestream: lv,
      schedule: [...sch.querySelectorAll('[data-row]')].map(r => [...r.querySelectorAll('input')].map(x => x.value.trim())).filter(r => r[0]),
      serviceHymns: [0, 1, 2].map(i => +val('sh' + i)).filter(n => n > 0),
      ministries: val('cmin').split('\n').map(x => x.trim()).filter(Boolean) };
    saveDoc('content/church', data, e.currentTarget);
  };
}

/* events */
function vAdminEvents() {
  return need() || `${top('Events', 'admin')}
  ${vDailyEventAdmin()}
  <div class="g list" id="el"><p class="mute sm">Loading…</p></div>
  <div class="gs card col" style="border-radius:16px;gap:8px"><h2>Add an event</h2>${fld('ed', 'Date', new Date(today()).toISOString().slice(0, 10), '', 'date')}${fld('et', 'What', '', 'e.g. Week of Prayer opening')}${fld('ep', 'Where and when', '', 'e.g. Campus church hall, 7:00 pm')}<button class="btn" id="eadd">Add event</button></div>`;
}
async function afterAdminEvents() {
  if (!ADMIN || !DB) return;
  afterDailyEventAdmin();
  const el = document.getElementById('el');
  const load = async () => { try { const qs = await DB.collection('events').get(); if (!el.isConnected) return; const docs = qs.docs.filter(d=>d.id!=='daily-devotional').sort((a, b) => String(a.data().date) < String(b.data().date) ? -1 : 1);
    el.innerHTML = docs.length ? docs.map(d => { const x = d.data(); return `<div class="li"><div class="col sp" style="gap:2px"><span class="t">${esc(str(x.title, 120))}</span><span class="mute xs">${/^\d{4}-\d{2}-\d{2}$/.test(x.date) ? fmtD(Date.parse(x.date + 'T00:00:00Z'), true) : ''}${x.place ? ' · ' + esc(str(x.place, 120)) : ''}</span></div><button class="ic" data-del="${esc(d.id)}" aria-label="Delete event">${I('x')}</button></div>`; }).join('') : '<p class="mute sm" style="padding:8px 0">No events yet.</p>';
  } catch (e) { el.innerHTML = '<p class="mute sm">Could not load events.</p>'; } };
  el.onclick = e => { const b = e.target.closest('[data-del]'); if (b) confirmSheet('Delete this event?', 'Delete', async () => { try { await DB.doc('events/' + b.dataset.del).delete(); toast('Deleted'); load(); } catch (err) { failMsg(err); } }); };
  document.getElementById('eadd').onclick = async e => { const date = val('ed'), title = val('et'); if (!date || !title) { toast('Add a date and what is happening'); return; }
    const btn = e.currentTarget; btn.disabled = true; try { await DB.collection('events').add({ date, title, place: val('ep') }); toast('Event added'); document.getElementById('et').value = ''; document.getElementById('ep').value = ''; load(); } catch (err) { failMsg(err); } finally { btn.disabled = false; } };
  load();
}

/* hymns */
function vAdminHymns() {
  return need() || `${top('Hymns', 'admin')}
  <div class="g list" id="hl2"><p class="mute sm">Loading…</p></div>
  <div class="gs card col" style="border-radius:16px;gap:8px"><h2 id="hfh">Add a hymn</h2>
    <div class="grid" style="grid-template-columns:minmax(0,.6fr) minmax(0,1.4fr);gap:8px"><div class="col">${fld('hn', 'Number', '', '', 'number')}</div><div class="col">${fld('hs', 'Section', '', 'e.g. Sabbath')}</div></div>
    ${fld('ht', 'Title', '')}${area('hv', 'Stanzas (leave a blank line between stanzas)', '', '', 12)}${area('hr', 'Refrain (optional)', '', '', 4)}
    <span class="mute xs">Only add hymns whose words are public domain or that the church has permission to share. Adding a hymn with an existing number replaces it.</span>
    <button class="btn" id="hsave">Save hymn</button></div>`;
}
async function afterAdminHymns() {
  if (!ADMIN || !DB) return;
  const el = document.getElementById('hl2');
  const load = async () => { try { const qs = await DB.collection('hymns').get(); if (!el.isConnected) return; const docs = qs.docs.slice().sort((a, b) => +a.data().n - +b.data().n);
    el.innerHTML = docs.length ? docs.map(d => { const x = d.data(); return `<div class="li"><span class="num">${esc(str(x.n, 4))}</span><button class="sp t" data-edit="${esc(d.id)}" style="background:none;border:0;text-align:left;padding:0">${esc(str(x.t, 120))}</button><button class="ic" data-del="${esc(d.id)}" aria-label="Delete hymn">${I('x')}</button></div>`; }).join('') : `<p class="mute sm" style="padding:8px 0">No added hymns yet. The app has ${HY0.length} built in.</p>`;
    el.onclick = e => { const del = e.target.closest('[data-del]'), ed = e.target.closest('[data-edit]');
      if (del) confirmSheet('Delete this hymn?', 'Delete', async () => { try { await DB.doc('hymns/' + del.dataset.del).delete(); toast('Deleted'); load(); } catch (err) { failMsg(err); } });
      if (ed) { const x = docs.find(d => d.id === ed.dataset.edit).data(); document.getElementById('hn').value = x.n; document.getElementById('hs').value = x.s || ''; document.getElementById('ht').value = x.t || ''; document.getElementById('hv').value = (x.v || []).join('\n\n'); document.getElementById('hr').value = x.r || ''; document.getElementById('hfh').textContent = 'Edit hymn ' + x.n; document.getElementById('hfh').scrollIntoView({ behavior: 'smooth' }); } };
  } catch (e) { el.innerHTML = '<p class="mute sm">Could not load hymns.</p>'; } };
  document.getElementById('hsave').onclick = async e => { const n = Math.floor(+val('hn')), t = val('ht'), v = val('hv').split(/\n\s*\n/).map(x => x.trim()).filter(Boolean);
    if (!(n > 0 && n < 1000) || !t || !v.length) { toast('Add a number, title and at least one stanza'); return; }
    if (await saveDoc('hymns/' + n, { n, t, s: val('hs') || 'Other', v, r: val('hr') }, e.currentTarget)) { ['hn', 'hs', 'ht', 'hv', 'hr'].forEach(id => { document.getElementById(id).value = ''; }); document.getElementById('hfh').textContent = 'Add a hymn'; load(); } };
  load();
}

/* ---------- SETTINGS ---------- */
function downloadJson(name, value) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function vSaved() {
  const keys = [...new Set([...Object.keys(S.hl), ...Object.keys(S.notes)])].filter(k => {
    const [b,c,v] = k.split(':').map(Number); return BOOKS[b] && c > 0 && c <= BOOKS[b][1] && v > 0;
  }).sort((a,b) => { const x=a.split(':').map(Number), y=b.split(':').map(Number); return x[0]-y[0] || x[1]-y[1] || x[2]-y[2]; });
  return `${top('My study', 'home')}
    <p class="section-note">Your saved verses, reflections and reading progress.</p>
    <div class="g card saved-summary"><div><b>${Object.keys(S.hl).length}</b><span>highlights</span></div><div><b>${Object.keys(S.notes).length}</b><span>verse notes</span></div><div><b>${Object.keys(S.plan).length}</b><span>reading days</span></div></div>
    <div class="g list saved-list">${keys.length ? keys.map(k => {const [b,c,v]=k.split(':').map(Number); return `<a class="li" href="#bible-${b}-${c}-${v}"><div class="col sp"><span class="t">${esc(bname(b))} ${c}:${v}${S.hl[k] ? ' · Highlighted' : ''}</span>${S.notes[k] ? `<span class="sm">${esc(S.notes[k])}</span>` : '<span class="mute xs">Open this verse</span>'}</div>${chev}</a>`;}).join('') : '<div class="empty"><h2>Your study starts here</h2><p class="mute sm">Open the Bible and select a verse to highlight it or write a note.</p><a class="btn" href="#bible">Open the Bible</a></div>'}</div>
    <a class="btn gl" href="#settings">Back up my study data</a>`;
}
function vSettings() {
  return `${top('Settings', 'home')}
  <section class="gs card col" style="gap:12px"><h2>Install BU Church</h2><p class="sm">Keep the app on your Home Screen for daily study.</p><button class="btn" id="install-app">${ChurchInstall.installed()?'App installed':'Install app'}</button><p class="mute sm" id="install-help">Android or desktop: use your browser’s Install app option. iPhone or iPad: open in Safari, tap Share, then Add to Home Screen and Open as Web App.</p><button class="btn gl" id="share-app">Share this app</button></section>
  <div class="g card col" style="gap:12px"><label class="lab" for="nm">Your first name</label><input id="nm" autocomplete="given-name" maxlength="80" class="field g" style="height:48px;border-radius:16px;padding:0 16px;font-size:16px;outline:0" value="${esc(S.name)}" placeholder="Shown on your home screen">
    <span class="lab" style="margin-top:8px">Reading text size</span><div class="row"><button class="ic" id="m" aria-label="Smaller reading text">${I('aminus')}</button><span class="scripture sp" style="text-align:center;font-size:${S.fs}px" id="pv">The LORD is my shepherd</span><button class="ic" id="p" aria-label="Larger reading text">${I('aplus')}</button></div></div>
  ${AppUpdates.settings()}
  ${UsageStats.settings()}
  ${ReadingOffline.bibleControls()}
  ${ReadingOffline.settings()}
  <div class="g card col" style="gap:12px"><span class="lab">Personal backup</span><a class="li" href="#saved"><span class="sp t">My highlights &amp; notes</span>${chev}</a><button class="btn gl" id="export">Download my backup</button><label class="lab" for="restore">Restore from a backup</label><input class="ain g" id="restore" type="file" accept="application/json,.json"><span class="mute xs">Restore replaces personal data on this device. Download a backup first.</span>${ADMIN && LOCAL ? '<a class="btn gl" href="api/backup" download="church-backup.json">Download church database backup</a>' : ''}</div>
  <div class="g card col" style="gap:8px"><span class="lab">About your data</span><span class="sm">Highlights, notes, answers and progress are saved only in this browser on this phone.</span><button class="btn gl danger-action" id="clr">Clear my saved data</button></div>
  <details class="g card settings-tools"><summary>Church editor tools</summary><div class="col" style="gap:16px">
  ${ADMIN ? `<a class="btn gl" href="#admin-analytics">App usage dashboard</a><a href="#admin" class="gs card row" style="border-radius:16px">${I('gear').replace('<svg', '<svg style="width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.5"')}<div class="col sp" style="gap:2px"><span style="font-weight:500">Church admin</span><span class="mute xs">Add lessons, events, hymns and church details</span></div>${chev}</a>` : ''}
  ${HOSTED ? `<p class="mute sm">Everyone can read. Only the church editor can change shared content.</p><a class="btn gl" href="/signin-with-chatgpt?return_to=%2F%23settings" target="_top">Sign in with ChatGPT</a>` : LOCAL ? (ADMIN ? `<button class="btn gl" id="lo">Sign out of editor mode</button>` : `<button class="g card row" id="li" style="border-radius:16px;color:var(--ink);text-align:left">${I('pen').replace('<svg', '<svg style="width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.5"')}<div class="col sp" style="gap:2px"><span style="font-weight:500">Editor sign in</span><span class="mute xs">For the people who add lessons and church news</span></div>${chev}</button>`) : ''}
  ${!LOCAL && !ADMIN ? '<p class="mute sm">Connect to the church server to access editor tools.</p>' : ''}
  </div></details>
  <p class="mute xs" style="margin:0 8px">Bible: King James Version (public domain). Hymn lyrics: built-in texts and the supplied hymn archive; rights remain with their respective owners. Devotional reflections, children's stories and study guide questions written for ${esc(C.short)}.</p>`;
}
function afterSettings() {
  AppUpdates.bind(); UsageStats.bindSettings();
  ReadingOffline.bind(app);
  const install=document.getElementById('install-app');install.disabled=ChurchInstall.installed();
  install.onclick=async()=>{if(!await ChurchInstall.prompt()){document.getElementById('install-help').focus();toast('Use the install instructions below the button.');}};
  document.getElementById('share-app').onclick=async()=>{try{const data={title:'BU Kampala Campus Church',url:location.origin+'/'};if(navigator.share)await navigator.share(data);else copy(data.url);}catch(e){if(e.name!=='AbortError')toast('Copy the app address from your browser to share it.');}};

  ReadingOffline.bindBible(app);
  document.getElementById('export').onclick = () => downloadJson('bu-church-personal-backup.json', { app: 'bukcc', version: 1, created: new Date().toISOString(), data: S });
  document.getElementById('restore').onchange = async e => {
    const file = e.target.files[0]; if (!file) return;
    try {
      if (file.size > 10*1024*1024) throw new Error('That file is too large.');
      const restored = PersonalData.readBackup(await file.text(), BOOKS);
      sheet('<h2>Restore this backup?</h2><p class="sm">This replaces your current highlights, notes, answers and progress. Keep a backup of your current data before continuing.</p><div class="row"><button class="btn gl sp" data-close>Cancel</button><button class="btn sp" id="restoreYes">Restore backup</button></div>', root => {
        root.querySelector('#restoreYes').onclick = () => {
          try { localStorage.setItem('bukcc', JSON.stringify(restored)); S = restored; close(); toast('Backup restored'); go('home'); } catch(err) { toast('Could not restore: device storage is unavailable.'); }
        };
      });
    } catch(err) { toast(err.message || 'Invalid backup file.'); } finally { e.target.value = ''; }
  };
  const lo = document.getElementById('lo'); if (lo) lo.onclick = async () => { await localLogout(); toast('Signed out'); render(); };
  const li = document.getElementById('li'); if (li) li.onclick = () => sheet(`<div class="row"><h2 class="sp">Editor sign in</h2><button class="ic" data-close aria-label="Close">${I('x')}</button></div>
    <form id="lf2" class="col" style="gap:12px"><label class="lab" for="pw">Editor password</label><input id="pw" type="password" class="g ain" autocomplete="current-password" required><p id="login-error" role="alert" class="sm" hidden></p><button class="btn" type="submit">Sign in</button></form>`, root => {
    root.querySelector('#lf2').onsubmit = async e => { e.preventDefault(); const submit = root.querySelector('[type=submit]'); submit.disabled = true; submit.textContent = 'Signing in…'; let r; try { r = await localLogin(root.querySelector('#pw').value); } catch (err) { r = 'off'; }
      if (r === 'ok') { close(); toast('Signed in'); go('admin'); } else { const message = root.querySelector('#login-error'); message.hidden = false; message.textContent = r === 'wait' ? 'Too many tries. Please wait 15 minutes before trying again.' : r === 'off' ? 'Cannot reach the app server. Check your connection and try again.' : 'That password did not match. Check it and try again.'; root.querySelector('#pw').setAttribute('aria-invalid','true'); submit.disabled = false; submit.textContent = 'Sign in'; } }; });
  const nm = document.getElementById('nm'); nm.oninput = () => { S.name = nm.value.trim(); save(); };
  const pv = document.getElementById('pv');
  document.getElementById('m').onclick = () => { S.fs = Math.max(16, S.fs - 2); save(); pv.style.fontSize = S.fs + 'px'; };
  document.getElementById('p').onclick = () => { S.fs = Math.min(30, S.fs + 2); save(); pv.style.fontSize = S.fs + 'px'; };
  document.getElementById('clr').onclick = () => sheet(`<h2>Clear everything?</h2><span class="sm">This deletes your highlights, notes, study answers and progress on this phone. It cannot be undone.</span><div class="row"><button class="btn gl sp" data-close>Keep my data</button><button class="btn sp" id="yes">Clear</button></div>`, root => {
    root.querySelector('#yes').onclick = () => { S = JSON.parse(JSON.stringify(dflt)); save(); close(); toast('Cleared'); go('home'); }; });
}

/* ---------- router ---------- */
let lastRenderedRoute = null;
const NAV = [['home', 'Home', 'home'], ['bible', 'Bible', 'bible'], ['hymns', 'Hymns', 'music'], ['lessons', 'Lessons', 'lesson'], ['kneeling', 'Kneeling Hearts', 'heart'], ['library', 'Library', 'lib'], ['community','Community','community']];
function render(preserveScroll = false) {
  ChurchCompanion.routeChanged();
  const scrollPosition = preserveScroll === true ? window.scrollY : 0;
  const routeChanged = location.hash !== lastRenderedRoute;
  searchRun++; close(); try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch (e) {}
  let h = (location.hash || '#home').slice(1) || 'home', m, sec = h.split('-')[0], html, after;
  if (S.kids && !/^(kids|kstory)/.test(h)) { h = 'kids'; sec = 'kids'; }
  if ((m = h.match(/^bible-(\d+)-(\d+)(?:-(\d+))?$/)) && BOOKS[+m[1]] && +m[2] >= 1 && +m[2] <= BOOKS[+m[1]][1]) { S.last = [+m[1], +m[2]]; selV = m[3] ? +m[3] : null; save(); h = 'bible-reader'; sec = 'bible'; }
  if (h === 'lessons-guides') {
    S.lt = 'g'; save();
    // This is an entry shortcut, not a persistent override of the section switch.
    history.replaceState(history.state, '', '#lessons');
    h = 'lessons';
  }
  if (h !== 'devotion') dOff = 0;
  const communityContext={admin:ADMIN,top,sheet,toast,confirm:confirmSheet};
  if (/^community-edit-(notices|albums)-(new|[a-f0-9-]{36})$/.test(h)) {const [,kind,id]=h.match(/^community-edit-(notices|albums)-(new|[a-f0-9-]{36})$/);html=ChurchCommunity.editorView(kind,id,communityContext);after=()=>ChurchCommunity.afterEditor(kind,id);sec='community';}
  else if (h==='community'||h==='community-pictorials'||/^community-album-[a-f0-9-]{36}$/.test(h)) {html=ChurchCommunity.view(h,communityContext);after=()=>ChurchCommunity.after(h);sec='community';}
  else if (h === 'home') { html = vHome(); after = afterHome; }
  else if (/^kneeling(?:-(devotional|affirmation|verses|prayer|thanksgiving))?$/.test(h)) {const part=h.split('-')[1]||'devotional';html=vKneeling(part);after=()=>afterKneeling(part);sec='kneeling';}
  else if (h === 'events') {html=vEvents();sec='library';}
  else if (h === 'devotion') { html = vDevotion(); after = afterDevotion; sec = 'home'; }
  else if (h === 'bible') { html = vBibleContents(); after=()=>ReadingOffline.bindBible(app); sec='bible'; }
  else if ((m=h.match(/^bible-book-(\d{1,2})$/))&&BOOKS[+m[1]]) {html=vBibleChapters(+m[1]);sec='bible';}
  else if (h === 'bible-reader') {html=vBible();after=afterBible;sec='bible';}
  else if (h === 'search') { html = vSearch(); after = afterSearch; sec = 'bible'; }
  else if (h === 'hymns') { html = vHymns(); after = afterHymns; }
  else if ((m = h.match(/^hymn-((?:[A-Z0-9]+-)?\d+[AB]?)$/))) { html = vHymn(m[1]); after = () => afterHymn(m[1]); sec = 'hymns'; }
  else if (h === 'lessons') { html = vLessons(); after = afterLessons; }
  else if ((m = h.match(/^guide-(\d+)$/))) { html = vGuide(+m[1]); after = () => afterGuide(+m[1]); sec = 'lessons'; }
  else if (h === 'library') { html = vLibrary(); after = afterLibrary; }
  else if ((m=h.match(/^egw-(stc|doa|tgc|pp|pk|aa)(?:-(front|\d{2}))?$/))) {const id=m[1],chapter=m[2];html=vEgw(id,chapter);after=()=>afterEgw(id,chapter);sec='library';}
  else if ((m = h.match(/^story-(\d+)$/))) { html = vStory(+m[1]); after = () => afterStory(+m[1]); sec = 'library'; }
  else if (h === 'kids') { S.kids = true; save(); html = vKids(); after = afterKids; }
  else if ((m = h.match(/^kstory-(\d+)$/))) { html = vStory(+m[1], true); after = () => afterStory(+m[1]); sec = 'kids'; }
  else if (h === 'church') { html = vChurch(); after = afterChurch; sec = 'library'; }
  else if (h === 'saved') { html = vSaved(); sec = 'library'; }
  else if (h === 'my-rhythm' || /^rhythm-(bible|devotion|lesson|prayer)$/.test(h)) {const reminder=h.startsWith('rhythm-')?h.slice(7):null;html=top('My daily rhythm','home')+ChurchCompanion.panel();after=()=>ChurchCompanion.afterPanel(reminder);sec='home';}
  else if (h === 'admin-prayers') {html=need()||top('Private prayer inbox','admin')+PrivatePrayers.admin();after=()=>{if(ADMIN)PrivatePrayers.afterAdmin();};sec='home';}
  else if(h==='admin-analytics'){html=need()||top('App usage','admin')+UsageStats.adminView();after=()=>{if(ADMIN)UsageStats.afterAdmin();};sec='home';}
  else if(h==='updates'){html=top('App updates','settings')+AppUpdates.settings();after=()=>{AppUpdates.bind();AppUpdates.check(true);};sec='home';}
  else if (h === 'settings') { html = vSettings(); after = afterSettings; sec = 'home'; }
  else if ((m = h.match(/^ssday-(\d{1,2})-([0-8])$/))) { html = vSsDay(+m[1], +m[2]); after = () => afterSsDay(+m[1], +m[2]); sec = 'lessons'; }
  else if ((m = h.match(/^ssq-(\d{4}-Q[1-4])$/))) { html = vSsQ(m[1]); after = () => afterSsQ(m[1]); sec = 'lessons'; }
  else if ((m = h.match(/^ssx-(\d{4}-Q[1-4])-(\d{1,2})-([0-8])$/))) { html = vSsX(m[1], +m[2]); after = () => afterSsX(m[1], +m[2], +m[3]); sec = 'lessons'; }
  else if (h === 'admin') { html = vAdmin(); sec = 'home'; }
  else if (h === 'admin-lessons') { html = vAdminLessons(); after = afterAdminLessons; sec = 'home'; }
  else if ((m = h.match(/^admin-q-(\d{4}-Q[1-4])$/))) { html = vAdminQuarter(m[1]); after = () => afterAdminQuarter(m[1]); sec = 'home'; }
  else if ((m = h.match(/^admin-l-(\d{4}-Q[1-4])-(\d{1,2})$/)) && +m[2] >= 1 && +m[2] <= 14) { html = vAdminLesson(m[1], +m[2]); after = () => afterAdminLesson(m[1], +m[2]); sec = 'home'; }
  else if (h === 'admin-church') { html = vAdminChurch(); after = afterAdminChurch; sec = 'home'; }
  else if (h === 'admin-events') { html = vAdminEvents(); after = afterAdminEvents; sec = 'home'; }
  else if (h === 'admin-hymns') { html = vAdminHymns(); after = afterAdminHymns; sec = 'home'; }
  else { html = vHome(); after = afterHome; sec = 'home'; }
  UsageStats.route(S.kids ? h : location.hash||'#home');
  HymnAudio.stop();
  app.innerHTML = html; app.dataset.page = h; document.body.classList.toggle('kids-mode', sec === 'kids' || /^kstory/.test(h));
  document.title = `${h === 'home' ? 'Welcome' : (app.querySelector('h1')?.textContent || sec[0].toUpperCase()+sec.slice(1))} · BU Church`;
  tabs.hidden = sec === 'kids' || /^kstory/.test(h);
  tabs.innerHTML = NAV.map(n => `<a href="#${n[0]}"${n[0] === sec ? ' aria-current="page"' : ''}>${I(n[2])}${n[1]}</a>`).join('');
  if(innerWidth<980){const active=tabs.querySelector('[aria-current]');if(active)tabs.scrollLeft=active.offsetLeft-tabs.clientWidth/2+active.offsetWidth/2;}
  window.scrollTo(0, scrollPosition);
  app.setAttribute('aria-busy','false');
  if (routeChanged) { app.focus({preventScroll:true}); document.getElementById('page-status').textContent = document.title.replace(' · BU Church',''); }
  lastRenderedRoute = location.hash;
  try { after && after(); } catch (e) { console.error(e); }
}

UsageStats.init({admin:()=>ADMIN,title:target=>{const [kind,...rest]=target.split(':'),id=rest.join(':');if(kind==='hymn')return (findHymn(id)?.t||'Hymn')+' · '+id;if(kind==='bible')return BOOKS[Number(id)]?.[0]||'Bible';if(kind==='story')return ST[Number(id)]?.t||'Children’s story';if(kind==='book')return window.LIBRARY_BOOKS.find(b=>b.id===id)?.title||id;if(kind==='lesson')return 'Lesson '+rest[1]+' · '+rest[0];if(kind==='guide')return GD[Number(id)]?.t||'Study guide '+id;return target;}});

ChurchCompanion.init({get:()=>S.rhythm,save:rhythm=>{S.rhythm=rhythm;save();},toast,render});

fetch('books.json').then(r => r.json()).then(b => {
  BOOKS = b; if (!BOOKS[S.last[0]] || S.last[1] > BOOKS[S.last[0]][1]) S.last = [18,23]; b.forEach((x, i) => { for (let c = 1; c <= x[1]; c++) FLAT.push([i, c]); });
  window.addEventListener('hashchange', render); render(); connect();
  if ('serviceWorker' in navigator && window.isSecureContext) AppUpdates.init();
}).catch(() => { app.setAttribute('aria-busy','false'); loadError(app, 'The app could not load its Bible catalogue. Make sure the app server is running.', () => location.reload()); });
}

