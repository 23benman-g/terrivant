// Read-only. Use the existing Vercel request metrics, with no tracking script.
import {readFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
export function query(ownerId,projectId,startTime,endTime){
 return {...{
  "metric": "vercel.request.count",
  "aggregation": "sum",
  "groupBy": [
    "request_path"
  ],
  "limit": 10,
  "filter": "request_path in ('/', '/find-work', '/account', '/map', '/directory', '/signals', '/submit', '/team') and environment eq 'production' and http_status ge 200 and http_status lt 300 and request_method eq 'GET'",
  "granularity": {
    "minutes": 1440
  },
  "bucketTimezone": "America/Los_Angeles"
},scope:{type:'project',ownerId,projectIds:[projectId]},startTime,endTime}
}
export function summary(response){
 if(!Array.isArray(response.data)||response.truncated)throw Error('Incomplete traffic results')
 const out=new Map()
 for(const row of response.data){
  const n=row.vercel_request_count_sum
  if(n===null)continue
  if(!Number.isFinite(n)||!row.request_path)throw Error('Unexpected traffic record')
  out.set(row.request_path,(out.get(row.request_path)||0)+n)
 }
 return [...out].map(([page,requests])=>({page,requests})).sort((a,b)=>b.requests-a.requests)
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const {VERCEL_TOKEN,VERCEL_ORG_ID,VERCEL_PROJECT_ID}=process.env
 const end=new Date(),start=new Date(end.getTime()-86400000)
 let data
 if(process.argv[2])data=JSON.parse(await readFile(process.argv[2],'utf8'))
 else{
  if(!VERCEL_TOKEN||!VERCEL_ORG_ID||!VERCEL_PROJECT_ID)throw Error('Set local Vercel team, project and read credentials first.')
  const res=await fetch('https://api.vercel.com/v2/observability/query?teamId='+encodeURIComponent(VERCEL_ORG_ID),{
   method:'POST',redirect:'error',signal:AbortSignal.timeout(20000),
   headers:{Authorization:'Bearer '+VERCEL_TOKEN,'Content-Type':'application/json'},
   body:JSON.stringify(query(VERCEL_ORG_ID,VERCEL_PROJECT_ID,start.toISOString(),end.toISOString()))
  })
  if(!res.ok)throw Error('Vercel metrics unavailable: HTTP '+res.status)
  data=await res.json()
  console.log(start.toISOString(),'to',end.toISOString())
 }
 console.log('Successful production page requests, including repeat visits and bots')
 console.table(summary(data))
}
