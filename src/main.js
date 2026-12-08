import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// Original scene implementation. Visual references are documented in REFERENCES.md.
const TAU = Math.PI * 2;
const BURST = 2.76;
const clamp = v => Math.max(0, Math.min(1, v));
const smooth = v => { v = clamp(v); return v * v * (3 - 2 * v); };
let seed = 12252026;
function random() { seed = (1664525 * seed + 1013904223) >>> 0; return seed / 4294967296; }

const canvas = document.querySelector('#scene');
const audio = document.querySelector('#bgm');
const gate = document.querySelector('#begin');
const message = document.querySelector('#message');
const controls = document.querySelector('#controls');
const soundButton = document.querySelector('#sound');
const replayButton = document.querySelector('#replay');
const startButton = document.querySelector('#start');
const errorBox = document.querySelector('#error');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
} catch (error) {
  errorBox.hidden = false;
  startButton.disabled = true;
  throw error;
}
renderer.setClearColor(0x000000, 1);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(36, 1, .1, 160);
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(1280, 720), .58, .48, .95);
composer.addPass(bloom);
composer.addPass(new OutputPass());

let portrait = false;
let time = 0, playing = false, wallStart = 0, endStart = 0, audioStarted = false;
let dragAngle = 0, dragStart = null, pointerX = 0, smoothedX = 0;
const shared = {
  uTime: { value: 0 }, uFocal: { value: 1000 }, uPixelRatio: { value: 1 },
  uShift: { value: new THREE.Vector2() }, uOrbit: { value: 0 }, uPortrait: { value: 0 }
};

const vertexShader = /* glsl */`
  uniform float uTime, uFocal, uPixelRatio, uOrbit, uMode, uPortrait;
  uniform vec2 uShift;
  attribute float aSize, aPhase, aTrail, aHero;
  attribute vec3 aVelocity;
  varying vec3 vColor;
  varying float vAlpha, vHero;
  float ease(float x) { x=clamp(x,0.,1.);return x*x*(3.-2.*x); }
  vec3 rotateY(vec3 p, float a) { float c=cos(a),s=sin(a);return vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z); }
  void main() {
    vec3 p = position;
    float size=aSize;
    float alpha=1.;
    float intensity=1.;
    float phase=aPhase;
    float orbit=uOrbit;
    vHero=aHero;
    vColor=color;
    if (uMode < .5) {
      float age=max(0.,uTime-2.76);
      // Analytic drag and gravity: the same sparks become the final needles.
      float dt=max(0.,age-aTrail*.36);
      float drag=.82;
      float flight=(1.-exp(-dt*drag))/drag;
      vec3 exploded=vec3(aVelocity.x*flight,
        9.15+(aVelocity.y+2.1/drag)*flight-2.1*dt/drag,
        aVelocity.z*flight);
      float gather=ease((uTime-4.65-(position.y/11.)*.65)/2.1);
      vec3 formed=rotateY(position,orbit)+vec3(uShift.x,uShift.y,0.);
      float curve=sin(gather*3.14159265);
      p=mix(exploded,formed,gather);
      p.x+=sin(phase)*curve*.55;
      p.y+=cos(phase)*curve*.28;
      float twinkle=.68+.32*pow(.5+.5*sin(uTime*1.7+phase),5.);
      float front=clamp(.7+formed.z*.09,.35,1.);
      float ember=(1.-aTrail*.78)*(.7+.3*sin(phase+uTime*2.));
      float ignition=ease(age/.045);
      float fade=exp(-age*.3);
      float sparkle=mix(.35,1.,step(.9,aHero));
      alpha=ignition*mix(ember*fade*.72,twinkle*front*.88,gather);
      if(uTime<2.76)alpha=0.;
      intensity=mix(1.5+sparkle,1.35,gather);
      vColor=mix(vec3(.89,.94,1.),color,gather);
      size=mix(mix(.045,.24,aHero)*(.65+.35*ember),aSize,gather);
      vHero=aHero*(1.-gather*.8);
    } else if (uMode < 1.5) {
      float h=position.y/11.;
      float reveal=ease((uTime-8.0)/1.7);
      alpha=ease((reveal-h)*18.);
      p=rotateY(p,orbit);
      alpha*=.14+.86*smoothstep(-1.7,1.5,p.z);
      alpha*=.72+.28*pow(.5+.5*sin(phase+uTime*1.5),3.);
      intensity=2.0;
      p+=vec3(uShift.x,uShift.y,0.);
    } else if(uMode<2.5) {
      alpha=ease((uTime-9.7)/1.1)*(.55+.45*pow(.5+.5*sin(phase+uTime*1.4),3.));
      p.xz*=1.+.025*sin(uTime*1.8);
      p+=vec3(uShift.x,uShift.y,0.);
      intensity=2.0;
    } else if(uMode<3.5) {
      alpha=ease((uTime-6.1)/1.5)*(.13+.27*pow(.5+.5*sin(phase+uTime*.7),6.));
      p+=vec3(uShift.x,uShift.y,0.);
      intensity=1.1;
    } else {
      // Snow begins only once the tree has formed, and continues after the music.
      float snowTime=max(0.,uTime-7.6);
      p.y=mod(position.y+9.-snowTime*(.32+aTrail*.66),30.)-9.;
      p.x+=sin(snowTime*.48+phase)*(.18+aTrail*.35)
        +sin(snowTime*.16+phase*1.7)*.45;
      alpha=ease(snowTime/2.2)*(.34+aTrail*.38);
      alpha*=.86+.14*sin(phase+snowTime*.7);
      intensity=.78;
    }
    vec4 mv=modelViewMatrix*vec4(p,1.);
    gl_Position=projectionMatrix*mv;
    if(uMode>3.5){
      vec2 screen=gl_Position.xy/gl_Position.w;
      float textArea=mix(smoothstep(.12,.48,screen.x),1.-smoothstep(-.32,-.02,screen.y),uPortrait);
      alpha*=1.-textArea*.62;
      alpha*=smoothstep(-9.,-6.,p.y)*(1.-smoothstep(19.,21.,p.y));
    }
    gl_PointSize=clamp(size*uFocal/max(1.,-mv.z),1.,48.*uPixelRatio);
    vAlpha=alpha;
    vColor*=intensity;
  }
`;

const fragmentShader = /* glsl */`
  uniform float uMode;
  varying vec3 vColor;
  varying float vAlpha,vHero;
  void main() {
    vec2 q=gl_PointCoord-.5;
    float r=length(q);
    if(r>.5||vAlpha<.002)discard;
    if(uMode>3.5){
      // Soft flakes, not the sharp star sprites used by the fireworks.
      float flake=(1.-smoothstep(.08,.47,r))*.85;
      gl_FragColor=vec4(vColor,flake*vAlpha);
      return;
    }
    float core=exp(-r*r*72.);
    float halo=exp(-r*r*18.)*.17;
    float vertical=exp(-abs(q.x)*100.)*pow(max(0.,1.-abs(q.y)*2.),2.);
    float horizontal=exp(-abs(q.y)*100.)*pow(max(0.,1.-abs(q.x)*2.),2.);
    float star=(vertical+horizontal)*vHero*.8;
    gl_FragColor=vec4(vColor,(core+halo+star)*vAlpha);
  }
`;

function cloud(data, mode) {
  const count=data.length;
  const positions=new Float32Array(count*3),colors=new Float32Array(count*3),velocity=new Float32Array(count*3);
  const sizes=new Float32Array(count),phases=new Float32Array(count),trails=new Float32Array(count),heroes=new Float32Array(count);
  data.forEach((p,i)=>{ positions.set(p.pos,i*3);colors.set(p.color,i*3);velocity.set(p.velocity||[0,0,0],i*3);sizes[i]=p.size;phases[i]=p.phase??random()*TAU;trails[i]=p.trail??random();heroes[i]=p.hero||0; });
  const geometry=new THREE.BufferGeometry();
  for(const [name,array,size] of [['position',positions,3],['color',colors,3],['aVelocity',velocity,3],['aSize',sizes,1],['aPhase',phases,1],['aTrail',trails,1],['aHero',heroes,1]])geometry.setAttribute(name,new THREE.BufferAttribute(array,size));
  const material=new THREE.ShaderMaterial({vertexShader,fragmentShader,vertexColors:true,uniforms:{...shared,uMode:{value:mode}},transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});
  const object=new THREE.Points(geometry,material);
  object.frustumCulled=false;
  scene.add(object);
  return object;
}
const pink=new THREE.Color('#e7a0c6'),silver=new THREE.Color('#ffe5ef'),rose=new THREE.Color('#9c4e7e');
const foliage=[],rayCount=1300;
const rays=Array.from({length:rayCount},(_,i)=>{
  const a=i*2.3999632297,speed=5.2+random()*8.2,depth=(random()-.5)*6;
  return [Math.cos(a)*speed*1.1,Math.sin(a)*speed*.8+1.5,depth];
});
for(let i=0;i<26000;i++) {
  const layer=Math.floor(random()*13),baseY=.5+layer*.79;
  const maxR=4.05*Math.pow(1-baseY/11.0,.87);
  const branch=Math.floor(random()*13),a=branch*TAU/13+layer*.74;
  const u=Math.pow(random(),.64),r=maxR*u;
  const fan=(random()-.5)*maxR*.32*(.3+.7*u);
  let x=Math.cos(a)*r-Math.sin(a)*fan,z=Math.sin(a)*r+Math.cos(a)*fan;
  let y=baseY+.46*(1-u)+.15*Math.sin(u*Math.PI)-(random()-.5)*.19-.18*u*u;
  if(i<350){y=10.3+random()*.65;const r2=(10.95-y)*.3;x=Math.cos(a)*r2;z=Math.sin(a)*r2;}
  const c=silver.clone().lerp(random()>.25?pink:rose,random()*.8);
  const ray=rays[Math.floor(i/20)%rayCount];
  foliage.push({pos:[x,y,z],color:c.toArray(),size:.047+random()**3*.065,velocity:ray,trail:(i%20)/20,phase:random()*TAU,hero:i%20===0?(i%180===0?1:.45):0});
}
cloud(foliage,0);

const garland=[];
for(let i=0;i<4200;i++) {
  const h=i/4200,a=h*TAU*4.65+.5,r=4.1*Math.pow(1-h,.87)+.1;
  const j=(random()-.5)*.085;
  garland.push({pos:[Math.sin(a)*(r+j),.55+h*10.2+(random()-.5)*.07,Math.cos(a)*(r+j)],color:new THREE.Color('#ffe4ed').toArray(),size:.055+random()*.045,hero:i%43===0?.7:0});
}
cloud(garland,1);

const heart=[];
for(let i=0;i<950;i++) {
  const a=random()*TAU,r=i%3===0?1:Math.sqrt(random());
  heart.push({pos:[16*Math.sin(a)**3*r*.038,11.75+(13*Math.cos(a)-5*Math.cos(2*a)-2*Math.cos(3*a)-Math.cos(4*a))*r*.038,(random()-.5)*.12],color:new THREE.Color('#ffd6e6').toArray(),size:.045+random()*.045,hero:i%80===0?.7:0});
}
cloud(heart,2);

const ground=[];
for(let i=0;i<1800;i++) {
  const a=random()*TAU,r=i<700?4.55+(random()-.5)*.07:Math.sqrt(random())*7.5;
  ground.push({pos:[Math.cos(a)*r,-.13+random()*.04,Math.sin(a)*r],color:new THREE.Color('#ce9bb8').toArray(),size:.03+random()*.065});
}
cloud(ground,3);
const snow=[];
for(let i=0;i<860;i++){
  const layer=i%10;
  const near=layer===0;
  const z=near?8+random()*5:layer<4?random()*9-1:-14+random()*12;
  snow.push({pos:[(random()-.5)*46,random()*30-9,z],
    color:new THREE.Color('#edf3ff').toArray(),
    size:near?.10+random()*.065:layer<4?.055+random()*.045:.035+random()*.03,
    trail:near?.6+random()*.4:.15+random()*.6,hero:0});
}
cloud(snow,4);

// Soft floor illumination and a restrained atmosphere, both below the bloom threshold.
function glowTexture(){
  const cv=document.createElement('canvas');cv.width=cv.height=128;const g=cv.getContext('2d');
  const grad=g.createRadialGradient(64,64,0,64,64,64);grad.addColorStop(0,'#fff2f8');grad.addColorStop(.08,'#ffdbeddd');grad.addColorStop(.24,'#e8a4cb70');grad.addColorStop(.55,'#bd6aa824');grad.addColorStop(1,'#8a509900');g.fillStyle=grad;g.fillRect(0,0,128,128);return new THREE.CanvasTexture(cv);
}
const glowMap=glowTexture();
const floorGlow=new THREE.Mesh(new THREE.PlaneGeometry(16,16),new THREE.MeshBasicMaterial({map:glowMap,color:0xa46387,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending}));
floorGlow.rotation.x=-Math.PI/2;floorGlow.position.y=-.2;scene.add(floorGlow);
const atmosphere=new THREE.Sprite(new THREE.SpriteMaterial({map:glowMap,color:0x714768,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending}));atmosphere.scale.set(16,19,1);scene.add(atmosphere);

const comet=new THREE.Sprite(new THREE.SpriteMaterial({map:glowMap,color:0xffedf7,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending}));scene.add(comet);
const flash=new THREE.Sprite(new THREE.SpriteMaterial({map:glowMap,color:0xffffff,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending}));flash.position.set(0,9.15,0);scene.add(flash);
const trailCount=500;
const trailPositions=new Float32Array(trailCount*3),trailColors=new Float32Array(trailCount*3);
const trailGeometry=new THREE.BufferGeometry();trailGeometry.setAttribute('position',new THREE.BufferAttribute(trailPositions,3));trailGeometry.setAttribute('color',new THREE.BufferAttribute(trailColors,3));
const trail=new THREE.Points(trailGeometry,new THREE.PointsMaterial({size:.05,vertexColors:true,map:glowMap,transparent:true,opacity:.8,blending:THREE.AdditiveBlending,depthWrite:false}));trail.frustumCulled=false;scene.add(trail);
function cometPath(u){u=clamp(u);const r=Math.sin(Math.PI*u)*4.0,a=u*TAU*1.6;return [Math.sin(a)*r,.6+8.55*u,Math.cos(a)*r*.6];}

const present=new THREE.Group();
const boxMat=new THREE.MeshStandardMaterial({color:0xc897af,roughness:.34,metalness:.27});
const ribbonMat=new THREE.MeshStandardMaterial({color:0xedd5df,roughness:.23,metalness:.45});
const box=new THREE.Mesh(new THREE.BoxGeometry(.66,.58,.66),boxMat);box.position.y=.29;present.add(box);
const lid=new THREE.Mesh(new THREE.BoxGeometry(.72,.12,.72),ribbonMat);lid.position.y=.6;present.add(lid);
for(const dims of [[.08,.6,.67],[.67,.6,.08]]){const band=new THREE.Mesh(new THREE.BoxGeometry(...dims),ribbonMat);band.position.y=.3;present.add(band);}
for(const side of [-1,1]){const loop=new THREE.Mesh(new THREE.TorusGeometry(.16,.018,6,28),ribbonMat);loop.position.set(side*.12,.78,0);loop.scale.set(1,.55,1);loop.rotation.z=side*.4;present.add(loop);}
present.position.z=1.8;present.rotation.y=.5;scene.add(present);
scene.add(new THREE.AmbientLight(0xe4c8dd,1.2));
const keyLight=new THREE.DirectionalLight(0xffdceb,3);keyLight.position.set(-3,10,8);scene.add(keyLight);
const rimLight=new THREE.PointLight(0xffc2de,5,14);rimLight.position.set(1,3,5);scene.add(rimLight);

function resize(){
  const w=innerWidth,h=innerHeight;portrait=w/h<.85;
  shared.uPortrait.value=portrait?1:0;
  const dpr=Math.min(devicePixelRatio||1,portrait?1.4:1.65);
  renderer.setPixelRatio(dpr);renderer.setSize(w,h,false);composer.setPixelRatio(dpr);composer.setSize(w,h);
  camera.aspect=w/h;
  camera.position.set(0,portrait?7.9:7.3,portrait?39:26);
  camera.lookAt(0,portrait?5.4:5.35,0);camera.updateProjectionMatrix();
  shared.uFocal.value=h*dpr/(2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2)));shared.uPixelRatio.value=dpr;
  document.body.classList.toggle('portrait',portrait);
}
resize();addEventListener('resize',resize);

const textLines=[...document.querySelectorAll('[data-at]')];
let previewHold=null;
const preview=document.querySelector('#preview-tools');
const seek=document.querySelector('#preview-time');
const previewEnabled=new URLSearchParams(location.search).get('preview')==='1';
preview.hidden=!previewEnabled;
function renderAt(t){
  time=t;
  const shift=smooth((t-6.8)/2.4);
  shared.uTime.value=t;
  shared.uShift.value.set(portrait?0:-3.45*shift,portrait?3.3*shift:0);
  smoothedX+=(pointerX-smoothedX)*.035;
  shared.uOrbit.value=(t>7.4?(t-7.4)*.035:0)+dragAngle+smoothedX*.075;
  const offset=shared.uShift.value;
  const atmosphereA=smooth((t-6)/2);
  atmosphere.position.set(offset.x,5.5+offset.y,-2);atmosphere.material.opacity=.11*atmosphereA;
  floorGlow.position.x=offset.x;floorGlow.position.y=offset.y-.2;floorGlow.material.opacity=.23*atmosphereA;
  present.visible=t<.45||t>6.5;
  present.position.set(t<.45?0:offset.x,t<.45?0:offset.y,1.8);
  present.scale.setScalar(t<.45?1-smooth(t/.45):smooth((t-6.5)/.8));
  const age=t-BURST;
  flash.visible=age>=0&&age<.6;
  flash.scale.setScalar(1.6+Math.max(0,age)*7);
  flash.material.opacity=Math.exp(-Math.max(0,age)*16)*.95;
  comet.visible=trail.visible=t>=.15&&t<BURST;
  if(comet.visible){
    const u=(t-.15)/(BURST-.15),p=cometPath(u);comet.position.set(...p);comet.scale.setScalar(.8);comet.material.opacity=1;
    for(let i=0;i<trailCount;i++){const lag=i/(trailCount-1),v=u-lag*.28,q=cometPath(v),s=lag*lag*.12;trailPositions.set([q[0]+Math.sin(i*2.4)*s,q[1]+Math.cos(i*1.8)*s,q[2]],i*3);const bright=v<0?0:(1-lag)**2;trailColors.set([bright,bright*.7,bright*.88],i*3);}
    trailGeometry.attributes.position.needsUpdate=true;trailGeometry.attributes.color.needsUpdate=true;
  }
  message.style.visibility=t>10.5?'visible':'hidden';
  for(const el of textLines){const a=smooth((t-Number(el.dataset.at))/.95);el.style.opacity=String(a);el.style.transform=`translateY(${(1-a)*7}px)`;}
  if(previewEnabled){seek.value=String(t);document.querySelector('#preview-label').textContent=t.toFixed(2)+' s';}
  composer.render();
}
function currentTime(now){
  if(previewHold!==null)return previewHold;
  if(!playing)return 0;
  // Keep the opening synchronized, then let the finished scene continue
  // independently so looping music never restarts the tree or snowfall.
  if(endStart)return (now-endStart)/1000;
  if(audioStarted){
    const musicTime=audio.currentTime;
    if(musicTime>=18)endStart=now-musicTime*1000;
    return musicTime;
  }
  return (now-wallStart)/1000;
}
function frame(now){renderAt(currentTime(now));requestAnimationFrame(frame);}

const fontsReady=Promise.all([document.fonts.load('24px Love'),document.fonts.load('70px Christmas')]).catch(()=>{});
fontsReady.then(()=>{startButton.disabled=false;startButton.textContent='开启这份星光';});
function restart(){
  previewHold=null;endStart=0;audioStarted=false;wallStart=performance.now();playing=true;audio.currentTime=0;
  // Called directly from the click, preserving mobile audio user activation.
  audio.play().then(()=>{audioStarted=true;}).catch(()=>{soundButton.textContent='点击开启音乐';});
  gate.classList.add('dismissed');gate.setAttribute('aria-hidden','true');controls.classList.add('ready');
}
startButton.addEventListener('click',restart);replayButton.addEventListener('click',restart);
audio.addEventListener('playing',()=>{audioStarted=true;wallStart=performance.now()-audio.currentTime*1000;});
soundButton.addEventListener('click',()=>{
  if(!audioStarted&&playing){audio.play().then(()=>{audioStarted=true;soundButton.textContent='声音开启';}).catch(()=>{});return;}
  audio.muted=!audio.muted;soundButton.textContent=audio.muted?'声音关闭':'声音开启';
});
canvas.addEventListener('pointerdown',e=>{if(time>8){dragStart={x:e.clientX,a:dragAngle};canvas.setPointerCapture(e.pointerId);}});
canvas.addEventListener('pointermove',e=>{pointerX=e.clientX/innerWidth-.5;if(dragStart)dragAngle=dragStart.a+(e.clientX-dragStart.x)*.004;});
canvas.addEventListener('pointerup',()=>{dragStart=null;});canvas.addEventListener('pointercancel',()=>{dragStart=null;});
seek.addEventListener('input',()=>{audio.pause();previewHold=Number(seek.value);gate.classList.add('dismissed');});
for(const button of document.querySelectorAll('[data-seek]'))button.addEventListener('click',()=>{audio.pause();previewHold=Number(button.dataset.seek);gate.classList.add('dismissed');renderAt(previewHold);});
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();errorBox.hidden=false;errorBox.textContent='画面暂时中断，请刷新后重试。';});
requestAnimationFrame(frame);
