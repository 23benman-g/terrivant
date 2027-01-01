// Private, first-observed sign-in attribution. This is a milestone count,
// never an entitlement, contact list, session log or estimate of revenue.
const key='professional/acquisition-v1'
const channels={linkedin:'LinkedIn',group:'Contractor group',partner:'Partner',sample:'Shared sample',search:'Search',other:'Other',unknown:'Unattributed'}
const events=['verified','requested','trial','paid']
const lifetime=365*86400000
export const channel=value=>typeof value==='string'&&Object.hasOwn(channels,value)?value:'unknown'

function active(value,now){
 if(value!==undefined&&value!==null&&!Array.isArray(value))throw Error('Invalid metrics')
 return (value||[]).filter(row=>row.at>now-lifetime)
}

export async function observe({id,event,source,read,write,mac,now=Date.now()}){
 if(!events.includes(event)||!(/^[a-f0-9]{64}$/.test(id)))return
 const tag=mac('acquisition-v1/'+id)
 for(let n=0;n<4;n++){
  const stored=await read(key)
  const rows=active(stored.value,now)
  const found=rows.find(row=>row.tag===tag)
  if(found?.[event])return
  if(!found&&rows.length>=5000)throw Error('Metrics capacity')
  const item=found?{...found}:{tag,at:now,source:'unknown'}
  // A trial or webhook can beat the post-verification task by a few seconds.
  // Never give a later visit credit for an older payment or sign-in.
  if(event==='verified'&&(!found||Math.abs(item.at-now)<60000))item.source=channel(source)
  item.at=Math.min(item.at,now)
  item[event]=now
  const next=found?rows.map(r=>r.tag===tag?item:r):[...rows,item]
  if(await write(key,next,stored.revision))return
 }
 throw Error('Metrics busy')
}

export async function acquisition({user,read,send,err,now=Date.now()}){
 if(user?.owner!==true)return err(403,'Owner sign-in required.')
 const {value}=await read(key)
 const list=active(value,now)
 const rows=Object.entries(channels).map(([source,label])=>{
  const group=list.filter(item=>channel(item.source)===source)
  return {label,...Object.fromEntries(events.map(event=>[event,group.filter(row=>row[event]).length]))}
 })
 return send(200,{rows,days:365})
}
