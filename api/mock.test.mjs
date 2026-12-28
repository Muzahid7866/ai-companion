import {test,after} from 'node:test'
import assert from 'node:assert/strict'
import {server} from './mock.mjs'
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
after(()=>server.close())
const chat=(persona,token='demo',extra={})=>fetch('http://127.0.0.1:'+server.address().port+'/v1/chat',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({persona,text:'Hi',...extra})})
for(const p of ['coach','companion'])test(p,async()=>{
 const r=await chat(p)
 assert.equal(r.status,201)
 const turn=await r.json()
 assert.equal(turn.user.text,'Hi')
 assert.equal(turn.assistant.role,'assistant')
 assert.match(turn.assistant.text,p==='coach'?/goal/:/din/)
})
test('bad token',async()=>assert.equal((await chat('coach','bad')).status,401))
test('reject owner override',async()=>assert.equal((await chat('coach','demo',{ownerId:3})).status,400))
