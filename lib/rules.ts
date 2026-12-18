import { dayLoad, resourceFree } from './capacity';
import { validWarrantyDate } from './warranty';
import { appointmentCallResults, inspectionIssue, inspectionPending, inspectionResults, inspectionShared, reminderResults, insuranceKinds, insuranceStatuses, insuranceDocuments } from './types';
import type {
  Actor, Appointment, Channel, CatalogItem, Customer, CustomerNote, Damage, Estimate, EstimateLine, Evaluation,
  Inspection, InspectionRepairStep, InspectionResult, Job, JobPriority, JobStatus, NoteCategory, Payment, PaymentMethod, CallResult, Role,
  Settings, State, User, Vehicle, RepairPartInput, StockItem, StockMovement, TechnicianAward, InsuranceInput, PaymentPayer,
} from './types';
import { appearanceOptions, type AppearanceKey, isHex, isLogo, LOGO_MAX_CHARS, normalizeBranding } from './branding';
import { addMonths, minutes, normalizePlate, nowIso, today, uid, weekday } from './format';

export class RuleError extends Error {}
function ensure(condition: unknown, message: string): asserts condition { if (!condition) throw new RuleError(message) }

/* ───────────── Yetkiler ───────────── */

export type Permission =
  | 'customer.write' | 'vehicle.write' | 'appointment.manage' | 'job.create' | 'job.status' | 'inspection.write'
  | 'estimate.write' | 'estimate.decide' | 'delivery.write' | 'payment.write' | 'payment.read' | 'note.read' | 'note.write'
  | 'evaluation.write' | 'reports.read' | 'reminder.write' | 'catalog.write' | 'settings.write' | 'staff.write'
  | 'audit.read' | 'staff.area' | 'stock.read' | 'stock.write' | 'award.read' | 'award.write';

const matrix: Record<Permission, Role[]> = {
  'customer.write': ['admin', 'advisor'],
  'vehicle.write': ['admin', 'advisor'],
  'appointment.manage': ['admin', 'advisor'],
  'job.create': ['admin', 'advisor'],
  'job.status': ['admin', 'advisor', 'technician'],
  'inspection.write': ['admin', 'advisor', 'technician'],
  'estimate.write': ['admin', 'advisor'],
  'estimate.decide': ['admin', 'advisor', 'technician', 'customer'],
  'delivery.write': ['admin', 'advisor', 'technician'],
  'payment.write': ['admin', 'advisor'],
  'payment.read': ['admin', 'advisor'],
  'note.read': ['admin', 'advisor'],
  'note.write': ['admin', 'advisor'],
  'evaluation.write': ['admin', 'advisor'],
  'reports.read': ['admin', 'advisor'],
  'reminder.write': ['admin', 'advisor'],
  'catalog.write': ['admin'],
  'settings.write': ['admin'],
  'staff.write': ['admin'],
  'audit.read': ['admin'],
  'staff.area': ['admin', 'advisor', 'technician'],
  'stock.read': ['admin', 'advisor'],
  'stock.write': ['admin', 'advisor'],
  'award.read': ['admin', 'advisor', 'technician'],
  'award.write': ['admin'],
};
export function can(actor: Actor | null | undefined, permission: Permission) { return !!actor && matrix[permission].includes(actor.role) }
function need(actor: Actor, permission: Permission) { ensure(can(actor, permission), 'Bu işlem için yetkiniz yok.') }

export const roleLabel: Record<Role, string> = { admin: 'Yönetici', advisor: 'Servis danışmanı', technician: 'Teknisyen', customer: 'Müşteri' };

/* ───────────── Yardımcılar ───────────── */

const pad = (n: number, w = 4) => String(n).padStart(w, '0');
function stamp(clock: Date) { return { at: nowIso(clock) } }
export function findJob(state: State, id: string) { const j = state.jobs.find(j => j.id === id); ensure(j, 'İş emri bulunamadı.'); return j }
function patchJob(state: State, id: string, fn: (j: Job) => Job): State { return { ...state, jobs: state.jobs.map(j => j.id === id ? fn(j) : j) } }
function ownsJob(actor: Actor, job: Job) { return actor.role !== 'customer' || job.customerId === actor.customerId }
function assigned(actor: Actor, job: Job) { return actor.role !== 'technician' || job.technicianId === actor.userId }

export function staffName(state: State, id: string | undefined) { return state.users.find(u => u.id === id)?.name ?? '—' }
export function technicians(state: State) { return state.users.filter(u => u.role === 'technician' && u.active) }
export function advisors(state: State) { return state.users.filter(u => (u.role === 'advisor' || u.role === 'admin') && u.active) }
export function serviceName(state: State, id: string) { return state.settings.services.find(s => s.id === id)?.name ?? id }
export function resourceName(state: State, id: string) { return state.settings.resources.find(r => r.id === id)?.name ?? id }

/* ───────────── Müşteri ve araç ───────────── */

export type CustomerInput = Omit<Customer, 'id' | 'no' | 'createdAt'>;
function normalizePhoneForComparison(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('90')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits;
}
function validateCustomer(input: CustomerInput) {
  ensure(input.name.trim().length >= 3, 'Müşteri / firma adı en az 3 karakter olmalı.');
  ensure(/^\+?[\d\s()-]{10,20}$/.test(input.phone.trim()), 'Geçerli bir telefon numarası girin (ör. 0555 123 45 67).');
  ensure(!input.email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email), 'E-posta adresi geçersiz.');
  if (input.kind === 'Kurumsal') ensure(/^\d{10}$/.test(input.taxNo.trim()), 'Kurumsal müşteride 10 haneli vergi numarası zorunlu.');
  else ensure(!input.taxNo || /^\d{11}$/.test(input.taxNo.trim()), 'T.C. kimlik numarası 11 hane olmalı.');
  ensure(input.consent, 'KVKK aydınlatma onayı alınmadan kayıt açılamaz.');
}
export function addCustomer(state: State, actor: Actor, input: CustomerInput, clock = new Date()): State {
  need(actor, 'customer.write'); validateCustomer(input);
  const phone = normalizePhoneForComparison(input.phone);
  ensure(!state.customers.some(c => normalizePhoneForComparison(c.phone) === phone), 'Bu telefon numarasıyla kayıtlı bir müşteri var.');
  const seq = state.seq.customer + 1;
  const customer: Customer = { ...input, name: input.name.trim(), phone: input.phone.trim(), email: input.email.trim(), taxNo: input.taxNo.trim(), id: uid(), no: 'M-' + pad(seq), createdAt: nowIso(clock) };
  return { ...state, seq: { ...state.seq, customer: seq }, customers: [...state.customers, customer] };
}
export function updateCustomer(state: State, actor: Actor, id: string, input: CustomerInput): State {
  need(actor, 'customer.write'); validateCustomer(input);
  ensure(state.customers.some(c => c.id === id), 'Müşteri bulunamadı.');
  const phone = normalizePhoneForComparison(input.phone);
  ensure(!state.customers.some(c => c.id !== id && normalizePhoneForComparison(c.phone) === phone), 'Bu telefon numarasıyla kayıtlı bir müşteri var.');
  return { ...state, customers: state.customers.map(c => c.id === id ? { ...c, ...input, name: input.name.trim(), phone: input.phone.trim() } : c) };
}

export type VehicleInput = Omit<Vehicle, 'id' | 'createdAt' | 'nextServiceDate' | 'nextServiceKm'>;
function validateVehicle(state: State, input: VehicleInput, selfId?: string) {
  ensure(state.customers.some(c => c.id === input.customerId), 'Önce kayıtlı bir müşteri seçin.');
  ensure(input.warrantyUntil === undefined || validWarrantyDate(input.warrantyUntil), 'Geçerli bir garanti bitiş tarihi girin.');
  ensure(input.warrantyKm === undefined || (Number.isInteger(input.warrantyKm) && input.warrantyKm >= 0 && input.warrantyKm <= 2147483647), 'Garanti kilometresi 0 veya pozitif tam sayı olmalı.');
  const plate = normalizePlate(input.plate);
  ensure(/^\d{2}[A-ZÇĞİÖŞÜ]{1,3}\d{2,5}$/.test(plate), 'Plakayı 58 ABC 123 biçiminde girin.');
  ensure(!state.vehicles.some(v => v.id !== selfId && normalizePlate(v.plate) === plate), 'Bu plaka başka bir araç kaydında kullanılıyor.');
  ensure(input.brand.trim() && input.model.trim(), 'Marka ve model zorunlu.');
  ensure(Number.isInteger(input.year) && input.year >= 1950 && input.year <= new Date().getFullYear() + 1, 'Geçerli bir model yılı girin.');
  ensure(Number.isInteger(input.km) && input.km >= 0 && input.km < 3_000_000, 'Kilometre 0 veya pozitif tam sayı olmalı.');
  ensure(!input.vin || /^[A-HJ-NPR-Z0-9]{17}$/.test(input.vin.toUpperCase()), 'Şasi numarası 17 karakter olmalı (I, O, Q kullanılmaz).');
  return plate;
}
export function addVehicle(state: State, actor: Actor, input: VehicleInput, clock = new Date()): State {
  need(actor, 'vehicle.write');
  const plate = validateVehicle(state, input);
  return { ...state, vehicles: [...state.vehicles, { ...input, plate, vin: input.vin.toUpperCase(), brand: input.brand.trim(), model: input.model.trim(), id: uid(), createdAt: nowIso(clock) }] };
}
export function updateVehicle(state: State, actor: Actor, id: string, input: VehicleInput): State {
  need(actor, 'vehicle.write');
  const current = state.vehicles.find(v => v.id === id); ensure(current, 'Araç bulunamadı.');
  const plate = validateVehicle(state, input, id);
  ensure(input.km >= current.km || actor.role === 'admin', 'Kilometre geriye alınamaz. Düzeltme için yöneticiye başvurun.');
  return { ...state, vehicles: state.vehicles.map(v => v.id === id ? { ...v, ...input, plate, vin: input.vin.toUpperCase() } : v) };
}

/* ───────────── Randevu ───────────── */

export function validateSlot(settings: Settings, a: Pick<Appointment, 'date' | 'time' | 'duration' | 'resourceId'>, clock = new Date()) {
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(a.date) && !Number.isNaN(new Date(a.date + 'T00:00:00Z').valueOf()) && new Date(a.date + 'T00:00:00Z').toISOString().slice(0, 10) === a.date;
  ensure(valid, 'Geçerli bir tarih seçin.');
  ensure(settings.resources.some(r => r.id === a.resourceId && r.active), 'Geçerli bir servis alanı seçin.');
  ensure(Number.isInteger(a.duration) && a.duration >= 15 && a.duration <= 480, 'Süre 15–480 dakika olmalı.');
  ensure(settings.workDays.includes(weekday(a.date)), 'Seçilen gün servis çalışma günü değil.');
  const start = minutes(a.time), end = start + a.duration;
  ensure(start >= minutes(settings.workStart) && end <= minutes(settings.workEnd), `Randevu ${settings.workStart}–${settings.workEnd} çalışma saatleri içinde olmalı.`);
  ensure(!(start < minutes(settings.breakEnd) && end > minutes(settings.breakStart)), `${settings.breakStart}–${settings.breakEnd} öğle arasıyla çakışıyor; başka bir saat seçin.`);
  ensure(new Date(a.date + 'T' + a.time + ':00+03:00').getTime() > clock.getTime(), 'Geçmiş bir saate randevu verilemez.');
}
const blocking: Appointment['status'][] = ['Onaylı', 'Geldi', 'İş emri açıldı'];
export function findClash(state: State, a: Pick<Appointment, 'id' | 'date' | 'time' | 'duration' | 'resourceId'>) {
  const s = minutes(a.time), e = s + a.duration;
  return state.appointments.find(b => b.id !== a.id && b.date === a.date && b.resourceId === a.resourceId && blocking.includes(b.status) && s < minutes(b.time) + b.duration && minutes(b.time) < e);
}

export type AppointmentInput = Pick<Appointment, 'customerId' | 'vehicleId' | 'serviceId' | 'date' | 'time' | 'duration' | 'resourceId' | 'note' | 'earlierReason' | 'source'>;
export function requestAppointment(state: State, actor: Actor, input: AppointmentInput, clock = new Date()): State {
  if (actor.role === 'customer') {
    ensure(input.customerId === actor.customerId, 'Yalnız kendi araçlarınız için randevu talep edebilirsiniz.');
    input = { ...input, source: 'Portal' };
  } else need(actor, 'appointment.manage');
  ensure(state.vehicles.some(v => v.id === input.vehicleId && v.customerId === input.customerId), 'Seçilen araç bu müşteriye bağlı değil.');
  ensure(state.settings.services.some(s => s.id === input.serviceId), 'Geçerli bir hizmet seçin.');
  ensure(input.note.length <= 500, 'Açıklama en fazla 500 karakter olabilir.');
  const earlierReason = input.earlierReason?.trim();
  ensure(input.earlierReason == null || (earlierReason && earlierReason.length >= 5 && earlierReason.length <= 300), 'Erken randevu gerekçesi 5–300 karakter olmalı.');
  validateSlot(state.settings, input, clock);
  ensure(!dayLoad(state,input.date).full, 'Bu gün için randevu kapasitesi doldu; başka bir gün seçin.');
  ensure(resourceFree(state,input.date,input.time,input.duration,input.resourceId), 'Bu saatte boş servis alanı yok.');
  ensure(!state.appointments.some(a => a.vehicleId === input.vehicleId && a.date === input.date && ['Bekliyor', 'Onaylı'].includes(a.status)), 'Bu araç için aynı gün açık bir randevu zaten var.');
  const seq = state.seq.appointment + 1;
  const a: Appointment = { ...input, earlierReason: earlierReason || undefined, id: uid(), no: 'R-' + pad(seq, 5), status: 'Bekliyor', createdAt: nowIso(clock), createdBy: actor.name };
  return { ...state, seq: { ...state.seq, appointment: seq }, appointments: [...state.appointments, a] };
}
export function confirmAppointment(state: State, actor: Actor, id: string, clock = new Date()): State {
  need(actor, 'appointment.manage');
  const a = state.appointments.find(a => a.id === id); ensure(a, 'Randevu bulunamadı.');
  if (a.status === 'Onaylı') return state;
  ensure(a.status === 'Bekliyor', 'Yalnız bekleyen talepler onaylanabilir.');
  validateSlot(state.settings, a, clock);
  const clash = findClash(state, a);
  ensure(!clash, `Bu servis alanında ${clash?.time} saatindeki ${clash?.no} ile çakışma var. Saati veya alanı değiştirin.`);
  return { ...state, appointments: state.appointments.map(b => b.id === id ? { ...b, status: 'Onaylı' } : b) };
}
export function rescheduleAppointment(state: State, actor: Actor, id: string, change: Pick<Appointment, 'date' | 'time' | 'resourceId' | 'duration'>, clock = new Date()): State {
  need(actor, 'appointment.manage');
  const a = state.appointments.find(a => a.id === id); ensure(a, 'Randevu bulunamadı.');
  ensure(['Bekliyor', 'Onaylı'].includes(a.status), 'Yalnız açık randevular değiştirilebilir.');
  const next = { ...a, ...change };
  validateSlot(state.settings, next, clock);
  const available = { ...state, appointments: state.appointments.filter(x=>x.id!==id) };
  ensure(!dayLoad(available,next.date).full, 'Bu gün için randevu kapasitesi doldu; başka bir gün seçin.');
  ensure(resourceFree(available,next.date,next.time,next.duration,next.resourceId), 'Bu saatte boş servis alanı yok.');
  if (a.status === 'Onaylı') { const clash = findClash(state, next); ensure(!clash, `Seçilen saatte ${clash?.no} ile çakışma var.`) }
  return { ...state, appointments: state.appointments.map(b => b.id === id ? next : b) };
}
export function setAppointmentStatus(state: State, actor: Actor, id: string, status: 'Geldi' | 'Gelmedi' | 'İptal', clock = new Date()): State {
  const a = state.appointments.find(a => a.id === id); ensure(a, 'Randevu bulunamadı.');
  if (actor.role === 'customer') {
    ensure(status === 'İptal' && a.customerId === actor.customerId, 'Bu randevu üzerinde işlem yapamazsınız.');
    ensure(new Date(a.date + 'T' + a.time + ':00+03:00').getTime() - clock.getTime() > 2 * 3600_000, 'Randevuya 2 saatten az kaldığı için iptal servis danışmanı üzerinden yapılabilir.');
  } else need(actor, 'appointment.manage');
  ensure(status === 'İptal' ? ['Bekliyor', 'Onaylı'].includes(a.status) : a.status === 'Onaylı', 'Bu durum değişikliğine izin verilmiyor.');
  return { ...state, appointments: state.appointments.map(b => b.id === id ? { ...b, status } : b) };
}

/* ───────────── Araç kabul ve iş emri ───────────── */

export interface IntakeInput {
  appointmentId?: string; customerId: string; vehicleId: string; serviceId: string; technicianId: string;
  km: number; fuel: number; complaint: string; damages: Damage[]; belongings: string; customerAck: boolean; promisedAt: string; priority?: JobPriority; priorityReason?: string;
}
export function openJob(state: State, actor: Actor, input: IntakeInput, clock = new Date()): State {
  need(actor, 'job.create');
  if (input.appointmentId) {
    const existing = state.jobs.find(j => j.appointmentId === input.appointmentId);
    if (existing) return state; // aynı randevudan ikinci iş emri açılmaz
    const a = state.appointments.find(a => a.id === input.appointmentId); ensure(a, 'Randevu bulunamadı.');
    ensure(a.status === 'Geldi' || a.status === 'Onaylı', 'Araç kabulü yalnız onaylı veya gelmiş randevu için yapılabilir.');
    ensure(a.vehicleId === input.vehicleId && a.customerId === input.customerId, 'Randevu ile kabul edilen araç eşleşmiyor.');
  }
  const vehicle = state.vehicles.find(v => v.id === input.vehicleId && v.customerId === input.customerId);
  ensure(vehicle, 'Araç bu müşteriye bağlı değil.');
  ensure(!state.jobs.some(j => j.vehicleId === vehicle.id && !['Teslim edildi', 'İptal'].includes(j.status)), 'Bu aracın kapanmamış bir iş emri var.');
  ensure(state.users.some(u => u.id === input.technicianId && u.role === 'technician' && u.active), 'Teknisyen seçin.');
  ensure(state.settings.services.some(s => s.id === input.serviceId), 'Hizmet türü seçin.');
  ensure(Number.isInteger(input.km) && input.km >= vehicle.km, `Kabul kilometresi araçtaki son kayıttan (${vehicle.km.toLocaleString('tr-TR')} km) düşük olamaz.`);
  ensure(Number.isInteger(input.fuel) && input.fuel >= 0 && input.fuel <= 8, 'Yakıt seviyesi seçin.');
  ensure(input.complaint.trim().length >= 5, 'Müşteri şikâyeti / talebi en az 5 karakter olmalı.');
  ensure(input.customerAck, 'Kabul formunun müşteriyle birlikte kontrol edildiği onaylanmalı.');
  ensure(!Number.isNaN(new Date(input.promisedAt).valueOf()) && new Date(input.promisedAt).getTime() > clock.getTime(), 'Tahmini teslim zamanı ileri bir tarih olmalı.');
  ensure(new Date(input.promisedAt).getTime() - clock.getTime() <= 60 * 86400000, 'Tahmini teslim en fazla 60 gün sonrası olabilir.');
  ensure(input.priority === undefined || input.priority === 'Normal' || input.priority === 'Acil', 'Öncelik geçersiz.');
  const priorityReason = input.priorityReason?.trim() ?? '';
  if (input.priority === 'Acil') ensure(priorityReason.length >= 5 && priorityReason.length <= 300, 'Atölye önceliği için 5–300 karakterlik bir gerekçe yazın.');
  const seq = state.seq.job + 1, at = nowIso(clock);
  const intakeNote = input.appointmentId ? 'Randevudan kabul' : 'Randevusuz kabul';
  const job: Job = {
    id: uid(), no: `İE-${today(clock).slice(0, 4)}-${pad(seq)}`, appointmentId: input.appointmentId, customerId: input.customerId,
    vehicleId: input.vehicleId, serviceId: input.serviceId, advisorId: actor.userId, technicianId: input.technicianId, status: 'Kabul edildi',
    intake: { km: input.km, fuel: input.fuel, complaint: input.complaint.trim(), damages: input.damages, belongings: input.belongings.trim(), customerAck: true, at, by: actor.name },
    inspections: [], estimates: [], payments: [], history: [{ status: 'Kabul edildi', at, by: actor.name, note: input.priority === 'Acil' ? `Öncelik: Acil · ${priorityReason} · ${intakeNote}` : intakeNote }],
    promisedAt: new Date(input.promisedAt).toISOString(), createdAt: at, priority: input.priority ?? 'Normal',
  };
  return {
    ...state, seq: { ...state.seq, job: seq }, jobs: [...state.jobs, job],
    vehicles: state.vehicles.map(v => v.id === vehicle.id ? { ...v, km: input.km } : v),
    appointments: input.appointmentId ? state.appointments.map(a => a.id === input.appointmentId ? { ...a, status: 'İş emri açıldı' } : a) : state.appointments,
  };
}

/** Elle seçilebilen geçişler. Onay bekliyor'a geçiş yalnız teklif gönderimiyle, İşlemde'ye geçiş onaylı teklifle olur. */
export const transitions: Record<JobStatus, JobStatus[]> = {
  'Kabul edildi': ['İnceleniyor', 'İptal'],
  'İnceleniyor': ['İptal'],
  'Onay bekliyor': ['İşlemde', 'Teslime hazır', 'İptal'],
  'İşlemde': ['Parça bekliyor', 'Son kontrol'],
  'Parça bekliyor': ['İşlemde'],
  'Son kontrol': ['İşlemde', 'Teslime hazır'],
  'Teslime hazır': [],
  'Teslim edildi': [],
  'İptal': [],
};
const technicianMoves: JobStatus[] = ['İnceleniyor', 'İşlemde', 'Parça bekliyor', 'Son kontrol', 'Teslime hazır'];

export function latestEstimate(job: Job) { return job.estimates.at(-1) }
export function approvedEstimate(job: Job) { return [...job.estimates].reverse().find(e => e.status === 'Onaylandı') }

export function allowedMoves(job: Job, actor: Actor): JobStatus[] {
  if (!can(actor, 'job.status') || !assigned(actor, job)) return [];
  const latest = latestEstimate(job);
  return transitions[job.status].filter(s => {
    if (actor.role === 'technician' && !technicianMoves.includes(s)) return false;
    if (s === 'İptal') return job.payments.length === 0 && actor.role !== 'technician';
    if (s === 'Son kontrol' && !approvedEstimate(job)) return false;
    // Ek iş teklifi reddedilirse daha önce onaylanan kapsamla işe devam edilir; hiç onay yoksa araç işlem yapılmadan teslime hazırlanır.
    if (job.status === 'Onay bekliyor' && s === 'İşlemde') return latest?.status === 'Onaylandı' || (latest?.status === 'Reddedildi' && !!approvedEstimate(job));
    if (job.status === 'Onay bekliyor' && s === 'Teslime hazır') return latest?.status === 'Reddedildi' && !approvedEstimate(job);
    return true;
  });
}
export function moveJob(state: State, actor: Actor, jobId: string, status: JobStatus, note = '', clock = new Date()): State {
  need(actor, 'job.status');
  const job = findJob(state, jobId);
  ensure(assigned(actor, job), 'Yalnız size atanan iş emirlerini güncelleyebilirsiniz.');
  ensure(allowedMoves(job, actor).includes(status), `"${job.status}" aşamasından "${status}" aşamasına geçilemez.`);
  if (status === 'İptal') ensure(note.trim().length >= 5, 'İptal gerekçesi yazın.');
  if (status === 'Son kontrol') ensure(approvedEstimate(job), 'Onaylı teklif olmadan son kontrole geçilemez.');
  return patchJob(state, jobId, j => ({ ...j, status, history: [...j.history, { status, at: nowIso(clock), by: actor.name, note: note.trim() }] }));
}
export function reassignJob(state: State, actor: Actor, jobId: string, technicianId: string): State {
  need(actor, 'job.create');
  const job = findJob(state, jobId);
  ensure(!['Teslim edildi', 'İptal'].includes(job.status), 'Kapanmış iş emri değiştirilemez.');
  ensure(state.users.some(u => u.id === technicianId && u.role === 'technician' && u.active), 'Teknisyen seçin.');
  return patchJob(state, jobId, j => ({ ...j, technicianId }));
}

/** Tahmini teslim zamanını ve önceliği günceller. Teslimi ileri almak müşteriye söylenecek bir gerekçe ister. */
export interface DeliveryInput { promisedAt: string; priority: JobPriority; reason: string }
export function updateDelivery(state: State, actor: Actor, jobId: string, input: DeliveryInput, clock = new Date()): State {
  need(actor, 'job.create');
  const job = findJob(state, jobId);
  ensure(!['Teslim edildi', 'İptal'].includes(job.status), 'Kapanmış iş emrinin teslim planı değiştirilemez.');
  ensure(input.priority === 'Normal' || input.priority === 'Acil', 'Öncelik geçersiz.');
  const next = new Date(input.promisedAt);
  ensure(!Number.isNaN(next.valueOf()), 'Geçerli bir tahmini teslim zamanı seçin.');
  const prev = new Date(job.promisedAt), moved = next.getTime() !== prev.getTime(), prioChanged = (job.priority ?? 'Normal') !== input.priority;
  ensure(moved || prioChanged, 'Değişiklik yok.');
  if (prioChanged) ensure(input.reason.trim().length >= 5 && input.reason.trim().length <= 300, 'Atölye önceliği değişikliği için 5–300 karakterlik bir gerekçe yazın.');
  if (moved) {
    ensure(next.getTime() > clock.getTime(), 'Yeni tahmini teslim ileri bir zaman olmalı.');
    ensure(next.getTime() - clock.getTime() <= 60 * 86400000, 'Tahmini teslim en fazla 60 gün sonrası olabilir.');
    if (next > prev) ensure(input.reason.trim().length >= 5, 'Teslim ileri alınıyorsa müşteriye iletilecek gerekçeyi yazın (en az 5 karakter).');
  }
  const when = (d: Date) => d.toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const parts = [moved ? `Tahmini teslim ${when(prev)} → ${when(next)}` : '', prioChanged ? `Öncelik: ${input.priority}` : '', input.reason.trim().slice(0, 300)].filter(Boolean);
  return patchJob(state, jobId, j => ({ ...j, promisedAt: next.toISOString(), priority: input.priority,
    history: [...j.history, { status: j.status, at: nowIso(clock), by: actor.name, note: parts.join(' · ') }] }));
}

/* ───────────── Kontrol bulguları ───────────── */

export interface InspectionInput { item: string; result: InspectionResult; note: string; actionNote?: string; customerVisible: boolean; source?: Inspection['source'] }
export function addInspection(state: State, actor: Actor, jobId: string, input: InspectionInput, clock = new Date()): State {
  need(actor, 'inspection.write');
  const job = findJob(state, jobId);
  ensure(assigned(actor, job), 'Yalnız size atanan iş emrine bulgu ekleyebilirsiniz.');
  ensure(!['Teslim edildi', 'İptal'].includes(job.status), 'Kapanmış iş emrine bulgu eklenemez.');
  ensure(input.item.trim().length >= 3, 'Kontrol maddesi en az 3 karakter olmalı.');
  ensure(input.note.length <= 600, 'Açıklama en fazla 600 karakter olabilir.');
  const pending = input.source === 'Ön değerlendirme';
  const actionNote = pending ? '' : input.actionNote?.trim();
  ensure(!actionNote || actionNote.length <= 300, 'İşlem açıklaması en fazla 300 karakter olabilir.');
  if (pending) {
    const key = input.item.trim().toLocaleLowerCase('tr-TR');
    ensure(!job.inspections.some(i => i.item.toLocaleLowerCase('tr-TR') === key), 'Bu kontrol maddesi zaten listede.');
  }
  const inspection: Inspection = { id: uid(), item: input.item.trim(), result: input.result, note: input.note.trim(), ...(actionNote ? { actionNote } : {}), customerVisible: !pending && input.customerVisible, source: input.source ?? 'Teknisyen', by: actor.name, ...stamp(clock) };
  return patchJob(state, jobId, j => ({
    ...j, inspections: [...j.inspections, inspection],
    ...(j.status === 'Kabul edildi' ? { status: 'İnceleniyor' as JobStatus, history: [...j.history, { status: 'İnceleniyor' as JobStatus, at: inspection.at, by: actor.name, note: pending ? 'Kontrol listesi oluşturuldu' : 'İlk bulgu kaydedildi' }] } : {}),
  }));
}
export function completeInspection(state: State, actor: Actor, jobId: string, inspectionId: string, result: InspectionResult, note: string, action: string, clock = new Date()): State {
  need(actor, 'inspection.write');
  const job = findJob(state, jobId);
  ensure(assigned(actor, job), 'Yalnız size atanan iş emirlerini güncelleyebilirsiniz.');
  ensure(!['Teslim edildi', 'İptal'].includes(job.status), 'Kapanmış iş emrinde kontrol sonucu kaydedilemez.');
  const inspection = job.inspections.find(i => i.id === inspectionId);
  ensure(inspection && inspectionPending(inspection), 'Bu kontrol için bekleyen sonuç bulunamadı.');
  ensure(inspectionResults.includes(result), 'Geçerli bir kontrol sonucu seçin.');
  const text = note.trim();
  ensure(text.length >= 3 && text.length <= 600, 'Ölçüm veya gözlem 3–600 karakter olmalı.');
  const actionNote = action.trim();
  ensure(actionNote.length <= 300, 'İşlem açıklaması en fazla 300 karakter olabilir.');
  const recorded: Inspection = { ...inspection, result, note: text, actionNote: actionNote || undefined, source: 'Teknisyen', customerVisible: true, by: actor.name, ...stamp(clock) };
  return patchJob(state, jobId, j => ({ ...j, inspections: j.inspections.map(i => i.id === inspectionId ? recorded : i) }));
}

export function updateInspectionResult(state: State, actor: Actor, jobId: string, inspectionId: string, result: InspectionResult, note: string, action: string, clock = new Date()): State {
  need(actor, 'inspection.write');
  const job = findJob(state, jobId);
  ensure(assigned(actor, job), 'Yalnız size atanan iş emirlerini güncelleyebilirsiniz.');
  ensure(!['Teslim edildi', 'İptal'].includes(job.status), 'Kapanmış iş emrinde kontrol sonucu değiştirilemez.');
  const inspection = job.inspections.find(i => i.id === inspectionId);
  ensure(inspection, 'Kontrol maddesi bulunamadı.');
  if (inspectionPending(inspection)) return completeInspection(state, actor, jobId, inspectionId, result, note, action, clock);
  ensure(inspectionResults.includes(result), 'Geçerli bir kontrol sonucu seçin.');
  ensure(note.trim().length >= 3 && note.trim().length <= 600, 'Ölçüm veya gözlem 3–600 karakter olmalı.');
  ensure(action.trim().length <= 300, 'İşlem açıklaması en fazla 300 karakter olabilir.');
  return patchJob(state, jobId, j => ({ ...j,
    inspections: j.inspections.map(i => i.id === inspectionId ? { ...i, result, note: note.trim(), actionNote: action.trim() || undefined, customerVisible: true, by: actor.name, ...stamp(clock) } : i),
    history: [...j.history, {status:j.status, at:nowIso(clock), by:actor.name, note:`Kontrol sonucu düzeltildi: ${inspection.item}; ${inspection.result} → ${result}. Önceki gözlem: ${inspection.note}. Yeni gözlem: ${note.trim()}`}],
  }));
}

export function recordInspectionRepair(state: State, actor: Actor, jobId: string, inspectionId: string, step: InspectionRepairStep, note: string, clock = new Date()): State {
  need(actor, 'inspection.write');
  const job = findJob(state, jobId);
  ensure(assigned(actor, job), 'Yalnız size atanan iş emirlerini güncelleyebilirsiniz.');
  ensure(!['Teslim edildi', 'İptal'].includes(job.status), 'Kapanmış iş emrinde onarım kaydedilemez.');
  const inspection = job.inspections.find(i => i.id === inspectionId);
  if (!inspection) throw new RuleError('Bulgu bulunamadı.');
  ensure(!inspectionPending(inspection), 'Önce teknisyenin kontrol sonucunu kaydedin.');
  ensure(step === 'verify' || inspectionIssue(inspection), 'Onarım yalnız sorun bulunan bulgulara kaydedilebilir.');
  const text = note.trim();
  ensure(text.length >= 3 && text.length <= 300, 'Açıklama 3–300 karakter olmalı.');
  const event = { note: text, by: actor.name, ...stamp(clock) };
  const current = inspection.repair;
  let repair: NonNullable<Inspection['repair']>;
  if (step === 'repair') {
    ensure(!current, 'Bu bulgunun onarımı zaten kaydedilmiş.');
    repair = event;
  } else {
    if (!current) throw new RuleError('Son kontrol için önce onarımı kaydedin.');
    ensure(!current.verification, 'Bu onarım son kontrolde zaten doğrulanmış.');
    repair = { ...current, verification: event };
  }
  return patchJob(state, jobId, j => ({ ...j, inspections: j.inspections.map(i => i.id === inspectionId ? { ...i, repair } : i) }));
}
export function toggleInspectionVisibility(state: State, actor: Actor, jobId: string, inspectionId: string): State {
  need(actor, 'estimate.write');
  const inspection = findJob(state, jobId).inspections.find(i => i.id === inspectionId);
  ensure(inspection && !inspectionPending(inspection), 'Yalnız kaydedilmiş kontrol sonuçları paylaşılabilir.');
  return patchJob(state, jobId, j => ({ ...j, inspections: j.inspections.map(i => i.id === inspectionId ? { ...i, customerVisible: !i.customerVisible } : i) }));
}

export function recordInspectionRepairWithParts(state: State, actor: Actor, jobId: string, inspectionId: string, note: string, parts: RepairPartInput[], clock = new Date()): State {
  let next = recordInspectionRepair(state, actor, jobId, inspectionId, 'repair', note, clock);
  if (!parts.length) return next;
  ensure(parts.length <= 20, 'Bir onarıma en fazla 20 farklı stok kalemi ekleyin.');
  ensure(new Set(parts.map(part => part.itemId)).size === parts.length, 'Her stok kalemini bir kez seçin.');
  const inspection = findJob(next, jobId).inspections.find(i => i.id === inspectionId)!;
  const used = parts.map(part => {
    const item = activeStockItem(next, part.itemId);
    next = applyStockMovement(next, actor, {
      ...part, kind: 'Çıkış', jobId, reason: `Onarım: ${inspection.item}`,
    }, clock);
    return { ...part, code: item.code, name: item.name, unit: item.unit };
  });
  return patchJob(next, jobId, job => ({ ...job, inspections: job.inspections.map(i =>
    i.id === inspectionId ? { ...i, repair: { ...inspection.repair!, parts: used } } : i) }));
}

/* ───────────── Teklif ───────────── */

export function lineTotals(line: Pick<EstimateLine, 'qty' | 'unitPrice' | 'discountPct'>) {
  const gross = Math.round(line.qty * line.unitPrice / 100);
  const discount = Math.round(gross * line.discountPct / 100);
  return { gross, discount, net: gross - discount };
}
export function estimateTotals(estimate: Pick<Estimate, 'lines' | 'vatRate'>) {
  let gross = 0, discount = 0, parts = 0, labor = 0;
  for (const line of estimate.lines) {
    const t = lineTotals(line); gross += t.gross; discount += t.discount;
    if (line.kind === 'Parça') parts += t.net; else labor += t.net;
  }
  const subtotal = gross - discount;
  const vat = Math.round(subtotal * estimate.vatRate / 100);
  return { gross, discount, subtotal, vat, total: subtotal + vat, parts, labor };
}
export function amountDue(job: Job) { const e = approvedEstimate(job); return e ? estimateTotals(e).total : 0 }
export function amountPaid(job: Job) { return job.payments.reduce((s, p) => s + p.amount, 0) }
export function balance(job: Job) { return amountDue(job) - amountPaid(job) }

/** Onay bir alacaktır; tahsilata eklenmez. Eski ödemeler müşteri ödemesidir. */
export function insuranceBalances(job: Job) {
  const total = amountDue(job);
  const insuranceShare = job.insurance?.status === 'Onaylandı' ? job.insurance.approvedAmount : 0;
  const insurancePaid = job.payments.filter(p => p.payer === 'Sigorta').reduce((n, p) => n + p.amount, 0);
  const customerPaid = amountPaid(job) - insurancePaid;
  const customerShare = total - insuranceShare;
  return { insuranceShare, insurancePaid, customerShare, customerPaid,
    insuranceRemaining: Math.max(0, insuranceShare - insurancePaid), customerRemaining: Math.max(0, customerShare - customerPaid),
    needsReview: job.insurance?.status === 'Onaylandı' && job.insurance.approvedEstimateId !== approvedEstimate(job)?.id };
}

export function saveInsuranceClaim(state: State, actor: Actor, jobId: string, input: InsuranceInput, clock = new Date()): State {
  need(actor, 'payment.write');
  const job = findJob(state, jobId);
  ensure(job.status !== 'İptal', 'İptal edilen iş emrinin sigorta dosyası değiştirilemez.');
  ensure(insuranceKinds.includes(input.kind) && insuranceStatuses.includes(input.status), 'Geçerli dosya türü ve durumu seçin.');
  ensure(input.insurer.trim().length >= 2 && input.insurer.length <= 100, 'Sigorta şirketi 2–100 karakter olmalı.');
  for (const value of [input.policyNo, input.claimNo, input.expert, input.approvalReference]) ensure(typeof value === 'string' && value.length <= 100, 'Dosya alanları en fazla 100 karakter olabilir.');
  ensure(!input.incidentDate || (validWarrantyDate(input.incidentDate) && input.incidentDate <= today(clock)), 'Hasar tarihi geçerli olmalı ve gelecekte olamaz.');
  ensure(input.note.length <= 600, 'Dosya açıklaması en fazla 600 karakter olabilir.');
  ensure(Array.isArray(input.documents) && new Set(input.documents).size === input.documents.length && input.documents.every(document => (insuranceDocuments as readonly string[]).includes(document)), 'Evrak listesini kontrol edin.');
  ensure(Number.isSafeInteger(input.approvedAmount) && input.approvedAmount >= 0 && input.approvedAmount <= 2_147_483_647, 'Sigorta tutarı geçerli bir kuruş tutarı olmalı.');
  const approved = input.status === 'Onaylandı';
  const sums = insuranceBalances(job);
  if (approved) {
    ensure(approvedEstimate(job), 'Sigorta tutarını kesinleştirmeden önce servis teklifi onaylanmalı.');
    ensure(input.claimNo.trim() && input.approvalReference.trim(), 'Onaylı dosyada hasar dosya numarası ve şirket onay referansı zorunlu.');
    ensure(input.approvedAmount > 0, 'Onaylı sigorta tutarı 0’dan büyük olmalı.');
    ensure(input.approvedAmount <= amountDue(job) - sums.customerPaid, 'Sigorta payı, onaylı iş tutarından müşteri tahsilatı düşüldükten sonra kalan tutarı aşamaz.');
  } else ensure(input.approvedAmount === 0, 'Kesinleşmemiş veya reddedilmiş dosyada onaylı sigorta tutarı 0 olmalı.');
  ensure(input.approvedAmount >= sums.insurancePaid, 'Sigorta payı, alınan sigorta tahsilatının altına indirilemez.');
  if (sums.insurancePaid && job.insurance) {
    for (const key of ['kind', 'insurer', 'policyNo', 'claimNo'] as const) ensure(input[key].trim() === job.insurance[key], 'Tahsilat alınan sigorta dosyasının şirketi ve kimliği değiştirilemez.');
  }
  if (['Reddedildi', 'İptal edildi'].includes(input.status)) ensure(input.note.trim().length >= 5, 'Ret veya iptal gerekçesi yazın.');
  return patchJob(state, jobId, j => ({ ...j, insurance: {
    ...input, insurer: input.insurer.trim(), policyNo: input.policyNo.trim(), claimNo: input.claimNo.trim(), expert: input.expert.trim(),
    approvalReference: input.approvalReference.trim(), note: input.note.trim(), documents: [...input.documents],
    ...(approved ? { approvedEstimateId: approvedEstimate(job)!.id } : {}), updatedAt: nowIso(clock), updatedBy: actor.name,
  } }));
}

function editableEstimate(job: Job) {
  const e = latestEstimate(job);
  ensure(e && e.status === 'Taslak', 'Düzenlenebilir taslak teklif yok. Önce yeni sürüm oluşturun.');
  return e;
}
export function createEstimateDraft(state: State, actor: Actor, jobId: string, clock = new Date()): State {
  need(actor, 'estimate.write');
  const job = findJob(state, jobId);
  ensure(!['Teslime hazır', 'Teslim edildi', 'İptal'].includes(job.status), 'Bu aşamada teklif oluşturulamaz.');
  const latest = latestEstimate(job);
  ensure(!latest || latest.status !== 'Taslak', 'Zaten düzenlenen bir taslak var.');
  const draft: Estimate = {
    id: uid(), version: (latest?.version ?? 0) + 1, status: 'Taslak', vatRate: state.settings.vatRate,
    lines: latest ? latest.lines.map(l => ({ ...l, id: uid() })) : defaultLines(state, job.serviceId),
    note: latest?.note ?? '', createdAt: nowIso(clock), createdBy: actor.name,
  };
  return patchJob(state, jobId, j => ({ ...j, estimates: [...j.estimates, draft] }));
}
function defaultLines(state: State, serviceId: string): EstimateLine[] {
  const service = state.settings.services.find(s => s.id === serviceId);
  return (service?.catalogIds ?? []).map(id => state.catalog.find(c => c.id === id)).filter((c): c is CatalogItem => !!c && c.active)
    .map(c => ({ id: uid(), kind: c.kind, code: c.code, name: c.name, unit: c.unit, qty: 100, unitPrice: c.unitPrice, discountPct: 0 }));
}
export type LineInput = Omit<EstimateLine, 'id'>;
function validateLine(line: LineInput) {
  ensure(line.name.trim().length >= 2, 'Kalem açıklaması zorunlu.');
  ensure(Number.isInteger(line.qty) && line.qty > 0 && line.qty <= 100000, 'Miktar 0’dan büyük olmalı.');
  ensure(Number.isInteger(line.unitPrice) && line.unitPrice >= 0 && line.unitPrice <= 100_000_000, 'Birim fiyat geçersiz.');
  ensure(Number.isInteger(line.discountPct) && line.discountPct >= 0 && line.discountPct <= 100, 'İndirim 0–100 arasında tam sayı olmalı.');
}
export function upsertLine(state: State, actor: Actor, jobId: string, line: LineInput, lineId?: string): State {
  need(actor, 'estimate.write');
  const draft = editableEstimate(findJob(state, jobId)); validateLine(line);
  const lines = lineId ? draft.lines.map(l => l.id === lineId ? { ...line, id: lineId } : l) : [...draft.lines, { ...line, id: uid() }];
  return patchJob(state, jobId, j => ({ ...j, estimates: j.estimates.map(e => e.id === draft.id ? { ...e, lines } : e) }));
}
export function removeLine(state: State, actor: Actor, jobId: string, lineId: string): State {
  need(actor, 'estimate.write');
  const draft = editableEstimate(findJob(state, jobId));
  return patchJob(state, jobId, j => ({ ...j, estimates: j.estimates.map(e => e.id === draft.id ? { ...e, lines: e.lines.filter(l => l.id !== lineId) } : e) }));
}
export function setEstimateNote(state: State, actor: Actor, jobId: string, note: string): State {
  need(actor, 'estimate.write');
  const draft = editableEstimate(findJob(state, jobId));
  ensure(note.length <= 800, 'Not en fazla 800 karakter olabilir.');
  return patchJob(state, jobId, j => ({ ...j, estimates: j.estimates.map(e => e.id === draft.id ? { ...e, note } : e) }));
}
export function sendEstimate(state: State, actor: Actor, jobId: string, clock = new Date()): State {
  need(actor, 'estimate.write');
  const job = findJob(state, jobId);
  ensure(job.status !== 'İptal' && job.status !== 'Teslim edildi', 'İptal edilmiş veya teslim edilmiş işte teklif gönderilemez.');
  const draft = editableEstimate(job);
  ensure(draft.lines.length > 0, 'En az bir teklif kalemi ekleyin.');
  ensure(job.status !== 'Kabul edildi' || job.inspections.length > 0, 'Teklif göndermeden önce en az bir kontrol bulgusu kaydedin.');
  const at = nowIso(clock);
  return patchJob(state, jobId, j => ({
    ...j,
    estimates: j.estimates.map(e => e.id === draft.id ? { ...e, status: 'Gönderildi', sentAt: at } : e.status === 'Gönderildi' ? { ...e, status: 'Geçersiz' } : e),
    status: 'Onay bekliyor',
    history: j.status === 'Onay bekliyor' ? j.history : [...j.history, { status: 'Onay bekliyor', at, by: actor.name, note: `Teklif v${draft.version} müşteri kararına açıldı` }],
  }));
}
export function decideEstimate(state: State, actor: Actor, jobId: string, estimateId: string, result: 'Onaylandı' | 'Reddedildi', channel: Channel, note: string, clock = new Date()): State {
  need(actor, 'estimate.decide');
  const job = findJob(state, jobId);
  ensure(ownsJob(actor, job), 'Bu teklif size ait değil.');
  ensure(assigned(actor, job), 'Yalnız size atanan iş emrinde müşterinin kararını kaydedebilirsiniz.');
  ensure(job.status !== 'İptal' && job.status !== 'Teslim edildi', 'İptal edilmiş veya teslim edilmiş işte teklif kararı verilemez.');
  const latest = latestEstimate(job);
  ensure(latest && latest.id === estimateId, 'Bu teklif sürümü artık geçerli değil. Güncel sürümü inceleyin.');
  ensure(latest.status === 'Gönderildi', 'Bu teklif için karar zaten kaydedilmiş veya teklif henüz gönderilmemiş.');
  if (actor.role === 'customer') channel = 'Portal';
  else {
    ensure(channel !== 'Portal', 'Personel müşteri kararını Telefon veya Sözlü / yüz yüze kanalıyla kaydetmeli.');
    ensure(note.trim().length >= 5, 'Telefon / sözlü müşteri kararında görüşme açıklaması (en az 5 karakter) zorunlu.');
  }
  const at = nowIso(clock);
  if (result === 'Onaylandı') {
    const total = estimateTotals(latest).total;
    ensure(total >= amountPaid(job), 'Yeni teklif toplamı alınan tahsilatın altına inemez.');
    if (job.insurance?.status === 'Onaylandı') ensure(total >= job.insurance.approvedAmount + insuranceBalances(job).customerPaid, 'Yeni teklif, sigorta payı ve müşteri tahsilatını karşılamıyor. Önce sigorta payını güncelleyin.');
  }
  return patchJob(state, jobId, j => ({
    ...j,
    estimates: j.estimates.map(e => e.id === estimateId ? { ...e, status: result, decision: { result, channel, note: note.trim(), by: actor.name, at } } : e),
    ...(result === 'Onaylandı' ? { status: 'İşlemde' as JobStatus, history: [...j.history, { status: 'İşlemde' as JobStatus, at, by: actor.name, note: `Teklif v${latest.version} onaylandı (${channel === 'Şube' ? 'Sözlü / yüz yüze' : channel})` }] } : {history:[...j.history,{status:j.status,at,by:actor.name,note:`Teklif v${latest.version} müşteri tarafından reddedildi (${channel === 'Şube' ? 'Sözlü / yüz yüze' : channel})`}]}),
  }));
}

/* ───────────── Tahsilat ve teslim ───────────── */

export function recordPayment(state: State, actor: Actor, jobId: string, input: { key: string; amount: number; method: PaymentMethod; payer?: PaymentPayer; note: string }, clock = new Date()): State {
  need(actor, 'payment.write');
  const job = findJob(state, jobId);
  if (job.payments.some(p => p.key === input.key)) return state; // aynı işlem anahtarı mükerrer kayıt oluşturmaz
  ensure(job.status !== 'İptal', 'İptal edilen iş emrine tahsilat girilemez.');
  ensure(approvedEstimate(job), 'Onaylı teklif olmadan tahsilat kaydedilemez.');
  ensure(Number.isInteger(input.amount) && input.amount > 0, 'Tahsilat tutarı 0’dan büyük olmalı.');
  ensure(input.amount <= balance(job), `Tutar kalan bakiyeyi (${(balance(job) / 100).toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ₺) aşamaz.`);
  const payer = input.payer ?? 'Müşteri';
  ensure(payer === 'Müşteri' || payer === 'Sigorta', 'Geçerli ödeme yapan seçin.');
  const sums = insuranceBalances(job);
  if (payer === 'Sigorta') {
    ensure(job.insurance?.status === 'Onaylandı' && !sums.needsReview, 'Sigorta tahsilatı için güncel teklife ait şirket onayı gerekli.');
    ensure(input.amount <= sums.insuranceRemaining, 'Tutar sigortadan kalan alacağı aşamaz.');
  } else ensure(input.amount <= sums.customerRemaining, 'Tutar müşteriden kalan alacağı aşamaz.');
  const payment: Payment = { id: uid(), key: input.key, amount: input.amount, method: input.method, ...(payer === 'Sigorta' ? { payer } : {}), note: input.note.trim(), by: actor.name, ...stamp(clock) };
  return patchJob(state, jobId, j => ({ ...j, payments: [...j.payments, payment] }));
}
export function deliverJob(state: State, actor: Actor, jobId: string, input: { note: string; nextServiceDate: string; nextServiceKm: number; allowBalance: boolean }, clock = new Date()): State {
  need(actor, 'delivery.write');
  const job = findJob(state, jobId);
  ensure(assigned(actor, job), 'Yalnız size atanan işlerde işlem yapabilirsiniz.');
  ensure(job.status === 'Teslime hazır', 'Yalnız teslime hazır araçlar teslim edilebilir.');
  const open = balance(job);
  if (open > 0) {
    ensure(input.allowBalance && actor.role === 'admin', 'Açık bakiye kapanmadan teslim yapılamaz. Bakiyeli teslim yalnız yönetici onayıyla yapılır.');
    ensure(input.note.trim().length >= 5, 'Bakiyeli teslimde açıklama zorunlu.');
  }
  const vehicle = state.vehicles.find(v => v.id === job.vehicleId); ensure(vehicle, 'Araç bulunamadı.');
  ensure(!input.nextServiceKm || input.nextServiceKm > job.intake.km, 'Sonraki bakım kilometresi kabul kilometresinden büyük olmalı.');
  const at = nowIso(clock);
  return {
    ...patchJob(state, jobId, j => ({ ...j, status: 'Teslim edildi', deliveredAt: at, deliveryNote: input.note.trim(), history: [...j.history, { status: 'Teslim edildi', at, by: actor.name, note: input.note.trim() }] })),
    vehicles: state.vehicles.map(v => v.id === vehicle.id ? { ...v, nextServiceDate: input.nextServiceDate || undefined, nextServiceKm: input.nextServiceKm || undefined } : v),
  };
}
export function suggestedNextService(state: State, job: Job, clock = new Date()) {
  return { date: addMonths(today(clock), state.settings.serviceIntervalMonths), km: Math.ceil((job.intake.km + state.settings.serviceIntervalKm) / 1000) * 1000 };
}

/* ───────────── Müşteri ilişkileri ───────────── */

export function addNote(state: State, actor: Actor, input: { customerId: string; category: NoteCategory; text: string; jobId?: string }, clock = new Date()): State {
  need(actor, 'note.write');
  ensure(state.customers.some(c => c.id === input.customerId), 'Müşteri bulunamadı.');
  ensure(input.text.trim().length >= 3 && input.text.length <= 1000, 'Not 3–1000 karakter olmalı.');
  ensure(!input.jobId || state.jobs.some(j => j.id === input.jobId && j.customerId === input.customerId), 'Seçilen ziyaret bu müşteriye ait değil.');
  const note: CustomerNote = { id: uid(), customerId: input.customerId, jobId: input.jobId || undefined, category: input.category, text: input.text.trim(), by: actor.name, revisions: [], ...stamp(clock) };
  return { ...state, notes: [...state.notes, note] };
}
export function editNote(state: State, actor: Actor, noteId: string, text: string, clock = new Date()): State {
  need(actor, 'note.write');
  const note = state.notes.find(n => n.id === noteId); ensure(note, 'Not bulunamadı.');
  ensure(text.trim().length >= 3 && text.length <= 1000, 'Not 3–1000 karakter olmalı.');
  if (text.trim() === note.text) return state;
  return { ...state, notes: state.notes.map(n => n.id === noteId ? { ...n, text: text.trim(), revisions: [...n.revisions, { text: n.text, at: nowIso(clock), by: actor.name }] } : n) };
}
export function evaluateVisit(state: State, actor: Actor, input: { jobId: string; punctuality: number; payment: number; communication: number; reason: string }, clock = new Date()): State {
  need(actor, 'evaluation.write');
  const job = findJob(state, input.jobId);
  for (const n of [input.punctuality, input.payment, input.communication]) ensure(Number.isInteger(n) && n >= 1 && n <= 5, 'Her ölçüt için 1–5 arası puan seçin.');
  ensure(input.reason.trim().length >= 5 && input.reason.trim().length <= 500, 'Değerlendirme gerekçesi 5–500 karakter olmalı.');
  const evaluation: Evaluation = { id: uid(), customerId: job.customerId, ...input, reason: input.reason.trim(), by: actor.name, ...stamp(clock) };
  return { ...state, evaluations: [...state.evaluations.filter(e => e.jobId !== input.jobId), evaluation] };
}
/** A customer-level evaluation uses an empty jobId; persistence stores it as NULL. */
export function evaluateCustomer(state: State, actor: Actor, input: { customerId: string; punctuality: number; payment: number; communication: number; reason: string }, clock = new Date()): State {
  need(actor, 'evaluation.write');
  ensure(state.customers.some(c => c.id === input.customerId), 'Müşteri bulunamadı.');
  for (const n of [input.punctuality, input.payment, input.communication]) ensure(Number.isInteger(n) && n >= 1 && n <= 5, 'Her ölçüt için 1–5 arası puan seçin.');
  ensure(input.reason.trim().length >= 5 && input.reason.trim().length <= 500, 'Değerlendirme gerekçesi 5–500 karakter olmalı.');
  const old = state.evaluations.find(e => e.customerId === input.customerId && !e.jobId);
  const evaluation: Evaluation = { ...input, id: old?.id ?? uid(), jobId: '', reason: input.reason.trim(), at: nowIso(clock), by: actor.name };
  return { ...state, evaluations: [...state.evaluations.filter(e => e.id !== old?.id), evaluation] };
}

/* ───────────── Stok ve teknisyen ödülleri ───────────── */
export function stockBalance(state: State, itemId: string) {
  const startingBalance = state.repairStock?.find(item => item.id === itemId)?.balance ?? 0;
  return (state.stockMovements ?? []).filter(m => m.itemId === itemId).reduce((sum, m) => sum + (m.kind === 'Giriş' ? m.quantity : -m.quantity), startingBalance);
}
export function lowStockItems(state: State) {
  return (state.stockItems ?? []).filter(i => i.active && stockBalance(state, i.id) <= i.minimum);
}
export function upsertStockItem(state: State, actor: Actor, input: Omit<StockItem, 'id'>, id?: string): State {
  need(actor, 'stock.write');
  ensure(input.code.trim().length > 0 && input.code.trim().length <= 50, 'Stok kodu 1–50 karakter olmalı.');
  ensure(input.name.trim().length >= 2 && input.name.trim().length <= 150, 'Stok adı 2–150 karakter olmalı.');
  ensure(input.unit.trim().length > 0 && input.unit.trim().length <= 30, 'Birim zorunlu (en fazla 30 karakter).');
  ensure(Number.isSafeInteger(input.minimum) && input.minimum >= 0 && input.minimum <= 100_000_000, 'Minimum stok geçerli bir miktar olmalı.');
  const items = state.stockItems ?? [];
  ensure(!id || items.some(i => i.id === id), 'Stok kartı bulunamadı.');
  ensure(!items.some(i => i.id !== id && i.code.toLocaleUpperCase('tr-TR') === input.code.trim().toLocaleUpperCase('tr-TR')), 'Stok kodu zaten kullanılıyor.');
  const current = items.find(i => i.id === id);
  ensure(!current || current.unit === input.unit.trim() || !(state.stockMovements ?? []).some(m => m.itemId === id), 'Hareket görmüş stok kartının birimi değiştirilemez.');
  const item: StockItem = { ...input, id: id ?? uid(), code: input.code.trim(), name: input.name.trim(), unit: input.unit.trim() };
  return { ...state, stockItems: current ? items.map(i => i.id === id ? item : i) : [...items, item] };
}
export function recordStockMovement(state: State, actor: Actor, input: Omit<StockMovement, 'id' | 'at' | 'by'>, clock = new Date()): State {
  need(actor, 'stock.write');
  return applyStockMovement(state, actor, input, clock);
}
function activeStockItem(state: State, itemId: string) {
  const item = state.stockItems?.find(i => i.id === itemId && i.active) ?? state.repairStock?.find(i => i.id === itemId);
  ensure(item, 'Aktif bir stok kartı seçin.');
  return item;
}
function applyStockMovement(state: State, actor: Actor, input: Omit<StockMovement, 'id' | 'at' | 'by'>, clock: Date): State {
  const item = activeStockItem(state, input.itemId);
  ensure(input.kind === 'Giriş' || input.kind === 'Çıkış', 'Geçerli hareket türü seçin.');
  ensure(Number.isSafeInteger(input.quantity) && input.quantity > 0 && input.quantity <= 100_000_000, 'Miktar sıfırdan büyük ve en fazla 1.000.000 olmalı.');
  ensure(input.reason.trim().length >= 3 && input.reason.trim().length <= 500, 'Hareket gerekçesi 3–500 karakter olmalı.');
  if (input.jobId) findJob(state, input.jobId);
  const nextBalance = stockBalance(state, input.itemId) + (input.kind === 'Giriş' ? input.quantity : -input.quantity);
  ensure(nextBalance >= 0, `Yetersiz stok: ${item.name} için çıkış miktarı mevcut stoktan fazla olamaz.`);
  ensure(Number.isSafeInteger(nextBalance) && nextBalance <= 100_000_000, 'Stok üst sınırı aşılıyor.');
  const movement: StockMovement = { ...input, id: uid(), reason: input.reason.trim(), at: nowIso(clock), by: actor.name };
  return { ...state, stockMovements: [...(state.stockMovements ?? []), movement] };
}
export function awardTechnician(state: State, actor: Actor, input: Omit<TechnicianAward, 'id' | 'at' | 'by'>, clock = new Date()): State {
  need(actor, 'award.write');
  ensure(state.users.some(u => u.id === input.technicianId && u.role === 'technician' && u.active), 'Aktif bir teknisyen seçin.');
  ensure(['Kalite', 'Dakiklik', 'İşbirliği', 'Ustalık'].includes(input.badge), 'Geçerli rozet seçin.');
  ensure(input.title.trim().length >= 3 && input.title.trim().length <= 100, 'Ödül başlığı 3–100 karakter olmalı.');
  ensure(input.reason.trim().length >= 5 && input.reason.trim().length <= 500, 'Ödül gerekçesi 5–500 karakter olmalı.');
  ensure(input.reward.trim().length <= 200, 'Ödül açıklaması en fazla 200 karakter olmalı.');
  if (input.jobId) ensure(findJob(state, input.jobId).technicianId === input.technicianId, 'İş emri seçilen teknisyene atanmış olmalı.');
  return { ...state, technicianAwards: [...(state.technicianAwards ?? []), { ...input, id: uid(), title: input.title.trim(), reason: input.reason.trim(), reward: input.reward.trim(), at: nowIso(clock), by: actor.name }] };
}
export function customerScore(state: State, customerId: string) {
  const list = state.evaluations.filter(e => e.customerId === customerId);
  if (!list.length) return null;
  const avg = (k: 'punctuality' | 'payment' | 'communication') => list.reduce((s, e) => s + e[k], 0) / list.length;
  const p = avg('punctuality'), pay = avg('payment'), c = avg('communication');
  return { count: list.length, punctuality: p, payment: pay, communication: c, overall: (p + pay + c) / 3 };
}

/* ───────────── Katalog, hatırlatma, ayarlar ───────────── */

export function upsertCatalog(state: State, actor: Actor, item: Omit<CatalogItem, 'id'>, id?: string): State {
  need(actor, 'catalog.write');
  ensure(item.code.trim() && item.name.trim().length >= 2, 'Kod ve ad zorunlu.');
  ensure(Number.isInteger(item.unitPrice) && item.unitPrice >= 0, 'Birim fiyat geçersiz.');
  ensure(!state.catalog.some(c => c.id !== id && c.code.toLocaleUpperCase('tr') === item.code.trim().toLocaleUpperCase('tr')), 'Bu stok / işçilik kodu kullanılıyor.');
  const clean = { ...item, code: item.code.trim().toLocaleUpperCase('tr'), name: item.name.trim() };
  return { ...state, catalog: id ? state.catalog.map(c => c.id === id ? { ...clean, id } : c) : [...state.catalog, { ...clean, id: uid() }] };
}
export function logReminder(state: State, actor: Actor, input: {
  vehicleId: string; appointmentId?: string; result: CallResult; note: string; followUpDate?: string;
}, clock = new Date()): State {
  need(actor, 'reminder.write');
  const vehicle = state.vehicles.find(v => v.id === input.vehicleId);
  ensure(vehicle, 'Araç bulunamadı.');
  const appointment = input.appointmentId ? state.appointments.find(a => a.id === input.appointmentId) : undefined;
  ensure(!input.appointmentId || (appointment && appointment.vehicleId === vehicle.id), 'Randevu ile araç eşleşmiyor.');
  const allowed: readonly CallResult[] = appointment ? appointmentCallResults : reminderResults;
  ensure(allowed.includes(input.result), 'Geçerli bir arama sonucu seçin.');
  const note = input.note.trim();
  ensure(note.length <= 1000, 'Arama notu en fazla 1000 karakter olabilir.');
  if (appointment && ['Görüşüldü', 'Mesaj bırakıldı', 'Daha sonra aranacak'].includes(input.result)) {
    ensure(note.length >= 3, 'Görüşme veya takip ayrıntısını yazın.');
  }
  const followUpDate = input.followUpDate || undefined;
  if (followUpDate) {
    ensure(input.result === 'Daha sonra aranacak', 'Geri arama tarihi yalnız takip gereken görüşmelerde seçilebilir.');
    ensure(validWarrantyDate(followUpDate) && followUpDate >= today(clock), 'Bugün veya sonrasına bir geri arama tarihi seçin.');
  }
  if (appointment && input.result === 'Daha sonra aranacak') ensure(followUpDate, 'Geri arama tarihi seçin.');
  return { ...state, reminders: [...state.reminders, {
    id: uid(), vehicleId: vehicle.id, customerId: appointment?.customerId ?? vehicle.customerId, appointmentId: appointment?.id,
    result: input.result, note, followUpDate, by: actor.name, actorId: actor.userId, ...stamp(clock),
  }] };
}
export function updateSettings(state: State, actor: Actor, settings: Settings): State {
  ensure(JSON.stringify(settings.motivation ?? null) === JSON.stringify(state.settings.motivation ?? null), 'Motivasyon hedefleri kendi yönetim formundan güncellenmeli.');
  need(actor, 'settings.write');
  const s = settings;
  ensure(s.company.name.trim().length >= 2, 'Firma adı zorunlu.');
  for (const t of [s.workStart, s.workEnd, s.breakStart, s.breakEnd]) minutes(t);
  ensure(minutes(s.workStart) < minutes(s.breakStart) && minutes(s.breakStart) < minutes(s.breakEnd) && minutes(s.breakEnd) < minutes(s.workEnd), 'Çalışma ve mola saatleri sıralı olmalı.');
  ensure(Number.isInteger(s.dailyCapacity) && s.dailyCapacity >= 1 && s.dailyCapacity <= 200, 'Günlük araç kapasitesi 1–200 olmalı.');
  ensure(s.workDays.length > 0, 'En az bir çalışma günü seçin.');
  ensure(Number.isInteger(s.vatRate) && s.vatRate >= 0 && s.vatRate <= 50, 'KDV oranı 0–50 arası tam sayı olmalı.');
  ensure(Number.isInteger(s.serviceIntervalKm) && s.serviceIntervalKm >= 1000 && s.serviceIntervalKm <= 100000, 'Bakım aralığı 1.000–100.000 km olmalı.');
  ensure(Number.isInteger(s.serviceIntervalMonths) && s.serviceIntervalMonths >= 1 && s.serviceIntervalMonths <= 36, 'Bakım aralığı 1–36 ay olmalı.');
  ensure(s.resources.some(r => r.active), 'En az bir aktif servis alanı olmalı.');
  ensure(s.services.every(x => x.name.trim() && x.duration >= 15 && x.duration <= 480), 'Hizmet adları ve süreleri (15–480 dk) geçerli olmalı.');
  if (s.branding) {
    for (const key of Object.keys(appearanceOptions) as AppearanceKey[]) {
      const value = s.branding[key];
      ensure(value === undefined || (appearanceOptions[key] as readonly string[]).includes(value), `Görünüm seçeneği geçersiz: ${key}`);
    }
    ensure(isHex(s.branding.accent), 'Vurgu rengi #RRGGBB biçiminde olmalı.');
    ensure(!s.branding.logo || isLogo(s.branding.logo), `Logo PNG, JPEG veya WebP olmalı ve ${Math.round(LOGO_MAX_CHARS / 1366)} KB'ı aşmamalı.`);
    ensure((s.branding.brandName ?? '').length <= 40, 'Marka adı en fazla 40 karakter olabilir.');
    return { ...state, settings: { ...s, branding: normalizeBranding(s.branding) } };
  }
  return { ...state, settings: s };
}
export function upsertUser(state: State, actor: Actor, input: Omit<User, 'id'>, id?: string): State {
  need(actor, 'staff.write');
  ensure(['admin', 'advisor', 'technician', 'customer'].includes(input.role), 'Geçerli bir rol seçin.');
  ensure(input.name.trim().length >= 3, 'Ad soyad zorunlu.');
  ensure(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email), 'Geçerli e-posta girin.');
  ensure(!state.users.some(u => u.id !== id && u.email.toLowerCase() === input.email.toLowerCase()), 'Bu e-posta başka bir kullanıcıda kayıtlı.');
  ensure(input.role !== 'customer' || state.customers.some(c => c.id === input.customerId), 'Müşteri hesabı bir müşteri kaydına bağlanmalı.');
  if (id === actor.userId) ensure(input.active && input.role === 'admin', 'Kendi yönetici yetkinizi kaldıramazsınız.');
  return { ...state, users: id ? state.users.map(u => u.id === id ? { ...input, id } : u) : [...state.users, { ...input, id: uid() }] };
}

/* ───────────── Müşteri portalı görünümü ───────────── */

/** Portal yanıtı: yalnız oturumdaki müşterinin kayıtları; iç notlar, puanlar, taslak teklifler ve gizli bulgular çıkarılır. */
export function portalView(state: State, actor: Actor) {
  ensure(actor.role === 'customer' && actor.customerId, 'Müşteri oturumu gerekli.');
  const id = actor.customerId;
  return {
    customer: state.customers.find(c => c.id === id),
    vehicles: state.vehicles.filter(v => v.customerId === id),
    appointments: state.appointments.filter(a => a.customerId === id),
    jobs: state.jobs.filter(j => j.customerId === id).map(j => ({
      ...j,
        insurance: j.insurance ? { ...j.insurance, policyNo: '', claimNo: '', incidentDate: '', expert: '', approvalReference: '', documents: [], note: '', updatedBy: '' } : undefined,
      inspections: j.inspections.filter(inspectionShared),
      estimates: j.estimates.filter(e => e.status !== 'Taslak'),
      technicianId: '', advisorId: '',
    })),
  };
}

/* ───────────── Hatırlatmalar ───────────── */

export function dueReminders(state: State, clock = new Date()) {
  const day = today(clock);
  return state.vehicles.flatMap(v => {
    if (!v.nextServiceDate && !v.nextServiceKm) return [];
    const daysLeft = v.nextServiceDate ? Math.round((new Date(v.nextServiceDate + 'T12:00:00Z').getTime() - new Date(day + 'T12:00:00Z').getTime()) / 86400000) : null;
    const kmLeft = v.nextServiceKm ? v.nextServiceKm - v.km : null;
    const due = (daysLeft !== null && daysLeft <= 30) || (kmLeft !== null && kmLeft <= 1500);
    if (!due) return [];
    const open = state.appointments.some(a => a.vehicleId === v.id && ['Bekliyor', 'Onaylı'].includes(a.status) && a.date >= day);
    const last = state.reminders.filter(r => r.vehicleId === v.id && !r.appointmentId && (!r.customerId || r.customerId === v.customerId)).at(-1);
    return [{ vehicle: v, daysLeft, kmLeft, overdue: (daysLeft !== null && daysLeft < 0) || (kmLeft !== null && kmLeft < 0), hasAppointment: open, last }];
  }).sort((a, b) => (a.daysLeft ?? 999) - (b.daysLeft ?? 999));
}


/** Müşteri teşekkürleri ve akran takdiri yalnız eklenir; sınırlar güncel sunucu durumunda kontrol edilir. */
export function thankTechnician(state: State, actor: Actor, jobId: string, message: string, clock = new Date()): State {
  ensure(actor.role === 'customer' && !!actor.customerId, 'Bu işlem yalnız müşteri hesabına açıktır.');
  const job = findJob(state, jobId);
  ensure(job.customerId === actor.customerId && job.status === 'Teslim edildi', 'Yalnız kendi teslim edilmiş işiniz için teşekkür edebilirsiniz.');
  ensure(state.users.some(u => u.id === job.technicianId && u.role === 'technician') || !!state.jobTechnicianNames?.[jobId], 'Teknisyen bulunamadı.');
  ensure(typeof message === 'string' && message.trim().length <= 200, 'Mesaj en fazla 200 karakter olabilir.');
  ensure(!(state.recognitions ?? []).some(r => r.kind === 'customer' && r.jobId === jobId), 'Bu iş için zaten teşekkür kaydedildi.');
  return { ...state, recognitions: [...(state.recognitions ?? []), { id: uid(), kind: 'customer', technicianId: job.technicianId, fromCustomer: actor.customerId, jobId, message: message.trim(), at: nowIso(clock) }] };
}
export function recognizePeer(state: State, actor: Actor, technicianId: string, message: string, clock = new Date()): State {
  ensure(['admin', 'advisor', 'technician'].includes(actor.role), 'Bu işlem yalnız personele açıktır.');
  ensure(technicianId !== actor.userId, 'Kendinize takdir veremezsiniz.');
  ensure(state.users.some(u => u.id === technicianId && u.role === 'technician' && u.active) || !!state.technicianPerformance?.periods.all.standings.some(t => t.id === technicianId), 'Aktif bir teknisyen seçin.');
  ensure(typeof message === 'string' && message.trim().length <= 140, 'Mesaj en fazla 140 karakter olabilir.');
  const month = today(clock).slice(0, 7);
  ensure((state.recognitions ?? []).filter(r => r.kind === 'peer' && r.fromUser === actor.userId && today(new Date(r.at)).slice(0, 7) === month).length < 2, 'Ayda en fazla 2 akran takdiri verebilirsiniz.');
  return { ...state, recognitions: [...(state.recognitions ?? []), { id: uid(), kind: 'peer', technicianId, fromUser: actor.userId, message: message.trim(), at: nowIso(clock) }] };
}
export function setTechnicianGoals(state: State, actor: Actor, technicianId: string, goals: Omit<import('./types').DevelopmentGoal, 'createdAt'>[], clock = new Date()): State {
  ensure(actor.role === 'admin', 'Hedefleri yalnız yönetici belirleyebilir.');
  ensure(state.users.some(u => u.id === technicianId && u.role === 'technician'), 'Teknisyen bulunamadı.');
  ensure(Array.isArray(goals) && goals.length <= 2, 'En fazla 2 hedef belirleyin.');
  ensure(new Set(goals.map(g => g.metric)).size === goals.length, 'Aynı metrik için tek hedef belirleyin.');
  for (const g of goals) {
    ensure(['onTime', 'findings', 'photoRate', 'deliveries'].includes(g.metric), 'Hedef metriği geçersiz.');
    ensure(Number.isFinite(g.target) && g.target > 0 && g.target <= (['onTime', 'photoRate'].includes(g.metric) ? 100 : 10000) && (['onTime', 'photoRate'].includes(g.metric) || Number.isInteger(g.target)), 'Hedef değeri geçersiz.');
    ensure(/^\d{4}-\d{2}-\d{2}$/.test(g.deadline) && Number.isFinite(Date.parse(g.deadline)) && new Date(g.deadline).toISOString().slice(0, 10) === g.deadline && g.deadline >= today(clock), 'Bitiş tarihi geçersiz veya geçmişte.');
  }
  const motivation = state.settings.motivation ?? { goals: {} };
  return { ...state, settings: { ...state.settings, motivation: { ...motivation, goals: { ...motivation.goals, [technicianId]: goals.map(g => ({ ...g, createdAt: motivation.goals[technicianId]?.find(old => old.metric === g.metric)?.createdAt ?? nowIso(clock) })) } } } };
}
export function setTeamGoal(state: State, actor: Actor, input: { month: string; target: number; reward: string }): State {
  ensure(actor.role === 'admin', 'Takım hedefini yalnız yönetici belirleyebilir.');
  ensure(/^\d{4}-(0[1-9]|1[0-2])$/.test(input.month), 'Ay geçersiz.');
  ensure(Number.isFinite(input.target) && input.target > 0 && input.target <= 100, 'Oran 0 ile 100 arasında olmalı.');
  ensure(typeof input.reward === 'string' && input.reward.trim().length <= 200, 'Ödül metni en fazla 200 karakter olabilir.');
  return { ...state, settings: { ...state.settings, motivation: { ...(state.settings.motivation ?? { goals: {} }), team: { ...input, reward: input.reward.trim() } } } };
}


export function registerCustomerWithVehicle(state: State, actor: Actor, customer: CustomerInput, vehicle: Omit<VehicleInput, 'customerId'>, clock = new Date()): State {
  const next = addCustomer(state, actor, customer, clock);
  return addVehicle(next, actor, { ...vehicle, customerId: next.customers.at(-1)!.id }, clock);
}
