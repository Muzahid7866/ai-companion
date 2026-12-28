import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
import {randomUUID} from 'node:crypto'
const src=readFileSync(new URL('preview.html',import.meta.url),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1]
class Node {
 constructor(){ this.children=[];this.handlers={};this.value='';this.textContent='';this.dataset={};this.classList={toggle(){}} }
 addEventListener(name,fn){this.handlers[name]=fn}
 replaceChildren(){this.children=[]}
 append(...children){this.children.push(...children)}
 setAttribute(){}
 focus(){}
 scrollIntoView(){}
 get lastElementChild(){return this.children.at(-1)}
 fire(name){this.handlers[name]({preventDefault(){}})}
}
function start(storage) {
 const ids=new Map();const get=id=>{if(!ids.has(id))ids.set(id,new Node());return ids.get(id)}
 const pages=['home','chat','memory'].map(page=>Object.assign(new Node(),{dataset:{page}}))
 const roles=['companion','coach'].map(persona=>Object.assign(new Node(),{dataset:{persona}}))
 const doc={getElementById:get,querySelectorAll:q=>q==='[data-page]'?pages:roles,createElement:()=>new Node()}
 vm.runInNewContext(src,{document:doc,localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},crypto:{randomUUID},alert:()=>{}});
 return {get,pages,roles}
}
test('fixture chat and explicit memory save/search/delete across fresh page state',()=>{
 const storage=new Map()
 let ui=start(storage);ui.roles[0].fire('click');ui.get('chatInput').value='Aaj mera interview hai';ui.get('chatForm').fire('submit')
 assert.equal(ui.get('messages').children[1].textContent,'Aaj mera interview hai')
 assert.match(ui.get('messages').children[2].textContent,/\[Demo\]/)
 ui.get('memoryShortcut').fire('click');ui.get('noteInput').value='Keys in the top drawer';ui.get('noteForm').fire('submit')
 assert.equal(ui.get('notes').children[0].children[0].textContent,'Keys in the top drawer')
 ui=start(storage);ui.pages[2].fire('click');ui.get('search').value='drawer';ui.get('search').fire('input');
 assert.equal(ui.get('notes').children[0].children[0].textContent,'Keys in the top drawer')
 ui.get('notes').children[0].children[1].fire('click')
 assert.equal(ui.get('notes').children[0].textContent,'No matching memories.')
 assert.deepEqual(JSON.parse(storage.get('companion.demo.notes.v1')),[])
})
