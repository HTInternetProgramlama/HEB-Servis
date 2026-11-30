import test from 'node:test';
import assert from 'node:assert/strict';
import { seed } from '../lib/seed';
import { technicianPerformance, technicianOverview, periodStart, isOnTime } from '../lib/technician-performance';
import { visibleState } from '../lib/server/service';
import type { Job, State, Evaluation } from '../lib/types';

const clock = new Date('2026-11-30T12:00:00+03:00');
function base(): State { const s = seed(clock); return { ...s, jobs: [], evaluations: [], technicianAwards: [] }; }
const techs = base().users.filter(u => u.role === 'technician');
function job(id: string, patch: Partial<Job> = {}): Job {
  return { ...seed(clock).jobs[0], id, technicianId: techs[0].id, status: 'Teslim edildi', priority: 'Normal', createdAt: '2026-11-01T08:00:00+03:00', promisedAt: '2026-11-15T14:00:00+03:00', deliveredAt: '2026-11-15T14:30:00+03:00', inspections: [], ...patch };
}
function evaluation(jobId: string): Evaluation { return { id: 'ev-' + jobId, customerId: 'c1', jobId, punctuality: 5, payment: 5, communication: 5, reason: 'GİZLİ müşteri ziyaret gerekçesi', by: 'Yönetici', at: '2026-11-16T12:00:00+03:00' }; }

test('performans: İstanbul dönem sınırları ve tam 30 dakika tolerans', () => {
  assert.equal(new Date(periodStart('month', clock)).toISOString(), '2026-10-31T21:00:00.000Z');
  assert.equal(new Date(periodStart('quarter', clock)).toISOString(), '2026-09-30T21:00:00.000Z');
  assert.equal(periodStart('30days', clock), clock.getTime() - 30 * 86400000);
  assert.equal(periodStart('all', clock), -Infinity);
  assert.equal(isOnTime(job('a')), true);
  assert.equal(isOnTime(job('b', { deliveredAt: '2026-11-15T14:30:00.001+03:00' })), false);
  assert.equal(isOnTime(job('c', { deliveredAt: undefined })), false);
  assert.equal(isOnTime(job('d', { promisedAt: 'invalid' })), false);
});

test('performans: bileşenler, fotoğraf, acil başarı, boş ziyaret referansı ve iş yükü', () => {
  const s = base();
  s.jobs = [job('a', { priority: 'Acil', inspections: [{ id: 'i1', item: 'Fren', result: 'Uygun', note: '', customerVisible: true, photoPath: 'private/x', source: 'Teknisyen', by: 'T', at: '2026-11-14T09:00:00Z' }] }), job('b', { deliveredAt: '2026-11-15T15:00:00+03:00' }), job('open', { status: 'İşlemde', deliveredAt: undefined }), job('cancelled', { status: 'İptal' })];
  s.evaluations = [evaluation('a'), evaluation(''), evaluation('missing')];
  const snapshot = structuredClone(s);
  const r = technicianPerformance(s, 'month', clock).find(r => r.id === techs[0].id)!;
  assert.equal(r.delivered, 2); assert.equal(r.onTimeRate, 0.5);
  assert.equal(r.reviewAverage, 5); assert.equal(r.reviews, 1); assert.equal(r.fiveStars, 1);
  assert.equal(r.findings, 1); assert.equal(r.photos, 1);
  assert.equal(r.urgentDelivered, 1); assert.equal(r.urgentOnTime, 1); assert.equal(r.workload, 1);
  assert.equal(r.score, 47.9); // 2.4 + 15 + 20 + .5 + 10
  assert.equal(r.remaining, 23);
  assert.deepEqual(s, snapshot);
  const empty = technicianPerformance(base(), 'all', clock)[0];
  assert.equal(empty.score, 0); assert.equal(empty.onTimeRate, null); assert.equal(empty.reviewAverage, null); assert.equal(empty.lastAwardDays, null);
});

test('performans: tarihe göre seri, hedefler, tekrarlı rozet ve son ödül', () => {
  const s = base();
  s.jobs = Array.from({ length: 26 }, (_, i) => job(String(i), { deliveredAt: `2026-11-${String(i + 1).padStart(2, '0')}T14:00:00+03:00`, promisedAt: `2026-11-${String(i + 1).padStart(2, '0')}T${i === 12 ? '12' : '14'}:00:00+03:00` })).reverse();
  s.technicianAwards = [0, 1, 2].map(i => ({ id: String(i), technicianId: techs[0].id, badge: 'Dakiklik', title: 'Takdir', reason: 'Düzenli teslim', reward: '', at: `2026-11-${27 + i}T12:00:00+03:00`, by: 'Yönetici' }));
  const r = technicianPerformance(s, 'month', clock)[0];
  assert.equal(r.currentStreak, 13); assert.equal(r.longestStreak, 13);
  assert.equal(r.nextMilestone, 50); assert.equal(r.remaining, 24);
  assert.equal(r.badges.Dakiklik, 3); assert.equal(r.lastAwardDays, 1);
});

test('performans: geçmiş/future kayıtlar döneme girmez, aylık kazanan ve eşitlik', () => {
  const s = base();
  s.jobs = [job('oct', { deliveredAt: '2026-10-10T12:00:00+03:00', promisedAt: '2026-10-10T12:00:00+03:00' }), job('future', { deliveredAt: '2026-12-01T12:00:00+03:00' }), job('nov', { technicianId: techs[1].id })];
  assert.equal(technicianPerformance(s, 'month', clock).find(r => r.id === techs[0].id)!.delivered, 0);
  const overview = technicianOverview(s, techs[0].id, clock);
  assert.equal(overview.winners.find(w => w.month === '2026-11')!.id, techs[1].id);
  assert.equal(overview.winners.find(w => w.month === '2026-10')!.id, techs[0].id);
  assert.equal(overview.periods.month.standings.find(r => r.id !== techs[0].id)!.onTimeRate, null);
});

test('performans: teknisyen yanıtı yalnız kendi ayrıntısını ve güvenli ekip özetini taşır', () => {
  const s = base();
  s.jobs = [job('own'), job('other', { technicianId: techs[1].id })];
  s.evaluations = [evaluation('own'), evaluation('other')];
  const view = visibleState(s, { userId: techs[0].id, name: techs[0].name, role: 'technician' });
  assert.deepEqual(view.jobs.map(j => j.id), ['own']);
  assert.equal(view.evaluations.length, 0);
  assert.equal(view.technicianPerformance!.periods.all.own!.id, techs[0].id);
  const other = view.technicianPerformance!.periods.all.standings.find(r => r.id === techs[1].id)!;
  assert.deepEqual(Object.keys(other).sort(), ['badges', 'id', 'name', 'onTimeRate', 'rank', 'score']);
  const summary = JSON.stringify(view.technicianPerformance);
  for (const forbidden of ['GİZLİ', 'customerId', 'payments', 'unitPrice', 'reason', 'photoPath', 'email']) assert.equal(summary.includes(forbidden), false);
});

test('performans: eşit puanda daha yüksek zamanında oran öne geçer', () => {
  const s = base();
  s.jobs = [
    ...Array.from({ length: 25 }, (_, i) => job(`late-${i}`, { deliveredAt: '2026-11-15T16:00:00+03:00' })),
    ...Array.from({ length: 5 }, (_, i) => job(`ontime-${i}`, { technicianId: techs[1].id })),
  ];
  s.evaluations = [evaluation('late-0'), evaluation('late-1')].map((e, i) => ({ ...e, punctuality: i + 1, payment: i + 1, communication: i + 1 }));
  const rows = technicianPerformance(s, 'month', clock);
  assert.equal(rows[0].score, 36); assert.equal(rows[1].score, 36);
  assert.equal(rows[0].id, techs[1].id); assert.equal(rows[0].onTimeRate, 1);
});
