import type { InspectionResult } from './types';

export const entryModes = ['inspection', 'intake', 'repair', 'verify'] as const;
export const conversationModes = [...entryModes, 'ask', 'guide'] as const;
export type EntryMode = typeof entryModes[number];
export type ConversationMode = typeof conversationModes[number];

export const conversationLabels: Record<ConversationMode, string> = {
  inspection: 'Kontrol bulgusu', intake: 'Araç kabulü', repair: 'Onarım',
  verify: 'Son kontrol', ask: 'Atölyeye sor', guide: 'Yardım masası',
};

export interface EntryDraft { item: string; note: string; result: InspectionResult | null }
export interface InspectionContext { jobId: string; inspectionId: string }

export function conversationInspectionContext(session?: Conversation | null) {
  return session?.messages[0]?.inspectionContext;
}

export function sameInspectionContext(a?: InspectionContext, b?: InspectionContext) {
  return a?.jobId === b?.jobId && a?.inspectionId === b?.inspectionId;
}

export interface ConversationMessage {
  recordContext?: { vehicleId?: string; jobId?: string };
  action?: { href: string; label: string };
  inspectionContext?: InspectionContext;
  role: 'user' | 'assistant';
  text: string;
  draft?: EntryDraft;
  details?: string[];
}
export interface ConversationSummary {
  id: string;
  mode: ConversationMode;
  title: string;
  updatedAt: string;
}
export interface Conversation extends ConversationSummary {
  messages: ConversationMessage[];
}

export const conversationPageSize = 30;
export const conversationTurnLimit = 50;
export const messageLimit = (mode: ConversationMode) => mode === 'guide' ? 300 : mode === 'ask' ? 500 : 800;
