// Local vector geography uses community anchors, independent of street-level pins.
// Size the SVG at the current camera resolution so the browser never enlarges a bitmap.
function paintAtlas(layer,left,top,z){
 layer.style.backgroundSize=(2280*z)+'px '+(2050*z)+'px';
 layer.style.backgroundPosition=Math.round(left)+'px '+Math.round(top)+'px'
}
function areaImage(r,priority=false){
 const asset=r.ref==='27-11815-C'&&r.city==='Berkeley'?'berkeley':r.ref==='0672-6U6265'&&r.city==='Orinda'?'orinda':null;
 if(!asset)return '';
 return '<span class="coverPhoto '+asset+'"><img src="/assets/'+asset+'.webp" alt="" '+(priority?'fetchpriority="high"':'loading="lazy"')+' width="1200" height="800"><small>Area illustration</small></span>'
}

function bidPerson(c,escapeText){
 const email=(c.email||'').trim(),phone=(c.phone||'').trim();
 const dial=phone.replace(/[^0-9+]/g,'');
 const line=(v,url)=>!v?'':url?'<a href="'+escapeText(url)+'">'+escapeText(v)+'</a>':'<span>'+escapeText(v)+'</span>';
 return '<section class="bidPerson"><small>Published bid contact</small><strong>'+escapeText(c.name||'Bid office')+'</strong><span>'+escapeText(c.role||'')+'</span>'+
 line(email,/^[\w.+-]+@[\w.-]+\.[a-z]+$/i.test(email)?'mailto:'+email:'')+
 line(phone,/^\+?\d{7,15}$/.test(dial)&&!/[a-z]/i.test(phone)?'tel:'+dial:'')+'</section>'
}
