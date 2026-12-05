import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {newDesk,change,view,nextTicket,MIN} from '../lib/queue.js';
import {serve,deskId} from '../lib/service.js';
const now=Date.UTC(2026,11,5,10), secret=randomUUID();
const empty=()=>({...newDesk(now),queue:[],active:null});
const act=(d,c,t=now)=>change(d,{version:d.version,requestId:randomUUID(),...c},t);
const add=(d,type,t=now,due=null,present=false)=>act(d,{kind:'add',name:'Demo Guest',type,due,present},t);
test('seeded estimates include remaining service and earlier eligible guests',()=>{
 const v=view(newDesk(now),now,true);assert.deepEqual(v.queue.map(q=>[q.position,q.minutes]),[[1,7],[2,17],[null,null]]);assert.equal(v.queue[2].projectedMinutes,27);
});
test('overdue service stays active with a lower-bound zero estimate',()=>{const d=newDesk(now);assert.equal(view(d,now+15*MIN,true).queue[0].minutes,0);assert.throws(()=>act(d,{kind:'call',id:102}),/Finish/);});
test('walk-ins follow arrival and token order',()=>{let d=empty();add(d,'walk-in');add(d,'walk-in');assert.equal(nextTicket(d,now).id,105);});
test('checked-in appointment wins exact tie, earlier walk-in keeps place',()=>{let d=empty();add(d,'walk-in',now-MIN);add(d,'walk-in');add(d,'appointment',now,now,true);assert.deepEqual(view(d,now,true).queue.map(t=>t.id),[105,107,106]);});
test('early appointment waits until slot; future-only queue leaves chair idle',()=>{let d=empty();add(d,'appointment',now,now+5*MIN,true);assert.equal(nextTicket(d,now),undefined);assert.equal(view(d,now,true).queue[0].minutes,5);add(d,'walk-in');assert.equal(nextTicket(d,now).id,106);});
test('late arrival joins at actual check-in and absent guest is never called',()=>{let d=empty();add(d,'appointment',now,now-MIN);add(d,'walk-in',now+MIN);assert.equal(nextTicket(d,now),undefined);act(d,{kind:'arrive',id:105},now+2*MIN);assert.equal(nextTicket(d,now+3*MIN).id,106);});
test('call starts service, finish releases chair, empty case is safe',()=>{let d=empty();add(d,'walk-in');act(d,{kind:'call',id:105});assert.equal(d.active.id,105);act(d,{kind:'finish',id:105});assert.equal(d.completed,1);assert.equal(d.active,null);assert.deepEqual(view(d,now,true).queue,[]);assert.throws(()=>act(d,{kind:'call',id:105}));});
test('duplicate request id adds one ticket; stale staff action cannot advance chair',()=>{const d=empty(),cmd={kind:'add',type:'walk-in',name:'Demo Guest',requestId:randomUUID()};act(d,cmd);act(d,cmd);assert.equal(d.queue.length,1);assert.throws(()=>act(d,{kind:'call',id:105,version:0}),/changed/);});
test('reject blank, oversized, invalid type and invalid slot',()=>{for(const patch of [{name:' '},{name:'x'.repeat(61)},{type:'other'},{type:'appointment',due:null},{type:'appointment',due:now+8*24*60*MIN}])assert.throws(()=>act(empty(),{kind:'add',name:'Demo',type:'walk-in',...patch}));});
test('public projection omits names and staff key',()=>{const v=JSON.stringify(view(newDesk(now),now,false));assert.ok(!v.includes('name'));assert.ok(!v.includes('Vale'));});
function store(){const rows=new Map();return {get:async k=>rows.get(k)??null,cas:async(k,old,next)=>{if((rows.get(k)??null)!==old)return false;rows.set(k,next);return true;}}}
test('separate desk isolation, unknown board 404, public writes denied',async()=>{const db=store();const v=await serve(db,{method:'GET',secret});assert.equal(v.id,deskId(secret));const publicResult=await serve(db,{method:'GET',id:v.id});assert.ok(!('name' in publicResult.active));await assert.rejects(serve(db,{method:'GET',id:deskId(randomUUID())}),e=>e.status===404);await assert.rejects(serve(db,{method:'POST',id:v.id}),e=>e.status===403);});
test('concurrent adds get unique tokens without lost updates',async()=>{const db=store();await serve(db,{method:'GET',secret});await Promise.all(Array.from({length:6},()=>serve(db,{method:'POST',secret,cmd:{kind:'add',type:'walk-in',name:'Demo',requestId:randomUUID()}})));const d=await serve(db,{method:'GET',secret});assert.equal(d.queue.length,9);assert.equal(new Set(d.queue.map(q=>q.id)).size,9);});
test('concurrent finish advances once',async()=>{const db=store();const d=await serve(db,{method:'GET',secret});const out=await Promise.allSettled([1,2].map(()=>serve(db,{method:'POST',secret,cmd:{kind:'finish',id:d.active.id,version:0,requestId:randomUUID()}})));assert.equal(out.filter(a=>a.status==='fulfilled').length,1);assert.equal((await serve(db,{method:'GET',secret})).completed,1);});
