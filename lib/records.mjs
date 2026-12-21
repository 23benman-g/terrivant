import { readFileSync } from 'node:fs'
import { createDecipheriv } from 'node:crypto'
import { gunzipSync } from 'node:zlib'
import { read,write,publishMonitor } from './store.mjs'
import { monitor } from './monitor.mjs'
let snapshot
export function inventory(){
 if(snapshot)return snapshot
 const bytes=readFileSync('private/inventory.bin')
 const box=createDecipheriv('aes-256-gcm',Buffer.from(process.env.TV_STORAGE_KEY,'hex'),bytes.subarray(0,12))
 box.setAuthTag(bytes.subarray(12,28))
 const opened=Buffer.concat([box.update(bytes.subarray(28)),box.final()])
 return snapshot=JSON.parse(gunzipSync(opened))
}
export async function reviewed(){
 const initial=inventory().feed
 const live=(await read('market/reviewed')).value
 return live?.revision>=initial.revision?live:initial
}
export function active(feed){
 const rows=inventory().base.slice()
 for(const row of feed.rows)rows[row.id]=row
 return rows.filter(x=>x&&x.stage!=='Closed')
}
export function preview(feed,full){
 const {anchors}=inventory()
 const all=active(feed),counts={}
 for(const r of all)counts[r.city]=(counts[r.city]||0)+1
 const examples=['27-11815-C','0672-6U6265'].map((ref,i)=>all.find(p=>p.ref===ref&&p.city===['Berkeley','Orinda'][i])).filter(Boolean)
 return {full,active:all.length,regions:Object.entries(counts).map(([city,total])=>({city,total,point:anchors[city]})),examples:examples.map(r=>{
  const {name,city,address,type,stage,ref,scope,source,publisher,date}=r
  return {name,city,address,type,stage,ref,scope,source,publisher,date,bids:r.procurement||[],review:r.audit?.day,flag:r.audit?.flag||''}
 })}
}
export function combine(last,next,at){
 const prior=new Map(last.records.map(r=>[r.id,r]))
 const byName=new Map(last.sources.map(s=>[s.name,s]))
 const sources=next.sources.map(s=>({...s,lastSuccess:s.ok?at:byName.get(s.name)?.lastSuccess||null}))
 const down=new Set(sources.filter(s=>!s.ok).map(s=>s.name))
 const records=next.records.map(row=>{
  const old=prior.get(row.id)
  const changed=!old||['deadline','summary','title','url','stage','ref','trade'].some(k=>row[k]!==old[k])
  return {...row,checkedAt:at,changedAt:changed?at:old.changedAt,previousDeadline:old?.deadline&&old.deadline!==row.deadline?old.deadline:old?.previousDeadline}
 })
 for(const old of last.records)if(down.has(old.source))records.push({...old,stale:true})
 return {at,sources,records}
}
export function initial(){
 const snap=inventory().initial
 return combine({records:[],sources:[]},snap,snap.at)
}
export async function signals(){return (await read('market/monitor')).value||initial()}
// An atomic lease limits fallback polls across parallel visitors and regions.
export async function checkFreshness(){
 const latest=await read('market/monitor')
 if(latest.value?.trigger&&Date.now()-Date.parse(latest.value.at)<35*60000)return
 const key='market/poll-lease',lease=await read(key)
 if(lease.value?.until>Date.now()||!await write(key,{until:Date.now()+300000},lease.revision))return
 await refresh('fallback')
}
export async function refresh(trigger='scheduler'){
 const key='market/monitor',current=await read(key)
 if(current.value&&Date.now()-Date.parse(current.value.at)<5*60000)return current.value
 const data=combine(current.value||initial(),await monitor(),new Date().toISOString())
 data.trigger=trigger
 if(!await publishMonitor(data,current))return signals()
 return data
}
export function visible(data,full,now=Date.now()){
 const expired=now-Date.parse(data.at)>86400000
 const records=data.records.filter(r=>!r.deadline||Date.parse(r.deadline)>now).map(row=>{
  const r={...row,stale:row.stale||expired}
  return full?r:{stage:r.stage,source:r.source,city:r.city,trade:r.trade,stale:r.stale,deadline:r.deadline?'timed':''}
 })
 return {at:data.at,sources:data.sources,records,full,expired}
}
