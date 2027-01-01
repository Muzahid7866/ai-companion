import { test } from 'node:test'
import assert from 'node:assert/strict'
import { breath, collect, compose, prompts, schedule, templates, timeBlocks, worksheets } from './toolkit.ts'
import { goalError } from './goals.ts'
import type { Goal, FoundMessage } from '../types/contract.ts'

const goal = (targetDate: string|null, status: Goal['status']='active'): Goal => ({
  id:targetDate ?? 'none',title:'Study',details:'',createdAt:'2026-12-20',targetDate,status,completedAt:null,
  steps:[{id:'1',text:'Read chapter one',done:false}],
})

test('agenda handles overdue, next seven dates across a year, later and unscheduled', () => {
  const items = [goal('2027-01-08'),goal(null),goal('2026-12-28'),goal('2027-01-06'),
    goal('2026-12-31'),goal('2027-01-07'),goal(null,'archived'),goal(null,'done')]
  const groups = schedule(items,'2026-12-31')
  assert.deepEqual(groups.map(g => g.items.length),[1,1,0,0,0,0,0,1,2,1])
  assert.deepEqual(groups[8].items.map(i => i.targetDate),['2027-01-07','2027-01-08'])
  assert.equal(items[0].targetDate,'2027-01-08')
})

test('library searches steps and both personas and only returns pinned or starred favorites', () => {
  const notes = [{id:'1',text:'Chapter',createdAt:'2027-01-01',pinned:true}]
  const messages: FoundMessage[] = [
    {id:'2',role:'user',persona:'coach',text:'chapter',starred:true,createdAt:'2027-01-03'},
    {id:'3',role:'user',persona:'companion',text:'Chapter',createdAt:'2027-01-02'},
  ]
  const goals = [goal(null)]
  assert.deepEqual(collect(notes,goals,messages,' CHAPTER ',false).map(i=>i.source),['Coach','Companion','Notes','Goals'])
  assert.deepEqual(collect(notes,goals,messages,'',true).map(i=>i.id),['2','1'])
  assert.deepEqual(collect(notes,goals,messages,'unknown',false),[])
  assert.deepEqual(collect([],[],[],'',false),[])
})

test('worksheets skip blank answers and keep headings aligned to sparse input', () => {
  assert.equal(compose(worksheets[0],['  '],'2027-01-01'),'')
  assert.equal(compose(worksheets[0],['',' Fine 😊 '],'2027-01-01'),'Daily journal · 2027-01-01\n\nHow did I feel?\nFine 😊')
})

test('all kits and bilingual prompts fit the existing goal and chat limits', () => {
  for (const [title,...steps] of templates) assert.equal(goalError(title,'','',steps.join('\n')),'')
  for (const [,,en,hi] of prompts) for (const draft of [en,hi]) assert.ok(draft.trim().length && draft.length<=2000)
})

test('breathing pace flips on boundary and stops after background delay', () => {
  assert.deepEqual(breath(2.99,60,3),{label:'Breathe in',left:58,count:1})
  assert.deepEqual(breath(3,60,3),{label:'Breathe out',left:57,count:3})
  assert.equal(breath(10,60,5).label,'Breathe in')
  assert.deepEqual(breath(125,60,5),{label:'Complete',left:0,count:0})
})

test('focus plans never charge a trailing break or exceed the available time', () => {
  assert.deepEqual(timeBlocks(15,25,5),{count:0,pauses:0,spare:15})
  assert.deepEqual(timeBlocks(55,25,5),{count:2,pauses:1,spare:0})
  for (let total=1;total<=180;total++) {
    const {count,pauses,spare}=timeBlocks(total,15,10)
    assert.equal(count*15+pauses*10+spare,total)
    assert.ok(spare>=0 && spare<25)
  }
})

test('saved worksheets, favorite results and agenda steps survive login only for the owner', async t => {
  const { fixture } = await import('../../fixture/auth.mts')
  const { createApi } = await import('./api.ts')
  const { once } = await import('node:events')
  const server = fixture().listen(0,'127.0.0.1')
  t.after(() => { server.close() })
  await once(server,'listening')
  const address = server.address()
  assert.ok(address && typeof address !== 'string')
  const base = 'http://127.0.0.1:'+address.port
  const guest = createApi(base,()=>undefined)
  async function signIn(email: string, create = true) {
    const session = await guest[create ? 'register' : 'login'](email,'FictionalTools123')
    return createApi(base,()=>session.token)
  }
  const owner = await signIn('writer@example.test')
  const other = await signIn('reader@example.test')
  const text = compose(worksheets[1],['A quiet morning'],'2027-01-01')
  const note = await owner.addNote(text,'personal')
  await owner.changeNote(note.id,{pinned:true})
  const turn = await owner.chat('coach','Plan a quiet morning')
  await owner.changeMessage('coach',turn.user.id,{starred:true})
  const [title,...steps] = templates[0]
  const plan = await owner.addGoal({title,details:'',targetDate:'2027-01-02',steps})
  await owner.changeStep(plan.id,plan.steps[0].id,{done:true})
  async function favorites(client: typeof owner) {
    const [notes,chat,coach] = await Promise.all([client.notes(),client.searchMessages('companion','',true),client.searchMessages('coach','',true)])
    return collect(notes.items,[],[...chat.items,...coach.items],'quiet',true)
  }
  const again = await signIn('writer@example.test',false)
  assert.deepEqual((await favorites(again)).map(item=>item.source).sort(),['Coach','Notes'])
  assert.equal(schedule((await again.goals()).items,'2027-01-01')[2].items[0].steps[0].done,true)
  assert.deepEqual(await favorites(other),[])
  assert.deepEqual((await other.goals()).items,[])
})
