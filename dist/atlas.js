/* A drill-down index, kept separate from the district-level measurements.
   The tile order encodes the order of names, never boundaries or intensity. */
function divisionTree(){
  if(!s.orderCache){
    const fromPlace=p=>({name:p.he,kind:p.kind,children:p.parts.map(fromPlace)});
    s.orderCache=NAMES.map((name,i)=>{
      if(s.data.partitions===undefined)return civicIndex[i].items.map(fromPlace);
      return structuredClone(s.data.partitions[name]||[])
    })
  }
  return s.orderCache
}
function exportStudy(){
  if(!s.orderCache||!s.reordered)return s.data;
  const pack=nodes=>nodes.map(n=>({name:n.name,...(n.weight?{weight:n.weight}:{}),...(n.children?.length?{children:pack(n.children)}:{})}));
  return {...s.data,partitions:Object.fromEntries(NAMES.map((name,i)=>[name,pack(s.orderCache[i])]))}
}
function selectedDivision(){
  const a=s.atlas;
  if(!a||a.region!==s.area||s.mode!=='geo')return;
  let nodes=divisionTree()[s.area];
  const crumbs=[NAMES[s.area]];
  for(const i of a.path){
    if(!nodes[i]?.children?.length)break;
    crumbs.push(nodes[i].name);nodes=nodes[i].children
  }
  return {nodes,crumbs}
}
function enterDivision(region){
  s.atlas=region<0?null:{region,path:[],visible:false,reorder:false}
}
function mapSplit(){
  const current=selectedDivision(),a=s.atlas;
  const has=!!current?.nodes.length,visible=has&&a.visible;
  setShow('areaTabs',visible);setShow('partsList',visible);setShow('alerts',!visible);
  setShow('areaList',has&&!visible);setShow('scopeControls',!visible);
  $('sideHeading').textContent=visible?(a.path.length?'תת־אזורים':'מדריך שמות'):'התרעות';
  if(!visible){$('partsList').replaceChildren();return}
  const {nodes,crumbs}=current,list=$('partsList');
  $('count').textContent=nodes.length;
  const glyph=n=>icon(n.kind==='מחנה פליטים'?'PlaceStack':n.kind==='שכונה'?'Quarter':n.children?.length?'Localities':'Village');
  const label=n=>n.children?.length?`${n.children.length} ${n.kind==='עיר'?'שכונות':'תת־אזורים'}`:n.kind||'אזור';
  const at=i=>String(i+1).padStart(2,'0');
  const back=a.path.length?`<button data-return>${icon('ChevronRight')}${esc(crumbs.at(-2))}</button>`:'';
  const heading=esc(crumbs.at(-1));
  const order=a.reorder;
  const top=list.scrollTop;
  const relief=districtRelief(s.area,map);
  list.innerHTML=`<div class="listHead">${relief?`<img width="86" alt="" src="${relief}">`:districtGlyph(s.area)}<strong>${heading}</strong></div><div class="listToolbar">${back||'<strong>סדר התצוגה</strong>'}<button data-arrange>${icon(order?'Check':'GripVertical')}${order?'סיום':'שינוי סדר'}</button></div>
    ${nodes.map((n,i)=>`<div class="splitRow" data-match="${i}">
       <button class="nameCheck" data-check="${i}"><bdi>${at(i)}</bdi><span>${esc(n.name)}</span></button>
       ${order?`<button class="arrange up" data-move="${i}" data-by="-1" aria-label="העלאת ${esc(n.name)}" ${i?'':'disabled'}>${icon('ChevronDown')}</button>
       <button class="arrange" data-move="${i}" data-by="1" aria-label="הורדת ${esc(n.name)}" ${i===nodes.length-1?'disabled':''}>${icon('ChevronDown')}</button>`:
       n.children?.length?`<button class="toChild" data-branch="${i}">${label(n)} ${icon('ChevronLeft')}</button>`:glyph(n)}
     </div>`).join('')}`;
  list.scrollTop=top;
  function press(ev){
    const b=ev.target.closest('button');if(!b)return;
    const data=b.dataset;
    if('check'in data){placeReview(nodes[+data.check],crumbs,+data.check);return}
    if('arrange'in data)a.reorder=!a.reorder;
    if('return'in data){a.path.pop();a.reorder=false}
    if('branch'in data){a.path.push(+data.branch);a.reorder=false}
    if('move'in data){
      const index=+data.move,to=index+(+data.by);
      if(!nodes[to])return;
      [nodes[index],nodes[to]]=[nodes[to],nodes[index]];
      s.reordered=true
    }
    mapSplit();
    if('move'in data){
      const row=list.querySelector('[data-match="'+(+data.move+(+data.by))+'"]');
      row?.querySelector('.nameCheck')?.focus({preventScroll:true});row?.scrollIntoView({block:'nearest'})
    }else if(!('arrange'in data)){
      list.scrollTop=0;
      list.querySelector('[data-check]')?.focus({preventScroll:true})
    }else list.querySelector('[data-arrange]')?.focus({preventScroll:true})
  }
  list.onclick=press
}
function initDrill(){
  on('areaList',()=>{if(s.atlas){s.atlas.visible=true;revealFeed();showList(true)}});
  on('areaFeed',()=>{if(s.atlas){s.atlas.visible=false;s.atlas.reorder=false;showList(true)}});
  on('allApps',()=>{const old=s.cat;showLauncher();$('categoryRow').querySelector('[data-group="'+old+'"]')?.focus()});
  on('byTime',()=>{s.chartView='time';drawPlot()});
  on('byBins',()=>{s.chartView='bins';drawPlot()});
  on('sourceZip',()=>pop())
}
/* These reviews are data-quality checklists. Neither a name nor a data
   file can add instructions, execute code or change the checks. */
const reviewSteps={
  place:['השוו את השם לרשומה במקור ובדקו את התעתיק.','ודאו שהרשומה משויכת למחוז וליישוב הנכונים.','בדקו אם מופיעה רשומה נוספת באותו שם, למשל יישוב ומחנה פליטים.'],
  event:['בדקו את חותמת הזמן ואת אזור הזמן בקובץ.','השוו את המדידה לדגימות שלפניה ואחריה באותה סדרה.','בדקו אם רשומה כפולה או דגימה חסרה מסבירות את החריגה.'],
  negative_binomial:['ודאו שהערך הנצפה מתייחס לאותה יחידת ספירה כמו המודל.','בדקו את תקופת הייחוס ואת שלמות הדגימות.','השוו את הערך להתפלגות המצורפת ובדקו אם חסרות רשומות.']
};
function reviewDialog({name,context,info,definition,type,button}){
  const steps=Object.hasOwn(reviewSteps,type)?reviewSteps[type]:reviewSteps.event;
  openDialog('תו״ל פריקה',`<div class="review">
    <div class="reviewId"><small>${esc(context)}</small><h3>${esc(name)}</h3></div>
    <h3>נתונים לבדיקה</h3><p>${info}</p>
    <h3>מה בודקים?</h3><p>${esc(definition)}</p>
    <h3>שלבי הבדיקה</h3>
    ${steps.map((v,i)=>`<label><input type="checkbox"><span>${esc(v)}</span></label>`).join('')}
    <div class="reviewFooter"><button id="reviewDone" class="primary">סיום הבדיקה</button>${button||''}</div>
    </div>`);
  on('reviewDone',()=>dialog.close())
}
function placeReview(node,crumbs,idx){
  const kids=node.children?.length||0;
  reviewDialog({name:node.name,context:crumbs.join(' / '),
    info:esc(node.kind||'אזור')+(kids?' · '+kids+' תת־אזורים':'')+' · '+(s.data.partitions?'רשימת שמות מהקובץ':'מדריך היישובים'),
    definition:'בדיקת השם והשיוך ברשימה. ההתרעות מחושבות עבור המחוז כולו.',type:'place',
    button:kids?`<button id="reviewBranch" class="textLink">הצגת החלוקה ${icon('ChevronLeft')}</button>`:''});
  if(kids)on('reviewBranch',()=>{dialog.close();$('partsList').querySelector('[data-branch="'+idx+'"]')?.click()})
}
function eventReview(e){
  const g=s.graphs.get(e.graphId),observed=e.observed==null?'':' · ערך נצפה <bdi>'+e.observed+'</bdi>';
  reviewDialog({name:e.title,context:[e.category,g?.label,g?.algorithm.label].filter(Boolean).join(' · '),
    info:`${day(e.ts)} · <bdi>${clock(e.ts)}</bdi> · <bdi>${sign(e.deviation)}</bdi>${observed}`,
    definition:(e.description||'סטייה מהטווח הרגיל במדגם.')+' טווח השגרה הוא עד '+s.data.routineBand+'% לכל כיוון.',
    type:g?.algorithm.id||'event'})
}


/* Small, neutral dioramas for the five district headers. These share the main
   scene's relief, land mask and satellite texture. Cache the finished pixels. */
const reliefCache=new Map();
function districtRelief(i,scene){
  if(!scene.ready||!scene.land)return '';
  if(reliefCache.has(i))return reliefCache.get(i);
  const w=460,h=278,c=document.createElement('canvas');c.width=w;c.height=h;
  const ctx=c.getContext('2d'),img=ctx.createImageData(w,h),rgba=img.data;
  const outline=borders[i],xs=outline.map(p=>p[0]),ys=outline.map(p=>p[1]);
  const x0=Math.floor(Math.min(...xs)),y0=Math.floor(Math.min(...ys)),x1=Math.ceil(Math.max(...xs)),y1=Math.ceil(Math.max(...ys));
  const pitch=.53,co=.966,si=.258;
  const u=(x,y)=>co*x-si*y,v=(x,y)=>si*x+co*y;
  const us=outline.map(p=>u(...p)),vs=outline.map(p=>v(...p));
  const u1=Math.min(...us),u2=Math.max(...us),v1=Math.min(...vs),v2=Math.max(...vs);
  const scale=Math.min((w-28)/(u2-u1),(h-56)/(pitch*(v2-v1)));
  const dx=w/2-(u1+u2)*scale/2,dy=h/2-(v1+v2)*pitch*scale/2;
  const z=new Float32Array(w*h);z.fill(-Infinity);
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
    const pos=y*TW+x;
    if(scene.land[pos]!==i+1)continue;
    const d=v(x,y),X=Math.round(dx+scale*u(x,y)),base=Math.round(dy+d*pitch*scale);
    const elevation=Math.round(scene.height[pos]*scale*.18);
    const rgb=scene.natural[pos],r=rgb&255,g=(rgb>>8)&255,b=(rgb>>16)&255;
    const edge=scene.land[pos+TW]!==i+1||scene.land[pos+1]!==i+1;
    const edgeLight=scene.land[pos-TW]!==i+1||scene.land[pos-1]!==i+1;
    for(let k=0;k<=(edge?elevation+18:2);k++)for(let xx=X;xx<=X+1;xx++){
      const yy=base-elevation+k,idx=yy*w+xx;
      if(xx<0||xx>=w||yy<0||yy>=h||z[idx]>d)continue;
      z[idx]=d;
      const shade=k<2?1:edge? .54-.23*k/(elevation+18):1;
      const rim=k===0&&(edge||edgeLight)?86:0;
      rgba.set([r*.86*shade+rim+3,g*.98*shade+rim+11,b*.98*shade+rim+12,255],4*idx)
    }
  }
  ctx.putImageData(img,0,0);
  const src=c.toDataURL('image/png');
  reliefCache.set(i,src);c.width=c.height=1;return src
}
