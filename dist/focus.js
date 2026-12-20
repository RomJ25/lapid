/* Shared geography and category controls. The series selection is the
   inspection cursor. Reading another alert does not discard its neighbours. */
const cellLabel=j=>LapidModel.demoCellName(j);
const viewRegion=()=>s.area>=0?s.area:focused()?.area??-1;
const viewCell=()=>s.cell>=0?s.cell:focused()?.cell??-1;
const scopedTotal=()=>s.counts.reduce((a,b)=>a+b,0);
function setupScope(){
  const options=['כל המחוזות',...NAMES].map((name,i)=>`<option value="${i-1}">${name}</option>`).join('');
  for(const key of ['filterArea','launchArea']){
    const select=$(key);
    select.innerHTML=options;
    select.onchange=()=>changeDistrict(+select.value)
  }
  on('selection',()=>changeCell(-1));
  on('backRegion',()=>changeDistrict(-1));
  $('colorFilter').onclick=ev=>{
    const b=ev.target.closest('[data-color]');if(!b)return;
    const key=+b.dataset.color;
    const previous=$('colorFilter').scrollLeft;
    changeCategory(key);
    $('colorFilter').scrollLeft=previous;
    const next=$('colorFilter').querySelector('[aria-pressed=true]');
    next?.focus({preventScroll:true});
    if(next)next.scrollIntoView({block:'nearest',inline:'nearest'})
  }
}
function renderScope(){
  $('filterArea').value=$('launchArea').value=String(s.area);
  const bank=$('iconBank');
  if(bank.childElementCount!==s.data.categories.length){
    bank.innerHTML=s.data.categories.map((_,i)=>`<symbol id="compactIcon${i}" viewBox="0 0 120 120">${appTile(i,'library').replace(/^<svg[^>]*>|<\/svg>$/g,'')}</symbol>`).join('')
  }
  const filters=$('colorFilter'),names=['הכול',...s.data.categories];
  const key=JSON.stringify([names,s.counts,s.cat]);
  if(filters.dataset.render!==key){
    filters.dataset.render=key;
    filters.style.setProperty('--columns',names.length);
    filters.innerHTML=names.map((name,i)=>{
      const k=i-1,count=k<0?scopedTotal():s.counts[k];
      return `<button class="colorKey" data-color="${k}" aria-pressed="${s.cat===k}" aria-label="${esc(name)} · ${countText(count)}" title="${esc(name)} · ${countText(count)}" style="--color:${categoryTint(k)}">${appTile(k,'mini')}<span>${esc(name)}</span></button>`
    }).join('')
  }
  setShow('selection',s.cell>=0);
  if(s.cell>=0){
    $('selection').innerHTML=cellLabel(s.cell)+' · הדגמה'+icon('X');
    a11y('selection','חזרה לכל המקטעים במחוז')
  }
}
function clearInspection(){
  s.focus=null;s.graphId=null;s.chartView='time';s.overviewGraph=null;
  if(s.atlas)s.atlas.visible=false
}
function activeSliceGraph(){
  if(s.cell<0||s.area<0||s.cat<0)return null;
  return [...s.graphs.values()].find(g=>g.cell===s.cell&&g.area===s.area&&g.category===s.data.categories[s.cat])?.id||null
}
function changeDistrict(area){
  hideHover();pop();clearInspection();
  s.area=area;s.cell=-1;enterDivision(area);
  updateScope();revealFeed();render();
  if(s.mode==='geo')frameDistrict(area)
}
function changeCell(j){
  if(j>=0&&(s.kind!=='demo'||viewRegion()<0))return;
  const region=viewRegion();
  hideHover();pop();clearInspection();s.area=region;s.cell=j;
  enterDivision(region);
  s.graphId=activeSliceGraph();updateScope();revealFeed();render()
}
function changeCategory(k){
  const previous=viewRegion();
  hideHover();pop();clearInspection();s.cat=k;
  s.graphId=activeSliceGraph();updateScope();revealFeed();render();
  if(s.mode==='geo'&&previous!==viewRegion())frameDistrict(viewRegion())
}
function showLauncher(){
  s.launcher=true;s.cat=-1;clearInspection();updateScope();render()
}
function chooseSeries(id){
  const g=s.graphs.get(id);
  clearInspection();s.graphId=g?.id||null;
  if(g?.area>=0)s.area=g.area;
  s.cell=g?.cell??-1;
  if(g&&s.cat<0)s.cat=s.data.categories.indexOf(g.category);
  enterDivision(s.area);updateScope();render();
  $('seriesChoice').focus({preventScroll:true})
}

// Compute a camera framing from the projected silhouette, including the rise
// of the cut face, so a long district still fits on a narrow display.
let cameraTicket=0,autoFramed=false,gliding=false;
function interruptFrame(){
  cameraTicket++;autoFramed=false;gliding=false
}
function districtFrame(area,w,h,source=map){
  if(area<0)return {zoom:1,shift:[0,0]};
  const model=Object.create(source);
  model.zoom=1;model.shift=[0,0];model.selected=area;
  const cam=model.camera(w,h);
  const pts=borders[area].flatMap(p=>[cam.surface(p,false,area),cam.surface(p,true)]);
  const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);
  const loX=Math.min(...xs),hiX=Math.max(...xs),loY=Math.min(...ys),hiY=Math.max(...ys);
  const z=clamp(Math.min(w*.85/(hiX-loX),Math.max(120,h-168)/(hiY-loY)),1.12,4.25);
  const cy=h*(w<560? .473:.48);
  return {zoom:z,shift:[(w/2-(loX+hiX)/2)*z,(cy-(loY+hiY)/2)*z+h*.49-cy]}
}
function frameDistrict(area,instant=false){
  interruptFrame();if(!map.ready||s.mode!=='geo'||flying)return;
  const w=stage.clientWidth,h=stage.clientHeight;
  if(w<10||h<10)return;
  const dest=districtFrame(area,w,h),startZoom=map.zoom,startShift=[...map.shift],token=cameraTicket;
  autoFramed=area>=0;
  if(instant||reduceMotion()||(Math.abs(dest.zoom-startZoom)<.01&&Math.hypot(dest.shift[0]-startShift[0],dest.shift[1]-startShift[1])<2)){
    map.zoom=dest.zoom;map.shift=dest.shift;drawMap();return
  }
  const start=performance.now();gliding=true;
  function animate(now){
    if(token!==cameraTicket||s.mode!=='geo')return;
    const t=clamp((now-start)/475,0,1),e=1-(1-t)**3;
    map.zoom=lerp(startZoom,dest.zoom,e);
    map.shift=startShift.map((v,k)=>lerp(v,dest.shift[k],e));
    gliding=t<1;drawMap(gliding);
    if(gliding)requestAnimationFrame(animate)
  }
  requestAnimationFrame(animate)
}
function attachFacets(region){
  const active=s.kind==='demo'&&region>=0&&map.options.colors;
  if(!active){map.demoFacets=null;return ''}
  const items=s.cells[region],chosen=viewCell();
  const style=LapidModel.demoShapes[region];
  const key=JSON.stringify([region,chosen,s.cat,style,items.map(t=>[t.peak?.deviation,t.count])]);
  if(map.demoFacets?.key!==key){
    const grid=illustrationCells(map,region,items.length,style);
    map.demoFacets={key,grid,chosen,palette:facetColors(items,chosen)}
  }
  return key
}
function showFacets(region,w,h,fast){
  const pane=$('facetLabels'),on=region>=0&&s.mode==='geo'&&map.options.labels&&!flying;
  pane.replaceChildren();setShow('scopeTag',on);
  if(!on)return;
  const facets=!!map.demoFacets;
  $('scopeHeading').textContent=NAMES[region]+(s.cat>=0?' · '+s.data.categories[s.cat]:'');
  $('scopeHint').textContent=facets?(viewCell()>=0?cellLabel(viewCell())+' · חלוקת הדגמה':s.cells[region].length+' מקטעים · חלוקת הדגמה'):'נתוני המחוז';
  if(!facets||fast||!map.facetCenters)return;
  const picked=viewCell(),items=s.cells[region],used=[];
  const order=items.map((v,j)=>({...v,j})).filter(p=>p.count||p.j===picked).sort((a,b)=>(b.j===picked)-(a.j===picked)||b.count-a.count);
  for(const {j,peak,count} of order){
    const [x,y]=map.facetCenters[j];
    if(x<32||x>w-32||y<76||y>h-80||used.some(([a,b])=>Math.abs(a-x)<91&&Math.abs(b-y)<42))continue;
    const active=j===picked,point=active&&focused()?.cell===j?focused():peak;
    const b=document.createElement('button');
    b.className='facetPin'+(active?' current':'');
    b.dataset.facet=j;
    b.style.cssText=`left:${x}px;top:${y}px;--heat:${point?heatColor(abs(point)):'#b2c6ca'}`;
    b.innerHTML=`<i></i><bdi>${point?sign(point.deviation):'—'}</bdi>`;
    b.title=cellLabel(j)+' · '+countText(count);
    b.setAttribute('aria-label',b.title);
    b.onclick=()=>changeCell(j===s.cell?-1:j);
    b.onpointermove=ev=>{if(ev.pointerType==='mouse')infoAt(region,x,y,j)};
    b.onpointerleave=hideHover;
    pane.appendChild(b);used.push([x,y])
  }
}
