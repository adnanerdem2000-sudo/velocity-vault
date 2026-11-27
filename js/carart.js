/* Velocity Vault — prosedürel araç çizimi.
   Her araç 3B noktalardan (x: uzunluk, y: yükseklik, z: genişlik) izometrik projeksiyonla çizilir.
   Oyuncak/chibi oranlar: kısa dingil mesafesi, yüksek kabin, büyük tekerlek.
   Çeşitlilik = gövde tipi tabanı × marka tasarım dili × model özellikleri × modele özgü küçük sapmalar. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.VVArt = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var CA = 0.866, SA = 0.5;
  var VIEW_W = 260, VIEW_H = 190, CX = 130, CY = 132;

  // ---------- Renk yardımcıları ----------
  function hexToRgb(h) {
    h = h.replace("#", ""); if (h.length === 3) h = h.split("").map(function (c) { return c + c; }).join("");
    var n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgbToHex(r) {
    return "#" + r.map(function (v) { v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? "0" : "") + v.toString(16); }).join("");
  }
  function shade(hex, amt) { // amt: -1..1 (karart/aydınlat)
    var c = hexToRgb(hex);
    return rgbToHex(c.map(function (v) { return amt > 0 ? v + (255 - v) * amt : v * (1 + amt); }));
  }
  function hash(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function vary(seed, i, lo, hi) { // modele özgü deterministik sapma
    var v = ((hash(seed + ":" + i) % 1000) / 1000);
    return lo + (hi - lo) * v;
  }

  // ---------- Gövde tipi tabanları ----------
  // L uzunluk, W genişlik, g yerden yükseklik, hb kemer (kaput/bagaj) yüksekliği, hr tavan yüksekliği,
  // xs bagaj uzunluğu (arka cam başlangıcı), xr0/xr1 tavan başlangıç/bitiş, xw ön cam tabanı, r tekerlek yarıçapı
  var BODIES = {
    kei:     { L: 82,  W: 56, g: 9,  hb: 40, hr: 72, xs: 2,  xr0: 10, xr1: 60, xw: 70,  r: 17, doors: 2, roof: "box" },
    hatch:   { L: 92,  W: 58, g: 9,  hb: 42, hr: 70, xs: 4,  xr0: 16, xr1: 58, xw: 72,  r: 19, doors: 2, roof: "round" },
    sedan:   { L: 110, W: 60, g: 9,  hb: 42, hr: 68, xs: 22, xr0: 42, xr1: 74, xw: 86,  r: 19, doors: 2, roof: "round" },
    wagon:   { L: 112, W: 60, g: 9,  hb: 43, hr: 70, xs: 2,  xr0: 10, xr1: 74, xw: 88,  r: 19, doors: 2, roof: "box", rack: true },
    coupe:   { L: 108, W: 62, g: 8,  hb: 38, hr: 60, xs: 20, xr0: 44, xr1: 68, xw: 86,  r: 20, doors: 1, roof: "round" },
    muscle:  { L: 116, W: 64, g: 9,  hb: 40, hr: 60, xs: 14, xr0: 42, xr1: 66, xw: 86,  r: 21, doors: 1, roof: "fast", scoop: true },
    super:   { L: 114, W: 66, g: 6,  hb: 32, hr: 52, xs: 36, xr0: 54, xr1: 72, xw: 94,  r: 21, doors: 1, roof: "round", lip: true },
    hyper:   { L: 124, W: 68, g: 5,  hb: 30, hr: 50, xs: 40, xr0: 60, xr1: 80, xw: 104, r: 22, doors: 1, roof: "round", wing: true },
    race:    { L: 118, W: 68, g: 5,  hb: 30, hr: 50, xs: 34, xr0: 56, xr1: 74, xw: 98,  r: 21, doors: 1, roof: "round", wing: true, stripes: true, number: true },
    classic: { L: 104, W: 58, g: 10, hb: 40, hr: 58, xs: 22, xr0: 46, xr1: 62, xw: 76,  r: 19, doors: 1, roof: "soft", chrome: true },
    roadster:{ L: 98,  W: 58, g: 8,  hb: 36, hr: 48, xs: 24, xr0: 56, xr1: 66, xw: 70,  r: 19, doors: 1, roof: "open" },
    suv:     { L: 112, W: 64, g: 16, hb: 50, hr: 82, xs: 4,  xr0: 14, xr1: 76, xw: 90,  r: 22, doors: 2, roof: "box", rack: true },
    offroad: { L: 104, W: 64, g: 20, hb: 54, hr: 86, xs: 2,  xr0: 8,  xr1: 70, xw: 84,  r: 25, doors: 2, roof: "box", rack: true, spare: true },
    pickup:  { L: 124, W: 64, g: 15, hb: 50, hr: 82, bed: 52, xr0: 58, xr1: 90, xw: 100, r: 23, doors: 1, roof: "box" },
    van:     { L: 114, W: 64, g: 11, hb: 48, hr: 90, xs: 0,  xr0: 6,  xr1: 92, xw: 100, r: 20, doors: 2, roof: "box" },
    truck:   { L: 128, W: 66, g: 18, hb: 56, hr: 96, bed: 60, xr0: 66, xr1: 98, xw: 112, r: 24, doors: 1, roof: "box" }
  };

  // Marka tasarım dili: far, ızgara, jant, aksan
  var DEFAULT_BRAND = { light: "rect", grille: "bars", rim: 5, accent: "#c9ccd1", badge: "#dfe3e8" };

  function brandOf(brands, name) { return (brands && brands[name]) || DEFAULT_BRAND; }

  // ---------- Çizim ----------
  function render(model, inst, brands, opts) {
    opts = opts || {};
    var seed = model.id;
    var b = BODIES[model.body] || BODIES.sedan;
    var brand = brandOf(brands, model.brand);
    var paint = (inst && inst.paint) || model.visual.paletteDefault;
    var feats = (model.visual && model.visual.features) || [];
    var has = function (f) { return feats.indexOf(f) >= 0; };
    var wheelSize = inst ? inst.wheel : model.compat.wheelSizes[0];
    var bigWheels = wheelSize >= (model.compat.wheelSizes[model.compat.wheelSizes.length - 1]);

    // Modele özgü sapmalar: aynı gövde tipinde bile farklı oranlar
    var L = b.L * vary(seed, 1, 0.94, 1.06), W = b.W * vary(seed, 2, 0.96, 1.04);
    var g = b.g, hb = b.hb * vary(seed, 3, 0.95, 1.05), hr = b.hr * vary(seed, 4, 0.96, 1.04);
    var r = b.r + (bigWheels ? 1.5 : 0) + (has("bigwheels") ? 2 : 0);
    var sc = L / b.L;
    var xs = (b.xs !== undefined ? b.xs : 0) * sc, xr0 = b.xr0 * sc, xr1 = b.xr1 * sc, xw = b.xw * sc;
    if (has("lowroof")) hr -= 5;
    if (has("highroof")) hr += 6;
    if (has("lifted")) { g += 5; r += 2; }
    if (has("slammed")) g = Math.max(3, g - 4);
    var lift = has("lifted") ? 4 : 0;
    hb += lift; hr += lift;

    var ox = CX - ((L - W) * CA) / 2, oy = CY - ((L + W) * SA) / 2;
    function P(x, y, z) { return [ox + (x - z) * CA, oy + (x + z) * SA - y]; }
    function pts(arr) { return arr.map(function (p) { return p[0].toFixed(1) + "," + p[1].toFixed(1); }).join(" "); }
    function poly(points3, fill, extra) { return '<polygon points="' + pts(points3.map(function (p) { return P(p[0], p[1], p[2]); })) + '" fill="' + fill + '"' + (extra || "") + "/>"; }

    var side = paint, top = shade(paint, 0.28), front = shade(paint, -0.12), dark = shade(paint, -0.42), lower = shade(paint, -0.3);
    var glass = "#8fc3e6", glassDark = "#5f98c2", glassLite = "#cfe8f7";
    var tyre = "#20232a", rim = brand.rimColor || "#cfd3d8", rimDark = "#8a9099";
    var isEV = model.engine && model.engine.type === "elektrik";
    var stroke = ' stroke="rgba(10,12,18,.45)" stroke-width="1.1" stroke-linejoin="round"';

    // Üst profil (yan görünüş, x-y): arka tampon → tavan → ön tampon
    var upper = [];
    var hasBed = b.bed !== undefined;
    var bedEnd = hasBed ? b.bed * sc : 0;
    if (b.roof === "open") {
      // Roadster: kabin yok, sadece ön cam çerçevesi
      upper = [[0, hb], [xs, hb], [xw - 10, hb], [xw - 4, hr], [xw, hr], [xw + 4, hb], [L, hb]];
    } else if (hasBed) {
      var bedFloor = hb - 12;
      upper = [[0, hb], [1.5, hb], [1.5, bedFloor], [bedEnd - 1.5, bedFloor], [bedEnd - 1.5, hb], [bedEnd, hb], [bedEnd, hr], [xr1, hr], [xw, hb], [L, hb]];
    } else {
      var rearSteep = b.roof === "box";
      upper = [[0, hb], [xs, hb]];
      if (b.roof === "fast") { upper.push([xs + (xr0 - xs) * 0.55, hb + (hr - hb) * 0.75]); }
      else if (!rearSteep) { upper.push([xs + (xr0 - xs) * 0.5, hb + (hr - hb) * 0.62]); }
      upper.push([xr0, hr]);
      if (b.roof === "round" || b.roof === "soft") upper.push([(xr0 + xr1) / 2, hr + 2.5]);
      upper.push([xr1, hr]);
      upper.push([xr1 + (xw - xr1) * 0.5, hb + (hr - hb) * 0.5]);
      upper.push([xw, hb]);
      upper.push([L, hb]);
    }
    if (has("scoop") || b.scoop) { // kaput hava alığı için kaputa küçük tümsek
      var hx = xw + (L - xw) * 0.45;
      var idx = upper.length - 1;
      upper.splice(idx, 0, [hx - 7, hb], [hx - 5, hb + 4], [hx + 5, hb + 4], [hx + 7, hb]);
    }
    var profile = [[0, g]].concat(upper, [[L, g]]);

    var out = [];
    // Gölge
    out.push(poly([[-2, 0, -2], [L + 4, 0, -2], [L + 4, 0, W + 6], [-2, 0, W + 6]], "rgba(0,0,0,.22)"));

    // Tekerlekler
    var wr = r, wxR = wr + 6 * sc, wxF = L - wr - 8 * sc;
    function wheel(x, z, faceOut) {
      var c = P(x, wr, z);
      var s = '<g transform="matrix(' + CA + ' ' + SA + ' 0 -1 ' + c[0].toFixed(1) + ' ' + c[1].toFixed(1) + ')">';
      s += '<circle r="' + wr + '" fill="' + tyre + '"/>';
      if (faceOut) {
        if (b.chrome || has("whitewall")) s += '<circle r="' + (wr * 0.78) + '" fill="#e9e6dc"/>';
        s += '<circle r="' + (wr * 0.64) + '" fill="' + rim + '" stroke="' + rimDark + '" stroke-width="1"/>';
        var n = brand.rim || 5;
        for (var i = 0; i < n; i++) {
          var a = (i / n) * Math.PI * 2;
          s += '<line x1="0" y1="0" x2="' + (Math.cos(a) * wr * 0.52).toFixed(1) + '" y2="' + (Math.sin(a) * wr * 0.52).toFixed(1) + '" stroke="' + rimDark + '" stroke-width="' + (brand.rimWidth || 2.2) + '" stroke-linecap="round"/>';
        }
        s += '<circle r="' + (wr * 0.16) + '" fill="' + rimDark + '"/>';
      }
      return s + "</g>";
    }
    // Uzak taraf (z=0) tekerlekleri gövdeden önce
    out.push(wheel(wxR, -1, false));
    out.push(wheel(wxF, -1, false));

    // Üst yüzler (kuyruktan buruna), camlar dahil
    for (var i = 0; i < upper.length - 1; i++) {
      var a0 = upper[i], a1 = upper[i + 1];
      if (a0[0] === a1[0]) continue; // dikey adım: görünmez
      var rising = a1[1] > a0[1] + 0.5, falling = a1[1] < a0[1] - 0.5;
      var fill = top;
      var isGlass = false;
      if (hasBed && a0[0] >= 1 && a1[0] <= bedEnd - 1 && a0[1] < hb) fill = "#3a3d44"; // kasa tabanı
      else if (b.roof !== "open" && (rising && a1[1] > hb + 3 && a0[0] < xr0 + 1) || (falling && a0[1] > hb + 3 && a1[0] > xr1 - 1)) { fill = i % 2 ? glass : glassDark; isGlass = true; }
      if (b.roof === "open" && rising) { fill = glass; isGlass = true; }
      if (b.roof === "soft" && a0[1] >= hr - 0.1 && a1[1] >= hr - 0.1) fill = "#2b2622"; // bez tavan
      out.push(poly([[a0[0], a0[1], 0], [a1[0], a1[1], 0], [a1[0], a1[1], W], [a0[0], a0[1], W]], fill, isGlass ? ' stroke="rgba(10,12,18,.35)" stroke-width="1"' : stroke));
      if (isGlass) { // cam parlaması
        var mx0 = a0[0] + (a1[0] - a0[0]) * 0.15, mx1 = a0[0] + (a1[0] - a0[0]) * 0.45;
        var my0 = a0[1] + (a1[1] - a0[1]) * 0.15, my1 = a0[1] + (a1[1] - a0[1]) * 0.45;
        out.push(poly([[mx0, my0, W * 0.15], [mx1, my1, W * 0.15], [mx1, my1, W * 0.45], [mx0, my0, W * 0.45]], "rgba(255,255,255,.35)"));
      }
    }
    // Tavan rayları / çizgiler
    if ((b.rack || has("rack")) && b.roof === "box") {
      out.push(poly([[xr0 + 4, hr, 5], [xr1 - 4, hr, 5], [xr1 - 4, hr + 2.5, 5], [xr0 + 4, hr + 2.5, 5]], "#2a2d33"));
      out.push(poly([[xr0 + 4, hr, W - 5], [xr1 - 4, hr, W - 5], [xr1 - 4, hr + 2.5, W - 5], [xr0 + 4, hr + 2.5, W - 5]], "#2a2d33"));
    }
    if (b.stripes || has("stripes")) {
      var stripeCol = has("stripes-dark") ? "rgba(20,22,28,.8)" : "rgba(255,255,255,.85)";
      for (var k = 0; k < upper.length - 1; k++) {
        var s0 = upper[k], s1 = upper[k + 1]; if (s0[0] === s1[0]) continue;
        out.push(poly([[s0[0], s0[1] + 0.3, W * 0.38], [s1[0], s1[1] + 0.3, W * 0.38], [s1[0], s1[1] + 0.3, W * 0.46], [s0[0], s0[1] + 0.3, W * 0.46]], stripeCol));
        out.push(poly([[s0[0], s0[1] + 0.3, W * 0.54], [s1[0], s1[1] + 0.3, W * 0.54], [s1[0], s1[1] + 0.3, W * 0.62], [s0[0], s0[1] + 0.3, W * 0.62]], stripeCol));
      }
    }

    // Yan yüz (z = W)
    out.push(poly(profile.map(function (p) { return [p[0], p[1], W]; }), side, stroke));
    // Alt etek koyu bant
    out.push(poly([[0, g, W], [L, g, W], [L, g + 5, W], [0, g + 5, W]], lower));
    // Yan camlar
    if (b.roof !== "open") {
      var glassPts;
      if (hasBed) glassPts = [[bedEnd + 3, hb + 2], [bedEnd + 3, hr - 3], [xr1 - 2, hr - 3], [xw - 2, hb + 2]];
      else glassPts = [[xs + 3, hb + 2], [xr0 + 2, hr - 3], [xr1 - 2, hr - 3], [xw - 3, hb + 2]];
      if (b.roof === "soft") glassPts = [[xr0 + 1, hb + 2], [xr0 + 4, hr - 4], [xr1 - 3, hr - 4], [xw - 3, hb + 2]];
      out.push(poly(glassPts.map(function (p) { return [p[0], p[1], W + 0.2]; }), glass, ' stroke="rgba(10,12,18,.4)" stroke-width="1"'));
      // B direği
      if (b.doors === 2) {
        var bx = (glassPts[1][0] + glassPts[2][0]) / 2 + 2;
        out.push(poly([[bx - 1.2, hb + 2, W + 0.3], [bx + 1.2, hb + 2, W + 0.3], [bx + 1.2, hr - 3, W + 0.3], [bx - 1.2, hr - 3, W + 0.3]], dark));
      }
    } else { // roadster iç mekân
      out.push(poly([[xs + 6, hb, 6], [xw - 10, hb, 6], [xw - 10, hb, W - 6], [xs + 6, hb, W - 6]], "#2b2622"));
      out.push(poly([[xw - 18, hb, W * 0.55], [xw - 12, hb + 8, W * 0.55], [xw - 12, hb + 8, W * 0.9], [xw - 18, hb, W * 0.9]], "#1a1a1d")); // koltuk
    }
    // Kapı çizgileri ve kol
    var doorX = b.doors === 2 ? [xr0 + (xr1 - xr0) * 0.5 + 2, xw - 1] : [xw - 2];
    doorX.forEach(function (dx) {
      out.push('<line x1="' + P(dx, g + 5, W)[0].toFixed(1) + '" y1="' + P(dx, g + 5, W)[1].toFixed(1) + '" x2="' + P(dx, hb - 1, W)[0].toFixed(1) + '" y2="' + P(dx, hb - 1, W)[1].toFixed(1) + '" stroke="rgba(10,12,18,.35)" stroke-width="1"/>');
      out.push(poly([[dx - 9, hb - 7, W + 0.3], [dx - 3, hb - 7, W + 0.3], [dx - 3, hb - 5, W + 0.3], [dx - 9, hb - 5, W + 0.3]], dark));
    });
    // Yan etek / çamurluk kabartması
    if (has("widebody")) {
      out.push(poly([[0, g, W], [L, g, W], [L, g + 3, W + 3], [0, g + 3, W + 3]], dark));
    }
    // Tekerlek davlumbazları (koyu yay) sonra yakın tekerlekler
    function arch(x) {
      var c = P(x, wr + 1, W);
      return '<g transform="matrix(' + CA + ' ' + SA + ' 0 -1 ' + c[0].toFixed(1) + ' ' + c[1].toFixed(1) + ')"><circle r="' + (wr + 3.5) + '" fill="' + dark + '"/></g>';
    }
    out.push(arch(wxR)); out.push(arch(wxF));
    out.push(wheel(wxR, W + 2.5, true));
    out.push(wheel(wxF, W + 2.5, true));

    // Ön yüz (x = L)
    out.push(poly([[L, g, 0], [L, hb, 0], [L, hb, W], [L, g, W]], front, stroke));
    // Tampon
    var bumperCol = b.chrome ? "#d9dde3" : lower;
    out.push(poly([[L + 0.2, g, -1], [L + 0.2, g + 7, -1], [L + 0.2, g + 7, W + 1], [L + 0.2, g, W + 1]], bumperCol, stroke));
    if (has("splitter")) out.push(poly([[L + 0.3, g, -2], [L + 0.3, g + 2, -2], [L + 0.3, g + 2, W + 2], [L + 0.3, g, W + 2]], "#1d1f24"));
    // Plaka
    out.push(poly([[L + 0.4, g + 8, W * 0.38], [L + 0.4, g + 12, W * 0.38], [L + 0.4, g + 12, W * 0.62], [L + 0.4, g + 8, W * 0.62]], "#f3f1e8"));
    // Izgara
    var gy0 = g + 14, gy1 = hb - 10;
    var grilleType = isEV ? "none" : ((model.visual && model.visual.grille) || brand.grille || "bars");
    if (grilleType === "bars") {
      for (var gb = 0; gb < 3; gb++) {
        var yy = gy0 + (gy1 - gy0) * (gb + 0.5) / 3;
        out.push(poly([[L + 0.4, yy - 1.2, W * 0.3], [L + 0.4, yy + 1.2, W * 0.3], [L + 0.4, yy + 1.2, W * 0.7], [L + 0.4, yy - 1.2, W * 0.7]], "#1d1f24"));
      }
    } else if (grilleType === "mesh") {
      out.push(poly([[L + 0.4, gy0, W * 0.28], [L + 0.4, gy1, W * 0.28], [L + 0.4, gy1, W * 0.72], [L + 0.4, gy0, W * 0.72]], "#1d1f24"));
      for (var gm = 0; gm < 4; gm++) { var zz = W * (0.32 + gm * 0.11); out.push(poly([[L + 0.6, gy0 + 1, zz], [L + 0.6, gy1 - 1, zz], [L + 0.6, gy1 - 1, zz + 1.2], [L + 0.6, gy0 + 1, zz + 1.2]], "#4a4e57")); }
    } else if (grilleType === "slot") {
      out.push(poly([[L + 0.4, gy1 - 3, W * 0.25], [L + 0.4, gy1, W * 0.25], [L + 0.4, gy1, W * 0.75], [L + 0.4, gy1 - 3, W * 0.75]], "#1d1f24"));
    } else if (grilleType === "twin") {
      out.push(poly([[L + 0.4, gy0, W * 0.3], [L + 0.4, gy1, W * 0.3], [L + 0.4, gy1, W * 0.47], [L + 0.4, gy0, W * 0.47]], "#1d1f24"));
      out.push(poly([[L + 0.4, gy0, W * 0.53], [L + 0.4, gy1, W * 0.53], [L + 0.4, gy1, W * 0.7], [L + 0.4, gy0, W * 0.7]], "#1d1f24"));
    } else if (grilleType === "chrome") {
      out.push(poly([[L + 0.4, gy0, W * 0.3], [L + 0.4, gy1, W * 0.3], [L + 0.4, gy1, W * 0.7], [L + 0.4, gy0, W * 0.7]], "#1d1f24"));
      for (var gc = 0; gc < 5; gc++) { var yc = gy0 + (gy1 - gy0) * (gc + 0.5) / 5; out.push(poly([[L + 0.6, yc - 0.6, W * 0.31], [L + 0.6, yc + 0.6, W * 0.31], [L + 0.6, yc + 0.6, W * 0.69], [L + 0.6, yc - 0.6, W * 0.69]], "#d9dde3")); }
    } else if (grilleType === "none") {
      out.push(poly([[L + 0.4, gy1 - 1.5, W * 0.3], [L + 0.4, gy1, W * 0.3], [L + 0.4, gy1, W * 0.7], [L + 0.4, gy1 - 1.5, W * 0.7]], brand.accent || "#9ad1ff"));
    }
    // Farlar
    var ly = hb - 7, lightType = (model.visual && model.visual.light) || brand.light || "rect";
    function light(zc) {
      var s = "";
      if (lightType === "round") {
        var c = P(L + 0.5, ly, zc);
        s += '<g transform="matrix(' + (-CA) + ' ' + SA + ' 0 -1 ' + c[0].toFixed(1) + ' ' + c[1].toFixed(1) + ')"><circle r="5" fill="#2a2d33"/><circle r="3.8" fill="#f6f1cf"/><circle r="1.6" cx="-1" cy="1" fill="#fff"/></g>';
      } else if (lightType === "slim") {
        s += poly([[L + 0.5, ly + 2, zc - 8], [L + 0.5, ly + 4.2, zc - 8], [L + 0.5, ly + 4.2, zc + 8], [L + 0.5, ly + 2, zc + 8]], "#f6f1cf");
        s += poly([[L + 0.6, ly + 3.4, zc - 8], [L + 0.6, ly + 4.2, zc - 8], [L + 0.6, ly + 4.2, zc + 8], [L + 0.6, ly + 3.4, zc + 8]], "#ffffff");
      } else if (lightType === "angular") {
        s += poly([[L + 0.5, ly - 3, zc - 6], [L + 0.5, ly + 3, zc - 7], [L + 0.5, ly + 4, zc + 6], [L + 0.5, ly - 1, zc + 6]], "#f6f1cf", ' stroke="#2a2d33" stroke-width="1"');
      } else if (lightType === "popup") {
        s += poly([[L - 6, hb, zc - 6], [L - 6, hb + 3, zc - 6], [L - 6, hb + 3, zc + 6], [L - 6, hb, zc + 6]], dark);
        s += poly([[L - 6, hb + 3, zc - 6], [L, hb + 3, zc - 6], [L, hb + 3, zc + 6], [L - 6, hb + 3, zc + 6]], front);
      } else { // rect
        s += poly([[L + 0.5, ly - 3, zc - 6], [L + 0.5, ly + 3, zc - 6], [L + 0.5, ly + 3, zc + 6], [L + 0.5, ly - 3, zc + 6]], "#f6f1cf", ' stroke="#2a2d33" stroke-width="1"');
        s += poly([[L + 0.6, ly + 0.5, zc - 5], [L + 0.6, ly + 2.5, zc - 5], [L + 0.6, ly + 2.5, zc + 1], [L + 0.6, ly + 0.5, zc + 1]], "#ffffff");
      }
      return s;
    }
    out.push(light(W * 0.17)); out.push(light(W * 0.83));
    // Rozet
    var bc = P(L + 0.6, hb - 3, W / 2);
    out.push('<g transform="matrix(' + (-CA) + ' ' + SA + ' 0 -1 ' + bc[0].toFixed(1) + ' ' + bc[1].toFixed(1) + ')"><circle r="2.2" fill="' + (brand.badge || "#dfe3e8") + '" stroke="#2a2d33" stroke-width=".8"/></g>');
    // Kaput parlaması
    out.push(poly([[xw + 4, hb + 0.3, W * 0.12], [L - 6, hb + 0.3, W * 0.12], [L - 6, hb + 0.3, W * 0.3], [xw + 4, hb + 0.3, W * 0.3]], "rgba(255,255,255,.22)"));
    // Ayna (yakın taraf)
    out.push(poly([[xw - 4, hb + 3, W], [xw + 2, hb + 3, W], [xw + 2, hb + 3, W + 6], [xw - 4, hb + 3, W + 6]], top));
    out.push(poly([[xw - 4, hb + 3, W + 6], [xw + 2, hb + 3, W + 6], [xw + 2, hb + 7, W + 6], [xw - 4, hb + 7, W + 6]], side, stroke));
    // Kanat / dudak
    if (b.wing || has("wing")) {
      var wx0 = 2, wx1 = 10, wy = hb + 9;
      out.push(poly([[wx0 + 3, hb, 8], [wx0 + 5, hb, 8], [wx0 + 5, wy, 8], [wx0 + 3, wy, 8]], dark));
      out.push(poly([[wx0 + 3, hb, W - 8], [wx0 + 5, hb, W - 8], [wx0 + 5, wy, W - 8], [wx0 + 3, wy, W - 8]], dark));
      out.push(poly([[wx0, wy, -3], [wx1, wy, -3], [wx1, wy, W + 3], [wx0, wy, W + 3]], top, stroke));
      out.push(poly([[wx0, wy - 2, W + 3], [wx1, wy - 2, W + 3], [wx1, wy, W + 3], [wx0, wy, W + 3]], dark));
    } else if (b.lip || has("lip")) {
      out.push(poly([[0, hb, 0], [3, hb, 0], [3, hb + 2.5, 0], [0, hb + 2.5, 0]], dark));
      out.push(poly([[0, hb + 2.5, 0], [3, hb + 2.5, 0], [3, hb + 2.5, W], [0, hb + 2.5, W]], top, stroke));
      out.push(poly([[0, hb, W], [3, hb, W], [3, hb + 2.5, W], [0, hb + 2.5, W]], dark));
    }
    // Yedek tekerlek (arazi): arka kapıda — arka görünmez, tavana yan dik tut
    if (b.spare || has("spare")) {
      var sc2 = P(xr0 + 10, hr + 6, W / 2);
      out.push('<g transform="matrix(' + CA + ' ' + SA + ' 0 -1 ' + sc2[0].toFixed(1) + ' ' + sc2[1].toFixed(1) + ')"><circle r="7" fill="' + tyre + '"/><circle r="4" fill="' + rimDark + '"/></g>');
    }
    // Yarış numarası (yan kapı)
    if ((b.number || has("number")) && b.roof !== "open") {
      var nx = xr0 + (xr1 - xr0) * 0.5 + 2, ny = (g + hb) / 2 + 1;
      out.push(poly([[nx - 8, ny - 6, W + 0.4], [nx + 8, ny - 6, W + 0.4], [nx + 8, ny + 6, W + 0.4], [nx - 8, ny + 6, W + 0.4]], "#ffffff"));
      var tp = P(nx, ny - 3, W + 0.5);
      var num = (hash(seed) % 89) + 10;
      out.push('<text x="' + tp[0].toFixed(1) + '" y="' + tp[1].toFixed(1) + '" font-size="8" font-weight="700" font-family="Arial, sans-serif" fill="#1d1f24" text-anchor="middle">' + num + "</text>");
    }
    // Anten / tavan ışığı
    if (has("lightbar")) {
      out.push(poly([[xr0 + 6, hr + 2.5, 8], [xr0 + 10, hr + 2.5, 8], [xr0 + 10, hr + 2.5, W - 8], [xr0 + 6, hr + 2.5, W - 8]], "#1d1f24"));
      out.push(poly([[xr0 + 6, hr + 2.5, W - 8], [xr0 + 10, hr + 2.5, W - 8], [xr0 + 10, hr + 5.5, W - 8], [xr0 + 6, hr + 5.5, W - 8]], "#1d1f24"));
      out.push(poly([[xr0 + 10, hr + 2.5, 8], [xr0 + 10, hr + 5.5, 8], [xr0 + 10, hr + 5.5, W - 8], [xr0 + 10, hr + 2.5, W - 8]], "#ffd36a"));
    }

    var cls = opts.cls || "car";
    return '<svg class="' + cls + '" viewBox="0 0 ' + VIEW_W + ' ' + VIEW_H + '" aria-hidden="true">' + out.join("") + "</svg>";
  }

  return { render: render, BODIES: BODIES, shade: shade, vary: vary, hash: hash, brandOf: brandOf, VIEW_W: VIEW_W, VIEW_H: VIEW_H, CX: CX, CY: CY };
});
