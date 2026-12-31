/* ============ Muse 的房間 ============ */
(() => {
'use strict';
const T = THREE, V = (x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const $ = s=>document.querySelector(s);
const {clamp,lerp} = T.MathUtils, PI = Math.PI;
const damp = (a,b,k,dt)=>a+(b-a)*(1-Math.exp(-k*dt));
const smooth = (a,b,x)=>{x=clamp((x-a)/(b-a),0,1);return x*x*(3-2*x)};
const rnd = (a=1,b)=>b===undefined?Math.random()*a:a+Math.random()*(b-a);
const angDelta = (a,b)=>{let d=(b-a)%(2*PI);if(d>PI)d-=2*PI;if(d<-PI)d+=2*PI;return d};
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches ? .35 : 1;

/* ---------- 畫布與鏡頭 ---------- */
const canvas = $('#stage');
let renderer;
try { renderer = new T.WebGLRenderer({canvas,antialias:true,alpha:true}); }
catch(e){ $('#fallback').hidden=false; return; }
renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
renderer.toneMapping = T.NeutralToneMapping;
const scene = new T.Scene();
const camera = new T.OrthographicCamera(-1,1,1,-1,.1,120);

/* ---------- 建模小工具 ---------- */
const mats = {};
const mk=(c,o)=>{const m=new T.MeshStandardMaterial({color:c,roughness:.85,...o});m.userData.c=c;return m};
const only={warm:[],tech:[]}; // 各佈置專屬的物件
const M = (c,o={})=>{const k=c+JSON.stringify(o);return mats[k]||(mats[k]=mk(c,o))};
const add = (parent,geo,mat,x=0,y=0,z=0,shadow=true)=>{
  const m=new T.Mesh(geo,mat);m.position.set(x,y,z);m.castShadow=shadow;m.receiveShadow=true;parent.add(m);return m};
const box=(p,w,h,d,c,x,y,z,r=.06,o)=>add(p,new T.RoundedBoxGeometry(w,h,d,3,Math.min(r,w/2.01,h/2.01,d/2.01)),typeof c==='string'?M(c,o):c,x,y,z);
const cyl=(p,rt,rb,h,c,x,y,z,o,seg=36)=>add(p,new T.CylinderGeometry(rt,rb,h,seg),typeof c==='string'?M(c,o):c,x,y,z);
const sph=(p,rx,ry,rz,c,x,y,z,o)=>{const m=add(p,new T.SphereGeometry(1,28,20),typeof c==='string'?M(c,o):c,x,y,z);m.scale.set(rx,ry,rz);return m};
const lathe=(p,pts,c,x,y,z,o)=>add(p,new T.LatheGeometry(pts.map(a=>new T.Vector2(a[0],a[1])),40),M(c,{side:T.DoubleSide,...o}),x,y,z);
const tube=(p,pts,r,c,o)=>add(p,new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(a=>V(...a))),24,r,8),M(c,o));
const group=(p,x=0,y=0,z=0)=>{const g=new T.Group();g.position.set(x,y,z);p.add(g);return g};
const texs=new Set(); // 手機把網頁放到背景時，畫布內容可能被系統清掉：畫布改放一般記憶體，恢復時再全部重畫
function tex(w,h,draw){const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d',{willReadFrequently:true});draw(g,w,h);
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;t.g=g;t.draw=draw;texs.add(t);t.addEventListener('dispose',()=>texs.delete(t));c.addEventListener('contextrestored',redrawSoon);return t}
let redrawT=0;function redrawSoon(){clearTimeout(redrawT);redrawT=setTimeout(redrawAll,60)}
function redrawAll(){texs.forEach(t=>{const c=t.image;t.g.save();t.g.setTransform(1,0,0,1,0,0);t.g.globalAlpha=1;t.g.clearRect(0,0,c.width,c.height);t.g.restore();t.draw(t.g,c.width,c.height);t.needsUpdate=true});paintCover(coverImg);drawSky(S.now+4,nK);drawDash(S.now)}
canvas.addEventListener('webglcontextrestored',redrawSoon);

/* ---------- 毛茸茸材質（多層外殼） ---------- */
const SHELLS=matchMedia('(pointer: coarse)').matches?13:18, furMats={};
function furMat(len,dens){
  const k=len+'_'+dens; if(furMats[k])return furMats[k];
  const m=new T.MeshStandardMaterial({vertexColors:true,roughness:1});
  m.onBeforeCompile=s=>{
    s.uniforms.uLen={value:len};s.uniforms.uDens={value:dens};
    s.vertexShader=s.vertexShader.replace('#include <common>',`#include <common>
      uniform float uLen;varying float vH;varying vec3 vFP;`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
      vH=float(gl_InstanceID+1)/${SHELLS}.;vFP=position;
      transformed+=normalize(objectNormal)*uLen*vH;transformed.y-=uLen*.45*vH*vH;`);
    s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
      uniform float uDens;varying float vH;varying vec3 vFP;
      float h13(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}`)
      .replace('#include <color_fragment>',`#include <color_fragment>
      vec3 fp=vFP*uDens,fc=floor(fp),fl=fract(fp)-.5;float fr=.35+.65*h13(fc);
      float fd=length(fl-.22*(vec3(h13(fc+3.1),h13(fc+7.7),h13(fc+1.9))-.5));
      if(vH>fr||fd>.78*(1.-.72*vH/fr))discard;
      diffuseColor.rgb*=mix(.8,1.16,vH)*(.95+.1*h13(fc+11.));`);
  };
  m.customProgramCacheKey=()=>'fur'; return furMats[k]=m;
}
const baseFur=new T.MeshStandardMaterial({vertexColors:true,roughness:1,color:'#d9cfc8'});
const idM=new T.Matrix4();
function fur(parent,geo,len=.07,dens=44){
  const g=group(parent),b=new T.Mesh(geo,baseFur);b.castShadow=b.receiveShadow=true;
  const im=new T.InstancedMesh(geo,furMat(len,dens),SHELLS);
  for(let i=0;i<SHELLS;i++)im.setMatrixAt(i,idM);
  im.receiveShadow=true;im.frustumCulled=false;g.add(b,im);return g;
}
function blob(rx,ry,rz,colorFn,shapeFn,detail=12){
  let g=new T.IcosahedronGeometry(1,detail);g.deleteAttribute('uv');g.deleteAttribute('normal');g=T.mergeVertices(g,1e-4);
  const p=g.attributes.position,c=new Float32Array(p.count*3),v=V(),col=new T.Color();
  for(let i=0;i<p.count;i++){
    v.fromBufferAttribute(p,i);const u=v.clone();
    if(shapeFn)shapeFn(v,u);else v.set(v.x*rx,v.y*ry,v.z*rz);
    p.setXYZ(i,v.x,v.y,v.z);colorFn(col,v,u);c.set([col.r,col.g,col.b],i*3);
  }
  g.setAttribute('color',new T.BufferAttribute(c,3));g.computeVertexNormals();return g;
}
const C=h=>new T.Color(h);
const ORANGE=C('#f3a054'),DEEP=C('#dd8238'),CREAM=C('#fff3e2'),EARIN=C('#6d3a24');

/* ---------- 燈光 ---------- */
const hemi=new T.HemisphereLight('#fff4e0','#d9b48a',1.5);scene.add(hemi);
const key=new T.DirectionalLight('#fff0d6',2.2);key.position.set(5,13,9);key.castShadow=true;
key.shadow.mapSize.set(2048,2048);Object.assign(key.shadow.camera,{left:-9,right:9,top:9,bottom:-9,near:1,far:34});
key.shadow.bias=-.0004;key.shadow.normalBias=.035;key.shadow.radius=5;scene.add(key);
const lamps=[],glows=[];
const glowTex=tex(128,128,(g)=>{const r=g.createRadialGradient(64,64,0,64,64,64);r.addColorStop(0,'rgba(255,214,140,.85)');r.addColorStop(.35,'rgba(255,190,100,.28)');r.addColorStop(1,'rgba(255,180,90,0)');g.fillStyle=r;g.fillRect(0,0,128,128)});
function lamp(p,x,y,z,power,glow){
  const l=new T.PointLight('#ffb765',0,11,1.7);l.position.set(x,y,z);l.userData.p=power;p.add(l);lamps.push(l);addGlow(p,x,y,z,glow)}
function addGlow(p,x,y,z,s){const m=new T.Sprite(new T.SpriteMaterial({map:glowTex,blending:T.AdditiveBlending,depthWrite:false,transparent:true}));
  m.position.set(x,y,z);m.material.depthTest=s<2;m.scale.setScalar(s);p.add(m);if(s)glows.push(m);else m.visible=false}
const shadeMat=new T.MeshStandardMaterial({color:'#ffe3ae',emissive:'#ff9f3d',emissiveIntensity:0,roughness:.9,side:T.DoubleSide});
const bulbMat=new T.MeshStandardMaterial({color:'#fff0c8',emissive:'#ffb347',emissiveIntensity:0});

/* ---------- 房間本體 ---------- */
const room=group(scene);
const up=group(scene);up.visible=false;let view=0,fl2;const stoveFlames=[],rgbGlow=[]; let deskDrone,deskClock,clockShown=''; // 二樓閣樓；view＝現在看哪一層
box(room,10.9,.55,10.9,'#b97f4d',0,-.31,0,.22);
const wood=tex(1024,1024,(g,w)=>{
  const cs=['#dfb07a','#d9a66f','#e4b984','#d5a067','#deac76'];
  for(let r=0;r<12;r++){const y=r*w/12;let x=-rnd(200);while(x<w){const L=rnd(260,420);g.fillStyle=cs[Math.random()*5|0];g.fillRect(x,y,L,w/12);
    g.strokeStyle='rgba(140,88,44,.16)';g.lineWidth=2;for(let i=0;i<4;i++){const yy=y+rnd(10,75);g.beginPath();g.moveTo(x+8,yy);g.bezierCurveTo(x+L*.3,yy+rnd(-8,8),x+L*.6,yy+rnd(-8,8),x+L-8,yy);g.stroke()}
    g.fillStyle='rgba(120,72,34,.42)';g.fillRect(x,y,3,w/12);x+=L}
    g.fillStyle='rgba(120,72,34,.42)';g.fillRect(0,y,w,3)}
});
const fl=add(room,new T.PlaneGeometry(10.3,10.3),new T.MeshStandardMaterial({map:wood,roughness:.75}),0,-.028,0,false);fl.rotation.x=-PI/2;

const WALL='#f3dfb6',SAGE='#86ab97',TRIM='#fff6e4',WOOD='#b0733f',DARKWOOD='#8a5630';
const walls=[];
function makeWall(len,off,hole,parent=room){
  const w=group(parent),deco=group(w),s=new T.Shape(),H=5.3,a=-5-off,b=5;
  s.moveTo(a,0);s.lineTo(b,0);s.lineTo(b,H-.25);s.quadraticCurveTo(b,H,b-.25,H);s.lineTo(a,H);s.closePath();
  if(hole){const h=new T.Path(),[x,y,ww,hh]=hole;h.moveTo(x,y);h.lineTo(x,y+hh);h.lineTo(x+ww,y+hh);h.lineTo(x+ww,y);h.closePath();s.holes.push(h)}
  add(w,new T.ExtrudeGeometry(s,{depth:.32,bevelEnabled:false}),M(WALL),0,0,-.32);
  // 護牆板
  const n=20,ws=10/n;for(let i=0;i<n;i++)box(w,ws-.03,1.25,.07,SAGE,-5+ws*(i+.5),.62,.02,.025);
  box(w,10,.12,.16,TRIM,0,1.3,.05,.03);box(w,10,.22,.12,TRIM,0,.11,.06,.03);
  walls.push({g:w,deco,k:1});return {w,deco};
}
// 右牆 z=-5；左牆 x=-5（有窗）
const B=makeWall(10,0),A=makeWall(10,0,[-1.35,1.75,3.3,2.55]);
B.w.position.set(0,0,-5);walls[0].n=V(0,0,1);
A.w.position.set(-5,0,0);A.w.rotation.y=PI/2;walls[1].n=V(1,0,0);
box(room,.34,5.3,.34,WALL,-5.16,2.65,-5.16,.02).name='corner';
const corner=room.children[room.children.length-1];

const WA=group(A.deco),WB=group(B.deco);only.warm.push(WA,WB);
/* 窗戶與窗外（左牆局部座標：x = -世界z） */
const skyCv=tex(330,256,()=>{});
const skyP=add(A.deco,new T.PlaneGeometry(3.32,2.57),new T.MeshBasicMaterial({map:skyCv,toneMapped:false}),.3,3.02,-.27,false);skyP.receiveShadow=false;
const wx=.3,wy=3.02;
[[3.56,.16,wx,1.72],[3.56,.16,wx,4.32]].forEach(a=>box(A.deco,a[0],a[1],.24,TRIM,a[2],a[3],.03,.04));
[wx-1.7,wx+1.7].forEach(x=>box(A.deco,.16,2.7,.24,TRIM,x,wy,.03,.04));
box(A.deco,.08,2.5,.08,TRIM,wx,wy,-.1,.02);box(A.deco,3.3,.08,.08,TRIM,wx,3.45,-.1,.02);
box(A.deco,3.8,.12,.42,TRIM,wx,1.62,.1,.05);
const rod=cyl(WA,.045,.045,4.9,DARKWOOD,wx,4.72,.3);rod.rotation.z=PI/2;
[-1,1].forEach(s=>sph(WA,.1,.1,.1,DARKWOOD,wx+s*2.5,4.72,.3));
const curtains=[-1,1].map(s=>{
  const g=new T.PlaneGeometry(.95,3.1,40,12),p=g.attributes.position;
  for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),k=1-.32*Math.exp(-Math.pow((y+.75)/.42,2));
    p.setX(i,x*k+(1-k)*s*.4);p.setZ(i,Math.sin(x*34)*.07*k)}
  g.computeVertexNormals();const h=group(WA,wx+s*1.98,4.7,.3);
  const m=add(h,g,M('#e9b44c',{side:T.DoubleSide}),0,-1.58,0);box(h,.72,.09,.2,'#c98a2b',s*.13,-2.33,0,.04);return h});
/* 小燈串 */
{const pts=[];for(let i=0;i<=40;i++){const x=-4.8+i*.24;pts.push([x,4.95-.32*Math.abs(Math.sin(i/40*PI*4)),.12])}
 tube(WB,pts,.014,'#6d5138');for(let i=1;i<40;i+=2){const q=pts[i];sph(WB,.065,.085,.065,bulbMat,q[0],q[1]-.09,q[2]);addGlow(WB,q[0],q[1]-.09,q[2]+.05,.55)}}
/* 掛畫 */
function frame(x,y,w,h,draw){box(WB,w+.16,h+.16,.09,WOOD,x,y,.06,.03);
  const m=add(WB,new T.PlaneGeometry(w,h),new T.MeshStandardMaterial({map:tex(200*w|0,200*h|0,draw),roughness:.9}),x,y,.112,false)}
frame(-.35,3.15,1,1.3,(g,w,h)=>{g.fillStyle='#2f6b66';g.fillRect(0,0,w,h);g.fillStyle='#f0b44a';g.beginPath();g.arc(w*.66,h*.3,w*.16,0,7);g.fill();
  g.fillStyle='#8fb9a2';g.beginPath();g.moveTo(0,h*.72);g.quadraticCurveTo(w*.3,h*.42,w*.62,h*.7);g.quadraticCurveTo(w*.8,h*.55,w,h*.62);g.lineTo(w,h);g.lineTo(0,h);g.fill();
  g.fillStyle='#e07c33';g.beginPath();g.moveTo(w*.2,h);g.lineTo(w*.22,h*.68);g.lineTo(w*.33,h*.78);g.lineTo(w*.47,h*.78);g.lineTo(w*.58,h*.68);g.lineTo(w*.6,h);g.fill()});
frame(.85,3.4,.75,.75,(g,w,h)=>{g.fillStyle='#fff4dc';g.fillRect(0,0,w,h);g.fillStyle='#d9693b';g.beginPath();g.arc(w/2,h/2,w*.36,0,7);g.fill();g.fillStyle='#fff4dc';g.beginPath();g.arc(w/2,h/2,w*.1,0,7);g.fill();g.strokeStyle='#fff4dc';g.lineWidth=3;[.18,.26].forEach(r=>{g.beginPath();g.arc(w/2,h/2,w*r,0,7);g.stroke()})});
frame(.85,2.45,.75,.6,(g,w,h)=>{g.fillStyle='#bcd6c4';g.fillRect(0,0,w,h);g.strokeStyle='#2f6b54';g.lineWidth=6;g.beginPath();g.moveTo(w/2,h*.95);g.lineTo(w/2,h*.25);g.stroke();g.fillStyle='#2f6b54';for(let i=0;i<3;i++)[-1,1].forEach(s=>{g.beginPath();g.ellipse(w/2+s*22,h*(.35+i*.2),20,9,s*-.5,0,7);g.fill()})});
/* 時鐘：顯示真實時間 */
const clock=group(WB,-3.6,3.75,.06);{const r=cyl(clock,.48,.48,.1,WOOD,0,0,0);r.rotation.x=PI/2;const f=cyl(clock,.41,.41,.02,'#fff8ea',0,0,.055);f.rotation.x=PI/2;
 for(let i=0;i<12;i++){const a=i/12*2*PI;sph(clock,.02,.02,.01,DARKWOOD,Math.sin(a)*.34,Math.cos(a)*.34,.07)}}
const hand=(l,w,c)=>{const g=group(clock,0,0,.08);box(g,w,l,.02,c,0,l/2-.03,0,.008);return g};
const hH=hand(.22,.045,'#4a3020'),hM=hand(.32,.03,'#4a3020');
/* 地上的窗光 */
const patch=add(room,new T.PlaneGeometry(3.4,3.4),new T.MeshBasicMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,map:tex(256,256,(g,w)=>{
  g.filter='blur(5px)';g.fillStyle='#fff';[[26,22,96,60],[134,22,96,60],[26,94,96,138],[134,94,96,138]].forEach(r=>g.fillRect(...r))})}),-1.9,.012,-.3,false);
patch.rotation.set(-PI/2,0,PI/2);patch.receiveShadow=false;

/* 地毯 */
{const R=2.35,s=new T.Shape(),n=26;for(let i=0;i<=n*8;i++){const a=i/(n*8)*2*PI,r=R+.09*Math.abs(Math.sin(a*n/2));i?s.lineTo(Math.cos(a)*r,Math.sin(a)*r):s.moveTo(r,0)}
 const rug=add(room,new T.ExtrudeGeometry(s,{depth:.045,bevelEnabled:false}),M('#fbeccd'),-.15,0,1.85);rug.rotation.x=-PI/2;
 [[2.15,'#d9773f'],[1.92,'#fbeccd'],[1.72,'#6fa08e'],[1.25,'#fbeccd'],[1.1,'#e9b44c']].forEach((a,i)=>{const c=add(room,new T.CircleGeometry(a[0],56),M(a[1],{roughness:1}),-.15,.05+i*.004,1.85,false);c.rotation.x=-PI/2})}

/* ---------- 床 ---------- */
const bed=group(room,3.15,0,-2.55),BEDTOP=.98;
box(bed,3.3,.42,4.5,WOOD,0,.38,0,.1);[[-1.5,2],[1.5,2],[-1.5,-2],[1.5,-2]].forEach(a=>cyl(bed,.1,.08,.25,DARKWOOD,a[0],.12,a[1]));
{const s=new T.Shape();s.moveTo(-1.75,0);s.lineTo(-1.75,1.6);s.bezierCurveTo(-1.75,2.35,-.7,2.1,0,2.5);s.bezierCurveTo(.7,2.1,1.75,2.35,1.75,1.6);s.lineTo(1.75,0);
 add(bed,new T.ExtrudeGeometry(s,{depth:.14,bevelEnabled:true,bevelSize:.05,bevelThickness:.05,bevelSegments:4}),M(WOOD),0,.08,-2.33)}
box(bed,3.42,.75,.18,WOOD,0,.42,2.24,.09);
box(bed,3.1,.44,4.25,'#fffaf0',0,.76,-.02,.18);
const pil=sph(bed,.95,.2,.5,'#fffdf6',.05,1.06,-1.6);
sph(bed,.42,.36,.2,'#e9b44c',-1.05,1.25,-1.72).rotation.x=-.35;
/* 棉被：會隨睡覺鼓起 */
const quiltTex=tex(512,512,(g,w)=>{g.fillStyle='#3d7f78';g.fillRect(0,0,w,w);const n=8,s=w/n;
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){if((i+j)%2){g.fillStyle='#4d938a';g.fillRect(i*s,j*s,s,s)}
    g.save();g.translate((i+.5)*s,(j+.5)*s);if((i+j)%2){g.fillStyle='#f4c766';for(let k=0;k<5;k++){g.rotate(PI*.4);g.beginPath();g.ellipse(0,-9,5,8,0,0,7);g.fill()}g.fillStyle='#fff3dc';g.beginPath();g.arc(0,0,5,0,7);g.fill()}g.restore()}
  g.strokeStyle='rgba(255,243,220,.5)';g.setLineDash([8,7]);g.lineWidth=2;for(let i=0;i<=n;i++){g.beginPath();g.moveTo(i*s,0);g.lineTo(i*s,w);g.moveTo(0,i*s);g.lineTo(w,i*s);g.stroke()}});
const QW=4.3,QL=3.05,qGeo=new T.PlaneGeometry(QW,QL,64,48);qGeo.rotateX(-PI/2);
const quilt=add(room,qGeo,new T.MeshStandardMaterial({map:quiltTex,roughness:1,side:T.DoubleSide}),3.15,0,-1.78);
const q0=qGeo.attributes.position.clone();let qK=-1;
function shapeQuilt(k,br){
  const p=qGeo.attributes.position;
  for(let i=0;i<p.count;i++){let x=q0.getX(i),z=q0.getZ(i);const ax=Math.abs(x),edge=1.6;
    let y=BEDTOP+.09+.018*Math.sin(x*5.8+1)*Math.sin(z*5.8),px=x;
    if(ax>edge){const o=ax-edge;px=Math.sign(x)*(edge+.1*Math.min(1,o*5)+.02*Math.sin(z*9));y-=o*1.0}
    const nz=z+QL/2; // 0 = 胸口
    const prof=lerp(1.24+br,1.08,smooth(.7,1.1,nz))*(1-smooth(1.5,2.35,nz));
    y+=k*prof*Math.exp(-Math.pow(ax/.98,4));
    const foot=smooth(QL-.25,QL,nz);y-=foot*.1;
    p.setXYZ(i,px,y,z)}
  p.needsUpdate=true;qGeo.computeVertexNormals();
}
/* 床頭櫃＋檯燈 */
const ns=group(room,.75,0,-4.4);box(ns,1,.85,.85,WOOD,0,.55,0,.08);box(ns,.82,.3,.06,'#c98a52',0,.7,.42,.03);box(ns,.82,.3,.06,'#c98a52',0,.36,.42,.03);
sph(ns,.045,.045,.045,'#f0c56b',0,.7,.47);sph(ns,.045,.045,.045,'#f0c56b',0,.36,.47);
const nsW=group(ns);only.warm.push(nsW);
lathe(nsW,[[0,0],[.2,0],[.24,.1],[.2,.26],[.07,.36],[.05,.42]],'#4d938a',-.18,.97,-.05);
add(nsW,new T.CylinderGeometry(.2,.36,.42,32,1,true),shadeMat,-.18,1.56,-.05,false);lamp(ns,-.18,1.6,.1,9,2.6);

/* ---------- 黑膠櫃 ---------- */
const vc=group(room,-2.05,0,-4.4);
box(vc,2.7,.1,.95,WOOD,0,1.12,0,.04);box(vc,2.7,.1,.95,WOOD,0,.28,0,.04);[-1.3,0,1.3].forEach(x=>box(vc,.1,.85,.93,WOOD,x,.7,0,.03));box(vc,2.6,.8,.05,DARKWOOD,0,.7,-.42,.02);
[[-1.2,.3],[1.2,.3],[-1.2,-.3],[1.2,-.3]].forEach(a=>cyl(vc,.05,.035,.26,DARKWOOD,a[0],.12,a[1]));
{const cs=['#d9693b','#2f6b66','#e9b44c','#86ab97','#f4e3bd','#a8482c','#3f5f73'];for(let s=0;s<2;s++)for(let i=0;i<13;i++){const m=box(vc,.06,.64+rnd(.04),.66,cs[Math.random()*7|0],-1.17+s*1.3+i*.085,.66,.05,.01);m.rotation.z=i>11?-.16:0}}
const tt=group(vc,.58,1.17,0);box(tt,1.35,.17,.86,'#7a4726',0,.1,0,.06);
const platter=group(tt,-.18,.2,.035);cyl(platter,.39,.39,.04,'#c9ccc6',0,0,0,{metalness:.5,roughness:.4});
const recTex=tex(256,256,(g)=>{g.fillStyle='#1d1b1a';g.fillRect(0,0,256,256);for(let r=50;r<126;r+=5){g.strokeStyle=r%15?'#2d2a28':'#3d3936';g.beginPath();g.arc(128,128,r,0,7);g.stroke()}
  g.fillStyle='rgba(255,255,255,.13)';[0,PI].forEach(a=>{g.beginPath();g.moveTo(128,128);g.arc(128,128,124,a,a+.45);g.fill()});
  g.fillStyle='#e8812f';g.beginPath();g.arc(128,128,44,0,7);g.fill();g.fillStyle='#fff3e2';g.beginPath();g.arc(128,146,16,0,7);g.fill();g.beginPath();g.moveTo(98,112);g.lineTo(106,92);g.lineTo(120,108);g.moveTo(158,112);g.lineTo(150,92);g.lineTo(136,108);g.fill();g.fillStyle='#1d1b1a';g.beginPath();g.arc(128,128,4,0,7);g.fill()});
const disc=add(platter,new T.CylinderGeometry(.37,.37,.02,48),[M('#1d1b1a'),new T.MeshStandardMaterial({map:recTex,roughness:.35}),M('#1d1b1a')],0,.035,0);
const tone=group(tt,.45,.28,-.22);cyl(tone,.07,.08,.14,'#d8d2c4',0,-.03,0);{const a=box(tone,.03,.03,.56,'#efe8d8',0,.05,.26,.01);box(tone,.07,.05,.11,'#d9693b',0,.03,.54,.015)}
sph(tt,.05,.03,.05,'#f0c56b',.5,.2,.3);
/* 靠牆的唱片封面、喇叭 */
/* 掀開的透明防塵蓋；播放時唱片封套立在蓋子前 */
const lidA=new T.MeshStandardMaterial({color:'#dff0ee',transparent:true,opacity:.17,roughness:.1,depthWrite:false,side:T.DoubleSide}),lidE=new T.MeshStandardMaterial({color:'#f3faf8',transparent:true,opacity:.55,roughness:.2});
const cover=group(tt,0,.19,-.4);cover.rotation.x=-.13;
{const p=add(cover,new T.BoxGeometry(1.31,.84,.018),lidA,0,.42,0,false);p.receiveShadow=false;
 const e=(w,h,d,x,y,z)=>{const b=add(cover,new T.BoxGeometry(w,h,d),lidE,x,y,z,false);b.receiveShadow=false};
 e(1.33,.022,.1,0,.84,.045);[-1,1].forEach(s=>{e(.022,.84,.1,s*.655,.42,.045);box(cover,.1,.06,.06,'#c9ccc6',s*.45,0,-.01,.015,{metalness:.5,roughness:.4})})}
const sleeve=box(cover,.66,.66,.022,new T.MeshStandardMaterial({map:tex(200,200,(g,w)=>{g.fillStyle='#e9b44c';g.fillRect(0,0,w,w);g.fillStyle='#d9693b';for(let i=0;i<4;i++){g.beginPath();g.arc(100,200,150-i*36,PI,0);g.fillStyle=['#d9693b','#f7e4bd','#2f6b66','#f7e4bd'][i];g.fill()}}),roughness:.8}),-.16,.36,.03,.008);let slvK=0;
const spk=group(vc,-1.08,1.17,.12);box(spk,.42,.62,.4,'#8a5630',0,.31,0,.06);{const a=cyl(spk,.13,.13,.03,'#2c2a28',0,.22,.2);a.rotation.x=PI/2;const b=cyl(spk,.07,.07,.03,'#2c2a28',0,.47,.2);b.rotation.x=PI/2}

/* ---------- 零食櫃上方的層板（放書與節日小物） ---------- */
{const g=group(room,-4.62,0,-3.15);box(g,.74,.07,1.66,WOOD,0,2.36,0,.02);[-.6,.6].forEach(z=>box(g,.5,.06,.07,DARKWOOD,-.1,2.28,z,.015))}

/* ---------- 窗邊臥榻 ---------- */
const bench=group(room,-4.3,0,-.3);box(bench,1.3,.5,3.5,'#c98a52',0,.3,0,.06);[-1.1,0,1.1].forEach(z=>box(bench,.05,.32,.95,'#d99c66',.65,.3,z,.02));
box(bench,1.28,.22,3.46,'#d9773f',0,.65,0,.1);
const cu=(p,c,x,y,z,ry,rx=0)=>{const m=box(p,.75,.75,.26,c,x,y,z,.12);m.rotation.set(rx,ry,0);return m};
cu(bench,'#fbeccd',-.1,1.08,-1.42,0,.25);cu(bench,'#6fa08e',-.05,1.06,1.45,0,-.3);

/* ---------- 單人沙發＋立燈 ---------- */
const arm=group(room,-3.45,0,2.2);arm.rotation.y=1.0;const AC='#5f9688',AC2='#74aa9b';
box(arm,1.9,.55,1.6,AC,0,.42,0,.18);box(arm,1.25,.28,1.3,AC2,0,.72,.14,.13);
{const b=box(arm,1.75,1.75,.42,AC,0,1.2,-.68,.2);b.rotation.x=-.12;const c=box(arm,1.2,.95,.25,AC2,0,1.3,-.44,.12);c.rotation.x=-.12}
[-.86,.86].forEach(x=>{box(arm,.4,.62,1.55,AC,x,.85,.05,.19)});[[-.75,.6],[.75,.6],[-.75,-.6],[.75,-.6]].forEach(a=>cyl(arm,.07,.04,.2,DARKWOOD,a[0],.08,a[1]));
const fL=group(room,-4.5,0,.95);const fW=group(fL);only.warm.push(fW);cyl(fW,.36,.4,.08,DARKWOOD,0,.04,0);cyl(fW,.035,.035,3.1,DARKWOOD,0,1.6,0);
add(fW,new T.CylinderGeometry(.3,.56,.6,36,1,true),shadeMat,0,3.25,0,false);lamp(fL,1.3,3.9,.7,8,0);addGlow(fW,0,3.2,0,3.4);

/* ---------- 茶桌 ---------- */
const tb=group(room,.12,0,2.35);cyl(tb,.92,.92,.09,'#c98a52',0,.6,0);cyl(tb,.86,.8,.06,WOOD,0,.53,0);[0,1,2,3].forEach(i=>{const a=i*PI/2+.78;cyl(tb,.06,.045,.52,DARKWOOD,Math.cos(a)*.6,.28,Math.sin(a)*.6)});
const pot=group(tb,.42,.65,.08);sph(pot,.25,.22,.25,'#f7ead0',0,.2,0,{roughness:.35});sph(pot,.13,.05,.13,'#d9773f',0,.4,0,{roughness:.35});sph(pot,.04,.04,.04,'#d9773f',0,.46,0);
tube(pot,[[.2,.15,0],[.34,.2,0],[.4,.36,0]],.045,'#f7ead0',{roughness:.35});{const h=add(pot,new T.TorusGeometry(.13,.028,10,24,PI*1.2),M('#f7ead0',{roughness:.35}),-.23,.21,0);h.rotation.z=PI*.4}
{const p=lathe(tb,[[0,0],[.26,0],[.34,.05]],'#86ab97',-.38,.65,.3,{roughness:.5});[[0,0],[.13,.06],[-.1,.09],[.02,-.13]].forEach((a,i)=>{const c=cyl(tb,.1,.1,.045,'#c98440',-.38+a[0],.7+i*.012,.3+a[1]);[0,1,2].forEach(k=>sph(tb,.016,.012,.016,'#5a3218',c.position.x+Math.cos(k*2+i)*.05,.727+i*.012,c.position.z+Math.sin(k*2+i)*.05))})}
const cushion=box(room,1.35,.22,1.25,'#d9773f',-.75,.16,1,.11);cushion.rotation.y=.3;
const spare=group(tb,.0,.65,.52);lathe(spare,[[0,0],[.09,0],[.14,.16],[.125,.16],[.085,.02],[0,.02]],'#4d938a',0,0,0,{roughness:.4});cyl(spare,.12,.12,.01,'#a85a1e',0,.12,0,{roughness:.3});

/* ---------- 魚缸 ---------- */
const TK={x:3.45,z:3.95,w:1.2,d:3.0,y0:.74,top:1.8},tank=group(room,TK.x,0,TK.z);tank.rotation.y=-PI/2; // 正面朝外，背面對著床尾；缸內座標的長邊是 z
box(tank,1.34,.54,3.15,WOOD,0,.37,0,.06);[-.76,.76].forEach(z=>{box(tank,.05,.38,1.4,'#c98a52',.665,.37,z,.02);sph(tank,.04,.04,.04,'#f0c56b',.705,.42,z*.2)});
[[-.54,1.42],[.54,1.42],[-.54,-1.42],[.54,-1.42]].forEach(p=>cyl(tank,.06,.05,.12,DARKWOOD,p[0],.05,p[1]));
box(tank,1.28,.07,3.08,'#c98a52',0,.67,0,.02);
{const g=new T.BoxGeometry(TK.w-.03,.12,TK.d-.03,12,1,30),p=g.attributes.position;for(let i=0;i<p.count;i++)if(p.getY(i)>0)p.setY(i,.06+Math.sin(p.getZ(i)*4+1)*.03+Math.sin(p.getX(i)*7)*.015);g.computeVertexNormals();add(tank,g,M('#f3e3bd'),0,.77,0)}
const weeds=[];[[-.3,-.55,.3],[.22,1.12,.26]].forEach(q=>{const w=group(tank,q[0],.86,q[1]);sph(w,.14,.07,.14,'#b8574a',0,0,0);for(let k=0;k<16;k++){const v=k*2.4,R=.03+(k%5)*.022,t=tube(w,[[Math.cos(v)*R,0,Math.sin(v)*R],[Math.cos(v)*R*1.5,q[2]*.55,Math.sin(v)*R*1.5],[Math.cos(v)*R*2.1,q[2]*(.8+(k%3)*.1),Math.sin(v)*R*2.1]],.017,k%2?'#ff9a7a':'#ffb59a')}weeds.push(w)});
{ // 珊瑚、礁石、海星
  const coral=(x,z,c,h,n)=>{const g=group(tank,x,.82,z);for(let k=0;k<n;k++){const v=k/n*2*PI+x*7,R=.07+(k%3)*.05,H=h*(.65+(k%4)*.12),tip=[Math.cos(v)*R*1.7,H,Math.sin(v)*R*1.7];tube(g,[[0,0,0],[Math.cos(v)*R,H*.5,Math.sin(v)*R],tip],.03,c);sph(g,.042,.042,.042,c,...tip)}};
  coral(-.28,-1.18,'#f0653f',.66,9);coral(.14,-.98,'#ffc04d',.4,7);coral(-.3,.62,'#e8566a',.55,8);coral(.02,1.28,'#f0873f',.46,7);
  [[-.12,-.2,.2],[-.3,.05,.14],[.3,-1.25,.13],[-.25,1.05,.17]].forEach((q,i)=>sph(tank,q[2]*1.2,q[2],q[2]*1.1,i%2?'#b7ab97':'#9d9385',q[0],.86,q[1]));
  const st=group(tank,.34,.875,.45);for(let k=0;k<5;k++){const v=k/5*2*PI,b=sph(st,.1,.025,.035,'#f07f35',Math.cos(v)*.075,0,Math.sin(v)*.075);b.rotation.y=-v}sph(st,.05,.032,.05,'#f07f35',0,0,0);
  sph(tank,.09,.04,.07,'#fbeccd',.3,.87,-.3)}
/* 小石拱門 */
{const m=add(tank,new T.TorusGeometry(.26,.09,10,24,PI),M('#c9b28c'),-.05,.82,.12);m.rotation.y=PI/2+.25}
const glassM=new T.MeshStandardMaterial({color:'#d8f3f2',transparent:true,opacity:.07,roughness:.08,depthWrite:false}),waterM=new T.MeshStandardMaterial({color:'#5cc3e8',emissive:'#2685b8',emissiveIntensity:0,transparent:true,opacity:.1,roughness:.2,depthWrite:false}),deepM=new T.MeshStandardMaterial({color:'#2f8fc4',emissive:'#136c9e',emissiveIntensity:.1,transparent:true,opacity:.86,roughness:1,depthWrite:false,side:1});
{const g=add(tank,new T.BoxGeometry(TK.w,1.25,TK.d),glassM,0,1.325,0,false);g.receiveShadow=false;const w=add(tank,new T.BoxGeometry(TK.w-.03,TK.top-.72,TK.d-.03),waterM,0,(TK.top+.72)/2,0,false);w.receiveShadow=false;const bk=add(tank,w.geometry,deepM,0,(TK.top+.72)/2,0,false);bk.receiveShadow=false;bk.renderOrder=-1;
 const s=add(tank,new T.PlaneGeometry(TK.w-.03,TK.d-.03),new T.MeshBasicMaterial({color:'#e9ffff',transparent:true,opacity:.2,depthWrite:false}),0,TK.top+.004,0,false);s.rotation.x=-PI/2;s.receiveShadow=false;
 const e=(w,h,d,x,y,z)=>box(tank,w,h,d,'#fff6e4',x,y,z,.012);[-1,1].forEach(s=>{e(.035,.04,TK.d+.03,s*TK.w/2,1.95,0);e(TK.w+.03,.04,.035,0,1.95,s*TK.d/2)});
 [[1,1],[1,-1],[-1,1],[-1,-1]].forEach(q=>e(.025,1.25,.025,q[0]*TK.w/2,1.325,q[1]*TK.d/2));
 // 玻璃反光
 [[.55,.16],[.33,.06]].forEach(q=>{const s=new T.Shape();s.moveTo(0,0);s.lineTo(q[1],0);s.lineTo(q[1]-.32,1.02);s.lineTo(-.32,1.02);const m=add(tank,new T.ExtrudeGeometry(s,{depth:.001,bevelEnabled:false}),new T.MeshBasicMaterial({color:'#ffffff',transparent:true,opacity:.16,depthWrite:false}),TK.w/2+.012,.8,-q[0],false);m.rotation.y=PI/2;m.receiveShadow=false})}
/* 魚 */
const fishes=[];const finS=new T.Shape();finS.moveTo(0,0);finS.bezierCurveTo(-.05,.07,-.12,.12,-.17,.1);finS.quadraticCurveTo(-.12,0,-.17,-.1);finS.bezierCurveTo(-.12,-.12,-.05,-.07,0,0);
const finG=new T.ExtrudeGeometry(finS,{depth:.008,bevelEnabled:false}),dorS=new T.Shape();dorS.moveTo(.06,0);dorS.quadraticCurveTo(0,.1,-.08,.08);dorS.lineTo(-.08,0);const dorG=new T.ExtrudeGeometry(dorS,{depth:.008,bevelEnabled:false});
['clown','tang','yellow','idol','clown'].forEach((kind,i)=>{const f=group(tank),b=group(f);b.scale.setScalar([1.3,1.3,1.2,1.15,1.0][i]);b.rotation.y=-PI/2;const o={roughness:.4,side:T.DoubleSide};
  const [body,fin,tl,ry]={clown:['#f4772b','#f4772b','#f4772b',.1],tang:['#2468d8','#1b3f8f','#ffd23f',.115],yellow:['#ffd21f','#f6b900','#ffd21f',.14],idol:['#fbf6e6','#1d242b','#1d242b',.145]}[kind];
  sph(b,.15,ry,.058,body,0,0,0,o);
  const band=(x,w,c,k=1)=>sph(b,w,ry*k*Math.sqrt(1-(x/.15)**2)+.004,.061*Math.sqrt(1-(x/.15)**2)+.003,c,x,0,0,o);
  if(kind==='clown'){[[.052,.02],[-.04,.024],[-.115,.012]].forEach(q=>{band(q[0],q[1]+.007,'#22262b',.98);band(q[0],q[1],'#ffffff',1.01)})}
  if(kind==='tang'){sph(b,.09,.045,.062,'#141c2e',-.025,.028,0,o);sph(b,.045,.022,.064,'#2468d8',0,.012,0,o)}
  if(kind==='idol'){band(.055,.026,'#1d242b');band(-.06,.032,'#1d242b');band(-.005,.02,'#ffd23f');tube(b,[[0,.12,0],[-.08,.27,0],[-.24,.3,0]],.007,'#fbf6e6')}
  if(kind==='yellow'){sph(b,.05,.035,.05,'#ffd21f',.14,-.015,0,o);sph(b,.012,.008,.06,'#ffffff',-.105,0,0,o)}
  [-1,1].forEach(s=>{const x=kind==='yellow'?.11:.095;sph(b,.022,.024,.012,'#ffffff',x,.028,s*.052);sph(b,.013,.015,.009,'#161a1f',x+.005,.028,s*.061);sph(b,.004,.004,.003,'#ffffff',x+.01,.034,s*.069)});
  const d=add(b,dorG,M(fin,o),0,ry*.75,-.004);if(kind==='yellow'||kind==='idol'){d.scale.set(1.25,1.3,1);const u=add(b,dorG,M(fin,o),0,-ry*.75,-.004);u.scale.set(1.25,-1.1,1)}
  const t=group(b,-.125,0,0);add(t,finG,M(tl,o),0,0,-.004);const fins=[-1,1].map(s=>{const g=group(b,.02,-.035,s*.052);const m=add(g,finG,M(tl,o));m.scale.setScalar(.5);g.rotation.y=s*.6;return g});
  fishes.push({f,t,fins,p:V(rnd(-.3,.3),rnd(1.1,1.6),-1+i*.5),to:V(0,1.35,0),until:0,yaw:rnd(6),pitch:0,ph:rnd(9),sp:rnd(.2,.32)})});
function stepFish(dt,feed){const t=S.now;fishes.forEach((q,i)=>{
  if(feed&&!q.feed)q.until=t+i*.25;q.feed=feed;
  if(t>q.until||q.p.distanceTo(q.to)<.08){if(feed)q.to.set(rnd(-.3,.25),rnd(1.5,1.66),rnd(.1,1.15));else q.to.set(rnd(-.32,.32),rnd(1.05,1.62),rnd(-1.15,1.15));q.until=t+(feed?rnd(.6,1.3):rnd(3,6))}
  const d=tmp.subVectors(q.to,q.p),L=Math.max(.001,d.length()),yaw=Math.atan2(d.x,d.z);q.yaw+=angDelta(q.yaw,yaw)*(1-Math.exp(-(feed?6:2.2)*dt));q.pitch=damp(q.pitch,clamp(d.y/L,-.6,.6),3,dt);
  const v=q.sp*(feed?2.3:1)*clamp(L*3,.25,1);q.v=v;const fx=Math.sin(q.yaw)*Math.cos(q.pitch),fz=Math.cos(q.yaw)*Math.cos(q.pitch);
  q.p.x=clamp(q.p.x+fx*v*dt,-.34,.34);q.p.z=clamp(q.p.z+fz*v*dt,-1.2,1.2);q.p.y=clamp(q.p.y+Math.sin(q.pitch)*v*dt,1.03,1.7);
  q.f.position.copy(q.p);q.f.position.y+=Math.sin(t*1.6+q.ph)*.012;q.f.rotation.set(-q.pitch*.8,q.yaw,0,'YXZ');q.ph2=(q.ph2||q.ph)+dt*(6+v*26);q.t.rotation.y=Math.sin(q.ph2)*.55;q.fins.forEach((g,k)=>g.rotation.y=(k?1:-1)*(.6+Math.sin(q.ph2*.6)*.3))});
  weeds.forEach((w,i)=>{w.rotation.x=Math.sin(t*1.1+i)*.09;w.rotation.z=Math.sin(t*.8+i*2)*.07})}
{ // 點心櫃（原本書桌的位置）：餅乾罐與茶葉罐
  const g=group(room,-4.5,0,-3.15);g.rotation.y=PI/2;box(g,1.45,.86,.62,WOOD,0,.5,0,.05);box(g,1.55,.08,.7,'#c98a52',0,.97,0,.02);[-.62,.62].forEach(x=>cyl(g,.05,.04,.1,DARKWOOD,x,.04,0));
  [-.35,.35].forEach(x=>{box(g,.64,.66,.04,'#c98a52',x,.5,.32,.02);sph(g,.04,.04,.04,'#f0c56b',x>0?x-.22:x+.22,.55,.36)});
  const roll=(p,x,y,z,len,tip,dot)=>{const q=group(p,x,y,z);cyl(q,.028,.028,len,'#f0d08a',0,len/2,0);cyl(q,.034,.034,len*.45,tip,0,len*.8,0);for(let i=0;i<9;i++){const v=i*2.4;sph(q,.009,.009,.009,dot,Math.cos(v)*.034,len*(.6+(i%5)*.085),Math.sin(v)*.034)}return q};
  // [口味, 盒色, 字色, 沾醬色, 碎粒色, 餅身色]
  const FL=[[['Raspberry','White Choc'],'#a61843','#f6ead2','#f6dde0','#c22c4e','#efd9a8'],[['Hong Kong','Milk Tea'],'#9c6a50','#f7ecd8','#c98f52','#e6bd83','#dfb57a'],
    [['Mint','Chocolate'],'#a9cdc4','#4a2a20','#4a2a20','#7a5040','#6b3f2c'],[['Choco','Banana'],'#ecdc97','#9c1f26','#2e1c14','#52362a','#c98f4a'],[['Mango','Strawberry'],'#e5ad7b','#9c2f48','#c25a62','#e29098','#d98a8a']];
  const boxArt=([nm,bg,ink,tip,dot,body])=>tex(512,832,q=>{const S_='Georgia,"Times New Roman",serif';q.fillStyle=bg;q.fillRect(0,0,512,832);
    q.strokeStyle=ink;q.lineWidth=3;q.globalAlpha=.55;q.strokeRect(26,26,460,780);q.globalAlpha=1;q.fillStyle=ink;q.textAlign='center';
    q.font='bold 148px '+S_;q.fillText('00K',256,184);q.font='italic 54px '+S_;q.fillText('Egg Roll',256,252);
    q.fillStyle='rgba(255,250,238,.94)';q.beginPath();q.moveTo(92,640);q.lineTo(92,450);q.arc(256,450,164,PI,0);q.lineTo(420,640);q.closePath();q.fill();
    [[212,474,-.3],[300,474,.3]].forEach(([x,y,r])=>{q.save();q.translate(x,y);q.rotate(r);const gr=q.createLinearGradient(-30,0,30,0);gr.addColorStop(0,'rgba(0,0,0,.22)');gr.addColorStop(.35,'rgba(255,255,255,.22)');gr.addColorStop(1,'rgba(0,0,0,.18)');
      q.fillStyle=body;q.beginPath();q.roundRect(-28,-140,56,292,10);q.fill();q.fillStyle=tip;q.beginPath();q.roundRect(-33,-144,66,150,16);q.fill();q.fillStyle=dot;for(let i=0;i<46;i++){q.beginPath();q.arc(-27+i*29%54,-138+i*47%136,2+i%3*1.6,0,7);q.fill()}q.fillStyle=gr;q.beginPath();q.roundRect(-33,-144,66,296,12);q.fill();q.restore()});
    q.fillStyle=ink;q.font='42px '+S_;nm.forEach((s,i)=>q.fillText(s,256,708+i*52))});
  FL.forEach((f,k)=>{const bg=f[1],b=group(g,-.57+k*.285,1.01,-.14-(k%2)*.03);b.rotation.y=(k-2)*-.06;box(b,.265,.45,.12,bg,0,.225,0,.008,{roughness:.55});
    const t=boxArt(f);t.anisotropy=8;const m=add(b,new T.PlaneGeometry(.255,.415),new T.MeshStandardMaterial({map:t,color:'#959595',emissive:'#ffffff',emissiveMap:t,emissiveIntensity:.62,roughness:.6}),0,.225,.0615,false);m.receiveShadow=false});
  cyl(g,.21,.19,.025,'#fbf6ea',.22,1.022,.17);FL.slice(0,4).forEach((f,k)=>{const q=roll(g,.06,1.055,.08+k*.06,.32,f[3],f[4]);q.rotation.z=-PI/2});}
let coatRack;
{ // 玄關：門墊、掛包衣帽架、小鞋架
  const mt=group(room,.35,0,4.55);box(mt,1.25,.04,.78,'#8a6a45',0,.02,0,.02);box(mt,1.07,.012,.6,'#b99a6c',0,.046,0,.005);
  const w=add(mt,new T.PlaneGeometry(1,.4),new T.MeshBasicMaterial({map:tex(320,128,q=>{q.fillStyle='#4a3420';q.font='bold 74px sans-serif';q.textAlign='center';q.fillText('HOME',160,90)}),transparent:true}),0,.055,0,false);w.rotation.x=-PI/2;w.receiveShadow=false;
  const c=coatRack=group(room,-4.45,0,-4.45);cyl(c,.24,.27,.06,DARKWOOD,0,.03,0);cyl(c,.035,.035,1.75,DARKWOOD,0,.9,0);sph(c,.07,.07,.07,DARKWOOD,0,1.8,0);
  [0,1,2].forEach(i=>{const v=i*2.1+.4;tube(c,[[0,1.55,0],[Math.cos(v)*.16,1.58,Math.sin(v)*.16],[Math.cos(v)*.21,1.68,Math.sin(v)*.21]],.022,'#4a3020')});
  const bg=group(c,.2,.98,.1);box(bg,.34,.38,.17,'#d9693b',0,0,0,.08);box(bg,.34,.14,.19,'#b8502c',0,.14,0,.05);sph(bg,.028,.028,.02,'#f0c56b',0,.09,.1);tube(bg,[[-.12,.19,0],[-.17,.5,-.05],[-.05,.63,-.05],[.0,.55,-.05],[.1,.19,0]],.018,'#8a3c20');
  const s=group(room,1.38,0,4.15);[.1,.42].forEach(y=>box(s,.82,.045,.44,WOOD,0,y,0,.015));[-.4,.4].forEach(x=>box(s,.05,.46,.42,WOOD,x,.23,0,.015));
  [[-.22,.44,'#3d7f78'],[.2,.44,'#f0b44a'],[-.2,.12,'#fbf6ea']].forEach(([x,y,col])=>[-.08,.08].forEach(dx=>{box(s,.13,.05,.28,'#4a3020',x+dx,y+.025,0,.02);sph(s,.07,.07,.12,col,x+dx,y+.08,.03)}))}
/* 拖鞋 */
[[1.0,-1.35,.2],[1.02,-.98,-.05]].forEach(a=>{const g=group(room,a[0],0,a[1]);only.warm.push(g);g.rotation.y=-PI/2+a[2];box(g,.24,.06,.42,'#fbeccd',0,.04,0,.03);const s=sph(g,.14,.1,.14,'#d9773f',0,.09,.09)});

/* ============ 科技佈置 ============ */
const ledMat=new T.MeshBasicMaterial({color:'#6fe9e2',toneMapped:false}),ledO=new T.MeshBasicMaterial({color:'#ffa45c',toneMapped:false}),ledD=new T.MeshBasicMaterial({color:'#3fa3b8',toneMapped:false});
const LEDS=[[ledMat,C('#7af3ea'),C('#5b8f94')],[ledO,C('#ffa860'),C('#9a7355')],[ledD,C('#3fa9c4'),C('#3d6675')]];
const cGlow=tex(128,128,g=>{const r=g.createRadialGradient(64,64,0,64,64,64);r.addColorStop(0,'rgba(120,240,232,.75)');r.addColorStop(.4,'rgba(80,205,215,.25)');r.addColorStop(1,'rgba(60,180,200,0)');g.fillStyle=r;g.fillRect(0,0,128,128)});
const tGlows=[];
const TG=(p,x=0,y=0,z=0)=>{const g=group(p,x,y,z);only.tech.push(g);return g};
const led=(p,w,h,d,x,y,z,m=ledMat)=>{const b=add(p,new T.BoxGeometry(w,h,d),m,x,y,z,false);b.receiveShadow=false;return b};
const halo=(p,x,y,z,s)=>{const m=new T.Sprite(new T.SpriteMaterial({map:cGlow,blending:T.AdditiveBlending,depthWrite:false,transparent:true}));m.position.set(x,y,z);m.material.depthTest=false;m.scale.setScalar(s);p.add(m);tGlows.push(m)};
const pool=(p,x,z,w,d)=>{const m=add(p,new T.PlaneGeometry(w,d),new T.MeshBasicMaterial({map:cGlow,transparent:true,depthWrite:false,blending:T.AdditiveBlending}),x,.062,z,false);m.rotation.x=-PI/2;m.receiveShadow=false;tGlows.push(m)};
const wash=(p,x,y,z,w,h)=>{const m=add(p,new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:cGlow,transparent:true,depthWrite:false,blending:T.AdditiveBlending}),x,y,z,false);m.receiveShadow=false;tGlows.push(m)};
const GRAPH='#2c3a44',SHELL='#eef4f5';
/* 地板與棉被貼圖 */
const tileTex=tex(1024,1024,(g,w)=>{const n=8,s=w/n;for(let i=0;i<n;i++)for(let j=0;j<n;j++){const v=rnd(-5,5)|0;g.fillStyle=`rgb(${126+v},${148+v},${159+v})`;g.fillRect(i*s,j*s,s,s);g.strokeStyle='rgba(44,64,76,.55)';g.lineWidth=4;g.strokeRect(i*s,j*s,s,s);g.fillStyle='rgba(255,255,255,.09)';g.fillRect(i*s+4,j*s+4,s-8,5)}});
const flLines=TG(room);{const m=add(flLines,new T.PlaneGeometry(10.2,10.2),new T.MeshBasicMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,map:tex(1024,1024,(g,w)=>{g.strokeStyle='#7af3ea';g.lineWidth=5;g.lineJoin='round';g.shadowColor='#5fe0dc';g.shadowBlur=16;
  const P=(...p)=>{g.beginPath();p.forEach((q,i)=>i?g.lineTo(...q):g.moveTo(...q));g.stroke();const e=p[p.length-1];g.beginPath();g.arc(e[0],e[1],7,0,7);g.stroke()};
  P([40,984],[984,984],[984,420]);P([40,984],[40,900]);P([984,850],[900,768],[768,768]);P([400,984],[400,930]);P([384,40],[384,300],[430,346]);P([700,984],[640,924],[640,860])})}),0,-.006,0,false);m.rotation.x=-PI/2;m.receiveShadow=false;tGlows.push(m)}
const quiltTech=tex(512,512,(g,w)=>{g.fillStyle='#235a70';g.fillRect(0,0,w,w);g.lineWidth=5;g.lineCap='round';const s=64;for(let i=0;i<8;i++)for(let j=0;j<8;j++){const x=i*s+32,y=j*s+32,k=(i*5+j*3)%4;g.strokeStyle='#3b88a0';g.beginPath();if(k<2){g.moveTo(x-32,y);g.lineTo(x,y);g.lineTo(x,y+(k?32:-32))}else{g.moveTo(x-32,y);g.lineTo(x+32,y)}g.stroke();if((i*3+j)%3===0){g.fillStyle=(i+j)%4?'#7fe3dc':'#ffb070';g.beginPath();g.arc(x,y,9,0,7);g.fill()}}});
/* 牆面燈條 */
{const b=TG(B.deco);led(b,9.7,.07,.07,0,5.0,.06);led(b,9.8,.05,.05,0,1.42,.05,ledD);wash(b,0,4.7,.02,13,1.7);
 const c=TG(A.deco);led(c,9.8,.07,.07,0,5.0,.06);led(c,4.1,.05,.05,-2.9,1.42,.05,ledD);led(c,2.6,.05,.05,3.6,1.42,.05,ledD);wash(c,0,4.7,.02,13,1.7);
 // 智慧捲簾
 box(c,3.95,.26,.24,SHELL,wx,4.5,.2,.08);for(let i=0;i<4;i++)box(c,3.5,.1,.05,'#cbd8dc',wx,4.28-i*.13,.2,.02).rotation.x=.5;led(c,.5,.03,.02,wx+1.3,4.5,.325)}
/* 六角燈板 */
const hexG=TG(B.deco,-3.45,3.55,.05);{const g=hexG;[[0,0,0],[1,0,1],[-1,0,2],[.5,1,0],[-.5,1,1],[.5,-1,0],[1.5,-1,2]].forEach(q=>{const m=add(g,new T.CylinderGeometry(.27,.29,.07,6),[ledMat,ledO,ledD][q[2]],q[0]*.53,q[1]*.46,0);m.rotation.x=PI/2;m.receiveShadow=false});wash(g,.2,0,-.03,3.2,3)}
/* 牆上的狀態螢幕 */
const dash=tex(448,256,()=>{});
{const g=TG(B.deco,.35,3.12,.06);box(g,2.62,1.56,.12,GRAPH,0,0,0,.07);const m=add(g,new T.PlaneGeometry(2.45,1.4),new T.MeshBasicMaterial({map:dash,toneMapped:false}),0,0,.068,false);m.receiveShadow=false;wash(g,0,0,-.04,4.4,3.2)}
const LABEL={idle:'休息中',working:'工作中',waiting:'等你批准',done:'完成了'};
function drawDash(t){const g=dash.g,f='Huninn,"PingFang TC","Microsoft JhengHei",sans-serif',d=new Date(),dim=lerp(.72,1,lK);g.globalAlpha=1;g.fillStyle='#10272f';g.fillRect(0,0,448,256);g.globalAlpha=dim;
  g.fillStyle='#e9fbf9';g.font='54px '+f;g.textAlign='left';const hn=hourNow(),mm=Math.floor(hn*60);g.fillText(String(mm/60|0).padStart(2,'0')+(d.getSeconds()%2?':':' ')+String(mm%60).padStart(2,'0'),24,68);
  const c={idle:'#7af3ea',working:'#ffa860',waiting:'#ffd86b',done:'#8ff0a4'}[S.status];g.textAlign='right';g.font='32px '+f;g.fillStyle=c;g.fillText(LABEL[S.status],424,62);
  const mu=S.at==='vinyl'&&!S.seg;
  if(mu&&SONG.cur&&!QUIZ.on){g.textAlign='left';g.font='26px '+f;g.fillStyle='#e9fbf9';g.fillText(SONG.cur[0],24,112,400)}
  if(mu||S.status==='working')for(let i=0;i<20;i++){const v=mu?.2+.8*Math.abs(Math.sin(t*5.2+i*1.7)*Math.sin(t*2.3+i*.6)):.12+.75*Math.abs(Math.sin(i*.55-t*2.2));g.fillStyle=i%5===4?'#ffa860':'#4fc3c8';const H=v*(mu?95:130);g.fillRect(24+i*20.3,232-H,13,H)}
  else{g.lineWidth=5;g.strokeStyle='#4fc3c8';g.beginPath();for(let x=0;x<=400;x+=6){const u=((x-t*70)%200+200)%200,y=170-(u>84&&u<116?Math.sin((u-84)/32*2*PI)*46:Math.sin(x*.03+t)*4);x?g.lineTo(24+x,y):g.moveTo(24+x,y)}g.stroke()}
  g.globalAlpha=1;dash.needsUpdate=true}
const blink=[];
/* 立燈 → 光柱燈；床頭燈 → 光球 */
{const g=TG(fL);cyl(g,.34,.38,.08,GRAPH,0,.04,0);cyl(g,.07,.07,.35,GRAPH,0,.25,0);const c=cyl(g,.075,.075,2.9,ledMat,0,1.85,0);c.castShadow=c.receiveShadow=false;cyl(g,.085,.085,.08,GRAPH,0,3.32,0);[.9,1.9,2.9].forEach(y=>halo(g,0,y,0,2))}
{const g=TG(ns);cyl(g,.2,.24,.08,GRAPH,-.18,1.01,-.05);const s=sph(g,.24,.24,.24,ledO,-.18,1.27,-.05);s.castShadow=s.receiveShadow=false;box(g,.2,.02,.36,GRAPH,-.32,.985,.27,.01);led(g,.16,.005,.3,-.32,.998,.27,ledD)}
/* 家具燈條與地面光暈 */
{const g=TG(room);led(g,3.3,.05,.03,3.15,.15,-.26);led(g,.03,.05,4.4,1.5,.15,-2.5);led(g,.03,.05,4.4,4.8,.15,-2.5);pool(g,1.5,-2.3,2.2,5.4);pool(g,3.15,0,4.6,1.7);
 led(g,.03,.05,3.4,-3.64,.09,-.3);pool(g,-3.4,-.3,1.7,4.6);led(g,2.6,.04,.03,-2.05,.24,-3.93);pool(g,-2.05,-3.7,3.6,1.5);

 const ring=add(g,new T.TorusGeometry(2.24,.022,8,80),ledMat,-.15,.066,1.85,false);ring.rotation.x=PI/2;led(g,.02,.035,2.06,TK.x+.47,.71,TK.z);led(g,.93,.035,.02,TK.x,.71,TK.z+1.075);led(g,.05,.03,1.7,TK.x+.36,1.735,TK.z);[-.8,.8].forEach(z=>box(g,.03,.05,.04,GRAPH,TK.x+.39,1.72,TK.z+z,.01));
 pool(g,TK.x-.1,TK.z+.2,2.4,3.6);[-.35,.05].forEach((z,i)=>{const k=add(g,new T.TorusGeometry(.17,.018,8,32),i?ledO:ledMat,TK.x-.1,1.02,TK.z+z+.2,false);k.rotation.y=.2});
 const s=TG(spk);const a=add(s,new T.TorusGeometry(.15,.016,8,32),ledMat,0,.22,.215,false);const b=add(s,new T.TorusGeometry(.085,.013,8,32),ledO,0,.47,.215,false)}
/* 電腦主機 */
const fans=[];
{const g=TG(up,3.45,0,-4.3);box(g,.42,.95,.82,SHELL,0,.52,0,.06);box(g,.02,.8,.66,'#1c2a33',.21,.52,0,.02);[-.0].forEach(()=>{[.32,.72].forEach((y,i)=>{const f=group(g,.226,y,.0);const o=add(f,new T.TorusGeometry(.15,.018,8,32),i?ledO:ledMat,0,0,0,false);o.rotation.y=PI/2;const bl=group(f);for(let k=0;k<3;k++){const q=led(bl,.008,.24,.045,0,0,0,ledD);q.rotation.x=k*PI/3}fans.push(bl)})});led(g,.3,.02,.01,0,.86,.412)}
/* 掃地機器人 */
const vac=TG(room,2,0,4.72);cyl(vac,.3,.32,.13,SHELL,0,.09,0);cyl(vac,.2,.2,.02,GRAPH,0,.165,0);cyl(vac,.07,.07,.04,ledMat,0,.18,0);[-1,1].forEach(s=>sph(vac,.028,.035,.015,GRAPH,s*.08,.11,.315));led(vac,.1,.012,.01,0,.065,.322,ledO);
function stepVac(t){const L=2.5,T0=7.5,u=(t%(T0*2+2))/1,x0=.95;let x,ry;if(u<T0){x=x0+L*u/T0;ry=PI/2}else if(u<T0+1){x=x0+L;ry=PI/2-PI*smooth(0,1,u-T0)}else if(u<T0*2+1){x=x0+L*(1-(u-T0-1)/T0);ry=-PI/2}else{x=x0;ry=-PI/2+PI*smooth(0,1,u-2*T0-1)}vac.position.x=x;vac.rotation.y=ry}

/* ============ Muse ============ */
const muse=group(scene);muse.rotation.order='YXZ';muse.scale.setScalar(1.13);
const core=group(muse),bodyG=group(core);
const bellyCol=(c,v)=>{const d=Math.hypot(v.x/.33,(v.y+.06)/.5);c.copy(ORANGE).lerp(CREAM,v.z>0?1-smooth(.86,1.06,d):0)};
fur(bodyG,blob(1,1,1,bellyCol,(v)=>{const t=(v.y+1)/2,w=lerp(.56,.4,t*t);v.set(v.x*w,v.y*.62,v.z*w*.86)},18),.075);bodyG.position.y=.86;
/* 頭 */
const neck=group(core,0,1.32,0),head=group(neck,0,.46,.02);
fur(head,blob(1,1,1,(c,v)=>{const d=Math.hypot(v.x/.5,(v.y+.34)/.34);c.copy(ORANGE).lerp(CREAM,v.z>.05?1-smooth(.8,1.08,d):0);
  if(Math.abs(v.x)>.46)c.lerp(C('#fbc58c'),smooth(.46,.72,Math.abs(v.x))*.6*(1-smooth(-.1,.2,v.y)))},(v)=>{const k=1+.24*Math.exp(-Math.pow((v.y+.32)/.26,2))*smooth(.35,.95,Math.abs(v.x));v.set(v.x*.66*k,v.y*.54,v.z*.55)},24),.08);
const muz=group(head,0,-.17,.47);fur(muz,blob(.3,.2,.24,c=>c.copy(CREAM),null,10),.035,50);
sph(muz,.098,.07,.07,'#3a2018',0,.13,.225,{roughness:.3});sph(muz,.03,.012,.012,'#b08a78',-.02,.172,.262,{roughness:.3});
tube(muz,[[-.16,-.02,.25],[-.11,-.062,.272],[-.05,-.066,.288],[0,-.035,.293],[.05,-.066,.288],[.11,-.062,.272],[.16,-.02,.25]],.013,'#3a2018');
tube(muz,[[0,.08,.275],[0,.02,.292],[0,-.035,.293]],.01,'#3a2018');
const ears=[-1,1].map(s=>{const e=group(head,s*.4,.4,-.03);e.rotation.set(-.06,s*.18,-s*.3);
  fur(e,blob(1,1,1,(c,v,u)=>{const t=(v.y+.1)/.6,d=Math.hypot(v.x/(.155*(1-.55*t)),(v.y-.2)/.27);c.copy(ORANGE).lerp(EARIN,v.z>0?1-smooth(.75,1.05,d):0);if(v.z<=0)c.lerp(DEEP,smooth(.2,.5,v.y))},(v)=>{const t=(v.y+1)/2;v.set(v.x*.27*(1-.62*t),v.y*.36+.2,v.z*.1-(v.z>0?.05*(1-v.x*v.x)*(1-v.y*v.y):0))},12),.045,46);return e});
/* 眼睛 */
const EYE='#2b1a13';
const eyes=[-1,1].map(s=>{const o=group(head,s*.25,.08,.53);sph(o,.07,.085,.045,EYE,0,0,0,{roughness:.15});sph(o,.022,.026,.012,'#ffffff',.02,.032,.04,{emissive:'#ffffff',emissiveIntensity:.6});
  const c=group(head,s*.25,.07,.585);tube(c,[[-.085,.012,-.03],[-.045,-.03,0],[0,-.042,.008],[.045,-.03,0],[.085,.012,-.03]],.016,EYE);return{o,c}});
const blush=[-1,1].map(s=>{const m=new T.Mesh(new T.CircleGeometry(.095,24),new T.MeshBasicMaterial({color:'#ff8f6a',transparent:true,opacity:.0,depthWrite:false}));m.position.set(s*.47,-.1,.47);m.rotation.y=s*.75;head.add(m);return m});
/* 墨鏡 */
const lensTex=tex(128,128,g=>{const l=g.createLinearGradient(0,0,0,128);l.addColorStop(0,'#17120f');l.addColorStop(1,'#4a362b');g.fillStyle=l;g.fillRect(0,0,128,128);g.fillStyle='rgba(255,255,255,.2)';g.beginPath();g.moveTo(22,0);g.lineTo(54,0);g.lineTo(20,128);g.lineTo(-12,128);g.fill();g.fillStyle='rgba(255,255,255,.1)';g.beginPath();g.moveTo(66,0);g.lineTo(76,0);g.lineTo(42,128);g.lineTo(32,128);g.fill()});
function makeGlasses(p){const g=group(p),F=M('#141211',{roughness:.22}),L=new T.MeshStandardMaterial({map:lensTex,roughness:.12});
  const sh=(w,h,r)=>{const s=new T.Shape();s.moveTo(-w,h);s.lineTo(w,h);s.quadraticCurveTo(w+.02,-h*.2,w-r,-h);s.quadraticCurveTo(0,-h-.03,-w+r,-h);s.quadraticCurveTo(-w-.02,-h*.2,-w,h);return s};
  [-1,1].forEach(s=>{const e=group(g,s*.265,0,0);e.rotation.y=s*.2;add(e,new T.ExtrudeGeometry(sh(.215,.135,.08),{depth:.04,bevelEnabled:true,bevelSize:.015,bevelThickness:.012,bevelSegments:3}),F,0,0,-.02);
    const lg=new T.ExtrudeGeometry(sh(.175,.1,.06),{depth:.01,bevelEnabled:false}),uv=lg.attributes.uv,q=lg.attributes.position;for(let i=0;i<uv.count;i++)uv.setXY(i,(q.getX(i)+.2)/.4,(q.getY(i)+.13)/.26);add(e,lg,L,0,0,.036,false);
    const t=box(g,.03,.04,.46,F,s*.5,.08,-.27,.012);t.rotation.y=s*-.2});
  box(g,.14,.05,.05,F,0,.07,.02,.02);return g}
const glasses=makeGlasses(head);const G0=V(0,.09,.6);
const nsGlasses=makeGlasses(ns);nsGlasses.position.set(.2,1.08,.22);nsGlasses.rotation.y=.25;
/* 四肢：從關節伸向目標點 */
const O=c=>c.copy(ORANGE);
function limb(p,r,L){const g=group(p);fur(g,blob(1,1,1,O,v=>v.set(v.x*r*(1-.12*v.y*-1),v.y*(L/2+.09)-L/2,v.z*r),10),.06);g.userData.L=L;return g}
const DOWN=V(0,-1,0),tmp=V();
function aim(g,a,b){tmp.subVectors(b,a);const d=Math.max(.05,tmp.length());g.position.copy(a);g.quaternion.setFromUnitVectors(DOWN,tmp.divideScalar(d));g.scale.set(1,clamp(d/g.userData.L,.45,1.6),1)}
const arms=[-1,1].map(s=>({g:limb(core,.155,.5),sh:V(s*.37,1.13,.03),paw:fur(core,blob(.17,.165,.175,O,null,10),.06)}));
const legs=[-1,1].map(s=>{const f=group(muse);fur(f,blob(1,1,1,O,v=>v.set(v.x*.185,v.y*.14+.0,v.z*.27+.07),10),.05);
  const pad='#8c4d38';sph(f,.085,.02,.075,pad,0,-.155,.03);[-1,0,1].forEach(k=>sph(f,.034,.018,.038,pad,k*.085,-.145,.175-Math.abs(k)*.03));
  return{g:limb(muse,.2,.36),hip:V(s*.23,.5,0),f}});
/* 尾巴 */
const tail=group(core,0,.5,-.36);
fur(tail,blob(1,1,1,(c,v,u)=>c.copy(ORANGE).lerp(CREAM,smooth(.42,.56,u.y)),v=>{const t=(v.y+1)/2,k=.17+.3*Math.sin(Math.pow(t,.8)*PI*.92);
  const cy=1.25*t*t+.05*t,cz=-(1.05*t-.42*t*t),dy=2.5*t+.05,dz=-(1.05-.84*t),l=Math.hypot(dy,dz);const bx=v.z*k*.82;v.set(v.x*k*.82,cy+bx*(-dz/l)*-1,cz+bx*(dy/l))},16),.11,32);

/* ---------- 道具 ---------- */
const props={};
{const g=props.book=group(core,0,.95,.62),K=group(g);only.warm.push(K);g.rotation.x=.2;K.rotation.y=PI;const cov='#d9693b';
 g.halves=[-1,1].map(s=>{const h=group(K);h.rotation.z=s*.2;box(h,.44,.6,.03,cov,s*.22,0,0,.012);h.rotation.set(0,-s*.3,0);box(h,.41,.55,.045,'#fff8e8',s*.21,0,.035,.012);if(s<0){box(h,.26,.13,.008,'#fff3dc',s*.22,.11,-.019,.003);box(h,.17,.016,.006,'#a8482c',s*.22,.125,-.025,.002);box(h,.11,.016,.006,'#a8482c',s*.22,.09,-.025,.002)}for(let i=0;i<6;i++)box(h,.28,.012,.004,'#c9b592',s*.21,.19-i*.075,.06,.002);return h});
 box(K,.06,.6,.04,'#a8482c',0,0,-.01,.015);g.page=group(K,0,0,.065);add(g.page,new T.PlaneGeometry(.4,.54),M('#fffdf4',{side:T.DoubleSide}),.2,0,0)}
{const g=TG(props.book);g.rotation.y=PI;box(g,.86,.6,.045,GRAPH,0,0,0,.02);cyl(g,.075,.075,.006,'#e8812f',0,0,-.025).rotation.x=PI/2;sph(g,.022,.022,.008,'#8d9aa3',.34,.22,-.025);const m=add(g,new T.PlaneGeometry(.78,.52),new T.MeshBasicMaterial({toneMapped:false,map:tex(312,208,(c,w,h)=>{c.fillStyle='#e6f6f5';c.fillRect(0,0,w,h);c.fillStyle='#e8812f';c.beginPath();c.moveTo(26,86);c.lineTo(32,30);c.lineTo(58,50);c.lineTo(86,50);c.lineTo(112,30);c.lineTo(118,86);c.lineTo(72,112);c.fill();c.fillStyle='#2c3a44';c.fillRect(42,64,26,13);c.fillRect(76,64,26,13);c.fillStyle='#5d8d99';for(let i=0;i<5;i++)c.fillRect(140,32+i*18,150-(i*37%50),7);for(let i=0;i<3;i++)c.fillRect(26,136+i*18,262-i*40,7)})}),0,0,.026,false);m.receiveShadow=false}
{const g=props.cup=group(core,0,.9,.6);lathe(g,[[0,0],[.1,0],[.15,.2],[.135,.2],[.09,.02],[0,.02]],'#fff3dc',0,-.1,0,{roughness:.4});cyl(g,.128,.12,.01,'#a85a1e',0,.06,0,{roughness:.25});cyl(g,.141,.134,.03,'#d9773f',0,.03,0,{roughness:.4})}
{const g=props.food=group(core);cyl(g,.125,.125,.27,'#d9693b',0,0,0,{roughness:.45});cyl(g,.128,.128,.13,'#fff3dc',0,-.01,0,{roughness:.6});cyl(g,.133,.133,.05,'#e9b44c',0,.15,0,{roughness:.4});
 const f=add(g,finG,M('#f07f35',{roughness:.4,side:T.DoubleSide}),-.02,-.01,.128);f.scale.setScalar(.45);sph(g,.045,.03,.012,'#f07f35',.02,-.01,.128);g.tip=group(g,0,.2,0)}
{const g=props.bag=group(core);box(g,.25,.34,.17,'#e8553a',0,0,0,.05);box(g,.26,.05,.12,'#c43f28',0,.17,0,.015);const l=add(g,new T.PlaneGeometry(.2,.16),new T.MeshBasicMaterial({map:tex(160,128,q=>{q.fillStyle='#fff8ea';q.fillRect(0,0,160,128);q.fillStyle='#2b2420';q.beginPath();q.moveTo(48,30);q.lineTo(64,48);q.lineTo(96,48);q.lineTo(112,30);q.lineTo(108,86);q.quadraticCurveTo(80,108,52,86);q.fill()})}),0,-.02,.087,false);l.receiveShadow=false;g.tip=group(g,0,.22,0)}
const propK={book:0,cup:0,food:0,bag:0};

/* ---------- 粒子 ---------- */
const PT={
  steam:tex(64,64,g=>{const r=g.createRadialGradient(32,32,0,32,32,30);r.addColorStop(0,'rgba(255,255,255,.75)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,64,64)}),
  heart:tex(64,64,g=>{g.fillStyle='#ee5f4b';g.beginPath();g.moveTo(32,56);g.bezierCurveTo(-8,28,12,2,32,20);g.bezierCurveTo(52,2,72,28,32,56);g.fill()}),
  food:tex(32,32,g=>{g.fillStyle='#b5562a';g.beginPath();g.ellipse(16,16,13,9,.5,0,7);g.fill();g.fillStyle='#e59a4c';g.beginPath();g.ellipse(13,13,6,4,.5,0,7);g.fill()}),
  bubble:tex(64,64,g=>{g.fillStyle='rgba(255,255,255,.35)';g.strokeStyle='#ffffff';g.lineWidth=6;g.beginPath();g.arc(32,32,25,0,7);g.fill();g.stroke();g.fillStyle='#fff';g.beginPath();g.arc(23,23,6,0,7);g.fill()}),
  star:tex(64,64,g=>{g.fillStyle='#ffd66b';g.beginPath();g.moveTo(32,3);g.quadraticCurveTo(35,29,61,32);g.quadraticCurveTo(35,35,32,61);g.quadraticCurveTo(29,35,3,32);g.quadraticCurveTo(29,29,32,3);g.fill()}),
};
const note=(c,two)=>tex(64,64,g=>{g.fillStyle=g.strokeStyle=c;g.lineWidth=5;g.lineCap='round';g.beginPath();if(two){g.ellipse(17,50,9,7,-.3,0,7);g.ellipse(47,45,9,7,-.3,0,7);g.fill();g.beginPath();g.moveTo(24,49);g.lineTo(24,15);g.lineTo(54,10);g.lineTo(54,44);g.stroke()}else{g.ellipse(24,49,10,8,-.3,0,7);g.fill();g.beginPath();g.moveTo(32,48);g.lineTo(32,9);g.quadraticCurveTo(36,22,48,26);g.stroke()}});
PT.n1=note('#e8812f');PT.n2=note('#2f7d72',1);PT.n3=note('#e0a02c');
PT.ask=tex(64,64,g=>{g.font='bold 58px sans-serif';g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';g.strokeStyle='#fffaf0';g.lineWidth=12;g.strokeText('?',32,34);g.fillStyle='#e8812f';g.fillText('?',32,34)});
PT.zzz=tex(64,64,g=>{g.strokeStyle='#fffaf0';g.lineWidth=15;g.lineJoin=g.lineCap='round';const p=()=>{g.beginPath();g.moveTo(16,14);g.lineTo(48,14);g.lineTo(16,50);g.lineTo(48,50);g.stroke()};p();g.strokeStyle='#2f7d72';g.lineWidth=7;p()});
const parts=[];for(let i=0;i<80;i++){const s=new T.Sprite(new T.SpriteMaterial({transparent:true,depthWrite:false}));s.visible=false;scene.add(s);parts.push({s,life:0})}
function emit(t,pos,o={}){const p=parts.find(p=>p.life<=0);if(!p)return;Object.assign(p,{life:1,dur:2,size:.3,vx:0,vy:.6,vz:0,g:0,sway:0,op:1,grow:.3,seed:rnd(9),floor:-9},o);p.x=pos.x;p.y=pos.y;p.z=pos.z;p.s.material.map=PT[t];p.s.material.needsUpdate=true;p.s.material.rotation=o.rot||0;p.s.visible=true}
function stepParts(dt){for(const p of parts){if(p.life<=0)continue;p.life-=dt/p.dur;p.vy-=p.g*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;if(p.life<=0||p.y<p.floor){p.life=0;p.s.visible=false;continue}
  const a=1-p.life,w=Math.sin(a*7+p.seed)*p.sway;p.s.position.set(p.x+w,p.y,p.z-w);p.s.scale.setScalar(p.size*(1+p.grow*a)*Math.min(1,a*9+.1));p.s.material.opacity=p.op*Math.min(1,p.life*2.6)}}
const wp=(o,x=0,y=0,z=0)=>o.localToWorld(V(x,y,z));

/* ============ 動作與路線 ============ */
const ACT={
  read:{label:'看書',verb:'正在看書',line:['這一頁很好看，再一頁就好','狐狸散步的故事，剛讀到森林那章']},
  tea:{label:'喝茶',verb:'正在喝茶',line:['茶剛好不燙，來一口','配一塊餅乾，剛剛好']},
  vinyl:{label:'聽黑膠',verb:'正在聽黑膠唱片',line:['今天來聽林憶蓮','憶蓮的歌，最適合搖尾巴']},
  fish:{label:'餵魚',verb:'正在餵魚',line:['開飯囉，大家慢慢吃','最小隻的那條，每次都搶第一']},
  feedcat:{label:'餵貓',verb:'正在餵貓',line:['小黑，開飯囉','慢慢吃，沒有人跟你搶']},
  playcat:{label:'逗貓',verb:'正在跟小黑貓玩',line:['看得到抓不到喔','好快的貓拳！']},
  window:{label:'看窗外',verb:'正在看窗外',line:['看，那片雲像不像魚？','風聞起來好舒服']},
  work:{label:'做事',verb:'正在幫你做事',line:['交給我，你先去忙別的','開工！我來處理']},
  stars:{label:'看星星',verb:'正在樓上看星星',line:['閣樓的窗戶最適合看天空','今天想數到第幾顆呢']},
  sleep:{label:'睡覺',verb:'睡著了',line:['呼……呼……','晚安，明天見']},
};
const NODE={hub:[.25,-.65],vinyl:[-2.35,-2.45,'hub'],read:[-2.2,1.0,'hub'],tea:[-.45,.1,'hub'],low:[-1.6,1.9,'read'],stairB:[-2.75,4.05,'low'],top:[-2.75,4.05,'stairB'],mid:[.2,3.0,'top'],feedcat:[-1.12,1.8,'read'],playcat:[-1.4,1.05,'read'],work:[1.9,-1.05,'mid'],stars:[-.2,1.45,'mid'],window:[-3,-.35,'hub'],sleep:[1.05,-2.2,'hub'],via:[1.55,.75,'hub'],fish:[1.75,2.5,'via'],call:[.95,3.85,'via']};
const SEAT={read:{p:V(-3.33,.72,2.27),r:1.0},tea:{p:V(-.75,.2,1.0),r:.62},work:{p:V(1.9,.72,-2.25),r:PI},stars:{p:V(-1.3,.5,2.0),r:-1.25},window:{p:V(-4.02,.68,-.35),r:-PI/2},sleep:{p:V(3.15,1.47,-1.74),r:0,lie:1},vinyl:{r:.62},fish:{r:.85},feedcat:{r:.28},playcat:{r:.3},call:{r:PI/4}};
const LV={top:1,mid:1,work:1,stars:1}; // 哪些點在二樓
const STAIR={x:-4.05,z:4.05,r:.68};
const nodeV=n=>V(NODE[n][0],0,NODE[n][1]);
const chain=n=>{const a=[n];while(NODE[a[a.length-1]][2])a.push(NODE[a[a.length-1]][2]);return a};
function route(a,b){const A=chain(a),B=chain(b);const c=A.find(n=>B.includes(n));return[...A.slice(0,A.indexOf(c)+1),...B.slice(0,B.indexOf(c)).reverse()]}
const S={lv:0,act:'read',at:'read',seated:true,queue:[],seg:null,t:0,now:0,edge:['read','read'],rot:1,rx:0,call:0,returnTo:null,stir:0,pet:0,step:0,lampOn:false,night:false,sound:true,status:'idle',cheer:0,wave:0,next:0,want:null,hold:0};
muse.position.copy(SEAT.read.p);muse.rotation.y=1;

function plan(dest){
  S.queue=[];
  if(S.seg&&S.seg.t==='climb'){ // 爬樓梯中：先走完這一段
    S.queue=route(S.seg.node,dest).slice(1).map(n=>({t:'walk',node:n}));if(SEAT[dest].p)S.queue.push({t:'hop',node:dest,up:true});S.dest=dest;return}
  let from;
  if(S.seg&&S.seg.t==='hop'){ // 跳躍中：先落地
    from=S.seg.node;if(S.seg.up){S.queue.push({t:'hop',node:from,up:false})}
  }else if(S.seated){from=S.at;if(dest===S.at){S.seg=null;return}S.queue.push({t:'hop',node:from,up:false})}
  else{const[a,b]=S.edge,len=r=>{let L=0,p=muse.position;r.forEach(n=>{const q=nodeV(n);L+=Math.hypot(q.x-p.x,q.z-p.z);p=q});return L};
    const ra=route(a,dest),rb=route(b,dest);S.queue.push(...(len(ra)<len(rb)?ra:rb).map(n=>({t:'walk',node:n})));from=null;S.seg=null}
  if(from)S.queue.push(...route(from,dest).slice(1).map(n=>({t:'walk',node:n})));
  if(SEAT[dest].p)S.queue.push({t:'hop',node:dest,up:true});
  S.dest=dest;S.seated=S.seated&&!S.queue.length;
  if(!S.seg)nextSeg();
}
function nextSeg(){
  const s=S.seg=S.queue.shift()||null;
  if(!s){S.at=S.dest;S.seated=!!SEAT[S.at].p;S.t=0;arrive();return}
  if(s.t==='walk'&&!!LV[s.node]!==!!S.lv){s.t='climb';s.up=!!LV[s.node];s.k=0;S.edge=[s.node,s.node];return}
  if(s.t==='hop'){s.a=muse.position.clone();s.b=s.up?SEAT[s.node].p.clone():nodeV(s.node);s.k=0;s.r0=S.rot;s.r1=s.up?SEAT[s.node].r:S.rot;s.x0=S.rx;s.x1=s.up&&SEAT[s.node].lie?-PI/2:0;S.seated=false;S.edge=[s.node,s.node];sfx('hop')}
  else{S.edge=[S.edge[1],s.node]}
}
/* 代理狀態：idle 沒工作／working 工作中／waiting 等你批准／done 剛完成
   之後接上真實狀態時，只要呼叫 MuseRoom.setStatus('working') 即可 */
const STATUS=['idle','working','waiting','done'];
function setAgent(s){
  if(!STATUS.includes(s)||s===S.status)return;const was=S.status;S.status=s;S.cheer=0;S.stir=0;S.returnTo=null;erCancel();stateBtns();
  if(s==='idle'){const w=S.want;S.want=null;S.hold=w?180:0;return goAct(w||(ACT[S.act]&&S.act!=='work'&&S.at===S.act&&!S.seg?S.act:autoPick()))}
  if(s==='done'){if(S.at==='work'&&!S.seg)cheer();else plan('call');return}
  if(S.at==='work'&&!S.seg)arrive();else goAct('work');
}
function cheer(){S.cheer=S.now+4.5;setStatus('做完了！');say(pick(['做完了！快來看看','搞定，收工！']),4);sfx('tada');for(let i=0;i<12;i++)setTimeout(()=>emit(i%3?'star':'heart',wp(head,rnd(-.9,.9),rnd(-.1,.8),.2),{size:rnd(.24,.4),vx:rnd(-.4,.4),vy:rnd(.5,1.2),sway:.1}),i*110)}
/* 沒工作時的自動作息，依電腦時間挑選 */
function autoPick(){const h=new Date().getHours();if((h>=23||h<6)&&S.act!=='sleep')return'sleep';
  const pool=h<6||h>=23?['sleep','sleep','read']:h<11?['fish','feedcat','window','tea','read','vinyl','playcat']:h<18?['read','tea','vinyl','fish','playcat','window','stars',...(h===13?['sleep']:[])]:['read','tea','vinyl','window','stars','feedcat','playcat'];
  if(SKY.now.rain>.2&&h>=6&&h<23)pool.push('window','tea');
  return pick(pool.filter(x=>x!==S.act||x==='sleep'))}
let period=null;
function stepLife(){
  if(S.status==='done'&&S.cheer&&S.now>S.cheer)setAgent('idle');
  if(S.status==='idle'&&!S.seg&&S.at!=='call'&&!ER&&!QUIZ.on&&S.now>S.next&&!SONG.on){S.hold=0;const n=autoPick();if(n===S.at)S.next=S.now+120;else goAct(n)}
  if(HOL.day!==today())holRefresh();
  const n=sunNow().n>.5;if(period===null)period=n;else if(period!==n){period=n;SKY.manual=false;if(S.night!==n)setNight(n)}
}
/* 使用者按底部按鈕：工作中先記下來，做完再去 */
function go(act){
  setView(S.lv);
  if(S.status!=='idle'){S.want=act;say('好，做完就去'+ACT[act].label);return}
  S.hold=act==='vinyl'?900:180;goAct(act);
}
function goAct(act){
  erCancel();if(QUIZ.on&&act!=='vinyl')quizStop();
  S.returnTo=null;S.act=act;S.call=0;S.stir=0;
  mark();S.next=S.now+(S.hold||rnd(55,95));if(S.at===act&&!S.seg){S.t=0;setStatus(ACT[act].verb);say(pick(ACT[act].line));return}
  setStatus(act==='work'?'收到工作，上樓去工作':act==='stars'?'上閣樓看星星':act==='sleep'?'走向床鋪，準備睡覺':'走過去準備'+ACT[act].label);hideBubble();plan(act);
}
const WLINE={drizzle:'飄著毛毛雨，空氣好清新',rain:'下雨了，聽雨聲最放鬆',heavy:'雨好大，今天待在家最好',storm:'打雷了……我才沒有怕',snow:'下雪了！外面變白色的',fog:'外面霧濛濛的，好像在雲裡',gray:'天空灰灰的，適合發呆'};
function lineFor(at){const hd=HOLS.find(x=>x.id===HOL.cur);if(hd&&Math.random()<.28)return hd.line;if(at==='window'&&WLINE[SKY.kind]&&Math.random()<.8)return WLINE[SKY.kind];if(at==='window'&&SKY.gold>.45&&!SKY.manual)return SKY.x<SKY.L/2?'太陽剛出來，早安':'夕陽好漂亮，快來看';return pick(ACT[at].line)}
function arrive(){
  if(ER)return erArrive();
  if(S.status==='done')return cheer();
  if(S.at==='work'&&S.status==='waiting'){setStatus('等你批准');say('這件事要你點頭，我才能繼續',6);sfx('bell');return}
  S.next=S.now+(S.hold||rnd(55,95));if(S.at==='vinyl')sfx('needle');
  if(S.at==='call'){S.call=S.now;setStatus('來到你面前了');say(pick(['嗨！我是 Muse，找我嗎？','來了來了，今天過得好嗎？','你叫我，我就來囉！']));sfx('yip');for(let i=0;i<7;i++)setTimeout(()=>emit('heart',wp(head,rnd(-.7,.7),rnd(.2,.6),.2),{size:rnd(.22,.36),vy:rnd(.6,1),sway:.15}),i*130);return}
  setStatus(ACT[S.at].verb);say(lineFor(S.at));
}
function callMuse(){
  sfx('bell');setView(S.lv);
  if(ER)return say('來了來了，再等我一下');if(QUIZ.on)return say('我在聽你猜歌呀');
  if(S.status!=='idle'||S.act==='work'){S.wave=S.now+3.2;say(S.status==='waiting'?'你來得正好，等你點頭呢':'我在忙，做完馬上找你');return}
  if(S.at==='sleep'&&S.seated&&S.now>S.stir){S.stir=S.now+7;say('嗯……再五分鐘……（再叫一次就會起床）',5);setStatus('翻了個身，還想睡');return}
  if(S.at==='call'&&!S.seg){arrive();return}
  S.returnTo=S.act;S.stir=0;setStatus('聽到了，正在過來');hideBubble();plan('call');
}
const pick=a=>a[Math.random()*a.length|0];

/* ---------- 姿勢 ---------- */
const P={cy:0,pitch:0,roll:0,hp:0,hy:0,hr:0,ty:0,tr:0,ts:1,fr:0,bob:0,gy:0,glass:1,wink:0,canR:0,hL:V(.58,.66,.12),hR:V(-.58,.66,.12),fL:V(.24,.14,.03),fR:V(-.24,.14,.03)};
function target(dt){
  const t=S.now,q={cy:0,pitch:0,roll:0,hp:0,hy:0,hr:0,ty:Math.sin(t*2)*.22,tr:0,ts:1,fr:0,bob:Math.sin(t*2.1)*.008,gy:0,glass:1,wink:0,canR:0,hL:[.56,.66,.14],hR:[-.56,.66,.14],fL:[.24,.14,.03],fR:[-.24,.14,.03],k:9,prop:null};
  const seg=S.seg;
  if(seg){
    if(seg.t!=='hop'){const w=S.step,s=Math.sin(w),c=Math.cos(w);q.k=22;
      q.fL=[.22,.14+Math.max(0,c)*.17,s*.32];q.fR=[-.22,.14+Math.max(0,-c)*.17,-s*.32];q.hL=[.5,.72+Math.abs(s)*.05,-s*.32+.1];q.hR=[-.5,.72+Math.abs(s)*.05,s*.32+.1];
      q.bob=Math.abs(c)*.07;q.roll=s*.055;q.hr=-s*.05;q.ty=s*.4;q.pitch=.05}
    else{q.k=12;q.hL=[.66,1.35,.2];q.hR=[-.66,1.35,.2];q.fL=[.26,.26,.16];q.fR=[-.26,.26,.16];q.tr=.2;if(SEAT[seg.node].lie)q.ts=.35;if(seg.node==='read')q.ts=.4}
    erPose(q);return q;
  }
  const sit=()=>{q.cy=-.22;q.fL=[.3,.17,.66];q.fR=[-.3,.17,.66];q.fr=-1.05};
  const a=S.at,T=S.t;
  if(a==='read'){sit();q.ts=.4;q.prop='book';q.hp=.1+Math.sin(t*.7)*.03;q.hy=Math.sin(t*1.15)*.13;q.hL=[.4,.78,.62];q.hR=[-.4,.78,.62];q.gy=.3;
    q.fL[1]+=Math.max(0,Math.sin(t*2.2))*.07;q.hr=Math.sin(t*.45)*.06;
    const c=T%5;if(c>4.1){const k=(c-4.1)/.9;q.hR=[lerp(-.1,-.5,k),1.0+Math.sin(k*PI)*.1,.68];if(k<.1)once('page',()=>sfx('page'))}}
  else if(a==='tea'){sit();q.prop='cup';const c=T%7,up=smooth(1.6,2.5,c)*(1-smooth(4.4,5.3,c));q.cupUp=up;const y=lerp(.82,1.36,up),z=lerp(.6,.72,up);q.hL=[.17,y,z-.03];q.hR=[-.17,y,z-.03];q.hp=lerp(.1,-.13,up);
    if(c>2.6&&c<4.3){q.hp-=.05*Math.sin(t*5)*.4;once('sip',()=>sfx('sip'))}if(c>5.2){q.hr=Math.sin(t*3)*.07;q.wag=1;q.hy=.25}q.ty=.55+Math.sin(t*(q.wag?6:2))*.35;q.tr=-.55}
  else if(a==='vinyl'){const b=t*BPS*PI,s=Math.sin(b)*calm,d=Math.abs(Math.sin(b))*calm;q.k=16;q.bob=d*.1;q.roll=s*.11;q.hr=-s*.16;q.hy=Math.sin(b/4)*.35;q.ty=Math.sin(b)*.7;q.tr=-.6;const ph=Math.floor(t*BPS/8)%3;
    if(ph===0){q.hL=[.62,1.0+s*.28,.3];q.hR=[-.62,1.0-s*.28,.3]}else if(ph===1){q.hL=[.88+s*.1,1.5,.32];q.hR=[-.88+s*.1,1.5,.32]}else{q.hL=[.3+s*.2,1.05,.5];q.hR=[-.3+s*.2,1.05,.5]}
    q.fL=[.25,.14+Math.max(0,s)*.12,.04];q.fR=[-.25,.14+Math.max(0,-s)*.12,.04]}
  else if(a==='fish'){const c=T%8,p=smooth(.5,1.2,c)*(1-smooth(4.2,4.9,c)),sh=Math.sin(t*15)*p;q.pour=p;q.k=14;q.prop='food';
    q.hR=[-.3,lerp(.95,1.5,p)+sh*.045,lerp(.6,.8,p)];q.hL=[.42,lerp(.72,.98,p),lerp(.35,.52,p)];q.canR=lerp(.1,2.15,p);
    if(p<.3){q.hp=.2;q.pitch=.13;q.hy=Math.sin(t*.9)*.28;q.hL=[.3,.98,.6];q.hR=[-.4,.86,.5]}else{q.hp=.14;q.hy=-.08}
    q.hr=.07*Math.sin(t*1.4);q.ty=Math.sin(t*(p>.3?3:6))*.45;if(p>.9)every('shk',.21,()=>sfx('shake'))}
  else if(a==='feedcat'){const c=T%9,p=smooth(.4,1.1,c)*(1-smooth(4,4.8,c));q.pour=p;q.k=12;q.prop='bag';q.pitch=.14+p*.14;q.hp=.2;q.hR=[-.2,lerp(.9,1.0,p),lerp(.55,.8,p)];q.hL=[.22,lerp(.8,.92,p),lerp(.5,.66,p)];q.canR=lerp(.05,1.9,p);q.ty=Math.sin(t*3)*.4;if(p>.9)every('kib',.24,()=>sfx('shake'))}
  else if(a==='playcat'){q.k=14;q.prop=null;const s=Math.sin(t*2.6);q.hR=[-.62+s*.2,1.25+Math.sin(t*5.2)*.14,.55];q.hL=[.5,.78,.22];q.hp=.18;q.hy=s*.14;q.pitch=.08;q.ty=Math.sin(t*4)*.5;q.bob=Math.abs(Math.sin(t*2.6))*.03}
  else if(a==='window'){q.cy=-.2;q.fL=[.26,.15,-.18];q.fR=[-.26,.15,-.18];q.fr=1.1;q.hL=[.36,.98,.55];q.hR=[-.36,.98,.55];q.pitch=.05;const c=T%11;q.hy=c<4?.35*Math.sin(t*.8):c<7.5?-1.15:.3*Math.sin(t*.7);q.hp=c<4||c>7.5?-.12:.02;q.hr=Math.sin(t*.9)*.09;q.ty=Math.sin(t*4)*.6;q.tr=.1}
  else if(a==='work'){sit();q.fL=[.24,-.04,.5];q.fR=[-.24,-.04,.5];q.fr=-.35;q.tr=-.5;q.ty=Math.sin(t*2.4)*.35;q.fL[1]+=Math.max(0,Math.sin(t*3))*.05;
    if(S.status==='waiting'){q.hL=[.3,.84,.6];q.hR=[-.92,1.62+Math.sin(t*5)*.06,.3];q.hy=clamp(angDelta(S.rot,cam.az),-.95,.95);q.hr=.14+Math.sin(t*1.8)*.06;q.hp=-.06}
    else{const c=T%13,th=c>9.4&&c<12;q.hp=.06;q.hy=Math.sin(t*.6)*.09;q.k=20;const y1=.85+Math.max(0,Math.sin(t*17))*.07,y2=.85+Math.max(0,Math.sin(t*17+2.4))*.07;
      q.hL=[.2+Math.sin(t*3.1)*.05,y1,.62];q.hR=[-.2+Math.sin(t*2.7)*.05,y2,.62];
      if(th){q.k=9;q.hR=[-.2,1.24,.62];q.hL=[.26,.84,.55];q.hr=.16;q.hp=-.08;q.hy=.3}else{q.bob+=Math.abs(Math.sin(t*8.5))*.008;every('key',.13,()=>{if(Math.random()<.75)sfx('key')})}}}
  else if(a==='stars'){q.cy=-.26;q.fL=[.3,.14,.6];q.fR=[-.3,.14,.6];q.fr=-1;q.hp=-.34+Math.sin(t*.5)*.05;q.hy=Math.sin(t*.35)*.35;q.hL=[.28,.75,.45];q.hR=[-.28,.75,.45];q.gy=.6;q.ty=Math.sin(t*1.6)*.4;q.tr=-.55}
  else if(a==='sleep'){const awake=S.now<S.stir;q.cy=0;q.glass=0;q.ts=.3;q.hp=.1;q.hy=awake?.45:.12*Math.sin(t*.25);q.hr=awake?.2:.1;q.hL=[.34,1.24,.62];q.hR=[-.34,1.24,.62];q.fL=[.2,.2,.02];q.fR=[-.2,.2,.02];q.ty=0;if(awake){q.hR=[-.55,1.5,.45]}}
  else if(a==='call'&&!ER){const c=S.now-S.call;q.bob=c<1.2?Math.abs(Math.sin(c*8))*.22:0;q.hR=[-.95+Math.sin(t*11)*.1,1.5+Math.cos(t*11)*.05,.38];q.tr=-.55;q.hL=[.5,.8,.2];q.hr=Math.sin(t*3)*.1;q.ty=Math.sin(t*9)*.7;q.gy=c>1.7&&c<4.2?1:0;q.wink=c>2.6&&c<3.4?1:0;q.hp=q.gy*.13;if(q.gy)q.hL=[.42,1.42,.62]}
  if(S.cheer>S.now){q.prop=null;q.k=14;q.hL=[.9,1.52+Math.sin(t*12)*.08,.3];q.hR=[-.9,1.52-Math.sin(t*12)*.08,.3];q.bob=Math.abs(Math.sin(t*8))*.2*calm;q.hy=clamp(angDelta(S.rot,cam.az),-.95,.95);q.hp=-.08;q.hr=Math.sin(t*8)*.08;q.ty=Math.sin(t*12)*.6;q.gy=0;q.wink=0}
  else if(S.wave>S.now&&a==='work'){q.k=12;q.hR=[-.95+Math.sin(t*11)*.1,1.5,.36];q.hy=clamp(angDelta(S.rot,cam.az),-.95,.95);q.gy=.9;q.hr=Math.sin(t*3)*.08}
  erPose(q);quizPose(q);petPose(q);
  return q;
}
const flags={};function once(k,f){if(!flags[k]||S.now-flags[k]>1.6){flags[k]=S.now;f()}}

let last={};
function stepMuse(dt){
  S.t+=dt;const seg=S.seg;
  if(seg){
    if(seg.t==='climb'){seg.k=Math.min(1,seg.k+dt/2.4);const w=seg.up?seg.k:1-seg.k,an=w*2*PI,half=w>=.5;
      if(half!==!!S.lv){S.lv=half?1:0;setView(S.lv)}
      muse.position.set(STAIR.x+Math.cos(an)*STAIR.r,half?lerp(-1.5,0,(w-.5)*2):lerp(0,2.6,w*2),STAIR.z+Math.sin(an)*STAIR.r);
      S.rot+=angDelta(S.rot,(seg.up?0:PI)-an)*(1-Math.exp(-12*dt));const o=S.step;S.step+=dt*9;if(Math.floor(o/PI)!==Math.floor(S.step/PI))sfx('step');if(seg.k>=1){muse.position.copy(nodeV(seg.node));nextSeg()}}
    else if(seg.t==='walk'){const d=nodeV(seg.node).sub(muse.position);d.y=0;const L=d.length();muse.position.y=damp(muse.position.y,0,12,dt);
      if(L<.09)nextSeg();else{const a=Math.atan2(d.x,d.z),da=angDelta(S.rot,a);S.rot+=da*(1-Math.exp(-9*dt));const sp=2.5*run_*clamp(1.15-Math.abs(da)/1.6,.12,1);muse.position.addScaledVector(d.normalize(),Math.min(L,sp*dt));
        const o=S.step;S.step+=dt*sp*4.1;if(Math.floor(o/PI)!==Math.floor(S.step/PI))sfx('step')}}
    else{ // 先轉身再跳
      seg.k+=dt;const face=seg.up?.28:0,k=clamp((seg.k-face)/.62,0,1),e=k*k*(3-2*k);S.rot=seg.r0+angDelta(seg.r0,seg.r1)*smooth(0,.55,seg.k);
      S.rx=lerp(seg.x0,seg.x1,e);muse.position.lerpVectors(seg.a,seg.b,e);muse.position.y+=Math.sin(e*PI)*(seg.x0||seg.x1?.75:.62);if(k>=1){S.rx=seg.x1;S.rot=seg.r1;S.edge=[seg.node,seg.node];nextSeg()}}
  }else{const s=SEAT[S.at],r=S.at==='call'?cam.az:s.r;S.rot+=angDelta(S.rot,r)*(1-Math.exp(-7*dt));
    if(S.at==='call'&&S.status==='idle'&&!ER&&S.now-S.call>5.6){const r=S.returnTo||S.act;S.returnTo=null;hideBubble();S.act=r;setStatus('回去繼續'+ACT[r].label);plan(r)}}
  muse.rotation.set(S.rx,S.rot,0);
  const q=last=target(dt),k=q.k;
  for(const n of['cy','pitch','roll','hp','hy','hr','ty','tr','ts','fr','bob','gy','glass','canR'])P[n]=damp(P[n],q[n],k,dt);
  P.wink=q.wink;for(const n of['hL','hR','fL','fR']){tmp.set(...q[n]);P[n].lerp(tmp,1-Math.exp(-k*dt))}
  const br=Math.sin(S.now*(S.at==='sleep'?1.5:2.1));
  core.position.y=P.cy+P.bob;core.rotation.set(P.pitch,0,P.roll);bodyG.scale.set(1+br*.012,1,1+br*.022);
  neck.rotation.set(P.hp,P.hy,P.hr);
  tail.rotation.set(P.tr,P.ty,0);tail.scale.setScalar(P.ts);
  const tw=Math.sin(S.now*.9)>.93?Math.sin(S.now*30)*.14:0,pe=S.pet>S.now?Math.sin(S.now*24)*.16:0;ears[0].rotation.z=.3+tw+pe;ears[1].rotation.z=-.3-tw*.4-pe;
  [P.hR,P.hL].forEach((h,i)=>{aim(arms[i].g,arms[i].sh,h);arms[i].paw.position.copy(h)});
  [P.fR,P.fL].forEach((f,i)=>{const h=legs[i].hip.clone();h.y+=P.cy+P.bob;aim(legs[i].g,h,f);legs[i].f.position.copy(f);legs[i].f.rotation.x=P.fr});
  // 眼睛與墨鏡
  const g=P.glass;glasses.visible=g>.05;glasses.scale.setScalar(Math.max(.01,g));glasses.position.set(0,G0.y-P.gy*.17,G0.z+P.gy*.075);glasses.rotation.x=-P.gy*.1;
  nsGlasses.visible=g<.95;nsGlasses.scale.setScalar(Math.max(.01,(1-g)*.8));
  const sleeping=S.at==='sleep'&&!S.seg&&!(S.now<S.stir),show=P.gy>.25||g<.5,blink=S.now%3.7<.13;
  eyes.forEach((e,i)=>{const cl=sleeping||blink||(S.pet>S.now&&S.petK!=='tail')||(P.wink&&i===1);e.o.visible=show&&!cl;e.c.visible=show&&cl;const l=P.gy>.25&&P.gy<.6;e.o.position.y=l?.06:.08});
  blush.forEach(b=>b.material.opacity=damp(b.material.opacity,show||S.pet>S.now?.4:.12,5,dt));
  // 道具
  for(const n in props){propK[n]=damp(propK[n],q.prop===n?1:0,q.prop===n?9:16,dt);props[n].visible=propK[n]>.03;props[n].scale.setScalar(Math.max(.01,propK[n]))}
  props.book.position.set(0,.9+P.bob,.68);{const c=S.t%5,f=c>4.1?smooth(4.1,5,c):0;props.book.page.rotation.y=-lerp(.3,PI-.3,f);props.book.page.visible=f>0}
  const up=q.cupUp||0;props.cup.position.set(0,(P.hL.y+P.hR.y)/2+.02,P.hL.z+.06);props.cup.rotation.x=-up*.5*smooth(1.2,1.36,P.hL.y);
  props.food.position.set(P.hR.x+.02,P.hR.y+.1,P.hR.z+.1);props.food.rotation.x=P.canR;props.bag.position.set(P.hR.x+.12,P.hR.y+.08,P.hR.z+.1);props.bag.rotation.x=P.canR;
  if(!S.seg&&S.at==='feedcat'&&q.pour>.9)every('kb',.08,()=>emit('food',wp(props.bag.tip,rnd(-.04,.04),0,0),{size:rnd(.05,.075),vx:Math.sin(SEAT.feedcat.r)*rnd(.6,.9),vy:.1,vz:Math.cos(SEAT.feedcat.r)*rnd(.6,.9),g:4.5,dur:1,grow:0,floor:.13}));
  effects(dt,q);
}
let ac={};const every=(k,s,f)=>{ac[k]=(ac[k]||0)+1/60*(stepScale);if(ac[k]>=s){ac[k]=0;f()}};let stepScale=1;
function effects(dt,q){
  stepScale=dt*60;const on=!S.seg;
  if(on&&S.at==='tea')every('st',.32,()=>emit('steam',wp(props.cup,rnd(-.04,.04),.12,0),{size:.2,vy:.42,sway:.07,op:.55,dur:1.7,grow:1.4}));
  if(view){const hm=new Date().toTimeString().slice(0,5);if(hm!==clockShown){clockShown=hm;const q=deskClock.g;q.fillStyle='#0d1a20';q.fillRect(0,0,256,112);q.fillStyle='#6fe3d6';q.font='bold 76px Huninn,sans-serif';q.textAlign='center';q.textBaseline='middle';q.fillText(hm,128,60);deskClock.needsUpdate=true}
    deskDrone.position.y=1.52+Math.sin(S.now*2.2)*.045;deskDrone.rotation.y=Math.sin(S.now*.6)*.35;rgbGlow.forEach((m,i)=>m.color.setHSL(.315+.235*Math.sin(S.now*1.4+i*.42),.95,.56));stoveFlames.forEach((f,i)=>f.scale.y=.8+Math.sin(S.now*19+i*2.1)*.3);every('egg',.28,()=>emit('steam',V(3.46+rnd(-.1,.1),1.5,3.54+rnd(-.12,.12)),{size:.14,vy:.38,sway:.06,op:.45,dur:1.5,grow:1.3}))}
  if(!view)every('pot',.6,()=>emit('steam',V(.94,1.05,2.43),{size:.16,vy:.35,sway:.06,op:.4,dur:1.8,grow:1.5}));
  if(on&&S.at==='vinyl')every('nt',.42,()=>emit(pick(['n1','n2','n3']),V(-3.1+rnd(-.1,.2),1.95,-4.15),{size:rnd(.28,.4),vx:rnd(-.05,.12),vy:rnd(.6,.95),vz:rnd(0,.12),sway:.18,dur:2.9,rot:rnd(-.3,.3)}));
  if(on&&S.at==='sleep'&&S.now>S.stir)every('z',1.25,()=>{emit('zzz',wp(head,.15,.35,.5),{size:.26,vx:.24,vy:.5,vz:.1,sway:.1,dur:3,grow:.9});if(Math.random()<.6)sfx('snore')});
  feeding=on&&S.at==='fish'&&q.pour>.5;if(feeding&&q.pour>.9)every('fd',.07,()=>emit('food',wp(props.food.tip,rnd(-.07,.07),0,rnd(-.07,.07)),{size:rnd(.05,.08),vx:Math.sin(SEAT.fish.r)*rnd(.3,.65),vy:-.05,vz:Math.cos(SEAT.fish.r)*rnd(.3,.65),g:4.5,dur:1.3,grow:0,floor:TK.top}));
  if(feeding)every('fs',.16,()=>emit('food',V(TK.x-rnd(.1,1.15),TK.top-.03,TK.z+rnd(-.35,.25)),{size:rnd(.045,.07),vy:-.13,sway:.02,dur:1.6,grow:0}));
  if(on&&S.at==='fish')every('fh',1.5,()=>emit('heart',V(TK.x+rnd(-.8,.8),TK.top+.05,TK.z+rnd(-.2,.2)),{size:.2,vy:.45,sway:.06,dur:1.5}));
  if(!view)every('bub',.3,()=>emit('bubble',V(TK.x+.2+rnd(-.03,.03),.86,TK.z+.72),{size:rnd(.04,.085),vy:.44,sway:.025,op:.9,dur:1.45,grow:.4}));
  stepFish(dt,feeding);
  if(on&&S.at==='work'&&!S.cheer&&S.status==='waiting')every('ask',1.5,()=>emit('ask',wp(head,.3,.75,.1),{size:.42,vy:.38,sway:.06,dur:2.2}));
  // 黑膠
  const play=on&&S.at==='vinyl';spin=damp(spin,play?1:0,2,dt);platter.rotation.y-=spin*3.5*dt;tone.rotation.y=damp(tone.rotation.y,play?-.62-(S.t%80)*.003:0,3,dt);
  slvK=damp(slvK,play?1:0,play?6:9,dt);sleeve.visible=slvK>.03;sleeve.scale.setScalar(Math.max(.01,slvK));sleeve.position.y=.03+.33*slvK;
  if(play)spk.scale.setScalar(1+.025*Math.pow(Math.abs(Math.cos(S.now*BPS*PI)),6));
  curtains.forEach((c,i)=>{c.rotation.x=Math.sin(S.now*.8+i)*(.018+SKY.now.wind*.03);c.rotation.z=Math.sin(S.now*.6+i*2)*.012});
  const sl=S.at==='sleep'&&(!S.seg)?1:0;quiltK=damp(quiltK,sl,sl?7:9,dt);const b2=quiltK>.02?Math.sin(S.now*1.5)*.035:0;if(Math.abs(quiltK-qK)>.0005||b2){shapeQuilt(quiltK,b2);qK=quiltK}
}
let spin=0,feeding=false,quiltK=0;shapeQuilt(0,0);
pil.position.x=0;

/* ---------- 窗外風景 ---------- */
const stars=Array.from({length:46},()=>[rnd(330),rnd(150),rnd(.6,1.7),rnd(6)]);let skyT=9;
/* ===== 時間與天氣 =====
   天空依當地的日出、日落時間變化；天氣來自 Open-Meteo（免金鑰，非商業使用） */
const CITY={台北:[25.04,121.56,'Asia/Taipei'],彰化:[24.08,120.54,'Asia/Taipei'],香港:[22.3,114.17,'Asia/Hong_Kong'],倫敦:[51.51,-.13,'Europe/London'],曼谷:[13.75,100.5,'Asia/Bangkok'],東京:[35.68,139.69,'Asia/Tokyo'],費城:[39.95,-75.17,'America/New_York'],怡保:[4.6,101.08,'Asia/Kuala_Lumpur'],墨爾本:[-37.81,144.96,'Australia/Melbourne']};
/* 城市當地時差（含夏令時間），並先用緯度估算日出日落，等天氣資料回來再換成準確值 */
function syncCity(est){const c=CITY[SKY.city],now=Date.now(),p={};new Intl.DateTimeFormat('en-US',{timeZone:c[2],hourCycle:'h23',year:'numeric',month:'numeric',day:'numeric',hour:'numeric',minute:'numeric'}).formatToParts(now).forEach(x=>p[x.type]=+x.value);
  SKY.off=Math.round((Date.UTC(p.year,p.month-1,p.day,p.hour,p.minute)-now)/9e5)*900;
  if(est){const d=(now-Date.UTC(p.year,0,1))/864e5,dec=-.4093*Math.cos(2*PI*(d+10)/365),half=Math.acos(clamp(-Math.tan(c[0]*PI/180)*Math.tan(dec),-1,1))*12/PI+.07,noon=12-c[1]/15+SKY.off/3600;SKY.sr=(noon-half+24)%24;SKY.ss=(noon+half+24)%24}}
const SKY={city:'台北',off:28800,sr:6.4,ss:17.6,manual:false,hour:null,real:null,force:null,kind:'clear',now:{cloud:.15,rain:0,snow:0,fog:0,wind:.3},to:{cloud:.15,rain:0,snow:0,fog:0,wind:.3},thunder:false,next:8,flash:0,gold:0,x:0,L:11.2};
const KIND={clear:['晴朗',{cloud:.12}],cloud:['多雲',{cloud:.55}],gray:['陰天',{cloud:1}],drizzle:['毛毛雨',{cloud:.85,rain:.25}],rain:['下雨',{cloud:1,rain:.6}],heavy:['大雨',{cloud:1,rain:1,wind:.8}],storm:['雷雨',{cloud:1,rain:1,wind:1}],snow:['下雪',{cloud:.85,snow:1}],fog:['起霧',{cloud:.7,fog:1}]};
const kindOf=c=>c<=1?'clear':c===2?'cloud':c===3?'gray':c<=48?'fog':c<=57?'drizzle':c===61||c===80?'drizzle':c===65||c===67||c===82?'heavy':c<=67||c===81?'rain':c<=77||c===85||c===86?'snow':c>=95?'storm':'gray';
const hourNow=()=>{if(SKY.hour!==null)return SKY.hour;return((Date.now()/1000+SKY.off)%86400)/3600};
function sunNow(){const L=(SKY.ss-SKY.sr+24)%24;let x=(hourNow()-SKY.sr+48)%24;if(x>L+(24-L)/2)x-=24;
  const n=x<L/2?1-smooth(-.8,.45,x):smooth(L-.45,L+.8,x),gold=Math.max(Math.exp(-Math.pow((x-.1)/.7,2)),Math.exp(-Math.pow((x-L+.15)/.8,2)));return{n,gold,x,L}}
function setKind(k,wind){SKY.kind=k;SKY.to={cloud:.12,rain:0,snow:0,fog:0,wind:wind??.3,...KIND[k][1]};SKY.thunder=k==='storm';weatherChip()}
function stepSky(dt,force){const k=force?1:1-Math.exp(-1.6*dt);for(const n in SKY.to)SKY.now[n]+=(SKY.to[n]-SKY.now[n])*k;
  const s=sunNow();SKY.x=s.x;SKY.L=s.L;const g=SKY.manual?0:s.gold;SKY.gold+=(g-SKY.gold)*(force?1:1-Math.exp(-2.6*dt));
  SKY.flash=Math.max(0,SKY.flash-dt*2.2);if(SKY.thunder&&(SKY.next-=dt)<0){SKY.next=rnd(8,18);SKY.flash=1;setTimeout(()=>sfx('thunder'),rnd(500,1400))}
  return SKY.manual?+S.night:s.n}
const drops=Array.from({length:120},()=>[rnd(330),rnd(256),rnd(.7,1.3)]),beads=Array.from({length:26},()=>[rnd(330),rnd(256),rnd(1.2,3),rnd(.3,1)]);
function drawSky(t,n){const g=skyCv.g,W=330,H=256,w=SKY.now,gray=smooth(.55,1,w.cloud),G=SKY.gold*(1-gray*.75),q=C('#000'),u=C('#000');
  const mix=(a,b,gc,wash=.28)=>{q.set(a).lerp(u.set(b),n);if(gc)q.lerp(u.set(gc),G*(1-n*.45));if(gray>0)q.lerp(u.set('#9fb0b2').lerp(C('#1f3a45'),n),gray*wash);return'#'+q.getHexString()};
  let l=g.createLinearGradient(0,0,0,H);l.addColorStop(0,mix('#86c8dc','#0f2a40','#5f9fae',.85));l.addColorStop(.6,mix('#d9eee2','#28546a','#f7c98c',.85));l.addColorStop(.85,mix('#ffe9bd','#3f7078','#ff9c58',.85));g.fillStyle=l;g.fillRect(0,0,W,H);
  const clr=1-smooth(.35,.95,w.cloud);
  if(n>.05&&clr>0){stars.forEach(s=>{g.globalAlpha=n*n*clr*(.45+.55*Math.sin(t*1.6+s[3]));g.fillStyle='#fff6d8';g.beginPath();g.arc(s[0],s[1],s[2],0,7);g.fill()});
    const c=t%9;if(c<.9&&n>.9){g.globalAlpha=clr*Math.sin(c/.9*PI);g.strokeStyle='#fff6d8';g.lineWidth=2;const x=280-c*170,y=20+c*70;g.beginPath();g.moveTo(x,y);g.lineTo(x+38,y-16);g.stroke()}g.globalAlpha=1}
  // 太陽和月亮沿著弧線移動
  const M=SKY.manual,N=24-SKY.L,ps=M?.65:clamp(SKY.x/SKY.L,-.06,1.06),pm=M?.65:clamp((SKY.x<0?SKY.x+N:SKY.x-SKY.L)/N,0,1);
  const disc=(p,al,c,moon)=>{if(al<=.01)return;const x=35+p*260,y=190-140*Math.sin(clamp(p,0,1)*PI)+(p<0||p>1?40:0);g.fillStyle=c;g.globalAlpha=.25*al;g.beginPath();g.arc(x,y,moon?34:40,0,7);g.fill();g.globalAlpha=al;
    if(moon){g.beginPath();g.arc(x,y,24,-PI*.42,PI*.62);g.quadraticCurveTo(x+20*Math.cos(PI*.1),y+20*Math.sin(PI*.1),x+24*Math.cos(-PI*.42),y+24*Math.sin(-PI*.42));g.fill()}else{g.beginPath();g.arc(x,y,25,0,7);g.fill()}g.globalAlpha=1};
  disc(ps,(1-n)*(1-gray*.95),G>.4?'#ff8f45':'#ffd05c');disc(pm,smooth(.5,1,n)*(1-gray*.9),'#fff2c9',1);
  // 雲
  const cl=[[0,50,1,0],[150,92,.7,0],[260,34,.55,.1],[330,66,1.1,.35],[90,24,1.2,.5],[210,58,1.4,.65],[20,96,1.2,.75],[300,100,1.3,.8]];g.fillStyle=mix('#ffffff','#6f8f9b','#ffd3a8',.75);
  cl.forEach((c,i)=>{const al=c[3]?smooth(c[3]-.1,c[3]+.15,w.cloud):smooth(0,.12,w.cloud);if(al<=0)return;g.globalAlpha=al*lerp(.9,.42,n);const x=(c[0]+t*(4+i%3*2)*(.6+w.wind*2))%450-70;g.beginPath();[[0,0,17],[18,-9,20],[38,-2,16],[54,3,11],[-13,4,10]].forEach(b=>{g.moveTo(x+b[0]*c[2]+b[2]*c[2],c[1]+b[1]*c[2]);g.arc(x+b[0]*c[2],c[1]+b[1]*c[2],b[2]*c[2],0,7)});g.fill()});g.globalAlpha=1;
  const sn=(a)=>'#'+C(a).lerp(C(n>.5?'#8fb3bf':'#f4fafa'),w.snow*.8).getHexString();
  if(S.theme==='tech')city(g,t,n,mix);
  else{
    const hill=(y,a,c,o)=>{g.fillStyle=c;g.beginPath();g.moveTo(0,H);for(let x=0;x<=W;x+=10)g.lineTo(x,y+Math.sin(x*.018+o)*a+Math.sin(x*.041+o)*a*.3);g.lineTo(W,H);g.fill()};
    hill(176,16,sn(mix('#a5cfae','#23505a','#c9b57c')),1);hill(202,13,sn(mix('#7db58b','#1c4349','#a3a262')),3.4);
    g.fillStyle=mix('#4f8f68','#143539','#6c7c4c');const wd=Math.sin(t*(1.2+w.wind*2))*w.wind*2.5;
    [[30,206,26],[62,212,20],[270,204,28],[300,210,22],[188,214,17]].forEach(a=>{for(let k=0;k<3;k++){if(k===0&&w.snow>.3)g.fillStyle=sn('#7ba08c');else g.fillStyle=mix('#4f8f68','#143539','#6c7c4c');g.beginPath();g.moveTo(a[0]+wd*(1-k*.3),a[1]-a[2]*1.5+k*a[2]*.45);g.lineTo(a[0]+a[2]*(.28+k*.12),a[1]-a[2]*.7+k*a[2]*.45);g.lineTo(a[0]-a[2]*(.28+k*.12),a[1]-a[2]*.7+k*a[2]*.45);g.fill()}});
    g.fillStyle=mix('#fff0cf','#2f5560','#ffdcae');g.fillRect(118,196,28,20);g.fillStyle=sn(mix('#d9693b','#43372e'));g.beginPath();g.moveTo(112,197);g.lineTo(132,180);g.lineTo(152,197);g.fill();g.fillStyle=n>.3||gray>.6?'#ffcf6e':'#8fb9c0';g.fillRect(127,202,9,8);
    if(n<.5&&w.rain<.1&&w.snow<.2&&w.fog<.4){g.strokeStyle='#3e5a5c';g.lineWidth=2;g.globalAlpha=1-n*2;[0,1,2].forEach(i=>{const x=(t*22+i*26)%460-60,y=108+Math.sin(t+i)*7+i*7,f=Math.sin(t*9+i)*5;g.beginPath();g.moveTo(x-8,y-f);g.quadraticCurveTo(x-3,y-3,x,y);g.quadraticCurveTo(x+3,y-3,x+8,y-f);g.stroke()});g.globalAlpha=1}
  }
  if(w.fog>.02){for(let i=0;i<4;i++){const y=95+i*42,o=Math.sin(t*.25+i*1.7)*26,f=g.createLinearGradient(0,y-44,0,y+44),c=n>.5?'92,124,134':'232,240,236';f.addColorStop(0,`rgba(${c},0)`);f.addColorStop(.5,`rgba(${c},${w.fog*(.62+o*.004)})`);f.addColorStop(1,`rgba(${c},0)`);g.fillStyle=f;g.fillRect(0,y-44,W,88)}}
  if(w.rain>.02){g.strokeStyle=n>.5?'#a9d0dc':'#e6f5f7';g.lineWidth=1.5;g.globalAlpha=.6;const sl=-3-w.wind*9;g.beginPath();for(let i=0;i<drops.length*w.rain;i++){const d=drops[i],y=(d[1]+t*430*d[2])%286-20,x=((d[0]+y*sl*.05)%340+340)%340,L=9+w.rain*9;g.moveTo(x,y);g.lineTo(x+sl*.05*L,y+L)}g.stroke();
    // 玻璃上的水珠
    g.fillStyle='#f2fbfb';for(let i=0;i<beads.length*w.rain;i++){const b=beads[i],y=(b[1]+t*9*b[3]*(1+Math.sin(t*.7+i)))%270-6;g.globalAlpha=.55;g.beginPath();g.ellipse(b[0],y,b[2]*.8,b[2]*1.25,0,0,7);g.fill();g.globalAlpha=.16;g.fillRect(b[0]-b[2]*.35,y-24,b[2]*.7,24)}g.globalAlpha=1}
  if(w.snow>.02){g.fillStyle='#ffffff';g.globalAlpha=.92;for(let i=0;i<90*w.snow;i++){const d=drops[i],y=(d[1]+t*26*d[2])%270-8,x=((d[0]+Math.sin(t*.8+i)*12-t*w.wind*14)%340+340)%340;g.beginPath();g.arc(x,y,1+d[2]*1.5,0,7);g.fill()}g.globalAlpha=1}
  holSky(g,t,n);eggSky(g,t,n);
  if(SKY.flash>0){g.fillStyle='#eef8ff';g.globalAlpha=SKY.flash*.55*calm;g.fillRect(0,0,W,H);g.globalAlpha=1}
  skyCv.needsUpdate=true}
/* 每 15 分鐘更新一次天氣，切走分頁時不更新 */
let wxT=0,wxId=0;
async function loadWeather(){clearTimeout(wxT);const id=++wxId,c=CITY[SKY.city];
  try{const res=await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${c[0]}&longitude=${c[1]}&current=temperature_2m,weather_code,cloud_cover,wind_speed_10m&daily=sunrise,sunset&timeformat=unixtime&timezone=auto&forecast_days=1`,{signal:AbortSignal.timeout(10000)});if(!res.ok)throw 0;const d=await res.json();if(id!==wxId)return;
    syncCity();const hr=s=>((s+SKY.off)%86400)/3600,k=kindOf(d.current.weather_code);
    if(d.daily?.sunrise?.[0]){SKY.sr=hr(d.daily.sunrise[0]);SKY.ss=hr(d.daily.sunset[0])}
    SKY.real={kind:k,temp:Math.round(d.current.temperature_2m),wind:clamp(d.current.wind_speed_10m/35,.1,1),t:Date.now()};if(!SKY.force)setKind(k,SKY.real.wind);else weatherChip();
    $('#wNote').textContent=SKY.city+'今天日出 '+fmtH(SKY.sr)+'，日落 '+fmtH(SKY.ss)}
  catch(e){if(id!==wxId)return;if(!SKY.real)$('#wNote').textContent='讀不到天氣，5 分鐘後再試';weatherChip()}
  wxT=setTimeout(()=>document.hidden||loadWeather(),SKY.real&&Date.now()-SKY.real.t<60000?9e5:3e5)}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&(!SKY.real||Date.now()-SKY.real.t>9e5))loadWeather()});
const fmtH=x=>{const m=Math.round(x*60)%1440;return String(m/60|0).padStart(2,'0')+':'+String(m%60).padStart(2,'0')};
const WX={clear:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M18.700 5.300l-1.400 1.400M6.700 17.300l-1.400 1.400',moon:'M20 14.500A8.500 8.500 0 1 1 9.500 4a7 7 0 0 0 10.500 10.500z',cloud:'M7 18a4 4 0 0 1-.4-8 5.500 5.500 0 0 1 10.700 1A3.500 3.500 0 0 1 17 18z',rain:'M7 14a4 4 0 0 1-.4-8 5.500 5.500 0 0 1 10.700 1A3.500 3.500 0 0 1 17 14zM8 17.500l-1 3M12.500 17.500l-1 3M17 17.500l-1 3',storm:'M7 13a4 4 0 0 1-.4-8 5.500 5.500 0 0 1 10.700 1A3.500 3.500 0 0 1 17 13zM12.500 13l-2.500 4h3.500l-2 4.500',snow:'M7 14a4 4 0 0 1-.4-8 5.500 5.500 0 0 1 10.700 1A3.500 3.500 0 0 1 17 14zM8 18h.01M12 20.500h.01M16 18h.01',fog:'M7 13a4 4 0 0 1-.4-8 5.500 5.500 0 0 1 10.700 1A3.500 3.500 0 0 1 17 13M4 17h16M7 21h10'};
function weatherChip(){if(HOL.day)holRefresh();const k=SKY.kind,ic=k==='clear'?(S.night?'moon':'clear'):k==='gray'?'cloud':k==='drizzle'||k==='heavy'?'rain':k;$('#wIcon').setAttribute('d',WX[ic]);
  $('#wText').textContent=SKY.force?'預覽 '+KIND[k][0]:SKY.real?SKY.city+' '+SKY.real.temp+'° '+KIND[k][0]:SKY.city;
  document.querySelectorAll('#weather [data-w]').forEach(b=>b.setAttribute('aria-pressed',SKY.force===b.dataset.w));document.querySelectorAll('#weather [data-c]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.c===SKY.city));
  $('#wBack').hidden=!SKY.force&&SKY.hour===null}
function setCity(c){if(!CITY[c])return;SKY.city=c;SKY.real=null;syncCity(1);$('#wNote').textContent='讀取天氣中';try{localStorage.setItem('muse-city',c)}catch(e){}if(!SKY.force)setKind('clear');nightSync();if(SKY.hour===null)$('#wHour').value=hourNow();loadWeather()}

const bld=(n,h0,h1,w0,w1)=>{const o=[];let x=-6;while(x<336){const w=rnd(w0,w1);o.push([x,rnd(h0,h1),w,Math.random()<.35,Math.random()*1e3|0]);x+=w+rnd(0,4)}return o},far=bld(0,70,130,24,40),near=bld(0,34,88,30,48);
function city(g,t,n,mix){const H=256,lay=(L,c,lit,off)=>L.forEach(b=>{g.fillStyle=c;const y=H-b[1]-off;g.fillRect(b[0],y,b[2],H);if(b[3]){g.fillRect(b[0]+b[2]/2-1.5,y-18,3,18)}for(let i=0;i<b[2]/9-1;i++)for(let j=0;j<b[1]/12;j++){const on=(b[4]+i*7+j*13)%5<2;g.fillStyle=on?lit:mix('#c9e3e8','#1d4254');g.globalAlpha=on?lerp(.5,.95,n):.4;g.fillRect(b[0]+5+i*9,y+8+j*12,4.5,6)}g.globalAlpha=1});
  lay(far,mix('#a9c9d3','#1b4256'),mix('#f2fbfb','#7fe3dc'),24);lay(near,mix('#6f9dab','#122f40'),mix('#eefafa','#ffc67a'),0);
  // 無人機
  const x=(t*26)%420-40,y=92+Math.sin(t*1.7)*9;g.strokeStyle=g.fillStyle=mix('#33505c','#cfe9ea');g.lineWidth=2.5;g.fillRect(x-7,y-3,14,7);g.beginPath();g.moveTo(x-15,y-4);g.lineTo(x+15,y-4);g.stroke();const f=6+Math.sin(t*40)*3;[-15,15].forEach(d=>{g.beginPath();g.moveTo(x+d-f,y-8);g.lineTo(x+d+f,y-8);g.stroke()});g.fillStyle='#ff9a50';g.fillRect(x-2,y+4,4,3)}
/* ---------- 切換佈置 ---------- */
const TECH={'#efd6a0':'#cfe0e6','#c9b28c':'#3d5a69','#a9a397':'#5b7480','#4c9a6a':'#2f9f9c','#6db37c':'#5cc9bd','#f07f35':'#ff9a4a','#f6b13e':'#58dfe0','#e8553a':'#3fb4d8','#fbd9b0':'#d8f6f6','#f3dfb6':'#7d98a6','#86ab97':'#3c5463','#fff6e4':'#e4edef','#b0733f':'#e6eef0','#8a5630':'#3d505d','#c98a52':'#cddade','#d99c66':'#b7c8ce','#b97f4d':'#3d5462','#d9773f':'#2f8c9c','#d9693b':'#ee8a4c','#fbeccd':'#dce8ea','#6fa08e':'#3f7f92','#e9b44c':'#62cfcd','#5f9688':'#3f5869','#74aa9b':'#5a7688','#4d938a':'#2f8497','#3d7f78':'#2b6f84','#f7ead0':'#f3f7f7','#7a4726':'#2c3a44','#2f6b66':'#24566a','#f4e3bd':'#cddde1','#a8482c':'#2b7f95','#f0c56b':'#62cfcd'};
S.theme='warm';
function setTheme(n){S.theme=n;const k=n==='tech';for(const key in mats){const m=mats[key],c=m.userData.c;if(TECH[c])m.color.set(k?TECH[c]:c)}
  only.warm.forEach(o=>o.visible=!k);only.tech.forEach(o=>o.visible=k);
  fl.material.map=fl2.material.map=k?tileTex:wood;fl2.material.roughness=k?.45:.75;fl.material.roughness=k?.45:.75;quilt.material.map=k?quiltTech:quiltTex;
  lamps[1].color.set(k?'#bdeef2':'#ffb765');lamps[0].color.set(k?'#ffb27a':'#ffb765');
  document.body.classList.toggle('tech',k);skyT=9;document.querySelectorAll('#themes [data-t]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.t===n));try{localStorage.setItem('muse-theme',n)}catch(e){}}
let swapping=0;
function switchTheme(n){if(n===S.theme)return;clearTimeout(swapping);canvas.style.opacity=0;swapping=setTimeout(()=>{setTheme(n);if(n==='tech'&&!S.lampOn)toggleLamp(true);canvas.style.opacity=1;say(n==='tech'?'哇，燈條亮起來了！':'還是木頭味道最好睡',4)},230)}

/* ---------- 日夜 ---------- */
let nK=0,lK=0;const goldC=C('#ffb067'),rainC=C('#c3d6da'),warmW=C('#ffd2a0'),warmT=C('#f8dfc4'),hT=C('#f4f8f8'),gT=C('#a3b6be'),cA=C('#fff4e0'),cB=C('#7fb0cc'),gA=C('#d9b48a'),gB=C('#33505a'),kA=C('#fff0d6'),kB=C('#a5cbe2'),pA=C('#ffd98c'),pB=C('#7fb4d2');
function stepLight(dt,force){const k=S.theme==='tech',warm=k?warmT:warmW;const nT=stepSky(dt,force),ov=smooth(.55,1,SKY.now.cloud)*(1-nK),gd=SKY.gold*(1-ov*.8)*(1-nK*.6);nK=force?nT:damp(nK,nT,2.6,dt);lK=force?+S.lampOn:damp(lK,S.lampOn?1:0,7,dt);
  hemi.color.copy(k?hT:cA).lerp(cB,nK);hemi.groundColor.copy(k?gT:gA).lerp(gB,nK);hemi.color.lerp(warm,lK*nK*.75);hemi.intensity=lerp(1.75,lerp(.72,k?1.25:.95,lK),nK);key.color.copy(kA).lerp(kB,nK);key.color.lerp(warm,lK*nK*.7);key.intensity=lerp(2.1,.75,nK);
  key.color.lerp(goldC,gd*.6);hemi.color.lerp(goldC,gd*.28);hemi.color.lerp(rainC,ov*.4);key.intensity*=1-ov*.5;hemi.intensity=hemi.intensity*(1-ov*.12)+SKY.flash*.7*calm;
  lamps.forEach(l=>l.intensity=l.userData.p*lK*lerp(.45,1.25,nK));glows.forEach(g=>g.material.opacity=lK*lerp(.3,.85,nK));for(const c in glowMats)glowMats[c].emissiveIntensity=lerp(.22,.95,nK);HOL.glow.forEach((g,i)=>g.material.opacity=lerp(.12,.75,nK)*(.92+.08*Math.sin(S.now*7+i)));shadeMat.emissiveIntensity=lK*lerp(.55,1.0,nK);bulbMat.emissiveIntensity=lK*1.5;
  if(k){LEDS.forEach(l=>l[0].color.copy(l[2]).lerp(l[1],Math.max(.35,lK)));tGlows.forEach(g=>g.material.opacity=lK*lerp(.28,.7,nK))}
  waterM.emissiveIntensity=nK*lerp(.18,.5,lK);deepM.emissiveIntensity=lerp(.1,lerp(.25,k?.95:.7,lK),nK);deepM.color.set(k?'#2f8fae':'#4fb0bd');patch.material.color.copy(pA).lerp(goldC,gd*.8).lerp(pB,nK);patch.material.opacity=lerp(.3,.16,nK)*walls[1].k*(1-smooth(.4,.95,SKY.now.cloud)*.92)}

/* ---------- 鏡頭控制 ---------- */
const HOME={az:PI/4,el:.6155};
const cam={az:HOME.az,el:HOME.el,tAz:HOME.az,tEl:HOME.el,z:1,tZ:1,follow:0,f:V(0,2.3,0),vAz:0};let W=1,H=1,padT=80,padB=120,padBT=120,padDock=120;
let maxDpr=2,slow=0,frames=0;
function resize(){W=innerWidth;H=innerHeight;renderer.setPixelRatio(Math.min(devicePixelRatio||1,maxDpr));renderer.setSize(W,H,false);
  padT=Math.max($('#top').getBoundingClientRect().bottom,$('#tools').getBoundingClientRect().bottom)+4;if(W>900)padT=22;if(H<480)padT=8;$('#bFloor').style.top=Math.max(12,Math.max($('#top').getBoundingClientRect().bottom,$('#tools').getBoundingClientRect().bottom)+8)+'px';if(W>900){$('#bFloor').style.top=$('#tools').getBoundingClientRect().bottom+8+'px'}padDock=H-$('#dock').getBoundingClientRect().top+(H<480?2:W>900?30:24);quizPad()}
// 手機版猜歌時，房間移到面板上方，才看得到 Muse 跳舞
function quizPad(){const z=$('#quiz');padBT=!z.hidden&&W<=900&&!(H<=480&&W>600)?H-z.getBoundingClientRect().top+10:padDock}
function stepCam(dt,force){
  const k=force?1:1-Math.exp(-9*dt);
  if(!drag.on&&Math.abs(cam.vAz)>.001){cam.tAz+=cam.vAz*dt;cam.vAz*=Math.exp(-4*dt)}
  cam.az+=(cam.tAz-cam.az)*k;cam.el+=(cam.tEl-cam.el)*k;cam.z+=(cam.tZ-cam.z)*(force?1:1-Math.exp(-6*dt));
  const fT=cam.focus||(cam.follow?wp(core,0,1.2,0):V(0,2.3,0));cam.f.lerp(fT,force?1:1-Math.exp(-4.5*dt));
  padB+=(padBT-padB)*(force?1:1-Math.exp(-6*dt));const ah=Math.max(120,H-padT-padB),hh=15*Math.sin(cam.el)+6*Math.cos(cam.el),ppu=Math.min(W/15.2,ah/hh)*cam.z; // 每單位像素
  const oy=(padB-padT)/2/ppu;camera.left=-W/2/ppu;camera.right=W/2/ppu;camera.top=H/2/ppu-oy;camera.bottom=-H/2/ppu-oy;camera.updateProjectionMatrix();
  const D=40,ce=Math.cos(cam.el);camera.position.set(cam.f.x+Math.sin(cam.az)*ce*D,cam.f.y+Math.sin(cam.el)*D,cam.f.z+Math.cos(cam.az)*ce*D);camera.lookAt(cam.f);
  const vx=Math.sin(cam.az),vz=Math.cos(cam.az);
  walls.forEach(w=>{const on=w.n.x*vx+w.n.z*vz>.04;w.k=force?+on:damp(w.k,on?1:0,8,dt);w.g.scale.y=lerp(.045,1,w.k);w.deco.visible=w.k>.25});
  corner.scale.y=Math.max(walls[0].g.scale.y,walls[1].g.scale.y);corner.position.y=2.65*corner.scale.y;
}
const drag={on:false,moved:0},ptr=new Map();let pinch=0;
canvas.addEventListener('pointerdown',e=>{canvas.setPointerCapture(e.pointerId);ptr.set(e.pointerId,[e.clientX,e.clientY]);if(ptr.size===1){drag.on=true;drag.moved=0;drag.tm=performance.now();cam.vAz=0}else{drag.moved=99;const a=[...ptr.values()];pinch=Math.hypot(a[0][0]-a[1][0],a[0][1]-a[1][1])}canvas.classList.add('grab')});
canvas.addEventListener('pointermove',e=>{const p=ptr.get(e.pointerId);if(!p)return;const dx=e.clientX-p[0],dy=e.clientY-p[1];p[0]=e.clientX;p[1]=e.clientY;
  if(ptr.size===1){drag.moved+=Math.abs(dx)+Math.abs(dy);if(drag.moved<6)return;const s=.0072;cam.tAz-=dx*s;cam.tEl=clamp(cam.tEl+dy*.005,.28,1.2);const n=performance.now();cam.vAz=lerp(cam.vAz,-dx*s*1000/Math.max(8,n-drag.tm),.35);drag.tm=n;$('#hint').classList.add('gone')}
  else if(ptr.size===2){const a=[...ptr.values()],d=Math.hypot(a[0][0]-a[1][0],a[0][1]-a[1][1]);if(pinch)zoom(d/pinch);pinch=d}});
const endP=e=>{if(!ptr.delete(e.pointerId))return;if(ptr.size)return;drag.on=false;canvas.classList.remove('grab');if(performance.now()-drag.tm>90)cam.vAz=0;if(e.type==='pointerup'&&drag.moved<6)tap(e)};
canvas.addEventListener('pointerup',endP);canvas.addEventListener('pointercancel',endP);
canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0012))},{passive:false});
function zoom(k){cam.tZ=clamp(cam.tZ*k,.7,4.5);viewBtn()}
function closeUp(x,y,z){cam.follow=0;cam.focus=V(x,y,z);cam.tZ=4.3;cam.vAz=0;cam.tAz=cam.az+angDelta(cam.az,.3);cam.tEl=.42;viewBtn()}
function home(){cam.follow=0;cam.focus=null;cam.tZ=1;cam.vAz=0;cam.tAz=cam.az+angDelta(cam.az,HOME.az);cam.tEl=HOME.el;viewBtn()}
const isHome=()=>!cam.follow&&!cam.focus&&Math.abs(cam.tZ-1)<.02&&Math.abs(angDelta(cam.tAz,HOME.az))<.02&&Math.abs(cam.tEl-HOME.el)<.02;

/* 點家具也能互動 */
const hits=[];const hit=(p,w,h,d,x,y,z,a)=>{const m=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshBasicMaterial({visible:false}));m.position.set(x,y,z);m.userData.a=a;p.add(m);hits.push(m)};
hit(head,1.45,1.2,1.15,0,.08,0,'pet:head');hit(bodyG,1.0,1.15,.95,0,-.12,.02,'pet:belly');hit(tail,.75,1.3,.95,0,.62,-.62,'pet:tail');hit(room,3.4,1.6,4.6,3.15,.8,-2.55,'sleep');hit(room,2.7,2,1,-2.05,1,-4.4,'vinyl');hit(room,1.4,1,3.6,-4.3,.5,-.3,'window');hit(A.deco,3.8,3,.3,.3,3.1,0,'window');hit(arm,2.2,2,1.8,0,1,0,'read');hit(room,2,1.2,2,.12,.6,2.35,'tea');hit(tank,1.3,2.1,3.1,0,1.05,0,'fish');hit(fL,1.1,3.8,1.1,0,1.9,0,'lamp');hit(ns,.9,1.9,.9,0,1,0,'lamp');
/* ============ 二樓閣樓：工作桌與觀星角 ============ */
let scrTx;
function drawGame(g){ // 原創的陰暗風橫向冒險：提燈小刺蝟走過巨大的閣樓
  const t=S.now,W=1024,H=576,sg=g.createLinearGradient(0,0,0,H);sg.addColorStop(0,'#0b1518');sg.addColorStop(1,'#1d3032');g.fillStyle=sg;g.fillRect(0,0,W,H);
  const mod=(v,m)=>((v%m)+m)%m;
  g.fillStyle='#142427';for(let i=0;i<6;i++){const x=mod(i*230-t*14,1380)-180;g.save();g.translate(x,0);g.rotate((i%3-1)*.035);g.fillRect(0,110+i%3*50,130,400);g.fillStyle='#3d5450';for(let k=0;k<3;k++)g.fillRect(24+k*34,160+i%3*50,16,26);g.restore();g.fillStyle='#142427'}
  const wx=730,wy=150;g.fillStyle='#8ea79a';g.beginPath();g.arc(wx,wy,70,PI,0);g.rect(wx-70,wy,140,100);g.fill();g.fillStyle='#142427';g.fillRect(wx-4,wy-70,8,170);g.fillRect(wx-70,wy+20,140,8);
  const sw=Math.sin(t*.9)*.22;g.save();g.translate(360,-20);g.rotate(sw);const lg=g.createLinearGradient(0,210,0,540);lg.addColorStop(0,'rgba(233,214,150,.34)');lg.addColorStop(1,'rgba(233,214,150,0)');g.fillStyle=lg;g.beginPath();g.moveTo(-34,214);g.lineTo(34,214);g.lineTo(190,540);g.lineTo(-190,540);g.fill();
  g.strokeStyle='#05090a';g.lineWidth=5;g.beginPath();g.moveTo(0,0);g.lineTo(0,175);g.stroke();g.fillStyle='#05090a';g.beginPath();g.moveTo(-52,216);g.quadraticCurveTo(0,140,52,216);g.fill();g.restore();
  // 遠處的巨大黑影
  const gx=900+Math.sin(t*.23)*40;g.fillStyle='#070d0f';g.beginPath();g.ellipse(gx,330,110,190,.12,0,7);g.fill();if(t%5>.3){g.fillStyle='#d9e6c8';[-34,6].forEach(d=>{g.beginPath();g.arc(gx+d,240,7,0,7);g.fill()})}
  // 巨大椅子與地板
  g.fillStyle='#091113';const cx=mod(1180-t*40,1500)-200;g.fillRect(cx,210,26,300);g.fillRect(cx+170,340,24,170);g.fillRect(cx,340,194,26);[240,285].forEach(y=>g.fillRect(cx,y,70,12));
  g.fillRect(0,480,W,96);g.strokeStyle='#22383a';g.lineWidth=3;for(let i=0;i<10;i++){const x=mod(i*120-t*70,1200)-80;g.beginPath();g.moveTo(x,480);g.lineTo(x-60,576);g.stroke()}
  // 主角
  g.save();g.translate(340,478);g.scale(1.7,1.7);g.translate(-340,-478);const hx=340,bob=Math.abs(Math.sin(t*6))*6,y=452-bob,gl=g.createRadialGradient(hx+62,y,4,hx+62,y,120);gl.addColorStop(0,'rgba(255,196,96,.65)');gl.addColorStop(1,'rgba(255,196,96,0)');g.fillStyle=gl;g.fillRect(hx-60,y-120,250,240);
  g.fillStyle='#4a3b30';g.beginPath();for(let i=0;i<=14;i++){const v=PI+i/14*PI*1.15,R=i%2?46:32;g.lineTo(hx+Math.cos(v)*R,y+Math.sin(v)*R)}g.fill();g.fillStyle='#c9a882';g.beginPath();g.ellipse(hx+22,y+2,24,20,0,0,7);g.fill();g.fillStyle='#0a0a0a';g.beginPath();g.arc(hx+30,y-5,4,0,7);g.arc(hx+46,y+5,5,0,7);g.fill();
  g.strokeStyle='#0a0a0a';g.lineWidth=7;g.lineCap='round';[-12,14].forEach((d,i)=>{g.beginPath();g.moveTo(hx+d,y+20);g.lineTo(hx+d+Math.sin(t*6+i*PI)*12,478);g.stroke()});g.lineWidth=3;g.beginPath();g.moveTo(hx+30,y+10);g.lineTo(hx+62,y-12);g.stroke();g.fillStyle='#ffd27a';g.fillRect(hx+52,y-12,20,24);
  g.restore();
  g.fillStyle='rgba(214,232,210,.4)';for(let i=0;i<40;i++){g.fillRect(mod(i*97-t*(8+i%5*4),W),mod(i*61+t*(6+i%4*3),470),3,3)}
  const vg=g.createRadialGradient(W/2,H/2,180,W/2,H/2,640);vg.addColorStop(0,'rgba(0,0,0,0)');vg.addColorStop(1,'rgba(0,0,0,.8)');g.fillStyle=vg;g.fillRect(0,0,W,H);
  g.fillStyle='#cfdcc8';g.textAlign='left';g.font='30px Georgia,serif';g.fillText('Lantern Walk',34,52);g.font='20px Georgia,serif';g.fillText('Chapter 2 · The Attic',34,82)}
function drawScreen(g){ // 工作中：雲端主控台示意圖（沒有真實資料）；閒置：電玩畫面
  if(S.status==='idle')return drawGame(g);
  const f='Huninn,"PingFang TC","Microsoft JhengHei",sans-serif',t=S.now,busy=S.status==='working';
  const rr=(x,y,w,h,r,fill,line)=>{g.beginPath();g.roundRect(x,y,w,h,r);if(fill){g.fillStyle=fill;g.fill()}if(line){g.strokeStyle=line;g.lineWidth=3;g.stroke()}};
  const txt=(s,x,y,z,c,al='left')=>{g.font=z+'px '+f;g.fillStyle=c;g.textAlign=al;g.fillText(s,x,y)};
  g.fillStyle='#f2f4f6';g.fillRect(0,0,1024,576);g.fillStyle='#1b2a3a';g.fillRect(0,0,1024,70);
  [0,1,2].forEach(i=>[0,1,2].forEach(j=>{g.fillStyle='#fff';g.fillRect(22+i*13,22+j*13,8,8)}));txt('Cloud Console',80,47,34,'#fff');
  rr(330,16,360,40,8,'#31445a');txt('Search services',350,45,24,'#aab9c8');txt('ap-northeast-1',1000,45,24,'#ffa23c','right');
  g.fillStyle='#fff';g.fillRect(0,70,190,506);['EC2','S3','RDS','Lambda','VPC','CloudWatch'].forEach((s,i)=>{rr(18,92+i*64,22,22,5,i===0?'#ff9422':'#8aa0b4');txt(s,54,112+i*64,27,'#22303d')});
  rr(206,86,802,372,14,'#fff','#d4dce3');txt('Architecture',228,126,28,'#22303d');
  rr(520,104,336,336,14,null,'#2f8f6b');txt('VPC',536,134,22,'#2f8f6b');
  const box=(x,y,w,name,c)=>{rr(x,y,w,66,10,'#fff',c);rr(x+10,y+17,32,32,7,c);txt(name,x+50,y+43,24,'#22303d')};
  const P=[[[318,268],[356,268]],[[490,268],[540,268]],[[636,252],[680,192]],[[636,284],[680,344]],[[756,230],[756,306]],[[424,302],[424,362]]];
  g.strokeStyle='#7a8b9b';g.lineWidth=4;P.forEach(([p,q])=>{g.beginPath();g.moveTo(...p);g.lineTo(...q);g.stroke()});
  box(214,235,120,'Users','#5b6b7b');box(356,235,134,'CDN','#2b7bd1');box(540,235,96,'ALB','#2b7bd1');
  box(680,164,152,'EC2 A','#e8812f');box(680,306,152,'EC2 B','#e8812f');box(356,362,134,'S3','#3f9270');
  rr(866,235,128,66,10,'#fff','#2b7bd1');rr(876,252,30,32,7,'#2b7bd1');txt('RDS',914,278,24,'#22303d');
  g.strokeStyle='#7a8b9b';g.lineWidth=4;[[[832,197],[880,235]],[[832,339],[880,301]]].forEach(([p,q])=>{g.beginPath();g.moveTo(...p);g.lineTo(...q);g.stroke()});
  if(busy)P.forEach(([p,q],i)=>{const u=(t*.9+i*.23)%1;g.fillStyle='#ff9422';g.beginPath();g.arc(lerp(p[0],q[0],u),lerp(p[1],q[1],u),8,0,7);g.fill()});
  rr(206,470,392,92,14,'#fff','#d4dce3');txt('CPU utilization',224,500,22,'#5b6b7b');g.strokeStyle='#2b7bd1';g.lineWidth=4;g.beginPath();for(let i=0;i<=36;i++){const y=532-(busy?22:9)*Math.abs(Math.sin(i*.45+(busy?t*3:0))*Math.sin(i*.17+1));i?g.lineTo(224+i*10,y+12):g.moveTo(224,y+12)}g.stroke();
  rr(616,470,392,92,14,'#fff','#d4dce3');const st={idle:['#3f9270','All healthy'],working:['#e8812f','Processing…'],waiting:['#d9a400','Needs approval'],done:['#3f9270','Done']}[S.status];
  g.fillStyle=st[0];g.beginPath();g.arc(652,516,busy&&Math.sin(t*6)<0?11:15,0,7);g.fill();txt(st[1],684,527,32,'#22303d')}
const stairMat=M(WOOD),poleMat=M(DARKWOOD);
{ // 一樓的旋轉樓梯
  const g=group(room,STAIR.x,0,STAIR.z);cyl(g,.09,.09,5.1,poleMat,0,2.55,0);
  for(let i=0;i<14;i++){const an=i/14*2*PI*1.25+.25,y=.3+i*.33,s=group(g,0,y,0);s.rotation.y=-an;box(s,.92,.09,.38,stairMat,.52,0,0,.04);cyl(s,.022,.022,.62,poleMat,.94,.34,0)}
  tube(g,Array.from({length:29},(_,i)=>{const u=i/28*13,an=u/14*2*PI*1.25+.25;return[Math.cos(an)*.94,.95+u*.33,Math.sin(an)*.94]}),.035,'#8a5630');
  hit(g,2,4.6,2,0,2.3,0,'stairs')}
{ // 樓板
  box(up,10.9,.55,10.9,'#b97f4d',0,-.31,0,.22);fl2=add(up,new T.PlaneGeometry(10.3,10.3),new T.MeshStandardMaterial({map:wood,roughness:.75}),0,-.028,0,false);fl2.rotation.x=-PI/2}
const UB=makeWall(10,0,null,up),UA=makeWall(10,0,null,up);
UB.w.position.set(0,0,-5);walls[2].n=V(0,0,1);UA.w.position.set(-5,0,0);UA.w.rotation.y=PI/2;walls[3].n=V(1,0,0);
box(up,.34,5.3,.34,WALL,-5.16,2.65,-5.16,.02);
{ // 大窗戶（跟一樓同一片天空）
  const g=group(UA.deco,.2,3.1,0);const m=add(g,new T.PlaneGeometry(3.9,2.7),new T.MeshBasicMaterial({map:skyCv,toneMapped:false}),0,0,.09,false);m.receiveShadow=false;
  [[4.1,.14,0,1.4],[4.1,.14,0,-1.4],[.14,2.9,2,0],[.14,2.9,-2,0],[.08,2.7,0,0]].forEach(q=>box(g,q[0],q[1],.16,TRIM,q[2],q[3],.12,.03))}
{ // 樓梯口與欄杆
  const g=group(up,STAIR.x,0,STAIR.z);const h=add(g,new T.CircleGeometry(1,40),new T.MeshBasicMaterial({color:'#2b1b12'}),0,-.012,0,false);h.rotation.x=-PI/2;h.receiveShadow=false;
  cyl(g,.09,.09,1.25,poleMat,0,.62,0);sph(g,.13,.13,.13,'#e9b44c',0,1.3,0);
  const R=1.02,an=[];for(let i=0;i<=10;i++)an.push(.75+i*(2*PI-1.5)/10);an.forEach(v=>cyl(g,.03,.03,.75,poleMat,Math.cos(v)*R,.38,Math.sin(v)*R));
  tube(g,Array.from({length:40},(_,i)=>{const v=.75+i/39*(2*PI-1.5);return[Math.cos(v)*R,.76,Math.sin(v)*R]}),.045,'#8a5630');
  hit(g,2,1,2,0,.4,0,'stairs')}
{ // 工作桌：大螢幕、鍵盤、滑鼠
  const d=group(up,1.7,0,-4.3),DT=1.12;box(d,4.7,.11,2.0,'#c98a52',0,DT-.055,.4,.04);[-2.2,2.2].forEach(x=>box(d,.11,DT-.1,1.8,WOOD,x,(DT-.1)/2,.4,.03));
  box(d,.9,.05,.4,GRAPH,.2,DT+.025,-.36,.02);box(d,.16,.85,.08,GRAPH,.2,DT+.42,-.5,.02);
  box(d,4.5,2.6,.1,'#22303a',.2,3.3,-.45,.06);
  scrTx=tex(1024,576,drawScreen);const m=add(d,new T.PlaneGeometry(4.34,2.441),new T.MeshBasicMaterial({map:scrTx,toneMapped:false}),.2,3.3,-.396,false);m.receiveShadow=false;
  // 電競配備：RGB 機械鍵盤、電競滑鼠、掛在支架上的耳麥（燈色只走橘～青，不含紫）
  const neon=()=>{const m=new T.MeshBasicMaterial({toneMapped:false});m.color.setHSL(.08+.47*(rgbGlow.length%10)/9,.95,.56);rgbGlow.push(m);return m};
  box(d,2.78,.012,1.0,'#24313b',.23,DT+.006,.89,.005);box(d,2.7,.004,.012,neon(),.23,DT+.013,1.36,.002);
  const kb=group(d,.2,DT+.012,.95);box(kb,1.46,.06,.52,'#1b242c',0,.03,0,.025);
  for(let c=0;c<14;c++)box(kb,.1,.008,.46,neon(),-.65+c*.1,.063,-.005,.003);
  box(kb,1.34,.022,.014,neon(),0,.034,.264,.005);
  const KC='#3a4854',HI='#e8812f';
  for(let r=0;r<4;r++)for(let c=0;c<14;c++){const hot=(r===0&&c===0)||(r===1&&c===2)||(r===2&&c>=1&&c<=3);box(kb,.074,.038,.066,hot?HI:KC,-.65+c*.1,.086,-.19+r*.09,.012)}
  [[0,1],[1,1],[2,1],[9,1],[10,1]].forEach(([c])=>box(kb,.074,.038,.066,KC,-.65+c*.1,.086,.17,.012));
  box(kb,.57,.038,.066,KC,-.1,.086,.17,.012);[11,12,13].forEach(c=>box(kb,.074,.038,.066,'#3d7f78',-.65+c*.1,.086,.17,.012));
  const ms=group(d,1.28,DT+.012,.96);sph(ms,.095,.06,.15,'#27333d',0,.045,0);box(ms,.016,.012,.2,neon(),0,.108,0,.004);box(ms,.03,.03,.05,HI,0,.102,-.07,.01);
  const hs=group(d,1.92,DT,.42);hs.rotation.y=.6;hs.scale.setScalar(1.12);const SH='#eef4f5';
  cyl(hs,.2,.23,.04,'#27333d',0,.02,0);const ring=add(hs,new T.TorusGeometry(.17,.012,8,36),neon(),0,.043,0,false);ring.rotation.x=PI/2;
  cyl(hs,.028,.028,.8,'#8d9aa3',0,.43,0);box(hs,.2,.04,.14,SH,0,.83,0,.015);
  add(hs,new T.TorusGeometry(.29,.042,12,40,PI),M(SH),0,.6,0);add(hs,new T.TorusGeometry(.29,.02,8,24,PI*.5),M(HI),0,.643,0).rotation.z=PI*.25;
  [-1,1].forEach(k=>{box(hs,.05,.12,.06,'#8d9aa3',k*.29,.56,0,.015);
    const cup=cyl(hs,.16,.16,.11,SH,k*.29,.45,0);cup.rotation.z=PI/2;const pad=cyl(hs,.135,.135,.07,HI,k*.21,.45,0);pad.rotation.z=PI/2;
    const led=add(hs,new T.TorusGeometry(.1,.016,8,30),neon(),k*.352,.45,0,false);led.rotation.y=PI/2;const cap=cyl(hs,.055,.055,.02,HI,k*.352,.45,0);cap.rotation.z=PI/2});
  const boom=box(hs,.03,.03,.3,SH,.31,.36,.17,.012);boom.rotation.x=.45;sph(hs,.042,.042,.055,SH,.31,.29,.32);sph(hs,.018,.018,.018,neon(),.31,.29,.375);
  { // 快捷鍵盤：3×4 彩色按鍵
    const g=group(d,-.9,DT+.012,.78);g.rotation.y=.12;box(g,.44,.07,.36,'#1b242c',0,.035,0,.025);
    ['#e8812f','#35c2c9','#5fd08a','#f2c14e','#35c2c9','#eef4f5','#e8812f','#5fd08a','#f2c14e','#5fd08a','#35c2c9','#e8812f'].forEach((c,i)=>box(g,.075,.025,.075,new T.MeshBasicMaterial({color:c,toneMapped:false}),-.147+(i%4)*.098,.078,-.098+Math.floor(i/4)*.098,.012))}
  { // 手機立在無線充電盤上
    const g=group(d,-1.55,DT,.85);g.rotation.y=.5;cyl(g,.19,.2,.035,'#eef4f5',0,.018,0);const r=add(g,new T.TorusGeometry(.15,.011,8,36),neon(),0,.038,0,false);r.rotation.x=PI/2;
    const ph=group(g,0,.04,0);ph.rotation.x=-.28;box(ph,.27,.5,.035,'#1b242c',0,.25,0,.015);box(ph,.23,.44,.006,new T.MeshBasicMaterial({color:'#123a46',toneMapped:false}),0,.25,.02,.002);
    [['#35c2c9',.14,.36],['#5fd08a',.17,.29],['#f2c14e',.1,.22]].forEach(([c,w,y])=>box(ph,w,.035,.004,new T.MeshBasicMaterial({color:c,toneMapped:false}),(w-.17)/2,y,.025,.002))}
  { // 小型空拍機，飄在桌面上方
    box(d,.3,.014,.3,'#27333d',-1.75,DT+.007,.05,.006);const g=group(d,-1.75,DT+.4,.05);deskDrone=g;sph(g,.12,.065,.12,'#eef4f5',0,0,0);sph(g,.04,.04,.04,'#27333d',.05,-.01,.1);
    [-1,1].forEach(x=>[-1,1].forEach(z=>{const a=box(g,.26,.022,.03,'#27333d',x*.11,0,z*.11,.008);a.rotation.y=-x*z*PI/4;cyl(g,.025,.025,.05,'#e8812f',x*.2,.01,z*.2);
      cyl(g,.11,.11,.006,new T.MeshBasicMaterial({color:'#bfe9ee',transparent:true,opacity:.45,depthWrite:false}),x*.2,.045,z*.2)}))}
  { // 桌上時鐘：顯示現在時間
    const g=group(d,-.68,DT,-.05);g.rotation.y=.12;box(g,.62,.3,.14,'#1b242c',0,.17,0,.04);box(g,.5,.025,.1,'#8d9aa3',0,.012,0,.008);
    deskClock=tex(256,112,q=>{});add(g,new T.PlaneGeometry(.54,.236),new T.MeshBasicMaterial({map:deskClock,toneMapped:false}),0,.17,.072,false)}
  mug(d,1.86,DT,1.12,'#d9693b',-.6);
  const gl=new T.PointLight('#cfe8ff',.7,4,1.6);gl.position.set(0,2.2,.7);d.add(gl);hit(d,4.7,4.4,2,0,2.3,.4,'desk')}
{ // 電腦椅：高背、頭枕、扶手、五爪滾輪
  const c=group(up,1.9,0,-2.22),CH='#2f4a52',AC='#e8812f';
  cyl(c,.09,.11,.36,GRAPH,0,.34,0);for(let i=0;i<5;i++){const v=i/5*2*PI+.3,l=box(c,.62,.07,.1,GRAPH,Math.cos(v)*.31,.14,Math.sin(v)*.31,.03);l.rotation.y=-v;sph(c,.08,.08,.08,GRAPH,Math.cos(v)*.62,.08,Math.sin(v)*.62)}
  box(c,1.16,.16,1.0,CH,0,.6,0,.08);box(c,1.0,.06,.84,AC,0,.69,0,.03);
  [-.66,.66].forEach(x=>{box(c,.08,.42,.08,GRAPH,x,.8,.1,.03);box(c,.17,.09,.62,CH,x,1.04,.02,.04)});
  box(c,.16,.75,.09,GRAPH,0,.95,.72,.03);box(c,.16,.09,.3,GRAPH,0,.6,.6,.03);
  const bk=group(c,0,1.2,.72);bk.rotation.x=.1;box(bk,1.02,1.3,.15,CH,0,.6,0,.2);box(bk,.16,1.04,.03,AC,-.28,.6,.085,.01);box(bk,.16,1.04,.03,AC,.28,.6,.085,.01);
  box(bk,.1,.2,.07,GRAPH,0,1.3,0,.02);box(bk,.66,.3,.17,CH,0,1.5,0,.11)}
{ // 觀星角：懶骨頭、望遠鏡、地毯、立燈
  // 黑白毛絨造型地毯（自繪圖樣）：一層層描邊圍著手寫字 keep the wonder
  // 毛邊：把像素隨機打散一點，讓每條邊都像剪絨
  const rnd01=n=>{const v=Math.sin(n*127.1)*43758.5453;return v-Math.floor(v)};
  const fuzz=(q,w,h)=>{const src=q.getImageData(0,0,w,h),out=q.createImageData(w,h),S32=new Uint32Array(src.data.buffer),O32=new Uint32Array(out.data.buffer);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){const c=(x>>1)+(y>>1)*w,sx=Math.min(w-1,Math.max(0,x+Math.round((rnd01(c)-.5)*13))),sy=Math.min(h-1,Math.max(0,y+Math.round((rnd01(c+.5)-.5)*13)));O32[y*w+x]=S32[sy*w+sx]}
    q.putImageData(out,0,0)};
  const rugTex=tex(1024,860,q=>{q.lineCap=q.lineJoin='round';const INK='#17161a',WOOL='#f6f0e2';
    // 小朋友手寫的正楷：一筆一畫分開寫，大小、高低、歪斜都不一樣（基線 y=0，小寫高度 1）
    const G={k:[.74,[[.04,-1.85],[-.02,-.9],[.08,.02]],[[.72,-1.12],[.38,-.7],[.08,-.48]],[[.3,-.62],[.54,-.32],[.76,.04]]],
      e:[.86,[[.08,-.5],[.45,-.55],[.82,-.6],[.7,-1.02],[.34,-1.1],[.06,-.78],[.04,-.34],[.28,0],[.64,.02],[.84,-.2]]],
      p:[.84,[[.08,-1.06],[.03,-.2],[.1,.82]],[[.07,-.82],[.42,-1.12],[.8,-.9],[.82,-.44],[.52,-.08],[.08,-.18]]],
      t:[.7,[[.34,-1.6],[.28,-.8],[.34,-.16],[.56,.02],[.74,-.1]],[[0,-1.06],[.34,-1.02],[.74,-1.1]]],
      h:[.78,[[.08,-1.88],[.02,-.9],[.08,.04]],[[.08,-.62],[.36,-1.04],[.68,-.9],[.72,-.4],[.7,.02]]],
      w:[1.2,[[0,-1.06],[.28,.02]],[[.28,.02],[.6,-.82]],[[.6,-.82],[.9,.04]],[[.9,.04],[1.2,-1.1]]],
      o:[.92,[[.5,-1.08],[.14,-.94],[0,-.52],[.16,-.08],[.52,.04],[.84,-.2],[.9,-.66],[.7,-1.02],[.36,-1.06]]],
      n:[.8,[[.06,-1.05],[.02,-.5],[.07,.03]],[[.08,-.66],[.38,-1.04],[.68,-.9],[.73,-.4],[.72,.02]]],
      d:[.86,[[.7,-.82],[.38,-1.08],[.08,-.84],[.04,-.34],[.3,.02],[.72,-.24]],[[.78,-1.86],[.73,-.9],[.78,.03]]],
      r:[.7,[[.08,-1.04],[.04,-.5],[.09,.04]],[[.08,-.62],[.32,-.98],[.72,-.96]]]};
    const strokes=[];
    [['keep the',500,470,100,-.05],['wonder',518,718,110,.03]].forEach(([s,cx,cy,u,rot],ln)=>{const W=[...s].reduce((n,c)=>n+(G[c]?G[c][0]+.3:.45),-.3)*u;let x=-W/2;
      [...s].forEach((c,n)=>{if(!G[c]){x+=.45*u;return}const[w,...ss]=G[c],h=n*7+ln*13,dy=(rnd01(h)-.5)*.34*u,sc=.9+rnd01(h+1)*.24,tl=(rnd01(h+2)-.5)*.34,x0=x;
        ss.forEach((pts,m)=>strokes.push(pts.map(([px,py],k)=>{const q0=(px-w/2)*u*sc+(rnd01(h+m*11+k)-.5)*.08*u,q1=(py+.5)*u*sc+(rnd01(h+m*17+k+5)-.5)*.08*u,
          lx=x0+w*u/2+q0*Math.cos(tl)-q1*Math.sin(tl),ly=-.5*u+dy+q0*Math.sin(tl)+q1*Math.cos(tl);return[cx+lx*Math.cos(rot)-ly*Math.sin(rot),cy+lx*Math.sin(rot)+ly*Math.cos(rot)]})));x+=(w+.3)*u})});
    const trace=(P,ox=0,oy=0)=>{q.beginPath();q.moveTo(P[0][0]+ox,P[0][1]+oy);for(let i=0;i<P.length-1;i++){const a=P[i-1]||P[i],b=P[i],c=P[i+1],d=P[i+2]||c;q.bezierCurveTo(b[0]+(c[0]-a[0])/6+ox,b[1]+(c[1]-a[1])/6+oy,c[0]-(d[0]-b[0])/6+ox,c[1]-(d[1]-b[1])/6+oy,c[0]+ox,c[1]+oy)}q.stroke()};
    [[150,WOOL],[118,INK],[80,WOOL],[50,INK]].forEach(([w,c])=>{q.strokeStyle=q.fillStyle=c;q.lineWidth=w;strokes.forEach(P=>trace(P));q.beginPath();q.roundRect(250,370,520,340,90);q.stroke();q.fill();q.beginPath();q.ellipse(625,240,250,135,0,0,7);q.stroke();q.fill()});
    q.strokeStyle=WOOL;q.lineWidth=28;strokes.forEach(P=>trace(P));
    fuzz(q,1024,860);
    q.globalCompositeOperation='source-atop';for(let n=0;n<5200;n++){q.fillStyle=n%2?'rgba(255,255,255,.13)':'rgba(0,0,0,.13)';q.fillRect(n*293%1024,(n*167+n%13*31)%860,3,5)}q.globalCompositeOperation='source-over'});
  const rug=add(up,new T.PlaneGeometry(4.3,3.61),new T.MeshStandardMaterial({map:rugTex,transparent:true,alphaTest:.5,roughness:1}),-.75,.012,3.41,false);rug.rotation.set(-PI/2,0,PI/4);
  // 絨毛厚度：往上疊幾層，越上層留下的毛越少
  const piles=[.55,.34,.18].map((keep,n)=>{const t=tex(1024,860,q=>{q.drawImage(rugTex.image,0,0);const im=q.getImageData(0,0,1024,860),d=im.data;for(let y=0;y<860;y++)for(let x=0;x<1024;x++)if(rnd01((x>>2)+(y>>2)*257+n*9.7)>keep)d[(y*1024+x)*4+3]=0;q.putImageData(im,0,0)});
    const m=add(up,rug.geometry,new T.MeshStandardMaterial({map:t,alphaTest:.5,roughness:1}),rug.position.x,.012+(n+1)*.016,rug.position.z,false);m.rotation.copy(rug.rotation);return t});
  const b=group(up,-1.3,0,2.0);sph(b,.95,.34,.95,'#d9773f',0,.26,0);sph(b,.62,.55,.34,'#d9773f',.55,.55,.15).rotation.y=-1.25;hit(b,2,1.6,2,0,.6,0,'stars');
  const tp=group(up,-3.5,0,.1);[0,1,2].forEach(i=>{const v=i/3*2*PI+.4;tube(tp,[[0,1.35,0],[Math.cos(v)*.55,0,Math.sin(v)*.55]],.035,'#8a5630')});
  const sc=group(tp,0,1.5,0);sc.rotation.set(0,.25,.6);const c1=cyl(sc,.17,.13,1.35,'#c9a14a',-.15,0,0,{metalness:.35,roughness:.4});c1.rotation.z=PI/2;const c2=cyl(sc,.08,.08,.35,'#5b4327',.65,0,0);c2.rotation.z=PI/2;hit(tp,1.4,2.2,1.4,0,1.1,0,'stars');
  const l=group(up,-4.45,0,-3.45);cyl(l,.3,.34,.08,DARKWOOD,0,.04,0);cyl(l,.035,.035,1.9,DARKWOOD,0,1,0);sph(l,.3,.3,.3,bulbMat,0,2.1,0);addGlow(l,0,2.1,0,1.8);
  const pl=new T.PointLight('#ffc27a',1.4,9,1.6);pl.position.set(0,2.3,0);l.add(pl)}
{ // 軟木備忘板：採購清單、帳單、明信片（內容都是虛構的）
  const g=group(UB.deco,-1.75,3.5,.06);box(g,2.9,2.1,.08,DARKWOOD,0,0,0,.04);
  const wt=tex(896,640,q=>{q.fillStyle='#c9955f';q.fillRect(0,0,896,640);for(let i=0;i<900;i++){q.fillStyle=i%2?'rgba(120,78,42,.25)':'rgba(240,208,160,.3)';q.fillRect(i*137%896,i*89%640,4,3)}
    const card=(x,y,w,h,rot,c,draw)=>{q.save();q.translate(x+w/2,y+h/2);q.rotate(rot);q.shadowColor='rgba(40,24,10,.35)';q.shadowBlur=10;q.shadowOffsetY=5;q.fillStyle=c;q.fillRect(-w/2,-h/2,w,h);q.shadowColor='transparent';q.translate(-w/2,-h/2);draw();q.fillStyle='#c4352b';q.beginPath();q.arc(w/2,14,11,0,7);q.fill();q.restore()};
    const T_=(s,x,y,px,c='#22303d',b='')=>{q.fillStyle=c;q.font=b+' '+px+'px "Comic Sans MS","Chalkboard SE",cursive,sans-serif';q.textAlign='left';q.fillText(s,x,y)};
    card(34,34,270,330,-.03,'#fffdf4',()=>{T_('Shopping List',28,68,36,'#22303d','bold');['Coffee beans','Oat milk','Fish food','Eggs','Cookies','Toothpaste'].forEach((s,i)=>{const y=118+i*38;q.strokeStyle='#8a96a0';q.lineWidth=3;q.strokeRect(28,y-22,22,22);if(i<2){q.strokeStyle='#3f9270';q.beginPath();q.moveTo(31,y-12);q.lineTo(38,y-4);q.lineTo(52,y-24);q.stroke()}T_(s,64,y,28)})});
    card(330,26,250,215,.035,'#ffffff',()=>{q.fillStyle='#2b5d8a';q.fillRect(0,32,250,46);T_('ELECTRIC BILL',20,66,27,'#fff','bold');T_('Amount  $ 860',20,118,28);T_('Due  Jan 15',20,160,30,'#c4352b','bold');q.fillStyle='#d4dce3';q.fillRect(20,180,200,7)});
    card(610,44,250,190,-.04,'#ffffff',()=>{q.fillStyle='#8fd0ee';q.fillRect(12,28,226,120);q.fillStyle='#fff';q.beginPath();q.moveTo(55,135);q.lineTo(120,52);q.lineTo(185,135);q.fill();q.fillStyle='#4f7f9e';q.beginPath();q.moveTo(92,88);q.lineTo(120,52);q.lineTo(148,88);q.lineTo(132,80);q.lineTo(120,92);q.lineTo(106,80);q.closePath();q.fill();q.fillStyle='#e8553a';q.beginPath();q.arc(206,56,17,0,7);q.fill();q.fillStyle='#6fa08e';q.fillRect(12,130,226,18);T_('Hello from Japan!',24,177,25,'#22303d','bold')});
    card(330,268,200,190,-.05,'#ffd86b',()=>{T_('Call Mom',24,82,36,'#22303d','bold');T_('Sunday :)',26,134,32)});
    card(562,262,290,200,.03,'#ffffff',()=>{q.fillStyle='#f7b77a';q.fillRect(12,28,266,130);q.fillStyle='#3b4a5a';q.fillRect(150,58,34,100);q.fillRect(144,48,46,14);q.beginPath();q.moveTo(150,48);q.lineTo(167,26+6);q.lineTo(184,48);q.fill();q.fillStyle='#fff6e4';q.beginPath();q.arc(167,76,11,0,7);q.fill();q.fillStyle='#3b4a5a';[[24,112],[62,126],[102,104],[206,118],[240,108]].forEach(([x,y])=>q.fillRect(x,y,34,158-y));T_('Greetings from London',22,187,24,'#22303d','bold')});
    card(44,400,250,200,.04,'#ffffff',()=>{q.fillStyle='#3f9270';q.fillRect(0,32,250,44);T_('WATER BILL',44,65,28,'#fff','bold');T_('Amount  $ 215',22,120,28);T_('Pay by Jan 20',22,162,28,'#c4352b','bold')});
    card(330,478,200,140,.05,'#a9d4f5',()=>{T_('Dentist',30,62,34,'#22303d','bold');T_('Jan 8, 3 pm',24,108,28)});
    card(590,490,240,125,-.04,'#a8dcc4',()=>{T_('Return library',20,58,30,'#22303d','bold');T_('books!',20,100,30,'#22303d','bold')})});
  const m=add(g,new T.PlaneGeometry(2.74,1.957),new T.MeshBasicMaterial({map:wt,color:'#e8e6e0'}),0,0,.05,false);m.receiveShadow=false;hit(g,2.9,2.1,.3,0,0,0,'board')}
{ // 咖啡吧
  const g=group(up,-3.15,0,-4.5);box(g,2.2,1.0,.8,WOOD,0,.5,0,.05);[-.53,.53].forEach(x=>{box(g,.98,.78,.04,'#c98a52',x,.5,.41,.02);sph(g,.045,.045,.045,GRAPH,x>0?x-.36:x+.36,.55,.45)});box(g,2.3,.08,.88,DARKWOOD,0,1.04,0,.02);
  stackMug(g,.62,1.08,.14,'#fbfaf6',.55);stackMug(g,.98,1.08,-.02,'#f3cda0',.35);
  espresso(group(g,-.3,1.08,.04))}
function mug(p,x,y,z,c,ry){ // 有杯耳、碟子和咖啡的陶瓷杯
  const g=group(p,x,y,z),o={roughness:.18,metalness:.05};g.rotation.y=ry;
  lathe(g,[[0,0],[.14,0],[.165,.028],[.15,.032],[.1,.016],[0,.016]],'#fbf6ea',0,0,0);
  lathe(g,[[0,.018],[.062,.018],[.092,.05],[.108,.175],[.098,.18],[.082,.06],[0,.055]],c,0,0,0);
  const h=add(g,new T.TorusGeometry(.047,.014,10,24,PI*1.35),M(c,o),.105,.108,0);h.rotation.z=-PI*.68;
  cyl(g,.092,.092,.008,'#5a3420',0,.152,0,o)}
function stackMug(p,x,y,z,c,ry){ // 復古奶玻璃疊疊杯，原創的狐狸圖案
  const g=group(p,x,y,z),o={roughness:.14,metalness:.04};g.rotation.y=ry;g.scale.setScalar(1.15);
  cyl(g,.098,.098,.07,c,0,.035,0,o);cyl(g,.122,.122,.2,c,0,.17,0,o);cyl(g,.109,.109,.006,'#5a3420',0,.272,0,o);
  const rim=add(g,new T.TorusGeometry(.116,.008,8,40),M(c,o),0,.272,0);rim.rotation.x=PI/2;
  tube(g,[[.11,.245,0],[.185,.245,0],[.225,.19,0],[.19,.125,0],[.11,.11,0]],.022,c,o);
  const lb=tex(384,256,q=>{q.fillStyle=c;q.fillRect(0,0,384,256);q.fillStyle='#c4302b';q.textAlign='center';
    q.beginPath();q.moveTo(132,30);q.lineTo(168,62);q.lineTo(216,62);q.lineTo(252,30);q.lineTo(250,100);q.lineTo(192,152);q.lineTo(134,100);q.closePath();q.fill();
    q.fillStyle=c;[[166,92],[218,92]].forEach(([u,v])=>{q.beginPath();q.arc(u,v,8,0,7);q.fill()});q.beginPath();q.arc(192,126,9,0,7);q.fill();
    q.fillStyle='#c4302b';q.font='bold 46px sans-serif';q.fillText('aMUSE Den',192,200);q.font='22px sans-serif';q.fillText('slow mornings',192,234)});
  add(g,new T.CylinderGeometry(.1232,.1232,.19,32,1,true,-1.05,2.1),new T.MeshStandardMaterial({map:lb,roughness:.14}),0,.17,0,false)}
function espresso(g){ // 半自動義式咖啡機：豆槽、壓力錶、雙沖煮頭、蒸氣棒、滴水盤
  const BK='#3d4045',ST={metalness:.75,roughness:.3},SL='#c9ced2',DK='#17181a';
  box(g,1.34,.17,.78,BK,0,.085,0,.04);box(g,1.1,.012,.4,SL,0,.174,.14,.004,ST);for(let i=0;i<17;i++)box(g,.026,.008,.34,DK,-.48+i*.06,.184,.14,.003);
  box(g,1.2,.62,.3,SL,0,.47,-.2,.02,ST);[-.63,.63].forEach(x=>box(g,.09,.64,.66,BK,x,.48,-.04,.03));
  box(g,1.34,.46,.74,BK,0,1.02,-.02,.06);
  const pn=tex(768,240,q=>{q.fillStyle='#3d4045';q.fillRect(0,0,768,240);const ring=(x,y,R,f,s)=>{q.beginPath();q.arc(x,y,R,0,7);q.fillStyle=f;q.fill();q.lineWidth=6;q.strokeStyle=s;q.stroke()};
    [70,150,230,538,618,698].forEach((x,i)=>{ring(x,105,30,'#3a3d41','#c9ced2');q.strokeStyle='#eef2f4';q.lineWidth=4;q.beginPath();if(i===0){q.arc(x,107,13,-1.1,4.25);q.moveTo(x,88);q.lineTo(x,104)}else if(i<3){q.ellipse(x,105,9,14,.6,0,7);q.moveTo(x-7,113);q.lineTo(x+7,97)}else{q.rect(x-13,98,21,16);q.moveTo(x+8,101);q.arc(x+8,106,6,-1.6,1.6)}q.stroke()});
    ring(384,105,82,'#f6f4ee','#d7dbde');q.strokeStyle='#22303d';q.lineWidth=3;for(let i=0;i<=20;i++){const v=2.35+i*.236;q.beginPath();q.moveTo(384+Math.cos(v)*62,105+Math.sin(v)*62);q.lineTo(384+Math.cos(v)*74,105+Math.sin(v)*74);q.stroke()}
    q.strokeStyle='#e8812f';q.lineWidth=10;q.beginPath();q.arc(384,105,54,4.1,5.4);q.stroke();q.strokeStyle='#c4352b';q.lineWidth=6;q.beginPath();q.moveTo(384,105);q.lineTo(408,58);q.stroke();ring(384,105,8,'#22303d','#22303d');q.fillStyle='#22303d';q.font='22px sans-serif';q.textAlign='center';q.fillText('bar',384,155);
    q.fillStyle='#d5dadd';q.font='24px sans-serif';[[150,'研磨'],[618,'蒸氣 / 熱水']].forEach(([x,s])=>{ring(x,172,7,'#f4a340','#2e3033');q.fillStyle='#d5dadd';q.fillText(s,x,212)})});
  const f=add(g,new T.PlaneGeometry(1.22,.381),new T.MeshStandardMaterial({map:pn,roughness:.55}),0,1.02,.352,false);f.receiveShadow=false;
  [-.3,.3].forEach(x=>{cyl(g,.15,.15,.09,SL,x,.75,.12,ST);cyl(g,.135,.135,.03,DK,x,.695,.12)});
  [-.07,.07].forEach(x=>box(g,.045,.17,.16,DK,-.3+x,.61,.12,.015));
  cyl(g,.125,.1,.09,SL,.3,.635,.12,ST);[-.045,.045].forEach(x=>cyl(g,.022,.014,.08,SL,.3+x,.555,.14,ST));
  const h=cyl(g,.042,.052,.36,DK,.36,.635,.4);h.rotation.set(PI/2,0,-.28);sph(g,.052,.052,.052,SL,.41,.635,.575,ST);
  tube(g,[[.53,.82,.14],[.56,.62,.28],[.55,.34,.3]],.022,SL);sph(g,.035,.04,.035,SL,.55,.33,.3,ST);sph(g,.055,.055,.055,DK,.53,.8,.16);
  const kn=cyl(g,.11,.11,.09,DK,.72,1.05,0);kn.rotation.z=PI/2;const kr=cyl(g,.06,.06,.1,SL,.725,1.05,0,ST);kr.rotation.z=PI/2;
  cyl(g,.25,.25,.07,DK,-.36,1.285,-.06);for(let i=0;i<34;i++){const v=i*2.4,q=.165*Math.sqrt((i%17)/17);sph(g,.036,.027,.047,'#6b3f22',-.36+Math.cos(v)*q,1.34+(i>16?.05:0),-.06+Math.sin(v)*q).rotation.y=v}
  cyl(g,.215,.215,.23,new T.MeshStandardMaterial({color:'#aebfc8',transparent:true,opacity:.3,roughness:.1,depthWrite:false}),-.36,1.43,-.06);cyl(g,.235,.235,.05,DK,-.36,1.57,-.06);
  box(g,.55,.05,.45,'#8d735c',.34,1.275,-.04,.015);cyl(g,.11,.11,.07,SL,.34,1.335,-.04,ST);cyl(g,.05,.07,.2,SL,.34,1.46,-.04,ST);sph(g,.065,.05,.065,SL,.34,1.57,-.04,ST);
  hit(g,1.7,1.9,1,0,.85,0,'coffee')}
{ // 小機櫃（指示燈）
  const g=group(up,4.55,0,-4.45);box(g,.7,2.2,.8,'#2c3a44',0,1.1,0,.05);for(let i=0;i<6;i++){box(g,.56,.24,.04,'#17232c',0,.35+i*.32,.41,.01);[0,1,2].forEach(j=>sph(g,.028,.028,.02,new T.MeshBasicMaterial({color:(i+j)%4?'#4fd18b':'#ffb23e'}),-.18+j*.1,.35+i*.32,.44))}}
{ // 小廚房料理台（閣樓右下角，正面朝外）
  const k=group(up,3.41,0,3.12),TOP=1.1,ST={metalness:.7,roughness:.3},STEEL='#c4cbd0',DK='#22262a';
  box(k,3.5,1.0,1.05,WOOD,0,.5,0,.05);[-1.3,-.43,.43,1.3].forEach(x=>{box(k,.8,.76,.04,'#c98a52',x,.5,.54,.02);box(k,.28,.04,.04,DARKWOOD,x,.8,.57,.015)});box(k,3.62,.1,1.18,'#e9e2d4',0,TOP-.05,0,.025);box(k,3.62,.26,.07,'#3d7f78',0,TOP+.12,-.56,.02);k.rotation.y=PI/2;
  // 洗手台
  box(k,.74,.02,.66,STEEL,-1.3,TOP+.01,.04,.01,ST);box(k,.58,.012,.5,'#7e8d96',-1.3,TOP+.025,.04,.008,ST);cyl(k,.035,.035,.012,DK,-1.3,TOP+.035,.04);
  tube(k,[[-1.3,TOP,-.4],[-1.3,TOP+.36,-.4],[-1.3,TOP+.46,-.27],[-1.3,TOP+.36,-.14],[-1.3,TOP+.3,-.13]],.032,STEEL,ST);[-.17,.17].forEach(d=>{cyl(k,.04,.045,.09,STEEL,-1.3+d,TOP+.045,-.4,ST);box(k,.09,.022,.022,STEEL,-1.3+d,TOP+.1,-.4,.008,ST)});
  // 小瓦斯爐與煮蛋鍋
  box(k,.74,.09,.66,DK,-.42,TOP+.045,.05,.025);const rg=add(k,new T.TorusGeometry(.19,.018,8,32),M(STEEL,ST),-.42,TOP+.1,.05);rg.rotation.x=PI/2;
  const fm=new T.MeshBasicMaterial({color:'#4fb4ff',transparent:true,opacity:.85});for(let i=0;i<10;i++){const v=i/10*2*PI,f=add(k,new T.ConeGeometry(.025,.08,8),fm,-.42+Math.cos(v)*.19,TOP+.13,.05+Math.sin(v)*.19,false);stoveFlames.push(f)}
  [-.2,.2].forEach(d=>cyl(k,.045,.045,.045,STEEL,-.42+d,TOP+.05,.39,ST).rotation.x=PI/2);
  lathe(k,[[0,0],[.25,0],[.28,.04],[.285,.25],[.3,.26],[.27,.265],[.26,.05],[0,.045]],'#d9483a',-.42,TOP+.14,.05,{roughness:.3});cyl(k,.262,.262,.012,new T.MeshStandardMaterial({color:'#a8d8e6',transparent:true,opacity:.75,roughness:.1}),-.42,TOP+.33,.05);
  [[-.09,-.05,.3],[.1,0,1.9],[-.01,.11,1]].forEach(([x,z,v])=>{const e=sph(k,.082,.105,.082,'#fdf6e8',-.42+x,TOP+.345,.05+z,{roughness:.45});e.rotation.set(PI/2.3,v,0)});
  box(k,.3,.05,.075,DK,-.04,TOP+.36,.05,.02);
  // 砧板與香蕉
  box(k,.72,.045,.5,'#d7a466',.45,TOP+.023,.22,.02);const bn=group(k,.45,TOP+.1,.24);[-.135,-.045,.045,.135].forEach((z,i)=>{const s=group(bn,0,0,z*.75);s.rotation.y=z*1.5;tube(s,[[-.24,.1,0],[-.14,.02,0],[0,-.005,0],[.14,.02,0],[.22,.085,0]],.046,'#ffd838',{roughness:.5});sph(s,.028,.028,.028,'#6b4a1c',.23,.092,0)});cyl(bn,.035,.05,.1,'#8a7a2a',-.26,.13,0).rotation.z=.6;
  // 醬油三瓶（原創標籤）
  [['#56b4e8','#ffe45c',['ABALONE','SAUCE'],'#8fd0f0'],['#9c6436','#ffe6c4',['TRUFFLE','SOY SAUCE'],'#8a5630'],['#f7bf2a','#c8321e',['SMOKED','SOY SAUCE'],'#f4d93a']].forEach(([bg,ink,nm,cap],i)=>{const b=group(k,.3+i*.28,TOP,-.3);b.scale.setScalar(1.1);
    lathe(b,[[0,0],[.11,0],[.122,.03],[.122,.34],[.1,.4],[.055,.48],[.05,.57],[0,.57]],'#2b1408',0,0,0,{roughness:.08,metalness:.15});cyl(b,.062,.062,.085,cap,0,.6,0,{roughness:.35});
    const lb=tex(512,256,q=>{q.fillStyle=bg;q.fillRect(0,0,512,256);q.fillStyle='#fff';q.fillRect(0,0,512,18);q.fillRect(0,238,512,18);q.fillStyle=ink;q.textAlign='center';q.font='bold 34px sans-serif';q.fillText('aMUSE Pantry',256,62);q.font='bold 66px sans-serif';q.fillText(nm[0],256,142,470);q.font='bold 50px sans-serif';q.fillText(nm[1],256,208,470)});
    add(b,new T.CylinderGeometry(.124,.124,.24,32,1,true,-1.35,2.7),new T.MeshStandardMaterial({map:lb,roughness:.5}),0,.19,0,false)});
  // 碗盤
  [0,1,2,3].forEach(i=>cyl(k,.21,.17,.028,i%2?'#3d7f78':'#fbf6ea',1.05,TOP+.016+i*.03,.27));[0,1].forEach(i=>lathe(k,[[0,0],[.07,0],[.15,.1],[.135,.1],[.06,.02],[0,.02]],i?'#f0b44a':'#fbf6ea',1.48,TOP+i*.05,.3));
  // 蛋白飲盒（原創包裝）
  [['CLEAR PROTEIN','Yogurt','#8fd0ee'],['CLEAR PROTEIN','Honey Lemon Tea','#e6df62'],['PROTEIN SOUP','Truffle Soup','#eeae6c']].forEach(([n,f,c],i)=>{const b=group(k,1.34+(i-1)*.03,TOP+i*.215,-.27);box(b,.72,.21,.34,c,0,.105,0,.012);
    const t=tex(512,150,q=>{q.fillStyle='#f6ecd6';q.fillRect(0,0,512,150);q.fillStyle=c;q.fillRect(392,0,120,150);q.fillStyle='#2f3020';q.textAlign='left';q.font='bold 46px sans-serif';q.fillText(n,22,66,356);q.font='32px sans-serif';q.fillText(f,22,116,356);q.fillStyle='#fffaf0';q.beginPath();q.arc(452,75,40,0,7);q.fill();q.fillStyle='#2f3020';q.textAlign='center';q.font='bold 30px sans-serif';q.fillText('x10',452,86)});
    const m=add(b,new T.PlaneGeometry(.7,.2),new T.MeshStandardMaterial({map:t,color:'#a8a8a8',emissive:'#ffffff',emissiveMap:t,emissiveIntensity:.4,roughness:.7}),0,.105,.172,false);m.receiveShadow=false});
  hit(k,3.6,1.7,1.1,0,.85,0,'kitchen')}
{ // 圓茶几與點心
  const g=group(up,-2.8,0,1.3);cyl(g,.62,.62,.08,WOOD,0,.56,0);cyl(g,.07,.07,.52,DARKWOOD,0,.28,0);cyl(g,.34,.38,.05,DARKWOOD,0,.03,0);
  cyl(g,.24,.2,.07,'#eef4f5',.12,.64,-.05);[[.06,-.08],[.18,.02],[.14,-.14]].forEach(([x,z])=>sph(g,.085,.055,.085,'#c98a3e',x,.71,z));box(g,.34,.08,.26,'#d9693b',-.25,.64,.14,.02)}
{ // 掛畫與串燈
  [[2.35,'#f0b44a'],[3.75,'#3d7f78']].forEach(([z,c])=>{const g=group(UA.deco,-z,3.3,.06);box(g,1.05,1.25,.07,DARKWOOD,0,0,0,.03);box(g,.88,1.08,.03,'#fbeccd',0,0,.045,.01);sph(g,.25,.25,.02,c,0,.12,.07);box(g,.6,.2,.02,c,0,-.3,.07,.01)});
  [[UA.deco],[UB.deco]].forEach(([w])=>{tube(w,Array.from({length:41},(_,i)=>{const x=-4.8+i*.24;return[x,4.95-Math.abs(Math.sin(i/40*PI*4))*.22,.12]}),.012,'#5b3c28');for(let i=1;i<40;i+=2){const x=-4.8+i*.24;sph(w,.055,.075,.055,bulbMat,x,4.85-Math.abs(Math.sin(i/40*PI*4))*.22,.13)}})}
function setView(v){v=v?1:0;if(v===view)return;view=v;if(cam.focus)home();room.visible=!v;up.visible=!!v;parts.forEach(p=>{p.life=0;p.s.visible=false});hideBubble();$('#bFloor').textContent=v?'下樓看看':'上閣樓';if(v){drawScreen(scrTx.g);scrTx.needsUpdate=true}}
$('#bFloor').onclick=()=>{startAudio();sfx('tap');setView(1-view)};
const shown=o=>{for(;o;o=o.parent)if(!o.visible)return false;return true};
const ray=new T.Raycaster();
function cast(e){ray.setFromCamera(new T.Vector2(e.clientX/W*2-1,1-e.clientY/H*2),camera);const l=ray.intersectObjects(hits,false).filter(h=>shown(h.object.parent)),f=l[0];if(!f)return;const s=l.find(h=>h.distance<f.distance+1.9&&/^(pet|egg|ball|cat)/.test(h.object.userData.a));return(s||f).object.userData.a} // 家具的點擊範圍較大，小東西優先
function tap(e){const a=cast(e);if(!a)return;startAudio();if(a.startsWith('pet:'))petMuse(a.slice(4));else if(a.startsWith('egg:'))findEgg(a.slice(4));else if(a==='cat')petCat();else if(a==='kitchen'){sfx('tap');closeUp(3.36,1.35,3.18);say('水煮蛋快好了',4)}else if(a==='snack'){sfx('tap');closeUp(-4.5,1.2,-3.15);say('00K Egg Roll，一天只能吃兩條',4)}else if(a==='ball')throwBall();else if(a==='rack')say(gifts.length?'這些都是大家送我的，好珍惜':'這是我的禮物架，還空空的');else if(a==='window'&&SKY.now.snow>.45)findEgg('snow');else if(a==='window'&&nK>.6&&SKY.now.cloud<.4&&SKY.now.rain<.1&&!EGG.got.has('star'))findEgg('star');else if(a==='lamp')toggleLamp();else if(a==='coffee'){sfx('tap');closeUp(-3.4,1.85,-4.45);say('我的小咖啡角。按「全景」可以回去',4)}else if(a==='board'){sfx('tap');closeUp(-1.75,3.5,-4.9);say('提醒自己：帳單記得繳',4)}else if(a==='stairs'){sfx('tap');setView(1-view)}else if(a==='desk'){if(S.status==='idle')say('有工作的時候，我會坐到這裡');else petMuse()}else{sfx('tap');go(a)}}
canvas.addEventListener('pointermove',e=>{if(!ptr.size&&e.pointerType==='mouse')canvas.classList.toggle('hot',!!cast(e))});

/* ============ 聲音（即時合成，不需音檔） ============ */
const BPM=76,BPS=BPM/60;let AC_=null,out,musicG,roomG,rainG,noiseB;
function startAudio(){unlockSong();if(AC_){if(AC_.state==='suspended'&&S.sound)AC_.resume();return}
  const X=window.AudioContext||window.webkitAudioContext;if(!X)return;AC_=new X();out=AC_.createGain();out.gain.value=S.sound?.8:0;const cp=AC_.createDynamicsCompressor();out.connect(cp).connect(AC_.destination);
  noiseB=AC_.createBuffer(1,AC_.sampleRate*2,AC_.sampleRate);const d=noiseB.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
  const loop=(type,f,q)=>{const s=AC_.createBufferSource();s.buffer=noiseB;s.loop=true;const b=AC_.createBiquadFilter();b.type=type;b.frequency.value=f;b.Q.value=q;const g=AC_.createGain();g.gain.value=0;s.connect(b).connect(g).connect(out);s.start();return g};
  roomG=loop('lowpass',320,.3);rainG=loop('bandpass',1500,.35);
  musicG=AC_.createGain();musicG.gain.value=0;const lp=AC_.createBiquadFilter();lp.type='lowpass';lp.frequency.value=2600;musicG.connect(lp).connect(out);nextT=AC_.currentTime+.1}
function tone_(f,t,d,v,type='sine',dst=out,att=.008,f2){const o=AC_.createOscillator(),g=AC_.createGain();o.type=type;o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+d);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+att);g.gain.exponentialRampToValueAtTime(.0004,t+d);o.connect(g).connect(dst);o.start(t);o.stop(t+d+.03)}
function noise_(t,d,v,type,f,dst=out,f2,att=.005){const s=AC_.createBufferSource();s.buffer=noiseB;const b=AC_.createBiquadFilter(),g=AC_.createGain();b.type=type;b.frequency.setValueAtTime(f,t);if(f2)b.frequency.exponentialRampToValueAtTime(f2,t+d);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+att);g.gain.exponentialRampToValueAtTime(.0004,t+d);s.connect(b).connect(g).connect(dst);s.start(t,rnd(1.2),d+.05)}
function sfx(n){if(!AC_||!S.sound||AC_.state!=='running')return;const t=AC_.currentTime+.005;
  ({tap(){tone_(620,t,.12,.12,'sine',out,.004,820)},hop(){tone_(300,t,.22,.12,'sine',out,.01,560)},step(){noise_(t,.07,.09,'lowpass',420)},page(){noise_(t,.32,.12,'bandpass',2400,out,4800,.1)},sip(){noise_(t,.5,.05,'bandpass',900,out,2200,.2)},
    yip(){tone_(720,t,.12,.11,'triangle',out,.01,1180);tone_(860,t+.15,.16,.11,'triangle',out,.01,1380)},bell(){[1568,2093].forEach((f,i)=>tone_(f,t+i*.11,.8,.09))},shake(){noise_(t,.09,.055,'bandpass',4200,out,2600,.02);if(Math.random()<.35)tone_(rnd(420,700),t+.08,.09,.03,'sine',out,.01,rnd(800,1100))},key(){noise_(t,.03,rnd(.012,.03),'bandpass',rnd(1800,3200))},tada(){[523,659,784,1047].forEach((f,i)=>tone_(f,t+i*.1,.5,.09,'triangle'))},snore(){noise_(t,1.1,.045,'lowpass',240,out,420,.5)},thunder(){noise_(t,2.6,.32,'lowpass',240,out,60,.12);noise_(t+.35,2.2,.2,'lowpass',160,out,50,.2)},giggle(){[0,.11,.22,.33].forEach((d,i)=>tone_(680+i%2*160,t+d,.1,.08,'triangle',out,.01,980))},purr(){for(let i=0;i<9;i++)noise_(t+i*.075,.06,.07,'lowpass',220,out,140,.02)},cuckoo(){[[0,740],[.28,587],[.9,740],[1.18,587]].forEach(q=>tone_(q[1],t+q[0],.24,.11,'sine',out,.02))},beep(){[880,1175,1480].forEach((f,i)=>tone_(f,t+i*.12,.1,.05,'square',out,.005))},squeak(){tone_(1500,t,.09,.07,'sine',out,.01,2300);tone_(1700,t+.13,.1,.07,'sine',out,.01,2500)},shutter(){noise_(t,.05,.25,'highpass',2500);noise_(t+.09,.07,.2,'bandpass',1500)},sad(){tone_(392,t,.25,.09,'triangle');tone_(330,t+.2,.4,.09,'triangle')},needle(){noise_(t,.35,.07,'highpass',2500);tone_(70,t,.12,.12)},lamp(){noise_(t,.04,.18,'highpass',1800);tone_(190,t,.06,.1)},
    bird(){const f=rnd(2300,3300);for(let i=0;i<(2+rnd(3)|0);i++)tone_(f,t+i*.14,.1,.022,'sine',out,.02,f*rnd(1.1,1.35))},cricket(){for(let i=0;i<5;i++)tone_(4300,t+i*.055,.04,.012,'sine',out,.01)}})[n]?.()}
let nextT=0,beat=0;const mf=m=>440*Math.pow(2,(m-69)/12),CH=[[41,57,60,64,67],[40,55,59,62,67],[38,53,57,60,64],[43,53,57,59,64]],PEN=[72,74,76,79,81,84];
function stepAudio(){if(!AC_||AC_.state!=='running')return;const t=AC_.currentTime,play=S.at==='vinyl'&&!S.seg&&SONG.failed;
  musicG.gain.setTargetAtTime(play?.85:0,t,play?.5:.3);roomG.gain.setTargetAtTime(.025,t,.6);rainG.gain.setTargetAtTime(SKY.now.rain*(SONG.on||play?.018:.05),t,.5);
  if(nextT<t)nextT=t+.05;
  while(nextT<t+.25){if(play){const s=beat%8,b=(beat>>3)%4,c=CH[b],e=30/BPM,tt=nextT+(s%2?e*.14:0);
      if(s===0||s===5){c.slice(1).forEach((m,i)=>{tone_(mf(m),tt+i*.012,s?1:2.1,s?.04:.065,'triangle',musicG,.012);tone_(mf(m)*2,tt+i*.012,.7,.014,'sine',musicG)})}
      if(s===0||s===3||s===6)tone_(mf(c[0]),tt,.62,.2,'sine',musicG,.015);
      if(s===0||s===5)tone_(120,tt,.24,.32,'sine',musicG,.004,46);if(s===2||s===6)noise_(tt,.16,.085,'bandpass',1700,musicG);noise_(tt,.045,s%2?.02:.034,'highpass',7000,musicG);
      if(Math.random()<.42)tone_(mf(pick(PEN)),tt,.85,.055,'sine',musicG,.01);if(Math.random()<.7)noise_(tt+rnd(e),.012,.05,'highpass',3000,musicG)}
    beat++;nextT+=30/BPM}
  if(SKY.now.rain<.1&&SKY.now.snow<.2&&Math.random()<(S.night?.012:.005))sfx(S.night?'cricket':'bird')}

/* ============ 黑膠歌單：林憶蓮試聽片段（Apple Music，每首約 30 秒） ============ */
const SONGS=[["愛情 I Don't Know","林憶蓮","AudioPreview125/v4/6c/1a/a0/6c1aa0c3-4c83-7a52-24e5-67abf50f03f4/mzaf_6438024038188416503.plus.aac.p.m4a","01.jpg"],["第一次約會","林憶蓮","AudioPreview115/v4/33/37/fa/3337fa10-f139-2c6b-8766-9770ccaa7f93/mzaf_608614759512695800.plus.aac.p.m4a","01.jpg"],["少女的心","林憶蓮","AudioPreview115/v4/0f/32/97/0f329786-10eb-e78a-5367-770acfdb7d64/mzaf_7343146349572501996.plus.aac.p.m4a","01.jpg"],["太陽傘下","林憶蓮","AudioPreview125/v4/cc/fa/57/ccfa5789-896c-3be9-a8f0-46064e03d221/mzaf_97000997450035142.plus.aac.p.m4a","01.jpg"],["不想你走","林憶蓮","AudioPreview125/v4/9c/69/42/9c69423e-4624-8430-1b9e-0617a3ea426d/mzaf_4616378383872133383.plus.aac.p.m4a","01.jpg"],["美的片刻","林憶蓮","AudioPreview115/v4/43/9e/a0/439ea07d-8a5c-3fed-800d-d92dbd7a4552/mzaf_9881949881864977688.plus.aac.p.m4a","01.jpg"],["高速愛情車","林憶蓮","AudioPreview125/v4/ba/08/2c/ba082cb5-4597-2e35-6780-7383ad55434f/mzaf_3689270713451488762.plus.aac.p.m4a","01.jpg"],["苦難中的少年","林憶蓮","AudioPreview125/v4/b0/12/ae/b012aee3-ff1f-787d-13de-bfa33111ab76/mzaf_15160300876039669223.plus.aac.p.m4a","01.jpg"],["搖擺口紅","林憶蓮","AudioPreview125/v4/c8/36/9b/c8369ba4-bff6-a8ab-d421-81e6dcaca92d/mzaf_3727546560295222433.plus.aac.p.m4a","01.jpg"],["無聲約會","林憶蓮","AudioPreview115/v4/92/74/a6/9274a6a6-ace8-26bc-c9f2-b70697c2c509/mzaf_11982061001255442048.plus.aac.p.m4a","01.jpg"],["放縱","放縱","AudioPreview125/v4/04/db/15/04db158b-cdd9-6e9e-24bd-57d959a50ee2/mzaf_12761142734089490443.plus.aac.p.m4a","02.jpg"],["愛神 Holiday","放縱","AudioPreview115/v4/19/74/e8/1974e83d-3577-353e-51db-4e458c7eb5dc/mzaf_14072204234956539259.plus.aac.p.m4a","02.jpg"],["明天是否愛我","放縱","AudioPreview125/v4/ff/fd/e4/fffde4a1-9380-4576-e203-0696fe457159/mzaf_6376375183660954575.plus.aac.p.m4a","02.jpg"],["快快救我","放縱","AudioPreview125/v4/a5/c9/81/a5c98189-c513-8974-cbb4-d5b816566186/mzaf_9866551916171458531.plus.aac.p.m4a","02.jpg"],["偷吻","放縱","AudioPreview115/v4/9a/2f/27/9a2f2727-1dff-18c0-dddc-840d827af3be/mzaf_12390344914061372499.plus.aac.p.m4a","02.jpg"],["心碎巷","放縱","AudioPreview115/v4/14/f9/16/14f916f9-314b-d928-36f9-d07898b8af49/mzaf_4990565093521255591.plus.aac.p.m4a","02.jpg"],["為我心痴","放縱","AudioPreview125/v4/31/27/51/312751ba-6cb3-23a1-1e94-7a4987760912/mzaf_10171379572632055146.plus.aac.p.m4a","02.jpg"],["長街的一角","放縱","AudioPreview115/v4/d9/0b/5c/d90b5c5a-7a3d-97d6-8ea1-cc5fe783b699/mzaf_12959670912627821405.plus.aac.p.m4a","02.jpg"],["但我已給你","放縱","AudioPreview125/v4/9d/da/4e/9dda4e0e-c713-f0c7-d65b-82fd24b8e160/mzaf_8816122900664854738.plus.aac.p.m4a","02.jpg"],["心裡探險","放縱","AudioPreview115/v4/4e/80/80/4e808097-7e7c-9929-66a0-8effa0d22eb7/mzaf_15123762828165077396.plus.aac.p.m4a","02.jpg"],["愛的廢墟","憶蓮","Music/0e/12/8e/mzm.nbuimrvy.aac.p.m4a","03.jpg"],["東方西方","憶蓮","AudioPreview115/v4/bd/e0/5f/bde05f1a-0c3f-0311-505b-82760fa74c03/mzaf_5222594426079019046.plus.aac.p.m4a","03.jpg"],["迷亂","憶蓮","Music/9a/99/d4/mzm.wphrzmtt.aac.p.m4a","03.jpg"],["純情筆記","憶蓮","Music/5e/e3/61/mzm.ihmflbcm.aac.p.m4a","03.jpg"],["邂逅","憶蓮","AudioPreview115/v4/be/22/ae/be22aeb8-9260-f87e-0a46-86dd56b19887/mzaf_3733796144928492735.plus.aac.p.m4a","03.jpg"],["激情","憶蓮","Music/e3/c1/4c/mzm.zwtmcsus.aac.p.m4a","03.jpg"],["獨行少女","憶蓮","AudioPreview125/v4/7b/93/58/7b9358b3-b85f-fee9-6f92-b884550d6845/mzaf_12885652735511838456.plus.aac.p.m4a","03.jpg"],["情愛火花","憶蓮","Music/b7/e3/4c/mzm.xxuiegae.aac.p.m4a","03.jpg"],["決絕","憶蓮","AudioPreview115/v4/53/62/6c/53626c8d-47c6-b593-691d-a81aad6ad103/mzaf_9355926033205360756.plus.aac.p.m4a","03.jpg"],["夜行人","憶蓮","Music/e4/23/e5/mzm.zbnnjzrm.aac.p.m4a","03.jpg"],["灰色","灰色","AudioPreview115/v4/d0/87/a3/d087a3dd-24f6-f4f2-3dd8-d1ebfe134959/mzaf_6283512407088045559.plus.aac.p.m4a","04.jpg"],["\"早晨…\"","灰色","AudioPreview125/v4/b4/0d/2c/b40d2cdc-6391-8dac-bf42-cb9d14590bdb/mzaf_18317662830306911145.plus.aac.p.m4a","04.jpg"],["住家男人","灰色","AudioPreview125/v4/62/09/fe/6209fefe-4b77-9029-3212-1df952960ece/mzaf_1950654998319626775.plus.aac.p.m4a","04.jpg"],["無情實驗","灰色","AudioPreview125/v4/54/5b/e7/545be7f7-2077-4903-1c7c-bebd9a333cc3/mzaf_344748015907198724.plus.aac.p.m4a","04.jpg"],["戲假情真","灰色","AudioPreview115/v4/fe/bf/16/febf165c-0697-4f48-3f04-3ed610397dd5/mzaf_1155019536176821076.plus.aac.p.m4a","04.jpg"],["灰色化粧","灰色","AudioPreview115/v4/d9/6e/7a/d96e7a9e-0da5-5a83-7662-11c72fb51abd/mzaf_17445344453671150529.plus.aac.p.m4a","04.jpg"],["點唱機","灰色","AudioPreview115/v4/ce/ef/3c/ceef3c6f-7295-351f-47ee-6f48f5f1adff/mzaf_4440749916931081968.plus.aac.p.m4a","04.jpg"],["鷹與星","灰色","AudioPreview115/v4/63/ec/9c/63ec9c0b-8282-68a5-dae5-b297a023c453/mzaf_8074230186250443854.plus.aac.p.m4a","04.jpg"],["祇可活一次","灰色","AudioPreview115/v4/5d/4e/10/5d4e10f3-524b-5096-7440-cbec6c00c301/mzaf_479124267718660068.plus.aac.p.m4a","04.jpg"],["某一個終點","灰色","AudioPreview125/v4/c6/c4/21/c6c421e6-85fa-2ff9-f622-26c54a439f99/mzaf_4537993001319555453.plus.aac.p.m4a","04.jpg"],["自製空間","Ready","AudioPreview115/v4/1a/55/7b/1a557b74-15e3-4968-296a-e90ea472464f/mzaf_16018781452156714538.plus.aac.p.m4a","05.jpg"],["黃昏","Ready","AudioPreview125/v4/2c/99/d3/2c99d3e1-aabe-5dc4-455a-23a76d914b27/mzaf_11123344694086025583.plus.aac.p.m4a","05.jpg"],["最佳男主角","Ready","AudioPreview115/v4/db/7a/fb/db7afb8c-5379-1f94-e09f-bae8615f4ef9/mzaf_12866177373191850049.plus.aac.p.m4a","05.jpg"],["他","Ready","AudioPreview125/v4/b4/95/c0/b495c0dd-c6e1-b9a4-3464-005c974718f3/mzaf_10538752914261598368.plus.aac.p.m4a","05.jpg"],["不醉夜…","Ready","AudioPreview125/v4/af/2e/dd/af2edddf-4b78-1f42-ecf4-2309d75ff0af/mzaf_3060231551623797051.plus.aac.p.m4a","05.jpg"],["滴汗","Ready","AudioPreview125/v4/ef/c6/22/efc62227-87c9-e7aa-55db-f9480b5fe57b/mzaf_10514286190374246880.plus.aac.p.m4a","05.jpg"],["下雨天","Ready","AudioPreview115/v4/a1/94/b2/a194b256-4d41-4565-be6a-b7c5f73f025d/mzaf_14677342451335616846.plus.aac.p.m4a","05.jpg"],["最佳男主角（頒獎典禮後… at his penthouse suite）","Ready","AudioPreview125/v4/47/7b/c7/477bc7b9-c7c5-8a9e-a5ee-4222b2ad45e2/mzaf_2887861715402704189.plus.aac.p.m4a","05.jpg"],["真想你知道","Ready","AudioPreview115/v4/5d/0f/ff/5d0fff8c-dd65-7f40-40c4-52081168cb9c/mzaf_16889726562107384878.plus.aac.p.m4a","05.jpg"],["命運是否這樣","Ready","AudioPreview125/v4/21/e9/56/21e9567a-d88e-e89b-5678-27a2b7229fae/mzaf_2405214534096467726.plus.aac.p.m4a","05.jpg"],["三更夜半","都市觸覺 Part I City Rhythm","AudioPreview115/v4/67/17/d4/6717d47d-ae87-834e-dbda-e67a7f3d896c/mzaf_814236641281649201.plus.aac.p.m4a","06.jpg"],["雷電風雨夜","都市觸覺 Part I City Rhythm","AudioPreview115/v4/3b/f2/e2/3bf2e258-9635-991f-9d23-03f1d5a07b8a/mzaf_3694340242261664194.plus.aac.p.m4a","06.jpg"],["夜了…沒有藉口","都市觸覺 Part I City Rhythm","AudioPreview115/v4/6c/49/4b/6c494bba-162c-1e7c-c111-65b484240637/mzaf_16937430452141853829.plus.aac.p.m4a","06.jpg"],["還有…（王傑合唱）","都市觸覺 Part I City Rhythm","AudioPreview115/v4/a3/09/86/a3098657-9a4c-6d47-bdb0-709dda25b6c3/mzaf_10833867984045792131.plus.aac.p.m4a","06.jpg"],["又見朝陽","都市觸覺 Part I City Rhythm","AudioPreview115/v4/6a/e4/c6/6ae4c691-2837-fa81-f84d-3447c6fd4206/mzaf_9769228326072280272.plus.aac.p.m4a","06.jpg"],["一接觸","都市觸覺 Part I City Rhythm","AudioPreview115/v4/1a/0e/d4/1a0ed440-5207-b549-d8e0-1c4b417c8664/mzaf_9010926599635448185.plus.aac.p.m4a","06.jpg"],["你是我的男人","都市觸覺 Part I City Rhythm","AudioPreview125/v4/af/e2/61/afe261c6-3243-9d17-294f-db86c8b08fef/mzaf_5705538033239041965.plus.aac.p.m4a","06.jpg"],["偷閒","都市觸覺 Part I City Rhythm","AudioPreview125/v4/ff/20/26/ff20268d-2e9b-54d4-9aee-e52893d5b470/mzaf_653466820722595890.plus.aac.p.m4a","06.jpg"],["講多錯多","都市觸覺 Part I City Rhythm","AudioPreview125/v4/6f/98/8b/6f988b96-b609-b576-53cc-ec06845d2e3c/mzaf_7476008192570582423.plus.aac.p.m4a","06.jpg"],["因你瘋了","都市觸覺 Part I City Rhythm","AudioPreview115/v4/05/30/26/053026c4-7f0d-3dc6-aa30-c6e9d81eddfe/mzaf_6433896682160710189.plus.aac.p.m4a","06.jpg"],["依然","都市觸覺 Part II 逃離鋼筋森林","AudioPreview125/v4/46/d2/91/46d29182-2d28-befa-e122-bb42721114bc/mzaf_5766261923016779271.plus.aac.p.m4a","07.jpg"],["逃離鋼筋森林","都市觸覺 Part II 逃離鋼筋森林","AudioPreview125/v4/90/3a/8d/903a8db7-495f-1529-7239-7e04f188f356/mzaf_1709620772157925760.plus.aac.p.m4a","07.jpg"],["擁有","都市觸覺 Part II 逃離鋼筋森林","AudioPreview125/v4/8c/c6/6f/8cc66feb-3d00-a5e0-49c5-2892264fbba3/mzaf_11146666204655772875.plus.aac.p.m4a","07.jpg"],["燒","都市觸覺 Part II 逃離鋼筋森林","AudioPreview125/v4/85/4e/b8/854eb820-3a63-fa5e-d3a7-615eef0672fc/mzaf_3110035369840740428.plus.aac.p.m4a","07.jpg"],["可以… 可是","都市觸覺 Part II 逃離鋼筋森林","AudioPreview125/v4/6f/5a/cd/6f5acde3-9fcc-2e70-6086-603a65db21c6/mzaf_13040174884562243406.plus.aac.p.m4a","07.jpg"],["不不不","都市觸覺 Part II 逃離鋼筋森林","AudioPreview125/v4/97/0b/3b/970b3bfc-db2f-7f72-9b14-5d8d8b76ef84/mzaf_12076392484948085224.plus.aac.p.m4a","07.jpg"],["痴纏","都市觸覺 Part II 逃離鋼筋森林","AudioPreview125/v4/71/3a/99/713a998a-3717-14ae-ef52-c6efeb81f389/mzaf_9908567365774860834.plus.aac.p.m4a","07.jpg"],["回家對著你媽媽","都市觸覺 Part II 逃離鋼筋森林","AudioPreview125/v4/17/ab/96/17ab9633-48fa-8595-03d4-6bd53e184f01/mzaf_7785892608319754880.plus.aac.p.m4a","07.jpg"],["別再靠緊我","都市觸覺 Part II 逃離鋼筋森林","AudioPreview125/v4/9c/0a/a6/9c0aa613-cc6f-86d2-bb83-5e460cf74bd8/mzaf_7315312021341656691.plus.aac.p.m4a","07.jpg"],["此情只待成追憶（倫永亮合唱）","都市觸覺 Part II 逃離鋼筋森林","AudioPreview115/v4/b6/3b/e4/b63be483-4331-c8b9-03cd-863d462c3e7f/mzaf_14300766197254276125.plus.aac.p.m4a","07.jpg"],["為何相愛・為何結束","都市觸覺 Part II 逃離鋼筋森林","AudioPreview125/v4/1c/87/23/1c872347-ee1e-f886-d279-34baa1d916c7/mzaf_5585523115322530033.plus.aac.p.m4a","07.jpg"],["傾斜","都市觸覺 Part III Faces And Places","AudioPreview211/v4/64/70/73/64707344-0ef5-2fc6-f95c-136efd6762f1/mzaf_8251935171063451788.plus.aac.p.m4a","08.jpg"],["你令我性感","都市觸覺 Part III Faces And Places","AudioPreview125/v4/e0/35/e1/e035e154-6344-e306-9cb7-96aa3a34fb67/mzaf_2810515095578061027.plus.aac.p.m4a","08.jpg"],["埃及玫瑰","都市觸覺 Part III Faces And Places","AudioPreview221/v4/46/12/b2/4612b220-1f8e-3caf-d176-8e3ead4c1b3c/mzaf_4788543670256347821.plus.aac.p.m4a","08.jpg"],["風笑痴","都市觸覺 Part III Faces And Places","AudioPreview221/v4/b7/a4/85/b7a485cc-7dab-05e2-0e11-e9c5c891b583/mzaf_6186842013738566352.plus.aac.p.m4a","08.jpg"],["微雨撲巴黎","都市觸覺 Part III Faces And Places","AudioPreview221/v4/7e/b9/0a/7eb90a09-d13f-8b7c-d252-68488ed6551c/mzaf_18075677731655361338.plus.aac.p.m4a","08.jpg"],["前塵","都市觸覺 Part III Faces And Places","AudioPreview221/v4/48/34/e5/4834e514-3f5f-bb5d-ce3e-1b44da7c3de9/mzaf_15364781283588044228.plus.aac.p.m4a","08.jpg"],["怱怱","都市觸覺 Part III Faces And Places","Music7/v4/6d/f0/54/6df0548e-42a3-e3cb-c2d8-c1b90364b281/mzaf_5145504004266924054.plus.aac.p.m4a","08.jpg"],["破曉（I）","夢了、瘋了、倦了","AudioPreview125/v4/e5/5d/f9/e55df916-d1ee-4214-1c5e-512c6c06c288/mzaf_8576831967185296173.plus.aac.p.m4a","09.jpg"],["讓我笑吧！","夢了、瘋了、倦了","AudioPreview125/v4/70/e2/c0/70e2c093-0245-2005-84bb-f31032143bd2/mzaf_11941154967893771045.plus.aac.p.m4a","09.jpg"],["心野夜","夢了、瘋了、倦了","AudioPreview125/v4/26/02/d1/2602d156-920a-f647-6672-2edd277bd72b/mzaf_12960845347206821505.plus.aac.p.m4a","09.jpg"],["哈囉感覺！","夢了、瘋了、倦了","AudioPreview125/v4/09/4d/4c/094d4c29-9d6a-394a-994e-99c836919446/mzaf_14805354871582025802.plus.aac.p.m4a","09.jpg"],["微涼","夢了、瘋了、倦了","AudioPreview125/v4/fe/b4/4c/feb44cdf-9493-e387-082d-190be3373caa/mzaf_9648539901106159185.plus.aac.p.m4a","09.jpg"],["瘋了","夢了、瘋了、倦了","AudioPreview125/v4/a4/40/87/a440874d-b494-4e23-feab-8a7aa3a53dbf/mzaf_2957890984920455751.plus.aac.p.m4a","09.jpg"],["我要等的正是你（陳百強合唱）","夢了、瘋了、倦了","AudioPreview125/v4/59/97/31/599731b1-8ede-bd87-8277-3cfe8025a55b/mzaf_2075796607291907943.plus.aac.p.m4a","09.jpg"],["破曉（II）","夢了、瘋了、倦了","AudioPreview125/v4/e6/f9/21/e6f921f9-31b9-6ad2-b21b-f366daaf4ba7/mzaf_5282454570495398496.plus.aac.p.m4a","09.jpg"],["多謝","夢了、瘋了、倦了","AudioPreview125/v4/9f/d2/8e/9fd28ea4-79b6-68f0-3e2f-6cd2887ad1bc/mzaf_9727777904829839982.plus.aac.p.m4a","09.jpg"],["夢了","夢了、瘋了、倦了","AudioPreview125/v4/fd/20/29/fd202971-d8e9-1ca8-8cc8-8340d813afc9/mzaf_10532412682828785468.plus.aac.p.m4a","09.jpg"],["Wildflower Overture~只要我活過哭過","野花","AudioPreview221/v4/a8/44/85/a8448548-6d0e-e9d9-4bbf-4a411233e8db/mzaf_2506921625714336100.plus.aac.p.m4a","10.jpg"],["一輩子心情","野花","AudioPreview211/v4/7e/86/48/7e86483b-1faf-c738-5118-2fd57d2f1424/mzaf_4764075574740278800.plus.aac.p.m4a","10.jpg"],["花之色","野花","AudioPreview221/v4/a7/22/e1/a722e1a6-ed8f-3ac2-1416-43fcbd754166/mzaf_9588474736533555033.plus.aac.p.m4a","10.jpg"],["夜來香","野花","AudioPreview221/v4/34/e7/07/34e707aa-cee1-c75d-9310-a53e4d60d6c4/mzaf_14589402904514286056.plus.aac.p.m4a","10.jpg"],["薔薇之戀","野花","AudioPreview211/v4/1b/53/be/1b53bef2-e940-cc4b-03cc-c61361c57720/mzaf_16888403365245783533.plus.aac.p.m4a","10.jpg"],["再生戀","野花","AudioPreview221/v4/90/41/fc/9041fc4a-94bb-953b-d4a9-5e3b39252543/mzaf_5026233223395477354.plus.aac.p.m4a","10.jpg"],["野花","野花","AudioPreview221/v4/54/a3/48/54a34891-3c5e-40e2-d850-6661290c1b56/mzaf_5687473809427828489.plus.aac.p.m4a","10.jpg"],["沒有發生的愛情","野花","AudioPreview211/v4/e8/03/70/e80370b2-6866-559a-4279-10e7b56984a2/mzaf_17452663875439356578.plus.aac.p.m4a","10.jpg"],["沒有你還是愛你","野花","AudioPreview221/v4/31/58/34/3158346a-75ed-ca8b-1712-b06da66dfd06/mzaf_13535620651478025106.plus.aac.p.m4a","10.jpg"],["Wildflower","野花","AudioPreview211/v4/52/82/8b/52828b23-791a-6430-b8a5-3eee5d9ba6f3/mzaf_16447224494818164688.plus.aac.p.m4a","10.jpg"],["醒醒","回來愛的身邊","AudioPreview221/v4/2e/c5/99/2ec5991a-43d1-867d-b413-7252510af3b0/mzaf_9379181504163111479.plus.aac.p.m4a","11.jpg"],["沒結果","回來愛的身邊","AudioPreview221/v4/92/ad/a8/92ada845-840b-9879-5b1d-9b2cadf8f1ec/mzaf_15875297623836548942.plus.aac.p.m4a","11.jpg"],["由你開始","回來愛的身邊","AudioPreview221/v4/f2/74/17/f2741711-1058-6ba8-ea30-cf4efe6ce7c2/mzaf_15380143137287944120.plus.aac.p.m4a","11.jpg"],["回來愛的身邊","回來愛的身邊","AudioPreview221/v4/58/e6/90/58e690b5-eb7c-0ffa-ad5b-ef64307cd74a/mzaf_4355814948927111830.plus.aac.p.m4a","11.jpg"],["躲起來","回來愛的身邊","AudioPreview221/v4/33/0c/30/330c3055-71f1-c2b3-58b3-f6821fdf9890/mzaf_17673453340099420714.plus.aac.p.m4a","11.jpg"],["寵愛","回來愛的身邊","AudioPreview221/v4/8d/c5/05/8dc505b8-a482-f3a2-5854-dea05ff39114/mzaf_6427715577217291812.plus.aac.p.m4a","11.jpg"],["暖暖紅塵","回來愛的身邊","AudioPreview221/v4/98/9c/55/989c550a-2fdf-57c0-89d5-1290b35f13be/mzaf_12453027792495564486.plus.aac.p.m4a","11.jpg"],["始終一天","回來愛的身邊","AudioPreview211/v4/3c/c6/94/3cc694e8-39a7-0b3d-b510-8285d0a33e7b/mzaf_3305791436679933719.plus.aac.p.m4a","11.jpg"],["愛的世界","回來愛的身邊","AudioPreview221/v4/43/3d/a1/433da1f5-73e1-11aa-2e88-89f6cb12e42c/mzaf_4396153044003287666.plus.aac.p.m4a","11.jpg"],["不捨不棄","回來愛的身邊","AudioPreview211/v4/e6/02/c7/e602c7cb-df0b-3f7d-c9aa-3e338c6aa4a3/mzaf_14532199311754864875.plus.aac.p.m4a","11.jpg"],["不如重新開始","不如重新開始","AudioPreview221/v4/f3/e4/07/f3e40755-c250-ae7c-192c-569653e88f21/mzaf_18433910734729541200.plus.aac.p.m4a","12.jpg"],["天大地大","不如重新開始","AudioPreview211/v4/67/6c/90/676c90c3-7b8b-30a2-72ce-6be6c3611bac/mzaf_12475247163365242169.plus.aac.p.m4a","12.jpg"],["紅顏未老","不如重新開始","AudioPreview221/v4/46/ce/17/46ce172c-1983-a108-d8e8-10fcea9ea1ab/mzaf_5441599487798564684.plus.aac.p.m4a","12.jpg"],["當我眼前只有你","不如重新開始","AudioPreview221/v4/48/29/32/4829324d-a4dd-b136-8a21-0bede36f79f3/mzaf_2740796788128660038.plus.aac.p.m4a","12.jpg"],["始終一天（'93翻天覆地版）","不如重新開始","AudioPreview211/v4/02/47/02/02470256-390b-cf79-f53d-9b4f1b8e2080/mzaf_11709860999211206198.plus.aac.p.m4a","12.jpg"],["震撼（Featuring 風火海）","不如重新開始","AudioPreview211/v4/79/cf/2e/79cf2e9e-a35f-ff32-8c46-79a3b12616d2/mzaf_5843183235737255701.plus.aac.p.m4a","12.jpg"],["假如讓你吻下去","不如重新開始","AudioPreview211/v4/fc/ab/41/fcab41f9-69ab-a132-5a55-f28fe6635b69/mzaf_17718173377169245980.plus.aac.p.m4a","12.jpg"],["戀愛在不遠處等我","不如重新開始","AudioPreview211/v4/9f/cb/9b/9fcb9b85-2590-75ca-34fb-9862863bd040/mzaf_2979829997893601020.plus.aac.p.m4a","12.jpg"],["風中的歌","不如重新開始","AudioPreview221/v4/9d/c0/59/9dc0590e-f194-ab7f-1df2-c359706ea3f0/mzaf_9691315824283874624.plus.aac.p.m4a","12.jpg"],["多些那些…","Sandy '94","AudioPreview221/v4/6d/ec/ec/6decec34-741f-8a7e-5665-1fc0ed07e08b/mzaf_12924180627448411984.plus.aac.p.m4a","13.jpg"],["芝加哥的故事","Sandy '94","AudioPreview221/v4/a7/4b/0a/a74b0a93-6fa1-448c-c02d-a992022ec251/mzaf_16034504306386028984.plus.aac.p.m4a","13.jpg"],["誰像你好？","Sandy '94","AudioPreview221/v4/90/b8/99/90b899fb-5890-7428-9fa5-03c244e49d62/mzaf_13473878377678042949.plus.aac.p.m4a","13.jpg"],["對不起了愛（倫永亮合唱）","Sandy '94","AudioPreview211/v4/34/0c/61/340c61b8-289f-5aa4-e5a2-8f543085a21f/mzaf_1197714955042610856.plus.aac.p.m4a","13.jpg"],["決心（remix）","Sandy '94","AudioPreview221/v4/c4/a9/f5/c4a9f506-39ed-3ff0-99ea-b05ed9aa24ca/mzaf_5776796982452449970.plus.aac.p.m4a","13.jpg"],["沉淪","Sandy '94","AudioPreview211/v4/ca/1d/14/ca1d1437-8313-9b20-efe8-2745b2d64ae2/mzaf_7895031757789355395.plus.aac.p.m4a","13.jpg"],["赤裸的秘密","Sandy '94","AudioPreview221/v4/60/8f/ea/608fea35-3909-2a31-ff18-f5d6c1ae8298/mzaf_11477156516360184772.plus.aac.p.m4a","13.jpg"],["感情不老","Sandy '94","AudioPreview211/v4/ac/38/06/ac380692-654b-e921-b8c8-bd5c49951f18/mzaf_9161972998743054094.plus.aac.p.m4a","13.jpg"],["明天醒來時","Sandy '94","AudioPreview221/v4/0f/d2/9b/0fd29ba1-2ae5-06ac-c0b9-83792e786662/mzaf_13974002307729819917.plus.aac.p.m4a","13.jpg"],["決心","Sandy '94","AudioPreview221/v4/a3/ee/9e/a3ee9eaa-69fe-9875-f563-4e8e9373e645/mzaf_14826418049581601619.plus.aac.p.m4a","13.jpg"],["天衣無縫","感覺完美","AudioPreview115/v4/bd/44/1d/bd441de0-bd5b-ea09-b541-3b1282311eae/mzaf_8101889684366337675.plus.aac.p.m4a","14.jpg"],["哭","感覺完美","AudioPreview125/v4/52/91/46/52914679-f0d9-583d-1155-b1030798cf7e/mzaf_15539821257138304015.plus.aac.p.m4a","14.jpg"],["感覺完美","感覺完美","AudioPreview115/v4/08/a6/82/08a68258-d6bf-7f00-a653-f33fa0c4e2e5/mzaf_2260557839472222632.plus.aac.p.m4a","14.jpg"],["轉身","感覺完美","AudioPreview115/v4/61/bd/30/61bd30fd-c737-3598-5ae8-7b3e737b0095/mzaf_5020491103469735457.plus.aac.p.m4a","14.jpg"],["傾慕","感覺完美","AudioPreview125/v4/51/90/17/51901726-d523-ab80-758c-3929f34becfc/mzaf_6372137018159443306.plus.aac.p.m4a","14.jpg"],["Whatever","感覺完美","AudioPreview115/v4/e6/96/64/e6966477-0194-2291-e111-d2e3683cfa10/mzaf_3686121049751521021.plus.aac.p.m4a","14.jpg"],["世界快樂","感覺完美","AudioPreview115/v4/52/29/62/52296259-47a1-b479-0249-65a002de1fdb/mzaf_16460087651815841784.plus.aac.p.m4a","14.jpg"],["有緣千里","感覺完美","AudioPreview115/v4/75/e7/e0/75e7e06f-c113-0223-7461-d1a10e11b304/mzaf_871040752962949559.plus.aac.p.m4a","14.jpg"],["開始","感覺完美","AudioPreview125/v4/d4/e1/42/d4e14265-dc7b-e9fc-011a-9bfcd8dd7ff0/mzaf_4190942670309974073.plus.aac.p.m4a","14.jpg"],["勇敢","感覺完美","AudioPreview115/v4/e9/96/76/e9967661-af99-adf7-7ba4-29ecd864ea91/mzaf_4278366506939911259.plus.aac.p.m4a","14.jpg"],["Incomplete","本色","AudioPreview115/v4/92/9c/89/929c89d3-a139-b10c-72c2-d1c00eedefba/mzaf_9455644997692906252.plus.aac.p.m4a","15.jpg"],["沒結果之後","本色","AudioPreview115/v4/a5/b9/ee/a5b9eec9-55c4-1147-76ba-131491d12905/mzaf_855131451649512642.plus.aac.p.m4a","15.jpg"],["還是我 還是你","本色","AudioPreview115/v4/16/f8/09/16f8091b-1355-2a88-ad9f-2a7a42695b44/mzaf_15507538910083492159.plus.aac.p.m4a","15.jpg"],["時光本是無罪","本色","AudioPreview125/v4/a6/ff/7d/a6ff7d75-f1ed-2796-5db8-329b4c91c731/mzaf_13514920772802317649.plus.aac.p.m4a","15.jpg"],["為何他會離開你","本色","AudioPreview115/v4/27/2a/35/272a3547-0be4-9a21-dc9c-129a01b37206/mzaf_17226491184991197877.plus.aac.p.m4a","15.jpg"],["本色","本色","AudioPreview115/v4/d9/5b/93/d95b93ed-1523-5558-c6a6-2ba8f8399561/mzaf_14175413762914551585.plus.aac.p.m4a","15.jpg"],["不敢奢想改變你","本色","AudioPreview125/v4/3f/f6/7b/3ff67bb4-7937-c416-c7b8-076e1b54dcbf/mzaf_6296597971087954379.plus.aac.p.m4a","15.jpg"],["聆聽","本色","AudioPreview115/v4/7a/49/58/7a4958fd-2b6c-02e1-be6d-1326a542a4aa/mzaf_12806905490885905653.plus.aac.p.m4a","15.jpg"],["夜有所夢","本色","AudioPreview125/v4/10/09/32/1009327a-e16b-4148-356f-dd3b61fcd42e/mzaf_1233794352463739687.plus.aac.p.m4a","15.jpg"],["再見悲哀","本色","AudioPreview125/v4/78/9d/d1/789dd1cc-a4f7-92e2-ade4-dc9e233313e4/mzaf_17802552021647806013.plus.aac.p.m4a","15.jpg"],["赤裸的秘密","Re:Workz","AudioPreview126/v4/50/19/77/501977c6-13a6-20b0-8935-d48853f84562/mzaf_17433015444097674448.plus.aac.p.m4a","16.jpg"],["破曉","Re:Workz","AudioPreview116/v4/ba/5a/00/ba5a00f4-6e90-7775-57d7-1137e5ad50a2/mzaf_18243183605908354468.plus.aac.p.m4a","16.jpg"],["前塵","Re:Workz","AudioPreview126/v4/5d/51/1b/5d511b9c-4587-19ed-5081-8590aee74039/mzaf_3062568656799438129.plus.aac.p.m4a","16.jpg"],["Stay","Re:Workz","AudioPreview211/v4/ba/af/2a/baaf2ac0-2339-9aaf-580d-63875fd8ed70/mzaf_11257619897961262005.plus.aac.p.m4a","16.jpg"],["下雨天（恭碩良合唱）","Re:Workz","AudioPreview126/v4/c9/9d/16/c99d16dd-9774-691b-6d63-4e33fdb6cc62/mzaf_208371014235219628.plus.aac.p.m4a","16.jpg"],["喜樂","Re:Workz","AudioPreview126/v4/49/6f/e2/496fe2d1-4808-ec14-8ed6-c79dec78ff26/mzaf_18022526413029286187.plus.aac.p.m4a","16.jpg"],["哭","Re:Workz","AudioPreview126/v4/6f/1f/6a/6f1f6a78-1b28-e1e8-ed36-14fcf0f69e28/mzaf_18367093711798524924.plus.aac.p.m4a","16.jpg"],["沉淪","Re:Workz","AudioPreview116/v4/ef/d3/e1/efd3e131-1df5-0463-d9c5-e63d5039d32f/mzaf_18192577989228699322.plus.aac.p.m4a","16.jpg"],["點唱機","Re:Workz","AudioPreview126/v4/4d/e5/7a/4de57a5d-f233-f4d3-2f44-05740d09ab8e/mzaf_3298084495785454029.plus.aac.p.m4a","16.jpg"],["願","Re:Workz","AudioPreview116/v4/b7/00/1d/b7001dc5-581d-ecf2-5129-38e8123e26aa/mzaf_9494292611362629874.plus.aac.p.m4a","16.jpg"],["李香蘭","陪著我走","AudioPreview115/v4/90/b9/e0/90b9e05c-b93b-2bff-4c5a-9c90e2b2887d/mzaf_4737172833009460174.plus.aac.p.m4a","17.jpg"],["殘夢","陪著我走","AudioPreview125/v4/74/08/1f/74081f61-df2e-21f3-9f0e-234611cc398c/mzaf_5123847525424942380.plus.aac.p.m4a","17.jpg"],["鐵塔凌雲","陪著我走","AudioPreview125/v4/42/70/e1/4270e109-09d3-fd8b-de06-7cab2dfe7cb6/mzaf_14122797867988474565.plus.aac.p.m4a","17.jpg"],["陪著你走","陪著我走","AudioPreview115/v4/29/75/5b/29755b9c-a635-426b-8a55-d190d8eea84f/mzaf_8795233697896783989.plus.aac.p.m4a","17.jpg"],["分分鐘需要你","陪著我走","AudioPreview125/v4/02/29/4f/02294f4a-aca9-8548-d71d-6f64ace24b0f/mzaf_14122376328389376692.plus.aac.p.m4a","17.jpg"],["笛子姑娘","陪著我走","AudioPreview125/v4/c2/14/5a/c2145a19-71fd-6a6c-f263-f923cc97aad8/mzaf_8379542264626676961.plus.aac.p.m4a","17.jpg"],["天各一方","陪著我走","AudioPreview115/v4/da/a8/96/daa89690-2c29-8b52-b743-8b4bd67d0166/mzaf_9750403744842126852.plus.aac.p.m4a","17.jpg"],["童年時","陪著我走","AudioPreview115/v4/a8/ca/c3/a8cac3b3-9c7b-da2b-bc88-3e8803933769/mzaf_46143557064656123.plus.aac.p.m4a","17.jpg"],["愛的根源","陪著我走","AudioPreview125/v4/05/4f/0c/054f0cd8-0b8f-7f76-7a53-02a0a92b10e4/mzaf_12065609533185409941.plus.aac.p.m4a","17.jpg"],["看吧！","Open Up","AudioPreview221/v4/11/50/3e/11503e99-3e02-416f-6287-0bffc178a5a7/mzaf_17329352735228307250.plus.aac.p.m4a","18.jpg"],["枯榮","蓋亞","AudioPreview125/v4/89/ed/ba/89edba84-c23d-7c44-04ac-a890b27560cd/mzaf_8920621558480956947.plus.aac.p.m4a","19.jpg"],["兩心花","蓋亞","AudioPreview114/v4/ba/7e/9d/ba7e9dce-70b9-44b9-da08-39e32ae66dc8/mzaf_1137147549789804027.plus.aac.p.m4a","19.jpg"],["無淚眼","蓋亞","AudioPreview114/v4/f4/aa/ee/f4aaee6c-134d-2895-d285-efc2ff91e2c9/mzaf_5994546371093844856.plus.aac.p.m4a","19.jpg"],["千禧願","林憶蓮's","AudioPreview115/v4/b6/fa/fa/b6fafa1e-bacf-0227-a499-cdbdc16ba2ed/mzaf_9721952466503285740.plus.aac.p.m4a","20.jpg"],["對不起謝謝你","林憶蓮's","AudioPreview125/v4/94/aa/47/94aa473f-bce5-9461-b2b3-281199dd9257/mzaf_9095827787142922561.plus.aac.p.m4a","20.jpg"],["願","電影《晚9朝5》原聲大碟","AudioPreview211/v4/bb/51/ec/bb51ec11-3d6b-9cda-e3d6-93e2bd16967e/mzaf_7133524300684422484.plus.aac.p.m4a","21.jpg"],["寂寞流星群","2001蓮","AudioPreview115/v4/4e/50/b4/4e50b400-9bc4-2d27-3541-43e37d96fc94/mzaf_14948778902064878597.plus.aac.p.m4a","22.jpg"],["無憾","傾斜都市燒燒燒 Dance Mega Mix","AudioPreview125/v4/f1/9c/fc/f19cfcac-63ae-b72b-ba0c-8421a2f68941/mzaf_3170264261444955721.plus.aac.p.m4a","24.jpg"],["推搪","都市觸覺之推搪","AudioPreview125/v4/a6/c5/dc/a6c5dc3e-4f70-774c-0611-676337f92cff/mzaf_12028176845154576480.plus.aac.p.m4a","25.jpg"],["冬季來的女人","都市觸覺之推搪","AudioPreview115/v4/82/fc/76/82fc7685-498f-9f29-c40a-64e58064463c/mzaf_5628271919738847944.plus.aac.p.m4a","25.jpg"],["一分鐘都市一分鐘戀愛","City Rhythm Take Two","AudioPreview115/v4/cd/93/15/cd9315b1-1243-900f-dc76-8860c1c9e6c3/mzaf_420009089891714736.plus.aac.p.m4a","26.jpg"],["溫柔的你","故事的角色","AudioPreview125/v4/42/65/b9/4265b996-bd31-eb87-d2c7-bf50336e198f/mzaf_10993378423172133817.plus.aac.p.m4a","27.jpg"],["暗示","滿天星音樂, Vol.1（粵語版）","AudioPreview211/v4/8a/89/7b/8a897b9a-33a7-ebb7-5648-2171cefb6df5/mzaf_7786347076304139987.plus.aac.p.m4a","28.jpg"],["如何愛下去","關於她的愛情故事","AudioPreview211/v4/ca/e9/07/cae9075c-372d-6749-8c4f-f01622965ab8/mzaf_1672342586216849767.plus.aac.p.m4a","29.jpg"],["情人","關於她的愛情故事","AudioPreview211/v4/cc/05/99/cc05992a-fa84-d7b9-378c-a41244a47440/mzaf_14217126493874948465.plus.aac.p.m4a","29.jpg"],["赤裸的秘密（劇場版）","關於她的愛情故事","AudioPreview211/v4/b1/f7/ef/b1f7efef-c1be-2ad6-393f-f24a5efdd54a/mzaf_6376964421360930604.plus.aac.p.m4a","29.jpg"],["回歸","Love Returns","AudioPreview124/v4/11/c5/b6/11c5b640-4515-259b-0d05-bf387c1e39e9/mzaf_5674571574938287633.plus.aac.p.m4a","30.jpg"],["綠水清風","Dragon Dancing","AudioPreview125/v4/89/97/90/899790b4-7114-77a4-d58a-77a0d215d5ca/mzaf_10687230876845460039.plus.aac.p.m4a","32.jpg"],["兩個女人（梅艷芳合唱）","With","AudioPreview126/v4/bf/77/cc/bf77cc47-de70-bb0f-28ea-2ac842e7c4aa/mzaf_11708759989158863616.plus.aac.p.m4a","34.jpg"],["下落不明（黃耀明合唱）","我的廿一世紀","AudioPreview125/v4/7a/02/6f/7a026f36-6534-ffd1-fe7d-9339e867a8d1/mzaf_5784992615845475048.plus.aac.p.m4a","35.jpg"],["路過蜻蜓","ReImagine Leslie Cheung","AudioPreview115/v4/4c/47/bc/4c47bc6b-9cc1-2336-952d-8d7dd6d26c34/mzaf_11463044152750999905.plus.aac.p.m4a","36.jpg"],["幾個風雨天（林志美、陳秀雯、甄妮合唱）","Diva Remix","AudioPreview125/v4/9e/4d/e4/9e4de4e9-3e7c-2ead-cf4e-576d7b042de5/mzaf_530767194586422465.plus.aac.p.m4a","37.jpg"],["我沒有恨誰 (白嘉倩合唱)","我有我","AudioPreview211/v4/30/70/4e/30704ef0-0d16-59f1-f48b-2a8d3258aeb1/mzaf_16476775620862430814.plus.aac.p.m4a","38.jpg"],["Encore","Encore","AudioPreview221/v4/83/11/a7/8311a745-fa35-9143-9075-dc3afc19538f/mzaf_7237753445177867211.plus.aac.p.m4a","39.jpg"],["Diva","Encore","AudioPreview221/v4/cb/3e/13/cb3e131e-780c-f5d9-ba36-0c4dbda2cf05/mzaf_1087091620851834462.plus.aac.p.m4a","39.jpg"],["日與夜（獨唱版）","Encore","AudioPreview221/v4/c9/11/9e/c9119e82-9bb8-5cbf-04f0-8ec45ba57278/mzaf_15123842577282754685.plus.aac.p.m4a","39.jpg"],["我們都愛","Encore","AudioPreview221/v4/27/63/85/27638535-a715-5b0a-60ce-d2f64d158d58/mzaf_17662974342114347431.plus.aac.p.m4a","39.jpg"],["你令我性感","Encore","AudioPreview221/v4/b9/0a/ab/b90aab13-a07f-9900-1fec-d5cbaf4e1f01/mzaf_16501067485569797185.plus.aac.p.m4a","39.jpg"],["不不不","Encore","AudioPreview221/v4/b0/dc/33/b0dc3344-326f-c6dc-5190-09e8637594ea/mzaf_7786512276342449638.plus.aac.p.m4a","39.jpg"],["燒","Encore","AudioPreview211/v4/6b/b3/ba/6bb3ba68-8a37-148f-475a-c89125cfa3fd/mzaf_15477826756729509946.plus.aac.p.m4a","39.jpg"],["一分鐘都市一分鐘戀愛","Encore","AudioPreview221/v4/d8/96/7f/d8967f21-a766-ef74-bf41-f409237e7f4a/mzaf_11699734435507293558.plus.aac.p.m4a","39.jpg"],["逃離鋼筋森林","Encore","AudioPreview221/v4/5b/d5/69/5bd5694e-83e7-3a6c-8ed8-8b7c03f9e819/mzaf_14087583575537398166.plus.aac.p.m4a","39.jpg"],["傾斜","Encore","AudioPreview221/v4/07/d7/8f/07d78f56-c37f-d226-f53e-947503102bff/mzaf_2734218813207557262.plus.aac.p.m4a","39.jpg"],["日與夜（張學友合唱）","Encore","AudioPreview221/v4/de/c3/a8/dec3a8ad-6d49-85f6-870f-ff873cfb4f5e/mzaf_9093448613327383194.plus.aac.p.m4a","39.jpg"],["愛上一個不回家的人","愛上一個不回家的人","AudioPreview125/v4/e7/4e/a0/e74ea0b2-a36d-4f0f-e8a6-3b2be0289c23/mzaf_3847511093235594645.plus.aac.p.m4a","40.jpg"],["你給我的愛不是愛","愛上一個不回家的人","AudioPreview125/v4/38/65/6c/38656c84-cce1-c2e9-a946-545a7df58eb8/mzaf_383394161567859362.plus.aac.p.m4a","40.jpg"],["哈囉寂寞","愛上一個不回家的人","AudioPreview125/v4/ee/ed/3e/eeed3e0a-0c17-124b-6195-7f1dce87d889/mzaf_18113071249566634065.plus.aac.p.m4a","40.jpg"],["情人的眼淚","愛上一個不回家的人","AudioPreview125/v4/cc/1b/a1/cc1ba14c-e5c4-fd31-e200-171fb3d486cf/mzaf_3641679495881099541.plus.aac.p.m4a","40.jpg"],["走在大街的女子","愛上一個不回家的人","AudioPreview125/v4/03/72/96/03729675-87b5-0a1f-3434-c86d6b0f676f/mzaf_7210465414716670751.plus.aac.p.m4a","40.jpg"],["夜長夢多","愛上一個不回家的人","AudioPreview125/v4/df/71/8f/df718f83-08e4-f691-15d5-7cbbfa6be70a/mzaf_109323667518327678.plus.aac.p.m4a","40.jpg"],["是該結束的時候","愛上一個不回家的人","AudioPreview125/v4/4c/66/cf/4c66cf71-12dc-a041-c186-3ab15a4241c0/mzaf_10956649817316849563.plus.aac.p.m4a","40.jpg"],["愛傷害了你我","愛上一個不回家的人","AudioPreview125/v4/f8/40/9b/f8409bc7-13f4-6505-e468-fe73d9a6bc2e/mzaf_11197829553591906416.plus.aac.p.m4a","40.jpg"],["灰色的逃脫","都市心","AudioPreview125/v4/97/04/b3/9704b33f-41ff-5cbc-757a-af7ca4dc3c8f/mzaf_1005078334096124219.plus.aac.p.m4a","41.jpg"],["怱怱","都市心","AudioPreview115/v4/70/81/48/7081485f-3d9c-01ce-ba03-2ce232fa9ab5/mzaf_6799824482887927567.plus.aac.p.m4a","41.jpg"],["誰是我的唯一","都市心","AudioPreview115/v4/54/d3/d0/54d3d0b3-e91f-9ab6-06b5-88a57466f53a/mzaf_4858931702934868459.plus.aac.p.m4a","41.jpg"],["我的夜生活","都市心","AudioPreview115/v4/79/23/4f/79234f0a-ee0a-7e7a-c336-f7496a82f075/mzaf_15112527684498026578.plus.aac.p.m4a","41.jpg"],["破曉","都市心","AudioPreview125/v4/f9/53/c6/f953c63b-ebf1-1be1-661a-066f17e50c44/mzaf_6340663486953146142.plus.aac.p.m4a","41.jpg"],["前塵","都市心","AudioPreview125/v4/b9/72/c5/b972c5cf-0b0c-d62e-e9d9-3aa8ba9cd72f/mzaf_6257036196785248414.plus.aac.p.m4a","41.jpg"],["我只是個不擅等待的情人","都市心","AudioPreview115/v4/af/9e/56/af9e56b0-f325-a21e-2014-afa3c4efafce/mzaf_429651337017070236.plus.aac.p.m4a","41.jpg"],["放縱全部的愛","都市心","AudioPreview125/v4/c4/bd/f3/c4bdf320-fc15-8567-b8bc-7e841dbc18ab/mzaf_8505065647983916108.plus.aac.p.m4a","41.jpg"],["危險關係","都市心","AudioPreview115/v4/98/af/84/98af8475-dcbb-44ba-648b-51a39d8ecf19/mzaf_16271646323263438144.plus.aac.p.m4a","41.jpg"],["愛上一個不回家的人之意亂情迷 3 A.M.","都市心","AudioPreview125/v4/e0/4a/08/e04a08ea-d3bc-6a84-118d-26da951199db/mzaf_12921166740776731514.plus.aac.p.m4a","41.jpg"],["不必在乎我是誰","不必在乎我是誰","AudioPreview221/v4/fb/6b/c0/fb6bc040-7e8e-8bab-9775-d60b4a433c39/mzaf_12031003013978263011.plus.aac.p.m4a","42.jpg"],["非愛不可","不必在乎我是誰","AudioPreview221/v4/d5/6b/3e/d56b3e88-0ded-8a52-2593-4b695be6ba8c/mzaf_130017672004557979.plus.aac.p.m4a","42.jpg"],["還是不要說抱歉","不必在乎我是誰","AudioPreview221/v4/82/02/71/8202718d-470a-001a-8302-6485f217ac18/mzaf_14148844181026312470.plus.aac.p.m4a","42.jpg"],["再生戀","不必在乎我是誰","AudioPreview221/v4/01/5d/12/015d1265-926e-d1f6-bfcd-89b63215e5b3/mzaf_8285065398996227481.plus.aac.p.m4a","42.jpg"],["是情非情","不必在乎我是誰","AudioPreview221/v4/f0/35/d6/f035d68b-1dbd-e571-c5bd-857f2beb978e/mzaf_17744947128646913465.plus.aac.p.m4a","42.jpg"],["當愛已成往事（李宗盛合唱）","不必在乎我是誰","AudioPreview221/v4/59/66/53/5966530b-09c9-bedc-b602-192c8b5afcde/mzaf_8538010883173241782.plus.aac.p.m4a","42.jpg"],["讓愛人去流浪","不必在乎我是誰","AudioPreview221/v4/cc/8a/6c/cc8a6cb0-db85-7e16-8c67-dea5e6cb3946/mzaf_3803850738150098943.plus.aac.p.m4a","42.jpg"],["醒醒","不必在乎我是誰","AudioPreview221/v4/8a/c1/d3/8ac1d3db-8ce6-3855-c164-25cb866d8ed7/mzaf_12669090986508007653.plus.aac.p.m4a","42.jpg"],["給等最久的人","不必在乎我是誰","AudioPreview221/v4/0f/32/d6/0f32d6e3-17f4-2af7-d8be-bed6c3be65b9/mzaf_13482894819446696681.plus.aac.p.m4a","42.jpg"],["快樂的壞東西","不必在乎我是誰","AudioPreview221/v4/c6/b0/85/c6b0858d-f370-13e9-8297-5e474450211f/mzaf_6135315694243349238.plus.aac.p.m4a","42.jpg"],["只要珍惜","不必在乎我是誰","AudioPreview211/v4/a2/17/4f/a2174f88-7f5b-8e3d-7ba6-93c9b39eefd3/mzaf_8847370073557584519.plus.aac.p.m4a","42.jpg"],["兩個人的路","憶往情深…－新曲+精選","AudioPreview221/v4/13/73/84/137384ed-7ba0-7a0b-43ea-fb0e5bf0ba6b/mzaf_11150345280663009552.plus.aac.p.m4a","43.jpg"],["傷痕","Love, Sandy","AudioPreview221/v4/8b/02/24/8b0224f5-03a9-e339-eab4-ff6d89a53329/mzaf_9411208116260212987.plus.aac.p.m4a","44.jpg"],["這些那些","Love, Sandy","AudioPreview221/v4/9f/d6/4f/9fd64f56-fa1f-c78c-5463-da5cb98baec2/mzaf_16421690764336257031.plus.aac.p.m4a","44.jpg"],["聽說愛情回來過","Love, Sandy","AudioPreview221/v4/21/78/b9/2178b982-56f5-84cf-1609-672ed066b879/mzaf_15587270743115863591.plus.aac.p.m4a","44.jpg"],["知難不退","Love, Sandy","AudioPreview211/v4/b1/43/2b/b1432b51-0f04-d7bd-8a94-951286c33d7a/mzaf_669552019949698858.plus.aac.p.m4a","44.jpg"],["有所謂","Love, Sandy","AudioPreview221/v4/9a/9d/63/9a9d63e7-660f-fb1c-b073-1393baafc619/mzaf_16782235110431312803.plus.aac.p.m4a","44.jpg"],["為你我受冷風吹","Love, Sandy","AudioPreview211/v4/d6/87/fe/d687fecd-fb0f-301d-b567-6df9a77fa088/mzaf_9940298404947938765.plus.aac.p.m4a","44.jpg"],["愛不了多久","Love, Sandy","AudioPreview221/v4/cd/2a/b6/cd2ab6e7-1fe1-5f54-ef23-a42cda63854b/mzaf_14050689172330248795.plus.aac.p.m4a","44.jpg"],["不愛的理由","Love, Sandy","AudioPreview221/v4/d5/bf/37/d5bf3776-49db-f7f4-832a-c1bb8e892cfa/mzaf_18145872900719463692.plus.aac.p.m4a","44.jpg"],["影子情人","Love, Sandy","AudioPreview221/v4/1b/62/0f/1b620fc1-3e53-92da-e6d3-7de9ace1a9a4/mzaf_5952792200071712320.plus.aac.p.m4a","44.jpg"],["夜太黑","夜太黑","AudioPreview211/v4/46/8c/0d/468c0d54-9a89-4876-1a01-ff1b3f5e8fc6/mzaf_14017180233805344026.plus.aac.p.m4a","45.jpg"],["不許哭","夜太黑","AudioPreview211/v4/cd/a6/3b/cda63b8f-6969-21ca-b659-889590f4f98e/mzaf_5243074715245762867.plus.aac.p.m4a","45.jpg"],["誘惑的街","夜太黑","AudioPreview221/v4/64/36/2e/64362ee6-2374-3dfa-e383-d52e197f5c92/mzaf_2464222356262036878.plus.aac.p.m4a","45.jpg"],["我明白（李宗盛合唱）","夜太黑","AudioPreview211/v4/87/ca/3e/87ca3e3b-6759-88d8-66a2-1fb44057f18c/mzaf_17879158770371432353.plus.aac.p.m4a","45.jpg"],["讓我試","夜太黑","AudioPreview211/v4/ad/45/b3/ad45b329-4055-13a8-6c98-2eedd658c807/mzaf_8843578670657249114.plus.aac.p.m4a","45.jpg"],["野風","夜太黑","AudioPreview221/v4/4c/cf/86/4ccf86e6-781f-3e31-bf8d-7d5bdd1b6dd2/mzaf_2022250054699715422.plus.aac.p.m4a","45.jpg"],["我心仍在（杜德偉合唱）","夜太黑","AudioPreview211/v4/80/92/f7/8092f776-e0b3-8b20-0397-9ae047712c87/mzaf_10875922032025076241.plus.aac.p.m4a","45.jpg"],["愈愛愈美麗","夜太黑","AudioPreview221/v4/b5/25/8c/b5258cb8-2f84-41e7-414f-01008257a5c2/mzaf_12789638394790033618.plus.aac.p.m4a","45.jpg"],["我明白（獨唱版）","夜太黑","AudioPreview211/v4/8e/e2/32/8ee23276-5170-3428-895c-e0051e2f4311/mzaf_1031327089889667832.plus.aac.p.m4a","45.jpg"],["鏗鏘玫瑰","鏗鏘玫瑰","AudioPreview221/v4/3f/8f/f2/3f8ff272-baeb-0c80-7fc8-a2cddec3c1e1/mzaf_2681193194276826245.plus.aac.p.m4a","46.jpg"],["理由","鏗鏘玫瑰","AudioPreview211/v4/6a/11/3f/6a113f08-1c98-d050-1007-b3fda43a0db3/mzaf_7820715768706128188.plus.aac.p.m4a","46.jpg"],["Let Go","鏗鏘玫瑰","AudioPreview221/v4/a0/16/a0/a016a0ff-52e7-379e-9388-66daf500fbcc/mzaf_2039980281348096788.plus.aac.p.m4a","46.jpg"],["風箏","鏗鏘玫瑰","AudioPreview211/v4/e1/31/f3/e131f31c-8e33-fa90-ed8c-b3101b58894e/mzaf_4383225854544117014.plus.aac.p.m4a","46.jpg"],["讓一讓","鏗鏘玫瑰","AudioPreview211/v4/88/4b/c9/884bc9c5-765a-6299-bc51-6a85dbae96cb/mzaf_17648982055452845874.plus.aac.p.m4a","46.jpg"],["飛翔","鏗鏘玫瑰","AudioPreview211/v4/f6/c3/33/f6c333cb-5371-23d2-1451-42e1b1dccd38/mzaf_14904185090406237843.plus.aac.p.m4a","46.jpg"],["明白","鏗鏘玫瑰","AudioPreview221/v4/eb/50/45/eb504539-1c3c-d7b5-fd43-cfee76909e01/mzaf_5607316468645771923.plus.aac.p.m4a","46.jpg"],["頹廢","鏗鏘玫瑰","AudioPreview221/v4/4e/ba/c2/4ebac2f6-89bc-720d-4fbf-b01ad4141d40/mzaf_4336671129214602532.plus.aac.p.m4a","46.jpg"],["該不該","鏗鏘玫瑰","AudioPreview221/v4/e9/0e/2b/e90e2bf2-8281-4db3-c204-8112aa644396/mzaf_2544522814270866655.plus.aac.p.m4a","46.jpg"],["飛翔（Power Landing Version）","鏗鏘玫瑰","AudioPreview211/v4/4f/d2/ab/4fd2ab58-a7f7-bbbd-0c51-e9bb63296631/mzaf_3553409666210656202.plus.aac.p.m4a","46.jpg"],["盼你在此","林憶蓮's","AudioPreview125/v4/b6/be/c7/b6bec7bf-0b90-937a-07ce-ab7e2b354dad/mzaf_13431361710924776942.plus.aac.p.m4a","20.jpg"],["至少還有你","林憶蓮's","AudioPreview116/v4/c7/0e/80/c70e80a9-11d5-3377-45c9-60fc07334b2c/mzaf_6606301258719857469.plus.aac.p.m4a","20.jpg"],["沒有人抽菸","林憶蓮's","AudioPreview125/v4/b2/6d/a4/b26da4ea-37c9-d33c-8767-dacd0a6f93e1/mzaf_4067136044909132566.plus.aac.p.m4a","20.jpg"],["愛過我的每一天","林憶蓮's","AudioPreview125/v4/46/7a/85/467a851f-73fd-4276-014d-9a268895ebd1/mzaf_880864613844843527.plus.aac.p.m4a","20.jpg"],["失蹤","林憶蓮's","AudioPreview125/v4/71/ec/82/71ec8278-5ccb-220e-e598-f07333bb30d3/mzaf_17948484478481802075.plus.aac.p.m4a","20.jpg"],["飛的理由","林憶蓮's","AudioPreview115/v4/19/2c/bc/192cbc53-9dbc-1399-be78-e10839c0175d/mzaf_4451940814509925242.plus.aac.p.m4a","20.jpg"],["我坐在這裡","林憶蓮's","AudioPreview125/v4/d5/78/81/d5788169-a582-6871-315e-9f7d00b0315f/mzaf_2524558409452183153.plus.aac.p.m4a","20.jpg"],["不會結束的故事","林憶蓮's","AudioPreview115/v4/c7/90/08/c7900898-f52c-c358-3c0b-1a46be31d6aa/mzaf_11549804154604771344.plus.aac.p.m4a","20.jpg"],["Now or Never","林憶蓮's","AudioPreview115/v4/c9/34/3a/c9343a3c-e6f3-442d-05ee-59e686d94390/mzaf_18186156931808719028.plus.aac.p.m4a","20.jpg"],["至少還有你（Sentimental Version）","林憶蓮's","AudioPreview115/v4/18/f4/1a/18f41aca-0b57-25d1-4c0c-52623cfcb283/mzaf_9836712618173238529.plus.aac.p.m4a","20.jpg"],["存在","2001蓮","AudioPreview115/v4/17/61/c4/1761c4ce-d717-ac2e-a986-42e979a6cda7/mzaf_4134945036333093632.plus.aac.p.m4a","22.jpg"],["Better Man","2001蓮","AudioPreview115/v4/05/f3/99/05f39969-47e5-808f-c364-5264d140b55a/mzaf_562592747916374791.plus.aac.p.m4a","22.jpg"],["遠走高飛","2001蓮","AudioPreview115/v4/6d/14/b3/6d14b3d3-db57-73bf-d422-5e622f703f14/mzaf_2436319685067756171.plus.aac.p.m4a","22.jpg"],["等你說愛我","2001蓮","AudioPreview125/v4/0a/e5/24/0ae5240b-9a0c-1ebc-3810-8b54749de071/mzaf_12575309900195769666.plus.aac.p.m4a","22.jpg"],["不還你","2001蓮","AudioPreview125/v4/8d/5d/fd/8d5dfdf2-5a71-ed64-d368-df147c09686b/mzaf_5084445342608063530.plus.aac.p.m4a","22.jpg"],["重遇","2001蓮","AudioPreview125/v4/b6/46/59/b646594f-86a2-2b51-4ad4-3a87f9e2a8c8/mzaf_1348731347558222060.plus.aac.p.m4a","22.jpg"],["數愛","2001蓮","AudioPreview115/v4/1f/7c/d0/1f7cd064-de28-aaf4-b00a-e5c1ebabb1ff/mzaf_17311847921691414156.plus.aac.p.m4a","22.jpg"],["只有你","2001蓮","AudioPreview115/v4/2c/6f/1a/2c6f1abf-af24-7b14-699f-6c8143453700/mzaf_12048846709633698688.plus.aac.p.m4a","22.jpg"],["與愛長流","2001蓮","AudioPreview125/v4/b4/21/84/b421845f-346c-a968-709d-096e77965af5/mzaf_2914451950560354228.plus.aac.p.m4a","22.jpg"],["站在第一排","原來…","AudioPreview125/v4/79/b9/37/79b93790-d7dc-afae-f9f1-403e966a2d63/mzaf_3435346581603628253.plus.aac.p.m4a","47.jpg"],["默讀傷悲","原來…","AudioPreview115/v4/09/6b/ad/096bad51-f0d9-3567-562f-8ffc27700637/mzaf_16537834718273424707.plus.aac.p.m4a","47.jpg"],["我的心在跳舞","原來…","AudioPreview125/v4/57/1b/3a/571b3a23-4690-2cc8-67fa-a4f5d806efe7/mzaf_7884772145105495670.plus.aac.p.m4a","47.jpg"],["再一個夜晚","原來…","AudioPreview125/v4/d2/9d/80/d29d80b3-9300-80af-ec54-93011368c43d/mzaf_3406484293511943492.plus.aac.p.m4a","47.jpg"],["I'm Not Strong Enough","原來…","AudioPreview115/v4/fe/7a/c7/fe7ac7e2-5d80-9313-3310-bba51f6395bf/mzaf_7129932880912993795.plus.aac.p.m4a","47.jpg"],["紙飛機","原來…","AudioPreview125/v4/f0/c3/6c/f0c36c54-ea1d-56b9-72da-ca5ec6622085/mzaf_819423628524265424.plus.aac.p.m4a","47.jpg"],["十二小時不下雨","原來…","AudioPreview115/v4/ae/6b/99/ae6b9960-43ef-8784-cdc1-d3934670f011/mzaf_5437515995389065787.plus.aac.p.m4a","47.jpg"],["It Wasn't Meant to Be","原來…","AudioPreview125/v4/0a/9e/95/0a9e95e7-05cd-7aac-27f6-62d7a421da73/mzaf_3343137053738391796.plus.aac.p.m4a","47.jpg"],["捨不得說再見","原來…","AudioPreview125/v4/a9/25/25/a92525b8-75d1-bb0a-fb41-bccec54241e4/mzaf_9539111481610532087.plus.aac.p.m4a","47.jpg"],["回到原來","原來…","AudioPreview125/v4/99/69/da/9969dabd-fed7-fd9c-d527-b377ba0d1766/mzaf_11518847656180016405.plus.aac.p.m4a","47.jpg"],["明明","原來…","AudioPreview125/v4/aa/28/58/aa2858b8-b1be-3a49-4682-683418c7082f/mzaf_7503807961029030933.plus.aac.p.m4a","47.jpg"],["一個人","呼吸","AudioPreview115/v4/b9/75/26/b975268f-e73e-7a8c-b583-6645187ab5fe/mzaf_9976684581011228841.plus.aac.p.m4a","48.jpg"],["面對面","呼吸","AudioPreview125/v4/63/4f/e2/634fe293-272f-7aba-4782-af98c3d49cb8/mzaf_7837334638018184891.plus.aac.p.m4a","48.jpg"],["日子","呼吸","AudioPreview125/v4/10/14/15/1014150d-284f-c205-f732-cf260c7ffd1b/mzaf_15005236549685761701.plus.aac.p.m4a","48.jpg"],["詞不達意","呼吸","AudioPreview125/v4/23/c1/4e/23c14e54-6654-eb62-ae4e-cfc897d3afc4/mzaf_3801057165297560056.plus.aac.p.m4a","48.jpg"],["南方的風","呼吸","AudioPreview125/v4/73/df/33/73df3393-9f67-acd1-d054-c569da0dd1d2/mzaf_7774968711692351531.plus.aac.p.m4a","48.jpg"],["放開手","呼吸","AudioPreview125/v4/9d/a1/60/9da16055-02df-8475-d22c-be0468496b79/mzaf_4944964884912708538.plus.aac.p.m4a","48.jpg"],["箴言","呼吸","AudioPreview115/v4/df/ec/cd/dfeccd0b-dd53-e77d-f295-5d96965411c5/mzaf_5425887000314602217.plus.aac.p.m4a","48.jpg"],["要不要","呼吸","AudioPreview115/v4/d4/a3/ae/d4a3aef9-9943-4793-c988-b7f859b487b0/mzaf_15523123472711948909.plus.aac.p.m4a","48.jpg"],["日子（Q Mix）","呼吸","AudioPreview115/v4/6d/89/08/6d8908a6-66e0-3e36-127f-1cb3d5ec681c/mzaf_2162520726089088915.plus.aac.p.m4a","48.jpg"],["呼吸","呼吸","AudioPreview115/v4/9c/a4/33/9ca433a3-34b0-0b29-e7d5-10dd9c3a2e0a/mzaf_7110756630632208292.plus.aac.p.m4a","48.jpg"],["斷線","呼吸","AudioPreview115/v4/30/7a/b3/307ab385-2f51-c704-6705-3c25ea95dcea/mzaf_15753071313193708908.plus.aac.p.m4a","48.jpg"],["相信","呼吸","AudioPreview115/v4/6a/ab/bd/6aabbdec-6c7e-e49b-d9aa-05cc6c4b8376/mzaf_4534089610371428490.plus.aac.p.m4a","48.jpg"],["玩伴","呼吸","AudioPreview125/v4/28/7b/98/287b98c4-46ef-1e48-22db-b11e034aa719/mzaf_10316613811363713007.plus.aac.p.m4a","48.jpg"],["一個人（不安份 Mix）","呼吸","AudioPreview115/v4/2e/e9/d9/2ee9d9a5-68fc-a22d-3b46-f52267e4bac4/mzaf_16621538281816056581.plus.aac.p.m4a","48.jpg"],["無言歌","蓋亞","AudioPreview125/v4/91/08/17/91081740-495c-2f9f-6654-0931c4bc6636/mzaf_13648634182234858161.plus.aac.p.m4a","19.jpg"],["愛笑了","蓋亞","AudioPreview115/v4/6b/a3/1c/6ba31caf-b185-4766-b7ea-b13a6699b67f/mzaf_2771630673869809064.plus.aac.p.m4a","19.jpg"],["紅眼眶","蓋亞","AudioPreview125/v4/ad/8c/b3/ad8cb3c4-acb4-7786-947f-6cb09d20d371/mzaf_12122861607233972191.plus.aac.p.m4a","19.jpg"],["也許","蓋亞","AudioPreview125/v4/fd/26/62/fd26625f-0106-b895-098b-39a85d3fa8af/mzaf_15333347186652296005.plus.aac.p.m4a","19.jpg"],["灰","蓋亞","AudioPreview115/v4/f3/91/14/f3911418-8393-2663-035e-a51f68e14002/mzaf_12953232550752579211.plus.aac.p.m4a","19.jpg"],["寂寞擁擠","蓋亞","AudioPreview125/v4/c6/bf/bb/c6bfbbac-503c-b09d-248a-cf2536ee8c37/mzaf_5877878065949619761.plus.aac.p.m4a","19.jpg"],["蓋亞","蓋亞","AudioPreview115/v4/f4/f5/ea/f4f5eab4-067b-418d-8823-1f4a8b2d46c4/mzaf_14219516991995704470.plus.aac.p.m4a","19.jpg"],["柿子","蓋亞","AudioPreview115/v4/97/39/4b/97394b42-5461-2379-5018-ac9df65a6129/mzaf_11192743311672990048.plus.aac.p.m4a","19.jpg"],["假釋","蓋亞","AudioPreview115/v4/e3/a0/9c/e3a09c98-1ea0-ddc9-ac8e-2485482027f4/mzaf_13082012714032772023.plus.aac.p.m4a","19.jpg"],["Stay","蓋亞","AudioPreview115/v4/f3/63/70/f3637085-a16c-b5f5-323d-89319e87f60a/mzaf_10893688888111054140.plus.aac.p.m4a","19.jpg"],["太陽系","0","AudioPreview126/v4/9e/02/eb/9e02eb43-9a6d-d05f-c3b6-d7f8eefee512/mzaf_12259317716785348381.plus.aac.p.m4a","49.jpg"],["纖維","0","AudioPreview126/v4/59/dc/7c/59dc7cb3-d811-08dc-ce92-4d86c3b382a9/mzaf_9212380494050726406.plus.aac.p.m4a","49.jpg"],["晨光","0","AudioPreview116/v4/07/c9/1e/07c91e18-eacf-f043-daa0-6eff5d8c0f4d/mzaf_7714537128011002007.plus.aac.p.m4a","49.jpg"],["沙文","0","AudioPreview126/v4/19/fc/a9/19fca9bc-94d2-c252-37cf-a0639f19cf44/mzaf_5100944592557944933.plus.aac.p.m4a","49.jpg"],["歸零","0","AudioPreview126/v4/66/19/f6/6619f622-272f-647f-dd54-5a66085e4b54/mzaf_18083106722812177084.plus.aac.p.m4a","49.jpg"],["幻覺動物","0","AudioPreview116/v4/36/55/3f/36553f9b-a132-8b43-ff4b-2d4dda62a93e/mzaf_18105633382798237005.plus.aac.p.m4a","49.jpg"],["魅惑","0","AudioPreview126/v4/aa/fd/1c/aafd1c86-4c9c-40b9-3846-73f530aed202/mzaf_8310216233225538588.plus.aac.p.m4a","49.jpg"],["一呼⋯一吸","0","AudioPreview126/v4/ac/fb/26/acfb2648-6788-75c9-eaa1-f09f19e881f8/mzaf_3148729483377912584.plus.aac.p.m4a","49.jpg"],["breathe in... breathe out","0","AudioPreview126/v4/72/88/5c/72885c69-e511-ee73-da58-9921063e4869/mzaf_2394752251046827471.plus.aac.p.m4a","49.jpg"],["rivers","0","AudioPreview126/v4/4d/72/34/4d72347d-743d-d4fd-4349-026ce7022d16/mzaf_5100956440995042196.plus.aac.p.m4a","49.jpg"],["Angels","0","AudioPreview126/v4/5f/2b/65/5f2b6545-a86d-53fe-c24d-4e233bb750c7/mzaf_2765159595767135151.plus.aac.p.m4a","49.jpg"],["出會わずにいられない","Simple","AudioPreview211/v4/a0/2c/91/a02c9127-f7d4-e77d-45d5-c3727c0664ee/mzaf_3616098668187980786.plus.aac.p.m4a","50.jpg"],["I Love You につつまれて","Simple","AudioPreview211/v4/77/b6/1d/77b61d93-5c6c-3602-3074-963f716bdf23/mzaf_6790971423146562283.plus.aac.p.m4a","50.jpg"],["Sweet Blue","Simple","AudioPreview221/v4/5c/3f/41/5c3f4153-68dd-3cc9-f0c2-0b2042703dfa/mzaf_16433296298480886287.plus.aac.p.m4a","50.jpg"],["My Dear My Love","Simple","AudioPreview221/v4/0e/08/1c/0e081c42-7ffa-0289-bd02-c3e229a6ef6d/mzaf_121640993221927285.plus.aac.p.m4a","50.jpg"],["決心~Re-Mix Version","Simple","AudioPreview211/v4/c2/fa/b4/c2fab4ac-0ff2-7227-7a0a-1b066406842d/mzaf_13000319016757416281.plus.aac.p.m4a","50.jpg"],["もしもあなたに逢わなければ","Simple","AudioPreview221/v4/11/60/13/11601335-c62b-8b2a-c158-d1a4d61a3a35/mzaf_1513861941300598912.plus.aac.p.m4a","50.jpg"],["あなたに贈る","Simple","AudioPreview221/v4/a3/52/f1/a352f178-f637-c983-628b-f672699c6abf/mzaf_5388603365650715266.plus.aac.p.m4a","50.jpg"],["シンプル","Simple","AudioPreview211/v4/a2/73/ab/a273ab2e-0442-4c8d-a07b-75f8bc511901/mzaf_15689280068084119411.plus.aac.p.m4a","50.jpg"],["どこまでもこの道を","Simple","AudioPreview221/v4/23/16/d2/2316d2a4-48f1-5b21-7699-0601ad549d6b/mzaf_10248659138760806437.plus.aac.p.m4a","50.jpg"],["だからって…","だからって…","AudioPreview211/v4/79/d1/15/79d11513-215c-99c0-190d-512e498c4669/mzaf_3214378709903157286.plus.aac.p.m4a","51.jpg"],["どうしてよ","どうしてよ","AudioPreview211/v4/2d/cb/3b/2dcb3b68-cd2d-5084-4344-e32d36bffe41/mzaf_8150985623001925962.plus.aac.p.m4a","52.jpg"],["I Still Believe","愛上一個不回家的人","AudioPreview125/v4/66/e4/c0/66e4c02f-7324-eb7e-7f51-9fffa4f92a68/mzaf_4229492860988158830.plus.aac.p.m4a","40.jpg"],["Love and Life and You and Me","都市心","AudioPreview125/v4/78/16/50/78165091-a2fa-d2e8-9fcc-b80243fdc19b/mzaf_10529610101336393982.plus.aac.p.m4a","41.jpg"],["Never Give Up On Love","Open Up","AudioPreview221/v4/29/96/a0/2996a064-3797-8e3f-940f-d03deead3d65/mzaf_16366293819564541175.plus.aac.p.m4a","18.jpg"],["Steal a Kiss","Open Up","AudioPreview211/v4/78/d5/3f/78d53ffe-03e1-7e1f-0ccb-dbac637c0f94/mzaf_6430292009441300995.plus.aac.p.m4a","18.jpg"],["Pieces of Mind","Open Up","AudioPreview211/v4/d8/58/54/d8585444-80c9-d271-8e12-32f6ad7c8d6c/mzaf_13057826074726216925.plus.aac.p.m4a","18.jpg"],["Remember","Open Up","AudioPreview211/v4/01/c1/dc/01c1dc21-6819-b404-4177-98ac53c79c98/mzaf_5609273318551164849.plus.aac.p.m4a","18.jpg"],["Heart Beat","Open Up","AudioPreview211/v4/6d/46/87/6d4687eb-f964-c870-8975-11912477616d/mzaf_9523444827204088996.plus.aac.p.m4a","18.jpg"],["Tokyo Gray Line","Open Up","AudioPreview211/v4/5a/7e/36/5a7e3652-8122-438b-e963-4e901e1fab65/mzaf_7325492567887179366.plus.aac.p.m4a","18.jpg"],["Go for It!","Open Up","AudioPreview221/v4/cd/d7/77/cdd7771c-2861-eac4-ac38-c295411a2395/mzaf_17269672591090036534.plus.aac.p.m4a","18.jpg"],["大好きな人生","Open Up","AudioPreview211/v4/37/30/5f/37305f08-6907-b623-f571-4a2386250da1/mzaf_15998239000204953845.plus.aac.p.m4a","18.jpg"],["I'll Never Forget You","Open Up","AudioPreview221/v4/0e/17/ef/0e17efde-b32f-cdd3-a61b-f70867ffe58a/mzaf_15214131522348103544.plus.aac.p.m4a","18.jpg"],["You Don't Bring Me Flowers（杜德偉合唱）","All For You","AudioPreview125/v4/13/ab/b7/13abb7fd-209e-005a-de2c-4028d4f2027b/mzaf_12023934700122231038.plus.aac.p.m4a","55.jpg"],["From Now On（張國榮合唱）","滾石最賣座英文主打歌全紀錄之英雄美人","AudioPreview115/v4/0f/3a/90/0f3a9073-b0e9-9a44-432d-acf912cb21b6/mzaf_16613558467330674467.plus.aac.p.m4a","59.jpg"],["We Are One（張惠妹、那英、蔡健雅合唱）","We Are One（張惠妹、那英、蔡健雅）","AudioPreview116/v4/a7/07/cd/a707cda8-f519-36c0-d9a4-2a8c0033bc6f/mzaf_4637803700240106364.plus.aac.p.m4a","60.jpg"],["Within You'll Remain","陪著我走","AudioPreview115/v4/f3/eb/4f/f3eb4f5e-3391-04f7-dd48-0a874ca3bcbf/mzaf_10281953694994927357.plus.aac.p.m4a","17.jpg"],["玫瑰香","紅玫瑰白玫瑰電影原聲帶","AudioPreview125/v4/06/1b/6f/061b6f3d-7c25-2c83-8e69-99a77a923307/mzaf_5396387964969324566.plus.aac.p.m4a","65.jpg"],["相愛時候到了","滿天星音樂, Vol.1（國語版）","AudioPreview221/v4/9b/ec/8b/9bec8bd2-a6db-0235-d8d4-574930ff4a9a/mzaf_1912617318575441214.plus.aac.p.m4a","66.jpg"],["春雨","滿天星音樂, Vol.1（國語版）","AudioPreview211/v4/c6/a2/a7/c6a2a7d8-3ef8-1265-0e26-f03695f27981/mzaf_14638849195725649230.plus.aac.p.m4a","66.jpg"],["盛夏光年","女也","AudioPreview115/v4/d4/09/c7/d409c793-b1d7-0f22-1a6d-42cc9456239c/mzaf_10687835286723773644.plus.aac.p.m4a","67.jpg"],["我不能忘記你","《記憶大師》電影原聲音樂|梁翹柏作品","AudioPreview115/v4/6c/08/d9/6c08d968-2488-4260-ce3c-bb453e682a40/mzaf_5074393552156091682.plus.aac.p.m4a","69.jpg"],["是你治癒了我的孤單","不完全自救手冊","AudioPreview221/v4/73/2b/3d/732b3d34-8e9f-9b21-5574-2f4f054b3e69/mzaf_15423579868819571938.plus.aac.p.m4a","70.jpg"],["愛的味道","愛的味道 (國) - EP","AudioPreview115/v4/85/90/34/85903494-ae6d-a566-ee84-83f71ef93ff4/mzaf_2873442344441724587.plus.aac.p.m4a","77.jpg"],["雙影","電視劇《如懿傳》主題曲","AudioPreview221/v4/af/ed/c0/afedc0e0-be6b-67ba-5a47-09977b87b225/mzaf_12658259923617611252.plus.aac.p.m4a","78.jpg"],["I Will Always Love You","I Swear 愛是唯一","AudioPreview125/v4/23/6a/0f/236a0fac-16db-9de9-028f-fe80c044d242/mzaf_3211115724358406871.plus.aac.p.m4a","71.jpg"],["I Swear（齊豫、劉美君、杜麗莎合唱）","I Swear 愛是唯一","AudioPreview125/v4/20/29/24/20292410-a271-15d4-e3a0-6edcfb13922d/mzaf_5916525837526567147.plus.aac.p.m4a","71.jpg"],["Brave","I Swear 愛是唯一","AudioPreview125/v4/4d/e7/88/4de788b2-36a9-2d81-bbd7-d1adba3cafc0/mzaf_8655133970849379624.plus.aac.p.m4a","71.jpg"],["(Was It) Only Just a Dream","I Swear 愛是唯一","AudioPreview115/v4/28/9b/66/289b6614-a9ca-ff4d-7248-757e1bf2c715/mzaf_17944787008693374052.plus.aac.p.m4a","71.jpg"],["Cuts Both Ways","I Swear 愛是唯一","AudioPreview125/v4/43/7d/c4/437dc489-4dae-5618-f874-b62daf3a69a5/mzaf_17129989898822386743.plus.aac.p.m4a","71.jpg"],["When Can I See You","I Swear 愛是唯一","AudioPreview125/v4/bd/58/21/bd582100-3cac-2e70-3920-ff609190f724/mzaf_15010761070187498978.plus.aac.p.m4a","71.jpg"],["In Another Life","I Swear 愛是唯一","AudioPreview125/v4/68/65/64/68656487-a443-aedd-84bd-62a11c6f4c3c/mzaf_8800897473536722109.plus.aac.p.m4a","71.jpg"],["From Now On","I Swear 愛是唯一","AudioPreview125/v4/3d/ad/c3/3dadc3ed-cfa4-0f33-6205-ea64777d9189/mzaf_476999459384639942.plus.aac.p.m4a","71.jpg"],["Hero","I Swear 愛是唯一","AudioPreview115/v4/66/ad/7d/66ad7d42-5a60-e8e5-8de2-f496d24cb778/mzaf_14978482583836755654.plus.aac.p.m4a","71.jpg"],["Rhythm of My Heart","Wonderful World 美妙世界","AudioPreview125/v4/00/83/80/0083804b-a10a-b051-6754-de689b212176/mzaf_14285436552536869124.plus.aac.p.m4a","72.jpg"],["What a Wonderful World（齊豫、劉美君合唱）","Wonderful World 美妙世界","AudioPreview115/v4/74/17/64/74176490-9268-6443-6026-62db6d69531a/mzaf_12989951619740946322.plus.aac.p.m4a","72.jpg"],["Waiting For","Wonderful World 美妙世界","AudioPreview115/v4/e9/4c/03/e94c034b-1f62-f109-a7d3-28289c6df268/mzaf_13517078986818675642.plus.aac.p.m4a","72.jpg"],["The Rose（齊豫合唱）","Wonderful World 美妙世界","AudioPreview115/v4/d5/7c/d7/d57cd74c-e37d-c4eb-a927-6386e7cf1d75/mzaf_17061318381689030331.plus.aac.p.m4a","72.jpg"],["Take a Bow","Wonderful World 美妙世界","AudioPreview125/v4/54/be/70/54be70ab-a1e1-5dcb-06b0-01ab05aa3bc7/mzaf_18167482768896543887.plus.aac.p.m4a","72.jpg"],["Seasons of Love","Wonderful World 美妙世界","AudioPreview115/v4/e8/a8/62/e8a8629c-5108-b049-74dd-358fd665024e/mzaf_15496378273795337648.plus.aac.p.m4a","72.jpg"],["Because You Loved Me","Wonderful World 美妙世界","AudioPreview125/v4/36/b2/04/36b204fb-6359-2c3d-2c03-4efd06d2048f/mzaf_1962684081486692706.plus.aac.p.m4a","72.jpg"],["If You Don't Know Me By Now","Wonderful World 美妙世界","AudioPreview115/v4/47/25/d5/4725d500-60ee-fb74-9d87-8ecb31b8ddd4/mzaf_6537901335308277681.plus.aac.p.m4a","72.jpg"],["Daddy's Home","Wonderful World 美妙世界","AudioPreview115/v4/40/6e/e3/406ee3be-7342-06c4-e435-804af7564df1/mzaf_8782960027255481531.plus.aac.p.m4a","72.jpg"],["To Love Somebody","Wonderful World 美妙世界","AudioPreview125/v4/a6/7a/df/a67adf3e-ab54-8fdb-8112-8e0dcbf7a5c1/mzaf_9546815871184214660.plus.aac.p.m4a","72.jpg"],["難忘您","難忘您華納白金經典十五首","AudioPreview125/v4/00/48/82/0048820a-4430-7012-e4ff-7d413e3e2d96/mzaf_12378207309642285907.plus.aac.p.m4a","73.jpg"],["我仍說願意","新裝憶蓮","AudioPreview125/v4/fe/e6/60/fee66019-468c-e597-dbcf-552b804cac02/mzaf_3861425750866681975.plus.aac.p.m4a","75.jpg"]];
const SONG={base:'https://audio-ssl.itunes.apple.com/itunes-assets/',el:new Audio(),on:false,cur:null,bag:[],bad:0,failed:false,unlocked:false,vol:0};
SONG.el.preload='auto';
/* 瀏覽器規定要有使用者操作才能出聲，所以在第一次點擊時先解鎖 */
function unlockSong(){if(SONG.unlocked)return;SONG.unlocked=true;if(SONG.on)return;
  SONG.el.src='data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQIAAAAAAA==';SONG.el.play().catch(()=>{})}
/* 封面：放在網站的 covers 資料夾，會出現在歌名卡片、唱片中心和旁邊立著的唱片封套 */
const slvTex=sleeve.material.map;let coverImg=null;
function paintCover(img){
  const g=recTex.g,k=slvTex.g,W=slvTex.image.width;coverImg=img;recTex.draw(g,256,256);slvTex.draw(k,W,W);
  if(img){const n=Math.min(img.naturalWidth,img.naturalHeight),x=(img.naturalWidth-n)/2,y=(img.naturalHeight-n)/2;
    k.drawImage(img,x,y,n,n,0,0,W,W);g.save();g.beginPath();g.arc(128,128,50,0,7);g.clip();g.drawImage(img,x,y,n,n,78,78,100,100);g.restore();g.fillStyle='#1d1b1a';g.beginPath();g.arc(128,128,4,0,7);g.fill()}
  recTex.needsUpdate=slvTex.needsUpdate=true}
function showCover(file){const im=$('#sCover');im.hidden=true;im.onload=()=>{im.hidden=false;if(!LOCAL||im.src.startsWith('data:'))paintCover(im)};im.onerror=()=>{im.hidden=true;paintCover(null)};im.src=LOCAL&&window.COVERS?COVERS[file]:'covers/'+file}
/* 直接雙擊 index.html 時，瀏覽器不准把圖片檔貼進 3D 畫面，改讀這份內嵌封面；網站上不會載入 */
const LOCAL=location.protocol==='file:';if(LOCAL){const s=document.createElement('script');s.src='covers-local.js';document.head.append(s)}
function nextSong(){
  if(!SONG.bag.length){SONG.bag=SONGS.map((_,i)=>i);for(let i=SONG.bag.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[SONG.bag[i],SONG.bag[j]]=[SONG.bag[j],SONG.bag[i]]}}
  startSong(SONGS[SONG.bag.pop()])}
function startSong(s,secret){SONG.cur=s;badSong=null;SONG.on=true;SONG.vol=0;SONG.el.volume=0;SONG.el.src=SONG.base+s[2];
  const src=SONG.el.src;SONG.el.play().then(()=>{if(SONG.el.src===src)SONG.bad=0}).catch(e=>{
    if(SONG.el.src!==src||e.name==='AbortError')return;
    if(e.name==='NotAllowedError'){stopSong();SONG.unlocked=false}else songError()});
  if(secret){paintCover(null);$('#song').hidden=true;return}
  $('#sTitle').textContent=s[0];$('#sAlbum').textContent='專輯《'+s[1]+'》';showCover(s[3]);
  $('#sLink').href='https://music.apple.com/tw/search?term='+encodeURIComponent('林憶蓮 '+s[0].replace(/[（(].*$/,''));
  $('#song').hidden=false;
}
function stopSong(){SONG.on=false;SONG.cur=null;SONG.el.pause();$('#song').hidden=true}
/* 連續 3 首讀不到（例如沒有網路）就改放內建音樂，一分鐘後再試 */
let badSong=null;
function songError(){if(!SONG.on||badSong===SONG.cur)return;badSong=SONG.cur; // 同一首只算一次失敗
  if(++SONG.bad>=3){stopSong();SONG.failed=true;SONG.bad=0;setTimeout(()=>SONG.failed=false,60000);if(QUIZ.on){$('#qAsk').textContent='現在讀不到歌曲';$('#qMsg').textContent='檢查網路後，再玩一次看看';$('#qOpts').innerHTML='';$('#qNext').textContent='再玩一次';$('#qNext').hidden=false;QUIZ.end=true}}else if(QUIZ.on){QUIZ.n--;quizNext()}else nextSong()}
SONG.el.addEventListener('error',()=>{if(SONG.cur)songError()});
SONG.el.addEventListener('ended',()=>{if(!SONG.on)return;if(QUIZ.on){SONG.el.currentTime=0;SONG.el.play().catch(()=>{});return}if(S.now<S.next||S.status!=='idle')nextSong();else stopSong()});
function stepSong(dt){
  const want=(QUIZ.on||S.at==='vinyl'&&!S.seg)&&S.sound&&SONG.unlocked&&!SONG.failed;
  if(QUIZ.on){if(want&&!SONG.on&&!QUIZ.end&&QUIZ.song)startSong(QUIZ.song,true)}else if(want&&!SONG.on&&S.t>.9&&S.now<S.next)nextSong();
  if(!SONG.on)return;
  SONG.vol=clamp(SONG.vol+(want?dt/.8:-dt/.6),0,1);SONG.el.volume=SONG.vol*.75;
  if(!want&&SONG.vol<=0)return stopSong();
  const D=SONG.el.duration;$('#sBar').style.transform=`scaleX(${D>0?SONG.el.currentTime/D:0})`;
}
$('#sNext').onclick=()=>{S.next=Math.max(S.next,S.now+60);sfx('needle');nextSong()};

/* ============ 介面 ============ */
const btns=[...document.querySelectorAll('#dock button')],bubble=$('#bubble');let bubT=0;
function mark(){btns.forEach(b=>b.setAttribute('aria-pressed',b.dataset.a===S.act))}
const stB=$('#bState'),stM=$('#states'),stBs=[...stM.querySelectorAll('button')];
function stateBtns(){stBs.forEach(b=>b.setAttribute('aria-pressed',b.dataset.s===S.status))}
const thB=$('#bTheme'),thM=$('#themes'),wxB=$('#bWx'),wxM=$('#weather'),pops=[[stB,stM],[thB,thM],[wxB,wxM],[$('#bPlay'),$('#play')]];
const nightSync=()=>{SKY.manual=false;const n=sunNow().n>.5;period=n;if(S.night!==n)setNight(n);weatherChip()};
$('#cities').innerHTML=Object.keys(CITY).map(c=>`<button data-c="${c}">${c}</button>`).join('');
wxM.querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>{startAudio();sfx('tap');setCity(b.dataset.c)});
wxM.querySelectorAll('[data-w]').forEach(b=>b.onclick=()=>{startAudio();sfx('tap');SKY.force=b.dataset.w;setKind(b.dataset.w)});
$('#wHour').oninput=e=>{SKY.hour=+e.target.value;$('#wClock').textContent=fmtH(SKY.hour);nightSync()};
$('#wBack').onclick=()=>{sfx('tap');SKY.force=null;SKY.hour=null;$('#wClock').textContent='現在';$('#wHour').value=hourNow();setKind(SKY.real?SKY.real.kind:'clear',SKY.real?.wind);nightSync()};
function menu(w){pops.forEach(p=>{const o=p[1]===w;p[1].hidden=!o;p[0].setAttribute('aria-expanded',o)})}
pops.forEach(p=>p[0].onclick=()=>{startAudio();menu(p[1].hidden?p[1]:null)});
thM.querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>{startAudio();sfx('lamp');switchTheme(b.dataset.t);if(W<=900)menu(null)});
stBs.forEach(b=>b.onclick=()=>{startAudio();sfx('tap');LIVE.hold=performance.now()+20000;setAgent(b.dataset.s);if(W<=900)menu(null)});
addEventListener('pointerdown',e=>{if(!pops.some(p=>p[0].contains(e.target)||p[1].contains(e.target)))menu(null)});
addEventListener('keydown',e=>{const p=pops.find(p=>!p[1].hidden);if(e.key==='Escape'&&p){menu(null);p[0].focus()}});
function setStatus(s){$('#status').textContent=s}
function say(s,d=3.6){bubble.textContent=s;bubT=S.now+d;bubble.classList.add('on')}function hideBubble(){bubT=0;bubble.classList.remove('on')}
btns.forEach(b=>b.addEventListener('click',()=>{startAudio();sfx('tap');go(b.dataset.a)}));
function tog(id,on,txt){const b=$(id);b.setAttribute('aria-pressed',on);b.querySelector('span').textContent=txt}
function toggleLamp(v){S.lampOn=v===undefined?!S.lampOn:v;tog('#bLamp',S.lampOn,S.lampOn?'關燈':'開燈');sfx('lamp')}
function setNight(n){S.night=n;document.body.classList.toggle('night',n);tog('#bDay',n,n?'換白天':'換夜晚');toggleLamp(n)}
function viewBtn(){if(!isHome())$('#hint').classList.add('gone');tog('#bView',!!cam.follow,isHome()?'看 Muse':'全景')}
$('#bCall').onclick=()=>{startAudio();callMuse()};
$('#pQuiz').onclick=quizStart;$('#qNext').onclick=()=>{startAudio();sfx('tap');if(QUIZ.end)quizStart();else quizNext()};$('#qClose').onclick=()=>{quizStop();S.next=S.now+60};$('#pBall').onclick=()=>{menu(null);throwBall()};$('#pShot').onclick=takeShot;$('#shotClose').onclick=()=>$('#shot').close();
document.querySelectorAll('#gifts button').forEach(b=>b.onclick=()=>{startAudio();sfx('tap');menu(null);giveGift(b.dataset.g)});$('#eggHat').onclick=()=>{EGG.wear=!EGG.wear;try{localStorage.setItem('muse-hat',EGG.wear?'1':'0')}catch(e){}setHat();eggList()};
$('#bView').onclick=()=>{startAudio();sfx('tap');if(isHome()){cam.follow=1;cam.tZ=W<700?3.1:2.3;viewBtn()}else home()};
$('#bLamp').onclick=()=>{startAudio();toggleLamp()};
$('#bDay').onclick=()=>{startAudio();const n=!S.night;SKY.manual=n!==(sunNow().n>.5);setNight(n);weatherChip()};
$('#bSnd').onclick=()=>{S.sound=!S.sound;startAudio();if(AC_)out.gain.setTargetAtTime(S.sound?.8:0,AC_.currentTime,.05);tog('#bSnd',S.sound,S.sound?'關聲音':'開聲音');sfx('tap')};
addEventListener('keydown',e=>{if(e.ctrlKey||e.metaKey||e.altKey)return;const i='123456'.indexOf(e.key);if(i>=0&&e.key.length===1)btns[i].click();else if(e.key==='ArrowLeft')cam.tAz-=.3;else if(e.key==='ArrowRight')cam.tAz+=.3;else if(e.key==='ArrowUp')cam.tEl=clamp(cam.tEl+.12,.28,1.2);else if(e.key==='ArrowDown')cam.tEl=clamp(cam.tEl-.12,.28,1.2);else return;viewBtn()});
canvas.addEventListener('pointerup',()=>viewBtn());
addEventListener('resize',resize);
document.addEventListener('visibilitychange',()=>{if(SONG.on)document.hidden?SONG.el.pause():S.sound&&SONG.el.play().catch(()=>{});if(AC_)document.hidden?AC_.suspend():S.sound&&AC_.resume()});

/* ============ 節日佈置 ============
   各城市所在國家的主要節日。start＝提早幾天佈置；節日結束三天後自動拿掉 */
const CC={台北:'TW',彰化:'TW',香港:'HK',倫敦:'GB',曼谷:'TH',東京:'JP',費城:'US',怡保:'MY',墨爾本:'AU'},CCN={TW:'台灣',HK:'香港',GB:'英國',TH:'泰國',JP:'日本',US:'美國',MY:'馬來西亞',AU:'澳洲'};
/* 農曆、伊斯蘭曆、印度曆與泰曆節日的國曆日期（馬來西亞與泰國的日期以官方公告為準） */
const MOVE={lny:{2027:'2-6',2028:'1-26',2029:'2-13',2030:'2-3'},lantern:{2027:'2-20',2028:'2-9',2029:'2-27',2030:'2-17'},dragon:{2027:'6-9',2028:'5-28',2029:'6-16',2030:'6-5'},moon:{2027:'9-15',2028:'10-3',2029:'9-22',2030:'9-12'},
  raya:{2027:'3-10',2028:'2-27',2029:'2-15',2030:'2-5'},deepavali:{2027:'10-28',2028:'10-17',2029:'11-5',2030:'10-26'},krathong:{2027:'11-13',2028:'11-1',2029:'11-20',2030:'11-9'}};
function easter(y){const a=y%19,b=y/100|0,c=y%100,d=b>>2,e=b%4,f=(b+8)/25|0,g=(b-f+1)/3|0,h=(19*a+b-d-g+15)%30,i=c>>2,k=c%4,l=(32+2*e+2*i-h-k)%7,m=(a+11*h+22*l)/451|0,n=h+l-7*m+114;return(n/31|0)+'-'+(n%31+1)}
const thanks=y=>{const w=new Date(Date.UTC(y,10,1)).getUTCDay();return'11-'+(1+(4-w+7)%7+21)};
const HX={red:'#c9372c',gold:'#f2c14e',green:'#2f7d4f',white:'#fffdf7',blue:'#2f6ea5',orange:'#f08c2e',dark:'#2d2925',coral:'#f2a093',mint:'#9ed8c3',sky:'#8cc7dd',pine:'#2c6b47',brown:'#7d4c2b',lemon:'#f7dc6f',cream:'#fff2d4'};
const HOLS=[
  {id:'newyear',name:'跨年與新年',cc:'TW HK GB TH US MY AU',day:()=>'1-1',start:4,corner:'none',floor:'balloons',wall:'year',shelf:'none',flags:['gold','white','mint','coral'],hat:'party',sky:'fire',line:'Happy New Year!'},
  {id:'shogatsu',name:'日本新年',cc:'JP',day:()=>'1-1',start:4,floor:'kadomatsu',wall:'shimenawa',shelf:'kagami',flags:['red','white'],sky:'none',line:'Happy New Year! 麻糬烤好了'},
  {id:'lny',name:'農曆新年',cc:'TW HK MY',start:10,corner:'lanterns',floor:'oranges',wall:'spring',shelf:'envelopes',flags:['red','gold'],sky:'fire',line:'恭喜發財！紅包……不是，祝福拿來'},
  {id:'lantern',name:'元宵節',cc:'TW HK',start:4,corner:'lanterns2',floor:'tangyuan',wall:'moonstar',shelf:'none',flags:['red','lemon','mint','coral'],sky:'lantern',line:'元宵節要吃湯圓、看花燈'},
  {id:'hina',name:'女兒節',cc:'JP',day:()=>'3-3',start:7,floor:'hishimochi',wall:'fans',shelf:'hina',flags:['coral','white','mint'],line:'桃子的節日，粉粉的真好看'},
  {id:'raya',name:'開齋節',cc:'MY',start:7,corner:'none',floor:'pelita',wall:'crescent',shelf:'ketupat',flags:['green','gold','white'],line:'Selamat Hari Raya！來吃馬來粽'},
  {id:'easter',name:'復活節',cc:'GB US AU HK',day:easter,start:8,floor:'eggs',wall:'eggwreath',shelf:'eggsmall',flags:['lemon','mint','coral','sky'],hat:'flowers',line:'彩蛋我都藏好了，你找得到嗎？'},
  {id:'songkran',name:'潑水節',cc:'TH',day:()=>'4-13',len:3,start:5,floor:'water',wall:'garland',shelf:'none',flags:['sky','lemon','white','coral'],hat:'flowers',line:'潑水節快樂！小心，我手上有水'},
  {id:'kodomo',name:'兒童節',cc:'JP',day:()=>'5-5',start:7,floor:'kashiwa',wall:'koi',shelf:'kabuto',flags:['blue','red','white'],line:'鯉魚旗在飛，大家要健康長大'},
  {id:'dragon',name:'端午節',cc:'TW HK',start:6,floor:'boat',wall:'sachets',shelf:'zongzi',flags:['green','gold','red'],line:'你是南部粽派，還是北部粽派？'},
  {id:'july4',name:'美國獨立日',cc:'US',day:()=>'7-4',start:5,floor:'balloonsUS',wall:'starwreath',shelf:'none',flags:['red','white','blue'],sky:'fire',line:'等天黑，一起看煙火'},
  {id:'tanabata',name:'七夕',cc:'JP',day:()=>'7-7',start:6,corner:'bamboo',floor:'none',wall:'moonstar',shelf:'none',flags:['sky','lemon','coral','mint'],sky:'milky',line:'我的願望寫好了，掛在竹子上'},
  {id:'merdeka',name:'馬來西亞國慶',cc:'MY',day:()=>'8-31',start:6,floor:'balloonsMY',wall:'moonstar',shelf:'none',flags:['red','white','blue','lemon'],sky:'fire',line:'Merdeka！國慶日快樂'},
  {id:'moon',name:'中秋節',cc:'TW HK MY',start:7,corner:'lanterns2',floor:'pomelo',wall:'crescent',shelf:'mooncakes',flags:['lemon','orange','cream'],sky:'moon',hat:'pomelo',line:'月亮好圓，柚子皮戴起來剛剛好'},
  {id:'deepavali',name:'屠妖節',cc:'MY',start:6,floor:'kolam',wall:'garland2',shelf:'diya',flags:['orange','lemon','coral'],line:'點起油燈，把光留在家裡'},
  {id:'halloween',name:'萬聖節',cc:'GB US',day:()=>'10-31',start:12,floor:'pumpkins',wall:'bats',shelf:'pumpkin',flags:['orange','dark','cream'],hat:'witch',line:'不給糖就搗蛋！給餅乾也可以'},
  {id:'bonfire',name:'篝火之夜',cc:'GB',day:()=>'11-5',start:1,floor:'bonfire',wall:'leafwreath',shelf:'none',flags:['orange','red','lemon'],sky:'fire',line:'外面在放煙火，砰！'},
  {id:'krathong',name:'水燈節',cc:'TH',start:6,floor:'krathong',wall:'garland',shelf:'diya',flags:['lemon','green','white'],sky:'lantern',line:'放一盞水燈，許一個願'},
  {id:'thanks',name:'感恩節',cc:'US',day:thanks,start:8,floor:'harvest',wall:'leafwreath',shelf:'pie',flags:['orange','brown','lemon'],line:'今天最想謝謝的人，就是你'},
  {id:'xmas',name:'聖誕節',cc:'TW HK GB US JP AU MY TH',day:()=>'12-25',start:20,corner:'tree',floor:'gifts',wall:'wreath',shelf:'candles',flags:['red','green','cream'],hat:'santa',line:'聖誕快樂！禮物不可以先偷拆'},
];
const dayNo=(y,md)=>{const[m,d]=md.split('-');return Date.UTC(y,m-1,d)/864e5};
const today=()=>Math.floor((Date.now()/1000+SKY.off)/86400);
function occur(h,y){const md=h.day?h.day(y):MOVE[h.id]?.[y];if(!md)return null;const d=dayNo(y,md);return{h,d,from:d-h.start,to:d+(h.len||1)-1+3}}
const allOcc=()=>{const y=new Date(today()*864e5).getUTCFullYear();return HOLS.flatMap(h=>[y-1,y,y+1].map(k=>occur(h,k)).filter(Boolean))};
const PREVIEW=new URLSearchParams(location.search).has('preview');
const HOL={mode:'auto',cur:null,g:[],anim:[],glow:[],day:0};
/* 目前當季的節日：同一城市以日期最近的優先 */
function season(){const t=today(),o=allOcc().filter(x=>t>=x.from&&t<=x.to).sort((a,b)=>Math.abs(a.d-t)-Math.abs(b.d-t)),cc=CC[SKY.city];return{all:o,here:o.filter(x=>x.h.cc.split(' ').includes(cc)),next:allOcc().filter(x=>x.from>t&&x.h.cc.split(' ').includes(cc)).sort((a,b)=>a.from-b.from)[0]}}
const mdText=d=>{const x=new Date(d*864e5);return(x.getUTCMonth()+1)+'月'+x.getUTCDate()+'日'};
function holRefresh(){const s=season();HOL.day=today();let id=null;
  if(HOL.mode==='auto')id=s.here[0]?.h.id||null;else if(HOL.mode!=='off'){if(PREVIEW||s.all.some(x=>x.h.id===HOL.mode))id=HOL.mode;else{HOL.mode='auto';id=s.here[0]?.h.id||null}}
  if(id!==HOL.cur)buildHol(id);
  const list=PREVIEW?HOLS.map(h=>h.id):[...new Set(s.all.map(x=>x.h.id))],nm=i=>HOLS.find(h=>h.id===i).name,box=$('#hols');
  box.innerHTML=`<button data-h="auto">自動${s.here[0]?'：'+s.here[0].h.name:''}</button>`+list.map(i=>`<button data-h="${i}">${nm(i)}</button>`).join('')+'<button data-h="off">不佈置</button>';
  box.querySelectorAll('button').forEach(b=>{b.setAttribute('aria-pressed',b.dataset.h===HOL.mode);b.onclick=()=>{startAudio();sfx('tap');HOL.mode=b.dataset.h;try{localStorage.setItem('muse-hol',HOL.mode)}catch(e){}const was=HOL.cur;holRefresh();if(HOL.cur&&HOL.cur!==was){say(HOLS.find(h=>h.id===HOL.cur).line,4.5);sfx('tada')}}});
  $('#holNote').textContent=(s.here[0]?CCN[CC[SKY.city]]+'的佈置到 '+mdText(s.here[0].to)+' 為止。':'')+(s.next?'下一個是'+s.next.h.name+'，'+mdText(s.next.from)+' 開始佈置':'')}

/* ----- 小模型 ----- */
const glowMats={};const glowM=c=>glowMats[c]||(glowMats[c]=new T.MeshStandardMaterial({color:c,emissive:c,emissiveIntensity:.3,roughness:.8}));
const flameM=new T.MeshBasicMaterial({color:'#ffd27a',toneMapped:false});
const hGlow=(p,x,y,z,s)=>{const m=new T.Sprite(new T.SpriteMaterial({map:glowTex,blending:T.AdditiveBlending,depthWrite:false,transparent:true}));m.position.set(x,y,z);m.scale.setScalar(s);p.add(m);HOL.glow.push(m)};
const candle=(p,x,y,z,h=.2,c='#fff2d4',r=.05)=>{cyl(p,r,r,h,c,x,y+h/2,z,{},16);const f=add(p,new T.SphereGeometry(1,10,8),flameM,x,y+h+.06,z,false);f.scale.set(.03,.06,.03);hGlow(p,x,y+h+.07,z,.6);HOL.anim.push(t=>f.scale.y=.055+Math.sin(t*9+x*20)*.012)};
const lanternAt=(p,x,y,z,c,s=1,len=.4)=>{const g=group(p,x,y,z);cyl(g,.008,.008,len,HX.dark,0,len/2+.24*s,0,{},6);const b=add(g,new T.SphereGeometry(1,20,14),glowM(c),0,0,0);b.scale.set(.27*s,.22*s,.27*s);[1,-1].forEach(k=>cyl(g,.11*s,.11*s,.05*s,HX.gold,0,k*.215*s,0,{},16));cyl(g,.02*s,.035*s,.2*s,HX.gold,0,-.34*s,0,{},8);hGlow(g,0,0,.05,1.1*s);HOL.anim.push(t=>g.rotation.z=Math.sin(t*1.1+x*3+y)*.05);return g};
const star5=(R=.15,k=.45)=>{const s=new T.Shape();for(let i=0;i<10;i++){const a=i*PI/5+PI/2,r=i%2?R*k:R;s[i?'lineTo':'moveTo'](Math.cos(a)*r,Math.sin(a)*r)}s.closePath();return s};
const flat=(p,shape,c,x,y,z,d=.03)=>add(p,new T.ExtrudeGeometry(shape,{depth:d,bevelEnabled:false,curveSegments:10}),typeof c==='string'?M(c):c,x,y,z);
const sign=(p,w,h,x,y,z,draw)=>{const m=add(p,new T.PlaneGeometry(w,h),new T.MeshStandardMaterial({map:tex(w*220|0,h*220|0,draw),roughness:.9,transparent:true}),x,y,z,false);return m};
const F_='Huninn,"PingFang TC","Microsoft JhengHei",sans-serif';
const present=(p,x,y,z,s,c,r,ry=0)=>{const g=group(p,x,y,z);g.rotation.y=ry;box(g,s,s*.8,s,c,0,s*.4,0,.02);box(g,s*1.02,s*.82,s*.16,r,0,s*.4,0,.01);box(g,s*.16,s*.82,s*1.02,r,0,s*.4,0,.01);[-1,1].forEach(k=>{const b=sph(g,s*.17,s*.09,s*.08,r,k*s*.14,s*.88,0);b.rotation.z=k*.5});return g};
const pumpkin=(p,x,y,z,s,face)=>{const g=group(p,x,y,z);for(let i=0;i<6;i++){const a=i/6*2*PI,m=sph(g,.2*s,.24*s,.2*s,HX.orange,Math.sin(a)*.13*s,.22*s,Math.cos(a)*.13*s)}cyl(g,.03*s,.045*s,.13*s,HX.green,0,.48*s,0,{},8);
  if(face){g.rotation.y=.7;[-1,1].forEach(k=>{const e=new T.Shape();e.moveTo(0,.06*s);e.lineTo(.055*s,-.04*s);e.lineTo(-.055*s,-.04*s);flat(g,e,flameM,k*.1*s,.27*s,.315*s,.02)});const m=new T.Shape();m.moveTo(-.14*s,.02*s);m.quadraticCurveTo(0,-.09*s,.14*s,.02*s);m.quadraticCurveTo(0,-.03*s,-.14*s,.02*s);flat(g,m,flameM,0,.15*s,.325*s,.02);hGlow(g,0,.24*s,.3*s,1*s)}return g};
const egg=(p,x,y,z,c,c2,s=1,tilt=0)=>{const g=group(p,x,y,z);g.rotation.z=tilt;sph(g,.1*s,.135*s,.1*s,c,0,.13*s,0);const b=add(g,new T.TorusGeometry(.1*s,.014*s,6,20),M(c2),0,.13*s,0);b.rotation.x=PI/2;return g};
const balloon=(p,x,y,z,c,s=1)=>{const g=group(p,x,0,z);sph(g,.22*s,.27*s,.22*s,c,0,y,0,{roughness:.35});cyl(g,.006,.006,y-.27*s,HX.cream,0,(y-.27*s)/2,0,{},5);HOL.anim.push(t=>{g.rotation.z=Math.sin(t*.8+x*9)*.035;g.rotation.x=Math.cos(t*.7+z*7)*.03});return g};
const ringWreath=(p,c,berries,R=.55)=>{const g=group(p);for(let i=0;i<26;i++){const a=i/26*2*PI,q=sph(g,.15,.1,.09,c[i%c.length],Math.cos(a)*R,Math.sin(a)*R,.04);q.rotation.z=a+.6}for(let i=0;i<9;i++){const a=i/9*2*PI+.2;sph(g,.055,.055,.055,berries[i%berries.length],Math.cos(a)*R,Math.sin(a)*R,.13)}return g};
const bow=(p,c,x,y,z,s=1)=>{[-1,1].forEach(k=>{const b=sph(p,.17*s,.1*s,.05*s,c,x+k*.15*s,y,z);b.rotation.z=k*.35;const t=box(p,.07*s,.3*s,.03,c,x+k*.08*s,y-.2*s,z,.01);t.rotation.z=k*.3});sph(p,.06*s,.06*s,.06*s,c,x,y,z+.02)};
/* 高角落：書櫃後方 */
const CORNER={
 tree(p){cyl(p,.1,.12,.5,HX.brown,0,.25,0);[[.78,.95,.85],[.66,.9,1.5],[.52,.85,2.1],[.36,.75,2.65]].forEach(a=>add(p,new T.ConeGeometry(a[0],a[1],22),M(HX.pine),0,a[2],0));
  const cs=[HX.red,HX.gold,HX.sky,HX.white];for(let i=0;i<34;i++){const h=i/34,a=i*2.4,r=lerp(.74,.2,h),y=.62+h*2.15;if(i%2)sph(p,.065,.065,.065,cs[(i>>1)%4],Math.cos(a)*r,y,Math.sin(a)*r,{roughness:.35});else{const b=add(p,new T.SphereGeometry(.035,8,6),flameM,Math.cos(a)*r,y,Math.sin(a)*r,false);hGlow(p,b.position.x,y,b.position.z,.4)}}
  const s=flat(p,star5(.22),glowM(HX.gold),0,3.18,0,.05);s.rotation.y=PI/4;hGlow(p,0,3.18,0,1.3)},
 lanterns(p){[[0,4.1],[.05,3.45],[-.04,2.8]].forEach((a,i)=>lanternAt(p,a[0]+.15,a[1],.15,HX.red,1.25,i?.35:.75))},
 lanterns2(p){lanternAt(p,.1,4,.1,HX.orange,1.2,.8);lanternAt(p,.2,3.3,.25,HX.lemon,1.1,.35);const g=lanternAt(p,.15,2.65,.2,HX.white,1.15,.35);[-1,1].forEach(k=>sph(g,.06,.2,.05,HX.white,k*.1,.36,0));[-1,1].forEach(k=>sph(g,.03,.035,.02,HX.dark,k*.1+.12,.02,.24))},
 bamboo(p){[[0,0,3.6,.02],[.2,.15,3.1,-.07],[-.12,.2,3.3,.08]].forEach((a,i)=>{const g=group(p,a[0],0,a[1]);g.rotation.z=a[3];cyl(g,.04,.05,a[2],'#6aa35a',0,a[2]/2,0,{},10);for(let k=0;k<7;k++){const y=1.5+k*.3,s=k%2?1:-1;if(y>a[2])break;const l=sph(g,.24,.05,.015,'#7fb86a',s*.22,y+.05,0);l.rotation.z=s*.5;if((k+i)%2){const c=[HX.coral,HX.lemon,HX.sky,HX.mint,HX.white][(k+i*2)%5];const t=box(g,.1,.34,.012,c,s*.36,y-.2,.05,.004);HOL.anim.push(q=>t.rotation.y=Math.sin(q*1.3+k)*.6)}}})},
};
/* 前方地板 */
const FLOOR={
 gifts(p){present(p,0,0,-.1,.5,HX.red,HX.gold,.3);present(p,-.38,0,.32,.34,HX.green,HX.cream,-.2);present(p,.3,0,.36,.28,HX.cream,HX.red,.6)},
 balloons(p){balloon(p,0,1.35,0,HX.gold);balloon(p,.28,1.05,.14,HX.mint,.9);balloon(p,-.22,1.0,.22,HX.coral,.95);present(p,.05,0,.05,.26,HX.white,HX.gold,.4)},
 balloonsUS(p){balloon(p,0,1.35,0,HX.red);balloon(p,.28,1.05,.14,HX.white,.9);balloon(p,-.22,1.0,.22,HX.blue,.95)},
 balloonsMY(p){balloon(p,0,1.35,0,HX.lemon);balloon(p,.28,1.05,.14,HX.red,.9);balloon(p,-.22,1.0,.22,HX.blue,.95)},
 kadomatsu(p){[-.3,.36].forEach((x,k)=>{const g=group(p,x,0,k?-.2:.25);cyl(g,.2,.2,.34,'#c9a66b',0,.17,0);[0,1].forEach(i=>{const t=add(g,new T.TorusGeometry(.2,.018,6,24),M(HX.brown),0,.1+i*.14,0);t.rotation.x=PI/2});[[0,.95],[.1,.75],[-.09,.62]].forEach((a,i)=>{const c=cyl(g,.06,.06,a[1],'#7db163',a[0],a[1]/2+.1,i?.07:-.03,{},14)});for(let i=0;i<7;i++){const a=i/7*2*PI,l=sph(g,.03,.15,.03,HX.pine,Math.cos(a)*.15,.42,Math.sin(a)*.15);l.rotation.z=-Math.cos(a)*.6;l.rotation.x=Math.sin(a)*.6}sph(g,.05,.05,.05,HX.red,.1,.42,.17);sph(g,.04,.04,.04,HX.white,-.1,.4,.18)})},
 oranges(p){lathe(p,[[0,0],[.3,0],[.42,.12],[.4,.12],[.28,.02]],HX.red,0,0,0);[[-.14,.16,.1],[.14,.16,.1],[0,.16,-.14],[0,.36,.02]].forEach(a=>{sph(p,.15,.14,.15,HX.orange,...a);sph(p,.035,.012,.02,HX.green,a[0]+.03,a[1]+.14,a[2])});[[.5,.3,.3],[.42,.42,-.2]].forEach((a,i)=>{const e=box(p,.2,.02,.32,HX.red,a[0],.02+i*.02,a[1],.008);e.rotation.y=a[2];const c=cyl(p,.045,.045,.01,HX.gold,a[0],.036+i*.02,a[1],{},16)});
  const f=group(p,-.45,0,.1);cyl(f,.012,.012,1.1,HX.brown,0,.55,0,{},6);for(let i=0;i<7;i++){[-1,1].forEach(s=>{const c=cyl(f,.032,.032,.13,HX.red,s*.055,.95-i*.1,0,{},10);c.rotation.z=s*.7})}sph(f,.07,.07,.07,HX.gold,0,1.1,0)},
 tangyuan(p){box(p,.8,.06,.55,HX.brown,0,.03,0,.03);[-.2,.2].forEach((x,k)=>{lathe(p,[[0,0],[.1,0],[.18,.15],[.165,.15],[.09,.02]],k?HX.sky:HX.red,x,.06,0);cyl(p,.155,.14,.01,HX.cream,x,.18,0);for(let i=0;i<4;i++)sph(p,.045,.04,.045,i%2?HX.coral:HX.white,x+Math.cos(i*1.6)*.07,.195,Math.sin(i*1.6)*.07)})},
 hishimochi(p){[[HX.mint,.0],[HX.white,.1],[HX.coral,.2]].forEach(a=>{const b=box(p,.42,.1,.42,a[0],0,.2+a[1],0,.02);b.rotation.y=PI/4});box(p,.6,.14,.6,HX.brown,0,.07,0,.03).rotation.y=PI/4},
 pelita(p){[[-.35,.2],[0,-.1],[.35,.15]].forEach((a,i)=>{cyl(p,.015,.015,.7,HX.brown,a[0],.35,a[1],{},8);cyl(p,.07,.05,.12,HX.green,a[0],.74,a[1],{},14);candle(p,a[0],.78,a[1],.05,HX.gold,.025)});box(p,.9,.03,.3,HX.gold,0,.015,.05,.01)},
 eggs(p){lathe(p,[[0,0],[.26,0],[.34,.24],[.32,.24],[.24,.02]],'#c9a66b',0,0,0);const h=add(p,new T.TorusGeometry(.32,.022,8,24,PI),M('#c9a66b'),0,.22,0);[[-.13,0,.08,HX.lemon,HX.white],[.12,0,.1,HX.sky,HX.white],[0,0,-.12,HX.coral,HX.lemon],[.02,.06,.04,HX.mint,HX.white]].forEach(a=>egg(p,a[0],.13+a[1],a[2],a[3],a[4]));egg(p,.45,0,.3,HX.coral,HX.white,1,.2);egg(p,-.45,-.02,.25,HX.sky,HX.lemon,1,1.2)},
 water(p){lathe(p,[[0,0],[.2,0],[.4,.25],[.38,.25],[.18,.03]],'#cfd6d3',0,0,0,{metalness:.5,roughness:.35});const w=cyl(p,.35,.3,.01,HX.sky,0,.2,0,{roughness:.1});for(let i=0;i<6;i++)sph(p,.05,.012,.05,[HX.lemon,HX.coral,HX.white][i%3],Math.cos(i*1.9)*.2,.215,Math.sin(i*1.9)*.2);
  const g=group(p,.5,.12,.2);g.rotation.y=-.6;box(g,.4,.12,.1,HX.orange,0,.06,0,.04);cyl(g,.05,.05,.22,HX.sky,-.02,.18,0).rotation.z=PI/2;box(g,.08,.18,.08,HX.lemon,-.12,-.03,0,.03);cyl(g,.02,.02,.1,HX.red,.24,.07,0).rotation.z=PI/2;HOL.anim.push(t=>{if(Math.random()<.012)emit('bubble',wp(p,rnd(-.2,.2),.25,rnd(-.2,.2)),{size:.08,vy:.5,dur:1})})},
 kashiwa(p){box(p,.75,.08,.4,HX.brown,0,.04,0,.03);[-.2,.05,.28].forEach((x,i)=>{sph(p,.13,.08,.12,HX.white,x-.02,.15,0);const l=sph(p,.14,.035,.14,HX.green,x-.02,.2,-.02);l.rotation.z=.25})},
 boat(p){const g=group(p,0,.02,0);g.rotation.y=.6;const s=sph(g,.62,.16,.17,HX.red,0,.16,0);box(g,.85,.04,.22,HX.gold,0,.25,0,.02);const h=group(g,.62,.28,0);h.rotation.z=.5;sph(h,.16,.1,.1,HX.gold,.06,.05,0);[-1,1].forEach(k=>{sph(h,.02,.025,.02,HX.dark,.12,.1,k*.06);const n=cyl(h,.006,.02,.14,HX.cream,-.02,.17,k*.05,{},8);n.rotation.z=.5});for(let i=0;i<4;i++){[-1,1].forEach(k=>{const o=box(g,.02,.02,.34,HX.brown,-.3+i*.18,.24,k*.25,.006);o.rotation.x=k*.45});sph(g,.055,.07,.055,HX.orange,-.3+i*.18,.33,0)}HOL.anim.push(t=>{g.rotation.x=Math.sin(t*1.4)*.05;g.position.y=.03+Math.sin(t*1.7)*.02})},
 pomelo(p){sph(p,.27,.29,.27,'#c8cf63',-.1,.28,0);sph(p,.05,.02,.05,HX.green,-.1,.56,0);sph(p,.22,.23,.22,'#d6d46f',.32,.22,.22);box(p,.36,.1,.36,HX.red,.35,.05,-.25,.03);box(p,.3,.02,.3,HX.gold,.35,.105,-.25,.01)},
 kolam(p){const c=[HX.orange,HX.lemon,HX.coral,HX.white,HX.mint];[.62,.5,.36,.2,.09].forEach((r,i)=>{for(let k=0;k<8&&i<4;k++){const a=k/8*2*PI+(i%2?PI/8:0),m=add(p,new T.CircleGeometry(.12+(.62-r)*.05,16),M(c[(i+k%2)%5]),Math.cos(a)*r*.8,.012+i*.003,Math.sin(a)*r*.8,false);m.rotation.x=-PI/2}});const m=add(p,new T.CircleGeometry(.13,20),M(HX.gold),0,.03,0,false);m.rotation.x=-PI/2;for(let k=0;k<5;k++){const a=k/5*2*PI;lathe(p,[[0,0],[.05,0],[.085,.05],[.07,.05]],HX.brown,Math.cos(a)*.66,.0,Math.sin(a)*.66);candle(p,Math.cos(a)*.66,.03,Math.sin(a)*.66,.02,HX.gold,.03)}},
 pumpkins(p){pumpkin(p,0,0,0,1.25,1);pumpkin(p,-.48,0,.28,.75,1);pumpkin(p,.42,0,.32,.6)},
 bonfire(p){for(let i=0;i<5;i++){const a=i/5*PI,l=cyl(p,.05,.05,.7,HX.brown,0,.08,0,{},8);l.rotation.set(PI/2-.15,0,a)}[[.2,.42,HX.orange],[.13,.3,HX.lemon]].forEach((a,i)=>{const f=add(p,new T.ConeGeometry(a[0],a[1]*1.5,12),glowM(a[2]),0,.4-i*.06,i*.06,false);HOL.anim.push(t=>{f.scale.set(1+Math.sin(t*9+i)*.1,1+Math.sin(t*11+i*2)*.14,1)})});hGlow(p,0,.4,0,2)},
 krathong(p){const w=cyl(p,.62,.62,.03,HX.sky,0,.015,0,{roughness:.1});[[0,-.05,1],[-.34,.26,.6],[.36,.24,.6]].forEach((a,j)=>{const g=group(p,a[0],.03,a[1]);g.scale.setScalar(a[2]);cyl(g,.24,.22,.08,'#7fa65a',0,.04,0);for(let i=0;i<10;i++){const q=i/10*2*PI,l=sph(g,.07,.12,.02,HX.green,Math.cos(q)*.24,.1,Math.sin(q)*.24);l.rotation.y=-q+PI/2;const f=sph(g,.05,.04,.05,i%2?HX.lemon:HX.coral,Math.cos(q+.3)*.14,.11,Math.sin(q+.3)*.14)}candle(g,0,.08,0,.2,HX.gold,.03);HOL.anim.push(t=>g.position.y=.03+Math.sin(t*1.3+j*2)*.015)})},
 harvest(p){pumpkin(p,-.15,0,0,1);pumpkin(p,.35,0,.15,.65);[-.5,-.42].forEach((x,i)=>{const c=sph(p,.06,.17,.06,HX.lemon,x,.1+i*.08,.3);c.rotation.z=1.2;sph(p,.07,.1,.05,HX.green,x-.12,.08+i*.08,.3)});for(let i=0;i<6;i++){const l=sph(p,.1,.012,.06,[HX.orange,HX.red,HX.brown][i%3],rnd(-.6,.6),.015,rnd(.3,.6));l.rotation.y=i}},
};
/* 右牆，床的上方 */
const WALLD={
 year(p){const y=new Date(today()*864e5),n=y.getUTCMonth()===11?y.getUTCFullYear()+1:y.getUTCFullYear();sign(p,2,1.15,0,0,.03,(g,w,h)=>{g.fillStyle=HX.cream;g.beginPath();g.roundRect(6,6,w-12,h-12,34);g.fill();g.strokeStyle=HX.gold;g.lineWidth=9;g.stroke();g.textAlign='center';g.fillStyle='#d9692e';g.font='124px '+F_;g.fillText(n,w/2,h*.56);g.fillStyle='#2f7d72';g.font='46px '+F_;g.fillText('Happy New Year',w/2,h*.85)});[-1.05,1.05].forEach(x=>{const s=flat(p,star5(.2),glowM(HX.gold),x,.5,.04);HOL.anim.push(t=>s.rotation.z=Math.sin(t+x)*.25)})},
 shimenawa(p){for(let i=0;i<14;i++){const x=(i-6.5)*.12,m=sph(p,.1,.09+.05*Math.cos(x*1.5),.09,'#d8b873',x,-.12*Math.cos(x*1.6)+.1,.08);m.rotation.z=.6}[-.45,0,.45].forEach(x=>{const s=new T.Shape();s.moveTo(0,0);s.lineTo(.1,0);s.lineTo(.1,-.14);s.lineTo(.17,-.14);s.lineTo(.17,-.32);s.lineTo(.07,-.32);s.lineTo(.07,-.18);s.lineTo(0,-.18);flat(p,s,HX.white,x-.08,-.05,.1,.01)});sph(p,.13,.13,.13,HX.orange,0,.12,.16);sph(p,.06,.015,.03,HX.green,.07,.25,.16)},
 spring(p){const d=sign(p,1.15,1.15,0,.05,.05,(g,w,h)=>{g.fillStyle='#c9372c';g.fillRect(0,0,w,h);g.strokeStyle=HX.gold;g.lineWidth=10;g.strokeRect(14,14,w-28,h-28);g.save();g.translate(w/2,h/2);g.rotate(-PI/4);g.textAlign='center';g.textBaseline='middle';g.fillStyle=HX.gold;g.font='132px '+F_;g.fillText('春',0,6);g.restore()});d.rotation.z=PI/4;[[-1.12,'平安喜樂'],[1.12,'好事成雙']].forEach(a=>sign(p,.42,1.7,a[0],0,.04,(g,w,h)=>{g.fillStyle='#c9372c';g.fillRect(0,0,w,h);g.strokeStyle=HX.gold;g.lineWidth=5;g.strokeRect(7,7,w-14,h-14);g.fillStyle=HX.gold;g.textAlign='center';g.font='64px '+F_;[...a[1]].forEach((c,i)=>g.fillText(c,w/2,82+i*82))}))},
 moonstar(p){[[-.7,.2,.24,HX.gold],[0,-.05,.32,HX.lemon],[.72,.25,.22,HX.coral],[.35,.5,.14,HX.sky],[-.35,.55,.15,HX.mint]].forEach((a,i)=>{cyl(p,.006,.006,.5,HX.cream,a[0],a[1]+a[2]+.2,.06,{},5);const s=flat(p,star5(a[2]),i<2?glowM(a[3]):a[3],a[0],a[1],.05);HOL.anim.push(t=>s.rotation.y=Math.sin(t*.9+i)*.35)})},
 crescent(p){const s=new T.Shape();s.absarc(0,0,.55,PI*.28,PI*1.95,false);s.absarc(.2,.1,.43,PI*1.88,PI*.36,true);const m=flat(p,s,glowM(HX.gold),-.1,0,.05,.05);const t0=flat(p,star5(.2),glowM(HX.gold),.38,.22,.05,.05);hGlow(p,0,0,.15,1.8);HOL.anim.push(t=>t0.rotation.z=Math.sin(t)*.2)},
 fans(p){[[-.55,HX.coral],[.55,HX.mint]].forEach(a=>{const s=new T.Shape();s.moveTo(0,0);s.absarc(0,0,.55,PI*.15,PI*.85,false);s.lineTo(0,0);flat(p,s,a[1],a[0],-.2,.04,.02);const u=new T.Shape();u.moveTo(0,0);u.absarc(0,0,.3,PI*.15,PI*.85,false);u.lineTo(0,0);flat(p,u,HX.white,a[0],-.2,.065,.01)});for(let i=0;i<3;i++)for(let k=0;k<5;k++){const a=k/5*2*PI;sph(p,.05,.05,.02,HX.coral,(i-1)*.55+Math.cos(a)*.06,-.5+Math.sin(a)*.06,.06)}},
 eggwreath(p){ringWreath(p,['#8fc98a','#a9d79a'],[HX.lemon,HX.coral,HX.sky,HX.white]);[-.2,0,.2].forEach((x,i)=>{const e=egg(p,x,-.2,.05,[HX.coral,HX.lemon,HX.sky][i],HX.white,1.1)});bow(p,HX.lemon,0,.55,.14)},
 wreath(p){const g=ringWreath(p,[HX.pine,'#3b8258'],[HX.red,HX.gold]);bow(g,HX.red,0,-.55,.15,1.1)},
 starwreath(p){ringWreath(p,[HX.red,HX.white,HX.blue],[HX.gold]);flat(p,star5(.3),glowM(HX.gold),0,0,.05)},
 leafwreath(p){const g=ringWreath(p,[HX.orange,'#c65a2a','#d9a13c',HX.brown],[HX.red,HX.lemon]);bow(g,HX.cream,0,-.55,.15)},
 garland(p){for(let i=0;i<=22;i++){const u=i/22*2-1,x=u*1.2,y=.35-.75*(1-u*u);sph(p,.075,.075,.06,i%6===3?HX.coral:HX.white,x,y,.08)}[-1.2,0,1.2].forEach(x=>{const y=x?.35:-.4;for(let k=0;k<4;k++)sph(p,.05,.06,.05,k%2?HX.lemon:HX.coral,x,y-.12-k*.1,.08)})},
 garland2(p){for(let r=0;r<2;r++)for(let i=0;i<=20;i++){const u=i/20*2-1,x=u*1.25,y=.5-r*.3-.5*(1-u*u);sph(p,.085,.085,.07,(i+r)%2?HX.orange:HX.lemon,x,y,.08)}},
 koi(p){cyl(p,.025,.025,1.9,HX.brown,-1.1,.0,.1,{},8);[[HX.dark,.55,1.7],[HX.red,.02,1.45],[HX.blue,-.45,1.2]].forEach((a,i)=>{const g=group(p,-1.05,a[1],.14),L=a[2],geo=new T.CylinderGeometry(.17,.11,L,14,18,true);geo.rotateZ(PI/2);geo.translate(L/2,0,0);const p0=geo.attributes.position.clone(),m=add(g,geo,M(a[0],{side:T.DoubleSide}),0,0,0);const tl=[1,-1].map(k=>{const s=new T.Shape();s.moveTo(0,0);s.lineTo(.26,k*.2);s.lineTo(.17,0);return flat(g,s,a[0],L,0,0,.02)});sph(g,.07,.07,.02,HX.white,.18,.05,.15);sph(g,.035,.035,.02,HX.dark,.18,.05,.17);for(let k=0;k<3;k++){const b=add(g,new T.TorusGeometry(.15-k*.012,.012,6,18),M(HX.white),.42+k*.26,0,0);b.rotation.y=PI/2;b.userData.x=.42+k*.26;tl.push(b)}
   HOL.anim.push(t=>{const q=geo.attributes.position,w=x=>Math.sin(x*4-t*3+i)*.055*x;for(let k=0;k<q.count;k++)q.setY(k,p0.getY(k)+w(p0.getX(k)));q.needsUpdate=true;tl.forEach((e,k)=>e.position.y=w(k<2?L:e.userData.x))})})},
 sachets(p){[[-.7,HX.red],[0,HX.gold],[.7,HX.green]].forEach((a,i)=>{const g=group(p,a[0],.35,.06);cyl(g,.008,.008,.5,HX.gold,0,-.1,0,{},5);sph(g,.2,.22,.1,a[1],0,-.5,0);cyl(g,.09,.05,.1,a[1],0,-.26,0);flat(g,star5(.07),HX.cream,0,-.5,.1,.01);cyl(g,.015,.04,.25,HX.gold,0,-.82,0,{},8);HOL.anim.push(t=>g.rotation.z=Math.sin(t*1.2+i)*.09)})},
 bats(p){[[-.7,.3,1],[.2,.55,.8],[.75,-.05,1.1],[-.15,-.25,.7]].forEach((a,i)=>{const s=new T.Shape();s.moveTo(0,.06);s.lineTo(.05,.13);s.lineTo(.08,.05);s.quadraticCurveTo(.24,.2,.42,.08);s.quadraticCurveTo(.34,.02,.31,-.08);s.quadraticCurveTo(.22,-.02,.16,-.1);s.quadraticCurveTo(.08,-.05,0,-.14);s.quadraticCurveTo(-.08,-.05,-.16,-.1);s.quadraticCurveTo(-.22,-.02,-.31,-.08);s.quadraticCurveTo(-.34,.02,-.42,.08);s.quadraticCurveTo(-.24,.2,-.08,.05);s.lineTo(-.05,.13);const m=flat(p,s,HX.dark,a[0],a[1],.1,.015);m.scale.setScalar(a[2]);HOL.anim.push(t=>{m.scale.x=a[2]*(.85+.2*Math.sin(t*5+i*2));m.position.y=a[1]+Math.sin(t*1.3+i)*.06})})},
};
/* 書櫃（機櫃）頂上的小物 */
const SHELF={
 kagami(p){box(p,.5,.12,.5,HX.brown,0,.06,0,.02);sph(p,.24,.11,.24,HX.white,0,.21,0);sph(p,.17,.085,.17,HX.white,0,.36,0);sph(p,.09,.085,.09,HX.orange,0,.51,0);sph(p,.05,.012,.03,HX.green,.04,.6,0)},
 envelopes(p){[-.3,0,.3].forEach((z,i)=>{const e=box(p,.02,.42,.26,HX.red,0,.22,z,.01);e.rotation.z=.12;const c=cyl(p,.06,.06,.015,HX.gold,.03,.24,z,{},18);c.rotation.z=PI/2})},
 hina(p){box(p,.6,.08,1.1,HX.red,0,.04,0,.02);[[-.24,HX.coral],[.24,HX.blue]].forEach(a=>{add(p,new T.ConeGeometry(.2,.4,18),M(a[1]),0,.28,a[0]);sph(p,.1,.1,.1,HX.cream,0,.54,a[0]);sph(p,.11,.08,.11,HX.dark,-.02,.6,a[0]);box(p,.03,.05,.12,HX.gold,.02,.69,a[0],.01)});box(p,.03,.75,1.1,HX.gold,-.28,.4,0,.01)},
 ketupat(p){[[-.22,0],[.2,.05],[0,.24]].forEach((a,i)=>{const g=group(p,0,.18+(i===2?.24:0),a[0]);g.rotation.x=PI/4;box(g,.24,.24,.24,i%2?'#a8c95f':'#8dbb52',0,0,0,.03);[-1,1].forEach(k=>box(g,.246,.05,.246,'#cfe08a',0,k*.06,0,.01))})},
 eggsmall(p){egg(p,0,0,-.25,HX.sky,HX.white,1.3);egg(p,.05,0,.05,HX.lemon,HX.coral,1.5);egg(p,0,0,.34,HX.coral,HX.white,1.2)},
 kabuto(p){box(p,.5,.1,.6,HX.brown,0,.05,0,.02);sph(p,.22,.2,.24,HX.blue,0,.3,0);[-1,1].forEach(k=>{const h=box(p,.03,.42,.08,HX.gold,.12,.56,k*.17,.02);h.rotation.x=k*.45});sph(p,.03,.06,.06,HX.gold,.22,.4,0)},
 zongzi(p){[[-.25,0],[.02,0],[.29,0],[-.1,.22],[.16,.22]].forEach((a,i)=>{const c=add(p,new T.ConeGeometry(.17,.27,3),M(i%2?'#5f8f4a':'#4e7d40'),0,.13+a[1],a[0]);c.rotation.y=i;const t=add(p,new T.TorusGeometry(.1,.01,5,12),M(HX.red),0,.12+a[1],a[0]);t.rotation.x=PI/2})},
 mooncakes(p){box(p,.55,.05,.95,HX.red,0,.025,0,.02);[-.3,0,.3].forEach((z,i)=>{cyl(p,.13,.13,.1,'#c98440',0,.1,z,{},10);cyl(p,.09,.09,.015,'#e0a45a',0,.155,z,{},8)});cyl(p,.13,.13,.1,'#c98440',0,.2,.15,{},10);cyl(p,.09,.09,.015,'#e0a45a',0,.255,.15,{},8)},
 diya(p){[-.3,0,.3].forEach(z=>{lathe(p,[[0,0],[.07,0],[.13,.07],[.11,.07]],'#b5642f',0,0,z);candle(p,0,.04,z,.03,HX.gold,.035)})},
 pumpkin(p){pumpkin(p,0,0,-.12,.8,1).rotation.y=1;pumpkin(p,.05,0,.32,.5)},
 pie(p){lathe(p,[[0,0],[.24,0],[.32,.1],[.3,.1]],'#d9b277',0,0,0);cyl(p,.28,.26,.05,HX.orange,0,.09,0);sph(p,.09,.05,.09,HX.white,0,.13,0);candle(p,0,0,.45,.25,HX.cream)},
 candles(p){candle(p,0,0,-.3,.3,HX.red);candle(p,.05,0,0,.42,HX.cream);candle(p,0,0,.28,.24,HX.green);[-.45,.45].forEach(z=>sph(p,.1,.06,.1,HX.pine,0,.04,z))},
};
const HATS={
 santa(p){const c=add(p,new T.ConeGeometry(.42,.7,24),M(HX.red),0,.36,-.03);c.rotation.z=-.22;const t=add(p,new T.TorusGeometry(.4,.09,10,28),M(HX.white),0,.03,0);t.rotation.x=PI/2;sph(p,.11,.11,.11,HX.white,.12,.72,-.03)},
 party(p){const c=add(p,new T.ConeGeometry(.27,.62,24),M(HX.gold),0,.36,0);[.14,.3,.45].forEach((y,i)=>{const r=.27*(1-(y-.05)/.62),t=add(p,new T.TorusGeometry(r,.022,6,24),M([HX.coral,HX.white,HX.sky][i]),0,y,0);t.rotation.x=PI/2});sph(p,.08,.08,.08,HX.coral,0,.69,0)},
 witch(p){cyl(p,.62,.64,.045,HX.dark,0,.06,0);const c=add(p,new T.ConeGeometry(.36,.75,24),M(HX.dark),0,.42,0);c.rotation.z=-.1;cyl(p,.36,.37,.09,HX.orange,0,.12,0);box(p,.14,.12,.03,HX.gold,0,.12,.36,.01)},
 flowers(p){for(let i=0;i<12;i++){const a=i/12*2*PI,c=[HX.lemon,HX.coral,HX.white][i%3],x=Math.cos(a)*.46,z=Math.sin(a)*.4;for(let k=0;k<5;k++){const b=k/5*2*PI;sph(p,.045,.03,.045,c,x+Math.cos(b)*.05,.05,z+Math.sin(b)*.05)}sph(p,.03,.03,.03,HX.gold,x,.075,z)}},
 pomelo(p){const g='#c8cf63';sph(p,.44,.2,.4,g,0,.05,0);for(let i=0;i<6;i++){const a=i/6*2*PI,l=sph(p,.16,.025,.1,g,Math.cos(a)*.46,-.02,Math.sin(a)*.42);l.rotation.y=-a;l.rotation.z=.3}sph(p,.05,.05,.05,HX.green,0,.26,0)},
 acorn(p){sph(p,.46,.24,.42,HX.brown,0,.05,0);for(let r=0;r<2;r++)for(let i=0;i<14-r*4;i++){const a=i/(14-r*4)*2*PI,R=.44-r*.13;sph(p,.065,.04,.065,'#93602f',Math.cos(a)*R,.09+r*.12,Math.sin(a)*R*.92)}cyl(p,.035,.05,.2,HX.brown,0,.35,0,{},10);const l=sph(p,.18,.025,.1,HX.green,.16,.42,0);l.rotation.z=.4;const s=flat(p,star5(.12),glowM(HX.gold),0,.1,.43,.03)},
};
const hatG=group(head,0,.5,.0);hatG.rotation.x=-.06;let hatNow=null;
function setHat(){const h=EGG.wear&&eggDone()?'acorn':HOLS.find(x=>x.id===HOL.cur)?.hat||null;if(h===hatNow)return;hatNow=h;clearG(hatG);if(h)HATS[h](hatG)}
function clearG(g){g.traverse(o=>{if(o.geometry)o.geometry.dispose()});g.clear()}
function buildHol(id){HOL.g.forEach(g=>{clearG(g);g.removeFromParent()});HOL.g=[];HOL.anim=[];HOL.glow=[];HOL.cur=id;setHat();coatRack.position.set(-4.45,0,-4.45);const h=HOLS.find(x=>x.id===id);if(!h)return;
  const G=(p,x,y,z)=>{const g=group(p,x,y,z);HOL.g.push(g);return g};
  if(/^(tree|bamboo)$/.test(h.corner))coatRack.position.set(-.48,0,4.72);
  CORNER[h.corner]?.(G(room,-4.42,0,-4.45));/^balloons/.test(h.floor)||FLOOR[h.floor]?.(G(room,2.7,0,4.9));WALLD[h.wall]?.(G(B.deco,3.15,3.55,0));SHELF[h.shelf]?.(G(room,-4.5,2.4,-3.0));
  // 三角旗
  const f=G(B.deco,0,0,.09),x0=-1.75,x1=4.8,n=17,pt=u=>[lerp(x0,x1,u),4.72-.34*(1-Math.pow(u*2-1,2)),0];tube(f,Array.from({length:13},(_,i)=>pt(i/12)),.012,HX.cream);
  for(let i=0;i<n;i++){const u=(i+.5)/n,[x,y]=pt(u),s=new T.Shape();s.moveTo(-.13,0);s.lineTo(.13,0);s.lineTo(0,-.3);const m=flat(f,s,HX[h.flags[i%h.flags.length]],x,y,.01,.012);HOL.anim.push(t=>m.rotation.x=Math.sin(t*1.4+i*.6)*.09)}
}
/* 窗外的節日天空 */
function holSky(g,t,n){const k=HOLS.find(h=>h.id===HOL.cur)?.sky;if(!k||SKY.now.rain>.35)return;
  if(k==='fire'&&n>.55){for(let i=0;i<4;i++){const T0=3.1,u=((t+i*.83)%T0)/T0,sd=Math.floor((t+i*.83)/T0)*7+i*13,x=50+(sd*53)%230,y=45+(sd*31)%62,c=['#ffd36b','#ff9a6b','#8fe3dc','#fff2cf','#ff7f6b'][sd%5];g.fillStyle=g.strokeStyle=c;if(u<.28){g.globalAlpha=.8;g.fillRect(x-1,lerp(210,y,u/.28),2.5,9)}else{const v=(u-.28)/.72,R=46*(1-Math.pow(1-v,3));g.globalAlpha=Math.pow(1-v,1.2);for(let j=0;j<18;j++){const a=j/18*2*PI;[1,.62].forEach(q=>{g.beginPath();g.arc(x+Math.cos(a)*R*q,y+Math.sin(a)*R*q+v*v*16,2.1*(1-v*.5),0,7);g.fill()})}}}g.globalAlpha=1}
  if(k==='lantern'&&n>.4)for(let i=0;i<11;i++){const u=((t*.022*(1+i%3*.25)+i*.137)%1),x=(i*61+Math.sin(t*.4+i)*9)%330,y=225-u*235,s=.7+(i%4)*.22;g.globalAlpha=Math.min(1,u*6,(1-u)*4)*n;g.fillStyle='rgba(255,190,100,.28)';g.beginPath();g.arc(x,y,13*s,0,7);g.fill();g.fillStyle='#ffc56e';g.beginPath();g.moveTo(x-5*s,y+7*s);g.lineTo(x-7*s,y-5*s);g.quadraticCurveTo(x,y-12*s,x+7*s,y-5*s);g.lineTo(x+5*s,y+7*s);g.fill();g.globalAlpha=1}
  if(k==='moon'&&n>.5&&SKY.now.cloud<.9){g.globalAlpha=(n-.5)*2;g.fillStyle='rgba(255,240,190,.22)';g.beginPath();g.arc(165,72,62,0,7);g.fill();g.fillStyle='#fff3cd';g.beginPath();g.arc(165,72,44,0,7);g.fill();g.fillStyle='rgba(222,196,130,.5)';[[150,62,9],[178,84,7],[172,54,5],[152,88,5]].forEach(c=>{g.beginPath();g.arc(...c,0,7);g.fill()});g.globalAlpha=1}
  if(k==='milky'&&n>.5&&SKY.now.cloud<.9){g.save();g.translate(165,85);g.rotate(-.5);for(let i=0;i<90;i++){const x=(i*47)%380-190,y=Math.sin(i*12.9)*22;g.globalAlpha=n*(.35+.4*Math.sin(t*1.4+i));g.fillStyle=i%5?'#eafcff':'#ffe3a3';g.beginPath();g.arc(x,y,.8+(i%4)*.45,0,7);g.fill()}g.restore();g.globalAlpha=1}}

/* ============ 送 Muse 禮物 ============ */
const GIFT={cookie:['餅乾','餅乾！我可以現在就吃一塊嗎？'],flower:['花束','好香，我要放在最顯眼的地方'],record:['唱片','新唱片！等一下就來放'],fish:['小魚乾','小魚乾，你好懂我'],tea:['茶葉','這個茶葉很香，下次泡給你喝'],scarf:['圍巾','好暖，冬天就靠它了']};
const GIFTM={
 cookie(p){box(p,.24,.14,.2,HX.red,0,.07,0,.03);[-.06,.05].forEach((x,i)=>{const c=cyl(p,.06,.06,.025,'#c98440',x,.155+i*.02,i*.03,{},14);[0,1,2].forEach(k=>sph(p,.011,.009,.011,'#5a3218',x+Math.cos(k*2)*.03,.17+i*.02,i*.03+Math.sin(k*2)*.03))})},
 flower(p){const c=add(p,new T.ConeGeometry(.11,.2,16,1,true),M(HX.cream,{side:T.DoubleSide}),0,.1,0);c.rotation.x=PI;[[0,.25,0,HX.coral],[-.07,.22,.04,HX.lemon],[.07,.22,.03,HX.white],[0,.21,.08,HX.orange]].forEach(a=>sph(p,.055,.05,.055,a[3],a[0],a[1],a[2]));box(p,.1,.03,.1,HX.red,0,.05,0,.01)},
 record(p){const g=group(p,0,.13,0);g.rotation.x=-.12;box(g,.25,.25,.015,HX.blue,0,0,.02,.004);const d=cyl(g,.11,.11,.01,HX.dark,.06,.02,.005,{},24);d.rotation.x=PI/2;const s=cyl(g,.07,.07,.01,HX.gold,-.02,0,.03,{},20);s.rotation.x=PI/2},
 fish(p){[[0,.06,0,.2],[.02,.12,.03,-.3]].forEach(a=>{const g=group(p,a[0],a[1],a[2]);g.rotation.y=a[3];sph(g,.13,.045,.035,'#c9a873',0,0,0);const t=new T.Shape();t.moveTo(0,0);t.lineTo(.07,.05);t.lineTo(.07,-.05);flat(g,t,'#b08d5a',.11,0,-.005,.01);sph(g,.01,.01,.01,HX.dark,-.09,.01,.03)});box(p,.24,.02,.14,HX.cream,0,.01,.01,.005)},
 tea(p){cyl(p,.09,.09,.19,HX.green,0,.095,0);cyl(p,.095,.095,.04,HX.gold,0,.2,0);cyl(p,.0925,.0925,.08,HX.cream,0,.09,0)},
 scarf(p){[HX.orange,HX.cream,HX.orange].forEach((c,i)=>box(p,.25-i*.02,.055,.18,c,0,.03+i*.055,0,.025));[-.05,.05].forEach(x=>box(p,.03,.08,.01,HX.orange,x,.03,.095,.004))},
};
const rack=group(room,-.2,0,-4.7);box(rack,.95,.05,.42,WOOD,0,.12,0,.02);[.6,1.08,1.56].forEach(y=>box(rack,.95,.05,.42,WOOD,0,y,0,.02));[-.46,.46].forEach(x=>box(rack,.05,1.6,.42,WOOD,x,.8,0,.02));
const slots=[];[1.585,1.105,.625,.145].forEach(y=>[-.29,0,.29].forEach(x=>slots.push([x,y])));
let gifts=[],giftG=[],giftT=0;
function drawGifts(){giftG.forEach(g=>{clearG(g);g.removeFromParent()});giftG=gifts.slice(0,12).map((k,i)=>{const g=group(rack,slots[i][0],slots[i][1],.03);g.scale.setScalar(1.12);GIFTM[k](g);return g});$('#giftNote').textContent=gifts.length?'架上有 '+gifts.length+' 份大家送的禮物，每份放 24 小時':'架上還空空的，當第一個送禮的人吧'}
const okGifts=a=>Array.isArray(a)?a.map(x=>x.g).filter(g=>GIFT[g]).slice(0,12):[];
const localGifts=()=>{try{return JSON.parse(localStorage.getItem('muse-gifts')||'[]').filter(x=>Date.now()-x.t<864e5)}catch(e){return[]}};
async function loadGifts(){clearTimeout(giftT);if(LOCAL){gifts=okGifts(localGifts());drawGifts();return}
  try{const r=await fetch('/api/gifts',{signal:AbortSignal.timeout(8000)});if(!r.ok)throw 0;const d=await r.json();if(!ER){gifts=okGifts(d.gifts);drawGifts()}}catch(e){if(!gifts.length)$('#giftNote').textContent='現在讀不到禮物架，稍後會再試'}
  giftT=setTimeout(()=>document.hidden||loadGifts(),3e5)}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!LOCAL)loadGifts()});
let giving=false;
async function giveGift(k){if(giving||ER)return say('等我一下，手上還有東西');giving=true;let list=null,err='';
  if(LOCAL){const a=[{g:k,t:Date.now()},...localGifts()].slice(0,12);try{localStorage.setItem('muse-gifts',JSON.stringify(a))}catch(e){}list=okGifts(a)}
  else try{const r=await fetch('/api/gifts',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({gift:k}),signal:AbortSignal.timeout(9000)});if(r.status===429)err='今天收到你好多禮物了，明天再來找我吧';else if(!r.ok)err='禮物寄丟了，等一下再試一次';else list=okGifts((await r.json()).gifts)}catch(e){err='禮物寄丟了，等一下再試一次'}
  giving=false;if(err)return say(err,5);
  if(!errand({k:'gift',g:k,list})){gifts=list;drawGifts();say('謝謝你的'+GIFT[k][0]+'！先放架上，做完再看',5);sfx('tada')}}

/* ============ 跑腿：收禮物、撿球 ============ */
let ER=null,run_=1;const heldG=group(core);heldG.visible=false;
Object.assign(NODE,{gift:[-.2,-3.55,'hub'],b1:[.85,-.15,'hub'],b2:[1.1,.55,'via'],b3:[-2.5,-1.3,'hub'],b4:[.5,-2.8,'hub']});SEAT.gift={r:PI};
['b1','b2','b3','b4'].forEach(n=>{const a=nodeV(NODE[n][2]),b=nodeV(n);SEAT[n]={r:Math.atan2(b.x-a.x,b.z-a.z)}});
function errand(e){if(S.status!=='idle'||QUIZ.on)return false;const back=S.returnTo||(ACT[S.act]?S.act:'read');ER={...e,back,ph:0,t:0};S.returnTo=null;S.stir=0;S.call=0;S.cheer=0;hideBubble();
  if(e.k==='gift'){clearG(heldG);GIFTM[e.g](heldG);setStatus('有禮物！正在跑過來');plan('call')}else{setStatus('追球去了');plan(e.n)}return true}
function erCancel(){if(!ER)return;const e=ER;ER=null;heldG.visible=false;if(e.k==='gift'&&!e.placed){gifts=e.list;drawGifts()}if(e.k==='ball')ballRest()}
function erFinish(){const b=ER.back;ER=null;heldG.visible=false;S.act=b;mark();S.next=S.now+rnd(55,95);setStatus('回去繼續'+ACT[b].label);plan(b)}
function erArrive(){ER.t=0;
  if(ER.k==='gift'){if(S.at==='call'){heldG.visible=true;setStatus('收到禮物了');say(GIFT[ER.g][1],4);sfx('yip');for(let i=0;i<8;i++)setTimeout(()=>emit('heart',wp(head,rnd(-.7,.7),rnd(.1,.6),.2),{size:rnd(.22,.36),vy:rnd(.6,1),sway:.15}),i*110)}}
  else if(S.at==='call'){setStatus('撿回來了');say(pick(['撿到了！再丟一次？','你看，我超快的','給你，再來！']),3.4);sfx('yip')}}
function stepErrand(dt){run_=ER&&ER.k==='ball'?1.65:1;if(!ER||S.seg)return;ER.t+=dt;
  if(ER.k==='gift'){if(S.at==='call'&&ER.t>3){ER.t=0;setStatus('把禮物放到架上');hideBubble();plan('gift')}
    else if(S.at==='gift'){if(ER.t>.75&&!ER.placed){ER.placed=true;heldG.visible=false;gifts=ER.list;drawGifts();sfx('step');for(let i=0;i<5;i++)emit('star',V(-.2+rnd(-.5,.5),1.7+rnd(.4),-4.4),{size:.26,vy:.4,dur:1.2})}if(ER.t>1.8)erFinish()}}
  else if(S.at===ER.n&&ER.ph===0){if(ER.t>.4&&BALL.st!=='hand'){BALL.st='hand';sfx('hop')}if(ER.t>.75){ER.ph=1;setStatus('抱著球跑回來了');plan('call')}}
  else if(S.at==='call'&&ER.ph===1){if(ER.t>.25&&BALL.st==='hand'){ballRest(true)}if(ER.t>4.2)erFinish()}}
function erPose(q){const t=S.now;if(!ER)return;
  if(ER.k==='gift'&&heldG.visible){q.prop=null;if(S.at==='gift'&&!S.seg){const u=smooth(.1,.7,ER.t);q.hL=[.2,lerp(.95,1.25,u),.7];q.hR=[-.2,lerp(.95,1.25,u),.7]}else{q.hL=[.2,.92,.58];q.hR=[-.2,.92,.58]}if(!S.seg&&S.at==='call'){q.hp=.16;q.gy=.5;q.ty=Math.sin(t*9)*.6;q.tr=-.55;q.bob=Math.abs(Math.sin(t*7))*.06*calm}}
  if(ER.k==='ball'){if(BALL.st==='hand'){q.hL=[.17,.95,.6];q.hR=[-.17,.95,.6]}if(!S.seg&&S.at===ER.n&&ER.ph===0){const u=smooth(0,.35,ER.t);q.cy=-.2*u;q.pitch=.35*u;q.hL=[.18,.5,.75];q.hR=[-.18,.5,.75];q.hp=.2}if(!S.seg&&S.at==='call'){q.ty=Math.sin(t*12)*.7;q.tr=-.55;q.bob=Math.abs(Math.sin(t*8))*.1*calm;q.hp=-.05}}}
/* 球 */
const BALL={m:group(room),st:'rest',home:V(.55,.17,3.55),a:V(),b:V(),k:0};{const m=BALL.m;sph(m,.17,.17,.17,HX.red,0,0,0,{roughness:.5});[0,PI/2].forEach(a=>{const t=add(m,new T.TorusGeometry(.165,.022,8,28),M(HX.cream),0,0,0);t.rotation.y=a});m.position.copy(BALL.home)}
function ballRest(near){BALL.st='roll';BALL.a.copy(BALL.m.getWorldPosition(tmp));BALL.b.copy(BALL.home);BALL.k=0}
function throwBall(){startAudio();setView(0);if(S.status!=='idle')return say('先讓我把事情做完，再來玩');if(QUIZ.on)return say('先把歌猜完');if(ER&&!(ER.k==='ball'&&ER.ph===1&&S.at==='call'&&!S.seg))return say('等我一下！');
  const back=ER?.back;ER=null;const n=pick(['b1','b2','b3','b4'].filter(x=>x!==BALL.last));BALL.last=n;const r=SEAT[n].r,p=nodeV(n);BALL.a.copy(BALL.m.position);BALL.b.set(p.x+Math.sin(r)*.62,.17,p.z+Math.cos(r)*.62);BALL.k=0;BALL.st='fly';sfx('hop');if(back)S.returnTo=back;errand({k:'ball',n})}
function stepBall(dt){const m=BALL.m,b=BALL;if(b.st==='hand'){const w=wp(core,0,1.0,.72);m.position.copy(w);return}if(b.st==='rest')return;b.k+=dt/(b.st==='fly'?1.5:.7);const u=Math.min(1,b.k),e=b.st==='fly'?1-Math.pow(1-u,2):u*u*(3-2*u);m.position.lerpVectors(b.a,b.b,e);
  if(b.st==='fly'){const h=u<.5?1.9*Math.sin(u/.5*PI):u<.78?.55*Math.sin((u-.5)/.28*PI):.18*Math.sin((u-.78)/.22*PI);m.position.y=lerp(b.a.y,b.b.y,e)+Math.max(0,h);if(b.lu<.5&&u>=.5||b.lu<.78&&u>=.78)sfx('step')}else m.position.y=lerp(b.a.y,.17,smooth(0,.6,u))+Math.abs(Math.sin(u*PI*2))*.12*(1-u);b.lu=u;m.rotation.x+=dt*7*(1-u);m.rotation.z-=dt*5*(1-u);if(u>=1){b.st='rest';b.lu=0}}

/* ============ 摸摸 ============ */
const PETL={head:['嗯……那裡很舒服','再摸一下，耳朵後面也要','（瞇眼）'],belly:['哈哈哈，好癢！','不行不行，肚子會笑','哈哈，投降投降'],tail:['哇！嚇我一跳','尾巴不可以突然抓啦','誰！喔，是你啊']};
function petMuse(k='head'){const asleep=S.at==='sleep'&&S.seated&&S.now>S.stir;S.petK=asleep?'head':k;S.pet=S.now+(k==='tail'?1.5:1.9);S.pet0=S.now;
  if(k==='tail'&&!asleep){sfx('yip');for(let i=0;i<3;i++)emit('star',wp(head,rnd(-.5,.5),.6,.2),{size:.28,vy:.7,dur:.9})}else{sfx(k==='belly'?'giggle':'purr');for(let i=0;i<4;i++)emit('heart',wp(head,rnd(-.5,.5),rnd(.3,.6),.2),{size:rnd(.2,.32),vy:rnd(.5,.9),sway:.12})}
  if(asleep)say('（睡得更香了）',2.5);else say(pick(PETL[k]),2.8)}
function petPose(q){if(S.pet<=S.now)return;const t=S.now,u=t-S.pet0,k=S.petK;if(S.at==='sleep'&&!S.seg){q.hr+=Math.sin(t*4)*.06;return}
  if(k==='head'){q.gy=1;q.hr+=Math.sin(t*5)*.11;q.hp=-.2;q.ty=Math.sin(t*10)*.5}
  else if(k==='belly'){q.gy=1;q.prop=null;q.hL=[.24,.78,.52];q.hR=[-.24,.78,.52];q.roll+=Math.sin(t*20)*.05*calm;q.bob+=Math.abs(Math.sin(t*16))*.05*calm;q.hp=-.2;q.hr+=Math.sin(t*9)*.1;q.ty=Math.sin(t*14)*.5}
  else{q.k=18;if(u<.5){q.bob+=Math.sin(u/.5*PI)*.45*calm;q.hL=[.85,1.45,.25];q.hR=[-.85,1.45,.25];q.prop=null}else q.hy=1.0;q.ty=u<.8?Math.sin(t*30)*.3:.9}}

/* ============ 猜歌挑戰 ============ */
const QUIZ={on:false,n:0,score:0,song:null,done:false,react:0,ok:false};const baseT=s=>s[0].replace(/[（(].*$/,'').replace(/~.*$/,'').trim();
function quizStart(){startAudio();menu(null);if(!S.sound)$('#bSnd').click();SONG.failed=false;SONG.bad=0;if(ER)erCancel();QUIZ.on=true;QUIZ.n=0;QUIZ.score=0;QUIZ.used=[];stopSong();if(S.status==='idle'){S.hold=900;S.want=null;if(!(S.at==='vinyl'&&!S.seg))goAct('vinyl')}$('#quiz').hidden=false;quizNext();quizPad()}
function quizNext(){$('#quiz').className='';if(QUIZ.n>=5){$('#quiz').className='done';const s=QUIZ.score;stopSong();$('#qHead').textContent='結果';$('#qAsk').textContent=`答對 ${s} 題`;$('#qMsg').textContent=['沒關係，多聽幾次就熟了','有聽過，但還不夠熟','不錯，記得一半以上','很厲害，應該常常在聽','差一題就滿分，好可惜！','全對！你是真正的憶蓮鐵粉'][s];$('#qOpts').innerHTML='';$('#qNext').textContent='再玩一次';$('#qNext').hidden=false;$('#qCover').hidden=true;QUIZ.end=true;if(s>=4){QUIZ.react=S.now+4;QUIZ.ok=true;sfx('tada')}return}
  QUIZ.end=false;QUIZ.n++;QUIZ.done=false;let i;do i=Math.random()*SONGS.length|0;while(QUIZ.used.includes(baseT(SONGS[i])));const s=QUIZ.song=SONGS[i],a=baseT(s);QUIZ.used.push(a);const o=[a];while(o.length<4){const x=baseT(pick(SONGS));if(!o.includes(x))o.push(x)}o.sort(()=>Math.random()-.5);
  $('#qHead').textContent=`第 ${QUIZ.n} 題，共 5 題`;$('#qAsk').textContent='這是哪一首？';$('#qMsg').textContent='';$('#qNext').hidden=true;$('#qCover').hidden=true;$('#qOpts').innerHTML='';
  o.forEach(x=>{const b=document.createElement('button');b.textContent=x;b.onclick=()=>quizPick(b,x===a);if(x===a)b.dataset.ok=1;$('#qOpts').append(b)});startSong(s,true)}
function quizPick(b,ok){if(QUIZ.done)return;QUIZ.done=true;QUIZ.ok=ok;$('#quiz').className=ok?'done win':'done';QUIZ.react=S.now+3;[...$('#qOpts').children].forEach(x=>{x.disabled=true;if(x.dataset.ok)x.classList.add('ok')});if(ok){QUIZ.score++;sfx('tada');for(let i=0;i<8;i++)setTimeout(()=>emit(i%2?'star':'heart',wp(head,rnd(-.8,.8),rnd(0,.7),.2),{size:.3,vy:.8}),i*90)}else{b.classList.add('no');sfx('sad')}
  $('#qAsk').textContent=ok?'答對了！':'可惜，是《'+baseT(QUIZ.song)+'》';$('#qMsg').textContent='收錄於《'+QUIZ.song[1]+'》';const c=$('#qCover');c.onload=()=>c.hidden=false;c.src=LOCAL&&window.COVERS?COVERS[QUIZ.song[3]]:'covers/'+QUIZ.song[3];showCover(QUIZ.song[3]);$('#qNext').textContent=QUIZ.n<5?'下一題':'看結果';$('#qNext').hidden=false}
function quizStop(){QUIZ.on=false;$('#quiz').hidden=true;quizPad();stopSong()}
function quizPose(q){if(!(QUIZ.on&&QUIZ.react>S.now)||S.at!=='vinyl')return;const t=S.now;if(QUIZ.ok){q.k=14;q.hL=[.9,1.52+Math.sin(t*12)*.08,.3];q.hR=[-.9,1.52-Math.sin(t*12)*.08,.3];q.bob=Math.abs(Math.sin(t*8))*.26*calm;q.ty=Math.sin(t*12)*.6}else{q.k=6;q.bob=0;q.roll=0;q.hp=.34;q.hr=Math.sin(t*3)*.12;q.hy=0;q.hL=[.4,.62,.2];q.hR=[-.4,.62,.2];q.ty=0}}

/* ============ 彩蛋 ============ */
const EGGS=[['book','高處有一本特別的書','溫暖木屋'],['clock','時鐘裡好像有誰','溫暖木屋'],['cushion','床上的黃色抱枕下面','哪裡都行'],['mouse','沙發後面，轉個角度看看','哪裡都行'],['vac','地上那個一直在忙的','科技小窩'],['hex','牆上一顆一顆會發光的','科技小窩'],['snow','下雪的時候看看窗外','預覽天氣也可以'],['star','晴朗的夜晚看看窗外','預覽時間也可以']];
const EGG={got:new Set(),wear:true,fx:{}};try{JSON.parse(localStorage.getItem('muse-eggs')||'[]').forEach(x=>EGGS.some(e=>e[0]===x)&&EGG.got.add(x));EGG.wear=localStorage.getItem('muse-hat')!=='0'}catch(e){}
const eggDone=()=>EGG.got.size>=EGGS.length;
/* 藏起來的東西 */
const eB=group(only.warm.length?room:room,-4.45,2.42,-3.72);only.warm.push(eB);{const g=eB;box(g,.42,.09,.32,HX.gold,0,0,0,.02);box(g,.38,.06,.33,HX.white,.015,0,0,.01);const s=flat(g,star5(.1),HX.red,0,.047,0,.006);s.rotation.x=-PI/2}
const eBird=group(WB,-3.6,3.75,.05);{sph(eBird,.13,.13,.12,HX.gold,0,0,.1);sph(eBird,.06,.035,.07,HX.orange,0,-.01,.25);[-1,1].forEach(s=>sph(eBird,.02,.024,.015,HX.dark,s*.06,.04,.2))}eBird.visible=false;
const eDuck=group(bed,-1.05,1.1,-1.35);{sph(eDuck,.17,.13,.2,HX.lemon,0,.08,0);sph(eDuck,.12,.12,.12,HX.lemon,0,.27,.08);sph(eDuck,.06,.025,.06,HX.orange,0,.25,.2);[-1,1].forEach(s=>sph(eDuck,.017,.02,.012,HX.dark,s*.06,.3,.18))}eDuck.visible=false;
const eMouse=group(arm,.2,0,-1.18);eMouse.rotation.y=PI;{const c='#c9bfb2';sph(eMouse,.13,.11,.18,c,0,.12,0);[-1,1].forEach(s=>{sph(eMouse,.06,.06,.02,HX.coral,s*.08,.24,.08);sph(eMouse,.016,.018,.012,HX.dark,s*.05,.15,.165)});sph(eMouse,.018,.018,.018,HX.coral,0,.12,.185);tube(eMouse,[[0,.06,-.16],[.08,.04,-.28],[.02,.08,-.4]],.012,HX.coral)}
let snowWave=0,bigStar=0;
function findEgg(k){const fresh=!EGG.got.has(k);EGG.got.add(k);EGG.fx[k]=S.now;try{localStorage.setItem('muse-eggs',JSON.stringify([...EGG.got]))}catch(e){}
  sfx({clock:'cuckoo',vac:'beep',mouse:'squeak',cushion:'squeak'}[k]||'tada');
  const L={book:'那本書藏了好久，是狐狸的祖傳故事',clock:'咕咕！時鐘裡住了一隻小鳥',cushion:'小鴨在這裡！我找牠好幾天了',mouse:'噓，牠是我的室友',vac:'牠叫阿圓，工作很認真',hex:'燈光秀開始！',snow:'雪人在跟我們揮手',star:'好大的流星，快許願！'}[k];
  if(fresh&&eggDone()){setTimeout(()=>{say('八個都找到了！這頂橡果帽是探險家專用的',6);sfx('tada');EGG.wear=true;setHat();eggList();for(let i=0;i<14;i++)setTimeout(()=>emit(i%2?'star':'heart',wp(head,rnd(-1,1),rnd(0,.9),.2),{size:.34,vy:.9}),i*90)},2600)}
  say(L+(fresh?`（彩蛋 ${EGG.got.size}／8）`:''),4.5);eggList()}
function eggList(){$('#eggHead').textContent=`藏起來的東西（${EGG.got.size}／8）`;$('#eggs').innerHTML=EGGS.map(e=>`<li class="${EGG.got.has(e[0])?'got':''}">${e[1]}<small>${EGG.got.has(e[0])?'找到了':e[2]}</small></li>`).join('');const b=$('#eggHat');b.hidden=!eggDone();b.textContent=EGG.wear?'脫下橡果帽':'戴上橡果帽'}
function stepEggs(dt){const f=EGG.fx,u=k=>f[k]===undefined?99:S.now-f[k];
  let v=u('book');if(v<8){const a=smooth(0,.7,v),b=smooth(7,8,v),w=a*(1-b);eB.position.set(-4.45+1.0*w,lerp(2.42,.08,a*a*(1-b)),-3.72+.35*w);eB.rotation.set(0,w*2.2,Math.sin(Math.min(1,v/.7)*PI)*1.2)}else{eB.position.set(-4.45,2.42,-3.72);eB.rotation.set(0,.25,0)}
  v=u('clock');eBird.visible=v<2.6;if(v<2.6)eBird.position.z=.05+.35*Math.abs(Math.sin(Math.min(v,2.4)/2.4*PI*2));
  v=u('cushion');eDuck.visible=v<5;if(v<5)eDuck.position.y=.95+.42*smooth(0,.35,v)*(1-smooth(4.4,5,v))+Math.abs(Math.sin(v*6))*.05;
  v=u('mouse');eMouse.position.y=v<2?Math.abs(Math.sin(v*9))*.16*(1-v/2):0;eMouse.rotation.z=Math.sin(S.now*3)*.03;
  v=u('vac');if(v<3){vac.rotation.y+=v*v*4;vac.position.y=Math.abs(Math.sin(v*9))*.12*(1-v/3)}else vac.position.y=0;
  v=u('hex');hexG.children.forEach((c,i)=>{if(c.isMesh&&i<7){const s=v<4?1+.28*Math.max(0,Math.sin(v*7-i*.9)):1;c.scale.set(s,1,s)}});
  snowWave=u('snow')<4?1:0;bigStar=u('star')<1.8?u('star')/1.8:0}
function eggSky(g,t,n){if(SKY.now.snow>.45){const x=238,y=212,c=n>.5?'#a9c6d0':'#ffffff';g.fillStyle=c;[[0,14],[-15,10],[-27,7]].forEach(a=>{g.beginPath();g.arc(x,y+a[0],a[1],0,7);g.fill()});g.fillStyle='#2d2925';g.fillRect(x-7,y-41,14,8);g.fillRect(x-10,y-34,20,2.5);[-2.6,2.6].forEach(d=>{g.beginPath();g.arc(x+d,y-29,1.1,0,7);g.fill()});g.fillStyle='#f08c2e';g.beginPath();g.moveTo(x,y-27);g.lineTo(x+8,y-25.500);g.lineTo(x,y-24.500);g.fill();g.fillStyle='#c9372c';g.fillRect(x-7,y-21.500,14,3);g.strokeStyle='#7d4c2b';g.lineWidth=1.8;const a=snowWave?Math.sin(t*12)*.5-.9:-.2;g.beginPath();g.moveTo(x+9,y-15);g.lineTo(x+9+Math.cos(a)*13,y-15+Math.sin(a)*13);g.moveTo(x-9,y-15);g.lineTo(x-21,y-19);g.stroke()}
  if(bigStar){const u=bigStar,x=330-u*330,y=10+u*120;g.globalAlpha=Math.sin(u*PI);const l=g.createLinearGradient(x,y,x+110,y-40);l.addColorStop(0,'#fff6d0');l.addColorStop(1,'rgba(255,246,208,0)');g.strokeStyle=l;g.lineWidth=5;g.beginPath();g.moveTo(x,y);g.lineTo(x+110,y-40);g.stroke();g.fillStyle='#fffbe6';g.beginPath();g.arc(x,y,6,0,7);g.fill();g.globalAlpha=1}}

/* ============ 拍立得 ============ */
let shotUrl='',shotFile=null;const SITE='https://muse-home.netlify.app/';
/* 手機：開啟系統分享選單，照片直接帶進 App。
   電腦：社群網站不接受網頁直接塞照片，所以先複製照片，再打開發文頁讓人貼上 */
const SOC={fb:['Facebook',()=>'https://www.facebook.com/'],ig:['Instagram',()=>'https://www.instagram.com/'],th:['Threads',t=>'https://www.threads.com/intent/post?text='+encodeURIComponent(t+' '+SITE)],x:['X',t=>'https://x.com/intent/tweet?text='+encodeURIComponent(t)+'&url='+encodeURIComponent(SITE)]};
const shotMsg=s=>{$('#shotMsg').textContent=s};
async function shareTo(k){if(!shotFile)return;const[name,url]=SOC[k],go=$('#shotGo');go.hidden=true;
  if(matchMedia('(pointer: coarse)').matches&&navigator.canShare?.({files:[shotFile]})){shotMsg('在分享選單裡選 '+name+'。沒看到的話，先按「存下來」再到 '+name+' 發文');try{await navigator.share({files:[shotFile]})}catch(e){if(e.name!=='AbortError')shotMsg('分享選單打不開，請先按「存下來」再到 '+name+' 發文')}return}
  const h=HOLS.find(z=>z.id===HOL.cur),link=url('來 aMUSE Den 找 Muse 玩，拍了一張照片'+(h?'。最近的佈置是'+h.name:''));let copied=false;
  if(k!=='ig')try{await navigator.clipboard.write([new ClipboardItem({'image/png':shotFile.slice(0,shotFile.size,'image/png')})]);copied=true}catch(e){}
  if(!copied)$('#shotSave').click();
  shotMsg(copied?'照片已複製。到 '+name+' 發文時，按 '+(/Mac/.test(navigator.platform)?'⌘V':'Ctrl+V')+' 貼上':'照片已存到下載資料夾。到 '+name+(k==='ig'?' 按「建立」':' 發文時')+'，選這張照片上傳');
  const w=window.open(link,'_blank');if(w)w.opener=null;else{go.href=link;go.textContent='打開 '+name;go.hidden=false}}
document.querySelectorAll('#soc button').forEach(b=>b.onclick=()=>shareTo(b.dataset.s));
function takeShot(){startAudio();menu(null);sfx('shutter');S.wave=0;stepCam(0);renderer.render(scene,camera);const src=canvas,k=src.width/W,side=Math.min(W,H-Math.min(padT,60)-40)*.98,cy=padT+(H-padT-padB)/2,x=(W-side)/2,y=clamp(cy-side/2,0,H-side);
  const c=document.createElement('canvas');c.width=1000;c.height=1200;const g=c.getContext('2d'),t=S.theme==='tech';g.fillStyle='#fffdf7';g.fillRect(0,0,1000,1200);const r=g.createRadialGradient(500,480,60,500,480,640),q=S.night?(t?['#1f5263','#081a25']:['#2d5c67','#0d2532']):(t?['#eef6f7','#9fbfcc']:['#f6f1d4','#a9cdbd']);r.addColorStop(0,q[0]);r.addColorStop(1,q[1]);g.fillStyle=r;g.fillRect(50,50,900,900);g.drawImage(src,x*k,y*k,side*k,side*k,50,50,900,900);
  const d=new Date(Date.now()+SKY.off*1000),h=HOLS.find(z=>z.id===HOL.cur);g.fillStyle='#21453f';g.textAlign='left';g.font='54px '+F_;g.fillText('aMUSE Den',56,1040);g.font='34px '+F_;g.fillStyle='#4c6d64';g.fillText(`${d.getUTCFullYear()}.${d.getUTCMonth()+1}.${d.getUTCDate()}　${SKY.city}　${SKY.real&&!SKY.force?SKY.real.temp+'°　':''}${KIND[SKY.kind][0]}`,56,1104);if(h){g.textAlign='right';g.fillStyle='#d9692e';g.fillText(h.name,944,1104)}
  g.textAlign='right';g.fillStyle='#8aa198';g.font='25px '+F_;g.fillText(SITE,944,1166);
  $('#flash').classList.remove('go');void $('#flash').offsetWidth;$('#flash').classList.add('go');
  c.toBlob(b=>{if(shotUrl)URL.revokeObjectURL(shotUrl);shotUrl=URL.createObjectURL(b);$('#shotImg').src=shotUrl;const n='aMUSE-Den-'+d.toISOString().slice(0,10)+'.png';$('#shotSave').href=shotUrl;$('#shotSave').download=n;shotFile=new File([b],n,{type:'image/png'});shotMsg('');$('#shotGo').hidden=true;$('#shot').showModal()},'image/png')}

/* ============ 睡覺時掛出來的門牌 ============ */
const door=group(room,-2.1,-.5,5.54);door.visible=false;let doorK=0;
{const g=door;[-.62,.62].forEach(x=>cyl(g,.014,.014,.42,HX.cream,x,-.21,0,{},6));box(g,2.1,1.02,.08,HX.brown,0,-.9,0,.09);box(g,1.98,.9,.03,HX.cream,0,-.9,.035,.07);[-.62,.62].forEach(x=>sph(g,.045,.045,.03,HX.gold,x,-.46,.06));
 const s=sign(g,1.9,.82,0,-.9,.056,(c,w,h)=>{const f=(t,x,y,z,k)=>{c.font=z+'px '+F_;c.fillStyle=k;c.textAlign='center';c.fillText(t,x,y)};f('Do Not',w/2,h*.4,58,'#21453f');c.font='76px '+F_;c.textAlign='center';c.lineJoin='round';c.lineWidth=12;c.strokeStyle='#ffffff';c.strokeText('Disfurb',w/2,h*.8);f('Disfurb',w/2,h*.8,76,'#d9692e');
  c.fillStyle='#7d4c2b';[[44,42],[w-44,h-40]].forEach(([x,y])=>{c.beginPath();c.ellipse(x,y+7,12,10,0,0,7);c.fill();[[-14,-5],[-5,-13],[5,-13],[14,-5]].forEach(q=>{c.beginPath();c.arc(x+q[0],y+q[1],4.6,0,7);c.fill()})});f('z',w-62,54,30,'#2f7d72');f('Z',w-38,40,40,'#2f7d72')});
 document.fonts?.load('40px Huninn','Do Not Disfurb zZ').then(()=>{const m=s.material.map;const n=sign(g,1.9,.82,0,-.9,.058,m.draw);Object.assign(n.material,{emissive:C('#ffffff'),emissiveMap:n.material.map,emissiveIntensity:.42});s.removeFromParent()}).catch(()=>{})}
function stepDoor(dt){const on=S.at==='sleep'&&S.seated&&!S.seg;doorK=damp(doorK,on?1:0,on?5:9,dt);door.visible=doorK>.03;if(!door.visible)return;door.scale.setScalar(doorK*1.5);door.rotation.z=Math.sin(S.now*1.5)*.035+Math.sin(S.now*7)*.35*(1-doorK);door.rotation.x=Math.sin(S.now*1.1)*.03}

/* 可以點的小東西 */
hit(eB,.5,.3,.42,0,.05,0,'egg:book');hit(WB,1.1,1.1,.3,-3.6,3.75,.15,'egg:clock');hit(bed,.95,.8,.55,-1.05,1.3,-1.6,'egg:cushion');hit(eMouse,.5,.45,.6,0,.15,0,'egg:mouse');hit(vac,.8,.4,.8,0,.15,0,'egg:vac');hit(hexG,2.2,1.5,.2,.25,0,.05,'egg:hex');hit(BALL.m,.5,.5,.5,0,0,0,'ball');hit(rack,1,1.75,.5,0,.9,0,'rack');

/* ============ 即時狀態：讀取同網站的 /api/status ============ */
const LIVE={url:/^https?:$/.test(location.protocol)?'/api/status':'',every:10000,hold:0,seen:null,fails:0,timer:0,busy:false};
function liveNote(s){$('#stNote').textContent=s}
function applyLive(d){
  const first=LIVE.seen===null,fin=d.finished_at||0,fresh=!first&&fin>LIVE.seen;LIVE.seen=fin;
  const verb=d.label||'正在幫你做事';if(ACT.work.verb!==verb){ACT.work.verb=verb;if(S.status==='working'&&S.at==='work'&&!S.seg)setStatus(verb)}
  if(d.status==='working'||d.status==='waiting')return setAgent(d.status);
  if(S.status==='done')return; // 讓慶祝動畫播完，會自己回到休息
  setAgent(fresh?'done':'idle');
}
async function poll(){
  clearTimeout(LIVE.timer);if(document.hidden||LIVE.busy)return;LIVE.busy=true;
  try{
    const res=await fetch(LIVE.url,{cache:'no-store',signal:AbortSignal.timeout(8000)});if(!res.ok)throw new Error(res.status);const d=await res.json();
    if(!['idle','working','waiting'].includes(d.status))throw new Error('format');
    LIVE.fails=0;liveNote('已和 Muse 連線。點選項目可預覽 20 秒');if(performance.now()>LIVE.hold)applyLive(d);
  }catch(e){if(++LIVE.fails>=3){liveNote('讀不到狀態，正在重試');if(performance.now()>LIVE.hold&&(S.status==='working'||S.status==='waiting'))setAgent('idle')}}
  LIVE.busy=false;LIVE.timer=setTimeout(poll,LIVE.fails>=3?60000:LIVE.every);
}
if(LIVE.url){liveNote('正在連線');document.addEventListener('visibilitychange',()=>{if(!document.hidden)poll()});setTimeout(poll,1200)}

/* ============ 主迴圈 ============ */
/* ============ 小黑貓 ============ */
// 逗貓棒：竿子從爪子伸出去，羽毛吊在貓上方
const WAND=group(room);WAND.visible=false;const wStick=add(WAND,new T.CylinderGeometry(.03,.042,1,8),M('#c2402a'),0,0,0),wLine=add(WAND,new T.CylinderGeometry(.01,.01,1,6),M('#f4efe6'),0,0,0,false),wToy=group(WAND);
['#e8553a','#f0b44a','#3d9f98'].forEach((c,i)=>{const f=sph(wToy,.04,.13,.02,c,(i-1)*.07,-.1,0);f.rotation.z=(i-1)*.55});sph(wToy,.05,.05,.05,'#f7d060',0,0,0);
const UPV=V(0,1,0),link=(m,a,b)=>{const d=b.clone().sub(a),L=d.length();m.position.copy(a).addScaledVector(d,.5);m.quaternion.setFromUnitVectors(UPV,d.divideScalar(L));m.scale.set(1,L,1)};
function stepWand(){const on=S.at==='playcat'&&!S.seg;WAND.visible=on;if(!on)return;const t=S.now,near=CAT.at==='toy'&&!CAT.seg&&!CAT.lv,
  toy=V((near?CAT.g.position.x:-1.4)+Math.sin(t*3.1)*.22,1.12+Math.sin(t*4.3)*.2,(near?CAT.g.position.z:2.62)-.12+Math.cos(t*2.3)*.16),hand=wp(core,P.hR.x,P.hR.y,P.hR.z),tip=hand.clone().lerp(toy,.62);tip.y=Math.max(hand.y,toy.y)+.42;
  link(wStick,hand,tip);link(wLine,tip,toy);wToy.position.copy(toy);wToy.rotation.z=Math.sin(t*7)*.5}
{ // 餵食區：飼料碗、水碗、零食罐、肉泥條
  const g=group(room,-.82,0,3.05);box(g,.5,.02,.95,'#3d7f78',0,.012,0,.01);
  [[-.22,'#d9693b','#8a5630'],[.2,'#fbeccd','#8fd0ee']].forEach(([z,c,f],k)=>{lathe(g,[[0,0],[.15,0],[.18,.11],[.155,.11],[.13,.035],[0,.035]],c,0,.02,z);cyl(g,.13,.13,.012,f,0,.095,z);if(!k)for(let i=0;i<16;i++){const v=i*2.4,q=.1*Math.sqrt(i/16);sph(g,.028,.02,.028,'#a8703c',Math.cos(v)*q,.11,z+Math.sin(v)*q)}});
  const j=group(g,.02,0,-.66);box(j,.22,.3,.22,'#f0b44a',0,.16,0,.06);cyl(j,.09,.09,.05,'#8a5630',0,.335,0);
  const lb=add(j,new T.PlaneGeometry(.18,.11),new T.MeshBasicMaterial({map:tex(256,160,q=>{q.fillStyle='#fff8ea';q.fillRect(0,0,256,160);q.fillStyle='#4a3420';q.textAlign='center';q.font='bold 64px Huninn,"PingFang TC",sans-serif';q.fillText('貓零食',128,105)})}),0,.16,.112,false);lb.receiveShadow=false;
  [0,1,2].forEach(i=>{const s=box(g,.06,.025,.3,['#e8553a','#3f9270','#f4a0ac'][i],-.1+i*.085,.035,.6,.01);s.rotation.y=(i-1)*.12})}
const CAT=(()=>{const K='#1f1d22',g=group(room,-1,0,-1.8),b=group(g),o={roughness:.85};
  const body=group(b,0,.3,0);sph(body,.2,.19,.3,K,0,0,0,o);
  const head=group(b,0,.52,.27);sph(head,.2,.18,.18,K,0,0,0,o);[-1,1].forEach(s=>{const e=add(head,new T.ConeGeometry(.072,.14,16),M(K,o),s*.115,.17,-.01);e.rotation.z=-s*.3;const i=add(head,new T.ConeGeometry(.036,.08,12),M('#e79aa0'),s*.113,.16,.025);i.rotation.z=-s*.3});
  const eyes=[-1,1].map(s=>{const e=group(head,s*.077,.028,.16);sph(e,.043,.048,.02,new T.MeshBasicMaterial({color:'#ffd23f'}),0,0,0);sph(e,.014,.037,.008,'#111111',0,0,.019);sph(e,.008,.008,.004,new T.MeshBasicMaterial({color:'#ffffff'}),.013,.017,.026);return e});
  sph(head,.018,.012,.012,'#e79aa0',0,-.033,.18);[-1,1].forEach(s=>[0,1].forEach(k=>tube(head,[[s*.05,-.045-k*.018,.17],[s*.21,-.035-k*.04,.15]],.0032,'#d8d4cc')));
  const nk=add(b,new T.TorusGeometry(.12,.022,8,28),M('#d8382f'),0,.41,.22);nk.rotation.x=PI/2-.45;sph(b,.033,.033,.033,'#f2c14e',0,.37,.33,{metalness:.6,roughness:.3});
  const legs=[[-.11,.17],[.11,.17],[-.11,-.17],[.11,-.17]].map(([x,z])=>{const l=group(b,x,.24,z);cyl(l,.05,.045,.22,K,0,-.11,0,o);sph(l,.058,.038,.072,K,0,-.212,.018,o);return l});
  const tail=group(b,0,.36,-.27);tube(tail,[[0,0,0],[0,.08,-.17],[0,.27,-.23],[.02,.43,-.15]],.043,K,o);sph(tail,.045,.045,.045,K,.02,.43,-.15,o);
  g.scale.setScalar(1.25);hit(g,.9,.9,1,0,.38,0,'cat');hit(room,.75,1.3,1.55,-4.5,.8,-3.15,'snack');
  return{g,b,body,head,eyes,legs,tail,lv:0,at:'B',path:[],seg:null,mode:'idle',t:0,wait:2,act:'sit',hop:0,r:0}})();
// 貓的落點：[x, z, 樓層, 高度]
const CP={A:[-2.2,.6,0],B:[-1,-1.8,0],C:[.6,-.8,0],D:[1.4,1.0,0],E:[-1.4,1.6,0],I:[-1.3,3.3,0],F:[-2.75,4.05,0],H:[-2.2,-2.8,0],Q:[.9,-3,0],K:[-1.4,2.83,0],toy:[-1.4,2.62,0],bed:[2.7,-1.3,0,1.3],win:[-4.15,.55,0,.7],
  s:[-2.75,4.05,1],a:[-2.2,1,1],b:[-1.5,-2,1],c:[.4,-.6,1],d:[2.4,-.1,1],e:[-1.2,3.6,1],f:[.85,3.6,1],bag:[-1.3,2.0,1,.5]};
const CE=['A-B','A-E','B-C','B-H','B-Q','C-D','C-Q','A-H','D-C','D-E','E-I','I-F','I-K','E-K','E-toy','I-toy','D-bed','A-win','F-s','s-a','s-e','e-f','a-b','a-c','a-e','b-c','c-d','d-bag'];
const CN={};CE.forEach(e=>{const[p,q]=e.split('-');(CN[p]=CN[p]||[]).push(q);(CN[q]=CN[q]||[]).push(p)});
function catRoute(from,to){const prev={[from]:null},q=[from];while(q.length){const n=q.shift();if(n===to)break;(CN[n]||[]).forEach(m=>{if(!(m in prev)){prev[m]=n;q.push(m)}})}const out=[];for(let n=to;n&&n!==from;n=prev[n])out.unshift(n);return out}
function catGo(to){const c=CAT;if(c.seg){c.path=catRoute(c.seg.to,to);return}c.path=catRoute(c.at,to);if(!c.path.length){c.mode='idle'}}
const CAT_SPOT={K:'eat',bed:'sleep',bag:'sleep',win:'sit',f:'play',e:'play',D:'play',C:'play',c:'play'};
function stepCat(dt){const c=CAT,t=S.now,fed=S.at==='fish'&&!S.seg;
  const want=S.act==='feedcat'?'K':S.act==='playcat'?'toy':fed?'K':null;if(want&&c.want!==want)catGo(want);c.want=want;
  const busy=want&&c.at===want&&!c.seg;if(busy){c.t=0;c.wait=3;c.act=want==='toy'?'play':'eat'}
  if(!c.seg&&c.path.length){const to=c.path.shift(),A0=CP[c.at],B0=CP[to],up=A0[2]!==B0[2],jump=!up&&Math.abs((A0[3]||0)-(B0[3]||0))>.05;
    c.seg={to,A:A0,B:B0,t:up?'climb':jump?'jump':'walk',k:0,dur:up?2.2:jump?.65:Math.max(.25,Math.hypot(B0[0]-A0[0],B0[1]-A0[1])/1.55)}}
  let moving=false,y=0;
  if(c.seg){const s=c.seg;s.k=Math.min(1,s.k+dt/s.dur);moving=true;let x,z,r;
    if(s.t==='climb'){const goingUp=s.B[2]===1,w=goingUp?s.k:1-s.k,an=w*2*PI,half=w>=.5;x=STAIR.x+Math.cos(an)*STAIR.r;z=STAIR.z+Math.sin(an)*STAIR.r;y=half?lerp(-1.5,0,(w-.5)*2):lerp(0,2.6,w*2);c.lv=half?1:0;r=Math.atan2(-Math.sin(an),Math.cos(an))+(goingUp?0:PI)}
    else{x=lerp(s.A[0],s.B[0],s.k);z=lerp(s.A[1],s.B[1],s.k);y=lerp(s.A[3]||0,s.B[3]||0,s.k)+(s.t==='jump'?Math.sin(s.k*PI)*.7:0);c.lv=s.A[2];r=Math.atan2(s.B[0]-s.A[0],s.B[1]-s.A[1])}
    c.g.position.set(x,y,z);c.r+=angDelta(c.r,r)*(1-Math.exp(-12*dt));
    if(s.k>=1){c.at=s.to;c.lv=s.B[2];c.seg=null;if(!c.path.length){c.act=CAT_SPOT[c.at]||'sit';c.t=0;c.wait=c.act==='sleep'?rnd(14,26):c.act==='eat'?rnd(7,10):rnd(3,8)}}}
  else{const p=CP[c.at];c.t+=dt;c.g.position.set(p[0],p[3]||0,p[1]);
    const face=c.act==='eat'?PI/2:c.act==='sleep'?.9:c.act==='play'?(busy?c.r:c.r+dt*2.2):.7;c.r+=angDelta(c.r,face)*(1-Math.exp(-5*dt));
    if(busy&&want==='toy'){c.g.position.x+=Math.sin(t*1.7)*.16;c.g.position.z+=Math.sin(t*1.15)*.14;c.r+=angDelta(c.r,Math.atan2(muse.position.x-c.g.position.x,muse.position.z-c.g.position.z))*(1-Math.exp(-14*dt))}
    if(c.t>c.wait){const all=Object.keys(CP).filter(k=>k!==c.at&&k!=='F'&&k!=='s'),same=all.filter(k=>CP[k][2]===c.lv),other=all.filter(k=>CP[k][2]!==c.lv);catGo(pick(Math.random()<.32?other:same))}}
  const par=c.lv?up:room;if(c.g.parent!==par)par.add(c.g);
  // 姿勢
  const a=moving?'walk':c.act,hop=c.hop>t?Math.abs(Math.sin((c.hop-t)*9))*.3:0,pl=a==='play'?Math.abs(Math.sin(t*5))*.22*(Math.sin(t*.9)>0?1:0):0;
  c.g.rotation.y=c.r;c.b.position.y=hop+pl+(a==='walk'?Math.abs(Math.sin(t*11))*.035:a==='sleep'?-.14:0);
  c.legs.forEach((l,i)=>{const front=i<2;l.rotation.x=a==='walk'?Math.sin(t*11+(i===0||i===3?0:PI))*.55:a==='sleep'?(front?-1.45:1.45):a==='sit'&&!front?-1.1:a==='play'&&front?-pl*4:0});
  c.body.rotation.x=a==='sit'?-.45:a==='eat'?.18:0;c.body.scale.y=a==='sleep'?1+Math.sin(t*2)*.04:1;
  c.head.position.set(a==='sleep'?.09:0,a==='sit'?.57:a==='sleep'?.36:a==='eat'?.33+Math.sin(t*9)*.025:.52,a==='eat'?.36:.27);c.head.rotation.set(a==='eat'?.55:a==='sleep'?.3:0,a==='sit'?Math.sin(t*.7)*.45:0,a==='sleep'?.28:0);
  const blink=a==='sleep'?.1:(t%4.3<.13?.1:1);c.eyes.forEach(e=>e.scale.y=blink);
  c.tail.rotation.set(a==='sleep'?-1.5:a==='eat'?.2:0,0,Math.sin(t*(a==='play'?7:2.2))*(a==='sleep'?.06:.35));
  if(a==='sleep'&&c.lv===view)every('catz',1.7,()=>emit('heart',c.g.getWorldPosition(V()).add(V(0,.6,0)),{size:.14,vy:.25,sway:.05,dur:1.4}))}
function petCat(){const c=CAT;sfx('squeak');c.hop=S.now+.7;if(!c.seg&&c.act==='sleep'){c.act='sit';c.t=0;c.wait=5}emit('heart',c.g.getWorldPosition(V()).add(V(0,.85,0)),{size:.26,vy:.5,sway:.06,dur:1.6})}
function step(dt){S.now+=dt;muse.visible=S.lv===view;bubble.style.visibility=muse.visible?'':'hidden';if(S.theme==='tech'){stepVac(S.now);fans.forEach(f=>f.rotation.x+=dt*(S.status==='working'?11:4))}stepLife();stepErrand(dt);stepMuse(dt);stepBall(dt);stepCat(dt);stepWand();stepEggs(dt);stepDoor(dt);if(heldG.visible){heldG.position.set(0,(P.hL.y+P.hR.y)/2-.06,P.hL.z+.12);heldG.scale.setScalar(1.5)}HOL.anim.forEach(f=>f(S.now));stepParts(dt);stepSong(dt);stepLight(dt);stepCam(dt);
  skyT+=dt;if(skyT>.08){skyT=0;if(A.deco.visible||view)drawSky(S.now+4,nK);if(view){drawScreen(scrTx.g);scrTx.needsUpdate=true}if(S.theme==='tech'){if(B.deco.visible)drawDash(S.now);blink.forEach(b=>b.visible=Math.sin(S.now*(S.status==='working'?9:2.4)+b.userData.p)>-.4)}const hn=hourNow();hM.rotation.z=-(hn%1)*2*PI;hH.rotation.z=-(hn%12)/12*2*PI}
  if(bubT){if(S.now>bubT)hideBubble();else{const v=wp(head,0,.95,0).project(camera);const bw=bubble.offsetWidth/2+10;bubble.style.transform=`translate(${clamp((v.x+1)/2*W,bw,W-bw)}px,${Math.max(padT+44,(1-v.y)/2*H)}px) translate(-50%,-100%)`}}}
let run=true,prev=0;
function frameLoop(t){if(!run)return;requestAnimationFrame(frameLoop);const dt=Math.min(.05,(t-prev)/1000||.016);if(++frames>60&&maxDpr>1){slow=(t-prev)>30?slow+1:Math.max(0,slow-1);if(slow>60){maxDpr=1;resize()}} // 裝置較慢時自動降低解析度
  prev=t;step(dt);stepAudio();renderer.render(scene,camera)}
resize();let th0='warm';try{th0=localStorage.getItem('muse-theme')||'warm'}catch(e){}setTheme(th0==='tech'?'tech':'warm');try{const c=localStorage.getItem('muse-city');if(CITY[c])SKY.city=c}catch(e){}syncCity(1);$('#wHour').value=hourNow();setNight(sunNow().n>.5);weatherChip();loadWeather();if(S.theme==='tech')toggleLamp(true);try{HOL.mode=localStorage.getItem('muse-hol')||'auto'}catch(e){}holRefresh();eggList();loadGifts();stepLight(0,true);stepCam(0,true);mark();viewBtn();
S.next=S.now+rnd(40,60);for(let i=0;i<60;i++)step(1/60);setStatus(ACT.read.verb);say('歡迎來我房間，隨便坐',4.5);stateBtns();
document.fonts?.ready.then(resize);
requestAnimationFrame(frameLoop);
window.MuseRoom={CAT,catGo,setView,setAgent,goAct,get view(){return view},season,at(k){const h=hits.find(h=>h.userData.a===k),v=h.getWorldPosition(V()).project(camera);return[(v.x+1)/2*W,(1-v.y)/2*H]},HOL,HOLS,buildHol,EGG,findEgg,giveGift,throwBall,petMuse,QUIZ,get ER(){return ER},sky:skyCv,SKY,setKind,SONG,nextSong,setTheme,setStatus:setAgent,S,cam,go,step,stop(){run=false},render(){renderer.render(scene,camera)}};
})();
