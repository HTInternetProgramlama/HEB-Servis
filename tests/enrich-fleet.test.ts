import test from 'node:test';
import assert from 'node:assert/strict';
import { enrichFleet, fleetAdditions } from '../scripts/enrich-fleet';
import { seed } from '../lib/seed';
import * as rules from '../lib/rules';
import { deliveryCounts } from '../lib/delivery';
import { findVehicleMedia } from '../lib/vehicle-media';
import { normalizePlate, today, addDays } from '../lib/format';

const clock = new Date('2026-11-30T09:00:00+03:00');
const before = seed(clock);
const snapshot = structuredClone(before);
const after = enrichFleet(before, clock);
const newJobs = after.jobs.filter(j => !before.jobs.some(b => b.id === j.id));
const newVehicles = after.vehicles.filter(v => !before.vehicles.some(b => b.id === v.id));
const newCustomers = after.customers.filter(c => !before.customers.some(b => b.id === c.id));
const newAppointments = after.appointments.filter(a => !before.appointments.some(b => b.id === a.id));

test('filo demosu: hedef sayılar, kurgusal müşteriler ve desteklenen araç görselleri', () => {
  assert.deepEqual(fleetAdditions(before, after), { customers: 30, vehicles: 45, jobs: 74, appointments: 28, evaluations: 20, notes: 20, reminders: 12, stockItems: 3, stockMovements: 15, technicianAwards: 3 });
  assert.deepEqual(before, snapshot, 'girdi ve mevcut kayıtlar değişmez');
  assert.ok(newCustomers.every(c => c.consent && /^[^@]+@[^@]+\.test$/.test(c.email)));
  assert.equal(newCustomers.filter(c => c.kind === 'Kurumsal').length, 5);
  for (const v of newVehicles) {
    assert.ok(findVehicleMedia(v), `${v.brand} ${v.model} ${v.year}`);
    assert.ok(newCustomers.some(c => c.id === v.customerId));
    assert.match(v.plate, /^\d{2}[A-Z]{1,3}\d{2,5}$/);
  }
  assert.ok(new Set(newVehicles.map(v => v.fuel)).size >= 3);
  for (const list of [after.customers, after.vehicles, after.jobs, after.appointments, after.notes, after.evaluations, after.reminders, after.stockItems!, after.stockMovements!, after.technicianAwards!]) assert.equal(new Set(list.map(v => v.id)).size, list.length);
  for (const list of [after.customers, after.jobs, after.appointments]) assert.equal(new Set(list.map(v => v.no)).size, list.length);
  assert.equal(new Set(after.vehicles.map(v => normalizePlate(v.plate))).size, after.vehicles.length);
  const nestedIds = newJobs.flatMap(j => [...j.inspections, ...j.estimates, ...j.estimates.flatMap(e => e.lines), ...j.payments].map(v => v.id));
  assert.equal(new Set(nestedIds).size, nestedIds.length);
  const existingIds = new Set(before.jobs.flatMap(j => [...j.inspections, ...j.estimates, ...j.estimates.flatMap(e => e.lines), ...j.payments].map(v => v.id)));
  assert.ok(nestedIds.every(k => !existingIds.has(k)));
});

test('filo demosu: teslim, tahsilat, aşamalar, zaman ve referans bütünlüğü', () => {
  const delivered = newJobs.filter(j => j.status === 'Teslim edildi');
  const open = newJobs.filter(j => j.status !== 'Teslim edildi');
  assert.equal(delivered.length, 60);
  assert.equal(open.length, 14);
  assert.equal(new Set(open.map(j => j.vehicleId)).size, 14);
  assert.equal(new Set(open.map(j => j.status)).size, 7);
  const counts = deliveryCounts(open, clock.getTime());
  assert.equal(counts.urgent, 4);
  assert.ok(counts.late >= 2 && counts.risk >= 2 && counts.dueToday >= 2);
  for (const j of delivered) {
    const e = rules.approvedEstimate(j);
    assert.ok(e && e.decision && e.lines.length);
    assert.equal(rules.balance(j), 0);
    assert.ok(j.payments.length);
    assert.ok(j.createdAt >= new Date(clock.getTime() - 60 * 86400000).toISOString());
    assert.ok(j.deliveredAt! < clock.toISOString());
    assert.equal(j.history.at(-1)!.status, 'Teslim edildi');
    assert.ok(j.history.every((h, i) => i === 0 || h.at >= j.history[i - 1].at));
    assert.ok(e.lines.every(l => after.catalog.some(c => c.code === l.code)));
  }
  for (const j of newJobs) {
    assert.ok(after.vehicles.some(v => v.id === j.vehicleId && v.customerId === j.customerId && v.km >= j.intake.km));
    assert.ok(after.users.some(u => u.id === j.technicianId && u.role === 'technician'));
  }
  assert.ok(after.stockItems!.every(v => rules.stockBalance(after, v.id) >= 0));
  assert.ok(after.notes.filter(n => !before.notes.some(b => b.id === n.id)).every(n => newJobs.some(j => j.id === n.jobId && j.customerId === n.customerId)));
});

test('filo demosu: gelecek 14 gün randevuları mesaiye uygun ve çakışmasız', () => {
  for (const a of newAppointments) {
    assert.ok(a.date > today(clock) && a.date <= addDays(today(clock), 14));
    assert.equal(a.status, 'Onaylı');
    assert.doesNotThrow(() => rules.validateSlot(after.settings, a, clock));
    assert.equal(rules.findClash(after, a), undefined);
    assert.equal(after.appointments.filter(b => b.vehicleId === a.vehicleId && b.date === a.date && ['Bekliyor', 'Onaylı'].includes(b.status)).length, 1);
  }
});

test('filo demosu: aynı gün/ertesi gün/haftalar sonra tekrar çoğaltmaz, mevcut kayıtları korur', () => {
  for (const days of [0, 1, 21]) assert.deepEqual(enrichFleet(after, new Date(clock.getTime() + days * 86400000)), after);
  assert.deepEqual(enrichFleet(before, clock), after, 'aynı girdiden aynı çıktı üretilir');
  for (const k of ['customers', 'vehicles', 'jobs', 'appointments', 'notes', 'evaluations', 'reminders'] as const) {
    for (const row of before[k]) assert.deepEqual(after[k].find(v => v.id === row.id), row);
  }
  const unsafe = structuredClone(after);
  unsafe.customers.find(c => c.id === newCustomers[0].id)!.email = 'gercek@example.com';
  assert.throws(() => enrichFleet(unsafe, clock), /gerçek müşteriye/);
});
