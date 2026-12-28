import {createServer} from 'node:http'
import {randomUUID} from 'node:crypto'
import {pathToFileURL} from 'node:url'
export const server=createServer(async(req,res)=>{
 const send=(status,data)=>res.writeHead(status,{'Content-Type':'application/json'}).end(JSON.stringify(data))
 const fail=(status,code)=>send(status,{error:{code,message:'Mock request rejected'}})
 if(req.url!='/v1/chat'||req.method!='POST') return fail(404,'NOT_FOUND')
 if(req.headers.authorization!=='Bearer demo') return fail(401,'UNAUTHORIZED')
 try {
  let body=''
  req.setEncoding('utf8')
  for await(const part of req){body+=part;if(body.length>16000)return fail(413,'TOO_LARGE')}
  const input=JSON.parse(body)
  const {persona,text}=input
  if(Object.keys(input).length!==2||!['companion','coach'].includes(persona)||typeof text!=='string'||!text.trim()||[...text.trim()].length>2000)return fail(400,'INVALID_INPUT')
  const msg=(role,text)=>({id:randomUUID(),role,text,createdAt:new Date().toISOString()})
  send(201,{user:msg('user',text.trim()),assistant:msg('assistant',persona==='coach'?'[Demo] Aaj ka goal kya hai?':'[Demo] Aaj ka din kaisa raha?')})
 }catch{fail(400,'INVALID_INPUT')}
})
if(import.meta.url===pathToFileURL(process.argv[1]).href)server.listen(3000,'127.0.0.1')
