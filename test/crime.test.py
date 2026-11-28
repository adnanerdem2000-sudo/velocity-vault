# Bina içleri ve suç sistemi: markete gir, alışveriş, kasa soygunu, kafe, kıyafet, banka, araç çalma, hurdacı, hızlı boya, çanta.
import sys, pathlib, http.server, threading, socketserver, functools, json
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
PORT = 8769
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
class Q(socketserver.TCPServer): allow_reuse_address = True
srv = Q(("127.0.0.1", PORT), functools.partial(H, directory=str(ROOT)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
results = []
def check(name, cond, extra=""): results.append(("PASS" if cond else "FAIL", name + (" — " + str(extra) if extra and not cond else "")))
SHOTS = "--shots" in sys.argv; OUT = "/home/claude/shots/"
D = "window.VV_DEBUG.city()"

with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"])
    for vp, label in [((1200, 700), "masaüstü"), ((390, 800), "telefon")]:
        pg = b.new_page(viewport={"width": vp[0], "height": vp[1]}, has_touch=(label == "telefon"))
        errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.route("**/three.min.js", lambda r: r.fulfill(path="/home/claude/vendor/three.min.js", content_type="application/javascript"))
        pg.goto(f"http://127.0.0.1:{PORT}/index.html"); pg.evaluate("localStorage.clear()"); pg.reload()
        pg.wait_for_selector("#world canvas", timeout=90000); pg.wait_for_timeout(2000)
        places = pg.evaluate(f"{D}.W().places.filter(function(p){{return p.type==='interior'||p.type==='chop'}}).map(function(p){{return {{id:p.id,t:p.interior||p.type}}}})")
        kinds = set(x["t"] for x in places)
        check(f"[{label}] şehirde girilebilir binalar: market, kafe, giyim, banka + hurdacı", {"market", "kafe", "giyim", "banka", "chop"} <= kinds and len(places) >= 9, places)
        mk = next(x["id"] for x in places if x["t"] == "market"); kf = next(x["id"] for x in places if x["t"] == "kafe"); gy = next(x["id"] for x in places if x["t"] == "giyim"); bk = next(x["id"] for x in places if x["t"] == "banka")
        # kapıdan E ile gir
        pg.evaluate(f"(function(){{var d={D}, p=d.W().places.find(function(q){{return q.id==='{mk}'}}); d.teleport(p.x, p.z, p.out+Math.PI);}})()"); pg.wait_for_timeout(700)
        check(f"[{label}] kapıda 'E · Market' istemi", "Market" in (pg.locator("#wPrompt").text_content() or ""))
        pg.keyboard.press("e"); pg.wait_for_timeout(1500)
        r = pg.evaluate(f"{D}.room()")
        check(f"[{label}] E ile markete girilir: iç mekân, çalışan ve müşteriler", r and r["type"] == "market" and r["npcs"] >= 3, r)
        check(f"[{label}] içeride mini harita gizli, konum adı 'İçeride'", "İçeride" in pg.locator("#wArea").text_content())
        if SHOTS: pg.screenshot(path=OUT + f"in_{label}_market.png")
        # alışveriş
        pg.evaluate(f"{D}.roomGo('shop')"); pg.wait_for_timeout(300); pg.evaluate(f"{D}.interactRoom()"); pg.wait_for_timeout(400)
        check(f"[{label}] kasada alışveriş paneli", pg.locator("#wPanel [data-wact=buy]").count() == 6)
        bal0 = pg.evaluate("window.VV_DEBUG.state().balance")
        pg.click("#wPanel [data-wact=buy][data-id=kit]"); pg.wait_for_timeout(200); pg.click("#wPanel [data-wact=buy][data-id=enerji]"); pg.wait_for_timeout(200)
        iv = pg.evaluate(f"{D}.inv()")
        check(f"[{label}] satın alınanlar çantaya girer, para düşer", iv.get("kit") == 1 and iv.get("enerji") == 1 and pg.evaluate("window.VV_DEBUG.state().balance") == bal0 - 410, iv)
        pg.keyboard.press("Escape"); pg.wait_for_timeout(300)
        # soygun
        pg.evaluate(f"{D}.roomGo('rob')"); pg.wait_for_timeout(300)
        check(f"[{label}] kasada 'R · Kasayı soy' istemi", "Kasayı soy" in (pg.locator("#wPrompt").text_content() or ""))
        bal1 = pg.evaluate("window.VV_DEBUG.state().balance")
        rr = pg.evaluate(f"{D}.rob(2)")
        check(f"[{label}] erken bırakınca soygun tamamlanmaz", rr["crime"]["robberies"] == 0 and rr["wanted"] == 0, rr)
        rr = pg.evaluate(f"{D}.rob(5)")
        check(f"[{label}] R basılı tutulunca kasa boşalır: para + 2 yıldız", rr["crime"]["robberies"] == 1 and rr["wanted"] >= 2 and rr["balance"] > bal1 + 250, rr)
        rr2 = pg.evaluate(f"{D}.rob(5)")
        check(f"[{label}] aynı kasa aynı gün ikinci kez soyulamaz", rr2["crime"]["robberies"] == 1, rr2)
        if SHOTS: pg.screenshot(path=OUT + f"in_{label}_rob.png")
        ex = pg.evaluate(f"{D}.exitRoom()")
        check(f"[{label}] çıkışta kapının önüne çıkılır, aranma sürer", ex["interior"] is None and pg.evaluate(f"{D}.S().wanted.stars") >= 2, ex)
        # kafe: kahve
        pg.evaluate(f"(function(){{var S={D}.S(); S.wanted.stars=0; S.wanted.heat=0;}})()")
        pg.evaluate("(function(){var st=window.VV_DEBUG.state(); st.hours=5;})()")
        pg.evaluate(f"{D}.enter('{kf}')"); pg.wait_for_timeout(800)
        check(f"[{label}] kafeye girilir (oturan müşteriler)", pg.evaluate(f"{D}.room().type") == "kafe")
        if SHOTS: pg.screenshot(path=OUT + f"in_{label}_kafe.png")
        pg.evaluate(f"{D}.roomGo('order')"); pg.evaluate(f"{D}.interactRoom()"); pg.wait_for_timeout(300); pg.click("#wPanel [data-wact=coffee]"); pg.wait_for_timeout(300)
        check(f"[{label}] kahve günü 1 saat uzatır, ikinci kahve kapalı", pg.evaluate("window.VV_DEBUG.state().hours") == 6 and pg.locator("#wPanel [data-wact=coffee]").is_disabled())
        pg.keyboard.press("Escape"); pg.evaluate(f"{D}.exitRoom()")
        # giyim
        pg.evaluate(f"{D}.enter('{gy}')"); pg.wait_for_timeout(800); pg.evaluate(f"{D}.roomGo('mirror')"); pg.evaluate(f"{D}.interactRoom()"); pg.wait_for_timeout(500)
        check(f"[{label}] aynada kıyafet paneli (yan panel, önizleme)", pg.locator("#wPanel.side [data-wact=fit]").count() > 20)
        pg.click("#wPanel [data-wact=fit][data-k=jacket][data-v='#c8102e']"); pg.wait_for_timeout(300); pg.click("#wPanel [data-wact=fit][data-k=style][data-v=cap]"); pg.wait_for_timeout(500)
        if SHOTS: pg.screenshot(path=OUT + f"in_{label}_giyim.png")
        pg.click("#wPanel [data-wact=fit-buy]"); pg.wait_for_timeout(400)
        of = pg.evaluate("window.VV_DEBUG.state().outfit")
        check(f"[{label}] kıyafet satın alınır ve kaydedilir", of and of.get("jacket") == "#c8102e" and of.get("style") == "cap", of)
        pg.evaluate(f"{D}.exitRoom()")
        # banka
        pg.evaluate(f"{D}.enter('{bk}')"); pg.wait_for_timeout(800); pg.evaluate(f"{D}.roomGo('bank')"); pg.evaluate(f"{D}.interactRoom()"); pg.wait_for_timeout(300)
        if SHOTS: pg.screenshot(path=OUT + f"in_{label}_banka.png")
        w0 = pg.evaluate("window.VV_DEBUG.state().balance"); pg.click("#wPanel [data-wact=dep][data-a='1000']"); pg.wait_for_timeout(300)
        check(f"[{label}] bankaya para yatırılır", pg.evaluate(f"{D}.bank().bal") == 1000 and pg.evaluate("window.VV_DEBUG.state().balance") == w0 - 1000)
        pg.keyboard.press("Escape"); pg.evaluate(f"{D}.exitRoom()")
        # araç çal, hurdacıya sat
        cj = pg.evaluate(f"{D}.carjack()")
        check(f"[{label}] F ile trafik aracı çalınır", cj and cj["stolen"], cj)
        pg.evaluate(f"(function(){{var d={D}, S=d.S(), pv=window.VVWorld.playerVehicle(S), p=d.W().places.find(function(q){{return q.id==='hurdaci'}}); pv.x=p.x; pv.z=p.z; pv.speed=0; pv.vx=pv.vz=0; S.wanted.stars=0;}})()")
        pg.evaluate(f"{D}.openPlace('hurdaci')"); pg.wait_for_timeout(400)
        b2 = pg.evaluate("window.VV_DEBUG.state().balance")
        ok = pg.locator("#wPanel [data-wact=chop]").count() == 1
        if ok: pg.click("#wPanel [data-wact=chop]"); pg.wait_for_timeout(400)
        check(f"[{label}] hurdacı çalıntı aracı alır, araç kaybolur", ok and pg.evaluate("window.VV_DEBUG.state().balance") > b2 and pg.evaluate(f"{D}.crime().sold") == 1 and pg.evaluate(f"{D}.state().mode") == "foot")
        # hızlı boya ile izini kaybettir
        pg.evaluate(f"(function(){{var d={D}, S=d.S(), v=S.vehicles.find(function(q){{return q.rental||q.own}}); window.VVWorld.enterVehicle(S, v); var p=d.W().places.find(function(q){{return q.id==='boya'}}); v.x=p.x; v.z=p.z; v.speed=0; window.VVWorld.addHeat(S, 10, v.x, v.z);}})()")
        pg.evaluate(f"{D}.openPlace('boya')"); pg.wait_for_timeout(400)
        sp = pg.locator("#wPanel [data-wact=spray]").count() == 1
        if sp: pg.click("#wPanel [data-wact=spray]"); pg.wait_for_timeout(300)
        check(f"[{label}] boyahanede hızlı boya aranmayı sıfırlar", sp and pg.evaluate(f"{D}.S().wanted.stars") == 0)
        # çanta
        pg.keyboard.press("i"); pg.wait_for_timeout(400)
        check(f"[{label}] I ile çanta açılır", pg.locator("#wPanel [data-wact=use]").count() == 2)
        pg.evaluate(f"(function(){{var pv=window.VVWorld.playerVehicle({D}.S()); pv.damage=60; pv.damageFront=60;}})()")
        pg.click("#wPanel [data-wact=use][data-id=kit]"); pg.wait_for_timeout(300)
        check(f"[{label}] tamir kiti hasarı 30 azaltır", pg.evaluate(f"window.VVWorld.playerVehicle({D}.S()).damage") == 30)
        pg.keyboard.press("Escape"); pg.wait_for_timeout(200)
        # kalıcılık
        pg.evaluate("(function(){var a=window.VV_DEBUG.state();})()"); pg.wait_for_timeout(200)
        check(f"[{label}] sayfa hatası yok", not errs, errs[:3])
        pg.close()
    b.close()
fails = [r for r in results if r[0] == "FAIL"]
for r in results: print(r[0], r[1])
print(f"\n{len(results) - len(fails)} geçti, {len(fails)} başarısız")
sys.exit(1 if fails else 0)
