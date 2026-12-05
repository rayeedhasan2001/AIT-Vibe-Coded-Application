import {createHash} from 'node:crypto';
import {change,DeskError,newDesk,view} from './queue.js';
export const deskId=secret=>createHash('sha256').update(secret).digest('hex');
export async function serve(store,{method,secret,id,cmd},clock=Date.now) {
  if(!['GET','POST'].includes(method)) throw new DeskError('Method unavailable.',405);
  const staff=typeof secret==='string' && /^[a-f0-9-]{36}$/.test(secret);
  if(method==='POST' && !staff) throw new DeskError('Open the staff desk to change the queue.',403);
  id=staff?deskId(secret):id;
  if(typeof id!=='string'||!/^[a-f0-9]{64}$/.test(id)) throw new DeskError('Invalid desk link.',400);
  const key='alder:v1:'+id;
  for(let i=0;i<8;i++){
    const old=await store.get(key),now=clock();
    if(old===null&&!staff) throw new DeskError('This desk is no longer available.',404);
    const state=old===null?newDesk(now):JSON.parse(old);
    const updated=method==='POST'?change(state,cmd,now):false;
    if((old===null||updated) && !await store.cas(key,old,JSON.stringify(state))) continue;
    return {id,...view(state,now,staff)};
  }
  throw new DeskError('Desk is busy. Please retry.',409);
}
