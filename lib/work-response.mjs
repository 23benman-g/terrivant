import {gzipSync} from 'node:zlib'

// Only the large read-only project list uses compression. Small responses,
// estimates, login, settings and payment endpoints keep their normal encoding.
export function workPayload(value,accepted){
 const body=JSON.stringify(value)
 if(body.length<256*1024)return body
 const gzip=String(accepted||'').split(',').filter(x=>/^gzip(?:\s*;|$)/i.test(x.trim()))
 if(!gzip.length||!gzip.every(x=>{
  const quality=x.trim().match(/^gzip(?:\s*;\s*q\s*=\s*(0(?:\.\d{0,3})?|1(?:\.0{0,3})?))?$/i)
  return quality&&Number(quality[1]??1)>0
 }))return body
 return gzipSync(body,{level:3})
}
