'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { draftSummary, formFields, formIssues, formLabels, type FormContext, type FormDraft, type FormMode, type FormValues } from '@/lib/form-assistant';
import { useApp } from './store';
import { Button, Field, FormError } from './ui';
import styles from './form-assistant.module.css';
import { parseMoney } from '@/lib/format';

function readForm(form: HTMLFormElement | null, mode: FormMode, current: FormValues): FormValues {
  if (!form) return current;
  const data = new FormData(form), values: FormValues = {};
  for (const [key, field] of Object.entries(formFields[mode])) {
    if (!form.elements.namedItem(key)) continue;
    if (field.type === 'boolean') values[key] = data.has(key);
    else if (data.has(key)) {
      const value = data.get(key);
      if (field.type === 'number' && typeof value === 'string' && value !== '') { try { values[key] = parseMoney(value) / 100; } catch { values[key] = value; } }
      else values[key] = value;
    }
  }
  return { ...values, ...current };
}

/** React kontrollü alanlar onApply ile; standart HTML alanları normal DOM değerleriyle güncellenir. Kaydetme çağrısı yapmaz. */
export function FormAssistant({ mode, current = {}, context = {}, onApply, placeholder, disabled = false }: {
  mode: FormMode; current?: FormValues; context?: FormContext; onApply?: (values: FormValues) => void;
  placeholder?: string; disabled?: boolean;
}) {
  const id = useId(), root = useRef<HTMLDivElement>(null);
  const live = useRef({ current, context, onApply }); live.current = { current, context, onApply };
  const { state } = useApp();
  const [open, setOpen] = useState(false), [text, setText] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [draft, setDraft] = useState<FormDraft>(), [applied, setApplied] = useState(false);
  const [messages, setMessages] = useState<{ role: 'user' | 'assistant'; text: string }[]>([]);
  const [check, setCheck] = useState<ReturnType<typeof formIssues>>();
  const requestNo = useRef(0), abort = useRef<AbortController | null>(null);
  const applyingContext = useRef<string | null>(null);
  const draftBase = useRef<FormValues>({});
  const contextKey = JSON.stringify(context);
  const currentKey = JSON.stringify(current);

  useEffect(() => {
    if (applyingContext.current === contextKey) { applyingContext.current = null; return; }
    requestNo.current++; abort.current?.abort(); setDraft(undefined); setCheck(undefined); setApplied(false); setMessages([]); setError(''); setBusy(false);
  }, [mode, contextKey]);
  useEffect(() => () => { requestNo.current++; abort.current?.abort(); }, []);
  useEffect(() => {
    if (!applied) return;
    const frame = requestAnimationFrame(() => setCheck(formIssues(mode, readForm(root.current?.closest('form') ?? null, mode, live.current.current))));
    return () => cancelAnimationFrame(frame);
  }, [applied, currentKey, mode]);
  useEffect(() => {
    const form = root.current?.closest('form'); if (!form || !draft) return;
    const refresh = () => requestAnimationFrame(() => setCheck(formIssues(mode, readForm(form, mode, live.current.current))));
    form.addEventListener('input', refresh); form.addEventListener('change', refresh);
    return () => { form.removeEventListener('input', refresh); form.removeEventListener('change', refresh); };
  }, [draft, mode]);

  async function ask() {
    if (busy || text.trim().length < 2 || disabled) return;
    const number = ++requestNo.current;
    abort.current?.abort(); abort.current = new AbortController();
    const controller = abort.current;
    const source = text.trim(), form = root.current?.closest('form') ?? null;
    const formValues = readForm(form, mode, live.current.current), requestedValues = {...formValues};
    if(draft) for(const [key,value] of Object.entries(draft.values)) {
      if(JSON.stringify(formValues[key]??'')===JSON.stringify(draftBase.current[key]??''))requestedValues[key]=value;
    }
    const requestedContext = JSON.stringify(live.current.context);
    setBusy(true); setError(''); setApplied(false);
    try {
      const response = await fetch('/api/ai/assist', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: controller.signal,
        body: JSON.stringify({ task: 'form-draft', mode, current: requestedValues, context: live.current.context, text: source, history: messages.slice(-8) }) });
      const result = await response.json();
      if (number !== requestNo.current || requestedContext !== JSON.stringify(live.current.context)) return;
      if (!response.ok) throw new Error(result.error ?? 'Taslak hazırlanamadı.');
      draftBase.current = formValues;
      setDraft(result); setCheck(undefined); setMessages(previous => [...previous, { role: 'user' as const, text: source }, { role: 'assistant' as const, text: String(result.reply) }].slice(-8)); setText('');
    } catch (err) { if (number === requestNo.current && !controller.signal.aborted) setError(err instanceof Error ? err.message : 'İstek tamamlanamadı.'); }
    finally { if (number === requestNo.current) setBusy(false); }
  }
  function apply() {
    if (!draft || busy || disabled) return;
    const form = root.current?.closest('form') ?? null;
    const now = readForm(form, mode, live.current.current), patch = { ...draft.values };
    const equal = (a: unknown, b: unknown) => JSON.stringify(a ?? '') === JSON.stringify(b ?? '');
    const protectedFields = Object.keys(patch).filter(key => key in draftBase.current && !equal(now[key], draftBase.current[key]) && !equal(now[key], patch[key]));
    for (const key of protectedFields) delete patch[key];
    if (protectedFields.length) setDraft(previous => previous && ({ ...previous, warnings: [...new Set([...previous.warnings, `Taslak hazırlanırken elle değiştirdiğiniz alanlar korundu: ${protectedFields.map(key => formFields[mode][key]?.label ?? key).join(', ')}.`])] }));
    applyingContext.current = JSON.stringify(Object.fromEntries(Object.entries(live.current.context).map(([key, value]) => [key, patch[key] ?? value])));
    live.current.onApply?.(patch);
    requestAnimationFrame(() => {
      // Tarih/sayı/textarea gibi kontrolsüz HTML alanlarının değerleri de taslağa dahil edilir.
      for (const [key, value] of Object.entries(patch)) {
        const element = form?.elements.namedItem(key);
        if (!(element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement) || element.disabled || ('readOnly' in element && element.readOnly) || value == null || typeof value === 'object') continue;
        if (element instanceof HTMLInputElement && ['checkbox', 'radio'].includes(element.type)) { if (element.type === 'checkbox' && typeof value === 'boolean') element.checked = value; continue; }
        const string = String(value);
        if (element instanceof HTMLSelectElement && ![...element.options].some(option => option.value === string)) continue;
        element.value = string;
      }
      setApplied(true); setCheck(formIssues(mode, readForm(form, mode, live.current.current)));
    });
  }
  const issues = check ?? draft;
  return <div ref={root} className={styles.root}>
    <Button size="sm" icon="chat" disabled={disabled} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
      {open ? 'Form yardımını kapat' : `${formLabels[mode]} için yapay zekâ yardımı`}
    </Button>
    {open && <div id={id} className={styles.panel}>
      <p className="small muted">Bu formun tamamını tarif edebilirsiniz. Asistan güncel ve yetkili servis kayıtlarını kullanır; taslağı inceleyip forma aktarabilirsiniz.</p>
      {messages.length > 0 && <div className={styles.history} role="log" aria-label="Form yardım geçmişi">{messages.map((message, i) => <p key={i}><strong>{message.role === 'user' ? 'Siz' : 'Asistan'}:</strong> {message.text}</p>)}</div>}
      <Field label="Ne dolduralım?">
        <textarea aria-label={`${formLabels[mode]} asistanına mesaj`} rows={3} maxLength={3000} value={text} readOnly={busy} onChange={e => setText(e.target.value)} placeholder={placeholder ?? 'Bilgileri tek mesajda yazın. Eksikleri sonraki mesajda tamamlayabilirsiniz.'}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void ask(); } }} />
      </Field>
      <div className="btn-row"><Button size="sm" variant="primary" disabled={busy || text.trim().length < 2} onClick={() => void ask()}>{busy ? 'Form ve güncel kayıtlar değerlendiriliyor…' : draft ? 'Taslağı güncelle' : 'Taslak hazırla'}</Button>
        {draft && <Button size="sm" disabled={busy} onClick={() => { requestNo.current++; abort.current?.abort(); setDraft(undefined); setMessages([]); setCheck(undefined); setError(''); setApplied(false); }}>Yeni taslak</Button>}</div>
      <FormError error={error} />
      {draft && <div className={styles.result}>
        <small className="muted">{draft.engine} · güncel veri {new Date(draft.at).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}</small>
        {!!draft.sources?.length&&<p className="small muted">Bu taslakta okunan bilgiler: {draft.sources.join(' · ')}.</p>}
        {draft.notice && <p className="small muted">{draft.notice}</p>}
        {draft.summary.length > 0 && <><h4>Doldurulacak alanlar</h4><dl>{draftSummary(mode, draft.values, state).map(row => <div key={row.field}><dt>{row.label}</dt><dd>{row.value}</dd></div>)}</dl></>}
        {draft.recommendations.length > 0 && <div><h4>Güncel kayda göre öneriler</h4><ul>{draft.recommendations.map((value, i) => <li key={i}>{value}</li>)}</ul></div>}
        {!!draft.warnings.length && <div className={styles.warning}><h4>Kontrol edilmesi gerekenler</h4><ul>{draft.warnings.map((value, i) => <li key={i}>{value}</li>)}</ul></div>}
        <div className={styles.missing} role="status"><h4>{issues?.missing.length ? 'Tamamlanması gereken alanlar' : 'Zorunlu alan kontrolü'}</h4>
          {issues?.missing.length ? <ul>{issues.missing.map(issue => <li key={issue.field}>{issue.message}</li>)}</ul> : <p>Zorunlu alanlar dolu. Kaydetmeden önce bilgileri kontrol edin.</p>}
          {!!issues?.optional.length && <p className="small muted">İsteğe bağlı eksikler: {issues.optional.join(', ')}.</p>}
        </div>
        <div className="btn-row"><Button size="sm" variant="primary" disabled={busy || !draft.summary.length} onClick={apply}>{applied ? 'Güncel taslağı tekrar aktar' : 'Tüm taslağı forma aktar'}</Button>
          <Button size="sm" disabled={busy} onClick={() => setCheck(formIssues(mode, readForm(root.current?.closest('form') ?? null, mode, live.current.current)))}>Eksikleri kontrol et</Button></div>
        {applied && <p role="status" className="small">Taslak forma aktarıldı. Henüz kayıt yapılmadı; eksikleri tamamlayıp formun kaydet düğmesini kullanın.</p>}
      </div>}
    </div>}
  </div>;
}
