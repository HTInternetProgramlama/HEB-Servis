'use client';
/** Ortak sohbet görünümü: mesaj geçmişi, yazıyor göstergesi, gönderince temizlenen giriş kutusu. */
import { useEffect, useRef, useState } from 'react';
import { Icon } from './icons';

export interface ChatMsg { id: number; role: 'user' | 'assistant'; text: string; extra?: React.ReactNode; engine?: string; ai?: boolean; notice?: string }
let seq = 0;
export const msgId = () => ++seq;
/** Sunucuya gönderilecek geçmiş: son 6 mesajın düz metni. */
export const historyOf = (msgs: ChatMsg[]) => msgs.filter(m => m.text).slice(-6).map(m => ({ role: m.role, text: m.text }));

export function useChat(greeting?: string) {
  const [msgs, setMsgs] = useState<ChatMsg[]>(() => greeting ? [{ id: msgId(), role: 'assistant', text: greeting }] : []);
  const [busy, setBusy] = useState(false);
  const add = (m: Omit<ChatMsg, 'id'>) => setMsgs(x => [...x.slice(-40), { ...m, id: msgId() }]);
  /** Kullanıcı mesajını ekler, cevabı bekler; geçmiş, yeni mesajdan ÖNCEKİ konuşmadır. */
  const send = async (text: string, ask: (history: ReturnType<typeof historyOf>) => Promise<Omit<ChatMsg, 'id' | 'role'>>) => {
    const history = historyOf(msgs);
    add({ role: 'user', text });
    setBusy(true);
    try { add({ role: 'assistant', ...(await ask(history)) }) }
    catch (e) { add({ role: 'assistant', text: e instanceof Error ? e.message : 'İstek tamamlanamadı.', engine: 'Hata' }) }
    finally { setBusy(false) }
  };
  const reset = () => setMsgs(greeting ? [{ id: msgId(), role: 'assistant', text: greeting }] : []);
  return { msgs, busy, send, add, reset };
}

export function ChatLog({ msgs, busy, empty }: { msgs: ChatMsg[]; busy: boolean; empty?: React.ReactNode }) {
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }) }, [msgs.length, busy]);
  return <div className="chat-log" aria-live="polite">
    {!msgs.length && empty}
    {msgs.map(m => <div key={m.id} className={'chat-msg ' + m.role}>
      {m.notice && <small className="chat-notice"><Icon name="alert" size={12} />{m.notice}</small>}
      {m.text && <p>{m.text}</p>}
      {m.extra}
      {m.engine && <span className="chat-engine">{m.engine}</span>}
    </div>)}
    {busy && <p className="asst-wait">Yanıt hazırlanıyor…</p>}
    <div ref={end} />
  </div>;
}

export function ChatInput({ onSend, busy, placeholder, id, min = 2 }: { onSend: (t: string) => void; busy: boolean; placeholder: string; id: string; min?: number }) {
  const [text, setText] = useState('');
  const submit = () => { const t = text.trim(); if (t.length < min || busy) return; setText(''); onSend(t) };
  return <form className="chat-input" onSubmit={e => { e.preventDefault(); submit() }}>
    <textarea id={id} rows={1} value={text} maxLength={500} placeholder={placeholder} aria-label="Mesaj"
      onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit() } }} />
    <button type="submit" className="btn primary" disabled={busy || text.trim().length < min}>Gönder</button>
  </form>;
}
