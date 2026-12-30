import {trialLimit} from './trial.mjs'
import {createHash} from 'node:crypto'
import {setTimeout as pause} from 'node:timers/promises'
import {mailReady} from './digest.mjs'
import {escape,font,mailHeader,mailButton,mailEnd,small} from './mail-layout.mjs'

const zone='America/Los_Angeles'
const issue=new Intl.DateTimeFormat('en-US',{timeZone:zone,dateStyle:'long'})
const expiry=new Intl.DateTimeFormat('en-US',{timeZone:zone,month:'long',day:'numeric',
  year:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'})

function welcomeMessage(site,start,trialEnds,sample,trade,city){
  const url=new URL('/find-work?view=all',site)
  if(!sample){
    url.searchParams.set('from','trial')
    if(trade)url.searchParams.set('trade',trade)
    if(city)url.searchParams.set('city',city)
  }
  const work=url.href
  const alerts=new URL('/account#filters',site).href
  const ends=expiry.format(new Date(trialEnds))
  const heading='Welcome to Terrivant'
  const subject=(sample?'[Test] ':'')+heading+' — your 7-day trial'
  const preview=sample?'Preview only. Your account has not changed.':'Your seven-day trial is active. Explore a selection of East Bay projects.'
  const intro='For the next seven days, explore up to '+trialLimit+' East Bay projects. Check the bid documents, find a contact and save the jobs that fit your crew. Professional unlocks the full catalog.'
  const cta='Find work in the East Bay'
  const tip='A contractor may need your quote before the public bid date. Check the original notice before you price the job.'
  const save='Select “Save” on a project to keep it in My Bids.'
  const digest='Choose your city and trade to get updates on matching trial projects between 7 and 8 a.m. Pacific.'
  const endLabel=sample?'Example trial end':'Your trial ends'
  const terms='Your trial ends automatically. You won’t be charged.'
  const note=sample?'Test email only. No trial was started or changed.':''
  const text=[note,heading,intro,cta+'\n'+work,save,tip,digest,'Set up daily alerts\n'+alerts,
    endLabel+' · '+ends,terms,'Terrivant Commercial Intelligence'].filter(Boolean).join('\n\n')
  const html=mailHeader({site,title:heading,preview,date:issue.format(start),
    label:sample?'Preview · 7-day trial':'Professional · 7-day trial',heading})+
    '<tr><td class="side" style="padding:24px 34px 26px;'+font+'color:#183f42">'+
    (sample?'<p style="margin:0 0 12px;font-size:14px;line-height:21px;color:#246d71">'+note+'</p>':'')+
    '<p style="margin:0 0 19px;font-size:17px;line-height:26px">'+intro+'</p>'+
    mailButton(work,cta)+
    '<p style="margin:12px 0 0;text-align:center;font-size:14px;line-height:21px;color:#526669">'+save+'</p>'+
    '<div style="margin:23px 0 0;border-top:1px solid #d9e4e4;padding-top:21px">'+
    '<h2 style="margin:0 0 6px;font-size:19px;line-height:25px;color:#183f42">Check the quote deadline</h2>'+
    '<p style="margin:0 0 18px;color:#42585a;font-size:16px;line-height:24px">'+tip+'</p>'+
    '<h2 style="margin:0 0 6px;font-size:19px;line-height:25px;color:#183f42">Get a morning brief</h2>'+
    '<p style="margin:0 0 7px;color:#42585a;font-size:16px;line-height:24px">'+digest+'</p>'+
    '<a href="'+escape(alerts)+'" style="color:#205c60;font-size:16px;font-weight:600;line-height:24px;text-decoration:underline;display:inline-block;padding:5px 0">Set up daily alerts</a></div></td></tr>'+
    '<tr><td class="side" bgcolor="#e8f6f5" style="padding:19px 34px;background-color:#e8f6f5;'+font+'">'+
    '<div style="'+small+'">'+endLabel+'</div>'+
    '<p style="font-size:17px;font-weight:600;line-height:25px;color:#183f42;margin:4px 0">'+escape(ends)+'</p>'+
    '<div style="font-size:15px;line-height:22px;color:#42585a">'+terms+'</div></td></tr>'+
    '<tr><td class="side" bgcolor="#f2f7f7" style="padding:20px 34px;'+font+'font-size:14px;line-height:21px;background-color:#f2f7f7;color:#205c60">'+
    '<strong>Terrivant Commercial Intelligence</strong>'+mailEnd
  return {subject,text,html}
}

// A retry keeps the exact same payload and key, even after an ambiguous timeout.
export async function sendWelcome({user,start,trialEnds,sample=false,trade='',city=''}){
  if(!mailReady()||!user?.id||!user.email||!trialEnds)throw Error('Welcome delivery unavailable')
  const site=process.env.APP_URL||'https://terrivant.vercel.app'
  const body=JSON.stringify({from:process.env.ALERT_FROM,to:[user.email],...welcomeMessage(site,start,trialEnds,sample,trade,city)})
  const key=createHash('sha256').update(JSON.stringify([user.id,start,sample])).digest('hex')
  for(let attempt=0;attempt<3;attempt++){
    if(attempt)await pause(attempt*1000)
    try{
      const response=await fetch('https://api.resend.com/emails',{method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
        headers:{'Content-Type':'application/json',Authorization:'Bearer '+process.env.RESEND_API_KEY,
          'Idempotency-Key':'terrivant/trial-welcome/'+key},body})
      if(response.ok&&(await response.json())?.id)return true
      if(response.status<500&&![408,429].includes(response.status))break
    }catch{ /* Do not log credentials, contact details or provider response bodies. */ }
  }
  throw Error('Welcome delivery failed')
}
