import test from 'node:test'
import assert from 'node:assert/strict'
import {prepareRoutes,attachRoutes,routeStats,explorerWithRoutes} from '../lib/contractors.mjs'
import {build} from '../lib/discovery.mjs'
import {Script} from 'node:vm'
const p={name:'Drain line',id:0,city:'Berkeley',address:'123 Main',source:'https://agency.example.org/drain',ref:'W123',stage:'Planned'}
const identity=[p.city,p.name,p.address,p.source,p.ref]
const office={firm:'Sample Builders',title:'Estimating office',phone:'510-555-0123',aliases:['Sample Builders Inc.'],contactSource:'https://firm.example.org',bluebook:'https://www.thebluebook.com/example'}
const c={...office,person:'Sam Hill',projectSource:p.source,relation:'Plan holder'}
const source={edition:1,checked:'2026-12-20',offices:[office],projects:[{id:0,identity,contacts:[c]}]}
const index=prepareRoutes(source)
const join=(patch={},team=[],people=[],bids=[])=>attachRoutes(index,{...p,...patch},team,people,bids)
test('attachment is bound to every project identifier and respects closed and restricted work',()=>{
 assert.equal(join().contacts.length,1)
 for(const k of ['id','name','city','address','source','ref'])assert.equal(join({[k]:'Other'}).contacts.length,0)
 assert.equal(join({stage:'Closed'}).contacts.length,0)
 assert.equal(join({},[],[],[{restrictedContact:true}]).contacts.length,0)
})
test('office fallback requires a sourced role and reviewed alias, never transferring a person or quote window',()=>{
 const a={name:'Sample Builders, Inc.',role:'Bidder',source:p.source}
 const fallback=(patch={})=>join({id:2},[{...a,...patch}]).contacts
 assert.equal(fallback().length,1)
 assert.equal(fallback()[0].office,true)
 assert.equal(fallback()[0].direct,false)
 assert.equal(fallback()[0].person,undefined)
 assert.equal(fallback()[0].quoteDeadline,undefined)
 for(const patch of [{name:'Sample Builders JV'},{name:'Sample'},{role:'Architect'},{source:''},{historic:true}])assert.equal(fallback(patch).length,0)
})
test('shared office lines do not collapse different staff or the developer with the builder',()=>{
 const others=[{...c,name:'Another Company',firm:'Another Company',person:null,role:'Developer'},{...c,name:'Ellen · Sample Builders',person:'Ellen'}]
 const {contacts,team}=join({},[],others)
 assert.equal(contacts.length,3)
 assert.equal(contacts[0].contractor,undefined)
 assert.equal(team[0].role,'Plan holder')
 assert.equal(routeStats([{contacts}]).added,1)
})
test('overlapping staff get source attribution without downgrading existing bidder evidence',()=>{
 const t={name:c.firm,role:'Bidder',source:p.source}
 const orig={...c,name:c.person+' · '+c.firm,source:p.source,role:'Bidder',bluebook:null,email:'person@sample.example'}
 const {contacts,team}=join({},[t],[orig])
 assert.equal(contacts.length,1)
 assert.equal(contacts[0].email,orig.email)
 assert.equal(contacts[0].bluebook,c.bluebook)
 assert.equal(contacts[0].role,'Bidder')
 assert.equal(routeStats([{contacts}]).added,0)
 assert.equal(team.filter(f=>f.role==='Bidder').length,1)
 assert.equal(orig.bluebook,null)
})
test('new firm data never expands the two-record public selection or creates quote requests',()=>{
 const info={...p,trades:[],suggested:[],contacts:[]}
 const snap={base:[p],enrichment:[info],matches:{},evidence:[],contractors:index}
 const watch={sources:[],records:[]},feed={rows:[],checks:[]}
 assert.equal(build(snap,feed,watch,false).rows.length,0)
 const rows=build(snap,feed,watch,true).rows
 assert.equal(rows[0].contacts[0].person,c.person)
 assert.equal(rows[0].changes.length,0)
 assert.equal(rows[0].firms[0].role,'Plan holder')
 const header='const researchTeams='+JSON.stringify({0:{identity:identity.slice(0,4),people:[]}})+';\n'
 const code=explorerWithRoutes(header+"function card(p){return (p.addendum?sourceButton(p.addendum,'Addendum 1'):'')}",rows)
 new Script(code)
 assert.match(code,/The Blue Book/)
 assert.match(code,/Sam Hill/)
 assert.doesNotMatch(explorerWithRoutes(header,[{...rows[0],address:'Other'}]),/Sam Hill/)
})
test('no lookalike hosts and no contact carryover if a contract is reassigned',()=>{
 assert.throws(()=>prepareRoutes({...source,offices:[{...office,bluebook:'https://thebluebook.com.invalid/contact'}]}))
 const guard=['W123','award',c.firm,p.source]
 const data=prepareRoutes({...source,projects:[{id:0,identity,contacts:[{...c,guard}]}]})
 assert.equal(attachRoutes(data,p,[],[],[{ref:'W123',kind:'award',firm:'Another firm',source:p.source}]).contacts.length,0)
 assert.equal(attachRoutes(data,p,[],[],[{ref:'W123',kind:'award',firm:c.firm,source:p.source}]).contacts.length,1)
})
test('named staff counts exclude prior contacts, repeated names and general offices',()=>{
 const office=join().contacts[0]
 const named={...office,person:'Named Staff',projectNamed:true,office:false}
 const contacts=[office,named,{...named,person:'Prior person',historic:true},{...office,person:undefined}]
 const stats=routeStats([{contacts},{contacts:[office]}])
 assert.equal(stats.activePeople,2)
 assert.equal(stats.bookActivePeople,2)
 assert.equal(stats.bookPeopleProjects,2)
 assert.equal(stats.namedByProject,1)
 assert.equal(office.direct,false)
 const head='const researchTeams='+JSON.stringify({0:{identity:identity.slice(0,4),people:[]}})+';\n'
 const rows=[{...p,contacts,firms:[]}]
 const map=explorerWithRoutes(head,rows)
 assert.match(map,/Company contact/)
 assert.match(map,/Named in project record/)
 assert.doesNotMatch(office.role,/Company contact/)
})
test('a separate company bio cannot identify a project assignee',()=>{
 const person={...c,assigned:true,nameSource:'https://firm.example.org/people'}
 const directory=prepareRoutes({...source,projects:[{id:0,identity,contacts:[person]}]})
 const [entry]=attachRoutes(directory,p,[],[],[]).contacts
 assert.equal(entry.projectNamed,false)
 assert.equal(entry.office,true)
 assert.equal(entry.direct,false)
})
