# Kapsamlı form ve servis asistanı

Form yardımı müşteri/araç kaydı, araç kabulü, randevu, kontrol bulgusu, onarım, son kontrol, sigorta, teklif kalemi, tahsilat, teslim, iç not, stok kartı ve stok hareketinde kullanılabilir.

Asistan her istekte güncel, kullanıcının rolünün izin verdiği servis kayıtlarını okur. Araç sahibi, araç, teknisyenlerin açık iş yükleri, hizmetler, mesai, uygun randevu kapasitesi, stok ve yetkili finans/sigorta bilgilerini değerlendirir. Yan panel servis sorularında da aynı kayıt bağlamını kullanır. Kişisel alanlar dış sağlayıcıya gönderilmeden önce istek ömrüyle sınırlı REF anahtarlarına çevrilir; yanıt sunucuda geri çözülür.

Taslak hazırlanır; alanların tamamı, öneriler, zorunlu eksikler ve isteğe bağlı eksikler gösterilir. Sonraki mesajla düzeltilebilir. “Tüm taslağı forma aktar” alanları ve hasar haritasını doldurur. Kayıt için formun normal kaydet düğmesi kullanılır. Model beklenirken elle değiştirilen alanlar korunur. Farklı kayıt seçilince önceki taslak iptal edilir.

## Sunum akışı

1. Araç kabulü açıp kayıtlı bir plaka kullanın: “58 AD 240 kabul: 95.000 km, frenden ses geliyor, yakıt yarım. Sağ ön kapıda göçük, ön tamponda çizik. Bagajda çocuk koltuğu. En az işi olan teknisyene ata. Kabul bilgileri müşteriyle kontrol edildi.” Son kayıt kilometresi daha yüksekse onu esas alın.
2. Taslaktaki müşteri, araç, teknisyen, hasar ve teslim önerisini inceleyin, forma aktarın. Haritanın ve seçimlerin dolduğunu gösterin. Sunumda gerçek kayıt açmak istemiyorsanız Vazgeç kullanın.
3. Yeni müşteri örneğinde adı özellikle vermeyin: “2017 Volkswagen Golf 1.4 TSI, 58 ZZZ 991, 85.000 km, benzinli otomatik, gri; periyodik bakım istiyor.” Eksik müşteri adı ve iletişim alanlarını gösterin. Sonraki mesajda “Müşteri Selin Testçi, telefon 0555 123 45 67, e-posta selin@ornek.test” deyin. Forma aktarınca önceden doldurulmuş kayıt ekranı açılır; KVKK gerçek teyit alınmadan işaretlenmez.
4. Yan asistana “Teknisyenlerin iş yükünü karşılaştır; geciken ve acil işlerde bugün neye öncelik vermeliyiz?” sorun.

## Doğrulanan kurallar

Araç sahibi/plaka ilişkisi, randevuya bağlı araç kilidi, rol sınırları, stok miktarı, ödeyenin kalan payı, tarih ve temel alan biçimleri sunucuda doğrulanır. Belirsiz araç/hasar yönü ve verilmemiş kişisel bilgi tahmin edilmez. Yapıldığı söylenmeyen onarım tamamlanmış gibi yazılmaz. Müşteri onayı sigorta şirketi onayı değildir. Model kotası veya bağlantı sorunu halinde açık kimlik, araç, kilometre ve hasar tarifleri yerel yardımcıyla ayrıştırılır; modelin durumu kullanıcıya gösterilir. Yerel yardımın doğal dil kapsamı modelden daha sınırlıdır.

Asistan dış sigorta sistemine bağlanmaz, görüntüden otomatik hasar teşhisi yapmaz; kullanıcının yazılı tarifini mevcut hasar haritasına işler. Dosya, stok veya tahsilat kayıtlarını kendiliğinden kaydetmez.
