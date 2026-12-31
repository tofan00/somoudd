const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto')
const {PGlite}=require('@electric-sql/pglite')
test('Admin access, recovery, checkout integrity and settlement',async t=>{
 const db=new PGlite()
 t.after(async()=>db.close())
 await db.exec('create role anon;create role authenticated;'+fs.readFileSync('setup.sql','utf8')+fs.readFileSync('orders.sql','utf8'))
 require('pg').Pool=class{connect(){return{query:(...p)=>db.query(...p),release(){}}}}
 const origin='https://example.org',email='admin@example.org',password=crypto.randomUUID()
 Object.assign(process.env,{STORE_ORIGIN:origin,SOMOUD_SETUP_CODE:crypto.randomBytes(32).toString('hex'),POSTGRES_URL:'postgres://localhost/local',RESEND_API_KEY:'mock',SOMOUD_FROM:email,PAYMENT_MODE:'test',LAHZA_TEST_SECRET:'mock',PAYPAL_TEST_ID:'mock',PAYPAL_TEST_SECRET:'mock',SHIPPING_USD:'{"PS":3}'})
 const handler=(await import('../netlify/functions/shop.mjs')).default
 let sid='',pin,reference,amount=7300,checks=0,pp,captures=0
 global.fetch=async (url,o)=>{
  const body=()=>JSON.parse(o.body)
  if(url.endsWith('/emails')){pin=body().text.match(/\d{6}/)[0];return Response.json({id:1})}
  if(url.endsWith('initialize')){reference=body().reference;assert.equal(body().amount,7300);return Response.json({status:true,data:{reference,authorization_url:'https://checkout.lahza.io/mock'}})}
  if(url.includes('/verify/')){checks++;return Response.json({status:true,data:{domain:'test',status:'success',id:1,reference,amount,currency:'USD'}})}
  if(url.endsWith('/token'))return Response.json({access_token:'mock'})
  if(url.endsWith('/orders')){pp={...body(),id:'MOCKORDER1',status:'APPROVED',links:[{rel:'payer-action',href:'https://www.sandbox.paypal.com/test'}]};return Response.json(pp)}
  if(url.endsWith('/capture')){pp.status='COMPLETED';captures++;pp.purchase_units[0].payments={captures:[{status:'COMPLETED',amount:pp.purchase_units[0].amount,id:'mock'}]}}
  if(url.includes('MOCKORDER1'))return Response.json(pp)
  throw Error('unexpected request')
 }
 async function api(action,payload,status=200,headers={}){
  const r=await handler(new Request(origin+'/api/'+action,{method:payload?'POST':'GET',headers:{cookie:sid,origin,'Content-Type':'application/json',...headers},body:JSON.stringify(payload)}))
  assert.equal(r.status,status,action+' status '+r.status)
  if(r.headers.get('set-cookie'))sid=r.headers.get('set-cookie').split(';')[0]
  return r.json()
 }
 await api('orders',{},401);await api('login',{email,password,code:'wrong'},401)
 await api('login',{email,password,code:process.env.SOMOUD_SETUP_CODE})
 const {items}=await api('shop');assert.equal(items.length,31)
 const edit={...items.find(i=>i.id===4972),revision:0,variants:['Black M'],reg:null}
 await api('save',edit);await api('save',edit,409)
 await api('forgot',{email});const old=sid
 await api('reset',{email,password,pin:'bad'},422)
 await api('reset',{email,password:password+'!',pin})
 sid=old;await api('shop',undefined,401);await api('reset',{email,password,pin},422)
 await api('login',{email,password:password+'!'})
 const payload={lines:[{id:4972,qty:1,variant:'Black M'}],amount:7300,method:'card',contact:{name:'Test',email,phone:'0000000',city:'Test',postal:'',address:'Test',country:'PS'}}
 await api('checkout',{...payload,amount:1},400)
 await api('checkout',{...payload,lines:[{id:4972,qty:1,variant:'Other'}]},400)
 await api('checkout',payload,403,{origin:'https://other.example.org'})
 const {quote,settings}=require('../lib/payments')
 assert.throws(()=>quote({items:[edit]},payload,{...settings(),mode:'live'}))
 const {ref}=await api('checkout',payload)
 amount=15;assert.equal((await api('verify',{ref})).status,'pending')
 amount=7300;const event={event:'charge.success',data:{reference:ref}}
 await api('lahza-hook',event,403)
 const signature=crypto.createHmac('sha256','mock').update(JSON.stringify(event)).digest('hex')
 await api('lahza-hook',event,200,{'x-lahza-signature':signature})
 assert.equal((await api('verify',{ref})).status,'paid');assert.equal(checks,2)
 await api('ship',{ref},409)
 const pay=await api('checkout',{...payload,method:'paypal'})
 for(let i=0;i<2;i++)assert.equal((await api('verify',{ref:pay.ref})).status,'paid')
 assert.equal(captures,1)
 assert.equal((await api('orders',{})).orders.length,2)
 await api('logout',{}); await api('orders',{},401)
})
