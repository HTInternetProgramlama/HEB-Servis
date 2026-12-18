import { allowedMoves, approvedEstimate, balance, can, latestEstimate } from './rules';
import { inspectionIssue, inspectionPending, type Actor, type Job, type JobStatus } from './types';
import {fold} from './format';

export function isWorkflowQuestion(text:string){
  const q=fold(text);
  if(/sigorta|kasko|police|eksper/.test(q)&&!/musteri onay|teknisyen|asama|onay bekliyor/.test(q))return false;
  return /onay.{0,70}(?:kim|ver|bekl|nasil|iler|gerek|geldi|alindi|kaydet|yap)|(?:kim|nasil).{0,60}onay|teknisyen.{0,60}onay|asama.{0,70}(?:iler|gec|nasil|kim|bekl)|(?:nasil|kim).{0,60}asama|(?:son kontrol|islemde|teslim).{0,60}(?:gec|iler|kim|nasil)/.test(q);
}
export function generalWorkflowAnswer(){
  return 'Onay bekliyor aşamasında müşterinin servis teklifine vereceği karar beklenir. Müşteri portalı zorunlu değildir. Müşteriden telefonla veya sözlü alınan kararı danışman, yönetici ya da o işe atanmış teknisyen, kanal ve görüşme açıklamasıyla kaydedebilir. Müşteri isterse portaldan da karar verebilir. Onay kaydedilince iş emri otomatik İşlemde olur. Teknisyen onarım ve son kontrol kayıtlarını tamamlar; atanan teknisyen veya danışman/yönetici teslime hazırlayıp teslim eder. İlgili plakayı veya iş emrini belirtirseniz o kayıtta sıradaki adımı açıklayabilirim.';
}

export const workflowStages = [
  {status:'Kabul edildi',label:'Araç kabulü',owner:'Danışman / yönetici → atanan teknisyen',instruction:'Danışman aracı kabul eder ve teknisyen atar. Teknisyen incelemeye başlar.'},
  {status:'İnceleniyor',label:'Teknik inceleme',owner:'Teknisyen → danışman / yönetici',instruction:'Teknisyen kontrol sonuçlarını kaydeder. Danışman/yönetici parça ve işçilik teklifini hazırlayıp müşteri kararına açar.'},
  {status:'Onay bekliyor',label:'Müşteri onayı',owner:'Müşteri; alınan kararı danışman, yönetici veya atanan teknisyen kaydeder',instruction:'Portal kullanımı isteğe bağlıdır. Müşteriden telefonla veya sözlü alınan kararı danışman/yönetici ya da atanan teknisyen, kanal ve görüşme açıklamasıyla kaydeder. Onay kaydedilince iş emri otomatik İşlemde olur.'},
  {status:'İşlemde',label:'Servis işlemleri',owner:'Atanan teknisyen',instruction:'Teknisyen onaylı kapsamdaki onarımı ve kullanılan parçaları kaydeder. Son kontrole geç düğmesiyle devam eder. Parça bekleniyorsa Parça bekliyor aşaması kullanılır.'},
  {status:'Parça bekliyor',label:'Parça bekleme',owner:'Danışman / tedarik → teknisyen',instruction:'Tedarik durumu takip edilir. Parça ulaştığında İşleme devam et ile onaylı işlere dönülür.'},
  {status:'Son kontrol',label:'Son kontrol',owner:'Atanan teknisyen / danışman / yönetici',instruction:'Teknisyen Onarım bölümünde yapılan son kontrolü ve sonucunu kaydeder. Atanan teknisyen veya danışman/yönetici son kontrolü gözden geçirip Teslime hazırla düğmesini kullanır.'},
  {status:'Teslime hazır',label:'Teslim hazırlığı',owner:'Atanan teknisyen / danışman / yönetici',instruction:'Tahsilat ve teslim notu tamamlanır; Teslim et ile kapanır. Açık bakiyeyle teslim yalnız yönetici tarafından gerekçeyle yapılabilir.'},
  {status:'Teslim edildi',label:'Teslim tamamlandı',owner:'Danışman / yönetici',instruction:'İş emri kapanmıştır; servis formu ve geçmiş kayıtlar görüntülenebilir.'},
  {status:'İptal',label:'İptal',owner:'Danışman / yönetici',instruction:'İptal yetkisi, aşama ve tahsilat durumu izin veriyorsa gerekçeyle iptal edilir; kapanmış işe yeni işlem eklenmez.'},
] as const;
export const workflowPolicy = {
  approval:'Onay bekliyor, müşteri servis teklifi kararını bekler; teknisyen veya sigorta şirketi onayı değildir.',
  channels:'Portal isteğe bağlıdır. Danışman/yönetici ve yalnız o işe atanmış teknisyen, müşteriden telefonla veya sözlü/yüz yüze alınan kararı, kanal ve en az 5 karakter görüşme açıklamasıyla kaydedebilir. Şube kanalı yüz yüze/sözlü kararı temsil eder.',
  autoProgress:'Müşteri onayı personel tarafından veya portaldan kaydedilince decideEstimate iş emrini otomatik İşlemde yapar. Kaydedilmiş müşteri kararı olmadan onarım aşamasına geçilmez.',
  rejection:'Ek teklif reddedilse de önceki onaylı kapsam varsa o kapsamla devam edilebilir. Hiç onaylı kapsam yoksa danışman/yönetici işlemsiz teslime hazırlayabilir.',
  notification:'Teklifi müşteri onayına göndermek, otomatik SMS/e-posta göndermez; danışman paylaşım ekranından müşteriye iletir.',
  inspection:'Kontrol listesi incelenen noktaları sayar; onarım sayısı sadece kaydedilen tamirlerdir. Uygun sorun görülmedi, Takip edilmeli izlenecek bulgu, Acil öncelikli müdahale demektir. Sonucu düzenle ile kayıtlı muayene sonucu düzeltilebilir; değişiklik geçmişe yazılır, onarım silinmez. Tüm kaydedilmiş muayene, onarım ve son kontrol sonuçları müşteri raporuna otomatik dahildir; açık/servis içi seçimi yoktur. Muayenesi yapılmamış öneriler rapora dahil edilmez. Personel iç notları ayrı Notlar bölümündedir. Onarım/son kontrol sekmesinin üstündeki Tüm liste için onarım ve son kontrol yardımı ile aynı mesajda tüm bulguların yapılmış işlemleri ayrı taslaklara aktarılabilir; kaydedilmesi ayrı düğmeyledir. Fotoğrafın paylaşımı ayrıca yönetilir.',
  stages:workflowStages,
};
export function jobMoveLabel(status:JobStatus,from:JobStatus) {
  if(status==='İnceleniyor')return 'İncelemeye başla';
  if(status==='İşlemde')return from==='Onay bekliyor'?'Onaylı işlere başla':from==='Son kontrol'?'İşleme geri dön':'İşleme devam et';
  if(status==='Parça bekliyor')return 'Parça beklemeye al';
  if(status==='Son kontrol')return 'Son kontrole geç';
  if(status==='Teslime hazır')return from==='Onay bekliyor'?'İşlemsiz teslime hazırla':'Teslime hazırla';
  return status;
}
export function jobWorkflow(job:Job,actor:Actor) {
  const latest=latestEstimate(job),approved=approvedEstimate(job),moves=allowedMoves(job,actor);
  const office=can(actor,'estimate.write'),technician=actor.role==='technician',customer=actor.role==='customer';
  const mayRecordDecision=can(actor,'estimate.decide')&&!customer&&(!technician||job.technicianId===actor.userId)&&!['Teslim edildi','İptal'].includes(job.status)&&latest?.status==='Gönderildi';
  const pending=job.inspections.filter(inspectionPending).length,unrepaired=job.inspections.filter(i=>inspectionIssue(i)&&!i.repair).length,unverified=job.inspections.filter(i=>i.repair&&!i.repair.verification).length;
  let title='İş emri akışı',owner='Danışman / yönetici',explanation='',yourStep='',tab:'inspection'|'estimate'|'repair'|'payments'|'overview'='overview';
  switch(job.status){
    case 'Kabul edildi':title='İnceleme başlayabilir';owner='Atanan teknisyen';explanation='Araç kabul edildi. Teknik inceleme için İncelemeye başla düğmesi kullanılır.';yourStep=technician?'Üstteki İncelemeye başla düğmesiyle başlayın; Kontrol listesine ölçüm ve gözlemlerinizi kaydedin.':'Atanan teknisyenin incelemeye başlamasını takip edin.';tab='inspection';break;
    case 'İnceleniyor':title='Kontrol ve teklif hazırlığı';owner='Teknisyen, ardından danışman / yönetici';explanation=`${pending} kontrolün sonucu bekleniyor. Teknisyen bulguları kaydeder; danışman/yönetici teklifin parça ve işçilik kalemlerini hazırlayıp müşteri kararına açar.`;yourStep=technician?'Kontrol listesinde Sonuç kaydet ile bekleyen kontrolleri tamamlayın. Teklif hazırlama ve müşteriye iletme danışmanın görevidir.':office?'Teklif sekmesinde taslak oluşturun/düzenleyin, ardından Teklifi onaya aç düğmesini kullanın.':'Kontrol ve teklif hazırlığını takip edebilirsiniz.';tab=technician?'inspection':'estimate';break;
    case 'Onay bekliyor':
      tab='estimate';
      if(latest?.status==='Gönderildi'){title='Müşteri onayı bekleniyor';owner='Müşteri · kararı alan personel kaydeder';explanation=`Teklif v${latest.version} müşterinin kararını bekliyor. Bu, müşterinin işlem ve ücret teklifine verdiği karardır. Portal kullanımı isteğe bağlıdır. Telefon veya sözlü/yüz yüze alınan kararı danışman/yönetici ya da bu işe atanmış teknisyen görüşme açıklamasıyla kaydedebilir. Onay kaydedilince iş emri otomatik İşlemde olur.`;yourStep=mayRecordDecision?'Müşteriden aldığınız kararı Teklif sekmesindeki Müşterinin onayını kaydet veya Müşterinin reddini kaydet düğmesiyle, Telefon ya da Sözlü / yüz yüze kanalını ve görüşme açıklamasını seçerek kaydedebilirsiniz.':customer?'Portalda Teklifi onayla veya Reddet düğmesini kullanabilirsiniz; kararınızı personele telefonla veya sözlü de iletebilirsiniz.':'Bu kayıtta karar kaydetme yetkiniz yok; atanan teknisyene veya danışmana iletin.';}
      else if(latest?.status==='Reddedildi'){title=approved?'Ek teklif reddedildi; önceki onaylı kapsam var':'Müşteri teklifi reddetti';owner=approved?'Atanan teknisyen':'Danışman / yönetici';explanation=approved?'Yeni ek iş teklifi reddedildi; önceki onaylı kapsamla İşlemde aşamasına dönülebilir.':'Onaylı işlem kapsamı bulunmuyor. Danışman/yönetici yeni teklif hazırlayabilir veya aracı işlemsiz teslime hazırlayabilir.';yourStep=approved&&moves.includes('İşlemde')?'Onaylı işlere başla düğmesiyle yalnız önceki onaylı kapsama dönün.':technician?'Danışmana iletin; müşteri onayı olmadan reddedilen işlemi yapmayın.':'Yeni teklif hazırlayın veya İşlemsiz teslime hazırla adımını kullanın.';}
      else if(latest?.status==='Onaylandı'){title='Müşteri onayı kaydedilmiş';owner='Atanan teknisyen';explanation='Güncel teklif onaylı. Kayıt hâlâ Onay bekliyor görünüyorsa Onaylı işlere başla düğmesiyle devam edilebilir.';yourStep=moves.includes('İşlemde')?'Üstteki Onaylı işlere başla düğmesini kullanın.':'Atanan teknisyenin onaylı işe başlamasını takip edin.';}
      else{title='Teklif henüz müşteri kararına hazır değil';explanation='Gönderilmiş güncel teklif bulunmuyor. Danışman/yönetici taslağı hazırlayıp müşteri kararına açmalı.';yourStep=office?'Teklif sekmesinde taslağı tamamlayıp Teklifi onaya aç düğmesini kullanın.':'Teklifi hazırlaması ve müşteri kararına açması için danışmana haber verin.';}break;
    case 'İşlemde':title='Onaylı işlemler yürütülüyor';owner='Atanan teknisyen';explanation=`${job.inspections.filter(i=>i.repair).length} onarım kaydedildi; ${job.inspections.filter(i=>i.repair?.verification).length} son kontrol doğrulandı. Eksikler: ${unrepaired} onarım kaydı ve ${unverified} son kontrol kaydı.`;yourStep=technician?'Onarım bölümünde yapılan işlemi ve kullanılan stok parçalarını kaydedin. İşler tamamlandığında üstte Son kontrole geç düğmesini kullanın.':'Teknisyenin onarım kayıtlarını ve işin ilerleyişini takip edin.';tab='repair';break;
    case 'Parça bekliyor':title='Parça tedariki bekleniyor';owner='Danışman / tedarik, ardından teknisyen';explanation='Beklenen parça veya tedarik açıklamasını Durum geçmişinden inceleyebilirsiniz.';yourStep=moves.includes('İşlemde')?'Parça ulaştığında İşleme devam et düğmesini kullanın; onarım ve parça kullanımını kaydedin.':'Tedarik durumunu servis danışmanından öğrenin.';tab='repair';break;
    case 'Son kontrol':title='Son kontrol ve teslim hazırlığı';owner='Atanan teknisyen / danışman / yönetici';explanation=`Son kontrolü kaydedilmemiş ${unverified} onarım bulunuyor. Son kontrol kayıtlarından sonra atanan teknisyen veya danışman/yönetici Teslime hazırla düğmesini kullanır.`;yourStep=technician?'Onarım sekmesinde ilgili bulgu için Son kontrol kaydını tamamlayın; ardından üstte Teslime hazırla düğmesini kullanın.':office?'Son kontrol kayıtlarını gözden geçirin; uygunsa üstte Teslime hazırla düğmesini kullanın.':'Son kontrolün tamamlanmasını takip edin.';tab='repair';break;
    case 'Teslime hazır':title='Araç teslimi hazırlanıyor';owner='Atanan teknisyen / danışman / yönetici';explanation='Tahsilat ve teslim notundan sonra Teslim et ile iş emri kapanır. Açık bakiyeyle teslim yalnız yönetici tarafından gerekçeyle yapılabilir.';yourStep=technician?'Teknik işlem tamamlandı. Üstte Teslim et düğmesini kullanabilirsiniz; açık bakiye varsa danışmana tahsilat için iletin.':customer?'Teslim saati için servisle görüşün.':'Tahsilat durumunu kontrol edip üstte Teslim et düğmesini kullanın.';tab=can(actor,'payment.read')?'payments':'overview';break;
    case 'Teslim edildi':title='Servis ziyareti tamamlandı';explanation='İş emri kapalı; servis formu ve geçmiş görüntülenebilir.';yourStep='Servis formunu açabilir veya araç dosyasından geçmiş ziyaretleri inceleyebilirsiniz.';break;
    case 'İptal':title='İş emri iptal edilmiş';explanation='Bu işte yeni işlem yapılamaz; iptal gerekçesi durum geçmişinde bulunur.';yourStep='Yeni servis ihtiyacı için danışmanın yeni kabul açması gerekir.';break;
  }
  return {status:job.status,title,owner,explanation,yourStep,tab,allowedMoves:moves.map(status=>({status,label:jobMoveLabel(status,job.status)})),estimateStatus:latest?.status??'Teklif yok',estimateVersion:latest?.version,pendingChecks:pending,unrepairedFindings:unrepaired,unverifiedRepairs:unverified,
    permissions:{mayPrepareOffer:office,mayRecordCustomerDecision:mayRecordDecision,mayGiveOwnPortalDecision:customer,mayDeliver:can(actor,'delivery.write')},...(can(actor,'payment.read')?{openBalance:balance(job)/100}:{})};
}
