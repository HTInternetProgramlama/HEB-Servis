'use client';
import '@/app/technicians.css';
import { useState } from 'react';
import { useApp } from './store';
import { Button, Card, Field, FormError, useFormRunner } from './ui';
import { thankTechnician, recognizePeer, setTechnicianGoals, setTeamGoal } from '@/lib/commands';
import { motivationView, developmentProgress, metricLabels, specialties } from '@/lib/motivation';
import { maskPersonal } from '@/lib/privacy';
import { today, addDays, fmtDateTime } from '@/lib/format';
import type { DevelopmentGoal, MotivationMetric } from '@/lib/types';

export function CustomerThanks({ jobId }: { jobId: string }) {
 const { state, actor, run } = useApp();
 const [message, setMessage] = useState(''); const { error, busy, submit } = useFormRunner();
 const job = state.jobs.find(j => j.id === jobId);
 if (actor.role !== 'customer' || job?.status !== 'Teslim edildi') return null;
 const existing = state.recognitions?.find(r => r.kind === 'customer' && r.jobId === jobId);
 return <Card title="Teknisyeninize teşekkür edin" sub={`Teknisyen: ${state.jobTechnicianNames?.[jobId] ?? 'Teknisyen'}`}>
 {existing ? <p>Teşekkürünüz iletildi. {existing.message}</p> : <form className="form" onSubmit={e => { e.preventDefault(); void submit(() => run((s,a) => thankTechnician(s,a,jobId,message), 'Teşekkürünüz iletildi')); }}>
 <FormError error={error}/><Field label="Kısa mesaj (isteğe bağlı)" hint="Adınızı veya iletişim bilginizi yazmayın. Bu iş için bir kez teşekkür gönderebilirsiniz."><textarea maxLength={200} value={message} onChange={e=>setMessage(e.target.value)} rows={2}/></Field><Button type="submit" disabled={busy}>Teşekkür gönder</Button></form>}
 </Card>;
}
export function TeamMotivation() {
 const { state, actor, run } = useApp(); const [edit, setEdit] = useState(false); const { error, busy, submit } = useFormRunner();
 const full = actor.role === 'admin' || actor.role === 'advisor';
 const team = (full ? motivationView(state) : state.motivationView)?.team;
 return <Card title="Takım hedefi" actions={actor.role === 'admin' && <Button size="sm" onClick={()=>setEdit(!edit)}>Hedef belirle</Button>}>
 {team ? <div className="motivation-block"><strong>{team.month} · Zamanında teslim: %{team.current.toFixed(1)} / %{team.target}</strong><progress aria-label="Ekip hedefi" max={100} value={Math.min(100,team.current/team.target*100)}/><p>{team.achieved ? 'Hedef tuttu' : 'Hedefe doğru'} · {team.deliveries} teslim</p>{team.reward && <p>Takım ödülü: {team.reward}</p>}</div> : <p className="muted">Henüz takım hedefi belirlenmedi.</p>}
 {edit && <form className="form mt" onSubmit={e=>{ e.preventDefault(); const f=new FormData(e.currentTarget); void submit(()=>run((s,a)=>setTeamGoal(s,a,{month:String(f.get('month')),target:Number(f.get('target')),reward:String(f.get('reward'))}),'Takım hedefi kaydedildi'),()=>setEdit(false)); }}><FormError error={error}/><Field label="Ay"><input name="month" type="month" required defaultValue={team?.month ?? today().slice(0,7)}/></Field><Field label="Zamanında teslim hedefi (%)"><input name="target" type="number" min={1} max={100} required defaultValue={team?.target ?? 85}/></Field><Field label="Ödül metni"><input name="reward" maxLength={200} defaultValue={team?.reward ?? ''}/></Field><Button type="submit" disabled={busy}>Kaydet</Button></form>}
 </Card>;
}
export function TechnicianMotivation({ technicianId }: { technicianId: string }) {
 const { state, actor, run } = useApp(); const [edit,setEdit]=useState(false); const { error,busy,submit }=useFormRunner();
 const limited=actor.role==='technician';
 const view=limited?state.motivationView:motivationView(state);
 const goals=limited?(view?.ownGoals ?? []):developmentProgress(state,technicianId);
 const labels=limited?(view?.specialties[technicianId] ?? []):specialties(state,technicianId);
 const counts=view?.counts[technicianId];
 const recognitions=(state.recognitions ?? []).filter(r=>r.technicianId===technicianId).sort((a,b)=>b.at.localeCompare(a.at));
 const saved=state.settings.motivation?.goals[technicianId] ?? [];
 return <section className="motivation-block">
 <div className="tech-badges">{labels.map(label=><span className="tag" key={label}>{label}</span>)}</div>
 <strong>Müşteri teşekkürleri: {counts?.customer ?? 0} · Akran takdiri: {counts?.peer ?? 0}</strong>
 <ul className="motivation-notes">{recognitions.filter(r=>r.kind==='customer').slice(0,3).map(r=><li key={r.id}><small>Müşteri · {fmtDateTime(r.at)}</small><p>{maskPersonal(r.message, state.customers.map(c=>c.name)) || 'Teşekkür gönderdi.'}</p></li>)}{recognitions.filter(r=>r.kind==='peer').slice(0,3).map(r=><li key={r.id}><small>Personel · {fmtDateTime(r.at)}</small><p>{maskPersonal(r.message, state.customers.map(c=>c.name)) || 'Katkınız için teşekkür etti.'}</p></li>)}</ul>
 <div className="btn-row"><strong>Gelişim hedefleri</strong>{actor.role==='admin'&&<Button size="sm" onClick={()=>setEdit(!edit)}>Düzenle</Button>}</div>
 {goals.length ? goals.map(g=><div key={g.goal.metric}><b>{metricLabels[g.goal.metric]}: {g.current.toFixed(1)} / {g.goal.target}</b><progress aria-label={metricLabels[g.goal.metric]} max={100} value={g.progress}/><p className="small muted">Bitiş: {g.goal.deadline} · {g.achieved?'Hedef tuttu':g.expired?'Süre doldu':'Devam ediyor'}</p><p className="small">Geçen aya göre {g.delta>=0?'+':''}{g.delta.toFixed(1)} {['onTime','photoRate'].includes(g.goal.metric)?'yüzde puan':'adet'} (geçen ay: {g.previous.toFixed(1)})</p></div>):<p className="small muted">Henüz gelişim hedefi yok.</p>}
 {goals.length>0&&<p className="small muted">İlerleme hedefin oluşturulduğu tarihten bitişine kadar ölçülür. Karşılaştırma geçen takvim ayının tamamıdır; süreler farklı olabilir.</p>}
 {edit&&<form className="form" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);const input:Omit<DevelopmentGoal,'createdAt'>[]=[];for(let i=0;i<2;i++){const metric=String(f.get(`metric${i}`));if(metric)input.push({metric:metric as MotivationMetric,target:Number(f.get(`target${i}`)),deadline:String(f.get(`deadline${i}`))});}void submit(()=>run((s,a)=>setTechnicianGoals(s,a,technicianId,input),'Hedefler kaydedildi'),()=>setEdit(false));}}><FormError error={error}/>{[0,1].map(i=><fieldset className="motivation-goal" key={i}><legend>{i+1}. hedef</legend><Field label="Metrik"><select name={`metric${i}`} defaultValue={saved[i]?.metric ?? ''}><option value="">Hedef yok</option>{Object.entries(metricLabels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></Field><Field label="Hedef değer"><input name={`target${i}`} type="number" min={1} max={10000} defaultValue={saved[i]?.target ?? 10}/></Field><Field label="Bitiş tarihi"><input name={`deadline${i}`} type="date" defaultValue={saved[i]?.deadline ?? addDays(today(),30)}/></Field></fieldset>)}<Button type="submit" disabled={busy}>Hedefleri kaydet</Button></form>}
 </section>;
}
export function PeerRecognition() {
 const {state,actor,run}=useApp();const {error,busy,submit}=useFormRunner();
 const choices=actor.role==='technician'?state.technicianPerformance?.periods.all.standings ?? []:state.users.filter(u=>u.role==='technician'&&u.active);
 if(actor.role==='customer')return null;
 return <Card title="Bir ekip arkadaşınıza teşekkür edin" sub="Kendiniz dışındaki bir teknisyene ayda en fazla iki takdir gönderebilirsiniz."><form className="form" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void submit(()=>run((s,a)=>recognizePeer(s,a,String(f.get('technician')),String(f.get('message'))),'Takdiriniz iletildi'));}}><FormError error={error}/><Field label="Teknisyen"><select name="technician" required><option value="">Seçin</option>{choices.filter(t=>t.id!==actor.userId).map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></Field><Field label="Kısa mesaj (isteğe bağlı)"><textarea name="message" maxLength={140} rows={2}/></Field><Button type="submit" disabled={busy}>Takdir gönder</Button></form></Card>;
}
