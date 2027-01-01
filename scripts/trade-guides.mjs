// Evergreen estimator notes. These are questions to check, never claims
// about a particular specification. Live examples come only from /api/preview.
export const guides=[
 {trade:'Traffic control',area:'Contra Costa County',slug:'traffic-control',title:'Traffic control bids',
  lead:'Moving a crew between meter sites can cost as much time as setting up a closure. Check each work window before quoting a single day rate.',
  lines:[
   ['Separate the setups','Break out plan preparation, agency review and each mobilization. Price moving the closure between sites separately from keeping it in place.'],
   ['Count shifts, not just days','Build a crew schedule around approved work windows. Check when flaggers, portable message boards and pedestrian detours are required.'],
   ['Price the return trip','Confirm who returns for temporary striping removal, pavement repairs and the final traffic switch.']],
  question:'If the utility crew loses a work window, who carries the extra setup and standby time?'},
 {trade:'Electrical',area:'Richmond & the East Bay',slug:'electrical',title:'Commercial electrical bids',
  lead:'An electric bleacher package can stop at the disconnect. Find out who owns the last connection before you carry it twice.',
  lines:[
   ['Trace the feeder','Follow the one-line from panel to equipment. Match breaker sizes, conduit runs and disconnects to the latest equipment schedule.'],
   ['Draw the handoff','Separate branch power from vendor controls. Mark who furnishes starters, makes final connections and witnesses startup.'],
   ['Count shutdowns','Check school calendars and outage restrictions. Carry temporary service and off-hours tie-ins only where required.']],
  question:'Where does the equipment vendor’s wiring stop, and who provides the final power connection and startup support?'},
 {trade:'Roofing',area:'Richmond & the East Bay',slug:'roofing',title:'Commercial roofing bids',
  lead:'Measure each roof level on its own. A skylight can put the curb, flashing and temporary dry-in in three different scopes.',
  lines:[
   ['Measure by roof level','Separate tear-off and new assemblies. Trace transitions, inside corners and edge metal by length, then count curbs and penetrations.'],
   ['Check the openings','Cross-check skylights on the plans against the roof details. Confirm who raises curbs and supplies counterflashing.'],
   ['Allow for phasing','Identify occupied areas under each work zone. Confirm daily dry-in, access, debris removal and the manufacturer’s inspection requirements.']],
  question:'Does the skylight package include curb flashing, or should we carry that work in the roofing price?'},
 {trade:'Concrete',area:'East & North Bay',slug:'concrete',title:'Commercial concrete bids',
  lead:'A replacement slab and a pavement patch may use the same mix. The saw cuts, edge work and joint details can change the price.',
  lines:[
   ['Draw the demolition line','Trace the saw-cut limits and check if removal extends beyond the new work. Split hauling and disposal from concrete placement.'],
   ['Separate the sections','Measure each slab or panel by thickness. Reconcile dowels, joint spacing and reinforcing with the detail references.'],
   ['Check the pour sequence','Flag restricted access, pump setup, short loads and cure protection. Check the allowed return-to-service time before carrying a mix.']],
  question:'Does the concrete package include removal to the next full panel and restoration beyond the indicated patch?'},
 {trade:'HVAC',area:'Richmond & the East Bay',slug:'hvac',title:'Commercial HVAC bids',
  lead:'Cooling a gym takes more than an equipment price. Trace the rigging route, roof work and controls all the way through startup.',
  lines:[
   ['Check the equipment schedule','Match unit tags, capacities and alternates. Ask vendors for lead times and note any substitution cutoffs.'],
   ['Walk the installation route','Verify crane access, roof curbs, structural supports and permitted lifting hours. Separate roof repairs from unit installation.'],
   ['Carry closeout','Assign controls integration, testing and balancing, commissioning support and operator training to a named scope.']],
  question:'Who owns the controls tie-in and who is responsible for balancing and demonstrating the new system?'},
 {trade:'Plumbing',area:'Richmond & the East Bay',slug:'plumbing',title:'Commercial plumbing bids',
  lead:'Count showers, drains and fixtures by room. Then check the work below the floor, where the costly scope gaps tend to hide.',
  lines:[
   ['Reconcile fixture counts','Compare floor plans and schedules room by room. Split new fixtures from relocations and owner-furnished items.'],
   ['Trace the below-slab work','Check waste inverts, vent routing and tie-in locations. Clarify saw-cutting, trench backfill and floor patching with the concrete trade.'],
   ['Plan the isolation','Confirm occupied areas, water shutdowns, temporary facilities and testing windows. Separate those costs from the fixture schedule.']],
  question:'Who carries trench cuts and slab restoration for the relocated showers and floor drains?'},
 {trade:'Steel',area:'Richmond & the East Bay',slug:'steel',title:'Structural steel bids',
  lead:'For a seismic retrofit, start with the existing frame. The difference between a shop weld and a field weld can change the crew and access plan.',
  lines:[
   ['Locate the connections','Mark each new connection to existing steel or concrete. Flag dimensions that need a field check before fabrication.'],
   ['Price the erection sequence','Separate shop fabrication, delivery, rigging, temporary bracing and field welding. Verify access around retained finishes.'],
   ['Set inspection boundaries','Identify weld testing, special inspections, coating repair and fireproofing restoration. Check who pays for each return visit.']],
  question:'Who exposes and restores the existing structure at each new connection, and when can we field-measure it?'},
 {trade:'Paving',area:'Contra Costa County',slug:'paving',title:'Commercial paving bids',
  lead:'Utility restoration can grow from a narrow trench to a full lane. Price the limits in the agency detail before committing to a tonnage.',
  lines:[
   ['Separate the restoration limits','Mark trench widths, required overcuts, grinding and full-width overlays. Keep base repair and asphalt lifts in different quantities.'],
   ['Check the haul plan','Estimate loads by location and lift. Include minimum plant charges, legal access hours and a second mobilization for the final surface.'],
   ['Close the lane once','Sequence striping, temporary plates, traffic control and final inspection. Confirm which operations are in the paving package.']],
  question:'Is the permanent repair measured at the trench, the saw-cut limits or the full lane width?'},
 {trade:'Striping',area:'Contra Costa County',slug:'striping',title:'Pavement striping bids',
  lead:'Temporary markings, removal and the final layout are separate trips. Put each one in the estimate before quoting a unit price.',
  lines:[
   ['Rebuild the layout','Measure lines by color, width and material. Count arrows, legends, markers and crosswalks separately.'],
   ['Track each traffic switch','Estimate temporary material, replacement and removal by phase. Verify the permitted removal method and who protects the finished pavement.'],
   ['Schedule the final pass','Confirm pavement cure time, closures and inspection. Check whether the owner requires a second visit for permanent markings.']],
  question:'Which phase includes removing the temporary markings, and who supplies traffic control for the final pass?'},
 {trade:'Fencing',area:'Santa Rosa & the North Bay',slug:'fencing',title:'Commercial fencing bids',
  lead:'A secure yard has more than a perimeter. Split fence runs from openings and check who brings power to each gate.',
  lines:[
   ['Trace each run','Separate lengths by height, fabric, finish and site. Count end posts, corners, changes in grade and transitions to existing fencing.'],
   ['Build a gate schedule','List each opening by width, swing or slide, hardware and operator. Confirm access control, safety devices and power responsibilities.'],
   ['Account for the cutover','Check who maintains security while old fencing comes down. Allow for temporary barriers, post foundations and pavement restoration.']],
  question:'Who is responsible for temporary security and for reconnecting access control during the gate changeover?'}
]
