/** Fictional fleet only. Dry-run by default; IDs do not depend on the execution date. */
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { loadConfig } from './env';
import { db, readState, transaction, writeState, } from '../lib/server/database';
import { stableUuid } from '../lib/server/repository';
import { seed } from '../lib/seed';
import * as rules from '../lib/rules';
import { addDays, minutes, today, weekday } from '../lib/format';
import { dayLoad, resourceFree } from '../lib/capacity';
import { deliveryCounts } from '../lib/delivery';
import { vehicleMedia } from '../lib/vehicle-media';
import type { Actor, Job, JobStatus, State } from '../lib/types';

const demoEmail = (email: string) => /^[^\s@]+@[^\s@]+\.test$/i.test(email);
const names = ['Elif Yıldız', 'Burak Şahin', 'Zeynep Aydın', 'Emre Çelik', 'Selin Koç', 'Onur Arslan', 'Derya Güneş', 'Kerem Aksoy', 'Ece Tekin', 'Tolga Yalçın', 'İrem Kılıç', 'Oğuz Karaca', 'Büşra Eren', 'Can Polat', 'Seda Bulut', 'Umut Özdemir', 'Deniz Kurt', 'Pelin Taş', 'Murat Sezer', 'Aslı Doğan', 'Barış Acar', 'Ceren Tunç', 'Hakan Demir', 'Gizem Ersoy', 'Yasemin Uçar', 'Kuzey Lojistik Ltd.', 'Yıldız Gıda Ltd.', 'Sivas Teknik A.Ş.', 'Güneş İnşaat Ltd.', 'Anadolu Dağıtım A.Ş.'];
const stages: JobStatus[] = ['Kabul edildi', 'İnceleniyor', 'Onay bekliyor', 'İşlemde', 'Parça bekliyor', 'Son kontrol', 'Teslime hazır'];

export function enrichFleet(before: State, clock = new Date(), expansion = false): State {
  const batch = expansion ? 'heb-fleet-expansion' : 'heb-fleet-v1';
  const id = (key: string) => stableUuid(`${batch}:${key}`);
  const historicalCount = 60;
  let s = structuredClone(before);
  const admin = s.users.find(u => u.active && u.role === 'admin');
  const techs = s.users.filter(u => u.active && u.role === 'technician');
  assert.ok(admin && techs.length, 'Etkin yönetici ve teknisyen gerekli.');
  const actor: Actor = { userId: admin.id, name: admin.name, role: 'admin' };
  const services = s.settings.services.filter(sv => sv.catalogIds.some(k => s.catalog.some(c => c.id === k && c.active && c.unitPrice > 0)));
  assert.ok(services.length, 'Fiyatlı katalog kalemi içeren hizmet gerekli.');
  const day = today(clock);
  const at = (date: string, time: string) => new Date(`${date}T${time}:00+03:00`);
  const created = at(addDays(day, -60), '08:30');
  // Convert only newly generated rule IDs; never rewrite existing rows.
  function stableJob(job: Job, key: string): Job {
    return { ...job, id: id(key), inspections: job.inspections.map((v, i) => ({ ...v, id: id(`${key}:inspection:${i}`) })),
      estimates: job.estimates.map((e, i) => ({ ...e, id: id(`${key}:estimate:${i}`), lines: e.lines.map((l, k) => ({ ...l, id: id(`${key}:line:${i}:${k}`) })) })),
      payments: job.payments.map((v, i) => ({ ...v, id: id(`${key}:payment:${i}`) })) };
  }
  for (let i = 0; i < 30; i++) {
    const customerId = id(`customer:${i}`);
    const existing = s.customers.find(c => c.id === customerId);
    if (existing) { assert.ok(demoEmail(existing.email), 'Demo kimliği gerçek müşteriye ait; işlem durduruldu.'); continue; }
    s = rules.addCustomer(s, actor, { kind: i >= 25 ? 'Kurumsal' : 'Bireysel', name: names[i], phone: `0500${String((expansion ? 7100000 : 7000000) + i)}`, email: `filo${i + 1}@${expansion ? 'genisletme.' : ''}filo.test`, address: 'Kurgusal demo adresi, Sivas', taxNo: i >= 25 ? String((expansion ? 9000000100 : 9000000000) + i) : '', preference: (['Telefon', 'SMS', 'E-posta'] as const)[i % 3], consent: true }, created);
    s.customers.at(-1)!.id = customerId;
  }
  for (let i = 0; i < 45; i++) {
    const vehicleId = id(`vehicle:${i}`);
    if (s.vehicles.some(v => v.id === vehicleId)) continue;
    const media = vehicleMedia[i % vehicleMedia.length];
    let plateNumber = 100 + i;
    while (s.vehicles.some(v => v.plate.replace(/\s/g, '') === `58FLE${plateNumber}`)) plateNumber++;
    s = rules.addVehicle(s, actor, { customerId: id(`customer:${i % 30}`), plate: `58 FLE ${plateNumber}`, brand: media.brand[0].toUpperCase() + media.brand.slice(1), model: displayModel(media.models[0]), year: Math.min(media.to, media.from + i % 5), km: 18000 + i * 3700, vin: '', fuel: media.brand === 'toyota' ? 'Hibrit' : media.brand === 'ford' ? 'Dizel' : (['Benzin', 'Dizel', 'LPG'] as const)[i % 3], transmission: i % 2 ? 'Otomatik' : 'Manuel', color: ['Beyaz', 'Gri', 'Siyah', 'Mavi', 'Kırmızı'][i % 5] }, created);
    Object.assign(s.vehicles.at(-1)!, { id: vehicleId, nextServiceDate: addDays(day, i % 35 - 10), nextServiceKm: s.vehicles.at(-1)!.km + 1000 });
  }
  for (let i = 0; i < historicalCount + (expansion ? 28 : 14); i++) {
    const key = `job:${i}`, jobId = id(key);
    if (s.jobs.some(j => j.id === jobId)) continue;
    const historical = i < historicalCount;
    const target = historical ? 'Teslim edildi' : stages[(i - historicalCount) % stages.length];
    const vehicle = s.vehicles.find(v => v.id === id(`vehicle:${historical ? i % 45 : i - historicalCount}`))!;
    assert.ok(demoEmail(s.customers.find(c => c.id === vehicle.customerId)!.email));
    const start = historical ? at(addDays(day, expansion ? -30 + Math.floor(i / 2) : -60 + i), '09:00') : new Date(clock.getTime() - 6 * 3600000);
    const tick = (n: number) => new Date(start.getTime() + n * 60000);
    const activeIndex = i - historicalCount;
    const dueMinutes = expansion ? [-120, 85, 360, -45, 80, 1440, 180][(activeIndex + Math.floor(activeIndex / 7)) % 7] : [-60, 45, 180][i % 3];
    const promised = historical ? tick(expansion && i % 5 === 0 ? 360 : 480) : new Date(clock.getTime() + dueMinutes * 60000);
    const urgent = !historical && activeIndex < (expansion ? 12 : 4);
    s = rules.openJob(s, actor, { customerId: vehicle.customerId, vehicleId: vehicle.id, serviceId: services[i % services.length].id, technicianId: techs[i % techs.length].id, km: vehicle.km + 100, fuel: 4, complaint: ['Periyodik bakım ve sıvı kontrolü', 'Fren yaparken ses geliyor', 'Ön takımdan bozuk yolda ses geliyor', 'Klima performansı düşük'][i % 4], damages: [], belongings: 'Kurgusal demo: bagaj kontrol edildi', customerAck: true, promisedAt: promised.toISOString(), priority: urgent ? 'Acil' : 'Normal', priorityReason: urgent ? 'Demo senaryosu: öncelikli inceleme.' : undefined }, start);
    const randomId = s.jobs.at(-1)!.id;
    if (target !== 'Kabul edildi') {
      s = rules.addInspection(s, actor, randomId, { item: 'Fren ve sıvı kontrolü', result: i % 3 ? 'Takip edilmeli' : 'Acil', note: 'Kurgusal demo kontrolü', customerVisible: true }, tick(15));
      if (target !== 'İnceleniyor') {
        s = rules.createEstimateDraft(s, actor, randomId, tick(30));
        s = rules.sendEstimate(s, actor, randomId, tick(40));
        if (target !== 'Onay bekliyor') {
          s = rules.decideEstimate(s, actor, randomId, rules.latestEstimate(rules.findJob(s, randomId))!.id, 'Onaylandı', 'Şube', 'Kurgusal demo müşteri onayı', tick(50));
          if (target === 'Parça bekliyor') s = rules.moveJob(s, actor, randomId, 'Parça bekliyor', 'Kurgusal demo: filtre tedariki bekleniyor', tick(60));
          if (['Son kontrol', 'Teslime hazır', 'Teslim edildi'].includes(target)) s = rules.moveJob(s, actor, randomId, 'Son kontrol', '', tick(65));
          if (['Teslime hazır', 'Teslim edildi'].includes(target)) s = rules.moveJob(s, actor, randomId, 'Teslime hazır', 'Son kontrol tamamlandı', tick(70));
          if (historical) {
            s = rules.recordPayment(s, actor, randomId, { key: expansion ? `fleet-expansion:${i}` : `fleet:${i}`, amount: rules.balance(rules.findJob(s, randomId)), method: (['Nakit', 'Kredi kartı', 'Havale/EFT'] as const)[i % 3], note: 'Kurgusal demo; gerçek ödeme değildir.' }, tick(400));
            s = rules.deliverJob(s, actor, randomId, { note: 'Kurgusal demo: işlemler müşteriye anlatıldı.', nextServiceDate: addDays(day, i % 35 - 10), nextServiceKm: vehicle.km + 10100, allowBalance: false }, tick(420));
          }
        }
      }
    }
    s.jobs[s.jobs.length - 1] = stableJob(s.jobs.at(-1)!, key);
    if (historical && i % 3 === 0) {
      s = rules.evaluateVisit(s, actor, { jobId, punctuality: 4 + i % 2, payment: 5, communication: 4, reason: 'Kurgusal demo: düzenli ve anlaşılır iletişim' }, tick(430));
      s.evaluations.at(-1)!.id = id(`evaluation:${i}`);
      s = rules.addNote(s, actor, { customerId: vehicle.customerId, jobId, category: 'Ziyaret gözlemi', text: 'Kurgusal demo: yapılan işlemler anlatıldı; sonraki bakım için SMS tercih ediyor.' }, tick(435));
      s.notes.at(-1)!.id = id(`note:${i}`);
    }
  }
  // Two appointments per future day, using the same validators and clash detection as the UI.
  const maxSlot = Math.max(minutes(s.settings.breakStart) - minutes(s.settings.workStart), minutes(s.settings.workEnd) - minutes(s.settings.breakEnd));
  const appointmentServices = services.filter(service => service.duration <= maxSlot);
  assert.ok(appointmentServices.length, 'Mesai aralığına sığan hizmet gerekli.');
  for (let i = 0; i < 28; i++) {
    const appointmentId = id(`appointment:${i}`);
    if (s.appointments.some(a => a.id === appointmentId)) continue;
    const vehicle = s.vehicles.find(v => v.id === id(`vehicle:${14 + i}`))!;
    const service = appointmentServices[i % appointmentServices.length];
    let added = false;
    for (let d = 1 + Math.floor(i / 2); d <= (expansion ? 28 : 14) && !added; d++) {
      const date = addDays(day, d);
      if (!s.settings.workDays.includes(weekday(date)) || dayLoad(s, date).full) continue;
      if (s.appointments.some(a => a.vehicleId === vehicle.id && a.date === date && ['Bekliyor', 'Onaylı'].includes(a.status))) continue;
      for (let m = minutes(s.settings.workStart); m + service.duration <= minutes(s.settings.workEnd) && !added; m += 15) {
        if (m < minutes(s.settings.breakEnd) && m + service.duration > minutes(s.settings.breakStart)) continue;
        const time = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
        for (const resource of s.settings.resources.filter(r => r.active)) {
          const slot = { id: appointmentId, date, time, duration: service.duration, resourceId: resource.id };
          if (!resourceFree(s, date, time, service.duration, resource.id)) continue;
          rules.validateSlot(s.settings, slot, clock);
          s = rules.requestAppointment(s, actor, { ...slot, customerId: vehicle.customerId, vehicleId: vehicle.id, serviceId: service.id, note: 'Kurgusal demo: yaklaşan bakım randevusu', source: i % 2 ? 'Telefon' : 'Şube' }, clock);
          s.appointments.at(-1)!.id = appointmentId;
          if (!expansion || i % 4 !== 0) s = rules.confirmAppointment(s, actor, appointmentId, clock);
          added = true; break;
        }
      }
    }
    assert.ok(added, 'Randevu için uygun kapasite bulunamadı.');
  }
  for (let i = 0; i < 12; i++) {
    if (s.reminders.some(r => r.id === id(`reminder:${i}`))) continue;
    s = rules.logReminder(s, actor, { vehicleId: id(`vehicle:${14 + i}`), result: i % 3 === 0 ? 'Ulaşılamadı' : 'Randevu alındı', note: 'Kurgusal demo bakım hatırlatması; gerçek ileti gönderilmedi.' }, clock);
    s.reminders.at(-1)!.id = id(`reminder:${i}`);
  }
  for (let i = 0; i < 3; i++) {
    const itemId = id(`stock:${i}`);
    if (!(s.stockItems ?? []).some(v => v.id === itemId)) {
      s = rules.upsertStockItem(s, actor, { code: `FILO-DEMO-${expansion ? 'EK-' : ''}${i}`, name: ['Demo motor yağı 5W-30', 'Demo yağ filtresi', 'Demo ön fren balatası'][i], unit: i ? 'adet' : 'lt', minimum: 500, active: true });
      s.stockItems!.at(-1)!.id = itemId;
    }
    for (let k = 0; k < 5; k++) {
      if ((s.stockMovements ?? []).some(m => m.id === id(`movement:${i}:${k}`))) continue;
      s = rules.recordStockMovement(s, actor, { itemId, kind: k ? 'Çıkış' : 'Giriş', quantity: k ? 200 : expansion && i > 0 ? 1000 : 4000, reason: 'Kurgusal demo servis stok hareketi', ...(k ? { jobId: id(`job:${i * 5 + k}`) } : {}) }, at(addDays(day, -6 + k), '16:30'));
      s.stockMovements!.at(-1)!.id = id(`movement:${i}:${k}`);
    }
    if (!(s.technicianAwards ?? []).some(a => a.id === id(`award:${i}`))) {
      s = rules.awardTechnician(s, actor, { technicianId: techs[i % techs.length].id, badge: (['Kalite', 'İşbirliği', 'Ustalık'] as const)[i], title: ['Titiz son kontrol', 'Ekip desteği', 'Bakım uzmanlığı'][i], reason: 'Kurgusal demo: başarılı servis kontrolü', reward: 'Demo teşekkür belgesi' }, clock);
      s.technicianAwards!.at(-1)!.id = id(`award:${i}`);
    }
  }
  return s;
}

export function fleetAdditions(before: State, after: State) {
  const keys = ['customers', 'vehicles', 'jobs', 'appointments', 'evaluations', 'notes', 'reminders', 'stockItems', 'stockMovements', 'technicianAwards'] as const;
  return Object.fromEntries(keys.map(k => [k, (after[k]?.length ?? 0) - (before[k]?.length ?? 0)]));
}
/** vehicleMedia eşleşme anahtarları küçük harflidir; kayda görünen ad yazılır ("transit custom" → "Transit Custom"). */
export function displayModel(key: string) { return key.split(' ').map(w => /^[a-z]+$/.test(w) ? w[0].toUpperCase() + w.slice(1) : w).join(' ') }
async function main() {
  const apply = process.argv.includes('--apply');
  const expansion = process.argv.includes('--expansion');
  const clock = new Date();
  if (process.argv.includes('--seed')) {
    assert.ok(!apply, '--seed yalnız kuru çalışma içindir.');
    const before = seed(clock), after = enrichFleet(before, clock, expansion);
    assert.deepEqual(enrichFleet(after, new Date(clock.getTime() + 86400000), expansion), after);
    console.log(JSON.stringify({ mode: 'dry-run', source: 'seed', additions: fleetAdditions(before, after) }));
    return;
  }
  loadConfig();
  if (apply) assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(new URL(process.env.DATABASE_URL!).hostname) || process.argv.includes('--allow-cloud'), 'Bulut için ayrıca --allow-cloud gerekir.');
  try {
    await transaction(async pg => {
      // Default path is read-only; lock and persistence are apply-only.
      if (apply) await pg.query('select id from app_control where id=1 for update');
      const { state: before, revision } = await readState(pg);
      const after = enrichFleet(before, clock, expansion), additions = fleetAdditions(before, after);
      assert.deepEqual(enrichFleet(after, clock, expansion), after, 'Tekrar çalıştırma kayıt çoğaltmamalı.');
      console.log(JSON.stringify({ mode: apply ? 'apply' : 'dry-run', source: 'database', additions, delivery: deliveryCounts(after.jobs, clock.getTime()), delivered: after.jobs.filter(job => job.status === 'Teslim edildi').length }));
      if (apply && Object.values(additions).some(n => n > 0)) await writeState(pg, before, after, revision + 1);
    }, !apply);
  } finally { await db().end(); }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch(error => { console.error(error instanceof assert.AssertionError || error instanceof rules.RuleError ? error.message : 'Filo demosu hazırlanamadı; ortam ayarlarını ve veri önkoşullarını kontrol edin.'); process.exitCode = 1; });
