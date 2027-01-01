// Estimating questions, never evidence of an open package or an included cost.
// Keep the catalog's sourced / suggested distinction. Project text is not
// searched for extra trades and no clue quantities or contact data are copied.
const checks={
 'Athletic equipment':[
  'How many units of each size, finish and mounting type are in this package?',
  'Who supplies the anchors, blocking, power, controls and structural calculations?',
  'What access, testing, owner training and closeout documentation are required?'],
 'Site furnishings':[
  'Count each model by location and check the specified finish and approved alternates.',
  'Confirm base plates, anchors, pads and who handles site restoration.',
  'Allow for freight, secure storage and access after the paving work.'],
 Fireproofing:[
  'Which structural members, hourly ratings and tested assemblies are scheduled?',
  'Confirm thickness, masking, access, field testing and inspection requirements.',
  'Who patches penetrations and damage after the other trades finish?'],
 Scaffolding:[
  'Measure elevations, working heights, usable widths and loading bays by phase.',
  'Who provides tie-ins, engineering, protection and inspections?',
  'Confirm the rental term, relocation costs and daily extension rates.'],

 'Acoustical ceilings':[
  'Which rooms need new grid, tile replacement or patching only?',
  'How many border cuts, access panels and spare tiles should the takeoff cover?',
  'Who handles grid changes around lights, sprinklers and diffusers?'],
 Civil:[
  'Where do grading, drainage and surface restoration limits begin and end?',
  'Which quantities belong to separate pay items and which are incidental?',
  'Who covers survey layout, utility adjustments and final restoration?'],
 Concrete:[
  'Which areas, lengths and volumes should be measured separately by placement?',
  'Who supplies forms, reinforcement, embeds and joints?',
  'How many separate pours, pump setups and finish types affect labor?'],
 Demolition:[
  'What must be removed, salvaged or left in place in each area?',
  'How many loads and disposal fees belong in the price by material?',
  'Who handles disconnects, special material surveys and patching afterward?'],
 'Doors & hardware':[
  'Do opening counts match the latest door and hardware schedules?',
  'Which sets include frames, closers, keying or specialty finishes?',
  'Who supplies electric hardware and who connects the access controls?'],
 Drywall:[
  'How much board is needed by wall type, side, layer and height?',
  'Which rooms call for special board or a higher finish level?',
  'Who covers framing, backing, access panels and patching after other trades?'],
 Electrical:[
  'Do panel schedules, circuit counts and equipment loads agree across the drawings?',
  'Who supplies fixtures, raceways, feeders and final equipment connections?',
  'Which shutdowns, testing costs and equipment lead times affect the price?'],
 Elevators:[
  'How many cars, stops and openings are in each equipment schedule?',
  'Who provides shaft work, pit work, power and communications?',
  'What testing, return visits and initial service are included by the vendor?'],
 Excavation:[
  'What are the cut and fill volumes by soil type and depth?',
  'How much material can stay on site and what needs hauling or import?',
  'Who prices excavation support, water removal and compaction testing?'],
 Fencing:[
  'How much fence is needed by height, material and run?',
  'Which gates, operators, hardware and post foundations need separate costs?',
  'Who covers demolition, power to gates and surface repairs?'],
 'Final cleaning':[
  'Which rooms, glass surfaces and exterior areas are included?',
  'How many cleaning passes are needed before each handover?',
  'Who provides access equipment, waste containers and return visits?'],
 'Fire protection':[
  'Which zones need new equipment, relocation or removal?',
  'Do the takeoff and equipment schedule agree on heads, valves and mains?',
  'Who covers design, alarm interfaces, testing and closeout documents?'],
 Flooring:[
  'What is the net area by finish type, room and installation pattern?',
  'How much waste, base, trim and transition material is needed?',
  'Who covers removal, substrate repairs, moisture testing and furniture moves?'],
 Framing:[
  'How much framing is needed by member size, spacing and wall height?',
  'Which openings, headers, backing and connectors need separate counts?',
  'Who provides shop drawings, field layout and lifting equipment?'],
 'General construction':[
  'Which packages are self-performed, subcontracted or supplied by the owner?',
  'Do the trade proposals leave any gaps or duplicate work?',
  'Which temporary facilities, mobilizations and closeout costs are shared?'],
 Glazing:[
  'Do counts and sizes match the opening schedule by frame and glass type?',
  'Which openings include hardware, flashing and perimeter seals?',
  'Who covers field measurements, lifting, testing and adjacent finish repairs?'],
 'Hauling & trucking':[
  'Which materials are priced by ton, load or truck hour?',
  'How do haul distances, loading time and return trips affect each route?',
  'Who covers standby time, weighing, disposal fees and delivery records?'],
 HVAC:[
  'Which units, zones and duct or pipe runs appear on the equipment schedules?',
  'Who supplies controls, power connections, insulation and equipment supports?',
  'How are startup, balancing, commissioning and return visits priced?'],
 Insulation:[
  'What area or length is needed by assembly, material and thickness?',
  'Which transitions, fittings and penetrations need separate allowances?',
  'Who provides facing, jackets, vapor barriers and repairs after other trades?'],
 'Interior & exterior finishes':[
  'Which walls, floors, ceilings and exterior surfaces appear in this package?',
  'Do finish schedules and elevations agree on materials and quantities?',
  'Who handles surface preparation, transitions, samples and touch-ups?'],
 Landscaping:[
  'Do plant counts, planted areas and irrigation zones match the schedules?',
  'What soil amendments, mulch and delivery allowances are needed?',
  'Who handles water connections, establishment care and plant replacement?'],
 'Low voltage & controls':[
  'Do point lists and device counts agree with the control diagrams?',
  'Who provides power, pathways, wiring and interfaces to existing systems?',
  'Which software licenses, programming hours and functional tests are included?'],
 Masonry:[
  'How much wall area remains by block or brick type after deducting openings?',
  'Which lintels, reinforcement, grout and special finishes need separate costs?',
  'Who provides access equipment, flashing, anchors and cleaning?'],
 'Millwork & finish carpentry':[
  'Do cabinet counts and trim lengths match the latest elevations?',
  'Which finishes, hardware, countertops and cutouts are in the package?',
  'Who covers field measurements, backing, delivery and final adjustments?'],
 Painting:[
  'What area or length is being coated by substrate and finish system?',
  'Which surfaces need extra preparation, primer or additional coats?',
  'Who covers masking, access equipment and touch-ups after installation?'],
 Paving:[
  'What area, thickness and mix apply to each paving or patching limit?',
  'Which milling, base repair and hauling costs have separate pay items?',
  'Who covers traffic control, utility adjustments and replacement markings?'],
 Plumbing:[
  'Do fixture counts and pipe lengths match the schedules by system and size?',
  'Who provides trenching, sleeves, insulation and equipment connections?',
  'Which tie-ins, shutdowns, testing and restoration need separate allowances?'],
 'Professional services':[
  'Which deliverables, milestones and review rounds are included?',
  'How many hours are needed by discipline, including field visits?',
  'Which subconsultant fees and reimbursable expenses are separate?'],
 Roofing:[
  'What area is being replaced by roof system, slope and insulation thickness?',
  'Which edges, curbs, drains and penetrations need separate flashing counts?',
  'Who covers tear-off, deck repairs, temporary protection and warranty fees?'],
 'Roofing & waterproofing':[
  'Which surfaces belong to the roof work and which need a separate membrane?',
  'Who carries flashings, penetrations and transitions between systems?',
  'What testing, protection and warranty fees apply to each assembly?'],
 Security:[
  'How many doors, cameras, readers and control panels are in each zone?',
  'Who provides door hardware, power, network ports and cable pathways?',
  'Which software, commissioning, training and service fees are included?'],
 'Sheet metal':[
  'What lengths and developed widths apply by profile, gauge and finish?',
  'How many corners, joints, terminations and custom pieces are needed?',
  'Who provides backing, sealants and connections to adjacent membranes?'],
 Signage:[
  'Do sign counts, sizes and locations match the latest message schedule?',
  'Which materials, mounts, finishes and illumination options are specified?',
  'Who covers artwork approvals, power, installation access and patching?'],
 Steel:[
  'Do member lengths, weights and grades match the structural schedule?',
  'Which connections, plates, anchors and coatings need separate allowances?',
  'Who covers detailing, freight, erection equipment and inspection support?'],
 Striping:[
  'What stripe lengths, widths, symbols and colors apply by material?',
  'Which temporary markings, removals and final markings are separate items?',
  'Who pays for layout, traffic control and extra visits between paving phases?'],
 'Structured cabling':[
  'How many drops and cable runs are needed by media type and destination?',
  'Which racks, patch panels, pathways and terminations are in this package?',
  'Who covers labeling, certification tests and final cable records?'],
 'Thermal storage':[
  'What storage capacity and operating temperatures are in the current design?',
  'Which tanks, pumps, piping and controls are included in the vendor price?',
  'Who covers foundations, lifting, system integration and performance testing?'],
 Tile:[
  'How much floor, wall and base tile is needed by pattern and finish?',
  'What waste, trims, transitions and specialty cuts belong in the takeoff?',
  'Who covers substrate preparation, waterproofing and movement joints?'],
 'Traffic control':[
  'Which locations, shifts and closure stages need separate crew allowances?',
  'How long are signs, barriers, flaggers and temporary markings needed?',
  'Who prices plan preparation, approvals, setup changes and removal?'],
 'Water & utilities':[
  'What pipe lengths, sizes, depths and fittings are shown by system?',
  'Who covers trenching, temporary service, tie-ins and surface restoration?',
  'Which testing, startup and record drawing costs are in the package?'],
 Waterproofing:[
  'How much area is covered by each membrane and application method?',
  'What lengths of joints, edges, penetrations and transitions need detailing?',
  'Who covers substrate repairs, protection layers and testing?']
}

// When there is no documented trade, use the project type to ask about the
// estimate structure rather than guessing a specific subcontract.
const byType={
 Civic:['Which buildings and public areas have separate bid items?','What access or service interruptions could affect working hours?'],
 Commercial:['Where does the building owner’s work end and tenant work begin?','Which shared systems or common areas need a separate allowance?'],
 Education:['Which buildings, rooms and site areas need separate totals?','What school calendar or occupied campus limits affect crew access?'],
 Healthcare:['Which departments and service areas are in each phase?','What facility access, shutdown or temporary service costs need review?'],
 Hospitality:['How many rooms of each type are included, apart from public areas?','What turnover sequence and guest access limits affect labor?'],
 Housing:['Which unit types, buildings and site improvements need separate totals?','How many repeated layouts can use the same takeoff?'],
 Industrial:['Which process equipment and building services are priced separately?','What production windows and tie-ins affect the installation schedule?'],
 Infrastructure:['Which locations, pay items and units of measure control the takeoff?','Who covers temporary access, utility coordination and surface restoration?'],
 'Mixed-use':['How is work split between residential, retail and shared spaces?','Which shared services cross package boundaries and risk duplicate pricing?'],
 Multifamily:['Do unit counts match the current plan types and finish levels?','Which common areas, amenities and circulation spaces need separate totals?'],
 Office:['Which floors, suites and shared spaces are included in the build-out?','Who covers tenant moves, access hours and connections to base building systems?'],
 Parks:['Which paths, facilities and landscape areas belong in each phase?','What public access restrictions affect staging and restoration?'],
 Retail:['Which fixtures and finishes come from the retailer or landlord?','What delivery, store access and turnover windows affect labor?']
}

// Match only the existing source clues of the selected trade. No free-form
// text is interpolated into the checklist.
const specifics={
 Civil:[[/\bculverts?\b/i,'Which culverts are replacements and which need separate boring or headwall costs?']],
 Concrete:[[/\b(curb|sidewalk|ramps?)\b/i,'How are ramp concrete, sidewalk and curb quantities split across pay items?']],
 Electrical:[
  [/\b(switchgear|panels?)\b/i,'Do gear ratings, feeder sizes and delivery dates match the latest equipment schedule?'],
  [/\blighting\b/i,'Do fixture counts by type include controls, mounting and connections?']],
 HVAC:[[/\bchillers?\b/i,'Which chiller accessories, piping changes and controls are in the equipment quote?']],
 Painting:[[/\bcurb\b/i,'How many linear feet of curb need preparation and paint by color?']],
 Paving:[[/\bconform paving\b/i,'Which tie-in areas need conform paving and how is the thickness measured?']],
 Plumbing:[[/\bwater heaters?\b/i,'Which heaters, accessories and connections are in the equipment schedule?']],
 Roofing:[[/\b(?:replacement|re-?roof(?:ing)?)\b/i,'What roof areas need tear-off and replacement by system and layer count?']],
 'Traffic control':[[/\bstriping\b/i,'Is traffic control during striping part of this package or a separate item?']]
}
const list=x=>Array.isArray(x)?x:[]
const known=t=>typeof t==='string'&&Object.hasOwn(checks,t)
const historical=['closed','award','cancelled','rejected','results']

const past=c=>c.historic||/^Closed work package\b/i.test(c.term)

function guidance(r,priorOnly){
 const boards=list(r.boards)
 if(priorOnly||historical.includes(r.status))return 'Historical scope only. Check for a new bid round.'
 if(r.status==='stale'||r.dateWarning||r.warning||boards.some(b=>b?.disputed||b?.detail?.failed)||
    boards.length&&boards.every(b=>b?.stale))return 'Recheck the source before pricing.'
 if(r.terminal)return 'Check whether a new package is available.'
 if(r.early||['early','forecast'].includes(r.status))return 'For preliminary budgeting only.'
 if(['restricted','qualification'].includes(r.status))return 'Confirm bid eligibility first.'
 return 'Check the latest plans and addenda.'
}

// Prefer itemized source evidence over a passing mention. Where evidence is
// equally strong, preserve the catalog order, without mutating the source row.
function bestTrade(listed,clues){
 const score=t=>{
  const matches=clues.filter(c=>c.trade===t)
  if(!matches.length)return 0
  if(matches.every(past))return -1
  const reviewed=matches.filter(c=>!past(c)&&c.fieldReview)
  if(!reviewed.length)return 1
  return 2+reviewed.filter(c=>c.quantity>0).length
 }
 return listed.map(t=>({t,n:score(t)})).sort((a,b)=>b.n-a.n)[0]?.t
}

function sourceNote(matches){
 if(!matches.length)return 'Trade listed in the project record.'
 const refs=[...new Set(matches.filter(c=>c.fieldReview).map(c=>c.term.match(/^Item (\d{1,4}[A-Za-z]?)(?:,|$)/i)?.[1]).filter(Boolean))]
 if(!refs.length||refs.length>3)return 'Trade listed in the source.'
 return (refs.length===1?'Reviewed bid item ':'Reviewed bid items ')+new Intl.ListFormat('en-US').format(refs)+'.'
}

export function estimateScope(row,trade=''){
 const r=row||{}
 const listed=list(r.trades).filter(known)
 const possible=list(r.suggested).filter(known)
 const clues=list(r.clues).filter(c=>known(c?.trade)&&typeof c.term==='string'&&/^https:\/\/[^/\s]+/.test(c.source))
 const fallback=possible.length===1?possible[0]:''
 const selected=trade||bestTrade(listed,clues)||fallback
 if(!known(selected)){
  const sector=Object.hasOwn(byType,r.type)?byType[r.type]:[
   'Which locations and phases need a separate takeoff?',
   'What does the owner supply and what falls to each subcontractor?']
  return {trade:'Project scope',basis:'Project-wide checks. '+guidance(r),
   items:['Which drawings, specifications and alternates define the work?',...sector]}
 }
 const items=[...checks[selected]]
 const direct=listed.includes(selected)
 const matches=direct?clues.filter(c=>c.trade===selected):[]
 const priorOnly=matches.length>0&&matches.every(past)
 let basis=possible.includes(selected)?'Possible trade. Verify a package exists.':'No source match for this trade.'
 if(direct){
  const current=matches.filter(c=>!past(c))
  const detail=specifics[selected]?.find(([pattern])=>current.some(c=>pattern.test(c.term)))
  if(detail)items[0]=detail[1]
  basis=priorOnly?'Trade found in previous results.':sourceNote(current)
 }else{
  items[0]='Which current drawing or bid item, if any, assigns this work to your trade?'
 }
 return {trade:selected,items,basis:basis+' '+guidance(r,priorOnly)}
}
