import test from 'node:test'
import assert from 'node:assert/strict'
import {specialtyEvidence} from '../lib/specialties.mjs'
import {classify,rank} from '../public/rank.js'
const src='https://example.org/scope'
const p={type:'Civic',name:'City hall fountain',scope:'Replacement of plaza and fountain tile.',source:src,audit:{day:'2026-12-20'}}
test('published specialty scope links back to the verified record',()=>{
 const r=specialtyEvidence(p)
 assert.deepEqual(r.trades,['Tile'])
 assert.deepEqual(r.clues,[{trade:'Tile',term:'fountain tile',source:src}])
 assert.deepEqual(r.suggested,[])
})
test('unreviewed or blocked scope never gains an explicit tag',()=>{
 for(const audit of [{},{day:'2026-12-20',flag:'blocked'}])assert.deepEqual(specialtyEvidence({...p,audit}).trades,[])
})
test('roof tile and ceiling tiles do not create finish tile opportunities',()=>{
 assert.deepEqual(specialtyEvidence({...p,scope:'Replace roof tiles and suspended ceiling tiles.'}).trades,['Acoustical ceilings'])
})
test('building type suggestions remain excluded by explicit-only search',()=>{
 const s=specialtyEvidence({...p,type:'Multifamily',scope:'New housing units'})
 assert.ok(s.suggested.includes('Tile'))
 assert.ok(!s.trades.includes('Tile'))
 const r=classify({...s,stage:'Planned',bids:[],boards:[],firms:[],contacts:[],changes:[]})
 assert.equal(rank(r,{trade:'Tile',exact:true}).match,false)
 assert.equal(rank(r,{trade:'Tile'}).match,true)
 assert.equal(r.events.length,0)
})
test('municipal plan evidence attaches only to the exact board record',()=>{
 const p={name:'K Dock Restroom Renovation',city:'Berkeley',source:'https://berkeleyca.gov/your-government/our-work/capital-projects/k-dock-restroom-renovation'}
 const r=specialtyEvidence(p)
 assert.deepEqual(r.trades,['Tile','Flooring','Drywall'])
 assert.ok(r.clues.every(c=>c.source.startsWith('https://berkeleyca.gov/')))
 assert.deepEqual(specialtyEvidence({...p,name:'Different project'}).trades,[])
})
