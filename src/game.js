import * as T from 'three'
import {FrameMeter,presets,pixelRatio} from './performance.mjs'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
const $=s=>document.getElementById(s), V=(...args)=>new T.Vector3(...args), C=c=>new T.Color(c)
const {sin,cos,PI,abs,min,max,sqrt,hypot,pow,floor,round}=Math,tau=PI*2,lim=(x,a,b)=>max(a,min(x,b))
let seed=421, rng=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296), R=(a,b)=>a+(b-a)*rng(),pick=a=>a[floor(R(0,a.length))]
let renderMode='fast',showFPS=true
const meter=new FrameMeter()
try{
 const saved=localStorage.getItem('skybreak.graphics')
 if(Object.hasOwn(presets,saved))renderMode=saved
 showFPS=localStorage.getItem('skybreak.fps')!=='off'
}catch{}
function saveGraphics(){
 try{
  localStorage.setItem('skybreak.graphics',renderMode)
  localStorage.setItem('skybreak.fps',showFPS?'on':'off')
 }catch{}
}
let renderer=new T.WebGLRenderer({canvas:$('world'),antialias:true,alpha:false,powerPreference:'high-performance'})
// Warn only on identifiable software backends. Do not store the device name.
function softwareRendering(){
 const gl=renderer.getContext()
 const ext=gl.getExtension('WEBGL_debug_renderer_info')
 return !!ext&&/swiftshader|llvmpipe|softpipe|microsoft basic render driver|software rasterizer/i.test(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL))
}
const camera=new T.PerspectiveCamera(52,innerWidth/innerHeight,.045,420), scene=new T.Scene()
const group=(p,x=0,y=0,z=0)=>{let g=new T.Group();p.add(g);g.position.set(x,y,z);return g}
const title=group(scene),level=group(scene),nature=group(scene),air=group(scene)
let hemi=new T.HemisphereLight(0xfff7fb,0xa8bcff,1.65), sun=new T.DirectionalLight(0xffe4b9,2.22)
sun.position.set(-55,55,22);scene.add(hemi,sun)
scene.fog=new T.FogExp2(0xb6e6f7,.0095)
let materials={},geos={},cache=(key,make)=>geos[key]??=make()
function mesh(p,geo,c,x,y,z,sx=1,sy=1,sz=1,lit=true){
 const mat=c.isMaterial?c:materials[(c.isColor?c.getHex():c)+':'+lit]??=(lit?new T.MeshLambertMaterial({color:c,flatShading:true}):new T.MeshBasicMaterial({color:c}))
 let m=new T.Mesh(geo,mat);p.add(m);m.position.set(x,y,z);m.scale.set(sx,sy,sz);return m
}
function box(p,c,x,y,z,w,h,d,r=0,lit=true){
 if(r)return mesh(p,cache([w,h,d,r].join(),()=>new RoundedBoxGeometry(w,h,d,1,r)),c,x,y,z,1,1,1,lit)
 return mesh(p,cache('box',()=>new T.BoxGeometry()),c,x,y,z,w,h,d,lit)
}
function rock(p,c,x,y,z,w,h=w,d=w,n=0,lit=true){return mesh(p,cache('r'+n,()=>new T.DodecahedronGeometry(1,n)),c,x,y,z,w,h,d,lit)}
function cyl(p,c,x,y,z,a,b,h,n=8,lit=true){return mesh(p,cache('c'+[a,b,n].join(),()=>new T.CylinderGeometry(a,b,1,n)),c,x,y,z,1,h,1,lit)}
function rod(p,c,a,b,r,r2=r,n=7,lit=true){let v=b.clone().sub(a),o=a.clone().lerp(b,.5),m=cyl(p,c,...o.toArray(),r2,r,v.length(),n,lit);m.quaternion.setFromUnitVectors(V(0,1,0),v.normalize());return m}
function triangle(p,positions,colors,lit=true){
 let geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.computeVertexNormals()
 return mesh(p,geo,materials['v'+lit]??=(lit?new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,flatShading:true}):new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})),0,0,0)
}
function tris(p,fn,lit=true){let v=[],c=[];fn((a,b,d,col)=>{v.push(...a,...b,...d);let co=C(col).toArray();c.push(...co,...co,...co)});return triangle(p,v,c,lit)}
// Pack each static section into one draw. Order complete objects by size
// so the far levels can omit detail with a shorter draw range, not a copy.
function bake(g,levels=false){
 g.updateWorldMatrix(true,true)
 const inv=g.matrixWorld.clone().invert(),buckets=[[],[],[]],size=V()
 let count=0
 g.traverse(o=>{
  if(!o.isMesh)return
  const geo=o.geometry,n=geo.index?.count||geo.attributes.position.count
  const matrix=inv.clone().multiply(o.matrixWorld)
  let detail=0
  if(levels){
   if(!geo.boundingBox)geo.computeBoundingBox()
   geo.boundingBox.getSize(size)
   const span=max(size.x,size.y,size.z)*matrix.getMaxScaleOnAxis()
   // Dense grass clumps are authored as a single wide mesh.
   if(span<.96||span*span<n*.013)detail=2
   else if(span<1.64)detail=1
  }
  buckets[detail].push({o,matrix,n});count+=n
 })
 g.clear()
 if(!count)return g
 const pos=new Float32Array(count*3),colors=new Float32Array(count*3)
 const a=V(),b=V(),d=V(),v=V(),l=sun.position.clone().normalize()
 const base=C(0xa8bcff),light=C(0xfff7fb),warm=C(0),tint=C(0)
 const ends=[]
 let at=0
 for(const bucket of buckets){
  for(const {o,matrix,n} of bucket){
   const {position,color}=o.geometry.attributes,idx=o.geometry.index
   const lit=!o.material.isMeshBasicMaterial,c=o.material.color
   for(let i=0;i<n;i++){
    const j=idx?idx.getX(i):i
    v.fromBufferAttribute(position,j).applyMatrix4(matrix).toArray(pos,at)
    if(color){
     colors[at]=color.getX(j);colors[at+1]=color.getY(j);colors[at+2]=color.getZ(j)
    }else c.toArray(colors,at)
    at+=3
    if(lit&&i%3===2){
     a.fromArray(pos,at-9);b.fromArray(pos,at-6).sub(a);d.copy(v).sub(a)
     b.cross(d).normalize()
     tint.copy(base).lerp(light,.5+.5*b.y).multiplyScalar(1.65/PI).add(warm.copy(sun.color).multiplyScalar(2.22*max(0,b.dot(l))/PI))
     for(let k=at-9;k<at;k+=3){colors[k]*=tint.r;colors[k+1]*=tint.g;colors[k+2]*=tint.b}
    }
   }
  }
  ends.push(at/3)
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.BufferAttribute(pos,3))
 geo.setAttribute('color',new T.BufferAttribute(colors,3))
 geo.computeVertexNormals()
 const merged=mesh(g,geo,materials.vfalse??=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}),0,0,0)
 if(levels){
  g.detail={geo,ends}
  merged.matrixAutoUpdate=false
 }
 return g
}
// Periodic, band-limited noise shared by the sky, wind and rock shaders.
function noiseTile(){
 const N=256,data=new Uint8Array(N*N*4),saved=seed
 for(let channel=0;channel<4;channel++){
 const v=new Float32Array(N*N)
 let weight=1,total=0
 for(let n=8;n<=256;n*=2){
 let field=Float32Array.from({length:n*n},rng)
 for(let j=0;j<N;j++){
 let y=j/N*n,t=y%1;t=t*t*(3-2*t);let k=floor(y)*n,l=((floor(y)+1)%n)*n
 for(let i=0;i<N;i++){
 let x=i/N*n,s=x%1;s=s*s*(3-2*s);let a=floor(x),b=(a+1)%n
 v[i+j*N]+=weight*((field[k+a]*(1-s)+field[k+b]*s)*(1-t)+t*(field[l+a]*(1-s)+field[l+b]*s))
 }}
 total+=weight;weight*=channel==1?.76:.55
 }
 for(let i=0;i<v.length;i++)data[4*i+channel]=lim((v[i]/total-.5)*360+128,0,255)
 }
 seed=saved;let tex=new T.DataTexture(data,N,N);tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.generateMipmaps=true;tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipMapLinearFilter;tex.needsUpdate=true;return tex
}
const atmosphere={quick:{value:false},night:{value:0},pattern:{value:noiseTile()},evening:{value:0},tide:{value:0},lightDir:{value:V(.014,.235,-1).normalize()}}
const sky=new T.Mesh(new T.SphereGeometry(340,40,24),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:atmosphere,vertexShader:'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`
 varying vec3 d; uniform vec3 lightDir;uniform float tide,evening,night;uniform sampler2D pattern;
 float hash(vec2 p){return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453);}
 void main(){
 vec3 n=normalize(d);float y=n.y,e=evening;
 vec3 zen=mix(vec3(.055,.33,.71),vec3(.103,.097,.407),e);
 vec3 mid=mix(vec3(.28,.773,.98),vec3(.81,.4,.636),e);
 vec3 warm=mix(vec3(1.,.954,.749),vec3(1.,.685,.343),e);
 vec3 base=mix(warm,mid,smoothstep(-.11,.29,y));
 base=mix(base,zen,smoothstep(.18,.79,y));
 float s=distance(n,lightDir);
 vec2 uv=n.xz/(max(0.,y)+.105)*vec2(.23,.33)+vec2(tide*.006,0.);
 vec4 a=texture2D(pattern, uv*.57);
 float mass=.72*a.x+.28*texture2D(pattern,uv*1.63+.12).y;
 float clouds=smoothstep(.53,.576,mass)*smoothstep(.04,.31,y);
 float light=smoothstep(.53,.7,mass)*(1.-a.z*.54);
 vec3 under=mix(vec3(.55,.74,.913),vec3(.527,.29,.594),e);
 vec3 top=mix(vec3(1.,1.,.97),vec3(1.,.755,.51),e);
 base=mix(base,mix(top,under,light),clouds*.84);
 // A band of polar light above the observatory. Fold the arc back over
 // itself and modulate the vertical rays with the shared noise texture.
 if(night>.001){
  float az=atan(n.x,-n.z);
  vec3 dark=mix(vec3(.21,.25,.55),vec3(.015,.024,.118),smoothstep(-.07,.52,y));
  base=mix(base,dark+clouds*vec3(.092,.094,.158),night);
  for(int j=0;j<2;j++){
   float u=az+.061*tide+float(j)*2.42;
   float edge=.34+.092*sin(u*3.)+.041*sin(u*7.-tide*.18)+float(j)*.19;
   float h=y-edge;
   float ray=texture2D(pattern,vec2(az*2.15+tide*.023,y*.27)).y;
   float wave=.65+.35*cos(u*2.+.27);
   float band=smoothstep(-.024,.04,h)*(1.-smoothstep(.02,.31,h))*(.29+ray)*wave;
   vec3 glow=mix(vec3(.04,.99,.68),vec3(.61,.17,.98),smoothstep(.0,.2,h));
   base+=night*glow*(band*.63+.095*exp(-13.*abs(h)));
  }
 }
 vec2 stars=n.xz/(1.+abs(n.y))*289.;
 float st=hash(floor(stars));base+=e*smoothstep(.993,1.,st)*(1.-smoothstep(.04,.32,length(fract(stars)-.5)))*smoothstep(.25,.66,y);
 base+=(1.-night)*(vec3(.73,.37,.09)*exp(-4.1*s)+vec3(.69,.42,.1)*exp(-15.*s));
 float ray=texture2D(pattern,vec2(atan(n.y-lightDir.y,n.x-lightDir.x)*.6,.2+tide*.003)).y;
 base+=(1.-night)*vec3(.17,.16,.12)*ray*exp(-2.4*s);
 base=mix(base,mix(vec3(1.,1.,.88),vec3(.75,.95,1.),night),1.-smoothstep(.059,.0605,s));
 gl_FragColor=vec4(base,1.);}`}))
sky.renderOrder=5
scene.add(sky)
function landscape(g,center,width,height,res){
 const cam=new T.OrthographicCamera(-width/2,width/2,height/2,-height/2,1,330)
 cam.position.copy(center).addScaledVector(sun.position.clone().normalize(),160)
 cam.up.set(0,0,-1);cam.lookAt(center);cam.updateMatrixWorld()
 let w=res,h=min(renderer.capabilities.maxTextureSize,round(res*height/width))
 let depth=new T.DepthTexture(w,h,T.UnsignedIntType);depth.minFilter=depth.magFilter=T.NearestFilter
 const target=new T.WebGLRenderTarget(w,h,{depthTexture:depth})
 let temp=new T.Scene(),old=g.parent;temp.add(g);temp.overrideMaterial=new T.MeshBasicMaterial({side:T.DoubleSide})
 renderer.setRenderTarget(target);renderer.render(temp,cam);renderer.setRenderTarget(null)
 old.add(g);temp.overrideMaterial.dispose()
 const uniforms={...atmosphere,sunDepth:{value:depth},sunMat:{value:cam.projectionMatrix.clone().multiply(cam.matrixWorldInverse)},texel:{value:new T.Vector2(1/w,1/h)}}
 let material=new T.ShaderMaterial({uniforms,side:T.DoubleSide,vertexColors:true,vertexShader:`
 varying vec3 col,pt,shade,N;uniform mat4 sunMat;
 void main(){
 vec4 ws=modelMatrix*vec4(position,1.);
 pt=ws.xyz;col=color;N=normal;
 shade=(sunMat*ws).xyz*.5+.5;
 gl_Position=projectionMatrix*viewMatrix*ws;
 }`,fragmentShader:`
 varying vec3 col,pt,shade,N;
 uniform bool quick;uniform sampler2D sunDepth,pattern;uniform vec2 texel;uniform float tide,evening,night;
 uniform vec3 lightDir;
 float lit(vec2 offset){return smoothstep(-.00047,.00036,texture2D(sunDepth,shade.xy+texel*offset).r-shade.z+.00079);}
 void main(){
 vec3 ray=pt-cameraPosition;float dist=length(ray);
 float s=distance(normalize(ray),lightDir);
 float lum=1.;
 if(all(greaterThan(shade.xy,vec2(.002)))&&all(lessThan(shade.xy,vec2(.998)))){
 lum=quick?lit(vec2(0.)):(lit(vec2(-.35,-.8))+lit(vec2(.8,-.35))+lit(vec2(-.8,.35))+lit(vec2(.35,.8)))*.25;
 }
 vec2 uv=pt.xz+vec2(.58,.95)*pt.y;
 vec4 n=texture2D(pattern,uv*.076);
 float grains=quick?n.y:texture2D(pattern,uv*.83).y;
 float wash=.86+floor(n.x*6.)*.054+(.5-grains)*.176;
 float dapple=quick?.91:mix(.8,1.,smoothstep(.28,.58,texture2D(pattern,pt.xz*.017+tide*.0015).b));
 vec3 c=col*wash*dapple;
 c*=mix(vec3(.415,.49,.72),vec3(1.14,1.088,1.01),lum);
 float up=max(N.y,0.);
 c+=up*lum*vec3(.027,.011,.0015);
 c*=mix(vec3(1.),vec3(1.16,.78,.85),evening);
 c+=vec3(.04,.009,.031)*evening;
 float f=1.-exp(-(.007+max(0.,-ray.y)*.00053)*max(0.,dist-5.));
 vec3 mist=mix(vec3(.378,.71,.96),vec3(.91,.351,.52),evening);
 mist=mix(mist,vec3(1.,.87,.59),min(1.,exp(-3.7*s)+.7*smoothstep(7.,34.,-ray.y)));
 // Let deep rock and snow merge into a common, drifting cloud sea below.
 float valley=smoothstep(17.,45.,-ray.y+(n.z-.5)*6.);
 vec3 cloud=mix(vec3(.94,.955,.99),vec3(1.,.74,.58),evening);
 c=mix(mix(c,mist,f*.92),cloud,valley*.93);
 c+=vec3(1.,.628,.247)*exp(-5.3*s)*smoothstep(2.,44.,dist)*.24;
 c=mix(c,c*vec3(.38,.69,1.08)+vec3(.015,.038,.085),night*.87);
 gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
 }`})
 g.traverse(o=>{if(o.isMesh)o.material=material})
 return target
}
function glowMap(falloff){
 let c=document.createElement('canvas');c.width=c.height=96
 let cx=c.getContext('2d'),grad=cx.createRadialGradient(48,48,0,48,48,48)
 for(let [at,alpha] of falloff)grad.addColorStop(at,'rgba(255,255,255,'+alpha+')')
 cx.fillStyle=grad;cx.fillRect(0,0,96,96)
 return new T.CanvasTexture(c)
}
const halos=glowMap([[0,1],[.17,.6],[.42,.22],[.74,.047],[1,0]]),soft=glowMap([[0,1],[.55,.72],[.94,.015],[1,0]])
function shine(g,x,y,z,c,s,opacity){
 let m=new T.Sprite(new T.SpriteMaterial({map:halos,color:c,opacity,transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
 m.position.set(x,y,z);m.scale.set(s,s,1);g.add(m);return m
}
function peak(g,x,y,z,r,h,far=false,snow=.24){
 let n=far?11:14,top=[],shift=R(-.21,.21),rays=Array.from({length:n},()=>R(.52,1.23))
 tris(g,t=>{
 for(let k=0;k<=6;k++){let ring=[]
 for(let i=0;i<n;i++){let a=i*tau/n,u=k===0?0:k===1?snow*.45:k===2?snow*R(.68,1.48):[0,0,0,.42,.65,.84,1][k],rad=(.053+pow(u,.79)*.944)*r*rays[i]*R(.8,1.16)
 ring.push([x+cos(a)*rad+shift*u*r,y-h*u+(k?R(-.04,.04)*h:R(-.32,.32)),z+sin(a)*rad])}
 if(k)for(let i=0;i<n;i++){let j=(i+1)%n
 const f=()=>k<=2?pick([0xfff6e3,0xe9f5ff,0xfafcff]):far?pick([0x60789e,0x466b97,0x7691b5,0x8096b2]):pick([0x394967,0x534f67,0x495172,0x354560,0x69647e])
 t(top[i],top[j],ring[i],f());t(top[j],ring[j],ring[i],f())}
 else for(let i=1;i<n-1;i++)t(ring[0],ring[i+1],ring[i],0xfff6dd)
 top=ring}
 })
}
for(let j=0;j<2;j++)for(let i=0;i<28;i++){
 let a=(i+j*.4)*tau/28,d=R(91,132)+j*22
 peak(nature,d*sin(a),R(2,32)+j*4,-d*cos(a),R(23,44),R(55,80),true,R(.15,.33))
}
for(let i=0;i<70;i++){
 let x=R(-115,115),z=R(-120,98),y=R(-29,-16)
 for(let j=0;j<7;j++)rock(nature,0xfffcf2,x+R(-14,14),y+R(-3,3),z+R(-4,4),R(7,16),R(4,10),R(6,10),0,false)
}
bake(nature)
function cloud(x,y,z,s){
 let g=group(air,x,y,z)
 for(let j=0;j<13;j++){let a=R(-1,1),h=R(1.2,4.8)*(1-abs(a)*.64)
 rock(g,0xfff9ea,a*9,h*.34,R(-1,1),h*1.34,h*.89,h,0,true)}
 rock(g,0xf3f4ff,1,-.6,0,15,.74,3,0,true);g.scale.setScalar(s)
}
for(let i=0;i<24;i++){let a=i*tau/24;cloud(sin(a)*70,R(1,12),-cos(a)*70,R(.4,.97))}
bake(air)
const gold=0xffb031,red=0xe84327,black=0x192337,blue=0x244569,teal=0x158a96,ice=0x69ffff,rope=0x613733
function tree(p,x,y,z,h,c=0x126459){
 let g=group(p,x,y,z);g.scale.setScalar(h);g.rotation.y=R(0,6);g.rotation.z=R(-.11,.11)
 let saved=seed
 cyl(g,0x583737,0,.29,0,.024,.039,.62,6)
 let amber=C(c).r>.38&&C(c).g<.4
 if(amber){
 for(let j=0;j<8;j++){
 let a=j*2.4,r=j<6?R(.097,.207):.02,u=r*cos(a),v=r*sin(a),b=.46+j*.051
 rod(g,0x743b35,V(0,b-.27,0),V(u,b,v),.021,.013,5)
 rock(g,pick([0xf98b22,0xffb921,0xef5319,0xff7311,0xe6491c]),u,b,v,.202,.19,.2)
 }
 }else{
 let snowy=y>33
 tris(g,t=>{for(let i=0;i<5;i++){
 let w=.288-i*.048,b=.21+i*.14,ring=[],tips=[]
 for(let k=0;k<14;k++){
 let a=k*tau/14+i*.78,r=w*(k%2?.66:1)*R(.86,1.1)
 ring.push([cos(a)*r,b+(k%2?.055:0)+R(-.043,.023),sin(a)*r])
 tips.push([cos(a)*r*.63,b+.13+(k%2?.03:0),sin(a)*r*.63])
 }
 for(let j=0;j<14;j++){
 let k=(j+1)%14,tint=C(c).multiplyScalar((.58+i*.143)*R(.73,1.22))
 t(ring[k],ring[j],tips[j],tint);t(tips[k],ring[k],tips[j],tint)
 t(tips[k],tips[j],[0,b+.332-i*.023,0],snowy?0xe9fcff:tint.multiplyScalar(1.31))
 t(ring[j],ring[k],[0,b-.02,0],C(c).multiplyScalar(.48))
 }
 }})
 }
 seed=saved
}
function gate(g,x,y,z,s){
 let q=group(g,x,y,z);q.scale.setScalar(s)
 for(let i of [-1,1]){
 box(q,red,i*1.7,1.98,0,.38,4,.4).rotation.z=i*.047
 box(q,black,i*1.78,.35,0,.47,.8,.49)
 box(q,gold,i*1.76,.76,0,.47,.095,.49)
 box(q,black,i*1.6,3.87,0,.55,.21,.56)
 rod(q,rope,V(i*1.72,2.65,0),V(0,2.3,0),.04)
 for(let k=1;k<=3;k++)box(q,0xfff4ca,i*k*.4,2.14+k*.085,0,.125,.36,.05).rotation.z=-.28
 for(let k=0;k<3;k++)box(q,k===0?black:red,i*2.5,4.4-k*.16,0,1.18,.16,.68-k*.1).rotation.z=i*.2
 cyl(q,0xff6d22,2.18*i,2.5,0,.21,.22,.5,8,false)
 for(let b of [-1,1])cyl(q,black,2.18*i,2.5+b*.27,0,.19,.19,.065)}
 box(q,red,0,3,0,4.85,.2,.31);box(q,red,0,4,0,4,.44,.48);box(q,black,0,4.29,0,4.08,.21,.71)
 box(q,gold,0,3.5,.28,.69,1,.16);box(q,black,0,3.5,.38,.55,.89,.1)
 box(q,0xffe56b,0,3.5,.45,.25,.25,.05,0,false).rotation.z=.785
}
function flag(p,x,y,z,s=1){
 let g=group(p,x,y,z);g.scale.setScalar(s)
 cyl(g,black,0,1.55,0,.041,.062,3.25);rock(g,gold,0,3.25,0,.085)
 tris(g,t=>{for(let i=0;i<6;i++){
 let f=(n,b)=>[-n*.34,3.1-.04*n-b*(.87-.115*n)+.087*sin(n),.15*sin(n*1.6)]
 t(f(i,0),f(i+1,0),f(i,1),red);t(f(i,1),f(i+1,0),f(i+1,1),i===1?gold:red)}})
}
function meadow(g,x,y,z,w,d,count,snow=false){
 tris(g,t=>{for(let i=0;i<count;i++){
 let a=R(-1,1)*w+x,b=R(-1,1)*d+z,c=pick(snow?[0xb5d5ff,0x77accd]:[0xcc9d37,0xffc446,0xffab20,0xf9d454,0xf57626,0xc67922])
 for(let j=0;j<5;j++){let u=a+R(-.14,.14),v=b+R(-.14,.14),h=R(.12,.35)
 t([u-.034,y,v],[u+.034,y,v],[u+R(-.17,.06),y+h,v+R(-.1,.1)],c)}
 if(i%6===0)rock(g,pick([0xfffacc,0xff512a,0xfff19e]),a,y+.25,b,.073,.055,.066,0,false)
 }})
}
function spire(p,x,y,z,r,col=0xd79633){
 let n=10,a=Array.from({length:n},()=>R(.9,1.15))
 tris(p,t=>{let last;for(let j=0;j<4;j++){
 let ring=a.map((w,i)=>{let angle=i/n*tau,d=r*w*[.84,1,.94,1.34][j];return [x+d*cos(angle),y-[0,R(.35,1),R(3,8),60][j],z+d*sin(angle)]})
 for(let i=0;i<n;i++){let k=(i+1)%n
 if(!j)t([x,y,z],ring[k],ring[i],col)
 else{let c=j===1?0xaf672f:pick([0x39455d,0x534f65,0x484761,0x675668]);t(last[i],last[k],ring[i],c);t(ring[i],last[k],ring[k],C(c).multiplyScalar(R(.68,1.12)))}}
 last=ring}})
}
function bridge(p,a,b,sag){
 let f=(t,x=0,h=0)=>a.clone().lerp(b,t).add(V(0,h-4*sag*t*(1-t),x))
 for(let i=0;i<26;i++){let t=i/26,o=f(t)
 let m=box(p,0x7f4932,...o.toArray(),.46,.11,1.7);m.rotation.z=Math.atan2(b.y-a.y-4*sag*(1-2*t),b.x-a.x)
 for(let k of [-.7,.7]){
 rod(p,rope,f(t,k,1),f(t+1/26,k,1),.043)
 if(i%3===0)rod(p,black,f(t,k,-.35),f(t,k,1.2),.064)
 }}}
let vista=group(title)
peak(vista,9,8.55,-39,16,47,false,.03)
for(let i=0;i<32;i++){let a=i*2.4,r=R(3.6,11.5);spire(vista,9+r*cos(a),8-r*R(.84,2.05),-39+r*sin(a),R(1.7,4.8),pick([0x567553,0xc8762d,0x757947]))}
spire(vista,9,8.43,-39,4.6);gate(vista,9,8.42,-38,1.16)
for(let k of [-1,1]){tree(vista,9+k*3.46,8.4,-39,R(2,3));flag(vista,9+k*3.12,8.4,-37,.79)}
for(let i=0;i<16;i++){
 let x=R(2,18),y=R(-7,3.8),z=R(-34,-28)
 spire(vista,x,y,z,2.35)
 for(let k=0;k<4;k++)tree(vista,x+R(-1.45,1.45),y,z+R(-.9,.9),R(1,3.7),pick([0x114f52,0x286459,0xf48421]))
}
for(let [x,y,z,r] of [[-7,-5,-20,4.6],[-16,1,-24,6],[6,-3,-20,3],[18,3.5,-22,5],[14,-.5,-20,4],[-19,-6,-18,6]]){
 spire(vista,x,y,z,r);for(let i=0;i<11;i++)tree(vista,x+R(-.62,.62)*r,y,z+R(-.42,.42)*r,R(2,5),pick([0x10495a,0x1a5756,0xe77421]))}
bridge(vista,V(-6,-4.8,-20),V(6,-2.82,-20),1.6)
flag(vista,4.26,-3,-19.4,1.25)
spire(vista,4,-2.54,-4.46,3.78,0xe29930)
meadow(vista,3.93,-2.54,-6,2.25,1.44,380)
for(let i=0;i<45;i++){let x=R(1.35,6.7),r=R(.06,.48);if(abs(x-3.07)<1)r*=.27
 rock(vista,pick([0x374056,0x563d3b,0x846049]),x,-2.55,R(-7,-4.55),r,r*.64,r*.9)}
for(let i=0;i<8;i++)tree(vista,R(6.65,9),-4,R(-11,-8),R(3,8),pick([0x123547,0x164957,0x0c3d47]))
bake(vista);const vistaDepth=landscape(vista,V(0,1,-18),52,55,1280)
function caster(p){
 let g=group(p),steel=0x395372,metal=0xd7d7b7
 box(g,black,0,0,0,.265,.3,.94,.04)
 for(let i of [-1,1]){
 box(g,teal,.135*i,.015,-.05,.042,.19,.66,.02)
 box(g,gold,.149*i,.014,-.095,.038,.235,.11,.012)
 box(g,metal,.139*i,.04,.22,.052,.185,.24,.016)
 box(g,ice,.164*i,.075,-.17,.012,.027,.42,0,false)
 for(let k=0;k<3;k++)box(g,black,.17*i,.04,.17+.05*k,.015,.12,.021).rotation.x=.22
 }
 for(let [z,r,h,c] of [[-.53,.144,.32,steel],[-.61,.15,.075,gold],[-.69,.124,.11,ice],[-.86,.16,.245,black],[-.91,.166,.056,gold],[-.99,.12,.04,ice]]){
 cyl(g,c,0,.025,z,r,r,h,8,c!==ice).rotation.x=PI/2}
 box(g,steel,0,.154,-.05,.18,.06,.84,.02)
 box(g,black,0,.174,.12,.185,.12,.32,.02)
 box(g,gold,0,.198,.1,.14,.088,.31,.013)
 box(g,ice,0,.245,.1,.066,.007,.23,0,false)
 box(g,gold,0,.206,-.47,.055,.11,.069)
 for(let [z,r,c] of [[.468,.143,gold],[.493,.116,black],[.508,.076,ice],[.516,.045,teal]])
 cyl(g,c,0,0,z,r,r,.023,8,c!==ice).rotation.x=PI/2
 box(g,metal,0,-.21,-.14,.21,.22,.28,.03).rotation.x=.24
 box(g,black,0,-.24,.26,.15,.34,.14,.02).rotation.x=-.22
 for(let k of [-1,1]){
 for(let j=0;j<3;j++){
 box(g,j===2?0x8eebff:0x1d3247,k*.163,.031,-.276-j*.048,.007,.082,.018,.003,j!==2).rotation.x=.45
 }
 for(let z of [-.41,.24]){
 cyl(g,0x222f42,.159*k,-.02,z,.026,.026,.012,7).rotation.z=PI/2
 cyl(g,0xf3ac47,.168*k,-.02,z,.014,.014,.013,7).rotation.z=PI/2
 }
 box(g,0x315d6e,.102*k,.156,-.085,.046,.04,.675,.01)
 for(let j=0;j<6;j++)box(g,j===5?0xffc547:0x295369,.104*k,.181,-.138-j*.046,.04,.011,.019,.003)
 }
 box(g,0xffd868,0,.142,.389,.208,.06,.031,.011)
 box(g,0x213542,0,.159,.398,.075,.028,.024,.007)
 box(g,ice,0,.168,.407,.038,.008,.009,0,false)
 return bake(g)
}
shine(title,8.92,10.26,-37.73,0xffb63b,9.5,.65)
const hero=group(title,3.06,-2.54,-6.94),coat=0xff9021
hero.rotation.y=.48
for(let k of [-1,1]){
 let v=V(.295*k,.29,.12*k)
 rod(hero,black,V(.17*k,1,0),v,.175,.136)
 box(hero,0x28384c,v.x,.21,v.z-.04,.31,.34,.46,.085)
 box(hero,0x121c2f,v.x,.076,v.z-.04,.33,.135,.49,.045)
 cyl(hero,0x995337,v.x,.328,v.z,.166,.16,.103)
 box(hero,gold,v.x,.34,v.z+.157,.12,.066,.03)
 let a=V(.39*k,1.51,0),b=V(.56*k,1.2,.03*k),d=V(.61*k,.918,.03)
 rod(hero,coat,a,b,.202,.176);rock(hero,coat,...a.toArray(),.204);rock(hero,coat,...b.toArray(),.176)
 rod(hero,coat,b,d,.185,.13);rod(hero,0xffd04a,b,b.clone().lerp(d,.4),.19,.166)
 rock(hero,black,d.x,d.y,d.z,.147,.184,.155)
}
cyl(hero,coat,0,1.22,0,.367,.472,.82,10).scale.z=.75
cyl(hero,0x533833,0,.91,0,.47,.482,.128,10).scale.z=.75
rock(hero,coat,0,1.521,0,.494,.255,.336)
rock(hero,0x18324a,0,2,-.12,.418,.433,.403,1)
rock(hero,0xffac1f,0,2,.047,.48,.502,.43,1)
cyl(hero,0x74402c,0,2.072,.028,.481,.486,.1,14).scale.z=.918
for(let i of [-1,1]){
 cyl(hero,black,i*.466,2.034,-.03,.15,.15,.085).rotation.z=PI/2
 cyl(hero,gold,i*.51,2.034,-.03,.105,.105,.04).rotation.z=PI/2
}
rock(hero,red,0,1.675,.022,.573,.19,.461,1)
rock(hero,0xf5361d,-.246,1.68,.337,.189,.135,.135)
box(hero,0x132e42,0,1.255,.338,.775,.805,.44,.115)
box(hero,0x267884,0,1.254,.423,.73,.766,.396,.09)
box(hero,0x1a4857,0,1.112,.613,.588,.366,.137,.038)
box(hero,0x35949a,0,1.199,.676,.59,.173,.07,.025)
box(hero,gold,0,1.182,.718,.14,.097,.025)
for(let i of [-1,1]){
 box(hero,0x753829,i*.282,1.302,.609,.072,.59,.035)
 box(hero,0xffc449,i*.282,1.418,.636,.097,.088,.025)
 cyl(hero,0x512b21,.38*i,1.124,.383,.098,.098,.334)
 cyl(hero,gold,.38*i,1.284,.383,.095,.095,.064)
}
for(let [x,r,l,c] of [[0,.152,.95,0x479598],[-.272,.16,.095,0x683825],[.272,.16,.095,0x683825],[-.48,.112,.02,0x144653],[.48,.112,.02,0x144653]])cyl(hero,c,x,1.553,.568,r,r,l,10).rotation.z=PI*.5
let hand=caster(hero);hand.position.set(.63,.915,.15);hand.rotation.x=-.98;hand.scale.setScalar(.86)
rock(hero,0x534032,.33,.015,.16,.88,.021,.46)
bake(hero)
let scarf=group(hero,-.26,1.72,.409),tail=scarf,tails=[]
for(let i=0;i<13;i++){let g=group(tail,i?-.163:0,0,0);box(g,i===10?0xff9f28:0xfb321c,-.08,0,0,.176,.202-i*.006,.03);tails.push(g);tail=g}
// One instanced draw for all airborne leaves.
const dust=new T.InstancedMesh(cache('box',()=>new T.BoxGeometry()),new T.MeshBasicMaterial(),85)
dust.frustumCulled=false;dust.instanceMatrix.setUsage(T.DynamicDrawUsage);scene.add(dust)
const bits=[],birds=[]
for(let i=0;i<dust.count;i++){
 const s=R(.007,.029),b=new T.Object3D()
 dust.setColorAt(i,C(pick([0xff822b,0xffd43a,0xfff9c0])))
 b.position.set(R(-11,11),R(-6,6),R(-14,-3));b.scale.set(s*2,s,.008);bits.push(b)
}
for(let i=0;i<11;i++){let b=group(title,R(-5,6),R(3,10),R(-38,-24));for(let j of [-1,1]){let w=group(b);tris(w,t=>t([0,0,0],[.44*j,.085,-.06],[.14*j,-.024,.1],0x1a293e),false)}
 birds.push(b)}
let mode='menu',time=0,quality=1,playFPS=0,stillFrames=0,screenW,screenH
function resize(){
 screenW=innerWidth;screenH=innerHeight
 const menu=mode==='menu'
 camera.aspect=screenW/screenH;camera.fov=menu?52:74;camera.updateProjectionMatrix()
 const preset=menu?presets.balanced:presets[renderMode]
 const ratio=pixelRatio(screenW,screenH,devicePixelRatio,preset,menu?1:quality)
 const canvas=renderer.domElement
 if(canvas.width!==floor(screenW*ratio)||canvas.height!==floor(screenH*ratio)||renderer.getPixelRatio()!==ratio)
  renderer.setDrawingBufferSize(screenW,screenH,ratio)
 atmosphere.quick.value=!menu&&renderMode==='fast'
 meter.reset();stillFrames=0
}
addEventListener('resize',()=>{meter.cadence=0;resize()});resize()
document.addEventListener('visibilitychange',()=>{meter.reset();stillFrames=0;loop.last=0})
function displayFPS(){
 const el=$('fpsMeter')
 el.hidden=!showFPS||!playFPS
 if(!el.hidden)el.textContent=playFPS+' FPS'
}
function frameRate(now){
 if(document.hidden)return
 const paused=mode==='paused'
 const fps=meter.sample(now,paused)
 if(!fps)return
 if(paused){
  $('browserRate').textContent='停止中のブラウザ更新　約 '+fps+' 回/秒'
  $('refreshTip').hidden=fps>=138
  return
 }
 if(mode==='play'){playFPS=fps;displayFPS()}
 const next=meter.adjust(fps,presets[renderMode],quality)
 if(next!==quality){quality=next;resize()}
}
function idle(dt){
 let a=camera.aspect
 camera.position.set(0,0,0);camera.rotation.set(0,a>1?lim((1.778-a)*.245,-.165,.235):.32,0)
 tails.forEach((g,i)=>{g.rotation.z=i===0?-.256:sin(i*.73-time*4)*.12;g.rotation.y=.052*cos(time*4-i*.52)+.014})
 birds.forEach((b,i)=>{b.position.x-=dt*(1+i*.054);if(b.position.x< -20)b.position.x=18;b.children.forEach((w,j)=>w.rotation.z=(j?1:-1)*sin(time*3.8+i)*.42)})
}
// Visibility only changes rendering. No collision or game state depends on it.
const cameraCone=new T.Frustum(),clipMatrix=new T.Matrix4()
function showSection(g,distance,detailScale){
 if(!g.detail)return
 const {geo,ends}=g.detail
 if(!geo.boundingBox)geo.computeBoundingBox()
 g.visible=distance<106&&cameraCone.intersectsBox(geo.boundingBox)
 if(g.visible){
  const lod=distance<26*detailScale?2:distance<48*detailScale?1:0
  geo.setDrawRange(0,ends[lod])
 }
}
function updateScenery(){
 const eye=camera.position
 const scale=renderMode==='fast'?1:renderMode==='balanced'?1.55:4
 cameraCone.setFromProjectionMatrix(clipMatrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
 for(let i=0;i<sections.length;i++){
  const center=platforms[i],dz=abs(eye.z-center.z)
  if(dz>110||center.y<eye.y-45){
   sections[i].visible=flanks[i][0].visible=flanks[i][1].visible=false
   continue
  }
  const dy=eye.y-center.y
  // Include every platform reachable by grapple, including lateral approaches.
  showSection(sections[i],hypot(max(0,dz-5),dy,max(0,abs(eye.x)-22)),scale)
  for(let j=0;j<2;j++)showSection(flanks[i][j],hypot(max(0,dz-24),dy,max(0,abs(eye.x-(j?45:-45))-18)),scale)
 }
 for(let i=0;i<landscapes.length;i++){
  const dz=abs(arenas[i].z-eye.z)
  const g=landscapes[i]
  g.visible=dz<205
  if(g.visible&&g.detail)g.detail.geo.setDrawRange(0,g.detail.ends[dz<98&&scale>1?2:0])
 }
 for(const p of shelves){
  const d=eye.distanceToSquared(p.land)
  p.iceGroup.visible=d<110**2
  p.cracks.visible=d<42**2
 }
 for(const fx of sceneryFX)fx.mesh.visible=eye.distanceToSquared(fx.position)<fx.radius2
}
function skyTick(dt){
 if(level.visible){
  if(mode==='film')camera.updateMatrixWorld()
  updateEyes();updateScenery()
 }
 const y=camera.position.y
 const height=mode==='menu'?0:y
 const fade=(lo,hi)=>T.MathUtils.smoothstep(height,lo,hi)
 const h=fade(36,99)-fade(99,147)+.59*fade(156,208)-.59*fade(208,288)+fade(300,368)-.64*fade(424,464)+.45*fade(465,500)
 atmosphere.night.value=fade(321,385)-fade(406,458)
 atmosphere.tide.value=time;atmosphere.evening.value=h
 atmosphere.lightDir.value.set(mode==='menu'?.014:-.49,mode==='menu'?.235:.703-.26*h,-1).normalize()
 scene.fog.color.set(0xb8deff).lerp(C(0xffbcbc),h)

 sky.position.copy(camera.position);nature.position.copy(camera.position);air.position.copy(camera.position);air.rotation.y=sin(time*.03)*.05;dust.position.copy(camera.position)
 dust.visible=h<.34
 if(dust.visible){
  for(let i=0;i<bits.length;i++){
   const b=bits[i]
   b.rotation.x+=dt*2;b.rotation.z+=dt;b.position.x-=dt*1.2;b.position.y+=dt*(sin(time+b.position.x)*.47-.23)
   if(b.position.x< -11)b.position.x=11
   if(b.position.y< -6)b.position.y=6
   b.updateMatrix();dust.setMatrixAt(i,b.matrix)
  }
  dust.instanceMatrix.needsUpdate=true
 }
}
const paths={
 map:'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16M15 5v16',hook:'M4 12a8 8 0 1 0 8-8m0 0v6l-3-2m3-4 2 2M4 9v3l3-1',
 start:'M4 21V4m1 1c5-5 9 4 15-1v10c-6 5-10-4-15 1',
 keys:'M2 5h20v14H2zM6 9h.2M10 9h.2M14 9h.2M18 9h.2M6 12h.2M10 12h.2M14 12h.2M18 12h.2M8 15h8',
 next:'M6 5l7 7-7 7m8-14 7 7-7 7',vol:'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8M19 5q7 7 0 14',mute:'M3 9h4l5-5v16l-5-5H3zM16 9l6 6m0-6-6 6',
 full:'M3 9V3h6m6 0h6v6m0 6v6h-6M9 21H3v-6',hill:'M1 20 9 5l4 8 4-6 6 13H1ZM6 11l3 2 3-2M11 16l2-3',pause:'M8 5v14m8-14v14',heart:'M12 21 3 12C-2 3 9 1 12 7c3-6 14-4 9 5Z',
 bolt:'M14 2 4 14h7l-1 8 10-13h-7Z',wind:'M2 8h12a3 3 0 1 0-3-3M2 12h17a3 3 0 1 1-3 3M5 16h5a3 3 0 1 1-3 3',aim:'M12 2v5m0 10v5M2 12h5m10 0h5M12 4a8 8 0 1 0 .01 0',diamond:'M12 2 22 12 12 22 2 12ZM9 13l3-4 3 4'}
const icon=k=>'<svg viewBox="0 0 24 24"><path d="'+paths[k]+'"/></svg>',html=(id,s)=>{let n=$(id);if(n.last!==s)n.innerHTML=n.last=s}
$('start').innerHTML=icon('start')+'登山開始'+icon('next');$('guide').innerHTML=icon('keys')+'操作方法'+icon('next')
$('sound').innerHTML=icon('vol');$('full').innerHTML=icon('full');$('helpkey').innerHTML=icon('pause')
let best=0;try{best=+localStorage.skybreak||0}catch{}
function record(){html('record',icon('hill')+'最高到達点 <b>'+best+' <small>m</small></b>')}record()
function loop(now){
 requestAnimationFrame(loop)
 const real=max(0,now-(loop.last||now))/1000,dt=min(.075,real)
 loop.last=now
 if(mode==='paused'){
  // After the last scene is presented, measure only browser callbacks.
  if(stillFrames++>2)frameRate(now)
  if(stillFrames>1)return
 }else if(mode==='play'||mode==='film')frameRate(now)
 time+=dt
 if(mode==='menu')idle(dt);else if(mode==='film')cinema(min(real,.15));else tick(dt)
 skyTick(dt)
 renderer.autoClear=true;renderer.render(scene,camera)
 if(mode!=='menu'&&(mode!=='film'||filmFPS)){
  renderer.autoClear=false;renderer.clearDepth();renderer.render(view,eye)
 }
}
requestAnimationFrame(loop)
const zones=['紅葉の麓','風渡りの岩峰','薄氷の絶壁','天嵐の砦','翡翠の高原','琥珀の峡谷','雲海の神殿','蒼氷の回廊','紫晶の尖塔','星見の砦','夜明けの稜線','天空の頂']
const lastCamp=zones.length-1
const campNo=i=>String(i+1).padStart(2,'0')
const platforms=[],arenas=[],walls=[],range=group(level),props=group(level),sceneryFX=[]
let world=group(range)
let front=9,alt=0
function plat(x,w,d,up,stage,arena=false){
 let p={x,y:alt+=up,z:front-d/2,w,d,up,front,back:front-d,stage,index:platforms.length,arena}
 platforms.push(p);front-=d
 p.bounds=new T.Box3(V(x-w/2,-120,front),V(x+w/2,alt,p.front))
 if(arena)arenas.push(p)
 return p
}
// All ledges use world coordinates. The centre route is only an index for culling and encounters.
const trailNames=['森の小径','中央尾根','天空の岩塔','滝の回廊','雷晶の環']
const trailColors=[0x32dd97,0xffaf29,0xb495ff,0x39dafa,0xff7293]
const shelves=[],terrain=[],crossings=[],ledges=[],bundles=[],pickups=[]
// Each rift inserts open air across all three central routes after a given step.
const rise=5.5,stages=[5,6,7],rifts=[{2:14},{3:18},{2:15,5:18}]
front=11
function faceBounds(p){
 p.z=p.front-p.d/2;p.back=p.front-p.d
 p.bounds=new T.Box3(V(p.x-p.w/2,-120,p.back),V(p.x+p.w/2,p.y,p.front))
 return p
}
function addArena(i){
 let a=plat(0,42,22,0,i,true)
 terrain.push(a);return a
}
function connectBridge(p,q){
 let l=p.bounds.max.x,r=q.bounds.min.x,z=(max(p.back,q.back)+min(p.front,q.front))*.5
 const depth=[2.48,2,1.68][q.stage-1]??(q.stage%2?1.8:2.1)
 let b=faceBounds({x:(l+r)/2,w:r-l,d:depth,front:z+depth/2,y:q.y,index:q.index,bridge:true,lane:0,stage:q.stage})
 b.bounds.min.y=b.y-.18;crossings.push(b);terrain.push(b)
}
// Waypoints relative to the lower clearing, in metres. The third entry is
// altitude in steps. The outer bends also lead back toward the lower clearing.
const circuits=[
 [
  [[31,-6,.4],[45,-13,.9],[58,-4,1.95],[54,11,1.06],[36,11,2],[39,34,2.65],[56,36,3.4],[51,51,4.1],[34,48,4.5]],
  [[31,6,.8],[47,3,1],[59,-10,1.6],[60,9,1.9],[44,12,2],[43,34,2.8],[31,39,3],[46,50,3.7],[59,42,4],[55,58,4.3],[36,54,4.7]]
 ],[
  [[31,7,.6],[47,1,1],[58,-12,1.4],[59,6,2],[48,19,2.6],[32,19,3],[34,46,3.5],[50,46,4.1],[59,61,4.6],[44,69,5.2],[30,60,5.5]],
  [[30,-9,.6],[49,-12,1.1],[59,3,2.55],[52,19,1.6],[35,18,3],[37,46,3.6],[54,47,4.2],[58,64,5],[41,59,5.5],[30,72,5.8]]
 ],[
  [[31,-7,.5],[49,-11,1.1],[58,4,1.6],[43,12,2],[44,35,2.7],[59,39,4.2],[48,50,3.25],[32,49,5],[33,77,5.6],[50,77,6],[59,93,6.2],[42,96,6.5],[30,84,6.7]],
  [[32,6,.7],[45,-9,1],[59,-2,1.4],[55,11,2],[54,35,2.7],[38,36,3],[30,50,4.3],[46,50,5],[48,77,5.5],[59,90,6],[43,95,6.4],[30,84,6.8]]
 ]
]
// Central ridgeline elevations above each clearing. Keep the bridge landings
// level with the adjoining trails, with a saddle between the two steeper faces.
const profiles=[[5.5,11,16.5,22,27.5],[5.5,11,21,16,27.5,33],[5.5,11,16.5,27,21.5,33,38.5]]
// Above the original summit each pitch keeps its own relief, valley widths
// and alternating traverse. The lower routes meet at the marked crossings.
const upper=[
 // centre elevations (m above camp), two rift widths, horizontal offsets, fragile steps
 [[7,14,22,32,28,43,51],[13,14],[-1,2,3,-2,-3,1,2],[2]],
 [[6,14,26,21,33,43,50],[16,17],[1,-2,-3,2,3,0,-2],[3]],
 [[8,14,22,36,30,43,50],[18,15],[-1,-3,1,3,0,-3,2],[2,4]],
 [[5,14,27,22,35,43,50],[14,18],[2,3,-2,-3,2,3,0],[3,4]],
 [[7,14,24,33,27,43,50],[17,12],[-2,1,3,-1,-3,1,0],[2,4]],
 [[8,14,26,20,34,43,50],[16,17],[2,-2,1,-3,-1,3,1],[2,3]],
 [[6,14,21,35,29,43,50],[18,15],[-2,3,0,-3,3,0,-2],[3,4]],
 [[7,14,27,22,33,43,50],[16,18],[0,3,-3,2,-2,3,0],[2,4]]
]
for(const [heights,[lo,hi]] of upper){
 stages.push(heights.length);profiles.push(heights);rifts.push({2:lo,5:hi})
}
addArena(0)
for(let phase=0;phase<lastCamp;phase++){
 const n=stages[phase],base=alt,beg=front,first=platforms.length,breaks=rifts[phase]
 const spec=upper[phase-3],tier=min(phase,2),heights=profiles[phase],gain=heights.at(-1)
 const routes=[[],[],[],[],[]];bundles.push(routes)
 for(let j=0;j<n;j++){
  front-=breaks[j]||0
  const x=spec?spec[2][j]:[0,2.9,-1.9,.88,3.15,-1.6,1.6][(j+phase)%7]
  const width=[9.45,8.2,9.2,8.28,9.8,9.3,9][j]
  const up=profiles[phase][j]-(profiles[phase][j-1]||0)
  const p=plat(x,width-(j%2===0?tier*1.27:tier*.52)-(spec&&j%3===phase%3?.94:0),8,up,phase+1)
  p.lane=0;routes[1].push(p)
 }
 for(let j=0;j<n+1;j++){
  const step=max(0,j-1)
  const h=spec?[4.5,9,14,21,28,35,43,gain][j]:j<3?(j+1)*11/3:j*rise
  const y=base+h
  const x=[-13.6,-17.52,-13.15,-15.72,-17.72,-12.8,-15.5,-16][j]
  const w=[9.6,8.75,9,8,8.54,8.24,9.5,8.8][j],d=j<3?16/3:8
  const p=faceBounds({x,y,w,d,front:j<3?beg-j*d:routes[1][step].front,up:y-(routes[0].at(-1)?.y??base),lane:-1,index:first+step,stage:phase+1})
  if(j===1||j===n-1)p.gift='hp'
  routes[0].push(p)
 }
 for(let j=0;j<n;j++){
  const gap=j===0||breaks[j]?0:2.65+tier*.6
  const x=[14.05,18.9,13.6,17.82,14.25,18.15,14.3][j]
  const y=base+(spec?(phase%2?[6,13,23,18,32,41,gain]:[7,15,21,32,28,40,gain])[j]:rise*(j+1))
  let p=faceBounds({x,y,w:7.9+(j%2)*.68-tier*1.22,d:8-gap,front:routes[1][j].front-gap,up:y-(routes[2].at(-1)?.y??base),lane:1,index:first+j,stage:phase+1})
  if(j===1)p.gift='power'
  routes[2].push(p)
 }
 for(let side=0;side<2;side++){
  const lane=side?1:-1
  // Keep the approach and exit of each gap lined up as the valley widens.
  const points=spec?circuits[2][side].map(([u,s,h],j)=>{
   if(side&&j===6)u=31.7
   if(j===circuits[2][side].length-1)u=31.7
   const dz=(s>=31?breaks[2]-15:0)+(s>=73?breaks[5]-18:0)
   const bend=sin(phase*1.7+j*.72+side)
   return [u+1.55*bend,s+dz,h]
  }):circuits[phase][side]
  for(let [j,[u,s,h]] of points.entries()){
   const across=j>0&&s-points[j-1][1]>21
   const w=(u>55?8:9.6)-(j%2&&j<points.length-1?tier*1.15:0),d=across?8:8.5
   const elevation=spec?(!side&&j===7?35:h*gain/7+sin(phase+j*1.32)*1.32):h*rise
   const p=faceBounds({x:u*lane,y:round((base+elevation)*10)/10,w,d,front:beg-s+d/2,up:4.25,lane,
     index:first+lim(round(h)-1,0,n-1),stage:phase+1,outer:true,across})
   if(j===2||j===points.length-3)p.gift=side?'power':'hp'
   routes[3+side].push(p)
  }
 }
 // No breakaway ledges under a bridge, a pickup, or the last step before a camp.
 const weak=spec?[[3],spec[3],[2,4],phase%2?[4,8]:[5,8],phase%2?[4,8]:[4,7]]:phase===1?[ [4],[3],[3],[6],[5] ]:phase===2?[ [3],[2,4],[2,4],[4,8],[4,8] ]:null
 for(let [route,line] of routes.entries())for(let [j,p] of line.entries()){
  p.order=j;p.route=route;p.next=line[j+1]
  const prev=line[j-1]
  p.anchor=p.outer?p.x:p.x+(prev?lim((prev.x-p.x)*.46,-1.4,1.4):0)
  // Put a downhill ring beyond the lip so it can be seen before stepping off.
  p.hook=p.outer?V(p.x,p.y+2.75,p.across?p.front+.18:p.z):p.up<0?V(p.anchor,p.y+2.2,p.front-2.1):V(p.anchor,p.y+1.22,p.front+.16)
  // Tall pillars can hide a centre-mounted ring from the preceding traverse.
  if(p.outer&&prev&&!p.across&&p.y-prev.y>7.6){
   const dx=prev.x-p.x,dz=prev.z-p.z,t=1/max(abs(dx)/(p.w/2),abs(dz)/(p.d/2))
   p.hook.set(p.x+dx*t,p.y+1.82,p.z+dz*t)
   p.edgeHook=true
  }
  p.land=p.outer?V(p.x,p.y,p.z):V(p.anchor,p.y,p.front-1.36)
  p.enter=V(p.x,p.y,p.z-(p.outer?1.4:.45))
  if(prev){
   prev.needsHook=!!p.outer||prev.back-p.front>8||p.y-prev.y>=8||p.y<prev.y||abs(p.anchor-prev.x)>prev.w*.5-.4
   if(prev.needsHook){p.relay=true;prev.relay=true}
  }
  if(p.outer)p.relay=true
  if(weak?.[route].includes(j)){
   p.life=phase===1?4.6:3.6
   p.bounds.min.y=p.y-1.55
   shelves.push(p)
  }
  ledges.push(p);terrain.push(p)
 }
 let top=addArena(phase+1)
 for(let line of routes.slice(0,3))line.at(-1).next=top
 for(let side=0;side<2;side++){
  const last=routes[3+side].at(-1)
  last.next=routes[2*side].at(-1);last.needsHook=true
 }
 for(let j of [1,n-2])connectBridge(routes[0][j+1],routes[1][j])
 connectBridge(routes[1][n-1],routes[2][n-1])
 if(!phase)connectBridge(routes[3][4],routes[0][2])
 if(phase===1)connectBridge(routes[2][2],routes[4][4])
 if(phase>=2)connectBridge(routes[3][7],routes[0][5])
}
// Mountain paths use the same sloping planes for walking, line of sight and
// grappling. Each span is a sheared box in (progress, height, cross-track).
const ridges=[]
function ridgeTrail(to,axis,width,points){
 const ridge={stage:to.stage,points,width}
 ridges.push(ridge)
 const side=axis==='x'?'z':'x'
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i]
  const matrix=new T.Matrix4().makeBasis(b.clone().sub(a),V(0,1,0),axis==='x'?V(0,0,1):V(1,0,0)).setPosition(a)
  const local=new T.Box3(V(0,-24,-width/2),V(1,0,width/2))
  const bounds=local.clone().applyMatrix4(matrix)
  terrain.push({ridge,axis,side,a,b,local,matrix,inverse:matrix.clone().invert(),bounds,
   index:to.index,stage:to.stage,bridge:true,x:(a.x+b.x)/2,y:(a.y+b.y)/2,z:(a.z+b.z)/2,
   front:bounds.max.z,back:bounds.min.z,w:bounds.max.x-bounds.min.x,d:bounds.max.z-bounds.min.z})
 }
}
// The winding approach from the clearing is continuous, with no jump needed.
function approach(i){
 const start=arenas[i],end=bundles[i][0][2],x=i===2?-7.08:-6.76
 const v=(u,h,s)=>V(u,start.y+h,start.back-s)
 ridgeTrail(end,'z',i===2?2.9:3.45,[
  v(x,0,0),v(x+.08,1.88,2.5),v(x-.09,5.5,5.6),
  v(-8.65,7.25,7.5),v(-10.28,9.63,9.46),V(-10.8,end.y,end.front)])
}
// A saddle drops between neighbouring ridgelines and climbs out on the far side.
function saddle(left,right,depth,bend,width=3.9,offset=0){
 const l=left.bounds.max.x,r=right.bounds.min.x
 const a=V(l,left.y,left.z+offset),b=V(r,right.y,right.z+offset)
 const points=[a]
 for(const [t,d,w] of [[.23,.52,.46],[.43,.98,1],[.61,1,.76],[.82,.47,.07]]){
  const v=a.clone().lerp(b,t)
  v.y-=depth*d;v.z+=bend*w;points.push(v)
 }
 points.push(b)
 ridgeTrail(right,'x',width,points)
}
approach(0)
approach(2)
for(const [i,[forest,centre,east,west,outer]] of bundles.entries()){
 if(i===0){
  saddle(west[5],forest[3],3.75,-2.2,4.8)
  saddle(east[2],outer[6],2.15,1.6,3.65)
  saddle(centre[0],east[0],1.3,-.42,3.1,-2.4)
 }else if(i===1){
  saddle(west[5],forest[3],2.35,1.2)
  saddle(east[5],outer[8],4.55,2.15,4.4)
  saddle(centre[1],east[1],3.7,1.5,3.5)
 }else{
  saddle(west[3],forest[2],i===2?6.35:3+i%5,i%2?-2.1:3.8,4)
  if(i>2&&i%2)saddle(east[3],outer[5],2.05,-1.22,3.35)
  else saddle(east[3],outer[6],i===2?1.25:.85,1.1,2.9)
  if(i>2&&i%2)saddle(east[6],outer[11],1.65,-1,3.25)
  else saddle(west[12],forest[7],1.48,-.77,2.62)
 }
}
const pathRay=new T.Ray()
function terrainHit(ray,p,out){
 if(!p.ridge)return ray.intersectBox(p.bounds,out)
 if(!ray.intersectsBox(p.bounds))return null
 const hit=pathRay.copy(ray).applyMatrix4(p.inverse).intersectBox(p.local,out)
 return hit&&hit.applyMatrix4(p.matrix)
}
function pathElevation(p,v,pad=0){
 const t=(v[p.axis]-p.a[p.axis])/(p.b[p.axis]-p.a[p.axis])
 if(t<0||t>1)return -Infinity
 const lateral=p.a[p.side]+t*(p.b[p.side]-p.a[p.side])
 return abs(v[p.side]-lateral)<=p.ridge.width/2+pad?p.a.y+t*(p.b.y-p.a.y):-Infinity
}

function floorAt(p,v,pad=0){
 if(abs(v.x-p.x)>p.w/2+pad||abs(v.z-p.z)>p.d/2+pad)return -Infinity
 return p.ridge?pathElevation(p,v,pad):p.y
}
function mountainTrail(p){
 const snow=p.y>=44,autumn=p.y<20,w=p.ridge.width/2
 const grass=snow?0xd5edff:autumn?0xc4b139:0x80ab45
 const gravel=snow?0x98b6cf:autumn?0xe9ad62:0xcf995d
 const slate=snow?[0x56759a,0x4f658d,0x6281a3]:[0x6a545d,0x906a51,0x865d51]
 const at=(t,h,z)=>V(t,h,z).applyMatrix4(p.matrix)
 const n=Math.ceil(p.a.distanceTo(p.b)/.76)
 tris(world,tri=>{
  let prev
  for(let j=0;j<=n;j++){
   let t=j/n,side=.48+R(-.08,.08)
   const band=[-1,-.82,-side,0,side,.82,1].map((s,i)=>at(t,i===0||i===6?-.08:0,w*s).toArray())
   if(prev)for(let k=0;k<6;k++){
    const c=C(k===2||k===3?gravel:grass).multiplyScalar(R(.87,1.08))
    tri(prev[k],band[k+1],band[k],c)
    tri(prev[k],prev[k+1],band[k+1],c.multiplyScalar(R(.9,1.08)))
   }
   for(const [i,s] of [[0,-1],[6,1]]){
    if(prev){
     let a=prev[i],b=band[i]
     for(const depth of [.38,2,6,13,24]){
      let u=at((j-1)/n,-depth,(w+depth*.15)*s).toArray()
      let v=at(t,-depth,(w+depth*.15)*s).toArray(),c=C(pick(slate))
      tri(a,b,u,c);tri(u,b,v,c.multiplyScalar(R(.76,1.1)))
      a=u;b=v
     }
    }
    const b=at(t,-.43,w*s)
    rock(world,C(pick(slate)).lerp(C(grass),.26),...b.toArray(),.49,.49,.52)
   }
   prev=band
  }
  for(let i=0;i<n*10;i++){
   const t=R(.07,.92),z=R(-.82,.82)*w
   const color=C(abs(z)<w*.5?gravel:grass).multiplyScalar(R(.63,1.34))
   const size=R(.018,.13)
   tri(at(t,.015,z-size).toArray(),at(t,.015,z+size).toArray(),at(t+.23/n,.015,z).toArray(),color)
  }
 })
 // Red and white waymarks continue over the saddle, even against snow.
 const a=at(0,0,-w+.19)
 cyl(world,0x492d2b,a.x,a.y+.56,a.z,.046,.069,1.19)
 for(let i=0;i<3;i++)cyl(world,i===1?0xfff4d1:0xee4536,a.x,a.y+.91+i*.125,a.z,.058,.058,.127)
 rod(world,0x997250,at(0,.72,-w+.19),at(1,.72,-w+.19),.021)
 if(p.b===p.ridge.points.at(-1)){
  const b=at(1,0,-w+.19)
  cyl(world,0xb94738,b.x,b.y+.52,b.z,.046,.069,1.1)
 }
 if(p.a===p.ridge.points[2]){
  const c=at(.37,-1.23,w+.92)
  rock(world,pick(slate),c.x,c.y-.85,c.z,1.56,1.89,1.47)
  tree(world,...c.toArray(),R(3.1,5),snow?0x32627a:autumn?0xd55c20:0x235d45)
 }
}
function span(p){
 const l=p.x-p.w*.5,n=Math.ceil(p.w/.43),w=p.w/n
 for(let j=0;j<n;j++){
  let x=l+w*(j+.5)
  box(world,j%3?0xa05c39:0xbe7643,x,p.y-.064,p.z,w-.013,.13,p.d-.03)
  for(let k of [-1,1])if(j%4===0)cyl(world,0x5e403a,x,p.y+.13,p.z+(p.d/2-.14)*k,.061,.08,.83,6)
 }
 for(let k of [-1,1]){
  rod(world,0x493033,V(l,p.y-.14,p.z+(p.d/2-.17)*k),V(l+p.w,p.y-.14,p.z+(p.d/2-.17)*k),.068)
  for(let i=0;i<=1;i++)cyl(world,0x613632,l+i*p.w,p.y+.87,p.z+(p.d/2-.14)*k,.088,.102,1.88,6)
 }
 bunting(world,V(l,p.y+1.76,p.z-p.d/2+.12),V(l+p.w,p.y+1.76,p.z-p.d/2+.12),.52)
}
// The hook is a camera-facing compass rose so it can be read from either side.
const hookFaces=[]
function hookFace(relay){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=192
 const c=canvas.getContext('2d'),color=relay?'#ffbf39':'#48fffa'
 c.translate(96,96)
 function ring(r,w,col,start=0,end=tau){
  c.beginPath();c.arc(0,0,r,start,end);c.strokeStyle=col;c.lineWidth=w;c.stroke()
 }
 c.shadowColor=color;c.shadowBlur=17;ring(57,16,color)
 c.shadowBlur=0;ring(57,19,'#122c47');ring(57,10,color);ring(55,3,'#ffffdf')
 for(let i=0;i<4;i++){
   c.rotate(PI/2);ring(75,6,color,.17,.71)
   c.fillStyle='#20243e';c.beginPath();c.moveTo(49,0);c.lineTo(69,-10);c.lineTo(87,0);c.lineTo(69,10);c.fill()
   c.fillStyle='#ffffe1';c.beginPath();c.moveTo(56,0);c.lineTo(69,-5);c.lineTo(80,0);c.lineTo(69,5);c.fill()
 }
 c.beginPath()
 if(relay){c.moveTo(8,-39);c.lineTo(-24,6);c.lineTo(-4,6);c.lineTo(-11,39);c.lineTo(24,-8);c.lineTo(6,-8)}
 else{c.moveTo(0,-28);c.lineTo(20,0);c.lineTo(0,28);c.lineTo(-20,0)}
 c.closePath();c.lineWidth=8;c.strokeStyle='#0b2642';c.stroke();c.fillStyle=color;c.fill()
 const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace
 return new T.SpriteMaterial({map:texture,transparent:true,depthWrite:false,fog:false})
}
function updateEyes(){
 const area=sector()
 for(const p of ledges){
  const d=camera.position.distanceToSquared(p.hook)
  p.eye.visible=!p.gone&&mode!=='film'&&p.stage<=stage+1&&p.stage>=area&&d<43**2&&d>1.1&&p!==flight?.p&&(!ground||standing!==p)
  if(p.eye.visible){
   let size=(p.relay?1.95:1.54)*(1+.045*sin(time*4+p.index))*(d>23**2?.82:1)
   p.eye.scale.setScalar(size)
  }
 }
}
function pointOfInterest(p){
 let {x,y,z,w,d,anchor,lane}=p,c=trailColors[p.route]
 const tint=p.relay?0xffb227:0x59f6fb
 p.eye=new T.Sprite(hookFaces[p.relay?1:0]??=hookFace(p.relay))
 // The uphill lip has a second catch so a player can retrace a long jump.
 if(p.needsHook&&(p.back-p.next.front>10||!p.outer&&p.next.y<p.y)){
  p.frontHook=p.hook
  p.returnHook=V(p.anchor,p.y+1.34,p.back-.12)
  if(p.next.y>=p.y)for(let k of [-1,1])rod(world,0xd88b32,V(p.anchor+k*.36,p.y,p.back+.22),V(p.anchor+k*.2,p.y+.84,p.back-.12),.08)
 }
 p.eye.position.copy(p.hook);level.add(p.eye)
 if(p.outer&&!p.across&&!p.edgeHook){
  // A broken luminous mosaic marks the safe landing zone on the cloud pillars.
  for(let j=0;j<12;j++){
   const a=j*PI/6
   box(world,j%3?0x353f59:tint,x+1.73*sin(a),y+.012,z+1.73*cos(a),.78,.028,j%3?.11:.27,0,false).rotation.y=a
  }
 }else{
  let g=group(world,...p.hook.toArray())
  for(let side of [-1,1]){
   rod(g,0xd88b32,V(side*.36,y-p.hook.y,-.31),V(side*.18,-.46,0),.076)
   rock(g,tint,.46*side,0,.025,.079,.09,.079)
  }
 }
 if(p.needsHook){
  // Flat chevrons on the departure edge point along the next flight, including bends.
  const v=p.next.hook.clone().sub(V(x,y,z));v.y=0;v.normalize()
  const s=min(w*.5/max(.01,abs(v.x)),d*.5/max(.01,abs(v.z)))
  let g=group(world,x+v.x*(s-.73),y+.034,z+v.z*(s-.73))
  g.rotation.y=Math.atan2(-v.x,-v.z)
  for(let j=0;j<2;j++)for(let k of [-1,1]){
   box(g,0x24364c,.31*k,0,.52*j,.92,.035,.32,0,false).rotation.y=-k*.57
   box(g,0xffdc55,.31*k,.019,.52*j,.81,.035,.17,0,false).rotation.y=-k*.57
  }
 }
 if(p.life)return
 let flank=lane<0?-1:1,u=x+flank*(w/2-.73)
 let pennant=group(world,u,y,z);cyl(pennant,0x422735,0,1.69,0,.056,.072,3.46)
 cyl(pennant,gold,0,3.43,0,.034,.116,.31)
 rod(pennant,black,V(-.7,3.18,0),V(.7,3.18,0),.055)
 box(pennant,c,0,2.16,.068,1.05,1.98,.053,0,false)
 box(pennant,0x172c3b,0,2.18,.1,.866,1.8,.022)
 for(let i=0;i<lane+2;i++)for(let k of [-1,1])box(pennant,c,.147*k,2.14-.33*(i-lane*.5-.5),.13,.368,.114,.032,0,false).rotation.z=-k*.535
 if(lane===-1){
  if(!p.outer||p.order%3===2)tree(world,x-w*.5-.18,y-.34,z-1.22,R(3.9,6.5),y>=44?0x275075:pick([0x196057,0xdf5821,0x178361]))
  if(p.order%2===0)lantern(world,x-w*.5+.77,y,z+1.24,.73)
 }
 if(lane===1){
  for(let i=0;i<5;i++){
   let a=R(-1.3,1.3),h=R(.76,2.26),u=x+w*.5-.45
   cyl(world,i%2?0x8581d4:0x5c619e,u,y+h*.45,z-1.61+a,.2,.44,h,5).rotation.z=a*.28
   cyl(world,i%2?0xb4acff:0xa484f8,u-h*.13*a,y+h,z-1.61+a,0,.24,.36,5,false)
  }
 }
 if(!p.gift)return
 let m=group(level,x,y+1.3,p.enter.z),health=p.gift==='hp'
 cyl(world,0x34435b,x,y+.066,p.enter.z,.76,.89,.132,8)
 cyl(world,c,x,y+.145,p.enter.z,.68,.68,.054,8,false)
 cyl(world,0x1a2f4b,x,y+.186,p.enter.z,.58,.58,.058,8)
 mesh(m,cache('lootSeal',()=>new T.TorusGeometry(.5,.049,6,20)),c,0,0,0,1,1,1,false)
 if(health)for(let i=0;i<2;i++)box(m,0x7affb8,0,0,0,.64,.201,.182,0,false).rotation.z=i*PI*.5
 else for(let j of [-1,1])cyl(m,0xe8a6ff,0,.196*j,0,0,.21,.4,6,false).rotation.x=j===1?0:PI
 shine(m,0,0,0,c,2.64,.61);pickups.push({p,m})
}
// These platforms are independent meshes so the ice can break away from the cliff.
// The bright stripe and diamond use the same warning color as the map and timer.
function iceShelf(p){
 const {x,y,z,w,d}=p,seedBefore=seed
 p.iceGroup=group(level);p.cracks=group(p.iceGroup)
 const body=group(p.iceGroup)
 p.body=body
 box(body,0x629fcd,x,y-.72,z,w-.04,1.36,d-.04)
 box(body,0xc8f5ff,x,y-.108,z,w,.216,d)
 const tint=[0x589bd1,0x91dff2,0x66bbdd,0x4885bc,0xa2eafd]
 for(let side=0;side<4;side++){
  const wide=side%2===0,width=wide?w:d
  const g=group(body,x,y,z);g.rotation.y=side*PI/2
  const edge=(wide?d:w)*.5
  const n=Math.ceil(width/.7)
  for(let i=0;i<n;i++){
   const u=(i+.5-n/2)*width/n,h=R(.89,2.38)
   cyl(g,pick(tint),u,-h*.5-.1,edge-.24,.54,.23,h,5)
   cyl(g,0xc3f8ff,u,-.18,edge-.22,.58,.42,.29,5)
   if(i%2===0)cyl(g,0x73c9ed,u,-h-.35,edge-.28,.21,0,1.28,5)
  }
  const len=width*.64
  box(g,0x112c53,0,-.48,edge+.31,len,.44,.1)
  for(let i=-2;i<=2;i++)
   box(g,0xff803b,i*len/5.3,-.48,edge+.373,len*.091,.405,.048,0,false).rotation.z=-.53
  const sign=group(g,0,-.61,edge+.45)
  box(sign,0xff842c,0,0,0,.94,.94,.09,0,false).rotation.z=PI/4
  box(sign,0x192e50,0,0,.052,.77,.77,.046,0,false).rotation.z=PI/4
  box(sign,0xffeda1,0,.116,.098,.132,.414,.045,0,false)
  box(sign,0xffeda1,0,-.234,.098,.138,.138,.046,0,false)
 }
 // Thin radial seams stay visible in the snow. They brighten in three waves.
 const seams=p.seams=[]
 for(let tier=0;tier<3;tier++){
  const cracks=group(p.cracks);seams.push(cracks)
  for(let k=0;k<6;k++){
   const a=(k+tier*.31)*tau/6
   let start=V(x,y+.023,z)
   for(let j=1;j<=4;j++){
    let angle=a+R(-.25,.25)
    const end=V(x+sin(angle)*w*.118*j,y+.023,z+cos(angle)*d*.118*j)
    const r=tier===0?.027:.044
    rod(cracks,tier?0xff943e:0x317da7,start,end,r,r*.68,4,false)
    start=end
   }
  }
  bake(cracks);cracks.visible=tier===0
 }
 seed=seedBefore
}
// Only intact shelves belong to the physical world. Removing a shelf also
// disables wall holds, projectile occlusion and target selection on that ice.
function restoreShelf(p){
 if(p.gone){terrain.push(p);trackIce(p,false)}
 p.gone=false;p.timer=0;p.body.visible=true;p.body.position.set(0,0,0)
 p.seams.forEach((g,i)=>g.visible=i===0)
}
function iceTick(dt){
 for(const p of shelves){
  if(p.gone){
   p.timer-=dt
   const fall=3-p.timer
   p.body.position.y=-22*fall**2
   p.body.visible=fall<.85
   if(p.timer<=0){
    const v=P.pos
    if(v.y<p.y+.1&&v.y>p.y-5&&abs(v.x-p.x)<p.w*.5+.5&&abs(v.z-p.z)<p.d*.5+.5)continue
    if(!flight)restoreShelf(p)
   }
  }else if(p.timer>0){
   const before=p.timer
   p.timer-=dt
   for(let i=1;i<=2;i++){
    const limit=p.life*(1-i/3)
    if(before>limit&&p.timer<=limit){
     p.seams[i].visible=true
     if(P.pos.distanceToSquared(p.land)<169){
      rustle(4800,420,.24,.25)
      tone(i===1?690:1060,480,.12,'triangle',.085)
     }
    }
   }
   const urgency=1-max(0,p.timer)/p.life
   p.body.position.x=sin(clock*47)*.046*urgency**3
   if(p.timer>0)continue
   const idx=terrain.indexOf(p)
   if(idx>=0){terrain.splice(idx,1);trackIce(p,true)}
   p.gone=true;p.timer=3;p.eye.visible=false
   p.seams.forEach(g=>g.visible=false)
   if(waypoint===p)waypoint=null
   if(climb===p)climb=null
   if(gripHold?.p===p)gripHold=null
   if(flight?.p===p){flight=null;P.hook=0}
   if(standing===p){ground=false;standing=null;P.hook=0}
   if(P.pos.distanceToSquared(p.land)<625){
    burst(p.land,0x82EFFF,23,2);rustle(2900,79,.58,.47)
   }
  }
 }
}
// Fractured rock below the ledges runs down into the cloud layer. Keep the
// playable edge flush with the collider and widen only deep in the valley.
function cliffBase(p,stone){
 const saved=seed,{x,y,z,w,d}=p
 const outline=[]
 for(const [dx,dz,length] of [[1,0,w],[0,1,d],[-1,0,w],[0,-1,d]]){
  const n=Math.ceil(length/2.2)
  for(let i=0;i<n;i++){
   const u=-1+2*(i+(i?R(-.27,.27):0))/n
   outline.push([dx*u+dz,dz*u-dx,R(.63,1.4)])
  }
 }
 const low=C(p.y>=44?0x52658b:0x524964)
 tris(world,triangle=>{
  let above
  for(const [depth,extra] of [[.29,.006],[1,.07],[3,.13],[7,.18],[14,.82],[22,3.32],[35,11],[54,24],[84,34]]){
   const row=outline.map(([u,v,fan])=>{
    const r=extra*fan*R(.71,1.19)
    return [x+u*(w/2+r),y-depth*(depth<1?1:R(.86,1.14)),z+v*(d/2+r)]
   })
   if(above)for(let i=0;i<row.length;i++){
    const n=(i+1)%row.length
    const color=C(pick(stone)).lerp(low,lim((depth-2)*.028,0,.86)).multiplyScalar(R(.75,1.1))
    triangle(above[i],above[n],row[i],color)
    triangle(above[n],row[n],row[i],color.multiplyScalar(R(.74,1.21)))
   }
   above=row
  }
 })
 seed=saved
}
function garden(p){
 const {x,y,z,w,d,arena,front,back}=p,left=x-w/2,right=x+w/2
 const iceField=y>=44,autumn=y<20
 const stone=iceField?[0x5982a6,0x687eaa,0x466482,0x86a5c6,0x6a88a2]:[0x745453,0x996650,0x714f54,0x855f5b,0x936955,0x605065]
 const top=iceField?0xd4eef9:p.outer?(p.lane<0?0x78be88:0x9994d7):autumn?0xd2b543:0x8db94e
 const grass=iceField?[0xa8cade,0xdeefff,0x97b4c7]:autumn?[0xeb9c22,0xe7b626,0xf8b027,0xe57319,0xffd739,0xc8811d]:[0xa7d52e,0x87bb32,0x4bb248,0xe2db4b]
 const dirt=iceField?0xb4d3e5:autumn?0xd9994a:0xc79c57
 cliffBase(p,stone)
 // Faceted, slanting stone strata. The last few cm remain inside the collision hull.
 function stoneFace(cx,cy,cz,W,H,D,c,bevel=.19){
 let b=min(bevel,H*.24),l=cx-W/2,r=cx+W/2
 let a=[l,l+R(.21,.39)*W,l+R(.61,.79)*W,r]
 tris(world,t=>{
 let ring=[]
 for(let j=0;j<4;j++){
 let v=cy+[H*.5,H*.5-b,b-H*.5,-H*.5][j],off=R(-.04,.04)
 let next=a.map((u,k)=>[u+off+(k===0?1:k===3?-1:0)*(j===0||j===3?W*R(.025,.11):.006),v+R(-.32,.32)*b,cz+D*(j===0||j===3?.12:k===0||k===3?.58:R(.65,1))])
 if(j){
 for(let k=0;k<3;k++){
 let q=C(c).multiplyScalar(R(.79,1.18))
 t(ring[k],next[k],next[k+1],q);t(ring[k],next[k+1],ring[k+1],q.multiplyScalar(R(.81,1.12)))
 }
 for(let k of [0,3]){
 let u=ring[k],v=next[k],a=[u[0],u[1],cz-.21],b=[v[0],v[1],cz-.21]
 t(u,a,b,c);t(u,b,v,c)
 }}
 ring=next
 }
 })
 }
 if(!arena){
 let lay=y-.21
 while(lay>y-p.up-1.6){
 let h=R(.73,1.83),u=left
 while(u<right-.01){
 let L=min(right-u,R(.98,2.94))
 if(right-(u+L)<.78)L=right-u
 stoneFace(u+L/2,lay-h/2,front,L,h+.014,.179,pick(stone))
 if(rng()<.5)stoneFace(u+L/2,lay-h,front+.065,L*.84,.175,.112,pick(stone),.055)
 u+=L
 }
 lay-=h
 }
 }
 box(world,top,x,y-.153,z,w+.003,.306,d+.003)
 for(let i=0;i<w;i+=.49){
 let u=left+i+.24
 rock(world,C(top).multiplyScalar(R(.68,1.03)),u,y-.192,front,.408,R(.13,.23),R(.19,.34))
 if(rng()<.51){
 for(let j=0;j<4;j++){
 let h=R(.12,.48)-(j-1.5)**2*.049
 rock(world,iceField?0xc2e8ff:pick([0xdca422,0xa4a62b,0x87982e,0xc4a333]),u+j*.075-.17,y-.17-h*.39,front+.16,.1,h,.105)
 }}
 }
 for(let k of [-1,1])if(arena||p.outer||p.lane===k||p.lane===0)for(let j=0;j<d/1.48;j++){
 let u=x+k*(w*.5+.02),v=back+j*1.48+.55,h=R(9,21)
 cyl(world,pick(stone),u,y-h/2-.38,v,.86,1.34,h,6)
 rock(world,top,u,y-.37,v,.89,.42,1.03)}
 const main=u=>x+(arena?1.25:.41)*sin(.58*u)+.24*cos(u*1.512)
 // winding walk and slate paving
 if(arena){
 tris(world,t=>{
 let prior
 for(let j=0;j<=24;j++){
 let l=back+j*d/24,a=main(l),next=Array.from({length:5},(_,i)=>[a+(i-2)*R(1.18,1.58),y+.006,l])
 if(j)for(let i=0;i<4;i++){
 let c=C(dirt).lerp(C(top),i%3===0?.48:.13).multiplyScalar(R(.92,1.045))
 t(prior[i],next[i],prior[i+1],c);t(prior[i+1],next[i],next[i+1],c)
 }
 prior=next
 }
 })
 for(let i=1;i<18;i++){
 let v=back+i*d/18
 for(let k of [-1,1]){
 if(rng()<.2)continue
 let u=main(v)+k*R(.39,1.06)
 rock(world,pick(iceField?[0xa3bcd6,0xe1f3ff]:[0xd9b887,0xbd945f,0xb6946b,0xe2ad72]),u,y+.01,v,R(.34,1.04),R(.023,.059),R(.27,.52)).rotation.y=R(-.34,.34)
 }
 }
 }
 tris(world,t=>{
 for(let i=0;i<(arena?700:56);i++){
 let u=R(left+.05,right-.05),v=R(back+.05,front-.05),walk=arena&&abs(main(v)-u)<2.24
 let c=C(walk?dirt:top).multiplyScalar(R(.7,1.14)),r=R(.035,.37),h=y+(walk?.012:.008)
 t([u-r,h,v],[u,h,v+r*.42],[u+r,h,v],c)
 t([u-r,h,v],[u+r,h,v],[u,h,v-r*.4],c)
 if(i%6===0)rock(world,C(pick(stone)).lerp(C(top),.38),u,y+.018,v,r*.46,r*.17,r*.29)
 }
 })
 let saved=seed
 tris(world,t=>{
 for(let i=0;i<(arena?1890:73);i++){
 let u=R(left,right),v=R(back,front)
 if(arena&&abs(main(v)-u)<R(1.42,3.82))continue
 if(!arena&&i%2)v=front-R(.06,.45)
 let c=pick(grass),h=R(.055,.29)*(arena?lim(abs(u)*.22,.45,1.36):1)
 if(iceField)h*=.53
 for(let j=0;j<4;j++){
 let a=u+R(-.11,.11),b=v+R(-.1,.1),l=h*R(.45,1.14)
 let col=C(c).multiplyScalar(R(.83,1.24))
 t([a-.031,y,b],[a+.031,y,b+.022],[a+R(-.127,.046),y+l,b+R(-.08,.06)],col)
 }
 if(i%11===0&&!iceField){
 let col=pick([0xfff9e4,0xff7135,0xffda38,0xfff4ca])
 for(let j=0;j<3;j++){
 let a=u+R(-.18,.18),b=v+R(-.18,.18),H=h+.076+R(-.06,.06)
 t([a-.014,y,b],[a+.014,y,b],[a-.033,y+H,b],0x679433)
 for(let k=0;k<4;k++){let q=k*1.57,U=a-.033,L=y+H
 t([U,L,b],[U+.075*cos(q),L+.08*sin(q),b-.02],[U+.075*cos(q+1.36),L+.08*sin(q+1.36),b-.005],col)}
 }
 }
 }
 })
 seed=saved
 if(false){
 let u=x+p.lane*(w*.5+.42)
 tree(world,u,y-.38,z,R(3.2,6.6),pick(iceField?[0x285473,0x18838a]:[0x14483e,0x155956,0xfa591a,0xde411f]))
 }
 return {stone,top}
}
function lantern(p,x,y,z,s){
 let g=group(p,x,y,z);g.scale.setScalar(s)
 let dark=0x323445,gray=0x675865
 for(let [h,r,b,l,c] of [[.12,.41,.53,.24,dark],[.32,.22,.35,.22,gray],[.83,.18,.23,.8,gray],[1.27,.47,.24,.17,dark],[1.39,.42,.47,.11,gray],[1.68,.28,.32,.5,0xffc957],[2,.31,.6,.22,dark],[2.18,.11,.31,.18,gray],[2.37,.04,.125,.22,dark]]){
 cyl(g,c,0,h,0,r,b,l,6,c!==0xffc957)}
 for(let i=0;i<6;i++)cyl(g,dark,.293*cos(tau*i/6),1.68,.293*sin(tau*i/6),.035,.035,.55,4)
 const glow=shine(level,x,y+s*1.71,z+.22,0xffac28,2.3*s,.75)
 sceneryFX.push({mesh:glow,position:glow.position,radius2:54**2})
}

// Ground, exposed rock, tree line and waymark colours for each high pass.
const uplands=[
 [0x90ce86,0x397972,0x155758,0xa7ffc6],
 [0xedb361,0x965b49,0xb84124,0xffe179],
 [0xf6dcbd,0x89739a,0x2a666b,0xff6d4d],
 [0xb9eeff,0x387ca2,0x155684,0x54ecff],
 [0xc0b0ef,0x63518e,0x484376,0xe9a2ff],
 [0xacd4f4,0x394579,0x182b55,0x77ffdb],
 [0xf9d6cd,0x947296,0x793c69,0xffbc5e],
 [0xe9faff,0x547aab,0x325078,0xffe063]
]
function summitRock(p){
 const {x,y,z,w,d,front,stage,arena}=p
 const [top,base,leaf,stripe]=uplands[stage-4]
 const stone=[base,C(base).multiplyScalar(.72),C(base).multiplyScalar(1.2),C(base).lerp(C(top),.22)]
 cliffBase(p,stone)
 box(world,top,x,y-.18,z,w,.37,d)
 // Windswept striations and coloured scree. Keep the landing line unobstructed.
 tris(world,t=>{
  for(let i=0;i<(arena?190:26);i++){
   const u=R(-.45,.45)*w+x,v=R(-.44,.44)*d+z,r=R(.04,.32)
   const c=C(top).lerp(C(base),R(.06,.38)).multiplyScalar(R(.86,1.13))
   t([u-r,y+.012,v],[u,y+.012,v+r*.57],[u+r,y+.012,v-.12],c)
  }
 })
 if(arena){
  for(let j=0;j<11;j++)for(let k of [-1,1]){
   const s=sin(j*.61)*.45
   box(world,j%3?base:stripe,x+2.7*k+s,y+.017,z+10-j*2,.13,.028,1.29)
  }
 }else{
  for(let i=0;i<5;i++){
   const u=x+(i-2)*w*.196,h=R(1.25,4.9)
   cyl(world,pick(stone),u,y-h/2-.24,front-.35,w*.101,w*.118,h,5)
   rock(world,top,u,y-.18,front-.18,w*.126,.22,.43)
  }
  if(p.up>8)for(let k of [-1,1])
   box(world,stripe,x+k*(w/2-.53),y-p.up*.41,front+.18,.13,p.up*.58,.09,0,false)
  if(p.order%3===1||p.outer&&p.order%3===0){
   const u=x+(p.lane||-1)*(w/2+.29),v=z-d*.27
   if(stage<=6)tree(world,u,y-.49,v,3.62,leaf)
   else for(let k=0;k<3;k++){
    let h=1.05+k*.65
    cyl(world,k===1?stripe:leaf,u,y+h*.41,v+k*.46,.19,.45,h*.87,5)
    cyl(world,stripe,u,y+h*.95,v+k*.46,0,.19,h*.24,5)
   }
  }
 }
 return {top,stone}
}
const summit=alt,route=group(level)
const sections=platforms.map(()=>group(range))
const flanks=sections.map(()=>[group(range),group(range)])
for(let p of terrain){
 world=p.outer?flanks[p.index][p.lane===1?1:0]:sections[p.index]
 if(p.ridge){mountainTrail(p);continue}
 if(p.bridge){span(p);continue}
 if(p.life){
  iceShelf(p)
  world=p.body;pointOfInterest(p);bake(p.body)
  continue
 }
 let {x,y,z,w,d,up,stage,arena}=p,f=p.front,b=p.back,snow=y>=44
 let {top,stone}=stage>=4?summitRock(p):garden(p)
 if(!arena){
 if(p.outer){
  for(let k of [-1,1]){
   for(let j=0;j<4;j++){
    const u=x-w/2+(j+.5)*w/4,h=R(10,25)
    cyl(world,pick(stone),u,y-h/2-.42,z+k*(d/2-.19),.82,1.32,h,6)
   }
  }
  if(p.order===2||p.order===6)flag(world,x-2.7*p.lane,y,z+2.6,1.09)
  pointOfInterest(p);continue
 }
 if(up<0){pointOfInterest(p);continue}
 const anchor=p.anchor
 for(let k of [-1,1]){
 let u=anchor+k*.98
 rod(world,0x513630,V(u,y-up-.1,f+.195),V(u,y+.4,f+.195),.046)
 cyl(world,0x462c32,u,y+.18,f-.18,.071,.071,.57)
 rod(world,0xcc7730,V(u,y+.35,f+.2),V(u,y+.35,f-.175),.049)
 for(let j=1;j<up;j++)cyl(world,gold,u,y-j,f+.195,.085,.085,.17)
 }
 for(let j=0;j<up-.3;j+=.56){
 let u=anchor+((j*2)%2<1?-.48:.44),v=y-j-.39
 rock(world,pick([0xffd778,0xec9f36,0xffbc55]),u,v,f+.198,.24,.115,.123)
 }
 for(let j=0;j<2;j++)for(let k of [-1,1])box(world,0xffea8b,anchor+k*.24,y-up+1.88+j*.42,f+.21,.63,.151,.036,0,false).rotation.z=-k*.51
 pointOfInterest(p);meadow(world,x-w*.422,y,z,.35,1.41,10,snow)
 }else{
 for(let k of [-1,1]){
 for(let i=0;i<8;i++){
 let u=x+k*w*.492,v=stage===lastCamp?R(b+.5,f-.4):R(z+6,f-.4)
 if(stage!==lastCamp&&i>2)break
 let r=R(.56,1.23)
 rock(world,pick(stone),u,y+.22,v,r,r*.88,r)
 tree(world,u+k*.65,y-.48,v,R(2.5,7),pick(snow?[0x1a4a5a,0x317477,0x89b9bd]:[0x155355,0xd85a25,0xff9426,0x1a6660]))
 }
 meadow(world,x+k*(w*.5-1.38),y,z,.85,d*.46,170,snow)
 if(stage!==lastCamp){
  // Natural gaps through the borders of each clearing form two launch points.
  const pad=group(world,k*15.2,y+.032,z-1.9)
  pad.rotation.y=-k*PI/2
  for(let j=-1;j<2;j++)for(let a of [-1,1]){
   box(pad,0x213951,.54*a,0,j,1.47,.04,.51,0,false).rotation.y=-a*.55
   box(pad,trailColors[k<0?3:4],.54*a,.024,j,1.31,.04,.28,0,false).rotation.y=-a*.55
  }
  for(let j of [-1,1])lantern(world,k*19.7,y,z-1.9+j*4,.61)
 }
 let u=x+k*8.4
 flag(world,u,y,b+3.8,1.1);lantern(world,u-k*1.27,y,b+2.33,1.04);lantern(world,u+k*.97,y,z+5.5,.86)
 for(let i=0;i<2;i++){
 let v=z+(i?4:-3),h=i?1.25:1.76
 box(world,pick(stone),u,y+h/2,v,1.75,h,1.76,.22)
 for(let j=0;j<3;j++)rock(world,pick(stone),u,y+h*(.145+.32*j),v,1.32,h*.39,1.21).rotation.y=j*.65
 rock(world,top,u,y+h-.012,v,1.29,.19,1.22)
 meadow(world,u,y+h+.077,v,.73,.65,23,snow)
 walls.push(new T.Box3(V(u-1,y,v-1),V(u+1,y+h+.08,v+1)))
 }
 }
 for(let k of [-1,1]){
 for(let j=0;j<3;j++){
 if(j===1||stage!==lastCamp&&j===0)continue
 let u=17.5*k,v=z+(j-1)*5
 rock(world,pick(stone),u,y+.43,v,1.34,.85,1.11)
 meadow(world,u,y,v,1.7,1.3,51,snow)
 walls.push(new T.Box3(V(u-1,y,v-.92),V(u+1,y+1.22,v+.92)))
 }
}
if(stage===6||stage===9||stage===lastCamp){
 for(let k of [-1,1]){
  if(stage===6)gate(world,k*13,y,b+4.4,1.12)
  if(stage===9)for(let i=0;i<4;i++){
   const u=k*(11.5+i*2.6),h=4+i*1.4
   cyl(world,0x2b3d62,u,y+h*.5,b+2.2,.65,.95,h,6)
   cyl(world,0x74fbe2,u,y+h+.03,b+2.2,.72,.72,.21,6,false)
   cyl(world,0x7975c8,u,y+h+1.4,b+2.2,0,.73,2.6,6)
  }
  if(stage===lastCamp){
   flag(world,k*6.8,y,b+4.6,1.65)
   bunting(world,V(k*6.8,y+4.71,b+4.6),V(k*14.3,y+3.12,b+3.1),1.05)
   flag(world,k*14.3,y,b+3.1,1.1)
  }
 }
}
if(stage===lastCamp){gate(world,0,y,b+2.5,1.75);for(let j=0;j<5;j++)box(world,0xb2c4d6,0,y+.015-j*.001,b+j+2,5,.032,.92)}
 else{let next=platforms[p.index+1];for(let k of [-1,1]){
 let u=k*24.6;spire(world,u,y-4,b-2,1.76,top)
 tree(world,u,y-4,b-1.37,2.8,snow?0x3d626e:0x206558)}
 }
 }
}
const landscapes=arenas.map(()=>group(range))
for(let i=0;i<lastCamp*19;i++){
 const k=floor(i/19),a=arenas[k],b=arenas[k+1],u=rng()
 world=landscapes[k]
 let z=a.z+(b.z-a.z)*u,x=R(84,118)*pick([-1,1]),y=R(-16,28)+a.y+(b.y-a.y)*u
 peak(world,x,y,z,R(9,17),R(42,76),false,y>38?.17:.025)
 if(i%3===0){spire(world,x,y,z,3);tree(world,x,y,z,6)}
}
// Mountain springs and silk streamers in the updraft.
const waterMat=new T.ShaderMaterial({side:T.DoubleSide,forceSinglePass:true,transparent:true,depthWrite:false,uniforms:atmosphere,
 vertexShader:`varying vec2 v;varying vec3 pos;uniform float tide;
 void main(){v=uv;pos=position;pos.x+=.078*sin(tide*3.+position.y);gl_Position=projectionMatrix*modelViewMatrix*vec4(pos,1.);}`,
 fragmentShader:`varying vec2 v;varying vec3 pos;uniform float tide,evening;uniform sampler2D pattern;
 void main(){
 vec2 f=vec2(v.x*.62,v.y*.72+tide*.36);
 float foam=texture2D(pattern,f).y*.5+texture2D(pattern,vec2(f.x*3.,f.y*.53)).b*.5;
 vec3 col=mix(vec3(.105,.67,.9),vec3(.905,1.,1.),smoothstep(.24,.67,foam));
 col=mix(col,vec3(.86,.93,1.),smoothstep(.8,.998,v.y));
 col=mix(col,vec3(.61,.764,.91),smoothstep(11.,70.,distance(pos,cameraPosition)));
 col=mix(col,vec3(.755,.615,.93),evening*.69);
 float a=smoothstep(.0,.52,v.y)*smoothstep(.0,.29,foam-abs(v.x-.5)*.51);
 gl_FragColor=vec4(col,a*.88);
 }`})
function falls(parent,x,y,z,w){
 let geo=new T.PlaneGeometry(w,29,2,15),v=geo.attributes.position
 for(let i=0;i<v.count;i++){
 let t=1-geo.attributes.uv.getY(i)
 v.setXYZ(i,x+v.getX(i)*(1+t*.35),y-t*29+.055,z+sqrt(t)*3)
 }
 const sheet=mesh(parent,geo,waterMat,0,0,0)
 sceneryFX.push({mesh:sheet,position:V(x,y-14,z),radius2:114**2})
}
function bunting(g,a,b,slack){
 let f=t=>a.clone().lerp(b,t).add(V(0,-4*t*(1-t)*slack,0))
 for(let j=0;j<15;j++){
 let l=f(j/15),r=f((j+1)/15);rod(g,rope,l,r,.025)
 if(j%2===0)continue
 let d=l.clone().lerp(r,.5).add(V(-.17,-.79,.16))
 tris(g,t=>t(l.toArray(),r.toArray(),d.toArray(),[0xffbb28,0xc52924,0x109d91,0xffedaf][j>>1&3]),false)
 }
}
// Landmarks sit outside the traversable ring and frame the two side paths.
function rim(){
 let old=seed
 for(let i=0;i<lastCamp;i++){
  world=landscapes[i]
  const start=arenas[i],end=arenas[i+1]
  for(let k of [-1,1]){
   for(let j=0;j<4;j++){
    const u=(j+.36)/4,z=start.z+(end.z-start.z)*u,x=k*R(70.5,74)
    const y=start.y+(end.y-start.y)*u+R(4,13)
    spire(world,x,y,z,4.85,y>60?0xc4eafa:k<0?0x80b643:0x9867b6)
    if(k<0){
     for(let m=0;m<5;m++)tree(world,x+R(-2.6,2),y,z+R(-2.7,.2),R(4.1,8.6),pick([0x1d5463,0x266c4c,0xdb5630]))
     if(j%2===0)gate(world,x,y,z+1.4,1.16)
     falls(level,x+1.2,y,z+4.02,2.91);falls(level,x+2.83,y-.07,z+3.33,.84)
    }else{
     for(let m=0;m<7;m++){
      let h=m?R(4,11):15,u=x+R(-3,2.6),v=z+R(-2.4,2.4),tilt=R(-.34,.26)
      let g=group(world,u,y-.6,v);g.rotation.z=tilt
      cyl(g,m%2?0x7d528f:0x6365bf,0,h*.43,0,.83,1.23,h*.86,5)
      cyl(g,m%2?0xf07cc6:0x9fbbff,0,h*.94,0,0,.85,h*.2,5,false)
      cyl(g,0xffddba,0,h*.83,0,.91,.89,.12,5,false)
     }
     const glow=shine(level,x,y+9,z+1,0xc980ff,12,.5)
     sceneryFX.push({mesh:glow,position:glow.position,radius2:102**2})
    }
   }
  }
  // Low islands make the rifts legible without obscuring the hook across them.
  for(const p of bundles[i][1])if(p.back-p.next.front>8){
   const z=(p.back+p.next.front)*.5
   for(let k of [-1,1]){
    let x=k*25,y=p.y-12
    spire(world,x,y,z,3.4,0x4fa573)
    tree(world,x,y,z,5.3,0x175365)
    falls(level,x,y,z+2.71,1.72)
   }
  }
 }
 seed=old
}
rim()
const haze=[]
function flakes(){
 let n=610,at=new Float32Array(n*3),attrib=new T.BufferAttribute(at,3)
 for(let i=0;i<n;i++){at[3*i]=R(-15,15);at[3*i+1]=R(-10,10);at[3*i+2]=R(-15,15)}
 let geo=new T.BufferGeometry();geo.setAttribute('position',attrib)
 let snow=new T.Points(geo,new T.ShaderMaterial({uniforms:atmosphere,transparent:true,depthWrite:false,vertexShader:`
 uniform float tide,evening;varying float opacity;
 void main(){
 vec3 p=position;
 p.y=mod(p.y-tide*1.45,20.)-10.;
 p.x=mod(p.x-tide*.85,30.)-15.+.36*sin(p.y+p.z+tide*1.73);
 opacity=smoothstep(.17,.49,evening)*(.37+.56*fract(abs(position.x)*28.));
 vec4 eye=viewMatrix*vec4(cameraPosition+p,1.);
 gl_Position=projectionMatrix*eye;
 gl_PointSize=clamp(21./max(1.,-eye.z),1.26,7.);
 }`,fragmentShader:`varying float opacity;void main(){gl_FragColor=vec4(.87,.966,1.,opacity*(1.-smoothstep(.16,.49,distance(gl_PointCoord,vec2(.5)))));}`}))
 snow.frustumCulled=false;level.add(snow)
}

flakes()
for(let g of range.children)bake(g,true)
// Keep sunlight precision local to each band instead of stretching a single
// shadow map over more than a kilometre of terrain.
for(let lo=0;lo<lastCamp;lo+=3){
 const hi=min(lastCamp,lo+3),a=arenas[lo],b=arenas[hi],band=group(range)
 for(const p of platforms)if(p.index>=a.index&&(p.index<b.index||hi===lastCamp)){
  band.add(sections[p.index],...flanks[p.index])
 }
 for(let j=lo;j<hi;j++)band.add(landscapes[j])
 landscape(band,V(0,(a.y+b.y)/2,(a.z+b.z)/2),196,abs(b.z-a.z)+88,1280)
}
const view=new T.Scene(),eye=new T.PerspectiveCamera(60,1,.01,15)
view.add(hemi.clone(),sun.clone())
const tool=caster(view),arm=group(view),grip=group(view)
function sleeve(g){
 rod(g,coat,V(0,-.32,.6),V(0,0,0),.186,.131)
 rod(g,0x32435e,V(0,-.09,.21),V(0,-.033,.08),.168,.153)
 rod(g,gold,V(0,-.07,.13),V(0,-.05,.09),.169,.169)
 box(g,black,0,.016,0,.262,.22,.26,.06)
 for(let i=0;i<4;i++)box(g,0x36485b,-.094+.062*i,.073,-.118,.057,.157,.109,.021)
 bake(g)}
sleeve(arm);sleeve(grip)
for(let k of [-1,1]){
 box(grip,0x52627a,k*.118,.011,.08,.036,.115,.079,.009)
 box(grip,0xf5a42c,k*.1,.065,.125,.035,.018,.044,.005)
}
box(grip,0x38435b,0,.032,.125,.177,.133,.044,.024)
box(grip,0x14263f,0,.037,.152,.126,.095,.021,.017)
for(let k of [-1,1])box(grip,0xffbe44,k*.024,.037,.171,.067,.014,.012).rotation.z=-k*.67
rock(grip,black,.124,-.012,-.024,.08,.068,.088,1)
shine(tool,-.059,.25,.084,0x1ac7fa,.233,.39)
const spark=group(view);shine(spark,0,0,.07,0x6efffe,1,.8)
for(let i=0;i<8;i++)rock(spark,i%2===0?ice:0xfff4a0,R(-.12,.12),R(-.12,.12),R(-.3,.1),.045,.045,R(.2,.52),0,false)
level.visible=false
function energy(g,x,y,z,r){
 const node=group(g,x,y,z)
 const fire=materials.flame??=new T.ShaderMaterial({uniforms:atmosphere,vertexShader:`
 varying vec3 n,v;
 void main(){vec4 p=modelViewMatrix*vec4(position,1.);v=normalize(-p.xyz);n=normalize(normalMatrix*normal);gl_Position=projectionMatrix*p;}`,
 fragmentShader:`uniform float tide;varying vec3 n,v;
 void main(){
 float s=max(dot(normalize(v),normalize(n)),0.);
 vec3 col=mix(vec3(1.,.15,.017),vec3(1.,.87,.22),smoothstep(.31,.79,s));
 col+=smoothstep(.79,.94,s)*vec3(0.,.18,.71);
 col+=vec3(0.,.4,.22)*(1.-smoothstep(0.,.22,s));
 gl_FragColor=vec4(col,1.);}`})
 mesh(node,cache('hotCore',()=>new T.SphereGeometry(1,16,10)),fire,0,0,0)
 shine(node,0,0,.45,0xff5215,6,.86);shine(node,0,0,.63,0xffb321,3.36,.57)
 node.scale.setScalar(r);return node
}
function mask(type){
 const g=group(props),boss=type===2,bird=type===1
 const variant=boss?(mode==='film'?lastCamp:stage):type
 const models=mask.models??=[]
 if(!models[variant]){
 const [fur,pelt,tip]=boss?guardians[variant].coat:bird?[0x0fb6c0,0x09556c,0x6fffff]:[0xde4323,0x832133,0xff9733]
 const face=new T.Group(),coal=0x191c32,ink=0x130e22,wool=0xece3ca
 // Each model is meshed once. Soft sky bounce and warm edge light are
 // baked in local space so the eyes stay readable at any orientation.
 function part(tag,x,y,z,make){
  const small=cache('petTiny',()=>new T.IcosahedronGeometry(1,1)).attributes.position,big=cache('petBall',()=>new T.IcosahedronGeometry(1,2)).attributes.position
  const points=[],colors=[],n=V(),v=V(),edge=C(0xffd88d),bloom=C(0),shadow=C(0x523769),glint=C(0xffffd6)
  function oval(col,x,y,z,w,h,d,rot=0,flat=false){
    const geo=max(w,h,d)<.16?small:big,co=C(col),s=sin(rot),c=cos(rot)
    for(let i=0;i<geo.count;i++){
      v.fromBufferAttribute(geo,i)
      points.push(x+v.x*w*c-v.y*h*s,y+v.x*w*s+v.y*h*c,z+v.z*d)
      if(flat){colors.push(co.r,co.g,co.b);continue}
      n.set(v.x/w*c-v.y/h*s,v.x/w*s+v.y/h*c,v.z/d).normalize()
      const a=lim(-.54*n.x+.71*n.y+.45*n.z,-1,1)
      const spec=pow(max(0,-.28*n.x+.49*n.y+.825*n.z),28)
      bloom.copy(co).multiplyScalar(.72+.32*a).lerp(shadow,.14*max(0,.5-a))
      bloom.lerp(edge,.35*pow(1-abs(n.z),3)*max(0,n.y+.42)).lerp(glint,(.06+spec*.11)*max(a,0))
      colors.push(bloom.r,bloom.g,bloom.b)
    }
  }
  // A tapered ridge shared by tufts, flight feathers, claws and the hooked bill.
  function blade(k,col,shape,z,r=.042){
    let cx=0,cy=0
    for(let [x,y] of shape){cx+=k*x/shape.length;cy+=y/shape.length}
    for(let i=0;i<shape.length;i++){
      let [a,b]=shape[i],[c,d]=shape[(i+1)%shape.length]
      let f=r===0?1:.80+.35*lim(((b+d)*.5-cy)*5,-1,1)-.18*lim((k*(a+c)*.5-cx)*5,-1,1)
      let co=C(col).multiplyScalar(f)
      points.push(k*a,b,z,k*c,d,z,cx,cy,z+r)
      for(let j=0;j<3;j++)colors.push(co.r,co.g,co.b)
    }
  }
  make(oval,blade)
  const m=triangle(face,points,colors,false);m.position.set(x,y,z);m.name=tag;return m
 }
 part('coat',0,0,0,(O,B)=>{
   O(pelt,0,-.161,-.18,.77,.79,.68)
   O(fur,0,.067,.095,.781,.716,.712)
   O(coal,0,-.596,.184,.603,.352,.455)
   for(let k of [-1,1]){
     // Swift feathers swept to the sides, low ears for the wolves.
     if(!bird){
       B(k,pelt,[[.243,.581],[1.02,.916],[.833,.301],[.56,.216]],.044,.21)
       B(k,coal,[[.411,.54],[.923,.813],[.779,.361],[.614,.337]],.218)
       B(k,fur,[[.424,.574],[1.021,.917],[.736,.662]],.25)
     }else{
       for(let i=0;i<3;i++)B(k,i===0?tip:fur,[[0,.81-i*.14],[.994,.684-i*.241],[.52,.432-i*.141],[0,.465-i*.085]],.312)
     }
     for(let i=0;i<4;i++){
       let w=boss?1.18:1
       B(k,i===0?fur:(boss?tip:i===2?pelt:fur),[[.5,.45-.196*i],[(1.14-i*.061)*w,.355-.316*i],[.622,-.057-.211*i],[.29,.065-.227*i]],.268+i*.019,.15)
     }
     B(k,boss?fur:bird?tip:wool,[[.274,-.084],[.841,.042],[.483,-.41],[.807,-.358],[.43,-.58],[.244,-.419]],.664,.104)
     B(k,bird?fur:pelt,[[.095,-.019],[.205,.33],[.758,.444],[.534,-.1],[.291,-.22]],.771)
     B(k,ink,[[.049,.012],[.648,.278],[.544,-.007],[.303,-.132],[.123,-.101]],.837)
     B(k,fur,[[.014,.026],[.203,.369],[.853,.526],[.455,.191],[.14,.058]],.862,.067)
     B(k,tip,[[.072,.07],[.432,.282],[.927,.5],[.533,.222],[.241,.106]],.899,.022)
     B(k,fur,[[.086,-.584],[.508,-.453],[.335,-.828]],.623)
     B(k,pelt,[[.031,-.532],[.45,-.624],[.168,-.938]],.595)
   }
   B(1,fur,[[0,.713],[.173,.454],[0,.01],[-.173,.454]],.803,.087)
   if(bird){
     O(ink,0,-.296,.758,.33,.194,.171)
     B(1,0xec7c16,[[-.239,-.384],[.239,-.384],[0,-.606]],.992,.113)
     B(1,0xffc336,[[-.322,-.229],[-.115,.011],[.115,.011],[.322,-.229],[.123,-.309],[.008,-.512],[-.138,-.304]],1,.174)
     for(let k of [-1,1])O(0x723310,k*.107,-.119,1.139,.03,.05,.017,k*.76,true)
   }else{
     O(pelt,0,-.481,.637,.377,.235,.315)
     O(ink,0,-.361,.803,.43,.255,.201)
     O(0xc23342,0,-.501,.974,.192,.071,.092)
     for(let k of [-1,1]){
       O(wool,k*.156,-.2,.876,.249,.147,.201,.233*k)
       B(k,0xfff4db,[[.202,-.284],[.357,-.234],[.245,-.521]],1.041,.042)
       B(k,0xfce4be,[[.334,-.445],[.385,-.336],[.422,-.417]],.978)
     }
     O(coal,0,-.149,1.059,.196,.115,.122)
     B(1,ink,[[-.174,-.192],[.174,-.192],[0,-.301]],1.124,.058)
     O(0x696788,-.04,-.099,1.173,.077,.018,.013,.057,true)
   }
   B(1,boss?tip:fur,[[-.244,-.709],[0,-.532],[.244,-.709],[0,-1.081]],.621,.134)
 })
 part('eyes',0,.032,0,(O,B)=>{
   for(let k of [-1,1]){
     B(k,0xff6d00,[[.092,-.044],[.57,.171],[.464,-.036],[.221,-.104]],.909,0)
     B(k,0xffce19,[[.12,-.044],[.541,.142],[.432,-.028],[.222,-.079]],.912,0)
     O(0xffffa3,.322*k,.013,.924,.143,.051,.016,k*.395,true)
     B(k,0x77162b,[[.306,.043],[.339,.058],[.327,-.051]],.944,0)
     O(0xffffff,k*.268,.001,.954,.033,.027,.012,0,true)
   }
 })
 for(let k of [-1,1]){
   part('paw'+k,k*.745,-.368,.247,(O,B)=>{
     O(pelt,.029*k,.05,.11,.237,.269,.218,-k*.318)
     O(coal,.03*k,-.009,.264,.224,.189,.191)
     for(let i=-1;i<=1;i++){
       let x=i*.135+.021,y=abs(i)*.067
       O(boss?tip:fur,k*x,y+.028,.389,.085,.133,.091,k*.09)
       B(k,wool,[[x-.065,y-.01],[x+.073,y+.007],[x+.038,y-.161],[x-.074,y-.292]],.47,.081)
     }
   })
   part('wing'+k,k*.55,.01,-.281,(O,B)=>{
     let w=boss?1.34:bird?1.2:1
     for(let i=0;i<5;i++){
       let h=.728-i*.283,l=(1.15-.123*i)*w
       B(k,i%2?coal:pelt,[[0,.198-i*.144],[l*.49,h*.55+.096],[l,h],[l*.65,h*.49-.155],[0,-.169-i*.096]],-.145+i*.033,.093)
       B(k,tip,[[l*.59,h*.677+.031],[l,h],[l*.83,h*.766-.083]],.01+i*.028,.015)
     }
     B(k,fur,[[0,.22],[w*.584,.557],[w*.713,.485],[w*.394,.151],[w*.169,-.069],[0,-.276]],.07,.103)
     B(k,tip,[[0,.29],[w*.582,.603],[w*.716,.484],[w*.54,.485],[0,.154]],.167,.04)
   })
 }
 models[variant]=face
 }
 let face=models[variant].clone()
 g.add(face)
 const charge=energy(g,0,-.625,1.253,.001)
 g.scale.setScalar([.94,.85,1.72][type])
 const parts=Object.fromEntries(face.children.map(c=>[c.name,c]))
 const flares=[-1,1].map(k=>shine(face,k*.32,.059,.996,0xff7511,.76,.38))
 return {g,face,charge,parts,flares}
}
function animatePet(e,t){
 let p=e.parts,b=e.type===2,beat=sin(t*(b?6.9:10.7)),cast=lim(1-e.cd/.62,0,1)
 p.eyes.scale.y=e.flash>0?.35:1+.36*cast
 for(let flare of e.flares){
   flare.material.opacity=e.flash>0?.12:.33+.66*cast
   flare.scale.set(.74+cast*.46,.47+.26*cast,1)
 }
 for(let k of [-1,1]){
  let wing=p['wing'+k],paw=p['paw'+k]
  wing.rotation.z=k*(.093+.427*beat+.314*cast)
  wing.rotation.y=k*(.115+.269*cos(t*11))
  paw.position.y=-.394+sin(t*4.2+k)*.05+cast*.194
  paw.position.x=k*(.745-cast*.215)
  paw.position.z=.247+cast*.513
  paw.rotation.z=k*(.13*sin(t*4.2+k)-cast*.67)
 }
 e.face.rotation.x=.045*cos(t*4.2)+cast*.051
}

const enemies=[],orbs=[],fx=[],scores=[]
let P,stage,checkpoint,spawnPos,cleared,elapsed,playing=0,dir=V(),yaw,pitch,clock=0,toast=0,combo=0,hitT=0,hurtT=0,kills=0,climb,near,ground,held=false,keys={},recoil=0,respawn=0,sway=0,heal=0
// The trail is over a kilometre long along Z. Pre-index overlapping strips
// with enough margin for each query so one lookup yields all candidates,
// including neighbours at strip boundaries. Preserve original collision order.
function collisionIndex(margin){
 const rows=new Map(),empty={tiles:[],rocks:[]}
 const row=z=>floor(z/12)
 function track(item,remove=false){
  const box=item.bounds||item
  for(let i=row(box.min.z-margin);i<=row(box.max.z+margin);i++){
   if(!rows.has(i))rows.set(i,{tiles:[],rocks:[]})
   const cell=rows.get(i),list=item.bounds?cell.tiles:cell.rocks
   if(remove){
    const idx=list.indexOf(item)
    if(idx>=0)list.splice(idx,1)
   }else list.push(item)
  }
 }
 for(const p of terrain)track(p)
 for(const b of walls)track(b)
 return {track,at:v=>rows.get(row(v.z))||empty}
}
const reachLimit=23
const nearby=collisionIndex(2),withinReach=collisionIndex(reachLimit+1),ranged=collisionIndex(80)
function trackIce(p,remove){
 nearby.track(p,remove);withinReach.track(p,remove);ranged.track(p,remove)
}
const aim=new T.Ray(),tmp=V()
function block(origin,dir,dist=200){
 aim.set(origin,dir)
 const {tiles,rocks}=dist<=reachLimit?withinReach.at(origin):dist<=80?ranged.at(origin):{tiles:terrain,rocks:walls}
 for(let p of tiles){let v=terrainHit(aim,p,tmp);if(v)dist=min(dist,v.distanceTo(origin))}
 for(let b of rocks){let v=aim.intersectBox(b,tmp);if(v)dist=min(dist,v.distanceTo(origin))}
 return dist
}
function fxObj(m,life,v=V(),grow=0){fx.push({m,life,v,grow});return m}
function burst(o,c,n=8,s=1){
 for(let i=0;i<n;i++){
 let r=R(.029,.098)*s,m=rock(props,c,...o.toArray(),r,r,r,0,false)
 fxObj(m,R(.15,.4),V(R(-3,3),R(-2,4),R(-3,3)).multiplyScalar(s),-1)
 }}

const guardians={
 3:{name:'天嵐の主',hp:2700,coat:[0x764bca,0x3f2866,0xffb438]},
 6:{name:'雲海の守護獣',hp:3800,coat:[0x14736b,0x103e60,0xffeda5]},
 9:{name:'星喰いの狼',hp:5200,coat:[0x5245bc,0x171a49,0x54fadb]},
 [lastCamp]:{name:'白銀の山王',hp:6400,coat:[0xeafbff,0x313452,0xffab16]}
}
function spawn(x,y,z,type,sentry=false){
 const e=mask(type),hp=type===2?guardians[mode==='film'?lastCamp:stage].hp:round(((type===1?164:140)+stage*36)*(sentry?.84:1))
 const bar=document.createElement('div');bar.className='life';bar.innerHTML='<i></i>';$('marks').append(bar)
 const side=x===P?.pos.x?1:Math.sign(x-(P?.pos.x??0))
 Object.assign(e,{type,hp,max:hp,bar,sentry,side,o:V(x,y,z),offset:R(0,6),cd:R(1.8,2.8),flash:0,turn:0,salvo:0,wind:0,hot:false})
 let shade=mesh(props,cache("shadePlane",()=>new T.PlaneGeometry(1,1)),materials.petShadow??=new T.MeshBasicMaterial({map:soft,color:0x271639,opacity:.47,depthWrite:false,transparent:true}),0,-160,0)
 shade.rotation.x=-PI/2;e.shadow=shade
 e.g.position.copy(e.o);enemies.push(e)
 return e
}
function wave(){
 const a=arenas[stage],z=a.z,y=a.y
 const x=lim(P.pos.x,a.x-a.w*.5+6.2,a.x+a.w*.5-6.2)
 if(guardians[stage]){
   spawn(x,y+3.6,z-2.9,2).cd=1.46
   spawn(x-4.9,y+2.8,z-1,0).cd=2.92
   spawn(x+4.9,y+2.8,z-1,0).cd=3.87
 }else{
   spawn(x-3.62,y+2.44,z-.5,0).cd=2.1
   spawn(x+3.5,y+2.24,z-.2,0).cd=3.33
   spawn(x,y+4.2,z-4,1).cd=3.56
   if(stage>=1)spawn(x+5.7,y+4.62,z-4.75,1).cd=1.78
   if(stage>=2)spawn(x-5.7,y+4.62,z-4.75,1).cd=4.66
 }
}
function eraseEnemy(e){
 e.bar.remove();props.remove(e.g,e.shadow)
 if(e.line)props.remove(e.line)
}
// Keep the highest encounter separate from the area under the player's feet.
// Descending freezes an unfinished fight, including the boss's remaining HP.
const resting=[]
function sector(){
 const p=standing||safeTile
 return p?(p.arena?p.stage:p.stage-1):stage
}
function setFooting(p){
 const before=sector()
 standing=p
 if(sector()!==before)waypoint=null
 if(sector()<stage&&enemies.length){
  for(const e of enemies){
   e.g.visible=e.shadow.visible=false;e.bar.hidden=true
   if(e.line)e.line.visible=false
   e.rush=e.lock=null;e.salvo=0;e.cd=max(e.cd,1.25)
  }
  resting.push(...enemies.splice(0))
  for(const o of orbs)props.remove(o.m)
  orbs.length=0
 }else if(sector()===stage&&resting.length){
  for(const e of resting){e.g.visible=e.shadow.visible=true;e.bar.hidden=false}
  enemies.push(...resting.splice(0))
 }
}
function wipe(){
 resting.forEach(eraseEnemy);resting.length=0
 enemies.forEach(eraseEnemy);enemies.length=0
 orbs.forEach(o=>props.remove(o.m));orbs.length=0
}
function damage(e,n,crit=false){
 if(e.hp<=0)return
 e.hp-=n;e.flash=.105
 let num=document.createElement('div');num.className='damage';num.textContent=n;num.style.color=crit?'#ffe362':'#fff'
 $('marks').append(num);scores.push({num,pos:e.g.position.clone().add(V(R(-.54,.54),.47,0)),life:.58})
 burst(e.g.position,crit?0xffc638:ice,5)
 hitT=.15
 if(e.hp<=0){
 kills++;burst(e.g.position,0xff843b,23,2);burst(e.g.position,0xffec80,11,1.6)
 eraseEnemy(e);enemies.splice(enemies.indexOf(e),1)
 if(!spatialFX('collect',e.g.position,.46,1.04+Math.random()*.15))ping(659)
 P.hp=min(P.max,P.hp+P.drain+4)
 if(!enemies.length&&!cleared)clearWave()
 }else {if(!spatialFX('tap',e.g.position,.57,crit?1.29:.96)||crit)ping(crit?1190:725)}
}
function shoot(){
 if(P.reload>0||P.cd>0||P.dash>.075)return
 if(!P.ammo){reload();return}
 P.ammo--;P.cd=P.rate;recoil=.112
 shotSound()
 const o=camera.position.clone()
 for(let i=0;i<P.count;i++){
 let d=dir.clone().addScaledVector(V(1,0,0).applyQuaternion(camera.quaternion),[0,-.067,.067][i]).normalize()
 let dist=block(o,d,80),victim,crit
 for(let e of enemies){
 let v=e.g.position.clone().sub(o),t=v.dot(d),r=e.g.scale.x
 let miss=v.addScaledVector(d,-t).length()
 if(t>0&&t<dist+.05&&miss<r*1.06+.075){victim=e;dist=t;crit=miss<.45*r}}
 let end=o.clone().addScaledVector(d,dist)
 let start=V(.239,-.258,-1.74).applyQuaternion(camera.quaternion).add(o)
 fxObj(rod(props,0x6bffff,start,end,.017,.01,5,false),.054)
 if(victim)damage(victim,round(P.damage*(P.power>0?1.35:1)*(i?.65:1)*(crit?1.55:1)),crit)
 else if(dist<79)burst(end,ice,3)
 }
 if(!P.ammo)reload()
}
function reload(){if(P.reload<=0&&P.ammo<P.mag){P.reload=.97;if(!sfx('reload',.42,1,.14)){rustle(4200,610,.155,.32);rustle(1110,4500,.35,.27,.37)}}}
function nova(){
 if(P.nova>0)return
 P.nova=P.novaMax;if(!sfx('nova',.74,.98,0,true)){rustle(3200,110,.84,.55);tone(140,32,.47,'sine',.36)}
 orbs.forEach(o=>{props.remove(o.m);burst(o.m.position,ice,4)});orbs.length=0
 for(let e of [...enemies])if(e.g.position.distanceTo(camera.position)<20&&block(camera.position,e.g.position.clone().sub(camera.position).normalize())>camera.position.distanceTo(e.g.position)-.15)damage(e,80)
 for(let i=0;i<3;i++){
 let m=mesh(props,cache('torus',()=>new T.TorusGeometry(1,.011,5,40)),ice,...camera.position.toArray(),1,1,1,false)
 m.rotation.x=1+i*.53;fxObj(m,.41,V(),12)}
}
function hurt(n){
 if(P.inv>0||P.dash>0)return
 hurtT=.48;P.inv=.55;P.hp=max(0,P.hp-n);if(!sfx('hit',.69,.92)){rustle(700,130,.34,.6);tone(117,44,.24,'sine',.24)}
 if(!P.hp)finish(false)
}

// All damaging moves commit to a destination before resolving, including the wolf pounce.
function openPath(from,to){
 const v=to.clone().sub(from),d=v.length()
 return block(from,v.normalize(),d)>=d-.04
}
function warnRush(e,goal){
 const from=e.g.position,d=from.distanceTo(goal)
 if(d<3.4||d>14||!openPath(from,goal))return
 e.lock=goal.clone()
 if(!e.line){
   const mat=materials.rushLine??=new T.MeshBasicMaterial({color:0xff4026,opacity:.8,transparent:true,depthWrite:false})
   e.line=rod(props,mat,from,goal,.03,.03,6)
 }
 e.line.visible=true
 spatialFX('dash',from,.25,.78)
}
function rush(e,dt){
 const a=e.rush
 a.u=min(1,a.u+dt*3.1)
 const t=1-(1-a.u)**2
 e.g.position.lerpVectors(a.from,a.stop,t)
 e.g.position.y+=.24*sin(t*PI)
 e.face.rotation.x=-.17
 if(a.u===1){
   const impact=a.impact
   burst(impact,0xff6942,11,.82)
   if(impact.distanceTo(P.pos.clone().add(V(0,1.04,0)))<1.32&&openPath(e.g.position,impact))hurt(14+stage)
   e.rush=null
 }
}
function attack(e,goal){
 const boss=e.type===2,bird=e.type===1,s=e.g.position.clone()
 if(!e.salvo){
   e.turn++
   if(e.line)e.line.visible=false
   if(e.lock&&openPath(s,e.lock)){
     let d=e.lock.clone().sub(s),len=d.length()
     e.rush={from:s,u:0,impact:e.lock,stop:s.clone().addScaledVector(d,max(0,1-2.25/len))}
     e.lock=null
     spatialFX('dash',s,.58,.89)
     return
   }
   e.lock=null
   e.fan=boss&&e.turn%2===1
   e.salvo=bird?3:boss?(e.fan?(e.hot?2:1):e.hot?4:3):1
 }
 const radius=e.fan?(e.hot?4:3):0
 const speed=boss?(e.hot?14:12):bird?11.75:10.5
 if(openPath(s,goal)){
   for(let i=-radius;i<=radius;i++){
     const spread=i*.156+(e.fan&&e.hot&&e.salvo===2?.078:0)
     const v=goal.clone().sub(s).normalize().applyAxisAngle(V(0,1,0),spread).multiplyScalar(speed)
     const m=group(props,...s.toArray())
     energy(m,0,0,0,boss?.26:bird?.185:.228)
     orbs.push({m,v,life:3.7,n:boss?(e.hot?19:16):bird?10+stage:12+stage})
   }
   if(!spatialFX('bolt',s,.48,boss?.6:bird?1.22:1))rustle(1200,320,.24,.25)
 }
 e.salvo--;e.wind=e.fan?.42:bird?.219:.232
}
function steerEnemy(e,t,dt,goal){
 const o=e.g.position,b=e.type===2,r=e.g.scale.x
 const a=arenas[stage],bird=e.type===1
 const along=stage<lastCamp&&(checkpoint>a.index||P.pos.z<a.back+2||e.sentry)
 const far=P.pos.z>e.o.z+14&&stage<lastCamp&&!e.sentry
 const target=e.o.clone()
 // Hold a flank while the player changes altitude or crosses a wide clearing.
 const span=b?3.4:bird?5.4:3.46
 const off=e.side*span
 const baseX=lim(P.pos.x+off,(a.x-a.w*.5)+1,(a.x+a.w*.5)-1)
 target.x+=(baseX-target.x)*lim(abs(P.pos.x-e.o.x)/7,0,1)
 if(b)target.x=lim(P.pos.x,-a.w*.5+6,a.w*.5-6)
 target.x+=sin(t*(bird?1.63:b?1.35:2.03))*(bird?2.74:b?(e.hot?3.54:2.72):1.37)
 if(e.sentry||(along&&(P.pos.z<e.o.z+2.3||abs(P.pos.x)>21))){
    target.x=P.pos.x+off+sin(t*2.1)*1.4
    target.y=P.pos.y+(bird?4.4:3.15)
    target.z=P.pos.z+3.9
    if(e.sentry){
       // A sentry hovers over the next lip, drifting to the side as the climber approaches.
       target.z=P.pos.z-3.6
       for(let p of withinReach.at(P.pos).tiles){
        if(p.bridge||p.y<=P.pos.y+1.4||p.front>P.pos.z+.34||p.front<=target.z-1.75)continue
        let pathLeft=min(P.pos.x,target.x),pathRight=max(P.pos.x,target.x)
        if(pathLeft<p.x+p.w/2+.86&&pathRight>p.x-p.w/2-.86)target.z=max(target.z,p.front+2.17)
       }
    }
 }else if(far||b){
    target.z=lim(P.pos.z-(b?10.7:8.6),a.back+3.6,a.front-2.45)
 }
 target.y+=sin(t*2.33)*(b?.81:.46)
 target.z+=cos(t*1.61)*(bird?1.25:1.12)
 const gap=b?5.2:bird?4.3:3.85
 let v=target.clone().sub(goal)
 if(v.length()<gap)target.copy(goal).addScaledVector(v.normalize(),gap)
 if(e.lock)target.copy(o).addScaledVector(o.clone().sub(goal).normalize(),.42)
 let move=target.sub(o),step=min(1-Math.exp(-dt*(e.lock?2.75:3.15)),dt*(b?6.7:bird?7.2:6.8)/max(.001,move.length()))
 o.addScaledVector(move,step)
 let y=-200
 const {tiles,rocks}=nearby.at(o)
 for(let p of tiles)y=max(y,floorAt(p,o,r*.57))
 for(let box of rocks)if(o.x>box.min.x-r*.5&&o.x<box.max.x+r*.5&&o.z>box.min.z-r*.5&&o.z<box.max.z+r*.5)y=max(y,box.max.y)
 o.y=max(o.y,y+1.12*r)
 if(!e.rush){
   const rel=o.clone().sub(goal),minDist=b?4:2.3
   if(rel.length()<minDist)o.copy(goal).addScaledVector(rel.normalize(),minDist)
 }
 e.shadow.visible=y>-180
 e.shadow.position.set(o.x,y+.089,o.z)
 const rad=(2.2+(o.y-y)*.24)*r;e.shadow.scale.set(rad,rad,1)
}
function fight(dt){
 const goal=P.pos.clone().add(V(0,1.04,0))
 for(let e of enemies){
   const t=clock+e.offset,b=e.type===2,o=e.g.position
   if(b&&!e.hot&&e.hp<=e.max*.5){
     e.hot=true;e.salvo=0;e.cd=.93;e.turn=0
     burst(o,0xff9b29,26,2)
     spatialFX('nova',o,.63,.69)
     notify(guardians[stage].name+'が激怒！　連続攻撃に注意',1.75)
   }
   if(!e.rush)steerEnemy(e,t,dt,goal)
   e.g.lookAt(camera.position);animatePet(e,t)
   e.face.rotation.z=(b?.093:.132)*sin(t*2);e.face.rotation.y=.135*cos(t*1.44)*(e.cd<.66?.21:1)
   e.flash-=dt;e.face.scale.setScalar(1+max(0,e.flash)*1.22)
   if(e.rush){rush(e,dt);if(mode!=='play')return;continue}
   if(e.salvo){
     e.wind-=dt
     if(e.wind<=0)attack(e,goal)
     continue
   }
   e.cd-=dt
   if(e.type===0&&e.cd<.59&&!e.lock&&e.cd+dt>=.59)warnRush(e,goal)
   if(e.lock){
     e.line.position.lerpVectors(o,e.lock,.5)
     let v=e.lock.clone().sub(o)
     e.line.scale.set(.64+e.cd,v.length(),.64+e.cd)
     e.line.quaternion.setFromUnitVectors(V(0,1,0),v.normalize())
   }
   e.charge.scale.setScalar(e.cd<.61?.04+.214*(1-e.cd/.61):.001)
   if(e.cd<=0){
     attack(e,goal);e.charge.scale.setScalar(.001)
     e.cd=b?(e.hot?1.18:1.65):e.type?R(2.77,3.33)-min(stage,6)*.14:R(2.64,3.06)-min(stage,6)*.134
   }
 }
 for(let i=orbs.length-1;i>=0;i--){
   const o=orbs[i],v=o.m.position,n=max(1,Math.ceil(dt*o.v.length()/.32))
   o.life-=dt
   let contact=false,stop=o.life<=0
   for(let j=0;j<n&&!stop;j++){
     v.addScaledVector(o.v,dt/n)
     const {tiles,rocks}=nearby.at(v)
     stop=tiles.some(p=>p.bounds.containsPoint(v)&&(!p.ridge||v.y<=pathElevation(p,v)))||rocks.some(b=>b.containsPoint(v))
     if(!stop&&hypot(v.x-P.pos.x,v.z-P.pos.z)<.61&&v.y>P.pos.y-.1&&v.y<P.pos.y+2)contact=stop=true
   }
   if(stop){
     props.remove(o.m);orbs.splice(i,1);burst(v,0xff9033,5)
     if(contact){hurt(o.n);if(mode!=='play')return}
   }
 }
}
function notify(s,n=2){toast=n;html('msg',s)}
function clearWave(){
 cleared=true
 for(let o of orbs)props.remove(o.m);orbs.length=0
 if(stage===lastCamp){finish(true);return}
 P.hp=min(P.max,P.hp+30);P.ammo=P.mag;P.reload=0
 showPerks()
}
let standing,safeTile,flight,gripHold,grappleTarget,ledgeNormal=V(0,0,1),readyToJump=false
const wire=rod(level,0x64ffed,V(),V(0,1,0),.026,.011,6,false)
wire.visible=false
function windRing(){
 let m=mesh(props,cache('windJump',()=>new T.TorusGeometry(.65,.019,5,28)),ice,...P.pos.toArray(),1,1,1,false)
 m.rotation.x=PI/2;fxObj(m,.28,V(0,-1.6,0),5.7)
 burst(P.pos,ice,7,.72)
 if(!sfx('dash',.49,1.37))rustle(1822,110,.35,.4)
}
function onRoute(p){
 return !!p&&!p.arena&&!p.bridge&&p.stage===sector()+1
}
function sentry(p){
 if(sector()!==stage||!onRoute(p)||p.guarded)return
 p.guarded=true
 if(enemies.length>=4||p.next.arena||p.order%2===1)return
 spawn(p.anchor+(p.x>0?-1.9:1.9),p.y+2.4,p.front-2.05,(p.order/2+stage+1)%2,true)
 enemies.at(-1).cd=1.58
}
function reach(p,restore=true){
 if(standing===p)return
 if(p.life&&!p.timer){
  p.timer=p.life
  rustle(3900,670,.28,.31)
 }
 setFooting(p);P.air=true
 if(p.bridge)return
 if(!p.life)safeTile=p
 if(p.arena&&p.stage===stage+1){
  waypoint=null;checkpoint=p.index;wipe();stage=p.stage;cleared=false
  spawnPos.set(lim(P.pos.x,-19,19),p.y,p.front-1.3)
  P.hp=min(P.max,P.hp+30);P.stamina=P.cap
  saveCamp();wave()
  notify(p.y+' m　'+zones[stage]+'　＋30 HP　／　'+(campTemporary?'一時保存':'自動保存'))
 }else if(onRoute(p)){
  if(p===waypoint)waypoint=null
  if(p.relay&&restore){
   if(P.hook>0){ping(1174);burst(P.pos,gold,8)}
   P.hook=0
  }
  checkpoint=p.index
  if(!p.life)spawnPos.copy(p.land)
  sentry(p)
  if(!p.arrived){
   p.arrived=true
   gravel();rustle(1800,330,.26,.18)
   if(!p.order)notify(trailNames[p.route],1.25)
  }
 }else if(p.arena){
  const z=P.pos.z<p.z?p.back+1.3:p.front-1.3
  checkpoint=p.index;spawnPos.set(lim(P.pos.x,-19,19),p.y,z)
 }
 if(p.y>P.high)P.high=p.y
 if((round(P.high*10)/10)>best){best=(round(P.high*10)/10);try{localStorage.skybreak=best}catch{}}
}
function lootStep(dt){
 for(let {p,m} of pickups){
  m.visible=!p.taken&&p.stage===sector()+1&&camera.position.distanceToSquared(p.land)<48**2
  if(!m.visible)continue
  m.rotation.y=sin(time*2)*.67
  m.position.y=p.y+1.3+sin(time*3)*.17
  if(P.pos.distanceTo(p.enter)>2.09)continue
  p.taken=true;m.visible=false
  let health=p.gift==='hp'
  if(health){P.hp=min(P.max,P.hp+30);P.stamina=P.cap;P.cool=0}
  else{P.power=45;P.ammo=P.mag;P.reload=0}
  burst(m.position,health?0x5dff99:0xbc9aff,15);chord()
  notify(health?'森の泉　HP＋30 ・ スタミナ回復':'空の結晶　45秒間 ダメージ＋35%')
 }
}
function findNear(){
 const v=P.pos
 let best=null,score=-1.2
 for(let p of nearby.at(v).tiles){
  if(p.bridge||p.y<=v.y+.025||p.y-v.y>P.cap/11.5||p.stage>stage+1)continue
  let dx=v.x-lim(v.x,p.bounds.min.x,p.bounds.max.x),dz=v.z-lim(v.z,p.back,p.front)
  let dist=hypot(dx,dz)
  if(dist<.001||dist>.91)continue
  let n=abs(dx)>abs(dz)?V(Math.sign(dx),0,0):V(0,0,Math.sign(dz))
  let dot=sin(yaw)*n.x+cos(yaw)*n.z
  if(dot<-.58)continue
  let rank=dot-.32*dist
  if(rank>score){best=p;best.normal=n;score=rank}
 }
 return best
}
// Follow an arc to the closest edge first, then pull over the rim onto the rock.
function makeArc(p){
 const src=P.pos.clone(),end=p.land.clone(),height=max(p.y,src.y)+2.16
 const ledge=V(lim(src.x,p.bounds.min.x,p.bounds.max.x),p.y,lim(src.z,p.back,p.front))
 const out=src.clone().sub(ledge);out.y=0
 const kneepoint=ledge.addScaledVector(out.normalize(),.41)
 kneepoint.y=height
 const duration=lim(.26+src.distanceTo(end)*.026,.4,.81)
 return {p,src,end,kneepoint,height,duration,t:0}
}
function arcPoint(a,u,v){
 if(a.free&&!a.kneepoint){
  // Bias the apex towards the higher ledge so dropping to a lower floor clears its rim.
  const t=u*(2-u)
  v.lerpVectors(a.src,a.end,t)
  const h=a.end.y-a.src.y
  v.y=a.src.y+h*(h<0?t*t:1-(1-t)**2)+4*a.lift*t*(1-t)
  return v
 }
 if(u<.66){
  let t=u/.66
  v.lerpVectors(a.src,a.kneepoint,t)
  v.y=a.src.y+(a.height-a.src.y)*(1-(1-t)**2)
 }else{
  let t=(u-.66)/.34
  v.lerpVectors(a.kneepoint,a.end,t)
  v.y=a.height+(a.end.y-a.height)*t*t
 }
 return v
}
function hasRoom(a){
 const v=V()
 const obstructed=b=>v.y<b.max.y-.01&&v.y+1.56>b.min.y&&v.x>b.min.x-.19&&v.x<b.max.x+.19&&v.z>b.min.z-.19&&v.z<b.max.z+.19
 for(let i=1;i<=24;i++){
  arcPoint(a,i/24,v)
  const {tiles,rocks}=nearby.at(v)
  for(const p of tiles)if(p.ridge?v.y<floorAt(p,v)-.01:obstructed(p.bounds))return false
  for(const b of rocks)if(obstructed(b))return false
 }
 return true
}
// A gold relay opens the next shot as the rope swings above the lip.
// Re-aiming in that window redirects the flight without a forced stop.
function canChain(){
 return flight&&!flight.free&&flight.p.relay&&flight.t>=flight.duration*.6
}
function selectHook(){
 if(flight&&!canChain())return null
 let best=null,score=0
 const rel=V()
 for(let p of withinReach.at(camera.position).tiles){
  if(!p.hook||p.stage>stage+1||p===flight?.p||(standing===p&&ground))continue
  const d=rel.subVectors(p.hook,camera.position).length()
  if(d<1.12||d>reachLimit)continue
  let alignment=rel.normalize().dot(dir)
  // Only snap inside the painted ring, leaving adjacent rock independently aimable.
  if(alignment<0||d*d*(1-alignment*alignment)>(p.relay?.79:.62)**2*(touch?1.45:1))continue
  let rank=alignment-d*.00026
  if(rank<=score||block(camera.position,rel,d)<d-.32||!hasRoom(makeArc(p)))continue
  best=p;score=rank
 }
 return best
}
// Rings are optional. A surface shot uses the first contact along the camera ray.
// Keep the cable tip, the body's offset and the landing position independent.
function surfaceArc(){
 const eye=camera.position
 const ray=aim.set(eye,dir)
 let hit=null,box=null,p=null,distance=reachLimit+.0001
 const test=(b,owner)=>{
  const point=owner?terrainHit(ray,owner,tmp):ray.intersectBox(b,tmp)
  if(!point)return
  const d=eye.distanceTo(point)
  if(d>=distance)return
  hit=point.clone();distance=d;box=b;p=owner
 }
 const {tiles,rocks}=withinReach.at(eye)
 for(const tile of tiles)test(tile.bounds,tile)
 for(const rock of rocks)test(rock,null)
 if(!hit||distance<.8)return null
 if(!p)p=arenas.find(a=>abs(a.y-box.min.y)<.001&&hit.z>=a.back&&hit.z<=a.front)
 if(!p||p.stage>stage+1)return null
 const src=P.pos.clone(),end=hit.clone(),normal=V()
 if(p.ridge){
  end.applyMatrix4(p.inverse)
  if(end.y< -1.55)return null
  end.x=lim(end.x,.01,.99);end.y=0
  end.z=lim(end.z,p.local.min.z+.3,p.local.max.z-.3)
  end.applyMatrix4(p.matrix)
  return surfacePull(p,src,end,hit,normal.set(0,1,0),distance,null,false)
 }
 const top=box.max.y
 const isTop=abs(top-hit.y)<.0001&&dir.y<0
 const wall=box===p.bounds&&!p.bridge
 const hang=!isTop&&wall&&top-hit.y>1.55
 const inset=.39
 if(isTop){
  normal.y=1
 }else{
  for(const axis of ['x','z']){
   if(abs(hit[axis]-box.min[axis])<.0001&&dir[axis]>0){normal[axis]=-1;break}
   if(abs(hit[axis]-box.max[axis])<.0001&&dir[axis]<0){normal[axis]=1;break}
  }
  if(!normal.lengthSq())return null
 }
 for(const axis of ['x','z'])end[axis]=lim(hit[axis],box.min[axis]+inset,box.max[axis]-inset)
 end.y=top
 let knee=null
 if(hang){
  // Leave room between the camera and the face, even below an overhanging rim.
  end.y=hit.y-1.15
  const axis=normal.x?'x':'z'
  end[axis]=hit[axis]+normal[axis]*.74
  for(const other of nearby.at(end).tiles){
   const h=floorAt(other,end,.25)
   if(h<=hit.y)end.y=max(end.y,h)
  }
 }else if(!isTop){
  // Move to the aimed edge, then vault a short distance inwards along its normal.
  const axis=normal.x?'x':'z'
  end[axis]=hit[axis]-normal[axis]*min(.83,(box.max[axis]-box.min[axis])*.48)
  knee=end.clone()
  knee[axis]=hit[axis]+normal[axis]*.54
 }
 return surfacePull(p,src,end,hit,normal,distance,knee,hang)
}
function surfacePull(p,src,end,hit,normal,distance,knee,hang){
 if(end.distanceTo(src)<.71)return null
 const lift=min(1.65,.18+distance*.073)
 const arc={p,src,end,tip:hit,normal,free:true,hang,kneepoint:knee,height:max(src.y,end.y)+lift,
  lift,duration:lim(.17+distance*.026,.25,.8),t:0}
 if(!hasRoom(arc))return null
 return arc
}
function grapplePlan(){
 if(flight&&!canChain())return null
 const ring=selectHook()
 if(!ring)return surfaceArc()
 return Object.assign(makeArc(ring),{tip:ring.hook.clone()})
}
function grapple(){
 if(mode!=='play'||flight&&!canChain())return
 if(P.hook>0&&!canChain()){notify('風の鉤　あと '+P.hook.toFixed(1)+' 秒',.85);return}
 orient()
 const plan=grapplePlan()
 if(!plan){
  if(!flight)notify('23m以内の岩壁・足場・輪を狙おう',1.25)
  return
 }
 const relay=!!flight
 if(relay&&waypoint===flight.p)waypoint=null
 flight=plan;gripHold=null;P.hook=P.hookMax*(plan.free?.58:1);P.inv=max(P.inv,.29)
 P.vy=P.dash=0;ground=false;near=climb=null;P.tired=false;lean=0
 sentry(plan.p);windRing();ping(relay?1308:873)
 burst(plan.tip,ice,6,.46)
 if(relay){burst(P.pos,gold,10);notify('空中連結！',.7)}
}
const contact=mesh(level,cache('hookContact',()=>new T.OctahedronGeometry(.13)),0xbaffff,0,0,0,1,1,1,false)
contact.visible=false
function lineTick(){
 const cast=flight||gripHold
 contact.visible=wire.visible=!!cast
 if(!cast)return
 const source=V(-.28,-.25,-.53).applyQuaternion(camera.quaternion).add(camera.position)
 const target=cast.tip,delta=target.clone().sub(source)
 contact.position.copy(target).addScaledVector(cast.normal||V(),.055)
 contact.rotation.y=time*6
 wire.position.lerpVectors(source,target,.5);wire.scale.y=delta.length()
 wire.quaternion.setFromUnitVectors(V(0,1,0),delta.normalize())
}
function moveAxis(k,delta){
 let v=P.pos
 const start=v[k];v[k]+=delta
 const push=b=>{
 let r=.34
 if(v.y<b.max.y-.001&&v.y+1.62>b.min.y&&v.x>b.min.x-r&&v.x<b.max.x+r&&v.z>b.min.z-r&&v.z<b.max.z+r)
 {
 if(delta>0&&start<=b.min[k]+.001)v[k]=b.min[k]-r
 if(delta<0&&start>=b.max[k]-.001)v[k]=b.max[k]+r
 }}
 if(!delta)return
 const {tiles,rocks}=nearby.at(v)
 for(const p of tiles){
  if(p.ridge){
   const h=floorAt(p,v)
   if(h>v.y+(ground ? .62 : .01)&&v.y+1.62>h-24)v[k]=start
  }else if(!(ground&&standing?.ridge&&p.y-v.y<.62))push(p.bounds)
 }
 for(let w of rocks)push(w)
}
function resetView(){
 lean=0;yaw=0;pitch=.075;P.vy=0;climb=near=flight=gripHold=grappleTarget=null;contact.visible=wire.visible=false
 P.dash=0;ground=true;P.pos.copy(spawnPos);P.stamina=P.cap;P.tired=false;P.inv=1.4;P.air=true
 P.hook=0;P.quick=false;P.wait=0;jumpWas=!!keys.Space;readyToJump=false
}
function recover(){
 resetView()
 setFooting(safeTile);checkpoint=standing.index
 for(const p of shelves)if(p.stage===sector()+1)restoreShelf(p)
 if(standing&&onRoute(standing)&&standing.next?.hook){
  let v=standing.next.hook.clone().sub(P.pos)
  yaw=Math.atan2(-v.x,-v.z);pitch=lim(Math.atan2(v.y-1.61,hypot(v.x,v.z)),0,.55)
 }
 notify('滑落　最後の安全な足場に復帰')
}
let joyX=0,joyY=0,jumpWas=false,lean=0
function movement(dt){
 let v=P.pos,a=+!!keys.KeyD-!!keys.KeyA+joyX,b=+!!keys.KeyW-!!keys.KeyS-joyY
 let motion=V(a,0,-b).applyAxisAngle(V(0,1,0),yaw)
 if(motion.length()>1)motion.normalize()
 let jump=readyToJump||keys.Space&&!jumpWas
 readyToJump=false;jumpWas=!!keys.Space
 if(flight){
  flight.t+=dt
  let u=min(1,flight.t/flight.duration)
  arcPoint(flight,u,v)
  if(u>=1){
   const a=flight;flight=null;P.vy=0;P.air=true
   if(a.hang){
    gripHold=a;ledgeNormal=a.normal;P.hook=min(P.hook,.32)
    gravel(.65)
   }else{
    ground=true;P.stamina=P.cap;reach(a.p,!a.free);windRing()
   }
  }
  P.quick=false
  return
 }
 if(gripHold){
  const {p,normal}=gripHold
  if(P.quick){
   // Kick off under player control, with a second jump still available.
   gripHold=null;P.quick=false;P.vy=8.2;P.air=true;P.hook=0
   P.dashdir=normal.clone();P.dash=.13;windRing()
  }else if(keys.Space&&P.stamina>1){
   climb=p;ledgeNormal=normal;gripHold=null;P.grab=0;P.dash=0;sway=0
  }else{
   P.stamina=max(0,P.stamina-dt*12)
   if(P.stamina>0)return
   gripHold=null;P.tired=true;notify('スタミナ切れ！　足場で休もう')
  }
 }
 if(P.quick&&P.cool<=0&&!climb){
  P.cool=2.1;P.dash=.18;P.dashdir=motion.length()>.1?motion.normalize():V(0,0,-1).applyAxisAngle(V(0,1,0),yaw)
  if(!sfx('dash',.6,1.1))rustle(1600,130,.53,.54)
 }
 P.quick=false
 near=findNear()
 if(!keys.Space){if(climb)P.wait=.1;climb=null}
 if(keys.Space&&near&&!P.tired&&!climb&&(!ground||P.stamina>=(near.y-P.pos.y)/3.55*42+1)){
  climb=near;ledgeNormal=near.normal;P.grab=0;P.dash=0;P.vy=0;sway=0;sentry(near)
 }
 if(climb){
  let p=climb,n=ledgeNormal
  P.grab-=dt;if(P.grab<=0){gravel(.7);P.grab=.44}
  v.y+=dt*3.55;P.stamina-=dt*42;ground=false;sway+=dt*7
  let axis=n.x?'x':'z',tangent=n.x?'z':'x',side=n[axis]>0?p.bounds.max[axis]:p.bounds.min[axis]
  v[tangent]=lim(v[tangent]+dt*motion[tangent]*3.83,p.bounds.min[tangent]+.43,p.bounds.max[tangent]-.43)
  v[axis]+=lim(side+n[axis]*.38-v[axis],-dt*6,dt*6)
  if(v.y>=p.y){
   v.y=p.y;v[axis]=side-n[axis]*.85;climb=null;ground=true;P.vy=0;P.air=true;reach(p);P.wait=.19
  }else if(P.stamina<=0){climb=null;P.tired=true;notify('スタミナ切れ！　足場で休もう')}
 }else{
  if(jump&&!near){
   if(ground){P.vy=8.15;ground=false;gravel(.66)}
   else if(P.air){P.vy=9.3;P.air=false;windRing()}
  }
  // Keep walking speed proportional to distance along the slope.
  const slope=ground&&standing?.ridge?standing:null
  const grade=slope?motion[slope.axis]*(slope.b.y-slope.a.y)/(slope.b[slope.axis]-slope.a[slope.axis]):0
  const speed=P.dash>0?21:6.62/hypot(1,grade),vec=P.dash>0?P.dashdir:motion
  moveAxis('x',vec.x*dt*speed);moveAxis('z',vec.z*dt*speed)
  let landed=ground,prev=v.y,floorTile=null
  P.vy-=dt*22;v.y+=P.vy*dt
  ground=false
  const {tiles,rocks}=nearby.at(v)
  for(let p of tiles){
   const h=floorAt(p,v,.13)
   // Follow the plane in both directions without a series of tiny falls.
   const walk=landed&&(p.ridge||standing?.ridge)&&abs(prev-h)<.62
   if((walk||v.y<=h&&prev>=h-.001)&&(!ground||h>=v.y)){
    v.y=h;P.vy=0;ground=true;floorTile=p
   }
  }
  for(let w of rocks)if(v.x>w.min.x-.1&&v.x<w.max.x+.1&&v.z>w.min.z-.1&&v.z<w.max.z+.1&&v.y<=w.max.y&&prev>=w.max.y-.001){v.y=w.max.y;P.vy=0;ground=true;floorTile=null}
  if(ground){
   P.air=true
   if(floorTile)reach(floorTile)
   if(!landed)gravel()
   if(motion.length()>.01){sway+=dt*10;if((P.step=(P.step||0)-dt)<=0){P.step=.32;gravel(.29)}}
   if(P.wait<=0)P.stamina=min(P.cap,P.stamina+dt*68)
   if(P.stamina>50)P.tired=false
  }
  // A lower ledge is a valid destination, even far below a previous camp.
  // Only rescue a falling player who has missed all the terrain below them.
  if(!ground&&P.vy<0&&v.y<(standing?.y??spawnPos.y)-10&&
     !tiles.some(p=>{const h=floorAt(p,v,1);return h!==-Infinity&&h<=v.y}))recover()
 }
}
function orient(){
 for(const p of ledges)if(p.returnHook&&p!==flight?.p){
  p.hook=P.pos.z<p.back-.05?p.returnHook:p.frontHook
  p.eye.position.copy(p.hook)
 }
 camera.position.copy(P.pos);camera.position.y+=1.61+sin(sway)*.028;camera.position.addScaledVector(ledgeNormal,lean*.82)
 camera.rotation.set(lim(pitch+lean*.47,-1.38,1.38)+recoil*.116,yaw,P.dash>0?.027:0,'YXZ')
 camera.getWorldDirection(dir);camera.updateMatrixWorld()
 camera.fov=74+max(P.dash,0)*31+(flight?sin(PI*flight.t/flight.duration)*9:0);camera.updateProjectionMatrix()
}
const hudPoint=V()
function project(el,pos,edge=false){
 const v=hudPoint.copy(pos).project(camera)
 const hidden=!edge&&(v.z>=1||v.z<=-1||abs(v.x)>1.1||abs(v.y)>1.1)
 if(el.hidden!==hidden)el.hidden=hidden
 if(hidden)return
 let x=v.x,y=v.y
 if(edge&&v.z>1){x=x<0?1:-1;y=0}
 if(edge){x=lim(x,-.88,.88);y=lim(y,-.62,.61)}
 el.style.transform='translate('+round((1+x)*screenW*.5)+'px,'+round((1-y)*screenH*.5)+'px) translate(-50%,-50%)'+(edge?' rotate(45deg)':'')
}
const marker=document.createElement('div');marker.className='way';$('marks').append(marker)
function hud(dt){
 let pos=P.pos,episode=stage+1,remaining=enemies.length,boss=enemies.find(e=>e.type===2)
 routeHud()
 html('health',icon('heart')+'<b>'+P.hp+'</b> / '+P.max)
 $('hp').style.width=100*P.hp/P.max+'%';$('stamina').style.width=lim(100*P.stamina/P.cap,0,100)+'%'
 $('stamina').style.background=P.stamina<62?'#ffc341':''
 html('height',icon('hill')+(round(lim(pos.y,0,summit)*10)/10)+'<small> / '+summit+' m</small>')
 html('ammo','<b>'+P.ammo+'</b><span> / '+P.mag+'</span><small>'+(P.reload>0?'チャージ中…':'雷光ブラスター')+'</small>')
 if($('boss').hidden!==!boss)$('boss').hidden=!boss
 if(boss){
  html('bossName',guardians[stage].name)
  $('bossbar').style.width=100*boss.hp/boss.max+'%'
 }
 $('hit').style.opacity=hitT*12;$('hurt').style.opacity=hurtT*1.9
 if(toast<=0)html('msg','')
 for(let e of enemies){
 let spot=hudPoint.copy(e.g.position).project(camera)
 if(abs(spot.x)>1.05||abs(spot.y)>1.05||spot.z>1){
   project(e.bar,e.g.position,true);e.bar.classList.add('away')
 }else{
   e.bar.classList.remove('away')
   if(e.type===2){e.bar.hidden=true;continue}
   project(e.bar,e.g.position.clone().add(V(0,(e.type===1?1.62:1.39)*e.g.scale.x,0)))
 }
 e.bar.firstChild.style.width=100*e.hp/e.max+'%'
 }
 for(let i=scores.length-1;i>=0;i--){let s=scores[i];s.life-=dt;s.pos.y+=dt*2;project(s.num,s.pos);s.num.style.opacity=s.life*4;if(s.life<=0){s.num.remove();scores.splice(i,1)}}
}
const polished=new T.ShaderMaterial({side:T.DoubleSide,vertexColors:true,uniforms:atmosphere,vertexShader:`
varying vec3 n,c,v;
void main(){
 vec4 pt=modelViewMatrix*vec4(position,1.);
 v=pt.xyz;n=normalize(normalMatrix*normal);c=color;
 gl_Position=projectionMatrix*pt;
}`,fragmentShader:`
varying vec3 n,c,v;uniform float evening;
void main(){
 vec3 norm=normalize(n),eye=normalize(-v);
 float fres=pow(max(0.,1.-abs(dot(norm,eye))),3.5);
 vec3 light=normalize(vec3(-.84,1.,.08));
 float shine=pow(max(0.,dot(reflect(-light,norm),eye)),13.);
 vec3 color=c*mix(vec3(1.),vec3(1.15,.77,.97),evening)+vec3(.5,.78,.98)*fres*.105+vec3(.97,.91,.73)*shine*.38;
 gl_FragColor=vec4(color,1.);
 #include <colorspace_fragment>
}`})
for(let g of [tool,arm,grip])for(let m of g.children)if(m.isMesh&&m.geometry.attributes.color)m.material=polished
function viewTick(){
 let r=recoil,load=P.reload>0?sin(PI*P.reload/.97):0,c=climb?1:0,d=max(P.dash,0)*3
 eye.aspect=camera.aspect;eye.updateProjectionMatrix()
 let n=min(1,eye.aspect/.99)
 tool.scale.setScalar(.85)
 tool.position.set((.411+cos(sway*.5)*.011)*n,-.352+.012*sin(sway)+r*.32-load*.265-c*.096-d*.25,-.901+r*.86)
 tool.rotation.set(.087+r*.91-load*.69,.182*n+load*.37,-.1+load*.66-c*.24,'YXZ')
 arm.position.copy(tool.position).add(V(.014,-.192,.212))
 grip.position.set((climb?-.274:-.205)*n,climb?-.072+.188*sin(sway):-.506-load*.26,climb?-.618+.084*cos(sway):-.933)
 grip.rotation.set(climb?.48:0,climb?.25:-.56,climb?-.35:.9)
 if(!climb)grip.position.x=.26*n
 if(flight||gripHold){grip.position.set(-.245*n,-.235,-.59);grip.rotation.set(-.3,.32,-.54)}
 spark.position.copy(tool.position).add(V(0,.025,-.86).applyQuaternion(tool.quaternion));spark.visible=r>.052;spark.scale.setScalar(.78+r*4)
}
function tick(dt){
 windBlend()
 if(mode==='play'){
 clock+=dt;elapsed+=dt;iceTick(dt);toast-=dt;recoil=max(0,recoil-dt);hitT-=dt;hurtT-=dt
 for(let k of ['cd','dash','cool','nova','inv','wait','hook','power'])P[k]-=dt
 if(P.reload>0){P.reload-=dt;if(P.reload<=0){P.ammo=P.mag;rustle(3300,930,.09,.39);ping(780)}}
 for(let i=0;i<3;i++){movement(dt/3);if(mode!=='play')break}
 lean+=((climb?1:0)-lean)*min(1,dt*9);orient();lineTick();lootStep(dt)
 if(mode==='play'&&(held||keys.KeyF))shoot()
 if(mode==='play')fight(dt)
 for(let i=fx.length-1;i>=0;i--){let o=fx[i];o.life-=dt;o.m.position.addScaledVector(o.v,dt)
 if(o.grow)o.m.scale.multiplyScalar(1+dt*o.grow)
 if(o.life<=0){props.remove(o.m);fx.splice(i,1)}}
 hud(dt);viewTick()
 }
}
/*! Mixed with CC0 1.0 samples from OpenGameArt.org/content/
sci-fi-sounds and interface-sounds by Kenney, footsteps-0 by GboxMikeFozzy,
winter-wind by wipics, rpg-sound-pack by artisticdude.
https://creativecommons.org/publicdomain/zero/1.0/ */
const soundRegions={"foot0": [0.1, 0.51075], "foot1": [0.71475, 0.51075], "foot2": [1.3295, 0.51075], "foot3": [1.94425, 0.51075], "foot4": [2.559, 0.51075], "foot5": [3.17375, 0.51075], "flare0": [3.7885, 0.59988], "flare1": [4.49238, 0.59988], "bolt": [5.19625, 0.37383], "tap": [5.67408, 0.34387], "collect": [6.12196, 0.61171], "dash": [6.83767, 0.40808], "reload": [7.34975, 1.28154], "nova": [8.73529, 2.14296], "hit": [10.98225, 0.47113], "grip": [11.55738, 0.74046], "wind": [12.40183, 19.0]}
let soundBank,bankRequested=false,windLevel,canyonDelay,canyonOut,footIndex=0,flareIndex=0,windUpdateAt=0
function loadBank(){
 if(!ac||bankRequested)return
 bankRequested=true
 bus()
 let bytes=Uint8Array.from(atob('@SOUND_BANK@'),letter=>letter.charCodeAt(0))
 ac.decodeAudioData(bytes.buffer).then(decoded=>{
  soundBank=decoded
  canyonDelay=ac.createDelay(.5)
  canyonDelay.delayTime.value=.143
  let f=ac.createBiquadFilter()
  f.type='lowpass';f.frequency.value=1760
  canyonOut=ac.createGain();canyonOut.gain.value=.158
  let reflection=ac.createGain();reflection.gain.value=.24
  canyonDelay.connect(f).connect(canyonOut).connect(master)
  f.connect(reflection).connect(canyonDelay)
  windLevel=ac.createGain();windLevel.gain.value=0;windLevel.connect(master)
  const [from,dur]=soundRegions.wind
  for(let side of [-1,1]){
   let src=ac.createBufferSource(),pan=ac.createStereoPanner()
   src.buffer=decoded;src.loop=true;src.loopStart=from;src.loopEnd=from+dur
   pan.pan.value=.83*side;src.playbackRate.value=side<0?.916:1.04
   src.connect(pan).connect(windLevel)
   src.start(0,from+(side<0?0:8))
  }
  windBlend(true)
 }).catch(()=>{})
}
function windBlend(force=false){
 if(!windLevel||!force&&ac.currentTime<windUpdateAt)return
 windUpdateAt=ac.currentTime+.15
 let out=mode==='play'&&!muted&&!document.hidden
 let gain=out?.063+.047*lim((P?.pos?.y||0)/summit,0,1)+(climb?.013:0):0
 windLevel.gain.setTargetAtTime(gain,ac.currentTime,out?.54:.083)
}
function sfx(name,gain=1,rate=1,pan=0,wet=false){
 if(!soundBank||muted)return false
 let voice=ac.createBufferSource(),level=ac.createGain(),p=ac.createStereoPanner()
 voice.buffer=soundBank;voice.playbackRate.value=rate
 level.gain.value=gain;p.pan.value=lim(pan,-1,1)
 voice.connect(level).connect(p).connect(master)
 if(wet)p.connect(canyonDelay)
 const [from,dur]=soundRegions[name]
 voice.start(0,from,dur)
 return true
}
function spatialFX(name,pos,vol,rate=1){
 if(!soundBank)return false
 let v=pos.clone().sub(camera.position).applyQuaternion(camera.quaternion.clone().invert()),distance=v.length()
 return sfx(name,vol*lim(10/(distance+3),.35,1),rate,.8*v.x/max(distance,.3),true)
}

let muted=false,ac
let grain,master
function bus(){
 if(!master){
 master=ac.createDynamicsCompressor();master.threshold.value=-16;master.ratio.value=5;master.connect(ac.destination)
 grain=ac.createBuffer(1,ac.sampleRate*2,ac.sampleRate)
 let data=grain.getChannelData(0)
 for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
 }
 return master
}
function rustle(hz,end,len,vol,delay=0,q=.8){
 if(!ac||muted)return
 let t=ac.currentTime+delay,src=ac.createBufferSource(),f=ac.createBiquadFilter(),g=ac.createGain()
 bus();src.buffer=grain;f.type='bandpass';f.Q.value=q
 f.frequency.setValueAtTime(hz,t);f.frequency.exponentialRampToValueAtTime(end,t+len)
 g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(vol,t+.004);g.gain.exponentialRampToValueAtTime(.0001,t+len)
 src.connect(f).connect(g).connect(master);src.start(t,Math.random());src.stop(t+len+.01)
}
function shotSound(){
 if(sfx('flare'+(flareIndex++%2),.74,.944+Math.random()*.112,.055,true))return
 let j=R(.91,1.1)
 rustle(4700*j,660,.105,.39);rustle(980*j,95,.28,.61)
 tone(184*j,46,.16,'sine',.32);rustle(3100,660,.067,.21,.053,3)
 rustle(850,320,.49,.15,.099);rustle(1440,430,.36,.076,.193)
}
function gravel(strength=1){
 if(soundBank){
   footIndex=(footIndex+1+floor(Math.random()*4))%6
   sfx(climb?'grip':'foot'+footIndex,.58*strength,.91+Math.random()*.19,(footIndex%2?1:-1)*.17)
   return
 }
 rustle(310,85,.146,.45*strength)
 for(let i=0;i<6;i++)rustle(R(900,5200),R(440,1520),R(.04,.13),R(.044,.143)*strength,i*.015)
}
function ping(f){
 for(let [r,v] of [[1,.08],[2.01,.027],[3.96,.011]])tone(f*r,f*r*.997,.37/r,'sine',v)
}
function audio(){try{ac??=new AudioContext();loadBank();windBlend(true);if(ac.state==='suspended')ac.resume()}catch{}}
function tone(from,to,len,type='sine',gain=.085,delay=0){
 if(!ac||muted)return
 let t=ac.currentTime+delay,o=ac.createOscillator(),g=ac.createGain()
 o.type=type;o.frequency.setValueAtTime(from,t);o.frequency.exponentialRampToValueAtTime(to,t+len);g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(gain,t+.012);g.gain.exponentialRampToValueAtTime(.0001,t+len)
 o.connect(g).connect(bus());o.start(t);o.stop(t+len+.02)}
function chord(){[392,493.88,587.33,784].forEach((n,i)=>tone(n,n,.68,'sine',.095,i*.085))}
$('sound').onclick=()=>{muted=!muted;audio();$('sound').innerHTML=icon(muted?'mute':'vol');tone(640,880,.19);$('sound').blur()}
$('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{}$('full').blur()}
const touch=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>1&&!matchMedia('(pointer:fine)').matches
let fallback=false,sensitivity=1
function resetInputs(){keys={};readyToJump=false;held=false;joyX=joyY=0;$('stick').firstChild.style.transform=''}
function overlay(m,label,heading,body,width=29){
 mode=m;resetInputs();if(document.pointerLockElement)document.exitPointerLock()
 $('modal').hidden=false;$('panel').style.width='min('+width+'rem,95vw)'
 $('panel').innerHTML='<div class="eyebrow">'+label+'</div><h2>'+heading+'</h2>'+body
 $('panel').scrollTop=0
}
function button(id,label,em=false){return '<button id="'+id+'" class="action '+(em?'primary':'')+'">'+label+'</button>'}
function home(){
 shelves.forEach(restoreShelf)
 contact.visible=wire.visible=false;gripHold=flight=null;waypoint=null;
 if(windLevel)windLevel.gain.setTargetAtTime(0,ac.currentTime,.1)
 mode='menu';quality=1;$('modal').hidden=$('hud').hidden=true;$('menu').hidden=$('tools').hidden=false
 level.visible=false;title.visible=true;record();resize()
}
function lock(){
 if(touch)return
 if(!$('world').requestPointerLock){fallback=true;return}
 try{let f=$('world').requestPointerLock();f?.catch(()=>fallback=true)}catch{fallback=true}
}
function resume(){
 mode='play';$('modal').hidden=$('menu').hidden=$('tools').hidden=true;$('hud').hidden=false;$('touch').hidden=!touch
 playFPS=0;displayFPS();resetInputs();resize();lock();audio()
}
// Store a run only on first entry to a new clearing, before its fight.
// Replay earned perks instead of loading arbitrary player stats or scene state.
const campKey='skybreak.camp.v1'
let campSave=null,campTemporary=false,earned=[]
function readCamp(){
 try{
  const s=JSON.parse(localStorage.getItem(campKey))
  if(!s||!Number.isInteger(s.stage)||s.stage<1||s.stage>=arenas.length||s.altitude!==arenas[s.stage].y)return null
  if(!Number.isFinite(s.elapsed)||s.elapsed<0||s.elapsed>31536000||!Number.isSafeInteger(s.kills)||s.kills<0||s.kills>1000000)return null
  if(!Array.isArray(s.earned)||s.earned.length>s.stage||!s.earned.every(i=>Number.isInteger(i)&&i>=0&&i<perks.length))return null
  if(!Array.isArray(s.spent)||s.spent.length>ledges.length||!s.spent.every(i=>Number.isInteger(i)&&ledges[i]?.gift))return null
  return s
 }catch{return null}
}
function showCamp(){
 $('continueCamp').hidden=!campSave
 if(!campSave)return
 $('continueCamp').innerHTML=icon('hill')+'続きから<b>'+campSave.altitude+' m</b>'+icon('next')
 $('start').classList.remove('primary')
 $('start').textContent='最初から'
}
function saveCamp(){
 const spent=[]
 ledges.forEach((p,i)=>{if(p.gift&&p.taken)spent.push(i)})
 campSave={stage,altitude:arenas[stage].y,elapsed,kills,earned:earned.slice(),spent}
 try{localStorage.setItem(campKey,JSON.stringify(campSave));campTemporary=false}
 catch{campTemporary=true}
 showCamp()
}
function continueCamp(){if(campSave)start(campSave)}
function start(saved){
 shelves.forEach(restoreShelf)
 quality=1;audio();wipe();props.clear();scores.forEach(o=>o.num.remove());scores.length=fx.length=0
 P={hookMax:3.6,hook:0,power:0,high:0,air:true,hp:100,max:100,stamina:100,cap:100,ammo:20,mag:20,count:1,damage:26,rate:.15,cd:0,reload:0,dash:0,cool:0,drain:0,nova:0,novaMax:8,wait:0,pos:V()}
 checkpoint=stage=kills=elapsed=toast=clock=hitT=hurtT=recoil=sway=0;terrain.forEach(p=>p.guarded=p.taken=p.arrived=false);standing=safeTile=arenas[0];waypoint=null
 earned=[]
 spawnPos=V(0,0,6.2)
 if(saved&&saved===campSave){
  stage=saved.stage;elapsed=clock=saved.elapsed;kills=saved.kills
  standing=safeTile=arenas[stage];checkpoint=standing.index
  spawnPos.set(0,standing.y,standing.front-1.3)
  earned=saved.earned.slice()
  for(const i of earned)perks[i][3]()
  for(const i of saved.spent)ledges[i].taken=true
  P.hp=P.max;P.ammo=P.mag;P.high=standing.y
 }
 resetView();cleared=false
 level.visible=true;title.visible=false;wave();resume();chord();orient();hud(0);viewTick()
}
if(location.protocol!=='file:')$('intro').insertAdjacentHTML('beforeend','<a style="color:white;text-shadow:0 1px 4px #000" href="./Skybreak.zip" download="Skybreak.zip">オフライン版を保存（ZIP）</a>')
const download='<a href="./Skybreak.zip" download="Skybreak.zip" id="download">オフライン版を保存（ZIP）</a>'
function guide(back){
 let lines=touch?[['地図 / 風の鉤','地図 / 壁や足場に風の鉤'],['移動','左スティック'],['視点移動','右側をドラッグ'],['連射','射撃を長押し'],['ジャンプ / 壁登り','跳・登 / 壁の前で長押し'],['回避 / 敵弾を消す','回避 / 衝撃波']]:[['地図 / 風の鉤','M　/　E または右クリック'],['移動 / 視点','W A S D　/　マウス'],['射撃（長押しで連射）','左クリック'],['チャージ','R'],['ジャンプ / 壁登り','Space / 壁の前で長押し'],['回避ダッシュ','Shift'],['衝撃波で敵弾を消す','Q'],['一時停止','Esc / P']]
 let s=lines.map(([a,b])=>'<div class="row">'+a+'<kbd>'+b+'</kbd></div>').join('')
 let text='<p>空中で再度ジャンプすると二段ジャンプ。23m以内の壁や足場に鉤を打てます。上端を狙えば乗り越え、低い位置なら壁につかまります。回避で壁を蹴り、金色の輪からは空中で次の鉤へ。オレンジの「!」が付いた氷の足場は数秒で崩れます。地図で足場を選ぶと目的地を設定・解除できます。<br>赤い線はオオカミの突進予告。横にかわそう。猛禽は3連射、99・250・400・500mに現れる山の主はHP半分から攻撃が激しくなります。敵を一掃すると強化を獲得！</p>'
 overlay(back==='home'?'menu':'guide','HOW TO PLAY','操作方法',s+text+button('back','戻る',true)+(location.protocol==='file:'?'':download),32)
 $('back').onclick=back==='home'?home:pause
}
function pause(){
 meter.reset();stillFrames=0
 const buttons=Object.entries(presets).map(([key,p])=>
  `<button data-quality="${key}" aria-pressed="${key===renderMode}">${p.label}</button>`).join('')
 const stats=playFPS?playFPS+' FPS':'計測中'
 const camp=campSave?'再開地点　'+campSave.altitude+' m'+(campTemporary?'（この画面を閉じるまで）':''):'次の広場で自動保存'
 overlay('paused','PAUSE','一時停止',`
 <div id="perfSettings">
  <div class="row">画質<div id="presets">${buttons}</div></div>
  <div class="row"><label>FPS表示 ${touch?'':'<kbd>V</kbd>'}<input type="checkbox" id="showFPS" ${showFPS?'checked':''}></label><span id="playRate"></span></div>
  <div class="row"><label for="sens">視点感度</label><input type="range" id="sens" min=".25" max="2" step=".05" value="${sensitivity}"></div>
  <div id="browserRate">ブラウザの更新頻度を計測中…</div>
  <div id="refreshTip" hidden>144 FPSを目指すなら、画面の設定も144 Hz以上に。</div>
  ${softwareRendering()?'<div id="softwareTip">ソフトウェア描画中です。ブラウザのグラフィック アクセラレーションを確認してください。</div>':''}
 </div>
 <p>撃破 ${kills} 体　／　到達高度 ${round(P.high*10)/10} m<br>${camp}</p>
 ${button('resume','再開',true)}<div id="pauseActions">${button('controls','操作方法')}${button('quit','タイトルへ')}</div>`,31)
 windBlend(true)
 const canvas=renderer.domElement
 $('playRate').textContent=stats+'　'+canvas.width+' × '+canvas.height
 const selectors=$('presets').children
 for(const el of selectors)el.onclick=()=>{
  if(renderMode===el.dataset.quality)return
  renderMode=el.dataset.quality;quality=1
  for(const b of selectors)b.setAttribute('aria-pressed',String(b===el))
  saveGraphics();resize()
  $('playRate').textContent='再開時　'+canvas.width+' × '+canvas.height
 }
 $('showFPS').onchange=e=>{showFPS=e.target.checked;displayFPS();saveGraphics()}
 $('sens').oninput=e=>sensitivity=+e.target.value
 $('resume').onclick=resume;$('controls').onclick=()=>guide('pause');$('quit').onclick=home
}
const perks=[
 ['bolt','雷鳴','射撃ダメージ ＋12',()=>P.damage+=12],
 ['heart','山の加護','最大HP ＋40、全回復',()=>P.hp=P.max+=40],
 ['wind','風の息吹','鉤の待ち時間 −30% ・ スタミナ ＋40',()=>{P.hookMax*=.7;P.stamina=P.cap+=40}],
 ['aim','三連星','一度に3発を放つ',()=>P.count=3],
 ['heart','命の雫','撃破時の回復量 ＋8',()=>P.drain+=8],
 ['bolt','雷雲','衝撃波の待ち時間を半減',()=>{P.novaMax/=2;P.nova=0}],
 ['wind','疾風','毎秒の連射数 ＋2、装弾数 ＋8',()=>{P.rate=1/(1/P.rate+2);P.ammo=P.mag+=8}]
]
let offers=[]
function choose(i){if(mode!=='perk'||!offers[i])return;earned.push(perks.indexOf(offers[i]));offers[i][3]();resume();notify(offers[i][1]+'　獲得！',1.4)}
function showPerks(){
 chord()
 let pool=perks.filter((p,i)=>(i!==3||P.count===1)&&(i!==5||P.novaMax>1)&&(i!==6||P.rate>.055))
 offers=[]
 for(let list of [[0,3,6],[1,4],[2,5]]){
 let options=list.map(i=>perks[i]).filter(x=>pool.includes(x))
 offers.push(options[floor(Math.random()*options.length)])}
 overlay('perk','AREA '+campNo(stage)+'  CLEAR','強化をひとつ選ぶ','<div id="choices">'+offers.map(([k,a,b],i)=>'<button class="card">'+icon(k)+a+'<p>'+b+'</p><kbd>'+(i+1)+'</kbd></button>').join('')+'</div><p>HPを30回復しました。次は '+arenas[stage+1].y+' m の '+zones[stage+1]+' を目指そう。</p>',50)
 ;[...$('choices').children].forEach((el,i)=>el.onclick=()=>choose(i))
}
campSave=readCamp()
showCamp()
$('continueCamp').onclick=continueCamp
function finish(win){
 const retry=!win&&campSave
 if(win)chord();else tone(270,56,.9,'triangle')
 let m=floor(elapsed/60),s=String(floor(elapsed%60)).padStart(2,'0')
 overlay(win?'won':'lost',win?'SUMMIT REACHED':'GAME OVER',win?'登頂成功！':'登山失敗','<p>'+zones[stage]+'　／　'+(round(P.high*10)/10)+' m<br>撃破 '+kills+' 体　／　タイム '+m+':'+s+'</p>'+(retry?button('retryCamp',campSave.altitude+' m から再開',true):'')+button('again',retry?'最初から':'もう一度登る',!retry)+button('quit','タイトルへ'))
 if(retry)$('retryCamp').onclick=continueCamp
 $('again').onclick=start;$('quit').onclick=home
}
$('start').onclick=start;$('guide').onclick=()=>guide('home');$('helpkey').onclick=pause
addEventListener('keydown',e=>{
 if(e.repeat)return
 let k=e.code
 if(mode==='atlas'){if(k==='KeyM'||k==='Escape'||k==='KeyP')resume();return}
 if(mode==='film'){if(k==='Escape'||k==='Enter'||k==='Space'){e.preventDefault();endFilm()}return}
 if(mode==='menu'){if(!$('modal').hidden){if(k==='Escape')home()}else if(k==='Enter'&&document.activeElement===document.body)campSave?continueCamp():start();return}
 if(mode==='perk'){if(k.startsWith('Digit'))choose(+k.slice(5)-1);return}
 if(mode==='paused'){if(k==='Escape'||k==='KeyP')resume();return}
 if(mode==='guide'){if(k==='Escape')pause();return}
 if(mode!=='play')return
 keys[k]=true
 if(k==='KeyP'||k==='Escape')pause()
 if(k==='KeyM'){mapView();return}
 if(k==='KeyV'){showFPS=!showFPS;displayFPS();saveGraphics()}
 if(k==='KeyQ')nova()
 if(k==='KeyE')grapple()
 if(k==='Space')readyToJump=true
 if(k==='KeyR')reload()
 if(k==='ShiftLeft'||k==='ShiftRight')P.quick=true
 if(k==='Space')e.preventDefault()
})
addEventListener('keyup',e=>keys[e.code]=false)
addEventListener('blur',()=>{if(mode==='play')pause()})
document.addEventListener('pointerlockchange',()=>{if(document.pointerLockElement)fallback=false;else if(mode==='play'&&!touch)pause()})
document.addEventListener('pointerlockerror',()=>fallback=true)
function look(x,y,k=.00235){yaw-=x*k*sensitivity;pitch=lim(pitch-y*k*sensitivity,-1.38,1.38)}
addEventListener('mousemove',e=>{if(mode==='play'&&!touch&&(document.pointerLockElement||e.buttons))look(e.movementX,e.movementY)})
$('world').addEventListener('mousedown',e=>{if(!touch&&mode==='play'&&e.button===2)grapple();if(!touch&&mode==='play'&&e.button===0){if(!document.pointerLockElement)lock();held=true;if(P.cd<=0)shoot()}})
addEventListener('mouseup',()=>{if(!touch)held=false})
$('world').oncontextmenu=e=>e.preventDefault()
if(touch){
 let bind=(id,start,end,move)=>{let el=$(id);el.onpointerdown=e=>{e.preventDefault();el.setPointerCapture(e.pointerId);start(e)}
 el.onlostpointercapture=()=>end?.();el.onpointermove=e=>{if(el.hasPointerCapture(e.pointerId))move?.(e)}}
 let j=e=>{let r=$('stick').getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2,m=max(r.width*.31,hypot(x,y))
 joyX=x/m;joyY=y/m;$('stick').firstChild.style.transform='translate('+joyX*2.5+'rem,'+joyY*2.5+'rem)'}
 bind('stick',j,()=>{joyX=joyY=0;$('stick').firstChild.style.transform=''},j)
 bind('hook',grapple);bind('jump',()=>{readyToJump=true;keys.Space=true},()=>keys.Space=false);bind('nova',nova);bind('dash',()=>P.quick=true)
 let x,y,begin=e=>{x=e.clientX;y=e.clientY},drag=e=>{if(mode==='play')look(e.clientX-x,e.clientY-y,.005);begin(e)}
 bind('world',begin,null,drag);bind('fire',e=>{held=true;begin(e);shoot()},()=>held=false,drag)
}

// Realtime teaser. Uses isolated poses, no player, input, score or checkpoint changes.
let filmTime=0,filmScene=-1,filmNote=-1,filmFPS=false,filmShots=[],nextBolt=0
const filmCuts=[0,3.2,6.4,9.6,12.8,16,18.4]
function endFilm(){
 filmFPS=false;wipe();props.clear();filmShots.length=0
 $('movie').hidden=true;home();idle(0)
}
function playFilm(){
 resetInputs();audio();mode='film';filmTime=0;filmScene=-1;filmNote=-1
 $('menu').hidden=$('tools').hidden=true;$('movie').hidden=false;resize();cinema(0)
}
$('preview').onclick=playFilm;$('skip').onclick=endFilm
function cinema(dt){
 filmTime+=dt
 if(filmTime>=filmCuts.at(-1)){endFilm();return}
 let shot=filmCuts.findIndex(t=>t>filmTime)-1,t=filmTime-filmCuts[shot],u=t/(filmCuts[shot+1]-filmCuts[shot])
 let note=floor(filmTime/.2)
 if(note!==filmNote){
 filmNote=note
 let i=note%16,root=[146.83,116.54,130.81,146.83,98,146.83][shot]
 let n=root*[2,3,4,4.75,4,3,2.67,3][(note>>1)%8]
 if(i%2===0){
  tone(n,n*1.001,.74,'sine',.063);tone(n*2.003,n*2,.29,'sine',.02)
 }
 if(i%8===0){tone(root,root,1.82,'triangle',.078);tone(root*1.5,root*1.5,1.55,'sine',.051)}
 if(i%4===0||(shot>1&&i%8===3)){tone(135,38,.35,'sine',.19);rustle(730,70,.32,.28)}
 }
 let from=(a,b)=>V(...a).lerp(V(...b),u)
 let fly=(a,b,target,fov=56,roll=0)=>{
 camera.position.copy(from(a,b));camera.lookAt(...target);camera.rotateZ(roll)
 camera.fov=fov+max(0,1.38-camera.aspect)*25;camera.updateProjectionMatrix()
 }
 if(filmScene!==shot){
 filmScene=shot;wipe();props.clear();filmShots.length=0;nextBolt=0
 title.visible=shot===0||shot===5;level.visible=!title.visible
 filmFPS=shot===2||shot===3
 if(shot===1||shot===2){spawn(-3,2,0,0);spawn(3,2,-.7,0);spawn(0,3.7,-4.4,1)}
 if(shot===3)spawn(.5,35.83,arenas[1].back-2,1)
 if(shot===4){spawn(0,summit+3.4,arenas[lastCamp].z-4,2);spawn(-4.7,summit+2,arenas[lastCamp].z-2,0);spawn(4.7,summit+2,arenas[lastCamp].z-2,0)}
 if(shot===5)chord()
 else if(shot)rustle(3810,190,.53,.25)
 }
 $('curtain').style.opacity=lim(1-min(t,filmCuts[shot+1]-filmTime)*5.04,0,1)
 $('reel').style.width=100*filmTime/18.4+'%'
 $('filmLogo').hidden=shot!==5
 if(shot===0||shot===5){
 idle(dt);fly(shot===0?[4.12,-.72,-3.6]:[.32,.02,.1],shot===0?[1.4,.42,-.31]:[0,.2,-.5],shot===0?[3.4+2*u,.01+1.88*u,-10-4*u]:[6,1,-25],shot===0?52+6*u:50)
 }else if(shot===1){
 fly([-4.85,.71,5.5],[-1.2,2.67,3.41],[-2.2+1.25*u,2,-.6],59,-.08+.144*u)
 }else if(shot===2){
 fly([2.34,1.5,6.77],[-1.5,1.77,4.17],[-3+6*u,2.21+1.27*sin(PI*u),-.56],72)
 }else if(shot===3){
 fly([2.3,28.93,-84.8],[1.1,35.2,-86],[2.9-u*2.29,33.3+2.7*u,-89],71,.028*sin(t*6))
 }else{
 fly([2.55,summit+1.12,arenas[lastCamp].z+7.5],[-.45,summit+3.1,arenas[lastCamp].z+2.18],[0,summit+3.78,arenas[lastCamp].z-4],63-6*u,.048*cos(PI*u))
 }
 for(let [i,e] of enemies.entries()){
 let q=t*2.4+i*2.7,g=e.g
 g.position.copy(e.o).add(V(sin(q)*.59,cos(q)*.31,u*(i===0?1.2:.7)))
 g.lookAt(camera.position);g.rotation.z=.109*sin(q);e.cd=.77-(t+i*.26)%.94
 animatePet(e,t);e.charge.scale.setScalar(max(.001,.39-e.cd)*.383)
 e.shadow.position.set(g.position.x,shot===4?summit+.09:shot===3?33.08:.088,g.position.z);e.shadow.scale.set(2.6,2.6,1)
 }
 if(filmFPS){
 eye.aspect=camera.aspect;eye.updateProjectionMatrix();let climbing=shot===3&&u<.81
 tool.position.set(.395,climbing?-.41:-.333+.012*sin(t*10),-.88)
 tool.rotation.set(.082,.18,-.1,'YXZ');tool.scale.setScalar(.85)
 arm.position.copy(tool.position).add(V(.014,-.192,.212))
 grip.position.set(climbing?-.31:.25,climbing?-.097+.183*sin(t*7):-.51,climbing?-.62:-.93)
 grip.rotation.set(climbing?.48:0,climbing?.25:-.56,climbing?-.35:.9)
 spark.visible=false
 }
 if(shot>0&&shot<5&&t>nextBolt){
 let n=shot===2?(u<.32?0:u<.65?2:1):0,source=enemies[n].g.position.clone(),target=camera.position.clone().add(V(1.14*sin(t*4),-.21,0))
 if(shot===2||shot===3&&u>.79){
 let s=V(.24,-.23,-1.72).applyQuaternion(camera.quaternion).add(camera.position)
 let ray=rod(props,ice,s,source,.016,.007,6,false)
 filmShots.push({m:ray,v:V(),life:.087})
 shotSound();nextBolt=t+.247
 }else if(shot!==3||u>.56){
 let m=group(props,...source.toArray());energy(m,0,0,0,.17);let v=target.sub(source).multiplyScalar(1.18)
 filmShots.push({m,v,life:.91});nextBolt=t+.734
 sfx('bolt',.31,.9)
 }
 }
 for(let i=filmShots.length-1;i>=0;i--){
 let o=filmShots[i];o.m.position.addScaledVector(o.v,dt);o.life-=dt
 if(o.life<0){props.remove(o.m);filmShots.splice(i,1)}
 }
}

const lanes=['#63ecad','#ffd365','#c3a0ff','#60ddff','#ff90a7']
let waypoint=null
const bearing=document.createElement('div')
bearing.id='bearing';$('hud').append(bearing)
function updateBearing(guide){
 const dest=waypoint||(guide?.needsHook?guide.next:null)
 const hidden=!dest||sector()===lastCamp||!!climb||!!flight||enemies.some(e=>e.type===2)
 if(bearing.hidden!==hidden)bearing.hidden=hidden
 if(hidden)return
 const v=dest.hook.clone().sub(camera.position)
 const heading=Math.atan2(-v.x,-v.z)-yaw
 const arrow=Math.atan2(-sin(heading),cos(heading))
 const dy=dest.y-P.pos.y
 const label=waypoint?'◆ '+trailNames[dest.route]:dy< -2?'下り '+(-dy).toFixed(1)+' m':dy>8?'急登 ＋'+dy.toFixed(1)+' m':'次の輪'
 const color=waypoint?'#ffefb0':dest.relay?'#ffd15c':'#71fff8'
 const dist=Math.ceil(v.length())
 bearing.style.color=color
 const txt='<span style="transform:rotate('+Math.round(arrow*180/PI)+'deg)">↑</span>'+label+'　直線 '+dist+' m'
 if(txt!==bearing.last)bearing.innerHTML=bearing.last=txt
}

function mapView(){
 if(mode!=='play')return
 const area=min(sector(),lastCamp-1),a=arenas[area],b=arenas[area+1],routes=bundles[area]
 const tiles=[a,b,...crossings.filter(p=>p.stage===area+1),...routes.flat()]
 const mountainPaths=ridges.filter(r=>r.stage===area+1&&r.points.length>1)
 const bounds=[...tiles,...mountainPaths.flatMap(r=>r.points.map(v=>({x:v.x,w:r.width,back:v.z-r.width/2,front:v.z+r.width/2})))]
 const colors=lanes
 const ink=p=>p.ridge?'#f5ce92':p.arena?'#a0b9d3':p.bridge?'#cdb796':colors[p.route]
 const title=p=>p.ridge?'山道':p.arena?zones[p.stage]:p.bridge?'吊り橋':trailNames[p.route]
 const height=p=>String(+(p.ridge?P.pos.y:p.y).toFixed(1))
 const extent=max(...bounds.map(p=>abs(p.x)+p.w/2),abs(P.pos.x))+3
 const top=min(...bounds.map(p=>p.back),P.pos.z)-3
 const x=v=>5*(extent+v),z=v=>5*(v-top)
 const W=x(extent),H=z(max(...bounds.map(p=>p.front),P.pos.z)+3)
 const text=(X,Y,t,col,size)=>`<text x="${X}" y="${Y}" text-anchor="middle" dominant-baseline="central" font-size="${size}" fill="${col}">${t}</text>`
 let svg=`<svg id="atlas" viewBox="0 0 ${W} ${H}" role="group" aria-label="登山ルート。足場を選ぶと詳細を表示"><defs>
 <pattern id="mapDots" width="25" height="25" patternUnits="userSpaceOnUse"><path d="M0 25V0H25" stroke="#98cefe24" stroke-width="1"/></pattern>
 <g id="mapHeal"><path fill="#69ffc3" d="M-3 -8H3V-3H8V3H3V8H-3V3H-8V-3H-3Z"/></g>
 <g id="mapPower"><path fill="#e0b3ff" d="M-1 -9H7L1 -1H7L-6 10L-2 2H-8Z"/></g>
 </defs><rect width="100%" height="100%" fill="url(#mapDots)"/>`
 for(const r of mountainPaths){
  const d='M'+r.points.map(v=>x(v.x)+' '+z(v.z)).join('L'),w=r.width*5
  svg+=`<g fill="none" stroke-linecap="round" stroke-linejoin="round">
   <path d="${d}" stroke="#513d2c" stroke-width="${w+2}"/>
   <path d="${d}" stroke="${standing?.ridge===r?'#bf8e54':'#906d49'}" stroke-width="${w}"/>
   <path d="${d}" stroke="#f5ce92" stroke-width="2"/></g>`
 }
 // Draw threads underneath opaque platforms so only the spans across open air remain.
 for(const route of routes){
  for(let i=0;i<route.length;i++){
   const p=route[i],q=p.next
   const line=(u,v,t,h,dashed)=>`<path d="M${x(u)} ${z(v)}L${x(t)} ${z(h)}" stroke="${dashed?'#79faff':ink(p)}" stroke-opacity="${dashed?.94:.63}" stroke-width="3" ${dashed?'stroke-dasharray="5 7"':''}/>`
   if(i===0)svg+=line(lim(p.x,-a.w/2+2,a.w/2-2),lim(p.z,a.back+2,a.front-2),p.x,p.z,!!p.outer)
   if(q)svg+=line(p.x,p.z,q.arena?lim(p.x,-q.w/2+2,q.w/2-2):q.x,q.z,p.needsHook)
  }
 }
 // On compact screens show heights in the inspector instead of tiny labels.
 const compact=min(innerWidth,innerHeight)<500
 const hooks=tiles.filter(p=>p.hook)
 let symbols=''
 tiles.forEach((p,i)=>{
  const col=ink(p),cx=x(p.x),cy=z(p.z),w=p.w*5,h=p.d*5
  const id='tile'+i,label=title(p)+'　'+height(p)+' m'
  svg+=`<g id="${id}" data-tile="${i}" class="mapTile" role="button" tabindex="0" aria-label="${label}" style="color:${col}">
   <rect x="${cx-w/2}" y="${cy-h/2}" width="${w}" height="${h}" fill="#0e2037" rx="4"/>
   <rect class="pad" x="${cx-w/2+1}" y="${cy-h/2+1}" width="${w-2}" height="${h-2}" fill="currentColor" stroke="currentColor" stroke-width="1.5" rx="4"/>`
  if(p.arena)svg+=text(cx,cy-37,label,'#fff1b6',compact?19:16)
  else if(!p.bridge){
   const hx=x(p.hook.x),hy=z(p.hook.z)
   const gift=p.gift&&!p.taken
   if(gift){
    const side=p.outer||hx<=cx?1:-1
    symbols+=`<g transform="translate(${cx+side*(w/2-3)} ${cy-h/2+3})"><circle r="11" fill="#071628" stroke="${col}" stroke-width="1.5"/><use href="${p.gift==='hp'?'#mapHeal':'#mapPower'}"/></g>`
   }
   if(p.life){
    symbols+='<g transform="translate('+(cx-w/2+2)+' '+(cy-h/2+1)+')"><rect x="-7" y="-7" width="14" height="14" transform="rotate(45)" fill="#fe943d"/>'+text(0,0,p.gone?'×':'!','#0a1932',15)+'</g>'
   }
   if(!compact&&!gift){
    const value=height(p),size=min(15,(w-4)/(value.length*.6))
    const free=Y=>hooks.every(t=>abs(x(t.hook.x)-cx)>size*value.length*.3+10||
     abs(z(t.hook.z)-Y)>size*.5+(t.relay?10:7))
    const ty=[cy,cy-4,cy+4,cy-8,cy+8].find(Y=>abs(Y-cy)+size*.5<h*.5&&free(Y))
    if(ty!=null)svg+=text(cx,ty,value,col,size)
   }
   symbols+=`<g transform="translate(${hx} ${hy})"><circle r="${p.relay?8:5.5}" fill="#0e1f33" stroke="${p.relay?'#ffae4f':'#67f5ff'}" stroke-width="${p.relay?4:2.5}"/><circle r="2" fill="#bdffff"/></g>`
  }
  svg+='</g>'
 })
 svg+='<g pointer-events="none">'
 for(const w of walls)if(w.max.z<=a.front&&w.min.z>=b.back)svg+=`<rect x="${x(w.min.x)}" y="${z(w.min.z)}" width="${(w.max.x-w.min.x)*5}" height="${(w.max.z-w.min.z)*5}" fill="#99b5d14d" rx="2"/>`
 svg+=symbols
 for(const e of enemies)svg+=`<circle cx="${x(e.g.position.x)}" cy="${z(e.g.position.z)}" r="${e.type===2?10:6}" fill="#ff6249" stroke="#45131a" stroke-width="2"/>`
 svg+=`<g transform="translate(${x(P.pos.x)} ${z(P.pos.z)}) rotate(${-yaw*180/PI})"><circle fill="#66f5eb4d" r="20" stroke="#afffff9e" stroke-width="1.5"/><path stroke="#0b3343" stroke-width="2.5" fill="white" d="M0 -17L12 12 0 6 -12 12Z"/></g></g></svg>`
 const trails=[3,0,1,2,4].filter(i=>routes[i]?.length).map(i=>
   `<button data-route="${i}" style="--ink:${colors[i]}"><strong>${trailNames[i]}</strong><span>${['','','','西　','東　'][i]}${routes[i].length} 段</span></button>`).join('')
 const info=`<div class="mapInfo">
  <div id="mapSpot" aria-live="polite"></div>
  <div class="trailKey">${trails}</div>
  <div class="mapMarks"><span>▲ 現在地</span><span style="color:#ff8772">● 敵</span><span style="color:#75fafe">┄ 谷越え</span><span style="color:#f5ce92">━ 山道</span><span style="color:#69ffc3">✚ 回復</span><span style="color:#dfbcff">ϟ 攻撃強化</span><span style="color:#ffbe72">◎ 鉤回復</span></div>
  <p>${sector()===lastCamp?'山頂では広場の地面や岩にも鉤を打てます。':'23 m以内の壁や足場を狙い、'+(touch?'「風の鉤」':'E または右クリック')+' で移動。'+(area?'オレンジの「!」は乗ると崩れる薄氷です。':'金色の輪では、すぐ次の鉤を使えます。')}</p>
  ${button('leaveMap','ゲームに戻る',true)}
 </div>`
 overlay('atlas','TRAIL MAP　/　'+campNo(area)+'　・　'+a.y+' → '+b.y+' m','登山マップ','<div class="mapGrid">'+svg+info+'</div>',61)
 const buttons=$('panel').querySelectorAll('[data-route]')
 const focus=(p,mark=true)=>{
  if(mark)waypoint=sector()<lastCamp&&p.hook&&p!==standing&&p!==waypoint?p:null
  const node=$('mapSpot')
  node.style.setProperty('--ink',ink(p))
  const gift=p.life?(p.gone?'復元中':p.life+'秒で崩落'):p.gift&&!p.taken?(p.gift==='hp'?'HP＋30':'攻撃力＋35%'):''
  const note=p.ridge||p.arena||p.bridge?'足場を選択して目的地を設定':[
   p===standing&&ground?'現在地':(waypoint===p?'◆ 目的地 ':'輪まで直線 ')+Math.ceil(camera.position.distanceTo(p.hook))+' m',
   gift||(p.next?.y<p.y?'次は下り':p.next?.y-p.y>8?'次は急登':p.relay?'鉤を即回復':p.needsHook?'次は谷越え':'')
  ].filter(Boolean).join('　')
  node.innerHTML=`<div><strong>${title(p)}</strong><b>${height(p)} m</b></div><small>${note}</small>`
  for(const [i,t] of tiles.entries())$('tile'+i).setAttribute('aria-pressed',String(t===p))
  for(const btn of buttons)btn.setAttribute('aria-pressed',String(+btn.dataset.route===p.route))
 }
 for(const btn of buttons)btn.onclick=()=>focus(routes[+btn.dataset.route].reduce((near,p)=>
  camera.position.distanceToSquared(p.hook)<camera.position.distanceToSquared(near.hook)?p:near))
 $('atlas').onclick=e=>{
  const t=e.target.closest('[data-tile]')
  if(t)focus(tiles[+t.dataset.tile])
 }
 $('atlas').onkeydown=e=>{
  if(e.target.dataset.tile&&(e.key==='Enter'||e.key===' ')){
   e.preventDefault()
   focus(tiles[+e.target.dataset.tile])
  }
 }
 focus(standing?.ridge&&ground?standing:waypoint||(tiles.includes(standing)?standing:arenas[sector()]),false)
 $('leaveMap').onclick=resume
}
$('routeMap').innerHTML=icon('map')+' 地図'+(touch?'':' <kbd>M</kbd>')
$('routeMap').onclick=mapView
function routeHud(){
 let v=P.pos,space=touch?'跳・登':'Space',hotkey=touch?'風の鉤':'E',hint=''
 let guide=ground&&standing&&!standing.arena&&!standing.bridge?standing:null
 updateBearing(guide)
 const plan=grapplePlan()
 let pick=grappleTarget=plan?.p
 if(!plan&&!marker.hidden)marker.hidden=true
 let help=touch?'風の鉤':'E / 右クリック'
 if(plan){
  const d=Math.ceil(camera.position.distanceTo(plan.tip))
  const wait=P.hook>0&&!canChain(),golden=!plan.free&&pick.relay
  const action=pick.life?'！薄氷':plan.hang?'壁つかみ':plan.free?'移動':golden?'連結':''
  marker.classList.toggle('surface',!!plan.free)
  marker.style.color=wait?'#cfd7e4':golden?'#ffd55c':'#70fff4'
  const label='<i></i><span>'+(wait?P.hook.toFixed(1)+' s':hotkey+' '+action+' '+d+' m')+'</span>'
  if(marker.last!==label)marker.innerHTML=marker.last=label
  project(marker,plan.tip)
 }
 const current=sector()
 let area=guide?trailNames[guide.route]:standing?.ridge?'山道':standing?.bridge?'吊り橋':zones[current]
 let c=guide?lanes[guide.route]:'#ffda69'
 let left=enemies.length
 const bossFight=enemies.some(e=>e.type===2)
 let goal=current<stage?'通過済みの区間':current===lastCamp?'頂の敵を倒す':bossFight?'山の主を倒す':left?'戦いながら登る':arenas[current+1].y+' m を目指す'
 html('objective','<strong style="color:'+c+'">'+campNo(current)+'　/　'+area+'</strong>'+goal+(left?'　敵 '+left+' 体':'')+(P.power>0?'<small>攻撃力 ＋35%　'+Math.ceil(P.power)+'s</small>':''))
 const skill=(name,cd,symbol,key)=>'<b class="'+(cd>0?'cool':'')+'">'+icon(symbol)+(cd>0?cd.toFixed(1)+' s':name)+(touch?'':' <kbd>'+key+'</kbd>')+'</b>'
 html('skill',skill('回避',P.cool,'wind','Shift')+skill('風の鉤',canChain()?0:P.hook,'hook','E')+skill('衝撃波',P.nova,'bolt','Q'))
 if(touch){
 $('hook').hidden=false
 $('hook').classList.toggle('locked',!!pick&&(P.hook<=0||!!canChain()))
 html('hook',P.hook>0&&!canChain()?P.hook.toFixed(1)+'s':'風の鉤')
 }
 const breaking=ground&&guide?.life&&guide.timer>0
 $('hint').classList.toggle('fracture',!!breaking)
 if(breaking){
  $('hint').style.setProperty('--iceleft',100*guide.timer/guide.life+'%')
  hint='！ 薄氷が崩れる　'+guide.timer.toFixed(1)+' 秒　／　'+(touch?'次の足場へ':'次の足場へ <kbd>E</kbd>')
 }
 else if(gripHold)hint='<kbd>'+space+'</kbd> 長押しで登る　<kbd>'+(touch?'回避':'Shift')+'</kbd> 壁を蹴る'
 else if(flight)hint=canChain()&&pick?'<kbd>'+help+'</kbd>　空中で次の位置へ':''
 else if(climb)hint='<div id="climbMeter"><span>登り切るまで　'+max(0,climb.y-P.pos.y).toFixed(1)+' m</span><div class="bar"><i style="background:#6fffe3;width:'+floor(100*P.stamina/P.cap)+'%"></i></div></div>'
 else if(near)hint=P.stamina<(near.y-P.pos.y)/3.55*42+1?'足場でスタミナを回復しよう':'<kbd>'+space+'</kbd>　長押しで壁を登る'
 else if(!ground&&P.air)hint='<kbd>'+space+'</kbd>　もう一度押して二段ジャンプ'
 else if(standing?.ridge)hint='山道　赤白の杭を目印に歩いて渡れる'
 else if(guide?.next.arena)hint='山頂方向の広場へ進もう'
 else if(guide?.gift&&!guide.taken)hint=guide.gift==='hp'?'緑の泉で体力を回復':'紫の結晶で攻撃力アップ'
 else if(waypoint&&pick===waypoint)hint='<kbd>'+help+'</kbd>　目的地へ'
 else if(guide?.needsHook){
  const next=guide.next
  const d=camera.position.distanceTo(next.hook)
  if(next.y<guide.y&&pick!==next)hint='崖の縁から下の足場を狙おう'
  else if(!pick&&next.y-guide.y>8)hint='急な岩壁　上端か金色の輪に <kbd>'+help+'</kbd>'
  else hint=pick?'<kbd>'+help+'</kbd>　'+(plan.free?(plan.hang?'壁につかまる':'狙った地点へ'):pick.relay?'金色の輪で鉤をすぐ回復':'風の鉤で移動'):d>reachLimit?'矢印の方向へ　縁から輪を狙おう':'輪に照準を合わせて <kbd>'+help+'</kbd>'
 }
 else if(stage===0&&elapsed<5&&!cleared)hint=touch?'右側をドラッグで照準　射撃を長押し':'<kbd>W A S D</kbd>　移動　　 <kbd>左クリック</kbd>　連射'
 else if(standing?.arena&&current<lastCamp&&!bossFight&&(cleared||current<stage))hint=abs(P.pos.x)>11&&pick?.outer?'<kbd>'+help+'</kbd>　'+trailNames[pick.route]+'へ':(touch?'地図':'<kbd>M</kbd> 地図')+'で目的地を選択　／　左右の輪で外周へ'
 else if(checkpoint===0&&elapsed<19)hint='壁や足場を狙って <kbd>'+help+'</kbd>　または壁の前で <kbd>'+space+'</kbd> 長押し'
 else if(guide?.lane===1&&!pick)hint='離れた岩塔へは <kbd>'+help+'</kbd> で移動'
 else if(plan?.free&&(cleared||current<stage))hint=plan.hang?'壁につかまり、<kbd>'+space+'</kbd> 長押しで登る':'狙った地点へ <kbd>'+help+'</kbd>'
 else if(pick?.relay)hint='<kbd>'+help+'</kbd>　金色の輪で連続移動'
 if(!breaking&&!climb&&!near&&left&&!cleared&&!document.pointerLockElement&&!touch&&mode==='play'&&fallback)hint='ドラッグで視点移動　／　F で射撃'
 html('hint',hint)
}
