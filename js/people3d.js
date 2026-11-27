/* Velocity Vault — 3B insan karakterleri: eklemli düşük poligonlu gövde (kalça, gövde, baş, kollar, bacaklar),
   saç / şapka / kıyafet / ten / boy çeşitleri ve yürüme-koşma-bekleme-düşme animasyonları (yordamsal).
   Yayalar, oyuncu (üçüncü şahıs kamera) ve çok oyunculu arkadaşlar bunu kullanır. Geometri ve malzemeler paylaşılır. */
(function (root) {
  "use strict";
  var T = root.THREE;
  function rng(seed) { var a = (seed >>> 0) || 1; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  var SKIN = ["#f6d5b8", "#eec39a", "#d9a376", "#b87a50", "#8d5a3b", "#5e3a24"];
  var HAIR = ["#1b1612", "#3a2416", "#6b4423", "#a7773e", "#d9b26a", "#8c8c8c", "#e8e4d8", "#7a2b1a"];
  var TOPS = ["#c8102e", "#1d4ed8", "#f2c230", "#2bb5a0", "#e8e4d8", "#6a0dad", "#1b1d22", "#ff8c00", "#0b5d3b", "#9fb3c8", "#ff3d6e", "#5c6670", "#f4f4f2", "#8c1c2b"];
  var BOTTOMS = ["#2d3340", "#1f2a44", "#3d5f80", "#1b1d22", "#6b4a2f", "#9aa3ad", "#c9a66b", "#4a4e57"];
  var SHOES = ["#15171a", "#f4f4f2", "#6b4a2f", "#c8102e", "#1d4ed8", "#9aa3ad"];
  var HAIRSTYLES = ["short", "short", "long", "bun", "cap", "bald", "beanie", "curly", "pony"];

  // ---- paylaşılan geometri / malzeme ----
  var G = null, M = {};
  function geo() {
    if (G) return G;
    G = {
      pelvis: new T.BoxGeometry(0.34, 0.16, 0.2), torso: cyl(0.2, 0.16, 0.5, 10), chestW: new T.BoxGeometry(0.42, 0.16, 0.24),
      neck: cyl(0.05, 0.055, 0.1, 8), head: new T.SphereGeometry(0.115, 14, 12), nose: new T.BoxGeometry(0.03, 0.04, 0.035), eye: new T.BoxGeometry(0.022, 0.018, 0.01),
      upperArm: cyl(0.052, 0.045, 0.29, 8, true), foreArm: cyl(0.044, 0.038, 0.27, 8, true), hand: new T.SphereGeometry(0.045, 8, 6),
      thigh: cyl(0.078, 0.062, 0.44, 8, true), shin: cyl(0.06, 0.05, 0.42, 8, true), foot: new T.BoxGeometry(0.1, 0.07, 0.24),
      hairShort: new T.SphereGeometry(0.123, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hairLong: new T.BoxGeometry(0.24, 0.26, 0.08), bun: new T.SphereGeometry(0.06, 10, 8),
      capTop: new T.SphereGeometry(0.125, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), capBrim: new T.CylinderGeometry(0.12, 0.12, 0.015, 14, 1, false, -Math.PI * 0.45, Math.PI * 0.9),
      beanie: new T.SphereGeometry(0.128, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), curl: new T.IcosahedronGeometry(0.135, 1), pony: cyl(0.035, 0.02, 0.2, 6),
      skirt: new T.CylinderGeometry(0.17, 0.26, 0.34, 12, 1, true), jacket: cyl(0.215, 0.18, 0.52, 10, true), bag: new T.BoxGeometry(0.22, 0.3, 0.12), strap: new T.BoxGeometry(0.03, 0.42, 0.03),
      shadow: new T.CircleGeometry(0.38, 16)
    };
    return G;
  }
  function cyl(rt, rb, h, seg, top) { var g = new T.CylinderGeometry(rt, rb, h, seg || 8); if (top) g.translate(0, -h / 2, 0); return g; } // "top": eklem noktası üstte
  function mat(hex, rough, kind) {
    var k = hex + (rough || 0.8) + (kind || ""); if (M[k]) return M[k];
    var m = kind === "basic" ? new T.MeshBasicMaterial({ color: hex }) : new T.MeshStandardMaterial({ color: hex, roughness: rough || 0.8, metalness: 0.02 });
    M[k] = m; return m;
  }
  var shadowMat = null;
  function shadowM() { if (!shadowMat) { var c = document.createElement("canvas"); c.width = c.height = 64; var x = c.getContext("2d"), g = x.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, "rgba(0,0,0,.45)"); g.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = g; x.fillRect(0, 0, 64, 64); shadowMat = new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false }); } return shadowMat; }

  function randomLook(seed, over) {
    var r = rng(seed * 2654435761 + 7), pick = function (a) { return a[Math.floor(r() * a.length)]; };
    var female = r() < 0.5, style = pick(HAIRSTYLES);
    if (female && (style === "bald" || style === "short") && r() < 0.7) style = pick(["long", "bun", "pony", "curly"]);
    var look = { skin: pick(SKIN), hair: pick(HAIR), style: style, top: pick(TOPS), bottom: pick(BOTTOMS), shoes: pick(SHOES), jacket: r() < 0.35 ? pick(TOPS) : null, skirt: female && r() < 0.3,
      bag: r() < 0.25, height: 0.92 + r() * 0.16, build: female ? 0.9 + r() * 0.1 : 0.98 + r() * 0.14, capColor: pick(TOPS), sleeves: r() < 0.55 };
    return Object.assign(look, over || {});
  }

  function Character(look) {
    var g = geo(), L = look, self = this; this.look = L;
    var add = function (parent, geom, m, x, y, z) { var o = new T.Mesh(geom, m); o.position.set(x || 0, y || 0, z || 0); o.castShadow = true; parent.add(o); return o; };
    var skinM = mat(L.skin, 0.7), topM = mat(L.top, 0.85), botM = mat(L.bottom, 0.9), shoeM = mat(L.shoes, 0.6), hairM = mat(L.hair, 0.95), jackM = L.jacket ? mat(L.jacket, 0.75) : null, darkM = mat("#15171a", 0.5);
    var root3 = this.root = new T.Group(), body = this.body = new T.Group(); root3.add(body);
    body.scale.set(L.build, L.height, L.build);
    var sh = new T.Mesh(g.shadow, shadowM()); sh.rotation.x = -Math.PI / 2; sh.position.y = 0.02; root3.add(sh); this.shadow = sh;
    var hips = this.hips = new T.Group(); hips.position.y = 0.92; body.add(hips);
    add(hips, g.pelvis, botM, 0, 0, 0);
    var spine = this.spine = new T.Group(); spine.position.y = 0.06; hips.add(spine);
    add(spine, g.torso, topM, 0, 0.28, 0).scale.set(1, 1, 0.62);
    add(spine, g.chestW, jackM || topM, 0, 0.46, 0);
    if (jackM) { var jk = add(spine, g.jacket, jackM, 0, 0.55, 0); jk.scale.set(1.04, 1, 0.66); }
    if (L.bag) { add(spine, g.bag, mat(L.capColor, 0.8), 0, 0.33, -0.17); [-1, 1].forEach(function (s) { add(spine, g.strap, darkM, s * 0.1, 0.36, 0.11); }); }
    add(spine, g.neck, skinM, 0, 0.6, 0);
    var head = this.head = new T.Group(); head.position.y = 0.72; spine.add(head);
    var hd = add(head, g.head, skinM, 0, 0, 0); hd.scale.set(0.92, 1.08, 1);
    add(head, g.nose, skinM, 0, -0.005, 0.11);
    [-1, 1].forEach(function (s) { add(head, g.eye, mat("#1b1612", 0.4), s * 0.04, 0.025, 0.104); });
    // saç / şapka
    if (L.style === "short") add(head, g.hairShort, hairM, 0, 0.012, -0.008);
    else if (L.style === "long") { add(head, g.hairShort, hairM, 0, 0.012, -0.008); add(head, g.hairLong, hairM, 0, -0.1, -0.075); }
    else if (L.style === "bun") { add(head, g.hairShort, hairM, 0, 0.012, -0.008); add(head, g.bun, hairM, 0, 0.1, -0.09); }
    else if (L.style === "pony") { add(head, g.hairShort, hairM, 0, 0.012, -0.008); var pn = add(head, g.pony, hairM, 0, 0.02, -0.13); pn.rotation.x = 0.5; }
    else if (L.style === "curly") { var cu = add(head, g.curl, hairM, 0, 0.035, -0.01); cu.scale.set(1, 0.85, 1); }
    else if (L.style === "cap") { var cm = mat(L.capColor, 0.7); add(head, g.capTop, cm, 0, 0.02, 0); var br = add(head, g.capBrim, cm, 0, 0.03, 0.08); br.scale.set(1, 1, 1.25); }
    else if (L.style === "beanie") add(head, g.beanie, mat(L.capColor, 0.95), 0, 0.01, 0);
    // kollar
    this.arms = [-1, 1].map(function (s) {
      var sh2 = new T.Group(); sh2.position.set(s * 0.235, 0.5, 0); spine.add(sh2);
      add(sh2, g.upperArm, L.sleeves ? (jackM || topM) : jackM || skinM, 0, 0, 0);
      var el = new T.Group(); el.position.y = -0.29; sh2.add(el);
      add(el, g.foreArm, jackM && L.sleeves ? jackM : skinM, 0, 0, 0); add(el, g.hand, skinM, 0, -0.29, 0.01);
      sh2.rotation.z = s * 0.08; return { sh: sh2, el: el, s: s };
    });
    // bacaklar
    if (L.skirt) add(hips, g.skirt, botM, 0, -0.13, 0).scale.set(1, 1, 0.8);
    this.legs = [-1, 1].map(function (s) {
      var hp = new T.Group(); hp.position.set(s * 0.1, -0.04, 0); hips.add(hp);
      add(hp, g.thigh, L.skirt ? skinM : botM, 0, 0, 0);
      var kn = new T.Group(); kn.position.y = -0.44; hp.add(kn);
      add(kn, g.shin, L.skirt ? skinM : botM, 0, 0, 0);
      var ft = add(kn, g.foot, shoeM, 0, -0.44, 0.045); return { hp: hp, kn: kn, ft: ft, s: s };
    });
    var big = [g.torso, g.chestW, g.thigh, g.shin, g.jacket, g.skirt, g.pelvis];
    root3.traverse(function (o) { if (o.isMesh) o.castShadow = big.indexOf(o.geometry) >= 0; });
    this.phase = Math.random() * 6; this.lean = 0; this.fall = 0;
  }
  // speed: m/sn yer hızı; opts: { fallen: 0..1, fallDir, wave: bool, sit }
  Character.prototype.animate = function (dt, speed, opts) {
    opts = opts || {};
    var run = speed > 3.6, walk = speed > 0.25, k = Math.min(1, dt * 10);
    this.phase += dt * (run ? 2.1 + speed * 0.95 : 1.1 + speed * 2.6);
    var p = this.phase, sw = run ? 0.95 : walk ? 0.55 * Math.min(1, speed / 1.3) : 0, A = this.arms, Lg = this.legs;
    for (var i = 0; i < 2; i++) {
      var s = i === 0 ? 1 : -1, ph = p + (i ? Math.PI : 0), si = Math.sin(ph);
      var leg = Lg[i], hipT = walk ? si * sw : 0, kneeT = walk ? Math.max(0, Math.sin(ph - 1.2)) * sw * (run ? 1.9 : 1.25) : 0.02;
      leg.hp.rotation.x += (-hipT - leg.hp.rotation.x) * k; leg.kn.rotation.x += (kneeT - leg.kn.rotation.x) * k;
      var arm = A[i], armT = walk ? Math.sin(ph + Math.PI) * sw * (run ? 1.05 : 0.8) : Math.sin(p * 0.35 + i) * 0.03;
      arm.sh.rotation.x += (-armT - arm.sh.rotation.x) * k; arm.el.rotation.x += ((run ? -1.25 : walk ? -0.3 - Math.max(0, -armT) * 0.4 : -0.12) - arm.el.rotation.x) * k;
      arm.sh.rotation.z = arm.s * (0.08 + (opts.wave && i === 1 ? 2.6 : 0));
      if (opts.wave && i === 1) arm.el.rotation.z = Math.sin(p * 3) * 0.5;
    }
    var bob = walk ? Math.abs(Math.cos(p)) * (run ? 0.07 : 0.035) : Math.sin(p * 0.4) * 0.004;
    this.hips.position.y = 0.92 + bob - (run ? 0.03 : 0);
    this.lean += ((run ? 0.22 : walk ? 0.05 : 0) - this.lean) * k; this.spine.rotation.x = this.lean;
    this.spine.rotation.y = walk ? Math.sin(p) * (run ? 0.18 : 0.08) : 0;
    this.head.rotation.y = walk ? -Math.sin(p) * 0.06 : Math.sin(p * 0.22) * 0.25;
    if (opts.still) { Lg.forEach(function (l) { l.hp.rotation.x = 0; l.kn.rotation.x = 0; }); A.forEach(function (a) { a.sh.rotation.x = 0; a.el.rotation.x = -0.15; }); this.spine.rotation.set(0, 0, 0); this.head.rotation.y = 0; this.hips.position.y = 0.92; }
    if (opts.sit) { this.hips.position.y = 0.5; Lg.forEach(function (l) { l.hp.rotation.x = -1.5; l.kn.rotation.x = 1.45; }); A.forEach(function (a, j) { a.sh.rotation.x = -0.75; a.el.rotation.x = -0.9 - (j ? Math.max(0, Math.sin(p * 0.3)) * 0.6 : 0); }); this.spine.rotation.x = 0.05; }
    if (opts.handsUp) { A.forEach(function (a) { a.sh.rotation.x += (-2.75 - a.sh.rotation.x) * k; a.sh.rotation.z = a.s * 0.35; a.el.rotation.x += (-0.5 - a.el.rotation.x) * k; }); }
    // düşme (yaya çarpması): gövde yana devrilir
    var f = opts.fallen || 0; this.fall += (f - this.fall) * Math.min(1, dt * 8);
    this.body.rotation.x = -this.fall * 1.45; this.body.position.y = this.fall * 0.12;
    if (this.fall > 0.05) { this.arms.forEach(function (a) { a.sh.rotation.z = a.s * (0.08 + 1.2 * this.fall); }, this); }
  };
  root.VVPeople = { Character: Character, randomLook: randomLook, SKIN: SKIN, TOPS: TOPS };
})(typeof self !== "undefined" ? self : this);
