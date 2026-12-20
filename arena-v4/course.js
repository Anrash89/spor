import * as T from '../docs/vendor/three.module.js';
import {hash,rng,shuffle} from './random.js';
export const TRACK_NAMES=['HELIX / Спираль','CROSSOVER / Восьмёрка','ORBIT / Орбитальная','SWITCHBACK / Каскад','CLOVER / Трилистник','DRIFT / Магистраль'];
export const TYPES=['spinner','gate','bumper','slow','vortex','boost','jump','teleport','spring'];
export const TYPE_NAMES={spinner:'Ротор',gate:'Шлюз',bumper:'Отбойник',slow:'Тормозное поле',vortex:'Воронка',boost:'Ускоритель',jump:'Трамплин',teleport:'Телепорт',spring:'Попкорн'};
export class Course{
 constructor(seed){this.seed=seed;const r=rng(hash(seed+'topology-v2'));this.kind=hash(seed+'layout-v2')%6;this.name=TRACK_NAMES[this.kind];this.accent=[0xc5fc63,0x67d5fb,0xffad5e,0xee7d83,0xb49bf5,0xe3ecf0][this.kind];const pts=[],angle=r()*Math.PI*2,mirror=r()<.5?-1:1,scale=.82+r()*.3,turns=1.5+r()*.6,phase=r()*3;
  if(this.kind===3){const n=7+Math.floor(r()*4);for(let i=0;i<n;i++)pts.push(new T.Vector3((i%2?1:-1)*(20+r()*20),45-i*40/(n-1),30-i*26));}
  else{const n=72;for(let i=0;i<=n;i++){const u=i/n;let x,z,y=48-44*u;
   if(this.kind===0){let t=u*Math.PI*2*turns,rad=30+8*Math.sin(u*4+phase);x=Math.cos(t)*rad;z=Math.sin(t)*rad;y=65-60*u;}
   if(this.kind===1){let t=u*Math.PI*2*(.9+rng(hash(seed+'laps'))()*.4)-.4;x=48*Math.sin(t);z=30*Math.sin(t*2);y=57-51*u;}
   if(this.kind===2){let t=u*Math.PI*4.4;x=Math.sin(t)*(27+7*Math.cos(u*5));z=-u*150+Math.cos(t)*23;y=50-45*u;}
   if(this.kind===4){let t=u*Math.PI*2;x=(2+Math.cos(3*t))*18*Math.cos(2*t);z=(2+Math.cos(3*t))*18*Math.sin(2*t);y=72-u*66+Math.sin(3*t)*5;}
   if(this.kind===5){x=36*Math.sin(u*Math.PI*(2.5+rng(hash(seed+'sweep'))()*2)+phase)+15*Math.sin(u*13);z=20-u*210;y=46-u*40+Math.sin(u*10)*2;}
   pts.push(new T.Vector3(x*scale,y,z*scale));}}
  for(const p of pts){p.x*=mirror;p.applyAxisAngle(new T.Vector3(0,1,0),angle);}
  this.curve=new T.CatmullRomCurve3(pts,false,'centripetal');this.curve.arcLengthDivisions=3000;this.curve.updateArcLengths();this.length=this.curve.getLength();this.halfWidth=5.1;this.samples=[];this.bounds=new T.Box3();
  for(let i=0;i<=1500;i++){let p=this.curve.getPointAt(i/1500),t=this.curve.getTangentAt(i/1500),len=Math.hypot(t.x,t.z);this.samples.push({x:p.x,y:p.y,z:p.z,tx:t.x/len,tz:t.z/len,slope:t.y});this.bounds.expandByPoint(p);}
  // Measure turn curvature in track coordinates. Banking follows the actual
  // curve, rather than a decoration; the elevation is also used by ball poses.
  for(let i=0;i<this.samples.length;i++){
   const j=Math.max(0,i-12),k=Math.min(this.samples.length-1,i+12),a=this.samples[j],b=this.samples[k],m=this.samples[i];
   m.curvature=(a.tx*b.tz-a.tz*b.tx)/Math.max(.05,(k-j)*this.length/1500);
   m.bank=Math.max(-.105,Math.min(.105,-m.curvature*3.4))*Math.min(1,i/55,(1500-i)/42);
  }
  this.center=this.bounds.getCenter(new T.Vector3());this.size=this.bounds.getSize(new T.Vector3());
  const rr=rng(hash(seed+'arcade-obstacles-v1')), n=19+Math.floor(rr()*5);
  const bag=shuffle(['spinner','gate','bumper','slow','boost','jump','spinner','bumper','gate','spring','boost','jump'],rr);
  const create=(p,type,lane=(rr()-.5)*5.3)=>({p,s:p*this.length,type,lane,phase:rr()*Math.PI*2,
   speed:(.75+rr()*1.25)*(rr()<.5?-1:1),radius:type==='vortex'?7:type==='teleport'?1.84:type==='spring'?1.64:0});
  const vortex=create(.27+rr()*.09,'vortex',0);
  const teleport=create(.48+rr()*.07,'teleport',(rr()-.5)*3.65);
  teleport.exitS=teleport.s+Math.max(20,this.length*(.07+rr()*.02));
  teleport.exitLane=Math.max(-3.2,Math.min(3.2,-teleport.lane+(rr()-.5)*1.8));
  teleport.twist=(rr()<.5?-1:1)*(.36+rr()*.34);
  const spring=create(.73+rr()*.09,'spring',(rr()-.5)*3.5);
  const priority=[vortex,teleport,spring];
  const duplicateBowl=rr()<.3&&this.length>285?create(.889+rr()*.019,'vortex',0):null;
  if(duplicateBowl)priority.push(duplicateBowl);
  const chosen=[...priority];
  const clearance=(a,b)=>a.type==='vortex'||b.type==='vortex'?19:a.type==='teleport'||b.type==='teleport'?9:7.7;
  for(let i=0;i<n;i++){
   const p=.066+(i+rr()*.28)*.85/n,o=create(p,bag[i%bag.length]);
   if(Math.abs(o.s-teleport.exitS)<(o.type==='vortex'?14:7.5))continue;
   if(chosen.every(b=>Math.abs(o.s-b.s)>clearance(o,b)))chosen.push(o);
  }
  this.obstacles=chosen.sort((a,b)=>a.s-b.s).map((o,id)=>({id,...o}));

 }
 sample(s){let f=Math.max(0,Math.min(1,s/this.length))*1500,i=Math.min(1499,Math.floor(f)),k=f-i,a=this.samples[i],b=this.samples[i+1];return{x:a.x+(b.x-a.x)*k,y:a.y+(b.y-a.y)*k,z:a.z+(b.z-a.z)*k,tx:a.tx+(b.tx-a.tx)*k,tz:a.tz+(b.tz-a.tz)*k,slope:a.slope+(b.slope-a.slope)*k,bank:a.bank+(b.bank-a.bank)*k,curvature:a.curvature+(b.curvature-a.curvature)*k};}
 at(s,lane=0){const a=this.sample(s),q=new T.Vector3(a.x-a.tz*lane,a.y+a.bank*lane,a.z+a.tx*lane);const bowl=this.obstacles?.find(o=>o.type==='vortex'&&Math.abs(s-o.s)<22);if(bowl){const t=this.sample(bowl.s),u=s-bowl.s,w=Math.max(0,Math.min(1,(22-Math.abs(u))/15));q.lerp(new T.Vector3(t.x+t.tx*u-t.tz*lane,t.y,t.z+t.tz*u+t.tx*lane),w*w*(3-2*w));}return q;}
 bowlAt(o,s,lane){const a=this.sample(o.s),u=s-o.s,rad=Math.hypot(u,lane),y=a.y-3+3*Math.min(1,(rad/7)**2);return new T.Vector3(a.x+a.tx*u-a.tz*lane,y,a.z+a.tz*u+a.tx*lane);}
 pose(b){
  let q=this.at(b.s,b.lane);
  if(b.vortex){
   const f=Math.max(0,Math.min(1,(8.2-Math.hypot(b.s-b.vortex.s,b.lane))/1.4));
   if(f>0)q.lerp(this.bowlAt(b.vortex,b.s,b.lane),f*f*(3-2*f));
  }
  return q.add(new T.Vector3(0,.72+(b.height||0),0));
 }
 heading(s){const t=this.sample(s);return Math.atan2(t.tx,t.tz);}
}
