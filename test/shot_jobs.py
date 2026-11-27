import pathlib, http.server, threading, socketserver, functools, sys
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
class Q(socketserver.TCPServer): allow_reuse_address = True
srv = Q(("127.0.0.1", 8767), functools.partial(H, directory=str(ROOT))); threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader","--enable-webgl","--ignore-gpu-blocklist"])
    for vp, label in [((1280, 820), "desk"), ((390, 844), "phone")]:
        pg = b.new_page(viewport={"width": vp[0], "height": vp[1]}, device_scale_factor=1.5 if label == "phone" else 1)
        pg.route("**/three.min.js", lambda route: route.fulfill(path="/home/claude/vendor/three.min.js", content_type="application/javascript"))
        pg.goto("http://127.0.0.1:8767/index.html"); pg.wait_for_selector("#main .empty")
        # Biraz ilerlemiş bir kayıt: 2 araç, bazı meslek seviyeleri, bir sözleşme
        pg.evaluate("""() => { const s = window.VV_DEBUG.state(); const E = null;
          s.balance = 48250; s.reputation = 95; s.tools = ['takim'];
          s.careers = { yikama: {xp: 420, level: 3, jobs: 31, earned: 9800}, tamir: {xp: 400, level: 3, jobs: 14, earned: 9200}, galeri: {xp: 130, level: 2, jobs: 4, earned: 12290}, ekspertiz: {xp: 125, level: 2, jobs: 3, earned: 2100} };
          s.jobStats = {done: 42, failed: 5, earned: 23290, tips: 900, delivered: 1, byCareer: {yikama: 31, tamir: 9, galeri: 2}};
          s.raceStats = s.raceStats || {}; s.raceStats.races = 2; s.day = 3; s.hours = 7; s.dayStats = {earned: 640, jobs: 2};
          localStorage.setItem('velocity_vault_save', JSON.stringify(s)); }""")
        pg.reload(); pg.wait_for_selector("#main")
        # pazardan iki araç al
        pg.click(".nav button[data-screen=pazar]"); pg.wait_for_selector(".card")
        ids = pg.evaluate("[...document.querySelectorAll('[data-act=al]:not([disabled])')].map(b=>b.dataset.id).slice(0,2)")
        for i in ids: pg.click(f"[data-act=al][data-id='{i}']"); pg.wait_for_timeout(150)
        pg.click(".nav button[data-screen=isler]"); pg.wait_for_selector(".card.job")
        cb = pg.locator(".card.job [data-act=is-yap][data-id^=galeri_]").filter(has_text="Sözleşmeyi al").first
        if cb.count(): cb.click(); pg.wait_for_timeout(150)
        pg.wait_for_timeout(3600)
        pg.screenshot(path=str(ROOT / f"test/shot_isler_{label}.png"), full_page=(label == "desk"))
        if label == "desk":
            # Meslekler bölümü
            pg.evaluate("document.querySelector('.meslekler').scrollIntoView()"); pg.wait_for_timeout(200)
            pg.screenshot(path=str(ROOT / "test/shot_meslekler.png"))
            # Pazar (ekspertiz/tamir görünürlükleri) ve Modifiye (atölye hizmetleri)
            pg.click(".nav button[data-screen=pazar]"); pg.wait_for_selector(".card"); pg.wait_for_timeout(1500)
            pg.screenshot(path=str(ROOT / "test/shot_pazar_reveal.png"))
            pg.click(".nav button[data-screen=modifiye]"); pg.wait_for_selector(".stage"); pg.wait_for_timeout(1500)
            pg.screenshot(path=str(ROOT / "test/shot_atolye.png"))
            pg.click(".nav button[data-screen=isler]"); pg.wait_for_selector(".card.job")
            # Test sürüşü sahnesi
            tb = pg.locator(".card.job [data-act=is-yap][data-id^=test_]:not([disabled])").first
            if tb.count():
                tb.click(); pg.wait_for_selector("#raceView canvas"); pg.wait_for_timeout(600)
                pg.evaluate("window.VV_DEBUG.sim(3.3, {}); window.VV_DEBUG.sim(6, {throttle:1})"); pg.wait_for_timeout(400)
                pg.screenshot(path=str(ROOT / "test/shot_test_surusu.png"))
                pg.evaluate("window.VV_DEBUG.finishRace(1)"); pg.wait_for_selector("#raceResult:not([hidden])"); pg.wait_for_timeout(300)
                pg.screenshot(path=str(ROOT / "test/shot_test_sonuc.png"))
        pg.close()
    b.close()
srv.shutdown()
print("ok")
