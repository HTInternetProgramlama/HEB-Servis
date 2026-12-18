import { appointmentCallResults, reminderResults, insuranceKinds, insuranceStatuses, insuranceDocuments } from '../types';
import { validWarrantyDate } from '../warranty';
import type { Command } from '../command-list';
import { isLogo, appearanceOptions } from '../branding';
type Check = (value: unknown) => boolean;
const str: Check = v => typeof v === 'string' && v.length <= 2000;
const num: Check = v => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= Number.MAX_SAFE_INTEGER;
const bool: Check = v => typeof v === 'boolean';
const one = (...values: unknown[]): Check => v => values.includes(v);
const optional = (check: Check): Check => v => v === undefined || v === null || check(v);
const list = (check: Check): Check => v => Array.isArray(v) && v.length <= 200 && v.every(check);
const object = (fields: Record<string, Check>): Check => v => !!v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).every(k => Object.hasOwn(fields, k)) && Object.entries(fields).every(([k, check]) => check((v as Record<string, unknown>)[k]));
const customer = object({ kind: one('Bireysel', 'Kurumsal'), name: str, phone: str, email: str, address: str, taxNo: str, preference: one('Telefon', 'SMS', 'E-posta'), consent: bool });
const vehicleFields = { plate: str, brand: str, model: str, year: num, km: num, vin: str, fuel: one('Benzin', 'Dizel', 'Hibrit', 'Elektrik', 'LPG'), transmission: one('Manuel', 'Otomatik'), color: str, warrantyUntil: (v: unknown) => v === undefined || validWarrantyDate(v), warrantyKm: (v: unknown) => v === undefined || (Number.isInteger(v) && Number(v) >= 0 && Number(v) <= 2147483647) };
const vehicle = object({ customerId: str, ...vehicleFields });
const slot = { date: str, time: str, duration: num, resourceId: str };
const channel = one('Portal', 'Telefon', 'Şube');
const kind = one('Parça', 'İşçilik');
const noteCategory = one('İletişim tercihi', 'Ziyaret gözlemi', 'Ödeme', 'Genel');
const statuses = one('Kabul edildi', 'İnceleniyor', 'Onay bekliyor', 'İşlemde', 'Parça bekliyor', 'Son kontrol', 'Teslime hazır', 'Teslim edildi', 'İptal');
const intake = { km: num, fuel: num, complaint: str, damages: list(object({ area: str, kind: one('Çizik', 'Göçük', 'Kırık', 'Boya farkı', 'Diğer'), note: str })), belongings: str, customerAck: bool };
const goal = object({ metric: one('onTime', 'findings', 'photoRate', 'deliveries'), target: num, deadline: str });
const storedGoal = object({ metric: one('onTime', 'findings', 'photoRate', 'deliveries'), target: num, deadline: str, createdAt: str });
const teamGoal = object({ month: str, target: num, reward: str });
const motivation = object({ goals: v => !!v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length <= 200 && Object.values(v).every(a => Array.isArray(a) && a.length <= 2 && a.every(storedGoal)), team: optional(teamGoal) });
const settings = object({
  dailyCapacity: v => Number.isInteger(v) && Number(v)>=1 && Number(v)<=200,
  motivation: optional(motivation),
  company: object({ name: str, branch: str, address: str, phone: str, email: str, taxOffice: str, taxNo: str }),
  workStart: str, workEnd: str, breakStart: str, breakEnd: str, workDays: list(one(1, 2, 3, 4, 5, 6, 7)), vatRate: num, serviceIntervalKm: num, serviceIntervalMonths: num,
  resources: list(object({ id: str, name: str, kind: one('Lift', 'Kontrol', 'Hizmet'), active: bool })),
  services: list(object({ id: str, name: str, duration: num, catalogIds: list(str) })),
  branding: optional(object({ buttons: optional(one(...appearanceOptions.buttons)), buttonFill: optional(one(...appearanceOptions.buttonFill)), density: optional(one(...appearanceOptions.density)), cards: optional(one(...appearanceOptions.cards)), menu: optional(one(...appearanceOptions.menu)), fontScale: optional(one(...appearanceOptions.fontScale)), accent: str, mode: one('system', 'light', 'dark'), radius: one('keskin', 'standart', 'yuvarlak'), sidebar: one('açık', 'koyu', 'vurgu'), font: one('modern', 'sistem', 'klasik'), brandName: optional(str), logo: optional(v => v === '' || isLogo(v)), hiddenNav: optional(list(v => typeof v === 'string' && v.length <= 40)) })),
});
const specs: Record<Command['name'], Check[]> = {
  thankTechnician: [str, v => typeof v === 'string' && v.length <= 200], recognizePeer: [str, v => typeof v === 'string' && v.length <= 140],
  setTechnicianGoals: [str, v => Array.isArray(v) && v.length <= 2 && v.every(goal)], setTeamGoal: [teamGoal],
  registerCustomerWithVehicle: [customer, object(vehicleFields)],
  addCustomer: [customer], updateCustomer: [str, customer], addVehicle: [vehicle], updateVehicle: [str, vehicle],
  requestAppointment: [object({ ...slot, customerId: str, vehicleId: str, serviceId: str, note: str, earlierReason: optional(str), source: channel })],
  confirmAppointment: [str], rescheduleAppointment: [str, object(slot)], setAppointmentStatus: [str, one('Geldi', 'Gelmedi', 'İptal')],
  openJob: [object({ appointmentId: optional(str), customerId: str, vehicleId: str, serviceId: str, technicianId: str, promisedAt: str, priority: optional(one('Normal', 'Acil')), priorityReason: optional(str), ...intake })],
  updateDelivery: [str, object({ promisedAt: str, priority: one('Normal', 'Acil'), reason: str })],
  moveJob: [str, statuses, optional(str)], reassignJob: [str, str],
  addInspection: [str, object({ item: str, result: one('Uygun', 'Takip edilmeli', 'Acil'), note: str, actionNote: optional(str), customerVisible: bool, source: optional(one('Teknisyen', 'Ön değerlendirme')) })],
  completeInspection: [str, str, one('Uygun', 'Takip edilmeli', 'Acil'), str, str],
  updateInspectionResult: [str, str, one('Uygun', 'Takip edilmeli', 'Acil'), str, str],
  recordInspectionRepair: [str, str, one('repair', 'verify'), str],
  recordInspectionRepairWithParts: [str, str, str, list(object({ itemId: str, quantity: num }))],
  toggleInspectionVisibility: [str, str], createEstimateDraft: [str],
  upsertLine: [str, object({ kind, code: str, name: str, unit: str, qty: num, unitPrice: num, discountPct: num }), optional(str)],
  removeLine: [str, str], setEstimateNote: [str, str], sendEstimate: [str],
  decideEstimate: [str, str, one('Onaylandı', 'Reddedildi'), channel, str],
  recordPayment: [str, object({ key: str, amount: num, method: one('Nakit', 'Kredi kartı', 'Havale/EFT'), payer: optional(one('Müşteri', 'Sigorta')), note: str })],
  saveInsuranceClaim: [str, object({ kind: one(...insuranceKinds), status: one(...insuranceStatuses), insurer: str, policyNo: str, claimNo: str, incidentDate: str, expert: str, approvalReference: str, approvedAmount: num, documents: list(one(...insuranceDocuments)), note: str })],
  deliverJob: [str, object({ note: str, nextServiceDate: str, nextServiceKm: num, allowBalance: bool })],
  addNote: [object({ customerId: str, category: noteCategory, text: str, jobId: optional(str) })], editNote: [str, str],
  evaluateVisit: [object({ jobId: str, punctuality: num, payment: num, communication: num, reason: str })],
  evaluateCustomer: [object({ customerId: str, punctuality: num, payment: num, communication: num, reason: str })],
  upsertStockItem: [object({ code: str, name: str, unit: str, minimum: num, active: bool }), optional(str)],
  recordStockMovement: [object({ itemId: str, kind: one('Giriş', 'Çıkış'), quantity: num, reason: str, jobId: optional(str) })],
  awardTechnician: [object({ technicianId: str, badge: one('Kalite', 'Dakiklik', 'İşbirliği', 'Ustalık'), title: str, reason: str, reward: str, jobId: optional(str) })],
  upsertCatalog: [object({ kind, code: str, name: str, unit: str, unitPrice: num, active: bool }), optional(str)],
  logReminder: [object({ vehicleId: str, appointmentId: optional(str), result: one(...reminderResults, ...appointmentCallResults), note: str, followUpDate: optional(str) })],
  updateSettings: [settings],
  upsertUser: [object({ name: str, email: str, phone: str, role: one('admin', 'advisor', 'technician', 'customer'), customerId: optional(str), active: bool }), optional(str)],
};
export function validCommand(command: Command) {
  return specs[command.name].every((check, index) => check(command.args[index]));
}
