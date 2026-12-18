'use client';
import { useState } from 'react';
import { can, recordInspectionRepair, recordInspectionRepairWithParts, stockBalance } from '@/lib/commands';
import { fmtDateTime, parseQty, qtyText, uid } from '@/lib/format';
import { inspectionIssue, inspectionPending, type Inspection, type Job } from '@/lib/types';
import {WorklistAssistant} from './worklist-assistant';
import { FormAssistant } from './form-assistant';
import { InspectionPhoto } from './inspection-photo';
import { Icon } from './icons';
import { useApp } from './store';
import { Button, Card, Empty, Field, FormError, Status, useFormRunner } from './ui';
import styles from './inspection-repairs.module.css';

export function InspectionRepairs({ job, selectedId, onSelect, onOpenChecklist }: {
  job: Job;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onOpenChecklist: () => void;
}) {
  const { actor } = useApp();
  const findings = job.inspections.filter(inspection => inspectionIssue(inspection) || inspection.repair);
  const selected = findings.find(inspection => inspection.id === selectedId)
    ?? findings.find(inspection => !inspection.repair?.verification) ?? findings[0];
  const writable = can(actor, 'inspection.write') && !['Teslim edildi', 'İptal'].includes(job.status);

  if (!selected) {
    const pending = job.inspections.filter(inspectionPending).length;
    return <Card title="Onarım ve son kontrol"><Empty icon="wrench" title={pending ? `${pending} kontrol sonucu bekleniyor` : 'Onarıma uygun bulgu yok'}>
      Takip veya müdahale gerektiren bir muayene sonucu kaydedildiğinde onarımı burada girebilirsiniz.
      <div className="mt"><Button size="sm" onClick={onOpenChecklist}>Kontrol listesine git</Button></div>
    </Empty></Card>;
  }

  return <div className="stack">{writable && <WorklistAssistant job={job}/>}<div className={styles.layout}>
    <Card title="Onarım ve takip" sub={`${job.inspections.length} kontrol noktası · ${job.inspections.filter(i=>i.repair).length} yapılan onarım. Her kontrolde tamir gerekmez.`} flush>
      <ul className={styles.findings}>
        {findings.map(inspection => <li key={inspection.id}>
          <button type="button" aria-pressed={inspection.id === selected.id} onClick={() => onSelect(inspection.id)}>
            <span><strong>{inspection.item}</strong><small>{inspection.repair?.verification ? 'Son kontrolde doğrulandı' : inspection.repair ? 'Son kontrol bekliyor' : 'Onarım kaydı yok'}</small></span>
            <Icon name="right" size={15} />
          </button>
        </li>)}
      </ul>
    </Card>
    <Card title={selected.item} actions={<Status value={inspectionPending(selected) ? 'Kontrol bekliyor' : selected.result} />}>
      <InspectionPhoto id={selected.id} hasPhoto={!!selected.photoPath} writable={writable}/>
      <ol className={styles.steps}>
        <li>
          <span className={styles.stepIcon}><Icon name="clipboard" size={16} /></span>
          <div>
            {inspectionPending(selected)
              ? <><h3>Muayene sonucu bekleniyor</h3><p className="small muted">Teknisyenin sonucunu kontrol listesinden kaydedin.</p></>
              : <WorkRecord title="Muayene bulgusu" record={selected} />}
            {selected.actionNote && <p className="small">Kontrol sırasında yapılan işlem: {selected.actionNote}</p>}
          </div>
        </li>
        <li>
          <span className={styles.stepIcon}><Icon name={selected.repair ? 'check' : 'wrench'} size={16} /></span>
          {selected.repair ? <div>
            <WorkRecord title="Onarıldı" record={selected.repair} />
            {!!selected.repair.parts?.length && <ul className={styles.usedParts} aria-label="Stoktan düşülen parçalar">
              {selected.repair.parts.map(part => <li key={part.itemId}>
                <span>{part.name} <small className="muted mono">{part.code}</small></span>
                <strong>{qtyText(part.quantity)} {part.unit}</strong>
              </li>)}
            </ul>}
          </div> : <div>
            <h3>Onarım kaydı</h3><p className="small muted">Aşamayı Son kontrol olarak değiştirmek onarım kaydı oluşturmaz. Yapılan işlemi aşağıdan ayrıca kaydedin.</p>
            {writable ? <WorkForm key={selected.id + '-repair'} job={job} inspection={selected} step="repair" />
              : <p className="muted small">Onarım kaydı yok.</p>}
          </div>}
        </li>
        <li>
          <span className={styles.stepIcon}><Icon name="check" size={16} /></span>
          {selected.repair?.verification ? <WorkRecord title="Son kontrolde doğrulandı" record={selected.repair.verification} /> : <div>
            <h3>Son kontrol</h3>
            {writable && selected.repair && !inspectionPending(selected) ? <WorkForm key={selected.id + '-verify'} job={job} inspection={selected} step="verify" />
              : <p className="muted small">{writable ? (inspectionPending(selected) ? 'Önce muayene sonucunu kaydedin.' : 'Onarım kaydedildikten sonra son kontrol eklenebilir.') : 'Son kontrol kaydı yok.'}</p>}
          </div>}
        </li>
      </ol>
    </Card>
  </div></div>;
}

function WorkRecord({ title, record }: { title: string; record: { note: string; by: string; at: string } }) {
  return <div>
    <h3>{title}</h3>
    {record.note && <p>{record.note}</p>}
    <small className="muted">{record.by} · <time dateTime={record.at}>{fmtDateTime(record.at)}</time></small>
  </div>;
}

function WorkForm({ job, inspection, step }: { job: Job; inspection: Inspection; step: 'repair' | 'verify' }) {
  const { state, run } = useApp();
  const { error, busy, submit } = useFormRunner();
  const [note, setNote] = useState('');
  const [parts, setParts] = useState<{ key: string; itemId: string; quantity: string }[]>([]);
  const repair = step === 'repair';
  const available = state.repairStock ?? (state.stockItems ?? []).filter(item => item.active)
    .map(item => ({ ...item, balance: stockBalance(state, item.id) }));
  const canAddPart = parts.length < 20 && parts.every(part => part.itemId) &&
    available.some(item => item.balance > 0 && !parts.some(part => part.itemId === item.id));

  return <form className={styles.form} onSubmit={e => {
    e.preventDefault();
    if (busy) return;
    submit(() => {
      if (!repair) return run((state, actor) => recordInspectionRepair(state, actor, job.id, inspection.id, 'verify', note), 'Bulgu son kontrolde doğrulandı', job.no);
      const used = parts.map(p => ({ itemId: p.itemId, quantity: parseQty(p.quantity) }));
      return run((state, actor) => recordInspectionRepairWithParts(state, actor, job.id, inspection.id, note, used), 'Bulgu onarımı kaydedildi', job.no);
    });
  }}>
    <FormError error={error} />
    <Field label={repair ? 'Yapılan işlem' : 'Yapılan kontrol ve sonucu'}>
      <textarea name="note" rows={3} required minLength={3} maxLength={300} value={note} onChange={e => setNote(e.target.value)}
        placeholder={repair ? 'Ör. Ön fren balataları değiştirildi.' : 'Ör. Son kontrolde fren sesi tekrarlanmadı.'} />
    </Field>
    <FormAssistant mode={step} current={{ note, parts: parts.map(p => ({ itemId: p.itemId, quantity: Number(p.quantity.replace(',', '.')) })) }}
      context={{ jobId: job.id, inspectionId: inspection.id }} onApply={draft => {
        if (typeof draft.note === 'string') setNote(draft.note);
        if (repair && Array.isArray(draft.parts)) setParts(draft.parts.map(part => ({ key: uid(), itemId: String(part.itemId), quantity: String(part.quantity) })));
      }} placeholder={repair ? 'Ör. Ön balatalar değiştirildi; stoktaki balata kodunu ve kullanılan miktarı da yazabilirsiniz.' : 'Ör. Fren sistemi yol testinde kontrol edildi, ses tekrarlanmadı.'} />
    {repair && <fieldset className={styles.parts}>
      <legend>Kullanılan parçalar</legend>
      <p className="small muted">{available.some(item => item.balance > 0) ? 'Seçilen miktarlar onarım kaydedildiğinde stoktan düşülür.' : 'Kullanılabilir stok yok.'}</p>
      {parts.map(part => {
        const item = available.find(row => row.id === part.itemId);
        return <div key={part.key} className={styles.partRow}>
          <Field label="Stok kartı">
            <select required value={part.itemId} onChange={e => setParts(rows => rows.map(row => row.key === part.key ? { ...row, itemId: e.target.value } : row))}>
              <option value="" disabled>Parça seçin</option>
              {available.filter(row => row.id === part.itemId || !parts.some(p => p.itemId === row.id)).map(row =>
                <option key={row.id} value={row.id} disabled={row.balance <= 0}>{row.code} · {row.name} · {qtyText(row.balance)} {row.unit}</option>)}
            </select>
          </Field>
          <Field label={item ? `Miktar (${item.unit})` : 'Miktar'}>
            <input required inputMode="decimal" value={part.quantity} onChange={e => setParts(rows => rows.map(row => row.key === part.key ? { ...row, quantity: e.target.value } : row))} />
          </Field>
          <Button variant="ghost" icon="x" aria-label={item ? `${item.name} parçasını kaldır` : 'Parça satırını kaldır'} onClick={() => setParts(rows => rows.filter(row => row.key !== part.key))} />
        </div>;
      })}
      {canAddPart && <Button size="sm" icon="plus" onClick={() => setParts(rows => [...rows, { key: uid(), itemId: '', quantity: '1' }])}>Stoktan parça ekle</Button>}
    </fieldset>}
    <div className={styles.actions}>
      <small className="muted">Onarım ve son kontrol açıklamaları müşteri raporuna otomatik eklenir.</small>
      <Button type="submit" variant="primary" disabled={busy || note.trim().length < 3}>
        {repair ? 'Onarımı kaydet' : 'Son kontrolü doğrula'}
      </Button>
    </div>
  </form>;
}
