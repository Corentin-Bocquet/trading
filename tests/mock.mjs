// Faux Supabase (REST + temps réel) pour tester l'app sans réseau
export function nouvelleBase(){
  const UID = 'u-123';
  return { UID, log:[], sessions:[], profiles:{ [UID]:{ id:UID, pseudo:'Testeur', level:1, xp:0, best_score:0,
    rounds_played:0, total_calls:0, sessions_played:0, cash:10000, ruines:0 } } };
}
export async function brancher(page, DB, opts = {}){
  await page.route('https://nrhkijgxbxslczutjrev.supabase.co/**', async route => {
    const req = route.request(), u = new URL(req.url()), m = req.method();
    DB.log.push(m+' '+u.pathname+u.search);
    const json = (s, b) => route.fulfill({ status:s, contentType:'application/json', body:JSON.stringify(b) });
    if(opts.down) return route.abort();
    const auth = req.headers()['authorization']||'';
    if(u.pathname==='/auth/v1/health') return json(200,{});
    if(u.pathname==='/auth/v1/user'){ if(opts.expired && auth.includes('tok-old')) return json(401,{msg:'JWT expired'});
      return json(200,{id:DB.UID, email:'t@t.fr'}); }
    if(u.pathname==='/auth/v1/token') return json(200,{access_token:'tok-new', refresh_token:'ref-2', user:{id:DB.UID}});
    if(u.pathname==='/rest/v1/cyc_profiles'){
      if(opts.expired && auth.includes('tok-old')) return json(401,{message:'JWT expired'});
      if(m==='GET'){
        if(u.search.includes('id=eq.')) return json(200,[DB.profiles[DB.UID]]);
        return json(200, Object.values(DB.profiles).concat([{id:'pirate', pseudo:'<img src=x onerror="window.__xss=1">', level:2, xp:50, cash:99999, avatar:"x') ; background:red; x('"}]));
      }
      if(m==='PATCH'){ Object.assign(DB.profiles[DB.UID], JSON.parse(req.postData()||'{}')); return json(204,null); }
      if(m==='POST') return json(201,[DB.profiles[DB.UID]]);
    }
    if(u.pathname==='/rest/v1/cyc_sessions'){
      if(m==='GET') return json(200, DB.sessions);
      if(m==='POST'){ DB.sessions.push(JSON.parse(req.postData())); return json(201,null); }
    }
    return json(200,[]);
  });
}
// serveur Phoenix minimal partagé par plusieurs navigateurs
const topics = {};
export function hubTempsReel(ws){
  const mine = new Map(); const send=(w,o)=>{ try{ w.send(JSON.stringify(o)); }catch(e){} };
  ws.onMessage(raw=>{
    const m = JSON.parse(raw); const T = topics[m.topic] = topics[m.topic] || {socks:new Set(), pres:{}};
    if(m.event==='phx_join'){ T.socks.add(ws); mine.set(m.topic, m.payload.config.presence.key);
      send(ws,{topic:m.topic,event:'phx_reply',payload:{status:'ok'},ref:m.ref});
      send(ws,{topic:m.topic,event:'presence_state',payload:Object.fromEntries(Object.entries(T.pres).map(([k,v])=>[k,{metas:[v]}]))}); }
    else if(m.event==='presence'){ const k=mine.get(m.topic); T.pres[k]=m.payload.payload;
      T.socks.forEach(w=>send(w,{topic:m.topic,event:'presence_diff',payload:{joins:{[k]:{metas:[m.payload.payload]}},leaves:{}}})); }
    else if(m.event==='broadcast') T.socks.forEach(w=>send(w,{topic:m.topic,event:'broadcast',payload:m.payload}));
    else if(m.event==='phx_leave') partir(m.topic);
  });
  function partir(t){ const T=topics[t]; if(!T) return; const k=mine.get(t); T.socks.delete(ws); delete T.pres[k]; mine.delete(t);
    T.socks.forEach(w=>send(w,{topic:t,event:'presence_diff',payload:{joins:{},leaves:{[k]:{}}}})); }
  ws.onClose(()=>[...mine.keys()].forEach(partir));
}
