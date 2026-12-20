import assert from'node:assert/strict';
import {Race,DT,COLORS,resolvePair} from './arena-v4/engine.js';
import {Course,TYPES} from './arena-v4/course.js';
const make=n=>Array.from({length:n},(_,i)=>({id:i,name:'t'+i,color:COLORS[i%8],hp:0}));
const summary={}, geometries=new Set(), varieties=new Set(), byEvent={};
let total=0,maxReleaseDisplacement=0,maxFunnelFrame=0,maxWraps=0,minWraps=Infinity;
const run=(n,seed,batch=1,track=false)=>{
 const r=new Race(make(n),seed,{duration:30,damage:true}), previous=new Map(), cooldown=new Map();
 assert(r.balls.every(b=>!('hp'in b)));assert(!('damage'in r));
 for(const type of ['vortex','teleport','spring'])assert(r.obstacles.some(o=>o.type===type));
 for(const o of r.obstacles)varieties.add(o.type);
 geometries.add(r.course.kind);
 while(!r.done&&r.time<105){
  for(let j=0;j<batch&&!r.done;j++){
   r.step(DT);
   for(const e of r.events){if(track)byEvent[e.type]=(byEvent[e.type]||0)+1;
    if(e.type==='teleport'){
     cooldown.set(e.id,r.time+.05);
     assert(e.exitS>e.entryS+17&&Math.abs(e.exitLane)<5);
    }
    if(e.type==='vortex'){const b=r.balls.find(x=>x.id===e.id);b._entryTheta=b.spiral.theta}
    if(e.type==='release'&&track&&n===2){
     const b=r.balls.find(x=>x.id===e.id),from=previous.get(b.id);
     if(from&&from.age){
      maxReleaseDisplacement=Math.max(maxReleaseDisplacement,from.p.distanceTo(r.course.pose(b)));
      const wraps=Math.abs((from.theta-b._entryTheta)/(2*Math.PI));maxWraps=Math.max(maxWraps,wraps);minWraps=Math.min(minWraps,wraps);
     }
    }
   }
   for(const b of r.balls){
    assert(Number.isFinite(b.s+b.lane+b.speed+b.height));
    if(track&&n===2){const p=r.course.pose(b),last=previous.get(b.id);
     if(b.vortex&&last?.age&&(cooldown.get(b.id)||0)<r.time)maxFunnelFrame=Math.max(maxFunnelFrame,last.p.distanceTo(p));
     previous.set(b.id,{p,age:b.spiral?.age,theta:b.spiral?.theta});
    }
   }
  }
 }
 assert(r.done,`stuck ${n}:${seed}`);assert.equal(r.finishers.length,n);
 total++;
 return r;
};
for(const n of [2,6,24]){const times=[],slow=[];
 for(let i=0;i<75;i++){
  const r=run(n,'LONG-'+i,1,true);
  times.push(r.finishers[0].finish);slow.push(r.time);
 }
 times.sort((a,b)=>a-b);slow.sort((a,b)=>a-b);
 summary[n]=[times[0],times[37],times.at(-1),slow[37]].map(x=>Number(x.toFixed(2)));
 assert(summary[n][1]>=26&&summary[n][1]<=34);
}
for(let s=0;s<12;s++){
 const sig=b=>run(12,'STABLE-'+s,b).finishers.map(x=>[x.id,x.finish]);
 const a=sig(1); assert.deepEqual(a,sig(2));assert.deepEqual(a,sig(4));
}
assert.deepEqual([...varieties].sort(),[...TYPES].sort());assert.equal(geometries.size,6);
assert(byEvent.teleport>80&&byEvent.spring>80&&byEvent.vortex>150);
assert.equal(byEvent.vortex,byEvent.release);
assert.equal(byEvent.respawn,undefined);assert.equal(byEvent.repair,undefined);
assert(maxReleaseDisplacement<1.5,`visible release discontinuity: ${maxReleaseDisplacement}`);
assert(maxFunnelFrame<1.2,`funnel too abrupt: ${maxFunnelFrame}`);
assert(minWraps>1,`funnel should actually spiral: ${minWraps}`);
console.log(JSON.stringify({total,summary,byEvent,geometries:geometries.size,maxReleaseDisplacement,maxFunnelFrame,minWraps,maxWraps},null,2));
