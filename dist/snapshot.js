/* Render a portable snapshot directly from the same map and measured paths. */
async function snapshotTiles(list){
  const icons=new Map();
  await Promise.all([...new Set(list.slice(0,6).map(e=>e.cat))].map(async cat=>{
    const img=new Image();
    const svg=appTile(cat,'print').replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" ');
    img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
    try{await img.decode();icons.set(cat,img)}catch{ /* Use the compact vector symbol instead. */ }
  }));
  return icons
}
function printMap(source,names,values,missing,subtitle,sample,icons=new Map()){
  const w=1080,h=740,total=1460,height=876,sc=2;
  const canvas=document.createElement('canvas'),surface=document.createElement('canvas'),back=document.createElement('canvas');
  const m=new Relief(surface);
  for(let k of ['height','far','colorKey','land','natural'])m[k]=source[k];
  m.ready=true;m.empty=missing;m.values=values;m.print=true;
  const selected=s.area;
  if(selected>=0){
    m.selected=selected;
    Object.assign(m,districtFrame(selected,w,h,m));
    if(s.kind==='demo'&&source.demoFacets)m.demoFacets=source.demoFacets
  }
  m.render(w,h);m.background(back);
  canvas.width=total*sc;canvas.height=height*sc;
  const c=canvas.getContext('2d');c.scale(sc,sc);
  const text=(x,y,str,size,weight,color,align='left',face='Inter',max=600)=>{
    c.textAlign=align;c.direction=/[א-ת]/.test(str)?'rtl':'ltr';c.font=weight+' '+size+'px '+face+', LapidSans, Inter, Arial';
    let t=str;
    if(c.measureText(t).width>max){while(t&&c.measureText(t+'…').width>max)t=t.slice(0,-1);t+='…'}
    c.fillStyle=color;c.fillText(t,x,y)
  };
  const dot=(x,y,rad,color,line,stroke)=>{
    c.beginPath();c.arc(x,y,rad,0,Math.PI*2);
    if(color){c.fillStyle=color;c.fill()}
    if(line){c.lineWidth=line;c.strokeStyle=stroke;c.stroke()}
  };
  const box=(x,y,u,v,r,col,outline)=>{
    c.beginPath();c.roundRect(x,y,u,v,r);c.fillStyle=col;c.fill();
    if(outline){c.strokeStyle=outline;c.lineWidth=1;c.stroke()}
  };
  const glyph=(name,x,y,col,size)=>{
    c.save();c.translate(x-size/2,y-size/2);c.scale(size/24,size/24);c.strokeStyle=col;c.lineWidth=1.9;c.lineJoin=c.lineCap='round';
    const bits=SYMBOLS[name].match(/<[^>]+>/g)||[];
    for(let tag of bits){
      const a=Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map(m=>m.slice(1)));
      const p=new Path2D(a.d||'');
      if(a.x1)p.addPath(new Path2D('M'+a.x1+' '+a.y1+'L'+a.x2+' '+a.y2));
      if(a.r)p.arc(+a.cx,+a.cy,+a.r,0,Math.PI*2);
      if(a.width)p.roundRect(+a.x,+a.y,+a.width,+a.height,+a.rx||0);
      c.save();
      if(a.fill==='currentColor'){c.fillStyle=col;c.globalAlpha=+(a['fill-opacity']||1);c.fill(p)}
      if(a.stroke!=='none'){
        c.globalAlpha=+(a['stroke-opacity']||1);c.lineWidth=+(a['stroke-width']||1.75);c.stroke(p)
      }
      c.restore()
    }
    c.restore()
  };
  c.fillStyle='#0c151c';c.fillRect(0,0,total,height);
  c.save();c.translate(0,86);c.drawImage(back,0,0,w,h);
  let fade=c.createLinearGradient(913,0,w,0);fade.addColorStop(0,'#0c151c00');fade.addColorStop(1,'#0c151c');
  c.fillStyle=fade;c.fillRect(913,0,w-913,h);
  c.drawImage(surface,0,0,w,h);
  if(selected<0){
  c.save();c.translate(171,116);c.rotate(-.414);
  text(0,4,'הים התיכון',19,500,'#90b2bc','center','LapidSans');
  c.restore();
  const anchors=[[702,58],[901,344],[322,153],[576,536],[116,282]];
  m.projected.forEach(([x,y],i)=>{
    let [ex,ey]=anchors[i],dir=(i%2===0?-1:1),color=missing[i]?'#99aab1':heatColor(values[i]),align=dir>0?'left':'right';
    c.save();
    c.shadowColor='#081421';c.shadowBlur=3;
    c.beginPath();c.moveTo(x,y);c.lineTo(ex-dir*(i===4?22:39),ey);c.lineTo(ex,ey);
    c.strokeStyle='#e7f1eed1';c.lineWidth=1.05;c.stroke();
    dot(ex,ey,2,color);
    dot(x,y,8,'#0a172acb',1.38,'#f7fcfe');dot(x,y,3.5,color);c.restore();
    let tx=ex+dir*12;
    text(tx,ey-6,names[i],22,700,'#f7fbff',align,'LapidSans');
    text(tx,ey+24,missing[i]?'—':measure(values[i]),25,600,color,align)
  });
  }else{
    const chosen=s.cell,filter=t=>t.peak&&(t.count||t.j===chosen);
    if(m.demoFacets){
      const pins=s.cells[selected].map((t,j)=>({...t,j})).filter(filter);
      for(const {j,peak} of pins){
        const [x,y]=m.facetCenters[j],col=heatColor(abs(peak));
        box(x-36,y-16,72,32,16,'#0c181efe',j===chosen?'#ffffff':col);
        dot(x-23,y,4,col);
        text(x+6,y+5,sign(peak.deviation),15,600,'#ffffff','center')
      }
      box(34,27,232,44,14,'#0a1b22ec','#b3f4d233');
      text(150,55,chosen<0?'חלוקה למקטעי הדגמה':cellLabel(chosen)+' · חלוקת הדגמה',17,600,'#d1edeb','center','LapidSans')
    }
    box(765,605,282,93,15,'#0a171dee','#b3f4d225')
  }
  let lx=785,ly=630,lw=241;
  text(lx+lw,ly,'החריגה המרבית מהשגרה',18,500,'#e2e8e7','right','LapidSans');
  let gradient=c.createLinearGradient(lx,0,lx+lw,0);
  HEAT_RAMP.forEach(([v,...col])=>gradient.addColorStop(v/100,'rgb('+col.join(',')+')'));
  box(lx,ly+15,lw,6,3,gradient);
  for(let i=0;i<=2;i++)text(lx+i*lw/2,ly+43,(i*50)+'%'+(i===2&&values.some(v=>v>100)?'+':''),14,500,'#b7c8ca',i===0?'left':i===2?'right':'center');
  c.restore();
  box(0,0,total,86,0,'#101c23');box(0,85,total,1,0,'#bfd8d519');
  text(total-82,40,'הלפיד · '+(s.area>=0?NAMES[s.area]:'רצועת עזה')+(s.cat>=0?' · '+s.data.categories[s.cat]:''),27,700,'#f3f8f7','right','LapidSans');
  text(total-82,65,sample+' · '+day(s.end)+'  '+clock(s.end),15,400,'#adbdc0','right','LapidSans');
  c.save();c.translate(total-69,18);c.scale(.97,.97);
  c.fillStyle='#ffa462';c.fill(new Path2D('M23 1C32 6 35 13 31 20C35 19 37 15 37 13C43 21 38 30 30 31H18C5 26 11 15 17 10C16 15 17 18 19 19C17 12 25 8 23 1Z'));
  c.fillStyle='#aff4df';c.fill(new Path2D('M13 32.5H35L31 36.5H17ZM18.8 38.5H29.3L26 46H22Z'));c.restore();
  c.font='500 17px LapidSans, Inter';
  let plate=c.measureText(subtitle).width+70;
  box(34,20,plate,46,14,'#1a282e','#afcfcc35');
  text(34+plate-50,49,subtitle,17,500,'#e5f2ed','right','LapidSans');
  glyph('Clock3',34+plate-26,43,'#a7ead7',22);
  const list=getVisible(),rows=list.slice(0,6),start=1091,wide=338;
  c.save();c.translate(start,116);box(0,0,wide,Math.max(207,179+rows.length*81+(list.length>6?37:0)),21,'#17232bf9','#b4c6c832');
  text(wide-21,40,'התרעות',24,700,'#f2f7f5','right','LapidSans');
  const count=String(list.length),delta=20+count.length*10;
  c.font='700 24px LapidSans';let tx=wide-32-c.measureText('התרעות').width-delta;
  box(tx,18,delta,27,9,'#ddfffa12');text(tx+.5*delta,37,count,15,600,'#c7dfdb','center');
  if(list.length){
    const model=trendData(s.cat,s.area,null,s.cell),ch=77,cw=wide-42,shape=trendShape(model,cw,ch,true,'export');
    const {x,y,line,ribbons,bandTop,bandBottom}=shape;
    c.save();c.translate(21,59);box(6,bandTop,cw-12,bandBottom-bandTop,0,'#7fe7c816');
    if(line){
      const curve=new Path2D(line),fill=new Path2D(ribbons);
      c.strokeStyle='#91daca';c.lineWidth=1.7;c.stroke(curve);
      c.save();c.beginPath();c.rect(0,0,cw,bandTop);c.rect(0,bandBottom,cw,ch-bandBottom);c.clip();
      let g=c.createLinearGradient(0,0,0,ch);g.addColorStop(0,'#ff99666e');g.addColorStop(1,'#ff996602');c.fillStyle=g;c.fill(fill);
      c.strokeStyle='#ffb27e';c.stroke(curve);c.restore()
    }
    for(let e of list){
      const col=heatColor(abs(e));
      if(!line){c.beginPath();c.moveTo(x(e.ts),y(0));c.lineTo(x(e.ts),y(e.deviation));c.strokeStyle=col;c.lineWidth=1.45;c.stroke()}
      dot(x(e.ts),y(e.deviation),3.6,col,1.2,'#101c23')
    }
    c.restore();
    text(22,155,clock(s.start),13,400,'#9fb4b6');text(wide-22,155,clock(s.end),13,400,'#9fb4b6','right');
  }else text(wide*.5,119,'לא נרשמו התרעות בזמן שנבחר',17,400,'#b5c2c5','center','LapidSans');
  rows.forEach((e,i)=>{
    const y=170+i*81,col=heatColor(abs(e));
    box(21,y,wide-42,1,0,'#d2e2df19');
    c.save();c.globalAlpha=.11;box(wide-61,y+20,41,41,13,col);c.globalAlpha=.16;box(wide-61,y+20,41,41,13,'#00000000',col);c.restore();
    if(icons.has(e.cat))c.drawImage(icons.get(e.cat),wide-60,y+21,39,39);
    else glyph(groupIcon(e.cat),wide-40.5,y+40.5,col,24);
    text(wide-73,y+36,e.region+(selected>=0&&e.cell>=0?' · '+cellLabel(e.cell):''),17,600,'#f2f6f6','right','LapidSans',wide-172);
    text(wide-73,y+59,e.title,15,400,'#b4c4c5','right','LapidSans',wide-185);
    text(21,y+36,sign(e.deviation),17,600,col);
    text(21,y+59,clock(e.ts),14,400,'#a1b2b7')
  });
  if(list.length>6)text(wide-21,170+rows.length*81+22,'מוצגות שש ההתרעות האחרונות',14,400,'#b6c3c7','right','LapidSans');
  c.restore();
  box(0,826,total,1,0,'#9fc7c125');
  text(total-35,856,'גבולות מנהליים',14,400,'#92a9ae','right','LapidSans');
  text(total-143,856,'OCHA / HDX',13,500,'#8fabaf','right');
  text(34,856,'Mapzen   ·   EOxCloudless by EOX IT Services GmbH, modified Copernicus Sentinel data 2016 & 2017',12,400,'#8fabaf');
  return canvas
}
