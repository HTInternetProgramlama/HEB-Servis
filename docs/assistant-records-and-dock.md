# Kayıt araması ve sağ alt sohbet

Plaka sunucuda, maskelemeden önce kesin olarak aranır. Küçük harf, birden fazla boşluk ve ayraçlar normalize edilir: `58 fle 100`, `58FLE100`, `58-FLE-100` aynı kayıttır. Yetkisiz kayıtların varlığı açıklanmaz. Mesajdaki plaka ile araç kaydı dış modelde aynı REF anahtarını kullanır; eşleşme modeli tahmine zorlamaz.

Yazılı plaka açık sayfadaki kayda göre önceliklidir. İlgili aracın açık veya en son işi, tüm kontrolleri, fotoğraf varlığı, onarım/son kontrol kayıtları, ziyaret geçmişi ve yetkili mali kayıtlar hazırlanır. Genel atölye sorgusunda açık işler ilk 100 ile sınırlandırılmaz. Fotoğraf varlığı ile fotoğrafın görsel olarak analiz edilmesi ayrı kavramlardır; görsel analiz için fotoğraf yardım düğmesi kullanılır.

Seçili araç/iş emri kimlikleri sohbet mesajında `recordContext` olarak saklanır. Sonraki “bu araç” mesajı aynı kaydı güncel veritabanından yeniden okur. Eski konuşmalarda açık plaka varsa bağlam yeniden çıkarılır. Her turda mevcut rol ve kayıt erişimi yeniden doğrulanır. Model yanlışlıkla “kayıt yok” derse sunucuda doğrulanmış kayıt özeti kullanılır; kota/sağlayıcı sorunu halinde de eşleşen araç kaybolmaz.

Sağ alt panelde Geçmiş oturumlar, oturum seçimi ve devam mesajları aynı panel içinde kalır. Orta ekran modalı kullanılmaz. “Tam sayfa sohbet” seçili oturumun kimliğini `/yapay-zeka?arac=chat&oturum=...` adresine taşır; tam sayfa aynı sunucu kaydını açar. Form yardım geçmişindeki “Formda sürdür” mevcut form bağlantısını korur. Yeni sohbet temiz bağlamla başlar.

Fotoğraf bağlantısının süresi dosyanın ömrü değildir. Dosya özel depoda kalır; uygulama süreli erişim bağlantısını yeniler. Bağlantının süresini belirten teknik açıklama fotoğraf arayüzünde gösterilmez.

Regresyon testleri: boşluklu/küçük harfli plaka, aynı REF anahtarı, sayfa bağlamını geçersiz kılan açık plaka, sonraki mesajda araç sürekliliği, eski oturumdan bağlam kurtarma, 11. kontrol dahil eksiksiz kayıtlar, modelin yanlış kayıt yok cevabı ve yetki sınırları.
