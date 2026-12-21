import {instant} from '../public/invitation.js'
import {randomUUID} from 'node:crypto'
const fields={project:150,company:120,scope:240,contact:100,email:180,phone:45,date:10,time:5,link:900,note:650}
const clean=s=>s.toLowerCase().replace(/\s+/g,' ').trim()
const signature=x=>[x.company,x.project,x.scope].map(clean).join('\n')
export async function inbox({user,body,read,write,send,err,auth,get,now=Date.now()}){
 if(!user?.id)return err(401,'Sign in to use private invitations.')
 if(!auth())return err(403,'Account changed. Reload My Bids.')
 const key='invitations/'+user.id
 const prior=await read(key)
 const data=prior.value||{version:0,items:[]}
 if(get)return send(200,data)
 if(body.version!==data.version)return err(409,'This list changed. Reload My Bids before editing.')
 const id=body.id
 const old=data.items.find(x=>x.id===id)
 if((id!==''&&!old)||!['save','delete'].includes(body.op))return err(422,'Check the selected invitation.')
 const items=data.items.filter(x=>x.id!==id)
 if(body.op==='delete'){
  if(!old)return err(404,'Missing invitation.')
 }else{
  if(body.confirmed!==true||!body.item||typeof body.item!=='object')return err(422,'Review the invitation before saving.')
  const item={}
  for(const [name,n] of Object.entries(fields)){
   const s=body.item[name]??''
   if(typeof s!=='string'||s.length>n||/[<>\x00-\x09\x0b-\x1f]/.test(s)||(name!=='note'&&s.includes('\n')))return err(422,'Check the '+name+' field.')
   item[name]=s.trim()
  }
  if(!item.company||!item.project)return err(422,'Enter the project and inviting company.')
  if(item.email&&!/^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(item.email))return err(422,'Check the email address.')
  if(item.phone&&!/^[\d .()+x#-]{7,45}$/.test(item.phone))return err(422,'Use a phone number with digits and optional extension.')
  if(item.link){
   try{
    const url=new URL(item.link)
    if(url.protocol!=='https:'||url.username||url.password||url.hash||url.search||!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(url.hostname))throw Error()
    item.link=url.href
   }catch{return err(422,'Use a public HTTPS page without sign-in parameters or leave the link blank.')}
  }
  if(item.time&&!item.date||item.date&&!instant(item.date,item.time||'12:00'))return err(422,'Check the Pacific date and time. Ambiguous clock changes cannot be scheduled.')
  item.deadline=instant(item.date,item.time)
  if(items.some(x=>signature(x)===signature(item)))return err(409,'This company, project and scope are saved. Edit that invitation to change its deadline.')
  if(items.length>=200)return err(422,'Remove older invitations to free space.')
  const previous=old&&old.deadline!==item.deadline?old.deadline:old?.previous
  items.unshift({...item,id:old?.id||randomUUID(),previous:previous||'',updated:new Date(now).toISOString()})
 }
 const next={version:data.version+1,items}
 if(!await write(key,next,prior.revision))return err(409,'This list changed. Reload My Bids before editing.')
 return send(200,next)
}
