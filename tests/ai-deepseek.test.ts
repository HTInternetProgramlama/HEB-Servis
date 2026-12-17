import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { budgetLimit, deepseek } from '../lib/server/ai';


const schema = z.object({ answer: z.string() });
test('DeepSeek görseli gerçek image_url bloğunda iletir; düz metin gibi göndermez',async()=>{
  process.env.DEEPSEEK_API_KEY='sk-test';
  await withFetch([ok('{"answer":"Fotoğraf incelendi"}')],async calls=>{
    const result=await deepseek()!.run('sistem','seçili aracın teknik bağlamı',schema,500,'low',{mime:'image/jpeg',data:'aW1hZ2U='});
    assert.equal(result.data?.answer,'Fotoğraf incelendi');
    const body=JSON.parse(String(calls[0].body));
    assert.equal(body.messages[1].content[1].type,'image_url');
    assert.equal(body.messages[1].content[1].image_url.url,'data:image/jpeg;base64,aW1hZ2U=');
  });
});
function withFetch(replies: (() => Response)[], run: (calls: RequestInit[]) => Promise<void>) {
  const original = globalThis.fetch; const calls: RequestInit[] = []; let i = 0;
  globalThis.fetch = (async (_url: string, init: RequestInit) => { calls.push(init); return replies[Math.min(i++, replies.length - 1)]() }) as typeof fetch;
  return run(calls).finally(() => { globalThis.fetch = original });
}
const ok = (content: string, finish = 'stop') => () => Response.json({ model: 'deepseek-flash', usage: { prompt_tokens: 10, completion_tokens: 5 }, choices: [{ finish_reason: finish, message: { content } }] });

test('DeepSeek: anahtar yoksa veya yer tutucuysa sağlayıcı kapalıdır', () => {
  delete process.env.DEEPSEEK_API_KEY; assert.equal(deepseek(), null);
  process.env.DEEPSEEK_API_KEY = 'BURAYA_DEEPSEEK_ANAHTARI'; assert.equal(deepseek(), null);
});

test('DeepSeek: JSON kipi, şema doğrulama ve anahtarın yalnız başlıkta gitmesi', async () => {
  process.env.DEEPSEEK_API_KEY = 'sk-test';
  await withFetch([ok('{"answer":"tamam"}')], async calls => {
    const r = await deepseek()!.run('sistem', 'soru', schema, 100, 'low');
    assert.deepEqual(r.data, { answer: 'tamam' });
    const body = JSON.parse(String(calls[0].body));
    assert.equal(body.response_format.type, 'json_object');
    assert.deepEqual(body.thinking, { type: 'disabled' }, 'kısa görevde düşünme kapalı');
    assert.match(body.messages[0].content, /JSON/);
    assert.equal((calls[0].headers as Record<string, string>).Authorization, 'Bearer sk-test');
    assert.ok(!String(calls[0].body).includes('sk-test'));
  });
});

test('DeepSeek: geçersiz cevapta bir kez yeniden dener, token toplar', async () => {
  process.env.DEEPSEEK_API_KEY = 'sk-test';
  await withFetch([ok('{"yanlis":1}'), ok('{"answer":"ikinci"}')], async calls => {
    const r = await deepseek()!.run('s', 'p', schema, 100, 'low');
    assert.equal(calls.length, 2); assert.equal(r.data?.answer, 'ikinci'); assert.equal(r.input, 20);
  });
  await withFetch([ok('{"answer":"yarim', 'length')], async () => {
    assert.equal((await deepseek()!.run('s', 'p', schema, 100, 'low')).data, null);
  });
});

test('DeepSeek: HTTP hataları sınıflandırılır', async () => {
  process.env.DEEPSEEK_API_KEY = 'sk-test';
  for (const [status, kind] of [[401, 'auth'], [402, 'balance'], [429, 'busy'], [503, 'busy']] as const)
    await withFetch([() => new Response('{}', { status })], async () => {
      await assert.rejects(deepseek()!.run('s', 'p', schema, 100, 'low'), (e: Error) => e.message === kind);
    });
});

test('DeepSeek: düşünme modu varsayılan kapalı; yalnız DEEPSEEK_THINKING=on ile medium görevde açılır', async () => {
  process.env.DEEPSEEK_API_KEY = 'sk-test';
  delete process.env.DEEPSEEK_THINKING;
  await withFetch([ok('{"answer":"x"}')], async calls => {
    await deepseek()!.run('s', 'p', schema, 1000, 'medium');
    const body = JSON.parse(String(calls[0].body));
    assert.deepEqual(body.thinking, { type: 'disabled' }); assert.equal(body.max_tokens, 1000);
  });
  process.env.DEEPSEEK_THINKING = 'on';
  await withFetch([ok('{"answer":"x"}')], async calls => {
    await deepseek()!.run('s', 'p', schema, 1000, 'medium');
    const body = JSON.parse(String(calls[0].body));
    assert.equal(body.thinking, undefined); assert.ok(body.max_tokens > 1000);
  });
  delete process.env.DEEPSEEK_THINKING;
});

test('DeepSeek: token sınırına takılan cevap yeniden denenmez (bütçe korunur)', async () => {
  process.env.DEEPSEEK_API_KEY = 'sk-test';
  const cut = () => new Response(JSON.stringify({ model: 'm', usage: { prompt_tokens: 10, completion_tokens: 100 }, choices: [{ finish_reason: 'length', message: { content: '{"answ' } }] }), { status: 200 });
  await withFetch([cut, cut], async calls => {
    const r = await deepseek()!.run('s', 'p', schema, 100, 'low');
    assert.equal(r.data, null); assert.equal(calls.length, 1);
  });
});


test('AI bütçesi: sıfır kapatır, geçersiz ve sonsuz limitler varsayılana döner', () => {
  assert.equal(budgetLimit('0', 20), 0);
  for (const value of [undefined, '', ' ', '-1', 'Infinity', 'NaN', '1.5']) assert.equal(budgetLimit(value, 20), 20);
  assert.equal(budgetLimit('12', 20), 12);
});



test('Görünüm asistanı değişikliği modelin sözüne göre değil gerçek farka göre raporlar', async () => {
  const { themeDiff } = await import('../lib/server/ai');
  const { normalizeBranding } = await import('../lib/branding');
  const base = normalizeBranding(undefined);
  assert.deepEqual(themeDiff(base, { sidebar: base.sidebar, accent: base.accent }), []);
  assert.deepEqual(themeDiff(base, { hiddenNav: ['/stok'] }), ['menüdeki sayfalar']);
  assert.deepEqual(themeDiff({ ...base, hiddenNav: ['/stok'] }, { hiddenNav: [] }), ['menüdeki sayfalar']);
});
