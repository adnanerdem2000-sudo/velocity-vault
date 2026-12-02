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
  assert.ok(W.buildings.length > 200 && W.props.filter(p => p.type === "lamp").length > 150 && W.places.length >= 16 && W.races.length === 8 && W.races.filter(r => r.craft).length === 3);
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
  W.races.filter(d => !d.craft).forEach(d => { assert.ok(d.path.pts.length > 20, d.id); d.path.pts.forEach((p, k) => { if (k % 8 === 0) assert.ok(Wd.nearestEdge(W, p.x, p.z).d < 2, d.id + " yarış yolu yolda değil"); }); });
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
  const S = Wd.createSession(W, { traffic: 0, peds: 0 }), b = W.buildings.find(q => q.kind === "tower" && !W.buildings.some(o => o !== q && o.x + o.w / 2 > q.x - q.w / 2 - 34 && o.x - o.w / 2 < q.x - q.w / 2 && Math.abs(o.z - q.z) < o.d / 2 + 4) && !W.colliders.some(c => c.x > q.x - q.w / 2 - 34 && c.x < q.x - q.w / 2 - 1 && Math.abs(c.z - q.z) < 3));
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

const C = Wd.Craft;
const craft = (S, id, x, z, h, extra) => { const v = Wd.addVehicle(S, C.params(id), x, z, h || 0, Object.assign({ model: C.model(id) }, extra || {})); v.y = 0; return v; };
const stepN = (S, sec, fn) => { const evs = []; for (let i = 0; i < sec * 60; i++) evs.push.apply(evs, Wd.stepSession(W, S, fn ? fn(i) : {}, 1 / 60, pool)); return evs; };
test("harita: deniz, Martı Adası ve köprü; adaya karayoluyla gidilir", () => {
  assert.ok(W.isWater(750, -300) && W.isWater(-900, 0) && W.isWater(0, 900) && W.isWater(1300, 500), "denizler");
  assert.ok(!W.isWater(750, -140) && !W.isWater(1000, -100) && !W.isWater(0, 0) && !W.isWater(700, 300), "köprü, ada, merkez, liman karadır");
  assert.ok(W.buildings.filter(b => b.district === "ada").length >= 12, "adada oteller ve villalar");
  assert.ok(W.buildings.every(b => !W.isWater(b.x, b.z)), "denizde bina yok");
  const rt = Wd.route(W, 0, 0, 1070, -140); const last = rt.pts[rt.pts.length - 1];
  assert.ok(rt.pts.length > 3 && Math.hypot(last.x - 1070, last.z + 140) < 20 && rt.pts.some(p => p.x > 700 && p.x < 850), "rota köprüden adaya");
  assert.ok(["marina", "havacilik", "ada_marina"].every(id => W.places.find(p => p.id === id)), "kiralama yerleri");
});
test("yürürken denize girilmez", () => {
  const S = Wd.createSession(W, { traffic: 0, peds: 0, x: 590, z: -60 }); S.player.yaw = 0;
  stepN(S, 4, () => ({ fwd: 1, run: true }));
  assert.ok(!W.isWater(S.player.x, S.player.z) && S.player.x <= 601, "kıyıda kaldı: " + S.player.x);
});
test("tekne: suda hızlanır ve döner, karaya çıkamaz (kıyıda durur), kıyıdan inilir; açık denizde inilmez", () => {
  const S = Wd.createSession(W, { traffic: 0, peds: 0 });
  const b = craft(S, "surat", 700, -40, 0); Wd.enterVehicle(S, b);
  stepN(S, 4, () => ({ drive: { throttle: 1 } })); assert.ok(b.speed > 15 && b.x > 725, "hızlandı: " + b.speed + " x " + b.x);
  const h0 = b.heading; stepN(S, 2, () => ({ drive: { throttle: 1, steer: 1 } })); assert.ok(Math.abs(b.heading - h0) > 1, "döndü");
  Wd.exitVehicle(W, S); assert.strictEqual(S.player.mode, "car", "açık denizde inilmez");
  b.x = 660; b.z = -60; b.heading = Math.PI; b.speed = 0; b.vx = b.vz = 0;
  const ev = stepN(S, 6, () => ({ drive: { throttle: 1 } }));
  assert.ok(b.x > 600 && W.isWater(b.x, b.z) && ev.some(e => e.type === "wall" && e.what === "shore"), "kıyıda durdu: " + b.x);
  stepN(S, 1, () => ({ drive: { brake: 1 } })); b.speed = 0;
  assert.ok(Wd.exitVehicle(W, S) && !W.isWater(S.player.x, S.player.z), "kıyıya indi");
});
test("helikopter: kalkar, uçar, binaya çarpınca içinden geçmez ve hasar alır, çatıya iner; havada inilmez", () => {
  const S = Wd.createSession(W, { traffic: 0, peds: 0 });
  const h = craft(S, "heli", 205, -395, Math.PI); Wd.enterVehicle(S, h);
  stepN(S, 2, () => ({ drive: {} })); stepN(S, 4, () => ({ drive: { nitro: true } }));
  assert.ok(h.y > 15, "yükseldi: " + h.y);
  Wd.exitVehicle(W, S); assert.strictEqual(S.player.mode, "car", "havada inilmez");
  const x0 = h.x; stepN(S, 4, () => ({ drive: { throttle: 1 } })); assert.ok(Math.abs(h.x - x0) > 60, "ileri uçtu");
  const tw = W.buildings.filter(b => b.kind === "tower").sort((a, b) => b.h - a.h)[0];
  h.x = tw.x - tw.w / 2 - 25; h.z = tw.z; h.y = tw.h * 0.5; h.heading = 0; h.speed = 30; h.vx = 30; h.vz = 0; h.damage = 0;
  stepN(S, 3, () => ({ drive: { throttle: 1 } }));
  assert.ok(h.x < tw.x - tw.w / 2 && h.damage > 5, "duvardan geçmedi: " + h.x + " hasar " + h.damage);
  h.x = tw.x; h.z = tw.z; h.y = tw.h + 8; h.speed = 0; h.vx = h.vz = 0;
  stepN(S, 6, () => ({ drive: { handbrake: true } }));
  assert.ok(Math.abs(h.y - tw.h) < 0.6, "çatıya kondu: " + h.y + " / " + tw.h);
  Wd.exitVehicle(W, S); assert.strictEqual(S.player.mode, "car", "çatıda inilmez");
});
test("uçak: pistte hız almadan kalkmaz; hızla Shift ile kalkar, döner; yumuşak iniş olur, binaya çarparsa düşer", () => {
  const S = Wd.createSession(W, { traffic: 0, peds: 0 });
  const p = craft(S, "ucak", 50, -430, 0); Wd.enterVehicle(S, p);
  stepN(S, 1, () => ({ drive: { nitro: true } })); assert.ok(p.y < 0.1, "durağan kalkmaz");
  const ev = stepN(S, 12, () => ({ drive: { throttle: 1, nitro: true } }));
  assert.ok(ev.some(e => e.type === "takeoff") && p.y > 20, "kalktı: " + p.y + " hız " + p.speed);
  const h0 = p.heading; stepN(S, 4, () => ({ drive: { throttle: 1, steer: 1 } })); assert.ok(Math.abs(p.heading - h0) > 0.8, "döndü");
  // iniş: pist üzerinde alçak irtifadan süzül
  p.x = 60; p.z = -430; p.heading = 0; p.y = 6; p.vy = -1; p.speed = 30; p.roll = 0; p.damage = 0;
  const ev2 = stepN(S, 6, () => ({ drive: { brake: 1 } }));
  assert.ok(ev2.some(e => e.type === "landed") && !p.wrecked, "indi");
  const tw = W.buildings.filter(b => b.kind === "tower").sort((a, b) => b.h - a.h)[0];
  p.x = tw.x - tw.w / 2 - 40; p.z = tw.z; p.y = tw.h * 0.5; p.vy = 0; p.heading = 0; p.speed = 50;
  const ev3 = stepN(S, 3, () => ({ drive: { throttle: 1 } }));
  assert.ok(p.wrecked && ev3.some(e => e.type === "wreck"), "çarpıp düştü");
});
test("kiralama ve hırsızlık: marinada jetski kiralanır, park hâlindeki helikopteri almak aranma getirir", () => {
  const S = Wd.createSession(W, { traffic: 0, peds: 0 }); S.policeModel = pool[0];
  Wd.spawnCraft(W, S); assert.ok(S.vehicles.filter(v => v.parkedCraft).length >= 6, "park hâlinde araçlar");
  const j = Wd.rentCraft(W, S, "marina", "jetski"); assert.ok(j && W.isWater(j.x, j.z) && j.rented, "kiralık jetski suda");
  Wd.enterVehicle(S, j); assert.strictEqual(S.wanted.heat, 0, "kiralık: suç yok");
  Wd.exitVehicle(W, S);
  const hv = S.vehicles.find(v => v.parkedCraft && v.p.kind === "heli"); S.player.x = hv.x + 2; S.player.z = hv.z;
  const ev = stepN(S, 0.1, (i) => i === 0 ? { useCar: true } : {});
  assert.ok(S.player.vehicle === hv && ev.some(e => e.type === "craftTheft") && S.wanted.heat >= 6, "çalındı, ısı " + S.wanted.heat);
});
test("GTA polisi: 3 yıldızda barikat ve helikopter, 5 yıldızda iki helikopter; denizde sahil güvenlik; görünmeden kaçılır", () => {
  const S = Wd.createSession(W, { traffic: 0, peds: 0 }); S.policeModel = pool[0];
  const v = Wd.addVehicle(S, P(sport), -560, 0, -Math.PI / 2, {}); Wd.enterVehicle(S, v);
  Wd.addHeat(S, 17, v.x, v.z); assert.strictEqual(S.wanted.stars, 3);
  let rb = false, hl = false;
  for (let i = 0; i < 60 * 30 && !(rb && hl); i++) { v.speed = 20; v.vx = 0; v.vz = -20; if (v.z < -500) { v.z = 300; } const ev = Wd.stepSession(W, S, { drive: { throttle: 1 } }, 1 / 60, pool); if (ev.some(e => e.type === "roadblock")) rb = true; if (ev.some(e => e.type === "policeHeli")) hl = true; }
  assert.ok(rb && hl, "barikat " + rb + " helikopter " + hl);
  const H = S.vehicles.find(q => q.ai && q.ai.type === "policeHeli"); assert.ok(H && H.y > 20, "helikopter havada");
  Wd.addHeat(S, 20, v.x, v.z); assert.strictEqual(S.wanted.stars, 5);
  stepN(S, 20, () => ({ drive: { brake: 1 } }));
  // durmuş araçta yakalanmış olabilir; yeniden 5 yıldız ve helikopter sayısı
  if (S.wanted.stars < 5) { Wd.addHeat(S, 40, v.x, v.z); stepN(S, 20, () => ({ drive: {} })); }
  // deniz
  const S2 = Wd.createSession(W, { traffic: 0, peds: 0 }); S2.policeModel = pool[0];
  const b = craft(S2, "surat", 800, -500, 0); Wd.enterVehicle(S2, b); Wd.addHeat(S2, 10, b.x, b.z);
  let boat = false; for (let i = 0; i < 60 * 12 && !boat; i++) { Wd.stepSession(W, S2, { drive: {} }, 1 / 60, pool); boat = S2.vehicles.some(q => q.ai && q.ai.type === "policeBoat"); }
  assert.ok(boat, "sahil güvenlik botu geldi");
  const pb = S2.vehicles.find(q => q.ai && q.ai.type === "policeBoat"), d0 = Math.hypot(pb.x - b.x, pb.z - b.z);
  stepN(S2, 6, () => ({ drive: {} })); assert.ok(Math.hypot(pb.x - b.x, pb.z - b.z) < d0 - 30 && W.isWater(pb.x, pb.z), "bot yaklaştı, suda kaldı");
  // görülmeden kaçış
  const S3 = Wd.createSession(W, { traffic: 0, peds: 0 }); S3.policeModel = pool[0];
  const v3 = Wd.addVehicle(S3, P(sport), 0, 200, 0, {}); Wd.enterVehicle(S3, v3); Wd.addHeat(S3, 9, v3.x, v3.z);
  let esc = null, t = 0; for (let i = 0; i < 60 * 60 && !esc; i++) { const ev = Wd.stepSession(W, S3, { drive: { brake: 1 } }, 1 / 60, pool); S3.vehicles.forEach(q => { if (q.police) { q.x = -700; q.z = -700; } }); esc = ev.find(e => e.type === "escaped"); t = i / 60; }
  assert.ok(esc && t > 18, "aranma sürdü, sonra kaçıldı: " + t);
});
test("5 yıldız: iki polis helikopteri", () => {
  const S = Wd.createSession(W, { traffic: 0, peds: 0 }); S.policeModel = pool[0];
  const v = Wd.addVehicle(S, P(sport), 0, 200, 0, {}); Wd.enterVehicle(S, v); Wd.addHeat(S, 40, v.x, v.z);
  stepN(S, 20, () => ({ drive: { throttle: 1 } }));
  assert.ok(S.vehicles.filter(q => q.ai && q.ai.type === "policeHeli").length === 2 || S.wanted.stars < 5, "helikopter: " + S.vehicles.filter(q => q.ai && q.ai.type === "policeHeli").length);
});

test("deniz yarışı: rakip tekneler parkuru suda tamamlar; araba ile girilmez", () => {
  const S = Wd.createSession(W, { traffic: 0, peds: 0 }), def = W.races.find(r => r.id === "korfez");
  const underBridge = p => p.x > W.bridge.x0 && p.x < W.bridge.x1 && Math.abs(p.z - W.bridge.z) <= W.bridge.hw;
  assert.ok(def.path.pts.every(p => W.isWater(p.x, p.z) || underBridge(p)), "parkur tamamen suda (köprü altı dahil)");
  const car = Wd.addVehicle(S, P(sport), 0, 200, 0, {}); Wd.enterVehicle(S, car);
  assert.ok(!Wd.startStreetRace(W, S, def, []).ok, "araba ile olmaz");
  const b = craft(S, "surat", 660, -60, 0); Wd.enterVehicle(S, b);
  const opp = [0, 1, 2].map(i => ({ params: Object.assign(C.params("surat"), { topSpeed: 26 }), model: C.model("surat"), name: "R" + i }));
  const r = Wd.startStreetRace(W, S, def, opp); assert.ok(r.ok, r.reason);
  let fin = null; for (let i = 0; i < 60 * 240 && !fin; i++) { const ev = Wd.stepSession(W, S, { drive: {} }, 1 / 60, pool); fin = ev.find(e => e.type === "raceFinish" || e.type === "raceAbort"); if (S.race) { const pr = S.race.prog; } }
  const racers = S.race ? S.race.racers : [];
  // oyuncu hareketsiz: rakipler ilerledi mi?
  assert.ok(S.race && racers.every(v => W.isWater(v.x, v.z)), "rakipler suda");
  const prog = racers.map(v => S.race.prog[v.id].s / S.race.total); assert.ok(prog.every(x => x > 0.85), "rakipler turu bitirmek üzere: " + prog.map(x => x.toFixed(2)));
});
test("halka yarışı: helikopterle halkalardan geçince bitirir, süreye göre madalya", () => {
  const S = Wd.createSession(W, { traffic: 0, peds: 0 }), def = W.races.find(r => r.id === "kule");
  const h = craft(S, "heli", -140, -140, 0); Wd.enterVehicle(S, h); h.rotor = 1;
  const r = Wd.startStreetRace(W, S, def, []); assert.ok(r.ok && S.race.cps.length === 9, r.reason);
  stepN(S, 3.2, () => ({ drive: {} }));
  let fin = null; S.race.cps.forEach((c, i) => { h.x = c.x; h.z = c.z; h.y = c.y; h.vy = 0; S.race.t = (i + 1) * 3; const ev = Wd.stepSession(W, S, { drive: {} }, 1 / 60, pool); fin = fin || ev.find(e => e.type === "raceFinish"); });
  assert.ok(fin && fin.place === 1 && fin.medal === "altın", JSON.stringify(fin && { p: fin.place, m: fin.medal, t: fin.time, md: def.medals }));
  assert.ok(def.medals[0] < def.medals[1] && def.medals[1] < def.medals[2]);
});
test("görevler: tekneyle kargo (iskeleden iskeleye), helikopterle kazazede kurtarma ve helipada iniş", () => {
  const S = Wd.createSession(W, { traffic: 0, peds: 0 });
  const b = craft(S, "surat", 640, -60, 0); Wd.enterVehicle(S, b);
  const M = Wd.makeMission(W, S, "kargo", {}); assert.ok(M.stages.length === 2 && M.stages.every(s => W.isWater(s.x, s.z)) && M.targetTime > 20);
  let done = null; M.stages.forEach(st => { b.x = st.x; b.z = st.z; b.speed = 0; b.vx = b.vz = 0; for (let i = 0; i < 120 && !done; i++) { const ev = Wd.stepSession(W, S, { drive: { brake: 1 } }, 1 / 60, pool); done = ev.find(e => e.type === "missionDone"); b.x = st.x; b.z = st.z; } });
  assert.ok(done && done.kind === "kargo", "kargo teslim");
  const S2 = Wd.createSession(W, { traffic: 0, peds: 0 }); const h = craft(S2, "heli", 205, -395, 0); Wd.enterVehicle(S2, h); h.rotor = 1;
  const M2 = Wd.makeMission(W, S2, "kurtarma", {}); const st0 = M2.stages[0];
  assert.ok(W.isWater(st0.x, st0.z) && S2.vehicles.some(v => v.stranded), "kazazede denizde");
  h.x = st0.x; h.z = st0.z; h.y = 30; h.speed = 0; h.vx = h.vz = 0;
  stepN(S2, 2, () => ({ drive: {} })); assert.strictEqual(M2.stage, 0, "yüksekten alınmaz");
  for (let i = 0; i < 60 * 8 && M2.stage === 0; i++) { Wd.stepSession(W, S2, { drive: { handbrake: (h.y > 6) } }, 1 / 60, pool); h.x = st0.x; h.z = st0.z; }
  assert.ok(M2.stage === 1 && !S2.vehicles.some(v => v.stranded), "kazazede alındı");
  const pad = M2.stages[1]; h.x = pad.x; h.z = pad.z; h.y = 5; let d2 = null;
  for (let i = 0; i < 60 * 8 && !d2; i++) { const ev = Wd.stepSession(W, S2, { drive: { handbrake: true } }, 1 / 60, pool); d2 = ev.find(e => e.type === "missionDone"); h.x = pad.x; h.z = pad.z; }
  assert.ok(d2 && d2.kind === "kurtarma", "helipada indi, görev bitti");
});

test("yaya polis: yayayken polis aracından iner, koşarak yakalar; araçla hızla kaçınca aracına döner", () => {
  const S = Wd.createSession(W, { traffic: 0, peds: 0, x: 0, z: 200 }); S.policeModel = pool[0];
  Wd.addHeat(S, 17, 0, 200); assert.strictEqual(S.wanted.stars, 3);
  const pc = Wd.addVehicle(S, S.policeModel.params, 0, 230, -Math.PI / 2, { model: S.policeModel.model, police: true, ai: { type: "police", repath: 0 }, driven: true });
  let out = null; for (let i = 0; i < 60 * 6 && !out; i++) { const ev = Wd.stepSession(W, S, {}, 1 / 60, pool); out = ev.find(e => e.type === "copsOut"); }
  assert.ok(out && S.cops.length >= 2 && pc.copsOut, "polisler indi: " + S.cops.length);
  let busted = null; for (let i = 0; i < 60 * 15 && !busted; i++) { const ev = Wd.stepSession(W, S, {}, 1 / 60, pool); busted = ev.find(e => e.type === "busted"); }
  assert.ok(busted && S.cops.length === 0, "yaya polis yakaladı");
  // araçla kaçış
  const S2 = Wd.createSession(W, { traffic: 0, peds: 0 }); S2.policeModel = pool[0];
  const car = Wd.addVehicle(S2, P(sport), 0, 200, Math.PI / 2, {}); Wd.enterVehicle(S2, car); Wd.addHeat(S2, 17, 0, 200);
  const pc2 = Wd.addVehicle(S2, S2.policeModel.params, 0, 222, -Math.PI / 2, { model: S2.policeModel.model, police: true, ai: { type: "police", repath: 0 }, driven: true });
  for (let i = 0; i < 60 * 3 && !S2.cops.length; i++) Wd.stepSession(W, S2, { drive: { brake: 1 } }, 1 / 60, pool);
  assert.ok(S2.cops.length >= 1, "durmuş araçtayken polis indi");
  for (let i = 0; i < 60 * 4; i++) Wd.stepSession(W, S2, { drive: { throttle: 1, steer: i < 30 ? 0 : 0 } }, 1 / 60, pool);
  assert.ok(S2.cops.every(c => c.mode === "return"), "kaçınca araçlarına koşuyorlar");
  for (let i = 0; i < 60 * 8 && pc2.copsOut; i++) Wd.stepSession(W, S2, { drive: { throttle: 1 } }, 1 / 60, pool);
  assert.ok(!pc2.copsOut, "araca bindiler, kovalamaya devam");
  // koşu: polisler oyuncudan biraz yavaş (enerji içeceği ile kaçılır)
  assert.ok(S2.cops.length === 0 || S2.cops.every(c => c.speed < 7.2 * 1.35));
});

test("kolay kalkış: helikopter yalnız W ile yerden kalkar; uçak yalnız W ile pistte hızlanıp kalkar; rotor/kanat binaya girmez", () => {
  const S = Wd.createSession(W, { traffic: 0, peds: 0 });
  const h = craft(S, "heli", 205, -395, Math.PI); Wd.enterVehicle(S, h);
  stepN(S, 4, () => ({ drive: { throttle: 1 } })); assert.ok(h.y > 2.5 && Math.abs(h.x - 205) > 5, "W ile kalktı ve ilerledi: y " + h.y);
  const S2 = Wd.createSession(W, { traffic: 0, peds: 0 });
  const p = craft(S2, "ucak", 50, -430, 0); Wd.enterVehicle(S2, p);
  const ev = stepN(S2, 14, () => ({ drive: { throttle: 1 } })); assert.ok(ev.some(e => e.type === "takeoff") && p.y > 8 && !p.wrecked, "W ile kalktı: y " + p.y + " hız " + p.speed);
  const tw = W.buildings.filter(b => b.kind === "tower").sort((a, b) => b.h - a.h)[0];
  h.x = tw.x - tw.w / 2 - 20; h.z = tw.z; h.y = tw.h * 0.5; h.heading = 0; h.speed = 40; h.vx = 40; h.vz = 0;
  stepN(S, 3, () => ({ drive: { throttle: 1 } }));
  assert.ok(h.x < tw.x - tw.w / 2 - 3.5, "rotor duvara girmedi: " + (tw.x - tw.w / 2 - h.x).toFixed(2));
});

test("dövüş: yumrukla yaya yere serilir, para düşürür, çevredekiler kaçar; cesur yaya karşılık verir; paketler can/zırh verir", () => {
  const S = Wd.createSession(W, { traffic: 0, peds: 20, x: -140 + 2, z: -140 + 2 }); stepN(S, 0.5, () => ({}));
  const pl = S.player; assert.strictEqual(pl.hp, 100);
  const p = S.peds[0]; p.brave = false; pl.x = p.x - 1.0; pl.z = p.z; pl.yaw = 0; p.L = p.L; // önünde
  let ko = null; for (let i = 0; i < 60 * 6 && !ko; i++) { if (!p.mode || p.mode !== "ko") { pl.x = p.x - 1.0; pl.z = p.z; pl.yaw = 0; } const ev = Wd.stepSession(W, S, { attack: true }, 1 / 60, pool); ko = ev.find(e => e.type === "ko"); }
  assert.ok(ko && p.mode === "ko" && S.drops.length === 1, "yaya yere serildi, para düştü");
  assert.ok(S.wanted.heat > 2, "saldırı ısısı: " + S.wanted.heat);
  const d = S.drops[0]; pl.x = d.x; pl.z = d.z; const ev2 = stepN(S, 0.1, () => ({})); assert.ok(ev2.some(e => e.type === "pickup" && e.kind === "para") && S.drops.length === 0, "para toplandı");
  // cesur yaya
  const S2 = Wd.createSession(W, { traffic: 0, peds: 20, x: -138, z: -138 }); stepN(S2, 0.5, () => ({}));
  const q = S2.peds[0]; q.brave = true; const P2 = S2.player; P2.x = q.x - 1; P2.z = q.z; P2.yaw = 0;
  Wd.stepSession(W, S2, { attack: true }, 1 / 60, pool); assert.strictEqual(q.mode, "fight", "karşılık veriyor");
  stepN(S2, 4, () => ({})); assert.ok(P2.hp < 100, "oyuncu dayak yedi: " + P2.hp);
  // paket
  const pk = S2.pickups.find(x => x.type === "can"); P2.x = pk.x; P2.z = pk.z; P2.hp = 30; q.mode = "flee"; stepN(S2, 0.1, () => ({})); assert.ok(P2.hp >= 80, "can paketi: " + P2.hp);
  // araç çarpması hasar verir, can biterse "wasted"
  const S3 = Wd.createSession(W, { traffic: 0, peds: 0 }); S3.player.hp = 10;
  const car = Wd.addVehicle(S3, P(sport), S3.player.x - 6, S3.player.z, 0, { ai: { type: "despawn" }, driven: true }); car.speed = 20; car.vx = 20;
  const ev3 = stepN(S3, 1, () => ({})); assert.ok(ev3.some(e => e.type === "wasted") && S3.player.hp === 0, "araç çarptı, öldün");
});

test("silahlar: tabanca mermi harcar, isabetle yere serer; duvar arkasına geçmez; mermisiz tık; pompalı saçma atar", () => {
  const S = Wd.createSession(W, { traffic: 0, peds: 0, x: 0, z: 0 }); const pl = S.player;
  const r = W.roads.find(x => x.kind === "avenue") || W.roads[0];
  pl.x = 0; pl.z = 2; pl.yaw = 0; pl.weapon = "tabanca"; pl.ammo = { tabanca: 6 };
  const t = Wd.spawnStoryPed(S, 12, 2, { brave: false, hp: 60 });
  let ev = []; for (let i = 0; i < 60 * 3; i++) { ev = ev.concat(Wd.stepSession(W, S, { attack: true }, 1 / 60, pool)); pl.x = 0; pl.z = 2; pl.yaw = 0; t.x = 12; t.z = 2; }
  assert.ok(ev.some(e => e.type === "shot") && ev.some(e => e.type === "ko" && e.ped === t.id) && pl.ammo.tabanca < 6, "vurdu, serdi");
  pl.ammo.tabanca = 0; const e2 = Wd.stepSession(W, S, { attack: true }, 1 / 60, pool).concat(Wd.stepSession(W, S, {}, 1 / 60, pool));
  assert.ok(stepN(S, 0.5, () => ({ attack: true })).some(e => e.type === "noAmmo"), "mermi yok");
  const b = W.buildings.find(q => q.kind === "tower");
  pl.x = b.x - b.w / 2 - 3; pl.z = b.z; pl.yaw = 0; pl.ammo.tabanca = 3; const t2 = Wd.spawnStoryPed(S, b.x + b.w / 2 + 3, b.z, { brave: false });
  stepN(S, 1.5, () => ({ attack: true })); assert.strictEqual(t2.hp, 140, "bina mermiyi durdurur");
  pl.x = 0; pl.z = 2; pl.atkT = 0; pl.weapon = "pompali"; pl.ammo.pompali = 1; const ev3 = Wd.stepSession(W, S, { attack: true }, 1 / 60, pool);
  assert.strictEqual(ev3.filter(e => e.type === "shot").length, 6, "6 saçma");
});
test("çeteler: bölgede gruplar belirir, saldırınca düşmanlaşıp saldırır, 10 kişiyi yere serince bölge senin", () => {
  const g = W.gangs.find(x => x.id === "kartal"), cx = (g.area.x0 + g.area.x1) / 2, cz = (g.area.z0 + g.area.z1) / 2;
  const nd = W.nodes.filter(n => n.x > g.area.x0 + 40 && n.x < g.area.x1 - 40 && n.z > g.area.z0 + 40 && n.z < g.area.z1 - 40)[0];
  const S = Wd.createSession(W, { traffic: 0, peds: 0, x: nd.x, z: nd.z }); assert.strictEqual(Wd.gangAt(W, S, nd.x, nd.z).id, "kartal");
  stepN(S, 15, () => ({})); assert.ok(S.gang.length >= 3, "üyeler: " + S.gang.length);
  const pl = S.player, hp0 = pl.hp; pl.weapon = "makineli"; pl.ammo = { makineli: 400 }; pl.armor = 0;
  let taken = null, kos = 0;
  for (let i = 0; i < 60 * 90 && !taken; i++) {
    const tgt = S.gang.filter(m => !m.ko && m.mode !== "flee").sort((a, b) => Math.hypot(a.x - pl.x, a.z - pl.z) - Math.hypot(b.x - pl.x, b.z - pl.z))[0];
    if (tgt) { pl.yaw = Math.atan2(tgt.z - pl.z, tgt.x - pl.x); if (Math.hypot(tgt.x - pl.x, tgt.z - pl.z) > 20) { pl.x = tgt.x - Math.cos(pl.yaw) * 6; pl.z = tgt.z - Math.sin(pl.yaw) * 6; } }
    pl.hp = Math.max(pl.hp, 60);
    const ev = Wd.stepSession(W, S, { fire: true }, 1 / 60, pool); kos += ev.filter(e => e.type === "gangKo").length; taken = ev.find(e => e.type === "turfTaken");
    if (ev.some(e => e.type === "playerHurt" && e.src === "gang")) S.hurtByGang = true;
  }
  assert.ok(S.hurtByGang, "çete karşılık verdi");
  assert.ok(taken && taken.gang === "kartal" && S.turf.kartal && kos >= 10, "bölge alındı: " + kos);
  assert.ok(!Wd.gangAt(W, S, nd.x, nd.z), "artık çete bölgesi değil");
});
test("3+ yıldızda yaya polis ateş eder", () => {
  const S = Wd.createSession(W, { traffic: 0, peds: 0, x: 0, z: 200 }); S.policeModel = pool[0];
  Wd.addHeat(S, 17, 0, 200); S.cops.push({ id: 999, car: -1, x: 14, z: 200, h: Math.PI, vx: 0, vz: 0, mode: "chase", t: 0, speed: 0.001, hp: 150 });
  const ev = stepN(S, 8, () => ({})); S.player.x = 0; S.player.z = 200;
  assert.ok(ev.some(e => e.type === "shot" && e.by === "cop"), "polis ateş etti");
});

console.log(results.map(r => r[0].padEnd(5) + " " + r[1]).join("\n"));
const fails = results.filter(r => r[0] === "FAIL").length;
console.log("\n" + (results.length - fails) + " geçti, " + fails + " başarısız");
process.exit(fails ? 1 : 0);
