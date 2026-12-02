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
    var S = { market: [15, 11], kafe: [13, 10], giyim: [13, 10], banka: [17, 13], isyeri: [19, 14], karakol: [20, 15], silahci: [16, 12], berber: [14, 10] }[type] || [12, 10]; this.W = S[0]; this.D = S[1]; this.H = 3.4;
    if (type === "ev") { var HT = HOME_TIERS[opts.home] || HOME_TIERS.daire; this.W = HT.W; this.D = HT.D; this.H = HT.H; }
    this.build();
    this.player = { x: 0, z: this.D / 2 - 1.4, yaw: -Math.PI / 2, pitch: -0.05, vx: 0, vz: 0 };
    if (type === "karakol" && opts.jailed) { this.player.x = -this.W / 2 + 3.2; this.player.z = -this.D / 2 + 2.6; this.player.yaw = Math.PI / 2; }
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
    else if (t === "karakol") this.buildStation(!!this.opts.jailed);
    else if (t === "silahci") this.buildGunShop();
    else if (t === "berber") this.buildBarber();
    else if (t === "ev") this.buildHome(this.opts.home || "daire", !!this.opts.owned, this.opts.name);
    else if (t === "isyeri") this.buildWork(this.opts.career || "tamir", this.opts.employer || "ATÖLYE", this.opts.color || "#ffc43c");
    this.point("exit", 0, this.D / 2 - 0.6, 1.3, "E · Dışarı çık");
    this.colliders.push({ x: 0, z: 0, hx: 0, hz: 0 }); // (yer tutucu)
  };

  // ---- iş yeri: atölye + müdür ofisi + iş panosu ----
  Room.prototype.mockCar = function (x, z, color, ry, lift) {
    var g = new T.Group(), body = M(color, 0.35, 0.4), dark = M("#15161a", 0.8), glassM = M("#1d2a36", 0.1, 0.6);
    var b = new T.Mesh(new T.BoxGeometry(4.2, 0.7, 1.8), body); b.position.y = 0.65; g.add(b);
    var c = new T.Mesh(new T.BoxGeometry(2.2, 0.55, 1.6), glassM); c.position.set(-0.2, 1.25, 0); g.add(c);
    [[1.35, 0.85], [1.35, -0.85], [-1.35, 0.85], [-1.35, -0.85]].forEach(function (q) { var w = new T.Mesh(new T.CylinderGeometry(0.36, 0.36, 0.26, 16), dark); w.rotation.x = Math.PI / 2; w.position.set(q[0], 0.36, q[1]); g.add(w); });
    g.position.set(x, lift || 0, z); g.rotation.y = ry || 0; this.scene.add(g);
    this.colliders.push({ x: x, z: z, hx: (ry ? 1 : 2.2), hz: (ry ? 2.2 : 1) }); return g;
  };
  Room.prototype.tireStack = function (x, z, n) {
    var tm = M("#18191c", 0.85), rim = M("#9aa3ad", 0.3, 0.8);
    for (var i = 0; i < n; i++) { var t = new T.Mesh(new T.TorusGeometry(0.3, 0.12, 8, 18), tm); t.rotation.x = Math.PI / 2; t.position.set(x, 0.12 + i * 0.24, z); this.scene.add(t); if (i === n - 1) { var r = new T.Mesh(new T.CylinderGeometry(0.2, 0.2, 0.05, 12), rim); r.position.set(x, 0.14 + i * 0.24, z); this.scene.add(r); } }
    this.colliders.push({ x: x, z: z, hx: 0.45, hz: 0.45 });
  };
  Room.prototype.buildWork = function (career, employer, color) {
    var W = this.W, D = this.D, H = this.H, self = this, r = this.r;
    this.shell(ctex("conc", 256, 256, function (ctx, w, h) { ctx.fillStyle = "#5d6166"; ctx.fillRect(0, 0, w, h); for (var i = 0; i < 900; i++) { ctx.fillStyle = "rgba(" + (Math.random() < 0.5 ? "0,0,0" : "255,255,255") + "," + Math.random() * 0.06 + ")"; ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2); } ctx.strokeStyle = "rgba(0,0,0,.18)"; ctx.lineWidth = 3; ctx.strokeRect(0, 0, w, h); }), "#8f959c", color);
    this.scene.children.forEach(function (o) { if (o.isHemisphereLight) o.intensity = 0.55; });
    var steel = M("#9aa3ad", 0.35, 0.7), dark = M("#2a2d33", 0.5, 0.4), yel = M("#f2c230", 0.5), red = M("#c8102e", 0.5), wood = M("#7a5a3d", 0.6);
    // sarı zemin çizgileri (iş alanı)
    [-4.2, 1.2].forEach(function (x) { var l = new T.Mesh(new T.PlaneGeometry(4.6, 6.6), new T.MeshBasicMaterial({ color: 0xf2c230, transparent: true, opacity: 0.14 })); l.rotation.x = -Math.PI / 2; l.position.set(x, 0.012, -2.6); self.scene.add(l); });
    // alet duvarı
    this.box(6, 2.2, 0.08, M("#3a3f46", 0.8), -4, 0.4, -D / 2 + 0.05);
    for (var i = 0; i < 18; i++) { var tl = new T.Mesh(new T.BoxGeometry(0.06, 0.25 + r() * 0.35, 0.04), i % 3 ? steel : red); tl.position.set(-6.6 + i * 0.3, 1.2 + (i % 2) * 0.7, -D / 2 + 0.12); this.scene.add(tl); }
    this.box(3.2, 0.95, 0.7, red, -4.8, 0, -D / 2 + 0.6, true); this.box(3.3, 0.05, 0.8, steel, -4.8, 0.95, -D / 2 + 0.6);
    // mesleğe göre atölye
    var col2 = ["#1d4ed8", "#c8102e", "#e8e4dc", "#2bb5a0", "#1b1d22"][(r() * 5) | 0];
    if (career === "lastik") {
      this.mockCar(-4.2, -2.6, col2, Math.PI / 2, 0.45); this.box(0.3, 0.45, 4.4, yel, -5.1, 0, -2.6); this.box(0.3, 0.45, 4.4, yel, -3.3, 0, -2.6);
      [[5.6, -5.6, 6], [6.5, -5.6, 5], [7.4, -5.6, 7], [5.6, -4.6, 4], [7.4, -4.6, 6], [8.3, -2.8, 5], [8.3, -1.8, 3]].forEach(function (q) { self.tireStack(q[0], q[1], q[2]); });
      var mach = this.box(1, 1, 1, M("#c8102e", 0.4, 0.3), 2.2, 0, -5.4, true); var plate = new T.Mesh(new T.CylinderGeometry(0.45, 0.45, 0.08, 18), steel); plate.position.set(2.2, 1.04, -5.4); this.scene.add(plate);
      this.box(0.8, 1.1, 0.7, M("#1d4ed8", 0.4, 0.3), 3.6, 0, -5.4, true);
    } else if (career === "yikama") {
      var arch = M("#1d4ed8", 0.4, 0.3); this.box(0.3, 2.8, 0.3, arch, -6.6, 0, -2.6, true); this.box(0.3, 2.8, 0.3, arch, -1.8, 0, -2.6, true); this.box(5.1, 0.3, 0.3, arch, -4.2, 2.8, -2.6);
      [-6.2, -2.2].forEach(function (x) { var br = new T.Mesh(new T.CylinderGeometry(0.35, 0.35, 2.2, 12), M("#2bb5a0", 0.9)); br.position.set(x, 1.3, -2.6); self.scene.add(br); });
      this.mockCar(-4.2, -2.6, col2, Math.PI / 2); this.mockCar(1.2, -2.6, "#e8e4dc", Math.PI / 2);
      for (var f = 0; f < 18; f++) { var bub = new T.Mesh(new T.SphereGeometry(0.12 + r() * 0.15, 8, 6), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75 })); bub.position.set(1.2 + (r() - 0.5) * 2, 1.3 + r() * 0.5, -2.6 + (r() - 0.5) * 3.6); this.scene.add(bub); }
    } else if (career === "boya") {
      var booth = new T.MeshStandardMaterial({ color: 0xdfe8ee, transparent: true, opacity: 0.35, roughness: 0.1 }); this.box(5.2, 3, 0.06, booth, -4.2, 0, 0.8); this.box(0.06, 3, 6.6, booth, -6.8, 0, -2.6); this.box(0.06, 3, 6.6, booth, -1.6, 0, -2.6);
      this.mockCar(-4.2, -2.6, "#ff8c00", Math.PI / 2); this.mockCar(1.2, -2.6, "#6a0dad", Math.PI / 2);
      for (var p = 0; p < 8; p++) this.box(0.35, 0.45, 0.35, M(["#c8102e", "#1d4ed8", "#f2c230", "#2bb5a0"][p % 4], 0.4), 5.4 + (p % 4) * 0.5, 0.95 + Math.floor(p / 4) * 0.5, -D / 2 + 0.5);
      this.box(2.4, 0.95, 0.7, steel, 6.1, 0, -D / 2 + 0.5, true);
    } else if (career === "tuning") {
      this.mockCar(-4.2, -2.6, "#1b1d22", Math.PI / 2); [-3.2, -5.2].forEach(function (z) { var rl = new T.Mesh(new T.CylinderGeometry(0.3, 0.3, 2.2, 14), steel); rl.rotation.z = Math.PI / 2; rl.position.set(-4.2, 0.05, z + 0.6); self.scene.add(rl); });
      var scr = new T.Mesh(new T.PlaneGeometry(2.2, 1.2), new T.MeshBasicMaterial({ map: ctex("dyno", 256, 140, function (ctx, w, h) { ctx.fillStyle = "#0e1014"; ctx.fillRect(0, 0, w, h); ctx.strokeStyle = "#2fe07a"; ctx.lineWidth = 3; ctx.beginPath(); for (var x = 0; x < w; x++) ctx.lineTo(x, h - 15 - Math.sin(x / w * 2.6) * (h - 40) * (x / w)); ctx.stroke(); ctx.fillStyle = "#f2c230"; ctx.font = "700 20px sans-serif"; ctx.fillText("412 HP", 12, 26); }) })); scr.position.set(-1.2, 1.7, -D / 2 + 0.1); this.scene.add(scr);
      this.mockCar(1.2, -2.6, "#c8102e", Math.PI / 2, 0.9);
    } else if (career === "galeri") {
      ["#c8102e", "#1d4ed8", "#e8e4dc", "#1b1d22"].forEach(function (c, i) { self.mockCar(-6 + i * 3.6, -3.2, c, Math.PI / 2 + (i % 2 ? 0.25 : -0.25)); var tag = new T.Mesh(new T.PlaneGeometry(0.8, 0.45), new T.MeshBasicMaterial({ color: 0xf2c230 })); tag.position.set(-6 + i * 3.6, 1.25, -0.9); self.scene.add(tag); });
    } else if (career === "cekici" || career === "sofor" || career === "test") {
      this.mockCar(-4.2, -2.6, career === "cekici" ? "#f2c230" : col2, Math.PI / 2); this.mockCar(1.2, -2.6, "#e8e4dc", Math.PI / 2);
      var map = new T.Mesh(new T.PlaneGeometry(3, 1.8), new T.MeshBasicMaterial({ map: ctex("rmap", 256, 160, function (ctx, w, h) { ctx.fillStyle = "#e9e6df"; ctx.fillRect(0, 0, w, h); ctx.strokeStyle = "#9aa3ad"; ctx.lineWidth = 6; for (var i = 0; i < 6; i++) { ctx.beginPath(); ctx.moveTo(0, i * 30 + 10); ctx.lineTo(w, i * 28 + 20); ctx.stroke(); ctx.beginPath(); ctx.moveTo(i * 50, 0); ctx.lineTo(i * 46 + 10, h); ctx.stroke(); } ctx.strokeStyle = "#c8102e"; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(20, 140); ctx.lineTo(120, 60); ctx.lineTo(230, 40); ctx.stroke(); }) })); map.position.set(2.5, 1.7, -D / 2 + 0.1); this.scene.add(map);
    } else { // tamir, ekspertiz
      [-4.2, 1.2].forEach(function (x, i) { self.box(0.25, 2.6, 0.25, steel, x - 1.5, 0, -0.4, true); self.box(0.25, 2.6, 0.25, steel, x + 1.5, 0, -0.4, true); self.box(3.3, 0.12, 0.6, yel, x, i ? 1.5 : 0.2, -2.6); self.mockCar(x, -2.6, i ? col2 : "#8c5a34", Math.PI / 2, i ? 1.6 : 0.3); });
      this.box(0.6, 1.4, 0.6, M("#c8102e", 0.5), 4.6, 0, -D / 2 + 0.5, true);
    }
    // ofis: cam bölme, masa, müdür
    var ox = W / 2 - 3, oz = D / 2 - 4.2, gm = new T.MeshStandardMaterial({ color: 0xbfe0f2, transparent: true, opacity: 0.3, roughness: 0.05 });
    this.box(0.08, 2.4, 3.2, gm, ox - 2.4, 0, oz - 0.2, true); this.box(4.6, 2.4, 0.08, gm, ox + 0.2, 0, oz - 1.8, true);
    var deskTop = this.box(2.0, 0.06, 0.9, wood, ox + 0.4, 0.74, oz, false); this.box(1.9, 0.74, 0.08, dark, ox + 0.4, 0, oz - 0.38, true);
    this.colliders.push({ x: ox + 0.4, z: oz, hx: 1.0, hz: 0.45 });
    var mon = new T.Mesh(new T.BoxGeometry(0.55, 0.35, 0.04), dark); mon.position.set(ox + 0.8, 1.0, oz - 0.2); this.scene.add(mon);
    var scr2 = new T.Mesh(new T.PlaneGeometry(0.5, 0.3), new T.MeshBasicMaterial({ color: 0x3c8cff })); scr2.position.set(ox + 0.8, 1.0, oz - 0.17); this.scene.add(scr2);
    this.box(0.5, 0.45, 0.5, M("#1b1d22", 0.7), ox + 0.4, 0, oz - 0.95); // müdür koltuğu
    this.box(0.5, 0.45, 0.5, M("#5c6670", 0.7), ox + 0.4, 0, oz + 0.95); // aday sandalyesi
    this.manager = this.person({ jacket: "#1f2a44", sleeves: true, style: r() < 0.5 ? "short" : "bun", tie: true }, ox + 0.4, oz - 0.85, 0, "sit");
    this.cashier = this.manager;
    this.point("manager", ox + 0.4, oz + 1.5, 1.5, "E · Müdürle görüş", { desk: true });
    // iş panosu (mantar pano)
    var board = new T.Mesh(new T.PlaneGeometry(2.2, 1.3), new T.MeshBasicMaterial({ map: ctex("cork" + employer, 256, 150, function (ctx, w, h) { ctx.fillStyle = "#b98a55"; ctx.fillRect(0, 0, w, h); var cs = ["#f2c230", "#fff", "#9fe0ff", "#ffb3c7"]; for (var i = 0; i < 9; i++) { ctx.fillStyle = cs[i % 4]; ctx.fillRect(12 + (i % 3) * 80, 14 + Math.floor(i / 3) * 44, 66, 36); ctx.fillStyle = "#c8102e"; ctx.beginPath(); ctx.arc(45 + (i % 3) * 80, 18 + Math.floor(i / 3) * 44, 4, 0, 7); ctx.fill(); ctx.fillStyle = "rgba(0,0,0,.4)"; ctx.fillRect(18 + (i % 3) * 80, 30 + Math.floor(i / 3) * 44, 50, 3); ctx.fillRect(18 + (i % 3) * 80, 38 + Math.floor(i / 3) * 44, 36, 3); } }) }));
    board.position.set(-W / 2 + 0.04, 1.6, 2.2); board.rotation.y = Math.PI / 2; this.scene.add(board);
    this.point("board", -W / 2 + 1.2, 2.2, 1.4, "E · İş panosu");
    this.point("shift", -1.5, -0.2, 1.6, "E · Atölye: mesai / iş");
    // çalışanlar
    this.person({ jacket: color, sleeves: true, style: "cap", capColor: color }, -1.8, -4.8, 0.6, "idle");
    this.person({ jacket: color, sleeves: true, style: "short" }, 3.8, -1.2, -1.2, "browse");
    // tabela (işveren adı)
    var tx = ctex("wsg" + employer + color, 768, 128, function (ctx, w, h) { ctx.fillStyle = color; ctx.fillRect(0, 0, w, h); ctx.fillStyle = "#15171a"; ctx.font = "700 64px 'Barlow Condensed', Arial Narrow, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(employer.toLocaleUpperCase("tr"), w / 2, h / 2 + 4); });
    var sg = new T.Mesh(new T.PlaneGeometry(6, 1), new T.MeshBasicMaterial({ map: tx })); sg.position.set(-1, H - 0.7, -D / 2 + 0.06); this.scene.add(sg);
  };
  // ---- EV: salon, yatak odası, mutfak (kademeye göre büyüklük ve dekor) ----
  var HOME_TIERS = {
    daire:     { W: 16, D: 12, H: 3.1, floor: ["#b98a5a", "#a87a4c"], wall: "#efe9df", accent: "#2b6cd6", sofa: "#5c6670", bed: "#c9d6e8", view: "city" },
    rezidans:  { W: 18, D: 13, H: 3.2, floor: ["#6b4a2f", "#5e4128"], wall: "#e8e4dc", accent: "#2bb5a0", sofa: "#2a3a4a", bed: "#e9e6df", view: "sea" },
    villa:     { W: 22, D: 16, H: 3.6, floor: ["#e9e6df", "#d8d2c8"], wall: "#f4efe6", accent: "#c9a66b", sofa: "#8c5a34", bed: "#f4f0ea", view: "garden", fireplace: true, marble: true },
    yali:      { W: 20, D: 15, H: 3.4, floor: ["#c9a66b", "#b8945a"], wall: "#f4f0ea", accent: "#1d6fd8", sofa: "#e9e6df", bed: "#dde8f2", view: "sea", fireplace: true },
    penthouse: { W: 24, D: 16, H: 3.9, floor: ["#2a2d33", "#33363d"], wall: "#e6e3dc", accent: "#e07b00", sofa: "#1b1d22", bed: "#2a2d33", view: "night", glass: true, marble: true }
  };
  function viewTex(kind) {
    return ctex("view_" + kind, 512, 256, function (ctx, w, h) {
      var g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, "#7fb6e6"); g.addColorStop(1, "#dbeaf6"); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      if (kind === "sea") { ctx.fillStyle = "#2a6f9c"; ctx.fillRect(0, h * 0.62, w, h); ctx.fillStyle = "rgba(255,255,255,.35)"; for (var i = 0; i < 60; i++) ctx.fillRect(Math.random() * w, h * 0.64 + Math.random() * h * 0.34, 8 + Math.random() * 20, 1.5); ctx.fillStyle = "#c8102e"; ctx.fillRect(w * 0.7, h * 0.32, 4, h * 0.3); ctx.fillRect(w * 0.86, h * 0.32, 4, h * 0.3); ctx.strokeStyle = "#ddd"; ctx.beginPath(); ctx.moveTo(w * 0.6, h * 0.6); ctx.quadraticCurveTo(w * 0.78, h * 0.5, w, h * 0.58); ctx.stroke(); }
      else if (kind === "garden") { ctx.fillStyle = "#4f7a3a"; ctx.fillRect(0, h * 0.6, w, h); for (var j = 0; j < 14; j++) { ctx.fillStyle = j % 2 ? "#3f6b2e" : "#5d8a44"; ctx.beginPath(); ctx.arc(Math.random() * w, h * 0.58, 20 + Math.random() * 30, 0, 7); ctx.fill(); } ctx.fillStyle = "#2a6f9c"; ctx.fillRect(w * 0.15, h * 0.72, w * 0.35, h * 0.1); }
      else { for (var k = 0; k < 26; k++) { var bw = 14 + Math.random() * 30, bh = h * (0.2 + Math.random() * 0.5), bx = Math.random() * w; ctx.fillStyle = ["#9aa3ad", "#b8bec6", "#7d8790"][k % 3]; ctx.fillRect(bx, h - bh, bw, bh); ctx.fillStyle = "rgba(255,255,255,.5)"; for (var yy = h - bh + 6; yy < h - 4; yy += 8) for (var xx = bx + 3; xx < bx + bw - 3; xx += 6) ctx.fillRect(xx, yy, 3, 4); } }
      if (kind === "night") { ctx.fillStyle = "rgba(10,14,30,.82)"; ctx.fillRect(0, 0, w, h); for (var n = 0; n < 40; n++) { var nbw = 14 + Math.random() * 30, nbh = h * (0.25 + Math.random() * 0.6), nbx = Math.random() * w; ctx.fillStyle = "#14182a"; ctx.fillRect(nbx, h - nbh, nbw, nbh); for (var ny = h - nbh + 5; ny < h - 3; ny += 7) for (var nx = nbx + 2; nx < nbx + nbw - 2; nx += 5) if (Math.random() < 0.45) { ctx.fillStyle = Math.random() < 0.8 ? "#ffd98a" : "#9fd0ff"; ctx.fillRect(nx, ny, 2.5, 3); } } }
    });
  }
  function woodTex(key, a, b) { return ctex(key, 256, 256, function (ctx, w, h) { for (var i = 0; i < 8; i++) { ctx.fillStyle = i % 2 ? a : b; ctx.fillRect(0, i * h / 8, w, h / 8); ctx.strokeStyle = "rgba(0,0,0,.18)"; ctx.beginPath(); ctx.moveTo(0, i * h / 8); ctx.lineTo(w, i * h / 8); ctx.stroke(); ctx.beginPath(); var off = (i * 97) % w; ctx.moveTo(off, i * h / 8); ctx.lineTo(off, (i + 1) * h / 8); ctx.stroke(); for (var k = 0; k < 30; k++) { ctx.strokeStyle = "rgba(0,0,0,.05)"; ctx.beginPath(); var yy = i * h / 8 + Math.random() * h / 8; ctx.moveTo(Math.random() * w, yy); ctx.lineTo(Math.random() * w, yy + 1); ctx.stroke(); } } }); }
  function marbleTex(key, base) { return ctex(key, 256, 256, function (ctx, w, h) { ctx.fillStyle = base; ctx.fillRect(0, 0, w, h); for (var i = 0; i < 26; i++) { ctx.strokeStyle = "rgba(120,110,100," + (0.08 + Math.random() * 0.16) + ")"; ctx.lineWidth = 1 + Math.random(); ctx.beginPath(); ctx.moveTo(Math.random() * w, 0); ctx.bezierCurveTo(Math.random() * w, h / 3, Math.random() * w, h / 2, Math.random() * w, h); ctx.stroke(); } ctx.strokeStyle = "rgba(0,0,0,.12)"; ctx.strokeRect(0, 0, w, h); }); }
  Room.prototype.furn = function (g, x, z, ry, w, d, col) { g.position.set(x, 0, z); g.rotation.y = ry || 0; this.scene.add(g); g.traverse(function (o) { if (o.isMesh) { o.receiveShadow = true; } }); if (col) { var sw = Math.abs(Math.sin(ry || 0)) > 0.5; this.colliders.push({ x: x, z: z, hx: (sw ? d : w) / 2, hz: (sw ? w : d) / 2 }); } return g; };
  function gb(g, w, h, d, mat, x, y, z) { var m = new T.Mesh(new T.BoxGeometry(w, h, d), mat); m.position.set(x || 0, (y || 0) + h / 2, z || 0); g.add(m); return m; }
  Room.prototype.bed = function (x, z, ry, cover) {
    var g = new T.Group(), wood = M("#5a3a24", 0.6), sheet = M("#f4f4f2", 0.9), cov = M(cover, 0.95);
    gb(g, 2.0, 0.32, 2.2, wood, 0, 0.12, 0); gb(g, 1.9, 0.24, 2.05, sheet, 0, 0.44, 0.02); gb(g, 1.92, 0.08, 1.4, cov, 0, 0.66, 0.38);
    gb(g, 2.1, 1.1, 0.12, wood, 0, 0, -1.08); [-0.48, 0.48].forEach(function (s) { var pl = gb(g, 0.72, 0.16, 0.42, sheet, s, 0.68, -0.72); pl.rotation.x = -0.25; });
    var throwB = gb(g, 1.94, 0.04, 0.4, M(cover === "#2a2d33" ? "#e07b00" : "#c8102e", 0.9), 0, 0.72, 0.9);
    return this.furn(g, x, z, ry, 2.1, 2.3, true);
  };
  Room.prototype.sofa = function (x, z, ry, color, len) {
    var g = new T.Group(), m = M(color, 0.95), dark = M("#2a2d33"), L = len || 2.4;
    gb(g, L, 0.42, 0.9, m, 0, 0.08, 0); gb(g, L, 0.55, 0.22, m, 0, 0.45, -0.36); [-1, 1].forEach(function (s) { gb(g, 0.2, 0.62, 0.9, m, s * (L / 2 - 0.1), 0.08, 0); });
    for (var i = 0; i < 3; i++) { var c = gb(g, L / 3 - 0.08, 0.14, 0.66, M(color, 0.9), -L / 3 + i * L / 3, 0.5, 0.06); }
    [-1, 1].forEach(function (s) { gb(g, 0.06, 0.08, 0.06, dark, s * (L / 2 - 0.12), 0, 0.36); gb(g, 0.06, 0.08, 0.06, dark, s * (L / 2 - 0.12), 0, -0.36); });
    var pil = gb(g, 0.42, 0.36, 0.14, M("#f2c230", 0.9), -L / 2 + 0.45, 0.62, -0.18); pil.rotation.x = -0.25;
    return this.furn(g, x, z, ry, L, 0.95, true);
  };
  Room.prototype.tvUnit = function (x, z, ry, big) {
    var g = new T.Group(), dark = M("#1b1d22", 0.4, 0.3), wood = M("#3a2a1d", 0.6);
    gb(g, 2.2, 0.5, 0.45, wood, 0, 0, 0); var sw = big ? 2.1 : 1.6, sh = sw * 0.56;
    gb(g, sw + 0.06, sh + 0.06, 0.06, dark, 0, 0.62, -0.05);
    var scr = new T.Mesh(new T.PlaneGeometry(sw, sh), new T.MeshBasicMaterial({ map: ctex("tvscr", 320, 180, function (ctx, w, h) { var gr = ctx.createLinearGradient(0, 0, w, h); gr.addColorStop(0, "#1d4ed8"); gr.addColorStop(1, "#c8102e"); ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h); ctx.fillStyle = "#fff"; ctx.font = "700 34px sans-serif"; ctx.fillText("VAULT TV", 20, 60); ctx.font = "18px sans-serif"; ctx.fillText("Canlı · Sokak yarışları özeti", 20, 92); ctx.fillStyle = "#f2c230"; ctx.fillRect(0, h - 28, w, 28); ctx.fillStyle = "#15171a"; ctx.font = "700 15px sans-serif"; ctx.fillText("SON DAKİKA · Martı Köprüsü'nde trafik akıcı", 10, h - 9); }) }));
    scr.position.set(0, 0.65 + sh / 2, -0.015); g.add(scr); this.tvScreen = scr;
    for (var i = 0; i < 3; i++) gb(g, 0.5, 0.04, 0.4, M("#2a2d33"), -0.6 + i * 0.6, 0.2, 0);
    return this.furn(g, x, z, ry, 2.2, 0.5, true);
  };
  Room.prototype.coffeeTable = function (x, z, ry) {
    var g = new T.Group(), top = M("#e9e6df", 0.25, 0.1), leg = M("#2a2d33", 0.4, 0.6);
    gb(g, 1.2, 0.05, 0.7, top, 0, 0.4, 0); [[-0.5, -0.28], [0.5, -0.28], [-0.5, 0.28], [0.5, 0.28]].forEach(function (q) { gb(g, 0.05, 0.4, 0.05, leg, q[0], 0, q[1]); });
    gb(g, 0.3, 0.04, 0.22, M("#c8102e"), -0.2, 0.45, 0.05); var mug = new T.Mesh(new T.CylinderGeometry(0.05, 0.045, 0.1, 10), M("#f4f4f2", 0.3)); mug.position.set(0.3, 0.5, -0.1); g.add(mug);
    return this.furn(g, x, z, ry, 1.2, 0.7, true);
  };
  Room.prototype.rug = function (x, z, w, d, color) { var r = new T.Mesh(new T.PlaneGeometry(w, d), M(color, 1)); r.rotation.x = -Math.PI / 2; r.position.set(x, 0.012, z); this.scene.add(r); var b = new T.Mesh(new T.PlaneGeometry(w - 0.3, d - 0.3), M("#f4efe6", 1, 0, { transparent: true, opacity: 0.25 })); b.rotation.x = -Math.PI / 2; b.position.set(x, 0.014, z); this.scene.add(b); };
  Room.prototype.plant = function (x, z, s) { s = s || 1; var g = new T.Group(); var pot = new T.Mesh(new T.CylinderGeometry(0.22 * s, 0.17 * s, 0.4 * s, 12), M("#e9e6df", 0.5)); pot.position.y = 0.2 * s; g.add(pot); for (var i = 0; i < 7; i++) { var lf = new T.Mesh(new T.SphereGeometry(0.22 * s, 8, 6), M(i % 2 ? "#2f6b3a" : "#3f8a4a", 0.9)); lf.scale.set(0.6, 1.6, 0.35); lf.position.set(Math.cos(i) * 0.12 * s, (0.65 + (i % 3) * 0.12) * s, Math.sin(i) * 0.12 * s); lf.rotation.set(Math.sin(i) * 0.5, i, Math.cos(i) * 0.5); g.add(lf); } return this.furn(g, x, z, 0, 0.45 * s, 0.45 * s, true); };
  Room.prototype.lamp = function (x, z, h, glow) { var g = new T.Group(); gb(g, 0.28, 0.03, 0.28, M("#2a2d33"), 0, 0, 0); var st = new T.Mesh(new T.CylinderGeometry(0.02, 0.02, h, 6), M("#c9ccd1", 0.3, 0.8)); st.position.y = h / 2; g.add(st); var sh = new T.Mesh(new T.CylinderGeometry(0.16, 0.24, 0.3, 14, 1, true), new T.MeshStandardMaterial({ color: 0xfff1d8, emissive: 0xffd9a0, emissiveIntensity: 0.6, side: T.DoubleSide })); sh.position.y = h; g.add(sh); this.lampShades = (this.lampShades || []).concat([sh]); return this.furn(g, x, z, 0, 0.3, 0.3, false); };
  Room.prototype.shelf = function (x, z, ry) { var g = new T.Group(), wood = M("#6b4a2f", 0.6); gb(g, 1.6, 2.0, 0.35, wood, 0, 0, 0); for (var l = 0; l < 4; l++) { gb(g, 1.5, 0.03, 0.3, M("#3a2a1d"), 0, 0.3 + l * 0.45, 0.02); for (var b = 0; b < 9; b++) { if ((b + l) % 5 === 4) continue; var bk = gb(g, 0.1 + (b % 3) * 0.03, 0.26 + (b % 2) * 0.06, 0.22, M(PRODUCT[(b * 3 + l) % PRODUCT.length], 0.8), -0.65 + b * 0.15, 0.33 + l * 0.45, 0.04); } } return this.furn(g, x, z, ry, 1.6, 0.4, true); };
  Room.prototype.wardrobe = function (x, z, ry) { var g = new T.Group(), m = M("#e9e6df", 0.5), h = M("#c9ccd1", 0.3, 0.8); gb(g, 1.8, 2.2, 0.6, m, 0, 0, 0); gb(g, 0.02, 2.0, 0.02, M("#9aa3ad"), 0, 0.1, 0.31); [-0.12, 0.12].forEach(function (s) { gb(g, 0.03, 0.3, 0.04, h, s, 1.0, 0.32); }); gb(g, 0.85, 2.0, 0.01, new T.MeshStandardMaterial({ color: 0xdde6ee, metalness: 0.9, roughness: 0.1 }), 0.45, 0.1, 0.305); return this.furn(g, x, z, ry, 1.8, 0.6, true); };
  Room.prototype.nightstand = function (x, z) { var g = new T.Group(); gb(g, 0.5, 0.5, 0.42, M("#5a3a24", 0.6), 0, 0, 0); var lb = new T.Mesh(new T.CylinderGeometry(0.06, 0.09, 0.25, 10), M("#c9a66b", 0.4, 0.5)); lb.position.y = 0.62; g.add(lb); var sh = new T.Mesh(new T.CylinderGeometry(0.12, 0.17, 0.2, 12, 1, true), new T.MeshStandardMaterial({ color: 0xfff1d8, emissive: 0xffd9a0, emissiveIntensity: 0.6, side: T.DoubleSide })); sh.position.y = 0.84; g.add(sh); this.lampShades = (this.lampShades || []).concat([sh]); return this.furn(g, x, z, 0, 0.5, 0.42, true); };
  Room.prototype.kitchen = function (x0, z0, z1, tierAccent) { // sağ duvar boyunca tezgâh
    var g = new T.Group(), cab = M("#f4f4f2", 0.5), top = M("#2a2d33", 0.3, 0.2), steel = M("#c9ccd1", 0.25, 0.85), len = z1 - z0;
    gb(g, 0.65, 0.9, len, cab, 0, 0, 0); gb(g, 0.7, 0.05, len + 0.02, top, -0.02, 0.9, 0);
    gb(g, 0.4, 0.7, len, M(tierAccent, 0.5), 0.12, 1.55, 0); // üst dolaplar
    var sink = gb(g, 0.45, 0.04, 0.6, steel, -0.05, 0.93, -len * 0.2); var fau = gb(g, 0.04, 0.3, 0.04, steel, 0.15, 0.95, -len * 0.2);
    var stove = gb(g, 0.55, 0.02, 0.6, M("#15171a", 0.2, 0.3), -0.04, 0.95, len * 0.2); for (var i = 0; i < 4; i++) { var bur = new T.Mesh(new T.TorusGeometry(0.08, 0.015, 6, 16), M("#5c6670")); bur.rotation.x = Math.PI / 2; bur.position.set(-0.17 + (i % 2) * 0.26, 0.97, len * 0.2 - 0.14 + Math.floor(i / 2) * 0.28); g.add(bur); }
    var hood = gb(g, 0.55, 0.3, 0.7, steel, 0.05, 1.9, len * 0.2);
    return this.furn(g, x0, (z0 + z1) / 2, 0, 0.7, len, true);
  };
  Room.prototype.fridge = function (x, z, ry) { var g = new T.Group(), m = M("#c9ccd1", 0.25, 0.7); gb(g, 0.8, 1.95, 0.7, m, 0, 0, 0); gb(g, 0.02, 1.88, 0.02, M("#2a2d33"), 0, 0.04, 0.36); gb(g, 0.04, 0.5, 0.04, M("#2a2d33"), -0.3, 1.1, 0.37); gb(g, 0.04, 0.4, 0.04, M("#2a2d33"), -0.3, 0.4, 0.37); return this.furn(g, x, z, ry, 0.8, 0.7, true); };
  Room.prototype.dining = function (x, z, n) { var g = new T.Group(), wood = M("#8a5a34", 0.55), chairM = M("#2a2d33", 0.6); gb(g, 1.6, 0.06, 0.9, wood, 0, 0.74, 0); [[-0.7, -0.38], [0.7, -0.38], [-0.7, 0.38], [0.7, 0.38]].forEach(function (q) { gb(g, 0.06, 0.74, 0.06, wood, q[0], 0, q[1]); });
    [[-0.45, -0.72, 0], [0.45, -0.72, 0], [-0.45, 0.72, Math.PI], [0.45, 0.72, Math.PI]].slice(0, n || 4).forEach(function (q) { var c = new T.Group(); gb(c, 0.42, 0.05, 0.42, chairM, 0, 0.45, 0); gb(c, 0.42, 0.5, 0.05, chairM, 0, 0.5, -0.19); [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]].forEach(function (l) { gb(c, 0.04, 0.45, 0.04, chairM, l[0], 0, l[1]); }); c.position.set(q[0], 0, q[1]); c.rotation.y = q[2]; g.add(c); });
    var vase = new T.Mesh(new T.CylinderGeometry(0.07, 0.05, 0.25, 10), M("#2bb5a0", 0.3)); vase.position.set(0, 0.9, 0); g.add(vase);
    return this.furn(g, x, z, 0, 1.6, 1.9, true); };
  Room.prototype.picture = function (x, y, z, ry, w, h, seed) { var t = ctex("pic" + seed, 128, 96, function (ctx, cw, ch) { var cols = [["#f2c230", "#c8102e", "#1d4ed8"], ["#2bb5a0", "#f4efe6", "#e07b00"], ["#6a0dad", "#ff3d6e", "#f2c230"]][seed % 3]; ctx.fillStyle = cols[1]; ctx.fillRect(0, 0, cw, ch); for (var i = 0; i < 6; i++) { ctx.fillStyle = cols[i % 3]; ctx.beginPath(); ctx.arc(Math.random() * cw, Math.random() * ch, 10 + Math.random() * 26, 0, 7); ctx.fill(); } });
    var fr = new T.Mesh(new T.BoxGeometry(w + 0.1, h + 0.1, 0.04), M("#2a2d33")); fr.position.set(x, y, z); fr.rotation.y = ry; this.scene.add(fr); var pic = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: t })); pic.position.set(x + Math.sin(ry) * 0.025, y, z + Math.cos(ry) * 0.025); pic.rotation.y = ry; this.scene.add(pic); };
  Room.prototype.window = function (x, y, z, ry, w, h, view) { // dış manzara + çerçeve + perde
    var frame = M("#f4f4f2", 0.4); var win = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: viewTex(view), color: 0xffffff })); win.position.set(x, y, z); win.rotation.y = ry; this.scene.add(win); this.windowMats = (this.windowMats || []).concat([win.material]);
    var nx = Math.sin(ry), nz = Math.cos(ry);
    [[0, h / 2], [0, -h / 2]].forEach(function (q) { var b = new T.Mesh(new T.BoxGeometry(w + 0.12, 0.08, 0.1), frame); b.position.set(x + nx * 0.03, y + q[1], z + nz * 0.03); b.rotation.y = ry; this.scene.add(b); }, this);
    var mid = new T.Mesh(new T.BoxGeometry(0.06, h, 0.08), frame); mid.position.set(x + nx * 0.03, y, z + nz * 0.03); mid.rotation.y = ry; this.scene.add(mid);
    [-1, 1].forEach(function (s) { var cu = new T.Mesh(new T.BoxGeometry(0.5, h + 0.4, 0.06), M("#e8dcc4", 1)); var ox = Math.cos(ry) * s * (w / 2 + 0.2), oz = -Math.sin(ry) * s * (w / 2 + 0.2); cu.position.set(x + ox + nx * 0.1, y, z + oz + nz * 0.1); cu.rotation.y = ry; this.scene.add(cu); }, this);
  };
  Room.prototype.buildHome = function (tier, owned, name) {
    var P = HOME_TIERS[tier] || HOME_TIERS.daire, W = this.W, D = this.D, H = this.H, sc = this.scene, self = this;
    var floorT = P.marble ? marbleTex("hm_" + tier, P.floor[0]) : woodTex("hw_" + tier, P.floor[0], P.floor[1]);
    var floor = new T.Mesh(new T.PlaneGeometry(W, D), new T.MeshStandardMaterial({ map: floorT, roughness: P.marble ? 0.38 : 0.6, metalness: 0.03 })); floorT.repeat.set(W / 3, D / 3); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; sc.add(floor);
    var ceil = new T.Mesh(new T.PlaneGeometry(W, D), M("#f7f4ee", 0.9)); ceil.rotation.x = Math.PI / 2; ceil.position.y = H; sc.add(ceil);
    var wallM = M(P.wall, 0.92), base = M("#d8d2c8", 0.6);
    [[0, -D / 2, 0, W], [-W / 2, 0, Math.PI / 2, D], [W / 2, 0, -Math.PI / 2, D], [0, D / 2, Math.PI, W]].forEach(function (q, i) { if (i === 0 && P.glass) return; var w = new T.Mesh(new T.PlaneGeometry(q[3], H), wallM); w.position.set(q[0], H / 2, q[1]); w.rotation.y = q[2]; sc.add(w); var b = new T.Mesh(new T.BoxGeometry(q[3], 0.12, 0.03), base); b.position.set(q[0] + Math.sin(q[2]) * 0.015, 0.06, q[1] + Math.cos(q[2]) * 0.015); b.rotation.y = q[2]; sc.add(b); });
    if (P.glass) { var big = new T.Mesh(new T.PlaneGeometry(W, H), new T.MeshBasicMaterial({ map: viewTex("night"), color: 0xffffff })); big.position.set(0, H / 2, -D / 2); sc.add(big); this.windowMats = [big.material]; for (var mx = -W / 2; mx <= W / 2; mx += 3) { var mu = new T.Mesh(new T.BoxGeometry(0.08, H, 0.1), M("#1b1d22", 0.4, 0.6)); mu.position.set(mx, H / 2, -D / 2 + 0.05); sc.add(mu); } }
    // giriş kapısı (ön duvar)
    var door = new T.Mesh(new T.BoxGeometry(1.1, 2.2, 0.08), M("#5a3a24", 0.5)); door.position.set(0, 1.1, D / 2 - 0.05); sc.add(door); var knob = new T.Mesh(new T.SphereGeometry(0.04, 8, 6), M("#c9a66b", 0.3, 0.8)); knob.position.set(0.4, 1.05, D / 2 - 0.12); sc.add(knob);
    var mat = new T.Mesh(new T.PlaneGeometry(1.4, 0.8), M("#3a3d44", 0.95)); mat.rotation.x = -Math.PI / 2; mat.position.set(0, 0.013, D / 2 - 0.7); sc.add(mat);
    // ışık
    sc.add(new T.HemisphereLight(0xfff6ea, 0x6a5f52, 0.52)); var dl = new T.DirectionalLight(0xfff4e3, 0.3); dl.position.set(3, 8, 6); sc.add(dl);
    this.homeLights = [[-W / 4, 0], [W / 4, -D / 4], [W / 4, D / 3]].map(function (q) { var pl = new T.PointLight(0xffe8c8, 0.55, 12); pl.position.set(q[0], H - 0.4, q[1]); sc.add(pl); var fx = new T.Mesh(new T.CylinderGeometry(0.25, 0.25, 0.04, 16), new T.MeshBasicMaterial({ color: 0xfffbf2 })); fx.position.set(q[0], H - 0.02, q[1]); sc.add(fx); return pl; });
    this.scene.background = new T.Color(0x1a1c20);
    // bölmeler: salon | yatak odası ; yatak odası / mutfak (kapı boşluklu)
    var zMid = -D / 2 + D * 0.55, gap = 1.3, gx = W / 4 + 0.6, pm = M(P.wall, 0.92);
    this.box(0.14, H, zMid + D / 2, pm, 0, 0, (-D / 2 + zMid) / 2, true);
    var segL = gx - gap / 2, segR = W / 2 - (gx + gap / 2);
    this.box(segL, H, 0.14, pm, segL / 2, 0, zMid, true); this.box(segR, H, 0.14, pm, gx + gap / 2 + segR / 2, 0, zMid, true);
    this.box(gap, H - 2.3, 0.14, pm, gx, 2.3, zMid, false);
    // SALON (x<0)
    var sx = -W / 2;
    this.rug(-W / 4, -D / 6, Math.min(4.2, W / 2 - 1.5), 3, P.accent);
    this.tvUnit(sx + 0.35, -D / 6, Math.PI / 2, tier !== "daire");
    this.sofa(sx + 3.8, -D / 6, -Math.PI / 2, P.sofa, tier === "daire" ? 2.2 : 2.8);
    this.coffeeTable(sx + 2.25, -D / 6, Math.PI / 2);
    this.shelf(-W / 4 - 0.6, -D / 2 + 0.25, 0);
    this.plant(sx + 0.5, -D / 2 + 0.5, 1.2); this.plant(-0.6, -D / 2 + 0.5, 1); this.lamp(sx + 3.8, -D / 6 - 1.8, 1.5);
    this.dining(-W / 4, D / 2 - 2.2, tier === "daire" ? 2 : 4);
    this.window(sx + 0.02, 1.6, D / 6 + 1, Math.PI / 2, 2.4, 1.5, P.view);
    this.picture(-W / 4 + 1.6, 1.8, -D / 2 + 0.03, 0, 1.0, 0.7, 1);
    if (P.fireplace) { var fp = new T.Group(); gb(fp, 1.8, 1.1, 0.5, M("#e9e6df", 0.4), 0, 0, 0); gb(fp, 1.1, 0.7, 0.05, M("#15171a"), 0, 0.15, 0.24); var fire = new T.Mesh(new T.ConeGeometry(0.25, 0.5, 8), new T.MeshBasicMaterial({ color: 0xff9a30 })); fire.position.set(0, 0.42, 0.18); fp.add(fire); this.fire = fire; this.furn(fp, -W / 4 + 2.2, -D / 2 + 0.3, 0, 1.8, 0.5, true); }
    // YATAK ODASI (x>0, z<zMid)
    var bx = W / 4 + 0.2, bz = -D / 2 + 1.25;
    this.rug(bx, bz + 1.6, 2.8, 2, "#c9b49a");
    this.bed(bx, bz, 0, P.bed);
    this.nightstand(bx - 1.4, -D / 2 + 0.3); this.nightstand(bx + 1.4, -D / 2 + 0.3);
    this.wardrobe(W / 2 - 0.35, zMid - 1.3, -Math.PI / 2);
    this.window(W / 2 - 0.02, 1.6, -D / 2 + 1.6, -Math.PI / 2, 1.8, 1.3, P.view);
    this.picture(bx, 2.1, -D / 2 + 0.03, 0, 1.4, 0.6, 2);
    this.plant(0.5, zMid - 0.5, 0.9);
    // MUTFAK (x>0, z>zMid)
    var kz0 = zMid + 0.5, kz1 = D / 2 - 1.3;
    this.kitchen(W / 2 - 0.33, kz0, kz1, P.accent);
    this.fridge(W / 2 - 0.4, D / 2 - 0.6, -Math.PI / 2);
    this.box(1.8, 0.92, 0.7, M("#f4f4f2", 0.5), W / 2 - 2.6, 0, (kz0 + kz1) / 2, true); this.box(1.9, 0.05, 0.8, M("#2a2d33", 0.3, 0.2), W / 2 - 2.6, 0.92, (kz0 + kz1) / 2); // ada tezgâh
    [-0.5, 0.5].forEach(function (s) { var st = new T.Mesh(new T.CylinderGeometry(0.18, 0.18, 0.05, 12), M("#2a2d33")); st.position.set(W / 2 - 3.25, 0.75, (kz0 + kz1) / 2 + s); sc.add(st); var lg = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 0.75, 6), M("#c9ccd1", 0.3, 0.8)); lg.position.set(W / 2 - 3.25, 0.37, (kz0 + kz1) / 2 + s); sc.add(lg); });
    // etkileşim noktaları
    this.point("bed", bx, bz + 1.9, 1.5, owned ? "E · Yatağa yat (uyu)" : "Yatak");
    this.point("tv", sx + 3.2, -D / 6, 1.6, "E · TV izle");
    this.point("wardrobe", W / 2 - 1.5, zMid - 1.3, 1.3, owned ? "E · Gardırop" : "Gardırop");
    this.point("fridge", W / 2 - 1.6, D / 2 - 0.8, 1.2, owned ? "E · Buzdolabı" : "Buzdolabı");
    // isim levhası (girişte)
    var tx = ctex("hn" + name, 512, 96, function (ctx, w, h) { ctx.fillStyle = "#15171a"; ctx.fillRect(0, 0, w, h); ctx.fillStyle = P.accent; ctx.fillRect(0, h - 8, w, 8); ctx.fillStyle = "#fff"; ctx.font = "700 44px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(name || "Ev", w / 2, h / 2); });
    var plate = new T.Mesh(new T.PlaneGeometry(2.4, 0.45), new T.MeshBasicMaterial({ map: tx })); plate.position.set(0, H - 0.5, D / 2 - 0.04); plate.rotation.y = Math.PI; sc.add(plate);
  };
  // ---- KARAKOL: bekleme salonu, memur masası, iki nezarethane hücresi (parmaklıklı, sürgülü kapı) ----
  Room.prototype.buildStation = function (jailed) {
    var W = this.W, D = this.D, H = this.H, self = this, sc = this.scene;
    this.shell(tiles("kr", "#c9ccd1", "#b9bec6", 2), "#dfe4ea", "#1d3fbf");
    var navy = M("#1f2a44", 0.6), steel = M("#9aa3ad", 0.3, 0.8), wood = M("#5a3a24", 0.6), conc = M("#a8a49c", 0.95);
    // masa ve memur
    this.box(4, 1.1, 0.9, wood, -4, 0, 2.6, true); this.box(4.2, 0.06, 1.1, M("#2a2d33", 0.4), -4, 1.1, 2.6);
    var mon = new T.Mesh(new T.BoxGeometry(0.6, 0.4, 0.05), M("#1b1d22")); mon.position.set(-3.4, 1.4, 2.4); sc.add(mon);
    this.officer = this.person({ jacket: "#1f2a44", sleeves: true, top: "#9fb4d0", bottom: "#1b2233", style: "cap", capColor: "#1f2a44", bag: false }, -4, 1.6, 0, "idle");
    this.point("masa", -4, 3.8, 1.5, "E · Nöbetçi memur");
    // bekleme sırası, panolar
    for (var b = 0; b < 3; b++) { this.box(1.6, 0.45, 0.5, steel, W / 2 - 1.2, 0, 1 + b * 1.8, true, Math.PI / 2); }
    var board = new T.Mesh(new T.PlaneGeometry(3, 1.6), new T.MeshBasicMaterial({ map: ctex("aranan", 384, 200, function (ctx, w, h) { ctx.fillStyle = "#e9e6df"; ctx.fillRect(0, 0, w, h); ctx.fillStyle = "#c8102e"; ctx.font = "700 30px sans-serif"; ctx.fillText("ARANIYOR", 110, 34); for (var i = 0; i < 4; i++) { ctx.fillStyle = "#9aa3ad"; ctx.fillRect(18 + i * 90, 52, 72, 92); ctx.fillStyle = "#5c6670"; ctx.beginPath(); ctx.arc(54 + i * 90, 88, 20, 0, 7); ctx.fill(); ctx.fillRect(36 + i * 90, 110, 36, 30); ctx.fillStyle = "#15171a"; ctx.font = "14px sans-serif"; ctx.fillText("₺" + (5 + i * 3) + ".000", 28 + i * 90, 166); } }) }));
    board.position.set(W / 2 - 0.03, 1.9, -0.6); board.rotation.y = -Math.PI / 2; sc.add(board);
    var flag = new T.Mesh(new T.PlaneGeometry(1.2, 0.8), M("#c8102e", 0.8)); flag.position.set(-W / 2 + 0.05, 2.3, 2); flag.rotation.y = Math.PI / 2; sc.add(flag);
    // hücreler: arka bölüm (z < -2), parmaklıklar z = -2
    var zb = -2, cellW = W / 2 - 1.2;
    this.box(2.2, H, D / 2 + zb + 0.2, conc, 0, 0, (-D / 2 + zb) / 2, true); // hücreler arası duvar
    var barG = new T.CylinderGeometry(0.03, 0.03, H - 0.2, 6), self2 = this;
    function bars(x0, x1) { for (var x = x0; x <= x1 + 0.001; x += 0.16) { var m = new T.Mesh(barG, steel); m.position.set(x, (H - 0.2) / 2, zb); sc.add(m); } var rail = new T.Mesh(new T.BoxGeometry(x1 - x0, 0.08, 0.08), steel); rail.position.set((x0 + x1) / 2, 1.1, zb); sc.add(rail); var top = rail.clone(); top.position.y = H - 0.25; sc.add(top); self2.colliders.push({ x: (x0 + x1) / 2, z: zb, hx: (x1 - x0) / 2, hz: 0.1 }); }
    // sol hücre (oyuncu): kapı x -5.6 .. -4.0
    var dx0 = -5.6, dx1 = -4.0; bars(-W / 2 + 0.1, dx0 - 0.05); bars(dx1 + 0.05, -1.15);
    var door = new T.Group(); for (var x2 = dx0; x2 <= dx1 + 0.001; x2 += 0.16) { var m2 = new T.Mesh(barG, steel); m2.position.set(x2, (H - 0.2) / 2, 0); door.add(m2); } var dr = new T.Mesh(new T.BoxGeometry(dx1 - dx0, 0.08, 0.08), steel); dr.position.set((dx0 + dx1) / 2, 1.1, 0); door.add(dr);
    var lock = new T.Mesh(new T.BoxGeometry(0.16, 0.22, 0.12), M("#2a2d33", 0.3, 0.6)); lock.position.set(dx1 - 0.1, 1.1, 0.05); door.add(lock);
    door.position.z = zb - 0.12; sc.add(door); this.cellDoor = door; this.doorCol = { x: (dx0 + dx1) / 2, z: zb, hx: (dx1 - dx0) / 2 + 0.05, hz: 0.12 }; this.colliders.push(this.doorCol);
    bars(1.15, W / 2 - 0.1); // sağ hücre
    // hücre içi: ranza, klozet, lavabo, yüksek pencere
    [[-W / 2 + 1.0, -1], [W / 2 - 1.0, 1]].forEach(function (q) {
      self.box(0.9, 0.45, 2.2, steel, q[0], 0, -D / 2 + 1.5, true); self.box(0.8, 0.12, 2.0, M("#5c6670", 0.9), q[0], 0.45, -D / 2 + 1.5);
      var wc = new T.Mesh(new T.CylinderGeometry(0.22, 0.18, 0.42, 12), M("#c9ccd1", 0.25, 0.7)); wc.position.set(q[0] + q[1] * -3.6, 0.21, -D / 2 + 0.4); sc.add(wc);
      var wn = new T.Mesh(new T.PlaneGeometry(1.0, 0.5), new T.MeshBasicMaterial({ color: 0xcfe3f2 })); wn.position.set(q[0] + q[1] * -1.8, H - 0.6, -D / 2 + 0.02); sc.add(wn); self.windowMats = (self.windowMats || []).concat([wn.material]);
      for (var k = 0; k < 6; k++) { var wb = new T.Mesh(new T.CylinderGeometry(0.02, 0.02, 0.5, 6), steel); wb.position.set(q[0] + q[1] * -1.8 - 0.45 + k * 0.18, H - 0.6, -D / 2 + 0.05); sc.add(wb); }
    });
    var graf = new T.Mesh(new T.PlaneGeometry(1.4, 0.7), new T.MeshBasicMaterial({ map: ctex("cellgraf", 256, 128, function (ctx, w, h) { ctx.clearRect(0, 0, w, h); ctx.strokeStyle = "rgba(40,40,40,.7)"; ctx.lineWidth = 3; for (var g = 0; g < 4; g++) { ctx.beginPath(); ctx.moveTo(20 + g * 16, 30); ctx.lineTo(20 + g * 16, 100); ctx.stroke(); } ctx.beginPath(); ctx.moveTo(10, 70); ctx.lineTo(90, 60); ctx.stroke(); ctx.font = "700 26px sans-serif"; ctx.fillStyle = "rgba(40,40,40,.7)"; ctx.fillText("V.V. 2026", 110, 70); }), transparent: true }));
    graf.position.set(-W / 2 + 0.03, 1.5, -D / 2 + 3.2); graf.rotation.y = Math.PI / 2; sc.add(graf);
    // diğer hücrede bir mahkûm
    this.person({ jacket: "#e07b00", sleeves: true, bottom: "#e07b00", style: "bald" }, W / 2 - 1.0, -D / 2 + 1.5, -Math.PI / 2, "sit");
    this.point("kefalet", (dx0 + dx1) / 2, zb - 0.8, 1.0, "E · Kefalet öde / avukat");
    this.point("bekle", -W / 2 + 1.0, -D / 2 + 2.8, 1.2, "E · Ranzaya yat · cezanı çek");
    this.sign("KARAKOL", "#1d3fbf");
    if (!jailed) this.openCell(true);
  };
  Room.prototype.openCell = function (instant) {
    var i = this.colliders.indexOf(this.doorCol); if (i >= 0) this.colliders.splice(i, 1);
    this.cellOpen = true; this.doorSlide = instant ? 1.6 : 0;
    if (instant && this.cellDoor) this.cellDoor.position.x = 1.6;
    this.points = this.points.filter(function (q) { return q.kind !== "kefalet" && q.kind !== "bekle"; });
  };
  // ---- SİLAH DÜKKÂNI: vitrinli tezgâh, duvar rafları, mühimmat sandıkları, arka tarafta atış poligonu ----
  function gunMesh(kind, mat) { var g = new T.Group(), dark = mat || M("#2a2d33", 0.4, 0.6), wood = M("#6b4a2f", 0.6);
    if (kind === "tabanca") { var b = new T.Mesh(new T.BoxGeometry(0.22, 0.05, 0.04), dark); g.add(b); var gr = new T.Mesh(new T.BoxGeometry(0.05, 0.11, 0.035), dark); gr.position.set(-0.07, -0.06, 0); gr.rotation.z = 0.2; g.add(gr); }
    else if (kind === "pompali") { var b2 = new T.Mesh(new T.CylinderGeometry(0.018, 0.018, 0.75, 8), dark); b2.rotation.z = Math.PI / 2; g.add(b2); var st = new T.Mesh(new T.BoxGeometry(0.32, 0.07, 0.04), wood); st.position.set(-0.45, -0.02, 0); g.add(st); var pm = new T.Mesh(new T.BoxGeometry(0.16, 0.045, 0.045), wood); pm.position.set(0.1, -0.035, 0); g.add(pm); }
    else { var b3 = new T.Mesh(new T.BoxGeometry(0.38, 0.07, 0.05), dark); g.add(b3); var mg = new T.Mesh(new T.BoxGeometry(0.04, 0.16, 0.035), dark); mg.position.set(0.02, -0.1, 0); g.add(mg); var bb = new T.Mesh(new T.CylinderGeometry(0.012, 0.012, 0.16, 6), dark); bb.rotation.z = Math.PI / 2; bb.position.x = 0.26; g.add(bb); }
    return g; }
  Room.prototype.buildGunShop = function () {
    var W = this.W, D = this.D, H = this.H, sc = this.scene, self = this;
    this.shell(tiles("gs", "#3a3d44", "#2f3238", 2), "#c9c2b4", "#c8102e");
    var wood = M("#3a2a1d", 0.6), glassM = new T.MeshStandardMaterial({ color: 0xcfe3f2, transparent: true, opacity: 0.25, roughness: 0.05 });
    // vitrinli tezgâh
    this.box(6, 0.95, 0.9, wood, -1, 0, 0.6, true); var gl = new T.Mesh(new T.BoxGeometry(6, 0.35, 0.9), glassM); gl.position.set(-1, 1.12, 0.6); sc.add(gl);
    ["tabanca", "tabanca", "makineli", "tabanca", "pompali"].forEach(function (k, i) { var gm = gunMesh(k); gm.position.set(-3.4 + i * 1.2, 1.0, 0.6); gm.rotation.y = 0.3; sc.add(gm); });
    // duvar rafı (silahlar)
    var board = new T.Mesh(new T.PlaneGeometry(8, 2.2), M("#5a3a24", 0.8)); board.position.set(-1, 1.9, -D / 2 + 0.05); sc.add(board);
    for (var r = 0; r < 3; r++) for (var c = 0; c < 4; c++) { var k = ["pompali", "makineli", "pompali", "makineli"][(r + c) % 4]; var gm2 = gunMesh(k); gm2.position.set(-4 + c * 2, 1.2 + r * 0.6, -D / 2 + 0.12); sc.add(gm2); }
    // mühimmat sandıkları
    for (var a = 0; a < 6; a++) { this.box(0.6, 0.4, 0.4, M(a % 2 ? "#4a5a2a" : "#5c6a3a", 0.8), W / 2 - 1.4, (a % 3) * 0.42, -D / 2 + 1 + Math.floor(a / 3) * 0.5, a % 3 === 0); }
    var sgn = new T.Mesh(new T.PlaneGeometry(2.4, 0.5), new T.MeshBasicMaterial({ map: ctex("ammo", 256, 54, function (ctx, w, h) { ctx.fillStyle = "#f2c230"; ctx.fillRect(0, 0, w, h); ctx.fillStyle = "#15171a"; ctx.font = "700 30px sans-serif"; ctx.fillText("MÜHİMMAT", 40, 38); }) })); sgn.position.set(W / 2 - 0.05, 2.2, -D / 2 + 1.3); sgn.rotation.y = -Math.PI / 2; sc.add(sgn);
    // atış poligonu: sol arka, şeritler ve kağıt hedefler
    var lane = new T.Mesh(new T.PlaneGeometry(3.2, D - 3), M("#2a2d33", 0.9)); lane.rotation.x = -Math.PI / 2; lane.position.set(-W / 2 + 1.8, 0.012, -0.5); sc.add(lane);
    this.box(0.12, 1.2, D - 4, M("#9aa3ad", 0.4, 0.5), -W / 2 + 3.4, 0, -0.8, true);
    var tgT = ctex("target", 128, 192, function (ctx, w, h) { ctx.fillStyle = "#f4efe6"; ctx.fillRect(0, 0, w, h); ctx.fillStyle = "#15171a"; ctx.beginPath(); ctx.arc(w / 2, 50, 26, 0, 7); ctx.fill(); ctx.fillRect(w / 2 - 38, 80, 76, 100); ctx.strokeStyle = "#f4efe6"; ctx.lineWidth = 3; [16, 32, 48].forEach(function (rr) { ctx.beginPath(); ctx.arc(w / 2, 120, rr, 0, 7); ctx.stroke(); }); });
    [0, 1].forEach(function (i) { var t = new T.Mesh(new T.PlaneGeometry(0.7, 1.05), new T.MeshBasicMaterial({ map: tgT })); t.position.set(-W / 2 + 1.0 + i * 1.5, 1.5, -D / 2 + 0.6); sc.add(t); });
    this.box(3.2, 1.0, 0.4, M("#5c6670", 0.6), -W / 2 + 1.8, 0, D / 2 - 3.2, true);
    this.clerk = this.person({ jacket: "#4a5a2a", sleeves: true, top: "#2a2d33", bottom: "#3a3d44", style: "cap", capColor: "#4a5a2a", bag: false }, -1, -0.4, 0, "idle");
    this.cashier = this.clerk;
    this.point("tezgah", -1, 1.9, 1.6, "E · Silah ve mermi satın al");
    this.point("poligon", -W / 2 + 1.8, D / 2 - 4.0, 1.4, "E · Atış talimi");
    this.sign("SİLAH & MÜHİMMAT", "#c8102e");
  };
  // ---- BERBER: koltuklar, aynalar, lavabolar, dönen berber direği ----
  Room.prototype.buildBarber = function () {
    var W = this.W, D = this.D, H = this.H, sc = this.scene, self = this;
    this.shell(tiles("bb", "#f4f4f2", "#15171a", 8), "#e9e6df", "#c8102e");
    var chrome = M("#c9ccd1", 0.2, 0.9), leather = M("#8c1a1a", 0.5), mirM = new T.MeshStandardMaterial({ color: 0xdde6ee, metalness: 0.95, roughness: 0.05 });
    for (var i = 0; i < 3; i++) {
      var x = -W / 2 + 2.6 + i * 3.2, g = new T.Group();
      var base = new T.Mesh(new T.CylinderGeometry(0.3, 0.38, 0.3, 14), chrome); base.position.y = 0.15; g.add(base);
      var stem = new T.Mesh(new T.CylinderGeometry(0.07, 0.07, 0.25, 8), chrome); stem.position.y = 0.42; g.add(stem);
      var seat = new T.Mesh(new T.BoxGeometry(0.62, 0.16, 0.6), leather); seat.position.y = 0.6; g.add(seat);
      var back = new T.Mesh(new T.BoxGeometry(0.62, 0.75, 0.12), leather); back.position.set(0, 1.0, -0.28); g.add(back);
      var head = new T.Mesh(new T.BoxGeometry(0.3, 0.18, 0.1), leather); head.position.set(0, 1.47, -0.3); g.add(head);
      [-1, 1].forEach(function (s) { var arm = new T.Mesh(new T.BoxGeometry(0.08, 0.06, 0.5), chrome); arm.position.set(s * 0.33, 0.85, 0); g.add(arm); });
      g.position.set(x, 0, -D / 2 + 1.6); sc.add(g); this.colliders.push({ x: x, z: -D / 2 + 1.6, hx: 0.4, hz: 0.4 });
      var mir = new T.Mesh(new T.PlaneGeometry(1.2, 1.4), mirM); mir.position.set(x, 1.8, -D / 2 + 0.04); sc.add(mir);
      this.box(1.4, 0.06, 0.4, M("#e9e6df", 0.3), x, 1.0, -D / 2 + 0.25);
      for (var b = 0; b < 3; b++) { var bt = new T.Mesh(new T.CylinderGeometry(0.035, 0.035, 0.18, 8), M(["#2bb5a0", "#f2c230", "#1d4ed8"][b], 0.3)); bt.position.set(x - 0.4 + b * 0.2, 1.12, -D / 2 + 0.25); sc.add(bt); }
    }
    this.barber = this.person({ jacket: "#f4f4f2", sleeves: true, top: "#15171a", bottom: "#15171a", style: "short", bag: false }, -W / 2 + 3.4, -D / 2 + 2.3, Math.PI, "idle");
    this.cashier = this.barber;
    this.person({ jacket: "#2b6cd6", sleeves: true, style: "curly", bag: false }, -W / 2 + 5.8, -D / 2 + 1.6, 0, "sit");
    // bekleme koltuğu ve direk
    this.box(3, 0.45, 0.6, M("#2a2d33", 0.6), W / 2 - 2, 0, D / 2 - 2.5, true);
    var pole = new T.Mesh(new T.CylinderGeometry(0.16, 0.16, 1.4, 16), new T.MeshBasicMaterial({ map: ctex("pole", 64, 128, function (ctx, w, h) { ctx.fillStyle = "#f4f4f2"; ctx.fillRect(0, 0, w, h); for (var k = -4; k < 8; k++) { ctx.fillStyle = k % 2 ? "#c8102e" : "#1d4ed8"; ctx.beginPath(); ctx.moveTo(0, k * 24); ctx.lineTo(w, k * 24 + 40); ctx.lineTo(w, k * 24 + 52); ctx.lineTo(0, k * 24 + 12); ctx.fill(); } }) }));
    pole.material.map.wrapS = pole.material.map.wrapT = T.RepeatWrapping; pole.material.map.needsUpdate = true; pole.position.set(W / 2 - 0.4, 1.8, D / 2 - 1.2); sc.add(pole); this.pole = pole;
    this.point("koltuk", -W / 2 + 2.6 + 3.2, -D / 2 + 2.7, 1.5, "E · Berber koltuğuna otur");
    this.sign("BERBER", "#c8102e");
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
      if (n.wave > 0) n.wave -= dt;
      c.animate(dt, speed, { wave: n.wave > 0, sit: n.mode === "sit", handsUp: (n.mode === "cashier" && self.scared > 0) || n.mode === "mannequin" && false, still: n.mode === "mannequin" });
    });
    if (this.scared > 0) this.scared -= dt;
    if (this.cellDoor && this.cellOpen && this.doorSlide < 1.6) { this.doorSlide = Math.min(1.6, this.doorSlide + dt * 1.2); this.cellDoor.position.x = this.doorSlide; }
    if (this.pole) this.pole.material.map.offset.y = (this.time * 0.3) % 1;
    if (this.fire) { var fs = 0.85 + Math.sin(this.time * 17) * 0.1 + Math.sin(this.time * 7.3) * 0.08; this.fire.scale.set(fs, 0.9 + Math.sin(this.time * 11) * 0.15, fs); }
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
  Room.prototype.setDay = function (night) {
    if (this.windowMat) this.windowMat.color.setHex(night > 0.5 ? 0x1a2236 : 0xcfe3f2);
    (this.windowMats || []).forEach(function (m) { m.color.setHex(night > 0.5 ? 0x3a4466 : 0xffffff); });
    (this.homeLights || []).forEach(function (l) { l.intensity = night > 0.5 ? 0.9 : 0.5; });
    (this.lampShades || []).forEach(function (m) { m.material.emissiveIntensity = night > 0.5 ? 1.4 : 0.4; });
  };
  Room.prototype.scare = function (sec) { this.scared = sec || 6; };
  Room.prototype.resize = function (aspect) { this.camera.aspect = aspect; this.camera.updateProjectionMatrix(); };
  Room.prototype.dispose = function () {
    this.scene.traverse(function (o) { if (o.geometry && !o.geometry.parameters) o.geometry.dispose(); });
  };
  root.VVInteriors = { Room: Room, TYPES: ["market", "kafe", "giyim", "banka", "isyeri", "ev", "karakol", "silahci", "berber"], gunMesh: gunMesh, HOME_TIERS: HOME_TIERS };
})(typeof self !== "undefined" ? self : this);
