/* Velocity Vault — çok oyunculu odalar (Vault Şehri içinde).
   Platformun "room" yeteneği kullanılır: lobi (herkes) + kodla açılan adlandırılmış odalar.
   Her oyuncu kendi aracını kendi sayfasında sürer; konumunu, aracını ve yarış ilerlemesini "presence" ile yayınlar.
   Diğer oyuncular şehirde araç (ya da yaya) olarak görünür, çarpışılabilir; oda kurucusu sokak yarışı başlatır. */
(function (root) {
  "use strict";
  var CODE_RE = /^[A-Z0-9]{4}$/;
  var COLORS = ["#e8903a", "#4fd8ff", "#ff3d6e", "#2fbf71", "#b46cff", "#ffc43c", "#ff7a3d", "#9aa3ad"];
  function clean(s, n) { return String(s == null ? "" : s).replace(/[\u0000-\u001f\u007f-\u009f­​-‏‪-‮⁠-⁯﻿]/g, "").slice(0, n || 18); }
  function prune(o) { // presence yalnız düz JSON alır: undefined alanlar atılır
    if (Array.isArray(o)) return o.map(prune);
    if (o && typeof o === "object") { var r = {}; Object.keys(o).forEach(function (k) { if (o[k] !== undefined && !(typeof o[k] === "number" && !isFinite(o[k]))) r[k] = prune(o[k]); }); return r; }
    return o;
  }
  function num(v, d) { v = +v; return isFinite(v) ? v : (d || 0); }

  function VVMultiplayer(ctx) {
    var Wd = root.VVWorld, E = ctx.E, D = ctx.D, esc = ctx.esc, $ = function (s) { return document.querySelector(s); };
    var room = null, lobbyReady = false, game = null, code = null, isHostCreator = false, nick = "", color = COLORS[0];
    var remotes = {}, lastSend = 0, raceSeq = 0, mpRace = null, chat = [], lastSay = {}, status = "bağlanıyor", hostRace = null, sayMsg = null;
    try { nick = clean(localStorage.getItem("vv_nick") || "", 16); } catch (e) {}
    if (!nick) nick = "Sürücü-" + Math.floor(1000 + Math.random() * 9000);
    var ciRaw = null; try { ciRaw = localStorage.getItem("vv_col"); } catch (e) {}
    color = ciRaw != null && +ciRaw >= 0 && +ciRaw < COLORS.length ? COLORS[+ciRaw] : COLORS[Math.floor(Math.random() * COLORS.length)];

    // ---------- Bağlantı ----------
    // Bağlantı: claude.ai'de platformun "room" yeteneği; başka yerde (GitHub Pages vb.) PeerJS ile tarayıcıdan tarayıcıya
    function setup(r) {
      room = r; status = "hazır"; lobbyReady = true;
      r.onPeers(function () { refresh(); }, function () { status = "yok"; room = null; refresh(); });
      sendLobby(); refresh();
    }
    function tryPeer() { var r = root.VVPeerRoom && root.VVPeerRoom.lobby(); if (r) setup(r); else { status = "yok"; refresh(); } }
    function connect() {
      var c = root.claude;
      if (!c || typeof c.use !== "function") { tryPeer(); return; }
      var done = false;
      setTimeout(function () { if (!done) { done = true; tryPeer(); } }, 11000);
      c.use("room").then(function (r) { if (done) return; done = true; if (r) setup(r); else tryPeer(); }, function () { if (done) return; done = true; tryPeer(); });
    }
    function sendLobby() {
      if (!room) return;
      var n = game ? game.peers().length : 0;
      room.presence({ nick: nick, col: color, room: game && amHost() ? code : null, n: n, rc: hostRace ? hostRace.id : null }).catch(function () {});
    }

    // ---------- Oda ----------
    function newCode() { var a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", s = ""; for (var i = 0; i < 4; i++) s += a[Math.floor(Math.random() * a.length)]; return s; }
    function joinRoom(c, asHost) {
      if (!room) return Promise.resolve(false);
      c = String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
      if (!CODE_RE.test(c)) { ctx.toast("Oda kodu 4 harf/rakam olmalı", "warn"); return Promise.resolve(false); }
      return leaveRoom().then(function () { return room.join("vv-" + c.toLowerCase()); }).then(function (g) {
        game = g; code = c; isHostCreator = !!asHost; raceSeq = 0; chat = []; lastSay = {};
        g.onPeers(function (ch) { onRoomPeers(ch); }, function () { ctx.msg("Oda bağlantısı koptu"); game = null; code = null; clearRemotes(); refresh(); });
        sendState(true); sendLobby(); refresh();
        ctx.msg((asHost ? "Oda kuruldu · " : "Odaya katıldın · ") + c);
        return true;
      }, function (e) { ctx.toast("Odaya girilemedi (" + ((e && e.code) || "hata") + ")", "warn"); return false; });
    }
    function leaveRoom() {
      if (!game) return Promise.resolve();
      var g = game; game = null; code = null; isHostCreator = false; hostRace = null;
      if (mpRace) abortRace("Odadan çıktın");
      clearRemotes(); sendLobby(); refresh();
      return g.leave().catch(function () {});
    }
    function members() { return game ? game.peers().filter(function (p) { return p.kind === "viewer" && p.presence && p.presence.nick; }) : []; }
    function hostPeer() {
      var ms = members(); if (!ms.length) return null;
      var hs = ms.filter(function (p) { return p.presence.host === true; }).sort(function (a, b) { return a.peer < b.peer ? -1 : 1; });
      if (hs.length) return hs[0];
      return ms.slice().sort(function (a, b) { return a.peer < b.peer ? -1 : 1; })[0];
    }
    function amHost() { var h = hostPeer(); return !!(h && h.sameTab); }

    // ---------- Yayın ----------
    function myState() {
      var S = ctx.S(), pv = Wd.playerVehicle(S), pl = S.player, o = { nick: nick, col: color, host: isHostCreator ? true : null };
      if (pv) { o.mode = "car"; o.x = Math.round(pv.x * 10) / 10; o.z = Math.round(pv.z * 10) / 10; o.h = Math.round(pv.heading * 1000) / 1000; o.vx = Math.round(pv.vx * 10) / 10; o.vz = Math.round(pv.vz * 10) / 10; o.st = Math.round(pv.steer * 100) / 100; o.y = pv.p.kind && pv.p.kind !== "car" ? Math.round((pv.y || 0) * 10) / 10 : undefined; o.pt = pv.p.kind && pv.p.kind !== "car" ? [Math.round((pv.pitch || 0) * 100) / 100, Math.round((pv.roll || 0) * 100) / 100] : undefined; o.car = { m: pv.model.id, p: pv.paint || (pv.inst && pv.inst.paint) || pv.model.visual.paletteDefault, w: pv.inst && pv.inst.wheel || undefined, s: pv.inst && pv.inst.style && root.VVTuning ? root.VVTuning.compact(pv.inst.style) : undefined }; o.dm = Math.round(pv.damage || 0); }
      else { o.mode = "foot"; o.x = Math.round(pl.x * 10) / 10; o.z = Math.round(pl.z * 10) / 10; o.h = Math.round(pl.yaw * 100) / 100; o.car = null; }
      if (amHost() && hostRace) o.rc = hostRace; else o.rc = null;
      if (mpRace) o.rp = { q: mpRace.seq, s: Math.round(mpRace.progress()), f: mpRace.fin, x: mpRace.dnf || undefined }; else o.rp = null;
      o.say = sayMsg;
      return o;
    }
    function sendState(force) {
      if (!game) return;
      var now = performance.now(); if (!force && now - lastSend < 66) return; lastSend = now;
      game.presence(prune(myState())).catch(function () {});
    }

    // ---------- Uzak oyuncular ----------
    function onRoomPeers(ch) {
      ch.left.forEach(function (p) { if (!p.sameTab && p.presence && p.presence.nick) ctx.msg(clean(p.presence.nick) + " odadan ayrıldı"); dropRemote(p.peer); });
      ch.joined.forEach(function (p) { if (!p.sameTab && p.presence && p.presence.nick) ctx.msg(clean(p.presence.nick) + " odaya katıldı"); });
      members().forEach(function (p) {
        var pr = p.presence; if (p.sameTab) return;
        // sohbet
        if (pr.say && pr.say.t && lastSay[p.peer] !== pr.say.t) { lastSay[p.peer] = pr.say.t; pushChat(clean(pr.nick), clean(pr.say.m, 120)); }
        // yarış başlatma (kurucudan)
        if (p === hostPeer() && pr.rc && pr.rc.q > raceSeq) startRace(pr.rc);
      });
      if (ch.joined.length || ch.left.length) sendLobby();
      refresh(true);
    }
    function dropRemote(peer) {
      var r = remotes[peer]; if (!r) return;
      if (r.v) Wd.removeVehicle(ctx.S(), r.v); delete remotes[peer];
    }
    function clearRemotes() { Object.keys(remotes).forEach(dropRemote); ctx.view().remoteFeet = []; }
    function syncRemotes(dt) {
      var S = ctx.S(), seen = {}, feet = [];
      members().forEach(function (p) {
        if (p.sameTab) return;
        var pr = p.presence; seen[p.peer] = true;
        var r = remotes[p.peer] || (remotes[p.peer] = { peer: p.peer });
        if (r.stamp !== p.updatedAt) { r.stamp = p.updatedAt; r.rx = num(pr.x); r.rz = num(pr.z); r.rh = num(pr.h); r.rvx = num(pr.vx); r.rvz = num(pr.vz); r.recv = performance.now(); }
        var col = /^#[0-9a-f]{6}$/i.test(pr.col || "") ? pr.col : "#4fd8ff", nm = clean(pr.nick);
        var craftId = pr.car && typeof pr.car.m === "string" && pr.car.m.indexOf("craft_") === 0 ? pr.car.m.slice(6) : null, C = Wd.Craft;
        if (craftId && C.TYPES[craftId] && pr.mode === "car") {
          if (r.v && r.key !== "craft|" + craftId) { Wd.removeVehicle(S, r.v); r.v = null; }
          if (!r.v) { r.key = "craft|" + craftId; r.v = Wd.addVehicle(S, C.params(craftId), r.rx, r.rz, r.rh, { model: C.model(craftId), remote: true, peer: p.peer, driven: true, tag: nm, tagColor: col }); r.v.rotor = 1; }
          var cv = r.v, ag = Math.min(0.5, (performance.now() - r.recv) / 1000), kc = Math.min(1, dt * 12), ctx2 = r.rx + r.rvx * ag, ctz = r.rz + r.rvz * ag;
          if (Math.hypot(ctx2 - cv.x, ctz - cv.z) > 40) { cv.x = ctx2; cv.z = ctz; } else { cv.x += (ctx2 - cv.x) * kc; cv.z += (ctz - cv.z) * kc; }
          var dh2 = r.rh - cv.heading; while (dh2 > Math.PI) dh2 -= Math.PI * 2; while (dh2 < -Math.PI) dh2 += Math.PI * 2; cv.heading += dh2 * kc;
          cv.y += (num(pr.y) - (cv.y || 0)) * kc; if (Array.isArray(pr.pt)) { cv.pitch = num(pr.pt[0]); cv.roll = num(pr.pt[1]); }
          cv.vx = r.rvx; cv.vz = r.rvz; cv.speed = Math.hypot(r.rvx, r.rvz); cv.throttle = cv.speed > 1 ? 1 : 0; cv.tag = nm; cv.tagColor = col;
          return;
        }
        var model = pr.car && E.models[pr.car.m], paint = pr.car && /^#[0-9a-f]{6}$/i.test(pr.car.p || "") ? pr.car.p : null;
        if (pr.mode === "car" && model) {
          var rStyle = root.VVTuning ? root.VVTuning.sanitize(pr.car.s) : null, rWheel = model.compat.wheelSizes.indexOf(+pr.car.w) >= 0 ? +pr.car.w : model.compat.wheelSizes[0];
          var rKey = model.id + "|" + (paint || model.visual.paletteDefault) + "|" + rWheel + "|" + JSON.stringify(rStyle);
          if (r.v && r.key !== rKey) { Wd.removeVehicle(S, r.v); r.v = null; }
          if (!r.v) { r.key = rKey; r.v = Wd.addVehicle(S, ctx.paramsFor(null, model), r.rx, r.rz, r.rh, { model: model, remote: true, peer: p.peer, driven: true, paint: paint || model.visual.paletteDefault, tag: nm, tagColor: col,
            inst: { vin: "R-" + p.peer.slice(0, 8), paint: paint || model.visual.paletteDefault, wheel: rWheel, installedParts: [], condition: { engine: 100, body: 100, interior: 100, paint: 100 }, style: rStyle } }); }
          var v = r.v, age = Math.min(0.5, (performance.now() - r.recv) / 1000);
          var tx = r.rx + r.rvx * age, tz = r.rz + r.rvz * age, k = Math.min(1, dt * 12);
          if (Math.hypot(tx - v.x, tz - v.z) > 25) { v.x = tx; v.z = tz; } else { v.x += (tx - v.x) * k; v.z += (tz - v.z) * k; }
          var dh = r.rh - v.heading; while (dh > Math.PI) dh -= Math.PI * 2; while (dh < -Math.PI) dh += Math.PI * 2; v.heading += dh * k;
          v.vx = r.rvx; v.vz = r.rvz; v.speed = Math.hypot(r.rvx, r.rvz) * (Math.cos(v.heading) * r.rvx + Math.sin(v.heading) * r.rvz >= 0 ? 1 : -1); v.steer = num(pr.st); v.damage = num(pr.dm); v.damageFront = v.damage; v.tag = nm; v.tagColor = col;
        } else {
          if (r.v) { Wd.removeVehicle(S, r.v); r.v = null; }
          if (r.fx === undefined) { r.fx = r.rx; r.fz = r.rz; }
          var kk = Math.min(1, dt * 8); r.fx += (r.rx - r.fx) * kk; r.fz += (r.rz - r.fz) * kk;
          feet.push({ id: p.peer, x: r.fx, z: r.fz, h: r.rh, nick: nm, color: col });
        }
      });
      Object.keys(remotes).forEach(function (peer) { if (!seen[peer]) dropRemote(peer); });
      ctx.view().remoteFeet = feet;
    }

    // ---------- Yarış ----------
    function startRace(rc) {
      raceSeq = rc.q;
      var W = ctx.W(), S = ctx.S(), def = W.races.find(function (d) { return d.id === rc.id; });
      if (!def) return;
      if (S.mission) { ctx.msg("Görevdesin: bu yarışa katılamadın"); return; }
      if (S.race) Wd.cleanupRace(S);
      // sıralama: odadaki herkes, sabit sıra
      var order = members().slice().sort(function (a, b) { return a.peer < b.peer ? -1 : 1; }), me = order.findIndex(function (p) { return p.sameTab; });
      if (me < 0) return;
      var pv = Wd.playerVehicle(S);
      if (!pv) pv = ctx.ensureCar(def.path.pts[0]);
      if (!pv) { ctx.msg("Yarış için araç bulunamadı"); return; }
      var res = Wd.startStreetRace(W, S, Object.assign({}, def, { opponents: 0 }), []);
      if (!res.ok) { ctx.msg(res.reason); return; }
      // ızgara yeri
      var p0 = def.path.pts[0], h = p0.heading, fx = Math.cos(h), fz = Math.sin(h), row = Math.floor(me / 2), colI = me % 2 ? 1 : -1, back = 6 + row * 9, lat = colI * (def.drag ? 3.2 : 2.4);
      pv.x = p0.x - fx * back - fz * lat; pv.z = p0.z - fz * back + fx * lat; pv.heading = h; pv.speed = 0; pv.vx = pv.vz = 0; pv.slip = 0; pv.yaw = 0;
      S.race.countdown = 5; S.race.mp = true;
      S.savedTraffic = S.savedTraffic != null ? S.savedTraffic : S.trafficTarget; S.trafficTarget = 0; S.savedPolice = S.savedPolice || S.policeModel; S.policeModel = null; S.wanted.stars = 0; S.wanted.heat = 0;
      S.vehicles = S.vehicles.filter(function (v) { return !(v.ai && (v.ai.type === "traffic" || v.ai.type === "patrol" || v.ai.type === "police")); });
      mpRace = { seq: rc.q, def: def, fin: null, n: order.length, startedAt: performance.now(), progress: function () { var R2 = S.race; if (!R2 || !R2.prog[pv.id]) return this.lastS || 0; return (this.lastS = R2.prog[pv.id].s); } };
      ctx.view().camInit = false;
      ctx.setUiRace({ def: def, vin: pv.own ? pv.vin : null, mp: true });
      ctx.closePanel(); ctx.msg("🏁 " + def.name + " · " + order.length + " oyuncu · 5 sn");
      sendState(true);
    }
    function restoreWorld() { var S = ctx.S(); if (S.savedTraffic != null) { S.trafficTarget = S.savedTraffic; S.savedTraffic = null; } if (S.savedPolice) { S.policeModel = S.savedPolice; S.savedPolice = null; } }
    function abortRace(why) { var S = ctx.S(); if (S.race && S.race.mp) Wd.cleanupRace(S); if (mpRace) { mpRace.dnf = true; mpRace.fin = null; } restoreWorld(); mpRace = null; if (why) ctx.msg(why); }
    function standings() {
      if (!mpRace) return [];
      var seq = mpRace.seq, rows = [];
      members().forEach(function (p) {
        var rp = p.sameTab ? { q: seq, s: mpRace.progress(), f: mpRace.fin, x: mpRace.dnf } : p.presence.rp;
        if (!rp || rp.q !== seq) return;
        rows.push({ me: p.sameTab, nick: clean(p.presence.nick), col: p.presence.col, s: num(rp.s), f: rp.f == null ? null : num(rp.f), dnf: !!rp.x });
      });
      rows.sort(function (a, b) { if (a.f != null && b.f != null) return a.f - b.f; if ((a.f != null) !== (b.f != null)) return a.f != null ? -1 : 1; if (a.dnf !== b.dnf) return a.dnf ? 1 : -1; return b.s - a.s; });
      return rows;
    }
    function onRaceFinish(ev) {
      var st = ctx.state(); if (!mpRace) return;
      mpRace.fin = Math.round(ev.time * 100) / 100; sendState(true);
      var rows = standings(), place = rows.filter(function (r) { return r.f != null && !r.me && r.f < mpRace.fin; }).length + 1, n = Math.max(rows.length, mpRace.n);
      var prizeDef = Object.assign({}, ev.def, { prize: n > 1 ? Math.round(ev.def.prize * Math.min(1, 0.35 + 0.2 * (n - 1)) / 50) * 50 : 0 });
      var res = Wd.applyStreetRace(st, E, prizeDef, { place: place, time: ev.time, damage: ev.damage }, ctx.uiRace() && ctx.uiRace().vin);
      ctx.afterAction(); ctx.save();
      mpRace.result = { place: place, money: res.money, rep: res.rep, time: ev.time, n: n };
      restoreWorld();
      showResults();
    }
    function showResults() {
      if (!mpRace || !mpRace.result) return;
      var r = mpRace.result, rows = standings();
      var h = '<h2>' + (r.place === 1 ? "Zafer!" : "Yarış bitti") + '</h2><p class="muted">' + esc(mpRace.def.name) + ' · çok oyunculu · ' + r.n + ' oyuncu</p><ol class="standings" id="mpStand">' + standRows(rows) + '</ol>' +
        '<p class="reward">' + r.place + '. sıra · ' + (r.money ? "+" + E.fmt(r.money) : "para ödülü yok (tek başına)") + ' · +' + r.rep + ' itibar</p><p class="muted small">Diğerleri bitirdikçe tablo güncellenir.</p>';
      ctx.setPanel(h); ctx.markPanel("mpresult");
    }
    function standRows(rows) {
      return rows.map(function (x, i) { return '<li class="' + (x.me ? "me" : "") + '"><span class="pl">' + (i + 1) + '</span><span><i class="dot" style="background:' + (/^#[0-9a-f]{6}$/i.test(x.col || "") ? x.col : "#888") + '"></i>' + esc(x.nick) + (x.me ? " (sen)" : "") + '</span><b>' + (x.f != null ? E.fmtTime(x.f) : x.dnf ? "çekildi" : (x.s / 1000).toFixed(2) + " km") + '</b></li>'; }).join("");
    }

    // ---------- Sohbet ----------
    function pushChat(who, m) { chat.push({ who: who, m: m }); if (chat.length > 30) chat.shift(); var cl = $("#mpChat"); if (cl) renderChat(cl); ctx.msg("💬 " + who + ": " + m); }
    function renderChat(cl) { cl.textContent = ""; chat.slice(-8).forEach(function (c) { var li = document.createElement("li"); var b = document.createElement("b"); b.textContent = c.who + ": "; li.appendChild(b); li.appendChild(document.createTextNode(c.m)); cl.appendChild(li); }); cl.scrollTop = 1e6; }
    function say(text) { text = clean(text, 120).trim(); if (!text || !game) return; sayMsg = { m: text, t: Date.now() }; pushChat(nick + " (sen)", text); sendState(true); }

    // ---------- Panel ----------
    function panel() {
      var h = '<h2>👥 Çok oyunculu</h2>';
      if (!room) {
        h += status === "bağlanıyor" ? '<p class="muted">Oda sunucusuna bağlanılıyor…</p>' :
          '<p>Oda bağlantısı kurulamadı. İnternet bağlantını kontrol edip sayfayı yenile.</p><p class="muted small">Tek oyunculu devam edebilirsin.</p>';
        return h;
      }
      h += '<div class="mprow"><label class="f"><span>Takma ad</span><input class="pick" id="mpNick" maxlength="16" value="' + esc(nick) + '"></label><div class="swatches mpcol">' + COLORS.map(function (c, i) { return '<button class="sw' + (c === color ? " on" : "") + '" style="background:' + c + '" data-mp="color" data-i="' + i + '" aria-label="Renk ' + (i + 1) + '"></button>'; }).join("") + '</div></div>';
      if (!game) {
        var open = room.peers().filter(function (p) { return !p.sameTab && p.presence && typeof p.presence.room === "string" && CODE_RE.test(p.presence.room); });
        h += '<div class="row"><button class="btn" data-mp="create">Oda kur</button><input class="pick mpcode" id="mpCode" maxlength="4" placeholder="KOD" autocomplete="off"><button class="btn ghost" data-mp="join">Koda katıl</button></div>';
        if (room.p2p) h += '<p class="muted small">Oda kur, çıkan 4 haneli kodu arkadaşına gönder; o da aynı sayfayı açıp “Koda katıl” desin. Bağlantı tarayıcıdan tarayıcıya kurulur (hesap gerekmez).</p>';
        else h += '<h3 class="group">Açık odalar<small>' + open.length + ' oda · şu an oyunda olanlar</small></h3><div class="wlist">' + (open.length ? open.map(function (p) { return '<div class="witem"><div><b>' + esc(clean(p.presence.nick)) + '’in odası · ' + esc(p.presence.room) + '</b><span class="muted small">' + num(p.presence.n) + ' oyuncu' + (p.presence.guest || p.guest ? ' · misafir' : '') + '</span></div><button class="btn sm" data-mp="joincode" data-code="' + esc(p.presence.room) + '">Katıl</button></div>'; }).join("") : '<p class="muted small">Şu an açık oda yok. Bir oda kur, kodu arkadaşlarına söyle.</p>') + '</div>';
        h += '<p class="muted small">Herkes kendi kaydıyla oynar; odada birbirinizi şehirde görür, yan yana gezer ve kurucunun başlattığı sokak yarışlarında yarışırsınız.</p>';
        return h;
      }
      var ms = members(), host = hostPeer(), me = amHost(), S = ctx.S(), W = ctx.W();
      h += '<div class="mpcodebig">Oda kodu <b>' + esc(code) + '</b><button class="btn sm ghost" data-mp="copy">Kopyala</button></div>';
      h += '<div class="wlist" id="mpPlayers">' + playersHtml(ms, host) + '</div>';
      if (mpRace && !mpRace.result) h += '<p class="small">Yarış sürüyor: ' + esc(mpRace.def.name) + '</p>';
      if (me) {
        h += '<h3 class="group">Yarış başlat<small>odadaki herkes ızgaraya ışınlanır · 5 sn geri sayım</small></h3><div class="mpraces">' + W.races.filter(function (d) { return !d.craft; }).map(function (d) { return '<button class="btn sm ghost" data-mp="race" data-id="' + d.id + '">' + esc(d.name) + '<small>' + (d.path.len * d.laps / 1000).toFixed(1) + ' km</small></button>'; }).join("") + '</div>';
      } else h += '<p class="muted small">Yarışı oda kurucusu (' + esc(host ? clean(host.presence.nick) : "—") + ') başlatır. Hazır olmak için bir araca bin.</p>';
      h += '<h3 class="group">Sohbet</h3><ul class="mpchat" id="mpChat"></ul><div class="row"><input class="pick" id="mpSay" maxlength="120" placeholder="Mesaj yaz…" autocomplete="off"><button class="btn sm" data-mp="say">Gönder</button></div>';
      h += '<div class="row"><button class="btn ghost" data-mp="goto">Kurucunun yanına git</button><button class="btn ghost danger" data-mp="leave">Odadan çık</button></div>';
      return h;
    }
    function playersHtml(ms, host) {
      return ms.map(function (p) {
        var pr = p.presence, S = ctx.S(), pv = Wd.playerVehicle(S), mx = pv ? pv.x : S.player.x, mz = pv ? pv.z : S.player.z;
        var d = p.sameTab ? 0 : Math.round(Math.hypot(num(pr.x) - mx, num(pr.z) - mz)), car = pr.car && E.models[pr.car.m];
        return '<div class="witem"><div><b><i class="dot" style="background:' + (/^#[0-9a-f]{6}$/i.test(pr.col || "") ? pr.col : "#888") + '"></i>' + esc(clean(pr.nick)) + (p.sameTab ? " (sen)" : "") + (p === host ? " · 👑 kurucu" : "") + (p.guest ? " · misafir" : "") + '</b><span class="muted small">' + (car ? esc(car.brand + " " + car.model) : "yaya") + (p.sameTab ? "" : " · " + d + " m uzakta") + '</span></div></div>';
      }).join("");
    }
    var panelOpen = false, lastPanelRefresh = 0;
    function open() { panelOpen = true; ctx.setPanel(panel()); ctx.markPanel("mp"); var cl = $("#mpChat"); if (cl) renderChat(cl); if (status === "bağlanıyor" && !room) connect(); }
    function refresh(soft) {
      if (!panelOpen || ctx.panelKind() !== "mp") { if (ctx.panelKind() === "mpresult") { var st = $("#mpStand"); if (st) st.innerHTML = standRows(standings()); } return; }
      if (soft) { var pl = $("#mpPlayers"); if (pl) { pl.innerHTML = playersHtml(members(), hostPeer()); return; } }
      var a = document.activeElement, keep = a && a.id && (a.id === "mpSay" || a.id === "mpNick" || a.id === "mpCode") ? { id: a.id, v: a.value } : null;
      ctx.setPanel(panel()); ctx.markPanel("mp"); var cl = $("#mpChat"); if (cl) renderChat(cl);
      if (keep) { var el = document.getElementById(keep.id); if (el) { el.value = keep.v; el.focus(); } }
    }
    function onClick(e) {
      var b = e.target.closest("[data-mp]"); if (!b || b.disabled) return false;
      var a = b.dataset.mp;
      if (a === "create") joinRoom(newCode(), true);
      else if (a === "join") { var ci = $("#mpCode"); joinRoom(ci ? ci.value : "", false); }
      else if (a === "joincode") joinRoom(b.dataset.code, false);
      else if (a === "leave") leaveRoom().then(function () { ctx.msg("Odadan çıktın"); });
      else if (a === "color") { color = COLORS[+b.dataset.i] || color; if (ctx.onColor) ctx.onColor(color); try { localStorage.setItem("vv_col", b.dataset.i); } catch (er) {} sendState(true); sendLobby(); refresh(); }
      else if (a === "copy") { try { navigator.clipboard.writeText(code); ctx.toast("Kod kopyalandı: " + code, "ok"); } catch (er) { ctx.toast("Kod: " + code); } }
      else if (a === "say") { var si = $("#mpSay"); if (si) { say(si.value); si.value = ""; si.focus(); } }
      else if (a === "race") { if (!amHost()) return true; hostRace = { q: Math.max(raceSeq, hostRace ? hostRace.q : 0) + 1, id: b.dataset.id }; sendState(true); sendLobby(); startRace(hostRace); }
      else if (a === "goto") { var hp = hostPeer(); if (hp && !hp.sameTab) { ctx.teleportNear(num(hp.presence.x), num(hp.presence.z)); ctx.closePanel(); } else ctx.msg("Kurucu sensin"); }
      return true;
    }
    function onInput(e) {
      if (e.target.id === "mpNick") { var v = clean(e.target.value, 16).trim(); if (v.length >= 2) { nick = v; try { localStorage.setItem("vv_nick", v); } catch (er) {} sendState(true); sendLobby(); } }
    }
    function onKey(e) {
      if (e.key === "Enter" && e.target && e.target.id === "mpSay") { say(e.target.value); e.target.value = ""; e.preventDefault(); return true; }
      if (e.key === "Enter" && e.target && e.target.id === "mpCode") { joinRoom(e.target.value, false); e.preventDefault(); return true; }
      return false;
    }

    // ---------- Kare ----------
    function frame(dt) {
      if (game) { syncRemotes(dt); sendState(false); }
      if (mpRace) {
        var S = ctx.S();
        if (!S.race && !mpRace.result && !mpRace.fin) { mpRace.dnf = true; restoreWorld(); sendState(true); mpRace = null; }
        else if (mpRace.result && performance.now() - mpRace.startedAt > 1000 * 60 * 8) mpRace = null;
      }
      var now = performance.now(); if (panelOpen && now - lastPanelRefresh > 1000) { lastPanelRefresh = now; refresh(true); }
    }
    function hud() { // HUD için kısa özet
      if (!game) return null;
      return { code: code, n: members().length, race: mpRace && !mpRace.result ? standings() : null };
    }
    function closed() { panelOpen = false; }

    connect();
    return {
      color: function () { return color; }, open: open, frame: frame, onClick: onClick, onInput: onInput, onKey: onKey, onRaceFinish: onRaceFinish, hud: hud, closed: closed, standings: standings,
      inRoom: function () { return !!game; }, racing: function () { return !!(mpRace && !mpRace.result); },
      debug: { join: joinRoom, leave: leaveRoom, create: function () { var c = newCode(); return joinRoom(c, true).then(function () { return c; }); }, code: function () { return code; }, members: function () { return members().map(function (p) { return { peer: p.peer, me: p.sameTab, nick: p.presence.nick, mode: p.presence.mode, host: p === hostPeer() }; }); },
        remotes: function () { return Object.keys(remotes).map(function (k) { var r = remotes[k]; return { peer: k, car: !!r.v, x: r.v ? r.v.x : r.fx, z: r.v ? r.v.z : r.fz }; }); }, startRace: function (id) { hostRace = { q: Math.max(raceSeq, hostRace ? hostRace.q : 0) + 1, id: id }; sendState(true); startRace(hostRace); return hostRace; },
        race: function () { return mpRace ? { seq: mpRace.seq, fin: mpRace.fin, result: mpRace.result || null, standings: standings() } : null; }, status: function () { return room ? "hazır" : status; }, say: say, setNick: function (n) { nick = clean(n, 16); sendState(true); } }
    };
  }
  root.VVMultiplayer = VVMultiplayer;
})(typeof self !== "undefined" ? self : this);
