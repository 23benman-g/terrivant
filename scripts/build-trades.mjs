// Run node scripts/build-trades.mjs after editing the guides.
// The site serves these static pages directly. No client render required for the guides.
import {guides} from './trade-guides.mjs'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
function render(g){
 const {title,trade,area,slug,lead,question,lines}=g
 const url='https://terrivant.com/trades/'+slug
 const description=`${title} in ${area}. ${lead}`
 const tag=encodeURIComponent(trade)
 const match=encodeURIComponent(`Hi Ben,\n\nPlease send me one matching project and Terrivant pricing by email.\n\nCompany: \nTrade: ${trade}\nCity: \n`)
 const urgent=trade==='Fencing'?'&amp;market=north':''
 const visit=`/find-work?view=all&amp;trade=${tag}${urgent}&amp;from=home`
 return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#ffffff">
<title>${esc(title)} in ${esc(area)} | Terrivant</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Terrivant">
<meta property="og:title" content="${esc(title)} in ${esc(area)}">
<meta property="og:description" content="${esc(lead)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="https://terrivant.com/assets/terrivant-demo.webp">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/assets/app-icon.svg?v=coastal2">
<link rel="preload" href="/assets/coastal-light.woff" as="font" type="font/woff" crossorigin>
<link rel="preload" href="/assets/coastal-regular.woff" as="font" type="font/woff" crossorigin>
<link rel="stylesheet" href="/atlas.css">
<link rel="stylesheet" href="/navigate.css">
<link rel="stylesheet" href="/home.css?v=bay2">
<link rel="stylesheet" href="/trade.css">
<script defer src="/referral.js"></script>
<script defer src="/navigate.js"></script>
<script type="module" src="/trade.js"></script>
</head>
<body data-trade="${trade}">
<header><div class="mast">
<a href="/" class="brand" aria-label="Terrivant home"><img alt="Terrivant" src="/assets/wordmark-light.svg?v=coastal2" width="174" height="34"></a>
<nav class="simple-nav" aria-label="Main navigation"><a href="${visit}">Find Work</a><a class="dir-nav" href="/directory" aria-label="Contractor Network"><span>Contractor Network</span><span>Contractors</span></a><a class="saved-nav" href="/submit">Submit a bid invitation</a><a href="/account?trade=${tag}">Account</a></nav>
</div></header>
<main id="main">
<div class="intro">
 <div><p class="eyebrow">${esc(area)} · Estimator’s guide</p>
 <h1>${title}</h1><p class="lede">${esc(lead)}</p></div>
 <div class="actions"><a class="cta" href="${visit}">Find ${trade==='HVAC'?'HVAC':trade.toLowerCase()} work →</a>
 <button type="button" id="print" hidden>Print or save PDF</button></div>
</div>
<section aria-label="Free project example" id="example" aria-live="polite">
 <p id="state">Use the checklist below and <a href="${visit}&amp;filter=tradesonly">check current trade deadlines</a>.</p>
 <div id="cases" role="group" aria-label="Choose a project" hidden></div>
 <div id="quote" hidden></div>
</section>
<section id="takeoff">
 <div><p class="eyebrow">Before you send a price</p><h2>Scope checklist</h2>
 <p class="hint">Confirm these points against your plans and the latest addenda. Checks stay on this page.</p></div>
 <div class="checks">${lines.map(([label,body])=>`
  <label><input type="checkbox"><span><strong>${esc(label)}</strong>${esc(body)}</span></label>`).join('')}
 </div>
</section>
<aside class="question"><p class="eyebrow">Ask the estimator</p><p>${esc(question)}</p></aside>
<section class="next">
 <div><h2>Want a project in your area?</h2>
 <p>Request one ${trade==='HVAC'?'HVAC':trade.toLowerCase()} match and Terrivant pricing. Include your company and city. Email only.</p>
 <a href="mailto:23ben.roden@gmail.com?subject=Terrivant%20match&amp;body=${match}">Email Ben for a project match →</a></div>
 <div><h2>Track the next deadline</h2>
 <p>Check eligibility for a seven-day trial. No card or automatic charge. Choose daily or Monday email briefs in your account.</p>
 <a href="/account?trade=${tag}#entry">See account options →</a></div>
</section>
<nav class="other" aria-label="Browse trade guides">${guides.filter(t=>t!==g).map(t=>`<a href="/trades/${t.slug}">${t.trade}</a>`).join('')}</nav>
<p class="stamp"><a href="${url}?utm_source=sample">terrivant.com/trades/${slug}</a> · <span id="as-of"></span> · Check current instructions before quoting.</p>
</main>
<footer>Terrivant Commercial Intelligence <a href="/">Home</a><a href="/signals">Source status</a><a href="/submit">Post a free bid invitation</a></footer>
</body></html>
`
}
const check=process.argv.includes('--check')
function publish(path,text){
 if(!check)return writeFileSync(path,text)
 if(readFileSync(path,'utf8')!==text)throw Error('Regenerate '+path)
}
if(!check)mkdirSync('public/trades',{recursive:true})
for(const guide of guides)publish('public/trades/'+guide.slug+'.html',render(guide))
const links=guides.map(t=>'<a href="/trades/'+t.slug+'">'+t.trade+'</a>').join('')
const home=readFileSync('public/index.html','utf8')
if(!home.includes('<!--trades-->'))throw Error('Missing trade navigation')
publish('public/index.html',home.replace(/<!--trades-->.*<!--end-trades-->/,'<!--trades-->'+links+'<!--end-trades-->'))
const sitemap=readFileSync('public/sitemap.xml','utf8').split('</urlset>')[0].split('\n').filter(line=>!line.includes('/trades/')&&!line.includes('/submit</loc>')&&line.trim()).join('\n')
publish('public/sitemap.xml',sitemap+'\n'+['/submit',...guides.map(t=>'/trades/'+t.slug)].map(path=>'<url><loc>https://terrivant.com'+path+'</loc></url>').join('\n')+'\n</urlset>\n')
