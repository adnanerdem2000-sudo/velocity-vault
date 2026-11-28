const assert = require("assert");
const path = require("path");
const VV = require(path.join(__dirname, "..", "js", "engine.js"));
const cars = require(path.join(__dirname, "..", "data", "cars.json"));
const parts = require(path.join(__dirname, "..", "data", "parts.json"));
const collections = require(path.join(__dirname, "..", "data", "collections.json"));
const brands = require(path.join(__dirname, "..", "data", "brands.json"));
const VVArt = require(path.join(__dirname, "..", "js", "carart.js"));
const Careers = require(path.join(__dirname, "..", "js", "careers.js"));
const RaceMod = require(path.join(__dirname, "..", "js", "race.js"));
const tracksData = require(path.join(__dirname, "..", "data", "tracks.json"));

const results = [];
function test(name, fn) {
  try { fn(); results.push(["PASS", name]); }
  catch (e) { results.push(["FAIL", name + " — " + e.message]); }
}
const E = VV.createEngine(cars, parts, collections);
Careers.attach(E, { race: RaceMod, tracks: tracksData });
const fresh = (m) => ({ id: "x", channel: "galeri", model: m, inst: { condition: { engine: 100, body: 100, interior: 100, paint: 100 }, mileageKm: 0 }, price: 1 });

test("katalog şeması: her araç zorunlu alanları taşır ve id'ler benzersiz", () => {
  const ids = new Set();
  for (const m of cars) {
    for (const k of ["id","brand","model","year","body","category","rarity","engine","drivetrain","weightKg","perf","baseValue","collectorValue","maintenanceCost","compat","visual","collections"])
      assert.ok(k in m, m.id + " eksik alan: " + k);
    assert.ok(!ids.has(m.id), "tekrar eden id " + m.id); ids.add(m.id);
    assert.ok(m.rarity >= 1 && m.rarity <= 5);
    assert.ok(m.collectorValue >= m.baseValue, m.id + " koleksiyon değeri baz değerden küçük");
    if (m.restorationOf) assert.ok(cars.find(c => c.id === m.restorationOf), m.id + " restorasyon hedefi yok");
  }
  assert.ok(cars.filter(m => !m.restorationOf).length >= 10, "en az 10 farklı araç");
});

test("görsel: her marka tanımlı, her gövde tipi çizilebilir, her araç hatasız SVG üretir", () => {
  for (const m of cars) {
    assert.ok(brands[m.brand], m.id + " markası brands.json'da yok: " + m.brand);
    assert.ok(VVArt.BODIES[m.body], m.id + " gövde tipi tanımsız: " + m.body);
    const svg = VVArt.render(m, null, brands);
    assert.ok(svg.startsWith("<svg") && svg.endsWith("</svg>") && !/NaN|undefined/.test(svg), m.id + " SVG bozuk");
  }
  const bodies = new Set(cars.map(m => m.body));
  assert.ok(bodies.size >= 14, "en az 14 farklı gövde tipi kullanılmalı: " + bodies.size);
});

test("istatistik tutarlılığı: güç/ağırlık yüksek olan daha hızlı hızlanır (kaba)", () => {
  const sorted = cars.filter(m => !m.restorationOf).map(m => ({ id: m.id, pw: m.engine.hp / m.weightKg, a: m.perf.accel0to100 }));
  const best = sorted.reduce((a, b) => a.pw > b.pw ? a : b), worst = sorted.reduce((a, b) => a.pw < b.pw ? a : b);
  assert.ok(best.a < worst.a, "en güçlü araç en yavaştan hızlı olmalı");
});

test("her koleksiyon setinin en az bir üyesi var", () => {
  for (const c of collections) assert.ok(cars.some(m => m.collections.includes(c.id)), c.id + " boş set");
});

test("pazar deterministik: aynı hafta aynı ilanları üretir", () => {
  const s = E.newGame();
  const a = E.generateMarket(s), b = E.generateMarket(s);
  assert.deepStrictEqual(a.map(l => l.model.id + l.price), b.map(l => l.model.id + l.price));
  assert.ok(a.length >= 11);
});

test("satın alma: bakiye düşer, araç garaja girer", () => {
  const s = E.newGame(); const m = E.generateMarket(s);
  const cheap = m.filter(l => l.price <= s.balance).sort((x, y) => x.price - y.price)[0];
  const before = s.balance;
  const r = E.buy(s, cheap);
  assert.ok(r.ok, r.reason);
  assert.strictEqual(s.balance, before - cheap.price);
  assert.strictEqual(s.cars.length, 1);
});

test("satın alma reddi: bakiye yetersizken bakiye değişmez", () => {
  const s = E.newGame(); const m = E.generateMarket(s);
  const pricey = m.sort((x, y) => y.price - x.price)[0];
  s.balance = pricey.price - 1;
  const before = s.balance;
  const r = E.buy(s, pricey);
  assert.strictEqual(r.ok, false); assert.strictEqual(s.balance, before); assert.strictEqual(s.cars.length, 0);
});

test("satın alma reddi: park yeri doluyken reddedilir", () => {
  const s = E.newGame(); s.balance = 1e9; const m = E.generateMarket(s);
  const slots = E.garageTier(s).slots;
  for (let i = 0; i < slots; i++) assert.ok(E.buy(s, m[i]).ok);
  const r = E.buy(s, m[slots]);
  assert.strictEqual(r.ok, false); assert.ok(/park/.test(r.reason)); assert.strictEqual(s.cars.length, slots);
});

test("satış: bakiye satış fiyatı kadar artar, araç gider", () => {
  const s = E.newGame(); s.balance = 1e9; const m = E.generateMarket(s);
  E.buy(s, m[0]); const car = s.cars[0]; const before = s.balance;
  const expected = E.sellPrice(car);
  const r = E.sell(s, car.vin);
  assert.ok(r.ok); assert.strictEqual(s.balance, before + expected); assert.strictEqual(s.cars.length, 0);
});

test("modifiye: parça hp/ağırlık değiştirir, sökünce eski değer döner, aynı yuva değiştirilir", () => {
  const s = E.newGame(); s.balance = 1e9;
  const m = E.generateMarket(s).find(l => l.model.engine.type !== "elektrik" && l.channel === "galeri");
  E.buy(s, m); const car = s.cars[0];
  const base = E.effectiveStats(car);
  assert.ok(E.installPart(s, car.vin, "turbo_1").ok);
  const t1 = E.effectiveStats(car);
  assert.ok(t1.hp > base.hp && t1.weightKg > base.weightKg && t1.accel0to100 < base.accel0to100);
  assert.ok(E.installPart(s, car.vin, "turbo_2").ok);
  assert.strictEqual(car.installedParts.filter(p => p.startsWith("turbo")).length, 1, "aynı yuvada iki turbo olmamalı");
  E.removePart(s, car.vin, "turbo_2");
  assert.deepStrictEqual(E.effectiveStats(car), base);
});

test("modifiye uyumluluk: elektrikli araca turbo takılamaz, batarya parçası takılır", () => {
  const s = E.newGame(); s.balance = 1e9;
  const ev = cars.find(c => c.engine.type === "elektrik");
  const listing = { id: "x", channel: "galeri", model: ev, inst: { condition: { engine: 100, body: 100, interior: 100, paint: 100 }, mileageKm: 0 }, price: ev.baseValue };
  E.buy(s, listing); const car = s.cars[0];
  assert.strictEqual(E.installPart(s, car.vin, "turbo_1").ok, false);
  assert.ok(E.installPart(s, car.vin, "battery_1").ok);
});

test("değer: modifiye koleksiyon primini düşürür, orijinal temiz araç koleksiyon değerine yaklaşır", () => {
  const s = E.newGame(); s.balance = 1e9;
  const m = cars.find(c => c.id === "kiryu_rz7_1998");
  const listing = { id: "x", channel: "galeri", model: m, inst: { condition: { engine: 96, body: 96, interior: 96, paint: 96 }, mileageKm: 40000 }, price: 1 };
  E.buy(s, listing); const car = s.cars[0];
  const orig = E.marketValue(car);
  assert.ok(orig > m.baseValue, "orijinal temiz RZ-7 baz değerin üstünde olmalı");
  E.installPart(s, car.vin, "turbo_2");
  assert.ok(E.marketValue(car) < orig, "turbo koleksiyon değerini düşürmeli");
});

test("restorasyon: 8 aşama sonunda proje orijinal modele dönüşür ve değer artar", () => {
  const s = E.newGame(); s.balance = 1e9;
  const pm = cars.find(c => c.id === "hollis_sprite_1965_proje");
  const listing = { id: "p", channel: "proje", model: pm, inst: { condition: { engine: 15, body: 25, interior: 20, paint: 10 }, mileageKm: 90000 }, price: 3000 };
  E.buy(s, listing); const car = s.cars[0];
  const v0 = E.marketValue(car);
  assert.strictEqual(E.installPart(s, car.vin, "susp_1").ok, false, "proje araca parça takılamaz");
  let r; for (let i = 0; i < 8; i++) { r = E.advanceRestoration(s, car.vin); assert.ok(r.ok, r.reason); }
  assert.ok(r.done); assert.strictEqual(car.isRestorationProject, false); assert.strictEqual(car.modelId, "hollis_sprite_1965");
  assert.ok(E.avgCondition(car) >= 90);
  assert.ok(E.marketValue(car) > v0 * 3, "restorasyon değeri en az 3 kat artırmalı: " + v0 + " → " + E.marketValue(car));
  assert.strictEqual(E.advanceRestoration(s, car.vin).ok, false);
});

test("koleksiyon: set tamamlanınca ödül bir kez verilir", () => {
  const s = E.newGame(); s.balance = 1e9; s.garage.tier = 3;
  const members = cars.filter(c => !c.restorationOf && c.collections.includes("sehir_dostu"));
  for (const m of members) E.buy(s, { id: m.id, channel: "galeri", model: m, inst: { condition: { engine: 100, body: 100, interior: 100, paint: 100 }, mileageKm: 0 }, price: 1 });
  const prog = E.collectionProgress(s).find(p => p.col.id === "sehir_dostu");
  assert.ok(prog.complete && prog.rewarded);
  const bal = s.balance;
  E.sell(s, s.cars[0].vin); E.buy(s, { id: members[0].id, channel: "galeri", model: members[0], inst: { condition: { engine: 100, body: 100, interior: 100, paint: 100 }, mileageKm: 0 }, price: 1 });
  assert.strictEqual(s.completedCollections.filter(c => c === "sehir_dostu").length, 1, "ödül tekrar verilmemeli");
});

test("drag yarışı: giriş ücreti düşer, kategori uyumu kontrol edilir, sonuç deterministik değil ama geçerli", () => {
  const s = E.newGame(); s.balance = 1e9;
  const m = cars.find(c => c.id === "kiryu_rz7_1998");
  E.buy(s, { id: "x", channel: "galeri", model: m, inst: { condition: { engine: 100, body: 100, interior: 100, paint: 100 }, mileageKm: 0 }, price: 1 });
  const car = s.cars[0];
  assert.strictEqual(E.dragRace(s, car.vin, "sokak").ok, false, "RZ-7 sokak dragı için çok güçlü");
  const r = E.dragRace(s, car.vin, "kulup");
  assert.ok(r.ok, r.reason); assert.ok(r.playerTime > 5 && r.playerTime < 20);
});

test("hafta ilerleme: bakım düşer, gelir eklenir, hafta artar", () => {
  const s = E.newGame(); s.balance = 1e9;
  E.buy(s, E.generateMarket(s)[0]);
  const maint = E.weeklyMaintenance(s), inc = E.weeklyIncome(s), bal = s.balance;
  E.advanceWeek(s);
  assert.strictEqual(s.week, 2); assert.strictEqual(s.balance, bal + inc - maint); assert.ok(maint > 0);
});

test("garaj yükseltme: ücret düşer, park yeri artar; hangar itibar ister; en üst kademede reddedilir", () => {
  const s = E.newGame(); s.balance = 1e9;
  assert.ok(E.upgradeGarage(s).ok);
  assert.strictEqual(E.upgradeGarage(s).ok, false, "hangar itibar 250 istemeli");
  s.reputation = 250; s.garage.tier = 1;
  assert.ok(E.upgradeGarage(s).ok); assert.strictEqual(E.garageTier(s).slots, 10);
  assert.ok(E.upgradeGarage(s).ok); assert.strictEqual(E.upgradeGarage(s).ok, false);
});

test("kayıt → yükleme: durum birebir korunur", () => {
  const s = E.newGame(); s.balance = 1e9;
  const m = E.generateMarket(s); E.buy(s, m[0]); E.buy(s, m[6]);
  E.installPart(s, s.cars[0].vin, "susp_1"); E.setPaint(s, s.cars[0].vin, "#123456", 18); E.advanceWeek(s);
  const str = E.serialize(s); const loaded = E.deserialize(str);
  assert.deepStrictEqual(loaded, JSON.parse(JSON.stringify(s)));
  assert.deepStrictEqual(E.generateMarket(loaded).map(l => l.id), E.generateMarket(s).map(l => l.id));
});

test("eski sürüm kaydı (v1) şema geçişiyle yüklenir", () => {
  const old = { version: 1, balance: 5000, week: 3, reputation: 10, garage: { tier: 1 }, cars: [{ vin: "VV-00001", modelId: "orbis_pico_2019", mileageKm: 10, paint: "#fff", installedParts: [], condition: { engine: 90, body: 90, interior: 90, paint: 90 }, isRestorationProject: false, restorationStage: 0 }, { vin: "VV-00002", modelId: "silinmis_model", mileageKm: 0, paint: "#fff", installedParts: [], condition: { engine: 1, body: 1, interior: 1, paint: 1 } }], nextVin: 3, seed: 7, log: [] };
  const l = E.deserialize(JSON.stringify(old));
  assert.strictEqual(l.version, 4); assert.strictEqual(l.cars.length, 1); assert.ok(l.stats && l.savedDesigns && l.partsInventory && l.garage.decor && l.weekStats && l.careers && l.day === 1);
  assert.strictEqual(E.deserialize("bozuk{"), null);
});


test("piyasa trendleri: haftaya göre deterministik, bir sıcak bir soğuk etiket, değere yansır", () => {
  const s = E.newGame();
  const a = E.trends(s), b = E.trends(s);
  assert.deepStrictEqual(a, b); assert.strictEqual(a.length, 2);
  assert.ok(a[0].mult > 1 && a[1].mult < 1);
  s.week = 2; assert.notDeepStrictEqual(E.trends(s), a);
  const m = cars.find(c => !c.restorationOf && (c.category === a[0].value || c.brand === a[0].value || c.era === a[0].value));
  const inst = { modelId: m.id, mileageKm: 0, installedParts: [], condition: { engine: 100, body: 100, interior: 100, paint: 100 } };
  s.week = 1; assert.ok(E.marketValue(inst, s) > E.marketValue(inst), "sıcak etiket değeri artırmalı");
});

test("pazarlık: ikinci elde tek deneme; kabul/karşı/red sonuçları fiyatı tutarlı günceller ve haftalık pazarda kalıcı", () => {
  const s = E.newGame(); s.balance = 1e9;
  const l = E.generateMarket(s).find(x => x.channel === "ikinci_el");
  assert.strictEqual(E.haggle(s, E.generateMarket(s).find(x => x.channel === "galeri"), 1).ok, false, "galeride pazarlık olmaz");
  const r = E.haggle(s, l, Math.round(l.listPrice * 0.93));
  assert.ok(r.ok); assert.ok(["kabul", "karsi", "red"].includes(r.status));
  assert.ok(r.price <= l.listPrice && r.price >= l.listPrice * 0.6);
  assert.strictEqual(E.haggle(s, l, l.listPrice * 0.9).ok, false, "ikinci pazarlık reddedilmeli");
  const again = E.generateMarket(s).find(x => x.id === l.id);
  assert.strictEqual(again.price, r.price, "pazarlık sonucu pazara yansımalı");
  const bal = s.balance; assert.ok(E.buy(s, again).ok); assert.strictEqual(s.balance, bal - r.price);
  // kesin kabul: çok küçük indirim
  const s2 = E.newGame(); s2.balance = 1e9; const l2 = E.generateMarket(s2).find(x => x.channel === "ikinci_el");
  assert.strictEqual(E.haggle(s2, l2, l2.listPrice * 0.99).status, "kabul");
  // hakaret teklifi: red
  const s3 = E.newGame(); const l3 = E.generateMarket(s3).find(x => x.channel === "ikinci_el");
  assert.strictEqual(E.haggle(s3, l3, l3.listPrice * 0.5).status, "red");
});

test("müzayede: itibar kilidi, rezervden başlar, rakipler yükseltir, tavan aşılınca lot oyuncunun olur", () => {
  const s = E.newGame(); s.balance = 1e9;
  assert.strictEqual(E.generateAuction(s), null, "itibar 40 altı kilitli");
  s.reputation = 40;
  const a = E.generateAuction(s); assert.strictEqual(a.lots.length, 2);
  const lot = a.lots[0]; const bal = s.balance;
  let r, guard = 0;
  do { r = E.auctionBid(s, lot.id); guard++; assert.ok(r.ok, r.reason); } while (!r.won && guard < 200);
  assert.ok(r.won, "sonunda kazanılmalı"); assert.ok(lot.done && lot.wonBy === "player");
  assert.strictEqual(s.balance, bal - lot.current); assert.strictEqual(s.cars.length, 1); assert.strictEqual(s.cars[0].modelId, lot.modelId);
  assert.ok(lot.current >= lot.reserve && lot.current <= Math.max(...lot.npc.map(n => n.max)) + 2 * lot.step);
  assert.strictEqual(E.auctionBid(s, lot.id).ok, false, "kapanan lota teklif verilemez");
  // pas geçme: rakip lider kalır
  const lot2 = a.lots[1]; E.auctionBid(s, lot2.id);
  if (!lot2.done) { assert.ok(E.auctionPass(s, lot2.id).ok); assert.ok(lot2.done && lot2.wonBy !== "player"); }
  // garaj doluysa teklif yok
  const s2 = E.newGame(); s2.reputation = 40; s2.balance = 1e9; const m0 = E.generateMarket(s2);
  for (let i = 0; i < 4; i++) E.buy(s2, m0[i]);
  assert.strictEqual(E.auctionBid(s2, E.generateAuction(s2).lots[0].id).ok, false);
});

test("etkinlik takvimi: her hafta drag + 2 motor sporu + 1 sergi türü; uygunluk kuralları çalışır", () => {
  const s = E.newGame(); s.balance = 1e9; s.reputation = 2000;
  const evs = E.weekEvents(s); assert.ok(evs.length >= 7);
  assert.ok(evs.filter(e => e.event.group === "drag").length === 4);
  const fwd = cars.find(c => !c.restorationOf && c.drivetrain === "FWD" && c.engine.hp > 150);
  const list = l => ({ id: "x", channel: "galeri", model: l, inst: { condition: { engine: 100, body: 100, interior: 100, paint: 100 }, mileageKm: 0 }, price: 1 });
  E.buy(s, list(fwd)); const car = s.cars[0];
  assert.strictEqual(E.enterEvent(s, car.vin, "drift").ok, false, "FWD drift yapamaz");
  assert.strictEqual(E.enterEvent(s, car.vin, "klasik").ok, false, "yeni araç klasik değerlendirmeye giremez");
  assert.strictEqual(E.enterEvent(s, car.vin, "modifiye").ok, false, "parçasız araç modifiye yarışmasına giremez");
  E.installPart(s, car.vin, "susp_1"); E.installPart(s, car.vin, "brakes_1");
  const r = E.enterEvent(s, car.vin, "modifiye"); assert.ok(r.ok, r.reason); assert.ok(r.place >= 0 && r.text);
  assert.strictEqual(E.enterEvent(s, car.vin, "slalom").ok, false, "aynı hafta ikinci etkinlik yok");
  // kilit: düşük itibarla pro sınıf kapalı
  const s2 = E.newGame(); s2.balance = 1e9; const strong = cars.find(c => c.id === "falcone_tempesta_2014");
  E.buy(s2, list(strong)); assert.strictEqual(E.enterEvent(s2, s2.cars[0].vin, "pist_super").ok, false);
  assert.ok(E.weekEvents(s2).some(e => e.locked));
});

test("haftalık görevler: 3 görev, tamamlanınca ödül bir kez verilir, yeni haftada sıfırlanır", () => {
  const s = E.newGame(); s.balance = 1e9;
  const q = E.weeklyQuests(s); assert.strictEqual(q.length, 3); assert.ok(q.every(x => !x.complete));
  // tüm temel eylemleri yap
  const m = E.generateMarket(s); const used = m.filter(l => l.channel === "ikinci_el");
  E.haggle(s, used[0], used[0].price * 0.97); E.buy(s, used[0]); E.buy(s, used[1]);
  E.installPart(s, s.cars[0].vin, "susp_1"); E.setPaint(s, s.cars[0].vin, "#123456");
  E.enterEvent(s, s.cars[0].vin, "sergi"); E.sell(s, s.cars[1].vin);
  const bal = s.balance; const got = E.checkQuests(s);
  const comp = E.weeklyQuests(s).filter(x => x.complete).length;
  assert.strictEqual(got.length, comp, "tamamlanan her görev ödüllendirilmeli");
  assert.strictEqual(E.checkQuests(s).length, 0, "ödül tekrar verilmemeli");
  assert.ok(s.balance >= bal);
  E.advanceWeek(s); assert.ok(E.weeklyQuests(s).every(x => !x.rewarded));
});

test("başarımlar: ilk araçla kazanılır, tekrar verilmez", () => {
  const s = E.newGame(); s.balance = 500000;
  assert.strictEqual(E.checkAchievements(s).length, 0);
  E.buy(s, E.generateMarket(s)[0]);
  const got = E.checkAchievements(s); assert.ok(got.some(a => a.id === "ilk_anahtar"));
  assert.strictEqual(E.checkAchievements(s).length, 0);
});

test("parça deposu: sökülen parça depoya girer, depodan takmak yalnızca işçilik ister", () => {
  const s = E.newGame(); s.balance = 1e9;
  const m = E.generateMarket(s).filter(l => l.channel === "galeri" && l.model.engine.type !== "elektrik");
  E.buy(s, m[0]); E.buy(s, m[1]);
  const a = s.cars[0], b = s.cars[1];
  E.installPart(s, a.vin, "turbo_1"); E.removePart(s, a.vin, "turbo_1");
  assert.deepStrictEqual(s.partsInventory, ["turbo_1"]);
  const bal = s.balance; const r = E.installPart(s, b.vin, "turbo_1");
  assert.ok(r.ok && r.fromStock); assert.strictEqual(bal - s.balance, Math.round(7500 * 0.1)); assert.deepStrictEqual(s.partsInventory, []);
  E.installPart(s, b.vin, "turbo_2"); assert.deepStrictEqual(s.partsInventory, ["turbo_1"], "yuva değişince eski parça depoya");
});

test("garaj dekoru: itibar kilidi, satın alma bir kez, seçim ve prop açma/kapama, platform kademe ister", () => {
  const s = E.newGame(); s.balance = 1e9;
  assert.strictEqual(E.setDecor(s, "floor", "karo").ok, false);
  s.reputation = 40;
  const bal = s.balance; assert.ok(E.setDecor(s, "floor", "karo").ok); assert.strictEqual(bal - s.balance, 8000); assert.strictEqual(s.garage.decor.floor, "karo");
  assert.ok(E.setDecor(s, "floor", "beton").ok); assert.ok(E.setDecor(s, "floor", "karo").ok); assert.strictEqual(bal - s.balance, 8000, "ikinci seçim ücretsiz");
  assert.strictEqual(E.setDecor(s, "props", "platform").ok, false, "platform depo garaj ister");
  assert.ok(E.setDecor(s, "props", "bayrak").ok); assert.ok(s.garage.decor.props.includes("bayrak"));
  assert.ok(E.setDecor(s, "props", "bayrak").ok); assert.ok(!s.garage.decor.props.includes("bayrak"));
  assert.ok(E.decorOptions(s).floor.find(o => o.opt.id === "karo").owned);
});

test("v2 kaydı v3'e geçer: yeni alanlar varsayılanla gelir", () => {
  const old = { version: 2, balance: 100, week: 5, reputation: 50, garage: { tier: 2 }, cars: [], nextVin: 1, seed: 7, completedCollections: [], savedDesigns: [], log: [], stats: { bought: 3, sold: 1, racesWon: 0, restored: 0 } };
  const l = E.deserialize(JSON.stringify(old));
  assert.strictEqual(l.version, 4); assert.strictEqual(l.stats.bought, 3); assert.strictEqual(l.stats.auctionsWon, 0);
  assert.deepStrictEqual(l.garage.decor.props, ["tezgah", "lastik"]); assert.strictEqual(l.garage.tier, 2);
  assert.ok(E.weeklyQuests(l).length === 3 && E.generateAuction(l));
});

test("yarış entegrasyonu: ücret, ödül, madalya yükseltme, platin, haftalık kilit", () => {
  const s = E.newGame(); s.balance = 1e6;
  const m = cars.find(c => c.id === "kiryu_rz7_1998");
  E.buy(s, { id: "x", channel: "galeri", model: m, inst: { condition: { engine: 100, body: 100, interior: 100, paint: 100 }, mileageKm: 0 }, price: 1 });
  const car = s.cars[0]; const bal = s.balance;
  const st = E.startRace(s, car.vin, "liman", "B"); assert.ok(st.ok); assert.strictEqual(bal - s.balance, E.raceFee("liman", "B"));
  assert.strictEqual(E.startRace(s, car.vin, "liman", "B").ok, false, "aynı hafta ikinci etkinlik yok");
  const r = E.finishRace(s, car.vin, "liman", "B", { place: 1, time: 150, bestLap: 49, medal: "silver", trackName: "Liman" });
  assert.ok(r.ok && r.upgraded && r.medal === "silver"); assert.strictEqual(s.medals.liman.B.medal, "silver"); assert.strictEqual(s.medals.liman.B.best, 150);
  assert.strictEqual(r.money, E.racePrize("liman", "B") + 2500);
  const r2 = E.finishRace(s, car.vin, "liman", "B", { place: 4, time: 170, medal: "bronze" });
  assert.ok(!r2.upgraded && s.medals.liman.B.medal === "silver" && s.medals.liman.B.best === 150, "düşük madalya üstüne yazmaz, en iyi süre korunur");
  Object.keys(E.TRACK_PRIZE).forEach(t => E.finishRace(s, car.vin, t, "B", { place: 1, time: 100, medal: "gold" }));
  assert.ok(s.medals.platin_B && s.medals.platin_B.won, "tüm parkurlarda altın → platin");
  const ms = E.medalSummary(s); assert.strictEqual(ms.gold, 6); assert.strictEqual(ms.platinum, 1);
  assert.ok(E.checkAchievements(s).some(a => a.id === "platin"));
  assert.strictEqual(E.raceEligibility(s, car), "Bu araç bu hafta zaten bir etkinliğe katıldı.");
});

test("yarış motoru: parkurlar kurulur, hayalet süre deterministik, sınıflar ve madalya eşikleri tutarlı", () => {
  const R = require(path.join(__dirname, "..", "js", "race.js"));
  const tracks = require(path.join(__dirname, "..", "data", "tracks.json"));
  assert.strictEqual(tracks.length, 6);
  const m = cars.find(c => c.id === "rheinwerk_kompakt_2013");
  const st = E.effectiveStats({ modelId: m.id, installedParts: [], condition: { engine: 100, body: 100, interior: 100, paint: 100 } });
  const params = R.carParams(st, m, null);
  assert.strictEqual(params.cls.id, R.classOf(st.powerToWeight).id);
  for (const def of tracks) {
    const track = R.buildTrack(def);
    assert.ok(track.samples.length > 200 && track.length > 1000, def.id);
    const g1 = R.ghostTime(track, params), g2 = R.ghostTime(track, params);
    assert.strictEqual(g1.total, g2.total, "hayalet deterministik olmalı");
    assert.strictEqual(g1.laps.length, track.laps, def.id + " tur sayısı");
    const tg = R.medalTargets(track, g1.total);
    assert.ok(tg.gold < tg.silver && tg.silver < tg.bronze && tg.gold < g1.total && tg.bronze > g1.total);
    assert.strictEqual(R.medalFor(tg, tg.gold - 0.1), "gold"); assert.strictEqual(R.medalFor(tg, tg.bronze + 1), null);
  }
  const opps = R.pickOpponents(cars, params.cls, 5, 3, mm => E.effectiveStats({ modelId: mm.id, installedParts: [], condition: { engine: 100, body: 100, interior: 100, paint: 100 } }));
  assert.strictEqual(opps.length, 5); assert.ok(opps.every(o => o.params.cls.id === params.cls.id));
  // oyuncu girdisiyle ilerleme: gaz basınca hız artar, direksiyonla yön değişir
  const track = R.buildTrack(tracks[0]); const race = R.createRace(track, params, opps, { seed: 1 });
  race.countdown = 0; race.started = true;
  for (let i = 0; i < 120; i++) R.stepRace(race, 1 / 60, { throttle: 1 });
  const me = race.cars[0]; assert.ok(me.speed > 10, "gazla hızlanmalı: " + me.speed);
  const h0 = me.heading; for (let i = 0; i < 30; i++) R.stepRace(race, 1 / 60, { throttle: 1, steer: 1 });
  assert.ok(me.heading !== h0, "direksiyon yön değiştirmeli");
  assert.ok(R.position(race, me) >= 1 && R.position(race, me) <= 6);
});


test("gün/saat: iş saat harcar, günü bitirince yenilenir, 7. gün sonunda hafta biter", () => {
  const s = E.newGame();
  assert.strictEqual(s.day, 1); assert.strictEqual(E.hoursLeft(s), 10);
  const j = E.jobBoard(s).find(x => x.career === "yikama" && !x.levelLocked);
  const r = E.doJob(s, j.id, { approach: "standart" }); assert.ok(r.ok);
  assert.strictEqual(E.hoursLeft(s), 10 - j.hours);
  assert.ok(!E.jobBoard(s).some(x => x.id === j.id), "yapılan iş panodan kalkmalı");
  for (let i = 0; i < 6; i++) { const d = E.advanceDay(s); assert.ok(!d.weekEnded); }
  assert.strictEqual(s.day, 7); assert.strictEqual(E.hoursLeft(s), 10);
  const d7 = E.advanceDay(s); assert.ok(d7.weekEnded); assert.strictEqual(s.week, 2); assert.strictEqual(s.day, 1);
});

test("iş panosu deterministik; yaklaşım seçimi şansı ve saati değiştirir; saat yetmeyince reddedilir", () => {
  const s = E.newGame();
  assert.deepStrictEqual(E.jobBoard(s).map(j => j.id + j.pay), E.jobBoard(s).map(j => j.id + j.pay));
  const j = E.jobBoard(s).find(x => x.career === "yikama" && !x.levelLocked);
  assert.ok(E.successChance(s, j, "ozenli") > E.successChance(s, j, "standart") && E.successChance(s, j, "standart") > E.successChance(s, j, "hizli"));
  assert.strictEqual(E.jobHours(j, "ozenli"), j.hours + 1);
  s.hours = 1; assert.strictEqual(E.doJob(s, j.id, {}).ok, false);
});

test("haftalık görev sayaçları yalnızca başarılı işleri sayar; hafta özeti iş gelirini taşır", () => {
  const s = E.newGame(); let okCount = 0, failCount = 0, guard = 0;
  while ((okCount === 0 || failCount === 0) && guard++ < 60) {
    const j = E.jobBoard(s).find(x => x.career === "yikama" && !x.levelLocked && x.kind === "standard");
    if (!j || E.hoursLeft(s) < E.jobHours(j, "hizli")) { E.advanceDay(s); continue; }
    const wj = E.ws(s).jobs, r = E.doJob(s, j.id, { approach: "hizli" });
    if (r.success) { okCount++; assert.strictEqual(E.ws(s).jobs, wj + 1); } else { failCount++; assert.strictEqual(E.ws(s).jobs, wj, "başarısız iş haftalık sayacı artırmamalı"); }
  }
  assert.ok(okCount > 0 && failCount > 0, "hem başarılı hem başarısız iş görülmeli");
  assert.strictEqual(s.jobStats.done, okCount); assert.strictEqual(s.jobStats.failed, failCount);
  assert.ok(E.ws(s).jobEarned > 0);
  const before = E.ws(s).jobs, earned = E.ws(s).jobEarned;
  let out; do { out = E.advanceDay(s); } while (!out.weekEnded);
  assert.strictEqual(s.lastSummary.jobs, before); assert.strictEqual(s.lastSummary.jobEarned, earned);
  assert.strictEqual(E.ws(s).jobs, 0);
});

test("meslek kilitleri: alet almadan tamir yapılamaz; alet alınca açılır; parça maliyeti peşin düşer", () => {
  const s = E.newGame(); s.balance = 20000;
  const j = E.jobBoard(s).find(x => x.career === "tamir");
  assert.strictEqual(E.doJob(s, j.id, {}).ok, false);
  assert.ok(E.buyTool(s, "takim").ok); assert.strictEqual(s.balance, 20000 - 2500);
  const j2 = E.jobBoard(s).find(x => x.career === "tamir" && !x.levelLocked && x.cost);
  const bal = s.balance; const r = E.doJob(s, j2.id, { approach: "ozenli" }); assert.ok(r.ok);
  assert.strictEqual(s.balance, bal + r.money, "bakiye = önceki + net kazanç (parça düşülmüş)");
  assert.ok(E.lockReason(s, E.careerById.tuning), "tuning için tamir seviye 2 gerekir");
});

test("seviye atlama: XP eşiği aşılınca seviye ve itibar artar; perk kancaları devreye girer", () => {
  const s = E.newGame(); s.balance = 1e6;
  s.careers = { galeri: { xp: 0, level: 0, jobs: 0, earned: 0 } };
  const car = cars.find(c => c.id === "orbis_pico_2019");
  E.buy(s, fresh(car)); const inst = s.cars[0];
  const p0 = E.sellPrice(inst, s);
  s.careers.galeri = { xp: 400, level: 3, jobs: 10, earned: 0 };
  assert.ok(E.sellPrice(inst, s) > p0, "galeri 3: komisyon %4 → satış fiyatı artar");
  s.careers.yikama = { xp: 130, level: 2, jobs: 5, earned: 0 }; inst.condition.paint = 90; E.advanceWeek(s); assert.strictEqual(inst.condition.paint, 90, "yıkama 2: boya yıpranmaz");
  s.careers.test = { xp: 400, level: 3, jobs: 0, earned: 0 }; assert.strictEqual(E.hooks.nitroBonus(s), 1); assert.strictEqual(E.raceFee("liman", "B", s), Math.round(E.raceFee("liman", "B") * 0.75 / 100) * 100);
  s.careers.tuning = { xp: 900, level: 4, jobs: 0, earned: 0 };
  assert.ok(E.compatibleParts(inst, s).some(p => p.id === "ecu_race"), "tuning 4: özel parçalar açılır");
  s.careers.tuning.level = 1; assert.ok(!E.compatibleParts(inst, s).some(p => p.id === "ecu_race"));
  // xp ile gerçek seviye atlama
  const s2 = E.newGame(); s2.balance = 1e6; let ups = 0; const rep0 = s2.reputation;
  for (let d = 0; d < 30 && (s2.careers.yikama || { level: 0 }).level < 2; d++) { for (const j of E.jobBoard(s2).filter(x => x.career === "yikama" && !x.levelLocked)) { const r = E.doJob(s2, j.id, {}); if (r.ok && r.levelUp) ups++; } E.advanceDay(s2); }
  assert.ok(s2.careers.yikama.level >= 2 && ups >= 2 && s2.reputation > rep0, "yıkama ile seviye 2'ye çıkılmalı");
});

test("müşteri sözleşmesi: al, uygun aracı teslim et, bütçe kadar öde; uygunsuz araç reddedilir; süre dolunca düşer", () => {
  const s = E.newGame(); s.balance = 1e6; s.garage.tier = 3;
  const j = E.jobBoard(s).find(x => x.kind === "contract");
  const r = E.doJob(s, j.id, {}); assert.ok(r.ok && s.contracts.length === 1);
  const c = s.contracts[0];
  const good = cars.find(m => !m.restorationOf && m[c.want.type] === c.want.value && m.rarity <= 3);
  const bad = cars.find(m => !m.restorationOf && m[c.want.type] !== c.want.value);
  E.buy(s, fresh(bad)); E.buy(s, fresh(good));
  assert.ok(E.contractMatch(s, c, s.cars[0]), "uygunsuz araç reddedilmeli");
  const bal = s.balance; const d = E.deliverContract(s, c.id, s.cars[1].vin);
  assert.ok(d.ok, d.reason); assert.strictEqual(s.balance, bal + c.budget); assert.strictEqual(s.contracts.length, 0); assert.strictEqual(s.cars.length, 1);
  assert.ok(s.jobStats.delivered === 1 && s.careers.galeri.xp > 0);
  // süre dolması
  const s3 = E.newGame(); const j3 = E.jobBoard(s3).find(x => x.kind === "contract"); E.doJob(s3, j3.id, {});
  for (let i = 0; i < 5; i++) E.advanceDay(s3);
  assert.strictEqual(s3.contracts.length, 0, "sözleşme süresi dolunca kalkmalı");
});

test("şoför işi: kendi araç gerekir, km ve yıpranma ekler, lüks araç daha çok kazandırır", () => {
  const s = E.newGame(); s.balance = 1e6; s.garage.tier = 3;
  assert.ok(E.lockReason(s, E.careerById.sofor));
  const cheap = cars.find(c => c.id === "orbis_pico_2019"), lux = cars.find(c => c.id === "shinsei_ryu_2018");
  E.buy(s, fresh(cheap)); E.buy(s, fresh(lux));
  const j = E.jobBoard(s).find(x => x.kind === "drive" && x.tpl.id === "kurye");
  assert.ok(j, "kurye işi panoda olmalı");
  const km0 = s.cars[0].mileageKm; const r1 = E.doJob(s, j.id, { vin: s.cars[0].vin, approach: "ozenli" }); assert.ok(r1.ok, r1.reason);
  assert.strictEqual(s.cars[0].mileageKm, km0 + j.km);
  const s2 = E.newGame(); s2.balance = 1e6; s2.garage.tier = 3; E.buy(s2, fresh(lux));
  const j2 = E.jobBoard(s2).find(x => x.kind === "drive" && x.tpl.id === "kurye");
  const r2 = E.doJob(s2, j2.id, { vin: s2.cars[0].vin, approach: "ozenli" });
  if (r1.success && r2.success) assert.ok(r2.money > r1.money, "lüks araç primi: " + r2.money + " > " + r1.money);
});

test("test pilotu: yarışsız kilitli; aktif test açılır; hedef altı tur ödeme, üstü kısmi", () => {
  const s = E.newGame(); s.balance = 1e6;
  assert.ok(E.lockReason(s, E.careerById.test));
  s.raceStats.races = 1;
  const j = E.jobBoard(s).find(x => x.kind === "trial"); assert.ok(j, "test işi olmalı");
  const r = E.doJob(s, j.id, {}); assert.ok(r.ok && r.trial && r.trial.targetLap > 0, JSON.stringify(r));
  const bal = s.balance; const done = E.completeTrial(s, r.trial.targetLap - 0.5); assert.ok(done.success); assert.ok(s.balance > bal);
  let j2 = E.jobBoard(s).find(x => x.kind === "trial"); while (!j2) { E.advanceDay(s); j2 = E.jobBoard(s).find(x => x.kind === "trial"); }
  const r2 = E.doJob(s, j2.id, {}); const bal2 = s.balance;
  const fail = E.completeTrial(s, r2.trial.targetLap + 5); assert.ok(!fail.success); assert.ok(s.balance - bal2 < done.money);
  const s4 = E.newGame(); s4.raceStats.races = 1; const j4 = E.jobBoard(s4).find(x => x.kind === "trial"); const r4 = E.doJob(s4, j4.id, { auto: true }); assert.ok(r4.ok && r4.success !== undefined, "WebGL yoksa otomatik çözülür");
});

test("3B iş oturumu: startJob saat harcar; finishJob kaliteye göre öder; mükemmel iş daha çok, düşük kalite kısmi, yarıda bırakma ceza", () => {
  const s = E.newGame(); s.balance = 50000;
  const j = E.jobBoard(s).find(x => x.career === "yikama" && !x.levelLocked); assert.strictEqual(E.sceneFor(j), "wash");
  const h0 = E.hoursLeft(s), st = E.startJob(s, j.id, { approach: "ozenli" }); assert.ok(st.ok, JSON.stringify(st));
  assert.ok(s.activeJob && s.activeJob.scene === "wash" && s.activeJob.timeBudget >= 20 && E.hoursLeft(s) === h0 - E.jobHours(j, "ozenli"));
  assert.strictEqual(E.startJob(s, j.id, {}).ok, false, "aynı anda ikinci iş açılmaz");
  const b0 = s.balance, r = E.finishJob(s, { quality: 1 }); assert.ok(r.ok && r.success && r.perfect && r.stars === 5 && s.activeJob === null);
  const payPerfect = r.pay; assert.ok(payPerfect >= Math.round(j.pay * 1.08 * 1.2), "mükemmel iş en az ×1,2 öder: " + payPerfect + " vs " + j.pay);
  assert.strictEqual(s.balance - b0, r.money);
  // orta kalite
  const j2 = E.jobBoard(s).find(x => x.career === "yikama" && !x.levelLocked && !s.takenJobs.includes(x.id)); assert.ok(j2);
  E.startJob(s, j2.id, { approach: "standart" }); const r2 = E.finishJob(s, { quality: 0.6 }); assert.ok(r2.success && r2.stars === 3 && r2.pay < Math.round(j2.pay * 1.1) && r2.pay >= Math.round(j2.pay * 1.0));
  // düşük kalite = başarısız, %25
  let j3 = E.jobBoard(s).find(x => x.career === "yikama" && !x.levelLocked && !s.takenJobs.includes(x.id)); while (!j3) { E.advanceDay(s); j3 = E.jobBoard(s).find(x => x.career === "yikama" && !x.levelLocked); }
  E.startJob(s, j3.id, {}); const r3 = E.finishJob(s, { quality: 0.2 }); assert.ok(!r3.success && r3.pay === Math.round(j3.pay * 0.25) && r3.stars <= 2);
  // yarıda bırakma: ödeme yok, itibar düşer
  let j4 = E.jobBoard(s).find(x => x.career === "yikama" && !x.levelLocked && !s.takenJobs.includes(x.id)); while (!j4) { E.advanceDay(s); j4 = E.jobBoard(s).find(x => x.career === "yikama" && !x.levelLocked); }
  const rep = s.reputation; E.startJob(s, j4.id, {}); const r4 = E.abandonJob(s); assert.ok(r4.aborted && r4.pay === 0 && s.reputation < rep && s.jobStats.failed >= 2);
  // sahnesiz işler (sözleşme, test eğitmenliği) startJob'u reddeder
  s.raceStats.races = 1; const contract = E.jobBoard(s).find(x => x.kind === "contract"); if (contract) assert.strictEqual(E.startJob(s, contract.id, {}).auto, true);
});

test("sahne eşlemesi: her meslek şablonunun bir sahnesi var (sözleşme ve test pilotu hariç); boya işine hedef renk, sürüş işine rota atanır", () => {
  const seen = {};
  E.CAREERS.forEach(def => def.templates.forEach(t => { const sc = E.sceneFor({ career: def.id, kind: t.kind || "standard", tpl: t }); seen[def.id + "/" + t.id] = sc; if (t.kind !== "contract" && t.kind !== "trial" && def.id !== "test") assert.ok(sc, def.id + "/" + t.id + " sahnesiz"); }));
  assert.strictEqual(seen["galeri/ilan"], "photo"); assert.strictEqual(seen["galeri/konsinye"], "showroom"); assert.strictEqual(seen["ekspertiz/katalog"], "photo"); assert.strictEqual(seen["cekici/yol"], "drive"); assert.strictEqual(seen["tuning/turbo"], "dyno");
  const s = E.newGame(); s.balance = 1e6; s.tools = ["kabin"];
  let jb = E.jobBoard(s).find(x => x.career === "boya" && !x.levelLocked); const st = E.startJob(s, jb.id, {}); assert.ok(st.ok && /^#[0-9a-f]{6}$/.test(st.session.paintTo)); E.abandonJob(s);
  // Şoför: kendi araç gerekir; rota kontrol noktaları artan, hedef süre pozitif
  const m = E.catalog.find(x => x.body === "sedan" && x.rarity <= 2); const car = E.buy(s, { id: "t", channel: "galeri", model: m, inst: { condition: { engine: 100, body: 100, interior: 100, paint: 100 }, mileageKm: 0 }, price: 1 }).inst;
  let jd = E.jobBoard(s).find(x => x.kind === "drive" && E.eligibleDriveCars(s, x).length); let guard = 0; while (!jd && guard++ < 10) { E.advanceDay(s); jd = E.jobBoard(s).find(x => x.kind === "drive" && E.eligibleDriveCars(s, x).length); }
  assert.ok(jd, "sürüş işi bulunmalı");
  const sd = E.startJob(s, jd.id, { vin: car.vin }); assert.ok(sd.ok, JSON.stringify(sd));
  const rt = sd.session.route; assert.ok(rt && rt.trackId && rt.checkpoints.length >= 3 && rt.targetTime > 10 && rt.checkpoints.every((c, i) => i === 0 || c > rt.checkpoints[i - 1]));
  const q1 = E.driveQuality(sd.session, { time: rt.targetTime * 0.9, walls: 0, hbTime: 0 }), q2 = E.driveQuality(sd.session, { time: rt.targetTime * 1.2, walls: 6, hbTime: 4 });
  assert.ok(q1.quality === 1 && q2.quality < 0.7 && q2.quality > 0, JSON.stringify([q1, q2]));
  const km0 = car.mileageKm, fin = E.finishJob(s, q1); assert.ok(fin.success && car.mileageKm > km0 && fin.pay > 0);
  // Çekici: araç yoksa kiralık kamyon; yükleme noktası olan rota
  const s2 = E.newGame(); s2.balance = 1e5; const jt = E.jobBoard(s2).find(x => x.career === "cekici" && x.tpl.id === "yol") || E.jobBoard(s2).find(x => x.career === "cekici" && !x.levelLocked);
  const stt = E.startJob(s2, jt.id, {}); assert.ok(stt.ok && stt.session.rental && stt.session.vehicleModelId, JSON.stringify(stt));
  if (jt.tpl.route && jt.tpl.route.pickup) assert.strictEqual(stt.session.route.pickupAt, jt.tpl.route.pickup);
  const b = s2.balance, ft = E.finishJob(s2, { quality: 0.8 }); assert.ok(ft.success && s2.balance - b === ft.pay + ft.tip - 300, "kiralama düşülür");
});

test("çarpışma fiziği: arkadan çarpma momentum aktarır, araçlar birbirine takılı kalmaz; kafa kafaya büyük hasar ve savrulma; hasar performansı düşürür; duvar darbesi hasar verir", () => {
  const track = RaceMod.buildTrack(tracksData[5]);
  const P = (mass) => ({ topSpeed: 50, accel: 8, brake: 14, turn: 2.2, grip: 1.0, driftEase: 0.7, mass: mass || 1400, nitroMax: 3, cls: RaceMod.CLASSES[2], pw: 0.2, length: 4.4, widthM: 1.9 });
  const mk = () => { const r = RaceMod.createRace(track, P(), [{ name: "o", params: P(), aggr: 0.8, err: 0 }], { seed: 1 }); r.countdown = 0; r.started = true; r.cars[1].isPlayer = true; r.cars[1].ai = null; return r; };
  const s0 = track.samples[0], put = (c, back, lat, head, spd) => { c.x = s0.x - Math.cos(s0.heading) * back - Math.sin(s0.heading) * lat; c.z = s0.z - Math.sin(s0.heading) * back + Math.cos(s0.heading) * lat; c.heading = head; c.speed = spd; c.vx = Math.cos(head) * spd; c.vz = Math.sin(head) * spd; };
  // Arkadan çarpma
  let race = mk(), a = race.cars[0], b = race.cars[1]; put(a, 20, 0, s0.heading, 25); put(b, 0, 0, s0.heading, 5);
  let stuck = 0, minD = 1e9, bPeak = 0;
  for (let i = 0; i < 60 * 4; i++) { RaceMod.stepRace(race, 1 / 60, { throttle: 1 }); const h = RaceMod.obbHit(a, b); if (h && h.overlap > 0.25) stuck++; minD = Math.min(minD, Math.hypot(a.x - b.x, a.z - b.z)); bPeak = Math.max(bPeak, b.speed); }
  const crash = race.events.find(e => e.type === "crash");
  assert.ok(crash && crash.mag > 10, "çarpışma olayı ve kapanma hızı: " + JSON.stringify(crash));
  assert.ok(bPeak > 15, "öndeki araç itilerek hızlanmalı (momentum): " + bPeak);
  assert.strictEqual(stuck, 0, "araçlar iç içe takılı kalmamalı");
  assert.ok(minD >= 4.2, "merkezler en az araç boyu kadar ayrı kalır: " + minD);
  assert.ok(a.damage > 10 && b.damage > 10 && a.damageFront > 0 && b.damageRear > 0, "hasar uçlara göre işlenir");
  assert.ok(a.damage <= 100 && b.damage <= 100);
  // Kafa kafaya (hafif açıyla): büyük hasar, savrulma; sonra ayrılırlar
  race = mk(); a = race.cars[0]; b = race.cars[1]; put(a, 0, 0, s0.heading, 15); put(b, -14, 0.8, s0.heading + Math.PI - 0.15, 15);
  let maxYaw = 0; for (let i = 0; i < 60 * 3; i++) { RaceMod.stepRace(race, 1 / 60, { throttle: 0 }); maxYaw = Math.max(maxYaw, Math.abs(a.yaw), Math.abs(b.yaw)); }
  const head = race.events.filter(e => e.type === "crash").sort((x, y) => y.mag - x.mag)[0];
  assert.ok(head && head.mag > 20 && a.damage >= 20 && b.damage >= 20, "kafa kafaya büyük darbe: " + JSON.stringify(head));
  assert.ok(maxYaw > 0.3, "merkez dışı darbe savrulma üretir: " + maxYaw);
  assert.ok(!RaceMod.obbHit(a, b) || RaceMod.obbHit(a, b).overlap < 0.25, "çarpışma sonrası iç içe değiller");
  // Hasar performansı düşürür: hasarsız vs %100 hasarlı araç aynı sürede daha kısa yol alır
  const run = (dmg) => { const r = RaceMod.createRace(track, P(), [], { seed: 2 }); r.countdown = 0; r.started = true; r.cars[0].damage = dmg; for (let i = 0; i < 60 * 6; i++) RaceMod.stepRace(r, 1 / 60, { throttle: 1 }); return r.cars[0].dist; };
  assert.ok(run(100) < run(0) * 0.9, "hasarlı araç yavaş: " + run(100) + " vs " + run(0));
  // Duvar darbesi: yan hızla duvara giden araç hasar alır, olay üretir, duvarın içinden geçmez
  race = mk(); a = race.cars[0]; put(a, 0, 0, s0.heading + 0.6, 20); race.cars.splice(1, 1);
  for (let i = 0; i < 60 * 2; i++) RaceMod.stepRace(race, 1 / 60, { throttle: 0.5 });
  const wall = race.events.find(e => e.type === "wall" && e.dmg > 0);
  assert.ok(wall && a.damage > 0, "duvar hasarı: " + JSON.stringify(wall));
  assert.ok(Math.abs(RaceMod.lateral(track, a.idx, a.x, a.z)) <= track.width / 2 + 2.2 - 1.9 * 0.45 + 0.05, "araç duvarın içine girmez");
  // Hasar sınırı ve fonksiyon
  assert.strictEqual(RaceMod.damageFor(1, 1), 0); assert.ok(RaceMod.damageFor(40, 1) === 25 && RaceMod.damageFor(10, 2) > RaceMod.damageFor(10, 1));
});

test("teslimat modu (yarış motoru): kontrol noktaları sırayla geçilir, yükleme durağında durmadan devam edilmez, yüklenince araç ağırlaşır", () => {
  const track = RaceMod.buildTrack(tracksData[0]);
  const p = { topSpeed: 50, accel: 8, brake: 14, turn: 2.2, grip: 1.0, driftEase: 0.7, mass: 1400, nitroMax: 3, cls: RaceMod.CLASSES[2], pw: 0.2, length: 4.4, widthM: 1.9 };
  function run(stopAtPickup) {
    const race = RaceMod.createRace(track, p, [], { seed: 3, delivery: { checkpoints: [0.25, 0.5, 0.75, 1.0], pickupAt: 0.5, targetTime: 120 } });
    const c = race.cars[0]; c.isPlayer = false; c.ai = { look: 14, lateralTarget: 0, wobble: 0, nextWobble: 0, drsTimer: 0 }; c.meta = { name: "bot", aggr: 0.85, err: 0 };
    race.countdown = 0; race.started = true; let steps = 0;
    while (!race.finished && steps++ < 60 * 300) {
      const d = race.delivery, dist = Math.hypot(c.x - d.pickupPos.x, c.z - d.pickupPos.z), n = track.samples.length, prog = c.lap + c.idx / n, ahead = (d.pickupAt - prog + 1) % 1;
      if (stopAtPickup && !d.loaded && ahead < 0.12 && dist < 150) {
        RaceMod.stepRace(race, 1 / 60, {}); const target = Math.max(0.8, Math.min(30, dist / 5));
        c.isPlayer = true; RaceMod.stepRace(race, 1 / 60, c.speed > target ? { brake: 1, steer: c.steer } : { throttle: 0.4, steer: c.steer }); c.isPlayer = false;
      } else RaceMod.stepRace(race, 1 / 60, {});
    }
    return race;
  }
  const ok = run(true), ev = ok.events.filter(e => e.type !== "wall").map(e => e.type + (e.k !== undefined ? e.k : ""));
  assert.ok(ok.finished && ok.delivery.loaded, "yüklü teslimat bitmeli");
  assert.deepStrictEqual(ev, ["checkpoint0", "pickup", "checkpoint1", "checkpoint2", "checkpoint3"]);
  assert.ok(ok.cars[0].p.accel < p.accel && ok.cars[0].p.topSpeed < p.topSpeed, "yüklüyken ağırlaşır");
  assert.ok(ok.results && ok.results[0].time === ok.cars[0].finishTime);
  const no = run(false); assert.ok(!no.delivery.loaded && no.delivery.next <= 1 && !no.finished && no.delivery.missedPickup !== undefined, "durmadan geçen bot yüklenemez ve bitiremez");
  // Ağır başlayan nakliye (pickup yok): kontrol noktaları doğrudan
  const heavy = RaceMod.createRace(track, p, [], { seed: 5, delivery: { checkpoints: [0.5, 1.0, 1.5], heavy: true } });
  assert.ok(heavy.cars[0].p.accel < p.accel && heavy.delivery.loaded && heavy.laps === 99);
});

test("dükkân: seviye 5 gerekir, açılınca haftalık gelir eklenir; kendi aracına hizmet perk ile açılır", () => {
  const s = E.newGame(); s.balance = 1e6;
  assert.strictEqual(E.openBusiness(s, "yikama").ok, false);
  s.careers.yikama = { xp: 2000, level: 5, jobs: 60, earned: 0 };
  assert.ok(E.openBusiness(s, "yikama").ok); assert.strictEqual(E.businessIncome(s), 2000); assert.ok(E.weeklyIncome(s) >= 2400);
  assert.strictEqual(E.openBusiness(s, "yikama").ok, false, "ikinci kez açılmaz");
  const car = cars.find(c => c.id === "orbis_pico_2019"); E.buy(s, fresh(car)); s.cars[0].condition.paint = 50;
  assert.ok(E.ownServices(s).some(x => x.id === "detay"));
  const r = E.doOwnService(s, "detay", s.cars[0].vin); assert.ok(r.ok); assert.strictEqual(s.cars[0].condition.paint, 65);
  assert.strictEqual(E.doOwnService(s, "servis", s.cars[0].vin).ok, false, "tamir 3 yoksa motor servisi yok");
});

test("ekonomi simülasyonu: 40 hafta işler + yarışlarla oynayan bot iflas etmiyor ve ilerliyor", () => {
  const s = E.newGame();
  for (let w = 0; w < 40; w++) {
    const mk = E.generateMarket(s);
    const aff = mk.filter(l => l.channel !== "proje" && l.price <= s.balance * 0.6 && E.freeSlots(s) > 0).sort((a, b) => b.model.engine.hp / b.model.weightKg - a.model.engine.hp / a.model.weightKg)[0];
    if (aff) E.buy(s, aff);
    for (let d = 0; d < 7; d++) {
      // Alet al, işleri yap (en kazançlı önce), yarış/etkinlik
      if (s.balance > 6000 && !(s.tools || []).includes("takim")) E.buyTool(s, "takim");
      let board = E.jobBoard(s).filter(j => !j.locked && !j.levelLocked && j.kind !== "contract" && j.kind !== "trial" && j.kind !== "drive").sort((a, b) => b.pay / Math.max(1, b.hours) - a.pay / Math.max(1, a.hours));
      for (const j of board) { if (E.hoursLeft(s) < E.jobHours(j, "standart")) continue; E.doJob(s, j.id, { approach: "ozenli" }); }
      if (d === 0) for (const c of s.cars) { for (const ev of E.weekEvents(s)) { if (ev.locked) continue; const r = E.enterEvent(s, c.vin, ev.event.id); if (r.ok) break; } }
      E.checkQuests(s); E.checkAchievements(s);
      E.advanceDay(s);
    }
    if (s.cars.length >= E.garageTier(s).slots) { const worst = s.cars.slice().sort((a, b) => E.marketValue(a) - E.marketValue(b))[0]; E.sell(s, worst.vin); }
  }
  assert.ok(s.balance > 0, "bakiye negatif: " + s.balance);
  assert.ok(s.reputation > 40, "itibar ilerlemeli: " + s.reputation);
  assert.ok(s.jobStats.done > 100, "bot iş yapmış olmalı: " + s.jobStats.done);
  results.push(["INFO", "40 hafta sonu: bakiye " + E.fmt(s.balance) + ", itibar " + s.reputation + ", araç " + s.cars.length + ", unvan: " + E.careerTitle(s).title + ", iş " + s.jobStats.done + " (başarısız " + s.jobStats.failed + "), iş geliri " + E.fmt(s.jobStats.earned) + ", meslekler " + JSON.stringify(Object.fromEntries(Object.entries(s.careers).map(([k, v]) => [k, v.level])))]);
});

test("iş görüşmesi: 3 soru, doğru cevapla işe alım, aynı gün tekrar yok, mesai ve terfi", () => {
  const s = E.newGame();
  const iv = E.interviewStart(s, "lastik"); assert.ok(iv.ok, iv.reason); assert.strictEqual(iv.questions.length, 3);
  iv.questions.forEach(q => assert.strictEqual(q.opts.length, 3));
  const wrong = s.activeInterview.qs.map(q => (q.correct + 1) % 3);
  const r0 = E.interviewFinish(s, wrong); assert.strictEqual(r0.hired, false);
  assert.strictEqual(E.interviewStart(s, "lastik").ok, false, "aynı gün tekrar görüşme olmamalı");
  s.day = (s.day || 1) + 1; s.hours = 10;
  E.interviewStart(s, "lastik"); const right = s.activeInterview.qs.map(q => q.correct);
  const r1 = E.interviewFinish(s, right); assert.ok(r1.hired); assert.strictEqual(r1.rankName, "Stajyer");
  // tamir aracı gerektirir ama işveren alet sağlar
  const iv2 = E.interviewStart(s, "tamir"); assert.ok(iv2.ok, iv2.reason); E.interviewFinish(s, s.activeInterview.qs.map(q => q.correct));
  assert.ok(E.jobBoard(s).filter(j => j.career === "tamir").every(j => !j.locked), "çalışan için tamir işleri açık olmalı");
  const before = s.balance; s.hours = 10; const sh = E.doShift(s, "lastik"); assert.ok(sh.ok, sh.reason); assert.ok(s.balance > before);
  assert.strictEqual(E.doShift(s, "lastik").ok, false, "günde bir mesai");
  const emp = s.employment.lastik; emp.jobs = 3; emp.qsum = 2.7; s.day++; s.hours = 10;
  const j = E.jobBoard(s).find(x => x.career === "lastik" && !x.levelLocked); assert.ok(j);
  const st = E.startJob(s, j.id, "standard"); assert.ok(st.ok !== false, JSON.stringify(st));
  const fin = E.finishJob(s, { quality: 0.9 }); assert.ok(fin.promoted && fin.promoted.rankName === "Eleman", JSON.stringify(fin.promoted));
  assert.ok(E.employmentInfo(s, "lastik").bonus === 20);
  assert.ok(E.quitJob(s, "tamir").ok && !s.employment.tamir);
});

for (const [st, name] of results) console.log(st.padEnd(5), name);
const fails = results.filter(r => r[0] === "FAIL").length;
console.log(`\n${results.filter(r => r[0] === "PASS").length} geçti, ${fails} başarısız`);
process.exit(fails ? 1 : 0);
