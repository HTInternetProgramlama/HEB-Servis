import { test } from 'node:test';
import assert from 'node:assert/strict';
import { conversationTurn } from '../lib/server/ai';
import { getConversation, listConversations, requireConversationMode } from '../lib/server/ai-conversations';
import { db } from '../lib/server/database';
import { flattenState } from '../lib/server/repository';
import { seed } from '../lib/seed';
import type { Actor } from '../lib/types';
import { conversationInspectionContext, type ConversationMessage } from '../lib/ai-conversations';

const technician: Actor = { userId: 'tech-1', name: 'Teknisyen', role: 'technician' };
const other: Actor = { ...technician, userId: 'tech-2' };
const id = '29d38cff-cd3b-44f6-bb89-e2111eacab93';

test('sohbet araçları role göre sınırlandırılır', () => {
  assert.equal(requireConversationMode(technician, 'repair'), 'repair');
  assert.throws(() => requireConversationMode(technician, 'ask'), { status: 403 });
  assert.throws(() => requireConversationMode({ ...technician, role: 'customer' }, 'repair'), { status: 403 });
  assert.throws(() => requireConversationMode(technician, 'unknown'), { status: 400 });
});

test('ikinci mesaj kayıtlı taslağı kullanır, kişisel veri maskelenir ve oturum yalnız sahibine açılır', async t => {
  process.env.DATABASE_URL = 'postgres://test:test@127.0.0.1:5432/test';
  process.env.DEEPSEEK_API_KEY = 'conversation-mock';
  process.env.AI_DAILY_LIMIT = '20';
  const pool = db();
  t.after(() => pool.end());
  const sample = seed();
  const job = sample.jobs.find(candidate => candidate.inspections.length > 0)!;
  job.technicianId = technician.userId;
  const inspection = job.inspections[0];
  inspection.item = 'Fren ve sıvı kontrolü';
  inspection.note = `${sample.customers[0].name} için seviye düşük bulundu.`;
  const context = { jobId: job.id, inspectionId: inspection.id };
  const rows = flattenState(sample);
  const messages: ConversationMessage[] = [];
  const calls: string[] = [];
  const row = () => ({ id, mode: 'repair', title: 'Fren notu', updated_at: new Date(), messages: messages.slice() });
  t.mock.method(pool, 'query', async (sql: string, values: unknown[] = []) => {
    if (sql.startsWith('select jsonb_build_object')) {
      return { rows: [{ data: { ...rows, control: { revision: 0, seq_customer: 0, seq_appointment: 0, seq_job: 0 } } }] };
    }
    if (sql.includes('from ai_requests')) return { rows: [{ n: 0 }] };
    if (sql.startsWith('insert into ai_requests')) return { rows: [] };
    if (sql.startsWith('insert into ai_conversations')) {
      assert.equal(values[0], technician.userId);
      messages.push(...JSON.parse(String(values[3])));
      return { rows: [row()] };
    }
    if (sql.startsWith('update ai_conversations')) {
      assert.deepEqual(values.slice(1, 5), [id, technician.userId, 'repair', 2]);
      messages.push(...JSON.parse(String(values[0])));
      return { rows: [row()] };
    }
    if (sql.includes('where id=$1 and user_id=$2')) {
      return { rows: values[0] === id && values[1] === technician.userId ? [row()] : [] };
    }
    if (sql.includes('where user_id=$1 and mode=any')) {
      assert.ok(!(values[1] as string[]).includes('ask'));
      return { rows: values[0] === technician.userId ? [row()] : [] };
    }
    throw new Error('Beklenmeyen sorgu');
  });
  t.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    calls.push(body.messages[1].content);
    const note = calls.length === 1 ? 'Fren ve sıvı kontrolü bulgusuna yönelik onarım yapıldı.' : 'Fren ve sıvı bulgusu giderildi.';
    return Response.json({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify({
      item: '', note, result: null, reply: 'Taslak hazır.',
    }) } }] });
  });
  const request = { mode: 'repair', text: 'Onarımını yaptık. Formu doldurur musun?', inspectionContext: context };
  await assert.rejects(conversationTurn(other, request), { status: 404 });
  assert.equal(calls.length, 0);
  const first = await conversationTurn(technician, request);
  assert.equal(first.session.messages.length, 2);
  assert.deepEqual(conversationInspectionContext(first.session), context);
  const input = JSON.parse(calls[0]);
  assert.equal(input.seciliBulgu.bulgu, inspection.item);
  assert.match(input.seciliBulgu.muayeneNotu, /seviye düşük/);
  assert.equal(input.seciliBulgu.kayitliOnarim, '');
  await assert.rejects(conversationTurn(technician, {
    ...request, sessionId: id, inspectionContext: { ...context, inspectionId: job.inspections[1].id },
  }), { status: 409 });
  assert.ok(!first.session.messages[0].text.includes(sample.customers[0].name));
  assert.ok(!calls[0].includes(sample.customers[0].name));
  const second = await conversationTurn(technician, { mode: 'repair', sessionId: id, text: 'Daha kısa yaz.' });
  assert.match(calls[1], /Fren ve sıvı kontrolü bulgusuna yönelik onarım yapıldı/);
  assert.equal(JSON.parse(calls[1]).seciliBulgu.bulgu, inspection.item);
  assert.equal(second.session.messages[3].draft?.note, 'Fren ve sıvı bulgusu giderildi.');
  assert.equal((await getConversation(technician, id)).messages.length, 4);
  await assert.rejects(getConversation(other, id), { status: 404 });
  assert.deepEqual((await listConversations(other, null, null)).sessions, []);
  assert.equal((await listConversations(technician, null, null)).sessions[0].id, id);
});
