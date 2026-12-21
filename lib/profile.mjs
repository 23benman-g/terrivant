// One private workspace per signed-in Site identity. The review service has no visitor ID.
const objectMap=o=>o!==null&&typeof o==='object'&&!Array.isArray(o);
const shortText=(s,max=80)=>typeof s==='string'&&s.length<=max&&!/[\x00-\x08\x0B\x0C\x0E-\x1F]/.test(s);
const projectNumber=id=>Number.isSafeInteger(id)&&id>=0&&id<1000000;
const recordMap=(data,check)=>objectMap(data)&&Object.entries(data).every(([id,v])=>/^(0|[1-9]\d{0,5})$/.test(id)&&check(v));
const dateOnly=d=>typeof d==='string'&&/^20\d\d-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
export function validProfile(p){
 if(!objectMap(p)||!['name','company','trade','role'].every(k=>shortText(p[k])&&p[k].trim())||
    typeof p.digest!=='boolean'||typeof p.updates!=='boolean'||!objectMap(p.eastBay))return false;
 if(Object.keys(p).some(k=>!['name','company','trade','role','digest','updates','eastBay','planInterest','compact','defaultView'].includes(k)))return false;
 if(p.planInterest!==undefined&&!['','monthly','annual'].includes(p.planInterest))return false;
 if(p.defaultView!==undefined&&!['All projects','For you','Team contacts'].includes(p.defaultView))return false;
 if(p.compact!==undefined&&typeof p.compact!=='boolean')return false;
 const f=p.eastBay;
 if(Object.keys(f).some(k=>!['saved','seen','pipe','notes','searches','due','pins','watchTrade','watchCity','watchPhase','hidden'].includes(k)))return false;
 if(!Array.isArray(f.saved)||!f.saved.every(projectNumber)||!Array.isArray(f.seen)||!f.seen.every(Number.isSafeInteger)||
    !Array.isArray(f.searches)||!f.searches.every(s=>objectMap(s)&&shortText(s.label)&&objectMap(s.query)&&
      Object.entries(s.query).every(([k,v])=>['search','region','type','quality','bid','stage','publisher','trade','period','access','progress','value','updated','layer'].includes(k)&&shortText(v,300))))return false;
 return recordMap(f.pipe,n=>Number.isInteger(n)&&n>=0&&n<=5)&&recordMap(f.notes,a=>Array.isArray(a)&&a.every(n=>objectMap(n)&&shortText(n.body,1200)&&shortText(n.date)))&&
  recordMap(f.due??{},dateOnly)&&recordMap(f.pins??{},v=>objectMap(v)&&v.custom===true&&Number.isFinite(v.lat)&&Math.abs(v.lat)<=90&&Number.isFinite(v.lon)&&Math.abs(v.lon)<=180&&shortText(v.note,180))&&
  ['watchTrade','watchCity','watchPhase'].every(k=>f[k]===undefined||shortText(f[k]))&&(f.hidden===undefined||Array.isArray(f.hidden)&&f.hidden.every(projectNumber))
}
