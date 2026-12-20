import {Course} from './course.js';
import {rng,hash,shuffle} from './random.js';
export {rng,hash,shuffle,freshSeed} from './random.js';
export const DT=1/60,RADIUS=.72,DIAMETER=RADIUS*2;
export const COLORS=['#e6ff64','#55cef5','#ff8967','#ac94ef','#64d9a2','#f19ebc','#f0c260','#bdc9dc'];
export function makeObstacles(seed){return new Course(seed).obstacles;}
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=u=>{u=clamp(u,0,1);return u*u*(3-2*u);};
// Sphere contacts in (longitudinal, lateral, height). Grounded bodies have
// a track reaction opposing vertical penetration; airborne ones exchange
// vertical momentum, so jumps genuinely alter contacts and outcomes.
export function resolvePair(a,b,restitution=.62,heightA=a.height||0,heightB=b.height||0){
 let dx=b.s-a.s,dy=b.lane-a.lane,dz=heightB-heightA;
 const d2=dx*dx+dy*dy+dz*dz;if(d2>=DIAMETER*DIAMETER)return null;
 const d=Math.sqrt(d2);if(d<1e-8){dx=a.slot<b.slot?1:-1;dy=dz=0;}
 const div=d<1e-8?1:d,nx=dx/div,ny=dy/div,nz=dz/div;
 const va=(a.height||0)>1e-4?1:0,vb=(b.height||0)>1e-4?1:0;
 const inv=2*(nx*nx+ny*ny)+(va+vb)*nz*nz;
 if(inv<1e-8)return 0;
 const push=Math.max(0,DIAMETER-d+.00005)/inv;
 a.s-=nx*push;b.s+=nx*push;a.lane-=ny*push;b.lane+=ny*push;
 if(va)a.height=Math.max(0,a.height-nz*push);if(vb)b.height=Math.max(0,b.height+nz*push);
 const closing=(b.speed-a.speed)*nx+(b.laneV-a.laneV)*ny+((b.vertical||0)-(a.vertical||0))*nz;
 if(closing>=0)return 0;
 const j=-(1+restitution)*closing/inv;
 a.speed-=j*nx;b.speed+=j*nx;a.laneV-=j*ny;b.laneV+=j*ny;
 if(va)a.vertical=(a.vertical||0)-j*nz;if(vb)b.vertical=(b.vertical||0)+j*nz;
 return -closing;
}
export class Race{
 constructor(entries,seed,options={}){if(entries.length<2||entries.length>24)throw Error('Нужно 2–24 шарика');this.seed=seed;this.course=new Course(seed);this.obstacles=this.course.obstacles;this.duration=clamp(Number(options.duration)||30,15,120);this.baseSpeed=this.course.length/this.duration*1.19;this.time=0;this.done=false;this.events=[];this.finishers=[];this.contactCount=0;this.obstacleContacts=0;
  const r=rng(hash(seed+'grid-v2')),slots=shuffle(entries.map((_,i)=>i),r),cols=Math.min(5,entries.length);
  this.balls=entries.map((e,i)=>{const slot=slots[i],rand=rng(hash(seed+'body-v2-'+slot)),s=10-Math.floor(slot/cols)*1.7;return{id:e.id,name:e.name,color:e.color,image:e.image,slot,rand,s,prevS:s,p:s/this.course.length,lane:(slot%cols-(cols-1)/2)*1.7,speed:0,v:0,laneV:0,target:0,pace:1,turbulence:0,hits:0,ballHits:0,boost:0,flash:0,jump:0,height:0,vertical:0,decision:0,hitCooldown:0,finish:null,tie:rand(),triggered:new Set(),vortex:null,spiral:null};});
 }
 hit(b,type='hit',strength=1){
  if(b.hitCooldown>0)return;
  b.hitCooldown=.12;b.flash=.15;b.hits++;if(type==='collision')b.ballHits++;
  this.events.push({id:b.id,type,p:b.p,strength:clamp(strength,.15,1)});
 }
 enterBowl(b,o){
  const dx=b.s-o.s;
  b.vortex=o;b.spiral={age:0,theta:Math.atan2(b.lane,dx),r:Math.max(2,Math.hypot(dx,b.lane)),
   spin:2.08+b.rand()*.64,sign:Math.sign(o.speed)||1,exit:false,lastX:dx,lastY:b.lane};
  this.events.push({id:b.id,type:'vortex',p:b.p,obstacleId:o.id});
 }
 bowlForce(b,h){
  const o=b.vortex,v=b.spiral,dx=b.s-o.s;v.age+=h;
  if(v.age<v.spin){
   const f=v.age/v.spin,r=v.r+(1.05-v.r)*smooth(f);
   v.theta+=h*v.sign*(2.62+f*3.48)*(0.86+Math.abs(o.speed)*.105);
   const targetX=r*Math.cos(v.theta),targetY=r*Math.sin(v.theta);
   const aimX=(targetX-v.lastX)/h+(targetX-dx)*5.8,aimY=(targetY-v.lastY)/h+(targetY-b.lane)*5.8;
   v.lastX=targetX;v.lastY=targetY;
   const steering=(5.4+smooth(v.age/.28)*7.5)*h;
   b.speed+=(aimX-b.speed)*steering;b.laneV+=(aimY-b.laneV)*steering;
  }else{
   const release=smooth((v.age-v.spin)/.48);
   const want=Math.max(9.8,this.baseSpeed*1.25);
   b.speed+=(want*release-b.speed)*h*(4.4+release*2.7);
   b.laneV+=(-b.lane*5.2-b.laneV*3.9)*h;
  }
  b.s+=b.speed*h;b.lane+=b.laneV*h;
  if(v.age>=v.spin&&b.s>=o.s+8.3&&Math.abs(b.lane)<this.course.halfWidth-RADIUS){
   b.vortex=null;b.spiral=null;
   this.events.push({id:b.id,type:'release',p:b.s/this.course.length,obstacleId:o.id});
  }
 }
 warp(b,o){
  const speed=b.speed,lateral=b.laneV;
  const c=Math.cos(o.twist),q=Math.sin(o.twist);
  const factor=1.07;
  b.s=o.exitS+.11;b.lane=o.exitLane;
  b.speed=Math.max(this.baseSpeed*.86,Math.abs(speed*c-lateral*q)*factor);
  b.laneV=clamp((lateral*c+speed*q)*factor,-9,9);
  b.boost=Math.max(b.boost,.58);
  this.events.push({id:b.id,type:'teleport',p:b.s/this.course.length,obstacleId:o.id,
   entryS:o.s,entryLane:o.lane,exitS:o.exitS,exitLane:o.exitLane});
 }

 solid(b,x,y,r,vx=0,vy=0){if(b.height>1.6)return;
  let dx=b.s-x,dy=b.lane-y,d=Math.hypot(dx,dy),min=RADIUS+r;if(d>=min)return;
  let nx,ny,push;
  const previousX=(b.prevContactS??b.s)-x,previousY=(b.prevContactLane??b.lane)-y;
  // Preserve the entry-side normal when the centre moves beyond a thin blade
  // or gate in a single substep; do not let an overlap teleport the ball through.
  if(dx*previousX+dy*previousY<0&&Math.hypot(previousX,previousY)>1e-5){
   const old=Math.hypot(previousX,previousY);nx=previousX/old;ny=previousY/old;
   push=min-(dx*nx+dy*ny)+.0001;
  }else if(d<.0001){nx=-1;ny=0;push=min+.0001;}
  else{nx=dx/d;ny=dy/d;push=min-d+.0001;}
  b.s+=nx*push;b.lane+=ny*push;
  const incoming=(b.speed-vx)*nx+(b.laneV-vy)*ny;
  if(incoming<0){b.speed-=(1.55*incoming)*nx;b.laneV-=(1.55*incoming)*ny;this.hit(b,'hit',-incoming/15);this.obstacleContacts++;}
 }

 forces(b,h){b.flash=Math.max(0,b.flash-h);b.hitCooldown=Math.max(0,b.hitCooldown-h);b.boost=Math.max(0,b.boost-h);b.decision-=h;
  if(b.decision<=0){b.decision=.6+b.rand()*.8;b.target=(b.rand()-.5)*6.8;b.pace=.92+b.rand()*.16;b.turbulence=(b.rand()-.5)*1.25;}
  if(b.height>0||b.vertical>0){b.vertical-=12*h;b.height+=b.vertical*h;if(b.height<0){b.height=0;b.vertical=b.vertical< -3?-b.vertical*.21:0;}}b.jump=b.height>0?1:0;
  if(b.vortex){this.bowlForce(b,h);return;}
  let slow=1;for(let o of this.obstacles)if(o.type==='slow'&&Math.abs(b.s-o.s)<4.5&&b.height<.8)slow=.44;
  const terrain=this.course.sample(b.s);
  const desired=this.baseSpeed*b.pace*slow*(b.boost>0?1.5:1);
  // Longitudinal gravity and air drag; contact impulses change current speed.
  const rollGravity=b.height<.08?clamp(-terrain.slope*12,-2.2,3.8):0;
  b.speed+=((desired-b.speed)*(b.height>.12?.68:1.55)+rollGravity)*h;
  const bankDrift=b.height<.08?-terrain.bank*9:0;
  const curveDrift=clamp(-terrain.curvature*b.speed*b.speed*.075,-3.3,3.3);
  const centering=(b.target-b.lane)*(b.height>.12?.22:1.85);
  b.prevContactS=b.s;b.prevContactLane=b.lane;
  b.laneV+=(centering+(b.turbulence||0)+bankDrift+curveDrift-b.laneV*(b.height>.12?.42:1.7))*h;b.s+=b.speed*h;b.lane+=b.laneV*h;
  for(let o of this.obstacles){const near=b.s-o.s;if(Math.abs(near)>9)continue;
   if(o.type==='spinner'){let angle=this.time*o.speed+o.phase;for(let k=0;k<2;k++){let a=angle+k*Math.PI/2,ux=Math.sin(a),uy=Math.cos(a),projection=clamp(near*ux+b.lane*uy,-4,4),x=o.s+ux*projection,y=uy*projection;this.solid(b,x,y,.24,Math.cos(a)*o.speed*projection,-Math.sin(a)*o.speed*projection);}}
   if(o.type==='bumper'){let y=o.lane+Math.sin(this.time*o.speed+o.phase)*1.1;this.solid(b,o.s,y,1.15,0,Math.cos(this.time*o.speed+o.phase)*o.speed*1.1);}
   if(o.type==='gate'){let center=Math.sin(this.time*o.speed+o.phase)*2.1;for(let side of [-1,1]){const y=side<0?clamp(b.lane,-5.4,center-1.55):clamp(b.lane,center+1.55,5.4);this.solid(b,o.s,y,.28,0,Math.cos(this.time*o.speed+o.phase)*o.speed*2.1);}}
   if(b.triggered.has(o.id))continue;
   if(o.type==='vortex'){
    if(b.height<.68&&near<1&&near>=-7&&Math.hypot(near,b.lane)<=6.96){
     b.triggered.add(o.id);this.enterBowl(b,o);break;
    }
    continue;
   }
   if(o.type==='teleport'){
    if(b.height<1.6&&near>-o.radius&&near<o.radius&&Math.hypot(near,(b.lane-o.lane)*1.02)<o.radius){
     b.triggered.add(o.id);this.warp(b,o);break;
    }
    continue;
   }
   if(o.type==='spring'){
    const center=o.lane+Math.sin(this.time*o.speed+o.phase)*.85;
    if(near> -o.radius&&near<o.radius&&Math.hypot(near,b.lane-center)<o.radius&&b.height<.58){
     b.triggered.add(o.id);
     b.vertical=6.2+Math.min(3.4,Math.max(0,b.speed)*.16);
     b.laneV+=Math.sign(b.lane-center||Math.cos(o.phase))*3.6;
     b.height=Math.max(.08,b.height);
     this.events.push({id:b.id,type:'spring',p:b.p,obstacleId:o.id});
    }
    continue;
   }
   if(near>=-1&&near<8){
    b.triggered.add(o.id);
    if(o.type==='boost'&&Math.abs(b.lane-o.lane)<3.05){b.boost=1.85;this.events.push({id:b.id,type:'boost',p:b.p,obstacleId:o.id});}
    if(o.type==='jump'){b.vertical=Math.max(b.vertical,5.25+b.rand());b.height=Math.max(.05,b.height);this.events.push({id:b.id,type:'jump',p:b.p,obstacleId:o.id});}
   }
  }
 }
 step(dt=DT){if(this.done)return;this.events=[];const before=this.time;for(const b of this.balls)b.prevS=b.s;
  for(let sub=0;sub<2;sub++){const h=dt/2;this.time+=h;for(const b of this.balls)if(b.finish===null)this.forces(b,h);const bodies=this.balls.filter(b=>b.finish===null).sort((a,b)=>a.slot-b.slot);
   for(let iter=0;iter<6;iter++){for(let i=0;i<bodies.length;i++)for(let j=i+1;j<bodies.length;j++){const a=bodies[i],b=bodies[j];if(Math.abs(a.s-b.s)>DIAMETER)continue;const inBowl=a.vortex||b.vortex;
     const impact=inBowl?resolvePair(a,b,.62,this.course.pose(a).y,this.course.pose(b).y):resolvePair(a,b);if(impact!==null&&impact>.6&&iter===0){this.contactCount++;this.hit(a,'collision',impact/13);this.hit(b,'collision',impact/13);}}
    for(const b of bodies){if(!b.vortex){const limit=this.course.halfWidth-RADIUS;if(Math.abs(b.lane)>limit){b.lane=clamp(b.lane,-limit,limit);b.laneV*=-.65;}b.s=Math.max(.2,b.s);}else if(b.spiral.age<b.spiral.spin){let dx=b.s-b.vortex.s,rad=Math.hypot(dx,b.lane);if(rad>7.2){b.s=b.vortex.s+dx/rad*7.2;b.lane=b.lane/rad*7.2;}}}
   }
   for(const b of bodies){b.speed=clamp(b.speed,b.vortex?-36:-this.baseSpeed*.85,b.vortex?38:this.baseSpeed*2.6);
    b.laneV=clamp(b.laneV,b.vortex?-34:-14,b.vortex?34:14);}
  }
  for(const b of this.balls){b.p=clamp(b.s/this.course.length,0,1);b.v=b.speed/this.baseSpeed;if(b.finish===null&&b.s>=this.course.length&&!b.vortex){const f=clamp((this.course.length-b.prevS)/(b.s-b.prevS||1),0,1);b.finish=before+dt*f;b.p=1;this.events.push({id:b.id,type:'finish',p:1});}}
  this.finishers=this.balls.filter(b=>b.finish!==null).sort((a,b)=>a.finish-b.finish||a.tie-b.tie);this.done=this.finishers.length===this.balls.length;
 }
 ranking(){return [...this.balls].sort((a,b)=>a.finish!==null&&b.finish!==null?a.finish-b.finish||a.tie-b.tie:a.finish!==null?-1:b.finish!==null?1:b.p-a.p||a.tie-b.tie);}
}
