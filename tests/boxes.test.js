// Gerçekçi, kalabalık kutu yazıları (OCR hatalı)
const P=require("../www/partdb.js");const key=x=>String(x).toUpperCase().replace(/[^A-Z0-9]/g,"");
const boxes=[
 {t:`BOSCH
Brake Pad Set / Bremsbelagsatz / Jeu de plaquettes / Fren balatası
0 986 494 l94  BP1104
E1 90R-011198/004
OE: 7701207339 / 41 06 000 QAD
RENAULT MEGANE II, SCENIC II
Made in Spain   Qty: 1 SET
4O47024482739`,name:/Fren Balatası/,brand:"Bosch",part:"0 986 494 194",ean:"4047024482739",veh:["Renault Megane","Renault Scenic"]},
 {t:`SKF
VKBA 6596
Wheel bearing kit / Radlagersatz / Kit de roulement de roue
RENAULT FLUENCE (L30_) MEGANE III (BZ0/1_) SCENIC III
OE: 40 21 000 05R
7316574434621
Made in Italy 2021/07`,name:/Teker Rulmanı/,brand:"SKF",part:"VKBA 6596",veh:["Renault Fluence","Renault Megane"]},
 {t:`MANN
FILTER
HU 716/2 x
Ölfilter - Oil filter - Filtre à huile
VW GOLF V 1.6 FSI  AUDI A3 8P
OE 03C 115 562
4011558929507`,name:/Yağ Filtresi/,brand:"Mann-Filter",part:/HU 716\/2/,oeType:"Yağ Filtresi",eanNot:"4071558929507"},
 {t:`TRW
Brake pads front axle
GDB1583
For: FORD FOCUS II, C-MAX, VOLVO S40
Replaces OE: 1360305
Batch 23-418  12 pcs`,name:"Ön Fren Balatası",brand:"TRW",veh:["Ford Focus","Ford C-Max","Volvo S40"],oeIs:[["1360305","Ford"]]},
 {t:`MAHLE
KNECHT
LX 1780/3
Luftfilter Air filter Hava filtresi
FIAT EGEA 1.3 MULTIJET 2016-
OE 51932323`,name:/Hava Filtresi/,brand:"Mahle",veh:["Fiat Egea"]},
 {t:`Hyundai Genuine Parts MOBIS
58101-1RA00
PAD KIT-FRONT DISC BRAKE
HYUNDAI ACCENT BLUE 2012`,oeBrand:"Hyundai / Kia",name:/Ön Fren Balatası/,veh:["Hyundai Accent"]},
 {t:`TOYOTA GENUINE PARTS
04465-02220
PAD KIT, DISC BRAKE, FRONT
COROLLA E15 2007-2013`,oeBrand:"Toyota / Lexus",name:"Ön Fren Balatası",veh:["Toyota Corolla"]},
 {t:`GATES
Micro-V
6PK1200
Made in Belgium
5414465123453`,name:/V Kayışı/,part:"6PK1200",notVeh:["Nissan Micra"]},
 {t:`ORIJINAL YEDEK PARCA
RENAULT
152089599R
YAG FILTRESI
DACIA DUSTER LOGAN SANDERO 1.5 DCI`,name:/Yağ Filtresi/,oeBrand:"Renault / Dacia / Nissan",veh:["Dacia Duster","Dacia Logan","Dacia Sandero"],notVeh:["Tofaş Doğan"]},
 {t:`MUTLU AKU
60 Ah 540 A
560 408 054
Made in Turkey 8690000000001`,name:"Akü",part:"560 408 054"},
 {t:`Teslim no 2024-05-12 Fatura 458812 Adet 4 Tutar 1250,00 TL`,empty:true},
 {t:`Febi Bilstein 22346 Bremsscheibe vorne Brake disc front VW Golf VII 5G`,name:"Ön Fren Diski",brand:"Febi Bilstein",veh:["Volkswagen Golf"]},
 {t:`SACHS 3000 951 089 Kupplungssatz Clutch kit FORD TRANSIT CONNECT 1.8 TDCi`,name:/Debriyaj/,brand:"Sachs",veh:["Ford Transit Connect"],notVeh:["Ford Transit"]},
 {t:`CONTITECH CT1028WP1 Zahnriemensatz mit Wasserpumpe FIAT DOBLO 1.3 D Multijet`,name:/Triger Seti \+ Devirdaim/,brand:"Contitech",veh:["Fiat Doblo"]},
 {t:`NGK SPARK PLUG BKR6E 2756 PEUGEOT 206 1.4`,name:"Buji",brand:"NGK",veh:["Peugeot 206"]},
];
let ok=0;
for(const b of boxes){
  const t0=Date.now(),r=P.decode(b.t),s=r.summary,ms=Date.now()-t0,e=[];
  const m=(v,x)=>x instanceof RegExp?x.test(v||""):v===x;
  if(b.name&&!m(s.name,b.name))e.push("ad="+s.name);
  if(b.brand&&s.brand!==b.brand)e.push("marka="+s.brand);
  if(b.part&&!m(s.partNo,b.part))e.push("no="+s.partNo);
  if(b.ean&&s.ean!==b.ean)e.push("ean="+s.ean);
  if(b.oeBrand&&!s.carBrands.includes(b.oeBrand))e.push("oe="+s.carBrands);
  if(b.oeType&&!r.oes.some(o=>o.type&&o.type.name===b.oeType))e.push("oetür="+r.oes.map(o=>o.type&&o.type.name));
  if(b.veh)for(const v of b.veh)if(!r.vehicles.some(x=>`${x.make} ${x.model}`===v))e.push("araç yok "+v);
  if(b.empty&&(r.parts.length||r.oes.length||r.eans.length||s.name))e.push("boş olmalıydı: "+JSON.stringify(s));
  if(ms>200)e.push("yavaş "+ms+"ms");
  if(b.notVeh)for(const v of b.notVeh)if(r.vehicles.some(x=>`${x.make} ${x.model}`===v))e.push("yanlış araç "+v);
  if(b.oeIs)for(const [code,br] of b.oeIs){const o=r.oes.find(x=>key(x.code)===key(code));if(!o||o.carBrand!==br)e.push(`OE ${code} → ${o&&o.carBrand} ≠ ${br}`);}
  if(b.eanNot&&r.eans.some(x=>x.code===b.eanNot))e.push("yanlış barkod düzeltmesi "+b.eanNot);
  console.log(e.length?"✗":"✓",b.t.split("\n")[0].slice(0,40).padEnd(40)," →",[s.name,s.brand,s.partNo,s.ean,s.oe.join("/"),s.vehicles.join(", ")].filter(Boolean).join(" · ").slice(0,150),e.length?"\n     HATA: "+e.join(" | "):"");
  if(!e.length)ok++;
}
console.log(`\n${ok}/${boxes.length} kutu doğru`);
