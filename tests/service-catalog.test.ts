import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seed } from '../lib/seed';
import { serviceCategories, serviceDetails, servicePrice } from '../lib/service-catalog';
import { enrichServices } from '../scripts/enrich-services';

test('hizmetlerin kategorisi, geçerli kalemleri ve 15–480 dk süresi vardır', () => {
 const state = seed();
 assert.equal(state.settings.services.length, 22);
 for (const service of state.settings.services) {
  const info = serviceDetails(service);
  assert.ok(info && serviceCategories.includes(info.category), service.id);
  assert.ok(info.description.length > 0);
  assert.ok(service.duration >= 15 && service.duration <= 480);
  assert.ok(service.catalogIds.length > 0);
  for (const id of service.catalogIds) assert.ok(state.catalog.some(c => c.id === id && c.active), id);
 }
 for (const id of ['s-maint','s-brake','s-diag','s-tyre','s-ac']) assert.ok(state.settings.services.some(s => s.id === id));
});
test('paket fiyatı miktarları içerir, güncel KDV ile hesaplanır; eksik kalem fiyat vermez', () => {
 const state = seed(), service = state.settings.services.find(s => s.id === 's-maint')!;
 const price = servicePrice(service, state.catalog, 20);
 assert.equal(price.net, (2400 + 420 + 540 + 2400) * 100);
 assert.equal(price.gross, 691200);
 assert.equal(servicePrice(service, state.catalog.filter(c => c.id !== 'p-oil4'), 20).complete, false);
 assert.equal(servicePrice(service, state.catalog.map(c => c.id === 'p-oil4' ? {...c,active:false} : c), 20).complete, false);
});
test('ekleme eski kayıtları korur, kalem kimliklerini eşler ve ada göre tekrarlamaz', () => {
 const original = seed();
 const before = structuredClone(original);
 before.settings.services = before.settings.services.slice(0,5);
 before.catalog = before.catalog.slice(0,23);
 // Aynı adlı canlı hizmetin kimliği seed kimliğinden farklı olabilir.
 before.settings.services[0].id = 'live-maint';
 before.settings.services[0].catalogIds = ['p-oil'];
 before.settings.services[1].catalogIds = ['p-padf','l-brake'];
 before.settings.services[3].catalogIds = ['l-tyre'];
 const after = enrichServices(before);
 assert.equal(after.settings.services.length,22);
 assert.equal(after.catalog.length - before.catalog.length,29);
 assert.deepEqual(after.settings.services.slice(0,5),before.settings.services);
 assert.deepEqual(after.catalog.slice(0,before.catalog.length),before.catalog);
 assert.ok(serviceDetails(after.settings.services[0]));
 for (const s of after.settings.services) for (const id of s.catalogIds) assert.ok(after.catalog.some(c => c.id === id));
 assert.deepEqual(enrichServices(after),after);
 assert.equal(before.settings.services.length,5);
});
