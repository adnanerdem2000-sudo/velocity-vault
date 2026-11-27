const fs=require("fs");
const d={cars:require("./data/cars.json"),parts:require("./data/parts.json"),collections:require("./data/collections.json"),brands:require("./data/brands.json"),tracks:require("./data/tracks.json")};
fs.writeFileSync("data/bundle.js","window.VV_DATA="+JSON.stringify(d)+";\n");
console.log("bundle.js:",fs.statSync("data/bundle.js").size,"bytes");
