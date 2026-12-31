import handler from '../../api/store.js'
export const config={path:['/api/*','/catalog.js','/upload-*']}
export default async function shop(request) {
 const url=new URL(request.url)
 const headers=Object.fromEntries(request.headers)
 headers.host=url.host
 const route=url.pathname
 let action=route==='/catalog.js'?'catalog':route.startsWith('/upload-')?'image':route.slice(5)
 let body={},rawBody=''
 if(request.method==='POST'){
  try{
   const raw=rawBody=await request.text()
   if(raw.length>4100000)return new Response(null,{status:413})
   body=JSON.parse(raw)
   if(!body||typeof body!=='object'||Array.isArray(body))throw Error()
  }catch{return new Response(null,{status:400})}
 }
 const out=new Headers({'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'})
 let response
 const res={setHeader:(k,v)=>out.set(k,v),end(data){response=new Response(data,{status:this.statusCode,headers:out})}}
 await handler({method:request.method,headers,body,rawBody,query:{action,photo:route.slice(1)}},res)
 return response
}
