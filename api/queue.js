import {redisStore} from '../lib/store.js';
import {serve} from '../lib/service.js';
import {DeskError} from '../lib/queue.js';
export function handler(getStore) {
  return async (req,res)=>{
    res.setHeader('Cache-Control','private, no-store');
    res.setHeader('Content-Type','application/json');
    try{
      const url=new URL(req.url,'http://localhost');
      let cmd=req.body;
      if(typeof cmd==='string'){try{cmd=JSON.parse(cmd)}catch{throw new DeskError('Invalid JSON.');}}
      const data=await serve(getStore(),{method:req.method,id:url.searchParams.get('desk'),secret:req.headers['x-desk-key'],cmd});
      res.statusCode=200;res.end(JSON.stringify(data));
    }catch(e){
      res.statusCode=e.status??503;
      res.end(JSON.stringify({error:e instanceof DeskError?e.message:'Shared queue unavailable. Check the Redis connection and retry.'}));
    }
  };
}
export default handler(()=>redisStore(process.env));
