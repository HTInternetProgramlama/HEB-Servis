'use client';
import {useState} from 'react';
import {FormAssistant} from './form-assistant';
import {Button, Card, Field, FormError, useFormRunner} from './ui';
import {useApp} from './store';
import {updateInspectionResult} from '@/lib/commands';
import {inspectionPending,inspectionResults,type Job,type InspectionResult} from '@/lib/types';
import type {ChecklistRow} from '@/lib/form-assistant';

export function ChecklistAssistant({job}:{job:Job}) {
 const {run}=useApp(),{error,busy,submit}=useFormRunner();
 const [checks,setChecks]=useState<ChecklistRow[]>([]),[saved,setSaved]=useState(false);
 if(!job.inspections.length)return null;
 const update=(id:string,patch:Partial<ChecklistRow>)=>{setSaved(false);setChecks(rows=>rows.map(row=>row.inspectionId===id?{...row,...patch}:row));};
 return <Card title="Kontrol listesini birlikte doldur" sub="Tek mesajda farklı sonuçlar verin veya kayıtlı sonuçları düzeltin. Asistan maddeleri eşleştirir; her sonuç taslakta ayrı görünür.">
  <form onSubmit={e=>{e.preventDefault();if(busy)return;setSaved(false);const rows=checks;submit(()=>run((s,a)=>rows.reduce((next,row)=>updateInspectionResult(next,a,job.id,row.inspectionId,row.result,row.note,row.actionNote),s),`${rows.length} kontrol sonucu kaydedildi / güncellendi`,job.no),()=>{setChecks([]);setSaved(true);});}}>
   <p className="small muted">Örnek: “Fren hidroliği takip edilmeli, lastikler acil, geri kalan kontroller normal.” Tamir yaptığınızı söylüyorsanız ne yapıldığını Onarım / son kontrol bölümünde kaydedin.</p>
   <FormAssistant mode="checklist" context={{jobId:job.id}} current={{checks}} onApply={v=>{if(Array.isArray(v.checks))setChecks(v.checks.filter(row=>job.inspections.some(i=>i.id===row.inspectionId)));setSaved(false);}} placeholder="Ör. Fren hidroliğini takip edilmeli olarak değiştir, lastikler acil, gerisi full tamamlandı. Uygun cümlelerle yaz."/>
   {checks.length>0&&<div className="stack"><h3>Kaydedilecek sonuçlar ({checks.length})</h3>{checks.map(row=>{
    const item=job.inspections.find(i=>i.id===row.inspectionId);if(!item)return null;
    return <fieldset key={row.inspectionId} disabled={busy}><legend>{item.item}</legend>
     <p className="small muted">Mevcut: {inspectionPending(item)?'Henüz kontrol edilmedi':item.result}{item.repair?' · Kayıtlı onarım korunacak':''}</p>
     <div className="grid-2"><Field label="Yeni kontrol sonucu"><select required value={row.result} onChange={e=>update(row.inspectionId,{result:e.target.value as InspectionResult})}>{inspectionResults.map(result=><option key={result}>{result}</option>)}</select></Field>
      <Field label="Gözlem"><textarea required rows={2} minLength={3} maxLength={600} value={row.note} onChange={e=>update(row.inspectionId,{note:e.target.value})}/></Field></div>
     <Button size="sm" onClick={()=>setChecks(rows=>rows.filter(i=>i.inspectionId!==row.inspectionId))}>Bu maddeyi taslaktan çıkar</Button>
    </fieldset>;
   })}</div>}
   <FormError error={error}/>{saved&&<p role="status">Kontrol sonuçları kaydedildi. Kayıtlı sonuç düzeltmeleri durum geçmişine işlendi.</p>}
   {!!checks.length&&<div className="form-actions"><Button variant="primary" type="submit" disabled={busy||checks.length>50||checks.some(row=>row.note.trim().length<3)}>{busy?'Kaydediliyor…':`${checks.length} kontrol sonucunu kaydet / güncelle`}</Button></div>}
  </form>
 </Card>;
}
