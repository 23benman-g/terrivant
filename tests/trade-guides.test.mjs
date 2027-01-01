import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {guides} from '../scripts/trade-guides.mjs'
import {selection,upcoming} from '../public/trade.js'

const file=name=>readFileSync('public/'+name,'utf8')
test('guides are useful without scripts and discoverable at stable trade URLs',()=>{
 execFileSync(process.execPath,['scripts/build-trades.mjs','--check'])
 for(const field of ['title','slug','lead','question','trade'])assert.equal(new Set(guides.map(g=>g[field])).size,guides.length)
 const sitemap=file('sitemap.xml'),home=file('index.html')
 assert.ok(sitemap.includes('/submit</loc>')&&home.includes('Post a free invitation'))
 for(const g of guides){
  const href='/trades/'+g.slug,html=file(href.slice(1)+'.html')
  assert.ok(home.includes('href="'+href+'"'))
  assert.ok(sitemap.includes('https://terrivant.com'+href+'</loc>'))
  assert.ok(html.includes('rel="canonical" href="https://terrivant.com'+href+'"'))
  assert.equal((html.match(/<h1>/g)||[]).length,1)
  assert.equal((html.match(/<input type="checkbox"/g)||[]).length,3)
  assert.equal((html.match(/href="\/trades\//g)||[]).length,guides.length-1)
  assert.ok(html.includes('href="/account?trade='+encodeURIComponent(g.trade)+'#entry"'))
  assert.ok(html.includes('subject=Terrivant%20match'))
  assert.ok(html.includes(g.question))
  assert.doesNotMatch(html,/\b20\d\d\b|<time|\/api\/checkout|<script>(?!\s*<)/)
  for(const [,path] of html.matchAll(/(?:href|src)="\/([^"?#]*)/g)){
   if(path)assert(existsSync('public/'+path)||existsSync('public/'+path+'.html'),path)
  }
 }
})
const today=Date.parse('2027-01-01T17:00Z')
const brief={id:'kennedy',trades:['Concrete','HVAC'],links:[['Source','https://example.invalid/']],quote:'2027-01-05T17:00Z',expires:today+3600000}
test('expired, mismatched and out-of-region examples are hidden rather than substituting unrelated work',()=>{
 const list=[brief,{...brief,id:'park'},{...brief,id:'santarosa'}]
 assert.deepEqual(selection(list,'Concrete',today).map(r=>r.id),['kennedy','santarosa'])
 assert.deepEqual(selection(list,'HVAC',today),[brief])
 for(const value of [brief.expires,Date.parse(brief.quote)])assert.deepEqual(selection(list,'HVAC',value),[])
 assert.deepEqual(selection([{...brief,quote:new Date(today).toISOString()}],'HVAC',today),[])
 assert.deepEqual(selection(list,'Roofing',today),[])
 assert.deepEqual(selection([{},null],'Electrical',today),[])
})
test('MEP dates are trade specific, all-day reminders use Pacific time and timed reminders expire exactly',()=>{
 const b={milestones:[{kind:'walk',at:'2027-01-18T11:00:00-08:00'},{kind:'eligibility',at:'2027-01-18'}]}
 assert.equal(upcoming(b,'Plumbing',today).length,2)
 assert.equal(upcoming(b,'Roofing',today).length,1)
 assert.equal(upcoming(b,'Electrical',Date.parse('2027-01-18T19:00Z')).length,1)
 assert.equal(upcoming(b,'Electrical',Date.parse('2027-01-19T07:59Z')).length,1)
 assert.equal(upcoming(b,'Electrical',Date.parse('2027-01-19T08:00Z')).length,0)
})
