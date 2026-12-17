import {test} from 'node:test';
import assert from 'node:assert/strict';
import {seed} from '../lib/seed';
import type {Actor} from '../lib/types';
import {guideRecordContext,knowledgeVault,mentionedPlates,workshopKnowledge} from '../lib/server/workshop-knowledge';
import {conversationTurn} from '../lib/server/ai';
import {db} from '../lib/server/database';
import {flattenState} from '../lib/server/repository';
import type {ConversationMessage} from '../lib/ai-conversations';
const admin:Actor={userId:'u-admin',role:'admin',name:'Yönetici'};
function fixture(){const s=seed(),original=s.vehicles[0],originalJob=s.jobs[0];
  s.vehicles.push({...original,id:'v-fleet100',plate:'58FLE100',brand:'Renault',model:'Megane 1.5 dCi'});
  s.jobs.push({...structuredClone(originalJob),id:'j-fleet100',no:'İE-2026-0999',vehicleId:'v-fleet100',status:'İnceleniyor',inspections:Array.from({length:11},(_,n)=>({...originalJob.inspections[0],id:'finding-'+n,item:'Kontrol '+n,photoPath:n===10?'private/photo.jpg':undefined}))});return s;
}
test('58 fle 100 boşluk, küçük harf veya ayraçlarla aynı plakaya çözülür',()=>{
 for(const text of ['58 fle 100 bu arabaya bakalım mı birlikte','58FLE100','58   FLE  100','58-FLE-100'])assert.deepEqual(mentionedPlates(text),['58FLE100']);
 assert.deepEqual(mentionedPlates('03L 906 023 parça kodu'),[]);
});
test('plaka mesajda ve kayıtta aynı REF olur; kayıt araması gizlilik maskelemesinden önce yapılır',()=>{
 const s=fixture(),vault=knowledgeVault(s);
 assert.equal(vault.mask('58 fle 100'),vault.mask('58FLE100'));assert.ok(!vault.mask('58 fle 100').includes('[PLAKA]'));
 assert.equal(vault.restore(vault.mask('58 fle 100')),'58FLE100');
});
test('yazılan plaka açık sayfayı geçersiz kılar; sonraki mesaj aynı aracın bağlamını kullanır',()=>{
 const s=fixture();const first=guideRecordContext(s,admin,'58 fle 100 bu arabaya bakalım mı birlikte',{path:'/araclar/detay',id:s.vehicles[0].id});
 assert.equal(first.context.vehicleId,'v-fleet100');assert.equal(first.context.jobId,'j-fleet100');assert.deepEqual(first.lookup.matchedVehicleIds,['v-fleet100']);
 const next=guideRecordContext(s,admin,'Peki bu aracın geçmişinde ne var?',{path:'/gunluk'},first.context);assert.equal(next.context.vehicleId,'v-fleet100');
 const global=guideRecordContext(s,admin,'Teknisyenlerin iş yükünü karşılaştır',{path:'/gunluk'},first.context);assert.equal(global.section,'workshop');assert.equal(global.context.vehicleId,undefined);
});
test('seçili aracın 11. kontrolü, fotoğraf varlığı, işlem geçmişi ve finansı rol kapsamında okunur',()=>{
 const s=fixture(),resolved=guideRecordContext(s,admin,'58 fle 100 incele');const info=workshopKnowledge(s,admin,'58 fle 100 incele',resolved.context,{},resolved.section);
 assert.equal(info.data.targetJob?.checks.length,11);assert.equal((info.data.targetJob?.checks[10] as any).hasPhoto,true);assert.ok(info.data.vehicleVisits.some(j=>j.id==='j-fleet100'));assert.equal(info.data.activeJobs.length,0);
 const tech:Actor={userId:s.jobs.at(-1)!.technicianId,role:'technician',name:'Usta'};const own=workshopKnowledge(s,tech,'58 fle 100 incele',resolved.context,{},resolved.section);assert.ok(!('payments' in own.data.targetJob!));
 const denied=guideRecordContext(s,{...tech,userId:'other'},'58 fle 100');assert.equal(denied.lookup.matchedVehicleIds.length,0);assert.equal(denied.context.vehicleId,undefined);
});
test('kayıtlı sohbet plakayı hatırlar; model kayıt yok derse doğrulanmış kayıt özeti gösterilir',async t=>{
 process.env.DATABASE_URL='postgres://test:test@127.0.0.1:5432/test';process.env.DEEPSEEK_API_KEY='guide-test';
 const pool=db();t.after(()=>pool.end());const s=fixture(),rows=flattenState(s),messages:ConversationMessage[]=[],id='21b91320-3677-49f1-91cc-fd8f9ef15a31';let calls=0;
 const row=()=>({id,mode:'guide',title:'Araç inceleme',updated_at:new Date(),messages:structuredClone(messages)});
 t.mock.method(pool,'query',async(sql:string,values:unknown[]=[])=>{
  if(sql.startsWith('select jsonb_build_object'))return {rows:[{data:{...rows,control:{revision:1,seq_customer:1,seq_appointment:1,seq_job:1}}}]};
  if(sql.includes('from ai_requests'))return {rows:[{n:0}]};if(sql.startsWith('insert into ai_requests'))return {rows:[]};
  if(sql.startsWith('insert into ai_conversations')){messages.push(...JSON.parse(String(values[3])));return {rows:[row()]};}
  if(sql.startsWith('update ai_conversations')){messages.push(...JSON.parse(String(values[0])));return {rows:[row()]};}
  if(sql.includes('where id=$1 and user_id=$2'))return {rows:values[0]===id&&values[1]===admin.userId?[row()]:[]};
  throw Error('Unexpected query');
 });
 t.mock.method(globalThis,'fetch',async(_url:string,init:RequestInit)=>{
  const body=JSON.parse(String(init.body)),payload=JSON.parse(body.messages[1].content);calls++;
  assert.equal(payload.liveWorkshop.selectedContext.vehicleId,'v-fleet100');assert.equal(payload.liveWorkshop.targetJob.checks.length,11);
  assert.ok(!body.messages[1].content.includes('58FLE100'));assert.ok(!body.messages[1].content.includes('58 fle 100'));
  return Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify({answer:calls===1?'Bu plakayı listede göremiyorum.':'Bu aracın on bir kontrolü var.',route:'/is-emirleri',label:'İşler'})}}]});
 });
 const first=await conversationTurn(admin,{mode:'guide',text:'58 fle 100 bu arabaya bakalım mı birlikte',pageContext:{path:'/gunluk'}});
 assert.match(first.session.messages.at(-1)!.text,/58\s*FLE\s*100/);assert.ok(!first.session.messages.at(-1)!.text.includes('göremiyorum'));
 assert.equal(messages.at(-1)?.recordContext?.vehicleId,'v-fleet100');assert.ok(!messages[0].text.includes('58 fle 100'));
 const second=await conversationTurn(admin,{mode:'guide',sessionId:id,text:'Peki bu aracın geçmişi?',pageContext:{path:'/gunluk'}});
 assert.equal(calls,2);assert.match(second.session.messages.at(-1)!.text,/on bir kontrol/);
 for(const message of messages)delete message.recordContext;
 messages[0].text='58 fle 100 bu arabaya bakalım mı birlikte';
 const legacy=await conversationTurn(admin,{mode:'guide',sessionId:id,text:'Peki bu arabada sıradaki işlem ne?',pageContext:{path:'/gunluk'}});
 assert.equal(calls,3);assert.equal(legacy.session.messages.at(-1)!.recordContext?.vehicleId,'v-fleet100');
});
