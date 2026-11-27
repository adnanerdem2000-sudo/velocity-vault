# -*- coding: utf-8 -*-
"""Velocity Vault katalog üreticisi.
Elle yazılmış araçlar (data/cars_handmade.json) korunur; buradaki soyağacı tablosundan yeni araçlar üretilir,
dönem/gövde/kategori formüllarıyla istatistik türetilir, doğrulanır ve data/cars.json yazılır.
Çalıştır: python3 tools/gen_catalog.py
"""
import json, hashlib, re, pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent
D = ROOT / "data"

def h(s):
    return int(hashlib.sha1(s.encode("utf-8")).hexdigest()[:8], 16)
def vary(seed, lo, hi):
    return lo + (hi - lo) * ((h(seed) % 1000) / 999.0)
def slug(s):
    s = s.lower()
    for a, b in {"ı":"i","ş":"s","ğ":"g","ü":"u","ö":"o","ç":"c","é":"e","è":"e","ê":"e","à":"a"}.items(): s = s.replace(a, b)
    return re.sub(r"[^a-z0-9]+", "_", s).strip("_")
def era_of(y):
    return "40s" if y < 1950 else "50s" if y < 1960 else "60s" if y < 1970 else "70s" if y < 1980 else "80s" if y < 1990 else "90s" if y < 2000 else "2000s" if y < 2010 else "2010s" if y < 2020 else "2020s"

# ---------------------------------------------------------------- Markalar
BRANDS = {
 "Orbis":{"country":"Türkiye","style":"Ekonomik ve pratik","light":"slim","grille":"slot","rim":5,"accent":"#5fb3e6","badge":"#2b6cb0","palette":["#9fb3c8","#5b6670","#e8e4d8","#2b6cb0","#c8102e"]},
 "Lindqvist":{"country":"İsveç","style":"Güvenli hız, turbo wagon geleneği","light":"rect","grille":"bars","rim":6,"accent":"#c9ccd1","badge":"#1f3b6b","palette":["#2f4858","#8c1c2b","#d9d9d9","#1f3b6b","#5c6b4a"]},
 "Kiryu":{"country":"Japonya","style":"Hafif, yüksek devirli, modifiyeye açık","light":"angular","grille":"mesh","rim":5,"rimWidth":2.6,"accent":"#e02b2b","badge":"#b4121b","palette":["#c8102e","#e8e4d8","#3a3f8f","#f2c230","#101418","#2bb5a0"]},
 "Rheinwerk":{"country":"Almanya","style":"Hassas mühendislik, otoban hızı","light":"rect","grille":"twin","rim":10,"rimWidth":1.3,"accent":"#c9ccd1","badge":"#1a2a44","palette":["#1f2a44","#d9d9d9","#101418","#b4121b","#3a6ea5"]},
 "Falcone":{"country":"İtalya","style":"Egzotik, teatral, V12 operası","light":"slim","grille":"mesh","rim":5,"rimWidth":3.2,"rimColor":"#2a2d33","accent":"#f2c230","badge":"#f2c230","palette":["#d42a1f","#f2c230","#101418","#e8e4d8","#1d4ed8"]},
 "Meridian":{"country":"ABD","style":"Büyük motor, uzun kaput, düz yol","light":"rect","grille":"chrome","rim":5,"rimWidth":3,"accent":"#d9dde3","badge":"#a51d2d","palette":["#e07b00","#0a0a0a","#1d4ed8","#2bb5a0","#f2c230","#a51d2d"]},
 "Hollis & Ward":{"country":"İngiltere","style":"Zarif klasikler, tel jant, krom","light":"round","grille":"chrome","rim":8,"rimWidth":1.1,"accent":"#d9dde3","badge":"#0b5d3b","palette":["#0b5d3b","#003b2f","#8c1c2b","#e8e4d8","#1f3b6b"]},
 "Chevalier":{"country":"Fransa","style":"Hafif, çevik, karakterli","light":"rect","grille":"slot","rim":4,"rimWidth":3.4,"accent":"#c9ccd1","badge":"#1d4ed8","palette":["#f4f4f2","#1d4ed8","#c8102e","#9aa3ad","#f2c230"]},
 "Tundra":{"country":"ABD","style":"Dayanıklı arazi ve SUV","light":"rect","grille":"bars","rim":6,"rimWidth":2.6,"accent":"#5c6b4a","badge":"#3b4a2e","palette":["#5c6b4a","#e07b00","#1b1b1b","#9aa3ad","#8c1c2b"]},
 "Voltara":{"country":"ABD","style":"Elektrikli, pürüzsüz, sessiz güç","light":"slim","grille":"none","rim":5,"rimWidth":2,"rimColor":"#9aa3ad","accent":"#9ad1ff","badge":"#101418","palette":["#dfe6ee","#101418","#9ad1ff","#c8102e","#2f4858"]},
 "Sakura Micro":{"country":"Japonya","style":"Kei: küçük, uzun, akıllı","light":"round","grille":"slot","rim":4,"rimWidth":2.4,"accent":"#f7b6c2","badge":"#e75480","palette":["#f7b6c2","#1d4ed8","#e8e4d8","#2bb5a0","#f2c230"]},
 "Baskerville":{"country":"İngiltere","style":"Çamur, çiftlik, krallık","light":"round","grille":"bars","rim":5,"rimWidth":2.8,"rimColor":"#e9e6dc","accent":"#5c6b4a","badge":"#2f4858","palette":["#5c6b4a","#2f4858","#e8e4d8","#8c1c2b"]},
 "Nordvik":{"country":"Norveç","style":"Ticari araçlar, fiyort dayanıklılığı","light":"rect","grille":"bars","rim":6,"rimWidth":2.2,"rimColor":"#9aa3ad","accent":"#c9ccd1","badge":"#1f6f8b","palette":["#f4f4f2","#1f6f8b","#9aa3ad","#2f4858"]},
 "Atlas Motor":{"country":"Türkiye","style":"Kamyon ve pickup, yük taşır","light":"rect","grille":"chrome","rim":6,"rimWidth":2.8,"rimColor":"#9aa3ad","accent":"#d9dde3","badge":"#c46a1a","palette":["#c46a1a","#f4f4f2","#1b1b1b","#2f4858"]},
 "Daehan":{"country":"Güney Kore","style":"Hızlı öğrenen, cesur tasarım, uzun garanti","light":"angular","grille":"mesh","rim":5,"rimWidth":2.2,"accent":"#2bb5a0","badge":"#0f4c81","palette":["#0f4c81","#e8e4d8","#2bb5a0","#101418","#c8102e"]},
 "Aurelio":{"country":"İtalya","style":"Küçük, neşeli, şehirli","light":"round","grille":"slot","rim":4,"rimWidth":2.6,"accent":"#f2c230","badge":"#2bb5a0","palette":["#2bb5a0","#f2c230","#f4f4f2","#c8102e","#9fb3c8"]},
 "Castellane":{"country":"Fransa","style":"Lüks, konfor, hidropnömatik zarafet","light":"slim","grille":"chrome","rim":8,"rimWidth":1.3,"accent":"#d9dde3","badge":"#5a3e85","palette":["#5a3e85","#101418","#e8e4d8","#8c1c2b","#2f4858"]},
 "Vostok":{"country":"Rusya","style":"Soğuğa dayanıklı, basit, yıkılmaz","light":"round","grille":"bars","rim":5,"rimWidth":2.8,"rimColor":"#e9e6dc","accent":"#9aa3ad","badge":"#8c1c2b","palette":["#5c6b4a","#9aa3ad","#e8e4d8","#8c1c2b","#2f4858"]},
 "Ironside":{"country":"ABD","style":"Kamyon ve pickup: demir gibi","light":"rect","grille":"chrome","rim":6,"rimWidth":3,"rimColor":"#9aa3ad","accent":"#d9dde3","badge":"#1b1b1b","palette":["#1b1b1b","#8c1c2b","#f4f4f2","#1f3b6b","#e07b00"]},
 "Shinsei":{"country":"Japonya","style":"Sessiz lüks, kusursuz işçilik, gizli performans","light":"angular","grille":"mesh","rim":10,"rimWidth":1.4,"accent":"#c9ccd1","badge":"#1b1b1b","palette":["#e8e4d8","#101418","#8c1c2b","#2f4858","#9aa3ad"]},
 "Nuvola":{"country":"İtalya","style":"Trident'siz üç dişli: lüks sedan ve GT","light":"slim","grille":"chrome","rim":5,"rimWidth":3.4,"accent":"#1f3b6b","badge":"#1f3b6b","palette":["#1f3b6b","#101418","#e8e4d8","#8c1c2b","#5a3e85"]},
 "Pampa":{"country":"Avustralya","style":"Güney yarımkürenin kas ve ute geleneği","light":"rect","grille":"bars","rim":5,"rimWidth":3,"accent":"#f2c230","badge":"#e07b00","palette":["#e07b00","#f2c230","#2bb5a0","#101418","#f4f4f2"]},
}

# ---------------------------------------------------------------- Soyağacı
# Satır: (yıl, donanım, hp, kg, motor, çekiş, şanzıman, nadirlik, üretim adedi, özellikler, [renk], [fiyat override])
# motor: "<tip> <hacim L> <besleme>" örn. "benzin 2.3 turbo", "benzin V8 5.7 atm", "dizel 2.5 turbo", "elektrik 0 ikili", "hibrit V6 3.5 turbo+e"
L = {}
def M(brand, model, body, cat, rows, tags=()):
    L.setdefault(brand, []).append({"model": model, "body": body, "cat": cat, "rows": rows, "tags": list(tags)})

# Orbis
M("Orbis","Pico","hatch","Ekonomik",[(2008,"1.2 Life",75,890,"benzin 1.2 atm","FWD","man5",1,520000,[]),(2014,"1.0 Eco",70,910,"benzin 1.0 atm","FWD","man5",1,610000,[])],["sehir_dostu"])
M("Orbis","Vela","sedan","Sedan",[(2010,"1.6 Comfort",105,1240,"benzin 1.6 atm","FWD","man5",1,300000,[]),(2022,"1.5 TSi",150,1330,"benzin 1.5 turbo","FWD","dct7",1,210000,[])],["sehir_dostu"])
M("Orbis","Tempo","wagon","Station Wagon",[(2012,"1.6 dCi",110,1380,"dizel 1.6 turbo","FWD","man6",1,150000,["rack"]),(2018,"1.5 dCi",130,1410,"dizel 1.5 turbo","FWD","dct7",1,120000,["rack"])],["aile_atleti"])
M("Orbis","Kombi","van","Ticari",[(2009,"Panelvan",90,1650,"dizel 1.9 turbo","FWD","man5",1,260000,[]),(2017,"Panelvan L2",120,1700,"dizel 2.0 turbo","FWD","man6",1,190000,[])],["kutu_kafalar","is_atlari"])
M("Orbis","Terra","suv","SUV",[(2015,"1.6 4x4",130,1520,"benzin 1.6 turbo","AWD","man6",1,140000,["rack"]),(2021,"1.3 Hybrid",145,1560,"hibrit 1.3 turbo+e","FWD","cvt",1,160000,["rack"])],[])
M("Orbis","Ritmo","coupe","Coupe",[(1998,"1.8 GT",140,1120,"benzin 1.8 atm","FWD","man5",2,24000,["lowroof"])],["sicak_hatch_kulubu"])
M("Orbis","Pico","hatch","Sıcak Hatch",[(2021,"GT 1.6 Turbo",205,1180,"benzin 1.6 turbo","FWD","man6",2,18000,["lip","slammed"],"#c8102e")],["sicak_hatch_kulubu"])

# Lindqvist
M("Lindqvist","Aero 70","wagon","Station Wagon",[(1998,"R Estate",250,1600,"benzin 2.3 turbo","FWD","man5",2,22000,["rack"]),(2012,"T6 Estate",304,1750,"benzin 3.0 turbo","AWD","oto6",2,40000,["rack"])],["aile_atleti"])
M("Lindqvist","S900","sedan","Sedan",[(1999,"Aero Sedan",230,1480,"benzin 2.3 turbo","FWD","man5",2,26000,[])],["aile_atleti"])
M("Lindqvist","Boreal","sedan","Sedan",[(1988,"760 Turbo",182,1420,"benzin 2.3 turbo","RWD","oto4",2,90000,[]),(1996,"850 R",240,1480,"benzin 2.3 turbo","FWD","man5",2,32000,["lip"])],["aile_atleti"])
M("Lindqvist","Fjord","suv","SUV",[(2017,"XC T5",250,2000,"benzin 2.0 turbo","AWD","oto8",1,180000,["rack"]),(2022,"XC Recharge",455,2200,"hibrit 2.0 turbo+e","AWD","oto8",2,60000,["rack"])],["akim"])
M("Lindqvist","Halo","coupe","Coupe",[(2006,"C70 T5",220,1600,"benzin 2.5 turbo","FWD","man6",2,45000,["lowroof"])],[])
M("Lindqvist","Nord","hatch","Hatchback",[(2010,"C30 R-Design",230,1400,"benzin 2.5 turbo","FWD","man6",2,30000,["lip"])],["sicak_hatch_kulubu"])

# Kiryu
M("Kiryu","RZ-7","coupe","JDM",[(1985,"GSL-SE",146,1100,"rotary 1.3 atm","RWD","man5",2,60000,["lowroof"],None,"popup"),(1992,"Turbo II",200,1250,"rotary 1.3 turbo","RWD","man5",3,20000,["lowroof","lip"],None,"popup"),(2002,"Spirit R",280,1270,"rotary 1.3 turbo","RWD","man5",4,1500,["lowroof","wing"],"#f2c230","popup")],["rotary_efsaneleri","kiryu_altin_cag"])
M("Kiryu","Hawk GT-R","coupe","JDM",[(1989,"R32",280,1430,"benzin 2.6 turbo","AWD","man5",3,43000,["lowroof","lip"]),(1999,"R34 V-Spec II",280,1560,"benzin 2.6 turbo","AWD","man6",4,11000,["wing","lowroof","widebody"]),(2009,"R35",485,1740,"benzin V6 3.8 turbo","AWD","dct6",3,30000,["lowroof","splitter"]),(2017,"R35 Nismo",600,1720,"benzin V6 3.8 turbo","AWD","dct6",4,5000,["wing","splitter","widebody"])],["kiryu_altin_cag"])
M("Kiryu","Nessa","coupe","Drift",[(1993,"S13 Turbo",205,1240,"benzin 2.0 turbo","RWD","man5",2,80000,["lowroof"],None,"popup"),(1998,"S14 Kouki",220,1280,"benzin 2.0 turbo","RWD","man5",2,60000,["lowroof","lip"])],["drift_takimi","kiryu_altin_cag"])
M("Kiryu","Kaze","roadster","JDM",[(1999,"NB 1.8",146,1065,"benzin 1.8 atm","RWD","man6",2,180000,[]),(2016,"ND RF",184,1040,"benzin 2.0 atm","RWD","man6",1,120000,[])],["ustu_acik"])
M("Kiryu","Tenshi","super","Süper",[(2010,"GT Hybrid Concept",550,1650,"hibrit V6 3.5 turbo+e","AWD","dct7",4,800,["splitter"])],[])
M("Kiryu","Yama","offroad","Arazi",[(1990,"Trail 4x4",125,1800,"benzin 2.6 atm","4WD","man5",2,70000,["spare","rack"]),(2004,"Trail Diesel",165,2050,"dizel 3.0 turbo","4WD","oto5",1,120000,["spare","rack"])],["camur_sevenler"])
M("Kiryu","Kabuto","kei","JDM",[(1998,"Turbo Z",64,780,"benzin 0.66 turbo","FWD","man5",2,50000,["lip"])],["kucuk_devler"])
M("Kiryu","Hayate","sedan","JDM",[(2006,"Evo IX",286,1400,"benzin 2.0 turbo","AWD","man6",3,15000,["wing","splitter"]),(2015,"Evo X Final",303,1550,"benzin 2.0 turbo","AWD","man5",3,1600,["wing","splitter"])],["kiryu_altin_cag"])
M("Kiryu","Tora","pickup","Pickup",[(2015,"Double Cab 4x4",180,2000,"dizel 2.4 turbo","4WD","oto6",1,400000,["lightbar"])],["is_atlari"])
M("Kiryu","Nessa","coupe","Drift",[(2022,"Z Nismo",420,1600,"benzin V6 3.0 turbo","RWD","oto9",2,12000,["lowroof","wing","splitter"],"#f2c230")],["drift_takimi"])

# Rheinwerk
M("Rheinwerk","Kurve 3","coupe","Alman Performans",[(1986,"KS 2.3 Evo",195,1200,"benzin 2.3 atm","RWD","man5",4,5000,["lowroof","wing"],"#f4f4f2"),(1992,"KS 3.0",286,1460,"benzin 3.0 atm","RWD","man5",3,70000,["lowroof"]),(2000,"KS 3.2",343,1570,"benzin 3.2 atm","RWD","man6",2,85000,["lowroof"]),(2015,"KS 3.0 Turbo",431,1560,"benzin 3.0 turbo","RWD","dct7",2,60000,["lowroof","lip"]),(2021,"KS Competition",510,1725,"benzin 3.0 turbo","RWD","oto8",2,40000,["lowroof","splitter"])],["atmosferik_sekizler"])
M("Rheinwerk","Tourer 5","sedan","Sedan",[(2003,"545i",333,1640,"benzin V8 4.4 atm","RWD","oto6",1,120000,[]),(2010,"550i",408,1840,"benzin V8 4.4 turbo","RWD","oto8",1,150000,[])],[])
M("Rheinwerk","Kompakt","hatch","Hatchback",[(1976,"GTX",110,810,"benzin 1.6 atm","FWD","man4",3,50000,[]),(1992,"GTX VR6",174,1200,"benzin V6 2.8 atm","FWD","man5",2,100000,[]),(2005,"GTX 2.0T",200,1340,"benzin 2.0 turbo","FWD","dct6",1,200000,[]),(2013,"GTX Clubsport",290,1360,"benzin 2.0 turbo","FWD","dct6",2,20000,["lip","splitter"]),(2020,"GTX R",320,1550,"benzin 2.0 turbo","AWD","dct7",1,90000,["lip"])],["sicak_hatch_kulubu"])
M("Rheinwerk","Alpen","suv","SUV",[(2012,"X-Drive 35",306,2100,"benzin 3.0 turbo","AWD","oto8",1,220000,["rack"])],[])
M("Rheinwerk","Kurve 1","hatch","Alman Performans",[(2012,"1KS",340,1430,"benzin 3.0 turbo","RWD","dct7",3,6300,["lowroof","widebody","lip"])],["atmosferik_sekizler"])
M("Rheinwerk","Rennsport","race","Yarış",[(1988,"DTM Evo",370,1050,"benzin 2.5 atm","RWD","seq5",5,30,["widebody","splitter","number"],"#f4f4f2")],["atmosferik_sekizler"])
M("Rheinwerk","Gelände","offroad","Arazi",[(1979,"230 G",102,1900,"benzin 2.3 atm","4WD","man4",3,30000,["spare"]),(2019,"G 63",585,2560,"benzin V8 4.0 turbo","AWD","oto9",2,25000,["spare","lifted"])],["camur_sevenler"])
M("Rheinwerk","Kurier","van","Ticari",[(2006,"Sprint 316",156,2100,"dizel 2.1 turbo","RWD","man6",1,300000,[])],["kutu_kafalar"])
M("Rheinwerk","Kaiser","hyper","Hiper",[(2010,"Hypersport 16.4",1001,1888,"benzin W16 8.0 quad-turbo","AWD","dct7",5,450,["splitter"],"#101418")],[])

# Falcone
M("Falcone","Tempesta","super","Süper",[(1999,"360 Modena",400,1390,"benzin V8 3.6 atm","RWD","man6",3,8800,[]),(2008,"430 Scuderia",510,1350,"benzin V8 4.3 atm","RWD","seq6",3,2400,["stripes","splitter"])],["italyan_opera"])
M("Falcone","Aurora","hyper","Hiper",[(2001,"Enzo",660,1365,"benzin V12 6.0 atm","RWD","seq6",5,400,["wing","splitter"],"#d42a1f"),(2011,"F70",800,1255,"benzin V12 6.3 atm","RWD","dct7",5,499,["splitter"],"#d42a1f")],["italyan_opera"])
M("Falcone","Fulmine","super","Süper",[(1987,"Testa",390,1500,"benzin F12 4.9 atm","RWD","man5",4,7000,["lowroof"]),(1995,"550 Maranello",485,1690,"benzin V12 5.5 atm","RWD","man6",3,3600,["lowroof"])],["italyan_opera"])
M("Falcone","Diavolo","hyper","Hiper",[(1991,"VT",492,1580,"benzin V12 5.7 atm","AWD","man5",4,2900,["wing","lowroof"],"#f2c230"),(2001,"Murcielago",580,1650,"benzin V12 6.2 atm","AWD","man6",3,4000,["lowroof","splitter"],"#e07b00")],["italyan_opera"])
M("Falcone","Volante","classic","Klasik",[(1965,"GTB",300,1200,"benzin V12 3.3 atm","RWD","man5",5,350,["whitewall"],"#d42a1f"),(1972,"Daytona",352,1280,"benzin V12 4.4 atm","RWD","man5",4,1400,[],"#f2c230")],["italyan_opera"])
M("Falcone","Levante","suv","SUV",[(2019,"Urus",650,2200,"benzin V8 4.0 turbo","AWD","oto8",2,20000,["splitter"],"#f2c230")],[])
M("Falcone","Corsa","race","Yarış",[(1962,"GTO",300,950,"benzin V12 3.0 atm","RWD","man5",5,36,["number"],"#d42a1f")],["italyan_opera"])

# Meridian
M("Meridian","Striker","muscle","Muscle",[(1967,"RS/SS 350",295,1500,"benzin V8 5.7 atm","RWD","man4",3,220000,["stripes"]),(1999,"SS LS1",320,1570,"benzin V8 5.7 atm","RWD","man6",2,30000,["lowroof"]),(2022,"ZL1",650,1770,"benzin V8 6.2 supercharged","RWD","man6",2,10000,["wing","splitter","scoop"],"#1d4ed8")],["buyuk_blok"])
M("Meridian","Falcon","classic","Klasik",[(1965,"GT 289 Fastback",271,1350,"benzin V8 4.7 atm","RWD","man4",3,500000,["stripes-dark","stripes"],"#2bb5a0"),(1969,"Boss 429",375,1650,"benzin V8 7.0 atm","RWD","man4",4,859,["scoop"],"#e07b00")],["buyuk_blok"])
M("Meridian","Comet","classic","Klasik",[(1961,"Impala SS",360,1680,"benzin V8 6.7 atm","RWD","oto2",3,142000,["whitewall"],"#8c1c2b")],["buyuk_blok"])
M("Meridian","Comet","roadster","Klasik",[(1959,"Convertible",250,1700,"benzin V8 5.7 atm","RWD","oto2",3,65000,["whitewall"],"#2bb5a0")],["ustu_acik","buyuk_blok"])
M("Meridian","Ranger 250","pickup","Pickup",[(2001,"XLT",260,2200,"benzin V8 5.4 atm","4WD","oto4",1,800000,[]),(2010,"Raptor",411,2700,"benzin V8 6.2 atm","4WD","oto6",2,40000,["lightbar","lifted","bigwheels"],"#1b1b1b")],["is_atlari"])
M("Meridian","Ranger 350","truck","Ticari",[(2020,"Super Duty",475,3400,"dizel V8 6.7 turbo","4WD","oto10",1,200000,["lightbar"])],["kutu_kafalar","is_atlari"])
M("Meridian","Frontier","suv","SUV",[(1996,"Bronco 4x4",205,2100,"benzin V8 5.8 atm","4WD","oto4",2,60000,["spare","rack"]),(2021,"Bronco Badlands",330,2300,"benzin V6 2.7 turbo","4WD","oto10",1,150000,["spare","lifted","rack"],"#e07b00")],["camur_sevenler"])
M("Meridian","Liberty","van","Ticari",[(1985,"Econovan",150,2300,"benzin V8 5.0 atm","RWD","oto4",1,300000,[])],["kutu_kafalar"])
M("Meridian","Patriot","sedan","Sedan",[(2008,"Police Interceptor",250,1860,"benzin V8 4.6 atm","RWD","oto4",2,100000,["lightbar"],"#f4f4f2")],[])
M("Meridian","Cutter","muscle","Muscle",[(1970,"442 W-30",370,1700,"benzin V8 7.5 atm","RWD","man4",3,19000,["scoop","stripes"],"#f2c230")],["buyuk_blok"])

# Hollis & Ward
M("Hollis & Ward","Sprite","classic","Klasik",[(1971,"Mk IV",65,750,"benzin 1.3 atm","RWD","man4",2,30000,["whitewall"])],["ingiliz_bahcesi"])
M("Hollis & Ward","Regent","coupe","İngiliz",[(2004,"DB9",450,1760,"benzin V12 5.9 atm","RWD","oto6",3,16000,["lowroof"]),(2018,"DBS Superleggera",715,1693,"benzin V12 5.2 turbo","RWD","oto8",3,3000,["lowroof","splitter"])],["ingiliz_bahcesi"])
M("Hollis & Ward","Lark","roadster","İngiliz",[(2006,"Elise S",136,860,"benzin 1.8 atm","RWD","man6",2,20000,["lip"]),(2017,"Elise Cup",250,931,"benzin 1.8 supercharged","RWD","man6",3,2000,["wing","splitter"])],["ustu_acik","ingiliz_bahcesi"])
M("Hollis & Ward","Sovereign","sedan","İngiliz",[(1998,"XJR",370,1800,"benzin V8 4.0 supercharged","RWD","oto5",2,25000,[]),(2012,"XJ Supersport",510,1800,"benzin V8 5.0 supercharged","RWD","oto8",2,12000,[])],["ingiliz_bahcesi"])
M("Hollis & Ward","Windsor","classic","Klasik",[(1955,"Silver Cloud",155,2000,"benzin 4.9 atm","RWD","oto4",4,2200,["whitewall"],"#101418")],["ingiliz_bahcesi"])
M("Hollis & Ward","Griffin","super","Süper",[(2016,"570S",570,1440,"benzin V8 3.8 turbo","RWD","dct7",3,6000,["splitter"],"#e07b00")],["ingiliz_bahcesi"])
M("Hollis & Ward","Baronet","coupe","Klasik",[(1978,"V8 Vantage",390,1800,"benzin V8 5.3 atm","RWD","man5",4,534,["lowroof","scoop"],"#003b2f")],["ingiliz_bahcesi"])
M("Hollis & Ward","Derby","hatch","Hatchback",[(1980,"Mini 1275 GT",54,640,"benzin 1.3 atm","FWD","man4",2,100000,[],"#c8102e")],["sicak_hatch_kulubu","ingiliz_bahcesi"])

# Chevalier
M("Chevalier","204","hatch","Fransız",[(1993,"Rallye 1.9",130,900,"benzin 1.9 atm","FWD","man5",2,25000,["stripes"],"#f4f4f2")],["sicak_hatch_kulubu"])
M("Chevalier","304","sedan","Fransız",[(1990,"GTi 16v",160,1150,"benzin 2.0 atm","FWD","man5",2,40000,[],"#1d4ed8")],["sicak_hatch_kulubu"])
M("Chevalier","Rallye","hatch","Fransız",[(1994,"Clio Williams",150,980,"benzin 2.0 atm","FWD","man5",3,12100,["lip"],"#1d4ed8"),(2008,"RS 197",197,1240,"benzin 2.0 atm","FWD","man6",2,20000,["lip"],"#f2c230"),(2019,"RS Trophy",300,1420,"benzin 1.8 turbo","FWD","dct6",2,15000,["splitter","lip"],"#f2c230")],["sicak_hatch_kulubu"])
M("Chevalier","Luxe","sedan","Klasik",[(1972,"SM",170,1450,"benzin V6 2.7 atm","FWD","man5",4,12900,["lowroof"],"#9aa3ad")],[])
M("Chevalier","Citadine","hatch","Ekonomik",[(2015,"1.2 PureTech",82,980,"benzin 1.2 atm","FWD","man5",1,600000,[])],["sehir_dostu"])
M("Chevalier","404","wagon","Station Wagon",[(1999,"Break 2.0 HDi",110,1400,"dizel 2.0 turbo","FWD","man5",1,200000,["rack"])],["aile_atleti"])
M("Chevalier","Mistral","coupe","Fransız",[(2003,"V6 Coupe",210,1400,"benzin V6 3.0 atm","FWD","man6",2,30000,["lowroof"])],[])
M("Chevalier","Électron","hatch","Elektrikli",[(2022,"e-City 50",136,1455,"elektrik 0 tek","FWD","ev",1,150000,[])],["akim","sehir_dostu"])

# Tundra
M("Tundra","Kodiak","suv","SUV",[(2005,"Trail 4.0",240,2100,"benzin V6 4.0 atm","4WD","oto5",1,250000,["rack"]),(2021,"TRD Pro",300,2200,"benzin V6 3.5 turbo","4WD","oto10",1,180000,["rack","lifted","lightbar"])],["camur_sevenler"])
M("Tundra","Sierra","pickup","Pickup",[(1995,"Z71",255,2200,"benzin V8 5.7 atm","4WD","oto4",1,500000,[]),(2016,"Denali",420,2500,"benzin V8 6.2 atm","4WD","oto8",1,300000,["lightbar"])],["is_atlari"])
M("Tundra","Timber","offroad","Arazi",[(1988,"FJ62",155,2100,"benzin 4.0 atm","4WD","man5",2,60000,["spare","rack"],"#e8e4d8")],["camur_sevenler"])
M("Tundra","Glacier","suv","Elektrikli",[(2024,"EV Max",600,2800,"elektrik 0 ikili","AWD","ev",1,80000,["rack"],"#9aa3ad")],["akim"])

# Voltara
M("Voltara","Ion","sedan","Elektrikli",[(2018,"Standard Range",283,1750,"elektrik 0 tek","RWD","ev",1,400000,[])],["akim"])
M("Voltara","Pulse","hatch","Elektrikli",[(2021,"Hatch 58",204,1800,"elektrik 0 tek","RWD","ev",1,300000,[])],["akim"])
M("Voltara","Nimbus","suv","Elektrikli",[(2022,"X Dual",534,2200,"elektrik 0 ikili","AWD","ev",1,350000,["rack"])],["akim"])
M("Voltara","Cargo","van","Elektrikli",[(2024,"eVan",204,2400,"elektrik 0 tek","FWD","ev",1,50000,[])],["akim","kutu_kafalar"])
M("Voltara","Spark","roadster","Elektrikli",[(2008,"Roadster Sport",288,1235,"elektrik 0 tek","RWD","ev",4,2450,["lip"],"#e07b00")],["akim","ustu_acik"])

# Sakura Micro
M("Sakura Micro","Mochi","kei","Ekonomik",[(2011,"Dolce",52,800,"benzin 0.66 atm","FWD","cvt",1,350000,[]),(2022,"Sport Turbo",64,860,"benzin 0.66 turbo","FWD","cvt",2,40000,["lip"],"#f2c230")],["kucuk_devler","sehir_dostu"])
M("Sakura Micro","Hako","van","Ticari",[(2003,"Kei Van",48,850,"benzin 0.66 atm","RWD","man5",1,500000,[],"#f4f4f2")],["kucuk_devler","kutu_kafalar"])
M("Sakura Micro","Yama","offroad","Arazi",[(1998,"Kei 4x4",64,970,"benzin 0.66 turbo","4WD","man5",2,200000,["spare"],"#2bb5a0")],["kucuk_devler","camur_sevenler"])
M("Sakura Micro","Tanto","kei","JDM",[(1991,"Cappuccino",64,700,"benzin 0.66 turbo","RWD","man5",3,28000,["lowroof"],"#c8102e")],["kucuk_devler","ustu_acik"])

# Baskerville
M("Baskerville","Moor","offroad","Arazi",[(1998,"110 Station",122,2000,"dizel 2.5 turbo","4WD","man5",2,80000,["spare","rack"]),(2020,"110 New",300,2300,"benzin 3.0 turbo","AWD","oto8",1,100000,["spare","rack","lifted"],"#e8e4d8")],["camur_sevenler","ingiliz_bahcesi"])
M("Baskerville","Heath","suv","Klasik",[(1970,"Range Classic",135,1700,"benzin V8 3.5 atm","4WD","man4",3,30000,["spare"],"#8c1c2b")],["camur_sevenler","ingiliz_bahcesi"])
M("Baskerville","Highland","suv","SUV",[(2005,"Vogue 4.4",306,2500,"benzin V8 4.4 atm","AWD","oto6",1,120000,["rack"],"#2f4858")],["ingiliz_bahcesi"])
M("Baskerville","Fen","pickup","Pickup",[(1992,"130 Crew Cab",111,2100,"dizel 2.5 turbo","4WD","man5",2,25000,["spare"])],["camur_sevenler"])

# Nordvik
M("Nordvik","Boxer","van","Ticari",[(2008,"Panelvan L1",110,1850,"dizel 2.0 turbo","FWD","man6",1,200000,[])],["kutu_kafalar"])
M("Nordvik","Lofoten","truck","Ticari",[(2012,"12t Frigo",250,5500,"dizel 7.0 turbo","RWD","oto9",1,30000,[],"#1f6f8b")],["kutu_kafalar"])
M("Nordvik","Troll","offroad","Arazi",[(1985,"Fjell 4x4",98,1850,"dizel 2.4 turbo","4WD","man5",2,22000,["spare","rack"],"#2f4858")],["camur_sevenler"])

# Atlas Motor
M("Atlas Motor","Hauler","truck","Ticari",[(2016,"3.5t Kasa",150,3000,"dizel 3.0 turbo","RWD","man6",1,80000,[]),(2021,"18t Çekici",480,8000,"dizel 13.0 turbo","RWD","oto12",1,20000,["lightbar"],"#1b1b1b")],["kutu_kafalar"])
M("Atlas Motor","Yük","pickup","Pickup",[(2012,"2.5 TDI 4x4",150,2000,"dizel 2.5 turbo","4WD","man6",1,120000,[])],["is_atlari"])
M("Atlas Motor","Kervan","van","Ticari",[(2019,"Minibüs 16+1",170,3200,"dizel 2.3 turbo","RWD","man6",1,60000,[],"#f4f4f2")],["kutu_kafalar"])

# Daehan
M("Daehan","Seoul","hatch","Ekonomik",[(2009,"1.4 Spirit",109,1180,"benzin 1.4 atm","FWD","man5",1,400000,[]),(2017,"1.0 T-GDi",120,1200,"benzin 1.0 turbo","FWD","dct7",1,350000,[])],["sehir_dostu"])
M("Daehan","Seoul","hatch","Sıcak Hatch",[(2021,"N Performance",280,1430,"benzin 2.0 turbo","FWD","dct8",2,20000,["wing","splitter"],"#2bb5a0")],["sicak_hatch_kulubu"])
M("Daehan","Hangang","sedan","Sedan",[(2013,"2.0 Executive",160,1450,"benzin 2.0 atm","FWD","oto6",1,300000,[]),(2020,"1.6 Hybrid",141,1500,"hibrit 1.6 atm+e","FWD","dct6",1,250000,[])],[])
M("Daehan","Baekdu","suv","SUV",[(2018,"2.2 CRDi 4x4",200,1900,"dizel 2.2 turbo","AWD","oto8",1,400000,["rack"])],[])
M("Daehan","Jeon","sedan","Elektrikli",[(2023,"EV6 GT",585,2100,"elektrik 0 ikili","AWD","ev",2,30000,["lip"],"#2bb5a0")],["akim"])
M("Daehan","Pony","hatch","Klasik",[(1976,"1.4",92,900,"benzin 1.4 atm","RWD","man4",3,40000,[],"#e8e4d8")],[])
M("Daehan","Imperial","sedan","Sedan",[(2021,"G90 5.0",425,2200,"benzin V8 5.0 atm","AWD","oto8",2,25000,[],"#101418")],[])
M("Daehan","Vel","coupe","Coupe",[(2012,"Turbo",186,1300,"benzin 1.6 turbo","FWD","man6",1,120000,["lowroof"],"#c8102e")],[])

# Aurelio
M("Aurelio","Pulce","kei","Klasik",[(1960,"500 D",17,500,"benzin 0.5 atm","RWD","man4",3,300000,["whitewall"],"#f4f4f2"),(1972,"500 L",18,520,"benzin 0.6 atm","RWD","man4",2,400000,[],"#2bb5a0")],["kucuk_devler"])
M("Aurelio","Pulce","hatch","Ekonomik",[(2007,"500 1.2",69,930,"benzin 1.2 atm","FWD","man5",1,900000,[]),(2020,"500e",118,1365,"elektrik 0 tek","FWD","ev",1,200000,[],"#9fb3c8")],["sehir_dostu"])
M("Aurelio","Vivace","hatch","Sıcak Hatch",[(1995,"HGT 2.0",147,1150,"benzin 2.0 atm","FWD","man5",2,30000,[],"#f2c230"),(2016,"Abarth 595",180,1035,"benzin 1.4 turbo","FWD","man5",2,60000,["lip","stripes"],"#c8102e")],["sicak_hatch_kulubu"])
M("Aurelio","Strada","pickup","Pickup",[(2005,"1.7 TD",70,1200,"dizel 1.7 turbo","FWD","man5",1,150000,[])],["is_atlari"])
M("Aurelio","Spiaggia","roadster","Klasik",[(1968,"124 Spider",90,940,"benzin 1.4 atm","RWD","man5",3,200000,[],"#c8102e"),(2016,"124 Spider",140,1050,"benzin 1.4 turbo","RWD","man6",1,50000,[],"#f4f4f2")],["ustu_acik"])
M("Aurelio","Delta","hatch","Yarış",[(1992,"Integrale Evo",210,1300,"benzin 2.0 turbo","AWD","man5",4,6000,["widebody","lip"],"#c8102e")],["sicak_hatch_kulubu"])

# Castellane
M("Castellane","Déesse","classic","Klasik",[(1958,"DS 19",75,1250,"benzin 1.9 atm","FWD","man4",4,30000,["whitewall"],"#5a3e85"),(1972,"DS 23 Pallas",141,1350,"benzin 2.3 atm","FWD","man5",3,20000,[],"#e8e4d8")],[])
M("Castellane","Présidence","sedan","Klasik",[(1975,"CX Prestige",128,1400,"benzin 2.4 atm","FWD","man5",3,25000,[],"#101418")],[])
M("Castellane","Grand Tourisme","coupe","Klasik",[(1972,"GT V6",180,1400,"benzin V6 2.7 atm","FWD","man5",4,8000,["lowroof"],"#8c1c2b")],[])
M("Castellane","Élan","sedan","Elektrikli",[(2024,"Grand EV",360,2200,"elektrik 0 ikili","AWD","ev",2,20000,[],"#5a3e85")],["akim"])

# Vostok
M("Vostok","Taiga","offroad","Arazi",[(1977,"4x4 1.6",75,1150,"benzin 1.6 atm","4WD","man4",2,500000,["spare"],"#5c6b4a"),(2021,"4x4 Urban",83,1285,"benzin 1.7 atm","4WD","man5",1,100000,["spare","rack"],"#e8e4d8")],["camur_sevenler"])
M("Vostok","Reka","sedan","Klasik",[(1970,"24",98,1420,"benzin 2.4 atm","RWD","man4",3,100000,["whitewall"],"#9aa3ad")],[])
M("Vostok","Bukhanka","van","Klasik",[(1985,"452",99,1800,"benzin 2.4 atm","4WD","man4",2,300000,["spare"],"#5c6b4a")],["kutu_kafalar","camur_sevenler"])

# Ironside
M("Ironside","Longhaul","truck","Ticari",[(1995,"W900",450,8500,"dizel 14.0 turbo","RWD","man18",2,40000,["lightbar"],"#8c1c2b"),(2015,"T680",500,8000,"dizel 13.0 turbo","RWD","oto12",1,60000,[],"#f4f4f2")],["kutu_kafalar"])
M("Ironside","Ox","pickup","Pickup",[(1979,"K10 Stepside",165,1900,"benzin V8 5.7 atm","4WD","man4",2,300000,[],"#1f3b6b"),(2008,"2500 HD",365,3000,"dizel V8 6.6 turbo","4WD","oto6",1,250000,["lightbar"],"#1b1b1b")],["is_atlari"])
M("Ironside","Bull","offroad","Arazi",[(2019,"H2 Legacy",393,2900,"benzin V8 6.2 atm","4WD","oto6",2,30000,["spare","lightbar","lifted","bigwheels"],"#f2c230")],["camur_sevenler"])

# Pampa
M("Pampa","Taipan","muscle","Muscle",[(1973,"GT-HO Phase IV",380,1600,"benzin V8 5.8 atm","RWD","man4",5,4,["scoop","stripes"],"#f2c230"),(2008,"GTS",420,1800,"benzin V8 6.0 atm","RWD","man6",2,20000,["wing","lowroof"],"#e07b00")],["buyuk_blok"])
M("Pampa","Ute","pickup","Pickup",[(1990,"V8 Ute",165,1550,"benzin V8 5.0 atm","RWD","man5",2,40000,[],"#f4f4f2"),(2014,"SS-V Redline Ute",408,1800,"benzin V8 6.2 atm","RWD","man6",2,8000,["lowroof","lip"],"#2bb5a0")],["is_atlari","buyuk_blok"])
M("Pampa","Outback","wagon","Station Wagon",[(1985,"Commodore Wagon",150,1400,"benzin V6 3.3 atm","RWD","oto4",1,120000,["rack"],"#e07b00")],["aile_atleti"])

# ---- Genişletme dalgası 2: yeni nesiller, yeni modeller, iki yeni marka ----
# Shinsei (Japon lüks / performans)
M("Shinsei","Ryu","sedan","Sedan",[(1990,"LS 400",250,1700,"benzin V8 4.0 atm","RWD","oto4",2,160000,[],"#e8e4d8"),(2007,"LS 460",380,1950,"benzin V8 4.6 atm","RWD","oto8",1,120000,[]),(2018,"LS 500h",359,2200,"hibrit V6 3.5 atm+e","AWD","cvt",1,60000,[])],[])
M("Shinsei","Kaminari","super","Süper",[(2010,"LFA",560,1480,"benzin V10 4.8 atm","RWD","seq6",5,500,["splitter","wing"],"#e8e4d8")],["kiryu_altin_cag"])
M("Shinsei","Sora","coupe","JDM",[(1991,"SC 300",225,1620,"benzin 3.0 atm","RWD","man5",2,70000,["lowroof"]),(2014,"RC F",477,1765,"benzin V8 5.0 atm","RWD","oto8",2,25000,["lowroof","splitter"]),(2021,"LC 500",477,1935,"benzin V8 5.0 atm","RWD","oto10",2,15000,["lowroof","lip"],"#8c1c2b")],[])
M("Shinsei","Hiro","suv","SUV",[(1998,"RX 300",220,1800,"benzin V6 3.0 atm","AWD","oto4",1,300000,["rack"]),(2022,"RX 500h",371,2100,"hibrit 2.4 turbo+e","AWD","oto6",1,120000,["rack"])],[])
M("Shinsei","Zen","hatch","Sıcak Hatch",[(2008,"IS-F Concept",423,1700,"benzin V8 5.0 atm","RWD","oto8",3,11000,["splitter"],"#101418")],[])
# Nuvola (İtalyan lüks GT)
M("Nuvola","Ghibli","sedan","Sedan",[(1992,"Ghibli II",306,1365,"benzin V6 2.8 turbo","RWD","man6",3,2300,["lowroof"],"#1f3b6b"),(2014,"Ghibli S",410,1810,"benzin V6 3.0 turbo","RWD","oto8",1,80000,[],"#101418")],[])
M("Nuvola","Quattro","sedan","Klasik",[(1979,"Quattroporte III",280,1900,"benzin V8 4.9 atm","RWD","oto3",3,2100,[],"#8c1c2b"),(2004,"Quattroporte V",400,1930,"benzin V8 4.2 atm","RWD","seq6",2,25000,[]),(2017,"Quattroporte GTS",530,2000,"benzin V8 3.8 turbo","RWD","oto8",2,10000,[],"#1f3b6b")],[])
M("Nuvola","Gran","coupe","Coupe",[(2007,"GranTurismo",405,1880,"benzin V8 4.2 atm","RWD","oto6",2,40000,["lowroof"],"#1f3b6b"),(2023,"GranTurismo Folgore",760,2260,"elektrik 0 üç","AWD","ev",2,5000,["lowroof","splitter"],"#e8e4d8")],["akim"])
M("Nuvola","Birdcage","race","Yarış",[(1960,"Tipo 61",250,600,"benzin 2.9 atm","RWD","man5",5,22,["number"],"#8c1c2b")],["italyan_opera"])
M("Nuvola","Bora","super","Klasik",[(1973,"Bora 4.9",320,1520,"benzin V8 4.9 atm","RWD","man5",4,564,["lowroof"],"#5a3e85")],["italyan_opera"])
M("Nuvola","Levante","suv","SUV",[(2017,"Levante S",430,2109,"benzin V6 3.0 turbo","AWD","oto8",1,60000,["rack"],"#101418")],[])
M("Nuvola","Spyder","roadster","Klasik",[(1962,"3500 GT Vignale",235,1400,"benzin 3.5 atm","RWD","man5",5,242,["whitewall"],"#e8e4d8"),(2002,"Spyder GT",390,1720,"benzin V8 4.2 atm","RWD","seq6",2,10000,[],"#1f3b6b")],["ustu_acik"])
# Orbis
M("Orbis","Vela","sedan","Sedan",[(2004,"1.4 Classic",90,1150,"benzin 1.4 atm","FWD","man5",1,280000,[])],["sehir_dostu"])
M("Orbis","Tempo","wagon","Station Wagon",[(2024,"Hybrid Tourer",160,1480,"hibrit 1.6 atm+e","FWD","cvt",1,60000,["rack"])],["aile_atleti"])
M("Orbis","Terra","suv","Elektrikli",[(2025,"e-Terra 400",204,1900,"elektrik 0 tek","FWD","ev",1,40000,["rack"],"#5fb3e6")],["akim"])
M("Orbis","Yıldız","classic","Klasik",[(1971,"Sedan 1.3",55,900,"benzin 1.3 atm","RWD","man4",3,70000,[],"#e8e4d8"),(1988,"Şahin 1.6",80,980,"benzin 1.6 atm","RWD","man5",2,400000,[],"#9fb3c8")],[])
M("Orbis","Kombi","van","Ticari",[(2024,"e-Kombi",136,1900,"elektrik 0 tek","FWD","ev",1,30000,[],"#f4f4f2")],["kutu_kafalar","akim"])
# Lindqvist
M("Lindqvist","Boreal","sedan","Klasik",[(1972,"144 GL",100,1250,"benzin 2.0 atm","RWD","man4",2,120000,[],"#e8e4d8"),(1983,"240 Turbo",155,1350,"benzin 2.1 turbo","RWD","man4",2,90000,[],"#2f4858")],["aile_atleti"])
M("Lindqvist","Aero 70","wagon","Station Wagon",[(2020,"V90 CC",300,1950,"benzin 2.0 turbo","AWD","oto8",1,60000,["rack","lifted"],"#5c6b4a")],["aile_atleti"])
M("Lindqvist","Halo","coupe","Klasik",[(1961,"P1800",100,1100,"benzin 1.8 atm","RWD","man4",3,39000,["whitewall"],"#8c1c2b")],[])
M("Lindqvist","Fjord","suv","Elektrikli",[(2024,"EX90",517,2800,"elektrik 0 ikili","AWD","ev",1,40000,["rack"],"#2f4858")],["akim"])
M("Lindqvist","Nord","hatch","Elektrikli",[(2023,"EX30 Twin",428,1850,"elektrik 0 ikili","AWD","ev",1,90000,[],"#d9d9d9")],["akim"])
# Kiryu
M("Kiryu","RZ-7","coupe","JDM",[(1978,"SA22C",105,1000,"rotary 1.1 atm","RWD","man5",3,45000,["lowroof"],None,"popup")],["rotary_efsaneleri"])
M("Kiryu","Hawk GT-R","coupe","JDM",[(1971,"Hakosuka",160,1100,"benzin 2.0 atm","RWD","man5",5,1945,["lowroof"],"#e8e4d8"),(1995,"R33",280,1540,"benzin 2.6 turbo","AWD","man5",3,16000,["lowroof","lip"],"#9aa3ad")],["kiryu_altin_cag"])
M("Kiryu","Nessa","coupe","Drift",[(1989,"S13 180",175,1200,"benzin 1.8 turbo","RWD","man5",2,90000,["lowroof"],None,"popup"),(2009,"370Z",332,1500,"benzin V6 3.7 atm","RWD","man6",1,80000,["lowroof"])],["drift_takimi"])
M("Kiryu","Kaze","roadster","JDM",[(2005,"NC 2.0",170,1120,"benzin 2.0 atm","RWD","man6",1,150000,[],"#101418")],["ustu_acik"])
M("Kiryu","Hayate","sedan","JDM",[(1996,"Evo IV",280,1350,"benzin 2.0 turbo","AWD","man5",3,9000,["wing","splitter"],"#e8e4d8"),(2001,"Evo VII",280,1400,"benzin 2.0 turbo","AWD","man5",3,12000,["wing"],"#c8102e")],["kiryu_altin_cag"])
M("Kiryu","Yama","offroad","Arazi",[(1981,"Trail 60",135,2000,"benzin 4.2 atm","4WD","man4",2,100000,["spare","rack"],"#e8e4d8"),(2022,"Trail 300",309,2500,"dizel V6 3.3 turbo","4WD","oto10",1,80000,["spare","rack","lifted"],"#5c6b4a")],["camur_sevenler"])
M("Kiryu","Kabuto","kei","JDM",[(2016,"S660",64,830,"benzin 0.66 turbo","RWD","man6",2,30000,["lowroof"],"#f2c230")],["kucuk_devler"])
M("Kiryu","Shiro","hatch","JDM",[(1999,"Type R EK9",185,1050,"benzin 1.6 atm","FWD","man5",3,16000,["wing","lip"],"#e8e4d8"),(2017,"Type R FK8",320,1380,"benzin 2.0 turbo","FWD","man6",2,45000,["wing","splitter","widebody"],"#e8e4d8"),(2023,"Type R FL5",329,1430,"benzin 2.0 turbo","FWD","man6",2,30000,["wing","splitter"],"#c8102e")],["sicak_hatch_kulubu","kiryu_altin_cag"])
M("Kiryu","Tora","pickup","Pickup",[(1989,"Single Cab 4x4",115,1500,"dizel 2.4 atm","4WD","man5",2,500000,[],"#e8e4d8")],["is_atlari"])
M("Kiryu","Tenshi","super","Süper",[(1992,"NSX",274,1370,"benzin V6 3.0 atm","RWD","man5",3,18000,["lowroof"],"#c8102e","popup")],["kiryu_altin_cag"])
# Rheinwerk
M("Rheinwerk","Kurve 3","coupe","Alman Performans",[(1982,"323i Baur",143,1150,"benzin 2.3 atm","RWD","man5",2,40000,["lowroof"],"#f4f4f2")],[])
M("Rheinwerk","Kompakt","hatch","Hatchback",[(1998,"GTX 1.8T",150,1250,"benzin 1.8 turbo","FWD","man5",1,300000,[]),(2024,"GTX Clubsport 2024",300,1460,"benzin 2.0 turbo","FWD","dct7",1,50000,["lip","splitter"],"#3a6ea5")],["sicak_hatch_kulubu"])
M("Rheinwerk","Tourer 5","wagon","Station Wagon",[(1996,"540i Touring",286,1700,"benzin V8 4.4 atm","RWD","man6",2,20000,["rack"],"#1f2a44"),(2018,"M5 Touring Concept",625,1950,"benzin V8 4.4 turbo","AWD","oto8",3,3000,["rack","lip"],"#101418")],["aile_atleti"])
M("Rheinwerk","Gelände","offroad","Arazi",[(1990,"300 GE",170,2200,"benzin 3.0 atm","4WD","oto4",2,20000,["spare"],"#5c6b4a")],["camur_sevenler"])
M("Rheinwerk","Stern","classic","Klasik",[(1955,"300 SL",215,1295,"benzin 3.0 atm","RWD","man4",5,1400,["whitewall"],"#d9d9d9"),(1971,"280 SE 3.5 Coupe",200,1600,"benzin V8 3.5 atm","RWD","oto4",4,4500,["whitewall"],"#101418")],[])
M("Rheinwerk","Stern","roadster","Klasik",[(1963,"230 SL Pagoda",150,1300,"benzin 2.3 atm","RWD","man4",4,19000,["whitewall"],"#e8e4d8"),(1989,"500 SL",326,1800,"benzin V8 5.0 atm","RWD","oto4",2,80000,[],"#8c1c2b")],["ustu_acik"])
M("Rheinwerk","Rennsport","race","Yarış",[(2012,"GT3 RSR",460,1200,"benzin 4.0 atm","RWD","seq6",5,40,["widebody","wing","number","splitter"],"#f4f4f2")],[])
M("Rheinwerk","Flach","super","Süper",[(1973,"911 RS 2.7",210,975,"benzin 2.7 atm","RWD","man5",5,1580,["lowroof","lip"],"#f4f4f2"),(1995,"911 GT2",430,1290,"benzin 3.6 turbo","RWD","man6",5,194,["wing","widebody"],"#f2c230"),(2004,"Carrera GT",612,1380,"benzin V10 5.7 atm","RWD","man6",5,1270,["splitter"],"#d9d9d9"),(2019,"911 Turbo S",650,1640,"benzin 3.8 turbo","AWD","dct8",2,20000,["lowroof"],"#1f2a44")],["atmosferik_sekizler"])
M("Rheinwerk","Alpen","suv","Elektrikli",[(2023,"iX M60",619,2584,"elektrik 0 ikili","AWD","ev",1,30000,["rack"],"#101418")],["akim"])
M("Rheinwerk","Kurier","van","Klasik",[(1965,"T1 Bulli",44,1100,"benzin 1.5 atm","RWD","man4",4,40000,["whitewall"],"#2bb5a0"),(1982,"T3 Westfalia",78,1500,"benzin 1.9 atm","RWD","man4",3,60000,["rack"],"#e8e4d8")],["kutu_kafalar"])
# Falcone
M("Falcone","Tempesta","super","Süper",[(1985,"328 GTS",270,1270,"benzin V8 3.2 atm","RWD","man5",3,7400,["lowroof"],"#d42a1f","popup"),(1994,"F355",380,1350,"benzin V8 3.5 atm","RWD","man6",3,11000,["lowroof"],"#f2c230","popup"),(2019,"F8 Tributo",720,1435,"benzin V8 3.9 turbo","RWD","dct7",3,6000,["splitter"],"#d42a1f")],["italyan_opera"])
M("Falcone","Volante","classic","Klasik",[(1957,"250 TR",300,800,"benzin V12 3.0 atm","RWD","man4",5,34,["whitewall"],"#d42a1f")],["italyan_opera"])
M("Falcone","Fulmine","coupe","Süper",[(2011,"FF",660,1880,"benzin V12 6.3 atm","AWD","dct7",3,2300,["lowroof"],"#1d4ed8")],["italyan_opera"])
M("Falcone","Diavolo","super","Süper",[(2014,"Huracan",610,1422,"benzin V10 5.2 atm","AWD","dct7",2,20000,["lowroof","splitter"],"#2bb5a0"),(1974,"Countach LP400",375,1065,"benzin V12 4.0 atm","RWD","man5",5,150,["lowroof","wing"],"#f2c230")],["italyan_opera"])
M("Falcone","Scudo","muscle","Muscle",[(1970,"Dino 246",195,1080,"benzin V6 2.4 atm","RWD","man5",4,3700,["lowroof"],"#f2c230")],["italyan_opera"])
# Meridian
M("Meridian","Striker","muscle","Muscle",[(1987,"IROC-Z",225,1500,"benzin V8 5.7 atm","RWD","oto4",2,40000,["lowroof"],"#1b1b1b"),(2010,"SS 6.2",426,1750,"benzin V8 6.2 atm","RWD","man6",1,80000,["stripes"],"#f2c230")],["buyuk_blok"])
M("Meridian","Falcon","muscle","Muscle",[(1987,"GT 5.0 Fox",225,1420,"benzin V8 5.0 atm","RWD","man5",2,150000,[],"#1b1b1b"),(2003,"Cobra Terminator",390,1650,"benzin V8 4.6 supercharged","RWD","man6",3,13000,["scoop"],"#1d4ed8"),(2020,"Shelby GT500",760,1900,"benzin V8 5.2 supercharged","RWD","dct7",3,8000,["wing","splitter","stripes"],"#2bb5a0")],["buyuk_blok"])
M("Meridian","Comet","classic","Klasik",[(1957,"Bel Air Convertible",283,1600,"benzin V8 4.6 atm","RWD","oto2",4,47000,["whitewall"],"#2bb5a0")],["buyuk_blok","ustu_acik"])
M("Meridian","Corsair","roadster","Muscle",[(1963,"Sting Ray",360,1400,"benzin V8 5.4 atm","RWD","man4",4,21000,[],"#8c1c2b"),(1990,"ZR-1",375,1600,"benzin V8 5.7 atm","RWD","man6",3,6900,["lowroof"],"#e07b00"),(2020,"C8 Stingray",495,1530,"benzin V8 6.2 atm","RWD","dct8",2,40000,["lowroof","splitter"],"#e07b00")],["buyuk_blok","ustu_acik"])
M("Meridian","Ranger 250","pickup","Pickup",[(1979,"F-150 Ranger",160,2000,"benzin V8 5.8 atm","4WD","man4",2,300000,[],"#1d4ed8"),(2023,"Lightning",580,2900,"elektrik 0 ikili","AWD","ev",1,40000,["lightbar"],"#a51d2d")],["is_atlari"])
M("Meridian","Frontier","suv","SUV",[(1984,"Blazer K5",165,2200,"benzin V8 5.7 atm","4WD","oto4",2,80000,["spare"],"#f2c230")],["camur_sevenler"])
M("Meridian","Liberty","van","Ticari",[(2016,"Transit 350",275,2400,"benzin V6 3.5 turbo","RWD","oto6",1,250000,[],"#f4f4f2")],["kutu_kafalar"])
M("Meridian","Patriot","sedan","Klasik",[(1964,"Galaxie 500",300,1800,"benzin V8 6.4 atm","RWD","oto3",3,200000,["whitewall"],"#1d4ed8")],["buyuk_blok"])
# Hollis & Ward
M("Hollis & Ward","Sprite","roadster","Klasik",[(1959,"Frogeye",43,660,"benzin 0.9 atm","RWD","man4",3,49000,["whitewall"],"#0b5d3b")],["ustu_acik","ingiliz_bahcesi"])
M("Hollis & Ward","Regent","coupe","İngiliz",[(1964,"DB5",282,1500,"benzin 4.0 atm","RWD","man5",5,1059,["whitewall"],"#9aa3ad"),(1995,"DB7",335,1750,"benzin 3.2 supercharged","RWD","man5",3,7000,["lowroof"],"#0b5d3b")],["ingiliz_bahcesi"])
M("Hollis & Ward","Lark","roadster","İngiliz",[(1962,"Elan",105,680,"benzin 1.6 atm","RWD","man4",4,12000,[],"#f2c230","popup"),(1996,"Elise S1",118,725,"benzin 1.8 atm","RWD","man5",3,10000,["lip"],"#e8e4d8")],["ustu_acik","ingiliz_bahcesi"])
M("Hollis & Ward","Sovereign","sedan","İngiliz",[(1968,"XJ6",245,1700,"benzin 4.2 atm","RWD","oto3",3,80000,["whitewall"],"#1f3b6b"),(1961,"E-Type Coupe",265,1250,"benzin 3.8 atm","RWD","man4",5,72000,[],"#8c1c2b")],["ingiliz_bahcesi"])
M("Hollis & Ward","Windsor","classic","Klasik",[(1975,"Camargue",220,2300,"benzin V8 6.75 atm","RWD","oto3",4,531,[],"#e8e4d8"),(2010,"Ghost",563,2360,"benzin V12 6.6 turbo","RWD","oto8",2,10000,[],"#101418")],["ingiliz_bahcesi"])
M("Hollis & Ward","Griffin","super","Süper",[(1992,"F1",627,1138,"benzin V12 6.1 atm","RWD","man6",5,106,["splitter"],"#e07b00"),(2013,"P1",916,1450,"hibrit V8 3.8 turbo+e","RWD","dct7",5,375,["wing","splitter"],"#f2c230")],["ingiliz_bahcesi"])
M("Hollis & Ward","Derby","hatch","Hatchback",[(1964,"Mini Cooper S",76,640,"benzin 1.3 atm","FWD","man4",3,45000,["whitewall"],"#8c1c2b"),(2002,"Mini Cooper S R53",163,1140,"benzin 1.6 supercharged","FWD","man6",1,200000,["stripes"],"#1f3b6b"),(2021,"Mini JCW",231,1300,"benzin 2.0 turbo","FWD","oto8",1,60000,["stripes","lip"],"#e8e4d8")],["sicak_hatch_kulubu","ingiliz_bahcesi"])
M("Hollis & Ward","Fen","suv","SUV",[(2016,"Bentayga W12",608,2440,"benzin W12 6.0 turbo","AWD","oto8",2,10000,["rack"],"#003b2f")],["ingiliz_bahcesi"])
# Chevalier
M("Chevalier","204","hatch","Fransız",[(1984,"205 GTi 1.6",105,850,"benzin 1.6 atm","FWD","man5",2,90000,[],"#c8102e")],["sicak_hatch_kulubu"])
M("Chevalier","Rallye","hatch","Yarış",[(1985,"205 T16 Evo 2",480,910,"benzin 1.8 turbo","AWD","man5",5,20,["widebody","wing","number"],"#f4f4f2")],["sicak_hatch_kulubu"])
M("Chevalier","Luxe","sedan","Klasik",[(1955,"Traction Avant",56,1100,"benzin 1.9 atm","FWD","man3",3,80000,["whitewall"],"#101418"),(1989,"XM V6",170,1400,"benzin V6 3.0 atm","FWD","man5",2,30000,[],"#9aa3ad")],[])
M("Chevalier","Citadine","hatch","Ekonomik",[(1972,"Renault 5",47,730,"benzin 0.9 atm","FWD","man4",2,500000,[],"#f2c230"),(1998,"Twingo",58,790,"benzin 1.2 atm","FWD","man5",1,700000,[],"#2bb5a0"),(2024,"e-Twingo",82,1100,"elektrik 0 tek","RWD","ev",1,50000,[],"#f2c230")],["sehir_dostu"])
M("Chevalier","404","wagon","Klasik",[(1962,"404 Break",72,1150,"benzin 1.6 atm","RWD","man4",2,200000,["rack"],"#9aa3ad")],["aile_atleti"])
M("Chevalier","Mistral","coupe","Klasik",[(1972,"504 Coupe",104,1200,"benzin 2.0 atm","RWD","man4",3,25000,["lowroof"],"#c8102e"),(1981,"Alpine A310",150,1000,"benzin V6 2.7 atm","RWD","man5",3,9000,["lowroof"],"#1d4ed8")],[])
M("Chevalier","Alpin","coupe","Fransız",[(1963,"A110 Berlinette",95,620,"benzin 1.1 atm","RWD","man4",4,7000,["lowroof"],"#1d4ed8"),(2018,"A110 Pure",252,1080,"benzin 1.8 turbo","RWD","dct7",2,20000,["lowroof"],"#1d4ed8")],["sicak_hatch_kulubu"])
M("Chevalier","Électron","suv","Elektrikli",[(2024,"Scenic E-Tech",218,1800,"elektrik 0 tek","FWD","ev",1,40000,["rack"],"#9aa3ad")],["akim"])
# Tundra
M("Tundra","Kodiak","suv","SUV",[(1996,"Trail 3.4",183,1900,"benzin V6 3.4 atm","4WD","man5",1,300000,["rack","spare"],"#5c6b4a")],["camur_sevenler"])
M("Tundra","Sierra","pickup","Pickup",[(2024,"Hybrid Max",437,2600,"hibrit V6 3.4 turbo+e","4WD","oto10",1,80000,["lightbar"],"#1b1b1b")],["is_atlari"])
M("Tundra","Timber","offroad","Arazi",[(1972,"FJ40",125,1900,"benzin 4.2 atm","4WD","man4",3,40000,["spare"],"#e07b00"),(2007,"FJ Cruiser",239,1950,"benzin V6 4.0 atm","4WD","oto5",2,70000,["spare","rack"],"#f2c230")],["camur_sevenler"])
M("Tundra","Prairie","wagon","Station Wagon",[(1988,"Camry Wagon",130,1350,"benzin 2.5 atm","FWD","oto4",1,200000,["rack"],"#9aa3ad")],["aile_atleti"])
# Voltara
M("Voltara","Ion","sedan","Elektrikli",[(2012,"Model S P85",416,2100,"elektrik 0 tek","RWD","ev",2,50000,[],"#c8102e")],["akim"])
M("Voltara","Nimbus","suv","Elektrikli",[(2016,"Model X P90D",762,2440,"elektrik 0 ikili","AWD","ev",2,30000,["rack"],"#dfe6ee")],["akim"])
M("Voltara","Cargo","pickup","Elektrikli",[(2023,"Cybertruck",845,3100,"elektrik 0 üç","AWD","ev",2,40000,["lightbar"],"#9aa3ad")],["akim","is_atlari"])
M("Voltara","Spark","roadster","Elektrikli",[(2026,"Roadster 2",1000,1900,"elektrik 0 üç","AWD","ev",4,2000,["splitter"],"#c8102e")],["akim","ustu_acik"])
# Sakura Micro
M("Sakura Micro","Mochi","kei","Ekonomik",[(1993,"Mira",50,650,"benzin 0.66 atm","FWD","man5",1,400000,[],"#e8e4d8"),(2004,"Copen",64,830,"benzin 0.66 turbo","FWD","oto4",2,50000,["lowroof"],"#f2c230")],["kucuk_devler"])
M("Sakura Micro","Hako","van","Ticari",[(1985,"Hijet",33,700,"benzin 0.55 atm","RWD","man4",2,300000,[],"#f4f4f2"),(2020,"Hijet Cargo",53,900,"benzin 0.66 atm","RWD","cvt",1,200000,[],"#f4f4f2")],["kucuk_devler","kutu_kafalar"])
M("Sakura Micro","Yama","offroad","Arazi",[(1981,"Jimny SJ30",28,650,"benzin 0.55 atm","4WD","man4",2,100000,["spare"],"#f2c230"),(2018,"Jimny Sierra",102,1090,"benzin 1.5 atm","4WD","man5",1,150000,["spare"],"#2bb5a0")],["kucuk_devler","camur_sevenler"])
M("Sakura Micro","Tanto","kei","JDM",[(1991,"Beat",64,760,"benzin 0.66 atm","RWD","man5",3,33000,["lowroof"],"#f2c230"),(1991,"AZ-1",64,720,"benzin 0.66 turbo","RWD","man5",4,4392,["lowroof","wing"],"#1d4ed8")],["kucuk_devler","ustu_acik"])
# Baskerville
M("Baskerville","Moor","offroad","Arazi",[(1948,"Series I",50,1200,"benzin 1.6 atm","4WD","man4",4,8000,["spare"],"#5c6b4a"),(1971,"Series III",70,1500,"benzin 2.3 atm","4WD","man4",2,440000,["spare"],"#5c6b4a")],["camur_sevenler","ingiliz_bahcesi"])
M("Baskerville","Heath","suv","SUV",[(1994,"Range P38",225,2100,"benzin V8 4.6 atm","AWD","oto4",2,100000,["spare"],"#8c1c2b"),(2022,"Range SV",530,2500,"benzin V8 4.4 turbo","AWD","oto8",2,20000,["rack"],"#101418")],["ingiliz_bahcesi"])
M("Baskerville","Highland","suv","SUV",[(2017,"Velar P380",380,1900,"benzin V6 3.0 supercharged","AWD","oto8",1,100000,["rack"],"#2f4858")],["ingiliz_bahcesi"])
M("Baskerville","Fen","pickup","Pickup",[(2024,"Defender 130",400,2600,"benzin 3.0 turbo","AWD","oto8",1,20000,["spare","rack","lifted"],"#e8e4d8")],["camur_sevenler"])
# Nordvik / Atlas / Vostok / Ironside / Pampa
M("Nordvik","Boxer","van","Elektrikli",[(2023,"e-Boxer",136,2200,"elektrik 0 tek","FWD","ev",1,40000,[],"#1f6f8b")],["kutu_kafalar","akim"])
M("Nordvik","Lofoten","truck","Ticari",[(1988,"F12 Globetrotter",400,7500,"dizel 12.0 turbo","RWD","man16",2,30000,["lightbar"],"#f4f4f2")],["kutu_kafalar"])
M("Nordvik","Troll","offroad","Arazi",[(2021,"Fjell Hybrid",300,2300,"hibrit 2.0 turbo+e","AWD","oto8",1,20000,["spare","rack","lifted"],"#2f4858")],["camur_sevenler"])
M("Atlas Motor","Yük","pickup","Pickup",[(1985,"Kamyonet 1.6",72,1300,"benzin 1.6 atm","RWD","man4",2,120000,[],"#f4f4f2")],["is_atlari"])
M("Atlas Motor","Kervan","van","Klasik",[(1978,"Minibüs 12+1",75,2000,"dizel 2.5 atm","RWD","man4",3,40000,[],"#c46a1a")],["kutu_kafalar"])
M("Atlas Motor","Hauler","truck","Ticari",[(1996,"7.5t Damper",160,3500,"dizel 4.0 turbo","RWD","man5",1,50000,[],"#c46a1a")],["kutu_kafalar"])
M("Vostok","Taiga","offroad","Arazi",[(1995,"4x4 Marsh 6x6",80,1500,"benzin 1.7 atm","4WD","man5",4,1500,["spare","bigwheels","lifted"],"#9aa3ad")],["camur_sevenler"])
M("Vostok","Reka","sedan","Klasik",[(1958,"21",70,1450,"benzin 2.4 atm","RWD","man3",4,10000,["whitewall"],"#e8e4d8"),(1982,"3102",105,1400,"benzin 2.4 atm","RWD","man4",2,60000,[],"#101418")],[])
M("Vostok","Zhiguli","sedan","Klasik",[(1976,"2106",75,1045,"benzin 1.6 atm","RWD","man4",1,4000000,[],"#8c1c2b"),(1984,"2108 Sputnik",65,900,"benzin 1.3 atm","FWD","man5",1,2000000,[],"#9aa3ad")],["sehir_dostu"])
M("Ironside","Longhaul","truck","Ticari",[(2024,"eCascadia",470,10000,"elektrik 0 ikili","RWD","ev",2,5000,["lightbar"],"#1f3b6b")],["kutu_kafalar","akim"])
M("Ironside","Ox","pickup","Pickup",[(1955,"3100 Stepside",115,1500,"benzin 3.9 atm","RWD","man3",3,200000,["whitewall"],"#e07b00"),(2021,"TRX",702,2900,"benzin V8 6.2 supercharged","4WD","oto8",2,20000,["lightbar","lifted","bigwheels","scoop"],"#8c1c2b")],["is_atlari"])
M("Ironside","Bull","offroad","Arazi",[(1992,"H1",190,3300,"dizel V8 6.5 turbo","4WD","oto4",3,12000,["spare","lifted","bigwheels"],"#5c6b4a"),(2024,"EV Edition 1",1000,4100,"elektrik 0 üç","AWD","ev",2,10000,["lightbar","lifted","bigwheels"],"#f4f4f2")],["camur_sevenler"])
M("Pampa","Taipan","muscle","Muscle",[(1971,"GT-HO Phase III",300,1550,"benzin V8 5.8 atm","RWD","man4",4,300,["scoop","stripes"],"#e07b00"),(2017,"GTSR W1",635,1800,"benzin V8 6.2 supercharged","RWD","man6",3,300,["wing","splitter"],"#101418")],["buyuk_blok"])
M("Pampa","Outback","wagon","Station Wagon",[(2006,"Sportwagon SS",260,1800,"benzin V8 6.0 atm","RWD","oto6",2,20000,["rack"],"#2bb5a0")],["aile_atleti","buyuk_blok"])
M("Pampa","Bush","offroad","Arazi",[(1996,"Patrol GQ",145,2200,"dizel 4.2 turbo","4WD","man5",2,60000,["spare","rack"],"#f4f4f2")],["camur_sevenler"])
# Daehan / Aurelio / Castellane
M("Daehan","Hangang","sedan","Sedan",[(1998,"Sonata 2.0",136,1400,"benzin 2.0 atm","FWD","oto4",1,500000,[],"#9aa3ad")],[])
M("Daehan","Vel","coupe","Coupe",[(2021,"Stinger GT",370,1780,"benzin V6 3.3 turbo","RWD","oto8",2,40000,["lowroof","lip"],"#c8102e"),(2008,"Genesis Coupe 3.8",306,1540,"benzin V6 3.8 atm","RWD","man6",2,60000,["lowroof"],"#f2c230")],[])
M("Daehan","Baekdu","suv","SUV",[(2001,"Santa Fe 2.7",173,1700,"benzin V6 2.7 atm","AWD","oto4",1,400000,["rack"],"#0f4c81"),(2023,"Palisade",291,2000,"benzin V6 3.8 atm","AWD","oto8",1,150000,["rack"],"#e8e4d8")],[])
M("Daehan","Jeon","suv","Elektrikli",[(2021,"Ioniq 5",306,2100,"elektrik 0 ikili","AWD","ev",1,200000,[],"#2bb5a0"),(2024,"Ioniq 5 N",650,2230,"elektrik 0 ikili","AWD","ev",2,15000,["wing","splitter"],"#5fb3e6")],["akim"])
M("Daehan","Pony","hatch","Klasik",[(1986,"Excel",72,900,"benzin 1.5 atm","FWD","man5",1,1000000,[],"#9aa3ad")],["sehir_dostu"])
M("Daehan","Seoul","sedan","Sedan",[(2013,"Elantra 1.6",130,1250,"benzin 1.6 atm","FWD","oto6",1,700000,[],"#e8e4d8")],["sehir_dostu"])
M("Aurelio","Pulce","hatch","Klasik",[(1983,"Uno 55",45,700,"benzin 1.1 atm","FWD","man4",1,2000000,[],"#f4f4f2"),(1985,"Uno Turbo i.e.",105,845,"benzin 1.3 turbo","FWD","man5",2,50000,["lip"],"#c8102e")],["sicak_hatch_kulubu","sehir_dostu"])
M("Aurelio","Vivace","hatch","Sıcak Hatch",[(1986,"Ritmo Abarth 130 TC",130,990,"benzin 2.0 atm","FWD","man5",2,20000,["lip"],"#f2c230"),(2007,"Grande Punto Abarth",155,1150,"benzin 1.4 turbo","FWD","man6",1,60000,["lip","stripes"],"#f4f4f2")],["sicak_hatch_kulubu"])
M("Aurelio","Strada","pickup","Pickup",[(1983,"Fiorino Pickup",45,850,"benzin 1.0 atm","FWD","man4",1,200000,[],"#2bb5a0")],["is_atlari"])
M("Aurelio","Spiaggia","roadster","Klasik",[(1958,"Jolly 500",17,480,"benzin 0.5 atm","RWD","man4",5,400,["whitewall"],"#9fb3c8")],["ustu_acik","kucuk_devler"])
M("Aurelio","Delta","hatch","Yarış",[(1985,"Delta S4",480,890,"benzin 1.8 turbo+kompresör","AWD","man5",5,200,["widebody","wing","number"],"#f4f4f2"),(1989,"Delta Integrale 16v",200,1250,"benzin 2.0 turbo","AWD","man5",3,30000,["widebody"],"#c8102e")],["sicak_hatch_kulubu"])
M("Aurelio","Dino","coupe","Klasik",[(1967,"Coupe 2000",160,1280,"benzin V6 2.0 atm","RWD","man5",4,3670,["lowroof"],"#c8102e")],["italyan_opera"])
M("Castellane","Déesse","classic","Klasik",[(1965,"DS 21 Décapotable",109,1300,"benzin 2.2 atm","FWD","man4",5,1365,["whitewall"],"#8c1c2b")],["ustu_acik"])
M("Castellane","Présidence","sedan","Klasik",[(1989,"XM",170,1400,"benzin V6 3.0 atm","FWD","man5",2,30000,[],"#5a3e85"),(2005,"C6 V6",215,1800,"benzin V6 3.0 atm","FWD","oto6",2,23000,[],"#101418")],[])
M("Castellane","Grand Tourisme","coupe","Klasik",[(1990,"SM Legacy Coupe",190,1500,"benzin V6 3.0 atm","FWD","man5",3,5000,["lowroof"],"#e8e4d8")],[])
M("Castellane","Élan","suv","Elektrikli",[(2026,"Grand EV Cross",408,2400,"elektrik 0 ikili","AWD","ev",1,15000,["rack"],"#5a3e85")],["akim"])
M("Castellane","2CV","hatch","Klasik",[(1960,"2CV AZ",12,560,"benzin 0.4 atm","FWD","man4",2,800000,[],"#9fb3c8"),(1985,"2CV Charleston",29,600,"benzin 0.6 atm","FWD","man4",2,500000,[],"#8c1c2b")],["sehir_dostu"])

# ---------------------------------------------------------------- Formüller
BODY_HANDLING = {"super":92,"hyper":94,"race":97,"coupe":78,"roadster":86,"hatch":64,"sedan":60,"wagon":57,"muscle":52,"classic":48,"kei":56,"suv":42,"offroad":36,"pickup":38,"van":34,"truck":20}
BODY_BRAKING = {"super":92,"hyper":95,"race":97,"coupe":78,"roadster":74,"hatch":64,"sedan":64,"wagon":62,"muscle":56,"classic":44,"kei":56,"suv":56,"offroad":48,"pickup":50,"van":50,"truck":42}
BODY_TOPCAP = {"truck":120,"van":180,"offroad":180,"pickup":200,"suv":260,"kei":150,"hatch":270,"sedan":290,"wagon":260,"coupe":320,"roadster":280,"muscle":300,"classic":260,"super":360,"hyper":420,"race":360}
CAT_TUNE = {"JDM":90,"Drift":92,"Muscle":80,"Alman Performans":70,"Sıcak Hatch":72,"Fransız":68,"İngiliz":50,"Ekonomik":35,"Hatchback":55,"Sedan":50,"Station Wagon":58,"Coupe":65,"Süper":50,"Hiper":25,"Yarış":10,"Klasik":45,"Elektrikli":35,"SUV":45,"Arazi":55,"Pickup":55,"Ticari":20}
TRANS = {"man4":("manuel",4),"man5":("manuel",5),"man6":("manuel",6),"man18":("manuel",18),"man16":("manuel",16),"man3":("manuel",3),"oto3":("otomatik",3),"oto2":("otomatik",2),"oto4":("otomatik",4),"oto5":("otomatik",5),"oto6":("otomatik",6),"oto8":("otomatik",8),"oto9":("otomatik",9),"oto10":("otomatik",10),"oto12":("otomatik",12),"cvt":("CVT",1),"dct6":("çift kavramalı",6),"dct7":("çift kavramalı",7),"dct8":("çift kavramalı",8),"seq5":("sekansiyel",5),"seq6":("sekansiyel",6),"ev":("tek vites",1)}

def parse_engine(s):
    parts = s.split()
    typ = []; disp = None; asp = []
    for p in parts:
        if disp is None and re.match(r"^\d+(\.\d+)?$", p): disp = float(p)
        elif disp is None: typ.append(p)
        else: asp.append(p)
    typ = " ".join(typ); asp = " ".join(asp)
    asp = {"atm":"atmosferik","turbo":"turbo","quad-turbo":"quad-turbo","supercharged":"kompresör","tek":"tek motor","ikili":"çift motor","turbo+e":"turbo + elektrik","atm+e":"atmosferik + elektrik"}.get(asp, asp)
    return typ, disp or 0, asp

def torque(hp, typ, asp):
    k = 1.15
    if "dizel" in typ: k = 2.3
    elif "elektrik" in typ: k = 1.35
    elif "hibrit" in typ: k = 1.3
    elif "turbo" in asp or "kompresör" in asp: k = 1.4
    elif "V8" in typ: k = 1.45
    elif "rotary" in typ: k = 1.05
    return round(hp * k / 5) * 5

def gen(brand, m, row):
    year, trim, hp, kg, eng, drv, tr, rarity, prod, feats = row[:10]
    color = row[10] if len(row) > 10 and row[10] else None
    light = row[11] if len(row) > 11 else None
    body, cat = m["body"], m["cat"]
    base_id = f"{slug(brand)}_{slug(m['model'])}_{year}"
    seed = base_id + trim
    typ, disp, asp = parse_engine(eng)
    is_ev = typ.startswith("elektrik")
    pw = hp / kg
    # hızlanma
    accel = 0.78 + 0.949 / pw
    if drv == "AWD": accel *= 0.95
    if body in ("muscle","classic") and drv == "RWD": accel *= 1.12
    if body in ("truck","van","offroad","pickup"): accel *= 1.08
    if year < 1980: accel *= 1.15
    if is_ev: accel *= 0.92
    accel = max(2.0, round(accel * vary(seed + "a", 0.96, 1.04), 1))
    # azami hız
    top = 39 * hp ** (1/3)
    if body in ("suv","pickup","van","truck","offroad"): top *= 0.85
    if year < 1975: top *= 0.88
    if is_ev and body not in ("super","hyper"): top = min(top, 250)
    top = int(min(BODY_TOPCAP[body], round(top * vary(seed + "t", 0.97, 1.03) / 5) * 5))
    # yol tutuş & fren
    hnd = BODY_HANDLING[body] + (-12 if year < 1975 else -6 if year < 1990 else 0 if year < 2010 else 4) + pw * 20
    if "widebody" in feats: hnd += 3
    if "slammed" in feats: hnd += 4
    if "lifted" in feats: hnd -= 4
    hnd = int(max(20, min(99, round(hnd + vary(seed + "h", -3, 3)))))
    brk = BODY_BRAKING[body] + (-18 if year < 1975 else -10 if year < 1990 else -3 if year < 2005 else 6) + pw * 15
    brk = int(max(20, min(99, round(brk + vary(seed + "b", -3, 3)))))
    # tüketim
    if is_ev: cons = 12 + kg * 0.002 + hp * 0.004
    else:
        cons = 3 + hp * 0.014 + kg * 0.0018
        if "dizel" in typ: cons *= 0.8
        if "hibrit" in typ: cons *= 0.7
        if year < 1975: cons *= 1.3
        if body == "truck": cons = 18 + kg * 0.0025
    cons = round(cons, 1)
    tune = CAT_TUNE.get(cat, 50) + (5 if 1985 <= year < 2005 else 0)
    tune = int(max(5, min(99, tune + vary(seed + "u", -4, 4))))
    # değer
    rar_mul = {1:1.0, 2:1.15, 3:1.45, 4:2.2, 5:3.4}[rarity]
    body_mul = {"van":0.6,"truck":0.55,"pickup":0.75,"kei":0.95,"suv":0.9,"offroad":0.85}.get(body, 1.0)
    base = 16 * hp ** 1.514 * body_mul
    age = 2026 - year
    if is_ev: base *= 0.55
    if body == "truck": base = 1800 * kg ** 0.55
    if age > 12 and rarity <= 2: base *= max(0.3, 1 - age * 0.045)   # sıradan araçlar değer kaybeder
    elif age > 12: base *= max(0.55, 1 - age * 0.012)                  # nadir araçlar yavaş kaybeder
    base *= rar_mul if rarity >= 3 else 1.0
    base *= vary(seed + "p", 0.92, 1.08)
    if len(row) > 12 and row[12]: base = row[12]
    base = int(round(base / 100) * 100)
    if year < 1980 and rarity >= 2:  # düşük güçlü klasikler güçle değil yaşla değerlenir
        base = max(base, (5000 + age * 220) * rar_mul ** 0.5)
    base = int(round(base / 100) * 100)
    base = max(3500, base)
    coll = base
    if rarity >= 2 and prod < 60000 and age >= 15:
        coll = base * (1.2 + rarity * 0.25 + min(1.2, age / 40))
    elif rarity >= 2 and age >= 30:
        coll = base * (1.3 + rarity * 0.2)
    elif rarity >= 3:
        coll = base * (1.1 + rarity * 0.15)
    if body in ("van","truck","pickup"): coll = min(coll, base * 1.5)
    coll = int(round(coll / 100) * 100)
    maint = int(round((base * 0.028 + 120) * (1.6 if rarity == 5 else 1.0) / 10) * 10)
    # jantlar
    if body == "truck": wheels = [17]
    elif body == "kei": wheels = [13, 14]
    elif year < 1990: wheels = [14, 15]
    elif year < 2005: wheels = [16, 17]
    else: wheels = [17, 18]
    if body in ("super","hyper","race") and year >= 2000: wheels = [19, 20] if year < 2015 else [20, 21]
    if body in ("offroad","pickup","suv") and year >= 2005: wheels = [17, 18] if year < 2015 else [18, 20]
    wdf = {"FWD":61,"RWD":53,"AWD":55,"4WD":56}[drv]
    if body in ("super","hyper","race"): wdf = 43
    if is_ev: wdf = 50
    if body == "truck": wdf = 58
    wdf = int(wdf + vary(seed + "w", -2, 2))
    pal = BRANDS[brand]["palette"]
    color = color or pal[h(seed + "c") % len(pal)]
    vis = {"paletteDefault": color, "features": list(feats)}
    if light: vis["light"] = light
    cid = base_id
    return {
        "id": cid, "brand": brand, "model": m["model"], "trim": trim, "year": year, "body": body, "category": cat, "era": era_of(year),
        "rarity": rarity, "productionCount": prod,
        "engine": {"type": typ, "displacementL": disp, "aspiration": asp, "hp": hp, "torqueNm": torque(hp, typ, asp)},
        "drivetrain": drv, "transmission": {"type": TRANS[tr][0], "gears": TRANS[tr][1]},
        "weightKg": kg, "weightDistFront": wdf,
        "perf": {"accel0to100": accel, "topSpeedKmh": top, "handling": hnd, "braking": brk},
        "consumption": cons, "tuningPotential": tune, "baseValue": base, "collectorValue": coll, "maintenanceCost": maint,
        "compat": {"wheelSizes": wheels}, "visual": vis, "collections": list(m["tags"])
    }

# ---------------------------------------------------------------- Üretim
handmade_path = D / "cars_handmade.json"
if not handmade_path.exists():
    # İlk çalıştırma: mevcut cars.json elle yazılmış katalogdur, yedekle.
    handmade_path.write_text((D / "cars.json").read_text(encoding="utf-8"), encoding="utf-8")
handmade = json.loads(handmade_path.read_text(encoding="utf-8"))
ids = {c["id"] for c in handmade}
cars = list(handmade)
for brand, models in L.items():
    for m in models:
        for row in m["rows"]:
            c = gen(brand, m, row)
            if c["id"] in ids:  # aynı yıl ikinci donanım
                c["id"] = c["id"] + "_" + slug(row[1])[:12]
            if c["id"] in ids: raise SystemExit("Çakışan id: " + c["id"])
            ids.add(c["id"]); cars.append(c)

# Başlangıç seti küçük kalsın: yalnızca Orbis Pico / Vela / Nova
for c in cars:
    if "sehir_dostu" in c["collections"] and not (c["brand"] == "Orbis" and c["model"] in ("Pico", "Vela", "Nova")):
        c["collections"].remove("sehir_dostu")

# Dönem ve gövde setleri (otomatik), her araç en az bir sette olsun
ERA_SETS = {"40s":("kirklar","Kırklar"),"50s":("ellilerin_kromu","Ellilerin Kromu"),"60s":("altmislar","Altmışlar"),"70s":("yetmisler","Yetmişler"),"80s":("seksenler","Seksenler"),"90s":("doksanlar","Doksanlar"),"2000s":("ikibinler","İki Binler"),"2010s":("onlar","On'lar"),"2020s":("yirmiler","Yirmiler")}
for c in cars:
    if c.get("restorationOf"): continue
    es = ERA_SETS[c["era"]][0]
    if es not in c["collections"]: c["collections"].append(es)
    # marka setleri: her markanın tüm modelleri
    bs = "marka_" + slug(c["brand"])
    if bs not in c["collections"]: c["collections"].append(bs)

# Restorasyon projeleri: eski, nadir, yarış dışı araçların bir kısmı
projects = []
for c in cars:
    if c.get("restorationOf") or c["body"] == "race" or c["year"] > 1996 or c["rarity"] < 2: continue
    if h(c["id"] + "proje") % 100 < 45 and not any(p.get("restorationOf") == c["id"] for p in cars):
        p = json.loads(json.dumps(c))
        p["id"] = c["id"] + "_proje"; p["restorationOf"] = c["id"]; p["category"] = "Restorasyon"
        p["trim"] = c["trim"] + " (" + ["ahır bulgusu","paslı proje","hurda alanı","yarım kalmış"][h(c["id"]) % 4] + ")"
        p["visual"] = {"paletteDefault": ["#7a5c3a","#6b5a46","#8a6a4f","#5e4d3b"][h(c["id"]) % 4], "features": []}
        p["collections"] = list(c["collections"])
        projects.append(p)
cars += projects

# Koleksiyon setleri dosyası
cols = json.loads((D / "collections.json").read_text(encoding="utf-8"))
have = {c["id"] for c in cols}
for era, (cid, name) in ERA_SETS.items():
    if cid not in have:
        n = sum(1 for c in cars if not c.get("restorationOf") and c["era"] == era)
        cols.append({"id": cid, "name": name, "desc": f"{era.replace('s','')}'ler{'in' if era=='50s' else ''} tüm araçları: {n} model.", "reward": 4000 * n})
for brand in BRANDS:
    cid = "marka_" + slug(brand)
    if cid not in have:
        n = sum(1 for c in cars if not c.get("restorationOf") and c["brand"] == brand)
        cols.append({"id": cid, "name": brand + " Koleksiyonu", "desc": BRANDS[brand]["style"] + f". {n} model.", "reward": 6000 * n})

# Doğrulama
seen = set()
for c in cars:
    assert c["id"] not in seen, c["id"]; seen.add(c["id"])
    assert c["collectorValue"] >= c["baseValue"], c["id"]
    assert c["brand"] in BRANDS, c["brand"]
    assert c["collections"], c["id"] + " setsiz"
    assert c["perf"]["accel0to100"] >= 2.0 and 60 <= c["perf"]["topSpeedKmh"] <= 420, c["id"]
# kaba tutarlılık: güç/ağırlık arttıkça hızlanma süresi kısalsın (Spearman benzeri kontrol)
pairs = sorted([(c["engine"]["hp"] / c["weightKg"], c["perf"]["accel0to100"]) for c in cars if not c.get("restorationOf")])
bad = sum(1 for i in range(len(pairs) - 1) if pairs[i + 1][1] > pairs[i][1] + 1.5)
assert bad < len(pairs) * 0.08, f"tutarsız hızlanma sayısı yüksek: {bad}"

(D / "cars.json").write_text(json.dumps(cars, ensure_ascii=False, indent=0), encoding="utf-8")
(D / "collections.json").write_text(json.dumps(cols, ensure_ascii=False, indent=1), encoding="utf-8")
brands_out = {k: {kk: vv for kk, vv in v.items() if kk != "palette"} for k, v in BRANDS.items()}
(D / "brands.json").write_text(json.dumps(brands_out, ensure_ascii=False, indent=1), encoding="utf-8")

models = [c for c in cars if not c.get("restorationOf")]
from collections import Counter
print(f"{len(cars)} araç ({len(models)} model + {len(cars)-len(models)} restorasyon projesi), {len(cols)} set, {len(BRANDS)} marka")
print("gövde:", dict(Counter(c['body'] for c in models)))
print("nadirlik:", dict(sorted(Counter(c['rarity'] for c in models).items())))
print("dönem:", dict(sorted(Counter(c['era'] for c in models).items())))
