import http.server,threading,socketserver,functools,sys
from playwright.sync_api import sync_playwright
ROOT="/home/claude/velocity-vault"
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
socketserver.TCPServer.allow_reuse_address=True
srv=socketserver.TCPServer(("127.0.0.1",8768),functools.partial(H,directory=ROOT))
threading.Thread(target=srv.serve_forever,daemon=True).start()
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(args=["--use-gl=swiftshader","--enable-webgl","--ignore-gpu-blocklist"])
    pg=b.new_page(viewport={"width":1100,"height":900})
    pg.route("**/three.min.js", lambda route: route.fulfill(path="/home/claude/vendor/three.min.js", content_type="application/javascript"))
    pg.on("pageerror",lambda e:errs.append("PAGEERROR "+str(e)))
    pg.on("console",lambda m: errs.append(m.text) if m.type=="error" and "fonts" not in m.text else None)
    pg.goto("http://127.0.0.1:8768/index.html"); pg.wait_for_selector("#main")
    print("use3D:", pg.evaluate("!!(window.VVCar3D && window.VVCar3D.available())"))
    pg.click(".top [data-act=hafta]"); pg.wait_for_timeout(100)
    pg.evaluate("""() => { const k=Object.keys(localStorage).find(k=>k.startsWith('velocity_vault_save')); const s=JSON.parse(localStorage.getItem(k)); s.balance=5e6; s.garage.tier=2; localStorage.setItem(k,JSON.stringify(s)); }""")
    pg.reload(); pg.click(".nav button[data-screen=pazar]"); pg.wait_for_selector(".card"); pg.wait_for_timeout(1500)
    pg.screenshot(path="test/s3d_pazar.png")
    for i in range(7):
        btn=pg.locator("[data-act=al]:not([disabled])").first
        if btn.count(): btn.click(); pg.wait_for_timeout(120)
    pg.click(".nav button[data-screen=garaj]"); pg.wait_for_selector("#g3d canvas"); pg.wait_for_timeout(1500)
    pg.screenshot(path="test/s3d_garaj.png")
    # bir araca tıkla (canvas ortası)
    box=pg.locator("#g3d").bounding_box(); pg.mouse.click(box["x"]+box["width"]*0.5, box["y"]+box["height"]*0.55); pg.wait_for_timeout(1200)
    pg.screenshot(path="test/s3d_garaj_sec.png")
    pg.click(".nav button[data-screen=modifiye]"); pg.wait_for_selector("#stage3d canvas"); pg.wait_for_timeout(1200)
    pg.screenshot(path="test/s3d_modifiye.png")
    pg.click(".sw[data-color='#f2c230']"); pg.wait_for_timeout(800); pg.screenshot(path="test/s3d_modifiye2.png")
    pg.click(".nav button[data-screen=katalog]"); pg.wait_for_selector("#main .card"); pg.wait_for_timeout(2500)
    pg.screenshot(path="test/s3d_katalog.png")
    pg.set_viewport_size({"width":390,"height":800}); pg.click(".nav button[data-screen=garaj]"); pg.wait_for_selector("#g3d canvas"); pg.wait_for_timeout(1000); pg.screenshot(path="test/s3d_garaj_m.png")
    b.close()
srv.shutdown()
print("errors:", errs[:5])
