import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
import {handler} from './api/queue.js';
import {redisStore} from './lib/store.js';
const db=new DatabaseSync(process.env.DESK_DB||'.queue-data.sqlite');
db.exec('CREATE TABLE IF NOT EXISTS desks (id TEXT PRIMARY KEY, state TEXT NOT NULL)');
const local={get:key=>db.prepare('SELECT state FROM desks WHERE id=?').get(key)?.state??null,
  cas:(key,old,next)=>Boolean((old===null?db.prepare('INSERT OR IGNORE INTO desks VALUES (?,?)').run(key,next):db.prepare('UPDATE desks SET state=? WHERE id=? AND state=?').run(next,key,old)).changes)};
const api=handler(()=>process.env.UPSTASH_REDIS_REST_URL||process.env.KV_REST_API_URL?redisStore(process.env):local);
const files={'/':'index.html','/status':'index.html','/style.css':'style.css','/app.js':'app.js'};
const web=http.createServer(async(req,res)=>{
  try{
    const path=new URL(req.url,'http://localhost').pathname;
    if(path==='/api/queue'){let body='';for await(const chunk of req){body+=chunk;if(body.length>8192){res.writeHead(413).end();return;}}req.body=body||null;await api(req,res);return;}
    if(!Object.hasOwn(files,path)){res.writeHead(404).end();return;}
    const file=files[path];res.setHeader('Content-Type',file.endsWith('css')?'text/css':file.endsWith('js')?'text/javascript':'text/html; charset=utf-8');
    res.end(await readFile(new URL('./public/'+file,import.meta.url)));
  }catch{res.writeHead(500).end();}
});
web.listen(Number(process.env.PORT||3000),'0.0.0.0',()=>console.log('Alder Salon: '+web.address().port));
