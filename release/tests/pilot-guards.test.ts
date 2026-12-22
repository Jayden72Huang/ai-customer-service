import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadModule } from './support/load-module.ts';
function loadRoute(path: string, overrides: Record<string, unknown>) {
  return loadModule<Record<string, (req: unknown) => Promise<Response>>>(path, overrides);
}
test('foreign-site or different-visitor conversations fail before writes or model calls', async () => {
  const calls: { query: string; values: unknown[] }[] = [];
  const sql = async (parts: TemplateStringsArray, ...values: unknown[]) => {
    const query = parts.join('?'); calls.push({ query, values });
    if (query.includes('SELECT * FROM sites')) return [{ id: 'site-a', settings: {} }];
    if (query.includes('SELECT id FROM conversations')) return [];
    throw new Error('Unexpected write or model preparation');
  };
  const route = loadRoute('src/app/api/chat/route.ts', { '@/lib/db': { getDb: () => sql } });
  const foreign='33333333-3333-4333-8333-333333333333';
  const response=await route.POST(new Request('https://service.example/api/chat',{method:'POST',body:JSON.stringify({api_key:'public-widget-key',message:'hello',conversation_id:foreign,visitor_id:'visitor-a'})}));
  assert.equal(response.status, 404);
  assert.equal(calls.length, 2);
  assert.match(calls[1].query, /site_id = \? AND visitor_id = \?/);
  assert.deepEqual(calls[1].values, [foreign, 'site-a', 'visitor-a']);
});
test('existing conversation without visitor identity is rejected', async () => {
  let calls = 0;
  const route = loadRoute('src/app/api/chat/route.ts', { '@/lib/db': { getDb: () => async () => { calls++; return [{ id: 'site-a', settings: {} }]; } } });
  const response=await route.POST(new Request('https://service.example/api/chat',{method:'POST',body:JSON.stringify({api_key:'key',message:'hello',conversation_id:'33333333-3333-4333-8333-333333333333'})}));
  assert.equal(response.status,400);assert.equal(calls,0);
});
test('unpaid self-service upgrade cannot grant premium or write to database', async () => {
  const route = loadRoute('src/app/api/user/membership/route.ts', {
    '@/lib/auth': { auth: async () => ({ user: { id: 'user' } }) },
    '@/lib/db': { getDb: () => { throw new Error('Must not access database'); } },
  });
  const response = await route.POST({ json: async () => ({ action: 'upgrade' }) });
  assert.equal(response.status, 403);
});
test('unauthenticated membership mutation stays unauthorized', async () => {
  const route = loadRoute('src/app/api/user/membership/route.ts', { '@/lib/auth': { auth: async () => null } });
  assert.equal((await route.POST({})).status, 401);
});
test('legacy downgrade cannot pretend to cancel a billing-managed subscription', async () => {
  const previous = process.env.BILLING_SCHEMA_READY; process.env.BILLING_SCHEMA_READY = 'true';
  let writes = 0;
  try {
    const route = loadRoute('src/app/api/user/membership/route.ts', {
      '@/lib/auth': { auth: async () => ({ user: { id: 'user' } }) },
      '@/lib/db': { getDb: () => async (parts: TemplateStringsArray) => { if (parts.join('').includes('UPDATE')) writes++; return [{ id: 'order' }]; } },
    });
    assert.equal((await route.POST({ json: async () => ({ action: 'downgrade' }) })).status, 409);
    assert.equal(writes, 0);
  } finally { if (previous === undefined) delete process.env.BILLING_SCHEMA_READY; else process.env.BILLING_SCHEMA_READY = previous; }
});
