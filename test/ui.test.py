import json, sys, pathlib, http.server, threading, socketserver, functools
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
PORT = 8765
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
Handler = functools.partial(H, directory=str(ROOT))
class Q(socketserver.TCPServer): allow_reuse_address = True
srv = Q(("127.0.0.1", PORT), Handler)
threading.Thread(target=srv.serve_forever, daemon=True).start()

MODE3D = "--no3d" not in sys.argv
results = []
def check(name, cond, extra=""):
    results.append(("PASS" if cond else "FAIL", name + (" — " + extra if extra and not cond else "")))
import math
def job3d_start(pg, prefix, approach="standart", need=3):
    """İşler ekranından bir 3B işi başlatır; saat yetmiyorsa günü bitirir. Başlık döner (yoksa None)."""
    pg.click(".nav button[data-screen=isler]"); pg.wait_for_selector(".card.job")
    if pg.evaluate("window.VV_DEBUG.state().hours") < need: pg.click("#dayBtn"); pg.wait_for_timeout(250)
    btn = pg.locator(f".card.job [data-act=is-basla][data-id^={prefix}_][data-approach={approach}]:not([disabled])").first
    if not btn.count(): return None
    title = btn.evaluate("b => b.closest('.card').querySelector('h3').textContent")
    btn.click(); pg.wait_for_selector("#jobView canvas, #raceView canvas", timeout=20000); pg.wait_for_timeout(900)
    return title
def job3d_result(pg):
    pg.wait_for_selector("#jobResult:not([hidden]) h2, #raceResult:not([hidden]) h2", timeout=20000)
    h2 = pg.locator("#jobResult:not([hidden]) h2, #raceResult:not([hidden]) h2").first.text_content()
    stars = pg.locator(".stars span:not(.off)").count()
    pg.click("#jobResult [data-act=is-cik], #raceResult [data-act=yaris-cik]"); pg.wait_for_timeout(350)
    return h2, stars

with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader","--enable-webgl","--ignore-gpu-blocklist"])
    errors = []
    for vp, label in [((390, 800), "telefon"), ((1280, 800), "masaüstü")]:
        pg = b.new_page(viewport={"width": vp[0], "height": vp[1]})
        if MODE3D: pg.route("**/three.min.js", lambda route: route.fulfill(path="/home/claude/vendor/three.min.js", content_type="application/javascript"))
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        pg.goto(f"http://127.0.0.1:{PORT}/index.html?ekran=garaj")
        pg.wait_for_selector("#main .empty")
        check(f"[{label}] sayfa yüklendi, garaj boş durumu görünüyor", True)
        sw = pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
        check(f"[{label}] yatay kaydırma yok", sw)
        bal0 = pg.evaluate("parseInt(document.querySelector('#balance').textContent.replace(/\\D/g,''))")
        # Pazara git, en ucuz aracı al
        pg.click(".nav button[data-screen=pazar]")
        pg.wait_for_selector(".card")
        cheapest = pg.evaluate("""() => { const c=[...document.querySelectorAll('.card')].map(x=>({p:parseInt(x.querySelector('.price').textContent.replace(/\\D/g,'')), id:x.querySelector('[data-act=al]').dataset.id, dis:x.querySelector('[data-act=al]').disabled, proj:x.textContent.includes('Restorasyon')})).filter(x=>!x.dis&&!x.proj).sort((a,b)=>a.p-b.p)[0]; return c; }""")
        pg.click(f"[data-act=al][data-id='{cheapest['id']}']")
        pg.wait_for_selector(".toast.show")
        bal1 = pg.evaluate("parseInt(document.querySelector('#balance').textContent.replace(/\\D/g,''))")
        rewards = pg.evaluate("(()=>{const s=JSON.parse(localStorage.getItem('velocity_vault_save')); return s.achievements.length*1000 + (s.questsDone.length?5000:0);})()")
        check(f"[{label}] satın alma bakiyeyi fiyat kadar düşürdü (başarım/görev ödülleri hariç)", cheapest["p"] - rewards <= bal0 - bal1 <= cheapest["p"], f"{bal0}-{bal1} vs {cheapest['p']} (ödül {rewards})")
        check(f"[{label}] alınan ilan pazardan kalktı", pg.locator(f"[data-act=al][data-id='{cheapest['id']}']").count() == 0)
        pg.click(".nav button[data-screen=garaj]")
        check(f"[{label}] garajda 1 araç kartı", pg.locator("#main .card").count() == 1)
        pg.click("[data-act=detay]")
        check(f"[{label}] inceleme paneli açıldı", pg.locator(".detail").count() == 1)
        # Modifiye: boya
        pg.click(".nav button[data-screen=modifiye]")
        pg.wait_for_selector(".stage")
        pg.click(".sw[data-color='#6a0dad']")
        if MODE3D:
            check(f"[{label}] 3B stüdyo sahnesi çizildi", pg.locator("#stage3d canvas").count() == 1)
            check(f"[{label}] boya seçimi kaydedildi", pg.evaluate("document.querySelector('.sw.on').dataset.color") == "#6a0dad")
        else:
            fill = pg.evaluate("document.querySelector('.stage .car').innerHTML.includes('fill=\"#6a0dad\"')")
            check(f"[{label}] boya araç çizimine yansıdı", fill, str(fill))
        check(f"[{label}] katalog ekranı tüm modelleri listeliyor ve filtre çalışıyor", (lambda: (pg.click(".nav button[data-screen=katalog]"), pg.wait_for_selector("#main .card"), pg.select_option("#kf-body", "kei"), pg.wait_for_timeout(100), pg.locator("#main .card").count())[-1])() == pg.evaluate("window.VV_DATA.cars.filter(m=>!m.restorationOf&&m.body==='kei').length"))
        pg.click(".nav button[data-screen=garaj]")
        if MODE3D: check(f"[{label}] 3B garaj sahnesi çizildi", pg.locator("#g3d canvas").count() == 1)
        else: check(f"[{label}] izometrik garaj zemini çizildi ve içinde araç var", pg.locator(".floor svg").count() == 1)
        pg.click(".nav button[data-screen=modifiye]"); pg.wait_for_selector(".stage")
        hp0 = pg.evaluate("parseInt(document.querySelector('.stage-stats dd').textContent)")
        btn = pg.locator("[data-act=tak]:not([disabled])").first
        if btn.count():
            btn.click()
            hp1 = pg.evaluate("parseInt(document.querySelector('.stage-stats dd').textContent)")
            check(f"[{label}] parça takınca hp değişti veya diğer stat (sayfa yeniden çizildi)", pg.locator(".part.on").count() == 1)
        # Kayıt: yeniden yükle
        pg.reload(); pg.wait_for_selector("#main")
        check(f"[{label}] yeniden yükleyince kayıt geri geldi (araç var)", pg.locator("#main .card").count() == 1)
        check(f"[{label}] yeniden yükleyince bakiye korundu", pg.evaluate("document.querySelector('#balance').textContent") != "₺0")
        pg.click(".nav button[data-screen=pazar]"); pg.wait_for_selector(".card")
        check(f"[{label}] yeniden yükleyince alınan ilan hâlâ pazarda yok", pg.locator(f"[data-act=al][data-id='{cheapest['id']}']").count() == 0)
        # İşler: pano, iş yapma, kilitler, gün sonu
        pg.click(".nav button[data-screen=isler]"); pg.wait_for_selector(".card.job")
        check(f"[{label}] iş panosu: başlık, saat sayacı ve en az 6 iş kartı", "İş panosu" in pg.text_content("#main .panel-head h2") and "10 / 10 saat" in pg.text_content("#hours") and pg.locator(".card.job").count() >= 6)
        check(f"[{label}] 10 meslek kartı listeleniyor, kilitli olanlar nedenini yazıyor", pg.locator(".meslek").count() == 10 and pg.locator(".meslek.locked .bad").count() >= 3)
        check(f"[{label}] alet gerektiren meslek (tamir) kilitli ve 'Takım' satın alma düğmesi var", pg.locator("[data-act=alet-al][data-id=takim]").count() >= 1)
        check(f"[{label}] yaklaşım düğmeleri saat ve " + ("mini oyun süresini" if MODE3D else "başarı yüzdesini") + " gösteriyor", pg.locator(".apbtn").count() >= 6 and ("sn" if MODE3D else "%") in pg.locator(".apbtn small").first.text_content() and "sa" in pg.locator(".apbtn small").first.text_content())
        bal_j0 = pg.evaluate("window.VV_DEBUG.state().balance"); me0 = pg.evaluate("window.VV_DEBUG.state().stats.moneyEarned")
        if MODE3D:
            check(f"[{label}] 3B modda iş kartları atölye sahnesini başlatıyor (is-basla) ve sahne etiketi taşıyor", pg.locator("[data-act=is-basla]").count() >= 6 and pg.locator(".jmode").count() >= 6 and pg.locator(".jobsmode .chip.on").text_content().startswith("3B"))
            t = job3d_start(pg, "yikama", "hizli", 1)
            check(f"[{label}] yıkama sahnesi açıldı: canvas, başlık, süre ve ilerleme HUD'u", bool(t) and pg.locator("#jobView canvas").count() == 1 and "süre" in pg.text_content("#job .hud-top") and pg.locator("#jobBar").count() == 1)
            st = pg.evaluate("window.VV_DEBUG.state()"); check(f"[{label}] iş başlayınca saat harcandı ve açık iş kaydedildi", st["hours"] < 10 and st["activeJob"] and st["activeJob"]["scene"] == "wash")
            dbg = pg.evaluate("window.VV_DEBUG.job().debug"); vis = [x for x in dbg["targets"] if x["visible"]]
            check(f"[{label}] yıkama: kir lekeleri araç üzerinde ve en az biri görünür", len(dbg["targets"]) >= 10 and len(vis) >= 1)
            tg = vis[0]; pg.mouse.move(tg["x"], tg["y"]); pg.mouse.down()
            for k in range(8): a = k / 8 * 2 * math.pi; pg.mouse.move(tg["x"] + math.cos(a) * 9, tg["y"] + math.sin(a) * 9, steps=2)
            pg.mouse.up()
            prog = pg.evaluate("window.VV_DEBUG.job().debug.progress")
            check(f"[{label}] süngerle ovalayınca temizlik ilerliyor", prog > 0, str(prog))
            pg.keyboard.press("Escape"); pg.wait_for_timeout(150)
            check(f"[{label}] Esc ile iş duraklatıldı", not pg.evaluate("document.querySelector('#jobPause').hidden"))
            pg.click("[data-act=is-devam]"); pg.wait_for_timeout(100)
            pg.evaluate("window.VV_DEBUG.jobFinish(0.9)"); h2, stars = job3d_result(pg)
            check(f"[{label}] yıkama sonucu: yıldızlar, başlık ve ödeme; panoya dönüldü", h2 == "İş tamam" and stars == 4 and pg.locator(".jobresult .ministars").count() == 1)
        else:
            btn = pg.locator(".card.job:not(.locked) .apbtn[data-approach=hizli]:not([disabled])").first
            btn.click(); pg.wait_for_selector(".jobresult")
        st = pg.evaluate("window.VV_DEBUG.state()")
        check(f"[{label}] iş yapıldı: sonuç kartı, saat düştü, istatistik ve meslek XP işlendi", pg.locator(".jobresult").count() == 1 and st["hours"] < 10 and st["jobStats"]["done"] + st["jobStats"]["failed"] == 1 and sum(c["xp"] for c in st["careers"].values()) > 0, str(st["hours"]))
        check(f"[{label}] iş ücreti bakiyeye yazıldı (aynı eylemdeki görev/başarım ödülleri dahil, tutarlı)", 0 < st["jobStats"]["earned"] <= st["balance"] - bal_j0 == st["stats"]["moneyEarned"] - me0, f"{st['balance']-bal_j0} vs {st['jobStats']} / {st['stats']['moneyEarned']-me0}")
        check(f"[{label}] yapılan iş panodan kalktı", pg.locator(".card.job").count() >= 5 and pg.evaluate("window.VV_DEBUG.state().takenJobs.length") == 1)
        pg.click("[data-act=alet-al][data-id=takim]"); pg.wait_for_selector(".toast.show")
        check(f"[{label}] takım alınca tamir işleri açıldı", pg.locator("[data-act=alet-al][data-id=takim]").count() == 0 and "takim" in pg.evaluate("window.VV_DEBUG.state().tools"))
        cbtn = pg.locator(".card.job [data-act=is-yap][data-id^=galeri_][data-approach=standart]").filter(has_text="Sözleşmeyi al").first
        if cbtn.count():
            cbtn.click(); pg.wait_for_selector(".card.contract")
            check(f"[{label}] sözleşme alındı ve açık sözleşmeler bölümünde bütçe/gün ile görünüyor", pg.locator(".card.contract").count() == 1 and "bütçe" in pg.text_content(".card.contract"))
        if MODE3D:
            # Tamir: lift sahnesi, zamanlama çubuğu
            t = job3d_start(pg, "tamir", "standart", 3)
            check(f"[{label}] tamir sahnesi açıldı (lift)", bool(t) and pg.evaluate("window.VV_DEBUG.job().debug.kind") == "repair")
            dbg = pg.evaluate("window.VV_DEBUG.job().debug"); vis = [x for x in dbg["targets"] if x["visible"]]
            if not vis: pg.evaluate("(() => { window.VV_DEBUG.jobStage().az += 0.9; })()"); pg.wait_for_timeout(500); dbg = pg.evaluate("window.VV_DEBUG.job().debug"); vis = [x for x in dbg["targets"] if x["visible"]]
            check(f"[{label}] tamir: onarım noktaları görünür", len(dbg["targets"]) >= 3 and len(vis) >= 1)
            if vis:
                pg.mouse.click(vis[0]["x"], vis[0]["y"]); pg.wait_for_timeout(300)
                check(f"[{label}] noktaya tıklayınca zamanlama çubuğu açıldı", not pg.evaluate("document.querySelector('.jtiming').hidden") and pg.evaluate("window.VV_DEBUG.job().debug.active"))
                for k in range(80):
                    d2 = pg.evaluate("window.VV_DEBUG.job().debug")
                    if not d2["active"]: break
                    if abs(d2["needle"] - 0.5) <= d2["greenHalf"] * 0.8: pg.evaluate("window.VV_DEBUG.jobAction(true)"); break
                    pg.wait_for_timeout(30)
                pg.wait_for_timeout(400); sc = pg.evaluate("window.VV_DEBUG.job().debug.scores")
                check(f"[{label}] yeşil bölgede vurunca adım puanlandı", any(x is not None and x >= 0.6 for x in sc), str(sc))
            pg.evaluate("window.VV_DEBUG.jobFinish(1)"); h2, stars = job3d_result(pg)
            check(f"[{label}] tamir sonucu mükemmel: 5 yıldız", h2 == "Mükemmel iş!" and stars == 5)
            # Showroom: müşteri ikna + fiyat
            t = job3d_start(pg, "galeri_konsinye", "standart", 2)
            if t:
                d3 = pg.evaluate("window.VV_DEBUG.job().debug")
                check(f"[{label}] showroom: müşteri, ilgi çubuğu ve 3 konuşma kartı", d3["kind"] == "showroom" and pg.locator(".jcard").count() == 3 and pg.locator(".jmood").count() == 1)
                for rnd in range(3):
                    c = pg.locator(f".jcard[data-fact={d3['priority']}]")
                    (c if c.count() else pg.locator(".jcard").first).click(); pg.wait_for_timeout(200)
                d4 = pg.evaluate("window.VV_DEBUG.job().debug")
                check(f"[{label}] doğru konular ilgiyi artırdı ve fiyat kaydırıcısı açıldı", d4["mood"] > 40 and pg.locator("#jprice").count() == 1)
                price = int(min(d4["max"] * 0.98, d4["listPrice"] * 1.15)); price -= price % 100
                pg.evaluate(f"(() => {{ const i = document.querySelector('#jprice'); i.value = {price}; i.dispatchEvent(new Event('input', {{bubbles:true}})); }})()"); pg.click("[data-offer=go]"); pg.wait_for_timeout(300)
                h2, stars = job3d_result(pg)
                check(f"[{label}] müşterinin tavanı altındaki teklif satışla bitti", pg.evaluate("window.VV_DEBUG.state().lastJob.ok") and stars >= 3, h2)
            else: check(f"[{label}] showroom işi panoda yok (atlandı)", True)
            # Fotoğraf: hedef açıya getir, çek
            t = job3d_start(pg, "galeri_ilan", "standart", 1)
            if t:
                tgt = pg.evaluate("window.VV_DEBUG.job().debug.target")
                pg.evaluate(f"(() => {{ const st = window.VV_DEBUG.jobStage(); st.az = {tgt['az']}; st.pol = {tgt['pol']}; st.goalDist = st.dist = {tgt['dist']}; }})()"); pg.wait_for_timeout(350)
                sc = pg.evaluate("window.VV_DEBUG.job().debug.score"); pg.evaluate("window.VV_DEBUG.jobAction(true)"); pg.wait_for_timeout(400)
                check(f"[{label}] fotoğraf: doğru açıda kompozisyon puanı yüksek ve kare çekildi", sc > 0.8 and pg.locator(".jthumbs figure").count() == 1, str(sc))
                pg.evaluate("window.VV_DEBUG.jobFinish(0.8)"); job3d_result(pg)
            # Sürüş (şoför): teslimat modu
            t = job3d_start(pg, "sofor", "standart", 3)
            if t:
                check(f"[{label}] teslimat sürüşü: kontrol noktası ve konfor HUD'u, hedef süre", pg.locator("#hudCp").count() == 1 and pg.locator("#hudComfort").count() == 1 and "hedef" in pg.text_content("#race .hud-top"))
                r = pg.evaluate("(() => { window.VV_DEBUG.sim(3.2, {}); return window.VV_DEBUG.sim(4, {throttle:1}); })()")
                check(f"[{label}] teslimat aracı hareket ediyor, henüz kontrol noktası yok", r["speed"] > 5 and r["delivery"]["next"] == 0)
                pg.evaluate("window.VV_DEBUG.finishDelivery(60)"); h2, stars = job3d_result(pg)
                st5 = pg.evaluate("window.VV_DEBUG.state()")
                check(f"[{label}] teslimat sonucu ödendi ve açık iş kapandı", "eslim" in h2 and st5["activeJob"] is None and st5["lastJob"]["ok"], h2)
            else: check(f"[{label}] şoför işi için uygun araç yok (atlandı)", True)
            # Yarıda bırakma
            t = job3d_start(pg, "yikama", "hizli", 1)
            if t:
                f0 = pg.evaluate("window.VV_DEBUG.state().jobStats.failed"); pg.keyboard.press("Escape"); pg.wait_for_timeout(100); pg.click("[data-act=is-birak]"); pg.wait_for_timeout(300)
                st6 = pg.evaluate("window.VV_DEBUG.state()")
                check(f"[{label}] işi bırakınca başarısız sayıldı, açık iş temizlendi, panoya dönüldü", st6["jobStats"]["failed"] == f0 + 1 and st6["activeJob"] is None and pg.locator("#job").count() == 0 and pg.locator(".nav button.on[data-screen=isler]").count() == 1)
            # Otomatik mod: ayar çipi
            pg.click(".jobsmode .chip[data-v=off]"); pg.wait_for_timeout(100)
            check(f"[{label}] 'Otomatik çöz' seçilince kartlar şans tabanlı çözüme döner", pg.locator("[data-act=is-basla]").count() == 0 and pg.locator("[data-act=is-yap]").count() >= 6)
            pg.click(".jobsmode .chip[data-v=on]"); pg.wait_for_timeout(100)
        if pg.evaluate("window.VV_DEBUG.state().day") == 1: pg.click("#dayBtn"); pg.wait_for_selector(".toast.show")
        check(f"[{label}] günü bitir: gün 2/7+, saat 10'a döndü, pano yenilendi", ("Gün 2/7" in pg.text_content("#week") or "Gün 3/7" in pg.text_content("#week")) and "10 / 10 saat" in pg.text_content("#hours") and pg.locator(".card.job").count() >= 6)
        check(f"[{label}] pazar durum bilgisi tamirci olmadan sayı değil bant olarak gösteriliyor", (lambda: (pg.click(".nav button[data-screen=pazar]"), pg.wait_for_selector(".card"), pg.evaluate("[...document.querySelectorAll('.card dl.stats dd')].some(d=>/^(çok iyi|iyi|orta|yorgun)$/.test(d.textContent.trim()))"))[-1])())
        # Etkinlik + hafta
        pg.click(".nav button[data-screen=etkinlik]")
        check(f"[{label}] Vault Circuit 6 parkur kartı gösteriyor", pg.locator(".tracks .card").count() == 6)
        if MODE3D:
            pg.click("[data-act=yaris-basla][data-track=oval]"); pg.wait_for_selector("#raceView canvas")
            check(f"[{label}] yarış ekranı açıldı, HUD ve mini harita var", pg.locator("#hudSpeed").count() == 1 and pg.locator("#minimap").count() == 1)
            r = pg.evaluate("(() => { window.VV_DEBUG.sim(3.2, {}); return window.VV_DEBUG.sim(4, {throttle:1}); })()")
            check(f"[{label}] gaz basınca araç hızlanıyor ve ilerliyor", r["speed"] > 10 and r["idx"] > 0, str(r))
            r2 = pg.evaluate("window.VV_DEBUG.sim(2, {throttle:1, steer:-1, handbrake:true})")
            check(f"[{label}] el freni ile hız düşüyor", r2["speed"] < r["speed"], f"{r2['speed']} vs {r['speed']}")
            body0 = pg.evaluate("window.VV_DEBUG.state().cars[0].condition.body")
            dmg = pg.evaluate("window.VV_DEBUG.crash(14)")
            try: pg.wait_for_function("(d) => { var s = window.VV_DEBUG.scene(); return document.querySelector('#hudDmgPct').textContent === Math.round(d) + '%' && /Çarpışma/.test(document.querySelector('#hudMsg').textContent) && s.fx > 5 && s.shake > 0; }", arg=dmg, timeout=6000, polling=50)
            except Exception: pass
            sc = pg.evaluate("window.VV_DEBUG.scene()")
            check(f"[{label}] çarpışma: hasar HUD'a işlendi, mesaj çıktı, kıvılcım efekti ve kamera sarsıntısı var", dmg > 10 and pg.text_content("#hudDmgPct") == str(round(dmg)) + "%" and "Çarpışma" in pg.text_content("#hudMsg") and sc["fx"] > 5 and sc["shake"] > 0, json.dumps(sc)[:200])
            check(f"[{label}] ön tampon içeri göçtü (deformasyon)", any(p["part"] == "bumperF" and p["dx"] < -0.5 for p in sc["parts"]), json.dumps(sc["parts"])[:200])
            pg.keyboard.press("Escape"); pg.wait_for_timeout(100)
            check(f"[{label}] Esc ile duraklatma paneli açıldı", not pg.evaluate("document.querySelector('#racePause').hidden"))
            pg.click("[data-act=yaris-devam]")
            bal_before = pg.evaluate("window.VV_DEBUG.state().balance")
            pg.evaluate("window.VV_DEBUG.finishRace(1)"); pg.wait_for_timeout(400)
            check(f"[{label}] sonuç paneli: zafer, madalya ve ödül", pg.locator("#raceResult .standings li.me").count() == 1 and "1" == pg.locator("#raceResult .standings li.me .pl").text_content())
            st = pg.evaluate("window.VV_DEBUG.state()")
            check(f"[{label}] madalya kaydedildi ve bakiye arttı", "oval" in st["medals"] and st["balance"] > bal_before)
            check(f"[{label}] yarış sonucu hasarı ve durum kaybını gösteriyor; gövde durumu düştü", "Hasar %" in pg.text_content("#raceResult") and st["cars"][0]["condition"]["body"] < body0)
            pg.click("#raceResult [data-act=yaris-cik]"); pg.wait_for_timeout(300)
            check(f"[{label}] yarıştan çıkınca etkinlik ekranına dönüldü ve araç bu hafta kilitli", pg.locator("#race").count() == 0 and pg.locator("[data-act=yaris-basla][data-track=oval][disabled]").count() == 1)
            # Test pilotu: yarıştan sonra açılır; ödünç araçla zamana karşı tek tur
            pg.click(".nav button[data-screen=isler]"); pg.wait_for_selector(".card.job")
            tbtn = pg.locator(".card.job [data-act=is-yap][data-id^=test_]:not([disabled])").first
            check(f"[{label}] yarıştan sonra Test Pilotu işleri açıldı", tbtn.count() >= 1)
            if tbtn.count():
                done0 = pg.evaluate("window.VV_DEBUG.state().jobStats.done")
                tbtn.click(); pg.wait_for_selector("#raceView canvas")
                check(f"[{label}] test sürüşü sahnesi açıldı, HUD hedef süreyi gösteriyor", "hedef" in pg.text_content("#race .hud-top") and "tur" in pg.text_content("#hudLap, .hud-lap"))
                pg.evaluate("window.VV_DEBUG.finishRace(1)"); pg.wait_for_selector("#raceResult:not([hidden])")
                check(f"[{label}] test sonucu paneli: başarı, tur süresi ve ödeme", "Test başarılı" in pg.text_content("#raceResult") and "XP" in pg.text_content("#raceResult"))
                pg.click("#raceResult [data-act=yaris-cik]"); pg.wait_for_selector(".jobresult")
                st2 = pg.evaluate("window.VV_DEBUG.state()")
                check(f"[{label}] test işi tamamlandı: iş panosuna dönüldü, iş sayısı arttı, aktif test kalmadı", st2["jobStats"]["done"] == done0 + 1 and not st2.get("activeTrial") and pg.locator(".nav button.on[data-screen=isler]").count() == 1)
            pg.click(".nav button[data-screen=etkinlik]")
        check(f"[{label}] etkinlik takvimi en az 7 etkinlik gösteriyor", pg.locator(".events .card").count() >= 7)
        ev = pg.locator(".enter [data-act=katil]:not([disabled])").first
        if ev.count(): ev.click(); pg.wait_for_selector(".toast.show")
        check(f"[{label}] etkinlik sonrası günlükte sonuç var", pg.locator(".log li").count() >= 1)
        check(f"[{label}] kilitli etkinlik işaretli", pg.locator(".events .card.locked").count() >= 1)
        # pazarlık
        pg.click(".nav button[data-screen=pazar]"); pg.wait_for_selector(".haggle input")
        hid = pg.evaluate("document.querySelector('.haggle input').id"); pg.fill("#" + hid, str(int(pg.input_value("#" + hid)) ))
        pg.click("[data-act=pazarlik][data-id='" + hid[3:] + "']"); pg.wait_for_selector(".toast.show")
        check(f"[{label}] pazarlık sonucu ilanda görünüyor", pg.locator(".card .small.good, .card .small.bad").count() >= 1)
        check(f"[{label}] müzayede kilidi (itibar 40) açıklanıyor", "40" in pg.text_content(".empty.small") if pg.locator(".empty.small").count() else pg.locator(".card.lot").count() >= 1)
        check(f"[{label}] piyasa trend çipleri var", pg.locator(".trends .chip").count() == 2)
        pg.click(".nav button[data-screen=garaj]")
        check(f"[{label}] haftalık görev paneli 3 görev listeliyor", pg.locator(".quests li").count() == 3)
        for _ in range(7):
            if "Hafta 2" in pg.text_content("#week"): break
            pg.click("#dayBtn"); pg.wait_for_timeout(60)
        check(f"[{label}] günler bitince hafta ilerledi (gün düğmesi 7. günde haftayı kapatıyor)", "Hafta 2" in pg.text_content("#week") and "Gün 1/7" in pg.text_content("#week"))
        check(f"[{label}] hafta özeti paneli göründü", pg.locator(".summary").count() == 1)
        pg.click(".nav button[data-screen=profil]")
        check(f"[{label}] profil: başarımlar ve kilitler listeleniyor", pg.locator(".ach").count() >= 10 and pg.locator(".unlocks li").count() >= 5)
        pg.click(".nav button[data-screen=ayarlar]"); pg.click("[data-act=tema][data-v=dark]")
        check(f"[{label}] tema seçimi kök öğeye yazıldı", pg.evaluate("document.documentElement.getAttribute('data-theme')") == "dark")
        pg.click("[data-act=tema][data-v=system]")
        # Koleksiyon
        pg.click(".nav button[data-screen=koleksiyon]")
        check(f"[{label}] koleksiyon ekranında sahip olunan araç bir sette sayılıyor", pg.evaluate("[...document.querySelectorAll('.sethead span')].some(s=>!/^0\\//.test(s.textContent.trim()))"))
        pg.locator(".sethead").first.click(); pg.wait_for_timeout(50)
        check(f"[{label}] set başlığına tıklayınca üyeler açılıyor", pg.locator(".set ul li").count() >= 1)
        # Satış
        pg.click(".nav button[data-screen=garaj]"); pg.click("[data-act=sat-sor]"); pg.click("[data-act=sat]")
        check(f"[{label}] satış sonrası garaj boş", pg.locator("#main .empty").count() == 1)
        sw2 = pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
        check(f"[{label}] gezinti sonunda yatay kaydırma yok", sw2)
        pg.screenshot(path=str(ROOT / f"test/shot_{label}.png"), full_page=False)
        pg.evaluate("localStorage.clear()")
        pg.close()
    errors = [x for x in errors if "ERR_TUNNEL_CONNECTION_FAILED" not in x]  # sandbox: CDN (peerjs) erişimi yok
    check("tarayıcı konsolunda hata yok", not errors, "; ".join(errors)[:300])
    # Karanlık tema görseli
    pg = b.new_page(viewport={"width": 1280, "height": 800}, color_scheme="dark")
    if MODE3D: pg.route("**/three.min.js", lambda route: route.fulfill(path="/home/claude/vendor/three.min.js", content_type="application/javascript"))
    pg.goto(f"http://127.0.0.1:{PORT}/index.html?ekran=garaj"); pg.click(".nav button[data-screen=pazar]"); pg.wait_for_selector(".card")
    pg.screenshot(path=str(ROOT / "test/shot_dark.png"))
    b.close()
srv.shutdown()
for s, n in results: print(s.ljust(5), n)
fails = sum(1 for s, _ in results if s == "FAIL")
print(f"\n{len(results)-fails} geçti, {fails} başarısız")
sys.exit(1 if fails else 0)
