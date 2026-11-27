# Çok oyunculu (claude.ai dışı, PeerJS) oda testi: iki sekme (sahte PeerJS, BroadcastChannel) — oda kur, kodla katıl, birbirini gör, sohbet, ortak drag yarışı, sonuç tablosu.
import sys, pathlib, http.server, threading, socketserver, functools, json
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
PORT = 8770
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
class Q(socketserver.TCPServer): allow_reuse_address = True
srv = Q(("127.0.0.1", PORT), functools.partial(H, directory=str(ROOT)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
results = []
def check(name, cond, extra=""): results.append(("PASS" if cond else "FAIL", name + (" — " + str(extra) if extra and not cond else "")))
FAKE = (ROOT / "test" / "fakepeer.js").read_text()
SHOTS = "--shots" in sys.argv

with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"])
    ctxb = b.new_context(viewport={"width": 960, "height": 600})
    ctxb.add_init_script(FAKE)
    ctxb.route("**/peerjs.min.js", lambda r: r.fulfill(body="/* testte sahte PeerJS kullanılıyor */", content_type="application/javascript"))
    ctxb.route("**/three.min.js", lambda r: r.fulfill(path="/home/claude/vendor/three.min.js", content_type="application/javascript"))
    errs = []
    pages = []
    for i in range(2):
        pg = ctxb.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(f"http://127.0.0.1:{PORT}/index.html"); pg.wait_for_selector("#world canvas", timeout=90000)
        pages.append(pg)
    A, B = pages
    A.wait_for_timeout(1500)
    check("oda bağlantısı hazır (iki sekme)", A.evaluate("window.VV_DEBUG.city().mp().status()") == "hazır" and B.evaluate("window.VV_DEBUG.city().mp().status()") == "hazır")
    # Panel: A oda kurar
    A.click("[data-wact=mp]"); A.wait_for_timeout(400)
    check("👥 düğmesi çok oyunculu panelini açar", A.locator("#wPanel [data-mp=create]").count() == 1)
    A.fill("#mpNick", "Adnan"); A.wait_for_timeout(200)
    A.click("#wPanel [data-mp=create]"); A.wait_for_timeout(1200)
    code = A.evaluate("window.VV_DEBUG.city().mp().code()")
    check("oda kurulur, 4 haneli kod gösterilir", code and len(code) == 4 and code in A.locator(".mpcodebig").text_content(), code)
    # B lobide açık odayı görür ve katılır
    B.click("[data-wact=mp]"); B.wait_for_timeout(1500)
    check("P2P modunda kodla katılma açıklaması görünür", "tarayıcıdan tarayıcıya" in B.locator("#wPanel").text_content())
    B.fill("#mpNick", "Arkadas"); B.wait_for_timeout(200)
    B.fill("#mpCode", code); B.click("#wPanel [data-mp=join]"); B.wait_for_timeout(2500)
    ma = A.evaluate("window.VV_DEBUG.city().mp().members()"); mb = B.evaluate("window.VV_DEBUG.city().mp().members()")
    check("kodla katılınca iki taraf da 2 oyuncu görür", len(ma) == 2 and len(mb) == 2, (ma, mb))
    check("kurucu doğru belirlenir", any(m["host"] and m["nick"] == "Adnan" for m in mb), mb)
    # B araca biner, A onu şehirde araç olarak görür
    B.evaluate("window.VV_DEBUG.city().enterOwn() || (function(){var d=window.VV_DEBUG.city(),S=d.S(),v=S.vehicles.find(function(q){return q.rental}); window.VVWorld.enterVehicle(S,v); return true;})()")
    B.keyboard.press("Escape"); A.keyboard.press("Escape")
    A.wait_for_timeout(2500)
    ra = A.evaluate("window.VV_DEBUG.city().mp().remotes()")
    check("arkadaşın aracı şehirde görünür (uzak araç)", len(ra) == 1 and ra[0]["car"], ra)
    tags = A.evaluate("Object.keys(window.VV_DEBUG.city().view().tagObjs||{}).length")
    check("uzak aracın üstünde isim etiketi var", tags >= 1, tags)
    # Kurucunun yanına git
    B.click("[data-wact=mp]"); B.wait_for_timeout(500); B.click("#wPanel [data-mp=goto]"); B.wait_for_timeout(1500)
    da = A.evaluate("(function(){var S=window.VV_DEBUG.city().S(), pl=S.player, r=window.VV_DEBUG.city().mp().remotes()[0]; return r ? Math.hypot(r.x-pl.x, r.z-pl.z) : 999;})()")
    check("'Kurucunun yanına git' arkadaşı yanına ışınlar", da < 40, da)
    if SHOTS: A.screenshot(path="/home/claude/shots/mp_cruise.png")
    # Sohbet
    A.click("[data-wact=mp]"); A.wait_for_timeout(400)
    A.fill("#mpSay", "Hazır mısın?"); A.keyboard.press("Enter"); B.wait_for_timeout(1500)
    B.click("[data-wact=mp]"); B.wait_for_timeout(500)
    check("sohbet mesajı diğer oyuncuya ulaşır", "Hazır mısın?" in (B.locator("#mpChat").text_content() or ""))
    check("misafir olmayan oyuncu yarış başlatamaz (yalnız kurucu)", B.locator("#wPanel [data-mp=race]").count() == 0 and A.locator("#wPanel [data-mp=race]").count() == 5)
    if SHOTS: A.screenshot(path="/home/claude/shots/mp_panel.png")
    # Yarış: kurucu drag başlatır (A yayayken otomatik araç hazırlanır)
    A.click("#wPanel [data-mp=race][data-id=drag]"); B.wait_for_timeout(2500)
    ra_ = A.evaluate("window.VV_DEBUG.city().state()"); rb_ = B.evaluate("window.VV_DEBUG.city().state()")
    check("yarış iki tarafta da başlar, kurucu araca bindirilir", ra_["race"] and rb_["race"] and ra_["mode"] == "car", (ra_, rb_))
    gap = A.evaluate("(function(){var S=window.VV_DEBUG.city().S(), pv=window.VVWorld.playerVehicle(S), r=window.VV_DEBUG.city().mp().remotes()[0]; return r ? Math.hypot(r.x-pv.x, r.z-pv.z) : -1;})()")
    check("iki oyuncu ızgarada yan yana (çakışmadan)", 1.5 < gap < 15, gap)
    if SHOTS: A.screenshot(path="/home/claude/shots/mp_grid.png")
    A.evaluate("window.VV_DEBUG.city().step(5.5,{throttle:1})"); B.evaluate("window.VV_DEBUG.city().step(5.5,{throttle:1})")
    A.evaluate("window.VV_DEBUG.city().step(30,{throttle:1,nitro:true})")
    A.wait_for_timeout(1500)
    ra2 = A.evaluate("window.VV_DEBUG.city().mp().race()")
    check("kurucu bitirir; sonuç paneli çok oyunculu tabloyu gösterir", ra2 and ra2["fin"] and A.locator("#mpStand li").count() == 2, ra2)
    B.evaluate("window.VV_DEBUG.city().step(32,{throttle:1})"); B.wait_for_timeout(2500)
    rb2 = B.evaluate("window.VV_DEBUG.city().mp().race()")
    check("arkadaş da bitirir, 2. sırada", rb2 and rb2["result"] and rb2["result"]["place"] == 2, rb2)
    st = A.evaluate("window.VV_DEBUG.city().mp().race().standings")
    check("kurucunun tablosunda iki bitiriş süresi var", len(st) == 2 and all(r["f"] is not None for r in st), st)
    check("kazanana para ve itibar yazılır", ra2["result"]["money"] > 0 and ra2["result"]["place"] == 1, ra2["result"])
    if SHOTS: A.screenshot(path="/home/claude/shots/mp_result.png")
    check("yarış sonrası trafik geri gelir", A.evaluate("window.VV_DEBUG.city().S().trafficTarget") > 0)
    # Odadan çık
    B.keyboard.press("Escape"); B.click("[data-wact=mp]"); B.wait_for_timeout(400); B.click("#wPanel [data-mp=leave]"); A.wait_for_timeout(5000)
    check("odadan çıkan oyuncu diğer tarafta kaybolur", len(A.evaluate("window.VV_DEBUG.city().mp().members()")) == 1 and len(A.evaluate("window.VV_DEBUG.city().mp().remotes()")) == 0)
    check("sayfa hatası yok", not errs, errs[:3])
    b.close()
fails = [r for r in results if r[0] == "FAIL"]
for r in results: print(r[0], r[1])
print(f"\n{len(results) - len(fails)} geçti, {len(fails)} başarısız")
sys.exit(1 if fails else 0)
