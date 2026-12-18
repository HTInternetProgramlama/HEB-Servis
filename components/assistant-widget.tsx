'use client';
/**
 * Sağ alttaki site asistanı. Hazır seçenekler ve tanınan sorular tarayıcıda ücretsiz cevaplanır (Yerel).
 * DeepSeek modu seçiliyse yalnız hazır niyetle eşleşmeyen sorular sunucuya gider.
 */
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useStore } from './store';
import { Icon } from './icons';
import { intentsFor, matchIntent, type Action, type Reply } from '@/lib/assistant';
import type { Actor, State } from '@/lib/types';
import type { Conversation } from '@/lib/ai-conversations';
import { AiConversation, conversationHistoryEvent, sendConversationMessage, type ConversationHistoryRequest } from './ai-conversation';
import styles from './assistant-widget.module.css';

type Mode = 'local' | 'deepseek';
interface Msg { id: number; from: 'user' | 'bot'; text: string; lines?: string[]; actions?: Action[]; engine?: string; notice?: string }
const MODE_KEY = 'heb-assistant-mode';
let seq = 0;

export function AssistantWidget() {
  const { state, actor } = useStore();
  if (!state || !actor) return null;
  return <Widget key={actor.userId} state={state} actor={actor} />;
}

function Widget({ state, actor }: { state: State; actor: Actor }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [history, setHistory] = useState<ConversationHistoryRequest | null>(null);
  const historyTrigger = useRef<HTMLElement | null>(null);
  const [mode, setMode] = useState<Mode>('deepseek');
  const [ai, setAi] = useState<boolean | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>(() => [{ id: ++seq, from: 'bot', text: `Merhaba ${actor.name.split(' ')[0]}. Aşağıdan bir konu seçin ya da sorunuzu yazın.` }]);
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const fab = useRef<HTMLButtonElement>(null);
  const sessionId = useRef<string | undefined>(undefined);
  const [selectedSession,setSelectedSession]=useState<Conversation>();
  const customerRecord=useRef<{vehicleId?:string;jobId?:string}|undefined>(undefined);
  const chips = intentsFor(actor).slice(0, actor.role === 'customer' ? 5 : 7);

  useEffect(() => {
    if (actor.role === 'customer') return;
    function show(event: Event) {
      const request = (event as CustomEvent<ConversationHistoryRequest>).detail;
      historyTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setOpen(true);
      setHistory(request);
    }
    window.addEventListener(conversationHistoryEvent, show);
    return () => window.removeEventListener(conversationHistoryEvent, show);
  }, [actor.role]);

  function closeHistory() {
    setHistory(null);
    requestAnimationFrame(() => {
      const trigger = historyTrigger.current;
      (trigger?.isConnected ? trigger : fab.current)?.focus();
    });
  }
  function syncSession(session:Conversation|null){
    setSelectedSession(session??undefined);
    if(!session)return;
    if(session.mode!=='guide')return;
    sessionId.current=session.id;
    setMsgs(session.messages.map(message=>({id:++seq,from:message.role==='user'?'user':'bot',text:message.text,lines:message.details,actions:message.action?[message.action]:undefined})));
  }
  function expand(){
    const selected=history?selectedSession?.id:sessionId.current;
    const tool=history&&selectedSession?.mode!=='guide'?'history':'chat';
    router.push(`/yapay-zeka?arac=${tool}${selected?'&oturum='+encodeURIComponent(selected):''}`);setOpen(false);
  }

  useEffect(() => { try { const stored = localStorage.getItem(MODE_KEY); if (stored === 'local' || stored === 'deepseek') setMode(stored) } catch { /* gizli sekme */ } }, []);
  useEffect(() => { if (open && ai === null) fetch('/api/ai/available').then(r => r.ok ? r.json() : null).then(d => setAi(!!d?.configured)).catch(() => setAi(false)) }, [open, ai]);
  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight }) }, [msgs, busy]);
  useEffect(() => { if (open) input.current?.focus() }, [open]);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); fab.current?.focus() } };
    window.addEventListener('keydown', esc); return () => window.removeEventListener('keydown', esc);
  }, [open]);

  const pick = (m: Mode) => { setMode(m); try { localStorage.setItem(MODE_KEY, m) } catch { /* gizli sekme */ } };
  const stamps = useRef(new Map<number, string>());
  const push = (m: Omit<Msg, 'id'>) => { const id = ++seq; stamps.current.set(id, new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })); setMsgs(x => [...x.slice(-30), { ...m, id }]) };
  const reply = (r: Reply, engine = 'Hazır cevap') => push({ from: 'bot', text: r.text, lines: r.lines, actions: r.actions, engine });

  const runIntent = (id: string, label: string) => {
    const intent = intentsFor(actor).find(i => i.id === id); if (!intent) return;
    push({ from: 'user', text: label });
    reply(intent.run(state, actor, label, Date.now()));
  };

  const send = async (raw = text) => {
    const q = raw.trim(); if (q.length < 2 || busy) return;
    setText(''); push({ from: 'user', text: q });
    input.current?.focus();
    const hit = matchIntent(actor, q);
    // DeepSeek modunda da güçlü eşleşme yerelde cevaplanır; bütçe yalnız gerçekten gereken sorulara harcanır.
    const simpleShortcut = q.split(/\s+/).length <= 4 && !/neden|yorum|oner|öner|karşılaştır|karsilastir|ayrınt|ayrint|hangi|nasıl|nasil/i.test(q);
    if (hit && (mode === 'local' || simpleShortcut && hit.score >= 2)) { reply(hit.intent.run(state, actor, q, Date.now())); return; }
    if (mode === 'local' || !ai) {
      if (hit) { reply(hit.intent.run(state, actor, q, Date.now())); return; }
      push({ from: 'bot', text: ai ? 'Bunu hazır seçeneklerle cevaplayamadım. Yukarıdan DeepSeek modunu seçerseniz yapay zekâya sorabilirim.' : 'Bunu hazır seçeneklerle cevaplayamadım. Aşağıdaki seçeneklerden birini deneyin.', engine: 'Hazır cevap' });
      return;
    }
    setBusy(true);
    try {
      const pageContext={path:window.location.pathname,id:new URLSearchParams(window.location.search).get('id')??undefined};
      if (actor.role !== 'customer') {
        const d = await sendConversationMessage('guide', q, sessionId.current,undefined,pageContext);
        sessionId.current = d.session.id;
        push({ from: 'bot', text: d.session.messages.at(-1)!.text, actions: d.action ? [d.action] : undefined, engine: d.ai ? d.engine : 'Hazır cevap', notice: d.notice });
        return;
      }
      const r = await fetch('/api/ai/assist', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ task: 'guide', text: q,pageContext,recordContext:customerRecord.current, history: msgs.filter(m => m.text).slice(-6).map(m => ({ role: m.from === 'user' ? 'user' : 'assistant', text: [m.text, ...(m.lines ?? [])].join(' ') })) }) });
      const d = await r.json(); if (!r.ok) throw new Error(d.error || 'İstek tamamlanamadı.');
      customerRecord.current=d.recordContext;
      push({ from: 'bot', text: d.answer, actions: d.action ? [d.action] : undefined, engine: d.ai ? d.engine : 'Hazır cevap', notice: d.notice });
    } catch (e) { push({ from: 'bot', text: e instanceof Error ? e.message : 'İstek tamamlanamadı.', engine: 'Hata' }) }
    finally { setBusy(false) }
  };

  const go = (href: string) => { router.push(href); if (window.matchMedia('(max-width: 600px)').matches) setOpen(false) };

  const started = msgs.some(m => m.from === 'user');
  const time = (id: number) => stamps.current.get(id) ?? '';
  return <>
    <button ref={fab} type="button" className={'asst-fab ' + (open ? 'open' : '')} onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="asst-panel" aria-label={open ? 'Yardım masasını kapat' : 'Yardım masasını aç'}>
      <Icon name={open ? 'x' : 'chat'} size={18} /><span>{open ? 'Kapat' : 'Yardım'}</span>
    </button>
    {open && <section id="asst-panel" className={`asst-panel ${styles.panel}`} role="dialog" aria-label="Yardım masası">
      <header className="asst-head">
        <div className="asst-title"><strong>Yardım masası</strong><small>{state.settings.company.branch}</small></div>
        <label className="asst-mode"><span>Yanıt</span>
          <select value={history?'deepseek':mode} disabled={!!history} onChange={e => pick(e.target.value as Mode)} aria-label="Yanıt kaynağı">
            <option value="local">Hazır cevaplar</option>
            <option value="deepseek" disabled={ai === false}>DeepSeek{ai === false ? ' (bağlı değil)' : ''}</option>
          </select>
        </label>
      </header>
      {actor.role !== 'customer' && <div className="asst-quick"><button type="button" disabled={busy} onClick={() => {
        historyTrigger.current = fab.current;
        if(history)closeHistory();else {setSelectedSession(undefined);setHistory({});}
      }}>{history?'Sohbete dön':'Geçmiş oturumlar'}</button><button type="button" onClick={expand}>Tam sayfa sohbet</button></div>}
      {history?<div className={styles.history}><AiConversation layout="dock" mode={history.mode??'guide'} allHistory={!history.mode} historyMode={history.mode} inspectionContext={history.inspectionContext} onSessionChange={syncSession}
        onNewSession={()=>{sessionId.current=undefined;setSelectedSession(undefined);setMsgs([]);}}
        onResume={history.onResume&&(session=>{const resume=history.onResume;setHistory(null);resume?.(session)})}/></div>:<>
      <p className="asst-hint">{mode === 'local' ? 'Güncel kayıtlardan hızlı yanıt.' : 'Plaka veya iş emri yazın; ilgili kayıt ve geçmişi birlikte inceleyelim.'}</p>
      <div className="asst-list" ref={list} aria-live="polite">
        {msgs.map(m => <article key={m.id} className={'asst-row ' + m.from}>
          <header><b>{m.from === 'user' ? 'Siz' : 'Yardım masası'}</b><time>{time(m.id)}</time></header>
          <p>{m.text}</p>
          {m.lines && <ul>{m.lines.map((l, i) => <li key={i}>{l}</li>)}</ul>}
          {m.notice && <small className="asst-notice">{m.notice}</small>}
          {m.actions && <div className="asst-actions">{m.actions.map(a => <button type="button" key={a.href + a.label} className="asst-link" onClick={() => go(a.href)}>{a.label}<Icon name="right" size={13} /></button>)}</div>}
          {m.engine && m.from === 'bot' && <span className="asst-engine">{m.engine}</span>}
        </article>)}
        {busy && <p className="asst-wait">Yanıt hazırlanıyor…</p>}
        {!started && <nav className="asst-menu" aria-label="Hazır sorular">
          {chips.map(c => <button type="button" key={c.id} onClick={() => runIntent(c.id, c.label)}><span>{c.label}</span><Icon name="right" size={14} /></button>)}
        </nav>}
      </div>
      {started && <div className="asst-quick">{chips.slice(0, 4).map(c => <button type="button" key={c.id} onClick={() => runIntent(c.id, c.label)}>{c.label}</button>)}</div>}
      <form className="asst-input" onSubmit={e => { e.preventDefault(); void send() }}>
        <input ref={input} id="asst-text" value={text} onChange={e => setText(e.target.value)} maxLength={12000} placeholder={actor.role === 'customer' ? 'Sorunuzu yazın, ör. aracım ne zaman hazır?' : 'Sorunuzu yazın, ör. 34 ABC 123 ne durumda?'} aria-label="Yardım masasına mesaj" />
        <button type="submit" className="btn primary sm" disabled={busy || text.trim().length < 2}>Gönder</button>
      </form>
      </>}
    </section>}
  </>;
}
