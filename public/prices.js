const pricing={
 AU:{name:'Australia',currency:'AUD',prices:{}},
 US:{name:'United States',currency:'USD',prices:{}},
 EU:{name:'Europe',currency:'EUR',prices:{}}
}
for(const x of catalog){
 const clothes=/hoodie|t-shirt/i.test(x.n), hoodie=/hoodie/i.test(x.n)
 const a=x.rates||{AU:hoodie?80:x.price,US:clothes?(hoodie?70:50):null,EU:clothes?(hoodie?65:40):null}
 for(const k in pricing)if(a[k]!=null)pricing[k].prices[x.id]=[a[k],k==='AU'?x.reg:0]
}
