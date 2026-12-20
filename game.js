'use strict';
(()=>{
const $=s=>document.getElementById(s);
const field=$('names'), canvas=$('canvas'), ctx=canvas.getContext('2d',{alpha:false}), panel=$('view');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let engine, state='idle', frame=0, previous=0, camera=0, elapsed=0;
let w=0,h=0,ratio=1,k=1,offset=0;
let sound=false,audio,lastTone=-1,lastStage='',lastClock='',trailCounter=0;
const ballsprite=new Map(), trails=new Map(), sparks=[];
const wordLimit=42;
const messages=['Шарик просто шёл по делам. Но у бюро были другие планы.','Решение принято. Возражения можно бросить в следующий заезд.','Бюро искренне сожалеет. Почти.','Свидетели подтверждают: первым пересёк финиш.'];
const parse=()=>[...new Set(field.value.split(/[\r\n,;]+/).map(x=>x.trim()).filter(Boolean))];
const len=s=>Array.from(s).length;
function valid() {
 const names=parse();
 $('count').textContent=names.length+' / 24';
 return names;
}
function say(t){$('announce').textContent=t}
function updatePhase(t){if(lastStage===t)return;lastStage=t;$('stage').textContent=t}
function clock(sec){const s=sec.toFixed(1).padStart(4,'0');if(s===lastClock)return;lastClock=s;$('clock').firstChild.nodeValue=s+' '}
function unlock(){
 if(!sound)return;
 try {audio=audio||new (window.AudioContext||window.webkitAudioContext)();if(audio.state==='suspended')audio.resume().catch(()=>{});}catch{}
}
function tone(f,vol=.035,duration=.11,delay=0){
 if(!audio||!sound||audio.state!=='running')return;
 const t=audio.currentTime+delay;
 const osc=audio.createOscillator(),gain=audio.createGain();osc.type='triangle';osc.frequency.setValueAtTime(f,t);osc.frequency.exponentialRampToValueAtTime(f*.68,t+duration);gain.gain.setValueAtTime(vol,t);gain.gain.exponentialRampToValueAtTime(.0001,t+duration);osc.connect(gain);gain.connect(audio.destination);osc.start(t);osc.stop(t+duration+.01);
}
$('sound').addEventListener('click',()=>{
 sound=!sound;unlock();$('sound').setAttribute('aria-pressed',String(sound));$('sound').setAttribute('aria-label',sound?'Выключить звук':'Включить звук');$('sound').querySelector('span').textContent=sound?'Звук вкл.':'Звук выкл.';if(sound)tone(460);
});
function schedule(){if(!frame)frame=requestAnimationFrame(loop)}
function create(names){
 if(typeof MarblePhysics!=='function'){ $('error').textContent='Трасса не загрузилась. Обнови страницу.';return false; }
 engine=new MarblePhysics(names);camera=0;elapsed=0;trails.clear();sparks.length=0;trailCounter=0;previous=0;
 measure();return true;
}
function start(scroll=true){
 const names=valid();
 if(names.length<2||names.length>24||names.some(n=>len(n)>wordLimit)){
  $('error').textContent=names.some(n=>len(n)>wordLimit)?'Имя должно быть не длиннее 42 символов.':'Нужно от 2 до 24 разных участников.';
  field.focus();return;
 }
 $('error').textContent='';
 if(!create(names))return;
 unlock();state='countdown';$('result').hidden=true;$('reset').hidden=false;
 field.readOnly=true;$('launch').disabled=true;$('pip').classList.add('live');
 updatePhase('НА СТАРТ');say('Участники на старте');clock(0);lastTone=-1;
 if(scroll&&innerWidth<=820)$('arena').scrollIntoView({block:'start',behavior:reduced.matches?'auto':'smooth'});
 schedule();
}
function reset(focus=false){
 const list=valid();
 state='idle';$('result').hidden=true;$('reset').hidden=true;$('launch').disabled=false;
 field.readOnly=false;$('pip').classList.remove('live');
 updatePhase('ТРАССА ГОТОВА');clock(0);$('tracktag').textContent='01 / СТАРТ';
 create(list.length>=2?list.slice(0,24):['А','Б','В','Г','Д']);
 if(focus){field.focus({preventScroll:true});field.scrollIntoView({block:'center',behavior:reduced.matches?'auto':'smooth'})}
 schedule();
}
function showWinner(ball){
 state='finished';field.readOnly=false;$('launch').disabled=false;
 updatePhase('ФИНИШ');$('pip').classList.remove('live');
 $('winner').textContent=ball.name;
 $('verdict').textContent=messages[(ball.id+Math.floor(engine.time*10))%messages.length]||messages[0];
 $('result').hidden=false;
 say('Первым на финише: '+ball.name);
 tone(490);tone(650,.04,.16,.11);tone(820,.045,.20,.21);
}
function measure(){
 const b=panel.getBoundingClientRect();
 w=Math.round(b.width);h=Math.round(b.height);ratio=Math.min(devicePixelRatio||1,2,Math.sqrt(2300000/(w*h||1)));
 canvas.width=Math.max(1,Math.round(w*ratio));canvas.height=Math.max(1,Math.round(h*ratio));
 if(engine){k=Math.min(w/engine.width,1.25);offset=(w-engine.width*k)*.5;}
 schedule();
}
const line=(x,y,x2,y2)=>{ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x2,y2);ctx.stroke()};
const circle=(x,y,r)=>{ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2)};
function text(s,x,y,size,color,weight=800,align='left'){
 ctx.fillStyle=color;ctx.font=weight+' '+size+'px system-ui, sans-serif';ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(s,x,y);
}
function fieldPaint(y0,y1){
 const W=engine.width,F=engine.finishY,H=engine.height;
 ctx.fillStyle='#153438';ctx.fillRect(20,y0,W-40,y1-y0);
 ctx.fillStyle='#112529';ctx.fillRect(0,y0,20,y1-y0);ctx.fillRect(W-20,y0,20,y1-y0);
 ctx.strokeStyle='#5e8a84';ctx.lineWidth=2;line(20,y0,20,y1);line(W-20,y0,W-20,y1);
 ctx.strokeStyle='#315254';ctx.lineWidth=1;
 for(let x=40;x<W-20;x+=26)line(x,y0,x,y1);
 for(let y=Math.max(0,Math.floor(y0/26)*26);y<y1;y+=26)line(20,y,W-20,y);
 for(let y=Math.max(0,Math.floor(y0/72)*72);y<Math.min(y1,H);y+=72){
  ctx.strokeStyle='#668380';line(5,y,14,y);line(W-14,y,W-5,y);
 }
 const labels=[[110,'01','СТАРТ'],[470,'02','ЗОНА ТРЯСКИ'],[845,'03','СКВОЗНЯК'],[1295,'04','ПОСЛЕДНИЙ ШАНС']];
 for(const [y,n,s] of labels){
  if(y<y0-120||y>y1+120)continue;
  text(n,W/2,y+22,80,'#8bd8c918',900,'center');
  text(s,W/2,y+75,13,'#96c9c778',900,'center');
 }
 if(F>y0-25&&F<y1+35){
  ctx.fillStyle='#0c2327';ctx.fillRect(21,F-27,W-42,65);
  text('ФИНИШ  //  БЮРО ОТМЕНЫ',W/2,F-11,13,'#dcf8e9',900,'center');
  const q=(W-42)/24;
  for(let i=0;i<24;i++)for(let row=0;row<2;row++){ctx.fillStyle=(i+row)%2?'#161c1b':'#d7f0e2';ctx.fillRect(21+i*q,F+row*11,q+.3,11)}
 }
 if(y0<145){
  ctx.strokeStyle='#97cdc8';ctx.lineWidth=2;ctx.setLineDash([6,7]);line(28,139,W-28,139);ctx.setLineDash([]);
 }
}
function obstacle(o){
 const {x,y,r}=o;
 if(o.type==='paddle'){
  const dx=Math.cos(o.angle)*o.half,dy=Math.sin(o.angle)*o.half;
  ctx.lineCap='round';ctx.lineWidth=2*r+6;ctx.strokeStyle='#16291f';line(x-dx,y-dy,x+dx,y+dy);
  ctx.strokeStyle='#b8e369';ctx.lineWidth=2*r;line(x-dx,y-dy,x+dx,y+dy);
  ctx.strokeStyle='#eefbba';ctx.lineWidth=2;line(x-dx,y-dy-2,x+dx,y+dy-2);
  circle(x,y,5);ctx.fillStyle='#263a22';ctx.fill();ctx.lineCap='butt';return;
 }
 if(o.type==='portal'){
  for(const [px,py,alpha] of [[x,y,1],[o.exitX,o.exitY,.55]]){
   if(!Number.isFinite(px+py))continue;
   ctx.globalAlpha=alpha;circle(px,py,r+5);ctx.fillStyle='#554487';ctx.fill();
   circle(px,py,r+1);ctx.lineWidth=3;ctx.strokeStyle='#c8adff';ctx.stroke();
   circle(px,py,r-4);ctx.fillStyle='#2d2051';ctx.fill();
   ctx.beginPath();ctx.arc(px,py,r-7,engine.time*.8,engine.time*.8+3.4);ctx.strokeStyle='#ae9afe';ctx.lineWidth=2;ctx.stroke();ctx.globalAlpha=1;
  }
  return;
 }
 if(o.type==='bumper'){
  circle(x,y+3,r+2);ctx.fillStyle='#6b3b2b';ctx.fill();
  circle(x,y,r);ctx.fillStyle='#ee8058';ctx.fill();ctx.strokeStyle='#ffae74';ctx.lineWidth=2;ctx.stroke();
  circle(x,y,r*.54);ctx.fillStyle='#ffcf91';ctx.fill();return;
 }
 circle(x,y+2,r+1);ctx.fillStyle='#122327';ctx.fill();
 circle(x,y,r);ctx.fillStyle='#88b8b7';ctx.fill();
 circle(x-1,y-2,Math.max(1,r*.48));ctx.fillStyle='#d5ebe1';ctx.fill();
}
function sprite(color) {
 if(ballsprite.has(color))return ballsprite.get(color);
 const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d');
 const grad=g.createRadialGradient(22,16,2,29,30,31);grad.addColorStop(0,'#fff');grad.addColorStop(.33,color);grad.addColorStop(.78,color);grad.addColorStop(1,'#2b3439');
 g.fillStyle=grad;g.beginPath();g.arc(32,32,28,0,Math.PI*2);g.fill();g.strokeStyle='#ffffff60';g.lineWidth=2;g.stroke();
 g.fillStyle='#fff9';g.beginPath();g.ellipse(22,18,8,4,-.52,0,Math.PI*2);g.fill();
 ballsprite.set(color,c);return c;
}
function draw(){
 if(!w||!h||!engine)return;
 ctx.setTransform(ratio,0,0,ratio,0,0);ctx.fillStyle='#102529';ctx.fillRect(0,0,w,h);
 ctx.save();ctx.translate(offset,-camera*k);ctx.scale(k,k);
 const y0=Math.floor(camera),y1=Math.ceil(camera+h/k);
 fieldPaint(y0,y1);
 for(const o of engine.obstacles)if((o.y>=y0-60&&o.y<=y1+60)||(o.type==='portal'&&o.exitY>=y0-50&&o.exitY<=y1+50))obstacle(o);
 ctx.lineCap='round';
 if(!reduced.matches)for(const b of engine.balls){
  const trail=trails.get(b.id)||[];let last=b;
  for(let i=trail.length-1;i>=0;i--){
   const p=trail[i];if(Math.abs(last.x-p.x)+Math.abs(last.y-p.y)>155)break;
   ctx.globalAlpha=(i+1)*.025;ctx.strokeStyle=b.color;ctx.lineWidth=b.r*.63*(i+1)/trail.length;line(p.x,p.y,last.x,last.y);last=p;
  }
 }
 ctx.globalAlpha=1;ctx.lineCap='butt';
 const labels=[];
 for(const b of engine.balls){
  if(b.y<y0-30||b.y>y1+30)continue;
  circle(b.x,b.y+3,b.r+1);ctx.fillStyle='#08191abb';ctx.fill();
  const rr=b.r*1.14;ctx.drawImage(sprite(b.color),b.x-rr,b.y-rr,rr*2,rr*2);
  if(engine.balls.length<=10){
   const label=b.name.length>17?b.name.slice(0,16)+'…':b.name;
   const bx=Math.max(56,Math.min(engine.width-56,b.x));
   ctx.font='800 12px system-ui';const tw=ctx.measureText(label).width+11;
   labels.push({name:label,x:bx,y:b.y+b.r+5,tw});

  }
 }
 const placed=[];
 labels.sort((a,b)=>a.y-b.y||a.x-b.x);
 for(const l of labels){
  const left=l.x-l.tw/2,right=l.x+l.tw/2;let yy=l.y;
  for(let tries=0;tries<4&&placed.some(p=>left<p.right+3&&right>p.left-3&&Math.abs(p.y-yy)<17);tries++)yy+=17;
  if(placed.some(p=>left<p.right+2&&right>p.left-2&&Math.abs(p.y-yy)<16))continue;
  placed.push({left,right,y:yy});ctx.fillStyle='#0b171bdf';ctx.beginPath();ctx.roundRect(left,yy,l.tw,15,4);ctx.fill();
  text(l.name,l.x,yy+7.5,12,'#eff8e8',800,'center');
 }
 if(!reduced.matches)for(const p of sparks){
  ctx.globalAlpha=p.life;circle(p.x,p.y,2.4);ctx.fillStyle=p.color;ctx.fill();
 }
 ctx.restore();ctx.globalAlpha=1;
 if(state==='countdown'){
  const n=3-Math.floor(elapsed);
  ctx.fillStyle='#122b2bc9';ctx.fillRect(0,0,w,h);text(n>0?String(n):'СТАРТ!',w/2,h*.46,Math.min(105,w*.25),'#d2fb74',950,'center');
 }
}
function loop(t){
 frame=0;
 const dt=previous?Math.min(.066,(t-previous)/1000):0;previous=t;
 if(engine){
  if(state==='countdown'){
   elapsed+=dt;const n=3-Math.floor(elapsed);
   if(lastTone!==n){lastTone=n;tone(n>0?330:620,.038,.12);}
   if(elapsed>=3){state='running';updatePhase('ШАРИКИ НА ТРАССЕ');say('Гонка началась');}
   schedule();
  } else if(state==='running'){
   engine.step(dt);
   if(engine.winner)showWinner(engine.winner);
   clock(engine.time);
   if(++trailCounter%2===0&&!reduced.matches)for(const b of engine.balls){
    if(!trails.has(b.id))trails.set(b.id,[]);
    const ar=trails.get(b.id);ar.push({x:b.x,y:b.y});if(ar.length>7)ar.shift();
   }
   for(const p of sparks){p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt*2;}
   while(sparks[0]&&sparks[0].life<=0)sparks.shift();
   if(engine.events?.length){
    const events=engine.events.splice(0,engine.events.length);const e=events[events.length-1];
    if(e&&e.type==='portal'){tone(680,.026,.13);if(!reduced.matches&&Number.isFinite(e.x+e.y))for(let i=0;i<8;i++){const a=i*.785;sparks.push({x:e.x,y:e.y,vx:90*Math.cos(a),vy:90*Math.sin(a),life:.8,color:'#c4afff'});}}
   }
   let leaderY=0;for(const b of engine.balls)leaderY=Math.max(leaderY,b.y);
   const aim=Math.max(0,Math.min(engine.height-h/k,leaderY-h/k*.54));
   camera+=(aim-camera)*(1-Math.exp(-dt*7));
   const stage=leaderY>=1295?'04 / ПОСЛЕДНИЙ ШАНС':leaderY>=845?'03 / СКВОЗНЯК':leaderY>=470?'02 / ЗОНА ТРЯСКИ':'01 / СТАРТ';
   if($('tracktag').textContent!==stage)$('tracktag').textContent=stage;
   if(state==='running')schedule();
  }
  draw();
 }
}
field.addEventListener('input',()=>{valid();$('error').textContent='';});
$('launch').onclick=()=>start();$('again').onclick=()=>start(false);$('edit').onclick=()=>reset(true);$('reset').onclick=()=>reset(true);
document.addEventListener('visibilitychange',()=>{previous=0;if(!document.hidden)schedule()});
if(typeof ResizeObserver==='function')new ResizeObserver(measure).observe(panel);else addEventListener('resize',measure);
reset();
})();
