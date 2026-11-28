/* Velocity Vault — deniz ve hava araçlarının 3B modelleri (prosedürel).
   Yön: burun +x, yukarı +y, yanal z (arabalarla aynı). Ölçü: metre (ölçek 1).
   userData: L, W, H, rotors (y ekseninde döner), tailRotors (z), props (x), lights [kırmızı, mavi], wake (tekne köpüğü). */
(function (root) {
  "use strict";
  var T = root.THREE;
  function M(color, rough, metal, extra) { return new T.MeshStandardMaterial(Object.assign({ color: color, roughness: rough == null ? 0.5 : rough, metalness: metal || 0 }, extra || {})); }
  function box(g, w, h, d, mat, x, y, z) { var m = new T.Mesh(new T.BoxGeometry(w, h, d), mat); m.position.set(x || 0, y || 0, z || 0); m.castShadow = true; g.add(m); return m; }
  function cyl(g, r1, r2, len, mat, seg) { var m = new T.Mesh(new T.CylinderGeometry(r1, r2, len, seg || 14), mat); m.castShadow = true; g.add(m); return m; }
  var glassM = null; function glass() { return glassM || (glassM = new T.MeshStandardMaterial({ color: 0x1b2836, roughness: 0.05, metalness: 0.6, transparent: true, opacity: 0.82 })); }

  // Üstten bakış gövde çizgisi (sivri baş) → dikey ekstrüzyon
  function hull(L, Wd, H, color, bowLen) {
    var s = new T.Shape(), hl = L / 2, hw = Wd / 2, bl = bowLen || L * 0.32;
    s.moveTo(-hl, -hw * 0.92); s.lineTo(hl - bl, -hw); s.quadraticCurveTo(hl - bl * 0.25, -hw * 0.75, hl, 0); s.quadraticCurveTo(hl - bl * 0.25, hw * 0.75, hl - bl, hw); s.lineTo(-hl, hw * 0.92); s.closePath();
    var geo = new T.ExtrudeGeometry(s, { depth: H, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.12, bevelSegments: 2, curveSegments: 10 });
    geo.rotateX(-Math.PI / 2); // şekil XZ düzlemine, ekstrüzyon +y
    return new T.Mesh(geo, M(color, 0.3, 0.1));
  }
  var decals = {};
  function decal(text, color, bg) { var k = text + color + bg; if (decals[k]) return decals[k]; var c = document.createElement("canvas"); c.width = 256; c.height = 64; var x = c.getContext("2d"); if (bg) { x.fillStyle = bg; x.fillRect(0, 0, 256, 64); } x.fillStyle = color; x.font = "700 40px 'Barlow Condensed', Arial Narrow, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(text, 128, 34); var t = new T.CanvasTexture(c); decals[k] = t; return t; }
  function sideText(g, text, color, x, y, zHalf, w, h) { [-1, 1].forEach(function (s) { var m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: decal(text, color), transparent: true, depthWrite: false })); m.position.set(x, y, s * zHalf); m.rotation.y = s > 0 ? 0 : Math.PI; g.add(m); }); }
  function rail(g, x0, x1, y, z, mat) { var len = Math.abs(x1 - x0), r = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, len, 6), mat); r.rotation.z = Math.PI / 2; r.position.set((x0 + x1) / 2, y, z); g.add(r); for (var x = Math.min(x0, x1); x <= Math.max(x0, x1) + 0.01; x += Math.max(0.6, len / 6)) { var p = new T.Mesh(new T.CylinderGeometry(0.025, 0.025, 0.45, 6), mat); p.position.set(x, y - 0.22, z); g.add(p); } }
  function policeBar(g, x, y, w) {
    var bar = new T.Group(); bar.position.set(x, y, 0); g.add(bar);
    box(bar, 0.35, 0.16, w, M("#15171a"));
    var red = box(bar, 0.32, 0.2, w * 0.42, new T.MeshStandardMaterial({ color: 0xff2030, emissive: 0xff2030, emissiveIntensity: 1 }), 0, 0.04, -w * 0.25);
    var blue = box(bar, 0.32, 0.2, w * 0.42, new T.MeshStandardMaterial({ color: 0x2050ff, emissive: 0x2050ff, emissiveIntensity: 1 }), 0, 0.04, w * 0.25);
    return [red, blue];
  }

  var wakeT = null;
  function wakeTex() { // V biçimli köpük izi: kıçta yoğun, geriye doğru açılıp söner
    if (wakeT) return wakeT; var c = document.createElement("canvas"); c.width = 128; c.height = 64; var x = c.getContext("2d");
    for (var i = 0; i < 900; i++) { var u = Math.random(), sp = 0.08 + u * 0.42, v = 0.5 + (Math.random() < 0.5 ? -1 : 1) * Math.random() * sp; var a = (1 - u) * 0.5 * (1 - Math.abs(v - 0.5) / Math.max(0.01, sp) * 0.5); x.fillStyle = "rgba(255,255,255," + a.toFixed(3) + ")"; x.beginPath(); x.arc((1 - u) * 128, v * 64, 1 + Math.random() * 2.5, 0, 7); x.fill(); }
    wakeT = new T.CanvasTexture(c); return wakeT;
  }
  function boat(id, t, police) {
    var g = new T.Group(), L = t.length, Wd = t.widthM, ud = { L: L, W: Wd, H: 1, rotors: [], tailRotors: [], props: [] };
    var body = police ? "#f4f4f2" : t.color;
    if (id === "jetski") {
      var h = hull(L, Wd, 0.55, body, 1.2); h.position.y = -0.35; g.add(h);
      var deck = box(g, L * 0.55, 0.18, Wd * 0.7, M("#1b1d22", 0.8), -0.2, 0.3, 0);
      box(g, 1.1, 0.28, 0.45, M("#2a2d33", 0.7), -0.3, 0.52, 0); // sele
      var hood = box(g, 0.9, 0.35, Wd * 0.75, M(body, 0.3), 0.75, 0.38, 0); hood.rotation.z = -0.25;
      box(g, 0.08, 0.08, 0.8, M("#2a2d33"), 0.55, 0.85, 0); box(g, 0.08, 0.4, 0.08, M("#2a2d33"), 0.62, 0.65, 0);
      box(g, L * 0.95, 0.12, 0.04, M("#1d4ed8"), -0.1, 0.05, Wd / 2 + 0.06); box(g, L * 0.95, 0.12, 0.04, M("#1d4ed8"), -0.1, 0.05, -Wd / 2 - 0.06);
      box(g, 0.5, 0.06, Wd * 0.9, M("#1b1d22"), -L / 2 + 0.3, 0.12, 0); sideText(g, "DALGA", "#1b1d22", 0.4, 0.2, Wd / 2 + 0.02, 1.2, 0.3);
      ud.seat = { x: -0.35, y: 0.66, z: 0 }; ud.H = 1.1;
    } else if (id === "yat") {
      var hy = hull(L, Wd, 1.9, "#f4f4f2", 4.5); hy.position.y = -1.1; g.add(hy);
      box(g, L * 0.97, 0.35, 0.05, M("#1b2836"), -0.2, 0.15, Wd / 2 + 0.1); box(g, L * 0.97, 0.35, 0.05, M("#1b2836"), -0.2, 0.15, -Wd / 2 - 0.1);
      box(g, L * 0.86, 0.1, Wd * 0.94, M("#c9a66b", 0.6), -0.6, 0.86, 0); // tik güverte
      var s1 = box(g, L * 0.5, 1.5, Wd * 0.78, M("#f4f4f2", 0.3), -1.2, 1.65, 0);
      box(g, L * 0.5 + 0.02, 0.55, Wd * 0.8, glass(), -1.2, 1.85, 0);
      box(g, L * 0.3, 1.1, Wd * 0.6, M("#f4f4f2", 0.3), -1.8, 2.95, 0); box(g, L * 0.3 + 0.02, 0.45, Wd * 0.62, glass(), -1.8, 3.05, 0);
      box(g, 0.1, 1.6, 0.1, M("#c9ccd1", 0.2, 0.9), -2.6, 4.2, 0); box(g, 0.6, 0.08, 1.2, M("#c9ccd1", 0.2, 0.9), -2.6, 4.6, 0);
      var chrome = M("#c9ccd1", 0.2, 0.9); [-1, 1].forEach(function (s) { rail(g, -L / 2 + 0.4, L / 2 - 3.5, 1.35, s * (Wd / 2 - 0.15), chrome); });
      sideText(g, "ALTIN KOY", "#c9a66b", L / 2 - 4.5, 0.4, Wd / 2 + 0.11, 3, 0.6);
      var radar = box(g, 1.0, 0.06, 0.2, M("#1b1d22"), -2.6, 4.75, 0); ud.radar = radar;
      ud.seat = { x: -1.3, y: 3.5, z: 0.3 }; ud.H = 5;
    } else { // sürat teknesi / polis botu
      var hs = hull(L, Wd, 1.15, body, 3); hs.position.y = -0.75; g.add(hs);
      box(g, L * 0.96, 0.22, 0.05, M(police ? "#1d3fbf" : "#c8102e"), -0.15, 0.05, Wd / 2 + 0.1); box(g, L * 0.96, 0.22, 0.05, M(police ? "#1d3fbf" : "#c8102e"), -0.15, 0.05, -Wd / 2 - 0.1);
      box(g, L * 0.7, 0.08, Wd * 0.88, M(police ? "#9aa3ad" : "#e9e6df", 0.7), -0.6, 0.48, 0);
      var ws = box(g, 0.08, 0.6, Wd * 0.8, glass(), 0.9, 0.85, 0); ws.rotation.z = 0.5;
      box(g, 1.6, 0.55, Wd * 0.5, M("#2a2d33", 0.8), -0.6, 0.78, 0); // koltuklar
      if (police) { box(g, 2.2, 1.1, Wd * 0.75, M("#f4f4f2", 0.3), -0.3, 1.1, 0); box(g, 2.22, 0.45, Wd * 0.77, glass(), -0.3, 1.3, 0); ud.lights = policeBar(g, -0.3, 1.75, Wd * 0.6); }
      var cowl = box(g, 0.55, 0.75, 0.55, M(police ? "#1d3fbf" : "#1b1d22", 0.4, 0.2), -L / 2 - 0.15, 0.55, 0); var shaft = box(g, 0.14, 0.9, 0.18, M("#2a2d33"), -L / 2 - 0.2, -0.2, 0);
      var chrome2 = M("#c9ccd1", 0.2, 0.9); [-1, 1].forEach(function (s) { rail(g, 0.8, L / 2 - 1.2, 0.95, s * (Wd / 2 - 0.2), chrome2); });
      sideText(g, police ? "SAHİL GÜVENLİK" : "MARLIN", police ? "#1d3fbf" : "#c8102e", 0.6, 0.35, Wd / 2 + 0.12, police ? 3.2 : 2.2, 0.55);
      ud.seat = { x: -0.1, y: 0.82, z: -0.45 }; ud.H = 2;
    }
    // köpük izi (pruva ve kıç) — sürüşte görünür
    var foam = new T.Mesh(new T.PlaneGeometry(L * 1.6, Wd * 2.2), new T.MeshBasicMaterial({ map: wakeTex(), color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
    foam.rotation.x = -Math.PI / 2; foam.position.set(-L * 0.55, 0.38, 0); g.add(foam); ud.wake = foam;
    g.userData = ud; return g;
  }

  function heli(id, t, police) {
    var g = new T.Group(), L = t.length, ud = { L: L, W: 2.6, H: 3.6, rotors: [], tailRotors: [], props: [] };
    var col = police ? "#1d3fbf" : t.color, bm = M(col, 0.3, 0.3), wm = M("#f4f4f2", 0.35, 0.2), dark = M("#2a2d33", 0.6, 0.4);
    var cab = new T.Mesh(new T.SphereGeometry(1.35, 20, 14), police ? wm : bm); cab.scale.set(1.75, 1.0, 0.95); cab.position.set(0.9, 1.6, 0); cab.castShadow = true; g.add(cab);
    var can = new T.Mesh(new T.SphereGeometry(1.1, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), glass()); can.scale.set(1.3, 0.95, 0.95); can.rotation.z = -1.1; can.position.set(2.2, 1.75, 0); g.add(can);
    if (police) { var stripe = box(g, 3.6, 0.35, 2.62, bm, 0.6, 1.25, 0); stripe.scale.z = 1; ud.lights = policeBar(g, 0.4, 3.0, 1.2); }
    var boom = cyl(g, 0.38, 0.18, L * 0.55, police ? wm : bm); boom.rotation.z = Math.PI / 2; boom.position.set(-L * 0.3, 1.85, 0);
    var fin = box(g, 0.9, 1.4, 0.12, police ? bm : bm, -L / 2 + 0.3, 2.4, 0); fin.rotation.z = 0.3;
    box(g, 0.7, 0.08, 1.6, police ? bm : bm, -L / 2 + 0.6, 1.9, 0);
    var tr = new T.Group(); tr.position.set(-L / 2 + 0.25, 2.5, 0.18); g.add(tr);
    box(tr, 0.16, 1.5, 0.04, dark); box(tr, 1.5, 0.16, 0.04, dark); ud.tailRotors.push(tr);
    // kızaklar
    [-1, 1].forEach(function (s) { var sk = cyl(g, 0.07, 0.07, 3.6, dark, 8); sk.rotation.z = Math.PI / 2; sk.position.set(0.8, 0.08, s * 1.05); [0, 1].forEach(function (k) { var st = cyl(g, 0.05, 0.05, 0.75, dark, 6); st.position.set(0.1 + k * 1.4, 0.45, s * 0.9); st.rotation.x = s * 0.3; }); });
    [-1, 1].forEach(function (s) { var win = new T.Mesh(new T.PlaneGeometry(1.3, 0.75), glass()); win.position.set(1.0, 1.85, s * 1.32); win.rotation.y = s > 0 ? 0 : Math.PI; g.add(win); var dr = new T.Mesh(new T.PlaneGeometry(1.0, 1.3), new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.15 })); dr.position.set(-0.3, 1.55, s * 1.33); dr.rotation.y = s > 0 ? 0 : Math.PI; g.add(dr); });
    sideText(g, police ? "POLİS" : "TC-KRT", police ? "#1d3fbf" : "#1b1d22", -L * 0.25, 1.85, 0.4, 1.6, 0.4);
    var ll = new T.Mesh(new T.SphereGeometry(0.12, 8, 6), new T.MeshBasicMaterial({ color: 0xfff6d0 })); ll.position.set(2.2, 0.75, 0); g.add(ll);
    var mast = cyl(g, 0.12, 0.12, 0.55, dark, 8); mast.position.set(0.7, 2.85, 0);
    ud.seat = { x: 1.65, y: 0.95, z: 0.42 };
    var rot = new T.Group(); rot.position.set(0.7, 3.12, 0); g.add(rot);
    var bladeM = M("#1b1d22", 0.5, 0.3);
    for (var k = 0; k < 4; k++) { var bl = new T.Mesh(new T.BoxGeometry(t.rotor / 2, 0.05, 0.32), bladeM); bl.position.x = t.rotor / 4; var arm = new T.Group(); arm.rotation.y = k * Math.PI / 2; arm.add(bl); rot.add(arm); }
    var disc = new T.Mesh(new T.CircleGeometry(t.rotor / 2, 32), new T.MeshBasicMaterial({ color: 0x15171a, transparent: true, opacity: 0, depthWrite: false, side: T.DoubleSide })); disc.rotation.x = -Math.PI / 2; rot.add(disc); ud.disc = disc;
    ud.rotors.push(rot);
    g.userData = ud; return g;
  }

  function plane(id, t) {
    var g = new T.Group(), L = t.length, span = t.span, ud = { L: L, W: span, H: 2.8, rotors: [], tailRotors: [], props: [] };
    var jet = id === "jet", bm = M(t.color, 0.3, jet ? 0.5 : 0.15), acc = M(jet ? "#c8102e" : "#1d4ed8", 0.4), dark = M("#2a2d33", 0.6, 0.4);
    var fus = cyl(g, jet ? 0.75 : 0.65, jet ? 0.5 : 0.3, L * 0.8, bm, 18); fus.rotation.z = Math.PI / 2; fus.position.set(-L * 0.05, 1.3, 0);
    var nose = new T.Mesh(new T.ConeGeometry(jet ? 0.75 : 0.65, L * (jet ? 0.25 : 0.12), 18), bm); nose.rotation.z = -Math.PI / 2; nose.position.set(L * 0.35 + L * (jet ? 0.125 : 0.06), 1.3, 0); nose.castShadow = true; g.add(nose);
    var cp = new T.Mesh(new T.SphereGeometry(0.65, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), glass()); cp.scale.set(jet ? 2.4 : 1.6, jet ? 0.8 : 1.1, jet ? 0.75 : 0.95); cp.position.set(L * (jet ? 0.22 : 0.12), jet ? 1.85 : 1.75, 0); g.add(cp);
    if (jet) {
      var ws = new T.Shape(); ws.moveTo(1.2, 0); ws.lineTo(-1.6, span / 2); ws.lineTo(-2.6, span / 2); ws.lineTo(-2.2, 0); ws.lineTo(-2.6, -span / 2); ws.lineTo(-1.6, -span / 2); ws.closePath();
      var wg = new T.ExtrudeGeometry(ws, { depth: 0.14, bevelEnabled: false }); wg.rotateX(-Math.PI / 2); var wing = new T.Mesh(wg, bm); wing.position.set(-0.4, 1.0, 0); wing.castShadow = true; g.add(wing);
      var fin = box(g, 2.0, 2.2, 0.12, acc, -L / 2 + 1.4, 2.4, 0); fin.rotation.z = 0.45;
      box(g, 1.2, 0.1, 3.6, bm, -L / 2 + 1.1, 1.4, 0);
      var noz = cyl(g, 0.5, 0.45, 0.6, dark, 14); noz.rotation.z = Math.PI / 2; noz.position.set(-L * 0.45 - 0.2, 1.3, 0);
      var flame = new T.Mesh(new T.ConeGeometry(0.42, 2.4, 14), new T.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.0, blending: T.AdditiveBlending, depthWrite: false })); flame.rotation.z = Math.PI / 2; flame.position.set(-L * 0.45 - 1.6, 1.3, 0); g.add(flame); ud.flame = flame;
      box(g, L * 0.6, 0.12, 0.04, acc, 0, 1.3, 0.78); box(g, L * 0.6, 0.12, 0.04, acc, 0, 1.3, -0.78);
    } else {
      box(g, 1.6, 0.12, span, bm, L * 0.08, 2.15, 0); // üst kanat
      [-1, 1].forEach(function (s) { var st = box(g, 0.08, 1.1, 0.08, dark, L * 0.06, 1.6, s * 1.6); st.rotation.x = s * 0.5; box(g, 1.62, 0.13, 0.4, acc, L * 0.08, 2.16, s * (span / 2 - 0.2)); });
      var fin2 = box(g, 1.3, 1.6, 0.1, acc, -L / 2 + 0.4, 2.0, 0); fin2.rotation.z = 0.35;
      box(g, 1.0, 0.08, 3.4, bm, -L / 2 + 0.5, 1.35, 0);
      box(g, L * 0.75, 0.16, 0.04, acc, -0.3, 1.2, 0.66); box(g, L * 0.75, 0.16, 0.04, acc, -0.3, 1.2, -0.66);
    }
    if (!jet) { [-1, 1].forEach(function (s) { for (var i = 0; i < 3; i++) { var w = new T.Mesh(new T.PlaneGeometry(0.42, 0.32), glass()); w.position.set(L * 0.05 - i * 0.62, 1.55, s * 0.62); w.rotation.y = s > 0 ? 0 : Math.PI; g.add(w); } }); sideText(g, "TC-MRT", "#1b1d22", -L * 0.28, 1.35, 0.56, 1.6, 0.4); }
    else sideText(g, "STINGER", "#f4f4f2", -L * 0.1, 1.05, 0.78, 2.4, 0.45);
    ud.seat = jet ? { x: L * 0.22 - 0.35, y: 1.15, z: 0 } : { x: L * 0.1, y: 1.0, z: -0.25 };
    // iniş takımı
    [[L * 0.3, 0], [-L * 0.05, 1.1], [-L * 0.05, -1.1]].forEach(function (q) { var w = new T.Mesh(new T.CylinderGeometry(0.3, 0.3, 0.18, 12), dark); w.rotation.x = Math.PI / 2; w.position.set(q[0], 0.3, q[1]); g.add(w); var st = box(g, 0.08, 0.8, 0.08, dark, q[0], 0.7, q[1] * 0.8); });
    if (!jet) { var pr = new T.Group(); pr.position.set(L * 0.42 + 0.35, 1.3, 0); g.add(pr); box(pr, 0.06, 2.0, 0.18, dark); ud.props.push(pr); var sp = new T.Mesh(new T.ConeGeometry(0.2, 0.4, 12), M("#c9ccd1", 0.2, 0.8)); sp.rotation.z = -Math.PI / 2; sp.position.x = 0.2; pr.add(sp); }
    g.userData = ud; return g;
  }

  function build(id, opts) {
    var C = root.VVCraft, t = C.TYPES[id]; opts = opts || {};
    var g = t.kind === "boat" ? boat(id, t, opts.police || t.police) : t.kind === "heli" ? heli(id, t, opts.police || t.police) : plane(id, t);
    // seyir fenerleri (gece): sol kırmızı, sağ yeşil
    var nav = new T.Group(), ud = g.userData;
    [[0xff2a2a, -1], [0x2aff6a, 1]].forEach(function (q) { var s = new T.Mesh(new T.SphereGeometry(0.12, 8, 6), new T.MeshBasicMaterial({ color: q[0] })); s.position.set(t.kind === "plane" ? t.length * 0.08 : 0, t.kind === "plane" ? 2.2 : ud.H * 0.6, q[1] * (t.kind === "plane" ? t.span / 2 : (t.widthM / 2 + 0.05))); nav.add(s); });
    g.add(nav); ud.nav = nav;
    return g;
  }
  root.VVCraft3D = { build: build };
})(typeof self !== "undefined" ? self : this);
