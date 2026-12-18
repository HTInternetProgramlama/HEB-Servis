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

Kontrol listesinde toplu yardım yalnız bekleyen maddeler için ortak sonuç taslağı hazırlar. Kullanıcı muayenenin yapıldığını ve normal sonucunu belirtir, taslağı forma aktarır, maddeleri seçer ve ayrıca kaydeder. Önceden kaydedilen bulgular korunur; onarım, ölçüm ve son kontrol kayıtları kendiliğinden oluşturulmaz. Farklı sonuçlar ilgili maddenin Sonuç kaydet formunda girilir.
