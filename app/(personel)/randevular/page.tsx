'use client';
import { dayLoad } from '@/lib/capacity';
import type { State } from '@/lib/types';
import { detailHref } from '@/lib/routes';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useApp } from '@/components/store';
import { Button, Card, Empty, KV, Modal, PageHeader, Status } from '@/components/ui';
import { Icon } from '@/components/icons';
import { CarImage, Plate, VehicleCell } from '@/components/vehicle-identity';
import { AppointmentForm, IntakeForm } from '@/components/forms';
import { confirmAppointment, findClash, resourceName, serviceName, setAppointmentStatus } from '@/lib/commands';
import { addDays, fmtDate, fmtDateTime, fmtLongDate, hhmm, minutes, today, weekday } from '@/lib/format';
import type { Appointment } from '@/lib/types';
import styles from './appointments.module.css';

const SLOT = 30, ROW = 44, WEEK_ROW = 100;

export default function AppointmentsPage() {
  const { state, run } = useApp();
  const router = useRouter();
  const [day, setDay] = useState(today());
  const [view, setView] = useState<'week' | 'day'>('week');
  const [showRequests, setShowRequests] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [form, setForm] = useState<null | { preset?: Partial<Appointment>; editing?: Appointment }>(null);
  const [intake, setIntake] = useState<Appointment | null>(null);
  useEffect(() => { const d = new URLSearchParams(location.search).get('tarih'); if (d && /^\d{4}-\d{2}-\d{2}$/.test(d)) setDay(d) }, []);

  const s = state.settings;
  const weekStart = addDays(day, 1 - weekday(day));
  const week = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const start = minutes(s.workStart), end = minutes(s.workEnd);
  const rows = Array.from({ length: (end - start) / SLOT }, (_, i) => start + i * SLOT);
  const resources = s.resources.filter(r => r.active);
  const list = state.appointments.filter(a => a.date === day);
  const placed = list.filter(a => !['İptal', 'Gelmedi', 'Bekliyor'].includes(a.status));
  const requests = state.appointments.filter(a => a.status === 'Bekliyor').sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const closedDay = !s.workDays.includes(weekday(day));
  const inactive = list.filter(a => a.status === 'İptal' || a.status === 'Gelmedi');
  const sel = state.appointments.find(a => a.id === selected);
  const v = (id: string) => state.vehicles.find(x => x.id === id);
  const c = (id: string) => state.customers.find(x => x.id === id);
  const nowMin = (() => { const d = new Date(); return d.getHours() * 60 + d.getMinutes() })();
  const occupancy = resources.map(r => ({ r, used: placed.filter(a => a.resourceId === r.id).reduce((t, a) => t + a.duration, 0) }));
  const capacity = end - start - (minutes(s.breakEnd) - minutes(s.breakStart));

  return <>
    <PageHeader title="Randevu takvimi" sub="Servis planı ve randevu talepleri"
      actions={<Button variant="primary" icon="plus" onClick={() => setForm({ preset: { date: day } })}>Yeni randevu</Button>} />
    <div className="toolbar heb-calendar-toolbar">
      <div className="btn-group" role="group" aria-label="Randevu görünümü">
        <Button variant={!showRequests && view === 'week' ? 'primary' : undefined} aria-pressed={!showRequests && view === 'week'} onClick={() => { setView('week'); setShowRequests(false); }}>Haftalık</Button>
        <Button variant={!showRequests && view === 'day' ? 'primary' : undefined} aria-pressed={!showRequests && view === 'day'} onClick={() => { setView('day'); setShowRequests(false); }}>Günlük</Button>
      </div>
      <Button icon="clipboard" variant={showRequests ? 'primary' : 'default'} aria-pressed={showRequests} onClick={() => setShowRequests(shown => !shown)}>
        Bekleyen talepler <span className={styles.count}>{requests.length}</span>
      </Button>
      {!showRequests && <>
      <div className="btn-group">
        <Button icon="left" aria-label={view === 'week' ? 'Önceki hafta' : 'Önceki gün'} onClick={() => setDay(addDays(day, view === 'week' ? -7 : -1))} />
        <Button onClick={() => setDay(today())} disabled={day === today()}>Bugün</Button>
        <Button icon="right" aria-label={view === 'week' ? 'Sonraki hafta' : 'Sonraki gün'} onClick={() => setDay(addDays(day, view === 'week' ? 7 : 1))} />
      </div>
      <input type="date" value={day} onChange={e => e.target.value && setDay(e.target.value)} aria-label="Tarih seç" className="date-input" />
      <strong className="toolbar-title">{view === 'week' ? `${fmtDate(week[0], { day: 'numeric', month: 'short' })} – ${fmtDate(week[6], { day: 'numeric', month: 'long', year: 'numeric' })}` : fmtLongDate(day)}</strong>
      <div className="toolbar-end legend">
        <span><i className="lg blue" />Onaylı</span><span><i className="lg teal" />Geldi</span><span><i className="lg slate" />İş emri açıldı</span>
      </div>
      </>}
    </div>

    {showRequests ? <Card title="Onay bekleyen talepler">
      {requests.length ? <ul className={styles.requests}>{requests.map(a => {
        const clash = findClash(state, a);
        const vehicle = v(a.vehicleId);
        return <li key={a.id} className={styles.request}>
          <div className={styles.requestHeader}>
            <time dateTime={`${a.date}T${a.time}`}>{fmtDate(a.date, { weekday: 'short', day: 'numeric', month: 'long' })} · <strong>{a.time}</strong></time>
            <span className="mono">{a.no}</span>
          </div>
          <div className={styles.vehicle}>
            {vehicle && <div className={styles.art}><CarImage vehicle={vehicle} swatch={false} /></div>}
            <div>
              <h3>{vehicle ? `${vehicle.brand} ${vehicle.model}` : 'Araç bilgisi yok'}</h3>
              {vehicle && <Plate value={vehicle.plate} size="sm" />}
            </div>
          </div>
          <dl className={styles.details}>
            <div><dt>Müşteri</dt><dd>{c(a.customerId)?.name ?? '—'}</dd></div>
            <div><dt>Hizmet</dt><dd>{serviceName(state, a.serviceId)}</dd></div>
            <div><dt>Alan</dt><dd>{resourceName(state, a.resourceId)}</dd></div>
            <div><dt>Talep</dt><dd>{a.source} · {a.createdBy}</dd></div>
          </dl>
          {a.earlierReason && <p className="small"><strong>Daha erken randevu talebi</strong><br />{a.earlierReason}</p>}
          {clash && <p className={styles.clash}><Icon name="alert" size={14} />{clash.no} ile çakışıyor</p>}
          <div className={styles.actions}>
            <Button size="sm" variant="primary" disabled={!!clash} onClick={() => run((s, ac) => confirmAppointment(s, ac, a.id), `${a.no} randevusu onaylandı`, a.no)}>Onayla</Button>
            <Button size="sm" onClick={() => setForm({ editing: a })}>Saat değiştir</Button>
            <Button size="sm" variant="ghost" onClick={() => { if (confirm(`${a.no} talebi iptal edilsin mi?`)) run((s, ac) => setAppointmentStatus(s, ac, a.id, 'İptal'), `${a.no} talebi iptal edildi`, a.no) }}>İptal</Button>
            <Button size="sm" variant="link" onClick={() => { setDay(a.date); setSelected(a.id); setShowRequests(false); }}>Takvimde aç</Button>
          </div>
        </li>;
      })}</ul> : <Empty icon="check" title="Bekleyen talep yok" />}
    </Card> : <div className={sel || inactive.length ? 'schedule-layout' : styles.fullCalendar}>
      <Card flush className="schedule-card heb-calendar">
        {view === 'week' ? <div className="heb-week-scroll"><div className="heb-week-grid" style={{ gridTemplateColumns: '68px repeat(7, minmax(150px, 1fr))' }}>
          <div className="heb-week-corner">SAAT</div>
          {week.map(date => <button key={date} className={`heb-week-head ${date === today() ? 'is-today' : ''} ${date === day ? 'is-selected' : ''}`} onClick={() => { setDay(date); setView('day') }} aria-label={`${fmtLongDate(date)}, günlük görünümü aç`}>
            <span>{fmtDate(date, { weekday: 'long' })}</span><strong>{fmtDate(date, { day: '2-digit', month: 'short' })}</strong><small>{!s.workDays.includes(weekday(date)) ? 'Servis kapalı' : <CapacityBadge state={state} date={date}/>}</small>
          </button>)}
          <div className="heb-week-times">{rows.map(m => <span key={m} style={{ height: WEEK_ROW }}>{hhmm(m)}</span>)}</div>
          {week.map(date => {
            const isClosed = !s.workDays.includes(weekday(date));
            return <div key={date} className={`heb-week-day ${isClosed ? 'is-closed' : ''}`} style={{ height: rows.length * WEEK_ROW }}>
              {rows.map(m => {
                const inBreak = m >= minutes(s.breakStart) && m < minutes(s.breakEnd);
                const past = new Date(`${date}T${hhmm(m)}:00+03:00`).getTime() < Date.now();
                const events = state.appointments.filter(a => a.date === date && minutes(a.time) >= m && minutes(a.time) < m + SLOT && !['İptal', 'Gelmedi', 'Bekliyor'].includes(a.status));
                return <div className={`heb-week-slot ${inBreak ? 'is-break' : ''}`} key={m} style={{ height: WEEK_ROW }}>
                  <button className="heb-week-add" disabled={isClosed || inBreak || past || !resources.length} aria-label={`${fmtLongDate(date)} ${hhmm(m)} için randevu oluştur`} onClick={() => setForm({ preset: { date, time: hhmm(m), resourceId: resources[0]?.id } })}>{inBreak && m === minutes(s.breakStart) ? 'Öğle arası' : ''}</button>
                  {events.map(a => <button key={a.id} className={`heb-week-event ${a.status === 'Geldi' ? 'teal' : a.status === 'İş emri açıldı' ? 'slate' : 'blue'} ${selected === a.id ? 'sel' : ''}`} onClick={() => { setSelected(a.id); setDay(date) }}>
                    <span>{a.time}–{hhmm(minutes(a.time) + a.duration)}</span><strong>{v(a.vehicleId)?.plate ?? a.no}</strong><small>{resourceName(state, a.resourceId)} · {serviceName(state, a.serviceId)}</small>
                  </button>)}
                </div>;
              })}
            </div>;
          })}
        </div></div> : <>
        <div className="heb-day-title"><strong>{fmtLongDate(day)}</strong><span><CapacityBadge state={state} date={day}/></span></div>
        {closedDay ? <Empty icon="calendar" title="Servis bu gün kapalı">Çalışma günleri ayarlardan değiştirilebilir.</Empty> :
          <div className="schedule-scroll">
            <div className="schedule" style={{ gridTemplateColumns: `68px repeat(${resources.length}, minmax(150px, 1fr))` }}>
              <div className="sch-corner" />
              {occupancy.map(({ r, used }) => <div key={r.id} className="sch-head"><strong>{r.name}</strong><small>Doluluk %{Math.round(used / capacity * 100)}</small></div>)}
              <div className="sch-times">{rows.map(m => <span key={m} style={{ height: ROW }}>{hhmm(m)}</span>)}</div>
              {resources.map(r => <div key={r.id} className="sch-col" style={{ height: rows.length * ROW }}>
                {rows.map(m => {
                  const inBreak = m >= minutes(s.breakStart) && m < minutes(s.breakEnd);
                  const past = new Date(`${day}T${hhmm(m)}:00+03:00`).getTime() < Date.now();
                  return <button key={m} className={'sch-slot ' + (inBreak ? 'break' : '') + (past ? ' past' : '')} style={{ height: ROW }} disabled={inBreak || past}
                    aria-label={`${r.name} ${hhmm(m)} için randevu oluştur`} onClick={() => setForm({ preset: { date: day, time: hhmm(m), resourceId: r.id } })}>{inBreak && m === minutes(s.breakStart) ? 'Öğle arası' : ''}</button>;
                })}
                {placed.filter(a => a.resourceId === r.id).map(a => {
                  const top = (minutes(a.time) - start) / SLOT * ROW, h = a.duration / SLOT * ROW;
                  const veh = v(a.vehicleId);
                  return <button key={a.id} className={'sch-item ' + (a.status === 'Onaylı' ? 'blue' : a.status === 'Geldi' ? 'teal' : 'slate') + (selected === a.id ? ' sel' : '')} style={{ top: top + 2, height: h - 4 }} onClick={() => setSelected(a.id)}>
                    <span className="sch-time">{a.time}–{hhmm(minutes(a.time) + a.duration)}</span>
                    <strong>{veh ? veh.plate.replace(/^(\d{2})([A-ZÇĞİÖŞÜ]+)(\d+)$/, '$1 $2 $3') : ''}</strong>
                    {h > 50 && <span>{serviceName(state, a.serviceId)}</span>}
                    {h > 80 && <span className="muted">{c(a.customerId)?.name}</span>}
                  </button>;
                })}
                {day === today() && nowMin > start && nowMin < end && <div className="sch-now" style={{ top: (nowMin - start) / SLOT * ROW }} />}
              </div>)}
            </div>
          </div>}</>}
      </Card>

      {(sel || !!inactive.length) && <div className={`schedule-side ${sel ? styles.selectedDetails : ''}`}>
        {sel ? <AppointmentDetail a={sel} onClose={() => setSelected(null)} onEdit={() => setForm({ editing: sel })} onIntake={() => setIntake(sel)} /> : null}
        {!!inactive.length && <Card title="İptal / gelmedi" flush>
          <ul className="req-list compact">{inactive.map(a => <li key={a.id}><span className="mono">{a.time}</span> <Plate value={v(a.vehicleId)?.plate ?? ''} size="sm" /> <Status value={a.status} /></li>)}</ul>
        </Card>}
      </div>}
    </div>}

    {form && <AppointmentForm open onClose={() => setForm(null)} preset={form.preset} editing={form.editing} />}
    {intake && <IntakeForm open appointment={intake} onClose={() => setIntake(null)} onDone={id => router.push(detailHref('/is-emirleri/detay', id))} />}
  </>;
}

function AppointmentDetail({ a, onClose, onEdit, onIntake }: { a: Appointment; onClose: () => void; onEdit: () => void; onIntake: () => void }) {
  const { state, run } = useApp();
  const [confirmNoShow, setConfirmNoShow] = useState(false);
  const veh = state.vehicles.find(x => x.id === a.vehicleId), cus = state.customers.find(x => x.id === a.customerId);
  const job = state.jobs.find(j => j.appointmentId === a.id);
  return <Card title={<>Randevu <span className="mono">{a.no}</span></>} actions={<button className="icon-btn" aria-label="Kapat" onClick={onClose}><Icon name="x" size={15} /></button>}>
    <div className="stack">
      <div className="row-between"><VehicleCell vehicle={veh} /><Status value={a.status} /></div>
      <KV items={[['Müşteri', cus ? <Link href={detailHref('/musteriler/detay', cus.id)}>{cus.name}</Link> : '—'], ['Telefon', cus?.phone ?? '—'], ['Hizmet', serviceName(state, a.serviceId)], ['Alan', resourceName(state, a.resourceId)], ['Zaman', `${fmtDate(a.date)} ${a.time} · ${a.duration} dk`], ['Kanal', a.source], ['Oluşturan', `${a.createdBy} · ${fmtDateTime(a.createdAt)}`]]} />
      {a.earlierReason && <div className="banner warn"><span><strong>Daha erken randevu talebi.</strong> {a.earlierReason}</span></div>}
      {a.note && <p className="quote">{a.note}</p>}
      <div className="btn-row">
        {a.status === 'Bekliyor' && <Button variant="primary" onClick={() => run((s, ac) => confirmAppointment(s, ac, a.id), `${a.no} onaylandı`, a.no)}>Onayla</Button>}
        {a.status === 'Onaylı' && <>
          <Button variant="primary" icon="clipboard" onClick={onIntake}>Araç geldi · kabul</Button>
          <Button onClick={() => setConfirmNoShow(true)}>Gelmedi</Button>
        </>}
        {['Bekliyor', 'Onaylı'].includes(a.status) && <>
          <Button icon="edit" onClick={onEdit}>Değiştir</Button>
          <Button variant="ghost" onClick={() => { if (confirm('Randevu iptal edilsin mi?')) run((s, ac) => setAppointmentStatus(s, ac, a.id, 'İptal'), `${a.no} iptal edildi`, a.no) }}>İptal et</Button>
        </>}
        {job && <Link className="btn" href={detailHref('/is-emirleri/detay', job.id)}>İş emri {job.no}</Link>}
      </div>
    </div>
    <Modal open={confirmNoShow} onClose={() => setConfirmNoShow(false)} title="Gelmedi olarak işaretle" width={420}
      footer={<><Button onClick={() => setConfirmNoShow(false)}>Vazgeç</Button><Button variant="danger" onClick={() => { run((s, ac) => setAppointmentStatus(s, ac, a.id, 'Gelmedi'), `${a.no} gelmedi olarak işaretlendi`, a.no); setConfirmNoShow(false) }}>Gelmedi</Button></>}>
      <p>Randevu kapasitesi serbest bırakılır ve müşteri geçmişine “gelmedi” olarak işlenir.</p>
    </Modal>
  </Card>;
}

function CapacityBadge({state,date}:{state:State;date:string}) {
 const load=dayLoad(state,date);
 return <span style={{color:load.full?'var(--bad)':load.used/load.limit>=.8?'var(--warn)':'var(--muted)'}}>{load.used}/{load.limit}</span>;
}
