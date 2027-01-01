// A single, optional request for news of paid availability. No automatic
// sends, alert subscriptions, trial claims or Stripe operations.
const key='professional/requests'
export async function availability({user,get,body,auth,open,read,write,send,err,onRequested,now=Date.now()}){
 const owner=user?.owner===true
 if(!owner&&(!user?.email||user.passkey))return err(403,'Sign in using your work email.')
 if(!get&&!auth())return err(403,'Reload your account and try again.')
 if(!get&&!owner&&typeof body.enabled!=='boolean')return err(422,'Choose whether to receive a launch email.')
 if(!get&&!owner&&body.enabled&&open)return err(409,'Professional is available. Reload your account to see pricing.')
 const result=list=>owner?{requests:list}:{requested:list.some(item=>item.email===user.email)}
 for(let attempt=0;attempt<3;attempt++){
  const stored=await read(key)
  const list=stored.value??[]
  if(!Array.isArray(list))throw Error('Request list unavailable')
  if(get)return send(200,result(list))
  let next
  if(owner){
   // Require the exact request shown, so a newer opt-in cannot be cleared accidentally.
   if(typeof body.remove!=='string'||!Number.isSafeInteger(body.at))return err(422,'Select a request to remove.')
   next=list.filter(item=>item.email!==body.remove||item.at!==body.at)
   if(next.length===list.length)return err(409,'This request changed. Reload the list.')
  }else{
   if(result(list).requested===body.enabled)return send(200,result(list))
   if(body.enabled&&list.length>=1000)return err(503,'Launch requests are full. Please check back later.')
   next=body.enabled?[...list,{email:user.email,at:now}]:list.filter(item=>item.email!==user.email)
  }
  if(await write(key,next,stored.revision)){
   if(!owner&&body.enabled)onRequested?.(user.id)
   return send(200,result(next))
  }
 }
 return err(409,'Your preference could not be saved. Reload to try again.')
}
