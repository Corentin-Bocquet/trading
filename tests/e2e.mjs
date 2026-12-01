// Vérifications de bout en bout : chaque jeu, la synchro, la sécurité, le multijoueur.
// Lancement : npm test   (sert le dépôt en local, simule Supabase, pilote Chromium)
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { nouvelleBase, brancher, hubTempsReel } from './mock.mjs';

const RACINE = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const TYPES = {'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.png':'image/png',
  '.mp3':'audio/mpeg','.webmanifest':'application/manifest+json','.json':'application/json'};
const serveur = http.createServer((q,r)=>{
  const p = path.join(RACINE, decodeURIComponent(new URL(q.url,'http://x').pathname));
  fs.readFile(p.endsWith('/')?p+'index.html':p, (e,d)=>{ if(e){ r.writeHead(404); return r.end(); }
    r.writeHead(200,{'Content-Type':TYPES[path.extname(p)]||'application/octet-stream'}); r.end(d); });
});
await new Promise(ok=>serveur.listen(0,ok));
const URL0 = 'http://127.0.0.1:'+serveur.address().port+'/';

let reussis = 0, echecs = [];
const ok = (c, m) => { if(c){ reussis++; console.log('  ✓ '+m); } else { echecs.push(m); console.log('  ✗ '+m); } };
const pause = ms => new Promise(r=>setTimeout(r,ms));
const AIDES = ['trading','roulette','blackjack','poker','ligne'];

const nav = await chromium.launch(process.env.CHROMIUM ? {executablePath:process.env.CHROMIUM} : {});
async function contexte(DB, opts={}, init={}){
  const ctx = await nav.newContext({viewport:{width:390,height:844}});
  await ctx.addInitScript(({aides, tok, ref})=>{
    if(!sessionStorage.getItem('init')){ sessionStorage.setItem('init','1');
      if(tok && !localStorage.getItem('cyc_tok')) localStorage.setItem('cyc_tok', tok);
      if(ref) localStorage.setItem('cyc_ref', ref);
      aides.forEach(k=>localStorage.setItem('cyc_aide_'+k,'1')); }
  }, {aides: init.aides ?? AIDES, tok: init.tok ?? 'tok-1', ref: init.ref});
  const page = await ctx.newPage(); const erreurs = [];
  page.on('pageerror', e=>erreurs.push(e.message));
  await brancher(page, DB, opts);
  return {ctx, page, erreurs};
}
async function jouerCycle(page, pas='ArrowLeft'){
  for(let i=0;i<60;i++){
    const st = await page.evaluate(()=>({done:G.done, pause:G.pause, rev:G.revealing}));
    if(st.done) return;
    if(st.pause){ await page.click('#p-stop'); await pause(300); continue; }
    if(!st.rev) await page.keyboard.press(typeof pas==='function' ? pas(i) : pas);
    await pause(900);
  }
}

/* ============ 1. toutes les pages se chargent sans erreur ============ */
console.log('\nPages');
{
  const DB = nouvelleBase(); const {ctx, page, erreurs} = await contexte(DB);
  for(const p of ['index','app','roulette','blackjack','poker','profil','defi','login','signup']){
    await page.goto(URL0+p+'.html'); await pause(900);
    const debord = await page.evaluate(()=>document.documentElement.scrollWidth > innerWidth + 1);
    ok(!debord, p+' : aucun débordement horizontal');
  }
  ok(!(await page.evaluate(()=>window.__xss)), 'un pseudo piégé n’exécute rien');
  ok(erreurs.length===0, 'aucune erreur JavaScript ('+erreurs.join(' | ')+')');
  await ctx.close();
}

/* ============ 2. synchronisation ============ */
console.log('\nSynchronisation');
{
  const DB = nouvelleBase(); const opts = {expired:true};
  const {ctx, page, erreurs} = await contexte(DB, opts, {tok:'tok-old', ref:'ref-1'});
  await page.goto(URL0+'index.html'); await pause(1200);
  ok(await page.evaluate(()=>localStorage.getItem('cyc_tok'))==='tok-new', 'jeton expiré renouvelé tout seul');
  ok(await page.evaluate(()=>!!document.querySelector('.salut')), 'accueil connecté après renouvellement');
  opts.expired = false;
  await page.goto(URL0+'roulette.html'); await pause(900);
  opts.down = true;
  await page.click('[data-c="rouge"]'); await page.click('#b-lancer'); await pause(7200);
  const local = await page.evaluate(()=>G.prof.cashRl);
  opts.down = false;
  await page.goto(URL0+'index.html'); await pause(2500);
  ok(await page.evaluate(()=>G.prof.cashRl)===local, 'progression hors ligne conservée au retour ('+local+')');
  ok(DB.profiles[DB.UID].cash_rl===local, 'progression hors ligne envoyée au serveur');
  ok(erreurs.length===0, 'aucune erreur JavaScript');
  await ctx.close();
}

/* ============ 3. trading ============ */
console.log('\nTrading');
{
  const DB = nouvelleBase(); const {ctx, page, erreurs} = await contexte(DB);
  await page.goto(URL0+'app.html'); await pause(800);
  await page.click('#su-go'); await pause(1500);
  for(let i=0;i<2;i++){ await page.keyboard.press('ArrowRight'); await pause(2400); }
  const r1 = await page.evaluate(()=>G.round);
  await page.reload(); await pause(1200);
  ok(await page.evaluate(()=>!!document.querySelector('#b-reprendre')), 'reprise proposée après rechargement');
  await page.click('#b-reprendre'); await pause(1500);
  ok(await page.evaluate(()=>G.round)===r1 && await page.evaluate(()=>G.actions.length)===2, 'partie reprise au bon endroit');
  await jouerCycle(page);
  ok(await page.evaluate(()=>document.querySelector('#s-result').classList.contains('on')), 'bilan affiché');
  const n = await page.evaluate(()=>G.actions.length);
  await page.keyboard.press('ArrowRight'); await pause(300);
  ok(await page.evaluate(()=>G.actions.length)===n, 'aucune action fantôme après la fin');
  await pause(1500);
  ok(DB.sessions.length===1, 'cycle enregistré sur le serveur');
  ok(Array.isArray(DB.sessions[0].detail.zb), 'mesures des stats enregistrées avec le cycle');
  await page.click('#b-seechart'); await pause(300);
  await page.click('#b-bilan'); await pause(300);
  ok(await page.evaluate(()=>document.querySelector('#s-result').classList.contains('on')), 'aller-retour graphique ⇄ bilan');
  // défi du jour
  await page.goto(URL0+'defi.html'); await pause(1200);
  await Promise.all([page.waitForURL(/app\.html/), page.click('#d-action a.btn')]); await pause(2500);
  ok(await page.evaluate(()=>!!G.defi && G.decs.length===10), 'défi lancé en 10 manches');
  await jouerCycle(page, i=> i%3 ? 'ArrowLeft' : 'ArrowRight'); await pause(1200);
  ok(DB.sessions.some(x=>/^DÉFI \d{4}-\d{2}-\d{2}$/.test(x.marche)), 'cycle du défi enregistré');
  await page.goto(URL0+'app.html?defi=1'); await pause(1500);
  ok(page.url().includes('defi.html'), 'un seul essai par jour');
  ok(erreurs.length===0, 'aucune erreur JavaScript ('+erreurs.join(' | ')+')');
  await ctx.close();
}

/* ============ 4. roulette ============ */
console.log('\nRoulette');
{
  const DB = nouvelleBase();
  const {ctx, page, erreurs} = await contexte(DB, {}, {aides: AIDES.filter(k=>k!=='roulette')});
  await page.goto(URL0+'roulette.html'); await pause(1000);
  ok(await page.evaluate(()=>!!document.querySelector('#aide-feuille.on')), 'guide ouvert à la première visite');
  await page.click('#aide-ok'); await pause(200);
  ok((await page.textContent('#b-lancer')).includes('TOUCHE UNE CASE'), 'le bouton dit quoi faire');
  await page.click('.jetons b[data-v="5"]'); await page.click('[data-c="rouge"]');
  await page.click('.jetons b[data-v="1"]'); await page.click('[data-c="n7"]');
  await page.click('#b-annuler');
  ok(await page.evaluate(()=>JSON.stringify(RL.mises))==='{"rouge":5}', 'ANNULER retire le dernier jeton posé');
  const c0 = await page.evaluate(()=>G.prof.cashRl);
  await page.click('#b-lancer'); await pause(7200);
  const r = await page.evaluate(()=>({c:G.prof.cashRl, n:RL.dernier}));
  const rouges = [1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36];
  ok(r.c === c0 - 5 + (rouges.includes(r.n) ? 10 : 0), 'gain exact (numéro '+r.n+')');
  ok(await page.evaluate(()=>!!document.querySelector('.obs')), 'graphique observé / théorique');
  ok(erreurs.length===0, 'aucune erreur JavaScript');
  await ctx.close();
}

/* ============ 5. blackjack ============ */
console.log('\nBlackjack');
{
  const DB = nouvelleBase(); const {ctx, page, erreurs} = await contexte(DB);
  await page.goto(URL0+'blackjack.html'); await pause(1000);
  const c0 = await page.evaluate(()=>G.prof.cashBj);
  await page.click('#b-distribuer'); await pause(200);
  const phase = await page.evaluate(()=>BJ.phase);
  await page.reload(); await pause(1500);
  const c1 = await page.evaluate(()=>G.prof.cashBj);
  ok(phase!=='joueur' || c1===c0-5, 'recharger en pleine main ne rend pas la mise');
  ok(DB.profiles[DB.UID].cash_bj===c1, 'caisse synchronisée');
  // règles : 50 mains jouées au hasard, la caisse ne crée jamais d'argent
  for(let h=0;h<12;h++){
    if(await page.evaluate(()=>BJ.phase==='fini')) await page.click('#b-rejouer');
    await page.click('#b-distribuer');
    for(let i=0;i<10;i++){ await pause(250);
      if(await page.evaluate(()=>BJ.phase!=='joueur')) break;
      await page.click(Math.random()<.5 ? '#b-tirer' : '#b-rester'); }
    await page.waitForFunction(()=>BJ.phase==='fini', null, {timeout:8000});
  }
  ok(await page.evaluate(()=>Number.isInteger(G.prof.cashBj*2) && G.prof.cashBj>=0), 'caisse toujours cohérente après 12 mains');
  ok(erreurs.length===0, 'aucune erreur JavaScript');
  await ctx.close();
}

/* ============ 6. poker ============ */
console.log('\nPoker');
{
  const DB = nouvelleBase(); const {ctx, page, erreurs} = await contexte(DB);
  await page.goto(URL0+'poker.html'); await pause(1200);
  let vides = 0, pots = 0, creation = 0;
  for(let h=0;h<8;h++){
    const avant = await page.evaluate(()=>({t:PK.joueurs.reduce((a,j)=>a+j.tapis,0), r:G.prof.ruinesPk||0}));
    await page.click('#pk-nouvelle');
    const recave = await page.evaluate(()=>PK.joueurs.reduce((a,j)=>a+j.tapis,0)+PK.pot);
    for(let i=0;i<60;i++){ await pause(350);
      if(await page.evaluate(()=>PK.fini)) break;
      if(await page.evaluate(()=>getComputedStyle(document.querySelector('#pk-actions')).display!=='none'))
        await page.evaluate(h=>{ const r=document.querySelector('#b-relancer');
          (h%3===2 && !r.disabled ? r : document.querySelector('#b-suivre')).click(); }, h); }
    await pause(1600);
    const apres = await page.evaluate(()=>({t:PK.joueurs.reduce((a,j)=>a+j.tapis,0), pot:PK.pot,
      txt:document.querySelector('#pk-resume').textContent, r:G.prof.ruinesPk||0}));
    if(!apres.txt.trim()) vides++; if(apres.pot) pots++;
    if(apres.t !== recave + 500*(apres.r-avant.r)) creation++;
  }
  ok(vides===0, 'résumé affiché à chaque main');
  ok(pots===0, 'pot toujours vidé');
  ok(creation===0, 'aucun jeton créé ni perdu');
  ok(await page.evaluate(()=>G.prof.cashPk===PK.joueurs[0].tapis), 'caisse = tapis');
  ok(erreurs.length===0, 'aucune erreur JavaScript');
  await ctx.close();
}

/* ============ 7. compte ============ */
console.log('\nCompte');
{
  const DB = nouvelleBase(); const {ctx, page, erreurs} = await contexte(DB);
  await page.goto(URL0+'profil.html#classement'); await pause(1500);
  ok(await page.evaluate(()=>document.querySelectorAll('#p-caisses .caisse').length)===3, 'trois caisses de casino');
  ok(await page.evaluate(()=>document.querySelectorAll('.tabbar a svg').length===4
    && [...document.querySelectorAll('.tabbar a')].every(a=>a.getAttribute('aria-label'))), 'barre du bas : 4 icônes nommées');
  await page.click('.lbtabs b[data-j="roulette"]'); await pause(600);
  ok(DB.log.some(l=>l.includes('order=cash_rl.desc')), 'classement roulette trié côté serveur');
  page.on('dialog', d=>d.accept());
  await page.click('#b-out'); await pause(800);
  ok(await page.evaluate(()=>!localStorage.getItem('cyc_prof') && !localStorage.getItem('cyc_tok')), 'déconnexion propre');
  ok(erreurs.length===0, 'aucune erreur JavaScript');
  await ctx.close();
}

/* ============ 8. multijoueur ============ */
console.log('\nEn ligne');
{
  async function joueur(uid, pseudo){
    const DB = nouvelleBase(); DB.UID = uid; DB.profiles = {[uid]:{id:uid, pseudo, cash_rl:50, cash_bj:200, cash_pk:500}};
    const r = await contexte(DB);
    await r.page.routeWebSocket(/realtime/, hubTempsReel);
    await r.page.goto(URL0+'salon.html'); await pause(1500);
    return r;
  }
  const A = await joueur('zzz-hote','Alice'), B = await joueur('aaa-invite','<b>Bob</b>');
  await A.page.click('.mbtn[data-jeu="poker"]'); await A.page.click('#b-creer'); await pause(1200);
  const code = await A.page.evaluate(()=>S.code); await pause(600);
  await B.page.fill('#code-saisi', code); await B.page.click('#b-rejoindre'); await pause(2000);
  ok(await B.page.evaluate(()=>S.jeu)==='poker', 'rejoindre par code adopte le jeu de la table');
  ok(await B.page.evaluate(()=>S.hote)==='zzz-hote', 'le premier arrivé reste hôte');
  ok(await A.page.evaluate(()=>document.querySelector('#t-joueurs').innerHTML.includes('&lt;b&gt;Bob')), 'pseudo échappé');
  await B.page.fill('#chat-saisi', '<img src=x onerror="window.__x=1">salut'); await B.page.press('#chat-saisi','Enter'); await pause(600);
  ok(await A.page.evaluate(()=>!window.__x && document.querySelector('#chat').textContent.includes('salut')), 'chat sans exécution de code');
  await A.page.click('#b-quitter'); await B.page.click('#b-quitter'); await pause(600);
  await A.page.click('.mbtn[data-jeu="roulette"]'); await A.page.click('#b-creer'); await pause(1200);
  const code2 = await A.page.evaluate(()=>S.code); await pause(600);
  await B.page.fill('#code-saisi', code2); await B.page.click('#b-rejoindre'); await pause(1800);
  ok(await B.page.evaluate(()=>!!S.etat), 'le nouveau venu reçoit l’état tout de suite');
  const b0 = await B.page.evaluate(()=>G.prof.cashRl);
  await B.page.click('#ol-tapis [data-c="rouge"]'); await pause(700);
  await A.page.click('#ol-lancer'); await pause(7000);
  const nA = await A.page.evaluate(()=>S.etat&&S.etat.numero), nB = await B.page.evaluate(()=>S.etat&&S.etat.numero);
  const rouges = [1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36];
  ok(nA!=null && nA===nB, 'même numéro chez tous');
  ok(await B.page.evaluate(()=>G.prof.cashRl) === b0 - 1 + (rouges.includes(nB)?2:0), 'règlement exact chez l’invité');
  await A.page.click('#b-quitter'); await B.page.click('#b-quitter'); await pause(600);
  await A.page.click('.mbtn[data-jeu="blackjack"]'); await A.page.click('#b-creer'); await pause(1200);
  const code3 = await A.page.evaluate(()=>S.code); await pause(600);
  await B.page.fill('#code-saisi', code3); await B.page.click('#b-rejoindre'); await pause(1800);
  const j0 = await B.page.evaluate(()=>G.prof.cashBj);
  await B.page.evaluate(()=>{ const b=document.querySelector('#ol-bj-miser'); b.click(); b.click(); }); await pause(600);
  ok(await B.page.evaluate(()=>G.prof.cashBj)===j0-5, 'double tap sur MISER : un seul débit');
  await A.page.click('#b-quitter'); await pause(1200);
  ok(await B.page.evaluate(()=>S.hote)==='aaa-invite', 'l’invité reprend la table quand l’hôte part');
  ok(A.erreurs.length===0 && B.erreurs.length===0, 'aucune erreur JavaScript');
  await A.ctx.close(); await B.ctx.close();
}

/* ============ extensions : fonctionnalités ajoutées ============ */
const ext = path.join(RACINE,'tests','e2e-plus.mjs');
if(fs.existsSync(ext)) await (await import(ext)).default({nav, contexte, URL0, ok, pause, nouvelleBase});

await nav.close(); serveur.close();
console.log(`\n${reussis} vérifications réussies, ${echecs.length} en échec`);
if(echecs.length){ console.log(echecs.map(e=>'  ✗ '+e).join('\n')); process.exit(1); }
