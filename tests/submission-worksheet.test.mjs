import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {datePT,day} from '../public/rank.js'
import {normalizeSubmission} from '../lib/submissions.mjs'

const read=ext=>readFileSync('public/submit.'+ext,'utf8')
const markup=read('html')
const blank=markup.match(/<textarea id="blank-template"[^>]*>([\s\S]*?)<\/textarea>/)[1]
const inventory={cities:['Oakland'],trades:['Tile'],items:[]}
const tomorrow=datePT(Date.now()+day)
const example=['Example Builders','Station wall tile','oakland','TILE',
 'Supply and install tile: north wall only.',tomorrow+' 14:30','https://example.test/bid?id=4','Alex','bids@example.test']
const filled=blank.split('\n').map((line,i)=>line.split(':')[0]+': '+example[i]).join('\r\n')
const tick=()=>new Promise(resolve=>setImmediate(resolve))

async function setup(account={},clock=Date){
 const calls=[],events={}
 const control=()=>({value:'',options:[],setCustomValidity(value){this.error=value},
  replaceChildren(...options){this.options=options},append(){},querySelector:control,
  focus(){this.focused=true},select(){this.selected=true},scrollIntoView(){}})
 const nodes=Object.fromEntries([...markup.matchAll(/\bid="([^"]+)"/g)].map(([,id])=>[id,control()]))
 const inputs=Object.fromEntries([...markup.matchAll(/<(?:input|select|textarea)[^>]* name="([^"]+)"/g)].map(([,name])=>[name,control()]))
 const form=nodes.send
 form.hidden=true
 form.elements=inputs
 form.reset=()=>{for(const input of Object.values(inputs))input.value=''
  inputs.confirm.checked=false}
 form.reportValidity=()=>inputs.confirm.checked&&!Object.values(inputs).some(i=>i.error)
 nodes['blank-template'].value=blank
 const fields=()=>Object.entries(inputs).filter(([key])=>key!=='confirm').map(([key,input])=>[key,input.value])
 const navigator={}
 runInNewContext(read('js').replace(/^import .*\n/,''),{
  datePT,day,URL,URLSearchParams,navigator,Date:clock,
  window:{addEventListener(name,action){events[name]=action}},
  document:{getElementById:id=>nodes[id],createElement:control,querySelectorAll:()=>[]},
  Option:class{constructor(label,value){this.value=value}},
  FormData:class{constructor(){return fields()}},
  async fetch(path,options){
   calls.push({path,body:options.body&&JSON.parse(options.body)})
   return {ok:true,status:200,json:async()=>path==='/api/account'?account:inventory}
  }
 })
 await tick()
 const fill=text=>{nodes['filled-template'].value=text;nodes.fill.onclick()}
 return {nodes,inputs,events,navigator,calls,fill,submit:()=>form.onsubmit({preventDefault(){}})}
}

test('a guest can copy the blank invitation even when clipboard access is blocked',async()=>{
 const {nodes,navigator,calls,fill}=await setup({mail:true})
 assert.equal(nodes.signin.hidden,false)
 assert.equal(nodes.send.hidden,true)
 await nodes['copy-template'].onclick()
 assert.ok(nodes.worksheet.open&&nodes['blank-template'].selected)
 let clipboard
 navigator.clipboard={writeText:value=>{clipboard=value}}
 await nodes['copy-template'].onclick()
 assert.equal(clipboard,blank)
 fill(filled)
 assert.equal(nodes.send.elements.title.value,'')
 assert.deepEqual(calls.map(c=>c.path),['/api/account'])
})

test('email outages and passkey-only users see a way forward without access to submissions',async()=>{
 const offline=await setup({mail:false})
 assert.ok(offline.nodes.signin.hidden&&!offline.nodes.retry.hidden)
 assert.match(offline.nodes.notice.textContent,/temporarily unavailable/)
 const passkey=await setup({mail:true,passkey:true})
 assert.match(passkey.nodes.notice.textContent,/Sign out/)
 assert.equal(passkey.nodes.send.hidden,true)
 assert.equal(passkey.calls.length,1)
})

test('the actual blank template round-trips through review only after explicit consent',async()=>{
 const {nodes,inputs,calls,fill,submit}=await setup({accountToken:'test'})
 inputs.confirm.checked=true
 fill(filled)
 assert.equal(inputs.confirm.checked,false)
 assert.equal(inputs.due.value,tomorrow+'T14:30')
 assert.equal(inputs.scope.value,example[4])
 assert.match(nodes['fill-status'].textContent,/Filled 9 fields/)
 assert.equal(nodes['filled-template'].value,'')
 submit()
 assert.ok(!calls.some(c=>c.body))
 inputs.confirm.checked=true
 submit()
 await tick()
 const posts=calls.filter(c=>c.body)
 assert.equal(posts.length,1)
 const {body}=posts[0]
 assert.equal(body.action,'submit')
 assert.equal(body.owner,'test')
 const checked=normalizeSubmission(body,inventory.cities,inventory.trades,Date.now())
 assert.equal(checked?.city,'Oakland')
 assert.equal(checked?.trade,'Tile')
 assert.equal(checked?.url,example[6])
})

test('imports preserve typed values, skip invalid fields and never accept instructions or account fields',async()=>{
 const {nodes,inputs,calls,events,fill}=await setup({accountToken:'test'})
 for(const extra of ['Company: duplicate','Owner: override','Confirm: true','Action: approve','Unrecognized line']){
  fill(filled+'\n'+extra)
  assert.equal(inputs.title.value,'')
  assert.match(nodes['fill-status'].textContent,/labels once each/)
 }
 inputs.company.value='Existing company'
 fill(filled.replace('oakland','San Diego').replace(example[5],'2020-06-01 12:00')
  .replace(example[6],'https://example.test/bid?access_token=private').replace(example[8],'bad@address'))
 assert.equal(inputs.company.value,'Existing company')
 assert.equal(inputs.trade.value,'Tile')
 for(const key of ['city','due','url','email'])assert.equal(inputs[key].value,'')
 assert.match(nodes['fill-status'].textContent,/Kept your existing company/)
 assert.ok(!calls.some(c=>c.body))
 events.pagehide()
 assert.equal(nodes['filled-template'].value,'')
 assert.equal(inputs.company.value,'')
 assert.ok(nodes.send.hidden&&nodes.history.hidden&&nodes.intake.hidden)
})

test('the Pacific cutoff must identify one future instant, even across clock changes',async()=>{
 const clock=class extends Date{static now(){return Date.parse('2027-01-01T12:00:00-08:00')}}
 const {inputs,fill,calls}=await setup({accountToken:'test'},clock)
 for(const due of ['2027-01-01 12:00','2027-02-30 09:00','2027-03-14 02:30','2027-11-07 01:30','2028-03-01 09:00']){
  fill('Sub quotes due (PT): '+due)
  assert.equal(inputs.due.value,'')
 }
 fill('Sub quotes due (PT): 2027-03-14 03:30')
 assert.equal(inputs.due.value,'2027-03-14T03:30')
 assert.ok(!calls.some(c=>c.body))
})

test('typed and pasted private URLs are blocked before a submission request',async()=>{
 const {inputs,fill,submit,calls}=await setup({accountToken:'test'})
 const invalid=['http://example.test/bid','https://example.test/bid?sig=value',
  'https://user:secret@example.test','https://example.test/bid#token=example','https://example.local/']
 for(const url of invalid){
  fill('Public invitation URL: '+url)
  assert.equal(inputs.url.value,'')
 }
 fill(filled)
 inputs.confirm.checked=true
 for(const url of invalid){
  inputs.url.value=url
  submit()
  assert.match(inputs.url.error,/public HTTPS/)
 }
 assert.ok(!calls.some(c=>c.body))
})
