// Evraktaki yazıyı cihazın içinde okur; fotoğraf ve PDF hiçbir yere gönderilmez.
// Yazı kelime kelime, sayfadaki yeriyle alınır; tablo hücreleri bu yerlere göre eşleştirilir.
const Oku = (() => {
  const B = s => Belge.buyuk(s);
  // Karşılaştırma için sade biçim: Türkçe harf ve noktalama farkı kalkar
  const S = s => B(s).replace(/[İIÎ]/g, 'I').replace(/[ÜÛ]/g, 'U').replace(/Ö/g, 'O').replace(/Ş/g, 'S').replace(/Ç/g, 'C').replace(/Ğ/g, 'G').replace(/Â/g, 'A').replace(/[^A-Z0-9]/g, '');
  const FIRMA = /\b(LTD|LİMİTED|ŞTİ|ŞİRKETİ|TİC|TİCARET|TURİZM|TAŞIMACILIK|TAŞIMACILIĞI|NAKLİYAT|LOJİSTİK|SAN|SANAYİ)\b|A\.\s?Ş/;

  /* ---- görüntü ---- */
  let isci;
  function tesseract() {
    const yol = new URL('lib/', document.baseURI).href;
    return isci = isci || Tesseract.createWorker('tur', 1, { workerPath:yol + 'worker.min.js', corePath:yol, langPath:yol, workerBlobURL:false }).catch(e => { isci = null; throw e; });
  }
  // Gölgeyi ve sarı ışığı temizler: her nokta çevresinin parlaklığına bölünür
  async function hazirla(blob, yon) {
    const b = await createImageBitmap(blob), yan = yon % 2, W0 = yan ? b.height : b.width, H0 = yan ? b.width : b.height, o = Math.min(2, 2600 / Math.max(W0, H0));
    const W = Math.round(W0 * o), H = Math.round(H0 * o), c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently:true });
    c.width = W; c.height = H; g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.save(); g.translate(W / 2, H / 2); g.rotate(yon * Math.PI / 2); g.scale(o, o); g.drawImage(b, -b.width / 2, -b.height / 2); g.restore();
    const k = document.createElement('canvas'), kg = k.getContext('2d'); k.width = Math.max(1, Math.round(W / 40)); k.height = Math.max(1, Math.round(H / 40));
    kg.imageSmoothingQuality = 'high'; kg.drawImage(c, 0, 0, k.width, k.height);
    const z = document.createElement('canvas'), zg = z.getContext('2d', { willReadFrequently:true }); z.width = W; z.height = H; zg.imageSmoothingQuality = 'high'; zg.drawImage(k, 0, 0, W, H);
    const im = g.getImageData(0, 0, W, H), a = im.data, f = zg.getImageData(0, 0, W, H).data;
    for (let i = 0; i < a.length; i += 4) {
      const v = (a[i] * 3 + a[i + 1] * 6 + a[i + 2]) / 10, z = Math.max(30, (f[i] * 3 + f[i + 1] * 6 + f[i + 2]) / 10), r = (v / z - .5) / .42;
      a[i] = a[i + 1] = a[i + 2] = r <= 0 ? 0 : r >= 1 ? 255 : r * 255; a[i + 3] = 255;
    }
    g.putImageData(im, 0, 0); return c;
  }
  async function tara(c, psm) {
    const w = await tesseract(); await w.setParameters({ tessedit_pageseg_mode:psm, preserve_interword_spaces:'1' });
    const d = (await w.recognize(c, { rotateAuto:true })).data;
    return d.words.filter(k => (k.confidence > 10 || /\d/.test(k.text)) && /[\p{L}\p{N}]/u.test(k.text)).map(k => ({ s:k.text, x0:k.bbox.x0, x1:k.bbox.x1, y0:k.bbox.y0, y1:k.bbox.y1 }));
  }
  const TANIDIK = /LEVHA|VERGI|TESCIL|PLAKA|ADRES|SURUCU|SOYADI|FAALIYET/;
  async function gorsel(blob) {
    let ilk, iyi;
    for (const yon of [0, 1, 3, 2]) {
      const c = await hazirla(blob, yon), k = await tara(c, '3'), t = satirlar(k).join('\n');
      ilk = ilk || { k, c };
      const uzun = k.filter(q => q.s.length > 4), dik = uzun.filter(q => q.y1 - q.y0 > q.x1 - q.x0).length > uzun.length / 2;
      if (dik) continue;
      if (TANIDIK.test(S(t)) || (yon === 0 && (' ' + B(t)).match(Belge.PLAKA))) { iyi = { k, c }; break; }
    }
    const { k, c } = iyi || ilk, r = ayristir(k, true);
    // Tabloda kaçan hücre varsa dağınık yazı kipiyle bir kez daha bakar
    if ((r.tur === 'levha' && !(r.unvan && r.adres && (r.vergiNo || r.tcNo))) || (r.tur === 'ruhsat' && !r.kayitlar.length)) {
      const k2 = await tara(c, '11'), r2 = ayristir(k2, true);
      for (const a of ['unvan', 'isveren', 'adres', 'nace', 'vergiNo', 'tcNo']) if (!r[a] && r2[a]) r[a] = r2[a];
      if (!r.kayitlar.length && r.tur === 'ruhsat') { const p = plakalar(satirlar(k2).join('\n')); if (p[0]) r.kayitlar = [{ ad:'', plaka:p[0] }]; }
    }
    return r;
  }

  /* ---- PDF ---- */
  async function pdf(f, resimYap) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'lib/pdf.worker.min.js';
    const d = await pdfjsLib.getDocument({ data:await f.arrayBuffer() }).promise, out = [];
    for (let i = 1; i <= Math.min(d.numPages, 10); i++) {
      const k = [];
      for (const q of (await (await d.getPage(i)).getTextContent()).items) {
        const h = Math.hypot(q.transform[2], q.transform[3]) || 8, n = q.str.length || 1; let p = 0;
        for (const s of q.str.split(/(\s+)/)) { if (s.trim()) { const x = q.transform[4] + q.width * p / n; k.push({ s, x0:x, x1:x + q.width * s.length / n, y0:-q.transform[5] - h * .7, y1:-q.transform[5] }); } p += s.length; }
      }
      const yazi = S(satirlar(k).join(' '));
      if (yazi.length > 40 && /[AEI].*[RNL]/.test(yazi)) out.push(ayristir(k, false));
    }
    if (out.some(r => r.unvan || r.adres || r.vergiNo || r.tcNo || r.kayitlar.length)) return out;
    // Taranmış PDF: içinde yazı yok, sayfanın görüntüsü okunur
    for (const r of await resimYap(f)) out.push(await gorsel(r));
    return out;
  }

  /* ---- kelimelerden satır ve hücre ---- */
  const orta = k => (k.y0 + k.y1) / 2, boy = l => { const h = l.map(k => k.y1 - k.y0).sort((a, b) => a - b); return h[h.length >> 1] || 10; };
  function satirGrubu(l) {
    const h = boy(l), g = [];
    for (const k of [...l].sort((a, b) => orta(a) - orta(b))) { const s = g.find(s => Math.abs(s.y - orta(k)) < h * .65); if (s) { s.k.push(k); s.y += (orta(k) - s.y) / s.k.length; } else g.push({ y:orta(k), k:[k] }); }
    g.forEach(s => s.k.sort((a, b) => a.x0 - b.x0)); return g.sort((a, b) => a.y - b.y);
  }
  const satirlar = l => satirGrubu(l).map(s => s.k.map(k => k.s).join(' '));
  function yakin(a, b) { // En çok bir harf farkı kabul edilir
    if (a === b) return true; if (b.length < 4 || Math.abs(a.length - b.length) > 1) return false;
    let i = 0; while (i < a.length && a[i] === b[i]) i++; const j = a.length - b.length;
    return a.slice(i + (j >= 0 ? 1 : 0)) === b.slice(i + (j <= 0 ? 1 : 0));
  }
  // Etiketin kelimelerini yan yana ya da alt alta arar
  function etiket(l, soz) {
    const h = boy(l), p = soz.split(' ');
    for (const ilk of l) {
      const ts = S(ilk.s); let i = 0, son = ilk; const bul = [ilk];
      if (yakin(ts, p[0])) i = 1; else if (p[1] && yakin(ts, p[0] + p[1])) i = 2; else continue;
      for (; i < p.length; i++) {
        const n = l.find(k => !bul.includes(k) && yakin(S(k.s), p[i]) && ((Math.abs(orta(k) - orta(son)) < h * .8 && k.x0 >= son.x1 - h && k.x0 - son.x1 < h * 2.5) || (orta(k) - orta(son) > h * .8 && orta(k) - orta(son) < h * 2.6 && k.x0 - ilk.x0 < h * 5 && k.x0 - ilk.x0 > -h * 1.5)));
        if (!n) break; bul.push(n); son = n;
      }
      if (i === p.length) return { k:bul, x0:Math.min(...bul.map(k => k.x0)), x1:Math.max(...bul.map(k => k.x1)), y0:Math.min(...bul.map(k => k.y0)), y1:Math.max(...bul.map(k => k.y1)) };
    }
    return null;
  }
  const SOL = { ad:'ADI SOYADI', unvan:'TICARET UNVANI', adres:'IS YERI ADRESI', tur:'VERGI TURU', ana:'ANA FAALIYET', takvim:'TAKVIM YILI' }, SAG = { daire:'VERGI DAIRESI', vkn:'VERGI KIMLIK', tc:'TC KIMLIK', ise:'ISE BASLAMA' };
  function tablo(l) {
    const h = boy(l), sol = {}, sag = {}, dolu = new Set();
    for (const [a, s] of Object.entries(SOL)) { const e = etiket(l, s); if (e) { sol[a] = e; e.k.forEach(k => dolu.add(k)); } }
    for (const [a, s] of Object.entries(SAG)) { const e = etiket(l.filter(k => !dolu.has(k)), s); if (e) { sag[a] = e; e.k.forEach(k => dolu.add(k)); } }
    const et = Object.entries(sol); if (!et.length) return {};
    const bas = Math.min(...et.map(([, e]) => e.x1)), sagBas = Math.min(Infinity, ...Object.values(sag).filter(e => e.x0 > bas + h * 6).map(e => e.x0)), ust = Math.min(...et.map(([, e]) => e.y0)) - h * 1.5;
    const solSon = Math.max(...et.filter(([a]) => a !== 'ana').map(([, e]) => e.x1), bas);
    const deger = l.filter(k => !dolu.has(k) && k.x0 >= solSon - h * .3 && k.x1 < sagBas + h * .5 && orta(k) > ust), out = {}; if (!deger.length) return out;
    const hucre = [];
    for (const s of satirGrubu(deger)) { const c = hucre[hucre.length - 1]; if (c && s.y - c.son < h * 2.3) { c.s.push(s); c.son = s.y; } else hucre.push({ ilk:s.y, son:s.y, s:[s] }); }
    // Hücreler çok sıkışıksa satır satır en yakın etikete verilir
    const parca = hucre.length > 1 || hucre[0].s.length < 4 ? hucre : hucre[0].s.map(s => ({ ilk:s.y, son:s.y, s:[s] }));
    for (const c of parca) {
      const uz = e => { const y = (e.y0 + e.y1) / 2, a = c.ilk - h / 2, b = c.son + h / 2; return Math.max(0, a - e.y1, e.y0 - b) * 10 + Math.abs(y - (a + b) / 2); };
      const [[ad, e]] = [...et].sort((a, b) => uz(a[1]) - uz(b[1])); if (Math.max(0, c.ilk - h / 2 - e.y1, e.y0 - c.son - h / 2) > h * 1.5) continue;
      out[ad] = (out[ad] ? out[ad] + ' ' : '') + c.s.map(s => s.k.map(k => k.s).join(' ')).join(' ');
    }
    return out;
  }
  const duz = s => B(s || '').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}.)]+$/gu, '').replace(/[|_~«»!]/g, ' ').replace(/ +\//g, '/').replace(/\s+/g, ' ').trim();
  const numara = (t, n) => { for (const u of [t, t.replace(/(\d)[ .](?=\d)/g, '$1')]) { const m = (u.match(new RegExp('(?<!\\d)\\d{' + n + '}(?!\\d)', 'g')) || []).find(Belge.noGecerli); if (m) return m; } return ''; };
  const isim = s => { s = B(s).replace(/[^A-ZÇĞİÖŞÜÂÎÛ ]/g, ' ').replace(/\s+/g, ' ').trim(); const k = s.split(' '); return k.length > 1 && k.length < 6 && k.every(x => x.length > 1) ? s : ''; };
  const plakalar = t => { const o = []; let m; t = ' ' + t; while ((m = t.match(Belge.PLAKA))) { o.push(`${m[2]} ${m[3]} ${m[4]}`); t = t.replace(m[0], ' '); } return [...new Set(o)]; };

  /* ---- evrak türleri ---- */
  function levha(l, t) {
    const c = tablo(l), kisi = isim(c.ad), unvan = duz(c.unvan), nace = ((c.ana || '') + '\n' + t).match(/(?<!\d)(\d{2})\.?(\d{2})\.?(\d{2})(?!\d)(?=\s*[-–—.]?\s*[A-ZÇĞİÖŞÜ]{3})/i);
    return { tur:'levha', unvan:unvan.length > 3 ? unvan : kisi, isveren:kisi, adres:duz(c.adres), nace:nace ? nace.slice(1, 4).join('') : '', vergiNo:numara(t, 10), tcNo:numara(t, 11), kayitlar:[] };
  }
  // Ruhsatta küçük başlık üstte, bilgi altındadır
  function ruhsat(l, t) {
    const h = boy(l), kod = l.filter(k => /^C1[123]$/.test(S(k.s))), al = n => {
      const e = kod.find(k => S(k.s) === 'C1' + n); if (!e) return '';
      const alt = Math.min(e.y0 + h * (n === 3 ? 9 : 5), ...l.filter(k => k !== e && /^(C1[1234]|C4|Y[123]|Z[1-4])$/.test(S(k.s)) && k.y0 > e.y1 && Math.abs(k.x0 - e.x0) < h * 6).map(k => k.y0));
      return duz(satirlar(l.filter(k => k.y0 >= e.y1 - h * .2 && orta(k) < alt && k.x0 > e.x0 - h * 2 && k.x0 < e.x0 + h * 40)).join(' '));
    };
    const soyad = al(1), ad = al(2), sirket = FIRMA.test(soyad), kisi = sirket ? '' : isim(ad + ' ' + soyad);
    return { tur:'ruhsat', unvan:sirket ? soyad : kisi, isveren:kisi, adres:al(3), nace:'', vergiNo:numara(t, 10), tcNo:sirket ? '' : numara(t, 11), kayitlar:plakalar(t).slice(0, 1).map(plaka => ({ ad:'', plaka })) };
  }
  function mesaj(l) {
    const r = { tur:'mesaj', kayitlar:[] }, kalan = [];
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
  function ayristir(kelime, resimden) {
    const l = satirlar(kelime).map(B).filter(Boolean), t = l.join('\n'), d = S(t); let r;
    if (/VERGILEVHASI|ANAFAALIYET|TICARETUNVANI/.test(d) || (/VERGIDAIRESI/.test(d) && /ADRESI/.test(d))) r = levha(kelime, t);
    else if (/SURUCUBELGESI/.test(d)) {
      const s = (t.match(/^\W*1\s*[.,]\s*(\D+)$/m) || [])[1] || '', a = (t.match(/^\W*2\s*[.,]\s*(\D+)$/m) || [])[1] || '', ad = isim(a + ' ' + s); r = { tur:'ehliyet', kayitlar:ad ? [{ ad, plaka:'' }] : [] };
    } else if (/TESCIL|RUHSAT|C11|MOTORLUARAC/.test(d)) r = ruhsat(kelime, t);
    else { r = mesaj(l); if (resimden) r.kayitlar = r.kayitlar.filter(k => k.plaka); }
    r.ham = l.join('\n'); return r;
  }
  return { pdf, gorsel, metin:s => mesaj(s.split(/\r?\n/).map(B).filter(Boolean)) };
})();
