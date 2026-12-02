/* Velocity Vault — arayüz katmanı. Alan mantığı js/engine.js içindedir; burada yalnızca ekranlar vardır. */
(function () {
  "use strict";
  var D = window.VV_DATA;
  var E = window.VV.createEngine(D.cars, D.parts, D.collections);
  window.VVCareers.attach(E, { race: window.VVRace, tracks: D.tracks || [] });
  var SAVE_KEY = "velocity_vault_save", LEGACY_KEYS = ["velocity_vault_save_v2", "velocity_vault_save_v3"], PREF_KEY = "velocity_vault_prefs";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var state, market, screen = "garaj", selectedVin = null, pendingSell = null, decorOpen = false, summaryDismissed = false;
  var prefs = loadPrefs();

  // ---------- Kayıt ve tercihler ----------
  function load() {
    try {
      var s = localStorage.getItem(SAVE_KEY);
      if (!s) LEGACY_KEYS.forEach(function (k) { if (!s) s = localStorage.getItem(k); });
      if (s) return E.deserialize(s);
    } catch (e) {}
    return null;
  }
  function save() {
    try { localStorage.setItem(SAVE_KEY, E.serialize(state)); setSaveNote("Kaydedildi · hafta " + state.week); }
    catch (e) { setSaveNote("Kayıt yapılamadı (tarayıcı depolaması kapalı)"); }
  }
  function setSaveNote(t) { var el = $("#saveNote"); if (el) el.textContent = t; }
  function loadPrefs() { try { return Object.assign({ theme: "system", graphics: "3d", jobs3d: "on" }, JSON.parse(localStorage.getItem(PREF_KEY) || "{}")); } catch (e) { return { theme: "system", graphics: "3d", jobs3d: "on" }; } }
  function jobs3dOn() { return prefs.jobs3d !== "off" && use3D && !!(window.VVJobs3D && window.VVJobs3D.available()) && !!window.VVRaceScene; }
  function savePrefs() { try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch (e) {} }
  function applyTheme() {
    var root = document.documentElement;
    if (prefs.theme === "system") root.removeAttribute("data-theme"); else root.setAttribute("data-theme", prefs.theme);
  }

  function refreshMarket() { return E.generateMarket(state); }

  // ---------- Yardımcılar ----------
  var fmt = E.fmt;
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c]; }); }
  function toast(msg, kind) {
    var box = $("#toasts"); if (!box) return;
    var t = document.createElement("div"); t.className = "toast show " + (kind || ""); t.textContent = msg; box.appendChild(t);
    while (box.children.length > 3) box.removeChild(box.firstChild);
    setTimeout(function () { t.classList.remove("show"); setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 250); }, 2800);
  }
  function carName(m) { return m.brand + " " + m.model + " " + m.trim; }
  function rarityBadge(m) { return '<span class="badge r' + m.rarity + '">' + E.RARITY[m.rarity] + "</span>"; }
  function condBar(label, v) { return '<div class="cond"><span>' + label + '</span><i><b style="width:' + v + '%"></b></i><em>' + v + '</em></div>'; }
  function mv(inst) { return E.marketValue(inst, state); }

  // Araç görselleri: WebGL varsa 3B modelden render (js/car3d.js), yoksa izometrik SVG (js/carart.js)
  var use3D = prefs.graphics !== "2d" && !!(window.VVCar3D && window.VVCar3D.available());
  var thumbCache = {}, thumbQueue = [], thumbTimer = null;
  function thumbKey(inst, m) { return m.id + "|" + (inst ? inst.paint + "|" + inst.wheel + "|" + (inst.installedParts || []).join(",") + "|" + JSON.stringify(inst.style || null) : ""); }
  function carSvg(inst, m, big) {
    if (!use3D) return window.VVArt.render(m, inst, D.brands, { cls: big ? "car big" : "car" });
    var key = thumbKey(inst, m);
    if (thumbCache[key]) return '<img class="car' + (big ? " big" : "") + '" alt="" src="' + thumbCache[key] + '">';
    if (!thumbQueue.some(function (q) { return q.key === key; })) thumbQueue.push({ key: key, model: m, inst: inst });
    return '<img class="car pending' + (big ? " big" : "") + '" alt="" data-thumb="' + key.replace(/"/g, "") + '">';
  }
  function flushThumbs() {
    thumbTimer = null;
    if (!thumbQueue.length) return;
    var batch = thumbQueue.splice(0, 4);
    batch.forEach(function (q) {
      if (!thumbCache[q.key]) { try { thumbCache[q.key] = window.VVCar3D.thumbnail(q.model, q.inst, D.brands); } catch (e) { thumbCache[q.key] = "data:image/svg+xml;utf8," + encodeURIComponent(window.VVArt.render(q.model, q.inst, D.brands)); } }
      document.querySelectorAll('img[data-thumb="' + q.key.replace(/"/g, "") + '"]').forEach(function (el) { el.src = thumbCache[q.key]; el.classList.remove("pending"); });
    });
    thumbTimer = requestAnimationFrame(flushThumbs);
  }
  function scheduleThumbs() { if (thumbQueue.length && !thumbTimer) thumbTimer = requestAnimationFrame(flushThumbs); }

  // 3B sahneler (garaj + stüdyo), tembel oluşturulur ve ekranlar arasında korunur
  var garage3d = null, stage3d = null, garageKey = "";
  function attachGarage() {
    var box = $("#g3d"); if (!box) return;
    if (!garage3d) garage3d = new window.VVScene3D({ onSelect: function (vin, fromClick) { if (fromClick) { selectedVin = vin; render(); } } });
    var tier = E.garageTier(state), decor = state.garage.decor, key = tier.tier + ":" + tier.slots + ":" + JSON.stringify(decor);
    if (key !== garageKey) { garageKey = key; garage3d.buildGarage(tier.tier, tier.slots, decor); }
    garage3d.setCars(state.cars.map(function (c) { var o = Object.assign({}, c); o.model = E.model(c); return o; }), D.brands, "garage");
    garage3d.attach(box);
    var idx = state.cars.findIndex(function (c) { return c.vin === selectedVin; });
    if (idx !== garage3d.selected) garage3d.select(idx, false);
  }
  function attachStage(car) {
    var box = $("#stage3d"); if (!box) return;
    if (!stage3d) { stage3d = new window.VVScene3D({ autoRotate: true }); stage3d.buildStudio(); }
    var o = Object.assign({}, car); o.model = E.model(car);
    stage3d.setCars([o], D.brands, "studio");
    stage3d.attach(box);
  }

  var BODY_NAMES = { kei: "Kei", hatch: "Hatchback", sedan: "Sedan", wagon: "Station wagon", coupe: "Coupe", muscle: "Muscle", super: "Süper", hyper: "Hiper", race: "Yarış", classic: "Klasik", roadster: "Roadster", suv: "SUV", offroad: "Arazi", pickup: "Pickup", van: "Van", truck: "Kamyon" };

  // İzometrik garaj zemini (WebGL yoksa)
  function garageFloor() {
    var A = window.VVArt, CA = 0.866, SA = 0.5;
    var slots = E.garageTier(state).slots, cols = slots <= 4 ? slots : slots <= 10 ? 5 : 6, rows = Math.ceil(slots / cols);
    var SX = 168, SZ = 108, pad = 28, wallH = 58;
    function P(x, z, y) { return [(x - z) * CA, (x + z) * SA - (y || 0)]; }
    var corners = [P(-pad, -pad), P(rows * SX + pad, -pad), P(rows * SX + pad, cols * SZ + pad), P(-pad, cols * SZ + pad)];
    var xs = corners.map(function (c) { return c[0]; }), ys = corners.map(function (c) { return c[1]; });
    var minX = Math.min.apply(null, xs) - 8, maxX = Math.max.apply(null, xs) + 8, minY = Math.min.apply(null, ys) - wallH - 40, maxY = Math.max.apply(null, ys) + 12;
    function pts(arr) { return arr.map(function (c) { return c[0].toFixed(1) + "," + c[1].toFixed(1); }).join(" "); }
    var h = '<svg class="floor" viewBox="' + minX.toFixed(0) + ' ' + minY.toFixed(0) + ' ' + (maxX - minX).toFixed(0) + ' ' + (maxY - minY).toFixed(0) + '" role="img" aria-label="Garaj zemini">';
    h += '<polygon points="' + pts(corners) + '" fill="#9b9790" stroke="#6b6861" stroke-width="2"/>';
    h += '<polygon points="' + pts([P(-pad, -pad), P(-pad, cols * SZ + pad), P(-pad, cols * SZ + pad, wallH), P(-pad, -pad, wallH)]) + '" fill="#d8d3c8" stroke="#6b6861" stroke-width="1.5"/>';
    h += '<polygon points="' + pts([P(-pad, -pad), P(rows * SX + pad, -pad), P(rows * SX + pad, -pad, wallH), P(-pad, -pad, wallH)]) + '" fill="#c4bfb3" stroke="#6b6861" stroke-width="1.5"/>';
    var placed = [];
    for (var n = 0; n < slots; n++) {
      var i = Math.floor(n / cols), j = n % cols;
      var x0 = i * SX + 10, x1 = (i + 1) * SX - 10, z0 = j * SZ + 8, z1 = (j + 1) * SZ - 8;
      h += '<polygon points="' + pts([P(x0, z0), P(x1, z0), P(x1, z1), P(x0, z1)]) + '" fill="rgba(255,255,255,.06)" stroke="#e8c15a" stroke-width="2" stroke-dasharray="' + (state.cars[n] ? "0" : "6 5") + '"/>';
      placed.push({ n: n, depth: i * SX + j * SZ, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2 });
    }
    placed.sort(function (a, b) { return a.depth - b.depth; });
    placed.forEach(function (sl) {
      var c = state.cars[sl.n]; if (!c) return;
      var m = E.model(c), ctr = P(sl.cx, sl.cz);
      h += '<svg x="' + (ctr[0] - A.CX).toFixed(1) + '" y="' + (ctr[1] - A.CY).toFixed(1) + '" width="' + A.VIEW_W + '" height="' + A.VIEW_H + '" viewBox="0 0 ' + A.VIEW_W + ' ' + A.VIEW_H + '" overflow="visible">' +
        window.VVArt.render(m, c, D.brands).replace(/<svg[^>]*>/, "").replace("</svg>", "") + "</svg>";
    });
    return h + "</svg>";
  }

  // ---------- Ekranlar ----------
  var SCREENS = { sehir: renderSehir, garaj: renderGaraj, isler: renderIsler, pazar: renderPazar, etkinlik: renderEtkinlik, modifiye: renderModifiye, koleksiyon: renderKoleksiyon, katalog: renderKatalog, profil: renderProfil, ayarlar: renderAyarlar };
  // ---------- Vault Şehri (açık dünya) ----------
  var city = null;
  function cityAvailable() { return use3D && !!(window.VVWorldView && window.VVWorld && window.VVCityUI); }
  function getCity() {
    if (!city && cityAvailable()) city = window.VVCityUI({ E: E, D: D, esc: esc, state: function () { return state; }, save: save, toast: toast, afterAction: afterAction, jobCard: jobCard,
      prefs: function () { return prefs; }, savePrefs: savePrefs, openCustoms: function (vin) { openCustoms(vin); }, act: function (a, d) { act(a, d); }, openJob: function (sess, o) { openJob(sess, o); },
      goScreen: function (s) { screen = s; render(); } });
    return city;
  }
  // ---------- 3B modifiye atölyesi ----------
  var customs = null;
  function openCustoms(vin) {
    if (!window.VVCustoms || !use3D) { screen = "modifiye"; render(); return; }
    var back = !!(city && city.isOpen()); if (back) city.hide();
    customs = window.VVCustoms.open({ E: E, D: D, esc: esc, state: state, vin: vin || selectedVin, toast: toast, save: save,
      changed: function (inst) { afterAction(); if (city) city.refreshOwn(inst.vin); },
      onClose: function (inst) { customs = null; if (inst) selectedVin = inst.vin; if (back) { screen = "sehir"; render(); } else render(); } });
    if (!customs && back) city.show();
  }
  function renderSehir() {
    if (!cityAvailable()) return '<section class="panel-head"><div><h2>Vault Şehri</h2><p class="muted">Açık dünya 3B grafik (WebGL) ister. Ayarlar → Grafik bölümünden 3B modelleri aç ya da 3B destekleyen bir cihaz kullan.</p></div></section>';
    return '<section class="panel-head"><div><h2>Vault Şehri</h2><p class="muted">Şehir açılıyor… Kapatıldıysa aşağıdaki düğmeyle geri dön.</p></div><button class="btn" data-act="goto" data-screen="sehir">Şehre dön</button></section>';
  }
  function render() {
    renderHeader();
    document.querySelectorAll(".nav button").forEach(function (b) { b.classList.toggle("on", b.dataset.screen === screen); });
    var main = $("#main");
    main.innerHTML = (SCREENS[screen] || renderGaraj)();
    main.scrollTop = 0;
    if (screen === "sehir" && cityAvailable() && !liveJob && !liveRace) { getCity().open(); getCity().refreshPanel(); }
    else if (city && city.isOpen()) city.hide();
    if (use3D) { attachGarage(); var sc = E.findCar(state, selectedVin) || state.cars[0]; if (screen === "modifiye" && sc) attachStage(sc); }
    scheduleThumbs();
  }

  function renderHeader() {
    var c = E.careerTitle(state), q = E.weeklyQuests(state), open = q.filter(function (x) { return !x.rewarded; }).length;
    $("#balance").textContent = fmt(state.balance);
    $("#week").textContent = "Hafta " + state.week + " · Gün " + (state.day || 1) + "/" + E.DAYS_PER_WEEK;
    var hl = E.hoursLeft(state), he = $("#hours"); if (he) { he.innerHTML = '<span>' + hl + ' / ' + E.DAY_HOURS + ' saat</span><i class="hourbar"><b style="width:' + Math.round(100 * hl / E.DAY_HOURS) + '%"></b></i>'; }
    var db = $("#dayBtn"); if (db) db.textContent = (state.day || 1) >= E.DAYS_PER_WEEK ? "Haftayı bitir →" : "Günü bitir →";
    $("#title").textContent = c.title + " · itibar " + state.reputation + (c.next ? " / " + c.next.rep : "");
    $("#slots").textContent = state.cars.length + " / " + E.garageTier(state).slots + " park yeri";
    $("#balance").classList.toggle("neg", state.balance < 0);
    var qb = $("#questBadge"); if (qb) { qb.textContent = open ? open + " açık görev" : "Görevler tamam"; qb.classList.toggle("done", !open); }
    var pct = c.next ? Math.round(100 * (state.reputation - (E.CAREER[c.level - 1].rep)) / (c.next.rep - E.CAREER[c.level - 1].rep)) : 100;
    var rb = $("#repBar"); if (rb) rb.style.width = Math.max(2, Math.min(100, pct)) + "%";
  }

  function renderSummary() {
    var s = state.lastSummary; if (!s || summaryDismissed || s.week !== state.week || state.week === 1) return "";
    return '<section class="summary"><header><h3>Hafta ' + s.week + ' başladı</h3><button class="btn sm ghost" data-act="ozet-kapat">Kapat</button></header>' +
      '<div class="sumgrid"><div><dt>Gelir</dt><dd class="good">+' + fmt(s.income) + '</dd></div><div><dt>Bakım</dt><dd class="bad">−' + fmt(s.maintenance) + '</dd></div>' +
      (s.jobs !== undefined ? '<div><dt>Geçen haftanın işleri</dt><dd>' + (s.jobs ? s.jobs + ' iş · ' + fmt(s.jobEarned) + (s.delivered ? ' · ' + s.delivered + ' teslimat' : '') : '<span class="muted">İş yapılmadı — İşler ekranına bak</span>') + '</dd></div>' : '') +
      '<div><dt>Piyasa</dt><dd>' + s.news.map(esc).join("<br>") + '</dd></div>' +
      (s.missedQuests.length ? '<div><dt>Kaçan görevler</dt><dd>' + s.missedQuests.map(esc).join("<br>") + '</dd></div>' : '<div><dt>Görevler</dt><dd class="good">Geçen hafta hepsi tamamlandı</dd></div>') +
      (s.auctionsClosed.length ? '<div><dt>Kapanan lotlar</dt><dd>' + s.auctionsClosed.map(esc).join("<br>") + '</dd></div>' : '') + '</div></section>';
  }
  function renderQuests() {
    var q = E.weeklyQuests(state);
    return '<section class="quests"><h3>Haftalık görevler <small>her hafta 3 yeni görev</small></h3><ul>' + q.map(function (x) {
      return '<li class="' + (x.rewarded ? "done" : x.complete ? "ready" : "") + '"><i></i><span>' + esc(x.quest.text) + '</span><b>+' + fmt(x.quest.money) + ' · ' + x.quest.rep + ' itibar</b></li>';
    }).join("") + '</ul></section>';
  }

  function renderGaraj() {
    var tier = E.garageTier(state), next = E.GARAGE_TIERS[state.garage.tier];
    var h = '<section class="panel-head"><div><h2>' + tier.name + '</h2><p class="muted">Haftalık bakım ' + fmt(E.weeklyMaintenance(state)) + ' · haftalık gelir ' + fmt(E.weeklyIncome(state)) + '</p></div><div class="row">' +
      (E.isUnlocked(state, "dekor") ? '<button class="btn ghost" data-act="dekor-ac">' + (decorOpen ? "Dekoru kapat" : "Garajı dekore et") + '</button>' : '<span class="muted small">Dekorasyon: itibar 40</span>') +
      (next ? '<button class="btn ghost" data-act="garaj-yukselt"' + (state.reputation < next.rep ? ' title="İtibar ' + next.rep + ' gerekli"' : '') + '>' + next.name + ' · ' + fmt(next.price) + ' (' + next.slots + ' yer)' + (state.reputation < next.rep ? ' 🔒' : '') + '</button>' : '<span class="muted">En büyük garaj</span>') + '</div></section>';
    h += renderSummary();
    if ((state.fleet || []).length && window.VVCraft) h += '<h3 class="group">Deniz ve hava filosu<small>' + state.fleet.length + ' araç · marinada/havacılıkta yönetilir, şehirde telefonda 🛥️ Filo</small></h3><div class="fleetrow">' + state.fleet.map(function (f) { var t = window.VVCraft.TYPES[f.type]; return '<div class="fleetcard"><span class="ic">' + t.icon + '</span><b>' + esc(t.brand + " " + t.model) + '</b><small>' + (f.damage >= 100 ? '<span class="bad">hurda</span>' : 'hasar %' + (f.damage || 0)) + ' · ' + fmt(t.value) + '</small></div>'; }).join("") + '</div>';
    if (!state.cars.length) {
      h += '<div class="empty"><p>Garaj boş. Pazardan ilk aracını al; başlangıç bütçen ' + fmt(state.balance) + '.</p><p class="muted small">Para lazımsa İşler ekranında oto yıkamadan başla: her gün ' + E.DAY_HOURS + ' saatin var, işler para ve meslek tecrübesi kazandırır.</p><div class="row"><button class="btn" data-act="goto" data-screen="pazar">Pazara git</button><button class="btn ghost" data-act="goto" data-screen="isler">İşlere bak</button></div></div>';
      return h + renderQuests() + renderLog();
    }
    if (use3D) {
      var selCar = E.findCar(state, selectedVin), sm = selCar ? E.model(selCar) : null;
      h += '<div class="g3d" id="g3d"><div class="hud">' + (sm ? '<b>' + esc(sm.brand + " " + sm.model) + '</b><span>' + sm.year + ' · ' + fmt(mv(selCar)) + '</span><button class="btn sm" data-act="goto" data-screen="modifiye" data-vin="' + selCar.vin + '">Modifiye</button><button class="btn sm ghost" data-act="g3d-reset">Görünümü sıfırla</button>' : '<span>Bir araca dokun: döner platformda sergilenir</span>') + '</div></div>';
      h += '<p class="muted small hint">Sürükleyerek döndür, tekerlek veya iki parmakla yakınlaştır, bir araca dokununca sergilenir. Boş park yerleri kesikli çizgili.</p>';
    } else h += '<div class="floorwrap">' + garageFloor() + '</div>';
    if (decorOpen && E.isUnlocked(state, "dekor")) h += renderDecor();
    h += renderQuests();
    h += '<div class="grid">';
    state.cars.forEach(function (c) {
      var m = E.model(c), s = E.effectiveStats(c), v = mv(c);
      var sel = c.vin === selectedVin;
      h += '<article class="card' + (sel ? " sel" : "") + '" data-vin="' + c.vin + '">' + carSvg(c, m) +
        '<header><h3>' + esc(m.brand + " " + m.model) + '</h3><span class="yr">' + m.year + ' ' + esc(m.trim) + '</span>' + rarityBadge(m) + (c.isRestorationProject ? '<span class="badge proj">Proje ' + c.restorationStage + '/8</span>' : '') + (c.lastEventWeek === state.week ? '<span class="badge">Bu hafta yarıştı</span>' : '') + '</header>' +
        '<dl class="stats"><div><dt>hp</dt><dd>' + s.hp + '</dd></div><div><dt>0–100</dt><dd>' + s.accel0to100 + ' sn</dd></div><div><dt>kg</dt><dd>' + s.weightKg + '</dd></div><div><dt>değer</dt><dd>' + fmt(v) + '</dd></div></dl>' +
        '<footer><button class="btn sm" data-act="detay" data-vin="' + c.vin + '">' + (sel ? "Kapat" : "İncele") + '</button>' +
        (c.isRestorationProject ? '<button class="btn sm" data-act="goto" data-screen="modifiye" data-vin="' + c.vin + '">Restore et</button>' : '<button class="btn sm" data-act="goto" data-screen="modifiye" data-vin="' + c.vin + '">Modifiye</button>') +
        '<button class="btn sm ghost" data-act="sat-sor" data-vin="' + c.vin + '">Sat · ' + fmt(E.sellPrice(c, state)) + '</button></footer>' +
        (sel ? renderDetail(c, m, s) : "") +
        (pendingSell === c.vin ? '<div class="confirm">Satış fiyatı ' + fmt(E.sellPrice(c, state)) + ' (galeri payı %8 düşüldü' + (E.trendFactor(m, state) !== 1 ? ', piyasa trendi dahil' : '') + '). Satılsın mı? <button class="btn sm danger" data-act="sat" data-vin="' + c.vin + '">Evet, sat</button><button class="btn sm ghost" data-act="sat-iptal">Vazgeç</button></div>' : "") +
        '</article>';
    });
    return h + "</div>" + renderLog();
  }

  function renderDecor() {
    var opts = E.decorOptions(state), names = { floor: "Zemin", wall: "Duvar", light: "Aydınlatma", props: "Eşyalar" };
    var h = '<section class="decor"><h3>Garaj dekorasyonu <small>bir kez satın al, istediğin zaman değiştir; 3B sahneye anında yansır</small></h3>';
    Object.keys(opts).forEach(function (grp) {
      h += '<div class="decor-row"><span class="lbl">' + names[grp] + '</span><div class="chips">' + opts[grp].map(function (o) {
        var cls = "chip" + (o.active ? " on" : "") + (o.tierLocked ? " locked" : "");
        var price = o.owned ? (o.active ? "seçili" : "sahipsin") : fmt(o.opt.price);
        return '<button class="' + cls + '" data-act="dekor" data-grp="' + grp + '" data-id="' + o.opt.id + '"' + (o.tierLocked ? ' disabled title="' + E.GARAGE_TIERS[o.opt.needTier - 1].name + ' gerekir"' : '') + '>' + esc(o.opt.name) + '<small>' + (o.tierLocked ? "kilitli" : price) + '</small></button>';
      }).join("") + '</div></div>';
    });
    return h + '</section>';
  }

  function renderDetail(c, m, s) {
    var hist = c.history.slice(-6).reverse().map(function (x) { return "<li><span>H" + x.week + "</span>" + esc(x.event) + "</li>"; }).join("");
    var tf = E.trendFactor(m, state);
    return '<div class="detail">' +
      '<div class="spec"><div><dt>Motor</dt><dd>' + esc(m.engine.type) + (m.engine.displacementL ? " " + m.engine.displacementL + " L" : "") + ' · ' + esc(m.engine.aspiration) + '</dd></div>' +
      '<div><dt>Tork</dt><dd>' + s.torqueNm + ' Nm</dd></div><div><dt>Çekiş</dt><dd>' + m.drivetrain + ' · ' + esc(m.transmission.type) + ' ' + m.transmission.gears + '</dd></div>' +
      '<div><dt>Azami hız</dt><dd>' + s.topSpeedKmh + ' km/s</dd></div><div><dt>Yol tutuş / fren</dt><dd>' + s.handling + ' / ' + s.braking + '</dd></div>' +
      '<div><dt>Ağırlık dağılımı</dt><dd>%' + m.weightDistFront + ' ön</dd></div><div><dt>Tüketim</dt><dd>' + m.consumption + (m.engine.type === "elektrik" ? " kWh" : " L") + '/100 km</dd></div>' +
      '<div><dt>Kilometre</dt><dd>' + c.mileageKm.toLocaleString("tr-TR") + ' km</dd></div><div><dt>Üretim</dt><dd>' + m.productionCount.toLocaleString("tr-TR") + ' adet</dd></div>' +
      '<div><dt>Alış</dt><dd>' + fmt(c.purchasePrice) + ' (H' + c.purchasedWeek + ')</dd></div><div><dt>Bakım / hafta</dt><dd>' + fmt(m.maintenanceCost / 4) + '</dd></div><div><dt>Modifiye potansiyeli</dt><dd>' + m.tuningPotential + '/100</dd></div>' +
      (tf !== 1 ? '<div><dt>Piyasa trendi</dt><dd class="' + (tf > 1 ? "good" : "bad") + '">' + (tf > 1 ? "+" : "") + Math.round((tf - 1) * 100) + '%</dd></div>' : '') + '</div>' +
      '<div class="conds">' + condBar("Motor", c.condition.engine) + condBar("Gövde", c.condition.body) + condBar("İç mekân", c.condition.interior) + condBar("Boya", c.condition.paint) + '</div>' +
      (c.installedParts.length ? '<p class="muted">Takılı: ' + c.installedParts.map(function (p) { return esc(E.partsById[p].name); }).join(", ") + '</p>' : '<p class="muted">Orijinal, parça takılı değil.</p>') +
      '<ul class="hist">' + hist + '</ul></div>';
  }

  function renderLog() {
    if (!state.log.length) return "";
    return '<section class="log"><h3>Günlük</h3><ul>' + state.log.slice(0, 10).map(function (l) { return "<li><span>H" + l.week + "</span>" + esc(l.text) + "</li>"; }).join("") + "</ul></section>";
  }

  // ---------- İşler: günlük pano, sözleşmeler, meslekler, dükkânlar ----------
  var jobCarPick = {};
  function careerBadge(id) { var lvl = E.careerLevel(state, id); return '<span class="badge lvl">' + (lvl ? E.LEVEL_NAMES[lvl - 1] + " · " + lvl : "—") + '</span>'; }
  function renderLastJob() {
    var lj = state.lastJob; if (!lj || lj.week !== state.week || lj.day !== state.day) return "";
    return '<section class="jobresult ' + (lj.ok ? "ok" : "fail") + '"><b>' + (lj.ok ? "Tamamlandı" : "Başarısız") + ': ' + esc(lj.title) + (lj.quality != null ? ' <span class="ministars">' + "★".repeat(E.starsFor(lj.quality)) + "☆".repeat(5 - E.starsFor(lj.quality)) + '</span>' : '') + '</b><span>' + esc(lj.text) + '</span><span class="muted small">' + (lj.money >= 0 ? "+" : "") + fmt(lj.money) + ' · +' + lj.xp + ' XP' + (lj.levelUp ? ' · <b class="good">seviye ' + lj.levelUp + '!</b>' : '') + (lj.profit !== undefined ? ' · kâr ' + fmt(lj.profit) : '') + '</span></section>';
  }
  function renderContracts() {
    var cs = state.contracts || []; if (!cs.length) return "";
    var h = '<h3 class="group">Açık sözleşmeler<small>' + cs.length + ' / ' + (E.careerLevel(state, "galeri") >= 4 ? 3 : 2) + ' · istenen aracı pazardan bul, pazarlık et, teslim et</small></h3><div class="grid contracts">';
    cs.forEach(function (c) {
      var cars = E.deliverableCars(state, c);
      h += '<article class="card contract"><header><h3>' + esc(c.customer) + '</h3><span class="badge cat">' + c.daysLeft + ' gün kaldı</span></header>' +
        '<p><b>' + esc(c.wantLabel.charAt(0).toUpperCase() + c.wantLabel.slice(1)) + '</b> · durum ≥ ' + c.minCond + ' · ≤ ' + (c.maxKm / 1000).toFixed(0) + ' bin km</p>' +
        '<dl class="stats"><div><dt>bütçe</dt><dd>' + fmt(c.budget) + '</dd></div><div><dt>uygun araç</dt><dd>' + cars.length + '</dd></div></dl>';
      if (cars.length) h += '<div class="enter"><select class="pick" id="cv-' + c.id + '">' + cars.map(function (x) { var m = E.model(x); return '<option value="' + x.vin + '">' + esc(m.brand + " " + m.model + " " + m.year) + ' · alış ' + fmt(x.purchasePrice) + ' · kâr ' + fmt(c.budget - x.purchasePrice) + '</option>'; }).join("") + '</select><button class="btn sm" data-act="teslim" data-id="' + c.id + '">Teslim et</button></div>';
      else h += '<p class="muted small">Garajında uygun araç yok. Pazar ve müzayedeye bak; ikinci elde pazarlık payını kullan.</p>';
      h += '</article>';
    });
    return h + '</div>';
  }
  function jobCard(job) {
    var def = E.careerById[job.career], lvl = E.careerLevel(state, job.career);
    var h = '<article class="card job' + (job.locked || job.levelLocked ? " locked" : "") + (job.star ? " star" : "") + '"><header><h3>' + esc(job.title) + '</h3><span class="badge cat">' + esc(def.short) + '</span>' + (job.diff >= 3 ? '<span class="badge">zor</span>' : '') + (job.kind === "trial" ? '<span class="badge">zamana karşı</span>' : '') + '</header>' +
      '<p class="muted small">' + esc(job.customer) + ' · ' + esc(job.carName) + (job.trackName ? ' · ' + esc(job.trackName) : '') + '</p>';
    h += '<dl class="stats"><div><dt>süre</dt><dd>' + (job.hours ? job.hours + ' sa' : '—') + '</dd></div><div><dt>ücret</dt><dd>' + fmt(job.pay) + '</dd></div>' + (job.cost ? '<div><dt>parça</dt><dd>−' + fmt(job.cost) + '</dd></div>' : job.rental ? '<div><dt>kiralama</dt><dd>−' + fmt(job.rental) + '</dd></div>' : '<div><dt>seviye</dt><dd>' + job.minLevel + '+</dd></div>') + '</dl>';
    if (job.note) h += '<p class="muted small">' + esc(job.note) + '</p>';
    if (job.locked) { h += '<p class="small bad">🔒 ' + esc(job.lockReason) + '</p>'; var ci = E.careerInfo(state).find(function (x) { return x.def.id === job.career; }); if (ci && ci.tool) h += '<footer><button class="btn sm" data-act="alet-al" data-id="' + ci.tool.id + '"' + (state.balance < ci.tool.price ? " disabled" : "") + '>' + esc(ci.tool.name) + ' al · ' + fmt(ci.tool.price) + '</button></footer>'; return h + '</article>'; }
    if (job.levelLocked) return h + '<p class="small bad">🔒 ' + esc(def.name) + ' seviye ' + job.minLevel + ' gerekir (sen: ' + lvl + ')</p></article>';
    var hl = E.hoursLeft(state), upfront = (job.cost || 0) + (job.rental || 0), canPay = state.balance >= upfront;
    if (job.kind === "contract") return h + '<footer><button class="btn sm" data-act="is-yap" data-id="' + job.id + '" data-approach="standart">Sözleşmeyi al</button></footer></article>';
    if (job.kind === "drive") {
      var cars = E.eligibleDriveCars(state, job);
      if (!cars.length) { var any = state.cars.filter(function (c) { return !c.isRestorationProject; })[0]; return h + '<p class="small bad">' + esc(any ? E.driveEligibility(state, job, any) : "Uygun aracın yok.") + '</p></article>'; }
      h += '<div class="enter"><select class="pick" id="jc-' + job.id + '">' + cars.map(function (x) { var m = E.model(x); return '<option value="' + x.vin + '">' + esc(m.brand + " " + m.model + " " + m.year) + ' · değer ' + fmt(E.marketValue(x)) + '</option>'; }).join("") + '</select></div>';
    }
    if (job.kind === "trial") {
      var tg = E.trialTarget(job), can3d = use3D && !!window.VVRaceScene;
      h += '<p class="small">Hedef tur: <b>' + (tg ? E.fmtTime(tg.lap) : "—") + '</b> · ödünç araç: ' + esc(job.carName) + '</p>';
      h += '<footer><button class="btn sm" data-act="is-yap" data-id="' + job.id + '" data-approach="standart"' + (hl < job.hours ? " disabled" : "") + '>' + (can3d ? "Teste başla" : "Otomatik test") + ' · ' + job.hours + ' sa</button></footer></article>';
      return h;
    }
    var scene = E.sceneFor(job), live = jobs3dOn() && scene;
    if (live) h += '<p class="small jmode">🎮 ' + SCENE_LABEL[scene] + ' <span class="muted">· ' + SCENE_DESC[scene] + '</span></p>';
    h += '<div class="approaches">' + ["hizli", "standart", "ozenli"].map(function (a) {
      var ap = E.APPROACHES[a], hrs = E.jobHours(job, a), p = Math.round(E.successChance(state, job, a) * 100), dis = hl < hrs || !canPay;
      var sub = live ? (scene === "dyno" ? "3 çekiş" : scene === "showroom" ? "pazarlık" : scene === "drive" ? "hedef süre" : E.timeBudget(job, a) + " sn") : "%" + p + " başarı";
      return '<button class="apbtn' + (a === "standart" ? " main" : "") + '" data-act="' + (live ? "is-basla" : "is-yap") + '" data-id="' + job.id + '" data-approach="' + a + '"' + (dis ? ' disabled title="' + (hl < hrs ? "Saat yetmiyor" : "Peşin maliyet için bakiye yetersiz") + '"' : '') + '><b>' + ap.name + '</b><small>' + hrs + ' sa · ' + sub + ' · ' + fmt(Math.round(job.pay * ap.pay)) + '</small></button>';
    }).join("") + '</div>';
    return h + '</article>';
  }
  var SCENE_LABEL = { tire: "Lastik lifti", wash: "Yıkama sahnesi", paint: "Boya kabini", inspect: "Ekspertiz hattı", repair: "Lift ve takım", dyno: "Dyno odası", showroom: "Showroom", photo: "Fotoğraf stüdyosu", drive: "Gerçek sürüş" };
  var SCENE_DESC = { tire: "bijonları sök, lastiği tak, yıldız sırasıyla sık", wash: "süngerle lekeleri sil", paint: "tabancayla eşit kat at, akıtma", inspect: "kusurları bul ve işaretle", repair: "ibre yeşilken vur", dyno: "devri bantta tut", showroom: "müşteriyi ikna et, fiyatı tuttur", photo: "doğru açıyı yakala", drive: "kontrol noktalarına zamanında ve rahat ulaş" };
  var liveJob = null;
  function fmtSec(t) { t = Math.max(0, Math.ceil(t)); return Math.floor(t / 60) + ":" + ("0" + (t % 60)).slice(-2); }
  function starsHtml(n) { var h = '<div class="stars">'; for (var i = 1; i <= 5; i++) h += '<span class="' + (i <= n ? "" : "off") + '">★</span>'; return h + '</div>'; }
  function showroomFacts(model) {
    var st = E.effectiveStats({ modelId: model.id, installedParts: [], condition: { engine: 100, body: 100, interior: 100, paint: 100 } }), r = E.rng(hashStr(model.id) + 3);
    var roomy = ["suv", "van", "wagon", "sedan", "pickup"].indexOf(model.body) >= 0;
    return [
      { key: "performans", text: st.hp + " hp · 0–100 " + st.accel0to100 + " sn · " + st.topSpeedKmh + " km/s: sürüş keyfi için yapılmış" },
      { key: "ekonomi", text: "Haftalık bakım yalnızca " + fmt(Math.round(model.maintenanceCost / 4)) + (model.engine.type === "elektrik" ? " · elektrikli, yakıt derdi yok" : " · " + model.engine.type + " motor, tutumlu") },
      { key: "konfor", text: (BODY_NAMES[model.body] || model.body) + " gövde · " + (roomy ? "geniş iç mekân, aile için rahat" : "oturuşu sıkı, yol tutuşu " + st.handling + "/100") },
      { key: "prestij", text: model.brand + " · " + E.RARITY[model.rarity] + " · koleksiyon değeri " + fmt(model.collectorValue) },
      { key: "fiyat", text: "Liste fiyatı benzerlerinin %" + (3 + Math.round(r() * 6)) + " altında · pazarlık payı var" }
    ];
  }
  function openJob(sess, opts) {
    opts = opts || {}; var fps = !!opts.fps && !!window.VVJobs3D;
    var job = sess.job, model = E.models[sess.modelId] || E.models[job.modelId], timed = sess.scene !== "dyno" && sess.scene !== "showroom";
    var ov = document.createElement("div"); ov.className = "race job"; ov.id = "job";
    ov.innerHTML = '<div class="race-view" id="jobView"></div>' +
      '<div class="hud jhud"><div class="jtop"><div class="hud-top"><div class="hud-pos jtitle"><b>' + esc(job.title) + '</b><small>' + esc(job.customer) + ' · ' + esc(job.carName) + ' · ' + E.APPROACHES[sess.approach].name + '</small></div>' +
      '<div class="hud-time"><b id="jobTime">' + (timed ? fmtSec(sess.timeBudget) : "—") + '</b><small>süre</small></div><div class="hud-lap"><b id="jobPct">0%</b><small id="jobLabel">ilerleme</small></div>' +
      '<button class="btn sm ghost" data-act="is-duraklat">II</button></div>' +
      '<div class="jbars"><i class="bar"><b id="jobBar"></b></i>' + (timed ? '<i class="bar time"><b id="jobTimeBar" style="width:100%"></b></i>' : '') + '</div>' +
      '<div class="jhint" id="jobHint"></div><div class="jstat" id="jobStat"></div></div>' +
      (fps ? '<div class="xhair"></div><div class="jfps muted small">WASD yürü · fare bak (tıkla: kilitle) · sol tık / E kullan · Q/Z ya da tekerlek göz yüksekliği</div>' +
        '<div class="touch jtouch"><div class="tl"><button class="tbtn" data-jmove="-1,0">◀</button><button class="tbtn" data-jmove="0,-1">▲</button><button class="tbtn" data-jmove="0,1">▼</button><button class="tbtn" data-jmove="1,0">▶</button></div><div class="tr"><button class="tbtn gas" data-juse="1">Kullan</button></div></div>' : '') +
      '<div class="jtools"><button class="tbtn" data-jturn="-1" aria-label="Sola döndür">↺</button><button class="tbtn" data-jturn="1" aria-label="Sağa döndür">↻</button></div>' +
      '<div class="jui" id="jobUI"></div></div>' +
      '<div class="race-panel" id="jobPause" hidden><h2>Duraklatıldı</h2><p class="muted small">Yarıda bırakırsan ödeme almazsın, itibar kaybedersin; saatler geri gelmez.</p><div class="row"><button class="btn" data-act="is-devam">Devam</button><button class="btn ghost" data-act="is-birak">İşi bırak</button></div></div>' +
      '<div class="race-panel" id="jobResult" hidden></div>';
    document.body.appendChild(ov); document.body.classList.add("racing");
    var params = { timeBudget: sess.timeBudget, level: sess.level, diff: sess.diff, approach: sess.approach, paintTo: sess.paintTo, seed: sess.seed, plan: job.tpl ? job.tpl.id : "mixed", customer: job.customer };
    if (sess.scene === "showroom") { params.facts = showroomFacts(model); params.listPrice = job.listPrice || model.baseValue; }
    if (fps) ov.classList.add("fps");
    var ctrl = window.VVJobs3D.open($("#jobView"), { scene: sess.scene, model: model, brands: D.brands, ui: $("#jobUI"), params: params, fps: fps,
      onProgress: function (info) {
        var t = $("#jobTime"); if (t && timed) t.textContent = fmtSec(info.timeLeft);
        var tb = $("#jobTimeBar"); if (tb) { tb.style.width = (100 * info.timeLeft / info.timeBudget) + "%"; tb.style.background = info.timeLeft < info.timeBudget * 0.25 ? "#e34f4f" : "#ffc43c"; }
        var pct = $("#jobPct"); if (pct) pct.textContent = Math.round(info.progress * 100) + "%";
        var lb = $("#jobLabel"); if (lb) lb.textContent = info.label || "ilerleme";
        var b = $("#jobBar"); if (b) b.style.width = (info.progress * 100) + "%";
        var hn = $("#jobHint"); if (hn && hn.textContent !== info.hint) hn.textContent = info.hint;
        var stt = $("#jobStat"); if (stt) stt.textContent = info.stat || "";
      },
      onDone: function (res) { endJob(res); },
      onPause: function () { if (liveJob && !liveJob.done) toggleJobPause(); } });
    liveJob = { ctrl: ctrl, session: sess, done: false, fromWorld: !!opts.fps };
    ov.querySelectorAll("[data-jturn]").forEach(function (b) { b.addEventListener("click", function () { ctrl.turn(parseFloat(b.dataset.jturn) * 0.45); }); });
    ov.querySelectorAll("[data-jmove]").forEach(function (b) { var v = b.dataset.jmove.split(",").map(Number), on = function (e) { e.preventDefault(); ctrl.move(v[0], v[1]); }, off = function (e) { e.preventDefault(); ctrl.move(0, 0); }; b.addEventListener("pointerdown", on); b.addEventListener("pointerup", off); b.addEventListener("pointercancel", off); b.addEventListener("pointerleave", off); });
    ov.querySelectorAll("[data-juse]").forEach(function (b) { b.addEventListener("pointerdown", function (e) { e.preventDefault(); ctrl.use(true); }); b.addEventListener("pointerup", function (e) { e.preventDefault(); ctrl.use(false); }); b.addEventListener("pointercancel", function () { ctrl.use(false); }); });
  }
  function toggleJobPause() { if (!liveJob) return; var p = $("#jobPause"); p.hidden = !p.hidden; liveJob.ctrl.setPaused(!p.hidden); }
  function endJob(res) {
    var L = liveJob; if (!L || L.done) return; L.done = true;
    var r = E.finishJob(state, { quality: res.quality }); afterAction(); save();
    var h = '<h2>' + (r.perfect ? "Mükemmel iş!" : r.success ? "İş tamam" : "İş kötü gitti") + '</h2><p class="muted">' + esc(L.session.job.title) + ' · ' + esc(L.session.job.customer) + '</p>' + starsHtml(r.stars) +
      '<p>Kalite <b>%' + Math.round(r.quality * 100) + '</b></p><p class="small muted">' + esc(r.text) + '</p>' +
      '<p class="reward">' + (r.money >= 0 ? "+" : "") + fmt(r.money) + (r.tip ? ' <small>(' + fmt(r.tip) + ' bahşiş dahil)</small>' : '') + ' · +' + r.xp + ' XP' + (r.levelUp ? ' · <b>' + esc(E.careerById[L.session.job.career].name) + ' seviye ' + r.levelUp + '!</b>' : '') + '</p>' +
      (r.promoted ? '<p class="promo">🎉 <b>Terfi!</b> ' + esc(r.promoted.employer) + ' · artık <b>' + esc(r.promoted.rankName) + '</b></p>' : '') +
      '<div class="row"><button class="btn" data-act="is-cik">' + (L.fromWorld ? "Şehre dön" : "İş panosuna dön") + '</button></div>';
    var panel = $("#jobResult"); panel.innerHTML = h; panel.hidden = false;
    var hud = $("#jobPause"); if (hud) hud.hidden = true;
  }
  function closeJob() {
    if (liveJob && !liveJob.done && state.activeJob) { var ab = E.abandonJob(state); toast(ab.text, "warn"); save(); }
    var back = liveJob && liveJob.fromWorld;
    if (liveJob) { liveJob.ctrl.dispose(); liveJob = null; }
    var ov = $("#job"); if (ov) ov.parentNode.removeChild(ov);
    document.body.classList.remove("racing");
    screen = back ? "sehir" : "isler"; render();
    if (back && city) city.returnFromJob();
  }
  function renderIsler() {
    var board = E.jobBoard(state), ds = state.dayStats || { earned: 0, jobs: 0 }, hl = E.hoursLeft(state);
    var can3d = use3D && !!(window.VVJobs3D && window.VVJobs3D.available());
    var h = '<section class="panel-head"><div><h2>İş panosu</h2><p class="muted">Gün ' + (state.day || 1) + '/' + E.DAYS_PER_WEEK + ' · <b>' + hl + ' saat</b> kaldı · bugün ' + fmt(ds.earned) + ' kazandın (' + ds.jobs + ' iş) · haftalık pasif gelir ' + fmt(E.weeklyIncome(state)) + '</p>' +
      (can3d ? '<div class="chips jobsmode"><span class="muted small">İşleri nasıl yapalım?</span><button class="chip' + (prefs.jobs3d !== "off" ? " on" : "") + '" data-act="is3d" data-v="on">3B atölyede oyna</button><button class="chip' + (prefs.jobs3d === "off" ? " on" : "") + '" data-act="is3d" data-v="off">Otomatik çöz</button></div>' : '') +
      '</div><button class="btn" data-act="gun" id="dayBtn2">' + ((state.day || 1) >= E.DAYS_PER_WEEK ? "Haftayı bitir →" : "Günü bitir →") + '</button></section>';
    h += renderLastJob();
    h += renderContracts();
    var open = board.filter(function (j) { return !j.locked; }), locked = board.filter(function (j) { return j.locked; });
    h += '<h3 class="group">Bugünün işleri<small>her gün yenilenir · yaklaşım seç: hızlı risklidir, özenli daha çok kazandırır</small></h3>';
    if (!open.length) h += '<div class="empty small"><p>Bugünlük işler bitti. Günü bitirip yarının panosuna bak.</p></div>';
    var groups = {}; open.forEach(function (j) { (groups[j.career] = groups[j.career] || []).push(j); });
    Object.keys(groups).forEach(function (cid) {
      h += '<h4 class="subgroup">' + esc(E.careerById[cid].name) + ' ' + careerBadge(cid) + '</h4><div class="grid jobs">' + groups[cid].map(jobCard).join("") + '</div>';
    });
    if (locked.length) h += '<h3 class="group">Kilitli meslekler<small>gereksinimi karşıla, işler panoya düşsün</small></h3><div class="grid jobs">' + locked.map(jobCard).join("") + '</div>';
    // Meslekler
    var info = E.careerInfo(state);
    h += '<h3 class="group">Meslekler<small>' + info.filter(function (c) { return c.level >= 1; }).length + ' / ' + info.length + ' aktif · her meslekte 5 seviye, her seviyede gerçek avantaj</small></h3><div class="meslekler">';
    info.forEach(function (c) {
      var pct = c.level === 0 ? 0 : c.nextXp ? Math.round(100 * (c.xp - c.prevXp) / (c.nextXp - c.prevXp)) : 100;
      h += '<section class="meslek' + (c.locked ? " locked" : "") + (c.level >= 5 ? " max" : "") + '"><header><div><h3>' + esc(c.def.name) + '</h3><p class="muted small">' + esc(c.def.desc) + '</p>' + (function () { var ei = E.employmentInfo(state, c.def.id); return ei ? '<p class="small good">💼 ' + esc(ei.employer) + ' · ' + esc(ei.rankName) + ' · iş primi +%' + ei.bonus + '</p>' : '<p class="muted small">💼 İşe girmek için şehirde ' + esc(E.EMPLOYERS[c.def.id] || "iş yerine") + ' git, müdürle görüş.</p>'; })() + '</div><div class="lvl"><b>' + (c.level || "—") + '</b><small>' + (c.level ? c.levelName : "kapalı") + '</small></div></header>' +
        '<i class="bar"><b style="width:' + pct + '%"></b></i><p class="muted small">' + (c.level === 0 ? 'Henüz iş yapılmadı · ilk işle Çırak olursun' : c.nextXp ? c.xp + ' / ' + c.nextXp + ' XP' + ' · ' + c.jobs + ' iş · ' + fmt(c.earned) : 'En üst seviye · ' + c.jobs + ' iş · ' + fmt(c.earned)) + '</p>';
      if (c.locked) h += '<p class="small bad">🔒 ' + esc(c.lockReason) + '</p>' + (c.tool ? '<button class="btn sm" data-act="alet-al" data-id="' + c.tool.id + '"' + (state.balance < c.tool.price ? " disabled" : "") + '>' + esc(c.tool.name) + ' al · ' + fmt(c.tool.price) + '</button>' : '');
      h += '<ul class="perks">' + c.perks.map(function (p) { return '<li class="' + (p.active ? "on" : "") + '"><i>' + (p.active ? "✓" : p.level) + '</i>' + esc(p.text) + '</li>'; }).join("") + '</ul>';
      if (c.business) h += c.business.owned ? '<p class="good small"><b>' + esc(c.business.def.name) + '</b> açık · haftalık +' + fmt(c.business.def.income) + '</p>' : '<button class="btn sm' + (c.business.canOpen ? "" : " ghost") + '" data-act="dukkan-ac" data-id="' + c.def.id + '"' + (!c.business.canOpen || state.balance < c.business.def.price ? " disabled" : "") + '>' + esc(c.business.def.name) + ' aç · ' + fmt(c.business.def.price) + ' <small>(+' + fmt(c.business.def.income) + '/hafta' + (c.level < 5 ? ', seviye 5' : '') + ')</small></button>';
      h += '</section>';
    });
    h += '</div>';
    var bi = E.businessIncome(state);
    if (bi) h += '<p class="muted">Dükkânlardan ve sponsorluktan haftalık ' + fmt(bi) + ' pasif gelir.</p>';
    return h;
  }

  // ---------- Pazar: trendler, müzayede, kanallar, pazarlık ----------
  function renderTrends() {
    var h = '<div class="trends">' + E.trends(state).map(function (t) { return '<span class="chip ' + (t.mult > 1 ? "hot" : "cold") + '">' + esc(t.text) + '</span>'; }).join("");
    if (E.reveals(state).nextTrends) { var nx = E.trends({ seed: state.seed, week: state.week + 1 }); h += '<span class="chip">Gelecek hafta (ekspertiz öngörüsü): ' + nx.map(function (t) { return esc(t.text); }).join(" · ") + '</span>'; }
    return h + '</div>';
  }
  function condLabel(inst) {
    var c = E.avgCondition(inst);
    if (E.reveals(state).condition) return Math.round(c) + '/100';
    return c >= 85 ? 'çok iyi' : c >= 70 ? 'iyi' : c >= 55 ? 'orta' : 'yorgun';
  }
  function valueNote(l) {
    if (!E.reveals(state).value) return '';
    var v = E.marketValue(l.inst, state), ratio = Math.round(100 * l.price / Math.max(1, v));
    return ' · değer ' + fmt(v) + ' <span class="' + (ratio <= 92 ? "good" : ratio >= 110 ? "bad" : "") + '">(fiyat %' + ratio + ')</span>';
  }
  function renderAuction() {
    var a = E.generateAuction(state);
    var h = '<h3 class="group">Müzayede evi<small>' + (a ? "Rezervden başla, rakipleri geç; kimse yükseltemezse tokmak iner. Hafta sonunda kapanır." : "İtibar 40\'ta açılır.") + '</small></h3>';
    if (!a) return h + '<div class="empty small"><p>Müzayede evi için itibarını 40\'a çıkar (ilk alım, ilk yarış, ilk görevler yeter).</p></div>';
    h += '<div class="grid">';
    a.lots.forEach(function (lot) {
      var m = E.models[lot.modelId], lead = lot.leader === "player" ? "Sen" : lot.leader, next = lot.leader === null ? lot.reserve : lot.current + lot.step;
      h += '<article class="card lot' + (lot.done ? (lot.wonBy === "player" ? " won" : " lost") : "") + '">' + carSvg(lot.inst, m) +
        '<header><h3>' + esc(m.brand + " " + m.model) + '</h3><span class="yr">' + m.year + ' ' + esc(m.trim) + '</span>' + rarityBadge(m) + '<span class="badge cat">Müzayede</span></header>' +
        '<dl class="stats"><div><dt>durum</dt><dd>' + condLabel(lot.inst) + '</dd></div><div><dt>km</dt><dd>' + (lot.inst.mileageKm / 1000).toFixed(0) + ' bin</dd></div><div><dt>tahmin</dt><dd>' + fmt(lot.value) + '</dd></div><div><dt>rezerv</dt><dd>' + fmt(lot.reserve) + '</dd></div></dl>' +
        (E.reveals(state).auctionMax ? '<p class="muted small">Ekspertiz öngörüsü: rakiplerin tavanı ~' + fmt(Math.round(Math.max.apply(null, lot.npc.map(function (n) { return n.max; })) * 1.05 / 1000) * 1000) + '</p>' : '') +
        '<div class="bidlog">' + (lot.bids.length ? lot.bids.slice(-4).map(function (b) { return '<div' + (b.who === "Sen" ? ' class="me"' : '') + '><span>' + esc(b.who) + '</span><b>' + fmt(b.amount) + '</b></div>'; }).join("") : '<div class="muted small">Henüz teklif yok · ' + lot.npc.length + ' rakip salonda</div>') + '</div>';
      if (lot.done) h += '<footer><strong class="price">' + fmt(lot.current) + '</strong><span class="badge ' + (lot.wonBy === "player" ? "own" : "") + '">' + (lot.wonBy === "player" ? "Kazandın" : lot.wonBy === "Satılmadı" ? "Satılmadı" : "Kaybettin: " + esc(lot.wonBy)) + '</span></footer>';
      else h += '<footer><strong class="price">' + fmt(lot.current) + (lead ? '<small>' + esc(lead) + ' önde</small>' : '') + '</strong>' +
        (lot.leader === "player" ? '<span class="muted small">Rakipler düşünüyor…</span>' : '<button class="btn sm" data-act="teklif" data-lot="' + lot.id + '"' + (state.balance < next || E.freeSlots(state) <= 0 ? " disabled" : "") + '>Teklif ver · ' + fmt(next) + '</button>') +
        (lot.leader && lot.leader !== "player" ? '<button class="btn sm ghost" data-act="pas" data-lot="' + lot.id + '">Pas geç</button>' : '') + '</footer>';
      h += '</article>';
    });
    return h + '</div>';
  }
  function renderPazar() {
    var groups = [["galeri", "Sıfır galeri", "Sıfır kilometre, tam garanti, pazarlık yok."], ["ikinci_el", "İkinci el pazarı", "Durum ve kilometre fiyatı belirler; her ilanda bir kez pazarlık hakkın var."], ["proje", "Hasarlı araç pazarı", "Ucuz alınır, 8 aşamada restore edilir, koleksiyon değeri kazanır. Pazarlık payı yüksek."], ["ozel_satis", "Özel satış", "Efsanevi araçlar nadiren ve pahalıya çıkar. İtibar 250 gerekir."]];
    var h = '<section class="panel-head"><div><h2>Araç pazarı</h2><p class="muted">Hafta ' + state.week + ' ilanları · boş park yeri: ' + E.freeSlots(state) + '</p></div></section>';
    h += renderTrends();
    h += renderAuction();
    groups.forEach(function (g) {
      var items = market.filter(function (l) { return l.channel === g[0]; });
      if (!items.length) return;
      h += '<h3 class="group">' + g[1] + '<small>' + g[2] + '</small></h3><div class="grid">';
      items.forEach(function (l) {
        var m = l.model, afford = state.balance >= l.price, tf = E.trendFactor(m, state);
        var canHaggle = (l.channel === "ikinci_el" || l.channel === "proje") && !l.haggle;
        h += '<article class="card' + (l.locked ? " locked" : "") + '">' + carSvg(l.inst, m) +
          '<header><h3>' + esc(m.brand + " " + m.model) + '</h3><span class="yr">' + m.year + ' ' + esc(m.trim) + '</span>' + rarityBadge(m) + '<span class="badge cat">' + esc(m.category) + '</span>' + (tf !== 1 ? '<span class="badge ' + (tf > 1 ? "hot" : "cold") + '">' + (tf > 1 ? "+" : "") + Math.round((tf - 1) * 100) + '%</span>' : '') + '</header>' +
          '<dl class="stats"><div><dt>hp</dt><dd>' + m.engine.hp + '</dd></div><div><dt>0–100</dt><dd>' + m.perf.accel0to100 + ' sn</dd></div><div><dt>durum</dt><dd>' + condLabel(l.inst) + '</dd></div><div><dt>km</dt><dd>' + (l.inst.mileageKm / 1000).toFixed(0) + ' bin</dd></div></dl>' +
          '<p class="muted small">Bakım ' + fmt(m.maintenanceCost / 4) + '/hafta · koleksiyon değeri ' + fmt(m.collectorValue) + valueNote(l) + (l.impound ? ' · <b class="good">yediemin ilanı</b>' : '') + '</p>';
        if (l.haggle) h += '<p class="small ' + (l.haggle === "red" ? "bad" : "good") + '">' + (l.haggle === "kabul" ? "Pazarlık kabul edildi" : l.haggle === "karsi" ? "Satıcı karşı teklif verdi" : "Pazarlık reddedildi") + (l.listPrice !== l.price ? ' · liste ' + fmt(l.listPrice) : '') + '</p>';
        else if (canHaggle) h += '<div class="haggle"><input type="number" id="hg-' + l.id + '" min="1" step="100" value="' + Math.round(l.price * 0.9 / 100) * 100 + '" aria-label="Teklifin"><button class="btn sm ghost" data-act="pazarlik" data-id="' + l.id + '">Pazarlık yap</button></div>';
        h += '<footer><strong class="price">' + fmt(l.price) + '</strong>' + (l.locked ? '<span class="badge">🔒 İtibar 250</span>' : '<button class="btn sm" data-act="al" data-id="' + l.id + '"' + (afford ? "" : " disabled") + '>' + (afford ? "Satın al" : "Bütçe yetmez") + '</button>') + '</footer></article>';
      });
      h += "</div>";
    });
    return h;
  }

  // ---------- Etkinlik takvimi ----------
  // ---------- Vault Circuit: pist yarışları ----------
  var RACE = window.VVRace, TRACKS = D.tracks || [], trackCache = {}, ghostCache = {}, raceCar = null;
  function trackOf(id) { if (!trackCache[id]) trackCache[id] = RACE.buildTrack(TRACKS.find(function (t) { return t.id === id; })); return trackCache[id]; }
  function playerParams(c) { return RACE.carParams(E.effectiveStats(c), E.model(c), c); }
  function ghostFor(trackId, c) {
    var key = trackId + "|" + thumbKey(c, E.model(c)) + "|" + c.condition.engine;
    if (!ghostCache[key]) ghostCache[key] = RACE.ghostTime(trackOf(trackId), playerParams(c));
    return ghostCache[key];
  }
  var MEDAL_ICON = { gold: "🥇", silver: "🥈", bronze: "🥉" };
  function renderCircuit(cars) {
    var h = '<section class="circuit"><div class="panel-head"><div><h2>Vault Circuit <small class="muted">pist yarışları</small></h2><p class="muted">Gerçek zamanlı sürüş: 6 parkur, 5 rakip, 3 tur. Hedef süreler kendi aracınla koşulan hayalet tura göre; altın için hayaleti geç. Her parkur × sınıf için madalya kalıcıdır.</p></div>';
    var elig = cars.map(function (c) { return { c: c, why: E.raceEligibility(state, c) }; }), ok = elig.filter(function (e) { return !e.why; });
    if (!cars.length) return h + '</div><div class="empty small"><p>Yarışmak için garajında proje olmayan bir araç olmalı.</p></div></section>';
    if (!raceCar || !ok.some(function (e) { return e.c.vin === raceCar; })) raceCar = ok.length ? ok[0].c.vin : cars[0].vin;
    var car = E.findCar(state, raceCar), why = E.raceEligibility(state, car), params = playerParams(car), cls = params.cls, st = E.effectiveStats(car), m = E.model(car);
    h += '<label class="f"><span>Araç</span><select class="pick" id="racePick">' + cars.map(function (x) { var mm = E.model(x), pp = playerParams(x); var w = E.raceEligibility(state, x); return '<option value="' + x.vin + '"' + (x.vin === raceCar ? " selected" : "") + (w ? ' disabled' : '') + '>' + esc(mm.brand + " " + mm.model + " " + mm.year) + ' · ' + pp.cls.id + ' sınıfı' + (w ? ' · ' + esc(w) : '') + '</option>'; }).join("") + '</select></label></div>';
    h += '<p class="muted small">' + esc(m.brand + " " + m.model) + ': <b>' + cls.name + '</b> (güç/ağırlık ' + st.powerToWeight + ') · ' + st.hp + ' hp · vmax ' + st.topSpeedKmh + ' km/s · yol tutuş ' + st.handling + ' · fren ' + st.braking + (why ? ' · <span class="bad">' + esc(why) + '</span>' : '') + '</p>';
    var ms = E.medalSummary(state), plat = state.medals && state.medals["platin_" + cls.id] && state.medals["platin_" + cls.id].won;
    h += '<p class="medalrow">' + MEDAL_ICON.gold + ' ' + ms.gold + ' · ' + MEDAL_ICON.silver + ' ' + ms.silver + ' · ' + MEDAL_ICON.bronze + ' ' + ms.bronze + ' · 🏆 ' + ms.platinum + ' platin' + (plat ? ' · <b class="good">' + cls.id + ' sınıfı platin!</b>' : '') + '</p>';
    h += '<div class="tracks">';
    TRACKS.forEach(function (t) {
      var slot = state.medals && state.medals[t.id] && state.medals[t.id][cls.id], ghost = ghostFor(t.id, car), tg = RACE.medalTargets(trackOf(t.id), ghost.total);
      var fee = E.raceFee(t.id, cls.id), prize = E.racePrize(t.id, cls.id);
      h += '<article class="card track ' + t.theme + '"><div class="banner" style="background:linear-gradient(160deg,' + t.sky + ',' + t.fog + ' 60%,' + t.ground + ')"><span class="tname">' + esc(t.name) + '</span><span class="tmedal">' + (slot && slot.medal ? MEDAL_ICON[slot.medal] : '') + '</span></div>' +
        '<header><span class="badge cat">' + esc(t.surface) + '</span><span class="badge">' + (trackOf(t.id).length / 1000).toFixed(1) + ' km · ' + t.laps + ' tur</span><span class="badge">' + cls.id + ' sınıfı</span></header>' +
        '<p class="muted small">' + esc(t.desc) + '</p>' +
        '<dl class="stats"><div><dt>katılım</dt><dd>' + fmt(fee) + '</dd></div><div><dt>birincilik</dt><dd>' + fmt(prize) + '</dd></div><div><dt>altın hedef</dt><dd>' + E.fmtTime(tg.gold) + '</dd></div><div><dt>en iyin</dt><dd>' + (slot && slot.best ? E.fmtTime(slot.best) : "—") + '</dd></div></dl>' +
        '<p class="muted small">Hayalet ' + E.fmtTime(ghost.total) + ' · gümüş ' + E.fmtTime(tg.silver) + ' · bronz ' + E.fmtTime(tg.bronze) + (slot && slot.car ? ' · rekor: ' + esc(slot.car) : '') + '</p>' +
        '<footer><button class="btn sm" data-act="yaris-basla" data-track="' + t.id + '"' + (why || state.balance < fee ? " disabled" : "") + '>Yarışa gir</button></footer></article>';
    });
    return h + '</div></section>';
  }

  function renderEtkinlik() {
    var cars = state.cars.filter(function (c) { return !c.isRestorationProject; });
    var evs = E.weekEvents(state);
    var h = '<section class="panel-head"><div><h2>Bu haftanın etkinlikleri</h2><p class="muted">Takvim her hafta değişir. Her araç haftada bir etkinliğe katılır; drag güce, pist yol tutuşa, drift arkadan itişe, sergi orijinalliğe bakar.</p></div><button class="btn" data-act="hafta" title="Kalan günleri atlayıp yeni haftanın takvimine geç">' + ((state.day || 1) >= E.DAYS_PER_WEEK ? "Haftayı bitir →" : "Haftayı bitir → <small>(" + (E.DAYS_PER_WEEK - (state.day || 1)) + " gün atlanır)</small>") + '</button></section>';
    h += renderCircuit(cars);
    h += '<h3 class="group">Haftalık etkinlikler<small>simülasyon sonuçlu; aracını seç, katıl</small></h3>';
    if (!cars.length) h += '<div class="empty"><p>Yarışabilecek aracın yok; pazardan bir araç al.</p></div>';
    h += '<div class="events">';
    evs.forEach(function (x) {
      var ev = x.event;
      var elig = cars.map(function (c) { return { c: c, why: E.eventEligibility(state, c, ev) }; });
      var ok = elig.filter(function (e) { return !e.why; }), no = elig.filter(function (e) { return e.why; });
      h += '<article class="card ev' + (x.locked ? " locked" : "") + '"><header><h3>' + esc(ev.name) + '</h3><span class="badge cat">' + esc(ev.type) + '</span>' + (ev.band ? '<span class="badge">g/a ' + ev.band[0] + '–' + ev.band[1] + '</span>' : '') + '</header>' +
        '<p class="muted small">' + esc(ev.desc) + '</p>' +
        '<dl class="stats"><div><dt>katılım</dt><dd>' + fmt(ev.fee) + '</dd></div><div><dt>birincilik</dt><dd>' + fmt(ev.prize) + '</dd></div><div><dt>itibar</dt><dd>+' + ev.repWin + '</dd></div></dl>';
      if (x.locked) h += '<p class="small bad">🔒 İtibar ' + x.unlockRep + ' gerekir.</p>';
      else if (!ok.length) h += '<p class="muted small">Uygun aracın yok' + (no.length ? ': ' + esc(no[0].why) : '') + '</p>';
      else h += '<div class="enter"><select class="pick" id="ev-' + ev.id + '">' + ok.map(function (e) { var m = E.model(e.c), s = E.effectiveStats(e.c); return '<option value="' + e.c.vin + '">' + esc(m.brand + " " + m.model + " " + m.year) + ' · ' + s.hp + ' hp · g/a ' + s.powerToWeight + '</option>'; }).join("") + '</select><button class="btn sm" data-act="katil" data-ev="' + ev.id + '"' + (state.balance < ev.fee ? " disabled" : "") + '>Katıl</button></div>' +
        (no.length ? '<p class="muted small">' + no.length + ' aracın uygun değil (' + esc(no[0].why) + ')</p>' : '');
      h += '</article>';
    });
    return h + "</div>" + renderLog();
  }

  // ---------- Yarış ekranı (tam ekran) ----------
  var liveRace = null;
  var raceFromWorld = false;
  function openRace(trackId, trial, delivery) {
    raceFromWorld = !!(city && city.isOpen()); if (raceFromWorld) city.hide();
    var car, params, cls, track = trackOf(trackId), tdef = track.def, ghost = null, targets = null, opps = [], race, laps = track.laps;
    if (delivery) {
      var rt = delivery.route, vm = E.models[delivery.vehicleModelId];
      car = delivery.vin ? E.findCar(state, delivery.vin) : { vin: "RENT", modelId: vm.id, paint: "#f2c230", wheel: vm.compat.wheelSizes[0], installedParts: [], condition: { engine: 100, body: 100, interior: 100, paint: 100 }, mileageKm: 0, history: [] };
      params = RACE.carParams(E.effectiveStats(car), E.model(car), car); cls = params.cls; laps = Math.ceil(rt.laps);
      race = RACE.createRace(track, params, [], { seed: state.seed * 13 + state.week * 5 + hashStr(delivery.jobId), delivery: { checkpoints: rt.checkpoints, pickupAt: rt.pickupAt, heavy: rt.heavy, targetTime: rt.targetTime } });
    } else if (trial) {
      var lm = E.models[trial.loanerId]; car = { vin: "LOAN", modelId: lm.id, paint: lm.visual.paletteDefault, wheel: lm.compat.wheelSizes[0], installedParts: [], condition: { engine: 100, body: 100, interior: 100, paint: 100 }, mileageKm: 0, history: [] };
      params = RACE.carParams(E.effectiveStats(car), lm, car); cls = params.cls; laps = 1;
      race = RACE.createRace(track, params, [], { seed: state.seed * 5 + state.week * 3 + hashStr(trackId), laps: 1 });
    } else {
      car = E.findCar(state, raceCar); if (!car) return;
      params = playerParams(car); cls = params.cls;
      var st = E.startRace(state, car.vin, trackId, cls.id); if (!st.ok) { toast(st.reason, "warn"); return; }
      save();
      params.nitroMax += E.hooks.nitroBonus(state);
      ghost = ghostFor(trackId, car); targets = RACE.medalTargets(track, ghost.total);
      var slot = state.medals && state.medals[trackId] && state.medals[trackId][cls.id];
      var diff = 1 + 0.04 * RACE.medalRank(slot && slot.medal);
      var statsOf = function (m) { return E.effectiveStats({ modelId: m.id, installedParts: [], condition: { engine: 100, body: 100, interior: 100, paint: 100 } }); };
      opps = RACE.pickOpponents(D.cars, cls, 5, state.seed * 97 + state.week * 13 + trackId.length, statsOf);
      race = RACE.createRace(track, params, opps, { seed: state.seed * 11 + state.week * 7 + hashStr(trackId), difficulty: diff });
    }
    var ov = document.createElement("div"); ov.className = "race"; ov.id = "race";
    ov.innerHTML = '<div class="race-view" id="raceView"></div>' +
      '<div class="hud"><div class="hud-top">' + (delivery ? '<div class="hud-pos"><b id="hudCp">0</b><small>/ ' + delivery.route.checkpoints.length + ' nokta</small></div><div class="hud-lap"><b>' + E.fmtTime(delivery.route.targetTime) + '</b><small>hedef süre</small></div>' : trial ? '<div class="hud-pos"><b>⏱</b><small>hedef ' + E.fmtTime(trial.targetLap) + '</small></div>' : '<div class="hud-pos"><b id="hudPos">6</b><small>/ ' + race.cars.length + '</small></div>') + (delivery ? '' : '<div class="hud-lap"><b id="hudLap">1</b><small>/ ' + laps + ' tur</small></div>') + '<div class="hud-time"><b id="hudTime">0:00.00</b><small id="hudBest">' + (delivery ? "toplam" : "tur —") + '</small></div><button class="btn sm ghost" data-act="yaris-duraklat">II</button></div>' +
      '<div class="hud-bottom"><div class="hud-speed"><b id="hudSpeed">0</b><small>km/s</small><i class="nitro"><b id="hudNitro"></b></i><small class="cmf">hasar <span id="hudDmgPct">0%</span></small><i class="nitro dmg"><b id="hudDmg" style="width:0%"></b></i>' + (delivery ? '<small class="cmf">konfor</small><i class="nitro comfort"><b id="hudComfort" style="width:100%"></b></i>' : '') + '</div><canvas id="minimap" width="150" height="150"></canvas></div>' +
      '<div class="hud-msg" id="hudMsg"></div><div class="hud-center" id="hudCenter"><h2>' + esc(delivery ? delivery.job.title : tdef.name) + '</h2><p>' + (delivery ? esc(tdef.name) + " · " + delivery.route.checkpoints.length + " kontrol noktası · hedef " + E.fmtTime(delivery.route.targetTime) + (delivery.route.pickupAt ? " · önce bozulan aracın yanında DUR ve yükle" : "") + " · " : trial ? "Test sürüşü · hedef " + E.fmtTime(trial.targetLap) + " · " : cls.name + ' · ' + laps + ' tur · ') + esc(E.model(car).brand + " " + E.model(car).model) + '</p><div class="count" id="hudCount">3</div><p class="small">Ok tuşları / WASD sür · Boşluk el freni · Shift nitro · Esc duraklat' + (delivery && delivery.route.comfort ? ' · sert fren ve bariyer konforu düşürür' : '') + '</p></div></div>' +
      '<div class="touch"><div class="tl"><button class="tbtn" data-touch="left">◀</button><button class="tbtn" data-touch="right">▶</button></div><div class="tr"><button class="tbtn" data-touch="hb">El freni</button><button class="tbtn nitro" data-touch="nitro">Nitro</button><button class="tbtn" data-touch="brake">Fren</button><button class="tbtn gas" data-touch="gas">Gaz</button></div></div>' +
      '<div class="race-panel" id="racePause" hidden><h2>Duraklatıldı</h2><div class="row"><button class="btn" data-act="yaris-devam">Devam</button><button class="btn ghost" data-act="yaris-cik">Yarıştan çık</button></div></div>' +
      '<div class="race-panel" id="raceResult" hidden></div>';
    document.body.appendChild(ov); document.body.classList.add("racing");
    var scene = new window.VVRaceScene($("#raceView"), { onPause: function () { if (!scene.ended) togglePause(); } });
    scene.buildTrack(track);
    var defs = [{ model: E.model(car), inst: car }].concat(opps.map(function (o) { return { model: o.model, inst: { paint: o.color, wheel: o.model.compat.wheelSizes[0], installedParts: [], condition: { engine: 100 } } }; }));
    scene.setCars(race, defs, D.brands);
    if (delivery) { var bm = E.models[delivery.job.modelId]; scene.setDelivery(race, bm ? { model: bm, inst: { paint: bm.visual.paletteDefault, wheel: bm.compat.wheelSizes[0], installedParts: [], condition: { engine: 100 } } } : null, D.brands); }
    liveRace = { scene: scene, race: race, car: car, trackId: trackId, cls: cls, targets: targets, ghost: ghost, lastLap: 0, msgT: 0, trial: trial || null, delivery: delivery || null, laps: laps, seenEv: 0 };
    var mini = $("#minimap");
    scene.start(function (r, dt) {
      var me = r.cars[0];
      if (r.countdown > 0) { var cnt = Math.ceil(r.countdown); $("#hudCount").textContent = cnt; }
      else if (!liveRace.go) { liveRace.go = true; $("#hudCount").textContent = "GO"; setTimeout(function () { var c = $("#hudCenter"); if (c) c.hidden = true; }, 700); }
      $("#hudSpeed").textContent = Math.round(Math.abs(me.speed) * 3.6);
      var hp = $("#hudPos"); if (hp) hp.textContent = RACE.position(r, me);
      var hl = $("#hudLap"); if (hl) hl.textContent = Math.min(laps, me.lap + 1);
      $("#hudTime").textContent = E.fmtTime(delivery ? r.t : Math.max(0, r.t - me.lapStart));
      $("#hudNitro").style.width = (me.nitro / me.p.nitroMax * 100) + "%";
      if (delivery) {
        var dl = r.delivery, cp = $("#hudCp"); if (cp) cp.textContent = dl.next;
        var walls = r.events.filter(function (e) { return e.type === "wall" && e.car === 0; }).length;
        var dq = E.driveQuality(delivery, { time: r.t, walls: walls, hbTime: me.hbTime || 0, offTime: me.offTime || 0, damage: me.damage || 0 }), cb = $("#hudComfort"); if (cb) { cb.style.width = (dq.comfort * 100) + "%"; cb.style.background = dq.comfort > 0.7 ? "#2fbf71" : dq.comfort > 0.4 ? "#e8c15a" : "#e34f4f"; }
        while (liveRace.seenEv < r.events.length) { var ev2 = r.events[liveRace.seenEv++]; if (ev2.type === "checkpoint") showMsg(ev2.k === dl.checkpoints.length - 1 ? "VARIŞ!" : "Kontrol noktası " + (ev2.k + 1) + " / " + dl.checkpoints.length); else if (ev2.type === "pickup") showMsg("Yüklendi! Araç ağırlaştı, dikkatli sür"); }
        if (dl.pickupPos && !dl.loaded) { var pdx = me.x - dl.pickupPos.x, pdz = me.z - dl.pickupPos.z, pd = Math.hypot(pdx, pdz); if (pd < 40 && Math.abs(me.speed) > 3 && Math.random() < 0.05) showMsg("DUR: bozulan aracın yanında dur ve bekle"); else if (dl.pickupStop > 0) showMsg("Yükleniyor… " + Math.round(dl.pickupStop / 1.2 * 100) + "%"); else if (dl.missedPickup && Math.random() < 0.03) showMsg("Geri dön: yükleme noktasını geçtin"); }
        if (r.t > delivery.route.targetTime && Math.random() < 0.01) showMsg("Hedef süre aşıldı; yine de bitir");
      }
      if (!delivery && me.lapTimes.length !== liveRace.lastLap) { liveRace.lastLap = me.lapTimes.length; var lt = me.lapTimes[me.lapTimes.length - 1]; $("#hudBest").textContent = "tur " + E.fmtTime(Math.min.apply(null, me.lapTimes)); showMsg("Tur " + liveRace.lastLap + ": " + E.fmtTime(lt) + (me.lap === laps - 1 ? " · SON TUR" : "")); }
      var hd = $("#hudDmg"); if (hd) { var dm = me.damage || 0; hd.style.width = dm + "%"; hd.style.background = dm > 70 ? "#e34f4f" : dm > 35 ? "#e8c15a" : "#2fbf71"; var hdp = $("#hudDmgPct"); if (hdp) hdp.textContent = Math.round(dm) + "%"; }
      if (me.wrongWay) showMsg("TERS YÖN!");
      else if (me.offTrack && Math.random() < 0.02) showMsg("Pist dışı: yavaşlıyorsun");
      if (liveRace.evSeen2 === undefined) liveRace.evSeen2 = 0;
      while (liveRace.evSeen2 < r.events.length) { var ev = r.events[liveRace.evSeen2++]; if (ev.car === 0 && ev.type === "crash" && ev.mag > 2) showMsg("Çarpışma! " + (ev.dmg >= 1 ? "hasar +" + Math.round(ev.dmg) : "hafif temas")); else if (ev.car === 0 && ev.type === "wall" && ev.mag > 2.5) showMsg("Bariyer!" + (ev.dmg >= 1 ? " hasar +" + Math.round(ev.dmg) : "")); }
      if (liveRace.msgT > 0) { liveRace.msgT -= dt; if (liveRace.msgT <= 0) $("#hudMsg").classList.remove("show"); }
      if (mini) scene.drawMinimap(mini);
    }, function (r) { endRace(r); });
    function showMsg(t) { var el = $("#hudMsg"); if (!el) return; el.textContent = t; el.classList.add("show"); liveRace.msgT = 1.6; }
    function togglePause() { scene.paused = !scene.paused; $("#racePause").hidden = !scene.paused; }
    liveRace.togglePause = togglePause;
    // Dokunmatik
    ov.querySelectorAll("[data-touch]").forEach(function (b) {
      var name = b.dataset.touch, on = function (e) { e.preventDefault(); scene.setTouch(name, true); b.classList.add("on"); }, off = function (e) { e.preventDefault(); scene.setTouch(name, false); b.classList.remove("on"); };
      b.addEventListener("pointerdown", on); b.addEventListener("pointerup", off); b.addEventListener("pointercancel", off); b.addEventListener("pointerleave", off);
    });
  }
  function damageLine(me, loss) {
    var dm = Math.round(me.damage || 0); if (dm < 1) return '<p class="small muted">Hasarsız bitirdin.</p>';
    var parts = []; if (loss && loss.body) parts.push("gövde −" + loss.body); if (loss && loss.paint) parts.push("boya −" + loss.paint); if (loss && loss.engine) parts.push("motor −" + loss.engine);
    return '<p class="small ' + (dm > 50 ? "bad" : "muted") + '">Hasar %' + dm + (parts.length ? ' → ' + parts.join(", ") + (loss && loss.value ? ' · değer −' + fmt(loss.value) : '') + '. Atölyede onar.' : (me.vin === "LOAN" || me.vin === "RENT" ? " (ödünç/kiralık araç)" : "")) + '</p>';
  }
  function hashStr(str) { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) % 100000; }
  function endRace(r) {
    var L = liveRace; if (!L) return;
    var me = r.cars[0], res = r.results.find(function (x) { return x.isPlayer; });
    if (L.delivery) {
      var walls = r.events.filter(function (e) { return e.type === "wall" && e.car === 0; }).length;
      var dq = E.driveQuality(L.delivery, { time: me.finishTime, walls: walls, hbTime: me.hbTime || 0, offTime: me.offTime || 0, damage: me.damage || 0 });
      var fj = E.finishJob(state, { quality: dq.quality, damage: me.damage || 0 }); afterAction(); save();
      var dh = '<h2>' + (fj.perfect ? "Kusursuz teslimat" : fj.success ? "Teslim edildi" : "Zor teslimat") + '</h2><p class="muted">' + esc(L.delivery.job.title) + ' · ' + esc(trackOf(L.trackId).def.name) + '</p>' + starsHtml(fj.stars) +
        '<p>Süren <b>' + E.fmtTime(me.finishTime) + '</b> · hedef ' + E.fmtTime(L.delivery.route.targetTime) + ' · konfor %' + Math.round(dq.comfort * 100) + (walls ? ' (' + walls + ' bariyer)' : '') + '</p><p class="small muted">' + esc(fj.text) + '</p>' +
        '<p class="reward">' + (fj.money >= 0 ? "+" : "") + fmt(fj.money) + (fj.tip ? ' <small>(' + fmt(fj.tip) + ' bahşiş dahil)</small>' : '') + ' · +' + fj.xp + ' XP' + (fj.levelUp ? ' · <b>' + esc(E.careerById[L.delivery.job.career].name) + ' seviye ' + fj.levelUp + '!</b>' : '') + '</p>' + damageLine(me, fj.loss) +
        '<div class="row"><button class="btn" data-act="yaris-cik" data-screen="isler">İş panosuna dön</button></div>';
      var dp = $("#raceResult"); dp.innerHTML = dh; dp.hidden = false; return;
    }
    if (L.trial) {
      var lap = me.lapTimes.length ? me.lapTimes[0] : null, tr = E.completeTrial(state, lap);
      afterAction(); save();
      var th = '<h2>' + (tr.success ? "Test başarılı" : "Hedef kaçtı") + '</h2><p class="muted">' + esc(trackOf(L.trackId).def.name) + ' · ' + esc(E.model(L.car).brand + " " + E.model(L.car).model) + '</p>' +
        '<div class="medalbox"><div class="big">' + (tr.success ? "✅" : "⏱") + '</div><p>Turun ' + (lap != null ? E.fmtTime(lap) : "—") + ' · hedef ' + E.fmtTime(L.trial.targetLap) + '</p><p class="small muted">' + esc(tr.text) + '</p></div>' +
        '<p class="reward">+' + fmt(tr.money) + ' · +' + tr.xp + ' XP' + (tr.levelUp ? ' · Test Pilotu seviye ' + tr.levelUp + '!' : '') + '</p>' +
        '<div class="row"><button class="btn" data-act="yaris-cik" data-screen="isler">İş panosuna dön</button></div>';
      var tp = $("#raceResult"); tp.innerHTML = th; tp.hidden = false; return;
    }
    var medal = RACE.medalFor(L.targets, res.time);
    var fin = E.finishRace(state, L.car.vin, L.trackId, L.cls.id, { place: res.place, time: res.time, bestLap: res.bestLap, medal: medal, trackName: trackOf(L.trackId).def.name, distanceKm: Math.round(me.dist / 100) / 10, damage: me.damage || 0 });
    afterAction(); save();
    var h = '<h2>' + (res.place === 1 ? "Zafer!" : res.place <= 3 ? "Podyum" : "Yarış bitti") + '</h2><p class="muted">' + esc(trackOf(L.trackId).def.name) + ' · ' + L.cls.name + '</p>';
    h += '<ol class="standings">' + r.results.map(function (x) { return '<li class="' + (x.isPlayer ? "me" : "") + '"><span class="pl">' + x.place + '</span><span>' + esc(x.name) + '</span><b>' + (x.time != null ? E.fmtTime(x.time) : "—") + '</b></li>'; }).join("") + '</ol>';
    h += '<div class="medalbox">' + (medal ? '<div class="big">' + MEDAL_ICON[medal] + '</div><p><b>' + { gold: "Altın", silver: "Gümüş", bronze: "Bronz" }[medal] + ' madalya</b>' + (fin.upgraded ? ' · yeni!' : ' · zaten vardı') + '</p>' : '<div class="big">⏱</div><p>Madalya yok · bronz için ' + E.fmtTime(L.targets.bronze) + ' altı gerek</p>') +
      '<p class="small muted">Süren ' + (res.time != null ? E.fmtTime(res.time) : "—") + ' · hayalet ' + E.fmtTime(L.ghost.total) + ' · altın ' + E.fmtTime(L.targets.gold) + ' · gümüş ' + E.fmtTime(L.targets.silver) + ' · bronz ' + E.fmtTime(L.targets.bronze) + (res.bestLap ? ' · en iyi tur ' + E.fmtTime(res.bestLap) : '') + '</p>' +
      (fin.platinum ? '<p class="good"><b>🏆 PLATİN KUPA: ' + L.cls.id + ' sınıfında tüm parkurlar altın!</b></p>' : '') + '</div>';
    h += '<p class="reward">+' + fmt(fin.money) + ' · +' + fin.rep + ' itibar</p>';
    h += damageLine(me, fin.loss);
    h += '<div class="row"><button class="btn" data-act="yaris-cik">Etkinliklere dön</button><button class="btn ghost" data-act="yaris-cik" data-screen="garaj">Garaja dön</button></div>';
    var panel = $("#raceResult"); panel.innerHTML = h; panel.hidden = false;
  }
  function closeRace(targetScreen) {
    if (liveRace && liveRace.trial && state.activeTrial) { var ab = E.completeTrial(state, null); toast(ab.text, "warn"); save(); targetScreen = targetScreen || "isler"; }
    if (liveRace && liveRace.delivery && state.activeJob) { var abj = E.abandonJob(state); toast(abj.text, "warn"); save(); targetScreen = targetScreen || "isler"; }
    if (liveRace) { liveRace.scene.dispose(); liveRace = null; }
    var ov = $("#race"); if (ov) ov.parentNode.removeChild(ov);
    document.body.classList.remove("racing");
    screen = raceFromWorld ? "sehir" : (targetScreen || "etkinlik"); raceFromWorld = false; render();
  }
  // Test ve hata ayıklama kancası
  window.VV_DEBUG = {
    finishRace: function (place) { if (!liveRace) return false; var r = liveRace.race; r.countdown = 0; r.started = true; r.cars.forEach(function (c, i) { c.finished = true; c.lap = r.laps; c.finishTime = i === 0 ? 100 + (place - 1) * 2 + 1 : 100 + i * 2; c.lapTimes = [33, 33, 34]; }); RACE.finish(r); return true; },
    sim: function (seconds, input) { if (!liveRace) return null; var r = liveRace.race; for (var i = 0; i < seconds * 60; i++) RACE.stepRace(r, 1 / 60, input || {}); var me = r.cars[0]; return { speed: me.speed, lap: me.lap, idx: me.idx, pos: RACE.position(r, me), countdown: r.countdown, finished: r.finished, delivery: r.delivery ? { next: r.delivery.next, loaded: r.delivery.loaded } : null }; },
    autoDrive: function (seconds, stopNear) { if (!liveRace) return null; var r = liveRace.race, me = r.cars[0]; me.isPlayer = false; me.ai = me.ai || { look: 14, lateralTarget: 0, wobble: 0, nextWobble: 0, drsTimer: 0 }; me.meta = me.meta || {}; me.meta.aggr = 0.8; me.meta.err = 0; for (var i = 0; i < seconds * 60; i++) { var d = r.delivery; if (stopNear && d && d.pickupPos && !d.loaded) { var dist = Math.hypot(me.x - d.pickupPos.x, me.z - d.pickupPos.z); if (dist < stopNear) { me.isPlayer = true; RACE.stepRace(r, 1 / 60, { brake: 1 }); me.isPlayer = false; continue; } } RACE.stepRace(r, 1 / 60, {}); } me.isPlayer = true; me.ai = null; return { speed: me.speed, idx: me.idx, loaded: r.delivery ? r.delivery.loaded : null, next: r.delivery ? r.delivery.next : null }; },
    events: function () { return liveRace ? liveRace.race.events.slice(-40) : []; },
    damages: function () { return liveRace ? liveRace.race.cars.map(function (c) { return Math.round(c.damage || 0); }) : null; },
    scene: function () { if (!liveRace) return null; var o = liveRace.scene.carObjs[0], out = { parts: [] }; o.traverse(function (m) { if (m.userData && m.userData.part && m.userData.base) out.parts.push({ part: m.userData.part, dx: Math.round((m.position.x - m.userData.base.x) * 100) / 100, broken: m.material !== m.userData.base.mat }); }); out.fx = liveRace.scene.fx.length; out.shake = liveRace.scene.shake; return out; },
    placeAhead: function (dist, lateral) { if (!liveRace || liveRace.race.cars.length < 2) return false; var r = liveRace.race, me = r.cars[0], o = r.cars[1]; o.x = me.x + Math.cos(me.heading) * (dist || 12) - Math.sin(me.heading) * (lateral || 0); o.z = me.z + Math.sin(me.heading) * (dist || 12) + Math.cos(me.heading) * (lateral || 0); o.heading = me.heading; o.speed = 4; o.vx = Math.cos(o.heading) * 4; o.vz = Math.sin(o.heading) * 4; o.idx = RACE.nearest(r.track, o.x, o.z); o.isPlayer = false; o.reversing = 0; return true; },
    crash: function (mag) { if (!liveRace) return false; var r = liveRace.race, me = r.cars[0], d = RACE.damageFor(mag || 12, 1); me.damage = Math.min(100, (me.damage || 0) + d); me.damageFront = Math.min(100, (me.damageFront || 0) + d); r.events.push({ t: r.t, type: "crash", car: 0, other: -1, mag: mag || 12, dmg: d, x: me.x + Math.cos(me.heading) * 2.2, z: me.z + Math.sin(me.heading) * 2.2, nx: Math.cos(me.heading), nz: Math.sin(me.heading) }); return me.damage; },
    teleportPickup: function (back) { if (!liveRace || !liveRace.race.delivery || !liveRace.race.delivery.pickupPos) return false; var r = liveRace.race, me = r.cars[0], pp = r.delivery.pickupPos, bk = back || 12; r.countdown = 0; r.started = true; me.x = pp.x - Math.cos(pp.heading) * bk + Math.sin(pp.heading) * 3.5; me.z = pp.z - Math.sin(pp.heading) * bk - Math.cos(pp.heading) * 3.5; me.heading = pp.heading; me.speed = 0; me.vx = me.vz = 0; me.idx = RACE.nearest(r.track, me.x, me.z); me.crossedStart = true; return true; },
    finishDelivery: function (time) { if (!liveRace || !liveRace.race.delivery) return false; var r = liveRace.race, me = r.cars[0]; r.countdown = 0; r.started = true; r.t = time || 60; r.delivery.next = r.delivery.checkpoints.length; r.delivery.loaded = true; me.finished = true; me.finishTime = r.t; RACE.finish(r); return true; },
    job: function () { return liveJob ? { debug: liveJob.ctrl.debug(), session: liveJob.session, done: liveJob.done, fps: liveJob.ctrl.fps ? liveJob.ctrl.fpsState() : null } : null; },
    customs: function () { return customs; },
    openCustoms: function (vin) { openCustoms(vin); return !!customs; },
    jobCtrl: function () { return liveJob ? liveJob.ctrl : null; },
    city: function () { return city ? city.debug : null; },
    jobFinish: function (q) { if (!liveJob) return false; liveJob.ctrl.finishNow(q); return true; },
    jobAction: function (on) { if (liveJob) liveJob.ctrl.action(on); },
    jobStage: function () { return liveJob ? liveJob.ctrl.stage : null; },
    state: function () { return state; }
  };

  // ---------- Modifiye / restorasyon ----------
  function renderModifiye() {
    var cars = state.cars;
    if (!cars.length) return '<div class="empty"><p>Modifiye için önce bir aracın olmalı.</p><button class="btn" data-act="goto" data-screen="pazar">Pazara git</button></div>';
    var c = E.findCar(state, selectedVin) || cars[0]; selectedVin = c.vin;
    var m = E.model(c), s = E.effectiveStats(c);
    var h = '<section class="panel-head"><div><h2>' + (c.isRestorationProject ? "Restorasyon atölyesi" : "Modifiye merkezi") + '</h2></div>' +
      '<select id="carPick" class="pick">' + cars.map(function (x) { var mm = E.model(x); return '<option value="' + x.vin + '"' + (x.vin === c.vin ? " selected" : "") + '>' + esc(mm.brand + " " + mm.model + " " + mm.year) + '</option>'; }).join("") + '</select></section>';
    if (use3D && window.VVCustoms) h += '<div class="custbar"><div><b>3B modifiye atölyesi</b><span class="muted small">Boya kaplaması, jant, body kit, kanat, neon, cam filmi, yükseklik… canlı önizlemeyle.</span></div><button class="btn" data-act="customs" data-vin="' + c.vin + '">🎨 Atölyeye gir</button></div>';
    h += '<div class="stage">' + (use3D ? '<div class="stage3d" id="stage3d"></div>' : carSvg(c, m, true)) + '<div class="stage-stats"><h3>' + esc(carName(m)) + '</h3><dl class="stats"><div><dt>hp</dt><dd>' + s.hp + '</dd></div><div><dt>Nm</dt><dd>' + s.torqueNm + '</dd></div><div><dt>kg</dt><dd>' + s.weightKg + '</dd></div><div><dt>0–100</dt><dd>' + s.accel0to100 + '</dd></div><div><dt>vmax</dt><dd>' + s.topSpeedKmh + '</dd></div><div><dt>yol/fren</dt><dd>' + s.handling + '/' + s.braking + '</dd></div><div><dt>değer</dt><dd>' + fmt(mv(c)) + '</dd></div></dl></div></div>';

    if (c.isRestorationProject) {
      var cost = E.restorationStageCost(c, state);
      h += '<section class="rest"><ol>' + E.RESTORATION_STAGES.map(function (st, i) { return '<li class="' + (i < c.restorationStage ? "done" : i === c.restorationStage ? "now" : "") + '">' + esc(st) + '</li>'; }).join("") + '</ol>' +
        '<div class="conds">' + condBar("Motor", c.condition.engine) + condBar("Gövde", c.condition.body) + condBar("İç mekân", c.condition.interior) + condBar("Boya", c.condition.paint) + '</div>' +
        '<p>Sonraki aşama: <b>' + esc(E.RESTORATION_STAGES[c.restorationStage]) + '</b> · maliyet ' + fmt(cost) + '. Tamamlanınca araç orijinal model sayılır; hedef değer ' + fmt(E.models[m.restorationOf].collectorValue) + '.</p>' +
        '<button class="btn" data-act="restore" data-vin="' + c.vin + '"' + (state.balance < cost ? " disabled" : "") + '>Aşamayı tamamla · ' + fmt(cost) + '</button></section>';
      return h;
    }

    var svcs = E.ownServices(state);
    if (svcs.length) h += '<section class="shop"><h3>Atölye hizmetleri <small>meslek avantajın: kendi aracına ucuza bakım</small></h3><div class="row">' + svcs.map(function (sv) { var cost = sv.cost(c); return '<button class="btn sm ghost" data-act="atolye" data-id="' + sv.id + '" data-vin="' + c.vin + '"' + (state.balance < cost || E.hoursLeft(state) < sv.hours ? " disabled" : "") + '>' + esc(sv.name) + ' · ' + esc(sv.desc) + ' · ' + fmt(cost) + ' · ' + sv.hours + ' sa</button>'; }).join("") + '</div></section>';
    var paintFree = E.hooks.paintCostMul(state) === 0;
    var colors = ["#c8102e", "#f2c230", "#0b5d3b", "#1f2a44", "#101418", "#e8e4d8", "#dfe6ee", "#ff8c00", "#6a0dad", "#2bb5a0", "#8c1c2b", "#9fb3c8"];
    h += '<section class="shop"><h3>Dış görünüm <small>' + (paintFree ? "boyacı avantajı: boya ve jant bedava" : "boya ₺1.200 · jant ₺800") + '</small></h3><div class="swatches">' +
      colors.map(function (col) { return '<button class="sw' + (c.paint === col ? " on" : "") + '" style="background:' + col + '" data-act="boya" data-vin="' + c.vin + '" data-color="' + col + '" aria-label="Renk ' + col + '"></button>'; }).join("") +
      '<label class="custom"><input type="color" id="customColor" value="' + c.paint + '"> özel</label></div>' +
      '<div class="wheels">' + m.compat.wheelSizes.map(function (w) { return '<button class="btn sm' + (c.wheel === w ? "" : " ghost") + '" data-act="jant" data-vin="' + c.vin + '" data-w="' + w + '">' + w + '" jant</button>'; }).join("") + '</div></section>';

    var compat = E.compatibleParts(c, state), inv = state.partsInventory || [];
    var slots = {};
    compat.forEach(function (p) { (slots[p.slot] = slots[p.slot] || []).push(p); });
    var slotNames = { ecu: "ECU", exhaust: "Egzoz", turbo: "Turbo", brakes: "Fren", suspension: "Süspansiyon", tires: "Lastik", weight: "Ağırlık", gearbox: "Şanzıman" };
    h += '<section class="shop"><h3>Performans <small>' + (c.installedParts.length ? "takılı parça koleksiyon primini kaldırır; sökülen parçalar depoya gider" : "orijinal araç koleksiyon primi alır") + '</small></h3><div class="parts">';
    Object.keys(slots).forEach(function (sl) {
      h += '<div class="slot"><h4>' + slotNames[sl] + '</h4>';
      slots[sl].forEach(function (p) {
        var on = c.installedParts.indexOf(p.id) >= 0, stock = inv.indexOf(p.id) >= 0;
        var d = p.statDeltas, eff = [];
        if (d.hp) eff.push("+" + Math.round(d.hp * 100) + "% hp"); if (d.weightKg) eff.push((d.weightKg > 0 ? "+" : "") + d.weightKg + " kg");
        if (d.handling) eff.push("+" + d.handling + " yol tutuş"); if (d.braking) eff.push("+" + d.braking + " fren"); if (d.accel) eff.push(d.accel + " sn 0–100");
        var cost = stock ? (E.hooks.laborFree(state) ? 0 : Math.round(p.price * 0.1)) : Math.round(p.price * E.hooks.partsPriceMul(state));
        h += '<div class="part' + (on ? " on" : "") + '"><div><b>' + esc(p.name) + (stock && !on ? ' <span class="badge own">depoda</span>' : '') + '</b><span class="muted small">' + eff.join(" · ") + '</span></div>' +
          (on ? '<button class="btn sm ghost" data-act="sok" data-vin="' + c.vin + '" data-part="' + p.id + '">Sök</button>' : '<button class="btn sm' + (stock ? "" : "") + '" data-act="tak" data-vin="' + c.vin + '" data-part="' + p.id + '"' + (state.balance < cost ? " disabled" : "") + '>' + (stock ? "Tak · işçilik " : "") + fmt(cost) + '</button>') + '</div>';
      });
      h += "</div>";
    });
    h += '</div></section>';
    if (inv.length) h += '<p class="muted small">Depo: ' + inv.map(function (p) { return esc(E.partsById[p].name); }).join(", ") + '</p>';
    h += '<section class="shop"><h3>Tasarımlarım <small>boya + jant + parça listesi</small></h3><div class="designs">' +
      state.savedDesigns.map(function (d, i) { return '<button class="btn sm ghost" data-act="tasarim-yukle" data-i="' + i + '" data-vin="' + c.vin + '"><i style="background:' + d.paint + '"></i>' + esc(d.name) + '</button>'; }).join("") +
      '<button class="btn sm" data-act="tasarim-kaydet" data-vin="' + c.vin + '">Bu tasarımı kaydet</button></div></section>';
    return h;
  }

  // ---------- Koleksiyon ----------
  var openSets = {};
  function renderKoleksiyon() {
    var prog = E.collectionProgress(state);
    var ownedTotal = Object.keys(state.cars.reduce(function (o, c) { if (!c.isRestorationProject) o[E.model(c).restorationOf || c.modelId] = 1; return o; }, {})).length;
    var total = D.cars.filter(function (m) { return !m.restorationOf; }).length;
    var h = '<section class="panel-head"><div><h2>Koleksiyonum</h2><p class="muted">' + ownedTotal + ' / ' + total + ' model · ' + state.completedCollections.length + ' set tamamlandı</p></div></section>';
    var isEra = function (id) { return /^(kirklar|ellilerin|altmislar|yetmisler|seksenler|doksanlar|ikibinler|onlar|yirmiler)/.test(id); };
    var groups = [["Temalı setler", function (p) { return !/^marka_/.test(p.col.id) && !isEra(p.col.id); }], ["Marka setleri", function (p) { return /^marka_/.test(p.col.id); }], ["Dönem setleri", function (p) { return isEra(p.col.id); }]];
    groups.forEach(function (g) {
      var items = prog.filter(g[1]); if (!items.length) return;
      h += '<h3 class="group">' + g[0] + '<small>' + items.filter(function (p) { return p.complete; }).length + ' / ' + items.length + ' tamamlandı</small></h3><div class="sets">';
      items.forEach(function (p) {
        var open = openSets[p.col.id] !== undefined ? openSets[p.col.id] : p.total <= 6;
        h += '<section class="set' + (p.complete ? " done" : "") + '"><header class="sethead" data-act="set-ac" data-id="' + p.col.id + '"><div><h3>' + esc(p.col.name) + '</h3><p class="muted small">' + esc(p.col.desc) + '</p></div><span>' + p.have + '/' + p.total + '<br>' + (p.rewarded ? 'ödül alındı' : 'ödül ' + fmt(p.col.reward)) + '</span></header>' +
          '<i class="bar"><b style="width:' + Math.round(100 * p.have / Math.max(1, p.total)) + '%"></b></i>';
        if (open) {
          h += '<ul>' + p.members.map(function (m) {
            var own = state.cars.some(function (c) { return !c.isRestorationProject && (E.model(c).restorationOf || c.modelId) === m.id; });
            return '<li class="' + (own ? "own" : "miss") + '">' + carSvg(null, m) + '<span>' + esc(m.brand + " " + m.model) + ' <small>' + m.year + ' ' + esc(m.trim) + '</small></span>' + rarityBadge(m) + '</li>';
          }).join("") + '</ul>';
        } else h += '<button class="btn sm ghost" data-act="set-ac" data-id="' + p.col.id + '">' + p.total + ' aracı göster</button>';
        h += '</section>';
      });
      h += "</div>";
    });
    return h;
  }

  // ---------- Katalog ----------
  var katFilter = { brand: "", body: "", rarity: "", era: "", q: "" }, katPage = 36, PAGE = 36;
  function renderKatalog() {
    var models = D.cars.filter(function (m) { return !m.restorationOf; });
    var uniq = function (key) { return models.map(function (m) { return m[key]; }).filter(function (v, i, a) { return a.indexOf(v) === i; }).sort(); };
    var owned = state.cars.reduce(function (o, c) { if (!c.isRestorationProject) o[E.model(c).restorationOf || c.modelId] = 1; return o; }, {});
    var list = models.filter(function (m) {
      return (!katFilter.brand || m.brand === katFilter.brand) && (!katFilter.body || m.body === katFilter.body) &&
        (!katFilter.rarity || String(m.rarity) === katFilter.rarity) && (!katFilter.era || m.era === katFilter.era) &&
        (!katFilter.q || (m.brand + " " + m.model + " " + m.trim + " " + m.category).toLowerCase().indexOf(katFilter.q.toLowerCase()) >= 0);
    });
    var sel = function (id, label, opts, val) { return '<label class="f"><span>' + label + '</span><select class="pick" id="' + id + '" data-kf="' + id.replace("kf-", "") + '"><option value="">Tümü</option>' + opts.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (String(o[0]) === val ? " selected" : "") + '>' + esc(o[1]) + '</option>'; }).join("") + '</select></label>'; };
    var h = '<section class="panel-head"><div><h2>Araç kataloğu</h2><p class="muted">' + models.length + ' model · ' + Object.keys(D.brands).length + ' marka · ' + Object.keys(BODY_NAMES).length + ' gövde tipi · ' + Object.keys(owned).length + ' tanesi garajında</p></div></section>';
    h += '<div class="filters">' + sel("kf-brand", "Marka", uniq("brand").map(function (b) { return [b, b]; }), katFilter.brand) +
      sel("kf-body", "Gövde", uniq("body").map(function (b) { return [b, BODY_NAMES[b] || b]; }), katFilter.body) +
      sel("kf-rarity", "Nadirlik", [1, 2, 3, 4, 5].map(function (r) { return [r, E.RARITY[r]]; }), katFilter.rarity) +
      sel("kf-era", "Dönem", uniq("era").map(function (e) { return [e, e]; }), katFilter.era) +
      '<label class="f"><span>Ara</span><input class="pick" id="kf-q" data-kf="q" type="search" value="' + esc(katFilter.q) + '" placeholder="model, marka, sınıf"></label></div>';
    if (!list.length) return h + '<div class="empty"><p>Bu filtrelerle eşleşen araç yok.</p></div>';
    h += '<p class="muted small">' + list.length + ' araç listeleniyor' + (list.length > katPage ? ', ilk ' + katPage + ' gösteriliyor' : '') + '</p><div class="grid">';
    list.slice(0, katPage).forEach(function (m) {
      var br = D.brands[m.brand] || {};
      h += '<article class="card' + (owned[m.id] ? " owned" : "") + '">' + carSvg(null, m) +
        '<header><h3>' + esc(m.brand + " " + m.model) + '</h3><span class="yr">' + m.year + ' ' + esc(m.trim) + '</span>' + rarityBadge(m) + '<span class="badge cat">' + esc(BODY_NAMES[m.body] || m.body) + '</span>' + (owned[m.id] ? '<span class="badge own">Garajda</span>' : '') + '</header>' +
        '<dl class="stats"><div><dt>hp</dt><dd>' + m.engine.hp + '</dd></div><div><dt>0–100</dt><dd>' + m.perf.accel0to100 + ' sn</dd></div><div><dt>kg</dt><dd>' + m.weightKg + '</dd></div><div><dt>çekiş</dt><dd>' + m.drivetrain + '</dd></div></dl>' +
        '<p class="muted small">' + esc(m.engine.type) + (m.engine.displacementL ? " " + m.engine.displacementL + " L" : "") + ' · ' + esc(m.engine.aspiration) + ' · ' + m.productionCount.toLocaleString("tr-TR") + ' adet üretildi</p>' +
        '<p class="muted small">' + esc(br.country || "") + (br.style ? " · " + esc(br.style) : "") + '</p>' +
        '<footer><span class="muted small">Liste ' + fmt(m.baseValue) + ' · koleksiyon ' + fmt(m.collectorValue) + '</span></footer></article>';
    });
    h += "</div>";
    if (list.length > katPage) h += '<div class="more"><button class="btn ghost" data-act="katalog-daha">Daha fazla göster (' + (list.length - katPage) + ' araç daha)</button></div>';
    return h;
  }

  // ---------- Profil ve başarımlar ----------
  function renderProfil() {
    var c = E.careerTitle(state), st = state.stats, u = E.unlocks(state), ach = state.achievements || [];
    var h = '<section class="panel-head"><div><h2>' + esc(c.title) + '</h2><p class="muted">Kariyer ' + c.level + ' / ' + E.CAREER.length + ' · itibar ' + state.reputation + (c.next ? ' · sonraki unvan "' + esc(c.next.title) + '" için ' + (c.next.rep - state.reputation) + ' itibar' : ' · en üst unvan') + '</p></div></section>';
    h += '<div class="profile-grid"><section class="pbox"><h3>Kariyer</h3><ol class="career">' + E.CAREER.map(function (t, i) { return '<li class="' + (state.reputation >= t.rep ? "done" : "") + '"><span>' + esc(t.title) + '</span><small>' + t.rep + ' itibar</small></li>'; }).join("") + '</ol></section>';
    h += '<section class="pbox"><h3>Açılan özellikler</h3><ul class="unlocks">' + u.map(function (x) { return '<li class="' + (x.unlocked ? "done" : "") + '"><i>' + (x.unlocked ? "✓" : "🔒") + '</i><span>' + esc(x.name) + '</span><small>' + x.rep + ' itibar</small></li>'; }).join("") + '</ul></section>';
    var js = state.jobStats || { done: 0, failed: 0, earned: 0, tips: 0, delivered: 0, byCareer: {} };
    var statRows = [["Alınan araç", st.bought], ["Satılan araç", st.sold], ["Etkinlik", st.events], ["Birincilik", st.racesWon], ["Restorasyon", st.restored], ["Müzayede galibiyeti", st.auctionsWon], ["Pazarlık (kabul)", st.hagglesWon + " / " + st.haggles], ["Takılan parça", st.partsInstalled], ["Tamamlanan görev", st.questsDone], ["Kazanılan ödül", fmt(st.moneyEarned)], ["Koleksiyon seti", state.completedCollections.length], ["Hafta", state.week], ["İş (başarılı / başarısız)", js.done + " / " + js.failed], ["İş geliri", fmt(js.earned)], ["Bahşiş", fmt(js.tips)], ["Müşteri teslimatı", js.delivered]];
    var cr = state.crime; if (cr) statRows.push(["Soygun", cr.robberies], ["Araç hırsızlığı", cr.carjacks], ["Hurdacıya satılan", cr.sold], ["Suç geliri", fmt(cr.earned)], ["Yakalanma", cr.busted]);
    if (state.bank) statRows.push(["Banka hesabı", fmt(state.bank.bal)]);
    h += '<section class="pbox"><h3>İstatistikler</h3><dl class="statlist">' + statRows.map(function (r) { return '<div><dt>' + r[0] + '</dt><dd>' + r[1] + '</dd></div>'; }).join("") + '</dl></section></div>';
    var ci = E.careerInfo(state).filter(function (x) { return x.level > 0; });
    if (ci.length) h += '<h3 class="group">Meslekler<small>' + ci.length + ' / ' + E.CAREERS.length + ' aktif · ' + (state.businesses || []).length + ' dükkân · haftalık pasif ' + fmt(E.businessIncome(state)) + '</small></h3><div class="chips">' + ci.map(function (x) { return '<span class="chip' + (x.level >= 5 ? " hot" : "") + '">' + esc(x.def.name) + ' · ' + esc(x.levelName) + ' ' + x.level + (x.business && x.business.owned ? ' · ' + esc(x.business.def.name) : '') + '</span>'; }).join("") + '</div>';
    var ms = E.medalSummary(state), rs = state.raceStats || { races: 0, wins: 0, podiums: 0 };
    h += '<h3 class="group">Madalya dolabı<small>' + MEDAL_ICON.gold + ' ' + ms.gold + ' · ' + MEDAL_ICON.silver + ' ' + ms.silver + ' · ' + MEDAL_ICON.bronze + ' ' + ms.bronze + ' · 🏆 ' + ms.platinum + ' platin · ' + rs.races + ' yarış, ' + rs.wins + ' zafer, ' + rs.podiums + ' podyum</small></h3>';
    h += '<div class="tablewrap"><table class="medals"><thead><tr><th>Parkur</th>' + RACE.CLASSES.map(function (c) { return '<th>' + c.id + '</th>'; }).join("") + '</tr></thead><tbody>' + TRACKS.map(function (t) {
      return '<tr><td>' + esc(t.name) + '</td>' + RACE.CLASSES.map(function (c) { var sl = ms.byTrack[t.id] && ms.byTrack[t.id][c.id]; return '<td>' + (sl && sl.medal ? MEDAL_ICON[sl.medal] + '<small>' + E.fmtTime(sl.best) + '</small>' : '<span class="muted">·</span>') + '</td>'; }).join("") + '</tr>';
    }).join("") + '<tr class="plat"><td>Platin kupa</td>' + RACE.CLASSES.map(function (c) { return '<td>' + (state.medals && state.medals["platin_" + c.id] && state.medals["platin_" + c.id].won ? "🏆" : '<span class="muted">·</span>') + '</td>'; }).join("") + '</tr></tbody></table></div>';
    h += '<h3 class="group">Başarımlar<small>' + ach.length + ' / ' + E.ACHIEVEMENTS.length + '</small></h3><div class="achs">' + E.ACHIEVEMENTS.map(function (a) {
      var got = ach.indexOf(a.id) >= 0;
      return '<div class="ach' + (got ? " got" : "") + '"><i>' + (got ? "🏆" : "·") + '</i><div><b>' + esc(a.name) + '</b><span class="muted small">' + esc(a.desc) + (a.money ? ' · +' + fmt(a.money) : '') + ' · ' + a.rep + ' itibar</span></div></div>';
    }).join("") + '</div>';
    return h;
  }

  // ---------- Ayarlar ----------
  function renderAyarlar() {
    var h = '<section class="panel-head"><div><h2>Ayarlar</h2><p class="muted">Tercihler bu cihazda saklanır; oyun kaydı ayrıdır.</p></div></section>';
    h += '<section class="pbox"><h3>Görünüm</h3><div class="chips">' + [["system", "Sistem"], ["light", "Açık"], ["dark", "Koyu"]].map(function (t) { return '<button class="chip' + (prefs.theme === t[0] ? " on" : "") + '" data-act="tema" data-v="' + t[0] + '">' + t[1] + '</button>'; }).join("") + '</div></section>';
    h += '<section class="pbox"><h3>Grafik</h3><p class="muted small">3B modeller WebGL ister; zayıf cihazlarda 2B izometrik çizime geçebilirsin.</p><div class="chips">' + [["3d", "3B modeller" + (window.VVCar3D && window.VVCar3D.available() ? "" : " (bu cihazda yok)")], ["2d", "2B izometrik"]].map(function (t) { return '<button class="chip' + (prefs.graphics === t[0] ? " on" : "") + '" data-act="grafik" data-v="' + t[0] + '">' + t[1] + '</button>'; }).join("") + '</div></section>';
    h += '<section class="pbox"><h3>İşler</h3><p class="muted small">3B atölyede her iş bir mini oyundur: yıkama, boya, ekspertiz, tamir, dyno, showroom, fotoğraf ve gerçek sürüş. Otomatik modda sonuç şansa ve seviyeye göre hesaplanır.</p><div class="chips">' + [["on", "3B atölyede oyna"], ["off", "Otomatik çöz"]].map(function (t) { return '<button class="chip' + ((prefs.jobs3d || "on") === t[0] ? " on" : "") + '" data-act="is3d" data-v="' + t[0] + '">' + t[1] + '</button>'; }).join("") + '</div></section>';
    h += '<section class="pbox"><h3>Kayıt</h3><p class="muted small">Oyun her işlemden sonra tarayıcıya kaydedilir. Başka bir cihaza taşımak için kayıt metnini kopyala.</p><div class="row"><button class="btn sm ghost" data-act="disa">Kayıt metnini göster</button><button class="btn sm ghost" data-act="ice-ac">Kayıt metni yükle</button><button class="btn sm danger" data-act="yeni-oyun">Yeni oyun</button></div>' +
      '<div class="io" id="ioBox" hidden><label for="ioText">Kayıt metni (JSON)</label><textarea id="ioText"></textarea><div class="row"><button class="btn sm" data-act="ice">İçe aktar</button><button class="btn sm ghost" data-act="io-kapat">Kapat</button></div></div>' +
      '<div class="io" id="resetBox" hidden>Mevcut kayıt silinecek. Emin misin? <div class="row"><button class="btn sm danger" data-act="yeni-oyun" data-confirm="1">Evet, sıfırla</button><button class="btn sm ghost" data-act="reset-iptal">Vazgeç</button></div></div></section>';
    h += '<section class="pbox"><h3>Hakkında</h3><p class="muted small">Velocity Vault prototip v1.9 (silahlar, çeteler, hikâye, silahçı ve berber) · ' + D.cars.filter(function (m) { return !m.restorationOf; }).length + ' model, ' + Object.keys(D.brands).length + ' marka, ' + D.collections.length + ' koleksiyon seti, ' + E.EVENTS.length + ' etkinlik türü. Tüm markalar ve modeller kurgusaldır.</p></section>';
    return h;
  }

  // ---------- Eylemler ----------
  function afterAction() {
    E.checkQuests(state).forEach(function (q) { toast("Görev tamamlandı: " + q.text + " +" + fmt(q.money), "ok"); });
    E.checkAchievements(state).forEach(function (a) { toast("Başarım: " + a.name + (a.money ? " +" + fmt(a.money) : ""), "ok"); });
  }
  function act(a, d) {
    var r;
    switch (a) {
      case "goto": screen = d.screen; if (d.vin) selectedVin = d.vin; break;
      case "detay": selectedVin = selectedVin === d.vin ? null : d.vin; break;
      case "al":
        var l = market.find(function (x) { return x.id === d.id; });
        r = E.buy(state, l);
        if (r.ok) { market = refreshMarket(); toast(carName(l.model) + " garajda.", "ok"); r.completed.forEach(function (c) { toast("Koleksiyon tamamlandı: " + c.name + " +" + fmt(c.reward), "ok"); }); }
        break;
      case "pazarlik":
        var lh = market.find(function (x) { return x.id === d.id; }), input = $("#hg-" + d.id);
        r = E.haggle(state, lh, input ? +input.value : 0);
        if (r.ok) toast(r.text, r.status === "red" ? "warn" : "ok");
        break;
      case "teklif": r = E.auctionBid(state, d.lot); if (r.ok) { toast(r.text, r.won ? "ok" : ""); if (r.won) { market = refreshMarket(); (r.completed || []).forEach(function (c) { toast("Koleksiyon tamamlandı: " + c.name, "ok"); }); } } break;
      case "pas": r = E.auctionPass(state, d.lot); if (r.ok) toast("Lottan çekildin."); break;
      case "sat-sor": pendingSell = d.vin; break;
      case "sat-iptal": pendingSell = null; break;
      case "sat": r = E.sell(state, d.vin); pendingSell = null; if (r.ok) toast("Satıldı: " + fmt(r.price), "ok"); if (selectedVin === d.vin) selectedVin = null; break;
      case "garaj-yukselt": r = E.upgradeGarage(state); if (r.ok) toast(r.tier.name + " hazır: " + r.tier.slots + " park yeri", "ok"); break;
      case "dekor-ac": decorOpen = !decorOpen; render(); return;
      case "dekor": r = E.setDecor(state, d.grp, d.id); if (r.ok) toast("Garaj güncellendi", "ok"); break;
      case "boya": r = E.setPaint(state, d.vin, d.color); if (r.ok && r.cost) toast("Boyandı · " + fmt(r.cost)); break;
      case "jant": r = E.setPaint(state, d.vin, null, +d.w); if (r.ok && r.cost) toast("Jant takıldı · " + fmt(r.cost)); break;
      case "tak": r = E.installPart(state, d.vin, d.part); if (r.ok) toast(r.fromStock ? "Depodan takıldı · işçilik " + fmt(r.cost) : "Parça takıldı", "ok"); break;
      case "sok": r = E.removePart(state, d.vin, d.part); if (r.ok) toast("Parça söküldü, depoya kondu"); break;
      case "restore": r = E.advanceRestoration(state, d.vin); if (r.ok) { toast(r.done ? "Restorasyon tamamlandı!" : "Aşama tamamlandı: " + E.RESTORATION_STAGES[r.stage - 1], "ok"); if (r.done) r.completed.forEach(function (c) { toast("Koleksiyon tamamlandı: " + c.name, "ok"); }); } break;
      case "yaris-basla": openRace(d.track); return;
      case "customs": openCustoms(d.vin); return;
      case "gun":
        r = E.advanceDay(state); market = refreshMarket();
        if (r.weekEnded) { summaryDismissed = false; toast("Hafta " + state.week + ": +" + fmt(r.week.income) + " gelir, −" + fmt(r.week.maintenance) + " bakım", state.balance < 0 ? "warn" : ""); }
        else toast("Gün " + state.day + " başladı · dün " + fmt(r.earned) + " kazandın (" + r.jobs + " iş)" + (r.expired.length ? " · " + r.expired.length + " sözleşme süresi doldu" : ""));
        break;
      case "is-basla": {
        var selB = $("#jc-" + d.id); r = E.startJob(state, d.id, { approach: d.approach, vin: selB ? selB.value : null });
        if (!r.ok && r.auto) { r = E.doJob(state, d.id, { approach: d.approach, vin: selB ? selB.value : null, auto: true }); if (r.ok) toast(r.text, r.success === false ? "warn" : "ok"); break; }
        if (!r.ok) { toast(r.reason, "warn"); return; }
        save();
        if (city && city.isOpen()) { city.startJob(r.session); return; }
        if (r.session.scene === "drive") openRace(r.session.route.trackId, null, r.session); else openJob(r.session);
        return;
      }
      case "is3d": prefs.jobs3d = d.v; savePrefs(); break;
      case "is-duraklat": toggleJobPause(); return;
      case "is-devam": toggleJobPause(); return;
      case "is-birak": closeJob(); return;
      case "is-cik": closeJob(); return;
      case "is-yap": {
        var sel = $("#jc-" + d.id);
        r = E.doJob(state, d.id, { approach: d.approach, vin: sel ? sel.value : null, auto: !(use3D && window.VVRaceScene) });
        if (r.ok && r.trial) { save(); openRace(r.trial.trackId, r.trial); return; }
        if (r.ok) toast(r.text + (r.levelUp ? " · Seviye " + r.levelUp + "!" : ""), r.success === false ? "warn" : "ok");
        break;
      }
      case "teslim": { var cv = $("#cv-" + d.id); r = E.deliverContract(state, d.id, cv ? cv.value : null); if (r.ok) { toast(r.text, "ok"); market = refreshMarket(); (r.completed || []).forEach(function (c) { toast("Koleksiyon tamamlandı: " + c.name, "ok"); }); } break; }
      case "alet-al": r = E.buyTool(state, d.id); if (r.ok) toast(r.text, "ok"); break;
      case "dukkan-ac": r = E.openBusiness(state, d.id); if (r.ok) toast(r.text, "ok"); break;
      case "atolye": r = E.doOwnService(state, d.id, d.vin); if (r.ok) toast(r.text, "ok"); break;
      case "yaris-duraklat": if (liveRace && !liveRace.scene.ended) liveRace.togglePause(); return;
      case "yaris-devam": if (liveRace) liveRace.togglePause(); return;
      case "yaris-cik": closeRace(d.screen || "etkinlik"); return;
      case "katil":
        var selEl = $("#ev-" + d.ev); r = E.enterEvent(state, selEl ? selEl.value : "", d.ev);
        if (r.ok) toast(r.text + (r.prize ? " · +" + fmt(r.prize) : ""), r.won ? "ok" : r.place === 2 || r.place === 3 ? "" : "warn");
        break;
      case "hafta": {
        var skipped = 0, rr; do { rr = E.advanceDay(state); skipped++; } while (!rr.weekEnded && skipped < 8);
        r = rr.week; market = refreshMarket(); summaryDismissed = false; screen = "garaj";
        toast("Hafta " + state.week + ": +" + fmt(r.income) + " gelir, −" + fmt(r.maintenance) + " bakım" + (skipped > 1 ? " · " + (skipped - 1) + " gün atlandı" : ""), state.balance < 0 ? "warn" : "");
        break;
      }
      case "ozet-kapat": summaryDismissed = true; render(); return;
      case "tasarim-kaydet":
        var car = E.findCar(state, d.vin);
        state.savedDesigns.push({ name: "Tasarım " + (state.savedDesigns.length + 1), paint: car.paint, wheel: car.wheel, parts: car.installedParts.slice() });
        toast("Tasarım kaydedildi", "ok"); break;
      case "tasarim-yukle":
        var des = state.savedDesigns[+d.i], tc = E.findCar(state, d.vin);
        E.setPaint(state, d.vin, des.paint, E.model(tc).compat.wheelSizes.indexOf(des.wheel) >= 0 ? des.wheel : null);
        des.parts.forEach(function (p) { E.installPart(state, d.vin, p); });
        toast("Tasarım uygulandı (uyumsuz veya alınamayan parçalar atlandı)"); break;
      case "tema": prefs.theme = d.v; savePrefs(); applyTheme(); render(); return;
      case "grafik": prefs.graphics = d.v; savePrefs(); use3D = prefs.graphics !== "2d" && !!(window.VVCar3D && window.VVCar3D.available()); thumbCache = {}; thumbQueue = []; render(); return;
      case "yeni-oyun": if (d.confirm === "1") { state = E.newGame(); market = refreshMarket(); selectedVin = null; garageKey = ""; toast("Yeni oyun başladı"); } else { var rb = $("#resetBox"); if (rb) rb.hidden = !rb.hidden; return; } break;
      case "reset-iptal": var rb2 = $("#resetBox"); if (rb2) rb2.hidden = true; return;
      case "disa": $("#ioText").value = E.serialize(state); $("#ioBox").hidden = false; toast("Kayıt metni aşağıda; kopyalayıp sakla."); return;
      case "ice-ac": $("#ioText").value = ""; $("#ioBox").hidden = false; return;
      case "ice":
        var s2 = E.deserialize($("#ioText").value);
        if (!s2) { toast("Kayıt okunamadı", "warn"); return; }
        state = s2; market = refreshMarket(); garageKey = ""; toast("Kayıt yüklendi", "ok"); break;
      case "io-kapat": $("#ioBox").hidden = true; return;
      case "katalog-daha": katPage += PAGE; render(); return;
      case "g3d-reset": selectedVin = null; if (garage3d) { garage3d.select(-1, false); garage3d.az = 0.75; garage3d.pol = 0.95; garage3d.goalDist = Math.max(garage3d.layout.fw, garage3d.layout.fd) * 1.05; } render(); return;
      case "set-ac": openSets[d.id] = !(openSets[d.id] !== undefined ? openSets[d.id] : false); render(); return;
    }
    if (r && r.ok === false && r.reason) toast(r.reason, "warn");
    afterAction();
    save(); render();
    if (city && city.isOpen()) city.refreshPanel();
  }

  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-act]"); if (b && !b.disabled) { act(b.dataset.act, b.dataset); return; }
    var n = e.target.closest(".nav button"); if (n) { screen = n.dataset.screen; render(); }
  });
  document.addEventListener("input", function (e) {
    if (e.target.dataset && e.target.dataset.kf && e.target.tagName === "INPUT") { katFilter[e.target.dataset.kf] = e.target.value; katPage = PAGE; var f = e.target.id; render(); var el = document.getElementById(f); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }
  });
  document.addEventListener("change", function (e) {
    if (e.target.dataset && e.target.dataset.kf && e.target.tagName === "SELECT") { katFilter[e.target.dataset.kf] = e.target.value; katPage = PAGE; render(); return; }
    if (e.target.id === "carPick") { selectedVin = e.target.value; render(); }
    if (e.target.id === "racePick") { raceCar = e.target.value; render(); }
    if (e.target.id === "customColor") { act("boya", { vin: selectedVin, color: e.target.value }); }
  });

  // ---------- Başlat ----------
  applyTheme();
  state = load();
  if (state) setSaveNote("Kayıt yüklendi · hafta " + state.week); else { state = E.newGame(); setSaveNote("Yeni oyun başladı"); }
  if (state.activeTrial) { E.completeTrial(state, null); } // yarım kalmış test sürüşü: yol ücretiyle kapat
  if (state.activeJob) { E.abandonJob(state); } // yarım kalmış atölye işi: başarısız sayılır
  market = refreshMarket();
  try { var qs = new URLSearchParams(location.search).get("ekran"); if (qs && SCREENS[qs]) screen = qs; else if (cityAvailable()) screen = "sehir"; } catch (e) { if (cityAvailable()) screen = "sehir"; }
  render();
})();
