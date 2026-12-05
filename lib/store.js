// Exact previous bytes form the compare-and-set guard, including initial creation.
const CAS = "local old=redis.call('GET',KEYS[1]); if (not old and ARGV[1]=='') or old==ARGV[1] then redis.call('SET',KEYS[1],ARGV[2],'EX',1209600); return 1 end; return 0";
export function redisStore(env) {
  const url=env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL;
  const token=env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN;
  if(!url||!token) throw Error('Missing shared store configuration.');
  async function run(command){
    const r=await fetch(url,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(command),signal:AbortSignal.timeout(6000)});
    if(!r.ok) throw Error('Shared store unavailable.');
    const data=await r.json(); if(data.error) throw Error('Shared store command failed.');return data.result;
  }
  return {get:key=>run(['GET',key]),cas:async(key,old,next)=>(await run(['EVAL',CAS,1,key,old??'',next]))===1};
}
