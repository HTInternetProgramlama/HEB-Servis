import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { brandBootScript, BRAND_CACHE } from '../lib/branding-boot';
import assert from 'node:assert/strict';
import { addWorkingMinutes, byUrgency, deliveryCounts, deliveryInfo, suggestPromise } from '../lib/delivery';
import { appearanceOptions, defaultBranding, type AppearanceKey, brandingCss, brandingVars, contrast, isLogo, normalizeBranding, parseThemeRequest } from '../lib/branding';
import { seed } from '../lib/seed';
import * as rules from '../lib/rules';
import { validCommand } from '../lib/server/validation';
import type { Actor, Job } from '../lib/types';

const state = seed(new Date('2026-12-01T09:00:00+03:00'));
const adv = state.users.find(u => u.role === 'advisor')!;
const advisor: Actor = { userId: adv.id, name: adv.name, role: 'advisor' };
const job = (p: Partial<Job>): Job => ({ ...state.jobs[0], status: 'İşlemde', createdAt: '2026-12-01T06:00:00Z', promisedAt: '2026-12-01T14:00:00Z', deliveredAt: undefined, ...p });
const at = (s: string) => new Date(s).getTime();

test('teslim: gecikme, risk, bugün ve hazır durumları', () => {
  assert.equal(deliveryInfo(job({}), at('2026-12-01T15:30:00Z')).tone, 'late');
  assert.match(deliveryInfo(job({}), at('2026-12-01T15:30:00Z')).label, /1 sa 30 dk gecikti/);
  assert.equal(deliveryInfo(job({}), at('2026-12-01T13:00:00Z')).tone, 'risk');
  assert.equal(deliveryInfo(job({ status: 'Kabul edildi', promisedAt: '2026-12-01T16:00:00Z' }), at('2026-12-01T14:10:00Z')).tone, 'risk', 'süre bitmek üzere, iş hâlâ başlamadı');
  assert.equal(deliveryInfo(job({}), at('2026-12-01T08:00:00Z')).tone, 'today');
  assert.equal(deliveryInfo(job({ promisedAt: '2026-12-03T14:00:00Z' }), at('2026-12-01T08:00:00Z')).tone, 'ok');
  assert.equal(deliveryInfo(job({ status: 'Teslime hazır' }), at('2026-12-02T08:00:00Z')).tone, 'ready', 'hazır araç gecikmiş sayılmaz');
});

test('teslim: acil ve geciken işler listede öne çıkar', () => {
  const now = at('2026-12-01T12:00:00Z');
  const list = [job({ id: 'ok', promisedAt: '2026-12-03T10:00:00Z' }), job({ id: 'urgent', priority: 'Acil', promisedAt: '2026-12-02T10:00:00Z' }), job({ id: 'late', promisedAt: '2026-12-01T10:00:00Z' }), job({ id: 'urgent-late', priority: 'Acil', promisedAt: '2026-12-01T11:00:00Z' })];
  assert.deepEqual(list.sort(byUrgency(now)).map(j => j.id), ['urgent-late', 'late', 'urgent', 'ok']);
  const c = deliveryCounts(list, now);
  assert.equal(c.late, 2); assert.equal(c.urgent, 2);
});

test('teslim önerisi: mesai, öğle arası ve hafta sonu atlanır', () => {
  const s = { workStart: '08:30', workEnd: '18:30', breakStart: '12:30', breakEnd: '13:30', workDays: [1, 2, 3, 4, 5, 6] };
  // Cumartesi 17:30 + 120 dk: 60 dk cumartesi, pazar kapalı, pazartesi 08:30 + 60 = 09:30
  assert.equal(addWorkingMinutes(s, new Date('2026-12-05T17:30:00+03:00'), 120).toISOString(), new Date('2026-12-07T09:30:00+03:00').toISOString());
  assert.equal(addWorkingMinutes(s, new Date('2026-12-01T12:00:00+03:00'), 60).toISOString(), new Date('2026-12-01T14:00:00+03:00').toISOString(), 'öğle arası sayılmaz');
  const tech = state.users.find(u => u.role === 'technician')!.id;
  const from = new Date('2026-12-01T09:00:00+03:00');
  const normal = suggestPromise(state, { serviceId: state.settings.services[0].id, technicianId: tech }, from);
  const urgent = suggestPromise(state, { serviceId: state.settings.services[0].id, technicianId: tech, priority: 'Acil' }, from);
  assert.ok(urgent.at <= normal.at);
  const queued = { ...state, jobs: [
    job({ id: 'working', technicianId: tech }),
    job({ id: 'ordinary', technicianId: tech, status: 'Kabul edildi' }),
    job({ id: 'priority', technicianId: tech, status: 'Kabul edildi', priority: 'Acil' }),
    job({ id: 'current', technicianId: tech, status: 'İnceleniyor' }),
  ] };
  assert.equal(suggestPromise(queued, { serviceId: state.settings.services[0].id, technicianId: tech, priority: 'Acil', excludeJobId: 'current' }, from).queue, 2);
  assert.equal(new Date(normal.at).getTime() % (15 * 60000), 0);
});

test('kural: teslim planı güncelleme gerekçe ister ve geçmişe yazılır', () => {
  const open = state.jobs.find(j => !['Teslim edildi', 'İptal'].includes(j.status) && j.priority !== 'Acil')!;
  const clock = new Date('2026-12-01T09:00:00+03:00');
  const later = new Date(Math.max(new Date(open.promisedAt).getTime(), clock.getTime()) + 3 * 3600000).toISOString();
  assert.throws(() => rules.updateDelivery(state, advisor, open.id, { promisedAt: later, priority: 'Normal', reason: '' }, clock), /gerekçe/);
  assert.throws(() => rules.updateDelivery(state, advisor, open.id, { promisedAt: open.promisedAt, priority: 'Acil', reason: '' }, clock), /önceliği değişikliği/);
  const next = rules.updateDelivery(state, advisor, open.id, { promisedAt: later, priority: 'Acil', reason: 'Parça yarın sabah geliyor' }, clock);
  const j = next.jobs.find(x => x.id === open.id)!;
  assert.equal(j.priority, 'Acil'); assert.equal(j.promisedAt, later);
  assert.match(j.history.at(-1)!.note, /Tahmini teslim .* → .*Öncelik: Acil.*Parça yarın/);
  assert.throws(() => rules.updateDelivery(next, advisor, open.id, { promisedAt: later, priority: 'Acil', reason: '' }, clock), /Değişiklik yok/);
  const tech = state.users.find(u => u.role === 'technician')!;
  assert.throws(() => rules.updateDelivery(state, { userId: tech.id, name: tech.name, role: 'technician' }, open.id, { promisedAt: later, priority: 'Acil', reason: 'xxxxx' }, clock), /yetki/);
  assert.ok(validCommand({ name: 'updateDelivery', args: [open.id, { promisedAt: later, priority: 'Acil', reason: 'x' }] }));
  assert.ok(!validCommand({ name: 'updateDelivery', args: [open.id, { promisedAt: later, priority: 'Çok acil', reason: 'x' }] }));
});

test('görünüm: renk türetme okunur kontrast üretir, geçersiz değerler varsayılana döner', () => {
  for (const accent of ['#1e3a8a', '#ffd400', '#00e5ff', '#c62828', '#111111']) {
    const v = brandingVars(normalizeBranding({ accent }), false);
    assert.ok(contrast('#ffffff', v['--accent-ink']) >= 4.5, accent);
    assert.ok(contrast(v['--accent'], v['--on-accent']) >= 2.5, accent);
  }
  const b = normalizeBranding({ accent: 'red', mode: 'neon' as never, logo: 'data:image/svg+xml;base64,PHN2Zz4=' });
  assert.equal(b.accent, '#d9480f'); assert.equal(b.mode, 'system'); assert.equal(b.logo, undefined, 'SVG logo kabul edilmez');
  assert.ok(isLogo('data:image/png;base64,iVBORw0KGgo='));
  assert.equal(brandingCss(normalizeBranding({})), '', 'varsayılan görünüm stil eklemez');
  assert.match(brandingCss(normalizeBranding({ accent: '#1e3a8a', radius: 'yuvarlak' })), /--accent:#1e3a8a.*--radius:12px/);
});

test('görünüm: yerel tarif ayrıştırıcı', () => {
  const a = parseThemeRequest('Lacivert olsun, koyu menü ve yuvarlak köşeler');
  assert.deepEqual(a.patch, { accent: '#1e3a8a', sidebar: 'koyu', radius: 'yuvarlak' });
  assert.equal(parseThemeRequest('koyu tema, yeşil').patch.mode, 'dark');
  assert.equal(parseThemeRequest('koyu yeşil renk').patch.mode, undefined, '"koyu yeşil" tema seçimi değil');
  assert.equal(parseThemeRequest('ana renk #12ab34').patch.accent, '#12ab34');
  assert.equal(parseThemeRequest('bize özel bir şey').understood.length, 0);
});

test('görünüm: ayar kaydı logo boyutunu ve rengi doğrular', () => {
  const admin = state.users.find(u => u.role === 'admin')!;
  const a: Actor = { userId: admin.id, name: admin.name, role: 'admin' };
  const next = rules.updateSettings(state, a, { ...state.settings, branding: { ...defaultBranding, accent: '#1E3A8A', mode: 'dark', radius: 'keskin', sidebar: 'vurgu', font: 'klasik', brandName: '  Usta Oto  ' } });
  assert.deepEqual(next.settings.branding, { ...defaultBranding, accent: '#1e3a8a', mode: 'dark', radius: 'keskin', sidebar: 'vurgu', font: 'klasik', brandName: 'Usta Oto' });
  assert.throws(() => rules.updateSettings(state, a, { ...state.settings, branding: { ...next.settings.branding!, accent: 'mavi' } }), /Vurgu rengi/);
  assert.throws(() => rules.updateSettings(state, a, { ...state.settings, branding: { ...next.settings.branding!, logo: 'data:image/png;base64,' + 'A'.repeat(130000) } }), /Logo/);
  assert.ok(!validCommand({ name: 'updateSettings', args: [{ ...state.settings, branding: { ...next.settings.branding!, logo: 'javascript:alert(1)' } }] }));
});


test('teslim hesabı: uzun süre eksilmez, saniyeler geçmişe yuvarlanmaz, kapalı takvim reddedilir', () => {
  const hours = { workStart: '08:30', workEnd: '18:30', breakStart: '12:30', breakEnd: '13:30', workDays: [1, 2, 3, 4, 5] };
  const from = new Date('2026-12-01T08:30:00+03:00');
  assert.equal(addWorkingMinutes(hours, from, 30 * 540).toISOString(), new Date('2027-01-11T18:30:00+03:00').toISOString());
  const seconds = new Date('2026-12-01T09:00:59+03:00');
  assert.ok(addWorkingMinutes(hours, seconds, 15).getTime() >= seconds.getTime() + 15 * 60000);
  assert.throws(() => addWorkingMinutes({ ...hours, workDays: [] }, from, 60), /Geçersiz/);
});


test('logo: sahte raster MIME etiketi SVG/HTML içeriğini geçirmez', () => {
  for (const mime of ['png', 'jpeg', 'webp']) {
    assert.equal(isLogo(`data:image/${mime};base64,${Buffer.from('<svg onload="alert(1)"></svg>').toString('base64')}`), false);
  }
  assert.equal(isLogo('data:image/png;base64,===='), false);
  assert.equal(isLogo('javascript:alert(1)'), false);
});


test('görünüm seçenekleri: eski kayıtlar varsayılana döner, varsayılan CSS boştur', () => {
  assert.deepEqual(normalizeBranding(undefined), defaultBranding);
  assert.equal(brandingCss(defaultBranding), '');
  assert.equal(brandingCss(normalizeBranding({ font: 'modern' })), '');
  for (const key of Object.keys(appearanceOptions) as AppearanceKey[]) {
    for (const value of appearanceOptions[key]) assert.equal(normalizeBranding({ [key]: value })[key], value);
    assert.equal(normalizeBranding({ [key]: 'geçersiz' })[key], defaultBranding[key]);
  }
});

test('görünüm seçenekleri: API ve kural doğrulaması, eski kayıt uyumluluğu', () => {
  const u = state.users.find(u => u.role === 'admin')!;
  const actor: Actor = { userId: u.id, name: u.name, role: 'admin' };
  const oldBranding = { accent: '#d9480f', mode: 'system', radius: 'standart', sidebar: 'açık', font: 'modern' };
  assert.ok(validCommand({ name: 'updateSettings', args: [{ ...state.settings, branding: oldBranding }] }));
  for (const key of Object.keys(appearanceOptions) as AppearanceKey[]) {
    for (const value of appearanceOptions[key]) {
      const settings = { ...state.settings, branding: { ...defaultBranding, [key]: value } };
      assert.ok(validCommand({ name: 'updateSettings', args: [settings] }));
      assert.equal(rules.updateSettings(state, actor, settings).settings.branding![key], value);
    }
    const invalid = { ...state.settings, branding: { ...defaultBranding, [key]: 'javascript:alert(1)' } };
    assert.equal(validCommand({ name: 'updateSettings', args: [invalid] }), false);
    assert.throws(() => rules.updateSettings(state, actor, invalid), /Görünüm seçeneği/);
  }
});

test('görünüm seçenekleri: Türkçe tarifler ayrı alanları seçer', () => {
  const parsed = parseThemeRequest('hap düğme, çerçeveli buton, ferah, dar menü, büyük yazı, gölgeli kart');
  assert.deepEqual(parsed.patch, { buttons: 'hap', buttonFill: 'çerçeve', density: 'ferah', menu: 'dar', fontScale: 'büyük', cards: 'gölgeli' });
  assert.equal(parsed.understood.length, 6);
  for (const [text, expected] of [
    ['köşeli buton', { buttons: 'köşeli' }], ['yumuşak düğme', { buttonFill: 'yumuşak' }],
    ['sıkışık', { density: 'sıkı' }], ['küçük yazı', { fontScale: 'küçük' }],
    ['düz kart', { cards: 'düz' }], ['geniş menü', { menu: 'geniş' }],
  ] as const) assert.deepEqual(parseThemeRequest(text).patch, expected);
});

test('görünüm seçenekleri: ilk boyama önbelleği seçenekleri uygular ve sıfırlar', () => {
  const dataset: Record<string, string> = {};
  let cached = { ...defaultBranding, buttons: 'hap', buttonFill: 'çerçeve', density: 'ferah', cards: 'gölgeli', menu: 'dar', fontScale: 'büyük' };
  const context = { document: { documentElement: { dataset } }, localStorage: { getItem: (key: string) => key === BRAND_CACHE ? JSON.stringify(cached) : null }, matchMedia: () => ({ matches: false }) };
  runInNewContext(brandBootScript, context);
  for (const key of Object.keys(appearanceOptions) as AppearanceKey[]) assert.equal(dataset[key], cached[key]);
  cached = { ...defaultBranding };
  runInNewContext(brandBootScript, context);
  for (const key of Object.keys(appearanceOptions)) assert.equal(dataset[key], undefined);
  cached = { ...defaultBranding, buttons: 'invalid' };
  runInNewContext(brandBootScript, context);
  assert.equal(dataset.buttons, undefined);
});

test('Menü sayfası gizleme: yalnız bilinen sayfalar, sıra sabit; Genel bakış ve Ayarlar gizlenemez', () => {
  const b = normalizeBranding({ hiddenNav: ['/stok', '/', '/ayarlar', '/kotu', '/gunluk'] as never });
  assert.deepEqual(b.hiddenNav, ['/stok', '/gunluk']);
  assert.equal(normalizeBranding({ hiddenNav: ['/'] as never }).hiddenNav, undefined);
  assert.equal(normalizeBranding(undefined).hiddenNav, undefined);
});

test('Yerel tema ayrıştırıcı "sade menü" isteğini açık menü rengi sanmaz', () => {
  assert.equal(parseThemeRequest('menüde çok sayfa var, sadeleştir').patch.sidebar, undefined);
  assert.equal(parseThemeRequest('açık menü').patch.sidebar, 'açık');
});
