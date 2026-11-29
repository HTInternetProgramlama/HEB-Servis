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

type Mode = 'local' | 'deepseek';
interface Msg { id: number; from: 'user' | 'bot'; text: string; lines?: string[]; actions?: Action[]; engine?: string; notice?: string }
const MODE_KEY = 'heb-assistant-mode';
let seq = 0;

export function AssistantWidget() {
  const { state, actor } = useStore();
  if (!state || !actor) return null;
  return <Widget state={state} actor={actor} />;
}

function Widget({ state, actor }: { state: State; actor: Actor }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>('local');
  const [ai, setAi] = useState<boolean | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>(() => [{ id: ++seq, from: 'bot', text: `Merhaba ${actor.name.split(' ')[0]}, size nasıl yardımcı olabilirim? Hazır seçeneklerden birini seçin ya da yazın.` }]);
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const chips = intentsFor(actor).slice(0, actor.role === 'customer' ? 5 : 7);

  useEffect(() => { try { if (localStorage.getItem(MODE_KEY) === 'deepseek') setMode('deepseek') } catch { /* gizli sekme */ } }, []);
  useEffect(() => { if (open && ai === null) fetch('/api/ai/available').then(r => r.ok ? r.json() : null).then(d => setAi(!!d?.configured)).catch(() => setAi(false)) }, [open, ai]);
  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight }) }, [msgs, busy]);
  useEffect(() => { if (open) input.current?.focus() }, [open]);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) };
    window.addEventListener('keydown', esc); return () => window.removeEventListener('keydown', esc);
  }, [open]);

  const pick = (m: Mode) => { setMode(m); try { localStorage.setItem(MODE_KEY, m) } catch { /* gizli sekme */ } };
  const push = (m: Omit<Msg, 'id'>) => setMsgs(x => [...x.slice(-30), { ...m, id: ++seq }]);
  const reply = (r: Reply, engine = 'Yerel · ücretsiz') => push({ from: 'bot', text: r.text, lines: r.lines, actions: r.actions, engine });

  const runIntent = (id: string, label: string) => {
    const intent = intentsFor(actor).find(i => i.id === id); if (!intent) return;
    push({ from: 'user', text: label });
    reply(intent.run(state, actor, label, Date.now()));
  };

  const send = async (raw = text) => {
    const q = raw.trim(); if (q.length < 2 || busy) return;
    setText(''); push({ from: 'user', text: q });
    const hit = matchIntent(actor, q);
    // DeepSeek modunda da güçlü eşleşme yerelde cevaplanır; bütçe yalnız gerçekten gereken sorulara harcanır.
    if (hit && (mode === 'local' || hit.score >= 2)) { reply(hit.intent.run(state, actor, q, Date.now())); return; }
    if (mode === 'local' || !ai) {
      if (hit) { reply(hit.intent.run(state, actor, q, Date.now())); return; }
      push({ from: 'bot', text: ai ? 'Bunu hazır seçeneklerle cevaplayamadım. Yukarıdan DeepSeek modunu seçerseniz yapay zekâya sorabilirim.' : 'Bunu hazır seçeneklerle cevaplayamadım. Aşağıdaki seçeneklerden birini deneyin.', engine: 'Yerel · ücretsiz' });
      return;
    }
    setBusy(true);
    try {
      const r = await fetch('/api/ai/assist', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ task: 'guide', text: q }) });
      const d = await r.json(); if (!r.ok) throw new Error(d.error || 'İstek tamamlanamadı.');
      push({ from: 'bot', text: d.answer, actions: d.action ? [d.action] : undefined, engine: d.ai ? d.engine : 'Yerel', notice: d.notice });
    } catch (e) { push({ from: 'bot', text: e instanceof Error ? e.message : 'İstek tamamlanamadı.', engine: 'Hata' }) }
    finally { setBusy(false) }
  };

  const go = (href: string) => { router.push(href); if (window.matchMedia('(max-width: 600px)').matches) setOpen(false) };

  return <>
    <button type="button" className={'asst-fab ' + (open ? 'open' : '')} onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="asst-panel" aria-label={open ? 'Asistanı kapat' : 'Asistanı aç'}>
      <Icon name={open ? 'x' : 'sparkle'} size={22} />{!open && <span>Asistan</span>}
    </button>
    {open && <section id="asst-panel" className="asst-panel" role="dialog" aria-label="Site asistanı">
      <header className="asst-head">
        <div><strong>HEB Asistan</strong><small>{mode === 'local' ? 'Hazır cevaplar, ücretsiz' : 'Anlaşılmayan sorular DeepSeek’e gider'}</small></div>
        <div className="seg asst-mode" role="radiogroup" aria-label="Cevap motoru">
          <button type="button" role="radio" aria-checked={mode === 'local'} className={mode === 'local' ? 'active' : ''} onClick={() => pick('local')}>Yerel</button>
          <button type="button" role="radio" aria-checked={mode === 'deepseek'} className={mode === 'deepseek' ? 'active' : ''} disabled={ai === false} title={ai === false ? 'Yapay zekâ anahtarı tanımlı değil' : 'Yalnız hazır cevabı olmayan sorular modele gider'} onClick={() => pick('deepseek')}>DeepSeek</button>
        </div>
      </header>
      <div className="asst-list" ref={list} aria-live="polite">
        {msgs.map(m => <div key={m.id} className={'asst-msg ' + m.from}>
          <p>{m.text}</p>
          {m.lines && <ul>{m.lines.map((l, i) => <li key={i}>{l}</li>)}</ul>}
          {m.notice && <small className="asst-notice">{m.notice}</small>}
          {m.actions && <div className="asst-actions">{m.actions.map(a => <button type="button" key={a.href + a.label} className="btn sm" onClick={() => go(a.href)}>{a.label}<Icon name="arrow" size={12} /></button>)}</div>}
          {m.engine && <span className="asst-engine">{m.engine}</span>}
        </div>)}
        {busy && <div className="asst-msg bot"><p className="asst-typing"><i /><i /><i /></p></div>}
      </div>
      <div className="asst-chips">{chips.map(c => <button type="button" key={c.id} className="chip" onClick={() => runIntent(c.id, c.label)}>{c.label}</button>)}</div>
      <form className="asst-input" onSubmit={e => { e.preventDefault(); void send() }}>
        <input ref={input} id="asst-text" value={text} onChange={e => setText(e.target.value)} maxLength={300} placeholder={actor.role === 'customer' ? 'Ör. Aracım ne zaman hazır olur?' : 'Ör. 34 ABC 123 ne durumda?'} aria-label="Asistana mesaj" />
        <button type="submit" className="btn primary sm" disabled={busy || text.trim().length < 2} aria-label="Gönder"><Icon name="enter" size={14} /></button>
      </form>
    </section>}
  </>;
}
