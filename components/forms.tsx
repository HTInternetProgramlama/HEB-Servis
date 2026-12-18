'use client';
import { useEffect, useState } from 'react';
import { useApp } from './store';
import { Button, Field, FormError, Modal, useFormRunner } from './ui';
import { Icon } from './icons';
import { DamageMap } from './car-art';
import { VehicleFields } from './vehicle-fields';
import { FormAssistant } from './form-assistant';
import { formIssues, type FormValues } from '@/lib/form-assistant';
import {
  registerCustomerWithVehicle, addCustomer, addNote, addVehicle, balance, deliverJob, evaluateCustomer, evaluateVisit, openJob, recordPayment, requestAppointment,
  rescheduleAppointment, suggestedNextService, technicians, updateCustomer, updateVehicle, upsertLine, type CustomerInput, type VehicleInput,
} from '@/lib/commands';
import { addDays, fmtDateTime, hhmm, minutes, money, moneyInput, parseMoney, parseQty, qtyText, today, uid } from '@/lib/format';
import type { Appointment, Customer, Damage, DamageKind, EstimateLine, Job, JobPriority, NoteCategory, PaymentMethod, Vehicle } from '@/lib/types';
import { dayLoad, freeSlots, resourceFree } from '@/lib/capacity';
import { suggestPromise } from '@/lib/delivery';

const str = (f: FormData, k: string) => String(f.get(k) ?? '');

/* ───────── Müşteri ───────── */
export function CustomerForm({ open, onClose, customer, onSaved, initialDraft }: { open: boolean; onClose: () => void; customer?: Customer; onSaved?: (id: string) => void; initialDraft?: FormValues }) {
  const { run } = useApp();
  const { error, busy, submit } = useFormRunner();
  const [kind, setKind] = useState<Customer['kind']>(customer?.kind ?? (initialDraft?.kind === 'Kurumsal' ? 'Kurumsal' : 'Bireysel'));
  const [withVehicle, setWithVehicle] = useState(initialDraft?.withVehicle !== false);
  const [vehicleDraft, setVehicleDraft] = useState(initialDraft);
  return <Modal open={open} onClose={onClose} title={customer ? 'Müşteri bilgilerini düzenle' : 'Yeni müşteri'} sub={customer?.no}>
    <form className="form" onSubmit={e => {
      e.preventDefault(); const f = new FormData(e.currentTarget);
      const input: CustomerInput = { kind, name: str(f, 'name'), phone: str(f, 'phone'), email: str(f, 'email'), address: str(f, 'address'), taxNo: str(f, 'taxNo'), preference: str(f, 'preference') as Customer['preference'], consent: f.get('consent') === 'on' };
      let newId = '';
      submit(() => run((s, a) => { if (customer) return updateCustomer(s, a, customer.id, input); const n = withVehicle ? registerCustomerWithVehicle(s, a, input, vehicleFromForm(f)) : addCustomer(s, a, input); newId = n.customers.at(-1)!.id; return n }, customer ? `${input.name} müşteri kaydı güncellendi` : `${input.name} müşteri olarak kaydedildi`, customer?.no), () => { onClose(); if (newId) onSaved?.(newId) });
    }}>
      <FormError error={error} />
      <FormAssistant mode="customer" current={{ kind, withVehicle: !customer && withVehicle }} context={customer ? { customerId: customer.id, editing: true } : {}} onApply={draft => {
        if (draft.kind === 'Bireysel' || draft.kind === 'Kurumsal') setKind(draft.kind);
        if (!customer && typeof draft.withVehicle === 'boolean') setWithVehicle(draft.withVehicle);
        setVehicleDraft(previous => ({ ...previous, ...draft }));
      }} placeholder="Ör. Müşteri Ali Yılmaz, telefon 0555 123 45 67, e-posta ali@ornek.test. 2017 Golf 1.4 TSI, 58 ABC 123, 85.000 km, benzinli otomatik, gri." />
      {initialDraft && <div className="banner warn"><span>Kabul taslağından aktarıldı. {formIssues('customer', { ...initialDraft, kind, withVehicle }).missing.map(issue => issue.message).join(' ')}</span></div>}
      <div className="seg small">{(['Bireysel', 'Kurumsal'] as const).map(k => <button type="button" key={k} className={kind === k ? 'active' : ''} onClick={() => setKind(k)}>{k}</button>)}</div>
      <div className="grid-2">
        <Field label={kind === 'Kurumsal' ? 'Firma unvanı' : 'Ad soyad'} wide><input name="name" required minLength={3} maxLength={120} defaultValue={customer?.name ?? String(initialDraft?.name ?? '')} /></Field>
        <Field label="Telefon"><input name="phone" type="tel" required maxLength={20} placeholder="0555 123 45 67" defaultValue={customer?.phone ?? String(initialDraft?.phone ?? '')} /></Field>
        <Field label="E-posta" hint="Müşteri portalı ve şifre e-postası için"><input name="email" type="email" required maxLength={120} defaultValue={customer?.email ?? String(initialDraft?.email ?? '')} /></Field>
        <Field label={kind === 'Kurumsal' ? 'Vergi no' : 'T.C. kimlik no (isteğe bağlı)'}><input name="taxNo" inputMode="numeric" maxLength={11} defaultValue={customer?.taxNo ?? String(initialDraft?.taxNo ?? '')} required={kind === 'Kurumsal'} /></Field>
        <Field label="İletişim tercihi"><select name="preference" defaultValue={customer?.preference ?? String(initialDraft?.preference ?? 'Telefon')}><option>Telefon</option><option>SMS</option><option>E-posta</option></select></Field>
        <Field label="Adres" wide><textarea name="address" rows={2} maxLength={300} defaultValue={customer?.address ?? String(initialDraft?.address ?? '')} /></Field>
      </div>
      {!customer && <section><label className="check"><input name="withVehicle" type="checkbox" checked={withVehicle} onChange={e=>setWithVehicle(e.target.checked)} /> Aracını da şimdi ekle</label>{withVehicle && <div className="grid-3 mt"><VehicleFields initialDraft={vehicleDraft} /></div>}</section>}
      <label className="check"><input type="checkbox" name="consent" defaultChecked={customer?.consent ?? initialDraft?.consent === true} /> KVKK aydınlatma metni müşteriye iletildi ve açık rıza alındı.</label>
      <div className="form-actions"><Button onClick={onClose}>Vazgeç</Button><button className="btn primary" disabled={busy}>{busy ? 'Kaydediliyor…' : 'Kaydet'}</button></div>
    </form>
  </Modal>;
}

function vehicleFromForm(f: FormData): Omit<VehicleInput, 'customerId'> {
 return { plate: str(f,'plate'), brand: str(f,'brand'), model: str(f,'model'), year: Number(str(f,'year')), km: Number(str(f,'km')), vin: str(f,'vin').trim(), fuel: str(f,'fuel') as Vehicle['fuel'], transmission: str(f,'transmission') as Vehicle['transmission'], color: str(f,'color'), warrantyUntil: str(f,'warrantyUntil') || undefined, warrantyKm: str(f,'warrantyKm') === '' ? undefined : Number(str(f,'warrantyKm')) };
}
/* ───────── Araç ───────── */
export function VehicleForm({ open, onClose, vehicle, customerId, initialDraft, onSaved }: { open: boolean; onClose: () => void; vehicle?: Vehicle; customerId?: string; initialDraft?: FormValues; onSaved?: (id: string) => void }) {
  const { state, run } = useApp();
  const { error, busy, submit } = useFormRunner();
  return <Modal open={open} onClose={onClose} title={vehicle ? 'Araç bilgilerini düzenle' : 'Yeni araç'} width={620}>
    <form className="form" onSubmit={e => {
      e.preventDefault(); const f = new FormData(e.currentTarget);
      const input: VehicleInput = { ...vehicleFromForm(f), customerId: str(f, 'customerId') };
      let saved = vehicle?.id ?? '';
      submit(() => run((s, a) => { if (vehicle) return updateVehicle(s, a, vehicle.id, input); const next = addVehicle(s, a, input); saved = next.vehicles.at(-1)!.id; return next; }, vehicle ? `${input.plate.toLocaleUpperCase('tr')} araç kaydı güncellendi` : `${input.plate.toLocaleUpperCase('tr')} plakalı araç eklendi`), () => { onClose(); if (saved) onSaved?.(saved); });
    }}>
      <FormError error={error} />
      <div className="grid-3">
        <Field label="Araç sahibi" wide><select name="customerId" defaultValue={vehicle?.customerId ?? customerId ?? ''} required><option value="" disabled>Müşteri seçin</option>{state.customers.map(c => <option key={c.id} value={c.id}>{c.name} · {c.no}</option>)}</select></Field>
        <VehicleFields vehicle={vehicle} initialDraft={initialDraft} assist />
      </div>
      <div className="form-actions"><Button onClick={onClose}>Vazgeç</Button><button className="btn primary" disabled={busy}>{busy ? 'Kaydediliyor…' : 'Kaydet'}</button></div>
    </form>
  </Modal>;
}

/* ───────── Randevu ───────── */
export function AppointmentForm({ open, onClose, preset, editing, portal }: { open: boolean; onClose: () => void; preset?: Partial<Appointment>; editing?: Appointment; portal?: boolean }) {
  const { state, actor, run } = useApp();
  const { error, busy, submit } = useFormRunner();
  const [customerId, setCustomerId] = useState(editing?.customerId ?? preset?.customerId ?? (portal ? actor.customerId! : ''));
  const [serviceId, setServiceId] = useState(editing?.serviceId ?? preset?.serviceId ?? state.settings.services[0].id);
  const service = state.settings.services.find(s => s.id === serviceId);
  const vehicles = state.vehicles.filter(v => v.customerId === customerId);
  const [date,setDate]=useState(editing?.date ?? preset?.date ?? today());
  const [duration,setDuration]=useState(editing?.duration ?? service?.duration ?? 60);
  const [selectedTime,setTime]=useState(editing?.time ?? preset?.time ?? '');
  const [selectedResource,setResource]=useState(editing?.resourceId ?? preset?.resourceId ?? '');
  const [earlier, setEarlier] = useState(!!(editing?.earlierReason ?? preset?.earlierReason));
  const [vehicleSelection, setVehicleSelection] = useState(editing?.vehicleId ?? preset?.vehicleId ?? '');
  const selectedVehicle = vehicles.some(v => v.id === vehicleSelection) ? vehicleSelection : vehicles.length === 1 ? vehicles[0].id : '';
  const available=editing?{...state,appointments:state.appointments.filter(a=>a.id!==editing.id)}:state;
  const load=dayLoad(state,date), full=dayLoad(available,date).full;
  const slots=freeSlots(available,date,duration).filter(s=>new Date(`${date}T${s.time}:00+03:00`).getTime()>Date.now());
  const time=slots.some(s=>s.time===selectedTime)?selectedTime:(slots[0]?.time ?? '');
  const resources=state.settings.resources.filter(r=>r.active&&time&&resourceFree(available,date,time,duration,r.id));
  const resource=resources.some(r=>r.id===selectedResource)?selectedResource:(resources[0]?.id ?? '');
  return <Modal open={open} onClose={onClose} title={editing ? `Randevuyu değiştir · ${editing.no}` : portal ? 'Randevu talebi' : 'Yeni randevu'} sub={portal ? 'Talebiniz servis danışmanı onayıyla kesinleşir.' : 'Talep olarak açılır; onay sırasında servis alanı çakışması denetlenir.'} width={620}>
    <form className="form" onSubmit={e => {
      e.preventDefault(); const f = new FormData(e.currentTarget);
      const slot = { date: str(f, 'date'), time: str(f, 'time'), duration: Number(str(f, 'duration')), resourceId: str(f, 'resourceId') };
      if (editing) return submit(() => run((s, a) => rescheduleAppointment(s, a, editing.id, slot), `${editing.no} randevusu ${slot.date} ${slot.time} olarak güncellendi`, editing.no), onClose);
      const input = { ...slot, customerId, vehicleId: str(f, 'vehicleId'), serviceId, note: str(f, 'note'), earlierReason: earlier ? str(f, 'earlierReason') : undefined, source: (portal ? 'Portal' : str(f, 'source')) as Appointment['source'] };
      submit(() => run((s, a) => requestAppointment(s, a, input), portal ? 'Randevu talebiniz alındı' : 'Randevu talebi oluşturuldu'), onClose);
    }}>
      <FormError error={error} />
      {!portal && <FormAssistant mode="appointment" context={{ appointmentId: editing?.id, customerId: customerId || undefined, vehicleId: selectedVehicle || undefined, editing: !!editing }} current={{ customerId, vehicleId: selectedVehicle, serviceId, date, duration, time, resourceId: resource, earlier }} onApply={draft => {
        if (!editing && typeof draft.customerId === 'string') setCustomerId(draft.customerId);
        if (!editing && typeof draft.vehicleId === 'string') setVehicleSelection(draft.vehicleId);
        if (!editing && typeof draft.serviceId === 'string') setServiceId(draft.serviceId);
        if (typeof draft.date === 'string') setDate(draft.date);
        if (typeof draft.duration === 'number') setDuration(draft.duration);
        if (typeof draft.time === 'string') setTime(draft.time);
        if (typeof draft.resourceId === 'string') setResource(draft.resourceId);
        if (typeof draft.earlier === 'boolean') setEarlier(draft.earlier);
      }} placeholder="Ör. 58 AD 240 için yarın 10:00'da fren bakımı randevusu, uygun servis alanını seç. Daha erken boşluk olursa haber verilsin." />}
      <div className="small"><span>Bu gün: {load.used}/{load.limit} dolu</span><progress aria-label="Günlük kapasite" max={load.limit} value={Math.min(load.used,load.limit)} style={{display:'block',width:'100%',height:6,accentColor:full?'var(--bad)':'var(--accent)'}} /></div>
      {full && <p className="banner bad" role="alert">Bu gün için randevu kapasitesi doldu; başka bir gün seçin.</p>}
      {!full && !slots.length && <p className="banner warn">Bu tarihte uygun boş saat yok.</p>}
      <div className="grid-2">
        {!portal && <Field label="Müşteri" wide><select name="customerId" value={customerId} disabled={!!editing} onChange={e => { setCustomerId(e.target.value); setVehicleSelection(''); }} required><option value="" disabled>Müşteri seçin</option>{state.customers.map(c => <option key={c.id} value={c.id}>{c.name} · {c.phone}</option>)}</select></Field>}
        <Field label="Araç" wide><select name="vehicleId" required disabled={!!editing} value={selectedVehicle} onChange={e => setVehicleSelection(e.target.value)}><option value="" disabled>{customerId ? 'Araç seçin' : 'Önce müşteri seçin'}</option>{vehicles.map(v => <option key={v.id} value={v.id}>{v.plate} · {v.brand} {v.model}</option>)}</select></Field>
        <Field label="Hizmet"><select name="serviceId" value={serviceId} disabled={!!editing} onChange={e => {setServiceId(e.target.value);setDuration(state.settings.services.find(s=>s.id===e.target.value)?.duration ?? 60)}}>{state.settings.services.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
        <Field label="Süre (dk)"><input key={serviceId} name="duration" type="number" min={15} max={480} step={15} required value={duration} onChange={e=>setDuration(Number(e.target.value))} readOnly={portal} /></Field>
        <Field label="Tarih"><input type="date" name="date" min={today()} max={addDays(today(), 90)} required value={date} onChange={e=>setDate(e.target.value)} /></Field>
        <Field label="Saat"><select name="time" required value={time} onChange={e=>setTime(e.target.value)}><option value="" disabled>Saat seçin</option>{slots.map(s => <option key={s.time} value={s.time}>{s.time} · {s.free} alan boş</option>)}</select></Field>
        <Field label="Servis alanı"><select name="resourceId" required value={resource} onChange={e=>setResource(e.target.value)}><option value="" disabled>Alan seçin</option>{resources.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select></Field>
        {!portal && !editing && <Field label="Talep kanalı"><select name="source" defaultValue="Telefon"><option>Telefon</option><option>Şube</option></select></Field>}
        {!editing && <div className="field wide">
          <label className="check"><input name="earlier" type="checkbox" checked={earlier} onChange={e => setEarlier(e.target.checked)} />
            {portal ? 'Daha erken randevu istiyorum' : 'Müşteri daha erken randevu istiyor'}
          </label>
          {earlier && <Field label="Erken randevu gerekçesi" hint={portal ? 'Servis uygun bir boşluk bulursa sizinle iletişime geçebilir.' : 'Uygun bir boşluk açılırsa müşteriye haber verin.'}>
            <textarea name="earlierReason" rows={2} required minLength={5} maxLength={300} defaultValue={preset?.earlierReason}
              placeholder="Ör. Perşembe günü şehir dışına çıkacağım." />
          </Field>}
        </div>}
        {!editing && <Field label="Açıklama / şikâyet" wide><textarea name="note" rows={2} maxLength={500} placeholder="Ör. sabahları ilk çalıştırmada ses geliyor" /></Field>}
      </div>
      <p className="form-note"><Icon name="clock" size={14} />Çalışma saatleri {state.settings.workStart}–{state.settings.workEnd}, öğle arası {state.settings.breakStart}–{state.settings.breakEnd}. {portal && 'Randevuya 2 saatten fazla varken portaldan iptal edebilirsiniz.'}</p>
      <div className="form-actions"><Button onClick={onClose}>Vazgeç</Button><button className="btn primary" disabled={busy || full || !time || !resource || (!editing && !vehicles.length)}>{busy ? 'Kaydediliyor…' : editing ? 'Değişikliği kaydet' : portal ? 'Talep gönder' : 'Randevu talebi oluştur'}</button></div>
    </form>
  </Modal>;
}

/* ───────── Araç kabul ───────── */
export { DamageMap } from './car-art';

export function FuelGauge({ value }: { value: number }) {
  return <span className="fuel-gauge" aria-label={`Yakıt ${value}/8`}>{Array.from({ length: 8 }, (_, i) => <i key={i} className={i < value ? 'on' : ''} />)}<small>{value}/8</small></span>;
}

export function IntakeForm({ open, onClose, appointment, onDone }: { open: boolean; onClose: () => void; appointment?: Appointment; onDone?: (jobId: string) => void }) {
  const { state, run } = useApp();
  const { error, busy, submit } = useFormRunner();
  const [newCustomer, setNewCustomer] = useState(false);
  const [registrationDraft, setRegistrationDraft] = useState<FormValues>();
  const [newVehicle, setNewVehicle] = useState<{ customerId: string; draft: FormValues }>();
  const [intakeKm, setIntakeKm] = useState<string>();
  const [belongings, setBelongings] = useState('');
  const [ack, setAck] = useState(false);
  const [priorityReason, setPriorityReason] = useState('');
  const [customerId, setCustomerId] = useState(appointment?.customerId ?? '');
  const [vehicleId, setVehicleId] = useState(appointment?.vehicleId ?? '');
  const [fuel, setFuel] = useState(4);
  const [damages, setDamages] = useState<Damage[]>([]);
  const [complaint, setComplaint] = useState(appointment?.note ?? '');
  useEffect(() => { const available = state.vehicles.filter(v=>v.customerId===customerId); if (!vehicleId && available.length===1) setVehicleId(available[0].id); }, [state.vehicles, customerId, vehicleId]);
  const vehicle = state.vehicles.find(v => v.id === vehicleId);
  const techs = technicians(state);
  const load = (id: string) => state.jobs.filter(j => j.technicianId === id && !['Teslim edildi', 'İptal', 'Teslime hazır'].includes(j.status)).length;
  // Tahmini teslim önerisi: hizmet süresi + teknisyenin sırası + pay, mesai saatleri içinde. Elle değiştirilince öneri artık üzerine yazmaz.
  const [serviceId, setServiceId] = useState(appointment?.serviceId ?? state.settings.services[0].id);
  const [technicianId, setTechnicianId] = useState('');
  const [priority, setPriority] = useState<JobPriority>('Normal');
  const suggestion = suggestPromise(state, { serviceId, technicianId: technicianId || undefined, priority });
  const toLocal = (iso: string) => new Date(new Date(iso).getTime() + 3 * 3600000).toISOString().slice(0, 16);
  const [promised, setPromised] = useState<string | null>(null);
  const promisedValue = promised ?? toLocal(suggestion.at);
  function toggle(area: string) { setDamages(d => d.some(x => x.area === area) ? d.filter(x => x.area !== area) : [...d, { area, kind: 'Çizik', note: '' }]) }
  return <><Modal open={open && !newCustomer && !newVehicle} onClose={onClose} title="Araç kabul formu" sub={appointment ? `Randevu ${appointment.no} · ${appointment.time}` : 'Randevusuz kabul'} width={880}>
    <form className="form" onSubmit={e => {
      e.preventDefault(); const f = new FormData(e.currentTarget);
      const input = { appointmentId: appointment?.id, customerId, vehicleId, serviceId: str(f, 'serviceId'), technicianId: str(f, 'technicianId'), km: Number(str(f, 'km')), fuel, complaint: str(f, 'complaint'), damages, belongings: str(f, 'belongings'), customerAck: f.get('ack') === 'on', promisedAt: new Date(str(f, 'promisedAt') + ':00+03:00').toISOString(), priority, priorityReason: priority === 'Acil' ? str(f, 'priorityReason') : undefined };
      let jobId = '';
      submit(() => run((s, a) => { const n = openJob(s, a, input); jobId = n.jobs.at(-1)!.id; return n }, 'Araç kabul edildi, iş emri açıldı', appointment?.no), () => { onClose(); if (jobId) onDone?.(jobId) });
    }}>
      <FormError error={error} />
      <FormAssistant mode="intake" context={{ appointmentId: appointment?.id, customerId: customerId || undefined, vehicleId: vehicleId || undefined }}
        current={{ customerId, vehicleId, serviceId, technicianId, fuel, damages, complaint, priority, priorityReason, belongings, ack, km: intakeKm ?? vehicle?.km ?? '', promisedAt: promisedValue }}
        onApply={draft => {
          if (!appointment && typeof draft.customerId === 'string') setCustomerId(draft.customerId);
          if (!appointment && typeof draft.vehicleId === 'string') setVehicleId(draft.vehicleId);
          if (typeof draft.serviceId === 'string') setServiceId(draft.serviceId);
          if (typeof draft.technicianId === 'string') setTechnicianId(draft.technicianId);
          if (draft.km != null) setIntakeKm(String(draft.km));
          if (typeof draft.fuel === 'number') setFuel(draft.fuel);
          if (typeof draft.complaint === 'string') setComplaint(draft.complaint);
          if (Array.isArray(draft.damages)) setDamages(draft.damages as Damage[]);
          if (draft.priority === 'Normal' || draft.priority === 'Acil') setPriority(draft.priority);
          if (typeof draft.priorityReason === 'string') setPriorityReason(draft.priorityReason);
          if (typeof draft.belongings === 'string') setBelongings(draft.belongings);
          if (typeof draft.ack === 'boolean') setAck(draft.ack);
          if (typeof draft.promisedAt === 'string') setPromised(draft.promisedAt);
          if (!appointment && !draft.vehicleId && (draft.plate || draft.customerName)) {
            const registration = { ...draft, name: draft.customerName ?? '', fuel: draft.vehicleFuel ?? '', withVehicle: true };
            if (draft.customerId || customerId) setNewVehicle({ customerId: String(draft.customerId || customerId), draft: registration });
            else { setRegistrationDraft(registration); setNewCustomer(true); }
          }
        }} placeholder="Ör. 58 AD 240 kabul: 85.000 km, frenden ses geliyor, yakıt yarım. Sağ ön kapıda göçük, ön tamponda çizik var. Bagajda çocuk koltuğu. İş yükü en az teknisyene ata. Müşteriyle kabul kontrolü yapıldı." />
      <div className="intake">
        <div className="intake-main">
          <h3 className="form-section">Araç ve müşteri</h3>
          {!appointment && <Button size="sm" icon="plus" onClick={()=>setNewCustomer(true)}>Yeni müşteri ve araç</Button>}
          <div className="grid-2">
            <Field label="Müşteri"><select name="customerId" value={customerId} disabled={!!appointment} onChange={e => { setCustomerId(e.target.value); setVehicleId(''); setIntakeKm(undefined); }} required><option value="" disabled>Müşteri seçin</option>{state.customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
            <Field label="Araç"><select name="vehicleId" value={vehicleId} disabled={!!appointment} onChange={e => { setVehicleId(e.target.value); setIntakeKm(undefined); }} required><option value="" disabled>Araç seçin</option>{state.vehicles.filter(v => v.customerId === customerId).map(v => <option key={v.id} value={v.id}>{v.plate} · {v.brand} {v.model}</option>)}</select></Field>
            <Field label="Hizmet türü"><select name="serviceId" value={serviceId} onChange={e => setServiceId(e.target.value)}>{state.settings.services.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
            <Field label="Teknisyen"><select name="technicianId" required value={technicianId} onChange={e => setTechnicianId(e.target.value)}><option value="" disabled>Teknisyen seçin</option>{techs.map(t => <option key={t.id} value={t.id}>{t.name} · {load(t.id)} açık iş</option>)}</select></Field>
          </div>
          <h3 className="form-section">Kabul bilgileri</h3>
          <div className="grid-2">
            <Field label="Kilometre" hint={vehicle ? `Son kayıt: ${vehicle.km.toLocaleString('tr-TR')} km` : undefined}><input name="km" type="number" min={vehicle?.km ?? 0} required value={intakeKm ?? vehicle?.km ?? ''} onChange={e => setIntakeKm(e.target.value)} /></Field>
            <Field label="Tahmini teslim" hint={promised ? <button type="button" className="link-btn" onClick={() => setPromised(null)}>Öneriye dön: {fmtDateTime(suggestion.at)}</button> : `Öneri: ${suggestion.reason}`}><input name="promisedAt" type="datetime-local" required value={promisedValue} onChange={e => setPromised(e.target.value)} /></Field>
            <div className="field"><span className="field-label">Atölye önceliği</span><div className="prio-pick">
              {(['Normal', 'Acil'] as JobPriority[]).map(p => <label key={p}><input type="radio" name="priority" checked={priority === p} onChange={() => setPriority(p)} />{p === 'Acil' ? <><Icon name="flame" size={14} />Acil</> : 'Normal'}</label>)}
            </div></div>
            {appointment?.earlierReason && <div className="banner warn field wide"><span><strong>Müşteri daha erken randevu istedi.</strong> {appointment.earlierReason}</span></div>}
            {priority === 'Acil' && <Field label="Atölye önceliği gerekçesi" wide>
              <textarea name="priorityReason" required minLength={5} maxLength={300} rows={2} value={priorityReason} onChange={e => setPriorityReason(e.target.value)} placeholder="Ör. Teknisyen öncelikli inceleme istedi." />
            </Field>}
            <div className="field wide"><span className="field-label">Yakıt seviyesi</span><div className="fuel-pick">{Array.from({ length: 9 }, (_, i) => <button type="button" key={i} className={fuel === i ? 'active' : ''} onClick={() => setFuel(i)} aria-label={`Yakıt ${i}/8`}>{i === 0 ? 'E' : i === 8 ? 'F' : i === 4 ? '½' : ''}</button>)}</div></div>
            <Field label="Müşteri şikâyeti / talebi" wide><textarea name="complaint" rows={3} required minLength={5} maxLength={800} value={complaint} onChange={e => setComplaint(e.target.value)} placeholder="Müşterinin kendi ifadesiyle" /></Field>
            <Field label="Araçta bırakılan eşyalar" wide><input name="belongings" value={belongings} onChange={e => setBelongings(e.target.value)} maxLength={200} placeholder="Ör. çocuk koltuğu, yedek anahtar" /></Field>
          </div>
        </div>
        <div className="intake-side">
          <h3 className="form-section">Mevcut hasarlar</h3>
          <p className="muted small">Kabul anında var olan hasarları işaretleyin. Kontrol bulguları ayrıca kaydedilir.</p>
          <DamageMap damages={damages} onToggle={toggle} />
          <ul className="damage-list">
            {damages.map((d, i) => <li key={d.area}><strong>{d.area}</strong>
              <select value={d.kind} aria-label={`${d.area} hasar türü`} onChange={e => setDamages(ds => ds.map((x, j) => j === i ? { ...x, kind: e.target.value as DamageKind } : x))}>{['Çizik', 'Göçük', 'Kırık', 'Boya farkı', 'Diğer'].map(k => <option key={k}>{k}</option>)}</select>
              <input value={d.note} maxLength={80} placeholder="Not" aria-label={`${d.area} notu`} onChange={e => setDamages(ds => ds.map((x, j) => j === i ? { ...x, note: e.target.value } : x))} />
              <button type="button" className="icon-btn" aria-label="Kaldır" onClick={() => toggle(d.area)}><Icon name="x" size={14} /></button></li>)}
            {!damages.length && <li className="muted small">Hasar işaretlenmedi.</li>}
          </ul>
        </div>
      </div>
      <label className="check"><input type="checkbox" name="ack" checked={ack} onChange={e => setAck(e.target.checked)} /> Kabul bilgileri, hasarlar ve eşyalar müşteriyle birlikte kontrol edildi.</label>
      <div className="form-actions"><Button onClick={onClose}>Vazgeç</Button><button className="btn primary" disabled={busy}>{busy ? 'Kaydediliyor…' : 'Kabul et ve iş emri aç'}</button></div>
    </form>
  </Modal>{newCustomer && <CustomerForm open initialDraft={registrationDraft} onClose={()=>setNewCustomer(false)} onSaved={id=>{setCustomerId(id);setVehicleId('');}} />}
    {newVehicle && <VehicleForm open customerId={newVehicle.customerId} initialDraft={newVehicle.draft} onClose={() => setNewVehicle(undefined)} onSaved={id => { setCustomerId(newVehicle.customerId); setVehicleId(id); }} />}
  </>;
}

/* ───────── Teklif kalemi ───────── */
export function LineForm({ open, onClose, job, line }: { open: boolean; onClose: () => void; job: Job; line?: EstimateLine }) {
  const { state, run } = useApp();
  const { error, busy, submit } = useFormRunner();
  const [pick, setPick] = useState('');
  const item = state.catalog.find(c => c.id === pick);
  const src = item ?? line;
  return <Modal open={open} onClose={onClose} title={line ? 'Kalemi düzenle' : 'Teklife kalem ekle'} width={600}>
    <form className="form" onSubmit={e => {
      e.preventDefault(); const f = new FormData(e.currentTarget);
      submit(() => {
        const input = { kind: str(f, 'kind') as EstimateLine['kind'], code: str(f, 'code').trim(), name: str(f, 'name'), unit: str(f, 'unit'), qty: parseQty(str(f, 'qty')), unitPrice: parseMoney(str(f, 'unitPrice')), discountPct: Number(str(f, 'discountPct') || 0) };
        return run((s, a) => upsertLine(s, a, job.id, input, line?.id), line ? 'Teklif kalemi güncellendi' : `Teklife "${input.name}" eklendi`, job.no);
      }, onClose);
    }}>
      <FormError error={error} />
      <FormAssistant mode="line" context={{ jobId: job.id }} current={{ catalogId: pick }} onApply={draft => { if (typeof draft.catalogId === 'string') setPick(draft.catalogId); }} placeholder="Ör. Katalogdan yağ filtresi ekle, miktar 1 adet, indirim yüzde 5." />
      {!line && <Field label="Katalogdan seç" hint="Seçim alanları doldurur; fiyatı bu teklif için değiştirebilirsiniz."><select name="catalogId" value={pick} onChange={e => setPick(e.target.value)}><option value="">Elle giriş</option>{(['Parça', 'İşçilik'] as const).map(k => <optgroup key={k} label={k}>{state.catalog.filter(c => c.active && c.kind === k).map(c => <option key={c.id} value={c.id}>{c.code} · {c.name} · {money(c.unitPrice)}/{c.unit}</option>)}</optgroup>)}</select></Field>}
      <div className="grid-3" key={pick}>
        <Field label="Tür"><select name="kind" defaultValue={src?.kind ?? 'Parça'}><option>Parça</option><option>İşçilik</option></select></Field>
        <Field label="Kod"><input name="code" maxLength={20} defaultValue={src?.code} className="mono upper" /></Field>
        <Field label="Birim"><select name="unit" defaultValue={src?.unit ?? 'adet'}>{['adet', 'takım', 'lt', 'saat', 'metre', 'kg', 'işlem'].map(u => <option key={u}>{u}</option>)}</select></Field>
        <Field label="Açıklama" wide><input name="name" required maxLength={120} defaultValue={src?.name} /></Field>
        <Field label="Miktar"><input name="qty" required inputMode="decimal" defaultValue={line ? qtyText(line.qty) : '1'} /></Field>
        <Field label="Birim fiyat (KDV hariç, ₺)"><input name="unitPrice" required inputMode="decimal" defaultValue={src ? moneyInput(src.unitPrice) : ''} className="num" /></Field>
        <Field label="İndirim %"><input name="discountPct" type="number" min={0} max={100} defaultValue={line?.discountPct ?? 0} /></Field>
      </div>
      <div className="form-actions"><Button onClick={onClose}>Vazgeç</Button><button className="btn primary" disabled={busy}>{line ? 'Güncelle' : 'Ekle'}</button></div>
    </form>
  </Modal>;
}

/* ───────── Teslim ───────── */
export function DeliveryForm({ open, onClose, job, onDone }: { open: boolean; onClose: () => void; job: Job; onDone?: () => void }) {
  const { state, actor, run } = useApp();
  const { error, busy, submit } = useFormRunner();
  const next = suggestedNextService(state, job);
  const open_ = job.deliveryBalance ?? balance(job);
  return <Modal open={open} onClose={onClose} title="Araç teslimi" sub={job.no} width={520}>
    <form className="form" onSubmit={e => {
      e.preventDefault(); const f = new FormData(e.currentTarget);
      submit(() => run((s, a) => deliverJob(s, a, job.id, { note: str(f, 'note'), nextServiceDate: str(f, 'nextDate'), nextServiceKm: Number(str(f, 'nextKm') || 0), allowBalance: f.get('allow') === 'on' }), `${job.no} müşteriye teslim edildi`, job.no), () => { onClose(); onDone?.() });
    }}>
      <FormError error={error} />
      <FormAssistant mode="delivery" context={{ jobId: job.id }} placeholder="Ör. Yapılan işlemler anlatıldı, eski parçalar gösterildi. Sonraki bakım 10.000 km sonra ve altı ay sonra." />
      {open_ > 0 && <div className="banner warn"><Icon name="alert" size={15} />Açık bakiye: <strong>{money(open_)}</strong>. Bakiye kapanmadan teslim yalnız yönetici onayıyla yapılabilir.</div>}
      <div className="grid-2">
        <Field label="Sonraki bakım tarihi"><input type="date" name="nextDate" defaultValue={next.date} /></Field>
        <Field label="Sonraki bakım km"><input type="number" name="nextKm" defaultValue={next.km} min={job.intake.km + 1} /></Field>
        <Field label="Teslim notu" wide><textarea name="note" rows={2} maxLength={300} placeholder="Ör. değişen parçalar müşteriye gösterildi" /></Field>
      </div>
      {open_ > 0 && actor.role === 'admin' && <label className="check"><input type="checkbox" name="allow" /> Açık bakiyeyle teslimi onaylıyorum (yönetici).</label>}
      <div className="form-actions"><Button onClick={onClose}>Vazgeç</Button><button className="btn primary" disabled={busy}>Teslimi kaydet</button></div>
    </form>
  </Modal>;
}

/* ───────── İç not ───────── */
export function NoteForm({ open, onClose, customerId }: { open: boolean; onClose: () => void; customerId: string }) {
  const { state, run } = useApp();
  const { error, busy, submit } = useFormRunner();
  const jobs = state.jobs.filter(j => j.customerId === customerId);
  return <Modal open={open} onClose={onClose} title="İç not ekle" sub="Yalnız yönetici ve servis danışmanları görür. Portalda, servis formunda ve ön değerlendirmede yer almaz." width={520}>
    <form className="form" onSubmit={e => {
      e.preventDefault(); const f = new FormData(e.currentTarget);
      submit(() => run((s, a) => addNote(s, a, { customerId, category: str(f, 'category') as NoteCategory, text: str(f, 'text'), jobId: str(f, 'jobId') }), 'Müşteri iç notu eklendi'), onClose);
    }}>
      <FormError error={error} />
      <FormAssistant mode="note" context={{ customerId }} placeholder="Ör. Müşteri aramalarda öğleden sonrayı tercih ediyor. İletişim tercihi kategorisine not hazırla." />
      <div className="grid-2">
        <Field label="Kategori"><select name="category">{['İletişim tercihi', 'Ziyaret gözlemi', 'Ödeme', 'Genel'].map(c => <option key={c}>{c}</option>)}</select></Field>
        <Field label="İlgili ziyaret"><select name="jobId" defaultValue=""><option value="">Genel</option>{jobs.map(j => <option key={j.id} value={j.id}>{j.no}</option>)}</select></Field>
        <Field label="Not" wide><textarea name="text" rows={4} required minLength={3} maxLength={1000} /></Field>
      </div>
      <div className="form-actions"><Button onClick={onClose}>Vazgeç</Button><button className="btn primary" disabled={busy}>Notu kaydet</button></div>
    </form>
  </Modal>;
}

/* ───────── Ziyaret değerlendirmesi ───────── */
export function EvaluationForm({ open, onClose, job, customerId }: { open: boolean; onClose: () => void; job?: Job; customerId?: string }) {
  const { state, run } = useApp();
  const { error, busy, submit } = useFormRunner();
  const targetId = job?.customerId ?? customerId;
  const current = state.evaluations.find(e => job ? e.jobId === job.id : e.customerId === targetId && !e.jobId);
  const [v, setV] = useState({ punctuality: current?.punctuality ?? 0, payment: current?.payment ?? 0, communication: current?.communication ?? 0 });
  const crit: [keyof typeof v, string, string][] = [['punctuality', 'Randevuya uyum', 'Zamanında geldi mi, iptal/erteleme bildirdi mi'], ['payment', 'Ödeme düzeni', 'Ödemeyi zamanında ve sorunsuz yaptı mı'], ['communication', 'İletişim / işbirliği', 'Onaylara ve aramalara dönüş']];
  return <Modal open={open} onClose={onClose} title={job ? 'Ziyaret değerlendirmesi' : 'Müşteri değerlendirmesi'} sub={`${job?.no ?? 'Genel müşteri ilişkisi'} · yalnız yetkili personel görür, fiyat veya hizmet kararı üretmez`} width={540}>
    <form className="form" onSubmit={e => {
      e.preventDefault(); const f = new FormData(e.currentTarget);
      submit(() => run((s, a) => job ? evaluateVisit(s, a, { jobId: job.id, ...v, reason: str(f, 'reason') }) : evaluateCustomer(s, a, { customerId: targetId!, ...v, reason: str(f, 'reason') }), 'Müşteri değerlendirmesi kaydedildi', job?.no), onClose);
    }}>
      <FormError error={error} />
      {crit.map(([k, label, hint]) => <div key={k} className="rate-row"><div><strong>{label}</strong><small>{hint}</small></div>
        <div className="rate" role="radiogroup" aria-label={label}>{[1, 2, 3, 4, 5].map(n => <button type="button" role="radio" aria-checked={v[k] === n} key={n} className={v[k] >= n ? 'on' : ''} onClick={() => setV({ ...v, [k]: n })}>{n}</button>)}</div></div>)}
      <Field label="Gerekçe"><textarea name="reason" rows={3} required minLength={5} maxLength={500} defaultValue={current?.reason} /></Field>
      <div className="form-actions"><Button onClick={onClose}>Vazgeç</Button><button className="btn primary" disabled={busy}>Kaydet</button></div>
    </form>
  </Modal>;
}
