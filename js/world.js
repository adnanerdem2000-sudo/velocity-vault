/* Velocity Vault — açık dünya: "Vault Şehri".
   Saf mantık (Node'da test edilir): harita/yol ağı üretimi, serbest sürüş fiziği, statik ve araç-araç çarpışması
   (race.js'in OBB + itme çözücüsü), trafik, yayalar, polis/aranma seviyesi, hız kameraları, sokak yarışları,
   teslimat ve çekici görevleri, GPS rota bulma. Görselleştirme js/world3d.js içindedir.
   Birimler metre ve saniye; x doğu, z güney (kuzey −z). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./race.js"), require("./craft.js"));
  else root.VVWorld = factory(root.VVRace, root.VVCraft);
})(typeof self !== "undefined" ? self : this, function (R, C) {
  "use strict";

  var HALF = 1400, RING = 560, RC = 110, SEA_X = 600;
  // Kara (ana şehir yarımadası), Martı Adası ve köprü; geri kalan her yer deniz
  var LAND = { x0: -820, x1: 600, z0: -820, z1: 820 }, ISLAND = { x0: 900, x1: 1240, z0: -460, z1: 160 }, BRIDGE = { x0: 600, x1: 900, z: -140, hw: 9 };
  var GRID = [-280, -140, 0, 140, 280];
  var SPEED = { highway: 25, avenue: 14, street: 12.5, industrial: 11, villa: 10, port: 9, runway: 0, access: 7, bridge: 22, island: 13 };
  var SURF = { road: { grip: 1, top: 1 }, pave: { grip: 0.95, top: 0.9 }, grass: { grip: 0.72, top: 0.62 }, sand: { grip: 0.6, top: 0.5 } };

  function rng(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function angDiff(a, b) { var d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }
  function hypot(x, z) { return Math.sqrt(x * x + z * z); }
  function segDist(px, pz, ax, az, bx, bz) {
    var dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz, t = l2 ? clamp(((px - ax) * dx + (pz - az) * dz) / l2, 0, 1) : 0;
    var x = ax + dx * t, z = az + dz * t; return { d: hypot(px - x, pz - z), t: t, x: x, z: z };
  }
  function pointRectDist(px, pz, x, z, hx, hz) { var dx = Math.max(Math.abs(px - x) - hx, 0), dz = Math.max(Math.abs(pz - z) - hz, 0); return hypot(dx, dz); }
  function segRectDist(ax, az, bx, bz, x, z, hx, hz) {
    // kesişim (Liang–Barsky); yoksa uç noktalar ve köşeler arası en kısa mesafe
    var t0 = 0, t1 = 1, dx = bx - ax, dz = bz - az, p = [-dx, dx, -dz, dz], q = [ax - (x - hx), (x + hx) - ax, az - (z - hz), (z + hz) - az], inside = true;
    for (var i = 0; i < 4; i++) { if (p[i] === 0) { if (q[i] < 0) { inside = false; break; } } else { var r = q[i] / p[i]; if (p[i] < 0) { if (r > t1) { inside = false; break; } if (r > t0) t0 = r; } else { if (r < t0) { inside = false; break; } if (r < t1) t1 = r; } } }
    if (inside && t0 <= t1) return 0;
    var d = Math.min(pointRectDist(ax, az, x, z, hx, hz), pointRectDist(bx, bz, x, z, hx, hz));
    [[x - hx, z - hz], [x + hx, z - hz], [x - hx, z + hz], [x + hx, z + hz]].forEach(function (c) { d = Math.min(d, segDist(c[0], c[1], ax, az, bx, bz).d); });
    return d;
  }

  // ---------- Uzamsal ızgara ----------
  function Grid(cell) { this.cell = cell; this.m = {}; this.stamp = 0; }
  Grid.prototype.add = function (minx, minz, maxx, maxz, item) {
    var c = this.cell, i0 = Math.floor(minx / c), i1 = Math.floor(maxx / c), j0 = Math.floor(minz / c), j1 = Math.floor(maxz / c);
    for (var i = i0; i <= i1; i++) for (var j = j0; j <= j1; j++) { var k = i + "," + j; (this.m[k] = this.m[k] || []).push(item); }
  };
  Grid.prototype.query = function (x, z, r) {
    var c = this.cell, out = [], st = ++this.stamp;
    for (var i = Math.floor((x - r) / c); i <= Math.floor((x + r) / c); i++) for (var j = Math.floor((z - r) / c); j <= Math.floor((z + r) / c); j++) {
      var l = this.m[i + "," + j]; if (!l) continue;
      for (var k = 0; k < l.length; k++) { var it = l[k]; if (it._st !== st) { it._st = st; out.push(it); } }
    }
    return out;
  };

  // ---------- Şehir üretimi ----------
  function buildCity(seed) {
    var r = rng(seed || 20261114);
    var W = { half: HALF, ring: RING, seaX: SEA_X, grid: GRID, nodes: [], nodeMap: {}, edges: [], roads: [], blocks: [], buildings: [], props: [], colliders: [], places: [], races: [], cams: [], loops: [], areas: [], port: { x0: 600, x1: 790, z0: 160, z1: 420 }, land: LAND, island: ISLAND, bridge: BRIDGE, craftSpots: [] };
    W.isWater = function (x, z) { return isWaterAt(W, x, z); };
    W.isSea = function (x, z) { return isWaterAt(W, x, z, true); };
    W.groundAt = function (x, z) { return groundAt(W, x, z); };
    function node(x, z) { x = Math.round(x); z = Math.round(z); var k = x + "," + z, n = W.nodeMap[k]; if (!n) { n = { id: W.nodes.length, x: x, z: z, edges: [] }; W.nodeMap[k] = n; W.nodes.push(n); } return n; }
    function road(pts, w, kind, name, opts) {
      opts = opts || {};
      var rd = { id: W.roads.length, pts: pts.map(function (p) { return [Math.round(p[0]), Math.round(p[1])]; }), w: w, kind: kind, name: name, traffic: opts.traffic !== false && SPEED[kind] > 0, speed: opts.speed || SPEED[kind] };
      W.roads.push(rd);
      for (var i = 0; i < rd.pts.length - 1; i++) {
        var a = node(rd.pts[i][0], rd.pts[i][1]), b = node(rd.pts[i + 1][0], rd.pts[i + 1][1]); if (a === b) continue;
        var e = { id: W.edges.length, a: a.id, b: b.id, w: w, kind: kind, road: rd.id, name: name, len: hypot(b.x - a.x, b.z - a.z), traffic: rd.traffic, speed: rd.speed };
        W.edges.push(e); a.edges.push(e.id); b.edges.push(e.id);
      }
      return rd;
    }
    function arc(cx, cz, rad, a0, a1, steps) { var out = []; for (var i = 0; i <= steps; i++) { var a = lerp(a0, a1, i / steps); out.push([cx + Math.cos(a) * rad, cz + Math.sin(a) * rad]); } return out; }
    var D = Math.PI / 180, C = RING - RC;
    // Çevre otoyolu (saat yönünde), bağlantı noktaları köşe olarak eklenir
    var ring = [[-C, -RING], [-280, -RING], [0, -RING], [280, -RING], [C, -RING]]
      .concat(arc(C, -C, RC, -90 * D, 0, 6).slice(1))
      .concat([[RING, -280], [RING, -140], [RING, 0], [RING, 280], [RING, C]].slice(0))
      .concat(arc(C, C, RC, 0, 90 * D, 6).slice(1))
      .concat([[280, RING], [0, RING], [-280, RING], [-C, RING]])
      .concat(arc(-C, C, RC, 90 * D, 180 * D, 6).slice(1))
      .concat([[-RING, 280], [-RING, 0], [-RING, -280], [-RING, -C]])
      .concat(arc(-C, -C, RC, 180 * D, 270 * D, 6).slice(1));
    road(ring, 20, "highway", "Sahil Çevre Otoyolu");
    // Merkez ızgarası
    GRID.forEach(function (g) {
      var w = g === 0 ? 16 : 14, kind = g === 0 ? "avenue" : "street";
      road(GRID.map(function (z) { return [g, z]; }), w, kind, g === 0 ? "Cumhuriyet Bulvarı" : "Cadde " + (GRID.indexOf(g) + 1));
      road(GRID.map(function (x) { return [x, g]; }), w, kind, g === 0 ? "Sahil Bulvarı" : "Sokak " + (GRID.indexOf(g) + 1));
    });
    // Arterler
    road([[0, -280], [0, -RING]], 16, "avenue", "Kuzey Arteri");
    road([[0, 280], [0, 420], [0, RING]], 16, "avenue", "Güney Arteri");
    road([[-280, 0], [-420, 0], [-RING, 0]], 16, "avenue", "Batı Arteri");
    road([[280, 0], [RING, 0]], 16, "avenue", "Doğu Arteri");
    // Sanayi
    road([[-280, 280], [-280, 420], [-280, RING]], 12, "industrial", "Sanayi 1. Cadde");
    road([[280, 280], [280, 420], [280, RING]], 12, "industrial", "Sanayi 2. Cadde");
    road([[-280, 420], [-140, 420], [0, 420], [140, 420], [280, 420]], 12, "industrial", "Fabrikalar Yolu");
    // Liman
    road([[280, 280], [RING, 280]], 14, "street", "Liman Yolu");
    road([[RING, 280], [700, 280]], 14, "port", "İskele");
    road([[700, 190], [700, 280], [700, 400]], 12, "port", "Konteyner Hattı");
    // Tepe (villalar): kıvrımlı yol
    var tepe = [], A = [-280, -280], B = [-C, -RING], dx = B[0] - A[0], dz = B[1] - A[1], L = hypot(dx, dz), px = -dz / L, pz = dx / L;
    for (var i = 0; i <= 14; i++) { var t = i / 14, off = Math.sin(t * Math.PI * 2) * 55; tepe.push([A[0] + dx * t + px * off, A[1] + dz * t + pz * off]); }
    road(tepe, 10, "villa", "Tepe Yolu");
    road([[-140, -280], [-150, -350], [-200, -410], [-280, -430], tepe[7]], 10, "villa", "Çam Yolu");
    // Stadyum girişi ve havaalanı
    road([[-420, 0], [-420, -80]], 12, "access", "Pist Girişi");
    road([[280, -280], [280, -430]], 12, "street", "Havaalanı Yolu");
    road([[40, -430], [280, -430], [480, -430]], 28, "runway", "Eski Havaalanı Pisti", { traffic: false });
    // Martı Köprüsü ve ada yolları
    road([[RING, -140], [600, -140], [750, -140], [900, -140], [930, -140]], 16, "bridge", "Martı Köprüsü");
    road([[930, -140], [930, -430], [1210, -430], [1210, 130], [930, 130], [930, -140]], 12, "island", "Ada Çevre Yolu");
    road([[930, -140], [1070, -140], [1210, -140]], 12, "island", "Fener Yolu");

    // Kenar ızgarası (yol sorguları)
    W.edgeGrid = new Grid(50);
    W.edges.forEach(function (e) { var a = W.nodes[e.a], b = W.nodes[e.b], m = e.w / 2 + 2; W.edgeGrid.add(Math.min(a.x, b.x) - m, Math.min(a.z, b.z) - m, Math.max(a.x, b.x) + m, Math.max(a.z, b.z) + m, e); });
    W.colGrid = new Grid(40);

    function roadClear(x, z, hx, hz, margin) {
      var near = W.edgeGrid.query(x, z, Math.max(hx, hz) + 30);
      for (var i = 0; i < near.length; i++) { var e = near[i], a = W.nodes[e.a], b = W.nodes[e.b]; if (segRectDist(a.x, a.z, b.x, b.z, x, z, hx, hz) < e.w / 2 + margin) return false; }
      return true;
    }
    W.reserved = [{ x: 150, z: -395, hx: 70, hz: 15 }]; // havaalanı apronu
    function free(x, z, hx, hz, margin) {
      for (var q = 0; q < W.reserved.length; q++) { var rv = W.reserved[q]; if (Math.abs(rv.x - x) < rv.hx + hx + margin && Math.abs(rv.z - z) < rv.hz + hz + margin) return false; }
      var near = W.colGrid.query(x, z, Math.max(hx, hz) + margin + 30);
      for (var i = 0; i < near.length; i++) { var c = near[i]; if (Math.abs(c.x - x) < c.hx + hx + margin && Math.abs(c.z - z) < c.hz + hz + margin) return false; }
      return true;
    }
    function collider(x, z, hx, hz, kind, extra) { var c = Object.assign({ id: W.colliders.length, x: x, z: z, hx: hx, hz: hz, kind: kind }, extra || {}); W.colliders.push(c); W.colGrid.add(x - hx, z - hz, x + hx, z + hz, c); return c; }
    function building(x, z, w, d, h, kind, district, extra) {
      var b = Object.assign({ id: W.buildings.length, x: x, z: z, w: w, d: d, h: h, kind: kind, district: district, tint: r() }, extra || {});
      W.buildings.push(b); b.col = collider(x, z, w / 2, d / 2, "building", { h: h }); return b;
    }
    function inSea(x, z) { return isWaterAt(W, x, z) || isWaterAt(W, x + 3, z) || isWaterAt(W, x - 3, z) || isWaterAt(W, x, z + 3) || isWaterAt(W, x, z - 3); }


    // ---- Bloklar ----
    function hw(g) { return g === 0 ? 8 : 7; }
    var blocks = {};
    for (var bi = 0; bi < 4; bi++) for (var bj = 0; bj < 4; bj++) {
      var x0 = GRID[bi] + hw(GRID[bi]), x1 = GRID[bi + 1] - hw(GRID[bi + 1]), z0 = GRID[bj] + hw(GRID[bj]), z1 = GRID[bj + 1] - hw(GRID[bj + 1]);
      var bl = { id: "m" + bi + bj, x0: x0, x1: x1, z0: z0, z1: z1, district: "merkez" };
      W.blocks.push(bl); blocks[bi + "," + bj] = bl;
      W.loops.push({ x0: x0 + 2, x1: x1 - 2, z0: z0 + 2, z1: z1 - 2 });
    }
    [[-280, 0, 280, 420, -280, 0], [0, 280, 280, 420, 0, 280], [-280, 0, 420, 560, -280, 0], [0, 280, 420, 560, 0, 280]].forEach(function (q, k) {
      var x0 = q[0] + (q[0] === 0 ? 8 : 6), x1 = q[1] - (q[1] === 0 ? 8 : 6), z0 = q[2] + (q[2] === 280 ? 7 : 6), z1 = q[3] - (q[3] === 560 ? 10 : 6);
      var bl = { id: "s" + k, x0: x0, x1: x1, z0: z0, z1: z1, district: "sanayi" }; W.blocks.push(bl); blocks["s" + k] = bl;
    });

    // ---- Özel mekânlar ----
    function special(bl, side, along, w, d, h, place) {
      // side: yolun bulunduğu kenar; along: o kenar boyunca merkez (0..1)
      var fore = place.fore || 20, sw = 5, x, z, door, spawn, hd;
      if (side === "n" || side === "s") {
        x = lerp(bl.x0 + sw + w / 2, bl.x1 - sw - w / 2, along);
        z = side === "n" ? bl.z0 + sw + fore + d / 2 : bl.z1 - sw - fore - d / 2;
        door = [x, side === "n" ? z - d / 2 - 1.5 : z + d / 2 + 1.5]; hd = side === "n" ? -Math.PI / 2 : Math.PI / 2;
        spawn = { x: x + w * 0.28, z: side === "n" ? bl.z0 + sw + fore * 0.5 : bl.z1 - sw - fore * 0.5, h: hd };
      } else {
        z = lerp(bl.z0 + sw + w / 2, bl.z1 - sw - w / 2, along);
        x = side === "w" ? bl.x0 + sw + fore + d / 2 : bl.x1 - sw - fore - d / 2;
        door = [side === "w" ? x - d / 2 - 1.5 : x + d / 2 + 1.5, z]; hd = side === "w" ? Math.PI : 0;
        spawn = { x: side === "w" ? bl.x0 + sw + fore * 0.5 : bl.x1 - sw - fore * 0.5, z: z + w * 0.28, h: hd };
        var t = w; w = d; d = t;
      }
      var b = building(x, z, w, d, h, place.kind || "shop", bl.district, { place: place.id, color: place.color, sign: place.name, face: side });
      // ön avlu: başka bina girmesin
      if (side === "n") W.reserved.push({ x: x, z: (bl.z0 + z - d / 2) / 2, hx: w / 2 + 4, hz: (z - d / 2 - bl.z0) / 2 });
      else if (side === "s") W.reserved.push({ x: x, z: (bl.z1 + z + d / 2) / 2, hx: w / 2 + 4, hz: (bl.z1 - z - d / 2) / 2 });
      else if (side === "w") W.reserved.push({ x: (bl.x0 + x - w / 2) / 2, z: z, hx: (x - w / 2 - bl.x0) / 2, hz: d / 2 + 4 });
      else W.reserved.push({ x: (bl.x1 + x + w / 2) / 2, z: z, hx: (bl.x1 - x - w / 2) / 2, hz: d / 2 + 4 });
      var pl = Object.assign({ x: door[0], z: door[1], radius: 4.5, spawn: spawn, building: b.id, face: side }, place);
      if (pl.out === undefined) pl.out = hd;
      if (pl.type === "career") { pl.interior = "isyeri"; pl.employer = pl.employer || pl.name.split(" · ")[0]; }
      W.places.push(pl); return pl;
    }
    special(blocks["0,3"], "n", 0.12, 36, 24, 9, { id: "garaj", type: "garaj", name: "Ev Garajı", icon: "🏠", color: "#c46a1a", kind: "garage", desc: "Araçlarını çıkar, günü bitir, garaj ekranını aç." });
    special(blocks["0,3"], "n", 0.95, 22, 16, 7, { id: "kiralama", type: "kiralama", name: "Velocity Kiralama", icon: "🔑", color: "#2bb5a0", kind: "shop", fore: 22, desc: "Günlük araç kirala." });
    special(blocks["3,0"], "s", 0.5, 34, 22, 7, { id: "yikama", type: "career", career: "yikama", name: "Köpük Oto Yıkama", icon: "🧽", color: "#1d6fd8", kind: "wash", desc: "Yıkama işleri: birinci şahıs süngerle." });
    special(blocks["2,0"], "s", 0.3, 26, 20, 26, { id: "sofor", type: "career", career: "sofor", name: "Kurye ve Transfer Ofisi", icon: "🚖", color: "#f2c230", kind: "office", desc: "Şehir içi teslimat ve transfer görevleri." });
    special(blocks["2,2"], "n", 0.5, 46, 26, 11, { id: "galeri", type: "career", career: "galeri", name: "Velocity Galeri", icon: "🏷️", color: "#c8102e", kind: "showroom", screen: "pazar", fore: 26, desc: "Araç pazarı, müzayede, satış işleri." });
    special(blocks["1,2"], "e", 0.5, 30, 20, 14, { id: "ekspertiz", type: "career", career: "ekspertiz", name: "Net Ekspertiz", icon: "🔍", color: "#6a0dad", kind: "office", desc: "Kusur tespiti ve değerleme." });
    special(blocks["3,3"], "n", 0.5, 50, 30, 16, { id: "muze", type: "screen", screen: "koleksiyon", name: "Otomobil Müzesi", icon: "🏛️", color: "#8c1c2b", kind: "museum", desc: "Koleksiyon setleri ve araç kataloğu." });
    special(blocks.s0, "n", 0.3, 40, 26, 9, { id: "tamir", type: "career", career: "tamir", name: "Usta Tamirhane", icon: "🔧", color: "#b4121b", kind: "workshop", desc: "Tamir işleri; aracının hasarını onar." });
    special(blocks.s1, "n", 0.15, 34, 24, 9, { id: "boya", type: "career", career: "boya", name: "Renk Boyahane", icon: "🎨", color: "#e07b00", kind: "workshop", desc: "Boya ve kaporta işleri." });
    special(blocks.s1, "n", 0.85, 34, 24, 10, { id: "tuning", type: "career", career: "tuning", name: "Turbo Garaj · Dyno", icon: "⚙️", color: "#101418", kind: "workshop", screen: "modifiye", desc: "Dyno işleri ve modifiye merkezi." });
    special(blocks.s2, "n", 0.85, 30, 22, 8, { id: "lastik", type: "career", career: "lastik", name: "Hızlı Lastik", icon: "🛞", color: "#2b6cd6", kind: "workshop", desc: "Lastik değişimi, balans; bijonları yıldız sırasıyla sık." });
    special(blocks.s2, "n", 0.3, 40, 26, 8, { id: "cekici", type: "career", career: "cekici", name: "Çekici Deposu", icon: "🚛", color: "#5b6670", kind: "depot", fore: 28, desc: "Yolda kalanları çek, depoya getir." });
    // Stadyum (Vault Circuit) ve havaalanı
    building(-420, -170, 170, 130, 22, "stadium", "bati", { place: "circuit", sign: "VAULT CIRCUIT", color: "#c46a1a" });
    W.reserved.push({ x: -420, z: -80, hx: 34, hz: 26 });
    W.places.push({ id: "circuit", type: "screen", screen: "etkinlik", name: "Vault Circuit", icon: "🏁", color: "#c46a1a", x: -420, z: -96, radius: 6, desc: "Pist yarışları, madalyalar, test pilotu işleri.", spawn: { x: -428, z: -60, h: Math.PI / 2 } });
    [[150, -470], [250, -470], [350, -470]].forEach(function (q, k) { building(q[0], q[1], 60, 34, 14, "hangar", "havaalani", { sign: k === 1 ? "HANGAR 2" : null }); });

    // ---- Merkez blokları: genel doldurma ----
    function fillBlock(bl, kind) {
      var sw = 5, nx = 3, nz = 3, lw = (bl.x1 - bl.x0 - 2 * sw) / nx, ld = (bl.z1 - bl.z0 - 2 * sw) / nz;
      for (var i = 0; i < nx; i++) for (var j = 0; j < nz; j++) {
        var cx = bl.x0 + sw + lw * (i + 0.5), cz = bl.z0 + sw + ld * (j + 0.5);
        if (kind === "merkez" && r() < 0.12) continue; // meydan / otopark boşluğu
        var w = lw * (0.62 + r() * 0.3), d = ld * (0.62 + r() * 0.3);
        if (kind === "sanayi") { w = lw * (0.7 + r() * 0.25); d = ld * (0.55 + r() * 0.3); }
        if (!free(cx, cz, w / 2, d / 2, 2) || !roadClear(cx, cz, w / 2, d / 2, 3)) continue;
        var dist = hypot(cx, cz), h = kind === "sanayi" ? 8 + r() * 7 : 14 + Math.max(0, 1 - dist / 420) * (50 + r() * 45) + r() * 10;
        var bk = kind === "sanayi" ? "warehouse" : (h > 45 ? "tower" : r() < 0.5 ? "office" : "apartment");
        building(cx, cz, w, d, h, bk, bl.district);
      }
    }
    W.blocks.forEach(function (bl) { if (bl.id === "m11") return; fillBlock(bl, bl.district); });
    // Park
    var park = blocks["1,1"]; park.park = true;
    for (var tp = 0; tp < 46; tp++) { var tx = lerp(park.x0 + 8, park.x1 - 8, r()), tz = lerp(park.z0 + 8, park.z1 - 8, r()); if (hypot(tx - (park.x0 + park.x1) / 2, tz - (park.z0 + park.z1) / 2) < 16) continue; W.props.push({ type: "tree", x: tx, z: tz, s: 0.8 + r() * 0.6 }); collider(tx, tz, 0.4, 0.4, "tree"); }
    W.props.push({ type: "fountain", x: (park.x0 + park.x1) / 2, z: (park.z0 + park.z1) / 2 }); collider((park.x0 + park.x1) / 2, (park.z0 + park.z1) / 2, 5, 5, "fountain");

    // ---- Serbest alan doldurma ----
    function fillArea(x0, x1, z0, z1, n, wr, dr, hr, kind, district, margin) {
      var placed = 0, tries = 0;
      while (placed < n && tries < n * 40) {
        tries++;
        var w = lerp(wr[0], wr[1], r()), d = lerp(dr[0], dr[1], r()), x = lerp(x0, x1, r()), z = lerp(z0, z1, r());
        if (inSea(x + w / 2, z + d / 2) || inSea(x - w / 2, z - d / 2) || inSea(x + w / 2, z - d / 2) || inSea(x - w / 2, z + d / 2) || !free(x, z, w / 2, d / 2, 4) || !roadClear(x, z, w / 2, d / 2, margin)) continue;
        if (Math.abs(x) > RING - 15 || Math.abs(z) > RING - 15) { if (Math.abs(x) < RING + 20 && Math.abs(z) < RING + 20) continue; }
        building(x, z, w, d, lerp(hr[0], hr[1], r()), kind, district); placed++;
      }
    }
    fillArea(-545, -300, -280, 280, 34, [16, 30], [14, 26], [8, 22], "apartment", "bati", 6);
    fillArea(300, 545, -280, 270, 26, [18, 32], [16, 28], [12, 40], "hotel", "sahil", 6);
    fillArea(300, 545, 300, 545, 12, [24, 44], [18, 32], [8, 13], "warehouse", "liman", 6);
    fillArea(-545, -300, 300, 545, 12, [24, 44], [18, 32], [8, 13], "warehouse", "sanayi", 6);
    fillArea(30, 545, -545, -300, 6, [20, 30], [16, 22], [6, 10], "hangar", "havaalani", 8);
    W.reserved.push({ x: 1185, z: -390, hx: 14, hz: 14 }, { x: 1150, z: -400, hx: 14, hz: 14 }, { x: 1222, z: -300, hx: 14, hz: 14 }, { x: 1225, z: -445, hx: 8, hz: 8 });
    fillArea(950, 1195, -415, 115, 16, [16, 30], [14, 26], [9, 26], "hotel", "ada", 7);
    fillArea(950, 1195, -415, 115, 10, [10, 15], [9, 13], [6, 9], "villa", "ada", 7);
    W.props.push({ type: "lighthouse", x: 1225, z: -445 }); collider(1225, -445, 3, 3, "lighthouse");
    // Villalar: tepe ve çam yolları çevresi
    var villaRoads = W.roads.filter(function (rd) { return rd.kind === "villa"; });
    var vplaced = 0, vtries = 0;
    while (vplaced < 46 && vtries < 3000) {
      vtries++;
      var vr = villaRoads[Math.floor(r() * villaRoads.length)], k2 = Math.floor(r() * (vr.pts.length - 1)), p0 = vr.pts[k2], p1 = vr.pts[k2 + 1], tt = r();
      var bx = lerp(p0[0], p1[0], tt), bz = lerp(p0[1], p1[1], tt), ex = p1[0] - p0[0], ez = p1[1] - p0[1], el = hypot(ex, ez) || 1, side = r() < 0.5 ? -1 : 1, off = 16 + r() * 14;
      var vx = bx + (-ez / el) * off * side, vz = bz + (ex / el) * off * side, vw = 10 + r() * 6, vd = 9 + r() * 5;
      if (!free(vx, vz, vw / 2, vd / 2, 5) || !roadClear(vx, vz, vw / 2, vd / 2, 6) || Math.abs(vx) > RING - 25 || Math.abs(vz) > RING - 25) continue;
      building(vx, vz, vw, vd, 6 + r() * 3, "villa", "tepe", { roofColor: ["#8c3b2b", "#4a4e57", "#6b4a2f"][Math.floor(r() * 3)] }); vplaced++;
    }
    // Liman: konteyner yığınları ve vinçler
    var cols = ["#c8102e", "#1d4ed8", "#f2c230", "#2bb5a0", "#e07b00", "#8c1c2b", "#0b5d3b"];
    for (var cx2 = 0; cx2 < 6; cx2++) for (var cz2 = 0; cz2 < 4; cz2++) {
      var ctx2 = 618 + cx2 * 13, ctz = cz2 < 2 ? 200 + cz2 * 28 : 310 + (cz2 - 2) * 28;
      if (Math.abs(ctx2 - 700) < 12) continue;
      var stack = 1 + Math.floor(r() * 3);
      W.props.push({ type: "container", x: ctx2, z: ctz, stack: stack, color: cols[Math.floor(r() * cols.length)], rot: 0 });
      collider(ctx2, ctz, 1.3, 6.2, "container");
    }
    [[775, 220], [775, 300], [775, 380]].forEach(function (q) { W.props.push({ type: "crane", x: q[0], z: q[1] }); [[-6, -6], [6, -6], [-6, 6], [6, 6]].forEach(function (o) { collider(q[0] + o[0], q[1] + o[1], 0.6, 0.6, "crane"); }); });
    // Deniz duvarı ve dünya sınırı
    // kıyı duvarları (karadaki araçlar denize giremez; tekneler kıyıda durur) — köprü ve liman ağzı açık
    function wallX(x, za, zb) { if (zb > za) collider(x, (za + zb) / 2, 1, (zb - za) / 2, "seawall"); }
    function wallZ(z, xa, xb) { if (xb > xa) collider((xa + xb) / 2, z, (xb - xa) / 2, 1, "seawall"); }
    wallX(LAND.x1 + 1, LAND.z0, BRIDGE.z - BRIDGE.hw); wallX(LAND.x1 + 1, BRIDGE.z + BRIDGE.hw, W.port.z0); wallX(LAND.x1 + 1, W.port.z1, LAND.z1);
    wallX(LAND.x0 - 1, LAND.z0, LAND.z1); wallZ(LAND.z0 - 1, LAND.x0, LAND.x1); wallZ(LAND.z1 + 1, LAND.x0, LAND.x1);
    wallX(ISLAND.x0 - 1, ISLAND.z0, BRIDGE.z - BRIDGE.hw); wallX(ISLAND.x0 - 1, BRIDGE.z + BRIDGE.hw, ISLAND.z1); wallX(ISLAND.x1 + 1, ISLAND.z0, ISLAND.z1);
    wallZ(ISLAND.z0 - 1, ISLAND.x0, ISLAND.x1); wallZ(ISLAND.z1 + 1, ISLAND.x0, ISLAND.x1);
    collider((BRIDGE.x0 + BRIDGE.x1) / 2, BRIDGE.z - BRIDGE.hw - 0.5, (BRIDGE.x1 - BRIDGE.x0) / 2, 0.5, "rail", { deck: true });
    collider((BRIDGE.x0 + BRIDGE.x1) / 2, BRIDGE.z + BRIDGE.hw + 0.5, (BRIDGE.x1 - BRIDGE.x0) / 2, 0.5, "rail", { deck: true });
    collider(695, W.port.z0 - 1, 95, 1, "seawall"); collider(695, W.port.z1 + 1, 95, 1, "seawall"); collider(W.port.x1 + 1, 290, 1, 130, "seawall");
    collider(0, -HALF - 5, HALF, 5, "bound"); collider(0, HALF + 5, HALF, 5, "bound"); collider(-HALF - 5, 0, 5, HALF, "bound"); collider(HALF + 5, 0, 5, HALF, "bound");
    // Orman bandı (çevre otoyolu dışı) ve kumsal
    var trees = 0, tt2 = 0;
    while (trees < 560 && tt2 < 12000) {
      tt2++;
      var onIsl = r() < 0.12, fx = onIsl ? lerp(ISLAND.x0, ISLAND.x1, r()) : lerp(LAND.x0, LAND.x1, r()), fz = onIsl ? lerp(ISLAND.z0, ISLAND.z1, r()) : lerp(LAND.z0, LAND.z1, r());
      if (inSea(fx, fz) || isWaterAt(W, fx + 26, fz) || isWaterAt(W, fx - 26, fz) || isWaterAt(W, fx, fz + 26) || isWaterAt(W, fx, fz - 26)) continue; // kumsal boş kalsın
      var outside = Math.abs(fx) > RING + 22 || Math.abs(fz) > RING + 22 || onIsl;
      var villaZone = fx < -150 && fz < -290 && fx > -RING + 20 && fz > -RING + 20;
      if (!(outside || (villaZone && r() < 0.5))) continue;
      if (!roadClear(fx, fz, 0.5, 0.5, 4) || !free(fx, fz, 0.5, 0.5, 2)) continue;
      W.props.push({ type: outside && fz < 0 ? "pine" : "tree", x: fx, z: fz, s: 0.8 + r() * 0.8 }); collider(fx, fz, 0.45, 0.45, "tree"); trees++;
    }
    // Sokak lambaları (kırılabilir) ve hız kameraları
    W.edges.forEach(function (e) {
      if (e.kind === "runway" || e.kind === "port" || e.kind === "bridge") return;
      var a = W.nodes[e.a], b = W.nodes[e.b], dx3 = (b.x - a.x) / e.len, dz3 = (b.z - a.z) / e.len, step = e.kind === "highway" ? 48 : 36;
      for (var s = 18; s < e.len - 12; s += step) {
        var side2 = (Math.floor(s / step) % 2) ? 1 : -1, off2 = e.w / 2 + 1.6;
        var lx = a.x + dx3 * s - dz3 * off2 * side2, lz = a.z + dz3 * s + dx3 * off2 * side2;
        if (inSea(lx, lz) || !roadClear(lx, lz, 0.3, 0.3, 0.6)) continue;
        if (!free(lx, lz, 0.3, 0.3, 1)) continue;
        var lamp = { type: "lamp", x: lx, z: lz, h: Math.atan2(dx3 * side2, -dz3 * side2) };
        W.props.push(lamp); lamp.col = collider(lx, lz, 0.25, 0.25, "lamp", { breakable: true, prop: W.props.length - 1 });
      }
    });
    W.cams = [{ x: RING + 12, z: -200, limit: 25, road: "Sahil Çevre Otoyolu" }, { x: -RING - 12, z: 200, limit: 25, road: "Sahil Çevre Otoyolu" }, { x: 9, z: -70, limit: 14, road: "Cumhuriyet Bulvarı" }, { x: -200, z: 9, limit: 12.5, road: "Sahil Bulvarı" }];
    W.cams.forEach(function (c) { W.props.push({ type: "speedcam", x: c.x, z: c.z }); collider(c.x, c.z, 0.3, 0.3, "cam"); });
    W.areas = [
      { id: "merkez", name: "Merkez", x0: -280, x1: 280, z0: -280, z1: 280 }, { id: "sanayi", name: "Sanayi", x0: -RING, x1: 280, z0: 280, z1: RING },
      { id: "liman", name: "Liman", x0: 280, x1: 800, z0: 150, z1: RING }, { id: "sahil", name: "Sahil", x0: 280, x1: 800, z0: -280, z1: 150 },
      { id: "tepe", name: "Tepe Villaları", x0: -RING, x1: 0, z0: -RING, z1: -280 }, { id: "havaalani", name: "Eski Havaalanı", x0: 0, x1: RING, z0: -RING, z1: -280 },
      { id: "bati", name: "Batı Yakası", x0: -RING, x1: -280, z0: -280, z1: 280 },
      { id: "kopru", name: "Martı Köprüsü", x0: 600, x1: 900, z0: -150, z1: -130 }, { id: "ada", name: "Martı Adası", x0: ISLAND.x0, x1: ISLAND.x1, z0: ISLAND.z0, z1: ISLAND.z1 },
      { id: "kirsal", name: "Kır", x0: LAND.x0, x1: LAND.x1, z0: LAND.z0, z1: LAND.z1 }, { id: "deniz", name: "Açık Deniz", x0: -HALF, x1: HALF, z0: -HALF, z1: HALF }
    ];

    // ---- Girilebilir binalar: market, kafe, giyim, banka (merkezdeki binaların sokağa bakan cephesinde kapı) ----
    var DOORS = [["market", "Köşe Market", "🛒", "#2bb5a0"], ["kafe", "Kahve Durağı", "☕", "#8c5a34"], ["giyim", "Moda Butik", "👕", "#b46cff"], ["market", "Mavi Market", "🛒", "#1d4ed8"], ["banka", "Vault Bankası", "🏦", "#c9a66b"],
      ["kafe", "Simit Kafe", "☕", "#e07b00"], ["market", "Gece Bakkalı", "🛒", "#0b5d3b"], ["giyim", "Sokak Stili", "👕", "#ff3d6e"], ["market", "Pazar Market", "🛒", "#c8102e"], ["kafe", "Çay Ocağı", "☕", "#6b4a2f"]];
    var cands = W.buildings.filter(function (b) { return b.district === "merkez" && !b.place && ["office", "apartment", "hotel", "tower"].indexOf(b.kind) >= 0 && b.w > 18 && b.d > 18; });
    cands.sort(function (a, b) { return ((a.id * 2654435761) >>> 0) % 1000 - ((b.id * 2654435761) >>> 0) % 1000; });
    var doorN = 0;
    for (var di = 0; di < cands.length && doorN < DOORS.length; di++) {
      var bd = cands[di], blk = W.blocks.find(function (q) { return bd.x > q.x0 && bd.x < q.x1 && bd.z > q.z0 && bd.z < q.z1; }); if (!blk) continue;
      var gaps = [["n", bd.z - bd.d / 2 - blk.z0], ["s", blk.z1 - (bd.z + bd.d / 2)], ["w", bd.x - bd.w / 2 - blk.x0], ["e", blk.x1 - (bd.x + bd.w / 2)]].sort(function (a, b) { return a[1] - b[1]; });
      var fc = gaps[0][0], nrm = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] }[fc], hx = bd.w / 2, hz = bd.d / 2;
      var dx = bd.x + nrm[0] * (hx + 1.1), dz = bd.z + nrm[1] * (hz + 1.1);
      if (W.places.some(function (pl) { return hypot(pl.x - dx, pl.z - dz) < 45; })) continue;
      var D2 = DOORS[doorN++];
      W.places.push({ id: "ic_" + doorN, type: "interior", interior: D2[0], name: D2[1], icon: D2[2], color: D2[3], x: dx, z: dz, radius: 2.4, building: bd.id, face: fc, out: Math.atan2(nrm[1], nrm[0]),
        desc: { market: "İçeri gir: atıştırmalık, tamir kiti, nitro… Kasada dikkat!", kafe: "Kahve iç, zamanı uzat. Kasada fırsat var.", giyim: "Karakterinin kıyafetini değiştir.", banka: "Paranı yatır: polis cezası bankadaki paraya dokunamaz." }[D2[0]] });
      bd.door = { face: fc, x: dx, z: dz, color: D2[3], name: D2[1], icon: D2[2] };
    }
    // ---- Evler: başlangıç dairesi + satılık evler (yola bakan cephede kapı) ----
    function homeDoor(bd, def) {
      var ne = nearestEdge(W, bd.x, bd.z, 120); if (!ne) return null;
      var dx = ne.x - bd.x, dz = ne.z - bd.z, hx = bd.w / 2, hz = bd.d / 2, nrm = Math.abs(dx) / hx > Math.abs(dz) / hz ? [Math.sign(dx), 0] : [0, Math.sign(dz)];
      var px = bd.x + nrm[0] * (hx + 1.1), pz = bd.z + nrm[1] * (hz + 1.1);
      if (isWaterAt(W, px, pz) || W.places.some(function (pl) { return hypot(pl.x - px, pl.z - pz) < 25; })) return null;
      if (W.colliders.some(function (c) { return !c.breakable && c !== bd.col && Math.abs(c.x - px) < c.hx + 0.5 && Math.abs(c.z - pz) < c.hz + 0.5; })) return null;
      var pl = Object.assign({ type: "home", interior: "ev", x: px, z: pz, radius: 2.4, building: bd.id, out: Math.atan2(nrm[1], nrm[0]) }, def);
      bd.door = { face: "x", x: px, z: pz, color: def.color, name: def.name, icon: def.icon }; bd.home = def.id; W.places.push(pl); return pl;
    }
    function pickHome(filter, sortFn, def) { var c = W.buildings.filter(function (b) { return !b.place && !b.door && !b.home && filter(b); }).sort(sortFn); for (var i = 0; i < c.length; i++) { if (homeDoor(c[i], def)) return true; } return false; }
    var gar0 = W.places.find(function (p) { return p.id === "garaj"; });
    pickHome(function (b) { return (b.kind === "apartment" || b.kind === "office") && b.w > 14 && b.d > 14; }, function (a, b) { return hypot(a.x - gar0.x, a.z - gar0.z) - hypot(b.x - gar0.x, b.z - gar0.z); }, { id: "ev_daire", home: "daire", price: 0, name: "Başlangıç Dairen", icon: "🏠", color: "#e8903a", desc: "Senin evin: salon, yatak odası, mutfak. Yatağında uyuyunca gün biter." });
    pickHome(function (b) { return b.district === "sahil" && b.w > 16; }, function (a, b) { return a.x - b.x; }, { id: "ev_rezidans", home: "rezidans", price: 450000, name: "Sahil Rezidans", icon: "🏢", color: "#2bb5a0", desc: "Deniz manzaralı modern daire." });
    pickHome(function (b) { return b.kind === "villa" && b.district === "tepe"; }, function (a, b) { return (a.x + a.z) - (b.x + b.z); }, { id: "ev_villa", home: "villa", price: 1200000, name: "Tepe Villası", icon: "🏡", color: "#c9a66b", desc: "Şömineli, mermer zeminli geniş villa." });
    pickHome(function (b) { return b.district === "ada" && b.kind === "villa"; }, function (a, b) { return b.x - a.x; }, { id: "ev_yali", home: "yali", price: 2500000, name: "Martı Adası Yalısı", icon: "🏝️", color: "#1d6fd8", desc: "Adada denize sıfır yalı." });
    pickHome(function (b) { return b.kind === "tower" && b.district === "merkez"; }, function (a, b) { return b.h - a.h; }, { id: "ev_cati", home: "penthouse", price: 4500000, name: "Gökdelen Çatı Katı", icon: "🌃", color: "#e07b00", desc: "Şehrin en yüksek kulesinde cam duvarlı çatı katı." });
    // Karakol (nezarethane) ve hastane
    pickHome(function (b) { return b.district === "merkez" && (b.kind === "office" || b.kind === "apartment") && b.w > 16 && b.d > 16; }, function (a, b) { return hypot(a.x + 60, a.z - 60) - hypot(b.x + 60, b.z - 60); }, { id: "karakol", type: "interior", interior: "karakol", name: "Merkez Karakolu", icon: "🚓", color: "#1d3fbf", desc: "Polis karakolu ve nezarethane. Aranıyorsan teslim olabilirsin." });
    pickHome(function (b) { return b.district === "merkez" && b.w > 16 && b.d > 16; }, function (a, b) { return hypot(a.x - 60, a.z + 140) - hypot(b.x - 60, b.z + 140); }, { id: "hastane", type: "hospital", name: "Vault Devlet Hastanesi", icon: "🏥", color: "#e34f4f", desc: "Yaralanınca burada kendine gelirsin. Tedavi: canın dolar." });
    // Silah dükkânları, berberler, Rıza Baba'nın kahvesi (hikâye)
    var SHOPS2 = [
      [function (b) { return b.district === "merkez"; }, [140, 140], { id: "silahci_1", type: "interior", interior: "silahci", name: "Vault Silah & Mühimmat", icon: "🔫", color: "#3a3f46", desc: "Tabanca, pompalı, makineli ve mermi. Atış poligonu arkada." }],
      [function (b) { return b.district === "sanayi" || b.district === "liman"; }, [200, 380], { id: "silahci_2", type: "interior", interior: "silahci", name: "Liman Av Bayii", icon: "🔫", color: "#6b4a2f", desc: "Av tüfekleri ve mermi; liman fiyatları." }],
      [function (b) { return b.district === "merkez"; }, [-140, 60], { id: "berber_1", type: "interior", interior: "berber", name: "Makas Berber", icon: "💈", color: "#c8102e", desc: "Saç modeli, saç rengi, sakal." }],
      [function (b) { return b.district === "sahil" || b.district === "bati"; }, [-400, -60], { id: "berber_2", type: "interior", interior: "berber", name: "Usta Kuaför", icon: "💈", color: "#1d4ed8", desc: "Saç modeli, saç rengi, sakal." }],
      [function (b) { return b.district === "bati" || b.district === "merkez"; }, [-330, 120], { id: "riza", type: "story", name: "Rıza Baba'nın Kahvesi", icon: "🎩", color: "#8c5a34", desc: "Rıza Baba'nın işleri: borç tahsili, sıcak plaka, kaçış, liman savaşı, büyük vurgun." }]];
    SHOPS2.forEach(function (q) { pickHome(function (b) { return q[0](b) && b.w > 12 && b.d > 12 && b.h < 60; }, function (a, b) { return hypot(a.x - q[1][0], a.z - q[1][1]) - hypot(b.x - q[1][0], b.z - q[1][1]); }, q[2]); });
    var nodeIn = function (x0, x1, z0, z1, nx, nz) { return W.nodes.filter(function (n) { return n.x > x0 && n.x < x1 && n.z > z0 && n.z < z1; }).sort(function (a, b) { return hypot(a.x - nx, a.z - nz) - hypot(b.x - nx, b.z - nz); })[0]; };
    W.storyPts = { selim: nodeIn(-500, 200, 320, 520, -100, 420), car: nodeIn(320, 760, 200, 520, 600, 300), liman: nodeIn(320, 760, 200, 520, 500, 360) };
    // Hurdacı: çalıntı araç alıcısı (limanda, konteynerlerin arkasında)
    // Marina, havacılık, ada: kiralık deniz/hava araçları; park hâlindekiler çalınabilir
    W.places.push({ id: "marina", type: "craft", fleet: ["jetski", "surat", "yat"], name: "Vault Marina", icon: "⚓", color: "#1d8fd8", x: 588, z: -60, radius: 5, desc: "Jetski, sürat teknesi ve yat kirala. Denize açıl!", spawns: { boat: { x: 611, z: -60, h: 0 } } });
    W.places.push({ id: "havacilik", type: "craft", fleet: ["heli", "ucak", "jet"], name: "Vault Havacılık", icon: "🛩️", color: "#7a8a9a", x: 245, z: -398, radius: 5, desc: "Helikopter, pervaneli uçak ve jet kirala. Pistten kalk.", spawns: { heli: { x: 205, z: -395, h: Math.PI }, plane: { x: 50, z: -430, h: 0 } } });
    W.places.push({ id: "ada_marina", type: "craft", fleet: ["jetski", "surat", "yat", "heli"], name: "Fener Koyu Marina", icon: "⚓", color: "#2bb5a0", x: 1228, z: -300, radius: 5, desc: "Adanın doğusunda marina ve helipad.", spawns: { boat: { x: 1251, z: -300, h: 0 }, heli: { x: 1185, z: -390, h: Math.PI / 2 } } });
    W.craftSpots = [{ type: "jetski", x: 607, z: -32, h: 0.3 }, { type: "surat", x: 612, z: -100, h: -0.2 }, { type: "jetski", x: 1252, z: -250, h: 0 }, { type: "yat", x: 1275, z: 40, h: 1.2 },
                    { type: "heli", x: 120, z: -395, h: 0 }, { type: "ucak", x: 75, z: -395, h: 0 }, { type: "heli", x: 1150, z: -400, h: Math.PI / 2 }];
    // Çeteler ve bölgeleri
    W.gangs = [{ id: "kartal", name: "Liman Kartalları", color: "#c8102e", area: { x0: 300, x1: 780, z0: 180, z1: 540 } },
               { id: "kurt", name: "Sanayi Kurtları", color: "#2b6cd6", area: { x0: -540, x1: 260, z0: 300, z1: 540 } },
               { id: "yilan", name: "Tepe Yılanları", color: "#2fbf71", area: { x0: -540, x1: -20, z0: -540, z1: -300 } }];
    // GTA tarzı can / zırh paketleri (parklar, ara sokaklar, iskele)
    W.pickupSpots = [];
    W.blocks.filter(function (b) { return b.district === "merkez"; }).forEach(function (b, i) { if (i % 3) return; var x = b.x0 + 3, z = b.z0 + 3; if (free(x, z, 0.5, 0.5, 1)) W.pickupSpots.push({ type: i % 2 ? "can" : "zirh", x: x, z: z }); });
    [[620, 360, "zirh"], [-300, 300, "can"], [300, -300, "can"], [1000, -140, "can"], [-470, -500, "zirh"], [150, 420, "can"]].forEach(function (q) { if (!isWaterAt(W, q[0], q[1]) && free(q[0], q[1], 0.5, 0.5, 1)) W.pickupSpots.push({ type: q[2], x: q[0], z: q[1] }); });
    W.places.push({ id: "hurdaci", type: "chop", name: "Hurdacı Rıza", icon: "🔩", color: "#5b6670", x: 655, z: 400, radius: 7, desc: "Sorgusuz araç alır. Çalıntı aracı getir, nakit al." });

    // ---- Sokak yarışları ----
    function rdef(id, name, waypoints, laps, opponents, fee, prize, desc, extra) { var d = Object.assign({ id: id, name: name, waypoints: waypoints, laps: laps, opponents: opponents, fee: fee, prize: prize, desc: desc }, extra || {}); d.path = racePath(W, d); W.races.push(d); W.places.push({ id: "yaris_" + id, type: "race", race: id, name: name, icon: "🏁", color: "#ff3d6e", x: d.path.pts[0].x, z: d.path.pts[0].z, radius: 9, desc: desc }); return d; }
    W.nodeAt = function (x, z) { return W.nodeMap[Math.round(x) + "," + Math.round(z)]; };
    // Trafik ışıkları: merkezdeki dört yollu kavşaklar
    W.signals = W.nodes.filter(function (n) { return n.edges.length >= 4 && Math.abs(n.x) <= 280 && Math.abs(n.z) <= 280; }).map(function (n) { n.signal = { off: (n.id * 7) % 24 }; return n.id; });
    rdef("merkez", "Merkez Turu", [[-140, -140], [140, -140], [140, 140], [-140, 140]], 2, 3, 500, 3200, "Merkez ızgarasında 2 tur; dar köşeler, trafik.");
    rdef("sahil", "Sahil Otoyolu", [[RING, 0], [RING, 280], [280, RING], [0, RING], [-280, RING], [-RING, 280], [-RING, 0], [-RING, -280], [-280, -RING], [0, -RING], [280, -RING], [RING, -280]], 1, 3, 1000, 6500, "Çevre otoyolunda tam tur; yüksek hız.", { loop: true });
    rdef("tepe", "Tepe Tırmanışı", [[-280, -280], [-C, -RING], [-RING, -280], [-RING, 0]], 1, 3, 800, 4800, "Kıvrımlı villa yolundan otoyola iniş.", { sprint: true });
    rdef("liman", "Liman Sprint", [[280, 0], [280, 280], [RING, 280], [700, 280], [700, 400]], 1, 3, 600, 3600, "Bulvardan iskeleye.", { sprint: true });
    // Deniz ve hava yarışları
    rdef("korfez", "Körfez Kupası", [[660, -60], [700, -520], [1000, -545], [1300, -520], [1320, -140], [1300, 230], [1000, 240], [850, 200], [720, 40]], 1, 3, 800, 5200, "Tekne/jetski yarışı: adanın çevresinde tam tur, köprünün altından geç.", { craft: "boat", direct: true, loop: true });
    rdef("kule", "Kule Halkaları", [[-140, -140, 0], [-140, -140, 35], [0, -280, 55], [140, -140, 40], [280, 0, 60], [140, 140, 35], [0, 280, 50], [-140, 140, 40], [-280, 0, 55], [-140, -140, 30]], 1, 0, 500, 3600, "Helikopterle merkezde kuleler arası halkalardan geç. Madalya süreye göre.", { craft: "heli", direct: true, rings: true, ringR: 16 });
    rdef("adaucus", "Ada Uçuşu", [[50, -430, 0], [330, -430, 25], [620, -300, 70], [900, -140, 60], [1100, -500, 90], [1350, -150, 110], [1120, 300, 80], [700, 460, 60], [300, 120, 90], [60, -240, 50]], 1, 0, 900, 6500, "Uçakla pistten kalk; köprü ve ada üzerinden halkaları takip et.", { craft: "plane", direct: true, rings: true, ringR: 24 });
    W.races.forEach(function (d) { if (!d.rings) return; var L = 0; for (var i = 1; i < d.waypoints.length; i++) { var a = d.waypoints[i - 1], b = d.waypoints[i]; L += Math.sqrt(Math.pow(b[0] - a[0], 2) + Math.pow(b[1] - a[1], 2) + Math.pow(b[2] - a[2], 2)); } var v = d.craft === "plane" ? [46, 38, 30] : [36, 29, 23]; d.ringLen = L; d.medals = v.map(function (sp) { return Math.round(L / sp + (d.craft === "plane" ? 12 : 4)); }); });
    W.waterStops = [{ id: "marina", name: "Vault Marina", x: 616, z: -60 }, { id: "ada", name: "Fener Koyu Marina", x: 1256, z: -300 }, { id: "liman", name: "Liman Rıhtımı", x: 806, z: 300 }, { id: "fener", name: "Deniz Feneri", x: 1262, z: -480 }, { id: "kopru", name: "Köprü Ayağı", x: 760, z: -170 }];
    W.helipads = [{ name: "Havaalanı Apronu", x: 205, z: -395 }, { name: "Ada Helipadi", x: 1185, z: -390 }];
    rdef("drag", "Havaalanı Drag · 402 m", [[60, -430], [462, -430]], 1, 1, 300, 1900, "Düz pist, kalkış ve vites.", { sprint: true, drag: true });
    return W;
  }

  // ---------- Yol sorguları ----------
  function nearestEdge(W, x, z, maxR) {
    var near = W.edgeGrid.query(x, z, maxR || 60), best = null;
    if (!near.length) near = W.edges;
    for (var i = 0; i < near.length; i++) { var e = near[i], a = W.nodes[e.a], b = W.nodes[e.b], sd = segDist(x, z, a.x, a.z, b.x, b.z); if (!best || sd.d < best.d) best = { edge: e, d: sd.d, t: sd.t, x: sd.x, z: sd.z }; }
    return best;
  }
  function surfaceAt(W, x, z) {
    var near = W.edgeGrid.query(x, z, 2);
    for (var i = 0; i < near.length; i++) { var e = near[i], a = W.nodes[e.a], b = W.nodes[e.b]; if (segDist(x, z, a.x, a.z, b.x, b.z).d < e.w / 2 + 0.6) return "road"; }
    var p = W.port; if (x > p.x0 - 2 && x < p.x1 && z > p.z0 && z < p.z1) return "pave";
    for (var k = 0; k < W.blocks.length; k++) { var bl = W.blocks[k]; if (x > bl.x0 && x < bl.x1 && z > bl.z0 && z < bl.z1) return bl.park ? "grass" : "pave"; }
    if (isWaterAt(W, x + 26, z) || isWaterAt(W, x - 26, z) || isWaterAt(W, x, z + 26) || isWaterAt(W, x, z - 26)) return "sand";
    return "grass";
  }
  function isWaterAt(W, x, z, boat) {
    if (x >= LAND.x0 && x <= LAND.x1 && z >= LAND.z0 && z <= LAND.z1) return false;
    var p = W.port; if (x > p.x0 - 2 && x < p.x1 && z > p.z0 && z < p.z1) return false;
    if (x >= ISLAND.x0 && x <= ISLAND.x1 && z >= ISLAND.z0 && z <= ISLAND.z1) return false;
    if (!boat && x >= BRIDGE.x0 - 2 && x <= BRIDGE.x1 + 2 && Math.abs(z - BRIDGE.z) <= BRIDGE.hw) return false; // tekneler köprü altından geçer
    return true;
  }
  function groundAt(W, x, z) { // çatı yüksekliği (helikopter iner) ya da 0
    var near = W.colGrid.query(x, z, 2);
    for (var i = 0; i < near.length; i++) { var c = near[i]; if (c.kind === "building" && c.h && Math.abs(x - c.x) < c.hx && Math.abs(z - c.z) < c.hz) return c.h; }
    return 0;
  }
  // Işık evresi: 24 sn döngü — doğu-batı yeşil 10 sn, sarı 2, kuzey-güney yeşil 10, sarı 2
  function signalState(node, t) {
    if (!node || !node.signal) return null;
    var c = ((t + node.signal.off) % 24 + 24) % 24;
    return { ew: c < 10 ? "g" : c < 12 ? "y" : "r", ns: c < 12 ? "r" : c < 22 ? "g" : "y" };
  }
  function areaAt(W, x, z) { for (var i = 0; i < W.areas.length; i++) { var a = W.areas[i]; if (x >= a.x0 && x <= a.x1 && z >= a.z0 && z <= a.z1) return a; } return Math.abs(x) > RING || Math.abs(z) > RING ? { id: "kir", name: "Şehir dışı" } : { id: "sehir", name: "Vault Şehri" }; }

  // ---------- Rota (GPS) ----------
  function dijkstra(W, sources) {
    var n = W.nodes.length, dist = new Float64Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1), done = new Uint8Array(n), open = [];
    sources.forEach(function (s) { if (s.cost < dist[s.id]) { dist[s.id] = s.cost; open.push(s.id); } });
    while (open.length) {
      var bi = 0; for (var i = 1; i < open.length; i++) if (dist[open[i]] < dist[open[bi]]) bi = i;
      var u = open.splice(bi, 1)[0]; if (done[u]) continue; done[u] = 1;
      var nd = W.nodes[u];
      for (var k = 0; k < nd.edges.length; k++) { var e = W.edges[nd.edges[k]], v = e.a === u ? e.b : e.a, c = dist[u] + e.len * (e.kind === "runway" ? 3 : 1); if (c < dist[v]) { dist[v] = c; prev[v] = u; open.push(v); } }
    }
    return { dist: dist, prev: prev };
  }
  function route(W, fx, fz, tx, tz) {
    var s = nearestEdge(W, fx, fz), t = nearestEdge(W, tx, tz);
    if (!s || !t) return { pts: [{ x: fx, z: fz }, { x: tx, z: tz }], len: hypot(tx - fx, tz - fz) };
    var se = s.edge, te = t.edge, sa = W.nodes[se.a], sb = W.nodes[se.b], ta = W.nodes[te.a], tb = W.nodes[te.b];
    var pts = [{ x: fx, z: fz }, { x: s.x, z: s.z }];
    if (se === te) { pts.push({ x: t.x, z: t.z }, { x: tx, z: tz }); return finish(pts); }
    var dj = dijkstra(W, [{ id: sa.id, cost: hypot(s.x - sa.x, s.z - sa.z) }, { id: sb.id, cost: hypot(s.x - sb.x, s.z - sb.z) }]);
    var ca = dj.dist[ta.id] + hypot(t.x - ta.x, t.z - ta.z), cb = dj.dist[tb.id] + hypot(t.x - tb.x, t.z - tb.z), end = ca <= cb ? ta.id : tb.id;
    var chain = []; for (var u = end; u !== -1; u = dj.prev[u]) chain.unshift(u);
    chain.forEach(function (id) { pts.push({ x: W.nodes[id].x, z: W.nodes[id].z }); });
    pts.push({ x: t.x, z: t.z }, { x: tx, z: tz });
    return finish(pts);
    function finish(p) { var out = [p[0]], len = 0; for (var i = 1; i < p.length; i++) { var d = hypot(p[i].x - out[out.length - 1].x, p[i].z - out[out.length - 1].z); if (d > 0.5) { out.push(p[i]); len += d; } } return { pts: out, len: len }; }
  }
  function resample(pts, step, closed) {
    var src = pts.slice(); if (closed) src.push(pts[0]);
    var out = [], acc = 0; out.push({ x: src[0].x, z: src[0].z, s: 0 });
    for (var i = 1; i < src.length; i++) {
      var a = src[i - 1], b = src[i], L = hypot(b.x - a.x, b.z - a.z); if (L < 1e-6) continue;
      var d = step - (acc % step || 0); if (acc % step === 0) d = step;
      var pos = 0, startAcc = acc;
      while (pos + d <= L + 1e-9) { pos += d; out.push({ x: a.x + (b.x - a.x) * pos / L, z: a.z + (b.z - a.z) * pos / L, s: startAcc + pos }); d = step; }
      acc = startAcc + L;
    }
    var last = src[src.length - 1], lp = out[out.length - 1];
    if (!closed && hypot(last.x - lp.x, last.z - lp.z) > 0.5) out.push({ x: last.x, z: last.z, s: acc });
    if (closed && hypot(out[0].x - lp.x, out[0].z - lp.z) < step * 0.5) out.pop();
    var n = out.length;
    for (var k = 0; k < n; k++) {
      var p0 = out[closed ? (k - 1 + n) % n : Math.max(0, k - 1)], p1 = out[closed ? (k + 1) % n : Math.min(n - 1, k + 1)];
      out[k].heading = Math.atan2(p1.z - p0.z, p1.x - p0.x);
    }
    for (var c = 0; c < n; c++) {
      var h0 = out[closed ? (c - 2 + n) % n : Math.max(0, c - 2)].heading, h1 = out[closed ? (c + 2) % n : Math.min(n - 1, c + 2)].heading;
      out[c].curv = angDiff(h0, h1) / (4 * step);
    }
    return { pts: out, len: acc, closed: !!closed, step: step };
  }
  function racePath(W, d) {
    if (d.direct) return resample(d.waypoints.map(function (w) { return { x: w[0], z: w[1] }; }), 2.5, d.laps > 1 || !!d.loop); // deniz / hava: düz parkur
    var pts = [];
    for (var i = 0; i < d.waypoints.length - (d.laps > 1 || d.loop ? 0 : 1); i++) {
      var a = d.waypoints[i], b = d.waypoints[(i + 1) % d.waypoints.length], rt = route(W, a[0], a[1], b[0], b[1]);
      rt.pts.forEach(function (p, k) { if (k === 0 && pts.length) return; pts.push(p); });
    }
    var closed = d.laps > 1 || !!d.loop;
    if (closed && pts.length > 2 && hypot(pts[0].x - pts[pts.length - 1].x, pts[0].z - pts[pts.length - 1].z) < 1) pts.pop();
    return resample(pts, 2.5, closed);
  }

  // ---------- Statik gövdeler (race.js çözücüsü için sonsuz kütle) ----------
  function staticBody(col) {
    if (!col._body) col._body = { id: "s" + col.id, x: col.x, z: col.z, heading: 0, p: { length: col.hx * 2, widthM: col.hz * 2, mass: 1e7 }, vx: 0, vz: 0, yaw: 0, speed: 0, slip: 0, touch: {}, damage: 0, damageFront: 0, damageRear: 0, crashes: 0, isStatic: true };
    var b = col._body; b.x = col.x; b.z = col.z; b.vx = b.vz = b.yaw = b.speed = b.slip = 0; b.heading = 0; return b;
  }

  // ---------- Araç ----------
  function makeVehicle(id, p, x, z, heading, extra) {
    var v = { id: id, p: Object.assign({}, p), baseP: Object.assign({}, p), x: x, z: z, y: 0, vy: 0, pitch: 0, roll: 0, heading: heading, speed: 0, vx: 0, vz: 0, slip: 0, yaw: 0, steer: 0, throttle: 0, brake: 0, handbrake: false,
      nitro: p.nitroMax, nitroOn: false, damage: 0, damageFront: 0, damageRear: 0, crashes: 0, touch: {}, lastCrash: -9, hbTime: 0, offTime: 0, ai: null, driven: false, enterable: false, rpm: 0, gear: 1 };
    return Object.assign(v, extra || {});
  }
  function stepVehicle(W, c, input, dt, ctx) {
    if (c.p.kind && c.p.kind !== "car") {
      C.step(W, c, input, dt, ctx);
      if (C.isBoat(c)) collideStatic(W, c, ctx);
      else if (!c.wrecked && (c.y || 0) < 0.6 && groundAt(W, c.x, c.z) < 0.5) collideStatic(W, c, ctx);
      return;
    }
    var p = c.p, sk = surfaceAt(W, c.x, c.z), surf = SURF[sk]; c.surface = sk;
    var g = surf.grip * p.grip, dmg = (c.damage || 0) / 100;
    if (input) {
      c.throttle = clamp(input.throttle || 0, 0, 1); c.brake = clamp(input.brake || 0, 0, 1); c.steer = clamp(input.steer || 0, -1, 1);
      c.handbrake = !!input.handbrake; c.nitroOn = !!input.nitro && c.nitro > 0 && c.throttle > 0 && c.speed > 2;
    }
    var topSpeed = p.topSpeed * (c.nitroOn ? 1.18 : 1) * surf.top * (1 - 0.18 * dmg) * (c.speedCap || 1);
    var drag = 0.0018 * c.speed * c.speed + 0.25, acc = 0;
    if (c.throttle > 0 && c.speed > -0.5) acc = c.throttle * p.accel * (1 - 0.22 * dmg) * (c.nitroOn ? 1.35 : 1) * (1 - Math.pow(Math.max(0, c.speed) / Math.max(1, topSpeed), 2) * 0.85);
    if (c.brake > 0) { // durunca fren = geri vites (yalnızca izin verilirse; yapay zekâ durmak için "tutar")
      if (c.speed > 0.5) acc -= c.brake * p.brake;
      else if (input && input.allowReverse) acc -= c.brake * p.accel * 0.45;
      else c.speed *= Math.pow(0.02, dt);
    }
    if (c.handbrake) { acc -= Math.sign(c.speed) * 4; c.hbTime += Math.abs(c.speed) > 3 ? dt : 0; }
    acc -= Math.sign(c.speed) * drag * (Math.abs(c.speed) > 0.05 ? 1 : 0);
    var prev = c.speed; c.speed += acc * dt;
    if (!c.throttle && !c.brake && Math.abs(c.speed) < 0.4) c.speed *= 0.8;
    if (prev > 0 && c.speed < 0 && c.brake > 0 && prev > 0.5) c.speed = 0; // önce dur, sonra geri
    c.speed = clamp(c.speed, -9, topSpeed * 1.02);
    if (c.nitroOn) c.nitro = Math.max(0, c.nitro - dt); else c.nitro = Math.min(p.nitroMax, c.nitro + dt * 0.1);
    // Dönüş: hızla ölçeklenir (durağan araç yerinde dönmez), tutunma sınırı aşılınca kayma
    var as = Math.abs(c.speed), sf = clamp(as / 5, 0, 1) * (1 - 0.3 * clamp((as - 20) / 30, 0, 1));
    var wantRate = p.turn * (1 - 0.12 * dmg) * c.steer * sf * (c.speed < 0 ? -1 : 1);
    var maxRate = (g * 9.8 * 2.2) / Math.max(4, as) * (c.handbrake ? 1.45 : 1), excess = 0;
    if (Math.abs(wantRate) > maxRate) { excess = (Math.abs(wantRate) - maxRate) * Math.sign(wantRate); wantRate = maxRate * Math.sign(wantRate); }
    c.heading += wantRate * dt;
    if (c.yaw) { c.heading += c.yaw * dt; c.yaw *= Math.pow(0.04, dt * g); if (Math.abs(c.yaw) < 0.02) c.yaw = 0; }
    var wantSlip = c.handbrake ? p.driftEase * 1.2 * Math.min(1, as / 20) : 0;
    if (excess) wantSlip = Math.max(wantSlip, Math.min(1.2, Math.abs(excess) * 0.5) * p.driftEase);
    c.slip = lerp(c.slip, wantSlip * -Math.sign(c.steer || 1) * Math.min(1, as / 25), 1 - Math.pow(0.001, dt * (c.handbrake ? 0.8 : 2.0)));
    if ((c.handbrake || excess) && as > 1) c.speed *= 1 - dt * (c.handbrake ? 0.35 : 0.12);
    var fx = Math.cos(c.heading), fz = Math.sin(c.heading), vx = fx * c.speed - fz * c.slip * 7, vz = fz * c.speed + fx * c.slip * 7;
    var k = 1 - Math.pow(0.001, dt * g * (c.handbrake ? 1.2 : 3.2));
    c.vx = lerp(c.vx, vx, k); c.vz = lerp(c.vz, vz, k);
    c.x += c.vx * dt; c.z += c.vz * dt;
    if ((sk === "grass" || sk === "sand") && as > 3) c.offTime += dt;
    // motor devri (ses ve gösterge): 6 vitesli basit model
    var ratio = clamp(Math.max(0, c.speed) / Math.max(10, p.topSpeed), 0, 1), gear = Math.min(6, 1 + Math.floor(ratio * 6.2));
    c.gear = c.speed < -0.3 ? -1 : gear; c.rpm = c.speed < -0.3 ? 0.3 + as / 9 * 0.5 : clamp(0.18 + (ratio * 6.2 - (gear - 1)) * 0.78 + c.throttle * 0.06, 0.15, 1);
    collideStatic(W, c, ctx);
  }
  function collideStatic(W, c, ctx) {
    var near = W.colGrid.query(c.x, c.z, Math.max(6, c.p.length));
    for (var i = 0; i < near.length; i++) {
      var col = near[i]; if (col.broken) continue;
      if (col.deck && c.p.kind === "boat") continue; // köprü altından geçer
      if (c.p.kind === "boat" && col.kind !== "seawall" && col.kind !== "bound" && col.kind !== "lighthouse") continue;
      var s = staticBody(col), hit = R.obbHit(c, s); if (!hit) continue;
      if (col.breakable) {
        var vn = Math.abs(c.vx * hit.nx + c.vz * hit.nz);
        if (vn > 2.5) {
          col.broken = true; col.brokenT = ctx.t; col.fallDir = Math.atan2(c.vz, c.vx);
          c.speed *= 0.9; c.vx *= 0.9; c.vz *= 0.9; c.damage = Math.min(100, c.damage + 1.5); c.damageFront = Math.min(100, c.damageFront + 1.5);
          ctx.events.push({ t: ctx.t, type: "prop", car: c.id, prop: col.prop, kind: col.kind, x: col.x, z: col.z, mag: vn });
          continue;
        }
      }
      var n0 = ctx.events.length;
      R.resolvePair(ctx, c, s, hit);
      for (var k = ctx.events.length - 1; k >= n0; k--) {
        var ev = ctx.events[k];
        if (ev.car === s.id || ev.type === "bump") ctx.events.splice(k, 1);
        else if (ev.car === c.id) { ev.type = "wall"; ev.what = col.kind; }
      }
      staticBody(col);
    }
  }
  function collideVehicles(list, ctx) {
    for (var i = 0; i < list.length; i++) for (var j = i + 1; j < list.length; j++) {
      var a = list[i], b = list[j]; if (a.ghost || b.ghost || a.towedBy || b.towedBy || (a.remote && b.remote)) continue;
      if ((a.p.kind === "boat") !== (b.p.kind === "boat") || Math.abs((a.y || 0) - (b.y || 0)) > 2.5 || a.wrecked || b.wrecked) continue;
      if (Math.abs(a.x - b.x) > 12 || Math.abs(a.z - b.z) > 12) continue;
      var hit = R.obbHit(a, b); if (hit) R.resolvePair(ctx, a, b, hit);
    }
  }

  // ---------- Yol takibi (trafik, yarışçı, polis ortak) ----------
  function pursue(c, tx, tz) {
    var want = Math.atan2(tz - c.z, tx - c.x), d = angDiff(c.heading, want), v = Math.abs(c.speed);
    return { steer: clamp(d * (2.2 / (1 + v * 0.06)), -1, 1), ang: d };
  }
  function laneOf(W, e, dir) { // şerit uç noktaları (sağdan gidiş)
    var a = W.nodes[dir > 0 ? e.a : e.b], b = W.nodes[dir > 0 ? e.b : e.a], dx = (b.x - a.x) / e.len, dz = (b.z - a.z) / e.len, off = e.w / 4;
    return { ax: a.x - dz * off, az: a.z + dx * off, bx: b.x - dz * off, bz: b.z + dx * off, dx: dx, dz: dz, to: dir > 0 ? e.b : e.a, from: dir > 0 ? e.a : e.b };
  }
  function pickNext(W, S, e, toNode, r) {
    var nd = W.nodes[toNode], from = W.nodes[e.a === toNode ? e.b : e.a], hin = Math.atan2(nd.z - from.z, nd.x - from.x), opts = [];
    nd.edges.forEach(function (id) {
      if (id === e.id) return; var ne = W.edges[id]; if (!ne.traffic) return;
      var other = W.nodes[ne.a === toNode ? ne.b : ne.a], hout = Math.atan2(other.z - nd.z, other.x - nd.x), turn = Math.abs(angDiff(hin, hout));
      opts.push({ e: ne, dir: ne.a === toNode ? 1 : -1, w: turn < 0.4 ? 3 : 1 });
    });
    if (!opts.length) return { e: e, dir: e.a === toNode ? 1 : -1 };
    var tot = opts.reduce(function (s, o) { return s + o.w; }, 0), x = r() * tot;
    for (var i = 0; i < opts.length; i++) { x -= opts[i].w; if (x <= 0) return opts[i]; }
    return opts[0];
  }
  function trafficInput(W, S, c) {
    var ai = c.ai, L = laneOf(W, ai.e, ai.dir), e = ai.e;
    // kenar üzerindeki ilerleme
    var sd = segDist(c.x, c.z, L.ax, L.az, L.bx, L.bz), s = sd.t * e.len, remain = e.len - s;
    if (!ai.next) ai.next = pickNext(W, S, e, L.to, S.rng);
    if (remain < 3 && ai.next) { ai.e = ai.next.e; ai.dir = ai.next.dir; ai.next = null; return trafficInput(W, S, c); }
    var look = 6 + Math.abs(c.speed) * 0.55, tx, tz;
    if (s + look <= e.len) { tx = L.ax + L.dx * (s + look); tz = L.az + L.dz * (s + look); }
    else { var N = laneOf(W, ai.next.e, ai.next.dir), over = Math.min(s + look - e.len, ai.next.e.len); tx = N.ax + N.dx * over; tz = N.az + N.dz * over; }
    var pu = pursue(c, tx, tz), target = e.speed * (ai.speedMul || 1);
    // köşeye yaklaşırken yavaşla
    var N2 = laneOf(W, ai.next.e, ai.next.dir), turn = Math.abs(angDiff(Math.atan2(L.dz, L.dx), Math.atan2(N2.dz, N2.dx)));
    if (turn > 0.35 && remain < 32) target = Math.min(target, 6 + (1 - turn / Math.PI) * 6);
    // önündeki araç / yaya / oyuncu
    var ch = Math.cos(c.heading), sh = Math.sin(c.heading), v = Math.max(0, c.speed);
    for (var i = 0; i < S.vehicles.length; i++) {
      var o = S.vehicles[i]; if (o === c || o.towedBy) continue;
      var dx = o.x - c.x, dz = o.z - c.z; if (Math.abs(dx) > 40 || Math.abs(dz) > 40) continue;
      var fwd = dx * ch + dz * sh, lat = -dx * sh + dz * ch;
      if (fwd > 0 && fwd < 10 + v * 1.4 && Math.abs(lat) < 2.6) { var gap = fwd - (c.p.length + o.p.length) / 2; target = Math.min(target, gap < 2.5 ? 0 : Math.max(0, Math.max(0, o.speed * (ch * Math.cos(o.heading) + sh * Math.sin(o.heading))) + (gap - 6) * 0.5)); }
    }
    var pl = S.player; if (pl.mode === "foot") { var pdx = pl.x - c.x, pdz = pl.z - c.z, pf = pdx * ch + pdz * sh, plat = -pdx * sh + pdz * ch; if (pf > 0 && pf < 12 + v && Math.abs(plat) < 2.2) target = Math.min(target, pf < 5 ? 0 : 3); }
    // trafik ışığı: kırmızı/sarıda dur çizgisinde bekle (kavşağa girmişsen devam)
    var sig = signalState(W.nodes[L.to], S.t), redWait = false;
    if (sig && remain > 9) { var axis = Math.abs(L.dx) > Math.abs(L.dz) ? sig.ew : sig.ns; if (axis !== "g" && !(axis === "y" && remain < 14)) { target = Math.min(target, remain < 11.5 ? 0 : (remain - 11) * 0.75); redWait = remain < 40; } }
    // kavşakta yol ver: kavşağa daha yakın başka araç varsa bekle (en çok 3 sn)
    if (remain < 16) {
      var nd = W.nodes[L.to], mine = hypot(nd.x - c.x, nd.z - c.z), yieldTo = false;
      for (var j = 0; j < S.vehicles.length && !yieldTo; j++) { var q = S.vehicles[j]; if (q === c || !q.ai || q.ai.type !== "traffic") continue; var dq = hypot(nd.x - q.x, nd.z - q.z); if (dq < mine - 1 && dq < 14 && q.ai.e !== e && Math.abs(q.speed) > 0.5) yieldTo = true; }
      if (yieldTo && (ai.waitT || 0) < 3) { ai.waitT = (ai.waitT || 0) + 1 / 60; target = Math.min(target, 1); } else if (!yieldTo) ai.waitT = 0;
    }
    if (ai.stunT > 0) { ai.stunT -= 1 / 60; return { throttle: 0, brake: 0.6, steer: 0 }; }
    // kilitlenme önleyici: ışık dışı sebeple uzun süre duran araç kısa süre "hayalet" geçer
    if (Math.abs(c.speed) < 0.3 && !redWait) ai.stall = (ai.stall || 0) + 1 / 60; else ai.stall = 0;
    if (ai.ghostT > 0) { ai.ghostT -= 1 / 60; if (ai.ghostT <= 0) c.ghost = false; }
    if (ai.stall > 6) { ai.stall = 0; ai.ghostT = 3; c.ghost = true; }
    if (ai.ghostT > 0) target = Math.max(target, 6);
    var inp = { steer: pu.steer, throttle: 0, brake: 0 };
    if (c.speed < target - 1) inp.throttle = clamp((target - c.speed) / 6, 0.3, 1);
    else if (c.speed > target + 1) inp.brake = clamp((c.speed - target) / 5, 0.3, 1);
    if (target === 0 && c.speed < 1.6) { inp.brake = 1; inp.throttle = 0; }
    // şeritten çok saptıysa (çarpışma sonrası) yolu kaybetti: kaldırılacak
    ai.lost = sd.d > 9 ? (ai.lost || 0) + 1 / 60 : 0;
    return inp;
  }
  function pathInput(c, path, opts) { // yarışçı / polis: yeniden örneklenmiş yol takibi
    var pts = path.pts, n = pts.length, ai = c.ai, i0 = ai.pi || 0, best = i0, bd = Infinity;
    for (var k = -6; k < 50; k++) { var idx = path.closed ? (i0 + k + n) % n : clamp(i0 + k, 0, n - 1), p = pts[idx], d = (p.x - c.x) * (p.x - c.x) + (p.z - c.z) * (p.z - c.z); if (d < bd) { bd = d; best = idx; } }
    if (path.closed && best < 20 && i0 > n - 20) ai.lap = (ai.lap || 0) + 1;
    ai.pi = best;
    var v = Math.max(0, c.speed), look = Math.round(clamp((5 + v * 0.5) / path.step, 2, 40)), ti = path.closed ? (best + look) % n : Math.min(n - 1, best + look);
    var pu = pursue(c, pts[ti].x, pts[ti].z);
    var maxC = 0, cAt = 0, win = Math.ceil((v * v / (2 * c.p.brake * 0.85) + 15) / path.step);
    for (var j = 2; j < win; j += 2) { var q = path.closed ? (best + j) % n : Math.min(n - 1, best + j); var cv = Math.abs(pts[q].curv); if (cv > maxC) { maxC = cv; cAt = j * path.step; } }
    var corner = Math.sqrt(c.p.grip * 9.8 * 2.2 / Math.max(0.003, maxC)) * ((opts && opts.aggr) || 0.9);
    var need = v > corner && (v * v - corner * corner) / (2 * c.p.brake * 0.85) >= Math.max(0, cAt - 6);
    var target = need ? corner : c.p.topSpeed;
    if (opts && opts.cap) target = Math.min(target, opts.cap);
    var inp = { steer: pu.steer, throttle: v < target - 1 ? 1 : 0, brake: v > target + 1.5 ? clamp((v - target) / 8, 0.3, 1) : 0, nitro: false };
    if (Math.abs(pu.ang) > 1.2 && v > 8) { inp.throttle = 0; inp.brake = 0.6; }
    // sıkışma kurtarma
    if (v < 1.5 && inp.throttle > 0) ai.stuck = (ai.stuck || 0) + 1 / 60; else ai.stuck = 0;
    if (ai.reverseT > 0) { ai.reverseT -= 1 / 60; return { throttle: 0, brake: 1, steer: -Math.sign(pu.steer || 1), allowReverse: true }; }
    if (ai.stuck > 1.2) { ai.stuck = 0; ai.reverseT = 1.1; }
    return inp;
  }

  // ---------- Oturum ----------
  function createSession(W, opts) {
    opts = opts || {};
    var S = { W: W, t: 0, rng: rng(opts.seed || 7), vehicles: [], peds: [], nextId: 1, ctx: { t: 0, events: [] }, events: [],
      player: { mode: "foot", x: opts.x || 0, z: opts.z || 0, yaw: opts.yaw || 0, pitch: 0, vehicle: null, vx: 0, vz: 0 },
      wanted: { stars: 0, heat: 0, coolT: 0, bustT: 0, seenT: 0 }, mission: null, race: null, trafficTarget: opts.traffic === undefined ? 24 : opts.traffic, pedTarget: opts.peds === undefined ? 34 : opts.peds,
      camT: {}, policeNext: 0, cops: [], pickups: [], drops: [], gang: [], gangHostile: {}, turfKills: {}, turf: {} };
    S.player.hp = 100; S.player.armor = 0; S.player.weapon = "yumruk"; S.player.atkT = 0; S.player.combo = 0;
    S.pickups = (W.pickupSpots || []).map(function (q, i) { return { id: "pk" + i, type: q.type, x: q.x, z: q.z, t: 0 }; });
    return S;
  }
  function addVehicle(S, p, x, z, heading, extra) { var v = makeVehicle(S.nextId++, p, x, z, heading, extra); S.vehicles.push(v); return v; }
  function removeVehicle(S, v) { var i = S.vehicles.indexOf(v); if (i >= 0) S.vehicles.splice(i, 1); if (S.player.vehicle === v) { S.player.vehicle = null; S.player.mode = "foot"; } }
  function playerVehicle(S) { return S.player.mode === "car" ? S.player.vehicle : null; }

  // Trafik nüfusu: oyuncunun çevresinde 60–260 m halkasında
  function manageTraffic(W, S, pool) {
    var px = S.player.mode === "car" ? S.player.vehicle.x : S.player.x, pz = S.player.mode === "car" ? S.player.vehicle.z : S.player.z;
    for (var i = S.vehicles.length - 1; i >= 0; i--) {
      var v = S.vehicles[i]; if (!v.ai || (v.ai.type !== "traffic" && v.ai.type !== "patrol")) continue;
      var d = hypot(v.x - px, v.z - pz); if (d > 330 || (v.ai.lost || 0) > 6) S.vehicles.splice(i, 1);
    }
    var count = S.vehicles.filter(function (v) { return v.ai && v.ai.type === "traffic"; }).length, tries = 0;
    while (count < S.trafficTarget && tries++ < 12 && pool && pool.length) {
      var e = W.edges[Math.floor(S.rng() * W.edges.length)]; if (!e.traffic) continue;
      var dir = S.rng() < 0.5 ? 1 : -1, L = laneOf(W, e, dir), s = S.rng() * e.len, x = L.ax + L.dx * s, z = L.az + L.dz * s, d2 = hypot(x - px, z - pz);
      if (d2 < 70 || d2 > 260) continue;
      if (S.vehicles.some(function (o) { return hypot(o.x - x, o.z - z) < 12; })) continue;
      var m = pool[Math.floor(S.rng() * pool.length)];
      var v2 = addVehicle(S, m.params, x, z, Math.atan2(L.dz, L.dx), { model: m.model || m, ai: { type: "traffic", e: e, dir: dir, speedMul: 0.85 + S.rng() * 0.25 }, driven: true });
      v2.speed = Math.min(e.speed * 0.8, 10); v2.vx = Math.cos(v2.heading) * v2.speed; v2.vz = Math.sin(v2.heading) * v2.speed; count++;
    }
    // devriye polisi: aranmıyorken 2 devriye
    var patrols = S.vehicles.filter(function (v) { return v.ai && (v.ai.type === "patrol" || v.ai.type === "police"); }).length;
    if (patrols < 2 && S.policeModel && S.t > (S.patrolNext || 0)) {
      S.patrolNext = S.t + 4;
      var e2 = W.edges[Math.floor(S.rng() * W.edges.length)]; if (e2.traffic) { var L2 = laneOf(W, e2, 1), x2 = (L2.ax + L2.bx) / 2, z2 = (L2.az + L2.bz) / 2, dd = hypot(x2 - px, z2 - pz); if (dd > 90 && dd < 260) addVehicle(S, S.policeModel.params, x2, z2, Math.atan2(L2.dz, L2.dx), { model: S.policeModel.model || S.policeModel, police: true, ai: { type: "patrol", e: e2, dir: 1, speedMul: 1 }, driven: true }); }
    }
  }
  // Yayalar: merkez kaldırımlarında; araç yaklaşınca kenara sıçrar, çarpılırsa tökezler (zarar görmez)
  function loopPoint(L, s) {
    var w = L.x1 - L.x0, d = L.z1 - L.z0, per = 2 * (w + d); s = ((s % per) + per) % per;
    if (s < w) return { x: L.x0 + s, z: L.z0, h: 0 }; s -= w; if (s < d) return { x: L.x1, z: L.z0 + s, h: Math.PI / 2 }; s -= d;
    if (s < w) return { x: L.x1 - s, z: L.z1, h: Math.PI }; s -= w; return { x: L.x0, z: L.z1 - s, h: -Math.PI / 2 };
  }
  function managePeds(W, S, dt) {
    var px = S.player.mode === "car" ? S.player.vehicle.x : S.player.x, pz = S.player.mode === "car" ? S.player.vehicle.z : S.player.z;
    S.peds = S.peds.filter(function (p) { return p.story || hypot(p.x - px, p.z - pz) < 200 && !(p.mode === "flee" && p.t > 12 && hypot(p.x - px, p.z - pz) > 45) && !(p.mode === "ko" && p.t > 40); });
    var tries = 0;
    while (S.peds.length < S.pedTarget && tries++ < 10) {
      var L = W.loops[Math.floor(S.rng() * W.loops.length)], per = 2 * (L.x1 - L.x0 + L.z1 - L.z0), s = S.rng() * per, q = loopPoint(L, s);
      if (hypot(q.x - px, q.z - pz) > 170) continue;
      S.peds.push({ id: S.nextId++, L: L, s: s, dir: S.rng() < 0.5 ? 1 : -1, speed: 1.1 + S.rng() * 0.6, x: q.x, z: q.z, h: q.h, dodgeT: 0, dx: 0, dz: 0, stumbleT: 0, look: Math.floor(S.rng() * 6), off: (S.rng() - 0.5) * 2, hp: 100, brave: S.rng() < 0.35 });
    }
    S.peds.forEach(function (p) {
      if (p.mode) { freePed(W, S, p, dt, px, pz); return; }
      if (p.stumbleT > 0) { p.stumbleT -= dt; return; }
      if (p.dodgeT > 0) { p.dodgeT -= dt; p.ox = (p.ox || 0) + p.dx * 5 * dt; p.oz = (p.oz || 0) + p.dz * 5 * dt; }
      else { p.ox = (p.ox || 0) * (1 - dt); p.oz = (p.oz || 0) * (1 - dt); p.s += p.dir * p.speed * dt; }
      var q = loopPoint(p.L, p.s), inward = p.off; p.x = q.x + (p.ox || 0); p.z = q.z + (p.oz || 0); p.h = q.h + (p.dir < 0 ? Math.PI : 0);
      for (var i = 0; i < S.vehicles.length; i++) {
        var v = S.vehicles[i]; if (Math.abs(v.speed) < 3) continue;
        var dx = p.x - v.x, dz = p.z - v.z, d = hypot(dx, dz); if (d > 14) continue;
        var vv = Math.max(0.1, hypot(v.vx, v.vz)), along = (dx * v.vx + dz * v.vz) / vv, lat = Math.abs((-dx * v.vz + dz * v.vx) / vv);
        if (d < 1.6 && p.stumbleT <= 0) { p.stumbleT = 1.6; p.fallDir = Math.atan2(v.vz, v.vx); S.ctx.events.push({ t: S.t, type: "ped", car: v.id, x: p.x, z: p.z }); }
        else if (along > 0 && along < 12 && lat < 2.6 && p.dodgeT <= 0) { var sx = -v.vz / vv, sz = v.vx / vv, sgn = (dx * sx + dz * sz) >= 0 ? 1 : -1; p.dx = sx * sgn; p.dz = sz * sgn; p.dodgeT = 0.7; }
      }
    });
  }
  // ---------- Dövüş: yumruk / tekme / sopa; yayalar kaçar ya da karşılık verir ----------
  var WEAPONS = { yumruk: { dmg: 22, range: 1.5, cd: 0.42, name: "Yumruk", icon: "👊" }, sopa: { dmg: 48, range: 2.0, cd: 0.7, name: "Beyzbol sopası", icon: "🏏" },
    tabanca: { gun: true, dmg: 34, range: 55, cd: 0.35, spread: 0.03, pellets: 1, name: "Tabanca", icon: "🔫" },
    pompali: { gun: true, dmg: 16, range: 17, cd: 0.95, spread: 0.11, pellets: 6, name: "Pompalı tüfek", icon: "💥" },
    makineli: { gun: true, dmg: 14, range: 42, cd: 0.09, spread: 0.06, pellets: 1, auto: true, name: "Makineli", icon: "⚡" } };
  // görüş hattı: binalar engeller
  function solidAt(W, x, z) { var nb = W.colGrid.query(x, z, 1); for (var i = 0; i < nb.length; i++) { var c = nb[i]; if ((c.kind === "building" || c.kind === "seawall" || c.kind === "wall") && Math.abs(x - c.x) < c.hx && Math.abs(z - c.z) < c.hz) return true; } return false; }
  function los(W, x0, z0, x1, z1) { var d = hypot(x1 - x0, z1 - z0), n = Math.ceil(d / 1.2); for (var i = 1; i < n; i++) { if (solidAt(W, x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n)) return false; } return true; }
  function damageTarget(W, S, o, kind, dmg, fx, fz, push) {
    var pl = S.player, dx = o.x - fx, dz = o.z - fz, dl = hypot(dx, dz) || 1;
    o.kx = dx / dl * push; o.kz = dz / dl * push; o.hitT = 0.4;
    if (kind === "ped") {
      if (!o.mode || o.mode === "idle") { o.mode = o.brave ? "fight" : "flee"; o.t = 0; o.vx = o.vz = 0; }
      else if (o.mode === "flee" && o.brave) { o.mode = "fight"; o.t = 0; }
      o.hp -= dmg; addHeat(S, 1.2, pl.x, pl.z);
      if (o.hp <= 0) {
        o.mode = "ko"; o.t = 0; o.fallDir = Math.atan2(dz, dx); addHeat(S, 2.5, pl.x, pl.z);
        var cash = 10 + Math.floor(S.rng() * 70) + (o.story ? 2000 : 0); S.drops.push({ id: "d" + S.nextId++, type: "para", amount: cash, x: o.x + dx / dl * 0.9, z: o.z + dz / dl * 0.9, t: 0 });
        S.ctx.events.push({ t: S.t, type: "ko", ped: o.id, x: o.x, z: o.z, story: !!o.story });
      }
      scarePeds(S, o.x, o.z, 14);
    } else if (kind === "cop") {
      o.hp = (o.hp === undefined ? 150 : o.hp) - dmg; addHeat(S, 6, pl.x, pl.z);
      if (o.hp <= 0 && !o.ko) { o.ko = true; o.koT = 0; addHeat(S, 10, pl.x, pl.z); S.ctx.events.push({ t: S.t, type: "copKo", x: o.x, z: o.z }); }
    } else if (kind === "gang") {
      o.hp -= dmg; S.gangHostile[o.gang] = S.t; o.mode = "fight";
      if (o.hp <= 0 && !o.ko) { o.ko = true; o.koT = 0; S.turfKills[o.gang] = (S.turfKills[o.gang] || 0) + 1; addHeat(S, 1, pl.x, pl.z); S.ctx.events.push({ t: S.t, type: "gangKo", gang: o.gang, x: o.x, z: o.z, n: S.turfKills[o.gang] });
        if (S.turfKills[o.gang] >= 10 && !(S.turf || {})[o.gang]) { S.turf = S.turf || {}; S.turf[o.gang] = true; S.ctx.events.push({ t: S.t, type: "turfTaken", gang: o.gang }); S.gang.forEach(function (m) { if (m.gang === o.gang && !m.ko) m.mode = "flee"; }); } }
    }
    S.ctx.events.push({ t: S.t, type: "hit", target: kind, id: o.id, dmg: Math.round(dmg), x: o.x, z: o.z });
  }
  function targetsFor(S) { var out = []; S.peds.forEach(function (p) { if (p.mode !== "ko") out.push({ o: p, kind: "ped" }); }); (S.cops || []).forEach(function (c) { if (!c.ko) out.push({ o: c, kind: "cop" }); }); (S.gang || []).forEach(function (g) { if (!g.ko) out.push({ o: g, kind: "gang" }); }); return out; }
  function fireGun(W, S, wp) {
    var pl = S.player, all = targetsFor(S), aim = pl.yaw, best = null, bd = 1e9;
    all.forEach(function (t) { var dx = t.o.x - pl.x, dz = t.o.z - pl.z, d = hypot(dx, dz); if (d > wp.range || d < 0.3) return; var da = Math.abs(angDiff(pl.yaw, Math.atan2(dz, dx))); if (da < 0.22 && d * da < 2.5 && d < bd && los(W, pl.x, pl.z, t.o.x, t.o.z)) { bd = d; best = t; } });
    if (best) aim = Math.atan2(best.o.z - pl.z, best.o.x - pl.x); // yumuşak nişan yardımı
    var anyHit = false;
    for (var k = 0; k < wp.pellets; k++) {
      var a = aim + (S.rng() - 0.5) * 2 * wp.spread * (1 - 0.1 * Math.min(5, pl.aimSkill || 0)), cx = Math.cos(a), cz = Math.sin(a), ex = pl.x + cx * wp.range, ez = pl.z + cz * wp.range, hitT = null;
      for (var d = 0.6; d < wp.range; d += 0.5) {
        var x = pl.x + cx * d, z = pl.z + cz * d;
        if (solidAt(W, x, z)) { ex = x; ez = z; break; }
        for (var i = 0; i < all.length; i++) { var o = all[i].o; if (Math.abs(o.x - x) < 0.5 && Math.abs(o.z - z) < 0.5 && hypot(o.x - x, o.z - z) < 0.45) { hitT = all[i]; break; } }
        if (hitT) { ex = x; ez = z; break; }
        var hv = null; S.vehicles.forEach(function (v) { if (!hv && v !== playerVehicle(S) && !C.isAir(v) && hypot(v.x - x, v.z - z) < v.p.widthM * 0.55) hv = v; });
        if (hv) { ex = x; ez = z; hv.damage = Math.min(100, (hv.damage || 0) + 2.5); if (hv.ai && hv.ai.type === "traffic") hv.ai.stunT = 2; S.ctx.events.push({ t: S.t, type: "bulletCar", car: hv.id, x: x, z: z }); break; }
      }
      if (hitT) { anyHit = true; damageTarget(W, S, hitT.o, hitT.kind, wp.dmg, pl.x, pl.z, wp.pellets > 1 ? 1.5 : 1); }
      S.ctx.events.push({ t: S.t, type: "shot", by: "player", w: pl.weapon, x0: pl.x + cx * 0.5, z0: pl.z + cz * 0.5, x1: ex, z1: ez, hit: !!hitT });
    }
    scarePeds(S, pl.x, pl.z, 35);
    if (S.wanted.stars > 0 || S.vehicles.some(function (v) { return v.police && hypot(v.x - pl.x, v.z - pl.z) < 70; }) || (S.cops || []).length) addHeat(S, 0.8, pl.x, pl.z);
    (S.gang || []).forEach(function (g) { if (hypot(g.x - pl.x, g.z - pl.z) < 30) S.gangHostile[g.gang] = S.t; });
    return anyHit;
  }
  function hurtPlayer(S, dmg, src) {
    var pl = S.player; if (pl.hp <= 0) return;
    var a = Math.min(pl.armor || 0, dmg * 0.7); pl.armor = (pl.armor || 0) - a; pl.hp = Math.max(0, pl.hp - (dmg - a)); pl.hurtT = 0.35;
    S.ctx.events.push({ t: S.t, type: "playerHurt", dmg: dmg, src: src });
    if (pl.hp <= 0) S.ctx.events.push({ t: S.t, type: "wasted", src: src });
  }
  function scarePeds(S, x, z, r) { S.peds.forEach(function (q) { if (q.mode === "ko" || q.mode === "fight") return; if (hypot(q.x - x, q.z - z) < r) { q.mode = "flee"; q.t = 0; q.fx = x; q.fz = z; } }); }
  function freePed(W, S, p, dt, px, pz) {
    p.t = (p.t || 0) + dt; p.atkT = Math.max(0, (p.atkT || 0) - dt); p.hitT = Math.max(0, (p.hitT || 0) - dt);
    if (p.mode === "ko") { p.spd = 0; if (p.t > 14 && p.hp > 0) { p.mode = "flee"; p.t = 0; p.hp = 40; } return; }
    var pl = S.player, foot = pl.mode === "foot", tx = p.x, tz = p.z, sp = 0;
    if (p.mode === "idle") { sp = 0; if (hypot(px - p.x, pz - p.z) < 10) p.h = Math.atan2(pz - p.z, px - p.x); }
    else if (p.mode === "flee") { var ax = p.x - (p.fx !== undefined ? p.fx : px), az = p.z - (p.fz !== undefined ? p.fz : pz), al = hypot(ax, az) || 1; tx = p.x + ax / al * 10; tz = p.z + az / al * 10; sp = 5.2; }
    else if (p.mode === "fight") {
      var d = hypot(px - p.x, pz - p.z); tx = px; tz = pz; sp = d > 1.1 ? 4.6 : 0;
      if (!foot || d > 30 || p.t > 40) { p.mode = "flee"; p.t = 0; }
      else if (d < 1.35 && p.atkT <= 0 && p.hitT <= 0) { p.atkT = 1.15; p.punchT = 0.35; hurtPlayer(S, 7 + Math.floor(S.rng() * 5), "ped"); S.ctx.events.push({ t: S.t, type: "pedPunch", ped: p.id }); }
    }
    var dx = tx - p.x, dz = tz - p.z, dl = hypot(dx, dz) || 1, k = 1 - Math.pow(0.003, dt);
    if (p.hitT > 0) sp = 0;
    p.vx = lerp(p.vx || 0, dx / dl * sp, k); p.vz = lerp(p.vz || 0, dz / dl * sp, k);
    var ox = p.x, oz = p.z; p.x += p.vx * dt + (p.kx || 0) * dt; p.z += p.vz * dt + (p.kz || 0) * dt; p.kx = (p.kx || 0) * Math.pow(0.02, dt); p.kz = (p.kz || 0) * Math.pow(0.02, dt);
    footCollide(W, p, 0.32); if (isWaterAt(W, p.x, p.z)) { p.x = ox; p.z = oz; }
    p.spd = hypot(p.vx, p.vz); if (p.mode === "fight") p.h = Math.atan2(pz - p.z, px - p.x); else if (p.spd > 0.3) p.h = Math.atan2(p.vz, p.vx);
    if (p.punchT > 0) p.punchT -= dt;
  }
  function playerAttack(W, S) {
    var pl = S.player, wp = WEAPONS[pl.weapon] || WEAPONS.yumruk; if (pl.mode !== "foot" || pl.atkT > 0 || pl.hp <= 0 || pl.interior) return null;
    if (wp.gun) {
      pl.ammo = pl.ammo || {}; if (!(pl.ammo[pl.weapon] > 0)) { pl.atkT = 0.4; S.ctx.events.push({ t: S.t, type: "noAmmo", w: pl.weapon }); return null; }
      pl.ammo[pl.weapon]--; pl.atkT = wp.cd; pl.shootT = 0.12; pl.aimT = 2.5; fireGun(W, S, wp); return true;
    }
    pl.atkT = wp.cd; pl.combo = ((pl.combo || 0) + 1) % 3; pl.swingT = 0.32; pl.swingKind = pl.weapon === "sopa" ? "bat" : pl.combo === 2 ? "kick" : pl.combo === 1 ? "hook" : "jab";
    var fx = Math.cos(pl.yaw), fz = Math.sin(pl.yaw), best = null, bd = wp.range + 0.6;
    function consider(o, kind) { var dx = o.x - pl.x, dz = o.z - pl.z, d = hypot(dx, dz); if (d > wp.range + 0.4 || d < 1e-3) return; var dot = (dx * fx + dz * fz) / d; if (dot < 0.45) return; var sc = d - dot * 0.5; if (sc < bd) { bd = sc; best = { o: o, kind: kind }; } }
    targetsFor(S).forEach(function (t) { consider(t.o, t.kind); });
    S.ctx.events.push({ t: S.t, type: "swing", kind: pl.swingKind, hit: !!best });
    if (!best) return null;
    var o = best.o, dmg = wp.dmg * (pl.swingKind === "kick" ? 1.4 : 1);
    damageTarget(W, S, o, best.kind, dmg, pl.x, pl.z, pl.weapon === "sopa" ? 6 : 4);
    return best;
  }
  function updatePickups(W, S, dt) {
    var pl = S.player, pv = playerVehicle(S), x = pv ? pv.x : pl.x, z = pv ? pv.z : pl.z;
    S.pickups.forEach(function (q) {
      if (q.t > 0) { q.t -= dt; return; }
      if (hypot(q.x - x, q.z - z) < (pv ? 2.6 : 1.3)) {
        if (q.type === "can" && pl.hp < 100) { pl.hp = Math.min(100, pl.hp + 50); q.t = 60; S.ctx.events.push({ t: S.t, type: "pickup", kind: "can" }); }
        else if (q.type === "zirh" && (pl.armor || 0) < 100) { pl.armor = 100; q.t = 90; S.ctx.events.push({ t: S.t, type: "pickup", kind: "zirh" }); }
      }
    });
    S.drops = S.drops.filter(function (q) { q.t += dt; if (q.t > 45) return false; if (hypot(q.x - x, q.z - z) < (pv ? 2.6 : 1.3)) { S.ctx.events.push({ t: S.t, type: "pickup", kind: "para", amount: q.amount }); return false; } return true; });
  }
  // ---------- Çeteler: bölgede gruplar; saldırınca düşmanlaşır, ateş eder; 10 kişiyi yere ser → bölge senin ----------
  function gangAt(W, S, x, z) { for (var i = 0; i < W.gangs.length; i++) { var g = W.gangs[i], a = g.area; if (!(S.turf || {})[g.id] && x >= a.x0 && x <= a.x1 && z >= a.z0 && z <= a.z1) return g; } return null; }
  function updateGangs(W, S, dt) {
    var pl = S.player, pv = playerVehicle(S), px = pv ? pv.x : pl.x, pz = pv ? pv.z : pl.z, g = gangAt(W, S, px, pz), foot = !pv;
    S.gang = S.gang.filter(function (m) { var d = hypot(m.x - px, m.z - pz); return d < 140 && !(m.ko && m.koT > 30) && !(m.mode === "flee" && d > 60); });
    if (g && S.gang.filter(function (m) { return m.gang === g.id && !m.ko; }).length < 7 && S.t > (S.gangNext || 0)) {
      S.gangNext = S.t + 4;
      var pt = randomRoadPoint(W, S.rng, px, pz, 35, 80, {});
      if (pt && pt.x > g.area.x0 && pt.x < g.area.x1 && pt.z > g.area.z0 && pt.z < g.area.z1) {
        var ang = S.rng() * 6.28, ox = Math.cos(ang) * 7, oz = Math.sin(ang) * 7, bx = pt.x + ox, bz = pt.z + oz;
        if (!solidAt(W, bx, bz) && !isWaterAt(W, bx, bz)) for (var k = 0; k < 3; k++) { var mx = bx + (k - 1) * 1.3, mz = bz + (S.rng() - 0.5) * 1.5; if (solidAt(W, mx, mz)) continue; S.gang.push({ id: S.nextId++, gang: g.id, x: mx, z: mz, hx: mx, hz: mz, h: S.rng() * 6.28, hp: 100, mode: "idle", armed: S.rng() < 0.45, t: 0, fireT: 1 + S.rng(), look: S.rng() }); }
      }
    }
    S.gang.forEach(function (m) {
      m.t += dt; if (m.ko) { m.koT += dt; m.spd = 0; return; }
      if (m.hitT > 0) { m.hitT -= dt; m.x += (m.kx || 0) * dt; m.z += (m.kz || 0) * dt; m.kx *= Math.pow(0.02, dt); m.kz *= Math.pow(0.02, dt); footCollide(W, m, 0.32); m.spd = 0; return; }
      var hostile = S.gangHostile[m.gang] !== undefined && S.t - S.gangHostile[m.gang] < 40, d = hypot(px - m.x, pz - m.z), tx = m.hx, tz = m.hz, sp = 0;
      if (m.mode === "flee") { var al = d || 1; tx = m.x - (px - m.x) / al * 10; tz = m.z - (pz - m.z) / al * 10; sp = 5; }
      else if (hostile && d < 60) {
        m.mode = "fight"; m.fireT -= dt; if (m.aimT > 0) m.aimT -= dt;
        if (m.armed && d > 3 && d < 28) { tx = m.x; tz = m.z; if (m.fireT <= 0) { m.fireT = 1.3 + S.rng() * 0.8; if (los(W, m.x, m.z, px, pz)) { m.aimT = 0.6; var hit = S.rng() < (pv ? 0.2 : 0.3); if (hit) hurtPlayer(S, 7, "gang"); S.ctx.events.push({ t: S.t, type: "shot", by: "gang", x0: m.x, z0: m.z, x1: px + (hit ? 0 : (S.rng() - 0.5) * 4), z1: pz + (hit ? 0 : (S.rng() - 0.5) * 4), hit: hit }); } } if (d > 16) { tx = px; tz = pz; sp = 3.5; } }
        else if (foot) { tx = px; tz = pz; sp = d > 1.1 ? 4.8 : 0; m.atkT = Math.max(0, (m.atkT || 0) - dt); if (d < 1.35 && m.atkT <= 0) { m.atkT = 1.1; m.punchT = 0.35; hurtPlayer(S, 8, "gang"); } }
      } else { m.mode = "idle"; if (d < 9) m.h = Math.atan2(pz - m.z, px - m.x); }
      if (m.punchT > 0) m.punchT -= dt;
      var dx = tx - m.x, dz = tz - m.z, dl = hypot(dx, dz) || 1, k = 1 - Math.pow(0.003, dt); if (dl < 0.5) sp = 0;
      m.vx = lerp(m.vx || 0, dx / dl * sp, k); m.vz = lerp(m.vz || 0, dz / dl * sp, k);
      var ox = m.x, oz = m.z; m.x += m.vx * dt; m.z += m.vz * dt; footCollide(W, m, 0.32); if (isWaterAt(W, m.x, m.z)) { m.x = ox; m.z = oz; }
      m.spd = hypot(m.vx, m.vz); if (m.mode === "fight") m.h = Math.atan2(pz - m.z, px - m.x); else if (m.spd > 0.3) m.h = Math.atan2(m.vz, m.vx);
    });
  }
  function spawnStoryPed(S, x, z, o) { var p = Object.assign({ id: S.nextId++, x: x, z: z, h: 0, hp: 140, brave: true, mode: "idle", story: true, look: 3, off: 0, speed: 1.2, s: 0, dir: 1, dodgeT: 0, stumbleT: 0 }, o || {}); S.peds.push(p); return p; }
  // Oyuncu yürürken: daire (0,35 m) — binalar, araçlar
  function moveFoot(W, S, input, dt) {
    var pl = S.player, sp = (input.run ? 7.2 : 4.2) * (pl.boostT > 0 ? 1.35 : 1), f = input.fwd || 0, s = input.side || 0, l = hypot(f, s);
    if (l > 1) { f /= l; s /= l; }
    var ox0 = pl.x, oz0 = pl.z, cy = Math.cos(pl.yaw), sy = Math.sin(pl.yaw), tvx = (cy * f - sy * s) * sp, tvz = (sy * f + cy * s) * sp;
    pl.vx = lerp(pl.vx, tvx, 1 - Math.pow(0.001, dt * 2)); pl.vz = lerp(pl.vz, tvz, 1 - Math.pow(0.001, dt * 2));
    pl.x += pl.vx * dt; pl.z += pl.vz * dt;
    var rad = 0.35, near = W.colGrid.query(pl.x, pl.z, 4);
    near.forEach(function (c) {
      if (c.broken) return;
      var cx = clamp(pl.x, c.x - c.hx, c.x + c.hx), cz = clamp(pl.z, c.z - c.hz, c.z + c.hz), dx = pl.x - cx, dz = pl.z - cz, d = hypot(dx, dz);
      if (d < rad) { if (d < 1e-6) { var ox = pl.x - c.x, oz = pl.z - c.z; if (Math.abs(ox) / c.hx > Math.abs(oz) / c.hz) pl.x = c.x + Math.sign(ox || 1) * (c.hx + rad); else pl.z = c.z + Math.sign(oz || 1) * (c.hz + rad); } else { pl.x = cx + dx / d * rad; pl.z = cz + dz / d * rad; } }
    });
    S.vehicles.forEach(function (v) {
      var dx = pl.x - v.x, dz = pl.z - v.z; if (Math.abs(dx) > 8 || Math.abs(dz) > 8) return;
      var ch = Math.cos(v.heading), sh = Math.sin(v.heading), lx = dx * ch + dz * sh, lz = -dx * sh + dz * ch, hl = v.p.length / 2 + rad, hw = v.p.widthM / 2 + rad;
      if (Math.abs(lx) < hl && Math.abs(lz) < hw) {
        var px2 = hl - Math.abs(lx), pz2 = hw - Math.abs(lz);
        if (px2 < pz2) lx = Math.sign(lx || 1) * hl; else lz = Math.sign(lz || 1) * hw;
        pl.x = v.x + lx * ch - lz * sh; pl.z = v.z + lx * sh + lz * ch;
        if (Math.abs(v.speed) > 4 && !S.hitT) { S.hitT = 1; S.ctx.events.push({ t: S.t, type: "playerHit", car: v.id }); hurtPlayer(S, Math.min(70, Math.abs(v.speed) * 3.2), "car"); }
      }
    });
    (S.cops || []).forEach(function (c) { var dx = pl.x - c.x, dz = pl.z - c.z, d = hypot(dx, dz); if (d < 0.6 && d > 1e-4) { pl.x = c.x + dx / d * 0.6; pl.z = c.z + dz / d * 0.6; } });
    if (S.hitT) { S.hitT -= dt; if (S.hitT < 0) S.hitT = 0; }
    pl.x = clamp(pl.x, -HALF + 2, HALF - 2); pl.z = clamp(pl.z, -HALF + 2, HALF - 2);
    if (isWaterAt(W, pl.x, pl.z)) { if (isWaterAt(W, ox0, oz0)) { var sp0 = W.places.find(function (q) { return q.type === "garaj"; }); if (sp0) { pl.x = sp0.x; pl.z = sp0.z; } } else { pl.x = ox0; pl.z = oz0; } pl.vx = pl.vz = 0; }
  }
  // Araç hırsızlığı: yavaş/duran trafik aracının sürücüsünü indirip aracı al
  function nearestCarjack(S, x, z) {
    var best = null, bd = 3.6;
    S.vehicles.forEach(function (v) { if (!v.ai || (v.ai.type !== "traffic" && v.ai.type !== "patrol") || v.remote || Math.abs(v.speed) > 5) return; var d = hypot(v.x - x, v.z - z) - v.p.length * 0.25; if (d < bd) { bd = d; best = v; } });
    return best;
  }
  function carjack(W, S, v) {
    var police = !!v.police; v.ai = null; v.enterable = true; v.stolen = true; v.speed = 0; v.vx = v.vz = 0;
    enterVehicle(S, v);
    S.ctx.events.push({ t: S.t, type: "carjack", car: v.id, police: police, model: v.model && v.model.id });
    addHeat(S, police ? 12 : 4, v.x, v.z);
    if (police) addHeat(S, 0, v.x, v.z);
  }
  function nearestEnterable(S, x, z, maxD) {
    var best = null, bd = maxD || 4;
    S.vehicles.forEach(function (v) { if (!v.enterable) return; var d = hypot(v.x - x, v.z - z) - v.p.length * 0.25; if (d < bd) { bd = d; best = v; } });
    return best;
  }
  function nearestPlace(W, x, z, extra) {
    var best = null, bd = Infinity;
    W.places.forEach(function (p) { var d = hypot(p.x - x, p.z - z); if (d < (p.radius || 4.5) + (extra || 0) && d < bd) { bd = d; best = p; } });
    return best;
  }
  function enterVehicle(S, v) {
    var pl = S.player; pl.mode = "car"; pl.vehicle = v; v.driven = true; v.handbrake = false; S.ctx.events.push({ t: S.t, type: "enter", car: v.id });
    if (v.parkedCraft && !v.rented) { v.parkedCraft = false; v.stolen = true; S.ctx.events.push({ t: S.t, type: "craftTheft", car: v.id }); addHeat(S, C.isAir(v) ? 6 : 4, v.x, v.z); }
  }
  function spawnCraft(W, S) {
    (W.craftSpots || []).forEach(function (sp) { var v = addVehicle(S, C.params(sp.type), sp.x, sp.z, sp.h, { model: C.model(sp.type), enterable: true, parkedCraft: true, driven: false }); v.y = C.isAir(v) ? groundAt(W, sp.x, sp.z) : 0; });
  }
  function rentCraft(W, S, placeId, type) {
    var pl = W.places.find(function (q) { return q.id === placeId; }), prm = C.params(type); if (!pl || !prm) return null;
    var sp = pl.spawns && (pl.spawns[prm.kind] || (prm.kind === "plane" ? null : pl.spawns.heli)); if (!sp) return null;
    S.vehicles.filter(function (o) { return o.rented && !o.ownCraft && o !== S.player.vehicle; }).forEach(function (o) { removeVehicle(S, o); });
    S.vehicles.filter(function (o) { return o !== S.player.vehicle && Math.hypot(o.x - sp.x, o.z - sp.z) < o.p.length / 2 + prm.length / 2 + 1; }).forEach(function (o) { if (!o.own && !o.ownCraft) removeVehicle(S, o); });
    var v = addVehicle(S, prm, sp.x, sp.z, sp.h, { model: C.model(type), enterable: true, rented: true, driven: false }); v.y = C.isAir(v) ? groundAt(W, sp.x, sp.z) : 0; return v;
  }
  function exitVehicle(W, S) {
    var pl = S.player, v = pl.vehicle; if (!v || Math.abs(v.speed) > 4) return false;
    var sx = -Math.sin(v.heading), sz = Math.cos(v.heading), off = v.p.widthM / 2 + 0.9;
    if (C.isAir(v) && !v.wrecked && ((v.y || 0) > groundAt(W, v.x, v.z) + 1 || groundAt(W, v.x, v.z) > 0.5)) { S.ctx.events.push({ t: S.t, type: "exitBlocked", reason: groundAt(W, v.x, v.z) > 0.5 ? "Çatıda inemezsin; yere kon" : "Önce yere in (Boşluk: alçal)" }); return false; }
    if (v.p.kind === "boat" || (C.isAir(v) && isWaterAt(W, v.x, v.z))) { // kıyı/iskele: karaya en yakın nokta
      var spot = null, fx0 = Math.cos(v.heading), fz0 = Math.sin(v.heading);
      for (var rr = off; rr <= v.p.length / 2 + 12 && !spot; rr += 1) [[-sx, -sz], [sx, sz], [fx0, fz0], [-fx0, -fz0]].forEach(function (d) { if (!spot && !isWaterAt(W, v.x + d[0] * rr, v.z + d[1] * rr)) spot = { x: v.x + d[0] * rr + d[0] * 0.6, z: v.z + d[1] * rr + d[1] * 0.6 }; });
      if (!spot) { S.ctx.events.push({ t: S.t, type: "exitBlocked", reason: "Kıyıya ya da iskeleye yanaş" }); return false; }
      pl.x = spot.x; pl.z = spot.z; pl.yaw = v.heading; pl.mode = "foot"; pl.vehicle = null; v.driven = false; pl.vx = pl.vz = 0; v.speed = 0; v.vx = v.vz = 0;
      S.ctx.events.push({ t: S.t, type: "exit", car: v.id }); return true;
    }
    pl.x = v.x - sx * off; pl.z = v.z - sz * off; pl.yaw = v.heading; pl.mode = "foot"; pl.vehicle = null; v.driven = false; pl.vx = pl.vz = 0;
    var blocked = W.colGrid.query(pl.x, pl.z, 2).some(function (c) { return !c.broken && Math.abs(pl.x - c.x) < c.hx + 0.4 && Math.abs(pl.z - c.z) < c.hz + 0.4; });
    if (blocked) { pl.x = v.x + sx * off; pl.z = v.z + sz * off; }
    S.ctx.events.push({ t: S.t, type: "exit", car: v.id }); return true;
  }

  // ---------- Aranma seviyesi ve polis ----------
  function heatToStars(h) { return h >= 32 ? 5 : h >= 24 ? 4 : h >= 16 ? 3 : h >= 8 ? 2 : h >= 3 ? 1 : 0; }
  function addHeat(S, amount, x, z) {
    var wd = S.wanted; wd.heat = Math.min(40, wd.heat + amount);
    var witness = wd.stars > 0 || wd.heat >= 6 || S.vehicles.some(function (v) { return v.police && hypot(v.x - x, v.z - z) < 160; });
    if (witness) { var ns = heatToStars(wd.heat); if (ns > wd.stars) { wd.stars = ns; wd.coolT = 0; wd.seen = true; wd.graceT = Math.max(wd.graceT || 0, 8 + ns * 2); wd.lastX = x; wd.lastZ = z; S.ctx.events.push({ t: S.t, type: "wanted", stars: ns }); } }
  }
  // Oyuncunun ortamı: kara / deniz / hava
  function playerInfo(W, S) {
    var pv = playerVehicle(S), pl = S.player, x = pv ? pv.x : pl.x, z = pv ? pv.z : pl.z, y = pv ? (pv.y || 0) : 0;
    var medium = !pv ? "land" : pv.p.kind === "boat" ? "water" : C.isAir(pv) && y > groundAt(W, x, z) + 0.6 ? "air" : "land";
    return { pv: pv, x: x, z: z, y: y, vx: pv ? pv.vx : pl.vx || 0, vz: pv ? pv.vz : pl.vz || 0, medium: medium };
  }
  var POLICE_AI = { police: 1, policeHeli: 1, policeBoat: 1, roadblock: 1 };
  function policeUnits(S) { return S.vehicles.filter(function (v) { return v.police && v.ai && POLICE_AI[v.ai.type]; }); }
  function waterPointNear(W, S, px, pz, minD, maxD) {
    for (var i = 0; i < 40; i++) {
      var a = S.rng() * Math.PI * 2, d = lerp(minD, maxD, S.rng()), x = px + Math.cos(a) * d, z = pz + Math.sin(a) * d;
      if (Math.abs(x) > HALF - 30 || Math.abs(z) > HALF - 30) continue;
      if (isWaterAt(W, x, z) && isWaterAt(W, x + 8, z) && isWaterAt(W, x - 8, z) && isWaterAt(W, x, z + 8) && isWaterAt(W, x, z - 8)) return { x: x, z: z, h: Math.atan2(pz - z, px - x) };
    }
    return null;
  }
  // ---------- Yaya polis: araçtan iner, koşarak kovalar, yakalar; sen araçla kaçarsan aracına döner ----------
  function footCollide(W, e, rad) {
    W.colGrid.query(e.x, e.z, 3).forEach(function (c) {
      if (c.broken || c.deck) return;
      var cx = clamp(e.x, c.x - c.hx, c.x + c.hx), cz = clamp(e.z, c.z - c.hz, c.z + c.hz), dx = e.x - cx, dz = e.z - cz, d = hypot(dx, dz);
      if (d < rad) { if (d < 1e-6) { var ox = e.x - c.x, oz = e.z - c.z; if (Math.abs(ox) / c.hx > Math.abs(oz) / c.hz) e.x = c.x + Math.sign(ox || 1) * (c.hx + rad); else e.z = c.z + Math.sign(oz || 1) * (c.hz + rad); } else { e.x = cx + dx / d * rad; e.z = cz + dz / d * rad; } }
    });
  }
  function updateCops(W, S, dt, P) {
    var wd = S.wanted, pv = P.pv, onFoot = !pv, slowCar = pv && P.medium === "land" && Math.abs(pv.speed) < 3;
    // inme: polis aracı yakında ve yavaşsa (oyuncu yaya ya da durmuş araçta)
    S.vehicles.forEach(function (v) {
      if (!v.police || !v.ai || (v.ai.type !== "police" && v.ai.type !== "roadblock") || v.copsOut || v.p.kind === "boat" || C.isAir(v)) return;
      var d = hypot(v.x - P.x, v.z - P.z);
      if ((onFoot || slowCar) && P.medium === "land" && d < 26 && Math.abs(v.speed) < 7) {
        v.copsOut = true; var n = wd.stars >= 3 ? 2 : 1, sx = -Math.sin(v.heading), sz = Math.cos(v.heading);
        for (var k = 0; k < n; k++) { var sg = k ? 1 : -1; S.cops.push({ id: S.nextId++, car: v.id, x: v.x + sx * sg * (v.p.widthM / 2 + 0.7), z: v.z + sz * sg * (v.p.widthM / 2 + 0.7), h: v.heading, vx: 0, vz: 0, mode: "chase", t: 0, speed: 6.4 + Math.min(1.2, wd.stars * 0.2) + S.rng() * 0.3 }); }
        S.ctx.events.push({ t: S.t, type: "copsOut", car: v.id, n: n });
      }
    });
    var keep = [];
    S.cops.forEach(function (c) {
      var car = S.vehicles.find(function (v) { return v.id === c.car; }); c.t += dt;
      if (c.ko) { c.koT += dt; c.spd = 0; if (c.koT < 20 || hypot(P.x - c.x, P.z - c.z) < 60) keep.push(c); return; }
      if (c.hitT > 0) { c.hitT -= dt; c.x += (c.kx || 0) * dt; c.z += (c.kz || 0) * dt; c.kx *= Math.pow(0.02, dt); c.kz *= Math.pow(0.02, dt); footCollide(W, c, 0.35); keep.push(c); return; }
      var dP = hypot(P.x - c.x, P.z - c.z);
      if (wd.stars === 0) c.mode = "return";
      else if (pv && P.medium === "land" && Math.abs(pv.speed) > 5 && dP > 6) c.mode = "return";
      else if (P.medium !== "land" || dP > 90) c.mode = "return";
      else c.mode = "chase";
      var tx, tz, sp;
      if (c.mode === "chase") { tx = P.x; tz = P.z; sp = c.speed;
        c.fireT = (c.fireT || 1) - dt; if (c.aimT > 0) c.aimT -= dt;
        if (wd.stars >= 3 && dP > 4 && dP < 32 && c.fireT <= 0) { c.fireT = 1.1 + S.rng() * 0.7;
          if (los(W, c.x, c.z, P.x, P.z)) { c.aimT = 0.6; var hitP = S.rng() < (pv ? 0.25 : 0.38); if (hitP) hurtPlayer(S, 9, "police"); var mx = hitP ? 0 : (S.rng() - 0.5) * 4, mz = hitP ? 0 : (S.rng() - 0.5) * 4; S.ctx.events.push({ t: S.t, type: "shot", by: "cop", x0: c.x, z0: c.z, x1: P.x + mx, z1: P.z + mz, hit: hitP }); }
        }
        if (c.aimT > 0) sp = 0; }
      else if (car) { tx = car.x; tz = car.z; sp = c.speed * 0.9; }
      else { tx = c.x + Math.cos(c.h) * 10; tz = c.z + Math.sin(c.h) * 10; sp = 3; }
      var dx = tx - c.x, dz = tz - c.z, d = hypot(dx, dz) || 1, stop = c.mode === "chase" ? (pv ? 2.2 : 0.9) : 1.2;
      var want = d > stop ? sp : 0, k = 1 - Math.pow(0.002, dt);
      c.vx = lerp(c.vx, dx / d * want, k); c.vz = lerp(c.vz, dz / d * want, k);
      var ox = c.x, oz = c.z; c.x += c.vx * dt; c.z += c.vz * dt; footCollide(W, c, 0.35);
      if (isWaterAt(W, c.x, c.z)) { c.x = ox; c.z = oz; }
      if (hypot(c.vx, c.vz) > 0.3) c.h = Math.atan2(c.vz, c.vx);
      c.spd = hypot(c.vx, c.vz);
      // araca döndü: araç tekrar kovalar
      if (c.mode === "return" && car && hypot(car.x - c.x, car.z - c.z) < 2.5) { return; }
      if (!car && c.mode === "return" && (dP > 50 || c.t > 40)) return;
      keep.push(c);
    });
    // araçlarına dönen ekipler: araç kovalamaya devam
    S.vehicles.forEach(function (v) { if (v.copsOut && !keep.some(function (c) { return c.car === v.id && !c.ko; })) v.copsOut = false; });
    S.cops = keep;
    // yakalama: yaya polis dibinde
    var grab = S.cops.some(function (c) { return !c.ko && c.mode === "chase" && hypot(P.x - c.x, P.z - c.z) < (pv ? pv.p.widthM / 2 + 1.6 : 1.25); });
    S.grabbed = grab && wd.stars > 0;
    return grab;
  }
  function despawnPolice(S) { S.wanted.graceT = 0; S.vehicles.forEach(function (v) { if (v.ai && POLICE_AI[v.ai.type]) v.ai = { type: "despawn" }; }); }
  function updateWanted(W, S, dt) {
    var wd = S.wanted, P = playerInfo(W, S), pv = P.pv, px = P.x, pz = P.z;
    // suç olayları
    S.ctx.events.forEach(function (ev) {
      if (!pv) return;
      if (ev.type === "crash" && ev.car === pv.id && ev.mag > 4) { var other = S.vehicles.find(function (v) { return v.id === ev.other; }); if (other && other.driven && other !== pv && !other.remote) { addHeat(S, other.police ? 3 : 1 + ev.mag / 8, px, pz); if (other.ai && other.ai.type === "traffic") other.ai.stunT = 2; } }
      if (ev.type === "ped" && ev.car === pv.id) addHeat(S, 2.5, px, pz);
      if (ev.type === "prop" && ev.car === pv.id) addHeat(S, 0.4, px, pz);
    });
    // hız kameraları
    if (pv && P.medium === "land") W.cams.forEach(function (c, k) {
      if (hypot(c.x - px, c.z - pz) > 16 || (S.camT[k] && S.t - S.camT[k] < 6)) return;
      if (pv.speed > c.limit * 1.2) { S.camT[k] = S.t; var over = Math.round((pv.speed - c.limit) * 3.6); S.ctx.events.push({ t: S.t, type: "speedcam", speed: Math.round(pv.speed * 3.6), limit: Math.round(c.limit * 3.6), fine: 250 + over * 20, road: c.road }); if (pv.speed > c.limit * 1.6) addHeat(S, 3, px, pz); }
    });
    if (wd.stars === 0) { wd.heat = Math.max(0, wd.heat - dt * 0.12); wd.bustT = 0; wd.seen = false; wd.searching = false; despawnPolice(S); if (S.cops.length) updateCops(W, S, dt, P); return; }
    var units = policeUnits(S), stars = wd.stars;
    // görülme: polis birimine 3B mesafe (helikopter daha uzağı görür)
    var seen = false;
    units.forEach(function (u) { var r = u.ai.type === "policeHeli" ? 200 : u.ai.type === "roadblock" ? 90 : 115, d = Math.sqrt(Math.pow(u.x - px, 2) + Math.pow(u.z - pz, 2) + Math.pow((u.y || 0) - P.y, 2)); if (d < r) seen = true; });
    S.cops.forEach(function (c) { if (hypot(c.x - px, c.z - pz) < 60) seen = true; });
    if (wd.graceT > 0) { wd.graceT -= dt; seen = true; }
    wd.seen = seen; wd.searching = !seen;
    if (seen) { wd.lastX = px; wd.lastZ = pz; wd.coolT = 0; wd.heat = Math.min(40, wd.heat + dt * 0.06); var ns = heatToStars(wd.heat); if (ns > wd.stars) { wd.stars = ns; wd.graceT = Math.max(wd.graceT || 0, 6); S.ctx.events.push({ t: S.t, type: "wanted", stars: ns }); } }
    else wd.coolT += dt;
    if (wd.coolT > 8 + stars * 4) { S.ctx.events.push({ t: S.t, type: "escaped", stars: stars }); wd.stars = 0; wd.heat = 0; wd.coolT = 0; wd.seen = false; wd.searching = false; despawnPolice(S); return; }
    // kara ekipleri
    var cars = units.filter(function (v) { return v.ai.type === "police"; }), wantCars = [0, 2, 3, 4, 5, 6][stars];
    S.vehicles.forEach(function (v) { if (v.ai && v.ai.type === "patrol" && hypot(v.x - px, v.z - pz) < 260 && cars.length < wantCars) { v.ai = { type: "police", repath: 0 }; cars.push(v); } });
    if (cars.length < wantCars && S.policeModel && S.t > S.policeNext) {
      S.policeNext = S.t + (stars >= 4 ? 2 : 3);
      var cands = W.nodes.filter(function (n) { var d = hypot(n.x - px, n.z - pz); return d > 140 && d < 280; });
      if (cands.length) { var n0 = cands[Math.floor(S.rng() * cands.length)]; var pv2 = addVehicle(S, S.policeModel.params, n0.x, n0.z, Math.atan2(pz - n0.z, px - n0.x), { model: S.policeModel.model || S.policeModel, police: true, ai: { type: "police", repath: 0 }, driven: true });
        var ref = pv && pv.p.kind === "car" ? pv.baseP.topSpeed : 30; pv2.p.topSpeed = Math.max(pv2.p.topSpeed, ref * (stars >= 4 ? 1.06 : 0.95), 40); pv2.p.accel = Math.max(pv2.p.accel, stars >= 4 ? 13 : 11); }
    }
    // barikat: 3+ yıldızda önüne
    if (stars >= 3 && pv && P.medium === "land" && pv.speed > 8 && S.t > (S.rbNext || 0) && S.policeModel && !units.some(function (u) { return u.ai.type === "roadblock"; })) {
      S.rbNext = S.t + 24;
      var ax = px + Math.cos(pv.heading) * 170, az = pz + Math.sin(pv.heading) * 170, ne = nearestEdge(W, ax, az, 60);
      if (ne && ne.d < 30 && ne.edge.traffic && hypot(ne.x - px, ne.z - pz) > 120) {
        var e = ne.edge, A = W.nodes[e.a], B = W.nodes[e.b], dx = (B.x - A.x) / e.len, dz = (B.z - A.z) / e.len, nh = Math.atan2(dx, -dz);
        [-1, 1].forEach(function (sg) { var off = sg * Math.min(e.w / 4 + 0.4, 4.2); addVehicle(S, S.policeModel.params, ne.x - dz * off, ne.z + dx * off, nh, { model: S.policeModel.model || S.policeModel, police: true, ai: { type: "roadblock", t: 0 }, driven: true }); });
        S.ctx.events.push({ t: S.t, type: "roadblock", x: ne.x, z: ne.z });
      }
    }
    // helikopter: 3+ yıldız (5'te iki)
    var helis = units.filter(function (v) { return v.ai.type === "policeHeli"; }).length, wantH = stars >= 5 ? 2 : stars >= 3 ? 1 : 0;
    if (helis < wantH && S.t > (S.heliNext || 0)) {
      S.heliNext = S.t + 8; var a0 = S.rng() * Math.PI * 2, hx = px + Math.cos(a0) * 230, hz = pz + Math.sin(a0) * 230;
      var hv = addVehicle(S, C.params("polisheli"), hx, hz, a0 + Math.PI, { model: C.model("polisheli"), police: true, ai: { type: "policeHeli", ang: S.rng() * 6.28 }, driven: true }); hv.y = Math.max(70, C.maxRoof(W, hx, hz, 40) + 20); hv.rotor = 1;
      S.ctx.events.push({ t: S.t, type: "policeHeli" });
    }
    // deniz: oyuncu sudaysa sahil güvenlik
    var boats = units.filter(function (v) { return v.ai.type === "policeBoat"; }).length, wantB = P.medium === "water" ? Math.min(3, 1 + Math.floor(stars / 2)) : 0;
    if (boats < wantB && S.t > (S.boatNext || 0)) { S.boatNext = S.t + 5; var wp = waterPointNear(W, S, px, pz, 140, 240); if (wp) addVehicle(S, C.params("polisbot"), wp.x, wp.z, wp.h, { model: C.model("polisbot"), police: true, ai: { type: "policeBoat" }, driven: true }); }
    units.forEach(function (u) {
      if (u.ai.type === "policeBoat" && P.medium !== "water" && hypot(u.x - px, u.z - pz) > 60) u.ai = { type: "despawn" };
      if (u.ai.type === "roadblock") { u.ai.t += dt; var d = hypot(u.x - px, u.z - pz); if (d < 28 || u.ai.t > 45) u.ai = { type: "police", repath: 0 }; else if (d > 420) u.ai = { type: "despawn" }; }
    });
    var grabbed = updateCops(W, S, dt, P);
    // yakalanma: aynı ortamdaki en yakın ekip, oyuncu durmuşken; yaya polis dibindeyse koşsan da yakalanırsın
    var nearest = Infinity;
    units.forEach(function (v) { var ok = P.medium === "water" ? v.ai.type === "policeBoat" : P.medium === "land" ? (v.ai.type === "police" || v.ai.type === "roadblock") : false; if (ok) nearest = Math.min(nearest, hypot(v.x - px, v.z - pz)); });
    var stopped = pv ? Math.abs(pv.speed) < 2.5 : true;
    if (grabbed && (!pv || stopped)) wd.bustT += dt * 2;
    else if (nearest < (pv ? (pv.p.kind === "boat" ? 12 : 9) : 6) && stopped) wd.bustT += dt; else wd.bustT = Math.max(0, wd.bustT - dt * 0.5);
    if (wd.bustT > 2.5) {
      var fine = 300 + stars * 450;
      S.ctx.events.push({ t: S.t, type: "busted", fine: fine, stars: stars });
      S.cops = []; S.vehicles.forEach(function (v) { v.copsOut = false; });
      wd.stars = 0; wd.heat = 0; wd.bustT = 0; wd.coolT = 0; wd.seen = false; wd.searching = false; despawnPolice(S);
    }
  }
  function policeTarget(W, S) {
    var wd = S.wanted, P = playerInfo(W, S);
    if (wd.seen || wd.lastX === undefined) return { x: P.x + P.vx * 0.6, z: P.z + P.vz * 0.6, seen: true, P: P };
    return { x: wd.lastX, z: wd.lastZ, seen: false, P: P };
  }
  function policeInput(W, S, c) {
    var T0 = policeTarget(W, S), pv = T0.P.pv, ai = c.ai, tx = T0.x, tz = T0.z;
    if (!T0.seen) { // arama: son görüldüğü yerin çevresinde dolaş
      if (!ai.sx || hypot(ai.sx - c.x, ai.sz - c.z) < 18 || ai.sLast !== tx) { ai.sLast = tx; var a = S.rng() * 6.28, r0 = 30 + S.rng() * 90; ai.sx = tx + Math.cos(a) * r0; ai.sz = tz + Math.sin(a) * r0; ai.path = null; }
      tx = ai.sx; tz = ai.sz;
    }
    var d = hypot(tx - c.x, tz - c.z), landTarget = T0.P.medium === "land";
    if (d > 60 || !landTarget || !T0.seen) {
      ai.repath -= 1 / 60;
      if (ai.repath <= 0 || !ai.path) { var rt = route(W, c.x, c.z, tx, tz); ai.path = resample(rt.pts, 2.5, false); ai.pi = 0; ai.repath = 1.5; }
      var pi = pathInput(c, ai.path, { aggr: 1.0 });
      if (!landTarget && d < 40) return { brake: 1 };
      return pi;
    }
    var pu = pursue(c, tx, tz), v = Math.abs(c.speed), want = pv ? Math.max(8, Math.abs(pv.speed) + (d > 15 ? 8 : 0)) : (d > 10 ? 10 : 0);
    var inp = { steer: pu.steer, throttle: v < want ? 1 : 0, brake: v > want + 2 ? 0.6 : 0 };
    if (!pv && d < 9) { inp.throttle = 0; inp.brake = 1; }
    if (v < 1.5 && inp.throttle) ai.stuck = (ai.stuck || 0) + 1 / 60; else ai.stuck = 0;
    if (ai.reverseT > 0) { ai.reverseT -= 1 / 60; return { throttle: 0, brake: 1, steer: -pu.steer, allowReverse: true }; }
    if (ai.stuck > 1.5) { ai.stuck = 0; ai.reverseT = 1; }
    return inp;
  }
  function policeHeliInput(W, S, c, dt) {
    var T0 = policeTarget(W, S), ai = c.ai; ai.ang = (ai.ang || 0) + dt * (T0.seen ? 0.35 : 0.2);
    var r0 = T0.seen ? 26 : 70, tx = T0.x + Math.cos(ai.ang) * r0, tz = T0.z + Math.sin(ai.ang) * r0;
    var ty = Math.max(40, (T0.P.y || 0) + 30, C.maxRoof(W, tx, tz, 45) + 16, C.maxRoof(W, c.x, c.z, 45) + 16, C.maxRoof(W, c.x + Math.cos(c.heading) * 40, c.z + Math.sin(c.heading) * 40, 40) + 16);
    var inp0 = C.heliInput(c, tx, tz, ty, 10); if (c.y < ty - 6) inp0.throttle = Math.min(inp0.throttle, 0.25); // önce irtifa al, sonra ilerle
    return inp0;
  }
  function policeBoatInput(W, S, c) {
    var T0 = policeTarget(W, S); return C.boatInput(c, T0.x, T0.z, c.ai);
  }

  // ---------- Sokak yarışı ----------
  function startStreetRace(W, S, def, opponents) {
    var pv = playerVehicle(S); if (!pv) return { ok: false, reason: "Yarış için bir araçta olmalısın." };
    var kindOk = !def.craft ? pv.p.kind === "car" || !pv.p.kind : def.craft === pv.p.kind;
    if (!kindOk) return { ok: false, reason: def.craft === "boat" ? "Bu yarış için tekne ya da jetski gerekir." : def.craft === "heli" ? "Bu yarış için helikopter gerekir." : def.craft === "plane" ? "Bu yarış için uçak gerekir." : "Bu yarış araba ile koşulur." };
    if (def.rings) {
      S.race = { def: def, path: def.path, total: def.path.len, rings: true, cps: def.waypoints.slice(1).map(function (w, i) { return { x: w[0], z: w[1], y: w[2], s: i }; }), cpNext: 0, racers: [], countdown: 3, t: 0, started: false, finished: false, prog: {}, fin: [], playerId: pv.id, crashes: 0, startDamage: pv.damage };
      S.race.prog[pv.id] = { pi: 0, lap: 0, s: 0, done: false }; return { ok: true, race: S.race };
    }
    var path = def.path, pts = path.pts, p0 = pts[0], h = p0.heading, fx = Math.cos(h), fz = Math.sin(h), sx = -fz, sz = fx;
    function place(v, row, col) { var back = 6 + row * 9, lat = col * 4.2; v.x = p0.x - fx * back + sx * lat; v.z = p0.z - fz * back + sz * lat; v.heading = h; v.speed = 0; v.vx = v.vz = 0; v.slip = 0; v.yaw = 0; }
    place(pv, 0, def.drag ? -1.2 : -1);
    // yarış alanındaki trafiği temizle
    S.vehicles = S.vehicles.filter(function (v) { return !(v.ai && (v.ai.type === "traffic" || v.ai.type === "patrol") && hypot(v.x - p0.x, v.z - p0.z) < 90); });
    var racers = opponents.slice(0, def.opponents).map(function (o, i) {
      var v = addVehicle(S, o.params, 0, 0, h, { model: o.model, racer: true, color: o.color, name: o.name, ai: { type: "racer", pi: 0, lap: 0, aggr: 0.86 + (o.aggr || 0.8) * 0.12 }, driven: true });
      if (def.drag) place(v, 0, 1.2); else place(v, Math.floor((i + 1) / 2), (i + 1) % 2 ? 1 : -1);
      return v;
    });
    var total = path.closed ? path.len * def.laps : path.len, cps = [], step = def.drag ? total : 120;
    for (var s = step; s < total - 20; s += step) cps.push(s); cps.push(total);
    S.race = { def: def, path: path, total: total, cps: cps.map(function (s) { var sm = path.closed ? s % path.len : Math.min(s, path.len), q = pts[Math.min(pts.length - 1, Math.round(sm / path.step))]; return { s: s, x: q.x, z: q.z }; }), cpNext: 0, racers: racers, countdown: def.drag ? 3.5 : 3, t: 0, started: false, finished: false, prog: {}, fin: [], playerId: pv.id, crashes: 0, startDamage: pv.damage };
    racers.concat([pv]).forEach(function (v) { S.race.prog[v.id] = { pi: 0, lap: 0, s: 0, done: false }; });
    return { ok: true, race: S.race };
  }
  function progOf(S, v) {
    var R2 = S.race, path = R2.path, pts = path.pts, n = pts.length, pg = R2.prog[v.id], i0 = pg.pi, best = i0, bd = Infinity;
    for (var k = -4; k < 30; k++) { var idx = path.closed ? (i0 + k + n) % n : clamp(i0 + k, 0, n - 1), p = pts[idx], d = (p.x - v.x) * (p.x - v.x) + (p.z - v.z) * (p.z - v.z); if (d < bd) { bd = d; best = idx; } }
    if (!pg.init) { pg.init = true; if (path.closed && best > n / 2) pg.lap = -1; }
    else if (path.closed && i0 > n - 25 && best < 25) pg.lap++;
    if (path.closed && i0 < 25 && best > n - 25 && pg.lap > 0) pg.lap--;
    pg.pi = best; pg.s = pg.lap * path.len + pts[best].s; pg.off = Math.sqrt(bd);
    return pg;
  }
  function updateRace(W, S, dt) {
    var R2 = S.race; if (!R2 || R2.finished) return;
    var pv = S.vehicles.find(function (v) { return v.id === R2.playerId; });
    if (!pv || S.player.vehicle !== pv || pv.wrecked) { R2.finished = true; S.ctx.events.push({ t: S.t, type: "raceAbort" }); cleanupRace(S); return; }
    if (R2.countdown > 0) { R2.countdown -= dt; if (R2.countdown <= 0) { R2.started = true; S.ctx.events.push({ t: S.t, type: "raceGo" }); } return; }
    R2.t += dt;
    if (R2.rings) {
      var ring = R2.cps[R2.cpNext], rr = R2.def.ringR || 16;
      if (ring && Math.sqrt(Math.pow(ring.x - pv.x, 2) + Math.pow(ring.z - pv.z, 2) + Math.pow(ring.y - (pv.y || 0), 2)) < rr) { R2.cpNext++; S.ctx.events.push({ t: S.t, type: "checkpoint", k: R2.cpNext, n: R2.cps.length }); }
      if (R2.cpNext >= R2.cps.length) {
        R2.finished = true; var md = R2.def.medals, tt = R2.t, place = tt <= md[0] ? 1 : tt <= md[1] ? 2 : tt <= md[2] ? 3 : 4;
        S.ctx.events.push({ t: S.t, type: "raceFinish", place: place, time: tt, def: R2.def, damage: pv.damage - R2.startDamage, medal: ["altın", "gümüş", "bronz", null][place - 1], results: [{ place: place, name: "Sen", me: true, time: tt }] });
        S.race = null;
      }
      return;
    }
    var all = R2.racers.concat([pv]);
    all.forEach(function (v) {
      var pg = R2.prog[v.id]; if (pg.done) return; progOf(S, v);
      if (v === pv) {
        var cp = R2.cps[R2.cpNext];
        if (cp && pg.s >= cp.s - 8 && hypot(cp.x - v.x, cp.z - v.z) < 22) { R2.cpNext++; S.ctx.events.push({ t: S.t, type: "checkpoint", k: R2.cpNext, n: R2.cps.length }); }
        if (R2.cpNext >= R2.cps.length) { pg.done = true; pg.time = R2.t; R2.fin.push(v.id); }
      } else if (pg.s >= R2.total - 2) { pg.done = true; pg.time = R2.t; R2.fin.push(v.id); }
    });
    if (R2.prog[pv.id].done) {
      R2.finished = true;
      var order = all.slice().sort(function (a, b) { var A = R2.prog[a.id], B = R2.prog[b.id]; if (A.done && B.done) return A.time - B.time; if (A.done !== B.done) return A.done ? -1 : 1; return B.s - A.s; });
      var place = order.indexOf(pv) + 1;
      S.ctx.events.push({ t: S.t, type: "raceFinish", place: place, time: R2.prog[pv.id].time, def: R2.def, damage: pv.damage - R2.startDamage, results: order.map(function (v, i) { var g = R2.prog[v.id], frac = clamp(g.s / R2.total, 0, 1); return { place: i + 1, name: v === pv ? "Sen" : v.name, time: g.done ? g.time : null, est: g.done ? null : R2.t / Math.max(0.05, frac), prog: g.done ? 1 : frac, me: v === pv }; }) });
      cleanupRace(S);
    }
  }
  function racePosition(S) {
    var R2 = S.race; if (!R2) return null;
    var pv = S.vehicles.find(function (v) { return v.id === R2.playerId; }); if (!pv) return null;
    var me = R2.prog[pv.id], pos = 1; R2.racers.forEach(function (v) { var o = R2.prog[v.id]; if ((o.done && (!me.done || o.time < me.time)) || (!o.done && !me.done && o.s > me.s)) pos++; });
    return { pos: pos, n: R2.racers.length + 1, cp: R2.cpNext, cps: R2.cps.length, t: R2.t, countdown: R2.countdown, lap: Math.min(R2.def.laps, Math.floor(me.s / R2.path.len) + 1), laps: R2.def.laps };
  }
  function cleanupRace(S) { var R2 = S.race; if (!R2) return; R2.racers.forEach(function (v) { v.ai = { type: "despawn" }; v.ghost = true; }); S.race = null; }

  // ---------- Teslimat ve çekici görevleri ----------
  function randomRoadPoint(W, r, fx, fz, minD, maxD, opts) {
    opts = opts || {};
    for (var tries = 0; tries < 400; tries++) {
      var e = W.edges[Math.floor(r() * W.edges.length)]; if (!e.traffic || (opts.kinds && opts.kinds.indexOf(e.kind) < 0)) continue;
      var a = W.nodes[e.a], b = W.nodes[e.b], t = 0.2 + r() * 0.6, x = lerp(a.x, b.x, t), z = lerp(a.z, b.z, t), d = hypot(x - fx, z - fz);
      if (d < minD || d > maxD) continue;
      var dx = (b.x - a.x) / e.len, dz = (b.z - a.z) / e.len, off = opts.shoulder ? e.w / 2 - 1.5 : 0;
      return { x: x - dz * off, z: z + dx * off, h: Math.atan2(dz, dx), edge: e.id, name: e.name };
    }
    return { x: fx + 100, z: fz, h: 0, name: "" };
  }
  function makeMission(W, S, kind, opts) {
    var pv = playerVehicle(S), r = S.rng, sx = pv ? pv.x : S.player.x, sz = pv ? pv.z : S.player.z, stages = [], broken = null;
    var straight = false;
    if (kind === "kargo") { // tekne: bir iskeleden diğerine
      var stops = (W.waterStops || []).slice().sort(function (a, b) { return hypot(a.x - sx, a.z - sz) - hypot(b.x - sx, b.z - sz); });
      var A = stops[0], B = stops.slice(1)[Math.floor(r() * (stops.length - 1))];
      stages = [{ kind: "pickup", x: A.x, z: A.z, label: "Kargoyu al · " + A.name, r: 14, maxSpeed: 2 }, { kind: "drop", x: B.x, z: B.z, label: "Teslim et · " + B.name, r: 14, maxSpeed: 2 }]; straight = true;
    } else if (kind === "kurtarma") { // helikopter: denizdeki kazazedeyi al, helipada indir
      var wp = waterPointNear(W, S, sx, sz, 300, 700) || { x: 750, z: -600, h: 0 }, pads = (W.helipads || []).slice().sort(function (a, b) { return hypot(a.x - wp.x, a.z - wp.z) - hypot(b.x - wp.x, b.z - wp.z); }), pad = pads[0];
      stages = [{ kind: "pickup", x: wp.x, z: wp.z, label: "Kazazedeyi al · alçal (< 10 m) ve bekle", r: 16, maxY: 10, maxSpeed: 4 }, { kind: "drop", x: pad.x, z: pad.z, label: "Hastane helipadine indir · " + pad.name, r: 12, land: true }];
      broken = addVehicle(S, C.params("jetski"), wp.x, wp.z, r() * 6.28, { model: C.model("jetski"), broken: true, hazard: true, stranded: true }); broken.damage = 60; straight = true;
    } else if (kind === "cekici") {
      var bp = randomRoadPoint(W, r, sx, sz, 250, 650, { shoulder: true });
      var depot = W.places.find(function (p) { return p.id === "cekici"; });
      stages = [{ kind: "pickup", x: bp.x, z: bp.z, h: bp.h, label: "Arızalı aracı al · " + bp.name }, { kind: "drop", x: depot.spawn.x, z: depot.spawn.z, label: "Çekici Deposu'na getir" }];
      if (opts && opts.brokenModel) { broken = addVehicle(S, opts.brokenModel.params, bp.x, bp.z, bp.h, { model: opts.brokenModel, broken: true, hazard: true }); broken.damage = 55; broken.damageFront = 70; }
    } else {
      var a = randomRoadPoint(W, r, sx, sz, 120, 420, { shoulder: true }), b = randomRoadPoint(W, r, a.x, a.z, 300, 800, { shoulder: true });
      stages = [{ kind: "pickup", x: a.x, z: a.z, label: (opts && opts.customer ? opts.customer : "Müşteri") + " · " + a.name }, { kind: "drop", x: b.x, z: b.z, label: "Varış · " + b.name }];
    }
    var len = 0, px = sx, pz = sz; stages.forEach(function (s) { len += straight ? hypot(s.x - px, s.z - pz) : route(W, px, pz, s.x, s.z).len; px = s.x; pz = s.z; });
    var appr = opts && opts.approach, target = (len / (kind === "kargo" ? 17 : kind === "kurtarma" ? 30 : 12.5) + stages.length * (straight ? 12 : 6)) * (appr === "hizli" ? 0.9 : appr === "ozenli" ? 1.15 : 1) * (kind === "cekici" ? 1.15 : 1);
    S.mission = { kind: kind, stages: stages, stage: 0, t: 0, stopT: 0, walls: 0, startDamage: pv ? pv.damage : 0, hb0: pv ? pv.hbTime : 0, off0: pv ? pv.offTime : 0, targetTime: Math.round(target), routeLen: Math.round(len), broken: broken ? broken.id : null, vehicleId: pv ? pv.id : null, session: opts && opts.session };
    return S.mission;
  }
  function updateMission(W, S, dt) {
    var M = S.mission; if (!M || M.done) return;
    var pv = playerVehicle(S); M.t += dt;
    S.ctx.events.forEach(function (ev) { if (pv && ev.car === pv.id && (ev.type === "wall" || ev.type === "crash") && ev.mag > 2.5) M.walls++; });
    if (!pv) { M.stopT = 0; return; }
    var st = M.stages[M.stage], d = hypot(st.x - pv.x, st.z - pv.z), gy = groundAt(W, pv.x, pv.z);
    var okY = (st.maxY === undefined || (pv.y || 0) - gy < st.maxY) && (!st.land || (pv.y || 0) - gy < 0.6);
    if (d < (st.r || 10) && Math.abs(pv.speed) < (st.maxSpeed || 1.5) && okY) M.stopT += dt; else M.stopT = 0;
    if (M.stopT > 1.2) {
      M.stopT = 0;
      if (M.kind === "kurtarma" && st.kind === "pickup") { var sb = S.vehicles.find(function (v) { return v.id === M.broken; }); if (sb) removeVehicle(S, sb); M.broken = null; }
      if (M.kind === "cekici" && st.kind === "pickup") {
        var br = S.vehicles.find(function (v) { return v.id === M.broken; });
        if (br) { br.towedBy = pv.id; br.ghost = true; }
        pv.p = Object.assign({}, pv.p, { accel: pv.baseP.accel * 0.62, topSpeed: pv.baseP.topSpeed * 0.78, brake: pv.baseP.brake * 0.82, turn: pv.baseP.turn * 0.86 });
      }
      S.ctx.events.push({ t: S.t, type: "missionStage", stage: M.stage, label: st.label, kind: st.kind });
      M.stage++;
      if (M.stage >= M.stages.length) {
        M.done = true; pv.p = Object.assign({}, pv.baseP);
        if (M.broken) { var b2 = S.vehicles.find(function (v) { return v.id === M.broken; }); if (b2) removeVehicle(S, b2); }
        S.ctx.events.push({ t: S.t, type: "missionDone", kind: M.kind, time: M.t, walls: M.walls, hbTime: pv.hbTime - M.hb0, offTime: pv.offTime - M.off0, damage: Math.max(0, pv.damage - M.startDamage), targetTime: M.targetTime, session: M.session });
        S.mission = null;
      }
    }
  }
  function abortMission(S) { var M = S.mission; if (!M) return; if (M.broken) { var b = S.vehicles.find(function (v) { return v.id === M.broken; }); if (b) removeVehicle(S, b); } var pv = S.vehicles.find(function (v) { return v.id === M.vehicleId; }); if (pv) pv.p = Object.assign({}, pv.baseP); S.mission = null; }

  // ---------- Ana adım ----------
  function stepSession(W, S, input, dt, pool) {
    input = input || {};
    S.t += dt; S.ctx.t = S.t; S.ctx.events = [];
    var pl = S.player, pv = playerVehicle(S);
    if (pl.mode === "foot" && !pl.interior) moveFoot(W, S, input, dt);
    if (pl.atkT > 0) pl.atkT -= dt; if (pl.swingT > 0) pl.swingT -= dt; if (pl.hurtT > 0) pl.hurtT -= dt;
    if ((input.attack || (input.fire && (WEAPONS[pl.weapon] || {}).auto)) && !pl.interior && pl.hp > 0) playerAttack(W, S);
    if (pl.shootT > 0) pl.shootT -= dt; if (pl.aimT > 0) pl.aimT -= dt;
    if (!pl.interior) updateGangs(W, S, dt);
    if (input.useCar && !pl.interior && !(pv && pv.wrecked && (pv.y || 0) > groundAt(W, pv.x, pv.z) + 1)) { if (pv) exitVehicle(W, S); else { var v0 = nearestEnterable(S, pl.x, pl.z, 3.5); if (v0) enterVehicle(S, v0); else { var tv = nearestCarjack(S, pl.x, pl.z); if (tv) carjack(W, S, tv); } } }
    pv = playerVehicle(S);
    var frozen = S.race && S.race.countdown > 0;
    for (var i = 0; i < S.vehicles.length; i++) {
      var v = S.vehicles[i], inp = null;
      if (v.towedBy || v.remote) continue; // uzak oyuncu: konumu ağdan gelir
      if (v === pv) inp = frozen ? { brake: 1 } : input.drive || {};
      else if (v.ai && v.ai.type === "traffic") inp = trafficInput(W, S, v);
      else if (v.ai && v.ai.type === "patrol") inp = trafficInput(W, S, v);
      else if (v.ai && v.ai.type === "police") inp = v.copsOut ? { brake: 1, handbrake: true } : policeInput(W, S, v);
      else if (v.ai && v.ai.type === "policeHeli") inp = policeHeliInput(W, S, v, dt);
      else if (v.ai && v.ai.type === "policeBoat") inp = policeBoatInput(W, S, v);
      else if (v.ai && v.ai.type === "roadblock") inp = { brake: 1, handbrake: true };
      else if (v.ai && v.ai.type === "racer") inp = frozen ? { brake: 1 } : pathInput(v, S.race ? S.race.path : { pts: [{ x: v.x, z: v.z, curv: 0 }], step: 2.5, closed: false }, { aggr: v.ai.aggr });
      else if (v.ai && v.ai.type === "despawn") inp = C.isAir(v) ? { nitro: true, throttle: 1 } : { brake: 0.5 };
      else inp = { brake: 1, handbrake: Math.abs(v.speed) < 3 };
      stepVehicle(W, v, inp, dt, S.ctx);
    }
    // çekilen araç: çekicinin arkasında
    S.vehicles.forEach(function (v) {
      if (!v.towedBy) return; var t = S.vehicles.find(function (o) { return o.id === v.towedBy; }); if (!t) { v.towedBy = null; v.ghost = false; return; }
      var dd = angDiff(v.heading, t.heading); v.heading += dd * Math.min(1, dt * 2.5);
      var back = t.p.length / 2 + v.p.length / 2 + 1.2; v.x = t.x - Math.cos(v.heading) * back; v.z = t.z - Math.sin(v.heading) * back; v.speed = t.speed; v.vx = t.vx; v.vz = t.vz;
    });
    collideVehicles(S.vehicles, S.ctx);
    // AI'ların kaybolması
    for (var k = S.vehicles.length - 1; k >= 0; k--) { var q = S.vehicles[k]; if (q.ai && q.ai.type === "despawn") { var pd = hypot(q.x - (pv ? pv.x : pl.x), q.z - (pv ? pv.z : pl.z)); q.ai.t = (q.ai.t || 0) + dt; if (pd > (C.isAir(q) ? 300 : 120) || q.ai.t > 25) S.vehicles.splice(k, 1); } }
    manageTraffic(W, S, pool);
    managePeds(W, S, dt);
    updateWanted(W, S, dt);
    if (!pl.interior) updatePickups(W, S, dt);
    updateRace(W, S, dt);
    updateMission(W, S, dt);
    for (var e = 0; e < S.ctx.events.length; e++) S.events.push(S.ctx.events[e]);
    if (S.events.length > 300) S.events.splice(0, S.events.length - 300);
    return S.ctx.events;
  }

  // ---------- Sokak yarışı ödülü (oyun durumuna yazar) ----------
  function streetRaceReward(def, place) { return place === 1 ? def.prize : place === 2 ? Math.round(def.prize * 0.45 / 50) * 50 : place === 3 ? Math.round(def.prize * 0.2 / 50) * 50 : 0; }
  function applyStreetRace(state, E, def, res, vin) {
    var money = streetRaceReward(def, res.place), rep = res.place === 1 ? 12 : res.place === 2 ? 6 : res.place === 3 ? 3 : 1;
    state.streetRaces = state.streetRaces || {}; var rec = state.streetRaces[def.id] || { best: null, wins: 0, runs: 0 };
    var newBest = res.time != null && (rec.best == null || res.time < rec.best); if (newBest) rec.best = res.time;
    rec.runs++; if (res.place === 1) rec.wins++; state.streetRaces[def.id] = rec;
    state.balance += money; state.stats.moneyEarned += money; state.reputation += rep;
    state.raceStats = state.raceStats || { races: 0, wins: 0, podiums: 0, bestTimes: {} }; state.raceStats.races++; if (res.place === 1) { state.raceStats.wins++; state.stats.racesWon++; } if (res.place <= 3) state.raceStats.podiums++;
    var w = E.ws(state); w.events++; if (res.place === 1) w.won++;
    var loss = null, inst = vin ? E.findCar(state, vin) : null;
    if (inst) { loss = E.applyCrashDamage(inst, res.damage || 0, 1); inst.mileageKm += Math.round((def.path.len * (def.laps || 1)) / 1000) || 1; inst.history.push({ week: state.week, event: "Sokak yarışı · " + def.name + " · " + res.place + ". sıra" }); }
    state.log.unshift({ week: state.week, text: "Sokak yarışı · " + def.name + ": " + res.place + ". sıra" + (money ? " (+" + E.fmt(money) + ")" : "") });
    return { money: money, rep: rep, newBest: newBest, best: rec.best, loss: loss };
  }

  return { gangAt: gangAt, spawnStoryPed: spawnStoryPed, los: los, fireGun: fireGun, WEAPONS: WEAPONS, hurtPlayer: hurtPlayer, playerAttack: playerAttack, scarePeds: scarePeds, HALF: HALF, RING: RING, SEA_X: SEA_X, LAND: LAND, ISLAND: ISLAND, BRIDGE: BRIDGE, Craft: C, isWaterAt: isWaterAt, groundAt: groundAt, spawnCraft: spawnCraft, rentCraft: rentCraft, playerInfo: playerInfo, policeUnits: policeUnits, waterPointNear: waterPointNear, SURF: SURF, SPEED: SPEED, rng: rng, buildCity: buildCity, nearestEdge: nearestEdge, surfaceAt: surfaceAt, areaAt: areaAt, route: route, resample: resample,
           makeVehicle: makeVehicle, stepVehicle: stepVehicle, collideVehicles: collideVehicles, createSession: createSession, addVehicle: addVehicle, removeVehicle: removeVehicle, playerVehicle: playerVehicle,
           stepSession: stepSession, nearestEnterable: nearestEnterable, nearestPlace: nearestPlace, enterVehicle: enterVehicle, exitVehicle: exitVehicle, addHeat: addHeat,
           startStreetRace: startStreetRace, racePosition: racePosition, cleanupRace: cleanupRace, makeMission: makeMission, abortMission: abortMission, streetRaceReward: streetRaceReward, applyStreetRace: applyStreetRace,
           loopPoint: loopPoint, signalState: signalState, nearestCarjack: nearestCarjack, carjack: carjack, heatToStars: heatToStars, laneOf: laneOf, segDist: segDist };
});
