// Market selection is intentionally separate from the two-county project map.
// Never derive a city from a contractor's office address.
export const markets=[
 ['east','East Bay'],['peninsula','San Francisco & Peninsula'],['south','South Bay'],
 ['north','North Bay'],['delta','Solano & Delta'],['capital','Sacramento region'],
 ['valley','Central Valley'],['coast','Central Coast'],['sierra','Sierra & foothills'],['redwood','North Coast'],['socal','Southern California']
]
const cities={
 redwood:'Fortuna|Eureka|Arcata|Ukiah|Fort Bragg',
 socal:'Norwalk|Monrovia|Encinitas|Laguna Beach|Los Angeles|Encino|San Diego|Riverside|Temecula|Rancho Cucamonga|Ontario|Long Beach|Anaheim|Irvine|Santa Ana|San Bernardino|Chula Vista|Oceanside|Escondido|Carlsbad|Pomona|Chino|Orange|Del Mar|Santa Monica|Carson|Fontana|Pasadena|Glendale|Torrance|Corona|Oak Park|Cypress|Murrieta|Burbank|San Marcos|El Cajon|Santa Clarita|Redlands|Fullerton|La Mesa|San Clemente|Lake Elsinore|Vista|Palm Springs|Palm Desert|Huntington Beach|Newport Beach|Ventura|Oxnard',
 east:'Alameda|Albany|Alamo|Antioch|Bay Point|Berkeley|Brentwood|Byron|Castro Valley|Clayton|Clyde|Concord|Crockett|Danville|Diablo|Discovery Bay|Dublin|El Cerrito|El Sobrante|Emeryville|Fremont|Hayward|Hercules|Kensington|Knightsen|Lafayette|Livermore|Martinez|Moraga|Newark|Oakland|Oakley|Orinda|Piedmont|Pinole|Pittsburg|Pleasant Hill|Pleasanton|Port Costa|Richmond|Rodeo|San Leandro|San Lorenzo|San Pablo|San Ramon|Sunol|Union City|Walnut Creek|Walnut Heights',
 peninsula:'San Mateo County|Atherton|Belmont|Brisbane|Burlingame|Colma|Daly City|East Palo Alto|Foster City|Half Moon Bay|Hillsborough|Menlo Park|Millbrae|Pacifica|Portola Valley|Redwood City|San Bruno|San Carlos|San Francisco|San Mateo|South San Francisco|Woodside|Pescadero|San Francisco International Airport|SFO',
 south:'Santa Clara & Sunnyvale|Mount Hamilton|Alviso|Campbell|Cupertino|Gilroy|Los Altos|Los Altos Hills|Los Gatos|Milpitas|Monte Sereno|Morgan Hill|Mountain View|Palo Alto|San Jose|Santa Clara|Saratoga|Stanford|Sunnyvale|Moffett Field|San Martin',
 north:'North Bay|Lake County|Marin County|Sonoma County|Napa County|Angwin|St Helena|Bodega|Stinson Beach|Inverness|Woodacre|Dillon Beach|Tomales|Geyserville|Occidental|Monte Rio|Larkfield|Penngrove|Sonoma Valley|Fairfax Station|Rutherford|Lakeport|American Canyon|Belvedere|Bolinas|Calistoga|Cloverdale|Corte Madera|Cotati|Fairfax|Forestville|Guerneville|Healdsburg|Kentfield|Kenwood|Larkspur|Marin City|Mill Valley|Napa|Novato|Petaluma|Point Reyes Station|Rohnert Park|Ross|San Anselmo|San Rafael|Santa Rosa|Sausalito|Sebastopol|Sonoma|St. Helena|Tiburon|Windsor|Yountville|Oakville|Greenbrae|San Quentin|Bodega Bay|Glen Ellen|San Geronimo',
 delta:'Solano County|Benicia|Dixon|Fairfield|Rio Vista|Suisun City|Travis AFB|Travis Air Force Base|Vacaville|Vallejo|Cordelia|Birds Landing',
 capital:'Sacramento County|Antelope|Auburn|Carmichael|Citrus Heights|Davis|El Dorado Hills|Elk Grove|Elverta|Fair Oaks|Folsom|Galt|Granite Bay|Lincoln|Loomis|Marysville|McClellan|Natomas|North Highlands|Orangevale|Plumas Lake|Rancho Cordova|Rancho Murieta|Rio Linda|Rocklin|Roseville|Sacramento|West Sacramento|Winters|Woodland|Yuba City|Olivehurst|Esparto|Wilton|Wheatland|Knights Landing|Penryn|Rosemont|West Davis|Walnut Grove|Mather|Sheridan|Rio Oso|Newcastle|Colfax|Cameron Park|Shingle Springs',
 valley:'Acampo|Atwater|Ceres|Chowchilla|Clovis|Escalon|Farmington|French Camp|Fresno|Hanford|Hilmar|Lathrop|Linden|Livingston|Lodi|Los Banos|Madera|Manteca|Merced|Modesto|Morada|Mountain House|Newman|Oakdale|Patterson|Ripon|Riverbank|Salida|San Joaquin|Stockton|Thornton|Tracy|Turlock|Waterford|Woodbridge|Lemoore|Tulare|Visalia|Delhi|Kerman|Micke Grove|Hughson|Lockeford|Reedley|Dos Palos|Lemoore NAS|Sanger|Mendota|Dinuba|Kingsburg|Gustine',
 coast:'Aptos|Capitola|Carmel|Carmel-by-the-Sea|Castroville|Freedom|Gonzales|Hollister|King City|Marina|Monterey|Moss Landing|Pacific Grove|Salinas|San Juan Bautista|Santa Cruz|Scotts Valley|Seaside|Soledad|Watsonville|Felton|Soquel|Prunedale|Ben Lomond',
 sierra:'Angels Camp|Arnold|Auburn Lake Trails|Copperopolis|Diamond Springs|El Dorado|Grass Valley|Ione|Jackson|Kings Beach|Markleeville|Nevada City|Placerville|Pollock Pines|San Andreas|Sonora|South Lake Tahoe|Sutter Creek|Tahoe City|Tahoe Vista|Tahoma|Truckee|Twain Harte|Valley Springs|West Point|Mariposa|Groveland|Yosemite National Park'
}
export const northCities=cities.north.split('|').filter(c=>!['St Helena','North Bay'].includes(c))
const normalize=s=>String(s||'').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
const town=new Map(Object.entries(cities).flatMap(([region,all])=>all.split('|').map(name=>[normalize(name),{name,region}])))
export function findCity(value){return town.get(normalize(value))}
export const marketName=code=>markets.find(([id])=>id===code)?.[1]||'All markets'
export const marketOf=r=>r.market||r.boards?.find(b=>b.market)?.market||findCity(r.city?.split(' / ')[0])?.region||'east'
