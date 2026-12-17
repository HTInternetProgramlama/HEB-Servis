'use client';
import { VehicleInfo, WarrantyBadge } from '@/components/vehicle-info';
import { detailHref } from '@/lib/routes';
import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useApp } from '@/components/store';
import { Button, Card, Empty, KV, PageHeader, Status } from '@/components/ui';
import { BrandMark, CarDrawing, Plate } from '@/components/vehicle-identity';
import { CallHistory } from '@/components/call-history';
import { AppointmentForm, VehicleForm } from '@/components/forms';
import { inspectionIssue } from '@/lib/types';
import { amountDue, can, serviceName, staffName } from '@/lib/rules';
import { fmtDate, km, money, today } from '@/lib/format';
import { MediaGallery } from '@/components/media-gallery';
import { inspectionPending } from '@/lib/types';

export default function Page() {
  return <Suspense><VehicleDetail /></Suspense>;
}

function VehicleDetail() {
  const id = useSearchParams().get('id');
  const { state, actor } = useApp();
  const [modal, setModal] = useState<'' | 'edit' | 'appointment'>('');
  const v = state.vehicles.find(x => x.id === id);
  if (!v) return <Empty icon="car" title="Araç bulunamadı"><Link href="/araclar">Listeye dön</Link></Empty>;
  const owner = state.customers.find(c => c.id === v.customerId);
  const jobs = state.jobs.filter(j => j.vehicleId === v.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const findings = jobs.flatMap(j => j.inspections.filter(inspectionIssue).map(i => ({ ...i, job: j })));
  const calls = state.reminders.filter(call => call.vehicleId === v.id).reverse();
  const due = (v.nextServiceDate && v.nextServiceDate <= today()) || (v.nextServiceKm && v.km >= v.nextServiceKm);

  return <>
    <PageHeader crumbs={[['Araçlar', '/araclar'], [v.plate]]} title={<span className="title-row"><BrandMark brand={v.brand} />{v.brand} {v.model}<Plate value={v.plate} /></span>}
      sub={`${v.year} · ${v.color || 'renk belirtilmedi'} · ${km(v.km)}`}
      actions={can(actor, 'vehicle.write') && <><Button icon="edit" onClick={() => setModal('edit')}>Düzenle</Button><Button variant="primary" icon="calendar" onClick={() => setModal('appointment')}>Randevu oluştur</Button></>} />
    <div className="detail-layout">
      <div className="detail-main">
        <Card title="Araç dosyası özeti"><KV items={[
          ['Toplam ziyaret',jobs.length],['Açık iş emri',jobs.filter(j=>!['Teslim edildi','İptal'].includes(j.status)).length],
          ['Son servis',jobs[0]?fmtDate(jobs[0].createdAt):'—'],['Son kaydedilen kilometre',km(v.km)],
          ['Kontrol sonucu bekleyen',jobs.reduce((n,j)=>n+j.inspections.filter(inspectionPending).length,0)],['Onarım kaydı',jobs.reduce((n,j)=>n+j.inspections.filter(i=>i.repair).length,0)],
        ]}/></Card>
        <Card title="Fotoğraflar ve teknik inceleme" sub="Kabul, kontrol, onarım ve son kontrol fotoğrafları; ilgili ziyaret ve parçayla birlikte saklanır."><MediaGallery vehicleId={v.id} writable={can(actor,'inspection.write')}/></Card>
        <Card title="Servis geçmişi" sub={`${jobs.length} ziyaret`} flush>
          {jobs.length ? <ol className="service-history">{jobs.map(j => <li key={j.id}>
            <div className="sh-date"><strong>{fmtDate(j.createdAt, { day: '2-digit', month: 'short' })}</strong><small>{fmtDate(j.createdAt, { year: 'numeric' })}</small></div>
            <div className="sh-body">
              <div className="row-between"><Link href={detailHref('/is-emirleri/detay', j.id)} className="mono strong">{j.no}</Link><Status value={j.status} /></div>
              <p>{serviceName(state, j.serviceId)} · {km(j.intake.km)} · {staffName(state, j.technicianId)}</p>
              <p className="muted small">{j.intake.complaint}</p>
              <p className="small">{j.inspections.filter(i=>!inspectionPending(i)).length} kontrol sonucu · {j.inspections.filter(i=>i.repair).length} onarım · {j.inspections.filter(i=>i.repair?.verification).length} son kontrol</p>
              {j.deliveryNote&&<p className="small">Teslim: {j.deliveryNote}</p>}
              <Link className="small" href={detailHref('/servis-formu',j.id)} target="_blank" rel="noopener noreferrer">Fotoğraflı servis formu ↗</Link>
              {can(actor, 'payment.read') && amountDue(j) > 0 && <p className="small">Onaylı iş: <b>{money(amountDue(j))}</b></p>}
            </div>
          </li>)}</ol> : <Empty icon="wrench" title="Servis kaydı yok" />}
        </Card>
        {can(actor, 'reminder.write') && calls.length > 0 && <Card title="Arama geçmişi">
          <CallHistory calls={calls} showContext />
        </Card>}
        <Card title="Takip gerektiren bulgular" sub="Önceki ziyaretlerde “takip edilmeli” veya “acil” işaretlenen kontroller" flush>
          {findings.length ? <table className="table"><thead><tr><th>Bulgu</th><th>Sonuç</th><th className="hide-sm">Açıklama</th><th>Ziyaret</th></tr></thead>
            <tbody>{findings.map(f => <tr key={f.id}><td>{f.item}</td><td><Status value={f.result} /></td><td className="hide-sm small">{f.note}</td><td><Link className="mono small" href={detailHref('/is-emirleri/detay', f.job.id)}>{f.job.no}</Link></td></tr>)}</tbody></table>
            : <Empty icon="check" title="Takipte bulgu yok" />}
        </Card>
      </div>
      <aside className="detail-side">
        <Card><CarDrawing vehicle={v} /></Card>
        <Card title="Araç bilgileri">
          <VehicleInfo vehicle={v} showEngine />
          <KV cols={1} items={[['Garanti durumu', <WarrantyBadge key="warranty" vehicle={v} />], ['Sahibi', owner ? (can(actor, 'customer.write') ? <Link href={detailHref('/musteriler/detay', owner.id)}>{owner.name}</Link> : owner.name) : '—'], ['Şasi no', <span className="mono small" key="vin">{v.vin || '—'}</span>], ['Kayıt', fmtDate(v.createdAt)]]} />
        </Card>
        <Card title="Bakım planı">
          <KV cols={1} items={[['Sonraki bakım tarihi', <span key="d" className={due ? 'text-bad strong' : ''}>{fmtDate(v.nextServiceDate)}</span>], ['Sonraki bakım km', v.nextServiceKm ? km(v.nextServiceKm) : '—'], ['Kalan', v.nextServiceKm ? km(Math.max(0, v.nextServiceKm - v.km)) : '—']]} />
          {due && <p className="small text-bad mt">Bakım zamanı geldi.</p>}
        </Card>
      </aside>
    </div>
    {modal === 'edit' && <VehicleForm open vehicle={v} onClose={() => setModal('')} />}
    {modal === 'appointment' && <AppointmentForm open preset={{ customerId: v.customerId, vehicleId: v.id }} onClose={() => setModal('')} />}
  </>;
}
