#!/usr/bin/env bash
# Desde la raíz del proyecto. No abre conexión a la base.
set -eu
dir="$(mktemp -d)"
trap 'rm -f "$dir/carga-docente.js" "$dir/asignaturas-notas.js"; rmdir "$dir"' EXIT
./node_modules/.bin/tsc src/lib/carga-docente.ts --skipLibCheck --strict --target ES2020 --module commonjs --outDir "$dir"
node - "$dir" <<'NODE'
const {evaluar,materias,vista,registrar}=require(process.argv[2]+'/carga-docente.js')
const assert=require('node:assert/strict')
const grupo={centro:'A',ano:'26',grado:'5to',letra:'A',cantidad:45,tanda:'Matutina',areas:null}
const otra={...grupo,tanda:'Vespertina'}
const tres=[grupo,otra,{...grupo,tanda:'Nocturna'}]
const check=(arr,plan='base')=>evaluar(arr,plan,'26')
const rotar=n=>Array.from({length:n},(_,i)=>({...grupo,letra:String.fromCharCode(65+i),areas:['4']}))
assert.equal(check([grupo,otra]).restan,0)
assert.equal(check([grupo,{...grupo,centro:'B'}]).error,'')
assert.equal(check(rotar(12)).restan,4)
assert.equal(check(rotar(16)).restan,0)
assert.ok(check(rotar(17)).error)
assert.equal(check([otra,...rotar(4)]).restan,4)
assert.ok(check(tres).error)
assert.equal(check(tres,'ampliado').restan,0)
assert.equal(check([{...grupo,grado:'2do',areas:materias('2do')}]).usados,8)
for(const c of [{grado:'2do',areas:['7']},{cantidad:46},{cantidad:0},{areas:[]},{areas:['0','0']},{ano:'25'},{grado:'7mo'}]) assert.ok(check([{...grupo,...c}]).error)
assert.ok(check([grupo,grupo]).error)
const ext={...grupo,grado:'2do',tanda:'Jornada Extendida'}
const nocturna=tres[2]
for(const plan of ['base','ampliado']){
 for(const t of [grupo,otra,{...ext,centro:'B'}]){
  for(const par of [[t,ext],[ext,t],[{...ext,areas:materias('2do')},t],[ext,{...t,areas:materias(t.grado)}]]){
   assert.match(check(par,plan).error,/ocupa mañana y tarde/)
  }
 }
 assert.equal(check([ext,nocturna],plan).error,'')
 assert.equal(check([nocturna,ext],plan).error,'')
 assert.equal(check([ext,...rotar(8)],plan).error,'')
 assert.match(check([ext,nocturna,{...nocturna,letra:'B'}],plan).error,/Ya tienes/)
}
assert.equal(check([{...ext,areas:['4']},grupo]).error,'')
assert.equal(check([ext,nocturna,...rotar(8)],'ampliado').error,'')
const b={grupo:'A',alumnos:['s'],curso:['0','4'],encargos:[
 {grupo:'A',docente:'t',rol:'titular',areas:['0'],activo:true},
 {grupo:'A',docente:'r',rol:'especialista',areas:['4'],activo:true}],notas:{},presentes:{}}
const nota={grupo:'A',alumno:'s',tipo:'nota',area:'4',valor:0}
assert.deepEqual(vista(b,'r').visibles,['4'])
assert.deepEqual(vista(b,'otro').filas,[])
const conNota=registrar(b,'r',nota)
assert.equal(vista(conNota,'r').pendientes,0)
assert.equal(vista(conNota,'t').pendientes,1)
assert.equal(vista(conNota,'t').filas[0].materias[1].valor,0)
assert.throws(()=>registrar(b,'t',nota))
for(const c of [{area:'0'},{valor:-1},{valor:101},{alumno:'otro'},{grupo:'B'},{tipo:'asistencia',valor:true}])assert.throws(()=>registrar(b,'r',{...nota,...c}))
assert.equal(vista(registrar(b,'t',{...nota,tipo:'asistencia',valor:true}),'r').filas[0].presente,undefined)
assert.throws(()=>registrar({...b,encargos:b.encargos.map(e=>({...e,activo:false}))},'r',nota))
assert.throws(()=>registrar({...b,encargos:[...b.encargos,b.encargos[1]]},'r',nota))
console.log('OK: cupos, grados, tandas, asignaciones, lista única, revocación, cero y permisos.')
NODE
