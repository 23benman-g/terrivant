// Server only. Never use a success redirect, an email match, or metadata as
// proof of payment. db must enforce unique customer IDs and compare-and-swap
// user_id + customer_id + version, including version=0 for first insert.
import {createHmac, timingSafeEqual} from 'node:crypto'

const version = '2026-12-16.endive'
const seconds = () => Math.floor(Date.now() / 1000)
const terminal = new Set(['canceled', 'incomplete_expired'])
const events = /^(customer\.subscription\.[\w_]+|customer\.deleted|checkout\.session\.(completed|async_payment_succeeded|async_payment_failed)|invoice\.(paid|payment_failed|payment_action_required|voided|marked_uncollectible))$/

function settings() {
  const {STRIPE_SECRET_KEY: key, STRIPE_WEBHOOK_SECRET: secret, STRIPE_PRICE_ID: price,
         APP_URL: site = 'https://terrivant.vercel.app', VERCEL_ENV} = process.env
  if (!/^(sk|rk)_(live|test)_[a-zA-Z0-9]{12,}$/.test(key) ||
      !/^whsec_[a-zA-Z0-9]{12,}$/.test(secret) || !/^price_[a-zA-Z0-9]+$/.test(price)) return null
  const live = key.includes('_live_')
  if ((VERCEL_ENV === 'production' && !live) || (VERCEL_ENV === 'preview' && live)) return null
  try {
    const url = new URL(site)
    if (url.protocol !== 'https:' || url.href !== url.origin + '/') return null
    const annual=process.env.STRIPE_ANNUAL_PRICE_ID
    return {key, secret, price, annual:/^price_[a-zA-Z0-9]+$/.test(annual||'')&&annual!==price?annual:null, live, origin: url.origin}
  } catch { return null }
}

export const annualReady = () => Boolean(settings()?.annual)
export const billingReady = () => Boolean(settings())

function validSignature(raw, header, secret) {
  if (!Buffer.isBuffer(raw) || !raw.length || raw.length > 1048576 || typeof header !== 'string') return false
  const parts = header.split(',').map(s => s.trim())
  const times = parts.filter(s => /^t=\d+$/.test(s))
  if (times.length !== 1) return false
  const timestamp = times[0].slice(2)
  const expected = createHmac('sha256', secret).update(timestamp + '.').update(raw).digest()
  const signed = parts.some(s => /^v1=[a-f0-9]{64}$/.test(s) &&
    timingSafeEqual(Buffer.from(s.slice(3), 'hex'), expected))
  return signed && Math.abs(seconds() - Number(timestamp)) <= 300
}

function stripeClient(cfg) {
  return async (path, fields, key) => {
    const headers = {Authorization: 'Bearer ' + cfg.key, 'Stripe-Version': version}
    if (key) headers['Idempotency-Key'] = key
    const response = await fetch('https://api.stripe.com/v1/' + path, {
      method: fields ? 'POST' : 'GET', headers, redirect: 'error', cache: 'no-store',
      body: fields ? new URLSearchParams(fields) : undefined, signal: AbortSignal.timeout(8000)
    })
    if (!response.ok) throw new Error('Stripe API rejected the request')
    return response.json()
  }
}

function intendedPrice(p, cfg) {
  const annual=!!cfg.annual&&p?.id===cfg.annual
  return (annual||p?.id === cfg.price) && p.livemode === cfg.live && p.currency === 'usd' &&
    p.type === 'recurring' && p.unit_amount === (annual?99000:9900) && p.billing_scheme === 'per_unit' &&
    !p.transform_quantity && p.recurring?.interval === (annual?'year':'month') &&
    p.recurring.interval_count === 1 && p.recurring.usage_type === 'licensed'
}

function validateRow(row, lookup) {
  if (!row?.user_id || !/^cus_[A-Za-z0-9]+$/.test(row.customer_id) ||
      !Number.isSafeInteger(row.version) || row.version < 1 ||
      (lookup.customer_id && row.customer_id !== lookup.customer_id) ||
      (lookup.user_id && row.user_id !== lookup.user_id)) throw new Error('Invalid billing binding')
  return row
}

async function bindCustomer(db, stripe, cfg, user) {
  const lookup = {user_id: user.id}
  const row = await db('billing_get', lookup)
  if (row) return validateRow(row, lookup)
  const customer = await stripe('customers', {
    email: user.email, 'metadata[terrivant_user]': user.id
  }, 'terrivant:customer:' + user.id)
  if (!/^cus_[A-Za-z0-9]+$/.test(customer.id) || customer.livemode !== cfg.live ||
      customer.metadata?.terrivant_user !== user.id) throw new Error('Invalid customer')
  await db('billing_put', {...lookup, customer_id: customer.id, subscription_id: null,
    status: 'none', expires_at: null, version: 0})
  // Another concurrent request may have inserted the binding first.
  return validateRow(await db('billing_get', lookup), lookup)
}

// Resolve the latest Stripe state for every webhook. If a newer handler
// committed during our network request, read both sources again before writing.
async function refresh(db, stripe, cfg, lookup, onPayment) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const row = await db('billing_get', lookup)
    if (!row) return null
    const {user_id, customer_id, version} = validateRow(row, lookup)
    const query = new URLSearchParams({customer: customer_id, status: 'all', limit: '100',
      'expand[]': 'data.latest_invoice'})
    const list = await stripe('subscriptions?' + query)
    if (!Array.isArray(list.data) || list.has_more || list.data.some(s =>
      s.customer !== customer_id || s.livemode !== cfg.live)) throw new Error('Unexpected subscription list')
    const ongoing = list.data.filter(s => !terminal.has(s.status))
    const sub = ongoing.find(s => s.status === 'active' && s.metadata?.terrivant_user === user_id)
      || ongoing[0] || list.data[0]
    let status = sub?.status || 'none'
    let expires_at = null
    if (sub?.status === 'active') {
      const item = sub.items?.data?.[0]
      const end = Math.min(item?.current_period_end, sub.cancel_at ?? Infinity)
      if (sub.metadata?.terrivant_user !== user_id || sub.items?.data?.length !== 1 ||
          sub.items.has_more || item.quantity !== 1 || sub.currency !== 'usd' ||
          !intendedPrice(item.price, cfg)) status = 'plan_mismatch'
      else if (sub.pause_collection) status = 'paused'
      else if (sub.latest_invoice?.status !== 'paid') status = 'payment_pending'
      else if (!Number.isSafeInteger(end) || end <= seconds()) status = 'expired'
      else expires_at = new Date(end * 1000).toISOString()
    }
    const result = await db('billing_put', {user_id, customer_id, version,
      subscription_id: sub?.id || null, status, expires_at})
    // Observe positive live payments only after validated access is persisted.
    // Nothing in this observer is used to make a billing decision.
    if (result?.ok && status === 'active' && cfg.live && sub.latest_invoice?.livemode === true &&
        sub.latest_invoice.currency === 'usd' && Number.isSafeInteger(sub.latest_invoice.amount_paid) &&
        sub.latest_invoice.amount_paid > 0) {
      try { onPayment?.(user_id) } catch { /* Reporting is best effort. */ }
    }
    if (result?.ok) return {active: status === 'active', status, expires_at,
      hasSubscription: ongoing.length > 0}
  }
  throw new Error('Billing state changed during reconciliation')
}

function hosted(session, customer, host) {
  if (session.customer !== customer || new URL(session.url).origin !== 'https://' + host)
    throw new Error('Invalid hosted session')
  return {url: session.url}
}

async function checkout(db, stripe, cfg, user, chosen) {
  const price = await stripe('prices/' + chosen)
  if (!price.active || price.id!==chosen || !intendedPrice(price, cfg)) throw new Error('Price configuration mismatch')
  const {customer_id: customer} = await bindCustomer(db, stripe, cfg, user)
  // Read sessions first. A session completing between these two reads is
  // either caught by the subscription check, or reused, never recreated.
  const sessions = await stripe('checkout/sessions?' + new URLSearchParams({customer, limit: '20'}))
  if (!Array.isArray(sessions.data)) throw new Error('Invalid session list')
  const state = await refresh(db, stripe, cfg, {customer_id: customer})
  if (!state) throw new Error('Missing customer binding')
  if (state.hasSubscription) return null
  const previous = sessions.data.find(s => s.customer === customer && s.mode === 'subscription')
  const open = sessions.data.find(s => s.status === 'open' && s.mode === 'subscription')
  const account = cfg.origin + '/account'
  let session
  if (open) {
    if (!/^cs_[a-zA-Z0-9_]+$/.test(open.id) || open.customer !== customer)
      throw new Error('Invalid open session')
    session = await stripe('checkout/sessions/' + open.id)
    if(session.metadata?.terrivant_price!==chosen)return {pending:true}
  } else {
    if (previous?.status === 'complete' && previous.created > seconds() - 120)
      throw new Error('Payment is settling')
    session = await stripe('checkout/sessions', {
      mode: 'subscription', customer, client_reference_id: user.id, currency: 'usd',
      'line_items[0][price]': chosen, 'line_items[0][quantity]': '1',
      'metadata[terrivant_price]': chosen, 'subscription_data[metadata][terrivant_user]': user.id,
      'managed_payments[enabled]':'false', 'automatic_tax[enabled]': 'true', 'customer_update[address]':'auto',
      billing_address_collection:'required', 'adaptive_pricing[enabled]': 'false',
      'subscription_data[billing_mode][type]':'flexible',
      success_url: account + '?success=1', cancel_url: account + '?cancelled=1'
    }, ['terrivant', 'checkout', customer, previous?.id || 'first'].join(':'))
  }
  if (session.status !== 'open' || session.mode !== 'subscription' ||
      session.client_reference_id !== user.id || session.metadata?.terrivant_price !== chosen ||
      session.livemode !== cfg.live) throw new Error('Checkout session is unavailable')
  return hosted(session, customer, 'checkout.stripe.com')
}

export async function billing(req, res, {user, db, raw, onPayment}) {
  const send = (code, data) => {
    res.statusCode = code
    res.setHeader('Cache-Control', 'private, no-store')
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    return res.end(JSON.stringify(data))
  }
  if (req.method !== 'POST') return send(405, {error: 'POST required.'})
  const action = req.query?.action || new URL(req.url||'/', 'https://terrivant.com').pathname.split('/').pop()
  const cfg = settings()
  if (!cfg) return send(503, {error: 'Subscription billing is not available yet.'})
  const stripe = stripeClient(cfg)
  try {
    if (action === 'webhook') {
      if (!validSignature(raw, req.headers['stripe-signature'], cfg.secret))
        return send(400, {error: 'Invalid signature.'})
      let evt
      try { evt = JSON.parse(raw.toString('utf8')) } catch { return send(400, {error: 'Invalid payload.'}) }
      if (evt?.object !== 'event' || evt.livemode !== cfg.live || evt.account)
        return send(400, {error: 'Incorrect event context.'})
      if (events.test(evt.type)) {
        const obj = evt.data?.object
        const customer_id = evt.type === 'customer.deleted' ? obj?.id : obj?.customer
        if (/^cus_[a-zA-Z0-9]+$/.test(customer_id)) await refresh(db, stripe, cfg, {customer_id}, onPayment)
      }
      return send(200, {received: true})
    }
    if (!user?.id || !user.email) return send(401, {error: 'Sign in to manage your subscription.'})
    if (req.headers.origin !== cfg.origin) return send(403, {error: 'Open your account on the main site.'})
    if (action === 'checkout') {
      const plan=raw?.length?JSON.parse(raw.toString()).plan:undefined
      if(plan!==undefined&&plan!=='month'&&plan!=='year')return send(422,{error:'Select a billing interval.'})
      if(plan==='year'&&!cfg.annual)return send(422,{error:'Annual checkout is not yet available.'})
      const result = await checkout(db, stripe, cfg, user,plan==='year'?cfg.annual:cfg.price)
      if(result?.pending)return send(409,{error:'A checkout is already open for the other plan. Finish it or wait for it to expire.'})
      return result ? send(200, result) : send(409, {error: 'You already have a subscription. Use Manage billing.'})
    }
    const lookup = {user_id: user.id}
    if (action === 'portal') {
      const row = await db('billing_get', lookup)
      if (!row) return send(404, {error: 'No billing account yet.'})
      const {customer_id: customer} = validateRow(row, lookup)
      const session = await stripe('billing_portal/sessions', {customer, return_url: cfg.origin + '/account?manage=1'})
      return send(200, hosted(session, customer, 'billing.stripe.com'))
    }
    if (action === 'sync') {
      const current = await refresh(db, stripe, cfg, lookup, onPayment)
      return send(200, {active: current?.active || false, status: current?.status || 'none',
        expires_at: current?.expires_at || null})
    }
    return send(404, {error: 'Unknown billing action.'})
  } catch {
    // Return a non-2xx response so Stripe retries transient delivery failures.
    return send(503, {error: 'Billing could not be confirmed. Please try again shortly.'})
  }
}

// Sandbox receipts are intentionally separate from the entitlement store.
export function testReceipt(raw,header){
 const secret=process.env.TV_SANDBOX_WEBHOOK
 if(!secret||!validSignature(raw,header,secret))return null
 const event=JSON.parse(raw.toString('utf8'))
 if(event.livemode!==false||event.account||event.object!=='event'||!events.test(event.type)||
   !/^evt_[A-Za-z0-9]+$/.test(event.id)||!Number.isSafeInteger(event.created))return null
 const data=event.data?.object
 if(!data||data.livemode!==false)return null
 return {id:event.id,type:event.type,created:event.created,receivedAt:new Date().toISOString()}
}

export function sandboxReady(){
 return /^(rk|sk)_test_[A-Za-z0-9_]{12,}$/.test(process.env.STRIPE_SANDBOX_KEY||'') &&
   /^price_[A-Za-z0-9]+$/.test(process.env.TV_SANDBOX_PRICE||'')
}
export async function sandboxCheckout(user,operation){
 if(!user?.owner||!sandboxReady()||!/^[-a-z0-9]{16,64}$/.test(operation||''))throw Error('Owner sandbox only')
 const cfg={key:process.env.STRIPE_SANDBOX_KEY,price:process.env.TV_SANDBOX_PRICE,live:false}
 const stripe=stripeClient(cfg)
 const plan=await stripe('prices/'+cfg.price)
 if(!plan?.active||!intendedPrice(plan,cfg)||plan.tax_behavior!=='exclusive')throw Error('Unexpected test price')
 const site='https://terrivant.vercel.app/account?sandbox='
 const session=await stripe('checkout/sessions',{
  mode:'subscription',currency:'usd',billing_address_collection:'required',
  'line_items[0][price]':cfg.price,'line_items[0][quantity]':'1',
  'automatic_tax[enabled]':'true','adaptive_pricing[enabled]':'false',
  'managed_payments[enabled]':'false','subscription_data[billing_mode][type]':'flexible',
  'metadata[environment]':'sandbox','metadata[plan]':'terrivant_professional',
  success_url:site+'success',cancel_url:site+'cancelled'
 },'terrivant:sandbox:'+operation)
 if(session.livemode!==false||session.status!=='open'||session.amount_subtotal!==9900||
   session.mode!=='subscription'||!session.automatic_tax?.enabled||!session.id?.startsWith('cs_test_')||
   new URL(session.url).origin!=='https://checkout.stripe.com')throw Error('Unexpected checkout')
 return {url:session.url}
}
