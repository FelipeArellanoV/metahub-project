// Eliminar una sesión contra PostgreSQL real: borra el video del disco, rechaza mientras se analiza y no toca
// sesiones ajenas. VACÍA LA BASE: úsese solo con una base de prueba.
//   DATABASE_URL=postgres://... node --test tests/eliminar-sesion-pg.test.js
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('fs'),os=require('os'),path=require('path'),crypto=require('crypto');
const URL_DB=process.env.DATABASE_URL;
const skip=URL_DB?false:'DATABASE_URL no definida';
let repo,pool;
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'velopist-sesion-'));

async function seed(status){
 process.env.VIDEO_STORAGE_DIR=dir;
 repo=require('../src/db/repository');pool=require('../src/db/pgClient').getPool();
 await pool.query('TRUNCATE users,clubs RESTART IDENTITY CASCADE');
 const a=await repo.createUser({name:'Entrenador A',email:'a@sesionpg.test',password:'test-password'});
 const b=await repo.createUser({name:'Entrenador B',email:'b@sesionpg.test',password:'test-password'});
 const atleta=await repo.createAthlete({name:'Beatriz',age:15,trainerId:a.id,consent:true});
 const s=await repo.createSession({athleteId:atleta.id,trainerId:a.id,notes:'con video'});
 const nombre=crypto.randomUUID()+'.mp4';
 fs.writeFileSync(path.join(dir,nombre),'video');fs.writeFileSync(path.join(dir,nombre+'.pose.json'),'{}');
 await pool.query(`INSERT INTO athlete_video_uploads(id,user_id,athlete_id,session_id,request_id,stored_name,original_name,mime,status)
  VALUES($1,$2,$3,$4,$5,$6,'v.mp4','video/mp4',$7)`,[crypto.randomUUID(),a.id,atleta.id,s.id,crypto.randomUUID(),nombre,status]);
 await pool.query('INSERT INTO session_reviews(session_id,athlete_id,reviewer_id,status) VALUES($1,$2,$3,$4)',[s.id,atleta.id,a.id,'pending']);
 return {a,b,atleta,s,nombre};
}

test('PostgreSQL: borra la sesión, su carga, su revisión y los archivos del video',{skip},async()=>{
 const {a,s,nombre}=await seed('completed');
 await repo.deleteSession({sessionId:s.id,trainerId:a.id});
 assert.equal((await pool.query('SELECT 1 FROM sessions WHERE id=$1',[s.id])).rowCount,0);
 assert.equal((await pool.query('SELECT 1 FROM athlete_video_uploads WHERE session_id=$1',[s.id])).rowCount,0);
 assert.equal((await pool.query('SELECT 1 FROM session_reviews WHERE session_id=$1',[s.id])).rowCount,0);
 assert.ok(!fs.existsSync(path.join(dir,nombre)));
 assert.ok(!fs.existsSync(path.join(dir,nombre+'.pose.json')));
});

test('PostgreSQL: mientras el video se analiza responde 409 y no borra nada',{skip},async()=>{
 const {a,s,nombre}=await seed('processing');
 await assert.rejects(repo.deleteSession({sessionId:s.id,trainerId:a.id}),e=>e.statusCode===409);
 assert.equal((await pool.query('SELECT 1 FROM sessions WHERE id=$1',[s.id])).rowCount,1);
 assert.ok(fs.existsSync(path.join(dir,nombre)));
});

test('PostgreSQL: otro entrenador recibe 404 y la sesión sigue',{skip},async()=>{
 const {b,s,nombre}=await seed('completed');
 await assert.rejects(repo.deleteSession({sessionId:s.id,trainerId:b.id}),e=>e.statusCode===404);
 assert.equal((await pool.query('SELECT 1 FROM sessions WHERE id=$1',[s.id])).rowCount,1);
 assert.ok(fs.existsSync(path.join(dir,nombre)));
});

test('PostgreSQL: un atleta con un video en análisis no se elimina (409) y conserva sus archivos',{skip},async()=>{
 const {a,atleta,nombre}=await seed('processing');
 await assert.rejects(repo.deleteAthlete({athleteId:atleta.id,trainerId:a.id}),e=>e.statusCode===409);
 assert.equal((await pool.query('SELECT 1 FROM athletes WHERE id=$1',[atleta.id])).rowCount,1);
 assert.ok(fs.existsSync(path.join(dir,nombre)));
});

test('PostgreSQL: eliminar el atleta borra sus sesiones y los archivos de sus videos',{skip},async()=>{
 const {a,atleta,s,nombre}=await seed('completed');
 await repo.deleteAthlete({athleteId:atleta.id,trainerId:a.id});
 assert.equal((await pool.query('SELECT 1 FROM athletes WHERE id=$1',[atleta.id])).rowCount,0);
 assert.equal((await pool.query('SELECT 1 FROM sessions WHERE id=$1',[s.id])).rowCount,0);
 assert.ok(!fs.existsSync(path.join(dir,nombre)));
});

test.after(async()=>{ if(pool) await pool.end(); fs.rmSync(dir,{recursive:true,force:true}); });
