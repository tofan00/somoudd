const {payments,settings}=require('../lib/payments')
const {Pool}=require('pg')
const crypto=require('node:crypto')
const {original,available,update,token}=require('../lib/catalog')
const digest=s=>crypto.createHash('sha256').update(s).digest('hex')
const equal=(a,b)=>crypto.timingSafeEqual(Buffer.from(digest(a)),Buffer.from(digest(b)))
const hash=(pw,salt)=>crypto.scryptSync(pw,salt,64).toString('hex')
const env=process.env
let pool
function database(){
 if(pool)return pool
 const url=new URL(env.POSTGRES_URL||env.DATABASE_URL)
 url.search=''
 pool=new Pool({connectionString:url.href,ssl:{rejectUnauthorized:true},max:2,connectionTimeoutMillis:8000,idleTimeoutMillis:5000,allowExitOnIdle:true})
 return pool
}
const initial={items:original,revision:0}
const ok={ok:true}
async function dispatch(db,action,v,sid,photo){
 if(['options','checkout','verify','lahza-hook'].includes(action))return payments(db,action,v,initial)
 const result=await db.query('select value from somoud.store where id=1'+(action==='catalog'||action==='shop'?'':' for update'))
 const state=result.rows[0].value
 const data=state.data||initial
 const now=Date.now(),acc=state.account
 const logged=!!acc&&!!sid&&state.sessions?.[digest(sid)]>now
 const mail=!!(env.RESEND_API_KEY&&env.SOMOUD_FROM)
 const email=typeof v.email==='string'?v.email.trim().toLowerCase():''
 const valid=typeof v.password==='string'&&v.password.length>=12&&v.password.length<=128
 if(action==='catalog')return [200,'const catalog='+JSON.stringify(data.items.filter(i=>!i.hidden)),'application/javascript']
 if(action==='shop'){
  if(!acc&&(!env.SOMOUD_SETUP_CODE||env.SOMOUD_SETUP_CODE.length<32))return [503,{}]
  return logged?[200,{...data,available,email:acc.email,managed:true,mailReady:mail}]:[401,{setup:!acc,bind:false}]
 }
 if(action==='image'){
  if(!/^upload-[a-f0-9]{64}\.(jpeg|webp|png)$/.test(photo))return [404,{}]
  const row=(await db.query('select bytes from somoud.images where name=$1',[photo])).rows[0]
  return row?[200,row.bytes,'image/'+photo.split('.').pop()]:[404,{}]
 }
 const persist=async(status=200,session)=>{
  await db.query('update somoud.store set value=$1 where id=1',[JSON.stringify(state)])
  return [status,status===200?ok:{},null,session]
 }
 if(action==='login'){
  state.attempts=(state.attempts||[]).filter(t=>now-t<60000)
  if(state.attempts.length>=8)return [429,{}]
  state.attempts.push(now)
  if(!valid||email.length>254||!/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(email))return persist(401)
  if(!acc){
   const setup=env.SOMOUD_SETUP_CODE
   if(!setup||setup.length<32||!equal(String(v.code),setup))return persist(401)
   const salt=token()
   state.account={email,salt,hash:hash(v.password,salt)}
  }else if(!equal(hash(v.password,acc.salt),acc.hash)||acc.email!==email)return persist(401)
  state.attempts=[]
  const key=token()
  state.sessions=Object.fromEntries(Object.entries(state.sessions||{}).filter(([,end])=>end>now).slice(-7))
  state.sessions[digest(key)]=now+28800000
  return persist(200,key)
 }
 if(action==='forgot'){
  if(!mail)return [503,{}]
  state.sent=(state.sent||[]).filter(t=>now-t<3600000)
  if(!acc||acc.email!==email||state.sent.length>=5||now-state.sent.at(-1)<60000)return [200,ok]
  const pin=String(crypto.randomInt(1000000)).padStart(6,'0')
  const resp=await fetch('https://api.resend.com/emails',{method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json'},body:JSON.stringify({from:'Somoud <'+env.SOMOUD_FROM+'>',to:[acc.email],subject:'استعادة كلمة مرور صمود',text:'رمز التحقق الخاص بك\n'+pin+'\nصالح لعشر دقائق. لا تشاركه مع أحد.'})})
  if(!resp.ok||!(await resp.json()).id)return [502,{}]
  state.sent.push(now)
  state.reset={value:hash(pin,acc.salt),end:now+600000,left:5}
  return persist()
 }
 if(action==='reset'){
  const p=state.reset
  if(!p||p.end<=now||!acc||typeof v.pin!=='string'||v.pin.length>12)return [422,{}]
  if(!valid||email!==acc.email||!equal(hash(String(v.pin),acc.salt),p.value)){
   if(--p.left<=0)delete state.reset
   return persist(422)
  }
  const salt=token()
  state.account={email,salt,hash:hash(v.password,salt)}
  delete state.reset
  state.sessions={};state.attempts=[]
  return persist(200,'')
 }
 if(!logged)return [401,{}]
 if(action==='logout'){delete state.sessions[digest(sid)];return persist(200,'')}
 if(action==='orders'){
  const offset=Number.isSafeInteger(v.offset)&&v.offset>0?v.offset:0
  const list=await db.query("select ref,created,mode,provider,amount,details,status from somoud.orders order by created desc limit 25 offset $1",[offset])
  return [200,{orders:list.rows,mode:settings().mode}]
 }
 if(action==='ship'){
  const r=await db.query("update somoud.orders set status='shipped' where status='paid' and mode='live' and ref=$1",[v.ref])
  return [r.rowCount===1?200:409,{}]
 }
 if(action==='save'){
  if(data.revision!==v.revision)return [409,{}]
  state.data=await update(v,data,db)
  return persist()
 }
 return [404,{}]
}
module.exports=async(req,res)=>{
 const {action,photo}=req.query
 const send=([status,value,mime,cookie])=>{
  res.setHeader('Cache-Control','private, no-store')
  res.setHeader('Content-Type',(mime||'application/json')+(mime?.startsWith('image/')?'':'; charset=utf-8'))
  if(cookie!==undefined)res.setHeader('Set-Cookie','__Host-somoud='+cookie+'; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age='+(cookie?28800:0))
  res.statusCode=status
  res.end(mime?value:JSON.stringify(value))
 }
 const get=['catalog','shop','image','options'].includes(action)
 if(!get&&!['login','logout','save','forgot','reset','checkout','verify','orders','ship','lahza-hook'].includes(action))return send([404,{}])
 if(req.method!==(get?'GET':'POST'))return send([405,{}])
 if(action==='lahza-hook'){
  const sig=req.headers['x-lahza-signature'],secret=env['LAHZA_'+String(env.PAYMENT_MODE).toUpperCase()+'_SECRET']
  if(!secret||typeof sig!=='string'||!req.rawBody||!equal(sig,crypto.createHmac('sha256',secret).update(req.rawBody).digest('hex')))return send([403,{}])
  if(req.body?.event!=='charge.success')return send([200,ok])
 }
 if(action==='checkout'&&(!env.STORE_ORIGIN||req.headers.origin!==env.STORE_ORIGIN))return send([403,{}])
 if(!get&&action!=='lahza-hook'&&(req.headers.origin!=='https://'+req.headers.host||req.headers['content-type']!=='application/json'))return send([403,{}])
 if(!env.POSTGRES_URL&&!env.DATABASE_URL)return send(action==='options'?[200,{mode:'off',methods:[],fees:{}}]:action==='catalog'?[200,'const catalog='+JSON.stringify(original),'application/javascript']:[503,{}])
 let db
 try{
  const sid=req.headers.cookie?.match(/(?:^|; )__Host-somoud=([a-f0-9]{64})/)?.[1]
  db=await database().connect()
  await db.query('begin')
  const reply=await dispatch(db,action,req.body||{},sid,photo)
  await db.query('commit')
  return send(reply)
 }catch(e){
  if(db)await db.query('rollback').catch(()=>{})
  if(e.message!=='bad data')console.error('Somoud API',e.code||e.name)
  return send([e.message==='bad data'||e instanceof TypeError?400:503,{}])
 }finally{db?.release()}
}
