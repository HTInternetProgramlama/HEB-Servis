'use client';
import { detailHref, pagesBasePath } from '@/lib/routes';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useApp } from '@/components/store';
import { Button, Card, PageHeader, Search } from '@/components/ui';
import { JobTable } from '@/components/job-table';
import { DeliveryStrip, matchesDelivery, type DeliveryFilter } from '@/components/delivery';
import { byUrgency } from '@/lib/delivery';
import { IntakeForm } from '@/components/forms';
import { can } from '@/lib/rules';
import { Icon } from '@/components/icons';
import { fold, normalizePlate } from '@/lib/format';
import type { JobStatus } from '@/lib/types';

const groups: [string, JobStatus[] | null][] = [
  ['Açık', ['Kabul edildi', 'İnceleniyor', 'Onay bekliyor', 'İşlemde', 'Parça bekliyor', 'Son kontrol', 'Teslime hazır']],
  ['Onay bekliyor', ['Onay bekliyor']],
  ['Teslime hazır', ['Teslime hazır']],
  ['Teslim edildi', ['Teslim edildi']],
  ['İptal', ['İptal']],
  ['Tümü', null],
];

export default function JobsPage() {
  const { state, actor } = useApp();
  const router = useRouter();
  const [q, setQ] = useState('');
  const [group, setGroup] = useState(0);
  const [mineOnly, setMineOnly] = useState(actor.role === 'technician');
  const [intake, setIntake] = useState(false);
  const [due, setDue] = useState<DeliveryFilter>('');
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    if (q.get('yeni') === '1' && can(actor, 'job.create')) setIntake(true);
    const t = q.get('teslim') as DeliveryFilter | null;
    if (t && ['late', 'risk', 'urgent', 'today', 'ready'].includes(t)) { setDue(t); setGroup(groups.length - 1) }
  }, [actor]);

  const term = fold(q.trim()), plate = normalizePlate(q);
  const filter = groups[group][1];
  const jobs = state.jobs.filter(j => {
    if (filter && !filter.includes(j.status)) return false;
    if (mineOnly && j.technicianId !== actor.userId) return false;
    if (!matchesDelivery(j, due)) return false;
    if (!term) return true;
    const v = state.vehicles.find(v => v.id === j.vehicleId), c = state.customers.find(c => c.id === j.customerId);
    return fold(j.no).includes(term) || (!!v && normalizePlate(v.plate).includes(plate)) || (!!c && fold(c.name).includes(term)) || fold(j.intake.complaint).includes(term);
  }).sort(group === 0 || due ? byUrgency() : (a, b) => b.createdAt.localeCompare(a.createdAt));

  return <>
    <PageHeader title="İş emirleri" sub="Kabulden teslime tüm servis kayıtları"
      actions={can(actor, 'job.create') && <Button variant="primary" icon="plus" onClick={() => setIntake(true)}>Randevusuz araç kabul</Button>} />
    <DeliveryStrip jobs={state.jobs.filter(j => !mineOnly || j.technicianId === actor.userId)} value={due} onChange={f => { setDue(f); if (f) setGroup(groups.length - 1) }} />
    <div className="toolbar">
      <div className="seg">{groups.map(([label, st], i) => <button key={label} className={group === i ? 'active' : ''} onClick={() => setGroup(i)}>{label}<span className="seg-count">{state.jobs.filter(j => !st || st.includes(j.status)).length}</span></button>)}</div>
      {actor.role === 'technician' && <label className="check inline"><input type="checkbox" checked={mineOnly} onChange={e => setMineOnly(e.target.checked)} /> Yalnız bana atananlar</label>}
      <div className="toolbar-end"><Search value={q} onChange={setQ} placeholder="İş emri, plaka, müşteri, şikâyet" /></div>
    </div>
    {due && <div className="banner info"><Icon name="clock" size={15} />Teslim süzgeci açık: {jobs.length} iş emri<button className="btn sm" style={{ marginLeft: 'auto' }} onClick={() => setDue('')}>Süzgeci kaldır</button></div>}
    <Card flush><JobTable jobs={jobs} /></Card>
    {intake && <IntakeForm open onClose={() => { setIntake(false); history.replaceState(null, '', pagesBasePath + '/is-emirleri/') }} onDone={id => router.push(detailHref('/is-emirleri/detay', id))} />}
  </>;
}
