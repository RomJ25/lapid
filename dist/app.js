'use strict';
const $=id=>document.getElementById(id),$$=(q,el=document)=>Array.from(el.querySelectorAll(q));
const s=state;
const icon=(name,cls='')=>`<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SYMBOLS[name]||''}</svg>`;
const esc=str=>String(str??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
$$('[data-icon]').forEach(el=>el.outerHTML=icon(el.dataset.icon));
const on=(id,fn)=>$(id).addEventListener('click',fn);
const setShow=(id,visible)=>$(id).hidden=!visible;
const tone=i=>s.latest[i]?heatColor(s.values[i]):'#a5bacb';
const pct=i=>s.latest[i]?measure(s.values[i]):'—';
const a11y=(id,t)=>{$(id).title=t;$(id).setAttribute('aria-label',t)};
let toastHandle;
function message(t){$('toast').textContent=t;setShow('toast',true);clearTimeout(toastHandle);toastHandle=setTimeout(()=>setShow('toast',false),3200)}

const reduceMotion=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const body=document.body;
const mobile=()=>window.matchMedia('(max-width: 820px)').matches;
const shortNumber=n=>String(n).padStart(2,'0');
const countText=n=>n===0?'אין התרעות':n===1?'התרעה אחת':n===2?'שתי התרעות':n+' התרעות';
const focused=()=>s.focus!=null?s.events.find(x=>x.id===s.focus):null;
let flying=false,generation=0;
function pop(id){
  for(const [trigger,panel] of [['time','timePanel'],['more','menu']]){
    const open=trigger===id&&$(panel).hidden;
    setShow(panel,open);$(trigger).setAttribute('aria-expanded',String(open))
  }
}
on('time',()=>pop('time'));on('more',()=>pop('more'));
document.addEventListener('pointerdown',ev=>{if(!ev.target.closest('.pop,#time,#more'))pop()});
$$('[data-dismiss]').forEach(b=>b.onclick=()=>pop());
const map=new Relief($('terrain')),stage=$('stage');
$('spectrum').style.background=`linear-gradient(to right,${HEAT_RAMP.map(([v,...rgb])=>'rgb('+rgb.join(',')+') '+v+'%').join(',')})`;
$('labels').innerHTML=NAMES.map((n,i)=>`<button class="place" data-area="${i}"><span>${n}</span><b></b></button>`).join('');
$('markers').innerHTML=NAMES.map(()=>'<span class="loc"></span>').join('');
const placeEls=$$('.place'),dotEls=$$('.loc');
let hovered=-1,hoverCell=-1,renderPending=null,endDrag,lastDraw='',dragging=null,wasColored=true;
function layoutLabel(i,x,y,pw,ph,w,h,taken,side){
  const small=w<560;
  let [rx,ry]=(small?
    [[-.19,-.10],[.192,.112],[-.185,-.115],[.226,.12],[-.11,-.204]]:
    [[-.175,-.116],[.148,.198],[-.17,-.154],[.216,.183],[-.065,-.255]])[i];
  const inset=small?5:16;
  const wantedX=x+w*rx-(side<0?pw:0),wantedY=y+h*ry-ph*.5;
  let best=null,score=Infinity;
  // Test projected land, existing names, nearby pins, and the toolbar; don't
  // assume the same label anchors work in portrait and in a wide view.
  const assess=(a,b)=>{
    const left=clamp(a,inset,w-inset-pw),top=clamp(b,9,h-ph-10);
    let loss=Math.hypot(left-wantedX,top-wantedY);
    if(loss>=score)return;
    if(left<(small?57:w<740?65:187)&&top<70)loss+=2000;
    if(left<(small?178:211)&&top+ph>h-(small?62:90))loss+=2e3;
    if(left+pw>w-(small?157:280)&&top+ph>h-(small?67:94))loss+=2e3;
    for(let box of taken)if(left<box.x+box.w+4&&box.x<left+pw+4&&top+ph+5>box.y&&box.y+box.h+5>top)loss+=6000;
    for(let [a,b] of map.projected)if(a>left-7&&a<left+pw+7&&b>top-6&&b<top+ph+6)loss+=2500;
    if(loss>=score)return;
    for(let q of [.09,.48,.91])for(let r of [.10,.56,.94]){
      if(map.hitTest(left+pw*q,top+ph*r)>=0)loss+=small?45:77
    }
    if(loss<score){score=loss;best={x:left,y:top,w:pw,h:ph}}
  };
  assess(wantedX,wantedY);
  if(score>4)for(let d of [.06,.14,.23,.34,.5]){
    for(let m of [-1,0,1])for(let n of [-1,0,1]){
      if(m||n)assess(wantedX+w*m*d,wantedY+h*n*d)
    }
  }
  if(score>1500&&map.zoom>1.14)return null;
  return best
}

function drawMap(fast=false,force=false){
  if(!map.ready||flying)return;
  let w=stage.clientWidth,h=stage.clientHeight;
  const area=s.mode==='geo'?viewRegion():-1,facetKey=attachFacets(area);
  const signature=JSON.stringify([w,h,area,facetKey,s.cat,s.focus,s.values,s.latest.map(e=>e?e.deviation:null),s.data.routineBand,s.area,map.options,map.pitch,map.rotation,map.zoom,...map.shift,fast])
  if(lastDraw===signature&&!force)return;
  const changeLayer=map.selected!==area||map.options.colors!==wasColored||s.values.some((v,i)=>v!==map.values[i]);
  const fade=lastDraw&&!fast&&!force&&changeLayer&&!reduceMotion()&&!body.classList.contains('entering')&&map.cam?.w===w&&map.cam?.h===h;
  if(fade){
    const prev=$('plain');
    prev.width=map.canvas.width;prev.height=map.canvas.height;
    prev.getContext('2d').drawImage(map.canvas,0,0);
    if(prev.animate){
      prev.getAnimations().forEach(a=>a.cancel());
      prev.animate([{opacity:.86},{opacity:0}],{duration:285,easing:'cubic-bezier(.24,.58,.35,1)'})
    }
  }
  wasColored=map.options.colors;
  lastDraw=signature;
  map.selected=area;map.values=s.values;map.empty=s.latest.map(x=>!x);
  map.render(w,h,fast);
  if(!map.cam)return;
  map.background($('back'),fast);
  const cam=map.cam,small=w<570;stage.classList.toggle('closeup',map.zoom>1.07);
  $('regionLayer').style.display=map.options.labels?'':'none';
  const rot=cam.rot*180/Math.PI;
  $('north').style.transform=`rotate(${rot}deg)`;
  let coords=map.projected;
  let connectors='';
  let current=[];
  placeEls.forEach((el,i)=>{
    const [x,y]=coords[i],col=tone(i),v=s.values[i];
    const show=x>1&&x<w-1&&y>1&&y<h-1&&!(area>=0&&(map.zoom>1.12||s.area>=0)),side=i%2===0?-1:1;
    el.hidden=dotEls[i].hidden=!show;
    if(!show)return;
    let dot=dotEls[i];dot.className='loc'+(v>=80&&v>s.data.routineBand?' hot':'');
    dot.style.cssText=`left:${x}px;top:${y}px;--tone:${col}`;
    el.lastElementChild.textContent=pct(i);
    el.setAttribute('aria-pressed',s.area===i);
    el.setAttribute('aria-label',NAMES[i]+' · '+(s.latest[i]?pct(i)+' '+explanation(s.latest[i].deviation):'אין נתונים')+' · הצגת התרעות');
    el.dataset.side=side<0?'left':'right';
    el.classList.toggle('active',s.area===i);el.classList.toggle('muted',s.area>=0&&i!==s.area);
    const pw=el.offsetWidth||98,ph=el.offsetHeight||56;
    const anchor=layoutLabel(i,x,y,pw,ph,w,h,current,side);
    if(!anchor){el.hidden=true;return}
    const {x:left,y:top}=anchor;current.push(anchor);
    el.style.cssText=`left:${left}px;top:${top}px;--tone:${col}`;
    const endX=side<0?left+pw+1:left-1,endY=top+ph*.5;
    let elbow=endX-side*Math.max(6,Math.min(Math.abs(endX-x)*.33,small?24:44));
    if((x-elbow)*side>0)elbow=x;
    connectors+=`<polyline points="${x},${y} ${elbow},${endY} ${endX},${endY}" stroke="#f2fafb" opacity=".69" fill="none" stroke-width="1.0" stroke-linejoin="round"/><circle cx="${endX}" cy="${endY}" r="1.9" fill="${col}" />`;
  });
  $('stems').innerHTML=connectors;
  showFacets(area,w,h,fast);
  const angle=Math.atan2(coords[0][1]-coords[4][1],coords[0][0]-coords[4][0]);
  $('sea').style.cssText=`left:${w*.167}px;top:${h*.135}px;transform:translate(-50%,-50%) rotate(${angle}rad)`;
  setShow('sea',w>838&&h>548&&map.zoom<1.2&&map.options.labels&&Math.abs(map.rotation)<.16);
  $('regionLayer').style.display=map.options.labels?'':'none';
  setShow('legend',map.options.colors);
  $('maxLabel').textContent=s.values.some(v=>v>100)?'100%+':'100%';
  $('plus').disabled=map.zoom>=4.25;$('minus').disabled=map.zoom<=.75;
  paintHighlight(hovered>=0?hovered:(focused()?.area??-1));
}
function scheduleMap(){
  if(!renderPending)renderPending=requestAnimationFrame(()=>{renderPending=null;drawMap(true)});
  clearTimeout(endDrag);endDrag=setTimeout(()=>{drawMap()},120);
}
function paintHighlight(i){
  let c=$('highlight');
  if(c.width!==map.canvas.width||c.height!==map.canvas.height){c.width=map.canvas.width;c.height=map.canvas.height}else c.getContext('2d').clearRect(0,0,map.cam?.w||c.width,map.cam?.h||c.height);
  if(!map.ready||!map.regions||i<0)return;
  let ctx=c.getContext('2d');let r=c.width/map.cam.w;ctx.setTransform(r,0,0,r,0,0);
  ctx.fillStyle='#ffffff16';ctx.fill(map.regions[i]);ctx.lineWidth=1.45;
  ctx.strokeStyle='#fff';ctx.shadowBlur=3*r;ctx.shadowColor=tone(i);ctx.stroke(map.regions[i])
}
function hideHover(){
  if(hovered!==-1){hovered=-1;hoverCell=-1;paintHighlight(focused()?.area??-1)}
  setShow('hover',false)
}

function infoAt(i,x,y,cell=-1){
  if(i<0||!map.ready||s.mode!=='geo'||flying){hideHover();return}
  const box=$('hover');
  if(hovered!==i||hoverCell!==cell){
    hovered=i;hoverCell=cell;paintHighlight(i);
    const part=cell>=0?s.cells[i][cell]:null,e=part?part.peak:s.latest[i],v=e?abs(e):0,count=part?part.count:s.byRegion[i].length;
    box.style.setProperty('--tone',tone(i));
    box.innerHTML=`<div class="row"><h3>${part?cellLabel(cell)+' · הדגמה':NAMES[i]}</h3><span>${e?level(v):''}</span></div>
      ${e?`<div class="measure"><bdi>${measure(e.deviation)}</bdi> ${explanation(e.deviation)}</div>
      <div class="meter"><div style="width:${Math.min(100,v)}%"></div></div><div class="row"><span>${esc(e.category)}</span><time>${clock(e.ts)}</time></div>
      <div class="hoverFoot">${countText(count)} · ${dur(s.minutes)} אחורה</div>`:'<div class="hoverFoot">אין נתונים בפרק הזמן שנבחר</div>'}`;
  }
  box.hidden=false;
  const w=stage.clientWidth,h=stage.clientHeight,bw=box.offsetWidth,bh=box.offsetHeight;
  box.style.left=clamp(x>w-bw-34?x-bw-22:x+22,8,w-bw-8)+'px';
  box.style.top=clamp(y-bh*.57,8,h-bh-8)+'px'
}
function point(ev){let b=stage.getBoundingClientRect();return [ev.clientX-b.left,ev.clientY-b.top]}
function pickRegion(i){
  if(flying)return;
  changeDistrict(s.area===i?-1:i)
}
placeEls.forEach((b,i)=>{
  b.onclick=()=>pickRegion(i);
  b.onpointermove=ev=>{if(ev.pointerType==='mouse')infoAt(i,...point(ev))};
  b.onpointerleave=hideHover;
  b.onfocus=()=>{if(b.matches(':focus-visible')&&map.projected)infoAt(i,...map.projected[i])};b.onblur=hideHover;
});
const landCanvas=$('terrain'),hands=new Map();
let pinch=null;
const fingers=()=>{
  const [l,r]=hands.values();
  return {span:Math.max(8,Math.hypot(l[0]-r[0],l[1]-r[1])),x:(l[0]+r[0])/2,y:(l[1]+r[1])/2}
};
function moveZoom(next,from,to,zoom=map.zoom,shift=map.shift){
  const w=stage.clientWidth,h=stage.clientHeight;
  interruptFrame();map.zoom=clamp(next,.75,4.25);
  map.shift=map.zoom<=1?[0,0]:[w*.5,h*.48].map((v,i)=>{
    const u=to[i]-v-(from[i]-v-shift[i])*map.zoom/zoom;
    const max=(i?w*.04+h*.45:w*.46)*map.zoom;
    return clamp(u,-max,max)
  })
}
landCanvas.onpointerdown=e=>{
  if(flying||!map.ready||e.button!==0)return;
  interruptFrame();let [x,y]=point(e);landCanvas.setPointerCapture(e.pointerId);
  hands.set(e.pointerId,[x,y]);
  if(hands.size>=2){
    hideHover();dragging=null;
    pinch={...fingers(),zoom:map.zoom,shift:map.shift};return
  }
  dragging={x,y,start:map.rotation,tilt:map.pitch,shift:map.shift,moved:false,pan:map.zoom>1.02||e.shiftKey}
};
landCanvas.onpointermove=e=>{
  if(flying||!map.ready)return;
  let [x,y]=point(e);
  if(hands.has(e.pointerId))hands.set(e.pointerId,[x,y]);
  if(hands.size>=2&&pinch){
    const q=fingers();
    moveZoom(pinch.zoom*q.span/pinch.span,[pinch.x,pinch.y],[q.x,q.y],pinch.zoom,pinch.shift);scheduleMap();return
  }
  if(dragging&&e.isPrimary){
    let dx=x-dragging.x,dy=y-dragging.y;
    if(!dragging.moved&&Math.hypot(dx,dy)<5)return;
    dragging.moved=true;hideHover();landCanvas.classList.add('dragging');
    if(dragging.pan){
      let [w,h]=[stage.clientWidth,stage.clientHeight];
      map.shift=[clamp(dragging.shift[0]+dx,-w*.42*map.zoom,w*.42*map.zoom),clamp(dragging.shift[1]+dy,-h*.42*map.zoom,h*.42*map.zoom)]
    }else{
      map.rotation=clamp(dragging.start+dx/stage.clientWidth*1.32,-.57,.52);
      map.pitch=clamp(dragging.tilt-dy/stage.clientHeight*.97,.45,stage.clientWidth<560?.865:1.03)
    }
    scheduleMap();return
  }
  let i=map.hitTest(x,y);landCanvas.style.cursor=i>=0?'pointer':'grab';
  if(e.pointerType==='mouse'&&!gliding)infoAt(i,x,y,map.cellAt(x,y))
};
landCanvas.onpointerleave=hideHover;
landCanvas.onpointerup=e=>{
  hands.delete(e.pointerId);
  let d=dragging;
  if(!hands.size)landCanvas.classList.remove('dragging');
  if(pinch){if(hands.size<2){pinch=null;drawMap()}return}
  if(!d||!e.isPrimary)return;
  dragging=null;
  if(!d.moved){
    const xy=point(e),i=map.hitTest(...xy),cell=map.cellAt(...xy);
    if(cell>=0&&i===viewRegion()&&s.area===i)changeCell(cell===s.cell?-1:cell);
    else if(i>=0)pickRegion(i);
    else if(viewRegion()>=0)changeDistrict(-1)
  }
  else drawMap()
};
landCanvas.onpointercancel=()=>{hands.clear();pinch=null;dragging=null;landCanvas.classList.remove('dragging');drawMap()};
function zoomBy(n,anchor=[stage.clientWidth*.5,stage.clientHeight*.48],fast=false){
  hideHover();moveZoom(map.zoom*n,anchor,anchor);fast?scheduleMap():drawMap()
}
on('plus',()=>zoomBy(1.24));on('minus',()=>zoomBy(1/1.24));
landCanvas.addEventListener('wheel',ev=>{
  if(flying||mobile()||ev.ctrlKey)return;
  ev.preventDefault();
  zoomBy(Math.exp(-clamp(ev.deltaY*(ev.deltaMode===1?14:1),-145,145)*.0019),point(ev),true)
},{passive:false});
function photoMode(on){
  map.options.colors=!on;stage.classList.toggle('photo',on);
  $('photograph').setAttribute('aria-pressed',on);
  a11y('photograph',on?'חזרה למפת החריגות':'הצגת תצלום הלוויין ההיסטורי');
  $('terrain').setAttribute('aria-label',on?'תצלום לוויין היסטורי של הרצועה':'החריגה המרבית מהשגרה בכל מחוז');
  setShow('photoTag',on);
  if(map.ready&&!flying)drawMap()
}
on('photograph',()=>{hideHover();photoMode(map.options.colors)});

function resetCamera(){interruptFrame();map.zoom=1;map.rotation=0;map.pitch=.717;map.shift=[0,0]}
on('compass',()=>{resetCamera();if(viewRegion()>=0)changeDistrict(-1);else drawMap()});
function expand(yes){
  body.classList.toggle('expanded',yes);
  $('expand').innerHTML=icon(yes?'Minimize':'Expand')+(yes?'חזרה למפה ולהתרעות':'הגדלת המפה');
  pop();drawMap(false,true)
}
on('expand',()=>expand(!body.classList.contains('expanded')));
function fold(yes){
  $('feed').classList.toggle('folded',yes);
  $('fold').setAttribute('aria-expanded',!yes);
  a11y('fold',yes?'הצגת ההתרעות':'צמצום רשימת ההתרעות')
}
on('fold',()=>{fold(!$('feed').classList.contains('folded'));showOverview()});
function revealFeed(){
  if(body.classList.contains('expanded'))expand(false);
  fold(false)
}
function launch(){
  if(!map.ready)return;
  const token=++generation;
  pop();hideHover();resetCamera();flying=true;
  const w=stage.clientWidth,h=stage.clientHeight;
  body.classList.add('entering');body.classList.remove('moving','arrived');
  $('plain').getAnimations?.().forEach(a=>a.cancel());$('plain').classList.remove('appear');
  if(reduceMotion()||s.mode!=='geo'){photoMode(false);finishLaunch();return}
  photoMode(false);map.options.colors=false;map.flying=true;map.selected=s.area;
  let started;
  function frame(t){
    if(token!==generation)return;
    if(!started)started=t;
    const a=clamp((t-started)/1190,0,1),rest=1-a*a*(3-2*a);
    // Reproject the textured height field for every rendered camera position.
    map.pitch=.717-.217*rest;map.rotation=-.235*rest;map.zoom=1+1.08*rest;
    map.shift=[-.045*w*rest,.10*h*rest];
    map.render(w,h,true);map.background($('back'),true);
    if(!body.classList.contains('moving')){
      setShow('loading',false);body.classList.add('moving')
    }
    if(a<1){requestAnimationFrame(frame);return}
    const plain=$('plain');
    plain.width=map.canvas.width;plain.height=map.canvas.height;
    plain.getContext('2d').drawImage(map.canvas,0,0);
    plain.classList.add('appear');
    requestAnimationFrame(()=>{
      if(token!==generation)return;
      map.options.colors=true;map.flying=false;flying=false;resetCamera();
      drawMap(false,true);
      body.classList.remove('entering','moving');body.classList.add('arrived');
      setTimeout(()=>{if(token===generation)body.classList.remove('arrived')},1250);
      requestAnimationFrame(()=>{if(token===generation)$('plain').classList.remove('appear')})
    })
  }
  requestAnimationFrame(frame)
}
function finishLaunch(){
  ++generation;map.options.colors=true;map.flying=false;flying=false;resetCamera();
  body.classList.remove('entering','moving','arrived');
  setShow('loading',false);$('plain').classList.remove('appear');drawMap(false,true)
}
on('replay',()=>{
  if(s.mode!=='geo')setMode('geo');
  s.area=s.cell=s.cat=-1;clearInspection();s.atlas=null;updateScope();fold(false);render();launch()
});

/* The sole time control is a backward duration from the data's end. */
const dial=$('dial');
$('gradations').innerHTML=Array.from({length:72},(_,i)=>`<path d="M106 26v${i%3===0?7:3}" stroke="${i%3===0?'#8cbbcb':'#335465'}" stroke-width="${i%3===0?1.4:.9}" transform="rotate(${i*5} 106 106)"/>`).join('');
function showDuration(){
  let m=s.minutes;
  $('duration').textContent=shortNumber(Math.floor(m/60))+':'+shortNumber(m%60);
  $('sweep').setAttribute('stroke-dasharray',m+' 1440');
  $('knob').setAttribute('transform','rotate('+m/4+' 106 106)');
  $('howLong').textContent=m%60&&m>60?$('duration').textContent+' אחורה':dur(m)+' אחורה';
  $('time').setAttribute('aria-label','בחירת זמן · '+dur(m)+' אחורה');
  dial.setAttribute('aria-valuenow',m);dial.setAttribute('aria-valuetext',dur(m));
  $('rangeNote').textContent=countText(getVisible().length)+' · '+dur(m)+' אחורה';
  $('lessTime').disabled=m<=1;$('moreTime').disabled=m>=1440;
  $$('[data-duration]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.duration===m))
}
let pendingTime=0;
function setDuration(mins,sliding=false){
  const n=clamp(Math.round(mins),1,1440);
  if(n===s.minutes&&!sliding)return;
  if(flying)finishLaunch();
  hideHover();s.minutes=n;updateWindow();showDuration();
  clearTimeout(pendingTime);
  if(sliding){
    if(s.mode==='geo')scheduleMap();
    pendingTime=setTimeout(()=>render(),65)
  }else render()
}
let turning=false;
function adjustDial(ev){
  const b=dial.getBoundingClientRect(),x=ev.clientX-b.left-b.width/2,y=ev.clientY-b.top-b.height/2;
  if(Math.hypot(x,y)<b.width*.19)return;
  let a=(Math.atan2(x,-y)+2*Math.PI)%(Math.PI*2),n=Math.round(a/Math.PI*720/5)*5;
  if(!n&&s.minutes>720)n=1440;
  setDuration(n||1,true)
}
dial.onpointerdown=ev=>{if(ev.button!==0)return;turning=true;dial.setPointerCapture(ev.pointerId);adjustDial(ev)};
dial.onpointermove=ev=>{if(turning)adjustDial(ev)};
dial.onpointerup=dial.onpointercancel=()=>{turning=false;clearTimeout(pendingTime);render()};
dial.onkeydown=ev=>{
  const shifts={ArrowUp:1,ArrowRight:1,ArrowDown:-1,ArrowLeft:-1,Home:1-s.minutes,End:1440-s.minutes,PageUp:60,PageDown:-60};
  if(ev.key in shifts){ev.preventDefault();setDuration(s.minutes+shifts[ev.key])}
};
on('lessTime',()=>setDuration(s.minutes-1));on('moreTime',()=>setDuration(s.minutes+1));
$$('[data-duration]').forEach(b=>b.onclick=()=>{setDuration(+b.dataset.duration);pop();$('time').focus({preventScroll:true})});
function eventContent(e){
  return `<div class="detail" id="expandedEvent">
    <time datetime="${e.time}">${day(e.ts)} · ${age(e.ts)}</time>
    <div><h3><bdi>${measure(e.deviation)}</bdi> ${explanation(e.deviation)}</h3>
      <p>${esc(e.description||'המדד חרג מטווח השגרה באזור זה.')}</p>
    </div>
    ${e.action?`<div class="action"><h3>בדיקה מומלצת</h3><p>${esc(e.action)}</p></div>`:''}
    <button id="inspectData">${icon('Book')}תו״ל פריקה</button>
    <button id="related">${s.mode==='geo'?icon('ChartSpline')+'הצגה בגרף':icon('Map')+'הצגה במפה'}</button>
  </div>`
}
function showList(keep=false){
  const isMap=s.mode==='geo',list=getVisible(),opened=focused();
  const el=$('alerts'),offset=el.scrollTop;
  $('count').textContent=list.length.toLocaleString('he-IL');
  el.classList.toggle('long',list.length>75);
  showOverview();
  renderScope();mapSplit();
  if(!list.length){
    el.innerHTML=`<div class="empty">${icon('Bell')}<b>אין התרעות</b>אין חריגות בבחירה הנוכחית. אפשר לשנות את הסינון או להרחיב את טווח הזמן.</div>`;return
  }
  el.innerHTML=list.map((e,i)=>{
    const open=opened?.id===e.id,col=heatColor(abs(e)),g=s.graphs.get(e.graphId);
    return `<div class="entry${open?' open':''}" style="--tone:${col};--pos:${Math.min(5,i)}">
      <button class="alert" data-event="${e.id}" aria-expanded="${open}">
        <span class="alertIcon" style="--tone:${categoryTint(e.cat)}">${feedArt(e.cat)}</span>
        <span class="alertBody">
          <span class="alertName">${esc(e.region+(e.cell>=0?' · '+cellLabel(e.cell):!isMap&&g?' · '+g.label:''))}</span>
          <span class="alertLine">${esc(e.title)}</span>
        </span>
        <span class="alertInfo"><bdi>${sign(e.deviation)}</bdi>
          <time datetime="${e.time}" title="${day(e.ts)} · ${age(e.ts)}">${clock(e.ts)}</time>
        </span>
      </button>${open?eventContent(e):''}
    </div>`
  }).join('');
  el.scrollTop=keep?offset:0
}
function chooseEvent(id,viaChart=false){
  const e=s.events.find(e=>e.id===id);
  if(!e)return;
  if(!getVisible().includes(e))return;
  const keyboard=document.activeElement?.dataset?.event==id&&document.activeElement.matches(':focus-visible');
  const previous=viewRegion();
  s.focus=s.focus===id&&!viaChart?null:id;
  if(s.focus!=null){
    if(s.graphId!==(e.graphId||null)&&(!viaChart||s.graphId))s.chartView='time';
    s.graphId=e.graphId||null
  }else{s.graphId=activeSliceGraph();s.chartView='time'}
  revealFeed();showList(true);
  if(s.mode==='geo'){
    const area=viewRegion();drawMap();
    if(area!==previous)frameDistrict(area);
    paintHighlight(s.focus===null?-1:e.area);overviewLink?.(focused())
  }
  else drawPlot();
  const b=$('alerts').querySelector('[data-event="'+id+'"]');
  if(b&&keyboard)b.focus({preventScroll:true});
  if(b&&s.focus!==null){
    const scroll=$('alerts');
    scroll.scrollTo?.({top:Math.max(0,b.parentElement.offsetTop-scroll.offsetTop-4),behavior:reduceMotion()?'instant':'smooth'});
    if(mobile()&&!viaChart&&s.mode==='cats')$('stage').scrollIntoView({block:'start',behavior:reduceMotion()?'instant':'smooth'})
  }
  if(viaChart)eventReview(e)
}
function trackEntry(b){
  const e=b?s.events.find(v=>v.id==+b.dataset.event):null;
  if(s.mode==='geo'){paintHighlight(e?.area??focused()?.area??-1);overviewLink?.(e||focused())}
  else chartLink?.(e)
}
$('alerts').onpointerover=ev=>{if(ev.pointerType!=='touch')trackEntry(ev.target.closest('[data-event]'))};
$('alerts').onpointerleave=()=>trackEntry(null);
$('alerts').onfocusin=ev=>trackEntry(ev.target.closest('[data-event]'));
$('alerts').onfocusout=()=>trackEntry(null);
$('alerts').onclick=ev=>{
  const b=ev.target.closest('[data-event]');
  if(b){chooseEvent(+b.dataset.event);return}
  if(ev.target.closest('#inspectData')){if(focused())eventReview(focused());return}
  if(ev.target.closest('#related')){
    const e=focused();if(!e)return;
    if(s.mode==='geo')setMode('cats',e);else setMode('geo',e);
    if(mobile())$('stage').scrollIntoView({block:'nearest',behavior:reduceMotion()?'instant':'smooth'})
  }
};
function setMode(mode,event){
  if(flying)finishLaunch();
  interruptFrame();hideHover();pop();fold(false);
  if(body.classList.contains('expanded'))expand(false);
  const chosen=event||focused(),fromLauncher=s.launcher;
  s.mode=mode;
  if(chosen){
    s.focus=chosen.id;s.graphId=chosen.graphId||null;
    if(event){
      s.area=chosen.area;s.cat=chosen.cat;enterDivision(s.area)
    }
  }
  if(s.atlas)s.atlas.visible=false;
  s.launcher=mode==='cats'&&!chosen&&s.cat<0&&!s.graphId;
  body.classList.remove('arrived');
  if(mode==='geo'&&chosen&&map.options.colors===false)photoMode(false);
  updateScope();render(true);
  if(mode==='geo')frameDistrict(viewRegion(),fromLauncher)
}
on('geo',()=>setMode('geo'));on('cats',()=>setMode('cats'));
function setGroup(index){
  s.launcher=false;changeCategory(index)
}
function render(force=false){
  const geo=s.mode==='geo';
  hideHover();showDuration();
  body.classList.toggle('analysing',!geo);
  body.classList.toggle('choosing',!geo&&s.launcher);
  $('feed').hidden=!geo&&s.launcher;
  $('geo').setAttribute('aria-pressed',geo);$('cats').setAttribute('aria-pressed',!geo);
  $('dataStatus').textContent=s.kind==='import'?'נתונים מקובץ':'נתוני הדגמה';
  $('referenceDate').innerHTML=' · '+day(s.end)+' <bdi>'+clock(s.end)+'</bdi>';
  stage.setAttribute('aria-label',geo?'מפת רצועת עזה':'ניתוח לפי קטגוריה');
  for(const id of ['regionLayer','mapSurface','mapTools'])$(id).inert=!geo;
  setShow('analysis',!geo);setShow('places',geo);setShow('diagram',geo);
  if(!geo){setShow('scopeTag',false);$('facetLabels').replaceChildren()}
  if(!geo)overviewLink=null;else chartLink=null;
  setShow('expand',geo);setShow('save',geo);
  if(geo||!s.launcher){
    showList();
    if(geo){
      drawMap(false,force);
      if(autoFramed&&!gliding&&viewRegion()<0)frameDistrict(-1)
    }
  }
  else{renderScope();mapSplit();$('alerts').replaceChildren()}
  if(!geo){showStudy()}else if(s.focus!=null)overviewLink?.(focused());
  if(s.focus!=null){
    paintHighlight(geo?focused()?.area??-1:-1);
    const active=$('alerts').querySelector('.entry.open');
    if(active)$('alerts').scrollTop=active.offsetTop-$('alerts').offsetTop
  }else paintHighlight(-1)
}
const dialog=$('modal');
function openDialog(title,content){
  pop();hideHover();
  $('modalBody').innerHTML=`<div class="row modalTitle"><h2>${title}</h2><button class="circle" aria-label="סגירה" id="dismiss">${icon('X')}</button></div>${content}`;
  on('dismiss',()=>dialog.close());
  if(!dialog.open)dialog.showModal()
}
dialog.onclick=e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()}};
function about(){
  openDialog('על המפה',`<div class="copy">
    <p>${s.kind==='import'?'הנתונים נטענו מקובץ בדפדפן הזה.':'האירועים וההמלצות נועדו להדגמה בלבד.'} השעון סופר לאחור מסוף המדגם, ${day(s.end)} בשעה <bdi>${clock(s.end)}</bdi> לפי שעון ישראל.</p>
    <h3>מה משמעות הצבעים?</h3>
    <p>האחוז ליד כל מחוז מציין את גודל החריגה המרבית מהשגרה. ברשימת ההתרעות אפשר לראות אם זו עלייה או ירידה. הצבע מייצג את המחוז כולו ומגיע לרוויה ב־100%. מחוז אפור מציין שאין נתונים לגביו.</p>
    <h3>חלוקה פנימית</h3>
    <p>לחיצה על מחוז מקרבת את המפה ומציגה את ההתרעות שלו. בהדגמה בלבד מופיעים גם מקטעים דמיוניים ממוספרים. בקובצי מדידות הצביעה היא לפי מחוז.</p>
    <p>״תרשים שכונות״ מציג את השמות במדריך האזרחי או בקובץ שבחרתם. מספר האריחים וגודלם משתנים לפי הקובץ. זהו תרשים סכמטי ללא שיוך להתרעות.</p>
    <h3>איך בודקים אירוע?</h3>
    <p>בחירת מחוז וקטגוריה מסננת את ההתרעות בשתי התצוגות. בתצוגת הניתוח אפשר לבחור קטגוריה וללחוץ על נקודה בגרף. הגרף מציג גם מדידות בין האירועים. רק אירועים שסומנו בקובץ ושחורגים מטווח של <bdi>±${s.data.routineBand}%</bdi> נרשמים כהתרעות.</p>
    <p>גרירה מסובבת את המפה ומשנה את זווית המבט. אחרי התקרבות אפשר להזיז את המפה. לחיצה על המצפן מחזירה למבט המקורי. כפתור השכבות מציג את תצלום הלוויין ההיסטורי ללא הצביעה.</p>
    <h3>מקורות המפה</h3>
    <p class="credits">החלוקה לחמישה מחוזות מבוססת על גבולות מנהליים של משרד התכנון הפלסטיני דרך <a href="https://data.humdata.org/dataset/cod-ab-pse" target="_blank" rel="noreferrer">OCHA / HDX</a> ברישיון CC BY-IGO. נתוני הגובה מ־<a href="https://github.com/tilezen/joerd/blob/master/docs/data-sources.md" target="_blank" rel="noreferrer">Mapzen</a>. התבליט הודגש לצורך המחשה.</p>
    <p class="credits">תצלום הלוויין ההיסטורי עבר עיבוד צבע. <bdi><a href="https://cloudless.eox.at" target="_blank" rel="noreferrer">EOxCloudless</a> by <a href="https://eox.at" target="_blank" rel="noreferrer">EOX IT Services GmbH</a> (Contains modified Copernicus Sentinel data 2016 &amp; 2017)</bdi>, ברישיון <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>. <a href="licenses.txt" target="_blank">רישיונות גופנים וסמלים</a></p>
    </div>`)
}
on('about',about);on('dataset',about);
function download(obj,filename){
  const a=document.createElement('a');
  const url=URL.createObjectURL(obj instanceof Blob?obj:new Blob([JSON.stringify(obj,null,2)],{type:'application/json'}));
  a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2300)
}
function applyData(dataset,kind,layout=null){
  if(kind==='demo'){
    LapidModel.setDemo(layout,NAMES);dataset=makeDemo()
  }
  s.layout=layout;CivicBoard.reset();
  s.data=dataset;s.kind=kind;s.area=s.cat=-1;s.focus=null;
  let ok=true;
  try{
    if(kind==='demo')localStorage.setItem(STORE,JSON.stringify({demo:true,layout}));
    else localStorage.setItem(STORE,JSON.stringify({data:dataset}))
  }catch{ok=false}
  resetCamera();indexData();s.launcher=s.mode==='cats';updateWindow();render(true);dialog.close();
  message(ok?(kind==='demo'?(layout?'חלוקת ההדגמה עודכנה':'נתוני ההדגמה הוחזרו'):'הנתונים נטענו'):'הנתונים זמינים עד לסגירת העמוד')
}
function openFiles(file){
  if($('placeGuide').open)$('placeGuide').close();
  if($('neighborhoods').open)$('neighborhoods').close();
  openDialog('קובץ הנתונים',`<div class="copy">
    <p>המפה והגרפים מתעדכנים מאותו קובץ. אפשר לטעון קובץ <bdi>JSON</bdi> עם החריגות שחושבו מראש, תיאורי אירועים והמלצות לבדיקה. אפשר גם לגרור את הקובץ לכאן.</p>
    <p class="small">נתוני המדגם נשמרים בדפדפן הזה בלבד. תרשים שמות שנטען בנפרד זמין עד לרענון או להחלפת המדגם. השעון סופר לאחור מסוף המדגם, עד יממה.</p>
    <div class="exampleLinks">
      <h3>קבצים לדוגמה</h3>
      <a href="examples/guide.json" download="Halapid-guide.json">תרשים שכונות בעברית ${icon('FileDown')}</a>
      <a href="examples/layout.json" download="Halapid-layout.json">שינוי חלוקת ההדגמה ${icon('FileDown')}</a>
      <a href="examples/series.json" download="Halapid-series.json">נתוני מדידה לפי מחוז ${icon('FileDown')}</a>
    </div>
    <details class="schema"><summary>מבנה הקובץ</summary>
    <p>בשדה <bdi>end</bdi> מגדירים את שעת הסיום, ובשדה <bdi>categories</bdi> מזינים בין קטגוריה אחת ל־48 קטגוריות. בכל רשומה מציינים שעה עם אזור זמן בפורמט <bdi>ISO 8601</bdi>, קטגוריה וחריגה באחוזים.</p>
    <p>ברשימת <bdi>events</bdi> מציינים גם את המחוז לפי התבנית. אפשר להוסיף כותרת, תיאור והערה לבדיקת הנתונים. דגימות נוספות ב־<bdi>samples</bdi> מופיעות בגרף. טווח השגרה נקבע בשדה <bdi>routineBand</bdi>.</p>
    <p>ברשימת <bdi>graphs</bdi> אפשר להגדיר לכל סדרה שם, מחוז ומודל. בשדה <bdi>region</bdi> קובעים את המחוז לסדרה כולה. המקטעים הממוספרים מוצגים רק בהדגמה המובנית. השדה <bdi>graphId</bdi> מקשר מדידות והתרעות לגרף. במבנה <bdi>series-v1</bdi> אפשר לקבץ את המדידות לפי סדרה. השדה <bdi>partitions</bdi> מתאר רשימות שמיות לפי מחוז.</p>
    <p>בתרשים השמות אפשר לקבוע משקל יחסי לכל שם בשדה <bdi>weight</bdi>. קובץ חלוקת הדגמה מגדיר מספר מקטעים וסגנון קו, ומפעיל את המדגם המובנה בלבד.</p>
    </details>
    <div class="fileActions">
      <button id="import" class="primary">${icon('Upload')}טעינת קובץ</button>
      <button id="template" class="textLink">${icon('FileDown')}הורדת תבנית</button>
      <button id="export" class="textLink">${icon('Download')}שמירת הנתונים</button>
    </div>
    <input type="file" accept=".json,application/json" id="upload" hidden>
    <p id="error" role="alert" hidden></p>
    <div id="confirmBox" hidden></div>
    ${s.kind==='demo'&&!s.layout?'':`<button id="restore" class="textLink">${icon('RotateCcw')}חזרה לנתוני הדגמה</button>`}
  </div>`);
  const confirm=(data,kind)=>{
    setShow('error',false);
    $('confirmBox').innerHTML=`<p>אירועים <bdi>${data.events.length}</bdi> · מדידות <bdi>${data.samples.length}</bdi><br>${day(epoch(data.end))} בשעה <bdi>${clock(epoch(data.end))}</bdi></p><button class="primary" id="useFile">החלפת הנתונים הנוכחיים</button>`;
    setShow('confirmBox',true);on('useFile',()=>applyData(data,kind))
  };
  on('import',()=>$('upload').click());on('template',()=>download(makeDemo(),'Halapid-demo.json'));on('export',()=>download(exportStudy(),'Halapid-data.json'));
  const preset=layout=>{
    setShow('error',false);
    const counts=NAMES.map(name=>layout?.districts[name]?.count??20);
    $('confirmBox').innerHTML=`<p>חלוקת הדגמה · ${counts.reduce((a,b)=>a+b,0)} מקטעים</p>
      <p>${NAMES.map((name,i)=>name+' '+counts[i]).join(' · ')}</p>
      <p>הטעינה תחליף את המדגם הנוכחי בנתוני הדגמה.</p>
      <button class="primary" id="useFile">הפעלת ההדגמה</button>`;
    setShow('confirmBox',true);
    on('useFile',()=>applyData(null,'demo',layout))
  };
  if($('restore'))on('restore',()=>preset(null));
  const field=$('upload');
  async function readFile(f){
    if(!f)return;
    setShow('confirmBox',false);
    setShow('error',false);
    try{
      if(f.size>24e6)throw Error('אפשר לטעון קובץ עד 24 מגה־בייט.');
      const raw=JSON.parse((await f.text()).replace(/^\uFEFF/,''));
      if(field!==$('upload')||!dialog.open)return;
      if(raw?.format==='guide-v1'){
        const guide=CivicBoard.parse(raw);
        dialog.close();CivicBoard.open(guide)
      }else if(raw?.format==='demo-layout-v1')preset(LapidModel.parseDemo(raw,NAMES));
      else confirm(validate(raw),'import')
    }catch(e){if(field!==$('upload'))return;setShow('confirmBox',false);$('error').textContent=e instanceof SyntaxError?'הקובץ אינו בפורמט JSON תקין.':e.message;setShow('error',true)}
    field.value=''
  }
  field.onchange=ev=>readFile(ev.target.files[0]);
  if(file)readFile(file)
}
on('files',()=>openFiles());
function isFileDrop(ev){return ev.dataTransfer?.types?.includes('Files')}
document.addEventListener('dragover',ev=>{
  if(!isFileDrop(ev))return;
  ev.preventDefault();ev.dataTransfer.dropEffect='copy';
  body.classList.add('fileOver')
});
document.addEventListener('dragleave',ev=>{if(!ev.relatedTarget)body.classList.remove('fileOver')});
document.addEventListener('drop',ev=>{
  if(!isFileDrop(ev))return;
  ev.preventDefault();body.classList.remove('fileOver');
  if(ev.dataTransfer.files.length!==1){message('אפשר לטעון קובץ אחד בכל פעם');return}
  openFiles(ev.dataTransfer.files[0])
});
on('save',async()=>{
  pop();if(!map.ready){message('המפה עדיין נטענת');return}
  if(flying)finishLaunch();
  try{
    $('save').disabled=true;await document.fonts.ready;
    const art=await snapshotTiles(getVisible());
    let image=printMap(map,NAMES,s.values,s.latest.map(x=>!x),dur(s.minutes)+' אחורה',$('dataStatus').textContent,art);
    const png=await new Promise(resolve=>image.toBlob(resolve,'image/png'));
    if(!png)throw Error();
    download(png,'Halapid-Map.png');image.width=image.height=1
  }catch{message('שמירת התמונה נכשלה. אפשר לנסות שוב.')}
  finally{$('save').disabled=false}
});
on('graphExport',()=>{
  const original=$('plot').querySelector('svg');if(!original)return;
  const plot=original.cloneNode(true);plot.querySelector('#guide')?.remove();
  const w=+original.getAttribute('width'),h=+original.getAttribute('height'),W=Math.max(520,w+52);
  const title='הלפיד · '+$('plotTitle').textContent;
  const note=s.chartView==='bins'?activeGraph()?.algorithm.label+' · הסתברות לפי המודל':(activeGraph()?.algorithm.label||'חריגות')+' · טווח השגרה ±'+s.data.routineBand+'%';
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${2*W}" height="${2*(h+146)}" viewBox="0 0 ${W} ${h+146}">
    <rect width="100%" height="100%" fill="#0a1928"/>
    <g font-family="Arial,sans-serif" fill="#e7f2fa">
      <text x="${W-27}" y="35" font-size="20" font-weight="bold" direction="rtl">${esc(title)}</text>
      <text x="${W-27}" y="62" font-size="14" fill="#a8c2d2" direction="rtl">${$('dataStatus').textContent} · ${day(s.end)} · ${dur(s.minutes)} אחורה</text>
      <g fill="none" transform="translate(${(W-w)/2},80)">${plot.innerHTML}</g>
      <text x="${W-27}" y="${h+123}" font-size="14" fill="#98d3cc" direction="rtl">${esc(note)}</text>
    </g></svg>`;
  download(new Blob([svg],{type:'image/svg+xml'}),'Halapid-Chart.svg')
});
document.addEventListener('keydown',ev=>{
  if(ev.key!=='Escape'||dialog.open||$('placeGuide').open||$('neighborhoods').open)return;
  if(!$('menu').hidden||!$('timePanel').hidden){pop();return}
  if(flying){finishLaunch();return}
  if(s.focus!==null){s.focus=null;s.graphId=activeSliceGraph();render();if(s.mode==='geo')frameDistrict(viewRegion());return}
  if(body.classList.contains('expanded')){expand(false);return}
  if(s.atlas?.visible){
    if(s.atlas.path.length){s.atlas.path.pop();mapSplit()}else $('areaFeed').click();
    return
  }
  if(s.cell>=0){changeCell(-1);return}
  if(s.mode==='cats'&&!s.launcher){$('allApps').click();return}
  if(s.area>=0){changeDistrict(-1);return}
  if(s.cat>=0){changeCategory(-1);return}
  if(s.mode==='cats')setMode('geo');else{resetCamera();drawMap()}
});
let resizeFrame;
new ResizeObserver(()=>{
  cancelAnimationFrame(resizeFrame);
  resizeFrame=requestAnimationFrame(()=>{hideHover();if(s.mode==='cats')drawPlot();else{if(autoFramed&&!gliding)frameDistrict(viewRegion(),true);else drawMap();showOverview()}})
}).observe(stage);
setupScope();initDrill();render();
document.fonts.ready.then(()=>{if(!flying&&map.ready)drawMap(false,true);if(s.mode==='cats')drawPlot();else showOverview()});
map.load().then(launch).catch(err=>{
  body.classList.remove('entering','moving');setShow('loading',true);$('regionLayer').hidden=true;
  $('loading').innerHTML='טעינת המפה נכשלה <button class="textLink" id="retry">ניסיון חוזר</button>';
  on('retry',()=>location.reload());console.error(err)
});
