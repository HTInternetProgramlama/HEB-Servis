'use client';
import Link from 'next/link';
import { useState } from 'react';
import { logReminder } from '@/lib/commands';
import { fmtDate, fmtDateTime, today } from '@/lib/format';
import { detailHref } from '@/lib/routes';
import { appointmentCallResults, reminderResults, type Appointment, type CallResult, type ReminderLog, type Vehicle } from '@/lib/types';
import { useApp } from './store';
import { Button, Field, FormError, Modal, useFormRunner } from './ui';

export function CallStatus({ call }: { call?: ReminderLog }) {
  if (!call) return <span className="tag slate">Arama kaydı yok</span>;
  const tone = call.result === 'Ulaşılamadı' || call.result === 'Daha sonra aranacak' ? 'amber' : call.result === 'İstemiyor' ? 'slate' : 'green';
  return <span className={`tag ${tone}`}>{call.result}</span>;
}

export function CallHistory({ calls, showContext = false }: { calls: ReminderLog[]; showContext?: boolean }) {
  const { state } = useApp();
  if (!calls.length) return <p className="small muted">Henüz arama kaydı yok.</p>;

  return <ol className="note-list" aria-label="Arama geçmişi">
    {calls.map(call => {
      const appointment = showContext && state.appointments.find(a => a.id === call.appointmentId);
      const vehicle = showContext && state.vehicles.find(v => v.id === call.vehicleId);
      return <li key={call.id}>
        <div className="row-between wrap">
          <CallStatus call={call} />
          <small className="muted">{call.by} · <time dateTime={call.at}>{fmtDateTime(call.at)}</time></small>
        </div>
        {showContext && <div className="small muted">
          {appointment ? <Link href={detailHref('/randevular', appointment.id)}>Randevu {appointment.no}</Link> : 'Bakım hatırlatması'}
          {vehicle && ` · ${vehicle.plate}`}
        </div>}
        {call.note && <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{call.note}</p>}
        {call.followUpDate && <small className="muted">Geri arama planı · <time dateTime={call.followUpDate}>{fmtDate(call.followUpDate)}</time></small>}
      </li>;
    })}
  </ol>;
}

export function CallLogModal({ vehicle, appointment, calls, onClose }: {
  vehicle: Vehicle;
  appointment?: Appointment;
  calls: ReminderLog[];
  onClose: () => void;
}) {
  const { state, run } = useApp();
  const { busy, error, submit } = useFormRunner();
  const [result, setResult] = useState<CallResult | ''>('');
  const customer = state.customers.find(c => c.id === (appointment?.customerId ?? vehicle.customerId));
  const followUp = result === 'Daha sonra aranacak';
  const noteRequired = !!appointment && !!result && result !== 'Ulaşılamadı';
  const options = appointment ? appointmentCallResults : reminderResults;
  const phone = customer?.phone.replace(/[^\d+]/g, '');

  return <Modal open title="Arama kaydı" sub={[customer?.name, vehicle.plate, appointment?.no].filter(Boolean).join(' · ')} onClose={onClose} width={550}>
    {phone && <p className="small"><a href={`tel:${phone}`}>{customer?.phone}</a></p>}
    <form className="form" onSubmit={event => {
      event.preventDefault();
      if (!result || busy) return;
      const data = new FormData(event.currentTarget);
      const note = String(data.get('note') ?? '');
      const followUpDate = followUp ? String(data.get('followUpDate') ?? '') : undefined;
      submit(() => run((s, a) => logReminder(s, a, {
        vehicleId: vehicle.id, appointmentId: appointment?.id, result, note, followUpDate,
      }), 'Arama kaydı eklendi', appointment?.no ?? vehicle.plate), onClose);
    }}>
      <FormError error={error} />
      <Field label="Arama sonucu">
        <select required value={result} onChange={event => setResult(event.target.value as CallResult)}>
          <option value="" disabled>Sonuç seçin</option>
          {options.map(option => <option key={option}>{option}</option>)}
        </select>
      </Field>
      <Field label={noteRequired ? 'Görüşme notu' : 'Görüşme notu (isteğe bağlı)'}>
        <textarea name="note" rows={3} maxLength={1000} required={noteRequired} minLength={noteRequired ? 3 : undefined}
          placeholder="Ör. Randevu saatini teyit etti." />
      </Field>
      {followUp && <Field label="Geri arama tarihi"><input type="date" name="followUpDate" min={today()} required /></Field>}
      <div className="form-actions"><Button onClick={onClose}>Vazgeç</Button><Button type="submit" variant="primary" disabled={busy}>Aramayı kaydet</Button></div>
    </form>
    {calls.length > 0 && <div className="stack mt">
      <h3 className="mini-head">Önceki aramalar</h3>
      <CallHistory calls={calls} />
    </div>}
  </Modal>;
}
