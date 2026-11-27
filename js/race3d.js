/* Velocity Vault — 3B yarış sahnesi (Three.js r128): parkur geometrisi, tema dekoru, takip kamerası, HUD, girdi.
   Fizik ve rakipler js/race.js içindedir; bu dosya yalnızca görselleştirir ve girdi toplar. */
(function (root) {
  "use strict";
  var T = root.THREE, R = root.VVRace;

  function tex(w, h, draw, repeat) {
    var c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h);
    var t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 8; t.wrapS = t.wrapT = T.RepeatWrapping;
    if (repeat) t.repeat.set(repeat[0], repeat[1]);
    return t;
  }
  function roadTexture(road, line, surface) {
    return tex(256, 256, function (ctx, w, h) {
      ctx.fillStyle = road; ctx.fillRect(0, 0, w, h);
      for (var i = 0; i < 1800; i++) { ctx.fillStyle = "rgba(255,255,255," + Math.random() * 0.06 + ")"; ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
      if (surface === "parke taşı") { ctx.strokeStyle = "rgba(0,0,0,.35)"; for (var y = 0; y < h; y += 16) for (var x = 0; x < w; x += 24) ctx.strokeRect(x + ((y / 16) % 2) * 12, y, 24, 16); }
      ctx.fillStyle = line; ctx.fillRect(4, 0, 5, h); ctx.fillRect(w - 9, 0, 5, h);
      for (var d = 0; d < h; d += 64) ctx.fillRect(w / 2 - 2, d, 4, 36);
    });
  }
  function curbTexture() { return tex(64, 128, function (ctx, w, h) { ctx.fillStyle = "#f4f4f2"; ctx.fillRect(0, 0, w, h); ctx.fillStyle = "#c8102e"; ctx.fillRect(0, 0, w, h / 2); }); }
  function wallTexture() { return tex(128, 64, function (ctx, w, h) { ctx.fillStyle = "#8d9096"; ctx.fillRect(0, 0, w, h); ctx.fillStyle = "#6c6f75"; ctx.fillRect(0, h - 12, w, 12); ctx.fillStyle = "#e8c15a"; ctx.fillRect(0, 10, w, 6); }); }
  var fxTex = {};
  function softTex() { if (!fxTex.soft) fxTex.soft = tex(64, 64, function (ctx) { var g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.5, "rgba(255,255,255,.6)"); g.addColorStop(1, "rgba(255,255,255,0)"); ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64); }); return fxTex.soft; }
  function sparkTex() { if (!fxTex.spark) fxTex.spark = tex(32, 32, function (ctx) { var g = ctx.createRadialGradient(16, 16, 1, 16, 16, 16); g.addColorStop(0, "rgba(255,245,210,1)"); g.addColorStop(0.35, "rgba(255,180,70,.95)"); g.addColorStop(1, "rgba(255,120,30,0)"); ctx.fillStyle = g; ctx.fillRect(0, 0, 32, 32); }); return fxTex.spark; }
  function windowTexture(base) { return tex(64, 128, function (ctx, w, h) { ctx.fillStyle = base; ctx.fillRect(0, 0, w, h); for (var y = 6; y < h; y += 14) for (var x = 6; x < w; x += 14) { ctx.fillStyle = Math.random() < 0.55 ? "#ffe9a8" : "#2a2f3a"; ctx.fillRect(x, y, 8, 9); } }, [2, 4]); }

  function RaceScene(container, opts) {
    this.container = container; this.opts = opts || {};
    var canvas = document.createElement("canvas"); canvas.className = "race-gl"; this.canvas = canvas;
    this.renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(1.75, root.devicePixelRatio || 1));
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = T.PCFSoftShadowMap;
    this.renderer.outputEncoding = T.sRGBEncoding; this.renderer.toneMapping = T.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.0;
    this.scene = new T.Scene(); this.camera = new T.PerspectiveCamera(62, 16 / 9, 0.3, 900);
    if (root.VVCar3D && root.VVCar3D.envFor) this.scene.environment = root.VVCar3D.envFor(this.renderer);
    this.camPos = new T.Vector3(); this.camLook = new T.Vector3();
    this.carObjs = []; this.running = false; this.input = { throttle: 0, brake: 0, steer: 0, handbrake: false, nitro: false }; this.keys = {}; this.steerVal = 0;
    this.sun = null; this.time = 0; this.fx = []; this.evIdx = 0; this.shake = 0; this.smokeT = 0;
    container.appendChild(canvas);
    var self = this;
    if (root.ResizeObserver) { this.ro = new ResizeObserver(function () { self.resize(); }); this.ro.observe(container); }
    this.resize();
  }
  RaceScene.prototype.resize = function () {
    var w = this.container.clientWidth || 800, h = this.container.clientHeight || 450;
    this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  };

  // ---------- Parkur ----------
  RaceScene.prototype.buildTrack = function (track) {
    var def = track.def, sc = this.scene, n = track.samples.length, S = track.samples;
    while (sc.children.length) sc.remove(sc.children[0]);
    this.carObjs = [];
    sc.background = new T.Color(def.sky); sc.fog = new T.Fog(new T.Color(def.fog), def.theme === "mountain" ? 60 : 160, def.theme === "mountain" ? 260 : 520);
    // Işık
    var night = def.theme === "port" || def.theme === "stadium" || def.theme === "city";
    sc.add(new T.HemisphereLight(night ? new T.Color(0x7a86a8) : new T.Color(def.sky), new T.Color(def.ground), def.ambient + (night ? 0.25 : 0)));
    var sun = new T.DirectionalLight(new T.Color(def.lightColor), night ? 0.7 : 1.0);
    sun.position.set(80, 140, 60); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -70; sun.shadow.camera.right = 70; sun.shadow.camera.top = 70; sun.shadow.camera.bottom = -70; sun.shadow.camera.near = 10; sun.shadow.camera.far = 400; sun.shadow.bias = -0.0006;
    sc.add(sun); sc.add(sun.target); this.sun = sun;
    // Zemin
    var bb = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
    S.forEach(function (p) { bb.minX = Math.min(bb.minX, p.x); bb.maxX = Math.max(bb.maxX, p.x); bb.minZ = Math.min(bb.minZ, p.z); bb.maxZ = Math.max(bb.maxZ, p.z); });
    this.bb = bb;
    var gw = bb.maxX - bb.minX + 800, gd = bb.maxZ - bb.minZ + 800, groundTex = tex(256, 256, function (ctx, w, h) { ctx.fillStyle = def.ground; ctx.fillRect(0, 0, w, h); for (var i = 0; i < 1200; i++) { ctx.fillStyle = "rgba(0,0,0," + Math.random() * 0.12 + ")"; ctx.fillRect(Math.random() * w, Math.random() * h, 3, 3); } }, [gw / 20, gd / 20]);
    var ground = new T.Mesh(new T.PlaneGeometry(gw, gd), new T.MeshStandardMaterial({ map: groundTex, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2; ground.position.set((bb.minX + bb.maxX) / 2, -0.05, (bb.minZ + bb.maxZ) / 2); ground.receiveShadow = true; sc.add(ground);
    // Yol şeridi, bordür ve bariyer (strip geometri)
    var hw = track.width / 2;
    function strip(offA, offB, yA, yB, mat, vScale, absB) {
      var pos = [], uv = [], idx = [];
      for (var i = 0; i <= n; i++) {
        var p = S[i % n], sx = -Math.sin(p.heading), sz = Math.cos(p.heading);
        pos.push(p.x + sx * offA, p.y + yA, p.z + sz * offA, p.x + sx * offB, absB ? yB : p.y + yB, p.z + sz * offB);
        uv.push(0, p.s / vScale, 1, p.s / vScale);
        if (i < n) { var a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      }
      var g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      var m = new T.Mesh(g, mat); m.receiveShadow = true; return m;
    }
    var roadMat = new T.MeshStandardMaterial({ map: roadTexture(def.road, def.line, def.surface), roughness: def.surface === "ıslak asfalt" || def.surface === "parke taşı" ? 0.35 : 0.85, metalness: def.surface === "ıslak asfalt" ? 0.25 : 0.02, side: T.DoubleSide });
    sc.add(strip(-hw, hw, 0.02, 0.02, roadMat, 12));
    var curbMat = new T.MeshStandardMaterial({ map: curbTexture(), roughness: 0.8, side: T.DoubleSide });
    sc.add(strip(hw, hw + 1.2, 0.03, 0.0, curbMat, 2.5)); sc.add(strip(-hw - 1.2, -hw, 0.0, 0.03, curbMat, 2.5));
    // Banket ve şev: yükseltili bölümlerde yol havada kalmasın
    var shoulderMat = new T.MeshStandardMaterial({ color: new T.Color(def.ground).multiplyScalar(0.9), roughness: 1, side: T.DoubleSide });
    sc.add(strip(hw + 1.2, hw + 7, -0.01, -0.01, shoulderMat, 10)); sc.add(strip(-hw - 7, -hw - 1.2, -0.01, -0.01, shoulderMat, 10));
    var slopeMat = new T.MeshStandardMaterial({ color: new T.Color(def.ground).multiplyScalar(0.7), roughness: 1, side: T.DoubleSide });
    sc.add(strip(hw + 7, hw + 11, -0.01, -0.06, slopeMat, 10, true)); sc.add(strip(-hw - 7, -hw - 11, -0.01, -0.06, slopeMat, 10, true));
    var wallMat = new T.MeshStandardMaterial({ map: wallTexture(), roughness: 0.9, side: T.DoubleSide });
    var wallOff = hw + 2.2;
    sc.add(strip(wallOff, wallOff, 0, 1.1, wallMat, 6)); sc.add(strip(-wallOff, -wallOff, 0, 1.1, wallMat, 6));
    // Başlangıç çizgisi
    var p0 = S[0], flagMat = new T.MeshStandardMaterial({ map: tex(64, 64, function (ctx, w, h) { for (var y = 0; y < 4; y++) for (var x = 0; x < 4; x++) { ctx.fillStyle = (x + y) % 2 ? "#111" : "#eee"; ctx.fillRect(x * 16, y * 16, 16, 16); } }, [1, track.width / 4]) });
    var sl = new T.Mesh(new T.PlaneGeometry(2.4, track.width), flagMat); sl.rotation.x = -Math.PI / 2; sl.rotation.z = -p0.heading; sl.position.set(p0.x, p0.y + 0.04, p0.z); sc.add(sl);
    var gantry = new T.Mesh(new T.BoxGeometry(1, 0.8, track.width + 6), new T.MeshStandardMaterial({ color: 0x2a2d33 })); gantry.position.set(p0.x, p0.y + 6.5, p0.z); gantry.rotation.y = -p0.heading; sc.add(gantry);
    [-1, 1].forEach(function (sg) { var post = new T.Mesh(new T.BoxGeometry(0.5, 7, 0.5), new T.MeshStandardMaterial({ color: 0x2a2d33 })); var sx = -Math.sin(p0.heading) * sg * (hw + 2.8), sz = Math.cos(p0.heading) * sg * (hw + 2.8); post.position.set(p0.x + sx, p0.y + 3.5, p0.z + sz); sc.add(post); });
    this.buildDecor(track);
    // Mini harita verisi
    this.miniPts = S.filter(function (p, i) { return i % 3 === 0; });
  };

  RaceScene.prototype.buildDecor = function (track) {
    var def = track.def, sc = this.scene, S = track.samples, n = S.length, bb = this.bb, hw = track.width / 2;
    var r = R.rng(hash(def.id));
    function farFromRoad(x, z, min) {
      for (var i = 0; i < n; i += 3) { var p = S[i], d = (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z); if (d < min * min) return false; }
      return true;
    }
    function place(count, minDist, spread, make) {
      var tries = 0, placed = 0;
      while (placed < count && tries < count * 20) {
        tries++;
        var x = bb.minX - spread + r() * (bb.maxX - bb.minX + spread * 2), z = bb.minZ - spread + r() * (bb.maxZ - bb.minZ + spread * 2);
        if (!farFromRoad(x, z, hw + minDist)) continue;
        make(x, z); placed++;
      }
    }
    function lamps(every, color, h) {
      var mat = new T.MeshStandardMaterial({ color: 0x3a3d44 }), bulb = new T.MeshStandardMaterial({ color: color, emissive: color, emissiveIntensity: 1.6 });
      for (var i = 0; i < n; i += every) {
        var p = S[i], sg = (Math.floor(i / every) % 2) ? 1 : -1, sx = -Math.sin(p.heading) * sg * (hw + 3.2), sz = Math.cos(p.heading) * sg * (hw + 3.2);
        var post = new T.Mesh(new T.CylinderGeometry(0.12, 0.16, h, 6), mat); post.position.set(p.x + sx, p.y + h / 2, p.z + sz); sc.add(post);
        var b = new T.Mesh(new T.BoxGeometry(1.2, 0.3, 0.5), bulb); b.position.set(p.x + sx * 0.92, p.y + h, p.z + sz * 0.92); b.rotation.y = -p.heading; sc.add(b);
        var pl = new T.PointLight(color, 0.6, 26); pl.position.set(p.x + sx * 0.9, p.y + h - 0.5, p.z + sz * 0.9); if (i % (every * 3) === 0) sc.add(pl);
      }
    }
    var th = def.theme;
    if (th === "port") {
      var cols = [0xc8102e, 0x1d4ed8, 0xf2c230, 0x2bb5a0, 0xe07b00, 0x8c1c2b];
      place(90, 10, 140, function (x, z) { var m = new T.Mesh(new T.BoxGeometry(12, 2.6, 2.5), new T.MeshStandardMaterial({ color: cols[Math.floor(r() * cols.length)], roughness: 0.7 })); m.position.set(x, 1.3 + (r() < 0.3 ? 2.6 : 0), z); m.rotation.y = r() < 0.5 ? 0 : Math.PI / 2; m.castShadow = true; sc.add(m); });
      place(6, 25, 160, function (x, z) { var g = new T.Group(); var leg = new T.MeshStandardMaterial({ color: 0xe07b00 }); [[-6, -6], [6, -6], [-6, 6], [6, 6]].forEach(function (o) { var l = new T.Mesh(new T.BoxGeometry(1, 28, 1), leg); l.position.set(o[0], 14, o[1]); g.add(l); }); var top = new T.Mesh(new T.BoxGeometry(14, 1.5, 40), leg); top.position.set(0, 28, 6); g.add(top); g.position.set(x, 0, z); sc.add(g); });
      lamps(18, 0xffb347, 7);
    } else if (th === "coast") {
      place(120, 6, 120, function (x, z) { sc.add(tree(x, z, 0x3e7a3a, 0x6b4a2f, 3 + r() * 4)); });
      var sea = new T.Mesh(new T.PlaneGeometry(1400, 600), new T.MeshStandardMaterial({ color: 0x2a6fa8, roughness: 0.2, metalness: 0.4 })); sea.rotation.x = -Math.PI / 2; sea.position.set((bb.minX + bb.maxX) / 2, -0.04, bb.maxZ + 420); sc.add(sea);
      place(10, 30, 220, function (x, z) { var h = new T.Mesh(new T.SphereGeometry(40 + r() * 50, 12, 8), new T.MeshStandardMaterial({ color: 0x7f9b63, roughness: 1 })); h.scale.y = 0.3 + r() * 0.2; h.position.set(x, -4, z); sc.add(h); });
    } else if (th === "desert") {
      place(80, 8, 200, function (x, z) { var c = new T.Mesh(new T.CylinderGeometry(0.5, 0.6, 3 + r() * 3, 7), new T.MeshStandardMaterial({ color: 0x4f7f3a, roughness: 1 })); c.position.set(x, 1.5, z); c.castShadow = true; sc.add(c); });
      place(60, 8, 220, function (x, z) { var k = new T.Mesh(new T.DodecahedronGeometry(1.5 + r() * 3, 0), new T.MeshStandardMaterial({ color: 0xa5825a, roughness: 1 })); k.position.set(x, 1, z); k.rotation.set(r(), r(), r()); k.castShadow = true; sc.add(k); });
      place(12, 30, 300, function (x, z) { var d = new T.Mesh(new T.SphereGeometry(50 + r() * 60, 10, 6), new T.MeshStandardMaterial({ color: 0xd9b36b, roughness: 1 })); d.scale.y = 0.18 + r() * 0.1; d.position.set(x, -5, z); sc.add(d); });
    } else if (th === "mountain") {
      place(260, 5, 90, function (x, z) { sc.add(tree(x, z, 0x2f5f3a, 0x4a3a2a, 5 + r() * 7)); });
      place(40, 6, 100, function (x, z) { var k = new T.Mesh(new T.DodecahedronGeometry(1 + r() * 2.5, 0), new T.MeshStandardMaterial({ color: 0x6c7076, roughness: 1 })); k.position.set(x, 0.6, z); k.castShadow = true; sc.add(k); });
    } else if (th === "city") {
      var wt = [windowTexture("#3a3f4a"), windowTexture("#5a4a40"), windowTexture("#2f3540")];
      place(120, 7, 110, function (x, z) { var h = 8 + r() * 22, m = new T.Mesh(new T.BoxGeometry(10 + r() * 10, h, 10 + r() * 10), new T.MeshStandardMaterial({ map: wt[Math.floor(r() * wt.length)], roughness: 0.9 })); m.position.set(x, h / 2, z); m.castShadow = true; sc.add(m); });
      lamps(14, 0xffe0a0, 6);
    } else if (th === "stadium") {
      // Tribünler: pistin dış çevresinde kademeli bloklar
      for (var i = 0; i < n; i += 4) {
        var p = S[i]; [-1, 1].forEach(function (sg) {
          var dist = hw + 10 + Math.abs(p.curv) * 300; var sx = -Math.sin(p.heading) * sg, sz = Math.cos(p.heading) * sg;
          for (var k = 0; k < 4; k++) { var st = new T.Mesh(new T.BoxGeometry(10, 1.6, 4), new T.MeshStandardMaterial({ color: k % 2 ? 0x3b4a5a : 0x5a6b7c, roughness: 0.9 })); st.position.set(p.x + sx * (dist + k * 4), p.y + 0.8 + k * 1.4, p.z + sz * (dist + k * 4)); st.rotation.y = -p.heading; sc.add(st); }
        });
      }
      place(8, 40, 120, function (x, z) { var t = new T.Mesh(new T.BoxGeometry(1.2, 30, 1.2), new T.MeshStandardMaterial({ color: 0x9aa3ad })); t.position.set(x, 15, z); sc.add(t); var l = new T.Mesh(new T.BoxGeometry(6, 2, 1), new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 2 })); l.position.set(x, 30, z); sc.add(l); var pl = new T.PointLight(0xffffff, 0.8, 120); pl.position.set(x, 28, z); sc.add(pl); });
    }
    function tree(x, z, leaf, trunk, h) {
      var g = new T.Group(); var t = new T.Mesh(new T.CylinderGeometry(0.25, 0.4, h * 0.35, 6), new T.MeshStandardMaterial({ color: trunk })); t.position.y = h * 0.175; g.add(t);
      var c = new T.Mesh(new T.ConeGeometry(h * 0.3, h * 0.75, 7), new T.MeshStandardMaterial({ color: leaf, roughness: 1 })); c.position.y = h * 0.35 + h * 0.37; c.castShadow = true; g.add(c); g.position.set(x, 0, z); return g;
    }
  };
  function hash(str) { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

  // ---------- Araçlar ----------
  RaceScene.prototype.setCars = function (race, carDefs, brands) {
    var self = this;
    race.cars.forEach(function (c, i) {
      var d = carDefs[i]; var obj = root.VVCar3D.build(d.model, d.inst || null, brands);
      var sc = c.p.length / obj.userData.L; obj.scale.setScalar(sc);
      var wheels = []; obj.traverse(function (o) { if (o.isMesh) o.castShadow = true; if (o.userData && o.userData.wheel) wheels.push(o); });
      obj.userData.wheels = wheels; obj.userData.spin = 0;
      // Nitro alevi (arka): toplamsal parlayan düzlem
      var flame = new T.Mesh(new T.PlaneGeometry(1.6, 0.6), new T.MeshBasicMaterial({ color: 0x6fd3ff, transparent: true, opacity: 0.0, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }));
      flame.position.set(-c.p.length / 2 - 0.5, 0.45, 0); flame.rotation.y = Math.PI / 2; obj.add(flame); obj.userData.flame = flame; flame.scale.setScalar(1 / sc);
      self.scene.add(obj); self.carObjs.push(obj);
    });
    this.race = race;
  };
  RaceScene.prototype.syncCars = function (dt) {
    var race = this.race, S = race.track.samples, n = S.length;
    for (var i = 0; i < race.cars.length; i++) {
      var c = race.cars[i], o = this.carObjs[i]; if (!o) continue;
      o.visible = !(c.ghost && !c.isPlayer && race.t - c.finishTime > 3); // bitiren rakipler 3 sn sonra pitlere çekilir
      o.position.set(c.x, c.y, c.z); o.rotation.y = -(c.heading + c.slip * 0.25);
      var a = S[(c.idx + 3) % n], b = S[(c.idx - 3 + n) % n]; o.rotation.z = Math.atan2(a.y - b.y, 6 * race.track.step) * 0.8;
      o.rotation.x = -c.slip * 0.08 - (c.throttle - c.brake) * 0.015;
      // Tekerlek dönüşü ve direksiyon açısı
      var u = o.userData; u.spin += c.speed * dt / (c.p.length * 0.12);
      for (var k = 0; k < u.wheels.length; k++) { var w = u.wheels[k]; w.rotation.z = -u.spin; w.rotation.y = w.userData.wheel.front ? c.steer * 0.45 : 0; }
      if (u.flame) { var want = c.nitroOn ? 0.85 : 0; u.flame.material.opacity += (want - u.flame.material.opacity) * Math.min(1, dt * 12); u.flame.scale.x = u.flame.scale.z = (1 + Math.random() * 0.5) * (1 / o.scale.x); }
    }
  };

  // ---------- Teslimat / çekici modu: kontrol noktası kapıları, bozulan araç, çekme ----------
  RaceScene.prototype.setDelivery = function (race, brokenDef, brands) {
    var d = race.delivery, sc = this.scene, S = race.track.samples, hw = race.track.width / 2, self = this;
    this.delivery = d; this.gates = [];
    var post = new T.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.6 });
    d.cpIdx.forEach(function (idx, k) {
      var p = S[idx], g = new T.Group(); g.position.set(p.x, p.y, p.z); g.rotation.y = -p.heading;
      var last = k === d.cpIdx.length - 1, col = last ? 0x2fbf71 : 0xffc43c;
      var ringM = new T.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.0, transparent: true, opacity: 0.85, side: T.DoubleSide });
      var ring = new T.Mesh(new T.TorusGeometry(hw * 0.75, 0.22, 10, 48), ringM); ring.position.y = hw * 0.75 + 0.4; ring.rotation.y = Math.PI / 2; g.add(ring);
      [-1, 1].forEach(function (sg) { var pm = new T.Mesh(new T.BoxGeometry(0.4, 5, 0.4), post); pm.position.set(0, 2.5, sg * (hw + 1.2)); g.add(pm); var flag = new T.Mesh(new T.PlaneGeometry(1.6, 1), new T.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.6, side: T.DoubleSide })); flag.position.set(0, 4.6, sg * (hw + 1.2) - sg * 0.9); g.add(flag); });
      var lbl = new T.Sprite(new T.SpriteMaterial({ map: labelTex(last ? "VARIŞ" : String(k + 1)), transparent: true, depthWrite: false })); lbl.scale.set(4, 2, 1); lbl.position.y = hw * 1.5 + 2.4; g.add(lbl);
      g.userData.ring = ring; sc.add(g); self.gates.push(g);
    });
    if (d.pickupPos && brokenDef) {
      var obj = root.VVCar3D.build(brokenDef.model, brokenDef.inst || null, brands); obj.scale.setScalar(4.4 / obj.userData.L);
      obj.traverse(function (o) { if (o.isMesh) o.castShadow = true; });
      obj.position.set(d.pickupPos.x, d.pickupPos.y, d.pickupPos.z); obj.rotation.y = -d.pickupPos.heading; obj.rotation.z = 0.05;
      var haz = new T.Mesh(new T.BoxGeometry(0.6, 0.3, 0.6), new T.MeshStandardMaterial({ color: 0xffa040, emissive: 0xffa040, emissiveIntensity: 2 })); haz.position.set(0, 1.9, 0); obj.add(haz); obj.userData.hazard = haz;
      var sign = new T.Sprite(new T.SpriteMaterial({ map: labelTex("DUR · YÜKLE"), transparent: true, depthWrite: false })); sign.scale.set(5, 2.5, 1); sign.position.y = 4; obj.add(sign); obj.userData.sign = sign;
      var cone = new T.MeshStandardMaterial({ color: 0xff6a1a, roughness: 0.8 });
      [-4, -6.5].forEach(function (dx) { var c = new T.Mesh(new T.ConeGeometry(0.3, 0.8, 10), cone); c.position.set(d.pickupPos.x + Math.cos(d.pickupPos.heading) * dx, d.pickupPos.y + 0.4, d.pickupPos.z + Math.sin(d.pickupPos.heading) * dx); sc.add(c); });
      sc.add(obj); this.broken = obj;
      var bar = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, 1, 8), new T.MeshStandardMaterial({ color: 0x8a8f96, metalness: 0.7, roughness: 0.3 })); bar.visible = false; sc.add(bar); this.towBar = bar;
    }
  };
  function labelTex(text) { return tex(256, 128, function (ctx, w, h) { ctx.fillStyle = "rgba(21,23,26,.85)"; ctx.fillRect(8, 24, w - 16, 80); ctx.fillStyle = "#fff"; ctx.font = "700 48px 'Barlow Condensed', Arial Narrow, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(text, w / 2, 64); }); }
  RaceScene.prototype.syncDelivery = function (dt) {
    var d = this.delivery; if (!d) return; var race = this.race, me = race.cars[0], t = this.time;
    for (var k = 0; k < this.gates.length; k++) { var g = this.gates[k]; g.visible = k >= d.next; if (k === d.next) { g.userData.ring.material.emissiveIntensity = 1.2 + Math.sin(t * 7) * 0.7; g.userData.ring.scale.setScalar(1 + Math.sin(t * 7) * 0.04); } }
    if (this.broken) {
      if (d.loaded) {
        if (this.towAng === undefined) this.towAng = me.heading;
        var dd = me.heading - this.towAng; while (dd > Math.PI) dd -= Math.PI * 2; while (dd < -Math.PI) dd += Math.PI * 2; this.towAng += dd * Math.min(1, dt * 2.5);
        var back = me.p.length / 2 + 3.4; this.broken.position.set(me.x - Math.cos(this.towAng) * back, me.y + 0.12, me.z - Math.sin(this.towAng) * back);
        this.broken.rotation.y = -this.towAng; this.broken.rotation.z = -0.07; this.broken.userData.hazard.visible = true; this.broken.userData.sign.visible = false;
        var ax = me.x - Math.cos(me.heading) * me.p.length / 2, az = me.z - Math.sin(me.heading) * me.p.length / 2, bx = this.broken.position.x + Math.cos(this.towAng) * 2.2, bz = this.broken.position.z + Math.sin(this.towAng) * 2.2;
        var len = Math.hypot(bx - ax, bz - az); this.towBar.visible = true; this.towBar.position.set((ax + bx) / 2, me.y + 0.5, (az + bz) / 2); this.towBar.scale.y = len; this.towBar.rotation.set(0, 0, 0); this.towBar.rotation.z = Math.PI / 2; this.towBar.rotation.y = -Math.atan2(bz - az, bx - ax);
      } else { this.broken.userData.hazard.material.emissiveIntensity = (Math.sin(t * 8) > 0 ? 2.2 : 0.2); this.broken.userData.sign.position.y = 4 + Math.sin(t * 3) * 0.2; }
    }
  };

  // ---------- Efektler: kıvılcım, parça, duman; kamera sarsıntısı; hasar deformasyonu ----------
  RaceScene.prototype.spawn = function (x, y, z, opts) {
    var m = new T.SpriteMaterial({ map: opts.texture || softTex(), color: opts.color || 0xffffff, transparent: true, depthWrite: false, opacity: opts.opacity || 0.9, blending: opts.additive ? T.AdditiveBlending : T.NormalBlending });
    var sp = new T.Sprite(m), sz = opts.size || 0.3; sp.scale.set(sz, sz, 1); sp.position.set(x, y, z); this.scene.add(sp);
    this.fx.push({ s: sp, v: new T.Vector3((Math.random() - 0.5) * (opts.spread || 2) + (opts.vx || 0), (opts.up || 1) + Math.random() * (opts.upRand || 1), (Math.random() - 0.5) * (opts.spread || 2) + (opts.vz || 0)), life: opts.life || 0.6, t: 0, grow: opts.grow || 0, g: opts.gravity === undefined ? -9 : opts.gravity, drag: opts.drag || 0 });
  };
  RaceScene.prototype.updateFx = function (dt) {
    for (var i = this.fx.length - 1; i >= 0; i--) {
      var p = this.fx[i]; p.t += dt;
      if (p.t >= p.life) { this.scene.remove(p.s); p.s.material.dispose(); this.fx.splice(i, 1); continue; }
      p.v.y += p.g * dt; if (p.drag) p.v.multiplyScalar(Math.max(0, 1 - p.drag * dt));
      p.s.position.addScaledVector(p.v, dt); var k = 1 - p.t / p.life; p.s.material.opacity = k * 0.9;
      if (p.grow) { var sc = p.s.scale.x * (1 + p.grow * dt); p.s.scale.set(sc, sc, 1); }
    }
  };
  RaceScene.prototype.crashFx = function (x, y, z, mag, kind, vx, vz) {
    var n = Math.min(40, Math.round(4 + mag * 1.4)); vx = (vx || 0) * 0.5; vz = (vz || 0) * 0.5;
    for (var i = 0; i < n; i++) this.spawn(x, y + 0.4, z, { texture: sparkTex(), size: 0.18 + Math.random() * 0.22, spread: 6 + mag * 0.3, up: 1.5, upRand: 3, life: 0.35 + Math.random() * 0.4, gravity: -14, additive: true, color: 0xffc070, vx: vx, vz: vz });
    if (mag > 6) for (var k = 0; k < Math.min(10, Math.round(mag / 3)); k++) this.spawn(x, y + 0.5, z, { size: 0.12 + Math.random() * 0.14, color: kind === "wall" ? 0x9aa3ad : 0x2a2d33, spread: 5, up: 2.5, upRand: 3, life: 0.9, gravity: -16, opacity: 1, vx: vx, vz: vz });
    if (mag > 4) for (var d = 0; d < 6; d++) this.spawn(x, y + 0.6, z, { size: 0.9 + Math.random(), color: 0xd8d2c4, spread: 2, up: 0.6, upRand: 0.6, life: 1.1, gravity: 0.2, grow: 1.3, opacity: 0.4, drag: 1.5, vx: vx * 0.6, vz: vz * 0.6 });
  };
  RaceScene.prototype.processEvents = function () {
    var race = this.race, me = race.cars[0];
    while (this.evIdx < race.events.length) {
      var ev = race.events[this.evIdx++];
      if ((ev.type === "crash" || ev.type === "wall") && ev.x !== undefined && (ev.mag || 0) > 1.2) {
        var c = race.cars[ev.car] || me;
        this.crashFx(ev.x, c.y, ev.z, ev.mag, ev.type, c.vx, c.vz);
        if (ev.car === 0) this.shake = Math.min(1.4, this.shake + ev.mag / 10);
      }
    }
  };
  var brokenLightM = null;
  RaceScene.prototype.applyDamage = function (obj, c) {
    var df = (c.damageFront || 0) / 100, dr = (c.damageRear || 0) / 100, total = (c.damage || 0) / 100;
    if (obj.userData.dmgApplied === c.damage) return; obj.userData.dmgApplied = c.damage;
    if (!brokenLightM) brokenLightM = new T.MeshStandardMaterial({ color: 0x3a3d44, roughness: 0.7 });
    var tilt = ((c.id * 7) % 2 ? 1 : -1);
    obj.traverse(function (o) {
      var part = o.userData && o.userData.part; if (!part) return;
      if (!o.userData.base) o.userData.base = { x: o.position.x, y: o.position.y, z: o.position.z, rx: o.rotation.x, ry: o.rotation.y, rz: o.rotation.z, mat: o.material };
      var B = o.userData.base;
      if (part === "bumperF") { o.position.x = B.x - df * 5; o.position.y = B.y - df * 1.2; o.rotation.z = B.rz + df * 0.16 * tilt; o.rotation.y = B.ry + df * 0.1 * tilt; }
      else if (part === "bumperR") { o.position.x = B.x + dr * 5; o.position.y = B.y - dr * 1.2; o.rotation.z = B.rz - dr * 0.16 * tilt; o.rotation.y = B.ry - dr * 0.1 * tilt; }
      else if (part === "lightF") { var brk = df > 0.75 || (df > 0.4 && o.userData.side === tilt); o.material = brk ? brokenLightM : B.mat; o.rotation.x = B.rx + df * 0.25 * o.userData.side; }
      else if (part === "lightR") { var brkR = dr > 0.75 || (dr > 0.4 && o.userData.side === tilt); o.material = brkR ? brokenLightM : B.mat; }
      else if (part === "mirror") { if (total > 0.45 && o.userData.side === tilt) { o.rotation.y = B.ry + 1.2 * o.userData.side; o.position.z = B.z - 1.5 * o.userData.side; } else { o.rotation.y = B.ry; o.position.z = B.z; } }
    });
  };
  RaceScene.prototype.updateDamageFx = function (dt) {
    var race = this.race; this.smokeT += dt;
    for (var i = 0; i < race.cars.length; i++) { var c = race.cars[i], o = this.carObjs[i]; if (!o) continue; if (o.userData.dmgApplied !== c.damage) this.applyDamage(o, c); }
    if (this.smokeT < 0.11) return; this.smokeT = 0;
    for (var k = 0; k < race.cars.length; k++) {
      var cc = race.cars[k]; if ((cc.damage || 0) < 55) continue;
      var heavy = cc.damage > 85, fx = Math.cos(cc.heading), fz = Math.sin(cc.heading), front = (cc.damageFront || 0) >= (cc.damageRear || 0) ? 1 : -1;
      var px = cc.x + fx * cc.p.length * 0.38 * front, pz = cc.z + fz * cc.p.length * 0.38 * front;
      for (var q = 0; q < 2; q++) this.spawn(px, cc.y + 0.9, pz, { size: 0.9 + Math.random() * 0.5, color: heavy ? 0x30333a : 0xc4c8ce, spread: 1.2, up: 1.6, upRand: 1.0, life: heavy ? 1.7 : 1.3, gravity: 0.8, grow: 1.6, opacity: heavy ? 0.7 : 0.55, drag: 1.4, vx: cc.vx * 0.6, vz: cc.vz * 0.6 });
      if (heavy && Math.random() < 0.25) this.spawn(px, cc.y + 0.6, pz, { texture: sparkTex(), size: 0.2, color: 0xffc070, spread: 2, up: 1, upRand: 1, life: 0.4, gravity: -12, additive: true });
    }
  };

  // ---------- Kamera ----------
  RaceScene.prototype.updateCamera = function (dt) {
    var me = this.race.cars[0], h = me.heading, spd = Math.max(0, me.speed);
    var towing = this.delivery && this.delivery.loaded && this.broken, back = (towing ? 14.5 : 7.5) + spd * 0.06, up = (towing ? 5.2 : 3.2) + spd * 0.01;
    var px = me.x - Math.cos(h) * back, pz = me.z - Math.sin(h) * back, py = me.y + up;
    var k = 1 - Math.pow(0.0005, dt);
    if (!this.camInit) { this.camPos.set(px, py, pz); this.camInit = true; }
    this.camPos.x += (px - this.camPos.x) * k; this.camPos.y += (py - this.camPos.y) * k * 1.3; this.camPos.z += (pz - this.camPos.z) * k;
    var lx = me.x + Math.cos(h) * 6, lz = me.z + Math.sin(h) * 6, ly = me.y + 1.2;
    this.camLook.x += (lx - this.camLook.x) * Math.min(1, k * 1.8); this.camLook.z += (lz - this.camLook.z) * Math.min(1, k * 1.8); this.camLook.y += (ly - this.camLook.y) * k;
    this.camera.position.copy(this.camPos);
    if (this.shake > 0.01) { this.camera.position.x += (Math.random() - 0.5) * this.shake * 0.5; this.camera.position.y += (Math.random() - 0.5) * this.shake * 0.35; this.camera.position.z += (Math.random() - 0.5) * this.shake * 0.5; this.shake *= Math.pow(0.02, dt); } else this.shake = 0;
    this.camera.lookAt(this.camLook);
    var fov = 62 + Math.min(18, spd * 0.22) + (me.nitroOn ? 8 : 0); this.camera.fov += (fov - this.camera.fov) * k; this.camera.updateProjectionMatrix();
    if (this.sun) { this.sun.position.set(me.x + 80, me.y + 140, me.z + 60); this.sun.target.position.set(me.x, me.y, me.z); this.sun.target.updateMatrixWorld(); }
  };

  // ---------- Girdi ----------
  RaceScene.prototype.bindInput = function () {
    var self = this, keys = this.keys;
    this.onKey = function (e) {
      var k = e.key.toLowerCase(), down = e.type === "keydown";
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", "w", "a", "s", "d", " ", "shift", "escape", "r"].indexOf(k) >= 0) { if (k !== "escape") e.preventDefault(); }
      keys[k] = down;
      if (down && k === "escape" && self.opts.onPause) self.opts.onPause();
    };
    root.addEventListener("keydown", this.onKey); root.addEventListener("keyup", this.onKey);
  };
  RaceScene.prototype.readInput = function (dt) {
    var keys = this.keys, t = this.touch || {};
    var left = keys.arrowleft || keys.a || t.left, right = keys.arrowright || keys.d || t.right;
    var target = left && !right ? -1 : right && !left ? 1 : 0;
    var rate = target === 0 ? 9 : 5.5; this.steerVal += (target - this.steerVal) * Math.min(1, rate * dt);
    this.input.steer = Math.abs(this.steerVal) < 0.02 ? 0 : this.steerVal;
    this.input.throttle = keys.arrowup || keys.w || t.gas ? 1 : 0;
    this.input.brake = keys.arrowdown || keys.s || t.brake ? 1 : 0;
    this.input.handbrake = !!(keys[" "] || t.hb);
    this.input.nitro = !!(keys.shift || t.nitro);
    return this.input;
  };
  RaceScene.prototype.setTouch = function (name, on) { this.touch = this.touch || {}; this.touch[name] = on; };

  // ---------- Döngü ----------
  RaceScene.prototype.start = function (onFrame, onEnd) {
    var self = this; this.running = true; this.onFrame = onFrame; this.onEnd = onEnd; this.last = performance.now(); this.bindInput();
    function loop(t) {
      if (!self.running) return;
      var dt = Math.min(0.1, (t - self.last) / 1000); self.last = t;
      if (!self.paused) {
        var input = self.readInput(dt);
        // Fizik alt adımları (kararlılık)
        var steps = Math.max(1, Math.min(12, Math.round(dt / (1 / 120)))), sdt = dt / steps;
        for (var i = 0; i < steps; i++) R.stepRace(self.race, sdt, input);
        self.syncCars(dt); self.syncDelivery(dt); self.processEvents(); self.updateDamageFx(dt); self.updateFx(dt); self.updateCamera(dt); self.time += dt;
        if (self.onFrame) self.onFrame(self.race, dt);
        if (self.race.finished && !self.ended) { self.ended = true; if (self.onEnd) self.onEnd(self.race); }
      }
      self.renderer.render(self.scene, self.camera);
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
  };
  RaceScene.prototype.dispose = function () {
    this.running = false; this.fx.forEach(function (p) { p.s.material.dispose(); }); this.fx = [];
    if (this.onKey) { root.removeEventListener("keydown", this.onKey); root.removeEventListener("keyup", this.onKey); }
    if (this.ro) this.ro.disconnect();
    this.scene.traverse(function (o) { if (o.geometry) o.geometry.dispose(); if (o.material) { (Array.isArray(o.material) ? o.material : [o.material]).forEach(function (m) { if (m.map) m.map.dispose(); m.dispose(); }); } });
    this.renderer.dispose();
    if (this.canvas.parentNode) this.canvas.parentNode.removeChild(this.canvas);
  };

  // ---------- Mini harita ----------
  RaceScene.prototype.drawMinimap = function (canvas) {
    var ctx = canvas.getContext("2d"), bb = this.bb, W = canvas.width, H = canvas.height, pad = 10;
    var sx = (W - pad * 2) / (bb.maxX - bb.minX), sz = (H - pad * 2) / (bb.maxZ - bb.minZ), s = Math.min(sx, sz);
    var ox = pad + ((W - pad * 2) - (bb.maxX - bb.minX) * s) / 2, oz = pad + ((H - pad * 2) - (bb.maxZ - bb.minZ) * s) / 2;
    ctx.clearRect(0, 0, W, H);
    ctx.lineWidth = 4; ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineJoin = "round"; ctx.beginPath();
    this.miniPts.forEach(function (p, i) { var x = ox + (p.x - bb.minX) * s, y = oz + (p.z - bb.minZ) * s; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); ctx.closePath(); ctx.stroke();
    var race = this.race, d = race.delivery;
    if (d) {
      var S = race.track.samples;
      d.cpIdx.forEach(function (idx, k) { if (k < d.next) return; var p = S[idx], x = ox + (p.x - bb.minX) * s, y = oz + (p.z - bb.minZ) * s; ctx.beginPath(); ctx.arc(x, y, k === d.next ? 6 : 4, 0, Math.PI * 2); ctx.fillStyle = k === d.cpIdx.length - 1 ? "#2fbf71" : "#ffc43c"; ctx.fill(); });
      if (d.pickupPos && !d.loaded) { var px = ox + (d.pickupPos.x - bb.minX) * s, py = oz + (d.pickupPos.z - bb.minZ) * s; ctx.fillStyle = "#ff6a1a"; ctx.beginPath(); ctx.moveTo(px, py - 7); ctx.lineTo(px + 6, py + 5); ctx.lineTo(px - 6, py + 5); ctx.closePath(); ctx.fill(); }
    }
    for (var i = race.cars.length - 1; i >= 0; i--) {
      var c = race.cars[i], x = ox + (c.x - bb.minX) * s, y = oz + (c.z - bb.minZ) * s;
      ctx.beginPath(); ctx.arc(x, y, c.isPlayer ? 5 : 3.5, 0, Math.PI * 2); ctx.fillStyle = c.isPlayer ? "#e8903a" : (c.meta.color || "#fff"); ctx.fill();
      if (c.isPlayer) { ctx.lineWidth = 2; ctx.strokeStyle = "#fff"; ctx.stroke(); }
    }
  };

  root.VVRaceScene = RaceScene;
})(typeof self !== "undefined" ? self : this);
