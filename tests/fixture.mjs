import fs from 'node:fs'
import {syncBuiltinESMExports} from 'node:module'
import {randomBytes,createCipheriv} from 'node:crypto'
import {gzipSync} from 'node:zlib'
import {monitorEdition} from '../lib/monitor.mjs'

// Feed the normal catalog reader an entirely synthetic two-part release in memory.
// Freeze the monitor at the same time to keep GET /work from polling real sources.
export function installCatalog(t,now){
 const at=new Date(now).toISOString(),checked=at.slice(0,10)
 const initial={at,edition:monitorEdition,records:[],sources:[],history:[]}
 function project(id,city,ref,scope='Site improvements'){
  const source='https://example.invalid/project/'+id
  return {id,city,ref,scope,source,name:'Test project '+id,address:'Test address '+id,stage:'Planned',type:'Civil',
   audit:{day:checked},procurement:[{kind:'open',checked,due:new Date(now+14*86400000).toISOString(),source,ref}]}
 }
 const rows=[project(589,'Berkeley','27-11815-C'),project(601,'Orinda','0672-6U6265'),
  ...Array.from({length:13},(_,i)=>project(700+i,i<3?'Alamo':'Fremont','TEST-'+i,i<3?'Thermoplastic pavement striping':'Electrical upgrades'))]
 const data={js:'',html:'',matches:{},base:[],enrichment:{},primes:[],evidence:[],corrections:[],
  anchors:Object.fromEntries(rows.map(r=>[r.city,[0,0]])),feed:{rows,checks:[],revision:1},initial}
 const key=randomBytes(32),iv=randomBytes(12),box=createCipheriv('aes-256-gcm',key,iv)
 const payload=Buffer.concat([box.update(gzipSync(JSON.stringify(data))),box.final()])
 const bytes=Buffer.concat([iv,box.getAuthTag(),payload]),split=Math.floor(bytes.length/2)
 const read=fs.readFileSync
 const stub=t.mock.method(fs,'readFileSync',(path,...args)=>{
  if(path==='private/inventory.bin')return bytes.subarray(0,split)
  if(path==='private/inventory.part2.bin')return bytes.subarray(split)
  if(String(path).startsWith('private/'))throw Error('Unexpected supplemental catalog')
  return read(path,...args)
 })
 const previous=process.env.TV_CATALOG_V3
 process.env.TV_CATALOG_V3=key.toString('hex')
 syncBuiltinESMExports()
 t.after(()=>{
  stub.mock.restore()
  syncBuiltinESMExports()
  if(previous===undefined)delete process.env.TV_CATALOG_V3
  else process.env.TV_CATALOG_V3=previous
 })
 return initial
}
