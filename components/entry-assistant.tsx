'use client';
import { useId, useState } from 'react';
import { inspectionResults, type InspectionResult } from '@/lib/types';
import { Button, Field, FormError } from './ui';

type Draft = { item: string; note: string; result: InspectionResult | null };

export function EntryAssistant({ mode, currentText, onAccept }: {
  mode: 'inspection' | 'intake';
  currentText: string;
  onAccept: (draft: Draft) => void;
}) {
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [applied, setApplied] = useState(false);

  function close() {
    setOpen(false);
    setDraft(null);
    setError('');
  }

  async function suggest() {
    setBusy(true);
    setDraft(null);
    setError('');
    try {
      const response = await fetch('/api/ai/assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ task: 'entry-draft', mode, text }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || typeof data?.item !== 'string' || typeof data?.note !== 'string') {
        setError(data?.error || 'Taslak alınamadı. Formu elle doldurabilirsiniz.');
        return;
      }
      const result = mode === 'inspection'
        ? inspectionResults.find(value => value === data.result) ?? 'Takip edilmeli'
        : null;
      setDraft({ item: data.item, note: data.note, result });
    } catch {
      setError('Taslak alınamadı. Formu elle doldurabilirsiniz.');
    } finally {
      setBusy(false);
    }
  }

  return <div>
    <Button size="sm" icon="chat" aria-expanded={open} aria-controls={panelId} disabled={busy} onClick={() => {
      if (open) { close(); return; }
      setText(currentText.slice(0, 800));
      setApplied(false);
      setOpen(true);
    }}>Yapay zekâ ile yaz</Button>
    {applied && <p className="small muted" role="status">Taslak forma eklendi. Alanları düzenleyebilirsiniz.</p>}
    <div id={panelId} hidden={!open}>
      {open && <div className="ai-panel">
        <Field label="Gözleminizi kendi cümlelerinizle yazın">
          <textarea rows={2} maxLength={800} value={text} disabled={busy} placeholder="Ör. Fren yapınca bir ses geliyor, parçanın adını bilmiyorum."
            onChange={e => { setText(e.target.value); setDraft(null); setError(''); }} />
        </Field>
        <div>
          <Button size="sm" disabled={busy || text.trim().length < 5} onClick={suggest}>{busy ? 'Taslak hazırlanıyor…' : 'Taslak oluştur'}</Button>
        </div>
        <FormError error={error} />
        {draft && <div className="stack" aria-live="polite">
          {mode === 'inspection' && <p className="small"><strong>Kontrol maddesi</strong><br />{draft.item}</p>}
          <p className="small"><strong>{mode === 'inspection' ? 'Ölçüm / açıklama' : 'Müşteri şikâyeti / talebi'}</strong><br />{draft.note}</p>
          {draft.result && <p className="small"><strong>Önerilen sonuç</strong><br />{draft.result}</p>}
          <div className="form-actions">
            <Button size="sm" variant="primary" onClick={() => { onAccept(draft); close(); setApplied(true); }}>Kabul et ve doldur</Button>
            <Button size="sm" variant="ghost" onClick={close}>Vazgeç</Button>
          </div>
        </div>}
      </div>}
    </div>
  </div>;
}
