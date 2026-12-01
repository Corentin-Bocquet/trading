/* ============================================================
   CORE : outils, état global, persistance locale
   Chargé sur toutes les pages.
   ============================================================ */
const $  = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const clamp = (v,a,b) => v<a?a:(v>b?b:v);
const fmt  = n => Math.round(n).toLocaleString('fr-FR');
const fmt2 = n => n>=1000 ? Math.round(n).toLocaleString('fr-FR')
                : n>=1 ? n.toFixed(2) : n.toFixed(4);
const dollars = n => (n<0?'−':'') + '$' + fmt(Math.abs(n));
const signe   = n => (n>=0?'+':'−') + fmt(Math.abs(n));
const MOIS = ['janv.','févr.','mars','avr.','mai','juin','juil.','août','sept.','oct.','nov.','déc.'];
function dateFr(iso){ const d=iso.split('-'); return MOIS[+d[1]-1]+' '+d[0]; }

/* ---------- sécurité : tout texte venu d'un autre joueur passe par ici ---------- */
const esc = v => String(v==null?'':v).replace(/[&<>"'`]/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;',
  '"':'&quot;',"'":'&#39;','`':'&#96;'})[c]);
/* une photo de profil n'est acceptée que si c'est vraiment une image encodée */
const photoSure = u => (typeof u==='string' && /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+\/=]+$/.test(u)) ? u : null;
/* date du jour à l'heure locale (et pas en UTC, qui décale la série après minuit) */
const jourLocal = (t=Date.now()) => { const d=new Date(t);
  return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); };

/* ---------- catalogue des actifs (chargé sur les pages de jeu) ---------- */
function nomActif(k){
  if(typeof CATALOGUE!=='undefined' && CATALOGUE.assets[k]) return CATALOGUE.assets[k].nom;
  return ({SPX:'S&P 500', NDX:'Nasdaq Composite', BTC:'Bitcoin'})[k] || k;
}

/* ---------- marchés jouables : un mot par catégorie ---------- */
const MARCHES = [
  {k:'tout',       nom:'TOUT',       phrase:'Un peu de tout : actions, crypto, marchés entiers.'},
  {k:'crypto',     nom:'CRYPTO',     phrase:'Bitcoin, Ethereum et les autres. Ça monte et ça chute très fort.'},
  {k:'indices',    nom:'INDICES',    phrase:'Des marchés entiers d’un coup, comme le S&P 500. Le plus calme.'},
  {k:'geantes',    nom:'GÉANTES',    phrase:'Les plus grosses entreprises du monde : Apple, Amazon, Tesla…'},
  {k:'agitees',    nom:'AGITÉES',    phrase:'Les actions qui chutent et remontent le plus violemment.'},
  {k:'secteur',    nom:'SECTEURS',   phrase:'Un domaine précis : énergie, santé, tech, banque, défense…'},
  {k:'entreprise', nom:'ENTREPRISE', phrase:'Tu choisis l’entreprise. La période, elle, reste cachée.'}
];
const SECTEURS = [
  {k:'tech',     nom:'TECH'},      {k:'energie', nom:'ÉNERGIE'},
  {k:'sante',    nom:'SANTÉ'},     {k:'finance', nom:'BANQUE'},
  {k:'conso',    nom:'CONSO'},     {k:'defense', nom:'DÉFENSE'}
];
const NOM_MARCHE = m => !m ? 'TOUT'
  : m.cat==='secteur'   ? (SECTEURS.find(s=>s.k===m.sous)||{nom:'SECTEURS'}).nom
  : m.cat==='entreprise'? (m.asset ? nomActif(m.asset).toUpperCase() : 'ENTREPRISE')
  : (MARCHES.find(x=>x.k===m.cat)||{nom:'TOUT'}).nom;

/* halvings Bitcoin réels : panneau d'infos post-reveal */
const HALVINGS = ['2012-11-28','2016-07-09','2020-05-11','2024-04-20','2028-04-01'];
function halvingInfo(iso){
  const t = new Date(iso).getTime();
  let last=null, next=null;
  for(const h of HALVINGS){ const ht=new Date(h).getTime(); if(ht<=t) last=h; else if(!next) next=h; }
  return {last, next,
    joursDepuis: last ? Math.round((t-new Date(last).getTime())/864e5) : null,
    joursAvant : next ? Math.round((new Date(next).getTime()-t)/864e5) : null};
}

/* ---------- roulette européenne : 37 cases, un seul zéro ---------- */
const RL_DEPART = 50;                       // 50 € pour tout le monde
const RL_ORDRE = [0,32,15,19,4,21,2,25,17,34,6,27,13,36,11,30,8,23,10,
                  5,24,16,33,1,20,14,31,9,22,18,29,7,28,12,35,3,26];
const RL_ROUGES = new Set([1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36]);
const couleurDe = n => n===0 ? 'vert' : (RL_ROUGES.has(n) ? 'rouge' : 'noir');
const RL_ALPHA = '0123456789abcdefghijklmnopqrstuvwxyzA';   // 37 caractères
const encodeSpins = arr => arr.map(n=>RL_ALPHA[n]).join('');
const decodeSpins = s => (s||'').split('').map(c=>RL_ALPHA.indexOf(c)).filter(n=>n>=0);

/* mises reconnues et ce qu'elles rapportent (mise comprise) */
const RL_MISES = {
  rouge:{p:1,nom:'ROUGE'},   noir:{p:1,nom:'NOIR'},
  pair:{p:1,nom:'PAIR'},     impair:{p:1,nom:'IMPAIR'},
  manque:{p:1,nom:'1 À 18'}, passe:{p:1,nom:'19 À 36'},
  d1:{p:2,nom:'1 À 12'}, d2:{p:2,nom:'13 À 24'}, d3:{p:2,nom:'25 À 36'},
  c1:{p:2,nom:'COLONNE 1'}, c2:{p:2,nom:'COLONNE 2'}, c3:{p:2,nom:'COLONNE 3'}
};
function gainMise(cle, n){
  // attention : « noir » commence aussi par n, d'où la vérification stricte
  const plein = /^n(\d{1,2})$/.exec(cle);
  if(plein) return (+plein[1] === n) ? 35 : 0;
  if(n===0) return 0;
  switch(cle){
    case 'rouge':  return couleurDe(n)==='rouge' ? 1 : 0;
    case 'noir':   return couleurDe(n)==='noir'  ? 1 : 0;
    case 'pair':   return n%2===0 ? 1 : 0;
    case 'impair': return n%2===1 ? 1 : 0;
    case 'manque': return n<=18 ? 1 : 0;
    case 'passe':  return n>=19 ? 1 : 0;
    case 'd1': return n<=12 ? 2 : 0;
    case 'd2': return (n>=13&&n<=24) ? 2 : 0;
    case 'd3': return n>=25 ? 2 : 0;
    case 'c1': return n%3===1 ? 2 : 0;
    case 'c2': return n%3===2 ? 2 : 0;
    case 'c3': return n%3===0 ? 2 : 0;
  }
  return 0;
}
const nomMise = c => /^n\d{1,2}$/.test(c) ? ('N° '+c.slice(1)) : (RL_MISES[c]||{nom:c}).nom;

/* ---------- règles du jeu ---------- */
const CAPITAL_DEPART = 10000;   // tout le monde démarre avec 10 000 $
const SEUIL_RUINE    = 500;     // en dessous, le portefeuille est considéré perdu
const PALIER_SAGE    = 0.35;    // premier repère montré pendant le geste
const PALIER_GROS    = 0.66;    // second repère
/* les niveaux coûtent de plus en plus cher, et un palier sur cinq est un mur */
const COUT_BASE = 4, COUT_PENTE = 3;
function coutNiveau(n){ const c = COUT_BASE + COUT_PENTE*n; return n%5===0 ? c*2 : c; }
function seuilNiveau(n){ let s=0; for(let i=1;i<n;i++) s+=coutNiveau(i); return s; }
const MIN_DECISIONS  = 20;      // avant ça, le pourcentage de bonnes décisions ne veut rien dire

/* ---------- les quatre jeux : chacun sa caisse et sa couleur ---------- */
const BJ_DEPART = 200, PK_DEPART = 500;
const JEUX = {
  trading:  {nom:'TRADING',  page:'app.html',       depart:CAPITAL_DEPART, unite:'$'},
  roulette: {nom:'ROULETTE', page:'roulette.html',  depart:RL_DEPART,      unite:'€'},
  blackjack:{nom:'BLACKJACK',page:'blackjack.html', depart:BJ_DEPART,      unite:'€'},
  poker:    {nom:'POKER',    page:'poker.html',     depart:PK_DEPART,      unite:'€'}
};
const caisseDe = (p,j) => j==='trading' ? (p.cash!=null?p.cash:CAPITAL_DEPART)
                        : j==='roulette'? (p.cashRl!=null?p.cashRl:RL_DEPART)
                        : j==='blackjack'?(p.cashBj!=null?p.cashBj:BJ_DEPART)
                        : (p.cashPk!=null?p.cashPk:PK_DEPART);
const ruinesDe = (p,j) => j==='trading' ? (p.ruines||0) : j==='roulette' ? (p.ruinesRl||0)
                        : j==='blackjack'? (p.ruinesBj||0) : (p.ruinesPk||0);
const gainJeu   = (p,j) => caisseDe(p,j) - JEUX[j].depart*(1+ruinesDe(p,j));
const sousJeu   = (n,j) => fmt(n)+' '+JEUX[j].unite;


/* ---------- état global ---------- */
const G = {
  user:null, offline:false, token:null, sbUp:null,
  mode:'simple',              // 'simple' (gestuel) ou 'pro' (dense)
  gateOn:false,               // obligation de dézoomer : désactivée par défaut
  marche:{cat:'tout'},        // catégorie de marché choisie
  prof:{pseudo:'Toi', avatar:null, level:1, xp:0, best:0, missions:0, rounds:0,
        sessions:0, cash:CAPITAL_DEPART, ruines:0,
        cashRl:RL_DEPART, ruinesRl:0, toursRl:0, spins:[], streak:0, jour:null,
        cashBj:BJ_DEPART, ruinesBj:0, mainsBj:0,
        cashPk:PK_DEPART, ruinesPk:0, mainsPk:0},
  reglages:{part:1, manches:10},   // part du portefeuille engagée, nombre de manches
  hist:[],
  sc:null, ser:null, capital:CAPITAL_DEPART,
  round:0, cash:CAPITAL_DEPART, units:0, cost:0, totSpent:0, totUnits:0,
  actions:[], done:false,
  view:{span:160, scale:'log'}, gateOK:true, maxSpanSeen:0,
  anim:null, revealing:false, base:100, revealPrices:false, showMA:false
};

function niveauDe(m){ let n=1; while(n<60 && m >= seuilNiveau(n+1)) n++; return n; }
function missionDone(){ return G.prof.missions - seuilNiveau(G.prof.level); }
function missionsNiveau(){ return coutNiveau(G.prof.level); }

/* bonnes décisions : la qualité, indépendante du temps de jeu */
function precisionDe(p){
  const t = p.rounds||0, b = p.missions||0;
  return t >= MIN_DECISIONS ? Math.round(b/t*100) : null;
}
/* gain total depuis le tout premier cycle, recapitalisations comprises */
function gainDe(p){
  return (p.cash||CAPITAL_DEPART) - CAPITAL_DEPART*(1+(p.ruines||0));
}
function gainRlDe(p){
  return (p.cashRl!=null?p.cashRl:RL_DEPART) - RL_DEPART*(1+(p.ruinesRl||0));
}

/* ---------- cartes : sabot, tirage, rendu ---------- */
const COULEURS = [{s:'♠',c:'noir'},{s:'♥',c:'rouge'},{s:'♦',c:'rouge'},{s:'♣',c:'noir'}];
const VALEURS  = ['A','2','3','4','5','6','7','8','9','10','J','Q','K'];
function nouveauSabot(nJeux){
  const d=[];
  for(let k=0;k<nJeux;k++)
    for(let co=0;co<4;co++)
      for(let v=0;v<13;v++) d.push({v:VALEURS[v], co});
  // mélange de Fisher-Yates avec le générateur cryptographique
  const r=new Uint32Array(d.length); crypto.getRandomValues(r);
  for(let i=d.length-1;i>0;i--){ const j=r[i]%(i+1); [d[i],d[j]]=[d[j],d[i]]; }
  return d;
}
function carteHTML(c, cachee){
  if(cachee) return '<div class="carte dos"></div>';
  const co = COULEURS[c.co];
  return `<div class="carte ${co.c}"><b>${c.v}</b><i>${co.s}</i></div>`;
}

/* série de jours : incrémentée une fois par jour, quel que soit le jeu */
function majSerie(){
  const auj = jourLocal();
  if(G.prof.jour === auj) return false;
  const hier = jourLocal(Date.now()-864e5);
  G.prof.streak = (G.prof.jour === hier) ? (G.prof.streak||0)+1 : 1;
  G.prof.jour = auj;
  return true;
}

/* ---------- persistance locale (cache hors ligne) ---------- */
function saveLocal(){
  try{
    localStorage.setItem('cyc_prof', JSON.stringify(G.prof));
    localStorage.setItem('cyc_hist', JSON.stringify(G.hist.slice(-60)));
    localStorage.setItem('cyc_mode', G.mode);
    localStorage.setItem('cyc_gate', G.gateOn?'1':'0');
    localStorage.setItem('cyc_marche', JSON.stringify(G.marche));
    localStorage.setItem('cyc_reglages', JSON.stringify(G.reglages));
  }catch(e){}
}
function loadLocal(){
  try{
    const p = JSON.parse(localStorage.getItem('cyc_prof')||'null');
    if(p) G.prof = {missions:0, rounds:0, sessions:0, best:0, avatar:null,
                    cash:CAPITAL_DEPART, ruines:0, cashRl:RL_DEPART, ruinesRl:0,
                    toursRl:0, spins:[], streak:0, jour:null,
                    cashBj:BJ_DEPART, ruinesBj:0, mainsBj:0,
                    cashPk:PK_DEPART, ruinesPk:0, mainsPk:0, ...p};
    const rg = JSON.parse(localStorage.getItem('cyc_reglages')||'null');
    if(rg) G.reglages = {part:1, manches:10, ...rg};
    G.hist  = JSON.parse(localStorage.getItem('cyc_hist')||'[]');
    G.token = localStorage.getItem('cyc_tok')||null;
    const m = localStorage.getItem('cyc_mode');
    G.mode = m || (G.prof.sessions>0 ? 'pro' : 'simple');
    G.gateOn = localStorage.getItem('cyc_gate') === '1';
    const mk = localStorage.getItem('cyc_marche');
    if(mk) G.marche = JSON.parse(mk);
  }catch(e){}
  if(G.prof.missions==null) G.prof.missions = 0;
  if(G.prof.cash==null) G.prof.cash = CAPITAL_DEPART;
}
loadLocal();

/* ---------- personnalisation : couleur, verre, texte, vibrations, conseils ----------
   Appliquée tout de suite, avant le premier affichage utile. */
const PERSO_DEFAUT = {accent:'or', verre:'intense', texte:'normal', vibrations:true, conseils:true};
const ACCENTS = {
  or:       {nom:'Or',        c1:'#ffd34d', c2:'#f5a524', txt:'#3a2600'},
  emeraude: {nom:'Émeraude',  c1:'#5df0b4', c2:'#16c784', txt:'#03281a'},
  saphir:   {nom:'Saphir',    c1:'#8ab8ff', c2:'#3b82f6', txt:'#071a3a'},
  rubis:    {nom:'Rubis',     c1:'#ff8a92', c2:'#ea3943', txt:'#3a0508'},
  amethyste:{nom:'Améthyste', c1:'#c9a6ff', c2:'#8b5cf6', txt:'#1e0b3d'}
};
let PERSO = {...PERSO_DEFAUT};
try{ PERSO = {...PERSO_DEFAUT, ...JSON.parse(localStorage.getItem('cyc_perso')||'{}')}; }catch(e){}
function appliquerPerso(){
  const r = document.documentElement, A = ACCENTS[PERSO.accent] || ACCENTS.or;
  r.style.setProperty('--acc1', A.c1); r.style.setProperty('--acc2', A.c2); r.style.setProperty('--acc-txt', A.txt);
  r.dataset.accent = PERSO.accent; r.dataset.verre = PERSO.verre; r.dataset.texte = PERSO.texte;
  const meta = document.querySelector('meta[name="theme-color"]'); if(meta) meta.content = '#0a0b0d';
}
function changerPerso(k, v){
  PERSO[k] = v;
  try{ localStorage.setItem('cyc_perso', JSON.stringify(PERSO)); }catch(e){}
  appliquerPerso();
}
appliquerPerso();

/* un petit retour tactile sur les gestes importants (Android ; iPhone ne l'autorise pas aux sites) */
const VIBRE = {coin:8, swipe:10, sell:12, win:[14,50,22], fail:28, levelup:[20,60,20,60,40]};
function vibrer(k){
  if(!PERSO.vibrations || !navigator.vibrate) return;
  const v = VIBRE[k]; if(v) try{ navigator.vibrate(v); }catch(e){}
}

/* ---------- deux affichages, une seule progression ---------- */
function applyMode(){
  const app = document.getElementById('app'); if(!app) return;
  app.classList.toggle('simple', G.mode==='simple');
  document.querySelectorAll('.modesw b').forEach(b=>b.classList.toggle('on', b.dataset.m===G.mode));
  const chip = document.getElementById('chipanon');
  if(chip && !G.revealPrices) chip.innerHTML = G.mode==='simple'
    ? '<span class="q">?</span>'
    : 'ACTIF <span class="q">? ? ?</span> · PÉRIODE MASQUÉE';
}
function setMode(m){
  G.mode = m; saveLocal(); applyMode();
  if(typeof Chart!=='undefined' && G.sc){ Chart.resize(); Chart.draw(); }
  if(typeof updateHUD==='function' && G.sc) updateHUD();
  if(typeof updateGate==='function' && G.sc) updateGate();
  if(typeof resetCardFace==='function') resetCardFace();
}
function wireModeSwitch(){
  document.querySelectorAll('.modesw b').forEach(b=>{
    b.onclick = ()=>{ if(G.mode===b.dataset.m) return; Audio_.play('click'); setMode(b.dataset.m); };
  });
  applyMode();
}

/* ---------- défi du jour : le même cycle pour tout le monde ----------
   Tiré du catalogue à partir de la date : chaque appareil tombe sur le même,
   sans serveur. Le nom du marché enregistré avec le cycle sert au classement. */
function defiDuJour(jour){
  jour = jour || jourLocal();
  if(typeof CATALOGUE==='undefined') return null;
  let h = 2166136261;
  for(const c of 'defi:'+jour){ h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  const L = CATALOGUE.scenarios;
  return L[(h>>>0) % L.length];
}
const marcheDefi = jour => 'DÉFI '+(jour||jourLocal());
const defiJoue = () => { try{ return localStorage.getItem('cyc_defi')===jourLocal(); }catch(e){ return false; } };

/* ---------- déconnexion : rien du compte précédent ne doit rester ---------- */
function oublierCompte(){
  ['cyc_tok','cyc_ref','cyc_uid','cyc_sale','cyc_file','cyc_prof','cyc_hist','cyc_partie','cyc_table',
   'cyc_last','cyc_defi'].forEach(k=>{ try{ localStorage.removeItem(k); }catch(e){} });
}

/* ---------- accès réservé aux comptes ---------- */
function requireAuth(){
  if(G.token) return true;
  location.replace('login.html');
  return false;
}

/* ---------- navigation ---------- */
function show(id){ $$('.screen').forEach(s=>s.classList.toggle('on', s.id===id)); }
function go(url){ location.href = url; }

/* barre de navigation du bas : une barre de verre, quatre icônes */
const ICONES = {
  accueil:'<path d="M3.5 10.5 12 3.5l8.5 7V20a1 1 0 0 1-1 1h-4.5v-6h-6v6H4.5a1 1 0 0 1-1-1z"/>',
  ligne:'<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5"/><circle cx="17" cy="9" r="2.5"/><path d="M16.5 14.6c2.6.2 4.5 2 4.5 4.9"/>',
  classement:'<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.7V17c0 .6-.5 1-1 1.2C7.9 18.8 7 20.2 7 22"/><path d="M14 14.7V17c0 .6.5 1 1 1.2 1.1.6 2 2 2 3.8"/><path d="M18 2H6v7a6 6 0 0 0 12 0z"/>',
  compte:'<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20.5c.8-3.6 3.8-5.8 7.5-5.8s6.7 2.2 7.5 5.8"/>'
};
const icone = k => `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONES[k]}</svg>`;
function rendreNav(){
  const nav = document.querySelector('nav.tabbar'); if(!nav) return;
  const on = nav.dataset.on;
  const L = [['accueil','index.html','Accueil'],['ligne','salon.html','Jouer en ligne'],
             ['classement','profil.html#classement','Classement'],['compte','profil.html','Mon compte']];
  nav.setAttribute('aria-label','Navigation principale');
  nav.innerHTML = L.map(([k,h,t])=>`<a href="${h}" data-k="${k}" aria-label="${t}" title="${t}"${k===on?' class="on" aria-current="page"':''}>${icone(k)}</a>`).join('');
  nav.querySelectorAll('a').forEach(a=>a.addEventListener('click', e=>{
    // sur la page compte, CLASSEMENT et COMPTE font défiler au lieu de recharger
    const cible = a.dataset.k==='classement' ? '#classement' : a.dataset.k==='compte' ? '#haut' : null;
    const el = cible && document.querySelector(cible);
    if(el && /profil\.html/.test(location.pathname)){ e.preventDefault(); el.scrollIntoView({behavior:'smooth'});
      nav.querySelectorAll('a').forEach(x=>x.classList.toggle('on', x===a)); }
  }));
}
rendreNav();

/* ---------- « Comment jouer » : trois étapes, ouvertes seules la première fois ---------- */
const AIDES = {
  trading:{titre:'Comment jouer au trading', etapes:[
    ['Regarde le graphique','Un vrai marché, sans nom ni date. Appuie sur <b>−</b> pour dézoomer et voir d’où vient le prix.'],
    ['Glisse la carte du bas','<b>À droite</b> pour acheter, <b>à gauche</b> pour attendre, <b>vers le haut</b> pour encaisser tes gains.'],
    ['Plus tu glisses loin, plus tu engages','Petits paliers = moins de risque. À la fin, l’actif est révélé avec ta note.']]},
  roulette:{titre:'Comment jouer à la roulette', etapes:[
    ['Choisis un jeton','1 €, 2 €, 5 €… dans la rangée JETON.'],
    ['Touche une case du tapis','Un numéro paie 35 fois, une douzaine 2 fois, rouge ou noir 1 fois. Tu peux miser sur plusieurs cases.'],
    ['Lance la bille','Le bouton <b>LANCER LA BILLE</b>. Le gain arrive tout seul dans ta caisse.']]},
  blackjack:{titre:'Comment jouer au blackjack', etapes:[
    ['Choisis ta mise','Ajoute des jetons, puis <b>DISTRIBUER</b>.'],
    ['Approche 21 sans dépasser','<b>TIRER</b> prend une carte, <b>RESTER</b> garde ta main. Les figures valent 10, l’as 1 ou 11.'],
    ['Bats le croupier','Il tire jusqu’à 17. Plus près de 21 que lui : tu gagnes ta mise. Un blackjack paie 1,5 fois.']]},
  poker:{titre:'Comment jouer au poker', etapes:[
    ['Lance une main','<b>NOUVELLE MAIN</b> : tu reçois deux cartes, cinq cartes communes arrivent au milieu.'],
    ['À ton tour, choisis','<b>SUIVRE</b> paie la mise, <b>RELANCER</b> monte, <b>SE COUCHER</b> abandonne la main.'],
    ['La meilleure main gagne le pot','La meilleure combinaison de 5 cartes parmi tes 2 et les 5 communes.']]},
  ligne:{titre:'Jouer avec tes amis', etapes:[
    ['Crée une table','Choisis le jeu puis <b>CRÉER UNE TABLE</b>.'],
    ['Invite','Le bouton <b>INVITER</b> envoie un lien, ou donne le code à 4 lettres.'],
    ['Joue comme en solo','Chacun mise sur sa propre caisse. Ce que tu gagnes ici, tu le gardes.']]}
};
function ouvrirAide(k){
  const A = AIDES[k]; if(!A) return;
  let el = document.getElementById('aide-feuille');
  if(!el){ el = document.createElement('div'); el.id='aide-feuille'; el.className='feuille';
    (document.getElementById('app')||document.body).appendChild(el); }
  el.innerHTML = `<div class="feuille-corps verre" role="dialog" aria-modal="true" aria-label="${A.titre}">
    <b class="feuille-titre">${A.titre}</b>
    <ol class="etapes">${A.etapes.map(([t,d],i)=>`<li><s>${i+1}</s><div><b>${t}</b><span>${d}</span></div></li>`).join('')}</ol>
    <button class="btn" id="aide-ok">J’AI COMPRIS</button></div>`;
  el.classList.add('on');
  const fermer = ()=>{ el.classList.remove('on'); try{ localStorage.setItem('cyc_aide_'+k,'1'); }catch(e){} };
  el.onclick = e=>{ if(e.target===el) fermer(); };
  document.getElementById('aide-ok').onclick = fermer;
}
document.querySelectorAll('[data-aide]').forEach(b=>{
  b.addEventListener('click', ()=>ouvrirAide(b.dataset.aide));
  let vu = true; try{ vu = localStorage.getItem('cyc_aide_'+b.dataset.aide)==='1'; }catch(e){}
  if(!vu && localStorage.getItem('cyc_tok')) setTimeout(()=>ouvrirAide(b.dataset.aide), 500);
});

/* le lien « mot de passe oublié » peut ramener sur n'importe quelle page */
if(/type=recovery/.test(location.hash) && !/login\.html/.test(location.pathname))
  location.replace('login.html'+location.hash);

/* ---------- chargement à la demande des séries de prix ---------- */
function chargerSerie(key){
  return new Promise((res,rej)=>{
    if(typeof SERIES!=='undefined' && SERIES[key]) return res(SERIES[key]);
    const s = document.createElement('script');
    s.src = 'assets/data/S_'+key+'.js';
    s.onload  = ()=> (typeof SERIES!=='undefined' && SERIES[key]) ? res(SERIES[key]) : rej(new Error('série vide : '+key));
    s.onerror = ()=> rej(new Error('série introuvable : '+key));
    document.head.appendChild(s);
  });
}

/* ---------- service worker : hors connexion + installation ---------- */
if('serviceWorker' in navigator && location.protocol.startsWith('http')){
  window.addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
}
