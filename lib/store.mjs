import { get, put, head, list, BlobPreconditionFailedError } from '@vercel/blob'
import { createHmac, timingSafeEqual } from 'node:crypto'
const env=process.env
export const supabaseReady=()=>Boolean(env.SUPABASE_URL && env.SUPABASE_PUBLISHABLE_KEY && env.TV_DB_KEY)
export function mac(message,key=env.TV_SESSION){
 if(!key) throw Error('Signing unavailable')
 return createHmac('sha256',key).update(message).digest('hex')
}
export function equal(a,b){
 return typeof a==='string' && typeof b==='string' && !!a && Buffer.byteLength(a)===Buffer.byteLength(b) && timingSafeEqual(Buffer.from(a),Buffer.from(b))
}
async function sql(operation,key,value,rev){
 const r=await fetch(env.SUPABASE_URL+'/rest/v1/rpc/terrivant_store',{method:'POST',headers:{'Content-Type':'application/json',apikey:env.SUPABASE_PUBLISHABLE_KEY},body:JSON.stringify({secret:env.TV_DB_KEY,operation,k:key,v:value??null,expected:rev??null}),signal:AbortSignal.timeout(10000),redirect:'error'})
 if(!r.ok)throw Error('Database request failed')
 return r.json()
}
export async function read(key){
 if(supabaseReady())return (await sql('read',key))||{}
 const obj=await get('v1/'+key+'.json',{access:'private',useCache:false,headers:{'accept-encoding':'identity'}})
 return obj?.stream ? {value:await new Response(obj.stream).json(),revision:obj.blob.etag}:{}
}
export async function write(key,value,revision){
 if(supabaseReady())return sql('write',key,value,revision)
 try{
  // Conditional writes require the storage ETag, not a CDN compression variant.
  if(revision){
   const canonical=(await head('v1/'+key+'.json')).etag
   const normalize=x=>String(x).replace(/^W\//,'').replace(/^"|"$/g,'')
   if(!canonical||normalize(canonical)!==normalize(revision))return false
   revision=canonical
  }
  await put('v1/'+key+'.json',JSON.stringify(value),{access:'private',contentType:'application/json',addRandomSuffix:false,...(revision?{ifMatch:revision}:{allowOverwrite:false})})
  return true
 }catch(e){
  if(e instanceof BlobPreconditionFailedError||/already exists|precondition failed/i.test(e.message))return false
  throw e
 }
}
export async function prefs(){
 if(supabaseReady())return sql('alerts','alerts/')
 let cursor,all=[]
 do{
  const page=await list({prefix:'v1/alerts/',cursor,limit:500})
  for(let i=0;i<page.blobs.length;i+=12){
   const rows=await Promise.all(page.blobs.slice(i,i+12).map(b=>read(b.pathname.slice(3,-5))))
   all.push(...rows.map(r=>r.value).filter(Boolean))
  }
  cursor=page.cursor
 }while(cursor)
 return all
}
export async function db(op,arg){
 const {customer_id,user_id,version}=arg
 if(op==='billing_get'){
  const id=user_id||(await read('customer/'+customer_id)).value?.id
  if(!id)return null
  const row=(await read('billing/'+id)).value
  return (row&&(!customer_id||row.customer_id===customer_id))?row:null
 }
 if(op!=='billing_put'||!customer_id||!user_id)throw Error('Missing binding')
 const key='billing/'+user_id
 const old=await read(key)
 if((old.value?.version??0)!==version || (old.value && old.value.customer_id!==customer_id))return {ok:false}
 const link='customer/'+customer_id
 const prev=await read(link)
 if(prev.value?prev.value.id!==user_id:!await write(link,{id:user_id}))return {ok:false}
 return {ok:await write(key,{...arg,version:version+1},old.revision)}
}

// Rebuildable source snapshots have no customer edits. Publish atomically.
// All workspace, subscription, consent and authentication writes still use CAS.
export async function publishMonitor(data,current){
 const key='market/monitor'
 if(supabaseReady())return write(key,data,current.revision)
 const latest=await read(key)
 if(latest.value?.at&&latest.value.at>=data.at)return false
 await put('v1/market/monitor.json',JSON.stringify(data),{
  access:'private',contentType:'application/json',addRandomSuffix:false,allowOverwrite:true,cacheControlMaxAge:60
 })
 const next=await read(key)
 if(!next.value?.at||next.value.at<data.at)throw Error('Source snapshot readback failed')
 return true
}
