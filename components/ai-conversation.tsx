'use client';
import { useEffect, useId, useRef, useState } from 'react';
import {
  conversationLabels, conversationTurnLimit, messageLimit,
  type Conversation, type ConversationMode, type ConversationSummary, type EntryDraft,
} from '@/lib/ai-conversations';
import { fmtDateTime } from '@/lib/format';
import { Button, FormError } from './ui';
import styles from './ai-conversation.module.css';

const endpoint = '/api/ai/conversations';
type HistoryPage = { sessions: ConversationSummary[]; nextOffset: number | null };
async function request<T>(query = '', init?: RequestInit): Promise<T> {
  const response = await fetch(endpoint + query, init);
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.error || 'Sohbet yüklenemedi. Tekrar deneyin.');
  return data as T;
}

export function sendConversationMessage(mode: ConversationMode, text: string, sessionId?: string) {
  return request<{ session: Conversation; action?: { href: string; label: string }; engine?: string; ai?: boolean; notice?: string }>('', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mode, text, sessionId }),
  });
}

export function AiConversation({ mode, initialText = '', placeholder = 'Mesajınızı yazın', suggestions, onAccept, onSent }: {
  mode?: ConversationMode;
  initialText?: string;
  placeholder?: string;
  suggestions?: string[];
  onAccept?: (draft: EntryDraft) => void;
  onSent?: () => void;
}) {
  const inputId = useId();
  const [history, setHistory] = useState<ConversationSummary[]>([]);
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [session, setSession] = useState<Conversation | null>(null);
  const [composeMode, setComposeMode] = useState(mode);
  const [text, setText] = useState(initialText);
  const [pending, setPending] = useState('');
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const busy = !!pending || opening;
  const activeMode = session?.mode ?? composeMode;
  const atLimit = (session?.messages.length ?? 0) >= conversationTurnLimit * 2;
  const log = useRef<HTMLDivElement>(null);
  const historyQuery = mode ? `mode=${mode}&` : '';

  useEffect(() => {
    const controller = new AbortController();
    setHistoryLoading(true);
    setHistoryError('');
    request<HistoryPage>(`?${historyQuery}offset=0`, { signal: controller.signal })
      .then(page => {
        if (controller.signal.aborted) return;
        setHistory(page.sessions);
        setNextOffset(page.nextOffset);
      })
      .catch(e => { if (!controller.signal.aborted) setHistoryError(e.message); })
      .finally(() => { if (!controller.signal.aborted) setHistoryLoading(false); });
    return () => controller.abort();
  }, [historyQuery, reload]);

  useEffect(() => {
    const node = log.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [session, pending]);

  async function openSession(id: string) {
    setOpening(true);
    setError('');
    try {
      const selected = await request<Conversation>(`?id=${id}`);
      setSession(selected);
      setText('');
    } catch (e) { setError(e instanceof Error ? e.message : 'Sohbet açılamadı.'); }
    finally { setOpening(false); }
  }

  async function loadMore() {
    if (nextOffset === null) return;
    setHistoryLoading(true);
    setHistoryError('');
    try {
      const page = await request<HistoryPage>(`?${historyQuery}offset=${nextOffset}`);
      setHistory(rows => [...rows, ...page.sessions.filter(item => !rows.some(row => row.id === item.id))]);
      setNextOffset(page.nextOffset);
    } catch (e) { setHistoryError(e instanceof Error ? e.message : 'Geçmiş yüklenemedi.'); }
    finally { setHistoryLoading(false); }
  }

  async function send(value = text) {
    const message = value.trim();
    if (!activeMode || message.length < 2 || busy || atLimit) return;
    setPending(message);
    setError('');
    try {
      const reply = await sendConversationMessage(activeMode, message, session?.id);
      setSession(reply.session);
      setText('');
      setReload(value => value + 1);
      onSent?.();
    } catch (e) { setError(e instanceof Error ? e.message : 'Mesaj gönderilemedi.'); }
    finally { setPending(''); }
  }

  function newSession() {
    setComposeMode(activeMode);
    setSession(null);
    setText(mode && !session ? initialText : '');
    setError('');
  }

  return <div className={styles.workspace}>
    <aside className={styles.history} aria-label="Sohbet geçmişi">
      <div className={styles.historyHead}>
        <strong>Sohbet geçmişi</strong>
        {activeMode && <Button size="sm" icon="plus" disabled={busy} onClick={newSession}>Yeni sohbet</Button>}
      </div>
      <FormError error={historyError} />
      {historyError && <Button size="sm" onClick={() => setReload(value => value + 1)}>Tekrar yükle</Button>}
      {!history.length && !historyError && <p className="small muted">{historyLoading ? 'Geçmiş yükleniyor…' : 'Henüz kayıtlı sohbet yok.'}</p>}
      <ul className={styles.sessions}>
        {history.map(item => <li key={item.id}><button type="button" disabled={busy} aria-pressed={session?.id === item.id} onClick={() => openSession(item.id)}>
          <strong>{item.title}</strong><small>{conversationLabels[item.mode]} · {fmtDateTime(item.updatedAt)}</small>
        </button></li>)}
      </ul>
      {nextOffset !== null && <Button size="sm" disabled={historyLoading} onClick={loadMore}>Daha eski sohbetler</Button>}
    </aside>
    <div className={styles.conversation}>
      <div className={styles.log} ref={log} role="log" aria-label="Sohbet mesajları">
        {!session && !pending && <div>
          <p className="small muted">{activeMode ? 'Bir mesaj yazın veya önceki bir sohbeti açın.' : 'Okumak veya sürdürmek için bir sohbet seçin.'}</p>
          {suggestions && <div className="chips">{suggestions.map(value => <button key={value} type="button" className="chip" onClick={() => { setText(value); void send(value); }} disabled={busy}>{value}</button>)}</div>}
        </div>}
        {session?.messages.map((message, index) => <article key={index} className={message.role === 'user' ? styles.user : styles.assistant}>
          <strong>{message.role === 'user' ? 'Siz' : 'Asistan'}</strong>
          <p>{message.text}</p>
          {!!message.details?.length && <ul>{message.details.map((line, i) => <li key={i}>{line}</li>)}</ul>}
          {message.draft && <div className={styles.draft}>
            {message.draft.item && <strong>{message.draft.item}</strong>}
            <p>{message.draft.note}</p>
            {message.draft.result && <small>Önerilen sonuç · {message.draft.result}</small>}
            {onAccept && <div><Button size="sm" variant="primary" disabled={busy} onClick={() => onAccept(message.draft!)}>Kabul et ve doldur</Button></div>}
          </div>}
        </article>)}
        {pending && <><article className={styles.user}><strong>Siz</strong><p>{pending}</p></article><p className="small muted">Yanıt hazırlanıyor…</p></>}
      </div>
      <FormError error={error} />
      {activeMode && (atLimit
        ? <p className="small muted">Bu oturum doldu. Yeni bir sohbet açarak devam edebilirsiniz.</p>
        : <form className={styles.composer} onSubmit={e => { e.preventDefault(); e.stopPropagation(); void send(); }}>
          <textarea id={inputId} aria-label="Mesaj" rows={2} placeholder={placeholder} value={text} maxLength={messageLimit(activeMode)}
            onChange={e => setText(e.target.value)} disabled={busy}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); } }} />
          <Button type="submit" variant="primary" disabled={busy || text.trim().length < 2}>Gönder</Button>
        </form>)}
    </div>
  </div>;
}
