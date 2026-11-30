# Modele özel çizim takımı

`models/` klasöründeki görseller proje için Codex (image_generation) ile üretilmiş, aynı stilde, şeffaf arka planlı illüstrasyonlardır; fotoğraf değildir. Ön-sol 3/4 açı, beyaz boya. 720×480 WebP (~50 KB).

Modeller: Golf VIII, Megane IV Sedan, Egea Sedan, Clio V, Corolla E210, Duster II, i20 (3. nesil), 3008 II, Transit Custom. Eşleşmeyen modeller için markasız `generic-sedan` ve `generic-suv`; arayüz bunu "genel çizim" diye belirtir. Eşleştirme: `lib/vehicle-media.ts`.

Yeni model eklerken aynı stil korunmalı (referans: `models/vw-golf-8.webp`). Eski 4'lü atlas `.work/vehicle-archive/` altında arşivdedir.

30.11.2026 ekleri (yerleşik image_generation ile üretildi, fotoğraf değildir; logo ve plaka yazısı içermez):

| Model | Yıl aralığı | Dosya (`models/`) |
|---|---|---|
| Nissan Qashqai III / J12 | 2021–2026 | `nissan-qashqai-3.webp` |
| Toyota C-HR I | 2016–2023 | `toyota-c-hr-1.webp` |
| Hyundai Tucson IV / NX4 | 2021–2026 | `hyundai-tucson-4.webp` |
| Fiat Doblo II makyajlı | 2015–2022 | `fiat-doblo-2.webp` |
| Renault Taliant | 2021–2026 | `renault-taliant.webp` |
| Volkswagen Passat B8 Sedan | 2015–2023 | `vw-passat-b8.webp` |

Yeni çizimler: beyaz boya, ön-sol 3/4 açı (burun sağa), şeffaf arka plan, 720×480 WebP. Pillow ile alfa sınır kutusu ölçülüp en fazla %94 genişlik / %76 yüksekliğe orantılı ölçeklendi; yatayda ortalandı, en alt görünür piksel y=461. Üretimdeki çok düşük alfa gürültüsü (≤8/255) temizlendi. Açık uçlu model yılları mevcut kayıtlarla tutarlı olarak 2026'ya kadar eşleşir; yeni yıllar için aralık güncellenmelidir. Ayrıntılı ölçüler: `.orkestra/heb-arastirmaci-araclar.md` (çalışma alanı kökünde).
