'use client';
import {useState} from 'react';
import {FormAssistant} from './form-assistant';
import {Button,Card,Field,FormError,useFormRunner} from './ui';
import {useApp} from './store';
import {recordInspectionRepair,recordInspectionRepairWithParts} from '@/lib/commands';
import type {Job} from '@/lib/types';
import type {WorkRow} from '@/lib/form-assistant';

export function WorklistAssistant({job}:{job:Job}){
 const {state,run}=useApp(),{error,busy,submit}=useFormRunner();
 const [rows,setRows]=useState<WorkRow[]>([]),[saved,setSaved]=useState(false);
 const update=(id:string,patch:Partial<WorkRow>)=>setRows(list=>list.map(r=>r.inspectionId===id?{...r,...patch}:r));
 return <Card title="Tüm liste için onarım ve son kontrol yardımı" sub="Yapılan işlemleri tek mesajda anlatın. Asistan listedeki bulgulara ayrı kayıtlar hazırlar; hepsini birlikte kaydedebilirsiniz.">
  <form onSubmit={e=>{e.preventDefault();if(busy)return;setSaved(false);submit(()=>run((s,a)=>rows.reduce((next,row)=>{
   if(row.repairNote)next=recordInspectionRepairWithParts(next,a,job.id,row.inspectionId,row.repairNote,row.parts.map(p=>({itemId:p.itemId,quantity:Math.round(p.quantity*100)})));
   if(row.verificationNote)next=recordInspectionRepair(next,a,job.id,row.inspectionId,'verify',row.verificationNote);
   return next;
  },s),'Toplu onarım / son kontrol kayıtları kaydedildi',job.no),()=>{setRows([]);setSaved(true);});}}>
   <FormAssistant mode="worklist" context={{jobId:job.id}} current={{workRows:rows}} onApply={draft=>{if(Array.isArray(draft.workRows))setRows(draft.workRows.filter(r=>job.inspections.some(i=>i.id===r.inspectionId)));setSaved(false);}} placeholder="Ör. Listedeki tüm bulguların onarımı tamamlandı. Hepsinin son kontrolü de yapıldı, sorun görülmedi. Ya da: Lastikler hariç hepsinin onarımı tamamlandı; lastikler parça bekliyor."/>
   {!!rows.length&&<div className="stack"><h3>Birlikte kaydedilecek işlemler ({rows.length} bulgu)</h3><p role="status">{rows.filter(r=>r.repairNote).length} onarım · {rows.filter(r=>r.verificationNote).length} son kontrol kaydı hazırlanmış durumda.</p>{rows.map(row=>{
    const finding=job.inspections.find(i=>i.id===row.inspectionId);if(!finding)return null;
    return <fieldset key={row.inspectionId} disabled={busy}><legend>{finding.item}</legend>
     {row.repairNote!==null&&<Field label="Yapılan onarım"><textarea rows={2} required minLength={3} maxLength={300} value={row.repairNote} onChange={e=>update(row.inspectionId,{repairNote:e.target.value})}/></Field>}
     {row.verificationNote!==null&&<Field label="Yapılan son kontrol ve sonucu"><textarea rows={2} required minLength={3} maxLength={300} value={row.verificationNote} onChange={e=>update(row.inspectionId,{verificationNote:e.target.value})}/></Field>}
     {finding.repair&&<p className="small muted">Kayıtlı onarım korunacak: {finding.repair.note}</p>}
     {!!row.parts.length&&<div><p className="small">Stoktan düşülecek parçalar:</p><ul>{row.parts.map(p=><li key={p.itemId}>{state.repairStock?.find(i=>i.id===p.itemId)?.name??state.stockItems?.find(i=>i.id===p.itemId)?.name} × {p.quantity}</li>)}</ul><Button size="sm" onClick={()=>update(row.inspectionId,{parts:[]})}>Parçaları taslaktan çıkar</Button></div>}
     <Button size="sm" onClick={()=>setRows(list=>list.filter(r=>r.inspectionId!==row.inspectionId))}>Bu bulguyu taslaktan çıkar</Button>
    </fieldset>;
   })}</div>}
   <FormError error={error}/>{saved&&<p role="status">Onarım ve son kontrol kayıtları kaydedildi. Liste ve müşteri raporu güncellendi.</p>}
   {!!rows.length&&<div className="form-actions"><Button type="submit" variant="primary" disabled={busy||rows.length>25||rows.some(r=>r.repairNote!==null&&r.repairNote.trim().length<3||r.verificationNote!==null&&r.verificationNote.trim().length<3)}>{busy?'Kaydediliyor…':`${rows.length} bulgunun işlemlerini birlikte kaydet`}</Button></div>}
  </form>
 </Card>;
}
