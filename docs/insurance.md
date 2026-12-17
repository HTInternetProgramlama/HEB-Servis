# Sigorta ve kasko takibi

Hasar onarımı iş emirlerinde dosya türü (kasko / karşı taraf trafik sigortası), şirket,
poliçe ve hasar dosya numarası, hasar tarihi, eksper, evrak listesi ve şirketten alınan
onayın referansı kaydedilir. Dosyalar **Kasa ve raporlar → Sigorta ve kasko** ekranında,
ayrıntılar iş emrinin **Sigorta / kasko** sekmesinde görünür.

Rutin bakım otomatik olarak sigorta kapsamına alınmaz. Trafik sigortası üçüncü kişiye
verilen zararları, kasko ise poliçesindeki teminatlara göre sigortalı aracın kendi
zararlarını karşılar. Kapsam, muafiyet ve servis koşulları poliçeye bağlıdır:
[TSB sık sorulan sorular](https://www.tsb.org.tr/tr/sss),
[Kasko genel şartları — A.4, A.6 ve B.3](https://www.tsb.org.tr/content/Legislations/Kara_Araclar%C4%B1_Kasko_Sigortas%C4%B1_Genel_Sartlar%C4%B1.pdf).

## Para ve onay

- Servis teklifi müşteri tarafından onaylanır; sigorta şirketinin kapsam/onay kararı ayrıca kaydedilir.
- Şirket onayı tahsilat değildir. Kalan toplam bakiye yalnız servise ulaşan ödemelerle azalır.
- Onaylı iş tutarı eksi şirketin onayladığı tutar müşterinin payıdır; muafiyet ve kapsam dışı işlemleri içerir.
- Tahsilatta ödeyen **Müşteri** veya **Sigorta** seçilir. Her kaynak kendi kalan payından fazla ödeme kaydedemez.
- Şirketin doğrudan müşteriye ödediği tazminat, servise ulaşmadan servis tahsilatı olarak kaydedilmez.
- Eski tahsilatlar müşteri ödemesi kabul edilir; mevcut kayıtların tutarları değiştirilmez.
- Teklifin yeni sürümü onaylandığında şirketin onayı yeniden teyit edilmeden yeni sigorta tahsilatı girilemez.
- Ödenmiş şirket payı azaltılamaz; tahsilat alınan dosya başka şirket/dosya kimliğine taşınamaz.
- Sigorta onayı açık bakiyeyle teslim engelini kaldırmaz; mevcut gerekçeli yönetici teslim kuralı sürer.

Örnek: servis tutarı 12.000 ₺, şirket payı 10.000 ₺, müşteri payı 2.000 ₺.
Müşteri 2.000 ₺ öderse toplam bakiye hâlâ 10.000 ₺'dir; bu tutar şirketten beklenir.

## Erişim ve kayıt

Dosyayı yönetici ve danışman düzenler. Müşteri kendi dosyasının şirket, durum ve ödeme
özetini görür; poliçe/dosya numaraları, eksper, şirket onay referansı, evrak listesi ve iç
notlar müşteri yanıtından çıkarılır. Teknisyenlere sigorta dosyası verisi gönderilmez.
PostgreSQL'de dosyalar `insurance_claims` tablosunda, ödeyen `payments.payer` alanında
tutulur; yeni tablo RLS ile yalnız yönetici/danışman tarafından okunabilir ve doğrudan
istemci yazmasına kapalıdır. Değişiklikler işlem günlüğüne alınır.

Bu modül şirketten alınan bilgiyi takip eder. Sigorta şirketine otomatik başvuru,
SBM/poliçe doğrulaması, gerçek ekspertiz veya banka işlemi yapmaz. Evrak listesi alınan
evrakın kontrol listesidir; PDF/poliçe belgesi yükleme alanı değildir. Hasar fotoğrafları
mevcut bulgu fotoğrafı işleviyle eklenebilir.
