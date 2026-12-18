import {test} from 'node:test';
import assert from 'node:assert/strict';
import {seed} from '../lib/seed';
import {completeForm,type FormModel} from '../lib/server/form-completion';
import {recordInspectionRepair,recordInspectionRepairWithParts,portalView} from '../lib/rules';
import type {Actor,Inspection} from '../lib/types';
import type {WorkRow} from '../lib/form-assistant';
import {collect,replay,recordInspectionRepair as captureVerification} from '../lib/commands';
const admin:Actor={userId:'u-admin',name:'Yönetici',role:'admin'};
const offline:FormModel=async()=>({ok:false,notice:'Test modeli kapalı'});
function scenario(){const s=seed(),job=s.jobs[0];job.status='İşlemde';job.inspections=['Fren hidroliği','Ön balatalar','Lastikler','Motor yağı','Akü'].map((item,n):Inspection=>({id:`i${n}`,item,result:n<3?'Takip edilmeli':'Uygun',note:'Teknisyen muayenesi',source:n===4?'Ön değerlendirme':'Teknisyen',by:'Test',at:new Date().toISOString(),customerVisible:false}));return {s,job,context:{jobId:job.id}};}
function model(rows:WorkRow[],inspect?:(prompt:any)=>void):FormModel{return async(_system,prompt,schema)=>{inspect?.(JSON.parse(prompt));return {ok:true,engine:'Test modeli',data:schema.parse({workRows:rows,reply:'İşlemler için taslak hazır.',warnings:[]})};};}
const row=(id:string,repairNote:string|null='Gerekli onarım tamamlandı.',verificationNote:string|null='Onarım sonrası son kontrol yapıldı.'):WorkRow=>({inspectionId:id,repairNote,verificationNote,parts:[]});

test('tüm sorunlu maddelerin onarım ve son kontrolü tek taslakta, doğru sırada kaydedilir',async()=>{
 const {s,job,context}=scenario(),before=JSON.stringify(s);
 const draft=await completeForm(s,admin,{mode:'worklist',context,text:'Listedeki tüm bulguların onarımı tamamlandı. Hepsinin son kontrolü de yapıldı, sorun görülmedi.'},offline);
 const rows=draft.values.workRows as WorkRow[];assert.equal(rows.length,3);assert.ok(rows.every(r=>r.repairNote&&r.verificationNote));assert.equal(JSON.stringify(s),before);
 const next=rows.reduce((next,r)=>{next=recordInspectionRepairWithParts(next,admin,job.id,r.inspectionId,r.repairNote!,[]);return recordInspectionRepair(next,admin,job.id,r.inspectionId,'verify',r.verificationNote!);},s);
 assert.ok(next.jobs[0].inspections.slice(0,3).every(i=>i.repair?.verification));assert.equal(next.jobs[0].inspections[3].repair,undefined);assert.equal(next.jobs[0].inspections[4].repair,undefined);assert.equal(next.jobs[0].status,job.status);
});
test('yalnız onarım tamamlandı demek son kontrolü oluşturmaz; hepsini yap isteği kayıt uydurmaz',async()=>{
 const {s,context}=scenario();
 const repair=await completeForm(s,admin,{mode:'worklist',context,text:'Hepsinin onarımı tamamlandı'},offline);assert.ok((repair.values.workRows as WorkRow[]).every(r=>r.repairNote&&!r.verificationNote));
 const blank=await completeForm(s,admin,{mode:'worklist',context,text:'Hepsini yap'},model([row('i0')]));assert.deepEqual(blank.values.workRows,[]);assert.ok(blank.warnings.length);
});
test('tüm son kontroller yalnız kaydedilmiş onarımlara eklenir; mevcut işlemler korunur',async()=>{
 const {s,job,context}=scenario();job.inspections[0].repair={note:'Hidrolik yenilendi.',by:'Test',at:new Date().toISOString()};job.inspections[1].repair={note:'Balata yenilendi.',by:'Test',at:new Date().toISOString(),verification:{note:'Normal',by:'Test',at:new Date().toISOString()}};
 const out=await completeForm(s,admin,{mode:'worklist',context,text:'Hepsinin son kontrolü yapıldı, normal.'},offline);const rows=out.values.workRows as WorkRow[];assert.equal(rows.length,1);assert.equal(rows[0].inspectionId,'i0');assert.equal(rows[0].repairNote,null);assert.ok(rows[0].verificationNote);assert.ok(out.warnings.some(w=>w.includes('Lastikler')));
});
test('model istisnayı işler; yalnız seçili işteki doğrulanmış sorunları görür',async()=>{
 const {s,context}=scenario();const out=await completeForm(s,admin,{mode:'worklist',context,text:'Lastikler hariç hepsinin onarımı tamamlandı, son kontrolü de yapıldı. Lastikler parça bekliyor.'},model([row('i0'),row('i1'),row('foreign'),row('i3'),row('i4')],p=>{assert.equal(p.eligible.length,3);assert.ok(!p.activeJobs);assert.equal(p.eligible[0].id,'i0');}));
 assert.deepEqual((out.values.workRows as WorkRow[]).map(r=>r.inspectionId),['i0','i1']);assert.ok(out.warnings.length);
});
test('onarımı olmayan maddeye yalnız son kontrol taslağı verilmez',async()=>{
 const {s,context}=scenario();const out=await completeForm(s,admin,{mode:'worklist',context,text:'Hepsinin son kontrolü yapıldı.'},model([row('i0',null)]));assert.deepEqual(out.values.workRows,[]);assert.match(out.warnings.join(' '),/önce yapılan onarımı/);
});
test('toplu onarım asistanı başka teknisyenin işine erişemez',async()=>{
 const {s,context}=scenario();await assert.rejects(()=>completeForm(s,{userId:'other',name:'Diğer',role:'technician'},{mode:'worklist',context,text:'Hepsinin onarımı tamamlandı'},offline));
});
test('doğrulanmış eski gizli bayraklı bulgular ve onarımlar rapora girer; öneriler ve iç notlar girmez',()=>{
 const {s,job}=scenario();job.inspections[0].repair={note:'Onarım tamamlandı',by:'Test',at:new Date().toISOString()};
 const customer:Actor={userId:'customer',name:'Müşteri',role:'customer',customerId:job.customerId};const view=portalView(s,customer),shown=view.jobs.find(j=>j.id===job.id)!;
 assert.equal(shown.inspections.length,4);assert.ok(shown.inspections.every(i=>i.customerVisible));assert.ok(shown.inspections.find(i=>i.id==='i0')?.repair);assert.equal('notes' in view,false);
});

test('son kontrolleri sorunsuz ifadesi eksik model yanıtında da tüm onarımlara eklenir',async()=>{
 const {s,job,context}=scenario();for(const i of job.inspections.slice(0,3))i.repair={note:'Onarım tamamlandı',by:'Test',at:new Date().toISOString()};
 for(const text of ['Hepsinin son kontrolleri sorunsuz','Son kontrolleri ekle','Sonkontrollerini kaydet','Hepsini kontrol ettim, sorun yok']){
 const out=await completeForm(s,admin,{mode:'worklist',context,text},model([]));const rows=out.values.workRows as WorkRow[];assert.equal(rows.length,3,text);assert.ok(rows.every(r=>r.verificationNote&&!r.repairNote),text);
 const next=rows.reduce((next,r)=>recordInspectionRepair(next,admin,job.id,r.inspectionId,'verify',r.verificationNote!),s);assert.ok(next.jobs[0].inspections.slice(0,3).every(i=>i.repair?.verification));
 }
});
test('ikinci mesajda son kontroller eklenirken kaydedilmemiş onarım taslağı ve tüm satırlar korunur',async()=>{
 const {s,context}=scenario(),workRows=[row('i0','Hidrolik yenilendi.',null),row('i1','Balatalar değiştirildi.',null),row('i2','Lastik işlemi tamamlandı.',null)];
 const out=await completeForm(s,admin,{mode:'worklist',context,current:{workRows},history:[{role:'user',text:'Hepsinin onarımı tamamlandı'}],text:'Son kontrolleri de ekle'},model([row('i0',null,'Son kontrolde sorun görülmedi.')]));
 const rows=out.values.workRows as WorkRow[];assert.equal(rows.length,3);assert.ok(rows.every(r=>r.repairNote&&r.verificationNote));assert.equal(rows.find(r=>r.inspectionId==='i0')!.repairNote,'Hidrolik yenilendi.');
});
test('istisna ve son kontrolü ekleme talimatı otomatik tamamlama ile bozulmaz',async()=>{
 const {s,job,context}=scenario();for(const i of job.inspections.slice(0,3))i.repair={note:'Onarım tamamlandı',by:'Test',at:new Date().toISOString()};
 const out=await completeForm(s,admin,{mode:'worklist',context,text:'Lastikler hariç hepsinin son kontrolleri sorunsuz'},model([row('i0',null),row('i1',null)]));assert.deepEqual((out.values.workRows as WorkRow[]).map(r=>r.inspectionId),['i0','i1']);
 const no=await completeForm(s,admin,{mode:'worklist',context,text:'Son kontrolleri ekleme'},model([row('i0',null)]));assert.deepEqual(no.values.workRows,[]);
});

test('kullanıcının aynen yazdığı kibar ve hatalı son kontrol talebi tüm bekleyen kayıtları hazırlar ve toplu komutlara aktarılır',async()=>{
 const {s,job,context}=scenario();
 for(const i of job.inspections.slice(0,3))i.repair={note:'Onarım tamamlandı',by:'Test',at:new Date().toISOString()};
 job.inspections[1].repair!.verification={note:'Önceden kontrol edildi',by:'Test',at:new Date().toISOString()};
 for(const text of ['son kontelleri de tamamlar mısın? uygun biçimde doldur','Son kontrelleri de tamamlar mısınız?','Son kontrolleri de tamamlar mısın? uygun biçimde doldur']){
  const draft=await completeForm(s,admin,{mode:'worklist',context,text},model([]));
  const rows=draft.values.workRows as WorkRow[];
  assert.deepEqual(rows.map(r=>r.inspectionId),['i0','i2'],text);assert.ok(rows.every(r=>r.verificationNote&&!r.repairNote));
  assert.match(draft.reply,/2 son kontrol taslağı/);
  const change=(state:typeof s,actor:Actor)=>rows.reduce((next,r)=>captureVerification(next,actor,job.id,r.inspectionId,'verify',r.verificationNote!),state);
  const commands=collect(change,s,admin);assert.equal(commands.length,2);assert.ok(commands.every(c=>c.name==='recordInspectionRepair'&&c.args[2]==='verify'));
  let saved=s;for(const command of commands)saved=recordInspectionRepair(saved,admin,command.args[0] as string,command.args[1] as string,'verify',command.args[3] as string);
  replay(change,saved,admin);assert.ok(saved.jobs[0].inspections.slice(0,3).every(i=>i.repair?.verification));
  assert.equal(saved.jobs[0].inspections[1].repair!.verification!.note,'Önceden kontrol edildi');
 }
});

test('muayene sonucu hakkında gerçek soru veya yapılmadı ifadesi kibar kayıt isteği sayılmaz',async()=>{
 const {s,job,context}=scenario();job.inspections[0].repair={note:'Onarım tamamlandı',by:'Test',at:new Date().toISOString()};
 for(const text of ['Hepsinin son kontrolleri normal mi?','Son kontrolleri yapılmadı, kaydetme']){
  const draft=await completeForm(s,admin,{mode:'worklist',context,text},model([row('i0',null)]));assert.deepEqual(draft.values.workRows,[],text);
 }
});
