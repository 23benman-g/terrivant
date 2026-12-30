import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {day,datePT} from '../public/rank.js'
import {normalizeSubmission} from '../lib/submissions.mjs'

const read=name=>readFileSync('public/'+name,'utf8')

test('team and submission sign-ins return to the right page and target the email form',()=>{
 const account=read('account.html')
 assert.match(account,/id="entry"/)
 for(const page of ['submit','team']){
  assert.ok(read(page+'.html').includes('href="/account?returnTo='+page+'#entry"'))
 }
})

test('the active Find Work link follows the view, and a matching deadline filter takes precedence',()=>{
 const location=new URL('https://terrivant.test/find-work')
 const markup=read('find-work.html').match(/<nav[^>]*simple-nav[^>]*>([\s\S]*?)<\/nav>/)[1]
 const links=[...markup.matchAll(/href="([^"]+)"/g)].map(([,path])=>({
  href:new URL(path.replaceAll('&amp;','&'),location).href,
  setAttribute(name,value){this[name]=value},
  removeAttribute(name){delete this[name]}
 }))
 const nav={querySelector:()=>null,querySelectorAll:()=>links}
 let update
 const document={
  querySelector:s=>s==='.simple-nav'?nav:null,
  addEventListener(name,callback){if(name==='work-view')update=callback}
 }
 runInNewContext(read('navigate.js'),{document,location,URL})
 const current=()=>[...new Set(links.filter(a=>a['aria-current']==='page').map(a=>new URL(a.href).search))]
 assert.deepEqual(current(),['?view=brief'])
 for(const [filter,expected] of [['tradesonly','?view=all&filter=tradesonly'],['open','?view=all']]){
  location.search='?view=all&filter='+filter
  update()
  assert.deepEqual(current(),[expected])
 }
})

test('a pasted multiline package passes real server validation and only submits once',async t=>{
 const cities=['Oakland'],trades=['Tile'],now=Date.now(),posts=[]
 const values={company:'East Bay Builders',city:cities[0],trade:trades[0],title:'Station package',
  scope:'Supply wall tile.\r\n\tInstall after inspection.',due:datePT(now+7*day)+'T12:30',
  person:'Alex',email:'example@example.test',url:'https://example.test/bid'}
 const control=()=>({options:[],replaceChildren(){},setCustomValidity(value){this.error=value}})
 const elements=Object.fromEntries(Object.keys(values).map(k=>[k,control()]))
 elements.confirm={checked:true}
 const form={elements,reportValidity:()=>!Object.values(elements).some(e=>e.error),reset(){}}
 const nodes={send:form,notice:{scrollIntoView(){}},history:{querySelector:control},items:{replaceChildren(){},append(){}},signin:{},retry:{}}
 const globals={
  document:{getElementById:id=>nodes[id],createElement:control,querySelectorAll:()=>[]},
  window:{addEventListener(){}},Option:class{},FormData:class{constructor(){return Object.entries(values)}},
  async fetch(path,options){
   if(options.body)posts.push(JSON.parse(options.body))
   return {ok:true,status:200,json:async()=>path==='/api/account'?{accountToken:'test'}:{items:[],cities,trades}}
  }
 }
 for(const [key,value] of Object.entries(globals)){
  const previous=Object.getOwnPropertyDescriptor(globalThis,key)
  t.after(()=>{if(previous)Object.defineProperty(globalThis,key,previous);else delete globalThis[key]})
  globalThis[key]=value
 }
 await import('../public/submit.js')
 await new Promise(resolve=>setImmediate(resolve))
 assert.equal(form.hidden,false)
 assert.ok(elements.due.min<values.due&&values.due<elements.due.max)
 const submit=()=>form.onsubmit({preventDefault(){}})
 values.person='   '
 submit()
 assert.equal(posts.length,0)
 values.person='Alex'
 submit();submit()
 await new Promise(resolve=>setImmediate(resolve))
 assert.equal(posts.length,1)
 assert.equal(posts[0].owner,'test')
 assert.equal(normalizeSubmission(posts[0],cities,trades,now)?.summary,'Supply wall tile. Install after inspection.')
 assert.match(nodes.notice.textContent,/Submitted for review/)
})
