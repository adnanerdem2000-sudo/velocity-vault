/* Velocity Vault — Vault Şehri 3B görünüm (Three.js r128).
   Mantık js/world.js'tedir; burada: statik şehir geometrisi (birleştirilmiş), araç/yaya/polis görselleri, gün-gece,
   birinci şahıs yürüme ve araç kameraları (takip / uzak / kaput / kokpit), girdi (klavye, fare kilidi, dokunmatik),
   kaza efektleri, mini harita ve tam harita çizimi, sentez motor sesi. */
(function (root) {
  "use strict";
  var T = root.THREE, Wd = root.VVWorld;
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function angDiff(a, b) { var d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }
  function tex(w, h, draw, repeat) {
    var c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h);
    var t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 8; t.wrapS = t.wrapT = T.RepeatWrapping;
    if (repeat) t.repeat.set(repeat[0], repeat[1]); return t;
  }
  function noise(ctx, w, h, n, a, light) { for (var i = 0; i < n; i++) { ctx.fillStyle = (light ? "rgba(255,255,255," : "rgba(0,0,0,") + (Math.random() * a) + ")"; ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2); } }
  function hexRgb(h) { var n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }

  // ---------- Dokular ----------
  function roadTex(kind) {
    return tex(256, 256, function (ctx, w, h) {
      var base = kind === "port" ? "#7d7a74" : kind === "runway" ? "#3a3c40" : kind === "highway" ? "#34363b" : "#3d3f44";
      ctx.fillStyle = base; ctx.fillRect(0, 0, w, h); noise(ctx, w, h, 2500, 0.08, true); noise(ctx, w, h, 1500, 0.12);
      var white = "rgba(240,240,236,.92)", yellow = "rgba(240,194,48,.95)";
      function solid(u, col, wd) { ctx.fillStyle = col; ctx.fillRect(u * w - wd / 2, 0, wd, h); }
      function dash(u, col, wd, on) { ctx.fillStyle = col; for (var y = 0; y < h; y += 64) ctx.fillRect(u * w - wd / 2, y, wd, on || 34); }
      if (kind === "highway" || kind === "avenue") { solid(0.035, white, 4); solid(0.965, white, 4); solid(0.49, yellow, 3); solid(0.51, yellow, 3); dash(0.25, white, 3); dash(0.75, white, 3); }
      else if (kind === "street") { solid(0.04, white, 3); solid(0.96, white, 3); dash(0.5, white, 3); }
      else if (kind === "industrial" || kind === "villa") { dash(0.5, yellow, 3, 28); if (kind === "industrial") { solid(0.05, "rgba(240,240,236,.5)", 2); solid(0.95, "rgba(240,240,236,.5)", 2); } }
      else if (kind === "port") { solid(0.04, yellow, 4); solid(0.96, yellow, 4); }
      else if (kind === "runway") { solid(0.03, white, 5); solid(0.97, white, 5); dash(0.5, white, 6, 40); }
      for (var k = 0; k < 6; k++) { ctx.fillStyle = "rgba(0,0,0,.18)"; ctx.fillRect(Math.random() * w, Math.random() * h, 30 + Math.random() * 40, 3 + Math.random() * 4); } // yama izleri
    });
  }
  function facadeTex(style, lit) {
    var cfg = {
      tower: { bg: "#34465c", win: "#7fa6c8", lit: "#ffe7a8", cols: 4, rows: 4, frame: "#22303f", glass: true },
      office: { bg: "#c9bda8", win: "#3f5368", lit: "#ffe2a0", cols: 4, rows: 4, frame: "#a99c86" },
      apartment: { bg: "#d8b48c", win: "#4a5a6c", lit: "#ffd890", cols: 4, rows: 4, frame: "#b8946c", balcony: true },
      hotel: { bg: "#ecebe6", win: "#4e7aa3", lit: "#fff0c0", cols: 4, rows: 4, frame: "#cfcdc6" },
      villa: { bg: "#efe6d6", win: "#56708a", lit: "#ffd890", cols: 2, rows: 1, frame: "#d8ccb6" },
      warehouse: { bg: "#8e959c", corr: true }, hangar: { bg: "#7b8590", corr: true }, stadium: { bg: "#b9b4aa", stripes: true }
    }[style] || { bg: "#bbb", win: "#456", lit: "#ffe0a0", cols: 4, rows: 4, frame: "#999" };
    return tex(256, 256, function (ctx, w, h) {
      ctx.fillStyle = lit ? "#000" : cfg.bg; ctx.fillRect(0, 0, w, h);
      if (!lit) noise(ctx, w, h, 1800, 0.06);
      if (cfg.corr) { if (!lit) { for (var x = 0; x < w; x += 8) { ctx.fillStyle = x % 16 ? "rgba(0,0,0,.14)" : "rgba(255,255,255,.1)"; ctx.fillRect(x, 0, 4, h); } ctx.fillStyle = "rgba(0,0,0,.2)"; ctx.fillRect(0, h - 10, w, 10); } return; }
      if (cfg.stripes) { if (!lit) { ctx.fillStyle = "#c46a1a"; ctx.fillRect(0, h * 0.18, w, 18); ctx.fillStyle = "#2a2d33"; for (var y2 = h * 0.35; y2 < h; y2 += 22) ctx.fillRect(0, y2, w, 8); } return; }
      var cw = w / cfg.cols, rh = h / cfg.rows;
      for (var i = 0; i < cfg.cols; i++) for (var j = 0; j < cfg.rows; j++) {
        var x0 = i * cw, y0 = j * rh, pad = cfg.glass ? 3 : cw * 0.2;
        if (lit) { if (Math.random() < 0.38) { ctx.fillStyle = cfg.lit; ctx.globalAlpha = 0.6 + Math.random() * 0.4; ctx.fillRect(x0 + pad, y0 + rh * 0.2, cw - pad * 2, rh * 0.62); ctx.globalAlpha = 1; } continue; }
        ctx.fillStyle = cfg.frame; ctx.fillRect(x0 + pad - 2, y0 + rh * 0.2 - 2, cw - pad * 2 + 4, rh * 0.62 + 4);
        var g = ctx.createLinearGradient(x0, y0, x0 + cw, y0 + rh); g.addColorStop(0, cfg.win); g.addColorStop(1, "rgba(255,255,255,.35)");
        ctx.fillStyle = g; ctx.fillRect(x0 + pad, y0 + rh * 0.2, cw - pad * 2, rh * 0.62);
        if (cfg.balcony) { ctx.fillStyle = "rgba(60,50,40,.55)"; ctx.fillRect(x0 + pad - 4, y0 + rh * 0.8, cw - pad * 2 + 8, 5); }
      }
    });
  }
  function storeTex(lit) { // zemin kat: dükkân vitrinleri, tenteler, tabela bantları (gece ışıklı)
    return tex(512, 128, function (ctx, w, h) {
      var awn = ["#c8102e", "#1d4ed8", "#2bb5a0", "#f2c230", "#6a0dad", "#e07b00", "#0b5d3b", "#ff3d6e"], signs = ["#15171a", "#8c1c2b", "#1f2a44", "#3a2416"];
      ctx.fillStyle = lit ? "#000" : "#6e6a64"; ctx.fillRect(0, 0, w, h);
      for (var i = 0; i < 4; i++) {
        var x0 = i * 128, c = awn[(i * 3 + 1) % awn.length];
        if (lit) { ctx.fillStyle = "rgba(255,214,150,.95)"; ctx.fillRect(x0 + 10, 44, 78, 74); ctx.fillStyle = c; ctx.fillRect(x0 + 8, 6, 112, 18); continue; }
        ctx.fillStyle = signs[i % signs.length]; ctx.fillRect(x0 + 4, 4, 120, 22);
        ctx.fillStyle = "rgba(255,255,255,.85)"; for (var k = 0; k < 6; k++) ctx.fillRect(x0 + 16 + k * 16, 11, 10, 8);
        ctx.fillStyle = c; for (var s2 = 0; s2 < 8; s2++) { ctx.fillStyle = s2 % 2 ? c : "#f4f4f2"; ctx.fillRect(x0 + 4 + s2 * 15, 28, 15, 12); }
        var g = ctx.createLinearGradient(0, 44, 0, 120); g.addColorStop(0, "#5f7d96"); g.addColorStop(1, "#2a3440"); ctx.fillStyle = g; ctx.fillRect(x0 + 10, 44, 78, 74);
        ctx.fillStyle = "rgba(255,255,255,.18)"; ctx.fillRect(x0 + 14, 48, 10, 66);
        for (var q = 0; q < 5; q++) { ctx.fillStyle = awn[(q + i) % awn.length]; ctx.fillRect(x0 + 16 + q * 14, 96 - (q % 3) * 6, 9, 22 + (q % 3) * 6); }
        ctx.fillStyle = "#2a2d33"; ctx.fillRect(x0 + 94, 46, 26, 72); ctx.fillStyle = "#8fb6d8"; ctx.fillRect(x0 + 98, 52, 18, 40); ctx.fillStyle = "#c9a66b"; ctx.fillRect(x0 + 112, 84, 3, 6);
        ctx.fillStyle = "#4a4640"; ctx.fillRect(x0 + 88, 40, 4, 88); ctx.fillRect(x0, 120, 128, 8);
      }
    });
  }
  function signTex(text, bg, fg, icon) {
    return tex(512, 128, function (ctx, w, h) {
      ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h); ctx.fillStyle = "rgba(255,255,255,.12)"; ctx.fillRect(0, 0, w, 8);
      ctx.fillStyle = fg; ctx.font = "700 60px 'Barlow Condensed', Arial Narrow, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText((icon ? icon + " " : "") + text.toLocaleUpperCase("tr-TR"), w / 2, h / 2 + 4);
    });
  }
  function labelSprite(text, bg, size) {
    var t = tex(256, 256, function (ctx, w, h) { ctx.fillStyle = bg || "rgba(21,23,26,.85)"; ctx.beginPath(); ctx.arc(128, 128, 110, 0, 7); ctx.fill(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 10; ctx.stroke(); ctx.fillStyle = "#fff"; ctx.font = "120px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(text, 128, 140); });
    var s = new T.Sprite(new T.SpriteMaterial({ map: t, transparent: true, depthWrite: false })); s.scale.set(size || 4, size || 4, 1); return s;
  }
  var fxTex = {};
  function softTex() { if (!fxTex.soft) fxTex.soft = tex(64, 64, function (ctx) { var g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.5, "rgba(255,255,255,.55)"); g.addColorStop(1, "rgba(255,255,255,0)"); ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64); }); return fxTex.soft; }
  function sparkTex() { if (!fxTex.spark) fxTex.spark = tex(32, 32, function (ctx) { var g = ctx.createRadialGradient(16, 16, 1, 16, 16, 16); g.addColorStop(0, "rgba(255,245,210,1)"); g.addColorStop(0.35, "rgba(255,180,70,.95)"); g.addColorStop(1, "rgba(255,120,30,0)"); ctx.fillStyle = g; ctx.fillRect(0, 0, 32, 32); }); return fxTex.spark; }

  // ---------- Birleştirilmiş geometri yapıcı ----------
  function Geo() { this.p = []; this.n = []; this.u = []; this.i = []; this.c = null; }
  Geo.prototype.quad = function (a, b, c, d, n, uv) { // a,b,c,d saat yönü tersine; uv: [[u,v]x4]
    var o = this.p.length / 3; [a, b, c, d].forEach(function (q) { this.p.push(q[0], q[1], q[2]); this.n.push(n[0], n[1], n[2]); }, this);
    uv.forEach(function (q) { this.u.push(q[0], q[1]); }, this); this.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  };
  Geo.prototype.box = function (x, y, z, w, h, d, opts) { // y: taban; duvarlar u = metre/su, v = metre/sv
    opts = opts || {}; var su = opts.su || 16, sv = opts.sv || 14, x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, y0 = y, y1 = y + h, ov = opts.v0 || 0;
    if (!opts.noWalls) {
      this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], [[0, ov], [w / su, ov], [w / su, h / sv + ov], [0, h / sv + ov]]);
      this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], [[0, ov], [w / su, ov], [w / su, h / sv + ov], [0, h / sv + ov]]);
      this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], [[0, ov], [d / su, ov], [d / su, h / sv + ov], [0, h / sv + ov]]);
      this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], [[0, ov], [d / su, ov], [d / su, h / sv + ov], [0, h / sv + ov]]);
    }
    if (opts.top) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], [[0, 0], [w / (opts.tu || 8), 0], [w / (opts.tu || 8), d / (opts.tu || 8)], [0, d / (opts.tu || 8)]]);
  };
  Geo.prototype.mesh = function (mat) {
    var g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(this.p, 3)); g.setAttribute("normal", new T.Float32BufferAttribute(this.n, 3)); g.setAttribute("uv", new T.Float32BufferAttribute(this.u, 2)); g.setIndex(this.i);
    var m = new T.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true; return m;
  };

  // ---------- Motor sesi ----------
  function Audio() { this.ctx = null; this.on = false; }
  Audio.prototype.init = function () {
    if (this.ctx || !(root.AudioContext || root.webkitAudioContext)) return;
    try {
      var C = this.ctx = new (root.AudioContext || root.webkitAudioContext)(), master = this.master = C.createGain(); master.gain.value = 0.0; master.connect(C.destination);
      var lp = this.lp = C.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 900; lp.connect(master);
      this.o1 = C.createOscillator(); this.o1.type = "sawtooth"; this.o2 = C.createOscillator(); this.o2.type = "square";
      var g1 = C.createGain(); g1.gain.value = 0.22; var g2 = this.g2 = C.createGain(); g2.gain.value = 0.08;
      this.o1.connect(g1).connect(lp); this.o2.connect(g2).connect(lp); this.o1.start(); this.o2.start();
      // lastik sesi: gürültü + bant geçiren
      var buf = C.createBuffer(1, C.sampleRate, C.sampleRate), dd = buf.getChannelData(0); for (var i = 0; i < dd.length; i++) dd[i] = Math.random() * 2 - 1;
      var nz = this.nz = C.createBufferSource(); nz.buffer = buf; nz.loop = true; var bp = C.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 1400; bp.Q.value = 0.8;
      var ng = this.ng = C.createGain(); ng.gain.value = 0; nz.connect(bp).connect(ng).connect(C.destination); nz.start();
      this.noiseBuf = buf;
      var so = this.siren = C.createOscillator(); so.type = "triangle"; var sg = this.sg = C.createGain(); sg.gain.value = 0; so.connect(sg).connect(C.destination); so.start();
      var ho = this.horn = C.createOscillator(); ho.type = "square"; ho.frequency.value = 415; var hg = this.hg = C.createGain(); hg.gain.value = 0; ho.connect(hg).connect(C.destination); ho.start();
    } catch (e) { this.ctx = null; }
  };
  Audio.prototype.update = function (st) {
    if (!this.ctx) return; var C = this.ctx, t = C.currentTime;
    if (C.state === "suspended" && this.on) C.resume();
    var vol = this.on && st.inCar ? 0.32 : 0;
    this.master.gain.setTargetAtTime(vol, t, 0.1);
    var f = 32 + st.rpm * 150 + (st.nitro ? 12 : 0); this.o1.frequency.setTargetAtTime(f, t, 0.05); this.o2.frequency.setTargetAtTime(f * 2.01, t, 0.05);
    this.lp.frequency.setTargetAtTime(500 + st.throttle * 1300 + st.rpm * 600, t, 0.08);
    this.ng.gain.setTargetAtTime(this.on ? clamp(st.slip, 0, 1) * 0.12 : 0, t, 0.05);
    this.sg.gain.setTargetAtTime(this.on && st.siren ? 0.035 * clamp(1 - st.sirenDist / 220, 0, 1) : 0, t, 0.1);
    if (st.siren) this.siren.frequency.setTargetAtTime(650 + Math.sin(t * 3) * 250, t, 0.05);
    this.hg.gain.setTargetAtTime(this.on && st.horn ? 0.05 : 0, t, 0.02);
  };
  Audio.prototype.shot = function (w, dist) {
    if (!this.ctx || !this.on) return; var C = this.ctx, s = C.createBufferSource(), g = C.createGain(), f = C.createBiquadFilter();
    s.buffer = this.noiseBuf; f.type = "lowpass"; f.frequency.value = w === "pompali" ? 900 : w === "makineli" ? 2400 : 1800; var vol = clamp(0.5 - dist / 300, 0.04, 0.5) * (w === "pompali" ? 1.3 : 1);
    g.gain.value = vol; g.gain.setTargetAtTime(0, C.currentTime + 0.01, w === "pompali" ? 0.09 : 0.04); s.connect(f).connect(g).connect(C.destination); s.start(); s.stop(C.currentTime + 0.35);
  };
  Audio.prototype.crash = function (mag) {
    if (!this.ctx || !this.on) return; var C = this.ctx, s = C.createBufferSource(), g = C.createGain(), f = C.createBiquadFilter();
    s.buffer = this.noiseBuf; f.type = "lowpass"; f.frequency.value = 600 + mag * 60; g.gain.value = clamp(mag / 25, 0.05, 0.5);
    g.gain.setTargetAtTime(0, C.currentTime + 0.05, 0.12); s.connect(f).connect(g).connect(C.destination); s.start(); s.stop(C.currentTime + 0.6);
  };
  Audio.prototype.dispose = function () { if (this.ctx) { try { this.ctx.close(); } catch (e) {} this.ctx = null; } };

  // ---------- Sahne ----------
  function WorldView(container, opts) {
    this.container = container; this.opts = opts; this.W = opts.W; this.S = opts.S;
    var canvas = document.createElement("canvas"); canvas.className = "race-gl"; this.canvas = canvas; canvas.tabIndex = 0;
    this.renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: "high-performance" });
    this.lowEnd = !!(root.matchMedia && root.matchMedia("(pointer: coarse)").matches); this.renderer.setPixelRatio(Math.min(this.lowEnd ? 1.25 : 1.5, root.devicePixelRatio || 1));
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = T.PCFSoftShadowMap;
    this.renderer.outputEncoding = T.sRGBEncoding; this.renderer.toneMapping = T.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.0;
    this.scene = new T.Scene(); this.camera = new T.PerspectiveCamera(70, 16 / 9, 0.1, 1600); this.scene.add(this.camera);
    this.envDay = root.VVCar3D.envFor(this.renderer, "day"); this.envNight = root.VVCar3D.envFor(this.renderer, "night"); this.scene.environment = this.envDay;
    this.carObjs = {}; this.templates = {}; this.fx = []; this.keys = {}; this.pressed = {}; this.touch = { stick: { x: 0, y: 0 } };
    this.camMode = 0; this.footCam = 1; this.camYaw = 0; this.camPitch = 0; this.camLookT = 0; this.steerVal = 0; this.time = 0; this.hour = 9; this.paused = false;
    this.camPos = new T.Vector3(); this.camLook = new T.Vector3(); this.camInit = false; this.shake = 0; this.evIdx = 0;
    this.audio = new Audio(); this.audio.on = opts.sound !== false;
    container.appendChild(canvas);
    var self = this;
    if (root.ResizeObserver) { this.ro = new ResizeObserver(function () { self.resize(); }); this.ro.observe(container); }
    this.resize(); this.buildStatic(); this.bindInput();
  }
  WorldView.prototype.resize = function () { var w = this.container.clientWidth || 800, h = this.container.clientHeight || 450; this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); if (this.room) this.room.resize(w / h); };

  WorldView.prototype.buildStatic = function () {
    var W = this.W, sc = this.scene, self = this;
    // Gökyüzü kubbesi (köşe renkleri gün saatine göre güncellenir)
    var skyGeo = new T.SphereGeometry(1400, 24, 16), cols = new Float32Array(skyGeo.attributes.position.count * 3);
    skyGeo.setAttribute("color", new T.BufferAttribute(cols, 3));
    this.sky = new T.Mesh(skyGeo, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide, fog: false, depthWrite: false })); sc.add(this.sky);
    this.sunSprite = new T.Sprite(new T.SpriteMaterial({ map: softTex(), color: 0xfff2d0, transparent: true, depthWrite: false, fog: false, blending: T.AdditiveBlending })); this.sunSprite.scale.set(160, 160, 1); sc.add(this.sunSprite);
    // Işıklar
    this.hemi = new T.HemisphereLight(0xdfe9ff, 0x5a5348, 0.5); sc.add(this.hemi);
    var sun = this.sun = new T.DirectionalLight(0xfff1dc, 1.0); sun.castShadow = true; sun.shadow.mapSize.set(this.lowEnd ? 1024 : 2048, this.lowEnd ? 1024 : 2048);
    var sh = sun.shadow.camera; sh.left = -90; sh.right = 90; sh.top = 90; sh.bottom = -90; sh.near = 10; sh.far = 500; sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02;
    sc.add(sun); sc.add(sun.target);
    // Zemin, kumsal, deniz, liman platformu
    var grass = new T.MeshStandardMaterial({ map: tex(256, 256, function (ctx, w, h) { ctx.fillStyle = "#5d7d3c"; ctx.fillRect(0, 0, w, h); for (var i = 0; i < 3000; i++) { ctx.fillStyle = ["rgba(40,70,20,.35)", "rgba(120,150,60,.3)", "rgba(80,100,40,.3)"][i % 3]; ctx.fillRect(Math.random() * w, Math.random() * h, 3, 3); } }, [180, 180]), roughness: 1 });
    // Kara kütleleri: kumsal kenarlı levha (deniz seviyesinin üstünde) + çim; Martı Adası aynı şekilde
    var sandM = new T.MeshStandardMaterial({ map: tex(128, 128, function (ctx, w, h) { ctx.fillStyle = "#d8c08a"; ctx.fillRect(0, 0, w, h); noise(ctx, w, h, 900, 0.12); }, [60, 60]), roughness: 1 });
    [W.land, W.island].forEach(function (A, k) {
      var w = A.x1 - A.x0, d = A.z1 - A.z0, cx = (A.x0 + A.x1) / 2, cz = (A.z0 + A.z1) / 2;
      var slab = new T.Mesh(new T.BoxGeometry(w, 1.4, d), sandM); slab.position.set(cx, -0.75, cz); slab.receiveShadow = true; sc.add(slab);
      var gm = new T.Mesh(new T.PlaneGeometry(w - 56, d - 56), k ? grass.clone() : grass); gm.rotation.x = -Math.PI / 2; gm.position.set(cx, -0.03, cz); gm.receiveShadow = true; sc.add(gm);
      if (k) { gm.material.map = grass.map.clone(); gm.material.map.repeat.set(30, 50); gm.material.map.needsUpdate = true; }
    });
    var seaTex = tex(256, 256, function (ctx, w, h) { ctx.fillStyle = "#2a6f9c"; ctx.fillRect(0, 0, w, h); for (var i = 0; i < 700; i++) { var x = Math.random() * w, y = Math.random() * h, l = 6 + Math.random() * 22; ctx.strokeStyle = Math.random() < 0.5 ? "rgba(255,255,255,.10)" : "rgba(10,40,70,.18)"; ctx.lineWidth = 1 + Math.random() * 2; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + l / 2, y - 3, x + l, y); ctx.stroke(); } }, [260, 260]);
    this.seaTex = seaTex;
    var sea = this.sea = new T.Mesh(new T.PlaneGeometry(W.half * 2 + 3000, W.half * 2 + 3000, 1, 1), new T.MeshStandardMaterial({ color: 0x8fb4cc, map: seaTex, roughness: 0.32, metalness: 0.15, envMapIntensity: 0.7 }));
    sea.rotation.x = -Math.PI / 2; sea.position.set(0, -0.6, 0); sc.add(sea);
    this.buildCoast();
    var concrete = new T.MeshStandardMaterial({ map: tex(128, 128, function (ctx, w, h) { ctx.fillStyle = "#9c9890"; ctx.fillRect(0, 0, w, h); noise(ctx, w, h, 1500, 0.1); ctx.strokeStyle = "rgba(0,0,0,.25)"; ctx.strokeRect(0, 0, w, h); }, [1, 1]), roughness: 0.95 });
    var pg = new Geo(), P = W.port; pg.box((P.x0 + P.x1) / 2 - 1, -2, (P.z0 + P.z1) / 2, P.x1 - P.x0 + 2, 2.01, P.z1 - P.z0, { top: true, tu: 6, su: 6, sv: 6 }); sc.add(pg.mesh(concrete));
    // Bloklar (kaldırımlar), park
    var sw = new Geo(), park = new Geo();
    W.blocks.forEach(function (b) { (b.park ? park : sw).box((b.x0 + b.x1) / 2, 0, (b.z0 + b.z1) / 2, b.x1 - b.x0, 0.16, b.z1 - b.z0, { top: true, tu: 3, su: 3, sv: 3 }); });
    var paveMat = new T.MeshStandardMaterial({ map: tex(128, 128, function (ctx, w, h) { ctx.fillStyle = "#8f8b83"; ctx.fillRect(0, 0, w, h); noise(ctx, w, h, 900, 0.1); ctx.strokeStyle = "rgba(0,0,0,.2)"; ctx.lineWidth = 2; ctx.strokeRect(0, 0, w, h); ctx.beginPath(); ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h); ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2); ctx.stroke(); }), roughness: 0.9 });
    var swm = sw.mesh(paveMat); swm.castShadow = false; sc.add(swm);
    var pkm = park.mesh(new T.MeshStandardMaterial({ map: grass.map.clone(), roughness: 1 })); pkm.material.map.repeat.set(1, 1); pkm.material.map.needsUpdate = true; pkm.castShadow = false; sc.add(pkm);
    this.buildRoads(); this.buildBuildings(); this.buildProps(); this.buildStreet(); this.buildPlaces(); this.buildAds();
  };
  WorldView.prototype.buildCoast = function () {
    var W = this.W, sc = this.scene, B = W.bridge;
    // Martı Köprüsü: tabliye, ayaklar, korkuluklar, kuleler ve askı halatları
    var deckM = new T.MeshStandardMaterial({ color: 0x8f8b83, roughness: 0.85 }), steel = new T.MeshStandardMaterial({ color: 0x9e1b22, roughness: 0.55, metalness: 0.2 }), cable = new T.MeshStandardMaterial({ color: 0xd8d8d8, roughness: 0.4, metalness: 0.6 });
    var deck = new T.Mesh(new T.BoxGeometry(B.x1 - B.x0 + 8, 1.2, B.hw * 2 + 1), deckM); deck.position.set((B.x0 + B.x1) / 2, -0.62, B.z); deck.receiveShadow = true; sc.add(deck);
    for (var x = B.x0 + 20; x < B.x1; x += 40) { var pil = new T.Mesh(new T.BoxGeometry(3, 10, B.hw * 2 - 2), deckM); pil.position.set(x, -6, B.z); sc.add(pil); }
    [-1, 1].forEach(function (s) { var rail = new T.Mesh(new T.BoxGeometry(B.x1 - B.x0, 1.1, 0.3), steel); rail.position.set((B.x0 + B.x1) / 2, 0.55, B.z + s * (B.hw + 0.4)); sc.add(rail); });
    var towers = [B.x0 + 75, B.x1 - 75];
    towers.forEach(function (tx) { [-1, 1].forEach(function (s) { var tw = new T.Mesh(new T.BoxGeometry(2.4, 46, 2.4), steel); tw.position.set(tx, 23, B.z + s * (B.hw + 1.4)); tw.castShadow = true; sc.add(tw); }); var beam = new T.Mesh(new T.BoxGeometry(2.4, 2.4, B.hw * 2 + 5), steel); beam.position.set(tx, 44, B.z); sc.add(beam); });
    var cg = new T.CylinderGeometry(0.12, 0.12, 1, 6);
    [-1, 1].forEach(function (s) {
      var pts = []; for (var i = 0; i <= 40; i++) { var x = B.x0 + (B.x1 - B.x0) * i / 40, mid = (towers[0] + towers[1]) / 2, half = (towers[1] - towers[0]) / 2, u = (x - mid) / half; pts.push(new T.Vector3(x, Math.abs(u) <= 1 ? 6 + 38 * u * u : Math.max(1.2, 44 - (Math.abs(x - mid) - half) * 0.55), B.z + s * (B.hw + 1.4))); }
      var tube = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 80, 0.28, 6, false), cable); sc.add(tube);
      for (var j = 1; j < 40; j += 1) { var p = pts[j]; if (p.y < 2) continue; var h = p.y - 1; var hc = new T.Mesh(cg, cable); hc.scale.y = h; hc.position.set(p.x, 1 + h / 2, p.z); sc.add(hc); }
    });
    // iskeleler (marinalar)
    var wood = new T.MeshStandardMaterial({ map: tex(128, 64, function (ctx, w, h) { ctx.fillStyle = "#8a6a4a"; ctx.fillRect(0, 0, w, h); ctx.strokeStyle = "rgba(0,0,0,.35)"; for (var i = 0; i < w; i += 12) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, h); ctx.stroke(); } noise(ctx, w, h, 400, 0.1); }, [8, 1]), roughness: 0.9 });
    var piers = [[600, -77, 52, 3], [600, -43, 52, 3], [600, -60, 6, 40], [1240, -317, 52, 3], [1240, -283, 52, 3], [1240, -300, 6, 40]];
    piers.forEach(function (q) { var m = new T.Mesh(new T.BoxGeometry(q[2], 0.3, q[3]), wood); m.position.set(q[0] + q[2] / 2, 0.05, q[1]); m.receiveShadow = true; sc.add(m); for (var x = q[0] + 3; x < q[0] + q[2]; x += 6) [-1, 1].forEach(function (s) { if (q[3] < 5) { var post = new T.Mesh(new T.CylinderGeometry(0.15, 0.15, 2.4, 6), wood); post.position.set(x, -0.6, q[1] + s * (q[3] / 2)); sc.add(post); } }); });
    // helipadler (apron, ada)
    var hpT = tex(256, 256, function (ctx, w, h) { ctx.fillStyle = "#3a3c40"; ctx.fillRect(0, 0, w, h); ctx.strokeStyle = "#f2c230"; ctx.lineWidth = 10; ctx.beginPath(); ctx.arc(w / 2, h / 2, w * 0.42, 0, 7); ctx.stroke(); ctx.fillStyle = "#f4f4f2"; ctx.font = "700 150px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("H", w / 2, h / 2 + 8); });
    [[205, -395], [120, -395], [1185, -390], [1150, -400]].forEach(function (q) { var pad = new T.Mesh(new T.PlaneGeometry(16, 16), new T.MeshStandardMaterial({ map: hpT, roughness: 0.8 })); pad.rotation.x = -Math.PI / 2; pad.position.set(q[0], 0.025, q[1]); sc.add(pad); });
    var apron = new T.Mesh(new T.PlaneGeometry(140, 28), new T.MeshStandardMaterial({ color: 0x55575c, roughness: 0.9 })); apron.rotation.x = -Math.PI / 2; apron.position.set(150, 0.012, -395); sc.add(apron);
    // deniz feneri
    W.props.filter(function (p) { return p.type === "lighthouse"; }).forEach(function (p) {
      var g = new T.Group(); g.position.set(p.x, 0, p.z); sc.add(g);
      for (var i = 0; i < 6; i++) { var seg = new T.Mesh(new T.CylinderGeometry(2.6 - i * 0.18, 2.8 - i * 0.18, 4, 18), new T.MeshStandardMaterial({ color: i % 2 ? 0xc8102e : 0xf4f4f2, roughness: 0.6 })); seg.position.y = 2 + i * 4; seg.castShadow = true; g.add(seg); }
      var lamp = new T.Mesh(new T.CylinderGeometry(1.6, 1.6, 2.4, 12), new T.MeshStandardMaterial({ color: 0xfff1c0, emissive: 0xfff1c0, emissiveIntensity: 0.6, transparent: true, opacity: 0.85 })); lamp.position.y = 25.2; g.add(lamp);
      var cap = new T.Mesh(new T.ConeGeometry(2.2, 2, 14), new T.MeshStandardMaterial({ color: 0x2a2d33 })); cap.position.y = 27.4; g.add(cap);
      var beam = new T.Mesh(new T.ConeGeometry(6, 90, 16, 1, true), new T.MeshBasicMaterial({ color: 0xfff1c0, transparent: true, opacity: 0.0, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide })); beam.rotation.z = Math.PI / 2; beam.position.x = 45; var piv = new T.Group(); piv.position.y = 25.2; piv.add(beam); g.add(piv);
      this.lighthouse = { lamp: lamp, piv: piv, beam: beam };
    }, this);
  };
  // GTA tarzı şehir dokusu: çatı reklam panoları (kurgusal markalar) ve sanayi/liman duvarlarında grafiti
  var ADS = [["VAULT COLA", "Serinlet!", "#c8102e", "#fff"], ["MARTI HAVA YOLLARI", "Adaya 15 dakika", "#1d6fd8", "#fff"], ["KARTAL SİGORTA", "Kaza mı? Biz varız.", "#f2c230", "#15171a"], ["DALGA JETSKI", "Denizin hızı", "#2bb5a0", "#fff"],
             ["TURBO GARAJ", "Dyno • Modifiye", "#15171a", "#ff8c00"], ["PİZZA NAPOLİ", "30 dakikada kapında", "#0b5d3b", "#fff"], ["VELOCITY GALERİ", "Hayalindeki araç", "#e8903a", "#15171a"], ["GECE KULÜBÜ NEON", "Her cuma", "#6a0dad", "#ff3d6e"]];
  function adTex(i) { var a = ADS[i % ADS.length]; return tex(512, 192, function (ctx, w, h) { ctx.fillStyle = a[2]; ctx.fillRect(0, 0, w, h); ctx.fillStyle = "rgba(255,255,255,.12)"; for (var k = 0; k < 6; k++) { ctx.beginPath(); ctx.arc(w * (0.7 + k * 0.05), h * 0.5, 120 - k * 18, 0, 7); ctx.fill(); } ctx.fillStyle = a[3]; ctx.font = "900 62px 'Barlow Condensed', Impact, Arial Narrow, sans-serif"; ctx.fillText(a[0], 24, 92); ctx.font = "700 34px 'Barlow Condensed', Arial Narrow, sans-serif"; ctx.fillText(a[1], 26, 150); ctx.strokeStyle = "rgba(0,0,0,.35)"; ctx.lineWidth = 8; ctx.strokeRect(4, 4, w - 8, h - 8); }); }
  function grafTex(i) { return tex(256, 128, function (ctx, w, h) { ctx.clearRect(0, 0, w, h); var cols = ["#ff3d6e", "#2bb5a0", "#f2c230", "#6a0dad", "#1d6fd8", "#e07b00"], words = ["VAULT", "KAOS", "ZOOM", "B-SIDE", "RIZA", "TURBO"]; ctx.lineJoin = "round"; ctx.font = "900 " + (54 + (i % 3) * 8) + "px Impact, 'Arial Black', sans-serif"; ctx.translate(w / 2, h / 2 + 18); ctx.rotate(-0.08 + (i % 4) * 0.05); ctx.textAlign = "center"; ctx.lineWidth = 12; ctx.strokeStyle = "#15171a"; ctx.strokeText(words[i % words.length], 0, 0); ctx.lineWidth = 5; ctx.strokeStyle = "#fff"; ctx.strokeText(words[i % words.length], 0, 0); ctx.fillStyle = cols[i % cols.length]; ctx.fillText(words[i % words.length], 0, 0); for (var d = 0; d < 6; d++) { ctx.fillStyle = cols[(i + 1) % cols.length]; ctx.fillRect(-90 + d * 34, 12, 3, 10 + (d * 7) % 20); } }); }
  WorldView.prototype.buildAds = function () {
    var W = this.W, sc = this.scene, post = new T.MeshStandardMaterial({ color: 0x3a3d44, roughness: 0.6, metalness: 0.5 }), n = 0, g = 0, mats = {};
    var self = this; W.buildings.forEach(function (b, i) {
      if (b.place || b.door || b.home) return;
      if ((b.district === "merkez" || b.district === "sahil" || b.district === "ada") && b.h > 22 && b.h < 90 && i % 5 === 0 && n < 26) {
        var ai = n % ADS.length; mats[ai] = mats[ai] || new T.MeshStandardMaterial({ map: adTex(ai), emissive: 0xffffff, emissiveMap: null, emissiveIntensity: 0.12, roughness: 0.6 });
        var bw = Math.min(14, b.w * 0.8), bh = bw * 0.375, grp = new T.Group(); grp.position.set(b.x, b.h, b.z); grp.rotation.y = (i % 4) * Math.PI / 2; sc.add(grp);
        var board = new T.Mesh(new T.PlaneGeometry(bw, bh), mats[ai]); board.position.set(0, 2.2 + bh / 2, 0); grp.add(board); var back = new T.Mesh(new T.BoxGeometry(bw + 0.3, bh + 0.3, 0.2), post); back.position.set(0, 2.2 + bh / 2, -0.15); grp.add(back);
        [-1, 1].forEach(function (s) { var p = new T.Mesh(new T.BoxGeometry(0.25, 2.4 + bh / 2, 0.25), post); p.position.set(s * bw * 0.35, (2.4 + bh / 2) / 2, -0.3); grp.add(p); });
        n++;
      }
      if ((b.district === "sanayi" || b.district === "liman") && i % 3 === 0 && g < 30) {
        var gm = new T.Mesh(new T.PlaneGeometry(6, 3), new T.MeshBasicMaterial({ map: grafTex(g), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
        var side = g % 4, nx = [0, 0, 1, -1][side], nz = [1, -1, 0, 0][side];
        gm.position.set(b.x + nx * (b.w / 2 + 0.05), 1.9, b.z + nz * (b.d / 2 + 0.05)); gm.rotation.y = Math.atan2(nx, nz); sc.add(gm); g++; (self.grafPos = self.grafPos || []).push({ x: gm.position.x + nx * 9, z: gm.position.z + nz * 9, yaw: Math.atan2(-nz, -nx) });
      }
    });
    this.adCount = n; this.grafCount = g;
  };
  WorldView.prototype.buildRoads = function () {
    var W = this.W, sc = this.scene, byKind = {};
    W.roads.forEach(function (rd) {
      var pts = rd.pts, n = pts.length, closed = n > 2 && pts[0][0] === pts[n - 1][0] && pts[0][1] === pts[n - 1][1];
      var g = byKind[rd.kind] = byKind[rd.kind] || new Geo(), hw = rd.w / 2, y = rd.kind === "runway" ? 0.012 : 0.02, acc = 0;
      var L = [], Rr = [], V = [];
      for (var i = 0; i < n; i++) {
        var p = pts[i], prev = pts[i > 0 ? i - 1 : (closed ? n - 2 : 0)], next = pts[i < n - 1 ? i + 1 : (closed ? 1 : n - 1)];
        var d1x = p[0] - prev[0], d1z = p[1] - prev[1], d2x = next[0] - p[0], d2z = next[1] - p[1], l1 = Math.hypot(d1x, d1z) || 1, l2 = Math.hypot(d2x, d2z) || 1;
        if (i === 0 && !closed) { d1x = d2x; d1z = d2z; l1 = l2; } if (i === n - 1 && !closed) { d2x = d1x; d2z = d1z; l2 = l1; }
        var tx = d1x / l1 + d2x / l2, tz = d1z / l1 + d2z / l2, tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
        var nx = -tz, nz = tx, miter = 1 / Math.max(0.5, nx * (-d1z / l1) + nz * (d1x / l1));
        if (i > 0) acc += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
        L.push([p[0] - nx * hw * miter, y, p[1] - nz * hw * miter]); Rr.push([p[0] + nx * hw * miter, y, p[1] + nz * hw * miter]); V.push(acc / 12);
      }
      for (var k = 0; k < n - 1; k++) g.quad(L[k], Rr[k], Rr[k + 1], L[k + 1], [0, 1, 0], [[0, V[k]], [1, V[k]], [1, V[k + 1]], [0, V[k + 1]]]);
    });
    Object.keys(byKind).forEach(function (k) { var m = byKind[k].mesh(new T.MeshStandardMaterial({ map: roadTex(k), roughness: 0.82, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })); m.castShadow = false; sc.add(m); });
    // Kavşak yamaları ve yaya geçitleri
    var patch = new Geo(), zebra = new Geo(), self = this;
    W.nodes.forEach(function (nd) {
      if (nd.edges.length < 3) return;
      var wmax = 0; nd.edges.forEach(function (id) { wmax = Math.max(wmax, W.edges[id].w); });
      var s = wmax / 2 + 0.5; patch.quad([nd.x - s, 0.03, nd.z + s], [nd.x + s, 0.03, nd.z + s], [nd.x + s, 0.03, nd.z - s], [nd.x - s, 0.03, nd.z - s], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]);
      if (Math.abs(nd.x) <= 280 && Math.abs(nd.z) <= 280) nd.edges.forEach(function (id) {
        var e = W.edges[id], o = W.nodes[e.a === nd.id ? e.b : e.a], dx = (o.x - nd.x) / e.len, dz = (o.z - nd.z) / e.len, dist = s + 2.2, cx = nd.x + dx * dist, cz = nd.z + dz * dist, hw = e.w / 2 - 0.5, nx = -dz, nz = dx, hl = 1.8;
        zebra.quad([cx - nx * hw - dx * hl, 0.035, cz - nz * hw - dz * hl], [cx - nx * hw + dx * hl, 0.035, cz - nz * hw + dz * hl], [cx + nx * hw + dx * hl, 0.035, cz + nz * hw + dz * hl], [cx + nx * hw - dx * hl, 0.035, cz + nz * hw - dz * hl], [0, 1, 0], [[0, 0], [0, 1], [hw * 2 / 1.6, 1], [hw * 2 / 1.6, 0]]);
      });
    });
    var pm = patch.mesh(new T.MeshStandardMaterial({ map: tex(64, 64, function (ctx, w, h) { ctx.fillStyle = "#3b3d42"; ctx.fillRect(0, 0, w, h); noise(ctx, w, h, 300, 0.08, true); }), roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); pm.castShadow = false; sc.add(pm);
    var zm = zebra.mesh(new T.MeshStandardMaterial({ map: tex(64, 32, function (ctx, w, h) { ctx.fillStyle = "rgba(0,0,0,0)"; ctx.clearRect(0, 0, w, h); ctx.fillStyle = "rgba(240,240,236,.9)"; ctx.fillRect(0, 0, w / 2, h); }), transparent: true, side: T.DoubleSide, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); zm.castShadow = false; sc.add(zm);
  };
  WorldView.prototype.buildBuildings = function () {
    var W = this.W, sc = this.scene, groups = {}, roof = new Geo(), roofDetail = new Geo(), villaRoof = new Geo(), store = new Geo(), ledge = new Geo(), crowns = new Geo(), self = this, tanks = [], antennas = [], helipads = [];
    var styles = { tower: "tower", office: "office", apartment: "apartment", hotel: "hotel", villa: "villa", warehouse: "warehouse", hangar: "hangar", stadium: "stadium" };
    this.facadeMats = [];
    W.buildings.forEach(function (b) {
      if (b.place && b.kind !== "stadium") return self.buildSpecial(b);
      var st = styles[b.kind] || "office", g = groups[st] = groups[st] || new Geo();
      var downtown = b.district === "merkez" && st !== "villa", gy = downtown ? 4.6 : 0;
      g.box(b.x, gy, b.z, b.w, b.h - gy, b.d, { su: st === "villa" ? 8 : 16, sv: st === "villa" ? 4 : 14, v0: b.tint * 0.5 });
      if (downtown) { store.box(b.x, 0, b.z, b.w + 0.5, gy, b.d + 0.5, { su: 16, sv: gy }); ledge.box(b.x, gy, b.z, b.w + 1.6, 0.45, b.d + 1.6, { top: true, su: 4, sv: 1, tu: 4 }); }
      if ((st === "apartment" || st === "hotel" || st === "office") && b.h > 18) for (var lv = 14; lv < b.h - 4; lv += 14) ledge.box(b.x, lv, b.z, b.w + 0.5, 0.3, b.d + 0.5, { su: 4, sv: 1 });
      if (st === "tower" && b.h > 40) { // kademeli taç, anten, helipad
        var cw = b.w * 0.72, cd = b.d * 0.72, ch = 5 + b.tint * 8; crowns.box(b.x, b.h, b.z, cw, ch, cd, { su: 16, sv: 14, top: true, tu: 8 });
        crowns.box(b.x, b.h + ch, b.z, cw * 0.6, 3, cd * 0.6, { su: 16, sv: 14, top: true, tu: 8 });
        if (b.tint > 0.55) helipads.push({ x: b.x - b.w * 0.18, z: b.z, y: b.h + 0.05 }); antennas.push({ x: b.x, z: b.z, y: b.h + ch + 3, h: 8 + b.tint * 14 });
      }
      if ((st === "apartment" || st === "office" || st === "warehouse") && b.tint < 0.6) tanks.push({ x: b.x + b.w * 0.22, z: b.z - b.d * 0.2, y: b.h });
      if (st === "villa") roofDetail.box(b.x + b.w * 0.28, b.h, b.z + b.d * 0.15, 1.1, 4.4, 1.1, { top: true, su: 2, sv: 2 });
      if (st === "villa") { // beşik çatı
        var y0 = b.h, rh = 3.2, x0 = b.x - b.w / 2 - 0.4, x1 = b.x + b.w / 2 + 0.4, z0 = b.z - b.d / 2 - 0.4, z1 = b.z + b.d / 2 + 0.4;
        villaRoof.quad([x0, y0, z1], [x1, y0, z1], [x1, y0 + rh, b.z], [x0, y0 + rh, b.z], [0, 0.7, 0.7], [[0, 0], [b.w / 3, 0], [b.w / 3, 1.5], [0, 1.5]]);
        villaRoof.quad([x1, y0, z0], [x0, y0, z0], [x0, y0 + rh, b.z], [x1, y0 + rh, b.z], [0, 0.7, -0.7], [[0, 0], [b.w / 3, 0], [b.w / 3, 1.5], [0, 1.5]]);
        villaRoof.quad([x1, y0, z1], [x1, y0, z0], [x1, y0 + rh, b.z], [x1, y0 + rh, b.z], [1, 0, 0], [[0, 0], [1, 0], [0.5, 1], [0.5, 1]]);
        villaRoof.quad([x0, y0, z0], [x0, y0, z1], [x0, y0 + rh, b.z], [x0, y0 + rh, b.z], [-1, 0, 0], [[0, 0], [1, 0], [0.5, 1], [0.5, 1]]);
      } else {
        roof.box(b.x, b.h, b.z, b.w, 0.01, b.d, { noWalls: true, top: true, tu: 6 });
        roof.box(b.x, b.h, b.z, b.w + 0.6, 1.1, b.d + 0.6, { su: 4, sv: 4 }); // korkuluk duvarı
        if (b.kind === "tower" || b.kind === "office" || b.kind === "hotel") { var n = 2 + Math.floor(b.tint * 4); for (var k = 0; k < n; k++) roofDetail.box(b.x + (((k * 37) % 7) / 7 - 0.5) * b.w * 0.6, b.h, b.z + (((k * 53) % 5) / 5 - 0.5) * b.d * 0.6, 3 + k % 2 * 2, 2 + (k % 3), 3, { top: true, su: 3, sv: 3 }); }
      }
    });
    Object.keys(groups).forEach(function (st) {
      var mat = new T.MeshStandardMaterial({ map: facadeTex(st, false), emissiveMap: facadeTex(st, true), emissive: new T.Color(0xffffff), emissiveIntensity: 0, roughness: st === "tower" ? 0.35 : 0.85, metalness: st === "tower" ? 0.4 : 0.05 });
      self.facadeMats.push(mat); sc.add(groups[st].mesh(mat));
    });
    var roofMat = new T.MeshStandardMaterial({ map: tex(64, 64, function (ctx, w, h) { ctx.fillStyle = "#5d5f63"; ctx.fillRect(0, 0, w, h); noise(ctx, w, h, 400, 0.12); }), roughness: 0.95 });
    sc.add(roof.mesh(roofMat)); sc.add(roofDetail.mesh(new T.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.6, metalness: 0.3 })));
    var storeMat = new T.MeshStandardMaterial({ map: storeTex(false), emissiveMap: storeTex(true), emissive: new T.Color(0xffffff), emissiveIntensity: 0.05, roughness: 0.5, metalness: 0.15 });
    this.facadeMats.push(storeMat); this.storeMat = storeMat; sc.add(store.mesh(storeMat));
    sc.add(ledge.mesh(new T.MeshStandardMaterial({ color: 0xc9c2b4, roughness: 0.8 })));
    var crownMat = new T.MeshStandardMaterial({ map: facadeTex("tower", false), emissiveMap: facadeTex("tower", true), emissive: new T.Color(0xffffff), emissiveIntensity: 0, roughness: 0.3, metalness: 0.5 }); this.facadeMats.push(crownMat); sc.add(crowns.mesh(crownMat));
    var dummy = new T.Object3D();
    function inst2(geo, mat, list, fn) { if (!list.length) return null; var m = new T.InstancedMesh(geo, mat, list.length); list.forEach(function (p, i) { fn(dummy, p); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); }); m.castShadow = true; sc.add(m); return m; }
    var tankM = new T.MeshStandardMaterial({ color: 0x8a6a4a, roughness: 0.9 }), legM = new T.MeshStandardMaterial({ color: 0x3a3d44, roughness: 0.6, metalness: 0.5 });
    inst2(new T.CylinderGeometry(1.6, 1.6, 3, 12).translate(0, 4.5, 0), tankM, tanks, function (d, p) { d.position.set(p.x, p.y, p.z); });
    inst2(new T.ConeGeometry(1.75, 1, 12).translate(0, 6.5, 0), tankM, tanks, function (d, p) { d.position.set(p.x, p.y, p.z); });
    inst2(new T.CylinderGeometry(0.12, 0.12, 3, 5).translate(0, 1.5, 0), legM, tanks.concat(tanks.map(function (t) { return { x: t.x + 1.8, z: t.z, y: t.y }; })), function (d, p) { d.position.set(p.x - 0.9, p.y, p.z); });
    inst2(new T.CylinderGeometry(0.15, 0.3, 1, 6).translate(0, 0.5, 0), legM, antennas, function (d, p) { d.position.set(p.x, p.y, p.z); d.scale.set(1, p.h, 1); });
    this.beacons = inst2(new T.SphereGeometry(0.35, 8, 6), new T.MeshBasicMaterial({ color: 0xff2030 }), antennas, function (d, p) { d.position.set(p.x, p.y + p.h, p.z); d.scale.set(1, 1, 1); });
    var hpTex = tex(128, 128, function (ctx, w, h) { ctx.fillStyle = "#3a3d44"; ctx.fillRect(0, 0, w, h); ctx.strokeStyle = "#f2c230"; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(64, 64, 52, 0, 7); ctx.stroke(); ctx.fillStyle = "#f4f4f2"; ctx.font = "700 72px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("H", 64, 68); });
    helipads.forEach(function (hp) { var m = new T.Mesh(new T.CircleGeometry(4.2, 28), new T.MeshStandardMaterial({ map: hpTex, roughness: 0.8 })); m.rotation.x = -Math.PI / 2; m.position.set(hp.x, hp.y + 0.02, hp.z); sc.add(m); });
    sc.add(villaRoof.mesh(new T.MeshStandardMaterial({ map: tex(64, 64, function (ctx, w, h) { ctx.fillStyle = "#8c3b2b"; ctx.fillRect(0, 0, w, h); for (var y = 0; y < h; y += 8) { ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.fillRect(0, y, w, 2); } }), roughness: 0.9, side: T.DoubleSide })));
    // Stadyum ışık kuleleri ve tabelası
    var stad = W.buildings.find(function (b) { return b.kind === "stadium"; });
    if (stad) {
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (q) { var m = new T.Mesh(new T.CylinderGeometry(0.6, 0.9, 40, 8), new T.MeshStandardMaterial({ color: 0x9aa3ad, metalness: 0.5, roughness: 0.4 })); m.position.set(stad.x + q[0] * (stad.w / 2 - 6), 20, stad.z + q[1] * (stad.d / 2 - 6)); sc.add(m); var l = new T.Mesh(new T.BoxGeometry(8, 3, 1), new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.6 })); l.position.set(m.position.x, 40, m.position.z); sc.add(l); });
      var sign = new T.Mesh(new T.PlaneGeometry(60, 15), new T.MeshStandardMaterial({ map: signTex("Vault Circuit", "#c46a1a", "#fff", "🏁"), emissive: 0xffffff, emissiveIntensity: 0.15 })); sign.position.set(stad.x, stad.h - 6, stad.z + stad.d / 2 + 0.3); sc.add(sign);
    }
  };
  WorldView.prototype.buildSpecial = function (b) {
    var sc = this.scene, pl = this.W.places.find(function (p) { return p.id === b.place; });
    var col = new T.Color(b.color || "#888"), wallM = new T.MeshStandardMaterial({ map: facadeTex(b.kind === "office" ? "office" : b.kind === "showroom" ? "tower" : "warehouse", false), color: 0xffffff, roughness: 0.8 });
    var g = new Geo(); g.box(b.x, 0, b.z, b.w, b.h, b.d, { su: 16, sv: 14 }); g.box(b.x, b.h, b.z, b.w, 0.01, b.d, { noWalls: true, top: true }); sc.add(g.mesh(wallM));
    var face = b.face || "n", fn = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] }[face], fw = face === "n" || face === "s" ? b.w : b.d, fd = face === "n" || face === "s" ? b.d : b.w;
    var fx = b.x + fn[0] * (fd / 2 + 0.05), fz = b.z + fn[1] * (fd / 2 + 0.05), rotY = Math.atan2(fn[0], fn[1]);
    // renkli bant, tabela, tente, kapı
    var band = new T.Mesh(new T.BoxGeometry(fw + 0.4, 1.4, 0.4), new T.MeshStandardMaterial({ color: col, roughness: 0.5 })); band.position.set(fx, b.h - 0.7, fz); band.rotation.y = rotY; sc.add(band);
    var sign = new T.Mesh(new T.PlaneGeometry(Math.min(fw - 2, 26), Math.min(fw - 2, 26) / 4), new T.MeshStandardMaterial({ map: signTex(b.sign || "", b.color || "#333", "#fff", pl && pl.icon), emissive: 0xffffff, emissiveIntensity: 0.2, roughness: 0.4 }));
    sign.position.set(fx + fn[0] * 0.25, Math.min(b.h - 2.2, 7.5), fz + fn[1] * 0.25); sign.rotation.y = rotY; sc.add(sign); this.signs = (this.signs || []).concat([sign]);
    var aw = new T.Mesh(new T.BoxGeometry(Math.min(fw - 4, 16), 0.3, 3), new T.MeshStandardMaterial({ color: col, roughness: 0.6 })); aw.position.set(fx + fn[0] * 1.5, 3.6, fz + fn[1] * 1.5); aw.rotation.y = rotY; aw.castShadow = true; sc.add(aw);
    var big = ["garage", "wash", "workshop", "depot"].indexOf(b.kind) >= 0, door = new T.Mesh(new T.PlaneGeometry(big ? 8 : 2.4, big ? 4.6 : 3), new T.MeshStandardMaterial({ color: big ? 0x2a2d33 : 0x6a8eb0, roughness: big ? 0.9 : 0.1, metalness: big ? 0.2 : 0.6 }));
    var off = big ? -fw * 0.18 : 0, ox = face === "n" || face === "s" ? off : 0, oz = face === "w" || face === "e" ? off : 0;
    door.position.set(fx + fn[0] * 0.07 + ox, big ? 2.3 : 1.5, fz + fn[1] * 0.07 + oz); door.rotation.y = rotY; sc.add(door);
    if (b.kind === "showroom") { var glass = new T.Mesh(new T.PlaneGeometry(fw - 4, 5), new T.MeshStandardMaterial({ color: 0x8fb6d8, roughness: 0.05, metalness: 0.8, emissive: 0x405a70, emissiveIntensity: 0.3 })); glass.position.set(fx + fn[0] * 0.08, 3, fz + fn[1] * 0.08); glass.rotation.y = rotY; sc.add(glass); }
  };
  WorldView.prototype.buildProps = function () {
    var W = this.W, sc = this.scene, self = this, dummy = new T.Object3D();
    var trees = W.props.filter(function (p) { return p.type === "tree"; }), pines = W.props.filter(function (p) { return p.type === "pine"; }), lamps = W.props.filter(function (p) { return p.type === "lamp"; });
    function inst(geo, mat, list, fn) { var m = new T.InstancedMesh(geo, mat, Math.max(1, list.length)); list.forEach(function (p, i) { fn(dummy, p, i); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); }); m.count = list.length; m.castShadow = true; m.receiveShadow = true; sc.add(m); return m; }
    var trunk = new T.MeshStandardMaterial({ color: 0x5a4030, roughness: 1 });
    inst(new T.CylinderGeometry(0.22, 0.35, 3, 6), trunk, trees.concat(pines), function (d, p) { d.position.set(p.x, 1.5 * p.s, p.z); d.rotation.set(0, 0, 0); d.scale.set(p.s, p.s, p.s); });
    var crown = inst(new T.IcosahedronGeometry(2.4, 0), new T.MeshStandardMaterial({ color: 0x3f7a35, roughness: 1, flatShading: true }), trees, function (d, p, i) { d.position.set(p.x, 4 * p.s, p.z); d.rotation.set(i, i * 2, 0); d.scale.set(p.s, p.s * 1.15, p.s); });
    if (crown.setColorAt) { var tc = new T.Color(); trees.forEach(function (p, i) { tc.setHSL(0.26 + (i % 7) * 0.012, 0.45, 0.28 + (i % 5) * 0.03); crown.setColorAt(i, tc); }); }
    inst(new T.ConeGeometry(2, 6, 7), new T.MeshStandardMaterial({ color: 0x2c5a34, roughness: 1, flatShading: true }), pines, function (d, p) { d.position.set(p.x, 5 * p.s, p.z); d.rotation.set(0, 0, 0); d.scale.set(p.s, p.s, p.s); });
    // Lambalar: direk + kol + başlık (kırılınca devrilir)
    var poleM = new T.MeshStandardMaterial({ color: 0x3a3d44, metalness: 0.5, roughness: 0.5 });
    this.lampHeadMat = new T.MeshStandardMaterial({ color: 0xfff6e0, emissive: 0xffd9a0, emissiveIntensity: 0.0 });
    this.lamps = lamps; this.lampMeshes = [
      new T.InstancedMesh(new T.CylinderGeometry(0.1, 0.14, 7, 6).translate(0, 3.5, 0), poleM, lamps.length),
      new T.InstancedMesh(new T.BoxGeometry(2.2, 0.12, 0.12).translate(1.1, 7, 0), poleM, lamps.length),
      new T.InstancedMesh(new T.BoxGeometry(0.9, 0.22, 0.45).translate(2.0, 6.9, 0), this.lampHeadMat, lamps.length)];
    this.lampMeshes.forEach(function (m) { m.castShadow = true; sc.add(m); });
    this.updateLamps(true);
    // Konteynerler
    var conts = []; W.props.filter(function (p) { return p.type === "container"; }).forEach(function (p) { for (var k = 0; k < p.stack; k++) conts.push({ x: p.x, z: p.z, y: k * 2.6, color: p.color }); });
    var cm = inst(new T.BoxGeometry(2.5, 2.6, 12.2), new T.MeshStandardMaterial({ map: tex(64, 64, function (ctx, w, h) { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, w, h); for (var x = 0; x < w; x += 6) { ctx.fillStyle = "rgba(0,0,0,.18)"; ctx.fillRect(x, 0, 3, h); } }), roughness: 0.7 }), conts, function (d, p) { d.position.set(p.x, p.y + 1.3, p.z); d.rotation.set(0, 0, 0); d.scale.set(1, 1, 1); });
    if (cm.setColorAt) conts.forEach(function (p, i) { cm.setColorAt(i, new T.Color(p.color)); });
    // Vinçler
    W.props.filter(function (p) { return p.type === "crane"; }).forEach(function (p) {
      var g = new T.Group(), m = new T.MeshStandardMaterial({ color: 0xe07b00, roughness: 0.6 });
      [[-6, -6], [6, -6], [-6, 6], [6, 6]].forEach(function (o) { var l = new T.Mesh(new T.BoxGeometry(1.2, 30, 1.2), m); l.position.set(o[0], 15, o[1]); g.add(l); });
      var top = new T.Mesh(new T.BoxGeometry(56, 2, 3), m); top.position.set(-12, 31, 0); g.add(top); var cab = new T.Mesh(new T.BoxGeometry(4, 3, 4), new T.MeshStandardMaterial({ color: 0x2a2d33 })); cab.position.set(2, 28, 0); g.add(cab);
      g.position.set(p.x, 0, p.z); g.traverse(function (o) { if (o.isMesh) o.castShadow = true; }); sc.add(g);
    });
    // Çeşme, hız kameraları
    W.props.forEach(function (p) {
      if (p.type === "fountain") { var f = new T.Mesh(new T.CylinderGeometry(5, 5.4, 0.8, 24), new T.MeshStandardMaterial({ color: 0xbab4a8 })); f.position.set(p.x, 0.4, p.z); sc.add(f); var w2 = new T.Mesh(new T.CylinderGeometry(4.5, 4.5, 0.1, 24), new T.MeshStandardMaterial({ color: 0x5aa0d0, roughness: 0.05, metalness: 0.4 })); w2.position.set(p.x, 0.75, p.z); sc.add(w2); var c = new T.Mesh(new T.CylinderGeometry(0.5, 0.8, 2.6, 10), new T.MeshStandardMaterial({ color: 0xbab4a8 })); c.position.set(p.x, 1.3, p.z); sc.add(c); }
      if (p.type === "speedcam") { var pole = new T.Mesh(new T.CylinderGeometry(0.1, 0.1, 4.5, 6), poleM); pole.position.set(p.x, 2.25, p.z); sc.add(pole); var bx = new T.Mesh(new T.BoxGeometry(0.7, 0.6, 0.9), new T.MeshStandardMaterial({ color: 0xf2c230 })); bx.position.set(p.x, 4.6, p.z); sc.add(bx); }
    });
    // Sınır tepeleri (dekor)
    var hillM = new T.MeshStandardMaterial({ color: 0x55703a, roughness: 1, flatShading: true });
    for (var i = 0; i < 26; i++) { var a = i / 26 * Math.PI * 2; if (Math.cos(a) > 0.55) continue; var h = new T.Mesh(new T.DodecahedronGeometry(90 + (i % 5) * 25, 1), hillM); h.scale.y = 0.35 + (i % 3) * 0.12; h.position.set(Math.cos(a) * 980, -10, Math.sin(a) * 980); sc.add(h); }
  };
  // Sokak eşyaları (bank, çöp kutusu, yangın musluğu, durak, saksı) ve trafik ışıkları
  WorldView.prototype.buildStreet = function () {
    var W = this.W, sc = this.scene, dummy = new T.Object3D(), items = { bench: [], bin: [], hydrant: [], stop: [], planter: [] }, kinds = ["bench", "bin", "planter", "hydrant", "bench", "bin", "stop", "planter"];
    W.blocks.forEach(function (bl, bi) {
      if (bl.district !== "merkez" || bl.park) return;
      var sides = [[bl.x0, bl.z0, bl.x1, bl.z0, Math.PI / 2], [bl.x1, bl.z0, bl.x1, bl.z1, Math.PI], [bl.x1, bl.z1, bl.x0, bl.z1, -Math.PI / 2], [bl.x0, bl.z1, bl.x0, bl.z0, 0]];
      sides.forEach(function (sd, si) {
        var len = Math.hypot(sd[2] - sd[0], sd[3] - sd[1]), dx = (sd[2] - sd[0]) / len, dz = (sd[3] - sd[1]) / len, nx = dz, nz = -dx; // içeri doğru normal
        for (var t = 14, k = bi * 3 + si; t < len - 14; t += 21, k++) {
          var kind = kinds[k % kinds.length], x = sd[0] + dx * t + nx * -0.9, z = sd[1] + dz * t + nz * -0.9;
          x = sd[0] + dx * t - nx * 0.9; z = sd[1] + dz * t - nz * 0.9; // kaldırım kenarından 0,9 m içeri
          items[kind].push({ x: x, z: z, h: Math.atan2(dx, dz) });
        }
      });
    });
    function inst(geo, mat, list, y) { if (!list.length) return; var m = new T.InstancedMesh(geo, mat, list.length); list.forEach(function (p, i) { dummy.position.set(p.x, y || 0.16, p.z); dummy.rotation.set(0, p.h, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); }); m.castShadow = true; m.receiveShadow = true; sc.add(m); }
    var wood = new T.MeshStandardMaterial({ color: 0x8a5a34, roughness: 0.85 }), iron = new T.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.5, metalness: 0.6 }), green = new T.MeshStandardMaterial({ color: 0x2f6b3a, roughness: 0.9 });
    inst(new T.BoxGeometry(1.8, 0.08, 0.45).translate(0, 0.45, 0), wood, items.bench); inst(new T.BoxGeometry(1.8, 0.45, 0.06).translate(0, 0.75, -0.22), wood, items.bench);
    inst(new T.BoxGeometry(1.7, 0.45, 0.4).translate(0, 0.22, 0), iron, items.bench.map(function (p) { return p; }), 0.12);
    inst(new T.CylinderGeometry(0.28, 0.24, 0.9, 10).translate(0, 0.45, 0), new T.MeshStandardMaterial({ color: 0x0b5d3b, roughness: 0.6, metalness: 0.3 }), items.bin);
    inst(new T.CylinderGeometry(0.14, 0.17, 0.75, 8).translate(0, 0.38, 0), new T.MeshStandardMaterial({ color: 0xc8102e, roughness: 0.5 }), items.hydrant);
    inst(new T.SphereGeometry(0.15, 8, 6).translate(0, 0.78, 0), new T.MeshStandardMaterial({ color: 0xc8102e, roughness: 0.5 }), items.hydrant);
    inst(new T.BoxGeometry(1.2, 0.6, 1.2).translate(0, 0.3, 0), new T.MeshStandardMaterial({ color: 0x9c968a, roughness: 0.9 }), items.planter);
    inst(new T.IcosahedronGeometry(0.75, 0).translate(0, 1.15, 0), green, items.planter);
    // otobüs durağı: çatı + arka cam + direk + tabela
    inst(new T.BoxGeometry(3.6, 0.12, 1.5).translate(0, 2.5, -0.2), iron, items.stop); inst(new T.BoxGeometry(3.4, 1.9, 0.05).translate(0, 1.4, -0.85), new T.MeshStandardMaterial({ color: 0x9fc4e0, transparent: true, opacity: 0.45, roughness: 0.05, metalness: 0.5 }), items.stop);
    inst(new T.BoxGeometry(0.1, 2.5, 0.1).translate(1.7, 1.25, -0.85), iron, items.stop); inst(new T.BoxGeometry(0.1, 2.5, 0.1).translate(-1.7, 1.25, -0.85), iron, items.stop);
    inst(new T.BoxGeometry(2.6, 0.1, 0.45).translate(0, 0.5, -0.6), wood, items.stop);
    inst(new T.BoxGeometry(0.8, 0.8, 0.06).translate(1.9, 2.2, 0.3), new T.MeshStandardMaterial({ color: 0x1d4ed8, emissive: 0x1d4ed8, emissiveIntensity: 0.3 }), items.stop);
    this.streetItems = items;
    // trafik ışıkları
    var self = this; this.signalHeads = [];
    var lampOn = { r: new T.MeshBasicMaterial({ color: 0xff2a2a }), y: new T.MeshBasicMaterial({ color: 0xffc43c }), g: new T.MeshBasicMaterial({ color: 0x2fe07a }) }, lampOff = new T.MeshStandardMaterial({ color: 0x1b1d22, roughness: 0.4 });
    this.sigMats = { on: lampOn, off: lampOff };
    var poleGeo = new T.CylinderGeometry(0.09, 0.11, 4.6, 8).translate(0, 2.3, 0), armGeo = new T.BoxGeometry(0.08, 0.08, 3.2).translate(0, 0, 1.6), headGeo = new T.BoxGeometry(0.36, 1.05, 0.3), lampGeo = new T.CircleGeometry(0.11, 12);
    (W.signals || []).forEach(function (id) {
      var nd = W.nodes[id], wmax = 0; nd.edges.forEach(function (eid) { wmax = Math.max(wmax, W.edges[eid].w); }); var o = wmax / 2 + 1.2;
      // her köşede bir direk; kollar o köşeye yaklaşan trafiğe bakar (sağdan gidiş)
      [[-1, 1, "ew", -Math.PI / 2], [1, -1, "ew", Math.PI / 2], [-1, -1, "ns", Math.PI], [1, 1, "ns", 0]].forEach(function (q) {
        var g = new T.Group(); g.position.set(nd.x + q[0] * o, 0.16, nd.z + q[1] * o);
        var pole = new T.Mesh(poleGeo, lampOff); pole.castShadow = true; g.add(pole);
        var face = q[3]; // ışık yüzü, kavşağa yaklaşan şeride bakar
        var head = new T.Mesh(headGeo, new T.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.5 })); head.position.set(0, 3.7, 0); head.rotation.y = face; g.add(head);
        var lamps = ["r", "y", "g"].map(function (c, i) { var l = new T.Mesh(lampGeo, lampOff); l.position.set(Math.sin(face) * 0.16, 4.05 - i * 0.33, Math.cos(face) * 0.16); l.rotation.y = face; g.add(l); return l; });
        sc.add(g); self.signalHeads.push({ node: nd, axis: q[2], lamps: lamps, state: "" });
      });
    });
  };
  WorldView.prototype.updateSignals = function () {
    var t = this.S.t, on = this.sigMats.on, off = this.sigMats.off;
    this.signalHeads.forEach(function (h) {
      var st = Wd.signalState(h.node, t); if (!st) return; var c = h.axis === "ew" ? st.ew : st.ns; if (c === h.state) return; h.state = c;
      h.lamps[0].material = c === "r" ? on.r : off; h.lamps[1].material = c === "y" ? on.y : off; h.lamps[2].material = c === "g" ? on.g : off;
    });
    if (this.beacons) this.beacons.visible = Math.floor(this.time * 1.2) % 2 === 0;
  };
  WorldView.prototype.updateLamps = function (all) {
    var dummy = new T.Object3D(), self = this, S = this.S;
    this.lamps.forEach(function (p, i) {
      var col = p.col, broken = col && col.broken;
      if (!all && !(broken && !p._fallen) && !(!broken && p._fallen)) return;
      dummy.position.set(p.x, 0, p.z); dummy.rotation.set(0, -p.h + Math.PI / 2, 0);
      if (broken) { p._fallen = true; dummy.rotation.set(0, -(col.fallDir || 0), -Math.PI / 2 + 0.08, "YXZ"); dummy.position.y = 0.15; } else p._fallen = false;
      dummy.scale.set(1, 1, 1); dummy.updateMatrix();
      self.lampMeshes.forEach(function (m) { m.setMatrixAt(i, dummy.matrix); m.instanceMatrix.needsUpdate = true; });
    });
  };
  // Girilebilir bina kapısı: cam kapı, çerçeve, neon tabela, yer halkası, küçük simge
  WorldView.prototype.buildDoor = function (p) {
    var sc = this.scene, nx = Math.cos(p.out), nz = Math.sin(p.out), rot = Math.atan2(nx, nz), fx = p.x - nx * 1.1, fz = p.z - nz * 1.1, g = new T.Group();
    g.position.set(fx, 0, fz); g.rotation.y = rot; sc.add(g);
    var frame = new T.Mesh(new T.BoxGeometry(2.6, 3.1, 0.25), new T.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.4, metalness: 0.5 })); frame.position.set(0, 1.55, 0.12); g.add(frame);
    var glass = new T.Mesh(new T.PlaneGeometry(2.1, 2.7), new T.MeshStandardMaterial({ color: 0x9fc4e0, emissive: 0xffe2a8, emissiveIntensity: 0.25, roughness: 0.05, metalness: 0.5 })); glass.position.set(0, 1.45, 0.26); g.add(glass); this.doorGlass = (this.doorGlass || []).concat([glass.material]);
    var hd = new T.Mesh(new T.BoxGeometry(0.06, 0.5, 0.06), new T.MeshStandardMaterial({ color: 0xc9ccd1, metalness: 0.9, roughness: 0.2 })); hd.position.set(0.7, 1.3, 0.3); g.add(hd);
    var sign = new T.Mesh(new T.PlaneGeometry(5.2, 1.1), new T.MeshStandardMaterial({ map: signTex(p.name, p.color, "#fff", p.icon), emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.4 })); sign.position.set(0, 3.7, 0.3); g.add(sign); this.signs = (this.signs || []).concat([sign]);
    var aw = new T.Mesh(new T.BoxGeometry(3.6, 0.15, 1.4), new T.MeshStandardMaterial({ color: new T.Color(p.color), roughness: 0.6 })); aw.position.set(0, 3.15, 0.85); aw.rotation.x = 0.18; aw.castShadow = true; g.add(aw);
    var ring = new T.Mesh(new T.RingGeometry(1.25, 1.55, 32), new T.MeshBasicMaterial({ color: new T.Color(p.color), transparent: true, opacity: 0.8, side: T.DoubleSide, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.set(p.x, 0.2, p.z); sc.add(ring);
    var ic = labelSprite(p.icon || "•", p.color, 1.6); ic.position.set(p.x, 2.6, p.z); sc.add(ic);
    this.placeObjs.push({ p: p, g: g, ring: ring, icon: ic, beam: null, door: true });
  };
  WorldView.prototype.buildPlaces = function () {
    var sc = this.scene, self = this; this.placeObjs = [];
    this.W.places.forEach(function (p) {
      if (p.type === "interior" || p.type === "home" || p.type === "hospital" || p.type === "story") return self.buildDoor(p);
      var g = new T.Group(), col = new T.Color(p.color || "#ffc43c");
      var ring = new T.Mesh(new T.RingGeometry((p.radius || 4.5) - 0.5, p.radius || 4.5, 40), new T.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85, side: T.DoubleSide, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.2; g.add(ring);
      var beam = new T.Mesh(new T.CylinderGeometry(0.9, 0.9, 30, 16, 1, true), new T.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.22, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }));
      beam.position.y = 15; g.add(beam);
      var ic = labelSprite(p.icon || "•", p.color, p.type === "race" ? 5 : 4.4); ic.position.y = p.type === "race" ? 7 : 6; g.add(ic);
      g.position.set(p.x, 0, p.z); sc.add(g); self.placeObjs.push({ p: p, g: g, ring: ring, icon: ic, beam: beam });
    });
    // görev / yarış hedefi
    var tg = this.target = new T.Group();
    var tb = new T.Mesh(new T.CylinderGeometry(3, 3, 60, 20, 1, true), new T.MeshBasicMaterial({ color: 0xffc43c, transparent: true, opacity: 0.28, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide })); tb.position.y = 30; tg.add(tb);
    var tr = new T.Mesh(new T.TorusGeometry(6.5, 0.35, 8, 48), new T.MeshBasicMaterial({ color: 0xffc43c, transparent: true, opacity: 0.9 })); tr.position.y = 7.2; tg.add(tr); this.targetRing = tr; this.targetBeam = tb;
    tg.visible = false; sc.add(tg);
  };

  // ---------- Araç görselleri ----------
  WorldView.prototype.carObj = function (v) {
    if (this.carObjs[v.id]) return this.carObjs[v.id];
    if (v.p.kind && v.p.kind !== "car" && root.VVCraft3D) {
      var co = root.VVCraft3D.build(v.p.craft, { police: v.police }), cu = co.userData;
      co.traverse(function (o) { if (o.isMesh && o.material && !o.material.transparent) o.castShadow = true; });
      co.userData = Object.assign(cu, { wheels: [], spin: 0, sc: 1, glow: new T.Group(), craft: true });
      co.rotation.order = "YZX"; this.scene.add(co); this.carObjs[v.id] = co; return co;
    }
    var m = v.model, TRAFFIC = ["#f4f4f2", "#1b1d22", "#9aa3ad", "#5c6670", "#8c1c2b", "#1d3fbf", "#c8102e", "#2a4a3a", "#d8cbb0", "#f2c230", "#3a5f8f", "#6b4a2f"];
    if (!v.paint && !v.inst && !v.police && !v.racer) v.paint = (v.id % 3 === 0) ? m.visual.paletteDefault : TRAFFIC[(v.id * 7) % TRAFFIC.length];
    var paint = v.paint || (v.inst && v.inst.paint) || (v.police ? "#f4f4f2" : m.visual.paletteDefault), key = m.id + "|" + paint + "|" + (v.inst && v.inst.vin ? v.inst.vin + (v.inst.installedParts || []).join(",") + v.inst.wheel + JSON.stringify(v.inst.style || null) : "");
    var tpl = this.templates[key];
    if (!tpl) { tpl = this.templates[key] = root.VVCar3D.build(m, v.inst || { paint: paint, wheel: m.compat.wheelSizes[0], installedParts: [], condition: { engine: 100 } }, this.opts.brands); tpl.traverse(function (o) { if (o.isMesh) o.castShadow = true; }); }
    var obj = tpl.clone(true), sc = v.p.length / tpl.userData.L; obj.scale.setScalar(sc);
    var wheels = []; obj.traverse(function (o) { if (o.userData && o.userData.wheel) wheels.push(o); });
    obj.userData = { wheels: wheels, spin: 0, sc: sc, L: tpl.userData.L, W: tpl.userData.W, H: tpl.userData.H };
    // farlar ve stop lambaları: gece parlayan sprite'lar
    var glow = new T.Group(), L = tpl.userData.L, Wd2 = tpl.userData.W, hy = tpl.userData.H * 0.38;
    [-1, 1].forEach(function (s) {
      var f = new T.Sprite(new T.SpriteMaterial({ map: softTex(), color: 0xfff1c8, transparent: true, depthWrite: false, blending: T.AdditiveBlending })); f.scale.set(9, 9, 1); f.position.set(L / 2 + 2, hy, s * Wd2 * 0.32); glow.add(f);
      var r = new T.Sprite(new T.SpriteMaterial({ map: softTex(), color: 0xff2a2a, transparent: true, depthWrite: false, blending: T.AdditiveBlending })); r.scale.set(6, 6, 1); r.position.set(-L / 2 - 1.5, hy, s * Wd2 * 0.32); r.userData.rear = true; glow.add(r);
    });
    glow.visible = false; obj.add(glow); obj.userData.glow = glow;
    if (v.police) {
      var bar = new T.Group(), bm = new T.Mesh(new T.BoxGeometry(L * 0.18, 2.4, Wd2 * 0.62), new T.MeshStandardMaterial({ color: 0x15171a })); bar.add(bm);
      var red = new T.Mesh(new T.BoxGeometry(L * 0.16, 2.6, Wd2 * 0.26), new T.MeshStandardMaterial({ color: 0xff2030, emissive: 0xff2030, emissiveIntensity: 1 })); red.position.z = -Wd2 * 0.16; bar.add(red);
      var blue = new T.Mesh(new T.BoxGeometry(L * 0.16, 2.6, Wd2 * 0.26), new T.MeshStandardMaterial({ color: 0x2050ff, emissive: 0x2050ff, emissiveIntensity: 1 })); blue.position.z = Wd2 * 0.16; bar.add(blue);
      bar.position.set(-L * 0.02, tpl.userData.H - 1, 0); obj.add(bar); obj.userData.lights = [red, blue];
      var stripe = new T.Mesh(new T.BoxGeometry(L * 0.5, 4, Wd2 + 0.6), new T.MeshStandardMaterial({ color: 0x1d3fbf })); stripe.position.set(0, tpl.userData.H * 0.3, 0); obj.add(stripe);
    }
    if (v.broken) { var hz = new T.Mesh(new T.BoxGeometry(2, 2, Wd2 + 1), new T.MeshStandardMaterial({ color: 0xffa040, emissive: 0xffa040, emissiveIntensity: 2 })); hz.position.set(-L / 2, tpl.userData.H * 0.4, 0); obj.add(hz); obj.userData.hazard = hz; }
    this.scene.add(obj); this.carObjs[v.id] = obj; return obj;
  };
  WorldView.prototype.dropCar = function (id) { var o = this.carObjs[id]; if (o) { this.scene.remove(o); delete this.carObjs[id]; } };
  WorldView.prototype.applyDamage = function (obj, c) {
    if (obj.userData.dmgApplied === c.damage) return; obj.userData.dmgApplied = c.damage;
    var df = (c.damageFront || 0) / 100, dr = (c.damageRear || 0) / 100;
    if (!this.brokenLightM) this.brokenLightM = new T.MeshStandardMaterial({ color: 0x3a3d44, roughness: 0.7 });
    var bl = this.brokenLightM;
    obj.traverse(function (o) {
      var part = o.userData && o.userData.part; if (!part) return;
      if (!o.userData.base) o.userData.base = { x: o.position.x, y: o.position.y, rz: o.rotation.z, mat: o.material };
      var B = o.userData.base;
      if (part === "bumperF") { o.position.x = B.x - df * 5; o.position.y = B.y - df * 1.2; o.rotation.z = B.rz + df * 0.16; }
      else if (part === "bumperR") { o.position.x = B.x + dr * 5; o.position.y = B.y - dr * 1.2; o.rotation.z = B.rz - dr * 0.16; }
      else if (part === "lightF") o.material = df > 0.6 ? bl : B.mat; else if (part === "lightR") o.material = dr > 0.6 ? bl : B.mat;
    });
  };
  WorldView.prototype.syncCraft = function (o, v, dt, night) {
    var u = o.userData, boat = v.p.kind === "boat";
    // sürücü / pilot: araç kullanılıyorsa koltukta oturan karakter
    if (u.seat && root.VVPeople) {
      var want = !!v.driven && !v.wrecked && !(v.parkedCraft) && (v === Wd.playerVehicle(this.S) || v.ai || v.remote);
      if (want && !u.pilot) { var look = v === Wd.playerVehicle(this.S) ? this.playerLook() : v.police ? root.VVPeople.randomLook(v.id * 7, { jacket: "#1f2a44", sleeves: true, style: "cap", capColor: "#1f2a44", bag: false }) : root.VVPeople.randomLook(v.id * 13 + 5, { bag: false }); u.pilot = new root.VVPeople.Character(look); u.pilot.root.position.set(u.seat.x, u.seat.y - 0.5, u.seat.z); u.pilot.root.rotation.y = Math.PI / 2; if (v.p.kind === "plane") u.pilot.root.scale.setScalar(0.92); if (u.pilot.shadow) u.pilot.shadow.visible = false; o.add(u.pilot.root); u.pilotPlayer = v === Wd.playerVehicle(this.S); }
      if (u.pilot) { u.pilot.root.visible = want; if (want) u.pilot.animate(dt, 0, { sit: true }); if (u.pilotPlayer && v !== Wd.playerVehicle(this.S)) { o.remove(u.pilot.root); u.pilot = null; } }
    }
    if (u.radar) u.radar.rotation.y += dt * 2;
    o.position.set(v.x, (v.y || 0) + (boat ? -0.3 : 0), v.z);
    o.rotation.set(v.roll || 0, -v.heading, -(v.pitch || 0));
    var spin = (v.rotor || 0) * dt * 42;
    u.rotors.forEach(function (r) { r.rotation.y += spin; }); u.tailRotors.forEach(function (r) { r.rotation.z += spin * 1.6; });
    if (u.disc) u.disc.material.opacity = (v.rotor || 0) > 0.6 ? 0.18 : 0;
    u.props.forEach(function (pr) { pr.rotation.x += dt * (v.throttle ? 60 : (v.driven ? 25 : 0)); });
    if (u.flame) u.flame.material.opacity = v.throttle ? 0.55 + Math.random() * 0.2 : 0;
    if (u.wake) { var sp = Math.abs(v.speed) / v.p.topSpeed; u.wake.material.opacity = Math.min(0.55, sp * 0.8); u.wake.scale.x = 0.6 + sp * 0.8; }
    if (u.nav) u.nav.visible = night > 0.25 || v.p.kind !== "boat";
    if (u.lights) { var ph = Math.floor(this.time * 6) % 2, act = v.ai && v.ai.type && v.ai.type !== "despawn"; u.lights[0].material.emissiveIntensity = act ? (ph ? 2.5 : 0.1) : 0.4; u.lights[1].material.emissiveIntensity = act ? (ph ? 0.1 : 2.5) : 0.4; }
    if (v.wrecked) {
      if (!u.burnt) { u.burnt = true; o.traverse(function (m) { if (m.isMesh && m.material && m.material.color) { m.material = m.material.clone(); m.material.color.multiplyScalar(0.25); } }); }
      u.smokeT = (u.smokeT || 0) - dt; if (u.smokeT <= 0 && (v.y || 0) > -2.5) { u.smokeT = 0.12; this.spawnFx(v.x + (Math.random() - 0.5) * 2, (v.y || 0) + 1.5, v.z + (Math.random() - 0.5) * 2, { color: Math.random() < 0.3 ? 0xff8a30 : 0x2a2a2a, size: 2.2, grow: 3, up: 3, spread: 1, life: 1.6, gravity: 0.6, opacity: 0.7, additive: false }); }
    }
    if (boat && Math.abs(v.speed) > 6 && Math.random() < dt * 20) { var bx = v.x - Math.cos(v.heading) * v.p.length * 0.5, bz = v.z - Math.sin(v.heading) * v.p.length * 0.5; this.spawnFx(bx, -0.3, bz, { color: 0xffffff, size: 0.9, grow: 1.5, up: 1.2, spread: 2, life: 0.7, gravity: -4, opacity: 0.8 }); }
    if (v.p.kind === "heli" && (v.rotor || 0) > 0.8 && (v.y || 0) < 12 && Math.random() < dt * 14) { var a = Math.random() * 6.28, r0 = 4 + Math.random() * 3, gy = Wd.groundAt(this.W, v.x, v.z); this.spawnFx(v.x + Math.cos(a) * r0, gy + 0.3, v.z + Math.sin(a) * r0, { color: this.W.isWater(v.x, v.z) ? 0xffffff : 0xc9b79a, size: 1.4, grow: 2, up: 0.4, spread: 4, vx: Math.cos(a) * 4, vz: Math.sin(a) * 4, life: 0.9, gravity: 0, opacity: 0.5 }); }
  };
  WorldView.prototype.syncHeliSpot = function (night) {
    var S = this.S, h = S.vehicles.find(function (v) { return v.ai && v.ai.type === "policeHeli"; }), pv = Wd.playerVehicle(S);
    if (!this.heliSpot) {
      this.heliSpot = new T.SpotLight(0xe8f0ff, 0, 220, 0.16, 0.5, 1); this.scene.add(this.heliSpot); this.scene.add(this.heliSpot.target);
      this.heliCone = new T.Mesh(new T.ConeGeometry(7, 1, 20, 1, true), new T.MeshBasicMaterial({ color: 0xe8f0ff, transparent: true, opacity: 0.1, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide })); this.scene.add(this.heliCone);
    }
    if (!h || h.y < 5) { this.heliSpot.intensity = 0; this.heliCone.visible = false; return; }
    var wd = S.wanted, tx = wd.seen ? (pv ? pv.x : S.player.x) : (wd.lastX || h.x), tz = wd.seen ? (pv ? pv.z : S.player.z) : (wd.lastZ || h.z);
    if (!wd.seen) { tx += Math.sin(this.time * 0.7) * 30; tz += Math.cos(this.time * 0.5) * 30; }
    this.heliSpot.position.set(h.x, h.y - 1, h.z); this.heliSpot.target.position.set(tx, 0, tz); this.heliSpot.intensity = night > 0.3 ? 4 : 0;
    var dx = tx - h.x, dy = -(h.y - 1), dz = tz - h.z, len = Math.sqrt(dx * dx + dy * dy + dz * dz);
    this.heliCone.visible = night > 0.2; this.heliCone.scale.set(1, len, 1); this.heliCone.position.set(h.x + dx / 2, h.y - 1 + dy / 2, h.z + dz / 2);
    this.heliCone.quaternion.setFromUnitVectors(new T.Vector3(0, -1, 0), new T.Vector3(dx / len, dy / len, dz / len)); this.heliCone.material.opacity = 0.07 + night * 0.08;
  };
  WorldView.prototype.syncVehicles = function (dt) {
    var S = this.S, seen = {}, self = this, night = this.night || 0, pv = Wd.playerVehicle(S);
    S.vehicles.forEach(function (v) {
      seen[v.id] = true; var o = self.carObj(v);
      o.visible = !(v.ghost && v.ai && v.ai.type === "despawn");
      if (o.userData.craft) { self.syncCraft(o, v, dt, night); return; }
      o.position.set(v.x, 0, v.z); o.rotation.set(0, -(v.heading + v.slip * 0.22), 0);
      o.rotation.x = -v.slip * 0.06 - (v.throttle - v.brake) * 0.012 * Math.min(1, Math.abs(v.speed) / 5); if (v.towedBy) o.rotation.z = -0.05;
      var u = o.userData; u.spin += v.speed * dt / (v.p.length * 0.12);
      for (var k = 0; k < u.wheels.length; k++) { var w = u.wheels[k]; w.rotation.z = -u.spin; w.rotation.y = w.userData.wheel.front ? v.steer * 0.45 : 0; }
      u.glow.visible = night > 0.3 && v.driven !== false && !v.broken;
      if (u.glow.visible) u.glow.children.forEach(function (g) { if (g.userData.rear) g.material.opacity = v.brake > 0.1 ? 1 : 0.55; });
      if (u.lights) { var ph = Math.floor(self.time * 6) % 2, act = v.ai && v.ai.type === "police"; u.lights[0].material.emissiveIntensity = act ? (ph ? 2.5 : 0.1) : 0.4; u.lights[1].material.emissiveIntensity = act ? (ph ? 0.1 : 2.5) : 0.4; }
      if (u.hazard) u.hazard.material.emissiveIntensity = Math.floor(self.time * 2) % 2 ? 2.5 : 0.1;
      self.applyDamage(o, v);
    });
    Object.keys(this.carObjs).forEach(function (id) { if (!seen[id]) { self.scene.remove(self.carObjs[id]); delete self.carObjs[id]; } });
    this.syncTags(); this.syncHeliSpot(night);
    if (this.seaTex) { this.seaTex.offset.x = (this.time * 0.004) % 1; this.seaTex.offset.y = (this.time * 0.0025) % 1; }
    if (this.lighthouse) { this.lighthouse.piv.rotation.y += dt * 0.8; this.lighthouse.beam.material.opacity = night > 0.3 ? 0.16 : 0; this.lighthouse.lamp.material.emissiveIntensity = night > 0.3 ? 2.5 : 0.6; }
    // oyuncu farı
    if (!this.headlight) { this.headlight = new T.SpotLight(0xfff1d0, 0, 70, 0.55, 0.5, 1.2); this.scene.add(this.headlight); this.scene.add(this.headlight.target); }
    if (pv && pv.p.kind && pv.p.kind !== "car") this.headlight.intensity = 0;
    else if (pv) { var fx = Math.cos(pv.heading), fz = Math.sin(pv.heading); this.headlight.position.set(pv.x + fx * 2, 1.0, pv.z + fz * 2); this.headlight.target.position.set(pv.x + fx * 25, 0, pv.z + fz * 25); this.headlight.intensity = night > 0.3 ? 2.2 : 0; } else this.headlight.intensity = 0;
  };
  // Çok oyunculu: araç üstü isim etiketleri ve yaya arkadaşlar
  function tagSprite(text, color) {
    var t = tex(256, 64, function (ctx, w, h) {
      ctx.font = "700 34px 'Barlow Condensed', Arial Narrow, sans-serif"; var tw = Math.min(w - 8, ctx.measureText(text).width + 34);
      ctx.fillStyle = "rgba(15,17,20,.78)"; ctx.fillRect((w - tw) / 2, 8, tw, 48); ctx.fillStyle = color || "#4fd8ff"; ctx.fillRect((w - tw) / 2, 8, 8, 48);
      ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(text, w / 2 + 4, 34);
    });
    var sp = new T.Sprite(new T.SpriteMaterial({ map: t, transparent: true, depthWrite: false, depthTest: false })); sp.scale.set(4.4, 1.1, 1); sp.renderOrder = 20; return sp;
  }
  WorldView.prototype.syncTags = function () {
    var self = this, seen = {}; this.tagObjs = this.tagObjs || {};
    function want(id, text, color, x, y, z) {
      seen[id] = true; var o = self.tagObjs[id];
      if (o && (o.userData.text !== text || o.userData.color !== color)) { self.scene.remove(o); o.material.map.dispose(); o.material.dispose(); o = null; }
      if (!o) { o = tagSprite(text, color); o.userData = { text: text, color: color }; self.scene.add(o); self.tagObjs[id] = o; }
      o.position.set(x, y, z); var d = Math.hypot(x - self.camera.position.x, z - self.camera.position.z), k = Math.max(1, d / 22); o.scale.set(4.4 * k, 1.1 * k, 1);
    }
    this.S.vehicles.forEach(function (v) { if (v.tag) want("v" + v.id, v.tag, v.tagColor, v.x, 2.9, v.z); });
    // yaya arkadaşlar: basit figür
    this.feetObjs = this.feetObjs || {};
    (this.remoteFeet || []).forEach(function (f) {
      want("f" + f.id, f.nick, f.color, f.x, 2.45, f.z);
      var g = self.feetObjs[f.id];
      if (!g) { var hs = 0; for (var ci = 0; ci < f.id.length; ci++) hs = (hs * 31 + f.id.charCodeAt(ci)) >>> 0; var rig = root.VVPeople ? new root.VVPeople.Character(root.VVPeople.randomLook(hs, { jacket: f.color, sleeves: true, style: "cap", capColor: f.color })) : null; g = rig ? rig.root : new T.Group(); g.userData.rig = rig; g.userData.lx = f.x; g.userData.lz = f.z; self.scene.add(g); self.feetObjs[f.id] = g; }
      var dtf = self.lastDt || 0.016, spf = Math.min(8, Math.hypot(f.x - g.userData.lx, f.z - g.userData.lz) / Math.max(0.001, dtf)); g.userData.lx = f.x; g.userData.lz = f.z;
      g.position.set(f.x, 0.02, f.z); g.rotation.y = -f.h + Math.PI / 2; g.userData.seen = self.time; if (g.userData.rig) g.userData.rig.animate(dtf, spf);
    });
    Object.keys(this.feetObjs).forEach(function (id) { if (self.feetObjs[id].userData.seen !== self.time) { self.scene.remove(self.feetObjs[id]); delete self.feetObjs[id]; } });
    Object.keys(this.tagObjs).forEach(function (id) { if (!seen[id]) { var o = self.tagObjs[id]; self.scene.remove(o); o.material.map.dispose(); o.material.dispose(); delete self.tagObjs[id]; } });
  };
  // Yayalar: örneklenmiş gövde/baş/bacak
  WorldView.prototype.syncPickups = function () {
    var S = this.S, sc = this.scene, self = this; this.pickObjs = this.pickObjs || {}; var seen = {};
    var all = (S.pickups || []).concat(S.drops || []);
    all.forEach(function (q) {
      seen[q.id] = true; var o = self.pickObjs[q.id];
      if (!o) { o = self.pickObjs[q.id] = labelSprite(q.type === "can" ? "❤" : q.type === "zirh" ? "🛡" : "₺", q.type === "can" ? "#e34f4f" : q.type === "zirh" ? "#2b6cd6" : "#2fbf71", q.type === "para" ? 0.9 : 1.3); sc.add(o); }
      o.visible = !(q.t > 0 && q.type !== "para"); o.position.set(q.x, 1.0 + Math.sin(self.time * 3 + q.x) * 0.15, q.z);
    });
    Object.keys(this.pickObjs).forEach(function (id) { if (!seen[id]) { sc.remove(self.pickObjs[id]); delete self.pickObjs[id]; } });
  };
  WorldView.prototype.syncGang = function (dt) {
    var S = this.S, sc = this.scene, self = this, seen = {}; this.gangRigs = this.gangRigs || {}; if (!root.VVPeople) return;
    var GC = {}; (this.W.gangs || []).forEach(function (g) { GC[g.id] = g.color; });
    (S.gang || []).forEach(function (m) {
      seen[m.id] = true; var r = self.gangRigs[m.id];
      if (!r) { var col = GC[m.gang] || "#c8102e"; r = self.gangRigs[m.id] = new root.VVPeople.Character(root.VVPeople.randomLook(m.id * 31 + 7, { jacket: m.look < 0.5 ? col : "#15171a", top: col, sleeves: m.look > 0.3, bottom: "#1b1d22", style: m.look < 0.6 ? "cap" : "beanie", capColor: col, bag: false, skirt: false, build: 1.06 })); sc.add(r.root); if (m.armed) r.setWeapon("tabanca"); }
      r.root.position.set(m.x, 0.02 + (Wd.surfaceAt(self.W, m.x, m.z) === "pave" ? 0.14 : 0), m.z); r.root.rotation.y = -(m.h || 0) + Math.PI / 2;
      r.animate(dt, m.ko ? 0 : m.spd || 0, { fallen: m.ko ? 1 : 0, hit: m.hitT > 0 ? m.hitT / 0.4 : 0, aim: m.aimT > 0 && !m.ko, guard: m.mode === "fight" && !m.armed && !m.ko, punch: m.punchT > 0 ? 1 - m.punchT / 0.35 : 0, punchKind: "jab" });
    });
    Object.keys(this.gangRigs).forEach(function (id) { if (!seen[id]) { sc.remove(self.gangRigs[id].root); delete self.gangRigs[id]; } });
  };
  WorldView.prototype.syncTracers = function (dt) { var sc = this.scene; this.tracers = (this.tracers || []).filter(function (t) { t.life -= dt; t.line.material.opacity = Math.max(0, t.life / 0.09); if (t.life <= 0) { sc.remove(t.line); t.line.geometry.dispose(); return false; } return true; }); };
  WorldView.prototype.syncCops = function (dt) {
    var S = this.S, sc = this.scene, self = this, seen = {}; this.copRigs = this.copRigs || {};
    if (!root.VVPeople) return;
    (S.cops || []).forEach(function (c) {
      seen[c.id] = true; var r = self.copRigs[c.id];
      if (!r) { r = self.copRigs[c.id] = new root.VVPeople.Character(root.VVPeople.randomLook(c.id * 17 + 3, { top: "#9fb4d0", jacket: "#1f2a44", sleeves: true, bottom: "#1b2233", shoes: "#111", style: "cap", capColor: "#1f2a44", bag: false, skirt: false, build: 1.08 }));
        var badge = new T.Mesh(new T.BoxGeometry(0.09, 0.06, 0.02), new T.MeshStandardMaterial({ color: 0xf2c230, metalness: 0.8, roughness: 0.3 })); badge.position.set(0.08, 1.32, 0.16); r.root.add(badge); sc.add(r.root); }
      r.root.position.set(c.x, 0.02 + (Wd.surfaceAt(self.W, c.x, c.z) === "pave" ? 0.14 : 0), c.z); r.root.rotation.y = -c.h + Math.PI / 2;
      if (c.ko) r.root.rotation.y = -(c.h || 0) + Math.PI / 2;
      r.setWeapon(S.wanted.stars >= 3 && !c.ko ? "tabanca" : null);
      r.animate(dt, c.ko ? 0 : c.spd || 0, { fallen: c.ko ? 1 : 0, hit: c.hitT > 0 ? c.hitT / 0.4 : 0, aim: c.aimT > 0 && !c.ko });
    });
    Object.keys(this.copRigs).forEach(function (id) { if (!seen[id]) { sc.remove(self.copRigs[id].root); delete self.copRigs[id]; } });
  };
  WorldView.prototype.syncPeds = function () {
    var S = this.S, sc = this.scene, N = 48;
    if (!this.pedMeshes) {
      var mk = function (geo, mat) { var m = new T.InstancedMesh(geo, mat, N); m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(N * 3).fill(1), 3); m.castShadow = true; m.count = 0; m.frustumCulled = false; sc.add(m); return m; };
      this.pedMeshes = { legs: mk(new T.BoxGeometry(0.34, 0.85, 0.22).translate(0, 0.43, 0), new T.MeshStandardMaterial({ color: 0x2d3340 })), body: mk(new T.CylinderGeometry(0.22, 0.27, 0.7, 8).translate(0, 1.2, 0), new T.MeshStandardMaterial({ color: 0xffffff })), head: mk(new T.SphereGeometry(0.15, 10, 8).translate(0, 1.72, 0), new T.MeshStandardMaterial({ color: 0xffffff })) };
    }
    var M = this.pedMeshes, d = new T.Object3D(), shirts = [0xc8102e, 0x1d4ed8, 0xf2c230, 0x2bb5a0, 0xe8e4d8, 0x6a0dad], skins = [0xf1c9a5, 0xd9a376, 0x8d5a3b], t = this.time, c = new T.Color(), self = this;
    // yakındaki yayalar: eklemli karakter (en çok RIGS), uzaktakiler: basit örnekli gövde
    var cx = this.camera.position.x, cz = this.camera.position.z, RIGS = this.lowEnd ? 12 : 22, near = S.peds.map(function (p) { return { p: p, d: Math.hypot(p.x - cx, p.z - cz) }; }).filter(function (q) { return q.d < 85; }).sort(function (a, b) { return a.d - b.d; }).slice(0, RIGS);
    var rigged = {}; this.pedRigs = this.pedRigs || {};
    if (root.VVPeople) near.forEach(function (q) {
      var p = q.p, r = self.pedRigs[p.id]; rigged[p.id] = true;
      if (!r) { r = self.pedRigs[p.id] = new root.VVPeople.Character(root.VVPeople.randomLook(p.id * 31 + p.look)); sc.add(r.root); r.lx = p.x; r.lz = p.z; }
      var dt = self.lastDt || 0.016, sp = Math.hypot(p.x - r.lx, p.z - r.lz) / Math.max(0.001, dt); r.lx = p.x; r.lz = p.z; sp = Math.min(8, sp);
      r.root.position.set(p.x, 0.16, p.z);
      var face = p.stumbleT > 0 ? -(p.fallDir || 0) + Math.PI / 2 : -p.h + Math.PI / 2;
      r.root.rotation.y = face;
      if (p.mode) { r.lx = p.x; r.lz = p.z; sp = p.spd || 0; face = p.mode === "ko" ? -(p.fallDir || 0) + Math.PI / 2 : -p.h + Math.PI / 2; r.root.rotation.y = face; r.root.position.y = 0.02 + (Wd.surfaceAt(self.W, p.x, p.z) === "pave" ? 0.14 : 0); }
      r.animate(dt, p.stumbleT > 0 || p.mode === "ko" ? 0 : p.dodgeT > 0 ? 4.5 : sp, { fallen: p.stumbleT > 0 || p.mode === "ko" ? 1 : 0, guard: p.mode === "fight", punch: p.punchT > 0 ? 1 - p.punchT / 0.35 : 0, punchKind: (p.id % 2) ? "jab" : "hook", hit: p.hitT > 0 ? p.hitT / 0.4 : 0 });
    });
    Object.keys(this.pedRigs).forEach(function (id) { if (!rigged[id]) { sc.remove(self.pedRigs[id].root); delete self.pedRigs[id]; } });
    var far = S.peds.filter(function (p) { return !rigged[p.id]; }), n = Math.min(N, far.length);
    for (var i = 0; i < n; i++) {
      var p = far[i], bob = p.stumbleT > 0 ? 0 : Math.abs(Math.sin(t * 7 + p.id)) * 0.05;
      d.position.set(p.x, bob, p.z); d.rotation.set(0, -p.h + Math.PI / 2, 0, "YXZ");
      if (p.stumbleT > 0) d.rotation.set(Math.min(1.45, (1.6 - p.stumbleT) * 4), -(p.fallDir || 0) + Math.PI / 2, 0, "YXZ");
      d.updateMatrix(); M.legs.setMatrixAt(i, d.matrix); M.body.setMatrixAt(i, d.matrix); M.head.setMatrixAt(i, d.matrix);
      if (M.body.setColorAt) { M.body.setColorAt(i, c.setHex(shirts[p.look % shirts.length])); M.head.setColorAt(i, c.setHex(skins[p.look % skins.length])); }
    }
    ["legs", "body", "head"].forEach(function (k) { M[k].count = n; M[k].instanceMatrix.needsUpdate = true; if (M[k].instanceColor) M[k].instanceColor.needsUpdate = true; });
  };

  // ---------- Efektler ----------
  WorldView.prototype.spawnFx = function (x, y, z, o) {
    var m = new T.SpriteMaterial({ map: o.texture || softTex(), color: o.color || 0xffffff, transparent: true, depthWrite: false, opacity: o.opacity || 0.9, blending: o.additive ? T.AdditiveBlending : T.NormalBlending });
    var s = new T.Sprite(m), sz = o.size || 0.3; s.scale.set(sz, sz, 1); s.position.set(x, y, z); this.scene.add(s);
    this.fx.push({ s: s, v: new T.Vector3((Math.random() - 0.5) * (o.spread || 2) + (o.vx || 0), (o.up || 1) + Math.random() * (o.upRand || 1), (Math.random() - 0.5) * (o.spread || 2) + (o.vz || 0)), life: o.life || 0.6, t: 0, grow: o.grow || 0, g: o.gravity === undefined ? -9 : o.gravity, drag: o.drag || 0 });
  };
  WorldView.prototype.updateFx = function (dt) {
    for (var i = this.fx.length - 1; i >= 0; i--) {
      var p = this.fx[i]; p.t += dt; if (p.t >= p.life) { this.scene.remove(p.s); p.s.material.dispose(); this.fx.splice(i, 1); continue; }
      p.v.y += p.g * dt; if (p.drag) p.v.multiplyScalar(Math.max(0, 1 - p.drag * dt)); p.s.position.addScaledVector(p.v, dt);
      p.s.material.opacity = (1 - p.t / p.life) * 0.9; if (p.grow) { var sc = p.s.scale.x * (1 + p.grow * dt); p.s.scale.set(sc, sc, 1); }
      if (p.s.position.y < 0.05) { p.s.position.y = 0.05; p.v.y *= -0.3; }
    }
  };
  WorldView.prototype.crashFx = function (x, z, mag, vx, vz) {
    var n = Math.min(36, Math.round(4 + mag * 1.4));
    for (var i = 0; i < n; i++) this.spawnFx(x, 0.6, z, { texture: sparkTex(), size: 0.18 + Math.random() * 0.2, spread: 6 + mag * 0.3, up: 1.5, upRand: 3, life: 0.35 + Math.random() * 0.4, gravity: -14, additive: true, color: 0xffc070, vx: (vx || 0) * 0.4, vz: (vz || 0) * 0.4 });
    if (mag > 4) for (var d = 0; d < 6; d++) this.spawnFx(x, 0.7, z, { size: 0.9 + Math.random(), color: 0xd8d2c4, spread: 2, up: 0.6, upRand: 0.6, life: 1.1, gravity: 0.2, grow: 1.3, opacity: 0.4, drag: 1.5 });
  };
  WorldView.prototype.handleEvents = function (evs) {
    var S = this.S, pv = Wd.playerVehicle(S), self = this;
    evs.forEach(function (ev) {
      if (ev.type === "shot") {
        var geo = new T.BufferGeometry().setFromPoints([new T.Vector3(ev.x0, 1.38, ev.z0), new T.Vector3(ev.x1, ev.hit ? 1.25 : 1.1, ev.z1)]);
        var line = new T.Line(geo, new T.LineBasicMaterial({ color: ev.by === "player" ? 0xffe9a0 : 0xffb070, transparent: true, opacity: 1, blending: T.AdditiveBlending, depthWrite: false }));
        self.scene.add(line); self.tracers = (self.tracers || []).concat([{ line: line, life: 0.09 }]);
        self.spawnFx(ev.x0, 1.38, ev.z0, { color: 0xffd060, size: 0.35, up: 0.2, spread: 0.6, life: 0.06, gravity: 0, additive: true });
        if (!ev.hit) self.spawnFx(ev.x1, 0.3, ev.z1, { color: 0xbdb5a5, size: 0.25, up: 1.2, spread: 1.2, life: 0.4, gravity: -5 });
        var dcam = Math.hypot(ev.x0 - self.camera.position.x, ev.z0 - self.camera.position.z); if (dcam < 140) self.audio.shot(ev.w || "tabanca", dcam);
      }
      if (ev.type === "bulletCar") { for (var bk = 0; bk < 4; bk++) self.spawnFx(ev.x, 0.9, ev.z, { color: 0xfff1a0, size: 0.12, up: 2, spread: 3, life: 0.25, gravity: -9, additive: true }); }
      if (ev.type === "hit") { for (var hk = 0; hk < 8; hk++) self.spawnFx(ev.x, 1.4, ev.z, { color: hk % 2 ? 0xffffff : 0xffd24a, size: 0.25, up: 2, spread: 3, life: 0.35, gravity: -6, additive: true }); self.shake = Math.max(self.shake || 0, 0.15); }
      if (ev.type === "ko") { for (var kk = 0; kk < 6; kk++) self.spawnFx(ev.x, 1.8, ev.z, { color: 0xffe14a, size: 0.35, up: 1.2, spread: 1.2, life: 1.2, gravity: -1, additive: true }); }
      if ((ev.type === "crash" || ev.type === "wall") && ev.x !== undefined && ev.mag > 1.5) {
        var near = Math.hypot(ev.x - self.camera.position.x, ev.z - self.camera.position.z) < 120; if (!near) return;
        var car = S.vehicles.find(function (v) { return v.id === ev.car; });
        self.crashFx(ev.x, ev.z, ev.mag, car ? car.vx : 0, car ? car.vz : 0);
        if (pv && ev.car === pv.id) { self.shake = Math.min(1.4, self.shake + ev.mag / 10); self.audio.crash(ev.mag); }
      }
      if (ev.type === "prop") { self.updateLamps(false); for (var i = 0; i < 6; i++) self.spawnFx(ev.x, 3, ev.z, { texture: sparkTex(), size: 0.25, spread: 4, up: 1, upRand: 2, life: 0.5, gravity: -12, additive: true, color: 0xffd080 }); if (pv && ev.car === pv.id) self.audio.crash(4); }
      if (ev.type === "speedcam") self.flash = 1;
    });
    // smoke from damaged player car
    if (pv && pv.damage > 55 && Math.random() < 0.3) { var fx = Math.cos(pv.heading), fz = Math.sin(pv.heading); this.spawnFx(pv.x + fx * pv.p.length * 0.38, 1, pv.z + fz * pv.p.length * 0.38, { size: 1 + Math.random() * 0.5, color: pv.damage > 85 ? 0x30333a : 0xc4c8ce, spread: 1, up: 1.6, upRand: 1, life: 1.4, gravity: 0.8, grow: 1.5, opacity: 0.55, drag: 1.4, vx: pv.vx * 0.6, vz: pv.vz * 0.6 }); }
  };

  // ---------- Gün saati ----------
  WorldView.prototype.setHour = function (h) {
    if (this.hourOverride != null) h = this.hourOverride;
    if (this._hourSet && Math.abs(h - this.hour) < 0.02) return; this._hourSet = true;
    this.hour = h; var t = clamp((h - 6) / 14.5, 0, 1), elev = Math.sin(t * Math.PI) * 62 * Math.PI / 180, az = lerp(-0.4, Math.PI + 0.4, t);
    var day = clamp(elev / (18 * Math.PI / 180), 0, 1), dusk = clamp(1 - Math.abs(t - 0.93) / 0.1, 0, 1) * (t > 0.75 ? 1 : 0) + clamp(1 - Math.abs(t - 0.05) / 0.08, 0, 1) * 0.6;
    this.night = 1 - day; this.dayK = day;
    var dir = new T.Vector3(Math.cos(az) * Math.cos(elev), Math.sin(Math.max(0.05, elev)), Math.sin(az) * Math.cos(elev) * 0.6 + 0.3).normalize(); this.sunDir = dir;
    var top = new T.Color(0x070b16).lerp(new T.Color(0x5f9ee0), day), hor = new T.Color(0x1a2034).lerp(new T.Color(0xdbe8f4), day).lerp(new T.Color(0xf09a5a), dusk * 0.6);
    var col = this.sky.geometry.attributes.color, pos = this.sky.geometry.attributes.position;
    for (var i = 0; i < pos.count; i++) { var y = pos.getY(i) / 1400, k = clamp(y * 2.2, 0, 1), c = hor.clone().lerp(top, k); if (y < 0) c = hor.clone().multiplyScalar(0.6); col.setXYZ(i, c.r, c.g, c.b); }
    col.needsUpdate = true;
    this.scene.fog = new T.Fog(hor, 160, 820); this.scene.background = hor;
    this.hemi.intensity = 0.18 + 0.42 * day; this.hemi.color.set(0x7a86a8).lerp(new T.Color(0xdfe9ff), day);
    this.sun.intensity = 0.08 + 1.0 * day; this.sun.color.set(0xfff1dc).lerp(new T.Color(0xffa060), dusk * 0.7);
    this.sunSprite.material.opacity = day > 0.05 ? 0.9 : 0; this.sunSprite.material.color.set(dusk > 0.3 ? 0xffb070 : 0xfff2d0);
    this.lampHeadMat.emissiveIntensity = this.night > 0.35 ? 2.2 : 0.05;
    var wi = this.night > 0.3 ? 1.1 * this.night : 0; this.facadeMats.forEach(function (m) { m.emissiveIntensity = wi; }); if (this.storeMat) this.storeMat.emissiveIntensity = 0.04 + this.night * 0.75;
    this.scene.environment = this.night > 0.55 ? this.envNight : this.envDay;
    this.renderer.toneMappingExposure = 0.85 + 0.25 * day;
  };

  // ---------- Girdi ----------
  WorldView.prototype.bindInput = function () {
    var self = this, keys = this.keys, c = this.canvas;
    this.onKey = function (e) {
      if (self.paused || self.hidden || e.vvHandled) return;
      var tag = e.target && e.target.tagName; if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      var k = e.key.toLowerCase(), down = e.type === "keydown";
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", " ", "tab"].indexOf(k) >= 0) e.preventDefault();
      if (down && !self.keys[k]) self.pressed[k] = true; // her zaman güncel tabloya yaz (panel kapanınca tablo yenilenebilir)
      self.keys[k] = down;
      if (down) { self.audio.init(); }
    };
    root.addEventListener("keydown", this.onKey); root.addEventListener("keyup", this.onKey);
    this.onBlur = function () { self.keys = {}; self.pressed = {}; }; root.addEventListener("blur", this.onBlur);
    this.onMouse = function (e) { if (document.pointerLockElement === c) { self.look(e.movementX || 0, e.movementY || 0); } };
    document.addEventListener("mousemove", this.onMouse);
    this.onMouseUp = function (e) { if (e.button === 0) self.mouseDown = false; }; document.addEventListener("mouseup", this.onMouseUp);
    this.drag = null;
    c.addEventListener("pointerdown", function (e) {
      self.audio.init();
      if (e.pointerType === "mouse") { if (document.pointerLockElement !== c && c.requestPointerLock) { try { c.requestPointerLock(); } catch (er) {} } else if (e.button === 0) { self.pressed.attack = true; self.mouseDown = true; } return; }
      self.drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; try { c.setPointerCapture(e.pointerId); } catch (_) {}
    });
    c.addEventListener("pointermove", function (e) { if (self.drag && e.pointerId === self.drag.id) { self.look((e.clientX - self.drag.x) * 1.6, (e.clientY - self.drag.y) * 1.6); self.drag.x = e.clientX; self.drag.y = e.clientY; } });
    c.addEventListener("pointerup", function () { self.drag = null; }); c.addEventListener("pointercancel", function () { self.drag = null; });
  };
  WorldView.prototype.look = function (dx, dy) {
    if (this.room) { var rp = this.room.player; rp.yaw += dx * 0.0025; rp.pitch = clamp(rp.pitch - dy * 0.0022, -1.3, 1.2); return; }
    var pl = this.S.player;
    if (pl.mode === "foot") { pl.yaw += dx * 0.0025; pl.pitch = clamp(pl.pitch - dy * 0.0022, -1.35, 1.25); }
    else { this.camYaw = clamp(this.camYaw - dx * 0.004, -Math.PI, Math.PI); this.camPitch = clamp(this.camPitch + dy * 0.003, -0.3, 0.8); this.camLookT = 2.2; }
  };
  WorldView.prototype.setTouch = function (name, on) { this.touch[name] = on; if (on) { this.audio.init(); if (["useCar", "interact", "camera", "horn", "attack", "weapon"].indexOf(name) >= 0) this.pressed[name] = true; } };
  WorldView.prototype.setStick = function (x, y) { this.touch.stick = { x: x, y: y }; };
  WorldView.prototype.consume = function (k) { var v = !!this.pressed[k]; this.pressed[k] = false; return v; };
  WorldView.prototype.readInput = function (dt) {
    var k = this.keys, t = this.touch, st = t.stick || { x: 0, y: 0 }, pl = this.S.player;
    var inp = { fwd: (k.w || k.arrowup || t.gas ? 1 : 0) - (k.s || k.arrowdown || t.brake ? 1 : 0) - st.y, side: (k.d || k.arrowright || t.right ? 1 : 0) - (k.a || k.arrowleft || t.left ? 1 : 0) + st.x, run: !!(k.shift || t.run || t.nitro) };
    var left = k.a || k.arrowleft || t.left || st.x < -0.3, right = k.d || k.arrowright || t.right || st.x > 0.3, target = left && !right ? -1 : right && !left ? 1 : 0;
    if (Math.abs(st.x) > 0.3) target = clamp(st.x, -1, 1);
    this.steerVal += (target - this.steerVal) * Math.min(1, (target === 0 ? 8 : 5) * dt);
    inp.drive = { throttle: k.w || k.arrowup || t.gas || st.y < -0.3 ? 1 : 0, brake: k.s || k.arrowdown || t.brake || st.y > 0.4 ? 1 : 0, steer: Math.abs(this.steerVal) < 0.02 ? 0 : this.steerVal, handbrake: !!(k[" "] || t.hb || (pl.mode === "car" && k.z)), nitro: !!(((k.shift || k.q) && pl.mode === "car") || t.nitro), allowReverse: true };
    inp.useCar = this.consume("f") || this.consume("useCar");
    inp.interact = this.consume("e") || this.consume("interact");
    inp.attack = this.consume("attack") || this.consume("j");
    inp.fire = !!(this.mouseDown || t.attack || k.j);
    inp.switchWeapon = pl.mode === "foot" && (this.consume("q") || this.consume("weapon"));
    var cPress = this.consume("c") || this.consume("cam2"), vPress = this.consume("v") || this.consume("camera");
    if (cPress || vPress) {
      if (pl.mode === "foot") { this.footCam = ((this.footCam || 0) + 1) % 3; this.camChanged = ["Birinci şahıs", "Üçüncü şahıs · omuz üstü", "Üçüncü şahıs · uzak"][this.footCam]; }
      else { this.camMode = (this.camMode + 1) % 4; this.camYaw = 0; this.camChanged = ["Takip kamerası", "Uzak takip", "Kaput kamerası", "Kokpit"][this.camMode]; }
    }
    inp.horn = !!(k.h || t.horn);
    inp.map = this.consume("m"); inp.phone = this.consume("p") || this.consume("tab"); inp.pause = this.consume("escape");
    return inp;
  };

  // ---------- Kamera ----------
  WorldView.prototype.updateCamera = function (dt) {
    var S = this.S, pl = S.player, pv = Wd.playerVehicle(S), cam = this.camera;
    if (this.cockpit) this.cockpit.visible = false;
    var inner = pv && (this.camMode === 2 || this.camMode === 3), po = pv && this.carObjs[pv.id];
    if (this.hiddenCar && this.hiddenCar !== po) { this.hiddenCar.visible = true; this.hiddenCar = null; }
    if (po) { po.visible = !inner; this.hiddenCar = inner ? po : null; }
    this.syncPlayer(dt, !pv && this.footCam > 0);
    if (!pv && this.footCam > 0) { // üçüncü şahıs: omuz üstü (1) ya da uzak (2)
      var farC = this.footCam === 2, dist = farC ? 6.2 : 3.1, sideO = farC ? 0 : 0.55, eyeY = 1.6, cpp = Math.cos(pl.pitch), dx = Math.cos(pl.yaw) * cpp, dz = Math.sin(pl.yaw) * cpp, dy = Math.sin(pl.pitch);
      var rx = -Math.sin(pl.yaw), rz = Math.cos(pl.yaw), hx = pl.x + rx * sideO, hz = pl.z + rz * sideO;
      var W2 = this.W, f2 = 1;
      for (var tries = 0; tries < 8; tries++) { var tx2 = hx - dx * dist * f2, tz2 = hz - dz * dist * f2, hit = W2.colGrid.query(tx2, tz2, 2).some(function (c) { return c.kind === "building" && Math.abs(tx2 - c.x) < c.hx + 0.4 && Math.abs(tz2 - c.z) < c.hz + 0.4; }); if (!hit) break; f2 -= 0.12; }
      var ty = Math.max(0.5, eyeY - dy * dist * f2 + (farC ? 0.9 : 0.25));
      var tp = new T.Vector3(hx - dx * dist * f2, ty, hz - dz * dist * f2), kk = 1 - Math.pow(0.0005, dt);
      if (!this.footInit) { this.camPos.copy(tp); this.footInit = true; } else this.camPos.lerp(tp, kk);
      cam.position.copy(this.camPos); this.camLook.set(hx + dx * 8, eyeY + dy * 8, hz + dz * 8); cam.lookAt(this.camLook);
      cam.fov += ((farC ? 62 : 66) - cam.fov) * Math.min(1, dt * 5); cam.updateProjectionMatrix(); this.camInit = false; return;
    }
    this.footInit = false;
    if (!pv) { // birinci şahıs
      var bob = Math.hypot(pl.vx, pl.vz) > 0.5 ? Math.sin(this.time * (Math.hypot(pl.vx, pl.vz) > 5 ? 13 : 9)) * 0.035 : 0;
      cam.position.set(pl.x, 1.68 + bob, pl.z);
      var cp = Math.cos(pl.pitch); this.camLook.set(pl.x + Math.cos(pl.yaw) * cp, 1.68 + Math.sin(pl.pitch), pl.z + Math.sin(pl.yaw) * cp); cam.lookAt(this.camLook);
      cam.fov += (72 - cam.fov) * Math.min(1, dt * 5); cam.updateProjectionMatrix(); this.camInit = false; return;
    }
    var h = pv.heading, spd = Math.max(0, pv.speed), k = 1 - Math.pow(0.0006, dt), vy0 = pv.y || 0, air = pv.p.kind === "heli" || pv.p.kind === "plane", bigBoat = pv.p.kind === "boat" && pv.p.length > 6;
    if (this.camLookT > 0) this.camLookT -= dt; else { this.camYaw *= Math.pow(0.05, dt); this.camPitch *= Math.pow(0.05, dt); }
    if (this.camMode === 2 || this.camMode === 3) { // kaput / kokpit
      var fwd = this.camMode === 2 ? pv.p.length * 0.12 : -pv.p.length * 0.05, up = (this.camMode === 2 ? 1.25 : 1.12) + vy0 + (air ? 0.7 : pv.p.kind === "boat" ? 0.6 : 0), side = this.camMode === 3 ? -0.38 : 0;
      if (air && this.camMode === 2) { fwd = pv.p.length * 0.3; up = vy0 + 1.9; }
      var ch = Math.cos(h), sh = Math.sin(h);
      cam.position.set(pv.x + ch * fwd - sh * side, up, pv.z + sh * fwd + ch * side);
      var lh = h + this.camYaw; this.camLook.set(cam.position.x + Math.cos(lh) * 10, up - 0.4 + this.camPitch * -6, cam.position.z + Math.sin(lh) * 10); cam.lookAt(this.camLook);
      if (this.camMode === 3 && !pv.p.kind || this.camMode === 3 && pv.p.kind === "car") this.showCockpit(pv);
      cam.fov += ((this.camMode === 3 ? 72 : 68) + Math.min(14, spd * 0.18) + (pv.nitroOn ? 6 : 0) - cam.fov) * k; cam.updateProjectionMatrix(); this.camInit = false; return;
    }
    var far = this.camMode === 1, back = (far ? 11 : 6.8) + spd * 0.05 + pv.p.length * 0.25, upc = (far ? 4.6 : 2.6) + spd * 0.01 + this.camPitch * 4;
    if (air) { back = (far ? 30 : 17) + spd * 0.06 + pv.p.length * 0.3; upc = (far ? 11 : 5.5) + this.camPitch * 6 - (pv.vy || 0) * 0.15; }
    else if (bigBoat) { back += pv.p.length * 0.25; upc += pv.p.length * 0.12; }
    upc += vy0;
    if (S.mission && S.mission.broken && S.vehicles.some(function (v) { return v.towedBy === pv.id; })) { back += 6; upc += 2; }
    var ah = h + Math.PI * 0 + this.camYaw, px = pv.x - Math.cos(ah) * back, pz = pv.z - Math.sin(ah) * back, py = upc;
    if (!this.camInit) { this.camPos.set(px, py, pz); this.camInit = true; }
    this.camPos.x += (px - this.camPos.x) * k; this.camPos.y += (py - this.camPos.y) * k; this.camPos.z += (pz - this.camPos.z) * k;
    // kamera çarpışması: binaların içine girmesin (araca doğru kısalt), araçların içindeyse yüksel
    var W = this.W, cp = this.camPos, self2 = this;
    function inside(x, z) { var near = W.colGrid.query(x, z, 3); for (var i = 0; i < near.length; i++) { var c = near[i]; if (c.kind === "building" && Math.abs(x - c.x) < c.hx + 0.6 && Math.abs(z - c.z) < c.hz + 0.6) return true; } return false; }
    if (!air && inside(cp.x, cp.z)) { for (var f = 0.85; f > 0.15; f -= 0.1) { var tx = pv.x + (cp.x - pv.x) * f, tz = pv.z + (cp.z - pv.z) * f; if (!inside(tx, tz)) { cp.x = tx; cp.z = tz; break; } } }
    for (var vi = 0; vi < S.vehicles.length; vi++) { var o = S.vehicles[vi]; if (o === pv) continue; var dx = cp.x - o.x, dz = cp.z - o.z; if (Math.abs(dx) > 8 || Math.abs(dz) > 8) continue; var lx = dx * Math.cos(o.heading) + dz * Math.sin(o.heading), lz = -dx * Math.sin(o.heading) + dz * Math.cos(o.heading); if (Math.abs(lx) < o.p.length / 2 + 0.6 && Math.abs(lz) < o.p.widthM / 2 + 0.6) cp.y = Math.max(cp.y, 3.4); }
    cam.position.copy(this.camPos);
    if (this.shake > 0.01) { cam.position.x += (Math.random() - 0.5) * this.shake * 0.5; cam.position.y += (Math.random() - 0.5) * this.shake * 0.35; cam.position.z += (Math.random() - 0.5) * this.shake * 0.5; this.shake *= Math.pow(0.02, dt); } else this.shake = 0;
    if (air) { // hava kamerası: bina hacmine (çatı yüksekliğine kadar) girmesin, araca doğru kısalt / yüksel
      var inB = function (x, y, z) { var nb = W.colGrid.query(x, z, 3); for (var q = 0; q < nb.length; q++) { var c = nb[q]; if (c.kind === "building" && c.h && Math.abs(x - c.x) < c.hx + 1 && Math.abs(z - c.z) < c.hz + 1 && y < c.h + 1) return c; } return null; };
      if (inB(cp.x, cp.y, cp.z)) { var okC = false; for (var ff = 0.85; ff > 0.1; ff -= 0.08) { var ax = pv.x + (cp.x - pv.x) * ff, ay = vy0 + 2 + (cp.y - vy0 - 2) * ff, az = pv.z + (cp.z - pv.z) * ff; if (!inB(ax, ay, az)) { cp.x = ax; cp.y = ay; cp.z = az; okC = true; break; } } if (!okC) { var bb = inB(cp.x, cp.y, cp.z); if (bb) cp.y = bb.h + 2; } }
    }
    if (cp.y < -0.2) cp.y = -0.2;
    if (air && cam.position.y < Wd.groundAt(this.W, cam.position.x, cam.position.z) + 1.5) cam.position.y = Wd.groundAt(this.W, cam.position.x, cam.position.z) + 1.5;
    this.camLook.set(pv.x + Math.cos(h) * (air ? 12 : 5), 1.1 + vy0 + (air ? 1 : 0), pv.z + Math.sin(h) * (air ? 12 : 5)); cam.lookAt(this.camLook);
    cam.fov += (62 + Math.min(16, spd * 0.2) + (pv.nitroOn ? 7 : 0) - cam.fov) * k; cam.updateProjectionMatrix();
  };
  // Oyuncu karakteri: üçüncü şahısta görünür, yürüme yönüne döner
  WorldView.prototype.syncPlayer = function (dt, visible) {
    if (!root.VVPeople) return;
    var pl = this.S.player;
    if (!this.playerRig) {
      this.playerRig = new root.VVPeople.Character(this.playerLook());
      this.scene.add(this.playerRig.root); this.playerFace = pl.yaw;
    }
    var r = this.playerRig, sp = Math.hypot(pl.vx, pl.vz);
    r.root.visible = visible; if (!visible) return;
    var aimingNow = pl.aimT > 0 || pl.swingT > 0;
    if (aimingNow) { var dA = pl.yaw - this.playerFace; while (dA > Math.PI) dA -= Math.PI * 2; while (dA < -Math.PI) dA += Math.PI * 2; this.playerFace += dA * Math.min(1, dt * 18); }
    else if (sp > 0.4) { var want = Math.atan2(pl.vz, pl.vx), d = want - this.playerFace; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; this.playerFace += d * Math.min(1, dt * 10); }
    r.root.position.set(pl.x, 0.02 + (this.W && Wd.surfaceAt(this.W, pl.x, pl.z) === "pave" ? 0.14 : 0), pl.z); r.root.rotation.y = -this.playerFace + Math.PI / 2;
    r.setWeapon(pl.weapon && pl.weapon !== "yumruk" ? pl.weapon : null);
    var isGun = pl.weapon === "tabanca" || pl.weapon === "pompali" || pl.weapon === "makineli";
    if (pl.swingT > 0) this.lastAtkTime = this.time;
    var fighting = this.time - (this.lastAtkTime === undefined ? -99 : this.lastAtkTime) < 2.5;
    r.animate(dt, sp, { fallen: this.S.hitT > 0.5 || pl.hp <= 0 ? 1 : 0, guard: fighting && sp < 4, punch: !isGun && pl.swingT > 0 ? 1 - pl.swingT / 0.32 : 0, punchKind: pl.swingKind, hit: pl.hurtT > 0 ? pl.hurtT / 0.35 : 0, aim: isGun && pl.aimT > 0, recoil: pl.shootT > 0 ? pl.shootT / 0.12 : 0, twoHand: pl.weapon === "pompali" || pl.weapon === "makineli" });
  };
  WorldView.prototype.playerLook = function () {
    var col = this.opts.playerColor || "#e8903a", o = this.opts.outfit || {};
    return root.VVPeople.randomLook(7, Object.assign({ skin: "#d9a376", hair: "#1b1612", style: "short", top: "#f4f4f2", jacket: col, sleeves: true, bottom: "#1f2a44", shoes: "#f4f4f2", bag: false, skirt: false, height: 1.0, build: 1.04, capColor: col }, o));
  };
  WorldView.prototype.setOutfit = function (o) { this.opts.outfit = o; if (this.playerRig) { this.scene.remove(this.playerRig.root); this.playerRig = null; } if (this.room) this.room.setPlayerLook(this.playerLook()); };
  WorldView.prototype.enterRoom = function (place) {
    if (!root.VVInteriors) return null;
    var room = new root.VVInteriors.Room(place.interior, { seed: place.id.length * 131 + Math.round(place.x), career: place.career, employer: place.employer, color: place.color, home: place.home, owned: !!place.owned, name: place.name, jailed: !!place.jailed });
    room.resize(this.camera.aspect); room.setPlayerLook(this.playerLook()); room.setDay(this.night || 0); room.place = place;
    if (root.VVCar3D && root.VVCar3D.envFor) room.scene.environment = root.VVCar3D.envFor(this.renderer, "day");
    if (this.audio.master) this.audio.master.gain.value = 0;
    this.room = room; return room;
  };
  WorldView.prototype.exitRoom = function () { if (this.room) { this.room.dispose(); this.room = null; this.camInit = false; this.footInit = false; } };
  WorldView.prototype.setPlayerColor = function (col) { this.opts.playerColor = col; if (this.playerRig) { this.scene.remove(this.playerRig.root); this.playerRig = null; } };
  WorldView.prototype.showCockpit = function (pv) {
    if (!this.cockpit) {
      var g = new T.Group(), dark = new T.MeshStandardMaterial({ color: 0x1b1d22, roughness: 0.8 }), trim = new T.MeshStandardMaterial({ color: 0x3a3d44, roughness: 0.5, metalness: 0.4 });
      var dash = new T.Mesh(new T.BoxGeometry(1.8, 0.28, 0.5), dark); dash.position.set(0.1, -0.52, -0.95); g.add(dash);
      var hood = new T.Mesh(new T.BoxGeometry(0.5, 0.18, 0.3), dark); hood.position.set(-0.05, -0.36, -0.85); g.add(hood);
      var wheel = this.wheel = new T.Mesh(new T.TorusGeometry(0.19, 0.025, 8, 32), trim); wheel.position.set(-0.02, -0.38, -0.62); wheel.rotation.x = -0.35; g.add(wheel);
      var spoke = new T.Mesh(new T.BoxGeometry(0.34, 0.03, 0.02), trim); wheel.add(spoke);
      [-1, 1].forEach(function (s) { var p = new T.Mesh(new T.BoxGeometry(0.06, 0.9, 0.06), dark); p.position.set(s * 0.82, -0.05, -0.95); p.rotation.z = -s * 0.32; g.add(p); });
      var roof = new T.Mesh(new T.BoxGeometry(1.8, 0.05, 0.5), dark); roof.position.set(0.1, 0.38, -0.8); g.add(roof);
      this.gaugeCanvas = document.createElement("canvas"); this.gaugeCanvas.width = 256; this.gaugeCanvas.height = 128; this.gaugeTex = new T.CanvasTexture(this.gaugeCanvas);
      var gauge = new T.Mesh(new T.PlaneGeometry(0.34, 0.17), new T.MeshBasicMaterial({ map: this.gaugeTex })); gauge.position.set(-0.02, -0.4, -0.75); gauge.rotation.x = -0.35; g.add(gauge);
      g.traverse(function (o) { o.renderOrder = 10; if (o.material) o.material.depthTest = true; });
      this.cockpit = g; this.camera.add(g);
    }
    this.cockpit.visible = true; this.wheel.rotation.z = -pv.steer * 1.4;
    var ctx = this.gaugeCanvas.getContext("2d"); ctx.fillStyle = "#0b0d12"; ctx.fillRect(0, 0, 256, 128); ctx.fillStyle = "#ff8c3a"; ctx.font = "700 54px sans-serif"; ctx.textAlign = "center"; ctx.fillText(Math.round(Math.abs(pv.speed) * 3.6), 128, 64);
    ctx.fillStyle = "#9aa3ad"; ctx.font = "20px sans-serif"; ctx.fillText("km/s · " + (pv.gear < 0 ? "R" : pv.gear), 128, 98); ctx.fillStyle = "#2fbf71"; ctx.fillRect(20, 112, 216 * pv.rpm, 8); this.gaugeTex.needsUpdate = true;
  };

  // ---------- Hedef işaretleri ----------
  WorldView.prototype.setTarget = function (pt, color) {
    if (!pt) { this.target.visible = false; return; }
    this.target.visible = true;
    if (color) { this.targetRing.material.color.set(color); this.targetBeam.material.color.set(color); }
    if (pt.ring) { // hava parkuru: havada dikey halka
      var k = pt.ring / 6.5; this.target.position.set(pt.x, (pt.y || 0) - 7.2 * k, pt.z); this.target.scale.setScalar(k); this.targetBeam.visible = false;
    } else { this.target.position.set(pt.x, 0, pt.z); this.target.scale.setScalar(1); this.targetBeam.visible = true; }
    this.targetRing.rotation.y = pt.h !== undefined ? -pt.h + Math.PI / 2 : this.time;
  };

  // ---------- Döngü ----------
  WorldView.prototype.start = function (onFrame) {
    var self = this; this.running = true; this.onFrame = onFrame; this.last = performance.now();
    function loop(t) {
      if (!self.running) return;
      var dt = Math.min(0.05, (t - self.last) / 1000); self.last = t;
      if (!self.paused && !self.hidden) self.frame(dt);
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
  };
  WorldView.prototype.frame = function (dt) {
    if (this.room) { // bina içi: şehir bekler
      var ri = this.readInput(dt); this.time += dt; this.room.step(dt, ri, this.footCam, null);
      this.renderer.render(this.room.scene, this.room.camera);
      if (this.onFrame) this.onFrame(ri, [], dt); return;
    }
    var inp = this.readInput(dt), S = this.S, evs = [];
    var steps = Math.max(1, Math.min(4, Math.round(dt * 60))), sdt = dt / steps;
    for (var i = 0; i < steps; i++) { var stepInp = i === 0 ? inp : Object.assign({}, inp, { useCar: false, attack: false }); evs = evs.concat(Wd.stepSession(this.W, S, stepInp, sdt, this.opts.pool)); }
    this.time += dt;
    this.lastDt = dt; this.syncVehicles(dt); this.syncPeds(); this.syncCops(dt); this.syncGang(dt); this.syncTracers(dt); this.syncPickups(); this.updateSignals(); this.handleEvents(evs); this.updateFx(dt); this.updateCamera(dt);
    var pv = Wd.playerVehicle(S), fx = pv ? pv.x : S.player.x, fz = pv ? pv.z : S.player.z;
    this.sun.position.set(fx + this.sunDir.x * 200, this.sunDir.y * 200, fz + this.sunDir.z * 200); this.sun.target.position.set(fx, 0, fz); this.sun.target.updateMatrixWorld();
    this.sky.position.set(this.camera.position.x, 0, this.camera.position.z);
    this.sunSprite.position.set(this.camera.position.x + this.sunDir.x * 1100, this.sunDir.y * 1100, this.camera.position.z + this.sunDir.z * 1100);
    var self = this; this.placeObjs.forEach(function (o) { o.icon.position.y = (o.door ? 2.6 : o.p.type === "race" ? 7 : 6) + Math.sin(self.time * 2 + o.p.x) * (o.door ? 0.12 : 0.3); o.ring.material.opacity = 0.6 + Math.sin(self.time * 4) * 0.25; });
    if (this.target.visible) { this.targetRing.rotation.y += dt; var td = Math.hypot(this.target.position.x - this.camera.position.x, this.target.position.z - this.camera.position.z); this.targetRing.visible = td > 16; this.targetBeam.material.opacity = clamp((td - 6) / 40, 0.05, 0.28); }
    var siren = S.vehicles.filter(function (v) { return v.ai && v.ai.type === "police"; }), sd = Infinity; siren.forEach(function (v) { sd = Math.min(sd, Math.hypot(v.x - fx, v.z - fz)); });
    this.audio.update({ inCar: !!pv, rpm: pv ? pv.rpm : 0, throttle: pv ? pv.throttle : 0, nitro: pv && pv.nitroOn, slip: pv ? Math.abs(pv.slip) * 0.8 + (pv.handbrake && Math.abs(pv.speed) > 5 ? 0.6 : 0) : 0, siren: siren.length > 0, sirenDist: sd, horn: inp.horn && !!pv });
    if (this.flash) this.flash = Math.max(0, this.flash - dt * 3);
    this.renderer.render(this.scene, this.camera);
    if (this.onFrame) this.onFrame(inp, evs, dt);
  };
  WorldView.prototype.dispose = function () {
    this.running = false; this.audio.dispose();
    root.removeEventListener("keydown", this.onKey); root.removeEventListener("keyup", this.onKey); if (this.onBlur) root.removeEventListener("blur", this.onBlur); document.removeEventListener("mousemove", this.onMouse);
    if (document.pointerLockElement === this.canvas && document.exitPointerLock) document.exitPointerLock();
    if (this.ro) this.ro.disconnect();
    this.renderer.dispose(); if (this.canvas.parentNode) this.canvas.parentNode.removeChild(this.canvas);
  };
  WorldView.prototype.setHidden = function (on) { this.hidden = on; if (on) { this.keys = {}; this.pressed = {}; if (document.pointerLockElement === this.canvas && document.exitPointerLock) document.exitPointerLock(); if (this.audio.master) this.audio.master.gain.value = 0; } else this.last = performance.now(); };

  // ---------- Haritalar ----------
  WorldView.prototype.mapImage = function () {
    if (this._map) return this._map;
    var W = this.W, size = 2048, c = document.createElement("canvas"); c.width = c.height = size; var ctx = c.getContext("2d"), s = size / (W.half * 2), X = function (x) { return (x + W.half) * s; };
    ctx.fillStyle = "#2c6e9e"; ctx.fillRect(0, 0, size, size);
    var turf = (this.S && this.S.turf) || {};
    [W.land, W.island].forEach(function (A) { ctx.fillStyle = "#d8c08a"; ctx.fillRect(X(A.x0), X(A.z0), (A.x1 - A.x0) * s, (A.z1 - A.z0) * s); ctx.fillStyle = "#4f6b38"; ctx.fillRect(X(A.x0 + 28), X(A.z0 + 28), (A.x1 - A.x0 - 56) * s, (A.z1 - A.z0 - 56) * s); });
    ctx.fillStyle = "#8f8c86"; ctx.fillRect(X(W.port.x0), X(W.port.z0), (W.port.x1 - W.port.x0) * s, (W.port.z1 - W.port.z0) * s);
    W.blocks.forEach(function (b) { ctx.fillStyle = b.park ? "#5f8a42" : "#9c988f"; ctx.fillRect(X(b.x0), X(b.z0), (b.x1 - b.x0) * s, (b.z1 - b.z0) * s); });
    W.buildings.forEach(function (b) { ctx.fillStyle = b.place ? (b.color || "#c46a1a") : b.kind === "villa" ? "#c9b49a" : "#6e6c68"; ctx.fillRect(X(b.x - b.w / 2), X(b.z - b.d / 2), b.w * s, b.d * s); });
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    W.roads.forEach(function (rd) { ctx.strokeStyle = rd.kind === "highway" ? "#f2c96a" : rd.kind === "runway" ? "#55575c" : rd.kind === "bridge" ? "#ff8f6a" : "#e8e6df"; ctx.lineWidth = Math.max(2, rd.w * s); ctx.beginPath(); rd.pts.forEach(function (p, i) { if (i) ctx.lineTo(X(p[0]), X(p[1])); else ctx.moveTo(X(p[0]), X(p[1])); }); ctx.stroke(); });
    (W.gangs || []).forEach(function (g) { var A = g.area, own = turf[g.id]; ctx.fillStyle = own ? "rgba(232,144,58,.22)" : g.color + "33"; ctx.fillRect(X(A.x0), X(A.z0), (A.x1 - A.x0) * s, (A.z1 - A.z0) * s); ctx.strokeStyle = own ? "#e8903a" : g.color; ctx.lineWidth = 3; ctx.setLineDash([12, 8]); ctx.strokeRect(X(A.x0), X(A.z0), (A.x1 - A.x0) * s, (A.z1 - A.z0) * s); ctx.setLineDash([]); ctx.fillStyle = own ? "#e8903a" : g.color; ctx.font = "700 26px sans-serif"; ctx.fillText((own ? "★ Senin · " : "") + g.name, X(A.x0) + 8, X(A.z0) + 30); });
    this._map = { canvas: c, scale: s }; return this._map;
  };
  WorldView.prototype.drawMinimap = function (canvas, route, target) {
    var ctx = canvas.getContext("2d"), Wc = canvas.width, Hc = canvas.height, S = this.S, pv = Wd.playerVehicle(S), px = pv ? pv.x : S.player.x, pz = pv ? pv.z : S.player.z, hd = pv ? pv.heading : S.player.yaw;
    var mi = this.mapImage(), s = mi.scale, zoom = pv ? clamp(1.6 - Math.abs(pv.speed) / 60, 0.9, 1.6) : 1.8, k = s * zoom, half = this.W.half;
    ctx.save(); ctx.clearRect(0, 0, Wc, Hc); ctx.beginPath(); ctx.arc(Wc / 2, Hc / 2, Wc / 2 - 2, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = "#2c3a2a"; ctx.fillRect(0, 0, Wc, Hc);
    ctx.translate(Wc / 2, Hc / 2 + Hc * 0.12); ctx.rotate(-hd - Math.PI / 2); ctx.scale(zoom, zoom);
    ctx.drawImage(mi.canvas, -(px + half) * s, -(pz + half) * s);
    var M = function (x) { return x * s; };
    if (route && route.length > 1) { ctx.strokeStyle = "#b46cff"; ctx.lineWidth = 5 / zoom; ctx.beginPath(); route.forEach(function (p, i) { var x = M(p.x - px), y = M(p.z - pz); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); ctx.stroke(); }
    S.vehicles.forEach(function (v) { if (v === pv) return; var x = M(v.x - px), y = M(v.z - pz); ctx.fillStyle = v.remote ? (v.tagColor || "#4fd8ff") : v.police ? (Math.floor(Date.now() / 250) % 2 ? "#ff3040" : "#3070ff") : v.racer ? "#ff3d6e" : v.enterable ? "#2fbf71" : "rgba(255,255,255,.55)"; ctx.beginPath(); ctx.arc(x, y, (v.remote ? 6 : v.police || v.racer || v.enterable ? 4 : 2.4) / zoom, 0, 7); ctx.fill(); if (v.remote) { ctx.strokeStyle = "#fff"; ctx.lineWidth = 2 / zoom; ctx.stroke(); } }); (S.cops || []).forEach(function (c) { ctx.fillStyle = "#3070ff"; ctx.beginPath(); ctx.arc(M(c.x - px), M(c.z - pz), 2.6 / zoom, 0, 7); ctx.fill(); });
    (this.remoteFeet || []).forEach(function (f) { var x = M(f.x - px), y = M(f.z - pz); ctx.fillStyle = f.color; ctx.beginPath(); ctx.arc(x, y, 5 / zoom, 0, 7); ctx.fill(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 2 / zoom; ctx.stroke(); });
    var self = this; ctx.font = (14 / zoom) + "px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    this.W.places.forEach(function (p) { var x = M(p.x - px), y = M(p.z - pz); ctx.save(); ctx.translate(x, y); ctx.rotate(hd + Math.PI / 2); ctx.fillStyle = p.color || "#ffc43c"; ctx.beginPath(); ctx.arc(0, 0, 8 / zoom, 0, 7); ctx.fill(); ctx.fillText(p.icon || "", 0, 0.5); ctx.restore(); });
    if (target) { var tx = M(target.x - px), ty = M(target.z - pz); ctx.fillStyle = "#ffc43c"; ctx.strokeStyle = "#000"; ctx.lineWidth = 2 / zoom; ctx.beginPath(); ctx.arc(tx, ty, 7 / zoom, 0, 7); ctx.fill(); ctx.stroke(); }
    ctx.restore();
    // oyuncu oku
    ctx.save(); ctx.translate(Wc / 2, Hc / 2 + Hc * 0.12); ctx.fillStyle = "#fff"; ctx.strokeStyle = "#e8903a"; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(7, 7); ctx.lineTo(0, 3); ctx.lineTo(-7, 7); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
    // kuzey
    ctx.save(); ctx.translate(Wc / 2, Hc / 2 + Hc * 0.12); var na = -hd - Math.PI / 2 - Math.PI / 2, nr = Wc / 2 - 12; ctx.fillStyle = "#e34f4f"; ctx.font = "700 13px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("K", Math.cos(na) * nr, Math.sin(na) * nr - Hc * 0.12 + Hc * 0.12); ctx.restore();
    ctx.strokeStyle = "rgba(255,255,255,.6)"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(Wc / 2, Hc / 2, Wc / 2 - 2, 0, Math.PI * 2); ctx.stroke();
  };
  WorldView.prototype.drawMap = function (canvas, route, target) {
    var ctx = canvas.getContext("2d"), Wc = canvas.width, Hc = canvas.height, mi = this.mapImage(), S = this.S, pv = Wd.playerVehicle(S), px = pv ? pv.x : S.player.x, pz = pv ? pv.z : S.player.z, half = this.W.half;
    var size = Math.min(Wc, Hc), k = size / (half * 2), ox = (Wc - size) / 2, oy = (Hc - size) / 2, X = function (x) { return ox + (x + half) * k; }, Y = function (z) { return oy + (z + half) * k; };
    ctx.clearRect(0, 0, Wc, Hc); ctx.fillStyle = "#1b1f1a"; ctx.fillRect(0, 0, Wc, Hc); ctx.drawImage(mi.canvas, ox, oy, size, size);
    ctx.font = "600 " + Math.max(11, size / 70) + "px sans-serif"; ctx.textAlign = "center"; ctx.fillStyle = "rgba(255,255,255,.75)";
    this.W.areas.forEach(function (a) { ctx.fillText(a.name.toLocaleUpperCase("tr-TR"), X((a.x0 + Math.min(a.x1, 700)) / 2), Y((a.z0 + a.z1) / 2)); });
    if (route && route.length > 1) { ctx.strokeStyle = "#b46cff"; ctx.lineWidth = 4; ctx.beginPath(); route.forEach(function (p, i) { if (i) ctx.lineTo(X(p.x), Y(p.z)); else ctx.moveTo(X(p.x), Y(p.z)); }); ctx.stroke(); }
    ctx.textBaseline = "middle"; ctx.font = Math.max(12, size / 55) + "px sans-serif";
    this.W.places.forEach(function (p) { ctx.fillStyle = p.color || "#ffc43c"; ctx.beginPath(); ctx.arc(X(p.x), Y(p.z), Math.max(9, size / 75), 0, 7); ctx.fill(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.stroke(); ctx.fillStyle = "#fff"; ctx.fillText(p.icon || "", X(p.x), Y(p.z) + 1); });
    if (target) { ctx.fillStyle = "#ffc43c"; ctx.beginPath(); ctx.moveTo(X(target.x), Y(target.z)); ctx.lineTo(X(target.x) - 8, Y(target.z) - 18); ctx.lineTo(X(target.x) + 8, Y(target.z) - 18); ctx.closePath(); ctx.fill(); }
    S.vehicles.forEach(function (v) { if (!v.remote) return; ctx.fillStyle = v.tagColor || "#4fd8ff"; ctx.beginPath(); ctx.arc(X(v.x), Y(v.z), 8, 0, 7); ctx.fill(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.stroke(); ctx.fillStyle = "#fff"; ctx.font = "600 13px sans-serif"; ctx.fillText(v.tag || "", X(v.x), Y(v.z) - 16); });
    (this.remoteFeet || []).forEach(function (f) { ctx.fillStyle = f.color; ctx.beginPath(); ctx.arc(X(f.x), Y(f.z), 7, 0, 7); ctx.fill(); ctx.fillStyle = "#fff"; ctx.font = "600 13px sans-serif"; ctx.fillText(f.nick, X(f.x), Y(f.z) - 15); });
    var hd = pv ? pv.heading : S.player.yaw; ctx.save(); ctx.translate(X(px), Y(pz)); ctx.rotate(hd + Math.PI / 2); ctx.fillStyle = "#fff"; ctx.strokeStyle = "#e8903a"; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(8, 8); ctx.lineTo(0, 3); ctx.lineTo(-8, 8); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
    return { toWorld: function (cx, cy) { return { x: (cx - ox) / k - half, z: (cy - oy) / k - half }; } };
  };

  root.VVWorldView = WorldView;
})(typeof self !== "undefined" ? self : this);
