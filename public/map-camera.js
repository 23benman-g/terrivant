// Shared by the community atlas and the on-demand street maps. No network requests here.
window.TerrivantMap=(()=>{
 const reduced=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches
 const clamp=(n,low,high)=>Math.max(low,Math.min(n,high))
 function wheel(e){
  const pixels=e.deltaY*(e.deltaMode===1?17:e.deltaMode===2?360:1)
  return Math.exp(clamp(-pixels*(e.ctrlKey ? .009 : .0031),-.52,.52))
 }

 // Keep the local SVG sharp at rest. During motion only composite a padded
 // viewport, never an atlas-sized bitmap at the highest zoom.
 const surfaces=new WeakMap()
 function atlas(el,x,y,z){
  const w=el.parentElement.clientWidth,h=el.parentElement.clientHeight
  if(!w||!h)return
  const prev=surfaces.get(el)
  if(prev&&x===prev.x&&y===prev.y&&z===prev.z&&w===prev.w&&h===prev.h)return
  if(prev)clearTimeout(prev.timer)
  const state={x,y,z,w,h}
  surfaces.set(el,state)
  function settle(){
   if(surfaces.get(el)!==state)return
   const pad=Math.round(clamp(Math.max(w,h)*.18,116,268))
   state.base={x:x+pad,y:y+pad,w:w+2*pad,h:h+2*pad,z}
   const s=el.style
   s.transformOrigin='0 0'
   s.width=state.base.w+'px';s.height=state.base.h+'px'
   s.backgroundPosition=state.base.x+'px '+state.base.y+'px'
   s.backgroundSize=z*2280+'px '+z*2050+'px'
   s.transform='translate3d('+-pad+'px,'+-pad+'px,0)'
  }
  if(!prev)return settle()
  const b=state.base=prev.base,k=z/b.z,dx=x-k*b.x,dy=y-k*b.y
  if(k>2.1||dx>0||dy>0||dx+k*b.w<w||dy+k*b.h<h)return settle()
  el.style.transform='translate3d('+dx+'px,'+dy+'px,0) scale('+k+')'
  state.timer=setTimeout(settle,130)
 }

 // One anchor per bucket is typical. Search neighboring buckets as well to
 // prevent pin overlap at grid boundaries. Never invent or jitter coordinates.
 function clusters(view,list,point,spacing=47){
  const cells=new Map(),groups=[],size=view.getSize()
  for(let index=0;index<list.length;index++){
   const item=list[index],pos=point(item)
   if(!pos)continue
   const {x,y}=view.latLngToContainerPoint(pos)
   if(x<-spacing||y<-spacing||x>size.x+spacing||y>size.y+spacing)continue
   const cx=Math.floor(x/spacing),cy=Math.floor(y/spacing)
   let near,distance=spacing*spacing
   for(let i=cx-1;i<=cx+1;i++)for(let j=cy-1;j<=cy+1;j++){
    const bucket=cells.get(i+','+j)
    if(bucket)for(const c of bucket){
     const d=(x-c.x)**2+(y-c.y)**2
     if(d<distance){distance=d;near=c}
    }
   }
   if(near){near.rows.push(item);continue}
   const anchor={x,y,pos,index,rows:[item]},key=cx+','+cy
   if(!cells.has(key))cells.set(key,[])
   cells.get(key).push(anchor);groups.push(anchor)
  }
  return groups
 }
 function split(view,rows,point){
  if(rows.length<2||view.getZoom()>=view.getMaxZoom())return false
  const points=rows.map(point),[first]=points
  if(!points.some(p=>p[0]!==first[0]||p[1]!==first[1]))return false
  const bounds=L.latLngBounds(points)
  const limit=Math.min(view.getZoom()+3,view.getMaxZoom())
  const z=clamp(view.getBoundsZoom(bounds,false,[96,110]),view.getZoom()+.5,limit)
  view.setView(bounds.getCenter(),z,{animate:!reduced()&&z-view.getZoom()<=2})
  view.getContainer().focus({preventScroll:true})
  return true
 }
 // Pick an open label position while keeping the marker and map controls clear.
 function captions(view,groups,controls=[]){
  const size=view.getSize()
  const blocked=controls.concat(groups.map(g=>[g.x-21,g.y-21,g.x+21,g.y+21]))
  return ({x,y},text)=>{
   const w=Math.ceil(text.length*3.95+6)
   if(x-w<3||x+w>size.x-3)return ''
   for(const [cls,offset] of [['below',22],['above',-42]]){
    const top=y+offset,bottom=top+20
    if(top<3||bottom>size.y-19||blocked.some(([l,t,r,b])=>x-w<r&&x+w>l&&top<b&&bottom>t))continue
    blocked.push([x-w,top,x+w,bottom])
    return cls
   }
   return ''
  }
 }
 function options(minZoom){
  const animate=!reduced()
  return {minZoom,maxZoom:20,zoomSnap:.25,zoomDelta:1,wheelDebounceTime:32,wheelPxPerZoomLevel:112,
   scrollWheelZoom:true,bounceAtZoomLimits:false,zoomAnimation:animate,fadeAnimation:animate,
   markerZoomAnimation:animate,inertia:animate,attributionControl:true}
 }
 // Evaluate only the visible tiles from the current layer and native zoom.
 // Late failures on a removed layer or old viewport must not mask good imagery.
 function watchTiles(view,layer,report){
  const tiles=new Map()
  let frame=0,last='',alive=true
  function check(){
   frame=0
   if(!alive||!view.hasLayer(layer)||layer.isLoading())return
   const box=view.getContainer().getBoundingClientRect()
   const zoom=Math.min(layer.options.maxNativeZoom??Infinity,Math.round(view.getZoom()))
   let ok=0,failed=0
   for(const [tile,state] of tiles){
    if(!tile.isConnected||state.z!==zoom)continue
    const r=tile.getBoundingClientRect()
    if(r.bottom<=box.top||r.top>=box.bottom||r.right<=box.left||r.left>=box.right)continue
    if(state.ok)ok++
    else failed++
   }
   if(!failed&&!ok)return
   const next=failed?(ok?'partial':'offline'):'ok'
   if(next!==last){last=next;report(next)}
  }
  function schedule(){if(alive&&!frame)frame=requestAnimationFrame(check)}
  function complete(e){
   if(!alive||!e.coords)return
   const ok=e.type==='tileload'
   if(!ok)e.tile.style.visibility='hidden'
   tiles.set(e.tile,{ok,z:e.coords.z})
   schedule()
  }
  layer.on('tileerror tileload',complete)
  layer.on('tileunload tileabort',e=>tiles.delete(e.tile))
  layer.on('load',schedule)
  view.on('moveend resize',schedule)
  layer.once('remove',()=>{
   alive=false;cancelAnimationFrame(frame);view.off('moveend resize',schedule)
   tiles.clear()
  })
 }
 // Buttons remain tappable, but a pinch or drag may start on a marker.
 const bindings=new WeakMap()
 function gestures(el,{move,scale,fit,acceptWheel=()=>true}){
  bindings.get(el)?.destroy()
  const controller=new AbortController(),pointers=new Map()
  const listen=(type,fn,opts={})=>el.addEventListener(type,fn,{...opts,signal:controller.signal})
  let frame=0,remaining=0,anchor,last,drag=false,skipClick=false,lastTap
  let vx=0,vy=0,movedAt=0
  const stop=()=>{cancelAnimationFrame(frame);frame=0;remaining=0}
  const point=e=>{
   const box=el.getBoundingClientRect()
   return {x:e.clientX-box.left-el.clientLeft,y:e.clientY-box.top-el.clientTop}
  }
  const center=()=>{
   const [a,b]=pointers.values()
   return !b?a:{x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y)}
  }
  // Accumulate high-frequency trackpad deltas in log space. Retain the
  // cursor's map position at each step, even after changing direction.
  function zoom(factor,x=el.clientWidth/2,y=el.clientHeight/2){
   if(reduced()){stop();scale(factor,x,y);return}
   const delta=Math.log(factor)
   if(remaining*delta<=0)stop()
   remaining=clamp(remaining+delta,-1.6,1.6)
   anchor={x,y}
   if(frame)return
   let start=performance.now()
   const step=now=>{
    const dt=clamp(now-start,5,60)
    start=now
    const part=Math.abs(remaining)<.004?remaining:remaining*(1-Math.exp(-dt/38))
    remaining-=part
    scale(Math.exp(part),anchor.x,anchor.y)
    frame=remaining?requestAnimationFrame(step):0
   }
   frame=requestAnimationFrame(step)
  }
  function coast(){
   if(reduced()||performance.now()-movedAt>58||Math.hypot(vx,vy)<.18)return
   const dx=clamp(vx*65,-145,145),dy=clamp(vy*65,-145,145)
   let prev=0,start=performance.now()
   function step(now){
    const next=1-(1-clamp((now-start)/185,0,1))**3
    move(dx*(next-prev),dy*(next-prev))
    prev=next
    frame=next<1?requestAnimationFrame(step):0
   }
   frame=requestAnimationFrame(step)
  }
  const excluded=e=>e.target.closest('.controls,.mapView,.mapTools,.switcher,#peek,#geoButton,#mapLayers,.legend,.mapnotice,a,input,select')
  listen('pointerdown',e=>{
   if(e.button||excluded(e)||pointers.size>=2)return
   stop()
   if(!pointers.size){drag=skipClick=false;movedAt=performance.now()}
   vx=vy=0
   pointers.set(e.pointerId,point(e));last=center()
   if(pointers.size===2){
    drag=skipClick=true
    for(const id of pointers.keys())if(!el.hasPointerCapture(id))el.setPointerCapture(id)
   }else if(!e.target.closest('button'))el.setPointerCapture(e.pointerId)
  })
  listen('pointermove',e=>{
   if(!pointers.has(e.pointerId))return
   pointers.set(e.pointerId,point(e))
   const n=center(),dx=n.x-last.x,dy=n.y-last.y
   if(!drag&&Math.hypot(dx,dy)<5)return
   if(!drag){el.setPointerCapture(e.pointerId);drag=skipClick=true}
   if(last.d>6&&n.d>6)scale(n.d/last.d,last.x,last.y)
   const time=performance.now(),dt=clamp(time-movedAt,8,72)
   vx=n.d?0:vx*.48+dx/dt*.52;vy=n.d?0:vy*.48+dy/dt*.52
   movedAt=time
   move(dx,dy);last=n
  })
  const release=e=>{
   if(e.type==='lostpointercapture'&&e.target!==el||!pointers.delete(e.pointerId))return
   if(pointers.size){last=center();vx=vy=0;return}
   const now=performance.now()
   if(drag&&e.type==='pointerup')coast()
   if(!drag&&e.type==='pointerup'&&e.pointerType==='touch'&&!e.target.closest('button')){
    if(lastTap&&now-lastTap.time<310&&Math.hypot(last.x-lastTap.x,last.y-lastTap.y)<30){
     zoom(1.8,last.x,last.y);lastTap=null
    }else lastTap={...last,time:now}
   }else lastTap=null
   last=null;drag=false
  }
  for(const event of ['pointercancel','lostpointercapture','pointerup'])listen(event,release)
  listen('click',e=>{
   if(skipClick&&e.detail&&!excluded(e)){e.preventDefault();e.stopImmediatePropagation();skipClick=false}
  },{capture:true})
  listen('dblclick',e=>{
   if(excluded(e)||e.target.closest('button')||e.sourceCapabilities?.firesTouchEvents)return
   const p=point(e);e.preventDefault();zoom(e.shiftKey?1/1.8:1.8,p.x,p.y)
  })
  listen('wheel',e=>{
   if(!e.deltaY||!acceptWheel(e))return
   e.preventDefault()
   const p=point(e);zoom(wheel(e),p.x,p.y)
  },{passive:false})
  listen('keydown',e=>{
   if(e.altKey||e.ctrlKey||e.metaKey||e.target.closest('input,select,textarea,#peek'))return
   const delta={ArrowLeft:[90,0],ArrowRight:[-90,0],ArrowUp:[0,90],ArrowDown:[0,-90]}[e.key]
   if(delta){stop();move(...delta);el.focus({preventScroll:true})}
   else if(['+','=','-'].includes(e.key))zoom(e.key==='-'?1/1.45:1.45)
   else if(['Home','0'].includes(e.key)){stop();fit()}
   else return
   e.preventDefault();e.stopPropagation()
  })
  el.tabIndex=0
  el.setAttribute('aria-keyshortcuts','ArrowLeft ArrowRight ArrowUp ArrowDown + - Home')
  const binding={zoom,stop,destroy(){stop();controller.abort()}}
  bindings.set(el,binding)
  return binding
 }
 return Object.freeze({reduced,wheel,atlas,clusters,captions,split,options,watchTiles,gestures})
})()
