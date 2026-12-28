const usd=n=>'$'+(n/100).toFixed(2)+' USD'
let bag=[]
try{
 const b=JSON.parse(localStorage.getItem('somoud-bag'))
 if(Array.isArray(b))bag=b.filter(l=>find(l?.id)&&typeof l.variant==='string'&&Number.isInteger(l.qty)&&l.qty>0&&l.qty<=10).slice(0,40)
}catch{}
function keepBag(){
 localStorage.setItem('somoud-bag',JSON.stringify(bag))
 const count=bag.reduce((n,l)=>n+l.qty,0)
 $('bagBtn').setAttribute('aria-label','Shopping bag, '+count+' items')
 $('bagBtn').dataset.count=count||''
}
function buyOptions(x){
 const target=$('bagActions'),opts=x.variants||[]
 if(!x.rates?.US||(!opts.length&&['T-Shirts','Hoodies'].includes(x.category))){
  target.textContent='Online ordering is not available for this item yet.'
  const b=document.createElement('button')
  b.className='cta dark';b.textContent=likes.includes(x.id)?'Saved to wishlist':'Save to wishlist'
  b.onclick=()=>{if(!likes.includes(x.id))favorite(x.id);saved()}
  target.append(b);return
 }
 const select=document.createElement('select')
 if(opts.length){
  select.ariaLabel='Available options'
  select.add(new Option('Select an option',''))
  opts.forEach(v=>select.add(new Option(v,v)))
  target.append(select)
 }
 const add=document.createElement('button')
 add.className='cta dark';add.textContent='Add to bag · '+usd(Math.round(x.rates.US*100))
 add.disabled=!!opts.length;select.onchange=()=>add.disabled=!select.value
 add.onclick=()=>{
  let variant=select.value||'',line=bag.find(l=>l.id===x.id&&l.variant===variant)
  if(line)line.qty=Math.min(10,line.qty+1)
  else if(bag.length<40)bag.push({id:x.id,variant,qty:1})
  else return showBag()
  keepBag();showBag()
 }
 target.append(add)
}
async function postShop(action,payload){
 const r=await fetch('/api/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)})
 if(!r.ok)throw Error(r.status===400?'Price or availability changed. Refresh and review your bag.':'Unable to confirm payment. Please check your order before trying again.')
 return r.json()
}
async function showBag(){
 closeMenus()
 panel('<h2>Shopping bag</h2><div id="lines"></div><div id="purchase"></div>')
 const area=$('purchase')
 if(!bag.length){area.innerHTML='<p>Your bag is empty.</p><button class="cta dark" onclick="shop(\'All\')">Browse collection</button>';return}
 let sum=0,valid=true
 bag.forEach((l,i)=>{
  const x=find(l.id),opts=x.variants||[],price=x.rates?.US
  const ok=price&&(opts.length?opts.includes(l.variant):!l.variant&&!['Hoodies','T-Shirts'].includes(x.category))
  const n=ok?Math.round(price*100)*l.qty:0
  if(!ok)valid=false
  sum+=n
  const el=document.createElement('div');el.className='bagLine'
  el.innerHTML='<img alt=""><div><b></b><small></small><div><button aria-label="Decrease quantity">−</button><span></span><button aria-label="Increase quantity">+</button><button class="discard">Remove</button></div></div><strong></strong>'
  el.querySelector('img').src=x.pics[0];el.querySelector('b').textContent=title(x)
  el.querySelector('small').textContent=l.variant;el.querySelector('span').textContent=l.qty
  el.querySelector('strong').textContent=ok?usd(n):'Unavailable'
  const [less,more,remove]=el.querySelectorAll('button')
  less.disabled=l.qty===1;more.disabled=l.qty===10
  function change(d){if(d)l.qty+=d;else bag.splice(i,1);keepBag();showBag()}
  less.onclick=()=>change(-1);more.onclick=()=>change(1);remove.onclick=()=>change(0)
  $('lines').append(el)
 })
 if(!valid){area.textContent='Please remove unavailable items to continue.';return}
 area.innerHTML='<p>Subtotal · '+usd(sum)+'</p><div role="status">Checking payment options…</div>'
 let cfg
 try{const r=await fetch('/api/options');if(!r.ok)throw Error();cfg=await r.json()}catch{area.lastChild.textContent='Checkout is temporarily unavailable.';return}
 if(!cfg.methods?.length){area.lastChild.textContent='Checkout is not open yet. Your bag is saved on this device.';return}
 if(cfg.mode==='live'&&bag.some(l=>!find(l.id).confirmed)){area.lastChild.textContent='Some items are awaiting stock confirmation. Remove them to continue.';bag.forEach((l,i)=>{if(!find(l.id).confirmed)$('lines').children[i].querySelector('strong').textContent='Awaiting stock'});return}
 area.lastChild.remove()
 const form=document.createElement('form');form.className='shipping'
 form.innerHTML='<h3>Shipping details</h3><label>Full name<input name="name" autocomplete="name" required maxlength="150"></label><label>Email<input name="email" autocomplete="email" type="email" required maxlength="180"></label><label>Phone<input name="phone" autocomplete="tel" type="tel" required maxlength="25"></label><label>Country<select name="country" autocomplete="country" required></select></label><label class="wide">Street and building<input name="address" autocomplete="street-address" required maxlength="180"></label><label>City<input name="city" autocomplete="address-level2" required maxlength="120"></label><label>Postal code<input name="postal" autocomplete="postal-code" maxlength="24"></label><div class="wide"><b id="quote"></b><p id="gateway"></p><div id="methods"></div><p id="paymentError" role="alert"></p></div>'
 area.append(form)
 const dest=form.elements.country,names=new Intl.DisplayNames(['en'],{type:'region'})
 for(const c of Object.keys(cfg.fees))dest.add(new Option(names.of(c),c))
 const total=()=>sum+cfg.fees[dest.value]
 dest.onchange=()=>$('quote').textContent='Shipping '+usd(cfg.fees[dest.value])+' · Total '+usd(total())
 dest.onchange()
 $('gateway').textContent=cfg.mode==='test'?'Test checkout only. Use test details. No real orders.':'Complete payment on the secure payment page. Your shipping details will be saved with the order.'
 for(const m of cfg.methods){
  const b=document.createElement('button');b.className='cta dark';b.value=m
  b.textContent=m==='card'?'Visa / Mastercard':'PayPal';$('methods').append(b)
 }
 form.onsubmit=async e=>{
  e.preventDefault()
  if(form.dataset.busy||!e.submitter)return
  form.dataset.busy='yes'
  const buttons=[...form.querySelectorAll('button')];buttons.forEach(b=>b.disabled=true)
  try{
   const d=await postShop('checkout',{contact:Object.fromEntries(new FormData(form)),method:e.submitter.value,amount:total(),lines:bag})
   sessionStorage.setItem('bag-'+d.ref,JSON.stringify(bag))
   location.assign(d.url)
  }catch(err){$('paymentError').textContent=err.message;form.dataset.busy='';buttons.forEach(b=>b.disabled=false)}
 }
}
async function receipt(ref){
 panel('<h2>Order status</h2><p id="payState" role="status">Checking payment…</p><button id="retryCheck" class="cta dark" hidden>Check again</button>')
 const msg=$('payState'),btn=$('retryCheck')
 btn.onclick=()=>receipt(ref)
 try{
  const r=await postShop('verify',{ref})
  if(['paid','shipped'].includes(r.status)){
   if(sessionStorage.getItem('bag-'+ref)===JSON.stringify(bag)){bag=[];keepBag()}
   sessionStorage.removeItem('bag-'+ref)
   msg.textContent=(r.mode==='live'?'Payment confirmed.':'Test completed. No charge was made.')+' Order '+ref.slice(-10)
   history.replaceState(null,'','/')
  }else{msg.textContent='Payment is not confirmed. Check again before paying twice.';btn.hidden=false}
 }catch{msg.textContent='We could not verify this payment yet.';btn.hidden=false}
}
keepBag()
const returnQuery=new URLSearchParams(location.search)
if(/^[a-f0-9]{32}$/.test(returnQuery.get('receipt')))receipt(returnQuery.get('receipt'))
else if(returnQuery.has('cancel')){history.replaceState(null,'','/');showBag()}

