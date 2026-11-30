import test from 'node:test';
import assert from 'node:assert/strict';
import { seed } from '../lib/seed';
import * as rules from '../lib/rules';
import { motivationView, specialties, developmentProgress, teamProgress } from '../lib/motivation';
import { visibleState } from '../lib/server/service';
import { flattenState, readRelationalState } from '../lib/server/repository';
import { validCommand } from '../lib/server/validation';
import { collect, thankTechnician as clientThanks, recognizePeer as clientPeer } from '../lib/commands';
import type { Actor, State } from '../lib/types';
const clock = new Date('2026-12-01T10:00:00+03:00');
function setup() {
 const s=seed(clock);const a=(role:string):Actor=>{const u=s.users.find(u=>u.role===role)!;return {userId:u.id,name:u.name,role:u.role,customerId:u.customerId};};
 const admin=a('admin'),tech=a('technician'),customer=a('customer'),advisor=a('advisor');
 const second=s.users.find(u=>u.role==='technician'&&u.id!==tech.userId)!;
 const job=s.jobs.find(j=>j.customerId===customer.customerId)!;job.status='Teslim edildi';job.technicianId=tech.userId;job.deliveredAt='2026-12-01T09:00:00+03:00';job.promisedAt=job.deliveredAt;
 return {s,admin,tech,customer,advisor,second,job};
}
test('motivasyon: müşteri yalnız kendi teslim edilmiş işine bir kez, boş/200 karakter mesajla teşekkür eder',()=>{
 const {s,customer,tech,job}=setup();const before=structuredClone(s);
 const next=rules.thankTechnician(s,customer,job.id,'',clock);assert.equal(next.recognitions?.length,1);assert.deepEqual(s,before);
 assert.throws(()=>rules.thankTechnician(next,customer,job.id,'Tekrar',clock),/zaten/);
 assert.doesNotThrow(()=>rules.thankTechnician(s,customer,job.id,'x'.repeat(200),clock));
 assert.throws(()=>rules.thankTechnician(s,customer,job.id,'x'.repeat(201),clock),/200/);
 assert.throws(()=>rules.thankTechnician(s,tech,job.id,'',clock),/müşteri/);
 assert.throws(()=>rules.thankTechnician(s,{...customer,customerId:'başkası'},job.id,'',clock),/kendi/);
 assert.throws(()=>rules.thankTechnician({...s,jobs:s.jobs.map(j=>j.id===job.id?{...j,status:'İşlemde'}:j)},customer,job.id,'',clock),/teslim/);
});
test('motivasyon: personel ayda iki akran takdiri verir, kendine/müşteri hesabından veremez',()=>{
 const {s,tech,second,customer}=setup();
 assert.throws(()=>rules.recognizePeer(s,tech,tech.userId,'',clock),/Kendinize/);
 assert.throws(()=>rules.recognizePeer(s,customer,second.id,'',clock),/personele/);
 assert.throws(()=>rules.recognizePeer(s,tech,second.id,'x'.repeat(141),clock),/140/);
 let next=rules.recognizePeer(s,tech,second.id,'Teşekkürler',clock);next=rules.recognizePeer(next,tech,second.id,'',clock);
 assert.throws(()=>rules.recognizePeer(next,tech,second.id,'',clock),/en fazla 2/);
 assert.doesNotThrow(()=>rules.recognizePeer(next,tech,second.id,'',new Date('2027-01-01T00:00:00+03:00')));
 const boundary=rules.recognizePeer(s,tech,second.id,'',new Date('2026-11-30T21:00:00Z'));
 assert.equal(boundary.recognitions!.length,1);
});
test('motivasyon: admin iki hedef sınırını ve metrik/değer/tarih doğrulamasını uygular',()=>{
 const {s,admin,advisor,tech}=setup();const goal={metric:'deliveries' as const,target:5,deadline:'2026-12-31'};
 assert.throws(()=>rules.setTechnicianGoals(s,advisor,tech.userId,[goal],clock),/yönetici/);
 assert.throws(()=>rules.setTechnicianGoals(s,admin,tech.userId,[goal,goal,goal],clock),/2 hedef/);
 assert.throws(()=>rules.setTechnicianGoals(s,admin,tech.userId,[{...goal,target:0}],clock),/değeri/);
 assert.throws(()=>rules.setTechnicianGoals(s,admin,tech.userId,[{...goal,metric:'onTime',target:101}],clock),/değeri/);
 assert.throws(()=>rules.setTechnicianGoals(s,admin,tech.userId,[{...goal,deadline:'2026-02-30'}],clock),/tarihi/);
 assert.throws(()=>rules.setTechnicianGoals(s,admin,tech.userId,[{...goal,metric:'root' as never}],clock),/metriği/);
 let next=rules.setTechnicianGoals(s,admin,tech.userId,[goal],clock);
 assert.equal(next.settings.motivation!.goals[tech.userId].length,1);
 assert.throws(()=>rules.updateSettings(s,admin,next.settings),/kendi yönetim/);
 next=rules.setTechnicianGoals(next,admin,tech.userId,[],clock);assert.equal(next.settings.motivation!.goals[tech.userId].length,0);
});
test('motivasyon: takım hedefi admin, oran ve ay doğrulaması; veri yokken hedef tutmaz',()=>{
 const {s,admin,tech}=setup();const input={month:'2026-12',target:85,reward:'Ekip eğitimi'};
 assert.throws(()=>rules.setTeamGoal(s,tech,input),/yönetici/);
 assert.throws(()=>rules.setTeamGoal(s,admin,{...input,month:'2026-13'}),/Ay/);
 assert.throws(()=>rules.setTeamGoal(s,admin,{...input,target:101}),/Oran/);
 assert.throws(()=>rules.setTeamGoal(s,admin,{...input,reward:'x'.repeat(201)}),/200/);
 const next=rules.setTeamGoal({...s,jobs:[]},admin,input);assert.equal(teamProgress(next,clock)!.achieved,false);
});
test('motivasyon: uzmanlık 5/10 teslimden hesaplanır, hedefler ve önceki ay karşılaştırılır',()=>{
 const {s,admin,tech,job}=setup();s.jobs=Array.from({length:10},(_,i)=>({...structuredClone(job),id:'job'+i,deliveredAt:'2026-12-01T11:00:00+03:00',promisedAt:'2026-12-01T11:00:00+03:00',inspections:[]}));
 let next=rules.setTechnicianGoals(s,admin,tech.userId,[{metric:'deliveries',target:5,deadline:'2026-12-31'}],clock);
 const later=new Date('2026-12-02T12:00:00+03:00');assert.match(specialties(next,tech.userId,later)[0],/kıdemli/);
 assert.match(specialties({...next,jobs:next.jobs.slice(0,5)},tech.userId,later)[0],/uzmanı/);
 assert.equal(specialties({...next,jobs:next.jobs.slice(0,4)},tech.userId,later).length,0);
 const progress=developmentProgress(next,tech.userId,later)[0];assert.equal(progress.current,10);assert.equal(progress.progress,100);assert.equal(progress.achieved,true);assert.equal(progress.delta,10);
 next=rules.setTeamGoal(next,admin,{month:'2026-12',target:85,reward:''});assert.equal(teamProgress(next,later)!.achieved,true);
});
test('motivasyon: rol filtreleri, yalnız kendi mesajları, müşteri yalnız teknisyen adı',()=>{
 const {s,admin,tech,customer,second,job}=setup();let next=rules.thankTechnician(s,customer,job.id,'Özel müşteri mesajı',clock);
 next=rules.recognizePeer(next,admin,second.id,'Başkasına özel mesaj',clock);
 const tv=visibleState(next,tech);assert.equal(tv.recognitions!.length,1);assert.equal(tv.recognitions![0].fromCustomer,undefined);assert.equal(tv.recognitions![0].jobId,undefined);
 assert.equal(JSON.stringify(tv).includes('Başkasına özel mesaj'),false);assert.equal(tv.motivationView!.counts[second.id].peer,1);
 const cv=visibleState(next,customer);assert.equal(cv.recognitions!.length,1);assert.equal(cv.jobTechnicianNames![job.id],tech.name.split(' ')[0]);
 assert.equal(cv.motivationView!.counts[second.id],undefined);
 assert.equal(collect((st,a)=>clientThanks(st,a,job.id,''),visibleState(s,customer),customer).length,1);
 assert.equal(collect((st,a)=>clientPeer(st,a,second.id,''),visibleState(s,tech),tech).length,1);
});
test('motivasyon: API şeması sınırlar, repository motivation ve recognitions roundtrip',async()=>{
 const {s,admin,tech,customer,job}=setup();let next=rules.setTechnicianGoals(s,admin,tech.userId,[{metric:'findings',target:10,deadline:'2026-12-31'}],clock);next=rules.thankTechnician(next,customer,job.id,'Sağ olun',clock);
 assert.equal(validCommand({name:'thankTechnician',args:[job.id,'x'.repeat(201)]}),false);
 assert.equal(validCommand({name:'setTechnicianGoals',args:[tech.userId,[{metric:'root',target:1,deadline:'2026-12-31'}]]}),false);
 const rows=flattenState(next);assert.equal(rows.recognitions[0].from_customer,customer.customerId);assert.deepEqual(rows.settings[0].motivation,next.settings.motivation);
 const data={...rows,control:{seq_customer:next.seq.customer,seq_job:next.seq.job,seq_appointment:next.seq.appointment,revision:1}};
 const client={query:async()=>({rows:[{data}]})} as unknown as Parameters<typeof readRelationalState>[0];
 const read=await readRelationalState(client);assert.deepEqual(read.state.recognitions,next.recognitions);assert.deepEqual(read.state.settings.motivation,next.settings.motivation);
 assert.equal(motivationView(read.state,tech.userId,clock).counts[tech.userId].customer,1);
});


test('motivasyon: akran aylık kotası İstanbul ay sınırında sıfırlanır',()=>{
 const {s,tech,second}=setup();const last=new Date('2026-11-30T20:59:59Z');
 let next=rules.recognizePeer(s,tech,second.id,'',last);next=rules.recognizePeer(next,tech,second.id,'',last);
 assert.throws(()=>rules.recognizePeer(next,tech,second.id,'',last),/en fazla 2/);
 assert.doesNotThrow(()=>rules.recognizePeer(next,tech,second.id,'',new Date('2026-11-30T21:00:00Z')));
});
