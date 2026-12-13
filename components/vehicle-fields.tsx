'use client';
import { useId, useState } from 'react';
import { vehicleCatalogKey, vehicleModels, vehicleOptions } from '@/lib/vehicle-catalog';
import type { Vehicle } from '@/lib/types';
import { useApp } from './store';
import { Button, Field, FormError, useFormRunner } from './ui';

const fuels = ['Benzin', 'Dizel', 'Hibrit', 'Elektrik', 'LPG'] as const;
const transmissions = ['Manuel', 'Otomatik'] as const;
const labels = { brand: 'Marka', model: 'Model', year: 'Model yılı', km: 'Kilometre', fuel: 'Yakıt', transmission: 'Vites', color: 'Renk' } as const;
type VehicleField = keyof typeof labels;
type VehicleDraft = Partial<Record<VehicleField, string | number | null>>;

export function VehicleFields({ vehicle, assist }: { vehicle?: Vehicle; assist?: boolean }) {
  const { state } = useApp();
  const id = useId();
  const maxYear = new Date().getFullYear() + 1;
  const [values, setValues] = useState<Record<VehicleField, string>>({
    brand: vehicle?.brand ?? '', model: vehicle?.model ?? '', year: vehicle ? String(vehicle.year) : '',
    km: String(vehicle?.km ?? 0), fuel: vehicle?.fuel ?? 'Benzin', transmission: vehicle?.transmission ?? 'Manuel', color: vehicle?.color ?? '',
  });
  const catalogBrands = Object.keys(vehicleModels);
  const brandKey = vehicleCatalogKey(values.brand);
  const selectedBrand = catalogBrands.find(brand => vehicleCatalogKey(brand) === brandKey);
  const brands = vehicleOptions([...catalogBrands, ...state.vehicles.map(v => v.brand)]);
  const models = brandKey ? vehicleOptions([
    ...(selectedBrand ? vehicleModels[selectedBrand] : []),
    ...state.vehicles.filter(v => vehicleCatalogKey(v.brand) === brandKey).map(v => v.model),
  ]) : [];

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

  return <>
    {assist && <VehicleDraftAssistant onApply={apply} />}
    <Field label="Plaka"><input name="plate" required maxLength={12} placeholder="58 ABC 123" defaultValue={vehicle?.plate} className="mono upper" /></Field>
    <Field label="Marka"><input name="brand" required maxLength={40} list={id + '-brands'} autoComplete="off" placeholder="Yaz veya seç" value={values.brand}
      onChange={event => update('brand', event.target.value)}
      onBlur={() => { if (selectedBrand) update('brand', selectedBrand); }} /></Field>
    <datalist id={id + '-brands'}>{brands.map(brand => <option key={brand} value={brand} />)}</datalist>
    <Field label="Model"><input name="model" required maxLength={40} list={id + '-models'} autoComplete="off"
      placeholder={values.brand.trim() ? 'Yaz veya seç' : 'Önce marka seç'} value={values.model} onChange={event => update('model', event.target.value)} /></Field>
    <datalist id={id + '-models'}>{models.map(model => <option key={model} value={model} />)}</datalist>
    <Field label="Model yılı"><input name="year" type="number" min={1950} max={maxYear} required placeholder="Ör. 2022" value={values.year} onChange={e => update('year', e.target.value)} /></Field>
    <Field label="Kilometre"><input name="km" type="number" min={0} required value={values.km} onChange={e => update('km', e.target.value)} /></Field>
    <Field label="Yakıt"><select name="fuel" value={values.fuel} onChange={e => update('fuel', e.target.value)}>{fuels.map(x => <option key={x}>{x}</option>)}</select></Field>
    <Field label="Vites"><select name="transmission" value={values.transmission} onChange={e => update('transmission', e.target.value)}>{transmissions.map(x => <option key={x}>{x}</option>)}</select></Field>
    <Field label="Renk"><input name="color" maxLength={30} value={values.color} onChange={e => update('color', e.target.value)} /></Field>
    <Field label="Şasi no (VIN)" hint="17 karakter; ruhsattan" wide><input name="vin" maxLength={17} defaultValue={vehicle?.vin} className="mono upper" /></Field>
    <Field label="Garanti bitiş tarihi"><input name="warrantyUntil" type="date" defaultValue={vehicle?.warrantyUntil} /></Field>
    <Field label="Garanti kilometresi"><input name="warrantyKm" type="number" min={0} max={2147483647} defaultValue={vehicle?.warrantyKm} placeholder="Belirtilmedi" /></Field>
  </>;
}

function VehicleDraftAssistant({ onApply }: { onApply: (draft: VehicleDraft) => void }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [draft, setDraft] = useState<VehicleDraft>();
  const [applied, setApplied] = useState(false);
  const { busy, error, submit } = useFormRunner();
  const entries = (Object.keys(labels) as VehicleField[]).filter(key => draft?.[key] != null && draft[key] !== '');

  function makeDraft() {
    if (busy || text.trim().length < 5) return;
    setDraft(undefined);
    setApplied(false);
    void submit(async () => {
      const response = await fetch('/api/ai/assist', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ task: 'vehicle-draft', text }) });
      const data = await response.json();
      if (!response.ok) return data.error ?? 'Araç taslağı hazırlanamadı.';
      setDraft(data);
      return null;
    });
  }

  return <div className="field wide">
    <div><Button size="sm" icon="chat" aria-expanded={open} aria-controls={open ? id : undefined}
      onClick={() => setOpen(!open)}>{open ? 'Araç yardımını kapat' : 'Yapay zekâ ile araç bilgilerini doldur'}</Button></div>
    {open && <div id={id} className="stack">
      <Field label="Araç bilgileri" hint="Müşteri bilgilerini, plakayı ve şasi numarasını kendi alanlarına girin.">
        <textarea rows={2} maxLength={600} value={text} readOnly={busy} onChange={e => { setText(e.target.value); setApplied(false); setDraft(undefined); }}
          placeholder="Ör. 2022 Renault Clio, 45.000 km, benzinli otomatik, beyaz." />
      </Field>
      <FormError error={error} />
      <div><Button size="sm" disabled={busy || text.trim().length < 5} onClick={makeDraft}>{busy ? 'Taslak hazırlanıyor…' : 'Taslak hazırla'}</Button></div>
      {draft && entries.length > 0 && <div className="stack">
        <ul className="plain-list">{entries.map(key => <li key={key}><strong>{labels[key]}</strong> · {draft[key]}</li>)}</ul>
        <div><Button size="sm" variant="primary" onClick={() => { onApply(draft); setDraft(undefined); setApplied(true); }}>Araç alanlarını doldur</Button></div>
      </div>}
    </div>}
    {applied && <small role="status">Taslak forma aktarıldı. Kaydetmeden önce bilgileri kontrol edin.</small>}
  </div>;
}
