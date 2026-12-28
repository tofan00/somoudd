let offset=0
async function loadOrders(){
 const root=$('orders'),status=$('billing')
 root.replaceChildren()
 try{
  const {orders,mode}=await api('orders',{offset})
  status.textContent=({off:'الدفع متوقف حتى إعداد البوابة والشحن.',test:'وضع اختبار، لا تشحن أي طلب تجريبي.',live:'الدفع الفعلي مفعّل.'})[mode]
  $('prevOrders').disabled=!offset;$('nextOrders').disabled=orders.length<25
  if(!orders.length)root.textContent='لا توجد طلبات في هذه الصفحة.'
  for(const o of orders){
   const card=document.createElement('article'),h=document.createElement('b'),p=document.createElement('p')
   const c=o.details.contact
   h.textContent=[o.mode==='test'?'تجريبي':'فعلي',o.ref.slice(-10),new Date(o.created).toLocaleString('ar'),o.provider==='card'?'بطاقة':'PayPal',(o.amount/100).toFixed(2)+' USD',({pending:'قيد التحقق',paid:'مدفوع',shipped:'تم الشحن',failed:'تعذّر بدء الدفع'})[o.status]].join(' · ')
   p.textContent=[c.name,c.email,c.phone,[c.address,c.city,c.country,c.postal].join(' '),...o.details.items.map(i=>i.name+' '+i.variant+' × '+i.qty)].join('\n')
   card.append(h,p);root.append(card)
   if(o.status==='pending'||(o.status==='paid'&&o.mode==='live')){
    const btn=document.createElement('button'),send=o.status==='paid'
    btn.textContent=send?'تأكيد الشحن':'التحقق من الدفع'
    btn.onclick=async()=>{
     if(send&&!confirm('هل شحنت هذا الطلب بالفعل؟'))return
     btn.disabled=true
     try{await api(send?'ship':'verify',{ref:o.ref});await loadOrders()}catch{btn.disabled=false;status.textContent='تعذّر تحديث الطلب، تحقّق من حالة العملية لدى المزوّد.'}
    }
    card.append(btn)
   }
  }
 }catch{status.textContent='لم يتم تحميل الطلبات. تحقّق من تهيئة جدول الطلبات.'}
}
$('prevOrders').onclick=()=>{offset=Math.max(0,offset-25);loadOrders()}
$('nextOrders').onclick=()=>{offset+=25;loadOrders()}

