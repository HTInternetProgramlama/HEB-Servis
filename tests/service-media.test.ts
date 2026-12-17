import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canReadMedia, canUploadMedia } from '../lib/service-media';
import { visionContext, photoAnalysisSchema } from '../lib/server/vision';
import { assistantPageContext, workshopKnowledge } from '../lib/server/workshop-knowledge';
import { seed } from '../lib/seed';
import type { Actor } from '../lib/types';
const admin:Actor={userId:'u-admin',role:'admin',name:'Yönetici'};
test('yan asistan seçili ekranın kaydını yetkiyle çözer, başka aracın bağlamını eklemez',()=>{
  const s=seed(),job=s.jobs[0];
  const page=assistantPageContext(s,admin,{path:'/is-emirleri/detay',id:job.id},'Bu araçta ne kontrol edilmeli?');
  assert.equal(page.context.jobId,job.id);assert.equal(page.section,'inspection');
  const info=workshopKnowledge(s,admin,'kontrol',page.context,{},page.section);
  assert.deepEqual(info.data.vehicles.map(v=>v.id),[job.vehicleId]);assert.equal(info.data.activeJobs.length,0);
  assert.equal(assistantPageContext(s,admin,{path:'/is-emirleri/detay',id:job.id},'Kalan borç nedir?').section,'payment');
  assert.throws(()=>assistantPageContext(s,{userId:'other',role:'technician',name:'Diğer'},{path:'/is-emirleri/detay',id:job.id},'Bak'),{status:404});
});
test('galeri müşteri ve teknisyen kayıtlarını birbirinden ayırır',()=>{
  const s=seed(),job=s.jobs[0],vehicle=s.vehicles.find(v=>v.id===job.vehicleId)!;
  const link={vehicleId:vehicle.id,jobId:job.id,customerVisible:true};
  const owner:Actor={userId:'customer',role:'customer',name:'Müşteri',customerId:vehicle.customerId};
  assert.equal(canReadMedia(s,owner,link),true);
  assert.equal(canReadMedia(s,{...owner,customerId:'other'},link),false);
  assert.equal(canReadMedia(s,{userId:job.technicianId,role:'technician',name:'Usta'},link),true);
  assert.equal(canReadMedia(s,{userId:'other',role:'technician',name:'Diğer'},link),false);
  assert.equal(canUploadMedia(s,owner,link),false);
  assert.equal(canReadMedia(s,admin,{...link,vehicleId:'nonexistent'}),false);
});
test('müşteriye kapalı veya henüz tamamlanmamış bulgunun fotoğrafı paylaşılmaz; tamamlanınca güncel görünürlük kullanılır',()=>{
  const s=seed(),job=s.jobs[0];
  const finding=job.inspections[0];finding.customerVisible=true;finding.source='Ön değerlendirme';
  const owner:Actor={userId:'customer',role:'customer',name:'Müşteri',customerId:job.customerId};
  const link={vehicleId:job.vehicleId,jobId:job.id,inspectionId:finding.id,customerVisible:true};
  assert.equal(canReadMedia(s,owner,link),false);
  finding.source='Teknisyen';assert.equal(canReadMedia(s,owner,{...link,customerVisible:false}),true);
  finding.customerVisible=false;assert.equal(canReadMedia(s,owner,link),false);
});
test('başka araç/iş emri/bulgu ilişkisi reddedilir; kapanan işe yükleme yapılamaz',()=>{
  const s=seed(),job=s.jobs[0],other=s.jobs.find(j=>j.vehicleId!==job.vehicleId)!;
  assert.equal(canReadMedia(s,admin,{vehicleId:job.vehicleId,jobId:other.id,customerVisible:true}),false);
  assert.equal(canReadMedia(s,admin,{vehicleId:job.vehicleId,jobId:job.id,inspectionId:'missing',customerVisible:true}),false);
  job.status='Teslim edildi';assert.equal(canUploadMedia(s,admin,{vehicleId:job.vehicleId,jobId:job.id}),false);
});
test('görsel AI yalnız seçili araç ve kontrolün teknik bağlamını okur',()=>{
  const s=seed(),job=s.jobs[0],finding=job.inspections[0];
  const context=visionContext(s,admin,{vehicleId:job.vehicleId,jobId:job.id,inspectionId:finding.id},'Neler kontrol edilmeli?');
  const json=JSON.stringify(context.data);
  assert.equal(context.data.inspection?.item,finding.item);
  for(const word of ['activeJobs','catalog','stock','payments','insurance','phone','email','vin','plate']) assert.ok(!json.includes('"'+word+'"'),word);
  assert.throws(()=>visionContext(s,{userId:'other',role:'technician',name:'Diğer'},{vehicleId:job.vehicleId,jobId:job.id},'Bak'),{status:403});
});
test('form bağlamında ilgisiz iş, finans ve stok sağlayıcıya eklenmez',()=>{
  const s=seed(),job=s.jobs[0];
  const repair=workshopKnowledge(s,admin,'Onarım notu hazırla',{jobId:job.id},{},'repair');
  assert.equal(repair.data.activeJobs.length,0);assert.equal(repair.data.appointments.length,0);assert.equal(repair.data.catalog.length,0);assert.ok(!('balance' in repair.data.targetJob!));assert.equal(repair.data.totals,undefined);
  const intake=workshopKnowledge(s,admin,'Kabul hazırla',{}, {},'intake');assert.equal(intake.data.stock.length,0);assert.equal(intake.data.catalog.length,0);assert.ok(intake.data.technicians.length);
  const payment=workshopKnowledge(s,admin,'Ödeme',{jobId:job.id},{},'payment');assert.ok('balance' in payment.data.targetJob!);assert.equal(payment.data.stock.length,0);
});
test('görsel AI şeması gözlem, olasılık, kontrol ve sınırları ayrı tutar',()=>{
  assert.ok(photoAnalysisSchema.safeParse({summary:'Görüntü belirsiz',observations:[],possibilities:[],checks:['Yerinde kontrol'],limitations:['Ölçüm yapılamaz'],urgency:'Normal'}).success);
  assert.equal(photoAnalysisSchema.safeParse({summary:'Kesin arıza'}).success,false);
});
