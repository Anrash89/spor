import {Race,DT,freshSeed} from './engine.js';
import {World} from './world.js';
import {Sound} from './audio.js';
const $=id=>document.getElementById(id);
const input=$('names'), view=$('world'), sound=new Sound();
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const PALETTE=['#e04431','#365fbd','#d99c29','#2d8e86','#ae517d','#7945a6','#9f491f','#758a35','#bc5d44','#356b8b','#9c7936','#bc3a61'];
const initial=input.value;
const CUES={teleport:'Срезал через портал!',vortex:'Закрутило в воронке',spring:'Попкорн: полёт!',jump:'Прыжок с трамплина',boost:'Турбо!',release:'Выход из воронки'};
let world,race=null,entries=[],state='idle',paused=false,overview=false,elapsed=0,previous=0,countdown=3,tick=3,loopId=0,prevHud=0,seed=freshSeed(),debt=0,winnerAt=0,preview=0,lastSound=0,frameAverage=.016,qualityAt=0,cueUntil=0;
const times=t=>t.toFixed(1).padStart(4,'0');
const len=s=>Array.from(s).length;
const parse=()=>[...new Set(input.value.trim().split(/[\n\r,;]+/).map(x=>x.trim()).filter(Boolean))];
const playing=()=>state==='countdown'||state==='running';
function announce(text){$('announce').textContent=text;}
function roster(names){return names.map((name,i)=>({id:String(i),name,color:PALETTE[i%PALETTE.length]}));}
function status(s){if($('status').textContent!==s)$('status').textContent=s;}
function counter(){const names=parse();$('count').textContent=names.length+' / 24';return names;}
function route(){
 const nm=(world.course.name||'').split(' / ').at(-1);
 const links=world.course.obstacles.length;
 $('route').textContent=nm+' · '+Math.round(world.course.length)+' м · '+links+' препятствий';
}
function keyboard(e){return ['BUTTON','INPUT','TEXTAREA'].includes(e.target?.tagName);}
function updateUI(){
 const active=playing();
 $('launch').disabled=active||!world;
 input.readOnly=active;
 $('signal').classList.toggle('live',active&&!paused);
 $('pause').hidden=$('stop').hidden=!active;
 $('pause').textContent=paused?'Продолжить':'Пауза';
 $('score').hidden=state!=='running';if(state!=='running')$('cue').hidden=true;
 $('countdown').hidden=state!=='countdown'||paused;
 $('result').hidden=state!=='finished';
 $('viewMode').hidden=!active;
 $('viewMode').setAttribute('aria-pressed',String(overview));
 $('viewMode').textContent=overview?'За лидером':'Вся трасса';
}
function refresh(){
 if(loopId===0)loopId=requestAnimationFrame(frame);
}
function makeTrack(names){
 seed=freshSeed();entries=roster(names);
 race=new Race(entries,seed,{duration:30});
 world.generate(seed);world.setEntries(entries);world.snapToStart();
 overview=false;world.mode=0;world.yaw=.12;route();preview=0;
}
function start(scroll=true){
 const names=counter();
 if(names.length<2||names.length>24||names.some(n=>len(n)>42)){ $('error').textContent=names.some(n=>len(n)>42)?'Имя должно быть не длиннее 42 символов.':'Нужно от 2 до 24 разных участников.';input.focus();return;}
 if(!world)return;
 $('error').textContent='';
 makeTrack(names);state='countdown';paused=false;countdown=3;tick=3;previous=0;debt=0;prevHud=0;winnerAt=0;lastSound=0;cueUntil=0;
 $('clock').textContent=times(0);$('countdown').textContent='3';$('progress').style.width='0%';
 status('ОТСЧЁТ');updateUI();sound.countdown(3);
 announce('Гонка начнётся через три секунды');
 if(scroll&&innerWidth<=790)$('stage').scrollIntoView({block:'start',behavior:reduced.matches?'auto':'smooth'});
 refresh();
}
function stop(edit=false){
 state='idle';paused=false;race=null;previous=0;winnerAt=0;
 $('clock').textContent=times(0);$('progress').style.width='0%';
 status('НА СТАРТЕ');updateUI();
 if(edit){input.focus({preventScroll:true});input.scrollIntoView({block:'center',behavior:reduced.matches?'auto':'smooth'});}
 refresh();
}
function pause(){
 if(!playing())return;
 paused=!paused;previous=0;status(paused?'ПАУЗА':state==='running'?'ИДЁТ ЗАЕЗД':'ОТСЧЁТ');updateUI();refresh();
}
function result(w){
 state='finished';winnerAt=performance.now()/1000;overview=false;world.mode=0;
 $('winner').textContent=w.name;
 $('summary').textContent=w.finish.toFixed(2).replace('.',',')+' с · Первым пересёк финиш.';
 $('progress').style.width='100%';
 status('ФИНИШ');updateUI();sound.win();if(!reduced.matches) world.burst(w.id,'finish');announce('Первым пришёл: '+w.name);
}
function frame(now){
 loopId=0;if(!world||document.hidden)return;
 const dt=previous?Math.min(.24,(now-previous)/1000):0;previous=now;
 if(state==='countdown'&&!paused){
  countdown-=dt;const v=Math.ceil(countdown);
  if(v>0&&v!==tick){tick=v;$('countdown').textContent=String(v);sound.countdown(v);}
  if(countdown<=0){state='running';status('ИДЁТ ЗАЕЗД');updateUI();sound.countdown(0);announce('Гонка идёт');}
 }
 if(state==='running'&&!paused){
  debt+=dt;
  for(let steps=0;debt+1e-8>=DT&&steps<16;steps++){
   debt-=DT;race.step(DT);
   for(const e of race.events){
    if(race.time-lastSound>.11){
      sound.event(e.type);lastSound=race.time;
      if(!reduced.matches&&world.effects.length<30)world.event(e);
     }
     if(CUES[e.type]&&(race.time>=cueUntil-.75||e.type==='teleport')){
      const bb=race.balls.find(b=>b.id===e.id);
      $('cue').textContent=CUES[e.type]+(bb?' · '+bb.name:'');$('cue').hidden=false;cueUntil=race.time+1.55;
     }
   }
   if(race.finishers.length){result(race.finishers[0]);break;}
  }
  if(now-prevHud>=110){
   prevHud=now;if(race.time>=cueUntil)$('cue').hidden=true;$('clock').textContent=times(race.time);
   const leader=race.ranking()[0];$('progress').style.width=Math.min(100,leader.p*100)+'%';
   $('score').textContent='1. '+leader.name;
  }
 }
 if(state!=='idle'||preview<64||overview){
  const show=state==='idle'?null:race;
  const t=performance.now();world.frame(show,Math.min(.06,dt||1/60),now/1000,state);
  view.dataset.renderMs=(performance.now()-t).toFixed(1);
  preview++;
 }
 if((playing()&&!paused)||(state==='finished'&&now/1000-winnerAt<1)||(state==='idle'&&preview<64)|| (state==='idle'&&overview))refresh();
}
input.addEventListener('input',()=>{counter();$('error').textContent='';});
$('launch').onclick=()=>start();$('again').onclick=()=>start(false);$('edit').onclick=()=>stop(true);$('stop').onclick=()=>stop(true);$('pause').onclick=pause;
$('viewMode').onclick=()=>{if(!world)return;overview=!overview;world.mode=overview?1:0;preview=0;updateUI();refresh();};
$('sound').onclick=async()=>{const enabled=await sound.enable(!sound.enabled);const b=$('sound');b.setAttribute('aria-pressed',String(enabled));b.setAttribute('aria-label',enabled?'Выключить звук':'Включить звук');b.textContent=enabled?'Звук: вкл.':'Звук: выкл.';if(enabled)sound.tone(432,.12,'triangle',.13);};
document.addEventListener('keydown',e=>{if(keyboard(e)||e.code!=='Space'||e.repeat)return;e.preventDefault();playing()?pause():start();});
document.addEventListener('visibilitychange',()=>{previous=0;if(document.hidden&&playing()&&!paused)pause();else if(!document.hidden){preview=0;refresh();}});
view.addEventListener('pointermove',()=>{if(state==='idle'){preview=0;refresh();}});
view.addEventListener('wheel',()=>{preview=0;refresh();},{passive:true});
try {
 world=new World(view,$('labels'));makeTrack(initial.trim().split('\n'));
 world.mode=1;world.frame(null,.8,performance.now()/1000,'idle');view.dataset.renderer=world.renderer.isSoftware?'cpu-3d':'webgl';
 new ResizeObserver(()=>{preview=0;refresh()}).observe($('scene'));
 view.addEventListener('webglcontextlost',e=>{e.preventDefault();if(playing()&&!paused)pause();$('error').textContent='3D остановилось. Обнови страницу для продолжения.';});
} catch(error){console.error(error);$('error').textContent='3D не запустилось. Попробуй обновить страницу.';}
counter();updateUI();refresh();
