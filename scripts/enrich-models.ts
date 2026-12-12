/** Yeni çizimi olan modellerden kurgusal araçlar ekler (yalnız @filo.test müşterilerine). Varsayılan kuru çalışma; --apply yazar.
 *  Plaka kontrolüyle tekrar çalıştırmaya dayanıklıdır: var olan plaka yeniden eklenmez. */
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { loadConfig } from './env';
import { db, readState, transaction, writeState } from '../lib/server/database';
import * as rules from '../lib/rules';
import { normalizePlate } from '../lib/format';
import { addWorkingMinutes } from '../lib/delivery';
import type { Actor, State } from '../lib/types';

const models: { brand: string; model: string; years: [number, number]; fuel: 'Benzin' | 'Dizel' | 'Hibrit' }[] = [
  { brand: 'Nissan', model: 'Qashqai', years: [2021, 2025], fuel: 'Benzin' },
  { brand: 'Toyota', model: 'C-HR', years: [2017, 2023], fuel: 'Hibrit' },
  { brand: 'Hyundai', model: 'Tucson', years: [2021, 2025], fuel: 'Dizel' },
  { brand: 'Fiat', model: 'Doblo', years: [2016, 2022], fuel: 'Dizel' },
  { brand: 'Renault', model: 'Taliant', years: [2021, 2025], fuel: 'Benzin' },
  { brand: 'Volkswagen', model: 'Passat', years: [2016, 2023], fuel: 'Dizel' },
];
const complaints = ['Periyodik bakım zamanı geldi', 'Ön taraftan tıkırtı sesi geliyor', 'Klima az soğutuyor', 'Motor arıza lambası yandı'];

export function enrichModels(before: State, clock = new Date()): State {
  let s = structuredClone(before);
  const admin = s.users.find(u => u.active && u.role === 'admin');
  const techs = s.users.filter(u => u.active && u.role === 'technician');
  assert.ok(admin && techs.length, 'Etkin yönetici ve teknisyen gerekli.');
  const actor: Actor = { userId: admin.id, name: admin.name, role: 'admin' };
  const owners = s.customers.filter(c => c.email.endsWith('@filo.test'));
  assert.ok(owners.length, 'Önce filo demosu eklenmeli (npm run demo:fleet).');
  let n = 0;
  models.forEach((m, mi) => {
    for (let k = 0; k < 3; k++) {
      const plate = `58 MDL ${String(100 + mi * 10 + k)}`;
      if (s.vehicles.some(v => normalizePlate(v.plate) === normalizePlate(plate))) continue;
      const owner = owners[(mi * 3 + k) % owners.length];
      s = rules.addVehicle(s, actor, { customerId: owner.id, plate, brand: m.brand, model: m.model, year: m.years[0] + ((k * 2 + mi) % (m.years[1] - m.years[0] + 1)), km: 12000 + (mi * 3 + k) * 9500, vin: '', fuel: m.fuel, transmission: k % 2 ? 'Manuel' : 'Otomatik', color: ['Beyaz', 'Gri', 'Siyah'][k % 3] }, clock);
      // Her modelin ilk aracı atölyede açık iş olarak görünsün.
      if (k === 0) {
        const v = s.vehicles.at(-1)!;
        const service = s.settings.services[n % s.settings.services.length];
        const promised = addWorkingMinutes(s.settings, clock, service.duration + 90 + n * 45);
        s = rules.openJob(s, actor, { customerId: owner.id, vehicleId: v.id, serviceId: service.id, technicianId: techs[n % techs.length].id, km: v.km + 50, fuel: 4, complaint: complaints[n % complaints.length], damages: [], belongings: '', customerAck: true, promisedAt: promised.toISOString(), priority: mi === 0 ? 'Acil' : 'Normal', priorityReason: mi === 0 ? 'Demo senaryosu: öncelikli inceleme.' : undefined }, clock);
        n++;
      }
    }
  });
  return s;
}

async function main() {
  const apply = process.argv.includes('--apply');
  loadConfig();
  try {
    await transaction(async pg => {
      if (apply) await pg.query('select id from app_control where id=1 for update');
      const { state: before, revision } = await readState(pg);
      const after = enrichModels(before);
      const added = { vehicles: after.vehicles.length - before.vehicles.length, jobs: after.jobs.length - before.jobs.length };
      console.log(JSON.stringify({ mode: apply ? 'apply' : 'dry-run', added }));
      if (apply && added.vehicles) await writeState(pg, before, after, revision + 1);
    }, !apply);
  } finally { await db().end(); }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch(e => { console.error(e instanceof assert.AssertionError || e instanceof rules.RuleError ? e.message : 'Model demosu eklenemedi.'); process.exitCode = 1; });
