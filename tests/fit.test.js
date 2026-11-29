// Parça-araç uyumu: node tests/fit.test.js
const P=require("../www/partdb.js");let ok=0,bad=0;
const C=[
 ["Renault Fluence L30 (2009–2016), Renault Megane III BZ/DZ/KZ (2008–2016)","Renault Megane","2012",2],
 ["Renault Fluence L30 (2009–2016), Renault Megane III BZ/DZ/KZ (2008–2016)","Renault Megane","2018",0],
 ["Renault Fluence L30 (2009–2016)","Renault Clio","2015",0],
 ["Ford Focus II (2004–2011), C-Max","Ford Focus","2008",2],
 ["Ford Focus II (2004–2011)","Ford Focus","2014",0],
 ["Fiat Egea, Doblo","Fiat Egea","",2],
 ["Fiat Egea, Doblo","Fiat Egea","2019",2],
 ["VW Golf V, Golf VI, Jetta","Volkswagen Golf","2011",2],
 ["","Renault Clio","2015",0],
 ["Hyundai Accent Blue (2011–2018)","Hyundai Accent","2014",2],
 ["Hyundai Accent Blue (2011–2018)","Hyundai i20","2014",0],
];
for(const [v,c,y,e] of C){const g=P.fitScore(v,c,y);if(g===e)ok++;else{bad++;console.log("✗",v,"|",c,y,"beklenen",e,"gelen",g);}}
console.log(`\n${ok}/${ok+bad} geçti`);process.exit(bad?1:0);
