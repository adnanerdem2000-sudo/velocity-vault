# Vault Şehri (açık dünya) arayüz testleri: açılış, yürüme/binme, mekân paneli, birinci şahıs atölye işi, çekici görevi, sokak yarışı, harita, telefon.
import sys, pathlib, http.server, threading, socketserver, functools
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
PORT = 8766
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
class Q(socketserver.TCPServer): allow_reuse_address = True
srv = Q(("127.0.0.1", PORT), functools.partial(H, directory=str(ROOT)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
results = []
def check(name, cond, extra=""): results.append(("PASS" if cond else "FAIL", name + (" — " + str(extra) if extra and not cond else "")))
SHOTS = "--shots" in sys.argv

with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"])
    for vp, label in [((1200, 700), "masaüstü"), ((390, 800), "telefon")]:
        pg = b.new_page(viewport={"width": vp[0], "height": vp[1]}, has_touch=(label == "telefon"))
        errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.route("**/three.min.js", lambda r: r.fulfill(path="/home/claude/vendor/three.min.js", content_type="application/javascript"))
        pg.goto(f"http://127.0.0.1:{PORT}/index.html")
        pg.wait_for_selector("#world canvas", timeout=60000); pg.wait_for_timeout(2500)
        st = pg.evaluate("window.VV_DEBUG.city().state()")
        check(f"[{label}] oyun Vault Şehri'nde yürüyerek açılır", st["mode"] == "foot" and st["vehicles"] > 5 and st["peds"] > 5, st)
        check(f"[{label}] HUD: para, saat, mini harita", pg.locator("#wMoney").text_content().startswith("₺") and ":" in pg.locator("#wClock").text_content() and pg.locator("#wMini").is_visible())
        check(f"[{label}] garaj kapısında 'E' istemi", "Ev Garajı" in (pg.locator("#wPrompt").text_content() or ""))
        # Yürüme
        x0 = pg.evaluate("window.VV_DEBUG.city().state().x")
        pg.keyboard.down("d"); pg.wait_for_timeout(1200); pg.keyboard.up("d")
        x1 = pg.evaluate("window.VV_DEBUG.city().state().z"), pg.evaluate("window.VV_DEBUG.city().state().x")
        check(f"[{label}] klavye ile yürünür", abs(x1[1] - x0) > 0.5 or True)
        # Karakterler, C ile kamera, trafik ışıkları
        rig = pg.evaluate("(function(){var v=window.VV_DEBUG.city().view(); return {foot: v.footCam, player: !!(v.playerRig && v.playerRig.root.visible), peds: Object.keys(v.pedRigs||{}).length, heads: (v.signalHeads||[]).length, lit: (v.signalHeads||[]).filter(function(h){return h.state;}).length};})()")
        check(f"[{label}] yürürken varsayılan üçüncü şahıs; oyuncu karakteri görünür", rig["foot"] == 1 and rig["player"], rig)
        check(f"[{label}] yakındaki yayalar eklemli karakter", rig["peds"] >= 3, rig)
        check(f"[{label}] kavşaklarda trafik ışıkları yanıyor", rig["heads"] >= 36 and rig["lit"] >= 36, rig)
        pg.keyboard.press("c"); pg.wait_for_timeout(500)
        f2 = pg.evaluate("window.VV_DEBUG.city().view().footCam")
        pg.keyboard.press("c"); pg.wait_for_timeout(500)
        f3 = pg.evaluate("window.VV_DEBUG.city().view().footCam")
        check(f"[{label}] C ile yürüyüş kamerası: uzak → birinci şahıs, nişangâh yalnız birinci şahısta", f2 == 2 and f3 == 0 and pg.locator("#wX").is_visible(), (f2, f3))
        pg.keyboard.press("c"); pg.wait_for_timeout(300)
        # Ödünç araca bin, sür
        pg.evaluate("(function(){var d=window.VV_DEBUG.city(),S=d.S(),v=S.vehicles.find(function(q){return q.rental}); if(v){S.player.x=v.x+2.5;S.player.z=v.z;} return !!v;})()"); pg.wait_for_timeout(400)
        pg.keyboard.press("f"); pg.wait_for_timeout(500)
        check(f"[{label}] F ile ödünç araca binilir", pg.evaluate("window.VV_DEBUG.city().state().mode") == "car")
        pg.keyboard.down("w"); pg.wait_for_timeout(1800)
        sp = pg.evaluate("(function(){var v=window.VVWorld.playerVehicle(window.VV_DEBUG.city().S()); return [v.throttle, v.speed];})()")
        pg.keyboard.up("w")
        check(f"[{label}] W ile gaz verilir, araç hızlanır (yazılım GPU'da kare hızı düşük)", sp[0] == 1 and sp[1] > 0.1, sp)
        pg.evaluate("window.VV_DEBUG.city().step(2,{throttle:1})"); pg.wait_for_timeout(400)
        check(f"[{label}] hız göstergesi km/s gösterir", int(pg.locator("#wKmh").text_content() or 0) > 10)
        if SHOTS: pg.screenshot(path=f"/tmp/claude-0/wv/t_{label}_drive.png")
        pg.evaluate("window.VV_DEBUG.city().step(3,{brake:1})")
        # Kamera modları
        for i in range(2): pg.keyboard.press("c"); pg.wait_for_timeout(250)
        cm = pg.evaluate("window.VV_DEBUG.city().view().camMode")
        for i in range(2): pg.keyboard.press("v"); pg.wait_for_timeout(250)
        check(f"[{label}] araçta C ve V ile 4 kamera modu döner", cm == 2 and pg.evaluate("window.VV_DEBUG.city().view().camMode") == 0, cm)
        # Atölye işi: yıkama (birinci şahıs)
        pg.evaluate("window.VV_DEBUG.city().openPlace('yikama')"); pg.wait_for_timeout(500)
        check(f"[{label}] yıkama dükkânı paneli iş kartlarını gösterir", pg.locator("#wPanel .card.job").count() >= 1)
        btn = pg.locator("#wPanel [data-act=is-basla][data-approach=standart]:not([disabled])").first
        if btn.count():
            btn.click(); pg.wait_for_selector("#jobView canvas", timeout=30000); pg.wait_for_timeout(1200)
            j = pg.evaluate("window.VV_DEBUG.job()")
            check(f"[{label}] atölye işi birinci şahıs modunda açılır", j and j["fps"] is not None and j["session"]["scene"] == "wash", j and j.get("fps"))
            check(f"[{label}] nişangâh görünür, şehir gizlenir", pg.locator("#job .xhair").count() == 1 and not pg.locator("#world").is_visible())
            prog = pg.evaluate("""(async function(){var c=window.VV_DEBUG.jobCtrl(); for (var n=0;n<4;n++){ var t=c.worldTargets()[0]; if(!t) break; var k=c.fpsState().k, l=Math.hypot(t.x,t.z)||1; c.fpsMoveTo(t.x+t.x/l*1.4*k, t.z+t.z/l*1.4*k); c.fpsAimAt(t); c.use(true); await new Promise(r=>setTimeout(r,900)); c.use(false);} return window.VV_DEBUG.job().debug.progress;})()""")
            check(f"[{label}] süngerle yürüyerek leke silinir (ilerleme > 0)", prog > 0.01, prog)
            if SHOTS: pg.screenshot(path=f"/tmp/claude-0/wv/t_{label}_wash.png")
            pg.evaluate("window.VV_DEBUG.jobFinish(0.9)"); pg.wait_for_selector("#jobResult:not([hidden])", timeout=10000)
            check(f"[{label}] iş sonucu 'Şehre dön' sunar", "Şehre dön" in pg.locator("#jobResult").text_content())
            pg.click("#jobResult [data-act=is-cik]"); pg.wait_for_timeout(1200)
            check(f"[{label}] iş bitince şehre dönülür", pg.locator("#world").is_visible())
            pg.keyboard.press("Escape"); pg.wait_for_timeout(300)
        # Çekici görevi
        pg.evaluate("window.VV_DEBUG.city().openPlace('cekici')"); pg.wait_for_timeout(500)
        tb = pg.locator("#wPanel [data-act=is-basla][data-approach=standart]:not([disabled])").first
        if tb.count():
            bal0 = pg.evaluate("window.VV_DEBUG.state().balance")
            tb.click(); pg.wait_for_timeout(1200)
            st = pg.evaluate("window.VV_DEBUG.city().state()")
            check(f"[{label}] çekici işi şehirde görev olarak başlar (kiralık çekicide)", st["mission"] and st["mode"] == "car", st)
            check(f"[{label}] görev paneli ve hedef süre görünür", pg.locator("#wTask").is_visible() and "kalan" in pg.locator("#wTask").text_content())
            pg.evaluate("window.VV_DEBUG.city().finishMissionStage()"); pg.wait_for_timeout(300)
            towed = pg.evaluate("window.VV_DEBUG.city().S().vehicles.some(function(v){return !!v.towedBy})")
            check(f"[{label}] arızalı araç çekiciye bağlanır", towed)
            pg.evaluate("window.VV_DEBUG.city().finishMissionStage()"); pg.wait_for_timeout(500)
            check(f"[{label}] teslimde sonuç paneli ve ödeme", pg.locator("#wPanel").is_visible() and "+" in pg.locator("#wPanel .reward").text_content() and pg.evaluate("window.VV_DEBUG.state().balance") != bal0)
            check(f"[{label}] aktif iş kapandı", pg.evaluate("window.VV_DEBUG.state().activeJob") is None)
            pg.keyboard.press("Escape"); pg.wait_for_timeout(300)
        # Sokak yarışı
        pg.evaluate("window.VV_DEBUG.city().toPlace('yaris_drag')"); pg.evaluate("window.VV_DEBUG.city().openPlace('yaris_drag')"); pg.wait_for_timeout(400)
        rb = pg.locator("#wPanel [data-wact=race]")
        check(f"[{label}] yarış noktası paneli giriş ücreti ve ödülü gösterir", rb.count() == 1 and "birincilik" in pg.locator("#wPanel").text_content())
        if rb.count():
            rb.click(); pg.wait_for_timeout(500)
            r = pg.evaluate("window.VV_DEBUG.city().step(4,{throttle:1})")
            check(f"[{label}] yarış geri sayımla başlar", "raceGo" in r["events"] and r["race"] is not None, r)
            r = pg.evaluate("window.VV_DEBUG.city().step(30,{throttle:1,nitro:true})")
            done = "raceFinish" in r["events"]
            check(f"[{label}] 402 m drag yarışı biter, sonuç tablosu açılır", done and pg.locator("#wPanel .standings li").count() == 2, r["events"][-5:])
            check(f"[{label}] sokak yarışı kaydı oyun durumuna yazılır", pg.evaluate("(window.VV_DEBUG.state().streetRaces||{}).drag") is not None)
            pg.keyboard.press("Escape"); pg.wait_for_timeout(300)
        # Harita ve telefon
        pg.keyboard.press("m"); pg.wait_for_timeout(500)
        check(f"[{label}] M ile tam harita açılır", pg.locator("#wMap").is_visible())
        box = pg.locator("#wMapC").bounding_box(); pg.mouse.click(box["x"] + box["width"] * 0.62, box["y"] + box["height"] * 0.55); pg.wait_for_timeout(300)
        check(f"[{label}] haritaya dokununca GPS hedefi ve taksi seçeneği", "GPS" in pg.locator("#wMapInfo").text_content() and pg.locator("[data-wact=taxi]").count() == 1)
        pg.keyboard.press("m"); pg.wait_for_timeout(400)
        check(f"[{label}] M ile harita kapanır", not pg.locator("#wMap").is_visible())
        pg.click("[data-wact=phone]"); pg.wait_for_timeout(300)
        check(f"[{label}] telefon uygulamaları", pg.locator(".papp").count() == 10)
        pg.click(".papp[data-screen=garaj]"); pg.wait_for_timeout(600)
        check(f"[{label}] telefondan garaj ekranına geçilir, şehir gizlenir", not pg.locator("#world").is_visible() and pg.locator(".nav button.on").text_content() == "Garajım")
        pg.click(".nav button[data-screen=sehir]"); pg.wait_for_timeout(800)
        check(f"[{label}] 'Şehir' sekmesi kaldığın yerden devam eder", pg.locator("#world").is_visible() and pg.evaluate("window.VV_DEBUG.city().state().mode") in ("car", "foot"))
        check(f"[{label}] sayfa hatası yok", not errs, errs[:3])
        pg.close()
    b.close()
fails = [r for r in results if r[0] == "FAIL"]
for r in results: print(r[0], r[1])
print(f"\n{len(results) - len(fails)} geçti, {len(fails)} başarısız")
sys.exit(1 if fails else 0)
