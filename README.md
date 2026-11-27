# Velocity Vault

Araba koleksiyonu, meslekler, modifiye ve sokak yarışlarıyla dolu, tarayıcıda oynanan açık dünyalı bir oyun.
Tüm markalar ve modeller kurgusaldır.

## ▶ Oyna

**https://adnanerdem2000-sudo.github.io/velocity-vault/**

Kurulum gerekmez; masaüstü ve telefon tarayıcısında açılır (WebGL destekli bir tarayıcı gerekir).

## 👥 Arkadaşlarınla oyna

1. Oyunda sağ üstteki **👥** düğmesine (ya da **O** tuşuna) bas.
2. Takma adını yaz, **Oda kur**'a bas; 4 haneli bir kod çıkar.
3. Kodu arkadaşına gönder. O da aynı linki açıp kodu yazar ve **Koda katıl**'a basar.
4. Şehirde birbirinizi görürsünüz; oda kurucusu sokak yarışlarını başlatır.

Bağlantı tarayıcıdan tarayıcıya kurulur (PeerJS / WebRTC), hesap gerekmez. Odayı kuran kişi çıkarsa oda kapanır.
Bazı kurumsal ya da okul ağları doğrudan bağlantıya izin vermeyebilir; öyle olursa farklı bir ağ (ör. mobil veri) dene.
Herkes kendi kaydıyla oynar; kayıt tarayıcının kendisinde tutulur.

## 🎮 Tuşlar

| Tuş | İş |
| --- | --- |
| WASD / oklar | Yürü / sür |
| Fare | Etrafa bak (tıkla: imleci kilitle) |
| F | Araca bin / in · aracı çal |
| E | Kapıya gir, mekânla etkileşim |
| R (basılı tut) | Kasayı soy |
| C | Kamera (birinci şahıs, omuz üstü, uzak · araçta takip, uzak, kaput, kokpit) |
| Shift | Koş / nitro |
| Boşluk | El freni |
| M / P / I / O | Harita / telefon / çanta / çok oyunculu |

## Geliştirme

Düz JavaScript + Three.js r128, derleme adımı yok. `index.html` doğrudan açılır.
Testler: `node test/engine.test.js`, `node test/world.test.js` ve Playwright ile `python3 test/*.test.py`.
