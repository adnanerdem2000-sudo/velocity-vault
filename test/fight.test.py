# GTA özellikleri: can/zırh HUD, yumruk-tekme-sopa dövüşü, yere serilen yaya para düşürür, karşılık veren yaya,
# market silah/sargı/yelek, ÖLDÜN → hastane, YAKALANDIN → karakol nezarethanesi (kefalet ya da ceza çekme).
import sys, pathlib, http.server, threading, socketserver, functools
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
PORT = 8779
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

def bust(pg):
    pg.evaluate(f"(function(){{var d={D}, S=d.S(); S.player.x=0; S.player.z=200; window.VVWorld.addHeat(S, 9, 0, 200); var pm=S.policeModel; var v=window.VVWorld.addVehicle(S, pm.params, 2, 214, -Math.PI/2, {{model: pm.model, police:true, ai:{{type:'police',repath:0}}, driven:true}});}})()")
    for _ in range(80):
        if pg.evaluate(f"{ST}.jail"): break
        pg.evaluate(f"{D}.step(0.25)")
    pg.wait_for_timeout(2600)

with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"])
    for vp, label in [((1200, 700), "masaüstü"), ((390, 800), "telefon")]:
        pg = b.new_page(viewport={"width": vp[0], "height": vp[1]}, has_touch=(label == "telefon"))
        errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.route("**/three.min.js", lambda r: r.fulfill(path="/home/claude/vendor/three.min.js", content_type="application/javascript"))
        pg.goto(f"http://127.0.0.1:{PORT}/index.html"); pg.evaluate("localStorage.clear()"); pg.reload()
        pg.wait_for_selector("#world canvas", timeout=90000); pg.wait_for_timeout(2000)
        check(f"[{label}] HUD: can barı ve silah simgesi", pg.locator("#wHealth .hp b").count() == 1 and "👊" in pg.locator("#wWeapon").text_content())
        if label == "telefon": check(f"[{label}] dokunmatik 👊 saldırı düğmesi", pg.locator('.wtouch [data-touch="attack"]').count() == 1)
        # dövüş
        pg.evaluate(f"(function(){{var d={D}, S=d.S(); S.player.x=-138; S.player.z=-138; S.pedTarget=40;}})()"); pg.evaluate(f"{D}.step(1)")
        tgt = pg.evaluate(f"{D}.facePed()")
        if tgt: pg.evaluate(f"(function(){{var p={D}.S().peds.find(function(q){{return q.id==={tgt['id']}}}); p.brave=false;}})()")
        ev = pg.evaluate(f"{D}.punch(8, {tgt['id'] if tgt else 0})")
        check(f"[{label}] yumruk-kroşe-tekme: yaya yere serilir, para düşer", "hit" in ev and "ko" in ev and pg.evaluate(f"{D}.S().drops.length") >= 1, ev[:20])
        if SHOTS and label == "masaüstü":
            pg.evaluate(f"(function(){{var v={D}.view(); v.footCam=1; var S={D}.S(), dd=S.drops[0]; S.player.yaw=0;}})()"); pg.evaluate(f"(function(){{window.VV_DEBUG.city().S().player.atkT=0;}})()"); pg.evaluate(f"{D}.punch(1)"); pg.wait_for_timeout(1500); pg.screenshot(path=OUT + "fight_ko.png")
        bal = pg.evaluate(f"{ST}.balance")
        pg.evaluate(f"(function(){{var S={D}.S(), dd=S.drops[0]; S.player.x=dd.x; S.player.z=dd.z;}})()"); pg.evaluate(f"{D}.step(0.2)")
        check(f"[{label}] düşen para toplanır", pg.evaluate(f"{ST}.balance") > bal)
        check(f"[{label}] saldırı aranma ısısı getirir", pg.evaluate(f"{D}.S().wanted.heat") > 2)
        pg.evaluate(f"(function(){{var S={D}.S(); S.wanted.heat=0; S.wanted.stars=0;}})()")
        # market: sopa + sargı + yelek
        pg.evaluate(f"{ST}.balance = 100000")
        mk = pg.evaluate(f"{D}.W().places.find(function(p){{return p.interior==='market'}}).id")
        pg.evaluate(f"{D}.enter('{mk}')"); pg.wait_for_timeout(800); pg.evaluate(f"{D}.roomGo('shop')"); pg.evaluate(f"{D}.interactRoom()"); pg.wait_for_timeout(300)
        for it in ["sopa", "sargi", "yelek"]: pg.click(f"#wPanel [data-wact=buy][data-id={it}]"); pg.wait_for_timeout(150)
        iv = pg.evaluate(f"{D}.inv()")
        check(f"[{label}] markette sopa, sargı, yelek", iv.get("sopa") == 1 and iv.get("sargi") == 1 and iv.get("yelek") == 1, iv)
        pg.keyboard.press("Escape"); pg.evaluate(f"{D}.exitRoom()"); pg.wait_for_timeout(400)
        pg.keyboard.press("q"); pg.wait_for_timeout(1200)
        check(f"[{label}] Q ile sopaya geç: HUD 🏏", pg.evaluate(f"{D}.S().player.weapon") == "sopa" and "🏏" in pg.locator("#wWeapon").text_content())
        pg.keyboard.press("i"); pg.wait_for_timeout(300); pg.click("#wPanel [data-wact=use][data-id=yelek]"); pg.wait_for_timeout(200)
        check(f"[{label}] yelek: zırh 100", pg.evaluate(f"{D}.S().player.armor") == 100)
        pg.keyboard.press("Escape"); pg.wait_for_timeout(200)
        hp = pg.evaluate(f"{D}.hurt(30)")
        check(f"[{label}] zırh hasarın çoğunu emer", hp > 85 and pg.evaluate(f"{D}.S().player.armor") < 100, hp)
        # ÖLDÜN → hastane
        pg.evaluate(f"{D}.S().player.armor = 0"); pg.evaluate(f"{D}.hurt(200)"); pg.wait_for_timeout(500)
        check(f"[{label}] can bitince 'ÖLDÜN' yazısı", "ÖLDÜN" in (pg.locator("#wBig").text_content() or "") and pg.locator("#wBig").is_visible())
        if SHOTS and label == "masaüstü": pg.screenshot(path=OUT + "fight_wasted.png")
        pg.wait_for_timeout(2800)
        pl = pg.evaluate(f"{D}.S().player"); hs = pg.evaluate(f"(function(){{var p={D}.W().places.find(function(q){{return q.id==='hastane'}}); return [p.x,p.z]}})()")
        check(f"[{label}] hastanede uyanırsın: can 100, sopa gitti", pl["hp"] == 100 and abs(pl["x"] - hs[0]) < 7 and abs(pl["z"] - hs[1]) < 7 and pl["weapon"] == "yumruk", [pl["hp"], pl["x"], pl["z"], hs])
        # YAKALANDIN → nezarethane, kefalet
        bust(pg)
        j = pg.evaluate(f"{D}.jail()")
        check(f"[{label}] yakalanınca karakol nezarethanesine atılırsın (hücre kilitli)", j["jail"] and j["room"] == "karakol" and j["open"] is False, j)
        if SHOTS: pg.wait_for_timeout(1200); pg.screenshot(path=OUT + f"jail_{label}.png")
        r0 = pg.evaluate(f"(function(){{var r={D}.view().room; r.player.yaw=Math.PI/2; for (var i=0;i<300;i++) r.step(1/60, {{fwd:1, run:true}}, 1); for (var k=0;k<200;k++) {{ r.player.yaw=Math.PI/2+0.6; r.step(1/60, {{fwd:1, run:true}}, 1); }} return {{x:r.player.x, z:r.player.z}}; }})()")
        check(f"[{label}] parmaklıklardan geçilmez (hücrede kalırsın)", r0["z"] < -1.5, r0)
        pg.evaluate(f"{D}.roomGo('kefalet')"); pg.evaluate(f"{D}.interactRoom()"); pg.wait_for_timeout(300)
        bail = pg.evaluate(f"{ST}.jail.bail"); bal = pg.evaluate(f"{ST}.balance")
        if label == "masaüstü":
            pg.click("#wPanel [data-wact=bail]"); pg.wait_for_timeout(300)
            j2 = pg.evaluate(f"{D}.jail()")
            check(f"[{label}] kefalet ödenince kapı açılır", j2["jail"] is None and j2["open"] and pg.evaluate(f"{ST}.balance") == bal - bail, [j2, bail])
        else:
            pg.keyboard.press("Escape"); pg.evaluate(f"{D}.roomGo('bekle')"); pg.evaluate(f"{D}.interactRoom()"); pg.wait_for_timeout(300)
            h0 = pg.evaluate(f"{ST}.hours"); d0 = pg.evaluate(f"{ST}.day")
            pg.click("#wPanel [data-wact=serve]"); pg.wait_for_timeout(300)
            j2 = pg.evaluate(f"{D}.jail()")
            check(f"[{label}] cezayı çekince saat geçer, kapı açılır, para gitmez", j2["jail"] is None and j2["open"] and (pg.evaluate(f"{ST}.hours") < h0 or pg.evaluate(f"{ST}.day") > d0) and pg.evaluate(f"{ST}.balance") == bal, j2)
        ex = pg.evaluate(f"{D}.exitRoom()")
        check(f"[{label}] serbest: karakoldan çıkılır", ex["interior"] is None)
        check(f"[{label}] sayfa hatası yok", not errs, errs[:3])
        pg.close()
    b.close()
for st, n in results: print(st.ljust(5), n)
print(f"\n{sum(1 for r in results if r[0]=='PASS')} geçti, {sum(1 for r in results if r[0]=='FAIL')} başarısız")
