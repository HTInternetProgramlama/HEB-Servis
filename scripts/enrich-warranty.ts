/** Demo araçlarına garanti bilgisi ekler: üretici garantisi model yılından itibaren 3 yıl / 100.000 km (Hyundai, Toyota: 5 yıl / 150.000 km) varsayılır.
 *  Yalnız garanti bilgisi boş araçlara yazar. Varsayılan kuru çalışma; --apply yazar. */
import { pathToFileURL } from 'node:url';
import { loadConfig } from './env';
import { db, readState, transaction, writeState } from '../lib/server/database';
import type { State } from '../lib/types';

export function enrichWarranty(before: State): State {
  const s = structuredClone(before);
  s.vehicles.forEach(v => {
    if (v.warrantyUntil || v.warrantyKm !== undefined) return;
    const long = /^(hyundai|toyota)$/i.test(v.brand); // demo varsayımı: bu markalarda 5 yıl / 150.000 km
    v.warrantyUntil = `${v.year + (long ? 5 : 3)}-06-30`;
    v.warrantyKm = long ? 150000 : 100000;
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
      const after = enrichWarranty(before);
      const changed = after.vehicles.filter((v, i) => v.warrantyUntil !== before.vehicles[i].warrantyUntil).length;
      const today = new Date().toISOString().slice(0, 10);
      const active = after.vehicles.filter(v => v.warrantyUntil! >= today && v.km < v.warrantyKm!).length;
      console.log(JSON.stringify({ mode: apply ? 'apply' : 'dry-run', updated: changed, inWarranty: active }));
      if (apply && changed) await writeState(pg, before, after, revision + 1);
    }, !apply);
  } finally { await db().end(); }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch(e => { console.error(e instanceof Error ? e.message : 'Garanti demosu eklenemedi.'); process.exitCode = 1; });
