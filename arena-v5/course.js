import {hash,rng} from './random.js';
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
 constructor(seed=0){
  this.seed=seed;this.ballRadius=BALL_RADIUS;
  const r=rng(hash(String(seed)+'-world-course')),ph=r()*TAU,direction=r()>.5?1:-1;
  this.accent=[0x54f7ba,0x55bdf9,0xc3a3ff,0xffd26d][Math.floor(r()*4)];
  this.solids=[];
  this.funnel={x:0,y:61.05,z:0,radius:12,throatRadius:2.72,throatY:54.9};
  this.start={x:0,y:68,z:-51};this.finish={x:0,y:4.7,z:168};
  const upper=[];
  for(let i=0;i<=30;i++){
   const u=i/30;
   upper.push([Math.sin(Math.PI*u)*Math.sin(ph+u*5.2)*2.65*direction,69-8.25*u,-58+47.8*u]);
  }
  this.upper=upper;
  this.track('high',upper,5.25,1.9);
  // Raised backstop also prevents rebounds from leaving the starting grid.
  this.box('start-wall','rail',[0,70.05,-58.05],[5.55,1.05,.17]);
  this.makeFunnel();
  const ctrl=[[0,53.95,0],[0,51.25,0],[0,46.6,.5],[0,42.15,2.1],[0,38.75,5.1],[0,36.25,9.3],[0,35,14.4],[0,34.02,19.7],[0,33.15,24.5]];
  const pipe=[];
  for(let i=0;i<=72;i++)pipe.push(cat(ctrl,i/72*(ctrl.length-1)));
  this.pipe={points:pipe,radius:3.28};
  this.makePipe();
  const lower=[],lowFn=u=>{
   const envelope=Math.sin(Math.PI*u);
   return [
    direction*19*envelope*Math.sin(2.65*Math.PI*u+ph*.33),
    30.04-27.64*u,
    23.55+150*u];
  };
  for(let i=0;i<=100;i++)lower.push(lowFn(i/100));
  this.track('low',lower,6.1,2.22);
  this.finish={...xyz(lowFn((168-23.55)/150)),z:168};
  this.box('end-wall','rail',[0,3.8,173.42],[6.5,2.1,.20]);
  // Gentle angled peg gates on the upper course, then two powered solid arms
  // downstream. The same objects are consumed by the physics and renderer.
  const gateRow=(list,u,j,n)=>{
   const p=list[Math.round(u*(list.length-1))];
   for(let i=0;i<n;i++){
    const x=(i-(n-1)/2)*(n===3?3.3:4.4)+(r()-.5)*.8;
    this.solids.push({type:'sphere',id:'peg-'+j+'-'+i,kind:'bumper',position:[p[0]+x,p[1]+.52,p[2]+(r()-.5)*1.5],radius:.58+r()*.13});
   }
  };
  gateRow(upper,.47,'a',1);
  gateRow(lower,.25,'c',2);gateRow(lower,.41,'d',3);
  gateRow(lower,.67,'e',2);gateRow(lower,.83,'f',3);
  for(const [j,u] of [[1,.32],[2,.57],[3,.75]]){
   const p=lowFn(u),side=(r()<.5?-1:1)*(r()*.9+.55);
   this.box('spinner-'+j,'spinner',[p[0]+side,p[1]+.65,p[2]],[2.5+r()*.35,.30,.23],r()*TAU,{dynamic:true,phase:r()*TAU,omega:(r()<.5?-1:1)*(.78+r()*.8)});
  }
  this.anchors=[...upper.filter((_,i)=>i%4===0),[0,60.9,0],[0,54.9,0],...pipe.filter((_,i)=>i%6===0),...lower.filter((_,i)=>i%5===0)];
  this.bounds={min:{x:-35,y:1,z:-61},max:{x:35,y:74,z:177}};
  this.center={x:0,y:37.5,z:58};this.size={x:70,y:73,z:238};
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
 progress(x,y,z){return Math.max(0,Math.min(1,(z+51 + (z> -1&&z<23?Math.max(0,61-y)*.28:0))/219));}
}
