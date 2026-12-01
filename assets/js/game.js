/* ============================================================
   LOGIQUE DE JEU
   Une partie = un vrai cycle de marché découpé en manches.
   Le portefeuille est le même d'une partie à l'autre.
   ============================================================ */
function priceAt(i){ return G.ser.ohlc[i][3]; }

/* scénarios disponibles dans le marché choisi */
function scenariosDuMarche(m){
  const A = CATALOGUE.assets;
  const dans = k => {
    const c = A[k] ? A[k].cat : [];
    if(m.cat==='tout') return true;
    if(m.cat==='secteur') return c.includes(m.sous);
    if(m.cat==='entreprise') return m.asset ? k===m.asset : c.includes('entreprise');
    return c.includes(m.cat);
  };
  const list = CATALOGUE.scenarios.filter(s=>dans(s.a));
  return list.length ? list : CATALOGUE.scenarios;
}

/* découpe le cycle en N manches régulières, entre 5 et 25 */
function construireManches(sc, n){
  const a = sc.decs[0], b = sc.end;
  const pas = Math.max(2, Math.floor((b-a)/n));
  const d = [];
  for(let i=0;i<n;i++) d.push(a + i*pas);
  return d;
}

/* difficulté d'un actif : sert à pondérer les récompenses */
function difficulte(key){
  const v = (CATALOGUE.assets[key]||{}).vol || 30;
  return Math.round(clamp(v/32, .8, 1.8)*100)/100;
}

/* ---------- partie en cours : sauvegardée à chaque manche ---------- */
function sauverPartie(){
  if(!G.sc || G.done) return;
  try{
    localStorage.setItem('cyc_partie', JSON.stringify({
      uid:localStorage.getItem('cyc_uid'), id:G.sc.id, end:G.sc.end, decs:G.decs, round:G.round,
      cash:G.cash, units:G.units, cost:G.cost, totSpent:G.totSpent, totUnits:G.totUnits,
      capital:G.capital, horsJeu:G.horsJeu, actions:G.actions, marche:G.marche, defi:G.defi||null,
      t:Date.now()}));
  }catch(e){}
}
function partieEnCours(){
  try{
    const p = JSON.parse(localStorage.getItem('cyc_partie')||'null');
    if(!p || !p.id || !Array.isArray(p.decs)) return null;
    if(p.uid && p.uid !== localStorage.getItem('cyc_uid')) return null;
    if(!CATALOGUE.scenarios.find(s=>s.id===p.id)) return null;
    return p;
  }catch(e){ return null; }
}
function oublierPartie(){ try{ localStorage.removeItem('cyc_partie'); }catch(e){} }

async function reprendrePartie(p){
  const sc0 = CATALOGUE.scenarios.find(s=>s.id===p.id);
  show('s-game');
  $('#t-marche').textContent = NOM_MARCHE(p.marche);
  $('#t-round').textContent = 'CHARGEMENT…';
  try{ G.ser = await chargerSerie(sc0.a); }
  catch(e){ $('#t-round').textContent = 'DONNÉES INDISPONIBLES'; return; }
  G.sc = Object.assign({}, sc0, {end:p.end||sc0.end});
  G.decs = p.decs; G.base = G.ser.ohlc[G.decs[0]][3];
  G.round = clamp(p.round|0, 0, G.decs.length-1);
  Object.assign(G, {cash:p.cash, units:p.units, cost:p.cost, totSpent:p.totSpent,
    totUnits:p.totUnits, capital:p.capital, horsJeu:p.horsJeu||0, actions:p.actions||[]});
  G.done = false; G.revealPrices = false; G.showMA = false;
  G.defi = p.defi || null;
  if(G.defi) $('#t-marche').textContent = 'DÉFI DU JOUR';
  applyMode(); modeRevue(false);
  setupRound();
}

async function startSession(forcedId, defi){
  G.defi = defi || null;
  const pool = scenariosDuMarche(G.marche);
  let sc;
  if(forcedId) sc = CATALOGUE.scenarios.find(s=>s.id===forcedId);
  if(!sc){
    const last = localStorage.getItem('cyc_last');
    const dispo = pool.filter(s=>s.id!==last);
    sc = (dispo.length?dispo:pool)[Math.floor(Math.random()*(dispo.length?dispo.length:pool.length))];
  }
  localStorage.setItem('cyc_last', sc.id);

  show('s-game');
  $('#t-marche').textContent = G.defi ? 'DÉFI DU JOUR' : NOM_MARCHE(G.marche);
  $('#t-round').textContent = 'CHARGEMENT…';
  try{ G.ser = await chargerSerie(sc.a); }
  catch(e){ $('#t-round').textContent = 'DONNÉES INDISPONIBLES'; return; }

  G.sc = sc;
  // le défi se joue pour tout le monde en 10 manches, pour que les notes se comparent
  G.decs = construireManches(sc, G.defi ? 10 : clamp(Math.round(G.reglages.manches||10), 5, 25));
  G.base = G.ser.ohlc[G.decs[0]][3];
  const total = Math.max(SEUIL_RUINE, G.prof.cash || CAPITAL_DEPART);
  const part = clamp(G.reglages.part||1, 0.05, 1);
  G.capital = Math.max(1, Math.round(total*part));   // ce qui entre en jeu
  G.horsJeu = total - G.capital;                     // ce qui reste au chaud
  G.round = 0; G.cash = G.capital; G.units = 0; G.cost = 0;
  G.totSpent = 0; G.totUnits = 0;
  G.actions = []; G.done = false; G.revealPrices = false; G.showMA = false;
  applyMode(); modeRevue(false);
  setupRound();
}

function setupRound(){
  const sc = G.sc;
  G.decIdx = G.decs[G.round];
  G.endVisible = G.decIdx;
  const avail = G.decIdx - sc.start + 1;
  G.reqSpan = Math.min(avail, 208);            // 4 ans de recul suffisent
  G.view.span = Math.min(avail, 62);
  G.view.scale = (G.ser.ohlc[G.decIdx][3] / G.ser.ohlc[sc.start][3] > 4) ? 'log' : 'lin';
  G.availMax = avail;
  G.gateOK = !G.gateOn;
  G.maxSpanSeen = G.view.span;
  $('#t-round').textContent = 'MANCHE '+(G.round+1)+' / '+G.decs.length;
  updateGate(); updateHUD(); Chart.resize(); Chart.draw(); resetCard();
  sauverPartie();
  Audio_.play('whoosh');
}

function updateHUD(){
  const p = priceAt(G.decIdx);
  const valeur = G.cash + G.units*p;
  $('#t-cash').textContent = fmt(G.cash);
  $('#t-inv').textContent  = fmt(G.units*p);
  $('#t-pal').textContent  = G.actions.filter(a=>a.type==='buy').length;
  $('#t-pru').textContent  = G.units>0 ? fmt2(G.cost/G.units/G.base*100) : '—';
  $('#t-lvl').textContent  = G.prof.level;
  $('#t-xp').textContent   = fmt(G.prof.xp)+' XP';
  $('#t-xpbar').style.width = clamp(missionDone()/missionsNiveau()*100,0,100)+'%';
  $('#hint-up').style.opacity = G.units>0 ? 1 : .25;
  $('#uphint').classList.toggle('on', G.units>0);

  // bandeau du mode simple : argent restant, argent placé, paliers posés
  const nb = G.actions.filter(a=>a.type==='buy').length;
  $('#m-cash').textContent  = dollars(G.cash);
  $('#m-place').textContent = dollars(G.units*p);
  $('#m-bar').style.width   = (valeur>0 ? clamp(G.cash/valeur*100, 0, 100) : 0)+'%';
  $('#m-pal').textContent   = nb;
  $('#t-dots').innerHTML = G.decs.map((_,i)=>
    `<i class="${i<G.round?'done':(i===G.round?'now':'')}"></i>`).join('');
}

/* retour plein écran après une décision : un mot, pas un pictogramme */
const MOT_VERDICT = {exc:'PARFAIT', cor:'BIEN', tie:'MOYEN', bad:'RATÉ'};
function flash(k){
  const f = $('#flash'); if(!f) return;
  f.firstElementChild.textContent = MOT_VERDICT[k] || 'BIEN';
  f.className = 'on v-'+k;
  clearTimeout(G._ft); G._ft = setTimeout(()=>f.className='', 900);
}

/* ---------- zoom et prise de recul ---------- */
function zoom(dir){
  const avail = G.decIdx - G.sc.start + 1;
  G.view.span = Math.round(clamp(G.view.span * (dir>0 ? 1/1.55 : 1.55), 26, avail));
  G.maxSpanSeen = Math.max(G.maxSpanSeen, G.view.span);
  Audio_.play('zoom'); updateGate(); Chart.draw();
}
function updateGate(){
  const sp = G.view.span, an = sp/52;
  const duree = an>=1.6 ? (an>=10?Math.round(an):an.toFixed(1).replace('.',','))+' ANS'
              : an>=0.95 ? '1 AN' : Math.round(sp/4.33)+' MOIS';
  const u = Chart.uniteVisible ? Chart.uniteVisible() : '';
  $('#t-span').textContent = duree + (u && u!=='SEM.' ? ' · '+u : '');
  $('#b-scale').textContent = G.view.scale==='log' ? 'LOG' : 'LIN';
  if(!G.gateOn || G.maxSpanSeen >= G.reqSpan) G.gateOK = true;

  const g = $('#gate');
  g.classList.toggle('top', G.mode!=='simple');
  g.classList.toggle('bottom', G.mode==='simple');

  if(!G.gateOn){
    g.classList.add('hide');
    $('#b-zout').classList.remove('pulse');
  }else if(G.gateOK){
    g.classList.add('ok');
    $('#b-zout').classList.remove('pulse');
    $('#gatetxt').textContent = 'Recul pris, tu peux décider';
    clearTimeout(G._gt); G._gt = setTimeout(()=>g.classList.add('hide'), 1600);
  }else{
    g.classList.remove('ok','hide');
    $('#b-zout').classList.add('pulse');
    const reste = Math.max(0.1, Math.round((G.reqSpan-G.maxSpanSeen)/52*10)/10);
    $('#gatetxt').innerHTML = G.mode==='simple'
      ? 'Appuie sur <b>−</b> pour dézoomer avant de jouer'
      : 'Dézoome d’abord : encore ~'+String(reste).replace('.',',')
        +' an'+(reste>=2?'s':'')+' de recul avant de pouvoir décider';
  }
  $('#card').classList.toggle('locked', !G.gateOK);
  if(typeof resetCardFace==='function') resetCardFace();
}
function refusDezoom(){
  const c = $('#card'), g = $('#gate');
  c.classList.remove('nope'); void c.offsetWidth; c.classList.add('nope');
  g.classList.remove('hide','beat'); void g.offsetWidth; g.classList.add('beat');
  $('#b-zout').classList.add('pulse');
  Audio_.play('click');
  setTimeout(()=>{ c.classList.remove('nope'); g.classList.remove('beat'); }, 500);
}

/* ============================================================
   INTERACTION : le geste est libre jusqu'à 100 %.
   Les paliers restent affichés comme repères, pas comme limites.
   ============================================================ */
(function swipe(){
  const card=$('#card'), tint=$('#tint'), gauge=$('#gauge'), fill=$('#gaugefill'),
        face=$('#face'), fbig=$('#f-big'), fsub=$('#f-sub');
  let x0=0,y0=0,drag=false,mode=null,val=0;
  const TH=40, COMMIT=78, RANGE=170, COMMIT_V=62, RANGE_V=130;

  // nom de la tranche engagée : un mot, compris tout de suite
  function tranche(v){
    if(v<=PALIER_SAGE) return {mot:'PALIER',  cls:'t1'};
    if(v<=PALIER_GROS) return {mot:'GROS',    cls:'t2'};
    if(v<0.99)         return {mot:'TRÈS GROS',cls:'t3'};
    return {mot:'TOUT', cls:'t4'};
  }

  function neutre(){
    fbig.className='big'; fbig.style.color='var(--txt)';
    const al=card.querySelector('.arrow.l'), ar=card.querySelector('.arrow.r');
    if(G.sc && !G.gateOK){
      al.textContent=''; ar.textContent='';
      face.className = 'face';
      fbig.innerHTML = '<span class="lockface">DÉZOOME D’ABORD</span>';
      fsub.textContent = 'prends du recul sur le cycle avant de décider';
      return;
    }
    al.innerHTML = '<u class="w-wait">ATTENDRE</u>';
    ar.innerHTML = '<u class="w-buy">ACHETER</u>';
    face.className = 'face bas';
    fbig.innerHTML = '<span class="swipehint">glisse ton doigt</span>';
    fsub.textContent = '';
  }
  window.resetCardFace = neutre;

  function render(dx,dy){
    face.className = 'face';
    const canSell = G.units>0;
    let m=null;
    if(dy < -TH && Math.abs(dy) > Math.abs(dx) && canSell) m='sell';
    else if(dx >  TH) m='buy';
    else if(dx < -TH) m='wait';
    mode=m;
    card.style.transform = m==='sell' ? `translate(0,${clamp(dy,-95,0)}px)`
      : `translate(${clamp(dx,-120,120)}px,0) rotate(${clamp(dx,-120,120)*0.03}deg)`;
    if(!m){ tint.style.opacity=0; gauge.style.opacity=0; neutre(); return; }

    const al=card.querySelector('.arrow.l'), ar=card.querySelector('.arrow.r');
    al.textContent=''; ar.textContent='';

    if(m==='buy'){
      const engage = dx >= COMMIT;
      const t = clamp((dx-COMMIT)/RANGE,0,1);
      val = engage ? clamp(0.01 + t*0.99, .01, 1) : 0;
      const eur = G.cash*val, tr = tranche(val);
      if(!engage){
        tint.style.background='linear-gradient(90deg,rgba(22,199,132,0),rgba(22,199,132,.18))';
        tint.style.opacity=1; gauge.style.opacity=0;
        fbig.innerHTML='<span class="w-buy act">ACHETER</span><span class="pousse">continue de glisser →</span>';
        fsub.textContent='le montant se règle en continuant';
        return;
      }
      tint.style.background='linear-gradient(90deg,rgba(22,199,132,0),rgba(22,199,132,.30))';
      tint.style.opacity=1; gauge.style.opacity=1;
      fill.style.width=(val*100)+'%';
      fill.className = 'g-buy '+tr.cls;
      fbig.innerHTML='<span class="w-buy act">ACHETER</span>'
        + '<span class="amt">'+Math.round(val*100)+'<small>%</small></span>'
        + '<span class="tranche '+tr.cls+'">'+tr.mot+'</span>';
      fsub.textContent = dollars(eur)+' sur '+dollars(G.cash)+' disponibles';
    }else if(m==='sell'){
      const engage = -dy >= COMMIT_V;
      const t = clamp((-dy-COMMIT_V)/RANGE_V,0,1);
      val = engage ? clamp(0.01 + t*0.99, .01, 1) : 0;
      const tr = tranche(val);
      if(!engage){
        tint.style.background='linear-gradient(0deg,rgba(59,130,246,0),rgba(59,130,246,.18))';
        tint.style.opacity=1; gauge.style.opacity=0;
        fbig.innerHTML='<span class="w-sell act">ENCAISSER</span><span class="pousse">continue vers le haut ↑</span>';
        fsub.textContent='le montant se règle en continuant';
        return;
      }
      tint.style.background='linear-gradient(0deg,rgba(59,130,246,0),rgba(59,130,246,.30))';
      tint.style.opacity=1; gauge.style.opacity=1;
      fill.style.width=(val*100)+'%';
      fill.className = 'g-sell '+tr.cls;
      fbig.innerHTML='<span class="w-sell act">ENCAISSER</span>'
        + '<span class="amt">'+Math.round(val*100)+'<small>%</small></span>'
        + '<span class="tranche '+tr.cls+'">'+tr.mot+'</span>';
      fsub.textContent = dollars(G.units*priceAt(G.decIdx)*val)+' récupérés';
    }else{
      val=0; tint.style.background='linear-gradient(270deg,rgba(134,141,154,0),rgba(134,141,154,.22))';
      tint.style.opacity=1; gauge.style.opacity=0;
      fbig.innerHTML='<span class="w-wait act">ATTENDRE</span>';
      fsub.textContent='aucune action ce tour';
    }
  }

  function down(e){
    if(G.revealing || G.done || !G.sc) return;
    if(!G.gateOK){ refusDezoom(); return; }
    Audio_.wake(); drag=true; card.style.transition='';
    x0=e.clientX; y0=e.clientY; card.setPointerCapture&&card.setPointerCapture(e.pointerId);
  }
  function move(e){ if(!drag) return; render(e.clientX-x0, e.clientY-y0); }
  function up(e){
    if(!drag) return; drag=false;
    const dx=e.clientX-x0, dy=e.clientY-y0;
    const far = mode==='sell' ? (-dy>=COMMIT_V)
              : mode==='wait' ? (-dx>=COMMIT) : (dx>=COMMIT);
    if(mode && far && (mode==='wait' || val>0)){ const m=mode, v=val; reset(); doAction(m,v); }
    else reset();
  }
  function reset(){
    card.style.transition='transform .22s cubic-bezier(.2,.9,.3,1)';
    card.style.transform='translate(0,0) rotate(0deg)';
    tint.style.opacity=0; gauge.style.opacity=0; mode=null; val=0;
    neutre();
    setTimeout(()=>card.style.transition='',230);
  }
  window.resetCard = reset;

  card.addEventListener('pointerdown',down);
  card.addEventListener('pointermove',move);
  card.addEventListener('pointerup',up);
  card.addEventListener('pointercancel',up);

  window.addEventListener('keydown',e=>{
    if(G.revealing||G.done||!G.sc) return;
    if(!G.gateOK && ['ArrowRight','ArrowLeft','ArrowUp'].includes(e.key)){ refusDezoom(); return; }
    if(e.key==='ArrowRight' && G.gateOK) doAction('buy',.15);
    if(e.key==='ArrowLeft'  && G.gateOK) doAction('wait',0);
    if(e.key==='ArrowUp' && G.units>0 && G.gateOK) doAction('sell',.25);
    if(e.key==='+'||e.key==='=') zoom(1);
    if(e.key==='-') zoom(-1);
  });
})();

/* ---------- exécution d'une décision ---------- */
function doAction(type, v){
  // aucune décision possible pendant l'animation, la prolongation ou le bilan
  if(G.done || G.revealing || G.pause || G.round >= G.decs.length) return;
  const i = G.decIdx, p = priceAt(i);
  let A = {type, i, price:p, pct:v, pctCap:0, date:G.ser.dates[i], recul:G.maxSpanSeen};
  if(type==='buy'){
    const eur = G.cash*v;
    G.cash -= eur; G.units += eur/p; G.cost += eur;
    G.totSpent += eur; G.totUnits += eur/p;
    A.eur = eur; A.pctCap = eur/G.capital;
    A.zone = zoneBuy(p); A.g = gradeBuy(A.zone);
    Audio_.play('coin');
  }else if(type==='sell'){
    const q = G.units*v, eur = q*p;
    G.cost -= G.cost*v; G.units -= q; G.cash += eur;
    A.eur = eur; A.pctCap = eur/G.capital;
    A.zone = zoneSell(p); A.g = gradeSell(A.zone);
    Audio_.play('sell');
  }else{
    A.zone = zoneBuy(p); A.g = gradeWait(A.zone);
    Audio_.play('swipe');
  }
  G.actions.push(A);
  if(A.g.k==='exc' || A.g.k==='bad') setTimeout(()=>Audio_.play(A.g.k==='exc'?'win':'fail'), 160);
  if(G.mode==='simple') flash(A.g.k); else toast(A.g.k, A.g.t);
  updateHUD();
  revealNext();
}

function toast(k, txt){
  const t=$('#toast'); t.className='toast '+k+' on';
  t.textContent = txt;
  clearTimeout(G._tt); G._tt=setTimeout(()=>t.classList.remove('on'),2300);
}

/* ---------- reveal : les bougies suivantes une par une ---------- */
function revealNext(){
  G.revealing = true;
  const sc=G.sc, target = Math.min(sc.end,
    (G.decs[G.round+1] !== undefined ? G.decs[G.round+1] : sc.end));
  clearInterval(G.anim);
  G.anim = setInterval(()=>{
    if(G.endVisible >= target){
      clearInterval(G.anim); G.revealing=false;
      G.round++;
      if(G.round >= G.decs.length) finDeManches(); else setupRound();
      return;
    }
    G.endVisible++;
    G.view.span = Math.min(G.view.span+1, G.endVisible-sc.start+1);
    Chart.draw();
  }, 46);
}

/* ---------- prolongation : uniquement si les bougies existent vraiment ---------- */
function manchesRestantes(){
  const dispo = G.ser.ohlc.length-1 - G.sc.end;
  const pas = Math.max(2, G.decs.length>1 ? G.decs[1]-G.decs[0] : G.sc.step);
  return {pas, possible: Math.floor(dispo/pas)};
}
function finDeManches(){
  const {possible} = manchesRestantes();
  if(possible < 1){ endSession(); return; }
  proposerProlongation(Math.min(5, possible), possible);
}
function prolonger(n){
  const {pas} = manchesRestantes();
  const depart = G.sc.end;
  for(let k=1;k<=n;k++){
    const i = depart + (k-1)*pas;
    if(i <= G.ser.ohlc.length-1) G.decs.push(i);
  }
  G.sc = Object.assign({}, G.sc, {end: Math.min(G.ser.ohlc.length-1, depart + n*pas)});
  $('#prolonge').classList.remove('on'); G.pause = false;
  setupRound();
}
function proposerProlongation(n, possible){
  const el = $('#prolonge');
  const ans = (possible*(manchesRestantes().pas))/52;
  el.querySelector('.pbody').innerHTML = `
    <div class="ptitre">LA PARTIE EST FINIE</div>
    <p class="expl">Ce qui s'est passé après existe vraiment dans l'historique :
    encore ${possible} manche${possible>1?'s':''} jouable${possible>1?'s':''},
    soit ${ans>=1?ans.toFixed(1).replace('.',','):('~'+Math.round(ans*12))} ${ans>=1?'ans':'mois'} de marché réel.
    Rien n'est inventé.</p>
    <button class="btn" id="p-plus">CONTINUER — ${n} MANCHE${n>1?'S':''} DE PLUS</button>
    <button class="btn ghost" id="p-stop">M'ARRÊTER LÀ ET VOIR LE BILAN</button>`;
  el.classList.add('on'); G.pause = true;
  $('#p-plus').onclick = ()=>{ Audio_.play('click'); prolonger(n); };
  $('#p-stop').onclick = ()=>{ Audio_.play('click'); el.classList.remove('on'); G.pause = false; endSession(); };
}

/* ============================================================
   BILAN DE PARTIE : le portefeuille suit d'une partie à l'autre
   ============================================================ */
function endSession(){
  G.done = true; G.revealPrices = true; G.showMA = true;
  oublierPartie();
  const sc=G.sc, ser=G.ser, last = priceAt(sc.end);
  const buys = G.actions.filter(a=>a.type==='buy'), sells = G.actions.filter(a=>a.type==='sell');
  const pru = G.totUnits ? G.totSpent/G.totUnits : null;
  const zPru = pru!=null ? zoneBuy(pru) : null;

  let score = 0;
  G.actions.forEach(a=>{
    const w = a.type==='wait' ? 1 : clamp(0.55 + a.pctCap*3, .55, 1.5);
    a.gained = Math.round(a.g.pts*w*10)/10; score += a.gained;
  });
  let bonus=[], maxP = buys.length? Math.max(...buys.map(b=>b.pctCap)) : 0;
  if(buys.length>=4){ score+=3; bonus.push(['+3','Entrée fractionnée sur '+buys.length+' paliers']); }
  else if(buys.length>0 && buys.length<=2){ score-=2; bonus.push(['−2','Trop peu de paliers : risque concentré']); }
  if(maxP>0.66){ score-=4; bonus.push(['−4','Un seul coup à '+Math.round(maxP*100)+' % du portefeuille']); }
  else if(maxP>0.35){ score-=2; bonus.push(['−2','Un coup à '+Math.round(maxP*100)+' % du portefeuille']); }
  if(sells.length>=1 && sells.every(s=>s.zone>=0.5)){ score+=2; bonus.push(['+2','Profits pris dans la moitié haute']); }
  score = Math.round(score*10)/10;

  // --- portefeuille : ce que vaut le compte à la fin du cycle
  const avant  = G.capital;
  const enJeu  = G.cash + G.units*last;
  const gainCycle = enJeu - avant;
  let valeur = (G.horsJeu||0) + enJeu;              // portefeuille complet
  let ruine = false;
  if(valeur < SEUIL_RUINE){ ruine = true; G.prof.ruines = (G.prof.ruines||0)+1;
    valeur = CAPITAL_DEPART; }
  G.prof.cash = Math.round(valeur);

  const bh = avant * (last/priceAt(G.decs[0]));
  const bons = G.actions.filter(a=>a.g.k==='exc'||a.g.k==='cor').length;

  // --- progression, pondérée par la difficulté de l'actif
  const diff = difficulte(sc.a);
  const avantNiv = G.prof.level;
  G.prof.missions += bons;
  G.prof.rounds   += G.actions.length;
  G.prof.sessions += 1;
  majSerie();
  const xpGain = Math.max(10, Math.round((25 + Math.max(0,score)*5 + bons*4) * diff));
  G.prof.xp += xpGain;
  G.prof.level = niveauDe(G.prof.missions);
  G.prof.best = Math.max(G.prof.best, Math.round(score*10)/10);
  const monte = G.prof.level > avantNiv;

  // de quoi nourrir « Tes stats » : où tombent les achats, le recul pris, le marché
  const zb = [0,0,0,0], K = {exc:0,cor:1,tie:2,bad:3};
  buys.forEach(a=>{ zb[K[a.g.k]]++; });
  const recul = G.actions.length
    ? Math.round(G.actions.reduce((t,a)=>t+(a.recul||0),0)/G.actions.length/52*10)/10 : null;
  const cat = G.defi ? 'defi' : (G.marche && G.marche.cat) || 'tout';
  const rec = {t:Date.now(), id:sc.id, a:sc.a, score, zPru, bons, xp:xpGain,
               n:G.actions.length, b:buys.length, zb, recul, cat, defi:G.defi||null,
               cash:G.prof.cash, gain:Math.round(gainCycle), ruine};
  if(G.defi){ try{ localStorage.setItem('cyc_defi', G.defi); }catch(e){} }
  G.hist.push(rec); saveLocal();
  Cloud.saveSession(rec, {score, zPru, bonus, valeur, bh, buys:buys.length, diff, zb, recul, cat});

  renderResult({sc,ser,last,buys,sells,pru,zPru,score,bonus,valeur:enJeu,bh,xpGain,bons,
                avant,gainCycle,ruine,diff,horsJeu:G.horsJeu||0});
  show('s-result');
  if(monte) setTimeout(()=>levelUpAnim(G.prof.level), 700);
  setTimeout(annoncerSucces, monte ? 3500 : 900);
}

/* ---------- revoir le graphique complet après le bilan ---------- */
function modeRevue(on){
  const c=$('#card'), h=$('.deck .hints'), b=$('#b-bilan');
  if(c) c.style.display = on ? 'none' : '';
  if(h) h.style.display = on ? 'none' : '';
  if(b) b.style.display = on ? '' : 'none';
}
