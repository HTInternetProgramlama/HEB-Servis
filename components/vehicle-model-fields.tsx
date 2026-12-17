'use client';
import { useId } from 'react';
import { vehicleCatalogKey, vehicleModels, vehicleModelOptions, vehicleOptions } from '@/lib/vehicle-catalog';
import { useApp } from './store';
import { Field } from './ui';

export function VehicleModelFields({ brand, model, onChange }: {
  brand: string; model: string; onChange: (values: { brand: string; model: string }) => void;
}) {
  const id = useId();
  const { state } = useApp();
  const brands = vehicleOptions([...Object.keys(vehicleModels), ...state.vehicles.map(vehicle => vehicle.brand)]);
  const models = vehicleModelOptions(brand, state.vehicles);
  const canonicalBrand = Object.keys(vehicleModels).find(name => vehicleCatalogKey(name) === vehicleCatalogKey(brand));

  return <>
    <Field label="Marka"><input name="brand" required maxLength={40} list={id + '-brands'} autoComplete="off"
      placeholder="Yaz veya seç" value={brand}
      onChange={event => onChange({ brand: event.target.value, model: vehicleCatalogKey(event.target.value) === vehicleCatalogKey(brand) ? model : '' })}
      onBlur={() => { if (canonicalBrand) onChange({ brand: canonicalBrand, model }); }} /></Field>
    <datalist id={id + '-brands'}>{brands.map(name => <option key={name} value={name} />)}</datalist>
    <Field label="Model / motor seçeneği" hint="Ör. Golf 1.4 TSI. Listede yoksa ruhsattaki bilgiyi yazın.">
      <input name="model" required maxLength={40} list={id + '-models'} autoComplete="off"
        placeholder={brand.trim() ? 'Ör. Golf 1.4 TSI' : 'Önce marka seçin'} value={model}
        onChange={event => onChange({ brand, model: event.target.value })} />
    </Field>
    <datalist id={id + '-models'}>{models.map(name => <option key={name} value={name} />)}</datalist>
  </>;
}
