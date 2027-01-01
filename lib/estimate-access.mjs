import {classify} from '../public/rank.js'
import {withMemberMap,withMapCamera} from './member-map.mjs'

// Standalone embeds use the already entitled work response and never the
// unfiltered catalog. An ID is not an access grant.
export function selectedEstimate(work,id){
 if(!/^(0|[1-9]\d{0,7})$/.test(id))return
 const row=work.rows.find(r=>r.id===Number(id)&&!r.signal)
 if(!row)return
 return {row,full:!!work.full,trial:!!work.trial,version:work.sourceVersion}
}
export function mapUnavailable(data){
 for(const e of data.examples)e.bids=e.bids.map(b=>['open','restricted','qualification'].includes(b.kind)?{...b,kind:'stale',due:'',walk:'',questions:''}:b)
 return data
}
export function mapSchedule(data,work,now=Date.now()){
 const ids=new Map(work.rows.map(r=>[r.id,r]))
 for(const example of data.examples){
  const record=ids.get(example.id)
  if(!record||record.name!==example.name||record.city!==example.city)continue
  const status=classify(record,now)
  example.bids=status.bids.map(b=>{
   if(status.dateWarning&&['open','restricted','qualification'].includes(b.kind))return {...b,kind:'stale',due:'',questions:'',walk:'',note:status.dateWarning}
   return b
  })
  if(status.dateWarning)example.flag=status.dateWarning
 }
 return data
}
export function withEstimateMount(js){
 js=withMemberMap(js)
 // Works with the sealed member app as well as the editable member source.
 const start='summary=\'<nav class="workActions" aria-label="Project actions">'
 const pos=js.indexOf(start)
 if(pos<0||js.includes('data-estimate-id='))return js
 const end=js.indexOf("</nav>'+summary",pos)
 if(end<pos||end>pos+600||!js.slice(pos,end).includes("href=\"/find-work?project='+j.id+"))return js
 return js.slice(0,end)+"</nav><section data-estimate-id=\"'+j.id+'\"></section>"+js.slice(end+6)
}
export function withEstimateAssets(html){
 html=withMapCamera(html)
 return html.includes('/estimate-embed.js')?html:html.replace('</head>','<link rel="stylesheet" href="/estimate-panel.css?v=2"><script type="module" src="/estimate-embed.js"></script></head>')
}
