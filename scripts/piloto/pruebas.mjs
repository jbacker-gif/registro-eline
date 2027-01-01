// node scripts/piloto/pruebas.mjs. Google, mail, time, network and persistent state are test doubles.
import { createPilotHandler } from '../../src/server/pilot-interest.mjs'
import { createHmac, randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import vm from 'node:vm'
import assert from 'node:assert/strict'
const key=randomBytes(32).toString('hex')
const config = {VERCEL_ENV:'production', ELINE_INSCRIPCION_ACTIVA:'true', ELINE_INSCRIPCION_CLAVE:key, ELINE_INSCRIPCION_URL:'https://script.google.com/macros/s/ficticio/exec'}
let t=Date.now(), locked=false, fail=false, calls=0, last
const now=()=>t
const mail=[]
const props={...config}
const context = vm.createContext({
  PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k],setProperty:(k,v)=>{assert(v.length<8900);props[k]=v}})},
  Utilities:{Charset:{UTF_8:'utf8'},computeHmacSha256Signature:(s,k)=>[...new Int8Array(createHmac('sha256',k).update(s).digest())]},
  LockService:{getScriptLock:()=>({tryLock:()=>{if(locked)return false;locked=true;return true},releaseLock:()=>{locked=false}})},
  ContentService:{MimeType:{JSON:'json'},createTextOutput:s=>({setMimeType:()=>JSON.parse(s)})},
  MailApp:{getRemainingDailyQuota:()=>100,sendEmail:(a,s,b)=>{assert(locked);assert.equal(a,'eline@adsp.com.do');if(fail) throw Error();mail.push(b)}},
  Date:class extends Date {static now(){return t}}
})
vm.runInContext(readFileSync(new URL('Inscripcion.gs',import.meta.url),'utf8'),context)
const receiver=contents=>context.doPost({postData:{contents,length:contents.length}})
const send=async (url,opts)=>{
  if(opts.method==='POST'){
    calls++
    last=opts.body
    return new Response(null,{status:302,headers:{location:'https://script.googleusercontent.com/macros/echo'}})
  }
  assert.equal(opts.method,'GET')
  assert.equal(opts.body,undefined)
  return Response.json(receiver(last))
}
const host='adsp.com.do',origin='https://'+host
const request=(data,more={})=>new Request(origin+'/api/piloto',{headers:{host,origin,'content-type':'application/json','x-vercel-forwarded-for':'192.0.2.1',...more},...(data?{method:'POST',body:JSON.stringify(data)}:{})})
const build=()=>createPilotHandler({env:config,now,send})
const seal=async()=>{const id=(await build().get(request()).json()).sello;t+=1600;return id}
const data={nombre:'Ángel Ortiz',grados:['3','6'],contacto:'809 555-0102',medio:'wa',acepto:true,web:'',sello:await seal()}
const check=async(status,changes={},headers={})=>assert.equal((await build().post(request({...data,...changes},headers))).status,status)
if(process.argv.includes('--serve')) {
  createServer(async(req,res)=>{
    let raw=''
    for await(const b of req)raw+=b
    const r=req.method==='GET'?build().get(request()):await build().post(request(JSON.parse(raw)))
    t+=1800
    res.writeHead(r.status,{'Content-Type':'application/json'})
    res.end(await r.text())
  }).listen(3964,'127.0.0.1')
} else {
  assert.equal(createPilotHandler({env:{}}).get(request()).status,503)
  await check(403,{},{origin:'https://falso.invalid'})
  await check(503,{},{'x-vercel-forwarded-for':''})
  await check(415,{},{'content-type':'text/plain'})
  for(const d of [{acepto:false},{web:'hola'},{grados:[]},{nombre:'Ana\nBcc'},{alumno:'x'},{nombre:'A'.repeat(2070)},{grados:['1','1']},{grados:['7']},{contacto:'invalid'},{medio:'correo',contacto:'a@b'}])await check(400,d)
  t-=1000;await check(409);t+=1000;assert.equal(calls,0)
  await check(202);await check(202);await check(202,{sello:await seal(),contacto:'+1 (809) 555-0102'})
  assert.equal(mail.length,1)
  assert(!props.CONTROL.includes('Ortiz') && !props.CONTROL.includes('8095550102'))
  assert.equal(receiver(last.replace('Ortiz','Otro')).estado,'error')
  locked=true;await check(429,{sello:await seal(),contacto:'8095550103'});locked=false
  for(let n=0;n<4;n++)await check(202,{sello:await seal(),medio:'correo',contacto:n+'@example.com'})
  await check(429,{sello:await seal(),medio:'correo',contacto:'f@example.com'})
  assert.equal(mail.length,5)
  for(let n=5;n<30;n++)await check(202,{sello:await seal(),medio:'correo',contacto:n+'@example.com'},{'x-vercel-forwarded-for':'192.0.2.'+n})
  await check(429,{sello:await seal(),medio:'correo',contacto:'x@example.com'},{'x-vercel-forwarded-for':'192.0.2.111'})
  assert.equal(mail.length,30)
  t+=86401000;context.limpiarPiloto();assert.equal(props.CONTROL,'[]');await check(409)
  fail=true;await check(502,{sello:await seal()});fail=false;await check(502,{sello:await seal()});assert.equal(mail.length,30)
  console.log('OK: desactivación, origen, formato, tiempo, consentimiento, límites, firma, duplicados, bloqueo, limpieza y fallo ambiguo.')
}
