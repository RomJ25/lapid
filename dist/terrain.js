/* Two-point perspective. The depth and region ID buffers use the same height samples as the visible terrain. */
const HEAT_RAMP=[[0,115,187,220],[20,79,205,221],[35,110,211,183],[52,231,213,132],[66,255,184,101],[78,255,146,91],[94,255,106,97],[100,255,89,88]];
function rgbFor(p,ramp=HEAT_RAMP){
   p=clamp(p,0,100);let i=1;while(i<ramp.length-1 && p>ramp[i][0])i++;
  let a=ramp[i-1],b=ramp[i],f=Math.max(0,Math.min(1,(p-a[0])/(b[0]-a[0])));
  return a.slice(1).map((x,j)=>Math.round(x+(b[j+1]-x)*f))
}
const heatColor=p=>'rgb('+rgbFor(p).join(',')+')';
const clamp=(x,l,h)=>Math.max(l,Math.min(h,x));
const lerp=(a,b,t)=>a+(b-a)*t;
const {W:TW,H:TH,perimeter:coast,rings:borders,centers:pins}=window.TOPO;
const worldStep=(ring)=>{
  const a=[];
  for(let i=1;i<ring.length;i++){
    const [x,y]=ring[i-1],[u,v]=ring[i], n=Math.ceil(Math.hypot(x-u,y-v)/3);
    for(let j=0;j<n;j++)a.push([lerp(x,u,j/n),lerp(y,v,j/n)])
  }
  return a
}
const outer=worldStep(coast),shapes=borders.map(worldStep);
const TWO_PI=Math.PI*2;
class Relief {
  constructor(canvas) {
    this.canvas=canvas;
    this.options={colors:true,labels:true,borders:true};
    this.values=[74,92,37,57,18];
    this.pitch=.717;this.rotation=0;this.zoom=1;this.shift=[0,0];this.selected=-1;
    this.lut=new Uint32Array(6*65536);this.cachedValues='';this.ready=false;
  }
  async load(){
    const c=document.createElement('canvas'),ctx=c.getContext('2d',{willReadFrequently:true});
    const imgs=await Promise.all(['relief.png','surface.jpg','regions.png','coast.jpg'].map(async url=>{
      const img=new Image();img.src=url;await img.decode();return img
    }));
    imgs.forEach((img,index)=>{
      let w=c.width=img.width,h=c.height=img.height;
      ctx.drawImage(img,0,0);
      const arr=ctx.getImageData(0,0,w,h).data, n=w*h;
      if(index===3){this.far=new Uint32Array(arr.buffer);return}
      if(index===1){
        this.natural=new Uint32Array(arr.buffer);
        this.colorKey=new Uint16Array(n);
        for(let i=0,j=0;i<n;i++,j+=4)this.colorKey[i]=(arr[j]>>3)<<11|(arr[j+1]>>2)<<5|(arr[j+2]>>3);
      }else{
        const raw=new Uint8Array(n);
        if(!index){for(let i=0;i<n;i++)raw[i]=arr[i*4];this.height=raw}
        else{for(let i=0;i<n;i++)raw[i]=Math.round(arr[i*4]/40);this.land=raw}
      }
    });
    c.width=c.height=1;this.ready=true
  }
  colorTable(){
    const key=[...this.values,this.selected,...(this.empty||[])].join(':');
    if(key===this.cachedValues||!this.options.colors)return;
    this.cachedValues=key;
    // A constant glaze per district: retain natural chroma and shaded relief.
    for(let i=0;i<5;i++){
      const v=clamp(this.values[i],0,100),dim=this.selected>=0&&this.selected!==i;
      const miss=this.empty?.[i], [r,g,b]=rgbFor(v), strength=miss?0:.51+.00135*v;
      const f=dim?.64:miss?.72:1;
      let red=(r-172)*.0091,green=(g-180)*.0072,blue=(b-155)*.0078;
      for(let j=0;j<65536;j++){
        const R=(j>>11)*8+4,G=(j>>5&63)*4+2,B=(j&31)*8+4;
        const lum=.29*R+.58*G+.13*B;
        const chroma=miss?.14:.63;
        const amount=strength*(lum*.72+24)*Math.min(1,(294-lum)/115);
        const rr=clamp((lum+(R-lum)*chroma+amount*red)*f+4,0,255);
        const gg=clamp((lum+(G-lum)*chroma+amount*green)*f+4,0,255);
        const bb=clamp((lum+(B-lum)*chroma+amount*blue)*f+6,0,255);
        this.lut[(i+1)<<16|j]=0xff000000|bb<<16|gg<<8|rr|0
      }
    }
  }
  camera(w,h){
    const ratio=w/h,narrow=w<560;
    const rot=clamp(.238+(ratio-1.43)*.57,-.42,.65)+this.rotation;
    const co=Math.cos(rot),si=Math.sin(rot),tilt=clamp(this.pitch-.06+(narrow?.16:0),.32,.986);
    const dz=Math.sqrt(1-tilt*tilt),lens=dz/4640,cx=1125,cy=1370,bed=41,exag=.298;
    const rise=this.selected>=0?46:0;
    let x1=1e8,x2=-1e8,y1=1e8,y2=-1e8;
    for(let [x,y] of coast){
      let u=(x-cx)*co-(y-cy)*si,v=(y-cy)*co+(x-cx)*si,m=1/(1-v*lens);
      x1=Math.min(u*m,x1);x2=Math.max(u*m,x2);
      y1=Math.min((v*tilt-dz*(bed+30))*m,y1);y2=Math.max(v*tilt*m,y2)
    }
    const padding=narrow?Math.min(67,.128*h):Math.min(76,.093*h);
    const scale=Math.min((narrow?.795:clamp(.87+(1.46-ratio)*.018,.81,.89))*w/(x2-x1),(h-2*padding)/(y2-y1))*this.zoom;
    const dx=w*.50-(x2+x1)*.5*scale+this.shift[0],dy=h*(narrow?.473:.48)-(y2+y1)*.5*scale+this.shift[1];
    const surface=([x,y],base=false,index=-1)=>{
      let u=(x-cx)*co-(y-cy)*si,v=(y-cy)*co+(x-cx)*si,m=scale/(1-v*lens);
      let z=base?0:bed+this.height[(y|0)*TW+(x|0)]*exag+(index===this.selected&&index>=0?rise:0);
      return [dx+u*m,dy+(v*tilt-z*dz)*m]
    };
    return {w,h,co,si,rot,tilt,dz,dx,dy,scale,cx,cy,bed,exag,rise,lens,x1,x2,y1,y2,surface,depth:scale*bed*dz}
  }
  render(w,h,fast=false){
    if(!this.ready||w<2||h<2)return;
    this.colorTable();
    const cam=this.cam=this.camera(w,h),{co,si,tilt,dz,dx,dy,scale,cx,cy,bed,exag,rise,lens,x1,x2,y1,y2,surface,depth}=cam;
    const dpr=this.print?2:fast?Math.min(1.24,(this.flying?870:1100)/w,840/h):Math.min(2.5,Math.max(1.85,window.devicePixelRatio||1),3000/w,2300/h);
    const can=this.canvas,c=can.getContext('2d'),W=Math.ceil(w*dpr),H=Math.ceil(h*dpr);
    if(can.width!==W||can.height!==H){can.width=W;can.height=H}
    else{c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,W,H)}
    c.setTransform(dpr,0,0,dpr,0,0);
    const path=(pts,base=false,i=-1)=>{
      let p=new Path2D();
      for(let pt of pts){let [x,y]=surface(pt,base,i);p.lineTo(x,y)}
      p.closePath();return p
    };
    const rim=path(fast?coast:outer),base=path(coast,true);
    this.rim=rim;this.regions=(fast?borders:shapes).map((s,i)=>path(s,false,i));
    this.projected=pins.map((p,i)=>surface(p,false,i));
    const stroke=(p,col,l,blur=0,sc=col)=>{
      c.lineJoin='round';c.strokeStyle=col;c.lineWidth=l;c.shadowColor=sc;
      c.shadowBlur=blur*dpr;c.stroke(p);c.shadowBlur=0
    }
    // Sun at upper left. Diffuse occlusion and a tight contact shadow on the ground.
    c.save();
    if(!fast){
      c.translate(depth*.62,depth*.60);c.shadowColor='#020813bb';c.shadowBlur=depth*dpr*1.8;
      c.fillStyle='#070e12ab';c.fill(base);
      c.translate(-depth*.55,-depth*.48);c.shadowColor='#01090ded';c.shadowBlur=6*dpr;c.fill(base)
    }else{c.translate(2,4);c.fillStyle='#040c1390';c.fill(base)}
    c.restore();
    const q=dpr*scale,px=dpr*dx,py=dpr*dy;
    const l=Math.max(0,Math.floor(px+x1*q)-3),right=Math.min(W,Math.ceil(px+x2*q)+3),
          t=Math.max(0,Math.floor(py+(y1-dz*(140+rise))*q)-2),bottom=Math.min(H,Math.ceil(py+y2*q)+3);
    const bw=right-l,bh=bottom-t;
    if(bw<=0||bh<=0){this.hit=null;return}
    const img=c.createImageData(bw,bh),data=new Uint32Array(img.data.buffer),ids=new Uint8Array(bw*bh);
    const facets=this.options.colors&&this.selected>=0?this.demoFacets:null;
    const cells=facets?new Uint8Array(bw*bh):null;
    this.hit={l,t,bw,bh,ids,dpr,cells};
    this.facetCenters=facets?facets.grid.sites.map(p=>surface(p,false,this.selected)):null;
    const {height,land,colorKey,lut,natural}=this,useColor=this.options.colors;
    const step=fast?1:Math.min(.84,Math.max(.45,q*.75)),sel=this.selected+1;
    let prev=new Int32Array(bw),was=new Uint8Array(bw),grain=new Float32Array(bw);
    for(let i=0;i<bw;i++)grain[i]=Math.sin(i*.179)*.058+Math.cos(i*.63)*.049+Math.sin(i*3.921)*.043;
    const first=Math.max(t,py+(y1-5)*q)-t, end=Math.min(py+y2*q+4,H+q*dz*(bed+exag*255+rise)*1.45)-t;
    // Scan the ground plane from back to front. Each row has its own vanishing scale.
    for(let j=first;j<=end+step;j+=step){
      const screenV=(j+t-py)/q,m=tilt+screenV*lens;
      if(m<=0)continue;
      const v=screenV/m,inc=m===0?0:tilt/(q*m),u=(l+.5-px)*inc;
      let x=cx+u*co+v*si,y=cy-u*si+v*co;
      const z=q*dz*m/tilt,xstep=inc*co,ystep=-inc*si;
      for(let i=0;i<bw;i++,x+=xstep,y+=ystep){
        const a=(y|0)*TW+(x|0),id=x>=0&&x<TW&&y>=0&&y<TH&&j<=end?land[a]:0,last=was[i];
        if(!id&&!last)continue;
        const yy=id?Math.floor(j-z*(bed+height[a]*exag+(id===sel?rise:0))):Math.floor(j);
        const prevY=prev[i];was[i]=id;prev[i]=yy;
        if(last&&last!==id&&yy>prevY+1){
          let span=yy-prevY;
          for(let sy=Math.max(0,prevY+1);sy<=yy&&sy<bh;sy++){
            let f=(sy-prevY)/span,idx=sy*bw+i;
            // Stratified cut face with an occlusion falloff; no emissive border.
            const band=sy*.58-yy*.49+Math.sin(i*.013)+.48*Math.sin(i*.066);
            const lum=(.28+.61*(1-f)+.068*Math.cos(band)+.064*Math.cos(band*.29)+grain[i]*.71+.063*Math.sin(band*3.19+i*2.53))*(f>.90?.76:1);
            data[idx]=0xff000000|((13+46*lum)<<16)|((12+52*lum)<<8)|(10+59*lum)|0;ids[idx]=last
          }
        }
        if(!id||yy<0)continue;
        let col=useColor?lut[id<<16|colorKey[a]]:natural[a];
        let patch=0;
        if(facets&&id===sel){
          const grid=facets.grid,raw=colorKey[a];
          patch=grid.mask[((y|0)-grid.top)*grid.w+(x|0)-grid.left]||1;
          const index=(raw>>4&0xf00)|(raw>>3&0xf0)|(raw>>1&15);
          col=facets.palette[(patch<<12)|index]
        }
        for(let p=last===id?Math.max(0,Math.min(yy,prevY+1)):yy;p<=yy&&p<bh;p++){
          const k=p*bw+i;data[k]=col;ids[k]=id;if(cells)cells[k]=patch
        }
      }
    }
    if(cells){
      const emphasis=facets.chosen+1;
      for(let k=bw+1;k<cells.length;k++){
        const a=cells[k],b=cells[k-1],c=cells[k-bw];
        if(!a||(!(b&&b!==a)&&!(c&&c!==a)))continue;
        const strong=emphasis&&(a===emphasis||b===emphasis||c===emphasis);
        const color=strong?0xfffbffff:0xffd5e1dc;
        data[k]=color;
        if(strong||dpr>1.7){
          const side=b&&b!==a?k-1:k-bw;
          data[side]=strong?color:0xff6a7772
        }
      }
    }
    if(!this.buff)this.buff=document.createElement('canvas');
    let tmp=this.buff;if(tmp.width!==bw||tmp.height!==bh){tmp.width=bw;tmp.height=bh}
    tmp.getContext('2d').putImageData(img,0,0);
    c.setTransform(1,0,0,1,0,0);c.drawImage(tmp,l,t);c.setTransform(dpr,0,0,dpr,0,0);
    if(this.options.borders&&useColor){
      c.save();
      if(this.selected>=0){
        const outside=new Path2D();outside.rect(0,0,w,h);outside.addPath(this.regions[this.selected]);
        c.clip(outside,'evenodd')
      }
      for(let p of this.regions)stroke(p,'#111a1d85',2.25);
      for(let p of this.regions)stroke(p,'#fff7e6f5',.96);
      c.restore();
      if(this.selected>=0)stroke(this.regions[this.selected],'#fffbed',1.85)
    }else stroke(rim,'#ffedd99e',.91);
    if(!fast&&this.selected<0){
      c.save();c.clip(rim);let sunlight=c.createLinearGradient(0,0,w*.34,h);
      sunlight.addColorStop(0,'#fff4da27');sunlight.addColorStop(.6,'#f9eac901');sunlight.addColorStop(1,'#0a172507');
      c.fillStyle=sunlight;c.fillRect(0,0,w,h);c.restore();
    }
  }
  cellAt(x,y){
    if(!this.hit?.cells)return -1;
    const {l,t,bw,bh,dpr,cells}=this.hit,u=Math.floor(x*dpr)-l,v=Math.floor(y*dpr)-t;
    return u<0||v<0||u>=bw||v>=bh?-1:cells[v*bw+u]-1
  }
  hitTest(x,y){
    if(!this.hit)return -1;
    let {l,t,bw,bh,ids,dpr}=this.hit,u=Math.floor(x*dpr)-l,v=Math.floor(y*dpr)-t;
    return u<0||v<0||u>=bw||v>=bh?-1:ids[v*bw+u]-1
  }
  background(el,fast=false){
    if(!this.cam||!this.far)return;
    const {w,h,dx,dy,co,si,scale,tilt,cx,cy,lens}=this.cam;
    const dpr=this.print?1.75:fast?.63:Math.min(1.45,1800/w,1490/h),W=Math.ceil(w*dpr),H=Math.ceil(h*dpr);
    const signature=[W,H,dx,dy,co,si,scale,tilt].join('|');
    if(el.dataset.a===signature)return;
    el.dataset.a=signature;
    if(el.width!==W||el.height!==H){el.width=W;el.height=H}
    const ctx=el.getContext('2d'),img=ctx.createImageData(W,H),surf=new Uint32Array(img.data.buffer),far=this.far;
    for(let j=0;j<H;j++){
      const v0=(j/dpr-dy)/scale,m=tilt+v0*lens,v=v0/m,inc=tilt/(scale*m),u=-dx*inc;
      let x=640+(cx+u*co+v*si)*.25,y=576+(cy-u*si+v*co)*.25;
      const xi=inc*co/(dpr*4),yi=-inc*si/(dpr*4);
      for(let i=j*W,k=0;k<W;k++,i++,x+=xi,y+=yi){
        if(x<0||y<0||x>=2047||y>=2047||m<=0){surf[i]=0xff231a12;continue}
        const off=(y|0)*2048+(x|0);
        if(fast){surf[i]=far[off];continue}
        const a=far[off],b=far[off+1],c=far[off+2048],d=far[off+2049],f=x-(x|0),g=y-(y|0);
        const u0=(1-f)*(1-g),u1=f*(1-g),u2=(1-f)*g,u3=f*g;
        const r=u0*(a&255)+u1*(b&255)+u2*(c&255)+u3*(d&255);
        const z=u0*(a>>8&255)+u1*(b>>8&255)+u2*(c>>8&255)+u3*(d>>8&255);
        const t=u0*(a>>16&255)+u1*(b>>16&255)+u2*(c>>16&255)+u3*(d>>16&255);
        surf[i]=0xff000000|t<<16|z<<8|r|0
      }
    }
    ctx.putImageData(img,0,0);
    const vign=ctx.createRadialGradient(w*dpr*.40,h*dpr*.425,0,w*dpr*.40,h*dpr*.425,Math.max(W,H)*.76);
    vign.addColorStop(0,'#19253206');vign.addColorStop(.45,'#101c2624');vign.addColorStop(.79,'#0b141fbf');vign.addColorStop(1,'#0a1219ff');
    ctx.fillStyle=vign;ctx.fillRect(0,0,W,H)
  }
}

/* Synthetic display facets. Generated solely from the artwork's district mask.
   There is no input for coordinates, named neighbourhoods or external cell data.
   A small raster and a few relaxation steps keep the tiles even at the coast. */
function illustrationCells(scene,area,count,style='soft'){
  if(!scene.patchCache)scene.patchCache=new Map();
  const key=area+'/'+count+'/'+style;
  if(scene.patchCache.has(key))return scene.patchCache.get(key);
  const ring=borders[area],xs=ring.map(p=>p[0]),ys=ring.map(p=>p[1]);
  const left=Math.floor(Math.min(...xs))-8,top=Math.floor(Math.min(...ys))-8;
  const w=Math.ceil(Math.max(...xs))-left+9,h=Math.ceil(Math.max(...ys))-top+9;
  const samples=[];
  for(let y=1;y<h;y+=5)for(let x=1;x<w;x+=5){
    if(scene.land[(y+top)*TW+x+left]===area+1)samples.push([x,y])
  }
  const sites=Array.from({length:count},(_,i)=>[...samples[Math.floor((((i+1)*.61803399)%1)*samples.length)]]);
  function closest(x,y){
    let best=Infinity,j=0;
    for(let k=0;k<count;k++){
      const a=sites[k],dx=x-a[0],dy=y-a[1],q=dx*dx+dy*dy;
      if(q<best){best=q;j=k}
    }
    return j
  }
  for(let pass=0;pass<10;pass++){
    const sums=sites.map(()=>[0,0,0]);
    for(const [x,y] of samples){
      const sum=sums[closest(x,y)];sum[0]+=x;sum[1]+=y;sum[2]++
    }
    sums.forEach(([x,y,n],i)=>{if(n)sites[i]=[x/n,y/n]})
  }
  sites.sort((a,b)=>Math.floor(a[1]/120)-Math.floor(b[1]/120)||b[0]-a[0]);
  const mask=new Uint8Array(w*h);
  // A stable, shallow bend breaks up perfectly straight synthetic edges.
  const bendX=Array.from({length:h},(_,n)=>4*Math.sin(n*.046)+2*Math.sin(n*.092));
  const bendY=Array.from({length:w},(_,n)=>5*Math.cos(n*.033)+1.5*Math.sin(n*.133));
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    mask[y*w+x]=1+(style==='straight'?closest(x,y):closest(x+bendX[y],y+bendY[x]))
  }
  const result={mask,w,left,top,sites:sites.map(([x,y])=>[left+x,top+y])};
  scene.patchCache.set(key,result);
  return result
}
function facetColors(items,chosen){
  const palette=new Uint32Array((items.length+1)*4096);
  for(let i=0;i<items.length;i++){
    const peak=items[i].peak,amount=peak?Math.abs(peak.deviation):0;
    const tint=rgbFor(amount),desat=peak? .36:.04,focus=chosen<0?1:chosen===i?1.115:.72;
    for(let n=0;n<4096;n++){
      const r=(n>>8)*16+8,g=(n>>4&15)*16+8,b=(n&15)*16+8;
      const lum=.28*r+.58*g+.14*b;
      const mix=peak? .64:.02;
      const light=(.18+.82*(lum/180));
      const paint=(v,c)=>clamp(((lum+(v-lum)*desat)*(1-mix)+tint[c]*light*mix)*focus+2,0,255)|0;
      palette[(i+1)*4096+n]=(0xff000000|paint(b,2)<<16|paint(g,1)<<8|paint(r,0))
    }
  }
  return palette
}
