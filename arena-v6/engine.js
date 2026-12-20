import * as C from '../arena-v5/vendor/cannon-es.js';
import {Course,BALL_RADIUS} from './course.js';
import {rng,hash,shuffle} from '../arena-v5/random.js';
export {Course,BALL_RADIUS};
export {rng,hash,shuffle,freshSeed} from '../arena-v5/random.js';
export const RADIUS=BALL_RADIUS,DIAMETER=BALL_RADIUS*2,DT=1/60;
export const COLORS=['#fa3f64','#65f5bf','#ffce5c','#63b6ff','#c896ff','#fafaff','#ff8edd','#ff894d'];
const STEP=1/120;
const V=(a=[0,0,0])=>new C.Vec3(...a);
const Y=new C.Vec3(0,1,0);
export class Race{
 constructor(entries,seed=0){
  if(entries.length<2||entries.length>24)throw Error('Нужно 2–24 шарика');
  this.seed=seed;this.course=new Course(seed,entries.length);this.obstacles=this.course.solids;
  this.time=0;this.done=false;this.events=[];this.finishers=[];this.moving=new Map();this.acc=0;
  this.world=new C.World({gravity:new C.Vec3(0,-38,0),allowSleep:false});
  this.world.broadphase=new C.SAPBroadphase(this.world);
  this.world.broadphase.axisIndex=2;
  this.world.solver.iterations=8;this.world.solver.tolerance=.0025;
  this.world.defaultContactMaterial.friction=.22;this.world.defaultContactMaterial.restitution=.12;
  const ball=new C.Material('marble'),road=new C.Material('track'),paddle=new C.Material('bumper'),bowl=new C.Material('funnel');
  const mat=(a,b,opts)=>this.world.addContactMaterial(new C.ContactMaterial(a,b,{contactEquationStiffness:1e7,contactEquationRelaxation:3,frictionEquationStiffness:1e6,...opts}));
  mat(ball,ball,{friction:.15,restitution:.49});
  mat(ball,road,{friction:.36,restitution:.07});
  mat(ball,paddle,{friction:.25,restitution:.43});
  mat(ball,bowl,{friction:.28,restitution:.08});
  this.rotors=[];
  for(const s of this.course.solids){
   const b=new C.Body({mass:0,type:s.dynamic?C.Body.KINEMATIC:C.Body.STATIC,material:s.kind==='bumper'||s.kind==='spinner'||s.kind==='post'?paddle:s.kind==='funnel'?bowl:road,collisionFilterGroup:2,collisionFilterMask:1});
   b.shapeTag=s.kind;
   if(s.type==='mesh')b.addShape(new C.Trimesh(s.vertices,s.indices));
   else{b.addShape(s.type==='sphere'?new C.Sphere(s.radius):s.type==='cylinder'?new C.Cylinder(s.radiusTop??s.radius,s.radiusBottom??s.radius,s.height,s.segments??12):new C.Box(V(s.half)));b.position.set(...s.position);if(s.quaternion)b.quaternion.set(...s.quaternion);}
   if(s.dynamic){b.angularVelocity.set(0,s.omega,0);b.quaternion.setFromAxisAngle(Y,s.phase);this.rotors.push({b,s});this.moving.set(s.id,this.poseBody(b));}
   this.world.addBody(b);
  }
  const slots=shuffle(entries.map((_,i)=>i),rng(hash(String(seed)+'-physical-start')));
  this.balls=entries.map((e,i)=>{
   const prng=rng(hash(String(seed)+'|world-ball|'+slots[i]));
   const init=this.course.grid(slots[i],entries.length);
   const v1=(prng()-.5)*.51,v2=.52+prng()*.42;
   const body=new C.Body({mass:1,material:ball,linearDamping:.087,angularDamping:.04,position:V(init),velocity:new C.Vec3(v1,0,v2),allowSleep:false,collisionFilterGroup:1,collisionFilterMask:3});
   body.addShape(new C.Sphere(BALL_RADIUS));
   const b={id:e.id??i,name:e.name??'Шар '+(i+1),color:e.color??COLORS[i%COLORS.length],slot:slots[i],x:init[0],y:init[1],z:init[2],px:init[0],py:init[1],pz:init[2],q:[0,0,0,1],p:0,finish:null,inFunnel:false,throughHole:false,outPipe:false,hits:0,flash:0,body,lastHit:-1,impulseSign:prng()<.5?-1:1,slowage:0,bestZ:init[2],idleProgress:0};
   body.addEventListener('collide',evt=>{
     const strength=Math.abs(evt.contact.getImpactVelocityAlongNormal());
     if(strength<1.6||this.time-b.lastHit<.13)return;
     const shape=evt.body.shapeTag;
     const type=shape==='spinner'?'spinner':shape==='post'?'post':shape==='bumper'?'bumper':shape?'hit':'collision';
     this.events.push({id:b.id,type,strength:Math.min(1,strength/8),x:body.position.x,y:body.position.y,z:body.position.z,p:b.p});b.lastHit=this.time;b.hits++;b.flash=.15;
   });
   this.world.addBody(body);
   return b;
  });
 }
 poseBody(b){return {position:b.position.toArray(),quaternion:b.quaternion.toArray()};}
 step(dt=DT){
  this.events.length=0;
  if(this.done||!Number.isFinite(dt)||dt<=0)return;
  this.acc+=Math.min(.1,dt);
  for(const b of this.balls){b.px=b.x;b.py=b.y;b.pz=b.z;b.flash=Math.max(0,b.flash-dt);}
  while(this.acc+1e-10>=STEP){
   this.acc-=STEP;
   for(const b of this.balls){
    if(b.finish!==null)continue;
    const body=b.body,v=body.velocity;
    // A soft maximum angular/linear speed limits tunnelling without changing coordinates.
    const max=40,d=v.lengthSquared();
    if(d>max*max)v.scale(max/Math.sqrt(d),v);
    // Air jets only unstick near-static solid contacts. They add force, never
    // relocate a marble, never change the normal rolling path, and apply per body.
    if(d<.67*.67)b.slowage+=STEP;else b.slowage=Math.max(0,b.slowage-STEP*2.7);
    if(!b.inFunnel||b.outPipe){
     if(b.z>b.bestZ+.32){b.bestZ=b.z;b.idleProgress=0;}
     else b.idleProgress+=STEP;
    }
    if(b.slowage>.64||b.idleProgress>2.25){
      const f=body.force,k=5+Math.min(3,b.slowage)+Math.min(8,Math.max(0,b.idleProgress-2.25)*2.5);
      if(b.inFunnel&&!b.throughHole){
       const rho=Math.hypot(b.x,b.z)||1;
       f.x+=-b.x/rho*k+b.impulseSign*2.7*Math.cos(this.time*9+b.slot);
       f.z+=-b.z/rho*k;
      }else if(!b.throughHole||b.outPipe){
       f.x+=b.impulseSign*k*Math.sin(this.time*6+b.slot);f.z+=k*.72;
      }else{f.z+=k*.38;}
    }
   }
   this.world.step(STEP);this.time+=STEP;
   for(const b of this.balls)this.observe(b);
  }
  for(const {b,s} of this.rotors)this.moving.set(s.id,this.poseBody(b));
  this.finishers=this.balls.filter(b=>b.finish!==null).sort((a,b)=>a.finish-b.finish||a.slot-b.slot);
  this.done=this.finishers.length===this.balls.length;
 }
 observe(b){
  const pos=b.body.position,old=b.z;
  b.x=pos.x;b.y=pos.y;b.z=pos.z;const q=b.body.quaternion;b.q[0]=q.x;b.q[1]=q.y;b.q[2]=q.z;b.q[3]=q.w;
  b.p=this.course.progress(b.x,b.y,b.z);
  const event=type=>this.events.push({id:b.id,type,x:b.x,y:b.y,z:b.z,p:b.p,strength:1});
  const f=this.course.funnel;
  if(!b.inFunnel&&b.z> -11.2&&b.z<11.5&&b.y>f.throatY-1){b.inFunnel=true;event('vortex');}
  if(!b.throughHole&&b.y<f.throatY-.12&&Math.hypot(b.x,b.z)<f.throatRadius){b.throughHole=true;event('throat');}
  if(!b.outPipe&&b.throughHole&&b.z>24.7&&b.y<this.course.pipe.points.at(-1)[1]+4.9){b.outPipe=true;event('release');}
  if(b.finish===null&&b.z>=this.course.finish.z&&b.y>this.course.finish.y-.75&&b.y<this.course.finish.y+5&&b.outPipe){
   const mix=Math.min(1,Math.max(0,(this.course.finish.z-old)/Math.max(b.z-old,1e-9)));
   b.finish=this.time-STEP+STEP*mix;b.p=1;event('finish');
  }
 }
 ranking(){return [...this.balls].sort((a,b)=>a.finish!==null&&b.finish!==null?a.finish-b.finish||a.slot-b.slot:a.finish!==null?-1:b.finish!==null?1:b.p-a.p||a.slot-b.slot);}
}
