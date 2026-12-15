// Flowing background (Stone). A small fluid simulation drawn behind the page;
// moving the cursor or a finger stirs it. Settings: colours, strength, speed.
{
const O = window.FLOW_OPTS || {colors:['#e4e0d9','#d6d0c6','#f1eee9','#b3ab9e'], strength:0.35, speed:0.15};
O.strength = O.strength ?? 1; O.speed = O.speed ?? 1;
const cv = document.getElementById('flow');
const ctx = {alpha:false,antialias:false,depth:false,stencil:false};
let gl = cv.getContext('webgl2',ctx); const g2 = !!gl;
if(!gl) gl = cv.getContext('webgl',ctx);
const fail = () => { cv.style.background = O.colors[0]; };
let HF, IF, F;
if(gl){
  if(g2){ gl.getExtension('EXT_color_buffer_float'); HF = gl.HALF_FLOAT; IF = gl.RGBA16F; F = gl.RGBA; }
  else { const e = gl.getExtension('OES_texture_half_float'); gl.getExtension('OES_texture_half_float_linear'); HF = e && e.HALF_FLOAT_OES; IF = gl.RGBA; F = gl.RGBA; }
}
if(!gl || !HF){ fail(); } else {
const VS = `precision highp float;attribute vec2 p;uniform vec2 tx;varying vec2 vUv,vL,vR,vT,vB;
void main(){vUv=p*.5+.5;vL=vUv-vec2(tx.x,0.);vR=vUv+vec2(tx.x,0.);vT=vUv+vec2(0.,tx.y);vB=vUv-vec2(0.,tx.y);gl_Position=vec4(p,0.,1.);}`;
const H = `precision highp float;precision mediump sampler2D;varying vec2 vUv,vL,vR,vT,vB;uniform vec2 tx;`;
const S = {
 spl:`uniform sampler2D T;uniform float ar,rad;uniform vec3 col;uniform vec2 pt;
 void main(){vec2 d=vUv-pt;d.x*=ar;gl_FragColor=vec4(texture2D(T,vUv).xyz+exp(-dot(d,d)/rad)*col,1.);}`,
 adv:`uniform sampler2D V,Q;uniform float dt,dis;
 void main(){vec2 c=vUv-dt*texture2D(V,vUv).xy*tx;gl_FragColor=texture2D(Q,c)/(1.+dis*dt);}`,
 crl:`uniform sampler2D V;void main(){float L=texture2D(V,vL).y,R=texture2D(V,vR).y,T=texture2D(V,vT).x,B=texture2D(V,vB).x;gl_FragColor=vec4(.5*(R-L-T+B),0.,0.,1.);}`,
 vrt:`uniform sampler2D V,C;uniform float cu,dt;
 void main(){float L=texture2D(C,vL).x,R=texture2D(C,vR).x,T=texture2D(C,vT).x,B=texture2D(C,vB).x,M=texture2D(C,vUv).x;
 vec2 f=.5*vec2(abs(T)-abs(B),abs(R)-abs(L));f/=length(f)+.0001;f*=cu*M;f.y*=-1.;
 gl_FragColor=vec4(clamp(texture2D(V,vUv).xy+f*dt,-1000.,1000.),0.,1.);}`,
 div:`uniform sampler2D V;void main(){float L=texture2D(V,vL).x,R=texture2D(V,vR).x,T=texture2D(V,vT).y,B=texture2D(V,vB).y;vec2 C=texture2D(V,vUv).xy;
 if(vL.x<0.)L=-C.x;if(vR.x>1.)R=-C.x;if(vT.y>1.)T=-C.y;if(vB.y<0.)B=-C.y;gl_FragColor=vec4(.5*(R-L+T-B),0.,0.,1.);}`,
 clr:`uniform sampler2D T;uniform float k;void main(){gl_FragColor=k*texture2D(T,vUv);}`,
 prs:`uniform sampler2D P,D;void main(){float L=texture2D(P,vL).x,R=texture2D(P,vR).x,T=texture2D(P,vT).x,B=texture2D(P,vB).x;gl_FragColor=vec4((L+R+B+T-texture2D(D,vUv).x)*.25,0.,0.,1.);}`,
 grd:`uniform sampler2D P,V;void main(){float L=texture2D(P,vL).x,R=texture2D(P,vR).x,T=texture2D(P,vT).x,B=texture2D(P,vB).x;gl_FragColor=vec4(texture2D(V,vUv).xy-vec2(R-L,T-B),0.,1.);}`,
 out:`uniform sampler2D V,Q;uniform vec3 c0,c1,c2,c3;uniform float t,ar;
 float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
 float fb(vec2 p){return .55*n(p)+.3*n(p*2.1+3.)+.15*n(p*4.3+7.);}
 void main(){vec2 v=texture2D(V,vUv).xy;vec3 d=texture2D(Q,vUv).rgb;
 vec2 q=vec2(vUv.x*ar,vUv.y)*1.1-v*.0007;
 float a=fb(q+vec2(t*.02,-t*.015));float b=fb(q*1.3+vec2(4.,1.)-t*.018+a*.8);
 vec3 col=mix(c0,c1,smoothstep(.3,.8,b));col=mix(col,c2,smoothstep(.45,.85,a)*.7);
 col=mix(col,c2,clamp(d.g,0.,1.)*.55);col=mix(col,c3,clamp(d.r,0.,1.)*.3);
 col+=(h(gl_FragCoord.xy+fract(t))-.5)*.012;gl_FragColor=vec4(col,1.);}`
};
const sh=(t,s)=>{const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);return o};
const vso=sh(gl.VERTEX_SHADER,VS);
const P={};
for(const k in S){const p=gl.createProgram();gl.attachShader(p,vso);gl.attachShader(p,sh(gl.FRAGMENT_SHADER,H+S[k]));gl.bindAttribLocation(p,0,'p');gl.linkProgram(p);
 const u={};const c=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);for(let i=0;i<c;i++){const nm=gl.getActiveUniform(p,i).name;u[nm]=gl.getUniformLocation(p,nm)}P[k]={p,u}}
gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
let ok=true;
const tex=(w,h)=>{const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 gl.texImage2D(gl.TEXTURE_2D,0,IF,w,h,0,F,HF,null);
 const f=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);
 if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)ok=false;
 gl.viewport(0,0,w,h);gl.clearColor(0,0,0,1);gl.clear(gl.COLOR_BUFFER_BIT);return {t,f,w,h}};
const dbl=(w,h)=>{const o={r:tex(w,h),w:tex(w,h),tx:[1/w,1/h],swap(){const x=o.r;o.r=o.w;o.w=x}};return o};
const ar0=innerWidth/innerHeight;
const res=s=>ar0>1?[Math.round(s*ar0),s]:[s,Math.round(s/ar0)];
const [sw,shh]=res(128),[dw,dh]=res(512);
const vel=dbl(sw,shh),dye=dbl(dw,dh),prs=dbl(sw,shh),dv=tex(sw,shh),cu=tex(sw,shh);
if(!ok){fail();} else {
let cur;
const use=k=>{cur=P[k];gl.useProgram(cur.p);return cur.u};
const bind=(n,t,i)=>{gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,t);gl.uniform1i(cur.u[n],i)};
const blit=o=>{if(o){gl.bindFramebuffer(gl.FRAMEBUFFER,o.f);gl.viewport(0,0,o.w,o.h)}else{gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,cv.width,cv.height)}gl.drawArrays(gl.TRIANGLES,0,3)};
const hex=x=>[1,3,5].map(i=>parseInt(x.slice(i,i+2),16)/255);
const dpr=Math.min(devicePixelRatio||1,1.5);
const size=()=>{cv.width=innerWidth*dpr;cv.height=innerHeight*dpr};size();addEventListener('resize',size);
const q=[];let last=null;
const move=(x,y)=>{const nx=x/innerWidth,ny=1-y/innerHeight;if(last)q.push([nx,ny,nx-last[0],ny-last[1]]);last=[nx,ny]};
addEventListener('pointermove',e=>{if(e.pointerType!=='touch')move(e.clientX,e.clientY)},{passive:true});
addEventListener('touchstart',e=>{last=null;const t=e.touches[0];move(t.clientX,t.clientY)},{passive:true});
addEventListener('touchmove',e=>{const t=e.touches[0];move(t.clientX,t.clientY)},{passive:true});
const still=matchMedia('(prefers-reduced-motion: reduce)').matches;
const splat=(x,y,dx,dy)=>{const ar=cv.width/cv.height,s=O.strength;
 let u=use('spl');gl.uniform1f(u.ar,ar);gl.uniform2f(u.pt,x,y);gl.uniform1f(u.rad,.0035*(ar>1?ar:1));
 bind('T',vel.r.t,0);gl.uniform3f(u.col,dx*2800*s,dy*2800*s,0);blit(vel.w);vel.swap();
 const a=Math.min(Math.hypot(dx,dy)*22,.35)*s;bind('T',dye.r.t,0);gl.uniform3f(u.col,a*.6,a,0);blit(dye.w);dye.swap()};
const step=dt=>{let u;
 u=use('crl');gl.uniform2fv(u.tx,vel.tx);bind('V',vel.r.t,0);blit(cu);
 u=use('vrt');gl.uniform2fv(u.tx,vel.tx);bind('V',vel.r.t,0);bind('C',cu.t,1);gl.uniform1f(u.cu,14);gl.uniform1f(u.dt,dt);blit(vel.w);vel.swap();
 u=use('div');gl.uniform2fv(u.tx,vel.tx);bind('V',vel.r.t,0);blit(dv);
 u=use('clr');bind('T',prs.r.t,0);gl.uniform1f(u.k,.8);blit(prs.w);prs.swap();
 u=use('prs');gl.uniform2fv(u.tx,vel.tx);bind('D',dv.t,1);for(let i=0;i<20;i++){bind('P',prs.r.t,0);blit(prs.w);prs.swap()}
 u=use('grd');gl.uniform2fv(u.tx,vel.tx);bind('P',prs.r.t,0);bind('V',vel.r.t,1);blit(vel.w);vel.swap();
 u=use('adv');gl.uniform2fv(u.tx,vel.tx);gl.uniform1f(u.dt,dt);bind('V',vel.r.t,0);bind('Q',vel.r.t,0);gl.uniform1f(u.dis,.35);blit(vel.w);vel.swap();
 bind('V',vel.r.t,0);bind('Q',dye.r.t,1);gl.uniform1f(u.dis,.6);blit(dye.w);dye.swap()};
let time=0,prev=performance.now();
const loop=now=>{const dt=Math.min((now-prev)/1000,1/60);prev=now;
 if(!still){time+=dt*O.speed;while(q.length){const m=q.shift();splat(...m)}step(dt)}else q.length=0;
 const u=use('out');bind('V',vel.r.t,0);bind('Q',dye.r.t,1);gl.uniform1f(u.t,time);gl.uniform1f(u.ar,cv.width/cv.height);
 O.colors.forEach((c,i)=>gl.uniform3fv(u['c'+i],hex(c)));blit(null);requestAnimationFrame(loop)};
requestAnimationFrame(loop);
window.FLOW=O;
}
}
}
