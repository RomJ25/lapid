// The launcher and compact filters use the same illustrated artwork.
// Unique local paint IDs allow multiple palettes in the same document.
const appColors=[
  ['#91d9ff','#2e91ee','#123795'],['#f1c4ff','#9761eb','#45208d'],
  ['#c2f5ba','#1ab685','#005945'],['#bcfaff','#2bcada','#1063aa'],
  ['#ffd8a9','#ff8b56','#c34150'],['#ffb5ca','#eb6097','#96237b'],
  ['#ffe9a3','#f1b640','#c8751e'],['#aac7ff','#6675ec','#352a9f']
];
const categoryPalette=i=>i<0?['#f6ffff','#d6eeed','#9bbcd2']:appColors[i%appColors.length];
const categoryTint=i=>categoryPalette(i)[0];
// A family of solid glass marks for categories. Compact instances omit
// fine engraving and the backing plate so the silhouettes stay legible.
function appTile(i,id='app'){
  const compact=['mini','library','print','crumb'].includes(id);
  const [light,mid,deep]=categoryPalette(i),prefix=id+'-'+(i+1)+'-';
  const ink=k=>'url(#'+prefix+k+')';
  const shell='M60 2C84 2 96 2 106 11C116 20 118 32 118 60S116 100 106 109C96 118 84 118 60 118S24 118 14 109C4 100 2 88 2 60S4 20 14 11C24 2 36 2 60 2Z';
  const blend=(k,colors,axis='x1=".1" y1="0" x2=".85" y2="1"')=>`<linearGradient id="${prefix+k}" ${axis}>${colors.map((v,j)=>`<stop offset="${j/(colors.length-1)}" stop-color="${v}"/>`).join('')}</linearGradient>`;
  const line=(d,c,stroke=1,op=1)=>`<path d="${d}" fill="none" stroke="${c}" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round" opacity="${op}"/>`;
  const plane=(d,col,opacity=1)=>`<path d="${d}" fill="${col}" opacity="${opacity}"/>`;
  let defs=blend('surface',['#334858','#182932','#101c25'])+
    blend('rim',['#708697','#2f4757','#1a2731','#526271'])+
    blend('face',['#f1fffc',light,mid])+blend('side',[light,mid,deep])+
    blend('shade',[mid,deep,'#0c1b3b'])+
    blend('gloss',['#ffffff',light,mid,deep],'x1="0" y1=".4" x2="1" y2=".6"');
  let content='';
  if(i<0){
    // Four interlocking planes in the colour of each first-level category.
    for(let j=0;j<4;j++){
      const [l,m,d]=categoryPalette(j);
      defs+=blend('petal'+j,[l,m,d]);
      content+=`<g transform="rotate(${90*j} 60 60)">
        ${plane('M60 17L84 41 65 60 59 54 43 38Q40 35 43 32Z',ink('petal'+j))}
        ${plane('M60 17L59 54 43 38Q40 35 43 32Z',l,.69)}
        ${line('M42 34L60 17 82 39',l,1.4)}</g>`
    }
    content+=plane('M60 49L71 60 60 71 49 60Z','#142933')
  }else if(i%12===0){
    for(let n=2;n>=0;n--){
      const top='M21 45Q17 43 21 40L55 22Q60 19 65 22L99 40Q103 43 99 45L65 63Q60 66 55 63Z';
      const wall='M19 42Q19 44 22 45L55 63Q60 66 65 63L98 45Q101 43 101 42V49Q101 51 98 52L65 70Q60 73 55 70L22 52Q19 51 19 49Z';
      content+=`<g transform="translate(0 ${n*15-1})">${plane(wall,ink('shade'))}${plane(top,ink(n?'side':'face'))}
        ${line('M20 44L55 63Q60 66 65 63L100 44',light,1.4,.9)}
        ${n?'':line('M21 41L56 22Q60 20 65 22L97 39','#ffffff',1.1,.8)}
        </g>`
    }
    if(!compact)content+=plane('M24 42L58 23 60 62Z','#fff',.14)
  }else if(i%12===1){
    // Offset loops create a single tilted helical volume.
    content=`<g transform="rotate(31 60 60)">`;
    for(let j=0;j<3;j++){
      const cy=39+j*21;
      content+=`<ellipse cx="60" cy="${cy}" rx="34" ry="20" fill="none" stroke="${ink('shade')}" stroke-width="10"/>
        <path d="M26 ${cy}A34 20 0 0 0 94 ${cy}" fill="none" stroke="${ink('gloss')}" stroke-width="10" stroke-linecap="round"/>
        <path d="M22 ${cy}A38 24 0 0 0 98 ${cy}" fill="none" stroke="#e5d3ff" stroke-width="${compact?2:1.2}" opacity=".88"/>`
    }
    content+='</g>'
  }else if(i%12===2){
    for(let j=2;j>=0;j--){
      const x=21+j*27,y=68-j*17,h=21+j*17;
      content+=`<g transform="translate(${x} ${y})">
        ${plane('M0 0L12 6V'+(h+6)+'L0 '+h+'Z',ink('side'))}
        ${plane('M12 6L24 0V'+h+'L12 '+(h+6)+'Z',ink('shade'))}
        ${plane('M0 0L12 -6 24 0 12 6Z',ink('face'))}
        ${line('M0 0L12 6 24 0M12 6V'+(h+5),light,1.1,.7)}</g>`
    }
  }else if(i%12===3){
    // An open fold with a different front and reverse material.
    content=plane('M17 73Q21 34 40 30Q53 28 61 52L73 77Q83 89 92 45L105 42C96 105 74 113 58 78L45 52Q37 36 31 74Z',ink('shade'))+
      plane('M16 74Q22 37 38 31C50 28 55 35 61 51Q47 29 39 57L31 83Z',ink('face'))+
      plane('M47 42Q53 32 61 51L76 77Q86 102 98 50Q90 99 76 99Q64 98 55 73Z',ink('side'))+
      plane('M70 77L85 35Q87 27 95 30L105 40Q101 40 99 49L86 87Q78 104 70 96Q74 89 70 77Z',ink('face'))+
      line('M17 74Q23 34 40 31M71 76L85 35Q88 27 95 30','#e5ffff',1.4,.9)
  }else content=`<g transform="translate(19 19) scale(3.42)" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" color="${light}">${SYMBOLS[groupIcon(i)]}</g>`;
  return `<svg class="appTile" viewBox="0 0 120 120" aria-hidden="true"><defs>${defs}</defs>
    ${compact?'':plane(shell,ink('surface'))+line(shell,ink('rim'),1.4)+line('M15 12Q24 3 47 3H73Q96 3 105 12','#f3faff',.75,.33)}
    <g transform="${compact?'translate(-16.8 -16.8) scale(1.28)':'translate(0 0)'}">${content}</g></svg>`
}


// Keep the feed light even when it contains thousands of events.
function feedArt(i){
  return `<svg viewBox="0 0 120 120" aria-hidden="true"><use href="#compactIcon${i}"/></svg>`
}


function categories(){
  const bar=$('categoryRow');
  const button=(label,i)=>{
    const count=i===-1?scopedTotal():s.counts[i];
    return `<button class="appButton${i===-1?' merged':''}" data-group="${i}" title="${esc(label)}" aria-label="${esc(label)} · ${countText(count)}" style="--ink:${categoryPalette(i)[1]}">
      <span class="tileArt">${appTile(i)}<bdi class="badge${count?'':' zero'}">${count}</bdi></span>
      <span class="appCaption">${esc(label)}</span>
    </button>`
  };
  const scroll=bar.parentElement.scrollTop;
  bar.innerHTML=`<div class="appMatrix">${s.data.categories.map(button).join('')}</div>${button('כל הקטגוריות',-1)}`;
  bar.parentElement.scrollTop=scroll;
  bar.onclick=ev=>{const b=ev.target.closest('[data-group]');if(!b)return;setGroup(+b.dataset.group);$('allApps').focus({preventScroll:true})}
}
function showStudy(){
  setShow('launcher',s.launcher);setShow('chart',!s.launcher);setShow('studyNav',!s.launcher);
  chartLink=null;
  if(s.launcher){categories();return}
  const choices=[...s.graphs.values()].filter(g=>(s.cat<0||g.category===s.data.categories[s.cat])&&
    (s.area<0||g.area===s.area||g.area===-1&&s.readings.some(p=>p.graphId===g.id&&p.area===s.area)));
  if(!choices.some(g=>g.id===s.graphId))s.graphId=null;
  // Share a reference distribution only if every participating series uses
  // identical bins and labels, and every observation belongs to a series.
  s.overviewGraph=null;
  if(s.cat>=0&&choices.length&&s.readings.every(p=>!inDistrict(p)||p.cat!==s.cat||p.graphId)){
    const first=choices[0].algorithm,key=JSON.stringify(first);
    if(choices.every(g=>JSON.stringify(g.algorithm)===key)){
      const category=s.data.categories[s.cat];
      s.overviewGraph={category,label:category+' · כל הסדרות',algorithm:first}
    }
  }
  const category=s.cat<0?'כל הקטגוריות':s.data.categories[s.cat],select=$('seriesChoice');
  $('crumb').innerHTML=appTile(s.cat,'crumb')+'<strong>'+esc(category)+'</strong>';
  select.hidden=!choices.length;
  const groupNames=[...NAMES,'ללא מחוז'];
  const groups=groupNames.map(()=>[]);
  for(const g of choices){
    const label=g.cell>=0?cellLabel(g.cell):g.label;
    const option=(s.cat<0?g.category+' · ':'')+(g.area>=0&&g.cell<0?g.region+' · ':'')+label;
    groups[g.area<0?NAMES.length:g.area].push(`<option value="${esc(g.id)}">${esc(option)}</option>`)
  }
  select.innerHTML='<option value="">כל הסדרות ('+choices.length+')</option>'+groups.map((opts,i)=>
    opts.length?`<optgroup label="${groupNames[i]}">${opts.join('')}</optgroup>`:'').join('');
  select.value=s.graphId||'';
  select.onchange=()=>chooseSeries(select.value);
  drawPlot()
}
function activeGraph(){return s.graphs.get(s.graphId)||(s.mode==='cats'&&!s.launcher?s.overviewGraph:null)}
function chartContext(){
  const g=activeGraph(),alg=g?.algorithm;
  if(!alg?.bins?.length)s.chartView='time';
  const hist=s.chartView==='bins';
  const hue=categoryTint(g?s.data.categories.indexOf(g.category):s.cat);
  $('chart').style.setProperty('--curve',hue);
  const location=s.area<0?'כל המחוזות':NAMES[s.area]+(s.cell<0?'':' · '+cellLabel(s.cell));
  $('plotTitle').textContent=g?.id?(g.cell>=0?g.label:[g.region,g.label].filter(Boolean).join(' · ')):location+' · חריגות מהשגרה';
  $('plotSub').textContent=[s.kind==='demo'&&(s.cell>=0||g?.cell>=0)?'מקטע להדגמה':'',alg?.label,!g?.id&&!hist?'החריגה המרבית בכל נקודת זמן':'',dur(s.minutes)+' אחורה'].filter(Boolean).join(' · ');
  $('seriesChoice').value=s.graphId||'';
  setShow('chartViews',!!alg?.bins?.length);
  $('byTime').setAttribute('aria-pressed',!hist);$('byBins').setAttribute('aria-pressed',hist);
  setShow('trendKey',!hist);setShow('distributionKey',hist);
  $('plot').setAttribute('aria-label',hist?'התפלגות המודל. חצים למעבר בין הערכים ואנטר לבדיקת אירוע.':'חריגות מהשגרה. חצים למעבר בין התרעות ואנטר לפתיחת פרטים.');
  return hist
}
function drawHistogram(g,events){
  const root=$('plot'),w=Math.max(160,root.clientWidth),h=Math.max(120,root.clientHeight);
  const bins=g.algorithm.bins;
  const max=Math.max(...bins.map(b=>b.p)),step=niceStep(max*100/4),ceiling=step*Math.ceil(max*100/step);
  const x0=49,y0=22,y1=h-35,dx=(w-x0-12)/bins.length;
  const x=i=>x0+dx*(i+.5),y=p=>y1-(y1-y0)*p*100/ceiling;
  const matches=bins.map(b=>events.filter(e=>e.observed===b.x).sort((a,b)=>b.ts-a.ts));
  const hue=categoryTint(s.data.categories.indexOf(g.category));
  const ticks=Math.max(1,Math.ceil(57/dx));
  const selected=focused(),idx=selected?bins.findIndex(b=>b.x===selected.observed):-1;
  const pct=v=>(v*100).toLocaleString('he-IL',{maximumSignificantDigits:3})+'%';
  let grid='',bars='';
  for(let i=0;i<=Math.round(ceiling/step);i++){
    const value=i*step,pos=y(value/100);
    grid+=`<path stroke="#aacdd8" opacity=".16" stroke-dasharray="3 4" d="M${x0} ${pos}H${w-9}"/><text x="${x0-7}" y="${pos+4}" text-anchor="end">${+value.toPrecision(3)}%</text>`
  }
  bins.forEach((b,i)=>{
    const top=y(b.p),slot=dx*.81;
    const hit=matches[i].length>0;
    bars+=`<rect data-bin="${i}" x="${x(i)-slot/2}" width="${slot}" y="${top}" height="${Math.max(.8,y1-top)}" rx="${Math.min(5,slot*.21,(y1-top)*.4)}" fill="${hit?'#ffac71':'url(#mass)'}" opacity="${i===idx||!hit?1:.83}"/>
      ${hit?`<circle cx="${x(i)}" cy="${top-8}" r="${i===idx?5:3}" fill="#ffb675" stroke="#482e21"/>`:''}
      ${i%ticks===0?`<text x="${x(i)}" y="${y1+23}" text-anchor="middle">${b.x}</text>`:''}`
  });
  $('graphExport').disabled=false;
  $('distributionKey').innerHTML=`<span>${esc(g.algorithm.axis)} · הסתברות לפי המודל</span><span><i class="outside"></i>ערך שנצפה בהתרעה</span>`;
  root.innerHTML=`<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="התפלגות לפי המודל">
    <defs><linearGradient id="mass" x2="0" y2="1"><stop stop-color="${hue}"/><stop offset="1" stop-color="${hue}" stop-opacity=".31"/></linearGradient></defs>
    <g fill="#b1c6cb" font-size="12" font-family="Inter,Arial" direction="ltr">${grid}${bars}</g>
    <rect id="guide" y="${y0-10}" width="${dx}" height="${y1-y0+10}" fill="#fff" opacity=".09" visibility="hidden"/>
  </svg><div class="graphTip glass" dir="rtl" hidden></div>`;
  const tip=root.querySelector('.graphTip'),guide=$('guide');let active=idx;
  function point(i,show=true){
    active=i;tip.hidden=i<0||!show;guide.setAttribute('visibility',i<0?'hidden':'visible');
    if(i<0){linkFeed(null);return}
    guide.setAttribute('x',x(i)-dx*.5);
    const b=bins[i],list=matches[i];linkFeed(list[0]?.id);
    tip.innerHTML=`<span>${esc(g.algorithm.axis)} · <bdi>${b.x}</bdi></span><bdi>${pct(b.p)}</bdi><span>${countText(list.length)}</span>`;
    tip.style.left=clamp(x(i)-tip.offsetWidth/2,0,w-tip.offsetWidth)+'px';
    tip.style.top=clamp(y(b.p)-tip.offsetHeight-15,0,h-tip.offsetHeight)+'px'
  }
  const nearest=e=>clamp(Math.floor((e.clientX-root.getBoundingClientRect().left-x0)/dx),0,bins.length-1);
  const open=i=>{
    const rows=matches[i];
    if(!rows?.length){point(i);return}
    const e=rows.find(p=>p.id===s.focus)||rows[0];
    chooseEvent(e.id,true)
  };
  root.onpointermove=e=>point(nearest(e));root.onclick=e=>open(nearest(e));
  root.onpointerleave=root.onblur=()=>point(-1);
  root.onkeydown=e=>{
    if(e.key==='Enter'&&active>=0){e.preventDefault();open(active)}
    if(['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();point(clamp(active+(e.key==='ArrowRight'?1:-1),0,bins.length-1))}
  };
  chartLink=e=>point(e&&(!g.id||e.graphId===g.id)?bins.findIndex(b=>b.x===e.observed):-1,false)
}
