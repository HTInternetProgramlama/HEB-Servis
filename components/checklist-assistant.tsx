'use client';
import {useState} from 'react';
import {FormAssistant} from './form-assistant';
import {Button, Card, Field, FormError, useFormRunner} from './ui';
import {useApp} from './store';
import {completeInspection} from '@/lib/commands';
import {inspectionPending, inspectionResults, type Job, type InspectionResult} from '@/lib/types';

export function ChecklistAssistant({job}:{job:Job}) {
  const {run}=useApp(),{error,busy,submit}=useFormRunner();
  const [result,setResult]=useState(''),[note,setNote]=useState('');
  const [excluded,setExcluded]=useState<string[]>([]),[saved,setSaved]=useState(false);
  const pending=job.inspections.filter(inspectionPending),selected=pending.filter(i=>!excluded.includes(i.id));
  if(!pending.length)return null;
  return <Card title="Kontrol listesini birlikte doldur" sub="Yaptığınız kontrolleri ve gerçek sonuçlarını anlatın; taslağı inceleyip seçtiğiniz maddelere kaydedin.">
    <form onSubmit={e=>{e.preventDefault();setSaved(false);const rows=selected.map(i=>i.id);submit(()=>run((s,a)=>rows.reduce((next,id)=>completeInspection(next,a,job.id,id,result as InspectionResult,note,''),s),`${rows.length} kontrol sonucu kaydedildi`,job.no),()=>{setResult('');setNote('');setSaved(true);});}}>
      <p className="small muted">Önceden kaydedilmiş sonuçlar korunur. Bu bölüm yalnız bekleyen kontrol sonuçlarını kaydeder; onarım veya son kontrol kaydı oluşturmaz. Farklı sonuçları olan maddeleri ayrı ayrı kaydedin.</p>
      <FormAssistant mode="checklist" context={{jobId:job.id}} current={{result,note}} onApply={v=>{if(typeof v.result==='string')setResult(v.result);if(typeof v.note==='string')setNote(v.note);setSaved(false);}} placeholder="Ör. Bekleyen kontrollerin tamamını yaptım, tüm sonuçlar normal. Uygun cümlelerle yaz."/>
      <div className="grid-2">
        <Field label="Seçili maddelerin ortak sonucu"><select required value={result} name="result" onChange={e=>setResult(e.target.value)}><option value="">Sonuç seçin</option>{inspectionResults.map(r=><option key={r}>{r}</option>)}</select></Field>
        <Field label="Kontrol gözlemi"><textarea name="note" rows={2} required minLength={3} maxLength={600} value={note} onChange={e=>setNote(e.target.value)}/></Field>
      </div>
      <details open={!!result}><summary>Kaydedilecek kontroller ({selected.length} / {pending.length})</summary>
        {pending.map(i=><label className="check" key={i.id}><input type="checkbox" checked={!excluded.includes(i.id)} disabled={busy} onChange={e=>setExcluded(ids=>e.target.checked?ids.filter(id=>id!==i.id):[...ids,i.id])}/>{i.item}{result?` → ${result}`:''}</label>)}
      </details>
      <FormError error={error}/>
      {saved&&<p role="status">Seçilen kontrol sonuçları kaydedildi.</p>}
      <div className="form-actions"><Button variant="primary" type="submit" disabled={busy||!selected.length||!result||note.trim().length<3}>{busy?'Kaydediliyor…':`Seçili ${selected.length} kontrol sonucunu kaydet`}</Button></div>
    </form>
  </Card>;
}
