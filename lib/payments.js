const {randomBytes}=require('node:crypto')
const env=process.env
const cents=x=>Math.round(x*100)
const money=n=>(n/100).toFixed(2)
function settings(){
 const mode=env.PAYMENT_MODE
 let fees={}
 try{for(const [c,f] of Object.entries(JSON.parse(env.SHIPPING_USD||'{}')))if(/^[A-Z]{2}$/.test(c)&&typeof f==='number'&&f>=0&&f<10000)fees[c]=cents(f)}catch{}
 const methods=[]
 if(['test','live'].includes(mode)&&/^https:\/\/[a-z0-9.-]+$/.test(env.STORE_ORIGIN)&&Object.keys(fees).length&&(!env.CONTEXT||env.CONTEXT==='production'||mode==='test')){
  if(env['LAHZA_'+mode.toUpperCase()+'_SECRET'])methods.push('card')
  if(env['PAYPAL_'+mode.toUpperCase()+'_ID']&&env['PAYPAL_'+mode.toUpperCase()+'_SECRET'])methods.push('paypal')
 }
 return {fees,methods,mode:methods.length?mode:'off'}
}
function quote(data,v,cfg){
 if(!cfg.methods.includes(v.method)||!Array.isArray(v.lines)||!v.lines.length||v.lines.length>40)throw Error('bad data')
 const contact={}
 for(const k of ['name','email','phone','address','city','country','postal']){
  let t=v.contact?.[k]
  if(typeof t!=='string'||t.length>180||(!t.trim()&&k!=='postal')||/[<>\x00-\x1f]/.test(t)) throw Error('bad data')
  contact[k]=t.trim()
 }
 if(!Object.hasOwn(cfg.fees,contact.country)||!/^\S+@[^@\s]+\.[^@\s]+$/.test(contact.email)||!/^\+?[0-9 ()-]{6,25}$/.test(contact.phone))throw Error('bad data')
 let amount=cfg.fees[contact.country]
 const seen=new Set()
 const items=v.lines.map(l=>{
  const x=data.items.find(i=>i.id===l?.id&&!i.hidden)
  if(!x||(cfg.mode==='live'&&!x.confirmed)||!Number.isFinite(x.rates?.US)||x.rates.US<=0||!Number.isInteger(l.qty)||l.qty<1||l.qty>10)throw Error('bad data')
  const opts=x.variants||[]
  if((opts.length?!opts.includes(l.variant):l.variant!=='')||(!opts.length&&['T-Shirts','Hoodies'].includes(x.category)))throw Error('bad data')
  const key=x.id+'|'+l.variant
  if(seen.has(key))throw Error('bad data')
  seen.add(key)
  const unit=cents(x.rates.US)
  amount+=unit*l.qty
  return {id:x.id,name:x.n,qty:l.qty,variant:l.variant,unit}
 })
 if(!Number.isSafeInteger(amount)||amount<=0||amount>99999999||amount!==v.amount)throw Error('bad data')
 return {amount,details:{contact,items,shipping:cfg.fees[contact.country]}}
}
async function json(url,init){
 const r=await fetch(url,{...init,redirect:'error',signal:AbortSignal.timeout(7500)})
 if(!r.ok)throw Error('payment service')
 return r.json()
}
async function paypal(mode){
 const base=mode==='live'?'https://api-m.paypal.com':'https://api-m.sandbox.paypal.com'
 const key='PAYPAL_'+mode.toUpperCase()
 const auth=Buffer.from(env[key+'_ID']+':'+env[key+'_SECRET']).toString('base64')
 const token=await json(base+'/v1/oauth2/token',{method:'POST',headers:{Authorization:'Basic '+auth,'Content-Type':'application/x-www-form-urlencoded'},body:'grant_type=client_credentials'})
 if(!token.access_token)throw Error('provider authorization')
 return (path,body,id)=>json(base+'/v2/checkout/orders'+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token.access_token,'Content-Type':'application/json',Prefer:'return=representation',...(id?{'PayPal-Request-Id':id}:{})},body:body?JSON.stringify(body):undefined})
}
async function card(mode,path,body){
 const r=await json('https://api.lahza.io/transaction/'+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+env['LAHZA_'+mode.toUpperCase()+'_SECRET'],'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined})
 if(r.status!==true||!r.data)throw Error('payment service')
 return r.data
}
function approvedURL(s,allowed){
 const u=new URL(s)
 if(u.protocol!=='https:'||!allowed.includes(u.host)||u.username||u.password)throw Error('unexpected destination')
 return u.href
}
async function initialize(o){
 const {provider,amount,ref,mode,details}=o, base=env.STORE_ORIGIN+'/?receipt='+ref
 if(provider==='card'){
  const d=await card(mode,'initialize',{email:details.contact.email,amount,currency:'USD',reference:ref,callback_url:base})
  if(d.reference!==ref)throw Error('reference')
  return {remote:ref,url:approvedURL(d.authorization_url,['checkout.lahza.io'])}
 }
 const call=await paypal(mode)
 const d=await call('',{intent:'CAPTURE',purchase_units:[{reference_id:ref,custom_id:ref,amount:{currency_code:'USD',value:money(amount)}}],payment_source:{paypal:{experience_context:{return_url:base,cancel_url:env.STORE_ORIGIN+'/?cancel=1',user_action:'PAY_NOW',shipping_preference:'NO_SHIPPING'}}}},ref)
 if(typeof d.id!=='string'||!/^[A-Z0-9]{8,40}$/.test(d.id))throw Error('payment id')
 return {remote:d.id,url:approvedURL(d.links.find(l=>['payer-action','approve'].includes(l.rel))?.href,[mode==='test'?'www.sandbox.paypal.com':'www.paypal.com'])}
}
async function verified(o){
 const {mode,provider,amount,ref,remote_id:id}=o
 if(mode!==settings().mode||!settings().methods.includes(provider))return null
 if(provider==='card'){
  const d=await card(mode,'verify/'+ref)
  return d.status==='success'&&d.reference===ref&&d.amount===amount&&d.currency==='USD'&&d.domain===mode&&d.id?'card:'+mode+':'+d.id:null
 }
 const call=await paypal(mode), path='/'+id
 let d=await call(path)
 const unit=d.purchase_units?.[0]
 if(d.id!==id||d.purchase_units?.length!==1||unit.reference_id!==ref||unit.custom_id!==ref||unit.amount?.currency_code!=='USD'||unit.amount.value!==money(amount))return null
 if(d.status==='APPROVED')d=await call(path+'/capture',{},'cap-'+ref)
 const u=d.purchase_units?.[0],c=u?.payments?.captures?.[0]
 return d.status==='COMPLETED'&&d.id===id&&u.reference_id===ref&&u.payments.captures.length===1&&c.status==='COMPLETED'&&c.amount.currency_code==='USD'&&c.amount.value===money(amount)&&c.id?'paypal:'+mode+':'+c.id:null
}
async function payments(db,action,v,original){
 const cfg=settings()
 if(action==='options')return [200,cfg]
 if(action==='checkout'){
  if(!cfg.methods.length)return [503,{}]
  const data=(await db.query('select value->\'data\' as data from somoud.store where id=1')).rows[0].data||original
  const q=quote(data,v,cfg),ref=randomBytes(16).toString('hex')
  const order={...q,provider:v.method,ref,mode:cfg.mode}
  const count=await db.query("select count(*) n from somoud.orders where created>now()-interval '15 minutes' and details->'contact'->>'email'=$1",[q.details.contact.email])
  if(+count.rows[0].n>=6)return [429,{}]
  await db.query('insert into somoud.orders(ref,mode,provider,amount,details) values ($1,$2,$3,$4,$5)',[ref,cfg.mode,v.method,q.amount,JSON.stringify(q.details)])
  try{
   const {remote,url}=await initialize(order)
   await db.query('update somoud.orders set remote_id=$1 where ref=$2',[remote,ref])
   return [200,{url,ref}]
  }catch{
   await db.query("update somoud.orders set status='failed' where ref=$1",[ref])
   return [502,{}]
  }
 }
 const hook=action==='lahza-hook'
 const ref=hook?v.data?.reference:v.ref
 if(!/^[a-f0-9]{32}$/.test(ref)||typeof ref!=='string')return [400,{}]
 const o=(await db.query('select * from somoud.orders where ref=$1 for update',[ref])).rows[0]
 if(!o||hook&&o.provider!=='card')return [404,{}]
 if(o.status==='pending'&&o.remote_id){
  const tx=await verified(o)
  if(tx){
   await db.query("update somoud.orders set status='paid',paid_at=now(),payment_id=$1 where ref=$2 and status='pending'",[tx,ref])
   o.status='paid'
  }
 }
 return [200,{status:o.status,mode:o.mode}]
}
module.exports={settings,quote,initialize,verified,payments}

