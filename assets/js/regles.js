/* ============================================================
   LES RÈGLES PURES DES JEUX DE CARTES
   Valeur d'une main, comparaison, meilleure combinaison. Aucun
   affichage, aucun état : partagé par le solo et par les tables
   en ligne.
   ============================================================ */

/* ---------- blackjack : l'as vaut 11 tant que ça ne dépasse pas ---------- */
function pointsBJ(cartes){
  let t=0, as=0;
  for(const c of cartes){
    if(c.v==='A'){ as++; t+=11; }
    else if(['J','Q','K','10'].includes(c.v)) t+=10;
    else t+=+c.v;
  }
  while(t>21 && as>0){ t-=10; as--; }
  return {total:t, souple: as>0};
}
const estBJ = m => m.length===2 && pointsBJ(m).total===21;

/* ---------- poker : valeur d'une main de 5 cartes ---------- */
const ORDRE = {'2':2,'3':3,'4':4,'5':5,'6':6,'7':7,'8':8,'9':9,'10':10,'J':11,'Q':12,'K':13,'A':14};
const NOM_MAIN = ['Carte haute','Paire','Double paire','Brelan','Quinte','Couleur',
                  'Full','Carré','Quinte flush'];

function classe5(cartes){
  const v = cartes.map(c=>ORDRE[c.v]).sort((a,b)=>b-a);
  const couleur = cartes.every(c=>c.co===cartes[0].co);
  const cpt = {}; v.forEach(x=>cpt[x]=(cpt[x]||0)+1);
  const groupes = Object.entries(cpt).map(([x,n])=>[n,+x])
    .sort((a,b)=> b[0]-a[0] || b[1]-a[1]);
  // quinte, en tenant compte de l'as bas (A 2 3 4 5)
  const uniq = [...new Set(v)];
  let suite = 0;
  if(uniq.length===5){
    if(uniq[0]-uniq[4]===4) suite = uniq[0];
    else if(uniq[0]===14 && uniq[1]===5 && uniq[4]===2) suite = 5;
  }
  if(couleur && suite) return [8, suite];
  if(groupes[0][0]===4) return [7, groupes[0][1], groupes[1][1]];
  if(groupes[0][0]===3 && groupes[1][0]===2) return [6, groupes[0][1], groupes[1][1]];
  if(couleur) return [5, ...v];
  if(suite) return [4, suite];
  if(groupes[0][0]===3) return [3, groupes[0][1], ...groupes.slice(1).map(g=>g[1])];
  if(groupes[0][0]===2 && groupes[1][0]===2) return [2, groupes[0][1], groupes[1][1], groupes[2][1]];
  if(groupes[0][0]===2) return [1, groupes[0][1], ...groupes.slice(1).map(g=>g[1])];
  return [0, ...v];
}
function compare(a,b){ for(let i=0;i<Math.max(a.length,b.length);i++){
  const d=(a[i]||0)-(b[i]||0); if(d) return d; } return 0; }

/* meilleure main parmi 7 cartes : on essaie les 21 combinaisons */
function meilleure7(cartes){
  let best=null;
  for(let a=0;a<cartes.length-4;a++)
   for(let b=a+1;b<cartes.length-3;b++)
    for(let c=b+1;c<cartes.length-2;c++)
     for(let d=c+1;d<cartes.length-1;d++)
      for(let e=d+1;e<cartes.length;e++){
        const r=classe5([cartes[a],cartes[b],cartes[c],cartes[d],cartes[e]]);
        if(!best || compare(r,best)>0) best=r;
      }
  return best;
}

/* ---------- blackjack : stratégie de base (6 jeux, croupier reste à 17,
   doublement sur deux cartes, après séparation aussi). Renvoie le coup
   mathématiquement le meilleur et une raison en une phrase. ---------- */
function conseilBJ(cartes, visible, peutDoubler, peutSeparer){
  const vc = visible.v==='A' ? 11 : (['J','Q','K','10'].includes(visible.v) ? 10 : +visible.v);
  const p = pointsBJ(cartes), t = p.total;
  const D = (a,b)=>vc>=a && vc<=b;
  const R = (coup, pourquoi)=>({coup, pourquoi});
  const doubleOu = (repli, pourquoi)=> peutDoubler ? R('DOUBLER', pourquoi) : R(repli, pourquoi);
  // paires
  const dix = c => ['J','Q','K','10'].includes(c.v) ? '10' : c.v;
  if(peutSeparer && cartes.length===2 && dix(cartes[0])===dix(cartes[1])){
    const v = dix(cartes[0]);
    if(v==='A' || v==='8') return R('SÉPARER', v==='A' ? 'Deux as : chacun peut devenir 21.' : 'Deux 8 font 16, la pire main : on repart de deux 8.');
    if(v==='9' && (D(2,6)||D(8,9))) return R('SÉPARER', 'Deux 9 séparés battent ce croupier plus souvent que 18.');
    if((v==='7'||v==='3'||v==='2') && D(2,7)) return R('SÉPARER', 'Le croupier est faible : deux mains valent mieux qu’une.');
    if(v==='6' && D(2,6)) return R('SÉPARER', 'Le croupier risque de sauter : on double l’exposition.');
    if(v==='4' && D(5,6)) return R('SÉPARER', 'Contre un 5 ou un 6, deux mains de 4 rapportent plus.');
  }
  // mains souples (un as compté 11)
  if(p.souple && t<21){
    if(t>=19) return R('RESTER', t+' souple : déjà une très bonne main.');
    if(t===18){ if(D(3,6)) return doubleOu('RESTER', '18 souple contre un croupier faible : on en profite.');
      if(D(2,8)) return R('RESTER', '18 souple suffit contre un '+(vc===11?'as':vc)+'.');
      return R('TIRER', '18 souple ne bat pas souvent un '+(vc===11?'as':vc)+' : une carte ne peut pas te faire sauter.'); }
    if(t===17 && D(3,6)) return doubleOu('TIRER', '17 souple : impossible de sauter, et le croupier est faible.');
    if((t===15||t===16) && D(4,6)) return doubleOu('TIRER', 'Main souple contre un 4, 5 ou 6 : on double.');
    if((t===13||t===14) && D(5,6)) return doubleOu('TIRER', 'Main souple contre un 5 ou 6 : on double.');
    return R('TIRER', 'Avec un as souple, tirer ne peut pas te faire sauter.');
  }
  // mains dures
  if(t>=17) return R('RESTER', t+' : tirer te ferait sauter trop souvent.');
  if(t>=13) return D(2,6) ? R('RESTER', t+' contre un '+vc+' : laisse le croupier prendre le risque de sauter.')
                          : R('TIRER', t+' ne bat pas un '+(vc===11?'as':vc)+' : il faut s’améliorer.');
  if(t===12) return D(4,6) ? R('RESTER', '12 contre un '+vc+' : le croupier saute souvent.')
                           : R('TIRER', '12 contre un '+(vc===11?'as':vc)+' : tirer est moins risqué que rester.');
  if(t===11) return vc<=10 ? doubleOu('TIRER', '11 : la meilleure main pour doubler.') : R('TIRER', '11 contre un as : on tire sans doubler.');
  if(t===10) return D(2,9) ? doubleOu('TIRER', '10 contre un '+vc+' : bon moment pour doubler.') : R('TIRER', '10 : tire une carte.');
  if(t===9 && D(3,6)) return doubleOu('TIRER', '9 contre un croupier faible : on double.');
  return R('TIRER', t+' : aucune carte ne peut te faire sauter.');
}

/* ---------- poker : chances de gagner estimées par simulation ----------
   On distribue au hasard ce qu'on ne voit pas, des centaines de fois. */
function chancesPoker(main, commune, adversaires, n=400){
  if(!main || main.length<2 || adversaires<1) return null;
  const vues = new Set([...main, ...commune].map(c=>c.v+c.co));
  const paquet = [];
  for(let co=0;co<4;co++) for(const v of VALEURS) if(!vues.has(v+co)) paquet.push({v, co});
  let gagne = 0;
  for(let k=0;k<n;k++){
    const d = paquet.slice();
    for(let i=d.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [d[i],d[j]]=[d[j],d[i]]; }
    let x = 0; const board = commune.concat(d.slice(x, x += 5-commune.length));
    const moi = meilleure7([...main, ...board]);
    let meilleur = true, egal = 0;
    for(let a=0;a<adversaires;a++){
      const r = meilleure7([d[x++], d[x++], ...board]), c = compare(r, moi);
      if(c>0){ meilleur=false; break; } if(c===0) egal++;
    }
    if(meilleur) gagne += 1/(1+egal);
  }
  return gagne/n;
}
