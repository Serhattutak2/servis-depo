'use strict';
(() => {
/* ================= ayarlar ================= */
const SB_URL = 'https://szxvlrcqgaiufsrutuko.supabase.co';
const SB_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN6eHZscmNxZ2FpdWZzcnV0dWtvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY0MzY1NDMsImV4cCI6MjExMjAxMjU0M30.tM_Pg_OulaHuhXw1kvi0JMgVBz3IINtoZaydPSKmLAA';
const DOMAIN = 'tanktakip.app';
const BUCKET = 'fotograflar';
const LIB = {
  tess: 'vendor/ocr/tesseract.min.js',
  xlsx: 'vendor/xlsx.full.min.js',
};
const sb = window.supabase.createClient(SB_URL, SB_KEY, { auth: { persistSession: true, autoRefreshToken: true } });

/* ================= yardımcılar ================= */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const TYPES = { musteri: 'Müşteri', depo: 'Depo', yikama: 'Yıkama noktası' };
const STATES = ['Dolu', 'Boş', 'Kirli', 'Temiz'];
const S = { locs: [], tanks: [], acts: [], users: [], rates: [], drivers: [], har: [], set: { wash_days: 3, cust_days: 7, company: '' } };
let ME = null, LIMIT = 3, CUST = 7;
let mode = 'move', selTank = null, selLoc = null, selState = '', washFile = null, movePhoto = null, editLoc = null;

const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const todayStr = () => ymd(new Date());
const dayNum = s => { const [y, m, d] = String(s).split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 864e5); };
const fmtD = s => { if (!s) return ''; const [y, m, d] = String(s).split('-'); return d + '.' + m + '.' + y; };
const fmtT = ms => new Date(ms).toLocaleString('tr-TR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
const ms = x => x ? Date.parse(x) : 0;
const iso = m => new Date(m).toISOString();
const up = s => String(s || '').trim().toLocaleUpperCase('tr');
const norm = s => up(s).replace(/[^A-Z0-9ÇĞİÖŞÜ]/g, '');
const locBy = id => S.locs.find(l => l.id === id);
const locName = id => locBy(id)?.name || 'Konum yok';
const tankBy = id => S.tanks.find(t => t.id === id);
const sortLocs = () => [...S.locs].sort((a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name, 'tr'));
const days = t => Math.floor((Date.now() - (t.locSince || t.updatedAt || Date.now())) / 864e5);
const since = t => { const d = days(t); return d < 1 ? 'bugünden beri' : d + ' gündür'; };
const isAdmin = () => ME?.role === 'admin';

function toast(t) { const e = $('#toast'); e.textContent = t; e.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => e.hidden = true, 3500); }
function sys(t) { const e = $('#sysNote'); e.textContent = t || ''; e.hidden = !t; }
const q = async p => { const { data, error } = await p; if (error) throw error; return data; };
const libs = {};
function load(url) {
  return libs[url] ||= new Promise((res, rej) => { const s = document.createElement('script'); s.src = url; s.onload = res; s.onerror = () => { delete libs[url]; rej(new Error('Kütüphane yüklenemedi, internet bağlantısını kontrol edin.')); }; document.head.append(s); });
}
function lev(a, b) {
  const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
  let p = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) { const c = [i]; for (let j = 1; j <= n; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; }
  return p[n];
}

/* ================= kurallar ================= */
function wash(t) {
  if (t.type !== 'Tanker') return null;
  const atC = locBy(t.locationId)?.type === 'musteri', w = t.lastWash;
  if (t.lastDeliveryAt && (!w || (w.at || 0) < t.lastDeliveryAt))
    return atC ? { c: 'mute', t: 'Müşteride' } : { c: 'bad', t: 'Teslimattan sonra yıkanmadı', a: 1 };
  if (!w) return { c: 'mute', t: 'Fiş kaydı yok' };
  const age = dayNum(todayStr()) - dayNum(w.date);
  if (atC) return { c: 'mute', t: 'Fiş ' + fmtD(w.date) };
  if (age > LIMIT) return { c: 'bad', t: `Fiş süresi geçti · ${age} gün`, a: 1 };
  if (age === LIMIT) return { c: 'warn', t: 'Fişin son günü', a: 1 };
  if (age === LIMIT - 1) return { c: 'warn', t: 'Fiş yarın son gün' };
  return { c: 'ok', t: 'Fiş geçerli · ' + (age <= 0 ? 'bugün' : age + ' gün') };
}
function dwell(t) { if (locBy(t.locationId)?.type !== 'musteri') return null; const d = days(t); return d > CUST ? { c: 'warn', t: `Müşteride ${d} gündür`, a: 1 } : null; }
const probs = t => [wash(t), dwell(t)].filter(x => x && x.a);
const ready = t => { if (t.type !== 'Tanker' || locBy(t.locationId)?.type === 'musteri' || t.state === 'Dolu' || t.state === 'Kirli') return false; const w = wash(t); return w && (w.c === 'ok' || (w.c === 'warn' && !w.a)); };
const hitchTxt = t => { const h = t.hitch && tankBy(t.hitch); return h ? '🔗 ' + h.serial : ''; };
const badge = w => w ? `<span class="badge b-${w.c}">${esc(w.t)}</span>` : '';

/* ================= veri ================= */
const mv = v => ({ id: v.id, serial: v.serial, type: v.type, locationId: v.location_id || '', state: v.state || '', locSince: ms(v.loc_since), lastDeliveryAt: ms(v.last_delivery_at),
  lastWash: v.last_wash_date ? { date: v.last_wash_date, place: v.last_wash_place || '', photo: v.last_wash_photo || '', at: ms(v.last_wash_at) } : null,
  hitch: v.hitch_id || '', updatedAt: ms(v.updated_at), note: v.note || '' });
const ma = a => ({ id: a.id, kind: a.kind, tankId: a.vehicle_id, serial: a.serial, from: a.from_id || '', fromName: a.from_name, to: a.to_id || '', toName: a.to_name, state: a.state, note: a.note,
  photo: a.photo || '', date: a.wash_date || '', place: a.wash_place || '', other: a.other_serial || '', prev: a.prev || null, at: ms(a.at), by: a.by, byName: a.by_name || '', driver: a.driver || '', shipmentNo: a.shipment_no || '' });

const loaders = {
  locations: async () => { S.locs = (await q(sb.from('locations').select('*'))).map(l => ({ id: l.id, name: l.name, type: l.type, city: l.city || '' })); },
  vehicles: async () => { S.tanks = (await q(sb.from('vehicles').select('*'))).map(mv); },
  acts: async () => { S.acts = (await q(sb.from('acts').select('*').order('at', { ascending: false }).limit(2000))).map(ma); },
  settings: async () => { const s = await q(sb.from('settings').select('*').eq('id', 1).maybeSingle()); if (s) S.set = s; LIMIT = +S.set.wash_days || 3; CUST = +S.set.cust_days || 7; },
  profiles: async () => { S.users = await q(sb.from('profiles').select('*').order('username')); },
  rates: async () => { S.rates = await q(sb.from('harcirah_rates').select('*').order('sort')); },
  drivers: async () => { S.drivers = await q(sb.from('drivers').select('*').order('name')); },
  har: async () => { S.har = await q(sb.from('harcirah').select('*').eq('day', HV()).order('at')); },
};
async function reload(...names) {
  try { await Promise.all(names.map(n => loaders[n]())); sys(''); render(); }
  catch (e) { console.error(e); sys('Veriler yüklenemedi: ' + (e.message || 'bağlantı hatası') + '. İnternetinizi kontrol edin.'); }
}
const pend = new Set(); let pendT = 0;
function soon(n) { pend.add(n); clearTimeout(pendT); pendT = setTimeout(() => { const a = [...pend]; pend.clear(); reload(...a); }, 250); }
let channel = null;
function subscribe() {
  channel?.unsubscribe();
  channel = sb.channel('tt-db');
  for (const t of ['vehicles', 'acts', 'locations', 'settings']) channel.on('postgres_changes', { event: '*', schema: 'public', table: t }, () => soon(t));
  channel.on('postgres_changes', { event: '*', schema: 'public', table: 'harcirah' }, () => soon('har'));
  channel.on('postgres_changes', { event: '*', schema: 'public', table: 'harcirah_rates' }, () => soon('rates'));
  channel.on('postgres_changes', { event: '*', schema: 'public', table: 'drivers' }, () => soon('drivers'));
  channel.subscribe();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && ME) reload('vehicles', 'acts', 'locations', 'settings', 'har'); });

/* ================= fotoğraf ================= */
async function shrink(f, max = 1600, qual = .82) {
  try {
    const b = await createImageBitmap(f); const s = Math.min(1, max / Math.max(b.width, b.height));
    const c = document.createElement('canvas'); c.width = Math.round(b.width * s); c.height = Math.round(b.height * s);
    c.getContext('2d').drawImage(b, 0, 0, c.width, c.height);
    return await new Promise(r => c.toBlob(x => r(x || f), 'image/jpeg', qual));
  } catch (e) { return f; }
}
async function uploadPhoto(file, folder) {
  const blob = await shrink(file);
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  await q(sb.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg' }));
  return path;
}
const urlCache = {};
async function photoUrl(path) {
  const c = urlCache[path]; if (c && c.exp > Date.now()) return c.u;
  const d = await q(sb.storage.from(BUCKET).createSignedUrl(path, 3600));
  urlCache[path] = { u: d.signedUrl, exp: Date.now() + 3300e3 }; return d.signedUrl;
}
function hydrate(root = document) { root.querySelectorAll('img[data-photo]:not([src])').forEach(async i => { try { i.src = await photoUrl(i.dataset.photo); } catch (e) { i.alt = 'Fotoğraf açılamadı'; } }); }
function thumb(el, f, empty) { if (f) { el.innerHTML = ''; const i = document.createElement('img'); i.src = URL.createObjectURL(f); el.append(i); } else el.innerHTML = '<span>' + empty + '</span>'; }

/* ================= görünümler ================= */
const VIEWS = ['hareket', 'araclar', 'uyarilar', 'harcirah', 'rapor', 'ayarlar'];
function route() {
  const v = (location.hash || '#hareket').slice(1), ok = VIEWS.includes(v) ? v : 'hareket';
  document.querySelectorAll('.view').forEach(s => s.hidden = s.id !== 'v-' + ok);
  document.querySelectorAll('#tabs a').forEach(a => a.dataset.v === ok ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
}
addEventListener('hashchange', () => { route(); scrollTo(0, 0); });

function render() {
  if (!ME) return;
  const tk = S.tanks.filter(t => t.type === 'Tanker').length, ck = S.tanks.length - tk;
  const alerts = S.tanks.map(t => [t, probs(t)]).filter(x => x[1].length);
  $('#stats').innerHTML = `<span><b>${tk}</b>tanker</span><span><b>${ck}</b>çekici</span><span><b>${S.tanks.filter(ready).length}</b>hazır</span><span class="${alerts.length ? 'bad' : ''}"><b>${alerts.length}</b>uyarı</span>`;
  const n = $('#alertN'); n.textContent = alerts.length; n.hidden = !alerts.length;
  $('#company').textContent = S.set.company || 'Tanker ve çekici takip';
  $('#wRule').textContent = `Fiş tarihinden itibaren ${LIMIT} gün geçerse tanker Uyarılar'a düşer.`;
  $('#aRule').textContent = `Fişi ${LIMIT} günü geçen veya son gününde olan, teslimattan dönüp yıkanmayan tankerler ve müşteride ${CUST} günden uzun kalan araçlar.`;
  renderCur(); renderLocChips(); renderReady(); renderBoard(); renderRecent(); renderTanks(); renderAlerts(alerts); renderReport(); renderLocs(); renderPlaces(); renderSettings(); renderUsers(); renderHar();
}

function renderCur() {
  const c = $('#cur');
  if (selTank) selTank = tankBy(selTank.id) || null;
  if (!selTank) { c.className = 'cur mute'; c.textContent = 'Araç seçilmedi. Seri numarasının ilk harflerini yazıp listeden seçin ya da kamera düğmesiyle plakanın fotoğrafını çekin.'; return; }
  const w = wash(selTank); c.className = 'cur';
  c.innerHTML = `<span class="plate">${esc(selTank.serial)}</span> <span class="mute">${esc(selTank.type)}</span>
    <div class="mt8">Şu an: <b>${esc(locName(selTank.locationId))}</b>${selTank.state ? ' · ' + esc(selTank.state) : ''} <span class="mute">${since(selTank)}</span></div>
    ${hitchTxt(selTank) ? '<div>' + esc(hitchTxt(selTank)) + ' <span class="mute">birlikte taşınır</span></div>' : ''}${w ? '<div class="mt8">' + badge(w) + '</div>' : ''}`;
}
function renderLocChips() {
  const box = $('#locChips');
  if (!S.locs.length) { box.innerHTML = '<div class="empty">Önce Ayarlar sekmesinden firma, depo ve yıkama noktalarını ekleyin.</div>'; return; }
  let h = '';
  for (const k of ['musteri', 'depo', 'yikama']) {
    const ls = sortLocs().filter(l => l.type === k); if (!ls.length) continue;
    h += `<div class="grp">${TYPES[k]}</div><div class="chips">` + ls.map(l => `<button data-loc="${esc(l.id)}" aria-pressed="${l.id === selLoc}" ${selTank && selTank.locationId === l.id ? 'disabled title="Zaten burada"' : ''}>${esc(l.name)}</button>`).join('') + '</div>';
  }
  box.innerHTML = h;
}
$('#locChips').addEventListener('click', e => { const b = e.target.closest('[data-loc]'); if (!b) return; selLoc = b.dataset.loc; const l = locBy(selLoc); if (l && !selState && l.type === 'musteri') selState = 'Dolu'; renderLocChips(); renderStates(); renderMoveHar(); });
function renderStates() { $('#stChips').innerHTML = STATES.map(s => `<button data-st="${s}" aria-pressed="${s === selState}">${s}</button>`).join(''); }
$('#stChips').addEventListener('click', e => { const b = e.target.closest('[data-st]'); if (!b) return; selState = selState === b.dataset.st ? '' : b.dataset.st; renderStates(); });

function renderReady() {
  const rs = S.tanks.filter(ready), box = $('#ready');
  if (!rs.length) { box.innerHTML = '<div class="empty">Şu an kullanıma hazır tanker yok.</div>'; return; }
  const g = {}; rs.forEach(t => (g[t.locationId] ||= []).push(t));
  box.innerHTML = Object.entries(g).map(([lid, ts]) => `<div class="loc ready"><h4><span>${esc(locName(lid))}</span><span style="color:var(--ok)">${ts.length} hazır</span></h4><div class="ts">${ts.sort((a, b) => a.serial.localeCompare(b.serial, 'tr')).map(t => `<button data-open="${esc(t.id)}">${esc(t.serial)}</button>`).join('')}</div></div>`).join('');
}
function renderBoard() {
  const box = $('#board');
  if (!S.locs.length) { box.innerHTML = '<div class="empty">Henüz lokasyon yok.</div>'; return; }
  const none = S.tanks.filter(t => !locBy(t.locationId));
  const blocks = sortLocs().map(l => [l.name, TYPES[l.type], S.tanks.filter(t => t.locationId === l.id)]);
  if (none.length) blocks.push(['Konumu belirsiz', '', none]);
  box.innerHTML = blocks.map(([n, ty, ts]) => `<div class="loc"><h4><span>${esc(n)} <span class="mute small" style="font-weight:500">${esc(ty)}</span></span><span>${ts.length}</span></h4>${ts.length ? '<div class="ts">' + ts.sort((a, b) => a.serial.localeCompare(b.serial, 'tr')).map(t => { const p = probs(t).length; return `<button data-open="${esc(t.id)}" title="${esc(since(t))}" style="${p ? 'border-color:var(--bad);color:var(--bad)' : ''}">${esc(t.serial)}</button>`; }).join('') + '</div>' : ''}</div>`).join('');
}
function actLine(a) {
  const who = a.byName ? ' · ' + esc(a.byName) : '';
  const ph = a.photo ? ` · <a href="#" data-ph="${esc(a.photo)}">foto</a>` : '';
  const ws = a.prev?.withSerial ? ' · 🔗 ' + esc(a.prev.withSerial) : '';
  if (a.kind === 'move') return `<time>${fmtT(a.at)}</time><b>${esc(a.serial)}</b> ${esc(a.fromName || '—')} → <b>${esc(a.toName)}</b>${a.state ? ' · ' + esc(a.state) : ''}${a.note ? ' · ' + esc(a.note) : ''}${ws}${ph}<span class="mute">${who}</span>`;
  if (a.kind === 'wash') return `<time>${fmtT(a.at)}</time><b>${esc(a.serial)}</b> yıkandı · fiş ${fmtD(a.date)}${a.place ? ' · ' + esc(a.place) : ''}${a.photo ? ` · <a href="#" data-ph="${esc(a.photo)}">fiş</a>` : ''}<span class="mute">${who}</span>`;
  if (a.kind === 'hitch') return `<time>${fmtT(a.at)}</time><b>${esc(a.serial)}</b> 🔗 <b>${esc(a.other)}</b> bağlandı<span class="mute">${who}</span>`;
  if (a.kind === 'unhitch') return `<time>${fmtT(a.at)}</time><b>${esc(a.serial)}</b> ile <b>${esc(a.other)}</b> ayrıldı<span class="mute">${who}</span>`;
  return `<time>${fmtT(a.at)}</time><b>${esc(a.serial)}</b> kaydedildi<span class="mute">${who}</span>`;
}
function renderRecent() {
  const as = S.acts.slice(0, 15);
  const undoOk = a => a.kind === 'move' && a.by === ME.id && Date.now() - a.at < 14 * 6e4 && tankBy(a.tankId)?.locationId === a.to && S.acts.find(x => x.tankId === a.tankId) === a;
  $('#recent').innerHTML = as.length ? '<div class="feed">' + as.map(a => `<div>${actLine(a)}${undoOk(a) ? ` <button class="undo" data-undo="${esc(a.id)}">Geri al</button>` : ''}</div>`).join('') + '</div>' : '<div class="empty">Henüz hareket yok.</div>';
}
function tankItem(t, right) {
  return `<button class="item" data-open="${esc(t.id)}"><span><span class="plate" style="font-size:18px">${esc(t.serial)}</span> <span class="mute">${esc(t.type)}</span></span><span>${right ?? badge(wash(t))}</span><span class="sub2">${esc(locName(t.locationId))}${t.state ? ' · ' + esc(t.state) : ''} · ${since(t)}${hitchTxt(t) ? ' · ' + esc(hitchTxt(t)) : ''}</span></button>`;
}
function filtered() {
  const qq = up($('#q').value), nq = norm(qq), ft = $('#fType').value, fl = $('#fLoc').value, fs = $('#fState').value;
  return S.tanks.filter(t => (!qq || up(t.serial).includes(qq) || (nq && norm(t.serial).includes(nq))) && (!ft || t.type === ft) && (!fl || t.locationId === fl) && (!fs || t.state === fs)).sort((a, b) => a.serial.localeCompare(b.serial, 'tr'));
}
function renderTanks() {
  const cur = $('#fLoc').value;
  $('#fLoc').innerHTML = '<option value="">Tüm lokasyonlar</option>' + sortLocs().map(l => `<option value="${esc(l.id)}">${esc(l.name)}</option>`).join('');
  $('#fLoc').value = locBy(cur) ? cur : '';
  const ts = filtered();
  $('#tCount').textContent = `${ts.length} araç gösteriliyor`;
  $('#tList').innerHTML = ts.length ? ts.map(t => tankItem(t)).join('') : `<div class="empty">${S.tanks.length ? 'Aramaya uyan kayıt yok.' : 'Henüz araç yok. “+ Araç ekle” ile ya da Excel listenizi aktararak başlayın.'}</div>`;
}
['q', 'fType', 'fLoc', 'fState'].forEach(i => $('#' + i).addEventListener('input', renderTanks));
function renderAlerts(al) {
  const sc = ws => ws.some(w => w.c === 'bad') ? 0 : 1; al.sort((a, b) => sc(a[1]) - sc(b[1]));
  $('#aList').innerHTML = al.length ? al.map(([t, ws]) => tankItem(t, ws.map(badge).join(' '))).join('') : '<div class="empty">Uyarı yok. Her şey yolunda. ✅</div>';
}
function bars(el, m) {
  const e = Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 10), mx = Math.max(1, ...e.map(x => x[1]));
  el.innerHTML = e.length ? e.map(([k, v]) => `<div class="bar"><span title="${esc(k)}">${esc(k)}</span><i style="width:${Math.max(3, v / mx * 100)}%"></i><span>${v}</span></div>`).join('') : '<div class="mute">Kayıt yok.</div>';
}
function drawDaily(per, as) {
  const el = $('#daily'), nd = Math.min(per, 60), t0 = dayNum(todayStr());
  const rows = Array.from({ length: nd }, (_, i) => ({ d: ymd(new Date(Date.now() - (nd - 1 - i) * 864e5)), a: 0, b: 0, c: 0 }));
  as.forEach(a => { const i = nd - 1 - (t0 - dayNum(ymd(new Date(a.at)))); if (i < 0 || i >= nd) return;
    if (a.kind === 'wash') rows[i].c++; else if (a.kind === 'move') { if (locBy(a.to)?.type === 'musteri') rows[i].a++; else rows[i].b++; } });
  const W = el.clientWidth || 600, H = el.clientHeight || 220, L = 28, B = 22, T = 8, cw = (W - L) / nd, mx = Math.max(4, ...rows.map(r => r.a + r.b + r.c));
  const step = Math.ceil(mx / 4), top = step * 4, y = v => T + (H - T - B) * (1 - v / top);
  let g = '';
  for (let v = 0; v <= top; v += step) g += `<line x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
  const every = nd > 31 ? 7 : nd > 14 ? 4 : 1, bw = Math.max(2, cw * .68);
  rows.forEach((r, i) => {
    const x = L + i * cw + (cw - bw) / 2; let acc = 0;
    for (const [k, col] of [['a', 'var(--c1)'], ['b', 'var(--c2)'], ['c', 'var(--c3)']]) { const v = r[k]; if (!v) continue;
      g += `<rect x="${x}" y="${y(acc + v)}" width="${bw}" height="${y(acc) - y(acc + v)}" rx="${Math.min(3, bw / 3)}" fill="${col}"/>`; acc += v; }
    g += `<rect class="hit" data-i="${i}" x="${L + i * cw}" y="${T}" width="${cw}" height="${H - T - B}" fill="transparent"/>`;
    if ((i % every === 0 && nd - 1 - i >= Math.ceil(every / 2) + (every > 1 ? 1 : 0)) || i === nd - 1) g += `<text x="${L + i * cw + cw / 2}" y="${H - 6}" text-anchor="middle">${r.d.slice(8)}.${r.d.slice(5, 7)}</text>`;
  });
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${g}</svg><div class="tip" hidden></div>`;
  const tip = el.querySelector('.tip');
  el.querySelector('svg').onpointermove = e => { const h = e.target.closest('.hit'); if (!h) { tip.hidden = true; return; } const r = rows[+h.dataset.i];
    tip.textContent = `${fmtD(r.d)} · ${r.a} teslimat · ${r.b} dönüş · ${r.c} yıkama`; tip.hidden = false;
    tip.style.left = Math.min(Math.max(e.offsetX, 90), W - 90) + 'px'; tip.style.top = e.offsetY + 'px'; };
  el.querySelector('svg').onpointerleave = () => tip.hidden = true;
}
function drawDonut() {
  const parts = [['Uyarıda', 'var(--c5)', t => probs(t).length > 0], ['Müşteride', 'var(--c1)', t => locBy(t.locationId)?.type === 'musteri'], ['Kullanıma hazır', 'var(--ok)', ready], ['Depoda dolu', 'var(--c2)', t => t.state === 'Dolu'], ['Diğer (boş/kirli)', 'var(--c6)', () => true]];
  const tanks = S.tanks.filter(t => t.type === 'Tanker'), cnt = parts.map(() => 0);
  tanks.forEach(t => { const i = parts.findIndex(p => p[2](t)); cnt[i]++; });
  const el = $('#donut'), R = 70, C = 2 * Math.PI * R; let off = 0, g = '';
  cnt.forEach((c, i) => { if (!c) return; const len = c / Math.max(1, tanks.length) * C;
    g += `<circle cx="85" cy="85" r="${R}" fill="none" stroke="${parts[i][1]}" stroke-width="22" stroke-dasharray="${Math.max(0, len - 2)} ${C}" stroke-dashoffset="${-off}" transform="rotate(-90 85 85)"/>`; off += len; });
  if (!tanks.length) g = `<circle cx="85" cy="85" r="${R}" fill="none" stroke="var(--line)" stroke-width="22"/>`;
  el.innerHTML = `<svg viewBox="0 0 170 170">${g}</svg><div class="mid"><b>${tanks.length}</b><span class="mute small">tanker</span></div>`;
  $('#donutLeg').innerHTML = parts.map((p, i) => `<span><i style="background:${p[1]}"></i>${p[0]}<b>${cnt[i]}</b></span>`).join('');
}
function drawLocs() {
  const rows = sortLocs().map(l => [l, S.tanks.filter(t => t.locationId === l.id).length]).filter(r => r[1]).sort((a, b) => b[1] - a[1]);
  const mx = Math.max(1, ...rows.map(r => r[1]));
  $('#bLoc').innerHTML = rows.length ? rows.map(([l, n]) => `<div class="bar c-${l.type}"><span title="${esc(l.name)}">${esc(l.name)}</span><i style="width:${Math.max(4, n / mx * 100)}%"></i><span>${n}</span></div>`).join('') : '<div class="mute">Kayıt yok.</div>';
}
let rT = 0; addEventListener('resize', () => { clearTimeout(rT); rT = setTimeout(() => { if (ME && location.hash === '#rapor') renderReport(); }, 200); });
addEventListener('hashchange', () => { if (location.hash === '#rapor') setTimeout(renderReport, 30); });
function renderReport() {
  const per = +$('#rPer').value || 30, from = Date.now() - per * 864e5, as = S.acts.filter(a => a.at >= from);
  const mvs = as.filter(a => a.kind === 'move'), dl = mvs.filter(a => locBy(a.to)?.type === 'musteri'), ws = as.filter(a => a.kind === 'wash');
  $('#kpis').innerHTML = [[dl.length, 'teslimat'], [ws.length, 'yıkama'], [mvs.length, 'hareket'], [new Set(mvs.map(a => a.tankId)).size, 'aktif araç'], [S.tanks.filter(ready).length, 'hazır tanker']].map(([n, l]) => `<div class="kpi"><b>${n}</b>${l}</div>`).join('');
  drawDaily(per, as); drawDonut(); drawLocs();
  const mc = {}, mw = {}, mvh = {}, mu = {};
  dl.forEach(a => { const k = a.toName || locName(a.to); mc[k] = (mc[k] || 0) + 1; });
  ws.forEach(a => { const k = a.place || 'Belirtilmemiş'; mw[k] = (mw[k] || 0) + 1; });
  mvs.forEach(a => { mvh[a.serial] = (mvh[a.serial] || 0) + 1; });
  as.forEach(a => { const k = a.byName || '—'; mu[k] = (mu[k] || 0) + 1; });
  bars($('#bCust'), mc); bars($('#bWash'), mw); bars($('#bVeh'), mvh); bars($('#bUser'), mu);
  const id = S.tanks.filter(t => locBy(t.locationId)?.type !== 'musteri' && days(t) > 14).sort((a, b) => days(b) - days(a));
  $('#idle').innerHTML = id.length ? id.map(t => tankItem(t, `<span class="badge b-mute">${days(t)} gün</span>`)).join('') : '<div class="empty">Bekleyen araç yok.</div>';
}
$('#rPer').addEventListener('change', renderReport);
function renderLocs() {
  const box = $('#lList');
  if (!S.locs.length) { box.innerHTML = '<div class="empty">Firmaları, depoları ve yıkama noktalarını soldan ekleyin.</div>'; return; }
  box.innerHTML = ['musteri', 'depo', 'yikama'].map(k => {
    const ls = sortLocs().filter(l => l.type === k); if (!ls.length) return '';
    return `<h3>${TYPES[k]}</h3>` + ls.map(l => { const n = S.tanks.filter(t => t.locationId === l.id).length;
      return `<div class="loc"><h4><span>${esc(l.name)}</span><span class="mute">${n} araç</span></h4><div class="act" style="margin-top:8px"><button data-ledit="${esc(l.id)}">Düzenle</button>${isAdmin() ? `<button data-ldel="${esc(l.id)}" ${n ? 'disabled title="İçinde araç varken silinemez"' : ''}>Sil</button>` : ''}</div></div>`; }).join('');
  }).join('');
}
function renderPlaces() {
  const cur = $('#wPlace').value, ys = sortLocs().filter(l => l.type === 'yikama');
  $('#wPlace').innerHTML = '<option value="">Seçin</option>' + ys.map(l => `<option>${esc(l.name)}</option>`).join('') + '<option value="Diğer">Diğer</option>';
  $('#wPlace').value = cur;
}
function renderSettings() {
  const a = isAdmin();
  if (document.activeElement?.closest?.('#rulesCard') == null) { $('#cWash').value = LIMIT; $('#cCust').value = CUST; $('#cCompany').value = S.set.company || ''; }
  ['cWash', 'cCust', 'cCompany', 'cSave'].forEach(i => $('#' + i).disabled = !a);
  $('#rulesNote').textContent = a ? '' : 'Kuralları yalnızca yönetici değiştirebilir.';
  $('#meInfo').textContent = `${ME.full_name || ME.username} · kullanıcı adı: ${ME.username} · ${a ? 'Yönetici' : 'Personel'}`;
  $('#meName').textContent = ME.full_name || ME.username;
}
function renderUsers() {
  $('#usersCard').hidden = !isAdmin(); if (!isAdmin()) return;
  $('#uList').innerHTML = S.users.map(u => `<div class="item" style="cursor:default"><span><b>${esc(u.full_name || u.username)}</b> <span class="mute">@${esc(u.username)}</span></span><span class="badge ${u.active ? 'b-ok' : 'b-mute'}">${u.role === 'admin' ? 'Yönetici' : 'Personel'}${u.active ? '' : ' · pasif'}</span>
    <span class="sub2"><button data-upw="${esc(u.id)}" style="min-height:36px">Şifre belirle</button> ${u.id !== ME.id ? `<button data-uact="${esc(u.id)}" data-on="${u.active ? 0 : 1}" style="min-height:36px">${u.active ? 'Pasif yap' : 'Aktif yap'}</button>` : ''}</span></div>`).join('');
}

/* ================= seri numarası kutusu ================= */
const score = (t, nq) => { const s = norm(t.serial); return (s === nq ? 8 : 0) + (s.startsWith(nq) ? 4 : 0) + (s.endsWith(nq) ? 2 : 0) + (t.type === 'Tanker' ? 1 : 0); };
const AC = (() => {
  const inp = $('#ser'), ul = $('#serL'); let items = [], hi = 0;
  const show = () => {
    const qq = up(inp.value), nq = norm(qq);
    items = S.tanks.filter(t => !qq || up(t.serial).includes(qq) || (nq && norm(t.serial).includes(nq)))
      .sort((a, b) => score(b, nq) - score(a, nq) || a.serial.localeCompare(b.serial, 'tr')).slice(0, 8);
    let h = items.map((t, i) => `<li data-i="${i}" class="${i === hi ? 'hi' : ''}"><b>${esc(t.serial)}</b><span>${esc(t.type)} · ${esc(locName(t.locationId))}</span></li>`).join('');
    if (qq && !S.tanks.some(t => norm(t.serial) === nq)) h += `<li data-new="1" class="new">+ Yeni araç kaydet: ${esc(inp.value.trim())}</li>`;
    ul.innerHTML = h; ul.hidden = !h;
  };
  const pick = t => { if (!t) return; inp.value = t.serial; ul.hidden = true; selTank = t; selLoc = null; renderCur(); renderLocChips(); };
  inp.addEventListener('input', () => { hi = 0; if (selTank && norm(inp.value) !== norm(selTank.serial)) { selTank = null; renderCur(); renderLocChips(); } show(); });
  inp.addEventListener('focus', show);
  inp.addEventListener('blur', () => setTimeout(() => { ul.hidden = true; }, 180));
  inp.addEventListener('keydown', e => {
    if (ul.hidden) return;
    if (e.key === 'ArrowDown') { hi = Math.min(hi + 1, items.length - 1); show(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { hi = Math.max(hi - 1, 0); show(); e.preventDefault(); }
    else if (e.key === 'Enter' && items[hi]) { e.preventDefault(); pick(items[hi]); }
    else if (e.key === 'Escape') ul.hidden = true;
  });
  ul.addEventListener('pointerdown', e => { const li = e.target.closest('li'); if (!li) return; e.preventDefault(); if (li.dataset.new) { ul.hidden = true; openAdd(inp.value.trim()); } else pick(items[+li.dataset.i]); });
  return { pick, clear: () => { inp.value = ''; selTank = null; renderCur(); renderLocChips(); }, typed: v => { inp.value = v; selTank = null; renderCur(); renderLocChips(); inp.focus(); hi = 0; show(); } };
})();

function findSerial(text) {
  const nt = norm(text); if (!nt) return null;
  let best = null, bd = 9, tie = false;
  for (const t of S.tanks) {
    const ns = norm(t.serial); if (ns.length < 3) continue;
    if (nt.includes(ns)) return t;
    const L = ns.length, tol = L <= 5 ? 1 : 2;
    for (let i = 0; i + L - 1 <= nt.length; i++) {
      for (const w of [L - 1, L, L + 1]) { if (w < 3 || i + w > nt.length) continue; const d = lev(nt.slice(i, i + w), ns); if (d > tol) continue;
        if (d < bd) { bd = d; best = t; tie = false; } else if (d === bd && best !== t) tie = true; }
    }
  }
  return tie ? null : best;
}

/* ================= OCR (telefonda, internete gönderilmez) ================= */
let ocrWorkers = {};
function binarize(bmp) {
  // yerel (uyarlamalı) eşikleme: renkli plaka/zemin üstündeki yazıyı ayırır
  const s = Math.min(1, 1600 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
  const W = c.width = Math.round(bmp.width * s), H = c.height = Math.round(bmp.height * s);
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(bmp, 0, 0, W, H);
  const d = x.getImageData(0, 0, W, H), p = d.data, g = new Float64Array(W * H), I = new Float64Array((W + 1) * (H + 1));
  for (let k = 0, q = 0; k < p.length; k += 4, q++) g[q] = .299 * p[k] + .587 * p[k + 1] + .114 * p[k + 2];
  for (let yy = 0; yy < H; yy++) { let row = 0; for (let xx = 0; xx < W; xx++) { row += g[yy * W + xx]; I[(yy + 1) * (W + 1) + xx + 1] = I[yy * (W + 1) + xx + 1] + row; } }
  const r = Math.max(8, Math.round(Math.max(W, H) / 24));
  for (let yy = 0; yy < H; yy++) for (let xx = 0; xx < W; xx++) {
    const x0 = Math.max(0, xx - r), x1 = Math.min(W, xx + r + 1), y0 = Math.max(0, yy - r), y1 = Math.min(H, yy + r + 1);
    const mean = (I[y1 * (W + 1) + x1] - I[y0 * (W + 1) + x1] - I[y1 * (W + 1) + x0] + I[y0 * (W + 1) + x0]) / ((x1 - x0) * (y1 - y0));
    const v = g[yy * W + xx] < mean * .82 ? 0 : 255, k = (yy * W + xx) * 4; p[k] = p[k + 1] = p[k + 2] = v;
  }
  x.putImageData(d, 0, 0); return c;
}
async function ocr(file, langs, onProg, opts) {
  await load(LIB.tess);
  const key = langs + (opts ? 'w' : '');
  if (!ocrWorkers[key]) {
    const abs = x => new URL(x, location.href).href;
    ocrWorkers[key] = Tesseract.createWorker(langs.split('+'), 1, { workerPath: abs('vendor/ocr/worker.min.js'), corePath: abs('vendor/ocr/'), langPath: abs('vendor/ocr/lang'), gzip: true,
      logger: m => { if (m.status && typeof m.progress === 'number') onProg?.(m.status, m.progress); } });
    ocrWorkers[key].catch(() => { delete ocrWorkers[key]; });
  }
  const w = await ocrWorkers[key];
  if (opts) {
    // seri no: birkaç okuma yöntemi sırayla denenir, kayıtlı bir araca uyan ilk sonuç alınır
    const bmp = await createImageBitmap(file), bin = binarize(bmp), orig = await shrink(file, 1800, .92);
    let all = '';
    for (const [img, psm] of [[bin, '12'], [bin, '11'], [orig, '12'], [orig, '11'], [bin, '6']]) {
      await w.setParameters({ ...opts, tessedit_pageseg_mode: psm });
      const t = (await w.recognize(img)).data.text || ''; all += '\n' + t;
      if (findSerial(t)) return t;
    }
    return all;
  }
  const { data } = await w.recognize(await shrink(file, 1800, .92));
  return data.text || '';
}
function progUI(el) {
  el.innerHTML = '<span class="lbl">Hazırlanıyor…</span><div class="prog"><i></i></div>'; el.hidden = false;
  return (st, p) => { const t = { 'loading tesseract core': 'Okuyucu yükleniyor', 'loading language traineddata': 'Dil paketi yükleniyor (ilk seferde)', 'initializing api': 'Başlatılıyor', 'recognizing text': 'Okunuyor' }[st] || 'Hazırlanıyor';
    const l = el.querySelector('.lbl'), i = el.querySelector('i'); if (l) l.textContent = t + '…'; if (i) i.style.width = Math.round(p * 100) + '%'; };
}
$('#scanF').addEventListener('change', async () => {
  const f = $('#scanF').files[0]; $('#scanF').value = ''; if (!f) return;
  const c = $('#cur'); c.className = 'cur'; const prog = progUI(c);
  try {
    const text = await ocr(f, 'eng', prog, { tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-/ ', tessedit_pageseg_mode: '11' });
    const m = findSerial(text);
    if (m) { AC.pick(m); toast('Okundu: ' + m.serial + ' — kontrol edin'); return; }
    const tok = (text.toUpperCase().match(/[A-Z0-9][A-Z0-9 -]{2,16}[A-Z0-9]/g) || []).map(s => s.trim()).filter(s => /\d/.test(s)).sort((a, b) => norm(b).length - norm(a).length)[0];
    renderCur();
    if (tok) { AC.typed(tok); toast('Okunan: ' + tok + ' — listeden doğru aracı seçin'); } else toast('Numara okunamadı. Daha yakından ve düz çekin ya da elle yazın.');
  } catch (e) { console.error(e); renderCur(); toast(e.message || 'Okuma başarısız oldu.'); }
});
function parseDates(text) {
  const out = [], today = dayNum(todayStr());
  const re = /(\d{1,2})\s*[./-]\s*(\d{1,2})\s*[./-]\s*(\d{2,4})/g; let m;
  while ((m = re.exec(text))) {
    let [, d, mo, y] = m; d = +d; mo = +mo; y = +y; if (y < 100) y += 2000;
    if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 2020 || y > 2100) continue;
    const s = `${y}-${pad(mo)}-${pad(d)}`, dn = dayNum(s);
    if (dn <= today && today - dn <= 120) out.push(s);
  }
  return out.sort((a, b) => dayNum(b) - dayNum(a));
}
async function readReceipt(f) {
  const p = $('#wRead'); const prog = progUI(p);
  try {
    const text = await ocr(f, 'tur+eng', prog);
    const out = [], places = sortLocs().filter(l => l.type === 'yikama'), T = up(text), words = T.split(/[^A-Z0-9ÇĞİÖŞÜ]+/);
    const ds = parseDates(text);
    if (ds.length) { $('#wDate').value = ds[0]; out.push('tarih ' + fmtD(ds[0])); }
    const pl = places.find(l => T.includes(up(l.name))) || places.find(l => up(l.name).split(/\s+/).some(w => w.length >= 4 && words.includes(w)));
    if (pl) { $('#wPlace').value = pl.name; $('#wPlaceO').hidden = true; out.push('yer ' + pl.name); }
    const m = findSerial(text);
    if (m) { if (!selTank || selTank.id !== m.id) { if (selTank) out.push('⚠ fişteki araç ' + m.serial + ', seçilen ' + selTank.serial); else { AC.pick(m); out.push('araç ' + m.serial); } } else out.push('araç ' + m.serial); }
    p.textContent = out.length ? 'Fişten okundu: ' + out.join(' · ') + '. Kontrol edip kaydedin.' : 'Fişten bilgi okunamadı; tarihi ve yeri elle girin.';
    if (ds[0]) { const age = dayNum(todayStr()) - dayNum(ds[0]); if (age > LIMIT) p.textContent += ` Dikkat: fiş ${age} günlük, süresi geçmiş.`; }
  } catch (e) { console.error(e); p.textContent = (e.message || 'Fiş okunamadı') + ' — bilgileri elle girin.'; }
}

/* ================= hareket / yıkama ================= */
function setMode(m) { mode = m; $('#mMove').setAttribute('aria-pressed', m === 'move'); $('#mWash').setAttribute('aria-pressed', m === 'wash'); $('#fMove').hidden = m !== 'move'; $('#fWash').hidden = m !== 'wash'; }
$('#mMove').onclick = () => setMode('move'); $('#mWash').onclick = () => setMode('wash');
$('#wFile').addEventListener('change', () => { washFile = $('#wFile').files[0] || null; thumb($('#wThumb'), washFile, '📷 Fişi çek — tarih ve yer otomatik okunur'); if (washFile) readReceipt(washFile); });
$('#mFile').addEventListener('change', () => { movePhoto = $('#mFile').files[0] || null; thumb($('#mThumb'), movePhoto, '📷 Teslim / araç fotoğrafı'); });
$('#wPlace').addEventListener('change', () => { $('#wPlaceO').hidden = $('#wPlace').value !== 'Diğer'; });

async function busy(btn, fn) {
  if (btn.disabled) return; btn.disabled = true; const tx = btn.textContent; btn.textContent = 'Kaydediliyor…';
  try { await fn(); } catch (e) { console.error(e); toast(e?.message?.includes('duplicate') ? 'Bu kayıt zaten var.' : (e?.message || 'Kaydedilemedi, tekrar deneyin.')); }
  finally { btn.disabled = false; btn.textContent = tx; }
}

$('#mSave').onclick = e => busy(e.currentTarget, async () => {
  if (!selTank) return toast('Önce aracı seçin.'); if (!selLoc) return toast('Nereye gittiğini seçin.');
  const t = selTank, to = locBy(selLoc), now = Date.now(), note = $('#mNote').value.trim(), st = selState || t.state || '';
  const pt = t.hitch && tankBy(t.hitch);
  let photo = null; if (movePhoto) photo = await uploadPhoto(movePhoto, 'hareket/' + t.id);
  const drv = up($('#mDrv').value).replace(/\s+/g, ' '), shNo = $('#mNo').value.trim(), hr = drv ? moveRate(to) : null;
  const act = await q(sb.from('acts').insert({ kind: 'move', vehicle_id: t.id, serial: t.serial, from_id: t.locationId || null, from_name: locBy(t.locationId)?.name || '', to_id: to.id, to_name: to.name, state: st, note, photo, driver: drv, shipment_no: shNo,
    prev: { state: t.state || '', since: t.locSince || 0, delivery: t.lastDeliveryAt || 0, withId: pt ? pt.id : '', withSerial: pt ? pt.serial : '', withSince: pt ? pt.locSince || 0 : 0 } }).select().single());
  let harMsg = '';
  if (drv) {
    await ensureDriver(drv);
    if (!hr) harMsg = ' · harcırah bulunamadı, Harcırah sekmesinden yazın';
    else if (shNo && await dupOf(shNo)) harMsg = ` · ${shNo} için harcırah zaten yazılmış`;
    else { await q(sb.from('harcirah').insert({ day: todayStr(), driver: drv, shipment_no: shNo, from_place: locBy(t.locationId)?.name || '', to_place: to.city || to.name, rate_name: hr.name, amount: hr.amount, type: hr.kind === 'ek' ? 'HARİCİ' : 'HARCIRAH', note, act_id: act.id }));
      harMsg = ` · harcırah ${tl(hr.amount)} yazıldı`; }
  }
  const upd = { location_id: to.id, state: st, loc_since: iso(now) }; if (to.type === 'musteri') upd.last_delivery_at = iso(now);
  await q(sb.from('vehicles').update(upd).eq('id', t.id));
  if (pt) { const pu = { location_id: to.id, loc_since: iso(now) }; if (to.type === 'musteri' && pt.type === 'Tanker') pu.last_delivery_at = iso(now); await q(sb.from('vehicles').update(pu).eq('id', pt.id)); }
  toast(`${t.serial}${pt ? ' + ' + pt.serial : ''} → ${to.name} kaydedildi${harMsg}`);
  selLoc = null; selState = ''; $('#mNote').value = ''; $('#mDrv').value = ''; $('#mNo').value = ''; renderMoveHar(); movePhoto = null; $('#mFile').value = ''; thumb($('#mThumb'), null, '📷 Teslim / araç fotoğrafı');
  AC.clear(); renderStates(); await reload('vehicles', 'acts', 'har', 'drivers');
});

$('#wSave').onclick = e => busy(e.currentTarget, async () => {
  if (!selTank) return toast('Önce tankeri seçin.'); if (selTank.type !== 'Tanker') return toast('Yıkama fişi sadece tankerler için.');
  const d = $('#wDate').value; if (!d) return toast('Fiş tarihini girin.');
  if (dayNum(d) > dayNum(todayStr())) return toast('Fiş tarihi ileri bir gün olamaz.');
  if (!washFile) return toast('Fişin fotoğrafını ekleyin.');
  const t = selTank, place = $('#wPlace').value === 'Diğer' ? ($('#wPlaceO').value.trim() || 'Diğer') : $('#wPlace').value;
  const photo = await uploadPhoto(washFile, 'fis/' + t.id), now = Date.now();
  await q(sb.from('acts').insert({ kind: 'wash', vehicle_id: t.id, serial: t.serial, wash_date: d, wash_place: place, photo }));
  await q(sb.from('vehicles').update({ last_wash_date: d, last_wash_place: place, last_wash_photo: photo, last_wash_at: iso(now), state: 'Temiz' }).eq('id', t.id));
  const age = dayNum(todayStr()) - dayNum(d);
  toast(age > LIMIT ? `Kaydedildi, ama fiş ${age} günlük: süresi geçmiş.` : `${t.serial} yıkama fişi kaydedildi`);
  washFile = null; $('#wFile').value = ''; thumb($('#wThumb'), null, '📷 Fişi çek — tarih ve yer otomatik okunur');
  $('#wDate').value = todayStr(); $('#wRead').hidden = true; $('#wPlaceO').hidden = true; $('#wPlaceO').value = ''; $('#wPlace').value = '';
  AC.clear(); await reload('vehicles', 'acts');
});

$('#recent').addEventListener('click', e => {
  const b = e.target.closest('[data-undo]'); if (!b) return;
  const a = S.acts.find(x => x.id === b.dataset.undo); if (!a) return; const p = a.prev || {};
  busy(b, async () => {
    await q(sb.from('vehicles').update({ location_id: a.from || null, state: p.state || '', loc_since: iso(p.since || Date.now()), last_delivery_at: p.delivery ? iso(p.delivery) : null }).eq('id', a.tankId));
    if (p.withId && tankBy(p.withId)) await q(sb.from('vehicles').update({ location_id: a.from || null, loc_since: iso(p.withSince || Date.now()) }).eq('id', p.withId));
    if (a.kind === 'move') await q(sb.from('harcirah').delete().eq('act_id', a.id));
    await q(sb.from('acts').delete().eq('id', a.id));
    toast(a.serial + ' eski yerine alındı'); await reload('vehicles', 'acts', 'har');
  });
});

/* ================= sheet ================= */
const ov = $('#ov'), sh = $('#sheet'); let onClose = null;
function openSheet(html, close) { onClose?.(); onClose = close || null; sh.innerHTML = '<button class="x" data-close>Kapat</button>' + html; ov.hidden = false; hydrate(sh); }
function closeSheet() { onClose?.(); onClose = null; ov.hidden = true; sh.innerHTML = ''; }
ov.addEventListener('click', e => { if (e.target === ov || e.target.closest('[data-close]')) closeSheet(); });
addEventListener('keydown', e => { if (e.key === 'Escape' && !ov.hidden) closeSheet(); });

function openAdd(serial, t) {
  const ed = !!t;
  openSheet(`<h2>${ed ? 'Aracı düzenle' : 'Yeni araç'}</h2>
   <label for="aS">Seri numarası</label><input id="aS" value="${esc(ed ? t.serial : serial || '')}" autocapitalize="characters">
   <label for="aT">Tür</label><select id="aT"><option>Tanker</option><option>Çekici</option></select>
   ${ed ? `<label for="aN">Not</label><input id="aN" value="${esc(t.note)}">` : `<label for="aL">Şu an nerede?</label><select id="aL"><option value="">Seçin</option>${sortLocs().map(l => `<option value="${esc(l.id)}">${esc(l.name)}</option>`).join('')}</select>`}
   <div class="act"><button class="pri" id="aSave">${ed ? 'Kaydet' : 'Ekle'}</button></div>`);
  if (ed) $('#aT').value = t.type;
  $('#aSave').onclick = ev => busy(ev.currentTarget, async () => {
    const s = $('#aS').value.trim().replace(/\s+/g, ' ').toLocaleUpperCase('tr'); if (!s) return toast('Seri numarası girin.');
    if (S.tanks.some(x => norm(x.serial) === norm(s) && (!ed || x.id !== t.id))) return toast('Bu seri numarası zaten kayıtlı.');
    const ty = $('#aT').value;
    if (ed) { await q(sb.from('vehicles').update({ serial: s, type: ty, note: $('#aN').value.trim() }).eq('id', t.id)); closeSheet(); toast('Güncellendi'); await reload('vehicles'); return; }
    const loc = $('#aL').value || null;
    const row = await q(sb.from('vehicles').insert({ serial: s, type: ty, location_id: loc }).select().single());
    await q(sb.from('acts').insert({ kind: 'create', vehicle_id: row.id, serial: s }));
    closeSheet(); toast(s + ' eklendi'); await reload('vehicles', 'acts');
    location.hash = '#hareket'; AC.pick(tankBy(row.id));
  });
}
$('#addT').onclick = () => openAdd('');

async function openTank(id) {
  const t = tankBy(id); if (!t) return; const w = wash(t);
  openSheet(`<span class="plate" style="font-size:28px">${esc(t.serial)}</span>
   <dl class="kv"><dt>Tür</dt><dd>${esc(t.type)}</dd><dt>Konum</dt><dd>${esc(locName(t.locationId))} <span class="mute" style="font-weight:400">${since(t)}</span></dd><dt>Durum</dt><dd>${esc(t.state || '—')}</dd>
   ${t.type === 'Tanker' ? `<dt>Yıkama</dt><dd>${badge(w)}${t.lastWash ? `<div class="mute" style="font-weight:400;margin-top:4px">Son fiş ${fmtD(t.lastWash.date)}${t.lastWash.place ? ' · ' + esc(t.lastWash.place) : ''}</div>` : ''}</dd>` : ''}
   ${t.note ? `<dt>Not</dt><dd>${esc(t.note)}</dd>` : ''}<dt>Güncelleme</dt><dd>${t.updatedAt ? fmtT(t.updatedAt) : '—'}</dd></dl>
   ${t.lastWash?.photo ? `<img class="photo" alt="Son yıkama fişi" data-photo="${esc(t.lastWash.photo)}">` : ''}
   <div id="dHitch" class="mt8"></div>
   <div class="act"><button class="pri" id="dMove">Taşı</button>${t.type === 'Tanker' ? '<button id="dWash">Fiş ekle</button>' : ''}<button id="dEdit">Düzenle</button>${isAdmin() ? '<button id="dDel">Sil</button>' : ''}</div>
   <div class="gal" id="dGal"></div>
   <h3>Geçmiş</h3><div class="feed" id="dHist">${S.acts.filter(a => a.tankId === t.id).slice(0, 40).map(a => `<div>${actLine(a)}</div>`).join('') || '<div class="mute">Kayıt yok.</div>'}</div>`);
  const gal = S.acts.filter(a => a.tankId === t.id && a.photo).slice(0, 12);
  $('#dGal').innerHTML = gal.map(a => `<img alt="Fotoğraf" data-ph="${esc(a.photo)}" data-photo="${esc(a.photo)}">`).join(''); hydrate(sh);
  const hb = $('#dHitch'), other = t.type === 'Tanker' ? 'Çekici' : 'Tanker';
  if (t.hitch && tankBy(t.hitch)) {
    hb.innerHTML = `<div class="cur rowBetween"><span>🔗 Bağlı ${other.toLowerCase()}: <b>${esc(tankBy(t.hitch).serial)}</b></span><button id="hOff">Ayır</button></div>`;
    $('#hOff').onclick = ev => busy(ev.currentTarget, async () => { const b = tankBy(t.hitch);
      await q(sb.from('vehicles').update({ hitch_id: null }).eq('id', t.id)); if (b) await q(sb.from('vehicles').update({ hitch_id: null }).eq('id', b.id));
      await q(sb.from('acts').insert({ kind: 'unhitch', vehicle_id: t.id, serial: t.serial, other_serial: b ? b.serial : '' }));
      closeSheet(); toast('Ayrıldı'); await reload('vehicles', 'acts'); });
  } else {
    const fr = S.tanks.filter(x => x.type === other && !(x.hitch && tankBy(x.hitch))).sort((a, b) => a.serial.localeCompare(b.serial, 'tr'));
    hb.innerHTML = fr.length ? `<div class="serRow"><select id="hSel"><option value="">${other} bağla…</option>${fr.map(x => `<option value="${esc(x.id)}">${esc(x.serial)} · ${esc(locName(x.locationId))}</option>`).join('')}</select><button id="hOn">Bağla</button></div>` : '';
    if (fr.length) $('#hOn').onclick = ev => busy(ev.currentTarget, async () => {
      const o = tankBy($('#hSel').value); if (!o) return toast(other + ' seçin.');
      const tanker = t.type === 'Tanker' ? t : o, cek = t.type === 'Tanker' ? o : t;
      await q(sb.from('vehicles').update({ hitch_id: cek.id }).eq('id', tanker.id));
      await q(sb.from('vehicles').update({ hitch_id: tanker.id, location_id: tanker.locationId || null, loc_since: iso(Date.now()) }).eq('id', cek.id));
      await q(sb.from('acts').insert({ kind: 'hitch', vehicle_id: tanker.id, serial: tanker.serial, other_serial: cek.serial }));
      closeSheet(); toast(tanker.serial + ' 🔗 ' + cek.serial + ' bağlandı'); await reload('vehicles', 'acts');
    });
  }
  const go = m => { closeSheet(); location.hash = '#hareket'; setMode(m); AC.pick(t); };
  $('#dMove').onclick = () => go('move'); if ($('#dWash')) $('#dWash').onclick = () => go('wash');
  $('#dEdit').onclick = () => openAdd('', t);
  if ($('#dDel')) $('#dDel').onclick = ev => { const b = ev.currentTarget; if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Emin misiniz? Tekrar dokunun'; b.style.color = 'var(--bad)'; return; }
    busy(b, async () => { await q(sb.from('vehicles').delete().eq('id', t.id)); closeSheet(); toast(t.serial + ' silindi'); await reload('vehicles', 'acts'); }); };
}
async function openPhoto(path) { openSheet(`<h2>Fotoğraf</h2><img class="photo" alt="Fotoğraf" data-photo="${esc(path)}">`); }
document.addEventListener('click', e => {
  const o = e.target.closest('[data-open]'); if (o) { openTank(o.dataset.open); return; }
  const p = e.target.closest('[data-ph]'); if (p) { e.preventDefault(); openPhoto(p.dataset.ph); }
});

/* ================= Excel ================= */
$('#expB').onclick = async () => {
  try {
    await load(LIB.xlsx);
    const rows = [...S.tanks].sort((a, b) => a.serial.localeCompare(b.serial, 'tr')).map(t => ({ 'Seri no': t.serial, 'Tür': t.type, 'Lokasyon': locName(t.locationId), 'Lokasyon türü': TYPES[locBy(t.locationId)?.type] || '', 'Durum': t.state, 'Kaç gündür': days(t), 'Bağlı': hitchTxt(t).replace('🔗 ', ''), 'Son yıkama fişi': fmtD(t.lastWash?.date), 'Yıkama yeri': t.lastWash?.place || '', 'Yıkama durumu': wash(t)?.t || '', 'Not': t.note }));
    const acts = S.acts.map(a => ({ 'Tarih': new Date(a.at).toLocaleString('tr-TR'), 'İşlem': { move: 'Hareket', wash: 'Yıkama', create: 'Kayıt', hitch: 'Bağlama', unhitch: 'Ayırma' }[a.kind] || a.kind, 'Seri no': a.serial, 'Nereden': a.fromName, 'Nereye': a.toName, 'Şoför': a.driver, 'Hareket no': a.shipmentNo, 'Durum': a.state, 'Fiş tarihi': fmtD(a.date), 'Yıkama yeri': a.place, 'Not': a.note, 'Kişi': a.byName }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Araçlar');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(acts), 'Hareketler');
    XLSX.writeFile(wb, `tank-takip-${todayStr()}.xlsx`);
  } catch (e) { toast(e.message || 'Excel oluşturulamadı.'); }
};
$('#impB').onclick = () => {
  openSheet(`<h2>Excel'den aktar</h2><p class="mute">Excel dosyanızı seçin ya da üç sütunu kopyalayıp aşağıya yapıştırın: <b>Seri no · Tür · Lokasyon</b>. Tür boşsa Tanker sayılır; bilinmeyen lokasyonlar Depo olarak eklenir; kayıtlı seri numaraları atlanır.</p>
   <label class="thumbBtn" for="impF" style="min-height:60px">📄 Excel dosyası seç (.xlsx, .xls, .csv)</label><input type="file" id="impF" accept=".xlsx,.xls,.csv" hidden>
   <label for="imp">veya yapıştırın</label><textarea id="imp" rows="8" placeholder="TNK-001	Tanker	Akdeniz Kimya"></textarea>
   <div class="act"><button class="pri" id="impGo">Aktar</button></div><p id="impMsg" class="mute"></p>`);
  let fileRows = null;
  $('#impF').onchange = async () => {
    const f = $('#impF').files[0]; if (!f) return;
    try { await load(LIB.xlsx); const wb = XLSX.read(await f.arrayBuffer()); const ws = wb.Sheets[wb.SheetNames[0]];
      fileRows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false }).map(r => r.map(c => String(c ?? '').trim()));
      $('#impMsg').textContent = `${f.name}: ${fileRows.length} satır okundu. Aktar'a basın.`; } catch (e) { $('#impMsg').textContent = 'Dosya okunamadı.'; }
  };
  $('#impGo').onclick = ev => busy(ev.currentTarget, async () => {
    const rows = (fileRows || $('#imp').value.split(/\r?\n/).map(r => r.split(/\t|;/).map(c => c.trim()))).filter(r => r[0] && !/^seri/i.test(r[0]));
    let add = 0, skip = 0;
    for (const [s0, ty, ln] of rows) {
      const s = s0.replace(/\s+/g, ' ').toLocaleUpperCase('tr');
      if (S.tanks.some(t => norm(t.serial) === norm(s))) { skip++; continue; }
      let loc = null;
      if (ln) { let l = S.locs.find(x => up(x.name) === up(ln));
        if (!l) { const r = await q(sb.from('locations').insert({ name: ln, type: 'depo' }).select().single()); l = { id: r.id, name: r.name, type: r.type }; S.locs.push(l); }
        loc = l.id; }
      const type = /çek|cek/i.test(ty || '') ? 'Çekici' : 'Tanker';
      const r = await q(sb.from('vehicles').insert({ serial: s, type, location_id: loc }).select().single());
      S.tanks.push(mv(r)); add++; $('#impMsg').textContent = add + ' kayıt eklendi…';
    }
    $('#impMsg').textContent = `${add} kayıt eklendi${skip ? ', ' + skip + ' tekrar atlandı' : ''}.`; toast('Aktarım bitti');
    await reload('vehicles', 'locations');
  });
};

/* ================= lokasyon / kurallar / kullanıcılar ================= */
function resetLoc() { editLoc = null; $('#lName').value = ''; $('#lCity').value = ''; $('#lfT').textContent = 'Lokasyon ekle'; $('#lCancel').hidden = true; }
$('#lCancel').onclick = resetLoc;
$('#lSave').onclick = e => busy(e.currentTarget, async () => {
  const n = $('#lName').value.trim(), ty = $('#lType').value, city = $('#lCity').value.trim(); if (!n) return toast('Ad girin.');
  if (S.locs.some(l => up(l.name) === up(n) && l.id !== editLoc)) return toast('Bu isimde lokasyon var.');
  if (editLoc) await q(sb.from('locations').update({ name: n, type: ty, city }).eq('id', editLoc));
  else await q(sb.from('locations').insert({ name: n, type: ty, city }));
  toast(n + ' kaydedildi'); resetLoc(); await reload('locations');
});
$('#lList').addEventListener('click', e => {
  const ed = e.target.closest('[data-ledit]');
  if (ed) { const l = locBy(ed.dataset.ledit); editLoc = l.id; $('#lName').value = l.name; $('#lCity').value = l.city || ''; $('#lType').value = l.type; $('#lfT').textContent = 'Lokasyonu düzenle'; $('#lCancel').hidden = false; $('#lName').focus(); scrollTo({ top: 0, behavior: 'smooth' }); return; }
  const d = e.target.closest('[data-ldel]');
  if (d) { if (!d.dataset.sure) { d.dataset.sure = 1; d.textContent = 'Emin misiniz?'; return; } busy(d, async () => { await q(sb.from('locations').delete().eq('id', d.dataset.ldel)); toast('Silindi'); await reload('locations'); }); }
});
$('#cSave').onclick = e => busy(e.currentTarget, async () => {
  const w = Math.round(+$('#cWash').value), c = Math.round(+$('#cCust').value); if (!(w >= 1 && w <= 30 && c >= 1 && c <= 90)) return toast('Gün sayılarını kontrol edin.');
  await q(sb.from('settings').update({ wash_days: w, cust_days: c, company: $('#cCompany').value.trim() }).eq('id', 1)); toast('Kurallar kaydedildi'); $('#cSave').blur(); await reload('settings');
});
$('#pwSave').onclick = e => busy(e.currentTarget, async () => {
  const a = $('#pw1').value, b = $('#pw2').value; if (a.length < 6) return toast('Şifre en az 6 karakter olmalı.'); if (a !== b) return toast('Şifreler aynı değil.');
  const { error } = await sb.auth.updateUser({ password: a }); if (error) throw error; $('#pw1').value = $('#pw2').value = ''; toast('Şifreniz değiştirildi');
});
$('#logout').onclick = async () => { await sb.auth.signOut(); location.reload(); };
$('#meBtn').onclick = () => { location.hash = '#ayarlar'; };
$('#nuSave').onclick = e => busy(e.currentTarget, async () => {
  const u = userKey($('#nuUser').value), p = $('#nuPass').value, n = $('#nuName').value.trim();
  if (!/^[a-z0-9._-]{3,30}$/.test(u)) return toast('Kullanıcı adı 3-30 karakter: küçük harf, rakam, nokta, tire (Türkçe karakter yok).');
  if (p.length < 6) return toast('Şifre en az 6 karakter olmalı.');
  await q(sb.rpc('admin_create_user', { p_username: u, p_password: p, p_full_name: n, p_role: $('#nuRole').value }));
  toast(`${u} oluşturuldu. Kullanıcı adı ve şifreyi kişiye iletin.`); $('#nuUser').value = $('#nuPass').value = $('#nuName').value = ''; await reload('profiles');
});
$('#uList').addEventListener('click', e => {
  const pw = e.target.closest('[data-upw]');
  if (pw) { const u = S.users.find(x => x.id === pw.dataset.upw);
    openSheet(`<h2>Şifre belirle</h2><p class="mute">${esc(u.full_name || u.username)} (@${esc(u.username)}) için yeni şifre.</p><label for="spw">Yeni şifre</label><input id="spw" autocomplete="new-password"><div class="act"><button class="pri" id="spwGo">Kaydet</button></div>`);
    $('#spwGo').onclick = ev => busy(ev.currentTarget, async () => { const p = $('#spw').value; if (p.length < 6) return toast('En az 6 karakter.'); await q(sb.rpc('admin_set_password', { p_user: u.id, p_password: p })); closeSheet(); toast('Şifre değiştirildi'); });
    return; }
  const ac = e.target.closest('[data-uact]');
  if (ac) busy(ac, async () => { await q(sb.rpc('admin_set_active', { p_user: ac.dataset.uact, p_active: ac.dataset.on === '1' })); toast('Güncellendi'); await reload('profiles'); });
});

/* ================= sor (yerel) ================= */
const QS = ['Hazır tankerler', 'Fişi geçenler', 'Yarın fişi dolacaklar', 'Müşteride bekleyenler', 'Bu hafta teslimatlar', 'Bu ay yıkamalar', '7 gündür bekleyenler', 'Kirli tanklar', 'Çekiciler', 'Kaç araç nerede'];
$('#askC').innerHTML = QS.map(x => `<button data-q="${esc(x)}">${esc(x)}</button>`).join('');
$('#askC').addEventListener('click', e => { const b = e.target.closest('[data-q]'); if (b) { $('#askQ').value = b.dataset.q; ask(); } });
$('#askB').onclick = () => ask(); $('#askQ').addEventListener('keydown', e => { if (e.key === 'Enter') ask(); });
const chip = t => `<button class="plate" style="font-size:16px;cursor:pointer;min-height:0;padding:1px 8px" data-open="${esc(t.id)}">${esc(t.serial)}</button>`;
const tline = (t, ex) => `<div class="tline">${chip(t)} <span class="mute">${esc(t.type)}</span> · ${esc(locName(t.locationId))}${t.state ? ' · ' + esc(t.state) : ''} · ${since(t)}${ex ? ' · ' + ex : ''}</div>`;
const block = (title, ts, ex) => `<b>${esc(title)}: ${ts.length}</b>` + (ts.length ? ts.map(t => tline(t, ex && ex(t))).join('') : '<div class="mute">Kayıt yok.</div>');
const has = (Q, ...w) => w.some(x => Q.includes(x));
function period(Q) {
  const d = new Date(); d.setHours(0, 0, 0, 0); const t0 = d.getTime();
  if (has(Q, 'BUGÜN')) return [t0, 'bugün']; if (has(Q, 'DÜN')) return [t0 - 864e5, 'dünden beri'];
  if (has(Q, 'HAFTA')) return [Date.now() - 7 * 864e5, 'son 7 gün']; if (has(Q, 'YIL')) return [Date.now() - 365 * 864e5, 'son 1 yıl'];
  return [Date.now() - 30 * 864e5, 'son 30 gün'];
}
function countTable(m) { const e = Object.entries(m).sort((a, b) => b[1] - a[1]), mx = Math.max(1, ...e.map(x => x[1]));
  return e.length ? e.map(([k, v]) => `<div class="bar"><span>${esc(k)}</span><i style="width:${Math.max(3, v / mx * 100)}%"></i><span>${v}</span></div>`).join('') : '<div class="mute">Kayıt yok.</div>'; }
function answer(qs) {
  const Q = up(qs), nQ = norm(qs), num = +(Q.match(/(\d+)\s*GÜN/) || [])[1] || 0;
  const tk = S.tanks.filter(t => norm(t.serial).length >= 3 && nQ.includes(norm(t.serial)));
  if (tk.length) return tk.map(t => { const w = wash(t), as = S.acts.filter(a => a.tankId === t.id).slice(0, 8);
    return `${tline(t)}${w ? '<div class="mt8">' + badge(w) + '</div>' : ''}${hitchTxt(t) ? '<div>' + esc(hitchTxt(t)) + '</div>' : ''}<div class="feed mt8">${as.map(a => `<div>${actLine(a)}</div>`).join('') || '<div class="mute">Hareket yok.</div>'}</div>`; }).join('<br>');
  const [from, pl] = period(Q), words = Q.split(/[^A-Z0-9ÇĞİÖŞÜ]+/);
  const lc = S.locs.find(l => Q.includes(up(l.name))) || S.locs.find(l => up(l.name).split(/\s+/).some(w => w.length >= 4 && words.includes(w)));
  if (has(Q, 'TESLİMAT', 'SEVK', 'GÖNDER', 'GİTTİ')) {
    const dl = S.acts.filter(a => a.kind === 'move' && a.at >= from && locBy(a.to)?.type === 'musteri' && (!lc || a.to === lc.id));
    if (lc) return `<b>${esc(lc.name)} — ${pl}: ${dl.length} teslimat</b>` + dl.map(a => `<div class="tline">${actLine(a)}</div>`).join('');
    const m = {}; dl.forEach(a => { const k = a.toName || locName(a.to); m[k] = (m[k] || 0) + 1; });
    return `<b>${pl}: toplam ${dl.length} teslimat</b><div class="bars mt8">${countTable(m)}</div>`;
  }
  if (has(Q, 'YIKAMA', 'YIKANDI', 'YIKANAN') && !has(Q, 'GEÇ', 'DOL', 'BİT', 'SÜRE', 'YARIN', 'YIKANMA')) {
    const ws = S.acts.filter(a => a.kind === 'wash' && a.at >= from); const m = {}; ws.forEach(a => { const k = a.place || 'Belirtilmemiş'; m[k] = (m[k] || 0) + 1; });
    return `<b>${pl}: toplam ${ws.length} yıkama</b><div class="bars mt8">${countTable(m)}</div>`;
  }
  if (has(Q, 'YARIN')) return block('Fişi yarın son gününe girecek tankerler', S.tanks.filter(t => wash(t)?.t === 'Fiş yarın son gün'), t => t.lastWash ? 'fiş ' + fmtD(t.lastWash.date) : '');
  if (has(Q, 'FİŞ', 'YIKANMA', 'SÜRE')) return block('Fişi geçen / son gününde / yıkanmamış tankerler', S.tanks.filter(t => wash(t)?.a), t => badge(wash(t)));
  if (has(Q, 'HAZIR', 'KULLAN', 'MÜSAİT')) return block('Kullanıma hazır tankerler', S.tanks.filter(ready).filter(t => !lc || t.locationId === lc.id), t => badge(wash(t)));
  if (has(Q, 'MÜŞTERİ') && !lc) { const ts = S.tanks.filter(t => locBy(t.locationId)?.type === 'musteri' && (!num || days(t) >= num)).sort((a, b) => days(b) - days(a)); return block('Müşteride bekleyen araçlar' + (num ? ` (${num}+ gün)` : ''), ts); }
  if (has(Q, 'BEKLE', 'KIPIRDA', 'DURAN', 'UZUN')) { const n = num || 7; const ts = S.tanks.filter(t => locBy(t.locationId)?.type !== 'musteri' && (!lc || t.locationId === lc.id) && days(t) >= n).sort((a, b) => days(b) - days(a)); return block(`${n} gündür veya daha uzun süredir yerinden kıpırdamayanlar`, ts); }
  for (const st of STATES) if (Q.includes(up(st))) return block(st + ' araçlar', S.tanks.filter(t => t.state === st && (!lc || t.locationId === lc.id)));
  if (has(Q, 'ÇEKİCİ')) return block('Çekiciler', S.tanks.filter(t => t.type === 'Çekici').sort((a, b) => a.serial.localeCompare(b.serial, 'tr')), t => hitchTxt(t) ? esc(hitchTxt(t)) : 'boşta');
  if (lc) return block(lc.name + ' — şu an orada olanlar', S.tanks.filter(t => t.locationId === lc.id));
  if (has(Q, 'KAÇ', 'TOPLAM', 'SAYI', 'NEREDE')) { const m = {}; S.tanks.forEach(t => { const k = locName(t.locationId); m[k] = (m[k] || 0) + 1; }); return `<b>Toplam ${S.tanks.length} araç</b><div class="bars mt8">${countTable(m)}</div>`; }
  return `<b>Bunu anlayamadım.</b><div class="mute mt8">Şunları deneyin: bir seri numarası (geçmişi gelir), bir firma/depo adı (orada olanlar), “hazır”, “fişi geçenler”, “yarın”, “müşteride bekleyenler”, “10 gündür bekleyenler”, “bu hafta teslimat”, “Akdeniz teslimat bu ay”, “bu ay yıkama”, “kirli”, “çekiciler”, “kaç araç nerede”.</div>`;
}
function ask() { const v = $('#askQ').value.trim(); if (!v) return; const out = $('#askA'); out.hidden = false; out.innerHTML = answer(v); }

/* ================= harcırah ================= */
let hView = todayStr(), hRate = null, hDupOk = '';
function HV() { return hView; }
const HTYPES = ['HARCIRAH', 'HARİCİ', 'TEŞVİK%10', 'TEŞVİK%20'];
const KIND = { il: 'Gidilen yer', ek: 'Ek ödeme', barry: 'Barry çikolata' };
const tl = n => (Math.round((+n || 0) * 100) / 100).toLocaleString('tr-TR') + ' TL';
const fold = s => up(s).replace(/[İ]/g, 'I').replace(/Ş/g, 'S').replace(/Ğ/g, 'G').replace(/Ü/g, 'U').replace(/Ö/g, 'O').replace(/Ç/g, 'C');
const toks = s => fold(s).split(/[^A-Z0-9]+/).filter(w => w.length >= 3);
const STOP = new Set(['IST', 'YAKASI', 'FARKI', 'ICIN', 'OLAN', 'YERLER', 'SONRASI', 'OLUP', 'CIKISLI', 'ILI', 'BARRY', 'GAR', 'DAHIL']);
const dayAdd = (s, n) => { const [y, m, d] = s.split('-').map(Number); return ymd(new Date(y, m - 1, d + n)); };
const shortName = n => String(n).replace(/\s*\(.*?\)\s*/g, ' ').replace(/\s+/g, ' ').trim();

function rateScore(r, qt) {
  const nt = toks(r.name).filter(w => !STOP.has(w)), at = toks(r.aliases || '');
  let sc = 0; const used = new Set();
  for (const w of qt) {
    const hitN = nt.find(x => x === w || (w.length >= 4 && x.startsWith(w)) || (x.length >= 4 && w.startsWith(x)));
    if (hitN) { sc += 2; used.add(hitN); continue; }
    if (at.some(x => x === w || (w.length >= 4 && x.startsWith(w)))) sc += 2;
  }
  if (!sc) return 0;
  const barry = r.kind === 'barry' && !qt.some(w => w === 'BARRY' || w.startsWith('CIKOLATA')) ? 1.5 : 0;
  return sc - 0.3 * nt.filter(x => !used.has(x)).length + (r.kind === 'il' ? 0.2 : 0) - barry;
}
function matchRates(text, n = 5) {
  const qt = toks(text); if (!qt.length) return [];
  return S.rates.map(r => [r, rateScore(r, qt)]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1] || a[0].sort - b[0].sort).slice(0, n).map(x => x[0]);
}
function matchDriver(text) {
  const t = fold(text); let best = null, bs = 0;
  for (const d of S.drivers) {
    const parts = toks(d.name); if (!parts.length) continue;
    const hit = parts.filter(p => new RegExp('(^|[^A-Z0-9])' + p + '([^A-Z0-9]|$)').test(t)).length;
    const sc = hit === parts.length ? 10 + parts.length : hit >= 2 ? hit : 0;
    if (sc > bs) { bs = sc; best = d; }
  }
  return best;
}

function harInit() {
  $('#hDay').value = todayStr(); $('#hView').value = hView;
  $('#hR1').value = $('#hR2').value = '';
}
function renderHar() {
  if (!ME) return;
  $('#drvList').innerHTML = S.drivers.filter(d => d.active).map(d => `<option value="${esc(d.name)}">`).join('');
  const pl = new Set([...S.locs.map(l => l.name), ...S.rates.filter(r => r.kind === 'il').map(r => shortName(r.name)), 'Kocaeli', 'Gebze', 'Dilovası']);
  $('#placeList').innerHTML = [...pl].map(n => `<option value="${esc(n)}">`).join('');
  renderSug(); renderHarList();
}
function renderSug() {
  const box = $('#hSug'), to = $('#hTo').value.trim();
  if (!to) { box.innerHTML = ''; return; }
  const ms = matchRates(to);
  if (!ms.length) { box.innerHTML = '<span class="mute small">Tabloda bulunamadı. Tutarı elle yazın ya da tabloya yer ekleyin.</span>'; return; }
  box.innerHTML = ms.map(r => `<button data-rid="${esc(r.id)}" aria-pressed="${hRate?.id === r.id}" title="${esc(r.name)}">${esc(shortName(r.name).slice(0, 48))}<small>${tl(r.amount)}</small></button>`).join('');
}
function pickRate(r) {
  hRate = r; $('#hAmt').value = r ? r.amount : '';
  if (r) $('#hType').value = r.kind === 'ek' ? 'HARİCİ' : 'HARCIRAH';
  renderSug();
}
$('#hTo').addEventListener('input', () => { const m = matchRates($('#hTo').value)[0] || null; pickRate(m); });
$('#hSug').addEventListener('click', e => { const b = e.target.closest('[data-rid]'); if (b) pickRate(S.rates.find(r => r.id === b.dataset.rid)); });
$('#hAmt').addEventListener('input', () => { if (hRate && +$('#hAmt').value !== +hRate.amount) { hRate = null; renderSug(); } });
$('#hNo').addEventListener('input', () => { hDupOk = ''; });

async function ensureDriver(name) {
  if (S.drivers.some(d => up(d.name) === name)) return;
  try { await q(sb.from('drivers').insert({ name })); S.drivers.push({ name, active: true }); } catch (e) { /* zaten var */ }
}
async function dupOf(no) {
  if (!no) return null;
  const r = await q(sb.from('harcirah').select('day,driver,amount,type').eq('shipment_no', no).limit(1));
  return r[0] || null;
}
$('#hSave').onclick = e => busy(e.currentTarget, async () => {
  const day = $('#hDay').value, no = $('#hNo').value.trim(), drv = up($('#hDrv').value).replace(/\s+/g, ' '), amt = +$('#hAmt').value, type = $('#hType').value;
  if (!day) return toast('Tarihi seçin.'); if (!drv) return toast('Şoförün adını soyadını yazın.');
  if (!(amt > 0)) return toast('Tutar bulunamadı. Nereye kısmını kontrol edin ya da tutarı elle yazın.');
  if (no && hDupOk !== no) { const d = await dupOf(no); if (d) { hDupOk = no; return toast(`Dikkat: ${no} hareket no zaten yazılmış (${fmtD(d.day)}, ${d.driver}, ${tl(d.amount)}). Yine de eklemek için tekrar Kaydet'e basın.`); } }
  await q(sb.from('harcirah').insert({ day, driver: drv, shipment_no: no, from_place: $('#hFrom').value.trim(), to_place: $('#hTo').value.trim(), rate_name: hRate?.name || '', amount: amt, type, note: $('#hNote').value.trim() }));
  await ensureDriver(drv);
  toast(`${drv} · ${tl(amt)} kaydedildi`);
  $('#hNo').value = $('#hDrv').value = $('#hTo').value = $('#hAmt').value = $('#hNote').value = ''; hRate = null; hDupOk = ''; $('#hType').value = 'HARCIRAH';
  if (day !== hView) { hView = day; $('#hView').value = day; }
  await reload('har', 'drivers'); $('#hNo').focus();
});

/* günlük liste */
const canEdit = h => isAdmin() || (h.by === ME.id && dayNum(h.day) >= dayNum(todayStr()) - 1);
function renderHarList() {
  const rs = S.har, tot = rs.reduce((a, b) => a + (+b.amount || 0), 0);
  $('#hTot').innerHTML = rs.length ? `<b>${rs.length} iş · ${tl(tot)}</b>` : '';
  const cnt = {}; rs.forEach(r => { if (r.shipment_no) cnt[r.shipment_no] = (cnt[r.shipment_no] || 0) + 1; });
  $('#hList').innerHTML = rs.length ? rs.map(r => `<button class="hrow ${cnt[r.shipment_no] > 1 ? 'warn' : ''}" data-hid="${esc(r.id)}"><span><b>${esc(r.driver)}</b> <span class="mute">${esc(r.shipment_no || 'no yok')}</span></span><span class="amt">${tl(r.amount)}</span>
    <span class="sub2">${esc(r.from_place)}${r.from_place ? ' → ' : ''}${esc(r.to_place || shortName(r.rate_name))} · ${esc(r.type)}${r.note ? ' · ' + esc(r.note) : ''}${cnt[r.shipment_no] > 1 ? ' · ⚠ aynı hareket no iki kez' : ''}${r.by_name ? ' · ' + esc(r.by_name) : ''}</span></button>`).join('')
    : `<div class="empty">${fmtD(hView)} için kayıt yok.</div>`;
}
const goDay = d => { hView = d; $('#hView').value = d; reload('har'); };
$('#hView').addEventListener('change', () => { if ($('#hView').value) goDay($('#hView').value); });
$('#hPrevD').onclick = () => goDay(dayAdd(hView, -1)); $('#hNextD').onclick = () => goDay(dayAdd(hView, 1));
$('#hList').addEventListener('click', e => {
  const b = e.target.closest('[data-hid]'); if (!b) return; const h = S.har.find(x => x.id === b.dataset.hid); if (!h) return;
  const ok = canEdit(h);
  openSheet(`<h2>${esc(h.driver)}</h2><p class="mute">${fmtD(h.day)} · ${esc(h.from_place)}${h.from_place ? ' → ' : ''}${esc(h.to_place)}${h.rate_name ? '<br>Tablo: ' + esc(h.rate_name) : ''}${h.by_name ? '<br>Yazan: ' + esc(h.by_name) : ''}</p>
   <label for="eNo">Hareket no</label><input id="eNo" value="${esc(h.shipment_no)}" ${ok ? '' : 'disabled'}>
   <label for="eDrv">Şoför</label><input id="eDrv" value="${esc(h.driver)}" list="drvList" ${ok ? '' : 'disabled'}>
   <div class="two"><div><label for="eAmt">Tutar</label><input id="eAmt" type="number" value="${esc(h.amount)}" ${ok ? '' : 'disabled'}></div>
   <div><label for="eType">Türü</label><select id="eType" ${ok ? '' : 'disabled'}>${HTYPES.map(t => `<option ${t === h.type ? 'selected' : ''}>${t}</option>`).join('')}</select></div></div>
   <label for="eNote">Açıklama</label><input id="eNote" value="${esc(h.note)}" ${ok ? '' : 'disabled'}>
   ${ok ? '<div class="act"><button class="pri" id="eSave">Kaydet</button><button id="eDel">Sil</button></div>' : '<p class="mute small">Bu kaydı yalnızca yönetici değiştirebilir.</p>'}`);
  if (!ok) return;
  $('#eSave').onclick = ev => busy(ev.currentTarget, async () => {
    const amt = +$('#eAmt').value; if (!(amt > 0)) return toast('Tutarı kontrol edin.');
    await q(sb.from('harcirah').update({ shipment_no: $('#eNo').value.trim(), driver: up($('#eDrv').value).replace(/\s+/g, ' '), amount: amt, type: $('#eType').value, note: $('#eNote').value.trim() }).eq('id', h.id));
    closeSheet(); toast('Güncellendi'); await reload('har');
  });
  $('#eDel').onclick = ev => { const x = ev.currentTarget; if (!x.dataset.sure) { x.dataset.sure = 1; x.textContent = 'Emin misiniz? Tekrar dokunun'; x.style.color = 'var(--bad)'; return; }
    busy(x, async () => { await q(sb.from('harcirah').delete().eq('id', h.id)); closeSheet(); toast('Silindi'); await reload('har'); }); };
});

/* Excel */
async function harExcel(rows, fname) {
  if (!rows.length) return toast('Bu tarihlerde kayıt yok.');
  await load(LIB.xlsx);
  const head = ['TARİH', 'ADI SOYADI', 'TUTAR', 'TÜRÜ', 'SHIPMENTNO', 'AÇIKLAMA', 'NEREDEN', 'NEREYE'];
  const data = rows.map(r => {
    return [dayNum(r.day) + 25569, r.driver, +r.amount, r.type, /^\d+$/.test(r.shipment_no) ? +r.shipment_no : r.shipment_no, r.note || '', r.from_place || '', r.to_place || shortName(r.rate_name)]; });
  const ws = XLSX.utils.aoa_to_sheet([head, ...data]);
  for (let i = 0; i < data.length; i++) { const c = ws['A' + (i + 2)]; if (c) { c.z = 'dd\\.mm\\.yyyy'; } const t = ws['C' + (i + 2)]; if (t) t.z = '#,##0'; }
  ws['!cols'] = [{ wch: 11 }, { wch: 24 }, { wch: 10 }, { wch: 11 }, { wch: 12 }, { wch: 30 }, { wch: 16 }, { wch: 22 }];
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'LİSTESİ');
  const sum = {}; rows.forEach(r => { const k = r.driver; sum[k] ||= { 'ADI SOYADI': k, 'İŞ': 0, 'HARCIRAH': 0, 'HARİCİ': 0, 'TEŞVİK': 0, 'TOPLAM': 0 }; const s = sum[k]; s['İŞ']++; s[r.type.startsWith('TEŞVİK') ? 'TEŞVİK' : r.type] += +r.amount; s['TOPLAM'] += +r.amount; });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(Object.values(sum).sort((a, b) => a['ADI SOYADI'].localeCompare(b['ADI SOYADI'], 'tr'))), 'Şoför toplamı');
  XLSX.writeFile(wb, fname);
}
$('#hXrange').onclick = e => busy(e.currentTarget, async () => {
  const a = $('#hR1').value || '2000-01-01', b = $('#hR2').value || '2100-12-31'; if (a > b) return toast('Tarih aralığını kontrol edin.');
  let all = [], from = 0;
  for (;;) { const r = await q(sb.from('harcirah').select('*').gte('day', a).lte('day', b).order('day').order('at').range(from, from + 999)); all = all.concat(r); if (r.length < 1000) break; from += 1000; }
  await harExcel(all, !$('#hR1').value && !$('#hR2').value ? `harcirah-odeme-tablosu-${todayStr()}.xlsx` : a === b ? `harcirah-${a}.xlsx` : `harcirah-${a}_${b}.xlsx`);
});

/* tablo */
function rateListHtml(qq) {
  const list = qq ? matchRates(qq, 30).concat(S.rates.filter(r => fold(r.name).includes(fold(qq)))).filter((r, i, a) => a.indexOf(r) === i) : S.rates.filter(r => r.kind === 'il');
  return list.length ? list.slice(0, 60).map(r => `<div class="rateRow" ${isAdmin() ? `data-rate="${esc(r.id)}"` : ''}><span>${esc(r.name)}<small>${KIND[r.kind]}${r.aliases ? ' · ' + esc(r.aliases) : ''}</small></span><b>${tl(r.amount)}</b></div>`).join('') : '<div class="empty">Bulunamadı.</div>';
}
function openRates() {
  openSheet(`<h2>Harcırah tablosu</h2><input id="hRq" type="search" placeholder="Yer ara (ör. İzmir, yıkama, Barry)"><div class="list mt8" id="hRates">${rateListHtml('')}</div>
    ${isAdmin() ? '<p class="mute small mt8">Tutarı değiştirmek için satıra dokunun.</p><div class="act"><button id="hRateAdd">+ Yer ekle</button></div>' : ''}`);
  $('#hRq').addEventListener('input', () => { $('#hRates').innerHTML = rateListHtml($('#hRq').value.trim()); });
  $('#hRates').addEventListener('click', e => { const b = e.target.closest('[data-rate]'); if (b) openRate(S.rates.find(r => r.id === b.dataset.rate)); });
  if ($('#hRateAdd')) $('#hRateAdd').onclick = () => openRate(null);
}
$('#hRatesB').onclick = openRates;
function openRate(r) {
  openSheet(`<h2>${r ? 'Kalemi düzenle' : 'Yeni yer / kalem'}</h2>
   <label for="rN">Ad</label><input id="rN" value="${esc(r?.name || '')}">
   <div class="two"><div><label for="rA">Tutar (TL)</label><input id="rA" type="number" value="${esc(r?.amount ?? '')}"></div>
   <div><label for="rK">Türü</label><select id="rK">${Object.entries(KIND).map(([k, v]) => `<option value="${k}" ${r?.kind === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div></div>
   <label for="rAl">Diğer adları / ilçeler (boşlukla)</label><input id="rAl" value="${esc(r?.aliases || '')}" placeholder="ör. Torbalı Aliağa Kemalpaşa">
   <p class="mute small">Buraya yazılan ilçe ve semtler “Nereye” kısmında bu kalemi otomatik bulur.</p>
   <div class="act"><button class="pri" id="rSave">Kaydet</button>${r ? '<button id="rDel">Sil</button>' : ''}</div>`);
  $('#rSave').onclick = ev => busy(ev.currentTarget, async () => {
    const row = { name: $('#rN').value.trim(), amount: +$('#rA').value, kind: $('#rK').value, aliases: $('#rAl').value.trim(), updated_at: iso(Date.now()) };
    if (!row.name || !(row.amount >= 0)) return toast('Ad ve tutar girin.');
    if (r) await q(sb.from('harcirah_rates').update(row).eq('id', r.id)); else await q(sb.from('harcirah_rates').insert({ ...row, sort: Math.max(0, ...S.rates.map(x => x.sort)) + 1 }));
    closeSheet(); toast('Tablo güncellendi'); await reload('rates');
  });
  if (r) $('#rDel').onclick = ev => { const x = ev.currentTarget; if (!x.dataset.sure) { x.dataset.sure = 1; x.textContent = 'Emin misiniz?'; return; }
    busy(x, async () => { await q(sb.from('harcirah_rates').delete().eq('id', r.id)); closeSheet(); toast('Silindi'); await reload('rates'); }); };
}

// Excel'den tablo: ödeme tablosundaki "… HARCIRAH" sayfasının en sağdaki "Yuvarlama dahil" sütunu okunur; ya da iki sütun: Yer · Tutar
function readRateBook(wb) {
  const out = [], cl = s => String(s ?? '').replace(/\s+/g, ' ').trim();
  const sheets = wb.SheetNames.filter(n => /HARCIRAH/i.test(n) && !/L[İI]STES/i.test(n)).sort((a, b) => (/YEN/i.test(b) ? 1 : 0) - (/YEN/i.test(a) ? 1 : 0) || b.localeCompare(a));
  for (const sn of sheets) {
    const ws = wb.Sheets[sn], rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null });
    const hr = rows.findIndex(r => r && r.some(c => /Gidilen Yerler/i.test(cl(c)))); if (hr < 0) continue;
    const h = rows[hr].map(cl);
    // blok başlangıçları: "Gidilen Yerler" sütunları ve ek kalem sütunu (başlığı boş, altında metin olan)
    const starts = h.map((c, i) => /Gidilen Yerler/i.test(c) ? i : -1).filter(i => i >= 0);
    const nameCol = starts[starts.length - 1];
    const amtCols = h.map((c, i) => /Yuvarlama/i.test(c) ? i : -1).filter(i => i > nameCol);
    if (!amtCols.length) continue;
    // ilk blok: nameCol .. ilk boş başlıklı metin sütunu
    let extraName = -1;
    for (let c = amtCols[0] + 1; c < h.length; c++) { if (!h[c] && rows.slice(hr + 1, hr + 12).filter(r => r && typeof r[c] === 'string' && r[c].length > 5).length >= 4) { extraName = c; break; } }
    const mainAmt = Math.max(...amtCols.filter(c => extraName < 0 || c < extraName));
    const extraAmt = extraName >= 0 ? Math.max(-1, ...amtCols.filter(c => c > extraName)) : -1;
    for (let r = hr + 1; r < rows.length; r++) { const row = rows[r] || [];
      const n = cl(row[nameCol]), a = row[mainAmt]; if (n && typeof a === 'number') out.push({ name: n, amount: a, kind: 'il' });
      if (extraAmt > 0) { const n2 = cl(row[extraName]), a2 = row[extraAmt]; if (n2 && typeof a2 === 'number' && a2 > 10) out.push({ name: n2, amount: a2, kind: 'ek' }); } }
    if (out.length) return { sheet: sn, rows: out };
  }
  return null;
}

// Excel'den yükle: harcırah listesi (TARİH · ADI SOYADI · TUTAR · TÜRÜ · SHIPMENTNO · AÇIKLAMA) ve/veya harcırah tablosu
function serialDay(v) {
  if (typeof v === 'number' && v > 30000 && v < 80000) { const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 864e5); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); }
  const m = String(v ?? '').match(/(\d{1,2})[./-](\d{1,2})[./-](\d{4})/); if (m) return `${m[3]}-${pad(+m[2])}-${pad(+m[1])}`;
  const m2 = String(v ?? '').match(/(\d{4})-(\d{2})-(\d{2})/); return m2 ? m2[0] : '';
}
function readListBook(wb) {
  const cl = s => fold(String(s ?? '').replace(/\s+/g, ' ').trim()); let best = null;
  for (const sn of wb.SheetNames) {
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, raw: true, defval: null });
    const hr = rows.slice(0, 10).findIndex(r => r && r.some(c => cl(c) === 'ADI SOYADI') && r.some(c => cl(c) === 'TUTAR') && r.some(c => cl(c) === 'TARIH'));
    if (hr < 0) continue;
    const h = rows[hr].map(cl), col = n => h.indexOf(n);
    const cD = col('TARIH'), cN = col('ADI SOYADI'), cA = col('TUTAR'), cT = col('TURU'), cS = col('SHIPMENTNO') >= 0 ? col('SHIPMENTNO') : col('HAREKET NO'), cX = col('ACIKLAMA'), cF = col('NEREDEN'), cTo = col('NEREYE');
    const out = [];
    for (const r of rows.slice(hr + 1)) { if (!r) continue;
      const day = serialDay(r[cD]), drv = up(r[cN]).replace(/\s+/g, ' '), amt = +r[cA];
      if (!day || !drv || !(amt > 0)) continue;
      let type = up(cT >= 0 ? r[cT] : '') || 'HARCIRAH'; if (!HTYPES.includes(type)) type = /HAR[İI]C/.test(type) ? 'HARİCİ' : /20/.test(type) ? 'TEŞVİK%20' : /10/.test(type) ? 'TEŞVİK%10' : 'HARCIRAH';
      out.push({ day, driver: drv, amount: amt, type, shipment_no: cS >= 0 && r[cS] != null ? String(r[cS]).trim() : '', note: cX >= 0 && r[cX] != null ? String(r[cX]).trim() : '', from_place: cF >= 0 ? String(r[cF] ?? '').trim() : '', to_place: cTo >= 0 ? String(r[cTo] ?? '').trim() : '' });
    }
    if (out.length > (best?.rows.length || 0)) best = { sheet: sn, rows: out };
  }
  return best;
}
const recKey = r => [r.day, up(r.driver), +r.amount, r.type, String(r.shipment_no || '')].join('|');
$('#hImp').onclick = () => {
  openSheet(`<h2>Excel'den yükle</h2><p class="mute">Harcırah listesi (TARİH, ADI SOYADI, TUTAR, TÜRÜ, SHIPMENTNO sütunları) ya da yeni zamlı harcırah tablosu olan Excel dosyasını seçin. Önce ne yükleneceği gösterilir, onaylamadan hiçbir şey değişmez.</p>
   <label class="thumbBtn" for="rF" style="min-height:60px">📄 Excel dosyası seç</label><input type="file" id="rF" accept=".xlsx,.xls,.csv" hidden><div id="rPrev"></div>`);
  $('#rF').onchange = async () => {
    const f = $('#rF').files[0]; if (!f) return; const box = $('#rPrev'); box.innerHTML = '<p class="mute">Okunuyor…</p>';
    try {
      await load(LIB.xlsx); const wb = XLSX.read(await f.arrayBuffer());
      const list = readListBook(wb), rate = readRateBook(wb);
      let h = '';
      // liste
      let news = [];
      if (list) {
        const days = list.rows.map(r => r.day).sort(), a = days[0], b = days[days.length - 1];
        let ex = [], from = 0;
        for (;;) { const r = await q(sb.from('harcirah').select('day,driver,amount,type,shipment_no').gte('day', a).lte('day', b).range(from, from + 999)); ex = ex.concat(r); if (r.length < 1000) break; from += 1000; }
        const have = new Set(ex.map(recKey)); news = list.rows.filter(r => !have.has(recKey(r)));
        h += `<div class="card" style="margin:12px 0"><b>Harcırah listesi</b><p class="mute small">${list.rows.length} kayıt · ${fmtD(a)} – ${fmtD(b)}<br>${news.length} yeni kayıt, ${list.rows.length - news.length} zaten var (atlanır)</p>${news.length ? `<div class="act"><button class="pri" id="rList">${news.length} kaydı ekle</button></div>` : ''}</div>`;
      }
      // tablo
      let diff = [];
      if (rate && rate.rows.length && (!list || rate.sheet !== list.sheet)) {
        diff = rate.rows.map(x => { const o = S.rates.find(r => fold(r.name) === fold(x.name)); return { ...x, old: o ? +o.amount : null }; }).filter(x => x.old !== x.amount);
        h += `<div class="card" style="margin:12px 0"><b>Harcırah tablosu</b> <span class="mute small">(${esc(rate.sheet)})</span><p class="mute small">${rate.rows.length} kalem okundu, ${diff.length} tanesi değişecek.</p>` +
          (diff.length ? `<table class="prevT"><tr><th>Yer</th><th>Eski</th><th>Yeni</th></tr>${diff.slice(0, 60).map(x => `<tr><td>${esc(x.name)}</td><td>${x.old == null ? 'yeni' : tl(x.old)}</td><td><b>${tl(x.amount)}</b></td></tr>`).join('')}</table>${isAdmin() ? '<div class="act"><button class="pri" id="rGo">Tabloyu güncelle</button></div>' : '<p class="mute small">Tabloyu yalnızca yönetici güncelleyebilir.</p>'}` : '<p class="mute small">Tablo zaten güncel.</p>') + '</div>';
      }
      box.innerHTML = h || '<p class="bad">Dosyada harcırah listesi ya da tablosu bulunamadı.</p>';
      if ($('#rList')) $('#rList').onclick = ev => busy(ev.currentTarget, async () => {
        for (let i = 0; i < news.length; i += 500) { await q(sb.from('harcirah').insert(news.slice(i, i + 500))); ev.currentTarget && (ev.currentTarget.textContent = `${Math.min(i + 500, news.length)} / ${news.length}…`); }
        const nd = [...new Set(news.map(r => r.driver))].filter(n => !S.drivers.some(d => up(d.name) === n));
        if (nd.length) { try { await q(sb.from('drivers').upsert(nd.map(name => ({ name })), { onConflict: 'name', ignoreDuplicates: true })); } catch (e) { } }
        closeSheet(); toast(news.length + ' kayıt eklendi'); await reload('har', 'drivers');
      });
      if ($('#rGo')) $('#rGo').onclick = ev => busy(ev.currentTarget, async () => {
        let mx = Math.max(0, ...S.rates.map(x => x.sort));
        for (const x of diff) { const o = S.rates.find(r => fold(r.name) === fold(x.name));
          if (o) await q(sb.from('harcirah_rates').update({ amount: x.amount, updated_at: iso(Date.now()) }).eq('id', o.id));
          else await q(sb.from('harcirah_rates').insert({ name: x.name, amount: x.amount, kind: x.kind, sort: ++mx })); }
        closeSheet(); toast(diff.length + ' kalem güncellendi'); await reload('rates');
      });
    } catch (e) { console.error(e); box.innerHTML = '<p class="bad">Dosya okunamadı.</p>'; }
  };
};


// 1 · İş listesi: hareket no, şoför, nereden, nereye (tarih yoksa bugün) → tablodan harcırah
const COLS1 = {
  day: /^(TARIH|YUKLEME TARIHI|SEFER TARIHI|IS TARIHI|CIKIS TARIHI|TARIH SAAT)/,
  no: /(HAREKET|SHIPMENT|SEFER NO|IS NO|EMIR NO|SIPARIS NO|YUKLEME NO|REFERANS)/,
  driver: /(SOFOR|SURUCU|ADI SOYADI|AD SOYAD|PERSONEL)/,
  from: /(NEREDEN|YUKLEME YERI|CIKIS|KALKIS|DOLUM|ALIS YERI|YUKLEME NOKTASI)/,
  to: /(NEREYE|TESLIM|BOSALTMA|VARIS|GIDILEN|GIDECEGI|TAHLIYE|ALICI|MUSTERI|VARIS NOKTASI|IL$|ILCE)/,
  note: /(ACIKLAMA|NOT)/
};
function readJobBook(wb) {
  const cl = s => fold(String(s ?? '').replace(/\s+/g, ' ').trim()); let best = null;
  for (const sn of wb.SheetNames) {
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, raw: true, defval: null });
    for (let hr = 0; hr < Math.min(15, rows.length); hr++) {
      const h = (rows[hr] || []).map(cl), col = {};
      for (const [k, re] of Object.entries(COLS1)) { const i = h.findIndex((c, i) => c && re.test(c) && !Object.values(col).includes(i)); if (i >= 0) col[k] = i; }
      if (col.driver == null || (col.to == null && col.no == null)) continue;
      const out = [];
      for (const r of rows.slice(hr + 1)) { if (!r) continue;
        const driver = up(r[col.driver] ?? '').replace(/\s+/g, ' '); if (!driver) continue;
        const to = col.to != null ? String(r[col.to] ?? '').trim() : '', from = col.from != null ? String(r[col.from] ?? '').trim() : '';
        const no = col.no != null && r[col.no] != null ? String(r[col.no]).trim().replace(/\.0$/, '') : '';
        const lc = S.locs.find(l => fold(l.name) === fold(to)), rate = matchRates(lc?.city || to)[0] || null;
        out.push({ day: (col.day != null && serialDay(r[col.day])) || todayStr(), driver, shipment_no: no, from_place: from, to_place: to, rate, amount: rate ? rate.amount : '', type: rate?.kind === 'ek' ? 'HARİCİ' : 'HARCIRAH', note: col.note != null ? String(r[col.note] ?? '').trim() : '' });
      }
      if (out.length > (best?.rows.length || 0)) best = { sheet: sn, rows: out, head: rows[hr], col };
      break;
    }
  }
  return best;
}
$('#hImp1').onclick = () => {
  openSheet(`<h2>1 · İş listesini yükle</h2><p class="mute">Hareket no, şoför ve gidilecek yerin yazdığı Excel'i seçin. Her işin harcırahı tablodan bulunur. Kontrol edip “Ekle”ye basınca kaydedilir.</p>
   <label class="thumbBtn" for="jF" style="min-height:60px">📄 1. dosyayı seç</label><input type="file" id="jF" accept=".xlsx,.xls,.csv" hidden><div id="jPrev"></div>`);
  let jobs = [];
  const draw = () => {
    const ok = jobs.filter(j => !j.skip), tot = ok.reduce((a, b) => a + (+b.amount || 0), 0);
    $('#jPrev').innerHTML = `<table class="prevT"><tr><th></th><th>Tarih · No</th><th>Şoför</th><th>Nereye</th><th>Tutar</th></tr>` + jobs.map((j, i) => `<tr data-i="${i}" style="${j.skip ? 'opacity:.45' : ''}">
      <td><input type="checkbox" data-f="use" ${j.skip ? '' : 'checked'} aria-label="Ekle"></td>
      <td>${fmtD(j.day)}<div class="mute small">${esc(j.shipment_no || '—')}${j.dup ? ' · zaten var' : ''}</div></td>
      <td>${esc(j.driver)}</td>
      <td>${esc(j.from_place)}${j.from_place ? ' → ' : ''}${esc(j.to_place)}<div class="${j.rate ? 'mute' : 'bad'} small">${j.rate ? esc(shortName(j.rate.name)) : 'tabloda yok, tutarı yazın'}</div></td>
      <td><input data-f="amount" type="number" value="${esc(j.amount)}" style="width:84px"></td></tr>`).join('') +
      `</table><p><b>${ok.length} iş · ${tl(tot)}</b></p><div class="act"><button class="pri" id="jGo">${ok.length} işi ekle</button></div>`;
  };
  $('#jF').onchange = async () => {
    const f = $('#jF').files[0]; if (!f) return; $('#jPrev').innerHTML = '<p class="mute">Okunuyor…</p>';
    try {
      await load(LIB.xlsx); const r = readJobBook(XLSX.read(await f.arrayBuffer()));
      if (!r || !r.rows.length) { $('#jPrev').innerHTML = '<p class="bad">Bu dosyada <b>Şoför</b> sütunu bulunamadı ya da hiçbir satırda şoför yazılı değil. Tank Takip\'ten indirdiğiniz dosyada şoför, ancak Hareket ekranında “Şoför” kutusu doldurulmuş hareketlerde olur.</p>'; return; }
      jobs = r.rows;
      const nos = [...new Set(jobs.map(j => j.shipment_no).filter(Boolean))], have = new Set(), seen = new Set();
      for (let i = 0; i < nos.length; i += 200) (await q(sb.from('harcirah').select('shipment_no').in('shipment_no', nos.slice(i, i + 200)))).forEach(x => have.add(x.shipment_no));
      const dk = j => [j.day, up(j.driver), fold(j.to_place)].join('|'), days = [...new Set(jobs.map(j => j.day))];
      for (let i = 0; i < days.length; i += 60) (await q(sb.from('harcirah').select('day,driver,to_place').in('day', days.slice(i, i + 60)))).forEach(x => seen.add(dk(x)));
      jobs.forEach(j => { j.dup = j.shipment_no ? have.has(j.shipment_no) : seen.has(dk(j)); j.skip = j.dup; });
      draw();
    } catch (e) { console.error(e); $('#jPrev').innerHTML = '<p class="bad">Dosya okunamadı.</p>'; }
  };
  $('#jPrev').addEventListener('change', e => { const tr = e.target.closest('tr[data-i]'); if (!tr) return; const j = jobs[+tr.dataset.i];
    if (e.target.dataset.f === 'use') j.skip = !e.target.checked; if (e.target.dataset.f === 'amount') j.amount = e.target.value; draw(); });
  $('#jPrev').addEventListener('click', e => { if (e.target.id !== 'jGo') return; busy(e.target, async () => {
    const ok = jobs.filter(j => !j.skip); if (!ok.length) return toast('Eklenecek iş seçilmedi.');
    const bad = ok.findIndex(j => !(+j.amount > 0)); if (bad >= 0) return toast(`${ok[bad].driver} için tutar yazın.`);
    for (let i = 0; i < ok.length; i += 500) await q(sb.from('harcirah').insert(ok.slice(i, i + 500).map(j => ({ day: j.day, driver: j.driver, shipment_no: j.shipment_no, from_place: j.from_place, to_place: j.to_place, rate_name: j.rate?.name || '', amount: +j.amount, type: j.type, note: j.note }))));
    for (const n of [...new Set(ok.map(j => j.driver))]) await ensureDriver(n);
    closeSheet(); toast(ok.length + ' iş eklendi'); await reload('har', 'drivers');
  }); });
};


/* hareket ekranında harcırah */
function moveRate(to) { return to ? (matchRates(to.city || to.name)[0] || null) : null; }
function renderMoveHar() {
  const p = $('#mHar'), drv = $('#mDrv').value.trim(), to = selLoc ? locBy(selLoc) : null;
  if (!drv || !to) { p.hidden = true; return; }
  const r = moveRate(to); p.hidden = false;
  p.innerHTML = r ? `💰 Harcırah otomatik yazılacak: <b>${esc(shortName(r.name))} · ${tl(r.amount)}</b>`
    : `<span class="bad">Bu yer için harcırah tablosunda tutar bulunamadı.</span> ${isAdmin() ? 'Ayarlar → Lokasyonlar\'da bu firmaya il/ilçe yazın.' : 'Yöneticiye bu firmanın il/ilçesini yazmasını söyleyin.'}`;
}
$('#mDrv').addEventListener('input', renderMoveHar);

/* yardım */
const HELP = [
  ['hareket', 'Hareket: araç taşıma ve yıkama fişi', `<ol>
    <li><b>Seri numarasını</b> yazın ya da 📷 ile plakanın / tankın fotoğrafını çekin, listeden aracı seçin.</li>
    <li><b>Nereye gitti?</b> kısmından firmayı veya depoyu seçin, durumunu (Dolu, Boş, Temiz…) işaretleyin.</li>
    <li>İsterseniz <b>Şoför</b> ve <b>Hareket no</b> yazın. Şoför yazılırsa harcırah tablodan bulunur ve kaydedince <b>Harcırah</b>'a kendiliğinden eklenir. Tutar kutunun altında görünür.</li>
    <li><b>Hareketi kaydet</b>'e basın. Yanlış girdiyseniz alttaki son işlemlerden <b>Geri al</b> ile düzeltin (harcırahı da silinir).</li>
    <li>Tank yıkandıysa üstten <b>Yıkama fişi</b>'ne geçin, fişin fotoğrafını çekin. Tarih ve yer otomatik okunur. Fiş 3 günden eskiyse uyarı verir.</li></ol>`],
  ['araclar', 'Araçlar: hangi araç nerede', `<ul><li>Tüm tanker ve çekiciler, bulundukları yer ve kaç gündür orada oldukları burada.</li>
    <li>Bir araca dokunarak geçmişini, yıkama fişini görür, çekici-tanker bağlayıp ayırabilirsiniz.</li>
    <li>Yeni araç eklemek için seri numarasını yazıp “+ Yeni araç kaydet”e basın.</li></ul>`],
  ['uyarilar', 'Uyarılar: dikkat edilecekler', `<ul><li>Yıkama fişi süresi geçen tankerler ve müşteride uzun süredir bekleyen araçlar burada listelenir.</li>
    <li>Menüdeki kırmızı sayı, kaç uyarı olduğunu gösterir.</li></ul>`],
  ['harcirah', 'Harcırah: şoför ödemeleri', `<ol>
    <li><b>Harcırah yaz:</b> Tarih, hareket no, şoför, nereden ve nereye yazın. Tutar tablodan otomatik gelir (ör. “İzmir Torbalı” → 2.150 TL). Altındaki kutucuklardan başka kalem seçebilir, tutarı elle değiştirebilirsiniz. <b>Kaydet</b>'e basın.</li>
    <li><b>Günün listesi:</b> O gün yazılanlar ve toplamı. ‹ › ile önceki günlere bakın. Bir kayda dokunup düzeltebilir veya silebilirsiniz. Aynı hareket no iki kez yazılırsa kırmızı görünür.</li>
    <li><b>1 · İş listesini yükle:</b> Şoför, hareket no ve gidilen yer olan Excel. Tank Takip'ten indirdiğiniz Excel de olur. Harcırahlar bulunur, kontrol edip <b>Ekle</b>'ye basarsınız. Daha önce eklenmiş işler otomatik atlanır.</li>
    <li><b>2 · Ödeme tablosunu yükle:</b> “Harcırah-harici ödeme tablosu” Excel'i. Eski kayıtlar ve zamlı tutarlar alınır. Aynı kayıt iki kez eklenmez, gönül rahatlığıyla tekrar yükleyebilirsiniz.</li>
    <li><b>Güncel tabloyu Excel indir:</b> Bütün kayıtlar, ödeme tablonuzdaki sırayla (TARİH, ADI SOYADI, TUTAR, TÜRÜ, SHIPMENTNO, AÇIKLAMA). Sadece belli günler için “Sadece belli tarihleri indir”i açın.</li>
    <li><b>Harcırah tablosuna bak:</b> Hangi yerin kaç TL olduğu. Yönetici tutarları buradan değiştirebilir.</li></ol>`],
  ['rapor', 'Rapor: özet ve Excel', `<ul><li>Seçtiğiniz dönemde hangi müşteriye kaç teslimat yapıldığı, yıkama yerleri, en çok hareket eden araçlar.</li>
    <li><b>Excel indir</b> ile araçları ve tüm hareketleri (şoför ve hareket no dahil) indirebilirsiniz.</li></ul>`],
  ['ayarlar', 'Ayarlar: yerler, kurallar, kullanıcılar', `<ul><li><b>Lokasyonlar:</b> Firma, depo ve yıkama yerlerini ekleyin. Firmaya <b>il/ilçe</b> yazarsanız (ör. “İzmir Torbalı”) o firmaya giden araçların harcırahı otomatik bulunur.</li>
    <li><b>Kurallar:</b> Yıkama fişinin kaç gün geçerli olduğu gibi ayarlar (yönetici).</li>
    <li><b>Kullanıcılar:</b> Personel ekleme, şifre belirleme (yönetici).</li></ul>`],
];
function openHelp() {
  const cur = (location.hash || '#hareket').slice(1);
  openSheet(`<h2>Nasıl kullanılır?</h2><p class="mute">Bulunduğunuz bölüm açık geliyor. Diğerlerine başlığa dokunarak bakabilirsiniz.</p>` +
    HELP.map(([k, t, b]) => `<details class="help" ${k === cur ? 'open' : ''}><summary>${t}</summary><div>${b}</div></details>`).join('') +
    `<p class="mute small mt8">Telefon ana ekranına eklemek için tarayıcı menüsünden “Ana ekrana ekle”yi seçin.</p><div class="act"><button class="pri" id="helpOk">Anladım</button></div>`);
  $('#helpOk').onclick = () => closeSheet();
  try { localStorage.setItem('tt-help', '1'); } catch (e) { }
}
$('#helpBtn').onclick = openHelp;
function helpFirstTime() { try { if (!localStorage.getItem('tt-help')) setTimeout(openHelp, 600); } catch (e) { } }

/* ================= giriş ================= */
const userKey = u => String(u || '').trim().toLocaleLowerCase('tr').replace(/[ğüşıöç]/g, c => ({ ğ: 'g', ü: 'u', ş: 's', ı: 'i', ö: 'o', ç: 'c' }[c])).replace(/\s+/g, '');
const toEmail = u => userKey(u) + '@' + DOMAIN;
$('#lgEye').onclick = () => { const i = $('#lgP'); i.type = i.type === 'password' ? 'text' : 'password'; };
$('#loginForm').addEventListener('submit', async e => {
  e.preventDefault(); const b = $('#lgBtn'), er = $('#lgErr'); er.hidden = true;
  const u = $('#lgU').value.trim(), p = $('#lgP').value; if (!u || !p) return;
  b.disabled = true; b.textContent = 'Giriş yapılıyor…';
  try {
    const { error } = await sb.auth.signInWithPassword({ email: toEmail(u), password: p });
    if (error) throw error;
    await start();
  } catch (x) {
    er.textContent = /invalid|credentials/i.test(x.message) ? 'Kullanıcı adı veya şifre hatalı.' : /banned/i.test(x.message) ? 'Hesabınız pasif. Yöneticinize başvurun.' : (x.message || 'Giriş yapılamadı.');
    er.hidden = false;
  } finally { b.disabled = false; b.textContent = 'Giriş yap'; }
});
function showLogin() { $('#app').hidden = true; $('#login').hidden = false; setTimeout(() => $('#lgU').focus(), 50); }
async function start() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return showLogin();
  try {
    const me = await q(sb.from('profiles').select('*').eq('id', session.user.id).maybeSingle());
    if (!me || !me.active) { await sb.auth.signOut(); showLogin(); const er = $('#lgErr'); er.textContent = 'Hesabınız pasif ya da bulunamadı.'; er.hidden = false; return; }
    ME = me;
  } catch (e) { showLogin(); const er = $('#lgErr'); er.textContent = 'Sunucuya ulaşılamadı. İnternetinizi kontrol edin.'; er.hidden = false; return; }
  $('#login').hidden = true; $('#app').hidden = false;
  route(); renderStates(); setMode('move'); $('#wDate').value = todayStr(); harInit();
  await reload('locations', 'vehicles', 'acts', 'settings', 'profiles', 'rates', 'drivers', 'har');
  helpFirstTime();
  subscribe();
}
sb.auth.onAuthStateChange(ev => { if (ev === 'SIGNED_OUT') { ME = null; showLogin(); } });
start();
if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
})();
