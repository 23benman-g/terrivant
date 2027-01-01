// North Bay project intelligence. Agency GIS coordinates are published map points,
// not parcel boundaries. None of the dates here are bidding or pricing cutoffs.
export {northSeed} from './north-plan-data.mjs'
const sr='https://services2.arcgis.com/BhTdzxiJkq4oXsPh/arcgis/rest/services/CIP_Online/FeatureServer/0'
const water='https://services.arcgis.com/FTjL1KTOfqWeCxct/arcgis/rest/services/CIP_Public2_WFL1/FeatureServer/1'
const flood='https://services6.arcgis.com/T8eS7sop5hLmgRRH/arcgis/rest/services/Flood_Control_Projects_WFL1/FeatureServer/0'
const napa='https://services1.arcgis.com/Ko5rxt00spOfjMqj/arcgis/rest/services/Current_PBES_Projects_Public/FeatureServer/0'
const dot='https://consmap.dot.ca.gov/'
const query=url=>url+'/query?where=1%3D1&outFields=*&outSR=4326&f=json'
const info=(url,field,id)=>url+'/query?where='+field+'%3D'+(typeof id==='number'?id:'%27'+encodeURIComponent(id)+'%27')+'&outFields=*&returnGeometry=false&f=html'
const clean=s=>typeof s==='string'?s.replace(/<[^>]*>/g,' ').replace(/&amp;/gi,'&').replace(/[\x00-\x1f]+/g,' ').replace(/\s+/g,' ').trim():''
const brief=(s,n=180)=>s.length>n?s.slice(0,n-1).replace(/\s+\S*$/,'')+'…':s
const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Los_Angeles',dateStyle:'short'})
const closed=/\b(?:cancell?ed|withdrawn|terminated|deferred|on hold|postponed|completed|abandon\w*|denied|expired|closed|finaled)\b/i
const point=(x,y,[west,south,east,north])=>Number.isFinite(x)&&Number.isFinite(y)&&x>=west&&x<=east&&y>=south&&y<=north?
 {lng:Number(x.toFixed(6)),lat:Number(y.toFixed(6))}:null
function features(body,key,bounds){
 const data=JSON.parse(body)
 if(data?.error||data?.exceededTransferLimit||data?.geometryType!=='esriGeometryPoint'||data?.spatialReference?.wkid!==4326||
    !Array.isArray(data.features)||!data.features.length||!data.features.some(f=>Object.hasOwn(f?.attributes||{},key)))throw Error('Source format changed or unavailable')
 return data.features.flatMap(f=>{
  const a=f?.attributes,g=f?.geometry
  const pin=point(g?.x,g?.y,bounds)
  return a&&pin?[{a,pin}]:[]
 })
}
function projectDate(value){
 const m=clean(value).match(/^([A-Z][a-z]{2}) (\d{1,2}), (20\d\d)$/)
 if(!m)return ''
 const month='Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ').indexOf(m[1])
 const date=new Date(Date.UTC(+m[3],month,+m[2]))
 return date.getUTCMonth()===month?date.toISOString().slice(0,10):''
}
const dedup=rows=>{
 const seen=new Map(),names=new Set()
 for(const row of rows){
  const key=row.title.toLowerCase().replace(/[^a-z0-9]/g,'')
  if(!seen.has(row.uid)&&key&&!names.has(key)){seen.set(row.uid,row);names.add(key)}
 }
 // Inference affects the "possible" filter only. Exact matches must be
 // backed separately by current source text in specialtyEvidence().
 const likely=({title,summary})=>{
  const subject=title+' '+summary
  if(/electrification|\bVFD replacements|behind.the.meter|standby generator/i.test(title))return 'Electrical'
  if(/boiler/i.test(title))return 'HVAC'
  if(/telecomm?\b|telecommunication/i.test(title))return 'Low voltage & controls'
  if(/roof replacement/i.test(title))return 'Roofing'
  if(/pavement|slurry|asphalt|roadway repairs|roadway overlay|parking expansion|storage yard for vehicles/i.test(subject))return 'Paving'
  if(/planting maintenance|irrigation system|riparian habitat|fire & fuels|tree mitigation|creek[s]? restoration/i.test(title))return 'Landscaping'
  if(/earthmoving|excavation|sediment removal|ditch excavation/i.test(subject))return 'Excavation'
  if(/vineyard erosion control plan|interchange|slope protection|slipout repair|overcrossing|retaining wall|levee|berm|wetlands|baylands|bridge overlay|trail access/i.test(subject))return 'Civil'
  if(/treatment plant|siphon|trunk rehabilitation|well rehabilitation|pump station|storage tanks?|backwash|flood|culvert|sewer|pipeline|stormwater|laguna treatment/i.test(subject))return 'Water & utilities'
 }
 return [...seen.values()].map(r=>{
  const suggestedTrade=likely(r)
  return suggestedTrade?{...r,suggestedTrade}:r
 })
}
function santaRosa(body,{now=Date.now()}={}){
 const today=day.format(now),group=new Map(),rows=[]
 // One city project can have a point for each pump or roadway segment.
 // Group by city project number and retain a real point from that group.
 for(const {a,pin} of features(body,'Project_ID',[-122.95,38.25,-122.51,38.60])){
  if(!Number.isSafeInteger(a.Project_ID)||a.Project_ID<=0)continue
  const entries=group.get(a.Project_ID)||[]
  entries.push({a,pin});group.set(a.Project_ID,entries)
 }
 for(const [id,entries] of group){
  const {a,pin}=entries.sort((p,q)=>p.pin.lng-q.pin.lng||p.pin.lat-q.pin.lat)[0]
  const title=clean(a.Title).replace("Beind-the-Meter","Behind-the-Meter"),phase=clean(a.Status)
  if(!title||closed.test(title)||!['Design','Construction','Planning','Continuous'].includes(phase))continue
  if(entries.some(x=>['Status','Title','PostToInte','Est_End','Hyperlink'].some(k=>x.a[k]!==a[k])))continue
  if(a.PostToInte!=='True'||a.Hyperlink!=='https://cippublic.srcity.org/ProjPages/'+id+'.html')continue
  const end=projectDate(a.Est_End),start=projectDate(a.Est_Start)
  if(!end&&!['-',''].includes(clean(a.Est_End))||end&&end<today||end&&start&&start>end||phase==='Construction'&&!end)continue
  const period=[start&&'Estimated start '+start,end&&'estimated finish '+end].filter(Boolean).join(' · ')
  const note=entries.length>1?'One of '+entries.length+' project points is shown. ':''
  const action=phase==='Construction'?'Check the awarded scope and remaining packages.':'Check the project file for design progress and procurement plans.'
  rows.push({uid:'sr-'+id,ref:'CIP '+id,title,phase:phase==='Continuous'?'Ongoing program':phase,city:'Santa Rosa',agency:'City of Santa Rosa',address:'',...pin,
   url:info(sr,'Project_ID',id),documents:[{url:a.Hyperlink,label:'City project file'}],
   summary:'City capital plan · '+phase+'. '+(period?period[0].toUpperCase()+period.slice(1)+'. ':'')+note+action})
 }
 return dedup(rows)
}
function marinWater(body){
 const rows=[]
 for(const {a,pin} of features(body,'UniqueId',[-122.96,37.81,-122.39,38.30])){
  const ref=clean(a.UniqueId),title=clean(a.PROJECT).replace("Stabalization","Stabilization").replace("Treamtment","Treatment"),kind=clean(a.ASSET_CATEGORY),cost=a.TOTAL_ESTIMATED_PROJECT_COST
  if(!/^\d{3,8}$/.test(ref)||Number(ref)!==a.UNIQUE_ID||!title||closed.test(title)||!['Planned','Construction'].includes(a.PROJECT_STATUS))continue
  const url=clean(a.URL)
  const documents=/^https:\/\/(?:www\.)?marinwater\.org\/[a-z0-9/_-]+$/i.test(url)?[{url,label:'District project page'}]:[]
  const amount=Number.isFinite(cost)&&cost>0?'District project estimate $'+Math.round(cost).toLocaleString('en-US')+' across all scopes. ':''
  const phase=a.PROJECT_STATUS==='Planned'?'Planning':'Construction'
  const city=/^Marin City\b/.test(title)?'Marin City':/^Mill Valley\b/.test(title)?'Mill Valley':/^Fairfax Manor/.test(title)?'Fairfax':/^San Geronimo/.test(title)?'San Geronimo':'Marin County'
  rows.push({uid:'mw-'+ref,ref:'MW '+ref,title,phase,city,agency:'Marin Water',address:'',...pin,documents,url:info(water,'UniqueId',ref),
   summary:'Marin Water · '+(kind?kind+' · ':'')+a.PROJECT_STATUS+'. '+amount+'Confirm the current phase and procurement route with the district.'})
 }
 return dedup(rows)
}
function marinFlood(body){
 const rows=[]
 for(const {a,pin} of features(body,'ProjectName',[-122.90,37.81,-122.39,38.30])){
  const title=clean(a.ProjectName),link=clean(a.Web_Link)
  if(!title||closed.test(title)||!/^\d+$/.test(a.FCZ)||!Number.isSafeInteger(a.OBJECTID)||a.Webpage!=='Yes'||
   !/^https:\/\/flooddistrict\.marincounty\.gov\/[a-z0-9-]+\/?$/.test(link))continue
  const city=/^Marin City/.test(title)?'Marin City':/^Novato Creek/.test(title)?'Novato':/^San Anselmo/.test(title)?'San Anselmo':'Marin County'
  rows.push({uid:'mf-'+link.split('/')[3],ref:'FCZ '+a.FCZ+' · '+a.OBJECTID,title,city,phase:'Project watch',address:'',...pin,
   agency:'Marin County Flood Control and Water Conservation District',url:info(flood,'OBJECTID',a.OBJECTID),documents:[{url:link,label:'Flood district project page'}],
   summary:'Flood control zone '+a.FCZ+'. Listed on the district’s current projects map. Confirm the phase, remaining work and contracting authority before estimating.'})
 }
 return dedup(rows)
}
function napaCity(address){
 const names=['American Canyon','Yountville','Calistoga','St. Helena','Oakville','Angwin','Rutherford','Napa']
 const normalized=address.replace(/St[.]? Helena/gi,'St. Helena').replace(/[, ]+(?:CA)?\s*(?:9\d{4})?$/i,'').trim()
 return names.find(s=>normalized.toLowerCase().endsWith(' '+s.toLowerCase())||normalized.toLowerCase().endsWith(', '+s.toLowerCase()))||'Napa County'
}
function napaPlans(body,{now=Date.now()}={}){
 const rows=[]
 for(const {a,pin} of features(body,'Project_PermitNum',[-122.68,38.12,-122.03,38.85])){
  const ref=clean(a.Project_PermitNum),status=clean(a.Project_Status),name=clean(a.Project_Name),kind=clean(a.Project_Type)
  const desc=clean(a.Project_Desc),app=clean(a.Project_AppType)
  if(a.Project_PublicView!=='yes'||!/^P\d{2}-\d{5}(?: & P\d{2}-\d{5})?$/.test(ref)||!name||
    closed.test(status+' '+name)||/incomplete|approved|pending payment|^complete$|expired|on appeal|inactiv|remov|void|rejected|dormant|built/i.test(status)||
    /appeal|variance|land division|parcel map|ordinance|temporary event|revocation|text amendment|public hearing|scoping session|\bADU\b|single[- ]family/i.test([name,app].join(' ')))continue
  const opened=a.Project_SubDate
  if(!Number.isSafeInteger(opened)||opened>now||opened<Date.UTC(2022,0,1)||(!status&&opened<now-3*366*86400000))continue
  // Erosion-control records represent commercial site work proposed by the
  // applicant. No building or installation contract is inferred from them.
  const ecp=/erosion control plan/i.test(app)&&kind==='Vineyards'
  if(!ecp&&!/winery|telecom|warehouse|industrial|parking expansion|storage|logistics center|resort|irrigation water storage|new building|commercial development|hotel|hospital|retail|office building|multifamily/i.test([kind,name,desc].join(' ')))continue
  if(/\b(?:agricultural dwelling|detached dwelling|single.family|residential addition|accessory dwelling)\b/i.test(desc))continue
  const street=clean(a.Project_Address),address=/^(?:not assigned|no situs|999 temp|unknown|TBD|n\/?a$)/i.test(street)?'':street
  const city=napaCity(address),title=brief(name,135)
  const docs=clean(a.Project_Docs)
  const documents=/^https:\/\/(?:www\.)?pbes\.cloud\/index\.php\/s\/[a-z0-9_-]+\/?$/i.test(docs)?[{label:'County application documents',url:docs}]:[]
  const label=ecp?'Vineyard erosion control plan':app||kind||'Planning application'
  const note=desc.length>22?brief(desc,222).replace(/([^.!?…])$/,'$1.')+' ':''
  rows.push({uid:'np-'+ref.split(' ')[0],ref,title,phase:'Permit review',agency:'Napa County Planning, Building and Environmental Services',city,address,...pin,documents,
   url:info(napa,'Project_PermitNum',ref),
   summary:label+' · Filed '+new Date(opened).toISOString().slice(0,10)+'. '+note+'Planning lead only. Check the county file for approval, current scope and timing.'})
 }
 return dedup(rows)
}

// District 4 covers many counties. Only include a job after its project sheet
// has been checked for location and scope. The KML carries no county field.
// Exclude corridor markers shared by unrelated contracts and the Hearn Avenue
// crossing already covered by Santa Rosa. Verify the description on refresh.
const roads={
 '04-0G6424':['Point Reyes Station','Sir Francis Drake Boulevard to B Street','SR 1 · Bridge and box culvert work','Replace Br, Widen Box Culvert'],
 '04-0J3014':['Sonoma County','Near Jenner, north of Meyers Grade Road','SR 1 · Planting maintenance near Jenner','Maintain Existing Planted Areas'],
 '04-0Q7904':['Napa County','Wild Horse Valley Road to south of SR 128','SR 121 · Sheet pile walls and slope protection','Install Sheet Pile Walls'],
 '04-0Q8204':['Napa','First Street to Trancas Street','SR 29 · Drainage and pump modifications','Const Drainage Systems'],
 '04-0V5004':['Sonoma County','North of Valley Ford','SR 1 · Culvert and slipout repair','Culvert Repair Slipout'],
 '04-0V8304':['Sonoma County','Postmile 16.07','SR 128 · Soldier pile retaining wall','Calistoga Soldier Pile'],
 '04-1J9614':['Marin County','Point Reyes Station and Tomales','SR 1 · Roadside planting maintenance','Maintain Existing Planted Area'],
 '04-1K7314':['Sonoma County','Fort Ross Road to Moon Rock Campground','SR 1 · Planting maintenance near Fort Ross','Maintain Existing Planted Area'],
 '04-1K7514':['Sonoma County','Miller Creek to Vantage Road','SR 1 · Planting maintenance near Miller Creek','Maintain Existing Planted Area'],
 '04-1Q2304':['Tiburon','Tower Drive to Main Street','SR 131 · Roadway overlay and curb ramps','Cold Plane,Rhma Overlay'],
 '04-2AA304':['Corte Madera','North of the SR 131 interchange','US 101 · Roadway and ditch excavation','Roadway And Ditch Excavation'],
 '04-2K7404':['Novato','Ignacio Overhead to Petaluma River Bridge','SR 37 · Asphalt pavement work','Cold Plane Ac Pvmt'],
 '04-2Q4204':['Sonoma County','Forestville to Cotati','SR 116 · Concrete barrier replacement','Replace Conc Barrier'],
 '04-2Q5004':['Novato','Petaluma River Bridge near Novato','SR 37 · Bridge overlay and barrier work','Polyester Conc Overlay'],
 '04-2X7504':['Calistoga','SR 128 to Lake County line','SR 29 · Asphalt pavement work near Calistoga','Cold Plane Asphalt Concrete Pavement'],
 '04-2X8104':['Sebastopol','Guerneville Road to Cooper Road','SR 116 · Asphalt pavement work near Graton and Sebastopol','Cold Plane Asphalt Concrete Pavement'],
 '04-3G9014':['Sonoma County','Near Schellville, SR 116 and SR 121','SR 116 · Planting maintenance near Schellville','Maintain Existing Planted Area'],
 '04-3X0504':['Guerneville','SR 116 at postmile 10.4','SR 116 · Slipout and drainage repair','Slipout And Drainage Repair'],
 '04-4AC704':['San Rafael','Wornum Drive to Miller Creek','US 101 · Asphalt overlay near San Rafael','Cold Plane & Hma Overlay'],
 '04-4G21A4':['Napa County','Huichica Creek Bridge','SR 121 · Planting maintenance near Huichica Creek','Maintain Existing Planted Area'],
 '04-4G84A4':['Napa County','Capell Creek Bridge','SR 128 · Environmental mitigation at Capell Creek','Environmental Permit Mitigation'],
 '04-4H0514':['Sonoma County','Sonoma Creek and Hooker Creek bridges','SR 12 · Planting maintenance at creek bridges','Maintain Existing Planted Area'],
 '04-4J4114':['American Canyon','Rio Del Mar to North Kelly Road','SR 29 · Planting maintenance near American Canyon','Maintain Existing Planted Area']
}
function caltrans(body,{now=Date.now()}={}){
 if(!/<kml\b/.test(body)||!/<\/kml>\s*$/.test(body)||!body.includes('Estimated Percent Complete:')||!body.includes('EA: 04-'))throw Error('Source format changed or unavailable')
 const rows=[],today=day.format(now)
 for(const section of body.split('<Placemark>').slice(1)){
  const ref=section.match(/EA: (04-[A-Z0-9]{6})</)?.[1]
  if(!Object.hasOwn(roads,ref))continue
  const [city,address,title,expected]=roads[ref],path='consproject1.php?DISTEA='+ref.replace('-','')
  const desc=clean(section.match(/Project Description: ([^<]*)</)?.[1])
  const finish=section.match(/Estimated Completion Date: (20\d\d-\d\d-\d\d)</)?.[1]
  const start=section.match(/Begin Construction Date: (20\d\d-\d\d-\d\d)</)?.[1]
  const progress=Number(section.match(/Estimated Percent Complete: (\d{1,3})%</)?.[1])
  const contractor=clean(section.match(/Contractor: ([^<]*)</)?.[1])
  const coords=section.match(/<coordinates>(-\d+\.\d+),(\d+\.\d+),/)
  const pin=point(Number(coords?.[1]),Number(coords?.[2]),[-123.56,37.81,-122.10,38.90])
  if(!pin||!desc.startsWith(expected)||closed.test(desc)||!section.includes("href='"+path+"'")||!contractor||!finish||!start||start>today||
     finish<today||!Number.isFinite(Date.parse(finish))||!(progress>=0&&progress<100))continue
  rows.push({uid:'ct-'+ref,ref,title,city,address,phase:'Construction',...pin,agency:'Caltrans District 4',url:dot+path,
   summary:'Awarded contractor · '+contractor.replace(/\.$/,'')+'. Caltrans reports '+progress+'% complete with estimated completion '+finish+'. Project progress only. Check remaining subcontract scope with the awarded team.'})
 }
 return dedup(rows)
}
export const northPlans=[
 ['srcip','Santa Rosa · city capital projects',query(sr),'City of Santa Rosa','Santa Rosa',santaRosa],
 ['marinwater','Marin Water · capital projects',query(water),'Marin Water','Marin County',marinWater],
 ['marinflood','Marin County · flood control projects',query(flood),'Marin County Flood Control and Water Conservation District','Marin County',marinFlood],
 ['napapbes','Napa County · planning applications',query(napa),'Napa County Planning, Building and Environmental Services','Napa County',napaPlans],
 ['ncaltrans','Caltrans · North Bay construction',dot+'consmapkml.php','Caltrans District 4','North Bay',caltrans]
]
