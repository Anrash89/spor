import * as T from '../docs/vendor/three.module.js';
import {Course} from './course.js';
import {rng,hash} from './random.js';
import {SoftwareRenderer} from './software-renderer.js';
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),INK=0x19172b,LIME=0xe6ec7d,ORANGE=0xff704a;
export class World{
 constructor(canvas,labels){this.canvas=canvas;this.labels=labels;this.scene=new T.Scene();this.scene.matrixWorldAutoUpdate=true;this.scene.background=new T.Color('#ded9ed');this.scene.fog=new T.Fog('#ded9ed',195,850);try{this.renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});}catch{this.renderer=new SoftwareRenderer(canvas);}this.baseRatio=Math.min(devicePixelRatio||1,matchMedia("(pointer:coarse)").matches?1:1.25);this.quality=1;this.renderer.setPixelRatio(this.baseRatio);this.renderer.shadowMap.enabled=false;this.renderer.shadowMap.type=T.PCFSoftShadowMap;this.renderer.outputColorSpace=T.SRGBColorSpace;this.renderer.toneMapping=T.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.04;
  this.camera=new T.PerspectiveCamera(45,1,.1,2200);this.camera.position.set(90,110,100);this.look=V();this.lookVelocity=V();this.cameraFocus=null;this.focusAt=0;this.headingAngle=null;this.trackAim=V();this.scene.add(new T.HemisphereLight(0xf3eeff,0x827aa7,1.45));const sun=new T.DirectionalLight(0xfff4e3,2.15);sun.position.set(80,160,50);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-200,right:200,top:200,bottom:-200,near:1,far:600});sun.shadow.normalBias=.04;this.scene.add(sun);
  this.gradient=new T.DataTexture(new Uint8Array([80,150,205,255]),4,1,T.RedFormat);this.gradient.needsUpdate=true;this.gradient.magFilter=T.NearestFilter;this.gradient.minFilter=T.NearestFilter;this.root=new T.Group();this.ballGroup=new T.Group();this.scene.add(this.root,this.ballGroup);this.balls=new Map();this.effects=[];this.mode=1;this.followId=null;this.yaw=0;this.zoom=1;this.drag=null;this.pointerMap=new Map();this.pinchDistance=0;this.manualUntil=0;this.orbitControls();new ResizeObserver(()=>this.resize()).observe(canvas.parentElement);this.resize();
 }
 mat(color,extra={}){return new T.MeshPhongMaterial({color,shininess:36,specular:0x888198,...extra});}
 glow(color){return new T.MeshBasicMaterial({color});}
 mesh(geo,mat,parent=this.root){const m=new T.Mesh(geo,mat);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
 outline(m){const l=new T.LineSegments(new T.EdgesGeometry(m.geometry,32),new T.LineBasicMaterial({color:0x403525,transparent:true,opacity:.6}));m.add(l);return m;}
 box(w,h,d,color,pos,parent=this.root,edge=false){const m=this.mesh(new T.BoxGeometry(w,h,d),this.mat(color),parent);m.position.copy(pos);if(edge)this.outline(m);return m;}
 disposeGroup(g){const gs=new Set(),ms=new Set(),ts=new Set();g.traverse(o=>{if(o.geometry)gs.add(o.geometry);if(o.material)for(const m of Array.isArray(o.material)?o.material:[o.material]){ms.add(m);if(m.map)ts.add(m.map);}});gs.forEach(v=>v.dispose());ms.forEach(v=>v.dispose());ts.forEach(v=>v.dispose());g.clear();}
 at(p,lane=0){return this.course.at(Math.max(0,Math.min(1,p))*this.course.length,lane);}
 heading(p){return this.course.heading(p*this.course.length);}
 generate(seed){this.disposeGroup(this.root);this.course=new Course(seed);this.curve=this.course.curve;this.length=this.course.length;this.accent=[0xac83fa,0xd975a3,0x73c5cd,0x8d99fd][hash(seed)%4];const r=rng(hash(seed+'architecture-v2'));this.obstacles=this.course.obstacles.map(o=>({...o}));const C=this.course;
  this.ribbon(-5.19,5.19,-.64,0x48366e);this.ribbon(-5.1,5.1,0,0xefdfd9);this.wall(-5.1);this.wall(5.1);
  this.rim(-5.1);this.rim(5.1);
  this.ribbon(-4.55,-4.4,.045,0x9f87ca,true);this.ribbon(4.4,4.55,.045,0x9f87ca,true);
  // Panel seams, numbered service pads and illuminated supports.
  for(let s=3;s<this.length;s+=12){if(this.isBowl(s))continue;let g=new T.Group();this.root.add(g);g.position.copy(C.at(s));g.rotation.order='YXZ';g.rotation.y=C.heading(s);g.rotation.x=-Math.asin(C.sample(s).slope);this.box(9.4,.025,.035,0xc8b5c8,V(0,.035,0),g);for(let side of [-1,1]){const strip=this.mesh(new T.BoxGeometry(.18,.025,1.25),this.glow(this.accent),g);strip.position.set(side*4.35,.055,0);}if(Math.round(s)%4===3){this.box(.45,g.position.y+12,.45,0x6e5f91,V(0,-(g.position.y+12)/2,0),g);}}
  const floor=this.mesh(new T.PlaneGeometry(1600,1600),this.mat(0xcac1dc));floor.rotation.x=-Math.PI/2;floor.position.y=-13;floor.castShadow=false;
  for(let i=-12;i<=8;i++){const x=i*18;const a=this.mesh(new T.PlaneGeometry(.06,440),this.glow(0xbdb3ce));a.rotation.x=-Math.PI/2;a.position.set(C.center.x+x,-12.9,C.center.z);const b=this.mesh(new T.PlaneGeometry(440,.06),this.glow(0xbdb3ce));b.rotation.x=-Math.PI/2;b.position.set(C.center.x,-12.9,C.center.z+x);}
  for(let i=0;i<9;i++){const angle=r()*Math.PI*2,rad=Math.max(C.size.x,C.size.z)*.55+20+r()*45,x=C.center.x+Math.cos(angle)*rad,z=C.center.z+Math.sin(angle)*rad,h=8+r()*30;let tower=this.box(4+r()*6,h,4+r()*6,0xc2b7d6,V(x,h/2-12,z),this.root,true);const bar=this.mesh(new T.BoxGeometry(.12,h*.7,.14),this.glow(i%4===0?ORANGE:0xa69abb));bar.position.set(x-2,h/2-12,z+3.1);}
  for(let i=0;i<10;i++){const p=(i+.4)/10,q=this.at(p,8),g=new T.Group();this.root.add(g);g.position.copy(q);g.rotation.y=this.heading(p);this.box(.2,2,.2,0x607a9c,V(0,1,0),g);this.sign(String(i+1).padStart(2,'0'),2.2,.9,V(0,2.5,0),g,0x263956,this.accent);}
  for(let o of this.obstacles)this.makeObstacle(o);
  this.gate(12/this.length,'СТАРТ');this.gate(.994,'ФИНИШ');for(let j=0;j<3;j++)for(let i=0;i<12;i++){let p=.985+j*.0015,q=this.at(p,(i-5.5)*.8),m=this.mesh(new T.PlaneGeometry(.8,.65),this.glow((i+j)%2?0x263653:0xffedcd));m.rotation.x=-Math.PI/2;m.rotation.z=-this.heading(p);m.position.copy(q);m.position.y+=.05;}
  if(!this.renderer.isSoftware)this.batchScenery();this.zoom=1;this.yaw=0;this.manualUntil=0;this.cameraFocus=null;this.focusAt=0;this.headingAngle=null;
 }
 // Batch static trim and supports into spatial chunks; moving traps are never batched.
 batchScenery(){
  this.root.updateMatrixWorld(true);
  const groups=new Map(),normal=new T.Matrix3(),point=V(),nrm=V();
  this.root.traverse(mesh=>{
   const geo=mesh.geometry,mat=mesh.material;
   if(!mesh.isMesh||!mat||Array.isArray(mat)||mat.map||mat.transparent||!geo?.attributes.normal||mesh.userData.surface||geo.type!=='BoxGeometry')return;
   for(let p=mesh;p!==this.root;p=p.parent)if(p.userData.dynamic)return;
   const box=mesh.matrixWorld.elements,size=60;
   const key=[Math.floor(box[12]/size),Math.floor(box[14]/size),mat.type,mat.color.getHex(),mat.side].join('/');
   if(!groups.has(key))groups.set(key,[]);
   groups.get(key).push(mesh);
  });
  for(const list of groups.values()){
   if(list.length<2)continue;
   const mat=list[0].material,aa=[],bb=[],ii=[],materials=new Set();
   for(const mesh of list){
    const g=mesh.geometry,pos=g.attributes.position,n=g.attributes.normal,base=aa.length/3,ix=g.index;
    normal.getNormalMatrix(mesh.matrixWorld);
    for(let i=0;i<pos.count;i++){
     point.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld);aa.push(point.x,point.y,point.z);
     nrm.fromBufferAttribute(n,i).applyNormalMatrix(normal);bb.push(nrm.x,nrm.y,nrm.z);
    }
    for(let i=0;i<(ix?.count??pos.count);i++)ii.push(base+(ix?ix.getX(i):i));
    mesh.removeFromParent();g.dispose();if(mesh.material!==mat)materials.add(mesh.material);
    for(const child of mesh.children){child.geometry?.dispose();child.material?.dispose();}
   }
   materials.forEach(m=>m.dispose());
   const geometry=new T.BufferGeometry();
   geometry.setAttribute('position',new T.Float32BufferAttribute(aa,3));geometry.setAttribute('normal',new T.Float32BufferAttribute(bb,3));geometry.setIndex(ii);geometry.computeBoundingSphere();
   this.mesh(geometry,mat);
  }
 }
 isBowl(s,lane=0){return this.obstacles.some(o=>o.type==='vortex'&&Math.hypot(o.s-s,lane)<6.94);}
 // Continuous connected strips, with smooth shared normals and a uniform
 // cross-section. The bowl slightly overlaps the apron; no sky holes at its rim.
 ribbon(left,right,y,color,emissive=false){
  const pos=[],idx=[],N=Math.max(230,Math.ceil(this.length*(this.renderer.isSoftware?.65:1.35)));
  const W=right-left>8?(this.renderer.isSoftware?5:9):1,skip=right-left>8?6.72:6.82;
  for(let i=0;i<=N;i++)for(let j=0;j<=W;j++){const v=this.at(i/N,left+(right-left)*j/W);pos.push(v.x,v.y+y,v.z);}
  for(let i=0;i<N;i++)for(let j=0;j<W;j++){
   const a=i*(W+1)+j,s=(i+.5)/N*this.length,lane=left+(right-left)*(j+.5)/W;
   if(this.obstacles.some(o=>o.type==='vortex'&&Math.hypot(s-o.s,lane)<skip))continue;
   idx.push(a,a+1,a+W+1,a+1,a+W+2,a+W+1);
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setIndex(idx);geo.computeVertexNormals();
  const mat=emissive?new T.MeshBasicMaterial({color,side:T.DoubleSide}):this.mat(color,{side:T.DoubleSide});
  const m=this.mesh(geo,mat);m.userData.surface=true;
 }
 wall(side){
  const pos=[],idx=[],N=Math.max(270,Math.round(this.length*1.2));
  for(let i=0;i<=N;i++){
   const p=this.at(i/N,side);pos.push(p.x,p.y+.83,p.z,p.x,p.y-.64,p.z);
   if(i<N&&!this.isBowl((i+.5)/N*this.length,side)){const a=i*2;idx.push(a,a+1,a+2,a+1,a+3,a+2);}
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();
  this.mesh(g,this.mat(0x5c4681,{side:T.DoubleSide}));
 }
 rim(lane){
  // Rounded lip swept along each uninterrupted part of the track.
  const chunks=[];let run=[];
  for(let n=0,N=Math.max(150,Math.ceil(this.length));n<=N;n++){
   const s=n/N*this.length;
   if(this.isBowl(s,lane)){if(run.length>2)chunks.push(run);run=[];continue;}
   const q=this.course.at(s,lane);q.y+=.86;run.push(q);
  }
  if(run.length>2)chunks.push(run);
  for(const pts of chunks){const curve=new T.CatmullRomCurve3(pts),g=new T.TubeGeometry(curve,Math.max(14,pts.length),.18,7,false);
   this.mesh(g,this.mat(0x9675cd));}
 }
 sign(text,w,h,pos,parent,bg=0x2e466b,fg=0xf8c24d){const c=document.createElement('canvas');c.width=512;c.height=128;const x=c.getContext('2d');x.fillStyle='#'+bg.toString(16).padStart(6,'0');x.fillRect(0,0,512,128);x.fillStyle='#'+fg.toString(16).padStart(6,'0');x.font='800 66px sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText(text,256,66,470);let t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;const m=this.mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:t,side:T.DoubleSide}),parent);m.position.copy(pos);return m;}
 gate(p,label){const g=new T.Group();this.root.add(g);g.position.copy(this.at(p));g.rotation.y=this.heading(p);for(let side of[-1,1]){this.box(.5,5,.5,0x435f8a,V(side*5.5,2.5,0),g);let l=this.mesh(new T.BoxGeometry(.12,4,.12),this.glow(this.accent),g);l.position.set(side*5.5,2.5,.3);}this.box(11.5,1.7,.4,0x293d5d,V(0,5,0),g);this.sign(label,9.5,1.35,V(0,5,.22),g,0x293d5d,this.accent);}
 makeObstacle(o){let g=new T.Group();g.userData.dynamic=true;this.root.add(g);o.group=g;g.position.copy(this.course.at(o.s));g.rotation.order='YXZ';g.rotation.y=this.course.heading(o.s);g.rotation.x=-Math.asin(this.course.sample(o.s).slope);
  if(o.type==='spinner'){this.box(.6,1.8,.6,0x594a35,V(0,.9,0),g);const rotor=new T.Group();g.add(rotor);rotor.position.y=.7;o.rotor=rotor;for(let a=0;a<2;a++){const arm=this.box(.48,.55,8,0xff5d3b,V(),rotor,true);arm.rotation.y=a*Math.PI/2;const stripe=this.mesh(new T.BoxGeometry(.12,.57,7.5),this.glow(0xffbc92),rotor);stripe.rotation.y=a*Math.PI/2;}const hub=this.mesh(new T.CylinderGeometry(.65,.65,.5,20),this.mat(0x303b55),rotor);hub.position.y=.2;}
  if(o.type==='bumper'){const moving=new T.Group();g.add(moving);o.moving=moving;const b=this.mesh(new T.CylinderGeometry(1.15,1.2,1.3,12),this.mat(0x8364b3),moving);b.position.y=.65;const ring=this.mesh(new T.TorusGeometry(1.16,.12,4,20),this.glow(0xff5d3b),moving);ring.rotation.x=Math.PI/2;ring.position.y=.7;this.sign('!',1.1,.7,V(0,1.32,0),moving,0x8364b3,ORANGE).rotation.x=-Math.PI/2;}
  if(o.type==='gate'){o.gates=[];for(let side of[-1,1]){const gate=this.box(4,.8,.55,0xe8786c,V(side*3.5,.4,0),g,true);o.gates.push(gate);const light=this.mesh(new T.BoxGeometry(3.8,.06,.6),this.glow(ORANGE),gate);light.position.y=.45;}this.box(.3,3,.3,0x4a658d,V(-5.5,1.5,0),g);this.box(.3,3,.3,0x4a658d,V(5.5,1.5,0),g);this.box(11.3,.25,.25,0x4a658d,V(0,3,0),g);}
  if(o.type==='slow'){this.surfacePatch(o.s-4.5,o.s+4.5,-4.65,4.65,.13,0xa75369);for(let i=0;i<7;i++)this.surfacePatch(o.s-4+i*1.3,o.s-3.87+i*1.3,-4.55,4.55,.17,0xe495a5);this.sign('BRAKE',3,.65,V(0,.22,0),g,0x82374b,0xffd4ba).rotation.x=-Math.PI/2;}
  if(o.type==='boost'){this.surfacePatch(o.s-3,o.s+3,o.lane-2.4,o.lane+2.4,.13,0x468f94);for(let i=0;i<4;i++)this.surfacePatch(o.s-2+i*1.2,o.s-1.82+i*1.2,o.lane-1.6,o.lane+1.6,.17,LIME);}
  if(o.type==='jump'){const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute([-4.7,0,-2,4.7,0,-2,-4.7,.85,1.6,4.7,.85,1.6],3));geo.setIndex([0,2,1,1,2,3]);geo.computeVertexNormals();this.mesh(geo,this.mat(0xffb779,{side:T.DoubleSide}),g);const b=this.mesh(new T.BoxGeometry(9.4,.1,.2),this.glow(this.accent),g);b.position.set(0,.85,1.6);}
  if(o.type==='vortex')this.makeFunnel(o,g);
  if(o.type==='teleport')this.makePortal(o,g);
  if(o.type==='spring')this.makeSpring(o,g);

 }
 makeFunnel(o,g){
  g.rotation.set(0,0,0);g.position.set(0,0,0);
  const verts=[],colors=[],indices=[],N=this.renderer.isSoftware?40:76,R=this.renderer.isSoftware?13:24;
  const pale=new T.Color(0xe1b9ff),deep=new T.Color(0x493376),tilt=new T.Color(0x8566be);
  for(let ring=0;ring<=R;ring++)for(let j=0;j<=N;j++){
   const f=ring/R,rad=Math.max(.018,f*7.26),a=j/N*Math.PI*2,q=this.course.bowlAt(o,o.s+Math.cos(a)*rad,Math.sin(a)*rad);
   verts.push(q.x,q.y+.013,q.z);
   const c=deep.clone().lerp(tilt,Math.min(1,f*1.4)).lerp(pale,f**2);
   colors.push(c.r,c.g,c.b);
   if(ring<R&&j<N){const k=ring*(N+1)+j;indices.push(k,k+1,k+N+1,k+1,k+N+2,k+N+1);}
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.setIndex(indices);geo.computeVertexNormals();
  this.mesh(geo,this.mat(this.renderer.isSoftware?0xa78bd5:0xffffff,{vertexColors:!this.renderer.isSoftware,side:T.DoubleSide}),g);
  for(let copy=0;copy<2;copy++){
   const path=[];
   for(let j=0;j<=130;j++){
    const u=j/130,a=(copy+u*4.3)*Math.PI*(o.spinSign||Math.sign(o.speed)||1),r=6.9-u*6.23;
    const q=this.course.bowlAt(o,o.s+Math.cos(a)*r,Math.sin(a)*r);q.y+=.045;path.push(q);
   }
   this.mesh(new T.TubeGeometry(new T.CatmullRomCurve3(path),this.renderer.isSoftware?48:120,.054,5,false),this.glow(copy?0xffcebc:0xfce6fd),g);
  }
  const path=[];
  for(let j=0;j<90;j++){const a=j*Math.PI*2/90,q=this.course.bowlAt(o,o.s+Math.cos(a)*7.08,Math.sin(a)*7.08);q.y+=.055;path.push(q);}
  this.mesh(new T.TubeGeometry(new T.CatmullRomCurve3(path,true),this.renderer.isSoftware?48:90,.145,7,true),this.mat(0xa982df),g);
 }
 makePortal(o,g){
  const make=(q,head,base,light)=>{
   const p=new T.Group();p.position.copy(q);p.rotation.y=head;this.root.add(p);p.userData.dynamic=true;
   const ring=this.mesh(new T.TorusGeometry(1.65,.18,9,37),this.mat(base,{emissive:light,emissiveIntensity:.42}),p);
   ring.position.y=1.65;
   const lining=this.mesh(new T.TorusGeometry(1.58,.054,6,36),this.glow(light),p);lining.position.set(0,1.65,.09);
   const film=this.mesh(new T.CircleGeometry(1.54,33),new T.MeshBasicMaterial({color:light,opacity:.18,transparent:true,side:T.DoubleSide,depthWrite:false}),p);
   film.position.y=1.65;film.position.z=.07;
   this.box(3.62,.24,.8,base,V(0,.1,0),p);
   return lining;
  };
  const landing=o.exitS??o.destinationS??(o.s+19),from=o.lane??0,to=o.exitLane??0;
  o.lights=[make(this.course.at(o.s,from),this.course.heading(o.s),0x55449e,0xbda6ff),make(this.course.at(landing,to),this.course.heading(landing),0x416b91,0x86edf4)];
 }
 makeSpring(o,g){
  const plunger=new T.Group();g.add(plunger);o.plunger=plunger;
  const r=o.radius||1.7;
  const stack=this.mesh(new T.CylinderGeometry(r*.83,r,.42,28),this.mat(0x592f64),plunger);stack.position.y=.23;
  const pad=this.mesh(new T.CylinderGeometry(r,r*.85,.24,30),this.mat(0xff9a73),plunger);pad.position.y=.68;
  const ring=this.mesh(new T.TorusGeometry(r*.67,.073,7,30),this.glow(0xffeed9),plunger);ring.rotation.x=Math.PI/2;ring.position.y=.815;
 }
 surfacePatch(start,end,left,right,height,color){const vertices=[],indices=[],N=Math.max(1,Math.ceil((end-start)*2)),W=Math.max(1,Math.ceil(right-left));for(let i=0;i<=N;i++)for(let j=0;j<=W;j++){let q=this.course.at(start+(end-start)*i/N,left+(right-left)*j/W);vertices.push(q.x,q.y+height,q.z);if(i<N&&j<W){let k=i*(W+1)+j;indices.push(k,k+1,k+W+1,k+1,k+W+2,k+W+1);}}const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geo.setIndex(indices);geo.computeVertexNormals();const m=this.mesh(geo,this.mat(color,{side:T.DoubleSide}));m.userData.depthBias=.7;return m;}
 makeTexture(e){const c=document.createElement('canvas');c.width=512;c.height=256;const x=c.getContext('2d');const draw=()=>{x.fillStyle=e.color;x.fillRect(0,0,512,256);x.fillStyle='#252041';x.fillRect(0,180,512,13);x.fillStyle='#ffffffa0';x.fillRect(0,75,512,6);for(let start of[128,384]){x.beginPath();x.arc(start,128,49,0,Math.PI*2);x.fillStyle='#2c264e';x.fill();x.fillStyle=e.color;x.font='bold 47px sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText(String(e.number||1).padStart(2,'0'),start,132);}};draw();const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;if(e.image){const im=new Image();im.onload=()=>{draw();for(let pos of[128,384]){x.save();x.beginPath();x.arc(pos,128,77,0,Math.PI*2);x.clip();x.drawImage(im,pos-77,51,154,154);x.restore();}map.needsUpdate=true;};im.src=e.image;}return map;}
 setEntries(entries){for(const f of this.effects){this.scene.remove(f.m);f.m.geometry.dispose();f.m.material.dispose();}this.effects=[];this.disposeGroup(this.ballGroup);this.balls.clear();this.labels.replaceChildren();entries.forEach((e,i)=>{const group=new T.Group();this.ballGroup.add(group);const sphere=this.mesh(new T.SphereGeometry(.72,16,12),this.mat(0xffffff,{map:this.makeTexture({...e,number:i+1})}),group);const outline=this.mesh(new T.SphereGeometry(.742,13,9),new T.MeshBasicMaterial({color:0x342759,side:T.BackSide}),group);outline.castShadow=false;const shadow=this.mesh(new T.CircleGeometry(.8,16),new T.MeshBasicMaterial({color:0x07101a,transparent:true,opacity:.26,depthWrite:false}),this.ballGroup);shadow.rotation.x=-Math.PI/2;shadow.castShadow=false;let label=document.createElement('div');label.className='ball-label';let name=document.createElement('span');name.textContent=e.name;label.append(name);this.labels.append(label);this.balls.set(e.id,{group,sphere,shadow,label,entry:e,lastPose:null,warp:0});});}
 setQuality(q){if(this.renderer.isSoftware||q===this.quality)return;this.quality=q;this.renderer.setPixelRatio(this.baseRatio*q);}
 resize(){const r=this.canvas.parentElement.getBoundingClientRect();this.width=r.width;this.height=r.height;this.renderer.setSize(r.width,r.height,false);this.camera.aspect=r.width/r.height;this.camera.updateProjectionMatrix();}
 snapToStart(){let c=this.course.at(11);this.look.copy(c);const h=this.course.heading(11);this.camera.position.copy(c).add(V(Math.sin(h+2.4)*24,23,Math.cos(h+2.4)*24));this.camera.lookAt(c);this.camera.updateMatrixWorld();}
 orbitControls(){this.canvas.addEventListener('pointerdown',e=>{this.manualUntil=performance.now()/1000+6;this.canvas.setPointerCapture(e.pointerId);this.pointerMap.set(e.pointerId,{x:e.clientX,y:e.clientY});this.drag={x:e.clientX,y:e.clientY};if(this.pointerMap.size===2){let a=[...this.pointerMap.values()];this.pinchDistance=Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y);}});this.canvas.addEventListener('pointermove',e=>{if(!this.pointerMap.has(e.pointerId))return;this.pointerMap.set(e.pointerId,{x:e.clientX,y:e.clientY});this.manualUntil=performance.now()/1000+6;if(this.pointerMap.size===2){let a=[...this.pointerMap.values()],d=Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y);if(d>0&&this.pinchDistance>0)this.zoom=T.MathUtils.clamp(this.zoom*this.pinchDistance/d,.5,2.2);this.pinchDistance=d;}else if(this.drag){this.yaw+=(e.clientX-this.drag.x)*.007;this.drag={x:e.clientX,y:e.clientY};}});const release=e=>{this.pointerMap.delete(e.pointerId);this.drag=null;};this.canvas.addEventListener('pointerup',release);this.canvas.addEventListener('pointercancel',release);this.canvas.addEventListener('wheel',e=>{e.preventDefault();this.zoom=T.MathUtils.clamp(this.zoom*Math.exp(e.deltaY*.001),.5,2.2);},{passive:false});}
 popAt(position,color,n=8){
  const r=rng(hash(String(performance.now())));
  for(let i=0;i<n&&this.effects.length<36;i++){
   const m=this.mesh(new T.BoxGeometry(.115,.115,.22),this.glow(color),this.scene);m.position.copy(position);
   this.effects.push({m,v:V((r()-.5)*8,1.8+r()*4,(r()-.5)*8),life:.28+r()*.45});
  }
 }
 burst(id,type){
  const b=this.balls.get(id);if(b)this.popAt(b.group.position,['teleport','vortex','release'].includes(type)?0xc7a3ff:ORANGE,type==='finish'?22:7);
 }
 event(e){
  if(e.type==='teleport'){
   const b=this.balls.get(e.id);if(b)b.warp=.20;
   this.popAt(this.course.at(e.entryS,e.entryLane).add(V(0,1.2,0)),0xbb96ff);
   this.popAt(this.course.at(e.exitS,e.exitLane).add(V(0,1.2,0)),0x70e2fb);
  }else if(['boost','jump','spring','release','vortex'].includes(e.type))this.burst(e.id,e.type);
 }
 frame(race,dt,now,state){if(!this.course)return;const rank=race?.ranking(),leader=rank?.[0],t=race?race.time:now*.6;for(const o of this.obstacles){const a=t*o.speed+o.phase;if(o.rotor)o.rotor.rotation.y=a-Math.PI/2;if(o.moving)o.moving.position.x=-(o.lane+Math.sin(a)*1.1);if(o.gates){let c=Math.sin(a)*2.1;const left=5.4+c-1.55,right=5.4-c-1.55;o.gates[0].scale.x=left/4;o.gates[0].position.x=-(-5.4+left/2);o.gates[1].scale.x=right/4;o.gates[1].position.x=-(5.4-right/2);}if(o.field)for(let i=0;i<o.field.length;i++)o.field[i].position.y=.12+.025*Math.sin(t*4-i*.5);if(o.core)o.core.rotation.y=t*2;
   if(o.lights)for(let i=0;i<o.lights.length;i++)o.lights[i].scale.setScalar(1+Math.sin(t*4+o.phase+i)*.034);
   if(o.plunger){o.plunger.position.x=-(o.lane+Math.sin(a)*.85);o.plunger.scale.y=1+.1*Math.sin(t*7+o.phase);}
}
  let aim,offset;if(!race||this.mode===1){aim=this.course.center.clone();const halfFov=Math.min(this.camera.fov*Math.PI/360,Math.atan(Math.tan(this.camera.fov*Math.PI/360)*this.camera.aspect)),radius=this.course.size.length()*.5+9,d=radius/Math.sin(halfFov)*1.02;const ang=.45+now*.020+this.yaw;offset=V(Math.sin(ang),.85,Math.cos(ang)).normalize().multiplyScalar(d);}
  else{
   const active=rank.find(x=>x.finish===null)||leader;
   const focused=race.balls.find(x=>x.id===this.cameraFocus);
   // Do not whip the camera sideways on every tiny lead change.
   if(!focused||focused.finish!==null||active.s-focused.s>17||(!focused.vortex&&t-this.focusAt>1.3)){
    this.cameraFocus=active.id;this.focusAt=t;
   }
   const b=this.mode===2?(race.balls.find(x=>x.id===this.followId)||active):(race.balls.find(x=>x.id===this.cameraFocus)||active);
   const v=b.vortex;
   aim=this.course.pose(b);
   const h=this.course.heading(v?v.s:b.s);
   if(this.headingAngle===null)this.headingAngle=h;
   const delta=Math.atan2(Math.sin(h-this.headingAngle),Math.cos(h-this.headingAngle));
   this.headingAngle+=delta*(1-Math.exp(-dt*3.1));
   const orbit=this.mode===0?.37*Math.sin(t*.21):0;
   let angle=this.headingAngle+Math.PI+.62+orbit+this.yaw;
   let height=17,distance=22;
   if(v&&this.mode===0){
    // Full overhead reveal while the balls circle down the bowl.
    aim.lerp(this.course.at(v.s),.94);height=28;distance=14;
   }else{
    const peek=this.course.at(Math.min(this.length,b.s+7),b.lane*.22);
    aim.lerp(peek,.28);
   }
   aim.y+=.45;offset=V(Math.sin(angle)*distance,height,Math.cos(angle)*distance);
  }
  offset.multiplyScalar(this.zoom);let target=aim.clone().add(offset);
  const ease=1-Math.exp(-dt*(this.mode===1?4:3.55));
  this.look.lerp(aim,ease);this.camera.position.lerp(target,ease);
  this.camera.lookAt(this.look);this.camera.updateMatrixWorld();let index=0;const rects=[];
  for(const[id,item]of this.balls){const b=race?.balls.find(x=>x.id===id),cols=Math.min(5,this.balls.size);let q=b?this.course.pose(b):this.course.at(10-Math.floor(index/cols)*1.7,(index%cols-(cols-1)/2)*1.7).add(V(0,.72,0));if(b?.finish!==null&&b?.finish!==undefined){const place=rank.findIndex(x=>x.id===id);q=this.course.at(this.length,((place%5)-2)*1.65).add(V(0,.72+Math.floor(place/5)*1.55,0));}if(item.lastPose===null)item.lastPose=q.clone();
   else if(item.lastPose.distanceToSquared(q)>110)item.lastPose.copy(q);
   else item.lastPose.lerp(q,1-Math.exp(-dt*31));
   q=item.lastPose;item.group.position.copy(q);item.shadow.position.copy(q);item.shadow.position.y-=.69+(b?.height||0);item.sphere.rotation.x=-(b?b.s:0)/.72;item.sphere.rotation.z=b?b.lane/.72:0;
   item.warp=Math.max(0,item.warp-dt);item.group.scale.setScalar(item.warp?Math.max(.38,1-item.warp*3.1):1);
   item.sphere.material.color.set(0xffffff);const proj=q.clone().add(V(0,1.4,0)).project(this.camera);const visible=proj.z<1&&proj.z>-1&&Math.abs(proj.x)<.98&&Math.abs(proj.y)<.94;item.label.style.display=visible&&b&&(this.mode!==1||b===leader)&&(this.balls.size<=8||b===leader||rank.indexOf(b)<4)?'block':'none';let x=(proj.x+1)*this.width/2,y=(-proj.y+1)*this.height/2,w=Math.min(140,item.entry.name.length*6+16);if(visible&&b){for(let attempt=0;attempt<7&&rects.some(r=>Math.abs(r.x-x)<(r.w+w)/2&&Math.abs(r.y-y)<22);attempt++)y-=22;rects.push({x,y,w});}item.label.style.left=x+'px';item.label.style.top=y+'px';item.label.classList.toggle('lead',b===leader);index++;}
  for(let i=this.effects.length-1;i>=0;i--){const f=this.effects[i];f.life-=dt;f.v.y-=dt*10;f.m.position.addScaledVector(f.v,dt);if(f.life<=0){this.scene.remove(f.m);f.m.geometry.dispose();f.m.material.dispose();this.effects.splice(i,1);}}
  this.renderer.render(this.scene,this.camera);this.canvas.dataset.calls=this.renderer.info?.render.calls??0;
 }
}
