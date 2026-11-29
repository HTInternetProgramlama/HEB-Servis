import test from 'node:test';
import assert from 'node:assert/strict';
import { allowedRoute, guideContext, intentsFor, matchIntent, siteMap } from '../lib/assistant';
import { visibleState } from '../lib/server/service';
import { seed } from '../lib/seed';
import type { Actor, Role } from '../lib/types';

const state = seed();
const as = (role: Role): Actor => { const u = state.users.find(x => x.role === role)!; return { userId: u.id, name: u.name, role, customerId: u.customerId } };
const admin = as('admin'), advisor = as('advisor'), tech = as('technician'), customer = as('customer');

test('asistan: her rol yalnız yetkili hazır seçenekleri görür', () => {
  const ids = (a: Actor) => intentsFor(a).map(i => i.id);
  assert.ok(ids(admin).includes('theme'));
  assert.ok(!ids(advisor).includes('theme'), 'renk değiştirme yalnız yöneticide');
  assert.ok(ids(customer).includes('mycar') && !ids(customer).includes('late') && !ids(customer).includes('cash'));
  assert.ok(ids(tech).includes('mywork') && !ids(tech).includes('cash'), 'teknisyen tahsilat göremez');
});

test('asistan: serbest metin hazır niyete eşlenir, anlaşılmayan metin modele kalır', () => {
  assert.equal(matchIntent(customer, 'Aracım ne zaman hazır olur?')?.intent.id, 'mycar');
  assert.equal(matchIntent(admin, 'site rengini değiştirmek istiyorum')?.intent.id, 'theme');
  assert.equal(matchIntent(advisor, 'geciken işler hangileri')?.intent.id, 'late');
  assert.equal(matchIntent(advisor, '34 ABC 123 ne durumda')?.intent.id, 'plate');
  assert.equal(matchIntent(advisor, 'kuantum fiziği anlat'), null);
});

test('asistan: müşteri cevabı yalnız kendi aracını içerir ve portala yönlendirir', () => {
  const view = visibleState(state, customer);
  const r = intentsFor(customer).find(i => i.id === 'mycar')!.run(view, customer, '', Date.now());
  const own = new Set(view.vehicles.map(v => v.plate.replace(/\s/g, '')));
  const others = state.vehicles.filter(v => v.customerId !== customer.customerId).map(v => v.plate.replace(/\s/g, ''));
  const text = [r.text, ...(r.lines ?? [])].join(' ').replace(/\s/g, '');
  assert.ok(others.every(p => !text.includes(p)), 'başka müşterinin plakası görünmez');
  assert.ok(own.size > 0);
  assert.ok((r.actions ?? []).every(a => a.href.startsWith('/portal')));
});

test('asistan: model yalnız rolün site haritasındaki adrese yönlendirebilir', () => {
  assert.ok(allowedRoute('admin', '/ayarlar?sekme=gorunum'));
  assert.ok(!allowedRoute('advisor', '/ayarlar'), 'danışman ayarlara yönlendirilmez');
  assert.ok(!allowedRoute('customer', '/tahsilat'));
  assert.ok(!allowedRoute('admin', 'https://kotu.example/'));
  assert.ok(siteMap('customer').every(x => x.href.startsWith('/portal')));
  // Hazır seçeneklerin yönlendirmeleri de site haritasında olmalı (ayrıntı sayfaları hariç).
  for (const a of [admin, advisor, tech]) for (const i of intentsFor(a)) for (const act of i.run(visibleState(state, a), a, '34 ABC 123', Date.now()).actions ?? [])
    assert.ok(act.href.includes('?id=') || allowedRoute(a.role, act.href), `${a.role} ${i.id} ${act.href}`);
});

test('asistan: modele giden bağlam kişisel veri içermez', () => {
  const ctx = guideContext(visibleState(state, advisor), advisor) + guideContext(visibleState(state, customer), customer);
  for (const c of state.customers) assert.ok(!ctx.includes(c.name) && !ctx.includes(c.phone));
  for (const v of state.vehicles) assert.ok(!ctx.includes(v.plate));
});
