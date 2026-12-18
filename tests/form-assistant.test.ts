import { test } from 'node:test';
import assert from 'node:assert/strict';
import { completeForm, parseLocalForm, type FormModel } from '../lib/server/form-completion';
import { knowledgeVault, workshopKnowledge } from '../lib/server/workshop-knowledge';
import { visibleState } from '../lib/server/service';
import { formFields, formIssues, type FormMode, type FormValues } from '../lib/form-assistant';
import {addInspection,completeInspection} from '../lib/rules';
import { seed } from '../lib/seed';
import type { Actor } from '../lib/types';
const admin: Actor = { userId: 'u-admin', name: 'Hasan Emre', role: 'admin' };
const offline: FormModel = async () => ({ ok: false, notice: 'Test: model çevrimdışı.' });
test('bagajdaki eşya hasar sanılmaz; müşteriyle ifadesinden sahte isim ayrıştırılmaz', () => {
  const out = parseLocalForm('intake', 'Ön tamponda çizik. Bagajda çocuk koltuğu. Kabul bilgileri müşteriyle kontrol edildi.', seed());
  assert.equal(out.customerName, undefined);
  assert.deepEqual((out.damages as any[]).map(d => d.area), ['Ön tampon']);
  assert.equal(out.belongings, 'çocuk koltuğu');
});
test('belirsiz hasar yönü model tarafından uydurulmaz; mevcut harita korunur', async () => {
  const damages = [{ area: 'Ön tampon', kind: 'Çizik', note: '' }];
  const out = await completeForm(seed(), admin, { mode: 'intake', text: 'Kapıda göçük var, hangi taraf olduğunu bilmiyorum.', current: { damages } }, model('intake', { damages: [{ area: 'Sağ ön kapı', kind: 'Göçük', note: '' }] }));
  assert.equal(out.values.damages, undefined);
  assert.ok(out.warnings.some(value => value.includes('yönü')));
});

test('müşteri teklif onayı sigorta şirketi onayına çevrilmez', async () => {
  const s = seed();
  const out = await completeForm(s, admin, { mode: 'insurance', context: { jobId: s.jobs[0].id }, text: 'Müşteri teklifi onayladı; sigorta yanıtını bekliyoruz.', current: { status: 'Onay bekleniyor' } }, model('insurance', { status: 'Onaylandı', approvedAmount: 10000, approvalReference: 'YOK' }));
  assert.equal(out.values.status, undefined);
  assert.equal(out.values.approvedAmount, undefined);
  assert.ok(out.warnings.some(value => value.includes('Sigorta şirketinin onayı')));
});
function model(mode: FormMode, values: FormValues, inspect?: (prompt: string) => void): FormModel {
  return async (_system, prompt, schema) => {
    inspect?.(prompt);
    return { ok: true, engine: 'Test modeli', data: schema.parse({ values: { ...Object.fromEntries(Object.keys(formFields[mode]).map(key => [key, null])), ...values }, reply: 'Taslak hazır; eksik alanları tamamlayın.', warnings: [] }) };
  };
}

test('kabul yardımında kayıtlı araç/sahip, kilometre, yakıt, hasar haritası ve iş yükü birlikte doldurulur', async () => {
  const s = seed();
  const vehicle = s.vehicles[0];
  const out = await completeForm(s, admin, { mode: 'intake', text: `${vehicle.plate} kabul; 95.000 km; frenden ses geliyor; yakıt yarım depo; sağ ön kapıda göçük, ön tamponda çizik. En az işi olan teknisyene ata.`, current: {} }, offline);
  assert.equal(out.values.vehicleId, vehicle.id);
  assert.equal(out.values.customerId, vehicle.customerId);
  assert.equal(out.values.km, 95000);
  assert.equal(out.values.fuel, 4);
  assert.deepEqual((out.values.damages as any[]).map(d => [d.area, d.kind]), [['Sağ ön kapı', 'Göçük'], ['Ön tampon', 'Çizik']]);
  assert.ok(out.values.technicianId);
  assert.match(String(out.values.complaint), /ses geliyor/);
  assert.ok(out.values.promisedAt);
  assert.ok(out.missing.some(issue => issue.field === 'ack'));
});

test('müşteri adı verilmediğinde araç alanları korunur ve müşteri adı açıkça eksik gösterilir', async () => {
  const s = seed();
  const out = await completeForm(s, admin, { mode: 'customer', text: '2017 VW Golf 1,4 TSI, 58 ZZZ 991, 85.000 km, benzinli otomatik, gri.', current: { withVehicle: true } }, offline);
  assert.equal(out.values.brand, 'Volkswagen');
  assert.equal(out.values.model, 'Golf 1.4 TSI');
  assert.equal(out.values.plate, '58ZZZ991');
  assert.equal(out.values.year, 2017);
  assert.equal(out.values.km, 85000);
  assert.ok(out.missing.some(issue => issue.field === 'name' && issue.message.includes('Müşteri adı')));
  assert.ok(out.missing.some(issue => issue.field === 'phone'));
  assert.ok(out.missing.some(issue => issue.field === 'consent'));
});

test('kişisel alanlar maskelenir ve sunucuda geri çözülür; modelin uydurduğu kimlikler reddedilir', async () => {
  const s = seed(), customer = s.customers[0];
  const raw = `Müşteri Selin Testçi, telefon 0555 123 45 67, e-posta selin@ornek.test. KVKK onayı alındı.`;
  const out = await completeForm(s, admin, { mode: 'customer', text: raw, current: { withVehicle: false } }, model('customer', { name: 'Uydurma Kişi', phone: '05329999999', email: 'uydurma@ornek.test', consent: true }, prompt => {
    for (const secret of ['Selin Testçi', '0555 123 45 67', 'selin@ornek.test', customer.name, customer.phone, s.vehicles[0].plate, s.vehicles[0].vin]) if (secret) assert.ok(!prompt.includes(secret), secret);
  }));
  assert.equal(out.values.name, 'Selin Testçi');
  assert.equal(out.values.phone, '0555 123 45 67');
  assert.equal(out.values.email, 'selin@ornek.test');
  assert.equal(out.values.consent, true);
});

test('model eksik alan için ad, telefon, e-posta veya onay üretemez', async () => {
  const out = await completeForm(seed(), admin, { mode: 'customer', text: 'Yeni müşteri kaydı hazırla, adını ve telefonunu bilmiyorum.', current: { withVehicle: false } }, model('customer', { name: 'Uydurma Kişi', phone: '05329999999', email: 'uydurma@ornek.test', consent: true }));
  assert.equal(out.values.name, undefined);
  assert.equal(out.values.phone, undefined);
  assert.equal(out.values.email, undefined);
  assert.equal(out.values.consent, undefined);
  assert.ok(out.missing.some(issue => issue.field === 'name'));
});

test('aynı müşterinin birden fazla aracında model rastgele araç seçemez', async () => {
  const s = seed(), owner = s.customers[0];
  assert.ok(s.vehicles.filter(v => v.customerId === owner.id).length > 1);
  const chosen = s.vehicles.find(v => v.customerId === owner.id)!;
  const out = await completeForm(s, admin, { mode: 'intake', text: `${owner.name} aracını getirdi, araç kabulü hazırla.`, current: {} }, model('intake', { vehicleId: chosen.id, customerId: owner.id }));
  assert.equal(out.values.vehicleId, undefined);
  assert.ok(out.warnings.some(value => /Birden fazla araç/.test(value)));
});

test('randevudan açılan kabul doğru müşteri/araç/hizmet ilişkisini kilitli tutar', async () => {
  const s = seed(), appointment = s.appointments[0], otherVehicle = s.vehicles.find(v => v.id !== appointment.vehicleId)!;
  const out = await completeForm(s, admin, { mode: 'intake', text: `${otherVehicle.plate} için kabul oluştur.`, context: { appointmentId: appointment.id }, current: {} }, model('intake', { vehicleId: otherVehicle.id, customerId: otherVehicle.customerId }));
  assert.equal(out.values.vehicleId, appointment.vehicleId);
  assert.equal(out.values.customerId, appointment.customerId);
  assert.equal(out.values.serviceId, appointment.serviceId);
});

test('teknisyen kabul/finans yardımına ve başkasının bulgusuna erişemez; model çağrılmaz', async () => {
  const s = seed(), technician = s.users.find(u => u.role === 'technician')!;
  const actor: Actor = { role: 'technician', userId: technician.id, name: technician.name };
  const denied: FormModel = async () => { throw new Error('Model çağrılmamalı.'); };
  await assert.rejects(completeForm(s, actor, { mode: 'intake', text: 'Araç kabul et.' }, denied), { status: 403 });
  await assert.rejects(completeForm(s, actor, { mode: 'insurance', text: 'Dosyaları göster.' }, denied), { status: 403 });
  const other = s.jobs.find(j => j.technicianId !== technician.id && j.inspections.length)!;
  await assert.rejects(completeForm(s, actor, { mode: 'repair', text: 'Onarım yapıldı.', context: { jobId: other.id, inspectionId: other.inspections[0].id } }, denied), { status: 404 });
});

test('onarım yardımında kullanılan parça miktarı stoktan doğrulanır', async () => {
  const s = seed(), job = s.jobs.find(j => j.status === 'İşlemde')!;
  s.stockItems = [{ id: 'stock-test', code: 'BAL-TEST', name: 'Ön balata', unit: 'adet', minimum: 0, active: true }];
  s.stockMovements = [{ id: 'move-test', itemId: 'stock-test', kind: 'Giriş', quantity: 500, reason: 'Test', at: new Date().toISOString(), by: admin.name }];
  const out = await completeForm(s, admin, { mode: 'repair', text: 'Ön balataları değiştirdik, BAL-TEST parçasından 6 adet kullandık.', context: { jobId: job.id }, current: {} }, model('repair', { note: 'Ön balatalar değiştirildi.', parts: [{ itemId: 'stock-test', quantity: 6 }] }));
  assert.deepEqual(out.values.parts, []);
  assert.ok(out.warnings.some(value => /stoktan doğrulanamadı/.test(value)));
});

test('planlanan işlem yapılmış onarım veya son kontrol gibi yazılmaz', async () => {
  const s = seed(), job = s.jobs.find(j => j.status === 'İşlemde')!;
  const out = await completeForm(s, admin, { mode: 'repair', text: 'Ön balataları yarın değiştireceğiz.', context: { jobId: job.id } }, model('repair', { note: 'Ön balatalar değiştirildi.' }));
  assert.equal(out.values.note, undefined);
  assert.ok(out.missing.some(issue => issue.field === 'note'));
});

test('belirtilen katalog kaleminin fiyatı güncel katalogdan alınır', async () => {
  const s = seed(), job = s.jobs.find(j => j.status === 'İşlemde')!, item = s.catalog.find(c => c.active)!;
  const out = await completeForm(s, admin, { mode: 'line', text: `${item.name} ekle.`, context: { jobId: job.id }, current: {} }, model('line', { catalogId: item.id, unitPrice: 999999 }));
  assert.equal(out.values.unitPrice, item.unitPrice / 100);
  assert.equal(out.values.name, item.name);
  assert.equal(out.values.code, item.code);
});

test('yakıt/sonuç sıfırı eksik sayılmaz; gerçek boş zorunlu alanlar listelenir', () => {
  const issues = formIssues('intake', { customerId: 'c', vehicleId: 'v', serviceId: 's', technicianId: 't', km: 0, fuel: 0, complaint: 'Bakım yapılacak', promisedAt: '2026-12-20T12:00', ack: true });
  assert.equal(issues.missing.length, 0);
  assert.ok(formIssues('customer', { withVehicle: false }).missing.some(issue => issue.field === 'name'));
});

test('güncel atölye bağlamı şirket, mesai, iş yükü, stok ve sigortayı rol kapsamında içerir', () => {
  const s = seed(), tech = s.users.find(u => u.role === 'technician')!;
  const knowledge = workshopKnowledge(s, admin, 'Serviste hangi işler var?');
  assert.equal(knowledge.data.company.name, s.settings.company.name);
  assert.equal(knowledge.data.hours!.start, s.settings.workStart);
  assert.ok(knowledge.data.technicians.length);
  assert.ok(knowledge.data.activeJobs.length);
  const actor: Actor = { role: 'technician', userId: tech.id, name: tech.name };
  const scoped = visibleState(s, actor);
  const own = workshopKnowledge(s, actor, 'İşlerimi göster.');
  assert.equal(own.data.totals!.vehicles, scoped.vehicles.length);
  assert.ok(own.data.activeJobs.every(j => !('balance' in j)));
  const vault = knowledgeVault(s);
  const masked = vault.mask(`${s.customers[0].name} · ${s.vehicles[0].plate}`);
  assert.ok(!masked.includes(s.customers[0].name));
  assert.equal(vault.restore(masked), `${s.customers[0].name} · ${s.vehicles[0].plate}`);
});

test('ikinci mesaj yeni bilgiyi tamamlar; önceki kullanıcı bilgileri korunur', async () => {
  const s = seed();
  const out = await completeForm(s, admin, { mode: 'customer', text: 'Müşteri Ali Testçi, telefon 0555 222 33 44, e-posta ali@ornek.test.', history: [{ role: 'user', text: '2017 VW Golf 1.4 TSI, 58 ZZZ 992, 90.000 km, benzinli otomatik.' }], current: { withVehicle: true } }, offline);
  assert.equal(out.values.name, 'Ali Testçi');
  assert.equal(out.values.model, 'Golf 1.4 TSI');
  assert.equal(out.values.km, 90000);
});

test('kontrol listesi kullanıcı normal sonucu doğruladığında taslak hazırlar; kayıtları değiştirmez',async()=>{
 const s=seed(),job=s.jobs[0],before=JSON.stringify(s);
 const out=await completeForm(s,admin,{mode:'checklist',context:{jobId:job.id},text:'Tüm her şey tamamlandı. Her şey normale döndürüldü. Uygun cümlelerle yaz.'},offline);
 assert.ok((out.values.checks as any[]).length);assert.ok((out.values.checks as any[]).every(r=>r.result==='Uygun'));assert.match((out.values.checks as any[])[0].note,/Kontrol tamamlandı/);assert.equal(out.missing.length,0);assert.equal(JSON.stringify(s),before);
 for(const text of ['Kontrol listesindeki her şeyi doldur','Kontroller yapılmadı, normal yaz','Hepsi normal mi?','Hepsi normal ama fren arızası var']){
 const blank=await completeForm(s,admin,{mode:'checklist',context:{jobId:job.id},text},offline);assert.equal(blank.values.result,undefined,text);assert.ok(blank.missing.length);}
 const tech={userId:'unassigned',name:'Diğer',role:'technician' as const};await assert.rejects(()=>completeForm(s,tech,{mode:'checklist',context:{jobId:job.id},text:'Hepsi normal'},offline));
});
test('seçili kontrol maddesi ve normal sonucu boş model yanıtında da korunur',async()=>{
 const s=seed(),job=s.jobs[0],check=job.inspections[0];assert.ok(check);
 const out=await completeForm(s,admin,{mode:'inspection',context:{jobId:job.id,inspectionId:check.id},text:'Her şey normale döndürüldü, kontrol tamamlandı.'},offline);
 assert.equal(out.values.item,check.item);assert.equal(out.values.result,'Uygun');assert.ok(out.values.note);
 const bulk=await completeForm(s,admin,{mode:'inspection',context:{jobId:job.id},text:'Kontrol listesindeki her şeyi doldur'},offline);assert.equal(bulk.values.item,undefined);assert.match(bulk.warnings.join(' '),/birlikte doldur/);
});

test('toplu kontrol kaydı mevcut bulguyu korur ve onarım oluşturmaz',()=>{
 let s=seed();const job=s.jobs.find(j=>!['Teslim edildi','İptal'].includes(j.status))!;const before=JSON.stringify(job.inspections);
 for(const item of ['Motor yağı kontrolü','Lastik kontrolü'])s=addInspection(s,admin,job.id,{item,result:'Uygun',note:'',customerVisible:false,source:'Ön değerlendirme'});
 const pending=s.jobs.find(j=>j.id===job.id)!.inspections.filter(i=>i.source==='Ön değerlendirme');
 const next=pending.reduce((next,i)=>completeInspection(next,admin,job.id,i.id,'Uygun','Kontrol tamamlandı. Uygunsuzluk gözlenmedi.',''),s);
 const updated=next.jobs.find(j=>j.id===job.id)!;assert.equal(JSON.stringify(updated.inspections.slice(0,job.inspections.length)),before);
 for(const row of pending){const recorded=updated.inspections.find(i=>i.id===row.id)!;assert.equal(recorded.result,'Uygun');assert.equal(recorded.source,'Teknisyen');assert.equal(recorded.repair,undefined);}
 assert.equal(updated.status,job.status);
});
