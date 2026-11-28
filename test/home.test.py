# Evler: başlangıç dairesine gir (salon, yatak odası, mutfak), yatakta uyu (gün biter), TV, buzdolabı;
# satılık evi gez ve satın al; telefonda Evler; uçakta dokunmatik Yüksel/Alçal düğmeleri.
import sys, pathlib, http.server, threading, socketserver, functools
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
PORT = 8777
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
class Q(socketserver.TCPServer): allow_reuse_address = True
srv = Q(("127.0.0.1", PORT), functools.partial(H, directory=str(ROOT)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
results = []
def check(name, cond, extra=""): results.append(("PASS" if cond else "FAIL", name + (" — " + str(extra) if extra and not cond else "")))
SHOTS = "--shots" in sys.argv; OUT = "/home/claude/shots/"
D = "window.VV_DEBUG.city()"
ST = "window.VV_DEBUG.state()"
def door(pg, pid):
    pg.evaluate(f"(function(){{var d={D}, p=d.W().places.find(function(q){{return q.id==='{pid}'}}); d.teleport(p.x, p.z, p.out+Math.PI);}})()"); pg.wait_for_timeout(500)

with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"])
    for vp, label in [((1200, 700), "masaüstü"), ((390, 800), "telefon")]:
        pg = b.new_page(viewport={"width": vp[0], "height": vp[1]}, has_touch=(label == "telefon"))
        errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.route("**/three.min.js", lambda r: r.fulfill(path="/home/claude/vendor/three.min.js", content_type="application/javascript"))
        pg.goto(f"http://127.0.0.1:{PORT}/index.html"); pg.evaluate("localStorage.clear()"); pg.reload()
        pg.wait_for_selector("#world canvas", timeout=90000); pg.wait_for_timeout(2000)
        hs = pg.evaluate(f"{D}.W().places.filter(function(p){{return p.type==='home'}}).map(function(p){{return p.id}})")
        check(f"[{label}] 5 ev: başlangıç dairesi + 4 satılık", len(hs) == 5 and "ev_daire" in hs and "ev_cati" in hs, hs)
        door(pg, "ev_daire")
        check(f"[{label}] kapıda 'Başlangıç Dairen' istemi", "Dairen" in (pg.locator("#wPrompt").text_content() or ""), pg.locator("#wPrompt").text_content())
        pg.keyboard.press("e"); pg.wait_for_timeout(1500)
        r = pg.evaluate(f"{D}.room()"); kinds = set(q["kind"] for q in (r or {}).get("points", []))
        check(f"[{label}] kendi evine girilir: yatak, TV, gardırop, buzdolabı", r and r["type"] == "ev" and {"bed", "tv", "wardrobe", "fridge", "exit"} <= kinds, r)
        if SHOTS: pg.screenshot(path=OUT + f"home_{label}_daire.png")
        pg.evaluate(f"{D}.roomGo('tv')"); pg.evaluate(f"{D}.interactRoom()"); pg.wait_for_timeout(300)
        check(f"[{label}] TV: haber paneli", "Vault TV" in (pg.locator("#wPanel").text_content() or ""))
        pg.keyboard.press("Escape"); pg.wait_for_timeout(200)
        pg.evaluate(f"{D}.roomGo('fridge')"); pg.evaluate(f"{D}.interactRoom()"); pg.wait_for_timeout(200)
        check(f"[{label}] buzdolabı: hızlı koşu", pg.evaluate(f"{D}.S().player.boostT") > 60)
        day0 = pg.evaluate(f"{ST}.day")
        pg.evaluate(f"{D}.roomGo('bed')"); pg.evaluate(f"{D}.interactRoom()"); pg.wait_for_timeout(300)
        if SHOTS and label == "masaüstü":
            pg.keyboard.press("Escape"); pg.wait_for_timeout(200); pg.evaluate(f"(function(){{var r={D}.view().room; r.player.yaw=-Math.PI/2; r.player.pitch=-0.15;}})()"); pg.wait_for_timeout(1200); pg.screenshot(path=OUT + "home_bedroom.png"); pg.evaluate(f"{D}.interactRoom()"); pg.wait_for_timeout(300)
        pg.click("#wPanel [data-wact=sleep]"); pg.wait_for_timeout(400)
        check(f"[{label}] yatakta uyuyunca yeni gün başlar, evde kalırsın", pg.evaluate(f"{ST}.day") == day0 + 1 and pg.evaluate(f"{D}.room() && {D}.room().type") == "ev" and pg.evaluate(f"{ST}.hours") == 10)
        pg.evaluate(f"{D}.exitRoom()"); pg.wait_for_timeout(400)
        # satılık ev: gez + satın al
        pg.evaluate(f"{ST}.balance = 5000000")
        door(pg, "ev_cati"); pg.keyboard.press("e"); pg.wait_for_timeout(400)
        check(f"[{label}] satılık evde: gez + satın al", pg.locator("#wPanel [data-wact=home-tour]").count() == 1 and pg.locator("#wPanel [data-wact=home-buy]").count() == 1)
        pg.click("#wPanel [data-wact=home-tour]"); pg.wait_for_timeout(1500)
        check(f"[{label}] ev turu: çatı katı iç mekânı (sahibi değilsin)", pg.evaluate(f"{D}.room() && {D}.room().type") == "ev" and not pg.evaluate(f"{D}.view().room.place.owned"))
        if SHOTS: pg.evaluate(f"(function(){{var r={D}.view().room; r.player.yaw=-Math.PI/2;}})()"); pg.wait_for_timeout(1200); pg.screenshot(path=OUT + f"home_{label}_cati.png")
        pg.evaluate(f"{D}.roomGo('bed')"); pg.evaluate(f"{D}.interactRoom()"); pg.wait_for_timeout(200)
        check(f"[{label}] turda yatakta uyunamaz", pg.locator("#wPanel [data-wact=sleep]").count() == 0)
        pg.evaluate(f"{D}.exitRoom()"); pg.wait_for_timeout(300)
        bal = pg.evaluate(f"{ST}.balance"); pg.keyboard.press("e"); pg.wait_for_timeout(300); pg.click("#wPanel [data-wact=home-buy]"); pg.wait_for_timeout(300)
        st = pg.evaluate(ST)
        check(f"[{label}] çatı katı satın alındı: ikamet oldu, para düştü", "ev_cati" in st["homes"] and st["residence"] == "ev_cati" and st["balance"] == bal - 4500000, [st.get("homes"), st.get("residence")])
        pg.keyboard.press("Escape"); pg.wait_for_timeout(200)
        pg.keyboard.press("p"); pg.wait_for_timeout(300)
        check(f"[{label}] telefonda 13 uygulama", pg.locator(".papp").count() == 13)
        pg.click("#wPanel [data-wact=homes]"); pg.wait_for_timeout(250)
        check(f"[{label}] Evler uygulaması: 5 ev, GPS", pg.locator("#wPanel [data-wact=gps]").count() == 5 and "ikamet" in pg.locator("#wPanel").text_content())
        pg.keyboard.press("Escape"); pg.wait_for_timeout(200)
        if label == "telefon":
            pg.evaluate(f"(function(){{var d={D}, p=d.W().places.find(function(q){{return q.id==='havacilik'}}); d.teleport(p.x-3, p.z, 0);}})()"); pg.wait_for_timeout(300)
            pg.evaluate(f"{D}.rentCraft('havacilik','heli')"); pg.wait_for_timeout(800)
            t1 = pg.locator('.wtouch [data-touch="nitro"]').text_content(); t2 = pg.locator('.wtouch [data-touch="hb"]').text_content()
            check(f"[{label}] helikopterde dokunmatik 'Yüksel / Alçal' düğmeleri", "Yüksel" in t1 and "Alçal" in t2, [t1, t2])
            pg.dispatch_event('.wtouch [data-touch="gas"]', "pointerdown")
            for _ in range(30):
                if pg.evaluate(f"{D}.craft().y") > 2: break
                pg.evaluate(f"{D}.step(0.3, {{throttle:1}})")
            pg.dispatch_event('.wtouch [data-touch="gas"]', "pointerup")
            check(f"[{label}] gaz ile helikopter yerden kalkar", pg.evaluate(f"{D}.craft().y") > 2, pg.evaluate(f"{D}.craft()"))
        check(f"[{label}] sayfa hatası yok", not errs, errs[:3])
        pg.close()
    b.close()
for st, n in results: print(st.ljust(5), n)
print(f"\n{sum(1 for r in results if r[0]=='PASS')} geçti, {sum(1 for r in results if r[0]=='FAIL')} başarısız")
