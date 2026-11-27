# 3B modifiye atölyesi testleri: araç al, atölyeyi aç, sekmeler, önizleme, kilitler, uygula, performans parçası, şehirde görünüm.
import sys, pathlib, http.server, threading, socketserver, functools, json
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
PORT = 8768
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
class Q(socketserver.TCPServer): allow_reuse_address = True
srv = Q(("127.0.0.1", PORT), functools.partial(H, directory=str(ROOT)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
results = []
def check(name, cond, extra=""): results.append(("PASS" if cond else "FAIL", name + (" — " + str(extra) if extra and not cond else "")))
SHOTS = "--shots" in sys.argv
OUT = "/home/claude/shots/"

with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"])
    for vp, label in [((1280, 760), "masaüstü"), ((390, 820), "telefon")]:
        pg = b.new_page(viewport={"width": vp[0], "height": vp[1]}, has_touch=(label == "telefon"))
        errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.route("**/three.min.js", lambda r: r.fulfill(path="/home/claude/vendor/three.min.js", content_type="application/javascript"))
        pg.goto(f"http://127.0.0.1:{PORT}/index.html?ekran=pazar"); pg.wait_for_selector(".card")
        pg.evaluate("localStorage.clear()"); pg.reload(); pg.wait_for_selector(".card")
        btn = pg.locator("[data-act=al]:not([disabled])").first; btn.click(); pg.wait_for_timeout(500)
        check(f"[{label}] araç alındı", pg.evaluate("window.VV_DEBUG.state().cars.length") == 1)
        pg.click(".nav button[data-screen=modifiye]"); pg.wait_for_timeout(600)
        check(f"[{label}] Modifiye ekranında 3B atölye girişi var", pg.locator("[data-act=customs]").count() == 1)
        pg.click("[data-act=customs]"); pg.wait_for_selector("#customs .cview canvas", timeout=30000); pg.wait_for_timeout(800)
        check(f"[{label}] atölye açılır: 6 sekme, hazır paketler", pg.locator(".ctabs button").count() == 6 and pg.locator(".cpreset").count() == 6)
        bal0 = pg.evaluate("window.VV_DEBUG.state().balance")
        # Kilitli paket: JDM (sedef itibar 20)
        pg.click(".cpreset[data-preset=jdm]"); pg.wait_for_timeout(500)
        q = pg.evaluate("window.VV_DEBUG.customs().quote()")
        check(f"[{label}] JDM paketi önizlenir, fiyat hesaplanır", q["total"] > 5000 and len(q["lines"]) >= 10, q["total"])
        check(f"[{label}] itibar yetmeyen parçalar kilitli, Uygula pasif", len(q["locked"]) > 0 and pg.locator("[data-c=apply]").is_disabled())
        if SHOTS: pg.screenshot(path=OUT + f"cu_{label}_jdm.png")
        # Sokak paketi + özel renk
        pg.click("[data-c=reset]"); pg.wait_for_timeout(300)
        pg.click(".cpreset[data-preset=street]"); pg.wait_for_timeout(300)
        pg.click(".ctabs button[data-tab=boya]"); pg.wait_for_timeout(300)
        pg.click("[data-col=paint][data-v='#1d4ed8']"); pg.wait_for_timeout(200)
        pg.click("[data-col=accent][data-v='#f4f4f2']"); pg.click("[data-opt=livery][data-v=stripes]"); pg.wait_for_timeout(300)
        pg.click(".ctabs button[data-tab=jant]"); pg.wait_for_timeout(300)
        pg.click("[data-col=rimColor][data-v='#1b1d22']"); pg.click("[data-col=caliper][data-v='#f2c230']"); pg.wait_for_timeout(300)
        pg.click(".ctabs button[data-tab=kit]"); pg.wait_for_timeout(300)
        pg.click("[data-opt=wing][data-v=duck]"); pg.click("[data-opt=hood][data-v=scoop]"); pg.wait_for_timeout(300)
        pg.click(".ctabs button[data-tab=stil]"); pg.wait_for_timeout(300)
        q2 = pg.evaluate("window.VV_DEBUG.customs().quote()")
        check(f"[{label}] seçimler taslağa ve fiyata yansır", any(l["key"] == "paint" for l in q2["lines"]) and any(l["key"] == "wing" for l in q2["lines"]) and not q2["locked"], q2)
        if SHOTS: pg.screenshot(path=OUT + f"cu_{label}_street.png")
        pg.click("[data-c=apply]"); pg.wait_for_timeout(700)
        car = pg.evaluate("window.VV_DEBUG.state().cars[0]")
        bal1 = pg.evaluate("window.VV_DEBUG.state().balance")
        check(f"[{label}] Uygula: para düşer, araca işlenir", abs((bal0 - bal1) - q2["total"]) < 1 and car["paint"] == "#1d4ed8" and car["style"]["wing"] == "duck" and car["style"]["finish"] == "metallic", (bal0, bal1, q2["total"]))
        check(f"[{label}] araç geçmişine modifiye yazılır", "Modifiye atölyesi" in car["history"][-1]["event"])
        check(f"[{label}] uyguladıktan sonra bekleyen değişiklik kalmaz", pg.evaluate("window.VV_DEBUG.customs().quote().lines.length") == 0)
        # Performans parçası
        pg.click(".ctabs button[data-tab=perf]"); pg.wait_for_timeout(400)
        nparts = pg.locator("[data-part=tak]:not([disabled])").count()
        if nparts:
            pg.locator("[data-part=tak]:not([disabled])").first.click(); pg.wait_for_timeout(500)
            check(f"[{label}] performans parçası atölyeden takılır", len(pg.evaluate("window.VV_DEBUG.state().cars[0].installedParts")) == 1)
        if SHOTS: pg.screenshot(path=OUT + f"cu_{label}_perf.png")
        # Kamera açıları
        pg.click("[data-cv=side]"); pg.wait_for_timeout(500)
        if SHOTS: pg.screenshot(path=OUT + f"cu_{label}_side.png")
        pg.keyboard.press("Escape"); pg.wait_for_timeout(500)
        check(f"[{label}] Esc ile atölye kapanır", pg.locator("#customs").count() == 0)
        # Kalıcılık
        pg.reload(); pg.wait_for_selector(".card")
        check(f"[{label}] modifiye kayıtta kalır", pg.evaluate("window.VV_DEBUG.state().cars[0].style.livery") == "stripes")
        # Şehirde: araç garaj önünde, modifiyeli görünür; atölyeye şehirden giriş
        pg.click(".nav button[data-screen=sehir]"); pg.wait_for_selector("#world canvas", timeout=60000); pg.wait_for_timeout(1500)
        own = pg.evaluate("(function(){var S=window.VV_DEBUG.city().S(), v=S.vehicles.find(function(q){return q.own}); return v ? {style: v.inst.style, x: v.x, z: v.z} : null;})()")
        check(f"[{label}] şehirde kendi aracın modifiyeli haliyle çıkar", own and own["style"]["wing"] == "duck", own)
        pg.evaluate("window.VV_DEBUG.city().openPlace('tuning')"); pg.wait_for_timeout(400)
        check(f"[{label}] Turbo Garaj'da 'Modifiye atölyesine gir' düğmesi", pg.locator("#wPanel [data-wact=customs]").count() == 1)
        pg.click("#wPanel [data-wact=customs]"); pg.wait_for_selector("#customs .cview canvas", timeout=30000); pg.wait_for_timeout(600)
        check(f"[{label}] şehirden atölye açılır, şehir gizlenir", not pg.locator("#world").is_visible())
        pg.click(".ctabs button[data-tab=stil]"); pg.wait_for_timeout(200)
        pg.click("[data-opt=tint][data-v='2']"); pg.wait_for_timeout(200); pg.click("[data-c=apply]"); pg.wait_for_timeout(500)
        pg.click("[data-c=close]"); pg.wait_for_timeout(1500)
        check(f"[{label}] kapatınca şehre dönülür", pg.locator("#world").is_visible())
        t2 = pg.evaluate("(function(){var S=window.VV_DEBUG.city().S(), v=S.vehicles.find(function(q){return q.own}); return v ? v.inst.style.tint : null;})()")
        check(f"[{label}] şehirdeki araç yeni modifiyeyi hemen alır", t2 == "2", t2)
        if SHOTS:
            pg.evaluate("(function(){var d=window.VV_DEBUG.city(); d.enterOwn(); d.view().camMode=0;})()"); pg.wait_for_timeout(1800)
            pg.screenshot(path=OUT + f"cu_{label}_city.png")
        check(f"[{label}] sayfa hatası yok", not errs, errs[:3])
        pg.close()
    b.close()
fails = [r for r in results if r[0] == "FAIL"]
for r in results: print(r[0], r[1])
print(f"\n{len(results) - len(fails)} geçti, {len(fails)} başarısız")
sys.exit(1 if fails else 0)
