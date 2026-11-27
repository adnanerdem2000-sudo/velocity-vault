/* Velocity Vault — 3B sahne: garaj (araçlar park yerlerinde, döndür/yakınlaştır, tıklayınca seç, döner platform)
   ve stüdyo (modifiye ekranında tek araç). Three.js r128. */
(function (root) {
  "use strict";
  var T = root.THREE;
  var SX = 16.8, SZ = 10.8, SCALE = 0.1; // park yeri boyutu (araç birimi × 0.1)

  function canvasTexture(w, h, draw, repeat) {
    var c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h);
    var tx = new T.CanvasTexture(c); tx.encoding = T.sRGBEncoding; tx.anisotropy = 4;
    if (repeat) { tx.wrapS = tx.wrapT = T.RepeatWrapping; tx.repeat.set(repeat[0], repeat[1]); }
    return tx;
  }
  function concrete(base, line, tile) {
    return canvasTexture(256, 256, function (ctx, w, h) {
      ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
      for (var i = 0; i < 2600; i++) { ctx.fillStyle = "rgba(0,0,0," + (Math.random() * 0.08) + ")"; ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
      for (var j = 0; j < 900; j++) { ctx.fillStyle = "rgba(255,255,255," + (Math.random() * 0.08) + ")"; ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
      if (tile) { ctx.strokeStyle = line; ctx.lineWidth = 2; ctx.strokeRect(1, 1, w - 2, h - 2); }
    }, [1, 1]);
  }
  function wallTexture(base) {
    return canvasTexture(256, 256, function (ctx, w, h) {
      ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
      for (var i = 0; i < 1500; i++) { ctx.fillStyle = "rgba(0,0,0," + (Math.random() * 0.05) + ")"; ctx.fillRect(Math.random() * w, Math.random() * h, 3, 3); }
      ctx.fillStyle = "rgba(0,0,0,.12)"; ctx.fillRect(0, h - 26, w, 26);
    }, [3, 1]);
  }
  function posterTexture(title, sub, bg, fg) {
    return canvasTexture(512, 320, function (ctx, w, h) {
      ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = fg; ctx.font = "700 64px 'Barlow Condensed', Arial Narrow, sans-serif"; ctx.textAlign = "center"; ctx.fillText(title, w / 2, 150);
      ctx.font = "400 30px 'Source Sans 3', sans-serif"; ctx.globalAlpha = 0.85; ctx.fillText(sub, w / 2, 210);
      ctx.globalAlpha = 1; ctx.strokeStyle = fg; ctx.lineWidth = 6; ctx.strokeRect(14, 14, w - 28, h - 28);
    });
  }

  function Scene3D(opts) {
    this.opts = opts || {}; this.cars = []; this.selected = -1; this.turn = 0; this.key = "";
    var canvas = document.createElement("canvas"); canvas.className = "gl";
    this.canvas = canvas;
    this.renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(2, root.devicePixelRatio || 1));
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = T.PCFSoftShadowMap;
    this.renderer.outputEncoding = T.sRGBEncoding; this.renderer.toneMapping = T.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.0;
    this.scene = new T.Scene();
    if (root.VVCar3D && root.VVCar3D.envFor) this.scene.environment = root.VVCar3D.envFor(this.renderer);
    this.camera = new T.PerspectiveCamera(38, 16 / 9, 0.5, 600);
    this.target = new T.Vector3(0, 2, 0); this.goalTarget = this.target.clone();
    this.az = 0.75; this.pol = 0.95; this.dist = 40; this.goalDist = 40;
    this.env = new T.Group(); this.scene.add(this.env);
    this.carGroup = new T.Group(); this.scene.add(this.carGroup);
    this.ray = new T.Raycaster();
    this.bindControls();
    this.running = false;
  }
  Scene3D.prototype.bindControls = function () {
    var self = this, c = this.canvas, drag = null, moved = 0, pinch = null;
    c.style.touchAction = "none";
    c.addEventListener("pointerdown", function (e) { drag = { x: e.clientX, y: e.clientY, id: e.pointerId }; moved = 0; try { c.setPointerCapture(e.pointerId); } catch (_) {} });
    c.addEventListener("pointermove", function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y; moved += Math.abs(dx) + Math.abs(dy);
      self.az -= dx * 0.006; self.pol = Math.max(0.18, Math.min(1.35, self.pol - dy * 0.005));
      drag.x = e.clientX; drag.y = e.clientY;
    });
    c.addEventListener("pointerup", function (e) {
      if (drag && e.pointerId === drag.id) { if (moved < 6) self.pick(e); drag = null; }
    });
    c.addEventListener("pointercancel", function () { drag = null; });
    c.addEventListener("wheel", function (e) { e.preventDefault(); self.goalDist = Math.max(self.minDist, Math.min(self.maxDist, self.goalDist * (1 + e.deltaY * 0.0012))); }, { passive: false });
    c.addEventListener("touchstart", function (e) { if (e.touches.length === 2) { pinch = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); drag = null; } }, { passive: true });
    c.addEventListener("touchmove", function (e) {
      if (e.touches.length === 2 && pinch) { var d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); self.goalDist = Math.max(self.minDist, Math.min(self.maxDist, self.goalDist * pinch / d)); pinch = d; }
    }, { passive: true });
    c.addEventListener("touchend", function () { pinch = null; });
  };
  Scene3D.prototype.pick = function (e) {
    var rect = this.canvas.getBoundingClientRect();
    var v = new T.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.ray.setFromCamera(v, this.camera);
    var hits = this.ray.intersectObjects(this.carGroup.children, true);
    var idx = -1;
    if (hits.length) { var o = hits[0].object; while (o && o.parent !== this.carGroup) o = o.parent; idx = this.carGroup.children.indexOf(o); }
    this.select(idx, true);
  };
  Scene3D.prototype.select = function (idx, fromClick) {
    this.selected = idx;
    if (idx >= 0) { var o = this.carGroup.children[idx]; this.goalTarget.set(o.position.x, 2.2, o.position.z); var zd = 30 * Math.max(1, 1.5 / this.camera.aspect); this.goalDist = Math.min(this.goalDist, zd); this.pol = Math.min(this.pol, 0.7); }
    else { this.goalTarget.copy(this.homeTarget); }
    this.carGroup.children.forEach(function (o) { o.rotation.y = o.userData.baseRot; });
    if (this.platform) { this.platform.visible = idx >= 0; if (idx >= 0) { var sel = this.carGroup.children[idx]; this.platform.position.set(sel.position.x, 0, sel.position.z); } }
    if (this.opts.onSelect) this.opts.onSelect(idx >= 0 ? this.cars[idx].vin : null, fromClick);
  };
  Scene3D.prototype.focusVin = function (vin) {
    var idx = this.cars.findIndex(function (c) { return c.vin === vin; }); if (idx >= 0) this.select(idx, false);
  };

  // ---- Ortam ----
  // ---- Dokular ----
  function checkerTexture(a, b) { return canvasTexture(256, 256, function (ctx, w, h) { for (var i = 0; i < 4; i++) for (var j = 0; j < 4; j++) { ctx.fillStyle = (i + j) % 2 ? a : b; ctx.fillRect(i * 64, j * 64, 64, 64); } ctx.strokeStyle = "rgba(0,0,0,.18)"; for (var k = 0; k <= 4; k++) { ctx.beginPath(); ctx.moveTo(k * 64, 0); ctx.lineTo(k * 64, h); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, k * 64); ctx.lineTo(w, k * 64); ctx.stroke(); } }, [1, 1]); }
  function plankTexture() { return canvasTexture(256, 256, function (ctx, w, h) { ctx.fillStyle = "#8a6a4f"; ctx.fillRect(0, 0, w, h); for (var i = 0; i < 6; i++) { ctx.fillStyle = ["#8f6f52", "#7f604a", "#956f4e", "#846548", "#8c6b4e", "#7a5c45"][i]; ctx.fillRect(0, i * 43, w, 41); for (var g = 0; g < 40; g++) { ctx.fillStyle = "rgba(0,0,0," + (Math.random() * 0.08) + ")"; ctx.fillRect(Math.random() * w, i * 43 + Math.random() * 41, 30, 1); } } }, [1, 1]); }
  function brickTexture() { return canvasTexture(256, 128, function (ctx, w, h) { ctx.fillStyle = "#b8b0a4"; ctx.fillRect(0, 0, w, h); for (var r = 0; r < 4; r++) for (var c = -1; c < 5; c++) { ctx.fillStyle = ["#9a4b3a", "#a85744", "#8f4536", "#a2503e"][(r + c + 8) % 4]; ctx.fillRect(c * 64 + (r % 2 ? 32 : 0) + 2, r * 32 + 2, 60, 28); } }, [3, 1]); }
  function ribTexture() { return canvasTexture(64, 256, function (ctx, w, h) { ctx.fillStyle = "#7d8390"; ctx.fillRect(0, 0, w, h); ctx.fillStyle = "#6a707c"; ctx.fillRect(0, 0, 10, h); ctx.fillStyle = "#8c929e"; ctx.fillRect(40, 0, 8, h); }, [8, 1]); }
  function flagTexture() { return canvasTexture(256, 64, function (ctx, w, h) { var cols = ["#c8102e", "#f2c230", "#1d4ed8", "#2bb5a0", "#f4f4f2"]; for (var i = 0; i < 8; i++) { ctx.fillStyle = cols[i % cols.length]; ctx.beginPath(); ctx.moveTo(i * 32, 0); ctx.lineTo(i * 32 + 32, 0); ctx.lineTo(i * 32 + 16, 60); ctx.closePath(); ctx.fill(); } }, [1, 1]); }

  // ---- Ortam ----
  Scene3D.prototype.buildGarage = function (tier, slots, decor) {
    decor = decor || { floor: "beton", wall: "siva", light: "gunduz", props: ["tezgah", "lastik"] };
    var has = function (p) { return decor.props.indexOf(p) >= 0; };
    var env = this.env; while (env.children.length) env.remove(env.children[0]);
    var cols = slots <= 4 ? slots : slots <= 10 ? 5 : 6, rows = Math.ceil(slots / cols);
    var fw = cols * SZ + 6, fd = rows * SX + 8; // zemin genişlik (z) ve derinlik (x)
    this.layout = { cols: cols, rows: rows, fw: fw, fd: fd };
    // Zemin
    var floorM;
    if (decor.floor === "karo") floorM = new T.MeshStandardMaterial({ map: checkerTexture("#e8e4d8", "#2a2d33"), roughness: 0.35, metalness: 0.1 });
    else if (decor.floor === "epoksi") floorM = new T.MeshStandardMaterial({ color: 0x2f3340, roughness: 0.18, metalness: 0.35 });
    else if (decor.floor === "parke") floorM = new T.MeshStandardMaterial({ map: plankTexture(), roughness: 0.55, metalness: 0.05 });
    else { var fs = [["#8e8a82", "#6f6b63"], ["#7d7a73", "#5d5a53"], ["#55575e", "#3c3f47"]][tier - 1]; floorM = new T.MeshStandardMaterial({ map: concrete(fs[0], fs[1], true), roughness: 0.9 }); }
    if (floorM.map) floorM.map.repeat.set(fw / (decor.floor === "karo" ? 6 : 4), fd / (decor.floor === "karo" ? 6 : 4));
    var floor = new T.Mesh(new T.PlaneGeometry(fd, fw), floorM); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; env.add(floor);
    // Park çizgileri
    var lineM = new T.MeshStandardMaterial({ color: decor.floor === "karo" ? 0xc46a1a : decor.floor === "epoksi" ? 0xe8e4d8 : 0xe8c15a, roughness: 0.8 });
    for (var n = 0; n < slots; n++) {
      var p = this.slotPos(n), lx = SX - 1.6, lz = SZ - 1.2;
      [[p.x - lx / 2, p.z, 0.25, lz], [p.x + lx / 2, p.z, 0.25, lz], [p.x, p.z - lz / 2, lx, 0.25], [p.x, p.z + lz / 2, lx, 0.25]].forEach(function (l) {
        var m = new T.Mesh(new T.BoxGeometry(l[2], 0.04, l[3]), lineM); m.position.set(l[0], 0.02, l[1]); m.receiveShadow = true; env.add(m);
      });
    }
    // Duvarlar: arka (x = -fd/2) ve sol (z = -fw/2)
    var wallH = 7, wallM;
    if (decor.wall === "tugla") wallM = new T.MeshStandardMaterial({ map: brickTexture(), roughness: 0.95 });
    else if (decor.wall === "metal") wallM = new T.MeshStandardMaterial({ map: ribTexture(), roughness: 0.45, metalness: 0.5 });
    else if (decor.wall === "galeri") wallM = new T.MeshStandardMaterial({ color: 0xf1efe9, roughness: 0.85 });
    else wallM = new T.MeshStandardMaterial({ map: wallTexture(["#d8d3c8", "#c9c4bb", "#4a4d55"][tier - 1]), roughness: 0.95 });
    if (wallM.map) wallM.map.repeat.set(fw / 6, 1);
    var back = new T.Mesh(new T.BoxGeometry(0.4, wallH, fw), wallM); back.position.set(-fd / 2 - 0.2, wallH / 2, 0); back.receiveShadow = true; env.add(back);
    var wallM2 = wallM.clone(); if (wallM.map) { wallM2.map = wallM.map.clone(); wallM2.map.needsUpdate = true; wallM2.map.repeat.set(fd / 6, 1); }
    var left = new T.Mesh(new T.BoxGeometry(fd, wallH, 0.4), wallM2); left.position.set(0, wallH / 2, -fw / 2 - 0.2); left.receiveShadow = true; env.add(left);
    // Kepenk ve afişler
    var shutter = new T.Mesh(new T.BoxGeometry(0.3, 5.2, 6), new T.MeshStandardMaterial({ map: canvasTexture(64, 256, function (ctx, w, h) { ctx.fillStyle = "#8a8580"; ctx.fillRect(0, 0, w, h); ctx.fillStyle = "#6b6861"; for (var i = 0; i < h; i += 24) ctx.fillRect(0, i, w, 4); }), roughness: 0.7, metalness: 0.3 }));
    shutter.position.set(-fd / 2 + 0.05, 2.6, fw / 2 - 5); env.add(shutter);
    var poster = new T.Mesh(new T.PlaneGeometry(4.2, 2.6), new T.MeshStandardMaterial({ map: posterTexture("VELOCITY VAULT", ["Mahalle Garajı", "Depo Garaj", "Koleksiyon Hangarı"][tier - 1], ["#c46a1a", "#1f2a44", "#101418"][tier - 1], "#f4f1ea"), roughness: 0.9 }));
    poster.position.set(-fd / 2 + 0.05, 4.2, -fw / 2 + 6); poster.rotation.y = Math.PI / 2; env.add(poster);
    var poster2 = new T.Mesh(new T.PlaneGeometry(3.6, 2.2), new T.MeshStandardMaterial({ map: posterTexture("DRAG GECESİ", "Her hafta · Kulüp pisti", "#f2c230", "#15171a"), roughness: 0.9 }));
    poster2.position.set(-fd / 2 + 8, 4.2, -fw / 2 + 0.05); env.add(poster2);
    // Eşyalar
    var metalRed = new T.MeshStandardMaterial({ color: 0xb4121b, roughness: 0.4, metalness: 0.4 }), wood = new T.MeshStandardMaterial({ color: 0x8a6a4f, roughness: 0.9 }), steel = new T.MeshStandardMaterial({ color: 0x5a5f66, roughness: 0.5, metalness: 0.6 });
    if (has("tezgah")) {
      var bench = new T.Mesh(new T.BoxGeometry(1.4, 0.3, 5), wood); bench.position.set(-fd / 2 + 1, 1.9, 2); bench.castShadow = true; env.add(bench);
      [[-fd / 2 + 0.5, 0], [-fd / 2 + 1.5, 0], [-fd / 2 + 0.5, 4], [-fd / 2 + 1.5, 4]].forEach(function (l) { var leg = new T.Mesh(new T.BoxGeometry(0.15, 1.8, 0.15), steel); leg.position.set(l[0], 0.9, l[1]); env.add(leg); });
      var cab = new T.Mesh(new T.BoxGeometry(1.4, 2.6, 2.2), metalRed); cab.position.set(-fd / 2 + 1, 1.3, -fw / 2 + 2.5); cab.castShadow = true; env.add(cab);
    }
    if (has("lastik")) for (var t = 0; t < 3; t++) { var tyre = new T.Mesh(new T.TorusGeometry(0.75, 0.3, 10, 20), new T.MeshStandardMaterial({ color: 0x1c1e22, roughness: 0.95 })); tyre.rotation.x = Math.PI / 2; tyre.position.set(-fd / 2 + 2.2, 0.3 + t * 0.6, fw / 2 - 1.8); tyre.castShadow = true; env.add(tyre); }
    if (has("lift")) { var lift = new T.Mesh(new T.BoxGeometry(2.2, 0.4, 6), steel); lift.position.set(-fd / 2 + 4.5, 0.2, -fw / 2 + 4); env.add(lift); [[-fd / 2 + 4.5, -fw / 2 + 1.6], [-fd / 2 + 4.5, -fw / 2 + 6.4]].forEach(function (q) { var post = new T.Mesh(new T.BoxGeometry(0.5, 3.6, 0.5), metalRed); post.position.set(q[0], 1.8, q[1]); env.add(post); }); }
    if (has("bayrak")) { var fl = new T.Mesh(new T.PlaneGeometry(fw * 0.8, 1.2), new T.MeshStandardMaterial({ map: flagTexture(), transparent: true, side: T.DoubleSide, roughness: 0.9 })); fl.material.map.repeat.set(fw / 5, 1); fl.position.set(-fd / 2 + 0.3, wallH - 1.2, 0); fl.rotation.y = Math.PI / 2; env.add(fl); }
    if (has("bitki")) { [[fd / 2 - 1.5, -fw / 2 + 1.5], [-fd / 2 + 1.5, fw / 2 - 5]].forEach(function (q) { var pot = new T.Mesh(new T.CylinderGeometry(0.5, 0.4, 0.9, 12), new T.MeshStandardMaterial({ color: 0xb5651d, roughness: 0.8 })); pot.position.set(q[0], 0.45, q[1]); env.add(pot); var leaf = new T.Mesh(new T.SphereGeometry(0.9, 10, 8), new T.MeshStandardMaterial({ color: 0x2f7d4f, roughness: 0.9 })); leaf.position.set(q[0], 1.6, q[1]); leaf.scale.y = 1.4; leaf.castShadow = true; env.add(leaf); }); }
    // Döner sergi platformu (seçili aracın altında belirir)
    this.platform = null;
    if (has("platform")) {
      var plat = new T.Group();
      var disk = new T.Mesh(new T.CylinderGeometry(7.4, 7.6, 0.3, 48), new T.MeshStandardMaterial({ color: 0x2a2d35, roughness: 0.3, metalness: 0.4 })); disk.position.y = 0.15; disk.receiveShadow = true; plat.add(disk);
      var ring = new T.Mesh(new T.TorusGeometry(7.5, 0.12, 8, 64), new T.MeshStandardMaterial({ color: 0xe8c15a, emissive: 0x8a6a1a, emissiveIntensity: 0.6 })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.32; plat.add(ring);
      plat.visible = false; env.add(plat); this.platform = plat;
    }
    // Duvar aplikleri
    var lampM = new T.MeshStandardMaterial({ color: 0xfff6e0, emissive: decor.light === "neon" ? 0xff4fd8 : 0xfff2d0, emissiveIntensity: decor.light === "gece" || decor.light === "neon" ? 1.6 : 1.1 });
    var lampN = Math.max(1, Math.round(fw / 9));
    for (var li = 0; li < lampN; li++) { var lamp = new T.Mesh(new T.BoxGeometry(0.3, 0.5, 2.4), lampM); lamp.position.set(-fd / 2 + 0.3, wallH - 1.2, -fw / 2 + (li + 0.5) * fw / lampN); env.add(lamp); }
    // Işıklar
    var L = decor.light, bg;
    if (L === "gece") { env.add(new T.HemisphereLight(0x5a6a9a, 0x1a1a24, 0.45)); var k1 = new T.DirectionalLight(0x9ab0ff, 0.5); k1.position.set(10, 22, 14); this.shadowLight(k1, fw, fd); env.add(k1); var pl1 = new T.PointLight(0xffe0b0, 1.1, 40); pl1.position.set(0, 6, 0); env.add(pl1); bg = 0x0a0c12; }
    else if (L === "neon") { env.add(new T.HemisphereLight(0x3a2a4a, 0x101018, 0.5)); var k2 = new T.DirectionalLight(0xc0a0ff, 0.45); k2.position.set(10, 22, 14); this.shadowLight(k2, fw, fd); env.add(k2); var pm = new T.PointLight(0xff4fd8, 1.3, 50); pm.position.set(-fd / 4, 5, -fw / 4); env.add(pm); var pc = new T.PointLight(0x4fd8ff, 1.3, 50); pc.position.set(fd / 4, 5, fw / 4); env.add(pc); bg = 0x0c0a12; }
    else if (L === "sicak") { env.add(new T.HemisphereLight(0xffe9c8, 0x4a3a2a, 0.55)); var k3 = new T.DirectionalLight(0xffd9a0, 0.95); k3.position.set(8, 20, 10); this.shadowLight(k3, fw, fd); env.add(k3); var ps = new T.PointLight(0xffc070, 0.8, 40); ps.position.set(0, 6, 0); env.add(ps); bg = 0x1a1410; }
    else { env.add(new T.HemisphereLight(0xe8eef8, 0x5a5048, tier === 3 ? 0.5 : 0.6)); var k0 = new T.DirectionalLight(0xfff4e3, tier === 3 ? 0.85 : 0.95); k0.position.set(10, 22, 14); this.shadowLight(k0, fw, fd); env.add(k0); var fill = new T.DirectionalLight(0xbfd4ff, 0.35); fill.position.set(-14, 10, -10); env.add(fill); bg = tier === 3 ? 0x0f1115 : 0x1b1d22; }
    this.scene.background = new T.Color(bg);
    this.scene.fog = new T.Fog(this.scene.background, 60, 140);
    this.homeTarget = new T.Vector3(0, 1.5, 0); this.goalTarget.copy(this.homeTarget);
    this.minDist = 8; this.maxDist = Math.max(fw, fd) * 1.8; this.goalDist = Math.max(fw, fd) * 1.05; this.dist = this.goalDist;
  };
  Scene3D.prototype.shadowLight = function (key, fw, fd) {
    key.castShadow = true; key.shadow.mapSize.set(2048, 2048); var sc = Math.max(fw, fd) / 2 + 6;
    key.shadow.camera.left = -sc; key.shadow.camera.right = sc; key.shadow.camera.top = sc; key.shadow.camera.bottom = -sc; key.shadow.camera.far = 120; key.shadow.bias = -0.0008;
  };
  Scene3D.prototype.slotPos = function (n) {
    var l = this.layout, i = Math.floor(n / l.cols), j = n % l.cols;
    return { x: -l.fd / 2 + 4 + (i + 0.5) * SX, z: -l.fw / 2 + 3 + (j + 0.5) * SZ };
  };
  Scene3D.prototype.buildStudio = function () {
    var env = this.env; while (env.children.length) env.remove(env.children[0]);
    this.layout = { cols: 1, rows: 1, fw: 30, fd: 30 };
    var floorM = new T.MeshStandardMaterial({ color: 0x2a2d35, roughness: 0.45, metalness: 0.3 });
    var floor = new T.Mesh(new T.CircleGeometry(14, 48), floorM); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; env.add(floor);
    var ring = new T.Mesh(new T.RingGeometry(7.2, 7.6, 64), new T.MeshStandardMaterial({ color: 0xe8c15a, emissive: 0x8a6a1a, emissiveIntensity: 0.4, side: T.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.01; env.add(ring);
    env.add(new T.HemisphereLight(0xe8eef8, 0x403830, 0.6));
    var key = new T.DirectionalLight(0xfff4e3, 1.0); key.position.set(10, 18, 12); key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -16; key.shadow.camera.right = 16; key.shadow.camera.top = 16; key.shadow.camera.bottom = -16; key.shadow.camera.far = 80; key.shadow.bias = -0.0006; env.add(key);
    var rim = new T.DirectionalLight(0x9ad1ff, 0.6); rim.position.set(-12, 8, -14); env.add(rim);
    this.scene.background = new T.Color(0x15171a); this.scene.fog = null;
    this.homeTarget = new T.Vector3(0, 2.4, 0); this.goalTarget.copy(this.homeTarget);
    this.minDist = 7; this.maxDist = 40; this.goalDist = 15; this.dist = 15; this.az = -0.8; this.pol = 1.1;
  };

  // Modifiye atölyesi: koyu zemin, neon şeritler, döner platform, takım duvarları
  Scene3D.prototype.buildCustoms = function () {
    var env = this.env; while (env.children.length) env.remove(env.children[0]);
    this.layout = { cols: 1, rows: 1, fw: 30, fd: 30 };
    var c = document.createElement("canvas"); c.width = c.height = 256; var ctx = c.getContext("2d"); ctx.fillStyle = "#1c1e23"; ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = "rgba(255,255,255,.06)"; ctx.lineWidth = 2; for (var i = 0; i <= 256; i += 32) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke(); }
    var ft = new T.CanvasTexture(c); ft.wrapS = ft.wrapT = T.RepeatWrapping; ft.repeat.set(8, 8); ft.encoding = T.sRGBEncoding;
    var floor = new T.Mesh(new T.PlaneGeometry(60, 60), new T.MeshStandardMaterial({ map: ft, roughness: 0.32, metalness: 0.4 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; env.add(floor);
    var plat = new T.Mesh(new T.CylinderGeometry(7.6, 7.9, 0.25, 64), new T.MeshStandardMaterial({ color: 0x2e3138, roughness: 0.25, metalness: 0.7 })); plat.position.y = 0.12; plat.receiveShadow = true; env.add(plat); this.platform = null;
    var glow = new T.Mesh(new T.TorusGeometry(7.75, 0.08, 8, 96), new T.MeshBasicMaterial({ color: 0xe8903a })); glow.rotation.x = Math.PI / 2; glow.position.y = 0.26; env.add(glow);
    var wallM = new T.MeshStandardMaterial({ color: 0x24272d, roughness: 0.9 }), stripM = new T.MeshBasicMaterial({ color: 0x4fd8ff });
    [[0, -22, 0], [-22, 0, Math.PI / 2], [22, 0, -Math.PI / 2]].forEach(function (q) {
      var w = new T.Mesh(new T.PlaneGeometry(44, 14), wallM); w.position.set(q[0], 7, q[1]); w.rotation.y = q[2]; env.add(w);
      var st = new T.Mesh(new T.PlaneGeometry(44, 0.25), stripM); st.position.set(q[0] * 0.995, 9.5, q[1] * 0.995); st.rotation.y = q[2]; env.add(st);
    });
    var toolM = new T.MeshStandardMaterial({ color: 0xb4121b, roughness: 0.5, metalness: 0.3 }), steel = new T.MeshStandardMaterial({ color: 0x9aa3ad, roughness: 0.4, metalness: 0.7 });
    [-12, -6, 6, 12].forEach(function (x, i) { var b = new T.Mesh(new T.BoxGeometry(4.6, 3.6, 1.8), i % 2 ? steel : toolM); b.position.set(x, 1.8, -20.8); b.castShadow = true; env.add(b); });
    for (var k = 0; k < 5; k++) { var tire = new T.Mesh(new T.TorusGeometry(1.1, 0.45, 10, 20), new T.MeshStandardMaterial({ color: 0x18191c, roughness: 0.95 })); tire.position.set(-20.3, 0.5 + k * 0.92, -8 + (k % 2) * 0.2); tire.rotation.y = Math.PI / 2; tire.rotation.x = Math.PI / 2; env.add(tire); }
    env.add(new T.HemisphereLight(0xdfe8f5, 0x2a2622, 0.55));
    var key = new T.DirectionalLight(0xfff4e3, 0.95); key.position.set(10, 20, 12); key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -14; key.shadow.camera.right = 14; key.shadow.camera.top = 14; key.shadow.camera.bottom = -14; key.shadow.camera.far = 80; key.shadow.bias = -0.0006; env.add(key);
    var rim = new T.DirectionalLight(0x9ad1ff, 0.7); rim.position.set(-14, 9, -12); env.add(rim);
    var warm = new T.PointLight(0xe8903a, 0.6, 40); warm.position.set(8, 6, 10); env.add(warm);
    [[-8, 12, -6], [8, 12, -6], [0, 12, 8]].forEach(function (q) { var pnl = new T.Mesh(new T.PlaneGeometry(6, 1.2), new T.MeshBasicMaterial({ color: 0xfff6e8 })); pnl.position.set(q[0], q[1], q[2]); pnl.rotation.x = Math.PI / 2; env.add(pnl); });
    this.scene.background = new T.Color(0x15171a); this.scene.fog = new T.Fog(0x15171a, 30, 60);
    this.homeTarget = new T.Vector3(0, 2.2, 0); this.goalTarget.copy(this.homeTarget);
    this.minDist = 8; this.maxDist = 46; this.az = -0.75; this.pol = 1.12; this.customs = true; this.view("three"); this.dist = this.goalDist;
  };
  Scene3D.prototype.view = function (name) { // kamera ön ayarları
    var v = { front: [0, 1.22, 20, 2.2], side: [-Math.PI / 2, 1.3, 22, 2.2], rear: [Math.PI, 1.18, 20, 2.2], three: [-0.75, 1.1, 23, 2.2], wheel: [-1.12, 1.38, 12, 1.5], top: [-0.4, 0.45, 25, 1.6] }[name];
    if (!v) return; this.az = v[0]; this.pol = v[1]; this.goalDist = v[2] * Math.max(1, 1.5 / (this.camera.aspect || 1.6)); this.goalTarget.set(0, v[3], 0); this.lastView = name;
  };

  // ---- Araçlar ----
  Scene3D.prototype.setCars = function (list, brands, mode) {
    var key = mode + "|" + list.map(function (c) { return c.vin + c.paint + c.wheel + (c.installedParts || []).join(",") + c.modelId + JSON.stringify(c.style || null); }).join(";");
    if (key === this.key) return; this.key = key; this.cars = list;
    while (this.carGroup.children.length) this.carGroup.remove(this.carGroup.children[0]);
    var self = this;
    list.forEach(function (entry, n) {
      var car = root.VVCar3D.build(entry.model, entry, brands);
      car.scale.setScalar(SCALE);
      car.traverse(function (o) { if (o.isMesh) { o.castShadow = true; } });
      if (mode === "studio") { car.position.set(0, 0, 0); car.userData.baseRot = 0; }
      else { var p = self.slotPos(n); car.position.set(p.x, 0, p.z); car.rotation.y = 0; }
      car.userData.baseRot = car.rotation.y;
      self.carGroup.add(car);
    });
    if (this.selected >= list.length) this.selected = -1;
  };

  // ---- Döngü ----
  Scene3D.prototype.attach = function (container) {
    container.appendChild(this.canvas); this.container = container; this.resize();
    var self = this;
    if (!this.ro && root.ResizeObserver) { this.ro = new ResizeObserver(function () { self.resize(); }); this.ro.observe(container); }
    if (!this.running) { this.running = true; this.last = performance.now(); requestAnimationFrame(function (t) { self.loop(t); }); }
  };
  Scene3D.prototype.resize = function () {
    if (!this.container) return;
    var w = this.container.clientWidth || 600, h = this.container.clientHeight || Math.round(w * 0.6);
    this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    if (this.opts.autoRotate) { this.goalDist = 15 * Math.max(1, 1.3 / this.camera.aspect); }
    if (this.customs) this.view(this.lastView || "three");
  };
  Scene3D.prototype.loop = function (t) {
    if (!this.canvas.isConnected) { this.running = false; return; }
    var dt = Math.min(0.05, (t - this.last) / 1000); this.last = t;
    this.target.lerp(this.goalTarget, 1 - Math.pow(0.001, dt)); this.dist += (this.goalDist - this.dist) * (1 - Math.pow(0.001, dt));
    if (this.opts.autoRotate && this.selected < 0) this.az += dt * 0.25;
    if (this.selected >= 0) { var o = this.carGroup.children[this.selected]; if (o) { o.rotation.y += dt * 0.6; if (this.platform) this.platform.rotation.y = o.rotation.y; } }
    var x = this.target.x + this.dist * Math.sin(this.pol) * Math.cos(this.az), z = this.target.z + this.dist * Math.sin(this.pol) * Math.sin(this.az), y = this.target.y + this.dist * Math.cos(this.pol);
    this.camera.position.set(x, Math.max(0.6, y), z); this.camera.lookAt(this.target);
    this.renderer.render(this.scene, this.camera);
    var self = this; requestAnimationFrame(function (tt) { self.loop(tt); });
  };

  root.VVScene3D = Scene3D;
})(typeof self !== "undefined" ? self : this);
