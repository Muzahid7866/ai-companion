import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createApi,ApiError} from './api.ts';
test('uses shared chat contract and bearer token',async()=>{
  const api=createApi('http://localhost:3000/',()=> 'test',async (url,init)=>{
    assert.equal(url,'http://localhost:3000/v1/chat');
    assert.equal(init?.method,'POST');assert.equal((init?.headers as Record<string,string>).Authorization,'Bearer test');
    assert.deepEqual(JSON.parse(init?.body as string),{persona:'coach',text:'Hello',memoryId:'note-1'});
    return new Response(JSON.stringify({user:{text:'Hello'},assistant:{text:'Hi'}}),{status:201});
  });
  assert.equal((await api.chat('coach','Hello','note-1')).assistant.text,'Hi');
});
test('maps API errors and handles empty 204',async()=>{
  let fail=true;
  const api=createApi('https://example.test',()=>undefined,async()=>fail?new Response(JSON.stringify({error:{code:'UNAUTHORIZED',message:'Sign in'}}),{status:401}):new Response(null,{status:204}));
  await assert.rejects(api.messages('companion'),(err:unknown)=>err instanceof ApiError&&err.code==='UNAUTHORIZED');
  fail=false;assert.equal(await api.logout(),undefined);
});
