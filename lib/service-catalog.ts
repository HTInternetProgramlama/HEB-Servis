import { fold } from './format';
import type { CatalogItem, ServiceType } from './types';

export const serviceCategories = ['Bakım', 'Fren ve yürüyen', 'Motor', 'Elektrik', 'Klima', 'Lastik', 'Kontrol'] as const;
export const serviceCatalog: Record<string, { name: string; category: typeof serviceCategories[number]; description: string }> = {
  's-maint': { name: 'Periyodik bakım', category: 'Bakım', description: 'Motor yağı ile yağ ve hava filtreleri değiştirilir.' },
  's-brake': { name: 'Fren sistemi bakımı', category: 'Fren ve yürüyen', description: 'Ön aks balataları değiştirilir ve frenler kontrol edilir.' },
  's-diag': { name: 'Arıza tespiti', category: 'Kontrol', description: 'Arıza kodları okunur ve temel nedenler kontrol edilir.' },
  's-tyre': { name: 'Lastik değişimi ve balans', category: 'Lastik', description: 'Lastik söküm-takım ve balans yapılır; lastik bedeli hariçtir.' },
  's-ac': { name: 'Klima bakımı', category: 'Klima', description: 'R134a gaz dolumu ve kaçak testi yapılır; R1234yf hariçtir.' },
  's-maint-big': { name: 'Büyük periyodik bakım', category: 'Bakım', description: 'Yağ ile yağ, hava, polen ve yakıt filtreleri değiştirilir.' },
  's-disc-pad': { name: 'Ön fren disk ve balata değişimi', category: 'Fren ve yürüyen', description: 'İki ön disk ve ön balata takımı birlikte değiştirilir.' },
  's-bat-test': { name: 'Akü ve şarj sistemi testi', category: 'Elektrik', description: 'Akü kapasitesi ve alternatör şarj gerilimi ölçülür.' },
  's-bat-change': { name: 'Akü değişimi', category: 'Elektrik', description: 'Standart 72 Ah akü değiştirilir; AGM/EFB ve kodlama hariçtir.' },
  's-timing': { name: 'Triger seti değişimi', category: 'Motor', description: 'Kayışlı triger seti ve devirdaim değiştirilir; zincirli motorlar hariçtir.' },
  's-clutch': { name: 'Debriyaj seti değişimi', category: 'Motor', description: 'Manuel debriyaj seti değiştirilir; volan ve çift kavrama hariçtir.' },
  's-shock': { name: 'Ön amortisör değişimi', category: 'Fren ve yürüyen', description: 'İki ön amortisör değiştirilir ve rot ayarı yapılır.' },
  's-atf': { name: 'Otomatik şanzıman yağı bakımı', category: 'Bakım', description: 'Altı litre yağ ile filtre ve conta değiştirilir; tip araca göre doğrulanır.' },
  's-dpf': { name: 'DPF temizliği', category: 'Motor', description: 'Partikül filtresi sökülerek makineyle temizlenir; filtre değişimi hariçtir.' },
  's-injector': { name: 'Enjektör test ve temizliği', category: 'Motor', description: 'Dört enjektör test edilip temizlenir; onarım ve değişim hariçtir.' },
  's-inspection': { name: 'Muayene öncesi kontrol', category: 'Kontrol', description: 'Fren, aydınlatma, lastik ve alt takım kontrol edilir; resmî muayene değildir.' },
  's-headlight': { name: 'Far ayarı', category: 'Elektrik', description: 'Kısa ve uzun farların ışık yüksekliği ayarlanır.' },
  's-front': { name: 'Ön düzen bakımı', category: 'Fren ve yürüyen', description: 'Ön aks rot başı ve rotil takımı değiştirilir, rot ayarı yapılır.' },
  's-plug': { name: 'Buji ve ateşleme kontrolü', category: 'Motor', description: 'Dört standart buji değiştirilir; bobin değişimi hariçtir.' },
  's-coolant': { name: 'Radyatör ve antifriz bakımı', category: 'Bakım', description: 'Dört litre hazır soğutma sıvısı değiştirilir ve kaçak kontrol edilir.' },
  's-align': { name: 'Rot ve balans ayarı', category: 'Lastik', description: 'Dört teker balansı ve ön rot ayarı yapılır.' },
  's-brake-fluid': { name: 'Fren hidroliği değişimi', category: 'Fren ve yürüyen', description: 'Bir litre DOT 4 ile sistem yenilenir ve havası alınır.' },
};

export function serviceDetails(service: Pick<ServiceType, 'id' | 'name'>) {
  return serviceCatalog[service.id] ?? Object.values(serviceCatalog).find(m => fold(m.name) === fold(service.name.trim()));
}

/** Mevcut teklif kuralları her catalogId için bir birim kullanır; çoklu malzemeler paket kalemidir. */
export function servicePrice(service: ServiceType, catalog: CatalogItem[], vatRate: number) {
  const items = service.catalogIds.map(id => catalog.find(c => c.id === id && c.active));
  const complete = items.length > 0 && items.every(c => c !== undefined);
  const net = items.reduce((sum, c) => sum + (c?.unitPrice ?? 0), 0);
  return { items, complete, net, gross: net + Math.round(net * vatRate / 100) };
}
