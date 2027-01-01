import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Script,runInNewContext} from 'node:vm'
import {withMapCamera,withMemberMap} from '../lib/member-map.mjs'
const source=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8')
function tools(extra={}){
 const context={window:{matchMedia:()=>({matches:false})},...extra}
 runInNewContext(source('public/map-camera.js'),context)
 return context.window.TerrivantMap
}
test('wheel zoom normalizes line, pixel and page input and respects native tile limits',()=>{
 const camera=tools()
 assert.equal(camera.wheel({deltaY:-3,deltaMode:1}),camera.wheel({deltaY:-51,deltaMode:0}))
 assert.ok(camera.wheel({deltaY:-4,deltaMode:2})<1.7)
 assert.equal(camera.wheel({deltaY:0}),1)
 assert.equal(camera.options(8).maxZoom,20)
})
test('clusters find neighbors across cell boundaries and retain original co-located records',()=>{
 const camera=tools()
 const view={getSize:()=>({x:500,y:250}),latLngToContainerPoint:([x,y])=>({x,y}),getZoom:()=>10,getMaxZoom:()=>20}
 const records=[[46,85],[49,86],[120,15],null,[900,100],...Array(300).fill([120,15])]
 const groups=camera.clusters(view,records,a=>a,47)
 assert.equal(groups.length,2)
 assert.equal(groups[0].rows.length,2)
 assert.equal(groups[1].rows.length,301)
 assert.equal(groups[1].pos,records[2])
 assert.equal(camera.split(view,groups[1].rows,a=>a),false)
 assert.equal(camera.split({...view,getZoom:()=>20},groups[0].rows,a=>a),false)
})
test('a later failed street view cannot be masked by an older successful tile',()=>{
 const queue=[],states=[]
 const camera=tools({requestAnimationFrame:fn=>queue.push(fn),cancelAnimationFrame:()=>{}})
 const events={}
 const box={left:0,top:0,right:350,bottom:350}
 const view={hasLayer:()=>true,getZoom:()=>20,getContainer:()=>({getBoundingClientRect:()=>box}),on(){},off(){}}
 const layer={options:{maxNativeZoom:19},isLoading:()=>false,on(k,fn){events[k]=fn},once(k,fn){events[k]=fn}}
 camera.watchTiles(view,layer,s=>states.push(s))
 const tile=()=>({isConnected:true,style:{},getBoundingClientRect:()=>box})
 const old=tile(),late=tile()
 const emit=(type,tile,z)=>events['tileerror tileload']({type,tile,coords:{z}})
 emit('tileload',old,19)
 queue.shift()()
 old.getBoundingClientRect=()=>({...box,left:360})
 emit('tileload',tile(),17)
 emit('tileerror',late,19)
 queue.shift()()
 emit('tileload',tile(),19)
 queue.shift()()
 events['tileunload tileabort']({tile:late})
 events.load()
 queue.shift()()
 events.remove()
 emit('tileerror',tile(),19)
 assert.equal(queue.length,0)
 assert.deepEqual(states,['ok','offline','partial','ok'])
})
test('member map updates are idempotent and leave an unfamiliar explorer bundle untouched',()=>{
 const app=['market.js','app.js','street.js'].map(f=>source('member/'+f)).join('\n;\n')
 const old=app.replace('maxNativeZoom:19','maxNativeZoom:17')
 assert.equal(withMemberMap(old),app)
 assert.equal(withMemberMap(app),app)
 assert.doesNotThrow(()=>new Script(withMemberMap(old)))
 const unknown=old.replace('function visitCity(i){','function legacyCity(i){')
 assert.equal(withMemberMap(unknown),unknown)
 const html=withMapCamera('<head><script defer src="/api/explorer-js"></script></head>')
 assert.ok(html.indexOf('map-camera.js')>=0&&html.indexOf('map-camera.js')<html.indexOf('/api/explorer-js'))
 assert.equal(withMapCamera(html),html)
 assert.equal(withMapCamera('<head></head>'),'<head></head>')
})
