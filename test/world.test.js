// Açık dünya (Vault Şehri) mantık testleri: harita, rota, sürüş fiziği, çarpışma, trafik, polis, yarış, görev.
const assert = require("assert");
const path = require("path");
const VV = require(path.join(__dirname, "..", "js", "engine.js"));
const R = require(path.join(__dirname, "..", "js", "race.js"));
const Wd = require(path.join(__dirname, "..", "js", "world.js"));
const Careers = require(path.join(__dirname, "..", "js", "careers.js"));
const cars = require(path.join(__dirname, "..", "data", "cars.json")), parts = require(path.join(__dirname, "..", "data", "parts.json")), cols = require(path.join(__dirname, "..", "data", "collections.json")), tracks = require(path.join(__dirname, "..", "data", "tracks.json"));
const E = VV.createEngine(cars, parts, cols); Careers.attach(E, { race: R, tracks: tracks });
const results = [];
function test(name, fn) { try { fn(); results.push(["PASS", name]); } catch (e) { results.push(["FAIL", name + " — " + (e && e.message)]); } }
const full = { engine: 100, body: 100, interior: 100, paint: 100 };
const P = (m) => R.carParams(E.effectiveStats({ modelId: m.id, installedParts: [], condition: full }), m, null);
const sedan = cars.find(m => m.body === "sedan" && m.rarity <= 2), sport = cars.find(m => m.body === "coupe" && m.rarity <= 3), truck = cars.find(m => m.body === "pickup");
const pool = cars.filter(m => !m.restorationOf && m.rarity <= 2 && ["sedan", "hatch", "suv", "wagon", "van"].indexOf(m.body) >= 0).slice(0, 12).map(m => ({ model: m, params: P(m) }));
const W = Wd.buildCity();
function run(S, seconds, inputFn) { const evs = []; for (let i = 0; i < seconds * 60; i++) { const e = Wd.stepSession(W, S, inputFn ? inputFn(S, i) : {}, 1 / 60, pool); evs.push.apply(evs, e); } return evs; }

test("harita: deterministik, yol ağı bağlı, mekânlar bina dışında ve kaldırımda, araç çıkış noktaları boş", () => {
  const W2 = Wd.buildCity(); assert.strictEqual(W2.buildings.length, W.buildings.length); assert.deepStrictEqual(W2.buildings.slice(0, 20).map(b => [b.x, b.z, b.h]), W.buildings.slice(0, 20).map(b => [b.x, b.z, b.h]));
  const seen = new Set([0]), st = [0]; while (st.length) { const u = st.pop(); W.nodes[u].edges.forEach(id => { const e = W.edges[id], v = e.a === u ? e.b : e.a; if (!seen.has(v)) { seen.add(v); st.push(v); } }); }
  assert.strictEqual(seen.size, W.nodes.length, "tüm kavşaklar birbirine bağlı");
  assert.ok(W.buildings.length > 200 && W.props.filter(p => p.type === "lamp").length > 150 && W.places.length >= 16 && W.races.length === 5);
  ["garaj", "kiralama", "yikama", "sofor", "galeri", "ekspertiz", "muze", "tamir", "boya", "tuning", "cekici", "circuit"].forEach(id => {
    const p = W.places.find(q => q.id === id); assert.ok(p, id);
    assert.ok(!W.colliders.some(c => !c.breakable && Math.abs(c.x - p.x) < c.hx && Math.abs(c.z - p.z) < c.hz), id + " kapısı bina içinde");
    if (p.spawn) assert.ok(!W.colliders.some(c => Math.abs(c.x - p.spawn.x) < c.hx + 2.4 && Math.abs(c.z - p.spawn.z) < c.hz + 1.2), id + " çıkış noktası dolu");
  });
  // binalar yolların üstünde değil
  W.buildings.forEach(b => { const ne = Wd.nearestEdge(W, b.x, b.z); assert.ok(ne.d > Math.min(b.w, b.d) / 2, "bina yolda: " + b.id); });
});
test("GPS rotası: uzak iki nokta arasında yol üzerinden, düz çizgiden uzun ama makul", () => {
  const g = W.places.find(p => p.id === "garaj"), c = W.places.find(p => p.id === "cekici"), y = W.places.find(p => p.id === "yikama");
  const r1 = Wd.route(W, g.x, g.z, y.x, y.z), straight = Math.hypot(y.x - g.x, y.z - g.z);
  assert.ok(r1.len >= straight * 0.99 && r1.len < straight * 1.8, r1.len + " vs " + straight);
  for (let i = 1; i < r1.pts.length - 2; i++) { const p = r1.pts[i]; assert.ok(Wd.nearestEdge(W, p.x, p.z).d < 1.5, "rota noktası yolda"); }
  const r2 = Wd.route(W, c.x, c.z, -420, -96); assert.ok(r2.pts.length > 3 && r2.len > 400);
  W.races.forEach(d => { assert.ok(d.path.pts.length > 20, d.id); d.path.pts.forEach((p, k) => { if (k % 8 === 0) assert.ok(Wd.nearestEdge(W, p.x, p.z).d < 2, d.id + " yarış yolu yolda değil"); }); });
});
test("sürüş fiziği: bulvarda hızlanır, frenle durur, geri vites yalnızca oyuncuda; çimde yavaşlar", () => {
  const S = Wd.createSession(W, { traffic: 0, peds: 0 });
  const v = Wd.addVehicle(S, P(sport), 0, 250, -Math.PI / 2, { enterable: true }); Wd.enterVehicle(S, v);
  run(S, 6, () => ({ drive: { throttle: 1 } })); const top = v.speed; assert.ok(top > 20, "hızlanma: " + top);
  run(S, 5, () => ({ drive: { brake: 1 } })); assert.ok(Math.abs(v.speed) < 0.5, "durma: " + v.speed);
  run(S, 2, () => ({ drive: { brake: 1, allowReverse: true } })); assert.ok(v.speed < -2, "geri vites");
  const tr = Wd.addVehicle(S, P(sedan), -60, 250, 0, {}); run(S, 2, () => ({})); assert.ok(Math.abs(tr.speed) < 0.2, "park etmiş araç kendi kendine geri kaymaz");
  const S2 = Wd.createSession(W, { traffic: 0, peds: 0 }); const g = Wd.addVehicle(S2, P(sport), -420, -150, 0, {}); Wd.enterVehicle(S2, g); // stadyum değil: batı çimenliği
  g.x = -480; g.z = -330; g.heading = 0; run(S2, 6, () => ({ drive: { throttle: 1 } }));
  assert.ok(["grass", "sand"].indexOf(g.surface) >= 0 || g.speed < top, "yol dışı: " + g.surface + " " + g.speed);
});
test("bina çarpışması: araç duvardan geçmez, hasar alır, sıkışmaz ve geri çıkabilir", () => {
  const S = Wd.createSession(W, { traffic: 0, peds: 0 }), b = W.buildings.find(q => q.kind === "tower");
  const v = Wd.addVehicle(S, P(sport), b.x - b.w / 2 - 30, b.z, 0, {}); Wd.enterVehicle(S, v);
  let maxIn = 0, wallEv = 0;
  for (let i = 0; i < 60 * 5; i++) { const ev = Wd.stepSession(W, S, { drive: { throttle: 1 } }, 1 / 60, pool); wallEv += ev.filter(e => e.type === "wall").length; const pen = (v.x + v.p.length / 2) - (b.x - b.w / 2); maxIn = Math.max(maxIn, pen); }
  assert.ok(maxIn < 0.8, "duvara girme: " + maxIn); assert.ok(wallEv >= 1 && v.damage > 5, "duvar olayı ve hasar " + v.damage);
  run(S, 3, () => ({ drive: { brake: 1, allowReverse: true } })); assert.ok(v.x < b.x - b.w / 2 - v.p.length / 2 - 2, "geri çıkabildi");
});
test("kırılabilir lamba: çarpınca devrilir, araç durmaz", () => {
  const S = Wd.createSession(W, { traffic: 0, peds: 0 }), lamp = W.colliders.find(c => c.kind === "lamp" && !c.broken);
  const v = Wd.addVehicle(S, P(sport), lamp.x - 25, lamp.z, 0, {}); Wd.enterVehicle(S, v); v.speed = 18; v.vx = 18;
  const ev = run(S, 3, () => ({ drive: { throttle: 0.6 } }));
  assert.ok(lamp.broken && ev.some(e => e.type === "prop"), "lamba devrildi"); lamp.broken = false;
});
test("trafik: 60 sn simülasyonda araçlar şeritlerinde ilerler, iç içe kalmaz, oyuncuya çarpmadan durur", () => {
  const S = Wd.createSession(W, { traffic: 22, peds: 20 });
  S.player.x = 0; S.player.z = 70; // bulvar kenarı
  const moved = {}; const start = {};
  let overlaps = 0;
  for (let i = 0; i < 60 * 60; i++) {
    Wd.stepSession(W, S, {}, 1 / 60, pool);
    if (i === 60 * 5) S.vehicles.forEach(v => { start[v.id] = [v.x, v.z]; });
    if (i % 30 === 0) for (let a = 0; a < S.vehicles.length; a++) for (let b = a + 1; b < S.vehicles.length; b++) { const h = R.obbHit(S.vehicles[a], S.vehicles[b]); if (h && h.overlap > 0.6) overlaps++; }
  }
  const tr = S.vehicles.filter(v => v.ai && v.ai.type === "traffic");
  assert.ok(tr.length >= 12, "trafik nüfusu: " + tr.length);
  const movers = tr.filter(v => start[v.id] && Math.hypot(v.x - start[v.id][0], v.z - start[v.id][1]) > 40).length;
  assert.ok(movers >= tr.filter(v => start[v.id]).length * 0.5, "çoğu araç ilerledi: " + movers);
  assert.ok(overlaps < 12, "iç içe geçme: " + overlaps);
  assert.ok(tr.every(v => Wd.nearestEdge(W, v.x, v.z).d < 12), "trafik yolda kalır");
  assert.ok(S.peds.length >= 10, "yayalar: " + S.peds.length);
});
test("polis: trafiğe sert çarpınca aranma yıldızı, polis kovalar; durunca yakalanırsın (ceza), uzaklaşınca kurtulursun", () => {
  const S = Wd.createSession(W, { traffic: 0, peds: 0 }); S.policeModel = pool[0];
  const v = Wd.addVehicle(S, P(sport), 0, 200, -Math.PI / 2, {}); Wd.enterVehicle(S, v);
  Wd.addHeat(S, 3, v.x, v.z); assert.strictEqual(S.wanted.stars, 0, "tanık yokken yıldız yok");
  Wd.addHeat(S, 4, v.x, v.z); assert.ok(S.wanted.stars >= 1, "ısı yüksek: ihbar");
  let busted = null; for (let i = 0; i < 60 * 40 && !busted; i++) { const ev = Wd.stepSession(W, S, { drive: { brake: 1 } }, 1 / 60, pool); busted = ev.find(e => e.type === "busted"); }
  assert.ok(busted && busted.fine > 0 && S.wanted.stars === 0, "yakalandı: " + JSON.stringify(busted));
  // kaçış
  const S2 = Wd.createSession(W, { traffic: 0, peds: 0 }); S2.policeModel = pool[0];
  const v2 = Wd.addVehicle(S2, P(sport), 0, 200, -Math.PI / 2, {}); Wd.enterVehicle(S2, v2); Wd.addHeat(S2, 7, v2.x, v2.z);
  let esc = null; for (let i = 0; i < 60 * 40 && !esc; i++) { const ev = Wd.stepSession(W, S2, { drive: { brake: 1 } }, 1 / 60, pool); S2.vehicles.forEach(q => { if (q.police) { q.x = 700; q.z = 700; } }); esc = ev.find(e => e.type === "escaped"); }
  assert.ok(esc && S2.wanted.stars === 0, "polisten kurtuldu");
  // trafiğe çarpma ısısı
  const S3 = Wd.createSession(W, { traffic: 0, peds: 0 }); const v3 = Wd.addVehicle(S3, P(sport), 0, 200, -Math.PI / 2, {}); Wd.enterVehicle(S3, v3);
  const t3 = Wd.addVehicle(S3, P(sedan), 0, 170, -Math.PI / 2, { ai: { type: "traffic", e: Wd.nearestEdge(W, 0, 170).edge, dir: 1 }, driven: true });
  v3.speed = 25; v3.vz = -25; run(S3, 2, () => ({ drive: { throttle: 1 } }));
  assert.ok(S3.wanted.heat > 1, "çarpışma ısısı: " + S3.wanted.heat);
});
test("hız kamerası: limiti çok aşınca ceza olayı", () => {
  const S = Wd.createSession(W, { traffic: 0, peds: 0 }), cam = W.cams[2];
  const v = Wd.addVehicle(S, P(sport), 0, cam.z + 60, -Math.PI / 2, {}); Wd.enterVehicle(S, v); v.speed = 30; v.vz = -30; v.p.topSpeed = 60;
  const ev = run(S, 4, () => ({ drive: { throttle: 1 } })); const sc = ev.find(e => e.type === "speedcam");
  assert.ok(sc && sc.fine > 250 && sc.speed > sc.limit, JSON.stringify(sc));
});
test("sokak yarışı: rakipler yolu takip eder ve bitirir; oyuncu kontrol noktalarıyla bitirir; ödül ve rekor yazılır", () => {
  const S = Wd.createSession(W, { traffic: 0, peds: 0 }), def = W.races.find(r => r.id === "liman");
  const v = Wd.addVehicle(S, P(sport), 0, 0, 0, {}); Wd.enterVehicle(S, v);
  const opp = pool.slice(0, 3).map((o, i) => ({ model: o.model, params: o.params, name: "Rakip " + i, aggr: 0.85 }));
  assert.ok(Wd.startStreetRace(W, S, def, opp).ok);
  // oyuncuyu da yapay zekâ gibi sür (yol takipçisi)
  const ghost = { ai: { pi: 0 } };
  let fin = null;
  for (let i = 0; i < 60 * 150 && !fin; i++) {
    let inp = { brake: 1 };
    if (S.race && S.race.started) { ghost.x = v.x; ghost.z = v.z; ghost.heading = v.heading; ghost.speed = v.speed; ghost.p = v.p; inp = pursuePath(v, S.race.path, ghost.ai); }
    const ev = Wd.stepSession(W, S, { drive: inp }, 1 / 60, pool); fin = ev.find(e => e.type === "raceFinish");
  }
  assert.ok(fin && fin.place >= 1 && fin.place <= 4 && fin.time > 20, "yarış bitti: " + JSON.stringify(fin && { p: fin.place, t: fin.time }));
  assert.ok(fin.results.filter(r => !r.me && r.prog > 0.6).length >= 2, "rakipler yolu takip etti: " + JSON.stringify(fin.results));
  const st = E.newGame(); const m = sport, inst = E.buy(st, { id: "x", channel: "galeri", model: m, inst: { condition: full, mileageKm: 0 }, price: 1 }).inst;
  const b0 = st.balance, rew = Wd.applyStreetRace(st, E, def, { place: 1, time: fin.time, damage: 20 }, inst.vin);
  assert.ok(rew.money === def.prize && st.balance === b0 + def.prize && st.streetRaces.liman.best === fin.time && inst.condition.body < 100);
  function pursuePath(c, path, ai) { const pts = path.pts, n = pts.length; let best = ai.pi, bd = 1e12; for (let k = -4; k < 40; k++) { const idx = Math.min(n - 1, Math.max(0, ai.pi + k)), p = pts[idx], d = (p.x - c.x) ** 2 + (p.z - c.z) ** 2; if (d < bd) { bd = d; best = idx; } } ai.pi = best; const t = pts[Math.min(n - 1, best + Math.round((6 + c.speed * 0.5) / path.step))]; const want = Math.atan2(t.z - c.z, t.x - c.x); let d = want - c.heading; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; let mc = 0; for (let j = 2; j < 40; j += 2) mc = Math.max(mc, Math.abs(pts[Math.min(n - 1, best + j)].curv)); const corner = Math.sqrt(c.p.grip * 9.8 * 2.2 / Math.max(0.003, mc)) * 0.85; return { steer: Math.max(-1, Math.min(1, d * 2.2 / (1 + c.speed * 0.06))), throttle: c.speed < corner ? 1 : 0, brake: c.speed > corner + 2 ? 0.6 : 0 }; }
});
test("çekici görevi: arızalı araç yanında durunca yüklenir (araç ağırlaşır), depoda durunca görev biter", () => {
  const S = Wd.createSession(W, { traffic: 0, peds: 0 }), depot = W.places.find(p => p.id === "cekici");
  const v = Wd.addVehicle(S, P(truck), depot.spawn.x, depot.spawn.z, 0, {}); Wd.enterVehicle(S, v);
  const M = Wd.makeMission(W, S, "cekici", { brokenModel: pool[1] });
  assert.ok(M.stages.length === 2 && M.targetTime > 20 && S.vehicles.some(q => q.broken));
  const st = M.stages[0]; v.x = st.x - Math.cos(st.h) * 8; v.z = st.z - Math.sin(st.h) * 8; v.heading = st.h; v.speed = 0; v.vx = v.vz = 0;
  let ev = run(S, 2, () => ({ drive: { brake: 1 } }));
  assert.ok(ev.some(e => e.type === "missionStage") && v.p.accel < v.baseP.accel, "yüklendi ve ağırlaştı");
  const br = S.vehicles.find(q => q.broken); assert.ok(br.towedBy === v.id);
  run(S, 1, () => ({ drive: { throttle: 1 } })); assert.ok(Math.hypot(br.x - v.x, br.z - v.z) < v.p.length + 3, "çekilen araç arkada");
  v.x = depot.spawn.x; v.z = depot.spawn.z; v.speed = 0; v.vx = v.vz = 0;
  ev = run(S, 2, () => ({ drive: { brake: 1 } }));
  const done = ev.find(e => e.type === "missionDone");
  assert.ok(done && done.kind === "cekici" && done.time > 0 && !S.mission && v.p.accel === v.baseP.accel && !S.vehicles.some(q => q.broken));
});
test("yaya ve oyuncu: yürürken binalardan geçilmez; araca binip inilir; yaya araç yaklaşınca kaçar", () => {
  const S = Wd.createSession(W, { traffic: 0, peds: 0 }), b = W.buildings.find(q => q.kind === "tower");
  S.player.x = b.x - b.w / 2 - 3; S.player.z = b.z; S.player.yaw = 0;
  run(S, 3, () => ({ fwd: 1 })); assert.ok(S.player.x < b.x - b.w / 2, "duvarda durdu");
  const v = Wd.addVehicle(S, P(sedan), S.player.x - 3, S.player.z, 0, { enterable: true });
  Wd.stepSession(W, S, { useCar: true }, 1 / 60, pool); assert.strictEqual(S.player.mode, "car");
  Wd.stepSession(W, S, { useCar: true }, 1 / 60, pool); assert.strictEqual(S.player.mode, "foot"); assert.ok(Math.hypot(S.player.x - v.x, S.player.z - v.z) < 3.5);
  const S2 = Wd.createSession(W, { traffic: 0, peds: 30 }); S2.player.x = 0; S2.player.z = 70; run(S2, 1);
  const p = S2.peds[0], car = Wd.addVehicle(S2, P(sedan), p.x - Math.cos(p.h) * 0 - 10, p.z, 0, {}); Wd.enterVehicle(S2, car); car.speed = 10; car.vx = 10; car.heading = 0; car.z = p.z;
  run(S2, 0.5, () => ({ drive: { throttle: 0.3 } })); assert.ok(p.dodgeT > 0 || p.stumbleT > 0 || Math.abs(p.z - car.z) > 1, "yaya tepki verdi");
});

test("trafik ışıkları: merkezde ışıklı kavşaklar var; kırmızıda trafik aracı dur çizgisinde bekler, yeşilde geçer", () => {
  assert(W.signals.length >= 9, "ışık sayısı " + W.signals.length);
  const N = W.nodes[W.signals[0]];
  const e = N.edges.map(id => W.edges[id]).find(ed => { const o = W.nodes[ed.a === N.id ? ed.b : ed.a]; return Math.abs(o.z - N.z) < 1 && ed.traffic; });
  const dir = e.b === N.id ? 1 : -1, L = Wd.laneOf(W, e, dir);
  const S = Wd.createSession(W, { traffic: 0, peds: 0, x: N.x + 40, z: N.z + 60 });
  S.t = ((12 - N.signal.off) % 24 + 24) % 24 + 0.5; // doğu-batı kırmızı başladı
  const sx = L.bx - L.dx * 60, sz = L.bz - L.dz * 60;
  const v = Wd.addVehicle(S, pool[0].params, sx, sz, Math.atan2(L.dz, L.dx), { model: pool[0].model, ai: { type: "traffic", e: e, dir: dir, speedMul: 1 }, driven: true });
  v.speed = 9; v.vx = L.dx * 9; v.vz = L.dz * 9;
  for (let i = 0; i < 60 * 7; i++) Wd.stepSession(W, S, {}, 1 / 60, []);
  const rem = Math.hypot(N.x - v.x, N.z - v.z);
  assert.strictEqual(Wd.signalState(N, S.t).ew, "r");
  assert(Math.abs(v.speed) < 0.6 && rem > 7 && rem < 22, "kırmızıda durmadı: hız " + v.speed.toFixed(2) + " mesafe " + rem.toFixed(1));
  for (let i = 0; i < 60 * 12; i++) Wd.stepSession(W, S, {}, 1 / 60, []);
  const moved = Math.hypot(v.x - N.x, v.z - N.z) > 15 || v.ai.e !== e;
  assert(moved, "yeşilde geçmedi");
});

console.log(results.map(r => r[0].padEnd(5) + " " + r[1]).join("\n"));
const fails = results.filter(r => r[0] === "FAIL").length;
console.log("\n" + (results.length - fails) + " geçti, " + fails + " başarısız");
process.exit(fails ? 1 : 0);
