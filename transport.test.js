import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {redisStore} from '../lib/store.js';
import server from 'node:http';
test('HTTP staff and public clients share committed state across restart',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'alder-test-')),key=randomUUID();
 let child,origin;
 async function start(){
  child=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'0',DESK_DB:join(dir,'test.db'),KV_REST_API_URL:'',UPSTASH_REDIS_REST_URL:''},stdio:['ignore','pipe','pipe']});
  const [buf]=await once(child.stdout,'data');origin='http://127.0.0.1:'+buf.toString().trim().split(':').pop().trim();
 }
 async function stop(){if(child && child.exitCode===null && child.signalCode===null){const done=once(child,'exit');child.kill();await done;}}
 const staffHeaders={'x-desk-key':key,'Content-Type':'application/json'};
 try{
  await start(); const first=await (await fetch(origin+'/api/queue',{headers:staffHeaders})).json();
  const url='/api/queue?desk='+first.id;
  const send=async cmd=>fetch(origin+'/api/queue',{method:'POST',headers:staffHeaders,body:JSON.stringify(cmd)});
  const cmd={kind:'add',type:'walk-in',name:'Test Rowan',requestId:randomUUID()};
  assert.equal((await send(cmd)).status,200);assert.equal((await send(cmd)).status,200);
  let board=await (await fetch(origin+url)).json();assert.equal(board.queue.length,4);assert.ok(!JSON.stringify(board).includes('Rowan'));
  assert.equal((await fetch(origin+url,{method:'POST',body:'{}'})).status,403);
  await send({kind:'finish',id:101,version:1,requestId:randomUUID()});await send({kind:'call',id:102,version:2,requestId:randomUUID()});
  await stop();await start();board=await(await fetch(origin+url)).json();assert.equal(board.active.id,102);assert.equal(board.completed,1);assert.equal(board.queue.length,3);
  for(const route of ['/','/status','/style.css','/app.js'])assert.equal((await fetch(origin+route)).status,200);
 }finally{await stop();await rm(dir,{recursive:true,force:true});}
});
test('Redis REST adapter checks credentials, forwards atomic CAS and propagates errors',async()=>{
 const calls=[];
 const mock=server.createServer(async(req,res)=>{let raw='';for await(const chunk of req)raw+=chunk;const c=JSON.parse(raw);calls.push(c);assert.equal(req.headers.authorization,'Bearer test');res.setHeader('Content-Type','application/json');res.end(JSON.stringify(c[0]==='GET'?{result:null}:c[3]==='bad'?{error:'test failure'}:{result:1}));});
 mock.listen(0,'127.0.0.1');await once(mock,'listening');
 try{assert.throws(()=>redisStore({}));const r=redisStore({KV_REST_API_URL:'http://127.0.0.1:'+mock.address().port,KV_REST_API_TOKEN:'test'});assert.equal(await r.get('x'),null);assert.equal(await r.cas('x',null,'new'),true);assert.deepEqual(calls[1].slice(2),[1,'x','','new']);await assert.rejects(r.cas('bad',null,'new'));}
 finally{mock.close();}
});
