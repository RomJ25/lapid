/* A civilian, non-geographic diagram. Layout units are display pixels.
   It has no access to the event list, alert values or modelled heat cells. */
const CivicBoard=(()=>{
  let custom=null,source='',district=1,path=[],active=-1,root=[],resize=0;
  const dialog=$('neighborhoods'),tree=$('boardTree'),surface=$('boardPieces'),viewport=$('boardViewport');
  const builtIn=()=>{
    const copy=p=>({name:p.he,ar:p.ar,en:p.en,kind:p.kind,children:p.parts.map(copy)});
    return civicIndex.map(d=>d.items.map(copy))
  };
  const assert=(ok,why)=>{if(!ok)throw Error(why)};
  const partName=p=>typeof p==='string'&&!!p.trim()&&p.length<=55;
  function parse(data){
    assert(data?.format==='guide-v1'&&data.partitions,'קובץ התרשים צריך לכלול רשימות שמות לפי מחוז.');
    const items=LapidModel.cleanPartitions(data.partitions,NAMES,assert,partName);
    assert(Object.values(items).some(rows=>rows.length),'לא נמצאו שמות להצגה.');
    return {format:'guide-v1',partitions:items}
  }
  function getTree(){
    if(!custom&&source!=='manual'&&s.data.partitions&&Object.values(s.data.partitions).some(arr=>arr.length)){
      source='file';return divisionTree()
    }
    if(custom)return NAMES.map(name=>custom.partitions[name]||[]);
    if(source!=='manual')source='original';
    return builtIn()
  }
  function current(){
    let nodes=root[district]||[];
    const names=[NAMES[district]];
    for(const k of path){
      if(!nodes[k]?.children?.length)break;
      names.push(nodes[k].name);nodes=nodes[k].children
    }
    return {nodes,names}
  }
  function change(i,firstCity=false){
    district=i;path=[];active=-1;
    if(firstCity&&root[i]?.[0]?.children?.length)path.push(0);
    viewport.scrollTop=0;
    render()
  }
  function open(data=null){
    pop();hideHover();
    if(data){custom=data;source='guide'}
    root=getTree();
    let start=s.area>=0?s.area:1;
    if(!root[start]?.length)start=root.findIndex(items=>items.length);
    if(start<0){source='manual';root=builtIn();start=1}
    if(!dialog.open)dialog.showModal();
    setShow('boardError',false);
    change(start,(!custom&&source!=='file')||root[start].length===1);
    $('closeBoard').focus({preventScroll:true})
  }
  function combine(items){
    return items.map(item=>({
      name:item.name,...(item.weight?{weight:item.weight}:{}),
      ...(item.children?.length?{children:combine(item.children)}:{})
    }))
  }
  function save(){
    return {format:'guide-v1',partitions:Object.fromEntries(NAMES.map((n,i)=>[n,combine(root[i])]))}
  }
  // Recursively split a convex tile using cumulative display weights. The
  // two child edges use identical endpoints. Shrinking around each centroid
  // leaves a continuous seam that stays sharp at every device pixel ratio.
  function layout(nodes,width,height){
    const out=[],weights=nodes.map(n=>n.weight??1);
    const lerp2=(p,q,t)=>[p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1])];
    const distance=(p,q)=>Math.hypot(q[0]-p[0],q[1]-p[1]);
    function split(first,last,poly,depth){
      const [a,b,c,d]=poly;
      const w=(distance(a,b)+distance(c,d))/2,h=(distance(a,d)+distance(b,c))/2;
      if(last-first===1){
        const mid=lerp2(lerp2(a,c,.5),lerp2(b,d,.5),.5);
        const inner=poly.map(([x,y])=>[x+(mid[0]-x)*Math.min(.16,5/w),y+(mid[1]-y)*Math.min(.16,5/h)]);
        out.push({index:first,polygon:inner,mid,w,h});return
      }
      let total=0;for(let k=first;k<last;k++)total+=weights[k];
      let end=first+1,acc=weights[first];
      while(end+1<last&&Math.abs(acc+weights[end]-total*.5)<Math.abs(acc-total*.5)){
        acc+=weights[end++]
      }
      const ratio=clamp(acc/total,.21,.79),lean=Math.min(.057,16/Math.max(w,h))*(depth%2?1:-1);
      if(w>h*1.19){
        // Items begin on the right in Hebrew. Measure their share from that edge.
        const x=lerp2(a,b,1-ratio-lean),y=lerp2(d,c,1-ratio+lean);
        split(first,end,[x,b,c,y],depth+1);split(end,last,[a,x,y,d],depth+1)
      }else{
        const x=lerp2(a,d,ratio-lean),y=lerp2(b,c,ratio+lean);
        split(first,end,[a,b,y,x],depth+1);split(end,last,[x,y,c,d],depth+1)
      }
    }
    const inset=Math.min(width*.039,22);
    if(nodes.length)split(0,nodes.length,[[inset,5],[width-3,14],[width-inset,height-11],[2,height-22]],0);
    return out
  }
  const palette=[['#285062','#142f3e'],['#294a54','#17313c'],['#315561','#1d3b49'],['#30515a','#193943'],['#294553','#102936']];
  function draw(){
    if(!dialog.open)return;
    const {nodes}=current(),n=nodes.length;
    const width=Math.max(265,viewport.clientWidth-8),viewHeight=viewport.clientHeight||355;
    const cols=Math.max(1,Math.floor(width/144)),rows=Math.ceil(n/cols);
    const height=Math.max(200,Math.min(viewHeight-12,Math.max(320,rows*155)),rows*99);
    const tiles=layout(nodes,width,height);
    const points=list=>list.map(pt=>pt.map(x=>x.toFixed(2)).join(',')).join(' ');
    surface.style.width=width+'px';surface.style.height=height+'px';
    const contours=Array.from({length:9},(_,k)=>`<path d="M-10 ${k*11} Q61 ${k*9+46} 123 ${k*11+11} T256 ${k*11}" />`).join('');
    const gradients=palette.map(([light,dark],k)=>`<linearGradient id="face${k}" x1="0" y1="0" x2=".78" y2="1"><stop stop-color="${light}"/><stop offset="1" stop-color="${dark}"/></linearGradient>`).join('');
    surface.innerHTML=`<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" aria-hidden="true">
      <defs>${gradients}
        <pattern id="etch" patternUnits="userSpaceOnUse" width="246" height="99" patternTransform="rotate(-18)"><g stroke="#b2e3df" stroke-opacity=".085" fill="none" stroke-width=".7">${contours}</g></pattern>
        <linearGradient id="boardSelected" x1="0" y1="0" x2=".52" y2="1"><stop stop-color="#478b8f"/><stop offset="1" stop-color="#225056"/></linearGradient>
      </defs>
      ${tiles.map(({polygon:p,index:k})=>`<g class="boardShape" data-node="${k}">
        <polygon points="${points(p)}" fill="#081720" transform="translate(0 7)" stroke="#42616b" stroke-width=".7"/>
        <polygon class="boardFace" points="${points(p)}" fill="url(#face${k%palette.length})" stroke="#8ab3be" stroke-opacity=".45" stroke-width="1.2"/>
        <polygon points="${points(p)}" fill="url(#etch)"/>
        <polyline points="${points(p.slice(0,2))}" fill="none" stroke="#acd1d5" stroke-width="1" stroke-opacity=".62"/>
        </g>`).join('')}</svg>
      ${tiles.map(({index:k,mid:[x,y],w,h})=>{
        const node=nodes[k],id=String(k+1).padStart(2,'0');
        const room=w>=78&&h>=51,lang=room&&w>137&&h>106&&node.ar;
        const font=clamp(Math.min(w/Math.max(5,node.name.length*.64),h*.24),13,23);
        const extra=node.children?.length?icon('ChevronLeft'):'';
        return `<button class="boardLabel" data-node="${k}" aria-pressed="false" aria-label="${esc(node.name)}" title="${esc(node.name)}"
          style="left:${x}px;top:${y}px;width:${w*.88}px;height:${h*.76}px;font-size:${font}px">
          ${room&&h>89?`<bdi>${id}</bdi>`:''}<span>${room?esc(node.name):id}${extra}</span>${lang?`<small lang="ar">${esc(node.ar)}</small>`:''}</button>`
      }).join('')}`;
    highlight(active)
  }
  function highlight(k){
    const rows=current().nodes,item=rows[k];
    for(const el of $$('[data-node]',dialog)){
      const on=+el.dataset.node===k;
      el.classList.toggle('chosen',on);
      if(el.nodeName==='BUTTON')el.setAttribute('aria-pressed',String(+el.dataset.node===active))
    }
    $('boardReadout').innerHTML=item?`<strong>${esc(item.name)}</strong>${item.en?`<bdi>${esc(item.en)}</bdi>`:''}${item.children?.length?`<span>${item.children.length} שמות</span>`:''}`:''
  }
  function render(){
    const {nodes,names}=current();
    $('boardDistrict').innerHTML=NAMES.map((label,i)=>root[i]?.length?`<option value="${i}">${label}</option>`:'').join('');
    $('boardDistrict').value=String(district);
    $('boardOrigin').textContent=custom?'תרשים מקובץ שמות':source==='file'?'תרשים מקובץ הנתונים':'מבחר שמות מהמדריך האזרחי';
    setShow('originalBoard',!!custom||source==='file');
    $('boardPath').innerHTML=`<div>${names.map((name,k)=>k===names.length-1?`<strong>${esc(name)}</strong>`:`<button data-level="${k}">${esc(name)}${icon('ChevronLeft')}</button>`).join('')}</div><bdi>${nodes.length}</bdi>`;
    tree.innerHTML=nodes.map((node,i)=>`<button data-node="${i}"><bdi>${String(i+1).padStart(2,'0')}</bdi>
       <span>${esc(node.name)}</span>${node.children?.length?icon('ChevronLeft'):''}</button>`).join('');
    tree.scrollTop=0;draw()
  }
  function select(i){
    const item=current().nodes[i];
    if(!item)return;
    if(item.children?.length){
      path.push(i);active=-1;viewport.scrollTop=0;render();
      tree.querySelector('button')?.focus({preventScroll:true})
    }else{active=i===active?-1:i;highlight(active)}
  }
  for(const container of [surface,tree]){
    container.addEventListener('click',ev=>{
      const target=ev.target.closest('[data-node]');
      if(!target)return;
      select(+target.dataset.node);
      const other=container===tree?surface:tree;
      if(active>=0)other.querySelector('button[data-node="'+active+'"]')?.scrollIntoView({block:'nearest'})
    });
    const hover=ev=>{const item=ev.target.closest('[data-node]');highlight(item?+item.dataset.node:active)};
    container.onpointerover=hover;container.onfocusin=hover;
    container.onpointerleave=container.onfocusout=()=>highlight(active)
  }
  $('boardPath').onclick=ev=>{
    const b=ev.target.closest('[data-level]');if(!b)return;
    path=path.slice(0,+b.dataset.level);active=-1;viewport.scrollTop=0;render()
  };
  $('boardDistrict').onchange=ev=>change(+ev.target.value);
  on('diagram',()=>open());
  on('closeBoard',()=>dialog.close());
  on('boardSearch',()=>{dialog.close();$('places').click()});
  on('originalBoard',()=>{custom=null;source='manual';open()});
  on('writeBoard',()=>download(save(),'Halapid-guide.json'));
  on('readBoard',()=>$('boardFile').click());
  $('boardFile').onchange=async ev=>{
    const file=ev.target.files[0];if(!file)return;
    try{
      if(file.size>1000000)throw Error('קובץ התרשים גדול מדי.');
      open(parse(JSON.parse((await file.text()).replace(/^\uFEFF/,''))))
    }catch(e){
      $('boardError').textContent=e instanceof SyntaxError?'קובץ התרשים אינו תקין.':e.message;
      setShow('boardError',true)
    }
    ev.target.value=''
  };
  new ResizeObserver(()=>{cancelAnimationFrame(resize);if(dialog.open)resize=requestAnimationFrame(draw)}).observe(viewport);
  return {open,parse,save,layout,reset(){custom=null;source=''}}
})();
