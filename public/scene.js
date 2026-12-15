// Beyond Convention 2027 — WebGL scene.
//
// Three things are drawn here, all with plain WebGL 1 (no libraries):
//   1. The living background: a domain-warped fbm wash behind the whole page.
//      It drifts from a warm "ancient" palette to lime/violet "new" as you
//      scroll (and as you switch to Day 2), and fades to the page colour past
//      the hero.
//   2. The forest: a raymarched mushroom forest in the style of a botanical
//      atlas, fixed behind the whole page. It is thick on the hero, thins as
//      you read, and is a full jungle again at the footer. Scrolling down
//      fades old clumps and sprouts new ones (scrolling up changes nothing).
//      The hero and the footer are "alive" (sway, glow, slow self-renewal);
//      in between it only redraws when something changes. The cursor walks
//      through it near the screen edges (?pan=follow|look to try others);
//      on touch it drifts very slowly, and a sideways swipe on the hero/footer walks.
//      By day, past the hero, it sits under an even veil so text reads.
//   3. Pillar specimens: one mushroom per pillar card, rendered once to an
//      offscreen context and copied into each card's 2D canvas.
//
// Quality adapts: low-power devices get a still forest, and the live forest
// drops resolution / detail if frames are slow. Reduced-motion users get stills.
//
// API (used by main.js):  window.PsyconScene.init({...}) → tier
//                          .setTheme(night) .setDay(n) .setCards(canvases)

(function () {
  "use strict";

  const VS = "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}";

  const PRECISION = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
`;

  const NOISE = `
float h1(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1.,0.)),f.x),mix(h1(i+vec2(0.,1.)),h1(i+vec2(1.,1.)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return s;}
`;

  // Uniforms: R res, T time, NT night 0..1, SC scrollY, HH hero height,
  // CH canvas height, DH document height, BI day bias, M pointer.
  const BG = PRECISION + `uniform vec2 R;uniform float T,NT,SC,HH,CH,DH,BI;uniform vec2 M;
` + NOISE + `
void main(){
 vec2 uv=gl_FragCoord.xy/R;
 float py=SC+(1.-uv.y)*CH;
 float era=clamp(py/DH*1.15-.05+BI,0.,1.);
 float wash=smoothstep(HH*.75,HH*1.6,py);
 vec2 p=vec2(uv.x*R.x/R.y,uv.y-SC/CH*.3)*1.1;
 float t=T*.035;
 vec2 q=vec2(fbm(p+vec2(0.,t)),fbm(p+vec2(5.2,1.3)-t));
 vec2 w=vec2(fbm(p+1.8*q+vec2(1.7,9.2)+M*.3),fbm(p+1.8*q+vec2(8.3,2.8)));
 float f=fbm(p+1.6*w);
 vec3 c1=mix(vec3(1.,.6,.28),vec3(.76,.95,.22),era);
 vec3 c2=mix(vec3(.36,.28,.8),vec3(.5,.38,1.),era);
 vec3 c3=mix(vec3(.98,.8,.42),vec3(1.,.55,.8),era);
 vec3 col=mix(c2,c1,smoothstep(.28,.75,f));
 col=mix(col,c3,smoothstep(.4,.8,w.x)*.7);
 col=mix(col,c1,smoothstep(.55,.85,q.y)*.5);
 col=mix(col,vec3(dot(col,vec3(.299,.587,.114))),.22);
 float glo=smoothstep(.55,.9,f)*(.6+.4*sin(T*.3));
 vec3 L=mix(col,vec3(1.),.42)+glo*.06;
 L=mix(L,vec3(.97,.957,.933),wash*.7);
 vec3 D=col*(.1+.38*f*f)+glo*c1*.18;
 D=mix(D,vec3(.043,.039,.063),wash*.55);
 gl_FragColor=vec4(mix(L,D,NT),1.);
}`;

  // Uniforms: ER era, PU tap pulse, MODE 0 forest / 1 single specimen,
  // LQ low quality, SID specimen seed, SP specimen shape (cap type, palette,
  // spots, count).
  const HERO = PRECISION + `uniform vec2 R;uniform float T,NT,ER,PU,MODE,LQ,DN,CX,YW,PG,GD,HY,FY;uniform vec2 M,SID;uniform vec4 SP;
float h1(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
const float S=1.8;
vec3 gI;vec3 gL;float gS,gF;
float map(vec3 p){
 float d=1e5;vec2 id,lc;float bnd=1e5;
 if(MODE>.5){id=SID;lc=p.xz;float bv=length(p.xz)-.95;if(bv>.05)return bv;}
 else{id=floor(p.xz/S);if(id.y<0.)return max(-p.z,.03);lc=p.xz-(id+.5)*S;bnd=S*.5-max(abs(lc.x),abs(lc.y));}
 // PG only grows (scrolling down, and slowly on its own on the hero). Each
 // clump lives through one cycle of PG: it sprouts from the ground while
 // fading in, stands, then dissolves, and the next generation (new seed, so a
 // different mushroom) sprouts in its place.
 // A clump shrinks as it dissolves, so the patch it hides is never left as a
 // hole that pops back in the moment the clump is gone. DN (density) gates
 // clumps the same way, so thinning and filling in are gentle too.
 // Grass belongs to the patch of ground (cid), not to the clump, so it stays
 // put while generations of mushrooms come and go above it.
 vec2 cid=id;float grow=1.,fade=1.,shr=1.;bool on=true;
 if(MODE<.5){
  float cyc=PG+h1(id+23.9),gen=floor(cyc),f=fract(cyc);
  id+=gen*vec2(37.,17.);
  float gate=clamp((DN-h1(id+41.7))/.12,0.,1.);
  float wilt=(1.-smoothstep(.75,1.,f))*gate;          // 1 = alive, 0 = dissolved
  grow=smoothstep(0.,.25,f);                           // sprout: height, cap opens up
  shr=pow(max(wilt,1e-4),.4);                          // dissolve: everything shrinks to nothing
  fade=smoothstep(0.,.1,f)*wilt;                       // opacity: fade in, then dissolve
  if(grow*shr*fade<.002)on=false;
 }
 float s0=h1(id),s1=h1(id+3.1),s2=h1(id+5.7),s3=h1(id+9.2),s4=h1(id+11.4),s5=h1(id+17.3);
 if(MODE<.5&&s0<.1)on=false;
 float ct=floor(s1*4.);
 float k=floor(s3*5.)+(ER>s5*.9+.05?5.:0.);
 float spot=step(.72,s4);
 if(MODE>.5){ct=SP.x;k=SP.y;spot=SP.z;}
 float Hb=(.45+.8*s2)*grow*shr;
 float Rb=mix(.35,1.,grow)*shr*(ct<.5?.1+.07*s3:ct<1.5?.15+.09*s3:ct<2.5?.13+.08*s3:.16+.11*s3);
 float wb=(.016+.02*s4)*shr;
 float bulb=(ct>1.5&&ct<2.5)||s5>.8?.9+1.1*s5:0.;
 float n=1.+floor(s0*2.999);
 if(MODE>.5)n=1.+floor(SP.w*2.999);
 if(LQ>.99)n=min(n,2.);
 if(!on)n=0.;
 vec2 cc=MODE>.5?vec2(0.):(vec2(s2,s4)-.5)*.3;
 for(int i=0;i<3;i++){
  float fi=float(i);if(fi>=n)break;
  float r1=h1(id+fi*7.7+1.3),r2=h1(id+fi*3.3+8.1),r3=h1(id+fi*5.1+2.2);
  vec2 off=cc+(fi>.5?(vec2(r1,r2)-.5)*vec2(.42,.26)+vec2(fi==1.?.14:-.14,0.):vec2(0.));
  float sc=fi>.5?.55+.35*r3:1.;
  if(fi>1.5)sc*=1.-LQ;
  float H=Hb*sc,Rr=Rb*(.7+.3*sc),w=wb*(.8+.2*sc);
  vec3 q=vec3(lc.x-off.x,p.y,lc.y-off.y);
  float yy=clamp(q.y/H,0.,1.);
  vec2 bd=(vec2(r2,r1)-.5)*.28*H+vec2(sin(T*.8+r1*6.28)*.025+M.x*.015,0.);
  float wig=.035*H*(1.-step(1.5,ct)*step(ct,2.5));
  vec2 cy=bd*yy*yy+vec2(sin(yy*3.14+r3*6.),cos(yy*2.+r1*5.))*wig*yy;
  vec2 sxz=q.xz-cy;
  float rad=w*(1.+bulb*1.7*exp(-pow((yy-.24)/.24,2.)))*(1.-.35*yy);
  float st=max((length(sxz)-rad)*.7,max(-q.y,q.y-H));
  vec2 top=bd+vec2(sin(3.14+r3*6.),cos(2.+r1*5.))*wig;
  vec3 cq=q-vec3(top.x,H,top.y);
  float rr=length(cq.xz),an=atan(cq.z,cq.x);
  float rf=sin(an*(5.+floor(r1*4.))+r2*6.)*.6+sin(an*11.+r3*9.)*.4;
  float Re=Rr*(1.+rf*(ct>2.5?.13:.06));
  float u=clamp(rr/Re,0.,1.);
  float pr;
  if(ct<.5)pr=Rr*1.2*(1.-pow(u,1.25))-Rr*.22;
  else if(ct<1.5)pr=Rr*.6*(1.-pow(u,2.2))-Rr*.16*u*u*u*u+rf*Rr*.06*u*u*u-Rr*.06;
  else if(ct<2.5)pr=Rr*.8*u*u-Rr*.1+rf*Rr*.12*u*u*u;
  else pr=Rr*.2*(1.-u*u)+rf*Rr*.2*u*u;
  float th=Rr*(.05+.12*(1.-u));
  float dy=cq.y-pr;
  float cap=max(abs(dy-th*.5)-th*.5,rr-Re)*.38;
  if(st<d){d=st;gI=vec3(3.,k,yy);gL=q;gF=fade;}
  if(cap<d){bool under=dy<th*.5;if(ct>1.5&&ct<2.5)under=!under;d=cap;gI=vec3(under?2.:1.,k,u);gL=vec3(an,rr/Rr,dy);gS=spot;gF=fade;}
 }
 if(p.y<.3&&(MODE>.5||h1(cid+.5)>=.1)){
  float gs=.045;vec2 gid=floor(p.xz/gs);vec2 gl=p.xz-(gid+.5)*gs;
  float g1=h1(gid*1.37+cid),g2=h1(gid*2.11+4.),g3=h1(gid+9.);
  vec2 gc=MODE>.5?vec2(0.):(vec2(h1(cid+5.7),h1(cid+11.4))-.5)*.3;
  float near=length(lc-gc)*(MODE>.5?1.5:1.);
  float dens=smoothstep(.62,.12,near+(g2-.5)*.25);
  if(g1<dens*mix(.75,.4,LQ)*clamp(DN,.3,1.)){
   float hb=.05+.15*g2*dens+.04*g3;
   float y=clamp(p.y/hb,0.,1.);
   vec2 bp=gl-(vec2(g1,g3)-.5)*.02-(vec2(g2,g1)-.5)*.5*hb*y*y;
   float bl=max((length(bp)-.0038*(1.-y)-.0007)*.6,max(-p.y,p.y-hb));
   if(bl<d){d=bl;gI=vec3(4.,g2,y);gF=1.;}
  }
  d=min(d,gs*.5-max(abs(gl.x),abs(gl.y))+.012);
 }
 return min(d,bnd+.04);
}
void pal(float k,out vec3 cap,out vec3 stem,out vec3 rim,out vec3 gill){
 if(k<.5){cap=vec3(.86,.6,.3);stem=vec3(.93,.84,.86);rim=vec3(.9,.66,.34);gill=vec3(.9,.74,.48);}
 else if(k<1.5){cap=vec3(.93,.8,.76);stem=vec3(.72,.86,.68);rim=cap;gill=vec3(.86,.72,.7);}
 else if(k<2.5){cap=vec3(.92,.84,.66);stem=vec3(.62,.76,.76);rim=vec3(.88,.78,.56);gill=vec3(.82,.72,.56);}
 else if(k<3.5){cap=vec3(.78,.64,.8);stem=vec3(.93,.58,.77);rim=cap;gill=vec3(.72,.58,.72);}
 else if(k<4.5){cap=vec3(.8,.64,.46);stem=vec3(.93,.89,.64);rim=vec3(.42,.56,.9);gill=vec3(.8,.64,.47);}
 else if(k<5.5){cap=vec3(.64,.83,.78);stem=vec3(.9,.62,.74);rim=cap;gill=vec3(.74,.86,.8);}
 else if(k<6.5){cap=vec3(.58,.8,.68);stem=vec3(.78,.9,.8);rim=vec3(.86,.36,.72);gill=vec3(.58,.78,.64);}
 else if(k<7.5){cap=vec3(.86,.38,.68);stem=vec3(.9,.7,.8);rim=vec3(.42,.56,.92);gill=vec3(.55,.58,.86);}
 else if(k<8.5){cap=vec3(.47,.76,.47);stem=vec3(.55,.83,.88);rim=vec3(.42,.7,.42);gill=vec3(.66,.8,.66);}
 else{cap=vec3(.66,.4,.86);stem=vec3(.93,.86,.58);rim=cap;gill=vec3(.58,.38,.72);}
}
void main(){
 vec2 uv=(gl_FragCoord.xy-.5*R)/R.y;
 vec3 ro,fw;float fl;
 if(MODE>.5){float Hc=.45+.8*h1(SID+5.7);ro=vec3(0.,.5*Hc+.14,-(1.+1.55*Hc));fw=normalize(vec3(0.,.02,1.));fl=1.6;}
 else{ro=vec3(CX,.5+M.y*.03,-1.1);fw=normalize(vec3(sin(YW),.12,cos(YW)));fl=R.x<R.y?.95:1.3;}
 vec3 rt=normalize(cross(vec3(0.,1.,0.),fw));vec3 up=cross(fw,rt);
 vec3 rd=normalize(fw*fl+uv.x*rt+uv.y*up);
 float t=.1,d=1.;bool hit=false;
 float ms=mix(120.,90.,LQ);float tm=mix(13.,9.5,LQ);
 for(int i=0;i<120;i++){
  if(float(i)>ms)break;
  vec3 p=ro+rd*t;d=map(p);
  if(d<.0008*t){hit=true;break;}
  if(t>tm||(p.y<-.02&&rd.y<0.)||(p.y>1.9&&rd.y>0.))break;
  t+=d*.85;
 }
 if(!hit){gl_FragColor=vec4(0.);return;}
 vec3 p=ro+rd*t;vec3 I=gI,L=gL;float sp=gS,fd=MODE>.5?1.:gF;
 vec2 e=vec2(.0015,-.0015);
 vec3 n=normalize(e.xyy*map(p+e.xyy)+e.yyx*map(p+e.yyx)+e.yxy*map(p+e.yxy)+e.xxx*map(p+e.xxx));
 vec3 cap,stem,rim,gill;pal(I.y,cap,stem,rim,gill);
 vec3 base;float em=0.;vec3 ec=rim;
 float m=I.x;
 if(m<1.5){base=mix(cap,rim,smoothstep(.72,.98,I.z));
  float sd=h1(floor(vec2(L.x*14.,L.y*26.)));base=mix(base,vec3(.97,.96,.92),step(.9,sd)*sp*step(.15,I.z));
  em=smoothstep(.7,1.,I.z)*.8+step(.9,sd)*sp*1.4;}
 else if(m<2.5){float g=.72+.28*sin(L.x*70.);base=mix(gill,rim,smoothstep(.82,1.,I.z)*.7)*g;em=.45*g;ec=mix(gill,rim,.5);}
 else if(m<3.5){base=stem*(.92+.08*sin(I.z*24.));em=.08*I.z;ec=stem;}
 else{base=mix(vec3(.12,.3,.17),vec3(.3,.52,.3),I.z*(.5+.5*I.y));}
 if(m<3.5){float gr=h1(floor(p.xy*vec2(260.,210.))+floor(p.z*230.));base*=.82+.3*gr;}
 vec3 ld=normalize(vec3(-.45,.8,-.45));
 float dif=clamp(dot(n,ld)*.6+.4,0.,1.),amb=.55+.45*n.y;
 float tr=(m<2.5)?clamp(dot(-n,ld),0.,1.)*.25:0.;
 vec3 day=base*(.42*amb+.62*dif+tr);
 float pul=1.+PU*1.5;
 vec3 nig=base*(.06+.18*dif)+ec*em*pul*(.8+.2*sin(T*1.5+I.y*3.));
 if(m>3.5)nig=base*(.12+.2*dif);
 // day mode only. Past the hero, the forest sits under one even
 // veil that matches the bottom of the hero's own veil (85% page colour), so
 // text reads the same in every section. Toward the footer the veil opens up
 // again and the full jungle shows. HY = hero bottom, FY = footer top, both in
 // canvas pixels from the bottom; gl_FragCoord.y counts from the bottom too.
 if(MODE<.5){
  float below=1.-step(HY,gl_FragCoord.y);
  float open=smoothstep(FY,FY+R.y*.45,gl_FragCoord.y);
  day=mix(day,vec3(.97,.957,.933),.85*below*open);
 }
 vec3 col=mix(day,nig,NT);
 col+=(h1(gl_FragCoord.xy+fract(T)*100.)-.5)*.035;
 float a=(MODE>.5?1.:(1.-smoothstep(mix(5.,4.,LQ),mix(11.5,9.,LQ),t)))*fd;
 gl_FragColor=vec4(col*a,a);
}`;

  // One specimen per pillar, in pillar order: seed + [cap type, palette, spots, count].
  const SPECIMENS = [
    { sid: [1, 7], sp: [0, 0, 0, 0.9] },   // orange conical caps, pale stems
    { sid: [19, 7], sp: [0, 1, 0, 0.7] },  // blush-pink bells, green stems
    { sid: [7, 7], sp: [2, 5, 0, 0.6] },   // teal trumpets, pink stems
    { sid: [25, 7], sp: [0, 8, 0, 0.9] },  // green cones, cyan stems
    { sid: [10, 7], sp: [3, 0, 0, 0.95] }, // flat frilled orange caps
  ];

  /* ---------- GL helpers ---------- */

  function program(canvas, fs, opts) {
    try {
      const gl = canvas.getContext("webgl", opts);
      if (!gl) return null;
      const sh = (type, src) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
          console.warn(gl.getShaderInfoLog(s));
          return null;
        }
        return s;
      };
      const v = sh(gl.VERTEX_SHADER, VS);
      const f = sh(gl.FRAGMENT_SHADER, fs);
      if (!v || !f) return null;
      const p = gl.createProgram();
      gl.attachShader(p, v);
      gl.attachShader(p, f);
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
      gl.useProgram(p);
      const b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(p, "a");
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      const cache = {};
      return { gl, U: (n) => (n in cache ? cache[n] : (cache[n] = gl.getUniformLocation(p, n))) };
    } catch {
      return null;
    }
  }

  function fit(c, scale) {
    const w = Math.max(1, Math.round(c.clientWidth * scale));
    const h = Math.max(1, Math.round(c.clientHeight * scale));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    return [w, h];
  }

  // "3d" = live hero, "still" = one frame, "none" = no WebGL.
  function detectTier(mode) {
    let ok = false;
    try {
      const c = document.createElement("canvas");
      const gl = c.getContext("webgl");
      ok = !!gl;
      const lose = gl && gl.getExtension("WEBGL_lose_context");
      if (lose) lose.loseContext();
    } catch { ok = false; }
    if (!ok) return "none";
    if (mode === "3d" || mode === "still") return mode;
    // Start live unless the device is clearly low-end or asks to save data;
    // the frame-time check in frame() steps quality down if it struggles.
    const cores = navigator.hardwareConcurrency || 4;
    const mem = navigator.deviceMemory || 4;
    const save = navigator.connection && navigator.connection.saveData;
    return cores > 2 && mem >= 2 && !save ? "3d" : "still";
  }

  /* ---------- Scene ---------- */

  // Start the forest's life-cycle clock at a random point, so every visit opens
  // on different mushrooms at different stages of life. Kept small (< 10) so
  // the shader's fract() stays precise on phones with medium-precision floats.
  const PG0 = Math.random() * 10;
  // ...and from a random spot along the forest, so the grass and the lie of
  // the land differ too.
  const CX0 = (Math.random() - 0.5) * 40;
  // Forest density at its fullest (hero / top of the page). 1.15 = every
  // clump present; ~0.92 leaves roughly one in six patches without a mushroom
  // (and thins the grass a little), so the forest breathes.
  const FULL = 0.92;

  const S = {
    tier: "none", night: 0, day: 1,
    nt: 0, bias: 0, pulse: 0, scale: 0.6, lq: 0, lqT: 0, down: 0, lastSC: -1, lastHero: 0,
    // page-long forest. dn density, cx camera x, yw camera yaw.
    dn: FULL, cx: CX0, yw: 0, idle: 0, pg: PG0, pgT: PG0, gd: 0, st: 12, vx: 0, fv: 0, drag: null,
    pan: (new URLSearchParams(location.search).get("pan") || "walk"),
    mx: 0, my: 0, ptr: { on: false, nx: 0, ny: 0 },
    meas: { n: 0, sum: 0 }, raf: 0, last: 0, lastBg: 0,
    heroDirty: true, specDirty: true,
    bg: null, hero: null, spec: null, cards: [],
    mode: "auto", onTier: null, heroEl: null, dotEl: null, bgEl: null, heroCanvas: null,
  };

  const mqReduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  const mqLite = window.matchMedia("(max-width: 760px), (pointer: coarse)");
  const still = () => mqReduce.matches;

  function kick() { if (!S.raf) S.raf = requestAnimationFrame(frame); }

  function drawSpecimens() {
    if (S.spec === null) {
      const oc = document.createElement("canvas");
      S.spec = program(oc, HERO, { alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false }) || false;
      if (S.spec) S.spec.c = oc;
    }
    if (!S.spec) return;
    const { gl, U, c: oc } = S.spec;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    SPECIMENS.forEach((sp, i) => {
      const el = S.cards[i];
      if (!el || !el.clientWidth) return;
      const [w, h] = fit(el, dpr);
      oc.width = w; oc.height = h;
      gl.viewport(0, 0, w, h);
      gl.uniform2f(U("R"), w, h);
      gl.uniform1f(U("T"), 3 + i);
      gl.uniform1f(U("NT"), S.night);
      gl.uniform1f(U("ER"), 0);
      gl.uniform1f(U("PU"), 0);
      gl.uniform1f(U("MODE"), 1);
      gl.uniform1f(U("LQ"), 0);
      gl.uniform2f(U("SID"), sp.sid[0], sp.sid[1]);
      gl.uniform4f(U("SP"), sp.sp[0], sp.sp[1], sp.sp[2], sp.sp[3]);
      gl.uniform2f(U("M"), 0, 0);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      const g = el.getContext("2d");
      g.clearRect(0, 0, w, h);
      g.drawImage(oc, 0, 0);
    });
  }

  function frame(ms) {
    S.raf = 0;
    const dt = S.last ? Math.min(100, ms - S.last) : 16;
    S.last = ms;
    const t = ms / 1000, calm = still(), lite = mqLite.matches;
    const nTarget = S.night, bTarget = S.day === 2 ? 0.4 : 0;
    const prevNt = S.nt, prevB = S.bias;
    S.nt += (nTarget - S.nt) * (calm ? 1 : 0.07);
    S.bias += (bTarget - S.bias) * (calm ? 1 : 0.05);
    S.pulse *= 0.95;

    // The scene follows the cursor slowly (~1.5s to catch up), so moving the
    // mouse never jolts the view.
    const ease = calm ? 1 : 1 - Math.pow(0.5, dt / 1000);
    const tx = S.ptr.on ? S.ptr.nx : 0, ty = S.ptr.on ? S.ptr.ny : 0;
    S.mx += (tx - S.mx) * ease;
    S.my += (ty - S.my) * ease;
    const easing = Math.abs(tx - S.mx) > 0.002 || Math.abs(ty - S.my) > 0.002;

    const SC = window.scrollY || 0, CH = window.innerHeight || 800;
    const DH = Math.max(CH + 1, document.documentElement.scrollHeight || 4000);
    const HH = S.heroEl ? S.heroEl.offsetHeight : 700;

    // 1. Background. Its drift is slow, so time alone redraws it ~30x/s; but it
    // also parallaxes with scroll, so redraw every frame while the page moves,
    // or it steps behind content that scrolls at the display's full rate.
    const bgGap = lite ? 66 : S.tier === "3d" ? 32 : 66;
    if (S.bg && (calm || SC !== S.lastSC || ms - S.lastBg > bgGap)) {
      S.lastBg = ms;
      S.lastSC = SC;
      const { gl, U } = S.bg;
      const [w, h] = fit(S.bgEl, lite ? 0.25 : 0.35);
      gl.viewport(0, 0, w, h);
      gl.uniform2f(U("R"), w, h);
      gl.uniform1f(U("T"), t);
      gl.uniform1f(U("NT"), S.nt);
      gl.uniform1f(U("SC"), SC);
      gl.uniform1f(U("HH"), HH);
      gl.uniform1f(U("CH"), S.bgEl.clientHeight || CH);
      gl.uniform1f(U("DH"), DH);
      gl.uniform1f(U("BI"), S.bias);
      gl.uniform2f(U("M"), S.mx, S.my);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    // 2. Forest (fixed behind the whole page)
    const hr = S.heroEl ? S.heroEl.getBoundingClientRect() : null;
    const heroVis = true;
    // the forest only animates on its own while the hero is on
    // screen. Below the hero it is drawn only when something changes (scroll
    // down, cursor walk, sprouting), at lower resolution and at most ~30fps.
    // Phones get the same behaviour as desktop.
    const heroOn = !hr || hr.bottom > 0;
    // The bottom of the page (footer on screen) is alive like the hero. The
    // landing page has no footer: treat it as far below the screen.
    const foot = S.footEl || (S.footEl = document.querySelector("footer"));
    const fr = foot ? foot.getBoundingClientRect() : { top: 1e5 };
    const footOn = fr.top < CH;
    const alive = heroOn || footOn;

    // density follows how far down the page you are. Thick at the
    // top, thinning as you read, then a full jungle again at the very end.
    // Only scrolling DOWN changes the scene: it advances the mushroom cycle
    // (old ones fade, new ones sprout) and updates the target density.
    // Scrolling up changes nothing.
    // Clamp at 0: the iOS bounce at the top briefly scrolls past it and back,
    // and that spring-back must not count as scrolling down.
    const SCc = Math.max(0, SC);
    const dSC = S.prevSC === undefined ? 0 : SCc - S.prevSC;
    S.prevSC = SCc;
    // A page that barely scrolls (the landing page) keeps its full forest: a few
    // pixels of scroll must not read as "halfway down" and thin it out.
    const room = DH - CH;
    const prog = room < CH * 0.5 ? 0 : Math.min(1, Math.max(0, SCc / room));
    if (S.dnT === undefined || dSC > 0) {
      const thin = FULL - (FULL - 0.2) * (prog < 0.75 ? Math.pow(prog / 0.75, 0.8) : 1);
      S.dnT = Math.max(thin, FULL * Math.min(1, Math.max(0, (prog - 0.88) / 0.12)));
      if (S.dnT0 === undefined) { S.dnT0 = 1; S.dn = S.dnT; }
    }
    if (dSC > 0) S.pgT += dSC / 3200; // one full replace per ~3200px scrolled
    // On the hero the forest renews itself slowly with no scrolling: each clump
    // takes ~50s to cycle, so a sprout takes ~12s and a fade ~10s.
    if (!calm && S.tier === "3d" && (SC < HH * 0.8 || footOn)) S.pgT += dt / 1000 / 50;
    const prevDn = S.dn, prevPg = S.pg;
    const kk = calm ? 1 : 1 - Math.pow(0.02, dt / 1000);
    S.dn += (S.dnT - S.dn) * kk;
    S.pg += (S.pgT - S.pg) * kk;
    if (S.dnT > S.dn + 1e-3) S.gd = 1; else if (S.dnT < S.dn - 1e-3) S.gd = 0;
    // Low-quality mode eases in over a few seconds instead of switching in one frame.
    const prevLq = S.lq;
    S.lq += (S.lqT - S.lq) * (1 - Math.pow(0.3, dt / 1000));
    if (Math.abs(S.lqT - S.lq) < 1e-3) S.lq = S.lqT;

    // no automatic sideways drift; the camera answers the cursor.
    //   follow: cursor position = where you stand (left edge ↔ right edge)
    //   look:   you stay put and turn your head toward the cursor
    //   walk:   cursor near an edge walks you that way; centre = stand still
    // Touch screens have no cursor, so they drift very slowly instead.
    const k = 1 - Math.pow(0.03, dt / 1000);
    let cxT = S.cx, ywT = 0;
    if (!S.ptr.on && S.touch) {
      // A very slow ambient drift (it must never pull the eye from the copy),
      // plus the glide left over from a swipe.
      if (!S.drag) S.fv *= Math.pow(0.08, dt / 1000);
      cxT = S.cx + (alive && !S.drag ? (0.012 + S.fv) * dt / 1000 : 0);
    }
    else if (S.pan === "look") { cxT = CX0 + S.mx * 0.25; ywT = S.mx * 0.5; }
    else if (S.pan === "walk") {
      // Subtle stroll: nothing in the middle 70% of the screen, then a speed
      // that builds softly toward the edge (squared), capped at a slow 0.1/s,
      // and eased in and out over about a second so it never lurches.
      const e = Math.max(0, Math.abs(S.mx) - 0.35) / 0.65;
      const vT = Math.sign(S.mx) * e * e * 0.1;
      S.vx += (vT - S.vx) * (1 - Math.pow(0.4, dt / 1000));
      cxT = S.cx + S.vx * dt / 1000; ywT = S.mx * 0.03;
    } else { cxT = CX0 + S.mx * 1.8; ywT = S.mx * 0.06; }
    const prevCx = S.cx, prevYw = S.yw;
    S.cx += (cxT - S.cx) * (S.pan === "walk" || S.touch ? 1 : k);
    S.yw += (ywT - S.yw) * k;
    const moving = Math.abs(S.pg - prevPg) > 1e-4 || Math.abs(S.dn - prevDn) > 1e-4 || S.lq !== prevLq || Math.abs(S.cx - prevCx) > 1e-4 || Math.abs(S.yw - prevYw) > 1e-4;
    const live = S.tier === "3d" && !calm && alive;
    if (live) S.st += dt / 1000; // sway/glow time only runs on the hero
    // The hero/footer veil edges move with scroll, so redraw while one is on screen.
    const edge = dSC !== 0 && ((hr && hr.bottom > 0) || fr.top < CH);
    // Cap the live forest at ~60fps. On 120Hz screens it can't hold 120, and a
    // mix of 8ms and 33ms frames reads as stutter; a steady 60 reads as smooth.
    // Below the hero, ~30fps is plenty for slow sprouting and walking.
    const heroDue = !S.lastHero || ms - S.lastHero > (live ? 14 : 30);
    const want = live || edge || moving || S.heroDirty || prevNt !== S.nt || prevB !== S.bias;
    if (S.hero && heroVis && heroDue && want) {
      const hdt = S.lastHero ? Math.min(100, ms - S.lastHero) : 16;
      S.lastHero = ms;
      S.heroDirty = false;
      const { gl, U } = S.hero;
      const dpr = Math.min(lite ? 1.5 : 2, window.devicePixelRatio || 1);
      const [w, h] = fit(S.heroCanvas, (alive ? (live ? S.scale : 0.5) : lite ? 0.45 : 0.3) * dpr);
      gl.viewport(0, 0, w, h);
      gl.uniform2f(U("R"), w, h);
      gl.uniform1f(U("T"), S.st);
      gl.uniform1f(U("NT"), S.nt);
      gl.uniform1f(U("ER"), Math.min(1, Math.max(0, S.bias + 0.05)));
      gl.uniform1f(U("PU"), S.pulse);
      gl.uniform1f(U("MODE"), 0);
      gl.uniform1f(U("LQ"), S.lq);
      gl.uniform1f(U("DN"), S.dn);
      gl.uniform1f(U("PG"), S.pg);
      gl.uniform1f(U("GD"), S.gd);

      const cssH = S.heroCanvas.clientHeight || CH, px = h / cssH;
      gl.uniform1f(U("HY"), (cssH - (hr ? hr.bottom : 0)) * px);
      gl.uniform1f(U("FY"), (cssH - fr.top) * px);
      gl.uniform1f(U("CX"), S.cx);
      gl.uniform1f(U("YW"), S.yw);
      gl.uniform2f(U("SID"), 0, 0);
      gl.uniform4f(U("SP"), 0, 0, 0, 0);
      gl.uniform2f(U("M"), live ? S.mx : 0, live ? S.my : 0);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      // Adaptive quality: average frame time over 40 frames, step down if slow.
      // Below ~55fps (avg > 18ms) the forest visibly stutters, so lower its
      // resolution, then its detail. Once stepped down it never steps back up,
      // or it would bounce between sizes (each bounce reallocates the canvas).
      // Many phones cap rAF at 30fps (~33ms, e.g. iOS Low Power Mode), so the
      // hero only freezes to a still when it is genuinely struggling
      // (< ~20fps at lowest quality).
      if (live && S.mode === "auto") {
        const M = S.meas;
        M.n++;
        if (M.n > 10) M.sum += hdt;
        if (M.n === 50) {
          const avg = M.sum / 40;
          if (avg > 18) {
            S.down = 1;
            if (S.scale > 0.36) S.scale = Math.max(0.35, S.scale * 0.75);
            else if (!S.lqT) { S.lqT = 1; S.scale = 0.5; }
            else if (avg > 50) setTier("still");
            S.meas = { n: 0, sum: 0 };
          } else if (avg < 14 && S.scale < 0.75 && !lite && !S.down) {
            S.scale = 0.75;
          }
        }
      }
    }

    // 3. Pillar specimens (only when asked)
    if (S.specDirty) { S.specDirty = false; drawSpecimens(); }

    // Era indicator
    if (S.dotEl) {
      const e = Math.min(1, Math.max(0, ((SC + CH / 2) / DH) * 1.15 - 0.05 + S.bias));
      S.dotEl.style.transform = "scaleX(" + e.toFixed(3) + ")";
    }

    const settling = Math.abs(nTarget - S.nt) > 0.002 || Math.abs(bTarget - S.bias) > 0.002;
    if (!calm || settling || easing || moving) kick();
  }

  function setTier(tier) {
    S.tier = tier;
    S.heroDirty = true;
    if (S.onTier) S.onTier(tier);
  }

  window.PsyconScene = {
    /**
     * @param {object} o
     * @param {HTMLCanvasElement} o.bgCanvas    fixed full-page background
     * @param {HTMLCanvasElement} o.heroCanvas  hero forest
     * @param {HTMLElement} o.heroEl            hero section (pointer + size)
     * @param {HTMLElement} [o.dotEl]           era indicator fill (scaleX 0..1)
     * @param {boolean} [o.night]
     * @param {"auto"|"3d"|"still"} [o.mode]
     * @param {(tier:string)=>void} [o.onTier]  called if quality drops to still
     * @returns {"3d"|"still"|"none"}
     */
    init(o) {
      S.mode = o.mode || "auto";
      S.onTier = o.onTier;
      S.night = S.nt = o.night ? 1 : 0;
      S.heroEl = o.heroEl;
      S.dotEl = o.dotEl;
      S.bgEl = o.bgCanvas;
      S.heroCanvas = o.heroCanvas;
      S.tier = detectTier(S.mode);
      if (mqLite.matches) S.scale = 0.45;

      if (S.tier !== "none") {
        S.bg = program(o.bgCanvas, BG, { alpha: false, antialias: false });
        S.hero = program(o.heroCanvas, HERO, { alpha: true, premultipliedAlpha: true, antialias: false });
        if (!S.hero) S.tier = "none";
      }

      const hero = o.heroEl;
      // the forest is behind the whole page, so listen everywhere.
      S.touch = !matchMedia("(hover: hover)").matches;
      window.addEventListener("pointermove", (e) => {
        if (e.pointerType === "touch") return;
        S.ptr = { on: true, nx: (e.clientX / innerWidth) * 2 - 1, ny: 1 - (e.clientY / innerHeight) * 2 };
        kick();
      });
      document.documentElement.addEventListener("pointerleave", () => { S.ptr.on = false; kick(); });
      // The hero and the footer are the two live ends of the page.
      [hero, document.querySelector("footer")].filter(Boolean).forEach((el) => {
        el.addEventListener("pointerdown", (e) => {
          S.pulse = 1;
          if (e.pointerType === "touch") S.drag = { x: e.clientX, t: performance.now() };
          kick();
        });
        // on touch, a sideways swipe on the hero (or footer) walks you through the
        // forest (drag the world under your finger), with a little glide after
        // you let go. Both allow only vertical panning (touch-action: pan-y),
        // so up/down swipes still scroll the page and cancel the drag.
        el.addEventListener("pointermove", (e) => {
          if (e.pointerType !== "touch" || !S.drag) return;
          const now = performance.now(), dx = (e.clientX - S.drag.x) / innerWidth * 1.4;
          S.cx -= dx;
          const v = -dx / Math.max(8, now - S.drag.t) * 1000;
          S.fv = S.fv * 0.5 + v * 0.5;
          S.drag = { x: e.clientX, t: now };
          S.heroDirty = true; // also redraw when the hero is a still picture
          kick();
        });
        const endDrag = () => { S.drag = null; S.fv = Math.max(-1.5, Math.min(1.5, S.fv)); kick(); };
        el.addEventListener("pointerup", endDrag);
        el.addEventListener("pointercancel", () => { S.drag = null; S.fv = 0; });
      });
      window.addEventListener("scroll", kick, { passive: true });
      window.addEventListener("resize", () => { S.heroDirty = true; S.specDirty = true; kick(); });
      mqReduce.addEventListener("change", kick);

      kick();
      return S.tier;
    },
    setTheme(night) { S.night = night ? 1 : 0; S.heroDirty = true; S.specDirty = true; kick(); },
    setDay(day) { S.day = day; S.heroDirty = true; kick(); },
    setCards(canvases) { S.cards = canvases; S.specDirty = true; kick(); },
  };
})();
