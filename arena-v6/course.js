import {hash,rng} from '../arena-v5/random.js';
export const BALL_RADIUS=.68;
const TAU=Math.PI*2;
const length=p=>Math.hypot(...p);
const norm=p=>{const d=length(p)||1;return p.map(a=>a/d)};
const add=(a,b)=>a.map((v,i)=>v+b[i]);
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const mul=(a,f)=>a.map(v=>v*f);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const xyz=([x,y,z])=>({x,y,z});
const cat=(p,t)=>[0,1,2].map(j=>{
 const k=Math.min(p.length-2,Math.floor(t)),u=t-k,a=p[Math.max(0,k-1)][j],b=p[k][j],c=p[k+1][j],d=p[Math.min(p.length-1,k+2)][j];
 return .5*((2*b)+(-a+c)*u+(2*a-5*b+4*c-d)*u*u+(-a+3*b-3*c+d)*u*u*u)
});
export class Course {
 constructor(seed=0,field=6){
  const count=Math.max(2,Math.min(24,Number(field)||6));
  const delta=count<6?(count-6)*9:(count-6)*(56/18);
  const LOWER=280+delta,LIFT=27+delta*.162,OUT=23.55,END=OUT+LOWER,FINISH=END-5.8;
  this.seed=seed;this.ballRadius=BALL_RADIUS;this.field=count;this.roadLength=LOWER;
  const r=rng(hash(String(seed)+'-world-course-long')),ph=r()*TAU,direction=r()>.5?1:-1;
  this.accent=[0x54f7ba,0x55bdf9,0xc3a3ff,0xffd26d][Math.floor(r()*4)];
  this.solids=[];
  this.funnel={x:0,y:61.05+LIFT,z:0,radius:12,throatRadius:2.72,throatY:54.9+LIFT};
  this.start={x:0,y:68+LIFT,z:-51};this.finish={x:0,y:4.7,z:FINISH};
  const upper=[];
  for(let i=0;i<=30;i++){
   const u=i/30;
   upper.push([Math.sin(Math.PI*u)*Math.sin(ph+u*5.2)*2.65*direction,69+LIFT-8.25*u,-58+47.8*u]);
  }
  this.upper=upper;
  this.track('high',upper,5.25,1.9);
  // Raised backstop also prevents rebounds from leaving the starting grid.
  this.box('start-wall','rail',[0,70.05+LIFT,-58.05],[5.55,1.05,.17]);
  this.makeFunnel();
  const ctrl=[[0,53.95,0],[0,51.25,0],[0,46.6,.5],[0,42.15,2.1],[0,38.75,5.1],[0,36.25,9.3],[0,35,14.4],[0,34.02,19.7],[0,33.15,24.5]];
  const pipe=[];
  for(let i=0;i<=72;i++){const p=cat(ctrl,i/72*(ctrl.length-1));p[1]+=LIFT;pipe.push(p);}
  this.pipe={points:pipe,radius:3.28};
  this.makePipe();
  const lower=[],lowFn=u=>{
   const cover=Math.sin(Math.PI*u)**2;
   const wave=Math.sin(4.5*Math.PI*u+ph*.33),chicane=Math.sin(8*Math.PI*u+ph*.17);
   return [
    direction*cover*(27*wave+5.25*chicane),
    30.04+LIFT-(27.64+LIFT)*u+2.55*cover*Math.sin(4.1*Math.PI*u+ph*.13),
    OUT+LOWER*u];
  };
  for(let i=0;i<=144;i++)lower.push(lowFn(i/144));
  this.track('low',lower,6.6,2.4);
  this.finish={...xyz(lowFn((FINISH-OUT)/LOWER)),z:FINISH};
  this.box('end-wall','rail',[0,4.0,END-.12],[7.14,2.35,.20]);
  // One safety-cleared pin on the high approach and staggered pin alleys below.
  const gateRow=(list,u,j,n,offset=0)=>{
   const at=Math.round(u*(list.length-1)),p=list[at];
   const tang=sub(list[Math.min(at+1,list.length-1)],list[Math.max(0,at-1)]),lat=norm([tang[2],0,-tang[0]]);
   for(let i=0;i<n;i++){
    const x=(i-(n-1)/2)*(n===3?3.15:4.3)+offset+(r()-.5)*.49;
    const h=(j==='a'?1.55:1.75)+r()*.52,rad=.53+r()*.13;const a=(r()-.5)*.32;
    const q=add(p,mul(lat,x));
    this.solids.push({type:'cylinder',id:'post-'+j+'-'+i,kind:'post',position:[q[0],q[1]+h/2-.16,q[2]+(r()-.5)*1.06],radius:rad,
      radiusTop:rad*.92,radiusBottom:rad,height:h,segments:12,quaternion:[0,0,Math.sin(a/2),Math.cos(a/2)],style:n===3?'alley':'chicane'});
   }
  };
  gateRow(upper,.48,'a',1,0);
  gateRow(lower,.13,'b',2,-.54*direction);gateRow(lower,.224,'c',3,.46*direction);
  gateRow(lower,.384,'d',2,.76*direction);gateRow(lower,.445,'e',2,-.68*direction);
  gateRow(lower,.628,'f',3);gateRow(lower,.715,'g',2,.87*direction);
  gateRow(lower,.861,'h',3,-.24*direction);gateRow(lower,.936,'i',2,.73*direction);
  for(const [j,u] of [[1,.176],[2,.31],[3,.51],[4,.755],[5,.887]]){
   const p=lowFn(u),side=(r()<.5?-1:1)*(r()*1.04+.56);
   this.box('spinner-'+j,'spinner',[p[0]+side,p[1]+.65,p[2]],[2.46+r()*.51,.32,.23],r()*TAU,{dynamic:true,phase:r()*TAU,omega:(r()<.5?-1:1)*(.92+r()*1.02)});
  }
  this.anchors=[...upper.filter((_,i)=>i%4===0),[0,60.9+LIFT,0],[0,54.9+LIFT,0],...pipe.filter((_,i)=>i%6===0),...lower.filter((_,i)=>i%6===0)];
  this.bounds={min:{x:-43,y:1,z:-61},max:{x:43,y:74+LIFT,z:END+3}};
  this.center={x:0,y:(75+LIFT)/2,z:(END-58)/2};this.size={x:86,y:73+LIFT,z:END+64};
 }
 box(id,kind,position,half,yaw=0,more={}){
  this.solids.push({id,kind,type:'box',position,half,quaternion:[0,Math.sin(yaw/2),0,Math.cos(yaw/2)],...more});
 }
 mesh(id,kind,vs,is,more={}){
  this.solids.push({id,kind,type:'mesh',vertices:vs.flat(),indices:is,...more});
 }
 track(id,pts,width,railHeight){
  const floor=[],left=[],right=[],fi=[];
  for(let i=0;i<pts.length;i++){
   const c=pts[i],d=sub(pts[Math.min(pts.length-1,i+1)],pts[Math.max(0,i-1)]);
   const lat=mul(norm([d[2],0,-d[0]]),width);
   const l=sub(c,lat),r=add(c,lat);
   if(id==='low'){
     const d0=sub(c,pts[Math.max(0,i-2)]),d1=sub(pts[Math.min(pts.length-1,i+2)],c);
     const a0=norm([d0[0],0,d0[2]]),a1=norm([d1[0],0,d1[2]]);
     const fade=Math.min(1,i/14,(pts.length-1-i)/13);
     const bank=Math.max(-.68,Math.min(.68,cross(a0,a1)[1]*4.15))*fade;
     l[1]+=bank;r[1]-=bank;
   }
   floor.push(l,c,r);left.push(l);right.push(r);
   if(i){const a=(i-1)*3,b=i*3;
    fi.push(a,b,a+1,a+1,b,b+1,a+1,b+1,a+2,a+2,b+1,b+2);

   }
  }
  this.mesh('surface-'+id,'track',floor,fi,{section:id});
  if(id==='high'){
   const roof=floor.map(p=>add(p,[0,2.85,0])), reversed=[];
   for(let i=0;i<fi.length;i+=3)reversed.push(fi[i],fi[i+2],fi[i+1]);
   this.mesh('roof-'+id,'ceiling',roof,reversed,{section:id});
  }
  for(const [side,line] of [['L',left],['R',right]])for(let i=0;i<line.length-1;i+=3){
    const from=line[i],to=line[Math.min(i+3,line.length-1)],d=sub(to,from),u=add(mul(add(from,to),.5),[0,1.35,0]);
    this.box('rail-'+id+side+i,'rail',u,[.27,2.1,Math.hypot(d[0],d[2])*.5+.28],Math.atan2(d[0],d[2]),{section:id});
  }
 }
 makeFunnel(){
  const o=this.funnel,v=[],tr=[],rings=10,count=44;
  for(let j=0;j<=rings;j++){
   const u=j/rings,rad=o.throatRadius+(o.radius-o.throatRadius)*u;
   const y=o.throatY+(o.y-o.throatY)*(.39*u+.61*u*u);
   for(let i=0;i<count;i++){
    const a=TAU*i/count;
    v.push([Math.cos(a)*rad,y,Math.sin(a)*rad]);
    if(j){const k=(i+1)%count,a0=(j-1)*count+i,a1=(j-1)*count+k,b0=j*count+i,b1=j*count+k;tr.push(a0,a1,b0,a1,b1,b0);}
   }
  }
  this.mesh('bowl-surface','funnel',v,tr);
  const wr=[],wi=[];
  for(let i=0;i<count;i++){
   const a=TAU*i/count, x=Math.cos(a)*o.radius,z=Math.sin(a)*o.radius;
   wr.push([x,o.y-.09,z],[x,o.y+3.4,z]);
   const b=TAU*(i+.5)/count;
   if(!(Math.sin(b)<-.7&&Math.abs(Math.cos(b)*o.radius)<6.65)){
    const k=(i+1)%count,a0=i*2,a1=a0+1,b0=k*2,b1=b0+1;
    wi.push(a0,b0,a1,a1,b0,b1);
   }
  }
  this.mesh('bowl-rim','rail',wr,wi,{section:'funnel'});
 }
 makePipe(){
  const pts=this.pipe.points,r=this.pipe.radius,v=[],tr=[],n=24;
  for(let i=0;i<pts.length;i++){
   const center=pts[i],dir=norm(sub(pts[Math.min(pts.length-1,i+1)],pts[Math.max(0,i-1)]));
   const side=[1,0,0],up=cross(dir,side);
   for(let j=0;j<n;j++){
    const a=TAU*j/n;
    v.push(add(center,add(mul(side,Math.cos(a)*r),mul(up,Math.sin(a)*r))));
    if(i){
      const k=(j+1)%n,a0=(i-1)*n+j,a1=(i-1)*n+k,b0=i*n+j,b1=i*n+k;
      tr.push(a0,b0,a1,a1,b0,b1);
    }
   }
  }
  this.mesh('curved-outlet','pipe',v,tr);
 }
 grid(slot,count){
  const cols=Math.min(6,count),row=Math.floor(slot/cols),col=slot%cols;
  const z=-51+row*1.72,u=(z+58)/47.8;
  const f=u*(this.upper.length-1),k=Math.floor(f),p=this.upper[k],q=this.upper[k+1];
  const center=add(p,mul(sub(q,p),f-k)),dir=sub(q,p),side=norm([dir[2],0,-dir[0]]);
  const shifted=add(center,mul(side,(col-(cols-1)/2)*1.47));
  shifted[1]+=(shifted[2]-center[2])*(dir[1]/dir[2])+BALL_RADIUS+.13;
  return shifted;
 }
 progress(x,y,z){return Math.max(0,Math.min(1,(z+51 + (z> -1&&z<23?Math.max(0,this.funnel.y-y)*.28:0))/(this.finish.z+51)));}
}
