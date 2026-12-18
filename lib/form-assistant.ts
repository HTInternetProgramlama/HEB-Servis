import type { Damage, State } from './types';

export const formModes = ['customer', 'vehicle', 'intake', 'appointment', 'checklist', 'worklist', 'inspection', 'repair', 'verify', 'insurance', 'line', 'payment', 'delivery', 'note', 'stock', 'movement'] as const;
export type FormMode = typeof formModes[number];
export type FormValues = Record<string, unknown>;
export interface WorkRow { inspectionId:string; repairNote:string|null; verificationNote:string|null; parts:{itemId:string;quantity:number}[] }
export interface ChecklistRow { inspectionId:string; result:'Uygun'|'Takip edilmeli'|'Acil'; note:string; actionNote:string }
export interface FormContext { jobId?: string; inspectionId?: string; customerId?: string; vehicleId?: string; appointmentId?: string; itemId?: string; editing?: boolean }
export interface FormIssue { field: string; label: string; message: string }
export interface FormDraft {
  values: FormValues; reply: string; missing: FormIssue[]; optional: string[]; warnings: string[];
  summary: { field: string; label: string; value: string }[]; recommendations: string[];
  at: string; revision?: number; sources?: string[]; ai: boolean; engine: string; notice?: string;
}
export interface FormField { label: string; type?: 'number' | 'boolean' | 'damages' | 'parts' | 'list' | 'checks' | 'work'; required?: boolean; max?: number; options?: readonly string[] }
const f = (label: string, extra: Omit<FormField, 'label'> = {}): FormField => ({ label, ...extra });
const vehicleFields = {
  plate: f('Plaka', { required: true, max: 12 }), brand: f('Marka', { required: true, max: 40 }), model: f('Model / motor', { required: true, max: 40 }),
  year: f('Model yılı', { required: true, type: 'number' }), km: f('Kilometre', { required: true, type: 'number' }),
  fuel: f('Yakıt türü', { required: true, options: ['Benzin', 'Dizel', 'Hibrit', 'Elektrik', 'LPG'] }),
  transmission: f('Vites', { required: true, options: ['Manuel', 'Otomatik'] }), color: f('Renk', { max: 30 }), vin: f('Şasi no', { max: 17 }),
  warrantyUntil: f('Garanti bitişi'), warrantyKm: f('Garanti kilometresi', { type: 'number' }),
};
export const formFields: Record<FormMode, Record<string, FormField>> = {
  customer: { kind: f('Müşteri türü', { options: ['Bireysel', 'Kurumsal'] }), name: f('Müşteri adı / firma unvanı', { required: true, max: 120 }), phone: f('Telefon', { required: true, max: 20 }), email: f('E-posta', { required: true, max: 120 }), address: f('Adres', { max: 300 }), taxNo: f('Kimlik / vergi no', { max: 11 }), preference: f('İletişim tercihi', { options: ['Telefon', 'SMS', 'E-posta'] }), consent: f('KVKK teyidi', { type: 'boolean', required: true }), withVehicle: f('Araç da eklensin', { type: 'boolean' }), ...vehicleFields },
  vehicle: { customerId: f('Araç sahibi', { required: true }), ...vehicleFields },
  intake: {
    customerId: f('Müşteri adı / kayıtlı müşteri', { required: true }), vehicleId: f('Araç', { required: true }), serviceId: f('Hizmet', { required: true }), technicianId: f('Teknisyen', { required: true }),
    km: f('Kabul kilometresi', { required: true, type: 'number' }), fuel: f('Yakıt seviyesi (0–8)', { type: 'number' }), complaint: f('Müşteri şikâyeti / talebi', { required: true, max: 800 }),
    promisedAt: f('Tahmini teslim', { required: true }), priority: f('Öncelik', { options: ['Normal', 'Acil'] }), priorityReason: f('Öncelik gerekçesi', { max: 300 }),
    damages: f('Mevcut hasarlar', { type: 'damages' }), belongings: f('Araçta bırakılan eşyalar', { max: 200 }), ack: f('Müşteriyle kabul kontrolü teyidi', { type: 'boolean', required: true }),
    customerName: f('Yeni müşteri adı', { max: 120 }), phone: f('Yeni müşteri telefonu', { max: 20 }), email: f('Yeni müşteri e-postası', { max: 120 }),
    plate: vehicleFields.plate, brand: vehicleFields.brand, model: vehicleFields.model, year: vehicleFields.year, vehicleFuel: vehicleFields.fuel, transmission: vehicleFields.transmission, color: vehicleFields.color, vin: vehicleFields.vin,
  },
  appointment: { customerId: f('Müşteri', { required: true }), vehicleId: f('Araç', { required: true }), serviceId: f('Hizmet', { required: true }), duration: f('Süre (dk)', { type: 'number', required: true }), date: f('Randevu tarihi', { required: true }), time: f('Randevu saati', { required: true }), resourceId: f('Servis alanı', { required: true }), note: f('Talep / şikâyet', { max: 500 }), source: f('Talep kanalı', { options: ['Telefon', 'Şube', 'Portal'] }), earlier: f('Erken randevu isteği', { type: 'boolean' }), earlierReason: f('Erken randevu gerekçesi', { max: 300 }) },
  worklist: {workRows:f('Onarım ve son kontrol kayıtları',{required:true,type:'work'})},
  checklist: { checks:f('Kontrol sonuçları',{required:true,type:'checks'}) },
  inspection: { item: f('Kontrol maddesi', { required: true, max: 120 }), result: f('Muayene sonucu', { required: true, options: ['Uygun', 'Takip edilmeli', 'Acil'] }), note: f('Bulgu açıklaması', { max: 600 }), actionNote: f('Kontrolde yapılan işlem', { max: 300 }) },
  repair: { note: f('Yapılan onarım', { required: true, max: 300 }), parts: f('Kullanılan stok parçaları', { type: 'parts' }) },
  verify: { note: f('Yapılan son kontrol ve sonucu', { required: true, max: 300 }) },
  insurance: { kind: f('Dosya türü', { required: true, options: ['Kasko', 'Karşı taraf trafik sigortası'] }), status: f('Dosya durumu', { required: true, options: ['Dosya hazırlanıyor', 'Eksper bekleniyor', 'Onay bekleniyor', 'Onaylandı', 'Reddedildi', 'İptal edildi'] }), insurer: f('Sigorta şirketi', { required: true, max: 100 }), policyNo: f('Poliçe no', { max: 100 }), claimNo: f('Hasar dosya no', { max: 100 }), incidentDate: f('Hasar tarihi'), expert: f('Eksper', { max: 100 }), approvalReference: f('Şirket onay referansı', { max: 100 }), approvedAmount: f('Şirketin onayladığı tutar (₺)', { type: 'number' }), documents: f('Teslim alınan evraklar', { type: 'list', options: ['Ruhsat', 'Hasar / kaza tutanağı', 'Hasar fotoğrafları', 'Eksper raporu'] }), note: f('Dosya / muafiyet notu', { max: 600 }) },
  line: { catalogId: f('Katalog kalemi'), kind: f('Kalem türü', { options: ['Parça', 'İşçilik'], required: true }), code: f('Kod', { max: 20 }), name: f('Kalem açıklaması', { required: true, max: 120 }), unit: f('Birim', { required: true, options: ['adet', 'takım', 'lt', 'saat', 'metre', 'kg', 'işlem'] }), qty: f('Miktar', { required: true, type: 'number' }), unitPrice: f('Birim fiyat (₺, KDV hariç)', { required: true, type: 'number' }), discountPct: f('İndirim %', { type: 'number' }) },
  payment: { payer: f('Ödeyen', { required: true, options: ['Müşteri', 'Sigorta'] }), amount: f('Tahsil edilen tutar (₺)', { required: true, type: 'number' }), method: f('Ödeme yöntemi', { required: true, options: ['Nakit', 'Kredi kartı', 'Havale/EFT'] }), note: f('Dekont / açıklama', { max: 160 }) },
  delivery: { note: f('Teslim notu', { max: 300 }), nextDate: f('Sonraki bakım tarihi'), nextKm: f('Sonraki bakım kilometresi', { type: 'number' }) },
  note: { category: f('Not kategorisi', { options: ['İletişim tercihi', 'Ziyaret gözlemi', 'Ödeme', 'Genel'] }), text: f('İç not', { required: true, max: 1000 }), jobId: f('İlgili ziyaret') },
  stock: { code: f('Stok kodu', { required: true, max: 30 }), name: f('Stok adı', { required: true, max: 120 }), unit: f('Birim', { required: true }), minimum: f('Minimum seviye', { type: 'number' }), active: f('Etkin', { type: 'boolean' }) },
  movement: { kind: f('Hareket türü', { required: true, options: ['Giriş', 'Çıkış'] }), quantity: f('Miktar', { required: true, type: 'number' }), reason: f('Hareket gerekçesi', { required: true, max: 300 }), jobId: f('İlgili iş emri') },
};
export const formLabels: Record<FormMode, string> = { customer: 'Müşteri ve araç', vehicle: 'Araç kaydı', intake: 'Araç kabulü', appointment: 'Randevu', worklist: 'Toplu onarım ve son kontrol', checklist: 'Kontrol listesi', inspection: 'Kontrol bulgusu', repair: 'Onarım', verify: 'Son kontrol', insurance: 'Sigorta / kasko', line: 'Teklif kalemi', payment: 'Tahsilat', delivery: 'Araç teslimi', note: 'İç not', stock: 'Stok kartı', movement: 'Stok hareketi' };
export const damageAreas = ['Ön tampon', 'Kaput', 'Ön cam', 'Tavan', 'Arka cam', 'Bagaj', 'Arka tampon', 'Sol ön çamurluk', 'Sol ön kapı', 'Sol arka kapı', 'Sol arka çamurluk', 'Sağ ön çamurluk', 'Sağ ön kapı', 'Sağ arka kapı', 'Sağ arka çamurluk'] as const;
export const isBlank = (value: unknown) => value === undefined || value === null || value === '' || value === false || (Array.isArray(value) && !value.length);

export function formIssues(mode: FormMode, values: FormValues): { missing: FormIssue[]; optional: string[] } {
  const missing: FormIssue[] = [], optional: string[] = [];
  const fields = formFields[mode];
  for (const [key, field] of Object.entries(fields)) {
    if (mode === 'customer' && key in vehicleFields && !values.withVehicle) continue;
    if (mode === 'intake' && (key in vehicleFields && !['km', 'fuel'].includes(key) || ['customerName', 'phone', 'email', 'vehicleFuel'].includes(key))) continue;
    let required = !!field.required;
    if (mode === 'customer' && key === 'taxNo' && values.kind === 'Kurumsal') required = true;
    if (mode === 'intake' && key === 'priorityReason' && values.priority === 'Acil') required = true;
    if (mode === 'appointment' && key === 'earlierReason' && values.earlier) required = true;
    if (mode === 'insurance' && ['claimNo', 'approvalReference', 'approvedAmount'].includes(key) && values.status === 'Onaylandı') required = true;
    const value = values[key];
    const blank = field.type === 'boolean' && typeof value === 'boolean' ? required && !value : isBlank(value);
    let problem = blank ? `${field.label} eksik; bu alanı doldurun.` : '';
    if (!problem && field.type === 'number' && (!Number.isFinite(Number(value)) || Number(value) < 0)) problem = `${field.label} için geçerli bir sayı girin.`;
    if (!problem && ['amount', 'qty', 'quantity'].includes(key) && Number(value) <= 0) problem = `${field.label} sıfırdan büyük olmalı.`;
    if (!problem && key === 'email' && typeof value === 'string' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) problem = 'E-posta adresini kontrol edin.';
    if (!problem && key === 'phone' && String(value).replace(/\D/g, '').length < 10) problem = 'Telefon numarasını kontrol edin.';
    if (!problem && key === 'name' && mode === 'customer' && values.kind !== 'Kurumsal' && String(value).trim().split(/\s+/).length < 2) problem = 'Müşterinin adı ve soyadı eksik; ikisini de tamamlayın.';
    if (!problem && key === 'year' && (Number(value) < 1950 || Number(value) > new Date().getFullYear() + 1)) problem = 'Model yılını kontrol edin.';
    if (!problem && key === 'vin' && value && !/^[A-HJ-NPR-Z0-9]{17}$/i.test(String(value))) problem = 'Şasi no 17 karakter olmalı; I, O, Q içermemeli.';
    if (problem && (required || !isBlank(value))) missing.push({ field: key, label: field.label, message: problem });
    else if (problem && !['withVehicle', 'visible', 'earlier', 'catalogId', 'jobId', 'parts', 'damages', 'documents'].includes(key)) optional.push(field.label);
  }
  if (mode === 'intake' && !values.vehicleId && (values.plate || values.brand || values.model || values.customerName)) {
    for (const [key, label] of [['customerName', 'Yeni müşteri adı'], ['phone', 'Telefon'], ['email', 'E-posta'], ['plate', 'Plaka'], ['brand', 'Marka'], ['model', 'Model / motor'], ['year', 'Model yılı'], ['vehicleFuel', 'Yakıt türü'], ['transmission', 'Vites']]) {
      if (key === 'customerName' && values.customerId) continue;
      if (['phone', 'email'].includes(key) && values.customerId) continue;
      if (isBlank(values[key])) missing.push({ field: key, label, message: `${label} eksik; yeni kayıt için tamamlayın.` });
    }
  }
  return { missing, optional: [...new Set(optional)] };
}

export function draftSummary(mode: FormMode, values: FormValues, state?: State) {
  return Object.entries(values).filter(([key, value]) => key in formFields[mode] && value != null && value !== '').map(([key, value]) => {
    let shown = typeof value === 'boolean' ? value ? 'Evet' : 'Hayır' : String(value);
    if (key === 'workRows' && Array.isArray(value)) return {field:key,label:formFields[mode][key].label,value:(value as WorkRow[]).map(row=>`${state?.jobs.flatMap(j=>j.inspections).find(i=>i.id===row.inspectionId)?.item ?? 'Bulgu'}: ${row.repairNote ? 'Onarım: '+row.repairNote : ''}${row.verificationNote ? ' Son kontrol: '+row.verificationNote : ''}`).join(' · ')};
    if (key === 'checks' && Array.isArray(value)) return {field:key,label:formFields[mode][key].label,value:(value as ChecklistRow[]).map(row=>`${state?.jobs.flatMap(j=>j.inspections).find(i=>i.id===row.inspectionId)?.item ?? 'Kontrol'}: ${row.result} — ${row.note}`).join(' · ')};
    if (Array.isArray(value)) shown = key === 'damages' ? (value as Damage[]).map(d => `${d.area}: ${d.kind}${d.note ? ` (${d.note})` : ''}`).join(' · ') || 'Hasar yok' : key === 'parts' ? value.map(p => `${state?.repairStock?.find(s => s.id === p.itemId)?.name ?? state?.stockItems?.find(s => s.id === p.itemId)?.name ?? 'Parça'} × ${p.quantity}`).join(' · ') : value.join(' · ');
    if (state && key.endsWith('Id')) shown = state.customers.find(v => v.id === value)?.name ?? state.vehicles.find(v => v.id === value)?.plate ?? state.users.find(v => v.id === value)?.name ?? state.settings.services.find(v => v.id === value)?.name ?? state.settings.resources.find(v => v.id === value)?.name ?? state.catalog.find(v => v.id === value)?.name ?? state.jobs.find(v => v.id === value)?.no ?? shown;
    return { field: key, label: formFields[mode][key].label, value: shown };
  });
}
