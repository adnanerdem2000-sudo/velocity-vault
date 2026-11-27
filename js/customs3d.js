/* Velocity Vault — 3B modifiye atölyesi: aracı döner platformda canlı önizleyerek boya, jant, body kit, stil ve
   performans parçalarını değiştir. Değişiklikler önce taslakta denenir; "Uygula" ile ödenir ve araca işlenir. */
(function (root) {
  "use strict";
  var TABS = [["hazir", "Hazır"], ["boya", "Boya"], ["jant", "Jant"], ["kit", "Body kit"], ["stil", "Stil"], ["perf", "Performans"]];
  var HEX = /^#[0-9a-f]{6}$/i;

  function open(cfg) {
    var E = cfg.E, D = cfg.D, TU = root.VVTuning, esc = cfg.esc, fmt = E.fmt, $ = function (s, r) { return (r || document).querySelector(s); };
    var state = cfg.state, cars = state.cars.filter(function (c) { return !c.isRestorationProject; });
    if (!cars.length) { cfg.toast("Modifiye için garajında sürülebilir bir araç olmalı.", "warn"); return null; }
    var inst = E.findCar(state, cfg.vin) || cars[0], tab = "hazir", draft = null, scene = null, view = "three";
    function reset() { draft = { paint: inst.paint, wheel: inst.wheel, style: TU.sanitize(inst.style) }; }
    reset();
    var ov = document.createElement("div"); ov.className = "race customs"; ov.id = "customs";
    ov.innerHTML = '<div class="cview" id="cView"><div class="cviews">' + [["three", "3/4"], ["front", "Ön"], ["side", "Yan"], ["rear", "Arka"], ["wheel", "Jant"], ["top", "Üst"]].map(function (v) { return '<button class="chip" data-cv="' + v[0] + '">' + v[1] + '</button>'; }).join("") + '</div>' +
      '<div class="cname" id="cName"></div></div><aside class="cpanel"><header class="chead"><h2>Modifiye atölyesi</h2><button class="btn sm ghost" data-c="close" aria-label="Kapat">✕</button></header>' +
      '<label class="f cpick"><span>Araç</span><select class="pick" id="cCar">' + cars.map(function (c) { var m = E.model(c); return '<option value="' + c.vin + '"' + (c.vin === inst.vin ? " selected" : "") + '>' + esc(m.brand + " " + m.model + " " + m.year) + '</option>'; }).join("") + '</select></label>' +
      '<nav class="ctabs">' + TABS.map(function (t) { return '<button data-tab="' + t[0] + '">' + t[1] + '</button>'; }).join("") + '</nav><div class="cbody" id="cBody"></div>' +
      '<footer class="cfoot" id="cFoot"></footer></aside>';
    document.body.appendChild(ov); document.body.classList.add("racing");
    if (root.VVScene3D) { scene = new root.VVScene3D({}); scene.buildCustoms(); scene.attach($("#cView")); }
    function preview() {
      if (scene) scene.setCars([Object.assign({}, inst, { paint: draft.paint, wheel: draft.wheel, style: draft.style, model: E.model(inst) })], D.brands, "studio");
      var m = E.model(inst); $("#cName").innerHTML = '<b>' + esc(m.brand + " " + m.model) + '</b><span>' + m.year + ' · ' + esc(m.trim) + '</span>';
    }
    function ctx() { return { reputation: state.reputation, paintMul: E.hooks.paintCostMul(state) }; }
    function q() { return TU.quote({ paint: inst.paint, wheel: inst.wheel, style: inst.style }, draft, ctx()); }
    function optBtns(cat) {
      var c = TU.byId[cat], cur = draft.style[cat], owned = TU.sanitize(inst.style)[cat];
      return '<div class="copt"><h4>' + esc(c.name) + '</h4><div class="cchips">' + c.opts.map(function (o) {
        var lock = o.rep > state.reputation, price = o.price ? Math.round(o.price * (cat === "finish" || cat === "livery" || cat === "roof" ? E.hooks.paintCostMul(state) : 1)) : 0;
        return '<button class="cchip' + (cur === o.id ? " on" : "") + (lock ? " lock" : "") + '" data-opt="' + cat + '" data-v="' + o.id + '"><b>' + esc(o.name) + '</b><small>' + (o.id === owned ? "takılı" : lock ? "🔒 itibar " + o.rep : price ? fmt(price) : "ücretsiz") + '</small></button>';
      }).join("") + '</div></div>';
    }
    function swatches(key, title, allowNone, noneLabel) {
      var cur = key === "paint" ? draft.paint : draft.style[key];
      return '<div class="copt"><h4>' + title + '</h4><div class="swatches cs">' + (allowNone ? '<button class="sw none' + (!cur ? " on" : "") + '" data-col="' + key + '" data-v="" title="' + (noneLabel || "Orijinal") + '">∅</button>' : '') +
        TU.PALETTE.map(function (c) { return '<button class="sw' + (cur && cur.toLowerCase() === c ? " on" : "") + '" style="background:' + c + '" data-col="' + key + '" data-v="' + c + '" aria-label="' + c + '"></button>'; }).join("") +
        '<label class="custom"><input type="color" data-colin="' + key + '" value="' + (cur && HEX.test(cur) ? cur : "#888888") + '"> özel</label></div></div>';
    }
    function body() {
      var m = E.model(inst), h = "";
      if (tab === "hazir") {
        h += '<p class="muted small">Tek dokunuşla bir stil paketi dene; beğenmezsen sıfırla. Kilitli parçalar önizlenir ama itibarın yetene kadar uygulanmaz.</p><div class="cpresets">' +
          TU.PRESETS.map(function (p) { return '<button class="cpreset" data-preset="' + p.id + '"><b>' + esc(p.name) + '</b><small>' + Object.keys(p.style).length + ' değişiklik</small></button>'; }).join("") +
          '<button class="cpreset" data-preset="stock"><b>Orijinale döndür</b><small>tüm görsel parçalar</small></button></div>';
      } else if (tab === "boya") h += swatches("paint", "Ana renk") + optBtns("finish") + swatches("accent", "İkinci renk (şerit, çift renk, ayna)", true) + optBtns("livery");
      else if (tab === "jant") h += optBtns("rim") + swatches("rimColor", "Jant rengi", true) + '<div class="copt"><h4>Jant boyu</h4><div class="cchips">' + m.compat.wheelSizes.map(function (w) { return '<button class="cchip' + (draft.wheel === w ? " on" : "") + '" data-wheel="' + w + '"><b>' + w + '"</b><small>' + (inst.wheel === w ? "takılı" : fmt(800)) + '</small></button>'; }).join("") + '</div></div>' + swatches("caliper", "Kaliper rengi", true);
      else if (tab === "kit") ["front", "side", "rear", "wing", "hood", "roof", "wide"].forEach(function (k) { h += optBtns(k); });
      else if (tab === "stil") { h += optBtns("tint") + optBtns("height") + optBtns("exhaust") + optBtns("neon"); if (draft.style.neon === "on") h += swatches("neonColor", "Neon rengi"); }
      else if (tab === "perf") {
        var s = E.effectiveStats(inst), comp = E.compatibleParts(inst, state), inv = state.partsInventory || [];
        h += '<dl class="stats cstats"><div><dt>hp</dt><dd>' + s.hp + '</dd></div><div><dt>0–100</dt><dd>' + s.accel0to100 + '</dd></div><div><dt>vmax</dt><dd>' + s.topSpeedKmh + '</dd></div><div><dt>yol/fren</dt><dd>' + s.handling + '/' + s.braking + '</dd></div></dl>';
        h += '<p class="muted small">Performans parçaları anında takılır ve ödenir; görsel taslaktan bağımsızdır.</p><div class="wlist">' + comp.map(function (p) {
          var on = inst.installedParts.indexOf(p.id) >= 0, stock = inv.indexOf(p.id) >= 0, cost = stock ? (E.hooks.laborFree(state) ? 0 : Math.round(p.price * 0.1)) : Math.round(p.price * E.hooks.partsPriceMul(state)), d = p.statDeltas, eff = [];
          if (d.hp) eff.push("+" + Math.round(d.hp * 100) + "% hp"); if (d.weightKg) eff.push((d.weightKg > 0 ? "+" : "") + d.weightKg + " kg"); if (d.handling) eff.push("+" + d.handling + " yol"); if (d.braking) eff.push("+" + d.braking + " fren"); if (d.accel) eff.push(d.accel + " sn");
          return '<div class="witem' + (on ? " hl" : "") + '"><div><b>' + esc(p.name) + '</b><span class="muted small">' + eff.join(" · ") + '</span></div>' + (on ? '<button class="btn sm ghost" data-part="sok" data-id="' + p.id + '">Sök</button>' : '<button class="btn sm" data-part="tak" data-id="' + p.id + '"' + (state.balance < cost ? " disabled" : "") + '>' + (stock ? "Depodan · " : "") + fmt(cost) + '</button>') + '</div>';
        }).join("") + '</div>';
      }
      $("#cBody").innerHTML = h;
      ov.querySelectorAll(".ctabs button").forEach(function (b) { b.classList.toggle("on", b.dataset.tab === tab); });
      foot();
    }
    function foot() {
      var qq = q(), lines = qq.lines;
      var h = '<div class="ctotal"><span>' + (lines.length ? lines.length + ' değişiklik' : 'Değişiklik yok') + '</span><b>' + fmt(qq.total) + '</b></div>';
      if (lines.length) h += '<ul class="clines">' + lines.slice(0, 6).map(function (l) { return '<li><span>' + esc(l.label) + '</span><span>' + fmt(l.price) + '</span></li>'; }).join("") + (lines.length > 6 ? '<li class="muted"><span>+' + (lines.length - 6) + ' kalem</span></li>' : '') + '</ul>';
      if (qq.locked.length) h += '<p class="small bad">🔒 ' + esc(qq.locked[0].name) + ' için itibar ' + qq.locked[0].rep + ' gerekir (sen: ' + state.reputation + ')</p>';
      h += '<div class="row"><button class="btn ghost" data-c="reset"' + (lines.length ? "" : " disabled") + '>Sıfırla</button><button class="btn" data-c="apply"' + (!lines.length || qq.locked.length || state.balance < qq.total ? " disabled" : "") + '>Uygula · ' + fmt(qq.total) + '</button></div><p class="muted small cbal">Bakiye ' + fmt(state.balance) + '</p>';
      $("#cFoot").innerHTML = h;
    }
    function setStyle(k, v) { draft.style = TU.sanitize(Object.assign({}, draft.style, (function () { var o = {}; o[k] = v; return o; })())); preview(); body(); }
    function onClick(e) {
      var b = e.target.closest("button"); if (!b || b.disabled || !ov.contains(b)) return;
      var d = b.dataset;
      if (d.c === "close") return close();
      if (d.tab) { tab = d.tab; body(); return; }
      if (d.cv) { if (scene) scene.view(d.cv); view = d.cv; return; }
      if (d.opt) { setStyle(d.opt, d.v); if (d.opt === "rim" || d.opt === "rimColor") scene && scene.view("wheel"); else if (d.opt === "rear" || d.opt === "wing" || d.opt === "exhaust") scene && scene.view("rear"); else if (d.opt === "front" || d.opt === "hood") scene && scene.view("front"); else if (d.opt === "side" || d.opt === "height" || d.opt === "livery" || d.opt === "wide") scene && scene.view("side"); else if (d.opt === "roof") scene && scene.view("top"); return; }
      if (d.col) { if (d.col === "paint") { if (d.v) { draft.paint = d.v; preview(); body(); } } else setStyle(d.col, d.v || null); return; }
      if (d.wheel) { draft.wheel = +d.wheel; preview(); body(); return; }
      if (d.preset) { var p = TU.PRESETS.find(function (x) { return x.id === d.preset; }); draft.style = TU.sanitize(d.preset === "stock" ? {} : Object.assign({}, draft.style, p.style)); preview(); body(); scene && scene.view("three"); return; }
      if (d.part) {
        var r = d.part === "tak" ? E.installPart(state, inst.vin, d.id) : E.removePart(state, inst.vin, d.id);
        if (r.ok) { cfg.toast(d.part === "tak" ? "Parça takıldı" : "Parça söküldü, depoya kondu", "ok"); cfg.save(); cfg.changed(inst); } else if (r.reason) cfg.toast(r.reason, "warn");
        body(); return;
      }
      if (d.c === "reset") { reset(); preview(); body(); return; }
      if (d.c === "apply") {
        var res = TU.apply(state, inst, draft, ctx());
        if (!res.ok) { cfg.toast(res.reason, "warn"); return; }
        cfg.toast("Modifiye tamam · " + res.lines.length + " değişiklik · " + fmt(res.cost), "ok"); cfg.save(); cfg.changed(inst); reset(); preview(); body();
        flash();
      }
    }
    function flash() { var f = document.createElement("div"); f.className = "cflash"; $("#cView").appendChild(f); setTimeout(function () { if (f.parentNode) f.parentNode.removeChild(f); }, 900); }
    function onInput(e) {
      var k = e.target.dataset && e.target.dataset.colin; if (!k || !HEX.test(e.target.value)) return;
      if (k === "paint") { draft.paint = e.target.value.toLowerCase(); preview(); foot(); } else { draft.style = TU.sanitize(Object.assign({}, draft.style, (function () { var o = {}; o[k] = e.target.value; return o; })())); preview(); foot(); }
    }
    function onChange(e) { if (e.target.id === "cCar") { inst = E.findCar(state, e.target.value) || inst; reset(); preview(); body(); } else if (e.target.dataset && e.target.dataset.colin) body(); }
    function onKey(e) { if (e.key === "Escape") { e.preventDefault(); close(); } }
    ov.addEventListener("click", onClick); ov.addEventListener("input", onInput); ov.addEventListener("change", onChange); root.addEventListener("keydown", onKey, true);
    function close() {
      root.removeEventListener("keydown", onKey, true);
      if (scene && scene.renderer) { try { scene.renderer.dispose(); } catch (er) {} }
      if (ov.parentNode) ov.parentNode.removeChild(ov); document.body.classList.remove("racing");
      if (cfg.onClose) cfg.onClose(inst);
    }
    preview(); body();
    return { close: close, draft: function () { return draft; }, quote: q, inst: function () { return inst; }, setTab: function (t) { tab = t; body(); }, scene: scene };
  }
  root.VVCustoms = { open: open };
})(typeof self !== "undefined" ? self : this);
