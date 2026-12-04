// Eliminar una sesión: solo el entrenador responsable del atleta. Modo en memoria, sin base externa.
// La parte de PostgreSQL (archivos y análisis en curso) se prueba en tests/eliminar-sesion-pg.test.js.
const {test}=require('node:test');
const assert=require('node:assert/strict');
delete process.env.DATABASE_URL;
delete process.env.POSTGRES_HOST;
const repo=require('../src/db/repository');
const {deleteSession}=require('../src/controllers/sessionController');

async function setup(){
 repo.reset();
 const a=await repo.createUser({name:'Entrenador A',email:'a@sesion.test',password:'test-password'});
 const b=await repo.createUser({name:'Entrenador B',email:'b@sesion.test',password:'test-password'});
 const atleta=await repo.createAthlete({name:'Beatriz',age:15,trainerId:a.id,consent:true});
 const s1=await repo.createSession({athleteId:atleta.id,trainerId:a.id,notes:'s1',iptScore:60,analysis:{ipt_score:60}});
 const s2=await repo.createSession({athleteId:atleta.id,trainerId:a.id,notes:'s2'});
 return {a,b,atleta,s1,s2};
}
function llamar(user,id){
 return new Promise(resolve=>{
  const res={statusCode:200,status(c){this.statusCode=c;return this;},json(b){resolve({status:this.statusCode,body:b});}};
  deleteSession({user,params:{id:String(id)}},res);
 });
}

test('el entrenador responsable elimina la sesión y las demás quedan',async()=>{
 const {a,atleta,s1,s2}=await setup();
 const r=await llamar(a,s1.id);
 assert.equal(r.status,200);
 const quedan=await repo.getSessionsByAthlete(atleta.id,a.id);
 assert.deepEqual(quedan.map(s=>s.id),[s2.id]);
});

test('otro entrenador no puede eliminarla (404, sin revelar que existe) y la sesión sigue',async()=>{
 const {a,b,atleta,s1}=await setup();
 const r=await llamar(b,s1.id);
 assert.equal(r.status,404);
 assert.ok((await repo.getSessionsByAthlete(atleta.id,a.id)).some(s=>s.id===s1.id));
});

test('una sesión inexistente o ya eliminada responde 404',async()=>{
 const {a,s1}=await setup();
 assert.equal((await llamar(a,s1.id)).status,200);
 assert.equal((await llamar(a,s1.id)).status,404);
 assert.equal((await llamar(a,99999)).status,404);
});
