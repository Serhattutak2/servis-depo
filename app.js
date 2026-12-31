{
const $ = i => document.getElementById(i);
const ALAN = ['unvan','adres','nace','tehlike','sgk','isveren'];
const bugun = () => { const d = new Date(); return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-'); };
let id = '', kisiler = [], firmalar = [], dosyalar = [], acik = false, zaman, kirli = false;
const durum = t => $('durum').textContent = t;

/* ---- form ---- */
// Evrak tarihi her zaman belgenin oluşturulduğu gündür.
const oku = () => {
  const o = { tarih:bugun(), bSert:true, bRisk:true, bPlan:true };
  ALAN.forEach(a => o[a] = $(a).value.trim()); o.kisiler = kisiler.map(k => ({...k})); return o;
};
function doldur(o) {
  const v = { tehlike:'Az Tehlikeli', nace:'49.39.03', ...o };
  ALAN.forEach(a => $(a).value = v[a] || '');
  kisiler = (o.kisiler || []).map(k => ({...k}));
  ciz(); temizle(); hesap();
}
function el(t, o = {}, ...c) { const e = Object.assign(document.createElement(t), o); e.append(...c); return e; }
function ciz() {
  $('liste').replaceChildren(...kisiler.map((k, i) => {
    const ad = el('input', { value:k.ad, placeholder:'Ad soyad', ariaLabel:'Ad soyad', autocomplete:'off' });
    const pl = el('input', { value:k.plaka, placeholder:'Plaka', ariaLabel:'Plaka', autocomplete:'off' });
    const go = el('input', { value:k.gorev, placeholder:'Görev', ariaLabel:'Görev', autocomplete:'off' });
    const kont = () => pl.classList.toggle('yanlis', !!pl.value && !(' ' + Belge.buyuk(pl.value)).match(Belge.PLAKA));
    ad.oninput = () => { k.ad = ad.value; degisti(); }; ad.onchange = () => { ad.value = k.ad = Belge.buyuk(ad.value); degisti(); };
    go.oninput = () => { k.gorev = go.value; degisti(); };
    pl.oninput = () => { k.plaka = pl.value; degisti(); }; pl.onchange = () => { pl.value = k.plaka = Belge.plakaDuzelt(pl.value); kont(); degisti(); };
    kont();
    const s = el('button', { type:'button', className:'sil', textContent:'×', ariaLabel:'Satırı sil' });
    s.onclick = () => { kisiler.splice(i, 1); ciz(); degisti(); };
    return el('div', { className:'kisi' }, ad, s, el('div', { className:'alt' }, el('div', { className:'plaka' }, el('b', { textContent:'TR' }), pl), go));
  }));
  hesap();
}
const plakalar = l => [...new Set(l.map(k => Belge.plakaDuzelt(k.plaka)).filter(Boolean))];
function hesap() {
  const s = kisiler.filter(k => k.ad.trim()).length, p = plakalar(kisiler).length;
  $('ozet').textContent = kisiler.length ? `${s} şoför, ${p} plaka` : 'Listede henüz kimse yok.';
  const no = $('sgk').value.replace(/\s/g, ''); $('noUyari').hidden = !/^\d{10,11}$/.test(no) || Belge.noGecerli(no);
  $('bugunYazi').textContent = Belge.tr(bugun()) + ($('tehlike').value === 'Az Tehlikeli' ? '' : '. 8 saatlik eğitim yalnızca az tehlikeli sınıf için yeterli.');
}
function temizle() { dosyalar = []; $('sonuc').hidden = true; $('uyari').replaceChildren(); $('indirNot').textContent = ''; }
function degisti() { hesap(); temizle(); kirli = true; clearTimeout(zaman); zaman = setTimeout(kaydet, 900); }
document.querySelectorAll('input[id],select[id],textarea[id]').forEach(e => { if (ALAN.includes(e.id)) e.addEventListener('input', degisti); });
['unvan','adres','isveren'].forEach(a => $(a).addEventListener('change', () => { $(a).value = Belge.buyuk($(a).value); degisti(); }));
$('ekle').onclick = () => { kisiler.push({ ad:'', plaka:'', gorev:'ŞOFÖR' }); ciz(); $('liste').lastChild.querySelector('input').focus(); };
/* ---- kayıt ---- */
let yaziyor = Promise.resolve();
function kaydet() {
  clearTimeout(zaman);
  if (!acik || !kirli) return yaziyor;
  const o = oku(); if (!o.unvan) return yaziyor;
  if (!id) id = 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const bu = id, eski = firmalar.find(x => x.id === id); kirli = false; if (eski) Object.entries(eski.v).forEach(([k, v]) => { if (!(k in o)) o[k] = v; }); o.guncel = Date.now();
  yaziyor = yaziyor.then(() => Sunucu.yaz('firmalar', bu, o)).then(() => { firmalar = [{ id:bu, v:o }, ...firmalar.filter(x => x.id !== bu)]; if (id === bu) { listele(); durum('Kaydedildi'); } }, () => { if (id === bu) kirli = true; durum('Kaydedilemedi. İnternet bağlantını kontrol et.'); });
  return yaziyor;
}
function listele() {
  $('firmaSec').replaceChildren(el('option', { value:'', textContent:'Yeni firma' }), ...firmalar.map(f => el('option', { value:f.id, textContent:f.v.unvan })));
  $('firmaSec').value = firmalar.some(f => f.id === id) ? id : ''; $('sil').hidden = !$('firmaSec').value;
}
$('firmaSec').onchange = async () => {
  const sec = $('firmaSec').value; await kaydet(); id = sec; kirli = false;
  const f = firmalar.find(x => x.id === sec); doldur(f ? f.v : {}); $('sil').hidden = !f; silSor(false); durum('');
};
function silSor(a) { $('sil').dataset.sor = a ? '1' : ''; $('sil').textContent = a ? 'Silinsin mi?' : 'Sil'; }
$('sil').onclick = async () => {
  if (!$('sil').dataset.sor) { silSor(true); setTimeout(() => silSor(false), 4000); return; }
  clearTimeout(zaman); kirli = false; await yaziyor;
  try { await Sunucu.sil('firmalar', id); firmalar = firmalar.filter(x => x.id !== id); id = ''; silSor(false); doldur({}); listele(); durum('Firma silindi'); } catch { durum('Silinemedi. Tekrar dene.'); }
};

/* ---- vergi levhası ---- */
async function pdfResim(f) {
  const out = []; pdfjsLib.GlobalWorkerOptions.workerSrc = 'lib/pdf.worker.min.js';
  const d = await pdfjsLib.getDocument({ data:await f.arrayBuffer() }).promise;
  for (let i = 1; i <= Math.min(d.numPages, 10); i++) {
    const p = await d.getPage(i), b = p.getViewport({ scale:1 }), v = p.getViewport({ scale:2200 / Math.max(b.width, b.height) }), c = el('canvas', { width:v.width, height:v.height });
    await p.render({ canvasContext:c.getContext('2d'), viewport:v }).promise;
    out.push(await new Promise(r => c.toBlob(r, 'image/jpeg', .92)));
  }
  return out;
}
async function fotoResim(f) {
  const u = URL.createObjectURL(f);
  try { const im = new Image(); im.src = u; await im.decode(); const s = Math.min(2, 2400 / Math.max(im.naturalWidth, im.naturalHeight)), c = el('canvas', { width:im.naturalWidth * s, height:im.naturalHeight * s }); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return await new Promise(r => c.toBlob(r, 'image/jpeg', .92)); }
  finally { URL.revokeObjectURL(u); }
}
const metin = v => Belge.buyuk(typeof v === 'string' || typeof v === 'number' ? v : '');
function ekleKisi(k) {
  if (!k.ad && !k.plaka) return;
  if (kisiler.some(q => (q.ad === k.ad || !k.ad) && (q.plaka === k.plaka || !k.plaka))) return;
  // Eşleşen kayıt gelince aynı kişinin ve aynı plakanın yarım satırları birleşir
  const yarim = k.ad && k.plaka ? kisiler.filter(q => (q.ad === k.ad && !q.plaka) || (q.plaka === k.plaka && !q.ad)) : [];
  if (yarim.length) { yarim[0].ad = k.ad; yarim[0].plaka = k.plaka; kisiler = kisiler.filter(q => q === yarim[0] || !yarim.includes(q)); }
  else kisiler.push({ ...k, gorev:k.gorev || 'ŞOFÖR' });
}
function isle(r) {
  const unvan = metin(r.unvan), simdiki = Belge.buyuk($('unvan').value);
  // Başka bir firmanın evrakı geldiyse açık olan kaydın üstüne yazma
  if (unvan && simdiki && unvan !== simdiki) { id = ''; doldur({}); }
  if (unvan && !id) { const f = firmalar.find(x => Belge.buyuk(x.v.unvan) === unvan); if (f) { const eldeki = kisiler; id = f.id; doldur(f.v); eldeki.forEach(ekleKisi); } }
  const eksik = [];
  [['unvan', 'firma unvanı'], ['isveren', 'işveren'], ['adres', 'adres']].forEach(([a, t]) => { const v = metin(r[a]); if (v) $(a).value = v; else if (t && !$(a).value.trim()) eksik.push(t); });
  // Şahıs firmasında T.C. kimlik no, şirkette vergi no yazılır
  const vn = String(r.vergiNo || '').replace(/\D/g, ''), tn = String(r.tcNo || '').replace(/\D/g, ''), no = tn.length === 11 ? tn : vn.length === 10 ? vn : '';
  if (no) $('sgk').value = no; else if (!$('sgk').value.trim()) eksik.push('T.C. veya vergi no');
  const n = String(r.nace || '').replace(/\D/g, ''); if (n.length === 6) $('nace').value = n.replace(/(..)(..)(..)/, '$1.$2.$3');
  (Array.isArray(r.kayitlar) ? r.kayitlar : []).forEach(k => k && ekleKisi({ ad:metin(k.ad), plaka:Belge.plakaDuzelt(metin(k.plaka)), gorev:'ŞOFÖR' }));
  if (!kisiler.some(k => k.ad)) eksik.push('şoför adı'); if (!plakalar(kisiler).length) eksik.push('plaka');
  ciz(); degisti(); listele();
  return { eksik:eksik.map(t => t + ' bulunamadı'), belirsiz:(Array.isArray(r.belirsiz) ? r.belirsiz : []).filter(x => typeof x === 'string').slice(0, 5) };
}
// Yapıştırma kutusu: metin kutuda durur, görseller altta küçük resim olarak birikir
let resimler = [];
const kutu = $('yapistir');
function resimCiz() {
  $('resimler').replaceChildren(...resimler.map((q, i) => {
    const b = el('button', { type:'button', ariaLabel:q.f.name ? q.f.name + ' dosyasını çıkar' : 'Görseli çıkar' }, q.u ? el('img', { src:q.u, alt:'' }) : el('span', { textContent:'PDF ' + (q.f.name || '').replace(/\.pdf$/i, '').slice(0, 22) }), el('i', { textContent:'×' }));
    b.onclick = () => { if (q.u) URL.revokeObjectURL(q.u); resimler.splice(i, 1); resimCiz(); };
    return b;
  }));
}
const pdfMi = f => /pdf$/i.test(f.type) || /\.pdf$/i.test(f.name || '');
function resimEkle(l) {
  if (l.some(f => !/^image\//.test(f.type) && !pdfMi(f))) { $('levhaNot').className = 'not hata'; $('levhaNot').textContent = 'Yalnızca fotoğraf ve PDF eklenebilir.'; }
  l.filter(f => /^image\//.test(f.type) || pdfMi(f)).forEach(f => resimler.push({ f, u:/^image\//.test(f.type) ? URL.createObjectURL(f) : '' }));
  resimCiz();
}
// Bazı telefonlar görseli dosya yerine kutunun içine <img> olarak bırakır
async function kutudanAl() {
  for (const im of [...kutu.querySelectorAll('img')]) {
    const u = im.src;
    try {
      let b;
      if (u.startsWith('data:')) { const [h, v] = u.split(','); b = new Blob([Uint8Array.from(atob(v), c => c.charCodeAt(0))], { type:h.slice(5).split(';')[0] }); }
      else if (u.startsWith('blob:')) { await im.decode(); const c = el('canvas', { width:im.naturalWidth, height:im.naturalHeight }); c.getContext('2d').drawImage(im, 0, 0); b = await new Promise(r => c.toBlob(r, 'image/jpeg', .92)); }
      if (b) resimEkle([b]);
    } catch (e) { $('levhaNot').textContent = 'Görsel yapıştırılamadı. "Fotoğraf ekle" ile ekle.'; }
    im.remove();
  }
}
document.addEventListener('paste', e => {
  const c = e.clipboardData, kutuda = kutu.contains(e.target); if (!c) return;
  const l = [...c.files].filter(f => /^image\/|pdf$/.test(f.type));
  if (l.length) { e.preventDefault(); resimEkle(l); return; }
  if (!kutuda) return;
  const t = c.getData('text/plain');
  if (t) { e.preventDefault(); document.execCommand('insertText', false, t); }
  else setTimeout(kutudanAl, 60);
});
kutu.addEventListener('input', () => { if (kutu.querySelector('img')) kutudanAl(); if (!kutu.textContent.trim()) kutu.textContent = ''; });
kutu.addEventListener('dragover', e => { e.preventDefault(); kutu.classList.add('uste'); }); kutu.addEventListener('dragleave', () => kutu.classList.remove('uste'));
kutu.addEventListener('drop', e => { kutu.classList.remove('uste'); if (e.dataTransfer.files.length) { e.preventDefault(); resimEkle([...e.dataTransfer.files]); } });
$('levha').onchange = () => { resimEkle([...$('levha').files]); $('levha').value = ''; };

$('tara').onclick = async () => {
  const not = $('levhaNot'), yazi = kutu.innerText.replace(/\u00a0/g, ' ').trim().slice(0, 20000), dosyaList = resimler.map(q => q.f);
  not.className = 'not';
  if (!yazi && !dosyaList.length) { not.textContent = 'Önce mesajı veya fotoğrafı yapıştır.'; not.classList.add('hata'); return; }
  const bitti = () => { kutu.textContent = ''; resimler.forEach(q => q.u && URL.revokeObjectURL(q.u)); resimler = []; resimCiz(); };
  const don = [...document.querySelectorAll('main input,main select,main textarea,main button,header select,header button')], once = don.map(e => e.disabled);
  $('tara').textContent = 'Taranıyor…'; not.textContent = 'Fotoğraf telefonunda okunuyor. İlk seferde bir dakikayı bulabilir.'; don.forEach(e => e.disabled = true); kutu.contentEditable = 'false';
  let tamam = false;
  try {
    await kaydet();
    const parca = yazi ? [Oku.metin(yazi)] : [], sorun = []; let i = 0;
    for (const f of dosyaList) {
      $('tara').textContent = `Taranıyor ${++i} / ${dosyaList.length}`;
      try { parca.push(...(pdfMi(f) ? await Oku.pdf(f, pdfResim) : [await Oku.gorsel(await fotoResim(f))])); }
      catch (e) {
        console.error(e); const ad = f.name || `${i}. görsel`;
        sorun.push(e && e.name === 'PasswordException' ? ad + ' şifreli, şifresiz PDF ekle' : /\.hei[cf]$/i.test(ad) ? ad + ' açılamadı, JPG olarak ya da ekran görüntüsü alarak ekle' : ad + ' açılamadı');
      }
    }
    $('ham').value = parca.map(p => p.ham).filter(Boolean).join('\n\n'); $('hamKutu').hidden = !$('ham').value;
    if (!parca.length) { not.textContent = sorun.join('; ') + '.'; not.classList.add('hata'); return; }
    // Önce vergi levhası, sonra ruhsat, sonra mesaj
    const sira = { levha:0, ruhsat:1, mesaj:2, ehliyet:3 }; parca.sort((a, b) => sira[a.tur] - sira[b.tur]);
    // Ruhsat sahibi başka biri olabilir; firma bilgisi levhadan veya mesajdan geldiyse ona karışmaz
    if (parca.some(p => p.tur !== 'ruhsat' && p.unvan)) parca.forEach(p => { if (p.tur === 'ruhsat') p.unvan = p.isveren = p.adres = p.vergiNo = p.tcNo = ''; });
    const r = { kayitlar:parca.flatMap(p => p.kayitlar || []) }; ['unvan', 'isveren', 'adres', 'nace', 'vergiNo', 'tcNo'].forEach(a => r[a] = (parca.find(p => p[a]) || {})[a] || '');
    const { eksik, belirsiz } = isle(r);
    const uyari = [...new Set([...sorun, ...eksik, ...belirsiz])];
    not.textContent = uyari.length ? 'Okundu, harf hatası olabilir. ' + uyari.join('; ') + '. Eksikleri elle yaz.' : 'Okundu. Harf hatası olabilir, bilgileri evrakla karşılaştır.';
    if (uyari.length) not.classList.add('hata');
    tamam = true;
  } catch (e) {
    console.error(e); not.classList.add('hata');
    not.textContent = 'Okunamadı. Daha net bir fotoğraf dene ya da bilgileri elle yaz.';
  } finally { don.forEach((e, i) => e.disabled = once[i]); kutu.contentEditable = 'true'; $('tara').textContent = 'Tara ve doldur'; if (tamam) bitti(); }
};

/* ---- belge üretimi ---- */
let kaynak;
function kaynakAl() {
  return kaynak = kaynak || Sunucu.paket().catch(e => { kaynak = null; throw e; });
}
const dosyaAdi = s => s.replace(/[^\p{L}\p{N} ._-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 90);
function duzelt(o) {
  o.kisiler = (o.kisiler || []).map(k => ({ ad:Belge.buyuk(k.ad), plaka:Belge.plakaDuzelt(k.plaka), gorev:Belge.buyuk(k.gorev) || 'ŞOFÖR' }));
  return o;
}
// Formdaki bilgiden üretilecek belgelerin listesi. Arşiv de aynı listeyi kullanır.
function belgeListesi(f) {
  f = { ...f, kase:true };
  const l = [], adlar = new Set(), sof = f.kisiler.filter(k => k.ad);
  const ekle = (grup, ad, yap) => { let n = dosyaAdi(ad), s = 2; const kok = n; while (adlar.has(n)) n = kok + ' ' + s++; adlar.add(n); l.push({ grup, ad:n + '.pdf', yap }); };
  if (f.bSert) sof.filter((k, i) => sof.findIndex(q => q.ad === k.ad && q.gorev === k.gorev) === i).forEach(k => ekle('Eğitim belgeleri', 'Eğitim Belgesi - ' + k.ad, d => Belge.sertifika(d, f, k)));
  if (f.bRisk || f.bPlan) plakalar(f.kisiler).forEach(p => {
    if (f.bRisk) ekle(p, 'Risk Analizi - ' + p, d => Belge.risk(d, f, p));
    if (f.bPlan) ekle(p, 'Acil Durum Planı - ' + p, d => Belge.acilDurum(d, f, p));
  });
  return l;
}
$('olustur').onclick = async () => {
  temizle(); const o = duzelt(oku()), h = [];
  const sof = o.kisiler.filter(k => k.ad), pls = plakalar(o.kisiler);
  if (!o.unvan) h.push('Firma unvanını yaz.');
  if (!o.adres) h.push('Firma adresini yaz.');
  if (!sof.length) h.push('Eğitim belgesi için en az bir şoför ekle.');
  if (!pls.length) h.push('Risk analizi ve acil durum planı için en az bir plaka ekle.');
  pls.filter(p => !(' ' + p).match(Belge.PLAKA)).forEach(p => h.push('Plaka hatalı görünüyor: ' + p));
  if (h.length) { $('uyari').replaceChildren(...h.map(t => el('li', { textContent:t }))); return; }
  const isler = belgeListesi(o);
  const b = $('olustur'), g = $('ilerle'), don = document.querySelectorAll('main input,main select,main textarea,main button,header select,header button');
  const once = [...don].map(e => e.disabled); don.forEach(e => e.disabled = true); g.hidden = false; g.max = isler.length; g.value = 0;
  try {
    const d = await kaynakAl();
    for (const [i, { grup, ad, yap }] of isler.entries()) {
      b.textContent = `Hazırlanıyor ${i + 1} / ${isler.length}`; await new Promise(r => setTimeout(r, 20));
      dosyalar.push({ grup, ad, veri:new Blob([await yap(d)], { type:'application/pdf' }) }); g.value = i + 1;
    }
    goster(); arsivle(o);
  } catch (e) { console.error(e); dosyalar = []; $('uyari').replaceChildren(el('li', { textContent:'Belgeler oluşturulamadı. Bağlantını kontrol edip tekrar dene.' })); }
  finally { don.forEach((e, i) => e.disabled = once[i]); b.textContent = 'Belgeleri oluştur'; g.hidden = true; }
};
async function ver(ad, veri, btn, not = $('indirNot')) {
  btn.disabled = true;
  try { const u = URL.createObjectURL(await veri()), a = el('a', { href:u, download:ad }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); not.textContent = ad + ' indirildi.'; }
  catch (e) { console.error(e); not.textContent = 'İndirilemedi. Bağlantını kontrol edip tekrar dene.'; }
  finally { btn.disabled = false; }
}
function goster() {
  const g = {}; dosyalar.forEach(d => (g[d.grup] = g[d.grup] || []).push(d));
  $('dosyalar').replaceChildren(...Object.entries(g).flatMap(([t, l]) => [el('h3', { textContent:t }), ...l.map(d => { const b = el('button', { type:'button', textContent:'İndir' }); b.onclick = () => ver(d.ad, () => d.veri, b); return el('div', { className:'dosya' }, el('span', { textContent:d.ad.replace('.pdf', '') }), b); })]));
  $('zip').textContent = `Hepsini ZIP indir (${dosyalar.length} PDF)`; $('sonuc').hidden = false; $('sonuc').scrollIntoView({ block:'start' });
}
$('zip').onclick = () => ver(dosyaAdi($('unvan').value).slice(0, 60) + ' - İSG Belgeleri.zip', () => { const z = new JSZip(); dosyalar.forEach(d => z.file(d.grup + '/' + d.ad, d.veri)); return z.generateAsync({ type:'blob' }); }, $('zip'));

$('tek').onclick = () => ver(dosyaAdi($('unvan').value).slice(0, 60) + ' - İSG Belgeleri.pdf', async () => {
  const son = await PDFLib.PDFDocument.create();
  for (const d of dosyalar) { const k = await PDFLib.PDFDocument.load(await d.veri.arrayBuffer()); (await son.copyPages(k, k.getPageIndices())).forEach(p => son.addPage(p)); }
  return new Blob([await son.save()], { type:'application/pdf' });
}, $('tek'));

/* ---- arşiv ---- */
// Kaydın kimliği içeriğinden hesaplanır; aynı evrak ikinci kez üretilirse tek kayıt kalır
const sirali = v => Array.isArray(v) ? v.map(sirali) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sirali(v[k])])) : v;
async function ozet(o) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(sirali(JSON.parse(JSON.stringify(o))))));
  return 'a' + [...new Uint8Array(b)].slice(0, 16).map(x => x.toString(16).padStart(2, '0')).join('');
}
let arsiv = [], goz = 30;
const arsivYap = (id, v) => ({ id, v, h:samanlik(v.form) });
async function arsivle(o) {
  const not = $('indirNot');
  try {
    const kid = await ozet(o), v = { form:o, zaman:Date.now() };
    if (!arsiv.some(a => a.id === kid)) { await Sunucu.yaz('arsiv', kid, v); arsiv.unshift(arsivYap(kid, v)); }
    not.textContent = 'Arşive kaydedildi.';
  } catch (e) { console.error(e); not.textContent = 'Arşive kaydedilemedi. Belgeleri şimdi indir, sonra tekrar oluştur.'; }
}
const sade = s => String(s || '').toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');
const samanlik = f => sade([f.unvan, f.isveren, f.sgk, f.adres, Belge.tr(f.tarih), ...f.kisiler.flatMap(k => [k.ad, k.plaka, k.plaka.replace(/ /g, '')])].join(' '));
async function uret(b) { return new Blob([await b.yap(await kaynakAl())], { type:'application/pdf' }); }
function sayfa(ad) {
  for (const s of ['giris', 'yeni', 'arsiv']) $(s + 'Sayfa').hidden = s !== ad;
  $('gezin').hidden = $('durum').hidden = ad === 'giris'; $('firmaAlani').hidden = ad !== 'yeni';
  $('gitYeni').setAttribute('aria-current', ad === 'yeni'); $('gitArsiv').setAttribute('aria-current', ad === 'arsiv');
  if (ad === 'arsiv') arsivCiz();
}
$('gitArsiv').onclick = () => sayfa('arsiv'); $('gitYeni').onclick = () => sayfa('yeni');
function arsivCiz() {
  const s = sade($('araKutu').value).split(/\s+/).filter(Boolean), acik = new Set([...document.querySelectorAll('.kayit[open]')].map(k => k.dataset.id));
  const l = arsiv.filter(a => s.every(k => a.h.includes(k)));
  $('araNot').textContent = arsiv.length ? (s.length ? `${l.length} kayıt bulundu` : `${arsiv.length} kayıt`) : 'Henüz kayıt yok. Belge oluşturduğunda buraya kendiliğinden eklenir.';
  $('dahaFazla').hidden = l.length <= goz;
  $('arsivListe').replaceChildren(...l.slice(0, goz).map(a => kayitCiz(a, acik.has(a.id))));
}
function kayitCiz(a, acik) {
  const f = a.v.form, kisi = f.kisiler.map(k => [k.ad, k.plaka].filter(Boolean).join(', ')).join(' · ');
  const oz = el('summary', {}, el('b', { textContent:f.unvan }), el('span', { textContent:Belge.tr(f.tarih) + (kisi ? ' · ' + kisi : '') }));
  const kap = el('details', { className:'kayit' }, oz); kap.dataset.id = a.id;
  const ac = () => {
    if (kap.dolu) return; kap.dolu = true;
    const not = el('p', { className:'not' }); not.setAttribute('role', 'status');
    const bel = belgeListesi(f), sat = (ad, tik) => { const b = el('button', { type:'button', textContent:'İndir' }); b.onclick = () => tik(b); return el('div', { className:'dosya' }, el('span', { textContent:ad }), b); };
    const zip = el('button', { type:'button', className:'ana', textContent:'Hepsini ZIP indir' });
    zip.onclick = () => ver(dosyaAdi(f.unvan).slice(0, 50) + ' ' + Belge.tr(f.tarih) + '.zip', async () => { const z = new JSZip(); for (const b of bel) z.file(b.grup + '/' + b.ad, await uret(b)); return z.generateAsync({ type:'blob' }); }, zip, not);
    const duz = el('button', { type:'button', textContent:'Formda aç' });
    duz.onclick = async () => { await kaydet(); const e = firmalar.find(x => x.v.unvan === f.unvan); id = e ? e.id : ''; doldur(f); listele(); sayfa('yeni'); scrollTo(0, 0); };
    const sil = el('button', { type:'button', textContent:'Sil' });
    sil.onclick = async () => {
      if (!sil.dataset.sor) { sil.dataset.sor = 1; sil.textContent = 'Silinsin mi?'; setTimeout(() => { sil.dataset.sor = ''; sil.textContent = 'Sil'; }, 4000); return; }
      try { await Sunucu.sil('arsiv', a.id); arsiv = arsiv.filter(x => x.id !== a.id); arsivCiz(); } catch { not.textContent = 'Silinemedi. Tekrar dene.'; }
    };
    kap.append(...bel.map(b => sat(b.ad.replace('.pdf', ''), t => ver(b.ad, () => uret(b), t, not))),
      el('div', { className:'sira' }, zip, duz, sil), not);
  };
  kap.ontoggle = () => { if (kap.open) ac(); };
  if (acik) { ac(); kap.open = true; }
  return kap;
}
$('araKutu').oninput = () => { goz = 30; arsivCiz(); };
$('dahaFazla').onclick = () => { goz += 30; arsivCiz(); };
$('metinBtn').onclick = () => { kutu.focus(); kutu.scrollIntoView({ block:'center' }); };

/* ---- giriş ---- */
const HATA = { yanlis:'Şifre yanlış.', kilit:'Çok fazla yanlış deneme yapıldı. 15 dakika sonra tekrar dene.', kurulmadi:'Şifre henüz belirlenmemiş. Sana gönderilen kurulum linkini aç.', kod:'Kurulum linki kullanılmış veya süresi dolmuş. Serhat Can Tutak\'tan yenisini iste.', sifre:'Şifre en az 8 karakter olmalı.', oturum:'Oturumun kapandı. Yeniden giriş yap.' };
let kurKod = (location.hash.match(/^#kur=([0-9a-f]+)$/) || [])[1] || '';
if (kurKod) history.replaceState(null, '', location.pathname);
function girisEkrani(m = '') {
  acik = false; sayfa('giris'); $('girisNot').textContent = m; $('sifre').value = $('sifre2').value = '';
  $('girisBaslik').textContent = kurKod ? 'Şifreni belirle' : 'Giriş'; $('girisBtn').textContent = kurKod ? 'Şifreyi kaydet ve gir' : 'Giriş yap';
  $('sifre2Alan').hidden = $('kurNot').hidden = !kurKod; $('sifre').autocomplete = kurKod ? 'new-password' : 'current-password';
}
async function ac() {
  const v = await Sunucu.veri();
  firmalar = Object.entries(v.firmalar).map(([id, v]) => ({ id, v })).sort((a, b) => (b.v.guncel || 0) - (a.v.guncel || 0));
  arsiv = Object.entries(v.arsiv).map(([id, v]) => arsivYap(id, v)).sort((a, b) => b.v.zaman - a.v.zaman);
  acik = true; listele(); durum(firmalar.length ? `${firmalar.length} kayıtlı firma` : 'Kayıtlı firma yok'); sayfa('yeni');
}
$('girisForm').onsubmit = async e => {
  e.preventDefault(); const s = $('sifre').value, b = $('girisBtn');
  if (kurKod && s !== $('sifre2').value) { $('girisNot').textContent = 'İki şifre aynı değil.'; return; }
  b.disabled = true; $('girisNot').textContent = '';
  try { if (kurKod) { await Sunucu.kur(kurKod, s); kurKod = ''; } else await Sunucu.giris(s); await ac(); $('sifre').value = $('sifre2').value = ''; }
  catch (x) { if (x.code === 'kod') { kurKod = ''; girisEkrani(HATA.kod); } else $('girisNot').textContent = HATA[x.code] || 'Bağlanılamadı. İnternetini kontrol edip tekrar dene.'; }
  finally { b.disabled = false; }
};
$('cikis').onclick = async () => { await kaydet(); try { await Sunucu.cikis(); } catch {} location.reload(); };
addEventListener('oturum-bitti', () => girisEkrani(HATA.oturum));
doldur({}); girisEkrani();
if (!kurKod && Sunucu.girisli()) ac().catch(x => girisEkrani(HATA[x.code] || 'Bağlanılamadı. İnternetini kontrol edip sayfayı yenile.'));
}
