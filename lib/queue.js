export const MIN = 60000, SLOT = 10 * MIN;
export class DeskError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}
function ticket(id, name, type, created, due, arrived) {
  return {id, name, type, created, due, arrived};
}
export function newDesk(now) {
  return {version: 0, next: 105, completed: 0, receipts: [],
    active: {...ticket(101,'Mira Vale','walk-in',now-14*MIN,null,now-14*MIN),started:now-3*MIN},
    queue:[ticket(102,'Ira Sen','walk-in',now-8*MIN,null,now-8*MIN),
      ticket(103,'Noor Lane','appointment',now-10*MIN,now-2*MIN,now-6*MIN),
      ticket(104,'Ari Moss','appointment',now,now+18*MIN,null)]};
}
export const token = id => 'A-'+id;
function eligibleAt(t) { return Math.max(t.due ?? t.created, t.arrived ?? Infinity); }
function compare(a,b,timeOf) {
  return timeOf(a)-timeOf(b) || Number(b.type==='appointment')-Number(a.type==='appointment') || a.id-b.id;
}
export function nextTicket(d,now) {
  return d.queue.filter(t=>eligibleAt(t)<=now).sort((a,b)=>compare(a,b,eligibleAt))[0];
}
export function change(d,cmd,now) {
  if (!cmd || typeof cmd!=='object' || !/^[\w-]{12,80}$/.test(cmd.requestId??'')) throw new DeskError('Invalid request.');
  if(d.receipts.includes(cmd.requestId)) return false;
  if(cmd.kind==='add'){
    if(d.queue.length>=100) throw new DeskError('This demo desk has reached 100 waiting tickets.',409);
    const name=typeof cmd.name==='string'?cmd.name.trim():'';
    if(!name || name.length>60) throw new DeskError('Enter a fictional name of 1–60 characters.');
    if(!['walk-in','appointment'].includes(cmd.type)) throw new DeskError('Select a visit type.');
    let due=null;
    if(cmd.type==='appointment'){
      due=cmd.due;
      if(!Number.isSafeInteger(due)||due<now-24*60*MIN||due>now+7*24*60*MIN) throw new DeskError('Choose a slot within the last 24 hours or next 7 days.');
    }
    d.queue.push(ticket(d.next++,name,cmd.type,now,due,due===null || cmd.present===true?now:null));
  }else{
    if(cmd.version!==d.version) throw new DeskError('The desk changed. Review the refreshed queue and try again.',409);
    if(cmd.kind==='call'){
      if(d.active) throw new DeskError('Finish the current visit first.',409);
      const n=nextTicket(d,now);
      if(!n || n.id!==cmd.id) throw new DeskError('The next eligible token changed. Refresh and try again.',409);
      d.active={...n,started:now}; d.queue=d.queue.filter(t=>t.id!==n.id);
    }else if(cmd.kind==='finish'){
      if(!d.active||d.active.id!==cmd.id) throw new DeskError('This visit is no longer active.',409);
      d.active=null; d.completed++;
    }else if(cmd.kind==='arrive'){
      const t=d.queue.find(t=>t.id===cmd.id);
      if(!t || t.arrived!==null) throw new DeskError('This token cannot be checked in.',409);
      t.arrived=now;
    }else throw new DeskError('Unknown action.');
  }
  d.version++; d.receipts.push(cmd.requestId);d.receipts=d.receipts.slice(-512);return true;
}
export function view(d,now,staff) {
  // Checked-in guests have definite eligibility times. Unarrived bookings get slot info only.
  const checked=d.queue.filter(t=>t.arrived!==null).sort((a,b)=>compare(a,b,eligibleAt));
  const booked=d.queue.filter(t=>t.arrived===null).sort((a,b)=>a.due-b.due || a.id-b.id);
  let cursor=d.active?Math.max(now,d.active.started+SLOT):now;
  function item(t) {return {id:t.id,token:token(t.id),type:t.type,due:t.due,...(staff?{name:t.name}:{})};}
  const queue=checked.map((t,i)=>{
    cursor=Math.max(cursor,eligibleAt(t));
    const row={...item(t),position:i+1,minutes:Math.ceil((cursor-now)/MIN),status:eligibleAt(t)>now?'Upcoming':'Waiting'};
    cursor+=SLOT;return row;
  });
  for(const t of booked) {
    const assumed={...t,arrived:Math.max(now,t.due)};
    const ahead=checked.filter(other=>compare(other,assumed,eligibleAt)<0).length;
    const afterAhead=ahead ? now+(queue[ahead-1].minutes+10)*MIN : now;
    const starts=Math.max(assumed.arrived,afterAhead,d.active?d.active.started+SLOT:now);
    queue.push({...item(t),status:'Awaiting arrival',position:null,minutes:null,
      projectedMinutes:Math.ceil((starts-now)/MIN)});
  }
  return {version:d.version,now,active:d.active?{...item(d.active),started:d.active.started}:null,
    nextId:nextTicket(d,now)?.id??null,queue,completed:d.completed};
}
