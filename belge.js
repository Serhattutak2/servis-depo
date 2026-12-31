// Hazır şablon PDF'lere yalnızca firma, şoför, plaka ve tarih bilgisini yazar. Şablonun geri kalanına dokunmaz.
var Belge = (function () {
  const { PDFDocument, rgb } = typeof PDFLib !== 'undefined' ? PDFLib : require('pdf-lib');
  const fk = typeof fontkit !== 'undefined' ? fontkit : require('@pdf-lib/fontkit');
  const K = rgb(0, 0, 0), KIRMIZI = rgb(.93, .07, .07);
  const tr = d => d ? d.split('-').reverse().join('.') : '';
  const yilEkle = (d, n) => {
    if (!d) return '';
    let [y, m, g] = d.split('-').map(Number);
    y += n; if (m === 2 && g === 29 && !(y % 4 === 0 && (y % 100 || y % 400 === 0))) g = 28;
    return [y, String(m).padStart(2, '0'), String(g).padStart(2, '0')].join('-');
  };
  const SURE = { 'Az Tehlikeli': 6, 'Tehlikeli': 4, 'Çok Tehlikeli': 2 };
  // Yazı tipinde olmayan karakter belgeye boş kutu basmasın
  const temiz = (s, f) => { f.kume = f.kume || new Set(f.getCharacterSet()); return [...String(s == null ? '' : s).normalize('NFC')].filter(c => c === '\n' || f.kume.has(c.codePointAt(0))).join(''); };

  function sar(metin, f, boy, gen) {
    const out = [];
    for (const p of temiz(metin, f).split('\n')) {
      let s = '';
      for (let k of p.split(/\s+/).filter(Boolean)) {
        const d = s ? s + ' ' + k : k;
        if (f.widthOfTextAtSize(d, boy) <= gen) { s = d; continue; }
        if (s) out.push(s);
        while (f.widthOfTextAtSize(k, boy) > gen && k.length > 1) {
          let n = k.length; while (n > 1 && f.widthOfTextAtSize(k.slice(0, n), boy) > gen) n--;
          out.push(k.slice(0, n)); k = k.slice(n);
        }
        s = k;
      }
      out.push(s);
    }
    return out;
  }
  function kalem(sayfa) {
    const H = sayfa.getHeight();
    const o = {
      H,
      yaz(t, x, y, f, boy, renk = K) { t = temiz(t, f); if (t) sayfa.drawText(t, { x, y: H - y, size: boy, font: f, color: renk }); },
      orta(t, cx, y, f, boy, renk) { t = temiz(t, f); o.yaz(t, cx - f.widthOfTextAtSize(t, boy) / 2, y, f, boy, renk); },
      // Tek satıra sığacak boyu bulur
      sigdir(t, x, y, f, boy, gen, renk) { t = temiz(t, f); while (boy > 5 && f.widthOfTextAtSize(t, boy) > gen) boy -= .25; o.yaz(t, x, y, f, boy, renk); }
    };
    return o;
  }
  async function ac(sablon, dosya, ad) {
    const pdf = sablon ? await PDFDocument.load(dosya[sablon]) : await PDFDocument.create();
    pdf.registerFontkit(fk);
    const yn = await pdf.embedFont(dosya[ad + (ad === 'Carlito' && sablon === 'rapor_t.pdf' ? '-Italic.ttf' : '-Regular.ttf')]), kl = await pdf.embedFont(dosya[ad + '-Bold.ttf']);
    return { pdf, yn, kl };
  }
  const bitir = (pdf, baslik) => { pdf.setTitle(baslik); pdf.setProducer('İSG Servis'); return pdf.save(); };

  // Hekimin adı düz yazı olarak basılır; kaşe ve imzasını kendisi atar
  const hekim = f => f.hekim ? [f.hekim, 'İşyeri Hekimi' + (f.hekimNo ? ' - Belge No: ' + f.hekimNo : '')] : [];

  // Hekim kendi hesabından onayladıysa (f.kase) düz yazının yerine kaşe ve imzası basılır
  async function hekimKase(pdf, dosya, f, yerler) {
    if (!f.kase) return false;
    const g = await pdf.embedPng(dosya['hekim_kase.png']);
    for (const [s, x, ust, en] of yerler) { const p = pdf.getPage(s), h = en * g.height / g.width; p.drawImage(g, { x, y:p.getHeight() - ust - h, width:en, height:h }); }
    return true;
  }

  async function sertifika(dosya, f, kisi) {
    const { pdf, yn, kl } = await ac('sert_t.pdf', dosya, 'Caladea');
    const p = kalem(pdf.getPage(0)), a = dosya.alanlar.sert;
    [kisi.ad, kisi.gorev, tr(f.tarih)].forEach((t, i) => p.sigdir(t, a.x, a.y[i], yn, 10, 480));
    p.orta(tr(f.tarih), a.tx, a.ty, kl, 11);
    if (!await hekimKase(pdf, dosya, f, [[0, a.hekim[0] - 50, a.hekim[1] - 10, 100]])) hekim(f).forEach((t, i) => p.orta(t, a.hekim[0], a.hekim[1] + i * 10, yn, 8.5));
    return bitir(pdf, 'Temel Eğitim Belgesi - ' + kisi.ad);
  }

  async function acilDurum(dosya, f, plaka) {
    const { pdf, yn } = await ac('adp_t.pdf', dosya, 'Caladea');
    const y = dosya.alanlar.adp, p = kalem(pdf.getPage(0));
    const hucre = (t, yy) => {
      let b = 11, s; do { s = sar(t, yn, b, 380); b -= .5; } while (s.length > 2 && b > 6);
      b += .5; s.forEach((x, i) => p.yaz(x, 163, yy + (i - (s.length - 1) / 2) * b * 1.15, yn, b));
    };
    // Şablonda plaka satırı yok; plaka firma unvanının altına yazılır
    [`${f.unvan}\nPLAKA: ${plaka}`, f.adres, f.tehlike, f.sgk].forEach((t, i) => hucre(t, y[i]));
    p.yaz(tr(f.tarih), 208.3, y[4], yn, 11);
    p.yaz(tr(yilEkle(f.tarih, SURE[f.tehlike])), 208.3, y[5], yn, 11);
    if (!await hekimKase(pdf, dosya, f, pdf.getPages().map((s, i) => [i, 142, 774, 76]))) pdf.getPages().forEach(s => hekim(f).forEach((t, i, l) => kalem(s).sigdir(t, 150, 812 - (l.length - 1 - i) * 8, yn, 7, 130)));
    return bitir(pdf, 'Acil Durum Planı - ' + plaka);
  }

  async function risk(dosya, f, plaka) {
    const { pdf, yn, kl } = await ac('risk_t.pdf', dosya, 'Carlito');
    const bosluk = d => tr(d).split('.').join(' / ');
    for (const a of dosya.alanlar.risk) {
      const p = kalem(pdf.getPage(a.s));
      // Etiketin yanından başlar, sığmazsa hücrenin soluna geçerek en çok 3 satır iner
      const yaz = ([x, y, sol, sag], t, ft, renk, enCok) => {
        const kel = temiz(t, ft).split(/\s+/).filter(Boolean); let b = 9.8, m;
        const sigar = () => m.length <= enCok && m.every((r, i) => ft.widthOfTextAtSize(r, b) <= sag - 4 - (i ? sol : x));
        for (; ; b -= .3) {
          m = [''];
          for (const k of kel) { const i = m.length - 1, d = m[i] ? m[i] + ' ' + k : k; if (ft.widthOfTextAtSize(d, b) <= sag - 4 - (i ? sol : x)) m[i] = d; else m.push(k); }
          if (sigar() || b < 5) break;
        }
        m.forEach((r, i) => p.yaz(r, i ? sol : x, y + i * b * 1.2, ft, b, renk));
      };
      yaz(a.unvan, f.unvan, yn, K, 3); yaz(a.sgk, f.sgk, yn, K, 3); yaz(a.adres, f.adres, yn, K, 3);
      yaz(a.tehlike, f.tehlike.toLocaleUpperCase('tr'), kl, KIRMIZI, 2); yaz(a.nace, f.nace, kl, KIRMIZI, 1);
      yaz(a.yeni, bosluk(yilEkle(f.tarih, SURE[f.tehlike])), kl, KIRMIZI, 1); yaz(a.tarih, bosluk(f.tarih), kl, KIRMIZI, 1);
      yaz(a.isveren, f.isveren, yn, K, 2); yaz(a.plaka, plaka, yn, K, 1);
      if (!f.kase) hekim(f).forEach((t, i) => p.orta(t, a.hekim[0], a.hekim[1] + i * 10, yn, 8));
    }
    await hekimKase(pdf, dosya, f, dosya.alanlar.risk.map(a => [a.s, a.hekim[0] - 50, a.hekim[1] - 7, 100]));
    return bitir(pdf, 'Risk Analizi - ' + plaka);
  }

  // Yıllık değerlendirme raporu satırları. oto: evrak bu uygulamada hazırlanıyorsa tarihi evrak tarihinden gelir
  const TIBBI = 'Tüm Çalışanlar için gerçekleştirilmiş olup olumsuz sonuca rastlanmamıştır.';
  const CALISMA = [
    { n:1, ad:'Risk değerlendirmesi', oto:'bRisk', y:() => 'Risk Değerlendirme Ekibi', s:'Risk Değerlendirmesi yıl içerisinde değişen şartlara göre güncel tutulmuştur.' },
    { n:2, ad:'Acil eylem planı', oto:'bPlan', y:() => 'Acil Durum Ekibi', s:'Acil Eylem Planı yıl içerisinde değişen şartlara göre güncel tutulmuştur.' },
    { n:3, ad:'İşe giriş muayeneleri', t:'Her Yeni Girişte', y:f => (f.hekim ? f.hekim + '\n' : '') + '(İşyeri Hekimi)', s:'Her yeni girişte çalışanın yapacağı işe uygun olarak laboratuvar tetkikleri yapılmakta ve ardından fiziki muayene gerçekleştirilmektedir.' },
    ...[[4, 'Periyodik muayeneler'], [5, 'Radyolojik analizler'], [6, 'Biyolojik analizler'], [7, 'Toksikolojik analizler'], [8, 'Fizyolojik testler'], [9, 'Psikolojik testler']].map(([n, ad]) => ({ n, ad, y:() => 'Anatolia OSGB', s:TIBBI })),
    { n:10, ad:'Eğitim çalışmaları', oto:'bSert', y:f => 'SERHAT CAN TUTAK\n(İş Güvenliği Uzmanı)' + (f.hekim ? '\n' + f.hekim + '\n(İşyeri Hekimi)' : ''), s:'İş Sağlığı ve Güvenliği Eğitimleri tüm personele verilmiştir. Yaptıkları işler ile ilgili tehlikeler ve riskler anlatılmıştır.' },
    { n:12, ad:'Ortam ölçümleri', y:() => '', s:'' },
    { n:13, ad:'Acil durum tatbikatı', y:() => 'SERHAT CAN TUTAK\n(İş Güvenliği Uzmanı)', s:'Acil Durum Tahliye Tatbikatı, Arama Kurtarma Tatbikatı ve Yangın Eğitimi gerçekleştirilmiştir.' },
    ...[[14, 'Basınçlı kapların periyodik muayeneleri'], [15, 'Kaldırma ve iletme ekipmanları muayenesi'], [16, 'Elektrik iç tesisat muayenesi'], [17, 'Topraklama ölçümleri'], [18, 'Yangın tesisatı periyodik muayenesi']].map(([n, ad]) => ({ n, ad, y:() => '', s:'' }))
  ];
  // Satırın belgeye yazılacak hâli; yapılmayan çalışma null döner ve boş kalır
  function calisma(f, c) {
    const k = (f.calisma || {})[c.n] || {};
    if (!(k.v == null ? !!(c.oto && f[c.oto]) : k.v)) return null;
    const oto = c.oto && f[c.oto] && f.tarih && f.tarih.slice(0, 4) === String(f.yil) ? tr(f.tarih) : '';
    return { t:k.t || c.t || oto, y:k.y || c.y(f), s:k.s || c.s };
  }
  async function rapor(dosya, f) {
    const { pdf, yn, kl } = await ac('rapor_t.pdf', dosya, 'Carlito'), a = dosya.alanlar.rapor;
    const kutu = (s, t, [x0, x1], my, h, ort) => {
      if (!t) return; let b = 9, m;
      for (; ; b -= .25) { m = sar(t, yn, b, x1 - x0 - 8); if (m.length * b * 1.2 <= h - 4 || b < 4) break; }
      const p = kalem(pdf.getPage(s));
      m.forEach((r, i) => { const y = my + (i - (m.length - 1) / 2) * b * 1.2 + b * .32; ort ? p.orta(r, (x0 + x1) / 2, y, yn, b) : p.yaz(r, x0 + 4, y, yn, b); });
    };
    [f.yil, f.unvan, f.sgk, f.adres, f.tel, f.eposta, [f.nace, f.faaliyet].filter(Boolean).join(' – ')]
      .forEach((t, i) => kutu(0, t, [a.x - 4, a.x + a.gen], a.ust[i], 20));
    [f.erkek, f.kadin, f.genc, f.toplam].forEach((t, i) => kalem(pdf.getPage(0)).sigdir(t, a.isci[i][0], a.isciY, yn, 9, a.isci[i][1] - a.isci[i][0]));
    const tekrar = { 1:SURE[f.tehlike], 2:SURE[f.tehlike], 4:{ 'Az Tehlikeli':5, 'Tehlikeli':3, 'Çok Tehlikeli':1 }[f.tehlike], 10:{ 'Az Tehlikeli':3, 'Tehlikeli':2, 'Çok Tehlikeli':1 }[f.tehlike] };
    for (const c of CALISMA) {
      const [s, my, h] = a.satir[c.n], v = calisma(f, c);
      if (tekrar[c.n]) kutu(s, `1/${tekrar[c.n]} Yıl`, a.sut.k, my, h, true);
      if (!v) continue;
      kutu(s, v.t, a.sut.t, my, h, true); kutu(s, v.y, a.sut.y, my, h, true); kutu(s, v.s, a.sut.s, my, h);
    }
    hekim(f).forEach((t, i) => kalem(pdf.getPage(3)).orta(t, a.hekim[0], a.hekim[1] + i * 11, yn, 9));
    return bitir(pdf, `Yıllık Değerlendirme Raporu ${f.yil} - ${f.unvan}`);
  }

  // WhatsApp'tan yapıştırılan metni "ad - plaka" kayıtlarına ayırır
  const PLAKA = /(^|[^0-9A-ZÇĞİÖŞÜ])(0[1-9]|[1-7]\d|8[01])[\s.\-]*([A-ZÇĞİÖŞÜ]{1,3})[\s.\-]*(\d{2,5})(?![0-9A-ZÇĞİÖŞÜ])/;
  // T.C. kimlik (11 hane) ve vergi numarası (10 hane) kontrol basamağı: yanlış okunan rakamı yakalar
  function noGecerli(v) {
    const d = String(v).split('').map(Number);
    if (!/^\d+$/.test(v)) return false;
    if (d.length === 11) {
      const tek = d[0] + d[2] + d[4] + d[6] + d[8], cift = d[1] + d[3] + d[5] + d[7];
      return d[0] !== 0 && ((tek * 7 - cift) % 10 + 10) % 10 === d[9] && d.slice(0, 10).reduce((a, b) => a + b) % 10 === d[10];
    }
    if (d.length !== 10) return false;
    let t = 0;
    for (let i = 0; i < 9; i++) { const a = (d[i] + 9 - i) % 10, b = (a * 2 ** (9 - i)) % 9; t += a && !b ? 9 : b; }
    return (10 - t % 10) % 10 === d[9];
  }
  const buyuk = s => String(s || '').toLocaleUpperCase('tr').replace(/\s+/g, ' ').trim();
  const plakaDuzelt = s => { const m = buyuk(s).match(PLAKA); return m ? `${m[2]} ${m[3]} ${m[4]}` : buyuk(s); };
  function ayikla(metin) {
    const out = [];
    for (let l of metin.split(/\r?\n/)) {
      l = l.replace(/[\u200e\u200f\u202a-\u202e]/g, '').replace(/^\s*\[\d[^\]]*\]\s*[^:]{1,40}:\s?/, '').replace(/^\s*\d{1,2}[./]\d{1,2}[./]\d{2,4},?\s+\d{1,2}[:.]\d{2}\s*-\s*[^:]{1,40}:\s?/, '');
      l = buyuk(l); const pl = [];
      let m; while ((m = l.match(PLAKA))) { pl.push(`${m[2]} ${m[3]} ${m[4]}`); l = l.replace(m[0], m[1] + ' '); }
      const ad = l.replace(/(PLAKASI|PLAKA|ŞOFÖR|SÜRÜCÜ|PERSONEL|ADI SOYADI|AD SOYAD|İSİM SOYİSİM|İSİM|TELEFON|TEL|TC|T\.C\.)(\s*NO)?\s*(?=[:=\-\s]|$)/g, ' ').replace(/[^A-ZÇĞİÖŞÜÂÎÛ.'\s]/g, ' ').replace(/(^|\s)[.']+(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim();
      if (ad.length > 2) { const bos = out[out.length - 1]; if (bos && !bos.ad && !pl.length) bos.ad = ad; else (pl.length ? pl : ['']).forEach(q => out.push({ ad, plaka: q })); }
      else for (const q of pl) { const son = out[out.length - 1]; if (son && son.ad && !son.plaka) son.plaka = q; else out.push({ ad: '', plaka: q }); }
    }
    return out;
  }
  return { noGecerli, sertifika, acilDurum, risk, rapor, calisma, CALISMA, ayikla, plakaDuzelt, buyuk, tr, yilEkle, SURE, PLAKA };
})();
if (typeof module !== 'undefined') module.exports = Belge;
