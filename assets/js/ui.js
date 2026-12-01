/* ============================================================
   INTERFACE : barre de missions, classement, montée de niveau,
   courbe de progression, écrans de bilan.
   Règle de cette interface : un mot, jamais un pictogramme seul.
   ============================================================ */
function athAt(i){ let m=0; for(let k=0;k<=i;k++) if(G.ser.ohlc[k][1]>m) m=G.ser.ohlc[k][1]; return m; }

/* encadré d'explication : une phrase, mise en valeur */
function expl(txt){ return `<p class="expl">${txt}</p>`; }

/* --- barre de progression "missions" --- */
function missionBar(){
  const total = missionsNiveau();
  const done = clamp(missionDone(), 0, total), reste = total-done;
  const p = done/total;
  let dots='';
  for(let k=0;k<Math.min(reste,9);k++) dots += '<s class="'+(k===0?'hot':'')+'"></s>';
  return `<div class="missionwrap"><div class="missioncard">
    <div class="mtop">
      <div class="mico"><b>${G.prof.level}</b><u>NIVEAU</u></div>
      <div class="mtxt"><b>Niveau ${G.prof.level}.</b> Encore ${reste} bonne${reste>1?'s':''} décision${reste>1?'s':''} pour passer au niveau ${G.prof.level+1}.</div>
    </div>
    <div class="mtrack">
      <div class="mfill" style="width:${clamp(p*100,9,100)}%"></div>
      <div class="mdots" style="left:calc(${clamp(p*100,9,100)}% + 16px);right:16px;justify-content:space-around">${dots}</div>
    </div>
    <div class="mfoot"><span>${done} sur ${total}</span>
      <span>${(G.prof.level+1)%5===0?'palier difficile':'niveau '+(G.prof.level+1)}</span></div>
  </div></div>`;
}

/* --- classement --- */
const SPARK='<svg width="13" height="13" viewBox="0 0 24 24" style="flex:0 0 auto"><path d="M12 0c.6 6.2 5.2 10.8 12 12-6.8 1.2-11.4 5.8-12 12-.6-6.2-5.2-10.8-12-12C6.8 10.8 11.4 6.2 12 0z" fill="currentColor"/></svg>';
const AVCOL=['#e0648a','#5b8def','#3fbf8f','#8b5cf6','#f59e0b','#ef4444'];
function avatar(nom, photo){
  photo = photoSure(photo);
  if(photo) return `<div class="av photo" style="background-image:url('${photo}')"></div>`;
  let h=0; for(const c of (nom||'?')) h=(h*31+c.charCodeAt(0))|0;
  const col=AVCOL[Math.abs(h)%AVCOL.length];
  return `<div class="av" style="background:linear-gradient(150deg,${col},${col}99)">${esc([...(nom||'?')][0].toUpperCase())}</div>`;
}

const MESURES = {
  argent: {jeu:'trading', nom:'ARGENT',
    val: u => dollars(u.cash!=null?u.cash:CAPITAL_DEPART),
    tri: (a,b) => (b.cash||0)-(a.cash||0),
    mien: () => dollars(G.prof.cash),
    phrase:'Ce qu’il reste dans le portefeuille de trading. Tout le monde a commencé avec 10 000 $.'},
  gain:   {jeu:'trading', nom:'GAIN',
    val: u => (gainDe(u)>=0?'+':'−')+'$'+fmt(Math.abs(gainDe(u))),
    tri: (a,b) => gainDe(b)-gainDe(a),
    mien: () => (gainDe(G.prof)>=0?'+':'−')+'$'+fmt(Math.abs(gainDe(G.prof))),
    phrase:'Tout ce que le joueur a gagné ou perdu en trading depuis son premier cycle, remises à zéro comprises.'},
  decisions:{jeu:'trading', nom:'DÉCISIONS',
    val: u => precisionDe(u)!=null ? precisionDe(u)+' %' : '—',
    tri: (a,b) => { const pa=precisionDe(a),pb=precisionDe(b);
      if(pa==null&&pb==null) return b.xp-a.xp;
      if(pa==null) return 1; if(pb==null) return -1; return pb-pa; },
    mien: () => precisionDe(G.prof)!=null ? precisionDe(G.prof)+' %' : 'pas encore classé',
    phrase:'Sur 100 décisions prises, combien étaient posées dans la bonne zone du cycle. Compté à partir de '+MIN_DECISIONS+' décisions.'},

  caisse: {jeu:'roulette', nom:'CAISSE',
    val: u => fmt(u.cashRl!=null?u.cashRl:RL_DEPART)+' €',
    tri: (a,b) => (b.cashRl||0)-(a.cashRl||0),
    mien: () => fmt(G.prof.cashRl)+' €',
    phrase:'Ce qu’il reste dans la caisse roulette. Tout le monde a commencé avec 50 €.'},
  gainrl: {jeu:'roulette', nom:'GAIN',
    val: u => (gainRlDe(u)>=0?'+':'−')+fmt(Math.abs(gainRlDe(u)))+' €',
    tri: (a,b) => gainRlDe(b)-gainRlDe(a),
    mien: () => (gainRlDe(G.prof)>=0?'+':'−')+fmt(Math.abs(gainRlDe(G.prof)))+' €',
    phrase:'Gagné ou perdu à la roulette depuis le début. Sur la durée ce chiffre baisse pour tout le monde : c’est mathématique, la banque garde 2,7 % de chaque mise.'},
  caissebj:{jeu:'blackjack', nom:'CAISSE',
    val: u => fmt(u.cashBj!=null?u.cashBj:BJ_DEPART)+' €',
    tri: (a,b) => (b.cashBj||0)-(a.cashBj||0),
    mien: () => fmt(G.prof.cashBj)+' €',
    phrase:'Ce qu’il reste dans la caisse blackjack. Tout le monde a commencé avec 200 €.'},
  gainbj: {jeu:'blackjack', nom:'GAIN',
    val: u => (gainJeu(u,'blackjack')>=0?'+':'−')+fmt(Math.abs(gainJeu(u,'blackjack')))+' €',
    tri: (a,b) => gainJeu(b,'blackjack')-gainJeu(a,'blackjack'),
    mien: () => (gainJeu(G.prof,'blackjack')>=0?'+':'−')+fmt(Math.abs(gainJeu(G.prof,'blackjack')))+' €',
    phrase:'Gagné ou perdu au blackjack depuis le début. Bien joué, la banque ne garde qu’un demi pour cent : c’est le jeu de casino le moins défavorable.'},
  mainsbj:{jeu:'blackjack', nom:'MAINS',
    val: u => fmt(u.mainsBj||0),
    tri: (a,b) => (b.mainsBj||0)-(a.mainsBj||0),
    mien: () => fmt(G.prof.mainsBj||0),
    phrase:'Nombre de mains de blackjack jouées.'},

  cavepk: {jeu:'poker', nom:'CAVE',
    val: u => fmt(u.cashPk!=null?u.cashPk:PK_DEPART)+' €',
    tri: (a,b) => (b.cashPk||0)-(a.cashPk||0),
    mien: () => fmt(G.prof.cashPk)+' €',
    phrase:'Ce qu’il reste dans la cave poker. Tout le monde a commencé avec 500 €.'},
  gainpk: {jeu:'poker', nom:'GAIN',
    val: u => (gainJeu(u,'poker')>=0?'+':'−')+fmt(Math.abs(gainJeu(u,'poker')))+' €',
    tri: (a,b) => gainJeu(b,'poker')-gainJeu(a,'poker'),
    mien: () => (gainJeu(G.prof,'poker')>=0?'+':'−')+fmt(Math.abs(gainJeu(G.prof,'poker')))+' €',
    phrase:'Gagné ou perdu au poker. C’est le seul jeu de cette app où rien ne joue contre toi : sur la durée, ce chiffre ne dépend que de ton jugement.'},
  mainspk:{jeu:'poker', nom:'MAINS',
    val: u => fmt(u.mainsPk||0),
    tri: (a,b) => (b.mainsPk||0)-(a.mainsPk||0),
    mien: () => fmt(G.prof.mainsPk||0),
    phrase:'Nombre de mains de poker jouées.'},

  tours:  {jeu:'roulette', nom:'TOURS',
    val: u => fmt(u.toursRl||0),
    tri: (a,b) => (b.toursRl||0)-(a.toursRl||0),
    mien: () => fmt(G.prof.toursRl||0),
    phrase:'Nombre de tours de roulette joués. Ça ne mesure pas l’adresse, seulement l’appétit.'}
};

function badgeRuines(u, jeu){
  const r = ruinesDe(u, jeu);
  return r ? `<span class="ruine">${r} RUINE${r>1?'S':''}</span>` : '';
}
function badgeSerie(u){
  const s = u.streak||0;
  return s>=2 ? `<span class="serie">SÉRIE ${s}</span>` : '';
}

function leaderboard(list, rang, demo, moi, mesure, tout){
  mesure = MESURES[mesure] ? mesure : 'argent';
  const M = MESURES[mesure], jeu = M.jeu;
  const tri = list.slice().sort(M.tri);
  const estMoi = u => moi && (u.id && moi.id ? u.id===moi.id : (u.pseudo===moi.pseudo && u.xp===moi.xp));
  const badges = u => badgeRuines(u,jeu) + badgeSerie(u);

  const pill = (u,i)=>`
    <div class="lbrow r${i+1}${estMoi(u)?' me':''}" data-i="${list.indexOf(u)}">
      <div class="rk">${i+1}</div>${avatar(u.pseudo, u.avatar)}
      <div class="nm">${esc(u.pseudo)}${badges(u)}</div>
      <div class="pt">${M.val(u)} ${SPARK}</div>
    </div>`;
  const ligne = (u,i)=>`
    <div class="lbline${estMoi(u)?' me':''}" data-i="${list.indexOf(u)}">
      <div class="rk">${i+1}</div>${avatar(u.pseudo, u.avatar)}
      <div class="nm">${esc(u.pseudo)}${badges(u)}</div>
      <div class="pt">${M.val(u)}</div>
    </div>`;

  const corps = tout
    ? `<div class="lblist">${tri.slice(0,50).map(ligne).join('')}</div>`
    : `<div class="lbwrap"><div class="lbstack">${tri.slice(0,5).map(pill).join('')}</div></div>`;

  const monRang = tri.findIndex(estMoi)+1;
  const jeux = `<div class="lbtabs jeux2">` +
    Object.keys(JEUX).map(k=>`<b data-j="${k}" class="${jeu===k?'on':''}">${JEUX[k].nom}</b>`).join('') +
    `</div>`;
  const onglets = `<div class="lbtabs">` +
    Object.keys(MESURES).filter(k=>MESURES[k].jeu===jeu)
      .map(k=>`<b data-k="${k}" class="${k===mesure?'on':''}">${MESURES[k].nom}</b>`).join('') +
    `</div>`;
  const bouton = `<button class="lbmore" id="b-lbmore">${tout?'RÉDUIRE':'VOIR TOUT LE CLASSEMENT'}</button>`;
  const rank = `<div class="lbme">TON RANG : ${monRang>0?'#'+monRang:'non classé'} · ${M.mien()}</div>`;
  const dem = demo?expl('Classement de démonstration. Crée un compte pour être classé face aux vrais joueurs.'):'';
  return jeux + onglets + corps + rank + bouton
       + expl(M.phrase + ' Appuie sur un joueur pour voir sa fiche.')
       + expl('Le badge <b>SÉRIE</b> est le nombre de jours d’affilée où le joueur est venu jouer, à n’importe lequel des quatre jeux.')
       + dem;
}

/* --- fiche d'un joueur, ouverte depuis le classement --- */
async function ouvrirFiche(u){
  if(!u) return;
  const el = $('#fiche'); if(!el) return;
  const prec = precisionDe(u);
  el.innerHTML = `<div class="inner">
    <div class="phead">
      ${avatar(u.pseudo,u.avatar).replace('class="av"','class="av gros"').replace('class="av photo"','class="av photo gros"')}
      <div class="pinfo"><div class="prow"><span>${esc(u.pseudo)}</span></div>
        <div class="note">niveau ${u.level||1} · ${fmt(u.xp||0)} XP${u.streak?` · série ${u.streak} j`:''}</div></div>
      <button class="wordbtn sm" id="f-close">FERMER</button>
    </div>
    <div class="statgrid" style="margin-top:16px">
      <div><u>TRADING</u><b>${dollars(u.cash!=null?u.cash:CAPITAL_DEPART)}</b></div>
      <div><u>DÉCISIONS</u><b>${prec!=null?prec+' %':'—'}</b></div>
      <div><u>ROULETTE</u><b>${fmt(u.cashRl!=null?u.cashRl:RL_DEPART)} €</b></div>
      <div><u>BLACKJACK</u><b>${fmt(u.cashBj!=null?u.cashBj:BJ_DEPART)} €</b></div>
      <div><u>POKER</u><b>${fmt(u.cashPk!=null?u.cashPk:PK_DEPART)} €</b></div>
      <div><u>RUINES</u><b>${(u.ruines||0)+(u.ruinesRl||0)+(u.ruinesBj||0)+(u.ruinesPk||0)}</b></div>
    </div>
    <h2>Son argent dans le temps</h2>
    <canvas id="f-courbe" style="width:100%;height:150px;display:block"></canvas>
    <h2>Ses derniers cycles</h2>
    <div id="f-hist"><p class="note">Chargement…</p></div>
  </div>`;
  el.classList.add('on');
  $('#f-close').onclick = ()=>{ Audio_.play('click'); el.classList.remove('on'); };

  const h = await Cloud.sessionsDe(u.id);
  courbeArgent('f-courbe', h);
  $('#f-hist').innerHTML = h.slice().reverse().slice(0,12).map(x=>`
    <div class="kv"><span>${esc(nomActif(x.a))}
      <span style="color:var(--dim)">· ${new Date(x.t).toLocaleDateString('fr-FR')}</span></span>
    <b style="color:${x.gain>=0?'#5fe8b6':'#ff9098'}">${x.gain>=0?'+':'−'}$${fmt(Math.abs(x.gain))}</b></div>`
  ).join('') || '<p class="note">Aucun cycle enregistré.</p>';
}

function brancherLignes(liste){
  $$('.lbrow[data-i],.lbline[data-i]').forEach(r=>{
    r.onclick = ()=>{ Audio_.play('click'); ouvrirFiche(liste[+r.dataset.i]); };
  });
}

/* --- montée de niveau --- */
function levelUpAnim(n){
  Audio_.play('levelup');
  const el=$('#levelup'); $('#lu-n').textContent=n;
  $('#lu-p').textContent = ['Tu lis mieux les zones.','Tu dézoomes par réflexe maintenant.',
    'Tes paliers deviennent réguliers.','La patience commence à payer.'][n%4];
  el.classList.add('on');
  for(let k=0;k<26;k++){
    const s=document.createElement('div'); s.className='spark';
    const a=Math.random()*Math.PI*2, d=90+Math.random()*180;
    s.style.cssText=`left:50%;top:45%;--dx:${Math.cos(a)*d}px;--dy:${Math.sin(a)*d}px;
      animation:fly ${.7+Math.random()*.7}s ease-out forwards;
      background:${Math.random()>.5?'#ffd34d':'#b8ec2f'}`;
    el.appendChild(s); setTimeout(()=>s.remove(),1600);
  }
  setTimeout(()=>el.classList.remove('on'), 2600);
}

/* --- courbe : l'argent du portefeuille dans le temps --- */
function courbeArgent(id, hist){
  setTimeout(()=>{
    const c=document.getElementById(id); if(!c) return;
    const dpr=Math.min(devicePixelRatio||1,2.5), r=c.getBoundingClientRect();
    c.width=r.width*dpr; c.height=r.height*dpr;
    const x=c.getContext('2d'); x.setTransform(dpr,0,0,dpr,0,0);
    const H=r.height,W=r.width;
    const d=(hist||[]).slice(-24).filter(v=>v.cash!=null);
    x.clearRect(0,0,W,H);
    if(d.length<1){ x.fillStyle='#5b626e'; x.font='13px sans-serif'; x.textAlign='center';
      x.fillText('Aucun cycle joué pour l’instant', W/2, H/2); return; }
    const vals=[CAPITAL_DEPART,...d.map(v=>v.cash)];
    const lo=Math.min(...vals)*.92, hi=Math.max(...vals)*1.08;
    const px=i=> d.length===1? W/2 : 14+i*(W-28)/(d.length-1);
    const py=v=> H-18-((v-lo)/(hi-lo))*(H-32);
    const y0=py(CAPITAL_DEPART)+.5;
    x.strokeStyle='#2a2f39'; x.setLineDash([4,4]); x.lineWidth=1;
    x.beginPath(); x.moveTo(0,y0); x.lineTo(W,y0); x.stroke(); x.setLineDash([]);
    x.fillStyle='#5b626e'; x.font='10px ui-monospace,monospace'; x.textAlign='left';
    x.fillText('10 000 $', 4, y0-6);
    x.strokeStyle='#f5a524'; x.lineWidth=2; x.beginPath();
    d.forEach((v,i)=> i? x.lineTo(px(i),py(v.cash)) : x.moveTo(px(i),py(v.cash)));
    x.stroke();
    d.forEach((v,i)=>{ x.fillStyle = v.ruine?'#ea3943':(v.gain>=0?'#16c784':'#868d9a');
      x.beginPath(); x.arc(px(i),py(v.cash),3.6,0,7); x.fill(); });
  },30);
}
function calibCanvas(){ courbeArgent('calib', G.hist); }

/* ============================================================
   BILAN — version SIMPLE
   ============================================================ */
function renderResultSimple(R){
  const {sc,ser,buys,pru,zPru,score,valeur,xpGain,avant,gainCycle,ruine}=R;
  const n = score>=12?5 : score>=8?4 : score>=5?3 : score>=0?2 : 1;
  const pastilles = Array.from({length:5},(_,i)=>`<s class="${i<n?'on':''}"></s>`).join('');
  const perf = avant>0 ? (gainCycle/avant*100) : 0;
  const sousSommet = pru!=null ? Math.max(0, Math.round((1-pru/sc.pPk0)*100)) : null;
  const an = i => ser.dates[i].slice(0,4);

  $('#res-body').innerHTML = `
  <div class="sres">
    <div class="pastilles">${pastilles}</div>
    <div class="asset">${ser.nom}</div>
    <div class="years">${an(G.decs[0])} → ${an(sc.end)}<span style="opacity:.45"> · creux ${an(sc.tr)}</span></div>

    <div class="mult" style="color:${perf>=0?'#5fe8b6':'#ff9098'}">${perf>=0?'+':'−'}${Math.abs(perf).toFixed(0)} %</div>
    <div class="xp">${gainCycle>=0?'+':'−'}$${fmt(Math.abs(gainCycle))} sur ce cycle</div>

    ${ruine ? `<div class="ruinebox">TU AS TOUT PERDU<span>portefeuille remis à 10 000 $ · ${G.prof.ruines} ruine${G.prof.ruines>1?'s':''} au total</span></div>` : ''}

    <div class="wallet">
      <u>TON PORTEFEUILLE</u>
      <b>${dollars(G.prof.cash)}</b>
    </div>

    <div class="mini">
      <div><u>PALIERS</u><b>${buys.length}</b></div>
      ${sousSommet!=null?`<div><u>ACHAT MOYEN</u><b>−${sousSommet}%</b></div>`:''}
      <div><u>GAGNÉ</u><b>+${xpGain} XP</b></div>
    </div>
    ${expl(sousSommet!=null
      ? `Tu as acheté en moyenne ${sousSommet} % sous le sommet précédent. Plus ce chiffre est grand, mieux c’est.`
      : `Tu n’as posé aucun palier sur ce cycle.`)}

    <div style="width:100%;margin-top:22px">${missionBar()}</div>
    <button class="bigbtn" id="b-again">REJOUER</button>
    <div class="row2">
      <button class="wordbtn" id="b-seechart">VOIR LE GRAPHIQUE</button>
      <button class="wordbtn" id="b-prof">CLASSEMENT</button>
    </div>
  </div>`;
  brancherBilan(sc);
}

function brancherBilan(sc){
  $('#b-again').onclick    = ()=>{ Audio_.play('click');
    if(typeof peindreSetup==='function') peindreSetup();
    show('s-setup'); };
  $('#b-seechart').onclick = ()=>{ Audio_.play('click'); G.view.span = sc.end-sc.start+1;
    G.endVisible = sc.end; G.decIdx = sc.end; modeRevue(true);
    show('s-game'); Chart.resize(); Chart.draw(); updateGate(); };
  $('#b-prof').onclick     = ()=>{ Audio_.play('click'); go(G.defi ? 'defi.html' : 'profil.html#classement'); };
  if(G.defi) $('#b-prof').textContent = 'CLASSEMENT DU DÉFI';
}

/* ============================================================
   BILAN — version PRO
   ============================================================ */
function renderResult(R){
  if(G.mode==='simple') return renderResultSimple(R);
  const {sc,ser,last,buys,sells,pru,zPru,score,bonus,valeur,bh,xpGain,bons,
         avant,gainCycle,ruine,diff}=R;
  const v = verdictGlobal(score);
  const d0 = ser.dates[G.decs[0]], d1 = ser.dates[sc.end];
  const isBTC = sc.a==='BTC';

  const ligne = a => {
    const lbl = a.type==='buy'?'Achat '+Math.round(a.pct*100)+'%'
             : a.type==='sell'?'Encaissé '+Math.round(a.pct*100)+'%' : 'Attente';
    return `<div class="kv"><span style="display:flex;flex-direction:column;gap:3px">
      <span>${lbl} <span style="color:var(--dim)">· ${dateFr(a.date)}</span></span>
      <span class="note">${a.g.d}</span></span>
      <span style="text-align:right;display:flex;flex-direction:column;gap:4px;align-items:flex-end">
      <span class="tag ${a.g.k}">${a.g.t}</span>
      <b style="font-size:11px;color:var(--dim)">zone ${Math.round(clamp(a.zone,0,1.4)*100)}% · ${a.gained>0?'+':''}${a.gained} pt</b></span></div>`;
  };

  const infos = buys.map(a=>{
    const ath = athAt(a.i), dd = 1 - a.price/ath, ma = ser.ma200[a.i];
    const h = isBTC ? halvingInfo(a.date) : null;
    return `<div class="kv"><span>${dateFr(a.date)}</span>
      <b style="font-size:11.5px;text-align:right">−${(dd*100).toFixed(0)}% sous le sommet${
        ma?` · ${a.price>=ma?'+':'−'}${Math.abs((a.price/ma-1)*100).toFixed(0)}% vs MM200`:''}${
        h&&h.joursDepuis!=null?` · J+${h.joursDepuis} après halving`:''}</b></div>`;
  }).join('') || '<p class="note">Aucun palier posé sur ce cycle.</p>';

  $('#res-body').innerHTML = `
    <div style="text-align:center;margin-bottom:6px">
      <div style="font-size:10.5px;letter-spacing:.22em;color:var(--gold);font-weight:800">RÉSULTAT</div>
      <h1 style="margin:8px 0 2px">${ser.nom}</h1>
      <div class="note" style="font-size:13px">${dateFr(d0)} → ${dateFr(d1)} · repli du cycle : −${sc.dd} %
      · difficulté ×${String(diff).replace('.',',')}</div>
    </div>

    <div class="walletbig">
      <u>TON PORTEFEUILLE</u>
      <b>${dollars(G.prof.cash)}</b>
      <i style="color:${gainCycle>=0?'#5fe8b6':'#ff9098'}">${gainCycle>=0?'+':'−'}$${fmt(Math.abs(gainCycle))} sur ce cycle
        (${gainCycle>=0?'+':'−'}${Math.abs(gainCycle/avant*100).toFixed(0)} %)</i>
    </div>
    ${ruine ? `<div class="ruinebox">TU AS TOUT PERDU<span>portefeuille remis à 10 000 $ · ${G.prof.ruines} ruine${G.prof.ruines>1?'s':''} au total</span></div>` : ''}
    ${expl('Ton portefeuille repart de là au prochain cycle. Il ne se remet à 10 000 $ que si tu perds tout.')}

    <div style="text-align:center;margin:22px 0">
      <span class="tag ${v.k}" style="font-size:12px;padding:7px 13px">${v.t}</span>
      <div class="num" style="font-size:44px;font-weight:800;margin-top:12px">${score>0?'+':''}${score}</div>
      <div class="note">points de méthode · record : ${G.prof.best}</div>
    </div>
    ${expl('Les points notent la <b>méthode</b>, pas la chance : acheter dans la bonne zone du cycle et fractionner. On peut gagner de l’argent avec une mauvaise note, et l’inverse.')}

    ${missionBar()}

    <h2>Prix de revient</h2>
    <div class="kv"><span>Prix moyen d’achat sur ${buys.length} palier${buys.length>1?'s':''}</span>
      <b>${pru!=null?fmt2(pru):'—'}</b></div>
    <div class="kv"><span>Zone du prix moyen dans le cycle</span>
      <b>${zPru!=null?Math.round(clamp(zPru,0,1.4)*100)+' %':'—'} ${zPru!=null?'<span class="tag '+gradeBuy(zPru).k+'">'+gradeBuy(zPru).t+'</span>':''}</b></div>
    <div class="kv"><span>Creux réel du cycle</span><b>${fmt2(sc.pTr)} · ${dateFr(ser.dates[sc.tr])}</b></div>
    <div class="kv"><span>Sommet précédent / suivant</span><b>${fmt2(sc.pPk0)} → ${fmt2(sc.pPk1)}</b></div>
    ${expl(`Le creux exact n’était atteignable qu’une seule semaine sur ${sc.end-sc.start}. C’est pour ça qu’on joue la zone, pas le point.`)}

    <h2>Décision par décision</h2>${G.actions.map(ligne).join('')}

    <h2>Comportement</h2>
    ${bonus.length? bonus.map(b=>`<div class="kv"><span>${b[1]}</span><b style="color:${b[0][0]==='+'?'#5fe8b6':'#ff9098'}">${b[0]}</b></div>`).join('')
      : '<p class="note">Aucun bonus ni malus de comportement.</p>'}

    <h2>Contexte au moment de tes achats</h2>${infos}

    <h2>Comparaison</h2>
    <div class="kv"><span>Ton résultat</span><b>${dollars(valeur)}</b></div>
    <div class="kv"><span>Si tu avais tout mis dès la 1ʳᵉ manche</span><b>${dollars(bh)}</b></div>
    ${expl('Sur un seul cycle, le tout-d’un-coup peut battre les paliers. Sur vingt cycles, il te sort du marché une fois sur deux.')}

    <h2>Progression</h2>
    <div class="kv"><span>XP gagnés</span><b style="color:var(--gold2)">+${xpGain}</b></div>
    <div class="kv"><span>Décisions bien jouées</span><b>${bons} / ${G.actions.length}</b></div>
    <div class="kv"><span>Niveau</span><b>${G.prof.level}</b></div>
    ${expl('Les XP tiennent compte de la difficulté de l’actif : un cycle crypto rapporte plus qu’un indice, parce qu’il est bien plus dur à lire.')}

    <button class="btn" id="b-again">REJOUER</button>
    <button class="btn ghost" id="b-seechart">VOIR LE GRAPHIQUE COMPLET</button>
    <button class="btn ghost" id="b-prof">CLASSEMENT ET PROGRESSION</button>`;
  brancherBilan(sc);
}

/* ============================================================
   TES STATS : ce que ton historique dit de ta méthode
   ============================================================ */
function rendreStats(hist){
  const H = (hist||[]).filter(h=>h && h.score!=null);
  if(!H.length) return '<p class="note">Joue un premier cycle de trading pour voir tes stats.</p>';
  const moy = a => a.length ? a.reduce((t,v)=>t+v,0)/a.length : null;
  const virg = (v,d=1) => v==null ? '-' : String(Math.round(v*10**d)/10**d).replace('.',',');
  const avecB = H.filter(h=>h.b!=null), avecR = H.filter(h=>h.recul!=null);
  const pal = moy(avecB.map(h=>h.b)), recul = moy(avecR.map(h=>h.recul));
  const note = moy(H.slice(-20).map(h=>h.score));

  // où tombent les achats dans le cycle
  const zb = [0,0,0,0]; H.forEach(h=>{ if(Array.isArray(h.zb)) h.zb.forEach((n,i)=>zb[i]+=n||0); });
  const tot = zb.reduce((a,b)=>a+b,0);
  const NOMS = ['zone basse','moitié basse','tiède','près du sommet'], COUL = ['#16c784','#f5a524','#868d9a','#ea3943'];
  const barres = tot ? `<div class="zbars">${zb.map((n,i)=>{ const p=n/tot*100;
      return `<div><span>${Math.round(p)} %</span><i style="height:${Math.max(4,p*0.9)}px;background:${COUL[i]}"></i><u>${NOMS[i]}</u></div>`; }).join('')}</div>`
    : '<p class="note">La répartition apparaîtra après ton prochain cycle joué.</p>';

  // meilleur marché : note moyenne par type de marché, deux cycles minimum
  const parCat = {}; H.forEach(h=>{ if(h.cat && h.cat!=='defi') (parCat[h.cat]=parCat[h.cat]||[]).push(h.score); });
  const cats = Object.entries(parCat).filter(([,v])=>v.length>=2).map(([k,v])=>[k,moy(v)]).sort((a,b)=>b[1]-a[1]);
  const nomCat = k => (MARCHES.find(m=>m.k===k)||{nom:k.toUpperCase()}).nom;

  // tendance : les 5 derniers cycles contre les 5 d'avant
  const r5 = moy(H.slice(-5).map(h=>h.score)), p5 = moy(H.slice(-10,-5).map(h=>h.score));
  const tendance = H.length<6 ? 'encore trop peu de cycles pour une tendance'
    : r5 > p5+1 ? '<b class="pos">en progrès</b> sur tes 5 derniers cycles'
    : r5 < p5-1 ? '<b class="neg">en baisse</b> sur tes 5 derniers cycles' : 'stable sur tes 5 derniers cycles';

  // l'angle mort : le conseil le plus utile, un seul
  let angle;
  if(tot && zb[3]/tot >= 0.15) angle = `${Math.round(zb[3]/tot*100)} % de tes achats se font près du sommet. Dézoome davantage avant d’acheter : c’est là que la douleur commence.`;
  else if(pal!=null && pal < 3) angle = `Tu poses ${virg(pal)} palier${pal>=2?'s':''} par cycle en moyenne. Vise 4 ou plus : fractionner est ce qui protège quand tu te trompes de zone.`;
  else if(recul!=null && recul < 3) angle = `Tu décides avec ${virg(recul)} an${recul>=2?'s':''} de recul en moyenne. Dézoome à 5 ans ou plus : le cycle précédent donne la vraie échelle.`;
  else if(tot && zb[0]/tot >= 0.3) angle = `${Math.round(zb[0]/tot*100)} % de tes achats tombent dans la zone basse. C’est exactement la méthode : continue.`;
  else angle = 'Rien de flagrant : garde tes paliers réguliers et ton recul, c’est ce qui paie sur vingt cycles.';

  return `
    <div class="statgrid">
      <div><u>NOTE MOYENNE</u><b>${note>0?'+':''}${virg(note)}</b></div>
      <div><u>PALIERS / CYCLE</u><b>${virg(pal)}</b></div>
      <div><u>RECUL MOYEN</u><b>${recul!=null?virg(recul)+' an'+(recul>=2?'s':''):'-'}</b></div>
    </div>
    <div class="carte-stat"><u>OÙ TU ACHÈTES DANS LE CYCLE</u>${barres}</div>
    <div class="carte-stat"><u>TA NOTE DE MÉTHODE, CYCLE APRÈS CYCLE</u>
      <canvas id="st-notes" style="width:100%;height:90px;display:block"></canvas>
      <span class="note">Tendance : ${tendance}${cats.length?` · meilleur marché : <b>${esc(nomCat(cats[0][0]))}</b>`:''}</span></div>
    <div class="angle"><b>Ton angle mort :</b> ${angle}</div>`;
}
function dessinerNotes(hist){
  setTimeout(()=>{
    const c = document.getElementById('st-notes'); if(!c) return;
    const d = (hist||[]).filter(h=>h.score!=null).slice(-20).map(h=>h.score);
    const r = c.getBoundingClientRect(), dpr = Math.min(devicePixelRatio||1,2.5);
    c.width = r.width*dpr; c.height = r.height*dpr;
    const x = c.getContext('2d'); x.setTransform(dpr,0,0,dpr,0,0);
    const W=r.width, H=r.height;
    if(d.length<2){ x.fillStyle='#5b626e'; x.font='12px sans-serif'; x.textAlign='center';
      x.fillText('Deux cycles minimum pour tracer la courbe', W/2, H/2); return; }
    const lo=Math.min(0,...d), hi=Math.max(1,...d);
    const px=i=>6+i*(W-12)/(d.length-1), py=v=>H-8-(v-lo)/((hi-lo)||1)*(H-16);
    x.strokeStyle='#2a2f39'; x.setLineDash([4,4]); x.beginPath(); x.moveTo(0,py(0)); x.lineTo(W,py(0)); x.stroke(); x.setLineDash([]);
    x.strokeStyle='#f5a524'; x.lineWidth=2; x.beginPath();
    d.forEach((v,i)=> i? x.lineTo(px(i),py(v)) : x.moveTo(px(i),py(v))); x.stroke();
    d.forEach((v,i)=>{ x.fillStyle = v>=5?'#16c784':v>=0?'#f5a524':'#ea3943';
      x.beginPath(); x.arc(px(i),py(v),3,0,7); x.fill(); });
  },30);
}

/* ============================================================
   SUCCÈS : des objectifs clairs, calculés à partir de ta progression
   ============================================================ */
const SUCCES = [
  {k:'premier',  nom:'Premier cycle',     d:'Jouer un cycle de trading jusqu’au bout.', v:(p)=>[p.sessions||0, 1]},
  {k:'dix',      nom:'Lecteur assidu',    d:'Jouer 10 cycles de trading.',             v:(p)=>[p.sessions||0, 10]},
  {k:'palier',   nom:'Fractionneur',      d:'Poser 4 paliers ou plus sur un même cycle.', v:(p,h)=>[Math.max(0,...h.map(x=>x.b||0)), 4]},
  {k:'methode',  nom:'Méthode parfaite',  d:'Obtenir une note de méthode de +12.',     v:(p)=>[Math.max(0,p.best||0), 12]},
  {k:'niveau5',  nom:'Niveau 5',          d:'Atteindre le niveau 5.',                   v:(p)=>[p.level||1, 5]},
  {k:'defi',     nom:'Défi relevé',       d:'Jouer un défi du jour.',                   v:(p,h)=>[h.some(x=>x.defi)?1:0, 1]},
  {k:'serie7',   nom:'Une semaine',       d:'Venir jouer 7 jours d’affilée.',           v:(p)=>[p.streak||0, 7]},
  {k:'serie30',  nom:'Un mois',           d:'Venir jouer 30 jours d’affilée.',          v:(p)=>[p.streak||0, 30]},
  {k:'roulette', nom:'Habitué du tapis',  d:'Jouer 100 tours de roulette.',             v:(p)=>[p.toursRl||0, 100]},
  {k:'bj',       nom:'Carte en main',     d:'Jouer 50 mains de blackjack.',             v:(p)=>[p.mainsBj||0, 50]},
  {k:'poker',    nom:'Joueur de poker',   d:'Jouer 50 mains de poker.',                 v:(p)=>[p.mainsPk||0, 50]},
  {k:'trading2x',nom:'Portefeuille doublé',d:'Atteindre 20 000 $ en trading.',          v:(p)=>[Math.round(p.cash||0), 20000]}
];
function etatSucces(prof, hist){
  return SUCCES.map(s=>{ const [a,b] = s.v(prof||{}, hist||[]); return {...s, fait:a>=b, a:Math.min(a,b), b}; });
}
function rendreSucces(tous){
  // d'abord ceux qui sont faits, puis les plus proches d'être débloqués
  const L = etatSucces(G.prof, G.hist).sort((x,y)=>(y.fait-x.fait) || (y.a/y.b - x.a/x.b)), n = L.filter(s=>s.fait).length;
  const vus = tous ? L : L.slice(0, Math.max(4, n));
  setTimeout(()=>{ const b=document.getElementById('b-succes'); if(b) b.onclick=()=>{ Audio_.play('click');
    document.getElementById('p-succes').innerHTML = rendreSucces(!tous); }; }, 0);
  return `<p class="note" style="margin:-4px 0 10px">${n} sur ${L.length} débloqués</p><div class="succes">${vus.map(s=>`
    <div class="succ${s.fait?' fait':''}" title="${esc(s.d)}">
      <i aria-hidden="true">${s.fait?'<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>':Math.round(s.a/s.b*100)+'%'}</i>
      <b>${esc(s.nom)}</b><span>${esc(s.d)}</span>
      ${s.fait?'':`<s class="jauge"><u style="width:${Math.round(s.a/s.b*100)}%"></u></s>`}
    </div>`).join('')}</div>${vus.length<L.length || tous ? `<button class="lbmore" id="b-succes">${tous?'RÉDUIRE':'VOIR LES '+L.length+' SUCCÈS'}</button>`:''}`;
}
/* un succès vient de tomber : on le dit une fois, sans bloquer */
function annoncerSucces(){
  let vus = []; try{ vus = JSON.parse(localStorage.getItem('cyc_succes')||'[]'); }catch(e){}
  const neufs = etatSucces(G.prof, G.hist).filter(s=>s.fait && !vus.includes(s.k));
  if(!neufs.length) return;
  try{ localStorage.setItem('cyc_succes', JSON.stringify(vus.concat(neufs.map(s=>s.k)))); }catch(e){}
  if(!vus.length && neufs.length>3) return;      // premier passage : on ne submerge pas d'annonces
  const el = document.createElement('div'); el.className = 'bulle-succes'; el.setAttribute('role','status');
  el.innerHTML = `<u>SUCCÈS DÉBLOQUÉ</u><b>${esc(neufs[0].nom)}</b><span>${esc(neufs[0].d)}</span>`;
  (document.getElementById('app')||document.body).appendChild(el);
  Audio_.play('levelup');
  setTimeout(()=>el.classList.add('part'), 3600); setTimeout(()=>el.remove(), 4200);
}
