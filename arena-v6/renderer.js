import * as T from '../docs/vendor/three.module.js';

const v = (p) => Array.isArray(p) ? new T.Vector3(...p) : new T.Vector3(p?.x||0,p?.y||0,p?.z||0);
const colors = {track:0xf1dfbc,rail:0x3268e2,funnel:0xdf5a38,pipe:0xe6edf7,post:0xe1512e,bumper:0xe1512e,spinner:0xe4b34f,finish:0x274fc9, support:0x294971};
const material = (color,extra={}) => new T.MeshStandardMaterial({color,roughness:.5,metalness:.12,...extra});
const ease = (dt,k) => 1-Math.exp(-dt*k);

export function createRenderer(canvas, course) {
  const renderer = new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, matchMedia('(pointer:coarse)').matches ? 1.15 : 1.5));
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.28;
  const scene=new T.Scene();
  scene.background=new T.Color(0x102241);
  const center=v(course.center || course.start);
  const start=v(course.start), finish=v(course.finish);
  const size=v(course.size); const span=Math.max(50,size.length(),start.distanceTo(finish));
  scene.fog=new T.FogExp2(0x102241, .62/span);
  const camera=new T.PerspectiveCamera(42,1,.08,span*12);
  const stage=new T.Group(); scene.add(stage);
  const moving=new Map(),balls=new Map(),roadMeshes=[],sightMeshes=[];
  scene.add(new T.HemisphereLight(0xffeed0,0x5479bc,2.1));
  for (const [lightColor,intensity,x,y,z] of [[0xffedd5,3,-50,125,-85],[0x97beff,1.8,80,40,90]]) {
    const light=new T.DirectionalLight(lightColor,intensity);
    light.position.set(x,y,z); scene.add(light);
  }
  const mats=new Map();
  const paint=document.createElement('canvas');paint.width=128;paint.height=128;
  const px=paint.getContext('2d');px.fillStyle='#eca942';px.fillRect(0,0,128,128);
  px.fillStyle='#182a43';for(let n=-2;n<6;n++){px.beginPath();px.moveTo(44*n,0);px.lineTo(44*n+18,0);px.lineTo(44*n+94,128);px.lineTo(44*n+76,128);px.closePath();px.fill();}
  const tape=new T.CanvasTexture(paint);tape.colorSpace=T.SRGBColorSpace;tape.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
  const hazardTop=material(0xffffff,{map:tape,roughness:.65});
  function surface(kind){
    if (!mats.has(kind)) mats.set(kind,material(kind==='ceiling'?0xa2c8f4:colors[kind]??0x5084c9,kind==='pipe'||kind==='ceiling'?{transparent:true,opacity:kind==='ceiling'?.11:.22,depthWrite:false,side:T.DoubleSide,roughness:.24}: {side:T.DoubleSide}));
    return mats.get(kind);
  }
  function mesh(geo,mat,parent=stage) {const item=new T.Mesh(geo,mat);parent.add(item);return item;}
  function box(w,h,d,mat,point,parent=stage){
    const item=mesh(new T.BoxGeometry(w,h,d),mat,parent);item.position.copy(point);return item;
  }
  const railShells=course.solids.some(s=>s.type==='box'&&s.kind==='rail'&&/^rail-(?:high|low)[LR]/.test(s.id));
  const railHeight=course.solids.find(s=>s.id?.startsWith('rail-lowL'))?.half?.[1]??2.1;
  const top=1.35+railHeight;
  const railSection=[[-.16,-.70],[.16,-.70],[.27,-.55],[.27,top-.21],[.14,top],[-.14,top],[-.27,top-.21],[-.27,-.55]];
  const edgeTrim=material(0x3569dd,{side:T.DoubleSide});
  function addRailShell(s,edge){
    const verts=[],ix=[],N=s.vertices.length/9,K=railSection.length;
    const at=i=>new T.Vector3().fromArray(s.vertices,i*9+edge*3);
    const line=Array.from({length:N},(_,i)=>at(i));
    for(let i=0;i<N;i++){
      const p=line[i], d=line[Math.min(i+1,N-1)].clone().sub(line[Math.max(i-1,0)]);
      const lateral=new T.Vector3(d.z,0,-d.x).normalize();
      for(const [w,h] of railSection)verts.push(p.x+lateral.x*w,p.y+h,p.z+lateral.z*w);
      if(i)for(let j=0;j<K;j++){const k=(j+1)%K,a=(i-1)*K+j,b=(i-1)*K+k,c=i*K+j,d=i*K+k;ix.push(a,b,c,b,d,c);}
    }
    for(let i=1;i<K-1;i++)ix.push(0,i,i+1,(N-1)*K,(N-1)*K+i+1,(N-1)*K+i);
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(verts,3));g.setIndex(ix);g.computeVertexNormals();sightMeshes.push(mesh(g,edgeTrim));
  }
  const fixedRails=[];
  for(const s of course.solids){
    if(s.type==='mesh'){
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(s.vertices,3));geo.setIndex(Array.from(s.indices));geo.computeVertexNormals();
      const item=mesh(geo,surface(s.kind)); if(s.kind==='pipe'||s.kind==='ceiling')item.renderOrder=5;
      if(s.kind==='track'||s.kind==='funnel')roadMeshes.push(item);
      if(s.kind!=='pipe'&&s.kind!=='ceiling')sightMeshes.push(item);
      if(s.kind==='track'&&railShells){addRailShell(s,0);addRailShell(s,2);}
    } else if(s.type==='sphere') {
      const item=mesh(new T.SphereGeometry(s.radius,18,14),surface(s.kind));
      item.position.copy(v(s.position));
      if(s.dynamic)moving.set(s.id,item);
      sightMeshes.push(item);
    } else if(s.type==='cylinder'){
      const geo=new T.CylinderGeometry(s.radiusTop??s.radius,s.radiusBottom??s.radius,s.height,s.segments||16);
      const item=mesh(geo,surface(s.kind==='post'?'post':s.kind));
      item.position.copy(v(s.position));if(s.quaternion)item.quaternion.fromArray(s.quaternion);
      if(s.type==='cylinder'){
        const cap=mesh(new T.CircleGeometry((s.radiusTop??s.radius)*.71,s.segments||16),material(0xffcc75,{roughness:.36}),item);
        cap.rotation.x=-Math.PI/2;cap.position.y=s.height/2+.006;
      }
      sightMeshes.push(item);
    } else if(s.type==='box') {
      if(s.kind==='rail'&&!s.dynamic){if(!railShells||!/^rail-(?:high|low)[LR]/.test(s.id))fixedRails.push(s);continue;}
      const m=surface(s.kind);
      const skin=s.dynamic?[m,m,hazardTop,m,m,m]:m;
      const item=box(...Array.from(s.half,d=>d*2),skin,v(s.position));
      if(s.quaternion)item.quaternion.fromArray(s.quaternion);
      if(s.dynamic)moving.set(s.id,item);
      sightMeshes.push(item);

    }
  }
  if(fixedRails.length){
    const rails = new T.InstancedMesh(new T.BoxGeometry(1,1,1),surface('rail'),fixedRails.length);
    const pose=new T.Object3D();
    fixedRails.forEach((s,i)=>{pose.position.copy(v(s.position));pose.quaternion.fromArray(s.quaternion||[0,0,0,1]);pose.scale.set(...s.half.map(d=>d*2));pose.updateMatrix();rails.setMatrixAt(i,pose.matrix);});
    rails.computeBoundingSphere();stage.add(rails);sightMeshes.push(rails);
  }
  const floorY=Math.min(start.y,finish.y,course.bounds?.min?.y ?? Math.min(...course.anchors.map(p=>v(p).y)))-4;
  const floor=mesh(new T.PlaneGeometry(span*8,span*8),material(0x142946));floor.rotation.x=-Math.PI/2;floor.position.set(center.x,floorY,center.z);
  const grid=new T.GridHelper(span*3,Math.max(20,Math.round(span*.55)),0x50617d,0x2a4268);
  grid.position.set(center.x,floorY+.03,center.z);stage.add(grid);
  const postMat=material(0x436398),trim=material(0xe4b34f),dark=material(0x203757),flag=material(0xffe6be);
  const points=course.anchors.map(p=>v(p));
  const spaced=[];
  const pipeFootprint=course.pipe?.points?.map(p=>v(p)) ?? [];
  for(const a of points){
    if(spaced.some(p=>p.distanceTo(a)<19) || a.y-floorY<3 || pipeFootprint.some(p=>Math.hypot(p.x-a.x,p.z-a.z)<6))continue;
    spaced.push(a);
    const h=a.y-floorY-.9;
    box(.48,h,.48,postMat,new T.Vector3(a.x,floorY+h/2,a.z));
    box(2.4,.28,2.4,dark,new T.Vector3(a.x,floorY+.14,a.z));
    box(1.7,.32,1.7,trim,new T.Vector3(a.x,floorY+.44,a.z));
    box(3,.26,.88,postMat,new T.Vector3(a.x,a.y-.87,a.z));
  }
  const funnel=course.funnel;
  if(funnel){
    const tor=mesh(new T.TorusGeometry(funnel.radius,.12,7,72),trim);tor.rotation.x=-Math.PI/2;tor.position.copy(v(funnel));
  }
  if(course.pipe?.points?.length>1){
    const ps=course.pipe.points.map(p=>v(p));
    const r=course.pipe.radius;
    const ringGeometry=new T.TorusGeometry(r,.085,6,36);
    const interval=Math.max(1,Math.ceil(ps.length/7));
    const ringStops=Array.from({length:Math.ceil((ps.length-1)/interval)},(_,i)=>i*interval).concat(ps.length-1);
    for(const i of ringStops){
      const next=ps[Math.min(ps.length-1,i+1)],pre=ps[Math.max(0,i-1)],fwd=next.clone().sub(pre).normalize();
      const ring=mesh(ringGeometry,i===0||i>ps.length*.75?trim:postMat);
      ring.position.copy(ps[i]);ring.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),fwd);
    }
  }
  function gate(p,forward,end) {
    const group=new T.Group();group.position.copy(p);group.rotation.y=Math.atan2(forward.x,forward.z);stage.add(group);
    const width=course.trackWidth || 10;
    for(const s of [-1,1]) {
      box(.32,4,.34,dark,new T.Vector3(s*width*.51,2,0),group);
      box(.43,.38,.43,trim,new T.Vector3(s*width*.51,3.8,0),group);
    }
    const bar=box(width*1.08,.72,.24,end?trim:surface('rail'),new T.Vector3(0,4,.03),group);
    const c=document.createElement('canvas');c.width=640;c.height=76;
    const ctx=c.getContext('2d');ctx.fillStyle=end?'#e7b54e':'#2445af';ctx.fillRect(0,0,640,76);ctx.fillStyle=end?'#142e4c':'#fff1d3';ctx.font='bold 34px monospace';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(end?'◈  ФИНИШ  ◈':'◈  СТАРТ  ◈',320,40);
    const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;
    const faceMat=new T.MeshBasicMaterial({map:tex});
    for(const s of [-1,1]){const face=mesh(new T.PlaneGeometry(width*1.07,.69),faceMat,bar);face.position.z=.131*s;if(s<0)face.rotation.y=Math.PI;}
    if(end)for(let y=0;y<2;y++) for(let x=0;x<12;x++){
      box(width/12,.035,.45,(x+y)%2?dark:flag,new T.Vector3((x-5.5)*width/12,.07,(y-.5)*.45),group);
    }
  }
  gate(start,points[1]?.clone().sub(points[0]) || new T.Vector3(0,0,1),false);
  gate(finish,points.at(-1)?.clone().sub(points.at(-2)) || new T.Vector3(0,0,1),true);
  const radius=course.ballRadius || .55;
  const shadowCanvas=document.createElement('canvas');shadowCanvas.width=64;shadowCanvas.height=64;
  const sh=shadowCanvas.getContext('2d'),shGradient=sh.createRadialGradient(32,32,1,32,32,32);shGradient.addColorStop(0,'rgba(10,21,49,.55)');shGradient.addColorStop(.4,'rgba(10,21,49,.32)');shGradient.addColorStop(1,'rgba(10,21,49,0)');sh.fillStyle=shGradient;sh.fillRect(0,0,64,64);
  const shadowMat=new T.MeshBasicMaterial({map:new T.CanvasTexture(shadowCanvas),transparent:true,opacity:.66,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
  const shadowGeo=new T.PlaneGeometry(radius*3,radius*3);
  const shadowRay=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0),0,radius*5);
  const contacts=[],normalAxis=new T.Vector3(0,0,1);
  let frame=0;
  const sphereGeo=new T.SphereGeometry(radius,22,18),stripeGeo=new T.TorusGeometry(radius*.993,radius*.055,8,36);
  const stripeMat=material(0xffebc8,{roughness:.25,metalness:.08});
  const labelMeasure=document.createElement('canvas').getContext('2d');labelMeasure.font='700 11px system-ui,sans-serif';
  const labelWidth=text=>Math.max(28,Math.ceil(labelMeasure.measureText(text).width)+19);
  const labels=document.createElement('div');labels.className='marble-labels';labels.setAttribute('aria-hidden','true');
  Object.assign(labels.style,{position:'absolute',inset:'0',pointerEvents:'none',overflow:'hidden',zIndex:'1'});
  canvas.insertAdjacentElement('afterend',labels);
  const marker=new T.Group();scene.add(marker);marker.visible=false;
  const halo=mesh(new T.RingGeometry(radius*1.12,radius*1.39,28),new T.MeshBasicMaterial({color:0xffe6ad,depthTest:false,depthWrite:false,transparent:true,opacity:.88,side:T.DoubleSide}),marker);
  halo.renderOrder=12;
  const xMarble=mesh(sphereGeo,new T.MeshBasicMaterial({color:0xffb76a,depthTest:false,depthWrite:false,transparent:true,opacity:.67}),marker);xMarble.renderOrder=11;
  function locateBall(b){
    if(balls.has(b.id))return balls.get(b.id);
    const g=new T.Group();scene.add(g);
    const ball=mesh(sphereGeo,material(b.color||0xff704a,{roughness:.21,metalness:.17}),g);
    const stripe=mesh(stripeGeo,stripeMat,g);stripe.rotation.set(.82,0,.4);
    const shadow=mesh(shadowGeo,shadowMat);shadow.visible=false;shadow.renderOrder=1;g.userData.shadow=shadow;
    const name=document.createElement('span');name.className='marble-label';name.dataset.marbleLabel=String(b.id);name.textContent=b.name||'Шар';name.title=name.textContent;name.hidden=true;
    Object.assign(name.style,{position:'absolute',left:'0',top:'0',boxSizing:'border-box',font:'700 11px/15px system-ui,sans-serif',padding:'2px 6px',background:'#14233c',border:'1px solid #6784af',borderRadius:'4px',color:'#f9eedb',whiteSpace:'nowrap',textOverflow:'ellipsis',overflow:'hidden',boxShadow:'0 2px 7px #0006'});
    labels.append(name);g.userData.name=name;g.userData.mesh=ball;g.userData.rawColor=b.color;g.userData.tagWidth=labelWidth(name.textContent);g.userData.color=new T.Color(b.color||0xff704a);g.userData.px=null;g.userData.py=null;
    balls.set(b.id,g);return g;
  }
  const startDir=points[1]?.clone().sub(points[0]) ?? new T.Vector3(0,0,1);
  startDir.y=0;startDir.normalize();
  const aim=start.clone();
  const eye=aim.clone().add(new T.Vector3(15,13,-21));camera.position.copy(eye);
  const heading=startDir.clone();
  const seek=new T.Vector3(),desired=new T.Vector3(),side=new T.Vector3(), ballP=new T.Vector3();
  let focus=null, focusAt=0, priorW=0,priorH=0,overview=false,orbit=1,orbitAngle=.7,raise=0,occluded=false,previousTime=-1;
  const visibilityRay=new T.Raycaster(),direction=new T.Vector3(),probe=new T.Vector3(),projected=new T.Vector3(),cameraSpace=new T.Vector3(),lowerPoint=new T.Vector3();
  const sightHits=[];
  function hiddenFrom(point, target) {
    direction.copy(target).sub(point);const distance=direction.length();
    visibilityRay.set(point,direction.multiplyScalar(1/Math.max(distance,.001)));visibilityRay.far=Math.max(0,distance-radius*.48);
    sightHits.length=0;visibilityRay.intersectObjects(sightMeshes,false,sightHits);return sightHits.length>0;
  }
  function placeLabels(focusId,dt) {
    const placed=[],visible=[];
    const canvasX=canvas.offsetLeft,canvasY=canvas.offsetTop;
    balls.forEach((g,id)=>{
      const tag=g.userData.name;
      if(String(id).startsWith('idle-preview')||String(id).startsWith('dummy-')||!tag.textContent){tag.hidden=true;return;}
      cameraSpace.copy(g.position).applyMatrix4(camera.matrixWorldInverse);
      projected.copy(g.position).project(camera);
      if(!g.visible||cameraSpace.z>=0||projected.z>1||Math.abs(projected.x)>1.03||Math.abs(projected.y)>1.04){tag.hidden=true;g.userData.px=null;return;}
      const width=Math.min(g.userData.tagWidth,Math.max(69,priorW*(id===focusId?.49:.34)));
      const x=Math.min(priorW-width/2-3,Math.max(width/2+3,(projected.x+1)*priorW/2));
      const py=(1-projected.y)*priorH/2;
      const offset=Math.min(28,Math.max(8,priorH*(radius+.25)/(-cameraSpace.z*2*Math.tan(camera.fov*Math.PI/360))));
      visible.push({g,id,tag,x,y:Math.max(4,py-offset-20),w:width,depth:cameraSpace.z});
    });
    visible.sort((a,b)=>(b.id===focusId)-(a.id===focusId)||b.depth-a.depth);
    for(const t of visible){
      let {x,y}=t;
      const minY=4,maxY=priorH-21;
      const intersects=(a,b)=>placed.some(q=>Math.abs(a-q.x)<(q.w+t.w)/2+4 && Math.abs(b-q.y)<21);
      for(let move=1;move<=4&&intersects(x,y);move++){
        const dy=21*Math.ceil(move/2)*(move%2?-1:1);y=Math.max(minY,Math.min(maxY,t.y+dy));
      }
      if(intersects(x,y)){y=t.y;for(const dx of [-28,28,-52,52]){
        const testX=Math.max(t.w/2+3,Math.min(priorW-t.w/2-3,x+dx));
        if(!intersects(testX,y)){x=testX;break;}
      }}
      const faded=intersects(x,y);
      placed.push({x,y,w:t.w});
      const d=t.g.userData,m=ease(dt,22);d.px=d.px==null?x:d.px+(x-d.px)*m;d.py=d.py==null?y:d.py+(y-d.py)*m;
      t.tag.hidden=false;t.tag.style.width=t.w+'px';t.tag.style.textAlign='center';t.tag.style.borderColor='#'+d.color.getHexString();
      t.tag.style.opacity=faded?'.48':overview?'.84':'1';t.tag.style.zIndex=t.id===focusId?'3':faded?'0':'1';
      t.tag.style.transform='translate('+Math.round(canvasX+d.px-t.w/2)+'px,'+Math.round(canvasY+d.py)+'px)';
    }
  }
  const wideAim=v(course.center),wideEye=new T.Vector3(),worldUp=new T.Vector3(0,1,0);
  const fittingPoints=points.flatMap(p=>[
    p.clone().add(new T.Vector3(7,3,7)),p.clone().add(new T.Vector3(7,0,-7)),
    p.clone().add(new T.Vector3(-7,3,-7)),p.clone().add(new T.Vector3(-7,0,7))
  ]);
  if(funnel)for(const d of [0,1,2,3])fittingPoints.push(v(funnel).add(new T.Vector3((d%2?1:-1)*funnel.radius,3,(d<2?1:-1)*funnel.radius)));
  function frameOverview(){
    const yaw=camera.aspect>1.35?1.07:camera.aspect<.82?.28:.65;
    const back=new T.Vector3(Math.sin(yaw),.79,-Math.cos(yaw)).normalize();
    const right=worldUp.clone().cross(back).normalize(),up=back.clone().cross(right).normalize();
    const rel=fittingPoints.map(p=>p.clone().sub(center));
    const hs=rel.map(p=>p.dot(right)),vs=rel.map(p=>p.dot(up));
    const mh=(Math.min(...hs)+Math.max(...hs))/2,mv=(Math.min(...vs)+Math.max(...vs))/2;
    wideAim.copy(center).addScaledVector(right,mh).addScaledVector(up,mv);
    const fy=Math.tan(camera.fov*Math.PI/360)*.76,fx=fy*camera.aspect;
    let dist=Math.max(...rel.map((p,i)=>p.dot(back)+Math.max(Math.abs(hs[i]-mh)/fx,Math.abs(vs[i]-mv)/fy)));
    wideEye.copy(wideAim).addScaledVector(back,Math.max(30,dist));
  }
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h||w===priorW&&h===priorH)return;
    priorW=w;priorH=h;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();frameOverview();
  }
  function render(state,dt=.016,alpha=1) {
    dt=Math.min(.1,Math.max(.001,dt));
    resize();frame++;
    if((state.time??0)<previousTime)resetEntries();previousTime=state.time??0;
    const active=new Set();
    for(const b of state.balls||[]){
      const g=locateBall(b);active.add(b.id);g.visible=true;
      const d=g.userData, currentName=b.name||'';
      if(d.name.textContent!==currentName){d.name.textContent=currentName;d.name.title=currentName;d.tagWidth=labelWidth(currentName);}
      if(d.rawColor!==b.color){d.rawColor=b.color;d.color.set(b.color||0xff704a);d.mesh.material.color.copy(d.color);}
      g.position.set(T.MathUtils.lerp(b.px??b.x,b.x,alpha),T.MathUtils.lerp(b.py??b.y,b.y,alpha),T.MathUtils.lerp(b.pz??b.z,b.z,alpha));
      if(b.q)g.quaternion.fromArray(b.q);
      const sh=g.userData.shadow;
      if(frame%3===0){
        shadowRay.ray.origin.copy(g.position);contacts.length=0;shadowRay.intersectObjects(roadMeshes,false,contacts);
        let hit=contacts.find(h=>h.face?.normal.y>.3 && h.distance>radius*.40);
        sh.visible=!!hit;
        if(hit){sh.position.copy(hit.point).addScaledVector(hit.face.normal,.024);sh.quaternion.setFromUnitVectors(normalAxis,hit.face.normal);sh.scale.setScalar(Math.max(.5,Math.min(1.25,1.4-hit.distance*.3)));}
      }
    }
    balls.forEach((g,id)=>{g.visible=active.has(id);if(!g.visible)g.userData.shadow.visible=false;});
    if(state.moving)for(const [id,x] of state.moving){
      const o=moving.get(id);if(o){o.position.fromArray(x.position);o.quaternion.fromArray(x.quaternion);}
    }
    const oncourse=(state.balls||[]).filter(b=>b.finish==null && !b.finished);
    const contenders=oncourse.length?oncourse:(state.balls||[]);
    if(focus==null || (state.time??0)-focusAt>1.3 || !contenders.some(b=>b.id===focus)){
      const leader=contenders.reduce((a,b)=>!a||(b.p??b.z)>(a.p??a.z)?b:a,null);
      focus=leader?.id;focusAt=state.time??0;
    }
    const f=contenders.find(b=>b.id===focus);
    ballP.copy(f?balls.get(f.id).position:start);
    const bowl=funnel && Math.hypot(ballP.x-funnel.x,ballP.z-funnel.z)<funnel.radius+5 && Math.abs(ballP.y-funnel.y)<13;
    seek.copy(ballP);
    let tangent=startDir;
    if(f){
      let nearest=0,min=Infinity;
      for(let i=0;i<points.length;i++){const d=points[i].distanceToSquared(ballP);if(d<min){min=d;nearest=i;}}
      tangent=points[Math.min(points.length-1,nearest+1)].clone().sub(points[Math.max(0,nearest-1)]);tangent.y=0;if(tangent.lengthSq()<.001)tangent.copy(heading);tangent.normalize();
    }
    heading.lerp(tangent,ease(dt,1.9)).normalize();
    side.set(heading.z,0,-heading.x);
    if(overview) {
      seek.copy(wideAim);desired.copy(wideEye);
    } else {
      const inTube=f?.throughHole&&!f?.outPipe;
      const back=bowl?13:inTube?11:17,across=bowl?17:inTube?20:14,up=bowl?26:inTube?7:13;
      if(bowl)seek.lerp(v(funnel),.22);else seek.addScaledVector(heading,f?3:6);
      if(f&&frame%9===1){
        stage.updateMatrixWorld(true);
        const estimate=(dir,h)=>{
          probe.copy(seek).addScaledVector(heading,-back).addScaledVector(side,across*dir);probe.y+=up+h;
          lowerPoint.copy(ballP);lowerPoint.y-=radius*.44;
          return hiddenFrom(probe,ballP)||hiddenFrom(probe,lowerPoint);
        };
        if(!estimate(orbit,0))raise=0;
        else if(!estimate(orbit,8))raise=8;
        else if(!estimate(-orbit,0)){orbit=-orbit;raise=0;}
        else if(!estimate(-orbit,8)){orbit=-orbit;raise=8;}
        else raise=bowl?12:19;
      }
      const angleGoal=orbit*Math.atan2(across,back),distance=Math.hypot(back,across);
      orbitAngle+=(angleGoal-orbitAngle)*ease(dt,3.8);
      desired.copy(seek).addScaledVector(heading,-Math.cos(orbitAngle)*distance).addScaledVector(side,Math.sin(orbitAngle)*distance);desired.y+=up+raise;
    }
    if(camera.aspect<.82&&!overview){desired.sub(seek).multiplyScalar(1.19).add(seek);}
    aim.lerp(seek,ease(dt,5.1));eye.lerp(desired,ease(dt,3.2));camera.position.copy(eye);camera.lookAt(aim);camera.updateMatrixWorld(true);
    if(frame%4===0)occluded=!!f&&!overview&&hiddenFrom(eye,ballP);
    marker.visible=!!f&&!overview&&occluded;
    if(frame%4===0){canvas.dataset.cameraOccluded=String(marker.visible);canvas.dataset.cameraSide=orbit>0?'right':'left';}
    if(marker.visible){marker.position.copy(ballP);marker.quaternion.copy(camera.quaternion);xMarble.material.color.copy(balls.get(f.id).userData.color);}
    placeLabels(f?.id,dt);
    renderer.render(scene,camera);
  }
  function dispose() {
    const gs=new Set(),ms=new Set();
    scene.traverse(o=>{if(o.geometry)gs.add(o.geometry);if(o.material)for(const m of Array.isArray(o.material)?o.material:[o.material])ms.add(m);});
    gs.forEach(g=>g.dispose());ms.forEach(m=>{m.map?.dispose();m.dispose?.();});labels.remove();renderer.dispose();
  }
  function resetEntries(){focus=null;focusAt=0;raise=0;occluded=false;balls.forEach(g=>{g.userData.px=null;});}
  resize();
  return {render, resize, dispose, resetEntries, setOverview(value){
    overview=!!value;
    if(overview&&frame===0){aim.copy(wideAim);eye.copy(wideEye);}
  }};
}
