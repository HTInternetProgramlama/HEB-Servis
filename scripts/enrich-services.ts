/** Varsayılan salt okunur kuru çalışma. --apply kalıcı yazar; bulut için ayrıca --allow-cloud gerekir. */
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { loadConfig } from './env';
import { db, readState, transaction, writeState } from '../lib/server/database';
import { seed } from '../lib/seed';
import { fold } from '../lib/format';
import * as rules from '../lib/rules';
import type { Actor, State } from '../lib/types';

export function enrichServices(before: State): State {
  let state = structuredClone(before);
  const admin = state.users.find(u => u.active && u.role === 'admin');
  assert.ok(admin, 'Etkin yönetici gerekli.');
  const actor: Actor = { userId: admin.id, name: admin.name, role: 'admin' };
  const source = seed();
  const ids = new Map<string, string>();
  const key = (name: string) => fold(name.trim()).replace(/\s+/g, ' ');
  for (const item of source.catalog) {
    let existing = state.catalog.find(c => key(c.name) === key(item.name) || key(c.code) === key(item.code));
    if (!existing) {
      const { id: _id, ...input } = item;
      state = rules.upsertCatalog(state, actor, input);
      existing = state.catalog.at(-1)!;
    }
    ids.set(item.id, existing.id);
  }
  const services = [...state.settings.services];
  for (const service of source.settings.services) {
    // Eski adları, süreleri, fiyatları ve ilişkileri değiştirmeden yalnız eksikleri ekle.
    if (services.some(s => s.id === service.id || key(s.name) === key(service.name))) continue;
    const catalogIds = service.catalogIds.map(id => {
      const mapped = ids.get(id);
      assert.ok(mapped, 'Hizmet kalemi bulunamadı.');
      return mapped;
    });
    // Veritabanı kimlikleri UUID; kategori/açıklama serviceDetails ile ada göre de eşleşir.
    services.push({ ...service, id: randomUUID(), catalogIds });
  }
  return rules.updateSettings(state, actor, { ...state.settings, services });
}
export function serviceAdditions(before: State, after: State) {
  return { catalog: after.catalog.length - before.catalog.length, services: after.settings.services.length - before.settings.services.length };
}
async function main() {
  const apply = process.argv.includes('--apply');
  if (process.argv.includes('--seed')) {
    assert.ok(!apply, '--seed yalnız kuru çalışma içindir.');
    const before = seed();
    if (process.argv.includes('--legacy')) {
      before.catalog = before.catalog.slice(0, 23);
      before.settings.services = before.settings.services.slice(0, 5);
      before.settings.services[0].catalogIds = ['p-oil', 'p-oilf', 'p-airf', 'l-maint'];
      before.settings.services[1].catalogIds = ['p-padf', 'l-brake'];
      before.settings.services[3].catalogIds = ['l-tyre'];
    }
    const after = enrichServices(before);
    assert.deepEqual(enrichServices(after), after, 'Tekrar çalıştırma kayıt çoğaltmamalı.');
    console.log(JSON.stringify({ mode: 'dry-run', source: process.argv.includes('--legacy') ? 'legacy-seed' : 'seed', added: serviceAdditions(before, after), totalServices: after.settings.services.length }));
    return;
  }
  loadConfig();
  if (apply) assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(new URL(process.env.DATABASE_URL!).hostname) || process.argv.includes('--allow-cloud'), 'Buluta yazmak için ayrıca --allow-cloud gerekir.');
  try {
    await transaction(async pg => {
      if (apply) await pg.query('select id from app_control where id=1 for update');
      const { state: before, revision } = await readState(pg);
      const after = enrichServices(before), added = serviceAdditions(before, after);
      assert.deepEqual(enrichServices(after), after, 'Tekrar çalıştırma kayıt çoğaltmamalı.');
      console.log(JSON.stringify({ mode: apply ? 'apply' : 'dry-run', source: 'database', added, totalServices: after.settings.services.length }));
      if (apply && (added.catalog || added.services)) await writeState(pg, before, after, revision + 1);
    }, !apply);
  } finally { await db().end(); }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch(e => { console.error(e instanceof assert.AssertionError || e instanceof rules.RuleError ? e.message : 'Hizmetler hazırlanamadı; veritabanı bağlantısını kontrol edin.' + (e && typeof e === 'object' && 'code' in e ? ` (${String(e.code)})` : '')); process.exitCode = 1; });
