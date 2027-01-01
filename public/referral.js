// Keep only an approved source category for up to two hours in this tab.
// No tracking requests, cross-site IDs, full URLs or campaign text.
;(()=>{
 const key='terrivant.entry.v1'
 const categories=['linkedin','group','partner','sample','search','other']
 const read=()=>{
  try{
   const entry=JSON.parse(sessionStorage.getItem(key))
   if(entry&&categories.includes(entry.source)&&entry.at<=Date.now()&&Date.now()-entry.at<7200000)return entry.source
   if(entry)sessionStorage.removeItem(key)
  }catch{}
  return ''
 }
 const clear=()=>{try{sessionStorage.removeItem(key)}catch{}}
 const source=new URL(location.href).searchParams.get('utm_source')?.toLowerCase()
 if(!read()&&categories.includes(source)){
  try{sessionStorage.setItem(key,JSON.stringify({source,at:Date.now()}))}catch{}
 }
 const field=document.getElementById('acquisition-source')
 if(field)field.value=read()||(categories.includes(source)?source:'')
 window.clearTerrivantEntry=clear
})()
