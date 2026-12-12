'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { conversationLabels, type EntryDraft, type EntryMode } from '@/lib/ai-conversations';
import { AiConversation } from './ai-conversation';
import { Button } from './ui';
import { Icon } from './icons';
import styles from './ai-conversation.module.css';

const placeholders: Record<EntryMode, string> = {
  inspection: 'Ör. Fren yapınca bir ses geliyor.',
  intake: 'Ör. Araç ilk çalıştığında titriyor.',
  repair: 'Ör. Ön balataları değiştirdim.',
  verify: 'Ör. Kontrolde fren sesi tekrarlanmadı.',
};

export function EntryAssistant({ mode, currentText, onAccept }: {
  mode: EntryMode;
  currentText: string;
  onAccept: (draft: EntryDraft) => void;
}) {
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [applied, setApplied] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (!open || !dialog.current) return;
    const node = dialog.current;
    const trigger = document.activeElement;
    node.showModal();
    return () => {
      node.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus();
    };
  }, [open]);

  return <div>
    <Button size="sm" icon="chat" aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? panelId : undefined}
      onClick={() => { setApplied(false); setOpen(true); }}>Yapay zekâ ile yaz</Button>
    {applied && <p className="small muted" role="status">Taslak forma eklendi. Alanları düzenleyebilirsiniz.</p>}
    {open && createPortal(
      <dialog id={panelId} ref={dialog} className={styles.drawer} aria-labelledby={panelId + '-title'}
        onCancel={e => { e.preventDefault(); e.stopPropagation(); setOpen(false); }}>
        <header className={styles.drawerHead}>
          <div><h2 id={panelId + '-title'}>Yapay zekâ ile yaz</h2><p>{conversationLabels[mode]} · Sohbet hesabınıza kaydedilir</p></div>
          <button type="button" className="icon-btn" aria-label="Sohbeti kapat" onClick={() => setOpen(false)}><Icon name="x" /></button>
        </header>
        <AiConversation mode={mode} initialText={currentText.slice(0, 800)} placeholder={placeholders[mode]}
          onAccept={draft => { onAccept(draft); setOpen(false); setApplied(true); }} />
      </dialog>, document.body)}
  </div>;
}
