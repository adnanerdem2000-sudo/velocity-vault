import http.server,threading,socketserver,functools,sys,time
from playwright.sync_api import sync_playwright
ROOT="/home/claude/velocity-vault"
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
socketserver.TCPServer.allow_reuse_address=True
srv=socketserver.TCPServer(("127.0.0.1",8772),functools.partial(H,directory=ROOT))
threading.Thread(target=srv.serve_forever,daemon=True).start()
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(args=["--use-gl=swiftshader","--enable-webgl","--ignore-gpu-blocklist"])
    pg=b.new_page(viewport={"width":1100,"height":700})
    pg.route("**/three.min.js", lambda route: route.fulfill(path="/home/claude/vendor/three.min.js", content_type="application/javascript"))
    pg.on("pageerror",lambda e:errs.append("PAGEERROR "+str(e)))
    pg.on("console",lambda m: errs.append(m.text) if m.type=="error" and "ERR_TUNNEL" not in m.text else None)
    pg.goto("http://127.0.0.1:8772/index.html"); pg.wait_for_selector("#main")
    pg.click(".top [data-act=hafta]"); pg.wait_for_timeout(100)
    pg.evaluate("""() => { const s=JSON.parse(localStorage.getItem('velocity_vault_save')); s.balance=3e6; s.reputation=320; s.garage.tier=2; localStorage.setItem('velocity_vault_save',JSON.stringify(s)); }""")
    pg.reload(); pg.click(".nav button[data-screen=pazar]"); pg.wait_for_selector(".card")
    for i in range(4):
        btn=pg.locator("[data-act=al]:not([disabled])").first
        if btn.count(): btn.click(); pg.wait_for_timeout(120)
    pg.click(".nav button[data-screen=etkinlik]"); pg.wait_for_selector(".tracks .card"); pg.wait_for_timeout(1200)
    pg.screenshot(path="test/sr_etkinlik.png")
    track = sys.argv[1] if len(sys.argv)>1 else "bogaz"
    pg.click(f"[data-act=yaris-basla][data-track={track}]"); pg.wait_for_selector("#raceView canvas"); pg.wait_for_timeout(500)
    pg.screenshot(path="test/sr_countdown.png")
    print("sim-a:", pg.evaluate("window.VV_DEBUG.sim(3.2, {})"))
    print("sim-b:", pg.evaluate("window.VV_DEBUG.sim(6, {throttle:1})"))
    pg.wait_for_timeout(400); pg.screenshot(path="test/sr_drive1.png")
    print("sim-c:", pg.evaluate("window.VV_DEBUG.sim(8, {throttle:1, nitro:true})"))
    pg.wait_for_timeout(400); pg.screenshot(path="test/sr_drive2.png")
    pg.keyboard.down("ArrowUp"); pg.wait_for_timeout(600); pg.keyboard.up("ArrowUp")
    print("hud speed:", pg.text_content("#hudSpeed"), "pos:", pg.text_content("#hudPos"), "lap:", pg.text_content("#hudLap"))
    pg.evaluate("window.VV_DEBUG.finishRace(2)"); pg.wait_for_timeout(600)
    pg.screenshot(path="test/sr_result.png")
    print("result:", pg.text_content("#raceResult h2"), "|", pg.locator(".standings li.me").text_content())
    pg.click("#raceResult [data-act=yaris-cik]"); pg.wait_for_timeout(400)
    pg.click(".nav button[data-screen=profil]"); pg.wait_for_timeout(300); pg.screenshot(path="test/sr_profil.png")
    b.close()
srv.shutdown(); print("errors:", errs[:6])
