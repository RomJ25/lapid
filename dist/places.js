/* Civil locality index. Place names are a reading aid, independent of time,
   alert records and data import. There is no geometry below governorate level. */
const civicIndex=(()=>{
  const town=(he,ar,en,alt='',parts=[],kind='יישוב')=>({he,ar,en,alt,parts,kind});
  const city=(he,ar,en,alt,parts)=>town(he,ar,en,alt,parts,'עיר');
  const camp=(he,ar,en,alt='')=>town('מחנה '+he,'مخيم '+ar,en+' Camp',alt,[],'מחנה פליטים');
  const quarter=(he,ar,en,alt='')=>town(he,ar,en,alt,[],'שכונה');
  const district=(ar,en,items)=>({ar,en,items});
  return [
    district('شمال غزة','North Gaza',[
      city('ג׳באליה','جباليا','Jabalia','גבליה ג׳באליא Jabalya',[
        quarter('ג׳באליה אל־בלד','جباليا البلد','Jabalia al-Balad','Jabalia El Balad')
      ]),
      city('בית לאהיא','بيت لاهيا','Beit Lahiya','בית לאהיה בית להיא בית להיה Beit Lahia',[
        quarter('אל־עטאטרה','العطاطرة','Al Atatra','Al Attatra'),
        quarter('א־סלאטין','السلاطين','As Salatin','Al Salateen'),
        quarter('אל־משרוע','المشروع','Al Mashrou','al mashroo'),
        quarter('אל־ח׳זאן','الخزان','Al Khazzan','Al Khazan'),
        quarter('אצלאן','أصلان','Aslan')
      ]),
      city('בית חאנון','بيت حانون','Beit Hanoun','בית חנון Beit Hanun',[
        quarter('אל־בלד','البلد','Al Balad'),
        quarter('אל־אמל','الأمل','Al Amal'),
        quarter('א־סיכה','السكة','As Sikka','Al Sekka'),
        quarter('א־זייתון','الزيتون','Az Zeitoun','אל זיתון Al Zaytoun'),
        quarter('אל־בנאת','البنات','Al Banat')
      ]),
      town('אום א־נאסר','أم النصر','Umm an Nasr','Um Al Naser Umm Al Nasser'),
      camp('ג׳באליה','جباليا','Jabalia','Jabalya')
    ]),
    district('غزة','Gaza',[
      city('העיר עזה','غزة','Gaza City','עזה העיר',[
        quarter('א־דרג׳','الدرج','Ad Daraj','דרג׳ אל דרג׳ דרג אלדראג׳ דראג׳ al daraj ad darraj daraj'),
        quarter('א־תופאח','التفاح','At Tuffah','אל תופאח תופח תפאח תופאח al tuffah tuffah tuffa tufah touffah'),
        quarter('העיר העתיקה','البلدة القديمة','Old City','אל בלד'),
        quarter('א־רימאל','الرمال','Ar Rimal','רמאל אל רימאל remal'),
        quarter('שג׳אעייה','الشجاعية','Ash Shuja’iyya','שגאעיה שג׳עייה סג׳עייה Shujaiya Shujaiyya Shejaiya'),
        quarter('א־זייתון','الزيتون','Az Zeitoun','אל זיתון זייתון Zaytoun Zaitoun Zaytun'),
        quarter('תל אל־הווא','تل الهوا','Tal al-Hawa','תל אלהוא תל אל הווא Tel el Hawa'),
        quarter('שייח׳ רדואן','الشيخ رضوان','Sheikh Radwan','שיח רדואן שייח רצ׳ואן'),
        quarter('שייח׳ עג׳לין','الشيخ عجلين','Sheikh Ijlin','שיח עגלין Sheikh Ajleen'),
        quarter('א־נסר','النصر','An Nasr','א נאסר Al Nasser'),
        quarter('א־סברה','الصبرة','As Sabra','אל צברה א צברה Sabra')
      ]),
      town('א־זהרא','مدينة الزهراء','Az Zahra','אל זהרא מדינת א זהרא Madinat al Zahra'),
      town('אל־מוע׳ראקה','المغراقة','Al Mughraqa','אל מוגראקה אל מע׳ראקה Al Mughraga'),
      town('ג׳וחור א־דיכ','جحر الديك','Juhor ad-Dik','גוחר א דיק גוחור א דיק Juhr al Dik'),
      camp('א־שאטי','الشاطئ','Ash Shati','שאטי שאטי אל שאטי Beach Camp')
    ]),
    district('دير البلح','Deir al-Balah',[
      city('דיר אל־בלח','دير البلح','Deir al-Balah','דיר אל בלח Dair el Balah Deir al Balakh',[
        quarter('אל־בלד','البلد','Al Balad'),
        quarter('אל־בצה','البصة','Al Bassa','אל בסה'),
        quarter('א־סלאם','السلام','As Salam','אל סלאם'),
        quarter('אל־ברכה','البركة','Al Baraka','Al Barka'),
        quarter('אל־חכר','الحكر','Al Hikr','Heker'),
        quarter('אל־כראמה','الكرامة','Al Karama','אל כראמה'),
        quarter('אבו עריף','أبو عريف','Abu Arif','Abu Areef'),
        quarter('בשארה','بشارة','Bishara'),
        quarter('צלאח א־דין','صلاح الدين','Salah ad-Din','סלאח א דין'),
        quarter('אל־חדבה','الحدبة','Al Hadaba')
      ]),
      town('אל־בורייג׳','البريج','Al Bureij','בוריג בריג בורייג אל בוריג אל בריג al borig al burij al bureig al breij al burej al buraij'),
      town('א־נוסייראת','النصيرات','An Nuseirat','אל נוסיראת נוסייראת Nuseyrat Nusayrat'),
      town('אל־מגאזי','المغازي','Al Maghazi','אל מע׳אזי אל מגזי Magazi'),
      town('א־זוואידה','الزوايدة','Az Zawayda','אל זואידה זוואידה Zawaida'),
      town('אל־מוסדר','المصدر','Al Musaddar','אל מצדר אל מסדר Musaddar Al Musadar'),
      town('ואדי א־סלקא','وادي السلقا','Wadi as Salqa','ואדי סלקה Wadi Salqa'),
      camp('דיר אל־בלח','دير البلح','Deir al-Balah'),
      camp('אל־בורייג׳','البريج','Al Bureij','בוריג בריג בורייג אל בוריג אל בריג al borig al burij al bureig al breij al burej al buraij'),
      camp('א־נוסייראת','النصيرات','An Nuseirat','אל נוסיראת נוסייראת Nuseyrat Nusayrat'),
      camp('אל־מגאזי','المغازي','Al Maghazi','אל מע׳אזי אל מגזי Magazi')
    ]),
    district('خان يونس','Khan Yunis',[
      city('ח׳אן יונס','خان يونس','Khan Yunis','חאן יוניס Khan Younis Khan Younes',[
        quarter('מרכז העיר','مركز المدينة','City Centre','City Center'),
        quarter('אל־אמל','الأمل','Al Amal'),
        quarter('אל־מנארה','المنارة','Al Manara','Manarah'),
        quarter('אל־מחטה','المحطة','Al Mahatta','Al Mahattah'),
        quarter('אל־כתיבה','الكتيبة','Al Katiba','אל קטיבה Al Kateebeh'),
        quarter('א־סטר','السطر','As Sater','אל סתר'),
        quarter('שייח׳ נאסר','الشيخ ناصر','Sheikh Nasser','Sheikh Naser'),
        quarter('אל־בטן א־סמין','البطن السمين','Al Batn as-Samin','בטן א סמין Batn Sameen'),
        quarter('מען','معن','Ma’an','Main'),
        quarter('ג׳ורת א־לוט','جورة اللوت','Jurat al-Lut','Jourat al Loot'),
        quarter('אל־ג׳לאא','الجلاء','Al Jalaa'),
        quarter('א־נסר','النصر','An Nasr','Al Nasser'),
        quarter('א־תחריר','التحرير','At Tahrir','אל תחריר'),
        quarter('קיזאן א־נג׳אר','قيزان النجار','Qizan an-Najjar','קיזאן אל נג׳אר'),
        quarter('קיזאן אבו רשואן','قيزان أبو رشوان','Qizan Abu Rashwan'),
        quarter('קאע אל־קוריין','قاع القرين','Qa al-Qurayn','Qa al Qurein'),
        quarter('אל־מוואסי הדרומית','المواصي الجنوبي','Southern Al Mawasi','אל מואסי')
      ]),
      town('בני סוהילה','بني سهيلا','Bani Suheila','בני סהילא Bani Suhaila'),
      town('אל־קרארה','القرارة','Al Qarara','קרארה אל קרארא'),
      town('עבסאן אל־כבירה','عبسان الكبيرة','Abasan al-Kabira','עבסאן הגדולה Abasan al Kabirah'),
      town('עבסאן אל־ג׳דידה','عبسان الجديدة','Abasan al-Jadida','עבסאן החדשה Abasan al Jadideh'),
      town('ח׳וזאעה','خزاعة','Khuza’a','חוזאעה חוזעה Khuzah'),
      town('אל־פוח׳ארי','الفخاري','Al Fukhkhari','אל פחארי Al Fukhari'),
      camp('ח׳אן יונס','خان يونس','Khan Yunis','חאן יוניס Khan Younis')
    ]),
    district('رفح','Rafah',[
      city('רפיח','رفح','Rafah','Rafah City Rafiah',[
        quarter('תל א־סולטאן','تل السلطان','Tal as-Sultan','תל אל סולטאן תל סולטאן Tel al Sultan'),
        quarter('אל־ג׳נינה','الجنينة','Al Geneina','Al Junayna Al Jenina'),
        quarter('א־שאבורה','الشابورة','Ash Shabura','Shaboura'),
        quarter('א־סלאם','السلام','As Salam','אל סלאם'),
        quarter('אל־מוואסי','المواصي','Al Mawasi','אל מואסי'),
        quarter('מערב רפיח','رفح الغربية','West Rafah','רפיח המערבית'),
        quarter('אל־ברזיל','البرازيل','Al Brazil','ברזיל Brazil'),
        quarter('ח׳רבת אל־עדס','خربة العدس','Khirbet al-Adas','חרבת עדס'),
        quarter('א־זוהור','الزهور','Az Zuhur','Al Zohour'),
        quarter('אל־ביוכ','البيوك','Al Bayuk','אל ביוק'),
        quarter('מוסבח','مصبح','Musabbah','מסבח Mosbeh'),
        quarter('אל־חשאש','الحشاش','Al Hashash')
      ]),
      town('א־נסר','النصر','An Nasr','א נאסר Al Naser Al Nasser'),
      town('א־שוכה','الشوكة','Ash Shoka','אל שוכה Shokat as Sufi Shouka'),
      camp('רפיח','رفح','Rafah','Rafiah')
    ])
  ]
})();


/* Neutral city symbols. These building blocks are illustrations, not a map. */
function districtGlyph(index){
  const points=borders[index],xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
  const sx=Math.min(...xs),sy=Math.min(...ys),w=Math.max(...xs)-sx,h=Math.max(...ys)-sy;
  const m=32/Math.max(w,h);
  const d=points.map(([x,y],j)=>(j?'L':'M')+(20+(x-sx-w/2)*m).toFixed(1)+' '+(18+(y-sy-h/2)*m).toFixed(1)).join('')+'Z';
  return `<svg viewBox="0 0 40 40" class="districtMark" aria-hidden="true">
    <path d="${d}" transform="translate(0 3)" stroke="currentColor" fill="currentColor" opacity=".19"/>
    <path d="${d}" stroke-linejoin="round" stroke="currentColor" stroke-width="1.25" fill="currentColor" fill-opacity=".42"/>
  </svg>`
}
function quarterArt(){
  // The illustration uses a common roof plane and shared light direction.
  let out='<svg class="littleCity" width="174" height="126" viewBox="0 0 174 126" fill="none" aria-hidden="true">';
  const shadow=(x,y,w,d,h,face,side,roof)=>{
    const a=x-w,b=y+.48*w,c=x+d,e=y+.48*d,f=x-w+d,g=y+.48*(w+d);
    out+=`<path d="M${a} ${b}l${d} ${.48*d}v${-h}l${-d} ${-d*.48}Z" fill="${face}"/>
      <path d="M${c} ${e}l${-w} ${.48*w}v${-h}l${w} ${-w*.48}Z" fill="${side}"/>
      <path d="M${x} ${y-h}L${c} ${e-h}L${f} ${g-h}L${a} ${b-h}Z" fill="${roof}"/>`
    if(h>16) for(let i=7;i<h-4;i+=7)for(let j=4;j<d-2;j+=6){
      out+=`<path d="M${a+j} ${b-h+.48*j+i}l2.8 1.35" stroke="#bee7d9" stroke-width="2" opacity=".38"/>`
    }
  };
  shadow(87,44,80,80,4,'#243f43','#203137','#2a4648');
  const blocks=[[24,15,21],[11,26,34],[33,43,18],[16,12,26],[42,16,28],[27,31,8],[11,15,19],[28,10,25],[9,8,12]];
  let order=0;
  for(let row=0;row<3;row++)for(let col=0;col<3;col++){
    const x=87+(col-row)*25,y=44+(col+row)*12;
    shadow(x,y,21,21,3,'#466265','#315256','#648981');
    const v=blocks[order++],a=Math.min(v[0],17),b=Math.min(v[1],17),lit=row===1&&col===1;
    shadow(x,y+1.8,a,b,v[2],lit?'#76bbaa':'#427778',lit?'#458f83':'#2c585f',lit?'#c0f0dd':'#80b5a9')
  }
  return out+'</svg>'
}
function simplifyName(value){
  return String(value||'').normalize('NFKD').toLowerCase().replace(/[\p{M}ـ]/gu,'')
    .replace(/[إأآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/[^\p{L}\p{N}]/gu,'')
}
function lookupPlaces(value){
  const key=simplifyName(value);
  if(!key)return [];
  const words=value.split(/[\s\-–—־/]+/).map(simplifyName).filter(q=>q.length>2);
  const found=[];
  for(const [i,d] of civicIndex.entries())for(const [j,item] of d.items.entries()){
    for(const [k,p] of [item,...item.parts].entries()){
      const keys=[p.he,p.ar,p.en,p.alt].map(simplifyName);
      const matches=q=>keys.some(a=>a.includes(q));
      const score=keys.slice(0,3).includes(key)?0:matches(key)?1:words.length>1&&words.every(matches)?2:4;
      if(score<4)found.push({i,j,k:k-1,p,score})
    }
  }
  if(!found.length&&words.length===2&&words.every(q=>q.length>=3)){
    // Compound search such as two neighbourhood names. Return both matches
    // only when both names exist independently under the same parent.
    for(const [i,d] of civicIndex.entries())for(const [j,item] of d.items.entries()){
      const byWord=words.map(q=>item.parts.findIndex(p=>[p.he,p.ar,p.en,p.alt].some(v=>simplifyName(v).includes(q))));
      if(byWord.every(k=>k>=0))for(const k of new Set(byWord))found.push({i,j,k,p:item.parts[k],score:3});
    }
  }
  return found.sort((a,b)=>a.score-b.score||a.k-b.k)
}
function linkToGuide(){
  const guide=$('placeGuide'),query=$('placeQ'),results=$('placeMatches'),districts=$('provinceList'),locals=$('localList'),detail=$('civicDetail');
  let province=1,place=0,child=-1,from=null;
  const silhouettes=civicIndex.map((_,i)=>districtGlyph(i));
  const art=quarterArt();
  const bidi=p=>`<span class="bilingual"><strong>${esc(p.he)}</strong><span lang="ar">${esc(p.ar)}</span></span>`;
  const guideType=p=>p.kind==='שכונה'?'Quarter':p.kind==='עיר'?'Localities':p.kind==='מחנה פליטים'?'PlaceStack':'Village';
  const indexText=i=>'מחוז '+NAMES[i];
  const placeType=(p,i)=>p.kind+' · '+indexText(i);
  const sourcePairs=[
    ['מרשם היישובים של הלשכה הפלסטינית לסטטיסטיקה','https://www.pcbs.gov.ps/Portals/_PCBS/Class/English/Geography/localities-2017-class.pdf#page=86'],
    ['מדריך היישובים והשכונות של האו״ם','https://www.ochaopt.org/sites/default/files/ocha_opt_gaza_crisis_neighbourhoods_map_2009_01_26.pdf'],
    ['עיריית עזה','https://gaza-city.org/city/quarters'],
    ['עיריית דיר אל־בלח','https://www.modb.ps/main/about/14'],
    ['עיריית ח׳אן יונס','https://khany-mun.org/pages/%D9%84%D8%AC%D8%A7%D9%86%20%D8%A7%D9%84%D8%A3%D8%AD%D9%8A%D8%A7%D8%A1'],
    ['עיריית רפיח','https://murafah.org/mun/public/topic/22']
  ];
  $('placeSources').innerHTML=`<p>רשימת היישובים מבוססת על מפקד 2017. שמות השכונות לקוחים ממקורות עירוניים וממדריך האו״ם משנת 2009. הרשימה חלקית ועשויים להיות הבדלים בתעתיק.</p><div>${sourcePairs.map(([label,url])=>`<a href="${url}" target="_blank" rel="noreferrer">${label}</a>`).join('')}</div>`;
  function toggleSources(show){
    setShow('placeSources',show);
    $('sourceToggle').setAttribute('aria-expanded',show)
  }
  function keepVisible(el){
    if(!el)return;
    const parent=el.closest('.quarterScroll')||el.parentElement,v=parent.getBoundingClientRect(),r=el.getBoundingClientRect();
    if(r.left<v.left)parent.scrollLeft+=r.left-v.left;
    if(r.right>v.right)parent.scrollLeft+=r.right-v.right;
    if(r.top<v.top)parent.scrollTop-=v.top-r.top;
    if(r.bottom>v.bottom)parent.scrollTop+=r.bottom-v.bottom
  }
  function renderDistricts(){
    districts.innerHTML='<h3>מחוזות</h3>'+civicIndex.map((d,i)=>
      `<button data-district="${i}" aria-pressed="${i===province}">${silhouettes[i]}${bidi({he:NAMES[i],ar:d.ar})}</button>`).join('');
  }
  function renderPlaces(){
    const d=civicIndex[province];
    let seenCamp=false;
    locals.innerHTML='<h3>יישובים</h3>'+d.items.map((p,j)=>{
      const title=(!seenCamp&&p.kind==='מחנה פליטים')?'<h3 class="campTitle">מחנות פליטים</h3>':'';
      if(title)seenCamp=true;
      return `${title}<button data-town="${j}" aria-pressed="${j===place}" aria-label="${esc(p.he)}, ${p.kind}">${icon(guideType(p))}${bidi(p)}</button>`
    }).join('')
  }
  function renderDetail(){
    const d=civicIndex[province],item=d.items[place],p=child>=0?item.parts[child]:item;
    const other=d.items.map((x,j)=>({x,j})).filter(({j})=>j!==place);
    const paired=child<0&&other.find(({x})=>x.en.replace(/ Camp$/,'')===item.en.replace(/ Camp$/,''));
    const related=paired?`<div class="namesake"><span>${paired.x.kind==='מחנה פליטים'?'מחנה הפליטים באותו שם':paired.x.kind==='עיר'?'העיר באותו שם':'היישוב באותו שם'}</span><button data-sibling="${paired.j}">${icon(guideType(paired.x))}${esc(paired.x.he)}</button></div>`:'';
    const parent=child>=0?`<button data-parent title="חזרה לרשימת השכונות">${esc(item.he)}${icon('X')}</button>`:'';
    const title=item.parts.length?(child>=0?'שכונות נוספות בעיר':'שכונות בעיר'):'מקומות נוספים במחוז';
    const entries=item.parts.length?item.parts.map((x,k)=>k===child?'':`<button data-quarter="${k}" title="${esc(x.en)}">${bidi(x)}</button>`).join(''):
      other.filter(p=>p!==paired).map(({x,j})=>`<button data-sibling="${j}" title="${esc(x.en)}">${bidi(x)}</button>`).join('');
    const section=item.parts.length===1&&child>=0?'':title;
    detail.innerHTML=`<div class="locationIntro">${art}
      <div class="locationText"><div class="placePath">${child>=0?indexText(province)+' · '+parent:placeType(item,province)}</div>
      <h3>${esc(p.he)}</h3><div class="placeLanguages"><span lang="ar">${esc(p.ar)}</span><span>·</span><bdi lang="en">${esc(p.en)}</bdi></div></div>
    </div><div class="quarterScroll">${related}${item.parts.length?'':'<p class="noChildren">אין במדריך פירוט שכונות למקום הזה.</p>'}<div class="quarterLabel"><h4>${section}</h4>${child>=0?`<button data-parent>כל השכונות</button>`:''}</div>
    <div class="quarters">${entries}</div></div>`;
    detail.scrollTop=0
  }
  function updateGuide(i,j=0,k=-1){
    const districtChanged=districts.childElementCount===0||i!==province;
    const localChanged=districtChanged||j!==place;
    province=i;place=j;child=k;
    if(!districts.childElementCount)renderDistricts();
    if(districtChanged||!locals.childElementCount)renderPlaces();
    for(let b of $$('[data-district]',districts))b.setAttribute('aria-pressed',+b.dataset.district===i);
    for(let b of $$('[data-town]',locals))b.setAttribute('aria-pressed',+b.dataset.town===j);
    renderDetail();
    if(districtChanged)locals.scrollTop=0;
    if(localChanged||districtChanged)toggleSources(false);
    if(guide.open){
      keepVisible(districts.querySelector('[aria-pressed="true"]'));
      keepVisible(locals.querySelector('[aria-pressed="true"]'))
    }
  }
  function findName(){
    const searching=!!query.value.trim();
    setShow('clearPlace',searching);setShow('placeMatches',searching);setShow('placeTree',!searching);
    if(!searching){results.replaceChildren();return}
    toggleSources(false);
    const found=lookupPlaces(query.value);
    const n=found.length,label=n===0?'לא מצאנו מקום בשם הזה':n===1?'תוצאה אחת':n+' תוצאות';
    results.innerHTML=`<h3 role="status">${label}</h3>`+(n?`<div class="foundGrid">${found.map(({i,j,k,p})=>{
      const parent=k>=0?' · '+esc(civicIndex[i].items[j].he):'';
      return `<button data-found="${i}:${j}:${k}">${icon(guideType(p))}<span><strong>${esc(p.he)}</strong><span class="latinName"><bdi lang="en">${esc(p.en)}</bdi></span>
        <small>${indexText(i)}${parent} · ${p.kind}</small></span></button>`
    }).join('')}</div>`:'<p>אפשר לנסות כתיב אחר או לחפש רק חלק מהשם.</p>');
    results.scrollTop=0
  }
  function clearQuery(){query.value='';findName()}
  function focusLocal(){locals.querySelector('[aria-pressed=true]')?.focus({preventScroll:true})}
  function openGuide(ev){
    from=ev.currentTarget;pop();hideHover();
    if(flying)finishLaunch();
    const start=s.area>=0?s.area:province;
    clearQuery();toggleSources(false);
    const same=province===start&&from!==$('placeLink');
    updateGuide(start,same?place:0,same?child:-1);
    guide.showModal();
    if(!mobile())query.focus({preventScroll:true});
    else $('closeGuide').focus({preventScroll:true});
    keepVisible(districts.querySelector('[aria-pressed=true]'));
    keepVisible(locals.querySelector('[aria-pressed=true]'))
  }
  on('places',openGuide);on('placeLink',openGuide);on('closeGuide',()=>guide.close());
  on('sourceToggle',()=>toggleSources($('placeSources').hidden));
  on('clearPlace',()=>{clearQuery();query.focus()});
  query.addEventListener('input',findName);
  guide.addEventListener('keydown',ev=>{
    if(ev.key==='Escape'&&query.value){ev.preventDefault();ev.stopPropagation();clearQuery();query.focus();return}
    if(ev.key==='Enter'&&ev.target===query){ev.preventDefault();results.querySelector('[data-found]')?.click()}
  });
  guide.addEventListener('close',()=>{from?.focus({preventScroll:true})});
  guide.addEventListener('click',ev=>{
    if(ev.target===guide){
      const b=guide.getBoundingClientRect();
      if(ev.clientX<b.left||ev.clientY<b.top||ev.clientX>b.right||ev.clientY>b.bottom)guide.close();
      return
    }
    const b=ev.target.closest('button');if(!b)return;
    const p=b.dataset;
    if('found' in p){const [i,j,k]=p.found.split(':').map(Number);clearQuery();updateGuide(i,j,k);focusLocal()}
    else if('district' in p){updateGuide(+p.district)}
    else if('town' in p){updateGuide(province,+p.town)}
    else if('quarter' in p){updateGuide(province,place,+p.quarter);detail.querySelector('[data-parent]')?.focus({preventScroll:true})}
    else if('sibling' in p){updateGuide(province,+p.sibling);focusLocal()}
    else if('parent' in p){const old=child;updateGuide(province,place);const b=detail.querySelector('[data-quarter="'+old+'"]');b?.focus({preventScroll:true});keepVisible(b)}
  });
}
linkToGuide()
