'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useStore } from './store';
import { Button, Field, FormError, Modal } from './ui';
import { mediaCategories, type PhotoAnalysis, type ServiceMedia } from '@/lib/service-media';
import { fmtDateTime } from '@/lib/format';
import { inspectionShared } from '@/lib/types';
import styles from './media-gallery.module.css';
// Aynı iş emrindeki küçük önizlemeler tek galeri isteğini paylaşır.
const galleryRequests=new Map<string,{at:number;promise:Promise<{items:ServiceMedia[]}>}>();
async function readGallery(query:string,scope:string,force=false){
  const cacheKey=scope+'|'+query;
  const previous=galleryRequests.get(cacheKey);if(!force&&previous&&Date.now()-previous.at<20_000)return previous.promise;
  const promise=fetch('/api/media?'+query,{cache:'no-store',signal:AbortSignal.timeout(30000)}).then(async response=>{const data=await response.json();if(!response.ok)throw Error(data.error);return data as {items:ServiceMedia[]};});
  galleryRequests.set(cacheKey,{at:Date.now(),promise});
  try{return await promise}catch(e){if(galleryRequests.get(cacheKey)?.promise===promise)galleryRequests.delete(cacheKey);throw e;}
}

export function AnalysisResult({ analysis }: { analysis: PhotoAnalysis }) {
  return <div className={styles.analysis}><strong>AI ön incelemesi · {analysis.urgency}</strong><p>{analysis.summary}</p>
    {([['Fotoğrafta görülenler',analysis.observations],['Olasılıklar — doğrulanmalı',analysis.possibilities],['Teknisyenin yapacağı kontroller',analysis.checks],['Görselin sınırları',analysis.limitations]] as const).map(([label,items])=>items.length>0&&<div key={label}><b>{label}</b><ul>{items.map((v,i)=><li key={i}>{v}</li>)}</ul></div>)}
    <small className="muted">{analysis.engine} · {fmtDateTime(analysis.at)} · Muayene veya kesin teşhis yerine geçmez.</small></div>;
}
export function MediaGallery({ vehicleId, jobId, inspectionId, writable=false, compact=false, printMode=false, sharedOnly=false, empty=true, onReady,onContents }: {
  vehicleId?:string; jobId?:string; inspectionId?:string; writable?:boolean; compact?:boolean; printMode?:boolean; sharedOnly?:boolean; empty?:boolean; onReady?:(ready:boolean)=>void; onContents?:(state:{count:number;loading:boolean;error:string})=>void;
}) {
  const { state,actor }=useStore();
  const scope=(actor?.userId??'')+':'+(actor?.role??'');
  const resolvedJob=jobId??(inspectionId?state?.jobs.find(j=>j.inspections.some(i=>i.id===inspectionId))?.id:undefined);
  const [items,setItems]=useState<ServiceMedia[]>([]),[error,setError]=useState(''),[loading,setLoading]=useState(true),[upload,setUpload]=useState(false),[zoom,setZoom]=useState<ServiceMedia>(),[busy,setBusy]=useState('');
  const [loaded,setLoaded]=useState<Record<string,boolean>>({});
  useEffect(()=>{onContents?.({count:items.length,loading,error})},[items.length,loading,error,onContents]);
  useEffect(()=>{onReady?.(!loading&&items.every(item=>!item.url||loaded[item.url]));},[items,loaded,loading,onReady]);
  const query=new URLSearchParams({...vehicleId?{vehicleId}:{},...resolvedJob?{jobId:resolvedJob}:{},...inspectionId&&!resolvedJob?{inspectionId}:{},...sharedOnly?{shared:'1'}:{}}).toString();
  const version=state?.jobs.flatMap(j=>j.inspections.filter(i=>!inspectionId||i.id===inspectionId).map(i=>i.photoPath??'')).join('|');
  const load=useCallback(async(signal?:AbortSignal,force=false)=>{
    try{const data=await readGallery(query,scope,force);if(signal?.aborted)return;setItems(inspectionId?data.items.filter(item=>item.inspectionId===inspectionId):data.items);setError('');}
    catch(e){if(!signal?.aborted)setError(e instanceof Error?e.message:'Fotoğraflar yüklenemedi.');}finally{if(!signal?.aborted)setLoading(false);}
  },[query,inspectionId,scope]);
  useEffect(()=>{const abort=new AbortController();setItems([]);setLoading(true);void load(abort.signal);const timer=setInterval(()=>void load(abort.signal),50*60*1000);return()=>{abort.abort();clearInterval(timer)}},[load,version]);
  const job=state?.jobs.find(j=>j.id===jobId)??state?.jobs.find(j=>j.inspections.some(i=>i.id===inspectionId));
  const actualVehicle=vehicleId??job?.vehicleId;
  const canAnalyse=!!actor&&actor.role!=='customer'&&!printMode;
  async function analyse(item:ServiceMedia){
    setBusy(item.id);setError('');
    try{const form=new FormData();form.set('mediaId',item.id);form.set('question','Görünür durumu incele. Neler kontrol edilmeli ve hangi sonuçlar bu fotoğraftan çıkarılamaz?');const response=await fetch('/api/ai/photo',{method:'POST',body:form});const out=await response.json();if(!response.ok)throw Error(out.error);if(!out.ai)throw Error(out.notice);setItems(old=>old.map(m=>m.id===item.id?{...m,analysis:out.analysis}:m));}
    catch(e){setError(e instanceof Error?e.message:'Görsel analiz yapılamadı.');}finally{setBusy('');}
  }
  return <div className={`${styles.gallery} ${compact?styles.compact:''} ${printMode?styles.print:''}`}>
    {writable&&actualVehicle&&<div className={styles.noPrint}><Button size="sm" icon="plus" onClick={()=>setUpload(!upload)}>{upload?'Yüklemeyi kapat':'Fotoğraf çek / yükle'}</Button></div>}
    {upload&&actualVehicle&&<PhotoUploader key={actualVehicle+inspectionId} vehicleId={actualVehicle} jobId={job?.id} inspectionId={inspectionId} onSaved={()=>{void load(undefined,true);setUpload(false)}} />}
    <FormError error={error}/>
    {loading&&<p className="small muted" role="status">Fotoğraflar yükleniyor…</p>}
    {!loading&&!items.length&&empty&&<p className="small muted">Henüz fotoğraf yok.</p>}
    {!!items.length&&<div className={styles.grid}>{items.map(item=><figure key={item.id} className={styles.photo}>
      {item.url?<img className={styles.image} src={item.url} alt={item.caption} loading={printMode?'eager':'lazy'} onLoad={()=>setLoaded(v=>({...v,[item.url!]:true}))} onError={()=>{setLoaded(v=>({...v,[item.url!]:true}));setError('Bir fotoğraf önizlemesi yüklenemedi; yeniden yükleyebilirsiniz.')}} onClick={()=>setZoom(item)} tabIndex={0} role="button" aria-label={`${item.caption} fotoğrafını büyüt`} onKeyDown={e=>{if(e.key==='Enter'||e.key===' ')setZoom(item)}}/>:<p className="small muted">Önizleme kullanılamıyor.</p>}
      <figcaption className={styles.caption}><strong>{item.caption}</strong><span>{item.category} · {fmtDateTime(item.at)}</span>
        {item.origin==='Temsili örnek'&&<span className="tag">Temsili fotoğraf</span>}
        {!printMode&&actor?.role!=='customer'&&<span className="muted">{item.customerVisible?'Müşteriye açık':'Yalnız personel'}{item.jobId&&state?.jobs.find(j=>j.id===item.jobId)?.no?' · '+state.jobs.find(j=>j.id===item.jobId)!.no:''}</span>}
        {item.attribution&&<details open={printMode}><summary>Kaynak ve lisans</summary><p>{item.attribution}</p></details>}
        {canAnalyse&&<><Button size="sm" disabled={!!busy} onClick={()=>void analyse(item)}>{busy===item.id?'Görsel inceleniyor…':item.analysis?'AI ile yeniden incele':'AI ile incele'}</Button><small className="muted">Seçilen fotoğraf ve ilgili teknik kayıt AI sağlayıcısına gönderilir.</small></>}
        {item.analysis&&!printMode&&actor?.role!=='customer'&&<AnalysisResult analysis={item.analysis}/>}
      </figcaption></figure>)}</div>}
    {error&&<div className={styles.noPrint}><Button size="sm" onClick={()=>void load(undefined,true)}>Yeniden yükle</Button></div>}
    {zoom?.url&&<Modal open title={zoom.caption} onClose={()=>setZoom(undefined)} width={950}><img src={zoom.url} alt={zoom.caption} style={{display:'block',maxWidth:'100%',maxHeight:'75vh',objectFit:'contain',margin:'auto'}}/>{zoom.origin==='Temsili örnek'&&<p className="small muted">Temsili fotoğraf; bu aracın çekimi değildir.</p>}</Modal>}
  </div>;
}
async function prepareImage(file:File){
  if(file.size>20*1024*1024)throw Error('Seçilen fotoğraf 20 MB sınırını aşıyor.');
  const bitmap=await createImageBitmap(file);
  try{
    const scale=Math.min(1,1600/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
    const ctx=canvas.getContext('2d');if(!ctx)throw Error('Fotoğraf hazırlanamadı.');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
    const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(v=>v?resolve(v):reject(Error('Fotoğraf hazırlanamadı.')),'image/jpeg',0.88));
    if(blob.size>3*1024*1024)throw Error('Fotoğrafı daha küçük boyutta tekrar seçin.');return new File([blob],'servis-fotografi.jpg',{type:'image/jpeg'});
  }finally{bitmap.close();}
}
function PhotoUploader({vehicleId,jobId,inspectionId,onSaved}:{vehicleId:string;jobId?:string;inspectionId?:string;onSaved:()=>void}){
  const {state,actor}=useStore(),fileInput=useRef<HTMLInputElement>(null),cameraInput=useRef<HTMLInputElement>(null),sequence=useRef(0),savedMedia=useRef('');
  const [file,setFile]=useState<File>(),[preview,setPreview]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[caption,setCaption]=useState(''),[selectedJob,setJob]=useState(jobId??''),[selectedInspection,setInspection]=useState(inspectionId??''),[category,setCategory]=useState('Kontrol'),[visible,setVisible]=useState(false),[question,setQuestion]=useState('Fotoğrafta ne görünüyor, hangi kontrolleri yapmalıyım?'),[analysis,setAnalysis]=useState<PhotoAnalysis>();
  const jobs=state?.jobs.filter(j=>j.vehicleId===vehicleId&&!['Teslim edildi','İptal'].includes(j.status)&&(actor?.role!=='technician'||j.technicianId===actor.userId))??[];
  const job=state?.jobs.find(j=>j.id===selectedJob),finding=job?.inspections.find(i=>i.id===selectedInspection);
  useEffect(()=>{if(!file){setPreview('');return;}const url=URL.createObjectURL(file);setPreview(url);return()=>URL.revokeObjectURL(url)},[file]);
  useEffect(()=>()=>{sequence.current++},[]);
  async function choose(source?:File){if(!source)return;setBusy(true);setError('');const n=++sequence.current;try{const prepared=await prepareImage(source);if(n!==sequence.current)return;setFile(prepared);savedMedia.current='';setAnalysis(undefined)}catch(e){if(n===sequence.current)setError(e instanceof Error?e.message:'JPEG, PNG veya WebP fotoğraf seçin.')}finally{if(n===sequence.current)setBusy(false)}}
  async function perform(save:boolean,withAnalysis:boolean){
    if(!file||busy)return;setBusy(true);setError('');const n=sequence.current;
    try{
      const form=new FormData();form.set('vehicleId',vehicleId);if(selectedJob)form.set('jobId',selectedJob);if(selectedInspection)form.set('inspectionId',selectedInspection);form.set('file',file);form.set('caption',caption.trim()||finding?.item||'Servis fotoğrafı');form.set('category',category);form.set('customerVisible',String(visible));form.set('question',question);
      if(save&&!savedMedia.current){const response=await fetch('/api/media',{method:'POST',body:form});const out=await response.json();if(!response.ok)throw Error(out.error);savedMedia.current=out.id;}
      if(savedMedia.current){form.set('mediaId',savedMedia.current);form.delete('file');}
      if(withAnalysis){const response=await fetch('/api/ai/photo',{method:'POST',body:form});const out=await response.json();if(!response.ok)throw Error((save?'Fotoğraf kaydedildi; ':'')+out.error);if(!out.ai)throw Error((save?'Fotoğraf kaydedildi; ':'')+out.notice);if(n===sequence.current)setAnalysis(out.analysis);}
      if(save&&n===sequence.current)onSaved();
    }catch(e){if(n===sequence.current)setError(e instanceof Error?e.message:'İşlem tamamlanamadı.')}finally{if(n===sequence.current)setBusy(false)}
  }
  return <div className={styles.upload}><strong>Fotoğraf ekle ve teknik yardım al</strong>
    <div className="btn-row"><Button size="sm" disabled={busy} onClick={()=>cameraInput.current?.click()}>Kamerayla çek</Button><Button size="sm" disabled={busy} onClick={()=>fileInput.current?.click()}>Dosyadan seç</Button></div>
    <input ref={fileInput} hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{void choose(e.target.files?.[0]);e.target.value=''}}/>
    <input ref={cameraInput} hidden type="file" accept="image/*" capture="environment" onChange={e=>{void choose(e.target.files?.[0]);e.target.value=''}}/>
    {preview&&<img className={styles.preview} src={preview} alt="Yüklenecek fotoğrafın önizlemesi"/>}
    {!jobId&&<Field label="İlgili iş emri"><select disabled={busy} value={selectedJob} onChange={e=>{setJob(e.target.value);setInspection('');setAnalysis(undefined)}}><option value="">Araç genel dosyası</option>{jobs.map(j=><option key={j.id} value={j.id}>{j.no} · {j.status}</option>)}</select></Field>}
    {job&&!inspectionId&&<Field label="İlgili kontrol / parça"><select disabled={busy} value={selectedInspection} onChange={e=>{setInspection(e.target.value);setAnalysis(undefined)}}><option value="">İş emri genel fotoğrafı</option>{job.inspections.map(i=><option key={i.id} value={i.id}>{i.item}</option>)}</select></Field>}
    <div className="grid-2"><Field label="Fotoğraf başlığı"><input value={caption} disabled={busy} maxLength={160} placeholder={finding?.item??'Ör. Sağ ön fren diski'} onChange={e=>setCaption(e.target.value)}/></Field><Field label="Aşama"><select disabled={busy} value={category} onChange={e=>setCategory(e.target.value)}>{mediaCategories.map(c=><option key={c}>{c}</option>)}</select></Field></div>
    {!selectedInspection&&<label className="check"><input type="checkbox" disabled={busy} checked={visible} onChange={e=>setVisible(e.target.checked)}/> Müşteri portalında ve servis formunda göster</label>}
    {finding&&<p className="small muted">{inspectionShared(finding)?'Bu kontrol müşteriye açık; fotoğraf servis formunda da görünür.':'Bu kontrol henüz sonuçlanmamış veya müşteriye kapalı; fotoğraf personel dosyasında kalır.'}</p>}
    <Field label="Fotoğraf hakkında sorun"><textarea value={question} disabled={busy} rows={2} maxLength={1500} onChange={e=>setQuestion(e.target.value)}/></Field>
    <p className="small muted">AI incelemesi seçtiğiniz fotoğrafı ve yalnız ilgili araç/iş emrinin teknik bilgilerini sağlayıcıya gönderir. Görsel ön değerlendirmedir; ölçüm ve teknisyen muayenesiyle doğrulanır.</p>
    <FormError error={error}/><div className="btn-row"><Button size="sm" disabled={busy||!file} onClick={()=>void perform(false,true)}>{busy?'İşleniyor…':'Kaydetmeden AI ile incele'}</Button><Button size="sm" disabled={busy||!file} onClick={()=>void perform(true,false)}>Fotoğrafı kaydet</Button><Button size="sm" variant="primary" disabled={busy||!file} onClick={()=>void perform(true,true)}>Kaydet ve AI ile incele</Button></div>
    {analysis&&<AnalysisResult analysis={analysis}/>}</div>;
}
