import type { Branding } from './branding';
export type { Branding } from './branding';

// Para tutarları her yerde kuruş cinsinden tamsayıdır; miktarlar yüzde birlik tamsayıdır (1,5 saat = 150).

export type Role = 'admin' | 'advisor' | 'technician' | 'customer';

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: Role;
  customerId?: string;
  active: boolean;
}

export interface Actor {
  userId: string;
  name: string;
  role: Role;
  customerId?: string;
}

export interface Resource { id: string; name: string; kind: 'Lift' | 'Kontrol' | 'Hizmet'; active: boolean }
export interface ServiceType { id: string; name: string; duration: number; catalogIds: string[] }

export interface Company {
  name: string; branch: string; address: string; phone: string; email: string; taxOffice: string; taxNo: string;
}

export type MotivationMetric = 'onTime' | 'findings' | 'photoRate' | 'deliveries';
export interface DevelopmentGoal { metric: MotivationMetric; target: number; deadline: string; createdAt: string }
export interface Motivation { goals: Record<string, DevelopmentGoal[]>; team?: { month: string; target: number; reward: string } }
export interface Recognition { id: string; kind: 'customer' | 'peer'; technicianId: string; fromUser?: string; fromCustomer?: string; jobId?: string; message: string; at: string }
export interface Settings {
  dailyCapacity: number;
  motivation?: Motivation;
  company: Company;
  workStart: string; workEnd: string; breakStart: string; breakEnd: string;
  workDays: number[]; // 1 = Pazartesi … 7 = Pazar
  vatRate: number;
  serviceIntervalKm: number;
  serviceIntervalMonths: number;
  resources: Resource[];
  services: ServiceType[];
  branding?: Branding;
}

export type CustomerKind = 'Bireysel' | 'Kurumsal';
export type ContactPreference = 'Telefon' | 'SMS' | 'E-posta';

export interface Customer {
  id: string; no: string; kind: CustomerKind; name: string; phone: string; email: string;
  address: string; taxNo: string; preference: ContactPreference; consent: boolean; createdAt: string;
}

export type Fuel = 'Benzin' | 'Dizel' | 'Hibrit' | 'Elektrik' | 'LPG';
export type Transmission = 'Manuel' | 'Otomatik';

export interface Vehicle {
  warrantyUntil?: string; warrantyKm?: number;
  id: string; customerId: string; plate: string; brand: string; model: string; year: number; km: number;
  vin: string; fuel: Fuel; transmission: Transmission; color: string; createdAt: string;
  nextServiceDate?: string; nextServiceKm?: number;
}

export type AppointmentStatus = 'Bekliyor' | 'Onaylı' | 'Geldi' | 'İş emri açıldı' | 'İptal' | 'Gelmedi';
export type Channel = 'Portal' | 'Telefon' | 'Şube';

export interface Appointment {
  id: string; no: string; customerId: string; vehicleId: string; serviceId: string;
  date: string; time: string; duration: number; resourceId: string;
  status: AppointmentStatus; note: string; earlierReason?: string; source: Channel; createdAt: string; createdBy: string;
}

export type JobStatus =
  | 'Kabul edildi' | 'İnceleniyor' | 'Onay bekliyor' | 'İşlemde' | 'Parça bekliyor'
  | 'Son kontrol' | 'Teslime hazır' | 'Teslim edildi' | 'İptal';

export type DamageKind = 'Çizik' | 'Göçük' | 'Kırık' | 'Boya farkı' | 'Diğer';
export interface Damage { area: string; kind: DamageKind; note: string }

export interface Intake {
  km: number; fuel: number; complaint: string; damages: Damage[]; belongings: string;
  customerAck: boolean; at: string; by: string;
}

export const inspectionResults = ['Uygun', 'Takip edilmeli', 'Acil'] as const;
export type InspectionResult = typeof inspectionResults[number];
// Eski ön değerlendirme satırlarında result alanı muayene sonucunu değil, öneri önceliğini taşır.
export function inspectionPending(inspection: Pick<Inspection, 'source'>) {
  return inspection.source === 'Ön değerlendirme';
}
export function inspectionIssue(inspection: Inspection) {
  return !inspectionPending(inspection) && inspection.result !== 'Uygun';
}
export function inspectionShared(inspection: Inspection) {
  return !inspectionPending(inspection) && inspection.customerVisible;
}
export type InspectionRepairStep = 'repair' | 'verify';
interface InspectionRepairEntry { note: string; at: string; by: string }
export interface RepairPartInput { itemId: string; quantity: number }
interface RepairPart extends RepairPartInput { code: string; name: string; unit: string }
export interface Inspection {
  id: string; item: string; result: InspectionResult; note: string; customerVisible: boolean;
  photoPath?: string;
  actionNote?: string;
  repair?: InspectionRepairEntry & { verification?: InspectionRepairEntry; parts?: RepairPart[] };
  source: 'Teknisyen' | 'Ön değerlendirme'; at: string; by: string;
}

export type LineKind = 'Parça' | 'İşçilik';
export interface EstimateLine {
  id: string; kind: LineKind; code: string; name: string; unit: string;
  qty: number; unitPrice: number; discountPct: number;
}

export type EstimateStatus = 'Taslak' | 'Gönderildi' | 'Onaylandı' | 'Reddedildi' | 'Geçersiz';
export interface Decision { result: 'Onaylandı' | 'Reddedildi'; channel: Channel; note: string; by: string; at: string }
export interface Estimate {
  id: string; version: number; status: EstimateStatus; vatRate: number; lines: EstimateLine[];
  note: string; createdAt: string; createdBy: string; sentAt?: string; decision?: Decision;
}

export type PaymentMethod = 'Nakit' | 'Kredi kartı' | 'Havale/EFT';
export type PaymentPayer = 'Müşteri' | 'Sigorta';
export interface Payment { id: string; key: string; amount: number; method: PaymentMethod; payer?: PaymentPayer; note: string; at: string; by: string }

export const insuranceKinds = ['Kasko', 'Karşı taraf trafik sigortası'] as const;
export const insuranceStatuses = ['Dosya hazırlanıyor', 'Eksper bekleniyor', 'Onay bekleniyor', 'Onaylandı', 'Reddedildi', 'İptal edildi'] as const;
export const insuranceDocuments = ['Ruhsat', 'Hasar / kaza tutanağı', 'Hasar fotoğrafları', 'Eksper raporu'] as const;
export interface InsuranceClaim {
  kind: typeof insuranceKinds[number]; status: typeof insuranceStatuses[number];
  insurer: string; policyNo: string; claimNo: string; incidentDate: string; expert: string;
  approvalReference: string; approvedAmount: number; approvedEstimateId?: string;
  documents: string[]; note: string; updatedAt: string; updatedBy: string;
}
export type InsuranceInput = Omit<InsuranceClaim, 'approvedEstimateId' | 'updatedAt' | 'updatedBy'>;

export type JobPriority = 'Normal' | 'Acil';

export interface StatusEvent { status: JobStatus; at: string; by: string; note: string }

export interface Job {
  deliveryBalance?: number;
  insurance?: InsuranceClaim;
  id: string; no: string; appointmentId?: string; customerId: string; vehicleId: string; serviceId: string;
  advisorId: string; technicianId: string; status: JobStatus; intake: Intake; priority?: JobPriority;
  inspections: Inspection[]; estimates: Estimate[]; payments: Payment[]; history: StatusEvent[];
  promisedAt: string; deliveredAt?: string; deliveryNote?: string; createdAt: string;
}

export type NoteCategory = 'İletişim tercihi' | 'Ziyaret gözlemi' | 'Ödeme' | 'Genel';
export interface CustomerNote {
  id: string; customerId: string; jobId?: string; category: NoteCategory; text: string;
  at: string; by: string; revisions: { text: string; at: string; by: string }[];
}

export interface Evaluation {
  id: string; customerId: string; jobId: string;
  punctuality: number; payment: number; communication: number; reason: string; at: string; by: string;
}

export interface CatalogItem { id: string; kind: LineKind; code: string; name: string; unit: string; unitPrice: number; active: boolean }

// Stock quantities use hundredths, as estimate quantities do (100 = 1 unit).
export interface StockItem {
  id: string; code: string; name: string; unit: string; minimum: number; active: boolean;
}
export interface StockMovement {
  id: string; itemId: string; kind: 'Giriş' | 'Çıkış'; quantity: number;
  reason: string; jobId?: string; at: string; by: string;
}
export type TechnicianBadge = 'Kalite' | 'Dakiklik' | 'İşbirliği' | 'Ustalık';
export interface TechnicianAward {
  id: string; technicianId: string; badge: TechnicianBadge; title: string; reason: string;
  reward: string; jobId?: string; at: string; by: string;
}

export const reminderResults = ['Randevu alındı', 'Ulaşılamadı', 'Daha sonra aranacak', 'İstemiyor'] as const;
export const appointmentCallResults = ['Görüşüldü', 'Ulaşılamadı', 'Daha sonra aranacak', 'Mesaj bırakıldı'] as const;
export type ReminderResult = typeof reminderResults[number];
export type CallResult = ReminderResult | typeof appointmentCallResults[number];
export interface ReminderLog {
  id: string; vehicleId: string; customerId?: string; appointmentId?: string; result: CallResult;
  note: string; at: string; by: string; actorId?: string; followUpDate?: string;
}

export interface AuditEntry { id: string; at: string; by: string; role: Role; action: string; ref?: string }

export interface State {
  capacityView?: { loads: Record<string, import('./capacity').DayLoad>; bookings: {date:string; time:string; duration:number; resourceId:string}[] };
  recognitions?: Recognition[];
  motivationView?: import('./motivation').MotivationView;
  jobTechnicianNames?: Record<string, string>;
  technicianPerformance?: import('./technician-performance').TechnicianOverview;
  version: 3;
  seq: { customer: number; appointment: number; job: number };
  settings: Settings;
  users: User[];
  customers: Customer[];
  vehicles: Vehicle[];
  appointments: Appointment[];
  jobs: Job[];
  notes: CustomerNote[];
  evaluations: Evaluation[];
  catalog: CatalogItem[];
  stockItems?: StockItem[];
  stockMovements?: StockMovement[];
  repairStock?: (Pick<StockItem, 'id' | 'code' | 'name' | 'unit'> & { balance: number })[];
  technicianAwards?: TechnicianAward[];
  reminders: ReminderLog[];
  audit: AuditEntry[];
}
