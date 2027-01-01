// Preserve the distinction between explicit, source-linked scope and likely
// building trades. Nothing in this module creates a deadline, bid or firm role.
export const specialties = {
 'Interior & exterior finishes': /\binterior (?:and|&) exterior finishes\b/i,
 'Striping': /\b(?:(?:re[- ]?)?striping|stripers?|(?:pavement|roadway|traffic|lane|crosswalk|parking lot)[- ](?:markings?|stripes?)|thermoplastic (?:lane )?lines?)\b/i,
 'Structured cabling': /\b(?:structured cabling|data cabling|fiber optic cabling|low[- ]voltage cabling)\b/i,
 'Roofing': /\b(?:roofing|re[- ]?roof(?:ing)?|roof (?:replacement|repair|restoration|membrane))\b/i,
 'Painting': /\b(?:painting|repaint(?:ing)?|paint (?:work|application|removal))\b/i,
 'Electrical': /\b(?:electrical (?:systems?|work|upgrades?|improvements?|distribution|service|panels?|installation|wiring|equipment|building|rewiring|conduits?|feeders?|switchboards?)|switchgear|(?:main|distribution) switchboards?|power distribution|branch[- ]circuit wiring|lighting (?:installation|replacements?|retrofits?|upgrades?|fixtures?)|EV charging stations?|street lighting|(?:standby|emergency) generators?)\b/i,
 'Low voltage & controls': /\b(?:instrumentation (?:and|&) controls?|low[- ]voltage (?:systems?|cabling|wiring)|building automation|SCADA integration|access control systems?|fire alarm (?:systems?|devices?))\b/i,
 'Traffic control': /\b(?:temporary traffic control|traffic control (?:systems?|plans?|devices?)|flagging services)\b/i,
 'Paving': /\b(?:asphalt (?:concrete )?paving|asphalt overlay|pavement (?:reconstruction|resurfacing)|cold planing)\b/i,
 'Demolition': /\b(?:site|selective|building|interior|structural) demolition\b/i,
 'Steel': /\bstructural steel\b/i,
 'Landscaping': /\b(?:landscaping|landscape planting|irrigation systems?)\b/i,
 'HVAC': /\b(?:HVAC|chillers?|air handling units?|ventilation systems?)\b/i,
 'Plumbing': /\b(?:plumbing|domestic water piping|water heaters?)\b/i,
 'Fire protection': /\b(?:fire sprinklers?|fire suppression)\b/i,
 'Tile': /\b(?:(?:ceramic|porcelain|stone|plaza|fountain|floor|wall|restroom) tiles?|(?<!ceiling |roof |acoustic |acoustical |carpet |vinyl )tiles? (?:and stone|flooring|installation|replacement|work)|tiling)\b/i,
 'Flooring': /\b(?:flooring|floor coverings?|carpet(?:ing)?|resilient floors?|vinyl floors?|floor refinishing)\b/i,
 'Drywall': /\b(?:drywall|gypsum (?:board|wallboard)|sheetrock)\b/i,
 'Acoustical ceilings': /\b(?:acoustic(?:al)? ceilings?|suspended ceilings?|ceiling tiles?|ceiling grid|lay-in ceilings?)\b/i,
 'Millwork & finish carpentry': /\b(?:millwork|casework|cabinetry|finish carpentry|architectural woodwork)\b/i,
 'Doors & hardware': /\b(?:door hardware|doors? and (?:frames|hardware)|hollow metal doors?|fire[- ]rated doors?|door replacement|replace (?:the |existing )?doors?)\b/i,
 'Glazing': /\b(?:glazing|storefront glass|glass curtain walls?|window replacement|replace (?:the |existing )?windows?)\b/i,
 'Masonry': /\b(?:masonry|brickwork|concrete masonry|CMU walls?)\b/i,
 'Waterproofing': /\b(?:waterproofing|waterproof membranes?)\b/i,
 'Sheet metal': /\b(?:sheet metal|metal flashing)\b/i,
 'Insulation': /\b(?:insulation|insulating)\b/i
}
const buildingTypes=new Set(['Multifamily','Housing','Mixed-use','Retail','Education','Healthcare','Hospitality','Office','Commercial'])
const interior=/\b(?:interior (?:renovation|remodel|finish|build[- ]out|improvement)|tenant improvement|restroom (?:renovation|remodel|improvement)|building renovation)\b/i
const occupied=new Set(['Multifamily','Mixed-use','Healthcare','Hospitality'])
const workplace=new Set(['Education','Office','Retail','Healthcare','Commercial'])
const fitOut=/\b(?:tenant|interior|restroom|bathroom|kitchen|classroom|dwelling|apartment|residential units?|housing units?)\b/i
const likely=['Flooring','Drywall','Doors & hardware','Insulation']
// A separate source-specific attachment, only for an exactly matched city board record.
export function publishedPlanEvidence(p){
 const url='https://berkeleyca.gov/your-government/our-work/capital-projects/k-dock-restroom-renovation'
 if(p.city!=='Berkeley'||p.name!=='K Dock Restroom Renovation'||p.source!==url)return []
 const plan='https://berkeleyca.gov/sites/default/files/documents/Specification%2025-11743-C%20Plans.pdf'
 return [
  {trade:'Tile',term:'Porcelain floor finish shown in permit drawings (May 2025)',source:plan+'#page=7'},
  {trade:'Flooring',term:'Tile floor finish in permit drawings (May 2025)',source:plan+'#page=7'},
  {trade:'Drywall',term:'Gypsum wallboard in room finish schedule (May 2025)',source:plan+'#page=14'}
 ]
}
// Titles and automated trade labels are weaker evidence than an explicit
// exclusion in the scope. Keep clauses separate so one excluded trade
// cannot suppress a different, affirmative package in the same notice.
const negativeBefore=/\b(?:no\b(?!\s*(?:\.|\d|later\b|less\b|more\b))|without\b|except\b|exclude[sd]?\b|excluding\b|not (?:including|included|in scope)\b|by others:|exclusions?:|do not (?:include|price|bid)\b)[^,;]{0,54}$/i
const negativeAfter=/^\s*(?:[-–—:(]\s*)?(?:(?:work|scope|installation|replacement|relocation|repairs?|upgrades?|package|panels?|systems?|fixtures?|equipment|services?|to be|is|are|shall be|will be|provided|performed|installed|supplied|furnished)\s+){0,4}(?:excluded|not (?:included|required|needed|in (?:the )?(?:scope|contract))|by (?:others|(?:the )?owner)|under (?:a )?separate contract|to remain|existing to remain|in place|NIC)\b/i
const designOnly=/\b(?:(?:design|assessment|inspection|engineering|study)[- ]only|(?:design|engineering|architectural|consulting|survey) services only|no construction(?: work)? (?:is )?(?:included|required))\b/i
const professional=/\b(?:(?:design|engineering|architectural|consulting|survey) services|(?:lighting|electrical|HVAC|plumbing) (?:design(?![- /]build)|study|assessment|audit|survey|engineering))\b/i
const contractWork=/\b(?:install|supply|provide|construct|replace|furnish|perform|relocate|remove|add|include|new|repair)\b/i
export const studyOnly=text=>designOnly.test(text)||professional.test(text)&&!/\b(?:install(?:ation)?|design[- /]build)\b/i.test(text)
const individualTerms=new Map(Object.keys(specialties).map(trade=>[trade,
 new RegExp('\\b'+trade.match(/[a-z0-9]+/gi).join('[^a-z0-9]+')+'\\b','i')]))

// undefined means no mention, null an explicit exclusion, and a match
// retains the original text that should be linked to the reviewed source.
export function matchScope(text,pattern){
 if(typeof text!=='string'||!pattern.test(text))return
 let omitted
 for(const part of text.split(/[.!?;\n]|\b(?:but|however)\b/i)){
  if(!pattern.test(part))continue
  for(const hit of part.matchAll(new RegExp(pattern.source,'gi'))){
   const before=part.slice(0,hit.index),after=part.slice(hit.index+hit[0].length)
   const list=before.slice(-100).split(',').at(-1)
   const excludedList=before.includes(',')&&!contractWork.test(list)&&
     /\b(?:exclusions?:|exclude[sd]?\b|excluding\b|without\b|no\b(?!\s+(?:later|less|more|\d)))\s*[^:]{0,90}$/i.test(before)&&
     !/^\s+(?:(?:is|are)\s+)?(?:included|required|requested)\b/i.test(after)
   const grouped=after.match(/^\s*(?:,|and\b|&|\/)(.{1,55}?)\b(?:by others|are excluded|not included|not in scope)\b/i)
   if(negativeBefore.test(before)||negativeAfter.test(after)||excludedList||
      grouped&&!contractWork.test(list)&&!contractWork.test(grouped[1])||studyOnly(part)){
    omitted=null
    continue
   }
   return hit
  }
 }
 return omitted
}

export function stripingMatch(scope){
 return matchScope(scope,specialties.Striping)
}
// A bare category in a list of exclusions does not imply an affirmative
// installation. It can still invalidate an inferred match for that category.
export function excludedTrade(text,trade){
 if(!text||!trade||trade==='Professional services')return false
 if(studyOnly(text))return true
 return individualTerms.has(trade)&&matchScope(text,individualTerms.get(trade))===null
}
export function specialtyEvidence(p,info={}){
 const trades=new Set(info.trades||[]),suggested=new Set(info.suggested||[]),clues=[...(info.clues||[])]
 const source=typeof p.source==='string'&&/^https:\/\//.test(p.source)?p.source:''
 const review=p.audit?.day||info.review?.day
 const warning=p.audit?.flag||info.review?.blocked
 const scope=[p.name,p.scope].filter(Boolean).join('. ')
 const excluded=new Set()
 const study=studyOnly(scope)
 // Only source-reviewed records qualify for new explicit scope tags.
 if(source&&review&&!warning&&!study){
  for(const [trade,pattern] of Object.entries(specialties)){
   const body=matchScope(p.scope,pattern)
   const hit=body===undefined?matchScope(p.name,pattern):body
   if(hit===null||hit&&!body&&excludedTrade(p.scope,trade)){
    excluded.add(trade)
    continue
   }
   if(!hit)continue
   trades.add(trade)
   if(!clues.some(c=>c.trade===trade))clues.push({trade,term:hit[0],source})
  }
 }
 // Suggestions are strictly type-based prospecting, not procurement evidence.
 if(buildingTypes.has(p.type)||((p.type==='Civic'||p.type==='Construction')&&interior.test(scope))){
  if(occupied.has(p.type)||workplace.has(p.type)||fitOut.test(scope)){
   for(const trade of likely)suggested.add(trade)
  }
  if(occupied.has(p.type)||fitOut.test(scope))for(const trade of ['Tile','Millwork & finish carpentry'])suggested.add(trade)
  if(workplace.has(p.type))suggested.add('Acoustical ceilings')
  if(/\b(?:new building|new construction|new residential|storefront|windows?|facade|façade)\b/i.test(scope))suggested.add('Glazing')
 }
 for(const c of publishedPlanEvidence(p)){trades.add(c.trade);if(!clues.some(x=>x.trade===c.trade))clues.push(c)}
 for(const trade of trades)suggested.delete(trade)
 for(const trade of suggested)if(excluded.has(trade)||excludedTrade(scope,trade))suggested.delete(trade)
 return {trades:[...trades],suggested:[...suggested],clues}
}
