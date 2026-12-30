import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const html=readFileSync('public/index.html','utf8')
const js=readFileSync('public/home.js','utf8')
const trade='Water & utilities'
const choices={trades:['Striping',trade],regional:{[trade]:{published:8,possible:2}}}
async function page(account,fail={}){
 const element=()=>({hidden:true,children:[],events:{},value:'',addEventListener(n,f){this.events[n]=f},querySelector(){return element()},
  add(o){this.children.push(o)},append(n){this.children.push(n)},replaceChildren(...items){this.children=items}})
 const el=Object.fromEntries([...html.matchAll(/ id="([^"]+)"/g)].map(m=>[m[1],element()]))
 const seen=[]
 const routes={account,layers:choices,work:choices,preview:{examples:[{id:601,city:'Orinda',name:'Road improvements'}]},health:{active:665}}
 const fetch=async path=>{
  const name=path.split('/').pop()
  seen.push(name)
  return {ok:!fail[name],json:async()=>routes[name]}
 }
 const document={getElementById:id=>el[id],createElement:element}
 function Option(label,value){this.label=label;this.value=value}
 runInNewContext(js,{document,window:element(),location:{search:''},Option,fetch,URLSearchParams})
 await new Promise(r=>setImmediate(r))
 return {el,seen,change(v){el.trade.value=v;el.trade.events.change()}}
}
const url=el=>new URL(el.href,'https://terrivant.com')
test('homepage preserves a trade through trial and map links and resets to all',async()=>{
 const {el,change,seen}=await page({mail:true})
 assert.equal(el.trade.children.length,2)
 assert.equal(seen.includes('work'),false)
 change(trade)
 for(const id of ['offer','map-link','trade-map'])assert.equal(url(el[id]).searchParams.get('trade'),trade)
 assert.equal(url(el.offer).hash,'#entry')
 assert.match(el.scope.textContent,/8 published matches.*2 possible matches/)
 assert.equal(url(el.samples.children[0]).searchParams.get('project'),'601')
 change('')
 assert.equal(el.scope.hidden,true)
 assert.equal(el.offer.href,'/account#entry')
 assert.equal(el['trade-map'].href,'/map')
})
test('an active trial remains tied to its selection and paid users open their brief',async()=>{
 const {el,change}=await page({member:true,trialEnds:'2027-01-01',trialTrade:'Striping',trialCity:'Orinda'})
 change(trade)
 assert.equal(url(el.offer).searchParams.get('trade'),'Striping')
 assert.equal(url(el.offer).searchParams.get('city'),'Orinda')
 assert.equal(url(el['trade-map']).searchParams.get('trade'),trade)
 const paid=await page({member:true})
 assert.equal(paid.el.offer.href,'/find-work?view=brief')
})
test('trade lookup retries once, reports unavailable data and leaves other actions usable',async()=>{
 const a=await page({mail:true,trialEligible:true},{layers:true})
 assert.equal(a.el.trade.children.length,2)
 assert.equal(url(a.el.offer).hash,'#professional')
 const b=await page({mail:true,trialUsed:true},{layers:true,work:true})
 assert.equal(b.el.scope.hidden,false)
 assert.match(b.el.scope.textContent,/reload/i)
 assert.equal(b.el.offer.href,'/account')
})
