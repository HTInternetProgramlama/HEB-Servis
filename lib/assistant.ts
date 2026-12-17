/**
 * Site asistanı (sağ alttaki sohbet balonu) için hazır niyetler.
 * Saf ve ücretsizdir: cevaplar kullanıcının zaten gördüğü veriden tarayıcıda üretilir, modele gitmez.
 * Aynı site haritası, DeepSeek'in önerebileceği yönlendirmeleri sınırlamak için sunucuda da kullanılır.
 */
import { deliveryInfo, isUrgent, byUrgency } from './delivery';
import { can, estimateTotals, latestEstimate, balance, portalView, stockBalance, serviceName, insuranceBalances } from './rules';
import { detailHref } from './routes';
import { fmtDate, fmtDateTime, fmtTime, fold, isoDay, money, normalizePlate, plateText, today } from './format';
import type { Actor, Job, Role, State } from './types';

export interface Action { label: string; href: string }
export interface Reply { text: string; lines?: string[]; actions?: Action[] }
export interface Intent { id: string; label: string; keywords: string[]; allowed: (a: Actor) => boolean; run: (s: State, a: Actor, text: string, now: number) => Reply }

const staff = (a: Actor) => a.role !== 'customer';
const open = (j: Job) => !['Teslim edildi', 'İptal'].includes(j.status);
const car = (s: State, j: Job) => { const v = s.vehicles.find(x => x.id === j.vehicleId); return v ? `${plateText(v.plate)} ${v.brand} ${v.model}` : j.no };
const jobLine = (s: State, j: Job, now: number) => `${j.no} · ${car(s, j)} · ${deliveryInfo(j, now).label}${isUrgent(j) ? ' · ACİL' : ''}`;
const jobAction = (j: Job, portal = false): Action => ({ label: `${j.no} aç`, href: detailHref(portal ? '/portal/servis' : '/is-emirleri/detay', j.id) });

/** Rol bazlı site haritası: yönlendirme yalnız bu adreslere yapılabilir. */
export function siteMap(role: Role): { href: string; title: string }[] {
  if (role === 'customer') return [
    { href: '/portal', title: 'Araçlarım ve devam eden servis' },
    { href: '/portal?randevu=1', title: 'Yeni randevu talebi' },
    { href: '/portal/randevular', title: 'Randevularım' },
    { href: '/portal/randevular?gorunum=gecmis', title: 'Geçmiş randevularım' },
  ];
  const all = [
    { href: '/', title: 'Genel bakış', roles: ['admin', 'advisor', 'technician'] },
    { href: '/atolye', title: 'Atölye panosu', roles: ['admin', 'advisor', 'technician'] },
    { href: '/is-emirleri', title: 'İş emirleri', roles: ['admin', 'advisor', 'technician'] },
    { href: '/is-emirleri?yeni=1', title: 'Randevusuz araç kabul', roles: ['admin', 'advisor'] },
    { href: '/is-emirleri?teslim=late', title: 'Geciken işler', roles: ['admin', 'advisor', 'technician'] },
    { href: '/is-emirleri?teslim=urgent', title: 'Acil işler', roles: ['admin', 'advisor', 'technician'] },
    { href: '/randevular', title: 'Randevu takvimi', roles: ['admin', 'advisor'] },
    { href: '/musteriler', title: 'Müşteriler', roles: ['admin', 'advisor'] },
    { href: '/araclar', title: 'Araçlar', roles: ['admin', 'advisor'] },
    { href: '/teklifler', title: 'Teklifler', roles: ['admin', 'advisor'] },
    { href: '/tahsilat', title: 'Tahsilat ve açık bakiye', roles: ['admin', 'advisor'] },
    { href: '/sigorta', title: 'Sigorta ve kasko dosyaları', roles: ['admin', 'advisor'] },
    { href: '/hatirlatmalar', title: 'Bakım hatırlatmaları', roles: ['admin', 'advisor'] },
    { href: '/raporlar', title: 'Raporlar', roles: ['admin', 'advisor'] },
    { href: '/katalog', title: 'Parça ve işçilik kataloğu', roles: ['admin', 'advisor'] },
    { href: '/stok', title: 'Stok takibi', roles: ['admin', 'advisor'] },
    { href: '/teknisyen-rozetleri', title: 'Teknisyen başarıları', roles: ['admin', 'advisor', 'technician'] },
    { href: '/yapay-zeka', title: 'Yapay zekâ asistanı', roles: ['admin', 'advisor', 'technician'] },
    { href: '/ayarlar', title: 'Ayarlar ve personel', roles: ['admin'] },
    { href: '/ayarlar?sekme=gorunum', title: 'Görünüm: logo, renk, tema', roles: ['admin'] },
    { href: '/yapay-zeka?arac=theme', title: 'Görünümü yapay zekâyla tarif et', roles: ['admin'] },
    { href: '/gunluk', title: 'İşlem günlüğü', roles: ['admin'] },
  ];
  return all.filter(x => x.roles.includes(role)).map(({ href, title }) => ({ href, title }));
}
export const allowedRoute = (role: Role, href: unknown) => typeof href === 'string' && siteMap(role).some(x => x.href === href);

const plateIn = (text: string) => text.toLocaleUpperCase('tr').match(/\b(0[1-9]|[1-7]\d|8[01])\s?[A-ZÇĞİÖŞÜ]{1,3}\s?\d{2,5}\b/)?.[0];

export const intents: Intent[] = [
  /* ───── Müşteri ───── */
  { id: 'mycar', label: 'Aracımın durumu ne?', keywords: ['aracım', 'arabam', 'durum', 'ne zaman', 'hazır mı', 'bitti mi', 'teslim'], allowed: a => a.role === 'customer',
    run: (s, a, _t, now) => {
      const jobs = portalView(s, a).jobs.filter(open);
      if (!jobs.length) return { text: 'Şu anda serviste aracınız görünmüyor.', actions: [{ label: 'Randevu al', href: '/portal?randevu=1' }] };
      return { text: jobs.length === 1 ? 'Servisteki aracınızın durumu:' : `Serviste ${jobs.length} aracınız var:`,
        lines: jobs.map(j => `${car(s, j)}: ${j.status}. ${j.status === 'Teslime hazır' ? 'Teslim alabilirsiniz.' : `Tahmini teslim ${fmtDateTime(j.promisedAt)} (${deliveryInfo(j, now).label}).`}`),
        actions: jobs.slice(0, 3).map(j => jobAction(j, true)) };
    } },
  { id: 'myestimate', label: 'Onay bekleyen teklifim', keywords: ['teklif', 'onay', 'fiyat', 'ne kadar', 'tutar'], allowed: a => a.role === 'customer',
    run: (s, a) => {
      const jobs = portalView(s, a).jobs.filter(j => latestEstimate(j)?.status === 'Gönderildi');
      if (!jobs.length) return { text: 'Onayınızı bekleyen bir teklif yok.' };
      return { text: 'Onayınızı bekleyen teklifler:', lines: jobs.map(j => `${car(s, j)}: ${money(estimateTotals(latestEstimate(j)!).total)}`), actions: jobs.map(j => ({ label: 'Teklifi incele', href: detailHref('/portal/servis', j.id) })) };
    } },
  { id: 'book', label: 'Randevu almak istiyorum', keywords: ['randevu al', 'randevu', 'bakım', 'gelmek', 'servise getir'], allowed: a => a.role === 'customer',
    run: () => ({ text: 'Uygun gün ve saati seçerek randevu talebi oluşturabilirsiniz. Servisimiz onaylayınca size bildirilir.', actions: [{ label: 'Randevu talebi oluştur', href: '/portal?randevu=1' }, { label: 'Randevularım', href: '/portal/randevular' }] }) },
  { id: 'mybalance', label: 'Ödeme bilgim', keywords: ['ödeme', 'borç', 'bakiye', 'kalan', 'para'], allowed: a => a.role === 'customer',
    run: (s, a) => {
      const due = portalView(s, a).jobs.filter(j => j.status !== 'İptal' && insuranceBalances(j).customerRemaining > 0);
      return due.length ? { text: 'Müşteriden kalan ödemeleriniz:', lines: due.map(j => `${car(s, j)}: ${money(insuranceBalances(j).customerRemaining)}`), actions: due.slice(0, 3).map(j => jobAction(j, true)) } : { text: 'Müşteri payınızda bekleyen ödeme görünmüyor.' };
    } },
  { id: 'contact', label: 'Servisle iletişim', keywords: ['telefon', 'iletişim', 'ara', 'adres', 'nerede', 'konum', 'saat', 'açık mı'], allowed: () => true,
    run: s => { const c = s.settings.company; return { text: `${c.name} · ${c.branch}`, lines: [`Telefon: ${c.phone}`, `E-posta: ${c.email}`, `Adres: ${c.address}`, `Çalışma saatleri: ${s.settings.workStart}–${s.settings.workEnd}`] }; } },

  /* ───── Personel ───── */
  { id: 'late', label: 'Geciken işler', keywords: ['gecik', 'geç kal', 'süresi geçen', 'geciken'], allowed: staff,
    run: (s, a, _t, now) => {
      const jobs = s.jobs.filter(j => open(j) && deliveryInfo(j, now).tone === 'late' && (a.role !== 'technician' || j.technicianId === a.userId)).sort(byUrgency(now));
      return jobs.length ? { text: `${jobs.length} iş emrinin tahmini teslim saati geçti.`, lines: jobs.slice(0, 5).map(j => jobLine(s, j, now)), actions: [{ label: 'Hepsini listele', href: '/is-emirleri?teslim=late' }, ...jobs.slice(0, 2).map(j => jobAction(j))] } : { text: 'Geciken iş yok.' };
    } },
  { id: 'urgent', label: 'Acil işler', keywords: ['acil', 'öncelik', 'ivedi'], allowed: staff,
    run: (s, a, _t, now) => {
      const jobs = s.jobs.filter(j => open(j) && isUrgent(j) && (a.role !== 'technician' || j.technicianId === a.userId)).sort(byUrgency(now));
      return jobs.length ? { text: `${jobs.length} acil iş var.`, lines: jobs.slice(0, 5).map(j => jobLine(s, j, now)), actions: [{ label: 'Acil işleri aç', href: '/is-emirleri?teslim=urgent' }] } : { text: 'Acil işaretli açık iş yok.' };
    } },
  { id: 'plate', label: 'Plakayla araç bul', keywords: ['plaka', 'araç bul', 'nerede'], allowed: staff,
    run: (s, a, text, now) => {
      const p = plateIn(text); const office = a.role !== 'technician';
      if (!p) return { text: 'Plakayı yazın, ör. “34 ABC 123 ne durumda?”' };
      const v = s.vehicles.find(x => normalizePlate(x.plate) === normalizePlate(p));
      if (!v) return { text: `${p} plakalı araç kayıtlı değil${office ? '' : ' veya size atanmış değil'}.`, actions: office ? [{ label: 'Araçlar', href: '/araclar' }] : [] };
      const j = s.jobs.filter(x => x.vehicleId === v.id).sort((x, y) => y.createdAt.localeCompare(x.createdAt))[0];
      return { text: `${plateText(v.plate)} · ${v.brand} ${v.model} ${v.year}`, lines: j ? [`Son iş emri ${j.no}: ${j.status}`, open(j) ? `Teslim: ${deliveryInfo(j, now).label}` : `Kapanış: ${fmtDate(j.deliveredAt ?? j.createdAt)}`] : ['Bu araç için iş emri yok.'], actions: [...(j ? [jobAction(j)] : []), ...(office ? [{ label: 'Araç kartı', href: detailHref('/araclar/detay', v.id) }] : [])] };
    } },
  { id: 'today', label: 'Bugünkü randevular', keywords: ['bugün', 'randevu', 'kim gelecek', 'takvim'], allowed: a => can(a, 'appointment.manage'),
    run: (s, _a, _t) => {
      const list = s.appointments.filter(x => x.date === today() && !['İptal', 'Gelmedi'].includes(x.status)).sort((x, y) => x.time.localeCompare(y.time));
      return { text: list.length ? `Bugün ${list.length} randevu var.` : 'Bugün randevu yok.', lines: list.slice(0, 6).map(x => { const v = s.vehicles.find(y => y.id === x.vehicleId); return `${x.time} · ${v ? plateText(v.plate) : x.no} · ${serviceName(s, x.serviceId)} · ${x.status}` }), actions: [{ label: 'Takvimi aç', href: '/randevular' }] };
    } },
  { id: 'intake', label: 'Araç kabul et', keywords: ['kabul', 'yeni iş emri', 'araç geldi', 'iş emri aç'], allowed: a => can(a, 'job.create'),
    run: () => ({ text: 'Randevusuz gelen araç için kabul formunu açıyorum. Randevulu araçlar için takvimdeki randevudan “Araç kabul” deyin.', actions: [{ label: 'Kabul formunu aç', href: '/is-emirleri?yeni=1' }, { label: 'Takvim', href: '/randevular' }] }) },
  { id: 'estimates', label: 'Onay bekleyen teklifler', keywords: ['teklif', 'onay bekleyen'], allowed: a => can(a, 'estimate.write'),
    run: s => {
      const jobs = s.jobs.filter(j => latestEstimate(j)?.status === 'Gönderildi');
      return { text: jobs.length ? `${jobs.length} teklif müşteri onayı bekliyor, toplam ${money(jobs.reduce((t, j) => t + estimateTotals(latestEstimate(j)!).total, 0))}.` : 'Onay bekleyen teklif yok.', lines: jobs.slice(0, 5).map(j => `${j.no} · ${car(s, j)} · ${money(estimateTotals(latestEstimate(j)!).total)}`), actions: [{ label: 'Teklifler', href: '/teklifler' }] };
    } },
  { id: 'cash', label: 'Tahsilat ve açık bakiye', keywords: ['tahsilat', 'bakiye', 'ödeme', 'kasa', 'para'], allowed: a => can(a, 'payment.read'),
    run: s => {
      const day = today(); const paid = s.jobs.flatMap(j => j.payments).filter(p => isoDay(p.at) === day);
      const openBal = s.jobs.filter(j => j.status !== 'İptal').reduce((t, j) => t + Math.max(0, balance(j)), 0);
      return { text: `Bugün ${paid.length} tahsilat, ${money(paid.reduce((t, p) => t + p.amount, 0))}. Açık bakiye ${money(openBal)}.`, actions: [{ label: 'Tahsilat ekranı', href: '/tahsilat' }] };
    } },
  { id: 'stock', label: 'Kritik stok', keywords: ['stok', 'parça bitti', 'eksik parça', 'malzeme'], allowed: a => can(a, 'estimate.write'),
    run: s => {
      const low = (s.stockItems ?? []).filter(i => i.active && stockBalance(s, i.id) <= i.minimum);
      return { text: low.length ? `${low.length} stok kalemi minimum seviyede veya altında.` : 'Kritik seviyede stok yok.', lines: low.slice(0, 6).map(i => `${i.code} ${i.name}: ${stockBalance(s, i.id) / 100} ${i.unit} (min ${i.minimum / 100})`), actions: [{ label: 'Stok takibi', href: '/stok' }] };
    } },
  { id: 'mywork', label: 'İşlerim', keywords: ['işlerim', 'bana atanan', 'atanan'], allowed: a => a.role === 'technician',
    run: (s, a, _t, now) => {
      const jobs = s.jobs.filter(j => open(j) && j.technicianId === a.userId).sort(byUrgency(now));
      return { text: jobs.length ? `Size atanmış ${jobs.length} açık iş var.` : 'Size atanmış açık iş yok.', lines: jobs.slice(0, 6).map(j => `${jobLine(s, j, now)} · ${j.status}`), actions: [{ label: 'Atölye panosu', href: '/atolye' }] };
    } },
  { id: 'theme', label: 'Site rengini / logoyu değiştir', keywords: ['renk', 'reng', 'tema', 'logo', 'görünüm', 'koyu', 'açık mod', 'karanlık', 'site rengi'], allowed: a => can(a, 'settings.write'),
    run: () => ({ text: 'Logo, renk, menü ve tema Ayarlar › Görünüm sekmesinde. İsterseniz yapay zekâya tarif edip önizleyebilirsiniz.', actions: [{ label: 'Görünüm ayarları', href: '/ayarlar?sekme=gorunum' }, { label: 'Tarifle düzenle', href: '/yapay-zeka?arac=theme' }] }) },
  { id: 'darkmode', label: 'Koyu temaya geç', keywords: ['karanlık mod', 'gece modu', 'koyu mod', 'göz yoruyor'], allowed: a => !can(a, 'settings.write'),
    run: () => ({ text: 'Sağ üstteki ay/güneş düğmesiyle kendi ekranınızda açık ve koyu tema arasında geçebilirsiniz.' }) },
  { id: 'reports', label: 'Raporlar', keywords: ['rapor', 'ciro', 'gelir', 'istatistik', 'performans'], allowed: a => can(a, 'reports.read'),
    run: () => ({ text: 'Tarih aralığına göre gelir, hizmet ve teknisyen kırılımı Raporlar ekranında. Soru sormak isterseniz Yapay zekâ › Atölyeye sor.', actions: [{ label: 'Raporlar', href: '/raporlar' }, { label: 'Atölyeye sor', href: '/yapay-zeka' }] }) },
  { id: 'help', label: 'Neler yapabilirim?', keywords: ['yardım', 'neler', 'nasıl', 'menü'], allowed: () => true,
    run: (_s, a) => ({ text: 'Aşağıdaki hazır seçeneklerden birine dokunun ya da sorunuzu yazın. Hazır seçenekler ücretsizdir; DeepSeek modu seçiliyse anlayamadığım sorular yapay zekâya gider.', actions: siteMap(a.role).slice(0, 4).map(x => ({ label: x.title, href: x.href })) }) },
];

export const intentsFor = (a: Actor) => intents.filter(i => i.allowed(a));

/** Serbest metni hazır niyete eşler. Eşik altında kalırsa null döner (gerekirse modele sorulur). */
export function matchIntent(a: Actor, text: string): { intent: Intent; score: number } | null {
  const t = fold(text);
  let best: { intent: Intent; score: number } | null = null;
  for (const intent of intentsFor(a)) {
    let score = intent.id === 'plate' && plateIn(text) ? 3 : 0;
    for (const k of intent.keywords) if (t.includes(fold(k))) score += fold(k).includes(' ') ? 2 : 1;
    if (fold(intent.label) === t) score += 3;
    if (score && (!best || score > best.score)) best = { intent, score };
  }
  return best;
}

/** Sohbet için kısa bağlam (DeepSeek'e gider): yalnız sayılar ve adresler, kişisel veri yok. */
export function guideContext(s: State, a: Actor, now = Date.now()) {
  if (a.role === 'customer') {
    const jobs = portalView(s, a).jobs.filter(open);
    return `Müşterinin serviste ${jobs.length} aracı var${jobs.length ? ` (durumlar: ${jobs.map(j => j.status).join(', ')})` : ''}.`;
  }
  const o = s.jobs.filter(open);
  return `Açık iş ${o.length}, geciken ${o.filter(j => deliveryInfo(j, now).tone === 'late').length}, acil ${o.filter(isUrgent).length}, bugünkü randevu ${s.appointments.filter(x => x.date === today()).length}. Saat ${fmtTime(new Date(now).toISOString())}.`;
}
