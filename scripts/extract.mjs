// Run from the repository with "node scripts/extract.mjs /private/catalog".
// Never put this working directory or the unsealed output in a public repo.
import {readFileSync, realpathSync, writeFileSync, renameSync, unlinkSync} from 'node:fs'
import {resolve, relative, sep, join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {randomUUID} from 'node:crypto'
import {Script} from 'node:vm'
const project=realpathSync(join(import.meta.dirname,'..'))
const read=p=>readFileSync(p,'utf8')

// Only JSON literals are accepted from the external files. Never execute the
// source catalog, reviewer comments, customer flags or other supplied code.
export function parseCatalog(file,names){
 const result=Object.create(null)
 for(const [,key,json] of file.matchAll(/^(?:const (\w+)=|fieldData\.people\.push\(\.\.\.)(.*?)\)?;$/gms)){
  if(!key){
   if(!result.fieldData)throw Error('Unexpected contact list')
   result.fieldData.people.push(...JSON.parse(json))
  }else if(names.includes(key)){
   if(Object.hasOwn(result,key))throw Error('Duplicate record set')
   result[key]=JSON.parse(json)
  }
 }
 if(names.some(key=>!Object.hasOwn(result,key)))throw Error('Missing record set')
 return result
}
const sources={
 catalog:['records','cityAnchors'],
 'field-data':['fieldData','reviewedContacts'],
 followup:['followupRecords','additionalPeople'],
 evidence:['evidence'],
 supplement:['recordNotes','feedNotes'],
 checks:['comparison','programEstimates']
}
const fragment=(file,start,end)=>{
 const src=read(join(project,'member',file+'.js'))
 const a=src.indexOf(start),b=src.indexOf(end,a)
 if(a===-1||b<=a)throw Error('Review member extraction boundary in '+file)
 return src.slice(a,b)
}

// These two identity checks mirror the private catalog's follow-up and
// reviewed-contact joins. The remaining selection rules run straight from
// this repository's member modules to keep both experiences consistent.
function attachReviewedContacts(){
 fieldData.people=fieldData.people.filter(p=>!p.identity)
 for(const p of reviewedContacts){
  const j=publicJobs[p.ids[0]]
  if(j&&j.city===p.identity[0]&&j.name===p.identity[1]&&j.address===p.identity[2]&&
   !fieldData.people.some(c=>c.ids.includes(j.id)&&p.email&&c.email?.toLowerCase()===p.email.toLowerCase()))fieldData.people.push(p)
 }
}
function followupFor(j){
 return j&&comparisonFor(j)[0]!=='new'?followupRecords[j.id]:null
}
function installAdditionalContacts(){
 fieldData.people=fieldData.people.filter(p=>!p.additional)
 for(const p of additionalPeople){
  const ids=p.ids.filter(id=>followupFor(publicJobs[id])&&!fieldData.people.some(old=>old.ids.includes(id)&&
   ((p.email&&old.email?.toLowerCase()===p.email.toLowerCase())||(!p.email&&p.phone&&dialString(p.phone)===dialString(old.phone)))))
  if(ids.length)fieldData.people.push({...p,ids,additional:true,direct:false,listed:'2026-12-20'})
 }
}
function extractRecords(){
 applyLive({rows})
 for(const change of rows)if(!publicJobs[change.id]||publicJobs[change.id].source!==change.source)throw Error('Feed did not merge')
 function contact(p){
  if(!p)return null
  const {name,role,phone,email,source,alternatePhone,contactSource,historic,listed,note,phoneMatched}=p
  const evidence=comparison.contacts[[contactSource||source,email||'',phone||''].join('|')]
  return {name,role,phone,email,source,alternatePhone,contactSource,historic,listed,note,phoneMatched,
   matched:evidence?.[1]||[],category:businessRole(p)}
 }
 return Object.fromEntries(publicJobs.map(j=>{
  const {id,name,city,address,ref,source}=j
  const {check,flags,stageOK,blocked,secondary}=reviewOf(j)
  const trades=mentionedTrades(j)
  const clues=trades.flatMap(trade=>{
   const match=tradeEvidence(j,trade)
   return match?[{trade,term:match.term,source:match.url}]:[]
  })
  return [id,{
   id,name,city,address,ref,source,
   contacts:teamFor(j).map(contact),
   desk:contact(deskFor(j)),
   firms:firmsIn(j).map(({name,role,source,date})=>({name,role,source,date})),
   filings:filings(j).map(({facts,source,date,ref})=>({facts,source,date,ref})),
   milestones:eventsFor(j).map(({event,when,source})=>({event,when,source})),
   review:{day:check.day,flags,stageOK,blocked,secondary,note:check.note,source:check.source||j.source},
   trades,clues,suggested:j.trades,procurement:j.procurement||[],programEstimate:programEstimates[id]
  }]
 }))
}
export function extract(data){
 const program=[
  fragment('market','const monthIndex','const number='),
  fragment('field','const deskFor','const sourceButton'),
  fragment('desk','function comparisonFor','function scanLabel'),
  fragment('ledger','const filingCache','function searchIndex'),
  fragment('ledger','function tradeEvidence','function priorityPackage'),
  attachReviewedContacts,followupFor,installAdditionalContacts,
  fragment('research','let researchStamp','function fitsTrade'),
  'let previousDeadlines="";function refreshBidClock(){}',
  fragment('street','function applyLive','async function checkFeed'),
  extractRecords,'JSON.stringify(extractRecords())'
 ].join('\n;\n')
 const run=new Script(program,{filename:'member-selection.js'})
 const raw=run.runInNewContext({...JSON.parse(JSON.stringify(data))},{timeout:10000,contextCodeGeneration:{strings:false,wasm:false}})
 return JSON.parse(raw)
}
export function build(dir){
 const base=realpathSync(dir)
 const rel=relative(project,base)
 if(rel!=='..'&&!rel.startsWith('..'+sep))throw Error('Keep the unsealed output outside the repository')
 const {rows}=JSON.parse(read(join(base,'feed.json')))
 const data={rows}
 for(const [file,names] of Object.entries(sources)){
  Object.assign(data,parseCatalog(read(join(base,'client',file+'.js')),names))
 }
 const results=extract(data)
 const tmp=join(base,'.enrichment-'+randomUUID())
 try{
  writeFileSync(tmp,JSON.stringify(results),{flag:'wx',mode:0o600})
  renameSync(tmp,join(base,'enrichment.json'))
 }finally{try{unlinkSync(tmp)}catch{}}
 console.log('Private project enrichment rows',Object.keys(results).length)
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1]))build(process.argv[2])
