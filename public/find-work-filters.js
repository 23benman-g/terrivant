// A preview can have fewer trades than the public catalog totals.
// Merge the published names, never any additional project data.
export function tradeOptions(data){
 return [...new Set([...data.trades,...Object.keys(data.regional||{})])].sort()
}

// Resolve incoming choices without saving over a user's account preferences.
// An explicit empty parameter means the user selected "All".
export function resolveScope(params,saved,data){
 const incoming=['home','trial','map','watch'].includes(params.get('from'))
 // After consuming "from", the pair still describes the complete selection.
 // Refreshing that URL must not quietly reapply a previous work stage.
 const scoped=incoming||params.has('trade')&&params.has('city')
 const missing=[]
 function choice(key,list){
  const value=params.get(key)??(incoming?'':saved[key])
  if(!value||list.includes(value))return value||''
  missing.push(key)
  return ''
 }
 const trade=choice('trade',data.trades)
 const city=choice('city',data.cities)
 const exact=!!trade&&(params.has('exact')?params.get('exact')==='1':!scoped&&saved.trade===trade&&!!saved.exact)
 const type=params.get('sector')??(scoped?'':saved.sector)
 const stage=params.get('mode')??(scoped?'':saved.mode)
 const sector=data.sectors.includes(type)?type:''
 const mode=['early','bids'].includes(stage)?stage:'all'
 return {filters:{trade,city,exact,sector,mode},missing}
}

export function accountPath({trade,city},entry=false){
 return '/account?'+new URLSearchParams({trade:trade||'',city:city||''})+(entry?'#entry':'')
}

// Keep an explicit reset in the URL so reloading a cleared preview cannot
// silently restore an older saved city or switch back to "Sourced only".
export function syncScope(params,{trade,city,exact,mode='all',sector=''}){
 if(trade||city||sector||mode!=='all'||params.has('trade')||params.has('city')||params.has('from')){
  params.set('trade',trade)
  params.set('city',city)
 }
 if(trade)params.set('exact',exact?'1':'0')
 else params.delete('exact')
 if(sector)params.set('sector',sector)
 else params.delete('sector')
 if(mode!=='all')params.set('mode',mode)
 else params.delete('mode')
}

// The public deadline count is regional. It is never the number of
// matches for a specific filter, or a promise about a trial selection.
export function previewMessage({trial,count,marketQuoteCount},filter,trade){
 const scope=trial?'your trial':'the free preview'
 const files=count+' project'+(count===1?'':'s')
 const detail=trial?'Your trial includes '+files+'.':'The free preview includes '+files+'.'
 if(filter==='tradesonly'){
  const total=Number.isInteger(marketQuoteCount)&&marketQuoteCount>=0?
   ' Across all trades and cities, Terrivant lists '+marketQuoteCount+' verified trade cutoff'+(marketQuoteCount===1?'':'s')+'.':''
  return {title:'No matching trade cutoffs in '+scope,body:detail+total+' Agency bid dates and contractor quote times are tracked separately.'}
 }
 return {
  title:'No matches in '+scope,
  body:detail+(trade?' Check the map for '+trade+' coverage in the East and North Bay.':' Try a different city or clear your filters.')
 }
}

// Use only open, checked dates from the visitor's own project list. An
// agency date illustrates the distinction and never counts as a trade result.
export function agencyBidExample(rows,scope,now){
 if(scope.mode==='early')return
 for(const r of rows){
  if(!r.match||scope.trade&&!r.direct||r.status!=='open'||r.dateWarning||r.quotes.length)continue
  const bid=r.bids.find(b=>b.status==='open'&&/^https:\/\//i.test(b.source)&&
   /T.*(?:Z|[+-]\d\d:\d\d)$/.test(b.due)&&Date.parse(b.due)>now)
  if(bid)return {id:r.id,name:r.name,due:bid.due}
 }
}
