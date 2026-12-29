import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createApi,ApiError} from './api.ts';
test('a saved text-only voice reply is delivered once, while missing fields are rejected', async () => {
  const createdAt = new Date().toISOString()
  const turn = {
    user: { id: 'u', role: 'user', text: 'Transcript', createdAt },
    assistant: { id: 'a', role: 'assistant', text: 'Text fallback', createdAt },
  }
  const audio = new Blob(['synthetic'], { type: 'audio/mp4' })
  let calls = 0
  const client = (body: unknown) => createApi('http://localhost:3000', () => 'synthetic', async () => {
    calls++
    return Response.json(body, { status: 201 })
  })
  const result = await client({ ...turn, audioBase64: '' }).voice('companion', audio)
  assert.deepEqual(result, { ...turn, audioBase64: '' })
  assert.equal(calls, 1)
  for (const body of [turn, { ...turn, audioBase64: null }, { audioBase64: '' }]) {
    await assert.rejects(client(body).voice('coach', audio), { code: 'INVALID_RESPONSE' })
  }
})
test('uses shared chat contract and bearer token',async()=>{
  const api=createApi('http://localhost:3000/',()=> 'test',async (url,init)=>{
    assert.equal(url,'http://localhost:3000/v1/chat');
    assert.equal(init?.method,'POST');assert.equal((init?.headers as Record<string,string>).Authorization,'Bearer test');
    assert.deepEqual(JSON.parse(init?.body as string),{persona:'coach',text:'Hello',memoryId:'note-1'});
    const createdAt = new Date().toISOString()
    return Response.json({
      user: { id: 'u', role: 'user', text: 'Hello', createdAt },
      assistant: { id: 'a', role: 'assistant', text: 'Hi', createdAt },
    }, { status: 201 })
  });
  assert.equal((await api.chat('coach','Hello','note-1')).assistant.text,'Hi');
});
test('maps API errors and handles empty 204',async()=>{
  let fail=true;
  const api=createApi('https://example.test',()=>undefined,async()=>fail?new Response(JSON.stringify({error:{code:'UNAUTHORIZED',message:'Sign in'}}),{status:401}):new Response(null,{status:204}));
  await assert.rejects(api.messages('companion'),(err:unknown)=>err instanceof ApiError&&err.code==='UNAUTHORIZED');
  fail=false;assert.equal(await api.logout(),undefined);
});

test('a stalled body times out, aborts the transport and never retries a write', async () => {
  let calls = 0
  let aborted = false
  const api = createApi('http://localhost:3001', () => undefined, async (_, init) => {
    calls++
    init?.signal?.addEventListener('abort', () => { aborted = true })
    const response = new Response(null, { status: 201 })
    response.json = () => new Promise(() => {})
    return response
  }, 40)
  await assert.rejects(api.addNote('Synthetic'), { code: 'TIMEOUT' })
  assert.equal(calls, 1)
  assert.equal(aborted, true)
})

test('invalid successful responses cannot replace history or confirm a deletion', async () => {
  const bad = (data: unknown, status = 200) =>
    createApi('https://example.test', () => undefined, async () => Response.json(data, { status }))
  const error = { code: 'INVALID_RESPONSE' }
  await assert.rejects(bad({ items: [null] }).messages('coach'), error)
  await assert.rejects(bad({ items: [{ id: 'a', text: 33 }] }).notes(), error)
  await assert.rejects(bad({ user: {}, assistant: {} }, 201).chat('coach', 'test'), error)
  await assert.rejects(bad({}).removeAccount('SyntheticDemo123'), error)
  await assert.rejects(bad({ token: 'demo' }).login('a@example.test', 'SyntheticDemo123'), error)
})

test('reopened tabs wait for a write, refuse duplicates and keep other conversations independent', async () => {
  let finish!: (response: Response) => void
  const delayed = new Promise<Response>(resolve => { finish = resolve })
  const calls: string[] = []
  const api = createApi('http://localhost:3001', () => 'synthetic', async (url, init) => {
    calls.push(String(url).split('/v1/')[1])
    if (init?.method === 'POST') return delayed
    return Response.json({ items: [] })
  })
  const sending = api.chat('coach', 'Hello')
  const history = api.messages('coach')
  await assert.rejects(api.chat('coach', 'Hello'), { code: 'WRITE_PENDING' })
  await assert.rejects(api.clearChat('coach'), { code: 'WRITE_PENDING' })
  await api.messages('companion')
  assert.deepEqual(calls, ['chat', 'messages?persona=companion'])
  finish(new Response(null, { status: 503 }))
  await assert.rejects(sending, { status: 503 })
  assert.deepEqual(await history, { items: [] })
  assert.deepEqual(calls, ['chat', 'messages?persona=companion', 'messages?persona=coach'])
})

test('nonlocal HTTP, embedded credentials and duplicate version prefixes are rejected', () => {
  for (const url of ['http://example.test', 'https://a:b@example.test', 'https://example.test/v1']) {
    assert.throws(() => createApi(url, () => undefined))
  }
})
