/* Velocity Vault — bina içleri: market, kafe, giyim mağazası, banka. Her biri ayrı küçük bir 3B sahne:
   oda, raflar/masalar/tezgâh, çalışanlar ve müşteriler (VVPeople), çarpışma kutuları, etkileşim noktaları.
   Şehir sahnesinin çizicisini paylaşır; içerideyken şehir simülasyonu bekler. */
(function (root) {
  "use strict";
  var T = root.THREE;
  function rng(seed) { var a = (seed >>> 0) || 1; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  var texCache = {};
  function ctex(key, w, h, draw, rep) {
    if (texCache[key]) return texCache[key];
    var c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h);
    var t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; if (rep) t.repeat.set(rep[0], rep[1]);
    texCache[key] = t; return t;
  }
  function tiles(key, a, b, n) { return ctex(key, 128, 128, function (ctx, w, h) { var s = w / n; for (var i = 0; i < n; i++) for (var j = 0; j < n; j++) { ctx.fillStyle = (i + j) % 2 ? a : b; ctx.fillRect(i * s, j * s, s, s); } ctx.strokeStyle = "rgba(0,0,0,.12)"; ctx.lineWidth = 2; for (var k = 0; k <= n; k++) { ctx.beginPath(); ctx.moveTo(k * s, 0); ctx.lineTo(k * s, h); ctx.moveTo(0, k * s); ctx.lineTo(w, k * s); ctx.stroke(); } }); }
  function M(color, rough, metal, extra) { return new T.MeshStandardMaterial(Object.assign({ color: color, roughness: rough == null ? 0.7 : rough, metalness: metal || 0 }, extra || {})); }
  var PRODUCT = ["#c8102e", "#f2c230", "#1d4ed8", "#2bb5a0", "#ff8c00", "#f4f4f2", "#6a0dad", "#0b5d3b", "#ff3d6e", "#8c5a34"];

  // ---- oda kabuğu ----
  function Room(type, opts) {
    this.type = type; this.opts = opts; this.scene = new T.Scene(); this.colliders = []; this.points = []; this.npcs = []; this.time = 0;
    this.camera = new T.PerspectiveCamera(70, 16 / 9, 0.05, 120); this.scene.add(this.camera);
    this.r = rng((opts.seed || 1) * 977 + type.length);
    var S = { market: [15, 11], kafe: [13, 10], giyim: [13, 10], banka: [17, 13] }[type] || [12, 10]; this.W = S[0]; this.D = S[1]; this.H = 3.4;
    this.build();
    this.player = { x: 0, z: this.D / 2 - 1.4, yaw: -Math.PI / 2, pitch: -0.05, vx: 0, vz: 0 };
    this.camPos = new T.Vector3(); this.camInit = false;
  }
  Room.prototype.box = function (w, h, d, mat, x, y, z, col, ry) {
    var m = new T.Mesh(new T.BoxGeometry(w, h, d), mat); m.position.set(x, y + h / 2, z); if (ry) m.rotation.y = ry; m.castShadow = false; m.receiveShadow = true; this.scene.add(m);
    if (col) this.colliders.push({ x: x, z: z, hx: (ry ? d : w) / 2, hz: (ry ? w : d) / 2 }); return m;
  };
  Room.prototype.person = function (look, x, z, face, mode) {
    if (!root.VVPeople) return null;
    var c = new root.VVPeople.Character(root.VVPeople.randomLook(this.r() * 1e6 | 0, look || {})); c.root.position.set(x, 0, z); c.root.rotation.y = face || 0; this.scene.add(c.root);
    var n = { c: c, mode: mode || "idle", x: x, z: z, face: face || 0 }; this.npcs.push(n); return n;
  };
  Room.prototype.point = function (kind, x, z, r, label, extra) { this.points.push(Object.assign({ kind: kind, x: x, z: z, r: r || 1.4, label: label }, extra || {})); };
  Room.prototype.shell = function (floorTex, wallColor, accent) {
    var W = this.W, D = this.D, H = this.H, sc = this.scene;
    var floor = new T.Mesh(new T.PlaneGeometry(W, D), new T.MeshStandardMaterial({ map: floorTex, roughness: 0.35, metalness: 0.1 })); floor.material.map.repeat.set(W / 2, D / 2); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; sc.add(floor);
    var ceil = new T.Mesh(new T.PlaneGeometry(W, D), M("#e9e6df", 0.9)); ceil.rotation.x = Math.PI / 2; ceil.position.y = H; sc.add(ceil);
    var wallM = M(wallColor, 0.9);
    [[0, -D / 2, 0, W], [-W / 2, 0, Math.PI / 2, D], [W / 2, 0, -Math.PI / 2, D]].forEach(function (q) { var w = new T.Mesh(new T.PlaneGeometry(q[3], H), wallM); w.position.set(q[0], H / 2, q[1]); w.rotation.y = q[2]; sc.add(w); });
    // ön cephe: cam vitrin + kapı (dışarısı aydınlık)
    var front = new T.Group(); front.position.z = D / 2; sc.add(front);
    var frameM = M("#2a2d33", 0.5, 0.5);
    var glass = new T.Mesh(new T.PlaneGeometry(W, H - 0.6), new T.MeshBasicMaterial({ color: 0xcfe3f2 })); glass.position.set(0, (H - 0.6) / 2 + 0.6, 0.02); glass.rotation.y = Math.PI; front.add(glass); this.windowMat = glass.material;
    var low = new T.Mesh(new T.PlaneGeometry(W, 0.6), M(accent || "#5c6670", 0.6)); low.position.set(0, 0.3, 0); low.rotation.y = Math.PI; front.add(low);
    for (var k = -W / 2; k <= W / 2 + 0.01; k += 2.5) { var mul = new T.Mesh(new T.BoxGeometry(0.1, H, 0.12), frameM); mul.position.set(k, H / 2, 0); front.add(mul); }
    var door = new T.Mesh(new T.BoxGeometry(1.8, 2.5, 0.06), new T.MeshStandardMaterial({ color: 0x9fc4e0, transparent: true, opacity: 0.55, roughness: 0.05, metalness: 0.4 })); door.position.set(0, 1.25, -0.05); front.add(door);
    var mat = new T.Mesh(new T.PlaneGeometry(2.2, 1.2), M("#3a3d44", 0.95)); mat.rotation.x = -Math.PI / 2; mat.position.set(0, 0.01, D / 2 - 0.8); sc.add(mat);
    // ışıklar
    sc.add(new T.HemisphereLight(0xfffaf0, 0x8a7f72, 0.75));
    var dl = new T.DirectionalLight(0xfff4e3, 0.35); dl.position.set(3, 8, 6); sc.add(dl);
    var self = this; [-1, 1].forEach(function (s) { var pl = new T.PointLight(0xfff1d8, 0.55, 14); pl.position.set(s * W * 0.25, H - 0.4, 0); sc.add(pl); });
    for (var lx = -W / 2 + 2; lx < W / 2 - 1; lx += 3.2) for (var lz = -D / 2 + 2; lz < D / 2 - 1; lz += 3.2) { var pan = new T.Mesh(new T.BoxGeometry(1.2, 0.05, 0.5), new T.MeshBasicMaterial({ color: 0xfffbf2 })); pan.position.set(lx, H - 0.03, lz); sc.add(pan); }
    this.scene.background = new T.Color(0x1a1c20);
  };
  // ---- şablonlar ----
  Room.prototype.build = function () {
    var t = this.type, W = this.W, D = this.D, self = this, r = this.r;
    if (t === "market") {
      this.shell(tiles("mk", "#e9e6df", "#d6d2c8", 4), "#f1eee6", "#2bb5a0");
      var shelfM = M("#e8e4dc", 0.6), metal = M("#9aa3ad", 0.4, 0.6);
      var prods = [];
      [-4.6, -1.6, 1.4].forEach(function (x) {
        self.box(0.95, 1.7, 5.4, shelfM, x, 0, -1.2, true);
        for (var lv = 0; lv < 4; lv++) for (var k = 0; k < 13; k++) for (var sd = -1; sd <= 1; sd += 2) prods.push({ x: x + sd * 0.5, y: 0.28 + lv * 0.4, z: -3.7 + k * 0.4 + (r() - 0.5) * 0.05, c: PRODUCT[(k * 7 + lv * 3 + (x | 0)) % PRODUCT.length], h: 0.18 + r() * 0.12 });
      });
      var pg = new T.BoxGeometry(0.16, 1, 0.3), pm = new T.InstancedMesh(pg, M("#ffffff", 0.5), prods.length), d = new T.Object3D(), col = new T.Color();
      prods.forEach(function (p, i) { d.position.set(p.x, p.y + p.h / 2, p.z); d.scale.set(1, p.h, 1); d.updateMatrix(); pm.setMatrixAt(i, d.matrix); pm.setColorAt(i, col.set(p.c)); }); this.scene.add(pm);
      // buzdolapları
      for (var f = 0; f < 5; f++) { var fx = -W / 2 + 1.6 + f * 1.5; this.box(1.4, 2.2, 0.8, metal, fx, 0, -D / 2 + 0.45, true); var gl = new T.Mesh(new T.PlaneGeometry(1.2, 1.9), new T.MeshBasicMaterial({ color: f % 2 ? 0xbfe6ff : 0xd8f0ff })); gl.position.set(fx, 1.15, -D / 2 + 0.86); this.scene.add(gl);
        for (var b = 0; b < 4; b++) for (var bb = 0; bb < 4; bb++) { var bt = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 0.28, 6), M(PRODUCT[(f + b + bb) % PRODUCT.length], 0.3)); bt.position.set(fx - 0.45 + bb * 0.3, 0.45 + b * 0.45, -D / 2 + 0.78); this.scene.add(bt); } }
      // kasa
      this.counter(W / 2 - 1.6, 1.8, 2.8, true);
      this.cashier = this.person({ jacket: "#2bb5a0", sleeves: true, style: "cap", capColor: "#2bb5a0" }, W / 2 - 0.7, 1.8, -Math.PI / 2, "cashier");
      this.point("shop", W / 2 - 2.8, 1.8, 1.5, "E · Alışveriş", { rob: { need: 4, cash: [300, 900], stars: 2, label: "Kasayı soy" } });
      this.person({}, -3.1, -2, 0, "walk").path = [[-3.1, -3.4], [-3.1, 2.4], [0, 2.4], [0, -3.4]];
      this.person({}, 3.2, 0, Math.PI, "browse");
      this.sign("MARKET", "#2bb5a0");
    } else if (t === "kafe") {
      this.shell(tiles("kf", "#8c6a4a", "#7a5a3d", 2), "#efe4d2", "#8c5a34");
      var wood = M("#8a5a34", 0.7), dark = M("#2a2d33", 0.5, 0.4), chrome = M("#c9ccd1", 0.2, 0.9);
      this.box(6, 1.05, 0.9, wood, 0, 0, -D / 2 + 1.6, true); this.box(6.2, 0.06, 1.1, M("#e9e6df", 0.3), 0, 1.05, -D / 2 + 1.6);
      this.box(0.9, 0.6, 0.6, chrome, -1.8, 1.11, -D / 2 + 1.5); this.box(0.5, 0.35, 0.4, dark, 1.4, 1.11, -D / 2 + 1.5);
      var cake = new T.Mesh(new T.CylinderGeometry(0.18, 0.18, 0.14, 12), M("#f2c230", 0.6)); cake.position.set(0.3, 1.2, -D / 2 + 1.5); this.scene.add(cake);
      var menu = new T.Mesh(new T.PlaneGeometry(4, 1.3), new T.MeshBasicMaterial({ map: ctex("menu", 512, 160, function (ctx, w, h) { ctx.fillStyle = "#1b1d22"; ctx.fillRect(0, 0, w, h); ctx.fillStyle = "#f2c230"; ctx.font = "700 40px sans-serif"; ctx.fillText("MENÜ", 20, 50); ctx.fillStyle = "#f4f4f2"; ctx.font = "26px sans-serif"; ctx.fillText("Türk kahvesi · Latte · Çay · Simit · Tost · Kek", 20, 100); ctx.fillText("Taze demlenmiş, her gün", 20, 140); }) }));
      menu.position.set(0, 2.5, -D / 2 + 0.02); this.scene.add(menu);
      this.barista = this.person({ jacket: "#1b1d22", sleeves: true, style: "bun" }, 0, -D / 2 + 0.7, 0, "cashier"); this.cashier = this.barista;
      var tables = [[-3.6, 0.3], [0, 0.6], [3.6, 0.3], [-3.6, 2.8], [3.6, 2.8]];
      tables.forEach(function (q, i) {
        var top = new T.Mesh(new T.CylinderGeometry(0.55, 0.55, 0.05, 18), M("#e9e6df", 0.4)); top.position.set(q[0], 0.75, q[1]); self.scene.add(top);
        var leg = new T.Mesh(new T.CylinderGeometry(0.05, 0.25, 0.75, 10), dark); leg.position.set(q[0], 0.37, q[1]); self.scene.add(leg); self.colliders.push({ x: q[0], z: q[1], hx: 0.55, hz: 0.55 });
        [-1, 1].forEach(function (s) { self.box(0.42, 0.45, 0.42, wood, q[0] + s * 0.85, 0, q[1]); self.box(0.42, 0.5, 0.06, wood, q[0] + s * 1.04, 0.45, q[1], false, Math.PI / 2); });
        var cup = new T.Mesh(new T.CylinderGeometry(0.05, 0.04, 0.09, 8), M("#f4f4f2", 0.3)); cup.position.set(q[0] + 0.2, 0.82, q[1]); self.scene.add(cup);
        if (i % 2 === 0) { var n = self.person({}, q[0] - 0.85, q[1], Math.PI / 2, "sit"); }
      });
      this.point("order", 0, -D / 2 + 2.6, 1.6, "E · Sipariş ver", { rob: { need: 4, cash: [200, 600], stars: 2, label: "Kasayı soy" } });
      this.sign("KAFE", "#8c5a34");
    } else if (t === "giyim") {
      this.shell(tiles("gy", "#d8d2c8", "#cfc8bc", 1), "#f4f0ea", "#b46cff");
      var bar = M("#c9ccd1", 0.25, 0.9), wood2 = M("#c9a66b", 0.6);
      [[-3.5, -1.5], [-3.5, 1.2], [0.4, -1.5], [0.4, 1.2]].forEach(function (q, i) {
        self.box(2.6, 0.04, 0.04, bar, q[0], 1.55, q[1], false); self.box(0.04, 1.55, 0.04, bar, q[0] - 1.3, 0, q[1]); self.box(0.04, 1.55, 0.04, bar, q[0] + 1.3, 0, q[1]);
        self.colliders.push({ x: q[0], z: q[1], hx: 1.35, hz: 0.35 });
        for (var k = 0; k < 9; k++) { var sh = new T.Mesh(new T.BoxGeometry(0.06, 0.75, 0.48), M(PRODUCT[(k + i * 3) % PRODUCT.length], 0.9)); sh.position.set(q[0] - 1.1 + k * 0.27, 1.13, q[1]); self.scene.add(sh); }
      });
      for (var s2 = 0; s2 < 4; s2++) { self.box(0.6, 0.05, 2.2, wood2, -W / 2 + 0.4, 0.5 + s2 * 0.5, -2.5, false); for (var c2 = 0; c2 < 5; c2++) { var fo = new T.Mesh(new T.BoxGeometry(0.35, 0.12, 0.3), M(PRODUCT[(c2 + s2 * 2) % PRODUCT.length], 0.9)); fo.position.set(-W / 2 + 0.4, 0.6 + s2 * 0.5, -3.4 + c2 * 0.45); self.scene.add(fo); } }
      self.colliders.push({ x: -W / 2 + 0.4, z: -2.5, hx: 0.35, hz: 1.15 });
      // ayna + deneme kabini
      var mirror = new T.Mesh(new T.PlaneGeometry(1.6, 2.4), new T.MeshStandardMaterial({ color: 0xdde6ee, metalness: 0.9, roughness: 0.08, envMapIntensity: 1.4, emissive: 0x2a3440, emissiveIntensity: 0.4 })); mirror.position.set(W / 2 - 0.03, 1.3, -1.6); mirror.rotation.y = -Math.PI / 2; this.scene.add(mirror);
      this.box(0.08, 2.4, 1.8, M("#b46cff", 0.6), W / 2 - 2.0, 0, -D / 2 + 1.2, true); this.box(1.9, 2.4, 0.08, M("#b46cff", 0.6), W / 2 - 1.0, 0, -D / 2 + 0.3, true);
      this.point("mirror", W / 2 - 1.3, -1.6, 1.4, "E · Kıyafet dene");
      ["#ff3d6e", "#1d4ed8"].forEach(function (cc, i) { var mq = self.person({ jacket: cc, sleeves: true, skin: "#d8d2c8", style: "bald", height: 1.02 }, -1.6 + i * 3.6, -D / 2 + 1.0, 0, "mannequin"); });
      this.counter(-W / 2 + 2.2, D / 2 - 2.4, 2.4, false);
      this.cashier = this.person({ jacket: "#b46cff", sleeves: true, style: "long" }, -W / 2 + 1.1, D / 2 - 2.4, Math.PI / 2, "cashier");
      this.point("till", -W / 2 + 3.4, D / 2 - 2.4, 1.3, "Kasa", { rob: { need: 4, cash: [250, 700], stars: 2, label: "Kasayı soy" } });
      this.person({}, 2.6, 0, Math.PI, "browse");
      this.sign("BUTİK", "#b46cff");
    } else if (t === "banka") {
      this.shell(ctex("marble", 256, 256, function (ctx, w, h) { ctx.fillStyle = "#e9e6df"; ctx.fillRect(0, 0, w, h); for (var i = 0; i < 40; i++) { ctx.strokeStyle = "rgba(120,110,100," + (0.1 + Math.random() * 0.2) + ")"; ctx.beginPath(); ctx.moveTo(Math.random() * w, 0); ctx.bezierCurveTo(Math.random() * w, h / 3, Math.random() * w, h / 2, Math.random() * w, h); ctx.stroke(); } ctx.strokeStyle = "rgba(0,0,0,.15)"; ctx.strokeRect(0, 0, w, h); }), "#e6dfd3", "#c9a66b");
      var wood3 = M("#5a3a24", 0.6), gold = M("#c9a66b", 0.3, 0.8), glassM = new T.MeshStandardMaterial({ color: 0xbfe0f2, transparent: true, opacity: 0.35, roughness: 0.05, metalness: 0.3 });
      this.box(11, 1.15, 1, wood3, 0, 0, -D / 2 + 3.2, true); this.box(11.2, 0.06, 1.2, gold, 0, 1.15, -D / 2 + 3.2);
      for (var g = -1; g <= 1; g++) { this.box(3.3, 1.1, 0.04, glassM, g * 3.6, 1.21, -D / 2 + 3.05); this.box(0.06, 1.1, 0.6, gold, g * 3.6 + 1.8, 1.21, -D / 2 + 3.2); }
      this.tellers = [-3.6, 0, 3.6].map(function (x, i) { return self.person({ jacket: "#1f2a44", sleeves: true, style: i === 1 ? "bun" : "short" }, x, -D / 2 + 2.2, 0, "cashier"); }); this.cashier = this.tellers[1];
      var vault = new T.Mesh(new T.CylinderGeometry(1.4, 1.4, 0.3, 36), M("#9aa3ad", 0.25, 0.9)); vault.rotation.x = Math.PI / 2; vault.position.set(4.5, 1.6, -D / 2 + 0.2); this.scene.add(vault);
      for (var sp = 0; sp < 4; sp++) { var spk = new T.Mesh(new T.BoxGeometry(1.6, 0.08, 0.08), gold); spk.position.set(4.5, 1.6, -D / 2 + 0.4); spk.rotation.z = sp * Math.PI / 4; this.scene.add(spk); }
      [[-5, 0.5], [-3, 0.5], [3, 0.5], [5, 0.5]].forEach(function (q) { var post = new T.Mesh(new T.CylinderGeometry(0.05, 0.12, 0.95, 10), gold); post.position.set(q[0], 0.47, q[1]); self.scene.add(post); });
      [[-4, 0.5], [4, 0.5]].forEach(function (q) { var rope = new T.Mesh(new T.CylinderGeometry(0.025, 0.025, 2, 6), M("#8c1c2b", 0.8)); rope.rotation.z = Math.PI / 2; rope.position.set(q[0], 0.85, q[1]); self.scene.add(rope); self.colliders.push({ x: q[0], z: q[1], hx: 1.05, hz: 0.12 }); });
      [[-W / 2 + 1, D / 2 - 1.5], [W / 2 - 1, D / 2 - 1.5]].forEach(function (q) { var pot = new T.Mesh(new T.CylinderGeometry(0.35, 0.28, 0.6, 12), M("#e9e6df", 0.5)); pot.position.set(q[0], 0.3, q[1]); self.scene.add(pot); var leaf = new T.Mesh(new T.IcosahedronGeometry(0.6, 0), M("#2f6b3a", 0.9)); leaf.position.set(q[0], 1.05, q[1]); self.scene.add(leaf); self.colliders.push({ x: q[0], z: q[1], hx: 0.4, hz: 0.4 }); });
      this.box(2.4, 0.45, 0.6, wood3, -5.6, 0, 3, true);
      this.point("bank", 0, -D / 2 + 4.4, 1.6, "E · Gişe (hesabın)", { rob: { need: 8, cash: [2500, 6000], stars: 3, label: "Bankayı soy" } });
      this.person({}, -1.5, 1.8, Math.PI, "idle"); this.person({}, 1.6, 2.3, -Math.PI / 2, "walk").path = [[1.6, 2.3], [-4, 2.3]];
      this.sign("BANKA", "#c9a66b");
    }
    this.point("exit", 0, this.D / 2 - 0.6, 1.3, "E · Dışarı çık");
    this.colliders.push({ x: 0, z: 0, hx: 0, hz: 0 }); // (yer tutucu)
  };
  Room.prototype.counter = function (x, z, len, alongZ) {
    var wood = M("#5c6670", 0.6), top = M("#e9e6df", 0.3);
    if (alongZ) { this.box(0.9, 1.0, len, wood, x, 0, z, true); this.box(1.05, 0.05, len + 0.1, top, x, 1.0, z); }
    else { this.box(len, 1.0, 0.9, wood, x, 0, z, true); this.box(len + 0.1, 0.05, 1.05, top, x, 1.0, z); }
    var reg = new T.Mesh(new T.BoxGeometry(0.45, 0.3, 0.4), M("#2a2d33", 0.4, 0.3)); reg.position.set(x, 1.2, z + (alongZ ? 0.5 : 0)); this.scene.add(reg);
    var scr = new T.Mesh(new T.PlaneGeometry(0.32, 0.2), new T.MeshBasicMaterial({ color: 0x2fe07a })); scr.position.set(x - (alongZ ? 0.23 : 0), 1.32, z + (alongZ ? 0.5 : 0.21)); scr.rotation.y = alongZ ? -Math.PI / 2 : 0; this.scene.add(scr);
  };
  Room.prototype.sign = function (text, color) {
    var tx = ctex("sg" + text + color, 512, 128, function (ctx, w, h) { ctx.fillStyle = color; ctx.fillRect(0, 0, w, h); ctx.fillStyle = "#fff"; ctx.font = "700 76px 'Barlow Condensed', Arial Narrow, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(text, w / 2, h / 2 + 4); });
    var s = new T.Mesh(new T.PlaneGeometry(3.2, 0.8), new T.MeshBasicMaterial({ map: tx })); s.position.set(-this.W / 2 + 0.03, 2.6, 1); s.rotation.y = Math.PI / 2; this.scene.add(s);
  };
  // ---- oyuncu ----
  Room.prototype.setPlayerLook = function (look) {
    if (!root.VVPeople) return; if (this.playerRig) this.scene.remove(this.playerRig.root);
    this.playerRig = new root.VVPeople.Character(look); this.scene.add(this.playerRig.root); this.playerFace = this.player.yaw;
  };
  Room.prototype.collide = function (p) {
    var rad = 0.3, W = this.W, D = this.D;
    p.x = clamp(p.x, -W / 2 + rad, W / 2 - rad); p.z = clamp(p.z, -D / 2 + rad, D / 2 - rad);
    this.colliders.forEach(function (c) { if (!c.hx) return; var cx = clamp(p.x, c.x - c.hx, c.x + c.hx), cz = clamp(p.z, c.z - c.hz, c.z + c.hz), dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz); if (d < rad) { if (d < 1e-6) { p.z = c.z + c.hz + rad; } else { p.x = cx + dx / d * rad; p.z = cz + dz / d * rad; } } });
  };
  Room.prototype.nearestPoint = function () {
    var p = this.player, best = null, bd = Infinity;
    this.points.forEach(function (q) { var d = Math.hypot(q.x - p.x, q.z - p.z); if (d < q.r && d < bd) { bd = d; best = q; } }); return best;
  };
  Room.prototype.step = function (dt, inp, footCam, look) {
    var p = this.player; this.time += dt;
    // hareket (dünyadakiyle aynı his)
    var sp = inp.run ? 5.6 * (this.speedBoost || 1) : 3.2, f = inp.fwd || 0, s = inp.side || 0, l = Math.hypot(f, s); if (l > 1) { f /= l; s /= l; }
    var cy = Math.cos(p.yaw), sy = Math.sin(p.yaw), tvx = (cy * f - sy * s) * sp, tvz = (sy * f + cy * s) * sp, k = 1 - Math.pow(0.001, dt * 2);
    if (this.frozen) { tvx = tvz = 0; }
    p.vx += (tvx - p.vx) * k; p.vz += (tvz - p.vz) * k; p.x += p.vx * dt; p.z += p.vz * dt; this.collide(p);
    // NPC'ler
    var self = this;
    this.npcs.forEach(function (n) {
      var c = n.c, speed = 0;
      if (n.mode === "walk" && n.path) { n.pi = n.pi || 0; var tgt = n.path[n.pi], dx = tgt[0] - n.x, dz = tgt[1] - n.z, d = Math.hypot(dx, dz); if (d < 0.2) n.pi = (n.pi + 1) % n.path.length; else { n.x += dx / d * 1.1 * dt; n.z += dz / d * 1.1 * dt; n.face = Math.atan2(dx, dz); speed = 1.1; } }
      if (n.mode === "browse") n.face += Math.sin(self.time * 0.4 + n.x) * dt * 0.3;
      c.root.position.set(n.x, 0, n.z); c.root.rotation.y = n.face;
      c.animate(dt, speed, { sit: n.mode === "sit", handsUp: (n.mode === "cashier" && self.scared > 0) || n.mode === "mannequin" && false, still: n.mode === "mannequin" });
    });
    if (this.scared > 0) this.scared -= dt;
    // oyuncu karakteri
    if (this.playerRig) {
      var spd = Math.hypot(p.vx, p.vz), r = this.playerRig;
      if (spd > 0.4) { var want = Math.atan2(p.vz, p.vx), dd = want - this.playerFace; while (dd > Math.PI) dd -= Math.PI * 2; while (dd < -Math.PI) dd += Math.PI * 2; this.playerFace += dd * Math.min(1, dt * 10); }
      r.root.position.set(p.x, 0, p.z); r.root.rotation.y = -this.playerFace + Math.PI / 2; r.root.visible = footCam > 0; r.animate(dt, spd, {});
    }
    // kamera (ayna önünde vitrin modu: karşıdan bakar)
    if (this.showcase) {
      if (this.playerRig) { this.playerRig.root.visible = true; this.playerFace = this.player.yaw; }
      var fx2 = Math.cos(this.playerFace), fz2 = Math.sin(this.playerFace), cx2 = clamp(p.x + fx2 * 2.6 - fz2 * 0.6, -this.W / 2 + 0.3, this.W / 2 - 0.3), cz2 = clamp(p.z + fz2 * 2.6 + fx2 * 0.6, -this.D / 2 + 0.3, this.D / 2 - 0.3);
      this.camera.position.set(cx2, 1.45, cz2); this.camera.lookAt(p.x, 1.05, p.z); return;
    }
    var cam = this.camera, cp = Math.cos(p.pitch), dx2 = Math.cos(p.yaw) * cp, dz2 = Math.sin(p.yaw) * cp, dy2 = Math.sin(p.pitch), eye = 1.62;
    if (footCam > 0) {
      var dist = footCam === 2 ? 4.2 : 2.4, side = footCam === 2 ? 0 : 0.5, rx = -Math.sin(p.yaw), rz = Math.cos(p.yaw);
      var tx = p.x + rx * side - dx2 * dist, tz = p.z + rz * side - dz2 * dist, ty = eye - dy2 * dist + (footCam === 2 ? 0.7 : 0.2);
      tx = clamp(tx, -this.W / 2 + 0.25, this.W / 2 - 0.25); tz = clamp(tz, -this.D / 2 + 0.25, this.D / 2 - 0.25); ty = clamp(ty, 0.4, this.H - 0.2);
      var tp = new T.Vector3(tx, ty, tz); if (!this.camInit) { this.camPos.copy(tp); this.camInit = true; } else this.camPos.lerp(tp, 1 - Math.pow(0.0005, dt));
      cam.position.copy(this.camPos); cam.lookAt(p.x + rx * side + dx2 * 6, eye + dy2 * 6, p.z + rz * side + dz2 * 6);
    } else { this.camInit = false; cam.position.set(p.x, eye, p.z); cam.lookAt(p.x + dx2, eye + dy2, p.z + dz2); }
  };
  Room.prototype.setDay = function (night) { if (this.windowMat) this.windowMat.color.setHex(night > 0.5 ? 0x1a2236 : 0xcfe3f2); };
  Room.prototype.scare = function (sec) { this.scared = sec || 6; };
  Room.prototype.resize = function (aspect) { this.camera.aspect = aspect; this.camera.updateProjectionMatrix(); };
  Room.prototype.dispose = function () {
    this.scene.traverse(function (o) { if (o.geometry && !o.geometry.parameters) o.geometry.dispose(); });
  };
  root.VVInteriors = { Room: Room, TYPES: ["market", "kafe", "giyim", "banka"] };
})(typeof self !== "undefined" ? self : this);
