/* Velocity Vault — Vault Şehri arayüzü: açık dünya katmanı (HUD, mekân panelleri, telefon, harita, görev/yarış akışı).
   Mantık js/world.js, çizim js/world3d.js; burada oyun durumu (engine) ile şehir oturumu birbirine bağlanır. */
(function (root) {
  "use strict";
  function VVCityUI(api) {
    var E = api.E, D = api.D, RACE = root.VVRace, Wd = root.VVWorld, $ = function (s) { return document.querySelector(s); };
    var fmt = E.fmt, esc = api.esc;
    var mp = null, W = null, S = null, view = null, pool = null, open = false, hidden = false, ui = {}, lastSave = 0, roamT = 0, msgT = 0, panelPlace = null;
    var full = { engine: 100, body: 100, interior: 100, paint: 100 };
    var RENT = [{ id: "ekonomi", name: "Ekonomik", price: 150, pick: function (m) { return (m.body === "hatch" || m.body === "kei") && m.rarity <= 2; } },
      { id: "spor", name: "Spor", price: 400, pick: function (m) { return (m.body === "coupe" || m.body === "muscle") && m.rarity <= 3; } },
      { id: "ust", name: "Süper", price: 900, pick: function (m) { return (m.body === "super") && m.rarity <= 4; } }];
    function state() { return api.state(); }
    var ITEMS = {
      kit: { name: "Tamir kiti", icon: "🧰", price: 350, desc: "Araçtayken kullan: hasarın %30'unu giderir." },
      nitro: { name: "Nitro tüpü", icon: "🔵", price: 250, desc: "Araçtayken kullan: nitro deposunu doldurur." },
      enerji: { name: "Enerji içeceği", icon: "🥤", price: 60, desc: "90 saniye daha hızlı koşarsın." },
      sargi: { name: "Sargı bezi", icon: "🩹", price: 150, desc: "Kullanınca +50 can." },
      yelek: { name: "Çelik yelek", icon: "🦺", price: 600, desc: "Zırhı 100 yapar: darbelerin çoğunu emer." },
      sopa: { name: "Beyzbol sopası", icon: "🏏", price: 350, desc: "Silah: çok daha sert vurur. Q ile yumruk ↔ sopa.", weapon: true }
    };
    var OUTFIT = {
      jacket: { name: "Ceket", price: 400, opts: [null, "#1b1d22", "#c8102e", "#1d4ed8", "#2bb5a0", "#f2c230", "#6a0dad", "#e8903a", "#8c5a34", "#f4f4f2", "#0b5d3b", "#ff3d6e"] },
      top: { name: "Tişört", price: 200, opts: ["#f4f4f2", "#1b1d22", "#c8102e", "#1d4ed8", "#2bb5a0", "#f2c230", "#ff8c00", "#9fb3c8", "#6a0dad"] },
      bottom: { name: "Pantolon", price: 250, opts: ["#1f2a44", "#2d3340", "#3d5f80", "#1b1d22", "#6b4a2f", "#9aa3ad", "#c9a66b"] },
      shoes: { name: "Ayakkabı", price: 300, opts: ["#f4f4f2", "#15171a", "#6b4a2f", "#c8102e", "#1d4ed8"] },
      style: { name: "Saç / şapka", price: 150, opts: ["short", "long", "bun", "pony", "curly", "bald", "cap", "beanie"], labels: { short: "Kısa", long: "Uzun", bun: "Topuz", pony: "At kuyruğu", curly: "Kıvırcık", bald: "Kazıtılmış", cap: "Şapka", beanie: "Bere" } },
      capColor: { name: "Şapka rengi", price: 100, opts: ["#e8903a", "#1b1d22", "#c8102e", "#1d4ed8", "#2bb5a0", "#f4f4f2", "#f2c230"] }
    };
    function dayKey() { var st = state(); return st.week * 7 + (st.day || 1); }
    function crime() { var st = state(); st.crime = st.crime || { robberies: 0, carjacks: 0, sold: 0, earned: 0, busted: 0, robbed: {} }; st.crime.robbed = st.crime.robbed || {}; return st.crime; }
    function inv() { var st = state(); st.inventory = st.inventory || {}; return st.inventory; }
    function bank() { var st = state(); st.bank = st.bank || { bal: 0, last: dayKey() }; var d = Math.min(60, dayKey() - st.bank.last); if (d > 0) { st.bank.bal = Math.round(st.bank.bal * Math.pow(1.01, d)); st.bank.last = dayKey(); } return st.bank; }
    function paramsFor(inst, model) { return RACE.carParams(E.effectiveStats(inst || { modelId: model.id, installedParts: [], condition: full }), model, inst || null); }

    // ---------- Kurulum ----------
    function ensureWorld() {
      if (W) return;
      W = Wd.buildCity();
      pool = D.cars.filter(function (m) { return !m.restorationOf && m.rarity <= 2 && ["sedan", "hatch", "suv", "wagon", "van", "pickup", "kei"].indexOf(m.body) >= 0; })
        .filter(function (m, i) { return i % 3 === 0; }).slice(0, 22).map(function (m) { return { model: m, params: paramsFor(null, m) }; });
      var st = state(), w = st.world || {}, gar = W.places.find(function (p) { return p.id === "garaj"; });
      S = Wd.createSession(W, { x: w.x != null ? w.x : gar.x, z: w.z != null ? w.z : gar.z - 4, yaw: w.yaw != null ? w.yaw : -Math.PI / 2, seed: (st.seed || 7) + st.week * 31 + (st.day || 1) });
      var pm = D.cars.find(function (m) { return m.body === "sedan" && m.rarity === 2; }) || pool[0].model;
      Wd.spawnCraft(W, S); spawnFleet();
      S.turf = st.turf = st.turf || {}; ammo(); S.player.aimSkill = st.aimSkill || 0;
      if (w.weapon && w.weapon !== "yumruk" && w.weapon !== "sopa" && (st.inventory || {})[w.weapon]) S.player.weapon = w.weapon;
      if (w.hp > 0) S.player.hp = w.hp; if (w.armor) S.player.armor = w.armor; if (w.weapon === "sopa" && (st.inventory || {}).sopa) S.player.weapon = "sopa";
      S.policeModel = { model: pm, params: Object.assign(paramsFor(null, pm), { topSpeed: Math.max(paramsFor(null, pm).topSpeed, 52), accel: Math.max(paramsFor(null, pm).accel, 11) }) };
      // Oyuncunun aracı garaj önünde park hâlinde
      var vin = w.vin && E.findCar(st, w.vin) ? w.vin : (st.cars.find(function (c) { return !c.isRestorationProject; }) || {}).vin;
      if (vin) spawnOwn(vin, gar.spawn);
      if (w.craft) { var fv = S.vehicles.find(function (q) { return q.ownCraft === w.craft; }); if (fv && !fv.wrecked) { Wd.enterVehicle(S, fv); S.ctx.events = []; } }
      else { var cheap = D.cars.filter(function (m) { return !m.restorationOf && m.body === "hatch" && m.rarity <= 2; }).sort(function (a, b) { return a.baseValue - b.baseValue; })[0]; if (cheap) spawnRental(cheap, gar.spawn, "Ödünç"); }
    }
    function ownVehicle() { return S.vehicles.find(function (v) { return v.own; }); }
    // ---------- Filo: satın alınan tekne ve hava araçları ----------
    // ---------- Evler ----------
    function homes() { var st = state(); if (!st.homes) st.homes = ["ev_daire"]; if (!st.residence) st.residence = "ev_daire"; return st.homes; }
    function ownsHome(id) { return homes().indexOf(id) >= 0; }
    function homePanel(place) {
      var st = state(), own = ownsHome(place.id), HT = root.VVInteriors && root.VVInteriors.HOME_TIERS[place.home], res = st.residence === place.id;
      var h = '<div class="wlist"><div class="witem' + (own ? " hl" : "") + '"><div><b>' + (own ? "✅ Bu ev senin" + (res ? " · ikametin" : "") : "Satılık · " + fmt(place.price)) + '</b><span class="muted small">' + (HT ? HT.W + "×" + HT.D + " m · " : "") + 'salon, yatak odası, mutfak' + (HT && HT.fireplace ? ", şömine" : "") + (HT && HT.glass ? ", cam duvar" : "") + '</span></div></div></div>';
      h += own ? '<div class="row"><button class="btn" data-wact="home-enter">🚪 Eve gir</button></div>'
               : '<div class="row"><button class="btn ghost" data-wact="home-tour">👀 Evi gez</button><button class="btn" data-wact="home-buy"' + (st.balance < place.price ? " disabled" : "") + '>Satın al · ' + fmt(place.price) + '</button></div><p class="muted small">Ev sahibi olunca yatağında uyuyup güne orada başlarsın; itibarın artar.</p>';
      return h;
    }
    function homesApp() {
      var st = state(), h = '<h2>🏠 Evler</h2><p class="muted small">İkametin: <b>' + esc((W.places.find(function (p) { return p.id === st.residence; }) || {}).name || "—") + '</b>. Evine yürüyerek gir (E); yatakta uyuyunca gün biter.</p><div class="wlist">';
      W.places.filter(function (p) { return p.type === "home"; }).forEach(function (p) { var own = ownsHome(p.id);
        h += '<div class="witem' + (own ? " hl" : "") + '"><div><b>' + p.icon + ' ' + esc(p.name) + '</b><span class="muted small">' + (own ? (st.residence === p.id ? "senin · ikamet" : "senin") : "satılık · " + fmt(p.price)) + ' · ' + esc(Wd.areaAt(W, p.x, p.z).name) + '</span></div><button class="btn sm ghost" data-wact="gps" data-id="' + p.id + '">📍 GPS</button></div>'; });
      setPanel(h + '</div>');
    }
    function fleet() { var st = state(); st.fleet = st.fleet || []; return st.fleet; }
    function fleetRec(id) { return fleet().find(function (f) { return f.id === id; }); }
    function craftPrice(type) { return Wd.Craft.TYPES[type].value; }
    function craftSell(rec) { return Math.round(craftPrice(rec.type) * 0.7 * (1 - (rec.damage || 0) / 200) / 100) * 100; }
    function craftRepair(rec) { return Math.round(craftPrice(rec.type) * 0.0025 * (rec.damage || 0) / 10) * 10; }
    function homeSpot(rec, placeId) {
      var C = Wd.Craft, kind = C.params(rec.type).kind, pl = W.places.find(function (q) { return q.id === (placeId || rec.home); }) || W.places.find(function (q) { return q.type === "craft" && q.spawns && q.spawns[kind]; });
      var sp = pl && pl.spawns && (pl.spawns[kind] || (kind === "heli" ? pl.spawns.heli : null)); if (!sp) { pl = W.places.find(function (q) { return q.type === "craft" && q.spawns && q.spawns[kind]; }); sp = pl.spawns[kind]; }
      return sp;
    }
    function spawnFleetOne(rec, at) {
      var C = Wd.Craft, old = S.vehicles.find(function (q) { return q.ownCraft === rec.id; }); if (old) { if (S.player.vehicle === old) return old; Wd.removeVehicle(S, old); }
      var kind = C.params(rec.type).kind, pos = at || rec.pos;
      var valid = pos && (kind === "boat" ? W.isSea(pos.x, pos.z) : !W.isWater(pos.x, pos.z));
      if (!valid) pos = homeSpot(rec);
      S.vehicles.filter(function (q) { return !q.own && !q.ownCraft && q !== S.player.vehicle && (q.parkedCraft || q.rented) && Math.hypot(q.x - pos.x, q.z - pos.z) < 10; }).forEach(function (q) { Wd.removeVehicle(S, q); });
      var v = Wd.addVehicle(S, C.params(rec.type), pos.x, pos.z, pos.h || 0, { model: C.model(rec.type), enterable: true, ownCraft: rec.id, driven: false });
      v.damage = rec.damage || 0; v.wrecked = v.damage >= 100; v.y = kind === "boat" ? 0 : Wd.groundAt(W, pos.x, pos.z); return v;
    }
    function spawnFleet() { fleet().forEach(function (rec) { spawnFleetOne(rec); }); }
    function syncFleet(v) { if (!v || !v.ownCraft) return; var rec = fleetRec(v.ownCraft); if (!rec) return; rec.damage = Math.round(v.damage || 0); rec.pos = v.wrecked ? null : { x: Math.round(v.x * 10) / 10, z: Math.round(v.z * 10) / 10, h: Math.round(v.heading * 100) / 100 }; }
    function spawnOwn(vin, at) {
      var st = state(), inst = E.findCar(st, vin); if (!inst || inst.isRestorationProject) return null;
      var old = ownVehicle(); if (old) { commitDamage(old); Wd.removeVehicle(S, old); }
      var m = E.model(inst), v = Wd.addVehicle(S, paramsFor(inst, m), at.x, at.z, at.h || 0, { model: m, inst: inst, own: true, enterable: true, vin: vin, committed: 0 });
      v.damage = Math.round((100 - inst.condition.body) * 0.25); v.damageFront = v.damage; v.committed = v.damage;
      st.world = Object.assign(st.world || {}, { vin: vin }); return v;
    }
    function spawnRental(model, at, label) {
      S.vehicles.filter(function (v) { return v.rental && S.player.vehicle !== v; }).forEach(function (v) { Wd.removeVehicle(S, v); });
      var inst = { vin: "KIRA", modelId: model.id, paint: "#f2c230", wheel: model.compat.wheelSizes[0], installedParts: [], condition: full };
      return Wd.addVehicle(S, paramsFor(null, model), at.x, at.z, at.h || 0, { model: model, inst: inst, rental: true, enterable: true, label: label || "Kiralık" });
    }
    function ensureCar(at) { // çok oyunculu yarış: yayaysan kendi aracın (yoksa ödünç) ızgarada hazırlanır
      var pv = Wd.playerVehicle(S); if (pv) return pv;
      var st = state(), own = st.cars.find(function (c) { return !c.isRestorationProject; }), v = null, spot = { x: at.x, z: at.z, h: at.heading || 0 };
      if (own) v = spawnOwn(own.vin, spot);
      if (!v) { var cheap = D.cars.filter(function (m) { return !m.restorationOf && m.body === "hatch" && m.rarity <= 2; }).sort(function (a, b) { return a.baseValue - b.baseValue; })[0]; v = spawnRental(cheap, spot, "Ödünç"); }
      if (v) Wd.enterVehicle(S, v); return v;
    }
    function teleportNear(x, z) {
      var ne = Wd.nearestEdge(W, x, z, 80), tx = ne ? ne.x : x, tz = ne ? ne.z : z, pv = Wd.playerVehicle(S);
      if (ne) { var e = ne.edge, a = W.nodes[e.a], b = W.nodes[e.b], dx = (b.x - a.x) / e.len, dz = (b.z - a.z) / e.len; tx -= dz * 5; tz += dx * 5; if (pv) pv.heading = Math.atan2(dz, dx); }
      if (pv) { pv.x = tx; pv.z = tz; pv.speed = 0; pv.vx = pv.vz = 0; } else { S.player.x = tx; S.player.z = tz; }
      view.camInit = false; msg("Kurucunun yanına geldin");
    }
    function openMp() { if (!mp) return; ui.phone = false; mp.open(); }
    function commitDamage(v) {
      if (!v || !v.own) return null; var d = (v.damage || 0) - (v.committed || 0); if (d < 1) return null;
      var inst = E.findCar(state(), v.vin); v.committed = v.damage; if (!inst) return null;
      var loss = E.applyCrashDamage(inst, d, 0.7); if (loss.body || loss.paint || loss.engine) toast("Aracın hasar aldı: gövde −" + loss.body + (loss.value ? " · değer −" + fmt(loss.value) : ""), "warn");
      return loss;
    }

    // ---------- Açma / kapama ----------
    function openWorld() {
      if (!(root.VVWorldView && root.VVCar3D && root.VVCar3D.available())) return false;
      ensureWorld();
      if (open) { show(); return true; }
      open = true;
      var ov = document.createElement("div"); ov.className = "race world"; ov.id = "world";
      ov.innerHTML = '<div class="race-view" id="worldView"></div><div class="xhair" id="wX"></div>' +
        '<div class="whud"><div class="wtop"><div class="wchip"><b id="wMoney"></b><small id="wArea">Vault Şehri</small></div><div class="wchip"><b id="wClock"></b><small id="wDay"></small></div><div class="wstars" id="wStars"></div><div class="whealth" id="wHealth"><i class="hp"><b id="wHp"></b></i><i class="ar"><b id="wAr"></b></i><span id="wWeapon">👊</span></div>' +
        '<div class="wroom" id="wRoom" hidden></div><div class="wbtns"><button class="btn sm ghost" data-wact="mp" title="Çok oyunculu (O)">👥</button><button class="btn sm ghost" data-wact="map" title="Harita (M)">🗺</button><button class="btn sm ghost" data-wact="phone" title="Telefon (P)">📱</button><button class="btn sm ghost" data-wact="cam" title="Kamera (C)">🎥</button><button class="btn sm ghost" data-wact="pause" title="Duraklat (Esc)">II</button></div></div>' +
        '<div class="wtask" id="wTask" hidden></div><div class="wmsg" id="wMsg"></div><div class="wprompt" id="wPrompt"></div>' +
        '<div class="wbottom"><canvas id="wMini" width="170" height="170"></canvas><div class="wspeed" id="wSpeed" hidden><b id="wKmh">0</b><small id="wGear">km/s</small><i class="nitro"><b id="wNitro"></b></i><small class="cmf">hasar <span id="wDmgPct">0%</span></small><i class="nitro dmg"><b id="wDmg"></b></i></div></div>' +
        '<div class="whelp" id="wHelp">WASD yürü/sür · Fare bak · F bin/in · E kullan · Shift koş/nitro · Boşluk el freni · C kamera · M harita · P telefon · O çok oyunculu</div></div>' +
        '<div class="touch wtouch"><div class="tl"><button class="tbtn" data-touch="left">◀</button><button class="tbtn" data-touch="right">▶</button></div>' +
        '<div class="tr"><button class="tbtn sm" data-touch="useCar">F</button><button class="tbtn sm" data-touch="interact">E</button><button class="tbtn sm" data-touch="rob">R</button><button class="tbtn sm atk" data-touch="attack">👊</button><button class="tbtn" data-touch="hb">El f.</button><button class="tbtn nitro" data-touch="nitro">N</button><button class="tbtn" data-touch="brake">▼</button><button class="tbtn gas" data-touch="gas">▲</button></div></div>' +
        '<div class="race-panel wpanel" id="wPanel" hidden></div>' +
        '<div class="wmap" id="wMap" hidden><canvas id="wMapC" width="900" height="900"></canvas><div class="wmapbar"><span class="muted small" id="wMapInfo">Bir mekâna dokun: GPS rotası çizilir</span><span class="row" id="wMapBtns"></span><button class="btn sm" data-wact="map">Kapat</button></div></div>' +
        '<div class="race-panel" id="wPause" hidden></div><div class="whurt" id="wHurt"></div><div class="wbig" id="wBig" hidden></div>';
      document.body.appendChild(ov); document.body.classList.add("racing", "inworld");
      view = new root.VVWorldView($("#worldView"), { W: W, S: S, pool: pool, brands: D.brands, sound: api.prefs().sound !== "off" });
      view.setHour(clockHour());
      ov.addEventListener("click", onClick);
      ov.querySelectorAll("[data-touch]").forEach(function (b) {
        var name = b.dataset.touch, on = function (e) { e.preventDefault(); view.setTouch(name, true); b.classList.add("on"); }, off = function (e) { e.preventDefault(); view.setTouch(name, false); b.classList.remove("on"); };
        b.addEventListener("pointerdown", on); b.addEventListener("pointerup", off); b.addEventListener("pointercancel", off); b.addEventListener("pointerleave", off);
      });
      $("#wMapC").addEventListener("click", onMapClick);
      if (root.VVMultiplayer && !mp) mp = root.VVMultiplayer({ E: E, D: D, esc: esc, S: function () { return S; }, W: function () { return W; }, view: function () { return view; }, msg: msg, toast: toast,
        setPanel: setPanel, closePanel: closePanel, markPanel: function (k) { ui.panelKind = k; }, panelKind: function () { return $("#wPanel").hidden ? null : ui.panelKind; }, ensureCar: ensureCar, paramsFor: paramsFor,
        state: state, save: api.save, afterAction: api.afterAction, onColor: function (c) { view.setPlayerColor(c); }, setUiRace: function (r) { ui.race = r; }, uiRace: function () { return ui.race; }, teleportNear: teleportNear });
      if (mp) { view.setPlayerColor(mp.color()); }
      ov.addEventListener("input", function (e) { if (mp) mp.onInput(e); });
      ov.addEventListener("keydown", function (e) { if (mp && mp.onKey(e)) e.stopPropagation(); });
      ui.mini = $("#wMini");
      ui.onKey = function (e) {
        if (!isOpen()) return; if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && e.key !== "Escape") return; var k = e.key.toLowerCase(), was = panelOpen() || !$("#wMap").hidden;
        if (k === "escape" && (panelOpen() || !$("#wMap").hidden)) { e.preventDefault(); if (!$("#wMap").hidden) toggleMap(); else closePanel(); setTimeout(function () { view.keys = {}; view.pressed = {}; }, 0); }
        else if (k === "m" && !$("#wMap").hidden) { toggleMap(); setTimeout(function () { view.pressed = {}; }, 0); }
        else if ((k === "p" || k === "tab") && panelOpen() && ui.phone) { e.preventDefault(); togglePhone(); setTimeout(function () { view.pressed = {}; }, 0); }
        if (was) e.vvHandled = true;
      };
      document.addEventListener("keydown", ui.onKey);
      view.start(onFrame);
      hidden = false; updateHud(true);
      setTimeout(function () { var h = $("#wHelp"); if (h) h.classList.add("fade"); }, 9000);
      return true;
    }
    function show() { var ov = $("#world"); if (!ov) return; ov.hidden = false; hidden = false; document.body.classList.add("racing", "inworld"); view.setHidden(false); view.setHour(clockHour()); updateHud(true); }
    function hide() { var ov = $("#world"); if (!ov) return; ov.hidden = true; hidden = true; document.body.classList.remove("racing", "inworld"); view.setHidden(true); saveWorld(); }
    function isOpen() { return open && !hidden; }
    function saveWorld() {
      if (!S) return; var st = state(), pl = S.player, pv = Wd.playerVehicle(S);
      st.world = Object.assign(st.world || {}, { hp: Math.round(pl.hp), armor: Math.round(pl.armor || 0), weapon: pl.weapon, x: Math.round(pv ? pv.x : pl.x), z: Math.round(pv ? pv.z : pl.z), yaw: pv ? pv.heading : pl.yaw });
      var own = ownVehicle(); if (own) { commitDamage(own); st.world.vin = own.vin; }
      S.vehicles.forEach(function (v) { if (v.ownCraft) syncFleet(v); }); st.world.craft = pv && pv.ownCraft && !pv.wrecked && !((pv.y || 0) > Wd.groundAt(W, pv.x, pv.z) + 1) ? pv.ownCraft : null;
      api.save();
    }

    // ---------- Saat ----------
    function clockHour() { var st = state(); return 8 + (E.DAY_HOURS - E.hoursLeft(st)) * 1.4 + Math.min(1, roamT / 240) * 1.4; }
    function clockText() { var h = clockHour(), hh = Math.floor(h) % 24, mm = Math.floor((h - Math.floor(h)) * 60); return ("0" + hh).slice(-2) + ":" + ("0" + mm).slice(-2); }

    // ---------- Kare döngüsü ----------
    function onFrame(inp, evs, dt) {
      if (hidden) return;
      if (!ui.jailChecked) { ui.jailChecked = true; if (state().jail && !view.room) enterJail(); }
      var st = state(), pv = Wd.playerVehicle(S), pl = S.player;
      // serbest dolaşım saati akıtır (görev/yarış dışında): ~4 dk = 1 oyun saati
      if (!S.mission && !S.race && !panelOpen()) { roamT += dt; if (roamT >= 240) { roamT = 0; if (E.hoursLeft(st) > 0) { E.spendHours(st, 1); api.save(); if (E.hoursLeft(st) === 0) msg("Gün bitiyor: garaja dönüp günü bitir"); } } }
      view.setHour(clockHour());
      evs.forEach(handleEvent);
      if (view.room) roomFrame(inp, dt);
      if (S.player.boostT > 0) S.player.boostT -= dt;
      if (mp) mp.frame(dt);
      if (inp.interact) { if (view.room) roomInteract(); else interact(); }
      if (inp.switchWeapon && !view.room) cycleWeapon();
      storyTick();
      if (ui.lastDay === undefined) ui.lastDay = st.week * 7 + (st.day || 1);
      if (ui.lastDay !== st.week * 7 + (st.day || 1)) { ui.lastDay = st.week * 7 + (st.day || 1); var nT = Object.keys(st.turf || {}).filter(function (k) { return st.turf[k]; }).length; if (nT) { st.balance += nT * 1500; toast("🏴 Bölge geliri: +" + fmt(nT * 1500), "ok"); api.save(); } }
      if (view.consume("i")) openBag();
      if (view.consume("o")) openMp();
      if (inp.map) toggleMap();
      if (inp.phone) togglePhone();
      if (inp.pause) { if (panelOpen()) closePanel(); else if (!$("#wMap").hidden) toggleMap(); else togglePause(); }
      // hız göstergesi, hasar, istem
      updateHud(false);
      if (msgT > 0) { msgT -= dt; if (msgT <= 0) $("#wMsg").classList.remove("show"); }
      if (performance.now() - lastSave > 20000) { lastSave = performance.now(); saveWorld(); }
    }
    function handleEvent(ev) {
      storyEvent(ev);
      var st = state(), pv = Wd.playerVehicle(S);
      switch (ev.type) {
        case "enter": var v = S.vehicles.find(function (q) { return q.id === ev.car; }); if (v) { var kind = v.p.kind; msg((v.own ? "" : v.rental || v.rented ? "Kiralık · " : "") + v.model.brand + " " + v.model.model + (kind === "heli" ? " · W: kalk/ileri · Shift/Q yüksel · Boşluk/Z alçal" : kind === "plane" ? " · W'ye bas: " + Math.round(v.p.vRot * 3.6) + " km/s'de kendiliğinden kalkar · Shift/Q burun yukarı · Boşluk/Z aşağı" : kind === "boat" ? " · W gaz, A/D dümen" : "")); } break;
        case "exitBlocked": msg("⚠️ " + ev.reason); break;
        case "craftTheft": { var tv0 = S.vehicles.find(function (q) { return q.id === ev.car; }); crime().carjacks++; msg("🚨 " + (tv0 ? tv0.model.brand + " " + tv0.model.model : "Araç") + " çalındı! Polis haberdar olabilir"); api.save(); break; }
        case "roadblock": msg("🚧 İleride polis barikatı!"); break;
        case "copsOut": msg(S.player.mode === "foot" ? "👮 Polis araçtan indi — koş!" : "👮 Polis araçtan indi! Bas gaza ya da teslim ol"); break;
        case "policeHeli": msg("🚁 Polis helikopteri peşinde!"); break;
        case "takeoff": if (pv && ev.car === pv.id) msg("🛫 Kalkış!"); break;
        case "landed": if (pv && ev.car === pv.id) { msg("🛬 Yumuşak iniş"); st.reputation += 1; } break;
        case "wreck": if (pv && ev.car === pv.id) onWasted(pv, ev); break;
        case "exit": var vx = S.vehicles.find(function (q) { return q.id === ev.car; }); if (vx) { commitDamage(vx); if (vx.ownCraft) { syncFleet(vx); api.save(); } } break;
        case "speedcam": st.balance -= ev.fine; msg("📸 Hız kamerası: " + ev.speed + " km/s (sınır " + ev.limit + ") · ceza " + fmt(ev.fine)); toast("Hız cezası " + fmt(ev.fine) + " · " + ev.road, "warn"); api.save(); break;
        case "wanted": msg("🚨 Polis peşinde! " + "★".repeat(ev.stars)); break;
        case "carjack": { var cv = S.vehicles.find(function (q) { return q.id === ev.car; }); crime().carjacks++; msg("🚗 " + (ev.police ? "Polis aracını çaldın!" : "Aracı çaldın") + (cv ? ": " + cv.model.brand + " " + cv.model.model : "") + " · Hurdacıya götür (🔩 limanda)"); api.save(); break; }
        case "busted": if (pv && pv.stolen) { Wd.exitVehicle(W, S); Wd.removeVehicle(S, pv); toast("Çalıntı araca el konuldu", "warn"); } crime().busted++; st.reputation = Math.max(0, st.reputation - 2 * ev.stars); if (S.mission) failMission("Polis görevi yarıda kesti."); goToJail(ev.fine, Math.min(8, 2 + ev.stars * 2)); api.save(); break;
        case "wasted": onWasted(null, ev); break;
        case "playerHurt": { var hu = $("#wHurt"); if (hu) { hu.style.opacity = Math.min(0.75, 0.25 + ev.dmg / 40); setTimeout(function () { hu.style.opacity = 0; }, 180); } view.shake = Math.max(view.shake || 0, 0.25); break; }
        case "pickup": if (ev.kind === "para") { st.balance += ev.amount; msg("₺ +" + fmt(ev.amount)); } else msg(ev.kind === "can" ? "❤ +50 can" : "🛡 Zırh doldu"); api.save(); break;
        case "ko": if (Math.random() < 0.5) msg("💥 Yere serdin!"); break;
        case "copKo": msg("👮 Polisi yere serdin! Aranma arttı"); break;
        case "noAmmo": msg("Mermi bitti — silahçıdan al (Q ile yumruğa geç)"); break;
        case "gangKo": { var gg = W.gangs.find(function (g) { return g.id === ev.gang; }); if (!st.turf || !st.turf[ev.gang]) msg("🎯 " + gg.name + ": " + Math.min(10, ev.n) + " / 10 · bölge için"); break; }
        case "turfTaken": { var gt = W.gangs.find(function (g) { return g.id === ev.gang; }); st.turf = st.turf || {}; st.turf[ev.gang] = true; S.turf = st.turf; st.reputation += 10; view._map = null; bigText("BÖLGE SENİN", "#e8903a", 2.4); toast("🏴 " + gt.name + " bölgesi ele geçirildi · her gün +" + fmt(1500), "ok"); api.save(); break; }
        case "escaped": msg("Polisten kurtuldun"); st.reputation += 1; break;
        case "raceGo": msg("GO!"); break;
        case "checkpoint": msg("Kontrol noktası " + ev.k + " / " + ev.n); break;
        case "raceFinish": if (ui.race && ui.race.mp && mp) { mp.onRaceFinish(ev); ui.race = null; } else raceFinished(ev); break;
        case "raceAbort": msg("Yarıştan çekildin"); ui.race = null; break;
        case "missionStage": msg(ev.kind === "pickup" ? (S.mission && S.mission.kind === "cekici" ? "Araç bağlandı! Ağırlaştın, dikkatli sür" : S.mission && S.mission.kind === "kargo" ? "📦 Kargo yüklendi" : S.mission && S.mission.kind === "kurtarma" ? "🙌 Kazazede helikopterde! Helipada uç" : "Müşteri bindi") : "Varış"); break;
        case "missionDone": if (ev.kind === "kargo" || ev.kind === "kurtarma") craftMissionDone(ev); else missionFinished(ev); break;
        case "playerHit": msg("Dikkat! Araç çarptı"); break;
        case "ped": if (pv && ev.car === pv.id) msg("Yayaya çarptın!"); break;
      }
    }
    function bigText(text, color, sec) { var b = $("#wBig"); if (!b) return; b.textContent = text; b.style.color = color; b.hidden = false; b.classList.remove("show"); void b.offsetWidth; b.classList.add("show"); setTimeout(function () { b.hidden = true; }, (sec || 2.6) * 1000); }
    function placeById(id) { return W.places.find(function (p) { return p.id === id; }); }
    function onWasted(v, ev) {
      if (ui.wasted) return; ui.wasted = true; bigText(ev && ev.water ? "BATTIN" : "ÖLDÜN", "#e34f4f"); msg(v ? (ev.water ? "🌊 Araç battı!" : "💥 Kaza! Araç parçalandı") : "💀 Ağır yaralandın");
      setTimeout(function () {
        ui.wasted = false; var st = state(), pl = S.player, hs = placeById("hastane") || placeById("garaj");
        var cur = Wd.playerVehicle(S);
        if (v && v.ownCraft) { var wr = fleetRec(v.ownCraft); if (wr) { wr.damage = 100; wr.pos = null; } toast("Filondaki araç hurda oldu; marinada/havacılıkta onarabilirsin", "warn"); }
        if (v) { v.driven = false; v.ai = { type: "despawn" }; v.ghost = true; } else if (cur) { cur.driven = false; }
        pl.mode = "foot"; pl.vehicle = null;
        pl.x = hs.x + Math.cos(hs.out || 0) * 5; pl.z = hs.z + Math.sin(hs.out || 0) * 5; pl.yaw = hs.out || 0; pl.vx = pl.vz = 0; pl.hp = 100; pl.armor = 0;
        loseWeapons("Silahların kayboldu");
        var fee = 500; st.balance -= fee; S.wanted.stars = 0; S.wanted.heat = 0; S.wanted.coolT = 0; S.wanted.seen = false; S.wanted.searching = false; S.cops = [];
        S.vehicles.forEach(function (q) { if (q.police && q.ai && q.ai.type !== "patrol") q.ai = { type: "despawn" }; });
        toast("Hastanede kendine geldin · tedavi " + fmt(fee), "warn"); msg("🏥 " + hs.name + " · tedavi −" + fmt(fee)); view.camInit = false; view.footInit = false; api.save();
      }, 2600);
    }
    // ---------- Silahlar ----------
    var GUNS = { tabanca: { price: 1500, ammo: [24, 120], start: 24 }, pompali: { price: 3500, ammo: [12, 180], start: 12 }, makineli: { price: 6000, ammo: [90, 300], start: 90 } };
    var WORDER = ["yumruk", "sopa", "tabanca", "pompali", "makineli"];
    function ammo() { var st = state(); st.ammo = st.ammo || {}; S.player.ammo = st.ammo; return st.ammo; }
    function owned(w) { return w === "yumruk" || inv()[w] > 0; }
    function cycleWeapon() { var cur = WORDER.indexOf(S.player.weapon || "yumruk"); for (var k = 1; k <= WORDER.length; k++) { var w = WORDER[(cur + k) % WORDER.length]; if (owned(w)) { S.player.weapon = w; var WP = Wd.WEAPONS[w]; msg(WP.icon + " " + WP.name + (WP.gun ? " · " + (ammo()[w] || 0) + " mermi" : "")); return; } } }
    function loseWeapons(why) { var I = inv(), lost = ["sopa", "tabanca", "pompali", "makineli"].filter(function (w) { return I[w] > 0; }); lost.forEach(function (w) { I[w] = 0; }); var A = ammo(); Object.keys(A).forEach(function (k) { A[k] = 0; }); S.player.weapon = "yumruk"; if (lost.length) toast(why, "warn"); }
    function gunShopPanel() {
      var st = state(), disc = view.room && view.room.place && view.room.place.id === "silahci_2" ? 0.9 : 1, A = ammo(), h = '<h2>🔫 ' + esc(view.room.place.name) + '</h2><h3 class="group">Silahlar</h3><div class="wlist">';
      Object.keys(GUNS).forEach(function (w) { var G = GUNS[w], WP = Wd.WEAPONS[w], pr = Math.round(G.price * disc), have = inv()[w] > 0;
        h += '<div class="witem' + (have ? " hl" : "") + '"><div><b>' + WP.icon + ' ' + WP.name + (have ? ' · sende' : '') + '</b><span class="muted small">Hasar ' + WP.dmg + (WP.pellets > 1 ? '×' + WP.pellets : '') + ' · menzil ' + WP.range + ' m' + (WP.auto ? ' · basılı tut: seri' : '') + ' · ' + G.start + ' mermiyle</span></div>' + (have ? '' : '<button class="btn sm" data-wact="buy-gun" data-id="' + w + '"' + (st.balance < pr ? " disabled" : "") + '>' + fmt(pr) + '</button>') + '</div>'; });
      h += '</div><h3 class="group">Mühimmat<small>elinde: ' + Object.keys(GUNS).map(function (w) { return Wd.WEAPONS[w].icon + " " + (A[w] || 0); }).join(" · ") + '</small></h3><div class="wlist">';
      Object.keys(GUNS).forEach(function (w) { var G = GUNS[w], pr = Math.round(G.ammo[1] * disc), have = inv()[w] > 0;
        h += '<div class="witem"><div><b>' + Wd.WEAPONS[w].icon + ' ' + G.ammo[0] + ' mermi</b><span class="muted small">' + Wd.WEAPONS[w].name + (have ? '' : ' · önce silahı al') + '</span></div><button class="btn sm ghost" data-wact="buy-ammo" data-id="' + w + '"' + (!have || st.balance < pr ? " disabled" : "") + '>' + fmt(pr) + '</button></div>'; });
      h += '<div class="witem"><div><b>🦺 Çelik yelek</b><span class="muted small">Zırh 100</span></div><button class="btn sm ghost" data-wact="buy" data-id="yelek"' + (st.balance < 600 ? " disabled" : "") + '>' + fmt(600) + '</button></div></div><p class="muted small">Silahı <b>Q</b> ile seç. Sol tık / J (telefonda 🔫) ateş; makineli basılı tutunca seri atar. Yakalanır ya da ölürsen silahlarını kaybedersin.</p>';
      ui.panelKind = null; setPanel(h);
    }
    var HAIRC = ["#1b1612", "#5a3a1d", "#8a5a2a", "#d9b26a", "#e8e4d8", "#c8102e", "#1d4ed8", "#2bb5a0"], HAIRS = ["short", "long", "bun", "pony", "curly", "bald"], HAIRL = { short: "Kısa", long: "Uzun", bun: "Topuz", pony: "At kuyruğu", curly: "Kıvırcık", bald: "Kazıtılmış" };
    function barberPanel() {
      var st = state(), o = st.outfit || {}, beard = (o.face || 0) % 5 === 4;
      setPanel('<h2>💈 ' + esc(view.room.place.name) + '</h2><h3 class="group">Saç modeli<small>₺120</small></h3><div class="swatches">' + HAIRS.map(function (h) { return '<button class="btn sm ghost' + (o.style === h ? " on" : "") + '" data-wact="hair" data-id="' + h + '">' + HAIRL[h] + '</button>'; }).join("") + '</div>' +
        '<h3 class="group">Saç rengi<small>₺80</small></h3><div class="swatches">' + HAIRC.map(function (c) { return '<button class="sw' + (o.hair === c ? " on" : "") + '" style="background:' + c + '" data-wact="haircol" data-id="' + c + '"></button>'; }).join("") + '</div>' +
        '<h3 class="group">Sakal<small>₺60</small></h3><div class="row"><button class="btn sm ' + (beard ? "ghost" : "") + '" data-wact="beard" data-id="1"' + (beard ? " disabled" : "") + '>Sakal bırak</button><button class="btn sm ' + (beard ? "" : "ghost") + '" data-wact="beard" data-id="0"' + (!beard ? " disabled" : "") + '>Tıraş ol</button></div><p class="muted small">Değişiklik hemen aynada ve karakterinde görünür.</p>');
    }
    function applyLook(change, price) { var st = state(); if (st.balance < price) return toast("Paran yetmiyor", "warn"); st.balance -= price; st.outfit = Object.assign({}, st.outfit || {}, change); view.setOutfit(st.outfit); api.save(); barberPanel(); toast("Yeni görünüm · " + fmt(price), "ok"); }
    // ---------- Hikâye: Rıza Baba ----------
    var STORY = [
      { id: "borc", title: "Borç Tahsili", reward: 2500, intro: "“Selim bana borçlu, sanayide takılıyor. Git, aklını başına getir; cebindekini bana getir.”", steps: [{ t: "go", at: "selim", label: "Sanayi'de Borçlu Selim'i bul", spawn: "selim" }, { t: "ko", label: "Selim'i yere ser (karşılık verecek)" }, { t: "pickup", label: "Düşen parayı al" }, { t: "go", at: "riza", label: "Rıza Baba'ya dön" }] },
      { id: "plaka", title: "Sıcak Plaka", reward: 4000, intro: "“Limanda kırmızı bir spor araba var. Al onu, Hurdacı'ya götür. Dikkat et, kartallar oralarda.”", steps: [{ t: "go", at: "car", label: "Limandaki kırmızı spor arabayı bul", spawn: "car" }, { t: "enter", label: "Kırmızı arabaya bin", heat: 9 }, { t: "deliver", at: "hurdaci", label: "Arabayı Hurdacı'ya götür" }] },
      { id: "kacis", title: "Kaçış", reward: 5000, intro: "“Yeğenim karakoldan çıktı, ama polis onu takip ediyor. Arabayla karakolun önüne git, onu al, polisleri ek ve buraya getir.”", steps: [{ t: "go", at: "karakol", label: "Arabayla Merkez Karakolu'nun önüne git", vehicle: true, heat: 17 }, { t: "lose", label: "Polisleri ek (yıldızları sıfırla)" }, { t: "go", at: "riza", label: "Yeğeni Rıza Baba'ya bırak" }] },
      { id: "liman", title: "Liman Savaşı", reward: 8000, intro: "“Liman Kartalları mallarımıza el koydu. Git, 6 tanesini yere ser. Silahçıdan bir şeyler al, lazım olur.”", steps: [{ t: "go", at: "liman", label: "Liman'a git" }, { t: "gangko", gang: "kartal", n: 6, label: "Liman Kartalları'ndan 6 kişiyi yere ser" }, { t: "go", at: "riza", label: "Rıza Baba'ya dön" }] },
      { id: "vurgun", title: "Büyük Vurgun", reward: 15000, intro: "“Son iş: Vault Bankası. Kasayı boşalt, polisi ek, buraya gel. Sonra emekli oluruz.”", steps: [{ t: "rob", label: "Vault Bankası'nın kasasını soy (içeride R'ye basılı tut)" }, { t: "lose", label: "Polisleri ek" }, { t: "go", at: "riza", label: "Rıza Baba'ya dön" }] }
    ];
    function story() { var st = state(); st.story = st.story || { done: 0 }; return st.story; }
    function storyPoint(at) { if (at === "riza" || at === "karakol" || at === "hurdaci") { var pl = placeById(at); return pl && { x: pl.x, z: pl.z }; } var q = W.storyPts[at]; return q && { x: q.x, z: q.z }; }
    function storyClean() { var A = ui.story; if (!A) return; if (A.ped) { S.peds = S.peds.filter(function (p) { return p.id !== A.ped; }); } if (A.car) { var c = S.vehicles.find(function (v) { return v.id === A.car; }); if (c && c !== Wd.playerVehicle(S)) Wd.removeVehicle(S, c); } }
    function storyStep() {
      var A = ui.story, M = STORY[A.i], st0 = M.steps[A.step]; if (!st0) return storyDone();
      A.kills = 0;
      if (st0.spawn === "selim") { var q = storyPoint("selim"), p = Wd.spawnStoryPed(S, q.x + 7, q.z + 5, { hp: 140, brave: true, look: 5, name: "Selim" }); A.ped = p.id; }
      if (st0.spawn === "car") { var q2 = storyPoint("car"), sm = D.cars.find(function (m) { return /coupe|sport|roadster|super/.test(m.body) && m.rarity <= 3 && !m.restorationOf; }), mdl = sm ? { model: sm, params: paramsFor(null, sm) } : (pool || []).slice().sort(function (a, b) { return (b.params.pw || 0) - (a.params.pw || 0); })[0]; if (mdl) { var cv = Wd.addVehicle(S, mdl.params, q2.x + 8, q2.z + 8, 0.6, { model: mdl.model, enterable: true, driven: false, storyCar: true, paint: "#c8102e" }); A.car = cv.id; } }
      msg("🎩 " + st0.label); updateHud(true);
    }
    function storyNext(extra) { var A = ui.story, st0 = STORY[A.i].steps[A.step]; if (st0.heat) Wd.addHeat(S, st0.heat, S.player.x, S.player.z); A.step++; storyStep(); }
    function storyStart(i) { if (ui.story || S.mission || S.race) return; ui.story = { i: i, step: 0 }; var M = STORY[i]; closePanel(); toast("🎩 " + M.title + " başladı", "ok"); storyStep(); }
    function storyDone() { var A = ui.story, M = STORY[A.i], st = state(); storyClean(); ui.story = null; st.balance += M.reward; st.stats.moneyEarned += M.reward; st.reputation += 5; story().done = Math.max(story().done, A.i + 1); api.save();
      setPanel('<h2>✅ ' + esc(M.title) + '</h2><p class="reward">+' + fmt(M.reward) + ' · +5 itibar</p><p>' + (A.i + 1 < STORY.length ? "Rıza Baba: “İyi iş. Yeni bir işim olunca kahveye uğra.”" : "Rıza Baba: “Hepsini hallettin. Bu şehir artık senin.” 🎉 Hikâye tamamlandı!") + '</p>'); }
    function storyFail(why) { if (!ui.story) return; var M = STORY[ui.story.i]; storyClean(); ui.story = null; toast("🎩 " + M.title + " başarısız: " + why + " · Rıza Baba'dan tekrar al", "warn"); }
    function storyTick() {
      var A = ui.story; if (!A) return; var st0 = STORY[A.i].steps[A.step]; if (!st0) return; var pv = Wd.playerVehicle(S), px = pv ? pv.x : S.player.x, pz = pv ? pv.z : S.player.z;
      if (st0.t === "go") { var q = storyPoint(st0.at); if (q && Math.hypot(q.x - px, q.z - pz) < (st0.at === "liman" ? 60 : 10) && (!st0.vehicle || pv)) storyNext(); }
      else if (st0.t === "deliver") { var q3 = storyPoint(st0.at); if (pv && pv.id === A.car && Math.hypot(q3.x - px, q3.z - pz) < 12) { Wd.exitVehicle(W, S); var cv = S.vehicles.find(function (v) { return v.id === A.car; }); if (cv) Wd.removeVehicle(S, cv); A.car = null; storyNext(); } }
      else if (st0.t === "enter") { if (pv && pv.id === A.car) storyNext(); }
      else if (st0.t === "lose") { if (S.wanted.stars === 0 && !A.loseWait) A.loseWait = true; if (A.loseWait && S.wanted.stars === 0) { A.loseWait = false; storyNext(); } }
      if (st0.t === "ko" && A.ped) { var tp = S.peds.find(function (p) { return p.id === A.ped; }); if (!tp) storyFail("hedef kayboldu"); }
    }
    function storyEvent(ev) {
      var A = ui.story; if (!A) return; var st0 = STORY[A.i].steps[A.step]; if (!st0) return;
      if (ev.type === "ko" && st0.t === "ko" && ev.ped === A.ped) { msg("💥 Selim yerde! Parayı al"); storyNext(); }
      else if (ev.type === "pickup" && ev.kind === "para" && st0.t === "pickup") storyNext();
      else if (ev.type === "gangKo" && st0.t === "gangko" && ev.gang === st0.gang) { A.kills = (A.kills || 0) + 1; msg("🎯 " + A.kills + " / " + st0.n); if (A.kills >= st0.n) storyNext(); }
      else if (ev.type === "robbery" && st0.t === "rob" && ev.place && /banka/.test(ev.interior || "")) storyNext();
      else if (ev.type === "busted") storyFail("yakalandın");
      else if (ev.type === "wasted") storyFail("öldün");
    }
    function storyTarget() {
      var A = ui.story; if (!A) return null; var st0 = STORY[A.i].steps[A.step]; if (!st0) return null;
      if (st0.t === "ko" || (st0.t === "go" && st0.spawn === "selim" && A.ped)) { var p = S.peds.find(function (q) { return q.id === A.ped; }); if (p) return { x: p.x, z: p.z, color: "#ff3d6e" }; }
      if (st0.t === "enter" || (st0.spawn === "car" && A.car)) { var c = S.vehicles.find(function (v) { return v.id === A.car; }); if (c) return { x: c.x, z: c.z, color: "#ff3d6e" }; }
      if (st0.t === "pickup" && S.drops.length) { var d = S.drops[S.drops.length - 1]; return { x: d.x, z: d.z, color: "#2fbf71" }; }
      if (st0.t === "rob") { var bk = W.places.find(function (q) { return q.interior === "banka"; }); return bk && { x: bk.x, z: bk.z, color: "#c9a66b" }; }
      if (st0.at) { var q = storyPoint(st0.at); return q && { x: q.x, z: q.z, color: "#ffc43c" }; }
      return null;
    }
    function storyPanel() {
      var sd = story().done, h = '<div class="wlist">';
      STORY.forEach(function (M, i) { var stt = i < sd ? "✅ tamam" : i === sd ? "sıradaki" : "🔒"; h += '<div class="witem' + (i === sd ? " hl" : "") + '"><div><b>' + (i + 1) + '. ' + esc(M.title) + '</b><span class="muted small">' + stt + ' · ödül ' + fmt(M.reward) + '</span></div>' + (i === sd && !ui.story ? '<button class="btn sm" data-wact="story" data-id="' + i + '">Başla</button>' : '') + '</div>'; });
      h += '</div>'; if (sd < STORY.length && !ui.story) h += '<p>' + esc(STORY[sd].intro) + '</p>';
      if (ui.story) h += '<div class="row"><button class="btn ghost danger" data-wact="story-quit">Görevi bırak</button></div>';
      if (sd >= STORY.length) h += '<p>Rıza Baba: “Emekliyim artık, sen işleri yürüt.” 🎉</p>';
      return h;
    }
    // ---------- Nezarethane ----------
    function goToJail(bail, hours) {
      var st = state(); st.jail = { bail: Math.round(bail), hours: hours }; bigText("YAKALANDIN", "#4f8cff", 2);
      setTimeout(function () {
        var pv = Wd.playerVehicle(S); if (pv) { pv.speed = 0; pv.vx = pv.vz = 0; if (!Wd.exitVehicle(W, S)) { S.player.mode = "foot"; S.player.vehicle = null; pv.driven = false; } }
        loseWeapons("Silahlarına el konuldu");
        S.cops = []; S.vehicles.forEach(function (v) { v.copsOut = false; });
        enterJail();
      }, 1800);
    }
    function enterJail() {
      var st = state(), kp = placeById("karakol"); if (!st.jail || !kp) return;
      if (view.room) view.exitRoom();
      S.player.mode = "foot"; S.player.vehicle = null; S.player.x = kp.x + Math.cos(kp.out) * 0.9; S.player.z = kp.z + Math.sin(kp.out) * 0.9;
      kp.jailed = true; enterRoom(kp); kp.jailed = false;
      msg("🔒 Nezarethanedesin · kefalet " + fmt(st.jail.bail) + " ya da " + st.jail.hours + " saat yat"); api.save();
    }
    function releaseJail(text) { var st = state(); st.jail = null; if (view.room && view.room.openCell) view.room.openCell(false); msg("🔓 " + text + " · çıkış ön kapıda"); toast(text, "ok"); api.afterAction(); api.save(); }
    function jailPanel(kind) {
      var st = state(), J = st.jail; if (!J) return;
      if (kind === "kefalet") setPanel('<h2>⚖️ Kefalet</h2><p>Kefalet: <b>' + fmt(J.bail) + '</b> · bakiyen ' + fmt(st.balance) + '</p><div class="row"><button class="btn" data-wact="bail"' + (st.balance < J.bail ? " disabled" : "") + '>Öde ve çık</button></div><p class="muted small">' + (st.balance < J.bail ? "Paran yetmiyor — ranzaya yatıp cezanı çekebilirsin." : "Bankadaki paran sayılmaz; nakitten ödenir.") + '</p>');
      else setPanel('<h2>🛏️ Cezanı çek</h2><p><b>' + J.hours + ' saat</b> hücrede kalırsın' + (E.hoursLeft(st) < J.hours ? ' (bugünün kalanı yetmiyor: sabah çıkarsın)' : '') + '. Para ödemezsin.</p><div class="row"><button class="btn" data-wact="serve">Yat ve bekle</button></div>');
    }
    function hospitalPanel() { var st = state(), hp = S.player.hp; return '<div class="wlist"><div class="witem"><div><b>❤ Tedavi</b><span class="muted small">Canın: ' + Math.round(hp) + ' / 100</span></div><button class="btn sm" data-wact="heal"' + (hp >= 100 || st.balance < 200 ? " disabled" : "") + '>' + fmt(200) + '</button></div></div>'; }
    function updateHud(force) {
      var st = state(), pv = Wd.playerVehicle(S), pl = S.player;
      $("#wMoney").textContent = fmt(st.balance); $("#wMoney").classList.toggle("neg", st.balance < 0);
      $("#wClock").textContent = clockText(); $("#wDay").textContent = "Gün " + (st.day || 1) + " · " + E.hoursLeft(st) + " sa kaldı";
      var px = pv ? pv.x : pl.x, pz = pv ? pv.z : pl.z, area = Wd.areaAt(W, px, pz), ne = Wd.nearestEdge(W, px, pz, 30);
      $("#wArea").textContent = view.room ? "İçeride · " + view.room.place.name : (ne && ne.d < ne.edge.w / 2 + 6 ? ne.edge.name + " · " : "") + area.name;
      if (ui.mini) ui.mini.style.visibility = view.room ? "hidden" : "";
      var stars = S.wanted.stars, se = $("#wStars"); se.innerHTML = stars ? '<span class="on">' + "★".repeat(stars) + '</span><span>' + "★".repeat(5 - stars) + '</span>' : ""; se.classList.toggle("flash", stars > 0 && !!S.wanted.searching); se.title = S.wanted.searching ? "Polis seni arıyor — gözden uzak kal" : "";
      var hpEl = $("#wHp"); if (hpEl) { hpEl.style.width = Math.max(0, S.player.hp) + "%"; $("#wAr").style.width = (S.player.armor || 0) + "%"; $("#wAr").parentNode.style.display = S.player.armor > 0 ? "" : "none"; var WPc = Wd.WEAPONS[S.player.weapon] || Wd.WEAPONS.yumruk; $("#wWeapon").textContent = WPc.icon + (WPc.gun ? " " + ((S.player.ammo || {})[S.player.weapon] || 0) : ""); var atkB = document.querySelector('.wtouch [data-touch="attack"]'); if (atkB) atkB.textContent = WPc.gun ? "🔫" : "👊"; hpEl.parentNode.classList.toggle("low", S.player.hp < 30); }
      $("#wSpeed").hidden = !pv; if (!pv && ui.tmode && ui.tmode !== "car") { ui.tmode = "car"; var nb1 = document.querySelector('.wtouch [data-touch="nitro"]'), hb1 = document.querySelector('.wtouch [data-touch="hb"]'); if (nb1) { nb1.textContent = "N"; nb1.classList.remove("airbtn"); } if (hb1) { hb1.textContent = "El f."; hb1.style.visibility = ""; hb1.classList.remove("airbtn"); } } $("#wX").hidden = !!pv || view.footCam > 0;
      if (view.camChanged) { msg("🎥 " + view.camChanged); view.camChanged = null; }
      if (pv) {
        var air0 = pv.p.kind === "heli" || pv.p.kind === "plane";
        var tmode = air0 ? "air" : pv.p.kind === "boat" ? "boat" : "car";
        if (ui.tmode !== tmode) { ui.tmode = tmode; var nb = document.querySelector('.wtouch [data-touch="nitro"]'), hb0 = document.querySelector('.wtouch [data-touch="hb"]'); if (nb) nb.textContent = tmode === "air" ? "▲ Yüksel" : "N"; if (hb0) { hb0.textContent = tmode === "air" ? "▼ Alçal" : "El f."; hb0.style.visibility = tmode === "boat" ? "hidden" : ""; } if (nb) nb.classList.toggle("airbtn", tmode === "air"); if (hb0) hb0.classList.toggle("airbtn", tmode === "air"); }
        var onGround0 = air0 && (pv.y || 0) <= Wd.groundAt(W, pv.x, pv.z) + 0.3;
        $("#wKmh").textContent = Math.round(Math.abs(pv.speed) * 3.6); $("#wGear").textContent = pv.p.kind === "plane" && onGround0 ? "km/s · kalkış " + Math.round(pv.p.vRot * 3.6) + " km/s" : pv.p.kind === "heli" && onGround0 && !pv.liftReady ? "km/s · rotor ısınıyor…" : air0 ? "km/s · ↑ " + Math.round(Math.max(0, (pv.y || 0) - Wd.groundAt(W, pv.x, pv.z))) + " m" : pv.p.kind === "boat" ? "km/s · deniz" : "km/s · " + (pv.gear < 0 ? "R" : pv.gear) + ". vites";
        $("#wNitro").style.width = (pv.nitro / Math.max(0.1, pv.p.nitroMax) * 100) + "%";
        var dm = pv.damage || 0, hd = $("#wDmg"); hd.style.width = dm + "%"; hd.style.background = dm > 70 ? "#e34f4f" : dm > 35 ? "#e8c15a" : "#2fbf71"; $("#wDmgPct").textContent = Math.round(dm) + "%";
      }
      // istem
      var pr = "", place = view.room ? null : Wd.nearestPlace(W, px, pz, pv ? 5 : 0.5);
      if (view.room) { var rpnt = view.room.nearestPoint(); if (rpnt) { if (rpnt.kind !== "till") pr = "<kbd>E</kbd> " + esc(rpnt.label.replace(/^E · /, "")); if (rpnt.rob) pr += (pr ? " &nbsp; " : "") + "<kbd>R</kbd> " + esc(rpnt.rob.label) + " (basılı tut)"; } }
      else if (!pv) { var cj = !Wd.nearestEnterable(S, pl.x, pl.z, 3.5) && Wd.nearestCarjack(S, pl.x, pl.z); if (cj) pr = "<kbd>F</kbd> Aracı çal · " + esc(cj.model.brand + " " + cj.model.model); }
      if (view.room) {}
      else if (!pv) { var car = Wd.nearestEnterable(S, pl.x, pl.z, 3.5); if (car) pr = "<kbd>F</kbd> " + (car.own ? "Bin" : car.rental ? "Kiralığa bin" : "Bin") + " · " + esc(car.model.brand + " " + car.model.model); }
      else if ((pv.p.kind === "heli" || pv.p.kind === "plane") && (pv.y || 0) > Wd.groundAt(W, pv.x, pv.z) + 1) pr = pv.p.kind === "heli" ? "<kbd>Shift</kbd>/<kbd>Q</kbd> yüksel · <kbd>Boşluk</kbd>/<kbd>Z</kbd> alçal" : "<kbd>Shift</kbd>/<kbd>Q</kbd> burun yukarı · <kbd>Boşluk</kbd>/<kbd>Z</kbd> aşağı";
      else if (Math.abs(pv.speed) < 4) pr = "<kbd>F</kbd> İn";
      if (place && !S.race) pr = (pr ? pr + " &nbsp; " : "") + "<kbd>E</kbd> " + esc(place.name);
      var pe = $("#wPrompt"); if (pe.innerHTML !== pr) pe.innerHTML = pr; pe.classList.toggle("show", !!pr);
      // görev / yarış paneli
      var task = "", tgt = null;
      var mh = mp ? mp.hud() : null, rch = $("#wRoom");
      if (rch) { rch.hidden = !mh; if (mh) { var rt = "👥 " + mh.code + " · " + mh.n + " oyuncu"; if (rch.textContent !== rt) rch.textContent = rt; } }
      if (ui.rob && ui.rob.t > 0) { var rq = ui.rob; task = '<b>' + esc(rq.label) + '</b><span>' + (rq.t >= rq.need ? "Tamam!" : "Kasiyer parayı dolduruyor… bırakma!") + '</span><i class="robbar"><b style="width:' + Math.min(100, rq.t / rq.need * 100) + '%"></b></i>'; }
      else if (S.race) {
        var rp = Wd.racePosition(S), R2 = S.race, cp = R2.cps[R2.cpNext];
        if (R2.mp && mh && mh.race) { var mi = mh.race.findIndex(function (r) { return r.me; }); rp = Object.assign({}, rp, { pos: mi + 1, n: mh.race.length }); }
        task = rp.countdown > 0 ? '<b class="big">' + Math.ceil(rp.countdown) + '</b><span>' + esc(R2.def.name) + '</span>' : '<b>' + rp.pos + ' / ' + rp.n + '</b><span>' + esc(R2.def.name) + (R2.def.laps > 1 ? ' · tur ' + rp.lap + '/' + rp.laps : '') + ' · nokta ' + rp.cp + '/' + rp.cps + '</span><span class="t">' + E.fmtTime(rp.t) + '</span>';
        if (cp) { var cpn = R2.cps[R2.cpNext + 1]; tgt = { x: cp.x, z: cp.z, y: cp.y, h: R2.rings ? Math.atan2(cp.z - (R2.cps[R2.cpNext - 1] || { z: pv ? pv.z : cp.z }).z, cp.x - (R2.cps[R2.cpNext - 1] || { x: pv ? pv.x : cp.x }).x) : undefined, ring: R2.rings ? R2.def.ringR : 0, color: cp === R2.cps[R2.cps.length - 1] ? "#2fbf71" : "#ff3d6e" }; }
      } else if (ui.story) {
        var SM = STORY[ui.story.i], sst = SM.steps[ui.story.step];
        if (sst) { task = '<b>🎩 ' + esc(SM.title) + '</b><span>' + esc(sst.label) + (sst.t === "gangko" ? " · " + (ui.story.kills || 0) + "/" + sst.n : "") + '</span>'; tgt = storyTarget(); }
      } else if (S.mission) {
        var M = S.mission, stg = M.stages[M.stage], ses = M.session, left = M.targetTime - M.t;
        task = '<b>' + esc(ses ? ses.job.title : M.kind === "kargo" ? "Deniz kargosu" : M.kind === "kurtarma" ? "Deniz kurtarma" : "Görev") + '</b><span>' + esc(stg.label) + (M.stopT > 0 ? " · bekle " + Math.round(M.stopT / 1.2 * 100) + "%" : "") + '</span><span class="t' + (left < 0 ? " late" : "") + '">' + (left >= 0 ? "kalan " : "gecikme ") + E.fmtTime(Math.abs(left)) + '</span>';
        tgt = { x: stg.x, z: stg.z, color: stg.kind === "drop" ? "#2fbf71" : "#ffc43c" };
      } else if (ui.waypoint) tgt = { x: ui.waypoint.x, z: ui.waypoint.z, color: "#b46cff" };
      var te = $("#wTask"); te.hidden = !task; if (task && te.innerHTML !== task) te.innerHTML = task;
      view.setTarget(tgt, tgt && tgt.color);
      if (tgt && (ui.routeT === undefined || ui.routeT-- <= 0 || force)) { ui.routeT = 40; ui.route = Wd.route(W, px, pz, tgt.x, tgt.z).pts; }
      if (!tgt) ui.route = null;
      if (ui.waypoint && Math.hypot(ui.waypoint.x - px, ui.waypoint.z - pz) < 15) { ui.waypoint = null; msg("Hedefe vardın"); }
      if (ui.mini) view.drawMinimap(ui.mini, ui.route, tgt);
    }
    function msg(t) { var el = $("#wMsg"); if (!el) return; el.textContent = t; el.classList.add("show"); msgT = 2.4; }
    function toast(t, k) { api.toast(t, k); }

    // ---------- Mekân etkileşimi ----------
    function panelOpen() { var p = $("#wPanel"); return (p && !p.hidden) || ($("#wPause") && !$("#wPause").hidden); }
    function releaseKeys() { if (view) { Object.keys(view.keys).forEach(function (k) { view.keys[k] = false; }); Object.keys(view.pressed).forEach(function (k) { view.pressed[k] = false; }); } }
    function setPanel(html) { releaseKeys(); ui.panelKind = null; var p = $("#wPanel"); p.innerHTML = html + '<div class="row"><button class="btn ghost" data-wact="close">Kapat (Esc)</button></div>'; p.hidden = false; view.paused = true; if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock(); }
    function closePanel() { releaseKeys(); if (ui.outfit && view.room) { ui.outfit = null; view.room.showcase = false; view.room.setPlayerLook(view.playerLook()); } if (view.room) view.room.frozen = false; var wp = $("#wPanel"); if (wp) wp.classList.remove("side"); if (mp) mp.closed(); ui.panelKind = null; $("#wPanel").hidden = true; $("#wPause").hidden = true; panelPlace = null; view.paused = false; view.last = performance.now(); }
    function interact() {
      ui.interactN = (ui.interactN || 0) + 1;
      var pv = Wd.playerVehicle(S), px = pv ? pv.x : S.player.x, pz = pv ? pv.z : S.player.z, place = Wd.nearestPlace(W, px, pz, pv ? 5 : 0.5);
      if (!place || S.race) return;
      if (pv && Math.abs(pv.speed) > 3) { msg("Önce dur"); return; }
      if (place.type === "interior") { if (pv) { msg("Önce araçtan in (F)"); return; } enterRoom(place); return; }
      if (place.type === "career" && place.interior && !pv) { enterRoom(place); return; } // yaya: iş yerine gir; araçla: hızlı pano
      if (place.type === "home") { if (pv) { msg("Önce araçtan in (F)"); return; } if (ownsHome(place.id)) { enterRoom(place); return; } }
      openPlace(place);
    }
    function openPlace(place) {
      panelPlace = place; var st = state(), h = '<h2>' + (place.icon || "") + ' ' + esc(place.name) + '</h2><p class="muted small">' + esc(place.desc || "") + '</p>';
      if (place.type === "garaj") h += garagePanel();
      else if (place.type === "kiralama") h += rentalPanel();
      else if (place.type === "race") h += racePanel(W.races.find(function (r) { return r.id === place.race; }));
      else if (place.type === "career") h += careerPanel(place);
      else if (place.type === "craft") h += craftPanel(place);
      else if (place.type === "home") h += homePanel(place);
      else if (place.type === "hospital") h += hospitalPanel();
      else if (place.type === "story") h += storyPanel();
      if (place.type === "chop") h += chopPanel();
      if (place.id === "boya" && S.wanted.stars > 0) { var pvs = Wd.playerVehicle(S); h += pvs ? '<div class="witem hl"><div><b>🎨 Hızlı boya · izini kaybettir</b><span class="muted small">Aracı başka renge boyarlar, polis seni tanımaz. ' + S.wanted.stars + ' yıldız</span></div><button class="btn sm" data-wact="spray"' + (state().balance < 500 * S.wanted.stars ? " disabled" : "") + '>' + fmt(500 * S.wanted.stars) + '</button></div>' : '<p class="small bad">Aranıyorsun: izini kaybettirmek için bir araçla gel.</p>'; }
      if (place.id === "tuning" || place.id === "boya") h += '<div class="row"><button class="btn" data-wact="customs">🎨 Modifiye atölyesine gir</button></div><p class="muted small">Görünüş ve performans: boya, jant, body kit, neon, cam filmi, yükseklik, motor parçaları.</p>';
      if (place.screen) h += '<div class="row"><button class="btn ghost" data-wact="screen" data-screen="' + place.screen + '">' + ({ pazar: "Pazar ve müzayede", koleksiyon: "Koleksiyon", modifiye: "Modifiye merkezi", etkinlik: "Pist etkinlikleri" }[place.screen] || "Aç") + ' →</button></div>';
      setPanel(h);
    }
    function garagePanel() {
      var st = state(), own = ownVehicle(), pv = Wd.playerVehicle(S);
      var h = '<h3 class="group">Araçların<small>' + st.cars.length + ' araç · birini dışarı çıkar</small></h3><div class="wlist">';
      st.cars.forEach(function (c) {
        var m = E.model(c), out = own && own.vin === c.vin;
        h += '<div class="witem"><div><b>' + esc(m.brand + " " + m.model) + '</b><span class="muted small">' + m.year + ' · durum ' + Math.round(E.avgCondition(c)) + (c.isRestorationProject ? ' · proje' : '') + '</span></div>' +
          (c.isRestorationProject ? '<span class="muted small">sürülemez</span>' : out ? '<span class="badge own">dışarıda</span>' : '<button class="btn sm" data-wact="spawn" data-vin="' + c.vin + '">Çıkar</button>') + '</div>';
      });
      if (!st.cars.length) h += '<p class="muted">Garajın boş. Galeriden (🏷️) araç alabilir ya da kiralama ofisinden (🔑) araç kiralayabilirsin.</p>';
      h += '</div><div class="row"><button class="btn ghost" data-wact="customs">🎨 Modifiye atölyesi</button><button class="btn" data-wact="day">' + ((st.day || 1) >= E.DAYS_PER_WEEK ? "Haftayı bitir" : "Günü bitir") + ' · uyu</button><button class="btn ghost" data-wact="screen" data-screen="garaj">Garaj ekranı →</button></div>';
      return h;
    }
    function rentalPanel() {
      var h = '<div class="wlist">';
      RENT.forEach(function (r) {
        var m = rentModel(r); if (!m) return;
        h += '<div class="witem"><div><b>' + r.name + ' · ' + esc(m.brand + " " + m.model) + '</b><span class="muted small">gün sonuna kadar · ' + Math.round(paramsFor(null, m).topSpeed * 3.6) + ' km/s</span></div><button class="btn sm" data-wact="rent" data-id="' + r.id + '"' + (state().balance < r.price ? " disabled" : "") + '>Kirala · ' + fmt(r.price) + '</button></div>';
      });
      return h + '</div>';
    }
    function rentModel(r) { var st = state(), list = D.cars.filter(function (m) { return !m.restorationOf && r.pick(m); }); return list.length ? list[(st.week * 7 + (st.day || 1)) % list.length] : null; }
    function racePanel(def) {
      var st = state(), rec = (st.streetRaces || {})[def.id], pv = Wd.playerVehicle(S);
      var h = '<dl class="stats"><div><dt>giriş</dt><dd>' + fmt(def.fee) + '</dd></div><div><dt>birincilik</dt><dd>' + fmt(def.prize) + '</dd></div><div><dt>rakip</dt><dd>' + def.opponents + '</dd></div><div><dt>mesafe</dt><dd>' + (def.path.len * def.laps / 1000).toFixed(1) + ' km</dd></div></dl>';
      h += '<p class="small">' + esc(def.desc) + (rec ? ' · rekorun <b>' + (rec.best != null ? E.fmtTime(rec.best) : "—") + '</b> · ' + rec.wins + ' zafer / ' + rec.runs : '') + '</p>';
      if (!pv) h += '<p class="small bad">Yarışa katılmak için bir araçla gel.</p>';
      else if (S.mission) h += '<p class="small bad">Önce açık görevini bitir.</p>';
      else if (def.craft && pv.p.kind !== def.craft) h += '<p class="small bad">' + (def.craft === "boat" ? "Bu yarış tekne ya da jetski ile koşulur." : def.craft === "heli" ? "Bu yarış helikopterle uçulur." : "Bu yarış uçakla uçulur.") + ' ⚓/🛩️ yerlerinden kirala ya da satın al.</p>';
      else if (!def.craft && pv.p.kind && pv.p.kind !== "car") h += '<p class="small bad">Bu yarış araba ile koşulur.</p>';
      else if (def.rings) h += '<p class="small">Madalya süreleri: 🥇 ' + E.fmtTime(def.medals[0]) + ' · 🥈 ' + E.fmtTime(def.medals[1]) + ' · 🥉 ' + E.fmtTime(def.medals[2]) + '</p><div class="row"><button class="btn" data-wact="race" data-id="' + def.id + '"' + (st.balance < def.fee ? " disabled" : "") + '>Başla · ' + fmt(def.fee) + '</button></div>';
      else { var cls = pv.p.cls || RACE.classOf(pv.p.pw || 0); h += '<p class="small">Aracın: <b>' + esc(pv.model.brand + " " + pv.model.model) + '</b>' + (cls ? ' · ' + cls.id + ' sınıfı rakipler' : '') + '</p><div class="row"><button class="btn" data-wact="race" data-id="' + def.id + '"' + (st.balance < def.fee ? " disabled" : "") + '>Yarışa gir · ' + fmt(def.fee) + '</button></div>'; }
      return h;
    }
    function careerPanel(place) {
      var st = state(), def = E.careerById[place.career], board = E.jobBoard(st).filter(function (j) { return j.career === place.career; }), lvl = E.careerLevel(st, place.career);
      var h = '<p class="small">' + esc(def.name) + ' · ' + (lvl ? E.LEVEL_NAMES[lvl - 1] + ' · seviye ' + lvl : 'henüz başlamadın') + ' · bugün ' + E.hoursLeft(st) + ' saat kaldı</p>';
      if (place.career === "tamir") h += repairOffer();
      h += board.length ? '<div class="grid wjobs">' + board.map(api.jobCard).join("") + '</div>' : '<p class="muted">Bugün bu meslekte iş kalmadı. Yarın yeni işler gelir.</p>';
      if (S.mission) h = '<p class="small bad">Açık görevin var: ' + esc(S.mission.session ? S.mission.session.job.title : "") + '</p>' + h;
      return h;
    }
    function craftPanel(place) {
      var st = state(), C = Wd.Craft, h = '<h3 class="group">Kirala ya da satın al</h3><div class="wlist">';
      place.fleet.forEach(function (id) { var t = C.TYPES[id], owned = fleet().filter(function (f) { return f.type === id; }).length;
        h += '<div class="witem"><div><b>' + t.icon + ' ' + esc(t.brand + " " + t.model) + (owned ? ' <span class="good small">· sende ' + owned + '</span>' : '') + '</b><span class="muted small">' + esc(t.desc) + ' · azami ' + Math.round(t.topSpeed * 3.6) + ' km/s</span></div>' +
          '<div class="row tight"><button class="btn sm ghost" data-wact="rent-craft" data-id="' + id + '"' + (st.balance < t.rent ? " disabled" : "") + '>Kirala ' + fmt(t.rent) + '</button><button class="btn sm" data-wact="buy-craft" data-id="' + id + '"' + (st.balance < t.value ? " disabled" : "") + '>Satın al ' + fmt(t.value) + '</button></div></div>'; });
      h += '</div>';
      var mine = fleet().filter(function (f) { var k = C.params(f.type).kind; return place.spawns && (place.spawns[k] || (k === "heli" && place.spawns.heli)); });
      if (mine.length) {
        h += '<h3 class="group">Filon<small>buraya getir, onar ya da sat</small></h3><div class="wlist">';
        mine.forEach(function (f) { var t = C.TYPES[f.type], dm = f.damage || 0, rc = craftRepair(f);
          h += '<div class="witem' + (dm >= 100 ? " hl" : "") + '"><div><b>' + t.icon + ' ' + esc(t.brand + " " + t.model) + '</b><span class="muted small">' + (dm >= 100 ? '<span class="bad">hurda — onarım gerekir</span>' : 'hasar %' + dm) + ' · değer ' + fmt(craftSell(f)) + '</span></div><div class="row tight">' +
            '<button class="btn sm ghost" data-wact="call-craft" data-id="' + f.id + '"' + (dm >= 100 || st.balance < 150 ? " disabled" : "") + '>Getir ₺150</button>' +
            (dm > 0 ? '<button class="btn sm" data-wact="repair-craft" data-id="' + f.id + '"' + (st.balance < rc ? " disabled" : "") + '>Onar ' + fmt(rc) + '</button>' : '') +
            '<button class="btn sm ghost danger" data-wact="sell-craft" data-id="' + f.id + '">Sat</button></div></div>'; });
        h += '</div>';
      }
      return h + '<p class="muted small">Satın aldığın araçlar kayıtta kalır; bıraktığın yerde seni bekler. Telefondaki <b>🛥️ Filo</b> uygulamasından yerlerini görür, deniz/hava görevlerine çıkarsın. Park hâlindekileri <b>F</b> ile çalabilirsin ama polis peşine düşer.</p>';
    }
    function fleetApp() {
      var st = state(), C = Wd.Craft, pv = Wd.playerVehicle(S), kind = pv && pv.p.kind, h = '<h2>🛥️ Filo</h2>';
      if (kind === "boat" || kind === "heli") {
        h += '<div class="witem hl"><div><b>' + (kind === "boat" ? "🚢 Deniz kargosu" : "🚁 Deniz kurtarma") + '</b><span class="muted small">' + (kind === "boat" ? "Bir iskeleden kargo al, diğerine teslim et. Hızlı ve hasarsız teslimat daha çok kazandırır." : "Denizdeki kazazedenin üstünde alçal (10 m altı) ve bekle, sonra en yakın helipada in.") + '</span></div><button class="btn sm" data-wact="craft-mission" data-id="' + (kind === "boat" ? "kargo" : "kurtarma") + '"' + (S.mission || S.race ? " disabled" : "") + '>Başla</button></div>';
      } else h += '<p class="muted small">Tekneyle <b>kargo</b>, helikopterle <b>kurtarma</b> görevleri bu uygulamadan başlar. Deniz/hava yarışları haritada 🏁: Körfez Kupası, Kule Halkaları, Ada Uçuşu.</p>';
      var f = fleet();
      h += '<h3 class="group">Araçların<small>' + f.length + ' araç · toplam değer ' + fmt(f.reduce(function (a, r) { return a + craftSell(r); }, 0)) + '</small></h3><div class="wlist">';
      if (!f.length) h += '<p class="muted small">Henüz teknen ya da uçağın yok. ⚓ Marina ve 🛩️ Havacılık\'tan satın al.</p>';
      f.forEach(function (rec) { var t = C.TYPES[rec.type], v = S.vehicles.find(function (q) { return q.ownCraft === rec.id; }), area = v ? Wd.areaAt(W, v.x, v.z).name : "—";
        h += '<div class="witem"><div><b>' + t.icon + ' ' + esc(t.brand + " " + t.model) + '</b><span class="muted small">' + (rec.damage >= 100 ? '<span class="bad">hurda</span>' : 'hasar %' + (rec.damage || 0)) + ' · ' + esc(area) + '</span></div>' + (v ? '<button class="btn sm ghost" data-wact="gps-veh" data-id="' + v.id + '">📍 GPS</button>' : '') + '</div>'; });
      setPanel(h + '</div>');
    }
    function craftMissionDone(ev) {
      var st = state(), base = ev.kind === "kargo" ? 1500 : 2800, tf = ev.time <= ev.targetTime ? 1 + Math.min(0.3, (ev.targetTime - ev.time) / ev.targetTime) : Math.max(0.5, 1 - (ev.time - ev.targetTime) / ev.targetTime);
      var pay = Math.round(base * tf * (1 - Math.min(0.5, (ev.damage || 0) / 200)) / 10) * 10, rep = ev.time <= ev.targetTime ? 4 : 2;
      st.balance += pay; st.stats.moneyEarned += pay; st.reputation += rep; st.craftJobs = (st.craftJobs || 0) + 1; api.afterAction(); api.save();
      setPanel('<h2>' + (ev.kind === "kargo" ? "🚢 Kargo teslim edildi" : "🚁 Kazazede kurtarıldı") + '</h2><p>Süren <b>' + E.fmtTime(ev.time) + '</b> · hedef ' + E.fmtTime(ev.targetTime) + (ev.damage > 1 ? ' · hasar %' + Math.round(ev.damage) : '') + '</p><p class="reward">+' + fmt(pay) + ' · +' + rep + ' itibar</p>');
    }
    function repairCost(inst) { return Math.round(((100 - inst.condition.body) * 70 + (100 - inst.condition.paint) * 45) / 10) * 10; }
    function repairOffer() {
      var pv = Wd.playerVehicle(S) || ownVehicle(); if (!pv || !pv.own) return "";
      var inst = E.findCar(state(), pv.vin); if (!inst) return ""; commitDamage(pv);
      var cost = repairCost(inst); if (cost < 50) return '<p class="small good">Aracın kaporta ve boya olarak sağlam.</p>';
      return '<div class="witem hl"><div><b>Hızlı kaporta onarımı</b><span class="muted small">' + esc(E.model(inst).brand + " " + E.model(inst).model) + ' · gövde ' + inst.condition.body + ' · boya ' + inst.condition.paint + ' · 1 saat</span></div><button class="btn sm" data-wact="repair"' + (state().balance < cost || E.hoursLeft(state()) < 1 ? " disabled" : "") + '>Onar · ' + fmt(cost) + '</button></div>';
    }

    // ---------- Bina içleri ----------
    function enterRoom(place) {
      if (place.type === "home") place.owned = ownsHome(place.id);
      var room = view.enterRoom(place); if (!room) return; releaseKeys();
      S.player.interior = place.id; S.player.vx = S.player.vz = 0; ui.rob = null; ui.lastRoom = place;
      msg(place.icon + " " + place.name); if (mp) mp.frame(0);
    }
    function exitRoom() {
      var place = view.room && view.room.place; view.exitRoom(); releaseKeys(); S.player.interior = null; ui.rob = null;
      if (place) { var nx = Math.cos(place.out), nz = Math.sin(place.out); S.player.x = place.x + nx * 0.9; S.player.z = place.z + nz * 0.9; S.player.yaw = place.out; S.player.pitch = -0.05; }
      if (S.wanted.stars > 0) msg("🚨 Dışarıda polis seni arıyor! " + "★".repeat(S.wanted.stars));
    }
    function roomFrame(inp, dt) {
      var room = view.room, pt = room.nearestPoint(), held = !!(view.keys.r || view.touch.rob); room.speedBoost = S.player.boostT > 0 ? 1.35 : 1;
      if (held && pt && pt.rob && !panelOpen()) {
        var key = room.place.id, c = crime();
        if (c.robbed[key] === dayKey()) { if (!ui.robWarn) { msg("Bu kasa bugün zaten boşaltıldı"); ui.robWarn = true; } return; }
        if (!ui.rob) { ui.rob = { t: 0, need: pt.rob.need, label: pt.rob.label, pt: pt }; msg("😱 Kasiyer: Tamam tamam, sakin ol!"); }
        ui.rob.t += dt; room.frozen = true; room.scare(3);
        if (ui.rob.t >= ui.rob.need && !ui.rob.done) robDone(pt);
      } else { ui.robWarn = false; if (ui.rob && !ui.rob.done) { ui.rob.t = Math.max(0, ui.rob.t - dt * 2); if (ui.rob.t <= 0) ui.rob = null; } room.frozen = ui.outfit ? true : false; }
    }
    function robDone(pt) {
      var st = state(), c = crime(), r = pt.rob, cash = Math.round((r.cash[0] + Math.random() * (r.cash[1] - r.cash[0])) / 10) * 10;
      ui.rob.done = true; st.balance += cash; c.robberies++; c.earned += cash; c.robbed[view.room.place.id] = dayKey(); storyEvent({ type: "robbery", place: view.room.place.id, interior: view.room.place.interior });
      Wd.addHeat(S, r.stars >= 3 ? 17 : 9, S.player.x, S.player.z);
      msg("💰 +" + fmt(cash) + " · alarm çaldı! " + "★".repeat(S.wanted.stars) + " Kaç!"); toast("Soygun: +" + fmt(cash) + " · polis yolda", "warn");
      view.room.frozen = false; api.save(); setTimeout(function () { ui.rob = null; }, 1500);
    }
    function roomInteract() {
      var pt = view.room.nearestPoint(); if (!pt) return;
      if (pt.kind === "exit") { if (state().jail) return msg("🔒 Hücredesin! Kefalet öde ya da cezanı çek"); return exitRoom(); }
      if (pt.kind === "kefalet" || pt.kind === "bekle") return jailPanel(pt.kind);
      if (pt.kind === "tezgah") return gunShopPanel();
      if (pt.kind === "koltuk") return barberPanel();
      if (pt.kind === "poligon") { var stp = state(); stp.aimSkill = stp.aimSkill || 0; return setPanel('<h2>🎯 Atış poligonu</h2><p>Nişancılık: <b>' + stp.aimSkill + ' / 5</b> — her seviye dağılmayı %10 azaltır.</p><div class="row"><button class="btn" data-wact="practice"' + (stp.aimSkill >= 5 || stp.balance < 250 || E.hoursLeft(stp) < 1 ? " disabled" : "") + '>Talim yap · ₺250 · 1 saat</button></div>'); }
      if (pt.kind === "masa") { var stm = state(); return setPanel('<h2>👮 Nöbetçi memur</h2>' + (S.wanted.stars > 0 ? '<p>“Aranıyorsun. Teslim olursan kefaletin yarıya iner.”</p><div class="row"><button class="btn" data-wact="surrender">🙌 Teslim ol</button></div>' : '<p>“Temiz görünüyorsun. Bir şey mi lazım?”</p>') + crimeSummary()); }
      if (pt.kind === "shop") return shopPanel();
      if (pt.kind === "order") return cafePanel();
      if (pt.kind === "mirror") return outfitPanel(null);
      if (pt.kind === "bank") return bankPanel();
      if (pt.kind === "manager") return managerPanel();
      if (pt.kind === "bed") { if (!view.room.place.owned) return msg("Bu ev senin değil — satın alınca uyuyabilirsin"); ui.panelKind = null; return setPanel('<h2>🛏️ Yatak</h2><p>' + clockText() + ' · bugün ' + E.hoursLeft(state()) + ' saat kaldı.</p><div class="row"><button class="btn" data-wact="sleep">😴 Uyu · ' + ((state().day || 1) >= E.DAYS_PER_WEEK ? "haftayı bitir" : "yeni güne başla") + '</button></div><p class="muted small">Uyuyunca gün biter, yarın bu evde uyanırsın.</p>'); }
      if (pt.kind === "tv") return tvPanel();
      if (pt.kind === "wardrobe") { if (!view.room.place.owned) return msg("Gardırop boş — bu ev senin değil"); return outfitPanel(null); }
      if (pt.kind === "fridge") { if (!view.room.place.owned) return msg("Başkasının buzdolabı…"); var stf = state(); if (stf.fridgeDay === dayKey()) return msg("Bugün zaten atıştırdın"); stf.fridgeDay = dayKey(); S.player.boostT = 120; api.save(); return msg("🥪 Atıştırdın: 2 dakika hızlı koşu"); }
      if (pt.kind === "board") { ui.panelKind = null; setPanel('<h2>📋 İş panosu · ' + esc(view.room.place.employer || view.room.place.name) + '</h2>' + careerPanel(view.room.place)); return; }
      if (pt.kind === "shift") return shiftPanel();
      if (pt.kind === "till") msg("Kasiyer: Ödemeyi kabin yanında, kıyafet deneyince yapıyoruz.");
    }
    // ---------- İş yeri: görüşme, mesai, terfi ----------
    function rankLadder(cur) { return '<div class="ranks">' + E.RANKS.map(function (r, i) { return '<span class="' + (i + 1 < cur ? "done" : i + 1 === cur ? "on" : "") + '">' + r + '</span>'; }).join("") + '</div>'; }
    function workPlace() { return view.room && view.room.place && view.room.place.career ? view.room.place : null; }
    function managerPanel(note) {
      var place = workPlace(); if (!place) return; var st = state(), id = place.career, def = E.careerById[id], info = E.employmentInfo(st, id), lvl = E.careerLevel(st, id);
      var h = '<h2>👔 ' + esc(E.EMPLOYERS[id] || place.name) + ' · müdür</h2>' + (note ? '<p class="small ' + (note.bad ? "bad" : "good") + '">' + esc(note.text) + '</p>' : '');
      if (info) {
        var need = info.nextJobs, prog = need ? Math.min(1, info.progress / need) : 1;
        h += '<p>“Seni görmek güzel. İşler nasıl gidiyor?”</p>' + rankLadder(info.rank) +
          '<div class="wlist"><div class="witem"><div><b>' + esc(info.rankName) + '</b><span class="muted small">' + info.jobs + ' iş · ' + info.shifts + ' mesai' + (info.avg != null ? ' · ortalama kalite %' + Math.round(info.avg * 100) : '') + '</span></div><b>+%' + info.bonus + ' iş ücreti</b></div>' +
          (need ? '<div class="witem"><div><b>Sonraki rütbe: ' + E.RANKS[info.rank] + '</b><span class="muted small">' + info.progress + ' / ' + need + ' iş (2 mesai = 1 iş) · kalite en az %' + Math.round(info.nextQ * 100) + '</span><div class="pbar"><i style="width:' + Math.round(prog * 100) + '%"></i></div></div></div>' : '<div class="witem hl"><div><b>Ortaksın</b><span class="muted small">Bu işletmede gidebileceğin en üst nokta.</span></div></div>') +
          '<div class="witem"><div><b>Günlük mesai</b><span class="muted small">3 saat · ' + (info.shiftDone ? 'bugün tamamlandı' : 'bugün yapılabilir') + '</span></div><b>' + fmt(info.wage) + '</b></div></div>' +
          '<div class="row"><button class="btn" data-wact="shift"' + (info.shiftDone ? " disabled" : "") + '>🕘 Mesaiye başla</button><button class="btn ghost" data-wact="work-board">📋 İş panosu</button><button class="btn ghost danger" data-wact="quit">İstifa et</button></div>';
      } else {
        h += '<p>“Hoş geldin! ' + esc(def.name) + ' arıyoruz. Biraz konuşalım mı?”</p>' +
          '<div class="wlist"><div class="witem"><div><b>Ne kazanırsın?</b><span class="muted small">Günlük 3 saatlik mesai (Stajyer ~' + fmt(E.baseWage(id)) + ', rütbeyle artar), iş ücretlerine rütbe primi, ' + (def.tool ? 'ekipman işyerinden (' + esc(def.tool.name) + ' almana gerek yok)' : 'işyerinin müşteri ağı') + '.</span></div></div>' +
          '<div class="witem"><div><b>Görüşme</b><span class="muted small">Müdür 3 meslek sorusu sorar; en az 2 doğru (bu meslekte seviye 2+ isen 1 doğru yeter). 1 saat sürer. Olumsuz biterse yarın tekrar gelebilirsin.</span></div></div></div>' +
          rankLadder(0) + '<p class="muted small">Seviyen: ' + (lvl ? E.LEVEL_NAMES[lvl - 1] + ' (' + lvl + ')' : 'yeni') + (lvl >= 3 ? ' · deneyimin sayesinde Eleman olarak başlarsın' : '') + '</p>' +
          '<div class="row"><button class="btn" data-wact="iv-start">🤝 Görüşmeye başla (1 saat)</button><button class="btn ghost" data-wact="work-board">📋 Serbest işlere bak</button></div>';
      }
      ui.panelKind = null; setPanel(h);
    }
    function interviewPanel() {
      var iv = ui.iv, q = iv.qs[iv.i];
      setPanel('<h2>🤝 İş görüşmesi · soru ' + (iv.i + 1) + '/' + iv.qs.length + '</h2><p class="ivq">“' + esc(q.q) + '”</p><div class="ivopts">' +
        q.opts.map(function (o, k) { return '<button class="btn ghost ivopt" data-wact="iv-ans" data-k="' + k + '">' + String.fromCharCode(65 + k) + ') ' + esc(o) + '</button>'; }).join("") + '</div>');
    }
    function interviewResult(r) {
      var place = workPlace(), iv = ui.iv; ui.iv = null;
      var rows = iv.qs.map(function (q, i) { var ok = iv.ans[i] === r.correct[i]; return '<div class="witem"><div><b>' + (ok ? "✅ " : "❌ ") + esc(q.q) + '</b><span class="muted small">Doğru cevap: ' + esc(q.opts[r.correct[i]]) + '</span></div></div>'; }).join("");
      var h = r.hired ? '<h2>🎉 İşe alındın!</h2><p>“Hoş geldin ekibe. Yarından itibaren seni ' + esc(r.rankName) + ' olarak bekliyoruz — aslında hemen başlayabilirsin.”</p>' + rankLadder(r.rank)
                      : '<h2>Bu sefer olmadı</h2><p>“Teşekkürler ama şimdilik daha tecrübeli birini arıyoruz. Yarın tekrar uğra.”</p>';
      h += '<p class="small">' + r.score + ' / ' + r.of + ' doğru</p><div class="wlist">' + rows + '</div>' + (r.hired ? '<div class="row"><button class="btn" data-wact="manager">Müdürle konuş</button></div>' : '');
      if (r.hired) { toast((E.EMPLOYERS[place.career] || place.name) + ": işe alındın · " + r.rankName, "ok"); if (view.room.manager && view.room.manager.c) view.room.manager.wave = 2; }
      setPanel(h); api.afterAction(); api.save();
    }
    function shiftPanel() {
      var place = workPlace(); if (!place) return; var st = state(), info = E.employmentInfo(st, place.career);
      if (!info) { msg("Burada çalışmak için önce ofisteki müdürle görüş"); return; }
      setPanel('<h2>🧰 Atölye · ' + esc(info.employer) + '</h2><p class="small">' + esc(info.rankName) + ' · bugün ' + E.hoursLeft(st) + ' saat kaldı</p><div class="wlist">' +
        '<div class="witem"><div><b>🕘 Mesai</b><span class="muted small">3 saat düzenli çalışma: sabit ücret + XP. Günde bir kez.</span></div><button class="btn sm" data-wact="shift"' + (info.shiftDone || E.hoursLeft(st) < 3 ? " disabled" : "") + '>' + fmt(info.wage) + '</button></div>' +
        '<div class="witem"><div><b>📋 Müşteri işleri</b><span class="muted small">Çalışan primi: iş ücretlerine +%' + info.bonus + '. Her başarılı iş terfiye sayılır.</span></div><button class="btn sm ghost" data-wact="work-board">Panoya bak</button></div></div>');
    }
    function careerApp() {
      var st = state(), h = '<h2>💼 Kariyer</h2><p class="muted small">İşyerlerine yürüyerek gir; ofisteki müdürle görüşüp işe alın, mesai yap, terfi et.</p><div class="wlist">';
      E.CAREERS.forEach(function (def) {
        var pl = W.places.find(function (p) { return p.career === def.id; }), info = E.employmentInfo(st, def.id), lvl = E.careerLevel(st, def.id);
        h += '<div class="witem' + (info ? " hl" : "") + '"><div><b>' + (pl ? pl.icon + " " : "") + esc(def.name) + '</b><span class="muted small">' + (info ? esc(info.employer) + ' · <b>' + esc(info.rankName) + '</b> · mesai ' + fmt(info.wage) + (info.shiftDone ? ' ✓' : '') : (pl ? esc(pl.employer || pl.name) + ' · ' : '') + 'çalışmıyorsun') + ' · seviye ' + lvl + '</span></div>' +
          (pl ? '<button class="btn sm ghost" data-wact="gps" data-id="' + pl.id + '">📍 GPS</button>' : '') + '</div>';
      });
      setPanel(h + '</div>');
    }
    function tvPanel() {
      var st = state(), heads = ["Martı Köprüsü'nde trafik akıcı", "Körfez Kupası'nda rekor beklentisi", "Polis helikopteri gece devriyesini artırdı", "Sahil Rezidans'ta yeni daireler satışta", "Kule Halkaları'nda altın madalya için " + E.fmtTime((W.races.find(function (r) { return r.id === "kule"; }) || { medals: [0] }).medals[0]) + " gerekiyor", "Havaalanı pistinde drag yarışları sürüyor"];
      var hl = heads[((st.day || 1) + st.week * 7) % heads.length];
      setPanel('<h2>📺 Vault TV</h2><div class="tvnews"><b>SON DAKİKA</b><span>' + esc(hl) + '</span></div><div class="wlist">' +
        '<div class="witem"><div><b>Senin haberin</b><span class="muted small">Bakiye ' + fmt(st.balance) + ' · itibar ' + st.reputation + ' · ' + st.cars.length + ' araba · ' + (st.fleet || []).length + ' tekne/uçak · ' + homes().length + ' ev</span></div></div>' +
        '<div class="witem"><div><b>Suç dosyası</b><span class="muted small">' + crime().robberies + ' soygun · ' + crime().carjacks + ' araç hırsızlığı · ' + crime().busted + ' kez yakalandın</span></div></div>' +
        '<div class="witem"><div><b>Hava durumu</b><span class="muted small">' + clockText() + ' · ' + ["güneşli", "parçalı bulutlu", "açık"][(st.day || 1) % 3] + ', deniz sakin</span></div></div></div>');
    }
    function shopPanel() {
      var st = state(), I = inv();
      setPanel('<h2>🛒 ' + esc(view.room.place.name) + '</h2><p class="muted small">Çantandakiler <kbd>I</kbd> ile kullanılır.</p><div class="wlist">' + Object.keys(ITEMS).map(function (k) { var it = ITEMS[k]; return '<div class="witem"><div><b>' + it.icon + ' ' + esc(it.name) + ' <span class="muted small">· çantada ' + (I[k] || 0) + '</span></b><span class="muted small">' + esc(it.desc) + '</span></div><button class="btn sm" data-wact="buy" data-id="' + k + '"' + (st.balance < it.price ? " disabled" : "") + '>' + fmt(it.price) + '</button></div>'; }).join("") + '</div>');
    }
    function cafePanel() {
      var st = state(), drank = st.coffeeDay === dayKey();
      setPanel('<h2>☕ ' + esc(view.room.place.name) + '</h2><div class="wlist">' +
        '<div class="witem"><div><b>☕ Türk kahvesi</b><span class="muted small">Ayılırsın: bugüne +1 saat (günde bir kez)' + (drank ? ' · bugün içtin' : '') + '</span></div><button class="btn sm" data-wact="coffee"' + (drank || st.balance < 40 ? " disabled" : "") + '>' + fmt(40) + '</button></div>' +
        '<div class="witem"><div><b>🥯 Simit + çay</b><span class="muted small">60 saniye daha hızlı koşu</span></div><button class="btn sm" data-wact="simit"' + (st.balance < 30 ? " disabled" : "") + '>' + fmt(30) + '</button></div></div>');
    }
    function outfitPanel(draft) {
      var st = state(), cur = st.outfit || {}; ui.outfit = draft = draft || Object.assign({}, cur);
      var cost = 0; Object.keys(OUTFIT).forEach(function (k) { if ((draft[k] || null) !== (cur[k] || null) && draft[k] !== undefined) cost += OUTFIT[k].price; });
      var h = '<h2>👕 Kıyafet dene</h2><p class="muted small">Seçtiğin parça üstünde hemen görünür. Satın alınca şehirde de böyle gezersin.</p>';
      Object.keys(OUTFIT).forEach(function (k) {
        var o = OUTFIT[k]; h += '<div class="copt"><h4>' + o.name + ' <span class="muted small">' + fmt(o.price) + '</span></h4><div class="swatches cs">' + o.opts.map(function (v) {
          var on = (draft[k] === undefined ? (k === "jacket" ? "def" : null) : draft[k]) === v;
          return o.labels ? '<button class="cchip' + (draft[k] === v ? " on" : "") + '" data-wact="fit" data-k="' + k + '" data-v="' + v + '"><b>' + o.labels[v] + '</b></button>' : '<button class="sw' + (draft[k] === v || (on && v) ? " on" : "") + (v ? "" : " none") + '" style="' + (v ? "background:" + v : "") + '" data-wact="fit" data-k="' + k + '" data-v="' + (v || "") + '">' + (v ? "" : "∅") + '</button>';
        }).join("") + '</div></div>';
      });
      h += '<div class="ctotal"><span>Toplam</span><b>' + fmt(cost) + '</b></div><div class="row"><button class="btn ghost" data-wact="fit-cancel">Vazgeç</button><button class="btn" data-wact="fit-buy"' + (!cost || st.balance < cost ? " disabled" : "") + '>Satın al ve giy</button></div>';
      setPanel(h); $("#wPanel").classList.add("side"); view.paused = false; view.room.frozen = true; view.room.showcase = true;
      view.room.setPlayerLook(root.VVPeople.randomLook(7, Object.assign(view.playerLook(), draft)));
    }
    function bankPanel() {
      var st = state(), b = bank();
      setPanel('<h2>🏦 Vault Bankası</h2><p>Cüzdan <b>' + fmt(st.balance) + '</b> · Hesap <b>' + fmt(b.bal) + '</b></p><p class="muted small">Hesaptaki para günde %1 faiz kazanır; polis cezaları ve soygun riskleri yalnızca cüzdanı etkiler.</p>' +
        '<div class="row">' + [1000, 5000].map(function (a) { return '<button class="btn sm" data-wact="dep" data-a="' + a + '"' + (st.balance < a ? " disabled" : "") + '>Yatır ' + fmt(a) + '</button>'; }).join("") + '<button class="btn sm" data-wact="dep" data-a="all"' + (st.balance <= 0 ? " disabled" : "") + '>Tümünü yatır</button></div>' +
        '<div class="row">' + [1000, 5000].map(function (a) { return '<button class="btn sm ghost" data-wact="wd" data-a="' + a + '"' + (b.bal < a ? " disabled" : "") + '>Çek ' + fmt(a) + '</button>'; }).join("") + '<button class="btn sm ghost" data-wact="wd" data-a="all"' + (b.bal <= 0 ? " disabled" : "") + '>Tümünü çek</button></div>');
    }
    function chopPanel() {
      var pv = Wd.playerVehicle(S);
      if (!pv) return '<p class="muted">Rıza: "Araç getir, konuşuruz. Plakası, sahibi… sormam."</p>';
      if (!pv.stolen) return '<p class="muted">Rıza: "Bu senin kendi aracın ya da kiralık. Ben sadece sorgusuz araç alırım."</p>';
      var price = chopPrice(pv);
      return '<div class="witem hl"><div><b>' + esc(pv.model.brand + " " + pv.model.model) + '</b><span class="muted small">Hasar %' + Math.round(pv.damage || 0) + ' · parça parça satılır</span></div><button class="btn sm" data-wact="chop">Sat · ' + fmt(price) + '</button></div>';
    }
    function chopPrice(v) { return Math.max(300, Math.round(v.model.baseValue * 0.07 * (1 - (v.damage || 0) / 200) * (v.police ? 1.5 : 1) / 50) * 50); }
    function openBag() {
      var I = inv(), keys = Object.keys(ITEMS).filter(function (k) { return I[k] > 0; });
      setPanel('<h2>🎒 Çanta</h2>' + (keys.length ? '<div class="wlist">' + keys.map(function (k) { var it = ITEMS[k]; return '<div class="witem"><div><b>' + it.icon + ' ' + esc(it.name) + ' × ' + I[k] + '</b><span class="muted small">' + esc(it.desc) + '</span></div><button class="btn sm" data-wact="use" data-id="' + k + '">Kullan</button></div>'; }).join("") + '</div>' : '<p class="muted">Çantan boş. Marketlerden (🛒) tamir kiti, nitro ve enerji içeceği alabilirsin.</p>') + crimeSummary());
    }
    function crimeSummary() { var c = crime(); return '<p class="muted small">Sokak kaydı: ' + c.robberies + ' soygun · ' + c.carjacks + ' araç hırsızlığı · ' + c.sold + ' satış · ' + c.busted + ' yakalanma</p>'; }
    function useItem(k) {
      var I = inv(), pv = Wd.playerVehicle(S); if (!(I[k] > 0)) return;
      if (k === "kit") { if (!pv) return msg("Tamir kiti için araçta ol"); pv.damage = Math.max(0, (pv.damage || 0) - 30); pv.damageFront = Math.max(0, (pv.damageFront || 0) - 30); pv.damageRear = Math.max(0, (pv.damageRear || 0) - 30); if (pv.own) pv.committed = Math.min(pv.committed || 0, pv.damage); if (pv.own) { var ci = E.findCar(state(), pv.vin); if (ci) ci.condition.body = Math.min(100, ci.condition.body + 9); } msg("🧰 Tamir edildi · hasar %" + Math.round(pv.damage)); }
      else if (k === "nitro") { if (!pv) return msg("Nitro için araçta ol"); pv.nitro = pv.p.nitroMax; msg("🔵 Nitro dolu"); }
      else if (k === "sargi") { if (S.player.hp >= 100) return msg("Canın zaten dolu"); S.player.hp = Math.min(100, S.player.hp + 50); msg("🩹 +50 can"); }
      else if (k === "yelek") { S.player.armor = 100; msg("🦺 Zırh 100"); }
      else if (k === "sopa") { S.player.weapon = S.player.weapon === "sopa" ? "yumruk" : "sopa"; msg(S.player.weapon === "sopa" ? "🏏 Sopa elinde" : "👊 Yumruk"); api.save(); openBag(); return; }
      else if (k === "enerji") { S.player.boostT = 90; msg("🥤 90 sn hızlı koşu"); }
      I[k]--; api.save(); openBag();
    }

    // ---------- Eylemler ----------
    function onClick(e) {
      if (mp && mp.onClick(e)) return;
      var b = e.target.closest("[data-wact]"); if (!b || b.disabled) return;
      var a = b.dataset.wact, st = state(), pv = Wd.playerVehicle(S);
      switch (a) {
        case "close": closePanel(); break;
        case "buy-gun": { var gw = b.dataset.id, Gp = Math.round(GUNS[gw].price * (view.room && view.room.place.id === "silahci_2" ? 0.9 : 1)); if (st.balance < Gp || inv()[gw] > 0) break; st.balance -= Gp; inv()[gw] = 1; ammo()[gw] = (ammo()[gw] || 0) + GUNS[gw].start; S.player.weapon = gw; toast(Wd.WEAPONS[gw].icon + " " + Wd.WEAPONS[gw].name + " alındı · elinde", "ok"); api.save(); gunShopPanel(); break; }
        case "buy-ammo": { var aw = b.dataset.id, Ap = Math.round(GUNS[aw].ammo[1] * (view.room && view.room.place.id === "silahci_2" ? 0.9 : 1)); if (st.balance < Ap || !(inv()[aw] > 0)) break; st.balance -= Ap; ammo()[aw] = (ammo()[aw] || 0) + GUNS[aw].ammo[0]; api.save(); gunShopPanel(); break; }
        case "practice": { if (st.balance < 250 || E.hoursLeft(st) < 1 || (st.aimSkill || 0) >= 5) break; st.balance -= 250; E.spendHours(st, 1); st.aimSkill = (st.aimSkill || 0) + 1; S.player.aimSkill = st.aimSkill; view.setHour(clockHour()); toast("🎯 Nişancılık " + st.aimSkill + "/5", "ok"); api.save(); roomInteract(); break; }
        case "hair": applyLook({ style: b.dataset.id }, 120); break;
        case "haircol": applyLook({ hair: b.dataset.id }, 80); break;
        case "beard": { var o0 = st.outfit || {}, fb = (o0.face || 0) - ((o0.face || 0) % 5); applyLook({ face: fb + (b.dataset.id === "1" ? 4 : 0) }, 60); break; }
        case "story": storyStart(+b.dataset.id); break;
        case "story-quit": storyFail("bıraktın"); closePanel(); break;
        case "bail": { var J0 = st.jail; if (!J0 || st.balance < J0.bail) break; st.balance -= J0.bail; closePanel(); releaseJail("Kefalet ödendi (" + fmt(J0.bail) + ")"); break; }
        case "serve": { var J1 = st.jail; if (!J1) break; closePanel(); if (E.hoursLeft(st) >= J1.hours) { E.spendHours(st, J1.hours); view.setHour(clockHour()); } else { roamT = 0; api.act("gun", {}); view.setHour(clockHour()); } if (view.room) view.room.setDay(view.night || 0); releaseJail("Cezanı çektin"); break; }
        case "surrender": { var bl = Math.round((300 + S.wanted.stars * 450) / 2), hr = Math.max(1, S.wanted.stars); S.wanted.stars = 0; S.wanted.heat = 0; S.vehicles.forEach(function (q) { if (q.police && q.ai && q.ai.type !== "patrol") q.ai = { type: "despawn" }; }); S.cops = []; closePanel(); crime().busted++; st.jail = { bail: bl, hours: hr }; exitRoom(); enterJail(); break; }
        case "heal": { if (st.balance < 200) break; st.balance -= 200; S.player.hp = 100; toast("Tedavi edildin", "ok"); api.save(); if (panelPlace) openPlace(panelPlace); break; }
        case "home-enter": if (panelPlace) { var hp = panelPlace; closePanel(); enterRoom(hp); } break;
        case "home-tour": if (panelPlace) { var hp2 = panelPlace; closePanel(); enterRoom(hp2); msg("👀 Ev turu · satın almak için kapıya dön"); } break;
        case "home-buy": { var hb = panelPlace; if (!hb || st.balance < hb.price || ownsHome(hb.id)) break; st.balance -= hb.price; homes().push(hb.id); st.residence = hb.id; st.reputation += Math.round(hb.price / 100000); st.log.unshift({ week: st.week, text: "Ev satın alındı: " + hb.name + " (" + fmt(hb.price) + ")" }); toast("🏡 " + hb.name + " artık senin! İkametin burası.", "ok"); api.afterAction(); api.save(); openPlace(hb); break; }
        case "sleep": {
          if (S.wanted.stars > 0) { toast("Polis seni ararken uyuyamazsın", "warn"); break; }
          if (S.mission) { toast("Önce açık görevini bitir ya da bırak.", "warn"); break; }
          var ownS = ownVehicle(); if (ownS) commitDamage(ownS);
          S.vehicles.filter(function (v) { return v.rental; }).forEach(function (v) { Wd.removeVehicle(S, v); });
          if (view.room && view.room.place) st.residence = view.room.place.id;
          roamT = 0; api.act("gun", {}); closePanel(); view.setHour(clockHour()); if (view.room) view.room.setDay(view.night || 0); msg("☀️ Günaydın! Gün " + (st.day || 1) + " · " + clockText()); api.save(); break;
        }
        case "homes": homesApp(); break;
        case "buy-craft": {
          var tb = Wd.Craft.TYPES[b.dataset.id]; if (!tb || st.balance < tb.value || !panelPlace) break;
          st.balance -= tb.value; var rec = { id: "F" + Date.now().toString(36) + Math.floor(Math.random() * 1e3), type: b.dataset.id, damage: 0, home: panelPlace.id, bought: { week: st.week, day: st.day || 1, price: tb.value } }; fleet().push(rec);
          st.log.unshift({ week: st.week, text: "Filo: " + tb.brand + " " + tb.model + " satın alındı (" + fmt(tb.value) + ")" });
          if (pv && !Wd.exitVehicle(W, S)) { spawnFleetOne(rec, homeSpot(rec, panelPlace.id)); closePanel(); toast(tb.brand + " " + tb.model + " filona katıldı", "ok"); api.save(); break; }
          var nv = spawnFleetOne(rec, homeSpot(rec, panelPlace.id)); closePanel(); Wd.enterVehicle(S, nv); view.camInit = false; toast("🎉 " + tb.brand + " " + tb.model + " artık senin!", "ok"); api.afterAction(); api.save(); break;
        }
        case "call-craft": { var rc0 = fleetRec(b.dataset.id); if (!rc0 || st.balance < 150 || !panelPlace) break; var cur = S.vehicles.find(function (q) { return q.ownCraft === rc0.id; }); if (cur && S.player.vehicle === cur) break; st.balance -= 150; spawnFleetOne(rc0, homeSpot(rc0, panelPlace.id)); toast("Aracın getirildi", "ok"); api.save(); openPlace(panelPlace); break; }
        case "repair-craft": { var rc1 = fleetRec(b.dataset.id), cost = rc1 ? craftRepair(rc1) : 0; if (!rc1 || st.balance < cost) break; st.balance -= cost; rc1.damage = 0; var w0 = rc1.pos; rc1.pos = null; spawnFleetOne(rc1, homeSpot(rc1, panelPlace && panelPlace.id)); toast("Onarıldı · " + fmt(cost), "ok"); api.save(); openPlace(panelPlace); break; }
        case "sell-craft": { var rc2 = fleetRec(b.dataset.id); if (!rc2) break; var cv2 = S.vehicles.find(function (q) { return q.ownCraft === rc2.id; }); if (cv2 && S.player.vehicle === cv2) { toast("Önce araçtan in", "warn"); break; } var gain = craftSell(rc2); st.balance += gain; st.fleet = fleet().filter(function (f) { return f !== rc2; }); if (cv2) Wd.removeVehicle(S, cv2); toast("Satıldı · +" + fmt(gain), "ok"); api.save(); openPlace(panelPlace); break; }
        case "fleet": fleetApp(); break;
        case "craft-mission": { if (S.mission || S.race) break; var mk = Wd.makeMission(W, S, b.dataset.id, {}); closePanel(); msg(mk.stages[0].label); api.save(); break; }
        case "gps-veh": { var gv = S.vehicles.find(function (q) { return q.id === +b.dataset.id; }); if (gv) { ui.waypoint = { x: gv.x, z: gv.z, name: gv.model.model }; ui.routeT = 0; closePanel(); msg("GPS: " + gv.model.brand + " " + gv.model.model); } break; }
        case "rent-craft": {
          var t1 = Wd.Craft.TYPES[b.dataset.id]; if (!t1 || st.balance < t1.rent || !panelPlace) break;
          if (pv) { if (!Wd.exitVehicle(W, S)) break; }
          var rv = Wd.rentCraft(W, S, panelPlace.id, b.dataset.id); if (!rv) break;
          st.balance -= t1.rent; closePanel(); Wd.enterVehicle(S, rv); view.camInit = false; api.save(); break;
        }
        case "manager": managerPanel(); break;
        case "work-board": if (workPlace()) setPanel('<h2>📋 İş panosu · ' + esc(workPlace().employer || workPlace().name) + '</h2>' + careerPanel(workPlace())); break;
        case "iv-start": { var ivr = E.interviewStart(st, workPlace().career); if (!ivr.ok) { managerPanel({ text: ivr.reason, bad: true }); break; } ui.iv = { qs: ivr.questions, i: 0, ans: [] }; interviewPanel(); break; }
        case "iv-ans": { if (!ui.iv) break; ui.iv.ans.push(+b.dataset.k); ui.iv.i++; if (ui.iv.i < ui.iv.qs.length) interviewPanel(); else interviewResult(E.interviewFinish(st, ui.iv.ans)); break; }
        case "shift": { var place0 = workPlace(), sr = E.doShift(st, place0.career); if (!sr.ok) { toast(sr.reason, "warn"); break; } toast("Mesai bitti: +" + fmt(sr.wage), "ok"); if (sr.promoted) toast("🎉 Terfi! " + sr.promoted.rankName, "ok"); api.afterAction(); api.save(); managerPanel({ text: "Mesai tamamlandı: +" + fmt(sr.wage) + (sr.promoted ? " · terfi: " + sr.promoted.rankName + "!" : "") }); break; }
        case "quit": { var qr = E.quitJob(st, workPlace().career); if (qr.ok) { toast("İstifa ettin", "warn"); api.save(); } managerPanel(); break; }
        case "careers": careerApp(); break;
        case "gps": { var gp = W.places.find(function (p) { return p.id === b.dataset.id; }); if (gp) { ui.waypoint = { x: gp.x, z: gp.z, name: gp.name }; ui.routeT = 0; closePanel(); msg("GPS: " + gp.name); } break; }
        case "map": toggleMap(); break;
        case "buy": { var it = ITEMS[b.dataset.id]; if (st.balance < it.price || (it.weapon && inv()[b.dataset.id] > 0)) break; st.balance -= it.price; inv()[b.dataset.id] = (inv()[b.dataset.id] || 0) + 1; toast(it.name + " çantaya kondu", "ok"); api.save(); shopPanel(); break; }
        case "use": useItem(b.dataset.id); break;
        case "bag": openBag(); break;
        case "coffee": if (st.balance >= 40 && st.coffeeDay !== dayKey()) { st.balance -= 40; st.coffeeDay = dayKey(); st.hours = Math.min(E.DAY_HOURS, E.hoursLeft(st) + 1); msg("☕ Ayıldın: +1 saat"); api.save(); cafePanel(); } break;
        case "simit": if (st.balance >= 30) { st.balance -= 30; S.player.boostT = 60; msg("🥯 Afiyet olsun · 60 sn hızlı koşu"); api.save(); cafePanel(); } break;
        case "fit": { var d0 = Object.assign({}, ui.outfit || {}); d0[b.dataset.k] = b.dataset.v === "" ? null : b.dataset.v; outfitPanel(d0); break; }
        case "fit-cancel": ui.outfit = null; if (view.room) { view.room.showcase = false; view.room.setPlayerLook(view.playerLook()); } $("#wPanel").classList.remove("side"); closePanel(); break;
        case "fit-buy": {
          var cur = st.outfit || {}, dr = ui.outfit || {}, cost = 0; Object.keys(OUTFIT).forEach(function (k) { if ((dr[k] || null) !== (cur[k] || null) && dr[k] !== undefined) cost += OUTFIT[k].price; });
          if (st.balance < cost) break; st.balance -= cost; st.outfit = Object.assign({}, cur, dr); ui.outfit = null; view.setOutfit(st.outfit);
          if (view.room) view.room.showcase = false; $("#wPanel").classList.remove("side"); closePanel(); toast("Yeni kıyafet · " + fmt(cost), "ok"); api.save(); break;
        }
        case "dep": { var bk = bank(), am = b.dataset.a === "all" ? Math.max(0, st.balance) : +b.dataset.a; if (am > 0 && st.balance >= am) { st.balance -= am; bk.bal += am; api.save(); } bankPanel(); break; }
        case "wd": { var bk2 = bank(), am2 = b.dataset.a === "all" ? bk2.bal : +b.dataset.a; if (am2 > 0 && bk2.bal >= am2) { bk2.bal -= am2; st.balance += am2; api.save(); } bankPanel(); break; }
        case "chop": { var cv2 = Wd.playerVehicle(S); if (!cv2 || !cv2.stolen) break; var pr2 = chopPrice(cv2); Wd.exitVehicle(W, S); if (Wd.playerVehicle(S)) { msg("Önce dur"); break; } Wd.removeVehicle(S, cv2); st.balance += pr2; crime().sold++; crime().earned += pr2; closePanel(); msg("🔩 Rıza aracı aldı · +" + fmt(pr2)); api.save(); break; }
        case "spray": { var sv = Wd.playerVehicle(S), cost2 = 500 * S.wanted.stars; if (!sv || st.balance < cost2) break; st.balance -= cost2; S.wanted.stars = 0; S.wanted.heat = 0; S.wanted.coolT = 0; S.vehicles.forEach(function (v) { if (v.ai && v.ai.type === "police") v.ai.type = "despawn"; });
          var cols = ["#1b1d22", "#f4f4f2", "#8c1c2b", "#1d4ed8", "#2bb5a0", "#c9a66b"]; if (sv.inst && !sv.own) sv.inst.paint = cols[Math.floor(Math.random() * cols.length)]; else if (!sv.inst) sv.paint = cols[Math.floor(Math.random() * cols.length)]; view.dropCar(sv.id); closePanel(); msg("🎨 Yeni renk, yeni plaka: polis izini kaybetti"); api.save(); break; }
        case "mp": openMp(); break;
        case "customs": { var ov2 = ownVehicle(), pv2 = Wd.playerVehicle(S), cv = pv2 && pv2.own ? pv2.vin : ov2 ? ov2.vin : null; closePanel(); api.openCustoms(cv); break; }
        case "phone": togglePhone(); break;
        case "cam": view.pressed.c = true; break;
        case "pause": togglePause(); break;
        case "screen": closePanel(); api.goScreen(b.dataset.screen); break;
        case "spawn": {
          if (pv && pv.own) { msg("Önce araçtan in"); break; }
          var gar = W.places.find(function (p) { return p.id === "garaj"; }), v = spawnOwn(b.dataset.vin, gar.spawn);
          closePanel(); if (v) { msg(v.model.brand + " " + v.model.model + " garajın önünde"); ui.waypoint = { x: gar.spawn.x, z: gar.spawn.z }; } api.save(); break;
        }
        case "rent": {
          var r = RENT.find(function (x) { return x.id === b.dataset.id; }), m = rentModel(r), kp = W.places.find(function (p) { return p.id === "kiralama"; });
          if (st.balance < r.price) break; st.balance -= r.price; spawnRental(m, kp.spawn, r.name); closePanel(); msg("Kiralık araç hazır: " + m.brand + " " + m.model); api.save(); break;
        }
        case "day": {
          if (S.mission) { toast("Önce açık görevini bitir ya da bırak.", "warn"); break; }
          var own = ownVehicle(); if (own) commitDamage(own);
          S.vehicles.filter(function (v) { return v.rental; }).forEach(function (v) { if (S.player.vehicle === v) Wd.exitVehicle(W, S); Wd.removeVehicle(S, v); });
          roamT = 0; api.act("gun", {}); closePanel(); view.setHour(clockHour()); msg("Yeni gün · " + clockText()); break;
        }
        case "race": startRace(b.dataset.id); break;
        case "repair": {
          var tv = Wd.playerVehicle(S) || ownVehicle(), inst = E.findCar(st, tv.vin), cost = repairCost(inst);
          if (st.balance < cost || !E.spendHours(st, 1)) break;
          st.balance -= cost; inst.condition.body = 100; inst.condition.paint = Math.max(inst.condition.paint, 96); tv.damage = tv.damageFront = tv.damageRear = 0; tv.committed = 0;
          inst.history.push({ week: st.week, event: "Usta Tamirhane · kaporta onarımı" }); toast("Aracın onarıldı · " + fmt(cost), "ok"); api.save(); openPlace(panelPlace); break;
        }
        case "taxi": {
          var tp = ui.waypoint; if (!tp) break; var cost2 = taxiCost(tp);
          if (st.balance < cost2) { toast("Taksi için bakiye yetersiz", "warn"); break; }
          if (pv) Wd.exitVehicle(W, S); if (Wd.playerVehicle(S)) { msg("Önce dur ve araçtan in"); break; }
          st.balance -= cost2; E.spendHours(st, 1); S.player.x = tp.x; S.player.z = tp.z; var ne = Wd.nearestEdge(W, tp.x, tp.z, 60); if (ne) { S.player.x = ne.x + (tp.x - ne.x) * 0.4; S.player.z = ne.z + (tp.z - ne.z) * 0.4; }
          ui.waypoint = null; toggleMap(); msg("Taksiyle geldin · " + fmt(cost2)); api.save(); break;
        }
        case "mission-quit": failMission("Görevi bıraktın."); closePanel(); break;
        case "race-quit": Wd.cleanupRace(S); ui.race = null; closePanel(); msg("Yarıştan çekildin"); break;
        case "resume": closePanel(); break;
        case "leave": closePanel(); api.goScreen("garaj"); break;
        case "sound": api.prefs().sound = api.prefs().sound === "off" ? "on" : "off"; api.savePrefs(); view.audio.on = api.prefs().sound !== "off"; togglePause(); togglePause(); break;
      }
    }
    function togglePause() {
      var p = $("#wPause"); if (!p.hidden) { closePanel(); return; }
      var h = '<h2>Duraklatıldı</h2><p class="muted small">' + clockText() + ' · Gün ' + (state().day || 1) + ' · ' + E.hoursLeft(state()) + ' saat kaldı</p>';
      if (S.mission) h += '<p class="small">Açık görev: <b>' + esc(S.mission.session ? S.mission.session.job.title : "") + '</b></p>';
      h += '<div class="row"><button class="btn" data-wact="resume">Devam</button>' + (S.mission ? '<button class="btn ghost" data-wact="mission-quit">Görevi bırak</button>' : '') + (S.race ? '<button class="btn ghost" data-wact="race-quit">Yarıştan çekil</button>' : '') +
        '<button class="btn ghost" data-wact="sound">Ses: ' + (api.prefs().sound === "off" ? "kapalı" : "açık") + '</button><button class="btn ghost" data-wact="leave">Menüye dön</button></div>' +
        '<p class="muted small">Klavye: WASD/oklar · fare ile bak (tıkla: imleci kilitle) · F bin/in · E kullan · Shift koş/nitro · Boşluk el freni · H korna · C kamera (yürürken: birinci şahıs / omuz üstü / uzak · araçta: takip, uzak, kaput, kokpit) · M harita · P telefon</p>';
      p.innerHTML = h; p.hidden = false; view.paused = true; if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
    }
    function togglePhone() {
      if (!$("#wPanel").hidden && ui.phone) { ui.phone = false; closePanel(); return; }
      ui.phone = true;
      var apps = [["garaj", "🏠", "Garajım"], ["isler", "🧰", "İş panosu"], ["pazar", "🏷️", "Pazar"], ["etkinlik", "🏁", "Etkinlik"], ["modifiye", "⚙️", "Modifiye"], ["koleksiyon", "🏛️", "Koleksiyon"], ["profil", "👤", "Profil"], ["ayarlar", "🔧", "Ayarlar"]];
      var mpBtn = '<button class="papp" data-wact="mp"><i>👥</i><span>Çok oyunculu</span></button><button class="papp" data-wact="bag"><i>🎒</i><span>Çanta</span></button><button class="papp" data-wact="careers"><i>💼</i><span>Kariyer</span></button><button class="papp" data-wact="fleet"><i>🛥️</i><span>Filo</span></button><button class="papp" data-wact="homes"><i>🏠</i><span>Evler</span></button>';
      setPanel('<h2>📱 Telefon</h2><div class="phone">' + apps.map(function (a) { return '<button class="papp" data-wact="screen" data-screen="' + a[0] + '"><i>' + a[1] + '</i><span>' + a[2] + '</span></button>'; }).join("") + mpBtn + '</div>' +
        '<p class="muted small">İşyerlerine yürüyerek gir, müdürle görüşüp işe alın: 🧽 yıkama, 🔧 tamir, 🛞 lastik, 🎨 boya, 🔍 ekspertiz, ⚙️ dyno, 🏷️ galeri, 🚖 kurye, 🚛 çekici. Pembe 🏁 noktalar sokak yarışı.</p>');
    }
    function toggleMap() {
      var mp = $("#wMap"); mp.hidden = !mp.hidden; view.paused = !mp.hidden;
      if (!mp.hidden) { if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock(); drawBigMap(); } else view.last = performance.now();
    }
    function drawBigMap() { var c = $("#wMapC"), tg = ui.waypoint || (S.mission ? S.mission.stages[S.mission.stage] : null); ui.mapT = view.drawMap(c, ui.route, tg); var btns = $("#wMapBtns"); btns.innerHTML = ui.waypoint ? '<button class="btn sm ghost" data-wact="taxi">🚕 Taksiyle git · ' + fmt(taxiCost(ui.waypoint)) + ' · 1 sa</button>' : ''; }
    function taxiCost(p) { var pv = Wd.playerVehicle(S), x = pv ? pv.x : S.player.x, z = pv ? pv.z : S.player.z; return 60 + Math.round(Math.hypot(p.x - x, p.z - z) / 10) * 5; }
    function onMapClick(e) {
      var c = e.currentTarget, r = c.getBoundingClientRect(), cx = (e.clientX - r.left) * c.width / r.width, cy = (e.clientY - r.top) * c.height / r.height, w = ui.mapT.toWorld(cx, cy);
      var best = null, bd = 45; W.places.forEach(function (p) { var d = Math.hypot(p.x - w.x, p.z - w.z); if (d < bd) { bd = d; best = p; } });
      ui.waypoint = best ? { x: best.x, z: best.z, name: best.name } : { x: w.x, z: w.z };
      var pv = Wd.playerVehicle(S); ui.route = Wd.route(W, pv ? pv.x : S.player.x, pv ? pv.z : S.player.z, ui.waypoint.x, ui.waypoint.z).pts; ui.routeT = 40;
      $("#wMapInfo").textContent = best ? "GPS: " + best.name : "GPS: işaretli nokta";
      drawBigMap();
    }

    // ---------- Sokak yarışı ----------
    function startRace(id) {
      var def = W.races.find(function (r) { return r.id === id; }), st = state(), pv = Wd.playerVehicle(S);
      if (!pv || S.mission || st.balance < def.fee) return;
      var cls = pv.p.cls || RACE.CLASSES[1], statsOf = function (m) { return E.effectiveStats({ modelId: m.id, installedParts: [], condition: full }); }, C = Wd.Craft;
      var opps = def.rings ? [] : def.craft === "boat" ? [0, 1, 2].slice(0, def.opponents).map(function (i) { var ty = pv.p.craft; return { params: Object.assign(C.params(ty), { topSpeed: C.TYPES[ty].topSpeed * (0.9 + i * 0.035) }), model: C.model(ty), name: ["Kaptan Rıza", "Deniz Kızı", "Poyraz"][i], aggr: 0.9 }; })
        : RACE.pickOpponents(D.cars, cls, def.opponents, st.seed * 41 + st.week * 7 + (st.day || 1) * 3 + def.id.length, statsOf);
      var r = Wd.startStreetRace(W, S, def, opps); if (!r.ok) { toast(r.reason, "warn"); return; }
      st.balance -= def.fee; ui.race = { def: def, vin: pv.own ? pv.vin : null }; closePanel(); msg(def.name + " · " + fmt(def.fee) + " giriş"); api.save();
    }
    function raceFinished(ev) {
      var st = state(), info = ui.race || {}, pv = Wd.playerVehicle(S);
      if (pv && pv.own) pv.committed = (pv.committed || 0) + (ev.damage || 0); // hasar yarış sonucu ile işlenir
      var res = Wd.applyStreetRace(st, E, ev.def, { place: ev.place, time: ev.time, damage: ev.damage }, info.vin);
      api.afterAction(); api.save(); ui.race = null;
      var h = '<h2>' + (ev.def.rings ? (ev.medal ? ({ "altın": "🥇", "gümüş": "🥈", "bronz": "🥉" }[ev.medal]) + " " + ev.medal.charAt(0).toLocaleUpperCase("tr") + ev.medal.slice(1) + " madalya!" : "Parkur bitti · madalya yok") : ev.place === 1 ? "Zafer!" : ev.place <= 3 ? "Podyum" : "Yarış bitti") + '</h2><p class="muted">' + esc(ev.def.name) + '</p><ol class="standings">' + ev.results.map(function (x) { return '<li class="' + (x.me ? "me" : "") + '"><span class="pl">' + x.place + '</span><span>' + esc(x.name) + '</span><b>' + (x.time != null ? E.fmtTime(x.time) : x.est ? "~" + E.fmtTime(x.est) : "—") + '</b></li>'; }).join("") + '</ol>' +
        '<p class="reward">' + (res.money ? "+" + fmt(res.money) : "Ödül yok") + ' · +' + res.rep + ' itibar' + (res.newBest ? ' · <b>yeni rekor!</b>' : '') + '</p>' + (res.loss && res.loss.body ? '<p class="small bad">Hasar: gövde −' + res.loss.body + ', boya −' + res.loss.paint + '</p>' : '');
      setPanel(h);
    }

    // ---------- İşler (görevler ve atölye) ----------
    function startJobFromWorld(sess) {
      if (sess.scene !== "drive") { hide(); api.openJob(sess, { fps: true }); return; }
      var st = state(), pv = Wd.playerVehicle(S), job = sess.job, place = W.places.find(function (p) { return p.career === job.career; }) || panelPlace, at = place ? place.spawn : { x: S.player.x + 4, z: S.player.z, h: 0 };
      var car = null;
      if (sess.vin) { car = pv && pv.own && pv.vin === sess.vin ? pv : null; if (!car) { var ex = ownVehicle(); car = ex && ex.vin === sess.vin && Math.hypot(ex.x - S.player.x, ex.z - S.player.z) < 60 ? ex : spawnOwn(sess.vin, at); } }
      else { var vm = E.models[sess.vehicleModelId]; car = spawnRental(vm, at, "Kiralık çekici"); car.inst.paint = "#e07b00"; }
      if (Wd.playerVehicle(S) !== car) { if (Wd.playerVehicle(S)) { var o = Wd.playerVehicle(S); o.speed = 0; Wd.exitVehicle(W, S); } Wd.enterVehicle(S, car); }
      var bm = job.career === "cekici" ? (E.models[job.modelId] || pool[2].model) : null;
      var M = Wd.makeMission(W, S, job.career === "cekici" ? "cekici" : "sofor", { session: sess, approach: sess.approach, customer: job.customer, brokenModel: bm ? { model: bm, params: paramsFor(null, bm) } : null });
      if (M.broken) { var bv = S.vehicles.find(function (v) { return v.id === M.broken; }); if (bv) { bv.model = bm; } }
      sess.route = Object.assign({}, sess.route || {}, { targetTime: M.targetTime, comfort: job.career === "sofor", world: true });
      closePanel(); show(); msg(job.title + " · hedef " + E.fmtTime(M.targetTime)); api.save();
    }
    function missionFinished(ev) {
      var sess = ev.session; if (!sess || !state().activeJob) return;
      var pv = Wd.playerVehicle(S), dq = E.driveQuality(sess, { time: ev.time, walls: ev.walls, hbTime: ev.hbTime, offTime: ev.offTime, damage: ev.damage });
      if (pv && pv.own) pv.committed = (pv.committed || 0) + (ev.damage || 0);
      var fj = E.finishJob(state(), { quality: dq.quality, damage: ev.damage }); api.afterAction(); api.save();
      if (pv && pv.rental && sess.rental) { setTimeout(function () { if (Wd.playerVehicle(S) === pv && Math.abs(pv.speed) < 4) {} }, 0); pv.label = "Kiralık çekici (iade)"; }
      var stars = ""; for (var i = 1; i <= 5; i++) stars += '<span class="' + (i <= fj.stars ? "" : "off") + '">★</span>';
      setPanel('<h2>' + (fj.perfect ? "Kusursuz iş" : fj.success ? "Teslim edildi" : "Zor teslimat") + '</h2><p class="muted">' + esc(sess.job.title) + ' · ' + esc(sess.job.customer) + '</p><div class="stars">' + stars + '</div>' +
        '<p>Süren <b>' + E.fmtTime(ev.time) + '</b> · hedef ' + E.fmtTime(ev.targetTime) + ' · konfor %' + Math.round(dq.comfort * 100) + (ev.walls ? ' (' + ev.walls + ' çarpma)' : '') + '</p><p class="small muted">' + esc(fj.text) + '</p>' +
        '<p class="reward">' + (fj.money >= 0 ? "+" : "") + fmt(fj.money) + (fj.tip ? ' <small>(' + fmt(fj.tip) + ' bahşiş)</small>' : '') + ' · +' + fj.xp + ' XP' + (fj.levelUp ? ' · <b>seviye ' + fj.levelUp + '!</b>' : '') + '</p>' + (fj.promoted ? '<p class="promo">🎉 <b>Terfi!</b> ' + esc(fj.promoted.employer) + ' · artık <b>' + esc(fj.promoted.rankName) + '</b></p>' : ''));
    }
    function failMission(why) {
      if (!S.mission) return; Wd.abortMission(S);
      if (state().activeJob) { var ab = E.abandonJob(state()); toast(why + " " + ab.text, "warn"); api.save(); }
    }
    function returnFromJob() { show(); var pl = panelPlace; if (pl) openPlace(pl); }

    // ---------- Test kancaları ----------
    var debug = {
      S: function () { return S; }, W: function () { return W; }, view: function () { return view; },
      teleport: function (x, z, h) { var pv = Wd.playerVehicle(S); if (pv) { pv.x = x; pv.z = z; pv.heading = h || 0; pv.speed = 0; pv.vx = pv.vz = 0; } else { S.player.x = x; S.player.z = z; if (h != null) S.player.yaw = h; } view.camInit = false; return true; },
      toPlace: function (id) { var p = W.places.find(function (q) { return q.id === id; }); if (!p) return false; return debug.teleport(p.x + (p.spawn ? (p.spawn.x - p.x) * 0.15 : 0), p.z + (p.spawn ? (p.spawn.z - p.z) * 0.15 : 0), p.spawn ? p.spawn.h : 0); },
      openPlace: function (id) { var p = W.places.find(function (q) { return q.id === id; }); if (p) openPlace(p); return !!p; },
      enterOwn: function () { var v = ownVehicle(); if (!v) return false; if (Wd.playerVehicle(S)) return true; Wd.enterVehicle(S, v); return true; },
      step: function (sec, drive) { var evs = []; for (var i = 0; i < sec * 60; i++) { evs = evs.concat(Wd.stepSession(W, S, { drive: drive || {} }, 1 / 60, pool)); } evs.forEach(handleEvent); return { events: evs.map(function (e) { return e.type; }), mission: S.mission ? { stage: S.mission.stage, t: S.mission.t } : null, race: S.race ? Wd.racePosition(S) : null }; },
      finishMissionStage: function () { var M = S.mission; if (!M) return false; var st = M.stages[M.stage], pv = Wd.playerVehicle(S); pv.x = st.x; pv.z = st.z; pv.speed = 0; pv.vx = pv.vz = 0; return debug.step(1.6, { brake: 1 }); },
      state: function () { var pv = Wd.playerVehicle(S); return { mode: S.player.mode, x: pv ? pv.x : S.player.x, z: pv ? pv.z : S.player.z, vehicles: S.vehicles.length, peds: S.peds.length, wanted: S.wanted.stars, mission: !!S.mission, race: !!S.race, own: ownVehicle() ? ownVehicle().vin : null, hour: clockHour(), carObjs: Object.keys(view.carObjs).length }; },
      mp: function () { return mp ? mp.debug : null; },
      enter: function (id) { var p = W.places.find(function (q) { return q.id === id; }); if (!p) return false; var pv0 = Wd.playerVehicle(S); if (pv0) Wd.exitVehicle(W, S); S.player.x = p.x; S.player.z = p.z; enterRoom(p); return !!view.room; },
      room: function () { var r = view.room; return r ? { type: r.type, place: r.place.id, x: r.player.x, z: r.player.z, points: r.points.map(function (q) { return { kind: q.kind, x: q.x, z: q.z, rob: !!q.rob }; }), near: (r.nearestPoint() || {}).kind || null, npcs: r.npcs.length, scared: r.scared > 0 } : null; },
      roomGo: function (kind) { var r = view.room, q = r && r.points.find(function (x) { return x.kind === kind || (kind === "rob" && x.rob); }); if (!q) return false; r.player.x = q.x; r.player.z = q.z; return true; },
      rob: function (sec) { var r = view.room; if (!r) return null; view.keys.r = true; for (var i = 0; i < sec * 30; i++) roomFrame({}, 1 / 30); view.keys.r = false; roomFrame({}, 1 / 30); return { wanted: S.wanted.stars, crime: crime(), balance: state().balance }; },
      interactRoom: function () { roomInteract(); return true; },
      interact: function () { interact(); return !$("#wPanel").hidden; }, ui: function () { return { interactN: ui.interactN || 0, panelKind: ui.panelKind, phone: ui.phone }; },
      rentCraft: function (place, id) { panelPlace = W.places.find(function (q) { return q.id === place; }); openPlace(panelPlace); var b = document.querySelector('#wPanel [data-wact="rent-craft"][data-id="' + id + '"]'); if (b) b.click(); var v = Wd.playerVehicle(S); return v ? { kind: v.p.kind, craft: v.p.craft, x: v.x, z: v.z, y: v.y } : null; },
      fleet: function () { return fleet(); },
      storyState: function () { return { active: ui.story ? { i: ui.story.i, step: ui.story.step, kills: ui.story.kills, ped: ui.story.ped, car: ui.story.car } : null, done: story().done }; },
      storyStart: function (i) { storyStart(i); return !!ui.story; },
      facePed: function () { var pl = S.player, best = null, bd = 1e9; S.peds.forEach(function (p) { if (p.mode === "ko") return; var d = Math.hypot(p.x - pl.x, p.z - pl.z); if (d < bd) { bd = d; best = p; } }); if (!best) return null; pl.x = best.x - 1.0; pl.z = best.z; pl.yaw = 0; best.L = best.L; return { id: best.id, x: best.x, z: best.z }; },
      punch: function (n, follow) { var out = []; for (var i = 0; i < (n || 1); i++) { if (follow) { var tgt = S.peds.find(function (p) { return p.id === follow; }); if (tgt && tgt.mode !== "ko") { S.player.x = tgt.x - 1.0; S.player.z = tgt.z; S.player.yaw = 0; } } for (var k = 0; k < 30; k++) { var evs = Wd.stepSession(W, S, { attack: k === 0 }, 1 / 60, pool); evs.forEach(handleEvent); out = out.concat(evs.map(function (e) { return e.type; })); } } return out; },
      hurt: function (d) { S.ctx.events = []; Wd.hurtPlayer(S, d, "test"); var ev = S.ctx.events.slice(); ev.forEach(handleEvent); return S.player.hp; },
      jail: function () { return { jail: state().jail, room: view.room ? view.room.type : null, open: view.room ? !!view.room.cellOpen : null }; },
      act: function (a, id) { var bt = document.querySelector('#wPanel [data-wact="' + a + '"]' + (id ? '[data-id="' + id + '"]' : '')); if (bt) bt.click(); return !!bt; },
      openPlace2: function (id) { var p0 = W.places.find(function (q) { return q.id === id; }); openPlace(p0); return true; },
      save: function () { saveWorld(); return state().world; },
      craft: function () { var v = Wd.playerVehicle(S); return v ? { kind: v.p.kind, x: v.x, z: v.z, y: v.y || 0, speed: v.speed, wrecked: !!v.wrecked, damage: v.damage } : null; },
      police: function () { return Wd.policeUnits(S).map(function (u) { return { type: u.ai.type, x: u.x, z: u.z, y: u.y || 0 }; }); },
      exitRoom: function () { exitRoom(); return { x: S.player.x, z: S.player.z, interior: S.player.interior }; },
      inv: function () { return inv(); }, bank: function () { return bank(); }, crime: function () { return crime(); },
      carjack: function () { var pl = S.player, tv = S.vehicles.find(function (v) { return v.ai && v.ai.type === "traffic"; }); if (!tv) return false; tv.speed = 0; tv.vx = tv.vz = 0; pl.x = tv.x + 2; pl.z = tv.z; var evs = Wd.stepSession(W, S, { useCar: true }, 1 / 60, pool); evs.forEach(handleEvent); var pv = Wd.playerVehicle(S); return pv ? { stolen: !!pv.stolen, model: pv.model.id } : null; },
      setHour: function (h) { view.setHour(h); view.hourOverride = h; return h; }
    };
    function refreshOwn(vin) {
      if (!S) return; var v = S.vehicles.find(function (q) { return q.own && q.vin === vin; }), inst = E.findCar(state(), vin); if (!v || !inst) return;
      var speed = v.speed; v.inst = inst; v.p = paramsFor(inst, E.model(inst)); v.baseP = Object.assign({}, v.p); v.speed = speed; if (view) view.dropCar(v.id);
    }
    return { refreshOwn: refreshOwn, open: openWorld, show: show, hide: hide, isOpen: isOpen, exists: function () { return open; }, startJob: startJobFromWorld, returnFromJob: returnFromJob, save: saveWorld, debug: debug, refreshPanel: function () { if (panelPlace && !$("#wPanel").hidden) openPlace(panelPlace); } };
  }
  root.VVCityUI = VVCityUI;
})(typeof self !== "undefined" ? self : this);
