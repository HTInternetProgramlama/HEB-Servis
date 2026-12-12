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
    <Card flush>{list.length ? <div className="table-wrap"><table className="table">
      <thead><tr><th>Araç</th><th className="hide-sm">Sahibi</th><th>Planlanan</th><th className="hide-sm">Son temas</th><th /></tr></thead>
      <tbody>{list.map(r => {
        const c = state.customers.find(c => c.id === r.vehicle.customerId);
        return <tr key={r.vehicle.id}>
          <td><Link href={detailHref('/araclar/detay', r.vehicle.id)}><VehicleCell vehicle={r.vehicle} /></Link></td>
          <td className="hide-sm">{c?.name}<small className="cell-sub">{c?.phone} · {c?.preference}</small></td>
          <td className={r.overdue ? 'text-bad' : ''}>{r.vehicle.nextServiceDate ? fmtDate(r.vehicle.nextServiceDate) : '—'}
            <small className="cell-sub">{r.daysLeft !== null && (r.daysLeft < 0 ? `${-r.daysLeft} gün geçti` : `${r.daysLeft} gün kaldı`)}{r.kmLeft !== null && ` · ${r.kmLeft < 0 ? `${(-r.kmLeft).toLocaleString('tr-TR')} km aşıldı` : `${r.kmLeft.toLocaleString('tr-TR')} km kaldı`}`}</small></td>
          <td className="hide-sm small"><CallStatus call={r.last} />
            {r.last && <><small className="cell-sub">{r.last.by} · {fmtDateTime(r.last.at)}</small>
              {r.last.note && <small className="cell-sub">{r.last.note}</small>}
              {r.last.followUpDate && <small className="cell-sub">Geri arama · {fmtDate(r.last.followUpDate)}</small>}</>}
            {r.hasAppointment && <small className="cell-sub">Randevusu var</small>}
          </td>
          <td className="actions"><div className="btn-row nowrap"><Button size="sm" onClick={() => setLog(r.vehicle)}>Arama kaydı</Button><Button size="sm" variant="primary" onClick={() => setBook(r.vehicle)}>Randevu</Button></div></td>
        </tr>;
      })}</tbody>
    </table></div> : <Empty icon="bell" title="Hatırlatılacak araç yok" />}</Card>
    {log && <CallLogModal vehicle={log} calls={state.reminders.filter(call => call.vehicleId === log.id && !call.appointmentId).reverse()}
      onClose={() => setLog(null)} />}
    {book && <AppointmentForm open preset={{ customerId: book.customerId, vehicleId: book.id, serviceId: 's-maint' }} onClose={() => setBook(null)} />}
  </>;
}
