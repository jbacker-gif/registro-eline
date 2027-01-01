// Buzón técnico para el emisor privado. Ni el navegador ni los docentes conocen la clave.
export async function POST(request: Request) {
  const deny=()=>new Response(null,{status:403,headers:{'Cache-Control':'no-store'}})
  if(process.env.VERCEL_ENV!=='production'||new URL(request.url).hostname!=='adsp.com.do')return deny()
  const bearer=request.headers.get('authorization')??''
  if(!/^Bearer [a-f0-9]{64}$/.test(bearer))return deny()
  const key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  const base=process.env.NEXT_PUBLIC_SUPABASE_URL
  if(!key||!base)return deny()
  try {
    const res=await fetch(base+'/rest/v1/rpc/eline_rotativo_v2',{
      method:'POST',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000),
      headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},
      body:JSON.stringify({accion:'despachar',datos:{clave:bearer.slice(7)}}),
    })
    if(!res.ok)return deny()
    const salida=await res.json()
    return Response.json(salida,{headers:{'Cache-Control':'private, no-store', 'X-Robots-Tag':'noindex'}})
  }catch{return deny()}
}
