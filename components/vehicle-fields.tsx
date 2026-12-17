'use client';
import { useEffect, useState } from 'react';
import { vehicleCatalogKey } from '@/lib/vehicle-catalog';
import type { Vehicle } from '@/lib/types';
import { VehicleModelFields } from './vehicle-model-fields';
import { Field } from './ui';
import { FormAssistant } from './form-assistant';
import type { FormValues } from '@/lib/form-assistant';

const fuels = ['Benzin', 'Dizel', 'Hibrit', 'Elektrik', 'LPG'] as const;
const transmissions = ['Manuel', 'Otomatik'] as const;
const labels = { plate: 'Plaka', brand: 'Marka', model: 'Model / motor seçeneği', year: 'Model yılı', km: 'Kilometre', fuel: 'Yakıt', transmission: 'Vites', color: 'Renk', vin: 'Şasi no', warrantyUntil: 'Garanti bitişi', warrantyKm: 'Garanti kilometresi' } as const;
type VehicleField = keyof typeof labels;
type VehicleDraft = Partial<Record<VehicleField, string | number | null>>;

export function VehicleFields({ vehicle, assist, initialDraft }: { vehicle?: Vehicle; assist?: boolean; initialDraft?: FormValues }) {
  const maxYear = new Date().getFullYear() + 1;
  const [values, setValues] = useState<Record<VehicleField, string>>({
    plate: vehicle?.plate ?? '', brand: vehicle?.brand ?? '', model: vehicle?.model ?? '', year: vehicle ? String(vehicle.year) : '',
    km: vehicle ? String(vehicle.km) : '', fuel: vehicle?.fuel ?? '', transmission: vehicle?.transmission ?? '', color: vehicle?.color ?? '',
    vin: vehicle?.vin ?? '', warrantyUntil: vehicle?.warrantyUntil ?? '', warrantyKm: vehicle?.warrantyKm != null ? String(vehicle.warrantyKm) : '',
  });

  function update(field: VehicleField, value: string) {
    setValues(current => ({ ...current, [field]: value }));
  }

  function apply(draft: VehicleDraft) {
    setValues(current => {
      const fields = { ...current };
      for (const key of Object.keys(labels) as VehicleField[]) {
        const value = draft[key];
        if (value != null && value !== '') fields[key] = String(value);
      }
      if (draft.brand && !draft.model && vehicleCatalogKey(fields.brand) !== vehicleCatalogKey(current.brand)) fields.model = '';
      return fields;
    });
  }
  useEffect(() => { if (initialDraft) apply(initialDraft as VehicleDraft); }, [initialDraft]);

  return <>
    {assist && <div className="field wide"><FormAssistant mode="vehicle" current={values} context={vehicle ? { vehicleId: vehicle.id } : {}} onApply={draft => apply(draft as VehicleDraft)} placeholder="Ör. Ayşe Demir adına 58 ABC 123, 2017 Golf 1.4 TSI, benzinli otomatik, gri, 85.000 km." /></div>}
    <Field label="Plaka"><input name="plate" required maxLength={12} placeholder="58 ABC 123" value={values.plate} onChange={e => update('plate', e.target.value)} className="mono upper" /></Field>
    <VehicleModelFields brand={values.brand} model={values.model} onChange={identity => setValues(current => ({ ...current, ...identity }))} />
    <Field label="Model yılı"><input name="year" type="number" min={1950} max={maxYear} required placeholder="Ör. 2022" value={values.year} onChange={e => update('year', e.target.value)} /></Field>
    <Field label="Kilometre"><input name="km" type="number" min={0} required value={values.km} onChange={e => update('km', e.target.value)} /></Field>
    <Field label="Yakıt"><select name="fuel" required value={values.fuel} onChange={e => update('fuel', e.target.value)}><option value="" disabled>Yakıt türü seçin</option>{fuels.map(x => <option key={x}>{x}</option>)}</select></Field>
    <Field label="Vites"><select name="transmission" required value={values.transmission} onChange={e => update('transmission', e.target.value)}><option value="" disabled>Vites seçin</option>{transmissions.map(x => <option key={x}>{x}</option>)}</select></Field>
    <Field label="Renk"><input name="color" maxLength={30} value={values.color} onChange={e => update('color', e.target.value)} /></Field>
    <Field label="Şasi no (VIN)" hint="17 karakter; ruhsattan" wide><input name="vin" maxLength={17} value={values.vin} onChange={e => update('vin', e.target.value)} className="mono upper" /></Field>
    <Field label="Garanti bitiş tarihi"><input name="warrantyUntil" type="date" value={values.warrantyUntil} onChange={e => update('warrantyUntil', e.target.value)} /></Field>
    <Field label="Garanti kilometresi"><input name="warrantyKm" type="number" min={0} max={2147483647} value={values.warrantyKm} onChange={e => update('warrantyKm', e.target.value)} placeholder="Belirtilmedi" /></Field>
  </>;
}

