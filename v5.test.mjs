import assert from 'node:assert/strict';
import {Race,DT,RADIUS} from './arena-v5/engine.js';
import {Course} from './arena-v5/course.js';
const entries=n=>Array.from({length:n},(_,id)=>({id,name:'Шар '+id}));
const targetSeeds=[[2,3],[6,3],[6,7],[24,3],[24,7]];
const scenarios=process.argv.includes('--quick')?targetSeeds.slice(0,3):targetSeeds;
const maxTime=72;
for(const [n,seed] of scenarios){
 const r=new Race(entries(n),seed),initial=r.course.solids.find(s=>s.dynamic),motion=r.moving.get(initial.id).quaternion.slice();
 const bounds={},events={},stages=new Map(r.balls.map(b=>[b.id,[]]));
 let maxStep=0;
 for(let f=0;f<maxTime/DT&&!r.done;f++){
  r.step();
  for(const b of r.balls){
   assert(Number.isFinite(b.x+b.y+b.z),'body pose is finite');
   assert(b.y>-.6,`body fell below deck: ${seed}/${b.id}/${b.z}/${b.y}`);
   const dx=Math.hypot(b.x-b.px,b.y-b.py,b.z-b.pz);
   maxStep=Math.max(maxStep,dx);assert(dx<1.6,`non-continuous motion ${dx} units in one frame`);
  }
  for(const e of r.events){
   events[e.type]=(events[e.type]||0)+1;
   if(['vortex','throat','release','finish'].includes(e.type))stages.get(e.id).push(e.type);
   if(e.type==='throat')assert(e.y<r.course.funnel.throatY&&Math.hypot(e.x,e.z)<r.course.funnel.throatRadius);
   if(e.type==='release')assert(e.z>24.7&&e.y<38);
  }
 }
 assert.notDeepEqual(r.moving.get(initial.id).quaternion,motion,'bar rotates in physics world');
 assert.equal(r.finishers.length,n,`not all bodies finished ${seed}/${n}`);
 for(const s of stages.values())assert.deepEqual(s,['vortex','throat','release','finish']);
 assert(events.hit>0&&events.bumper>0,'solid road and pegs must contact marbles');
 if(n>=6)assert(events.collision>0,'crowded race must produce real marble contacts');
 console.log(JSON.stringify({n,seed,winner:+r.finishers[0].finish.toFixed(2),last:+r.finishers.at(-1).finish.toFixed(2),maxStep:+maxStep.toFixed(4),events}));
}
{ const c=new Course(3),bowl=c.solids.find(s=>s.id==='bowl-surface'),tube=c.solids.find(s=>s.id==='curved-outlet');
 assert.equal(c.ballRadius,RADIUS);
 assert(c.funnel.throatRadius>RADIUS*2);
 for(let i=0;i<bowl.vertices.length;i+=3)assert(Math.hypot(bowl.vertices[i],bowl.vertices[i+2])>=c.funnel.throatRadius-1e-8);
 assert(c.pipe.points[0][1]<c.funnel.throatY&&tube.indices.length>100,'outlet is a continuous mesh starting under hole');
}
