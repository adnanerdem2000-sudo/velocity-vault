const fs=require("fs"), VVArt=require("../js/carart.js");
const cars=require("../data/cars.json").filter(m=>!m.restorationOf), brands=require("../data/brands.json");
const handmade=new Set(require("../data/cars_handmade.json").map(c=>c.id));
const gen=cars.filter(c=>!handmade.has(c.id));
let h='<meta charset="utf-8"><style>body{background:#e9e7e2;font:11px system-ui;margin:10px}.g{display:grid;grid-template-columns:repeat(8,1fr);gap:6px}.c{background:#fff;border-radius:6px;padding:3px;text-align:center}svg{width:100%;height:auto}</style><div class="g">';
for(const m of gen){ h+='<div class="c">'+VVArt.render(m,null,brands)+'<div>'+m.brand+' '+m.model+' '+m.year+'</div></div>'; }
fs.writeFileSync("test/sheet.html",h+"</div>"); console.log("üretilen model:",gen.length);
