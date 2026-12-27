const $=id=>document.getElementById(id),modal=document.querySelector('dialog'),hero=document.querySelector('.hero')
const icons={menu:'M2 5H22M2 12H22M2 19H22',search:'M17 17L22 22M19 10.5a8.5 8.5 0 1 1-17 0a8.5 8.5 0 1 1 17 0',bag:'M4 7h16l1 15H3L4 7M8 9V5a4 4 0 0 1 8 0v4',heart:'M12 21 3.5 13C-3 5 7-1 12 6 17-1 27 5 20.5 13Z',close:'M4 4L20 20M4 20L20 4'}
const icon=n=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons[n]+'"/></svg>'
document.querySelectorAll('[data-icon]').forEach(b=>b.innerHTML=icon(b.dataset.icon))
let market=localStorage.getItem('somoudMarket')||'US',likes=JSON.parse(localStorage.getItem('somoudWishlist')||'[]'),section='Featured Products',current=0
const find=id=>catalog.find(x=>x.id===id),featured=[...new Set([4972,4994,4990,4998,4980,5071,4964,5033].map(find).filter(x=>x&&x.featured!==false).concat(catalog.filter(x=>x.featured)))],groups=['All','Clothing','Accessories','Tatreez']
function slide(i){
 current=i
 let [id,name]=[[4972,'Somoud Hoodie'],[4990,'Watermelon T-Shirt'],[5071,'Thoob Purses']][i]
 if(!find(id)){const k=[4972,4990,5071].findIndex(z=>find(z));if(k<0){hero.hidden=true;return}return slide(k)}; name=find(id).editedName||name;hero.className='hero s'+i
 document.querySelector('h1').textContent=name
 $('buy').onclick=()=>detail(id)
 document.querySelector('.dots').innerHTML=['Somoud Hoodie','Watermelon T-Shirt','Thoob Purses'].map((n,j)=>!find([4972,4990,5071][j])?'':'<button aria-label="'+n+'" class="'+(i===j?'active':'')+'" onclick="slide('+j+')"></button>').join('')
}
let startX
hero.ontouchstart=e=>startX=e.touches[0].clientX
hero.ontouchend=e=>{let d=startX-e.changedTouches[0].clientX;if(Math.abs(d)>55)slide((current+(d>0?1:2))%3)}
function price(x){
 let p=pricing[market],a=p.prices[x.id],cur=a?p.currency:'AUD',[v,r]=a||[x.price,x.reg],sign=cur==='EUR'?'€':'$'
 return '<span class="price">'+sign+v+' '+cur+(r>v?'<del>'+sign+r+'</del>':'')+'</span>'
}
const taxonomy={
 Hoodies:[5463,4976,4972,4964],'T-Shirts':[4990,4986,4980],
 Kufiyas:[4994],Caps:[5002,4998],'Bags & Purses':[5075,5071,5066,5063,5060],
 Jewelry:[5046,5042,5038,5033,5029,5024,5019,5016,5008],Keyrings:[5092,5088,5083,5079],
 'Palestine Tatreez':[5057],'Thoob Tatreez':[5054],'Kufiya Tatreez':[5051]
}
const categoryOf=id=>find(id)?.category||Object.keys(taxonomy).find(k=>taxonomy[k].includes(id))
const options={
 4972:{Black:0,White:1},4976:{Black:0,White:1},4964:{Black:0,White:3},5463:{White:0,Black:2},
 4980:{Black:0,White:1},4986:{Black:0,White:1},4990:{Black:0,White:1},
 4994:{Black:0,Red:1},5033:{Gold:0,Silver:1},5046:{Pink:1,Red:2},5008:{Black:0,White:1}
}
const tones={Black:'#1e1e1f',White:'#fff',Red:'#ad303a',Silver:'#b4b8bf',Gold:'#c99d4b',Pink:'#dc9ca7'}
const names={5019:'Palestine Map Necklace',5463:'Grand Theft Palestine Hoodie'}
const title=x=>x.editedName||names[x.id]||x.n.replace(/\bt-shirt\b/i,'T-Shirt').replace(/\b[a-z]/g,l=>l.toUpperCase())
function grid(data){
 return data.map(x=>{
 const n=title(x),id=x.id,photos=x.pics.length,amount=price(x),colors=Object.entries(x.changedPhoto?{}:options[id]||{})
 const colorRow=colors.map(([c,i])=>`<button class="swatch" data-pic="${i}" title="${c}" aria-label="Preview ${c} · ${n}" aria-pressed="${i===0}" style="--tone:${tones[c]}"></button>`).join('')
 const marks=photos>1?`<span class="progress" aria-hidden="true">${x.pics.map((_,i)=>'<i class="'+(i?'':'on')+'"></i>').join('')}</span>`:''
 return `<article class="tile" data-id="${id}" data-slide="0">
 <div class="frame">
 <button class="pic" aria-label="View ${n}" onclick="detail(${id},+this.closest('.tile').dataset.slide)"><img loading="lazy" decoding="async" alt="${n}" src="${x.pics[0]}"></button>
 ${amount.includes('<del>')?'<span class="sale">Sale</span>':''}
 <button aria-label="Save ${n}" aria-pressed="${likes.includes(id)}" class="fav f${id} ${likes.includes(id)?'liked':''}" onclick="favorite(${id})">${icon('heart')}</button>
 ${photos>1?'<button class="prev" aria-label="Previous photo of '+n+'">‹</button><button class="next" aria-label="Next photo of '+n+'">›</button>':''}
 ${marks}
 <button class="quick" aria-label="Quick view ${n}" onclick="detail(${id},+this.closest('.tile').dataset.slide)"><span>Quick view</span><svg viewBox="0 0 24 24"><path d="M12 4v16M4 12h16"/></svg></button>
 </div>
 <div class="meta"><span>${categoryOf(id).endsWith('Tatreez')?'Tatreez':categoryOf(id)}</span><div class="colors">${colorRow}</div></div>
 <button class="name" onclick="detail(${id},+this.closest('.tile').dataset.slide)">${n}</button>${amount}</article>`
 }).join('')||'<p>No products found.</p>'
}
function photo(card,idx){
 const x=find(+card.dataset.id),i=(idx+x.pics.length)%x.pics.length
 card.dataset.slide=i
 card.querySelector('.pic img').src=x.pics[i]
 card.querySelectorAll('.progress i').forEach((el,k)=>el.classList.toggle('on',i===k))
 card.querySelectorAll('.swatch').forEach(el=>el.setAttribute('aria-pressed',+el.dataset.pic===i))
}
document.addEventListener('click',e=>{
 const btn=e.target.closest('.prev,.next,.swatch')
 if(!btn)return
 const card=btn.closest('.tile')
 if(btn.matches('.swatch'))card.dataset.locked=1;else delete card.dataset.locked;delete card.dataset.preview
 photo(card,btn.dataset.pic!=null?+btn.dataset.pic:+card.dataset.slide+(btn.matches('.prev')?-1:1))
})
document.addEventListener('pointerover',e=>{
 if(e.pointerType!=='mouse')return
 const frame=e.target.closest('.frame')
 if(!frame||e.target.closest('.fav,.quick,.next,.prev')||frame.closest('.tile').dataset.locked||(e.relatedTarget instanceof Node&&frame.contains(e.relatedTarget))||!frame.querySelector('.next'))return
 const card=frame.closest('.tile')
 card.dataset.preview=card.dataset.slide
 photo(card,+card.dataset.slide+1)
})
document.addEventListener('pointerout',e=>{
 const frame=e.target.closest('.frame')
 if(!frame||(e.relatedTarget instanceof Node&&frame.contains(e.relatedTarget)))return
 const card=frame.closest('.tile')
 if(card.dataset.preview!=null){photo(card,+card.dataset.preview);delete card.dataset.preview}
})
let gesture
document.addEventListener('touchstart',e=>{
 const pic=e.target.closest('.pic')
 gesture=pic&&e.touches.length===1?{pic,x:e.touches[0].clientX,y:e.touches[0].clientY}:null
},{passive:true})
document.addEventListener('touchend',e=>{
 if(!gesture)return
 const {pic,x,y}=gesture;gesture=null
 const dx=e.changedTouches[0].clientX-x,dy=e.changedTouches[0].clientY-y
 if(Math.abs(dx)>35&&Math.abs(dx)>Math.abs(dy)){
 if(e.cancelable)e.preventDefault()
 const card=pic.closest('.tile')
 photo(card,+card.dataset.slide+(dx<0?1:-1))
 }
},{passive:false})
document.addEventListener('touchcancel',()=>gesture=null)





function favorite(id){likes=likes.includes(id)?likes.filter(a=>a!==id):likes.concat(id);localStorage.setItem('somoudWishlist',JSON.stringify(likes));document.querySelectorAll('.f'+id).forEach(b=>{b.classList.toggle('liked',likes.includes(id));b.setAttribute('aria-pressed',likes.includes(id))});if(modal.open&&$('savedItems'))saved()}
function markMenus(){document.querySelectorAll('[data-group]').forEach(b=>b.setAttribute('aria-current',String(b.dataset.group===section)))}
function render(){markMenus()
 document.querySelectorAll('.market').forEach(b=>{b.textContent=pricing[market].currency;b.setAttribute('aria-label','Change market, '+b.textContent)})
 let home=section==='Featured Products'; if(home&&!featured.length){section='All';home=false}
 $('heading').textContent=section==='All'?'Shop All':section
 $('more').hidden=$('all').hidden=!home
 $('filters').innerHTML=home?'':[...groups,...(sections[section]&&section!=='All'?sections[section]:Object.values(sections).slice(1).find(a=>a.includes(section))||[])].map(g=>`<button class="${g===section?'active':''}" onclick="shop('${g}')">${g}</button>`).join('')
 $('cards').innerHTML=grid(home?featured:[...new Set([...featured,...catalog])].filter(x=>matchCategory(x,section)))
}
function shop(g){closeMenus();modal.close();section=g;render();$('heading').focus({preventScroll:true});$('products').scrollIntoView()}
function panel(s){$('inside').innerHTML='<div class="panel">'+s+'</div>';openPanel()}
function openPanel(){if(!modal.open)modal.showModal();modal.scrollTop=0}
modal.onclick=e=>{if(e.target===modal)modal.close()}
function chooseMarket(){panel('<h2>Country / Region</h2><select aria-label="Country or region" id="region">'+Object.entries(pricing).map(([k,p])=>'<option value="'+k+'" '+(market===k?'selected':'')+'>'+p.name+' ('+p.currency+')</option>').join('')+'</select><p>Items without a regional price show the original Australian price. Checkout is on Somoud in AUD and prices may differ.</p><button class="cta dark" id="apply">Apply</button>');$('apply').onclick=()=>{market=$('region').value;localStorage.setItem('somoudMarket',market);render();modal.close()}}
const sections={
 All:['Clothing','Accessories','Tatreez'],
 Clothing:['Hoodies','T-Shirts'],
 Accessories:['Kufiyas','Caps','Bags & Purses','Jewelry','Keyrings'],
 Tatreez:['Palestine Tatreez','Thoob Tatreez','Kufiya Tatreez']
}
function matchCategory(x,g){
 if(g==='All')return true
 if(sections[g])return sections[g].some(child=>matchCategory(x,child))
 return categoryOf(x.id)===g
}
function menuMarkup(){
 return groups.map(g=>`<details class="dropdown"><summary>${g==='All'?'Shop All':g}</summary><div class="submenu">${[g,...sections[g]].map((item,i)=>`<button data-group="${item}" onclick="shop('${item}')">${i?item:g==='All'?'All Products':'All '+g}</button>`).join('')}</div></details>`).join('')+'<a href="#story" onclick="closeMenus();modal.close()">Our Story</a>'
}
function closeMenus(keep){document.querySelectorAll('.dropdown[open]').forEach(d=>{if(d!==keep)d.open=false})}
function setupMenus(parent,desktop){
 parent.innerHTML=menuMarkup();markMenus()
 parent.querySelectorAll('details').forEach(d=>{
 let pinned=false
 const trigger=d.querySelector('summary')
 trigger.onclick=e=>{
 e.preventDefault()
 const shouldOpen=!d.open||(!pinned&&e.detail>0)
 closeMenus()
 d.open=shouldOpen
 pinned=shouldOpen
 }
 if(desktop){
 trigger.onkeydown=e=>{if(e.key==='ArrowDown'){e.preventDefault();closeMenus(d);d.open=true;pinned=true;d.querySelector('button').focus()}}
 
 d.onpointerenter=e=>{if(e.pointerType==='mouse'&&matchMedia('(hover:hover)').matches&&!d.open){closeMenus(d);pinned=false;d.open=true}}
 d.onpointerleave=e=>{if(e.pointerType==='mouse'&&!pinned&&!d.matches(':focus-within'))d.open=false}
 d.onfocusout=e=>{if(e.relatedTarget&&!d.contains(e.relatedTarget))d.open=false}
 }
 })
}
function showMenu(){closeMenus();panel('<h2>Somoud</h2><div id="mobileLinks"></div><a href="https://somoud.shop/index.php/contact-us/">Contact Us</a>');setupMenus($('mobileLinks'),false)}
document.addEventListener('pointerdown',e=>{if(!e.target.closest('.dropdown'))closeMenus()})
document.addEventListener('keydown',e=>{if(e.key==='Escape'){const d=document.querySelector('.dropdown[open]');if(d){e.preventDefault();closeMenus();d.querySelector('summary').focus()}}})
setupMenus(document.querySelector('nav'),true)

function saved(){panel('<h2>Wishlist</h2><div id="savedItems" class="grid">'+(likes.length?grid(catalog.filter(x=>likes.includes(x.id))):'<p>Your wishlist is empty.</p>')+'</div>')}
function searchSite(){panel('<h2>Search</h2><input type="search" id="query" placeholder="Search products" aria-label="Search products"><div class="grid" id="results"></div>');let q=$('query');q.oninput=()=>$('results').innerHTML=grid(q.value.trim()?catalog.filter(x=>title(x).toLowerCase().includes(q.value.trim().toLowerCase())):featured);q.oninput();q.focus()}
function setPhoto(id,i){$('mainPic').src=find(id).pics[i];document.querySelectorAll('.thumbs button').forEach((b,k)=>b.setAttribute('aria-pressed',k===i))}
function detail(id,i0=0){let x=find(id);$('inside').innerHTML=`<div class="detail"><div><img id="mainPic" src="${x.pics[i0]}" alt="${title(x)}"><div class="thumbs">${x.pics.length>1?x.pics.map((p,i)=>`<button aria-label="Photo ${i+1}" aria-pressed="${i===i0}" onclick="setPhoto(${id},${i})"><img alt="" src="${p}"></button>`).join(''):''}</div></div><article><h2>${title(x)}</h2>${price(x)}<p id="description"></p><p class="notice">Checkout on Somoud is in AUD. Final prices and availability are confirmed there.</p><a class="cta dark" href="${x.url}">Shop on Somoud</a></article></div>`;let t=document.createElement('textarea');t.innerHTML=x.desc;$('description').textContent=t.value;openPanel()}
function homePage(){section='Featured Products';closeMenus();render();window.scrollTo(0,0)}
document.querySelector('header .logo').parentElement.onclick=e=>{e.preventDefault();homePage()}
window.addEventListener('orientationchange',()=>{if(modal.open&&$('mobileLinks')&&innerWidth>600)modal.close();closeMenus()})
slide(0);render()
