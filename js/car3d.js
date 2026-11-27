/* Velocity Vault — 3B araç modelleyici (Three.js r128).
   2B çizimle aynı parametreleri kullanır: gövde tipi tabanı × marka tasarım dili × model özellikleri × modele özgü sapma.
   Gövde: yan profil (x-y) genişlik boyunca ekstrüde edilir, kenarlar pahlanır; tekerlek yuvaları profile oyulur. */
(function (root) {
  "use strict";
  function available() {
    if (!root.THREE) return false;
    try { var c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch (e) { return false; }
  }
  var matCache = {};
  function mat(kind, color) {
    var T = root.THREE, key = kind + ":" + color;
    if (matCache[key]) return matCache[key];
    var m, col = new T.Color(color).convertSRGBToLinear();
    if (kind === "paint" || kind === "paint_gloss") m = new T.MeshPhysicalMaterial({ color: col, metalness: 0.32, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.07, envMapIntensity: 1.1 });
    else if (kind === "paint_metallic") m = new T.MeshPhysicalMaterial({ color: col, metalness: 0.62, roughness: 0.26, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.3 });
    else if (kind === "paint_pearl") m = new T.MeshPhysicalMaterial({ color: col, metalness: 0.22, roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.25, emissive: col.clone().multiplyScalar(0.04) });
    else if (kind === "paint_matte") m = new T.MeshStandardMaterial({ color: col, metalness: 0.12, roughness: 0.62, envMapIntensity: 0.6 });
    else if (kind === "paint_satin") m = new T.MeshPhysicalMaterial({ color: col, metalness: 0.35, roughness: 0.42, clearcoat: 0.4, clearcoatRoughness: 0.35, envMapIntensity: 0.9 });
    else if (kind === "paint_chrome") m = new T.MeshStandardMaterial({ color: col.clone().lerp(new T.Color(1, 1, 1), 0.35), metalness: 1, roughness: 0.06, envMapIntensity: 1.8 });
    else if (kind === "carbon") m = new T.MeshPhysicalMaterial({ map: carbonTex(), color: 0xffffff, metalness: 0.3, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.05 });
    else if (kind === "neon") m = new T.MeshBasicMaterial({ map: neonTex(), color: col, transparent: true, opacity: 0.9, depthWrite: false, blending: T.AdditiveBlending });
    else if (kind === "matte") m = new T.MeshStandardMaterial({ color: col, metalness: 0.1, roughness: 0.75 });
    else if (kind === "glass") m = new T.MeshPhysicalMaterial({ color: col, metalness: 0.55, roughness: 0.04, transparent: true, opacity: 0.82, clearcoat: 1, envMapIntensity: 1.4 });
    else if (kind === "chrome") m = new T.MeshStandardMaterial({ color: col, metalness: 0.95, roughness: 0.16, envMapIntensity: 1.3 });
    else if (kind === "metal") m = new T.MeshStandardMaterial({ color: col, metalness: 0.7, roughness: 0.38 });
    else if (kind === "rubber") m = new T.MeshStandardMaterial({ color: col, metalness: 0.05, roughness: 0.95 });
    else if (kind === "light") m = new T.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.5, roughness: 0.3 });
    else if (kind === "red") m = new T.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.35, roughness: 0.3 });
    else m = new T.MeshStandardMaterial({ color: col, roughness: 0.6 });
    matCache[key] = m; return m;
  }
  function shade(hex, amt) { return root.VVArt.shade(hex, amt); }
  // Yansıma ortamı: gökyüzü + stüdyo ışıkları çizilmiş eşdörtgen doku → PMREM (boya, krom, cam gerçek yansıma alır)
  var envCache = [];
  function envFor(renderer, kind) {
    var T = root.THREE; kind = kind || "day";
    for (var i = 0; i < envCache.length; i++) if (envCache[i].r === renderer && envCache[i].k === kind) return envCache[i].tex;
    if (!T.PMREMGenerator) return null;
    var c = document.createElement("canvas"); c.width = 512; c.height = 256; var ctx = c.getContext("2d");
    var night = kind === "night", g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, night ? "#0b1020" : "#7fb0e6"); g.addColorStop(0.47, night ? "#2a2f45" : "#f4f7fb"); g.addColorStop(0.53, night ? "#15161a" : "#8a8680"); g.addColorStop(1, night ? "#08080a" : "#34312d");
    ctx.fillStyle = g; ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = night ? "rgba(255,210,150,.9)" : "rgba(255,255,255,.96)";
    [[40, 46, 110, 22], [210, 34, 70, 30], [330, 52, 140, 16], [470, 40, 40, 26]].forEach(function (b) { ctx.fillRect(b[0], b[1], b[2], b[3]); });
    if (!night) { var sg = ctx.createRadialGradient(390, 70, 2, 390, 70, 40); sg.addColorStop(0, "rgba(255,250,235,1)"); sg.addColorStop(1, "rgba(255,250,235,0)"); ctx.fillStyle = sg; ctx.fillRect(340, 20, 100, 100); }
    else for (var k = 0; k < 40; k++) { ctx.fillStyle = "rgba(255,200,120," + (0.3 + Math.random() * 0.6) + ")"; ctx.fillRect(Math.random() * 512, 128 + Math.random() * 10, 3, 2); }
    var t = new T.CanvasTexture(c); t.mapping = T.EquirectangularReflectionMapping; t.encoding = T.sRGBEncoding;
    var pm = new T.PMREMGenerator(renderer), env = pm.fromEquirectangular(t).texture; pm.dispose(); t.dispose();
    envCache.push({ r: renderer, k: kind, tex: env }); return env;
  }
  var texCache = {};
  function carbonTex() {
    var T = root.THREE; if (texCache._carbon) return texCache._carbon;
    var c = document.createElement("canvas"); c.width = 64; c.height = 64; var ctx = c.getContext("2d");
    ctx.fillStyle = "#141518"; ctx.fillRect(0, 0, 64, 64);
    for (var y = 0; y < 8; y++) for (var x = 0; x < 8; x++) { var g = ctx.createLinearGradient(x * 8, y * 8, x * 8 + 8, y * 8 + 8); var on = (x + y) % 2; g.addColorStop(0, on ? "#2c2f35" : "#1b1d21"); g.addColorStop(1, on ? "#17181b" : "#2a2c31"); ctx.fillStyle = g; ctx.fillRect(x * 8, y * 8, 8, 8); }
    var t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(4, 4); t.encoding = T.sRGBEncoding; texCache._carbon = t; return t;
  }
  function neonTex() {
    var T = root.THREE; if (texCache._neon) return texCache._neon;
    var c = document.createElement("canvas"); c.width = 128; c.height = 64; var ctx = c.getContext("2d"), g = ctx.createRadialGradient(64, 32, 4, 64, 32, 64);
    g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.45, "rgba(255,255,255,.55)"); g.addColorStop(1, "rgba(255,255,255,0)"); ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 64);
    texCache._neon = new T.CanvasTexture(c); return texCache._neon;
  }
  function numberTex(n, bg, fg) {
    var T = root.THREE, key = "num" + n + bg + fg; if (texCache[key]) return texCache[key];
    var c = document.createElement("canvas"); c.width = 128; c.height = 128; var ctx = c.getContext("2d");
    ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(64, 64, 60, 0, 7); ctx.fill(); ctx.fillStyle = fg; ctx.font = "700 72px 'Barlow Condensed', Arial Narrow, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(String(n), 64, 70);
    var t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; texCache[key] = t; return t;
  }
  function styleOf(inst) { return root.VVTuning ? root.VVTuning.sanitize(inst && inst.style) : { finish: "gloss", livery: "none", rim: "stock", front: "stock", side: "stock", rear: "stock", wing: "stock", hood: "stock", roof: "stock", wide: "off", tint: "0", neon: "off", height: "0", exhaust: "stock", accent: null, rimColor: null, caliper: null, neonColor: "#4fd8ff" }; }
  function plateTex(seed) {
    var T = root.THREE, h = 0; for (var i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
    var txt = (10 + h % 72) + " VV " + (100 + (h >> 7) % 900);
    if (texCache[txt]) return texCache[txt];
    var c = document.createElement("canvas"); c.width = 256; c.height = 56; var ctx = c.getContext("2d");
    ctx.fillStyle = "#f4f4f0"; ctx.fillRect(0, 0, 256, 56); ctx.fillStyle = "#1d3fbf"; ctx.fillRect(0, 0, 30, 56);
    ctx.fillStyle = "#fff"; ctx.font = "700 14px sans-serif"; ctx.fillText("TR", 5, 48);
    ctx.fillStyle = "#15171a"; ctx.font = "700 38px 'Barlow Condensed', Arial Narrow, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(txt, 143, 30);
    ctx.strokeStyle = "#15171a"; ctx.lineWidth = 3; ctx.strokeRect(1.5, 1.5, 253, 53);
    var t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4; texCache[txt] = t; return t;
  }
  function blobTex() {
    var T = root.THREE; if (texCache._blob) return texCache._blob;
    var c = document.createElement("canvas"); c.width = 128; c.height = 128; var ctx = c.getContext("2d"), g = ctx.createRadialGradient(64, 64, 10, 64, 64, 64);
    g.addColorStop(0, "rgba(0,0,0,.55)"); g.addColorStop(0.6, "rgba(0,0,0,.32)"); g.addColorStop(1, "rgba(0,0,0,0)"); ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
    texCache._blob = new T.CanvasTexture(c); return texCache._blob;
  }

  // Köşe yumuşatma (Chaikin): kabin profilini yuvarlar
  function chaikin(pts, iters) {
    for (var k = 0; k < iters; k++) {
      var out = [pts[0]];
      for (var i = 0; i < pts.length - 1; i++) {
        var a = pts[i], b = pts[i + 1];
        out.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25]);
        out.push([a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
      }
      out.push(pts[pts.length - 1]); pts = out;
    }
    return pts;
  }

  function spec(model, inst, brands) {
    var A = root.VVArt, seed = model.id, b = A.BODIES[model.body] || A.BODIES.sedan, brand = A.brandOf(brands, model.brand);
    var paint = (inst && inst.paint) || model.visual.paletteDefault;
    var feats = (model.visual && model.visual.features) || [];
    var st = styleOf(inst), extra = [];
    if (st.wide === "on") extra.push("widebody");
    if (st.hood === "scoop") extra.push("scoop");
    var has = function (f) { return feats.indexOf(f) >= 0 || extra.indexOf(f) >= 0; };
    var wheelSize = inst ? inst.wheel : model.compat.wheelSizes[0];
    var bigWheels = wheelSize >= model.compat.wheelSizes[model.compat.wheelSizes.length - 1];
    var L = b.L * A.vary(seed, 1, 0.94, 1.06), W = b.W * A.vary(seed, 2, 0.96, 1.04);
    var g = b.g, hb = b.hb * A.vary(seed, 3, 0.95, 1.05), hr = b.hr * A.vary(seed, 4, 0.96, 1.04);
    var r = b.r + (bigWheels ? 1.5 : 0) + (has("bigwheels") ? 2 : 0);
    var sc = L / b.L;
    var xs = (b.xs !== undefined ? b.xs : 0) * sc, xr0 = b.xr0 * sc, xr1 = b.xr1 * sc, xw = b.xw * sc;
    if (has("lowroof")) hr -= 5;
    if (has("highroof")) hr += 6;
    if (has("lifted")) { g += 5; r += 2; }
    if (has("slammed")) g = Math.max(3, g - 4);
    var hgt = +st.height; if (hgt < 0) g = Math.max(2.4, g + hgt * 1.8); else if (hgt > 0) { g += hgt * 2.6; if (hgt === 2) r += 1.5; }
    var styleLift = hgt > 0 ? hgt * 2.2 : hgt * 0.6;
    var lift = (has("lifted") ? 4 : 0) + styleLift; hb += lift; hr += lift;
    var hasBed = b.bed !== undefined, bedEnd = hasBed ? b.bed * sc : 0;
    var upper, cab0, cab1;
    if (b.roof === "open") { upper = [[0, hb], [xs, hb], [L, hb]]; cab0 = 1; cab1 = 1; }
    else if (hasBed) {
      var bedFloor = hb - 12;
      upper = [[0, hb], [1.5, hb], [1.5, bedFloor], [bedEnd - 1.5, bedFloor], [bedEnd - 1.5, hb], [bedEnd, hb], [bedEnd, hr], [xr1, hr], [xw, hb], [L, hb]]; cab0 = 6; cab1 = 8;
    } else {
      upper = [[0, hb], [xs, hb]];
      if (b.roof === "fast") upper.push([xs + (xr0 - xs) * 0.55, hb + (hr - hb) * 0.75]);
      else if (b.roof !== "box") upper.push([xs + (xr0 - xs) * 0.5, hb + (hr - hb) * 0.62]);
      upper.push([xr0, hr]);
      if (b.roof === "round" || b.roof === "soft") upper.push([(xr0 + xr1) / 2, hr + 2.5]);
      upper.push([xr1, hr]);
      upper.push([xr1 + (xw - xr1) * 0.5, hb + (hr - hb) * 0.5]);
      upper.push([xw, hb]); upper.push([L, hb]);
      cab0 = 1; cab1 = upper.length - 2;
    }
    return { b: b, brand: brand, paint: paint, has: has, L: L, W: W, g: g, hb: hb, hr: hr, r: r, sc: sc, xs: xs, xr0: xr0, xr1: xr1, xw: xw,
             hasBed: hasBed, bedEnd: bedEnd, upper: upper, cab0: cab0, cab1: cab1, roof: b.roof, isEV: model.engine && model.engine.type === "elektrik",
             wxR: r + 6 * sc, wxF: L - r - 8 * sc, hp: model.engine.hp, seed: seed, style: st };
  }

  var BS = 2.4; // pah boyu

  function build(model, inst, brands) {
    var T = root.THREE, S = spec(model, inst, brands), grp = new T.Group();
    var paint = S.paint, dark = shade(paint, -0.45), lower = shade(paint, -0.3), ST = S.style, PK = "paint_" + ST.finish, accent = ST.accent || (ST.livery === "twotone" || ST.roof === "accent" ? "#15171b" : null);
    var isClassic = S.b.chrome || S.has("whitewall");
    var L = S.L, W = S.W, g = S.g, hb = S.hb, hr = S.hr, r = S.r;
    var frontX = L + BS, rearX = -BS, topY = function (y) { return y + BS; }, bottomY = g - BS;
    var halfW = W / 2;
    var box = function (w, h, d, m, x, y, z, rot) {
      var mesh = new T.Mesh(new T.BoxGeometry(w, h, d), m); mesh.position.set(x, y, z);
      if (rot) mesh.rotation.set(rot[0] || 0, rot[1] || 0, rot[2] || 0);
      mesh.castShadow = true; grp.add(mesh); return mesh;
    };
    var cyl = function (rad, len, m, x, y, z, axis, segs) {
      var mesh = new T.Mesh(new T.CylinderGeometry(rad, rad, len, segs || 24), m);
      if (axis === "z") mesh.rotation.x = Math.PI / 2; else if (axis === "x") mesh.rotation.z = Math.PI / 2;
      mesh.position.set(x, y, z); mesh.castShadow = true; grp.add(mesh); return mesh;
    };

    // ---- Gövde profili (yan görünüş) ----
    var up = S.upper.slice();
    var cab = chaikin(up.slice(S.cab0, S.cab1 + 1), S.roof === "box" ? 1 : 2);
    up = up.slice(0, S.cab0).concat(cab, up.slice(S.cab1 + 1));
    if (S.has("scoop") || S.b.scoop) { var hx = S.xw + (L - S.xw) * 0.45; up.splice(up.length - 1, 0, [hx - 7, hb], [hx - 5.5, hb + 3.5], [hx + 5.5, hb + 3.5], [hx + 7, hb]); }
    var shape = new T.Shape();
    shape.moveTo(0, g);
    up.forEach(function (p) { shape.lineTo(p[0], p[1]); });
    shape.lineTo(L, g);
    // Alt kenar: tekerlek yuvaları
    var Ra = r + 2.2 + BS, hw = Math.sqrt(Math.max(1, Ra * Ra - (r - g) * (r - g))), th = Math.atan2(g - r, hw);
    [S.wxF, S.wxR].forEach(function (wx) {
      shape.lineTo(wx + hw, g);
      shape.absarc(wx, r, Ra, th, Math.PI - th, false);
    });
    shape.lineTo(0, g);
    var geo = new T.ExtrudeGeometry(shape, { depth: W - 2 * BS, bevelEnabled: true, bevelThickness: BS, bevelSize: BS, bevelSegments: 4, curveSegments: 10 });
    geo.translate(0, 0, -(W - 2 * BS) / 2);
    var body = new T.Mesh(geo, mat(PK, paint)); body.castShadow = true; body.receiveShadow = true; grp.add(body);
    // Etek bandı
    box(L + 2 * BS - 2, 4, W + 0.6, mat("matte", lower), L / 2, bottomY + 2, 0);

    // ---- Camlar ----
    var glassM = mat("glass", ["#6fa6d8", "#3d5f80", "#22303f", "#0b0e13"][+ST.tint] || "#6fa6d8");
    if (S.roof !== "open") {
      var gp;
      if (S.hasBed) gp = [[S.bedEnd + 3, hb + 2.5], [S.bedEnd + 3, hr - 3], [S.xr1 - 2, hr - 3], [S.xw - 2, hb + 2.5]];
      else gp = [[S.xs + 3, hb + 2.5], [S.xr0 + 2, hr - 3], [S.xr1 - 2, hr - 3], [S.xw - 3, hb + 2.5]];
      if (S.roof === "soft") gp = [[S.xr0 + 1, hb + 2.5], [S.xr0 + 4, hr - 4], [S.xr1 - 3, hr - 4], [S.xw - 3, hb + 2.5]];
      var gs = new T.Shape(); gp = chaikin(gp.concat([gp[0]]), 1);
      gs.moveTo(gp[0][0], gp[0][1]); gp.forEach(function (p) { gs.lineTo(p[0], p[1]); });
      var gg = new T.ExtrudeGeometry(gs, { depth: W + 0.9, bevelEnabled: false }); gg.translate(0, BS * 0.6, -(W + 0.9) / 2);
      var sideGlass = new T.Mesh(gg, glassM); grp.add(sideGlass);
      // pencere çerçevesi: camın biraz büyütülmüş koyu kopyası, camın hemen arkasında
      var cx0 = 0, cy0 = 0; gp.forEach(function (p) { cx0 += p[0]; cy0 += p[1]; }); cx0 /= gp.length; cy0 /= gp.length;
      var fs = new T.Shape(); gp.forEach(function (p, i) { var x = cx0 + (p[0] - cx0) * 1.045, y = cy0 + (p[1] - cy0) * 1.09; if (i) fs.lineTo(x, y); else fs.moveTo(x, y); });
      var fg = new T.ExtrudeGeometry(fs, { depth: W + 0.55, bevelEnabled: false }); fg.translate(0, BS * 0.6, -(W + 0.55) / 2);
      grp.add(new T.Mesh(fg, mat("matte", "#121418")));
      // B direği
      if (S.b.doors === 2) box(2.4, hr - hb - 6, W + 1.2, mat("matte", "#15171b"), (gp[1][0] + gp[2][0]) / 2 + 2, (hb + hr) / 2 + BS * 0.6, 0);
    }
    // Ön/arka cam ve bez tavan: aynı sınıftaki ardışık profil parçaları tek plakada birleşir
    var runs = [], cur = null;
    for (var i = 0; i < up.length - 1; i++) {
      var a = up[i], c = up[i + 1], mx = (a[0] + c[0]) / 2, my = (a[1] + c[1]) / 2, dy = c[1] - a[1];
      if (Math.abs(c[0] - a[0]) < 0.01) { cur = null; continue; }
      var cls = null;
      if (S.roof === "open") cls = null;
      else {
        if (mx > S.xr1 + 0.4 && mx < S.xw - 0.4 && my > hb + 1 && my < hr + 1 && dy < -0.3) cls = "front";
        else if (!S.hasBed && mx > S.xs + 0.4 && mx < S.xr0 - 0.4 && my > hb + 1 && my < hr + 1 && dy > 0.3) cls = "rear";
        else if (S.roof === "soft" && my >= hr - 0.6) cls = "roof";
      }
      if (!cls) { cur = null; continue; }
      if (cur && cur.cls === cls) cur.b = c; else { cur = { cls: cls, a: a, b: c }; runs.push(cur); }
    }
    runs.forEach(function (rn) {
      var dx = rn.b[0] - rn.a[0], dy2 = rn.b[1] - rn.a[1], len = Math.sqrt(dx * dx + dy2 * dy2); if (len < 1) return;
      var ang = Math.atan2(dy2, dx), nx = -dy2 / len, ny = dx / len; if (ny < 0) { nx = -nx; ny = -ny; }
      var mx2 = (rn.a[0] + rn.b[0]) / 2, my2 = (rn.a[1] + rn.b[1]) / 2, isRoof = rn.cls === "roof";
      box(len + (isRoof ? 2 : -1), isRoof ? 2.6 : 1.0, isRoof ? W * 0.94 : W * 0.82, isRoof ? mat("rubber", "#2a2522") : glassM, mx2 + nx * (BS + 0.3), my2 + ny * (BS + 0.3), 0, [0, 0, ang]);
    });
    if (S.hasBed) box(0.8, hr - hb - 6, W * 0.7, glassM, S.bedEnd - 0.6, (hb + hr) / 2 + BS * 0.6, 0);
    if (S.roof === "open") { // üstü açık: kokpit, ön cam çerçevesi, koltuklar, roll bar
      var cabL = (S.xw - 8) - (S.xs + 6);
      box(cabL, 1.2, W * 0.72, mat("rubber", "#2a2522"), S.xs + 6 + cabL / 2, hb + BS + 0.3, 0);
      var wsX = S.xw - 5, wsY = hb + BS + 4.6, lean = 0.42;
      box(1.1, 9.6, W * 0.84, mat("matte", "#15171b"), wsX, wsY, 0, [0, 0, lean]);
      box(0.9, 8.4, W * 0.76, glassM, wsX + 0.6, wsY - 0.3, 0, [0, 0, lean]);
      box(7, 5.5, 8, mat("rubber", "#1a1a1d"), S.xw - 18, hb + BS + 2.8, -W * 0.2);
      box(7, 5.5, 8, mat("rubber", "#1a1a1d"), S.xw - 18, hb + BS + 2.8, W * 0.2);
      box(2, 1.2, 3, mat("rubber", "#1a1a1d"), S.xw - 12, hb + BS + 5.5, -W * 0.2);
      box(1.6, 6, 1.6, mat("chrome", "#c9ccd1"), S.xw - 24, hb + BS + 3, -W * 0.22); box(1.6, 6, 1.6, mat("chrome", "#c9ccd1"), S.xw - 24, hb + BS + 3, W * 0.22);
      box(1.6, 1.6, W * 0.44 + 1.6, mat("chrome", "#c9ccd1"), S.xw - 24, hb + BS + 6, 0);
    }

    // ---- Tekerlekler ----
    var tyreM = mat("rubber", "#1c1e22"), rimM = ST.rimColor ? mat(ST.rimColor === "#1b1d22" || ST.rimColor === "#101418" ? "metal" : "chrome", ST.rimColor) : mat("chrome", S.brand.rimColor || "#d2d6db"), hubM = mat("metal", "#8a9099"), innerM = mat("matte", "#141518");
    var tw = 8.5, nSpokes = S.brand.rim || 5, sporty = ["super", "hyper", "race", "muscle", "coupe"].indexOf(model.body) >= 0 || model.category === "JDM";
    var RIM = { stock: null, sport5: { n: 5, w: 2.6, inset: 0 }, multi: { n: 10, w: 1.1, inset: 0 }, mesh: { n: 16, w: 0.7, inset: 0, ring: true }, deepdish: { n: 6, w: 1.8, inset: 1.8, lip: 1.0 }, turbine: { n: 12, w: 1.4, inset: 0, twist: 0.55 }, split: { n: 7, w: 0.9, inset: 0, split: true } }[ST.rim];
    if (RIM) nSpokes = RIM.n;
    var caliperM = ST.caliper ? mat("matte", ST.caliper) : mat("matte", sporty ? (S.brand.accent && S.brand.accent !== "#c9ccd1" ? S.brand.accent : "#d6232a") : "#5a5f66"), discM = mat("metal", "#a3a8ae");
    var tyreGeo = new T.LatheGeometry([[r * 0.6, -tw / 2], [r * 0.9, -tw / 2], [r * 0.985, -tw / 2 + 1], [r, -tw / 2 + 2.2], [r, tw / 2 - 2.2], [r * 0.985, tw / 2 - 1], [r * 0.9, tw / 2], [r * 0.6, tw / 2]].map(function (q) { return new T.Vector2(q[0], q[1]); }), 30);
    [[S.wxF, 1, true], [S.wxF, -1, true], [S.wxR, 1, false], [S.wxR, -1, false]].forEach(function (w) {
      var z = w[1] * (halfW - 1.4), x = w[0];
      var wg = new T.Group(); wg.position.set(x, r, z); wg.rotation.order = "YXZ"; wg.userData.wheel = { front: w[2], r: r }; grp.add(wg);
      var lc = function (rad, len, m, segs, zo, open) { var mesh = new T.Mesh(new T.CylinderGeometry(rad, rad, len, segs || 24, 1, !!open), m); mesh.rotation.x = Math.PI / 2; mesh.position.z = zo || 0; mesh.castShadow = true; wg.add(mesh); return mesh; };
      var tyre = new T.Mesh(tyreGeo, tyreM); tyre.rotation.x = Math.PI / 2; tyre.castShadow = true; wg.add(tyre);
      if (isClassic) { var ww = new T.Mesh(new T.RingGeometry(r * 0.66, r * 0.84, 28), mat("matte", "#e9e6dc")); ww.position.z = w[1] * (tw / 2 + 0.05); if (w[1] < 0) ww.rotation.y = Math.PI; wg.add(ww); }
      lc(r * 0.6, tw - 0.6, innerM, 20, -w[1] * 0.6);            // jant içi (karanlık)
      lc(r * 0.62, tw + 0.4, rimM, 28, 0, true);                    // jant barıyeri (açık silindir)
      var lip = new T.Mesh(new T.TorusGeometry(r * 0.61, RIM && RIM.lip ? 0.42 + RIM.lip : 0.42, 8, 32), rimM); lip.position.z = w[1] * (tw / 2 + 0.25); wg.add(lip);
      if (RIM && RIM.ring) { var rr2 = new T.Mesh(new T.TorusGeometry(r * 0.3, 0.45, 6, 24), rimM); rr2.position.z = w[1] * (tw / 2 - 0.1); wg.add(rr2); }
      lc(r * 0.44, 0.9, discM, 24, w[1] * (tw / 2 - 1.6));        // fren diski
      lc(r * 0.15, 2.2, hubM, 12, w[1] * (tw / 2 + 0.2));          // göbek
      for (var k = 0; k < nSpokes; k++) {
        var spW = RIM ? RIM.w : (S.brand.rimWidth ? S.brand.rimWidth * 0.7 : 1.6), inset = RIM ? RIM.inset : 0;
        var ang = (k / nSpokes) * Math.PI * 2;
        var pairs = RIM && RIM.split ? [-0.09, 0.09] : [0];
        pairs.forEach(function (da) {
          var sp = new T.Mesh(new T.BoxGeometry(r * 0.48, spW, 1.3), rimM); sp.rotation.z = ang + da; if (RIM && RIM.twist) sp.rotation.x = RIM.twist * w[1];
          sp.position.set(Math.cos(ang + da) * r * 0.36, Math.sin(ang + da) * r * 0.36, w[1] * (tw / 2 - 0.1 - inset)); sp.castShadow = true; wg.add(sp);
        });
      }
      // kaliper: dönmez, aracın gövdesine bağlı
      var cal = new T.Mesh(new T.BoxGeometry(r * 0.38, r * 0.2, 2.2), caliperM); cal.position.set(x + (w[2] ? -1 : 1) * r * 0.18, r + r * 0.32, z + w[1] * (tw / 2 - 1.6)); cal.rotation.z = (w[2] ? 1 : -1) * 0.5; grp.add(cal);
      // çamurluk dudağı (koyu kemer)
      var arch = new T.Mesh(new T.TorusGeometry(r + 2.6, ST.wide === "on" ? 2.2 : 0.75, 6, 22, Math.PI), mat("matte", ["suv", "offroad", "pickup", "truck"].indexOf(model.body) >= 0 ? "#1d1f23" : shade(paint, -0.5)));
      arch.position.set(x, r, w[1] * (halfW + (ST.wide === "on" ? 1.4 : 0.1))); grp.add(arch);
    });

    // ---- Tamponlar, plaka, egzoz ----
    var bumperM = isClassic ? mat("chrome", "#d9dde3") : mat("matte", "#2a2d33");
    box(3, 7, W + 1.6, bumperM, frontX + 0.6, bottomY + 4, 0).userData.part = "bumperF";
    box(3, 7, W + 1.6, bumperM, rearX - 0.6, bottomY + 4, 0).userData.part = "bumperR";
    var kitM = mat("matte", "#15171b");
    if (S.has("splitter") || ST.front === "splitter" || ST.front === "aggressive") box(4.5, 1.4, W + 4, ST.hood === "carbon" ? mat("carbon", "#fff") : kitM, frontX + 1.6, bottomY + 0.7, 0);
    if (ST.front === "lip") box(2.6, 1.6, W - 2, kitM, frontX + 1.1, bottomY + 0.8, 0);
    if (ST.front === "aggressive") { [-1, 1].forEach(function (sg) { box(5, 0.8, 4, kitM, frontX - 0.5, bottomY + 6, sg * (halfW + 1.2), [0, 0, -0.35]); box(5, 0.8, 4, kitM, frontX - 0.5, bottomY + 9, sg * (halfW + 1.0), [0, 0, -0.35]); }); box(1, 4, W * 0.5, mat("matte", "#0b0c0e"), frontX + 1.2, bottomY + 4, 0); }
    if (ST.side === "skirt") [-1, 1].forEach(function (sg) { box(S.wxF - S.wxR - (r + 3) * 2, 3, 2.2, kitM, (S.wxF + S.wxR) / 2, bottomY + 1.8, sg * (halfW + (ST.wide === "on" ? 1.8 : 0.9))); });
    if (ST.rear === "diffuser") { box(6, 1.2, W * 0.8, kitM, rearX + 1.5, bottomY + 0.6, 0); for (var df = -2; df <= 2; df++) box(5, 3, 0.6, kitM, rearX + 1.2, bottomY + 1.8, df * W * 0.14, [0, 0, -0.25]); }
    var plateM = new T.MeshStandardMaterial({ map: plateTex(model.id + (inst && inst.vin ? inst.vin : "")), roughness: 0.5 });
    var pf = new T.Mesh(new T.PlaneGeometry(W * 0.3, 4.4), plateM); pf.position.set(frontX + 0.95, bottomY + 9.5, 0); pf.rotation.y = Math.PI / 2; grp.add(pf);
    var pr = new T.Mesh(new T.PlaneGeometry(W * 0.3, 4.4), plateM); pr.position.set(rearX - 0.95, bottomY + 9.5, 0); pr.rotation.y = -Math.PI / 2; grp.add(pr);
    if (!S.isEV || ST.exhaust !== "stock") {
      var n = ST.exhaust === "dual" ? 2 : ST.exhaust === "quad" ? 4 : ST.exhaust === "big" ? 1 : S.hp > 300 ? 4 : S.hp > 150 ? 2 : 1;
      var zs = ST.exhaust === "big" ? [0] : n === 1 ? [W * 0.3] : n === 2 ? [-W * 0.3, W * 0.3] : [-W * 0.34, -W * 0.26, W * 0.26, W * 0.34], er = ST.exhaust === "big" ? 3.2 : ST.exhaust === "stock" ? 1.7 : 2.1;
      zs.forEach(function (z) { cyl(er, 3, mat("chrome", "#b9bec6"), rearX - 2.4, bottomY + 1.6 + (er - 1.7) * 0.6, z, "x", 14); cyl(er * 0.72, 3.2, mat("matte", "#0b0c0e"), rearX - 2.5, bottomY + 1.6 + (er - 1.7) * 0.6, z, "x", 12); });
    }

    // ---- Izgara ve farlar ----
    var gy0 = bottomY + 13, gy1 = topY(hb) - 10, gh = Math.max(3, gy1 - gy0), gyc = (gy0 + gy1) / 2;
    var grille = S.isEV ? "none" : (model.visual.grille || S.brand.grille || "bars");
    var darkM = mat("matte", "#15171b");
    if (grille === "bars") { for (var gb = 0; gb < 3; gb++) box(0.8, 1.4, W * 0.42, darkM, frontX + 0.4, gy0 + gh * (gb + 0.5) / 3, 0); }
    else if (grille === "mesh") { box(0.6, gh, W * 0.44, darkM, frontX + 0.3, gyc, 0); for (var gm = 0; gm < 5; gm++) box(0.9, gh - 1, 0.8, mat("matte", "#4a4e57"), frontX + 0.5, gyc, -W * 0.17 + gm * W * 0.085); }
    else if (grille === "slot") box(0.6, 3, W * 0.5, darkM, frontX + 0.3, gy1 - 1.5, 0);
    else if (grille === "twin") { box(0.6, gh, W * 0.17, darkM, frontX + 0.3, gyc, -W * 0.115); box(0.6, gh, W * 0.17, darkM, frontX + 0.3, gyc, W * 0.115); }
    else if (grille === "chrome") { box(0.6, gh, W * 0.44, darkM, frontX + 0.3, gyc, 0); for (var gc = 0; gc < 5; gc++) box(0.9, 0.8, W * 0.42, mat("chrome", "#d9dde3"), frontX + 0.5, gy0 + gh * (gc + 0.5) / 5, 0); }
    else box(0.6, 1.6, W * 0.42, mat("light", S.brand.accent || "#9ad1ff"), frontX + 0.3, gy1 - 1, 0);
    var lightM = mat("light", "#fff1c4"), light = model.visual.light || S.brand.light || "rect", ly = topY(hb) - 7;
    [-1, 1].forEach(function (sgn) {
      var z = sgn * W * 0.33, lf;
      if (light === "round") { cyl(5, 1, mat("matte", "#2a2d33"), frontX + 0.3, ly, z, "x", 20); lf = cyl(3.9, 1.2, lightM, frontX + 0.6, ly, z, "x", 20); }
      else if (light === "slim") lf = box(1, 2.4, 16, lightM, frontX + 0.4, ly + 2.5, z);
      else if (light === "angular") lf = box(1, 5.5, 12, lightM, frontX + 0.4, ly, z, [sgn * 0.28, 0, 0]);
      else if (light === "popup") lf = box(6, 3, 12, mat("matte", dark), frontX - 4, topY(hb) + 1.5, z);
      else lf = box(1, 6, 12, lightM, frontX + 0.4, ly, z);
      lf.userData.part = "lightF"; lf.userData.side = sgn;
      if (light === "rect" || light === "slim") box(0.6, (light === "slim" ? 3.4 : 7.2), (light === "slim" ? 17.2 : 13.2), mat("chrome", "#9aa0a8"), frontX + 0.1, light === "slim" ? ly + 2.5 : ly, z);
      if ((model.year || 0) >= 2008 && !isClassic) box(0.8, 0.9, 10, mat("light", "#e8f4ff"), frontX + 0.5, ly - (light === "slim" ? 0.2 : 4.4), z);
      // Stop lambaları
      var lr = box(1, light === "slim" ? 2.4 : 5, light === "slim" ? 16 : 12, mat("red", "#d6232a"), rearX - 0.4, ly, z); lr.userData.part = "lightR"; lr.userData.side = sgn;
    });
    cyl(2.3, 0.8, mat("chrome", S.brand.badge || "#dfe3e8"), frontX + 0.5, topY(hb) - 3, 0, "x", 16);
    if ((model.year || 0) >= 2014 && !isClassic && ["super", "hyper", "coupe", "sedan", "suv"].indexOf(model.body) >= 0) box(0.6, 1.1, W * 0.7, mat("red", "#d6232a"), rearX - 0.45, ly + 1.2, 0);
    // kapı derzleri ve kemer çizgisi
    var seamM = mat("matte", shade(paint, -0.62)), seamH = hb - g - 6;
    var seams = S.b.doors === 2 ? [S.xw - 1.5, S.xr0 + (S.xr1 - S.xr0) * 0.5, S.xr0 + 1] : [S.xw - 1.5, S.xr0 + (S.xr1 - S.xr0) * 0.55];
    if (!S.hasBed) seams.forEach(function (sx) { box(0.35, seamH, W + 0.25, seamM, sx, g + 3 + seamH / 2, 0); });
    if (isClassic || model.rarity >= 3) box(L * 0.7, 0.5, W + 0.35, mat("chrome", "#d9dde3"), L * 0.5, hb - 2, 0);

    // ---- Aynalar, kapı kolları ----
    var paintM = mat(PK, paint), mirM = accent && (ST.roof === "accent" || ST.livery === "twotone") ? mat(PK, accent) : paintM;
    [-1, 1].forEach(function (sgn) {
      var mir = box(5, 3.6, 4.5, mirM, S.xw - 1, topY(hb) + 4, sgn * (halfW + 2.6)); mir.userData.part = "mirror"; mir.userData.side = sgn;
      var mg = new T.Mesh(new T.PlaneGeometry(3.6, 2.6), mat("chrome", "#bfd2e6")); mg.position.set(-2.55, 0, 0); mg.rotation.y = -Math.PI / 2; mir.add(mg);
      box(1.2, 1.2, 2.4, darkM, S.xw - 1, topY(hb) + 2.4, sgn * (halfW + 0.8));
      var doors = S.b.doors === 2 ? [S.xr0 + (S.xr1 - S.xr0) * 0.5 + 2, S.xw - 1] : [S.xw - 2];
      doors.forEach(function (dx) { box(6, 1.6, 0.8, darkM, dx - 6, topY(hb) - 7, sgn * (halfW + 0.3)); });
    });

    // ---- Özellikler ----
    var wingKind = ST.wing !== "stock" ? ST.wing : (S.b.wing || S.has("wing")) ? "gt" : (S.b.lip || S.has("lip")) ? "lip" : "none";
    var wingM = ST.hood === "carbon" || ST.roof === "carbon" ? mat("carbon", "#fff") : paintM;
    if (wingKind === "gt") {
      box(2, 9, 2, darkM, 5, topY(hb) + 4.5, -(halfW - 8)); box(2, 9, 2, darkM, 5, topY(hb) + 4.5, halfW - 8);
      box(10, 1.6, W + 4, wingM, 5, topY(hb) + 9.5, 0); [-1, 1].forEach(function (sg) { box(11, 5, 0.8, darkM, 5, topY(hb) + 9.5, sg * (W / 2 + 2.2)); });
    } else if (wingKind === "swan") {
      [-1, 1].forEach(function (sg) { box(2, 14, 1.4, darkM, 9, topY(hb) + 9, sg * (halfW - 10), [0, 0, 0.35]); box(12, 6, 0.8, darkM, 4, topY(hb) + 15.5, sg * (W / 2 + 2.4)); });
      box(12, 1.4, W + 5, wingM, 4, topY(hb) + 15.5, 0, [0, 0, 0.12]);
    } else if (wingKind === "duck") box(7, 3.2, W - 2, paintM, 2.5, topY(hb) + 1.8, 0, [0, 0, -0.35]);
    else if (wingKind === "lip") box(4, 2.5, W, darkM, 1.5, topY(hb) + 1.2, 0);
    if ((S.b.rack || S.has("rack")) && S.roof === "box") {
      var rl = S.xr1 - S.xr0 - 8, rc = (S.xr0 + S.xr1) / 2;
      box(rl, 2.2, 2, darkM, rc, topY(hr) + 1.6, -(halfW - 5)); box(rl, 2.2, 2, darkM, rc, topY(hr) + 1.6, halfW - 5);
      box(2, 1.6, W - 8, darkM, rc - rl * 0.3, topY(hr) + 2.6, 0); box(2, 1.6, W - 8, darkM, rc + rl * 0.3, topY(hr) + 2.6, 0);
    }
    if (S.b.spare || S.has("spare")) { cyl(7.5, 4, tyreM, rearX - 2.6, (hb + g) / 2 + 6, W * 0.18, "x", 20); cyl(4.5, 4.6, hubM, rearX - 2.6, (hb + g) / 2 + 6, W * 0.18, "x", 12); }
    if (S.has("lightbar")) { box(4, 3, W - 14, darkM, S.xr0 + 8, topY(hr) + 1.6, 0); box(4.4, 1.6, W - 16, mat("light", "#ffd36a"), S.xr0 + 8, topY(hr) + 1.6, 0); }
    if (S.b.stripes || S.has("stripes") || ST.livery === "stripes") {
      var stM = mat("matte", ST.livery === "stripes" ? (ST.accent || "#f4f4f2") : S.has("stripes-dark") ? "#1b1d22" : "#f4f4f2");
      [-5, 5].forEach(function (z) {
        box(L - S.xw - 6, 0.6, 6, stM, (S.xw + L) / 2 + 1, topY(hb) + 0.2, z);
        if (S.roof !== "open") box(Math.max(4, S.xr1 - S.xr0 - 6), 0.6, 6, stM, (S.xr0 + S.xr1) / 2, topY(hr) + 0.2 + ((S.roof === "round" || S.roof === "soft") ? 2.5 : 0), z);
        if (S.xs > 10) box(S.xs - 4, 0.6, 6, stM, S.xs / 2, topY(hb) + 0.2, z);
      });
    }
    if (S.b.number || S.has("number") || ST.livery === "number") {
      var nx2 = S.xr0 + (S.xr1 - S.xr0) * 0.5 + 2, numV = 2 + (parseInt(String((inst && inst.vin) || model.id).replace(/\D/g, "").slice(-2) || "7", 10) % 97);
      var numM = ST.livery === "number" ? new T.MeshStandardMaterial({ map: numberTex(numV, "#f4f4f2", ST.accent || "#15171b"), roughness: 0.5 }) : mat("matte", "#ffffff");
      [-1, 1].forEach(function (sgn) { var nb = new T.Mesh(new T.PlaneGeometry(13, 13), numM); nb.position.set(nx2, (g + hb) / 2 + 3, sgn * (halfW + 0.45)); if (sgn < 0) nb.rotation.y = Math.PI; grp.add(nb); });
    }
    if (ST.livery === "side") { var sideM = mat("matte", ST.accent || "#f4f4f2"); [-1, 1].forEach(function (sgn) { box(L * 0.82, 2.2, 0.6, sideM, L * 0.5, g + (hb - g) * 0.55, sgn * (halfW + 0.25)); box(L * 0.6, 0.9, 0.6, sideM, L * 0.56, g + (hb - g) * 0.55 - 2.6, sgn * (halfW + 0.25)); }); }
    // çift renk üst / tavan / kaput / karbon
    var topM = function (kind) { return kind === "carbon" ? mat("carbon", "#fff") : mat(PK, accent || "#15171b"); };
    if (S.roof !== "open" && (ST.livery === "twotone" || ST.roof === "accent" || ST.roof === "carbon")) box(Math.max(4, S.xr1 - S.xr0 - 2), 0.7, W * 0.86, topM(ST.roof === "carbon" ? "carbon" : "accent"), (S.xr0 + S.xr1) / 2, topY(hr) + 0.25 + ((S.roof === "round" || S.roof === "soft") ? 2.3 : 0), 0);
    if (ST.livery === "twotone" || ST.hood === "carbon") box(L - S.xw - 5, 0.7, W * 0.88, topM(ST.hood === "carbon" ? "carbon" : "accent"), (S.xw + L) / 2, topY(hb) + 0.25, 0);
    if (ST.livery === "twotone" && S.xs > 10) box(S.xs - 3, 0.7, W * 0.88, topM("accent"), S.xs / 2, topY(hb) + 0.25, 0);
    if (ST.hood === "vents") [-1, 1].forEach(function (sg) { for (var hv = 0; hv < 4; hv++) box(1.2, 0.9, W * 0.16, mat("matte", "#0b0c0e"), S.xw + (L - S.xw) * 0.35 + hv * 2.4, topY(hb) + 0.4, sg * W * 0.18); });
    if (ST.roof === "scoop" && S.roof !== "open") box(8, 3, W * 0.28, ST.roof === "carbon" ? mat("carbon", "#fff") : paintM, S.xr1 - 6, topY(hr) + 1.8 + ((S.roof === "round" || S.roof === "soft") ? 2.3 : 0), 0);
    if (ST.neon === "on") { var nm = new T.Mesh(new T.PlaneGeometry(L * 1.05, W * 1.25), mat("neon", ST.neonColor)); nm.rotation.x = -Math.PI / 2; nm.position.set(L / 2, 0.6, 0); nm.renderOrder = 1; nm.userData.neon = true; grp.add(nm);
      [-1, 1].forEach(function (sg) { box(L * 0.7, 0.6, 0.6, mat("light", ST.neonColor), L / 2, bottomY - 0.6, sg * (halfW - 2)); }); }
    if (S.has("widebody")) { box(L * 0.92, 2.4, 3, mat("matte", dark), L / 2, bottomY + 1.2, -(halfW + 1)); box(L * 0.92, 2.4, 3, mat("matte", dark), L / 2, bottomY + 1.2, halfW + 1); }

    grp.position.x = -L / 2; // merkez: x=0 aracın ortası, y=0 zemin
    var wrap = new T.Group(); wrap.add(grp);
    var blob = new T.Mesh(new T.PlaneGeometry(L * 1.18, W * 1.45), new T.MeshBasicMaterial({ map: blobTex(), transparent: true, depthWrite: false, opacity: 0.85 }));
    blob.rotation.x = -Math.PI / 2; blob.position.y = 0.35; blob.renderOrder = -1; blob.userData.blob = true; wrap.add(blob);
    wrap.userData = { L: L, W: W, H: hr + BS + 3 };
    return wrap;
  }

  // ---------- Küçük görsel (thumbnail) üretici ----------
  var thumb = null;
  function thumbnail(model, inst, brands, w, h) {
    var T = root.THREE;
    if (!thumb) {
      var canvas = document.createElement("canvas");
      var renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
      renderer.setPixelRatio(1); renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
      renderer.outputEncoding = T.sRGBEncoding; renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95;
      var scene = new T.Scene();
      scene.environment = envFor(renderer);
      scene.add(new T.HemisphereLight(0xdfe8f5, 0x6a5f55, 0.4));
      var key = new T.DirectionalLight(0xffffff, 0.95); key.position.set(60, 110, 70); key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024); key.shadow.camera.left = -90; key.shadow.camera.right = 90; key.shadow.camera.top = 90; key.shadow.camera.bottom = -90; key.shadow.camera.far = 400; key.shadow.bias = -0.0005;
      scene.add(key);
      var fill = new T.DirectionalLight(0xbfd4ff, 0.35); fill.position.set(-80, 40, -40); scene.add(fill);
      var floor = new T.Mesh(new T.PlaneGeometry(400, 400), new T.ShadowMaterial({ opacity: 0.28 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
      var cam = new T.PerspectiveCamera(28, 1, 10, 2000);
      thumb = { renderer: renderer, scene: scene, cam: cam, canvas: canvas, cur: null };
    }
    w = w || 360; h = h || 230;
    thumb.renderer.setSize(w, h, false); thumb.cam.aspect = w / h; thumb.cam.updateProjectionMatrix();
    if (thumb.cur) thumb.scene.remove(thumb.cur);
    var car = build(model, inst, brands); thumb.scene.add(car); thumb.cur = car;
    var d = car.userData, radius = Math.sqrt(d.L * d.L + d.W * d.W + d.H * d.H) / 2;
    var dist = radius / Math.sin(thumb.cam.fov * Math.PI / 360) * 1.02;
    var dir = new T.Vector3(1, 0.5, 0.78).normalize();
    thumb.cam.position.copy(dir.multiplyScalar(dist)); thumb.cam.position.y += d.H * 0.1;
    thumb.cam.lookAt(0, d.H * 0.42, 0);
    thumb.renderer.render(thumb.scene, thumb.cam);
    return thumb.canvas.toDataURL("image/png");
  }

  root.VVCar3D = { available: available, build: build, spec: spec, thumbnail: thumbnail, mat: mat, envFor: envFor };
})(typeof self !== "undefined" ? self : this);
