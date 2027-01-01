// Approved public construction indexes. A calendar day without a verified
// time never qualifies a listing for a subcontractor's pricing calendar.
import {findCity} from '../public/markets.js'
export const countyMarkets={
 'San Francisco':'peninsula','San Mateo':'peninsula','Santa Clara':'south',
 Sonoma:'north',Napa:'north',Marin:'north',Solano:'delta',
 Sacramento:'capital',Placer:'capital',Yolo:'capital','San Joaquin':'valley'
}
export const countyFeeds=parse=>Object.keys(countyMarkets).map(county=>[
 'reg'+county.toLowerCase().replaceAll(' ',''),county+' County · plan service',
 'https://login.onlineplanservice.com/ca/projects/bycounty/'+county.toLowerCase().replaceAll(' ','-'),'Online Plan Service',county,parse
])
// The same package already has a dedicated invitation, owner or bid room.
// Keep conflicting schedules in their dedicated review flow.
const direct=/Moffitt.Long Hospital Room L123|Novato Self Storage|Sutton ES and Rancho|Mill Valley Middle School|Marin County Office of Education HVAC|Sutter SCP New Admin|Vernon Street Fountain|Liberty Ranch High School.*Concession|Hall of Justice Chiller|Construct Modular Imaging Center|CHCF Potable Water|Fine Road and Milton Road|East Lathrop Water|Van Buskirk Park|Carlmont High School Highland|New Classroom Building at Woodside|Terminal 3 West Modernization.*TP (114|233)|McDowell School Dual Language|Napa High School and Vintage High School Weight|Coyote Percolation|Burlingame.*Digester|Wastewater Treatment Facility Digester|Moffett.*Simulator|Kenwood Fire Station|Delta Sierra.*Heritage|Dry Creek Elementary|Fairbanks Elementary|Sewer Maintenance Hole Rehab|Electric Vehicle Infrastructure.*Electrify|Texas St.*Fire Hydrant|Nelson Hill Transmission|Cordelia Residential|Citywide Bicycle and Pedestrian Safety Improvement Project No. 2501|Welded Steel Pipe|Monterey Road.*(?:Pedestrian|Traffic)|(?:California Tower|Hospital Bed Replacement Tower).*SR.?05|CIP T-6,? Citywide Bicycle|Water \+ Plants Improvements Design|Brannan Island|Two Quad Restroom|Dual Restroom|Parkway.*Electric Vehicle|Prospect Hill Park Shade|Waterman Parking Lot|Analy Stadium|Bridge Portable Classroom/i
const unrelated=/CUPCCAA|pre.?qualif|bidders? list|professional services|inspection, preventative maintenance|services? for|software|subscription|workforce scheduling|wifi|E-Rate|eligible product|janitorial|consulting|custodial|investigation|inspection services|annual services|televising|pest control|records management|on.call|feasibility|surveying|planning services|leasing|architectural services|mitigation credits|\b(?:RFP|RFQ|RFI|SOQ)\b|construction management services|purchase of|furnish only|as.needed|support services|request for (?:proposal|qualification)|plan room test|consultant|design services/i
export function regionalListing(title,city,county,category){
 const market=countyMarkets[county]
 if(city==='Milpitas'&&/^Street Resurfacing Project - 2027/i.test(title))return
 if(!market||!title||direct.test(title)||unrelated.test(title)||!city||/^(?:various|multiple|statewide|city|TBD|N\/A)$/i.test(city))return
 const tradeOnly=/sub[- ]bids|trade bids only|bid package (?:no\.|#)/i.test(title)
 if(!tradeOnly&&!/^(?:Building|School|Public Works|Site Work|Schools \/ Institutions|Hospital|Additions|Asphalt|State-Federal|Commercial|Underground|Electrical|Park|Utility)/i.test(category))return
 if(!tradeOnly&&!/improvement|upgrad|install|replacement|moderniz|reroof|roofing|pavement|resurfac|widening|retrofit|addition|rehab|restoration|renovation|asphalt|concrete|ramp|utility|restroom|sewer|pipeline|water main|drainage|repair|traffic signal|charging|station|fence|playground|classroom|construction|reconstruct|building|pedestrian|remove and replace|HVAC|demolition|abatement|earthwork|lighting|landscap|rebuild|concession|new field|controls|waterproofing|remodel|recoat/i.test(title))return
 return {market:findCity(city)?.region||market,tradeOnly}
}
export const roomList=[
 ['davis','Davis'],['fairfield','Fairfield']
]
export const otherRooms=[
 ['2395','Antioch','City of Antioch','curb-gutter-sidewalk-repair-treestump-removal-curb-ramps-at-misc-locations-pw-507-21'],
 ['2390','Sonoma','City of Sonoma','cip-t-6-citywide-bicycle-and-pedestrian-safety-improvement-project-no-2501'],
 ['2387','Marin County','Marin Water','cn-2084-2027-welded-steel-pipe']
]
export function areaFeeds(plan,notice,holders){
 return [
  ...roomList.map(([id,city])=>[id,city+' · city plan room','https://www.'+id+'planroom.com/projects/public','City of '+city,city,plan]),
  ...otherRooms.flatMap(([num,city,owner,slug])=>['details','plan-holders'].map((part,i)=>[
   (i?'ph':'bd')+num,owner+' · '+part+' '+num,'https://www.bpxplanroom.com/projects/'+num+'/'+part+'/'+slug,
   owner,city,i?holders:notice]))
 ]
}
