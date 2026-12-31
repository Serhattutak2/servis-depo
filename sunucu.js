// Sunucuyla konuşan tek dosya. Anahtar herkese açık türdendir; yetkiyi girişte verilen oturum sağlar.
const Sunucu = (() => {
  const ADRES = 'https://foyqxrqqahaunulssmcp.supabase.co/rest/v1/rpc/isg_islem', ACIK = 'sb_publishable_r_68R0G3vFTpTXUSBoNUvQ_z18_FxMK';
  let jeton = ''; try { jeton = localStorage.getItem('isg-oturum') || ''; } catch {}
  const sakla = j => { jeton = j; try { j ? localStorage.setItem('isg-oturum', j) : localStorage.removeItem('isg-oturum'); } catch {} };
  async function cagir(p) {
    const r = await fetch(ADRES, { method:'POST', headers:{ apikey:ACIK, 'content-type':'application/json' }, body:JSON.stringify({ p:{ jeton, ...p } }) });
    if (!r.ok) throw Error('sunucu ' + r.status);
    const v = await r.json();
    if (v.hata) { if (v.hata === 'oturum') { sakla(''); dispatchEvent(new Event('oturum-bitti')); } throw Object.assign(Error(v.hata), { code:v.hata }); }
    return v;
  }
  const gir = async p => sakla((await cagir(p)).jeton);
  let anahtar = '';
  // Kaşeli şablonlar depoda şifreli durur, anahtarı sunucu yalnızca giriş yapana verir
  async function paket() {
    const r = await fetch('paket.bin'); if (!r.ok) throw Error('paket');
    const v = new Uint8Array(await r.arrayBuffer()), h = Uint8Array.from(anahtar.match(/../g), x => parseInt(x, 16));
    const k = await crypto.subtle.importKey('raw', h, 'AES-GCM', false, ['decrypt']);
    const z = await JSZip.loadAsync(await crypto.subtle.decrypt({ name:'AES-GCM', iv:v.slice(0, 12) }, k, v.slice(12))), o = {};
    for (const n of Object.keys(z.files)) o[n] = await z.file(n).async(n.endsWith('.json') ? 'string' : 'arraybuffer');
    o.alanlar = JSON.parse(o['alanlar.json']); return o;
  }
  return {
    girisli:() => !!jeton,
    giris:sifre => gir({ islem:'giris', sifre }), kur:(kod, sifre) => gir({ islem:'kur', kod, sifre }),
    cikis:async () => { try { await cagir({ islem:'cikis' }); } finally { sakla(''); } },
    veri:async () => { const v = await cagir({ islem:'veri' }); anahtar = v.anahtar; return v; },
    yaz:(tablo, id, veri) => cagir({ islem:'yaz', tablo, id, veri }), sil:(tablo, id) => cagir({ islem:'sil', tablo, id }), paket
  };
})();
