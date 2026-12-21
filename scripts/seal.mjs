// Run from the project root. Keep all source data outside this public repo.
import {readFileSync as read,writeFileSync as write,existsSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {createCipheriv,randomBytes} from 'node:crypto'
import {join} from 'node:path'
import {build} from '../lib/discovery.mjs'
import {corrected} from '../lib/research.mjs'
import {Script} from 'node:vm'
const source=process.argv[2]
const load=name=>JSON.parse(read(join(source,name),'utf8'))
const input=name=>read(existsSync('member/'+name)?'member/'+name:existsSync('public/'+name)?'public/'+name:join(source,'client',name),'utf8')
const index=input('index.html')
const files=Array.from(index.matchAll(/<script defer src="([^"]+)"><\/script>/g),m=>m[1])
const html=index.replace(/<script defer src="[^"]+"><\/script>\s*/g,'').replace('</head>','<script defer src="/api/explorer-js"></script></head>')
const client=files.map(input).join('\n;\n')
const catalog=input('catalog.js')
const base=JSON.parse(catalog.split('const records=')[1].trim().slice(0,-1))
const anchors=JSON.parse(catalog.split('const cityAnchors=')[1].split(';')[0])
const original=load('feed.json')
delete original.flags
const initial=load('initial.json'), matches=load('matches.json')
const enrichment=load('enrichment.json'), evidence=load('bidder-evidence.json')
const corrections=load('corrections.json')
const feed=corrected(original,corrections,enrichment)
const boards=new Set(initial.records.map(r=>r.id))
if(!Array.isArray(evidence)||evidence.some(e=>(!enrichment[e.projectId]&&!boards.has(e.projectId))||!/^https:\/\//.test(e.source)||!e.name||!e.role))throw Error('Review firm evidence')
const primes=JSON.parse(read('public/contacts.json','utf8')).filter(c=>c.role==='General contractor'&&c.source&&c.email)
const content={feed,base,anchors,initial,matches,enrichment,evidence,primes,corrections}
const work=build(content,feed,{sources:[],records:[]},true)
const teams=Object.fromEntries(work.rows.map(r=>[r.id,{identity:[r.city,r.name,r.address,r.source],people:r.contacts.filter(c=>c.projectId!==undefined||c.source&&c.category),roles:r.firms.length}]))
const js='const researchTeams='+JSON.stringify(teams)+';\n'+client
new Script(js)
const payload=JSON.stringify({html,js,...content})
const iv=randomBytes(12)
const box=createCipheriv('aes-256-gcm',Buffer.from(process.env.TV_CATALOG_V3,'hex'),iv)
const data=Buffer.concat([box.update(gzipSync(payload)),box.final()])
// Keep both upload parts comfortably below a 1 MiB base64 transport limit.
// They constitute a single authenticated ciphertext, including the IV and tag.
const bundle=Buffer.concat([iv,box.getAuthTag(),data])
const half=Math.ceil(bundle.length/2)
write('private/inventory.bin',bundle.subarray(0,half))
write('private/inventory.part2.bin',bundle.subarray(half))
console.log({files:files.length,base:base.length,revision:feed.revision,signals:initial.records.length,bytes:data.length})
