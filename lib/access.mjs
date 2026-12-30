// One opt-in, no-card trial per verified account. No Stripe customer is created.
const week=7*86400000
export function access(row,trial,now=Date.now()){
 const paid=row?.status==='active'&&Date.parse(row.expires_at)>now
 const start=trial?.start
 const valid=Number.isSafeInteger(start)&&start>0&&start<=now&&start+week>now
 return {paid,member:paid||valid,trialUsed:!!trial,trialEnds:valid&&!paid?new Date(start+week).toISOString():null}
}
export async function beginTrial({user,body,read,write,db,auth,send,err,onStarted,claim,choose,now=Date.now()}){
 if(!user?.email||user.passkey||user.owner||!auth())return err(403,'Sign in with a verified email and reload.')
 if(body?.confirm!==true)return err(422,'Confirm your trial first.')
 const key='trial/'+user.id
 const [previous,billing]=await Promise.all([read(key),db('billing_get',{user_id:user.id})])
 if(previous.value||billing?.subscription_id||access(billing,null,now).paid)return err(409,'This account has already used a trial or subscription.')
 const picks=choose?await choose(body):null
 if(choose&&(!Array.isArray(picks)||picks.length<2))return err(409,'No current trial selection fits. Try All cities or All trades. Your trial hasn’t started.')
 if(claim&&!await claim())return err(409,'A trial was already used with this mailbox or recently on this browser. Sign in to your original account.')
 const record={start:now,...(picks?{picks,trade:body.trade||'',city:body.city||''}:{})}
 // Only the signed-in, verified address may receive the one-day reminder.
 if(body.reminder===true)record.reminderEmail=user.email
 if(!await write(key,record,previous.revision))return err(409,'Refresh your account to check trial access.')
 const rights=access(billing,record,now)
 // Only the winner of the conditional write can schedule a welcome email.
 if(rights.trialEnds)onStarted?.({user,start:record.start,trialEnds:rights.trialEnds,...(picks?{trade:record.trade,city:record.city}:{})})
 return send(200,rights)
}
