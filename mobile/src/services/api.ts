import type {Persona,Session,Message,Turn,Note,Items} from '../types/contract';
export class ApiError extends Error {
  readonly status:number; readonly code:string;
  constructor(status:number,code:string,message:string){super(message);this.name='ApiError';this.status=status;this.code=code}
}
export function createApi(base:string,token:()=>string|undefined, transport:typeof fetch=fetch){
  const url=base.replace(/\/+$/,'');
  if(!/^https?:\/\//i.test(url))throw new Error('Set a full API origin, e.g. https://api.example.com');
  async function request<T>(route:string,method='GET',body?:unknown):Promise<T>{
    const headers:Record<string,string>={Accept:'application/json'};
    const auth=token();if(auth)headers.Authorization='Bearer '+auth;
    const multipart = body instanceof FormData;
    if(body!==undefined && !multipart)headers['Content-Type']='application/json';
    const response=await transport(url+'/v1'+route,{method,headers,...(body===undefined?{}:{body:multipart ? body : JSON.stringify(body)})});
    if(response.status===204)return undefined as T;
    const data=await response.json().catch((error: unknown) => {
      if (response.ok) throw error;
      return null;
    });
    if(!response.ok)throw new ApiError(response.status,data?.error?.code??'UNKNOWN',data?.error?.message??'Request failed');
    return data as T;
  }
  return {
    register:(email:string,password:string)=>request<Session>('/register','POST',{email,password}),
    login:(email:string,password:string)=>request<Session>('/login','POST',{email,password}),
    logout:()=>request<void>('/session','DELETE'),
    removeAccount:(password:string)=>request<void>('/me','DELETE',{password}),
    messages:(persona:Persona)=>request<Items<Message>>('/messages?persona='+persona),
    clearChat:(persona:Persona)=>request<void>('/messages?persona='+persona,'DELETE'),
    chat:(persona:Persona,text:string,memoryId?:string)=>request<Turn>('/chat','POST',{persona,text,...(memoryId?{memoryId}:{})}),
    voice:(persona:Persona,audio:Blob | {uri:string;name:string;type:'audio/mp4'},memoryId?:string)=>{
      const form=new FormData()
      form.append('persona',persona)
      if(memoryId)form.append('memoryId',memoryId)
      form.append('audio',audio as Blob)
      return request<Turn & {audioBase64:string}>('/voice','POST',form)
    },
    notes:(q='')=>request<Items<Note>>('/memories'+(q?'?q='+encodeURIComponent(q):'')),
    addNote:(text:string)=>request<Note>('/memories','POST',{text}),
    deleteNote:(id:string)=>request<void>('/memories/'+encodeURIComponent(id),'DELETE')
  };
}
