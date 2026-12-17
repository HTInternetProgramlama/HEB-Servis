'use client';
import { useState } from 'react';
import { useApp } from './store';
import { Button, Card, Field, FormError, KV, Modal, useFormRunner } from './ui';
import { approvedEstimate, can, insuranceBalances, saveInsuranceClaim } from '@/lib/commands';
import { money, moneyInput, parseMoney, today } from '@/lib/format';
import { insuranceDocuments, insuranceKinds, insuranceStatuses, type InsuranceInput, type Job } from '@/lib/types';
import { FormAssistant } from './form-assistant';

export function InsuranceSummary({ job }: { job: Job }) {
  const claim = job.insurance;
  if (!claim) return null;
  const sums = insuranceBalances(job);
  return <div className="stack">
    <KV items={[[ 'Ödeme kapsamı', claim.kind ], ['Sigorta şirketi', claim.insurer], ['Dosya durumu', claim.status]]} />
    {claim.status === 'Onaylandı' ? <>
      <dl className="sum">
        <div><dt>Şirketin onayladığı pay</dt><dd>{money(sums.insuranceShare)}</dd></div>
        <div><dt>Müşteri payı</dt><dd>{money(sums.customerShare)}</dd></div>
        <div><dt>Sigortadan tahsil edilen</dt><dd>{money(sums.insurancePaid)}</dd></div>
        <div><dt>Sigortadan kalan</dt><dd>{money(sums.insuranceRemaining)}</dd></div>
        <div className="total"><dt>Müşteriden kalan</dt><dd>{money(sums.customerRemaining)}</dd></div>
      </dl>
      <p className="small muted">Müşteri payına muafiyet ve kapsam dışı işlemler dahil olabilir. Şirket onayı, tahsilat yerine geçmez.</p>
      {sums.needsReview && <div className="banner warn" role="status">Servis teklifinin sürümü değişti. Sigorta payı için şirket onayı yeniden teyit edilmeli.</div>}
    </> : <p className="small muted">{['Reddedildi', 'İptal edildi'].includes(claim.status) ? 'Dosyada onaylı sigorta katkısı yok; kalan servis tutarı müşteri tarafından karşılanır.' : 'Sigorta payı henüz kesinleşmedi. Müşteri ve şirket payları, servis teklifi ve şirket onayından sonra netleşir.'}</p>}
  </div>;
}

export function InsurancePanel({ job }: { job: Job }) {
  const { actor } = useApp();
  const [editing, setEditing] = useState(false);
  if (!can(actor, 'payment.read')) return null;
  const claim = job.insurance;
  return <>
    <Card title="Sigorta / kasko dosyası" sub="Hasar dosyası, şirket onayı ve ödeme paylaşımı"
      actions={can(actor, 'payment.write') && job.status !== 'İptal' && <Button size="sm" onClick={() => setEditing(true)}>{claim ? 'Dosyayı düzenle' : 'Hasar dosyası aç'}</Button>}>
      {claim ? <>
        <InsuranceSummary job={job} />
        <KV items={[[ 'Poliçe no', claim.policyNo || '—' ], ['Hasar dosya no', claim.claimNo || '—'], ['Hasar tarihi', claim.incidentDate || '—'], ['Eksper', claim.expert || '—'], ['Şirket onay referansı', claim.approvalReference || '—']]} />
        <div><h3 className="mini-head">Teslim alınan evraklar</h3><p className="small">{claim.documents.length ? claim.documents.join(' · ') : 'Henüz evrak kaydı yok.'}</p></div>
        {claim.note && <p className="small">{claim.note}</p>}
      </> : <p className="muted">Bu iş emri müşteri ödemeli. Hasar onarımı sigorta veya kaskodan karşılanacaksa dosya açabilirsiniz.</p>}
      <p className="small muted mt">Rutin bakım otomatik olarak sigorta kapsamında sayılmaz. Kapsam ve ödeme, poliçeye ve şirketin verdiği onaya göre kaydedilir.</p>
    </Card>
    {editing && <InsuranceForm key={claim?.updatedAt ?? 'new'} job={job} onClose={() => setEditing(false)} />}
  </>;
}

function InsuranceForm({ job, onClose }: { job: Job; onClose: () => void }) {
  const { run } = useApp();
  const { busy, error, submit } = useFormRunner();
  const claim = job.insurance;
  const [status, setStatus] = useState<InsuranceInput['status']>(claim?.status ?? 'Dosya hazırlanıyor');
  const [amount, setAmount] = useState(moneyInput(claim?.approvedAmount ?? 0));
  const [documents, setDocuments] = useState(claim?.documents ?? []);
  const approved = status === 'Onaylandı';
  return <Modal open title={claim ? 'Sigorta dosyasını düzenle' : 'Hasar dosyası aç'} sub={job.no} onClose={onClose} width={720}>
    <form className="form" onSubmit={event => {
      event.preventDefault(); const data = new FormData(event.currentTarget);
      const text = (key: string) => String(data.get(key) ?? '');
      void submit(() => {
        const input: InsuranceInput = { kind: text('kind') as InsuranceInput['kind'], status, insurer: text('insurer'), policyNo: text('policyNo'), claimNo: text('claimNo'), incidentDate: text('incidentDate'), expert: text('expert'), approvalReference: text('approvalReference'), approvedAmount: approved ? parseMoney(amount) : 0, documents, note: text('note') };
        return run((s, a) => saveInsuranceClaim(s, a, job.id, input), 'Sigorta / kasko dosyası güncellendi', job.no);
      }, onClose);
    }}>
      <FormError error={error} />
      <FormAssistant mode="insurance" context={{ jobId: job.id }} current={{ status, documents, approvedAmount: Number(amount.replace(/\./g, '').replace(',', '.')) || 0 }} onApply={draft => {
        if (typeof draft.status === 'string' && (insuranceStatuses as readonly string[]).includes(draft.status)) setStatus(draft.status as InsuranceInput['status']);
        if (typeof draft.approvedAmount === 'number') setAmount(moneyInput(Math.round(draft.approvedAmount * 100)));
        if (Array.isArray(draft.documents)) setDocuments(draft.documents as string[]);
      }} placeholder="Ör. Kasko, Sunum Sigorta; dosya DEMO-101. Eksper raporu bekleniyor, ruhsat ve tutanak alındı. Muafiyet açıklamasını da yaz." />
      <div className="grid-2">
        <Field label="Dosya türü"><select name="kind" defaultValue={claim?.kind ?? 'Kasko'}>{insuranceKinds.map(kind => <option key={kind}>{kind}</option>)}</select></Field>
        <Field label="Dosya durumu"><select value={status} onChange={e => { setStatus(e.target.value as InsuranceInput['status']); if (e.target.value !== 'Onaylandı') setAmount('0'); }}>{insuranceStatuses.map(value => <option key={value}>{value}</option>)}</select></Field>
        <Field label="Sigorta şirketi"><input name="insurer" required minLength={2} maxLength={100} defaultValue={claim?.insurer} placeholder="Şirket adı" /></Field>
        <Field label="Poliçe numarası"><input name="policyNo" maxLength={100} defaultValue={claim?.policyNo} /></Field>
        <Field label="Hasar dosya numarası"><input name="claimNo" required={approved} maxLength={100} defaultValue={claim?.claimNo} /></Field>
        <Field label="Hasar tarihi"><input name="incidentDate" type="date" max={today()} defaultValue={claim?.incidentDate} /></Field>
        <Field label="Eksper / ekspertiz firması"><input name="expert" maxLength={100} defaultValue={claim?.expert} /></Field>
        <Field label="Şirket onay referansı" hint="Şirketten alınan yazılı onayın referansı"><input name="approvalReference" required={approved} maxLength={100} defaultValue={claim?.approvalReference} /></Field>
        {approved && <Field label="Şirketin onayladığı tutar (₺)" hint={approvedEstimate(job) ? 'KDV dahil tutarı girin. Kalan fark müşteri payıdır.' : 'Önce servis teklifinin müşteri onayı kaydedilmeli.'} wide>
          <input inputMode="decimal" required value={amount} onChange={e => setAmount(e.target.value)} />
        </Field>}
        <div className="field wide"><span className="field-label">Teslim alınan evraklar</span><div className="stack">{insuranceDocuments.map(document => <label className="check" key={document}>
          <input type="checkbox" checked={documents.includes(document)} onChange={e => setDocuments(current => e.target.checked ? [...current, document] : current.filter(value => value !== document))} />{document}
        </label>)}</div><small className="field-hint">Dosyaya göre istenen evrakları takip edin; bu liste belge yüklemez.</small></div>
        <Field label="Muafiyet / kapsam dışı işlemler / dosya notu" wide><textarea name="note" rows={3} maxLength={600} required={['Reddedildi', 'İptal edildi'].includes(status)} defaultValue={claim?.note} placeholder="Ör. 2.000 ₺ muafiyet müşteriye ait; tampon onarımı şirketçe onaylandı." /></Field>
      </div>
      <p className="form-note">Şirket onayı tahsilat değildir. Ödeme servise ulaştığında Tahsilat bölümünde ayrıca kaydedin.</p>
      <div className="form-actions"><Button onClick={onClose}>Vazgeç</Button><button className="btn primary" disabled={busy}>{busy ? 'Kaydediliyor…' : 'Dosyayı kaydet'}</button></div>
    </form>
  </Modal>;
}
