import { Race, DT } from './engine.js';
import { createRenderer } from './renderer.js';
const $=id=>document.getElementById(id);
const palette=['#ff7651','#7ed7f8','#f8c64f','#98db91','#fa98bf','#ac9afe','#f6e2ad','#72dbc5','#ff9f70','#c7e37c','#84a4ff','#f2a4e1'];
const defaults=['Пицца','Суши','Шаурма','Паста','Бургеры','Готовим дома'];
const storage='spor:garage:roster:v1';
const seed=()=>Array.from(crypto.getRandomValues(new Uint32Array(2))).map(n=>n.toString(36)).join('-');
const entry=$('entry'), stage=$('stage'), notice=$('notice'), roster=$('entries'), dialog=$('batchDialog');
let redraw=true, cameraOverview=true, cameraAnimUntil=0, renderedCourse=null;
let names, race, renderer, trackSeed=seed(), mode='idle', frame, prev=0, stepDebt=0, launchAt=0, lastHUD=0, timerText='', shownWinner=false, webglFailed=false;
try { const stored=JSON.parse(localStorage.getItem(storage)); if(Array.isArray(stored)) names=stored.filter(s=>typeof s==='string' && s.trim()).slice(0,24).map(s=>s.slice(0,36)); } catch {}
names??=[];
const previews=()=> (names.length?names:['Пример 1','Пример 2','Пример 3','Пример 4']).map((name,i)=>({name,id:names.length?String(i):'idle-preview-'+i,color:palette[i%palette.length]}));
function persist(){try{localStorage.setItem(storage,JSON.stringify(names))}catch{}}
function button(title,cl){const b=document.createElement('button');b.type='button';b.textContent=title;b.className=cl;return b;}
function colorDot(color){const d=document.createElement('i');d.className='dot';d.style.setProperty('--ball',color);d.setAttribute('aria-hidden','true');return d;}
function renderRoster(){
  const nodes=names.map((name,i)=>{
    const row=document.createElement('div');row.className='puck';
    const item=document.createElement('span');item.textContent=name;item.title=name;
    const remove=button('×','remove');remove.setAttribute('aria-label','Удалить: '+name);
    remove.addEventListener('click',()=>{if(mode!=='idle')return;names.splice(i,1);change();const next=roster.querySelectorAll('button')[Math.min(i,names.length-1)];(next||entry).focus();});
    remove.disabled=mode!=='idle';row.append(colorDot(palette[i%palette.length]),item,remove);return row;
  });
  if(!nodes.length){const empty=document.createElement('p');empty.className='empty';empty.textContent='Добавьте хотя бы двух участников.';nodes.push(empty);}
  roster.replaceChildren(...nodes);$('count').textContent=names.length+' / 24';
  entry.disabled=mode!=='idle'||names.length===24;
  document.querySelector('.add-btn').disabled=entry.disabled;
  $('batch').disabled=mode!=='idle'||names.length===24;
  $('examples').disabled=mode!=='idle'||names.length===24;
  $('start').disabled=mode!=='idle'||names.length<2||webglFailed;
  $('reset').hidden=mode==='idle';
}
function setMode(m){mode=m;document.body.dataset.mode=m;redraw=true;$('status').textContent={idle:'Боксы',countdown:'На старт',running:'Гонка',result:'Финиш'}[m];renderRoster();}
function ranking(initial=false){
  $('legend').textContent=initial?'Участники':mode==='result'?'Результат':'Впереди';
  const ranked=initial?previews().slice(0,names.length):race?.ranking()??[];
  const nodes=ranked.slice(0,3).map((b,i)=>{
    const item=document.createElement('span');item.className='ranking-pill';
    const label=document.createElement('span'); label.textContent=(initial?'':(i+1)+'. ')+b.name;
    item.append(colorDot(b.color),label);return item;
  });
  $('ranking').replaceChildren(...nodes);
}
function setNotice(text, countdown=false){notice.hidden=!text;notice.textContent=text;notice.classList.toggle('countdown',countdown);}
function setCamera(overview){
  cameraOverview=overview;
  cameraAnimUntil=performance.now()+900;
  renderer?.setOverview(overview);
  const c=$('cameraMode');
  c.setAttribute('aria-pressed',String(overview));
  const next=overview?'За лидером':'Вся трасса';
  c.title=overview?'Следить за лидером':'Показать всю трассу';
  c.setAttribute('aria-label',c.title);
  c.querySelector('span').textContent=next;
  redraw=true;
}
$('cameraMode').addEventListener('click',()=>setCamera(!cameraOverview));
function newRace(newTrack=false){
  if(newTrack)trackSeed=seed();
  try{
    const list=previews();
    if(list.length===1)list.push({id:'idle-preview',name:'',color:'#94a4b9'});
    race=new Race(list,trackSeed);
    const c=race.course, signature=[trackSeed,c.start.y,c.finish.z,c.size.x,c.size.y,c.size.z].join(':');
    if(!renderer||renderedCourse!==signature){
      renderer?.dispose();
      renderer=createRenderer($('canvas'),c);
      renderedCourse=signature;
    }else if(renderer.resetEntries){renderer.resetEntries();}
    setCamera(true);
    renderer.render(race,.016,1);
    webglFailed=false;
  }catch(e){ webglFailed=true;console.error(e);setNotice('Не удалось запустить 3D. Проверьте, включено ли в браузере аппаратное ускорение.');}
}
function change(){persist();$('feedback').textContent='';renderRoster();newRace(false);ranking(true);renderRoster();}
function insert(parts){
  let added=0,ignored=0;
  let lower=new Set(names.map(s=>s.toLocaleLowerCase('ru')));
  for(const item of parts){
    const value=item.replace(/\s+/gu,' ').trim();
    if(!value)continue;
    const key=value.toLocaleLowerCase('ru');
    if(names.length>=24||Array.from(value).length>36||lower.has(key)){ignored++;continue;}
    lower.add(key);names.push(value);added++;
  }
  if(added)change();
  return {added,ignored};
}
$('addForm').addEventListener('submit',e=>{e.preventDefault();if(mode!=='idle')return;
  const {added}=insert([entry.value]);if(added){entry.value='';entry.focus();}else $('feedback').textContent='Введите новое имя до 36 символов.';
});
$('examples').addEventListener('click',()=>insert(defaults));
$('batch').addEventListener('click',()=>{ $('batchInput').value='';$('batchFeedback').textContent='';dialog.showModal();$('batchInput').focus(); });
$('closeDialog').addEventListener('click',()=>dialog.close());
$('batchForm').addEventListener('submit',e=>{e.preventDefault();const {added,ignored}=insert($('batchInput').value.split(/[\r\n]+/u));
  if(!added){$('batchFeedback').textContent='Нет новых имён; проверьте дубликаты и лимит 24.';return;}
  if(ignored)$('feedback').textContent='Добавлено: '+added+'. Пропущено: '+ignored+'.';dialog.close();
});
function setTimer(sec){const t=sec.toFixed(2).padStart(5,'0');if(timerText!==t){$('timer').textContent=t;timerText=t;}}
function start(){
  if(names.length<2&&mode!=='result')return;
  newRace(true);if(webglFailed){renderRoster();return;}
  $('result').hidden=true;shownWinner=false;setTimer(0);setMode('countdown');ranking();launchAt=performance.now()+2400;setNotice('3',true);
  if(matchMedia('(max-width:820px)').matches)stage.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
}
function idle(){
  $('result').hidden=true;setNotice('');setTimer(0);shownWinner=false;stepDebt=0;
  setMode('idle');newRace(false);renderRoster();ranking(true);
}
function finish(){
  shownWinner=true;setMode('result');ranking();setTimer(race.finishers[0].finish);
  $('winner').textContent=race.finishers[0].name;$('result').hidden=false;
}
$('start').addEventListener('click',start);$('again').addEventListener('click',start);$('reset').addEventListener('click',idle);
const full=$('full');
function fullUI(){const on=document.fullscreenElement===stage||stage.classList.contains('expanded');
 full.setAttribute('aria-pressed',String(on));full.querySelector('span').textContent=on?'Свернуть':'Весь экран';full.title=on?'Выйти из полноэкранного режима':'На весь экран';full.setAttribute('aria-label',full.title);renderer?.resize();redraw=true;
}
async function toggleFull(){
  if(document.fullscreenElement===stage){await document.exitFullscreen();return;}
  if(stage.classList.contains('expanded')){stage.classList.remove('expanded');document.body.classList.remove('screen-lock');fullUI();return;}
  try{if(stage.requestFullscreen){await stage.requestFullscreen();if(document.fullscreenElement===stage)return;}}catch{}
  stage.classList.add('expanded');document.body.classList.add('screen-lock');fullUI();
}
full.addEventListener('click',()=>toggleFull());document.addEventListener('fullscreenchange',fullUI);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&stage.classList.contains('expanded'))void toggleFull();});
new ResizeObserver(()=>{renderer?.resize();redraw=true;}).observe(stage);
$('canvas').addEventListener('webglcontextlost',event=>{event.preventDefault();cancelAnimationFrame(frame);setNotice('Графика приостановлена браузером. Перезагрузите страницу, чтобы снова запустить гонку.');});
function loop(now){
  const dt=prev?Math.min((now-prev)/1000,.09):.016;prev=now;
  if(mode==='countdown'){
    const left=launchAt-now;
    if(left>0){const value=String(Math.ceil(left/800));if(notice.textContent!==value)setNotice(value,true);}
    else{stepDebt=0;setMode('running');setNotice('');setCamera(false);}
  }
  if((mode==='running'||mode==='result'&&!race.done&&race.time<95)&&race){
    stepDebt+=dt;while(stepDebt>=DT){race.step(DT);stepDebt-=DT;}
    if(mode==='running')setTimer(race.time);
    if(now-lastHUD>200){ranking();lastHUD=now;}
    if(!shownWinner&&race.finishers.length)finish();
    else if(mode==='running'&&race.time>=95){setMode('idle');setNotice('Никто не финишировал. Попробуйте новый заезд.');}
  }
  if(mode==='running'||mode==='countdown'||mode==='result'&&race&&!race.done&&race.time<95||redraw||now<cameraAnimUntil){renderer?.render(race,dt,mode==='idle'||mode==='countdown'?1:Math.min(1,stepDebt/DT));redraw=false;}
  frame=requestAnimationFrame(loop);
}
idle();frame=requestAnimationFrame(loop);
