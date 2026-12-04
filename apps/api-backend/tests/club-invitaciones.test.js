// Invitaciones a un club: solo para cuentas de entrenador. Los atletas no tienen la página de clubes, así que una
// invitación para su correo quedaría sin dónde canjearse. Base simulada: no toca PostgreSQL.
const {test}=require('node:test');
const assert=require('node:assert/strict');

const cuentas={'atleta@pg.test':'atleta','entrenadora@pg.test':'entrenador'};
const insertadas=[];
const poolSimulado={async query(sql,params){
 if(/SELECT role FROM users/.test(sql)){const r=cuentas[params[0]];return {rows:r?[{role:r}]:[]};}
 if(/INSERT INTO club_invitations/.test(sql)){insertadas.push(params[1]);return {rows:[{expiresAt:new Date().toISOString()}]};}
 throw new Error('consulta no esperada: '+sql);
}};
require('../src/db/pgClient').getPool=()=>poolSimulado;
const {handle}=require('../src/controllers/clubController');

function invitar(email){
 return new Promise(resolve=>{
  const res={statusCode:200,setHeader(){},status(c){this.statusCode=c;return this;},json(b){resolve({status:this.statusCode,body:b});}};
  handle({method:'POST',url:'/api/clubs/1/invitations',user:{id:1,role:'entrenador'},body:{email}},res);
 });
}

test('rechaza invitar a un correo de cuenta de atleta y explica dónde se le da acceso',async()=>{
 const r=await invitar('Atleta@pg.test');
 assert.equal(r.status,400);
 assert.match(r.body.error,/atleta/);
 assert.match(r.body.error,/Atletas/);
 assert.ok(!insertadas.includes('atleta@pg.test'));
});

test('permite invitar a un entrenador con cuenta',async()=>{
 const r=await invitar('entrenadora@pg.test');
 assert.equal(r.status,201);
 assert.match(r.body.token,/^[a-f0-9]{48}$/);
});

test('permite invitar a un correo sin cuenta todavía (el entrenador se registra después)',async()=>{
 const r=await invitar('nuevo@pg.test');
 assert.equal(r.status,201);
});
