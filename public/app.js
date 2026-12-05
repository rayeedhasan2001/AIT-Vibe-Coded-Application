const $=id=>document.getElementById(id);
const publicBoard=location.pathname.replace(/\/$/,'')==='/status';
let secret, desk, busy=false, refreshing=false, lastData, pendingAdd, generation=0;
const present=$('present'),slot=$('slot'),form=$('form');
const localTime=t=>new Date(t).toLocaleString(undefined,{weekday:'short',hour:'numeric',minute:'2-digit'});
function note(msg){$('feedback').textContent=msg;}
function fail(msg){$('alert').textContent=msg;$('alert').hidden=!msg;}
function elem(tag,value,cls){const e=document.createElement(tag);if(value!==undefined)e.textContent=value;if(cls)e.className=cls;return e;}
function visit(t){return t.type==='walk-in'?'Walk-in':'Appointment';}
async function request(cmd){
  const url='/api/queue'+(publicBoard?'?desk='+encodeURIComponent(desk||''):'');
  const r=await fetch(url,{method:cmd?'POST':'GET',cache:'no-store',headers:{...(publicBoard?{}:{'x-desk-key':secret}),...(cmd?{'Content-Type':'application/json'}:{})},body:cmd?JSON.stringify(cmd):undefined,signal:AbortSignal.timeout(10000)});
  const data=await r.json();if(!r.ok)throw Error(data.error||'Queue request failed.');return data;
}
function render(d){
  lastData=d;
  $('current').textContent=d.active?.token??'Idle';
  $('activeDetail').textContent=d.active?(publicBoard?'Now being served':d.active.name+' · '+visit(d.active)):'Chair available';
  const next=d.queue.find(q=>q.id===d.nextId);
  $('next').textContent=next?.token??'—';$('nextDetail').textContent=next?(publicBoard?'Ready to be called':next.name):'No eligible guest';
  $('action').textContent=d.active?'Finish visit':'Call next';
  $('action').disabled=busy||(!d.active&&!next);
  $('actionNote').textContent=d.completed+' completed at this desk';
  $('count').textContent=d.queue.length+' listed';$('rows').replaceChildren();
  for(const q of d.queue){
    const row=elem('article',undefined,'row'),tok=elem('div'),info=elem('div'),end=elem('div',undefined,'end');
    tok.append(elem('strong',q.token),elem('small',q.position?'Position '+q.position:'Scheduled'));
    info.append(elem('span',publicBoard?visit(q):q.name),elem('small',(publicBoard?'':visit(q)+' · ')+q.status));
    if(q.due)info.append(elem('small','Slot '+localTime(q.due)));
    const minutes=q.minutes??q.projectedMinutes;
    end.append(elem('span',minutes===0?(d.active?'Due now':'Ready now'):'~'+minutes+' min','tag'));
    if(q.position===null){end.append(elem('small','If checked in'));if(!publicBoard){const b=elem('button','Check in','mini');b.disabled=busy;b.onclick=()=>mutate({kind:'arrive',id:q.id,version:d.version});end.append(b);}}
    row.append(tok,info,end);$('rows').append(row);
  }
  if(!d.queue.length)$('rows').append(elem('p','No guests waiting.','empty'));
  $('timing').textContent='Estimated waits assume 10 minutes per visit. Updated '+new Date(d.now).toLocaleTimeString()+'.';
  if(!publicBoard){$('publicLink').href='/status?desk='+d.id;$('publicLink').hidden=false;$('submit').disabled=busy;}
}
async function refresh(){
  if(busy||refreshing)return;refreshing=true;const gen=generation;
  try{const d=await request();if(gen===generation){render(d);fail('');}}
  catch(e){if(gen===generation)fail(e.message+' The board will retry automatically.');}
  finally{refreshing=false;}
}
async function mutate(input){
  if(busy)return;busy=true;generation++;if(lastData)render(lastData);
  let success=false;
  try{
    const cmd={requestId:crypto.randomUUID(),...input};
    const d=await request(cmd);success=true;fail('');
    if(input.kind==='add'){form.reset();toggle();pendingAdd=null;note('Guest added to the desk.');}
    else note(input.kind==='call'?'Called '+d.active.token:input.kind==='finish'?'Visit completed.':'Guest checked in.');
    render(d);
  }catch(e){fail(e.message);try{render(await request());}catch{}}
  finally{busy=false;if(lastData)render(lastData);}
  return success;
}
function toggle(){const a=form.elements.type.value==='appointment';$('appointmentFields').hidden=!a;slot.required=a;}
form.onchange=toggle;
form.onsubmit=e=>{e.preventDefault();const type=form.elements.type.value;
  const data={kind:'add',name:$('name').value,type,present:present.checked,due:type==='appointment'?new Date(slot.value).getTime():null};
  const signature=JSON.stringify(data);if(pendingAdd?.signature!==signature)pendingAdd={signature,key:crypto.randomUUID()};
  mutate({...data,requestId:pendingAdd.key});};
$('action').onclick=()=>{if(!lastData)return;const {active,nextId,version}=lastData;mutate({kind:active?'finish':'call',id:active?.id??nextId,version});};
if(publicBoard){desk=new URLSearchParams(location.search).get('desk');document.body.classList.add('public');$('heading').textContent='Customer board';$('viewLabel').textContent='Public status';$('listHint').textContent='Find your token to see your position and estimated wait.';$('formPanel').hidden=true;$('actionPanel').hidden=true;document.title='Alder Salon · Customer board';}
else{try{secret=localStorage.getItem('alder.staff');if(!secret){secret=crypto.randomUUID();localStorage.setItem('alder.staff',secret);}}catch{fail('Enable browser storage to use the staff desk.');}}
if(publicBoard||secret){refresh();setInterval(()=>{if(!document.hidden)refresh();},5000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});}
