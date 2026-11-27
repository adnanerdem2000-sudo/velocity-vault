/* Velocity Vault — yarış motoru (saf JS, sahneden bağımsız; Node'da test edilir).
   Parkur: kontrol noktalarından kapalı Catmull-Rom spline → örneklenmiş merkez çizgisi (x, z, y yükseklik, yön).
   Araç: arcade sürüş modeli; efektif istatistiklerden türetilen parametreler.
   Rakipler: ideal çizgiyi izleyen, kişilikli pilotlar. Madalya: sınıf referans turu × parkur katsayısı. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.VVRace = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var CLASSES = [
    { id: "D", name: "D sınıfı", max: 0.08, refMul: 1.55 },
    { id: "C", name: "C sınıfı", max: 0.14, refMul: 1.28 },
    { id: "B", name: "B sınıfı", max: 0.24, refMul: 1.1 },
    { id: "A", name: "A sınıfı", max: 0.40, refMul: 1.0 },
    { id: "S", name: "S sınıfı", max: 99, refMul: 0.9 }
  ];
  var MEDALS = { bronze: { id: "bronze", name: "Bronz", mul: 1.16, rep: 8 }, silver: { id: "silver", name: "Gümüş", mul: 1.06, rep: 15 }, gold: { id: "gold", name: "Altın", mul: 0.985, rep: 25 } };
  var PLATINUM_REP = 80;
  var PILOTS = [
    { name: "Deniz Kara", aggr: 0.9, err: 0.03, color: "#c8102e" }, { name: "Yusuf Aydın", aggr: 0.8, err: 0.05, color: "#1d4ed8" },
    { name: "Lena Vogt", aggr: 0.95, err: 0.02, color: "#f2c230" }, { name: "Marco Bellini", aggr: 0.85, err: 0.04, color: "#2bb5a0" },
    { name: "Aiko Tanaka", aggr: 0.92, err: 0.025, color: "#e8e4d8" }, { name: "Selin Yurt", aggr: 0.75, err: 0.06, color: "#6a0dad" },
    { name: "Omar Haddad", aggr: 0.7, err: 0.07, color: "#e07b00" }, { name: "Ivy Chen", aggr: 0.88, err: 0.035, color: "#101418" },
    { name: "Baran Tekin", aggr: 0.65, err: 0.08, color: "#8c1c2b" }, { name: "Nadia Petrova", aggr: 0.83, err: 0.045, color: "#9fb3c8" },
    { name: "Kemal Öz", aggr: 0.78, err: 0.055, color: "#0b5d3b" }, { name: "Sofia Rossi", aggr: 0.9, err: 0.03, color: "#f7b6c2" }
  ];
  var RACE_POINTS = [0, 1, 0.5, 0.25]; // sıra ödül çarpanı

  function rng(seed) {
    var a = seed >>> 0;
    return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function angDiff(a, b) { var d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }

  // ---------- Parkur ----------
  function catmull(p0, p1, p2, p3, t) {
    var t2 = t * t, t3 = t2 * t;
    return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
  }
  function buildTrack(def, step) {
    step = step || 2.5;
    var pts = def.points, n = pts.length, raw = [];
    for (var i = 0; i < n; i++) {
      var p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
      var segLen = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), subs = Math.max(4, Math.ceil(segLen / step));
      for (var k = 0; k < subs; k++) { var t = k / subs; raw.push([catmull(p0[0], p1[0], p2[0], p3[0], t), catmull(p0[1], p1[1], p2[1], p3[1], t)]); }
    }
    // Eşit aralıkla yeniden örnekle
    var samples = [], total = 0, dists = [0];
    for (var j = 0; j < raw.length; j++) { var a = raw[j], b = raw[(j + 1) % raw.length]; total += Math.hypot(b[0] - a[0], b[1] - a[1]); dists.push(total); }
    var count = Math.max(64, Math.round(total / step)), seg = 0;
    for (var s = 0; s < count; s++) {
      var d = s / count * total;
      while (seg < raw.length - 1 && dists[seg + 1] < d) seg++;
      var a2 = raw[seg], b2 = raw[(seg + 1) % raw.length], f = (d - dists[seg]) / Math.max(1e-6, dists[seg + 1] - dists[seg]);
      samples.push({ x: lerp(a2[0], b2[0], f), z: lerp(a2[1], b2[1], f), s: d });
    }
    // Yön, eğrilik, yükseklik
    var elev = def.elevation || null;
    for (var q = 0; q < count; q++) {
      var prev = samples[(q - 1 + count) % count], nxt = samples[(q + 1) % count], cur = samples[q];
      cur.heading = Math.atan2(nxt.z - prev.z, nxt.x - prev.x);
      cur.y = elev ? elevAt(elev, q / count) : 0;
    }
    for (var c = 0; c < count; c++) {
      var h0 = samples[(c - 2 + count) % count].heading, h1 = samples[(c + 2) % count].heading;
      samples[c].curv = angDiff(h0, h1) / (4 * step);
    }
    return { id: def.id, def: def, samples: samples, length: total, step: step, width: def.width, laps: def.laps };
  }
  function elevAt(elev, u) {
    // elev: [[u, y]...] kapalı döngü, yumuşak kosinüs interpolasyonu
    var pts = elev.concat([[1, elev[0][1]]]);
    for (var i = 0; i < pts.length - 1; i++) {
      if (u >= pts[i][0] && u <= pts[i + 1][0]) { var t = (u - pts[i][0]) / (pts[i + 1][0] - pts[i][0]); t = (1 - Math.cos(t * Math.PI)) / 2; return lerp(pts[i][1], pts[i + 1][1], t); }
    }
    return 0;
  }
  // En yakın örnek (hız için önceki indeksten başlayarak arama)
  function nearest(track, x, z, hint) {
    var n = track.samples.length, best = hint || 0, bd = Infinity;
    var span = hint === undefined ? n : 40;
    for (var k = -span; k <= span; k++) {
      var i = ((hint || 0) + k + n * 4) % n, s = track.samples[i], d = (s.x - x) * (s.x - x) + (s.z - z) * (s.z - z);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }
  function lateral(track, idx, x, z) { // merkez çizgiye göre yanal sapma (+ sağ)
    var s = track.samples[idx], dx = x - s.x, dz = z - s.z;
    return -dx * Math.sin(s.heading) + dz * Math.cos(s.heading);
  }

  // ---------- Araç parametreleri ----------
  function classOf(pw) { for (var i = 0; i < CLASSES.length; i++) if (pw <= CLASSES[i].max) return CLASSES[i]; return CLASSES[CLASSES.length - 1]; }
  function carParams(stats, model, inst) {
    // stats: effectiveStats çıktısı; model: katalog modeli; inst: CarInstance (opsiyonel)
    var pw = stats.powerToWeight;
    var tall = model.body === "suv" || model.body === "offroad" || model.body === "van" || model.body === "truck" || model.body === "pickup";
    var parts = inst && inst.installedParts ? inst.installedParts : [];
    var hasTires = parts.indexOf("tires_1") >= 0, hasSusp = parts.some(function (p) { return p.indexOf("susp") === 0; });
    var cond = inst ? inst.condition.engine / 100 : 1;
    return {
      topSpeed: stats.topSpeedKmh / 3.6 * (cond < 0.6 ? 0.85 : 1), // m/s
      accel: 2.2 + Math.min(16, pw * 34) * (model.drivetrain === "AWD" || model.drivetrain === "4WD" ? 1.06 : 1) * (cond < 0.6 ? 0.8 : 1),
      brake: 9 + stats.braking * 0.14,
      turn: (1.3 + stats.handling * 0.02) * (tall ? 0.82 : 1),
      grip: (0.78 + stats.handling * 0.004 + (hasTires ? 0.08 : 0) + (hasSusp ? 0.04 : 0)) * (tall ? 0.9 : 1),
      driftEase: model.drivetrain === "RWD" ? 1.0 : model.drivetrain === "FWD" ? 0.55 : 0.75,
      mass: stats.weightKg, nitroMax: 3.0, cls: classOf(pw), pw: pw,
      length: model.body === "truck" ? 7 : model.body === "kei" ? 3.4 : 4.4, widthM: 1.9
    };
  }

  // ---------- Yarış durumu ----------
  function createRace(track, playerParams, opponents, opts) {
    // opponents: [{ name, params, color, aggr, err }]
    opts = opts || {};
    var r = rng(opts.seed || 1);
    var cars = [];
    function spawn(i, p, isPlayer, meta) {
      var n = track.samples.length, idx = (n - 6 - Math.floor(i / 2) * 9 + n) % n, s = track.samples[idx];
      var side = (i % 2 === 0 ? -1 : 1) * Math.max(2.3, track.width * 0.24);
      return { id: i, isPlayer: isPlayer, meta: meta || {}, p: p, x: s.x - Math.sin(s.heading) * side, z: s.z + Math.cos(s.heading) * side, y: s.y, heading: s.heading,
               speed: 0, vx: 0, vz: 0, slip: 0, idx: idx, lap: 0, progress: 0, lapTimes: [], lapStart: 0, finished: false, finishTime: 0, dist: 0,
               nitro: p.nitroMax, nitroOn: false, handbrake: false, throttle: 0, brake: 0, steer: 0, lastCrash: -9, offTrack: false, armed: false, stuck: 0, reversing: 0,
               yaw: 0, damage: 0, damageFront: 0, damageRear: 0, crashes: 0,
               ai: isPlayer ? null : { look: 10 + r() * 6, lateralTarget: 0, wobble: r() * 100, nextWobble: 0, drsTimer: 0 } };
    }
    cars.push(spawn(0, playerParams, true, { name: "Sen" }));
    opponents.forEach(function (o, i) { cars.push(spawn(i + 1, o.params, false, o)); });
    var race = { track: track, cars: cars, t: 0, countdown: 3.0, started: false, finished: false, results: null, laps: opts.laps || track.laps, seedR: r, diff: opts.difficulty || 1.0, best: null, events: [], waitAll: !!opts.waitAll, delivery: null };
    if (opts.delivery) { race.delivery = makeDelivery(track, playerParams, opts.delivery); race.laps = 99; if (race.delivery.loaded) applyHeavy(race, cars[0], true); }
    return race;
  }
  // Teslimat / çekici modu: sıralı kontrol noktaları (tur kesri olarak), isteğe bağlı yükleme durağı (durup almak gerekir) ve yüklüyken ağırlaşan araç
  function makeDelivery(track, p, d) {
    var n = track.samples.length, cps = (d.checkpoints || [1]).slice();
    var toIdx = function (frac) { return Math.round((frac % 1) * n) % n; };
    var heavy = { accel: p.accel * 0.65, topSpeed: p.topSpeed * 0.8, brake: p.brake * 0.85, turn: p.turn * 0.88 };
    var pickupIdx = d.pickupAt ? toIdx(d.pickupAt) : -1, ps = pickupIdx >= 0 ? track.samples[pickupIdx] : null;
    var side = track.width / 2 - 1.6; // bozulan araç sağ bankette
    return { checkpoints: cps, cpIdx: cps.map(toIdx), next: 0, pickupAt: d.pickupAt || null, pickupIdx: pickupIdx, loaded: !!d.heavy, heavyParams: heavy, basePrams: { accel: p.accel, topSpeed: p.topSpeed, brake: p.brake, turn: p.turn },
             pickupPos: ps ? { x: ps.x - Math.sin(ps.heading) * side, z: ps.z + Math.cos(ps.heading) * side, y: ps.y, heading: ps.heading } : null, pickupStop: 0, targetTime: d.targetTime || null, done: false };
  }
  function applyHeavy(race, c, on) {
    var d = race.delivery, src = on ? d.heavyParams : d.basePrams;
    c.p = Object.assign({}, c.p, src);
  }

  var DT_MAX = 1 / 30;
  function stepRace(race, dt, input) {
    // input: { throttle 0..1, brake 0..1, steer -1..1, handbrake bool, nitro bool }
    dt = Math.min(DT_MAX, dt);
    if (race.countdown > 0) { race.countdown -= dt; if (race.countdown <= 0) { race.started = true; race.cars.forEach(function (c) { c.lapStart = 0; }); } return; }
    race.t += dt;
    var track = race.track;
    race.cars.forEach(function (c) {
      if (c.finished) { // yarışı bitiren araç: tur sonrası yavaş sürüşle yolda kalır, "hayalet" olur (çarpışmaz, pisti kapatmaz)
        c.ghost = true;
        if (c.ai || !c.isPlayer) { c.ai = c.ai || { look: 14, lateralTarget: 0, wobble: 0, nextWobble: 0, drsTimer: 0 }; var wasP = c.isPlayer; c.isPlayer = false; aiControl(race, c); c.isPlayer = wasP; }
        c.throttle = c.speed > 12 ? 0 : 0.35; c.brake = c.speed > 14 ? 0.5 : 0; c.nitroOn = false;
      } else if (c.isPlayer) {
        c.throttle = clamp(input.throttle || 0, 0, 1); c.brake = clamp(input.brake || 0, 0, 1); c.steer = clamp(input.steer || 0, -1, 1);
        c.handbrake = !!input.handbrake; c.nitroOn = !!input.nitro && c.nitro > 0 && c.throttle > 0;
      } else aiControl(race, c);
      integrate(race, c, dt);
    });
    collide(race, dt);
    race.cars.forEach(function (c) { updateProgress(race, c); });
    if (!race.finished && (race.waitAll ? race.cars.every(function (c) { return c.finished; }) : race.cars[0].finished)) finish(race);
    if (!race.finished && race.t > 900) finish(race); // güvenlik
  }

  function surfaceGrip(race, c) {
    var track = race.track, lat = Math.abs(lateral(track, c.idx, c.x, c.z));
    c.offTrack = lat > track.width / 2 + 0.6;
    return (c.offTrack ? track.def.offGrip : track.def.grip) * c.p.grip;
  }
  function integrate(race, c, dt) {
    var p = c.p, track = race.track, g = surfaceGrip(race, c), dmg = (c.damage || 0) / 100;
    var topSpeed = p.topSpeed * (c.nitroOn ? 1.18 : 1) * (c.offTrack ? 0.6 : 1) * (1 - 0.18 * dmg); // hasar: azami hız −%18'e, ivme −%22'ye, dönüş −%12'ye kadar
    // Boylamsal
    var drag = 0.0018 * c.speed * c.speed + 0.25;
    var acc = c.throttle * p.accel * (1 - 0.22 * dmg) * (c.nitroOn ? 1.35 : 1) * (1 - Math.pow(Math.max(0, c.speed) / Math.max(1, topSpeed), 2) * 0.85) - drag;
    if (c.brake > 0) acc -= c.brake * p.brake * (c.speed > 0.5 ? 1 : -0.35); // geri vites
    if (c.handbrake) { acc -= 4; c.hbTime = (c.hbTime || 0) + dt; }
    c.speed += acc * dt;
    c.speed = clamp(c.speed, -8, topSpeed * 1.02);
    if (c.nitroOn) c.nitro = Math.max(0, c.nitro - dt); else c.nitro = Math.min(p.nitroMax, c.nitro + dt * 0.12);
    // Dönüş: istenen açısal hız; yanal ivme sınırı (tutunma) aşılırsa fazlası kaymaya döner
    var sf = clamp(Math.abs(c.speed) / 12, 0, 1), wantRate = p.turn * (1 - 0.12 * dmg) * c.steer * (0.35 + 0.65 * sf) * (c.speed < 0 ? -1 : 1);
    var maxRate = (g * 9.8 * 2.2) / Math.max(4, Math.abs(c.speed)) * (c.handbrake ? 1.45 : 1);
    var excess = 0;
    if (Math.abs(wantRate) > maxRate) { excess = (Math.abs(wantRate) - maxRate) * Math.sign(wantRate); wantRate = maxRate * Math.sign(wantRate); }
    c.heading += wantRate * dt;
    // Çarpışmadan gelen dönme (savrulma): lastik tutunmasıyla söner
    if (c.yaw) { c.heading += c.yaw * dt; c.yaw *= Math.pow(0.04, dt * g); if (Math.abs(c.yaw) < 0.02) c.yaw = 0; }
    // Kayma (drift): el freni veya tutunma aşımı yanal hız üretir; tutunma onu söndürür
    var wantSlip = c.handbrake ? p.driftEase * 1.2 * Math.min(1, c.speed / 20) : 0;
    if (excess) wantSlip = Math.max(wantSlip, Math.min(1.2, Math.abs(excess) * 0.5) * p.driftEase);
    c.slip = lerp(c.slip, wantSlip * -Math.sign(c.steer || 1) * Math.min(1, Math.abs(c.speed) / 25), 1 - Math.pow(0.001, dt * (c.handbrake ? 0.8 : 2.0)));
    if (c.handbrake || excess) c.speed *= 1 - dt * (c.handbrake ? 0.35 : 0.12); // kayarken hız kaybı
    var dirX = Math.cos(c.heading), dirZ = Math.sin(c.heading), sideX = -dirZ, sideZ = dirX;
    var vx = dirX * c.speed + sideX * c.slip * 7, vz = dirZ * c.speed + sideZ * c.slip * 7;
    // Yanal tutunma: hız vektörü yön vektörüne doğru çekilir (el freninde gevşek)
    var k = 1 - Math.pow(0.001, dt * g * (c.handbrake ? 1.2 : 3.2));
    c.vx = lerp(c.vx, vx, k); c.vz = lerp(c.vz, vz, k);
    c.x += c.vx * dt; c.z += c.vz * dt;
    // Bariyer: yol kenarı duvarı aşılmaz; aracın kenarı duvara dayanır, çarpma şiddetine göre hız kaybı ve hasar
    var idx = nearest(track, c.x, c.z, c.idx), s = track.samples[idx], lat = lateral(track, idx, c.x, c.z), lim = track.width / 2 + 2.2 - p.widthM * 0.45;
    if (Math.abs(lat) > lim) {
      var side = lat > 0 ? 1 : -1, over = lat - side * lim;
      c.x += Math.sin(s.heading) * over; c.z -= Math.cos(s.heading) * over;
      var vn = -c.vx * Math.sin(s.heading) + c.vz * Math.cos(s.heading); // yanal hız bileşeni (+ sağ)
      if (vn * side > 0) { // duvara doğru gidiyorsa sek (geri tepme 0,35) ve hasar al
        c.vx -= -Math.sin(s.heading) * vn * 1.35; c.vz -= Math.cos(s.heading) * vn * 1.35;
        var mag = Math.abs(vn), d = damageFor(mag * 0.8, 1);
        c.speed *= Math.max(0.6, 1 - mag * 0.02);
        c.slip *= 0.4; c.yaw *= 0.5;
        if (d > 0) addDamage(c, d, c.speed >= 0 ? "front" : "rear");
        if (mag > 1.0 && (race.t - c.lastCrash > 0.3 || mag > 6)) { c.lastCrash = race.t; race.events.push({ t: race.t, car: c.id, type: "wall", mag: mag, dmg: d, x: c.x - Math.sin(c.heading) * side * p.widthM / 2, z: c.z + Math.cos(c.heading) * side * p.widthM / 2, side: side }); }
      } else c.speed *= 1 - Math.min(0.3, Math.abs(over)) * dt * 2; // sürtünerek gidiyor
      c.heading += angDiff(c.heading, s.heading + (c.speed < 0 ? Math.PI : 0)) * Math.min(1, 3 * dt); // duvar aracı yola doğru çevirir
    }
    c.idx = idx; c.y = s.y;
    c.dist += Math.abs(c.speed) * dt;
    if (c.offTrack && Math.abs(c.speed) > 3) c.offTime = (c.offTime || 0) + dt;
  }
  function aiControl(race, c) {
    var track = race.track, p = c.p, ai = c.ai, n = track.samples.length, step = track.step;
    var meta = c.meta, aggr = clamp((meta.aggr || 0.8) * race.diff, 0.5, 1.15), err = meta.err || 0.05;
    var v = Math.max(0, c.speed);
    // Fren mesafesi penceresinde en keskin viraj → hedef hız
    var brakeDist = v * v / (2 * p.brake * 0.9) + 18, win = Math.ceil(brakeDist / step) + 6;
    var maxCurv = 0, curvAt = 0;
    for (var k = 2; k < win; k += 2) { var cv = Math.abs(track.samples[(c.idx + k) % n].curv); if (cv > maxCurv) { maxCurv = cv; curvAt = k * step; } }
    var cornerSpeed = Math.sqrt(p.grip * (track.def.grip) * 9.8 * 2.2 / Math.max(0.003, maxCurv)) * (0.86 + aggr * 0.2);
    // Virajdan uzaktaysak, fren mesafesini dikkate al: şimdi yavaşlamamız gerekiyor mu?
    var needBrake = v > cornerSpeed && (v * v - cornerSpeed * cornerSpeed) / (2 * p.brake * 0.85) >= Math.max(0, curvAt - 8);
    var targetSpeed = needBrake ? cornerSpeed : p.topSpeed * (0.92 + aggr * 0.1);
    // Çizgi: viraj içine kesme + küçük kişisel sapma; kenara yaklaşınca merkeze dön
    if (race.t > ai.nextWobble) { ai.nextWobble = race.t + 2 + race.seedR() * 3; ai.lateralTarget = (race.seedR() - 0.5) * track.width * (0.12 + err * 2); }
    // Trafik algısı: öndeki araç (takip), yandaki araç (yan yana giderken çizgiyi ondan uzağa kaydır)
    var ahead = null, aheadD = 1e9, beside = 0, ch = Math.cos(c.heading), sh = Math.sin(c.heading);
    race.cars.forEach(function (o) {
      if (o === c || o.ghost) return;
      var dx = o.x - c.x, dz = o.z - c.z, fwd = dx * ch + dz * sh, sd = -dx * sh + dz * ch;
      if (fwd > 0 && fwd < 18 + v * 0.6 && Math.abs(sd) < 2.8 && fwd < aheadD) { ahead = o; aheadD = fwd; }
      if (Math.abs(fwd) < 7 && Math.abs(sd) < 3.4 && Math.abs(sd) > 0.15) beside += (sd > 0 ? -1 : 1) * (1 - Math.abs(sd) / 3.4);
    });
    // Yan yana gidişte hafıza: ayrıldıktan sonra 2,5 sn daha aynı tarafta kal (sürekli yakınlaşıp çarpışma yok)
    if (beside) { ai.sideBias = beside; ai.sideT = race.t; } else if (ai.sideT !== undefined && race.t - ai.sideT < 2.5) beside = ai.sideBias * 0.6;
    var spdK = clamp(14 / Math.max(1, v), 0.2, 1); // yüksek hızda küçük direksiyon düzeltmeleri (tutunma sınırı)
    var look = Math.round(clamp((6 + v * 0.55) / step, 3, 60)), target = track.samples[(c.idx + look) % n];
    var insideCut = -Math.sign(target.curv) * Math.min(track.width * 0.22, Math.abs(target.curv) * 160);
    if (beside && Math.sign(insideCut) !== Math.sign(beside)) insideCut *= 0.3; // yanında araç varken onun üstüne apeks kesme
    var wantLat = clamp(insideCut + ai.lateralTarget + beside * track.width * 0.22, -track.width * 0.38, track.width * 0.38);
    var tx = target.x - Math.sin(target.heading) * wantLat, tz = target.z + Math.cos(target.heading) * wantLat;
    var want = Math.atan2(tz - c.z, tx - c.x), d = angDiff(c.heading, want);
    var gain = 1 / (0.25 + v * 0.012);
    var steer = clamp(d * gain, -1, 1);
    c.steer = lerp(c.steer, steer, 0.35);
    if (beside) c.steer = clamp(c.steer + beside * 0.25 * spdK, -1, 1);
    if (ahead) {
      var sdA = -(ahead.x - c.x) * sh + (ahead.z - c.z) * ch;
      c.steer = clamp(c.steer + (sdA > 0 ? -0.35 : 0.35) * spdK * clamp(1 - aheadD / 32, 0.3, 1), -1, 1);
      var closing = v - Math.max(0, ahead.speed), need = (closing > 0 ? closing * closing / (2 * p.brake * 0.7) : 0) + 5 + v * 0.15;
      if (aheadD < need) { targetSpeed = Math.min(targetSpeed, Math.max(0, ahead.speed - 1.5)); ai.urgent = closing > 2; }
      else if (ahead.speed < v && aheadD < need * 1.6) targetSpeed = Math.min(targetSpeed, ahead.speed + 1);
    } else ai.urgent = false;
    // Hız kontrolü (öndeki araca hızla yaklaşıyorsa tam fren)
    if (ai.urgent) { c.throttle = 0; c.brake = 1; }
    else if (v < targetSpeed - 1.5) { c.throttle = 1; c.brake = 0; }
    else if (v > targetSpeed + 1.5) { c.throttle = 0; c.brake = clamp((v - targetSpeed) / 10, 0.25, 1); }
    else { c.throttle = 0.5; c.brake = 0; }
    c.handbrake = false;
    // Sıkışma kurtarma: duvara saplanınca kısa geri manevra
    if (race.started && v < 2.5 && c.throttle > 0.4 && race.t - c.lastCrash < 0.6) c.stuck += 1 / 60; else if (v > 4) c.stuck = 0;
    if (c.reversing > 0) { c.reversing -= 1 / 60; c.throttle = 0; c.brake = 1; c.steer = -Math.sign(c.steer || 1) * 0.8; c.nitroOn = false; return; }
    if (c.stuck > 0.8) { c.stuck = 0; c.reversing = 1.0; }
    // Nitro: düzlükte, tankta yeterince varsa
    if (c.nitro > 1.2 && maxCurv < 0.006 && v > 12 && v < p.topSpeed * 0.92 && race.seedR() < aggr * 0.03) ai.drsTimer = 1.2;
    if (ai.drsTimer > 0) { ai.drsTimer -= 1 / 60; c.nitroOn = c.nitro > 0 && c.throttle > 0; } else c.nitroOn = false;
    // Hata: ara sıra geç fren
    if (race.seedR() < err * 0.004) { c.throttle = 1; c.brake = 0; }
  }

  // ---------- Çarpışma: yönlü kutular (OBB), itme + dönme, hasar ----------
  // Her araç uzunluk × genişlik boyutunda, yönüne göre dönmüş bir dikdörtgendir. Ayırma ekseni testi en küçük
  // girişimi bulur; araçlar kütlelerine göre birbirinden ayrılır, kapanma hızına göre itme (geri tepme 0,3) ve
  // sürtünme uygulanır; merkez dışı vuruşlar savrulma (yaw) üretir. Temas sürerken hız cezası yoktur: araçlar
  // birbirine takılı kalmaz, hasar yalnızca gerçek darbede işlenir.
  function axesOf(c) { var f = [Math.cos(c.heading), Math.sin(c.heading)]; return { f: f, r: [-f[1], f[0]], hl: c.p.length / 2, hw: c.p.widthM / 2 }; }
  function projRadius(ax, A) { return Math.abs(ax[0] * A.f[0] + ax[1] * A.f[1]) * A.hl + Math.abs(ax[0] * A.r[0] + ax[1] * A.r[1]) * A.hw; }
  function obbHit(a, b) {
    var A = axesOf(a), B = axesOf(b), dx = b.x - a.x, dz = b.z - a.z, list = [A.f, A.r, B.f, B.r], best = null;
    if (dx * dx + dz * dz > (A.hl + B.hl + 1) * (A.hl + B.hl + 1)) return null; // kaba eleme
    var rvx = b.vx - a.vx, rvz = b.vz - a.vz;
    for (var i = 0; i < 4; i++) {
      var ax = list[i], dist = Math.abs(dx * ax[0] + dz * ax[1]), overlap = projRadius(ax, A) + projRadius(ax, B) - dist;
      if (overlap <= 0) return null;
      // Temas ekseni: girişimin en kısa sürede oluştuğu eksen (girişim / o eksendeki kapanma hızı); köşe sıyırmaları yanlış eksen seçmesin
      var vrel = Math.abs(rvx * ax[0] + rvz * ax[1]), tPen = overlap / Math.max(0.4, vrel);
      if (!best || tPen < best.tPen - 1e-9 || (Math.abs(tPen - best.tPen) <= 1e-9 && overlap < best.overlap)) best = { overlap: overlap, ax: ax, tPen: tPen };
    }
    var sign = (dx * best.ax[0] + dz * best.ax[1]) >= 0 ? 1 : -1, nx = best.ax[0] * sign, nz = best.ax[1] * sign;
    var ra = projRadius([nx, nz], A); // temas noktası: a'nın merkezinden normal boyunca kenarına
    return { overlap: best.overlap, nx: nx, nz: nz, cx: a.x + nx * (ra - best.overlap / 2), cz: a.z + nz * (ra - best.overlap / 2) };
  }
  function damageFor(mag, massRatio) { return mag < 2.5 ? 0 : Math.min(25, (mag - 2.5) * 1.0 * clamp(massRatio, 0.6, 1.6)); }
  function addDamage(c, d, end) {
    c.damage = Math.min(100, (c.damage || 0) + d);
    if (end === "front") c.damageFront = Math.min(100, (c.damageFront || 0) + d); else c.damageRear = Math.min(100, (c.damageRear || 0) + d);
  }
  function syncScalar(c) { // vektör hızdan skaler duruma: ileri hız ve yanal kayma
    var fx = Math.cos(c.heading), fz = Math.sin(c.heading);
    c.speed = c.vx * fx + c.vz * fz;
    c.slip = clamp((c.vx * -fz + c.vz * fx) / 7, -1.8, 1.8);
  }
  function resolvePair(race, a, b, hit) {
    var ma = a.p.mass || 1300, mb = b.p.mass || 1300;
    var ia = ma * (a.p.length * a.p.length + a.p.widthM * a.p.widthM) / 12, ib = mb * (b.p.length * b.p.length + b.p.widthM * b.p.widthM) / 12;
    var nx = hit.nx, nz = hit.nz, tx = -nz, tz = nx;
    // Konumsal ayırma (kütleye göre)
    var sep = hit.overlap + 0.02, wa = mb / (ma + mb), wb = ma / (ma + mb);
    a.x -= nx * sep * wa; a.z -= nz * sep * wa; b.x += nx * sep * wb; b.z += nz * sep * wb;
    // Temas noktasındaki hızlar (dönme dahil)
    var rax = hit.cx - a.x, raz = hit.cz - a.z, rbx = hit.cx - b.x, rbz = hit.cz - b.z;
    var vax = a.vx - a.yaw * raz, vaz = a.vz + a.yaw * rax, vbx = b.vx - b.yaw * rbz, vbz = b.vz + b.yaw * rbx;
    var rvx = vbx - vax, rvz = vbz - vaz, rel = rvx * nx + rvz * nz;
    if (rel >= 0) return false; // zaten ayrılıyorlar
    var e = clamp((-rel - 2) / 10, 0.02, 0.3), raN = rax * nz - raz * nx, rbN = rbx * nz - rbz * nx; // hafif temasta sekme yok, sert darbede 0,3
    var k = 1 / ma + 1 / mb + raN * raN / ia + rbN * rbN / ib, j = -(1 + e) * rel / k;
    a.vx -= j / ma * nx; a.vz -= j / ma * nz; b.vx += j / mb * nx; b.vz += j / mb * nz;
    a.yaw = clamp(a.yaw - 0.6 * j * raN / ia, -3, 3); b.yaw = clamp(b.yaw + 0.6 * j * rbN / ib, -3, 3);
    // Sürtünme (teğetsel), itmenin en fazla %35'i
    var relT = rvx * tx + rvz * tz, raT = rax * tz - raz * tx, rbT = rbx * tz - rbz * tx;
    var kt = 1 / ma + 1 / mb + raT * raT / ia + rbT * rbT / ib, jt = clamp(-relT / kt, -0.35 * j, 0.35 * j);
    a.vx -= jt / ma * tx; a.vz -= jt / ma * tz; b.vx += jt / mb * tx; b.vz += jt / mb * tz;
    a.yaw = clamp(a.yaw - 0.6 * jt * raT / ia, -3, 3); b.yaw = clamp(b.yaw + 0.6 * jt * rbT / ib, -3, 3);
    syncScalar(a); syncScalar(b);
    // Hasar: kapanma hızı ve kütle oranı; hangi uç vurdu? Aynı çiftin 0,4 sn içindeki temasları tek darbe sayılır
    var mag = -rel, da = damageFor(mag, mb / ma), db = damageFor(mag, ma / mb);
    var fa = Math.cos(a.heading) * nx + Math.sin(a.heading) * nz, fb = Math.cos(b.heading) * -nx + Math.sin(b.heading) * -nz;
    a.touch = a.touch || {}; b.touch = b.touch || {};
    var lastT = a.touch[b.id] || -9, fresh = race.t - lastT > 0.4 || mag > 6;
    if (fresh && da > 0) addDamage(a, da, fa >= 0 ? "front" : "rear");
    if (fresh && db > 0) addDamage(b, db, fb >= 0 ? "front" : "rear");
    if (mag > 2.5 && fresh) { // olaylar: anlamlı darbeler
      a.crashes++; b.crashes++; a.lastCrash = race.t; b.lastCrash = race.t; a.touch[b.id] = race.t; b.touch[a.id] = race.t;
      race.events.push({ t: race.t, type: "crash", car: a.id, other: b.id, mag: mag, dmg: da, x: hit.cx, z: hit.cz, nx: nx, nz: nz });
      race.events.push({ t: race.t, type: "crash", car: b.id, other: a.id, mag: mag, dmg: db, x: hit.cx, z: hit.cz, nx: -nx, nz: -nz });
      if (a.isPlayer || b.isPlayer) race.events.push({ t: race.t, type: "bump", mag: mag });
    } else if (mag > 1) { a.touch[b.id] = race.t; b.touch[a.id] = race.t; }
    return true;
  }
  function collide(race, dt) {
    var cars = race.cars;
    for (var i = 0; i < cars.length; i++) for (var j = i + 1; j < cars.length; j++) {
      if (cars[i].ghost || cars[j].ghost) continue;
      var hit = obbHit(cars[i], cars[j]); if (hit) resolvePair(race, cars[i], cars[j], hit);
    }
  }

  function updateProgress(race, c) {
    var track = race.track, n = track.samples.length, prevProg = c.progress;
    var newProg = c.idx / n; // 0..1 tur içi
    // Tur geçişi: yüksek indeksten düşüğe atlama (başlangıç çizgisi idx 0)
    if (c.lastIdx !== undefined) {
      var di = c.idx - c.lastIdx;
      if (di < 0 && di > -n / 2) c.wrongCount = (c.wrongCount || 0) + 1; else if (di > 0) c.wrongCount = 0;
      c.wrongWay = (c.wrongCount || 0) > 40 && Math.abs(c.speed) > 3;
      if (di < -n / 2) { // çizgiyi geçti
        if (c.lap >= 0 && c.armed) { c.lapTimes.push(race.t - c.lapStart); c.lapStart = race.t; c.lap++; if (c.lap >= race.laps && !c.finished) { c.finished = true; c.finishTime = race.t; } }
        c.armed = false;
      } else if (di > n / 2) { c.lap = Math.max(0, c.lap - 1); c.lapTimes.pop(); } // geri geçiş (nadiren)
    }
    if (c.idx > n * 0.4 && c.idx < n * 0.6) c.armed = true; // turun ortasından geçtiyse çizgi sayılır
    c.lastIdx = c.idx; c.progress = newProg;
    c.total = c.lap + newProg;
    if (race.delivery && c.id === 0 && !c.finished) deliveryProgress(race, c);
  }
  function deliveryProgress(race, c) {
    var d = race.delivery, n = race.track.samples.length;
    if (!c.crossedStart) { if (c.idx < n / 2) c.crossedStart = true; else return; } // başlangıç çizgisinin hemen gerisinden başlanır
    var prog = c.lap + c.idx / n, shift = d.shift || 0, cps = d.checkpoints;
    while (d.next < cps.length) {
      var waitLoad = d.pickupPos && !d.loaded && cps[d.next] >= d.pickupAt - 1e-6; // yükleme noktasından sonraki kapılar yük ister
      if (waitLoad || prog < cps[d.next] + shift - 0.002) break;
      race.events.push({ t: race.t, type: "checkpoint", k: d.next }); d.next++;
    }
    if (d.pickupPos && !d.loaded) {
      var dx = c.x - d.pickupPos.x, dz = c.z - d.pickupPos.z, near = dx * dx + dz * dz < 256, spd = Math.abs(c.speed);
      if (near && spd < 2.5) { if (d.pickupSince == null) d.pickupSince = race.t; }
      else if (!near || spd > 3.5) d.pickupSince = null;
      d.pickupStop = d.pickupSince == null ? 0 : race.t - d.pickupSince;
      if (d.pickupStop >= 1.2) { d.loaded = true; d.shift = Math.max(0, Math.round(prog - d.pickupAt)); applyHeavy(race, c, true); race.events.push({ t: race.t, type: "pickup" }); }
      var passed = ((prog - d.pickupAt) % 1 + 1) % 1; d.missedPickup = !d.loaded && passed > 0.06 && passed < 0.5;
      return;
    }
    if (d.next >= cps.length) { c.finished = true; c.finishTime = race.t; d.done = true; }
  }
  function finish(race) {
    race.finished = true;
    var order = race.cars.slice().sort(function (a, b) {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      return b.total - a.total;
    });
    race.results = order.map(function (c, i) { return { place: i + 1, id: c.id, name: c.meta.name, isPlayer: c.isPlayer, time: c.finished ? c.finishTime : null, bestLap: c.lapTimes.length ? Math.min.apply(null, c.lapTimes) : null, laps: c.lap }; });
    race.cars.forEach(function (c) { if (!c.finished) { c.finished = true; c.finishTime = race.t + (race.laps - c.total) * 20; } });
  }
  function standings(race) {
    return race.cars.slice().sort(function (a, b) { if (a.finished && b.finished) return a.finishTime - b.finishTime; if (a.finished !== b.finished) return a.finished ? -1 : 1; return b.total - a.total; });
  }
  function position(race, car) { return standings(race).indexOf(car) + 1; }

  // ---------- Hayalet süre: aynı araçla temiz AI turu; madalya hedefleri buna göre ----------
  function ghostTime(track, params) {
    var race = createRace(track, params, [], { seed: 99, waitAll: true });
    var c = race.cars[0]; c.isPlayer = false; c.ai = { look: 14, lateralTarget: 0, wobble: 0, nextWobble: 0, drsTimer: 0 }; c.meta = { name: "Hayalet", aggr: 0.85, err: 0 };
    race.countdown = 0; race.started = true;
    var steps = 0;
    while (!race.finished && steps < 60 * 900) { stepRace(race, 1 / 60, {}); steps++; }
    return { total: c.finishTime, laps: c.lapTimes.slice(), bestLap: c.lapTimes.length ? Math.min.apply(null, c.lapTimes) : null };
  }

  // ---------- Madalya hedefleri ve rakip üretimi ----------
  function medalTargets(track, clsOrGhost) {
    var base = typeof clsOrGhost === "number" ? clsOrGhost : track.def.refLap * clsOrGhost.refMul * track.laps;
    return { bronze: base * MEDALS.bronze.mul, silver: base * MEDALS.silver.mul, gold: base * MEDALS.gold.mul, base: base };
  }
  function medalFor(targets, time) {
    if (time == null) return null;
    if (time <= targets.gold) return "gold"; if (time <= targets.silver) return "silver"; if (time <= targets.bronze) return "bronze"; return null;
  }
  function medalRank(m) { return m === "gold" ? 3 : m === "silver" ? 2 : m === "bronze" ? 1 : 0; }

  // Rakipler: aynı sınıftan katalog araçları; stats için dışarıdan verilen hesap fonksiyonu
  function pickOpponents(catalog, cls, count, seed, statsOf) {
    var r = rng(seed), pool = catalog.filter(function (m) { if (m.restorationOf) return false; var s = statsOf(m); var c = classOf(s.powerToWeight); return c.id === cls.id && m.body !== "truck" && m.body !== "van"; });
    if (pool.length < count) pool = catalog.filter(function (m) { return !m.restorationOf && m.body !== "truck" && m.body !== "van"; });
    var pilots = PILOTS.slice().sort(function () { return r() - 0.5; }).slice(0, count), out = [];
    for (var i = 0; i < count; i++) {
      var m = pool[Math.floor(r() * pool.length)], s = statsOf(m);
      out.push({ name: pilots[i].name, aggr: pilots[i].aggr, err: pilots[i].err, color: pilots[i].color, model: m, stats: s, params: carParams(s, m, null) });
    }
    return out;
  }

  return { CLASSES: CLASSES, MEDALS: MEDALS, PILOTS: PILOTS, PLATINUM_REP: PLATINUM_REP, RACE_POINTS: RACE_POINTS,
           buildTrack: buildTrack, nearest: nearest, lateral: lateral, classOf: classOf, carParams: carParams,
           createRace: createRace, stepRace: stepRace, standings: standings, position: position, finish: finish,
           medalTargets: medalTargets, medalFor: medalFor, ghostTime: ghostTime, medalRank: medalRank, pickOpponents: pickOpponents, rng: rng, makeDelivery: makeDelivery,
           obbHit: obbHit, resolvePair: resolvePair, damageFor: damageFor, collide: collide };
});
