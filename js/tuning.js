/* Velocity Vault — görsel modifiye kataloğu: boya kaplaması, jant, body kit, kanat, kaput/tavan, geniş kasa, giydirme,
   cam filmi, neon, sürüş yüksekliği, egzoz. Fiyatlar, itibar kilitleri, doğrulama (çok oyunculuda gelen stil de buradan geçer). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.VVTuning = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var HEX = /^#[0-9a-f]{6}$/i;
  function o(id, name, price, rep, desc) { return { id: id, name: name, price: price || 0, rep: rep || 0, desc: desc || "" }; }
  var CATS = [
    { id: "finish", tab: "boya", name: "Boya kaplaması", opts: [o("gloss", "Parlak", 0), o("metallic", "Metalik", 900), o("pearl", "Sedef", 1600, 20), o("matte", "Mat", 1400), o("satin", "Saten", 1200), o("chrome", "Krom kaplama", 6500, 60)] },
    { id: "livery", tab: "boya", name: "Giydirme", opts: [o("none", "Yok", 0), o("stripes", "Yarış şeritleri", 800), o("side", "Yan şerit", 700), o("number", "Yarış numarası", 900), o("twotone", "Çift renk üst", 1200, 10)] },
    { id: "rim", tab: "jant", name: "Jant modeli", opts: [o("stock", "Orijinal", 0), o("sport5", "5 kollu spor", 1200), o("multi", "Çok kollu", 1500), o("mesh", "Ağ (BBS tipi)", 1800, 10), o("deepdish", "Derin çanak", 2200, 15), o("turbine", "Türbin", 2000, 20), o("split", "Çift kollu", 2600, 30)] },
    { id: "front", tab: "kit", name: "Ön tampon", opts: [o("stock", "Orijinal", 0), o("lip", "Ön lip", 900), o("splitter", "Splitter", 1500), o("aggressive", "Agresif kit", 2600, 15)] },
    { id: "side", tab: "kit", name: "Marşpiyel", opts: [o("stock", "Orijinal", 0), o("skirt", "Yan etek", 1100)] },
    { id: "rear", tab: "kit", name: "Arka tampon", opts: [o("stock", "Orijinal", 0), o("diffuser", "Difüzör", 1300)] },
    { id: "wing", tab: "kit", name: "Kanat", opts: [o("stock", "Orijinal", 0), o("lip", "Bagaj lip", 700), o("duck", "Ördek kuyruk", 1000), o("gt", "GT kanat", 2400, 15), o("swan", "Kuğu boyunlu", 3200, 35)] },
    { id: "hood", tab: "kit", name: "Kaput", opts: [o("stock", "Orijinal", 0), o("scoop", "Hava alığı", 900), o("vents", "Menfezli", 1200), o("carbon", "Karbon kaput", 1800, 10)] },
    { id: "roof", tab: "kit", name: "Tavan", opts: [o("stock", "Orijinal", 0), o("accent", "İkinci renk", 600), o("carbon", "Karbon tavan", 1500, 10), o("scoop", "Tavan alığı", 1100, 20)] },
    { id: "wide", tab: "kit", name: "Geniş kasa", opts: [o("off", "Orijinal", 0), o("on", "Geniş kasa kiti", 4800, 25)] },
    { id: "tint", tab: "stil", name: "Cam filmi", opts: [o("0", "Yok", 0), o("1", "Açık", 300), o("2", "Koyu", 450), o("3", "Limuzin", 600)] },
    { id: "neon", tab: "stil", name: "Alt neon", opts: [o("off", "Yok", 0), o("on", "Neon", 1500, 10)] },
    { id: "height", tab: "stil", name: "Sürüş yüksekliği", opts: [o("-2", "Yere basık", 1400, 10), o("-1", "Alçaltılmış", 900), o("0", "Orijinal", 0), o("1", "Yükseltilmiş", 900), o("2", "Arazi lifti", 1800, 10)] },
    { id: "exhaust", tab: "stil", name: "Egzoz ucu", opts: [o("stock", "Orijinal", 0), o("dual", "Çift çıkış", 800), o("quad", "Dörtlü", 1400), o("big", "Tek büyük", 1100)] }
  ];
  var COLOR_PRICES = { paint: 1200, accent: 500, rimColor: 400, caliper: 300, neonColor: 150 };
  var COLOR_NAMES = { paint: "Ana renk", accent: "İkinci renk", rimColor: "Jant rengi", caliper: "Kaliper rengi", neonColor: "Neon rengi" };
  var PAINT_CATS = { finish: 1, livery: 1, roof: 1 }, PAINT_COLORS = { paint: 1, accent: 1 };
  var PALETTE = ["#c8102e", "#e34f4f", "#ff8c00", "#f2c230", "#e8e4d8", "#f4f4f2", "#dfe6ee", "#9fb3c8", "#5c6670", "#1b1d22", "#101418", "#1f2a44", "#1d4ed8", "#4fd8ff", "#2bb5a0", "#0b5d3b", "#7cc242", "#6a0dad", "#b46cff", "#ff3d6e", "#8c1c2b", "#6b4a2f", "#c9a66b", "#d2d6db"];
  var byId = {}; CATS.forEach(function (c) { byId[c.id] = c; c.byId = {}; c.opts.forEach(function (x) { c.byId[x.id] = x; }); });
  var DEFAULT = { finish: "gloss", livery: "none", rim: "stock", front: "stock", side: "stock", rear: "stock", wing: "stock", hood: "stock", roof: "stock", wide: "off", tint: "0", neon: "off", height: "0", exhaust: "stock", accent: null, rimColor: null, caliper: null, neonColor: "#4fd8ff" };

  function sanitize(s) { // her zaman tam ve geçerli bir stil döner
    var out = {}; s = s && typeof s === "object" ? s : {};
    CATS.forEach(function (c) { var v = s[c.id] == null ? DEFAULT[c.id] : String(s[c.id]); out[c.id] = c.byId[v] ? v : DEFAULT[c.id]; });
    ["accent", "rimColor", "caliper", "neonColor"].forEach(function (k) { out[k] = typeof s[k] === "string" && HEX.test(s[k]) ? s[k].toLowerCase() : DEFAULT[k]; });
    return out;
  }
  function isStock(s) { s = sanitize(s); return CATS.every(function (c) { return s[c.id] === DEFAULT[c.id]; }) && !s.accent && !s.rimColor && !s.caliper; }
  function compact(s) { // çok oyunculu yayın için: yalnız varsayılandan farklı alanlar
    s = sanitize(s); var out = {}; Object.keys(s).forEach(function (k) { if (s[k] !== DEFAULT[k]) out[k] = s[k]; }); return out;
  }
  // Bekleyen değişikliğin kalem kalem fiyatı. cur/next: {paint, wheel, style}
  function quote(cur, next, ctx) {
    ctx = ctx || {}; var rep = ctx.reputation || 0, paintMul = ctx.paintMul == null ? 1 : ctx.paintMul, lines = [], locked = [];
    var a = sanitize(cur.style), b = sanitize(next.style);
    CATS.forEach(function (c) {
      if (a[c.id] === b[c.id]) return; var opt = c.byId[b[c.id]], price = opt.price ? Math.round(opt.price * (PAINT_CATS[c.id] ? paintMul : 1)) : 150; // geri sökme işçiliği
      if (opt.rep > rep) locked.push({ cat: c.name, name: opt.name, rep: opt.rep });
      lines.push({ key: c.id, label: c.name + ": " + opt.name, price: price });
    });
    if ((cur.paint || "").toLowerCase() !== (next.paint || "").toLowerCase()) lines.push({ key: "paint", label: COLOR_NAMES.paint, price: Math.round(COLOR_PRICES.paint * paintMul) });
    if (cur.wheel !== next.wheel) lines.push({ key: "wheel", label: "Jant boyu: " + next.wheel + "\"", price: Math.round(800 * paintMul) });
    ["accent", "rimColor", "caliper", "neonColor"].forEach(function (k) { if (a[k] !== b[k] && b[k] && !(k === "neonColor" && b.neon === "off")) lines.push({ key: k, label: COLOR_NAMES[k], price: Math.round(COLOR_PRICES[k] * (PAINT_COLORS[k] ? paintMul : 1)) }); });
    var total = lines.reduce(function (t, l) { return t + l.price; }, 0);
    return { lines: lines, total: total, locked: locked };
  }
  // Uygula: oyun durumuna yazar (bakiye, araç, geçmiş). E: motor (fmt için)
  function apply(state, inst, next, ctx) {
    if (!inst) return { ok: false, reason: "Araç bulunamadı." };
    if (inst.isRestorationProject) return { ok: false, reason: "Proje araç önce restore edilmeli." };
    var q = quote({ paint: inst.paint, wheel: inst.wheel, style: inst.style }, next, Object.assign({ reputation: state.reputation }, ctx || {}));
    if (!q.lines.length) return { ok: false, reason: "Değişiklik yok." };
    if (q.locked.length) return { ok: false, reason: q.locked[0].name + " için itibar " + q.locked[0].rep + " gerekir." };
    if (state.balance < q.total) return { ok: false, reason: "Bakiye yetersiz (" + q.total + " gerekli)." };
    state.balance -= q.total;
    if (next.paint && HEX.test(next.paint)) inst.paint = next.paint.toLowerCase();
    if (next.wheel) inst.wheel = next.wheel;
    inst.style = sanitize(next.style);
    if (inst.paint && inst.condition) inst.condition.paint = Math.max(inst.condition.paint, q.lines.some(function (l) { return l.key === "paint" || l.key === "finish"; }) ? 100 : inst.condition.paint);
    inst.history = inst.history || []; inst.history.push({ week: state.week, event: "Modifiye atölyesi: " + q.lines.map(function (l) { return l.label; }).slice(0, 4).join(", ") + (q.lines.length > 4 ? " +" + (q.lines.length - 4) : "") });
    state.stats = state.stats || {}; state.stats.styled = (state.stats.styled || 0) + 1;
    state.log && state.log.unshift({ week: state.week, text: "Modifiye: " + q.lines.length + " değişiklik · " + q.total });
    return { ok: true, cost: q.total, lines: q.lines };
  }
  // Ön ayarlar: tek tıkla stil paketi
  var PRESETS = [
    { id: "street", name: "Sokak", style: { finish: "metallic", rim: "sport5", front: "lip", side: "skirt", tint: "1", height: "-1", exhaust: "dual" } },
    { id: "jdm", name: "JDM", style: { finish: "pearl", rim: "deepdish", front: "aggressive", side: "skirt", rear: "diffuser", wing: "gt", hood: "vents", tint: "2", height: "-2", neon: "on", neonColor: "#b46cff", exhaust: "big", caliper: "#d6232a" } },
    { id: "race", name: "Yarış", style: { finish: "gloss", livery: "number", rim: "split", front: "splitter", side: "skirt", rear: "diffuser", wing: "swan", hood: "carbon", roof: "carbon", wide: "on", height: "-2", exhaust: "quad", caliper: "#ffc43c" } },
    { id: "offroad", name: "Arazi", style: { finish: "matte", rim: "multi", height: "2", roof: "scoop", tint: "2", exhaust: "big" } },
    { id: "luxury", name: "Lüks", style: { finish: "pearl", rim: "turbine", tint: "3", livery: "none", rimColor: "#c9a66b" } }
  ];
  return { CATS: CATS, byId: byId, DEFAULT: DEFAULT, PALETTE: PALETTE, PRESETS: PRESETS, COLOR_PRICES: COLOR_PRICES, sanitize: sanitize, isStock: isStock, compact: compact, quote: quote, apply: apply };
});
