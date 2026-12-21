import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {trialWork,trialRows,trialAlerts,trialLimit,mailbox} from '../lib/trial.mjs'
import {layers,build} from '../lib/discovery.mjs'
import {mapData} from '../lib/records.mjs'
import {recentTrial,trialCookie,canClaim,entitlement,allowed} from '../lib/accounts.mjs'
import {mac} from '../lib/store.mjs'

const now=Date.parse('2026-12-21T20:00:00Z')
const projects=[
 [589,'Berkeley','27-11815-C'],[601,'Orinda','0672-6U6265'],
 [567,'Pleasant Hill','Project 01-24'],[585,'San Leandro','RFPQ 23068'],
 [588,'Richmond','135-2505'],[598,'Emeryville','19594A'],
 [605,'Brentwood','0672-6D9M03'],[608,'Discovery Bay','0672-6U2128'],
 [610,'Antioch','0662-6R4166'],[611,'Walnut Creek','2182'],
 [7,'Berkeley','private-7'],[6100,'Walnut Creek','private-6100']
].map(([id,city,ref])=>({id,city,ref,stage:'Planned',type:'Civil',source:'https://example.invalid/'+ref,
 address:'Street '+ref,name:'Project '+ref,scope:'Work '+ref}))
const feed={rows:projects,checks:[]}
const snap={anchors:{},base:[],matches:{included:589,other:7},enrichment:{},evidence:[]}
const watch={at:new Date(now).toISOString(),sources:[],records:[{id:'included',title:'Trial record'},{id:'other',title:'private-board'}],
 history:[{id:'included'},{id:'other',before:{title:'private-history'}}]}
test('the same fixed files are available through search, map, filtered layers and alert selection',()=>{
 const catalog=build(snap,feed,watch,true,now)
 const work=trialWork(catalog)
 assert.equal(work.full,false)
 assert.equal(work.count,10)
 assert.equal(work.trialLimit,10)
 assert.equal(work.history.length,1)
 assert.equal(work.total,12)
 const map=mapData(snap,feed,false,true)
 const data=layers(snap,feed,now,'Tile',true,{trial:true})
 assert.deepEqual(map.examples.map(x=>x.id),work.rows.map(x=>x.id))
 assert.deepEqual(new Set(Object.keys(data.examples)),new Set(work.rows.map(x=>x.ref)))
 assert.equal(map.regions.find(r=>r.city==='Berkeley').stages.Planned,2)
 assert.equal(data.byId,undefined)
 assert.doesNotMatch(JSON.stringify({map,data,work}),/private-/)
 assert.equal(mapData(snap,feed,false).examples.length,2)
 assert.equal(build(snap,feed,watch,false,now).count,2)
 assert.equal(mapData(snap,feed,true).regions.flatMap(r=>r.files).length,12)
 assert.equal(Object.keys(layers(snap,feed,now,'',false,{full:true}).byId).length,12)
 const records=['included','other','reviewed-7','reviewed-589','quote-6100-company','quote-610-company','unlinked'].map(id=>({id}))
 assert.deepEqual(trialAlerts(catalog.rows,records).map(r=>r.id),['included','reviewed-589','quote-610-company'])
 assert.deepEqual(trialAlerts([],records),[])
})
test('closed, replaced, unlinked and reordered projects cannot expand a trial',()=>{
 const shuffled=projects.toReversed()
 assert.deepEqual(trialRows(shuffled),trialRows(projects))
 for(const changes of [{stage:'Closed'},{city:'Albany'},{ref:'invalid'},{signal:true}]){
  assert.equal(trialRows([...shuffled.filter(r=>r.id!==589),{...projects[0],...changes}]).length,trialLimit-1)
 }
})
test('mailbox equivalence does not assume dots are insignificant for company addresses',()=>{
 assert.equal(mailbox('Ab.c+job@googlemail.com'),'abc@gmail.com')
 assert.equal(mailbox('a.bc@gmail.com'),'abc@gmail.com')
 assert.equal(mailbox('a.bc+job@outlook.com'),'a.bc@outlook.com')
 assert.equal(mailbox('a.bc@contractor.example'),null)
})
test('a second address cannot use the same browser immediately or race another Gmail alias',async t=>{
 const old={...process.env}
 t.after(()=>{for(const k of Object.keys(process.env))if(!(k in old))delete process.env[k];Object.assign(process.env,old)})
 Object.assign(process.env,{TV_SESSION:randomBytes(32).toString('hex'),SUPABASE_URL:'https://mock.invalid',SUPABASE_PUBLISHABLE_KEY:'demo',TV_DB_KEY:'demo'})
 const records=new Map()
 t.mock.method(globalThis,'fetch',async(url,init)=>{
   assert.equal(url,'https://mock.invalid/rest/v1/rpc/terrivant_store')
   const {operation,k,v}=JSON.parse(init.body)
   if(operation==='read')return Response.json(records.has(k)?{value:records.get(k),revision:1}:{})
   if(records.has(k))return Response.json(false)
   assert.ok(!k.includes('@')&&!JSON.stringify(v).includes('@'))
   records.set(k,v)
   return Response.json(true)
 })
 const req={headers:{}}
 const user=email=>({id:mac('address/'+email),email})
 const first=user('abc+crew@gmail.com'),second=user('a.b.c@googlemail.com')
 assert.deepEqual((await Promise.all([canClaim(req,first,true),canClaim(req,second,true)])).sort(),[false,true])
 assert.equal(await canClaim(req,user('abc@gmail.com')),false)
 assert.equal(await canClaim(req,user('def@gmail.com')),true)
 const c=trialCookie(now,now)
 const other={headers:{cookie:c.split(';')[0]}}
 assert.match(c,/HttpOnly; Secure; SameSite=Lax; Max-Age=2592000/)
 assert.ok(recentTrial(other,now+8*86400000))
 assert.ok(!recentTrial(other,now+30*86400000))
 assert.ok(!recentTrial({headers:{cookie:c.replace(String(now),String(now-1))}},now))
 const current=Date.now()
 records.set('trial/'+first.id,{start:current})
 assert.deepEqual(await entitlement(first),{trial:true,full:false})
 assert.equal(await allowed(first),false)
 assert.equal(await allowed({passkey:true,id:first.id}),false)
 assert.equal(await allowed({owner:true}),true)
 records.set('billing/'+first.id,{status:'active',expires_at:new Date(current+60000).toISOString()})
 assert.deepEqual(await entitlement(first),{trial:false,full:true})
 records.delete('billing/'+first.id)
 records.set('trial/'+first.id,{start:current-604800000})
 assert.deepEqual(await entitlement(first),{trial:false,full:false})
})
