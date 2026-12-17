# İş emri aşamaları ve müşteri kararı

`lib/job-workflow.ts` iş emri ekranının ve asistanın ortak süreç bilgisidir. İlerletme yetkileri `allowedMoves`, `can` ve güncel teklif durumundan hesaplanır. Onay/aşama soruları bu kurallardan doğrudan yanıtlanır; dış model veya günlük kota olmasa da doğru sorumlu ve sonraki adım gösterilir. Diğer AI sorularının bağlamında da aynı süreç tanımı ve seçili işin güncel akış bilgisi bulunur. Sigorta şirketi onayı soruları müşteri teklif onayıyla karıştırılmaz.

| Aşama | Sorumlu / işlem |
|---|---|
| Kabul edildi | Danışman kabul ve atama yapar; teknisyen İncelemeye başla der. |
| İnceleniyor | Teknisyen kontrol sonuçlarını kaydeder. Danışman/yönetici teklif hazırlayıp Müşteri onayına gönder der. |
| Onay bekliyor | Müşteri portaldan karar verir. Telefon/şube kararını danışman/yönetici, kanal ve görüşme açıklamasıyla kaydeder. Teknisyen bu onayı veremez. |
| İşlemde | Teklif onayı kaydedildiğinde otomatik açılır. Teknisyen onarım, stok kullanımı ve kontrol kayıtlarını girer. |
| Son kontrol | Teknisyen son kontrol sonucunu kaydeder; danışman/yönetici teslime hazırlığı ilerletir. |
| Teslime hazır | Danışman/yönetici tahsilat ve teslimi yapar. Açık bakiyeyle teslim yönetici ve gerekçe gerektirir. |
| Teslim edildi | Kayıt kapanır; servis formu ve geçmiş görüntülenir. |

Ek teklif reddedildiğinde önceki onaylı kapsam varsa o kapsamla devam edilebilir. İlk teklif reddedilmiş ve onaylı kapsam yoksa danışman/yönetici yeni teklif hazırlayabilir veya işlemsiz teslime hazırlayabilir. Teklifin portala gönderilmesi otomatik SMS/e-posta göndermez; paylaşım ekranından müşteriye iletilir.

İş emrinde güncel sorumlu, kullanıcının yapacağı işlem, ilgili sekmeye bağlantı ve açılabilir aşama tablosu bulunur. Karar düğmeleri “Müşterinin onayını/reddini kaydet” olarak adlandırılır. Teknik rolün yetkileri genişletilmez.

Servis formu bağlantısında “fotoğraflı” iddiası kullanılmaz. Fotoğraf bölümü yalnız müşteriye açık görsel varsa görünür. Bekleyen veya müşteriye kapalı bulgu görselleri formda yer almaz. Personel için bu durum yalnız ekran üzerinde açıklanır; boş fotoğraf bölümü PDF'ye yazılmaz.
