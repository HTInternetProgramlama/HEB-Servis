import {test} from 'node:test';
import assert from 'node:assert/strict';
import {seed} from '../lib/seed';
import {localChecklist} from '../lib/server/checklist-completion';
import {completeForm,type FormModel} from '../lib/server/form-completion';
import {validCommand} from '../lib/server/validation';
import {guardsFor} from '../lib/entity-guard';
import type {Actor} from '../lib/types';
const actor:Actor={userId:'u-admin',role:'admin',name:'Yönetici'};
const offline:FormModel=async()=>({ok:false,notice:'Test modeli kapalı'});
function scenario(){const s=seed(),job=s.jobs[0];job.inspections=['Fren hidroliği seviyesi','Ön fren balata kalınlığı','Lastik diş derinliği','Motor yağı seviyesi'].map((item,n)=>({id:`check-${n}`,item,result:'Uygun',note:'',source:'Ön değerlendirme',by:'Test',at:new Date().toISOString(),customerVisible:false}));return {s,job,context:{jobId:job.id}};}

test('tek mesajdaki istisnalar ve gerisi ayrı sonuçlara dönüşür',async()=>{
 const {s,context}=scenario();const out=await completeForm(s,actor,{mode:'checklist',context,text:'Fren hidroliği takip edilmeli, lastikler acil, gerisi full tamamlandı.'},offline);
 const rows=out.values.checks as any[];assert.equal(rows.length,4);
 assert.equal(rows.find(r=>r.inspectionId==='check-0').result,'Takip edilmeli');
 assert.equal(rows.find(r=>r.inspectionId==='check-1').result,'Uygun');
 assert.equal(rows.find(r=>r.inspectionId==='check-2').result,'Acil');
 assert.equal(rows.find(r=>r.inspectionId==='check-3').result,'Uygun');
});
test('model seçili tüm listeyi ve düzeltme taslağını görür; bilinmeyen id uygulanmaz',async()=>{
 const {s,context}=scenario();let called=false;
 const model:FormModel=async(_system,prompt,schema)=>{called=true;const data=JSON.parse(prompt);assert.equal(data.checks.length,4);assert.equal(data.checks[0].id,'check-0');assert.equal(data.current.checks[0].result,'Uygun');assert.ok(!data.activeJobs);return {ok:true,engine:'Test modeli',data:schema.parse({checks:[{inspectionId:'check-0',result:'Takip edilmeli',note:'Hidrolik seviyesi izlenmeli.',actionNote:''},{inspectionId:'other-job-check',result:'Acil',note:'Tahmin',actionNote:''}],reply:'İstenen madde düzeltildi.',warnings:[]})};};
 const out=await completeForm(s,actor,{mode:'checklist',context,current:{checks:[{inspectionId:'check-0',result:'Uygun',note:'Normal',actionNote:''}]},text:'Hidroliği takip edilmeli olarak değiştir.'},model);assert.equal(called,true);assert.equal((out.values.checks as any[]).length,1);assert.equal((out.values.checks as any[])[0].result,'Takip edilmeli');assert.ok(out.warnings.length);
});
test('kayıtlı sonuç hedefli olarak değiştirilebilir; belirsiz doldur isteği bulgu üretmez',()=>{
 const {s,job,context}=scenario();job.inspections[0].source='Teknisyen';job.inspections[0].note='Normal';
 assert.equal(localChecklist(s,context,'Fren hidroliğini takip edilmeli olarak değiştir')[0].result,'Takip edilmeli');
 assert.deepEqual(localChecklist(s,context,'Hepsini doldur'),[]);
 assert.deepEqual(localChecklist(s,context,'Kontrolleri yapmadım, hepsi normal yaz'),[]);
});
test('yeni düzeltme komutu doğrulanır ve iş emrinin eşzamanlı değişiklik korumasını taşır',()=>{
 const {s,job}=scenario();const command={name:'updateInspectionResult' as const,args:[job.id,'check-0','Takip edilmeli','Seviye izlenmeli','']};
 assert.equal(validCommand(command),true);assert.ok(Object.keys(guardsFor([command],s)).length);
 assert.equal(validCommand({...command,args:[job.id,'check-0','Onarıldı','Yapıldı','']}),false);
});
