import {test} from 'node:test';
import assert from 'node:assert/strict';
import {seed} from '../lib/seed';
import {allowedMoves,createEstimateDraft,sendEstimate,decideEstimate,moveJob,deliverJob,RuleError} from '../lib/rules';
import {jobWorkflow,isWorkflowQuestion,workflowPolicy} from '../lib/job-workflow';
import {assist} from '../lib/server/ai';
import {db} from '../lib/server/database';
import {flattenState} from '../lib/server/repository';
import type {Actor} from '../lib/types';
const admin:Actor={userId:'u-admin',role:'admin',name:'Yönetici'};
function offer(){let s=seed();const job=s.jobs[0];job.status='İnceleniyor';job.estimates=[];job.payments=[];job.insurance=undefined;
 s=createEstimateDraft(s,admin,job.id);s=sendEstimate(s,admin,job.id);const j=s.jobs.find(j=>j.id===job.id)!;
 return {s,job:j,tech:{userId:j.technicianId,role:'technician' as const,name:'Teknisyen'},customer:{userId:'customer',role:'customer' as const,name:'Müşteri',customerId:j.customerId}};
}
test('Onay bekliyor müşteri kararını bekler; atanan teknisyen aldığı kararı kaydedebilir',()=>{
 const {s,job,tech}=offer(),guide=jobWorkflow(job,tech);
 assert.equal(job.status,'Onay bekliyor');assert.match(guide.owner,/Müşteri/);assert.match(guide.yourStep,/kaydedebilirsiniz/);assert.equal(guide.permissions.mayRecordCustomerDecision,true);
 assert.ok(!allowedMoves(job,tech).includes('İşlemde'));
 const next=decideEstimate(s,tech,job.id,job.estimates.at(-1)!.id,'Onaylandı','Telefon','Müşteri kabul etti');assert.equal(next.jobs.find(j=>j.id===job.id)!.status,'İşlemde');
});
test('müşteri portal onayı iş emrini otomatik İşlemde yapar; teknisyen son kontrole ilerleyebilir',()=>{
 const {s,job,tech,customer}=offer();const next=decideEstimate(s,customer,job.id,job.estimates.at(-1)!.id,'Onaylandı','Portal','');const current=next.jobs.find(j=>j.id===job.id)!;
 assert.equal(current.status,'İşlemde');assert.equal(current.estimates.at(-1)!.decision?.channel,'Portal');assert.ok(allowedMoves(current,tech).includes('Son kontrol'));
 assert.match(jobWorkflow(current,tech).yourStep,/Son kontrole geç/);
 const checked=moveJob(next,tech,job.id,'Son kontrol').jobs.find(j=>j.id===job.id)!;
 assert.equal(checked.status,'Son kontrol');assert.ok(allowedMoves(checked,tech).includes('Teslime hazır'));assert.match(jobWorkflow(checked,tech).yourStep,/Teslime hazırla/);assert.ok(allowedMoves(checked,admin).includes('Teslime hazır'));
});
test('danışman müşteriden aldığı telefon kararını açıklamayla kaydeder',()=>{
 const {s,job}=offer(),advisor:Actor={userId:'u-advisor',role:'advisor',name:'Danışman'};
 assert.throws(()=>decideEstimate(s,advisor,job.id,job.estimates.at(-1)!.id,'Onaylandı','Telefon',''),RuleError);
 const next=decideEstimate(s,advisor,job.id,job.estimates.at(-1)!.id,'Onaylandı','Telefon','Müşteri telefon görüşmesinde kabul etti');assert.equal(next.jobs.find(j=>j.id===job.id)!.status,'İşlemde');
 assert.equal(jobWorkflow(job,advisor).permissions.mayRecordCustomerDecision,true);
});
test('reddedilen ilk teklifte teslim hazırlığı danışmana kalır; ek teklif reddinde önceki onaylı kapsam korunur',()=>{
 const {s,job,tech,customer}=offer();let next=decideEstimate(s,customer,job.id,job.estimates.at(-1)!.id,'Reddedildi','Portal','');let current=next.jobs.find(j=>j.id===job.id)!;
 assert.ok(!allowedMoves(current,tech).includes('İşlemde'));assert.ok(allowedMoves(current,admin).includes('Teslime hazır'));assert.match(jobWorkflow(current,tech).yourStep,/danışmana|Danışmana/);
 const original={...current.estimates[0],id:'approved-old',version:0,status:'Onaylandı' as const};current.estimates.unshift(original);
 assert.ok(allowedMoves(current,tech).includes('İşlemde'));assert.match(jobWorkflow(current,tech).explanation,/önceki onaylı kapsam/);
});
test('onaysız işe Son kontrol düğmesi verilmez ve teknisyen tesliminde bakiye kontrolü korunur',()=>{
 const {s,job,tech}=offer();job.status='İşlemde';assert.ok(!allowedMoves(job,tech).includes('Son kontrol'));assert.throws(()=>moveJob(s,tech,job.id,'Son kontrol'),RuleError);
 job.estimates[0].status='Onaylandı';job.estimates[0].lines=[{id:'cost',kind:'İşçilik',code:'TEST',name:'İşçilik',unit:'Adet',qty:1,unitPrice:10000,discountPct:0}];job.status='Teslime hazır';assert.equal(jobWorkflow(job,tech).permissions.mayDeliver,true);assert.throws(()=>deliverJob(s,tech,job.id,{note:'Teslim',nextServiceDate:'',nextServiceKm:0,allowBalance:false}),RuleError);
});
test('aşama ve onay soruları kurallı yardıma yönlenir; teknik teşhis sorusu ayrılır',()=>{
 for(const q of ['Onayı kim vermeli?','Teknisyen olarak bu aşamayı nasıl ilerleteceğim?','Müşteri onayı geldi ne yapmalıyım?','Son kontrole nasıl geçerim?'])assert.equal(isWorkflowQuestion(q),true,q);
 assert.equal(isWorkflowQuestion('Fren diskindeki çizikler için ne kontrol edilmeli?'),false);assert.match(workflowPolicy.autoProgress,/otomatik/);
 assert.equal(isWorkflowQuestion('Kasko şirketi dosyayı onayladı mı?'),false);assert.equal(isWorkflowQuestion('Onay bekliyor aşaması sigorta onayı mı?'),true);
});
test('AI teknisyenin onay sorusuna gerçek iş kuralından cevap verir; dış model çağrılmaz',async t=>{
 process.env.DATABASE_URL='postgres://test:test@127.0.0.1:5432/test';const pool=db();t.after(()=>pool.end());const {s,job,tech}=offer(),rows=flattenState(s);
 t.mock.method(pool,'query',async(sql:string)=>{assert.ok(sql.startsWith('select jsonb_build_object'));return {rows:[{data:{...rows,control:{revision:1,seq_customer:1,seq_appointment:1,seq_job:1}}}]};});
 t.mock.method(globalThis,'fetch',async()=>{throw Error('Dış model çağrılmamalı');});
 const response=await assist(tech,{task:'guide',text:'Onayı kim vermeli? Teknisyen olarak nasıl ilerleteceğim? '+ 'İş akışını ayrıntılı anlat. '.repeat(30),pageContext:{path:'/is-emirleri/detay',id:job.id}});
 assert.ok('answer' in response);if('answer' in response){assert.match(response.answer,/Müşteri|müşteri/);assert.match(response.answer,/kaydedebilirsiniz/);assert.match(response.answer,/isteğe bağlı/);assert.equal(response.engine,'Servis iş kuralları');assert.ok('action' in response&&response.action?.href.endsWith('&tab=estimate'));}
});

test('atanan teknisyen bakiyesi kapanmış aracı teslim eder; başka teknisyen edemez',()=>{
 const {s,job,tech}=offer();job.status='Teslime hazır';job.estimates=[];job.payments=[];
 const args={note:'Araç müşteriye teslim edildi',nextServiceDate:'',nextServiceKm:0,allowBalance:false};
 assert.throws(()=>deliverJob(s,{...tech,userId:'other-tech'},job.id,args),RuleError);
 const next=deliverJob(s,tech,job.id,args);assert.equal(next.jobs.find(j=>j.id===job.id)!.status,'Teslim edildi');
 assert.equal(isWorkflowQuestion('Teknisyen olarak teslimi nasıl yaparım?'),true);
});
