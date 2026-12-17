import test from 'node:test';
import assert from 'node:assert/strict';
import { seed } from '../lib/seed';
import { amountDue, amountPaid, approvedEstimate, balance, decideEstimate, insuranceBalances, recordPayment, saveInsuranceClaim } from '../lib/rules';
import { visibleState, staleConflict } from '../lib/server/service';
import { flattenState, readRelationalState } from '../lib/server/repository';
import { validCommand } from '../lib/server/validation';
import { guardsFor } from '../lib/entity-guard';
import type { Actor, InsuranceInput, State } from '../lib/types';
const actor: Actor = { userId: 'u-admin', name: 'Hasan Emre', role: 'admin' };
const clock = new Date('2026-12-18T09:00:00Z');
function base() {
  const state = seed(clock);
  const job = state.jobs.find(j => j.status === 'İşlemde' && approvedEstimate(j))!;
  assert.ok(job);
  job.payments = [];
  return { state, id: job.id, total: amountDue(job) };
}
function input(amount: number, overrides: Partial<InsuranceInput> = {}): InsuranceInput {
  return { kind: 'Kasko', status: 'Onaylandı', insurer: 'Örnek Sigorta', policyNo: 'GIZLI-POLICE', claimNo: 'GIZLI-DOSYA', incidentDate: '2026-12-17', expert: 'Gizli Eksper', approvalReference: 'GIZLI-ONAY', approvedAmount: amount, documents: ['Ruhsat'], note: 'Gizli dosya açıklaması', ...overrides };
}
function payment(state: State, id: string, amount: number, payer: 'Müşteri' | 'Sigorta' = 'Müşteri', key = crypto.randomUUID()) {
  return recordPayment(state, actor, id, { key, amount, payer, method: 'Havale/EFT', note: 'Test tahsilatı' }, clock);
}

test('sigorta onayı alınan para sayılmaz; müşteri ve sigorta alacakları toplam bakiyeyi verir', () => {
  const { state, id, total } = base();
  const covered = Math.floor(total * 0.8);
  let s = saveInsuranceClaim(state, actor, id, input(covered), clock);
  assert.equal(amountPaid(s.jobs.find(j => j.id === id)!), 0);
  assert.equal(balance(s.jobs.find(j => j.id === id)!), total);
  s = payment(s, id, total - covered);
  s = payment(s, id, Math.floor(covered / 2), 'Sigorta');
  const job = s.jobs.find(j => j.id === id)!, sums = insuranceBalances(job);
  assert.equal(sums.customerRemaining, 0);
  assert.equal(sums.insuranceRemaining, covered - Math.floor(covered / 2));
  assert.equal(sums.customerRemaining + sums.insuranceRemaining, balance(job));
  assert.equal(sums.needsReview, false);
});

test('her ödeyenin payını aşan tahsilat ve onaysız sigorta ödemesi reddedilir', () => {
  const { state, id, total } = base();
  assert.throws(() => payment(state, id, 100, 'Sigorta'), /şirket onayı/);
  const s = saveInsuranceClaim(state, actor, id, input(total - 100), clock);
  assert.throws(() => payment(s, id, 101), /müşteriden kalan/);
  assert.throws(() => payment(s, id, total - 99, 'Sigorta'), /sigortadan kalan/);
  const done = payment(payment(s, id, 100), id, total - 100, 'Sigorta', 'same-key');
  assert.equal(balance(done.jobs.find(j => j.id === id)!), 0);
  assert.deepEqual(payment(done, id, total - 100, 'Sigorta', 'same-key'), done);
});

test('eski müşteri tahsilatları korunur; aynı tutar ayrıca sigortaya atanamaz', () => {
  const { state, id, total } = base();
  const paid = recordPayment(state, actor, id, { key: 'legacy', amount: 100, method: 'Nakit', note: '' });
  assert.throws(() => saveInsuranceClaim(paid, actor, id, input(total), clock), /müşteri tahsilatı/);
  const s = saveInsuranceClaim(paid, actor, id, input(total - 100), clock);
  assert.equal(insuranceBalances(s.jobs.find(j => j.id === id)!).customerPaid, 100);
});

test('ödenmiş sigorta payı azaltılamaz veya başka şirkete/dosyaya taşınamaz', () => {
  const { state, id, total } = base();
  const s = payment(saveInsuranceClaim(state, actor, id, input(total), clock), id, 100, 'Sigorta');
  assert.throws(() => saveInsuranceClaim(s, actor, id, input(99), clock), /sigorta tahsilatı/);
  assert.throws(() => saveInsuranceClaim(s, actor, id, input(0, { status: 'Reddedildi' }), clock), /sigorta tahsilatı/);
  assert.throws(() => saveInsuranceClaim(s, actor, id, input(total, { insurer: 'Diğer Sigorta' }), clock), /kimliği değiştirilemez/);
});

test('dosya tarihleri, evraklar, tutarlar ve şirket onay referansı sunucuda doğrulanır', () => {
  const { state, id, total } = base();
  for (const overrides of [{ approvedAmount: total + 1 }, { approvedAmount: 1.2 }, { claimNo: '' }, { approvalReference: '' }, { incidentDate: '2026-02-30' }, { incidentDate: '2027-01-01' }, { documents: ['Bilinmeyen belge'] }, { documents: ['Ruhsat', 'Ruhsat'] }]) {
    assert.throws(() => saveInsuranceClaim(state, actor, id, input(total, overrides), clock));
  }
  assert.throws(() => saveInsuranceClaim(state, actor, id, input(total, { status: 'Eksper bekleniyor' }), clock), /0 olmalı/);
  const draft = saveInsuranceClaim(state, actor, id, input(0, { status: 'Eksper bekleniyor', claimNo: '', approvalReference: '' }), clock);
  assert.equal(insuranceBalances(draft.jobs.find(j => j.id === id)!).customerRemaining, total);
});

test('servis teklifi onaylanmadan dosya açılabilir, sigorta payı kesinleştirilemez', () => {
  const { state, id } = base();
  const job = state.jobs.find(j => j.id === id)!; job.estimates = [];
  assert.throws(() => saveInsuranceClaim(state, actor, id, input(100), clock), /servis teklifi/);
  assert.ok(saveInsuranceClaim(state, actor, id, input(0, { status: 'Dosya hazırlanıyor' }), clock));
});

test('yeni teklif sürümü sigorta tahsilatından önce şirket onayının teyidini gerektirir', () => {
  const { state, id, total } = base();
  let s = saveInsuranceClaim(state, actor, id, input(total - 100), clock);
  const job = s.jobs.find(j => j.id === id)!;
  const previous = approvedEstimate(job)!;
  job.estimates.push({ ...structuredClone(previous), id: 'new-version', version: previous.version + 1, status: 'Gönderildi' });
  s = decideEstimate(s, actor, id, 'new-version', 'Onaylandı', 'Şube', 'Yeni kapsam teyit edildi', clock);
  assert.equal(insuranceBalances(s.jobs.find(j => j.id === id)!).needsReview, true);
  assert.throws(() => payment(s, id, 100, 'Sigorta'), /güncel teklife/);
  s = saveInsuranceClaim(s, actor, id, input(total - 100, { approvalReference: 'Yeni onay' }), clock);
  assert.equal(insuranceBalances(s.jobs.find(j => j.id === id)!).needsReview, false);
  assert.ok(payment(s, id, 100, 'Sigorta'));
});

test('yeni teklif onayı mevcut tahsilat ve taahhütleri karşılamalıdır', () => {
  const { state, id, total } = base();
  const s = saveInsuranceClaim(state, actor, id, input(total), clock);
  const job = s.jobs.find(j => j.id === id)!, previous = approvedEstimate(job)!;
  job.estimates.push({ ...structuredClone(previous), id: 'cheap-version', version: previous.version + 1, status: 'Gönderildi', lines: previous.lines.map(line => ({ ...line, unitPrice: 1 })) });
  assert.throws(() => decideEstimate(s, actor, id, 'cheap-version', 'Onaylandı', 'Şube', 'Yeni kapsam teyit edildi', clock), /sigorta payı/);
});

test('müşteri kendi mali özetini görür; iç dosya bilgileri ve teknisyen erişimi kapalıdır', () => {
  const { state, id, total } = base();
  const s = saveInsuranceClaim(state, actor, id, input(total - 100), clock);
  const job = s.jobs.find(j => j.id === id)!;
  const customer = visibleState(s, { role: 'customer', customerId: job.customerId, userId: 'customer', name: 'Müşteri' });
  const claim = customer.jobs.find(j => j.id === id)!.insurance!;
  assert.equal(claim.approvedAmount, total - 100);
  for (const field of ['policyNo', 'claimNo', 'expert', 'approvalReference', 'note', 'updatedBy'] as const) assert.equal(claim[field], '');
  const technician = visibleState(s, { role: 'technician', userId: job.technicianId, name: 'Teknisyen' });
  assert.equal(technician.jobs.find(j => j.id === id)!.insurance, undefined);
  assert.throws(() => saveInsuranceClaim(s, { role: 'technician', userId: job.technicianId, name: 'Teknisyen' }, id, input(total), clock), /yetkiniz/);
  assert.throws(() => saveInsuranceClaim(s, { role: 'customer', userId: 'x', customerId: job.customerId, name: 'Müşteri' }, id, input(total), clock), /yetkiniz/);
});

test('API güvenilen alan enjeksiyonunu reddeder ve eşzamanlı dosya güncellemesi çakışır', () => {
  const { state, id, total } = base();
  const command = { name: 'saveInsuranceClaim' as const, args: [id, input(total)] };
  assert.equal(validCommand(command), true);
  assert.equal(validCommand({ ...command, args: [id, { ...input(total), updatedBy: 'Başka kullanıcı' }] }), false);
  const guards = guardsFor([command], state);
  assert.equal(staleConflict(command, guards, state), null);
  const next = saveInsuranceClaim(state, actor, id, input(total), clock);
  assert.match(staleConflict(command, guards, next)!, /bu arada/);
});

test('sigorta dosyası ve ödeyen bilgisi ayrı ilişkisel kayıtlarda kalıcıdır', async () => {
  const { state, id, total } = base();
  const s = payment(saveInsuranceClaim(state, actor, id, input(total), clock), id, 100, 'Sigorta');
  const rows = flattenState(s);
  assert.equal(rows.insurance_claims.length, 1);
  assert.equal(rows.insurance_claims[0].approved_amount, total);
  assert.equal(rows.payments.find(p => p.job_id === id)!.payer, 'Sigorta');
  const control = { revision: 42, seq_customer: s.seq.customer, seq_appointment: s.seq.appointment, seq_job: s.seq.job };
  const fake = { query: async () => ({ rows: [{ data: { ...rows, control } }] }) };
  const restored = await readRelationalState(fake as any);
  const job = restored.state.jobs.find(j => j.id === id)!;
  assert.deepEqual(job.insurance, s.jobs.find(j => j.id === id)!.insurance);
  assert.equal(job.payments[0].payer, 'Sigorta');
  assert.deepEqual(insuranceBalances(job), insuranceBalances(s.jobs.find(j => j.id === id)!));
});
