// Run from the project root. Keep all source data outside this public repo.
import {readFileSync as read,writeFileSync as write,existsSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {createCipheriv,randomBytes} from 'node:crypto'
import {join} from 'node:path'
import {Script} from 'node:vm'
const source=process.argv[2]
const load=name=>JSON.parse(read(join(source,name),'utf8'))
const input=name=>read(existsSync('member/'+name)?'member/'+name:existsSync('public/'+name)?'public/'+name:join(source,'client',name),'utf8')
const index=input('index.html')
const files=Array.from(index.matchAll(/<script defer src="([^"]+)"><\/script>/g),m=>m[1])
const html=index.replace(/<script defer src="[^"]+"><\/script>\s*/g,'').replace('</head>','<script defer src="/api/explorer-js"></script></head>')
const js=files.map(input).join('\n;\n')
new Script(js)
const catalog=input('catalog.js')
const base=JSON.parse(catalog.split('const records=')[1].trim().slice(0,-1))
const anchors=JSON.parse(catalog.split('const cityAnchors=')[1].split(';')[0])
const feed=load('feed.json')
delete feed.flags
const initial=load('initial.json'), matches=load('matches.json')
const enrichment=load('enrichment.json'), evidence=load('bidder-evidence.json')
if(!Array.isArray(evidence)||evidence.some(e=>!enrichment[e.projectId]||!/^https:\/\//.test(e.source)||!e.name||!e.role))throw Error('Review firm evidence')
const primes=JSON.parse(read('public/contacts.json','utf8')).filter(c=>c.role==='General contractor'&&c.source&&c.email)
const payload=JSON.stringify({html,js,feed,base,anchors,initial,matches,enrichment,evidence,primes})
const iv=randomBytes(12)
const box=createCipheriv('aes-256-gcm',Buffer.from(process.env.TV_CATALOG_V2,'hex'),iv)
const data=Buffer.concat([box.update(gzipSync(payload)),box.final()])
write('private/inventory.bin',Buffer.concat([iv,box.getAuthTag(),data]))
console.log({files:files.length,base:base.length,revision:feed.revision,signals:initial.records.length,bytes:data.length})
