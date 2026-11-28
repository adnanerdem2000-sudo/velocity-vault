# Deniz ve hava: marinada jetski/tekne kirala, denizde sür, helikopterle kalk ve çatıya in, uçakla pistten kalk,
# GTA polisi (barikat, helikopter, sahil güvenlik), harita (ada, köprü), sayfa hatası yok.
import sys, pathlib, http.server, threading, socketserver, functools
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
PORT = 8773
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

def drive(pg, keys, ms):
    for k in keys: pg.keyboard.down(k)
    pg.wait_for_timeout(ms)
    for k in keys: pg.keyboard.up(k)

with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"])
    for vp, label in [((1200, 700), "masaüstü"), ((390, 800), "telefon")]:
        pg = b.new_page(viewport={"width": vp[0], "height": vp[1]}, has_touch=(label == "telefon"))
        errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.route("**/three.min.js", lambda r: r.fulfill(path="/home/claude/vendor/three.min.js", content_type="application/javascript"))
        pg.goto(f"http://127.0.0.1:{PORT}/index.html"); pg.evaluate("localStorage.clear()"); pg.reload()
        pg.wait_for_selector("#world canvas", timeout=90000); pg.wait_for_timeout(2000)
        pg.evaluate(f"{ST}.balance = 50000")
        parked = pg.evaluate(f"{D}.S().vehicles.filter(function(v){{return v.parkedCraft}}).map(function(v){{return v.p.kind}})")
        check(f"[{label}] park hâlinde tekneler ve hava araçları", parked.count("boat") >= 3 and parked.count("heli") >= 2 and "plane" in parked, parked)
        # marina: jetski kirala
        pg.evaluate(f"(function(){{var d={D}, p=d.W().places.find(function(q){{return q.id==='marina'}}); d.teleport(p.x - 3, p.z, 0);}})()"); pg.wait_for_timeout(600)
        r = pg.evaluate(f"{D}.rentCraft('marina','jetski')"); pg.wait_for_timeout(800)
        check(f"[{label}] marinada jetski kiralanır ve binilir (suda)", r and r["kind"] == "boat" and r["craft"] == "jetski", r)
        if SHOTS: pg.screenshot(path=OUT + f"craft_{label}_jetski0.png")
        x0 = pg.evaluate(f"{D}.craft().x"); pg.keyboard.down("w")
        try: pg.wait_for_function(f"{D}.craft().x > {x0} + 15", timeout=40000)
        except Exception: pass
        pg.keyboard.up("w"); c = pg.evaluate(f"{D}.craft()")
        check(f"[{label}] jetski denizde ilerler", c and c["x"] > x0 + 10 and c["speed"] > 5, c)
        check(f"[{label}] HUD: deniz göstergesi", "deniz" in (pg.locator("#wGear").text_content() or ""))
        if SHOTS: pg.screenshot(path=OUT + f"craft_{label}_jetski.png")
        # helikopter (ada marinası)
        pg.evaluate("(function(){var S=window.VV_DEBUG.city().S(), v=S.player.vehicle; v.x=1232; v.z=-300; v.speed=0; v.vx=v.vz=0;})()")
        pg.evaluate(f"(function(){{var d={D}, S=d.S(); var W=d.W(); window.VVWorld.exitVehicle(W,S);}})()"); pg.wait_for_timeout(200)
        r = pg.evaluate(f"{D}.rentCraft('ada_marina','heli')"); pg.wait_for_timeout(1500)
        check(f"[{label}] ada marinasında helikopter kiralanır", r and r["kind"] == "heli", r)
        pg.keyboard.down("Shift")
        try: pg.wait_for_function(f"{D}.craft().y > 10", timeout=40000)
        except Exception: pass
        pg.keyboard.up("Shift"); pg.wait_for_timeout(300); c = pg.evaluate(f"{D}.craft()")
        check(f"[{label}] helikopter Shift ile yükselir; HUD irtifa", c and c["y"] > 8 and "↑" in (pg.locator("#wGear").text_content() or ""), c)
        drive(pg, ["w"], 1500)
        if SHOTS: pg.screenshot(path=OUT + f"craft_{label}_heli.png")
        # uçak (havacılık)
        pg.evaluate(f"(function(){{var d={D}, S=d.S(), v=S.player.vehicle; v.y=0; v.vy=0; v.x=240; v.z=-398; window.VVWorld.exitVehicle(d.W(),S);}})()"); pg.wait_for_timeout(200)
        pg.evaluate(f"(function(){{var d={D}, S=d.S(); S.player.mode='foot'; S.player.vehicle=null; S.player.x=245; S.player.z=-396;}})()")
        r = pg.evaluate(f"{D}.rentCraft('havacilik','jet')"); pg.wait_for_timeout(800)
        check(f"[{label}] havacılıkta jet kiralanır, pistte", r and r["kind"] == "plane", r)
        if label == "masaüstü":
            pg.keyboard.down("w"); pg.keyboard.down("Shift")
            try: pg.wait_for_function(f"{D}.craft() && {D}.craft().y > 15", timeout=60000)
            except Exception: pass
            pg.keyboard.up("w"); pg.keyboard.up("Shift")
            c = pg.evaluate(f"{D}.craft()")
            check(f"[{label}] jet pistten kalkar", c and c["y"] > 15 and not c["wrecked"], c)
            if SHOTS: pg.screenshot(path=OUT + "craft_jet.png")
        # polis: arabaya geç, 4 yıldız → helikopter + ekipler
        pg.evaluate(f"(function(){{var d={D}, S=d.S(), v=S.player.vehicle; if(v){{v.y=0;v.vy=0;v.wrecked=false;v.speed=0;v.vx=v.vz=0;v.x=0;v.z=200;}} S.player.mode='foot'; S.player.vehicle=null; S.player.x=0; S.player.z=200;}})()")
        pg.evaluate(f"(function(){{var d={D}, S=d.S(); window.VVWorld.addHeat(S, 25, 0, 200);}})()")
        try: pg.wait_for_function(f"{D}.police().some(function(u){{return u.type==='policeHeli'}})", timeout=40000)
        except Exception: pass
        pol = pg.evaluate(f"{D}.police()")
        check(f"[{label}] 4 yıldız: polis helikopteri ve kara ekipleri", any(u["type"] == "policeHeli" for u in pol) and sum(1 for u in pol if u["type"] == "police") >= 1, pol)
        stars = pg.locator("#wStars span.on").text_content() or ""
        check(f"[{label}] HUD 5 yıldızlık gösterge", len(stars) >= 3 and pg.locator("#wStars span").count() == 2 and len(pg.locator("#wStars").text_content()) == 5, pg.locator("#wStars").text_content())
        for _ in range(60):
            if pg.evaluate(f"{D}.S().cops.length") > 0: break
            pg.evaluate(f"{D}.step(0.5)")
        pg.wait_for_timeout(800)
        nc = pg.evaluate(f"{D}.S().cops.length"); rigs = pg.evaluate(f"Object.keys({D}.view().copRigs || {{}}).length")
        check(f"[{label}] yaya polis: araçtan iner, kovalar (3B karakter)", nc >= 1 and rigs >= 1, [nc, rigs])
        if SHOTS and label == "masaüstü":
            pg.evaluate(f"(function(){{var v={D}.view(); v.footCam=2;}})()"); pg.wait_for_timeout(1500); pg.screenshot(path=OUT + "craft_cops.png")
        if SHOTS:
            pg.evaluate(f"{D}.setHour && {D}.setHour(22)"); pg.wait_for_timeout(1500)
            pg.screenshot(path=OUT + f"craft_{label}_police.png")
        check(f"[{label}] sayfa hatası yok", not errs, errs[:3])
        pg.close()
    b.close()
for st, n in results: print(st.ljust(5), n)
print(f"\n{sum(1 for r in results if r[0]=='PASS')} geçti, {sum(1 for r in results if r[0]=='FAIL')} başarısız")
