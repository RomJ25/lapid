/* All readings are synthetic. Dates are absolute ISO 8601 instants.
   The visualization consumes deviations supplied by the dataset. */
const LEGACY_NAMES=['North Gaza','Gaza','Deir al-Balah','Khan Younis','Rafah'];
const NAMES=['צפון הרצועה','עזה','דיר אל־בלח','ח׳אן יונס','רפיח'];
const GROUPICONS=['Amount','Rhythm','Elapsed','Level','Waves','Aperture','Layers2','ChartColumn','Orbit','ChartScatter','Shapes','LayoutGrid'];
const DEMO_GROUPS=['כחול','סגול','ירוק','תכלת'];
const groupIcon=i=>GROUPICONS[i%GROUPICONS.length];
const DEMO_TITLES=['עלייה בהיקף הפעילות','עלייה בתדירות','התארכות משך האירוע','עוצמה גבוהה מהרגיל'];
const DEMO_NOTES=[
  'מספר האירועים היה גבוה מהממוצע לשעה זו.',
  'הזמן בין אירוע לאירוע התקצר בהשוואה לשעות דומות.',
  'האירוע נמשך זמן רב יותר מאירועים דומים.',
  'העוצמה שנמדדה גבוהה מהטווח האופייני לשעה זו.'
];
const DEMO_ACTIONS=[
  'חפשו רשומות כפולות והשוו את מספר האירועים למדידה הבאה.',
  'ודאו שכל דיווח מייצג אירוע נפרד ובדקו אם המגמה נמשכת.',
  'ודאו ששעת הסיום נרשמה ושהמשך חושב נכון.',
  'בדקו את יחידות המדידה והשוו את הערך לדגימות הסמוכות.'
];
const minute=60000,hour=60*minute;
const STORE='strata.hebrew.2';
const epoch=s=>Date.parse(s);
const timeFormat=new Intl.DateTimeFormat('he-IL',{hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'Asia/Jerusalem'});
const dateFormat=new Intl.DateTimeFormat('he-IL',{day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Jerusalem'});
const day=t=>dateFormat.format(t),clock=t=>timeFormat.format(t);
const dur=mins=>{
  const m=mins%60,h=Math.floor(mins/60);
  const hs=h===1?'שעה':h===2?'שעתיים':h+' שעות';
  const ms=m===1?'דקה':m===2?'שתי דקות':m+' דקות';
  return h?(m?hs+' ו'+(m<=2?'':'־')+ms:hs):ms
};
const age=ts=>{
  const m=Math.max(0,Math.floor((state.end-ts)/minute));
  if(!m)return 'כעת';
  if(m===1)return 'לפני דקה';
  if(m===2)return 'לפני שתי דקות';
  if(m<60)return 'לפני '+m+' דק׳';
  return 'לפני '+dur(m)
};
const stamp=t=>new Date(t).toISOString();
const abs=e=>Math.abs(e.deviation);
const sign=v=>(v>0?'+':v<0?'−':'')+Math.round(Math.abs(v)*10)/10+'%';
const measure=v=>Math.round(Math.abs(v)*10)/10+'%';
const level=v=>v<=state.data.routineBand?'בטווח הרגיל':v>=80?'חריגה קיצונית':v>=60?'חריגה גבוהה':v>=35?'חריגה בינונית':'חריגה קלה';
const explanation=v=>v>0?'מעל הרגיל':v<0?'מתחת לרגיל':'ללא שינוי';
function makeDemo(){
  const until=Date.parse('2026-06-12T18:00:00Z');
  const rows=[
    [2,1,0,92],[16,0,1,74],[38,3,2,57],[57,2,3,37],[86,4,0,18],
    [134,1,1,81],[191,0,2,66],[230,3,0,79],[312,2,1,63],[337,1,0,77],
    [380,4,3,28],[402,2,0,49],[446,0,1,62],[493,3,2,74],[529,1,3,58],
    [595,4,0,34],[636,1,1,63],[694,0,0,81],[751,2,2,57],[786,4,3,23],
    [823,3,0,72],[876,0,1,59],[926,1,2,40],[987,2,0,32],[1028,4,1,25],
    [1090,3,3,52],[1113,0,2,74],[1183,1,1,80],[1232,3,0,64],[1293,2,1,42],
    [1332,0,0,41],[1346,1,3,32],[1358,3,1,47],[1379,2,0,30],[1417,4,2,19]
  ];
  const data={end:stamp(until),routineBand:10,categories:DEMO_GROUPS.slice(),events:[],samples:[]};
  for(const [ago,r,c,deviation] of rows){
    data.events.push({time:stamp(until-ago*minute),region:NAMES[r],category:data.categories[c],deviation,title:DEMO_TITLES[c],description:DEMO_NOTES[c],action:DEMO_ACTIONS[c]})
  }
  return validate(LapidModel.sample(data))
}
function validate(raw){
  const d=LapidModel.normalize(raw);
  function check(ok,msg){if(!ok)throw Error(msg)}
  const str=(s,n)=>typeof s==='string'&&s.trim()&&s.length<=n;
  const validTime=s=>str(s,40)&&/T.*(Z|[+-]\d\d:\d\d)$/i.test(s)&&Number.isFinite(epoch(s));
  check(d&&validTime(d.end),'נדרש מועד סיום תקין עם אזור זמן.');
  check(Array.isArray(d.categories)&&d.categories.length>=1&&d.categories.length<=48&&d.categories.every(s=>str(s,24))&&new Set(d.categories.map(s=>s.trim())).size===d.categories.length,'אפשר לבחור בין קטגוריה אחת ל־48 קטגוריות. יש לתת לכל קטגוריה שם ייחודי באורך של עד 24 תווים.');
  check(Array.isArray(d.events)&&d.events.length<=2500,'יש לצרף רשימת אירועים של עד 2,500 אירועים.');
  check(Array.isArray(d.samples||[])&&(d.samples||[]).length<=80000,'אפשר לצרף עד 80,000 דגימות.');
  check(d.events.length||d.samples?.length,'לא נמצאו אירועים או מדידות בקובץ.');
  const band=d.routineBand??10;
  check(typeof band==='number'&&band>=0&&band<=100,'טווח השגרה צריך להיות בין 0 ל־100 אחוזים.');
  const {graphs,ids}=LapidModel.cleanGraphs(d,check,str);
  const partitions=LapidModel.cleanPartitions(d.partitions,NAMES,check,str);
  const start=epoch(d.end)-24*hour;
  function row(x,i,event){
    const label=(event?'אירוע ':'דגימה ')+(i+1)+' — ';
    check(x&&validTime(x.time)&&epoch(x.time)>=start&&epoch(x.time)<=epoch(d.end),label+'השעה צריכה להיות ביממה שקדמה לסיום המדגם.');
    check(d.categories.includes(x.category),label+'הקטגוריה אינה ברשימה.');
    check(Number.isFinite(x.deviation)&&x.deviation>=-100&&x.deviation<=9999,label+'ערך החריגה חייב להיות מספר בין ‎−100% ל־9,999%.');
    const base={time:stamp(epoch(x.time)),category:x.category,deviation:+x.deviation.toFixed(1)};
    if(x.graphId!=null){
      check(ids.get(x.graphId)?.category===x.category,label+'יש לבחור גרף קיים מאותה קטגוריה.');
      base.graphId=x.graphId
    }
    if(x.observed!=null){
      check(Number.isFinite(x.observed)&&Math.abs(x.observed)<=1e9,label+'יש להזין ערך נצפה מספרי.');
      base.observed=x.observed
    }
    const district=ids.get(base.graphId)?.region;
    if(event||x.region!=null||district!=null){
      const region=NAMES[LEGACY_NAMES.indexOf(x.region)]||x.region||district;
      check(NAMES.includes(region),label+'שם המחוז אינו תואם לתבנית.');
      check(!district||region===district,label+'המחוז שונה מזה של הגרף.');
      base.region=region
    }
    if(!event)return base;
    for(const k of ['title','description','action'])check(!x[k]||str(x[k],k==='title'?70:800),label+'יש לבדוק את אורך התיאור.');
    return {...base,title:x.title||x.category,action:x.action||'',description:x.description||''}
  }
  return {graphs,partitions,end:stamp(epoch(d.end)),routineBand:+band.toFixed(1),categories:[...d.categories],events:d.events.map((x,i)=>row(x,i,true)),samples:(d.samples||[]).map((x,i)=>row(x,i,false))}
}
function initial(){
  try{
    const saved=JSON.parse(localStorage.getItem(STORE));
    if(saved?.demo){LapidModel.setDemo(saved.layout,NAMES);return {data:makeDemo(),kind:'demo',layout:saved.layout}}
    if(saved)return {data:validate(saved.data),kind:'import'};
    const legacy=JSON.parse(localStorage.getItem('strata.visual.1'));
    if(legacy?.kind==='import')return {data:validate(legacy.data),kind:'import'}
    if(legacy?.kind==='edit'){
      const d=validate(legacy.data);
      const old=['Volume','Frequency','Duration','Intensity'];
      const names=d.categories.map((x,i)=>x===old[i]?DEMO_GROUPS[i]:x);
      for(const e of [...d.events,...d.samples]){
        const c=d.categories.indexOf(e.category);
        e.category=names[c];
        if(e.title){e.title=e.deviation<0?'ירידה במדד '+names[c]:DEMO_TITLES[c];e.description='';e.action=DEMO_ACTIONS[c]}
      }
      d.categories=names;return {data:d,kind:'edit'}
    }
  }catch{}
  return {data:makeDemo(),kind:'demo'}
}
function asPoints(list,event){
  return list.map((x,i)=>{
    const g=state.graphs.get(x.graphId),region=x.region||g?.region;
    return {...x,region,ts:epoch(x.time),id:event?i:-1,area:NAMES.indexOf(region),cell:g?.cell??-1,cat:state.data.categories.indexOf(x.category)}
  })
}
const state={...initial(),mode:'geo',cat:-1,area:-1,cell:-1,focus:null,minutes:180};
function indexData(){
  const s=state,locations=new Map();
  // Infer a district for older series only if every explicit tag agrees.
  for(const row of [...s.data.events,...s.data.samples]){
    if(!row.graphId||!row.region)continue;
    if(!locations.has(row.graphId))locations.set(row.graphId,row.region);
    else if(locations.get(row.graphId)!==row.region)locations.set(row.graphId,null)
  }
  s.graphs=new Map((s.data.graphs||[]).map(g=>{
    const region=g.region||locations.get(g.id);
    const cell=s.kind==='demo'?LapidModel.ordinals.get(g.id)??-1:-1;
    return [g.id,{...g,region,area:NAMES.indexOf(region),cell}]
  }));
  s.cell=-1;s.graphId=null;s.chartView='time';s.launcher=false;
  s.atlas=null;s.orderCache=null;s.reordered=false;
  s.end=epoch(s.data.end);
  s.events=asPoints(s.data.events,true).sort((a,b)=>b.ts-a.ts);
  s.series=[...asPoints(s.data.samples,false),...s.events].sort((a,b)=>a.ts-b.ts)
}
function updateWindow(){
  const s=state;
  s.start=s.end-s.minutes*minute;
  s.now=s.end;
  s.window=s.events.filter(e=>e.ts>=s.start&&e.ts<=s.end);
  s.readings=s.series.filter(p=>p.ts>=s.start&&p.ts<=s.end);
  s.alerts=s.window.filter(e=>abs(e)>s.data.routineBand);
  updateScope()
}
function inDistrict(p){
  return (state.area<0||p.area===state.area)&&(state.cell<0||p.cell===state.cell)
}
function inCategory(p){return state.cat<0||p.cat===state.cat}
function updateScope(){
  const s=state;
  s.byRegion=NAMES.map(()=>[]);
  s.counts=s.data.categories.map(()=>0);
  s.latest=NAMES.map(()=>null);
  s.cells=LapidModel.demoCounts.map(n=>Array.from({length:n},()=>({peak:null,count:0})));
  s.filtered=[];
  for(const e of s.alerts){
    const match=inDistrict(e);
    if(match)s.counts[e.cat]++;
    if(!inCategory(e))continue;
    s.byRegion[e.area].push(e);
    if(e.cell>=0)s.cells[e.area][e.cell].count++;
    if(match)s.filtered.push(e)
  }
  for(const p of s.readings){
    if(p.area<0||!inCategory(p))continue;
    const prev=s.latest[p.area];
    if(!prev||abs(p)>=abs(prev))s.latest[p.area]=p;
    if(p.cell>=0){
      const item=s.cells[p.area][p.cell];
      if(!item.peak||abs(p)>=abs(item.peak))item.peak=p
    }
  }
  s.values=s.latest.map(e=>e?abs(e):0);
  if(!s.filtered.some(e=>e.id===s.focus))s.focus=null
}
function getVisible(){return state.filtered}
indexData();updateWindow();
