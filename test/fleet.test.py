# Filo: tekne/uçak satın al, kayıtta kalır (yeniden yüklemede bıraktığın yerde, içinde), onar/getir/sat;
# Filo uygulaması ve deniz/hava görevleri; Körfez Kupası (rakip teknelerle) ve Kule Halkaları (helikopter) başlar.
import sys, pathlib, http.server, threading, socketserver, functools
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
PORT = 8774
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
def tp(pg, place, dx=-3):
    pg.evaluate(f"(function(){{var d={D}, S=d.S(), p=d.W().places.find(function(q){{return q.id==='{place}'}}); if(S.player.vehicle){{S.player.mode='foot'; S.player.vehicle.driven=false; S.player.vehicle=null;}} S.player.x=p.x+({dx}); S.player.z=p.z;}})()"); pg.wait_for_timeout(300)

with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"])
    pg = b.new_page(viewport={"width": 1200, "height": 700})
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.route("**/three.min.js", lambda r: r.fulfill(path="/home/claude/vendor/three.min.js", content_type="application/javascript"))
    pg.goto(f"http://127.0.0.1:{PORT}/index.html"); pg.evaluate("localStorage.clear()"); pg.reload()
    pg.wait_for_selector("#world canvas", timeout=90000); pg.wait_for_timeout(2000)
    pg.evaluate(f"{ST}.balance = 3000000")
    # satın al
    tp(pg, "marina"); pg.evaluate(f"{D}.openPlace2('marina')"); pg.wait_for_timeout(300)
    check("marinada kirala + satın al düğmeleri", pg.locator("#wPanel [data-wact=buy-craft]").count() == 3 and pg.locator("#wPanel [data-wact=rent-craft]").count() == 3)
    if SHOTS: pg.screenshot(path=OUT + "fleet_marina.png")
    bal = pg.evaluate(f"{ST}.balance"); pg.evaluate(f"{D}.act('buy-craft','surat')"); pg.wait_for_timeout(600)
    f = pg.evaluate(f"{D}.fleet()"); c = pg.evaluate(f"{D}.craft()")
    check("sürat teknesi satın alındı: filoda, bakiyeden düştü, içindesin", len(f) == 1 and f[0]["type"] == "surat" and pg.evaluate(f"{ST}.balance") == bal - 85000 and c and c["kind"] == "boat", [f, c])
    # biraz sür, kaydet, yeniden yükle
    pg.keyboard.down("w")
    try: pg.wait_for_function(f"{D}.craft().x > 650", timeout=40000)
    except Exception: pass
    pg.keyboard.up("w"); pg.wait_for_timeout(300)
    pg.evaluate(f"(function(){{var v={D}.S().player.vehicle; v.speed=0; v.vx=v.vz=0; v.damage=12;}})()")
    w = pg.evaluate(f"{D}.save()"); x1 = pg.evaluate(f"{D}.craft().x")
    check("kayıt: filodaki araçta olduğun yazılır", w.get("craft") == f[0]["id"], w)
    pg.reload(); pg.wait_for_selector("#world canvas", timeout=90000); pg.wait_for_timeout(2500)
    if pg.locator("#world").is_hidden(): pg.evaluate("window.VV_DEBUG.openCity && window.VV_DEBUG.openCity()")
    c2 = pg.evaluate(f"{D}.craft()")
    check("yeniden yüklemede: teknenin içinde, bıraktığın yerde, hasarıyla", c2 and c2["kind"] == "boat" and abs(c2["x"] - x1) < 3 and round(c2["damage"]) == 12, [c2, x1])
    # Filo uygulaması ve kargo görevi
    pg.keyboard.press("p"); pg.wait_for_timeout(300)
    check("telefonda 13 uygulama (Filo ve Evler dahil)", pg.locator(".papp").count() == 13)
    pg.click("#wPanel [data-wact=fleet]"); pg.wait_for_timeout(250)
    check("Filo: tekne listede, kargo görevi teklifi", pg.locator("#wPanel [data-wact=gps-veh]").count() == 1 and pg.locator("#wPanel [data-wact=craft-mission][data-id=kargo]").count() == 1)
    pg.click("#wPanel [data-wact=craft-mission]"); pg.wait_for_timeout(300)
    check("kargo görevi başladı: görev kutusu ve hedef", pg.evaluate(f"{D}.S().mission && {D}.S().mission.kind") == "kargo" and "Deniz kargosu" in (pg.locator("#wTask").text_content() or ""))
    bal2 = pg.evaluate(f"{ST}.balance")
    for _ in range(2): pg.evaluate(f"{D}.finishMissionStage()"); pg.evaluate(f"{D}.step(1.6, {{brake:1}})")
    check("kargo teslim: ödeme ve sonuç paneli", pg.evaluate(f"{ST}.balance") > bal2 and "Kargo teslim" in (pg.locator("#wPanel").text_content() or ""), pg.locator("#wPanel").text_content()[:120])
    pg.keyboard.press("Escape"); pg.wait_for_timeout(200)
    # Körfez Kupası
    pg.evaluate(f"(function(){{var d={D}, S=d.S(), v=S.player.vehicle, r=d.W().races.find(function(q){{return q.id==='korfez'}}); v.x=r.path.pts[0].x; v.z=r.path.pts[0].z; v.speed=0; v.vx=v.vz=0;}})()")
    pg.evaluate(f"{D}.openPlace2('yaris_korfez')"); pg.wait_for_timeout(300)
    btn = pg.locator("#wPanel [data-wact=race][data-id=korfez]")
    check("Körfez Kupası teknede açılır", btn.count() == 1)
    if btn.count(): btn.click(); pg.wait_for_timeout(500)
    rc = pg.evaluate(f"(function(){{var R=window.VV_DEBUG.city().S().race; return R ? {{n: R.racers.length, boats: R.racers.every(function(v){{return v.p.kind==='boat'}})}} : null}})()")
    check("deniz yarışı: 3 rakip tekne", rc and rc["n"] == 3 and rc["boats"], rc)
    if SHOTS: pg.wait_for_timeout(2500); pg.screenshot(path=OUT + "fleet_race.png")
    pg.evaluate(f"(function(){{var d={D}; window.VVWorld.cleanupRace(d.S());}})()"); pg.wait_for_timeout(300)
    # helikopter satın al (havacılık), Kule Halkaları
    tp(pg, "havacilik"); pg.evaluate(f"{D}.openPlace2('havacilik')"); pg.wait_for_timeout(300)
    pg.evaluate(f"{D}.act('buy-craft','heli')"); pg.wait_for_timeout(600)
    check("helikopter satın alındı", len(pg.evaluate(f"{D}.fleet()")) == 2 and pg.evaluate(f"{D}.craft().kind") == "heli")
    pg.evaluate(f"(function(){{var d={D}, S=d.S(), v=S.player.vehicle; v.x=-140; v.z=-140; v.y=0; v.rotor=1;}})()")
    pg.evaluate(f"{D}.openPlace2('yaris_kule')"); pg.wait_for_timeout(300)
    check("Kule Halkaları: madalya süreleri", "🥇" in pg.locator("#wPanel").text_content())
    pg.click("#wPanel [data-wact=race][data-id=kule]"); pg.wait_for_timeout(400)
    check("halka yarışı başladı: 9 halka", pg.evaluate(f"{D}.S().race && {D}.S().race.cps.length") == 9)
    if SHOTS:
        pg.evaluate(f"(function(){{var v={D}.S().player.vehicle; v.y=30;}})()"); pg.wait_for_timeout(3000); pg.screenshot(path=OUT + "fleet_rings.png")
    pg.evaluate(f"(function(){{var d={D}; window.VVWorld.cleanupRace(d.S());}})()")
    # sat (marinada)
    pg.evaluate(f"(function(){{var d={D}, S=d.S(), v=S.player.vehicle; v.y=0; v.vy=0; v.x=205; v.z=-395; v.speed=0;}})()"); pg.evaluate(f"(function(){{var d={D}; window.VVWorld.exitVehicle(d.W(), d.S());}})()")
    tp(pg, "marina"); pg.evaluate(f"{D}.openPlace2('marina')"); pg.wait_for_timeout(300)
    sid = pg.evaluate(f"{D}.fleet()[0].id"); bal3 = pg.evaluate(f"{ST}.balance")
    check("marinada filodaki tekne: getir/onar/sat", pg.locator(f"#wPanel [data-wact=sell-craft][data-id='{sid}']").count() == 1 and pg.locator(f"#wPanel [data-wact=repair-craft][data-id='{sid}']").count() == 1)
    pg.evaluate(f"{D}.act('sell-craft','{sid}')"); pg.wait_for_timeout(300)
    check("tekne satıldı: filodan çıktı, para geldi", len(pg.evaluate(f"{D}.fleet()")) == 1 and pg.evaluate(f"{ST}.balance") > bal3)
    pg.evaluate("window.VV_DEBUG.go && window.VV_DEBUG.go('garaj')"); pg.wait_for_timeout(300)
    check("sayfa hatası yok", not errs, errs[:3])
    b.close()
for st, n in results: print(st.ljust(5), n)
print(f"\n{sum(1 for r in results if r[0]=='PASS')} geçti, {sum(1 for r in results if r[0]=='FAIL')} başarısız")
