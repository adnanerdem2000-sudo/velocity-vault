# GTA özellikleri II: silah dükkânına gir, silah/mermi al, Q ile seç, ateş et (izli mermi, mermi azalır);
# berberde saç/sakal; Rıza Baba hikâye görevi (Borç Tahsili) baştan sona; çete bölgesinde gruplar ve haritada bölgeler.
import sys, pathlib, http.server, threading, socketserver, functools
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
PORT = 8781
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
        pg.evaluate(f"{ST}.balance = 200000")
        ids = pg.evaluate(f"{D}.W().places.map(function(p){{return p.id}})")
        check(f"[{label}] 2 silah dükkânı, 2 berber, Rıza Baba", all(x in ids for x in ["silahci_1", "silahci_2", "berber_1", "berber_2", "riza"]))
        # silah dükkânı
        door(pg, "silahci_1"); pg.keyboard.press("e"); pg.wait_for_timeout(1500)
        r = pg.evaluate(f"{D}.room()")
        check(f"[{label}] silah dükkânına girilir: tezgâh + poligon", r and r["type"] == "silahci" and {"tezgah", "poligon"} <= set(q["kind"] for q in r["points"]), r)
        if SHOTS: pg.wait_for_timeout(800); pg.screenshot(path=OUT + f"gunshop_{label}.png")
        pg.evaluate(f"{D}.roomGo('tezgah')"); pg.evaluate(f"{D}.interactRoom()"); pg.wait_for_timeout(300)
        check(f"[{label}] tezgâh: 3 silah, mermiler kilitli", pg.locator("#wPanel [data-wact=buy-gun]").count() == 3 and pg.locator("#wPanel [data-wact=buy-ammo][disabled]").count() == 3)
        pg.click("#wPanel [data-wact=buy-gun][data-id=tabanca]"); pg.wait_for_timeout(250); pg.click("#wPanel [data-wact=buy-ammo][data-id=tabanca]"); pg.wait_for_timeout(250)
        pg.click("#wPanel [data-wact=buy-gun][data-id=makineli]"); pg.wait_for_timeout(250)
        A = pg.evaluate(f"{ST}.ammo")
        check(f"[{label}] tabanca + 48 mermi, makineli + 90", A.get("tabanca") == 48 and A.get("makineli") == 90, A)
        pg.keyboard.press("Escape"); pg.evaluate(f"{D}.roomGo('poligon')"); pg.evaluate(f"{D}.interactRoom()"); pg.wait_for_timeout(200); pg.click("#wPanel [data-wact=practice]"); pg.wait_for_timeout(200)
        check(f"[{label}] atış talimi: nişancılık 1", pg.evaluate(f"{ST}.aimSkill") == 1)
        pg.keyboard.press("Escape"); pg.evaluate(f"{D}.exitRoom()"); pg.wait_for_timeout(400)
        pg.evaluate(f"{D}.S().player.weapon='yumruk'"); pg.keyboard.press("q"); pg.wait_for_timeout(1200)
        check(f"[{label}] Q: tabanca seçilir, HUD mermi sayısı", pg.evaluate(f"{D}.S().player.weapon") == "tabanca" and "48" in pg.locator("#wWeapon").text_content(), pg.locator("#wWeapon").text_content())
        ev = pg.evaluate(f"{D}.punch(3)")
        check(f"[{label}] ateş: izli mermi, mermi azalır", ev.count("shot") >= 3 and pg.evaluate(f"{ST}.ammo.tabanca") == 45, ev[:12])
        if SHOTS and label == "masaüstü":
            pg.evaluate(f"(function(){{var v={D}.view(); v.footCam=1; var S={D}.S(); S.player.atkT=0; S.player.aimT=3;}})()"); pg.evaluate(f"{D}.punch(1)"); pg.wait_for_timeout(1500); pg.screenshot(path=OUT + "gun_aim.png")
        # berber
        door(pg, "berber_1"); pg.keyboard.press("e"); pg.wait_for_timeout(1500)
        check(f"[{label}] berbere girilir", pg.evaluate(f"{D}.room() && {D}.room().type") == "berber")
        if SHOTS: pg.wait_for_timeout(600); pg.screenshot(path=OUT + f"barber_{label}.png")
        pg.evaluate(f"{D}.roomGo('koltuk')"); pg.evaluate(f"{D}.interactRoom()"); pg.wait_for_timeout(300)
        bal = pg.evaluate(f"{ST}.balance")
        pg.click("#wPanel [data-wact=hair][data-id=curly]"); pg.wait_for_timeout(200); pg.click("#wPanel [data-wact=haircol][data-id='#c8102e']"); pg.wait_for_timeout(200); pg.click("#wPanel [data-wact=beard][data-id='1']"); pg.wait_for_timeout(200)
        o = pg.evaluate(f"{ST}.outfit")
        check(f"[{label}] berber: kıvırcık, kızıl, sakal; ücret düştü", o.get("style") == "curly" and o.get("hair") == "#c8102e" and o.get("face", 0) % 5 == 4 and pg.evaluate(f"{ST}.balance") == bal - 260, o)
        pg.keyboard.press("Escape"); pg.evaluate(f"{D}.exitRoom()"); pg.wait_for_timeout(300)
        # hikâye: Borç Tahsili
        door(pg, "riza"); pg.keyboard.press("e"); pg.wait_for_timeout(300)
        check(f"[{label}] Rıza Baba: 5 görev, ilki başlatılabilir", pg.locator("#wPanel .witem").count() >= 5 and pg.locator("#wPanel [data-wact=story][data-id='0']").count() == 1)
        pg.click("#wPanel [data-wact=story][data-id='0']"); pg.wait_for_timeout(300)
        check(f"[{label}] görev kutusu: Borç Tahsili", "Borç Tahsili" in (pg.locator("#wTask").text_content() or ""))
        sp = pg.evaluate(f"(function(){{var q={D}.W().storyPts.selim; return [q.x,q.z]}})()")
        pg.evaluate(f"(function(){{var S={D}.S(); S.player.x={sp[0]}; S.player.z={sp[1]};}})()"); pg.evaluate(f"{D}.step(0.3)")
        s1 = pg.evaluate(f"{D}.storyState()")
        check(f"[{label}] Selim belirdi (adım 2: yere ser)", s1["active"] and s1["active"]["step"] == 1 and s1["active"]["ped"], s1)
        pg.evaluate(f"{D}.S().player.weapon='yumruk'"); pg.evaluate(f"(function(){{var S={D}.S(), p=S.peds.find(function(q){{return q.id==={s1['active']['ped']}}}); p.hp=20;}})()")
        pg.evaluate(f"{D}.punch(4, {s1['active']['ped']})")
        s2 = pg.evaluate(f"{D}.storyState()")
        check(f"[{label}] Selim yere serildi → parayı al adımı", s2["active"] and s2["active"]["step"] == 2, s2)
        pg.evaluate(f"(function(){{var S={D}.S(), d=S.drops[S.drops.length-1]; S.player.x=d.x; S.player.z=d.z;}})()"); pg.evaluate(f"{D}.step(0.2)")
        rz = pg.evaluate(f"(function(){{var p={D}.W().places.find(function(q){{return q.id==='riza'}}); return [p.x,p.z]}})()")
        bal = pg.evaluate(f"{ST}.balance")
        pg.evaluate(f"(function(){{var S={D}.S(); S.player.x={rz[0]}; S.player.z={rz[1]};}})()"); pg.evaluate(f"{D}.step(0.2)"); pg.wait_for_timeout(300)
        s3 = pg.evaluate(f"{D}.storyState()")
        check(f"[{label}] görev tamam: ödül, sıradaki görev açıldı", s3["active"] is None and s3["done"] == 1 and pg.evaluate(f"{ST}.balance") >= bal + 2500, [s3, pg.evaluate(f"{ST}.balance") - bal])
        pg.keyboard.press("Escape"); pg.wait_for_timeout(200)
        # çete bölgesi
        nd = pg.evaluate(f"(function(){{var g={D}.W().gangs.find(function(x){{return x.id==='kurt'}}); var n={D}.W().nodes.filter(function(n){{return n.x>g.area.x0+40&&n.x<g.area.x1-40&&n.z>g.area.z0+40&&n.z<g.area.z1-40}})[0]; return [n.x,n.z]}})()")
        pg.evaluate(f"(function(){{var S={D}.S(); S.player.x={nd[0]}; S.player.z={nd[1]};}})()"); pg.evaluate(f"{D}.step(12)"); pg.wait_for_timeout(1200)
        ng = pg.evaluate(f"{D}.S().gang.length"); rigs = pg.evaluate(f"Object.keys({D}.view().gangRigs||{{}}).length")
        check(f"[{label}] Sanayi Kurtları bölgesinde çete grupları (3B)", ng >= 3 and rigs >= 1, [ng, rigs])
        if SHOTS and label == "masaüstü":
            pg.evaluate(f"(function(){{var S={D}.S(), m=S.gang[0]; S.player.x=m.x-6; S.player.z=m.z; S.player.yaw=0; S.player.pitch=0.05; {D}.view().footCam=1;}})()"); pg.wait_for_timeout(2500); pg.screenshot(path=OUT + "gang.png")
        check(f"[{label}] sayfa hatası yok", not errs, errs[:3])
        pg.close()
    b.close()
for st, n in results: print(st.ljust(5), n)
print(f"\n{sum(1 for r in results if r[0]=='PASS')} geçti, {sum(1 for r in results if r[0]=='FAIL')} başarısız")
