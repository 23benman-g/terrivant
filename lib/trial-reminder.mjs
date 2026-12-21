import {createHash} from 'node:crypto'
import {list} from '@vercel/blob'
import {access} from './access.mjs'
import {mailReady} from './digest.mjs'
import {billingReady} from './billing.mjs'
import {escape,font,mailHeader,mailButton,mailEnd,small} from './mail-layout.mjs'
import {read,write,db,mac,supabaseReady} from './store.mjs'

const day=86400000
const zone='America/Los_Angeles'
const issue=new Intl.DateTimeFormat('en-US',{timeZone:zone,dateStyle:'long'})
const expiry=new Intl.DateTimeFormat('en-US',{timeZone:zone,month:'long',day:'numeric',
  year:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'})

function reminderMessage(site,trialEnds,checkout,sample){
  const end=Date.parse(trialEnds)
  const ends=expiry.format(end)
  const plan=new URL('/account#professional',site).href
  const saved=new URL('/find-work?view=saved',site).href
  const heading='Your trial ends soon'
  const subject=(sample?'[Test] ':'')+'Your Terrivant trial ends soon'
  const intro='You’re in the final 24 hours of your seven-day Professional trial.'
  const terms='You won’t be charged automatically. Without a subscription, you’ll return to the free preview.'
  const tip='Check My Bids for new addenda and revised quote deadlines on the jobs you’re pricing.'
  const benefit='Subscribe to keep your morning bid alerts, track deadline changes and reach the contractors requesting quotes for your trade.'
  const action=checkout?'Review plan and subscribe':'View the Professional plan'
  const pricing='Professional · $99/month'
  const termsPlan=checkout?'Billing starts when you subscribe and renews monthly until you cancel. Applicable tax is shown at checkout.':'Paid signups aren’t open yet.'
  const notice=sample?'Test email only. The end date is an example. Your account hasn’t changed.':''
  const preview=sample?notice:'Professional access ends '+ends+'. No automatic charge.'
  const text=[notice,heading,intro,'Trial ends '+ends,terms,tip,'Review My Bids\n'+saved,
    pricing,benefit,action+'\n'+plan,termsPlan,'Terrivant Commercial Intelligence'].filter(Boolean).join('\n\n')
  const html=mailHeader({site,title:subject,preview,date:issue.format(end-day),
    label:sample?'Preview · One day left':'Professional · One day left',heading})+
    '<tr><td class="side" style="padding:24px 34px 23px;'+font+'color:#183f42">'+
    (sample?'<p style="margin:0 0 14px;font-size:14px;line-height:21px;color:#246d71">'+notice+'</p>':'')+
    '<p style="margin:0 0 17px;font-size:17px;line-height:25px">'+intro+'</p>'+
    '<div style="padding-left:15px;border-left:3px solid #5ab8bc"><div style="'+small+'">Trial ends</div>'+
    '<div style="font-size:18px;line-height:26px;font-weight:600;margin:3px 0">'+escape(ends)+'</div></div>'+
    '<p style="font-size:16px;line-height:24px;margin:14px 0 20px;color:#42585a">'+terms+'</p>'+
    '<div style="padding-top:19px;border-top:1px solid #d9e4e4;font-size:16px;line-height:24px;color:#42585a">'+tip+'</div>'+
    '<a style="display:inline-block;margin-top:9px;color:#205c60;font-weight:600;line-height:24px;text-decoration:underline" href="'+escape(saved)+'">Review My Bids</a></td></tr>'+
    '<tr><td class="side" bgcolor="#e8f6f5" style="padding:23px 34px;background-color:#e8f6f5;'+font+'color:#183f42">'+
    '<h2 style="font-size:20px;line-height:27px;font-weight:600;margin:0 0 8px">'+pricing+'</h2>'+
    '<p style="margin:0 0 17px;font-size:16px;line-height:24px">'+benefit+'</p>'+
    mailButton(plan,action)+
    '<p style="margin:12px 0 0;font-size:14px;line-height:21px;color:#42585a">'+termsPlan+'</p></td></tr>'+
    '<tr><td class="side" bgcolor="#f2f7f7" style="padding:20px 34px;'+font+'font-size:14px;line-height:21px;background-color:#f2f7f7;color:#205c60">'+
    '<strong>Terrivant Commercial Intelligence</strong>'+mailEnd
  return {subject,text,html}
}

export async function sendTrialReminder({id,email,trialEnds,sample=false}){
  if(!mailReady())throw Error('Email unavailable')
  const key=createHash('sha256').update(JSON.stringify([id,trialEnds,sample])).digest('hex')
  const message=reminderMessage(process.env.APP_URL||'https://terrivant.vercel.app',trialEnds,billingReady(),sample)
  const res=await fetch('https://api.resend.com/emails',{method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
    headers:{'Content-Type':'application/json',Authorization:'Bearer '+process.env.RESEND_API_KEY,
      'Idempotency-Key':'terrivant/trial-day/'+key},
    body:JSON.stringify({from:process.env.ALERT_FROM,to:[email],...message})})
  if(!res.ok||!(await res.json())?.id)throw Error('Reminder delivery failed')
  return true
}

// Trial records are immutable until the reminder address is cleared. Use upload
// times to avoid opening unrelated records. The stored start controls eligibility.
async function* candidates(now){
  let cursor
  do{
    const page=await list({prefix:'v1/trial/',cursor,limit:500})
    for(const item of page.blobs){
      const id=item.pathname.match(/^v1\/trial\/([a-f0-9]{64})\.json$/)?.[1]
      const age=now-item.uploadedAt.getTime()
      if(id&&age>=6*day-600000&&age<8*day)yield id
    }
    cursor=page.cursor
  }while(cursor)
}

export async function checkTrial(id,{clock=Date.now,get=read,put=write,billing=db,deliver=sendTrialReminder}={}){
  const key='trial/'+id
  const row=await get(key)
  const {start,reminderEmail:email}=row.value||{}
  if(!email||!Number.isSafeInteger(start)||start<=0||id!==mac('address/'+email))return 'skipped'
  const clear=async()=>{
    // Keep the original start so this account cannot restart the trial.
    if(!await put(key,{start},row.revision))throw Error('Trial changed')
  }
  const now=clock(),{trialEnds}=access(null,row.value,now)
  if(!trialEnds){
    if(now>=start)await clear()
    return 'skipped'
  }
  const end=Date.parse(trialEnds)
  if(end-now>day)return 'skipped'
  // A short conditional lease excludes overlapping runs. If delivery fails,
  // the next scheduled run retries with the same provider idempotency key.
  const lock='trial-notice/'+id
  const prev=await get(lock)
  if(prev.value?.sent||prev.value?.at>now-600000)return 'skipped'
  if(!await put(lock,{at:now},prev.revision))return 'skipped'
  const subscription=await billing('billing_get',{user_id:id})
  if(subscription?.subscription_id||subscription?.status&&subscription.status!=='none'||clock()>=end){
    await clear()
    return 'skipped'
  }
  await deliver({id,email,trialEnds})
  const lease=await get(lock)
  if(lease.value?.at===now)await put(lock,{at:now,sent:true},lease.revision)
  await clear()
  return 'sent'
}

export async function trialReminders(){
  if(supabaseReady())throw Error('Trial reminders require the configured private Blob store')
  const result={configured:mailReady(),sent:0,skipped:0,failed:0}
  if(!result.configured)return result
  const began=Date.now()
  for await(const id of candidates(began)){
    if(Date.now()-began>40000){result.partial=true;break}
    try{result[await checkTrial(id)]++}catch{result.failed++}
  }
  return result
}
