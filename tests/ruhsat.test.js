// Ruhsat okuma testleri: node tests/ruhsat.test.js
const P=require("../www/partdb.js");let ok=0,bad=0;
const C=[
 [`T.C. ARAÇ TESCİL BELGESİ\n(A) PLAKA\n34 ABC 123\n(D.1) MARKASI RENAULT\n(D.2) TİPİ CLIO\n(D.3) TİCARİ ADI CLIO 1.5 DCI JOY\n(D.4) MODEL YILI 2017\n(E) ŞASE NO VF15R0N0H57123456\n(P.5) MOTOR NO K9KB608R012345\n(P.3) YAKIT CİNSİ DİZEL\n(I) TESCİL TARİHİ 12.05.2017`,
  {plate:"34 ABC 123",year:"2017",carName:"Renault Clio",engine:"K9K",fuel:"Dizel",vin:"VF15R0N0H57123456"}],
 [`PLAKA: 06 FE 4521\nMARKASI: VOLKSWAGEN\nTİCARİ ADI: GOLF\nMODEL YILI: 2011\nŞASE NO: WVWZZZ1KZBW123456\nMOTOR NO: CAY 654321\nYAKIT CİNSİ: DİZEL`,
  {plate:"06 FE 4521",year:"2011",carName:"Volkswagen Golf",engine:"CAY",fuel:"Dizel",gen:"VI 5K"}],
 [`(A) 35 H 12345\n(D.1) FIAT\n(D.3) EGEA\n(D.4) 2019\n(E) NM4356000K1234567\n(P.5) 55266963123456\nDİZEL`,
  {plate:"35 H 12345",year:"2019",carName:"Fiat Egea",engine:"55266963",fuel:"Dizel"}],
 [`PLAKA 16 AB 1234 MARKASI HYUNDAI TICARI ADI ACCENT BLUE MODEL YILI 2014 SASE NO NLHBN51BAEZ123456 MOTOR NO G4FCDU123456 YAKIT BENZIN-LPG`,
  {plate:"16 AB 1234",year:"2014",engine:"G4FC",fuel:"LPG",engineNo:"G4FCDU123456"}],
 [`PLAKA 34 ZZ 999\nMARKASI TOYOTA\nTICARI ADI COROLLA\nMODEL YILI 2016\nMOTOR NO 1ZR1234567\nBENZIN`,{plate:"34 ZZ 999",carName:"Toyota Corolla",year:"2016",fuel:"Benzin"}],
 [`MARKASI DACIA TICARI ADI DUSTER MODEL YILI 2020 TESCIL 01.02.2020 ADRES 34 SOKAK NO 12`,{plate:undefined,carName:"Dacia Duster"}],
];
for(const [t,exp] of C){const r=P.ruhsat(t);for(const [k,v] of Object.entries(exp)){const got=k==="engine"?(r.engine&&r.engine.code):r[k];if(got===v)ok++;else{bad++;console.log("✗",k,"beklenen",v,"gelen",got,"|",t.slice(0,40));}}}
console.log(`\n${ok}/${ok+bad} geçti`);process.exit(bad?1:0);
