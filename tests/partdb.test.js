// Parça numarası motoru testleri: node tests/partdb.test.js
const P=require("../www/partdb.js");
const cases=[
 {box:"BOSCH\nBrake Pad Set, disc brake\n0 986 494 194\nBP1104\nEAN 4047024482739",name:"Fren Balatası",brand:"Bosch",part:"0 986 494 194",ean:"4047024482739",country:"Almanya"},
 {box:"BOSCH Brake Disc 0 986 479 747  4047024887169 Made in Turkey",name:"Fren Diski",brand:"Bosch",ean:"4047024887169"},
 {box:"BOSCH 0 986 494 l94",name:"Fren Balatası",part:"0 986 494 194"},
 {box:"SKF\nWheel bearing kit\nVKBA 2424\n7316574767212",name:"Teker Rulmanı Seti",brand:"SKF",part:"VKBA 2424",ean:"7316574767212"},
 {box:"SKF VKMC 01121-1 Timing belt kit with water pump",name:"Triger Seti + Devirdaim",brand:"SKF"},
 {box:"MANN-FILTER\nW 712/75\nÖlfilter Oil filter",name:"Yağ Filtresi",brand:"Mann-Filter",part:"W 712/75"},
 {box:"MANN FILTER CUK 2939 Innenraumfilter",name:"Polen Filtresi (Karbonlu)",brand:"Mann-Filter"},
 {box:"MAHLE OX 188D",name:"Yağ Filtresi",brand:"Mahle"},
 {box:"TRW GDB1583 Brake pads",name:"Fren Balatası",brand:"TRW",part:"GDB1583"},
 {box:"TRW JTE1035 Tie rod end",name:"Rot Başı",brand:"TRW"},
 {box:"Brembo P 85 020",name:"Fren Balatası",brand:"Brembo"},
 {box:"ATE 13.0460-2708.2",name:"Fren Balatası",brand:"ATE"},
 {box:"INA 530 0197 10",name:"Triger Seti",brand:"INA"},
 {box:"OE: 402100005R RENAULT FLUENCE MEGANE III",oeBrand:"Renault / Dacia / Nissan",oeType:"Teker Rulmanı Seti",veh:["Renault Fluence","Renault Megane"]},
 {box:"OE 77 01 207 339",oeBrand:"Renault / Dacia"},
 {box:"1K0 698 151",oeBrand:"VW / Audi / Skoda / Seat",oeType:"Fren Balatası",model:/Golf/},
 {box:"074 115 562",oeBrand:"VW / Audi / Skoda / Seat",oeType:"Yağ Filtresi"},
 {box:"5Q0 615 301 F",oeBrand:"VW / Audi / Skoda / Seat",oeType:"Fren Diski",model:/MQB/},
 {box:"A 000 420 18 20",oeBrand:"Mercedes-Benz",oeType:"Fren Balatası"},
 {box:"34 11 6 794 300",oeBrand:"BMW / Mini",oeType:"Ön Fren Balatası"},
 {box:"58101-1RA00",oeBrand:"Hyundai / Kia",oeType:"Ön Fren Balatası"},
 {box:"04465-02220",oeBrand:"Toyota / Lexus",oeType:"Ön Fren Balatası"},
 {box:"90915-YZZE1",oeBrand:"Toyota / Lexus",oeType:"Yağ Filtresi"},
 {box:"4254.C4",oeBrand:"Peugeot / Citroën / DS / Opel (PSA)",oeType:"Ön Fren Balatası"},
 {box:"1109.CK",oeBrand:"Peugeot / Citroën / DS / Opel (PSA)",oeType:"Yağ Filtresi"},
 {box:"BV61-2K021-AA",oeBrand:"Ford",oeType:"Ön Fren Balatası"},
 {box:"15208-65F0E",oeBrand:"Nissan / Renault",oeType:"Yağ Filtresi"},
 {box:"GATES 6PK1200 Micro-V",name:"V Kayışı (Kanallı Kayış)",uni:"6PK1200"},
 {box:"205/55 R16 91V",name:"Lastik",uni:"205/55 R16 91V"},
 {box:"OSRAM H7 12V 55W",name:"Ampul",uni:"H7"},
 {box:"VARTA Blue Dynamic 560 409 054 60Ah",name:"Akü",uni:"560 409 054"},
 {box:"Castrol EDGE 5W-30 ACEA C3",name:"Motor Yağı",uni:"5W-30"},
 {box:"for RENAULT LUENCE 1.5 dCi 2010",veh:["Renault Fluence"]},
 {box:"FORD FOCUS II 2004-2011, C-MAX",veh:["Ford Focus","Ford C-Max"]},
 {box:"PEUGEOT 2008 1.2 PureTech",veh:["Peugeot 2008"]},
 {box:"MEGANE III 2008 hatchback 2008-2016",veh:["Renault Megane"]},
 {box:"Barcode 4047O24482739",ean:"4047024482739"},
 {box:"4047021482739",ean:"4047024482739",fixed:true},
 {box:"VARTA Blue Dynamic 560 409 054 60Ah",noVeh:true},
 {box:"Castrol EDGE 5W-30 ACEA C3",noVeh:true},
 {box:"FEBI 22346 Brake disc",name:"Fren Diski",brand:"Febi Bilstein",part:"22346"},
 {box:"Made in Germany 2019 Lot 12345678 Qty 2",none:true},
 {box:"RENAULT CLIO 4 1.5 dCi 2015",veh:["Renault Clio"],gen:"IV BH"},
 {box:"FORD FOCUS 1.6 TDCi 2006",veh:["Ford Focus"],gen:"II DA3/DB3"},
 {box:"Renault Fluence 1.6",veh:["Renault Fluence"],gen:"L30"},
 {box:"TRW Brake pad set front axle GDB1583",name:"Ön Fren Balatası"},
 {box:"SKF VKBA 6596 Radlagersatz",name:"Teker Rulmanı Seti",brand:"SKF"},
 {box:"BOSCH 0 986 494 l94 4O47024482739",part:"0 986 494 194",ean:"4047024482739"},
 {box:"Ürün kodu 12345 adet 2",none:true},
];
let ok=0,bad=0;
for(const c of cases){
  const r=P.decode(c.box),s=r.summary,errs=[];
  if(c.name&&s.name!==c.name)errs.push(`ad: ${s.name} ≠ ${c.name}`);
  if(c.brand&&s.brand!==c.brand)errs.push(`marka: ${s.brand} ≠ ${c.brand}`);
  if(c.part&&s.partNo!==c.part)errs.push(`parça no: ${s.partNo} ≠ ${c.part}`);
  if(c.ean&&!(r.eans[0]&&r.eans[0].code===c.ean))errs.push(`ean: ${r.eans.map(e=>e.code)} ≠ ${c.ean}`);
  if(c.fixed&&!(r.eans[0]&&r.eans[0].fixed))errs.push("ean düzeltilmedi");
  if(c.country&&!(r.eans[0]&&r.eans[0].country===c.country))errs.push(`ülke: ${r.eans[0]&&r.eans[0].country}`);
  if(c.oeBrand&&!r.oes.some(o=>o.carBrand===c.oeBrand))errs.push(`oe marka: ${JSON.stringify(r.oes.map(o=>o.carBrand))} ≠ ${c.oeBrand}`);
  if(c.oeType&&!r.oes.some(o=>o.type&&o.type.name===c.oeType))errs.push(`oe tür: ${JSON.stringify(r.oes.map(o=>o.type&&o.type.name))} ≠ ${c.oeType}`);
  if(c.model&&!r.oes.some(o=>c.model.test(o.model||"")))errs.push(`model: ${JSON.stringify(r.oes.map(o=>o.model))}`);
  if(c.uni&&!r.universal.some(u=>u.code===c.uni))errs.push(`evrensel: ${JSON.stringify(r.universal.map(u=>u.code))} ≠ ${c.uni}`);
  if(c.veh)for(const v of c.veh)if(!r.vehicles.some(x=>`${x.make} ${x.model}`===v))errs.push(`araç yok: ${v} (bulunan ${JSON.stringify(r.vehicles.map(x=>x.make+" "+x.model+" "+x.gen))})`);
  if(c.noVeh&&r.vehicles.length)errs.push(`yanlış araç: ${JSON.stringify(r.vehicles.map(x=>x.make+" "+x.model))}`);
  if(c.gen&&!r.vehicles.some(x=>x.gen===c.gen))errs.push(`kasa: ${JSON.stringify(r.vehicles.map(x=>x.gen))} ≠ ${c.gen}`);
  if(c.none&&(r.parts.length||r.oes.length||r.eans.length))errs.push(`yanlış alarm: ${JSON.stringify({p:r.parts.map(x=>x.brand+" "+x.code),o:r.oes.map(x=>x.carBrand+" "+x.code),e:r.eans.map(x=>x.code)})}`);
  if(errs.length){bad++;console.log("✗",JSON.stringify(c.box).slice(0,60),"\n   ",errs.join("\n    "));}else ok++;
}
console.log(`\n${ok}/${cases.length} geçti`);
process.exit(bad?1:0);
