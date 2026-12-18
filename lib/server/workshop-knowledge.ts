import { createHash } from 'node:crypto';
import { amountDue, balance, can, estimateTotals, insuranceBalances, stockBalance } from '../rules';
import { fold, normalizePlate, today } from '../format';
import { deliveryInfo } from '../delivery';
import { maskPersonal } from '../privacy';
import type { Actor, State } from '../types';
import type { FormContext, FormMode, FormValues } from '../form-assistant';
import { visibleState } from './service';
import { fail } from './errors';
import {jobWorkflow,workflowPolicy} from '../job-workflow';

export function mentionedPlates(raw:string) {
  return [...new Set([...raw.matchAll(/(?<![\p{L}\d])((?:0[1-9]|[1-7]\d|8[01])[\s.-]*[a-zçğıöşüA-ZÇĞİÖŞÜ]{1,3}[\s.-]*\d{2,5})(?![\p{L}\d]|[\s.-]*\d)/gu)].map(m=>normalizePlate(m[1].replace(/[.-]/g,''))))];
}
export type KnowledgeScope=FormMode|'workshop'|'record';
export function guideRecordContext(source:State,actor:Actor,raw:string,pageContext?:unknown,previous?:{vehicleId?:string;jobId?:string}) {
  const s=visibleState(source,actor),plates=mentionedPlates(raw);
  const matches=plates.map(plate=>s.vehicles.find(v=>normalizePlate(v.plate)===plate)).filter(v=>!!v);
  const namedJob=s.jobs.find(j=>fold(raw).includes(fold(j.no)));
  const globalQuestion=/tum arac|butun arac|servis(in|te)? genel|genel durum|teknisyen.{0,25}is yuk|serviste neler|stok(ta|lar| durumu)|randevu(lar| takvimi)/.test(fold(raw));
  let context:FormContext={},section:KnowledgeScope='workshop';
  if(plates.length){if(matches.length===1&&plates.length===1)context.vehicleId=matches[0]!.id;}
  else if(namedJob){context={jobId:namedJob.id,vehicleId:namedJob.vehicleId};}
  else if(!globalQuestion&&previous?.vehicleId&&s.vehicles.some(v=>v.id===previous.vehicleId))context={vehicleId:previous.vehicleId,jobId:s.jobs.some(j=>j.id===previous.jobId&&j.vehicleId===previous.vehicleId)?previous.jobId:undefined};
  else if(!globalQuestion){const page=assistantPageContext(s,actor,pageContext,raw);context=page.context;section=page.section;}
  if(context.vehicleId){
    const visits=s.jobs.filter(j=>j.vehicleId===context.vehicleId).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
    const job=s.jobs.find(j=>j.id===context.jobId)??visits.find(j=>!['Teslim edildi','İptal'].includes(j.status))??visits[0];
    context={vehicleId:context.vehicleId,customerId:s.vehicles.find(v=>v.id===context.vehicleId)!.customerId,jobId:job?.id};section='record';
  }
  return {context,section,lookup:{requestedPlates:plates,matchedVehicleIds:matches.map(v=>v!.id),unmatchedPlates:plates.filter(plate=>!s.vehicles.some(v=>normalizePlate(v.plate)===plate))}};
}

export function assistantPageContext(source:State,actor:Actor,raw:unknown,question:string):{context:FormContext;section:FormMode|'workshop'} {
  if(raw==null)return {context:{},section:'workshop'};
  if(typeof raw!=='object'||Array.isArray(raw))return fail(400,'Ekran bağlamı geçersiz.');
  const {path,id}=raw as {path?:unknown;id?:unknown};
  if(typeof path!=='string'||path.length>100||(id!=null&&(typeof id!=='string'||id.length>64)))return fail(400,'Ekran bağlamı geçersiz.');
  const s=visibleState(source,actor),context:FormContext={};
  let section:FormMode|'workshop'='workshop';
  if(id&&['/is-emirleri/detay','/portal/servis','/servis-formu'].includes(path)){
    const job=s.jobs.find(j=>j.id===id);if(!job)return fail(404,'Bu ekranın iş emrine erişiminiz yok.');
    context.jobId=job.id;context.vehicleId=job.vehicleId;context.customerId=job.customerId;
    section=/odeme|tahsil|borc|bakiye|sigorta|kasko|teklif|fiyat/.test(fold(question))?'payment':'inspection';
  }else if(id&&path==='/araclar/detay'){
    const vehicle=s.vehicles.find(v=>v.id===id);if(!vehicle)return fail(404,'Bu araca erişiminiz yok.');context.vehicleId=vehicle.id;context.customerId=vehicle.customerId;section='vehicle';
  }else if(path==='/stok')section='stock';
  else if(path==='/randevular'||path.startsWith('/portal/randevular'))section='appointment';
  return {context,section};
}

export function localPersonalFields(raw: string): FormValues {
  const out: FormValues = {};
  const read = (key: string, expression: RegExp) => { const match = raw.match(expression); if (match) out[key] = match[1].trim().replace(/[.,;:]$/, ''); };
  read('phone', /(?<!\d)((?:\+?90[ .-]?)?0?[25]\d{2}[ .-]?\d{3}[ .-]?\d{2}[ .-]?\d{2})(?!\d)/);
  read('email', /([\w.+-]+@[\w-]+(?:\.[\w-]+)+)/);
  read('plate', /(?<![\p{L}\d])((?:0[1-9]|[1-7]\d|8[01])\s?[a-zçğıöşüA-ZÇĞİÖŞÜ]{1,3}\s?\d{2,5})(?!\d)/u);
  read('vin', /\b([A-HJ-NPR-Z0-9]{17})\b/);
  read('name', /(?:müşteri(?:nin)?\s+(?:adı(?:\s+soyadı)?|ad[ıi]\s+soyad[ıi])|ad\s*soyad|isim|müşteri)(?:\s*[:=]\s*|\s+)([\p{L}][\p{L}'’.-]+(?:\s+[\p{L}][\p{L}'’.-]+){1,3})(?=\s*(?:[,;\n\d]|telefon|e-?posta|adres|araç|plaka|geldi|için|adına|$))/iu);
  read('address', /adres(?:i)?\s*[:=]\s*([^;\n]+?)(?=\s*(?:;|\n|$))/iu);
  read('taxNo', /(?:vergi\s*(?:no|numarası)|kimlik\s*(?:no|numarası)|t\.?c\.?)\s*[:=]?\s*(\d{10,11})/iu);
  if (out.plate) out.plate = normalizePlate(String(out.plate));
  if (out.name) {
    out.name = String(out.name).split(/\s+(?:telefon|tel|eposta|e-posta|adres|plaka|araç|arac|yıl|model|geldi|için|icin|adına|adina)\b/i)[0];
    if (/eksik|yok|bilmiyorum|belirtilmedi|vermedim|doldur|ad[ıi]n[ıi]|kay[ıi]t|kayd[ıi]|haz[ıi]rla|oluştur|olustur|bilinm/i.test(String(out.name))) delete out.name;
  }
  return out;
}

/** Geri dönüş sözlüğü yalnız bu istek boyunca sunucudadır; dış modele kişi/iletişim/plaka gönderilmez. */
export function knowledgeVault(s: State, current: FormValues = {}, raw = '') {
  const pairs = new Map<string, string>();
  const add = (value: unknown) => {
    if (typeof value !== 'string' || value.trim().length < 3) return;
    const text = value.trim();
    const token = `[REF_${createHash('sha256').update(text).digest('hex').slice(0, 12)}]`;
    pairs.set(token, text);
  };
  for (const person of s.customers) for (const value of [person.name, person.phone, person.email, person.address, person.taxNo]) add(value);
  for (const person of s.users) { add(person.name); add(person.phone); add(person.email); }
  const words = [...s.customers, ...s.users].map(person => person.name.split(/\s+/)[0]).filter(word => word.length >= 4);
  for (const word of words) if (words.filter(v => fold(v) === fold(word)).length === 1) add(word);
  for (const vehicle of s.vehicles) { add(vehicle.plate); add(vehicle.vin); }
  for(const job of s.jobs)for(const value of [job.insurance?.policyNo,job.insurance?.claimNo,job.insurance?.approvalReference])add(value);
  for (const value of [s.settings.company.phone, s.settings.company.email, s.settings.company.address]) add(value);
  for (const fields of [current, localPersonalFields(raw)]) for (const key of ['name', 'customerName', 'phone', 'email', 'address', 'taxNo', 'plate', 'vin']) add(fields[key]);
  for (const match of raw.matchAll(/\bTR\s?\d{2}(?:\s?\d{4}){5}\s?\d{2}\b/gi)) add(match[0]);
  const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const sorted = [...pairs.entries()].sort((a, b) => b[1].length - a[1].length);
  const mask = (text: string) => {
    // Boşluklu/küçük harfli plaka da kayıtla aynı REF anahtarına çevrilir.
    let result = text.replace(/(?<![\p{L}\d])((?:0[1-9]|[1-7]\d|8[01])[\s.-]*[a-zçğıöşüA-ZÇĞİÖŞÜ]{1,3}[\s.-]*\d{2,5})(?![\p{L}\d]|[\s.-]*\d)/gu,value=>{
      const canonical=normalizePlate(value.replace(/[.-]/g,''));
      return [...pairs.entries()].find(([,known])=>normalizePlate(known)===canonical)?.[0]??'[PLAKA]';
    });
    for (const [token, value] of sorted) {
      for (const variant of new Set([value, value.toLocaleLowerCase('tr'), value.toLocaleUpperCase('tr')])) result = result.replace(new RegExp(`(?<![\p{L}\d])${escape(variant)}(?![\p{L}\d])`, 'gu'), token);
    }
    return maskPersonal(result, [...s.customers.map(c => c.name), ...s.users.map(u => u.name)]).replace(/\b[A-HJ-NPR-Z0-9]{17}\b/g, '[ŞASİ]');
  };
  const restore = (text: string) => text.replace(/\[REF_[a-f0-9]{12}\]/g, token => pairs.get(token) ?? '[bilgi güncel kayıtta bulunamadı]');
  function deep<T>(value: T, transform: (text: string) => string): T {
    if (typeof value === 'string') return transform(value) as T;
    if (Array.isArray(value)) return value.map(v => deep(v, transform)) as T;
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, val]) => [key, deep(val, transform)])) as T;
    return value;
  }
  return { mask, restore, maskValue: <T>(value: T) => deep(value, mask), restoreValue: <T>(value: T) => deep(value, restore) };
}

export function workshopKnowledge(source: State, actor: Actor, raw: string, context: FormContext = {}, current: FormValues = {}, section: KnowledgeScope = 'workshop') {
  const s = visibleState(source, actor);
  const vault = knowledgeVault(s, current, raw);
  const q = fold(raw), tokens = q.split(/[^a-z0-9]+/).filter(word => word.length > 2);
  const score = (text: string) => tokens.reduce((n, word) => n + (fold(text).includes(word) ? 1 : 0), 0);
  const ownerMatches = s.customers.filter(customer => q.includes(fold(customer.name)) || customer.id === context.customerId || customer.id === current.customerId);
  const exactPlate=mentionedPlates(raw);
  const exactVehicle=exactPlate.length===1?s.vehicles.find(v=>normalizePlate(v.plate)===exactPlate[0]):undefined;
  const selectedVehicle = ((section==='record'||section==='workshop')?exactVehicle?.id:undefined) ?? context.vehicleId ?? current.vehicleId ?? s.jobs.find(j=>j.id===context.jobId)?.vehicleId;
  const relevantVehicles = s.vehicles.map(vehicle => ({ vehicle, score: (vehicle.id === selectedVehicle ? 100 : 0) + (ownerMatches.some(c => c.id === vehicle.customerId) ? 20 : 0) + score(`${vehicle.plate} ${vehicle.brand} ${vehicle.model}`) })).filter(v => v.score > 0&&(!selectedVehicle||v.vehicle.id===selectedVehicle)).sort((a, b) => b.score - a.score).slice(0, 16).map(v => v.vehicle);
  const active = s.jobs.filter(job => !['Teslim edildi', 'İptal'].includes(job.status));
  const techs = s.users.filter(user => user.active && user.role === 'technician').map(user => ({ id: user.id, name: user.name,
    openJobs: active.filter(job => job.technicianId === user.id && job.status !== 'Teslime hazır').length,
    urgentJobs: active.filter(job => job.technicianId === user.id && job.priority === 'Acil').length,
  })).sort((a, b) => a.openJobs - b.openJobs || a.urgentJobs - b.urgentJobs || a.name.localeCompare(b.name, 'tr'));
  const financial = (can(actor, 'payment.read') || actor.role === 'customer') && ['workshop','record','insurance','line','payment','delivery','note'].includes(section);
  const quoteRelevant=section==='record'&&/teklif|onay|fiyat|ucret|kalem|kapsam/.test(q);
  const estimateView=(e:State['jobs'][number]['estimates'][number])=>({...e,lines:e.lines.map(line=>({...line,qty:line.qty/100,unitPrice:line.unitPrice/100})),total:estimateTotals(e).total/100});
  const jobView = (job: State['jobs'][number]) => ({ id: job.id, no: job.no, vehicleId: job.vehicleId, customerId: job.customerId,
    ...(job.id===context.jobId?{workflow:jobWorkflow(job,actor)}:{}),
    vehicle: s.vehicles.find(v => v.id === job.vehicleId)?.plate, status: job.status, service: s.settings.services.find(service => service.id === job.serviceId)?.name,
    technician: s.users.find(user => user.id === job.technicianId)?.name, promisedAt: job.promisedAt, delivery: deliveryInfo(job).label, priority: job.priority ?? 'Normal',
    complaint: job.intake.complaint.slice(0, 240), checks: job.inspections.slice(0, 6).map(i => ({ item: i.item, result: i.result, source: i.source, repair: i.repair?.note.slice(0, 200), verification: i.repair?.verification?.note.slice(0, 200) })),
    ...(job.vehicleId===selectedVehicle?{intake:job.intake,history:job.history,checks:job.inspections.map(i=>({id:i.id,item:i.item,result:i.result,note:i.note,source:i.source,actionNote:i.actionNote,hasPhoto:!!i.photoPath,repair:i.repair})),...(financial?{estimates:job.estimates.map(estimateView),payments:job.payments.map(p=>({...p,amount:p.amount/100})),insurance:job.insurance}: {}),...(!financial&&quoteRelevant&&can(actor,'estimate.decide')?{offers:job.estimates.filter(e=>e.status!=='Taslak').map(estimateView)}:{})}:{}),
    ...(financial ? { total: amountDue(job) / 100, balance: balance(job) / 100, insurance: job.insurance && { kind: job.insurance.kind, insurer: job.insurance.insurer, status: job.insurance.status, customerRemaining: insuranceBalances(job).customerRemaining / 100, insurerRemaining: insuranceBalances(job).insuranceRemaining / 100 } } : {}),
  });
  const target = s.jobs.find(job => job.id === context.jobId);
  const inspection = target?.inspections.find(row => row.id === context.inspectionId);
  const stock = (s.repairStock ?? s.stockItems?.filter(item => item.active).map(item => ({ ...item, balance: stockBalance(s, item.id) })) ?? []).map(item => ({ id: item.id, code: item.code, name: item.name, unit: item.unit, available: item.balance / 100 }));
  const relevantCustomers = s.customers.filter(c => ownerMatches.some(o => o.id === c.id) || relevantVehicles.some(v => v.customerId === c.id));
  const data = {
    timestamp: new Date().toISOString(), timezone: 'Europe/Istanbul', today: today(), role: actor.role, selectedContext: context,
    workflowGuide:section==='workshop'||context.jobId?workflowPolicy:undefined,
    company: { name: s.settings.company.name, branch: s.settings.company.branch, phone: s.settings.company.phone, email: s.settings.company.email, address: s.settings.company.address },
    hours: { start: s.settings.workStart, end: s.settings.workEnd, lunchStart: s.settings.breakStart, lunchEnd: s.settings.breakEnd, workDays: s.settings.workDays, dailyCapacity: s.settings.dailyCapacity },
    totals: { customers: s.customers.length, vehicles: s.vehicles.length, activeJobs: active.length, byStatus: Object.fromEntries([...new Set(active.map(j => j.status))].map(status => [status, active.filter(j => j.status === status).length])),
      ...(financial ? { balance: s.jobs.filter(j => j.status !== 'İptal').reduce((n, j) => n + Math.max(0, balance(j)), 0) / 100, insuranceFiles: s.jobs.filter(j => j.insurance).length } : {}),
    },
    services: s.settings.services, resources: s.settings.resources.filter(r => r.active), technicians: techs,
    customers: relevantCustomers.map(c => ({ id: c.id, name: c.name, kind: c.kind,...(/telefon|iletisim|e.posta/.test(q)?{phone:c.phone,email:c.email,preference:c.preference}: {}) })),
    vehicles: relevantVehicles.map(v => ({ id: v.id, customerId: v.customerId, plate: v.plate, brand: v.brand, model: v.model, year: v.year, km: v.km, fuel: v.fuel, transmission: v.transmission, color: v.color, warrantyUntil: v.warrantyUntil, warrantyKm: v.warrantyKm })),
    targetJob: target && jobView(target), targetInspection: inspection && { item: inspection.item, result: inspection.result, note: inspection.note, actionNote: inspection.actionNote, source: inspection.source, repair: inspection.repair }, activeJobs: active.map(jobView),
    recentVehicleHistory: relevantVehicles.length ? s.jobs.filter(j => relevantVehicles.some(v => v.id === j.vehicleId) && !active.some(a => a.id === j.id)).slice(-8).map(jobView) : [],
    vehicleVisits: selectedVehicle ? s.jobs.filter(j=>j.vehicleId===selectedVehicle).map(jobView) : [],
    appointments: s.appointments.filter(a => a.date >= today() && a.status !== 'İptal').slice(0, 60),
    catalog: can(actor, 'estimate.write') ? s.catalog.filter(c => c.active).map(c => ({ ...c, unitPrice: c.unitPrice / 100 })) : [], stock, selectedStock: stock.find(item => item.id === context.itemId),
    note: 'Listeler rolün izin verdiği kayıtlardır. Tutarlar TL, miktarlar normal birimdedir. Kayıt dışı bilgi ve uygunluğu bilinmeyen çalışma saatleri uydurulamaz. REF yer tutucularını aynen koru; sunucu kullanıcıya göstermeden geri çözer.',
  };
  const global=section==='workshop', intake=section==='intake', appointment=section==='appointment';
  const needsVehicle=global||['record','customer','vehicle','intake','appointment','worklist','checklist','inspection','repair','verify','delivery','note'].includes(section);
  const needsStock=['worklist','repair','stock','movement'].includes(section)||((global||section==='record')&&/stok|parca|filtre|balata|sarf/.test(q));
  const needsCatalog=section==='line'||(global||section==='record')&&/fiyat|teklif|katalog|ucret/.test(q);
  const sources=[...(needsVehicle?['İlgili müşteri ve araç kaydı']:[]),...(target?['Seçili iş emri ve kontrol kaydı']:[]),...(global||intake?['Teknisyen iş yükleri']:[]),...(global||intake||appointment?['Mesai ve hizmetler']:[]),...(global||appointment?['Güncel randevular']:[]),...(needsStock?['Stok miktarları']:[]),...(needsCatalog?['Parça / işçilik kataloğu']:[]),...(financial?['Yetkili ödeme / sigorta özeti']:[])];
  return {vault,techs,sources,data:vault.maskValue({...data,
    section, sources, retrieval:{activeJobsTotal:global?active.length:undefined,activeJobsIncluded:global?active.length:0,appointmentsLimited:global&&data.appointments.length===60},
    totals:global?data.totals:undefined,technicians:global||intake?data.technicians:[],
    hours:global||intake||appointment?data.hours:undefined,services:global||intake||appointment?data.services:[],resources:global||appointment?data.resources:[],
    customers:needsVehicle?data.customers:[],vehicles:needsVehicle?data.vehicles:[],
    activeJobs:global?data.activeJobs:[],appointments:section==='record'?s.appointments.filter(a=>a.vehicleId===selectedVehicle):global||appointment?data.appointments:[],
    recentVehicleHistory:needsVehicle?data.recentVehicleHistory:[],stock:needsStock?data.stock:[],selectedStock:needsStock?data.selectedStock:undefined,catalog:needsCatalog?data.catalog:[],
    vehicleVisits:needsVehicle?data.vehicleVisits:[],
  })};
}
