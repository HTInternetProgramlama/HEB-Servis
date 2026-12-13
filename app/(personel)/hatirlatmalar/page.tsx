'use client';
import { detailHref } from '@/lib/routes';
import { useState } from 'react';
import Link from 'next/link';
import { useApp } from '@/components/store';
import { Button, Card, Empty, PageHeader } from '@/components/ui';
import { VehicleCell } from '@/components/vehicle-identity';
import { AppointmentForm } from '@/components/forms';
import { dueReminders } from '@/lib/commands';
import { fmtDate, fmtDateTime } from '@/lib/format';
import type { Vehicle } from '@/lib/types';
import styles from './reminders.module.css';
import { CallLogModal, CallStatus } from '@/components/call-history';

export default function RemindersPage() {
  const { state } = useApp();
  const [log, setLog] = useState<Vehicle | null>(null);
  const [book, setBook] = useState<Vehicle | null>(null);
  const [showAll, setShowAll] = useState(false);
  const list = dueReminders(state).filter(r => showAll || !r.hasAppointment);

  return <>
    <PageHeader title="Bakım hatırlatmaları" sub="Bakımı yaklaşan araçlar · arayıp sonucu kaydedin" />
    <div className="toolbar"><label className="check inline"><input type="checkbox" checked={showAll} onChange={e => setShowAll(e.target.checked)} /> Randevusu olanları da göster</label></div>
    <Card flush>{list.length ? <div className={styles.container}><table className={`table ${styles.table}`} role="table">
      <thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col">Araç</th><th role="columnheader" scope="col">Sahibi</th><th role="columnheader" scope="col">Planlanan</th><th role="columnheader" scope="col">Son temas</th><th role="columnheader" scope="col">İşlemler</th></tr></thead>
      <tbody role="rowgroup">{list.map(r => {
        const c = state.customers.find(c => c.id === r.vehicle.customerId);
        return <tr role="row" key={r.vehicle.id}>
          <td role="cell" className={styles.vehicle}><Link href={detailHref('/araclar/detay', r.vehicle.id)}><VehicleCell vehicle={r.vehicle} /></Link></td>
          <td role="cell"><span className={styles.mobileLabel} aria-hidden="true">Sahibi</span>{c?.name}<small className="cell-sub">{c?.phone} · {c?.preference}</small></td>
          <td role="cell" className={r.overdue ? 'text-bad' : ''}><span className={styles.mobileLabel} aria-hidden="true">Planlanan</span>{r.vehicle.nextServiceDate ? fmtDate(r.vehicle.nextServiceDate) : '—'}
            <small className="cell-sub">{r.daysLeft !== null && (r.daysLeft < 0 ? `${-r.daysLeft} gün geçti` : `${r.daysLeft} gün kaldı`)}{r.kmLeft !== null && ` · ${r.kmLeft < 0 ? `${(-r.kmLeft).toLocaleString('tr-TR')} km aşıldı` : `${r.kmLeft.toLocaleString('tr-TR')} km kaldı`}`}</small></td>
          <td role="cell" className={styles.contact}><span className={styles.mobileLabel} aria-hidden="true">Son temas</span><CallStatus call={r.last} />
            {r.last && <><small className="cell-sub">{r.last.by} · {fmtDateTime(r.last.at)}</small>
              {r.last.note && <small className="cell-sub">{r.last.note}</small>}
              {r.last.followUpDate && <small className="cell-sub">Geri arama · {fmtDate(r.last.followUpDate)}</small>}</>}
            {r.hasAppointment && <small className="cell-sub">Randevusu var</small>}
          </td>
          <td role="cell" className={styles.actions}><div className={styles.buttons}><Button size="sm" onClick={() => setLog(r.vehicle)}>Arama kaydı</Button><Button size="sm" variant="primary" onClick={() => setBook(r.vehicle)}>Randevu</Button></div></td>
        </tr>;
      })}</tbody>
    </table></div> : <Empty icon="bell" title="Hatırlatılacak araç yok" />}</Card>
    {log && <CallLogModal vehicle={log} calls={state.reminders.filter(call => call.vehicleId === log.id && !call.appointmentId).reverse()}
      onClose={() => setLog(null)} />}
    {book && <AppointmentForm open preset={{ customerId: book.customerId, vehicleId: book.id, serviceId: 's-maint' }} onClose={() => setBook(null)} />}
  </>;
}
