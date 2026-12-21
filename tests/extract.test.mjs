import test from 'node:test'
import assert from 'node:assert/strict'
import {extract,parseCatalog,build} from '../scripts/extract.mjs'

const source='https://agency.example/projects/42'
const link='https://agency.example/documents/package'
const record={
 name:'Example',address:'Demo Road',city:'Example City',ref:'42',type:'Education',stage:'Planned',
 date:'Jun 2026',publisher:'Agency',source,scope:'Replace switchgear.'
}
const applicant={
 name:'Example applicant',role:'Applicant',phone:'555-0100',source,
 ids:[0],identity:[record.city,record.name,record.address]
}
const fixture=()=>({
 records:[record],cityAnchors:{[record.city]:[100,100]},
 fieldData:{people:[],dates:[],desks:[{cities:[record.city],role:'Planning office',name:'Example desk',source}]},
 reviewedContacts:[applicant],
 followupRecords:{},additionalPeople:[],evidence:{},
 recordNotes:{0:[{facts:['Check fencing.'],team:[{name:'Owner',role:'Developer'}],source:link,date:'Apr 2026'}]},
 feedNotes:{},comparison:{projects:{0:[source,record.name,record.address,record.ref,'match',[]]},contacts:{}},
 rows:[],programEstimates:{}
})

test('parse only requested JSON data, including extra lists, without executing scripts from the source directory',()=>{
 const input='const fieldData={"people":[]};\nthrow Error();\nfieldData.people.push(...[\n{"name":"Example"}\n]);\nconst other=[1];'
 const parsed=parseCatalog(input,['fieldData'])
 assert.deepEqual(parsed.fieldData.people,[{name:'Example'}])
 assert.equal(parsed.other,undefined)
 assert.throws(()=>parseCatalog('const records=call();',['records']))
 assert.throws(()=>parseCatalog('const records=[];\nconst records=[];',['records']))
 assert.throws(()=>build(import.meta.dirname),/outside/)
})

test('explicit terms include sources, separate from inferred work and procurement',()=>{
 const [r]=Object.values(extract(fixture()))
 assert.deepEqual(r.trades,['Electrical','Fencing'])
 assert.deepEqual(r.clues,[{trade:'Electrical',term:'switchgear',source},{trade:'Fencing',term:'fencing',source:link}])
 assert.ok(r.suggested.includes('HVAC'))
 assert.ok(!r.trades.includes('HVAC'))
 assert.deepEqual(r.procurement,[])
 assert.equal(r.contacts.length,1)
 assert.equal(r.contacts[0].name,applicant.name)
 assert.equal(r.desk.role,'Planning office')
 assert.equal(r.firms[0].source,link)
})

test('a revised identity disconnects old filings and contacts and ignores personal flags',()=>{
 const data=fixture()
 data.flags={0:{category:'Personal flag'}}
 data.rows=[{...record,id:0,changed:1,source:link,address:'Different address',scope:'Repaint',notes:'Personal information',
   audit:{source:link,day:'2026-06-03',checked:['stage'],note:'Agency record'},
   procurement:[{kind:'notice',source:link,title:'Contract'}]}]
 const [r]=Object.values(extract(data))
 assert.deepEqual(r.contacts,[])
 assert.deepEqual(r.filings,[])
 assert.deepEqual(r.trades,[])
 assert.equal(r.review.stageOK,true)
 assert.equal(r.review.note,'Agency record')
 assert.equal(r.procurement[0].title,'Contract')
 assert.doesNotMatch(JSON.stringify(r),/Personal/)
})
