/* Velocity Vault — deniz ve hava araçları: tekne, jetski, yat, helikopter, uçak (+ polis botu / polis helikopteri).
   Saf mantık (Node'da test edilir). world.js araç adımında v.kind'e göre buraya yönlendirir.
   Ortak alanlar araba ile aynıdır (x, z, heading, speed, vx, vz, damage…); ek olarak y (irtifa), vy, pitch, roll, rotor.
   Kontroller: W/S gaz-fren · A/D dönüş · Shift = yüksel / burun yukarı · Boşluk = alçal / burun aşağı. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.VVCraft = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function angDiff(a, b) { var d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }

  // Kurgusal markalar. topSpeed m/s.
  var TYPES = {
    jetski:    { kind: "boat",  brand: "Dalga",          model: "JX 300",       year: 2025, color: "#f2c230", length: 3.3,  widthM: 1.25, mass: 420,   topSpeed: 31, accel: 10,  brake: 6,   turn: 2.5, drift: 0.62, nitroMax: 4, rent: 250,  value: 14000,  icon: "🚤", desc: "Çevik, hızlı; dalgada zıplar." },
    surat:     { kind: "boat",  brand: "Marlin",         model: "Sürat 28",     year: 2024, color: "#e8e4dc", length: 8.6,  widthM: 2.7,  mass: 2600,  topSpeed: 28, accel: 6.5, brake: 3.5, turn: 1.35, drift: 0.45, nitroMax: 0, rent: 600,  value: 85000,  icon: "🛥️", desc: "Sürat teknesi; açık denizde kararlı." },
    yat:       { kind: "boat",  brand: "Altın Koy",      model: "Yat 52",       year: 2023, color: "#f4f4f2", length: 16,   widthM: 4.6,  mass: 22000, topSpeed: 15, accel: 2.3, brake: 1.6, turn: 0.6, drift: 0.3,  nitroMax: 0, rent: 1800, value: 900000, icon: "🛳️", desc: "Lüks yat; yavaş ama görkemli." },
    polisbot:  { kind: "boat",  brand: "Sahil Güvenlik", model: "SG Bot 9",     year: 2025, color: "#f4f4f2", length: 9,    widthM: 2.8,  mass: 3000,  topSpeed: 30, accel: 7.5, brake: 4,   turn: 1.5, drift: 0.4,  nitroMax: 0, police: true, value: 120000 },
    heli:      { kind: "heli",  brand: "Kartal",         model: "H3 Ranger",    year: 2024, color: "#e07b00", length: 11.5, widthM: 2.4,  mass: 1500,  topSpeed: 58, accel: 9,   climb: 9,  turn: 1.35, rotor: 10.6, rent: 2500, value: 1400000, icon: "🚁", desc: "Her yere iner: çatılar, helipadler." },
    polisheli: { kind: "heli",  brand: "Emniyet",        model: "Şahin EC",     year: 2025, color: "#1d3fbf", length: 12,   widthM: 2.5,  mass: 1700,  topSpeed: 64, accel: 11,  climb: 11, turn: 1.6,  rotor: 11,   police: true, value: 2000000 },
    ucak:      { kind: "plane", brand: "Martı",          model: "172 Skyline",  year: 2022, color: "#f4f4f2", length: 8.3,  widthM: 2.2,  span: 11,    mass: 1100,  topSpeed: 66, accel: 6, vRot: 30, stall: 23, climb: 8,  turn: 0.75, rent: 3500, value: 800000, icon: "🛩️", desc: "Pervaneli; pistte 110 km/s'de Shift ile kalk." },
    jet:       { kind: "plane", brand: "Vault Aero",     model: "Stinger J1",   year: 2026, color: "#3a3f46", length: 14,   widthM: 2.6,  span: 9,     mass: 6000,  topSpeed: 125, accel: 15, vRot: 55, stall: 40, climb: 20, turn: 0.95, rent: 9000, value: 6000000, icon: "✈️", desc: "Jet; 200 km/s'de kalkar, çok hızlı." }
  };
  function params(id) {
    var t = TYPES[id]; if (!t) return null;
    return { kind: t.kind, craft: id, length: t.length, widthM: t.widthM, span: t.span || 0, mass: t.mass, topSpeed: t.topSpeed, accel: t.accel, brake: t.brake || 3, turn: t.turn, grip: 1, driftEase: t.drift || 0.4,
             nitroMax: t.nitroMax || 0, climb: t.climb || 0, vRot: t.vRot || 0, stall: t.stall || 0, rotor: t.rotor || 0, drift: t.drift || 0.4, pw: Math.round(t.topSpeed * 4) };
  }
  function model(id) { var t = TYPES[id]; return { id: "craft_" + id, craft: id, kind: t.kind, brand: t.brand, model: t.model, year: t.year, baseValue: t.value, visual: { paletteDefault: t.color }, police: !!t.police }; }
  function isAir(v) { return v && v.p && (v.p.kind === "heli" || v.p.kind === "plane"); }
  function isBoat(v) { return v && v.p && v.p.kind === "boat"; }
  function airborne(W, v) { return isAir(v) && (v.y || 0) > groundOf(W, v.x, v.z) + 0.6; }
  function groundOf(W, x, z) { return W.groundAt ? W.groundAt(x, z) : 0; }

  // ---- Tekne ----
  function stepBoat(W, c, input, dt, ctx) {
    var p = c.p, t = ctx.t || 0;
    if (c.wrecked) { c.speed *= Math.pow(0.3, dt); c.y = Math.max(-3.5, (c.y || 0) - dt * 0.6); c.vx = Math.cos(c.heading) * c.speed; c.vz = Math.sin(c.heading) * c.speed; c.x += c.vx * dt; c.z += c.vz * dt; return; }
    if (input) { c.throttle = clamp(input.throttle || 0, 0, 1); c.brake = clamp(input.brake || 0, 0, 1); c.steer = clamp(input.steer || 0, -1, 1); c.nitroOn = !!input.nitro && c.nitro > 0 && c.throttle > 0 && c.speed > 2; c.handbrake = false; }
    var dmg = (c.damage || 0) / 100, top = p.topSpeed * (c.nitroOn ? 1.2 : 1) * (1 - 0.3 * dmg) * (c.speedCap || 1), acc = 0;
    if (c.throttle > 0 && c.speed > -0.5) acc = c.throttle * p.accel * (c.nitroOn ? 1.4 : 1) * (1 - Math.pow(Math.max(0, c.speed) / top, 2));
    if (c.brake > 0) { if (c.speed > 0.5) acc -= c.brake * p.brake; else acc -= c.brake * p.accel * 0.35; }
    acc -= 0.004 * c.speed * Math.abs(c.speed) + Math.sign(c.speed) * 0.15 + (c.throttle ? 0 : c.speed * 0.25); // suyun direnci: gaz bırakınca süzülerek yavaşlar
    c.speed = clamp(c.speed + acc * dt, -6, top * 1.02);
    if (Math.abs(c.speed) < 0.05 && !c.throttle) c.speed = 0;
    if (c.nitroOn) c.nitro = Math.max(0, c.nitro - dt); else c.nitro = Math.min(p.nitroMax, c.nitro + dt * 0.15);
    var as = Math.abs(c.speed), rate = p.turn * c.steer * clamp((as + 0.8) / 6, 0, 1) * (c.speed < 0 ? -1 : 1);
    c.heading += rate * dt;
    var fx = Math.cos(c.heading), fz = Math.sin(c.heading), k = 1 - Math.pow(0.001, dt * (1.25 - p.drift));
    c.vx = lerp(c.vx, fx * c.speed, k); c.vz = lerp(c.vz, fz * c.speed, k);
    var ox = c.x, oz = c.z; c.x += c.vx * dt; c.z += c.vz * dt;
    // kıyı: burun ya da gövde karaya değerse dur ve hafif geri sek
    var sea = W.isSea || W.isWater, nose = sea(c.x + fx * p.length * 0.45 * Math.sign(c.speed || 1), c.z + fz * p.length * 0.45 * Math.sign(c.speed || 1)) && sea(c.x, c.z);
    if (!nose) {
      var mag = Math.abs(c.speed); c.x = ox; c.z = oz; c.speed *= -0.25; c.vx *= -0.2; c.vz *= -0.2;
      if (mag > 4) { c.damage = Math.min(100, (c.damage || 0) + Math.min(10, mag * 0.5)); ctx.events.push({ t: t, type: "wall", car: c.id, what: "shore", mag: mag }); }
    }
    var wave = Math.sin(t * 1.7 + c.x * 0.05 + c.z * 0.03);
    c.y = 0.12 * wave + Math.min(0.35, as / p.topSpeed * 0.35);
    c.pitch = -Math.min(0.14, as / p.topSpeed * 0.14) + 0.03 * Math.cos(t * 2.1 + c.x * 0.04);
    c.roll = -c.steer * Math.min(1, as / 10) * (p.length < 5 ? 0.35 : 0.14) + 0.025 * wave;
    c.slip = 0; c.surface = "water";
    var ratio = clamp(as / p.topSpeed, 0, 1); c.gear = c.speed < -0.3 ? -1 : 1 + Math.floor(ratio * 3); c.rpm = clamp(0.2 + ratio * 0.75 + c.throttle * 0.08, 0.15, 1);
    if (c.damage >= 100 && !c.wrecked) { c.wrecked = true; ctx.events.push({ t: t, type: "wreck", car: c.id, x: c.x, z: c.z, water: true }); }
  }

  // ---- Bina çarpışması (havada): çatı yüksekliğinin altındaysa yan duvar ----
  function hitBuilding(W, x, z, y, r) { // r: kanat / rotor yarıçapı — gövdeyle birlikte uçlar da binaya giremez
    r = r || 0.8; var near = W.colGrid.query(x, z, r + 3);
    for (var i = 0; i < near.length; i++) { var c = near[i]; if (c.kind !== "building" || !c.h) continue; if (Math.abs(x - c.x) < c.hx + r && Math.abs(z - c.z) < c.hz + r && y < c.h - 0.4 && !(Math.abs(x - c.x) < c.hx && Math.abs(z - c.z) < c.hz && y >= c.h - 0.6)) return c; }
    return null;
  }
  function reach(c) { return c.p.kind === "heli" ? Math.max(1.5, (c.p.rotor || 10) * 0.42) : c.p.kind === "plane" ? Math.max(1.5, (c.p.span || 9) * 0.42) : 0.8; }
  function maxRoof(W, x, z, rad) { var m = 0; W.colGrid.query(x, z, rad).forEach(function (c) { if (c.kind === "building" && c.h && Math.abs(x - c.x) < c.hx + rad && Math.abs(z - c.z) < c.hz + rad) m = Math.max(m, c.h); }); return m; }

  // ---- Helikopter ----
  function stepHeli(W, c, input, dt, ctx) {
    var p = c.p, t = ctx.t || 0; c.y = c.y || 0; c.vy = c.vy || 0;
    var g0 = groundOf(W, c.x, c.z), wet = W.isWater(c.x, c.z);
    if (c.wrecked) { // düşer
      c.vy -= 9.8 * dt; c.y += c.vy * dt; c.speed *= Math.pow(0.4, dt); c.rotor = Math.max(0, (c.rotor || 0) - dt * 0.5);
      c.x += Math.cos(c.heading) * c.speed * dt; c.z += Math.sin(c.heading) * c.speed * dt; c.heading += dt * 2.5 * (c.rotor || 0);
      if (c.y <= g0 + (wet ? -3 : 0)) { c.y = g0 + (wet ? -3 : 0); c.vy = 0; c.speed = 0; }
      c.vx = Math.cos(c.heading) * c.speed; c.vz = Math.sin(c.heading) * c.speed; return;
    }
    if (input) { c.throttle = clamp(input.throttle || 0, 0, 1); c.brake = clamp(input.brake || 0, 0, 1); c.steer = clamp(input.steer || 0, -1, 1); c.up = (input.nitro ? 1 : 0) - (input.handbrake ? 1 : 0); }
    c.rotor = clamp((c.rotor || 0) + dt * (c.driven || c.ai ? 1.1 : -0.25), 0, 1);
    var lift = c.rotor >= 0.85, climbK = 1 - 0.4 * (c.damage || 0) / 100, wantVy = lift ? (c.up || 0) * p.climb * climbK : -2;
    if (lift && !c.up && c.y > g0 + 0.5) wantVy = 0; // havada asılı kal
    if (lift && !c.up && c.throttle > 0 && c.y < g0 + 4) wantVy = p.climb * 0.55 * climbK; // W: yerden kendiliğinden kalkar, 4 m'ye çıkar
    c.liftReady = lift;
    c.vy = lerp(c.vy, wantVy, 1 - Math.pow(0.02, dt));
    var air = c.y > g0 + 0.3, fwd = air ? (c.throttle - c.brake * 0.45) : 0, top = p.topSpeed * (1 - 0.25 * (c.damage || 0) / 100);
    var ds = fwd * top - c.speed; c.speed += clamp(ds, -p.accel * dt, p.accel * dt);
    if (!air) c.speed *= Math.pow(0.02, dt);
    c.heading += c.steer * p.turn * dt * (air ? 1 : 0.35 * c.rotor);
    var fx = Math.cos(c.heading), fz = Math.sin(c.heading), k = 1 - Math.pow(0.04, dt);
    c.vx = lerp(c.vx, fx * c.speed, k); c.vz = lerp(c.vz, fz * c.speed, k);
    var ox = c.x, oz = c.z; c.x += c.vx * dt; c.z += c.vz * dt;
    var hb = hitBuilding(W, c.x, c.z, c.y, reach(c));
    if (hb) { var mag = Math.hypot(c.vx, c.vz); c.x = ox; c.z = oz; c.speed *= -0.3; c.vx *= -0.3; c.vz *= -0.3; if (mag > 3) { c.damage = Math.min(100, (c.damage || 0) + 6 + mag * 0.9); ctx.events.push({ t: t, type: "wall", car: c.id, what: "building", mag: mag }); } }
    var g = groundOf(W, c.x, c.z), floor = g + (W.isWater(c.x, c.z) ? 0.35 : 0);
    c.y += c.vy * dt;
    if (c.y < floor) {
      if (c.vy < -8) { c.damage = Math.min(100, (c.damage || 0) + (-c.vy - 8) * 6); ctx.events.push({ t: t, type: "wall", car: c.id, what: "ground", mag: -c.vy }); }
      c.y = floor; c.vy = Math.max(0, c.vy);
      if (W.isWater(c.x, c.z)) { c.damage = Math.min(100, (c.damage || 0) + dt * 18); }
    }
    c.y = Math.min(c.y, 420);
    c.pitch = lerp(c.pitch || 0, (c.speed / p.topSpeed) * 0.28, 1 - Math.pow(0.05, dt));
    c.roll = lerp(c.roll || 0, c.steer * 0.3 * clamp(Math.abs(c.speed) / 12, 0.2, 1) * (air ? 1 : 0), 1 - Math.pow(0.05, dt));
    c.slip = 0; c.surface = "air"; c.gear = 1; c.rpm = clamp(0.3 + c.rotor * 0.4 + Math.abs(c.vy) / p.climb * 0.2 + Math.abs(c.speed) / p.topSpeed * 0.2, 0.15, 1);
    if (c.damage >= 100) { c.wrecked = true; ctx.events.push({ t: t, type: "wreck", car: c.id, x: c.x, z: c.z, y: c.y }); }
  }

  // ---- Uçak ----
  function stepPlane(W, c, input, dt, ctx) {
    var p = c.p, t = ctx.t || 0; c.y = c.y || 0; c.vy = c.vy || 0;
    var g0 = groundOf(W, c.x, c.z);
    if (c.wrecked) {
      c.vy -= 9.8 * dt; c.y += c.vy * dt; c.speed *= Math.pow(0.5, dt); c.x += Math.cos(c.heading) * c.speed * dt; c.z += Math.sin(c.heading) * c.speed * dt;
      var wf = W.isWater(c.x, c.z) ? -3 : g0; if (c.y <= wf) { c.y = wf; c.vy = 0; c.speed = 0; }
      c.vx = Math.cos(c.heading) * c.speed; c.vz = Math.sin(c.heading) * c.speed; return;
    }
    if (input) { c.throttle = clamp(input.throttle || 0, 0, 1); c.brake = clamp(input.brake || 0, 0, 1); c.steer = clamp(input.steer || 0, -1, 1); c.up = (input.nitro ? 1 : 0) - (input.handbrake ? 1 : 0); }
    var air = c.y > g0 + 0.3, dmg = (c.damage || 0) / 100, top = p.topSpeed * (1 - 0.3 * dmg);
    c.prop = (c.prop || 0) + dt * (c.throttle ? 40 : 12);
    if (!air) { // taksi / kalkış koşusu
      var acc = c.throttle * p.accel * (1 - Math.pow(Math.max(0, c.speed) / top, 2)) - c.brake * (c.speed > 0.5 ? 6 : 1.5) - c.speed * 0.02 - Math.sign(c.speed) * 0.2;
      c.speed = clamp(c.speed + acc * dt, -3, top); if (!c.throttle && Math.abs(c.speed) < 0.3) c.speed = 0;
      c.heading += c.steer * p.turn * 1.4 * clamp(Math.abs(c.speed) / 6, 0, 1) * (1 - clamp((c.speed - 15) / 40, 0, 0.8)) * dt * Math.sign(c.speed || 1);
      c.roll = lerp(c.roll || 0, 0, 1 - Math.pow(0.01, dt));
      if ((c.up > 0 || c.throttle > 0) && c.up >= 0 && c.speed >= p.vRot) { c.vy = 3 + p.climb * 0.3; c.y = g0 + 0.4; c.climbOut = 3; ctx.events.push({ t: t, type: "takeoff", car: c.id }); } // hız yeterince yüksekse W ile de kalkar
      else { c.vy = 0; c.y = g0; }
      c.pitch = lerp(c.pitch || 0, c.up > 0 && c.speed > p.vRot * 0.8 ? -0.12 : 0, 1 - Math.pow(0.05, dt));
    } else {
      var target = c.throttle ? top : c.brake ? p.stall * 0.9 : top * 0.62;
      c.speed += clamp(target - c.speed, -p.accel * 0.6 * dt, p.accel * dt);
      c.speed -= Math.max(0, c.vy) * 0.12 * dt;
      var stall = c.speed < p.stall, wantVy = stall ? -9 : (c.up || 0) * p.climb * clamp(c.speed / (p.stall * 1.3), 0, 1);
      if (c.climbOut > 0) { c.climbOut -= dt; if (!c.up && !stall) wantVy = p.climb * 0.55; } // kalkıştan sonra kısa otomatik tırmanış
      c.vy = lerp(c.vy, wantVy, 1 - Math.pow(0.08, dt));
      c.roll = lerp(c.roll || 0, c.steer * 0.75, 1 - Math.pow(0.03, dt));
      c.heading += (c.roll || 0) * p.turn * clamp(c.speed / 30, 0.5, 1.4) * dt;
      c.pitch = Math.atan2(-c.vy, Math.max(5, c.speed));
      var gNow = groundOf(W, c.x, c.z);
      if (c.y - gNow < 5 && c.vy < -3.5 && Math.abs(c.roll || 0) < 0.4) c.vy = lerp(c.vy, -3.5, 1 - Math.pow(0.02, dt)); // yer etkisi: yumuşak iniş yardımı
      c.y += c.vy * dt; c.y = Math.min(c.y, 600);
    }
    var fx = Math.cos(c.heading), fz = Math.sin(c.heading); c.vx = fx * c.speed; c.vz = fz * c.speed;
    var ox = c.x, oz = c.z; c.x += c.vx * dt; c.z += c.vz * dt;
    if (air) {
      var hb = hitBuilding(W, c.x, c.z, c.y, reach(c));
      var g = groundOf(W, c.x, c.z), wet = W.isWater(c.x, c.z);
      if (hb) crash(c, ctx, t, "building");
      else if (c.y <= g + 0.3) { // iniş
        var hard = c.vy < -8 || Math.abs(c.roll || 0) > 0.5 || g > 0.5 || wet || c.speed > p.vRot * 1.8;
        if (hard) crash(c, ctx, t, wet ? "water" : "ground");
        else { c.y = g; c.vy = 0; c.roll = 0; ctx.events.push({ t: t, type: "landed", car: c.id, x: c.x, z: c.z }); }
      }
    } else if (hitBuilding(W, c.x, c.z, c.y + 0.5)) { c.x = ox; c.z = oz; var m2 = Math.abs(c.speed); c.speed *= -0.2; if (m2 > 4) { c.damage = Math.min(100, (c.damage || 0) + m2); ctx.events.push({ t: t, type: "wall", car: c.id, what: "building", mag: m2 }); } }
    c.slip = 0; c.surface = air ? "air" : "road"; c.gear = 1; c.rpm = clamp(0.25 + c.throttle * 0.55 + c.speed / top * 0.2, 0.15, 1);
    if (c.damage >= 100 && !c.wrecked) { c.wrecked = true; ctx.events.push({ t: t, type: "wreck", car: c.id, x: c.x, z: c.z, y: c.y }); }
  }
  function crash(c, ctx, t, what) { var mag = Math.hypot(c.speed, c.vy); c.damage = 100; c.wrecked = true; ctx.events.push({ t: t, type: "wall", car: c.id, what: what, mag: mag }); ctx.events.push({ t: t, type: "wreck", car: c.id, x: c.x, z: c.z, y: c.y, water: what === "water" }); }

  function step(W, c, input, dt, ctx) {
    var k = c.p.kind;
    if (k === "boat") stepBoat(W, c, input, dt, ctx);
    else if (k === "heli") stepHeli(W, c, input, dt, ctx);
    else if (k === "plane") stepPlane(W, c, input, dt, ctx);
  }

  // ---- Polis yapay zekâsı (hava ve deniz) ----
  function heliInput(c, tx, tz, ty, hold) {
    var dx = tx - c.x, dz = tz - c.z, d = Math.hypot(dx, dz), want = Math.atan2(dz, dx), a = angDiff(c.heading, want);
    var inp = { steer: clamp(a * 1.6, -1, 1), throttle: d > (hold || 18) && Math.abs(a) < 1.1 ? clamp(d / 60, 0.25, 1) : 0, brake: d < (hold || 18) * 0.6 && c.speed > 4 ? 1 : 0, nitro: c.y < ty - 2, handbrake: c.y > ty + 3 };
    return inp;
  }
  function boatInput(c, tx, tz, ai) {
    var dx = tx - c.x, dz = tz - c.z, d = Math.hypot(dx, dz), a = angDiff(c.heading, Math.atan2(dz, dx));
    var inp = { steer: clamp(a * 1.8, -1, 1), throttle: Math.abs(a) < 1.4 && d > 8 ? 1 : 0.3, brake: d < 10 ? 0.6 : 0 };
    if (Math.abs(c.speed) < 1.2 && inp.throttle) ai.stuck = (ai.stuck || 0) + 1 / 60; else ai.stuck = 0;
    if (ai.revT > 0) { ai.revT -= 1 / 60; return { throttle: 0, brake: 1, steer: -inp.steer }; }
    if (ai.stuck > 1.2) { ai.stuck = 0; ai.revT = 1.2; }
    return inp;
  }

  return { maxRoof: maxRoof, reach: reach, TYPES: TYPES, params: params, model: model, isAir: isAir, isBoat: isBoat, airborne: airborne, step: step, stepBoat: stepBoat, stepHeli: stepHeli, stepPlane: stepPlane, heliInput: heliInput, boatInput: boatInput, hitBuilding: hitBuilding };
});
