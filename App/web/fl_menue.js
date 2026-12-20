/* Flurakio-Menü (ME, 13.12.2026) · © 2026 Flurakio, MIT-Lizenz
   Vorlage liegt in 02_Programme/_gemeinsam/menue/, jedes Programm hat eine eigene Kopie (Programme bleiben unabhängig).
   Aufbau wie in der Medikamentenverwaltung: Computer und Tablet Seitenleiste mit Gruppen und Zählern, einklappbar;
   Handy und flaches Querformat (Höhe unter 500 px) Leiste unten mit „Mehr“. Nur Oberfläche, keine Daten.

   FlMenue.start({
     programm:'Checkvisite',          Name unter „Flurakio“
     logo:'<svg…>',                   Logo für das weiße Feld oben
     schluessel:'cv_sbzu',            localStorage für eingeklappt/aufgeklappt (nur ab 1100 px gemerkt)
     ik:function(name,groesse){},     liefert ein SVG-Symbol
     neu:{text:'…',ik:'plus'} | null, großer Knopf oben und Plus in der Handy-Leiste (Schlüssel 'neu')
     gruppen:function(){return [['Täglich',[['start','Start','haus'],…]],…];},
     fuss:function(){return [['anl','Anleitung','buch']];},
     unten:function(){return [['start','Start','haus'],['x','…','…'],['y','…','…']];},  mit „neu“ drei Punkte (Plus kommt in die Mitte), sonst vier; „Mehr“ kommt immer dazu
     zahlen:function(){return {start:[3,'r']};},   r = rot, o = orange
     waehle:function(schluessel){}
   }) → {bau(), aktiv(schluessel), zu()}
   Abmelden (14.12.2026): Läuft das Programm über die Flurakio-Plattform, setzt sie unten eine Leiste mit
   data-fl-abmelden="…". Dann steht „Abmelden“ unten im Menü (und in „Mehr“). Ohne Plattform (Mac-App, lokal) nicht. */
(function(){
'use strict';
function esc(x){return String(x==null?'':x).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
var MEHR='<svg viewBox="0 0 24 24" width="23" height="23" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>';
var ABM=function(sz){return '<svg viewBox="0 0 24 24" width="'+sz+'" height="'+sz+'" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4"/><path d="M10 16l-4-4 4-4M6 12h10"/></svg>';};
function abmUrl(){var e=document.querySelector('[data-fl-abmelden]');return e?e.getAttribute('data-fl-abmelden')||'':'';}
var PLUS=function(sz){return '<svg viewBox="0 0 24 24" width="'+sz+'" height="'+sz+'" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';};

function start(cfg){
  var AKT=null,body=document.body;
  function ik(n,sz){return n==='plus'?PLUS(sz):n==='__abmelden'?ABM(sz):cfg.ik(n,sz);}
  function bdg(b){return b&&b[0]>0?'<span class="sb-bdg '+(b[1]||'r')+'">'+b[0]+'</span>':'';}
  function pkt(p,z){return '<button type="button" class="sb-pkt'+(p[0]===AKT?' on':'')+'" data-m="'+esc(p[0])+'" title="'+esc(p[1])+'"'+(p[0]===AKT?' aria-current="page"':'')+'>'+ik(p[2],21)+'<span class="t">'+esc(p[1])+'</span>'+bdg(z[p[0]])+'</button>';}
  function ueberlagert(){return innerWidth>760&&innerWidth<1100&&innerHeight>500&&!body.classList.contains('sb-zu');}
  function ueberZu(){if(ueberlagert())body.classList.add('sb-bewegt','sb-zu');}
  function auf(){document.getElementById('fl-mehr').classList.add('auf');}
  function zu(){var m=document.getElementById('fl-mehr');if(m)m.classList.remove('auf');}
  function klapp(){body.classList.add('sb-bewegt');var c=!body.classList.contains('sb-zu');body.classList.toggle('sb-zu',c);
    if(innerWidth>=1100)try{localStorage.setItem(cfg.schluessel,c?'1':'0');}catch(e){}}

  function bau(){
    var z={};try{z=cfg.zahlen()||{};}catch(e){}
    var gr=cfg.gruppen().map(function(g){return '<div class="sb-gr">'+esc(g[0])+'</div>'+g[1].map(function(p){return pkt(p,z);}).join('');}).join('');
    var fu=cfg.fuss().map(function(p){return pkt(p,z);}).join('');
    var ab=abmUrl()?pkt(['__abmelden','Abmelden','__abmelden'],z):'';
    document.getElementById('fl-sb-liste').innerHTML=gr;
    document.getElementById('fl-sb-fuss').innerHTML=fu+ab;
    var nb=document.getElementById('fl-sb-neu');
    if(cfg.neu){nb.hidden=false;nb.innerHTML=ik(cfg.neu.ik||'plus',20)+'<span class="t">'+esc(cfg.neu.text)+'</span>';nb.title=cfg.neu.text;}else nb.hidden=true;
    var u=cfg.unten().slice(0,cfg.neu?3:4),h=u.map(function(p){
      return '<button type="button" data-m="'+esc(p[0])+'"'+(p[0]===AKT?' class="on" aria-current="page"':'')+'>'+ik(p[2],23)+'<span>'+esc(p[1])+'</span>'+bdg(z[p[0]])+'</button>';});
    if(cfg.neu)h.splice(2,0,'<button type="button" class="plus" data-m="neu" aria-label="'+esc(cfg.neu.text)+'">'+ik('plus',26)+'</button>');
    h.push('<button type="button" data-mehr="1">'+MEHR+'<span>Mehr</span></button>');
    document.getElementById('fl-unten').innerHTML=h.join('');
    document.getElementById('fl-mehr-blatt').innerHTML='<div class="mehr-griff"></div>'+gr+'<div class="sb-gr">Hilfe</div>'+fu+(ab?'<div class="sb-gr">Konto</div>'+ab:'');
  }

  var a=document.createElement('aside');a.className='sb';a.id='fl-nav';a.setAttribute('aria-label','Menü');
  a.innerHTML='<div class="sb-kopf"><span class="sb-logo" aria-hidden="true">'+(cfg.logo||'')+'</span><span class="sb-marke"><b>Flurakio</b><small>'+esc(cfg.programm)+'</small></span>'
   +'<button type="button" class="sb-klapp" id="fl-sb-klapp" aria-label="Menü ein- oder ausklappen" title="Menü ein- oder ausklappen">‹</button></div>'
   +'<button type="button" class="sb-neu" id="fl-sb-neu" data-m="neu" hidden></button>'
   +'<div class="sb-liste" id="fl-sb-liste"></div><div class="sb-fuss" id="fl-sb-fuss"></div>';
  var n=document.createElement('nav');n.className='mnavu';n.id='fl-unten';n.setAttribute('aria-label','Menü');
  var m=document.createElement('div');m.className='mehr';m.id='fl-mehr';m.innerHTML='<div class="mehr-blatt" id="fl-mehr-blatt" role="dialog" aria-label="Weitere Menüpunkte"></div>';
  body.insertBefore(m,body.firstChild);body.insertBefore(n,m);body.insertBefore(a,n);
  document.getElementById('fl-sb-klapp').onclick=klapp;
  m.addEventListener('click',function(e){if(e.target===m)zu();});
  document.addEventListener('keydown',function(e){if(e.key==='Escape')zu();});
  document.addEventListener('pointerdown',function(e){if(ueberlagert()&&!(e.target.closest&&e.target.closest('.sb')))ueberZu();},true);
  body.addEventListener('click',function(e){
    var b=e.target.closest&&e.target.closest('[data-m],[data-mehr]');if(!b||!b.closest('#fl-nav,#fl-unten,#fl-mehr'))return;
    if(b.dataset.mehr){auf();return;}
    if(b.dataset.m==='__abmelden'){zu();if(window.confirm('Wirklich abmelden? Danach musst du dich neu anmelden.'))location.href=abmUrl();return;}
    zu();ueberZu();cfg.waehle(b.dataset.m);});
  var c=null;try{c=localStorage.getItem(cfg.schluessel);}catch(e){}
  if(c===null||innerWidth<1100)c=innerWidth<1100?'1':'0';   /* Tablet startet immer eingeklappt */
  body.classList.add('mit-sb');body.classList.toggle('sb-zu',c==='1');
  /* Beschriftung neben der eingeklappten Leiste als eigenes Feld ganz vorne */
  var tip=null;function weg(){if(tip){tip.remove();tip=null;}}
  document.addEventListener('mouseover',function(e){var b=e.target.closest&&e.target.closest('body.sb-zu #fl-nav .sb-pkt, body.sb-zu #fl-nav .sb-neu');if(!b){weg();return;}
    var t=b.getAttribute('title')||b.dataset.tipp||'';if(b.getAttribute('title')){b.dataset.tipp=t;b.removeAttribute('title');}if(!t){weg();return;}
    var r=b.getBoundingClientRect();if(!tip){tip=document.createElement('div');tip.className='fl-tip';body.appendChild(tip);}
    tip.textContent=t;tip.style.left=(r.right+12)+'px';tip.style.top=(r.top+r.height/2)+'px';});
  document.addEventListener('click',weg,true);addEventListener('scroll',weg,true);
  bau();
  /* Die Leiste der Plattform steht im HTML hinter diesem Skript: nach dem Laden noch einmal bauen. */
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bau);
  return {bau:bau,aktiv:function(k){AKT=k;bau();},zu:zu};
}
window.FlMenue={start:start};
})();
