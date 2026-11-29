/* Servis Depo — parça numarası motoru (internetsiz)
   Kutudaki numaraları bulur ve çözer:
   - EAN/GTIN barkod (uluslararası ürün numarası): kontrol hanesi, kayıt ülkesi, marka
   - Yan sanayi marka numaraları: Bosch, SKF, TRW, Mann, Mahle, Brembo, ATE, INA, Gates… → marka + parça türü
   - Orijinal (OE) numaralar: VW/Audi/Skoda/Seat, Mercedes, BMW, Renault/Dacia/Nissan, Hyundai/Kia, Toyota, Honda, Ford, PSA, Fiat, Opel… → araç markası + parça grubu
   - Evrensel kodlar: kanallı kayış (6PK1200), lastik ölçüsü, ampul, akü (ETN), yağ viskozitesi, fren hidroliği
   - Araç adları: bozuk okunanları düzeltir (Luence → Fluence), kasa kodu ve yıllarıyla verir */
(function(root){
"use strict";
const T={ // parça türleri: [Türkçe ad, kategori]
  pad:["Fren Balatası","Fren"],padF:["Ön Fren Balatası","Fren"],padR:["Arka Fren Balatası","Fren"],
  disc:["Fren Diski","Fren"],discF:["Ön Fren Diski","Fren"],discR:["Arka Fren Diski","Fren"],
  shoe:["Fren Pabucu (Kampana Balata)","Fren"],hose:["Fren Hortumu","Fren"],caliper:["Fren Kaliperi","Fren"],wcyl:["Fren Silindiri","Fren"],
  oil:["Yağ Filtresi","Filtre"],air:["Hava Filtresi","Filtre"],cabin:["Polen (Kabin) Filtresi","Filtre"],cabinC:["Polen Filtresi (Karbonlu)","Filtre"],fuel:["Yakıt Filtresi","Filtre"],
  plug:["Buji","Ateşleme & Elektrik"],glow:["Kızdırma Bujisi","Ateşleme & Elektrik"],coil:["Ateşleme Bobini","Ateşleme & Elektrik"],lambda:["Oksijen (Lambda) Sensörü","Ateşleme & Elektrik"],
  battery:["Akü","Ateşleme & Elektrik"],bulb:["Ampul","Kaporta & Aydınlatma"],wiper:["Silecek","Kaporta & Aydınlatma"],
  injP:["Benzin Enjektörü","Motor"],injD:["Dizel Enjektör (Common Rail)","Motor"],fpump:["Yakıt Pompası","Motor"],
  timing:["Triger Kayışı","Motor"],timingKit:["Triger Seti","Motor"],timingKitWP:["Triger Seti + Devirdaim","Motor"],
  vbelt:["V Kayışı (Kanallı Kayış)","Motor"],vbeltKit:["V Kayışı Seti","Motor"],vbeltKitWP:["V Kayışı Seti + Devirdaim","Motor"],
  tensioner:["Gergi Rulmanı","Motor"],idler:["Avare Kasnak","Motor"],wpump:["Devirdaim Pompası","Soğutma"],thermo:["Termostat","Soğutma"],
  bearing:["Teker Rulmanı Seti","Süspansiyon & Direksiyon"],hubdisc:["Fren Diski + Teker Rulmanı","Fren"],
  shock:["Amortisör","Süspansiyon & Direksiyon"],mount:["Amortisör Takozu","Süspansiyon & Direksiyon"],spring:["Helezon Yay","Süspansiyon & Direksiyon"],
  arm:["Salıncak","Süspansiyon & Direksiyon"],balljoint:["Rotil","Süspansiyon & Direksiyon"],tierod:["Rot Başı","Süspansiyon & Direksiyon"],axial:["Rot Mili","Süspansiyon & Direksiyon"],
  stablink:["Z Rot (Viraj Demiri Askısı)","Süspansiyon & Direksiyon"],cv:["Aks Kafası","Debriyaj & Şanzıman"],boot:["Aks Körüğü","Debriyaj & Şanzıman"],
  clutch:["Debriyaj Seti","Debriyaj & Şanzıman"],clutchCSC:["Debriyaj Seti + Baskı Rulmanı (CSC)","Debriyaj & Şanzıman"],release:["Debriyaj Baskı Rulmanı","Debriyaj & Şanzıman"],flywheel:["Volan","Debriyaj & Şanzıman"],
  engoil:["Motor Yağı","Yağ & Sıvı"],brakefluid:["Fren Hidroliği","Yağ & Sıvı"],tire:["Lastik","Lastik & Jant"],
};
const ty=k=>k&&T[k]?{key:k,name:T[k][0],cat:T[k][1]}:null;

/* ---------- metin hazırlığı ---------- */
function up(s){return String(s||"").replace(/i̇/g,"i").toLocaleUpperCase("en").replace(/İ/g,"I").replace(/Ğ/g,"G").replace(/Ü/g,"U").replace(/Ş/g,"S").replace(/Ö/g,"O").replace(/Ç/g,"C");}
const key=s=>up(s).replace(/[^A-Z0-9]/g,"");
// Rakam ağırlıklı sözcüklerde OCR'ın karıştırdığı harfleri rakama çevir (O→0, I/l→1, S→5, B→8, Z→2, G→6)
function digitFix(tok){
  const d=(tok.match(/\d/g)||[]).length,a=(tok.match(/[A-Z]/g)||[]).length;
  if(d<4||a===0||a>2||d/(d+a)<0.7)return tok;
  return tok.replace(/O|Q|D/g,"0").replace(/[IL|]/g,"1").replace(/S/g,"5").replace(/B/g,"8").replace(/Z/g,"2").replace(/G/g,"6");
}
function prep(text){
  // OCR: rakamların arasındaki l, I, | → 1 ve O → 0 (ör. "0 986 494 l94", "4O47024")
  let r=String(text||"").replace(/(\d[ .\-]?)[lI|](?=[ .\-]?\d)/g,"$11").replace(/(\d[ .\-]?)[Oo](?=[ .\-]?\d)/g,"$10").replace(/(^|\s)[lI|](?=\d{2})/g,"$11").replace(/(\d)[Oo](?=\d)/g,"$10");
  let t=up(r).replace(/[‐‑‒–—]/g,"-").replace(/[“”„"]/g," ");
  t=t.split(/(\s+)/).map(w=>/\s/.test(w)?w:digitFix(w)).join("");
  return t;
}

/* ---------- EAN / GTIN ---------- */
function eanCheck(d){const s=d.split("").map(Number),n=s.length;let sum=0;for(let i=0;i<n-1;i++)sum+=s[i]*((n-1-i)%2===1?3:1);return (10-sum%10)%10===s[n-1];}
const CONF={"0":"86","1":"74","2":"7","3":"8","4":"1","5":"6","6":"58","7":"12","8":"360","9":"4"};
function eanFix(d){ // tek hane OCR hatasını kontrol hanesiyle düzelt
  if(eanCheck(d))return {code:d,fixed:false};
  const out=new Set();
  for(let i=0;i<d.length;i++)for(const c of (CONF[d[i]]||"")){const x=d.slice(0,i)+c+d.slice(i+1);if(eanCheck(x))out.add(x);}
  let c=[...out];const orig=eanBrand(d);
  if(orig)c=c.filter(x=>eanBrand(x)===orig); // marka önekini bozan düzeltme kabul edilmez
  return c.length===1?{code:c[0],fixed:true}:null;
}
const GS1=[[0,19,"ABD/Kanada"],[30,39,"ABD"],[60,139,"ABD/Kanada"],[300,379,"Fransa"],[380,380,"Bulgaristan"],[383,383,"Slovenya"],[385,385,"Hırvatistan"],[400,440,"Almanya"],[450,459,"Japonya"],[460,469,"Rusya"],[471,471,"Tayvan"],[489,489,"Hong Kong"],[490,499,"Japonya"],[500,509,"İngiltere"],[520,521,"Yunanistan"],[539,539,"İrlanda"],[540,549,"Belçika/Lüksemburg"],[560,560,"Portekiz"],[570,579,"Danimarka"],[590,590,"Polonya"],[594,594,"Romanya"],[599,599,"Macaristan"],[640,649,"Finlandiya"],[690,699,"Çin"],[700,709,"Norveç"],[729,729,"İsrail"],[730,739,"İsveç"],[750,750,"Meksika"],[760,769,"İsviçre"],[789,790,"Brezilya"],[800,839,"İtalya"],[840,849,"İspanya"],[858,858,"Slovakya"],[859,859,"Çekya"],[860,860,"Sırbistan"],[869,869,"Türkiye"],[870,879,"Hollanda"],[880,880,"Güney Kore"],[885,885,"Tayland"],[890,890,"Hindistan"],[893,893,"Vietnam"],[899,899,"Endonezya"],[900,919,"Avusturya"],[930,939,"Avustralya"],[955,955,"Malezya"]];
function gs1Country(c){const p=+c.slice(0,3);const r=GS1.find(([a,b])=>p>=a&&p<=b);return r?r[2]:null;}
const EAN_BRANDS=[["4047023","Bosch"],["4047024","Bosch"],["4047025","Bosch"],["4047026","Bosch"],["3165143","Bosch"],["4011558","Mann-Filter"],["3322937","TRW"],["3322938","TRW"],["4027816","Febi Bilstein"],["4054224","Febi Bilstein"],["4009026","Mahle"],["731657","SKF"],["0087295","NGK"],["3276420","Valeo"],["3276424","Valeo"],["4013872","Sachs"],["4030664","Lemförder"],["5414465","Gates"],["8020584","Brembo"],["4019722","Textar"],["4006633","ATE"],["4030776","Hengst"],["5904608","Filtron"],["4040074","Meyle"],["4044688","Swag"],["4008177","Castrol"],["4100420","Liqui Moly"],["3374650","Motul"],["4016987","Varta"],["4005108","Schaeffler (LuK/INA/FAG)"],["4250032","Vaico/Vemo"],["4046001","Vemo"]];
function eanBrand(c){c=String(c);if(c.length===12)c="0"+c;for(const [p,b] of EAN_BRANDS)if(c.startsWith(p))return b;return null;}

/* ---------- Yan sanayi marka numaraları ---------- */
// [marka, desen, tür(lar)] — desen tüm metinde aranır; tür bir fonksiyon da olabilir
const AFTER=[
  ["Bosch",/\b0\s?986\s?494\s?[0-9A-Z]{3}\b/,"pad"],["Bosch",/\b0\s?986\s?42[0-9]\s?[0-9A-Z]{3}\b/,"pad"],["Bosch",/\b0\s?986\s?47[89]\s?[0-9A-Z]{3}\b/,"disc"],
  ["Bosch",/\b0\s?986\s?487\s?\d{3}\b/,"shoe"],["Bosch",/\b0\s?986\s?452\s?\d{3}\b/,"oil"],["Bosch",/\b0\s?451\s?10[0-9]\s?\d{3}\b/,"oil"],["Bosch",/\bF\s?026\s?407\s?\d{3}\b/,"oil"],
  ["Bosch",/\bF\s?026\s?40[01]\s?\d{3}\b/,"air"],["Bosch",/\b1\s?457\s?433\s?\d{3}\b/,"air"],["Bosch",/\b1\s?987\s?429\s?\d{3}\b/,"air"],
  ["Bosch",/\b1\s?987\s?43[1-5]\s?\d{3}\b/,"cabin"],["Bosch",/\b0\s?986\s?628\s?\d{3}\b/,"cabin"],["Bosch",/\bF\s?026\s?402\s?\d{3}\b/,"fuel"],["Bosch",/\b0\s?450\s?9\d{2}\s?\d{3}\b/,"fuel"],["Bosch",/\b0\s?986\s?450\s?\d{3}\b/,"fuel"],
  ["Bosch",/\b0\s?242\s?\d{3}\s?\d{3}\b/,"plug"],["Bosch",/\b0\s?250\s?\d{3}\s?\d{3}\b/,"glow"],["Bosch",/\b0\s?221\s?\d{3}\s?\d{3}\b/,"coil"],["Bosch",/\b0\s?986\s?221\s?\d{3}\b/,"coil"],
  ["Bosch",/\b0\s?258\s?\d{3}\s?\d{3}\b/,"lambda"],["Bosch",/\b3\s?397\s?\d{3}\s?\d{3}\b/,"wiper"],["Bosch",/\b0\s?445\s?\d{3}\s?\d{3}\b/,"injD"],["Bosch",/\b0\s?280\s?\d{3}\s?\d{3}\b/,"injP"],
  ["Bosch",/\b0\s?580\s?\d{3}\s?\d{3}\b/,"fpump"],["Bosch",/\b0\s?092\s?S\d{2}\s?\d{3}\b/,"battery"],["Bosch",/\b1\s?987\s?94[89]\s?\d{3}\b/,"timingKit"],
  ["Mann-Filter",/\bHU\s?\d{3,4}(?:\/\d{1,2})?\s?[A-Z]{0,2}\b/,"oil"],["Mann-Filter",/\bW\s?\d{3,4}(?:\/\d{1,2})?\b/,"oil"],["Mann-Filter",/\bCUK\s?\d{4}(?:[-\/]\d{1,2})?\b/,"cabinC"],
  ["Mann-Filter",/\bCU\s?\d{4}(?:[-\/]\d{1,2})?\b/,"cabin"],["Mann-Filter",/\bFP\s?\d{4}(?:[-\/]\d{1,2})?\b/,"cabin"],["Mann-Filter",/\bC\s?\d{4,5}(?:\/\d{1,2})?\b/,"air"],
  ["Mann-Filter",/\bWK\s?\d{3,4}(?:\/\d{1,2})?\s?[A-Z]?\b/,"fuel"],["Mann-Filter",/\bPU\s?\d{3,4}(?:\/\d{1,2})?\s?[A-Z]{0,2}\b/,"fuel"],
  ["Mahle",/\bOX\s?\d{2,4}(?:\/\d{1,2})?D?\b/,"oil"],["Mahle",/\bOC\s?\d{2,4}(?:\/\d{1,2})?\b/,"oil"],["Mahle",/\bLAK\s?\d{2,4}(?:\/S)?\b/,"cabinC"],["Mahle",/\bLA\s?\d{2,4}(?:\/S)?\b/,"cabin"],
  ["Mahle",/\bLX\s?\d{2,4}(?:\/\d{1,2})?\b/,"air"],["Mahle",/\bKL\s?\d{2,4}(?:\/\d{1,2})?D?\b/,"fuel"],["Mahle",/\bKX\s?\d{2,4}(?:\/\d{1,2})?D?\b/,"fuel"],
  ["Filtron",/\bOP\s?\d{3}(?:\/\d{1,2})?\b/,"oil"],["Filtron",/\bAP\s?\d{3}(?:\/\d{1,2})?\b/,"air"],["Filtron",/\bPP\s?\d{3,4}(?:\/\d{1,2})?\b/,"fuel"],["Filtron",/\bPE\s?\d{3,4}(?:\/\d{1,2})?\b/,"fuel"],
  ["TRW",/\bGDB\s?\d{3,4}[A-Z]?\b/,"pad"],["TRW",/\bDF\s?\d{4}[A-Z]?S?\b/,"disc"],["TRW",/\bGS\s?\d{4}\b/,"shoe"],["TRW",/\bJTE\s?\d{3,4}\b/,"tierod"],["TRW",/\bJBJ\s?\d{3,4}\b/,"balljoint"],
  ["TRW",/\bJTC\s?\d{3,4}\b/,"arm"],["TRW",/\bJTS\s?\d{3,4}\b/,"stablink"],["TRW",/\bJAR\s?\d{3,4}\b/,"axial"],["TRW",/\bPH[BD]\s?\d{3,4}\b/,"hose"],["TRW",/\bBH[TNW]\s?\d{3,4}\b/,"caliper"],
  ["SKF",/\bVKBA\s?\d{4}\b/,"bearing"],["SKF",/\bVKBD\s?\d{4}\b/,"hubdisc"],["SKF",/\bVKMC\s?0?\d{4,5}(?:-\d)?\b/,"timingKitWP"],["SKF",/\bVKMA\s?0?\d{4,5}(?:-\d)?\b/,"timingKit"],
  ["SKF",/\bVKMV\s?\d{1,2}PK\d{3,4}\b/,"vbelt"],["SKF",/\bVKPC\s?\d{4,5}\b/,"wpump"],["SKF",/\bVKM\s?\d{5}\b/,"tensioner"],["SKF",/\bVKDS\s?\d{6}\b/,"arm"],["SKF",/\bVKDY\s?\d{6}\b/,"tierod"],
  ["SKF",/\bVKJA\s?\d{4}\b/,"cv"],["SKF",/\bVKJP\s?\d{4}\b/,"boot"],["SKF",/\bVKDA\s?\d{5}\b/,"mount"],
  ["Brembo",/\bP\s?\d{2}\s?\d{3}[A-Z]?\b/,"pad"],["Brembo",/\b0[89]\.[A-Z0-9]{4}\.[0-9A-Z]{2}\b/,"disc"],
  ["ATE",/\b13\.04[67]\d-\d{4}\.\d\b/,"pad"],["ATE",/\b24\.01\d{2}-\d{4}\.\d\b/,"disc"],
  ["Ferodo",/\bFDB\s?\d{3,4}\b/,"pad"],["Ferodo",/\bDDF\s?\d{3,4}\b/,"disc"],["Ferodo",/\bFSB\s?\d{3}\b/,"shoe"],
  ["Textar",/\b92\d{6}\b/,"disc"],["Textar",/\b2\d{4}\s?\d{2}\s?\d\s?\d\b/,"pad"],
  ["INA",/\b530\s?0\d{3}\s?[13]0\b/,"timingKit"],["INA",/\b530\s?0\d{3}\s?3[0-9]\b/,"timingKitWP"],["INA",/\b531\s?0\d{3}\s?\d{2}\b/,"tensioner"],["INA",/\b532\s?0\d{3}\s?\d{2}\b/,"idler"],["INA",/\b529\s?0\d{3}\s?\d{2}\b/,"vbeltKit"],
  ["LuK",/\b6[0-4]\d\s?\d{4}\s?\d{2}\b/,"clutch"],["LuK",/\b415\s?0\d{3}\s?\d{2}\b/,"flywheel"],["LuK",/\b510\s?0\d{3}\s?\d{2}\b/,"release"],
  ["Sachs",/\b3000\s?9\d{2}\s?\d{3}\b/,"clutchCSC"],["Sachs",/\b3000\s?\d{3}\s?\d{3}\b/,"clutch"],["Sachs",/\b3151\s?\d{3}\s?\d{3}\b/,"release"],
  ["Valeo",/\b8[23]\d{4}\b/,"clutch"],
  ["Gates",/\bKP\d{5}(?:XS)?(?:-\d)?\b/,"timingKitWP"],["Gates",/\bK0?\d{5,6}(?:XS)?\b/,"timingKit"],["Gates",/\b5\d{3}XS\b/,"timing"],
  ["Contitech",/\bCT\s?\d{3,4}WP\d\b/,"timingKitWP"],["Contitech",/\bCT\s?\d{3,4}K\d\b/,"timingKit"],["Contitech",/\bCT\s?\d{3,4}\b/,"timing"],
  ["Dayco",/\bKTBWP\s?\d{3,4}\b/,"timingKitWP"],["Dayco",/\bKTB\s?\d{3,4}\b/,"timingKit"],
  ["NGK",/\b(?:BK|BP|BCP|ZF|LF|DCP|PF|IF|BKU|ILK|PLF|DIL|SILK)R?\d{1,2}[A-Z]{0,3}(?:-\d{1,2})?\b/,"plug"],["NGK",/\bOZA\d{3}-[A-Z0-9]{2,4}\b/,"lambda"],
  ["Monroe",/\b[GEVR]\d{4}\b/,"shock"],["Monroe",/\bMK\d{3}\b/,"mount"],
  ["KYB",/\b33[3-9]\d{3}\b/,"shock"],["KYB",/\b34[0-9]\d{3}\b/,"shock"],["KYB",/\bSM\d{4}\b/,"mount"],["KYB",/\bR[AHC]\d{4}\b/,"spring"],
  ["Hengst",/\bE\d{2,4}H(?:\s?D\d{2,3})?\b/,"oil"],["Hengst",/\bE\d{3,4}LI\b/,"cabin"],["Hengst",/\bE\d{3,4}LC\b/,"cabinC"],["Hengst",/\bE\d{3,4}L(?:\d{2})?\b/,"air"],["Hengst",/\bH\d{2,3}WK\d{0,2}\b/,"fuel"],["Hengst",/\bH\d{2,3}W\d{0,2}\b/,"oil"],
  ["Purflux",/\bL\d{3,4}\b/,"oil"],["Purflux",/\bAHC?\d{3}\b/,"cabin"],["Purflux",/\bA\d{4}\b/,"air"],["Purflux",/\bFCS\d{3}\b/,"fuel"],["Purflux",/\bC\d{3}\b/,"fuel"],
  ["Delphi",/\bLP\s?\d{3,4}\b/,"pad"],["Delphi",/\bBG\s?\d{3,4}C?\b/,"disc"],["Delphi",/\bTC\s?\d{3,4}\b/,"arm"],["Delphi",/\bTA\s?\d{3,4}\b/,"tierod"],
  ["Hella",/\b8DB\s?355\s?\d{3}[- ]?\d{3}\b/,"pad"],["Hella",/\b8DD\s?355\s?\d{3}[- ]?\d{3}\b/,"disc"],["Hella",/\b6NW\s?\d{3}\s?\d{3}[- ]?\d{3}\b/,"lambda"],
  ["Moog",/\b(VO|RE|FD|FI|OP|PE|CI|HY|KI|TO|NI|ME|BM|DE|MI|HO|MD|AL|LA|SK)-(TC|LS|BJ|ES|DS|AX|RK|SB)-\d{3,5}(?:-[A-Z]{1,2})?\b/,c=>{const m=c.match(/^(\w\w)-(\w\w)/);return {type:{TC:"arm",LS:"stablink",BJ:"balljoint",ES:"tierod",DS:"tierod",AX:"axial"}[m[2]]||null,carBrand:MOOG_MAKE[m[1]]};}],
  ["Blue Print",/\bAD[GTNHCMK]\d{5,6}\b/,c=>({type:{"021":"oil","022":"air","023":"fuel","025":"cabin","042":"pad","043":"disc"}[c.slice(3,6)]||null,carBrand:{G:"Hyundai / Kia",T:"Toyota",N:"Nissan",H:"Honda",C:"Mitsubishi",M:"Mazda",K:"Suzuki"}[c[2]]})],
  ["Japanparts",/\b(FAA|FO|FA|FC|PA|PP|DI|DP)-[A-Z0-9]{3,7}\b/,c=>({type:{FAA:"cabin",FO:"oil",FA:"air",FC:"fuel",PA:"padF",PP:"padR",DI:"discF",DP:"discR"}[c.split("-")[0]]})],
  ["Ashika",/\b(10|20|21|30|50|51|60|61)-[0-9A-Z]{2}-[0-9A-Z]{3,4}\b/,c=>({type:{"10":"oil","20":"air","21":"cabin","30":"fuel","50":"padF","51":"padR","60":"discF","61":"discR"}[c.slice(0,2)]})],
  ["Denso",/\b(?:IK|IKH|IXUH?|VK|XU|KJ|K)\d{2}[A-Z]{0,3}\b/,"plug"],["Denso",/\bDOX-\d{4}\b/,"lambda"],
  ["Lemförder",/\b\d{5}\s?0[1-3]\b/,null],["Febi Bilstein",/\b\d{5,6}\b/,null],["Meyle",/\b\d{3}\s?\d{3}\s?\d{4}(?:\/HD)?\b/,null],
];
const MOOG_MAKE={VO:"VW / Audi / Skoda / Seat",SK:"Skoda",RE:"Renault / Dacia",FD:"Ford",FI:"Fiat",AL:"Alfa Romeo",LA:"Lancia",OP:"Opel",PE:"Peugeot",CI:"Citroën",HY:"Hyundai",KI:"Kia",TO:"Toyota",NI:"Nissan",ME:"Mercedes-Benz",BM:"BMW",DE:"Chevrolet / Daewoo",MI:"Mitsubishi",HO:"Honda",MD:"Mazda"};
const BRAND_WORDS={"BOSCH":"Bosch","MANN":"Mann-Filter","MANN-FILTER":"Mann-Filter","MAHLE":"Mahle","KNECHT":"Mahle","FILTRON":"Filtron","TRW":"TRW","SKF":"SKF","BREMBO":"Brembo","ATE":"ATE","FERODO":"Ferodo","TEXTAR":"Textar","INA":"INA","LUK":"LuK","SACHS":"Sachs","VALEO":"Valeo","GATES":"Gates","CONTITECH":"Contitech","CONTINENTAL":"Contitech","DAYCO":"Dayco","NGK":"NGK","MONROE":"Monroe","KYB":"KYB","KAYABA":"KYB","LEMFORDER":"Lemförder","LEMFÖRDER":"Lemförder","FEBI":"Febi Bilstein","MEYLE":"Meyle","SWAG":"Swag","HENGST":"Hengst","PURFLUX":"Purflux","DELPHI":"Delphi","DENSO":"Denso","CHAMPION":"Champion","BERU":"Beru","HELLA":"Hella","OSRAM":"Osram","PHILIPS":"Philips","VARTA":"Varta","MUTLU":"Mutlu","INCI":"İnci","CASTROL":"Castrol","SHELL":"Shell","MOTUL":"Motul","MOBIL":"Mobil","OPET":"Opet","PETROL OFISI":"Petrol Ofisi","LIQUI MOLY":"Liqui Moly","TOTAL":"Total","ELF":"Elf","CORTECO":"Corteco","ELRING":"Elring","VICTOR REINZ":"Victor Reinz","MOOG":"Moog","SASIC":"Sasic","MAPCO":"Mapco","BLUE PRINT":"Blue Print","MAGNETI MARELLI":"Magneti Marelli","PIERBURG":"Pierburg","NISSENS":"Nissens","BEHR":"Behr","OPTIMAL":"Optimal","FRENOTEKS":"Frenoteks","EKU":"Eku","MOTORCRAFT":"Motorcraft (Ford)","MOPAR":"Mopar","MOBIS":"Mobis (Hyundai/Kia)","VAICO":"Vaico","VEMO":"Vemo","TOPRAN":"Topran","JAPANPARTS":"Japanparts","ASHIKA":"Ashika","HENGST":"Hengst","DELPHI":"Delphi","PURFLUX":"Purflux","DENSO":"Denso","DOLZ":"Dolz","METELLI":"Metelli","AJUSA":"Ajusa","FAG":"FAG","SNR":"SNR","KOYO":"Koyo","NTN":"NTN","TIMKEN":"Timken","AISIN":"Aisin","EXEDY":"Exedy"};
function brandsIn(U){const out=[];for(const [w,b] of Object.entries(BRAND_WORDS)){if(new RegExp("(^|[^A-Z])"+w.replace(/ /g,"\\s?")+"([^A-Z]|$)").test(U)&&!out.includes(b))out.push(b);}return out;}

const AMBIG=["Monroe","KYB","Valeo","Textar","LuK","Brembo","Purflux","Ashika","Hengst"];
/* ---------- Orijinal (OE) numaralar ---------- */
const VAG_MODEL={"1K0":"VW Golf V/VI, Jetta","1K1":"VW Golf V","5K0":"VW Golf VI","5G0":"VW Golf VII","5Q0":"VW Golf VII / Passat B8 / Octavia III / Leon III / Audi A3 8V (MQB)","6R0":"VW Polo 6R / Skoda Fabia II / Seat Ibiza 6J","6Q0":"VW Polo 9N / Skoda Fabia / Seat Ibiza 6L","2Q0":"VW Polo AW / T-Roc","1J0":"VW Golf IV / Bora","3C0":"VW Passat B6/B7","3G0":"VW Passat B8","1T0":"VW Touran","7H0":"VW Transporter T5","7E0":"VW Transporter T5/T6","2K0":"VW Caddy","2K5":"VW Caddy","5N0":"VW Tiguan","1Z0":"Skoda Octavia II","5E0":"Skoda Octavia III","8V0":"Audi A3 8V","8P0":"Audi A3 8P","8K0":"Audi A4 B8","8E0":"Audi A4 B6/B7","4F0":"Audi A6 C6","4G0":"Audi A6 C7","2H0":"VW Amarok","03L":"2.0 TDI / 1.6 TDI motor (CR)","04L":"1.6/2.0 TDI motor (EA288)","04E":"1.0/1.2/1.4 TSI motor (EA211)","03C":"1.4 TSI / 1.6 FSI motor","038":"1.9 TDI motor","045":"1.4 TDI motor","06A":"1.6/1.8/2.0 benzinli motor","06J":"2.0 TSI motor (EA888)","06H":"1.8/2.0 TSI motor","036":"1.4/1.6 benzinli motor","030":"1.0/1.4 benzinli motor","074":"2.5 TDI motor","059":"2.7/3.0 TDI motor","101":"VW grubu genel","N10":"VW grubu genel (cıvata/somun)","WHT":"VW grubu genel"};
const VAG_SG={"115":"oil","129":"air","819":"cabin","127":"fuel","698":"pad","615":"disc","609":"shoe","611":"caliper","905":"plug","407":"arm","498":"bearing","411":"stablink","423":"tierod","413":"shock","513":"shock","412":"mount","109":"timingKit","198":"timingKitWP","121":"wpump","260":"vbelt","903":"vbelt","145":"vbelt","407":"arm","501":"arm","505":"arm","598":"bearing"};
const VAG_MG={"0":"aksesuar","1":"motor","2":"yakıt/egzoz/soğutma","3":"şanzıman","4":"ön aks/direksiyon","5":"arka aks","6":"tekerlek/fren","7":"pedal/kol","8":"kaporta","9":"elektrik"};
// Renault/Dacia/Nissan (Alliance) ve Hyundai/Kia, Toyota, Honda fonksiyon kodları (ilk 5 hane)
const ALLIANCE={"15208":"oil","16546":"air","27277":"cabin","27891":"cabin","16400":"fuel","16403":"fuel","41060":"padF","44060":"padR","40206":"discF","43206":"discR","40202":"discF","44090":"shoe","40210":"bearing","43210":"bearing","54500":"arm","54501":"arm","54618":"stablink","54668":"stablink","48520":"tierod","48521":"axial","22401":"plug","22448":"coil","13028":"timing","13C01":"timingKit","13077":"timingKit","21010":"wpump","11720":"vbelt","54302":"shock","56210":"shock","54320":"mount","30100":"clutch","30205":"clutch","30502":"release","22690":"lambda","11061":"timingKit"};
const HYKIA={"26300":"oil","26320":"oil","28113":"air","97133":"cabin","31922":"fuel","31911":"fuel","58101":"padF","58302":"padR","51712":"discF","58411":"discR","58305":"shoe","51720":"bearing","52730":"bearing","54500":"arm","54501":"arm","54830":"stablink","56820":"tierod","57724":"axial","18855":"plug","27301":"coil","24312":"timing","25100":"wpump","25212":"vbelt","54651":"shock","54661":"shock","55300":"shock","55310":"shock","54610":"mount","41100":"clutch","41421":"release","39210":"lambda"};
const TOYOTA={"04152":"oil","90915":"oil","17801":"air","87139":"cabin","23390":"fuel","23300":"fuel","04465":"padF","04466":"padR","43512":"discF","42431":"discR","04495":"shoe","90369":"bearing","90080":"bearing","43560":"bearing","48068":"arm","48069":"arm","48820":"stablink","48830":"stablink","45046":"tierod","45503":"axial","90919":"plug","90080":"bearing","13568":"timing","16100":"wpump","90916":"vbelt","48510":"shock","48520":"shock","48530":"shock","48531":"shock","48609":"mount","31210":"clutch","31250":"clutch","31230":"release","89465":"lambda","89467":"lambda"};
const HONDA={"15400":"oil","17220":"air","80292":"cabin","16900":"fuel","45022":"padF","43022":"padR","45251":"discF","42510":"discR","43053":"shoe","44300":"bearing","51350":"arm","51320":"stablink","53540":"tierod","98079":"plug","14400":"timing","19200":"wpump","31110":"vbelt","51605":"shock","52610":"shock","22200":"clutch","22810":"release"};
const MERC={"420":"pad","421":"discF","423":"discR","180":"oil","094":"air","830":"cabin","092":"fuel","470":"fuel","159":"plug","330":"arm","320":"shock","323":"shock","460":"tierod","993":"vbelt","200":"wpump","981":"bearing","334":"bearing"};
const BMW={"3411":"padF","3421":"padR","3410":"pad","3416":"pad","3436":"pad","1142":"oil","1371":"air","6411":"cabin","6431":"cabin","1332":"fuel","1612":"fuel","1312":"plug","1212":"plug","3131":"shock","3152":"shock","3112":"arm","3110":"arm","3134":"bearing","3341":"bearing","3132":"tierod","3135":"stablink","3352":"shock","1151":"wpump","1128":"vbelt","1131":"tensioner"};
const PSA={"4253":"padR","4254":"padF","4252":"pad","4246":"discF","4249":"discR","4241":"shoe","1109":"oil","1610":"oil","1444":"air","6447":"cabin","6479":"cabin","1906":"fuel","1901":"fuel","5960":"plug","5970":"coil","3350":"bearing","3326":"bearing","3748":"bearing","3520":"arm","3521":"arm","5087":"stablink","5081":"stablink","3817":"tierod","3812":"axial","0816":"timingKit","0831":"timing","1201":"wpump","5750":"vbelt","5208":"shock","5206":"shock","5031":"mount","2052":"clutch","2041":"release","1618":"lambda"};
const FORD={"2K021":"padF","2M008":"padR","2B302":"pad","1125":"discF","2C026":"discR","2200":"shoe","6714":"oil","9601":"air","19N619":"cabin","9155":"fuel","12405":"plug","12029":"coil","1215":"bearing","1K018":"bearing","3A423":"arm","3078":"arm","3A130":"tierod","3280":"axial","5K484":"stablink","18045":"shock","18124":"shock","18080":"shock","18183":"mount","8620":"vbelt","8K500":"vbelt","8591":"wpump","6K288":"timingKit","6268":"timing","7540":"clutch","7548":"release","9F472":"lambda"};
const OE_RULES=[
  {brand:"VW / Audi / Skoda / Seat",re:/\b([0-9][A-Z0-9]{2}|[A-Z]{2}[0-9]|[0-9]{3})[ .-]?(\d)(\d{2})[ .-]?(\d{3})[ .-]?([A-Z]{0,3})\b/g,fn:m=>{
    if(/^\d{9}$/.test(m[0].replace(/\D/g,""))&&!/[ .-]/.test(m[0])&&!/[A-Z]/.test(m[0]))return null; // 9 düz rakam: belirsiz
    if(!/^(\d[A-Z0-9]{2}|[A-Z]{2}\d)$/.test(m[1])&&!VAG_MODEL[m[1]])return null;
    const sg=m[2]+m[3],t=VAG_SG[sg],mdl=VAG_MODEL[m[1]];
    if(!t&&!mdl)return null;
    return {type:t,group:VAG_MG[m[2]],model:mdl,code:[m[1],m[2]+m[3],m[4]].join(" ")+(m[5]?" "+m[5]:"")};}},
  {brand:"Mercedes-Benz",re:/\bA\s?(\d{3})\s?(\d{3})\s?(\d{2})\s?(\d{2})\b/g,fn:m=>({type:MERC[m[2]],code:`A ${m[1]} ${m[2]} ${m[3]} ${m[4]}`})},
  {brand:"BMW / Mini",re:/\b(\d{2})\s?(\d{2})\s?(\d)\s?(\d{3})\s?(\d{3})\b/g,fn:m=>{const g=m[1]+m[2];if(!BMW[g]&&!/^(11|12|13|16|17|31|32|33|34|51|61|64)$/.test(m[1]))return null;return {type:BMW[g],code:`${m[1]} ${m[2]} ${m[3]} ${m[4]} ${m[5]}`};}},
  {brand:"Renault / Dacia / Nissan",re:/\b(\d{5})[ -]?([0-9A-Z]{4})R\b/g,fn:m=>({type:ALLIANCE[m[1]],code:m[1]+m[2]+"R"})},
  {brand:"Renault / Dacia",re:/\b(77|82)\s?(0[01])\s?(\d{3})\s?(\d{3})\b/g,fn:m=>({type:null,code:`${m[1]} ${m[2]} ${m[3]} ${m[4]}`})},
  {brand:"Nissan / Renault",re:/\b(\d{5})-([0-9A-Z]{5})\b/g,fn:m=>ALLIANCE[m[1]]?{type:ALLIANCE[m[1]],code:m[0]}:null},
  {brand:"Hyundai / Kia",re:/\b(\d{5})[ -]?([0-9A-Z]{5})\b/g,fn:m=>HYKIA[m[1]]?{type:HYKIA[m[1]],code:m[1]+"-"+m[2]}:null},
  {brand:"Toyota / Lexus",re:/\b(\d{5})[ -]([0-9A-Z]{5})\b/g,fn:m=>TOYOTA[m[1]]?{type:TOYOTA[m[1]],code:m[1]+"-"+m[2]}:null},
  {brand:"Honda",re:/\b(\d{5})-([0-9A-Z]{3})-([0-9A-Z]{3})\b/g,fn:m=>({type:HONDA[m[1]],code:m[0]})},
  {brand:"Ford",re:/\b([0-9A-Z]{4})-([0-9A-Z]{4,6})-([A-Z]{1,3})\b/g,fn:m=>{const b=Object.keys(FORD).find(k=>m[2].includes(k));return /\d/.test(m[1])?{type:b?FORD[b]:null,code:m[0]}:null;}},
  {brand:"Peugeot / Citroën / DS / Opel (PSA)",re:/\b(\d{4})\.([0-9A-Z]{2})\b/g,fn:m=>({type:PSA[m[1]],code:m[0]})},
  {brand:"Peugeot / Citroën (PSA)",re:/\b(\d{2})\s?(\d{3})\s?(\d{3})\s?80\b/g,fn:m=>({type:null,code:m[0].replace(/\s/g,"")})},
  {brand:"Mazda",re:/\b([A-Z0-9]{4})-(\d{2})-([A-Z0-9]{3})\b/g,fn:m=>({type:null,code:m[0]})},
  {brand:"Mitsubishi",re:/\b(M[BDNRQZ]\d{6})\b/g,fn:m=>({type:null,code:m[1]})},
  {brand:"Volvo",re:/\b(31\s?\d{3}\s?\d{3})\b/g,fn:m=>({type:null,code:m[1].replace(/\s/g,"")})},
];
// Fiat ve Opel düz numaraları sadece kutuda "OE/orijinal" ya da marka yazıyorsa sayılır
const OE_PLAIN=[{brand:"Fiat / Alfa Romeo / Lancia",re:/\b([4-7]\d{7})\b/g,words:/FIAT|ALFA|LANCIA|TOFAS|DOBLO|EGEA|LINEA|FIORINO|DUCATO/},{brand:"Opel / Chevrolet",re:/\b(\d{4}\s?\d{3}|9\d{7}|13\d{6})\b/g,words:/OPEL|VAUXHALL|CHEVROLET|ASTRA|CORSA|INSIGNIA|ZAFIRA|MERIVA/},{brand:"Ford",re:/\b(\d\s?\d{3}\s?\d{3})\b/g,words:/FORD|FOCUS|FIESTA|MONDEO|TRANSIT|KUGA|C-MAX|CMAX|CONNECT|COURIER/}];

// Boşluksuz numaradan araç markası (OE etiketinin yanında boşluklu yazılmış numaralar için)
function classifyKey(k){
  let m;
  if((m=k.match(/^(\d{5})([0-9A-Z]{4})R$/)))return {carBrand:"Renault / Dacia / Nissan",type:ty(ALLIANCE[m[1]]),code:k};
  if(/^(77|82)0[01]\d{6}$/.test(k))return {carBrand:"Renault / Dacia",code:k};
  if((m=k.match(/^A(\d{3})(\d{3})(\d{4})$/)))return {carBrand:"Mercedes-Benz",type:ty(MERC[m[2]]),code:k};
  if((m=k.match(/^([0-9][A-Z0-9]{2})(\d)(\d{2})(\d{3})([A-Z]{0,3})$/))&&/[A-Z]/.test(m[1]+m[5]))return {carBrand:"VW / Audi / Skoda / Seat",type:ty(VAG_SG[m[2]+m[3]]),model:VAG_MODEL[m[1]]||null,code:k};
  if((m=k.match(/^(\d{5})([0-9A-Z]{5})$/))){if(HYKIA[m[1]])return {carBrand:"Hyundai / Kia",type:ty(HYKIA[m[1]]),code:k};if(TOYOTA[m[1]])return {carBrand:"Toyota / Lexus",type:ty(TOYOTA[m[1]]),code:k};}
  if((m=k.match(/^(\d{4})([0-9A-Z]{2})$/))&&PSA[m[1]])return {carBrand:"Peugeot / Citroën / DS / Opel (PSA)",type:ty(PSA[m[1]]),code:k};
  return {};
}
/* ---------- Evrensel kodlar ---------- */
function universal(U){
  const out=[];
  for(const m of U.matchAll(/\b(\d{1,2})\s?PK\s?(\d{3,4})\b/g))out.push({kind:"belt",code:`${m[1]}PK${m[2]}`,type:ty("vbelt"),info:`${m[1]} kanallı, ${m[2]} mm (ISO kanallı kayış ölçüsü)`});
  for(const m of U.matchAll(/\b(\d{3})\s?\/\s?(\d{2})\s?Z?R\s?(\d{2})(?:\s?C)?\s?(\d{2,3})?\s?([HJKLMNPQRSTUVWY])?\b/g))out.push({kind:"tire",code:`${m[1]}/${m[2]} R${m[3]}${m[4]?" "+m[4]+(m[5]||""):""}`,type:ty("tire"),info:`Lastik: ${m[1]} mm genişlik, %${m[2]} yanak, ${m[3]}" jant${m[4]?`, yük endeksi ${m[4]}`:""}${m[5]?`, hız ${m[5]}`:""}`});
  for(const m of U.matchAll(/\b(H(?:1|3|4|7|8|9|11|15|16|19)|HB[34]|HIR2|D[1-8][SR]|W5W|W21W|W21\/5W|P21W|PY21W|P21\/5W|R5W|R10W|C5W|T10|H6W|W16W|PSX24W|PSY24W)\b/g))out.push({kind:"bulb",code:m[1],type:ty("bulb"),info:`Ampul tipi ${m[1]} (uluslararası ECE kodu)`});
  for(const m of U.matchAll(/\b([5-7])(\d{2})\s?(\d{3})\s?(\d{3})\b/g)){if(/AKU|AKÜ|BATTERY|BATTERIE|VARTA|BOSCH|MUTLU|INCI|EXIDE|YIGIT|ETN|\bAH\b|\d{2,3}\s?AH/.test(U)){const ah=(m[1]==="5"?0:m[1]==="6"?100:200)+ +m[2];out.push({kind:"battery",code:`${m[1]}${m[2]} ${m[3]} ${m[4]}`,type:ty("battery"),info:`Akü ETN kodu: ${ah} Ah, ${+m[4]} A soğuk marş akımı (×10: ${+m[4]*10} A)`});}}
  for(const m of U.matchAll(/\b(\d{1,2}W)\s?-?\s?(\d{2})\b/g))out.push({kind:"oil",code:`${m[1]}-${m[2]}`,type:ty("engoil"),info:`Motor yağı viskozitesi ${m[1]}-${m[2]}`});
  for(const m of U.matchAll(/\bDOT\s?(3|4|5\.1|5)\b/g))out.push({kind:"fluid",code:`DOT ${m[1]}`,type:ty("brakefluid"),info:`Fren hidroliği DOT ${m[1]}`});
  for(const m of U.matchAll(/\b(ACEA\s?[ABCE]\d|API\s?S[NPMLJ]|VW\s?50[2-8]\.?\d{0,2}|DEXOS\s?[12]|MB\s?229\.\d{1,2}|RN\s?0[17]\d0)\b/g))out.push({kind:"oilspec",code:m[1],type:ty("engoil"),info:`Yağ standardı ${m[1]}`});
  return out;
}

/* ---------- Araç veritabanı (Türkiye pazarı) ---------- */
// "Marka|Model|kasa:yıl-yıl;kasa:yıl-yıl|takma adlar"
const VDB_RAW=`Fiat|Egea|356:2015-|Tipo
Fiat|Linea|323:2007-2016
Fiat|Doblo|119/223:2001-2010;263:2010-2022;K9:2022-
Fiat|Fiorino|225:2007-|Qubo
Fiat|Palio|178:1996-2011|Albea,Siena
Fiat|Punto|188:1999-2010;199:2005-2018|Grande Punto,Punto Evo
Fiat|500|312:2007-2024
Fiat|Panda|169:2003-2012;319:2012-
Fiat|Uno|146:1983-2002
Fiat|Tempra|159:1990-1998
Fiat|Tipo Eski|160:1988-1995
Fiat|Bravo|198:2007-2014
Fiat|Marea|185:1996-2007
Fiat|Ducato|244:2002-2006;250:2006-
Tofaş|Şahin|131:1985-2002|Sahin
Tofaş|Doğan|131:1990-2002|Dogan
Tofaş|Kartal|131:1985-2002
Tofaş|Murat 131|131:1977-1990
Renault|Clio|II BB/CB:1998-2012;III BR/CR:2005-2014;IV BH:2012-2019;V BF:2019-
Renault|Megane|I BA:1995-2003;II BM/CM:2002-2009;III BZ/DZ/KZ:2008-2016;IV BFB/KFB/LFF:2016-
Renault|Fluence|L30:2009-2016
Renault|Symbol|LB:1999-2008;LU:2008-2012;L52:2012-2021|Thalia
Renault|Taliant|LJL:2021-
Renault|Kangoo|KC:1997-2008;KW:2008-2021;KFK:2021-
Renault|Captur|J5:2013-2019;HF:2019-
Renault|Scenic|I JA:1996-2003;II JM:2003-2009;III JZ:2009-2016;IV J9:2016-2022|Grand Scenic
Renault|Twingo|C06:1993-2007;CN0:2007-2014;AH:2014-
Renault|Modus|JP:2004-2012
Renault|Laguna|BG:2000-2007;BT:2007-2015
Renault|Talisman|LP:2015-
Renault|Kadjar|HA:2015-2022
Renault|Austral|2022-
Renault|Master|II:1998-2010;III:2010-
Renault|Trafic|II:2001-2014;III:2014-
Renault|Toros|R12:1993-2000
Renault|Broadway|R9:1989-2000
Renault|R9|R9:1985-2000
Renault|R11|R11:1985-1990
Renault|R12|R12:1971-2000
Dacia|Logan|LS:2004-2012;L8:2012-2020;LJI:2020-
Dacia|Sandero|BS:2008-2012;B8:2012-2020;BJI:2020-|Stepway
Dacia|Duster|HS:2010-2017;HM:2017-2024;2024-
Dacia|Lodgy|JS:2012-2022
Dacia|Dokker|KE:2012-2021
Dacia|Jogger|RK:2021-
Ford|Focus|I DAW/DBW:1998-2004;II DA3/DB3:2004-2011;III DYB:2011-2018;IV HN:2018-
Ford|Fiesta|V JH/JD:2001-2008;VI JA8:2008-2017;VII JHH:2017-2023
Ford|Mondeo|III B5Y:2000-2007;IV BA7:2007-2014;V CD391:2014-2022
Ford|C-Max|DM2:2003-2010;DXA:2010-2019|Focus C-Max
Ford|Kuga|I DM2:2008-2012;II DM2:2012-2019;III DFK:2019-
Ford|Puma|J2K:2019-
Ford|Transit Connect|P65/P70/P80:2002-2013;PJ2:2013-|Connect,Tourneo Connect
Ford|Transit Courier|JU2:2014-|Tourneo Courier,Courier
Ford|Transit Custom|TTF:2012-|Tourneo Custom
Ford|Transit|V184/V185:2000-2006;V347/V348:2006-2014;V363:2014-
Ford|Ranger|TKE:2011-2022;2022-
Ford|Ka|RU8:2008-2016
Ford|S-Max|WA6:2006-2015;CDR:2015-|Galaxy
Volkswagen|Golf|IV 1J:1997-2006;V 1K:2003-2009;VI 5K:2008-2013;VII 5G:2012-2020;VIII CD:2019-
Volkswagen|Polo|9N:2001-2009;6R/6C:2009-2017;AW:2017-
Volkswagen|Passat|B5 3B:1996-2005;B6 3C:2005-2010;B7 3C:2010-2014;B8 3G:2014-
Volkswagen|Jetta|1K:2005-2010;16:2010-2018;BU:2018-
Volkswagen|Caddy|2K:2004-2020;SB:2020-
Volkswagen|Transporter|T4:1990-2003;T5 7H:2003-2015;T6 SG:2015-|Caravelle
Volkswagen|Tiguan|5N:2007-2016;AD/BW:2016-
Volkswagen|Touran|1T:2003-2015;5T:2015-
Volkswagen|T-Roc|A1:2017-
Volkswagen|Amarok|2H:2010-2022
Volkswagen|Scirocco|137:2008-2017
Volkswagen|Bora|1J:1998-2005
Volkswagen|Sharan|7M:1995-2010;7N:2010-2022
Volkswagen|Touareg|7L:2002-2010;7P:2010-2018;CR:2018-
Volkswagen|Up|121:2011-|up!
Skoda|Octavia|1U:1996-2010;1Z:2004-2013;5E:2012-2020;NX:2020-
Skoda|Superb|3U:2001-2008;3T:2008-2015;3V:2015-
Skoda|Fabia|6Y:1999-2008;5J:2007-2014;NJ:2014-2021;PJ:2021-
Skoda|Rapid|NH:2012-2019
Skoda|Kamiq|NW:2019-
Skoda|Karoq|NU:2017-
Skoda|Kodiaq|NS:2016-
Skoda|Scala|NW:2019-
Skoda|Roomster|5J:2006-2015
Skoda|Yeti|5L:2009-2017
Seat|Leon|1M:1999-2006;1P:2005-2012;5F:2012-2020;KL:2020-
Seat|Ibiza|6L:2002-2009;6J:2008-2017;KJ:2017-
Seat|Toledo|1M:1998-2004;5P:2004-2009;NH:2012-2019
Seat|Arona|KJ:2017-
Seat|Ateca|5F:2016-
Seat|Altea|5P:2004-2015
Cupra|Formentor|KM:2020-
Audi|A3|8L:1996-2003;8P:2003-2012;8V:2012-2020;8Y:2020-
Audi|A4|B5 8D:1994-2001;B6/B7 8E:2000-2008;B8 8K:2007-2015;B9 8W:2015-
Audi|A6|C5 4B:1997-2005;C6 4F:2004-2011;C7 4G:2011-2018;C8 4A:2018-
Audi|Q3|8U:2011-2018;F3:2018-
Audi|Q5|8R:2008-2017;FY:2017-
Audi|A1|8X:2010-2018;GB:2018-
Audi|A5|8T:2007-2016;F5:2016-
Audi|Q7|4L:2005-2015;4M:2015-
Opel|Astra|F:1991-2002;G:1998-2009;H:2004-2014;J:2009-2015;K:2015-2021;L:2021-
Opel|Corsa|B:1993-2000;C:2000-2006;D:2006-2014;E:2014-2019;F:2019-
Opel|Vectra|B:1995-2002;C:2002-2008
Opel|Insignia|A:2008-2017;B:2017-
Opel|Combo|C:2001-2011;D:2011-2018;E:2018-
Opel|Meriva|A:2003-2010;B:2010-2017
Opel|Mokka|J13:2012-2019;B:2020-
Opel|Zafira|A:1999-2005;B:2005-2014;C:2011-2019
Opel|Crossland|P17:2017-
Opel|Grandland|A18:2017-
Hyundai|Accent|LC:1999-2006;MC Era:2005-2011;RB Blue:2011-2018|Accent Era,Accent Blue
Hyundai|i10|PA:2007-2013;IA:2013-2019;AC3:2019-
Hyundai|i20|PB:2008-2014;GB:2014-2020;BC3:2020-
Hyundai|i30|FD:2007-2012;GD:2012-2017;PD:2017-
Hyundai|Elantra|HD:2006-2010;MD:2010-2015;AD:2015-2020;CN7:2020-
Hyundai|Tucson|JM:2004-2010;TL:2015-2020;NX4:2020-
Hyundai|ix35|LM:2010-2015
Hyundai|Getz|TB:2002-2011
Hyundai|Bayon|BC3:2021-
Hyundai|Kona|OS:2017-2023;SX2:2023-
Hyundai|H-1|TQ:2007-2021|Starex,H1
Hyundai|Santa Fe|SM:2000-2006;CM:2006-2012;DM:2012-2018;TM:2018-
Hyundai|Matrix|FC:2001-2010
Kia|Rio|JB:2005-2011;UB:2011-2017;YB:2017-
Kia|Ceed|ED:2006-2012;JD:2012-2018;CD:2018-
Kia|Sportage|JE:2004-2010;SL:2010-2016;QL:2015-2021;NQ5:2021-
Kia|Picanto|SA:2004-2011;TA:2011-2017;JA:2017-
Kia|Stonic|YB:2017-
Kia|Cerato|LD:2004-2009;TD:2008-2013;YD:2013-2018
Kia|Venga|YN:2010-2019
Kia|Carens|UN:2006-2013;RP:2013-2019
Toyota|Corolla|E12:2001-2007;E15:2007-2013;E17:2013-2019;E21:2019-
Toyota|Auris|E15:2006-2012;E18:2012-2018
Toyota|Yaris|XP9:2005-2011;XP13:2011-2020;XP21:2020-
Toyota|C-HR|X10:2016-2023
Toyota|RAV4|XA30:2005-2012;XA40:2012-2018;XA50:2018-
Toyota|Hilux|AN10/AN20:2004-2015;AN120:2015-
Toyota|Avensis|T25:2003-2008;T27:2008-2018
Toyota|Proace|MDZ:2016-|Proace City
Toyota|Aygo|B1:2005-2014;B4:2014-2022
Toyota|Prius|XW30:2009-2015;XW50:2015-2022
Peugeot|206|2A/2C:1998-2012|206+
Peugeot|207|WA/WC:2006-2014
Peugeot|208|CA/CC:2012-2019;UB/UP:2019-
Peugeot|301|M:2012-
Peugeot|307|3A/3C:2001-2008
Peugeot|308|T7:2007-2013;T9:2013-2021;P5:2021-
Peugeot|2008|CU:2013-2019;UD:2019-
Peugeot|3008|0U:2009-2016;M4:2016-
Peugeot|5008|0E:2009-2017;M4:2017-
Peugeot|Partner|M59:1996-2008;B9:2008-2018;K9:2018-|Partner Tepee
Peugeot|106|1A/1C:1991-2003
Peugeot|306|7:1993-2002
Peugeot|406|8:1995-2004
Peugeot|407|6:2004-2011
Peugeot|508|8D:2010-2018;F:2018-
Peugeot|Rifter|K9:2018-
Peugeot|Expert|VF3:2007-2016;K0:2016-
Peugeot|Boxer|244:2002-2006;250:2006-
Citroen|C-Elysee|DD:2012-|C Elysee
Citroen|C3|FC:2002-2009;SC:2009-2016;SX:2016-
Citroen|C4|LC:2004-2010;B7:2010-2018;C41:2020-
Citroen|Berlingo|M59:1996-2008;B9:2008-2018;K9:2018-
Citroen|C5 Aircross|A:2018-
Citroen|Nemo|AA:2008-2017
Citroen|C1|PM/PN:2005-2014;PS:2014-2022
Citroen|Xsara|N1:1997-2005|Xsara Picasso,Picasso
Citroen|C4 Picasso|UD:2006-2013;3D:2013-2018|Grand C4 Picasso
Citroen|C5|DC:2001-2008;RD:2008-2017
Citroen|Jumpy|VF7:2007-2016;V:2016-
Citroen|Jumper|244:2002-2006;250:2006-
Honda|Civic|VII EU/EP:2000-2005;VIII FD/FK:2005-2011;IX FB/FK:2011-2015;X FC/FK:2016-2021;XI FL:2021-
Honda|City|GD:2002-2008;GM:2008-2013;GM6:2014-2020
Honda|Jazz|GD:2001-2008;GE:2008-2015;GK:2015-2020;GR:2020-
Honda|CR-V|RD:2001-2006;RE:2006-2012;RM:2012-2018;RW:2018-
Honda|HR-V|RU:2015-2021;RV:2021-
Honda|Accord|CL/CM:2002-2008;CU/CW:2008-2015
Nissan|Qashqai|J10:2006-2013;J11:2013-2021;J12:2021-
Nissan|Juke|F15:2010-2019;F16:2019-
Nissan|Micra|K12:2002-2010;K13:2010-2017;K14:2017-
Nissan|Note|E11:2006-2013;E12:2013-
Nissan|Navara|D40:2005-2015;D23:2014-
Nissan|X-Trail|T30:2001-2007;T31:2007-2013;T32:2013-
Nissan|Almera|N16:2000-2006
Nissan|Primera|P12:2002-2008
Nissan|Pulsar|C13:2014-2018
Mercedes-Benz|C Serisi|W203:2000-2007;W204:2007-2014;W205:2014-2021;W206:2021-|C-Class,C180,C200,C220
Mercedes-Benz|E Serisi|W211:2002-2009;W212:2009-2016;W213:2016-|E-Class,E200,E220,E250
Mercedes-Benz|A Serisi|W169:2004-2012;W176:2012-2018;W177:2018-|A-Class,A180
Mercedes-Benz|Sprinter|906:2006-2018;907/910:2018-
Mercedes-Benz|Vito|W639:2003-2014;W447:2014-|Viano
Mercedes-Benz|CLA|C117:2013-2019;C118:2019-
Mercedes-Benz|Citan|W415:2012-2021;W420:2021-
Mercedes-Benz|GLA|X156:2013-2020;H247:2020-
Mercedes-Benz|GLC|X253:2015-2022;X254:2022-
Mercedes-Benz|ML|W164:2005-2011;W166:2011-2015|M-Class
BMW|1 Serisi|E87:2004-2011;F20:2011-2019;F40:2019-|116,118,120
BMW|3 Serisi|E46:1998-2007;E90:2005-2012;F30:2011-2019;G20:2019-|316,318,320,325
BMW|5 Serisi|E39:1995-2004;E60:2003-2010;F10:2010-2017;G30:2017-|520,525,530
BMW|X1|E84:2009-2015;F48:2015-2022
BMW|X3|E83:2003-2010;F25:2010-2017;G01:2017-
BMW|X5|E53:1999-2006;E70:2006-2013;F15:2013-2018;G05:2018-
Mini|Cooper|R50/R53:2001-2006;R56:2006-2013;F56:2014-
Volvo|S40|MS:2004-2012
Volvo|S60|RS:2000-2010;FS:2010-2018
Volvo|XC40|536:2017-
Volvo|XC60|DZ:2008-2017;UZ:2017-
Volvo|V40|MV:2012-2019
Volvo|S80|AS:2006-2016
Volvo|XC90|C:2002-2014;L:2014-
Mazda|3|BK:2003-2009;BL:2009-2013;BM:2013-2019;BP:2019-
Mazda|6|GG:2002-2008;GH:2007-2013;GJ:2012-
Mazda|CX-5|KE:2011-2017;KF:2017-
Mitsubishi|L200|K74:1996-2006;KB4:2005-2015;KL:2015-
Mitsubishi|Lancer|CS:2000-2007;CY:2007-2017
Mitsubishi|ASX|GA:2010-
Mitsubishi|Space Star|A05:2012-
Isuzu|D-Max|TFR:2002-2012;TFR/TFS:2012-2020;RG:2020-
Suzuki|Vitara|LY:2015-
Suzuki|Swift|MZ/EZ:2004-2010;FZ:2010-2017;AZ:2017-
Suzuki|SX4|EY:2006-2014;JY:2013-
Chevrolet|Aveo|T250:2005-2011;T300:2011-2015
Chevrolet|Cruze|J300:2009-2016
Chevrolet|Lacetti|J200:2004-2013
Chery|Tiggo 7 Pro|2020-
Chery|Tiggo 8 Pro|2021-
MG|ZS|ZS11:2017-
MG|HS|AS23:2018-
BYD|Atto 3|2022-
Togg|T10X|2023-
Tesla|Model Y|2020-
Jeep|Renegade|BU:2014-
Jeep|Compass|MP:2017-
Dodge|Ram|DS:2008-2018`;
const VDB=VDB_RAW.split("\n").map(l=>{const [make,model,gens,al]=l.split("|");return {make,model,gens:(gens||"").split(";").filter(Boolean).map(g=>{const i=g.lastIndexOf(":");const code=i>=0?g.slice(0,i):"",yr=i>=0?g.slice(i+1):g;const [a,b]=yr.split("-");return {code,from:+a||null,to:b?+b:null};}),aliases:(al||"").split(",").filter(Boolean)};});
const MAKE_ALIAS={"VW":"Volkswagen","MERCEDES":"Mercedes-Benz","MERCEDES BENZ":"Mercedes-Benz","MB":"Mercedes-Benz","CITROËN":"Citroen","TOFAS":"Tofaş","ŞKODA":"Skoda"};
const nrm=s=>up(s).replace(/[^A-Z0-9]+/g," ").trim();
function lev(a,b){const m=a.length,n=b.length;if(Math.abs(m-n)>2)return 9;const d=Array.from({length:m+1},(_,i)=>[i]);for(let j=1;j<=n;j++)d[0][j]=j;for(let i=1;i<=m;i++)for(let j=1;j<=n;j++)d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]===b[j-1]?0:1));return d[m][n];}
// Metindeki araçları bul (bozuk okumaları düzelterek); yanlarındaki kasa kodu ve yılları al
const ROM=["","I","II","III","IV","V","VI","VII","VIII"];
const ROMAN_MODELS=new Set(VDB.filter(v=>v.gens.some(g=>/^(I{1,3}|IV|V|VI{1,3})\b/.test(g.code))).map(v=>nrm(v.model)));
function vehicles(text){
  text=String(text||"").slice(0,6000);
  // "Clio 4", "Megane 3" → "Clio IV", "Megane III" (ama "Focus 1.6" motor hacmi olarak kalır)
  text=up(text).replace(/\b([A-Z][A-Z-]{2,})\s+([1-8])(?![.,]?\d)/g,(m,w,d)=>ROMAN_MODELS.has(nrm(w))?w+" "+ROM[+d]:m);
  const U=" "+nrm(text)+" ",words=U.trim().split(" "),out=new Map();
  const makes=[...new Set(VDB.map(v=>v.make))],taken=new Set();
  const order=[...VDB].sort((a,b)=>b.model.length-a.model.length);
  const makeAt=i=>{for(const mk of makes){const M=nrm(mk);if(words.slice(i,i+M.split(" ").length).join(" ")===M)return mk;}for(const [a,mk] of Object.entries(MAKE_ALIAS))if(words[i]===nrm(a))return mk;return null;};
  for(let i=0;i<words.length;i++){
    for(const v of order){
      const names=[v.model,...v.aliases].map(nrm);
      for(const N of names){
        const parts=N.split(" "),w=words.slice(i,i+parts.length).join(" ");
        let hit=w===N;
        const numeric=/^\d+$/.test(N);
        let fuzzy=false;
        if(!hit&&!numeric&&N.length>=5&&parts.length===1){const d=lev(w,N);hit=d>0&&d<=(N.length>=7?2:1)&&!makes.some(mk=>nrm(mk)===w);fuzzy=hit;}
        if(!hit)continue;
        if(fuzzy&&!U.includes(" "+nrm(v.make)+" "))continue; // bozuk okuma ancak marka da yazıyorsa düzeltilir (Micro-V ≠ Micra)
        if(taken.has(i))continue;
        const prevMake=i>0?makeAt(i-1):null;
        if((numeric||N.length<=2||/^[A-Z]{1,2}\d{1,2}$/.test(N))&&prevMake!==v.make)continue; // "2008", "C3", "A4" gibi adlar ancak marka yanındaysa
        if(prevMake&&prevMake!==v.make)continue;
        const after=words.slice(i+parts.length,i+parts.length+10).join(" ");
        let gen=null;
        const rom=after.match(/^(I{1,3}|IV|V|VI{1,3})\b/);if(rom)gen=v.gens.find(g=>g.code.split(" ")[0]===rom[1])||null;
        if(!gen)for(const g of v.gens){const codes=g.code.split(/[ \/]/).filter(c=>c.length>=2&&!/^(I{1,3}|IV|V|VI{1,3})$/.test(c));if(codes.some(c=>new RegExp("(^| )"+up(c).replace(/[^A-Z0-9]/g,"")+"( |$)").test(after.slice(0,40)))){gen=g;break;}}
        if(!gen&&parts.length>1){const last=parts.slice(1);gen=v.gens.find(g=>g.code.split(/[ \/]/).some(c=>c.length>=3&&last.includes(c.toUpperCase())))||null;} // "Accent Blue" → RB Blue
        const ym=after.match(/(?:\d{1,2} )?((?:19|20)\d{2})(?: \d{1,2})?(?: ((?:19|20)\d{2}))?/);
        if(!gen&&ym){const a=+ym[1],b=ym[2]?+ym[2]:a,ov=g=>Math.min(b,g.to||2100)-Math.max(a,g.from)+(a>=g.from?0.5:0);
          const c=v.gens.filter(g=>g.from&&a>=g.from-1&&(!g.to||a<=g.to+1)).sort((x,y)=>ov(y)-ov(x));gen=c[0]||null;}
        if(!gen&&v.gens.length===1)gen=v.gens[0];
        const k=v.make+"|"+v.model+"|"+(gen?gen.code:"");
        const e=out.get(k)||{make:v.make,model:v.model,gen:gen?gen.code:"",years:gen?`${gen.from||""}–${gen.to||""}`:"",fixed:w!==N&&!names.includes(w),n:0};
        if(ym&&!e.years){e.years=`${ym[1]}–${ym[2]||""}`;}
        e.n++;out.set(k,e);for(let j=i;j<i+parts.length;j++)taken.add(j);
      }
    }
  }
  return [...out.values()].sort((a,b)=>b.n-a.n);
}
function fixVehicleWords(text){ // "RENAULT LUENCE" → "RENAULT FLUENCE" (gösterim için)
  return String(text).replace(/[A-Za-zÇĞİÖŞÜçğıöşü]{5,}/g,w=>{const W=nrm(w);let best=null,bd=9;for(const v of VDB)for(const N of [v.model,...v.aliases].map(nrm)){if(N.includes(" ")||N.length<5||/^\d+$/.test(N))continue;const d=lev(W,N);if(d<bd){bd=d;best=N;}}return bd>0&&bd<=(W.length>=7?2:1)?best.charAt(0)+best.slice(1).toLowerCase():w;});
}

/* ---------- Kutudaki kelimelerden tür (Türkçe / İngilizce / Almanca / Fransızca) ---------- */
const KW=[["timingKitWP",/(TIMING BELT|ZAHNRIEMEN)\w*( SET)? (KIT|SATZ)\w* (WITH|MIT|\+) (WATER ?PUMP|WASSERPUMPE)|TRIGER SETI? ?\+ ?DEVIRDAIM/],
  ["padF",/ON FREN BALATA|FRONT BRAKE PAD|BRAKE PAD.{0,30}FRONT|FRONT AXLE.{0,30}BRAKE PAD|BREMSBELAG\w*.{0,20}VORDER/],["padR",/ARKA FREN BALATA|REAR BRAKE PAD|BRAKE PAD.{0,30}REAR|REAR AXLE.{0,30}BRAKE PAD|BREMSBELAG\w*.{0,20}HINTER/],
  ["discF",/ON FREN DISK|FRONT BRAKE DIS[CK]|BRAKE DIS[CK].{0,30}FRONT|BREMSSCHEIBE.{0,20}VORDER/],["discR",/ARKA FREN DISK|REAR BRAKE DIS[CK]|BRAKE DIS[CK].{0,30}REAR|BREMSSCHEIBE.{0,20}HINTER/],["pad",/FREN BALATA|DISK BALATA|BRAKE PAD|BREMSBELAG|PLAQUETTE/],
  ["disc",/FREN DISK|BRAKE DIS[CK]|BREMSSCHEIBE|DISQUE DE FREIN|DISCO FRENO/],["shoe",/KAMPANA|BRAKE SHOE|BREMSBACKE/],["oil",/YAG FILTRE|OIL FILTER|OLFILTER|FILTRE A HUILE/],
  ["cabin",/POLEN|KABIN FILTRE|CABIN (AIR )?FILTER|POLLEN|INNENRAUMFILTER|FILTRE HABITACLE/],["air",/HAVA FILTRE|AIR FILTER|LUFTFILTER|FILTRE A AIR/],["fuel",/YAKIT FILTRE|MAZOT FILTRE|FUEL FILTER|KRAFTSTOFFFILTER|DIESELFILTER/],
  ["bearing",/TEKER RULMAN|PORYA|WHEEL BEARING|RADLAGER|ROULEMENT DE ROUE/],["shock",/AMORTISOR|SHOCK ABSORBER|STOSSDAMPFER|STOBDAMPFER|AMORTISSEUR/],["arm",/SALINCAK|CONTROL ARM|TRACK CONTROL|QUERLENKER|WISHBONE/],
  ["tierod",/ROT BASI|TIE ROD END|SPURSTANGENKOPF/],["balljoint",/ROTIL|BALL JOINT|TRAGGELENK/],["stablink",/Z ROT|STABILI[SZ]ER LINK|KOPPELSTANGE|PENDELSTUTZE/],
  ["timingKit",/TRIGER SET|TIMING BELT KIT|ZAHNRIEMENSATZ/],["wpump",/DEVIRDAIM|WATER PUMP|WASSERPUMPE/],["timing",/TRIGER KAYIS|TIMING BELT|ZAHNRIEMEN/],
  ["vbelt",/V KAYIS|KANALLI KAYIS|V-RIBBED|POLY ?V|KEILRIPPENRIEMEN/],["plug",/BUJI|SPARK PLUG|ZUNDKERZE/],["glow",/KIZDIRMA|GLOW PLUG|GLUHKERZE/],["clutch",/DEBRIYAJ SET|CLUTCH KIT|KUPPLUNGSSATZ/],
  ["thermo",/TERMOSTAT|THERMOSTAT/],["wiper",/SILECEK|WIPER|WISCHER/],["battery",/\bAKU\b|BATTERY|BATTERIE/],["mount",/AMORTISOR TAKOZ|STRUT MOUNT|TOP MOUNT|FEDERBEINLAGER/],["coil",/BOBIN|IGNITION COIL|ZUNDSPULE/],["lambda",/LAMBDA|OKSIJEN SENSOR|OXYGEN SENSOR/]];
function kwType(U){const t=U.replace(/[^A-Z0-9 +-]/g," ");for(const [k,re] of KW)if(re.test(t))return ty(k);return null;}

/* ---------- Şasi numarası (VIN, 17 hane) ---------- */
const WMI={WVW:"Volkswagen",WV1:"Volkswagen Ticari",WV2:"Volkswagen Ticari",WAU:"Audi",WUA:"Audi",TMB:"Skoda",VSS:"Seat",WDD:"Mercedes-Benz",WDB:"Mercedes-Benz",WDC:"Mercedes-Benz",W1K:"Mercedes-Benz",W1N:"Mercedes-Benz",WDF:"Mercedes-Benz Ticari",W1V:"Mercedes-Benz Ticari",NMB:"Mercedes-Benz Türk",WBA:"BMW",WBS:"BMW M",WBY:"BMW i",WMW:"Mini",VF1:"Renault",UU1:"Dacia",VF3:"Peugeot",VR3:"Peugeot",VF7:"Citroën",VR7:"Citroën",W0L:"Opel",W0V:"Opel",VXK:"Opel",ZFA:"Fiat",ZFC:"Fiat Ticari",NM4:"Tofaş (Fiat Türkiye)",ZAR:"Alfa Romeo",ZLA:"Lancia",ZAC:"Jeep (İtalya)",WF0:"Ford (Almanya)",NM0:"Ford Otosan (Türkiye)",VS6:"Ford (İspanya)",SFA:"Ford (İngiltere)",KMH:"Hyundai",NLH:"Hyundai Assan (Türkiye)",TMA:"Hyundai (Çekya)",KNA:"Kia",KNE:"Kia",KND:"Kia",U5Y:"Kia (Slovakya)",JTD:"Toyota",JTE:"Toyota",JTN:"Toyota",JTM:"Toyota",SB1:"Toyota (İngiltere)",NMT:"Toyota Türkiye",VNK:"Toyota (Fransa)",JHM:"Honda",SHH:"Honda (İngiltere)",NLA:"Honda Türkiye",JN1:"Nissan",SJN:"Nissan (İngiltere)",VSK:"Nissan (İspanya)",JMZ:"Mazda",JMB:"Mitsubishi",JS2:"Suzuki",TSM:"Suzuki (Macaristan)",YV1:"Volvo",KL1:"Chevrolet (Kore)",XTA:"Lada",LSJ:"MG (SAIC)",LRW:"Tesla (Çin)",XP7:"Tesla (Almanya)",SAL:"Land Rover",SAJ:"Jaguar",YS3:"Saab",VF8:"Matra",VNE:"Renault Trucks",YV2:"Volvo Kamyon",WMA:"MAN",NMA:"MAN Türkiye",NNA:"Anadolu Isuzu",NLE:"Mercedes-Benz Türk (Otobüs)"};
// VW grubu: 7.–8. hane model kodu
const VIN_VAG={"1K":"VW Golf V/VI · Jetta V","5K":"VW Golf VI","AU":"VW Golf VII","CD":"VW Golf VIII","3C":"VW Passat B6/B7","3G":"VW Passat B8","9N":"VW Polo 9N","6R":"VW Polo 6R/6C","AW":"VW Polo AW","1T":"VW Touran","5N":"VW Tiguan I","AD":"VW Tiguan II","A1":"VW T-Roc","2K":"VW Caddy III/IV","2H":"VW Amarok","7H":"VW Transporter T5","1Z":"Skoda Octavia II","5E":"Skoda Octavia III","NX":"Skoda Octavia IV","5J":"Skoda Fabia II / Roomster","NJ":"Skoda Fabia III","3T":"Skoda Superb II","3V":"Skoda Superb III","5L":"Skoda Yeti","NS":"Skoda Kodiaq","NU":"Skoda Karoq","6J":"Seat Ibiza IV","KJ":"Seat Ibiza V / Arona","1P":"Seat Leon II","5F":"Seat Leon III","8P":"Audi A3 8P","8V":"Audi A3 8V","8K":"Audi A4 B8","8W":"Audi A4 B9","4G":"Audi A6 C7","8U":"Audi Q3","8R":"Audi Q5","8X":"Audi A1"};
// Fiat/Tofaş: 4.–6. hane proje kodu
const VIN_FIAT={"356":"Fiat Egea / Tipo","263":"Fiat Doblo II","223":"Fiat Doblo I","225":"Fiat Fiorino / Qubo","323":"Fiat Linea","199":"Fiat Grande Punto / Punto Evo","312":"Fiat 500","250":"Fiat Ducato","169":"Fiat Panda II","319":"Fiat Panda III","334":"Fiat 500X / Jeep Renegade"};
const YEAR_OK=/^(WVW|WV1|WV2|WAU|WUA|TMB|VSS|WBA|WBS|WMW|W0L|W0V|WF0|NM0|VS6|SFA|KMH|NLH|TMA|KNA|KNE|KND|U5Y|JT.|SB1|NMT|VNK|JHM|SHH|NLA|JN1|SJN|VSK|JMZ|JMB|JS2|TSM|YV1|KL1|LRW|XP7)/;
function vinYear(c){const L="ABCDEFGHJKLMNPRSTVWXY123456789";const i=L.indexOf(c);if(i<0)return null;let y=1980+i;while(y+30<=new Date().getFullYear()+1)y+=30;return y;}
function vinCheck(v){const tr={A:1,B:2,C:3,D:4,E:5,F:6,G:7,H:8,J:1,K:2,L:3,M:4,N:5,P:7,R:9,S:2,T:3,U:4,V:5,W:6,X:7,Y:8,Z:9},w=[8,7,6,5,4,3,2,10,0,9,8,7,6,5,4,3,2];let s=0;for(let i=0;i<17;i++){const c=v[i];s+=(/\d/.test(c)?+c:tr[c])*w[i];}const r=s%11;return (r===10?"X":String(r))===v[8];}
function vinDecode(v){
  v=key(v);if(!/^[A-HJ-NPR-Z0-9]{17}$/.test(v)||!/\d/.test(v)||!/[A-Z]/.test(v))return null;
  const wmi=v.slice(0,3),make=WMI[wmi]||null;if(!make)return null;
  const out={vin:v,wmi,make,model:null,year:null,serial:v.slice(11),checkOk:vinCheck(v)};
  if(/^(WVW|WV1|WV2|WAU|WUA|TMB|VSS)$/.test(wmi))out.model=VIN_VAG[v.slice(6,8)]||null;
  if(/^(ZFA|ZFC|NM4)$/.test(wmi))out.model=VIN_FIAT[v.slice(3,6)]||null;
  if(YEAR_OK.test(wmi))out.year=vinYear(v[9]);
  return out;
}
function findVins(U){const out=[];for(const m of U.matchAll(/(?<![A-Z0-9])([A-HJ-NPR-Z0-9]{17})(?![A-Z0-9])/g)){const d=vinDecode(m[1]);if(d&&!out.some(o=>o.vin===d.vin))out.push(d);}
  // "VIN: WVW ZZZ 1K Z8W 123456" gibi boşluklu yazımlar
  for(const m of U.matchAll(/\b(?:VIN|SASI(?: NO)?|SASE|CHASSIS|FIN)\s*[:.#]?\s*([A-Z0-9][A-Z0-9 \-]{15,24})/g)){const d=vinDecode(m[1].replace(/[ \-]/g,"").slice(0,17));if(d&&!out.some(o=>o.vin===d.vin))out.push(d);}
  return out;}

/* ---------- Motor kodları ---------- */
// [desen, motor, marka, araçlar]
const ENG=[
 [/K9K/,"1.5 dCi dizel","Renault / Dacia / Nissan","Clio, Symbol, Megane, Fluence, Kangoo, Logan, Sandero, Duster, Qashqai, Juke"],
 [/K4M/,"1.6 16V benzinli","Renault / Dacia","Clio, Symbol, Megane, Fluence, Scenic, Logan, Duster"],
 [/K7J/,"1.4 8V benzinli","Renault / Dacia","Clio Symbol, Logan, Sandero"],[/K7M/,"1.6 8V benzinli","Renault / Dacia","Clio, Symbol, Kangoo, Logan, Sandero"],
 [/D4F(?![BCE])/,"1.2 16V benzinli","Renault","Clio, Symbol, Twingo, Kangoo"],[/H4M/,"1.6 16V benzinli","Renault / Nissan","Megane IV, Fluence, Talisman, Qashqai, Juke"],
 [/H5F/,"1.2 TCe benzinli","Renault / Dacia / Nissan","Clio IV, Megane III/IV, Captur, Kadjar, Kangoo, Qashqai"],[/H5H/,"1.3 TCe benzinli","Renault / Dacia / Nissan / Mercedes","Megane IV, Captur II, Kadjar, Duster II, Qashqai, Mercedes A/B (M282)"],
 [/H4D/,"1.0 SCe benzinli","Renault / Dacia","Clio V, Sandero, Logan"],[/H4B/,"0.9 TCe benzinli","Renault / Dacia","Clio IV, Captur, Sandero"],[/H4J/,"1.4 TCe benzinli","Renault","Megane III, Scenic III"],
 [/R9M/,"1.6 dCi dizel","Renault / Nissan / Opel","Megane, Scenic, Kadjar, Talisman, Trafic, Qashqai, Vivaro"],[/M9R/,"2.0 dCi dizel","Renault / Nissan / Opel","Laguna, Trafic, Koleos, Qashqai, X-Trail, Vivaro"],
 [/F4R/,"2.0 16V benzinli","Renault / Dacia","Megane, Laguna, Duster"],[/F9Q/,"1.9 dCi dizel","Renault","Megane II, Laguna, Trafic, Kangoo"],[/G9U/,"2.5 dCi dizel","Renault / Opel","Trafic, Master, Vivaro, Movano"],
 [/(?:CAY[A-E]|CLH[AB]|CRK[AB]|CXX[AB]|DGT[A-E]|DDY[A-C])/,"1.6 TDI dizel","VW / Audi / Skoda / Seat","Golf, Jetta, Passat, Caddy, Polo, Octavia, Leon, A3"],
 [/(?:CFF[A-E]|CBA[AB]|CBB[AB]|CFH[CF]|CUN[A-C]|DFG[AC]|DBG[AC]|CRL[BC])/,"2.0 TDI dizel","VW / Audi / Skoda / Seat","Golf, Passat, Tiguan, Caddy, Transporter, Octavia, Superb, A4"],
 [/(?:BXE|BKC|BLS|BJB|BRU|BKD|BMM|AXR|ASZ|ATD)/,"1.9 / 2.0 TDI (PD) dizel","VW / Audi / Skoda / Seat","Golf V, Jetta, Passat B6, Caddy, Octavia II, Leon"],
 [/(?:CBZ[AB]|CJZ[A-D]|CYV[AB])/,"1.2 TSI benzinli","VW / Audi / Skoda / Seat","Polo, Golf, Caddy, Fabia, Octavia, Ibiza, Leon"],
 [/(?:CAX[AC]|CTH[A-E]|CAV[A-G]|CZC[AB]|CZD[AB]|CZE[A-C]|CPT[AB])/,"1.4 TSI benzinli","VW / Audi / Skoda / Seat","Golf, Jetta, Passat, Tiguan, Polo, Octavia, Superb, Leon, A3"],
 [/(?:DAD[AB]|DPC[AB]|DXD[AB])/,"1.5 TSI evo benzinli","VW / Audi / Skoda / Seat","Golf VII/VIII, Passat B8, T-Roc, Octavia, Karoq, Leon"],
 [/(?:CHZ[A-L]|DKR[AF]|DLA[AC])/,"1.0 TSI benzinli","VW / Audi / Skoda / Seat","Polo, Golf, T-Roc, Fabia, Octavia, Ibiza, Arona"],
 [/(?:BSE|BSF|CCSA|CWV[AB]|BGU|CFNA|CLSA)/,"1.6 MPI benzinli","VW / Skoda / Seat","Golf, Jetta, Caddy, Polo, Octavia, Leon"],
 [/(?:BUD|BCA|CGG[AB]|BXW|BKY)/,"1.4 16V benzinli","VW / Skoda / Seat","Golf, Polo, Caddy, Fabia, Ibiza"],
 [/DV6[A-Z0-9]{0,6}|9H[XYZPR]|BH[XYZ]/,"1.6 HDi / BlueHDi dizel","Peugeot / Citroën / Ford / Volvo / Mini","206, 207, 208, 301, 308, 2008, 3008, Partner, Berlingo, C3, C4, C-Elysee, Focus, Fiesta"],
 [/DV4[A-Z0-9]{0,5}|8H[XZ]/,"1.4 HDi dizel","Peugeot / Citroën / Ford","206, 207, C2, C3, Fiesta"],[/DV5[A-Z0-9]{0,5}/,"1.5 BlueHDi dizel","Peugeot / Citroën / Opel","208, 308, 2008, 3008, Rifter, Berlingo, C4, Corsa F, Astra L"],
 [/DW10[A-Z0-9]{0,6}|RH[RFE]/,"2.0 HDi dizel","Peugeot / Citroën","307, 308, 407, 508, Expert, Jumpy, C4, C5"],[/EP6[A-Z0-9]{0,5}/,"1.6 VTi / THP benzinli","Peugeot / Citroën / Mini","207, 208, 308, 3008, C4, Mini R56"],
 [/EB2[A-Z0-9]{0,5}/,"1.2 PureTech benzinli","Peugeot / Citroën / Opel","208, 2008, 301, 308, C3, C-Elysee, Corsa F"],[/TU3[A-Z0-9]{0,4}|TU5[A-Z0-9]{0,4}/,"1.4 / 1.6 TU benzinli","Peugeot / Citroën","206, 207, 307, Partner, Berlingo, C3"],
 [/G4F[ACDGJ]/,"1.4 / 1.6 Gamma benzinli","Hyundai / Kia","Accent Blue, i20, i30, Elantra, Rio, Ceed"],[/G4L[ACE]|G3LA/,"1.0–1.4 Kappa benzinli","Hyundai / Kia","i10, i20, Accent Blue, Picanto, Rio"],
 [/D4F[BCE]/,"1.4 / 1.6 CRDi dizel","Hyundai / Kia","Accent Blue, i20, i30, Elantra, Tucson, Rio, Ceed, Sportage"],[/D4HA|D4HB/,"2.0 / 2.2 CRDi dizel","Hyundai / Kia","Tucson, Santa Fe, Sportage, Sorento"],
 [/D4CB/,"2.5 CRDi dizel","Hyundai / Kia","H-1 / Starex, Sorento, K2500"],[/G4E[CE]/,"1.4 / 1.5 Alpha benzinli","Hyundai","Accent Admire / Era, Getz"],[/G4N[AB]|G4KD/,"2.0 benzinli","Hyundai / Kia","Elantra, Tucson, ix35, Sportage"],
 [/1ZR-F[AE]{1,2}/,"1.6 benzinli","Toyota","Corolla, Auris, Verso"],[/2ZR-FXE/,"1.8 hibrit","Toyota","C-HR, Corolla, Auris, Prius"],[/2ZR-FA?E/,"1.8 benzinli","Toyota","Corolla, Auris"],[/1NR-FE/,"1.33 benzinli","Toyota","Yaris, Auris, Corolla"],
 [/1ND-TV/,"1.4 D-4D dizel","Toyota / Mini","Yaris, Auris, Corolla, Verso"],[/1KD-FTV/,"3.0 D-4D dizel","Toyota","Hilux, Land Cruiser"],[/2KD-FTV/,"2.5 D-4D dizel","Toyota","Hilux, Hiace"],[/2GD-FTV/,"2.4 D-4D dizel","Toyota","Hilux (2015-)"],
 [/1GD-FTV/,"2.8 D-4D dizel","Toyota","Hilux, Land Cruiser Prado"],[/1KR-FE/,"1.0 benzinli","Toyota / Peugeot / Citroën","Aygo, Yaris, 107, C1"],[/[34]ZZ-FE/,"1.4 / 1.6 benzinli","Toyota","Corolla, Auris"],
 [/L13[AZB]\d?/,"1.3 i-VTEC benzinli","Honda","Jazz, City"],[/L15[ABZ]\d?/,"1.5 i-VTEC / Turbo benzinli","Honda","Jazz, City, Civic X"],[/R18[AZ]\d?/,"1.8 i-VTEC benzinli","Honda","Civic VIII/IX"],[/N16A\d?/,"1.6 i-DTEC dizel","Honda","Civic IX/X, CR-V"],
 [/[ABZ]1[3-9]DT[A-Z]/,"CDTI dizel","Opel","Corsa, Astra, Meriva, Combo, Insignia, Zafira"],[/[ABZ]1[0-8](?:XE[A-Z]|NE[TLF]|XEP)/,"benzinli","Opel","Corsa, Astra, Meriva, Insignia, Zafira"],[/[AB]20DT[A-Z]/,"2.0 CDTI dizel","Opel","Insignia, Astra J, Zafira C"],
 [/199A[23]000|199B[14]000|223A9000/,"1.3 Multijet dizel","Fiat / Opel","Doblo, Fiorino, Linea, Punto, Egea, Corsa, Combo"],[/350A1000/,"1.4 8V Fire benzinli","Fiat","Punto, Linea, Fiorino, Doblo"],[/55266963|46341162/,"1.3 Multijet dizel","Fiat","Egea, Doblo"],
 [/OM\s?651/,"2.1 / 2.2 CDI dizel","Mercedes-Benz","C, E, Sprinter, Vito, Viano"],[/OM\s?646/,"2.2 CDI dizel","Mercedes-Benz","C, E, Sprinter, Vito"],[/OM\s?642/,"3.0 V6 CDI dizel","Mercedes-Benz","E, ML, Sprinter"],[/OM\s?654/,"2.0 dizel","Mercedes-Benz","C, E, Vito"],
 [/OM\s?607/,"1.5 dCi dizel (Renault K9K)","Mercedes-Benz","A, B, CLA, Citan"],[/OM\s?611|OM\s?612/,"2.2 / 2.7 CDI dizel","Mercedes-Benz","C, E, Sprinter, Vito"],[/M\s?27[0124]/,"benzinli (M27x)","Mercedes-Benz","A, B, C, E"],
 [/[BN]4[67]D?\d{0,2}|[BN]57|[MN]47|M57|N20|B48|B38|N13|N4[36]|N52|N5[45]|B58/,"BMW motoru","BMW / Mini","1, 3, 5 Serisi, X1, X3, X5, Mini"],
];
// Triger tipi: sadece kesin bilinen motorlar (bilinmeyende hiçbir şey söylenmez)
const TIMING=[
 ["kayış",/^(K9K|K4M|K7J|K7M|D4F(?![A-Z])|F4R|F9Q|OM607|CAY|CLH|CRK|CXX|DGT|DDY|CFF|CBA|CBB|CFH|CUN|DFG|DBG|CRL|BXE|BKC|BLS|BJB|BRU|BKD|BMM|AXR|ASZ|ATD|CJZ|CYV|CZC|CZD|CZE|CPT|DAD|DPC|DXD|CHZ|DKR|DLA|CWV|BSE|BSF|DV6|9H[XYZPR]|BH[XYZ]|DV4|8H[XZ]|DW10|RH[RFE]|TU3|TU5|350A1000|[AZ]16XER|G4E[CE]|1KD|2KD)/],
 ["yağ içi kayış",/^EB2/],
 ["zincir",/^(H5F|H5H|H4D|H4B|H4M|H4J|CBZ|CAX|CTH|CAV|EP6|1ZR|2ZR|1NR|1KR|2GD|1GD|L13|L15|R18|N16|[AZ]13DT|199A|199B|223A9000|55266963|46341162|OM\s?6(?:51|46|42|54)|M27|[BN]4[67]|[BN]57|N20|B48|B38|N13|G4F|G4L|G3LA|D4F[BCE]|D4H|G4KD|G4N|Z14XEP|A14XER|A14NET)/],
];
function timingOf(code){const k=key(code);for(const [kind,re] of TIMING)if(re.test(k))return kind;return null;}
function findEngines(U){
  const out=[];const ctx=/MOTOR|ENGINE|MOTEUR|MOT KOD|MOTORKENN/.test(U);
  for(const [re,name,make,models] of ENG){
    for(const m of U.matchAll(new RegExp("(?<![A-Z0-9])("+re.source+")(?![A-Z0-9])","g"))){
      const c=m[1].replace(/\s/g,"");
      if(c.length<=3&&/^[BMN]\d\d$/.test(c)&&!ctx&&!/BMW|MINI/.test(U))continue; // N47, B47 gibi kısa kodlar bağlam ister
      if(/^M27/.test(c)&&!ctx&&!/MERCEDES|BENZ/.test(U))continue;
      if(/^[ABZ]1\d/.test(c)&&!ctx&&!/OPEL|VAUXHALL|CHEVROLET/.test(U))continue;
      if(/^(9H|8H|BH|RH)/.test(c)&&!ctx&&!/PEUGEOT|CITROEN|HDI/.test(U))continue;
      if(/^[A-Z]{3,4}$/.test(c)&&!ctx&&!/VW|VOLKSWAGEN|AUDI|SKODA|SEAT|TDI|TSI|MPI/.test(U))continue; // BXE, CAYC…
      if(!out.some(o=>o.code===c))out.push({code:c,name,make,models});
    }
  }
  return out;
}

/* ---------- Ruhsat okuma (plaka, marka-model, model yılı, şasi, motor, yakıt) ---------- */
function engineFromNo(no){ // ruhsattaki motor no çoğu zaman motor koduyla başlar: K9KB608R123456, CAY123456
  const k=key(no);if(!k)return null;
  for(const [re,name,make,models] of ENG){const m=k.match(new RegExp("^("+re.source+")"));if(m&&m[1].length>=3)return {code:m[1],name,make,models};}
  // VW grubu motor no'su kodun ilk 3 harfiyle başlar (CAY 123456 → CAY? = 1.6 TDI)
  if(/^[A-Z]{3}\d/.test(k))for(const [re,name,make,models] of ENG){if(!/VW/.test(make))continue;for(const x of "ABCDEFGHJKL"){if(new RegExp("^(?:"+re.source+")$").test(k.slice(0,3)+x))return {code:k.slice(0,3),name,make,models};}}
  return null;
}
function ruhsat(text){
  const raw=String(text||""),U=prep(raw),lines=U.split(/\n/).map(l=>l.trim()).filter(Boolean),out={};
  const after=(label,re,span=3)=>{for(let i=0;i<lines.length;i++){const L=lines[i];const j=L.search(label);if(j<0)continue;
    const tail=[L.slice(j).replace(label,""),...lines.slice(i+1,i+span)].join("\n");const m=tail.match(re);if(m)return m;}return null;};
  const PLATE=/\b(0[1-9]|[1-7]\d|8[01])\s?([A-Z]{1,3})\s?(\d{2,5})\b/;
  const okPlate=m=>m&&((m[2].length===1&&m[3].length>=4)||(m[2].length===2&&m[3].length>=3&&m[3].length<=4)||(m[2].length===3&&m[3].length>=2&&m[3].length<=3));
  let pm=after(/PLAKA|\(A\)/,PLATE);if(!okPlate(pm)){pm=null;for(const L of lines){const m=L.match(PLATE);if(okPlate(m)&&!/\d{2}[.\/]\d{2}[.\/]\d{4}/.test(L)){pm=m;break;}}}
  if(pm)out.plate=`${pm[1]} ${pm[2]} ${pm[3]}`;
  const ym=after(/MODEL\s?YIL|\(D\.?4\)/,/\b(19[89]\d|20[0-3]\d)\b/);if(ym)out.year=ym[1];
  const vins=findVins(U);if(vins[0]){out.vin=vins[0].vin;out.vinInfo=vins[0];if(!out.year&&vins[0].year)out.year=String(vins[0].year);}
  const en=after(/(?:\(P\.?5\)\s*)?MOTOR\s?(?:NO|NUMARASI)\s*[:.]?|\(P\.?5\)/,/([A-Z0-9][A-Z0-9 \-]{4,20})/);
  if(en){out.engineNo=en[1].split(/\s(?:YAKIT|RENK|TIPI?|SASE|SASI|MODEL|MARKA|TICARI|PLAKA|CINSI)\b/)[0].trim().split(/\s{2,}|\n/)[0];out.engine=engineFromNo(out.engineNo);}
  if(!out.engine){const e=findEngines(U)[0];if(e)out.engine=e;}
  const fuel=/ELEKTRIK/.test(U)?"Elektrik":/HIBRIT|HYBRID/.test(U)?"Hibrit":/LPG/.test(U)?"LPG":/DIZEL|MOTORIN|DIESEL/.test(U)?"Dizel":/BENZIN|GASOLINE|PETROL/.test(U)?"Benzin":null;
  if(fuel)out.fuel=fuel;else if(out.engine)out.fuel=/dizel/i.test(out.engine.name)?"Dizel":/hibrit/i.test(out.engine.name)?"Hibrit":/benzin/i.test(out.engine.name)?"Benzin":undefined;
  let v=vehicles(raw);
  if(out.year&&v[0]&&!v[0].gen){const e=VDB.find(q=>q.make===v[0].make&&q.model===v[0].model);const g=e&&e.gens.find(g=>g.from&&+out.year>=g.from&&(!g.to||+out.year<=g.to));if(g){v[0].gen=g.code;}}
  if(v[0]){out.make=v[0].make;out.model=v[0].model;out.gen=v[0].gen||"";}
  else if(out.vinInfo&&out.vinInfo.model){const mm=out.vinInfo.model.split(" / ")[0].split(" ");out.make=mm[0]==="VW"?"Volkswagen":mm[0];out.model=mm.slice(1).join(" ").replace(/\s+(I|II|III|IV|V|VI|VII|VIII|[0-9][A-Z0-9]?|B\d|C\d)(\/.*)?$/,"");}
  else{const mk=after(/MARKAS/,/([A-Z][A-Z\- ]{1,20})/,2),tn=after(/TICARI\s?ADI/,/([A-Z0-9][A-Z0-9\- .]{1,24})/,2);
    if(mk)out.make=mk[1].trim().split(/\s{2,}/)[0].toLowerCase().replace(/(^|[ -])\p{L}/gu,c=>c.toUpperCase());
    if(tn)out.model=tn[1].trim().split(/\s+/)[0].toLowerCase().replace(/^\p{L}/u,c=>c.toUpperCase());
    if(!out.make&&out.vinInfo)out.make=out.vinInfo.make.replace(/\s*\(.*\)$/,"").replace(/^Tofaş$/,"Fiat");}
  out.carName=[out.make,out.model].filter(Boolean).join(" ");
  return out;
}

/* ---------- Parça araca uyuyor mu? (ürünün "uyumlu araçlar" yazısı ↔ iş emrindeki araç) ---------- */
const VMEMO=new Map();
function vehMemo(t){t=String(t||"");if(!VMEMO.has(t)){if(VMEMO.size>3000)VMEMO.clear();VMEMO.set(t,vehicles(t));}return VMEMO.get(t);}
function genForYear(make,model,year){const e=VDB.find(q=>q.make===make&&q.model===model);return e&&year?(e.gens.find(g=>g.from&&+year>=g.from&&(!g.to||+year<=g.to))||null):null;}
// 2: kasa/yıl da tutuyor · 1: model tutuyor (kasa belirsiz) · 0: uymuyor ya da bilinmiyor
function fitScore(vehText,carName,year){
  const car=vehMemo(carName)[0];if(!car)return 0;
  const cg=car.gen||(genForYear(car.make,car.model,year)||{}).code||"";
  let best=0;
  for(const v of vehMemo(vehText)){
    if(v.make!==car.make||v.model!==car.model)continue;
    if(v.gen&&cg){if(v.gen===cg)return 2;continue;}
    const m=String(v.years||"").match(/(\d{4})\D+(\d{4})?/);
    if(m&&year){if(+year>=+m[1]-1&&(!m[2]||+year<=+m[2]))best=Math.max(best,2);continue;}
    best=Math.max(best,1);
  }
  return best;
}

/* ---------- Ana çözümleme ---------- */
function decode(text){
  const raw=String(text||""),U=prep(raw),seen=new Set(),res={eans:[],badEans:[],parts:[],oes:[],universal:[],vehicles:[],brands:brandsIn(U)};
  // EAN-13 / EAN-8 / UPC-A
  for(const m of U.matchAll(/(?<![0-9])(\d[\d ]{6,16}\d)(?![0-9])/g)){
    const d=m[1].replace(/ /g,"");if(![8,12,13].includes(d.length)||seen.has(d))continue;
    if(d.length===8&&!/EAN|GTIN|BARKOD|BARCODE/.test(U))continue;
    const f=eanFix(d.length===12?"0"+d:d);if(!f){if(d.length===13&&!res.badEans.includes(d))res.badEans.push(d);continue;}
    const c=f.code;seen.add(d);seen.add(c);
    res.eans.push({code:c,fixed:f.fixed,read:d,country:c.length===13?gs1Country(c):null,brand:eanBrand(c)});
  }
  const used=new Set();
  const take=(s,e)=>{for(let i=s;i<e;i++)if(used.has(i))return false;for(let i=s;i<e;i++)used.add(i);return true;};
  // Yan sanayi numaraları (markası kutuda yazıyorsa öncelik ona)
  const rules=[...AFTER].sort((a,b)=>(res.brands.includes(b[0])?1:0)-(res.brands.includes(a[0])?1:0));
  for(const [brand,re,tk0] of rules){
    const g=new RegExp(re.source,"g");
    for(const m of U.matchAll(g)){
      const code=m[0].trim();if(seen.has(key(code)))continue;
      const generic=/^\d+$/.test(key(code))&&!/\s/.test(code);
      const x=typeof tk0==="function"?tk0(code.replace(/\s/g,"")):{type:tk0},tk=x.type;
      if((tk0===null||AMBIG.includes(brand)||generic||(brand==="Delphi"&&/^T[CA]/.test(key(code))))&&!res.brands.includes(brand))continue; // belirsiz desenler sadece marka yazıyorsa
      const pre=key(code).replace(/\d.*$/,"");
      if(!res.brands.includes(brand)&&pre.length<=2){ // kısa önekler (W, C, DF, OX…) ancak marka ya da ilgili kelime varsa
        const ctx={Filtron:/FILT/,"Mann-Filter":/FILT/,Mahle:/FILT/,Hengst:/FILT/,TRW:/BRAKE|BREMS|FREN|DISC|DISK|PAD|BALATA/,Delphi:/BRAKE|BREMS|FREN|DISC|DISK|PAD|BALATA|ARM|ROD|SALINCAK|ROT/,NGK:/SPARK|BUJI|ZUND/,Denso:/SPARK|BUJI|ZUND|LAMBDA|OXYGEN/,Japanparts:/FILT|BRAKE|FREN|PAD|DISC|DISK|BALATA/}[brand];
        if(ctx&&!ctx.test(U))continue;
      }
      if((brand==="NGK"||brand==="Denso")&&!res.brands.includes(brand)&&!/SPARK|BUJI|ZUND|BOUGIE|LAMBDA|OXYGEN/.test(U))continue;
      if(brand==="Japanparts"&&!res.brands.includes(brand)&&!/FILT|BRAKE|FREN|PAD|DISC|DISK|BALATA/.test(U))continue;
      if(res.eans.some(e=>e.code.includes(key(code))))continue;
      if(!take(m.index,m.index+m[0].length))continue;
      seen.add(key(code));
      res.parts.push({brand,code,type:ty(tk),brandOnBox:res.brands.includes(brand),carBrand:x.carBrand||null});
    }
  }
  // OE numaraları
  for(const r of OE_RULES){
    for(const m of U.matchAll(new RegExp(r.re.source,"g"))){
      if(used.has(m.index))continue;const k=key(m[0]);if(seen.has(k)||res.eans.some(e=>e.code.includes(k)))continue;
      const x=r.fn(m);if(!x)continue;
      seen.add(k);take(m.index,m.index+m[0].length);
      res.oes.push({carBrand:r.brand,code:x.code,type:ty(x.type),group:x.group||null,model:x.model||null});
    }
  }
  for(const r of OE_PLAIN){if(!r.words.test(U)||!/\bOE\b|\bOEM\b|ORIJINAL|ORIGINAL|REPLACES|ERSETZT|VERGLEICH/.test(U))continue;for(const m of U.matchAll(r.re)){const k=key(m[0]);if(seen.has(k)||used.has(m.index)||res.eans.some(e=>e.code.includes(k)))continue;seen.add(k);take(m.index,m.index+m[0].length);res.oes.push({carBrand:r.brand,code:m[1].replace(/\s/g,""),type:null});}}
  // "OE:" etiketinin yanındaki, markası belirsiz numaralar
  for(const m of U.matchAll(/\b(?:OE|OEM|REPLACES OE|OE[- ]?NR|VERGLEICHSNUMMER|ORIJINAL NO)\s*[:.#]?\s*((?:[0-9A-Z][0-9A-Z .\-\/]{4,18}[0-9A-Z](?:\s*[,;\/]\s*)?){1,4})/g)){
    for(const c0 of m[1].split(/\s*[,;]\s*|\s\/\s/)){const c=c0.trim();const k=key(c);if(k.length<5||!/\d/.test(k)||seen.has(k)||res.eans.some(e=>e.code.includes(k))||res.parts.some(p=>key(p.code)===k))continue;
      if((c.match(/\b[A-Z]{3,}\b/g)||[]).length>=1&&!/^[A-Z]{1,3}\s?\d/.test(c))continue;
      seen.add(k);res.oes.push({carBrand:"Belirsiz",code:c,type:null,...classifyKey(k)});}
  }
  res.universal=universal(U);
  res.vehicles=vehicles(raw);
  res.vins=findVins(U);
  // Şasiden çıkan yıl, kasası belirsiz araca kasa seçtirir
  for(const v of res.vins)if(v.year)for(const x of res.vehicles)if(!x.gen&&v.make.includes(x.make.split("-")[0])){const e=VDB.find(q=>q.make===x.make&&q.model===x.model);const g=e&&e.gens.find(g=>g.from&&v.year>=g.from&&(!g.to||v.year<=g.to));if(g){x.gen=g.code;x.years=`${g.from||""}–${g.to||""}`;}}
  res.engines=findEngines(U).filter(e=>!res.parts.some(p=>key(p.code).includes(e.code))&&!res.oes.some(o=>key(o.code).includes(e.code))&&!res.vins.some(v=>v.vin.includes(e.code)));
  // Özet: en güvenilir tür / marka / numara
  res.kwType=kwType(U);
  const cand=[...(res.kwType?[{t:res.kwType,w:2}]:[]),...res.parts.filter(p=>p.type).map(p=>({t:p.type,w:p.brandOnBox?5:3,src:p})),...res.oes.filter(o=>o.type).map(o=>({t:o.type,w:2,src:o})),...res.universal.map(u=>({t:u.type,w:2,src:u}))];
  const score=new Map();cand.forEach(c=>{const k=c.t.name;score.set(k,{t:c.t,w:(score.get(k)?.w||0)+c.w});});
  let best=[...score.values()].sort((a,b)=>b.w-a.w)[0];
  const REFINE={pad:["padF","padR"],disc:["discF","discR"]}; // numara "balata" der, kutu "ön" diyorsa ön balata
  if(best&&res.kwType&&(REFINE[best.t.key]||[]).includes(res.kwType.key))best={t:res.kwType,w:best.w};
  const main=res.parts.find(p=>p.brandOnBox&&p.type)||res.parts.find(p=>p.type)||res.parts[0]||null;
  const eanB=res.eans.map(e=>e.brand).find(Boolean);
  const genuine=/GENUINE|ORIJINAL|ORIGINAL|OEM PART|MOBIS|MOTORCRAFT|MOPAR/.test(U);
  const oe1=res.oes.find(o=>o.carBrand!=="Belirsiz"&&o.type)||res.oes.find(o=>o.carBrand!=="Belirsiz")||null;
  const oemBrand=oe1?("Orijinal "+oe1.carBrand.split(" / ").slice(0,2).join("/")):null;
  res.summary={
    name:best?best.t.name:null,cat:best?best.t.cat:null,
    brand:main?main.brand:(eanB||(genuine&&oemBrand)||res.brands.find(b=>!/Motorcraft|Mopar|Mobis/.test(b))||(res.brands[0]&&genuine?res.brands[0]:null)||oemBrand||null),
    partNo:main?main.code:(res.universal[0]?res.universal[0].code:(oe1?oe1.code:null)),
    ean:res.eans[0]?res.eans[0].code:null,
    oe:res.oes.map(o=>o.code),
    carBrands:(a=>a.filter(b=>!a.some(c=>c!==b&&b.split(" / ").every(x=>c.split(" / ").includes(x)))))([...new Set([...res.oes.map(o=>o.carBrand),...res.parts.map(p=>p.carBrand)].filter(b=>b&&b!=="Belirsiz"))]),
    vin:res.vins[0]?res.vins[0].vin:null,
    vinInfo:res.vins[0]?[res.vins[0].make,res.vins[0].model,res.vins[0].year&&("model yılı "+res.vins[0].year)].filter(Boolean).join(" · "):null,
    engines:res.engines.map(e=>`${e.code} (${e.name}, ${e.make})`),
    vehicles:res.vehicles.map(v=>`${v.make} ${v.model}${v.gen?" "+v.gen:""}${v.years&&v.years!=="–"?` (${v.years})`:""}`),
    confidence:(main&&main.brandOnBox&&main.type)||(genuine&&oe1&&oe1.type)||(!best&&res.vins.some(v=>v.model))?"yüksek":best||res.vins.length||res.engines.length?"orta":"düşük"
  };
  return res;
}
const API={decode,fitScore,timingOf,vinDecode,findEngines,ruhsat,engineFromNo,vehicles,fixVehicleWords,eanCheck,eanFix,gs1Country,eanBrand,VDB,TYPES:T,prep};
if(typeof module!=="undefined"&&module.exports)module.exports=API;else root.PDB=API;
})(typeof window!=="undefined"?window:globalThis);
