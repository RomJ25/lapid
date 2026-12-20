/* Regional and category views use the same observations. Observation density
   never changes the alert count; only flagged records can open details. */
let chartLink=null,overviewLink=null;
function trendData(category=-1,region=-1,graphId=null,cell=-1){
  const points=[],events=[];
  for(const p of s.readings){
    if(graphId&&p.graphId!==graphId||cell>=0&&p.cell!==cell)continue;
    if((category>=0&&p.cat!==category)||(region>=0&&p.area!==region))continue;
    if(p.id>=0&&abs(p)>s.data.routineBand)events.push(p);
    let prior=points.at(-1);
    if(prior&&prior.ts===p.ts){
      if(abs(p)>abs(prior)||abs(p)===abs(prior)&&p.id>=0)points[points.length-1]=p
    }else points.push(p)
  }
  return {points,events}
}
function niceStep(size){
  const unit=Math.pow(10,Math.floor(Math.log10(size||1)));
  return unit*([1,2,2.5,5,10].find(n=>size<=n*unit)||10)
}
function trendShape(model,w,h,small=false,chartId='trend'){
  const {points,events}=model;
  const lineTint=small?'#94ddce':categoryTint(activeGraph()?s.data.categories.indexOf(activeGraph().category):s.cat);
  const band=s.data.routineBand,work=points.concat(events),max=Math.max(band,1,...work.map(e=>e.deviation)),
    min=Math.min(-band,-1,...work.map(e=>e.deviation)),ticks=clamp(Math.floor((h-42)/45),3,8);
  const step=niceStep((max-min)/ticks);
  const hi=Math.ceil(max/step)*step,lo=Math.floor(min/step)*step;
  const x0=small?6:clamp(w*.069,45,57)+(hi>=1000?12:0),x1=w-(small?6:15),y0=small?7:18,y1=h-(small?8:39);
  const x=t=>x0+(x1-x0)*(t-s.start)/(s.end-s.start);
  const y=a=>y1-(a-lo)/(hi-lo)*(y1-y0);
  const n=x=>Math.round(x*100)/100;
  const D=chartId,bandTop=y(band),bandBottom=y(-band),baseline=y(0);
  let scale='',grid='',axes='',tags='',marks='',ribbons='',line='',sticks='';
  if(!small){
    for(let i=Math.round(lo/step);i<=Math.round(hi/step);i++){
      let v=+((i*step).toFixed(2)),a=y(v);
      if(v)grid+=`<path d="M${x0} ${a}H${x1}" stroke="#a8c4c8" stroke-opacity=".12" stroke-dasharray="2 5"/>`;
      axes+=`<text x="${x0-10}" y="${a+4}" text-anchor="end">${v}%</text>`
    }
    const num=Math.max(1,Math.min(Math.floor((w-55)/87),s.minutes,8));
    const stride=[1,2,5,10,15,20,30,45,60,90,120,180,240,360,480,720,1440].find(k=>k>=s.minutes/num)||1440;
    const times=[s.start];
    for(let t=Math.ceil(s.start/(minute*stride))*(minute*stride);t<s.end;t+=stride*minute){
      if(x(t)-x0>80&&x1-x(t)>76)times.push(t)
    }
    times.push(s.end);
    times.forEach((t,i)=>{
      axes+=`<text x="${x(t)}" y="${y1+27}" text-anchor="${i===0?'start':i===times.length-1?'end':'middle'}">${clock(t)}</text>`;
      if(i>0&&i<times.length-1)grid+=`<path d="M${x(t)} ${y0}V${y1}" stroke="#9eacb9" stroke-opacity=".08"/>`
    });
    scale=`<g direction="ltr" fill="#a7b7bc" font-family="Inter,Arial,sans-serif" font-size="${w<390?12:13}">${axes}</g>`
  }
  // A break in sampling should look like a break. Don't draw an invented line
  // between discrete alarms when the file contains no underlying samples.
  const series=points.some(p=>p.id===-1);
  const gaps=points.slice(1).map((p,i)=>p.ts-points[i].ts).sort((a,b)=>a-b);
  const breakAfter=s.kind==='demo'?30*minute:Math.max(2*minute,Math.min((s.end-s.start)*.2,4*(gaps[gaps.length>>1]||minute)));
  let groups=[];
  if(series){
    for(let p of points){
      let g=groups.at(-1);
      if(!g||p.ts-g.at(-1).ts>breakAfter)groups.push([p]);
      else g.push(p)
    }
  }
  for(let segment of groups){
    if(segment.length===1){
      const p=segment[0];
      if(p.id<0||abs(p)<=band)marks+=`<circle cx="${x(p.ts)}" cy="${y(p.deviation)}" r="2.4" fill="#95d6c9"/>`;
      continue
    }
    // Keep the two extrema in each crowded pixel column. Inspection always
    // uses the full series, including points skipped in the display path.
    if(segment.length>3*w){
      const slim=[];
      for(let i=0;i<segment.length;){
        let l=i,r=i,j=i;
        while(j<segment.length&&Math.floor(x(segment[j].ts))===Math.floor(x(segment[i].ts))){
          if(segment[j].deviation<segment[l].deviation)l=j;
          if(segment[j].deviation>segment[r].deviation)r=j;
          j++
        }
        slim.push(segment[Math.min(l,r)]);if(l!==r)slim.push(segment[Math.max(l,r)]);i=j
      }
      segment=slim
    }
    // Monotone cubic interpolation preserves every observed peak.
    const cs=segment.map(p=>[x(p.ts),y(p.deviation)]);
    const slopes=cs.slice(1).map(([u,v],i)=>(v-cs[i][1])/(u-cs[i][0]||1));
    const tangent=i=>{
      const a=slopes[i-1]||0,b=slopes[i]||0;
      return a*b>0?2*a*b/(a+b):0
    };
    let seg=`M${n(cs[0][0])} ${n(cs[0][1])}`;
    for(let i=1;i<cs.length;i++){
      const [a,b]=cs[i-1],[u,v]=cs[i],d=(u-a)/3;
      seg+='C'+[a+d,b+d*tangent(i-1),u-d,v-d*tangent(i),u,v].map(n).join(' ')
    }
    ribbons+=seg+'L'+n(cs.at(-1)[0])+' '+n(baseline)+'H'+n(cs[0][0])+'Z';line+=seg
  }
  const width=small?1.6:2.35;
  const signal=series?`<path d="${ribbons}" fill="url(#${D}sea)"/>
    <path d="${line}" stroke="${lineTint}" stroke-width="${width}" fill="none" stroke-linecap="round"/>
    <g clip-path="url(#${D}clip)">
      <path d="${ribbons}" fill="url(#${D}sun)"/>
      <path d="${line}" stroke="#ffab75" stroke-width="${width}" stroke-linejoin="round" fill="none"/>
    </g>`:'';
  const count=events.length,markSet=new Map();
  for(let p of series?events:[...events,...points.filter(q=>abs(q)<=band)]){
    let u=x(p.ts),v=y(p.deviation),col=heatColor(abs(p)),chosen=p.id===s.focus;
    const key=Math.floor(u/3)+':'+Math.floor(v/3);
    if(markSet.has(key)&&!chosen)continue;
    markSet.set(key,1);
    if(!series)sticks+=`<path d="M${u} ${baseline}V${v}" stroke="${col}" opacity=".65" stroke-linecap="round" stroke-width="${count>80?1.25:2}"/>`;
    if(chosen&&!small){
      tags+=`<path d="M${u} ${y0-5}V${y1}" stroke="${col}" stroke-dasharray="3 4" opacity=".85"/><circle cx="${u}" cy="${v}" r="9.4" stroke="${col}" fill="${col}" fill-opacity=".18"/>`
    }
    const rad=small?(count>45?1.6:3.15):chosen?5.7:count>100?2.35:4.3;
    if(!small&&count<8&&(count<4||w>720)&&v>17&&(!tags.includes('data-tag="'+Math.round(u/62)+'"'))){
      const tx=clamp(u,x0+23,x1-23);
      tags+=`<g data-tag="${Math.round(u/62)}"><text x="${tx}" y="${v-15}" text-anchor="middle" fill="${col}" direction="ltr" font-size="12" font-family="Inter,Arial" font-weight="600">${sign(p.deviation)}</text></g>`
    }
    if(!small&&count<26)marks+=`<circle cx="${u}" cy="${v}" r="8" fill="${col}" opacity=".135" />`;
    marks+=`<circle cx="${u}" cy="${v}" r="${rad}" fill="${col}" stroke="#101d23" stroke-width="${small?1.1:1.6}"/>`
  }
  const id=small?'smallGuide':'guide';
  const svg=`<svg preserveAspectRatio="none" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-label="שיעור החריגה מהשגרה לאורך זמן. ${countText(count)}." role="img" fill="none">
    <defs><linearGradient id="${D}sea" x2="0%" y2="100%"><stop stop-color="${lineTint}" stop-opacity=".30"/><stop offset="1" stop-color="${lineTint}" stop-opacity=".019"/></linearGradient>
    <linearGradient id="${D}sun" x2="0%" y2="100%" gradientUnits="userSpaceOnUse">
      <stop stop-color="#fc8664" stop-opacity=".49"/><stop offset="${clamp(baseline/h,.01,.99)}" stop-color="#f78f59" stop-opacity=".02"/><stop offset="1" stop-color="#f18b62" stop-opacity=".38"/>
    </linearGradient>
    <clipPath id="${D}clip"><rect x="0" y="0" width="${w}" height="${bandTop}"/><rect x="0" y="${bandBottom}" width="${w}" height="${Math.max(h-bandBottom,0)}"/></clipPath></defs>
    ${grid}<rect x="${x0}" width="${x1-x0}" y="${bandTop}" height="${Math.max(.6,bandBottom-bandTop)}" fill="#64d8bd" opacity=".093"/>
    <path d="M${x0} ${baseline}H${x1}" stroke="#90b9b4" opacity=".42" stroke-dasharray="4 4"/>
    <path d="M${x0} ${bandTop}H${x1}M${x0} ${bandBottom}H${x1}" stroke="#7ed4c0" opacity=".30" stroke-width=".8"/>
    ${scale}${signal}${sticks}${tags}${marks}
    <g id="${id}" visibility="hidden"><path d="M0 ${y0-3}V${y1}" stroke="#d9ebe7" opacity=".52" stroke-dasharray="3 4"/><circle cx="0" cy="0" r="${small?4:5}" fill="#101d23" stroke="#f8faf8" stroke-width="2"/></g></svg>`;
  return {x,y,svg,line,ribbons,bandTop,bandBottom}
}
function linkFeed(id){
  const last=$('alerts').querySelector('.tracking');last?.classList.remove('tracking');
  if(id!=null&&id>=0)$('alerts').querySelector('[data-event="'+id+'"]')?.classList.add('tracking')
}
function showOverview(){
  const container=$('overview'),visible=s.mode==='geo'&&s.area<0&&getVisible().length>0;
  setShow('overview',visible);overviewLink=null;
  if(!visible){container.innerHTML='';return}
  const model=trendData(s.cat,s.area,null,s.cell),w=Math.max(180,container.clientWidth||260),h=68;
  const {x,y,svg}=trendShape(model,w,h,true,'overviewLine');
  container.innerHTML=`<div class="microPlot">${svg}</div><div class="microAxis" dir="ltr"><time>${clock(s.start)}</time><time>${clock(s.end)}</time></div>`;
  const guide=$('smallGuide');
  overviewLink=e=>{
    guide.setAttribute('visibility',e?'visible':'hidden');
    if(!e)return;
    guide.setAttribute('transform','translate('+x(e.ts)+',0)');
    guide.querySelector('circle').setAttribute('cy',y(e.deviation))
  };
  function inspect(ev,click=false){
    let b=container.firstElementChild.getBoundingClientRect(),px=ev.clientX-b.left,py=(ev.clientY-b.top)*h/(b.height||h),p=null,d=Infinity;
    for(let e of model.events){
      let dist=Math.hypot(x(e.ts)-px,(y(e.deviation)-py)*.32);
      if(dist<d){p=e;d=dist}
    }
    if(p&&click){chooseEvent(p.id,true);return}
    overviewLink?.(p);linkFeed(p?.id);if(p)paintHighlight(p.area)
  }
  container.onpointermove=ev=>inspect(ev);
  container.onclick=ev=>inspect(ev,true);
  container.onpointerleave=()=>{overviewLink?.(null);linkFeed(null);paintHighlight(focused()?.area??-1)}
}
function drawPlot(){
  if(s.mode!=='cats'||s.launcher)return;
  const area=$('plot'),model=trendData(s.cat,s.area,s.graphId,s.cell),{points,events}=model;
  chartLink=null;
  if(chartContext()){drawHistogram(activeGraph(),events);return}
  $('bandValue').innerHTML=`טווח השגרה <bdi>±${s.data.routineBand}%</bdi>`;
  $('graphExport').disabled=!points.length;
  const w=area.clientWidth,h=area.clientHeight;
  if(!points.length||w<40||h<65){
    area.onpointermove=area.onclick=area.onpointerleave=area.onkeydown=null;
    area.innerHTML='<div class="empty">'+icon('ChartSpline')+'<b>אין מדידות להצגה</b>אפשר להרחיב את טווח הזמן בשעון.</div>';return
  }
  const {svg,x,y}=trendShape(model,w,h);
  area.innerHTML=svg+'<div class="graphTip glass" dir="rtl" hidden></div>';
  const tip=area.querySelector('.graphTip'),guide=$('guide');
  let chosen=null,lastTip=null;
  const indicate=(p,showTip=false)=>{
    chosen=p;
    tip.hidden=!showTip||!p;
    guide.setAttribute('visibility',p?'visible':'hidden');
    if(!p)return;
    let u=x(p.ts),v=y(p.deviation);
    guide.setAttribute('transform','translate('+u+',0)');guide.querySelector('circle').setAttribute('cy',v);
    if(!showTip)return;
    if(lastTip!==p){
      tip.innerHTML=`<span><bdi>${clock(p.ts)}</bdi> · ${esc(p.category)}</span>
      <bdi style="color:${heatColor(abs(p))}">${sign(p.deviation)}</bdi>
      <span>${p.area>=0?esc(p.region)+(p.cell>=0?' · '+cellLabel(p.cell):''):level(abs(p))}</span>`;
      lastTip=p
    }
    const bx=tip.offsetWidth,by=tip.offsetHeight;
    tip.style.left=clamp(u+bx+18<w?u+16:u-bx-16,0,w-bx)+'px';
    tip.style.top=clamp(v-by*.55,0,h-by)+'px'
  };
  chartLink=e=>indicate(e&&(!s.graphId||s.graphId===e.graphId)?e:null);
  function inspect(ev,press=false){
    const b=area.getBoundingClientRect(),px=ev.clientX-b.left,py=ev.clientY-b.top;
    let best=null,d=Infinity;
    for(const p of events){
      const dd=Math.hypot(x(p.ts)-px,y(p.deviation)-py);
      if(dd<d){best=p;d=dd}
    }
    if(best&&d<(ev.pointerType==='touch'?27:17)){
      if(press){linkFeed(null);chooseEvent(best.id,true);return}
    }else{
      d=Infinity;
      for(const p of points){
        let dist=Math.abs(x(p.ts)-px)+.05*Math.abs(y(p.deviation)-py);
        if(dist<d){d=dist;best=p}
      }
    }
    if(press&&best?.id>=0&&events.includes(best)&&Math.abs(x(best.ts)-px)<12){chooseEvent(best.id,true);return}
    indicate(best,true);linkFeed(best?.id)
  }
  area.onpointermove=ev=>inspect(ev);
  area.onclick=ev=>inspect(ev,true);
  area.onpointerleave=()=>{indicate(null);linkFeed(null)};
  area.onblur=()=>{indicate(null);linkFeed(null)};
  area.onkeydown=ev=>{
    if(!events.length)return;
    if(ev.key==='Enter'&&chosen?.id>=0){ev.preventDefault();chooseEvent(chosen.id,true);return}
    let pos=events.indexOf(chosen);
    if(ev.key==='ArrowLeft')pos=pos<0?events.length-1:Math.max(0,pos-1);
    else if(ev.key==='ArrowRight')pos=Math.min(events.length-1,pos+1);
    else return;
    ev.preventDefault();indicate(events[pos],true);linkFeed(events[pos].id)
  }
}
