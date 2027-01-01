// Ensayo en memoria. Ni el buzón ni sus códigos autentican usuarios de ELINE.
export type Rol = 'Titular' | 'ADSP' | 'Rotativo'
export type Estado = 'inicial' | 'revision' | 'invitado' | 'activo' | 'rechazado' | 'declinado' | 'retirado' | 'vencido'
export const estados: Record<Estado,string> = {
  inicial:'Invitar a un docente', revision:'Pendiente de aval', invitado:'Invitación disponible',
  activo:'Colaboración activa', rechazado:'Aval no confirmado', declinado:'Invitación rechazada',
  retirado:'Acceso retirado', vencido:'Permiso vencido',
}
export const hoy='2027-01-01'
export const fin='2027-06-30'
export const limite=(fecha:string)=>Date.parse(fecha+'T23:59:59.999-04:00')
export type Solicitud={
  estado:Estado; historial:string[]; ahora:number; vence:number; enlaceHasta:number
  aceptada:boolean; dentro:boolean; codigo:string; codigoHasta:number; intentos:number; serie:number; error:string
}
export const inicio:Solicitud={
  estado:'inicial',historial:[],ahora:Date.parse(hoy+'T09:00:00-04:00'),vence:0,enlaceHasta:0,
  aceptada:false,dentro:false,codigo:'',codigoHasta:0,intentos:0,serie:0,error:'',
}
export type Paso='solicitar'|'validar'|'rechazar'|'abrir'|'aceptar'|'declinar'|'retirar'|'salir'|'regresar'|'codigo'|'reenviar'|'vencer'|'dia'|'minutos'
export type Accion={rol:Rol;paso:Paso;dato?:string}
export function avanzar(s:Solicitud,{rol,paso,dato}:Accion):Solicitud{
  const titular=rol==='Titular', adsp=rol==='ADSP', rotativo=rol==='Rotativo'
  const pendiente=s.estado==='invitado', activo=s.estado==='activo'
  const abierto=pendiente||activo||s.estado==='revision'
  const anotar=(detalle:string,cambios:Partial<Solicitud>)=>({...s,error:'',...cambios,historial:[...s.historial,rol+' · '+detalle]})
  const cerrar={dentro:false,codigo:'',codigoHasta:0,enlaceHasta:0,intentos:0}
  if(paso==='solicitar'&&titular&&s.estado==='inicial'&&dato&&dato>=hoy&&dato<=fin&&Number.isFinite(limite(dato)))
    return anotar('Solicitó el aval',{estado:'revision',vence:limite(dato)})
  if(!abierto)return s
  if(paso==='vencer'||paso==='dia'||paso==='minutos'){
    const ahora=paso==='vencer'?s.vence+1:s.ahora+(paso==='dia'?86400000:660000)
    if(ahora>s.vence)return anotar('Terminó la vigencia',{...cerrar,estado:'vencido',ahora})
    return {...s,ahora,error:'',dentro:paso==='dia'?false:s.dentro}
  }
  if(paso==='retirar'&&(titular||adsp))return anotar('Retiró el permiso',{...cerrar,estado:'retirado'})
  if(paso==='rechazar'&&adsp&&s.estado==='revision')return anotar('Rechazó la solicitud',{...cerrar,estado:'rechazado'})
  if((paso==='validar'&&adsp&&dato==='aval'&&s.estado==='revision')||
    (paso==='reenviar'&&titular&&pendiente&&s.ahora>=s.enlaceHasta)){
    return anotar(paso==='validar'?'Validó el aval del centro':'Renovó el enlace',
      {...cerrar,estado:'invitado',enlaceHasta:Math.min(s.vence,s.ahora+86400000)})
  }
  if(!rotativo)return s
  if(paso==='declinar'&&pendiente)return anotar('Rechazó la invitación',{...cerrar,estado:'declinado'})
  if(paso==='salir'&&activo&&s.dentro)return {...s,...cerrar,error:''}
  if(paso==='abrir'&&activo)return {...s,error:'El enlace ya se usó. Para volver, pide un código nuevo.'}
  if(pendiente&&s.ahora>=s.enlaceHasta)return {...s,error:'El enlace venció. El titular puede renovarlo.'}
  if((paso==='abrir'&&pendiente&&!s.codigo)||(paso==='codigo'&&(pendiente||activo)&&!s.dentro)){
    // Secuencia deliberadamente ficticia y visible. No se usa como credencial.
    return {...s,serie:s.serie+1,codigo:String(341026+s.serie),codigoHasta:Math.min(s.vence,s.ahora+600000),intentos:0,error:''}
  }
  if((paso==='aceptar'&&pendiente||paso==='regresar'&&activo)&&!s.dentro&&s.codigo){
    if(s.ahora>=s.codigoHasta)return {...s,error:'El código venció. Solicita uno nuevo.'}
    if(dato!==s.codigo)return {...s,intentos:s.intentos+1,codigo:s.intentos>=2?'':s.codigo,
      error:s.intentos>=2?'Solicita otro código después de tres intentos.':'Código incorrecto. Revisa el buzón de práctica.'}
    return anotar(pendiente?'Aceptó la invitación':'Volvió con un código nuevo',{...cerrar,aceptada:true,dentro:true,estado:'activo'})
  }
  return s
}
