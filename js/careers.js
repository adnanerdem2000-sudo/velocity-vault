/* Velocity Vault — meslekler, günlük iş panosu, müşteri sözleşmeleri, dükkânlar ve meslek avantajları.
   Saf JS; alan motoruna (engine.js) eklenti olarak bağlanır: VVCareers.attach(E, { race, tracks }).
   Hiçbir iş burada sabit yazılmaz: şablon × gün tohumu ile deterministik üretilir, yalnızca "yapılan işler" kayıtta tutulur. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.VVCareers = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var LEVEL_XP = [0, 120, 350, 800, 1600];
  var LEVEL_NAMES = ["Çırak", "Kalfa", "Usta", "Baş Usta", "Efsane"];
  var APPROACHES = {
    hizli: { id: "hizli", name: "Hızlı", hours: -1, p: -0.15, pay: 0.9, desc: "1 saat kısa, daha riskli, %10 az ücret" },
    standart: { id: "standart", name: "Standart", hours: 0, p: 0, pay: 1, desc: "" },
    ozenli: { id: "ozenli", name: "Özenli", hours: 1, p: 0.18, pay: 1.08, desc: "1 saat uzun, daha güvenli, %8 fazla ücret" }
  };
  var CUSTOMERS = ["Ayşe K.", "Mehmet D.", "Zeynep A.", "Burak T.", "Elif S.", "Can Y.", "Hakan M.", "Derya B.", "Murat Ö.", "Selin K.", "Emre G.", "Nil P.", "Lena Vogt", "Marco B.", "Aiko T.", "Omar H.", "Galeri Yıldız", "Filo Kiralama A.Ş.", "Belediye araç parkı", "Kurye Express", "Pist Garajı", "Dr. Arslan"];
  var TOW_BODIES = ["pickup", "truck", "van", "offroad"];

  var CAREERS = [
    { id: "yikama", name: "Oto Yıkamacı", short: "Yıkama", desc: "Herkesin başladığı yer. Köpük, cila, sabır.", req: {},
      perks: [{ level: 1, text: "İş panosunda yıkama işleri" }, { level: 2, text: "Kendi araçlarının boyası haftalık yıpranmaz" }, { level: 3, text: "Kendi aracını detaylandır: +15 boya, +15 iç mekân (₺400, 1 saat)" }, { level: 4, text: "Yıkama işleri 1 saat daha kısa" }, { level: 5, text: "Oto Yıkama İstasyonu açılabilir" }],
      business: { name: "Oto Yıkama İstasyonu", price: 25000, income: 2000 },
      templates: [
        { id: "dis", title: "Dış yıkama ve cila", hours: 2, pay: [350, 550], diff: 1, minLevel: 1 },
        { id: "ic", title: "İç-dış detaylı temizlik", hours: 3, pay: [700, 1000], diff: 1, minLevel: 1 },
        { id: "filo", title: "Filo yıkama (6 araç)", hours: 5, pay: [1800, 2600], diff: 2, minLevel: 2 },
        { id: "seramik", title: "Seramik kaplama", hours: 4, pay: [1600, 2400], diff: 3, minLevel: 3, cost: 0.2 },
        { id: "koleksiyon", title: "Koleksiyon aracı detaylandırma", hours: 4, pay: [2200, 3200], diff: 3, minLevel: 4 }
      ] },
    { id: "tamir", name: "Oto Tamirci", short: "Tamir", desc: "Arıza bul, parça değiştir, müşteri yola çıksın.", req: { tool: "takim" }, tool: { id: "takim", name: "Takım çantası ve krikolar", price: 2500 },
      perks: [{ level: 1, text: "Tamir işleri (parça maliyeti düşülür, kâr marjı sende)" }, { level: 2, text: "Ekspertiz gözü: pazarda araçların gerçek durumu görünür" }, { level: 3, text: "Bakım giderleri −%20; kendi aracına motor servisi: +20 motor" }, { level: 4, text: "Parça fiyatı −%10, depodan takmak bedava" }, { level: 5, text: "Tamirhane açılabilir" }],
      business: { name: "Tamirhane", price: 60000, income: 4500 },
      templates: [
        { id: "teshis", title: "Arıza teşhisi", hours: 1, pay: [300, 500], diff: 1, minLevel: 1 },
        { id: "bakim", title: "Periyodik bakım", hours: 2, pay: [600, 900], diff: 1, minLevel: 1, cost: 0.3 },
        { id: "fren", title: "Fren değişimi", hours: 3, pay: [1200, 1800], diff: 2, minLevel: 1, cost: 0.35 },
        { id: "debriyaj", title: "Debriyaj değişimi", hours: 5, pay: [2800, 3800], diff: 2, minLevel: 2, cost: 0.4 },
        { id: "triger", title: "Triger ve su pompası", hours: 4, pay: [2200, 3000], diff: 3, minLevel: 3, cost: 0.4 },
        { id: "motor", title: "Motor revizyonu", hours: 8, pay: [7000, 10000], diff: 4, minLevel: 4, cost: 0.45 }
      ] },
    { id: "lastik", name: "Lastikçi", short: "Lastik", desc: "Bijon sök, lastik tak, yıldız sırasıyla sık. Hızlı ve sağlam iş.", req: {},
      perks: [{ level: 1, text: "Lastik değişimi ve balans işleri" }, { level: 2, text: "Kendi aracına lastik değişimi bedava (jant boyu değişimi dahil)" }, { level: 3, text: "Lastik işleri 1 saat daha kısa" }, { level: 4, text: "Yarış lastiği montajı: +%20 ücret" }, { level: 5, text: "Lastik Dükkânı açılabilir" }],
      business: { name: "Lastik Dükkânı", price: 30000, income: 2200 },
      templates: [
        { id: "degisim", title: "Lastik değişimi", hours: 1, pay: [300, 480], diff: 1, minLevel: 1 },
        { id: "mevsim", title: "Mevsimlik lastik değişimi", hours: 2, pay: [500, 800], diff: 1, minLevel: 1 },
        { id: "balans", title: "Balans ve rot ayarı", hours: 2, pay: [700, 1000], diff: 2, minLevel: 2 },
        { id: "yaris", title: "Yarış lastiği montajı", hours: 2, pay: [1200, 1800], diff: 3, minLevel: 3 },
        { id: "filo", title: "Filo lastik servisi", hours: 5, pay: [2600, 3600], diff: 3, minLevel: 4 }
      ] },
    { id: "galeri", name: "2. El Pazarlamacı", short: "Galeri", desc: "Al, sat, pazarlık et. Müşteriye doğru aracı bul.", req: {},
      perks: [{ level: 1, text: "Müşteri sözleşmeleri: istenen aracı bul, teslim et, kârı cebe at" }, { level: 2, text: "Pazarlıkta +%5 esneklik" }, { level: 3, text: "Araç satış komisyonu %8 → %4" }, { level: 4, text: "İkinci el pazarında +4 ilan; 3 eşzamanlı sözleşme" }, { level: 5, text: "Galeri açılabilir" }],
      business: { name: "Galeri", price: 120000, income: 8000 },
      templates: [
        { id: "ilan", title: "İlan çekimi ve ekspertiz raporu", hours: 1, pay: [250, 400], diff: 1, minLevel: 1 },
        { id: "konsinye", title: "Konsinye satış", hours: 2, pay: [1500, 4000], diff: 2, minLevel: 1, kind: "commission" },
        { id: "sozlesme", title: "Müşteri talebi", hours: 0, pay: [0, 0], diff: 2, minLevel: 1, kind: "contract" },
        { id: "filo", title: "Filo satışı (kurumsal)", hours: 4, pay: [5000, 8000], diff: 3, minLevel: 3 },
        { id: "premium", title: "Premium müşteri temsilciliği", hours: 3, pay: [3000, 5000], diff: 3, minLevel: 4 }
      ] },
    { id: "boya", name: "Kaportacı ve Boyacı", short: "Boya", desc: "Göçük düzelt, kat kat boya, parlat.", req: { tool: "kabin" }, tool: { id: "kabin", name: "Boya tabancası ve kabin kirası", price: 4000 },
      perks: [{ level: 1, text: "Boya ve kaporta işleri" }, { level: 2, text: "Kendi araçlarını boyamak ve jant değiştirmek bedava" }, { level: 3, text: "Kendi aracına kaporta: +25 gövde" }, { level: 4, text: "Restorasyonda gövde ve boya aşamaları −%30" }, { level: 5, text: "Boyahane açılabilir" }],
      business: { name: "Boyahane", price: 70000, income: 5000 },
      templates: [
        { id: "cizik", title: "Çizik ve göçük onarımı", hours: 2, pay: [700, 1100], diff: 1, minLevel: 1, cost: 0.25 },
        { id: "folyo", title: "Folyo kaplama", hours: 4, pay: [2200, 3000], diff: 2, minLevel: 2, cost: 0.4 },
        { id: "tamboya", title: "Tam boya", hours: 6, pay: [3500, 5000], diff: 3, minLevel: 2, cost: 0.35 },
        { id: "kaporta", title: "Kaporta onarımı", hours: 5, pay: [2600, 3600], diff: 3, minLevel: 3, cost: 0.3 },
        { id: "klasik", title: "Restorasyon boyası (klasik)", hours: 7, pay: [6000, 8500], diff: 4, minLevel: 4, cost: 0.35 }
      ] },
    { id: "tuning", name: "Modifiye Ustası", short: "Tuning", desc: "Yazılım, turbo, süspansiyon. Gücü doğru yere koy.", req: { tool: "dyno", career: { id: "tamir", level: 2 } }, tool: { id: "dyno", name: "Dyno ve ECU arayüzü", price: 6000 },
      perks: [{ level: 1, text: "Modifiye işleri" }, { level: 2, text: "Parça fiyatları −%10" }, { level: 3, text: "Modifiye yarışmasında +8 puan" }, { level: 4, text: "Kademe 4 özel parçalar (yarış ECU, karbon fren, hafif jant) açılır" }, { level: 5, text: "Tuning Atölyesi açılabilir" }],
      business: { name: "Tuning Atölyesi", price: 90000, income: 6000 },
      templates: [
        { id: "ecu", title: "ECU yazılımı", hours: 2, pay: [1200, 1800], diff: 1, minLevel: 1 },
        { id: "susp", title: "Süspansiyon kurulumu", hours: 3, pay: [1800, 2600], diff: 2, minLevel: 1, cost: 0.2 },
        { id: "dyno", title: "Dyno ölçümü ve harita", hours: 2, pay: [1000, 1500], diff: 2, minLevel: 2 },
        { id: "turbo", title: "Turbo kiti montajı", hours: 6, pay: [4500, 6500], diff: 3, minLevel: 3, cost: 0.35 },
        { id: "pist", title: "Pist hazırlığı", hours: 5, pay: [3800, 5200], diff: 3, minLevel: 4 }
      ] },
    { id: "cekici", name: "Çekici Operatörü", short: "Çekici", desc: "Yolda kalanı al, hurdayı taşı, yedieminden çıkar.", req: { vehicle: TOW_BODIES }, rental: 300,
      perks: [{ level: 1, text: "Çekici işleri (pickup, kamyon, van veya arazi aracın yoksa iş başına ₺300 kiralama)" }, { level: 2, text: "Hasarlı araç pazarında fiyatlar −%10" }, { level: 3, text: "Her hafta bir yediemin ilanı: yarı fiyata proje araç" }, { level: 4, text: "Çekici işleri 1 saat daha kısa" }, { level: 5, text: "Nakliye Filosu açılabilir" }],
      business: { name: "Nakliye Filosu", price: 80000, income: 5500 },
      templates: [
        { id: "yol", title: "Yol yardımı", hours: 2, pay: [700, 1000], diff: 1, minLevel: 1, route: { laps: 0.75, pickup: 0.4 } },
        { id: "kaza", title: "Kaza çekimi", hours: 3, pay: [1200, 1700], diff: 2, minLevel: 1, route: { laps: 1, pickup: 0.5 } },
        { id: "nakliye", title: "Uzun mesafe nakliye", hours: 6, pay: [2800, 3600], diff: 2, minLevel: 2, route: { laps: 1.75, heavy: true } },
        { id: "yediemin", title: "Yediemin tahliyesi", hours: 4, pay: [1800, 2400], diff: 3, minLevel: 3, route: { laps: 1, pickup: 0.5 } },
        { id: "kapali", title: "Koleksiyon aracı nakliyesi (kapalı kasa)", hours: 5, pay: [3500, 4800], diff: 3, minLevel: 4, route: { laps: 1.5, heavy: true } }
      ] },
    { id: "sofor", name: "Şoför ve Kurye", short: "Şoför", desc: "Kendi aracınla taşı: paket, misafir, gelin, film ekibi. Araç ne kadar özelse ücret o kadar yüksek.", req: { ownCar: true },
      perks: [{ level: 1, text: "Kendi aracınla sürüş işleri (km ve yıpranma ekler)" }, { level: 2, text: "Düğün ve şehirlerarası transfer işleri" }, { level: 3, text: "Film seti işleri; sürüş işlerinde yıpranma yarıya iner" }, { level: 4, text: "Sürüş işleri ücreti +%20" }, { level: 5, text: "VIP Transfer Şirketi açılabilir" }],
      business: { name: "VIP Transfer Şirketi", price: 65000, income: 4500 },
      templates: [
        { id: "kurye", title: "Kargo kuryesi", hours: 3, km: [60, 140], base: 400, perKm: 4, diff: 1, minLevel: 1, kind: "drive", need: {} },
        { id: "vip", title: "VIP transfer", hours: 3, km: [30, 90], base: 700, perKm: 6, diff: 1, minLevel: 1, kind: "drive", need: { bodies: ["sedan", "suv", "wagon"], minCond: 70, minValue: 25000 } },
        { id: "dugun", title: "Düğün arabası", hours: 4, km: [40, 80], base: 1500, perKm: 5, diff: 2, minLevel: 2, kind: "drive", need: { bodies: ["classic", "roadster", "muscle", "coupe"], minCond: 75, minRarity: 2 } },
        { id: "sehirlerarasi", title: "Şehirlerarası özel transfer", hours: 6, km: [250, 450], base: 1200, perKm: 5, diff: 2, minLevel: 2, kind: "drive", need: { bodies: ["sedan", "suv", "wagon"], minCond: 60 } },
        { id: "film", title: "Film seti aracı", hours: 5, km: [20, 60], base: 2600, perKm: 0, diff: 3, minLevel: 3, kind: "drive", need: { categories: ["Muscle", "Klasik", "JDM", "Süper", "Hiper"], minCond: 70 } }
      ] },
    { id: "test", name: "Test Pilotu", short: "Test", desc: "Üreticilerin araçlarını hedef sürenin altında sür. Gerçek pist, gerçek kronometre.", req: { racesOrMedal: true },
      perks: [{ level: 1, text: "Test sürüşü işleri: ödünç araçla zamana karşı tek tur" }, { level: 2, text: "Yarış giriş ücretleri −%25" }, { level: 3, text: "Nitro deposu +1 saniye" }, { level: 4, text: "Yarış ödülleri +%15" }, { level: 5, text: "Sponsorluk: her hafta +₺3.000" }],
      business: null,
      templates: [
        { id: "fabrika", title: "Fabrika test sürüşü", hours: 2, pay: [1500, 2500], diff: 1, minLevel: 1, kind: "trial", loaner: { maxRarity: 2, minYear: 2005 }, target: 1.08 },
        { id: "egitmen", title: "Sürüş eğitmenliği", hours: 3, pay: [1200, 1800], diff: 1, minLevel: 2 },
        { id: "lastik", title: "Lastik testi", hours: 3, pay: [2000, 3000], diff: 2, minLevel: 2, kind: "trial", loaner: { maxRarity: 3 }, target: 1.05 },
        { id: "prototip", title: "Prototip testi", hours: 3, pay: [4000, 6000], diff: 3, minLevel: 3, kind: "trial", loaner: { bodies: ["super", "hyper"] }, target: 1.06 },
        { id: "rekor", title: "Rekor denemesi", hours: 4, pay: [6000, 9000], diff: 4, minLevel: 4, kind: "trial", loaner: { bodies: ["hyper", "race"] }, target: 1.02 }
      ] },
    { id: "ekspertiz", name: "Oto Ekspertiz Uzmanı", short: "Ekspertiz", desc: "Değer biç, hasar tespit et, raporla. Piyasayı herkesten önce oku.", req: { anyCareer: [{ id: "galeri", level: 2 }, { id: "tamir", level: 2 }] },
      perks: [{ level: 1, text: "Ekspertiz işleri" }, { level: 2, text: "Pazarda piyasa değeri tahmini görünür (fiyat/değer)" }, { level: 3, text: "Gelecek haftanın piyasa trendleri önceden görünür" }, { level: 4, text: "Müzayedede rakiplerin tavanı tahmini görünür" }, { level: 5, text: "Ekspertiz Ofisi açılabilir" }],
      business: { name: "Ekspertiz Ofisi", price: 50000, income: 3500 },
      templates: [
        { id: "rapor", title: "Ekspertiz raporu", hours: 1, pay: [400, 600], diff: 1, minLevel: 1 },
        { id: "sigorta", title: "Sigorta hasar tespiti", hours: 2, pay: [900, 1400], diff: 2, minLevel: 1 },
        { id: "katalog", title: "Müzayede katalogu hazırlama", hours: 4, pay: [1800, 2600], diff: 2, minLevel: 2 },
        { id: "klasik", title: "Klasik araç değerlemesi", hours: 3, pay: [2000, 3000], diff: 3, minLevel: 3 },
        { id: "bilirkisi", title: "Bilirkişi raporu", hours: 4, pay: [3200, 4500], diff: 4, minLevel: 4 }
      ] }
  ];
  var byId = {}; CAREERS.forEach(function (c) { byId[c.id] = c; });

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function round(v) { return Math.round(v); }
  function levelOf(xp) { var l = 0; for (var i = 0; i < LEVEL_XP.length; i++) if (xp >= LEVEL_XP[i]) l = i + 1; return l; }

  function attach(E, deps) {
    deps = deps || {};
    var R = deps.race || null, TRACKS = deps.tracks || [];
    var rng = E.rng, hash = E.hash, fmt = E.fmt;
    var catalog = E.catalog.filter(function (m) { return !m.restorationOf; });
    var ghostLapCache = {}, trackCache = {};

    function career(state, id) { state.careers = state.careers || {}; if (!state.careers[id]) state.careers[id] = { xp: 0, level: 0, jobs: 0, earned: 0 }; return state.careers[id]; }
    function level(state, id) { var c = state.careers && state.careers[id]; return c ? c.level : 0; }
    function hasTool(state, id) { return (state.tools || []).indexOf(id) >= 0; }
    function hasBusiness(state, id) { return (state.businesses || []).indexOf(id) >= 0; }
    function towVehicle(state) { return state.cars.find(function (c) { return !c.isRestorationProject && TOW_BODIES.indexOf(E.model(c).body) >= 0; }); }
    function drivableCars(state) { return state.cars.filter(function (c) { return !c.isRestorationProject && c.condition.engine >= 40; }); }

    // Meslek kilidi: neden kapalı?
    function lockReason(state, def) {
      var q = def.req || {};
      if (q.tool && !hasTool(state, q.tool) && !(state.employment && state.employment[def.id])) return { reason: def.tool.name + " gerekir (" + fmt(def.tool.price) + ")", tool: def.tool };
      if (q.career && level(state, q.career.id) < q.career.level) return { reason: byId[q.career.id].name + " " + LEVEL_NAMES[q.career.level - 1] + " (seviye " + q.career.level + ") gerekir" };
      if (q.anyCareer && !q.anyCareer.some(function (x) { return level(state, x.id) >= x.level; })) return { reason: q.anyCareer.map(function (x) { return byId[x.id].name + " seviye " + x.level; }).join(" veya ") + " gerekir" };
      if (q.ownCar && !drivableCars(state).length) return { reason: "Çalışır durumda (motor ≥ 40) kendi aracın olmalı" };
      if (q.racesOrMedal && !((state.raceStats && state.raceStats.races >= 1) || E.medalSummary(state).gold + E.medalSummary(state).silver + E.medalSummary(state).bronze > 0)) return { reason: "Vault Circuit'te en az bir yarış bitirmiş olmalısın" };
      return null;
    }
    function effectiveLevel(state, id) { return Math.max(1, level(state, id)); } // açık mesleklerde iş seviyesi en az 1

    // ---- Günlük iş panosu (deterministik) ----
    function daySeed(state) { return state.seed * 7919 + state.week * 131 + (state.day || 1) * 17 + 5; }
    function pickModel(r, filter) { var pool = catalog.filter(filter || function () { return true; }); if (!pool.length) pool = catalog; return pool[Math.floor(r() * pool.length)]; }
    function trackFor(id) { if (!R) return null; if (!trackCache[id]) trackCache[id] = R.buildTrack(TRACKS.find(function (t) { return t.id === id; })); return trackCache[id]; }
    function ghostLap(trackId, m) {
      var key = trackId + "|" + m.id; if (ghostLapCache[key]) return ghostLapCache[key];
      var st = E.effectiveStats({ modelId: m.id, installedParts: [], condition: { engine: 100, body: 100, interior: 100, paint: 100 } });
      var g = R.ghostTime(trackFor(trackId), R.carParams(st, m, null));
      ghostLapCache[key] = { lap: (g.laps && g.laps[0]) || g.total / trackFor(trackId).laps, total: g.total }; return ghostLapCache[key]; // duran kalkışlı ilk tur
    }
    function makeContract(state, r, def, lvl) {
      var types = ["category", "brand", "body", "era"], type = types[Math.floor(r() * types.length)];
      var values = {}; catalog.forEach(function (m) { if (m.rarity <= 3) values[m[type]] = (values[m[type]] || 0) + 1; });
      var keys = Object.keys(values).filter(function (k) { return values[k] >= 6 && k !== "Restorasyon"; }); if (!keys.length) { type = "body"; keys = ["sedan", "hatch", "suv"]; }
      var value = keys[Math.floor(r() * keys.length)];
      var maxValue = [40000, 90000, 200000, 500000, 1e9][clamp(lvl, 1, 5) - 1];
      var targets = catalog.filter(function (m) { return m[type] === value && m.rarity <= 3 && m.baseValue <= maxValue; });
      if (!targets.length) { targets = catalog.filter(function (m) { return m.rarity <= 2 && m.baseValue <= maxValue; }); var t0 = targets[Math.floor(r() * targets.length)]; type = "brand"; value = t0.brand; targets = catalog.filter(function (m) { return m.brand === value && m.rarity <= 3 && m.baseValue <= maxValue; }); }
      var ref = targets[Math.floor(r() * targets.length)];
      var budget = round(ref.baseValue * (0.98 + r() * 0.3 + (lvl >= 3 ? 0.05 : 0)) / 100) * 100;
      var labels = { category: value + " sınıfı", brand: value + " marka", body: ({ kei: "kei", hatch: "hatchback", sedan: "sedan", wagon: "station wagon", coupe: "coupe", muscle: "muscle", super: "süper", hyper: "hiper", race: "yarış", classic: "klasik", roadster: "roadster", suv: "SUV", offroad: "arazi", pickup: "pickup", van: "van", truck: "kamyon" }[value] || value) + " gövdeli", era: value.replace("s", "") + "'ler dönemi" };
      return { want: { type: type, value: value }, wantLabel: labels[type] + " bir araç", refModel: ref.id, budget: budget, minCond: 60, maxKm: 180000, days: lvl >= 3 ? 4 : 3 };
    }
    function jobBoard(state) {
      var r = rng(daySeed(state)), out = [], taken = state.takenJobs || [];
      CAREERS.forEach(function (def) {
        var locked = lockReason(state, def), lvl = effectiveLevel(state, def.id);
        var count = locked ? 1 : (lvl >= 3 ? 3 : 2);
        var avail = def.templates.filter(function (t) { return t.minLevel <= lvl; }), tease = def.templates.filter(function (t) { return t.minLevel === lvl + 1; });
        // Seçim: mevcut seviyeden ayrı şablonlar; %40 ihtimalle bir sonraki seviyeden "kilitli" bir teklif de görünür
        var chosen = [], av = avail.slice();
        while (chosen.length < count && av.length) chosen.push(av.splice(Math.floor(r() * av.length), 1)[0]);
        if (tease.length && r() < 0.4) chosen.push(tease[Math.floor(r() * tease.length)]);
        for (var i = 0; i < chosen.length; i++) {
          var tpl = chosen[i];          var id = def.id + "_" + tpl.id + "_" + state.week + "_" + (state.day || 1) + "_" + i;
          var star = r() < 0.12 && tpl.kind !== "contract";
          var customer = CUSTOMERS[Math.floor(r() * CUSTOMERS.length)];
          var carM = pickModel(r, function (m) { return m.rarity <= (def.id === "test" ? 5 : 3); });
          var job = { id: id, career: def.id, careerName: def.name, tpl: tpl, title: (star ? "★ " : "") + tpl.title, customer: customer, carName: carM.brand + " " + carM.model + " " + carM.year, modelId: carM.id,
                      hours: tpl.hours, diff: tpl.diff + (star ? 1 : 0), minLevel: tpl.minLevel, kind: tpl.kind || "standard", star: star, locked: !!locked, lockReason: locked ? locked.reason : null, levelLocked: tpl.minLevel > lvl };
          var payMul = (1 + 0.05 * (lvl - 1)) * (star ? 1.4 : 1);
          if (job.kind === "commission") { var cm = pickModel(r, function (m) { return m.rarity <= 4 && m.baseValue >= 15000; }); job.carName = cm.brand + " " + cm.model + " " + cm.year; job.modelId = cm.id; job.listPrice = cm.baseValue; job.pay = clamp(round(cm.baseValue * 0.04 * payMul / 50) * 50, 800, 9000); job.note = "Komisyon: araç değerinin %4'ü"; }
          else if (job.kind === "contract") { var ct = makeContract(state, r, def, lvl); Object.assign(job, ct); job.pay = ct.budget; job.title = "Müşteri talebi: " + ct.wantLabel; job.note = "Pazardan bul, teslim et; fark senin."; job.hours = 0; }
          else if (job.kind === "drive") { var km = Math.round(tpl.km[0] + r() * (tpl.km[1] - tpl.km[0])); job.km = km; job.basePay = round((tpl.base + tpl.perKm * km) * payMul); job.pay = job.basePay; job.note = km + " km · aracının değerine göre prim"; }
          else if (job.kind === "trial") {
            var trk = TRACKS.length ? TRACKS[Math.floor(r() * TRACKS.length)] : null;
            var lo = tpl.loaner || {}, loaner = pickModel(r, function (m) { return (!lo.maxRarity || m.rarity <= lo.maxRarity) && (!lo.minYear || m.year >= lo.minYear) && (!lo.bodies || lo.bodies.indexOf(m.body) >= 0) && m.body !== "truck" && m.body !== "van"; });
            job.loanerId = loaner.id; job.carName = loaner.brand + " " + loaner.model + " " + loaner.year; job.trackId = trk ? trk.id : null; job.trackName = trk ? trk.name : "";
            job.pay = round((tpl.pay[0] + r() * (tpl.pay[1] - tpl.pay[0])) * payMul / 10) * 10; job.targetMul = tpl.target;
            job.note = "Hedef: " + job.trackName + " parkurunda 1 tur, hedef sürenin altında";
          }
          else { job.pay = round((tpl.pay[0] + r() * (tpl.pay[1] - tpl.pay[0])) * payMul / 10) * 10; }
          if (!job.listPrice) job.listPrice = carM.baseValue;
          if (tpl.cost) { job.cost = round(job.pay * tpl.cost / 10) * 10; job.note = "Parça/malzeme " + fmt(job.cost) + " peşin; başarısız olursan geri gelmez"; }
          if (def.id === "cekici" && !towVehicle(state)) { job.rental = def.rental; }
          if (def.id === "yikama" && lvl >= 4) job.hours = Math.max(1, job.hours - 1);
          if (def.id === "lastik" && lvl >= 3) job.hours = Math.max(1, job.hours - 1);
          var emp0 = state.employment && state.employment[def.id]; if (emp0) { job.employee = emp0.rank; if (job.pay && job.kind !== "contract") job.pay = round(job.pay * (1 + 0.1 * emp0.rank) / 10) * 10; if (job.basePay) job.basePay = round(job.basePay * (1 + 0.1 * emp0.rank)); }
          if (def.id === "cekici" && lvl >= 4) job.hours = Math.max(1, job.hours - 1);
          if (taken.indexOf(id) < 0) out.push(job);
        }
      });
      return out;
    }
    function trialTarget(job) { if (!R || !job.trackId) return null; var m = E.models[job.loanerId]; var g = ghostLap(job.trackId, m); return { lap: g.lap * job.targetMul, ghostLap: g.lap }; }

    // ---- İş yapma ----
    function xpFor(hours, pay) { return round(hours * 10 + pay / 60); }
    function gainXp(state, id, xp) {
      var c = career(state, id), before = c.level; c.xp += xp; c.level = levelOf(c.xp);
      if (c.level > before) { state.reputation += 10 * c.level; state.log.unshift({ week: state.week, text: byId[id].name + ": " + LEVEL_NAMES[c.level - 1] + " seviyesine yükseldin!" }); return c.level; }
      return 0;
    }
    function record(state, job, money, xp, ok, text, extra) {
      var c = career(state, job.career); c.jobs++; c.earned += money;
      state.jobStats = state.jobStats || { done: 0, failed: 0, earned: 0, tips: 0, delivered: 0, byCareer: {} };
      if (ok) state.jobStats.done++; else state.jobStats.failed++;
      state.jobStats.earned += money; state.jobStats.byCareer[job.career] = (state.jobStats.byCareer[job.career] || 0) + 1;
      var w = E.ws(state); w.jobEarned = (w.jobEarned || 0) + money; if (ok) { w.jobs++; w.jobsByCareer[job.career] = (w.jobsByCareer[job.career] || 0) + 1; } // haftalık görevler yalnızca başarılı işleri sayar
      state.dayStats = state.dayStats || { earned: 0, jobs: 0 }; state.dayStats.earned += money; state.dayStats.jobs++;
      state.balance += money; state.stats.moneyEarned += Math.max(0, money);
      var up = gainXp(state, job.career, xp);
      state.lastJob = Object.assign({ title: job.title, career: job.career, money: money, xp: xp, ok: ok, text: text, week: state.week, day: state.day, levelUp: up }, extra || {});
      state.log.unshift({ week: state.week, text: (ok ? "İş: " : "Başarısız iş: ") + job.title + (money ? " (" + (money > 0 ? "+" : "") + fmt(money) + ")" : "") });
      return state.lastJob;
    }
    function findJob(state, jobId) { return jobBoard(state).find(function (j) { return j.id === jobId; }); }
    function successChance(state, job, approach) {
      var lvl = effectiveLevel(state, job.career);
      return clamp(0.55 + 0.12 * (lvl - job.diff) + (APPROACHES[approach] || APPROACHES.standart).p, 0.2, 0.97);
    }
    function jobHours(job, approach) { var a = APPROACHES[approach] || APPROACHES.standart; return job.hours === 0 ? 0 : Math.max(1, job.hours + a.hours); }

    function doJob(state, jobId, opts) {
      opts = opts || {};
      var job = findJob(state, jobId); if (!job) return { ok: false, reason: "Bu iş artık panoda değil." };
      var def = byId[job.career];
      if (job.locked) return { ok: false, reason: job.lockReason };
      var lvl = effectiveLevel(state, job.career);
      if (job.minLevel > lvl) return { ok: false, reason: def.name + " seviye " + job.minLevel + " gerekir (sen: " + lvl + ")." };
      var approach = APPROACHES[opts.approach] ? opts.approach : "standart";
      if (job.kind === "contract") {
        var max = lvl >= 4 ? 3 : 2; state.contracts = state.contracts || [];
        if (state.contracts.length >= max) return { ok: false, reason: "En fazla " + max + " açık sözleşmen olabilir." };
        var contract = { id: job.id, customer: job.customer, want: job.want, wantLabel: job.wantLabel, budget: job.budget, minCond: job.minCond, maxKm: job.maxKm, daysLeft: job.days, week: state.week, day: state.day };
        state.contracts.push(contract); state.takenJobs.push(job.id);
        state.log.unshift({ week: state.week, text: "Sözleşme alındı: " + job.customer + " · " + job.wantLabel + " · bütçe " + fmt(job.budget) });
        return { ok: true, contract: contract, text: job.customer + " için " + job.wantLabel + " arıyorsun. Bütçe " + fmt(job.budget) + ", " + job.days + " gün." };
      }
      var hours = jobHours(job, approach);
      if (E.hoursLeft(state) < hours) return { ok: false, reason: "Bugün yeterli saatin kalmadı (" + hours + " saat gerekir, " + E.hoursLeft(state) + " kaldı)." };
      var upfront = (job.cost || 0) + (job.rental || 0);
      if (state.balance < upfront) return { ok: false, reason: "Peşin maliyet için bakiye yetersiz (" + fmt(upfront) + ")." };
      var car = null;
      if (job.kind === "drive") {
        car = E.findCar(state, opts.vin); var why = driveEligibility(state, job, car); if (why) return { ok: false, reason: why };
      }
      if (job.kind === "trial" && !opts.auto) {
        if (!R || !job.trackId) opts.auto = true;
        else {
          E.spendHours(state, hours); state.takenJobs.push(job.id);
          var tg = trialTarget(job);
          state.activeTrial = { jobId: job.id, job: job, approach: approach, targetLap: tg.lap, ghostLap: tg.ghostLap, trackId: job.trackId, loanerId: job.loanerId, pay: job.pay, hours: hours };
          return { ok: true, trial: state.activeTrial };
        }
      }
      // Standart çözüm: şans + ödeme
      E.spendHours(state, hours); state.takenJobs.push(job.id);
      var r = rng(state.seed++ * 23 + hash(job.id));
      var p = successChance(state, job, approach), roll = r(), ok = roll < p;
      var pay = round(job.pay * (APPROACHES[approach].pay));
      if (job.kind === "drive") {
        var val = E.marketValue(car), prem = 1 + Math.min(1.2, val / 150000) * 0.6 + (lvl >= 4 ? 0.2 : 0);
        pay = round(job.basePay * prem * APPROACHES[approach].pay);
        var wear = Math.max(1, Math.round(job.km / (lvl >= 3 ? 300 : 150)));
        car.mileageKm += job.km; car.condition.engine = clamp(car.condition.engine - wear, 0, 100); car.condition.paint = clamp(car.condition.paint - 1, 0, 100);
        car.history.push({ week: state.week, event: job.title + " · " + job.km + " km" });
      }
      var tip = 0, text;
      if (ok) {
        if (r() < 0.12 + lvl * 0.03) { tip = round(pay * 0.15 / 10) * 10; state.jobStats = state.jobStats || { tips: 0 }; state.jobStats.tips = (state.jobStats.tips || 0) + tip; }
        state.reputation += job.diff >= 3 ? 3 : 1;
        text = job.customer + " memnun. " + fmt(pay) + " ödendi" + (tip ? ", " + fmt(tip) + " bahşiş" : "") + (job.cost ? " (parça " + fmt(job.cost) + " düşüldü)" : "") + ".";
      } else {
        pay = round(pay * 0.25); state.reputation = Math.max(0, state.reputation - 2);
        text = ["İş istendiği gibi olmadı; müşteri yalnızca ", "Bir aksilik çıktı; kısmi ödeme: ", "Süre aştın, müşteri indirim istedi: "][Math.floor(r() * 3)] + fmt(pay) + ".";
      }
      var xp = ok ? xpFor(hours, job.pay) : round(xpFor(hours, job.pay) * 0.3);
      var res = record(state, job, pay + tip - upfront, xp, ok, text, { chance: p, tip: tip, cost: upfront });
      return Object.assign({ ok: true, success: ok, money: pay + tip - upfront, xp: xp, text: text, levelUp: res.levelUp }, {});
    }
    // ---- 3B atölye ve sürüş oturumları: sonuç şansa değil, oyuncunun yaptığı işe bağlıdır ----
    var SCENE_BY_CAREER = { lastik: "tire", yikama: "wash", boya: "paint", tamir: "repair", tuning: "dyno", ekspertiz: "inspect", galeri: "showroom", cekici: "drive", sofor: "drive" };
    var PAINT_JOB_COLORS = ["#c8102e", "#1f2a44", "#1d4ed8", "#f2c230", "#0b5d3b", "#6a0dad", "#ff8c00", "#2bb5a0", "#101418", "#8c1c2b", "#e07b00", "#5b2a86"];
    var QUALITY_TEXT = {
      wash: ["Müşteri lekeleri gördü, indirim istedi.", "İdare eder; birkaç yer kaldı.", "Temiz iş.", "Pırıl pırıl! Müşteri fotoğraf çekip paylaştı."],
      paint: ["Akmalar ve boşluklar var; iş kabul edilmedi.", "Kabul edilebilir ama akma izleri var.", "Düzgün kat, iyi parlaklık.", "Kusursuz kat: fabrika boyası gibi."],
      inspect: ["Rapor eksik; müşteri başka eksper buldu.", "Rapor çoğu kusuru yakaladı.", "Ayrıntılı, güvenilir rapor.", "Hiçbir kusur gözünden kaçmadı."],
      repair: ["İş yarım kaldı; araç çekiciyle gitti.", "Çalışıyor ama ustalık izi yok.", "Temiz montaj, zamanında teslim.", "Kitabına uygun, ilk seferde."],
      dyno: ["Harita tutmadı, güç düştü.", "Kabul edilebilir harita.", "İyi harita, düzgün eğri.", "Mükemmel eğri; müşteri dyno çıktısını çerçeveletti."],
      showroom: ["Müşteri satın almadan gitti.", "Zor da olsa sattın.", "İyi pazarlık, mutlu müşteri.", "Tam fiyata sattın; müşteri arkadaşını da gönderecek."],
      photo: ["Kareler kullanılamaz.", "Kareler idare eder.", "İyi kareler.", "Katalog kapağı olacak kareler."],
      drive: ["Geç ve sarsıntılı; müşteri şikâyet etti.", "Ulaştın ama zorlandın.", "Zamanında ve rahat.", "Kusursuz sürüş; yolcu bahşiş bıraktı."]
    };
    function qualityBand(q) { return q < 0.5 ? 0 : q < 0.75 ? 1 : q < 0.95 ? 2 : 3; }
    function starsFor(q) { return q < 0.3 ? 1 : q < 0.5 ? 2 : q < 0.75 ? 3 : q < 0.95 ? 4 : 5; }
    function sceneFor(job) {
      if (!job || job.kind === "contract" || job.kind === "trial") return null;
      if (job.career === "galeri") return job.tpl.id === "ilan" ? "photo" : "showroom";
      if (job.career === "ekspertiz") return job.tpl.id === "katalog" ? "photo" : "inspect";
      if (job.career === "test") return null; // sürüş eğitmenliği: sahnesiz
      return SCENE_BY_CAREER[job.career] || null;
    }
    function timeBudget(job, approach) {
      var base = 24 + Math.min(8, job.hours) * 7, m = approach === "hizli" ? 0.78 : approach === "ozenli" ? 1.3 : 1;
      return Math.round(clamp(base * m, 20, 90));
    }
    function rentalTow() { // kiralık çekici: en ucuz kamyon/pickup
      var pool = catalog.filter(function (m) { return m.body === "truck" || m.body === "pickup"; }).sort(function (a, b) { return a.baseValue - b.baseValue; });
      return pool[0] || catalog[0];
    }
    var ghostInstCache = {};
    function ghostForInst(trackId, model, inst) {
      var key = trackId + "|" + (inst ? inst.vin + "|" + (inst.installedParts || []).join(",") + "|" + Math.round(inst.condition.engine / 10) : model.id);
      if (ghostInstCache[key]) return ghostInstCache[key];
      var st = E.effectiveStats(inst || { modelId: model.id, installedParts: [], condition: { engine: 100, body: 100, interior: 100, paint: 100 } });
      var g = R.ghostTime(trackFor(trackId), R.carParams(st, model, inst || null));
      ghostInstCache[key] = g; return g;
    }
    function driveRoute(job, vehicleModel, vehicleInst, approach) {
      if (!R || !TRACKS.length) return null;
      var trk = TRACKS[hash(job.id + "r") % TRACKS.length], tr = job.tpl.route || {};
      var laps = tr.laps || clamp(Math.round((0.5 + (job.km || 60) / 250) * 4) / 4, 0.75, 2.5);
      var n = Math.max(2, Math.round(laps * 4)), cps = [];
      for (var i = 1; i <= n; i++) cps.push(Math.round(laps * i / n * 1000) / 1000);
      var g = ghostForInst(trk.id, vehicleModel, vehicleInst), perLap = g.total / trackFor(trk.id).laps;
      var heavyFrac = tr.heavy ? 1 : tr.pickup ? 1 - tr.pickup / laps : 0; // ağır (çekerken) gidilen pay
      var target = perLap * laps * 1.22 * (1 + heavyFrac * 0.22) * (approach === "hizli" ? 0.93 : approach === "ozenli" ? 1.1 : 1);
      return { trackId: trk.id, trackName: trk.name, laps: laps, checkpoints: cps, pickupAt: tr.pickup || null, heavy: !!tr.heavy, targetTime: Math.round(target * 10) / 10, comfort: job.career === "sofor" };
    }
    function startJob(state, jobId, opts) {
      opts = opts || {};
      var job = findJob(state, jobId); if (!job) return { ok: false, reason: "Bu iş artık panoda değil." };
      if (job.locked) return { ok: false, reason: job.lockReason };
      var def = byId[job.career], lvl = effectiveLevel(state, job.career);
      if (job.minLevel > lvl) return { ok: false, reason: def.name + " seviye " + job.minLevel + " gerekir (sen: " + lvl + ")." };
      var scene = sceneFor(job); if (!scene) return { ok: false, reason: "Bu iş sahnesiz çözülür.", auto: true };
      if (state.activeJob) return { ok: false, reason: "Önce açık işini bitir." };
      var approach = APPROACHES[opts.approach] ? opts.approach : "standart", hours = jobHours(job, approach);
      if (E.hoursLeft(state) < hours) return { ok: false, reason: "Bugün yeterli saatin kalmadı (" + hours + " saat gerekir, " + E.hoursLeft(state) + " kaldı)." };
      var upfront = (job.cost || 0) + (job.rental || 0);
      if (state.balance < upfront) return { ok: false, reason: "Peşin maliyet için bakiye yetersiz (" + fmt(upfront) + ")." };
      var car = null, vehicleModel = null, rental = false;
      if (job.kind === "drive") { car = E.findCar(state, opts.vin); var why = driveEligibility(state, job, car); if (why) return { ok: false, reason: why }; vehicleModel = E.model(car); }
      else if (job.career === "cekici") { car = towVehicle(state) || null; if (car) vehicleModel = E.model(car); else { vehicleModel = rentalTow(); rental = true; } }
      var session = { jobId: job.id, job: job, approach: approach, hours: hours, vin: car ? car.vin : null, scene: scene, level: lvl, diff: job.diff,
                      timeBudget: timeBudget(job, approach), seed: (state.seed * 31 + hash(job.id)) >>> 0, week: state.week, day: state.day, upfront: upfront, modelId: job.modelId };
      if (scene === "drive") { session.route = driveRoute(job, vehicleModel, car, approach); session.vehicleModelId = vehicleModel.id; session.rental = rental; if (!session.route) return { ok: false, reason: "Sürüş sahnesi için parkur verisi yok.", auto: true }; }
      if (scene === "paint") session.paintTo = PAINT_JOB_COLORS[hash(job.id) % PAINT_JOB_COLORS.length];
      E.spendHours(state, hours); state.takenJobs.push(job.id);
      state.activeJob = session;
      return { ok: true, session: session };
    }
    function driveQuality(session, res) {
      var target = session.route.targetTime, t = res.time;
      var timeScore = t == null ? 0 : t <= target ? 1 : clamp(1 - (t - target) / (target * 0.4), 0, 1);
      var comfort = clamp(1 - 0.07 * (res.walls || 0) - 0.03 * (res.hbTime || 0) - 0.02 * (res.offTime || 0) - 0.5 * ((res.damage || 0) / 100), 0, 1);
      var w = session.route.comfort ? 0.5 : 0.3;
      return { quality: clamp(timeScore * (1 - w) + comfort * w, 0, 1), timeScore: timeScore, comfort: comfort };
    }
    function finishJob(state, res) {
      var s = state.activeJob; if (!s) return { ok: false, reason: "Açık iş yok." };
      state.activeJob = null; res = res || {};
      var job = s.job, lvl = effectiveLevel(state, job.career), aborted = !!res.aborted;
      var q = aborted ? 0 : clamp(res.quality == null ? 0 : res.quality, 0, 1), ok = !aborted && q >= 0.5, perfect = q >= 0.95;
      var ap = APPROACHES[s.approach] || APPROACHES.standart, qualityMul = ok ? 0.8 + 0.45 * q : aborted ? 0 : 0.25;
      var pay = round(job.pay * ap.pay * qualityMul), car = s.vin ? E.findCar(state, s.vin) : null;
      var loss = null;
      if (job.kind === "drive" && car) {
        var val = E.marketValue(car), prem = 1 + Math.min(1.2, val / 150000) * 0.6 + (lvl >= 4 ? 0.2 : 0);
        pay = round(job.basePay * prem * ap.pay * qualityMul);
        var wear = Math.max(1, Math.round(job.km / (lvl >= 3 ? 300 : 150)));
        car.mileageKm += job.km; car.condition.engine = clamp(car.condition.engine - wear, 0, 100); car.condition.paint = clamp(car.condition.paint - 1, 0, 100);
        car.history.push({ week: state.week, event: job.title + " · " + job.km + " km" });
        if (res.damage) loss = E.applyCrashDamage(car, res.damage, 0.7);
      } else if (job.career === "cekici" && car) { car.mileageKm += 40 + job.diff * 20; car.history.push({ week: state.week, event: job.title }); if (res.damage) loss = E.applyCrashDamage(car, res.damage, 0.7); }
      var r = rng(s.seed + 7), tip = 0;
      if (ok && q >= 0.8 && r() < 0.12 + lvl * 0.03 + (q - 0.8) * 1.5) { tip = round(pay * 0.15 / 10) * 10; state.jobStats = state.jobStats || { tips: 0 }; state.jobStats.tips = (state.jobStats.tips || 0) + tip; }
      if (ok) state.reputation += (job.diff >= 3 ? 3 : 1) + (perfect ? 1 : 0); else state.reputation = Math.max(0, state.reputation - 2);
      var band = QUALITY_TEXT[s.scene] || QUALITY_TEXT.wash, text = aborted ? "İşi yarıda bıraktın; müşteri başka usta buldu." : band[qualityBand(q)] + " " + (pay ? fmt(pay) + " ödendi" : "Ödeme yok") + (tip ? ", " + fmt(tip) + " bahşiş" : "") + (s.upfront ? " (malzeme " + fmt(s.upfront) + " düşüldü)" : "") + ".";
      var xp = ok ? round(xpFor(s.hours, job.pay) * (perfect ? 1.25 : 1)) : round(xpFor(s.hours, job.pay) * (aborted ? 0.1 : 0.3));
      var rec = record(state, job, pay + tip - s.upfront, xp, ok, text, { quality: q, tip: tip, cost: s.upfront, scene: s.scene, aborted: aborted });
      var promo = employeeJob(state, job.career, aborted ? 0 : q);
      return { promoted: promo, ok: true, success: ok, quality: q, perfect: perfect, stars: starsFor(q), money: pay + tip - s.upfront, pay: pay, tip: tip, xp: xp, text: text, levelUp: rec.levelUp, aborted: aborted, loss: loss };
    }
    function abandonJob(state) { return finishJob(state, { aborted: true }); }

    function driveEligibility(state, job, car) {
      if (!car) return "Bu iş için garajından bir araç seç.";
      if (car.isRestorationProject) return "Proje araçla sürüş yapılamaz.";
      var m = E.model(car), need = job.tpl.need || {}, cond = E.avgCondition(car);
      if (car.condition.engine < 40) return "Aracın motoru çok kötü durumda.";
      if (need.bodies && need.bodies.indexOf(m.body) < 0 && !(need.minRarity && m.rarity >= need.minRarity)) return "Bu iş " + need.bodies.join("/") + " gövdeli araç ister.";
      if (need.categories && need.categories.indexOf(m.category) < 0) return "Bu iş " + need.categories.join(", ") + " sınıfı araç ister.";
      if (need.minCond && cond < need.minCond) return "Aracın durumu en az " + need.minCond + " olmalı (şu an " + Math.round(cond) + ").";
      if (need.minValue && E.marketValue(car) < need.minValue) return "Bu müşteri en az " + fmt(need.minValue) + " değerinde araç bekliyor.";
      return null;
    }
    function eligibleDriveCars(state, job) { return drivableCars(state).filter(function (c) { return !driveEligibility(state, job, c); }); }

    // Test sürüşü sonucu (yarış sahnesinden veya otomatik)
    function completeTrial(state, lapTime) {
      var t = state.activeTrial; if (!t) return { ok: false, reason: "Aktif test yok." };
      state.activeTrial = null;
      var job = t.job, lvl = effectiveLevel(state, "test"), ok = lapTime != null && lapTime <= t.targetLap;
      var pay = ok ? round(t.pay * APPROACHES[t.approach].pay) : round(t.pay * 0.2);
      var w = E.ws(state); w.trials++;
      if (ok) state.reputation += 3; else state.reputation = Math.max(0, state.reputation - 1);
      var text = ok ? "Hedefin altında: " + E.fmtTime(lapTime) + " (hedef " + E.fmtTime(t.targetLap) + "). Üretici memnun, " + fmt(pay) + " ödendi." : (lapTime == null ? "Test tamamlanmadı; yalnızca yol ücreti " + fmt(pay) + "." : "Hedefi kaçırdın: " + E.fmtTime(lapTime) + " (hedef " + E.fmtTime(t.targetLap) + "). Kısmi ödeme " + fmt(pay) + ".");
      var xp = ok ? xpFor(t.hours, t.pay) : round(xpFor(t.hours, t.pay) * 0.3);
      var res = record(state, job, pay, xp, ok, text, { lapTime: lapTime, target: t.targetLap });
      return { ok: true, success: ok, money: pay, xp: xp, text: text, levelUp: res.levelUp };
    }

    // ---- Sözleşmeler ----
    function contractMatch(state, contract, car) {
      if (!car || car.isRestorationProject) return "Proje araç teslim edilemez.";
      var m = E.model(car), base = E.models[E.baseModelId(m)] || m;
      if (base[contract.want.type] !== contract.want.value) return "İstenen: " + contract.wantLabel + ".";
      if (E.avgCondition(car) < contract.minCond) return "Durum en az " + contract.minCond + " olmalı.";
      if (car.mileageKm > contract.maxKm) return "Kilometre en çok " + contract.maxKm.toLocaleString("tr-TR") + " olmalı.";
      return null;
    }
    function deliverableCars(state, contract) { return state.cars.filter(function (c) { return !contractMatch(state, contract, c); }); }
    function deliverContract(state, contractId, vin) {
      var contract = (state.contracts || []).find(function (c) { return c.id === contractId; }); if (!contract) return { ok: false, reason: "Sözleşme bulunamadı." };
      var car = E.findCar(state, vin), why = contractMatch(state, contract, car); if (why) return { ok: false, reason: why };
      var idx = state.cars.indexOf(car); state.cars.splice(idx, 1);
      var profit = contract.budget - (car.purchasePrice || 0);
      state.contracts = state.contracts.filter(function (c) { return c !== contract; });
      state.stats.sold++; E.ws(state).sold++; E.ws(state).delivered++;
      state.jobStats = state.jobStats || { delivered: 0 }; state.jobStats.delivered = (state.jobStats.delivered || 0) + 1;
      state.reputation += 6;
      var job = { id: contract.id, career: "galeri", title: "Müşteri teslimatı: " + contract.wantLabel, customer: contract.customer };
      var xp = xpFor(3, contract.budget * 0.1);
      var text = contract.customer + " aracı teslim aldı: " + fmt(contract.budget) + (profit >= 0 ? " (kâr " + fmt(profit) + ")" : " (zarar " + fmt(-profit) + ")");
      var m = E.model(car); state.log.unshift({ week: state.week, text: "Teslimat: " + m.brand + " " + m.model + " → " + contract.customer + " · " + fmt(contract.budget) });
      var res = record(state, job, contract.budget, xp, true, text, { profit: profit });
      return { ok: true, money: contract.budget, profit: profit, xp: xp, text: text, levelUp: res.levelUp, completed: E.checkCollections(state) };
    }

    // ---- Araç-gereç ve dükkânlar ----
    function buyTool(state, toolId) {
      var def = CAREERS.find(function (c) { return c.tool && c.tool.id === toolId; }); if (!def) return { ok: false, reason: "Alet bulunamadı." };
      if (hasTool(state, toolId)) return { ok: false, reason: "Zaten sahipsin." };
      if (state.balance < def.tool.price) return { ok: false, reason: "Bakiye yetersiz (" + fmt(def.tool.price) + ")." };
      state.balance -= def.tool.price; state.tools = state.tools || []; state.tools.push(toolId); state.reputation += 2;
      state.log.unshift({ week: state.week, text: def.tool.name + " alındı" });
      return { ok: true, text: def.tool.name + " alındı; " + def.name + " işleri açıldı." };
    }
    function openBusiness(state, careerId) {
      var def = byId[careerId]; if (!def || !def.business) return { ok: false, reason: "Bu meslekte dükkân yok." };
      if (level(state, careerId) < 5) return { ok: false, reason: def.name + " 5. seviye gerekir." };
      if (hasBusiness(state, careerId)) return { ok: false, reason: "Zaten açık." };
      if (state.balance < def.business.price) return { ok: false, reason: "Bakiye yetersiz (" + fmt(def.business.price) + ")." };
      state.balance -= def.business.price; state.businesses = state.businesses || []; state.businesses.push(careerId); state.reputation += 40;
      state.log.unshift({ week: state.week, text: def.business.name + " açıldı: haftalık +" + fmt(def.business.income) });
      return { ok: true, text: def.business.name + " açıldı. Her hafta " + fmt(def.business.income) + " gelir." };
    }

    // ---- Kendi aracına hizmet (meslek avantajı) ----
    var OWN_SERVICES = [
      { id: "detay", career: "yikama", level: 3, name: "Detaylı temizlik", hours: 1, cost: function () { return 400; }, apply: function (c) { c.condition.paint = clamp(c.condition.paint + 15, 0, 100); c.condition.interior = clamp(c.condition.interior + 15, 0, 100); }, desc: "+15 boya, +15 iç mekân" },
      { id: "servis", career: "tamir", level: 3, name: "Motor servisi", hours: 2, cost: function (c) { return Math.max(300, round(E.marketValue(c) * 0.01 / 10) * 10); }, apply: function (c) { c.condition.engine = clamp(c.condition.engine + 20, 0, 100); }, desc: "+20 motor" },
      { id: "kaporta", career: "boya", level: 3, name: "Kaporta düzeltme", hours: 2, cost: function (c) { return Math.max(400, round(E.marketValue(c) * 0.012 / 10) * 10); }, apply: function (c) { c.condition.body = clamp(c.condition.body + 25, 0, 100); }, desc: "+25 gövde" }
    ];
    function ownServices(state) { return OWN_SERVICES.filter(function (s) { return level(state, s.career) >= s.level; }); }
    function doOwnService(state, id, vin) {
      var s = ownServices(state).find(function (x) { return x.id === id; }); if (!s) return { ok: false, reason: "Bu hizmet için meslek seviyen yetersiz." };
      var car = E.findCar(state, vin); if (!car || car.isRestorationProject) return { ok: false, reason: "Uygun araç yok." };
      var cost = s.cost(car);
      if (E.hoursLeft(state) < s.hours) return { ok: false, reason: "Bugün yeterli saatin kalmadı." };
      if (state.balance < cost) return { ok: false, reason: "Bakiye yetersiz (" + fmt(cost) + ")." };
      state.balance -= cost; E.spendHours(state, s.hours); s.apply(car);
      car.history.push({ week: state.week, event: s.name + " (kendi atölyen) · " + fmt(cost) });
      return { ok: true, cost: cost, text: s.name + " yapıldı: " + s.desc + " (" + fmt(cost) + ")" };
    }

    // ---- Meslek bilgisi (arayüz için) ----
    // ---- İşe alım: görüşme, rütbe, mesai, terfi ----
    var RANKS = ["Stajyer", "Eleman", "Kıdemli", "Şef", "Ortak"], PROMO_JOBS = [4, 10, 20, 35], PROMO_Q = [0.55, 0.65, 0.75, 0.82];
    var WAGE = { yikama: 450, tamir: 900, lastik: 550, galeri: 800, boya: 850, tuning: 1100, cekici: 700, sofor: 650, test: 1000, ekspertiz: 950 };
    var EMPLOYERS = { yikama: "Köpük Oto Yıkama", tamir: "Usta Tamirhane", lastik: "Hızlı Lastik", galeri: "Velocity Galeri", boya: "Renk Boyahane", tuning: "Turbo Garaj", cekici: "Çekici Deposu", sofor: "Kurye ve Transfer Ofisi", test: "Vault Circuit", ekspertiz: "Net Ekspertiz" };
    var Q = {
      yikama: [["Boyalı yüzeyi yıkarken önce ne yapılır?", ["Durulayıp tozu alırsın", "Kuru bezle silersin", "Cila sürersin"], 0], ["Seramik kaplamadan önce yüzey nasıl olmalı?", ["Yağlı ve ıslak", "Temiz, kuru ve yağsız", "Tozlu"], 1], ["Sıcak güneşte yıkama neden önerilmez?", ["Su lekesi ve kuruma izi bırakır", "Köpük artar", "Lastik şişer"], 0], ["İç temizlikte deri koltuklar için ne kullanılır?", ["Çamaşır suyu", "Deri temizleyici ve bakım kremi", "Tiner"], 1]],
      tamir: [["Fren pedalı süngerimsi geliyorsa ilk şüphe?", ["Sistemde hava var", "Lastik basıncı", "Silecek suyu"], 0], ["Triger kayışı koparsa ne olabilir?", ["Klima bozulur", "Motor ciddi hasar görebilir", "Radyo susar"], 1], ["Periyodik bakımda mutlaka değişen?", ["Motor yağı ve filtresi", "Direksiyon", "Koltuk kılıfı"], 0], ["Debriyaj kaçırıyorsa belirti?", ["Devir artar, araç hızlanmaz", "Farlar söner", "Kornaya basılmaz"], 0]],
      lastik: [["Bijonlar hangi sırayla sıkılır?", ["Saat yönünde sırayla", "Yıldız (çapraz) sırasıyla", "Rastgele"], 1], ["Lastik üzerindeki DOT kodu neyi gösterir?", ["Üretim tarihini", "Fiyatı", "Rengi"], 0], ["Balans ayarı bozuksa ne hissedilir?", ["Direksiyonda titreme", "Motor ısınması", "Klima kokusu"], 0], ["Kış lastiği ne zaman takılır?", ["Hava 7°C'nin altına inince", "Yazın", "Hiçbir zaman"], 0]],
      galeri: [["Müşteri bütçesini aşan aracı isterse?", ["Yalan söylersin", "Bütçesine uygun seçenekleri gösterirsin", "Müşteriyi gönderirsin"], 1], ["İkinci el araçta ilk bakılacak belge?", ["Ekspertiz ve tramer kaydı", "Radyo kılavuzu", "Kilometre lambası"], 0], ["Pazarlıkta iyi bir taktik?", ["Hiç taviz vermemek", "Aracın artılarını anlatıp makul bir aralık bırakmak", "Fiyatı ikiye katlamak"], 1], ["Kilometresi düşük, bakımları düzenli araç?", ["Değeri yüksektir", "Değeri düşüktür", "Fark etmez"], 0]],
      boya: [["Boya akmasının sebebi?", ["Aynı yere fazla kat atmak", "Az boya", "Soğuk su"], 0], ["Boyadan önce yüzeye ne uygulanır?", ["Zımpara ve astar", "Yağ", "Silikon"], 0], ["Vernik (cila katı) ne işe yarar?", ["Boyayı korur ve parlatır", "Rengi değiştirir", "Aracı hızlandırır"], 0], ["Göçük çekerken boya çatlamaması için?", ["Boyasız göçük düzeltme (PDR) tercih edilir", "Çekiçle sert vurulur", "Isıtıp eritilir"], 0]],
      tuning: [["ECU yazılımı neyi ayarlar?", ["Yakıt ve ateşleme haritasını", "Koltuk ısıtmayı", "Boya rengini"], 0], ["Turbo eklenince neye dikkat edilir?", ["Yakıt, soğutma ve fren yeterliliği", "Lastik rengi", "Radyo gücü"], 0], ["Dyno testi neyi ölçer?", ["Tekerlekteki gücü ve torku", "Lastik basıncını", "Boya kalınlığını"], 0], ["Vuruntu (knock) nedir?", ["Erken yanma, motora zarar verir", "Normal motor sesi", "Fren sesi"], 0]],
      cekici: [["Arızalı aracı çekerken öncelik?", ["Güvenli bağlantı ve dörtlüler", "Hızlı gitmek", "Müzik açmak"], 0], ["Çekerken frenleme mesafesi?", ["Uzar", "Kısalır", "Değişmez"], 0], ["Kaza yerinde ilk iş?", ["Uyarı üçgeni ve güvenlik", "Fotoğraf paylaşmak", "Hemen aracı çekmek"], 0], ["Ağır yükle virajda?", ["Yavaşlayıp geniş dönülür", "Gaza basılır", "El freni çekilir"], 0]],
      sofor: [["Yolcu taşırken konfor için?", ["Yumuşak fren ve hızlanma", "Sert fren", "Yüksek müzik"], 0], ["Teslimat gecikecekse?", ["Müşteriye önceden haber verirsin", "Telefonu kapatırsın", "Paketi bırakırsın"], 0], ["Hız kamerasından geçerken?", ["Sınıra uyarsın", "Hızlanırsın", "Farları yakarsın"], 0], ["Rota planlarken önemli olan?", ["Trafik ve mesafe", "Araç rengi", "Radyo kanalı"], 0]],
      test: [["Pistte en hızlı çizgi?", ["Dıştan gir, apekse dokun, dışa çık", "Hep iç çizgi", "Ortadan git"], 0], ["Viraja girmeden önce?", ["Düz çizgide fren yaparsın", "Virajın ortasında fren", "Fren yapmazsın"], 0], ["Lastikler soğukken?", ["Tutunma düşüktür, ilk tur dikkatli", "En iyi tutunma", "Fark etmez"], 0], ["Test sürüşünde hedef?", ["Tutarlı ve güvenli hızlı tur", "Aracı yıpratmak", "Yavaş gitmek"], 0]],
      ekspertiz: [["Boya kalınlığı ölçerle ne anlaşılır?", ["Boyalı/değişen parça", "Motor gücü", "Lastik yaşı"], 0], ["Şasi numarası neden kontrol edilir?", ["Aracın kimliğini doğrulamak için", "Rengi öğrenmek için", "Hız için"], 0], ["Motor yağında beyaz köpük?", ["Conta/su karışması şüphesi", "Normal", "Yeni yağ"], 0], ["Tramer kaydı neyi gösterir?", ["Sigorta hasar geçmişini", "Vergi borcunu", "Kilometreyi"], 0]]
    };
    function dayKeyOf(state) { return state.week * 7 + (state.day || 1); }
    function employment(state, id) { return state.employment && state.employment[id] || null; }
    function interviewStart(state, id) {
      var def = byId[id]; if (!def) return { ok: false, reason: "Böyle bir meslek yok." };
      if (employment(state, id)) return { ok: false, reason: "Zaten burada çalışıyorsun." };
      state.interviews = state.interviews || {};
      if (state.interviews[id] === dayKeyOf(state)) return { ok: false, reason: "Bugün görüşmen oldu; yarın tekrar gel." };
      var lr = lockReason(state, def); if (lr && !lr.tool) return { ok: false, reason: "Ön koşul: " + lr.reason };
      if (E.hoursLeft(state) < 1) return { ok: false, reason: "Görüşme için en az 1 saatin olmalı." };
      var bank = Q[id] || Q.yikama, r = rng(daySeed(state) + hash(id)), idx = [0, 1, 2, 3].sort(function () { return r() - 0.5; }).slice(0, 3);
      var qs = idx.map(function (i) { var it = bank[i], order = [0, 1, 2].sort(function () { return r() - 0.5; }); return { q: it[0], opts: order.map(function (o) { return it[1][o]; }), correct: order.indexOf(it[2]) }; });
      state.activeInterview = { career: id, qs: qs, day: dayKeyOf(state) };
      return { ok: true, employer: EMPLOYERS[id], questions: qs.map(function (x) { return { q: x.q, opts: x.opts }; }) };
    }
    function interviewFinish(state, answers) {
      var iv = state.activeInterview; if (!iv) return { ok: false, reason: "Açık görüşme yok." };
      state.activeInterview = null; E.spendHours(state, 1);
      var score = iv.qs.reduce(function (s, q, i) { return s + (answers && answers[i] === q.correct ? 1 : 0); }, 0), lvlBonus = level(state, iv.career) >= 2 ? 1 : 0;
      var pass = score + lvlBonus >= 2;
      state.interviews = state.interviews || {};
      if (!pass) { state.interviews[iv.career] = dayKeyOf(state); state.log.unshift({ week: state.week, text: EMPLOYERS[iv.career] + ": iş görüşmesi olumsuz" }); return { ok: true, hired: false, score: score, of: iv.qs.length, correct: iv.qs.map(function (q) { return q.correct; }) }; }
      state.employment = state.employment || {};
      var startRank = level(state, iv.career) >= 3 ? 2 : 1;
      state.employment[iv.career] = { rank: startRank, hired: dayKeyOf(state), jobs: 0, qsum: 0, shifts: 0, lastShift: null };
      career(state, iv.career); state.reputation += 3;
      state.log.unshift({ week: state.week, text: EMPLOYERS[iv.career] + " seni işe aldı: " + RANKS[startRank - 1] });
      return { ok: true, hired: true, score: score, of: iv.qs.length, rank: startRank, rankName: RANKS[startRank - 1], employer: EMPLOYERS[iv.career], correct: iv.qs.map(function (q) { return q.correct; }) };
    }
    function promoCheck(state, id) {
      var e = employment(state, id); if (!e || e.rank >= RANKS.length) return null;
      var n = e.jobs + Math.floor(e.shifts / 2), avg = e.jobs ? e.qsum / e.jobs : 0.7;
      if (n >= PROMO_JOBS[e.rank - 1] && avg >= PROMO_Q[e.rank - 1]) {
        e.rank++; state.reputation += 5 * e.rank; state.log.unshift({ week: state.week, text: EMPLOYERS[id] + ": terfi! " + RANKS[e.rank - 1] });
        return { rank: e.rank, rankName: RANKS[e.rank - 1], employer: EMPLOYERS[id] };
      }
      return null;
    }
    function employeeJob(state, id, q) { var e = employment(state, id); if (!e) return null; e.jobs++; e.qsum += q; return promoCheck(state, id); }
    function shiftWage(state, id) { var e = employment(state, id); if (!e) return 0; var avg = e.jobs ? e.qsum / e.jobs : 0.7; return round((WAGE[id] || 600) * (1 + 0.25 * (e.rank - 1)) * (0.8 + 0.4 * avg) / 10) * 10; }
    function doShift(state, id) {
      var e = employment(state, id); if (!e) return { ok: false, reason: "Burada çalışmıyorsun." };
      if (e.lastShift === dayKeyOf(state)) return { ok: false, reason: "Bugünkü mesaini tamamladın." };
      if (E.hoursLeft(state) < 3) return { ok: false, reason: "Mesai için 3 saat gerekir." };
      E.spendHours(state, 3); var wage = shiftWage(state, id); e.lastShift = dayKeyOf(state); e.shifts++;
      state.balance += wage; state.stats.moneyEarned += wage; gainXp(state, id, 25 + e.rank * 5);
      state.dayStats = state.dayStats || { earned: 0, jobs: 0 }; state.dayStats.earned += wage;
      state.log.unshift({ week: state.week, text: EMPLOYERS[id] + ": mesai · +" + fmt(wage) });
      return { ok: true, wage: wage, promoted: promoCheck(state, id) };
    }
    function quitJob(state, id) { if (!employment(state, id)) return { ok: false, reason: "Burada çalışmıyorsun." }; delete state.employment[id]; state.log.unshift({ week: state.week, text: EMPLOYERS[id] + ": istifa ettin" }); return { ok: true }; }
    function employmentInfo(state, id) {
      var e = employment(state, id); if (!e) return null; var avg = e.jobs ? e.qsum / e.jobs : null;
      return { rank: e.rank, rankName: RANKS[e.rank - 1], employer: EMPLOYERS[id], jobs: e.jobs, shifts: e.shifts, avg: avg, nextJobs: e.rank < RANKS.length ? PROMO_JOBS[e.rank - 1] : null, nextQ: e.rank < RANKS.length ? PROMO_Q[e.rank - 1] : null, progress: e.jobs + Math.floor(e.shifts / 2), wage: shiftWage(state, id), bonus: 10 * e.rank, shiftDone: e.lastShift === dayKeyOf(state) };
    }
    function careerInfo(state) {
      return CAREERS.map(function (def) {
        var c = (state.careers || {})[def.id] || { xp: 0, level: 0, jobs: 0, earned: 0 }, lock = lockReason(state, def), lvl = c.level;
        var next = lvl < 5 ? LEVEL_XP[lvl] : null;
        return { def: def, xp: c.xp, level: lvl, levelName: lvl ? LEVEL_NAMES[lvl - 1] : "—", jobs: c.jobs, earned: c.earned, nextXp: next, prevXp: lvl ? LEVEL_XP[lvl - 1] : 0,
                 locked: !!lock, lockReason: lock ? lock.reason : null, tool: def.tool && !hasTool(state, def.tool.id) ? def.tool : null,
                 business: def.business ? { def: def.business, owned: hasBusiness(state, def.id), canOpen: lvl >= 5 && !hasBusiness(state, def.id) } : null,
                 perks: def.perks.map(function (p) { return { level: p.level, text: p.text, active: lvl >= p.level }; }) };
      });
    }
    function businessIncome(state) { return (state.businesses || []).reduce(function (s, id) { return s + (byId[id] && byId[id].business ? byId[id].business.income : 0); }, 0) + (level(state, "test") >= 5 ? 3000 : 0); }

    // ---- Perk kancaları ----
    E.hooks.dealerCut = function (state) { return level(state, "galeri") >= 3 ? 0.04 : 0.08; };
    E.hooks.haggleFlexBonus = function (state) { return level(state, "galeri") >= 2 ? 0.05 : 0; };
    E.hooks.usedListingsExtra = function (state) { return level(state, "galeri") >= 4 ? 4 : 0; };
    E.hooks.projectPriceMul = function (state) { return level(state, "cekici") >= 2 ? 0.9 : 1; };
    E.hooks.impoundLot = function (state) { return level(state, "cekici") >= 3; };
    E.hooks.maintenanceMul = function (state) { return level(state, "tamir") >= 3 ? 0.8 : 1; };
    E.hooks.partsPriceMul = function (state) { return (level(state, "tamir") >= 4 ? 0.9 : 1) * (level(state, "tuning") >= 2 ? 0.9 : 1); };
    E.hooks.laborFree = function (state) { return level(state, "tamir") >= 4; };
    E.hooks.paintCostMul = function (state) { return level(state, "boya") >= 2 ? 0 : 1; };
    E.hooks.restorationStageMul = function (state, stage) { var m = 1; if (level(state, "boya") >= 4 && (stage === 5 || stage === 6)) m *= 0.7; if (level(state, "tamir") >= 3 && stage === 4) m *= 0.8; return m; };
    E.hooks.raceFeeMul = function (state) { return level(state, "test") >= 2 ? 0.75 : 1; };
    E.hooks.racePrizeMul = function (state) { return level(state, "test") >= 4 ? 1.15 : 1; };
    E.hooks.nitroBonus = function (state) { return level(state, "test") >= 3 ? 1 : 0; };
    E.hooks.paintDecay = function (state) { return level(state, "yikama") < 2; };
    E.hooks.showScoreBonus = function (state) { return level(state, "tuning") >= 3 ? 8 : 0; };
    E.hooks.weeklyExtraIncome = function (state) { return businessIncome(state); };
    E.hooks.partAllowed = function (state, p) { if (!p.requires) return true; return level(state, p.requires.career) >= p.requires.level; };
    function reveals(state) { return { condition: level(state, "tamir") >= 2, value: level(state, "ekspertiz") >= 2, nextTrends: level(state, "ekspertiz") >= 3, auctionMax: level(state, "ekspertiz") >= 4 }; }

    Object.assign(E, {
      CAREERS: CAREERS, LEVEL_XP: LEVEL_XP, LEVEL_NAMES: LEVEL_NAMES, APPROACHES: APPROACHES, careerById: byId,
      RANKS: RANKS, EMPLOYERS: EMPLOYERS, interviewStart: interviewStart, interviewFinish: interviewFinish, doShift: doShift, quitJob: quitJob, employmentInfo: employmentInfo, shiftWage: shiftWage, baseWage: function (id) { return WAGE[id] || 600; },
      jobBoard: jobBoard, doJob: doJob, findJob: findJob, successChance: successChance, jobHours: jobHours, trialTarget: trialTarget, completeTrial: completeTrial,
      driveEligibility: driveEligibility, eligibleDriveCars: eligibleDriveCars, towVehicle: towVehicle,
      contractMatch: contractMatch, deliverableCars: deliverableCars, deliverContract: deliverContract,
      buyTool: buyTool, openBusiness: openBusiness, ownServices: ownServices, doOwnService: doOwnService,
      careerInfo: careerInfo, careerLevel: level, businessIncome: businessIncome, reveals: reveals, lockReason: lockReason,
      startJob: startJob, finishJob: finishJob, abandonJob: abandonJob, sceneFor: sceneFor, driveQuality: driveQuality, timeBudget: timeBudget, starsFor: starsFor, QUALITY_TEXT: QUALITY_TEXT, rentalTow: rentalTow
    });
    return E;
  }

  return { attach: attach, CAREERS: CAREERS, LEVEL_XP: LEVEL_XP, LEVEL_NAMES: LEVEL_NAMES, APPROACHES: APPROACHES };
});
