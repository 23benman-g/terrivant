import {validPursuits} from './discovery.mjs'
const phases=['Watching','Contacted','Bidding','Submitted','Won','Lost']
const fields=['Quote deadline','Bidding contractors','Contact','Plans or addenda','Trade scope','Incorrect information']
const noEstimate={qty:0,low:0,high:0,unit:'unit'}
export function pursuits(workspace){
 const items={...workspace?.opportunities}
 for(const [key,item] of Object.entries(items))if(/^\d+$/.test(key))delete items[key]
 for(const [key,index] of Object.entries(workspace?.profile?.eastBay?.pipe||{})){
  const row=workspace?.opportunities?.[key]
  const stage=phases[index]
  if(stage)items[key]={...noEstimate,...row,stage}
 }
 return items
}
export async function desk({action,user,post,body,read,write,send,err,auth,available,defaultProfile}){
 const queue='review/requests-v1'
 if(!user)return err(401,'Sign in first.')
 if(!post){
  if(action!=='requests'||!user.owner)return err(403,'Owner access required.')
  return send(200,{items:(await read(queue)).value||[]})
 }
 if(!auth())return err(403,'Sign-in changed.')
 const {id,field}=body
 if(typeof id!=='string'||!/^(?:[0-9]{1,6}|[a-z][a-z0-9]*-[a-f0-9]{20})$/.test(id))return err(422,'Check the project.')
 if(action==='requests'){
  if(!fields.includes(field))return err(422,'Check the request.')
  if(body.resolve&&!user.owner)return err(403,'Owner access required.')
  const row=body.resolve?null:await available(id)
  if(!body.resolve&&!row)return err(404,'Project unavailable.')
  const prev=await read(queue),items=prev.value||[]
  const next=items.filter(r=>r.id!==id||r.field!==field)
  if(!body.resolve&&next.length!==items.length)return send(200,{ok:true,queued:true})
  if(!body.resolve){
   if(next.length>=1000)return err(429,'Review queue is full. Please try again later.')
   next.unshift({id,field,name:row.name,at:new Date().toISOString()})
  }
  return await write(queue,next,prev.revision)?send(200,{ok:true}):err(409,'Queue changed. Try again.')
 }
 const item=body.item
 if(item!==null&&(!validPursuits({[id]:item})||!await available(id)))return err(422,'Check the project and amounts.')
 const key='workspace/'+user.id,prev=await read(key)
 const value=prev.value||{revision:0,profile:defaultProfile()}
 if(body.revision!==value.revision)return err(409,'Workspace changed. Refresh before editing.')
 const list=value.opportunities||={},bay=value.profile.eastBay
 if(item){
  list[id]=item
  if(/^\d+$/.test(id)){
   bay.pipe[id]=phases.indexOf(item.stage)
   if(item.follow!==undefined){
    bay.due??={}
    if(item.follow)bay.due[id]=item.follow
    else delete bay.due[id]
   }
  }
 }else{
  delete list[id]
  if(/^\d+$/.test(id))delete bay.pipe[id]
 }
 if(Object.keys(list).length>400)return err(422,'Remove an old opportunity before tracking another.')
 const next={...value,opportunities:list,revision:value.revision+1,updatedAt:new Date().toISOString()}
 return await write(key,next,prev.revision)?send(200,{revision:next.revision,items:pursuits(next)}):err(409,'Workspace changed. Refresh first.')
}
