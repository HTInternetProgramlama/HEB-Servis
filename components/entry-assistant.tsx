'use client';
import { useEffect, useId, useRef, useState } from 'react';
import {
  conversationTurnLimit, messageLimit, type Conversation, type EntryDraft, type EntryMode,
} from '@/lib/ai-conversations';
import { sendConversationMessage } from './ai-conversation';
import { Button, FormError } from './ui';
import styles from './ai-conversation.module.css';

const placeholders: Record<EntryMode, string> = {
  inspection: 'Ör. Ölçüm sonucunu kısa bir bulgu olarak yaz.',
  intake: 'Ör. Araç ilk çalıştığında titriyor. Bunu müşteri şikâyeti olarak yaz.',
  repair: 'Ör. Ön balataları değiştirdim. Bunu onarım notu olarak yaz.',
  verify: 'Ör. Fren sesi son kontrolde tekrarlanmadı.',
};

export function EntryAssistant({ mode, currentText, onAccept }: {
  mode: EntryMode;
  currentText: string;
  onAccept: (draft: EntryDraft) => void;
}) {
  const panelId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const sending = useRef(false);
  const [open, setOpen] = useState(false);
  const [applied, setApplied] = useState(false);
  const [text, setText] = useState('');
  const [session, setSession] = useState<Conversation | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const reply = session?.messages.at(-1);
  const draft = reply?.draft;
  const atLimit = (session?.messages.length ?? 0) >= conversationTurnLimit * 2;

  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);

  function close() {
    setOpen(false);
    trigger.current?.focus();
  }

  async function send() {
    const message = text.trim();
    if (message.length < 2 || sending.current || atLimit) return;
    sending.current = true;
    setBusy(true);
    setError('');
    try {
      const result = await sendConversationMessage(mode, message, session?.id);
      setSession(result.session);
      setText('');
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Mesaj gönderilemedi. Tekrar deneyin.');
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return <div>
    <button ref={trigger} type="button" className="btn default sm" aria-expanded={open} aria-controls={open ? panelId : undefined}
      onClick={() => {
        if (open) { close(); return; }
        if (!session && !text) setText(currentText.slice(0, messageLimit(mode)));
        setApplied(false);
        setOpen(true);
      }}>
      {open ? 'Yazım yardımını kapat' : 'Yapay zekâ ile yaz'}
    </button>
    {applied && <p className="small muted" role="status">Taslak forma eklendi.</p>}
    {open && <div id={panelId} className={styles.inlineEntry}>
      <label className="field-label" htmlFor={panelId + '-message'}>Yapay zekâya ne yazmasını istediğinizi anlatın</label>
      <div className={styles.composer}>
        <textarea ref={input} id={panelId + '-message'} rows={2} placeholder={session ? 'Ör. Daha kısa yaz.' : placeholders[mode]}
          value={text} maxLength={messageLimit(mode)} readOnly={busy || atLimit} onChange={event => setText(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              void send();
            }
          }} />
        <Button size="sm" variant="primary" onClick={() => void send()} disabled={busy || atLimit || text.trim().length < 2}>Gönder</Button>
      </div>
      <FormError error={error} />
      {busy && <small role="status">Taslak hazırlanıyor…</small>}
      {reply && <div className={styles.inlineReply} aria-live="polite">
        <p>{reply.text}</p>
        {draft && <div className={styles.draft}>
          {draft.item && <strong>{draft.item}</strong>}
          <p>{draft.note}</p>
          {draft.result && <small>Önerilen sonuç · {draft.result}</small>}
          <div><Button size="sm" variant="primary" disabled={busy} onClick={() => {
            onAccept(draft);
            setSession(null);
            setText('');
            setApplied(true);
            close();
          }}>Metin alanına ekle</Button></div>
        </div>}
      </div>}
      {atLimit && <Button size="sm" onClick={() => { setSession(null); setError(''); input.current?.focus(); }}>Yeni sohbet</Button>}
    </div>}
  </div>;
}
