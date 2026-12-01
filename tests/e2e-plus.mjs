// Vérifications des fonctionnalités ajoutées : personnalisation, conseils, succès, petits écrans.
export default async function({nav, contexte, URL0, ok, pause, nouvelleBase}){
  console.log('\nPersonnalisation');
  {
    const DB = nouvelleBase(); const {ctx, page, erreurs} = await contexte(DB);
    await page.goto(URL0+'profil.html'); await pause(1200);
    ok(await page.evaluate(()=>document.querySelectorAll('#r-accent button').length)===5, 'cinq couleurs proposées');
    await page.click('#r-accent button[data-k="saphir"]');
    await page.click('#r-verre b[data-v="opaque"]');
    await page.click('#r-texte b[data-v="grand"]');
    await page.goto(URL0+'index.html'); await pause(900);
    const st = await page.evaluate(()=>({acc:getComputedStyle(document.documentElement).getPropertyValue('--acc2').trim(),
      flou:getComputedStyle(document.querySelector('.tabbar')).backdropFilter, zoom:getComputedStyle(document.querySelector('#app')).zoom}));
    ok(st.acc==='#3b82f6', 'la couleur choisie suit sur toutes les pages');
    ok(st.flou==='none', 'verre opaque : plus de flou');
    ok(+st.zoom>1, 'grand texte appliqué');
    const debord = await page.evaluate(()=>document.documentElement.scrollWidth > innerWidth+1);
    ok(!debord, 'grand texte : aucun débordement');
    await page.click('.tabbar a[data-k="compte"]'); await pause(1200);
    await page.click('#s-conseils'); 
    ok(await page.evaluate(()=>PERSO.conseils===false), 'conseils désactivables');
    await page.click('#s-conseils');
    ok(await page.evaluate(()=>document.querySelectorAll('#p-succes .succ').length)===4, 'succès : les 4 plus proches d’abord');
    await page.click('#b-succes'); await pause(200);
    ok(await page.evaluate(()=>document.querySelectorAll('#p-succes .succ').length)===12, 'succès : les 12 sur demande');
    ok(erreurs.length===0, 'aucune erreur JavaScript ('+erreurs.join(' | ')+')');
    await ctx.close();
  }

  console.log('\nConseils de jeu');
  {
    const DB = nouvelleBase(); const {ctx, page, erreurs} = await contexte(DB);
    await page.goto(URL0+'blackjack.html'); await pause(1000);
    let vu = false;
    for(let i=0;i<6 && !vu;i++){
      if(await page.evaluate(()=>BJ.phase==='fini')) await page.click('#b-rejouer');
      await page.click('#b-distribuer'); await pause(400);
      if(await page.evaluate(()=>BJ.phase==='joueur')){
        vu = await page.evaluate(()=>!document.querySelector('#bj-conseil').hidden && document.querySelectorAll('#bj-actions .reco').length===1);
        await page.click('#b-rester');
      }
      await page.waitForFunction(()=>BJ.phase==='fini', null, {timeout:8000});
    }
    ok(vu, 'blackjack : conseil affiché et un seul bouton recommandé');
    await page.goto(URL0+'poker.html'); await pause(1000);
    await page.click('#pk-nouvelle');
    let pk = false;
    for(let i=0;i<30 && !pk;i++){ await pause(350);
      pk = await page.evaluate(()=>!document.querySelector('#pk-conseil').hidden && /Tes chances : \d+ %/.test(document.querySelector('#pk-conseil').textContent));
      if(await page.evaluate(()=>PK.fini)) await page.click('#pk-nouvelle'); }
    ok(pk, 'poker : chances estimées affichées à ton tour');
    ok(erreurs.length===0, 'aucune erreur JavaScript ('+erreurs.join(' | ')+')');
    await ctx.close();
  }

  console.log('\nPetits et grands écrans');
  for(const largeur of [320, 430]){
    const DB = nouvelleBase(); const {ctx, page, erreurs} = await contexte(DB);
    await page.setViewportSize({width:largeur, height:largeur===320?568:932});
    const fautifs = [];
    for(const p of ['index','app','roulette','blackjack','poker','profil','defi','salon','login','signup']){
      await page.goto(URL0+p+'.html'); await pause(900);
      const d = await page.evaluate(()=>{
        const w = innerWidth, trop = [];
        document.querySelectorAll('body *').forEach(e=>{ const r=e.getBoundingClientRect();
          if(r.width && getComputedStyle(e).visibility!=='hidden' && (r.right>w+1 || r.left<-1)
             && !e.closest('.ticker,.mgrid.sub,canvas,.anonbulle,.gate,.toast,.bulle-succes')) trop.push(e.tagName+'.'+e.className); });
        return trop.slice(0,3);
      });
      if(d.length) fautifs.push(p+' : '+d.join(', '));
    }
    ok(!fautifs.length, largeur+' px : rien ne dépasse de l’écran'+(fautifs.length?' ('+fautifs.join(' | ')+')':''));
    // en partie : la carte de décision et les boutons de jeu restent dans l'écran
    await page.goto(URL0+'app.html'); await pause(800); await page.click('#su-go'); await pause(1500);
    const carte = await page.evaluate(()=>{ const r=document.querySelector('#card').getBoundingClientRect(); return r.bottom<=innerHeight+1 && r.top>0; });
    ok(carte, largeur+' px : la carte de décision du trading est entièrement visible');
    ok(erreurs.length===0, 'aucune erreur JavaScript');
    await ctx.close();
  }
}
