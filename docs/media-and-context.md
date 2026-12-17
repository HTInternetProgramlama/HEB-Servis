# Fotoğraf dosyası ve ilgili kayıt bağlamı

Fotoğraflar `service_media` tablosunda araç, isteğe bağlı iş emri ve bulgu ilişkisiyle tutulur. Görseller özel Supabase Storage alanındadır; galeri yalnız oturum sahibinin yetkili olduğu kayıtlara süreli bağlantı üretir. Eski `photoPath` kayıtları yeni galeriye kaynak/lisans bilgileri korunarak aktarılır. Bir kontrole birden çok fotoğraf eklenebilir; yeni yükleme eski fotoğrafı silmez.

Araç dosyası ziyaret, kontrol/onarım sayıları ve tüm fotoğrafları gösterir. İş emrinin kabul ve onarım alanlarından kamera veya dosya seçilebilir. Mobilde kamera seçeneği arka kamerayı ister; masaüstünde dosya seçimi açılabilir. Tarayıcı görüntüyü en fazla 1600 piksel JPEG olarak hazırlar; EXIF/GPS bilgileri taşınmaz. Servis formu müşteriye açık fotoğrafları, başlık ve aşama bilgisiyle PDF/yazdırma çıktısına ekler. Normal yazdır düğmesi fotoğraflar yüklenene kadar bekler. Tamamlanmamış veya müşteriye kapalı bulgunun görselleri müşteriye/servis formuna eklenmez. Mevcut bulguya bağlı fotoğraf, bulgunun güncel görünürlüğünü takip eder.

AI görsel analizi yalnız açıkça istenince çalışır. Fotoğraf ve seçili aracın marka/model/yıl/km/yakıt/vites bilgileri, varsa seçili işin şikâyeti ve bulgu notu iletilir. Diğer araçlar, finans, müşteri iletişim bilgileri veya tüm veritabanı eklenmez. Görselin kendi içindeki kişisel bilgi otomatik sansürlenmez; seçilen görselin sağlayıcıya iletileceği düğme yanında belirtilir. Sonuç, görünür gözlem/olasılık/önerilen kontrol/sınırlar olarak ayrılır. Kaydedilmiş görselin analizi aynı görselin metadata kaydında ön değerlendirme olarak saklanır; muayene veya onarım kaydına kendiliğinden çevrilmez. Kaydetmeden analiz de mümkündür. Bağlantı veya kota sorunu halinde görsel görülmüş gibi yerel analiz üretilmez.

## Bilgi kitabı yerine güncel, seçilmiş kayıtlar

Statik bir bilgi bankası veya ayrı vektör veritabanı yoktur. Her istekte canlı PostgreSQL anlık görüntüsü okunur, önce rol/yetki süzgeci uygulanır. Sunucu, asistanın çalıştığı bölüme göre küçük bir bağlam hazırlar:

| Alan | Modele verilen kayıtlar |
|---|---|
| Müşteri / araç | Eşleşen müşteri ve araç, ilgili servis geçmişi |
| Araç kabulü | İlgili araç, hizmetler, mesai, teknisyen iş yükleri |
| Randevu | İlgili araç, hizmet/süre, mesai, servis alanları ve randevular |
| Kontrol / onarım | Seçili araç, iş emri ve bulgu; onarımda stok miktarları |
| Teklif | Seçili iş emri ve güncel parça/işçilik kataloğu |
| Tahsilat / sigorta | Seçili işin yetkili mali özeti |
| Görsel analiz | Seçilen fotoğraf ve yalnız ilgili teknik bağlam |

Formun taslak sonucunda okunan kaynaklar listelenir. Yan asistan araç/iş emri detay ekranındaysa aynı seçili kaydı sunucuda yeniden yetkilendirerek kullanır. Genel atölye ekranında rolün izin verdiği servis özeti hazırlanır; liste sınırları bağlamda açıkça belirtilir. Kimlik/iletişim/plaka metinleri dış modele gitmeden REF anahtarlarına çevrilir, yanıtta sunucuda geri çözülür. Kayıt içindeki metinler talimat olarak kabul edilmez. Seçilen id, stok miktarı ve eksik alanlar model yanıtından sonra uygulama kurallarıyla yeniden doğrulanır.

`scripts/backup.ts` galeri metadatasını, analizleri ve tüm fotoğraf dosyalarını yedekler. `restore.ts` eski ve yeni yedek biçimlerini aynı proje üzerinde destekler. Şema: `20261218000200_service_media.sql`.

Sağlayıcı formatı: [DeepSeek Vision belgeleri](https://api-docs.deepseek.com/guides/vision/). Görseller metne dönüştürülmüş sahte açıklama olarak değil, gerçek `image_url` girdisi olarak gönderilir. Mevcut günlük/aylık AI bütçesi görsel incelemeyi de kapsar.
