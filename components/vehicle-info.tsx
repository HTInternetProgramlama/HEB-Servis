import type { Vehicle } from '@/lib/types';
import { warrantyStatus } from '@/lib/warranty';
import { colorTone } from '@/lib/vehicle-colors';
import { today, km } from '@/lib/format';
import { Icon } from './icons';
import { vehicleBaseModel } from '@/lib/vehicle-catalog';

export function WarrantyBadge({ vehicle, activeOnly = false }: { vehicle: Vehicle; activeOnly?: boolean }) {
  const { status } = warrantyStatus(vehicle, today());
  const active = status === 'Garantide';
  if (!active && activeOnly) return null;
  return <span className={`tag vehicle-warranty ${active ? 'green' : 'muted'}`}>
    {active && <Icon name="check" size={12} />}
    {active ? 'Garantide' : status === 'Bilinmiyor' ? 'Garanti durumu bilinmiyor' : status}
  </span>;
}

export function VehicleInfo({ vehicle: v, showEngine=false }: { vehicle: Vehicle; showEngine?:boolean }) {
  const base=vehicleBaseModel(v.brand,v.model);
  return <div className="small vehicle-info" style={{ display: 'grid', gap: 6, minWidth: 0 }}>
    {showEngine&&<span><b>Motor / versiyon:</b> {base===v.model?'Belirtilmedi':v.model.replace(base,'').trim()||v.model}</span>}
    <span className="vi-specs">{v.fuel} · {v.transmission} · {km(v.km)}</span>
    <span style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
      <span className="vi-color" style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
        <i aria-hidden="true" style={{ display: 'inline-block', width: 10, height: 10, borderRadius: '50%', border: '1px solid var(--line-strong)', background: colorTone(v.color) ?? 'var(--surface-3)' }} />
        {v.color || 'Renk belirtilmedi'}
      </span>
    </span>
  </div>;
}
