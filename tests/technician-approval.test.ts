import {test} from 'node:test';import assert from 'node:assert/strict';
import {seed} from '../lib/seed';import {createEstimateDraft,sendEstimate,decideEstimate,can,latestEstimate,RuleError} from '../lib/rules';
import {jobWorkflow,generalWorkflowAnswer} from '../lib/job-workflow';
import {visibleState} from '../lib/server/service';
import {flattenState} from '../lib/server/repository';
import {workshopKnowledge} from '../lib/server/workshop-knowledge';
import type {Actor} from '../lib/types';
const admin:Actor={userId:'u-admin',role:'admin',name:'Yönetici'};
function fixture(){let s=seed(),id=s.jobs[0].id;const job=s.jobs[0];job.status='İnceleniyor';job.estimates=[];job.payments=[];job.insurance=undefined;
 s=createEstimateDraft(s,admin,id);s=sendEstimate(s,admin,id);const j=s.jobs.find(j=>j.id===id)!;return {s,id,job:j,tech:{userId:j.technicianId,role:'technician' as const,name:s.users.find(u=>u.id===j.technicianId)!.name}};}
test('atanan teknisyen telefon veya sözlü/yüz yüze onayı kaydeder; karar kimin ne zaman kaydettiğini içerir',()=>{
 for(const channel of ['Telefon','Şube'] as const){const {s,id,job,tech}=fixture(),at=new Date('2026-12-18T09:00:00Z');
  const n=decideEstimate(s,tech,id,latestEstimate(job)!.id,'Onaylandı',channel,'Müşteri yüz yüze tüm kalemleri kabul etti',at),updated=n.jobs.find(j=>j.id===id)!,decision=latestEstimate(updated)!.decision!;
  assert.equal(updated.status,'İşlemde');assert.equal(decision.by,tech.name);assert.equal(decision.channel,channel);assert.equal(decision.at,at.toISOString());assert.match(decision.note,/kabul etti/);assert.equal(updated.history.at(-1)!.by,tech.name);
  const persisted=flattenState(n).estimates.find(e=>e.id===latestEstimate(updated)!.id)!;assert.equal(persisted.decision_by,tech.userId);assert.equal(persisted.decision_note,decision.note);
 }});
test('teknisyen başka teknisyene atanmış işte müşteri kararı kaydedemez',()=>{
 const {s,id,job,tech}=fixture();const original=JSON.stringify(s);
 assert.throws(()=>decideEstimate(s,{...tech,userId:'another-technician'},id,latestEstimate(job)!.id,'Onaylandı','Telefon','Müşteri onay verdi'),/size atanan/);assert.equal(JSON.stringify(s),original);
 assert.equal(jobWorkflow(job,{...tech,userId:'another-technician'}).permissions.mayRecordCustomerDecision,false);
});
test('açıklamasız müşteri kararı veya personelin Portal kanalıyla kayıt açması reddedilir',()=>{
 const {s,id,job,tech}=fixture();
 for(const result of ['Onaylandı','Reddedildi'] as const){assert.throws(()=>decideEstimate(s,tech,id,latestEstimate(job)!.id,result,'Telefon',''),/açıklama/);assert.throws(()=>decideEstimate(s,tech,id,latestEstimate(job)!.id,result,'Portal','Görüşmede onay alındı'),/Personel/);}
});
test('teknisyen sözlü ret kaydını açıklamasıyla girer; onarıma otomatik geçilmez',()=>{
 const {s,id,job,tech}=fixture();const n=decideEstimate(s,tech,id,latestEstimate(job)!.id,'Reddedildi','Şube','Müşteri kapsamı kabul etmedi'),updated=n.jobs.find(j=>j.id===id)!;
 assert.equal(updated.status,'Onay bekliyor');assert.equal(latestEstimate(updated)!.status,'Reddedildi');assert.match(updated.history.at(-1)!.note,/reddedildi/);assert.equal(updated.history.at(-1)!.by,tech.name);
});
test('taslak, eski sürüm, kapanmış iş veya daha önce kararlaştırılmış teklif için yeni karar girilemez',()=>{
 const {s,id,job,tech}=fixture(),estimate=latestEstimate(job)!;
 const approved=decideEstimate(s,tech,id,estimate.id,'Onaylandı','Telefon','Müşteri kabul etti');assert.throws(()=>decideEstimate(approved,tech,id,estimate.id,'Onaylandı','Telefon','Tekrar kabul etti'),/zaten|gönderilmemiş/);
 const draft=createEstimateDraft(s,admin,id);assert.throws(()=>decideEstimate(draft,tech,id,estimate.id,'Onaylandı','Telefon','Müşteri kabul etti'),/artık geçerli değil/);assert.throws(()=>decideEstimate(draft,tech,id,latestEstimate(draft.jobs.find(j=>j.id===id)!)!.id,'Onaylandı','Telefon','Müşteri kabul etti'),/gönderilmemiş/);
 for(const status of ['Teslim edildi','İptal'] as const){const closed=structuredClone(s);closed.jobs.find(j=>j.id===id)!.status=status;assert.throws(()=>decideEstimate(closed,tech,id,estimate.id,'Onaylandı','Telefon','Müşteri kabul etti'),RuleError);}
});
test('karar kaydetme yetkisi teklif düzenleme, tahsilat veya diğer işler için yetki açmaz',()=>{
 const {s,id,tech}=fixture();assert.equal(can(tech,'estimate.decide'),true);assert.equal(can(tech,'estimate.write'),false);assert.equal(can(tech,'payment.write'),false);assert.equal(can(tech,'settings.write'),false);
 const view=visibleState(s,tech);assert.ok(view.jobs.every(j=>j.technicianId===tech.userId));assert.ok(view.jobs.find(j=>j.id===id));assert.ok(view.jobs.every(j=>!j.payments.length));
 assert.match(generalWorkflowAnswer(),/portal.*zorunlu değildir/);assert.match(generalWorkflowAnswer(),/atanmış teknisyen/);
});
test('teknisyenin teklif sorusunda miktar ve fiyat doğru birimde verilir; tahsilatlar açılmaz',()=>{
 const {s,id,job,tech}=fixture(),offer=latestEstimate(job)!;
 const knowledge=workshopKnowledge(s,tech,'Teklifte hangi kalemlere onay vereceğim?',{jobId:id},{},'record');
 const target=knowledge.data.targetJob as unknown as {offers:{lines:{qty:number;unitPrice:number}[]}[];payments?:unknown;balance?:unknown};
 assert.equal(target.offers.length,1);assert.equal(target.offers[0].lines[0].qty,offer.lines[0].qty/100);assert.equal(target.offers[0].lines[0].unitPrice,offer.lines[0].unitPrice/100);assert.equal(target.payments,undefined);assert.equal(target.balance,undefined);
});
