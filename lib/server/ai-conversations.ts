import {
  conversationModes, conversationPageSize, conversationTurnLimit,
  type Conversation, type ConversationMessage, type ConversationMode, type ConversationSummary, type InspectionContext,
} from '../ai-conversations';
import { can } from '../rules';
import type { Actor } from '../types';
import { db, readState } from './database';
import { fail } from './errors';
import { visibleState } from './service';
import { knowledgeVault } from './workshop-knowledge';

type SummaryRow = Omit<ConversationSummary, 'updatedAt'> & { updated_at: Date };
type ConversationRow = SummaryRow & Pick<Conversation, 'messages'>;
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const summary = ({ id, mode, title, updated_at }: SummaryRow): ConversationSummary => ({ id, mode, title, updatedAt: updated_at.toISOString() });
const conversation = (row: ConversationRow): Conversation => ({ ...summary(row), messages: row.messages });

export function requireConversationMode(actor: Actor, raw: unknown): ConversationMode {
  const mode = conversationModes.find(value => value === raw);
  if (!mode) return fail(400, 'Geçersiz sohbet türü.');
  const permission = mode === 'intake' ? 'job.create' : mode === 'ask' ? 'reports.read' : 'inspection.write';
  if (!can(actor, permission)) return fail(403, 'Bu sohbet için yetkiniz yok.');
  return mode;
}

export async function listConversations(actor: Actor, rawMode: string | null, rawOffset: string | null) {
  if (!can(actor, 'inspection.write')) return fail(403, 'Sohbet geçmişine erişim yetkiniz yok.');
  const modes = rawMode === null
    ? conversationModes.filter(mode => mode === 'intake' ? can(actor, 'job.create') : mode === 'ask' ? can(actor, 'reports.read') : true)
    : [requireConversationMode(actor, rawMode)];
  const offset = rawOffset === null ? 0 : Number(rawOffset);
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > 100_000) return fail(400, 'Geçersiz sayfa.');
  const { rows } = await db().query<SummaryRow>(
    `select id, mode, title, updated_at from ai_conversations where user_id=$1 and mode=any($2::text[])
     order by updated_at desc,id desc limit $3 offset $4`,
    [actor.userId, modes, conversationPageSize + 1, offset]);
  let sessions=rows.slice(0,conversationPageSize).map(summary);
  if(sessions.some(row=>row.mode==='guide'||row.mode==='ask')){
    const vault=knowledgeVault(visibleState((await readState()).state,actor));
    sessions=sessions.map(row=>({...row,title:vault.restore(row.title)}));
  }
  return { sessions, nextOffset: rows.length > conversationPageSize ? offset + conversationPageSize : null };
}

export async function getConversation(actor: Actor, id: unknown): Promise<Conversation> {
  if (!can(actor, 'inspection.write')) return fail(403, 'Sohbet geçmişine erişim yetkiniz yok.');
  if (typeof id !== 'string' || !uuid.test(id)) return fail(400, 'Geçersiz sohbet.');
  const { rows: [row] } = await db().query<ConversationRow>(
    'select id,mode,title,updated_at,messages from ai_conversations where id=$1 and user_id=$2', [id, actor.userId]);
  if (!row) return fail(404, 'Sohbet bulunamadı.');
  requireConversationMode(actor, row.mode);
  if (row.mode === 'ask' || row.mode === 'guide') {
    const { state } = await readState();
    const vault = knowledgeVault(visibleState(state, actor));
    return { ...conversation(row),title:vault.restore(row.title), messages: row.messages.map(message => ({ ...message, text: vault.restore(message.text), details: message.details?.map(vault.restore) })) };
  }
  return conversation(row);
}

export async function appendConversation(actor: Actor, mode: ConversationMode, previous: Conversation | null, user: string, reply: Omit<ConversationMessage, 'role'>, inspectionContext?: InspectionContext) {
  const messages: ConversationMessage[] = [
    { role: 'user', text: user, ...(!previous && inspectionContext ? { inspectionContext } : {}) },
    { role: 'assistant', ...reply },
  ];
  const encoded = JSON.stringify(messages);
  const { rows: [row] } = previous
    ? await db().query<ConversationRow>(
      `update ai_conversations set messages=messages || $1::jsonb, updated_at=now()
       where id=$2 and user_id=$3 and mode=$4 and jsonb_array_length(messages)=$5 and $5 < $6
       returning id,mode,title,updated_at,messages`, [encoded, previous.id, actor.userId, mode, previous.messages.length, conversationTurnLimit * 2])
    : await db().query<ConversationRow>(
      `insert into ai_conversations (user_id,mode,title,messages) values ($1,$2,$3,$4::jsonb)
       returning id,mode,title,updated_at,messages`, [actor.userId, mode, user.slice(0, 120), encoded]);
  if (!row) return fail(409, 'Sohbet başka bir sekmede değişti. Yeniden açıp devam edin.');
  return conversation(row);
}
