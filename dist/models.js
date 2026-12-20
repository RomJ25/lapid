/* Transport adapters and display metadata. No fitting or scoring runs here.
   Add named algorithms to methods. New methods can always send their own
   label and optional precomputed probability masses. See README.md. */
const LapidModel=(()=>{
  const methods=new Map([
    ['negative_binomial',{label:'בינומית שלילית',axis:'מספר תצפיות'}],
    ['deviation',{label:'חריגה מהשגרה',axis:'ערך'}]
  ]);
  const adapters=new Map([
    ['series-v1',raw=>{
      const categories=[],graphs=[],events=[],samples=[];
      if(!Array.isArray(raw.series))throw Error('חסרה רשימת סדרות.');
      for(const {id,category,label,region,algorithm,points} of raw.series){
        if(!categories.includes(category))categories.push(category);
        graphs.push({id,category,label,region,algorithm});
        if(!Array.isArray(points))throw Error('יש לצרף דגימות לכל סדרה.');
        for(const p of points){
          if(p.event!=null&&typeof p.event!=='boolean')throw Error('בשדה event יש לציין true או false.');
          (p.event?events:samples).push({...p,category,graphId:id})
        }
      }
      return {end:raw.end,routineBand:raw.routineBand,partitions:raw.partitions,categories,graphs,events,samples}
    }]
  ]);
  function normalize(d){
    if(!d||typeof d!=='object')throw Error('נדרש קובץ נתונים.');
    if(d.format==null||d.format==='flat-v1')return d;
    const adapt=adapters.get(d.format);
    if(!adapt)throw Error('מבנה הנתונים אינו מוכר. אפשר להשתמש בתבנית המצורפת.');
    return adapt(d)
  }
  function cleanGraphs(d,check,str){
    const ids=new Map();
    check(Array.isArray(d.graphs??[])&&(d.graphs?.length||0)<=1500,'אפשר לצרף עד 1,500 גרפים.');
    const graphs=(d.graphs||[]).map((g,i)=>{
      const prefix='גרף '+(i+1)+' — ';
      check(g&&str(g.id,80)&&!ids.has(g.id)&&str(g.label,70)&&d.categories.includes(g.category),prefix+'נדרשים מזהה ייחודי, שם וקטגוריה קיימת.');
      const a=typeof g.algorithm==='string'?{id:g.algorithm}:g.algorithm??{id:'deviation'};
      check(str(a.id,64)&&(a.label==null||str(a.label,64))&&(a.axis==null||str(a.axis,36)),prefix+'יש לבדוק את שם המודל.');
      const defaults=methods.get(a.id);
      const algorithm={id:a.id,label:a.label||defaults?.label||a.id,axis:a.axis||defaults?.axis||'ערך'};
      const bins=a.bins??[];
      check(Array.isArray(bins)&&bins.length<=256,prefix+'התפלגות יכולה לכלול עד 256 ערכים.');
      if(bins.length){
        algorithm.bins=bins.map((b,k)=>{
          check(b&&Number.isFinite(b.x)&&Math.abs(b.x)<=1e9&&(!k||b.x>bins[k-1].x)&&Number.isFinite(b.p)&&b.p>=0&&b.p<=1,prefix+'ערכי ההתפלגות צריכים לעלות וההסתברויות צריכות להיות בין 0 ל־1.');
          return {x:b.x,p:b.p}
        });
        const total=bins.reduce((n,b)=>n+b.p,0);
        check(total>0&&total<=1.001,prefix+'סכום ההסתברויות צריך להיות חיובי ולכל היותר 1.')
      }
      const graph={id:g.id,label:g.label,category:g.category,algorithm};
      if(g.region!=null){
        const name=NAMES[LEGACY_NAMES.indexOf(g.region)]||g.region;
        check(NAMES.includes(name),prefix+'שם המחוז אינו מוכר.');
        graph.region=name
      }
      ids.set(g.id,graph);
      return graph
    });
    return {graphs,ids}
  }
  // This optional hierarchy is a non-georeferenced, civilian name index.
  // It never changes a district's values, region assignments or alerts.
  function cleanPartitions(data,names,check,str){
    if(data==null)return;
    check(typeof data==='object'&&!Array.isArray(data),'נדרשת חלוקה לפי שמות המחוזות.');
    const result={};
    let total=0;
    const level=(items,depth)=>{
      check(Array.isArray(items)&&items.length<=120&&depth<=3,'אפשר לחלק כל רשימה לעד 120 שמות, בשלוש רמות לכל היותר.');
      const seen=new Set();
      return items.map(raw=>{
        const row=typeof raw==='string'?{name:raw}:raw;
        check(++total<=1200&&row&&str(row.name,55)&&!seen.has(row.name.trim()),'בחלוקה יש להשתמש בשמות ייחודיים. אפשר להוסיף עד 1,200 שמות.');
        check(!('geometry' in row||'coordinates' in row||'polygon' in row||'bounds' in row),'תרשים השמות מקבל שמות ומשקלים יחסיים בלבד.');
        const name=row.name.trim();seen.add(name);
        const item={name};
        if(row.weight!==undefined){
          check(Number.isFinite(row.weight)&&row.weight>=1&&row.weight<=10,'משקל התצוגה של כל שם צריך להיות בין 1 ל־10.');
          item.weight=row.weight
        }
        if(row.children!=null&&(!Array.isArray(row.children)||row.children.length))item.children=level(row.children,depth+1);
        return item
      })
    };
    for(const [name,parts] of Object.entries(data)){
      check(names.includes(name),'שם המחוז בחלוקה אינו תואם לתבנית.');
      result[name]=level(parts,1)
    }
    return result
  }
  // Demo-only ordinal cells are not places or user-provided geography.
  // Counts may differ by district. An integer in [1,64] is supported.
  const demoCounts=[20,20,20,20,20];
  const demoShapes=demoCounts.map(()=>'soft');
  // Presets only. A layout switches to built-in measurements and never reads
  // geometry, local place names, events or measurements from this file.
  function parseDemo(layout,names){
    if(!layout||layout.format!=='demo-layout-v1'||!layout.districts||
      typeof layout.districts!=='object'||Array.isArray(layout.districts)||
      Object.keys(layout).some(k=>!['districts','format'].includes(k)))throw Error('יש לבחור קובץ חלוקת הדגמה תקין.');
    const values=Object.entries(layout.districts);
    if(!values.length)throw Error('נדרשת הגדרה של מחוז אחד לפחות.');
    const districts={};
    for(const [key,row] of values){
      if(!names.includes(key)||!row||!Number.isInteger(row.count)||row.count<1||row.count>64||
        !['soft','straight'].includes(row.shape??'soft')||Object.keys(row).some(k=>!['count','shape'].includes(k)))
        throw Error('לכל מחוז יש להגדיר 1 עד 64 מקטעי הדגמה וסגנון קו תקין.');
      districts[key]={count:row.count,shape:row.shape??'soft'}
    }
    return {format:'demo-layout-v1',districts}
  }
  function setDemo(layout,names){
    const rules=layout?parseDemo(layout,names).districts:{};
    names.forEach((name,i)=>{
      demoCounts[i]=rules[name]?.count??20;
      demoShapes[i]=rules[name]?.shape??'soft'
    })
  }
  const demoCellName=j=>'מקטע '+String(j+1).padStart(2,'0');
  const ordinals=new Map();
  function sample(data){
    const bins=[.0625,.125,.15625,.15625,.13671875,.109375,.08203125,.05859375,.0402832,.02685547,.01745605,.0111084,.00694275,.00427246,.00259399,.0015564,.00092411,.00054359,.0003171,.00018358,.00010556].map((p,x)=>({x,p}));
    const algorithm={id:'negative_binomial',bins};
    data.graphs=[];ordinals.clear();
    const dense=demoCounts.reduce((v,n)=>v+n,0)*data.categories.length<900;
    const end=Date.parse(data.end),time=m=>new Date(end-m*60000).toISOString();
    data.categories.forEach((category,c)=>{
      let serial=0;
      NAMES.forEach((region,r)=>{
        const count=demoCounts[r];
        if(!Number.isInteger(count)||count<1||count>64)throw Error('מספר מקטעי ההדגמה בכל מחוז צריך להיות בין 1 ל־64.');
        const events=data.events.filter(e=>e.region===region&&e.category===category);
        const peaks=events.map((e,k)=>({e,m:(end-Date.parse(e.time))/60000,j:(r*7+k*11+c*3+4)%count}));
        for(let j=0;j<count;j++){
          const id='g'+(c+1)+'-'+(++serial),label=region+' · '+demoCellName(j);
          ordinals.set(id,j);
          data.graphs.push({id,label,category,region,algorithm:c===0?algorithm:{id:'deviation'}});
          const slot=new Set();
          for(let m=1440;m>=0;m-=30)slot.add(m);
          if(dense)for(let m=180;m>=0;m-=6)slot.add(m);
          for(const p of peaks){
            if(p.j===j){
              p.e.graphId=id;
              if(!c)p.e.observed=Math.min(20,Math.round(4+p.e.deviation/7));
              for(let d=-16;d<=16;d+=2)if(p.m+d>=0&&p.m+d<=1440)slot.add(p.m+d)
            }
            // Synthetic sample-only observations may exceed the routine band.
            // Only rows explicitly present in events can raise the badge count.
            slot.add(p.m)
          }
          const phase=(serial*17+c*13)*.23;
          for(const m of slot){
            if(peaks.some(p=>p.j===j&&p.m===m))continue;
            let value=4.7*Math.sin(m*.077+phase)+3.9*Math.cos(m*.115+phase*.27);
            for(const p of peaks){
              const delta=m-p.m,weight=Math.exp(-.95*(delta/(delta>0?5:7))**2);
              const fraction=p.j===j?1:.16+.63*(.5+.5*Math.cos(j*.93+c*1.7+r*2.2+p.m*.013));
              value=value*(1-weight)+p.e.deviation*weight*fraction
            }
            data.samples.push({time:time(m),category,graphId:id,deviation:+value.toFixed(1)})
          }
        }
      })
    });
    return data
  }
  return {parseDemo,setDemo,demoShapes,demoCounts,demoCellName,ordinals,normalize,cleanGraphs,cleanPartitions,sample,methods,adapters}
})();
