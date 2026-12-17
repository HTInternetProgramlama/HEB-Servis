'use client';
import { useEffect, useId, useRef, useState } from 'react';
import {
  conversationInspectionContext, conversationLabels, conversationTurnLimit, messageLimit, sameInspectionContext, type EntryMode, type InspectionContext,
  type Conversation, type ConversationMode, type ConversationSummary, type EntryDraft,
} from '@/lib/ai-conversations';
import { fmtDateTime } from '@/lib/format';
import { Button, FormError } from './ui';
import styles from './ai-conversation.module.css';

const endpoint = '/api/ai/conversations';

export const conversationHistoryEvent = 'heb:conversation-history';
export interface ConversationHistoryRequest {
  mode?: EntryMode;
  inspectionContext?: InspectionContext;
  onResume?: (session: Conversation) => void;
}
export function openConversationHistory(request: ConversationHistoryRequest) {
  window.dispatchEvent(new CustomEvent(conversationHistoryEvent, { detail: request }));
}
type HistoryPage = { sessions: ConversationSummary[]; nextOffset: number | null };
async function request<T>(query = '', init?: RequestInit): Promise<T> {
  const response = await fetch(endpoint + query, init);
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.error || 'Sohbet yüklenemedi. Tekrar deneyin.');
  return data as T;
}

export function sendConversationMessage(mode: ConversationMode, text: string, sessionId?: string, inspectionContext?: InspectionContext, pageContext?:{path:string;id?:string}) {
  return request<{ session: Conversation; action?: { href: string; label: string }; engine?: string; ai?: boolean; notice?: string }>('', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mode, text, sessionId, inspectionContext,pageContext }),
  });
}

export function AiConversation({
  mode, initialText = '', initialSession, placeholder = 'Mesajınızı yazın', suggestions,
  layout = 'page', historyMode, inspectionContext, onOpenHistory, onResume, onAccept, onSent,initialSessionId,onSessionChange,onNewSession,allHistory=false,
}: {
  mode?: ConversationMode;
  initialText?: string;
  initialSession?: Conversation;
  layout?: 'page' | 'inline' | 'help' | 'dock';
  initialSessionId?:string;
  allHistory?:boolean;
  onSessionChange?:(session:Conversation|null)=>void;
  onNewSession?:()=>void;
  historyMode?: EntryMode;
  inspectionContext?: InspectionContext;
  onOpenHistory?: () => void;
  onResume?: (session: Conversation) => void;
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
  const [session, setSession] = useState<Conversation | null>(initialSession ?? null);
  const [composeMode, setComposeMode] = useState(mode);
  const [text, setText] = useState(initialText);
  const [pending, setPending] = useState('');
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [dockHistory,setDockHistory]=useState(layout==='dock');
  const sessionCallback=useRef(onSessionChange);sessionCallback.current=onSessionChange;
  const busy = !!pending || opening;
  const activeMode = session?.mode ?? composeMode;
  const atLimit = (session?.messages.length ?? 0) >= conversationTurnLimit * 2;
  const log = useRef<HTMLDivElement>(null);
  const scrollToStart = useRef(false);
  const sending = useRef(false);
  const historyFilter = allHistory ? undefined : historyMode ?? mode;
  const historyQuery = historyFilter ? `mode=${historyFilter}&` : '';
  const inline = layout === 'inline';
  const dock=layout==='dock';
  const latestDraft = session?.messages.findLast(message => message.draft)?.draft;
  useEffect(()=>{sessionCallback.current?.(session);},[session]);
  useEffect(()=>{if(initialSessionId)void openSession(initialSessionId);},[initialSessionId]);

  useEffect(() => {
    if (inline) return;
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
  }, [historyQuery, inline, reload]);

  useEffect(() => {
    const node = log.current;
    if (node) node.scrollTop = scrollToStart.current ? 0 : node.scrollHeight;
    scrollToStart.current = false;
  }, [session, pending]);

  async function openSession(id: string) {
    setOpening(true);
    setError('');
    try {
      const selected = await request<Conversation>(`?id=${id}`);
      scrollToStart.current = false;
      setSession(selected);
      setDockHistory(false);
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
    if (!activeMode || message.length < 2 || busy || atLimit || sending.current) return;
    sending.current = true;
    setPending(message);
    setError('');
    try {
      const pageContext=activeMode==='guide'?{path:window.location.pathname,id:new URLSearchParams(window.location.search).get('id')??undefined}:undefined;
      const reply = await sendConversationMessage(activeMode, message, session?.id, inline ? inspectionContext : undefined,pageContext);
      setSession(reply.session);
      setText('');
      setReload(value => value + 1);
      onSent?.();
    } catch (e) { setError(e instanceof Error ? e.message : 'Mesaj gönderilemedi.'); }
    finally { sending.current = false; setPending(''); }
  }

  function newSession() {
    onNewSession?.();
    setComposeMode(activeMode);
    setSession(null);
    setText(mode && !session ? initialText : '');
    setError('');
    setDockHistory(false);
  }

  return <div className={`${styles.workspace} ${inline ? styles.inlineWorkspace : dock?styles.dockWorkspace:layout === 'help' ? styles.helpWorkspace : ''}`}>
    {!inline && (!dock||dockHistory) && <aside className={styles.history} aria-label="Sohbet geçmişi">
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
    </aside>}
    {(!dock||!dockHistory)&&<div className={styles.conversation}>
      {dock&&<div className={styles.inlineToolbar}><strong>{activeMode?conversationLabels[activeMode]:'Sohbet'}</strong><div><Button size="sm" disabled={busy} onClick={()=>setDockHistory(true)}>Geçmiş</Button><Button size="sm" disabled={busy} onClick={newSession}>Yeni sohbet</Button></div></div>}
      {inline && <div className={styles.inlineToolbar}>
        <strong>{mode ? conversationLabels[mode] : 'Yapay zekâ ile yaz'}</strong>
        <div>
          {session && <Button size="sm" variant="ghost" icon="plus" disabled={busy} onClick={newSession}>Yeni sohbet</Button>}
          <Button size="sm" variant="ghost" icon="clock" disabled={busy} onClick={onOpenHistory}>Geçmiş oturumlar</Button>
        </div>
      </div>}
      {onResume && session && session.mode === historyMode && sameInspectionContext(inspectionContext, conversationInspectionContext(session)) && <div className={styles.resume}>
        <Button size="sm" icon="arrow" disabled={busy} onClick={() => onResume(session)}>Bu oturumu formda sürdür</Button>
      </div>}
      <div className={styles.log} ref={log} role="log" aria-label="Sohbet mesajları">
        {!session && !pending && <div>
          <p className="small muted">{inline ? (inspectionContext ? 'Asistan seçili bulguyu ve kayıtlı işlem notlarını kullanır.' : 'Notlarınızı yazın. Asistan, verdiğiniz bilgilerle forma ekleyebileceğiniz bir taslak hazırlar.') : activeMode ? 'Bir mesaj yazın veya önceki bir sohbeti açın.' : 'Okumak veya sürdürmek için bir oturum seçin.'}</p>
          {inline && inspectionContext && mode === 'repair' && !text.trim() && <Button size="sm" icon="check"
            onClick={() => void send('Seçili bulguya yönelik onarımı tamamladık. Onarım taslağı hazırla.')}>Onarım tamamlandı, taslak hazırla</Button>}
          {suggestions && <div className="chips">{suggestions.map(value => <button key={value} type="button" className="chip" onClick={() => { setText(value); void send(value); }} disabled={busy}>{value}</button>)}</div>}
        </div>}
        {session?.messages.map((message, index) => <article key={index} className={message.role === 'user' ? styles.user : styles.assistant}>
          <strong>{message.role === 'user' ? 'Siz' : 'Asistan'}</strong>
          <p>{message.text}</p>
          {message.action&&<a className="btn sm" href={message.action.href}>{message.action.label}</a>}
          {!!message.details?.length && <ul>{message.details.map((line, i) => <li key={i}>{line}</li>)}</ul>}
          {message.draft && <div className={styles.draft}>
            {message.draft.item && <strong>{message.draft.item}</strong>}
            <p>{message.draft.note}</p>
            {message.draft.result && <small>Önerilen sonuç · {message.draft.result}</small>}
          </div>}
        </article>)}
        {pending && <><article className={styles.user}><strong>Siz</strong><p>{pending}</p></article><p className="small muted">Yanıt hazırlanıyor…</p></>}
      </div>
      <FormError error={error} />
      {activeMode && (atLimit
        ? <p className="small muted">Bu oturum doldu. Yeni bir sohbet açarak devam edebilirsiniz.</p>
        : <div className={styles.composer}>
          <textarea id={inputId} aria-label={inline ? 'Yapay zekâya mesaj' : 'Mesaj'} rows={2} placeholder={session && inline ? 'Ör. Daha kısa yaz.' : placeholder} value={text} maxLength={messageLimit(activeMode)}
            onChange={e => setText(e.target.value)} readOnly={busy}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); } }} />
          <Button size="sm" variant="primary" onClick={() => void send()} disabled={busy || text.trim().length < 2}>Gönder</Button>
        </div>)}
      {onAccept && latestDraft && <div className={styles.applyDraft}>
        <small className="muted">Son taslağı forma aktar</small>
        <Button size="sm" variant="primary" icon="check" disabled={busy} onClick={() => onAccept(latestDraft)}>Formu doldur</Button>
      </div>}
    </div>}
  </div>;
}
