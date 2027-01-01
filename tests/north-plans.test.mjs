import test from 'node:test'
import assert from 'node:assert/strict'
import {northPlans,northSeed} from '../lib/north-plans.mjs'
const now=Date.parse('2027-01-01T08:15:00Z')
const readers=Object.fromEntries(northPlans.map(([key,,,,,parse])=>[key,parse]))
const point=(attributes,x=-122.73,y=38.44)=>({attributes,geometry:{x,y}})
const collection=(...features)=>JSON.stringify({geometryType:'esriGeometryPoint',spatialReference:{wkid:4326},features})
const project={Title:'Demonstration',Status:'Design',Project_ID:999,Hyperlink:'https://cippublic.srcity.org/ProjPages/999.html',Est_End:'Jan  5, 2027',PostToInte:'True'}
test('North Bay fallback is a dated register of unique source records with no inferred deadlines',()=>{
 const rows=Object.values(northSeed).flat()
 assert.ok(rows.length>=100)
 assert.deepEqual(Object.keys(northSeed).sort(),Object.keys(readers).sort())
 assert.equal(new Set(rows.map(r=>r.uid)).size,rows.length)
 assert.equal(new Set(rows.map(r=>r.url)).size,rows.length)
 for(const r of rows){
  assert.ok(r.title&&r.ref&&r.phase&&r.city&&r.summary&&r.agency)
  assert.match(r.url,/^https:\/\/(?:services[126]?\.arcgis\.com|consmap\.dot\.ca\.gov)\//)
  assert.ok(r.lat>37.8&&r.lat<39&&r.lng>-123.6&&r.lng< -122.0)
  assert.ok(Number.isFinite(Date.parse(r.checkedAt)))
  for(const field of ['deadline','quoteDeadline','invitation','listedDate'])assert.ok(!Object.hasOwn(r,field))
 }
})
test('multiple city points count once and never create a map centroid or a trade clock',()=>{
 const a=point(project),b=point(project,-122.70,38.42)
 const one=readers.srcip(collection(a,b),{now})
 assert.equal(one.length,1)
 assert.deepEqual(one,readers.srcip(collection(b,a),{now}))
 assert.equal(one[0].lng,a.geometry.x)
 assert.match(one[0].summary,/One of 2/)
 assert.deepEqual(readers.srcip(collection(a,point({...project,Status:'Hold'})),{now}),[])
 assert.deepEqual(readers.srcip(collection(a),{now:Date.parse('2027-01-06T08:00Z')}),[])
 for(const patch of [{PostToInte:'False'},{Status:'Project Pool'},{Est_End:'broken'},{Hyperlink:'https://example.org/'}])
  assert.deepEqual(readers.srcip(collection(point({...project,...patch})),{now}),[])
})
test('empty, truncated, wrong spatial reference and publisher errors fail closed',()=>{
 for(const item of [{error:{message:'ArcGIS'}},{exceededTransferLimit:true},{spatialReference:{wkid:3857}},{features:[]}]){
  const raw=JSON.stringify({...JSON.parse(collection(point(project))),...item})
  assert.throws(()=>readers.srcip(raw,{now}))
 }
 assert.deepEqual(readers.srcip(collection(point(project,0,0)),{now}),[])
 assert.throws(()=>readers.ncaltrans('<html>unavailable</html>',{now}))
})
test('Napa GIS retains commercial applications, omits residences, closed or incomplete cases, and ignores untrusted links',()=>{
 const a={Project_PermitNum:'P26-00999',Project_PublicView:'yes',Project_Name:'Warehouse',Project_AppType:'Use Permit',
  Project_Desc:'Commercial warehouse',Project_SubDate:Date.parse('2026-09-01'),Project_Status:'Pending',Project_Docs:'https://example.org/borrowed',Project_Address:'100 Example Rd St Helena'}
 const read=p=>readers.napapbes(collection(point({...a,...p},-122.5,38.5)),{now})
 assert.equal(read({})[0].city,'St. Helena')
 assert.deepEqual(read({})[0].documents,[])
 for(const patch of [{Project_Status:'Approved'},{Project_Status:'Incomplete'},{Project_Status:'On Hold'},{Project_PublicView:'no'},
  {Project_Desc:'Single-family residence'},{Project_AppType:'Temporary Event'},{Project_PermitNum:'P26-99'},{Project_SubDate:now+1}]){
  assert.deepEqual(read(patch),[])
 }
})
test('Marin water and flood sources retain published map points and suppress retired work',()=>{
 const row={PROJECT_STATUS:'Planned',PROJECT:'Hillside storage',UniqueId:'9999',UNIQUE_ID:9999,TOTAL_ESTIMATED_PROJECT_COST:22000}
 const parse=patch=>readers.marinwater(collection(point({...row,...patch},-122.59,37.91)))
 assert.match(parse({})[0].summary,/22,000 across all scopes/)
 assert.deepEqual(parse({PROJECT_STATUS:'Complete'}),[])
 assert.deepEqual(parse({UNIQUE_ID:1}),[])
 const entry={OBJECTID:102,ProjectName:'Culvert',Webpage:'Yes',FCZ:'1',Web_Link:'https://flooddistrict.marincounty.gov/culvert/'}
 const flood=p=>readers.marinflood(collection(point({...entry,...p},-122.59,37.91)))
 assert.equal(flood({}).length,1)
 assert.deepEqual(flood({Web_Link:'https://example.org/culvert/'}),[])
 assert.deepEqual(flood({ProjectName:'Culvert completed'}),[])
})
test('Caltrans only tracks reviewed contracts with matching identifiers, descriptions and current progress',()=>{
 const kml='<kml><Placemark>EA: 04-0G6424<br />Project Description: Replace Br, Widen Box Culvert, Rootwad Hab<br />Contractor: Sample Inc<br />Begin Construction Date: 2026-05-01<br />Estimated Completion Date: 2027-08-23<br />Estimated Percent Complete: 20%<br /><a href="consproject1.php?DISTEA=040G6424">Link</a><coordinates>-122.8045,38.0631,0</coordinates></Placemark></kml>'.replaceAll('"',"'")
 const read=x=>readers.ncaltrans(x,{now})
 assert.equal(read(kml)[0].phase,'Construction')
 for(const [from,to] of [['20%','100%'],['040G6424','040G6423'],['2027-08-23','2026-12-01'],['Replace Br','New scope'],['38.0631','37.0000']])
  assert.deepEqual(read(kml.replace(from,to)),[])
})
