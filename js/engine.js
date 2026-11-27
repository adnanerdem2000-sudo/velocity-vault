/* Velocity Vault — alan mantığı (Domain). Tarayıcıdan ve Node'dan bağımsız, saf JS.
   Hiçbir araç burada tanımlı değildir; katalog, parçalar ve setler dışarıdan verilir.
   Sistemler: pazar (galeri, ikinci el + pazarlık, hasarlı, özel satış), müzayede, piyasa trendleri,
   modifiye + parça deposu, restorasyon, etkinlik takvimi (9 tür), haftalık görevler, başarımlar,
   kariyer kilitleri, garaj kademeleri + dekor, koleksiyon setleri, kayıt/yükleme (şema v3). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.VV = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var SAVE_VERSION = 4;
  var DAY_HOURS = 10, DAYS_PER_WEEK = 7, EVENT_HOURS = 2;
  var GARAGE_TIERS = [
    { tier: 1, name: "Mahalle garajı", slots: 4, price: 0, rep: 0 },
    { tier: 2, name: "Depo garaj", slots: 10, price: 45000, rep: 0 },
    { tier: 3, name: "Koleksiyon hangarı", slots: 24, price: 250000, rep: 250 }
  ];
  var RARITY = ["", "Yaygın", "Nadir", "Çok nadir", "Koleksiyonluk", "Efsanevi"];
  var CAREER = [
    { rep: 0, title: "Yeni başlayan otomobil tutkunu" },
    { rep: 40, title: "Garaj sahibi" },
    { rep: 120, title: "Modifiye uzmanı" },
    { rep: 250, title: "Yarış pilotu" },
    { rep: 500, title: "Araç tüccarı" },
    { rep: 900, title: "Koleksiyoncu" },
    { rep: 1500, title: "Nadir otomobil uzmanı" },
    { rep: 2600, title: "Otomobil dünyasının tanınan ismi" }
  ];
  var UNLOCKS = [
    { id: "pazarlik", name: "İkinci elde pazarlık", rep: 0 },
    { id: "muzayede", name: "Müzayede evi", rep: 40 },
    { id: "dekor", name: "Garaj dekorasyonu", rep: 40 },
    { id: "pro_etkinlik", name: "Pro ve Süper sınıf etkinlikler", rep: 120 },
    { id: "hangar", name: "Koleksiyon hangarı", rep: 250 },
    { id: "ozel_satis", name: "Özel satış ilanları", rep: 250 },
    { id: "efsane", name: "Efsane dragı", rep: 500 },
    { id: "muzayede_plus", name: "Müzayedede 3. lot", rep: 900 }
  ];
  var RESTORATION_STAGES = [
    "Durum incelemesi", "Mekanik arıza tespiti", "Parça tedariki", "Motor ve mekanik onarım",
    "Gövde onarımı", "Boya ve iç mekân", "Yol testi", "Koleksiyona kabul"
  ];
  var DEALER_CUT = 0.08;
  var DECOR = {
    floor: [{ id: "beton", name: "Beton", price: 0 }, { id: "karo", name: "Damalı karo", price: 8000 }, { id: "epoksi", name: "Epoksi parlak", price: 20000 }, { id: "parke", name: "Ahşap parke", price: 30000 }],
    wall: [{ id: "siva", name: "Sıva", price: 0 }, { id: "tugla", name: "Tuğla", price: 6000 }, { id: "metal", name: "Metal panel", price: 15000 }, { id: "galeri", name: "Galeri beyazı", price: 25000 }],
    light: [{ id: "gunduz", name: "Gündüz", price: 0 }, { id: "sicak", name: "Sıcak spot", price: 5000 }, { id: "gece", name: "Gece mavisi", price: 9000 }, { id: "neon", name: "Neon", price: 18000 }],
    props: [{ id: "tezgah", name: "Tezgâh ve dolap", price: 0 }, { id: "lastik", name: "Lastik yığını", price: 0 }, { id: "bayrak", name: "Yarış bayrakları", price: 3000 }, { id: "bitki", name: "Bitkiler", price: 2500 }, { id: "lift", name: "Araç lifti", price: 12000 }, { id: "platform", name: "Döner sergi platformu", price: 40000, needTier: 2 }]
  };
  var NPC_BIDDERS = ["Koleksiyoncu K.", "Galeri Yıldız", "Anonim telefon teklifi", "Dr. Arslan", "Pist Garajı", "Bay Rotary", "Lale Hanım"];

  // Deterministik RNG (mulberry32): aynı hafta aynı pazarı üretir.
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash(str) { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function round(v) { return Math.round(v); }
  function fmt(n) { return "₺" + Math.round(n).toLocaleString("tr-TR"); }

  function createEngine(catalog, parts, collections) {
    // Perk kancaları: meslek sistemi (careers.js) bunları geçersiz kılar; varsayılanlar nötrdür.
    var hooks = {
      dealerCut: function () { return DEALER_CUT; },
      haggleFlexBonus: function () { return 0; },
      usedListingsExtra: function () { return 0; },
      projectPriceMul: function () { return 1; },
      impoundLot: function () { return false; },
      maintenanceMul: function () { return 1; },
      partsPriceMul: function () { return 1; },
      laborFree: function () { return false; },
      paintCostMul: function () { return 1; },
      restorationStageMul: function () { return 1; },
      raceFeeMul: function () { return 1; },
      racePrizeMul: function () { return 1; },
      nitroBonus: function () { return 0; },
      paintDecay: function () { return true; },
      showScoreBonus: function () { return 0; },
      weeklyExtraIncome: function () { return 0; },
      partAllowed: function (state, p) { return !p.requires; },
      onWeek: function () {}
    };
    var models = {}, partsById = {};
    catalog.forEach(function (m) { models[m.id] = m; });
    parts.forEach(function (p) { partsById[p.id] = p; });

    function model(inst) { return models[inst.modelId]; }
    function baseModelId(m) { return m.restorationOf || m.id; }
    function isEV(m) { return m.engine.type === "elektrik"; }
    function emptyWeekStats() { return { bought: 0, boughtUsed: 0, boughtCategories: [], sold: 0, events: 0, won: 0, partsInstalled: 0, painted: 0, restoreStages: 0, haggled: 0, auctionBids: 0, auctionWon: 0, showEntered: 0, jobs: 0, jobsByCareer: {}, delivered: 0, trials: 0, jobEarned: 0 }; }

    function newGame() {
      return {
        version: SAVE_VERSION, balance: 30000, week: 1, day: 1, hours: DAY_HOURS, reputation: 0,
        garage: { tier: 1, decor: { floor: "beton", wall: "siva", light: "gunduz", props: ["tezgah", "lastik"] }, owned: {} },
        cars: [], nextVin: 1, seed: 7,
        completedCollections: [], savedDesigns: [], log: [],
        stats: { bought: 0, sold: 0, racesWon: 0, restored: 0, events: 0, auctionsWon: 0, haggles: 0, hagglesWon: 0, partsInstalled: 0, questsDone: 0, moneyEarned: 0 },
        weekStats: emptyWeekStats(), partsInventory: [], auction: null, haggled: {}, questsDone: [], achievements: [], takenListings: [], lastSummary: null,
        medals: {}, raceStats: { races: 0, wins: 0, podiums: 0, bestTimes: {} },
        careers: {}, contracts: [], takenJobs: [], businesses: [], tools: [], jobStats: { done: 0, failed: 0, earned: 0, tips: 0, delivered: 0, byCareer: {} }, lastJob: null, dayStats: { earned: 0, jobs: 0 }
      };
    }

    function garageTier(state) { return GARAGE_TIERS[state.garage.tier - 1]; }
    function hoursLeft(state) { return state.hours === undefined ? DAY_HOURS : state.hours; }
    function spendHours(state, h) { if (hoursLeft(state) < h) return false; state.hours = hoursLeft(state) - h; return true; }
    function freeSlots(state) { return garageTier(state).slots - state.cars.length; }
    function isUnlocked(state, id) { var u = UNLOCKS.find(function (x) { return x.id === id; }); return !u || state.reputation >= u.rep; }
    function unlocks(state) { return UNLOCKS.map(function (u) { return { id: u.id, name: u.name, rep: u.rep, unlocked: state.reputation >= u.rep }; }); }
    function ws(state) { if (!state.weekStats) state.weekStats = emptyWeekStats(); return state.weekStats; }

    function avgCondition(inst) {
      var c = inst.condition;
      return (c.engine + c.body + c.interior + c.paint) / 4;
    }

    function effectiveStats(inst) {
      var m = model(inst);
      var hpMul = 1, tqMul = 1, weight = m.weightKg, handling = m.perf.handling,
          braking = m.perf.braking, accelAdj = 0;
      inst.installedParts.forEach(function (pid) {
        var p = partsById[pid]; if (!p) return;
        var d = p.statDeltas;
        if (d.hp) hpMul += d.hp;
        if (d.torqueNm) tqMul += d.torqueNm;
        if (d.weightKg) weight += d.weightKg;
        if (d.handling) handling += d.handling;
        if (d.braking) braking += d.braking;
        if (d.accel) accelAdj += d.accel;
      });
      var condF = 0.6 + 0.4 * (inst.condition.engine / 100); // bozuk motor güç vermez
      var hp = m.engine.hp * hpMul * condF;
      var ratio0 = m.engine.hp / m.weightKg, ratio1 = hp / weight;
      var accel = m.perf.accel0to100 * Math.pow(ratio0 / ratio1, 0.6) + accelAdj;
      var top = m.perf.topSpeedKmh * Math.pow(hpMul, 0.25);
      return {
        hp: round(hp), torqueNm: round(m.engine.torqueNm * tqMul),
        weightKg: round(weight), handling: round(clamp(handling, 0, 100)),
        braking: round(clamp(braking, 0, 100)), accel0to100: Math.round(accel * 10) / 10,
        topSpeedKmh: round(top), powerToWeight: Math.round(hp / weight * 1000) / 1000
      };
    }

    function partsValue(inst) {
      return inst.installedParts.reduce(function (s, pid) { return s + (partsById[pid] ? partsById[pid].price : 0); }, 0);
    }

    // ---- Piyasa trendleri: her hafta bir sıcak, bir soğuk etiket ----
    var TREND_POOL = (function () {
      var cats = {}, brands = {}, eras = {};
      catalog.forEach(function (m) { if (m.restorationOf) return; cats[m.category] = 1; brands[m.brand] = 1; eras[m.era] = 1; });
      var pool = [];
      Object.keys(cats).forEach(function (c) { if (c !== "Restorasyon") pool.push({ type: "category", value: c }); });
      Object.keys(brands).forEach(function (b) { pool.push({ type: "brand", value: b }); });
      Object.keys(eras).forEach(function (e) { pool.push({ type: "era", value: e }); });
      return pool.sort(function (a, b) { return (a.type + a.value) < (b.type + b.value) ? -1 : 1; });
    })();
    function trendLabel(t) { return t.type === "era" ? (t.value.replace("s", "") + "'ler") : t.value + (t.type === "brand" ? " araçları" : " sınıfı"); }
    function trends(state) {
      if (!state || typeof state.week !== "number") return [];
      var r = rng(state.seed * 31 + state.week * 101 + 9);
      var a = TREND_POOL[Math.floor(r() * TREND_POOL.length)], b = TREND_POOL[Math.floor(r() * TREND_POOL.length)];
      if (b === a) b = TREND_POOL[(TREND_POOL.indexOf(a) + 7) % TREND_POOL.length];
      var hot = 1.12 + r() * 0.18, cold = 0.82 + r() * 0.08;
      return [
        { type: a.type, value: a.value, mult: Math.round(hot * 100) / 100, label: trendLabel(a), text: trendLabel(a) + " talep görüyor (+" + Math.round((hot - 1) * 100) + "%)" },
        { type: b.type, value: b.value, mult: Math.round(cold * 100) / 100, label: trendLabel(b), text: trendLabel(b) + " değer kaybediyor (−" + Math.round((1 - cold) * 100) + "%)" }
      ];
    }
    function trendFactor(m, ctx) {
      var tr = Array.isArray(ctx) ? ctx : trends(ctx);
      var f = 1;
      tr.forEach(function (t) {
        var v = t.type === "category" ? m.category : t.type === "brand" ? m.brand : m.era;
        if (v === t.value) f *= t.mult;
      });
      return f;
    }

    // Piyasa değeri hesaplanır, saklanmaz. ctx: state (trendler için) veya trend listesi; yoksa trendsiz.
    function marketValue(inst, ctx) {
      var m = model(inst);
      var cond = avgCondition(inst);
      var condF = 0.25 + 0.75 * (cond / 100);
      var mileF = Math.max(0.7, 1 - inst.mileageKm / 400000);
      var rarityDemand = 1 + (m.rarity - 1) * 0.04;
      var value = m.baseValue * condF * mileF * rarityDemand;
      var original = inst.installedParts.length === 0;
      if (original && cond >= 90 && m.collectorValue > m.baseValue) {
        // Orijinal ve iyi durumdaki araç koleksiyon değerine yaklaşır.
        var t = (cond - 90) / 10;
        value = Math.max(value, m.collectorValue * (0.85 + 0.15 * t) * mileF);
      } else {
        value += partsValue(inst) * 0.5; // modifiye masrafının yarısı geri gelir
      }
      if (ctx) value *= trendFactor(models[baseModelId(m)] || m, ctx);
      return round(value);
    }

    function makeInstance(state, m, condition, mileage, paint) {
      var inst = {
        vin: "VV-" + String(state.nextVin++).padStart(5, "0"),
        modelId: m.id, mileageKm: mileage, paint: paint || m.visual.paletteDefault,
        wheel: m.compat.wheelSizes[0], installedParts: [],
        condition: { engine: condition.e, body: condition.b, interior: condition.i, paint: condition.p },
        isRestorationProject: !!m.restorationOf, restorationStage: 0,
        purchasePrice: 0, purchasedWeek: state.week, lastEventWeek: 0, history: []
      };
      return inst;
    }
    function condOf(inst) { return { e: inst.condition.engine, b: inst.condition.body, i: inst.condition.interior, p: inst.condition.paint }; }

    // ---- Pazar ----
    function generateMarket(state) {
      var r = rng(state.seed * 1000 + state.week);
      var tr = trends(state);
      var listings = [];
      var pool = catalog.filter(function (m) { return !m.restorationOf; });
      var projects = catalog.filter(function (m) { return m.restorationOf; });
      var used = {};
      function pick(filter) {
        var c = pool.filter(filter), fresh = c.filter(function (m) { return !used[m.id]; });
        var m = (fresh.length ? fresh : c)[Math.floor(r() * (fresh.length ? fresh : c).length)];
        used[m.id] = true; return m;
      }
      function add(channel, m, cond, mileage, markup) {
        var temp = { nextVin: 9000 + listings.length, week: state.week };
        var inst = makeInstance(temp, m, cond, mileage);
        var price = round(marketValue(inst, tr) * markup);
        listings.push({ id: channel + "_" + listings.length, channel: channel, model: m, inst: inst, price: price, listPrice: price });
      }
      for (var i = 0; i < 6; i++) {
        var nm = pick(function (m) { return m.year >= 2012 && m.rarity <= 3; });
        add("galeri", nm, { e: 100, b: 100, i: 100, p: 100 }, 0, 1.0);
      }
      for (var j = 0; j < 8 + hooks.usedListingsExtra(state); j++) {
        var um = pick(function (m) { return m.rarity <= 4; });
        var c = 55 + Math.floor(r() * 38);
        add("ikinci_el", um, { e: c, b: c - Math.floor(r() * 10), i: c + Math.floor(r() * 8), p: c - Math.floor(r() * 15) },
            20000 + Math.floor(r() * 180000), 0.95);
      }
      // Hasarlı araç pazarı: haftada en çok 3 proje, deterministik seçim
      var shuffled = projects.slice().sort(function (a, b) { return (rng(state.seed * 7 + state.week * 13 + a.id.length)() - 0.5); });
      var pmul = hooks.projectPriceMul(state);
      shuffled.slice(0, Math.min(3, shuffled.length)).forEach(function (pm) {
        add("proje", pm, { e: 10 + Math.floor(r() * 20), b: 20 + Math.floor(r() * 20), i: 10 + Math.floor(r() * 25), p: 5 + Math.floor(r() * 20) },
            60000 + Math.floor(r() * 200000), 0.9 * pmul);
      });
      if (hooks.impoundLot(state) && shuffled.length > 3) { // Yediemin tahliyesi: çekici operatörü perk'i
        var im = shuffled[3]; add("proje", im, { e: 8 + Math.floor(r() * 15), b: 15 + Math.floor(r() * 20), i: 10 + Math.floor(r() * 20), p: 5 + Math.floor(r() * 15) }, 80000 + Math.floor(r() * 220000), 0.5);
        listings[listings.length - 1].impound = true;
      }
      if (r() < 0.25) {
        var legend = pick(function (m) { return m.rarity === 5; });
        add("ozel_satis", legend, { e: 92, b: 95, i: 94, p: 96 }, 1200 + Math.floor(r() * 8000), 1.15);
      }
      // Pazarlık sonuçları ve alınmış ilanlar
      var hag = state.haggled || {}, taken = state.takenListings || [];
      listings.forEach(function (l) { if (hag[l.id]) { l.price = hag[l.id].price; l.haggle = hag[l.id].status; } l.locked = l.channel === "ozel_satis" && !isUnlocked(state, "ozel_satis"); });
      return listings.filter(function (l) { return taken.indexOf(l.id) < 0; });
    }

    function haggle(state, listing, offer) {
      if (listing.channel !== "ikinci_el" && listing.channel !== "proje") return { ok: false, reason: "Bu kanalda pazarlık yapılmaz." };
      state.haggled = state.haggled || {};
      if (state.haggled[listing.id]) return { ok: false, reason: "Bu ilanda pazarlık zaten yapıldı." };
      offer = round(offer);
      var price = listing.price, d = 1 - offer / price;
      if (!(offer > 0) || d <= 0) return { ok: false, reason: "Teklif ilan fiyatının altında olmalı." };
      var r = rng(state.seed * 13 + state.week * 17 + hash(listing.id));
      var flex = 0.04 + r() * 0.16 + (avgCondition(listing.inst) < 70 ? 0.05 : 0) + (listing.inst.mileageKm > 150000 ? 0.04 : 0) + (listing.channel === "proje" ? 0.04 : 0) + hooks.haggleFlexBonus(state);
      var status, newPrice;
      if (d > 0.35) { status = "red"; newPrice = price; }
      else if (d <= flex) { status = "kabul"; newPrice = offer; }
      else if (d <= flex + 0.12) { status = "karsi"; newPrice = round(price * (1 - flex) / 100) * 100; }
      else { status = "red"; newPrice = price; }
      state.haggled[listing.id] = { price: newPrice, status: status, offer: offer };
      state.stats.haggles++; ws(state).haggled++;
      if (status !== "red") state.stats.hagglesWon++;
      listing.price = newPrice; listing.haggle = status;
      var txt = { kabul: "Satıcı teklifini kabul etti: " + fmt(newPrice), karsi: "Satıcı karşı teklif verdi: " + fmt(newPrice), red: "Satıcı teklifi reddetti; fiyat " + fmt(price) + " kaldı." }[status];
      return { ok: true, status: status, price: newPrice, text: txt };
    }

    function buy(state, listing) {
      if (listing.locked || (listing.channel === "ozel_satis" && !isUnlocked(state, "ozel_satis"))) return { ok: false, reason: "Özel satış ilanları için itibarın yetersiz (250 gerekli)." };
      if (state.balance < listing.price) return { ok: false, reason: "Bakiye yetersiz." };
      if (freeSlots(state) <= 0) return { ok: false, reason: "Garajda boş park yeri yok. Garajı büyüt veya bir araç sat." };
      var inst = makeInstance(state, listing.model, condOf(listing.inst), listing.inst.mileageKm);
      inst.purchasePrice = listing.price; inst.purchasedWeek = state.week;
      inst.history.push({ week: state.week, event: "Satın alındı · " + channelName(listing.channel) + " · " + fmt(listing.price) });
      state.balance -= listing.price;
      state.cars.push(inst);
      state.stats.bought++; var w = ws(state); w.bought++;
      if (listing.channel === "ikinci_el") w.boughtUsed++;
      if (w.boughtCategories.indexOf(listing.model.category) < 0) w.boughtCategories.push(listing.model.category);
      state.reputation += 3 + listing.model.rarity * 2;
      if (listing.id) { state.takenListings = state.takenListings || []; state.takenListings.push(listing.id); }
      state.log.unshift({ week: state.week, text: listing.model.brand + " " + listing.model.model + " satın alındı (" + fmt(listing.price) + ")" });
      return { ok: true, inst: inst, completed: checkCollections(state) };
    }

    function sell(state, vin) {
      var idx = state.cars.findIndex(function (c) { return c.vin === vin; });
      if (idx < 0) return { ok: false, reason: "Araç bulunamadı." };
      var inst = state.cars[idx];
      var price = sellPrice(inst, state);
      state.cars.splice(idx, 1);
      state.balance += price; state.stats.moneyEarned += price;
      state.stats.sold++; ws(state).sold++;
      state.reputation += 1;
      state.log.unshift({ week: state.week, text: model(inst).brand + " " + model(inst).model + " satıldı (" + fmt(price) + ")" });
      return { ok: true, price: price };
    }
    function sellPrice(inst, ctx) { var cut = ctx && ctx.cars ? hooks.dealerCut(ctx) : DEALER_CUT; return round(marketValue(inst, ctx) * (1 - cut)); }

    // ---- Müzayede ----
    function generateAuction(state) {
      if (!isUnlocked(state, "muzayede")) return null;
      if (state.auction && state.auction.week === state.week) return state.auction;
      var r = rng(state.seed * 77 + state.week * 5 + 3), tr = trends(state);
      var count = isUnlocked(state, "muzayede_plus") ? 3 : 2;
      var pool = catalog.filter(function (m) { return !m.restorationOf && (m.rarity >= 3 || (m.rarity === 2 && m.year < 1985)); });
      var lots = [], usedIds = {};
      for (var i = 0; i < count && pool.length; i++) {
        var m = pool[Math.floor(r() * pool.length)]; if (usedIds[m.id]) { i--; continue; } usedIds[m.id] = true;
        var c = 70 + Math.floor(r() * 26);
        var inst = makeInstance({ nextVin: 8000 + i, week: state.week }, m, { e: c, b: c - Math.floor(r() * 8), i: c + Math.floor(r() * 5), p: c - Math.floor(r() * 10) }, 5000 + Math.floor(r() * 120000));
        var value = marketValue(inst, tr);
        var step = Math.max(500, round(value * 0.04 / 100) * 100);
        var names = NPC_BIDDERS.slice().sort(function () { return r() - 0.5; }).slice(0, 3);
        lots.push({ id: "lot_" + state.week + "_" + i, modelId: m.id, inst: inst, value: value, reserve: round(value * 0.62 / 100) * 100, step: step,
                    current: round(value * 0.62 / 100) * 100, leader: null, bids: [], done: false, wonBy: null,
                    npc: names.map(function (n) { return { name: n, max: round(value * (0.78 + r() * 0.6) / 100) * 100 }; }) });
      }
      state.auction = { week: state.week, lots: lots };
      return state.auction;
    }
    function auctionBid(state, lotId) {
      var a = generateAuction(state); if (!a) return { ok: false, reason: "Müzayede evi için itibarın yetersiz (40 gerekli)." };
      var lot = a.lots.find(function (l) { return l.id === lotId; });
      if (!lot || lot.done) return { ok: false, reason: "Bu lot kapandı." };
      if (lot.leader === "player") return { ok: false, reason: "Teklif zaten sende." };
      if (freeSlots(state) <= 0) return { ok: false, reason: "Garajda boş park yeri yok." };
      var amount = lot.leader === null ? lot.reserve : lot.current + lot.step;
      if (state.balance < amount) return { ok: false, reason: "Bakiye yetersiz (" + fmt(amount) + " gerekli)." };
      var r = rng(state.seed++ * 19 + state.week * 23 + lot.bids.length);
      lot.current = amount; lot.leader = "player"; lot.bids.push({ who: "Sen", amount: amount });
      ws(state).auctionBids++;
      // Rakipler: tavanı yeten biri yükseltir (bazen iki adım birden)
      var able = lot.npc.filter(function (n) { return n.max >= amount + lot.step; });
      if (able.length) {
        var n = able[Math.floor(r() * able.length)];
        var jump = (r() < 0.25 && n.max >= amount + 2 * lot.step) ? 2 : 1;
        lot.current = amount + jump * lot.step; lot.leader = n.name; lot.bids.push({ who: n.name, amount: lot.current });
        return { ok: true, lot: lot, won: false, text: n.name + " yükseltti: " + fmt(lot.current) };
      }
      // Kimse yükseltemedi: lot senin
      lot.done = true; lot.wonBy = "player";
      var m = models[lot.modelId];
      var inst = makeInstance(state, m, condOf(lot.inst), lot.inst.mileageKm);
      inst.purchasePrice = amount; inst.purchasedWeek = state.week;
      inst.history.push({ week: state.week, event: "Müzayededen alındı · " + fmt(amount) + " (değer " + fmt(lot.value) + ")" });
      state.balance -= amount; state.cars.push(inst);
      state.stats.bought++; state.stats.auctionsWon++; ws(state).bought++; ws(state).auctionWon++;
      state.reputation += 10 + m.rarity * 3;
      state.log.unshift({ week: state.week, text: "Müzayede kazanıldı: " + m.brand + " " + m.model + " (" + fmt(amount) + ")" });
      return { ok: true, lot: lot, won: true, inst: inst, text: "Tokmak indi! " + m.brand + " " + m.model + " " + fmt(amount) + " ile senin.", completed: checkCollections(state) };
    }
    function auctionPass(state, lotId) {
      var a = state.auction; if (!a) return { ok: false };
      var lot = a.lots.find(function (l) { return l.id === lotId; }); if (!lot || lot.done) return { ok: false };
      lot.done = true; lot.wonBy = lot.leader || "Satılmadı";
      return { ok: true, lot: lot };
    }

    // ---- Modifiye ve parça deposu ----
    function compatibleParts(inst, state) {
      var m = model(inst);
      return parts.filter(function (p) {
        if (state && !hooks.partAllowed(state, p)) return false;
        if (isEV(m)) return p.ev;
        return !p.evOnly;
      });
    }
    function installPart(state, vin, partId) {
      var inst = findCar(state, vin); var p = partsById[partId];
      if (!inst || !p) return { ok: false, reason: "Parça veya araç bulunamadı." };
      if (compatibleParts(inst, state).indexOf(p) < 0) return { ok: false, reason: p.requires ? "Bu parça için Modifiye Ustası seviye " + p.requires.level + " gerekir." : "Bu parça bu araca uymuyor." };
      if (inst.isRestorationProject) return { ok: false, reason: "Önce restorasyonu tamamla." };
      if (inst.installedParts.indexOf(partId) >= 0) return { ok: false, reason: "Bu parça zaten takılı." };
      state.partsInventory = state.partsInventory || [];
      var fromStock = state.partsInventory.indexOf(partId);
      var cost = fromStock >= 0 ? (hooks.laborFree(state) ? 0 : round(p.price * 0.1)) : round(p.price * hooks.partsPriceMul(state)); // depodan: yalnızca işçilik
      if (state.balance < cost) return { ok: false, reason: "Bakiye yetersiz." };
      // Aynı yuvadaki eski parça depoya söküllür.
      inst.installedParts.filter(function (pid) { return partsById[pid].slot === p.slot; }).forEach(function (pid) { state.partsInventory.push(pid); });
      inst.installedParts = inst.installedParts.filter(function (pid) { return partsById[pid].slot !== p.slot; });
      inst.installedParts.push(partId);
      if (fromStock >= 0) state.partsInventory.splice(fromStock, 1);
      state.balance -= cost;
      state.reputation += p.tier; state.stats.partsInstalled++; ws(state).partsInstalled++;
      inst.history.push({ week: state.week, event: p.name + (fromStock >= 0 ? " depodan takıldı" : " takıldı") });
      return { ok: true, cost: cost, fromStock: fromStock >= 0 };
    }
    function removePart(state, vin, partId) {
      var inst = findCar(state, vin); if (!inst) return { ok: false, reason: "Araç bulunamadı." };
      if (inst.installedParts.indexOf(partId) < 0) return { ok: false, reason: "Parça takılı değil." };
      inst.installedParts = inst.installedParts.filter(function (pid) { return pid !== partId; });
      state.partsInventory = state.partsInventory || []; state.partsInventory.push(partId);
      inst.history.push({ week: state.week, event: partsById[partId].name + " söküldü, depoya kondu" });
      return { ok: true };
    }
    function setPaint(state, vin, color, wheel) {
      var inst = findCar(state, vin); if (!inst) return { ok: false };
      var cost = 0, paint = color && color !== inst.paint, wh = wheel && wheel !== inst.wheel;
      if (paint) cost += round(1200 * hooks.paintCostMul(state));
      if (wh) cost += round(800 * hooks.paintCostMul(state));
      if (state.balance < cost) return { ok: false, reason: "Bakiye yetersiz." };
      if (paint) { inst.paint = color; ws(state).painted++; }
      if (wh) inst.wheel = wheel;
      state.balance -= cost;
      return { ok: true, cost: cost };
    }

    // ---- Restorasyon ----
    function restorationStageCost(inst, state) {
      var m = model(inst);
      var base = m.collectorValue * 0.05 + 400;
      return round(base * (state ? hooks.restorationStageMul(state, inst.restorationStage + 1) : 1));
    }
    function advanceRestoration(state, vin) {
      var inst = findCar(state, vin);
      if (!inst || !inst.isRestorationProject) return { ok: false, reason: "Bu araç bir restorasyon projesi değil." };
      var cost = restorationStageCost(inst, state);
      if (state.balance < cost) return { ok: false, reason: "Bakiye yetersiz (" + fmt(cost) + " gerekli)." };
      state.balance -= cost;
      inst.restorationStage++; ws(state).restoreStages++;
      var c = inst.condition, s = inst.restorationStage;
      if (s === 4) c.engine = Math.max(c.engine, 85);
      if (s === 5) c.body = Math.max(c.body, 88);
      if (s === 6) { c.paint = Math.max(c.paint, 92); c.interior = Math.max(c.interior, 90); }
      if (s >= 8) {
        c.engine = 96; c.body = 95; c.paint = 97; c.interior = 95;
        inst.isRestorationProject = false;
        inst.modelId = model(inst).restorationOf; // artık orijinal model
        state.stats.restored++;
        state.reputation += 40;
        inst.history.push({ week: state.week, event: "Restorasyon tamamlandı" });
        state.log.unshift({ week: state.week, text: model(inst).brand + " " + model(inst).model + " restorasyonu tamamlandı" });
        return { ok: true, done: true, completed: checkCollections(state) };
      }
      inst.history.push({ week: state.week, event: "Restorasyon: " + RESTORATION_STAGES[s - 1] });
      return { ok: true, done: false, stage: s };
    }

    // ---- Etkinlik sistemi ----
    var EVENT_TIERS = [
      { id: "sokak", name: "Sokak dragı", fee: 500, prize: 2000, band: [0.05, 0.14] },
      { id: "kulup", name: "Kulüp dragı", fee: 2000, prize: 7000, band: [0.14, 0.26] },
      { id: "pro", name: "Pro drag", fee: 8000, prize: 24000, band: [0.26, 0.5], unlock: "pro_etkinlik" },
      { id: "efsane", name: "Efsane dragı", fee: 30000, prize: 80000, band: [0.5, 1.5], unlock: "efsane" }
    ];
    var CIRCUIT_CLASSES = [
      { id: "amator", name: "Amatör", fee: 800, prize: 3200, band: [0.05, 0.16] },
      { id: "gt", name: "GT", fee: 3000, prize: 10000, band: [0.16, 0.32], unlock: "pro_etkinlik" },
      { id: "super", name: "Süper", fee: 10000, prize: 34000, band: [0.32, 1.5], unlock: "pro_etkinlik" }
    ];
    function bandCheck(pw, band) {
      if (pw < band[0] * 0.8) return "Araç bu sınıf için çok güçsüz (güç/ağırlık " + pw + ").";
      if (pw > band[1] * 1.2) return "Araç bu sınıf için çok güçlü; üst sınıfa katıl.";
      return null;
    }
    // Her etkinlik: id, name, type, group, fee, prize, desc, eligible(inst, s, m, state) → null | sebep, run(inst, s, m, r) → {won, place, score, text}
    function buildEvents() {
      var list = [];
      EVENT_TIERS.forEach(function (t, i) {
        list.push({ id: "drag_" + t.id, group: "drag", type: "Drag", name: t.name, fee: t.fee, prize: t.prize, unlock: t.unlock, repWin: 6 + i * 6, band: t.band,
          desc: "402 m düz yol. Güç/ağırlık " + t.band[0] + "–" + t.band[1] + " aralığı; çekiş ve lastik de konuşur.",
          eligible: function (inst, s) { return bandCheck(s.powerToWeight, t.band); },
          run: function (inst, s, m, r) {
            var pw = s.powerToWeight, tire = s.handling / 100;
            var pt = 20 - Math.min(14, pw * 22) - tire * 0.8 + (m.drivetrain === "AWD" || m.drivetrain === "4WD" ? -0.25 : 0) + (r() - 0.5) * 0.9;
            var opp = t.band[0] + r() * (t.band[1] - t.band[0]), ot = 20 - Math.min(14, opp * 22) - 0.5 + (r() - 0.5) * 0.9;
            return { won: pt < ot, place: pt < ot ? 1 : 2, playerTime: pt, oppTime: ot, text: t.name + ": " + (pt < ot ? "KAZANDIN" : "kaybettin") + " (" + pt.toFixed(2) + " sn / rakip " + ot.toFixed(2) + " sn)" };
          } });
      });
      CIRCUIT_CLASSES.forEach(function (c, i) {
        list.push({ id: "pist_" + c.id, group: "pist", type: "Pist yarışı", name: "Pist · " + c.name, fee: c.fee, prize: c.prize, unlock: c.unlock, repWin: 8 + i * 8, band: c.band,
          desc: "3 tur, 14 viraj. Yol tutuş ve fren güç kadar önemli.",
          eligible: function (inst, s) { return bandCheck(s.powerToWeight, c.band); },
          run: function (inst, s, m, r) {
            var lap = 110 - s.handling * 0.32 - s.braking * 0.14 - Math.min(40, s.powerToWeight * 60) + (r() - 0.5) * 2.2;
            var opp = c.band[0] + r() * (c.band[1] - c.band[0]), oh = 55 + r() * 30, ol = 110 - oh * 0.32 - (50 + r() * 30) * 0.14 - Math.min(40, opp * 60) + (r() - 0.5) * 2.2;
            var gap = ol - lap, place = gap > 0.8 ? 1 : gap > -1.0 ? 2 : 3;
            return { won: place === 1, place: place, text: "Pist · " + c.name + ": " + place + ". sıra (tur " + lap.toFixed(2) + " sn / lider " + Math.min(lap, ol).toFixed(2) + ")" };
          } });
        list.push({ id: "zaman_" + c.id, group: "zaman", type: "Zamana karşı", name: "Zamana karşı · " + c.name, fee: round(c.fee * 0.7), prize: round(c.prize * 0.8), unlock: c.unlock, repWin: 6 + i * 6, band: c.band,
          desc: "Tek tur, hedef süreyi geç. Rakip yok, kronometre var.",
          eligible: function (inst, s) { return bandCheck(s.powerToWeight, c.band); },
          run: function (inst, s, m, r) {
            var lap = 100 - s.handling * 0.3 - s.braking * 0.1 - Math.min(45, s.powerToWeight * 70) + (r() - 0.5) * 1.6;
            var target = 100 - 68 * 0.3 - 66 * 0.1 - Math.min(45, (c.band[0] + c.band[1]) / 2 * 70);
            var won = lap < target;
            return { won: won, place: won ? 1 : 2, text: "Zamana karşı · " + c.name + ": " + (won ? "hedef geçildi" : "hedef kaçtı") + " (" + lap.toFixed(2) + " / hedef " + target.toFixed(2) + " sn)" };
          } });
      });
      list.push({ id: "drift", group: "drift", type: "Drift", name: "Drift yarışması", fee: 1500, prize: 8000, repWin: 14,
        desc: "Hakemler açı, hız ve çizgiye puan verir. Arkadan itiş ister; süspansiyon ve lastik parçaları fark yaratır.",
        eligible: function (inst, s, m) { if (m.drivetrain === "FWD") return "Drift için arkadan itiş gerekir."; if (s.hp < 140) return "Drift için en az 140 hp gerekir."; return null; },
        run: function (inst, s, m, r) {
          var parts = inst.installedParts.map(function (p) { return partsById[p] && partsById[p].slot; });
          var score = s.handling * 0.42 + clamp((s.hp - 140) / 460, 0, 1) * 24 + (parts.indexOf("suspension") >= 0 ? 7 : 0) + (parts.indexOf("tires") >= 0 ? 6 : 0) + (s.weightKg < 1500 ? 6 : 0) + (m.drivetrain === "AWD" || m.drivetrain === "4WD" ? -8 : 0) + r() * 12;
          var place = score >= 80 ? 1 : score >= 66 ? 2 : score >= 52 ? 3 : 0;
          return { won: place === 1, place: place, score: score, text: "Drift: " + (place ? place + ". sıra" : "eleme") + " (puan " + score.toFixed(0) + ")" };
        } });
      list.push({ id: "slalom", group: "slalom", type: "Sürüş becerisi", name: "Slalom ve sürüş becerisi", fee: 600, prize: 3000, repWin: 7,
        desc: "Konilerin arasında. Hafif ve çevik araçlar kazanır; güç neredeyse önemsiz.",
        eligible: function (inst, s) { if (s.weightKg > 1600) return "Slalom için 1600 kg altı araç gerekir."; return null; },
        run: function (inst, s, m, r) {
          var score = s.handling * 0.6 + clamp((1600 - s.weightKg) / 25, 0, 32) + s.braking * 0.1 + r() * 10;
          var place = score >= 82 ? 1 : score >= 68 ? 2 : 3;
          return { won: place === 1, place: place, score: score, text: "Slalom: " + place + ". sıra (puan " + score.toFixed(0) + ")" };
        } });
      list.push({ id: "sergi", group: "sergi", type: "Sergi", name: "Otomobil sergisi", fee: 300, prize: 4000, repWin: 12,
        desc: "Temiz, orijinal ve nadir araçlar puan toplar.",
        eligible: function () { return null; },
        run: function (inst, s, m, r, state) {
          var score = avgCondition(inst) * 0.5 + m.rarity * 8 + (inst.installedParts.length === 0 ? 10 : 0) + (state.week - inst.purchasedWeek > 2 ? 4 : 0) + r() * 12;
          var place = score >= 78 ? 1 : score >= 62 ? 2 : score >= 48 ? 3 : 0;
          return { won: place === 1, place: place, score: score, text: "Otomobil sergisi: " + (place ? place + ". sıra" : "derece yok") + " (puan " + score.toFixed(0) + ")" };
        } });
      list.push({ id: "klasik", group: "klasik", type: "Klasik değerlendirme", name: "Klasik otomobil değerlendirmesi", fee: 500, prize: 6000, repWin: 14,
        desc: "1990 öncesi araçlar. Durum, orijinallik ve yaş puan getirir.",
        eligible: function (inst, s, m) { return m.year > 1990 ? "Yalnızca 1990 ve öncesi araçlar katılır." : null; },
        run: function (inst, s, m, r) {
          var score = avgCondition(inst) * 0.5 + (inst.installedParts.length === 0 ? 15 : 0) + m.rarity * 6 + (2026 - m.year) / 4 + r() * 10;
          var place = score >= 82 ? 1 : score >= 66 ? 2 : score >= 50 ? 3 : 0;
          return { won: place === 1, place: place, score: score, text: "Klasik değerlendirme: " + (place ? place + ". sıra" : "derece yok") + " (puan " + score.toFixed(0) + ")" };
        } });
      list.push({ id: "modifiye", group: "modifiye", type: "Modifiye yarışması", name: "En iyi modifiye araç", fee: 800, prize: 5000, repWin: 12,
        desc: "En az iki parça takılı olmalı. Parça kademesi, özel boya ve jant puan getirir.",
        eligible: function (inst) { return inst.installedParts.length < 2 ? "En az iki parça takılı olmalı." : null; },
        run: function (inst, s, m, r) {
          var tiers = inst.installedParts.reduce(function (a, p) { return a + (partsById[p] ? partsById[p].tier : 0); }, 0);
          var score = inst.installedParts.length * 9 + tiers * 5 + (inst.paint !== m.visual.paletteDefault ? 8 : 0) + (inst.wheel !== m.compat.wheelSizes[0] ? 6 : 0) + m.tuningPotential * 0.15 + r() * 10;
          var place = score >= 78 ? 1 : score >= 62 ? 2 : score >= 48 ? 3 : 0;
          return { won: place === 1, place: place, score: score, text: "Modifiye yarışması: " + (place ? place + ". sıra" : "derece yok") + " (puan " + score.toFixed(0) + ")" };
        } });
      return list;
    }
    var EVENTS = buildEvents();
    var eventsById = {}; EVENTS.forEach(function (e) { eventsById[e.id] = e; });

    // Haftalık takvim: drag gecesi her hafta; pist/zaman/drift/slalom'dan ikisi; sergi/klasik/modifiye'den biri
    function weekEvents(state) {
      var r = rng(state.seed * 53 + state.week * 29 + 1);
      var ids = EVENT_TIERS.map(function (t) { return "drag_" + t.id; });
      var motor = [["pist_amator", "pist_gt", "pist_super"], ["zaman_amator", "zaman_gt", "zaman_super"], ["drift"], ["slalom"]];
      var a = Math.floor(r() * motor.length), b = Math.floor(r() * (motor.length - 1)); if (b >= a) b++;
      ids = ids.concat(motor[a], motor[b]);
      var show = ["sergi", "klasik", "modifiye"][Math.floor(r() * 3)];
      ids.push(show);
      return ids.map(function (id) { var e = eventsById[id]; return { event: e, locked: e.unlock && !isUnlocked(state, e.unlock), unlockRep: e.unlock ? UNLOCKS.find(function (u) { return u.id === e.unlock; }).rep : 0 }; });
    }
    function eventEligibility(state, inst, ev) {
      if (inst.isRestorationProject) return "Proje araçlar etkinliğe katılamaz.";
      if (inst.lastEventWeek === state.week) return "Bu araç bu hafta zaten bir etkinliğe katıldı.";
      var s = effectiveStats(inst), m = model(inst);
      return ev.eligible(inst, s, m, state);
    }
    function enterEvent(state, vin, eventId) {
      var inst = findCar(state, vin), ev = eventsById[eventId];
      if (!inst || !ev) return { ok: false, reason: "Araç veya etkinlik bulunamadı." };
      if (ev.unlock && !isUnlocked(state, ev.unlock)) return { ok: false, reason: ev.name + " için itibarın yetersiz." };
      if (inst.isRestorationProject) return { ok: false, reason: "Proje araçlar etkinliğe katılamaz." };
      if (state.balance < ev.fee) return { ok: false, reason: "Katılım ücreti için bakiye yetersiz." };
      if (inst.lastEventWeek === state.week) return { ok: false, reason: "Bu araç bu hafta zaten bir etkinliğe katıldı." };
      if (hoursLeft(state) < EVENT_HOURS) return { ok: false, reason: "Bugün yeterli saatin kalmadı (" + EVENT_HOURS + " saat gerekir)." };
      var s = effectiveStats(inst), m = model(inst);
      var why = ev.eligible(inst, s, m, state); if (why) return { ok: false, reason: why };
      var r = rng(state.seed++ * 31 + state.week * 7 + hash(ev.id));
      state.balance -= ev.fee; inst.lastEventWeek = state.week; spendHours(state, EVENT_HOURS);
      var res = ev.run(inst, s, m, r, state);
      if (ev.group === "modifiye" && res.score != null) { res.score += hooks.showScoreBonus(state); res.place = res.score >= 78 ? 1 : res.score >= 62 ? 2 : res.score >= 48 ? 3 : 0; res.won = res.place === 1; res.text = "Modifiye yarışması: " + (res.place ? res.place + ". sıra" : "derece yok") + " (puan " + res.score.toFixed(0) + ")"; }
      var prize = res.won ? ev.prize : res.place === 2 ? round(ev.prize * 0.35) : res.place === 3 ? round(ev.prize * 0.12) : 0;
      if (ev.group !== "sergi" && ev.group !== "klasik" && ev.group !== "modifiye") { inst.condition.engine = clamp(inst.condition.engine - (1 + Math.floor(r() * 2)), 0, 100); inst.mileageKm += ev.group === "drag" ? 2 : 12; }
      state.balance += prize; state.stats.moneyEarned += prize;
      state.stats.events++; var w = ws(state); w.events++;
      if (ev.group === "sergi" || ev.group === "klasik" || ev.group === "modifiye") w.showEntered++;
      if (res.won) { state.stats.racesWon++; w.won++; state.reputation += ev.repWin; } else state.reputation += res.place === 2 ? Math.ceil(ev.repWin / 3) : 1;
      inst.history.push({ week: state.week, event: res.text });
      state.log.unshift({ week: state.week, text: res.text });
      return { ok: true, won: res.won, place: res.place, prize: prize, text: res.text, playerTime: res.playerTime, oppTime: res.oppTime, score: res.score };
    }
    // Geriye dönük uyumluluk
    function dragRace(state, vin, tierId) { return enterEvent(state, vin, "drag_" + tierId); }
    function carShow(state, vin) { return enterEvent(state, vin, "sergi"); }

    // ---- Yarış modu (Vault Circuit) entegrasyonu ----
    var TRACK_PRIZE = { liman: 4000, bogaz: 5000, col: 6000, dag: 5500, sehir: 4500, oval: 3500 };
    var CLASS_MUL = { D: 0.6, C: 0.8, B: 1.0, A: 1.4, S: 2.0 };
    function raceFee(trackId, clsId, state) { return round((TRACK_PRIZE[trackId] || 4000) * 0.12 * (CLASS_MUL[clsId] || 1) * (state ? hooks.raceFeeMul(state) : 1) / 100) * 100; }
    function racePrize(trackId, clsId, state) { return round((TRACK_PRIZE[trackId] || 4000) * (CLASS_MUL[clsId] || 1) * (state ? hooks.racePrizeMul(state) : 1) / 100) * 100; }
    function raceEligibility(state, inst) {
      if (!inst) return "Araç bulunamadı.";
      if (inst.isRestorationProject) return "Proje araçlar yarışamaz.";
      if (inst.lastEventWeek === state.week) return "Bu araç bu hafta zaten bir etkinliğe katıldı.";
      var m = model(inst); if (m.body === "truck") return "Kamyonlar pist yarışına alınmaz.";
      if (hoursLeft(state) < EVENT_HOURS) return "Bugün yeterli saatin kalmadı (" + EVENT_HOURS + " saat gerekir).";
      return null;
    }
    function startRace(state, vin, trackId, clsId) {
      var inst = findCar(state, vin), why = raceEligibility(state, inst); if (why) return { ok: false, reason: why };
      var fee = raceFee(trackId, clsId, state);
      if (state.balance < fee) return { ok: false, reason: "Katılım ücreti için bakiye yetersiz (" + fmt(fee) + ")." };
      state.balance -= fee; inst.lastEventWeek = state.week; spendHours(state, EVENT_HOURS);
      return { ok: true, fee: fee };
    }
    // result: { place (1..6), time, bestLap, medal: 'gold'|'silver'|'bronze'|null, ghost, trackName }
    function finishRace(state, vin, trackId, clsId, result) {
      var inst = findCar(state, vin); if (!inst) return { ok: false, reason: "Araç bulunamadı." };
      var m = model(inst), prize = racePrize(trackId, clsId, state), placeMul = [0, 1, 0.5, 0.25, 0.1, 0.05, 0][Math.min(6, result.place)] || 0;
      var money = round(prize * placeMul);
      var rep = result.place === 1 ? 14 : result.place === 2 ? 8 : result.place === 3 ? 5 : 2;
      state.medals = state.medals || {}; state.medals[trackId] = state.medals[trackId] || {};
      var slot = state.medals[trackId][clsId] || { medal: null, best: null, car: null };
      var ranks = { gold: 3, silver: 2, bronze: 1 }, newMedal = result.medal, upgraded = false;
      if (newMedal && (ranks[newMedal] || 0) > (ranks[slot.medal] || 0)) { slot.medal = newMedal; upgraded = true; rep += { bronze: 8, silver: 15, gold: 25 }[newMedal]; money += { bronze: 1000, silver: 2500, gold: 5000 }[newMedal]; }
      if (result.time != null && (slot.best == null || result.time < slot.best)) { slot.best = result.time; slot.car = m.brand + " " + m.model; }
      state.medals[trackId][clsId] = slot;
      // Platin: bu sınıfta tüm parkurlarda altın
      var platinum = false, tracksAll = Object.keys(TRACK_PRIZE);
      if (upgraded && newMedal === "gold" && tracksAll.every(function (t) { return state.medals[t] && state.medals[t][clsId] && state.medals[t][clsId].medal === "gold"; })) {
        state.medals["platin_" + clsId] = state.medals["platin_" + clsId] || { won: false };
        if (!state.medals["platin_" + clsId].won) { state.medals["platin_" + clsId].won = true; platinum = true; rep += 80; money += 40000; }
      }
      state.balance += money; state.stats.moneyEarned += money; state.reputation += rep;
      state.stats.events++; var w = ws(state); w.events++;
      state.raceStats = state.raceStats || { races: 0, wins: 0, podiums: 0, bestTimes: {} }; state.raceStats.races++;
      if (result.place === 1) { state.stats.racesWon++; w.won++; state.raceStats.wins++; }
      if (result.place <= 3) state.raceStats.podiums++;
      inst.condition.engine = clamp(inst.condition.engine - 2, 0, 100); inst.mileageKm += Math.round((result.distanceKm || 6));
      var loss = applyCrashDamage(inst, result.damage || 0, 1);
      var text = (result.trackName || trackId) + " (" + clsId + "): " + result.place + ". sıra" + (result.time != null ? " · " + fmtTime(result.time) : "") + (newMedal ? " · " + { bronze: "bronz", silver: "gümüş", gold: "altın" }[newMedal] + " madalya" : "") + (loss.body ? " · hasar %" + Math.round(result.damage) : "");
      inst.history.push({ week: state.week, event: text }); state.log.unshift({ week: state.week, text: "Yarış · " + text + (money ? " (+" + fmt(money) + ")" : "") });
      return { ok: true, money: money, rep: rep, medal: newMedal, upgraded: upgraded, platinum: platinum, best: slot.best, text: text, loss: loss };
    }
    // Çarpışma hasarı (0..100) aracın durumuna işler: gövde en çok, boya ve motor daha az. Değer düşer; onarım atölyede.
    function applyCrashDamage(inst, damage, scale) {
      var d = clamp(damage || 0, 0, 100) * (scale || 1);
      if (d < 1 || !inst || inst.isRestorationProject) return { body: 0, paint: 0, engine: 0, value: 0 };
      var before = marketValue(inst);
      var body = Math.round(d * 0.3), paint = Math.round(d * 0.18), engine = Math.round(d * 0.1);
      inst.condition.body = clamp(inst.condition.body - body, 0, 100); inst.condition.paint = clamp(inst.condition.paint - paint, 0, 100); inst.condition.engine = clamp(inst.condition.engine - engine, 0, 100);
      return { body: body, paint: paint, engine: engine, value: Math.max(0, before - marketValue(inst)) };
    }
    function medalSummary(state) {
      var ms = state.medals || {}, out = { gold: 0, silver: 0, bronze: 0, platinum: 0, byTrack: {} };
      Object.keys(ms).forEach(function (k) {
        if (k.indexOf("platin_") === 0) { if (ms[k].won) out.platinum++; return; }
        out.byTrack[k] = ms[k];
        Object.keys(ms[k]).forEach(function (cls) { var md = ms[k][cls].medal; if (md) out[md]++; });
      });
      return out;
    }
    function fmtTime(t) { var m = Math.floor(t / 60), sec = t - m * 60; return (m ? m + ":" : "") + (m && sec < 10 ? "0" : "") + sec.toFixed(2); }

    // ---- Haftalık görevler ----
    var QUESTS = [
      { id: "q_buy_used", text: "İkinci el pazarından bir araç al", check: function (w) { return w.boughtUsed >= 1; }, money: 1500, rep: 5 },
      { id: "q_win", text: "Bir etkinlik kazan", check: function (w) { return w.won >= 1; }, money: 2500, rep: 8 },
      { id: "q_part", text: "Bir performans parçası tak", check: function (w) { return w.partsInstalled >= 1; }, money: 1200, rep: 4 },
      { id: "q_sell", text: "Bir araç sat", check: function (w) { return w.sold >= 1; }, money: 1000, rep: 3 },
      { id: "q_show", text: "Bir sergi veya değerlendirmeye katıl", check: function (w) { return w.showEntered >= 1; }, money: 800, rep: 3 },
      { id: "q_haggle", text: "Bir ilanda pazarlık yap", check: function (w) { return w.haggled >= 1; }, money: 800, rep: 3 },
      { id: "q_events2", text: "İki etkinliğe katıl", check: function (w) { return w.events >= 2; }, money: 2000, rep: 6 },
      { id: "q_paint", text: "Bir aracı yeniden boya", check: function (w) { return w.painted >= 1; }, money: 600, rep: 2 },
      { id: "q_restore", text: "Bir restorasyon aşaması tamamla", check: function (w) { return w.restoreStages >= 1; }, money: 1500, rep: 5 },
      { id: "q_bid", text: "Müzayedede teklif ver", check: function (w) { return w.auctionBids >= 1; }, money: 1000, rep: 4, unlock: "muzayede" },
      { id: "q_cat_jdm", text: "Koleksiyonuna bir JDM aracı ekle", check: function (w) { return w.boughtCategories.indexOf("JDM") >= 0; }, money: 3000, rep: 8 },
      { id: "q_cat_muscle", text: "Koleksiyonuna bir Muscle aracı ekle", check: function (w) { return w.boughtCategories.indexOf("Muscle") >= 0; }, money: 3000, rep: 8 },
      { id: "q_cat_klasik", text: "Koleksiyonuna bir klasik ekle", check: function (w) { return w.boughtCategories.indexOf("Klasik") >= 0; }, money: 3000, rep: 8 },
      { id: "q_two_buys", text: "Bu hafta iki araç al", check: function (w) { return w.bought >= 2; }, money: 2500, rep: 6 },
      { id: "q_jobs3", text: "Üç iş tamamla", check: function (w) { return w.jobs >= 3; }, money: 1500, rep: 5 },
      { id: "q_jobs8", text: "Sekiz iş tamamla", check: function (w) { return w.jobs >= 8; }, money: 4000, rep: 12 },
      { id: "q_wash", text: "Bir oto yıkama işi yap", check: function (w) { return (w.jobsByCareer.yikama || 0) >= 1; }, money: 600, rep: 2 },
      { id: "q_repair", text: "Bir tamir işi yap", check: function (w) { return (w.jobsByCareer.tamir || 0) >= 1; }, money: 1000, rep: 4 },
      { id: "q_deliver", text: "Bir müşteriye araç teslim et", check: function (w) { return w.delivered >= 1; }, money: 2500, rep: 8 },
      { id: "q_trial", text: "Bir test sürüşü tamamla", check: function (w) { return w.trials >= 1; }, money: 1500, rep: 5 },
      { id: "q_drive", text: "Kendi aracınla bir şoförlük işi yap", check: function (w) { return (w.jobsByCareer.sofor || 0) >= 1; }, money: 1000, rep: 4 }
    ];
    function weeklyQuests(state) {
      var r = rng(state.seed * 41 + state.week * 61 + 7);
      var pool = QUESTS.filter(function (q) { return !q.unlock || isUnlocked(state, q.unlock); });
      var picks = [];
      while (picks.length < 3 && pool.length) { var q = pool.splice(Math.floor(r() * pool.length), 1)[0]; picks.push(q); }
      var done = state.questsDone || [], w = ws(state);
      return picks.map(function (q) { return { quest: q, complete: q.check(w), rewarded: done.indexOf(state.week + ":" + q.id) >= 0 }; });
    }
    function checkQuests(state) {
      var got = [];
      state.questsDone = state.questsDone || [];
      weeklyQuests(state).forEach(function (p) {
        if (p.complete && !p.rewarded) {
          state.questsDone.push(state.week + ":" + p.quest.id);
          state.balance += p.quest.money; state.reputation += p.quest.rep; state.stats.questsDone++; state.stats.moneyEarned += p.quest.money;
          state.log.unshift({ week: state.week, text: "Görev tamamlandı: " + p.quest.text + " (+" + fmt(p.quest.money) + ")" });
          got.push(p.quest);
        }
      });
      return got;
    }

    // ---- Başarımlar ----
    var ACHIEVEMENTS = [
      { id: "ilk_anahtar", name: "İlk anahtar", desc: "İlk aracını satın al.", check: function (s) { return s.stats.bought >= 1; }, money: 1000, rep: 10 },
      { id: "bes_arac", name: "Küçük filo", desc: "Aynı anda 5 araca sahip ol.", check: function (s) { return s.cars.length >= 5; }, money: 3000, rep: 20 },
      { id: "on_arac", name: "Büyük filo", desc: "Aynı anda 10 araca sahip ol.", check: function (s) { return s.cars.length >= 10; }, money: 8000, rep: 40 },
      { id: "ilk_zafer", name: "İlk zafer", desc: "Bir etkinlik kazan.", check: function (s) { return s.stats.racesWon >= 1; }, money: 1500, rep: 10 },
      { id: "on_zafer", name: "Podyum alışkanlığı", desc: "10 etkinlik kazan.", check: function (s) { return s.stats.racesWon >= 10; }, money: 10000, rep: 40 },
      { id: "elli_zafer", name: "Şampiyon", desc: "50 etkinlik kazan.", check: function (s) { return s.stats.racesWon >= 50; }, money: 50000, rep: 120 },
      { id: "ilk_restorasyon", name: "Küllerinden", desc: "Bir restorasyon tamamla.", check: function (s) { return s.stats.restored >= 1; }, money: 5000, rep: 25 },
      { id: "bes_restorasyon", name: "Restoratör", desc: "5 restorasyon tamamla.", check: function (s) { return s.stats.restored >= 5; }, money: 30000, rep: 80 },
      { id: "efsane_sahibi", name: "Efsane garajda", desc: "Efsanevi bir araca sahip ol.", check: function (s) { return s.cars.some(function (c) { return !c.isRestorationProject && model(c).rarity === 5; }); }, money: 20000, rep: 60 },
      { id: "set_3", name: "Setçi", desc: "3 koleksiyon seti tamamla.", check: function (s) { return s.completedCollections.length >= 3; }, money: 15000, rep: 50 },
      { id: "set_10", name: "Küratör", desc: "10 koleksiyon seti tamamla.", check: function (s) { return s.completedCollections.length >= 10; }, money: 80000, rep: 150 },
      { id: "milyoner", name: "Milyoner", desc: "Bakiyeni 1.000.000'a çıkar.", check: function (s) { return s.balance >= 1000000; }, money: 0, rep: 60 },
      { id: "hangar", name: "Hangar sahibi", desc: "Koleksiyon hangarını al.", check: function (s) { return s.garage.tier >= 3; }, money: 0, rep: 50 },
      { id: "modifiye_ustasi", name: "Modifiye ustası", desc: "20 parça tak.", check: function (s) { return s.stats.partsInstalled >= 20; }, money: 8000, rep: 40 },
      { id: "tuccar", name: "Tüccar", desc: "20 araç sat.", check: function (s) { return s.stats.sold >= 20; }, money: 10000, rep: 40 },
      { id: "muzayede_kurdu", name: "Müzayede kurdu", desc: "3 müzayede kazan.", check: function (s) { return s.stats.auctionsWon >= 3; }, money: 10000, rep: 40 },
      { id: "pazarlikci", name: "Pazarlıkçı", desc: "5 pazarlığı kabul ettir.", check: function (s) { return s.stats.hagglesWon >= 5; }, money: 5000, rep: 25 },
      { id: "yuzyil", name: "Yüzyıl turu", desc: "5 farklı dönemden araca sahip ol.", check: function (s) { var e = {}; s.cars.forEach(function (c) { e[model(c).era] = 1; }); return Object.keys(e).length >= 5; }, money: 12000, rep: 50 },
      { id: "dunya_turu", name: "Dünya turu", desc: "8 farklı markadan araca sahip ol.", check: function (s) { var b = {}; s.cars.forEach(function (c) { b[model(c).brand] = 1; }); return Object.keys(b).length >= 8; }, money: 12000, rep: 50 },
      { id: "gorev_20", name: "Görev adamı", desc: "20 haftalık görev tamamla.", check: function (s) { return s.stats.questsDone >= 20; }, money: 15000, rep: 40 },
      { id: "ilk_madalya", name: "İlk madalya", desc: "Bir parkurda madalya kazan.", check: function (s) { var ms = medalSummary(s); return ms.gold + ms.silver + ms.bronze >= 1; }, money: 2000, rep: 15 },
      { id: "alti_altin", name: "Altın koleksiyoncu", desc: "6 altın madalya kazan.", check: function (s) { return medalSummary(s).gold >= 6; }, money: 20000, rep: 60 },
      { id: "platin", name: "Platin kupa", desc: "Bir sınıfta tüm parkurlarda altın al.", check: function (s) { return medalSummary(s).platinum >= 1; }, money: 0, rep: 100 },
      { id: "pist_kurdu", name: "Pist kurdu", desc: "25 pist yarışına katıl.", check: function (s) { return s.raceStats && s.raceStats.races >= 25; }, money: 10000, rep: 40 },
      { id: "ilk_maas", name: "İlk maaş", desc: "İlk işini tamamla.", check: function (s) { return s.jobStats && s.jobStats.done >= 1; }, money: 500, rep: 5 },
      { id: "caliskan", name: "Çalışkan", desc: "50 iş tamamla.", check: function (s) { return s.jobStats && s.jobStats.done >= 50; }, money: 8000, rep: 30 },
      { id: "usta", name: "Usta", desc: "Bir meslekte 5. seviyeye ulaş.", check: function (s) { return Object.keys(s.careers || {}).some(function (k) { return s.careers[k].level >= 5; }); }, money: 15000, rep: 50 },
      { id: "cok_yonlu", name: "Çok yönlü", desc: "Üç meslekte 3. seviyeye ulaş.", check: function (s) { return Object.keys(s.careers || {}).filter(function (k) { return s.careers[k].level >= 3; }).length >= 3; }, money: 12000, rep: 40 },
      { id: "dukkan", name: "Dükkân sahibi", desc: "Kendi dükkânını aç.", check: function (s) { return (s.businesses || []).length >= 1; }, money: 0, rep: 40 },
      { id: "tuccar_ruhu", name: "Tüccar ruhu", desc: "10 müşteri sözleşmesi teslim et.", check: function (s) { return s.jobStats && s.jobStats.delivered >= 10; }, money: 10000, rep: 40 }
    ];
    function checkAchievements(state) {
      var got = []; state.achievements = state.achievements || [];
      ACHIEVEMENTS.forEach(function (a) {
        if (state.achievements.indexOf(a.id) < 0 && a.check(state)) {
          state.achievements.push(a.id); state.balance += a.money; state.reputation += a.rep; state.stats.moneyEarned += a.money || 0;
          state.log.unshift({ week: state.week, text: "Başarım: " + a.name + (a.money ? " (+" + fmt(a.money) + ")" : "") });
          got.push(a);
        }
      });
      return got;
    }

    // ---- Hafta ----
    function weeklyMaintenance(state) {
      return round(state.cars.reduce(function (s, c) { return s + round(model(c).maintenanceCost / 4); }, 0) * hooks.maintenanceMul(state));
    }
    function weeklyIncome(state) { return 400 + state.reputation * 4 + hooks.weeklyExtraIncome(state); }
    function advanceWeek(state) {
      var maint = weeklyMaintenance(state), inc = weeklyIncome(state);
      var missed = weeklyQuests(state).filter(function (q) { return !q.rewarded; }).map(function (q) { return q.quest.text; });
      var closed = [], wjobs = ws(state).jobs, wearned = ws(state).jobEarned || 0, wdeliv = ws(state).delivered;
      if (state.auction && state.auction.week === state.week) state.auction.lots.forEach(function (l) { if (!l.done) { l.done = true; l.wonBy = l.leader || "Satılmadı"; } if (l.wonBy !== "player") closed.push(models[l.modelId].brand + " " + models[l.modelId].model + " → " + l.wonBy); });
      state.balance += inc - maint;
      var decay = hooks.paintDecay(state);
      state.cars.forEach(function (c) {
        if (!c.isRestorationProject && decay) { c.condition.paint = clamp(c.condition.paint - 1, 0, 100); }
      });
      state.week++; state.day = 1; state.hours = DAY_HOURS; state.takenJobs = []; state.dayStats = { earned: 0, jobs: 0 };
      state.weekStats = emptyWeekStats(); state.haggled = {}; state.takenListings = [];
      hooks.onWeek(state);
      var news = trends(state);
      state.log.unshift({ week: state.week, text: "Yeni hafta: +" + fmt(inc) + " gelir, −" + fmt(maint) + " bakım" });
      news.forEach(function (n) { state.log.unshift({ week: state.week, text: "Piyasa: " + n.text }); });
      state.lastSummary = { week: state.week, income: inc, maintenance: maint, news: news.map(function (n) { return n.text; }), missedQuests: missed, auctionsClosed: closed, jobs: wjobs, jobEarned: wearned, delivered: wdeliv };
      return { income: inc, maintenance: maint, news: news, missedQuests: missed, auctionsClosed: closed, jobs: wjobs, jobEarned: wearned, delivered: wdeliv };
    }
    // Gün: 7 gün = 1 hafta. Günü bitirmek saatleri yeniler; 7. günün sonunda hafta biter.
    function advanceDay(state) {
      var earned = state.dayStats ? state.dayStats.earned : 0, jobs = state.dayStats ? state.dayStats.jobs : 0;
      var out = { earned: earned, jobs: jobs, weekEnded: false, day: state.day, expired: [] };
      (state.contracts || []).forEach(function (c) { c.daysLeft--; });
      var expired = (state.contracts || []).filter(function (c) { return c.daysLeft <= 0; });
      expired.forEach(function (c) { state.reputation = Math.max(0, state.reputation - 1); state.log.unshift({ week: state.week, text: "Sözleşme süresi doldu: " + c.customer + " (" + c.wantLabel + ")" }); out.expired.push(c); });
      state.contracts = (state.contracts || []).filter(function (c) { return c.daysLeft > 0; });
      if ((state.day || 1) >= DAYS_PER_WEEK) { out.week = advanceWeek(state); out.weekEnded = true; }
      else { state.day = (state.day || 1) + 1; state.hours = DAY_HOURS; state.takenJobs = []; state.dayStats = { earned: 0, jobs: 0 }; }
      out.newDay = state.day;
      return out;
    }

    // ---- Garaj ve dekor ----
    function upgradeGarage(state) {
      var next = GARAGE_TIERS[state.garage.tier];
      if (!next) return { ok: false, reason: "En büyük garaja sahipsin." };
      if (state.reputation < next.rep) return { ok: false, reason: next.name + " için itibar " + next.rep + " gerekli." };
      if (state.balance < next.price) return { ok: false, reason: "Bakiye yetersiz (" + fmt(next.price) + " gerekli)." };
      state.balance -= next.price; state.garage.tier = next.tier; state.reputation += 25;
      state.log.unshift({ week: state.week, text: next.name + " satın alındı" });
      return { ok: true, tier: next };
    }
    function decorOptions(state) {
      var g = state.garage; g.decor = g.decor || { floor: "beton", wall: "siva", light: "gunduz", props: ["tezgah", "lastik"] }; g.owned = g.owned || {};
      var out = {};
      Object.keys(DECOR).forEach(function (grp) {
        out[grp] = DECOR[grp].map(function (o) {
          var owned = o.price === 0 || !!g.owned[grp + ":" + o.id];
          var active = grp === "props" ? g.decor.props.indexOf(o.id) >= 0 : g.decor[grp] === o.id;
          return { opt: o, owned: owned, active: active, tierLocked: o.needTier && g.tier < o.needTier };
        });
      });
      return out;
    }
    function setDecor(state, group, id) {
      if (!isUnlocked(state, "dekor")) return { ok: false, reason: "Dekorasyon için itibar 40 gerekli." };
      var o = (DECOR[group] || []).find(function (x) { return x.id === id; }); if (!o) return { ok: false, reason: "Seçenek yok." };
      var g = state.garage; decorOptions(state);
      if (o.needTier && g.tier < o.needTier) return { ok: false, reason: "Bu seçenek " + GARAGE_TIERS[o.needTier - 1].name + " gerektirir." };
      var key = group + ":" + id;
      if (o.price > 0 && !g.owned[key]) {
        if (state.balance < o.price) return { ok: false, reason: "Bakiye yetersiz (" + fmt(o.price) + ")." };
        state.balance -= o.price; g.owned[key] = true; state.reputation += 3;
        state.log.unshift({ week: state.week, text: "Garaj dekoru alındı: " + o.name });
      }
      if (group === "props") { var i = g.decor.props.indexOf(id); if (i >= 0) g.decor.props.splice(i, 1); else g.decor.props.push(id); }
      else g.decor[group] = id;
      return { ok: true };
    }

    // ---- Koleksiyon ----
    function ownedBaseIds(state) {
      var set = {};
      state.cars.forEach(function (c) { if (!c.isRestorationProject) set[baseModelId(model(c))] = true; });
      return set;
    }
    function collectionProgress(state) {
      var owned = ownedBaseIds(state);
      return collections.map(function (col) {
        var members = catalog.filter(function (m) { return !m.restorationOf && m.collections.indexOf(col.id) >= 0; });
        var have = members.filter(function (m) { return owned[m.id]; });
        return { col: col, members: members, have: have.length, total: members.length,
                 complete: members.length > 0 && have.length === members.length,
                 rewarded: state.completedCollections.indexOf(col.id) >= 0 };
      });
    }
    function checkCollections(state) {
      var done = [];
      collectionProgress(state).forEach(function (p) {
        if (p.complete && !p.rewarded) {
          state.completedCollections.push(p.col.id);
          state.balance += p.col.reward; state.reputation += 30; state.stats.moneyEarned += p.col.reward;
          state.log.unshift({ week: state.week, text: "Koleksiyon tamamlandı: " + p.col.name + " (+" + fmt(p.col.reward) + ")" });
          done.push(p.col);
        }
      });
      return done;
    }
    function careerTitle(state) {
      var t = CAREER[0];
      CAREER.forEach(function (c) { if (state.reputation >= c.rep) t = c; });
      var next = CAREER[CAREER.indexOf(t) + 1] || null;
      return { title: t.title, next: next, level: CAREER.indexOf(t) + 1 };
    }

    // ---- Kayıt ----
    function serialize(state) { return JSON.stringify(state); }
    function migrate(data) {
      if (!data || typeof data !== "object") return null;
      if (!data.version || data.version < 2) {
        data.version = 2;
        data.stats = data.stats || { bought: 0, sold: 0, racesWon: 0, restored: 0 };
        data.savedDesigns = data.savedDesigns || [];
        data.completedCollections = data.completedCollections || [];
        (data.cars || []).forEach(function (c) { c.history = c.history || []; c.wheel = c.wheel || 17; });
      }
      if (data.version < 3) {
        data.version = 3;
        var fresh = newGame();
        data.stats = Object.assign(fresh.stats, data.stats || {});
        data.weekStats = emptyWeekStats(); data.partsInventory = []; data.auction = null; data.haggled = {}; data.questsDone = []; data.achievements = []; data.lastSummary = null;
        data.takenListings = data.takenListings || [];
        data.garage = Object.assign({ tier: 1 }, data.garage || {}); data.garage.decor = fresh.garage.decor; data.garage.owned = {};
        (data.cars || []).forEach(function (c) { if (c.lastEventWeek === undefined) c.lastEventWeek = 0; });
      }
      data.medals = data.medals || {}; data.raceStats = data.raceStats || { races: 0, wins: 0, podiums: 0, bestTimes: {} };
      if (data.version < 4) {
        data.version = 4; data.day = 1; data.hours = DAY_HOURS;
        data.careers = {}; data.contracts = []; data.takenJobs = []; data.businesses = []; data.tools = []; data.lastJob = null; data.dayStats = { earned: 0, jobs: 0 };
        data.jobStats = { done: 0, failed: 0, earned: 0, tips: 0, delivered: 0, byCareer: {} };
        if (data.weekStats) { data.weekStats.jobs = 0; data.weekStats.jobsByCareer = {}; data.weekStats.delivered = 0; data.weekStats.trials = 0; }
      }
      // Kataloğa artık ait olmayan araçlar ayıklanır.
      data.cars = (data.cars || []).filter(function (c) { return !!models[c.modelId]; });
      return data;
    }
    function deserialize(str) {
      try { return migrate(JSON.parse(str)); } catch (e) { return null; }
    }

    function findCar(state, vin) { return state.cars.find(function (c) { return c.vin === vin; }); }
    function channelName(ch) {
      return { galeri: "Sıfır galeri", ikinci_el: "İkinci el pazarı", proje: "Hasarlı araç pazarı", ozel_satis: "Özel satış", muzayede: "Müzayede" }[ch] || ch;
    }

    return {
      SAVE_VERSION: SAVE_VERSION, DAY_HOURS: DAY_HOURS, DAYS_PER_WEEK: DAYS_PER_WEEK, EVENT_HOURS: EVENT_HOURS, GARAGE_TIERS: GARAGE_TIERS, RARITY: RARITY, CAREER: CAREER, UNLOCKS: UNLOCKS, DECOR: DECOR,
      hooks: hooks, rng: rng, hash: hash, clamp: clamp, ws: ws, hoursLeft: hoursLeft, spendHours: spendHours, advanceDay: advanceDay, baseModelId: baseModelId,
      RESTORATION_STAGES: RESTORATION_STAGES, EVENT_TIERS: EVENT_TIERS, CIRCUIT_CLASSES: CIRCUIT_CLASSES, EVENTS: EVENTS, QUESTS: QUESTS, ACHIEVEMENTS: ACHIEVEMENTS,
      models: models, catalog: catalog, parts: parts, partsById: partsById, collections: collections,
      newGame: newGame, model: model, garageTier: garageTier, freeSlots: freeSlots, isUnlocked: isUnlocked, unlocks: unlocks,
      avgCondition: avgCondition, effectiveStats: effectiveStats, marketValue: marketValue, sellPrice: sellPrice, trends: trends, trendFactor: trendFactor,
      generateMarket: generateMarket, buy: buy, sell: sell, haggle: haggle,
      generateAuction: generateAuction, auctionBid: auctionBid, auctionPass: auctionPass,
      compatibleParts: compatibleParts, installPart: installPart, removePart: removePart, setPaint: setPaint,
      restorationStageCost: restorationStageCost, advanceRestoration: advanceRestoration,
      weekEvents: weekEvents, eventEligibility: eventEligibility, enterEvent: enterEvent, dragRace: dragRace, carShow: carShow,
      raceFee: raceFee, racePrize: racePrize, raceEligibility: raceEligibility, startRace: startRace, finishRace: finishRace, applyCrashDamage: applyCrashDamage, medalSummary: medalSummary, fmtTime: fmtTime, TRACK_PRIZE: TRACK_PRIZE, CLASS_MUL: CLASS_MUL,
      weeklyQuests: weeklyQuests, checkQuests: checkQuests, checkAchievements: checkAchievements,
      weeklyMaintenance: weeklyMaintenance, weeklyIncome: weeklyIncome, advanceWeek: advanceWeek,
      upgradeGarage: upgradeGarage, decorOptions: decorOptions, setDecor: setDecor,
      collectionProgress: collectionProgress, checkCollections: checkCollections, careerTitle: careerTitle,
      serialize: serialize, deserialize: deserialize, findCar: findCar, channelName: channelName, fmt: fmt
    };
  }

  return { createEngine: createEngine };
});
