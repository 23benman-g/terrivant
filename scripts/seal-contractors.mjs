// Place reviewed input outside this repository. Use a dedicated 32 byte key.
import {readFileSync,writeFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {randomBytes,createCipheriv} from 'node:crypto'
import {prepareRoutes,openRoutes} from '../lib/contractors.mjs'
const data=JSON.parse(readFileSync(process.argv[2],'utf8'))
const key=process.env.TV_CONTRACTOR_LINKS_1
const routes=prepareRoutes(data)
const nonce=randomBytes(12)
const cipher=createCipheriv('aes-256-gcm',Buffer.from(key,'hex'),nonce)
const body=Buffer.concat([cipher.update(gzipSync(JSON.stringify(data),{level:9})),cipher.final()])
const packed=Buffer.concat([nonce,cipher.getAuthTag(),body])
if(openRoutes(packed,key).projects.size!==routes.projects.size)throw Error('Invalid contact file')
writeFileSync('private/contractors.v1.bin',packed)
