'use client';
import { useEffect, useState } from 'react';
import { useApp } from './store';
import { Button, Card, Field, FormError, Modal, useFormRunner } from './ui';
import { Icon } from './icons';
import { deliveryCounts, deliveryInfo, isUrgent, suggestPromise, type DeliveryTone } from '@/lib/delivery';
import { can, updateDelivery } from '@/lib/commands';
import { fmtDateTime, fmtTime, isoDay, today } from '@/lib/format';
import type { Job, JobPriority } from '@/lib/types';

/** Dakikada bir yeniden çizer: "45 dk kaldı" ve gecikme durumları kendiliğinden güncellenir. */
export function useNow(step = 60_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), step); return () => clearInterval(t) }, [step]);
  return now;
}

const toneIcon: Record<DeliveryTone, 'alert' | 'clock' | 'check'> = { late: 'alert', risk: 'clock', today: 'clock', ok: 'clock', ready: 'check', closed: 'check' };
export function DueBadge({ job, now }: { job: Job; now?: number }) {
  const n = useNow();
  const d = deliveryInfo(job, now ?? n);
  return <span className={'due ' + d.tone} title={`Tahmini teslim ${fmtDateTime(job.promisedAt)}`}><Icon name={toneIcon[d.tone]} size={12} />{d.label}</span>;
}
export function PriorityBadge({ job }: { job: Pick<Job, 'priority'> }) {
  return isUrgent(job) ? <span className="prio" title="Atölyede öncelikli iş"><Icon name="flame" size={11} />ACİL</span> : null;
}
export const shortWhen = (iso: string) => isoDay(iso) === today() ? `Bugün ${fmtTime(iso)}` : fmtDateTime(iso);

export type DeliveryFilter = '' | 'late' | 'risk' | 'urgent' | 'today' | 'ready';
export function matchesDelivery(j: Job, f: DeliveryFilter, now = Date.now()) {
  if (!f) return true;
  if (f === 'urgent') return isUrgent(j) && !['Teslim edildi', 'İptal'].includes(j.status);
  if (f === 'today') return !['Teslim edildi', 'İptal', 'Teslime hazır'].includes(j.status) && isoDay(j.promisedAt) === today(new Date(now));
  return deliveryInfo(j, now).tone === f;
}

/** Teslim takibi kutucukları; tıklanınca listeyi o duruma göre süzer. */
export function DeliveryStrip({ jobs, value, onChange }: { jobs: Job[]; value?: DeliveryFilter; onChange?: (f: DeliveryFilter) => void }) {
  const now = useNow();
  const c = deliveryCounts(jobs, now);
  const tiles: [DeliveryFilter, string, number, string][] = [
    ['late', 'Geciken', c.late, 'Söz verilen saat geçti'],
    ['risk', 'Riskli', c.risk, 'Süre daralıyor'],
    ['urgent', 'Acil', c.urgent, 'Öncelikli işler'],
    ['today', 'Bugün teslim', c.dueToday, 'Bugün söz verilen'],
    ['ready', 'Teslime hazır', c.ready, 'Müşteri bekleniyor'],
  ];
  return <div className="delivery-strip" role="group" aria-label="Teslim takibi">
    {tiles.map(([k, label, n, hint]) => <button type="button" key={k} className={'delivery-tile ' + (n ? k : '')} aria-pressed={value === k}
      disabled={!onChange} onClick={() => onChange?.(value === k ? '' : k)}>
      <b>{n}</b><span>{label}</span><small>{hint}</small>
    </button>)}
  </div>;
}

/** İş emri detayında teslim planı: zaman, kalan süre, öncelik ve güncelleme. */
export function DeliveryPlan({ job }: { job: Job }) {
  const { actor } = useApp();
  const now = useNow();
  const [edit, setEdit] = useState(false);
  const d = deliveryInfo(job, now);
  const open = !['Teslim edildi', 'İptal'].includes(job.status);
  const changes = job.history.filter(h => h.note.startsWith('Tahmini teslim') || h.note.startsWith('Öncelik')).length;
  return <Card title="Teslim planı" sub={changes ? `${changes} kez güncellendi` : 'Kabulde verilen tahmin'}
    actions={open && can(actor, 'job.create') && <Button size="sm" icon="edit" onClick={() => setEdit(true)}>Planı güncelle</Button>}>
    <div className={'delivery-card job-frame ' + (open ? '' : '')}>
      <div className="delivery-head">
        <div><small className="muted">Tahmini teslim</small><div className="delivery-when">{fmtDateTime(job.promisedAt)}</div></div>
        <div className="btn-row"><PriorityBadge job={job} /><DueBadge job={job} now={now} /></div>
      </div>
      {open && job.status !== 'Teslime hazır' && <div className={'delivery-bar ' + d.tone} title={`Sürenin %${Math.round(d.progress * 100)}'i geçti`}><i style={{ width: `${d.progress * 100}%` }} /></div>}
      {job.deliveredAt && <p className="small">Teslim edildi: <b>{fmtDateTime(job.deliveredAt)}</b></p>}
    </div>
    {edit && <DeliveryModal job={job} onClose={() => setEdit(false)} />}
  </Card>;
}

const localInput = (iso: string) => new Date(new Date(iso).getTime() + 3 * 3600000).toISOString().slice(0, 16);
function DeliveryModal({ job, onClose }: { job: Job; onClose: () => void }) {
  const { state, run } = useApp();
  const { error, busy, submit } = useFormRunner();
  const [when, setWhen] = useState(localInput(job.promisedAt));
  const [priority, setPriority] = useState<JobPriority>(job.priority ?? 'Normal');
  const [reason, setReason] = useState('');
  const s = suggestPromise(state, { serviceId: job.serviceId, technicianId: job.technicianId, priority, excludeJobId: job.id }, new Date());
  const priorityChanged = (job.priority ?? 'Normal') !== priority;
  const previousTime = new Date(job.promisedAt).getTime();
  const newTime = new Date(when + ':00+03:00').getTime();
  const later = newTime > previousTime;
  const moved = Number.isFinite(newTime) && newTime !== previousTime;
  return <Modal open title="Teslim planını güncelle" sub={`${job.no} · şu anki tahmin ${fmtDateTime(job.promisedAt)}`} onClose={onClose} width={520}>
    <form className="form" onSubmit={e => { e.preventDefault(); submit(() => run((st, a) => updateDelivery(st, a, job.id, { promisedAt: new Date(when + ':00+03:00').toISOString(), priority, reason }), 'Teslim planı güncellendi', job.no), onClose) }}>
      <FormError error={error} />
      <div className="field"><span className="field-label">Atölye önceliği</span><div className="prio-pick">
        {(['Normal', 'Acil'] as JobPriority[]).map(p => <label key={p}><input type="radio" name="priority" checked={priority === p} onChange={() => setPriority(p)} />{p === 'Acil' ? <><Icon name="flame" size={14} />Acil</> : 'Normal'}</label>)}
      </div></div>
      <Field label="Yeni tahmini teslim"><input type="datetime-local" required value={when} onChange={e => setWhen(e.target.value)} /></Field>
      <div className="suggest"><Icon name="bulb" size={14} />Öneri: <b>{fmtDateTime(s.at)}</b><button type="button" className="btn sm" onClick={() => setWhen(localInput(s.at))}>Öneriyi kullan</button><span>{s.reason}</span></div>
      <Field label={later ? 'Gecikme gerekçesi' : priorityChanged ? 'Atölye önceliği gerekçesi' : 'Not'} hint={moved ? 'Teslim değişikliğiyle birlikte müşteriye gösterilir.' : priorityChanged ? 'İş emri geçmişine kaydedilir.' : 'İsteğe bağlı'}>
        <textarea rows={2} maxLength={300} value={reason} onChange={e => setReason(e.target.value)} required={later || priorityChanged} minLength={later || priorityChanged ? 5 : undefined} placeholder={later ? 'Ör. Parça tedarikçiden yarın sabah gelecek' : ''} />
      </Field>
      <div className="form-actions"><Button onClick={onClose}>Vazgeç</Button><button className="btn primary" disabled={busy}>Kaydet</button></div>
    </form>
  </Modal>;
}
