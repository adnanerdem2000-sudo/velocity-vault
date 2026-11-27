import http.server,threading,socketserver,functools
from playwright.sync_api import sync_playwright
ROOT="/home/claude/velocity-vault"
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
socketserver.TCPServer.allow_reuse_address=True
srv=socketserver.TCPServer(("127.0.0.1",8771),functools.partial(H,directory=ROOT))
threading.Thread(target=srv.serve_forever,daemon=True).start()
with sync_playwright() as p:
    b=p.chromium.launch(args=["--use-gl=swiftshader","--enable-webgl","--ignore-gpu-blocklist"])
    pg=b.new_page(viewport={"width":1100,"height":1000})
    pg.route("**/three.min.js", lambda route: route.fulfill(path="/home/claude/vendor/three.min.js", content_type="application/javascript"))
    errs=[]; pg.on("pageerror",lambda e:errs.append(str(e)))
    pg.goto("http://127.0.0.1:8771/index.html"); pg.wait_for_selector("#main")
    pg.click(".top [data-act=hafta]"); pg.wait_for_timeout(100)
    pg.evaluate("""() => { const s=JSON.parse(localStorage.getItem('velocity_vault_save')); s.balance=3e6; s.reputation=320; s.garage.tier=2; s.garage.decor={floor:'karo',wall:'tugla',light:'sicak',props:['tezgah','lastik','bayrak','bitki','platform','lift']}; s.garage.owned={'floor:karo':1,'wall:tugla':1,'light:sicak':1,'props:bayrak':1,'props:bitki':1,'props:platform':1,'props:lift':1}; localStorage.setItem('velocity_vault_save',JSON.stringify(s)); }""")
    pg.reload(); pg.wait_for_selector("#main")
    pg.click(".nav button[data-screen=pazar]"); pg.wait_for_selector(".card"); pg.wait_for_timeout(1500)
    pg.screenshot(path="test/s5_pazar.png")
    # müzayedede teklif ver
    for i in range(6):
        btn=pg.locator("[data-act=teklif]:not([disabled])").first
        if btn.count(): btn.click(); pg.wait_for_timeout(150)
    for i in range(5):
        btn=pg.locator("[data-act=al]:not([disabled])").first
        if btn.count(): btn.click(); pg.wait_for_timeout(120)
    pg.screenshot(path="test/s5_pazar2.png")
    pg.click(".nav button[data-screen=garaj]"); pg.wait_for_selector("#g3d canvas"); pg.wait_for_timeout(1200)
    pg.click("[data-act=detay]"); pg.wait_for_timeout(1200)
    pg.screenshot(path="test/s5_garaj.png")
    pg.click("[data-act=dekor-ac]"); pg.wait_for_timeout(300); pg.screenshot(path="test/s5_dekor.png")
    pg.click(".nav button[data-screen=etkinlik]"); pg.wait_for_timeout(500); pg.screenshot(path="test/s5_etkinlik.png")
    pg.click(".nav button[data-screen=profil]"); pg.wait_for_timeout(300); pg.screenshot(path="test/s5_profil.png")
    pg.set_viewport_size({"width":390,"height":820}); pg.click(".nav button[data-screen=pazar]"); pg.wait_for_timeout(800); pg.screenshot(path="test/s5_pazar_m.png")
    b.close()
srv.shutdown(); print("errors:",errs)
