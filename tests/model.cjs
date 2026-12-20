// No external test dependencies. Run with node tests/model.cjs.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const root=path.resolve(__dirname,'..','dist');
const read=name=>fs.readFileSync(path.resolve(root,name),'utf8');
const c=vm.createContext({fixture:JSON.parse(read('examples/series.json'))});
const evaluate=src=>vm.runInContext(src,c);
for(const filename of ['models.js','data.js']){
  vm.runInContext(read(filename),c,{filename});
}
assert.equal(evaluate('state.graphs.size'),400);
assert.equal(evaluate('state.graphs.size===state.data.categories.length*LapidModel.demoCounts.reduce((a,b)=>a+b,0)'),true);
assert(evaluate('state.events.every(e=>e.area===state.graphs.get(e.graphId).area&&e.cell>=0)'));
assert(evaluate('NAMES.every((_,i)=>new Set([...state.graphs.values()].filter(g=>g.area===i&&g.category==="כחול").map(g=>g.cell)).size===20)'));
evaluate('state.area=1;state.cat=0;updateScope()');
assert.equal(evaluate('getVisible().length'),1);
assert.equal(evaluate('state.counts.join()'),'1,1,0,0');
evaluate('state.cell=getVisible()[0].cell;updateScope()');
assert.equal(evaluate('getVisible().length'),1);
evaluate('state.cell=state.cat=state.area=-1;updateScope()');
assert.equal(evaluate('state.data.graphs.filter(g=>g.category==="כחול").length'),100);
assert.equal(evaluate('state.alerts.length'),6);
assert.equal(evaluate('state.counts.reduce((a,b)=>a+b,0)'),6);
assert.equal(evaluate('state.minutes=15;updateWindow();state.alerts.length'),1);
assert.equal(evaluate('state.minutes=1440;updateWindow();state.alerts.length'),35);
assert(evaluate('state.alerts.every((e,i,a)=>!i||e.ts<=a[i-1].ts)'));
evaluate('const incoming=validate(fixture);state.data=incoming;indexData();updateWindow()');
assert.equal(evaluate('state.events.length'),3);
assert(evaluate('state.series.every(p=>p.area>=0&&p.cell===-1)'));
assert.throws(()=>evaluate('validate({...fixture,series:[{...fixture.series[0],region:"רפיח"}]})'));
assert.equal(evaluate('state.data.partitions["עזה"][0].children.length'),3);
assert.equal(evaluate('state.graphs.get("blue-1").algorithm.label'),'בינומית שלילית');
assert.equal(evaluate('state.graphs.get("blue-2").algorithm.label'),'בדיקת ערכים חסרים');
assert(evaluate('state.events.every(e=>state.graphs.get(e.graphId).category===e.category)'));
assert(evaluate('JSON.stringify(incoming)===JSON.stringify(validate(JSON.parse(JSON.stringify(incoming))))'));
for(const source of [
  '({...fixture,format:"other"})','({...fixture,series:[fixture.series[0],fixture.series[0]]})',
  '({...fixture,partitions:{"עזה":["a","a"]}})','({...fixture,routineBand:110})',
  '({...incoming,events:[{...incoming.events[0],graphId:"bad"}]})',
  '({...incoming,events:[{...incoming.events[0],graphId:"green-1"}]})',
  '({...incoming,events:[{...incoming.events[0],time:"bad"}]})',
  '({...incoming,graphs:[{...incoming.graphs[0],algorithm:{id:"custom",bins:[{x:1,p:1.2}]}}]})'
])assert.throws(()=>evaluate('validate('+source+')'));
c.layout=JSON.parse(read('examples/layout.json'));
c.guide=JSON.parse(read('examples/guide.json'));
evaluate('const guided=validate({...fixture,partitions:guide.partitions})');
assert.equal(evaluate('guided.partitions["עזה"][0].children[0].weight'),4);
assert.equal(evaluate('guided.partitions["עזה"][0].children[1].name'),'א־תופאח');
assert(evaluate('JSON.stringify(guided)===JSON.stringify(validate(JSON.parse(JSON.stringify(guided))))'));
for(const value of [{weight:0},{weight:11},{weight:"3"},{coordinates:[]},{geometry:{}},{bounds:[]}]){
  c.invalid=value;
  assert.throws(()=>evaluate('validate({...fixture,partitions:{"עזה":[{name:"X",...invalid}]}})'));
}
for(const value of [{count:0},{count:65},{count:1.25},{count:2,shape:"bad"},{count:3,name:"x"}]){
  c.invalid=value;
  assert.throws(()=>evaluate('LapidModel.parseDemo({...layout,districts:{"עזה":invalid}},NAMES)'));
}
assert.throws(()=>evaluate('LapidModel.parseDemo({...layout,events:[]},NAMES)'));
evaluate('LapidModel.setDemo(layout,NAMES);state.kind="demo";state.data=makeDemo();indexData();updateWindow()');
assert.equal(evaluate('state.graphs.size'),4*(8+12+6+10+9));
assert.equal(evaluate('LapidModel.demoCounts.join()'),'8,12,6,10,9');
assert.equal(evaluate('LapidModel.demoShapes.join()'),'soft,straight,straight,soft,soft');
assert(evaluate('state.series.every(p=>p.cell>=0&&p.cell<LapidModel.demoCounts[p.area])'));
for(const n of [1,64]){
  c.n=n;
  evaluate('LapidModel.setDemo({...layout,districts:{"עזה":{count:n}}},NAMES);state.data=makeDemo();indexData();updateWindow()');
  assert.equal(evaluate('state.graphs.size'),4*(80+n));
  assert(evaluate('state.series.every(p=>p.cell>=0&&p.cell<LapidModel.demoCounts[p.area])'));
}
evaluate('LapidModel.setDemo(null,NAMES)');
assert.equal(evaluate('LapidModel.demoCounts.join()'),'20,20,20,20,20');
console.log('OK · guide weights · boundary styles · adaptive counts · 100 blue charts · time windows · model adapters · partitions · round trip · invalid payloads');
