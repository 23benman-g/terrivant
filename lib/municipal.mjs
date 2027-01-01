// Six city boards use separate domains on the same CivicPlus infrastructure.
// Keep a FIFO per scan. Hold a slot until the whole response has been read
// and start each request timer only after the slot and spacing are available.
import {setTimeout as wait} from 'node:timers/promises'

export function municipalQueue(spacing){
 const pending=[]
 let active=0,next=0,turn=Promise.resolve()
 return async (operation,signal)=>{
  if(active===3)await new Promise(resolve=>pending.push(resolve))
  else active++
  try{
   // Space actual starts. Reserving clock times in advance can release
   // several requests together if a slow parser delays the event loop.
   const start=turn.then(async()=>{
    signal.throwIfAborted()
    const gap=next-Date.now()
    if(gap>0)await wait(gap,undefined,{signal})
    next=Date.now()+spacing
   })
   turn=start.catch(()=>{})
   await start
   signal.throwIfAborted()
   return await operation()
  }finally{
   if(pending.length)pending.shift()()
   else active--
  }
 }
}

const timeout=e=>e.name==='TimeoutError'||[
 'ETIMEDOUT','UND_ERR_CONNECT_TIMEOUT','UND_ERR_HEADERS_TIMEOUT','UND_ERR_BODY_TIMEOUT'
].includes(e.cause?.code)
const temporary=e=>!e.hold&&(timeout(e)||/^HTTP (408|502|503|504)$/.test(e.message)||
 ['ECONNRESET','EAI_AGAIN','UND_ERR_SOCKET'].includes(e.cause?.code)||
 (!e.cause&&(e.message==='Temporary failure'||e instanceof TypeError&&e.message==='fetch failed')))

export function municipalChecks({read,parse,signal,schedule,delayed=false}){
 const index=(url,ms)=>schedule(async()=>{
  const limit=AbortSignal.any([signal,AbortSignal.timeout(ms)])
  try{
   const body=await read(url,limit)
   limit.throwIfAborted()
   return body
  }catch(e){
   // Stream reads can report AbortError instead of the timer's TimeoutError.
   if(e.name==='AbortError')limit.throwIfAborted()
   throw e
  }
 },signal)
 return async ({name,key,url})=>{
  let source=url
  try{
   // Two waves of three per attempt fit in the 42s full-scan budget.
   // The separate recovery run has one longer attempt per timed-out city.
   let body
   try{body=await index(source,delayed?15000:11000)}catch(e){
    if(delayed||signal.aborted||!temporary(e))throw e
    source=url.replace('/Bids.aspx','/bids.aspx')
    body=await index(source,7500)
   }
   signal.throwIfAborted()
   const records=parse(key,body)
   return {source:{name,url:source,ok:true,count:records.length,error:''},records}
  }catch(e){
   // A denial, a partial response or invalid markup is not a timeout.
   // Preserve that distinction for both the public status and recovery job.
   const error=/^(?:HTTP \d{3}|Source format changed or unavailable|Response too large)$/.test(e.message)
    ?e.message:timeout(e)||signal.aborted?'Source timeout':'Source unavailable'
   return {source:{name,url,ok:false,count:0,error},records:[]}
  }
 }
}
