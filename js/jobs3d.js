/* Velocity Vault — 3B atölye: işlerin gerçekten "yapıldığı" sahneler ve mini oyunlar (Three.js r128).
   Yıkama (kir → sünger), boya (astar → tabanca, akma riski), ekspertiz (kusur bul), tamir (zamanlama), dyno (devir bandı),
   showroom (müşteri ikna + fiyat), fotoğraf (kompozisyon). Sonuç 0..1 arası bir kalite puanıdır; ödeme careers.js'te bu puana göre hesaplanır.
   VVJobs3D.open(container, cfg) → { dispose, setPaused, finishNow, debug } */
(function (root) {
  "use strict";
  var T = root.THREE;
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rng(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function hexToRgb(hex) { var n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function shade(hex, amt) { var c = hexToRgb(hex).map(function (v) { return clamp(Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt), 0, 255); }); return "#" + c.map(function (v) { return ("0" + v.toString(16)).slice(-2); }).join(""); }
  var texCache = {};
  function canvasTex(key, w, h, draw) {
    if (key && texCache[key]) return texCache[key];
    var c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h);
    var t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4; t.needsUpdate = true;
    if (key) { texCache[key] = t; t.vvCached = true; } return t;
  }
  function blobPath(ctx, cx, cy, r, jag, seed) { var rr = rng(seed || 1); ctx.beginPath(); for (var i = 0; i <= 24; i++) { var a = i / 24 * Math.PI * 2, rad = r * (1 - jag + rr() * jag * 2); var x = cx + Math.cos(a) * rad, y = cy + Math.sin(a) * rad; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); } ctx.closePath(); }
  var TEX = {
    mud: function (i) { return canvasTex("mud" + i, 128, 128, function (ctx, w, h) { ctx.fillStyle = "rgba(0,0,0,0)"; ctx.fillRect(0, 0, w, h); var g = ctx.createRadialGradient(64, 64, 10, 64, 64, 60); g.addColorStop(0, "rgba(78,54,30,.95)"); g.addColorStop(0.7, "rgba(96,70,40,.75)"); g.addColorStop(1, "rgba(96,70,40,0)"); ctx.fillStyle = g; blobPath(ctx, 64, 64, 58, 0.35, 11 + i); ctx.fill(); for (var k = 0; k < 40; k++) { ctx.fillStyle = "rgba(50,34,18," + (0.2 + Math.random() * 0.5) + ")"; ctx.beginPath(); ctx.arc(20 + Math.random() * 88, 20 + Math.random() * 88, 1 + Math.random() * 3, 0, 7); ctx.fill(); } }); },
    dust: function () { return canvasTex("dust", 128, 128, function (ctx) { var g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64); g.addColorStop(0, "rgba(190,178,150,.7)"); g.addColorStop(1, "rgba(190,178,150,0)"); ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128); }); },
    tar: function () { return canvasTex("tar", 128, 128, function (ctx) { var g = ctx.createRadialGradient(64, 64, 10, 64, 64, 50); g.addColorStop(0, "rgba(38,32,26,.95)"); g.addColorStop(0.75, "rgba(44,36,28,.85)"); g.addColorStop(1, "rgba(44,36,28,0)"); ctx.fillStyle = g; blobPath(ctx, 64, 64, 48, 0.3, 77); ctx.fill(); ctx.fillStyle = "rgba(255,255,255,.14)"; ctx.beginPath(); ctx.ellipse(50, 48, 14, 8, -0.6, 0, 7); ctx.fill(); }); },
    soft: function () { return canvasTex("soft", 128, 128, function (ctx) { var g = ctx.createRadialGradient(64, 64, 8, 64, 64, 64); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.55, "rgba(255,255,255,.85)"); g.addColorStop(1, "rgba(255,255,255,0)"); ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128); }); },
    drip: function () { return canvasTex("drip", 64, 192, function (ctx) { var g = ctx.createLinearGradient(0, 0, 0, 192); g.addColorStop(0, "rgba(255,255,255,.95)"); g.addColorStop(0.8, "rgba(255,255,255,.8)"); g.addColorStop(1, "rgba(255,255,255,0)"); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(22, 10); ctx.lineTo(42, 10); ctx.quadraticCurveTo(44, 120, 40, 160); ctx.arc(32, 165, 10, 0, Math.PI); ctx.quadraticCurveTo(20, 120, 22, 10); ctx.fill(); }); },
    rust: function () { return canvasTex("rust", 128, 128, function (ctx) { blobPath(ctx, 64, 64, 50, 0.4, 5); ctx.fillStyle = "rgba(150,78,28,.9)"; ctx.fill(); for (var k = 0; k < 60; k++) { ctx.fillStyle = "rgba(" + (90 + Math.random() * 90) + "," + (40 + Math.random() * 40) + ",15," + (0.4 + Math.random() * 0.5) + ")"; ctx.beginPath(); ctx.arc(24 + Math.random() * 80, 24 + Math.random() * 80, 1 + Math.random() * 4, 0, 7); ctx.fill(); } }); },
    dent: function () { return canvasTex("dent", 128, 128, function (ctx) { var g = ctx.createRadialGradient(56, 56, 2, 64, 64, 60); g.addColorStop(0, "rgba(0,0,0,.55)"); g.addColorStop(0.5, "rgba(0,0,0,.25)"); g.addColorStop(0.8, "rgba(255,255,255,.18)"); g.addColorStop(1, "rgba(255,255,255,0)"); ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(64, 64, 60, 44, 0.4, 0, 7); ctx.fill(); }); },
    scratch: function () { return canvasTex("scratch", 128, 128, function (ctx) { ctx.strokeStyle = "rgba(235,235,235,.9)"; ctx.lineWidth = 2.5; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(14, 70); ctx.quadraticCurveTo(60, 50, 114, 62); ctx.stroke(); ctx.strokeStyle = "rgba(40,40,40,.5)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(16, 73); ctx.quadraticCurveTo(60, 53, 112, 65); ctx.stroke(); }); },
    crack: function () { return canvasTex("crack", 128, 128, function (ctx) { ctx.strokeStyle = "rgba(255,255,255,.95)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(10, 64); ctx.lineTo(40, 58); ctx.lineTo(60, 70); ctx.lineTo(84, 56); ctx.lineTo(118, 62); ctx.moveTo(60, 70); ctx.lineTo(70, 100); ctx.moveTo(40, 58); ctx.lineTo(34, 30); ctx.stroke(); }); },
    wear: function () { return canvasTex("wear", 128, 128, function (ctx) { ctx.fillStyle = "rgba(120,120,118,.85)"; ctx.fillRect(30, 20, 68, 88); ctx.strokeStyle = "rgba(60,60,60,.6)"; for (var y = 26; y < 108; y += 10) { ctx.beginPath(); ctx.moveTo(32, y); ctx.lineTo(96, y + 3); ctx.stroke(); } }); },
    check: function () { return canvasTex("check", 128, 128, function (ctx) { ctx.strokeStyle = "#2fbf71"; ctx.lineWidth = 12; ctx.lineCap = "round"; ctx.beginPath(); ctx.arc(64, 64, 52, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.moveTo(36, 66); ctx.lineTo(56, 86); ctx.lineTo(94, 44); ctx.stroke(); }); },
    cross: function () { return canvasTex("cross", 128, 128, function (ctx) { ctx.strokeStyle = "#e34f4f"; ctx.lineWidth = 12; ctx.lineCap = "round"; ctx.beginPath(); ctx.arc(64, 64, 52, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.moveTo(40, 40); ctx.lineTo(88, 88); ctx.moveTo(88, 40); ctx.lineTo(40, 88); ctx.stroke(); }); },
    ring: function () { return canvasTex("ring", 128, 128, function (ctx) { ctx.strokeStyle = "rgba(255,196,60,.95)"; ctx.lineWidth = 10; ctx.beginPath(); ctx.arc(64, 64, 50, 0, 7); ctx.stroke(); ctx.fillStyle = "rgba(255,196,60,.18)"; ctx.beginPath(); ctx.arc(64, 64, 46, 0, 7); ctx.fill(); }); },
    spark: function () { return canvasTex("spark", 32, 32, function (ctx) { var g = ctx.createRadialGradient(16, 16, 1, 16, 16, 16); g.addColorStop(0, "rgba(255,240,200,1)"); g.addColorStop(0.4, "rgba(255,170,60,.9)"); g.addColorStop(1, "rgba(255,120,30,0)"); ctx.fillStyle = g; ctx.fillRect(0, 0, 32, 32); }); },
    label: function (text, bg, fg) { return canvasTex("lbl:" + text + bg, 256, 128, function (ctx, w, h) { ctx.fillStyle = bg || "rgba(21,23,26,.85)"; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(8, 24, w - 16, 80, 18) : ctx.rect(8, 24, w - 16, 80); ctx.fill(); ctx.fillStyle = fg || "#fff"; ctx.font = "700 46px 'Barlow Condensed', Arial Narrow, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(text, w / 2, 64); }); }
  };

  // ---------- Sahne ----------
  function Stage(container, cfg) {
    this.container = container; this.cfg = cfg; this.p = cfg.params || {};
    this.r = rng((this.p.seed || 1) + 17);
    var canvas = document.createElement("canvas"); canvas.className = "race-gl"; this.canvas = canvas;
    this.renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(1.75, root.devicePixelRatio || 1));
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = T.PCFSoftShadowMap;
    this.renderer.outputEncoding = T.sRGBEncoding; this.renderer.toneMapping = T.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.0;
    this.scene = new T.Scene(); this.camera = new T.PerspectiveCamera(40, 16 / 9, 0.2, 400);
    if (root.VVCar3D.envFor) this.scene.environment = root.VVCar3D.envFor(this.renderer);
    this.env = new T.Group(); this.scene.add(this.env);
    this.turn = new T.Group(); this.scene.add(this.turn); // araç + üzerindeki decal'ler birlikte döner
    this.fx = new T.Group(); this.scene.add(this.fx);
    this.target = new T.Vector3(0, 2.2, 0); this.goalTarget = this.target.clone();
    this.az = 0.9; this.pol = 1.12; this.dist = 15; this.goalDist = 15; this.minDist = 6; this.maxDist = 30; this.minPol = 0.25; this.maxPol = 1.45;
    this.ray = new T.Raycaster(); this.ndc = new T.Vector2();
    this.particles = []; this.timeLeft = this.p.timeBudget || 40; this.timeBudget = this.timeLeft; this.elapsed = 0;
    this.paused = false; this.done = false; this.running = false; this.pointerDown = false; this.hoverHit = null; this.lastProg = -1;
    // Birinci şahıs modu: oyuncu aracın etrafında yürür, ekran ortasındaki nişangâhla çalışır
    if (cfg.fps) this.fps = { x: 0, z: 0, yaw: 0, pitch: -0.25, eye: 1.7, keys: {}, mv: { x: 0, y: 0 }, init: false, holding: false, reach: { wash: 2.9, paint: 3.6, repair: 3.4, inspect: 3.6 }[cfg.scene] || 4.5 };
    container.appendChild(canvas);
    var self = this;
    if (root.ResizeObserver) { this.ro = new ResizeObserver(function () { self.resize(); }); this.ro.observe(container); }
    this.resize(); this.bindPointer();
  }
  Stage.prototype.resize = function () {
    var w = this.container.clientWidth || 800, h = this.container.clientHeight || 450;
    this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.aspectBoost = Math.max(1, 1.45 / this.camera.aspect); // dar (dikey) ekranda kamera geri çekilir
  };
  // Araç: VVCar3D modeli, 0,1 ölçek; gövde ve boyalı parçalar işaretlenir
  Stage.prototype.buildCar = function (model, inst, brands, opts) {
    opts = opts || {};
    var car = root.VVCar3D.build(model, inst, brands); car.scale.setScalar(0.1);
    var grp = car.children[0], body = grp.children[0], paintMat = body.material;
    var painted = [], glass = [], wheels = [], tyres = [], meshes = [];
    car.traverse(function (o) { if (o.isMesh && !o.userData.blob) { o.castShadow = true; o.receiveShadow = true; meshes.push(o); if (o.material === paintMat) painted.push(o); else if (o.material && o.material.transparent) glass.push(o); } if (o.userData && o.userData.wheel) { wheels.push(o); if (o.children[0]) tyres.push(o.children[0]); } });
    car.position.y = opts.lift || 0;
    this.turn.add(car);
    this.car = car; this.carMeshes = meshes; this.painted = painted; this.glass = glass; this.wheels = wheels; this.tyres = tyres; this.bodyMesh = body; this.paintMat = paintMat;
    this.carSize = { L: car.userData.L * 0.1, W: car.userData.W * 0.1, H: car.userData.H * 0.1 };
    this.goalTarget.set(0, (opts.lift || 0) + this.carSize.H * 0.42, 0); this.target.copy(this.goalTarget);
    this.goalDist = this.dist = Math.max(13, this.carSize.L * 1.75); this.minDist = Math.max(6, this.carSize.L * 0.7); this.maxDist = this.carSize.L * 3.4;
    this.scene.updateMatrixWorld(true);
    return car;
  };
  // ---- Ortamlar ----
  function stdLights(env, opts) {
    opts = opts || {};
    env.add(new T.HemisphereLight(opts.sky || 0xe8eef8, opts.ground || 0x403830, opts.hemi || 0.6));
    var key = new T.DirectionalLight(opts.keyColor || 0xfff4e3, opts.key || 1.0); key.position.set(10, 18, 12); key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -18; key.shadow.camera.right = 18; key.shadow.camera.top = 18; key.shadow.camera.bottom = -18; key.shadow.camera.far = 80; key.shadow.bias = -0.0006; env.add(key);
    var rim = new T.DirectionalLight(opts.rimColor || 0x9ad1ff, opts.rim || 0.5); rim.position.set(-12, 8, -14); env.add(rim);
  }
  function floorTex(base, dark, grid) {
    return canvasTex(null, 256, 256, function (ctx, w, h) {
      ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
      for (var i = 0; i < 2000; i++) { ctx.fillStyle = "rgba(0,0,0," + Math.random() * 0.08 + ")"; ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
      if (grid) { ctx.strokeStyle = dark; ctx.lineWidth = 2; ctx.strokeRect(1, 1, w - 2, h - 2); }
    });
  }
  function ceilingLamp(env, w, d, x, y, z, color) { // yalnızca aşağı bakan parlak panel: yukarıdan bakınca görünmez
    var m = new T.Mesh(new T.PlaneGeometry(w, d), new T.MeshStandardMaterial({ color: 0xffffff, emissive: color || 0xfff6e0, emissiveIntensity: 1.4, side: T.FrontSide }));
    m.rotation.x = Math.PI / 2; m.position.set(x, y, z); env.add(m); return m;
  }
  function box(env, w, h, d, mat, x, y, z, ry) { var m = new T.Mesh(new T.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); if (ry) m.rotation.y = ry; m.castShadow = true; m.receiveShadow = true; env.add(m); return m; }
  Stage.prototype.floor = function (size, mat, shape) {
    var g = shape === "circle" ? new T.CircleGeometry(size, 56) : new T.PlaneGeometry(size, size);
    var f = new T.Mesh(g, mat); f.rotation.x = -Math.PI / 2; f.receiveShadow = true; this.env.add(f); return f;
  };
  Stage.prototype.backWalls = function (size, h, mat) { // arka ve sol duvar (kamera açık taraftan bakar)
    box(this.env, 0.4, h, size, mat, -size / 2, h / 2, 0); box(this.env, size, h, 0.4, mat, 0, h / 2, -size / 2);
  };
  Stage.prototype.envWash = function () {
    var env = this.env, tx = floorTex("#b9bdc2", "#8a8f96", true); tx.wrapS = tx.wrapT = T.RepeatWrapping; tx.repeat.set(6, 6);
    this.floor(34, new T.MeshStandardMaterial({ map: tx, roughness: 0.35, metalness: 0.15 }));
    // su birikintileri
    var puddle = new T.MeshStandardMaterial({ color: 0x7fa6c8, roughness: 0.05, metalness: 0.6, transparent: true, opacity: 0.55 });
    [[-4, 6, 3.5], [5, -5, 2.6], [-6, -4, 2]].forEach(function (q) { var p = new T.Mesh(new T.CircleGeometry(q[2], 24), puddle); p.rotation.x = -Math.PI / 2; p.position.set(q[0], 0.01, q[1]); p.scale.x = 1.5; env.add(p); });
    // ızgara kanal
    box(env, 30, 0.05, 0.9, new T.MeshStandardMaterial({ color: 0x3a3d44, roughness: 0.8 }), 0, 0.02, 7.5);
    // direkler ve hortum makarası
    var steel = new T.MeshStandardMaterial({ color: 0x6b7079, roughness: 0.5, metalness: 0.6 }), blue = new T.MeshStandardMaterial({ color: 0x1d6fd8, roughness: 0.5 });
    [[-9, -9], [9, -9]].forEach(function (q) { box(env, 0.4, 5, 0.4, steel, q[0], 2.5, q[1]); });
    box(env, 18.8, 0.3, 0.3, steel, 0, 5, -9);
    var reel = new T.Mesh(new T.TorusGeometry(0.9, 0.35, 10, 24), new T.MeshStandardMaterial({ color: 0x2b2f36 })); reel.position.set(-9, 3.4, -8.4); env.add(reel);
    var bucket = new T.Mesh(new T.CylinderGeometry(0.55, 0.45, 0.8, 16), blue); bucket.position.set(7.5, 0.4, 6); bucket.castShadow = true; env.add(bucket);
    var foam = new T.Mesh(new T.SphereGeometry(0.62, 12, 8), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 1 })); foam.scale.y = 0.4; foam.position.set(7.5, 0.82, 6); env.add(foam);
    var sign = new T.Mesh(new T.PlaneGeometry(6, 2.2), new T.MeshStandardMaterial({ map: TEX.label("OTO YIKAMA", "#1d6fd8", "#fff"), transparent: true })); sign.position.set(0, 6.4, -9.2); env.add(sign);
    stdLights(env, { sky: 0xdfe9ff, ground: 0x8a8f96, hemi: 0.75, key: 1.1 });
    this.scene.background = new T.Color(0x9ec5ea); this.scene.fog = new T.Fog(0x9ec5ea, 40, 120);
  };
  Stage.prototype.envBooth = function () {
    var env = this.env;
    this.floor(30, new T.MeshStandardMaterial({ map: (function () { var t = floorTex("#cfd3d6", "#9aa0a6", true); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(10, 10); return t; })(), roughness: 0.6 }));
    var wall = new T.MeshStandardMaterial({ color: 0xe9ecef, roughness: 0.9 }); this.backWalls(30, 7, wall);
    // tavan lambaları (yalnızca aşağı bakan parlak paneller)
    for (var i = -1; i <= 1; i++) ceilingLamp(env, 2, 10, i * 5, 9.5, 0);
    // duvar panelleri (filtre ızgaraları)
    var grill = new T.MeshStandardMaterial({ color: 0xb8bec5, roughness: 0.6, metalness: 0.3 });
    for (var k = 0; k < 4; k++) box(env, 0.2, 2.4, 4, grill, -14.8, 2.2, -9 + k * 6);
    // maskeleme kâğıdı rulosu, boya kovaları
    var roll = new T.Mesh(new T.CylinderGeometry(0.45, 0.45, 2.6, 16), new T.MeshStandardMaterial({ color: 0xd9c89a })); roll.rotation.z = Math.PI / 2; roll.position.set(-11, 0.45, 11); env.add(roll);
    [0xc8102e, 0x1d4ed8, 0xf2c230].forEach(function (c, i) { var can = new T.Mesh(new T.CylinderGeometry(0.35, 0.35, 0.7, 14), new T.MeshStandardMaterial({ color: c })); can.position.set(10 + i * 0.9, 0.35, 11); can.castShadow = true; env.add(can); });
    stdLights(env, { sky: 0xffffff, ground: 0x9aa0a6, hemi: 0.62, key: 0.85 });
    this.scene.background = new T.Color(0xd5d9dd); this.scene.fog = new T.Fog(0xd5d9dd, 36, 90);
  };
  Stage.prototype.envLift = function () {
    var env = this.env, L = this.carSize.L, W = this.carSize.W;
    var tx = floorTex("#6f6b63", "#4f4b45", true); tx.wrapS = tx.wrapT = T.RepeatWrapping; tx.repeat.set(8, 8);
    this.floor(32, new T.MeshStandardMaterial({ map: tx, roughness: 0.9 }));
    this.backWalls(32, 7, new T.MeshStandardMaterial({ color: 0xc9c4bb, roughness: 0.95 }));
    var red = new T.MeshStandardMaterial({ color: 0xb4121b, roughness: 0.4, metalness: 0.4 }), steel = new T.MeshStandardMaterial({ color: 0x5a5f66, roughness: 0.5, metalness: 0.6 });
    [-1, 1].forEach(function (sg) { box(env, 0.7, 4.6, 0.7, red, 0, 2.3, sg * (W / 2 + 1.6)); box(env, 0.9, 0.5, 0.5, red, 0, 4.4, sg * (W / 2 + 1.6)); });
    box(env, 1.2, 0.4, W + 3.2, red, 0, 4.4, 0);
    var armY = 1.25; [[-L * 0.28, -1], [-L * 0.28, 1], [L * 0.28, -1], [L * 0.28, 1]].forEach(function (a) { box(env, 1.6, 0.25, W / 2 + 1.2, steel, a[0], armY, a[1] * (W / 4 + 0.6)); box(env, 1.0, 0.2, 0.6, steel, a[0], armY + 0.2, a[1] * (W / 2 - 0.9)); });
    // takım arabası ve lastik rafı
    box(env, 2.2, 1.6, 1.1, red, -10, 0.8, -8); box(env, 2.3, 0.08, 1.2, steel, -10, 1.64, -8);
    for (var t = 0; t < 3; t++) { var tyre = new T.Mesh(new T.TorusGeometry(0.75, 0.3, 10, 20), new T.MeshStandardMaterial({ color: 0x1c1e22, roughness: 0.95 })); tyre.rotation.x = Math.PI / 2; tyre.position.set(10, 0.3 + t * 0.6, -9); tyre.castShadow = true; env.add(tyre); }
    for (var li = -1; li <= 1; li++) ceilingLamp(env, 0.6, 6, li * 6, 9.2, 0, 0xfff2d0);
    stdLights(env, { hemi: 0.6, key: 1.0 });
    var under = new T.PointLight(0xfff0d0, 0.9, 18); under.position.set(0, 0.6, 0); env.add(under);
    this.scene.background = new T.Color(0x1b1d22); this.scene.fog = new T.Fog(0x1b1d22, 40, 110);
  };
  Stage.prototype.envDyno = function () {
    var env = this.env, W = this.carSize.W;
    var tx = floorTex("#3a3d44", "#2a2d33", true); tx.wrapS = tx.wrapT = T.RepeatWrapping; tx.repeat.set(8, 8);
    this.floor(32, new T.MeshStandardMaterial({ map: tx, roughness: 0.5, metalness: 0.2 }));
    this.backWalls(32, 7, new T.MeshStandardMaterial({ color: 0x2f3340, roughness: 0.9 }));
    var steel = new T.MeshStandardMaterial({ color: 0x8a8f96, roughness: 0.35, metalness: 0.7 }), dark = new T.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.6 });
    // Çukur platform ve rulolar (arka tekerleklerin altında)
    box(env, 9, 0.3, W + 2.4, dark, 0, 0.15, 0);
    var rear = this.wheels.filter(function (w) { return !w.userData.wheel.front; }), rx = 0;
    if (rear.length) { var wp = new T.Vector3(); rear[0].getWorldPosition(wp); rx = wp.x; }
    this.rollers = [];
    for (var i = 0; i < 2; i++) { var roll = new T.Mesh(new T.CylinderGeometry(0.55, 0.55, W + 1.6, 28), steel); roll.rotation.x = Math.PI / 2; roll.position.set(rx + (i ? 1.1 : -1.1), 0.05, 0); env.add(roll); this.rollers.push(roll); }
    // Bağlama kayışları (ön tamponun iki yanından zemine)
    var strap = new T.MeshStandardMaterial({ color: 0xe8c15a, roughness: 0.8 }), fx0 = this.carSize.L / 2;
    [-1, 1].forEach(function (sg) { var st = box(env, 3.2, 0.05, 0.12, strap, fx0 + 1.4, 0.45, sg * (W / 2 - 0.4)); st.rotation.z = -0.32; });
    // Ekran
    this.dynoScreenTex = canvasTex(null, 512, 288, function (ctx, w, h) { ctx.fillStyle = "#0b0d12"; ctx.fillRect(0, 0, w, h); });
    var screen = new T.Mesh(new T.PlaneGeometry(8, 4.5), new T.MeshBasicMaterial({ map: this.dynoScreenTex })); screen.position.set(0, 4.2, -15.6); env.add(screen);
    box(env, 8.4, 4.9, 0.3, dark, 0, 4.2, -15.8);
    // Fan
    var fan = new T.Mesh(new T.CylinderGeometry(1.4, 1.4, 0.5, 24), dark); fan.rotation.x = Math.PI / 2; fan.position.set(this.carSize.L / 2 + 4, 1.6, 0); fan.rotation.z = Math.PI / 2; env.add(fan); this.fan = fan;
    stdLights(env, { sky: 0x9ab0ff, ground: 0x1a1a24, hemi: 0.5, key: 0.9, keyColor: 0xdfe8ff });
    this.scene.background = new T.Color(0x0e1016); this.scene.fog = new T.Fog(0x0e1016, 40, 110);
  };
  Stage.prototype.envInspect = function () {
    var env = this.env;
    this.floor(30, new T.MeshStandardMaterial({ color: 0x23262c, roughness: 0.25, metalness: 0.35 }));
    this.backWalls(30, 7, new T.MeshStandardMaterial({ color: 0x2b2f36, roughness: 0.9 }));
    var tube = new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xf4f7ff, emissiveIntensity: 1.8 });
    for (var i = -2; i <= 2; i++) ceilingLamp(env, 0.35, 9, i * 3.2, 9, 0, 0xf4f7ff);
    // yan ışık direkleri
    [-1, 1].forEach(function (sg) { box(env, 0.25, 4.5, 0.25, new T.MeshStandardMaterial({ color: 0x4a4e57 }), sg * 9, 2.25, 6); var head = new T.Mesh(new T.BoxGeometry(1.2, 0.8, 0.4), tube); head.position.set(sg * 9, 4.6, 6); head.rotation.y = -sg * 0.6; env.add(head); });
    var board = new T.Mesh(new T.PlaneGeometry(4.5, 2.6), new T.MeshStandardMaterial({ map: TEX.label("EKSPERTİZ", "#f1efe9", "#15171a") })); board.position.set(-14.7, 4, 4); board.rotation.y = Math.PI / 2; env.add(board);
    stdLights(env, { sky: 0xffffff, ground: 0x23262c, hemi: 0.7, key: 1.15, rim: 0.7 });
    this.scene.background = new T.Color(0x15171c); this.scene.fog = null;
  };
  Stage.prototype.envShowroom = function () {
    var env = this.env;
    this.floor(36, new T.MeshStandardMaterial({ color: 0x1f2229, roughness: 0.12, metalness: 0.65 }));
    var glassWall = new T.MeshStandardMaterial({ color: 0xcfe3ff, emissive: 0xbcd6ff, emissiveIntensity: 0.55, transparent: true, opacity: 0.85 });
    box(env, 0.3, 8, 36, glassWall, -18, 4, 0);
    var frame = new T.MeshStandardMaterial({ color: 0x3a3d44, roughness: 0.5, metalness: 0.5 });
    for (var i = -3; i <= 3; i++) box(env, 0.4, 8, 0.4, frame, -17.9, 4, i * 5);
    box(env, 36, 8, 0.3, new T.MeshStandardMaterial({ color: 0xf1efe9, roughness: 0.9 }), 0, 4, -18);
    var plat = new T.Mesh(new T.CylinderGeometry(7.4, 7.6, 0.3, 48), new T.MeshStandardMaterial({ color: 0xe8e4d8, roughness: 0.35 })); plat.position.y = 0.15; plat.receiveShadow = true; env.add(plat);
    var ring = new T.Mesh(new T.TorusGeometry(7.5, 0.1, 8, 64), new T.MeshStandardMaterial({ color: 0xe8c15a, emissive: 0x8a6a1a, emissiveIntensity: 0.6 })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.32; env.add(ring);
    this.turn.position.y = 0.3;
    // spotlar
    [[-5, 7, 5], [5, 7, 5], [0, 7, -6]].forEach(function (q) { var sp = new T.SpotLight(0xfff2d8, 0.9, 40, 0.5, 0.5); sp.position.set(q[0], q[1], q[2]); sp.target.position.set(0, 1, 0); env.add(sp); env.add(sp.target); var h = new T.Mesh(new T.CylinderGeometry(0.3, 0.45, 0.5, 12), frame); h.position.set(q[0], q[1], q[2]); env.add(h); });
    // masa ve bitki
    box(env, 3, 0.1, 1.2, new T.MeshStandardMaterial({ color: 0x8a6a4f, roughness: 0.7 }), 11, 1.1, -12); box(env, 2.6, 1.05, 0.9, frame, 11, 0.55, -12);
    var pot = new T.Mesh(new T.CylinderGeometry(0.5, 0.4, 0.9, 12), new T.MeshStandardMaterial({ color: 0xb5651d })); pot.position.set(14, 0.45, 10); env.add(pot);
    var leaf = new T.Mesh(new T.SphereGeometry(0.9, 10, 8), new T.MeshStandardMaterial({ color: 0x2f7d4f, roughness: 0.9 })); leaf.position.set(14, 1.7, 10); leaf.scale.y = 1.4; leaf.castShadow = true; env.add(leaf);
    var poster = new T.Mesh(new T.PlaneGeometry(5, 3), new T.MeshStandardMaterial({ map: TEX.label("VELOCITY VAULT", "#c46a1a", "#f4f1ea") })); poster.position.set(4, 4.2, -17.8); env.add(poster);
    stdLights(env, { sky: 0xe8eef8, ground: 0x1f2229, hemi: 0.55, key: 0.8 });
    this.scene.background = new T.Color(0x0f1115); this.scene.fog = new T.Fog(0x0f1115, 50, 120);
  };
  Stage.prototype.envStudio = function () {
    var env = this.env;
    this.floor(16, new T.MeshStandardMaterial({ color: 0x2a2d35, roughness: 0.4, metalness: 0.3 }), "circle");
    // kavisli fon
    var cyc = new T.Mesh(new T.CylinderGeometry(16, 16, 10, 48, 1, true, Math.PI * 0.55, Math.PI * 1.1), new T.MeshStandardMaterial({ color: 0xd9d6cf, roughness: 0.95, side: T.BackSide })); cyc.position.y = 5; env.add(cyc);
    var soft = new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 1.2 });
    [[-7, 5, 7, -0.8], [8, 4, 6, 0.9]].forEach(function (q) { var p = new T.Mesh(new T.PlaneGeometry(3, 2.2), soft); p.position.set(q[0], q[1], q[2]); p.lookAt(0, 1.5, 0); env.add(p); });
    var ringL = new T.Mesh(new T.TorusGeometry(1.1, 0.08, 8, 40), soft); ringL.position.set(0, 3.2, 10); env.add(ringL);
    stdLights(env, { sky: 0xffffff, ground: 0x2a2d35, hemi: 0.7, key: 1.0, rim: 0.6 });
    this.scene.background = new T.Color(0x17181c); this.scene.fog = null;
  };

  // ---- İşaretçi ve kamera ----
  Stage.prototype.bindPointer = function () {
    var self = this, c = this.canvas, drag = null, pinch = null;
    c.style.touchAction = "none";
    this.onDown = function (e) {
      if (self.done) return;
      if (self.fps && e.pointerType === "mouse" && !self.locked()) { try { c.requestPointerLock(); } catch (er) {} }
      if (self.fps && self.locked()) { self.fps.holding = true; }
      var hit = self.pick(e);
      var tool = self.game && self.game.usesTool && hit;
      drag = { x: e.clientX, y: e.clientY, id: e.pointerId, tool: !!tool, moved: 0, t: performance.now() };
      try { c.setPointerCapture(e.pointerId); } catch (_) {} self.pointerDown = true;
      if (self.game && self.game.pointer) self.game.pointer("down", hit, e, { tool: !!tool });
    };
    this.onMove = function (e) {
      var hit = self.pick(e); self.hoverHit = hit; self.lastPointer = { x: e.clientX, y: e.clientY };
      if (self.fps && self.locked()) { self.look(e.movementX || 0, e.movementY || 0); self.fps.moveAmt = (self.fps.moveAmt || 0) + Math.abs(e.movementX || 0) + Math.abs(e.movementY || 0); }
      if (drag && e.pointerId === drag.id) {
        var lk = self.fps && self.locked(), dx = lk ? (e.movementX || 0) : e.clientX - drag.x, dy = lk ? (e.movementY || 0) : e.clientY - drag.y, now = performance.now(), dt = Math.max(1, now - drag.t) / 1000;
        drag.moved += Math.abs(dx) + Math.abs(dy);
        if (!drag.tool) { if (self.fps) { if (!lk) self.look(dx * 1.6, dy * 1.6); } else { self.az -= dx * 0.006; self.pol = clamp(self.pol - dy * 0.005, self.minPol, self.maxPol); } }
        var speed = Math.hypot(dx, dy) / dt; // px/sn
        drag.x = e.clientX; drag.y = e.clientY; drag.t = now;
        if (self.game && self.game.pointer) self.game.pointer("move", hit, e, { tool: drag.tool, down: true, speed: speed });
      } else if (self.game && self.game.pointer) self.game.pointer("move", hit, e, { down: false, speed: 0 });
    };
    this.onUp = function (e) {
      if (self.fps) self.fps.holding = false;
      if (drag && e.pointerId === drag.id) { var click = drag.moved < 8; var hit = self.pick(e); if (self.game && self.game.pointer) self.game.pointer("up", hit, e, { click: click, tool: drag.tool }); drag = null; }
      self.pointerDown = false;
    };
    c.addEventListener("pointerdown", this.onDown); c.addEventListener("pointermove", this.onMove); c.addEventListener("pointerup", this.onUp); c.addEventListener("pointercancel", this.onUp);
    this.onWheel = function (e) { e.preventDefault(); if (self.fps) { self.fps.eye = clamp(self.fps.eye - e.deltaY * 0.002 * (self.fps.k || 1), 0.6 * (self.fps.k || 1), 3.8 * (self.fps.k || 1)); return; } self.goalDist = clamp(self.goalDist * (1 + e.deltaY * 0.0012), self.minDist, self.maxDist); };
    c.addEventListener("wheel", this.onWheel, { passive: false });
    c.addEventListener("touchstart", function (e) { if (e.touches.length === 2) { pinch = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); drag = null; } }, { passive: true });
    c.addEventListener("touchmove", function (e) { if (e.touches.length === 2 && pinch) { var d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); self.goalDist = clamp(self.goalDist * pinch / d, self.minDist, self.maxDist); pinch = d; } }, { passive: true });
    c.addEventListener("touchend", function () { pinch = null; });
    this.onKey = function (e) {
      if (self.done) return;
      var k = e.key.toLowerCase(), down = e.type === "keydown";
      if (self.fps && ["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright", "shift", "q", "z"].indexOf(k) >= 0) { self.fps.keys[k] = down; if (k.indexOf("arrow") === 0) e.preventDefault(); return; }
      if (self.fps && (k === "e" || k === "f")) { if (down && !self.keyHeld2) { self.keyHeld2 = true; self.fpsUse(true); } else if (!down) { self.keyHeld2 = false; self.fpsUse(false); } return; }
      if (k === " " || k === "enter") { e.preventDefault(); if (self.game && self.game.action) { if (down && !self.keyHeld) { self.keyHeld = true; self.game.action(true); } else if (!down) { self.keyHeld = false; self.game.action(false); } } }
      if (down && (k === "arrowleft" || k === "a")) self.turnBy(-0.35);
      if (down && (k === "arrowright" || k === "d")) self.turnBy(0.35);
      if (down && k === "escape" && self.cfg.onPause) self.cfg.onPause();
    };
    root.addEventListener("keydown", this.onKey); root.addEventListener("keyup", this.onKey);
  };
  Stage.prototype.turnBy = function (a) { if (this.game && this.game.fixedCar) { this.az += a; return; } this.turnGoal = (this.turnGoal || 0) + a; };
  Stage.prototype.locked = function () { return document.pointerLockElement === this.canvas; };
  Stage.prototype.setNdc = function (e) {
    var rect = this.canvas.getBoundingClientRect(); if (!rect.width) return false;
    if (!e || (this.fps && (this.locked() || this.fps.center))) this.ndc.set(0, 0);
    else this.ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    return true;
  };
  Stage.prototype.pick = function (e) {
    if (!this.setNdc(e)) return null;
    this.ray.setFromCamera(this.ndc, this.camera);
    var hits = this.ray.intersectObjects(this.carMeshes || [], false);
    if (!hits.length) return null;
    if (this.fps && hits[0].distance > this.fps.reach) { this.outOfReach = true; return null; } this.outOfReach = false;
    var h = hits[0], n = new T.Vector3();
    if (h.face) n.copy(h.face.normal).transformDirection(h.object.matrixWorld); else n.set(0, 1, 0);
    return { point: h.point.clone(), normal: n, object: h.object, distance: h.distance };
  };
  Stage.prototype.pickObjects = function (e, objs) {
    if (!this.setNdc(e)) return null;
    this.ray.setFromCamera(this.ndc, this.camera); var hits = this.ray.intersectObjects(objs, true);
    if (hits.length && this.fps && hits[0].distance > this.fps.reach + 1) { this.outOfReach = true; return null; }
    return hits.length ? hits[0] : null;
  };
  // ---- Birinci şahıs: bakış, yürüme, kullanma ----
  Stage.prototype.look = function (dx, dy) { var f = this.fps; if (!f) return; f.yaw += dx * 0.0024; f.pitch = clamp(f.pitch - dy * 0.0022, -1.3, 1.2); };
  Stage.prototype.fpsUse = function (on) { // ekran ortasıyla "tıkla / basılı tut"
    if (!this.fps || this.done) return;
    var hit = this.pick(null), g = this.game, tool = !!(g && g.usesTool && hit);
    if (on) { this.fps.holding = true; this.fps.useTool = tool; this.pointerDown = true; if (g && g.pointer) g.pointer("down", hit, null, { tool: tool }); }
    else { this.fps.holding = false; this.pointerDown = false; if (g && g.pointer) g.pointer("up", hit, null, { click: true, tool: this.fps.useTool }); this.fps.useTool = false; }
  };
  Stage.prototype.fpsStep = function (dt) {
    var f = this.fps, k = f.keys, L = this.carSize ? this.carSize.L : 4.5, Wd = this.carSize ? this.carSize.W : 1.9;
    if (!f.k) { f.k = clamp(L / 4.6, 0.8, 3); f.eye = 1.7 * f.k; f.reach0 = f.reach0 || f.reach; f.reach = f.reach0 * f.k; }
    if (!f.init) { f.init = true; var a = this.cfg.scene === "dyno" ? 2.3 : 0.75, r0 = L * 0.5 + 2.4 * f.k; f.x = Math.cos(a) * r0; f.z = Math.sin(a) * r0; f.yaw = Math.atan2(-f.z, -f.x); f.pitch = -0.22; }
    var fw = (k.w || k.arrowup ? 1 : 0) - (k.s || k.arrowdown ? 1 : 0) - f.mv.y, sd = (k.d || k.arrowright ? 1 : 0) - (k.a || k.arrowleft ? 1 : 0) + f.mv.x, ln = Math.hypot(fw, sd);
    if (ln > 1) { fw /= ln; sd /= ln; }
    var sp = (k.shift ? 4.2 : 2.4) * f.k, cy = Math.cos(f.yaw), sy = Math.sin(f.yaw);
    f.x += (cy * fw - sy * sd) * sp * dt; f.z += (sy * fw + cy * sd) * sp * dt;
    if (k.q) f.eye = Math.min(3.8 * f.k, f.eye + dt * 1.2 * f.k); if (k.z) f.eye = Math.max(0.6 * f.k, f.eye - dt * 1.2 * f.k);
    // araç (lift'te altına girilebilir) ve oda sınırları
    var hx = L / 2 + 0.45 * f.k, hz = Wd / 2 + 0.45 * f.k, lifted = this.cfg.scene === "repair" && f.eye < 1.5 * f.k;
    if (!lifted && Math.abs(f.x) < hx && Math.abs(f.z) < hz) { if (hx - Math.abs(f.x) < hz - Math.abs(f.z)) f.x = Math.sign(f.x || 1) * hx; else f.z = Math.sign(f.z || 1) * hz; }
    f.x = clamp(f.x, -14, 14); f.z = clamp(f.z, -14, 14);
    var bob = ln > 0.1 ? Math.sin(this.elapsed * (k.shift ? 12 : 8)) * 0.03 * f.k : 0;
    this.camera.position.set(f.x, f.eye + bob, f.z);
    var cp = Math.cos(f.pitch); this.camera.lookAt(f.x + Math.cos(f.yaw) * cp, f.eye + bob + Math.sin(f.pitch), f.z + Math.sin(f.yaw) * cp);
    if (this.camera.fov !== 62) { this.camera.fov = 62; this.camera.updateProjectionMatrix(); }
    // fotoğraf işi kamera açısını yörünge değerlerinden puanlar: birinci şahıs konumdan türet
    var tx = this.goalTarget.x, ty = this.goalTarget.y, tz = this.goalTarget.z, dx = f.x - tx, dy = f.eye - ty, dz = f.z - tz, dd = Math.hypot(dx, dy, dz);
    this.az = Math.atan2(dz, dx); this.dist = this.goalDist = dd / (this.aspectBoost || 1); this.pol = Math.acos(clamp(dy / dd, -1, 1));
    // basılı tutarken alet çalışmaya devam eder (fare hareketsiz olsa da)
    if (f.holding && this.game && this.game.usesTool && this.game.pointer) { var hit = this.pick(null); this.game.pointer("move", hit, null, { down: true, tool: !!hit, speed: 450 + (f.moveAmt || 0) * 25 }); }
    else if (this.game && this.game.pointer && this.game.usesTool) { var hv = this.pick(null); this.game.pointer("move", hv, null, { down: false, speed: 0 }); }
    f.moveAmt = 0;
  };
  Stage.prototype.toScreen = function (v) { // test/hata ayıklama: ekran konumu + görünürlük (kadraj ve araç gövdesi tarafından örtülme)
    var rect = this.canvas.getBoundingClientRect(), p = v.clone().project(this.camera);
    var out = { x: rect.left + (p.x + 1) / 2 * rect.width, y: rect.top + (1 - p.y) / 2 * rect.height, visible: p.z < 1 && Math.abs(p.x) < 1 && Math.abs(p.y) < 1 };
    if (out.visible && this.carMeshes) { var dir = v.clone().sub(this.camera.position), dist = dir.length(); this.ray.set(this.camera.position, dir.normalize()); var hits = this.ray.intersectObjects(this.carMeshes, false); if (hits.length && hits[0].distance < dist - 0.15) out.visible = false; }
    return out;
  };
  // Yüzey örnekleme: rastgele yönlerden araç merkezine ışın; gövde üstündeki noktalar
  Stage.prototype.samplePoints = function (count, filter, opts) {
    opts = opts || {};
    var r = this.r, out = [], tries = 0, center = new T.Vector3(); this.car.getWorldPosition(center); center.y += this.carSize.H * 0.45;
    var objs = (opts.objects || this.carMeshes), ray = new T.Raycaster(), minSep = opts.minSep || 0.9;
    while (out.length < count && tries < count * 60) {
      tries++;
      var u = r(), v = r(), th = u * Math.PI * 2, ph = Math.acos(1 - 2 * v); // küre üzerinde düzgün
      var dir = new T.Vector3(Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th));
      if (dir.y < (opts.minY === undefined ? -0.05 : opts.minY)) continue; // alt taraf hariç
      if (opts.maxY !== undefined && dir.y > opts.maxY) continue;
      var origin = center.clone().add(dir.clone().multiplyScalar(30));
      ray.set(origin, dir.clone().negate());
      var hits = ray.intersectObjects(objs, false); if (!hits.length) continue;
      var h = hits[0]; if (filter && !filter(h.object, h)) continue;
      var n = new T.Vector3(); if (h.face) n.copy(h.face.normal).transformDirection(h.object.matrixWorld); else n.set(0, 1, 0);
      var ok = true; for (var i = 0; i < out.length; i++) if (out[i].point.distanceTo(h.point) < minSep) { ok = false; break; }
      if (!ok) continue;
      out.push({ point: h.point.clone(), normal: n, object: h.object });
    }
    return out;
  };
  // Decal: yüzeye yapışan, normal yönüne bakan düzlem; turn grubuna bağlanır (araçla döner)
  Stage.prototype.addDecal = function (point, normal, size, texture, color, opacity, opts) {
    opts = opts || {};
    var mat = new T.MeshBasicMaterial({ map: texture, transparent: true, opacity: opacity === undefined ? 1 : opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: T.DoubleSide });
    if (color) mat.color = new T.Color(color).convertSRGBToLinear();
    var m = new T.Mesh(new T.PlaneGeometry(size, opts.h || size), mat);
    m.position.copy(point).add(normal.clone().multiplyScalar(opts.offset || 0.03));
    if (opts.upright) { // uzun ekseni dünya aşağı yönüne hizala (akma)
      var n = normal.clone().normalize(), up = new T.Vector3(0, 1, 0); up.sub(n.clone().multiplyScalar(up.dot(n))); if (up.lengthSq() < 1e-4) up.set(1, 0, 0); up.normalize();
      var right = new T.Vector3().crossVectors(up, n); var mtx = new T.Matrix4().makeBasis(right, up, n); m.quaternion.setFromRotationMatrix(mtx);
    } else { m.lookAt(point.clone().add(normal)); m.rotateZ(opts.rot === undefined ? this.r() * Math.PI * 2 : opts.rot); }
    m.renderOrder = 2; this.scene.add(m); this.turn.attach(m);
    return m;
  };
  Stage.prototype.sprite = function (texture, size, color) {
    var s = new T.Sprite(new T.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, color: color || 0xffffff })); s.scale.set(size, size, 1); return s;
  };
  Stage.prototype.burst = function (pos, n, opts) {
    opts = opts || {};
    for (var i = 0; i < n; i++) {
      var s = this.sprite(opts.texture || TEX.soft(), opts.size || 0.3, opts.color); s.material.opacity = opts.opacity || 0.9;
      s.position.copy(pos).add(new T.Vector3((this.r() - 0.5) * 0.4, (this.r() - 0.5) * 0.4, (this.r() - 0.5) * 0.4));
      var v = new T.Vector3((this.r() - 0.5) * (opts.spread || 1.2), (opts.up === undefined ? 0.8 : opts.up) + this.r() * 0.6, (this.r() - 0.5) * (opts.spread || 1.2));
      if (opts.dir) v.add(opts.dir.clone().multiplyScalar(opts.dirSpeed || 2));
      this.fx.add(s); this.particles.push({ s: s, v: v, life: opts.life || 0.7, t: 0, grow: opts.grow || 0, gravity: opts.gravity === undefined ? -1.2 : opts.gravity });
    }
  };
  Stage.prototype.updateParticles = function (dt) {
    for (var i = this.particles.length - 1; i >= 0; i--) {
      var p = this.particles[i]; p.t += dt; if (p.t >= p.life) { this.fx.remove(p.s); p.s.material.dispose(); this.particles.splice(i, 1); continue; }
      p.v.y += p.gravity * dt; p.s.position.addScaledVector(p.v, dt); var k = 1 - p.t / p.life; p.s.material.opacity = k * 0.9; if (p.grow) p.s.scale.multiplyScalar(1 + p.grow * dt);
    }
  };
  // ---- Döngü ----
  Stage.prototype.start = function () {
    var self = this; this.running = true; this.last = performance.now();
    function loop(t) {
      if (!self.running) return;
      var dt = Math.min(0.05, (t - self.last) / 1000); self.last = t;
      if (!self.paused) self.step(dt);
      self.renderer.render(self.scene, self.camera);
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
  };
  Stage.prototype.step = function (dt) {
    var g = this.game;
    if (!this.done) {
      this.elapsed += dt;
      if (g.timeLimited !== false) { this.timeLeft -= dt; if (this.timeLeft <= 0) { this.timeLeft = 0; if (g.timeUp) g.timeUp(); else this.finish(g.progress(), {}); } }
      if (g.update) g.update(dt);
    } else if (g.updateDone) g.updateDone(dt);
    // turn (araç döndürme) yumuşatma
    if (this.turnGoal !== undefined) { var d = this.turnGoal - this.turn.rotation.y; this.turn.rotation.y += d * Math.min(1, dt * 6); }
    if (g.autoTurn && !this.pointerDown) this.turn.rotation.y += dt * g.autoTurn;
    this.updateParticles(dt);
    // kamera
    if (this.fps) this.fpsStep(dt);
    else {
    this.target.lerp(this.goalTarget, 1 - Math.pow(0.002, dt)); this.dist += (this.goalDist - this.dist) * (1 - Math.pow(0.002, dt));
    var dd = this.dist * (this.aspectBoost || 1);
    var x = this.target.x + dd * Math.sin(this.pol) * Math.cos(this.az), z = this.target.z + dd * Math.sin(this.pol) * Math.sin(this.az), y = this.target.y + dd * Math.cos(this.pol);
    this.camera.position.set(x, Math.max(0.5, y), z); this.camera.lookAt(this.target);
    }
    // HUD geri bildirimi (~12 Hz)
    this.hudT = (this.hudT || 0) + dt;
    if (this.hudT > 0.08 && this.cfg.onProgress) { this.hudT = 0; this.cfg.onProgress({ timeLeft: this.timeLeft, timeBudget: this.timeBudget, progress: g.progress ? g.progress() : 0, label: g.label || "", hint: g.hint || "", stat: g.stat ? g.stat() : "" }); }
  };
  Stage.prototype.finish = function (quality, detail) {
    if (this.done) return; this.done = true; this.quality = clamp(quality, 0, 1);
    var self = this; if (this.game.onFinish) this.game.onFinish(this.quality);
    setTimeout(function () { if (self.cfg.onDone) self.cfg.onDone({ quality: self.quality, detail: detail || {} }); }, 350);
  };
  Stage.prototype.dispose = function () {
    this.running = false;
    var c = this.canvas; c.removeEventListener("pointerdown", this.onDown); c.removeEventListener("pointermove", this.onMove); c.removeEventListener("pointerup", this.onUp); c.removeEventListener("pointercancel", this.onUp); c.removeEventListener("wheel", this.onWheel);
    root.removeEventListener("keydown", this.onKey); root.removeEventListener("keyup", this.onKey);
    if (this.locked() && document.exitPointerLock) document.exitPointerLock();
    if (this.ro) this.ro.disconnect();
    if (this.game && this.game.dispose) this.game.dispose();
    this.scene.traverse(function (o) { if (o.geometry) o.geometry.dispose(); if (o.material && !o.userData.sharedMat) { (Array.isArray(o.material) ? o.material : [o.material]).forEach(function (m) { if (m.map && !m.map.vvCached) m.map.dispose(); m.dispose(); }); } });
    this.renderer.dispose();
    if (c.parentNode) c.parentNode.removeChild(c);
  };

  // ---------- Oyun 1: Yıkama ----------
  function WashGame(st, cfg) {
    this.st = st; this.cfg = cfg; this.usesTool = true; this.label = "temizlik"; this.hint = "Süngeri kirli yerlerde sürükle. Aracı döndürmek için boşluğa sürükle ya da ← → tuşları.";
    var p = st.p, lvl = p.level || 1, diff = p.diff || 1;
    this.radius = 1.1 + 0.12 * (lvl - 1); this.power = 1.4 + 0.14 * (lvl - 1);
    var count = p.spots || (10 + diff * 4), pts = st.samplePoints(count, null, { minSep: 1.0 });
    this.dirt = pts.map(function (q, i) { var kind = st.r() < 0.07 + diff * 0.03 ? "tar" : st.r() < 0.55 ? "mud" : "dust"; var size = kind === "dust" ? 1.5 + st.r() * 0.8 : 0.9 + st.r() * 0.6; var tex = kind === "tar" ? TEX.tar() : kind === "mud" ? TEX.mud(i % 3) : TEX.dust(); var h0 = kind === "tar" ? 2.2 : kind === "mud" ? 1.2 : 0.8; return { mesh: st.addDecal(q.point, q.normal, size, tex, null, 1), h: h0, h0: h0, kind: kind, wp: new T.Vector3() }; });
    this.total = this.dirt.reduce(function (s, d) { return s + d.h0; }, 0);
    // Sünger
    var sp = new T.Group(); var body = new T.Mesh(new T.BoxGeometry(0.9, 0.34, 0.62), new T.MeshStandardMaterial({ color: 0xf2c230, roughness: 0.9 })); body.castShadow = true; sp.add(body);
    var foam = new T.Mesh(new T.SphereGeometry(0.5, 12, 8), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true, opacity: 0.85 })); foam.scale.set(1.1, 0.35, 0.8); foam.position.y = -0.1; sp.add(foam);
    sp.visible = false; st.scene.add(sp); this.sponge = sp; this.foamT = 0;
  }
  WashGame.prototype.progress = function () { var left = this.dirt.reduce(function (s, d) { return s + Math.max(0, d.h); }, 0); return this.total ? 1 - left / this.total : 1; };
  WashGame.prototype.stat = function () { return this.dirt.filter(function (d) { return d.h > 0; }).length + " leke kaldı"; };
  WashGame.prototype.pointer = function (kind, hit, e, info) {
    var st = this.st;
    if (hit && !st.done) { this.sponge.visible = true; this.sponge.position.copy(hit.point).add(hit.normal.clone().multiplyScalar(0.18)); this.sponge.lookAt(hit.point.clone().add(hit.normal)); this.sponge.rotateX(Math.PI / 2); } else this.sponge.visible = false;
    if (kind === "move" && info.down && info.tool && hit) this.scrub(hit, info.speed);
    if (kind === "down" && hit && info.tool) this.scrub(hit, 400);
  };
  WashGame.prototype.scrub = function (hit, speed) {
    var st = this.st, dt = 1 / 60, k = this.power * (0.35 + Math.min(1.3, speed / 900)) * dt * 5.5, R = this.radius, any = false;
    for (var i = 0; i < this.dirt.length; i++) {
      var d = this.dirt[i]; if (d.h <= 0) continue; d.mesh.getWorldPosition(d.wp); var dist = d.wp.distanceTo(hit.point);
      if (dist < R + (d.kind === "dust" ? 0.5 : 0.2)) { d.h -= k * (1 - dist / (R + 0.6) * 0.5) * (d.kind === "tar" ? 0.7 : 1); any = true; d.mesh.material.opacity = clamp(d.h / d.h0, 0, 1) * (d.kind === "dust" ? 0.9 : 1); if (d.h <= 0) { this.st.turn.remove(d.mesh); d.mesh.material.dispose(); st.burst(hit.point, 6, { size: 0.35, up: 1.2, spread: 1.4, life: 0.8, gravity: -0.6 }); } }
    }
    this.foamT += dt; if (this.foamT > 0.07) { this.foamT = 0; st.burst(hit.point.clone().add(hit.normal.clone().multiplyScalar(0.2)), any ? 3 : 1, { size: 0.22 + st.r() * 0.2, up: 0.5, spread: 0.9, life: 0.55, gravity: -0.4 }); }
    if (this.progress() >= 0.995) st.finish(0.95 + 0.05 * clamp(st.timeLeft / (st.timeBudget * 0.3), 0, 1), { spots: this.dirt.length });
  };
  WashGame.prototype.timeUp = function () { this.st.finish(this.progress() * 0.95, { spots: this.dirt.length }); };
  WashGame.prototype.update = function () {};
  WashGame.prototype.onFinish = function () { this.sponge.visible = false; this.autoTurn = 0.4; var st = this.st; this.dirt.forEach(function (d) { if (d.h > 0) { d.h = 0; st.turn.remove(d.mesh); } }); st.burst(new T.Vector3(0, st.carSize.H * 0.6, 0), 24, { size: 0.5, up: 1.6, spread: 4, life: 1.2, gravity: -0.5, grow: 0.5 }); };
  WashGame.prototype.debug = function () { var st = this.st; return { kind: "wash", targets: this.dirt.filter(function (d) { return d.h > 0; }).map(function (d) { d.mesh.getWorldPosition(d.wp); return st.toScreen(d.wp); }), progress: this.progress() }; };

  // ---------- Oyun 2: Boya ----------
  function PaintGame(st, cfg) {
    this.st = st; this.cfg = cfg; this.usesTool = true; this.label = "kaplama"; this.hint = "Tabancayı boyalı yüzeylerde eşit hızla gezdir. Aynı yerde fazla durursan boya akar!";
    var p = st.p, lvl = p.level || 1, diff = p.diff || 1;
    this.color = p.paintTo || "#c8102e"; this.radius = 1.25 + 0.1 * (lvl - 1); this.power = 1.0 + 0.1 * (lvl - 1); this.runAt = 1.35 + 0.1 * (lvl - 1) - 0.08 * (diff - 1);
    // Astar: boyalı parçalar gri olur
    this.primer = new T.MeshStandardMaterial({ color: 0x55585d, roughness: 0.9, metalness: 0.05 });
    var self = this; st.painted.forEach(function (m) { m.material = self.primer; });
    var count = p.points || (24 + diff * 6), painted = st.painted;
    var pts = st.samplePoints(count, function (o) { return painted.indexOf(o) >= 0; }, { minSep: 0.95, objects: painted });
    this.pts = pts.map(function (q) { return { q: q, coat: 0, run: false, mesh: st.addDecal(q.point, q.normal, 1.5, TEX.soft(), self.color, 0), wp: new T.Vector3() }; });
    this.runs = 0; this.sprayT = 0;
    // Tabanca
    var gun = new T.Group(); var gm = new T.MeshStandardMaterial({ color: 0x2b2f36, roughness: 0.5, metalness: 0.5 });
    var cup = new T.Mesh(new T.CylinderGeometry(0.22, 0.26, 0.5, 14), new T.MeshStandardMaterial({ color: new T.Color(this.color).convertSRGBToLinear(), roughness: 0.4 })); cup.position.set(0, 0.45, 0); gun.add(cup);
    var bodyM = new T.Mesh(new T.BoxGeometry(0.5, 0.3, 0.3), gm); gun.add(bodyM); var grip = new T.Mesh(new T.BoxGeometry(0.22, 0.55, 0.26), gm); grip.position.set(-0.15, -0.35, 0); grip.rotation.z = 0.25; gun.add(grip);
    var nozzle = new T.Mesh(new T.CylinderGeometry(0.08, 0.1, 0.3, 10), gm); nozzle.rotation.z = Math.PI / 2; nozzle.position.set(0.38, 0, 0); gun.add(nozzle);
    gun.visible = false; st.scene.add(gun); this.gun = gun;
  }
  PaintGame.prototype.covered = function () { return this.pts.filter(function (p) { return p.coat >= 0.85; }).length; };
  PaintGame.prototype.progress = function () { return this.pts.length ? this.covered() / this.pts.length : 1; };
  PaintGame.prototype.stat = function () { return this.covered() + " / " + this.pts.length + " bölge" + (this.runs ? " · " + this.runs + " akma" : ""); };
  PaintGame.prototype.pointer = function (kind, hit, e, info) {
    if (hit && !this.st.done) { this.gun.visible = true; var pos = hit.point.clone().add(hit.normal.clone().multiplyScalar(1.5)); this.gun.position.copy(pos); this.gun.lookAt(hit.point); this.gun.rotateY(-Math.PI / 2); } else this.gun.visible = false;
    this.spraying = (kind === "down" || (kind === "move" && info.down)) && info.tool && !!hit; this.sprayHit = hit;
    if (kind === "up") this.spraying = false;
  };
  PaintGame.prototype.update = function (dt) {
    if (!this.spraying || !this.sprayHit || this.st.done) return;
    var st = this.st, hit = this.sprayHit, R = this.radius, k = this.power * dt * 1.9, any = false, self = this;
    for (var i = 0; i < this.pts.length; i++) {
      var p = this.pts[i]; if (p.run) continue; p.mesh.getWorldPosition(p.wp); var d = p.wp.distanceTo(hit.point);
      if (d < R) {
        var f = 1 - (d / R) * 0.6; p.coat += k * f; any = true;
        p.mesh.material.opacity = clamp(p.coat, 0, 1);
        if (p.coat > this.runAt) { p.run = true; this.runs++; var n = p.q.normal; if (Math.abs(n.y) < 0.75) { var drip = st.addDecal(p.q.point, n, 0.5, TEX.drip(), shade(this.color, -0.25), 0.95, { upright: true, h: 1.5, offset: 0.05 }); drip.position.y -= 0.6; } this.hint = "Akma oldu! Tabancayı hareket ettir, aynı yerde durma."; }
      }
    }
    this.sprayT += dt; if (this.sprayT > 0.05) { this.sprayT = 0; var nz = this.gun.position.clone(); st.burst(nz, 3, { size: 0.28, color: new T.Color(this.color).convertSRGBToLinear().getHex(), dir: hit.point.clone().sub(nz).normalize(), dirSpeed: 5, spread: 0.6, up: 0, life: 0.32, gravity: 0, opacity: 0.7 }); }
    if (this.progress() >= 0.999) this.finishPaint();
  };
  PaintGame.prototype.quality = function () { var q = this.progress() - 0.06 * this.runs; if (this.progress() >= 0.999) q = 0.9 + 0.1 * clamp(this.st.timeLeft / (this.st.timeBudget * 0.3), 0, 1) - 0.06 * this.runs; return clamp(q, 0, 1); };
  PaintGame.prototype.finishPaint = function () { var st = this.st, self = this; st.painted.forEach(function (m) { m.material = root.VVCar3D.mat("paint", self.color); m.userData.sharedMat = true; }); this.pts.forEach(function (p) { st.turn.remove(p.mesh); }); st.finish(this.quality(), { runs: this.runs }); };
  PaintGame.prototype.timeUp = function () { this.st.finish(this.quality(), { runs: this.runs }); };
  PaintGame.prototype.onFinish = function () { this.gun.visible = false; this.spraying = false; this.autoTurn = 0.35; };
  PaintGame.prototype.debug = function () { var st = this.st; return { kind: "paint", targets: this.pts.filter(function (p) { return p.coat < 0.85 && !p.run; }).map(function (p) { p.mesh.getWorldPosition(p.wp); return st.toScreen(p.wp); }), progress: this.progress(), runs: this.runs, maxCoat: Math.max.apply(null, this.pts.map(function (p) { return p.coat; })) }; };

  // ---------- Oyun 3: Ekspertiz ----------
  function InspectGame(st, cfg) {
    this.st = st; this.cfg = cfg; this.usesTool = false; this.label = "kusur"; this.hint = "Aracı döndür, yakınlaş; gördüğün kusura tıkla. Yanlış yere tıklamak rapora zarar verir.";
    var p = st.p, lvl = p.level || 1, diff = p.diff || 1, self = this;
    var N = p.defects || (4 + diff), vis = clamp(0.5 + 0.08 * lvl, 0.5, 0.9);
    var kinds = ["pas", "göçük", "çizik", "boya farkı", "cam çatlağı", "lastik aşınması"], picks = [];
    for (var i = 0; i < N; i++) picks.push(kinds[Math.floor(st.r() * kinds.length)]);
    if (picks.indexOf("boya farkı") < 0 && N >= 4) picks[0] = "boya farkı";
    this.defects = [];
    var painted = st.painted, glass = st.glass, tyres = st.tyres;
    picks.forEach(function (kind, i) {
      var pts, size = 1.0 + st.r() * 0.5, tex, col = null, op = vis;
      if (kind === "cam çatlağı" && glass.length) { pts = st.samplePoints(1, null, { objects: glass, minSep: 0.5 }); tex = TEX.crack(); size = 1.3; }
      else if (kind === "lastik aşınması" && tyres.length) { pts = st.samplePoints(1, null, { objects: tyres, minSep: 0.5, minY: -0.2 }); tex = TEX.wear(); size = 0.8; }
      else { pts = st.samplePoints(1, function (o) { return painted.indexOf(o) >= 0; }, { objects: painted, minSep: 0.5 }); if (kind === "pas") tex = TEX.rust(); else if (kind === "göçük") { tex = TEX.dent(); size = 1.4; } else if (kind === "çizik") { tex = TEX.scratch(); size = 1.6; } else { tex = TEX.soft(); col = shade(st.paintHex || "#808080", 0.14); size = 1.7; op = 0.42 + 0.05 * lvl; } if (kind === "cam çatlağı" || kind === "lastik aşınması") { kind = "pas"; tex = TEX.rust(); } }
      if (!pts.length) return;
      var q = pts[0], mesh = st.addDecal(q.point, q.normal, size, tex, col, op);
      self.defects.push({ kind: kind, q: q, mesh: mesh, found: false, wp: new T.Vector3() });
    });
    this.falsePos = 0; this.found = 0;
    // büyüteç halkası
    this.ring = new T.Mesh(new T.TorusGeometry(0.75, 0.05, 8, 40), new T.MeshBasicMaterial({ color: 0xffc43c })); this.ring.visible = false; st.scene.add(this.ring);
    this.list = document.createElement("div"); this.list.className = "jlist"; if (cfg.ui) cfg.ui.appendChild(this.list); this.renderList();
  }
  InspectGame.prototype.renderList = function () {
    var n = this.defects.length; this.list.innerHTML = '<b>Kusur raporu · ' + this.found + ' / ' + n + '</b>' + this.defects.map(function (d) { return '<span class="' + (d.found ? "on" : "") + '">' + (d.found ? "✓ " + d.kind : "·") + '</span>'; }).join("") + (this.falsePos ? '<i>' + this.falsePos + ' yanlış işaret</i>' : '');
  };
  InspectGame.prototype.progress = function () { return this.defects.length ? this.found / this.defects.length : 1; };
  InspectGame.prototype.stat = function () { return this.found + " / " + this.defects.length + " kusur"; };
  InspectGame.prototype.pointer = function (kind, hit, e, info) {
    if (hit && !this.st.done) { this.ring.visible = true; this.ring.position.copy(hit.point).add(hit.normal.clone().multiplyScalar(0.05)); this.ring.lookAt(hit.point.clone().add(hit.normal)); } else this.ring.visible = false;
    if (kind === "up" && info.click && hit && !this.st.done) this.mark(hit);
  };
  InspectGame.prototype.mark = function (hit) {
    var st = this.st, best = null, bd = 1e9;
    this.defects.forEach(function (d) { if (d.found) return; d.mesh.getWorldPosition(d.wp); var dist = d.wp.distanceTo(hit.point); if (dist < bd) { bd = dist; best = d; } });
    if (best && bd < 1.0) { best.found = true; this.found++; var mk = st.addDecal(best.q.point, best.q.normal, 1.2, TEX.check(), null, 0.95, { offset: 0.08, rot: 0 }); best.mark = mk; st.burst(hit.point, 5, { size: 0.3, up: 0.8, spread: 1, life: 0.5, gravity: 0 }); }
    else { this.falsePos++; var x = st.addDecal(hit.point, hit.normal, 0.9, TEX.cross(), null, 0.9, { offset: 0.08, rot: 0 }); var self = this; setTimeout(function () { st.turn.remove(x); }, 700); this.hint = "Orada kusur yok. Dikkatli bak: pas, göçük, çizik, boya tonu farkı, cam, lastik."; }
    this.renderList();
    if (this.found >= this.defects.length) st.finish(this.quality(), { found: this.found, falsePos: this.falsePos });
  };
  InspectGame.prototype.quality = function () { return clamp(this.progress() - 0.12 * this.falsePos, 0, 1); };
  InspectGame.prototype.timeUp = function () { this.st.finish(this.quality(), { found: this.found, falsePos: this.falsePos }); };
  InspectGame.prototype.update = function (dt) { var t = this.st.elapsed; this.defects.forEach(function (d) { if (!d.found && d.pulse) d.mesh.material.opacity = 0.6 + 0.3 * Math.sin(t * 5); }); if (!this.hintT && this.st.timeLeft < this.st.timeBudget * 0.35) { this.hintT = true; this.defects.forEach(function (d) { if (!d.found) d.pulse = true; }); this.hint = "Süre azalıyor: kalan kusurlar hafifçe yanıp sönüyor."; } };
  InspectGame.prototype.onFinish = function () { this.ring.visible = false; this.autoTurn = 0.3; var st = this.st; this.defects.forEach(function (d) { if (!d.found) { d.mesh.material.opacity = 1; st.addDecal(d.q.point, d.q.normal, 1.1, TEX.ring(), null, 0.9, { offset: 0.08, rot: 0 }); } }); };
  InspectGame.prototype.dispose = function () { if (this.list.parentNode) this.list.parentNode.removeChild(this.list); };
  InspectGame.prototype.debug = function () { var st = this.st; return { kind: "inspect", targets: this.defects.filter(function (d) { return !d.found; }).map(function (d) { d.mesh.getWorldPosition(d.wp); var s = st.toScreen(d.wp); s.kind = d.kind; return s; }), found: this.found, falsePos: this.falsePos }; };

  // ---------- Oyun 4: Tamir (zamanlama) ----------
  function RepairGame(st, cfg) {
    this.st = st; this.cfg = cfg; this.usesTool = false; this.fixedCar = true; this.label = "onarım"; this.hint = "Yanıp sönen noktaya tıkla, ibre yeşil bölgedeyken BOŞLUK'a bas (ya da çubuğa dokun).";
    var p = st.p, lvl = p.level || 1, diff = p.diff || 1, L = st.carSize.L, W = st.carSize.W, H = st.carSize.H, lift = st.car.position.y;
    var plan = p.plan || "mixed", spots = [], ray = new T.Raycaster();
    function surf(x, z, fromAbove) { // gövde yüzeyinde nokta: yukarıdan (kaput) ya da aşağıdan (şasi) ışın
      ray.set(new T.Vector3(x, fromAbove ? lift + H + 3 : -1, z), new T.Vector3(0, fromAbove ? -1 : 1, 0));
      var hits = ray.intersectObjects(st.carMeshes, false);
      return hits.length ? hits[0].point.clone().add(new T.Vector3(0, fromAbove ? 0.12 : -0.12, 0)) : new T.Vector3(x, fromAbove ? lift + H * 0.6 : lift + 0.1, z);
    }
    var front = function (z, dx) { return { pos: surf(L * (0.3 + (dx || 0)), z, true), flat: true }; }, under = function (x) { return { pos: surf(x, 0, false), flat: true }; };
    var wheelPos = st.wheels.map(function (w) { var v = new T.Vector3(); w.getWorldPosition(v); v.z += Math.sign(v.z || 1) * 0.55; return { pos: v, flat: false }; });
    var mk = function (list, tool, name) { return list.map(function (q) { return { pos: q.pos, flat: q.flat, tool: tool, name: name }; }); };
    if (plan === "fren") spots = mk(wheelPos, "🔧", "fren");
    else if (plan === "debriyaj") spots = mk([under(-L * 0.05), under(L * 0.1), under(-L * 0.2)], "🔩", "şanzıman");
    else if (plan === "triger") spots = mk([front(-W * 0.22), front(0, 0.08), front(W * 0.22)], "⚙️", "triger");
    else if (plan === "motor") spots = mk([front(-W * 0.25), front(0, 0.1), front(W * 0.25), under(L * 0.2), front(-W * 0.1, -0.08), front(W * 0.1, -0.08)], "🔧", "motor");
    else if (plan === "teshis") spots = mk([front(-W * 0.2), front(W * 0.2), under(0)], "🔍", "teşhis");
    else spots = mk([front(-W * 0.2), under(-L * 0.1), under(L * 0.15), wheelPos[0] || under(0)], "🔧", "bakım");
    this.greenHalf = clamp(0.07 + 0.016 * lvl - 0.012 * (diff - 1), 0.04, 0.16) * (p.approach === "ozenli" ? 1.25 : p.approach === "hizli" ? 0.8 : 1);
    this.speed = 1.5 + 0.35 * diff;
    var self = this; this.spots = spots.map(function (s, i) {
      var g = new T.Group(); g.position.copy(s.pos);
      var ring = new T.Mesh(new T.TorusGeometry(0.42, 0.06, 8, 32), new T.MeshBasicMaterial({ color: 0xffc43c })); if (s.flat) ring.rotation.x = Math.PI / 2; g.add(ring);
      var icon = st.sprite(TEX.label(s.tool, "rgba(21,23,26,.9)", "#fff"), 1.3); icon.position.y = 0.7; icon.scale.set(1.8, 0.9, 1); g.add(icon);
      var hitbox = new T.Mesh(new T.SphereGeometry(0.75, 10, 8), new T.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })); g.add(hitbox);
      st.scene.add(g); return { pos: s.pos, g: g, ring: ring, icon: icon, hitbox: hitbox, score: null, tries: 0, name: s.name };
    });
    this.active = null; this.scores = []; this.phase = 0;
    // Zamanlama çubuğu
    this.bar = document.createElement("div"); this.bar.className = "jtiming"; this.bar.hidden = true;
    this.bar.innerHTML = '<div class="track"><i class="zone yellow"></i><i class="zone green"></i><i class="needle"></i></div><p><b id="jtName"></b><span id="jtMsg">İbre yeşildeyken bas</span></p>';
    if (cfg.ui) cfg.ui.appendChild(this.bar);
    var selfG = this; this.bar.addEventListener("pointerdown", function (e) { e.preventDefault(); selfG.action(true); });
    // Anahtar aleti
    var tool = new T.Group(); var tm = new T.MeshStandardMaterial({ color: 0xc9ccd1, roughness: 0.3, metalness: 0.8 });
    var handle = new T.Mesh(new T.BoxGeometry(1.2, 0.12, 0.25), tm); tool.add(handle); var head = new T.Mesh(new T.TorusGeometry(0.2, 0.08, 8, 16), tm); head.position.x = 0.7; tool.add(head);
    tool.visible = false; st.scene.add(tool); this.tool = tool;
    this.farDist = Math.max(14, st.carSize.L * 1.9); this.nearDist = Math.max(8, st.carSize.L * 0.95); st.goalDist = this.farDist; st.az = 0.7; st.pol = 1.05;
  }
  RepairGame.prototype.progress = function () { return this.spots.length ? this.spots.filter(function (s) { return s.score !== null; }).length / this.spots.length : 1; };
  RepairGame.prototype.stat = function () { return this.spots.filter(function (s) { return s.score !== null; }).length + " / " + this.spots.length + " adım"; };
  RepairGame.prototype.pointer = function (kind, hit, e, info) {
    if (kind !== "up" || !info.click || this.st.done) return;
    if (this.active) return;
    var h = this.st.pickObjects(e, this.spots.filter(function (s) { return s.score === null; }).map(function (s) { return s.hitbox; }));
    if (!h) return;
    var spot = this.spots.find(function (s) { return s.hitbox === h.object; }); if (spot) this.begin(spot);
  };
  RepairGame.prototype.begin = function (spot) {
    this.active = spot; this.t = 0; this.bar.hidden = false; this.bar.querySelector("#jtName").textContent = (spot.name || "onarım") + " · deneme " + (spot.tries + 1) + "/2";
    this.bar.querySelector("#jtMsg").textContent = "İbre yeşildeyken BOŞLUK / çubuğa dokun";
    var g = this.bar.querySelector(".zone.green"), y = this.bar.querySelector(".zone.yellow"), gh = this.greenHalf * 100, yh = gh * 2.3;
    g.style.left = (50 - gh) + "%"; g.style.width = (gh * 2) + "%"; y.style.left = (50 - yh) + "%"; y.style.width = (yh * 2) + "%";
    this.st.goalTarget.copy(spot.pos); this.st.goalDist = this.nearDist;
    this.tool.visible = true; this.tool.position.copy(spot.pos).add(new T.Vector3(0.2, 0.3, 0.4)); this.hint = "";
  };
  RepairGame.prototype.action = function (on) {
    if (!on || !this.active || this.st.done) return;
    var pos = this.needle(), d = Math.abs(pos - 0.5), spot = this.active, st = this.st;
    var score = d <= this.greenHalf ? 1 : d <= this.greenHalf * 2.3 ? 0.6 : 0.2, msg = score === 1 ? "Mükemmel!" : score === 0.6 ? "İyi" : "Kaçtı";
    spot.tries++;
    if (score >= 0.6 || spot.tries >= 2) {
      spot.score = Math.max(spot.score || 0, score); spot.ring.material.color.set(score === 1 ? 0x2fbf71 : score === 0.6 ? 0xe8c15a : 0xe34f4f); spot.icon.visible = false;
      st.burst(spot.pos, score === 1 ? 14 : 6, { texture: TEX.spark(), size: 0.25, up: 1.5, spread: 2.2, life: 0.6, gravity: -3 });
      this.bar.querySelector("#jtMsg").textContent = msg; this.active = null; this.tool.visible = false; var self = this;
      setTimeout(function () { if (!self.active) { self.bar.hidden = true; } }, 500);
      st.goalTarget.set(0, st.car.position.y + st.carSize.H * 0.42, 0); st.goalDist = this.farDist;
      if (this.spots.every(function (s) { return s.score !== null; })) st.finish(this.quality(), { steps: this.spots.length });
    } else { spot.score = null; this.bar.querySelector("#jtMsg").textContent = "Kaçtı — bir deneme daha (−3 sn)"; st.timeLeft = Math.max(0.5, st.timeLeft - 3); this.t = 0; this.bar.querySelector("#jtName").textContent = (spot.name || "onarım") + " · deneme 2/2"; }
  };
  RepairGame.prototype.needle = function () { return 0.5 + 0.5 * Math.sin(this.t * this.speed); };
  RepairGame.prototype.update = function (dt) {
    var t = this.st.elapsed; this.spots.forEach(function (s) { if (s.score === null) { var k = 1 + 0.15 * Math.sin(t * 6); s.ring.scale.set(k, k, k); s.icon.position.y = 0.7 + 0.08 * Math.sin(t * 3); } });
    if (this.active) { this.t += dt; var n = this.bar.querySelector(".needle"); n.style.left = (this.needle() * 100) + "%"; this.tool.rotation.z = Math.sin(this.t * this.speed) * 0.5; }
  };
  RepairGame.prototype.quality = function () { var sc = this.spots.map(function (s) { return s.score === null ? 0 : s.score; }); return sc.length ? sc.reduce(function (a, b) { return a + b; }, 0) / sc.length : 1; };
  RepairGame.prototype.timeUp = function () { this.st.finish(this.quality(), { steps: this.spots.length }); };
  RepairGame.prototype.onFinish = function () { this.bar.hidden = true; this.tool.visible = false; this.spots.forEach(function (s) { s.icon.visible = false; }); };
  RepairGame.prototype.dispose = function () { if (this.bar.parentNode) this.bar.parentNode.removeChild(this.bar); };
  RepairGame.prototype.debug = function () { var st = this.st, self = this; return { kind: "repair", targets: this.spots.filter(function (s) { return s.score === null; }).map(function (s) { return st.toScreen(s.pos); }), active: !!this.active, needle: this.active ? this.needle() : null, greenHalf: this.greenHalf, progress: this.progress(), scores: this.spots.map(function (s) { return s.score; }), timeToGreen: this.active ? (function () { var t = self.t; for (var dtt = 0; dtt < 10; dtt += 0.01) { if (Math.abs(0.5 + 0.5 * Math.sin((t + dtt) * self.speed) - 0.5) <= self.greenHalf * 0.5) return dtt; } return 0; })() : null }; };

  // ---------- Oyun 5: Dyno ----------
  function DynoGame(st, cfg) {
    this.st = st; this.cfg = cfg; this.usesTool = false; this.fixedCar = true; this.timeLimited = false; this.label = "harita"; this.hint = "Gaza bas (BOŞLUK / düğme) ve ibreyi hedef bantta tut. 3 çekiş: düşük, orta, yüksek devir.";
    var p = st.p, lvl = p.level || 1, diff = p.diff || 1;
    this.band = clamp(0.1 + 0.014 * lvl - 0.012 * (diff - 1), 0.05, 0.18) * (p.approach === "ozenli" ? 1.2 : p.approach === "hizli" ? 0.85 : 1);
    this.centers = [0.36, 0.56, 0.78]; this.wobble = 0.05 + 0.03 * diff; this.pullLen = 7; this.pull = 0; this.phase = "intro"; this.phaseT = 0;
    this.rpm = 0.12; this.vel = 0; this.throttle = false; this.inBand = [0, 0, 0]; this.pullTime = [0, 0, 0]; this.curve = [];
    this.gauge = document.createElement("canvas"); this.gauge.className = "jgauge"; this.gauge.width = 320; this.gauge.height = 200; if (cfg.ui) cfg.ui.appendChild(this.gauge);
    this.btn = document.createElement("button"); this.btn.className = "jaction"; this.btn.textContent = "GAZ"; if (cfg.ui) cfg.ui.appendChild(this.btn);
    var self = this, on = function (e) { e.preventDefault(); self.action(true); self.btn.classList.add("on"); }, off = function (e) { e.preventDefault(); self.action(false); self.btn.classList.remove("on"); };
    this.btn.addEventListener("pointerdown", on); this.btn.addEventListener("pointerup", off); this.btn.addEventListener("pointercancel", off); this.btn.addEventListener("pointerleave", off);
    // egzoz alevi
    this.flames = []; var L = st.carSize.L; [-0.18, 0.18].forEach(function (z) { var f = st.sprite(TEX.spark(), 0.9, 0xffa040); f.position.set(-L / 2 - 0.3, 0.45, z * st.carSize.W); f.material.opacity = 0; st.scene.add(f); self.flames.push(f); });
    st.az = 2.45; st.pol = 1.18; st.goalDist = Math.max(15, st.carSize.L * 2.0); this.timer = 0;
  }
  DynoGame.prototype.action = function (on) { this.throttle = on; };
  DynoGame.prototype.progress = function () { var done = this.pull + (this.phase === "pull" ? this.phaseT / this.pullLen : 0); return clamp(done / 3, 0, 1); };
  DynoGame.prototype.stat = function () { return this.phase === "pull" ? (this.pull + 1) + ". çekiş · bantta %" + Math.round(100 * (this.pullTime[this.pull] ? this.inBand[this.pull] / this.pullTime[this.pull] : 0)) : this.phase === "intro" ? "hazır ol" : "sonraki çekiş"; };
  DynoGame.prototype.target = function () { var k = Math.min(2, this.pull); return this.centers[k] + Math.sin(this.phaseT * 1.1 + k) * this.wobble; };
  DynoGame.prototype.update = function (dt) {
    var st = this.st; this.timer += dt; this.phaseT += dt;
    // devir dinamiği
    var want = this.throttle ? 1.35 : -1.5; this.vel += want * dt * 2.2; this.vel *= Math.pow(0.08, dt); this.rpm = clamp(this.rpm + this.vel * dt, 0.08, 1);
    if (this.phase === "intro" && this.phaseT > 1.6) { this.phase = "pull"; this.phaseT = 0; }
    else if (this.phase === "pull") {
      var tgt = this.target(), inB = Math.abs(this.rpm - tgt) <= this.band; this.pullTime[this.pull] += dt; if (inB) this.inBand[this.pull] += dt;
      this.curve.push({ t: this.phaseT, rpm: this.rpm, tgt: tgt, ok: inB }); if (this.curve.length > 420) this.curve.shift();
      if (this.phaseT >= this.pullLen) { this.phase = "rest"; this.phaseT = 0; this.pull++; this.curve = []; if (this.pull >= 3) { this.phase = "done"; st.finish(this.quality(), { inBand: this.inBand.map(function (v, i) { return v / this.pullTime[i]; }, this) }); } }
    } else if (this.phase === "rest" && this.phaseT > 1.5) { this.phase = "pull"; this.phaseT = 0; }
    // görsel: tekerlek dönüşü, rulolar, gövde titreşimi, alev, fan
    var spin = this.rpm * 28 * dt; st.wheels.forEach(function (w) { if (!w.userData.wheel.front) w.rotation.z -= spin; });
    if (st.rollers) st.rollers.forEach(function (r) { r.rotation.y += spin * 0.9; });
    if (st.fan) st.fan.rotation.x += dt * 12;
    st.car.position.x = Math.sin(this.timer * 40) * 0.01 * this.rpm; st.car.rotation.x = Math.sin(this.timer * 25) * 0.004 * this.rpm;
    var fl = this.rpm > 0.78 && this.throttle ? 0.9 : this.rpm > 0.78 ? 0.35 : 0; this.flames.forEach(function (f) { f.material.opacity += (fl - f.material.opacity) * Math.min(1, dt * 14); var s = 0.6 + Math.random() * 0.6; f.scale.set(s, s * 0.7, 1); });
    this.drawGauge(); this.drawScreen();
    this.label = this.phase === "pull" ? (this.pull + 1) + ". çekiş" : "harita";
  };
  DynoGame.prototype.drawGauge = function () {
    var c = this.gauge, ctx = c.getContext("2d"), W = c.width, H = c.height, cx = W / 2, cy = H - 34, R = 108;
    ctx.clearRect(0, 0, W, H); ctx.fillStyle = "rgba(10,12,16,.85)"; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(0, 0, W, H, 14) : ctx.rect(0, 0, W, H); ctx.fill();
    var a0 = Math.PI * 1.08, a1 = Math.PI * 1.92, ang = function (v) { return a0 + (a1 - a0) * v; };
    ctx.lineWidth = 16; ctx.strokeStyle = "#2a2f38"; ctx.beginPath(); ctx.arc(cx, cy, R, a0, a1); ctx.stroke();
    if (this.phase === "pull" || this.phase === "rest") { var tgt = this.target(); ctx.strokeStyle = "rgba(47,191,113,.9)"; ctx.beginPath(); ctx.arc(cx, cy, R, ang(clamp(tgt - this.band, 0, 1)), ang(clamp(tgt + this.band, 0, 1))); ctx.stroke(); }
    ctx.strokeStyle = "rgba(227,79,79,.8)"; ctx.beginPath(); ctx.arc(cx, cy, R, ang(0.9), a1); ctx.stroke();
    for (var i = 0; i <= 10; i++) { var a = ang(i / 10); ctx.strokeStyle = "#9aa3ad"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * (R - 14), cy + Math.sin(a) * (R - 14)); ctx.lineTo(cx + Math.cos(a) * (R - 24), cy + Math.sin(a) * (R - 24)); ctx.stroke(); ctx.fillStyle = "#cfd5dc"; ctx.font = "12px sans-serif"; ctx.textAlign = "center"; ctx.fillText(String(i), cx + Math.cos(a) * (R - 36), cy + Math.sin(a) * (R - 36) + 4); }
    var na = ang(this.rpm); ctx.strokeStyle = "#ff8c3a"; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(na) * (R - 4), cy + Math.sin(na) * (R - 4)); ctx.stroke();
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(cx, cy, 6, 0, 7); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.font = "700 20px 'Barlow Condensed', sans-serif"; ctx.textAlign = "center"; ctx.fillText(this.phase === "pull" ? (this.pull + 1) + ". ÇEKİŞ · " + ["DÜŞÜK", "ORTA", "YÜKSEK"][Math.min(2, this.pull)] + " DEVİR" : this.phase === "intro" ? "HAZIR OL" : this.phase === "rest" ? "ARA" : "BİTTİ", cx, 22);
    ctx.fillStyle = "#9aa3ad"; ctx.font = "13px sans-serif"; ctx.fillText(this.phase === "pull" ? Math.max(0, this.pullLen - this.phaseT).toFixed(1) + " sn" : Math.round(this.rpm * 7200) + " rpm", cx, H - 8);
  };
  DynoGame.prototype.drawScreen = function () {
    var tex = this.st.dynoScreenTex; if (!tex) return; var c = tex.image, ctx = c.getContext("2d"), W = c.width, H = c.height;
    ctx.fillStyle = "#0b0d12"; ctx.fillRect(0, 0, W, H); ctx.strokeStyle = "#1f2a3a"; for (var i = 1; i < 6; i++) { ctx.beginPath(); ctx.moveTo(0, i * H / 6); ctx.lineTo(W, i * H / 6); ctx.stroke(); }
    ctx.fillStyle = "#6fd3ff"; ctx.font = "700 28px sans-serif"; ctx.fillText("DYNO · " + Math.round(this.rpm * 7200) + " rpm", 16, 38);
    if (this.curve.length > 1) {
      ctx.strokeStyle = "rgba(47,191,113,.5)"; ctx.lineWidth = 2; ctx.beginPath(); this.curve.forEach(function (p, i) { var x = p.t / 7 * W, y = H - p.tgt * (H - 60) - 20; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); ctx.stroke();
      ctx.strokeStyle = "#ff8c3a"; ctx.lineWidth = 3; ctx.beginPath(); this.curve.forEach(function (p, i) { var x = p.t / 7 * W, y = H - p.rpm * (H - 60) - 20; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); ctx.stroke();
    }
    for (var k = 0; k < 3; k++) { var frac = this.pullTime[k] ? this.inBand[k] / this.pullTime[k] : 0; ctx.fillStyle = k < this.pull ? (frac > 0.7 ? "#2fbf71" : "#e8c15a") : "#2a2f38"; ctx.fillRect(W - 120 + k * 36, 14, 28, 28); }
    tex.needsUpdate = true;
  };
  DynoGame.prototype.quality = function () { var s = 0; for (var k = 0; k < 3; k++) s += this.pullTime[k] ? this.inBand[k] / this.pullTime[k] : 0; return clamp(s / 3 * 1.08, 0, 1); };
  DynoGame.prototype.onFinish = function () { this.throttle = false; this.btn.disabled = true; };
  DynoGame.prototype.dispose = function () { [this.gauge, this.btn].forEach(function (el) { if (el.parentNode) el.parentNode.removeChild(el); }); };
  DynoGame.prototype.debug = function () { return { kind: "dyno", phase: this.phase, pull: this.pull, rpm: this.rpm, target: this.phase === "pull" ? this.target() : null, band: this.band, inBand: this.inBand.slice(), pullTime: this.pullTime.slice(), progress: this.progress() }; };

  // ---------- Oyun 6: Showroom (müşteri ikna + fiyat) ----------
  var PRIORITIES = ["performans", "ekonomi", "konfor", "prestij", "fiyat"];
  var RELATED = { performans: ["prestij"], ekonomi: ["fiyat"], konfor: ["prestij"], prestij: ["performans", "konfor"], fiyat: ["ekonomi"] };
  var CUSTOMER_LINES = {
    performans: ["Hafta sonları pistteyim; sürüş keyfi benim için her şeyden önce gelir.", "Rakamlar konuşsun: ivme, güç, fren."],
    ekonomi: ["Her gün işe gidip geliyorum; yakıt ve bakım masrafı kafamı kurcalıyor.", "Cebimi yakmayacak bir araç istiyorum."],
    konfor: ["Uzun yollarda ailemle rahat etmek istiyorum.", "İç mekân temiz ve düzgün olsun yeter."],
    prestij: ["Bu araçla bir yere gelince dönüp baksınlar.", "Nadir, hikâyesi olan bir şey arıyorum."],
    fiyat: ["Bütçem belli, kuruşu kuruşuna hesaplıyorum.", "Pazarlık payı var mı, onu merak ediyorum."]
  };
  var REPLY = { good: ["Tam da bunu duymak istiyordum.", "Evet, bu benim için önemli.", "Güzel, not aldım."], mid: ["Fena değil.", "Hımm, olabilir.", "Bunu da düşünürüm."], bad: ["Bunun benim için pek önemi yok.", "Konuyu değiştirelim mi?", "Beni asıl ilgilendiren bu değil."] };
  function ShowroomGame(st, cfg) {
    this.st = st; this.cfg = cfg; this.usesTool = false; this.fixedCar = true; this.timeLimited = false; this.autoTurn = 0.25; this.label = "ikna"; this.hint = "Müşteriyi dinle, önem verdiği konuyu yakala, sonra fiyatı belirle.";
    var p = st.p, lvl = p.level || 1, diff = p.diff || 1, r = st.r;
    this.priority = PRIORITIES[Math.floor(r() * PRIORITIES.length)]; this.mood = 40; this.round = 0; this.rounds = 3; this.facts = p.facts || [];
    this.listPrice = p.listPrice || 20000; this.offers = 0; this.maxOffers = 2; this.stubborn = 0.86 - 0.01 * (diff - 1) + 0.01 * (lvl - 1);
    this.customer = this.buildCustomer(); this.moodSprite = st.sprite(TEX.label("😐", "rgba(0,0,0,0)", "#fff"), 1.6); this.moodSprite.position.set(0, 3.1, 0); this.customer.add(this.moodSprite);
    this.panel = document.createElement("div"); this.panel.className = "jdialog"; if (cfg.ui) cfg.ui.appendChild(this.panel);
    var self = this; this.panel.addEventListener("click", function (e) { var b = e.target.closest("[data-fact]"); if (b) self.choose(b.dataset.fact); var o = e.target.closest("[data-offer]"); if (o) self.offer(o.dataset.offer); });
    this.panel.addEventListener("input", function (e) { if (e.target.id === "jprice") { var v = parseInt(e.target.value, 10); self.panel.querySelector("#jpriceLbl").textContent = fmtMoney(v) + " (" + Math.round(v / self.listPrice * 100) + "%)"; } });
    st.az = 0.55; st.pol = 1.2; st.goalDist = Math.max(16, st.carSize.L * 2.2); st.goalTarget.set(-1.5, 1.6, 1.5);
    this.say(CUSTOMER_LINES[this.priority][0]); this.renderRound();
  }
  function fmtMoney(v) { return "₺" + Math.round(v).toLocaleString("tr-TR"); }
  ShowroomGame.prototype.buildCustomer = function () {
    var st = this.st, g = new T.Group(), r = st.r;
    var skin = new T.MeshStandardMaterial({ color: [0xf1c9a5, 0xd9a376, 0x8d5a3b][Math.floor(r() * 3)], roughness: 0.8 }), cloth = new T.MeshStandardMaterial({ color: [0x1f2a44, 0x6a0dad, 0x0b5d3b, 0xc8102e][Math.floor(r() * 4)], roughness: 0.9 }), pants = new T.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.9 });
    [-0.18, 0.18].forEach(function (z) { var leg = new T.Mesh(new T.CylinderGeometry(0.14, 0.12, 0.95, 10), pants); leg.position.set(0, 0.48, z); leg.castShadow = true; g.add(leg); });
    var torso = new T.Mesh(new T.CylinderGeometry(0.34, 0.28, 0.95, 12), cloth); torso.position.y = 1.42; torso.castShadow = true; g.add(torso);
    [-0.42, 0.42].forEach(function (z) { var arm = new T.Mesh(new T.CylinderGeometry(0.09, 0.08, 0.8, 8), cloth); arm.position.set(0.05, 1.4, z); arm.rotation.x = z > 0 ? -0.25 : 0.25; g.add(arm); });
    var head = new T.Group(); head.position.y = 2.15; var face = new T.Mesh(new T.SphereGeometry(0.3, 16, 12), skin); head.add(face);
    var hair = new T.Mesh(new T.SphereGeometry(0.31, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), new T.MeshStandardMaterial({ color: [0x2a1f1a, 0x5a3a22, 0xd9c08a, 0x111111][Math.floor(r() * 4)], roughness: 1 })); hair.position.y = 0.04; head.add(hair);
    g.add(head); this.head = head;
    g.position.set(-5.5, 0.3, 6); g.lookAt(0, 0.3, 0); st.env.add(g); return g;
  };
  ShowroomGame.prototype.say = function (text) { this.line = text; };
  ShowroomGame.prototype.moodFace = function () { return this.mood >= 80 ? "😄" : this.mood >= 60 ? "🙂" : this.mood >= 40 ? "😐" : this.mood >= 20 ? "😕" : "😠"; };
  ShowroomGame.prototype.renderRound = function () {
    var self = this, h = '<div class="jline"><b>' + (this.cfg.params.customer || "Müşteri") + ':</b> ' + this.line + '</div><div class="jmood"><span>İlgi</span><i><b style="width:' + this.mood + '%"></b></i><span>' + this.mood + '</span></div>';
    if (this.round < this.rounds) {
      var r = this.st.r, pool = this.facts.slice(), picks = [];
      var pri = pool.find(function (f) { return f.key === self.priority; });
      if (pri && (this.round === 0 || r() < 0.7)) { picks.push(pri); pool.splice(pool.indexOf(pri), 1); }
      while (picks.length < 3 && pool.length) picks.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
      picks.sort(function () { return r() - 0.5; });
      h += '<p class="jq">Ne anlatırsın? <small>' + (this.round + 1) + ' / ' + this.rounds + '</small></p><div class="jcards">' + picks.map(function (f) { return '<button class="jcard" data-fact="' + f.key + '">' + f.text + '</button>'; }).join("") + '</div>';
    } else {
      var lo = Math.round(this.listPrice * 0.85 / 100) * 100, hi = Math.round(this.listPrice * 1.15 / 100) * 100;
      h += '<p class="jq">Fiyat teklifin <small>liste ' + fmtMoney(this.listPrice) + ' · teklif ' + (this.offers + 1) + ' / ' + this.maxOffers + '</small></p><div class="jprice"><input type="range" id="jprice" min="' + lo + '" max="' + hi + '" step="100" value="' + this.listPrice + '"><b id="jpriceLbl">' + fmtMoney(this.listPrice) + ' (100%)</b><button class="btn" data-offer="go">Teklif ver</button></div>';
      if (this.counter) h += '<div class="jcounter">Müşteri: "En fazla <b>' + fmtMoney(this.counter) + '</b> verebilirim." <button class="btn sm" data-offer="accept">Kabul et</button> <button class="btn sm ghost" data-offer="refuse">Olmaz</button></div>';
    }
    this.panel.innerHTML = h;
    this.moodSprite.material.map = TEX.label(this.moodFace(), "rgba(0,0,0,0)", "#fff"); this.moodSprite.material.needsUpdate = true;
  };
  ShowroomGame.prototype.choose = function (key) {
    if (this.round >= this.rounds || this.st.done) return;
    var delta, kind; if (key === this.priority) { delta = 26; kind = "good"; } else if ((RELATED[this.priority] || []).indexOf(key) >= 0) { delta = 10; kind = "mid"; } else { delta = -9; kind = "bad"; }
    this.mood = clamp(this.mood + delta, 0, 100); this.round++; this.nod = kind === "good" ? 1 : kind === "bad" ? -1 : 0; this.nodT = 0;
    var r = this.st.r, line = REPLY[kind][Math.floor(r() * REPLY[kind].length)];
    if (kind !== "good" && this.round === 1) line += " " + CUSTOMER_LINES[this.priority][1];
    this.say(line); this.renderRound();
  };
  ShowroomGame.prototype.customerMax = function () { return this.listPrice * (this.stubborn + this.mood / 100 * 0.30); };
  ShowroomGame.prototype.offer = function (what) {
    if (this.st.done) return;
    var inp = this.panel.querySelector("#jprice"), price = inp ? parseInt(inp.value, 10) : this.listPrice, max = this.customerMax();
    if (what === "accept" && this.counter) { this.sell(this.counter, -0.08); return; }
    if (what === "refuse") { this.counter = null; this.offers++; if (this.offers >= this.maxOffers) { this.noSale(); return; } this.say("Peki, son teklifini duyayım."); this.renderRound(); return; }
    this.offers++;
    if (price <= max) { this.sell(price, 0); return; }
    if (this.offers >= this.maxOffers) { this.counter = Math.round(max * 0.985 / 100) * 100; this.say("Bu çok fazla."); this.nod = -1; this.nodT = 0; this.renderRound(); return; }
    this.say("Bu rakam bana yüksek geldi. Biraz daha düşün."); this.mood = clamp(this.mood - 6, 0, 100); this.nod = -1; this.nodT = 0; this.renderRound();
  };
  ShowroomGame.prototype.sell = function (price, penalty) {
    var saleQ = clamp((price / this.listPrice - 0.85) / 0.30, 0, 1), q = clamp(0.55 + 0.45 * saleQ * (0.6 + 0.4 * this.mood / 100) + penalty, 0, 1);
    this.sold = price; this.panel.innerHTML = '<div class="jline good"><b>Anlaştık!</b> ' + fmtMoney(price) + ' (' + Math.round(price / this.listPrice * 100) + '% liste) · komisyonun buna göre.</div>';
    this.nod = 1; this.nodT = 0; this.st.burst(new T.Vector3(0, 2.5, 0), 30, { size: 0.45, up: 2, spread: 5, life: 1.4, gravity: -1, color: 0xf2c230 });
    this.st.finish(q, { price: price, mood: this.mood });
  };
  ShowroomGame.prototype.noSale = function () { this.panel.innerHTML = '<div class="jline bad"><b>Müşteri gitti.</b> Fiyat tutmadı.</div>'; this.st.finish(0.22, { price: null, mood: this.mood }); };
  ShowroomGame.prototype.progress = function () { return clamp((this.round + (this.sold ? 1 : 0)) / (this.rounds + 1), 0, 1); };
  ShowroomGame.prototype.stat = function () { return "ilgi " + this.mood + " / 100"; };
  ShowroomGame.prototype.update = function (dt) {
    if (this.nod !== undefined && this.nod !== 0) { this.nodT += dt; var a = Math.sin(this.nodT * 14) * 0.25 * Math.max(0, 1 - this.nodT / 1.2); if (this.nod > 0) this.head.rotation.x = a; else this.head.rotation.y = a; if (this.nodT > 1.2) { this.nod = 0; this.head.rotation.set(0, 0, 0); } }
  };
  ShowroomGame.prototype.dispose = function () { if (this.panel.parentNode) this.panel.parentNode.removeChild(this.panel); };
  ShowroomGame.prototype.debug = function () { return { kind: "showroom", priority: this.priority, mood: this.mood, round: this.round, max: this.customerMax(), listPrice: this.listPrice, sold: this.sold || null }; };

  // ---------- Oyun 7: Fotoğraf ----------
  function PhotoGame(st, cfg) {
    this.st = st; this.cfg = cfg; this.usesTool = false; this.fixedCar = true; this.label = "kare"; this.hint = "Kamerayı sürükleyerek çevir, tekerlekle yaklaş; kompozisyon göstergesi dolunca ÇEK.";
    var p = st.p, lvl = p.level || 1;
    this.tol = 1 + 0.1 * (lvl - 1);
    var L = st.carSize.L; this.shots = [{ name: "Ön çeyrek", az: 0.62, pol: 1.17, dist: L * 1.5 }, { name: "Profil", az: 1.57, pol: 1.3, dist: L * 1.7 }, { name: "Arka çeyrek", az: 2.55, pol: 1.12, dist: L * 1.5 }];
    this.taken = []; this.idx = 0; this.flash = 0;
    this.panel = document.createElement("div"); this.panel.className = "jphoto"; if (cfg.ui) cfg.ui.appendChild(this.panel);
    this.btn = document.createElement("button"); this.btn.className = "jaction"; this.btn.textContent = "ÇEK"; if (cfg.ui) cfg.ui.appendChild(this.btn);
    var self = this; this.btn.addEventListener("click", function () { self.action(true); });
    this.flashEl = document.createElement("div"); this.flashEl.className = "jflash"; if (cfg.ui) cfg.ui.appendChild(this.flashEl);
    st.az = 0.2; st.pol = 1.25; st.goalDist = L * 2.1; st.minDist = L * 0.9; st.maxDist = L * 3; st.goalTarget.set(0, st.carSize.H * 0.4, 0);
    this.renderPanel();
  }
  PhotoGame.prototype.score = function () {
    var st = this.st, sh = this.shots[this.idx]; if (!sh) return 0;
    var az = ((st.az % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2); if (az > Math.PI) az = Math.PI * 2 - az; // ayna simetrisi: iki taraf da kabul
    var dAz = Math.abs(az - sh.az) / (0.28 * this.tol), dPol = Math.abs(st.pol - sh.pol) / (0.2 * this.tol), dD = Math.abs(st.dist - sh.dist) / (st.carSize.L * 0.32 * this.tol);
    return clamp(Math.exp(-(dAz * dAz + dPol * dPol + dD * dD) * 0.9), 0, 1);
  };
  PhotoGame.prototype.action = function (on) {
    if (!on || this.st.done || this.idx >= this.shots.length) return;
    var sc = this.score(), st = this.st;
    st.renderer.render(st.scene, st.camera); var url = null; try { url = st.renderer.domElement.toDataURL("image/jpeg", 0.6); } catch (e) {}
    this.taken.push({ name: this.shots[this.idx].name, score: sc, url: url }); this.idx++; this.flash = 1; this.flashEl.classList.add("on"); var self = this; setTimeout(function () { self.flashEl.classList.remove("on"); }, 180);
    this.renderPanel();
    if (this.idx >= this.shots.length) { var q = this.taken.reduce(function (s, t) { return s + t.score; }, 0) / this.taken.length; st.finish(clamp(q * 1.05, 0, 1), { shots: this.taken.map(function (t) { return Math.round(t.score * 100); }) }); }
  };
  PhotoGame.prototype.renderPanel = function () {
    var sh = this.shots[this.idx];
    this.panel.innerHTML = (sh ? '<div class="jshot"><b>Sıradaki kare: ' + sh.name + '</b><i class="comp"><b id="jcomp"></b></i><small id="jcompLbl">kompozisyon</small></div>' : '<div class="jshot"><b>Çekim bitti</b></div>') +
      '<div class="jthumbs">' + this.taken.map(function (t) { return '<figure>' + (t.url ? '<img src="' + t.url + '" alt="">' : '') + '<figcaption>' + t.name + ' · %' + Math.round(t.score * 100) + '</figcaption></figure>'; }).join("") + '</div>';
  };
  PhotoGame.prototype.progress = function () { return this.idx / this.shots.length; };
  PhotoGame.prototype.stat = function () { return this.idx + " / " + this.shots.length + " kare"; };
  PhotoGame.prototype.update = function () {
    var sc = this.score(), b = this.panel.querySelector("#jcomp"), l = this.panel.querySelector("#jcompLbl");
    if (b) { b.style.width = (sc * 100) + "%"; b.style.background = sc > 0.8 ? "#2fbf71" : sc > 0.5 ? "#e8c15a" : "#e34f4f"; }
    if (l) { var st = this.st, sh = this.shots[this.idx]; if (sh) { var tips = []; var az = ((st.az % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2); if (az > Math.PI) az = Math.PI * 2 - az; if (Math.abs(az - sh.az) > 0.2) tips.push(az < sh.az ? "biraz çevir" : "geri çevir"); if (st.dist - sh.dist > st.carSize.L * 0.2) tips.push("yaklaş"); else if (sh.dist - st.dist > st.carSize.L * 0.2) tips.push("uzaklaş"); if (st.pol - sh.pol > 0.15) tips.push("yükselt"); else if (sh.pol - st.pol > 0.15) tips.push("alçal"); l.textContent = tips.length ? tips.join(" · ") : "mükemmel açı — ÇEK!"; } }
  };
  PhotoGame.prototype.timeUp = function () { var q = this.taken.length ? this.taken.reduce(function (s, t) { return s + t.score; }, 0) / this.shots.length : 0; this.st.finish(q, { shots: this.taken.map(function (t) { return Math.round(t.score * 100); }) }); };
  PhotoGame.prototype.onFinish = function () { this.btn.disabled = true; };
  PhotoGame.prototype.dispose = function () { [this.panel, this.btn, this.flashEl].forEach(function (el) { if (el.parentNode) el.parentNode.removeChild(el); }); };
  PhotoGame.prototype.debug = function () { var st = this.st, sh = this.shots[this.idx]; return { kind: "photo", idx: this.idx, score: this.score(), target: sh ? { az: sh.az, pol: sh.pol, dist: sh.dist } : null, cam: { az: st.az, pol: st.pol, dist: st.dist } }; };

  // ---- Lastikçi: bijon sök → lastiği değiştir → yıldız sırasıyla sık ----
  function TireGame(st, cfg) {
    this.st = st; this.cfg = cfg; this.usesTool = false; this.fixedCar = true; this.label = "lastik";
    var p = st.p, lvl = p.level || 1, plan = p.plan || "degisim", self = this;
    var count = { degisim: 1, mevsim: 4, balans: 2, yaris: 4, filo: 4 }[plan] || 2;
    this.showOrder = lvl <= 2 || p.approach === "ozenli"; // ustalar sırayı ezbere bilir
    this.STAR = [0, 2, 4, 1, 3];
    var wheels = st.wheels.slice(0, 4).map(function (w, i) {
      var c = new T.Vector3(); w.getWorldPosition(c); var box = new T.Box3().setFromObject(w), sz = new T.Vector3(); box.getSize(sz);
      var side = Math.sign(c.z || 1), rad = Math.max(0.25, Math.max(sz.x, sz.y) / 2), face = (side > 0 ? box.max.z : box.min.z);
      return { obj: w, c: c, side: side, rad: rad, idx: i, face: face };
    });
    // önce görünür taraf (kamera az 0.7 → +z tarafı)
    wheels.sort(function (a, b) { return (b.side - a.side) || (b.c.x - a.c.x); });
    this.wheels = wheels.slice(0, count).map(function (w) {
      var g = new T.Group(); st.scene.add(g);
      var nutMat = new T.MeshStandardMaterial({ color: 0xb9bec6, roughness: 0.35, metalness: 0.85 });
      var nuts = [];
      for (var k = 0; k < 5; k++) {
        var a = Math.PI / 2 + k * Math.PI * 2 / 5, r = w.rad * 0.34;
        var pos = new T.Vector3(w.c.x + Math.cos(a) * r, w.c.y + Math.sin(a) * r, w.face + w.side * 0.04);
        var m = new T.Mesh(new T.CylinderGeometry(0.075, 0.075, 0.12, 6), nutMat.clone()); m.rotation.x = Math.PI / 2; m.position.copy(pos); g.add(m);
        var hb = new T.Mesh(new T.SphereGeometry(0.13, 8, 6), new T.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })); hb.position.copy(pos); g.add(hb);
        var num = st.sprite(TEX.label(String(self.STAR.indexOf(k) + 1), "rgba(21,23,26,.9)", "#ffc43c"), 0.62); num.position.copy(pos).add(new T.Vector3(Math.cos(a) * 0.22, Math.sin(a) * 0.22, w.side * 0.12)); num.visible = false; g.add(num);
        nuts.push({ k: k, mesh: m, hb: hb, num: num, home: pos.clone(), out: false, tight: false, anim: 0 });
      }
      var tireHb = new T.Mesh(new T.SphereGeometry(w.rad * 0.9, 12, 8), new T.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })); tireHb.position.set(w.c.x, w.c.y, w.face); g.add(tireHb);
      var ring = new T.Mesh(new T.TorusGeometry(w.rad * 1.05, 0.04, 8, 40), new T.MeshBasicMaterial({ color: 0xffc43c })); ring.position.set(w.c.x, w.c.y, w.face + w.side * 0.05); g.add(ring);
      return { w: w, g: g, nuts: nuts, tireHb: tireHb, ring: ring, phase: "loosen", next: 0, mistakes: 0, score: null, swapT: 0, homePos: w.obj.position.clone() };
    });
    this.cur = 0; this.phaseLabel = "";
    // Bijon anahtarı (pnömatik tabanca)
    var gun = new T.Group(), gm = new T.MeshStandardMaterial({ color: 0x2b6cd6, roughness: 0.5, metalness: 0.3 });
    var body = new T.Mesh(new T.BoxGeometry(0.16, 0.14, 0.42), gm); gun.add(body);
    var grip = new T.Mesh(new T.BoxGeometry(0.1, 0.28, 0.12), gm); grip.position.set(0, -0.18, 0.12); gun.add(grip);
    var sock = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 0.14, 10), new T.MeshStandardMaterial({ color: 0x777b82, metalness: 0.9, roughness: 0.3 })); sock.rotation.x = Math.PI / 2; sock.position.z = -0.27; gun.add(sock);
    gun.visible = false; st.scene.add(gun); this.gun = gun; this.gunT = 0;
    this.nearDist = Math.max(4.2, st.carSize.L * 0.6); st.pol = 1.35;
    this.focus();
  }
  TireGame.prototype.focus = function () {
    var W = this.wheels[this.cur], st = this.st; if (!W) return;
    st.goalTarget.copy(W.w.c); st.goalDist = this.nearDist; st.az = W.w.side > 0 ? Math.PI / 2 - (W.w.c.x > 0 ? 0.35 : -0.35) : -Math.PI / 2 + (W.w.c.x > 0 ? 0.35 : -0.35);
    this.wheels.forEach(function (x, i) { x.ring.visible = i === this.cur && x.phase === "swap"; }, this);
    this.updateHint();
  };
  TireGame.prototype.updateHint = function () {
    var W = this.wheels[this.cur]; if (!W) { this.hint = ""; return; }
    var n = "Teker " + (this.cur + 1) + "/" + this.wheels.length + " · ";
    this.hint = n + (W.phase === "loosen" ? "Bijonlara tıklayıp sök (5)" : W.phase === "swap" ? "Lastiğe tıkla: eskiyi çıkar, yenisini tak" : W.phase === "tighten" ? (this.showOrder ? "Bijonları numara sırasıyla sık (yıldız düzeni)" : "Bijonları yıldız (çapraz) sırasıyla sık — ilk: en üstteki") : "Yeni lastik takılıyor…");
  };
  TireGame.prototype.progress = function () { var t = 0; this.wheels.forEach(function (W) { t += W.score !== null ? 1 : W.phase === "tighten" ? 0.66 : W.phase === "swap" || W.phase === "swapping" ? 0.4 : W.nuts.filter(function (n) { return n.out; }).length * 0.06; }); return this.wheels.length ? t / this.wheels.length : 1; };
  TireGame.prototype.stat = function () { return this.wheels.filter(function (W) { return W.score !== null; }).length + " / " + this.wheels.length + " teker"; };
  TireGame.prototype.clickables = function () {
    var W = this.wheels[this.cur]; if (!W) return [];
    if (W.phase === "loosen") return W.nuts.filter(function (n) { return !n.out; }).map(function (n) { return { obj: n.hb, pos: n.home, nut: n }; });
    if (W.phase === "swap") return [{ obj: W.tireHb, pos: W.tireHb.position, tire: true }];
    if (W.phase === "tighten") return W.nuts.filter(function (n) { return !n.tight; }).map(function (n) { return { obj: n.hb, pos: n.home, nut: n }; });
    return [];
  };
  TireGame.prototype.pointer = function (kind, hit, e, info) {
    if (kind !== "up" || !info.click || this.st.done) return;
    var cl = this.clickables(); if (!cl.length) return;
    var h = this.st.pickObjects(e, cl.map(function (c) { return c.obj; })); if (!h) return;
    var c = cl.find(function (x) { return x.obj === h.object; }); if (c) this.use(c);
  };
  TireGame.prototype.use = function (c) {
    var W = this.wheels[this.cur], st = this.st, self = this; if (!W || st.done) return;
    this.gun.visible = true; this.gun.position.copy(c.pos).add(new T.Vector3(0, 0, W.w.side * 0.4)); this.gun.rotation.y = W.w.side > 0 ? 0 : Math.PI; this.gunT = 0.35;
    if (W.phase === "loosen" && c.nut) {
      c.nut.out = true; c.nut.anim = 0.01; st.burst(c.pos, 5, { texture: TEX.spark(), size: 0.12, up: 0.6, spread: 1.2, life: 0.35, gravity: -4 });
      if (W.nuts.every(function (n) { return n.out; })) { W.phase = "swap"; this.focus(); }
    } else if (W.phase === "swap" && c.tire) {
      W.phase = "swapping"; W.swapT = 0; W.ring.visible = false; this.gun.visible = false; this.updateHint();
    } else if (W.phase === "tighten" && c.nut) {
      var want = this.STAR[W.next];
      if (c.nut.k !== want) { W.mistakes++; this.flash = { t: 1, text: "Yanlış sıra! Yıldız düzenini izle" }; c.nut.mesh.material.color.set(0xe34f4f); setTimeout(function () { if (!c.nut.tight) c.nut.mesh.material.color.set(0xb9bec6); }, 350); st.timeLeft = Math.max(0.5, st.timeLeft - 2); return; }
      c.nut.tight = true; c.nut.mesh.material.color.set(0x2fbf71); c.nut.num.visible = false; W.next++;
      st.burst(c.pos, 6, { texture: TEX.spark(), size: 0.12, up: 0.8, spread: 1.4, life: 0.35, gravity: -4 });
      if (W.next >= 5) {
        W.score = Math.max(0.25, 1 - 0.2 * W.mistakes); W.phase = "done";
        this.cur++; if (this.cur >= this.wheels.length) { this.gun.visible = false; st.finish(this.quality(), { wheels: this.wheels.length }); return; }
        this.focus();
      }
    }
  };
  TireGame.prototype.action = function (on) { // BOŞLUK: nişangâhtaki / ilk uygun hedef (dokunmatik ve FPS kolaylığı)
    if (!on || this.st.done) return; var cl = this.clickables(); if (!cl.length) return;
    var W = this.wheels[this.cur];
    if (W.phase === "tighten") { var want = this.STAR[W.next], c = cl.find(function (x) { return x.nut.k === want; }); if (this.showOrder && c) return this.use(c); }
    if (W.phase !== "tighten") this.use(cl[0]);
  };
  TireGame.prototype.update = function (dt) {
    var st = this.st, self = this, t = st.elapsed;
    if (this.gunT > 0) { this.gunT -= dt; this.gun.rotation.z += dt * 40; if (this.gunT <= 0 && this.wheels[this.cur] && this.wheels[this.cur].phase !== "loosen" && this.wheels[this.cur].phase !== "tighten") this.gun.visible = false; }
    this.wheels.forEach(function (W, i) {
      W.nuts.forEach(function (n) {
        if (n.out && n.anim > 0 && n.anim < 1) { n.anim = Math.min(1, n.anim + dt * 2.2); n.mesh.position.copy(n.home).add(new T.Vector3(0, -n.anim * 0.25, W.w.side * n.anim * 0.35)); n.mesh.rotation.y += dt * 30; if (n.anim >= 1) n.mesh.visible = false; }
        var pulse = i === self.cur && ((W.phase === "loosen" && !n.out) || (W.phase === "tighten" && !n.tight));
        n.mesh.scale.setScalar(pulse ? 1 + 0.12 * Math.sin(t * 7 + n.k) : 1);
      });
      if (W.phase === "swapping") {
        W.swapT += dt; var o = W.w.obj, k = W.swapT;
        var out = k < 0.7 ? k / 0.7 : k < 1.0 ? 1 : Math.max(0, 1 - (k - 1.0) / 0.7);
        o.position.copy(W.homePos); o.position.z += W.w.side * out * 0.9 / (o.parent ? o.parent.scale.z || 1 : 1);
        if (k >= 1.7) {
          o.position.copy(W.homePos); W.phase = "tighten";
          W.nuts.forEach(function (n) { n.mesh.visible = true; n.mesh.position.copy(n.home); n.mesh.material.color.set(0xb9bec6); n.num.visible = self.showOrder; });
          self.updateHint();
        }
      }
      if (W.ring.visible) W.ring.scale.setScalar(1 + 0.05 * Math.sin(t * 6));
    });
    if (this.flash) { this.flash.t -= dt; this.hint = this.flash.text; if (this.flash.t <= 0) { this.flash = null; this.updateHint(); } }
  };
  TireGame.prototype.quality = function () { var sc = this.wheels.map(function (W) { return W.score === null ? 0 : W.score; }); return sc.length ? sc.reduce(function (a, b) { return a + b; }, 0) / sc.length : 1; };
  TireGame.prototype.timeUp = function () { this.st.finish(this.quality(), { wheels: this.wheels.length }); };
  TireGame.prototype.onFinish = function () { this.gun.visible = false; this.wheels.forEach(function (W) { W.ring.visible = false; W.nuts.forEach(function (n) { n.num.visible = false; }); }); };
  TireGame.prototype.dispose = function () {};
  TireGame.prototype.debug = function () {
    var st = this.st, W = this.wheels[this.cur];
    return { kind: "tire", wheel: this.cur, wheels: this.wheels.length, phase: W ? W.phase : "done", next: W && W.phase === "tighten" ? this.STAR[W.next] : null, showOrder: this.showOrder, mistakes: this.wheels.map(function (x) { return x.mistakes; }), scores: this.wheels.map(function (x) { return x.score; }), progress: this.progress(),
             targets: this.clickables().map(function (c) { var s = st.toScreen(c.pos); s.k = c.nut ? c.nut.k : -1; return s; }) };
  };
  TireGame.prototype.debugSkip = function () { var W = this.wheels[this.cur]; if (W && W.phase === "swapping") W.swapT = Math.max(W.swapT, 1.69); };
  TireGame.prototype.debugUse = function (k) { var c = this.clickables().find(function (x) { return k < 0 ? x.tire : x.nut && x.nut.k === k; }); if (c) this.use(c); return !!c; };

  var GAMES = { tire: TireGame, wash: WashGame, paint: PaintGame, inspect: InspectGame, repair: RepairGame, dyno: DynoGame, showroom: ShowroomGame, photo: PhotoGame };
  var ENVS = { tire: "envLift", wash: "envWash", paint: "envBooth", inspect: "envInspect", repair: "envLift", dyno: "envDyno", showroom: "envShowroom", photo: "envStudio" };

  function open(container, cfg) {
    var st = new Stage(container, cfg);
    var inst = cfg.inst || { paint: cfg.model.visual.paletteDefault, wheel: cfg.model.compat.wheelSizes[0], installedParts: [], condition: { engine: 100, body: 100, interior: 100, paint: 100 } };
    st.paintHex = inst.paint;
    st.buildCar(cfg.model, inst, cfg.brands, { lift: cfg.scene === "repair" ? 1.5 : cfg.scene === "tire" ? 0.45 : 0 });
    st[ENVS[cfg.scene] || "envStudio"]();
    st.scene.updateMatrixWorld(true);
    st.game = new GAMES[cfg.scene](st, cfg);
    if (st.fps) { var fh = { wash: "Lekeye yürü, nişangâhı tut ve basılı tut (sol tık / E / Kullan). Tavan için Q ile yüksel.", paint: "Aracın etrafında yürü; nişangâhı boyalı yüzeyde eşit hızda gezdir, aynı yerde bekleme.", inspect: "Aracın etrafında dolaş, Z ile eğil, Q ile yüksel; kusura nişan alıp tıkla.", repair: "Yanıp sönen noktaya yürü, nişan alıp tıkla; ibre yeşildeyken BOŞLUK.", tire: "Tekerin yanına çömel (Z), bijonlara nişan alıp tıkla.", photo: "Doğru açıyı bulana kadar yürü; Q/Z kamera yüksekliği. Gösterge dolunca ÇEK." }[cfg.scene]; if (fh) st.game.hint = fh; }
    st.start();
    return {
      dispose: function () { st.dispose(); },
      setPaused: function (on) { st.paused = on; },
      finishNow: function (q) { st.finish(q, { forced: true }); },
      action: function (on) { if (st.game.action) st.game.action(on); },
      turn: function (a) { if (st.fps) st.look(a * 400, 0); else st.turnBy(a); },
      move: function (x, y) { if (st.fps) st.fps.mv = { x: x, y: y }; },
      use: function (on) { st.fpsUse(on); },
      fps: !!st.fps,
      fpsAimAt: function (p) { var f = st.fps; if (!f) return false; var dx = p.x - f.x, dz = p.z - f.z; f.yaw = Math.atan2(dz, dx); f.pitch = Math.atan2(p.y - f.eye, Math.hypot(dx, dz)); st.fpsStep(0); return true; },
      fpsMoveTo: function (x, z, eye) { var f = st.fps; if (!f) return false; f.init = true; f.x = x; f.z = z; if (eye) f.eye = eye; st.fpsStep(0); return { x: f.x, z: f.z }; },
      worldTargets: function () {
        var g = st.game, list = g.dirt || g.pts || g.defects || g.spots || [];
        return list.filter(function (d) { return g.dirt ? d.h > 0 : g.pts ? d.coat < 0.85 && !d.run : g.defects ? !d.found : d.score === null; })
          .map(function (d) { var v = new T.Vector3(); if (d.mesh) d.mesh.getWorldPosition(v); else v.copy(d.pos); return { x: v.x, y: v.y, z: v.z }; });
      },
      fpsState: function () { var f = st.fps; return f ? { x: f.x, z: f.z, yaw: f.yaw, pitch: f.pitch, eye: f.eye, k: f.k, reach: f.reach, outOfReach: !!st.outOfReach } : null; },
      debug: function () { return st.game.debug ? st.game.debug() : {}; },
      stage: st
    };
  }
  root.VVJobs3D = { open: open, available: function () { return !!(T && root.VVCar3D && root.VVCar3D.available()); }, SCENES: Object.keys(GAMES) };
})(typeof self !== "undefined" ? self : this);
