// Public base bids, in USD, keyed by the issue-specific tabulation and exact firm.
// A submitted price may be nonresponsive. It is never an award or current invitation.
const tables = new Map([
 ["https://drive.google.com/file/d/1KLPFg3SZ-hkYm8WJ0Ap1EYrpwwVlaR_M/view?usp=sharing", {"trade": "Roofing", "bids": {"Blues Roofing": 2810633, "Best Contracting Services, Inc.": 2922824, "Alcal Specialty Contracting, Inc.": 3292793}}],
 ["https://drive.google.com/file/d/1_kZFOO-e9CeYIRDIPGAKy4oj_YvSAyM2/view?usp=sharing", {"trade": "Paving", "bids": {"McGuire and Hester": 7109875, "Granite Rock Company": 7835019}}],
 ["https://drive.google.com/file/d/1Txl_qoD7EX1gx_NW7FOasSUBTVd2q3c8/view?usp=sharing", {"trade": "Flooring", "bids": {"Madsen Builders Inc.": 35739, "Linoleum Sales Co., Inc. dba Anderson Commercial Flooring": 37149}}],
 ["https://drive.google.com/file/d/1137qlgVVNKpAbfPWR-wXO1iziaSl5DJe/view?usp=sharing", {"trade": "Painting", "bids": {"KBI Painting, Inc.": 145794}}],
 ["https://drive.google.com/file/d/1DSUVfKDaF2gju_YPH2cSw6oOLpDQhwRc/view?usp=sharing", {"trade": "Tile", "bids": {"National Ceramic Tile & Stone": 50810, "KZ Tile Company": 56930, "Certified Tile and Stone Inc.": 69992}}],
 ["https://drive.google.com/file/d/1qeKeqv-9wBa2tU2DoroCx5pJrW9R6RfE/view?usp=sharing", {"trade": "Doors & hardware", "bids": {"United California Glass & Door": 94724}}],
 ["https://drive.google.com/file/d/1uSxbXc2pmGkVuVG9oArR6vqU10lUalLP/view?usp=sharing", {"trade": "Signage", "bids": {"Priority Architectural Graphics": 45000}}],
 ["https://drive.google.com/file/d/1hvKJXFZ0v_SjO82VjpeTlVnDBIZ4pO_a/view?usp=sharing", {"trade": "Final cleaning", "bids": {"Capital Building Maintenance & Cleaning Services, Inc.": 19720, "S.J. General Building Maintenance, Inc.": 80800, "RT Western, Inc.": 89740, "YADEJS Inc.": 95150, "Mansfield & Mansfield Construction Clean-Up Co. Site Support, Union Division": 137500}}],
 ["https://drive.google.com/file/d/1jY0Q1hkusOebibEReQ_bZV75YNaUVMoD/view?usp=sharing", {"trade": "Water & utilities", "bids": {"Ranger Pipelines Inc.": 24650000, "McGuire and Hester": 26724475, "A & B Construction": 26991000}}],
 ["https://drive.google.com/file/d/1vt810mzlhzbnwZ0B3j-X_agtrVKXuqlv/view?usp=sharing", {"trade": "HVAC", "bids": {"Critchfield Mechanical, Inc.": 20218639, "ACCO Engineered Systems, Inc.": 22031071}}],
 ["https://drive.google.com/file/d/16s6kLrj1CbZIXWme-QpDC_4QiuXW3b2g/view?usp=sharing", {"trade": "Fire protection", "bids": {"Pribuss Engineering, Inc.": 490500, "Cosco Fire Protection, Inc.": 739500}}],
 ["https://drive.google.com/file/d/1QBBJOkzlE0_IMFYwe7eiscgPYwY7kscl/view?usp=sharing", {"trade": "Plumbing", "bids": {"ACCO Engineered Systems, Inc.": 1905350, "J.W. McClenahan Co.": 1942776, "Peterson Mechanical": 1996601, "Pribuss Engineering, Inc.": 2750320}}],
 ["https://drive.google.com/file/d/17_BlSQs6RJucZZHO7crtIlm9DKP9Bulk/view?usp=sharing", {"trade": "Electrical", "bids": {"Axia Electric": 13811271, "Red Top Electric Co.": 16912304, "Helix Electric, Inc.": 17600000, "Cupertino Electric, Inc.": 18350452}}],
 ["https://drive.google.com/file/d/16qVpPMFxwgDcbOhv_RJ0RJ1CjLL7BuNG/view?usp=sharing", {"trade": "Thermal storage", "bids": {"Pacific Tank & Construction": 5957317, "Paso Robles Tank": 3228000}}],
 ["https://drive.google.com/file/d/19UbAyi8xMNpAd6tShC9-MItkmx420vEh/view?usp=sharing", {"trade": "Sheet metal", "bids": {"Pacific Erectors, Inc.": 2529418, "B.T. Mancini Co., Inc.": 2638800, "Paragon Mechanical": 3114906, "Anning-Johnson Company": 3514500}}]
])
export function documentedPrices(row){
 if(row.city!=='Berkeley'||row.name!=='Berkeley Clean Energy Campus')return row
 for(const f of row.firms){
  const table=tables.get(f.source)
  if(f.role!=='Bidder'||!f.historic||!table||!Object.hasOwn(table.bids,f.name))continue
  f.amount=table.bids[f.name]
  f.amountLabel='Historical base bid'
  f.packageTrade=table.trade
  if(!row.trades.includes(table.trade)){
   row.trades.push(table.trade)
   row.suggested=row.suggested.filter(t=>t!==table.trade)
   row.clues.push({trade:table.trade,term:'Closed work package · published results',source:f.source})
  }
 }
 return row
}
