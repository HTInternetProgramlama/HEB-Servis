'use client';
import { VehicleInfo } from '@/components/vehicle-info';
import { detailHref } from '@/lib/routes';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useApp } from '@/components/store';
import { Button, Card, Empty, PageHeader, Search, Status } from '@/components/ui';
import { BrandMark, VehicleCell } from '@/components/vehicle-identity';
import { VehicleForm } from '@/components/forms';
import { Icon } from '@/components/icons';
import styles from './vehicles.module.css';
import { can } from '@/lib/rules';
import { fmtDate, fold, normalizePlate, today } from '@/lib/format';

const filters = [
  { id: 'all', label: 'Tümü' },
  { id: 'open', label: 'Açık iş emri' },
  { id: 'due', label: 'Bakımı gelen' },
] as const;

export default function VehiclesPage() {
  const { state, actor } = useApp();
  const router = useRouter();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<(typeof filters)[number]['id']>('all');
  const [form, setForm] = useState(false);
  const term = fold(q.trim()), plate = normalizePlate(q);
  const date = today();
  const vehicles = state.vehicles.map(vehicle => ({
    vehicle,
    owner: state.customers.find(customer => customer.id === vehicle.customerId),
    open: state.jobs.find(job => job.vehicleId === vehicle.id && !['Teslim edildi', 'İptal'].includes(job.status)),
    due: Boolean((vehicle.nextServiceDate && vehicle.nextServiceDate <= date) ||
      (vehicle.nextServiceKm && vehicle.km >= vehicle.nextServiceKm)),
  }));
  const counts = {
    all: vehicles.length,
    open: vehicles.filter(row => row.open).length,
    due: vehicles.filter(row => row.due).length,
  };
  const rows = vehicles.filter(({ vehicle, owner, open, due }) =>
    (filter === 'all' || (filter === 'open' ? open : due)) &&
    (!term || normalizePlate(vehicle.plate).includes(plate) ||
      fold(`${vehicle.brand} ${vehicle.model} ${vehicle.vin}`).includes(term) ||
      fold(owner?.name ?? '').includes(term))
  );
  const staffCustomers = can(actor, 'customer.write');

  return <div className={styles.registry}>
    <PageHeader title={<><span className={styles.titleIcon} aria-hidden="true"><Icon name="car" size={23} /></span>Araçlar</>}
      actions={can(actor, 'vehicle.write') && <Button variant="primary" icon="plus" onClick={() => setForm(true)}>Yeni araç</Button>} />
    <Card flush>
      <div className={styles.toolbar}>
        <div className={styles.filters} role="group" aria-label="Araç durumuna göre filtrele">
          {filters.map(({ id, label }) => <button type="button" key={id} aria-pressed={filter === id} onClick={() => setFilter(id)}>
            {label} <span>{counts[id].toLocaleString('tr-TR')}</span>
          </button>)}
        </div>
        <div className={styles.search}><Search value={q} onChange={setQ} placeholder="Plaka, marka, model, şasi no veya sahip" /></div>
      </div>
      {term && <div className={styles.results} role="status">{rows.length.toLocaleString('tr-TR')} araç bulundu</div>}
      {rows.length ? <div className="table-wrap"><table className="table">
      <thead><tr><th>Araç</th><th className="hide-sm">Marka</th><th className="hide-sm">Sahibi</th><th className="hide-sm">Araç bilgileri</th><th className="hide-sm">Sonraki bakım</th><th>Durum</th></tr></thead>
      <tbody>{rows.map(({ vehicle: v, owner, open, due }) => {
        return <tr key={v.id} className="row-link" onClick={() => router.push(detailHref('/araclar/detay', v.id))}>
          <td><VehicleCell vehicle={v} /></td>
          <td className="hide-sm"><BrandMark brand={v.brand} /></td>
          <td className="hide-sm">{staffCustomers && owner ? <Link href={detailHref('/musteriler/detay', owner.id)} onClick={e => e.stopPropagation()}>{owner.name}</Link> : owner?.name}</td>
          <td className="hide-sm"><VehicleInfo vehicle={v}/></td>
          <td className={'hide-sm ' + (due ? 'text-bad' : '')}>{v.nextServiceDate ? fmtDate(v.nextServiceDate) : '—'}{v.nextServiceKm && <small className="cell-sub">{v.nextServiceKm.toLocaleString('tr-TR')} km</small>}</td>
          <td>{open ? <Status value={open.status} /> : <span className="muted small">—</span>}</td>
        </tr>;
      })}</tbody>
    </table></div> : <Empty icon="car" title="Araç bulunamadı">{(term || filter !== 'all') && <Button size="sm" onClick={() => { setQ(''); setFilter('all'); }}>Filtreleri temizle</Button>}</Empty>}</Card>
    {form && <VehicleForm open onClose={() => setForm(false)} />}
  </div>;
}
