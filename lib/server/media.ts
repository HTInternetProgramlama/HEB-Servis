import { randomUUID } from 'node:crypto';
import { canReadMedia, canUploadMedia, mediaCategories, type ServiceMedia } from '../service-media';
import type { Actor } from '../types';
import { inspectionShared } from '../types';
import { db, readState, transaction } from './database';
import { fail } from './errors';
import { photoType } from './photos';
import { supabaseAdmin } from './supabase';

export type MediaRow = { id: string; vehicle_id: string; job_id: string | null; inspection_id: string | null; path: string; caption: string; category: ServiceMedia['category']; customer_visible: boolean; origin: ServiceMedia['origin']; attribution: string; at: Date; by_name: string; analysis: ServiceMedia['analysis'] | null };
export const mediaFromRow = (r: MediaRow): ServiceMedia => ({ id: r.id, vehicleId: r.vehicle_id, jobId: r.job_id ?? undefined, inspectionId: r.inspection_id ?? undefined, path: r.path, caption: r.caption, category: r.category, customerVisible: r.customer_visible, origin: r.origin, attribution: r.attribution, at: new Date(r.at).toISOString(), by: r.by_name, analysis: r.analysis ?? undefined });
const validId = (v: string) => /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(v);
export async function getMedia(actor: Actor, id: string) {
  if (!validId(id)) return fail(400, 'Fotoğraf kaydı geçersiz.');
  const row = (await db().query<MediaRow>('select * from service_media where id=$1',[id])).rows[0];
  const s = (await readState()).state;
  if (!row || !canReadMedia(s,actor,mediaFromRow(row))) return fail(404,'Fotoğrafa erişilemiyor.');
  return { media: mediaFromRow(row), state: s };
}
export async function listMedia(actor: Actor, query: URLSearchParams) {
  const vehicleId = query.get('vehicleId'), jobId = query.get('jobId'), inspectionId = query.get('inspectionId');
  if (![vehicleId,jobId,inspectionId].some(Boolean) || [vehicleId,jobId,inspectionId].some(v=>v && !validId(v))) return fail(400,'Araç veya iş emri seçin.');
  const s = (await readState()).state;
  const rows = (await db().query<MediaRow>('select * from service_media where ($1::uuid is null or vehicle_id=$1) and ($2::uuid is null or job_id=$2) and ($3::uuid is null or inspection_id=$3) order by at desc',[vehicleId,jobId,inspectionId])).rows;
  const allowed=rows.map(mediaFromRow).map(m=>{const finding=s.jobs.find(j=>j.id===m.jobId)?.inspections.find(i=>i.id===m.inspectionId);return {...m,customerVisible:finding?inspectionShared(finding):m.customerVisible};}).filter(m=>canReadMedia(s,actor,m)&& (query.get('shared')!=='1'||m.customerVisible));
  const storage=supabaseAdmin().storage.from('service-photos');
  const urls=allowed.length ? await storage.createSignedUrls(allowed.map(m=>m.path),3600) : null;
  if (urls?.error) return fail(502,'Fotoğrafların önizlemesi yüklenemedi.');
  return { items: allowed.map((m,i)=>({ ...m,url: urls?.data?.[i]?.signedUrl, ...(actor.role==='customer' ? {analysis:undefined,attribution:m.origin==='Temsili örnek'?m.attribution:'',by:''} : {}) })), expiresIn:3600 };
}
export async function uploadMedia(actor: Actor, form: FormData) {
  const text=(key:string)=>String(form.get(key)??'').trim();
  const file=form.get('file'), vehicleId=text('vehicleId'), jobId=text('jobId')||undefined, inspectionId=text('inspectionId')||undefined;
  const caption=text('caption'), category=text('category')||'Kontrol';
  if (![vehicleId,...[jobId,inspectionId].filter(Boolean)].every(v=>validId(v!)) || caption.length<2 || caption.length>160 || !(mediaCategories as readonly string[]).includes(category)) return fail(400,'Araç, fotoğraf başlığı ve kategorisini kontrol edin.');
  if (!(file instanceof File) || !file.size || file.size>5*1024*1024) return fail(413,'JPEG, PNG veya WebP fotoğraf seçin (en fazla 5 MB).');
  const bytes=new Uint8Array(await file.arrayBuffer()),type=photoType(bytes);
  if (!type) return fail(415,'Yalnız JPEG, PNG veya WebP fotoğraf yüklenebilir.');
  const link={vehicleId,jobId,inspectionId};
  if (!canUploadMedia((await readState()).state,actor,link)) return fail(403,'Bu kayda fotoğraf ekleyemezsiniz. Aktif ve yetkili olduğunuz iş emrini seçin.');
  const id=randomUUID(),path=`${jobId??vehicleId}/gallery/${id}.${type.extension}`;
  const storage=supabaseAdmin().storage.from('service-photos');
  const uploaded=await storage.upload(path,bytes,{contentType:type.mime,upsert:false});
  if(uploaded.error) return fail(502,'Fotoğraf kaydedilemedi.');
  try {
    await transaction(async client=>{
      await client.query('select id from app_control where id=1 for update');
      const s=(await readState(client)).state;
      const profile=s.users.find(u=>u.id===actor.userId&&u.active&&u.role===actor.role);
      if(!profile||!canUploadMedia(s,actor,link)) return fail(403,'Kayıt veya kullanıcı yetkisi değişti.');
      const visible=inspectionId ? !!s.jobs.find(j=>j.id===jobId)?.inspections.find(i=>i.id===inspectionId)?.customerVisible && !s.jobs.find(j=>j.id===jobId)?.inspections.find(i=>i.id===inspectionId)?.source.includes('Ön') : text('customerVisible')==='true';
      await client.query('insert into service_media(id,vehicle_id,job_id,inspection_id,path,caption,category,customer_visible,by_name) values($1,$2,$3,$4,$5,$6,$7,$8,$9)',[id,vehicleId,jobId??null,inspectionId??null,path,caption,category,visible,actor.name]);
    });
  }catch(error){await storage.remove([path]);throw error;}
  return {id};
}
