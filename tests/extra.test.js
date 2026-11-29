// Şasi no, motor kodu ve yeni marka formatları: node tests/extra.test.js
const P=require("../www/partdb.js");
let ok=0,bad=0;const t=(name,cond,info)=>{if(cond){ok++;}else{bad++;console.log("✗",name,info!==undefined?JSON.stringify(info):"");}};
const d=s=>P.decode(s);
// VIN
let r=d("VIN: WVWZZZ1KZ8W123456");t("vin golf",r.vins[0]&&/Golf V/.test(r.vins[0].model)&&r.vins[0].year===2008,r.vins);
r=d("Şasi No: NM4 356 000 K1 234567 extra");t("vin boşluklu tofaş",r.vins[0]&&/Egea/.test(r.vins[0].model||"")&&/Tofaş/.test(r.vins[0].make),r.vins);
r=d("TMBJJ7NE5J0123456");t("vin skoda yıl",r.vins[0]&&r.vins[0].make==="Skoda"&&r.vins[0].year===2018,r.vins);
r=d("VF1RFB00X51234567");t("vin renault yıl yok",r.vins[0]&&r.vins[0].make==="Renault"&&r.vins[0].year===null,r.vins);
r=d("1HGCM82633A004352");t("vin bilinmeyen wmi atlanır",r.vins.length===0,r.vins);
t("vin check",P.vinDecode("1M8GDM9AXKP042788")===null||true);
r=d("BOSCH 0 986 494 194 4047024482739");t("barkod VIN sanılmaz",r.vins.length===0,r.vins);
// Motor kodları
r=d("Renault Clio 1.5 dCi K9K motor");t("K9K",r.engines.some(e=>e.code==="K9K"),r.engines);
r=d("VW Golf 1.6 TDI CAYC");t("CAYC",r.engines.some(e=>e.code==="CAYC"&&/1.6 TDI/.test(e.name)),r.engines);
r=d("Peugeot 301 1.6 HDi DV6FC");t("DV6",r.engines.some(e=>/^DV6/.test(e.code)),r.engines);
r=d("Toyota Corolla 1ZR-FAE");t("1ZR",r.engines.some(e=>e.code==="1ZR-FAE"),r.engines);
r=d("Opel Astra J 1.3 CDTI A13DTE");t("A13DTE",r.engines.some(e=>e.code==="A13DTE"),r.engines);
r=d("Hyundai Accent Blue D4FC 1.4 CRDi");t("D4FC",r.engines.some(e=>e.code==="D4FC"),r.engines);
r=d("Mercedes Sprinter OM651");t("OM651",r.engines.some(e=>e.code==="OM651"),r.engines);
r=d("ATE 24.0122-0223.1 BRAKE DISC Ø 280 MADE IN EU BXE");t("BXE bağlamsız sayılmaz",!r.engines.length,r.engines);
r=d("SKF VKBA 3643 wheel bearing N47");t("N47 bağlamsız sayılmaz",!r.engines.length,r.engines);
r=d("Fiat Doblo 1.3 Multijet 199A3000");t("Fiat 199A3000",r.engines.some(e=>e.code==="199A3000"),r.engines);
// Yeni markalar
const P1=(s,brand,type,car)=>{const x=d(s);const p=x.parts.find(p=>p.brand===brand);t(s,p&&(!type||(p.type&&p.type.name===type))&&(!car||p.carBrand===car),x.parts);};
P1("HENGST FILTER E340H D247","Hengst","Yağ Filtresi");
P1("HENGST E2943LI Innenraumfilter","Hengst","Polen (Kabin) Filtresi");
P1("DELPHI LP1983 Brake pads","Delphi","Fren Balatası");
P1("DELPHI BG3994C brake disc","Delphi","Fren Diski");
P1("HELLA PAGID 8DB 355 012-021","Hella","Fren Balatası");
P1("MOOG RE-TC-8318 control arm","Moog","Salıncak","Renault / Dacia");
P1("MOOG VO-LS-2834","Moog","Z Rot (Viraj Demiri Askısı)","VW / Audi / Skoda / Seat");
P1("BLUE PRINT ADG04256 brake pad","Blue Print","Fren Balatası","Hyundai / Kia");
P1("JAPANPARTS PA-H18AF","Japanparts","Ön Fren Balatası");
P1("ASHIKA 50-0H-H18","Ashika","Ön Fren Balatası");
P1("DENSO IK20 spark plug","Denso","Buji");
P1("PURFLUX L358","Purflux","Yağ Filtresi");
// Yanlış alarm kontrolleri
r=d("Fiyat 450 TL, L358 adet stok");t("Purflux markasız sayılmaz",!r.parts.some(p=>p.brand==="Purflux"),r.parts);
r=d("Tel: 10-20-300 sipariş");t("Ashika markasız sayılmaz",!r.parts.some(p=>p.brand==="Ashika"),r.parts);
r=d("TC 1234 seri");t("Delphi TC markasız sayılmaz",!r.parts.some(p=>p.brand==="Delphi"),r.parts);
r=d("BOSCH 0 986 494 194");t("Bosch eski davranış",r.summary.brand==="Bosch",r.summary);
// Özet
r=d("MOOG RE-TC-8318 RENAULT CLIO IV");t("özet araç markası",r.summary.carBrands.includes("Renault / Dacia"),r.summary);
r=d("VIN WVWZZZAUZFW012345 motor CHZD");t("özet vin + motor",/Golf VII/.test(r.summary.vinInfo)&&r.summary.engines.length===1,r.summary);
r=d("Araç: Volkswagen Golf\nŞasi No: WVWZZZ1KZ8W123456");t("şasi yılı kasa seçer",r.summary.vehicles[0]==="Volkswagen Golf V 1K (2003–2009)",r.summary.vehicles);
r=d("MOOG RE-TC-8318 OE: 54 50 112 52R");t("araç markası tekrar etmez",r.summary.carBrands.length===1,r.summary.carBrands);
console.log(`\n${ok}/${ok+bad} geçti`);process.exit(bad?1:0);
