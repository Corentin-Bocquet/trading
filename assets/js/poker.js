/* ============================================================
   POKER — TEXAS HOLD'EM
   Table de 4 : toi et trois adversaires. Blindes 5 et 10.
   Le paquet est mélangé au générateur cryptographique, personne
   ne voit les cartes des autres avant l'abattage.
   ============================================================ */

/* les règles pures (classe5, compare, meilleure7) vivent dans regles.js */

/* ---------- état de la table ---------- */
const PK = {
  blinde:10, sabot:[], commune:[], pot:0, tour:'', // preflop flop turn river abattage
  joueurs:[], bouton:0, mise:0, relanceMin:0, actif:0, dernierRelanceur:0, fini:true
};
const NOMS_BOTS = ['Nadia','Bruno','Salim'];

function nouvelleTable(){
  PK.joueurs = [
    {nom:'Toi', humain:true, tapis:Math.max(20, Math.round(G.prof.cashPk)), main:[], engage:0, couche:false, allin:false},
    ...NOMS_BOTS.map(n=>({nom:n, humain:false, tapis:500, main:[], engage:0, couche:false, allin:false}))
  ];
  PK.bouton = 0;
}

function nouvelleMain(){
  if(PK.joueurs[0].tapis < PK.blinde){ PK.joueurs[0].tapis = PK_DEPART; G.prof.cashPk = PK_DEPART; }
  PK.joueurs.forEach(j=>{ if(j.tapis < PK.blinde) j.tapis = 500; });   // les adversaires se recavent
  PK.sabot = nouveauSabot(1);
  PK.commune = []; PK.pot = 0; PK.tour='preflop'; PK.fini=false;
  PK.aParle = 0;                               // sinon le compte de la main d'avant court encore
  PK.debut = PK.joueurs[0].tapis;              // pour annoncer le vrai gain net de la main
  PK.bouton = (PK.bouton+1) % 4;
  PK.joueurs.forEach(j=>{ j.main=[PK.sabot.pop(), PK.sabot.pop()];
    j.engage=0; j.total=0; j.couche=false; j.allin=false; });

  const pb = (PK.bouton+1)%4, gb = (PK.bouton+2)%4;
  engager(pb, Math.floor(PK.blinde/2));
  engager(gb, PK.blinde);
  PK.mise = PK.blinde; PK.relanceMin = PK.blinde;
  PK.dernierRelanceur = gb;
  PK.actif = (gb+1)%4;
  Audio_.play('swipe');
  peindrePK();
  setTimeout(tourDeJeu, 500);
}

function engager(i, m){
  const j = PK.joueurs[i];
  const v = Math.max(0, Math.min(m, j.tapis));
  j.tapis -= v; j.engage += v; j.total = (j.total||0) + v; PK.pot += v;
  if(j.tapis===0) j.allin = true;
  // ce que tu mises quitte ta caisse tout de suite : recharger la page ne le rend pas
  if(j.humain && v>0){ G.prof.cashPk = Math.round(j.tapis); Cloud.sauver(); }
}

const enJeu = () => PK.joueurs.filter(j=>!j.couche);
const peuventParler = () => PK.joueurs.filter(j=>!j.couche && !j.allin);

/* ---------- boucle de jeu ---------- */
function tourDeJeu(){
  if(PK.fini) return;
  if(enJeu().length === 1){ finirMain(); return; }
  // tout le monde a parlé et égalisé ?
  const restants = peuventParler();
  const tousEgaux = restants.every(j=>j.engage===PK.mise || j.allin);
  if(restants.length<=1 && tousEgaux){ etapeSuivante(); return; }
  if(tousEgaux && PK.aParle >= restants.length){ etapeSuivante(); return; }

  const j = PK.joueurs[PK.actif];
  if(j.couche || j.allin){ PK.actif=(PK.actif+1)%4; return tourDeJeu(); }
  if(j.humain){ peindrePK(); return; }          // on attend le clic
  setTimeout(()=>jouerBot(PK.actif), 700 + Math.random()*500);
}

function avancer(){
  if(PK.fini) return;
  PK.aParle = (PK.aParle||0) + 1;
  PK.actif = (PK.actif+1)%4;
  peindrePK();
  setTimeout(tourDeJeu, 250);
}

function actionSuivre(i){
  if(PK.fini) return;
  const j = PK.joueurs[i], d = PK.mise - j.engage;
  engager(i, d);
  Audio_.play(d>0?'coin':'click');
  avancer();
}
function actionCoucher(i){ if(PK.fini) return; PK.joueurs[i].couche = true; Audio_.play('click'); avancer(); }
function actionRelancer(i, montant){
  if(PK.fini) return;
  const j = PK.joueurs[i];
  // un tapis qui ne couvre même pas la mise en cours n'est pas une relance
  if(j.engage + j.tapis <= PK.mise){ actionSuivre(i); return; }
  const cible = Math.min(j.engage + j.tapis, Math.max(PK.mise + PK.relanceMin, montant));
  engager(i, cible - j.engage);
  PK.relanceMin = Math.max(PK.relanceMin, cible - PK.mise);
  PK.mise = Math.max(PK.mise, j.engage);
  PK.dernierRelanceur = i; PK.aParle = 0;
  Audio_.play('coin');
  avancer();
}

function etapeSuivante(){
  PK.joueurs.forEach(j=>{ j.engage = 0; });
  PK.mise = 0; PK.relanceMin = PK.blinde; PK.aParle = 0;
  if(PK.tour==='preflop'){ PK.tour='flop'; PK.commune.push(PK.sabot.pop(),PK.sabot.pop(),PK.sabot.pop()); }
  else if(PK.tour==='flop'){ PK.tour='turn'; PK.commune.push(PK.sabot.pop()); }
  else if(PK.tour==='turn'){ PK.tour='river'; PK.commune.push(PK.sabot.pop()); }
  else { finirMain(); return; }
  Audio_.play('click');
  PK.actif = (PK.bouton+1)%4;
  peindrePK();
  setTimeout(tourDeJeu, 700);
}

/* ---------- abattage et partage du pot, pots secondaires compris ---------- */
function finirMain(){
  PK.fini = true; PK.tour = 'abattage';
  while(PK.commune.length<5 && enJeu().length>1) PK.commune.push(PK.sabot.pop());

  const lignes = [];

  const forces = new Map();
  if(PK.commune.length===5) enJeu().forEach(j=>forces.set(j, meilleure7([...j.main, ...PK.commune])));

  // un pot par palier d'engagement : personne ne peut gagner plus qu'il n'a misé
  const paliers = [...new Set(PK.joueurs.map(j=>j.total||0).filter(t=>t>0))].sort((a,b)=>a-b);
  let precedent = 0, reparti = 0;
  paliers.forEach(niv=>{
    const contributeurs = PK.joueurs.filter(j=>(j.total||0) >= niv);
    const montant = (niv - precedent) * contributeurs.length;
    precedent = niv;
    if(montant <= 0) return;
    const eligibles = contributeurs.filter(j=>!j.couche);
    if(!eligibles.length){
      const part = Math.floor(montant/contributeurs.length);
      contributeurs.forEach(j=> j.tapis += part);
      reparti += part*contributeurs.length; return;
    }
    let best=null;
    eligibles.forEach(j=>{ const f=forces.get(j); if(f && (!best||compare(f,best)>0)) best=f; });
    const gagnants = best ? eligibles.filter(j=>compare(forces.get(j),best)===0) : eligibles;
    const part = Math.floor(montant/gagnants.length);
    const reste = montant - part*gagnants.length;
    gagnants.forEach((j,k)=> j.tapis += part + (k===0 ? reste : 0));
    reparti += montant;
    // un même gagnant sur plusieurs pots : une seule ligne, montants additionnés
    const qui = gagnants.map(j=>j.nom).join(' et ') + (best ? ' avec ' + NOM_MAIN[best[0]].toLowerCase() : ' remporte');
    const deja = lignes.find(l=>l.qui===qui);
    if(deja) deja.m += montant; else lignes.push({qui, m:montant});
  });
  PK.pot = Math.max(0, PK.pot - reparti);
  lignes.forEach((l,k)=>{ lignes[k] = l.qui + ' : ' + l.m + ' €'; });

  const delta = PK.joueurs[0].tapis - (PK.debut!=null ? PK.debut : PK.joueurs[0].tapis);
  G.prof.mainsPk = (G.prof.mainsPk||0)+1;

  // ruine constatée tout de suite : on ne laisse pas une cave vide traîner
  let ruine = false;
  if(PK.joueurs[0].tapis < PK.blinde){
    ruine = true;
    G.prof.ruinesPk = (G.prof.ruinesPk||0)+1;
    PK.joueurs[0].tapis = PK_DEPART;
    lignes.push('Tu as tout perdu : cave remise à ' + PK_DEPART + ' €');
  }
  G.prof.cashPk = Math.round(PK.joueurs[0].tapis);
  majSerie(); Cloud.sauver();
  Audio_.play(delta>0?'win':delta<0?'fail':'click');
  peindrePK(lignes.join(' · '), delta, ruine);
}

/* ---------- adversaires ---------- */
function forceMain(j){
  if(PK.commune.length===0){
    const [a,b]=j.main, va=ORDRE[a.v], vb=ORDRE[b.v];
    const paire = va===vb, assortie = a.co===b.co;
    let f = (Math.max(va,vb) + Math.min(va,vb)*0.5)/21;
    if(paire) f += .35; if(assortie) f += .08;
    if(Math.abs(va-vb)<=2 && !paire) f += .05;
    return Math.min(1, f);
  }
  const r = meilleure7([...j.main, ...PK.commune]);
  return Math.min(1, r[0]/8 + 0.06);
}
function jouerBot(i){
  // la main a pu se terminer pendant que l'adversaire « réfléchissait »
  if(PK.fini || PK.actif!==i) return;
  const j = PK.joueurs[i];
  if(j.couche || j.allin){ avancer(); return; }
  const f = forceMain(j) + (Math.random()-0.5)*0.16;
  const aPayer = PK.mise - j.engage;
  const cotePot = aPayer / Math.max(1, PK.pot + aPayer);
  if(aPayer > 0 && f < 0.30 + cotePot*0.5){ actionCoucher(i); return; }
  if(f > 0.62 && Math.random() < 0.55){
    actionRelancer(i, PK.mise + PK.relanceMin + Math.round(PK.pot*0.4));
    return;
  }
  actionSuivre(i);
}

/* ---------- affichage ---------- */
function messagePK(t){
  const e=$('#pk-msg'); e.textContent=t; e.classList.add('on');
  clearTimeout(window._pm); window._pm=setTimeout(()=>e.classList.remove('on'),3000);
}

function peindrePK(resume, delta, ruine){
  $('#pk-pot').textContent = PK.pot + ' €';
  $('#pk-tour').textContent = ({preflop:'PRÉFLOP',flop:'FLOP',turn:'TURN',river:'RIVER',abattage:'ABATTAGE'})[PK.tour]||'';
  $('#pk-commune').innerHTML = PK.commune.map(c=>carteHTML(c)).join('')
    || '<span class="note" style="align-self:center">cartes communes à venir</span>';

  $('#pk-bots').innerHTML = PK.joueurs.slice(1).map((j,k)=>{
    const i = k+1;
    const montre = PK.tour==='abattage' && !j.couche;
    return `<div class="pkbot${j.couche?' couche':''}${PK.actif===i&&!PK.fini?' actif':''}">
      <div class="pknom">${j.nom}${i===PK.bouton?' <s class="bouton">D</s>':''}</div>
      <div class="cartes mini">${j.main.map(c=>carteHTML(c, !montre)).join('')}</div>
      <div class="pktapis">${fmt(j.tapis)} €${j.engage?` · mise ${j.engage} €`:''}${j.couche?' · couché':''}</div>
    </div>`;
  }).join('');

  const moi = PK.joueurs[0];
  $('#pk-main').innerHTML = moi.main.map(c=>carteHTML(c)).join('');
  $('#pk-tapis').textContent = fmt(moi.tapis)+' €';
  $('#pk-engage').textContent = moi.engage ? moi.engage+' €' : '—';
  $('#pk-force').textContent = PK.commune.length && !moi.couche
    ? NOM_MAIN[meilleure7([...moi.main, ...PK.commune])[0]] : '';

  const monTour = !PK.fini && PK.actif===0 && !moi.couche && !moi.allin;
  $('#pk-actions').style.display = monTour ? '' : 'none';
  $('#pk-nouvelle').style.display = PK.fini ? '' : 'none';
  if(monTour){
    const aPayer = PK.mise - moi.engage;
    $('#b-suivre').textContent = aPayer>0 ? `SUIVRE ${Math.min(aPayer, moi.tapis)} €` : 'PAROLE (CHECK)';
    $('#b-coucher').style.display = aPayer>0 ? '' : 'none';
    const relance = PK.mise + PK.relanceMin;
    $('#b-relancer').textContent = `RELANCER À ${Math.min(relance, moi.engage+moi.tapis)} €`;
    $('#b-relancer').disabled = moi.engage + moi.tapis <= PK.mise;
    $('#b-tapis').textContent = `TAPIS ${fmt(moi.tapis)} €`;
  }
  // tes chances (simulation) comparées à la cote du pot : suivre est-il rentable ?
  const zc = $('#pk-conseil');
  ['#b-suivre','#b-relancer','#b-coucher'].forEach(b=>$(b).classList.remove('reco'));
  if(monTour && PERSO.conseils){
    const adv = PK.joueurs.filter((j,i)=>i>0 && !j.couche).length;
    const cle = moi.main.map(c=>c.v+c.co).join()+PK.commune.map(c=>c.v+c.co).join()+adv;
    if(PK._cle !== cle){ PK._cle = cle; PK._chances = chancesPoker(moi.main, PK.commune, adv); }
    const ch = PK._chances, aPayer = Math.min(PK.mise - moi.engage, moi.tapis);
    const cote = aPayer>0 ? aPayer/(PK.pot+aPayer) : 0;
    const pc = v => Math.round(v*100)+' %';
    let reco, txt;
    if(aPayer<=0){ reco = ch>0.6 ? '#b-relancer' : '#b-suivre';
      txt = ch>0.6 ? 'Main forte : fais payer les autres.' : 'Personne n’a misé : regarder la carte suivante est gratuit.'; }
    else if(ch>=cote){ reco = ch>0.6 ? '#b-relancer' : '#b-suivre';
      txt = `Payer ${aPayer} € pour un pot de ${PK.pot+aPayer} € demande ${pc(cote)} de chances. Tu en as plus : suivre est rentable.`; }
    else { reco = '#b-coucher';
      txt = `Payer ${aPayer} € demande ${pc(cote)} de chances, tu n’en as que ${pc(ch)}. À la longue, suivre fait perdre.`; }
    zc.innerHTML = `<b>Tes chances : ${pc(ch)}</b><span>${txt}</span>`; zc.hidden = false;
    if($(reco).style.display!=='none') $(reco).classList.add('reco');
  } else zc.hidden = true;
  $('#pk-resume').innerHTML = resume
    ? `<b class="${delta>0?'pos':delta<0?'neg':''}">${delta>0?'+'+fmt(delta):fmt(delta)} €</b><span>${resume}</span>`
    : '';
  $('#pk-solde').textContent = fmt(G.prof.cashPk)+' €';
  $('#pk-mains').textContent = fmt(G.prof.mainsPk||0);
  $('#ruine-pk').classList.toggle('on', !!ruine);
}

/* ---------- amorçage ---------- */
(function bootPK(){
  if(!requireAuth()) return;
  wireModeSwitch();
  $('#b-suivre').onclick   = ()=>{ Audio_.wake(); actionSuivre(0); };
  $('#b-coucher').onclick  = ()=>actionCoucher(0);
  $('#b-relancer').onclick = ()=>actionRelancer(0, PK.mise + PK.relanceMin);
  $('#b-tapis').onclick    = ()=>actionRelancer(0, PK.joueurs[0].engage + PK.joueurs[0].tapis);
  $('#pk-nouvelle').onclick= ()=>{ Audio_.wake(); nouvelleMain(); };
  $('#b-sound').onclick = ()=>{ const on=Audio_.toggle();
    $('#b-sound').textContent = on?'SON':'MUET'; $('#b-sound').classList.toggle('off',!on); };
  if(!Audio_.isOn()){ $('#b-sound').textContent='MUET'; $('#b-sound').classList.add('off'); }

  (async()=>{
    if(G.token){ try{ await Cloud.restore(); }catch(e){} }
    nouvelleTable(); PK.fini = true; peindrePK();
  })();
})();
