import test from 'node:test';
import assert from 'node:assert/strict';
import { seed } from '../lib/seed';
import {
  addCustomer, addInspection, completeInspection, updateInspectionResult, addNote, addVehicle, allowedMoves, amountDue, balance, confirmAppointment, createEstimateDraft, decideEstimate,
  deliverJob, estimateTotals, evaluateVisit, lineTotals, logReminder, moveJob, openJob, portalView, recordInspectionRepair, recordInspectionRepairWithParts, recordPayment, recordStockMovement, requestAppointment, sendEstimate, stockBalance,
  setAppointmentStatus, toggleInspectionVisibility, updateCustomer, upsertLine, can,
} from '../lib/rules';
import { generateTechnicalDraft } from '../lib/advisor';
import { parseMoney, parseQty } from '../lib/format';
import type { Actor, State } from '../lib/types';

const clock = new Date('2099-01-05T06:00:00Z'); // Pazartesi 09:00 TSİ
const admin: Actor = { userId: 'u-admin', name: 'Hasan Emre', role: 'admin' };
const advisor: Actor = { userId: 'u-adv1', name: 'Selin Arslan', role: 'advisor' };
const tech: Actor = { userId: 'u-t1', name: 'Ahmet Yılmaz', role: 'technician' };
const otherTech: Actor = { userId: 'u-t2', name: 'Mehmet Kaya', role: 'technician' };
const ayse: Actor = { userId: 'u-c1', name: 'Ayşe Demir', role: 'customer', customerId: 'c1' };
const mert: Actor = { userId: 'u-c2', name: 'Mert Kaya', role: 'customer', customerId: 'c2' };

function base(): State { const s = seed(new Date('2099-01-03T09:00:00Z')); return { ...s, appointments: [], jobs: [] } }
const slot = { customerId: 'c1', vehicleId: 'v1', serviceId: 's-maint', date: '2099-01-06', time: '09:00', duration: 60, resourceId: 'r1', note: '', source: 'Telefon' as const };

function walkIn(s: State, vehicleId = 'v1', customerId = 'c1') {
  return openJob(s, advisor, { customerId, vehicleId, serviceId: 's-brake', technicianId: 'u-t1', km: s.vehicles.find(v => v.id === vehicleId)!.km + 10, fuel: 4, complaint: 'Fren sesi geliyor', damages: [], belongings: '', customerAck: true, promisedAt: '2099-01-05T15:00:00Z' }, clock);
}
function withSentEstimate() {
  let s = walkIn(base()); const id = s.jobs[0].id;
  s = addInspection(s, tech, id, { item: 'Ön balata', result: 'Acil', note: '2 mm', customerVisible: true }, clock);
  s = createEstimateDraft(s, advisor, id, clock);
  s = sendEstimate(s, advisor, id, clock);
  return { s, id };
}

test('randevu aramaları doğru kayda yazılır ve geri arama planı doğrulanır', () => {
  const initial = requestAppointment(base(), ayse, slot, clock);
  const appointment = initial.appointments[0];
  const input = { appointmentId: appointment.id, vehicleId: appointment.vehicleId, result: 'Daha sonra aranacak' as const, note: 'Mesai çıkışında ulaşılabilir.' };
  assert.throws(() => logReminder(initial, ayse, input, clock), /yetki/);
  assert.throws(() => logReminder(initial, advisor, { ...input, vehicleId: 'v2' }, clock), /eşleşmiyor/);
  assert.throws(() => logReminder(initial, advisor, input, clock), /Geri arama tarihi/);
  assert.throws(() => logReminder(initial, advisor, { ...input, followUpDate: '2099-02-30' }, clock), /geri arama tarihi/);
  const recorded = logReminder(initial, advisor, { ...input, followUpDate: '2099-01-06' }, clock);
  const call = recorded.reminders[0];
  assert.equal(call.appointmentId, appointment.id);
  assert.equal(call.customerId, appointment.customerId);
  assert.equal(call.actorId, advisor.userId);
  assert.equal(call.at, clock.toISOString());
  assert.equal(call.note, input.note);
  assert.equal(call.followUpDate, '2099-01-06');
  const updated = logReminder(recorded, admin, { ...input, result: 'Görüşüldü', note: 'Randevu teyit edildi.' }, clock);
  assert.equal(updated.reminders.length, 2);
  assert.equal(updated.reminders[0].followUpDate, '2099-01-06');
  assert.equal(updated.reminders.at(-1)?.followUpDate, undefined);
});

test('erken randevu talebi, teknik aciliyet ve atölye önceliği ayrı kararlar olarak saklanır', () => {
  const input = { ...slot, earlierReason: '  Şehir dışına çıkacağım.  ' };
  assert.throws(() => requestAppointment(base(), ayse, { ...input, earlierReason: '  yok  ' }, clock), /5–300/);
  const requested = requestAppointment(base(), ayse, input, clock);
  const appointment = requested.appointments[0];
  assert.equal(appointment.earlierReason, 'Şehir dışına çıkacağım.');
  assert.equal(appointment.status, 'Bekliyor');
  assert.equal(appointment.source, 'Portal');
  assert.equal(portalView(requested, ayse).appointments[0].earlierReason, appointment.earlierReason);
  assert.equal(portalView(requested, mert).appointments.length, 0);

  const confirmed = confirmAppointment(requested, advisor, appointment.id, clock);
  const intake = {
    appointmentId: appointment.id, customerId: 'c1', vehicleId: 'v1', serviceId: 's-maint', technicianId: 'u-t1',
    km: confirmed.vehicles.find(v => v.id === 'v1')!.km, fuel: 4, complaint: 'Fren sesi geliyor',
    damages: [], belongings: '', customerAck: true, promisedAt: '2099-01-06T15:00:00+03:00',
  };
  assert.throws(() => openJob(confirmed, advisor, { ...intake, priority: 'Acil' }, clock), /gerekçe/);
  const opened = openJob(confirmed, advisor, intake, clock);
  const checked = addInspection(opened, tech, opened.jobs[0].id, {
    item: 'Fren', note: 'Teknisyen incelemesi gerekiyor', result: 'Acil', customerVisible: false,
  }, clock);
  assert.equal(checked.jobs[0].priority, 'Normal');
  const prioritized = openJob(confirmed, advisor, { ...intake, priority: 'Acil', priorityReason: 'Öncelikli inceleme kararı' }, clock);
  assert.equal(prioritized.jobs[0].priority, 'Acil');
  assert.match(prioritized.jobs[0].history[0].note, /Öncelikli inceleme kararı/);
  assert.equal(amountDue(prioritized.jobs[0]), 0);
});

test('ön değerlendirme, teknisyen sonucu ve onarım aynı kontrol kaydında ilerler', () => {
  let s = walkIn(base());
  const { id } = s.jobs[0];
  const suggestion = { item: 'Fren hidroliği', result: 'Acil', note: 'Geçmiş servis kaydı', customerVisible: true, source: 'Ön değerlendirme' } as const;
  s = addInspection(s, advisor, id, suggestion, clock);
  s = addInspection(s, advisor, id, { ...suggestion, item: 'Akü testi', result: 'Uygun' }, clock);
  const [brake, battery] = s.jobs[0].inspections;
  assert.equal(brake.customerVisible, false);
  // Eski sürümde müşteriye açılmış bir öneri de muayene sonucu olarak paylaşılmaz.
  const legacy = { ...s, jobs: [{ ...s.jobs[0], inspections: [{ ...brake, customerVisible: true }, battery] }] };
  assert.equal(portalView(legacy, ayse).jobs[0].inspections.length, 0);
  assert.throws(() => toggleInspectionVisibility(s, advisor, id, brake.id), /Yalnız kaydedilmiş/);
  assert.throws(() => recordInspectionRepair(s, tech, id, brake.id, 'repair', 'Sıvı değişimi', clock), /kontrol sonucunu/);
  assert.throws(() => completeInspection(s, otherTech, id, brake.id, 'Acil', 'Seviye düşük', '', clock), /atanan/);
  assert.throws(() => completeInspection(s, tech, id, brake.id, 'Acil', '  ', '', clock), /3–600/);
  s = completeInspection(s, tech, id, brake.id, 'Takip edilmeli', 'Seviye minimum çizgisinin altında', '', clock);
  s = completeInspection(s, tech, id, battery.id, 'Uygun', 'Akü testi normal', 'Kutup başları temizlendi', clock);
  assert.throws(() => completeInspection(s, tech, id, battery.id, 'Acil', 'Yeni sonuç', '', clock), /bekleyen sonuç/);
  assert.throws(() => recordInspectionRepair(s, tech, id, battery.id, 'repair', 'Akü değişimi', clock), /sorun bulunan/);
  s = recordInspectionRepair(s, tech, id, brake.id, 'repair', 'Fren hidroliği yenilendi', clock);
  const [completed, checked] = s.jobs[0].inspections;
  assert.deepEqual([completed.id, checked.id], [brake.id, battery.id]);
  assert.equal(completed.source, 'Teknisyen');
  assert.equal(completed.by, tech.name);
  assert.equal(completed.result, 'Takip edilmeli');
  assert.equal(completed.note, 'Seviye minimum çizgisinin altında');
  assert.equal(completed.repair?.note, 'Fren hidroliği yenilendi');
  assert.equal(checked.repair, undefined);
  assert.equal(checked.actionNote, 'Kutup başları temizlendi');
  s = toggleInspectionVisibility(s, advisor, id, brake.id);
  assert.ok(portalView(s, ayse).jobs[0].inspections.some(i=>i.id===brake.id));
});

test('bulgu onarımı ve son kontrol ayrı kaydedilir, ilk sonuç korunur', () => {
  const { s, id } = withSentEstimate();
  const initial = s.jobs[0].inspections[0];
  const repair = (state: State, actor = tech) => recordInspectionRepair(state, actor, id, initial.id, 'repair', 'Ön balatalar değiştirildi', clock);
  const checkedAt = new Date('2099-01-05T08:00:00Z');
  const verify = (state: State) => recordInspectionRepair(state, advisor, id, initial.id, 'verify', 'Kontrolde ses tekrarlanmadı', checkedAt);
  assert.throws(() => verify(s), /önce onarımı/);
  assert.throws(() => repair(s, otherTech), /atanan/);
  const repaired = repair(s);
  assert.throws(() => repair(repaired), /zaten/);
  const checked = verify(repaired);
  assert.throws(() => verify(checked), /zaten/);
  assert.deepEqual(checked.jobs[0].inspections[0], {
    ...initial,
    repair: {
      note: 'Ön balatalar değiştirildi', at: clock.toISOString(), by: tech.name,
      verification: { note: 'Kontrolde ses tekrarlanmadı', at: checkedAt.toISOString(), by: advisor.name },
    },
  });
});

test('onarıma yazılan parçalar iş emrine bağlı tek bir stok çıkışı oluşturur', () => {
  const { s, id } = withSentEstimate();
  const finding = s.jobs[0].inspections[0];
  const item = s.stockItems!.find(i => i.active && stockBalance(s, i.id) >= 100)!;
  const before = stockBalance(s, item.id);
  const usePart = { itemId: item.id, quantity: 100 };
  const save = (state: State, parts = [usePart]) => recordInspectionRepairWithParts(state, tech, id, finding.id, 'Balata değiştirildi', parts, clock);
  assert.throws(() => save(s, [{ ...usePart, quantity: before + 1 }]), /Yetersiz stok/);
  assert.throws(() => save(s, [usePart, usePart]), /bir kez/);
  assert.throws(() => recordStockMovement(s, tech, { ...usePart, kind: 'Çıkış', reason: 'Manuel çıkış' }), /yetki/i);
  assert.equal(s.jobs[0].inspections[0].repair, undefined);
  assert.equal(stockBalance(s, item.id), before);
  const saved = save(s);
  assert.equal(stockBalance(saved, item.id), before - 100);
  const movement = saved.stockMovements!.at(-1)!;
  assert.deepEqual({ kind: movement.kind, quantity: movement.quantity, jobId: movement.jobId }, { kind: 'Çıkış', quantity: 100, jobId: id });
  assert.equal(saved.jobs[0].inspections[0].repair?.parts?.[0].code, item.code);
  assert.throws(() => save(saved), /zaten/);
  const verified = recordInspectionRepair(saved, tech, id, finding.id, 'verify', 'Son kontrol tamamlandı', clock);
  assert.equal(stockBalance(verified, item.id), before - 100);
});

test('BK-01: aynı alan ve çakışan saatte yalnız bir randevu onaylanır; farklı alan ve bitişik saat serbesttir', () => {
  let s = requestAppointment(base(), advisor, slot, clock);
  assert.throws(() => requestAppointment(s, advisor, { ...slot, customerId: 'c2', vehicleId: 'v2', time: '09:30' }, clock), /boş servis alanı/);
  // Önceden kaydedilmiş çakışan taleplerde onay aşamasının koruması da sürer.
  s = { ...s, seq: { ...s.seq, appointment: s.seq.appointment + 1 }, appointments: [...s.appointments, { ...s.appointments[0], id: 'legacy-clash', no: 'R-legacy', customerId: 'c2', vehicleId: 'v2', time: '09:30' }] };
  s = confirmAppointment(s, advisor, s.appointments[0].id, clock);
  assert.throws(() => confirmAppointment(s, advisor, s.appointments[1].id, clock), /çakışma/);
  s = { ...s, appointments: s.appointments.map(a => a.id === 'legacy-clash' ? { ...a, status: 'İptal' } : a) };
  s = requestAppointment(s, advisor, { ...slot, customerId: 'c3', vehicleId: 'v3', time: '10:00' }, clock);
  assert.doesNotThrow(() => confirmAppointment(s, advisor, s.appointments[2].id, clock));
  s = requestAppointment(s, advisor, { ...slot, customerId: 'c5', vehicleId: 'v4', time: '09:30', resourceId: 'r2' }, clock);
  assert.doesNotThrow(() => confirmAppointment(s, advisor, s.appointments[3].id, clock));
});

test('randevu: mesai, öğle arası, kapalı gün ve geçmiş saat reddedilir; iptal kapasiteyi açar', () => {
  assert.throws(() => requestAppointment(base(), advisor, { ...slot, time: '08:30' }, clock), /çalışma saatleri/);
  assert.throws(() => requestAppointment(base(), advisor, { ...slot, time: '11:30' }, clock), /öğle/);
  assert.throws(() => requestAppointment(base(), advisor, { ...slot, date: '2099-01-05', time: '08:45' }, clock), /çalışma saatleri|Geçmiş/);
  assert.throws(() => requestAppointment(base(), advisor, { ...slot, date: '2099-01-11' }, clock), /çalışma günü/); // Pazar
  let s = requestAppointment(base(), advisor, slot, clock);
  s = confirmAppointment(s, advisor, s.appointments[0].id, clock);
  s = setAppointmentStatus(s, advisor, s.appointments[0].id, 'İptal', clock);
  s = requestAppointment(s, advisor, { ...slot, customerId: 'c2', vehicleId: 'v2' }, clock);
  assert.doesNotThrow(() => confirmAppointment(s, advisor, s.appointments[1].id, clock));
});

test('BK-02: aynı randevudan ikinci iş emri oluşmaz', () => {
  let s = requestAppointment(base(), advisor, slot, clock);
  const aid = s.appointments[0].id;
  s = confirmAppointment(s, advisor, aid, clock);
  s = setAppointmentStatus(s, advisor, aid, 'Geldi', clock);
  const input = { appointmentId: aid, customerId: 'c1', vehicleId: 'v1', serviceId: 's-maint', technicianId: 'u-t1', km: 90000, fuel: 4, complaint: 'Bakım zamanı', damages: [], belongings: '', customerAck: true, promisedAt: '2099-01-05T15:00:00Z' };
  s = openJob(s, advisor, input, clock);
  const again = openJob(s, advisor, input, clock);
  assert.equal(again.jobs.filter(j => j.appointmentId === aid).length, 1);
  assert.equal(again.appointments[0].status, 'İş emri açıldı');
});

test('BK-03: müşteri başka müşterinin aracına randevu alamaz, teklifine karar veremez; portal yalnız kendi kaydını döndürür', () => {
  assert.throws(() => requestAppointment(base(), mert, { ...slot }, clock), /kendi/);
  const { s, id } = withSentEstimate();
  assert.throws(() => decideEstimate(s, mert, id, s.jobs[0].estimates[0].id, 'Onaylandı', 'Portal', '', clock), /size ait değil/);
  const view = portalView(s, mert);
  assert.equal(view.jobs.length, 0);
  assert.ok(view.vehicles.every(v => v.customerId === 'c2'));
});

test('BK-04: iç notlar, puanlar ve taslak teklif gizli kalır; doğrulanmış tüm bulgular rapora girer', () => {
  let { s, id } = withSentEstimate();
  s = addInspection(s, tech, id, { item: 'Gizli kontrol', result: 'Uygun', note: '', customerVisible: false }, clock);
  s = addNote(s, advisor, { customerId: 'c1', category: 'Genel', text: 'İç not içeriği' }, clock);
  const view = portalView(s, ayse);
  const json = JSON.stringify(view);
  assert.ok(!json.includes('İç not içeriği'));
  assert.equal('notes' in view || 'evaluations' in view, false);
  assert.ok(view.jobs[0].inspections.every(i => i.customerVisible));
  assert.ok(view.jobs[0].estimates.every(e => e.status !== 'Taslak'));
});

test('BK-04: teknik ön değerlendirme kişisel bilgi almaz ve kesin teşhis üretmez', () => {
  const out = generateTechnicalDraft({ brand: 'Fiat', model: 'Egea', year: 2019, km: 120000, fuel: 'Dizel', complaint: 'Hararet yapıyor, antifriz eksiliyor', pastItems: [] });
  assert.ok(out.suggestions.some(s => s.item.includes('Soğutma')));
  assert.ok(out.suggestions.some(s => s.item.includes('Triger')));
  assert.match(out.explanation, /teşhis|muayene/);
});

test('BK-05: yeni sürüm gönderilince eski sürüm geçersizleşir ve eski sürüme karar verilemez', () => {
  let { s, id } = withSentEstimate();
  const v1 = s.jobs[0].estimates[0].id;
  s = createEstimateDraft(s, advisor, id, clock);
  s = upsertLine(s, advisor, id, { kind: 'Parça', code: 'X', name: 'Ek parça', unit: 'adet', qty: 100, unitPrice: 10000, discountPct: 0 });
  s = sendEstimate(s, advisor, id, clock);
  assert.equal(s.jobs[0].estimates[0].status, 'Geçersiz');
  assert.throws(() => decideEstimate(s, ayse, id, v1, 'Onaylandı', 'Portal', '', clock), /artık geçerli değil/);
  const v2 = s.jobs[0].estimates[1].id;
  s = decideEstimate(s, ayse, id, v2, 'Onaylandı', 'Portal', '', clock);
  assert.equal(s.jobs[0].status, 'İşlemde');
  assert.throws(() => upsertLine(s, advisor, id, { kind: 'Parça', code: 'Y', name: 'Değişiklik', unit: 'adet', qty: 100, unitPrice: 1, discountPct: 0 }), /taslak/);
});

test('onaysız işe başlanamaz; telefon onayı açıklama ister', () => {
  const { s, id } = withSentEstimate();
  assert.ok(!allowedMoves(s.jobs[0], advisor).includes('İşlemde'));
  assert.throws(() => moveJob(s, advisor, id, 'İşlemde', '', clock), /geçilemez/);
  assert.throws(() => decideEstimate(s, advisor, id, s.jobs[0].estimates[0].id, 'Onaylandı', 'Telefon', '', clock), /açıklama/);
});

test('BK-06: parça/işçilik, indirim, KDV ve bakiye kuruş doğruluğunda hesaplanır', () => {
  assert.equal(parseMoney('1.250,50'), 125050);
  assert.equal(parseMoney('0,1'), 10);
  assert.equal(parseMoney('19.99'), 1999);
  assert.equal(parseQty('1,5'), 150);
  assert.throws(() => parseMoney('12,345'), /ondalık/);
  assert.deepEqual(lineTotals({ qty: 150, unitPrice: 33333, discountPct: 10 }), { gross: 50000, discount: 5000, net: 45000 });
  const t = estimateTotals({ vatRate: 20, lines: [
    { id: '1', kind: 'Parça', code: '', name: 'A', unit: 'adet', qty: 300, unitPrice: 1999, discountPct: 0 },
    { id: '2', kind: 'İşçilik', code: '', name: 'B', unit: 'saat', qty: 125, unitPrice: 120000, discountPct: 15 },
  ] });
  assert.equal(t.parts, 5997);
  assert.equal(t.labor, 127500);
  assert.equal(t.subtotal, 133497);
  assert.equal(t.vat, 26699);
  assert.equal(t.total, 160196);
});

test('FR-09: aynı işlem anahtarıyla mükerrer tahsilat oluşmaz, bakiye aşılamaz', () => {
  let { s, id } = withSentEstimate();
  s = decideEstimate(s, ayse, id, s.jobs[0].estimates[0].id, 'Onaylandı', 'Portal', '', clock);
  const due = amountDue(s.jobs[0]);
  s = recordPayment(s, advisor, id, { key: 'k1', amount: 10000, method: 'Nakit', note: '' }, clock);
  s = recordPayment(s, advisor, id, { key: 'k1', amount: 10000, method: 'Nakit', note: '' }, clock);
  assert.equal(s.jobs[0].payments.length, 1);
  assert.equal(balance(s.jobs[0]), due - 10000);
  assert.throws(() => recordPayment(s, advisor, id, { key: 'k2', amount: due, method: 'Nakit', note: '' }, clock), /aşamaz/);
  assert.throws(() => recordPayment(s, tech, id, { key: 'k3', amount: 1, method: 'Nakit', note: '' }, clock), /yetki/);
});

test('BK-07: randevu → kabul → bulgu → teklif → onay → işlem → son kontrol → tahsilat → teslim → değerlendirme', () => {
  let s = requestAppointment(base(), ayse, { ...slot, source: 'Portal' }, clock);
  const aid = s.appointments[0].id;
  s = confirmAppointment(s, advisor, aid, clock);
  s = setAppointmentStatus(s, advisor, aid, 'Geldi', clock);
  s = openJob(s, advisor, { appointmentId: aid, customerId: 'c1', vehicleId: 'v1', serviceId: 's-maint', technicianId: 'u-t1', km: 90000, fuel: 5, complaint: 'Periyodik bakım', damages: [{ area: 'Kaput', kind: 'Çizik', note: '' }], belongings: '', customerAck: true, promisedAt: '2099-01-05T15:00:00Z' }, clock);
  const id = s.jobs[0].id;
  assert.throws(() => addInspection(s, otherTech, id, { item: 'Yağ', result: 'Uygun', note: '', customerVisible: true }, clock), /atanan/);
  s = addInspection(s, tech, id, { item: 'Motor yağı seviyesi', result: 'Takip edilmeli', note: '', customerVisible: true }, clock);
  assert.equal(s.jobs[0].status, 'İnceleniyor');
  s = createEstimateDraft(s, advisor, id, clock);
  assert.ok(s.jobs[0].estimates[0].lines.length > 0, 'hizmet türünden önerilen kalemler gelir');
  s = sendEstimate(s, advisor, id, clock);
  s = decideEstimate(s, ayse, id, s.jobs[0].estimates[0].id, 'Onaylandı', 'Portal', '', clock);
  s = moveJob(s, tech, id, 'Son kontrol', '', clock);
  assert.equal(moveJob(s, tech, id, 'Teslime hazır', '', clock).jobs.find(j=>j.id===id)!.status, 'Teslime hazır');
  s = moveJob(s, advisor, id, 'Teslime hazır', '', clock);
  assert.throws(() => deliverJob(s, advisor, id, { note: '', nextServiceDate: '2100-01-01', nextServiceKm: 105000, allowBalance: false }, clock), /bakiye/);
  s = recordPayment(s, advisor, id, { key: 'p', amount: balance(s.jobs[0]), method: 'Kredi kartı', note: '' }, clock);
  s = deliverJob(s, advisor, id, { note: 'Parçalar gösterildi', nextServiceDate: '2100-01-01', nextServiceKm: 105000, allowBalance: false }, clock);
  assert.equal(s.jobs[0].status, 'Teslim edildi');
  assert.equal(s.vehicles.find(v => v.id === 'v1')!.nextServiceKm, 105000);
  s = evaluateVisit(s, advisor, { jobId: id, punctuality: 5, payment: 5, communication: 4, reason: 'Sorunsuz ziyaret' }, clock);
  s = evaluateVisit(s, advisor, { jobId: id, punctuality: 4, payment: 5, communication: 4, reason: 'Güncellendi' }, clock);
  assert.equal(s.evaluations.filter(e => e.jobId === id).length, 1);
  assert.ok(s.jobs[0].history.length >= 6 && s.jobs[0].history.every(h => h.by && h.at));
});

test('kabul kuralları: kilometre geriye gidemez, açık iş emri varken ikinci kabul açılamaz', () => {
  const s0 = base();
  assert.throws(() => openJob(s0, advisor, { customerId: 'c1', vehicleId: 'v1', serviceId: 's-maint', technicianId: 'u-t1', km: 100, fuel: 4, complaint: 'Bakım zamanı', damages: [], belongings: '', customerAck: true, promisedAt: '2099-01-05T15:00:00Z' }, clock), /düşük olamaz/);
  const s = walkIn(s0);
  assert.throws(() => walkIn(s), /kapanmamış/);
});

test('rol yetkileri: teknisyen müşteri/fiyat işlemi yapamaz, danışman ayar değiştiremez', () => {
  assert.equal(can(tech, 'note.read'), false);
  assert.equal(can(tech, 'estimate.write'), false);
  assert.equal(can(advisor, 'settings.write'), false);
  assert.throws(() => addCustomer(base(), tech, { kind: 'Bireysel', name: 'Deniz Test', phone: '0555 123 45 67', email: '', address: '', taxNo: '', preference: 'Telefon', consent: true }), /yetki/);
  assert.throws(() => addNote(base(), tech, { customerId: 'c1', category: 'Genel', text: 'deneme notu' }), /yetki/);
});

test('müşteri ve araç doğrulamaları', () => {
  const s = base();
  assert.throws(() => addCustomer(s, advisor, { kind: 'Bireysel', name: 'Deniz Test', phone: '0555 123 45 67', email: '', address: '', taxNo: '', preference: 'Telefon', consent: false }), /KVKK/);
  assert.throws(() => addCustomer(s, advisor, { kind: 'Kurumsal', name: 'Test A.Ş.', phone: '0555 123 45 67', email: '', address: '', taxNo: '', preference: 'Telefon', consent: true }), /vergi/);
  const next = addCustomer(s, advisor, { kind: 'Bireysel', name: 'Deniz Test', phone: '0555 123 45 67', email: '', address: '', taxNo: '', preference: 'Telefon', consent: true });
  assert.equal(next.customers.at(-1)!.no, 'M-0009');
  assert.throws(() => addVehicle(s, advisor, { customerId: 'c1', plate: '58 ad 240', brand: 'VW', model: 'Golf', year: 2020, km: 100, vin: '', fuel: 'Benzin', transmission: 'Manuel', color: '' }), /plaka/);
  assert.throws(() => addVehicle(s, advisor, { customerId: 'c1', plate: '34 XY 99', brand: 'VW', model: 'Golf', year: 2020, km: 100, vin: 'ABC', fuel: 'Benzin', transmission: 'Manuel', color: '' }), /Şasi/);
});

test('müşteri: farklı telefon yazımları ekleme ve güncellemede mükerrer kayıt oluşturamaz', () => {
  const phones = ['0532 123 45 67', '+90 532 1234567', '5321234567', '0(532)123-45-67'];
  const input = { kind: 'Bireysel' as const, name: 'Deniz Test', phone: '', email: '', address: '', taxNo: '', preference: 'Telefon' as const, consent: true };
  for (const storedPhone of phones) {
    const s = addCustomer({ ...base(), customers: [] }, advisor, { ...input, phone: storedPhone }, clock);
    const customer = s.customers[0];
    assert.equal(customer.phone, storedPhone);
    const withOther = addCustomer(s, advisor, { ...input, phone: '0532 123 45 68' }, clock);
    const other = withOther.customers[1];
    for (const phone of phones) {
      assert.throws(() => addCustomer(s, advisor, { ...input, phone }, clock), /Bu telefon numarasıyla kayıtlı bir müşteri var/);
      assert.throws(() => updateCustomer(withOther, advisor, other.id, { ...input, phone }), /Bu telefon numarasıyla kayıtlı bir müşteri var/);
      const updated = updateCustomer(withOther, advisor, customer.id, { ...input, phone });
      assert.equal(updated.customers[0].phone, phone);
      assert.equal(updated.customers[1].phone, other.phone);
      assert.equal(withOther.customers[0].phone, storedPhone);
    }
    const updated = updateCustomer(withOther, advisor, other.id, { ...input, phone: '+90 532 1234569' });
    assert.equal(updated.customers[1].phone, '+90 532 1234569');
  }
});

test('örnek veri tutarlıdır: açık iş emri olan araçlarda tekrar yok, bekleyen teklif portalda görünür', () => {
  const s = seed();
  const open = s.jobs.filter(j => !['Teslim edildi', 'İptal'].includes(j.status));
  assert.equal(new Set(open.map(j => j.vehicleId)).size, open.length);
  const view = portalView(s, ayse);
  assert.ok(view.jobs.some(j => j.estimates.at(-1)?.status === 'Gönderildi'));
});

test('kontrol sonucu sonradan düzeltilir, onarım korunur, düzeltme geçmişe yazılır',()=>{
 let s=walkIn(base());const id=s.jobs[0].id;
 s=addInspection(s,tech,id,{item:'Fren hidroliği',result:'Takip edilmeli',note:'Kontrolde seviye düşük',customerVisible:true},clock);
 const check=s.jobs[0].inspections[0];s=recordInspectionRepair(s,tech,id,check.id,'repair','Hidrolik yenilendi',clock);
 const repair=s.jobs[0].inspections[0].repair;
 s=updateInspectionResult(s,tech,id,check.id,'Uygun','Onarım sonrası seviye normal','',clock);
 assert.deepEqual(s.jobs[0].inspections[0].repair,repair);assert.equal(s.jobs[0].inspections[0].result,'Uygun');assert.match(s.jobs[0].history.at(-1)!.note,/Takip edilmeli → Uygun/);
 s=updateInspectionResult(s,tech,id,check.id,'Takip edilmeli','Yeniden gözlem gerekiyor','',clock);assert.equal(s.jobs[0].inspections[0].result,'Takip edilmeli');
 assert.throws(()=>updateInspectionResult(s,otherTech,id,check.id,'Acil','Kontrol edildi','',clock),/atanan/);
 assert.throws(()=>updateInspectionResult(s,ayse,id,check.id,'Acil','Kontrol edildi','',clock),/yetkiniz/);
 const closed={...s,jobs:s.jobs.map(j=>({...j,status:'Teslim edildi' as const}))};assert.throws(()=>updateInspectionResult(closed,tech,id,check.id,'Acil','Kontrol edildi','',clock),/Kapanmış/);
});
