'use client';
import { useId, useRef, useState } from 'react';
import { messageLimit, type Conversation, type EntryDraft, type EntryMode } from '@/lib/ai-conversations';
import { AiConversation, openConversationHistory } from './ai-conversation';
import { Button } from './ui';
import styles from './ai-conversation.module.css';

const placeholders: Record<EntryMode, string> = {
  inspection: 'Ör. Akü testi normal çıktı, ölçüm 12,6 V.',
  intake: 'Ör. Araç ilk çalıştığında titriyor.',
  repair: 'Ör. Ön fren balatalarını değiştirdim.',
  verify: 'Ör. Fren sesi son kontrolde tekrarlanmadı.',
};

export function EntryAssistant({ mode, currentText, onAccept }: {
  mode: EntryMode;
  currentText: string;
  onAccept: (draft: EntryDraft) => void;
}) {
  const panelId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [initialText, setInitialText] = useState<string | null>(null);
  const [restored, setRestored] = useState<{ session: Conversation; version: number }>();
  const [applied, setApplied] = useState(false);

  function focusComposer() {
    requestAnimationFrame(() => panel.current?.querySelector('textarea')?.focus());
  }

  function toggle() {
    if (open) { setOpen(false); return; }
    if (initialText === null) setInitialText(currentText.slice(0, messageLimit(mode)));
    setOpen(true);
    focusComposer();
  }

  return <div>
    <Button size="sm" icon="chat" aria-expanded={open} aria-controls={initialText !== null ? panelId : undefined} onClick={toggle}>
      {open ? 'Yazım yardımını kapat' : 'Yapay zekâ ile yaz'}
    </Button>
    {initialText !== null && <div id={panelId} ref={panel} className={styles.inlineEntry} hidden={!open}>
      <AiConversation key={restored?.version ?? 0} layout="inline" mode={mode}
        placeholder={placeholders[mode]} initialText={restored ? '' : initialText} initialSession={restored?.session}
        onOpenHistory={() => openConversationHistory({
          mode,
          onResume: session => {
            if (session.mode !== mode || !panel.current?.isConnected) return;
            setRestored(previous => ({ session, version: (previous?.version ?? 0) + 1 }));
            setApplied(false);
            setOpen(true);
            focusComposer();
          },
        })}
        onSent={() => setApplied(false)}
        onAccept={draft => { onAccept(draft); setApplied(true); }} />
    </div>}
    {applied && <p className="small muted" role="status">Taslak forma eklendi. Sohbeti sürdürebilir veya formu kaydedebilirsiniz.</p>}
  </div>;
}
