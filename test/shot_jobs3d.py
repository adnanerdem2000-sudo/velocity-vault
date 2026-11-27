"""3B atölye sahnelerinin ekran görüntüleri (belgeler ve kullanıcı için)."""
import pathlib, http.server, threading, socketserver, functools, math, sys
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
class Q(socketserver.TCPServer): allow_reuse_address = True
srv = Q(("127.0.0.1", 8773), functools.partial(H, directory=str(ROOT))); threading.Thread(target=srv.serve_forever, daemon=True).start()
SEED = """() => { const s = window.VV_DEBUG.state(); s.balance = 80000; s.reputation = 120; s.tools = ['takim','kabin','dyno'];
  s.careers = { yikama:{xp:420,level:3,jobs:31,earned:9800}, tamir:{xp:400,level:3,jobs:14,earned:9200}, galeri:{xp:130,level:2,jobs:4,earned:12290}, ekspertiz:{xp:125,level:2,jobs:3,earned:2100}, boya:{xp:130,level:2,jobs:3,earned:2100}, tuning:{xp:10,level:1,jobs:1,earned:900} };
  s.raceStats = s.raceStats || {}; s.raceStats.races = 2; localStorage.setItem('velocity_vault_save', JSON.stringify(s)); }"""
def start(pg, prefix, approach="ozenli"):
    pg.click(".nav button[data-screen=isler]"); pg.wait_for_selector(".card.job")
    if pg.evaluate("window.VV_DEBUG.state().hours") < 6: pg.click("#dayBtn"); pg.wait_for_timeout(300)
    btn = None
    for pf in (prefix if isinstance(prefix, list) else [prefix]):
        cand = pg.locator(f".card.job [data-act=is-basla][data-id^={pf}_][data-approach={approach}]:not([disabled])").first
        if cand.count(): btn = cand; break
    if btn is None:
        for d in range(3):
            pg.click("#dayBtn"); pg.wait_for_timeout(300)
            for pf in (prefix if isinstance(prefix, list) else [prefix]):
                cand = pg.locator(f".card.job [data-act=is-basla][data-id^={pf}_][data-approach={approach}]:not([disabled])").first
                if cand.count(): btn = cand; break
            if btn is not None: break
    if btn is None: return False
    btn.click(); pg.wait_for_selector("#jobView canvas, #raceView canvas", timeout=20000); pg.wait_for_timeout(1500); return True
def close(pg):
    if pg.locator("#job").count(): pg.keyboard.press("Escape"); pg.wait_for_timeout(100); pg.click("[data-act=is-birak]")
    elif pg.locator("#race").count(): pg.keyboard.press("Escape"); pg.wait_for_timeout(100); pg.click("#racePause [data-act=yaris-cik]")
    pg.wait_for_timeout(300)
def visible(pg): return [t for t in pg.evaluate("window.VV_DEBUG.job().debug.targets") if t["visible"]]
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader","--enable-webgl","--ignore-gpu-blocklist"])
    only = sys.argv[1] if len(sys.argv) > 1 else None
    for vp, label in [((1280, 800), "desk"), ((390, 844), "phone")]:
        if label == "phone" and only: continue
        pg = b.new_page(viewport={"width": vp[0], "height": vp[1]}, device_scale_factor=1.5 if label == "phone" else 1)
        pg.route("**/three.min.js", lambda route: route.fulfill(path="/home/claude/vendor/three.min.js", content_type="application/javascript"))
        pg.on("pageerror", lambda e: print("PAGEERROR", e))
        pg.goto("http://127.0.0.1:8773/index.html"); pg.wait_for_selector("#main .empty")
        pg.evaluate(SEED); pg.reload(); pg.wait_for_selector("#main")
        pg.click(".nav button[data-screen=pazar]"); pg.wait_for_selector(".card")
        i = pg.evaluate("[...document.querySelectorAll('[data-act=al]:not([disabled])')].map(b=>b.dataset.id)[1]"); pg.click(f"[data-act=al][data-id='{i}']"); pg.wait_for_timeout(200)
        shots = ["wash", "paint", "repair", "dyno", "inspect", "showroom", "photo", "tow"] if label == "desk" else ["wash", "showroom"]
        if only: shots = [only]
        for sc in shots:
            if sc == "wash" and start(pg, "yikama"):
                for n in range(3):
                    vis = visible(pg)
                    if not vis: break
                    t = vis[0]; pg.mouse.move(t["x"], t["y"]); pg.mouse.down()
                    for k in range(8): a = k / 8 * 2 * math.pi; pg.mouse.move(t["x"] + math.cos(a) * 9, t["y"] + math.sin(a) * 9, steps=2)
                    pg.mouse.up()
                vis = visible(pg)
                if vis: pg.mouse.move(vis[0]["x"], vis[0]["y"]); pg.mouse.down(); pg.mouse.move(vis[0]["x"] + 6, vis[0]["y"] + 4, steps=3)
                pg.wait_for_timeout(200); pg.screenshot(path=str(ROOT / f"test/shot3d_wash_{label}.png")); pg.mouse.up(); close(pg)
            elif sc == "paint" and start(pg, "boya"):
                for n in range(4):
                    vis = visible(pg)
                    if not vis: break
                    t = vis[0]; pg.mouse.move(t["x"], t["y"]); pg.mouse.down(); pg.mouse.move(t["x"] + 10, t["y"] + 6, steps=4); pg.wait_for_timeout(700); pg.mouse.up()
                vis = visible(pg)
                if vis: pg.mouse.move(vis[0]["x"], vis[0]["y"]); pg.mouse.down(); pg.wait_for_timeout(150)
                pg.screenshot(path=str(ROOT / f"test/shot3d_paint_{label}.png")); pg.mouse.up(); close(pg)
            elif sc == "repair" and start(pg, ["tamir_fren", "tamir_motor", "tamir_bakim", "tamir"]):
                vis = visible(pg)
                if not vis: pg.evaluate("window.VV_DEBUG.jobStage().az += 0.9"); pg.wait_for_timeout(600); vis = visible(pg)
                if vis: pg.mouse.click(vis[0]["x"], vis[0]["y"]); pg.wait_for_timeout(900)
                pg.screenshot(path=str(ROOT / f"test/shot3d_repair_{label}.png")); close(pg)
            elif sc == "dyno" and start(pg, "tuning"):
                for k in range(40):
                    if pg.evaluate("window.VV_DEBUG.job().debug.phase") == "pull": break
                    pg.wait_for_timeout(150)
                pg.evaluate("window.VV_DEBUG.jobAction(true)")
                for k in range(40):
                    d = pg.evaluate("window.VV_DEBUG.job().debug")
                    if d["target"] and d["rpm"] >= d["target"] - d["band"] * 0.5: break
                    pg.wait_for_timeout(100)
                pg.screenshot(path=str(ROOT / f"test/shot3d_dyno_{label}.png")); pg.evaluate("window.VV_DEBUG.jobAction(false)"); close(pg)
            elif sc == "inspect" and start(pg, ["ekspertiz_rapor", "ekspertiz_sigorta", "ekspertiz_klasik"]):
                for k in range(6):
                    vis = visible(pg)
                    if not vis: pg.evaluate("window.VV_DEBUG.jobStage().turnBy(0.9)"); pg.wait_for_timeout(800); continue
                    pg.mouse.click(vis[0]["x"], vis[0]["y"]); pg.wait_for_timeout(250)
                    if k >= 1: break
                vis = visible(pg)
                if vis: pg.mouse.move(vis[0]["x"], vis[0]["y"]); pg.wait_for_timeout(200)
                pg.screenshot(path=str(ROOT / f"test/shot3d_inspect_{label}.png")); close(pg)
            elif sc == "showroom" and start(pg, "galeri_konsinye"):
                pri = pg.evaluate("window.VV_DEBUG.job().debug.priority"); c = pg.locator(f".jcard[data-fact={pri}]"); (c if c.count() else pg.locator(".jcard").first).click(); pg.wait_for_timeout(500)
                pg.screenshot(path=str(ROOT / f"test/shot3d_showroom_{label}.png")); close(pg)
            elif sc == "photo" and start(pg, "galeri_ilan"):
                for k in range(2):
                    tg = pg.evaluate("window.VV_DEBUG.job().debug.target")
                    pg.evaluate(f"(() => {{ const st = window.VV_DEBUG.jobStage(); st.az = {tg['az']}; st.pol = {tg['pol']}; st.goalDist = st.dist = {tg['dist']}; }})()"); pg.wait_for_timeout(350)
                    pg.evaluate("window.VV_DEBUG.jobAction(true)"); pg.wait_for_timeout(400)
                tg = pg.evaluate("window.VV_DEBUG.job().debug.target"); pg.evaluate(f"(() => {{ const st = window.VV_DEBUG.jobStage(); st.az = {tg['az']} + 0.15; st.pol = {tg['pol']}; st.goalDist = st.dist = {tg['dist']} + 1; }})()"); pg.wait_for_timeout(500)
                pg.screenshot(path=str(ROOT / f"test/shot3d_photo_{label}.png")); close(pg)
            elif sc == "tow" and start(pg, ["cekici_yol", "cekici_kaza", "cekici_yediemin"], "standart"):
                pg.evaluate("window.VV_DEBUG.sim(3.3, {}); window.VV_DEBUG.teleportPickup(14); window.VV_DEBUG.sim(0.5, {throttle: 0.3})"); pg.wait_for_timeout(600)
                pg.screenshot(path=str(ROOT / f"test/shot3d_tow_{label}.png"))
                r = pg.evaluate("window.VV_DEBUG.sim(2, {brake: 1})"); pg.wait_for_timeout(300); r2 = pg.evaluate("window.VV_DEBUG.autoDrive(6, 0)"); pg.wait_for_timeout(600)
                pg.screenshot(path=str(ROOT / f"test/shot3d_tow2_{label}.png")); print("tow", r["delivery"], r2); close(pg)
        pg.close()
    b.close()
srv.shutdown(); print("ok")
