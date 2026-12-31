// Preserve the distinction between explicit, source-linked scope and likely
// building trades. Nothing in this module creates a deadline, bid or firm role.
export const specialties = {
 'Interior & exterior finishes': /\binterior (?:and|&) exterior finishes\b/i,
 'Striping': /\b(?:(?:re[- ]?)?striping|stripers?|(?:pavement|roadway|traffic|lane|crosswalk|parking lot)[- ](?:markings?|stripes?)|thermoplastic (?:lane )?lines?)\b/i,
 'Structured cabling': /\b(?:structured cabling|data cabling|fiber optic cabling|low[- ]voltage cabling)\b/i,
 'Roofing': /\b(?:roofing|re[- ]?roof(?:ing)?|roof (?:replacement|repair|restoration|membrane))\b/i,
 'Painting': /\b(?:painting|repaint(?:ing)?|paint (?:work|application|removal))\b/i,
 'Electrical': /\b(?:electrical (?:systems?|work|upgrades?|improvements?|distribution|service|panels?|installation|wiring|equipment|building)|switchgear|power distribution|lighting (?:installation|replacements?|retrofits?|upgrades?|fixtures?)|EV charging stations?|street lighting|electrical rewiring)\b/i,
 'Low voltage & controls': /\b(?:instrumentation (?:and|&) controls?|low[- ]voltage (?:systems?|cabling|wiring)|building automation|SCADA integration|access control systems?|fire alarm systems?)\b/i,
 'Traffic control': /\b(?:temporary traffic control|traffic control (?:systems?|plans?|devices?)|flagging services)\b/i,
 'Paving': /\b(?:asphalt (?:concrete )?paving|asphalt overlay|pavement (?:reconstruction|resurfacing)|cold planing)\b/i,
 'Demolition': /\b(?:site|selective|building|interior|structural) demolition\b/i,
 'Steel': /\bstructural steel\b/i,
 'Landscaping': /\b(?:landscaping|landscape planting|irrigation systems?)\b/i,
 'HVAC': /\b(?:HVAC|chillers?|air handling units?|ventilation systems?)\b/i,
 'Plumbing': /\b(?:plumbing|domestic water piping|water heaters?)\b/i,
 'Fire protection': /\b(?:fire sprinklers?|fire suppression)\b/i,
 'Tile': /\b(?:(?:ceramic|porcelain|stone|plaza|fountain|floor|wall|restroom) tiles?|tiles? (?:and stone|flooring|installation|replacement|work)|tiling)\b/i,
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
export function stripingMatch(scope){
 const positive=scope.replace(/\b(?:no|excluding|excludes|without)\s+(?:(?:roadway|pavement|traffic|lane|thermoplastic|parking lot)\s+)?(?:(?:re[- ]?)?striping|stripers?|markings?|stripes?)\b/gi,'')
 return positive.match(specialties.Striping)
}
export function specialtyEvidence(p,info={}){
 const trades=new Set(info.trades||[]),suggested=new Set(info.suggested||[]),clues=[...(info.clues||[])]
 const source=typeof p.source==='string'&&/^https:\/\//.test(p.source)?p.source:''
 const review=p.audit?.day||info.review?.day
 const warning=p.audit?.flag||info.review?.blocked
 const scope=[p.name,p.scope].filter(Boolean).join('. ')
 // Only source-reviewed records qualify for new explicit scope tags.
 if(source&&review&&!warning){
  for(const [trade,pattern] of Object.entries(specialties)){
   // Avoid assigning a trade from an exclusion, a negative clause or a scope by others.
   const hit=scope.split(/[.;\n]/).map(part=>{
    const match=trade==='Striping'?stripingMatch(part):part.match(pattern)
    if(!match)return
    const before=part.slice(0,match.index),after=part.slice(match.index+match[0].length)
    if(/\b(?:no|without|except|exclude[sd]?|excluding|not including)\b[^,:]{0,48}$/i.test(before)||
       /^\s*(?:is |are |work )?(?:excluded|not included|by others|not required)\b/i.test(after))return
    return match
   }).find(Boolean)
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
 return {trades:[...trades],suggested:[...suggested],clues}
}
