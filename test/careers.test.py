# Meslekler ve iş yerleri: iş yerine yürüyerek gir, müdürle görüş (3 soru), işe alın, mesai, kariyer uygulaması,
# iş panosu (çalışan primi), Lastikçi 3B oyunu (bijon sök → lastik → yıldız sırası), terfi.
import sys, pathlib, http.server, threading, socketserver, functools
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
PORT = 8771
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

def answer(pg, correct):
    for i in range(3):
        pg.wait_for_selector("#wPanel .ivopt")
        c = pg.evaluate(f"{ST}.activeInterview.qs[{i}].correct")
        k = c if correct else (c + 1) % 3
        pg.click(f"#wPanel .ivopt[data-k='{k}']"); pg.wait_for_timeout(120)

with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"])
    for vp, label in [((1200, 700), "masaüstü"), ((390, 800), "telefon")]:
        pg = b.new_page(viewport={"width": vp[0], "height": vp[1]}, has_touch=(label == "telefon"))
        errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.route("**/three.min.js", lambda r: r.fulfill(path="/home/claude/vendor/three.min.js", content_type="application/javascript"))
        pg.goto(f"http://127.0.0.1:{PORT}/index.html"); pg.evaluate("localStorage.clear()"); pg.reload()
        pg.wait_for_selector("#world canvas", timeout=90000); pg.wait_for_timeout(2000)
        wp = pg.evaluate(f"{D}.W().places.filter(function(p){{return p.type==='career'}}).map(function(p){{return {{id:p.id,i:p.interior,e:p.employer}}}})")
        check(f"[{label}] tüm meslek mekânları iş yeri iç mekânına bağlı (Lastikçi dahil)", len(wp) >= 9 and all(x["i"] == "isyeri" and x["e"] for x in wp) and any(x["id"] == "lastik" for x in wp), wp)
        # yürüyerek Lastikçi'ye gir
        pg.evaluate(f"(function(){{var d={D}, p=d.W().places.find(function(q){{return q.id==='lastik'}}); d.teleport(p.x, p.z, p.out+Math.PI);}})()"); pg.wait_for_timeout(700)
        check(f"[{label}] kapıda 'E · Hızlı Lastik' istemi", "Lastik" in (pg.locator("#wPrompt").text_content() or ""), pg.locator("#wPrompt").text_content())
        pg.keyboard.press("e"); pg.wait_for_timeout(1500)
        r = pg.evaluate(f"{D}.room()")
        kinds = set(q["kind"] for q in (r or {}).get("points", []))
        check(f"[{label}] iş yeri: atölye, müdür ofisi, iş panosu, çalışanlar", r and r["type"] == "isyeri" and {"manager", "board", "shift", "exit"} <= kinds and r["npcs"] >= 3, r)
        if SHOTS: pg.screenshot(path=OUT + f"work_{label}_in.png")
        # işe alınmadan atölye
        pg.evaluate(f"{D}.roomGo('shift')"); pg.evaluate(f"{D}.interactRoom()"); pg.wait_for_timeout(300)
        check(f"[{label}] işe alınmadan mesai yok: müdüre yönlendirir", pg.locator("#wPanel").is_hidden() and "müdür" in (pg.locator("#wMsg").text_content() or ""))
        # müdür
        pg.evaluate(f"{D}.roomGo('manager')"); pg.evaluate(f"{D}.interactRoom()"); pg.wait_for_timeout(300)
        check(f"[{label}] müdür paneli: görüşme teklifi, rütbe merdiveni", pg.locator("#wPanel [data-wact=iv-start]").count() == 1 and pg.locator("#wPanel .ranks span").count() == 5)
        if SHOTS: pg.screenshot(path=OUT + f"work_{label}_mgr.png")
        h0 = pg.evaluate(f"{ST}.hours")
        pg.click("#wPanel [data-wact=iv-start]"); pg.wait_for_timeout(200)
        check(f"[{label}] görüşme: soru ve 3 şık", pg.locator("#wPanel .ivq").count() == 1 and pg.locator("#wPanel .ivopt").count() == 3)
        if SHOTS: pg.screenshot(path=OUT + f"work_{label}_q.png")
        answer(pg, False); pg.wait_for_timeout(200)
        check(f"[{label}] yanlış cevaplarla işe alınmaz, doğru cevaplar gösterilir, 1 saat geçer", "olmadı" in pg.locator("#wPanel h2").text_content() and pg.locator("#wPanel .witem").count() == 3 and pg.evaluate(f"{ST}.hours") == h0 - 1 and not pg.evaluate(f"({ST}.employment||{{}}).lastik"))
        pg.evaluate(f"{D}.interactRoom()"); pg.wait_for_timeout(200); pg.click("#wPanel [data-wact=iv-start]"); pg.wait_for_timeout(200)
        check(f"[{label}] aynı gün ikinci görüşme yok", "yarın" in pg.locator("#wPanel").text_content() and pg.locator("#wPanel .ivq").count() == 0)
        pg.evaluate("(function(){var s=window.VV_DEBUG.state(); s.day=(s.day||1)+1; s.hours=10;})()")
        pg.evaluate(f"{D}.interactRoom()"); pg.wait_for_timeout(200); pg.click("#wPanel [data-wact=iv-start]"); answer(pg, True); pg.wait_for_timeout(200)
        emp = pg.evaluate(f"{ST}.employment")
        check(f"[{label}] doğru cevaplarla işe alınır: Stajyer", "İşe alındın" in pg.locator("#wPanel h2").text_content() and emp and emp["lastik"]["rank"] == 1, emp)
        pg.click("#wPanel [data-wact=manager]"); pg.wait_for_timeout(200)
        bal = pg.evaluate(f"{ST}.balance"); hh = pg.evaluate(f"{ST}.hours")
        check(f"[{label}] müdür: rütbe, terfi ilerlemesi, mesai butonu", pg.locator("#wPanel .ranks span.on").count() == 1 and pg.locator("#wPanel .pbar").count() == 1 and pg.locator("#wPanel [data-wact=shift]:not([disabled])").count() == 1)
        pg.click("#wPanel [data-wact=shift]"); pg.wait_for_timeout(300)
        check(f"[{label}] mesai: ücret yatar, 3 saat geçer, günde bir kez", pg.evaluate(f"{ST}.balance") > bal and pg.evaluate(f"{ST}.hours") == hh - 3 and pg.locator("#wPanel [data-wact=shift][disabled]").count() == 1)
        # iş panosu (çalışan primi)
        pg.keyboard.press("Escape"); pg.wait_for_timeout(200)
        pg.evaluate(f"{D}.roomGo('board')"); pg.evaluate(f"{D}.interactRoom()"); pg.wait_for_timeout(300)
        ncard = pg.locator("#wPanel .card.job").count()
        check(f"[{label}] iş panosu iş yerinde: lastik işleri", ncard >= 2, ncard)
        pg.keyboard.press("Escape"); pg.wait_for_timeout(200)
        # telefon: kariyer uygulaması
        pg.evaluate(f"{D}.exitRoom()"); pg.wait_for_timeout(500)
        pg.keyboard.press("p"); pg.wait_for_timeout(300); pg.click("#wPanel [data-wact=careers]"); pg.wait_for_timeout(250)
        txt = pg.locator("#wPanel").text_content()
        check(f"[{label}] telefon 'Kariyer': işyerleri, rütbe, GPS", "Stajyer" in txt and "Hızlı Lastik" in txt and pg.locator("#wPanel [data-wact=gps]").count() >= 9)
        pg.click("#wPanel [data-wact=gps][data-id=tamir]"); pg.wait_for_timeout(300)
        check(f"[{label}] GPS işyerine rota çizer", pg.evaluate(f"{D}.S && true") and pg.locator("#wPanel").is_hidden())
        # Lastikçi 3B oyunu (masaüstü): terfiye 1 iş kala
        if label == "masaüstü":
            pg.evaluate("(function(){var s=window.VV_DEBUG.state(); s.employment.lastik.jobs=3; s.employment.lastik.qsum=2.7; s.day++; s.hours=10;})()")
            pg.evaluate(f"(function(){{var d={D}, p=d.W().places.find(function(q){{return q.id==='lastik'}}); d.teleport(p.x, p.z, p.out+Math.PI);}})()"); pg.wait_for_timeout(500)
            pg.keyboard.press("e"); pg.wait_for_timeout(1200)
            pg.evaluate(f"{D}.roomGo('board')"); pg.evaluate(f"{D}.interactRoom()"); pg.wait_for_timeout(300)
            btn = pg.locator("#wPanel [data-act=is-basla][data-id^=lastik_][data-approach=standart]:not([disabled])").first
            check(f"[{label}] panodan lastik işi başlatılabilir", btn.count() == 1)
            if btn.count():
                btn.click(); pg.wait_for_selector("#jobView canvas", timeout=20000); pg.wait_for_timeout(1200)
                dbg = pg.evaluate("window.VV_DEBUG.job().debug")
                vis = [t for t in dbg["targets"] if t["visible"]]
                check(f"[{label}] lastik sahnesi: bijonlar görünür, faz 'sök'", dbg["kind"] == "tire" and dbg["phase"] == "loosen" and len(dbg["targets"]) == 5 and len(vis) >= 3, dbg)
                if SHOTS: pg.screenshot(path=OUT + "tire_loosen.png")
                if vis: pg.mouse.click(vis[0]["x"], vis[0]["y"]); pg.wait_for_timeout(250)
                d1 = pg.evaluate("window.VV_DEBUG.job().debug")
                check(f"[{label}] tıklanan bijon sökülür", len(d1["targets"]) == 4, d1["targets"])
                G = "window.VV_DEBUG.jobStage().game"
                ok = True
                for w in range(dbg["wheels"]):
                    for k in range(5): pg.evaluate(f"{G}.debugUse({k})")
                    ok = ok and pg.evaluate("window.VV_DEBUG.job().debug.phase") == "swap"
                    pg.evaluate(f"{G}.debugUse(-1)"); pg.wait_for_timeout(400); pg.evaluate(f"{G}.debugSkip()")
                    try: pg.wait_for_function("window.VV_DEBUG.job().debug.phase === 'tighten'", timeout=15000)
                    except Exception: pass
                    ph = pg.evaluate("window.VV_DEBUG.job().debug")
                    ok = ok and ph["phase"] == "tighten"
                    if w == 0:
                        if SHOTS: pg.screenshot(path=OUT + "tire_tighten.png")
                        wrong = (ph["next"] + 1) % 5; pg.evaluate(f"{G}.debugUse({wrong})")
                        check(f"[{label}] yanlış sırada sıkınca hata sayılır", pg.evaluate("window.VV_DEBUG.job().debug.mistakes")[0] == 1)
                    for _ in range(5):
                        nx = pg.evaluate("window.VV_DEBUG.job().debug.next")
                        if nx is None: break
                        pg.evaluate(f"{G}.debugUse({nx})")
                check(f"[{label}] her teker: sök → lastik değiş → yıldız sırasıyla sık", ok)
                pg.wait_for_selector("#jobResult:not([hidden]) h2", timeout=20000)
                res = pg.locator("#jobResult").text_content()
                check(f"[{label}] iş bitti; terfi: Eleman", "Terfi" in res and "Eleman" in res and pg.evaluate(f"{ST}.employment.lastik.rank") == 2, res[:200])
                if SHOTS: pg.screenshot(path=OUT + "tire_result.png")
        check(f"[{label}] sayfa hatası yok", not errs, errs[:3])
        pg.close()
    b.close()
for st, n in results: print(st.ljust(5), n)
print(f"\n{sum(1 for r in results if r[0]=='PASS')} geçti, {sum(1 for r in results if r[0]=='FAIL')} başarısız")
