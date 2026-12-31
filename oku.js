// Evraktaki yazıyı telefonun içinde okur; fotoğraf hiçbir yere gönderilmez.
const Oku = (() => {
  const B = s => Belge.buyuk(s);
  const FIRMA = /\b(LTD|LİMİTED|ŞTİ|ŞİRKETİ|TİC|TİCARET|TURİZM|TAŞIMACILIK|NAKLİYAT|LOJİSTİK|SAN)\b|A\.\s?Ş/;
  let isci;
  function tesseract() {
    const yol = new URL('lib/', document.baseURI).href;
    return isci = isci || Tesseract.createWorker('tur', 1, { workerPath:yol + 'worker.min.js', corePath:yol, langPath:yol, workerBlobURL:false }).then(async w => { await w.setParameters({ tessedit_pageseg_mode:'3', preserve_interword_spaces:'1' }); return w; }).catch(e => { isci = null; throw e; });
  }
  const TANIDIK = /LEVHA|VERG[İI]|TESC[İI]L|PLAKA|ADRES|S[ÜU]R[ÜU]C[ÜU]|SOYADI|FAAL[İI]YET/;
  async function cevir(blob, yon) {
    const b = await createImageBitmap(blob), c = document.createElement('canvas'), g = c.getContext('2d'); c.width = b.height; c.height = b.width;
    g.translate(c.width / 2, c.height / 2); g.rotate(yon * Math.PI / 2); g.drawImage(b, -b.width / 2, -b.height / 2); return new Promise(r => c.toBlob(r, 'image/jpeg', .92));
  }
  // Yan çekilmiş fotoğraf: tanıdık bir kelime çıkmazsa sağa ve sola çevirip yeniden dener
  async function gorsel(blob) {
    const w = await tesseract(), oku = async b => (await w.recognize(b)).data.text, t = await oku(blob);
    if (TANIDIK.test(B(t)) || (' ' + B(t)).match(Belge.PLAKA)) return t;
    for (const y of [1, -1]) { const u = await oku(await cevir(blob, y)); if (TANIDIK.test(B(u))) return u; }
    return t;
  }
  // PDF'in kendi yazısı varsa o alınır (Gelir İdaresi levhalarında vardır), yoksa sayfa görüntüsü okunur
  async function pdf(f, resimYap) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'lib/pdf.worker.min.js';
    const d = await pdfjsLib.getDocument({ data:await f.arrayBuffer() }).promise; let t = '';
    for (let i = 1; i <= Math.min(d.numPages, 5); i++) {
      const p = (await (await d.getPage(i)).getTextContent()).items.filter(x => x.str.trim()).map(x => ({ s:x.str, x:x.transform[4], y:x.transform[5], w:x.width }));
      p.sort((a, b) => Math.abs(a.y - b.y) > 4 ? b.y - a.y : a.x - b.x);
      let y = null, son = 0;
      for (const q of p) { if (y === null || Math.abs(q.y - y) > 4) { t += '\n'; y = q.y; } else t += q.x - son > 12 ? '   ' : q.x - son > 1 ? ' ' : ''; t += q.s; son = q.x + q.w; }
    }
    if (t.replace(/\s/g, '').length > 40) return t;
    t = ''; for (const r of await resimYap(f)) t += '\n' + await gorsel(r); return t;
  }
  const ETIKET = 'ADI SOYADI|T[İI]CARET\\s*[ÜU]NVANI|[İI][ŞS]\\s*YER[İI]\\s*ADRES[İI]|VERG[İI]\\s*T[ÜU]R[ÜU]|VERG[İI]\\s*DA[İI]RES[İI]|VERG[İI]\\s*K[İI]ML[İI]K|T\\.?\\s?C\\.?\\s*K[İI]ML[İI]K|[İI][ŞS]E BA[ŞS]LAMA|ANA FAAL[İI]YET|FAAL[İI]YET KOD|TAKV[İI]M YILI|BEYAN|ONAY KODU|M[ÜU]KELLEF';
  function alan(l, ad, cok) {
    const i = l.findIndex(s => new RegExp(ad).test(s)); if (i < 0) return '';
    const kes = s => s.replace(new RegExp('(' + ETIKET + ').*$'), '').replace(/^[\s:|\-–.]+|[\s:|]+$/g, '').replace(/\s+/g, ' ');
    const out = [kes(l[i].replace(new RegExp('^.*?(' + ad + ')'), ''))];
    for (let j = i + 1; j < l.length && j <= i + (cok ? 3 : 1); j++) { if (new RegExp('^\\W*(' + ETIKET + ')').test(l[j]) || (!cok && out[0])) break; out.push(kes(l[j])); }
    return out.filter(Boolean).join(' ');
  }
  const numara = (t, n) => (t.match(new RegExp('(?<!\\d)\\d{' + n + '}(?!\\d)', 'g')) || []).find(Belge.noGecerli) || '';
  const isim = s => { s = B(s).replace(/[^A-ZÇĞİÖŞÜÂÎÛ ]/g, ' ').replace(/\s+/g, ' ').trim(); const k = s.split(' '); return k.length > 1 && k.length < 6 && k.every(x => x.length > 1) ? s : ''; };
  function levha(t, l) {
    const nace = (t.match(/(?<!\d)(\d{2})[.\s]?(\d{2})[.\s]?(\d{2})\s*[-–]\s*[A-ZÇĞİÖŞÜ]/) || []).slice(1, 4).join(''), kisi = isim(alan(l, 'ADI SOYADI')), unvan = alan(l, 'T[İI]CARET\\s*[ÜU]NVANI', true);
    return { unvan:unvan || kisi, isveren:kisi, adres:alan(l, '[İI][ŞS]\\s*YER[İI]\\s*ADRES[İI]', true), nace, vergiNo:numara(t, 10), tcNo:unvan && FIRMA.test(unvan) && !kisi ? '' : numara(t, 11), kayitlar:[] };
  }
  const plakalar = t => { const o = []; let m; t = ' ' + t; while ((m = t.match(Belge.PLAKA))) { o.push(`${m[2]} ${m[3]} ${m[4]}`); t = t.replace(m[0], ' '); } return [...new Set(o)]; };
  function mesaj(l) {
    const r = { kayitlar:[] }, kalan = [];
    for (const s of l) {
      const e = s.match(/^\W*(F[İI]RMA(?: ADI| [ÜU]NVANI)?|[ÜU]NVAN[I]?|[ŞS][İI]RKET(?: ADI)?|ADRES[İI]?|[İI][ŞS]VEREN|YETK[İI]L[İI]|VERG[İI](?: K[İI]ML[İI]K)?(?: NO| NUMARASI)?|NACE(?: KODU)?)\s*[:=\-]\s*(.+)$/);
      if (e) { const a = e[1], v = e[2].trim(); if (/^ADRES/.test(a)) r.adres = v; else if (/^([İI][ŞS]V|YETK)/.test(a)) r.isveren = isim(v); else if (/^VERG/.test(a)) { r.vergiNo = numara(v, 10); r.tcNo = numara(v, 11); } else if (/^NACE/.test(a)) r.nace = v; else r.unvan = v; continue; }
      if (!r.unvan && FIRMA.test(s) && !plakalar(s).length) { r.unvan = s; continue; }
      if (!r.adres && /\b(MAH|MAHALLESİ|CAD|CADDESİ|SOK|SK|SOKAK)\b/.test(s) && !plakalar(s).length) { r.adres = s; continue; }
      if (/\b(MERHABA|SELAM|TEŞEKKÜR|KOLAY GELSİN|GÜNAYDIN|İYİ (GÜNLER|ÇALIŞMALAR|AKŞAMLAR)|EVRAK|BELGE|RİCA|LAZIM|GÖNDER)/.test(s)) continue;
      kalan.push(s);
    }
    r.kayitlar = Belge.ayikla(kalan.join('\n')).map(k => ({ ad:isim(k.ad), plaka:k.plaka })).filter(k => k.ad || k.plaka); return r;
  }
  function ayristir(ham, resimden) {
    const l = ham.split(/\r?\n/).map(B).filter(Boolean), t = l.join('\n');
    if (/VERG[İI]\s*LEVHASI|ANA FAAL[İI]YET/.test(t)) return levha(t, l);
    if (/S[ÜU]R[ÜU]C[ÜU]\s*BELGES[İI]/.test(t)) {
      const s = (t.match(/^\W*1\s*[.,]\s*(\D+)$/m) || [])[1] || '', a = (t.match(/^\W*2\s*[.,]\s*(\D+)$/m) || [])[1] || '', ad = isim(a + ' ' + s);
      return { kayitlar:ad ? [{ ad, plaka:'' }] : [] };
    }
    if (/TESC[İI]L|RUHSAT|C\.?1\.?1|MOTORLU ARA[ÇC]/.test(t)) return { kayitlar:plakalar(t).slice(0, 1).map(plaka => ({ ad:'', plaka })) };
    const r = mesaj(l); if (resimden) r.kayitlar = r.kayitlar.filter(k => k.plaka); return r;
  }
  return { pdf, gorsel, ayristir };
})();
if (typeof module !== 'undefined') module.exports = Oku;
