# İş emri aşamaları ve müşteri kararı

`lib/job-workflow.ts` iş emri ekranının ve asistanın ortak süreç bilgisidir. İlerletme yetkileri `allowedMoves`, `can` ve güncel teklif durumundan hesaplanır. Onay/aşama soruları bu kurallardan doğrudan yanıtlanır; dış model veya günlük kota olmasa da doğru sorumlu ve sonraki adım gösterilir. Diğer AI sorularının bağlamında da aynı süreç tanımı ve seçili işin güncel akış bilgisi bulunur. Sigorta şirketi onayı soruları müşteri teklif onayıyla karıştırılmaz.

| Aşama | Sorumlu / işlem |
|---|---|
| Kabul edildi | Danışman kabul ve atama yapar; teknisyen İncelemeye başla der. |
| İnceleniyor | Teknisyen kontrol sonuçlarını kaydeder. Danışman/yönetici teklif hazırlayıp Teklifi onaya aç der. |
| Onay bekliyor | Portal zorunlu değildir. Telefon veya sözlü/yüz yüze alınan müşteri kararını danışman/yönetici ya da yalnız o işe atanmış teknisyen, kanal ve görüşme açıklamasıyla kaydeder. |
| İşlemde | Teklif onayı kaydedildiğinde otomatik açılır. Teknisyen onarım, stok kullanımı ve kontrol kayıtlarını girer. |
| Son kontrol | Teknisyen son kontrol sonucunu kaydeder; atanan teknisyen veya danışman/yönetici teslime hazırlığı ilerletir. |
| Teslime hazır | Tahsilatı danışman/yönetici yapar; atanan teknisyen de bakiyesi kapanmış aracı teslim edebilir. Açık bakiyeyle teslim yönetici ve gerekçe gerektirir. |
| Teslim edildi | Kayıt kapanır; servis formu ve geçmiş görüntülenir. |

Ek teklif reddedildiğinde önceki onaylı kapsam varsa o kapsamla devam edilebilir. İlk teklif reddedilmiş ve onaylı kapsam yoksa danışman/yönetici yeni teklif hazırlayabilir veya işlemsiz teslime hazırlayabilir. Teklifi onaya açmak, teklif sürümünü müşteri kararına hazırlar; portalı açma zorunluluğu yoktur. Portal bağlantısı paylaşımı ayrı, isteğe bağlı düğmedir. Otomatik SMS/e-posta gönderilmez.

İş emrinde güncel sorumlu, kullanıcının yapacağı işlem, ilgili sekmeye bağlantı ve açılabilir aşama tablosu bulunur. Karar düğmeleri “Müşterinin onayını/reddini kaydet” olarak adlandırılır. Atanan teknisyene güncel ve karar bekleyen teklifte müşteri onayı/ret kaydetme yetkisi verilir; teklif düzenleme veya tahsilat yetkisi verilmez. Eski sürüm, taslak, kapanmış iş ve başkasına atanmış iş için karar kaydedilemez. Portal kanalı müşteri oturumuna aittir. Personel Telefon veya Sözlü / yüz yüze seçer; sözlü kanal veritabanında geriye uyumlu Şube değeriyle saklanır.

Servis formu bağlantısında “fotoğraflı” iddiası kullanılmaz. Fotoğraf bölümü yalnız müşteriye açık görsel varsa görünür. Bekleyen veya müşteriye kapalı bulgu görselleri formda yer almaz. Personel için bu durum yalnız ekran üzerinde açıklanır; boş fotoğraf bölümü PDF'ye yazılmaz.

Teknisyenin teklif sorularında karar verebildiği yayınlanmış teklifin kalemleri ve toplamı okunabilir; tahsilatlar ve özel mali notlar açılmaz. AI bağlamında miktar normal birim, fiyatlar TL olarak normalize edilir. Onay ve ret kararında kaydeden kişi, kanal, zaman ve açıklama saklanır; ret kararı da durum geçmişine eklenir.

Kontrol listesinde yardım, her madde için ayrı sonuç taslağı hazırlar. Kullanıcı yaptığı kontrolleri ve farklı sonuçları anlatır; taslağı inceleyip kaydeder. Açık bir düzeltme talebi olmadan kayıtlı sonuç değiştirilmez. Onarım, ölçüm ve son kontrol kaydı uydurulmaz.

Kontrol sonucu sonradan Sonucu düzenle ile değiştirilebilir; önceki ve yeni gözlem durum geçmişine yazılır, kayıtlı onarım korunur. Yeni tamamlanan muayene sonuçları varsayılan olarak müşteri raporuna dahildir. Kontrol sayısı incelenen noktaları, onarım sayısı gerçekten kaydedilen tamirleri gösterir. AI liste yardımcısı gerçek kontrol idleriyle her maddeye ayrı sonuç taslağı üretir; istisnalar, geri kalan maddeler ve kayıtlı sonucun düzeltilmesi doğal dille anlatılabilir. Tüm form yardımcılarında önceki taslak sonraki isteğe taşınır; elle değiştirilen alanlar korunur.

Onarım / son kontrol sekmesinin üstünde tüm liste için AI yardımı vardır. Kullanıcı aynı mesajda tamamlanan onarımları, son kontrol sonuçlarını, kapsamı ve istisnaları anlatır. Her uygun bulgu için ayrı taslak üretilir; kayıtlı işlemler korunur. Aynı taslakta onarım ve son kontrol varsa önce onarım sonra son kontrol tek kayıt işlemi içinde yürütülür. Onarım olmayan maddeye yalnız son kontrol uydurulmaz. Kullanılan stok kalemleri ve miktarları açıkça verildiyse taslağa alınır ve stok yeterliliği kontrol edilir. Taslak incelemesinden sonra birlikte kaydet düğmesi kullanılır.

Doğrulanmış tüm kontrol sonuçları, onarımlar ve son kontroller müşteri raporuna otomatik girer. Eski customerVisible bayrağı doğrulanmış bulguyu rapordan çıkarmaz; açık/servis içi seçimleri kaldırılmıştır. Ön değerlendirme önerileri muayeneye kadar rapora girmez. İç personel notları Notlar bölümünde ayrı kalır.
