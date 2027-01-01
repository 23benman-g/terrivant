(()=>{
 const params=new URL(location.href).searchParams
 const region=params.get('market')
 const north=['north','south','delta','peninsula'].includes(region)
 const mode=document.getElementById('bay-switch')
 const trade=params.get('trade')
 for(const a of mode.querySelectorAll('a')){
  const url=new URL(a.href)
  if(trade){url.searchParams.set('trade',trade);if(params.has('exact'))url.searchParams.set('exact',params.get('exact'))}
  a.href=url
  if((url.searchParams.get('market')||'east')===(north?region:'east'))a.setAttribute('aria-current','page')
 }
 const el=document.createElement('script')
 if(north)el.type='module'
 el.src=north?'/north-map.js?v=bay2':'/preview.js?v=north1'
 el.onerror=()=>{document.getElementById('results').textContent='The project map could not load. Refresh the page or open Find Work above.'}
 document.head.append(el)
})()
