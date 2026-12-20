import * as T from '../docs/vendor/three.module.js';
// CPU projection of the same Three.js scene. For WebGL-disabled browsers only.
// This is a painter renderer: opaque faces, flat directional light, billboard spheres.
export class SoftwareRenderer {
 constructor(canvas){this.canvas=canvas;this.ctx=canvas.getContext('2d');if(!this.ctx)throw Error('Canvas rendering unavailable');this.shadowMap={};this.cache=new WeakMap();this.isSoftware=true;this.ratio=1;}
 setPixelRatio(){this.ratio=1;}
 setSize(w,h){this.width=w;this.height=h;this.canvas.width=Math.floor(w);this.canvas.height=Math.floor(h);}
 project(x,y,z,m,f){let cx=m[0]*x+m[4]*y+m[8]*z+m[12],cy=m[1]*x+m[5]*y+m[9]*z+m[13],cz=-(m[2]*x+m[6]*y+m[10]*z+m[14]);return [this.width/2+cx*f/cz,this.height/2-cy*f/cz,cz];}
 render(scene,camera){const ctx=this.ctx,w=this.width,h=this.height;ctx.fillStyle='#cfc4a9';ctx.fillRect(0,0,w,h);scene.updateMatrixWorld();camera.updateMatrixWorld();camera.matrixWorldInverse.copy(camera.matrixWorld).invert();const view=camera.matrixWorldInverse.elements,f=h/(2*Math.tan(camera.fov*Math.PI/360)),queue=[];
  scene.traverse(o=>{if(!o.isMesh||!o.visible||!o.geometry||!o.material||o.material.side===T.BackSide)return;let mat=o.material;if(Array.isArray(mat))mat=mat[0];let geo=o.geometry;if(geo.type==='PlaneGeometry'&&geo.parameters.width>500)return;const world=o.matrixWorld.elements;
   if(geo.boundingSphere===null)geo.computeBoundingSphere();
   const bs=geo.boundingSphere;
   if(bs&&bs.radius<90){
    const c=bs.center;
    const px=world[0]*c.x+world[4]*c.y+world[8]*c.z+world[12],py=world[1]*c.x+world[5]*c.y+world[9]*c.z+world[13],pz=world[2]*c.x+world[6]*c.y+world[10]*c.z+world[14];
    const q=this.project(px,py,pz,view,f),r=bs.radius*Math.max(Math.hypot(world[0],world[1],world[2]),Math.hypot(world[4],world[5],world[6]),Math.hypot(world[8],world[9],world[10]));
    if(q[2]+r<.2) return;
    if(q[2]>r+2){const R=1.5*r*f/(q[2]-r);if(q[0]+R<0||q[0]-R>w||q[1]+R<0||q[1]-R>h)return;}
   }
   if(geo.type==='SphereGeometry'&&geo.parameters.radius<.73){const q=this.project(world[12],world[13],world[14],view,f);const rad=(geo.parameters.radius||.72)*f/q[2];if(q[2]>1&&q[0]>-50&&q[0]<w+50&&q[1]>-50&&q[1]<h+50)queue.push({kind:'ball',q,rad,z:q[2],map:mat.map,color:mat.color.getStyle()});return;}
   let cache=this.cache.get(o);if(!cache||!cache.matrix.every((v,i)=>v===world[i])){const pos=geo.attributes.position,verts=new Float32Array(pos.count*3);for(let i=0;i<pos.count;i++){let x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);verts[i*3]=world[0]*x+world[4]*y+world[8]*z+world[12];verts[i*3+1]=world[1]*x+world[5]*y+world[9]*z+world[13];verts[i*3+2]=world[2]*x+world[6]*y+world[10]*z+world[14];}cache={matrix:[...world],verts};this.cache.set(o,cache);}
   const a=cache.verts,points=[];for(let i=0;i<a.length;i+=3)points.push(this.project(a[i],a[i+1],a[i+2],view,f));const inds=geo.index?.array;let cnt=inds?inds.length:points.length;const color=mat.color.clone().convertLinearToSRGB();let red=color.r*255,green=color.g*255,blue=color.b*255;
   for(let j=0;j<cnt;j+=3){let i0=inds?inds[j]:j,i1=inds?inds[j+1]:j+1,i2=inds?inds[j+2]:j+2;let A=points[i0],B=points[i1],C=points[i2];if(A[2]<.2||B[2]<.2||C[2]<.2)continue;if(Math.max(A[0],B[0],C[0])<0||Math.min(A[0],B[0],C[0])>w||Math.max(A[1],B[1],C[1])<0||Math.min(A[1],B[1],C[1])>h)continue;const cross=(B[0]-A[0])*(C[1]-A[1])-(B[1]-A[1])*(C[0]-A[0]);if(mat.side!==T.DoubleSide&&cross>0)continue;if(Math.abs(cross)<.05)continue;
    let u=i0*3,v=i1*3,t=i2*3;let ux=a[v]-a[u],uy=a[v+1]-a[u+1],uz=a[v+2]-a[u+2],vx=a[t]-a[u],vy=a[t+1]-a[u+1],vz=a[t+2]-a[u+2];let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;let len=Math.hypot(nx,ny,nz)||1;let light=mat.isMeshBasicMaterial?1:o.userData.surface?.94:.60+.40*Math.max(0,(nx*.35+ny*.85+nz*.35)/len*(mat.side===T.DoubleSide&&cross>0?-1:1));let shade=`rgb(${Math.round(red*light)},${Math.round(green*light)},${Math.round(blue*light)})`;
    let face={kind:'face',A,B,C,z:(A[2]+B[2]+C[2])/3-(o.userData.depthBias||0),shade,alpha:mat.opacity};if(mat.map&&geo.type==='PlaneGeometry'&&mat.map.image){const uv=geo.attributes.uv;face.image=mat.map.image;face.uv=[i0,i1,i2].map(k=>[uv.getX(k)*face.image.width,(1-uv.getY(k))*face.image.height]);}queue.push(face);
   }
  });
  queue.sort((a,b)=>(a.kind==='ball')-(b.kind==='ball')||b.z-a.z);ctx.lineJoin='round';for(let face of queue){if(face.kind==='ball'){ctx.globalAlpha=1;const {q,rad,map}=face;ctx.save();ctx.translate(q[0],q[1]);ctx.beginPath();ctx.arc(0,0,rad,0,Math.PI*2);ctx.fillStyle=face.color;ctx.fill();ctx.clip();if(map?.image)ctx.drawImage(map.image,0,0,256,256,-rad,-rad,rad*2,rad*2);ctx.beginPath();ctx.arc(-rad*.22,-rad*.23,rad*.86,0,Math.PI*2);ctx.fillStyle='#ffffff1f';ctx.fill();ctx.restore();ctx.beginPath();ctx.arc(q[0],q[1],rad,0,Math.PI*2);ctx.strokeStyle='#07111a';ctx.lineWidth=Math.max(.5,rad*.045);ctx.stroke();continue;}const {A,B,C}=face;ctx.globalAlpha=face.alpha;ctx.beginPath();ctx.moveTo(A[0],A[1]);ctx.lineTo(B[0],B[1]);ctx.lineTo(C[0],C[1]);ctx.closePath();ctx.fillStyle=face.shade;ctx.fill();ctx.strokeStyle=face.shade;ctx.lineWidth=.45;ctx.stroke();if(face.image)this.textureTriangle(face);}
  ctx.globalAlpha=1;
 }
 textureTriangle(face){const ctx=this.ctx;const {A,B,C,uv,image}=face;const [[u0,v0],[u1,v1],[u2,v2]]=uv;const den=u0*(v1-v2)+u1*(v2-v0)+u2*(v0-v1);if(Math.abs(den)<.0001)return;const ax=(A[0]*(v1-v2)+B[0]*(v2-v0)+C[0]*(v0-v1))/den,bx=(A[1]*(v1-v2)+B[1]*(v2-v0)+C[1]*(v0-v1))/den,cx=(A[0]*(u2-u1)+B[0]*(u0-u2)+C[0]*(u1-u0))/den,dx=(A[1]*(u2-u1)+B[1]*(u0-u2)+C[1]*(u1-u0))/den,ex=(A[0]*(u1*v2-u2*v1)+B[0]*(u2*v0-u0*v2)+C[0]*(u0*v1-u1*v0))/den,fx=(A[1]*(u1*v2-u2*v1)+B[1]*(u2*v0-u0*v2)+C[1]*(u0*v1-u1*v0))/den;ctx.save();ctx.clip();ctx.transform(ax,bx,cx,dx,ex,fx);ctx.drawImage(image,0,0);ctx.restore();}
}
