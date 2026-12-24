// الاتصال بقاعدة البيانات. المفتاح ده عام ومسموح يبان؛ الحماية في قواعد الأمان (supabase/schema.sql)
const DB_URL='https://qwjdnclosfsgvgwrwwwl.supabase.co',DB_KEY='sb_publishable_-AL6tPi7saXelTwbPAfwlw_-FVtzu4j';
const sb=supabase.createClient(DB_URL,DB_KEY);
const cleanName=s=>String(s||'').trim().toLowerCase().replace(/\s+/g,' ');
// لازم تفضل زي اللي في supabase/functions/staff/index.ts
const nameMail=n=>'u'+[...new TextEncoder().encode(cleanName(n))].map(b=>b.toString(16).padStart(2,'0')).join('')+'@abdelsalamfarag614-byte.github.io';
const makeStore=net=>{
 const bad=e=>{console.error(e);throw{code:e.code==='42501'?'invalid_argument':'unavailable',message:e.message}};
 const ok=r=>{if(r.error)bad(r.error);return r.data};
 const snap=(id,v)=>({id,exists:!!v,data:()=>v,metadata:{fromCache:false}});
 const subs=new Set();let timer;
 const pull=async s=>{const n=++s.asked;try{const v=await s.get();if(!subs.has(s)||n<s.shown)return;s.shown=n;net(true);s.next(v)}catch(e){net(false)}};
 const kick=()=>{clearTimeout(timer);timer=setTimeout(()=>subs.forEach(pull),80)};
 const on=(get,next)=>{const s={get,next,asked:0,shown:0};subs.add(s);pull(s);return()=>subs.delete(s)};
 sb.channel('docs').on('postgres_changes',{event:'*',schema:'public',table:'docs'},kick).subscribe(st=>{if(st==='SUBSCRIBED')kick()});
 setInterval(kick,15000);addEventListener('online',kick);document.addEventListener('visibilitychange',()=>{if(!document.hidden)kick()});
 const doc=p=>{const i=p.lastIndexOf('/'),col=p.slice(0,i),id=p.slice(i+1);
  const get=async()=>snap(id,ok(await sb.from('docs').select('data').eq('col',col).eq('id',id).maybeSingle())?.data);
  return{id,get,onSnapshot:n=>on(get,n),
   set:async data=>{ok(await sb.from('docs').upsert({col,id,data,updated_at:new Date().toISOString()}));kick()},
   update:async p=>{if(!ok(await sb.rpc('doc_merge',{c:col,i:id,p})))throw{code:'invalid_argument'};kick()},
   delete:async()=>{ok(await sb.from('docs').delete().eq('col',col).eq('id',id));kick()},
   acquire:async o=>{const ms=ok(await sb.rpc('door_lock',{h:o.holder,ttl:o.ttlMs}));return ms?{acquired:false,expiresAt:new Date(Date.now()+ms).toISOString()}:{acquired:true}}}};
 const collection=col=>{const get=async()=>({metadata:{fromCache:false},docs:ok(await sb.from('docs').select('id,data').eq('col',col).order('id')).map(r=>snap(r.id,r.data))});
  return{get,onSnapshot:n=>on(get,n),doc:id=>doc(col+'/'+(id||crypto.randomUUID()))}};
 return{doc,collection}};
const staffCall=async body=>{const{data,error}=await sb.functions.invoke('staff',{body});if(!error)return data;let m='مفيش اتصال، جرّب تاني';try{m=(await error.context.json()).error||m}catch{}throw{say:m}};
