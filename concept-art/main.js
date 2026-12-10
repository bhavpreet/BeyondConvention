import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

/* ----------------------------------------------------------------------------
   PsyCon concept art — "The Ancient. The New."
   A scroll-driven Three.js piece attuned to the conference narrative:
   one bindu (source) blooms into the lotus / Sri Yantra of the ancient
   traditions, is held by five pillars, then re-emerges as the molecule and
   neural network of the new — until the two streams become one pulse.

   Chapters are data-driven from content.json.
   ------------------------------------------------------------------------- */

// Palette (Indian + PsyCon brand)
const C = {
  night: 0x08070c,
  saffron: 0xff9933,
  kesar: 0xff7722,
  marigold: 0xffb703,
  vermillion: 0xe34234,
  cream: 0xf5f3eb,
  violet: 0x7a5cff,
  lime: 0xc6f135,
  peacock: 0x2a9d8f,
  indigo: 0x2b1a66,
};

// The five pillars — names (match content.json order) + a colour each.
const PILLARS = [
  { name: "Psychedelic Science", hex: "#7a5cff", num: C.violet },
  { name: "Harm Reduction & Public Health", hex: "#2a9d8f", num: C.peacock },
  { name: "Consciousness & Contemplation", hex: "#ff9933", num: C.saffron },
  { name: "AI & the Future of Wellbeing", hex: "#c6f135", num: C.lime },
  { name: "Law, Policy & Ethics", hex: "#ffb703", num: C.marigold },
];

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/* --- renderer / camera / scene ------------------------------------------ */
const mount = document.getElementById("scene");
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
mount.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(C.night);
scene.fog = new THREE.FogExp2(C.night, 0.045);

const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 200);
camera.position.set(0, 0.5, 16);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 1.25, 0.7, 0.12);
composer.addPass(bloom);
composer.addPass(new OutputPass());

/* --- starfield (soft, warm→cool tinted) --------------------------------- */
function starfield() {
  const n = 900;
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const cWarm = new THREE.Color(C.saffron).multiplyScalar(0.55);
  const cCool = new THREE.Color(C.violet).multiplyScalar(0.7);
  const tmp = new THREE.Color();
  for (let i = 0; i < n; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 60;
    pos[i * 3 + 1] = (Math.random() - 0.5) * 40;
    pos[i * 3 + 2] = (Math.random() - 0.5) * 60 - 20;
    tmp.lerpColors(cWarm, cCool, Math.random());
    col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const m = new THREE.PointsMaterial({
    size: 0.08, transparent: true, opacity: 0.8, vertexColors: true,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const p = new THREE.Points(g, m);
  p.name = "stars";
  scene.add(p);
  return p;
}

/* --- bindu (the single source / seed) ------------------------------------ */
function bindu() {
  const g = new THREE.Group();
  g.name = "bindu";
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 32, 32),
    new THREE.MeshBasicMaterial({ color: C.cream })
  );
  const halo = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 32, 32),
    new THREE.MeshBasicMaterial({ color: C.saffron, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  g.add(core, halo);
  g.userData = { core, halo };
  return g;
}
/* --- lotus / yantra mandala ---------------------------------------------- */
function petalShape(len, wid) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(wid, len * 0.3, wid, len * 0.82, 0, len);
  s.bezierCurveTo(-wid, len * 0.82, -wid, len * 0.3, 0, 0);
  return new THREE.ShapeGeometry(s, 10);
}

function petalRing(count, radius, len, wid, color, opacity) {
  const geo = petalShape(len, wid);
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    dummy.position.set(Math.cos(a) * radius, Math.sin(a) * radius, 0);
    dummy.rotation.z = a - Math.PI / 2;
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}

function lineCircle(r, color, opacity) {
  const pts = [];
  for (let i = 0; i <= 128; i++) {
    const a = (i / 128) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0));
  }
  const cg = new THREE.BufferGeometry().setFromPoints(pts);
  const cm = new THREE.LineBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
  return new THREE.Line(cg, cm);
}

function lineTriangle(size, up, color, opacity) {
  const half = size / 2;
  const h = size * 0.866;
  const topY = up ? h / 2 : -h / 2;
  const baseY = up ? -h / 2 : h / 2;
  const pts = [
    new THREE.Vector3(-half, baseY, 0),
    new THREE.Vector3(half, baseY, 0),
    new THREE.Vector3(0, topY, 0),
    new THREE.Vector3(-half, baseY, 0),
  ];
  const cg = new THREE.BufferGeometry().setFromPoints(pts);
  const cm = new THREE.LineBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
  return new THREE.Line(cg, cm);
}

function mandala() {
  const g = new THREE.Group();
  g.name = "mandala";

  const outer = petalRing(16, 4.4, 1.5, 0.42, C.kesar, 0.85);
  const inner = petalRing(8, 3.2, 1.2, 0.38, C.marigold, 0.8);
  g.add(outer, inner);
  g.add(lineCircle(4.9, C.saffron, 0.7), lineCircle(3.6, C.saffron, 0.5));

  // 9 interlocking yantra triangles (4 up, 5 down), nested
  const sizes = [3.0, 2.7, 2.4, 2.1, 1.85, 1.6, 1.35, 1.1, 0.9];
  sizes.forEach((sz, i) => {
    const up = i % 2 === 0;
    g.add(lineTriangle(sz, up, i % 2 === 0 ? C.vermillion : C.saffron, 0.85));
  });

  // five pillar petals (larger, coloured) — the conference's five pillars
  const pillars = PILLARS.map((p, i) => {
    const a = (i / PILLARS.length) * Math.PI * 2 - Math.PI / 2;
    const mesh = new THREE.Mesh(
      petalShape(2.4, 0.6),
      new THREE.MeshBasicMaterial({ color: p.num, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    mesh.position.set(Math.cos(a) * 5.6, Math.sin(a) * 5.6, 0);
    mesh.rotation.z = a - Math.PI / 2;
    mesh.userData = { base: p.num, index: i, baseOpacity: 0.22 };
    g.add(mesh);
    return mesh;
  });

  g.userData = { outer, inner, pillars };
  return g;
}

/* --- ripples (the note / the signal) -------------------------------------- */
function ripples() {
  const g = new THREE.Group();
  g.name = "ripples";
  const COUNT = 7;
  const rings = [];
  const col = new THREE.Color(C.saffron);
  for (let i = 0; i < COUNT; i++) {
    const r = 0.3;
    const ring = lineCircle(r, col.getHex(), 0.5);
    ring.userData = { phase: i / COUNT, r };
    g.add(ring);
    rings.push(ring);
  }
  g.userData = { rings, COUNT };
  return g;
}
/* --- mycelial / neural network ------------------------------------------- */
function network(count, radius, color) {
  const pts = [];
  for (let i = 0; i < count; i++) {
    const th = Math.random() * Math.PI * 2;
    const ph = Math.acos(2 * Math.random() - 1);
    const r = radius * Math.cbrt(Math.random());
    pts.push(new THREE.Vector3(
      r * Math.sin(ph) * Math.cos(th),
      r * Math.sin(ph) * Math.sin(th) * 0.6,
      r * Math.cos(ph)
    ));
  }
  const edges = [];
  const thr = radius * 0.42;
  for (let i = 0; i < count; i++) {
    for (let j = i + 1; j < count; j++) {
      if (pts[i].distanceTo(pts[j]) < thr) edges.push([i, j]);
    }
  }
  const linePos = [];
  edges.forEach(([i, j]) => linePos.push(pts[i].x, pts[i].y, pts[i].z, pts[j].x, pts[j].y, pts[j].z));
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute("position", new THREE.Float32BufferAttribute(linePos, 3));
  const lineMat = new THREE.LineBasicMaterial({
    color, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const lines = new THREE.LineSegments(lineGeo, lineMat);

  // nodes carry per-vertex colour so a signal wave can travel through them
  const nodePos = new Float32Array(count * 3);
  const nodeCol = new Float32Array(count * 3);
  pts.forEach((p, i) => { nodePos[i * 3] = p.x; nodePos[i * 3 + 1] = p.y; nodePos[i * 3 + 2] = p.z; });
  const nodeGeo = new THREE.BufferGeometry();
  nodeGeo.setAttribute("position", new THREE.BufferAttribute(nodePos, 3));
  nodeGeo.setAttribute("color", new THREE.BufferAttribute(nodeCol, 3));
  const nodeMat = new THREE.PointsMaterial({
    size: 0.12, transparent: true, opacity: 0.95, vertexColors: true,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const nodes = new THREE.Points(nodeGeo, nodeMat);

  const g = new THREE.Group();
  g.name = "network";
  g.add(lines, nodes);
  g.userData = {
    lines, nodes, pts, lineCount: edges.length * 2, nodeCount: count,
    colAttr: nodeGeo.attributes.color, nodeCol,
  };
  return g;
}

/* --- molecule (psilocin, stylised) --------------------------------------- */
function molecule() {
  const g = new THREE.Group();
  g.name = "molecule";

  const atomColor = { C: C.cream, N: C.peacock, O: C.lime, P: C.saffron };
  const atomGeo = new THREE.SphereGeometry(0.16, 20, 20);
  // dimmed: keep the molecule quiet in the background, not a bright focal point
  const dimAtom = (hex) => new THREE.Color(hex).multiplyScalar(0.5);
  const atoms = [
    { p: [0, 1.0, 0], e: "C" }, { p: [0.866, 0.5, 0], e: "C" }, { p: [0.866, -0.5, 0], e: "C" },
    { p: [0, -1.0, 0], e: "C" }, { p: [-0.866, -0.5, 0], e: "C" }, { p: [-0.866, 0.5, 0], e: "C" },
    { p: [1.35, 0.9, 0], e: "C" }, { p: [1.85, 0.3, 0], e: "N" }, { p: [1.55, -0.55, 0], e: "C" },
    { p: [-0.4, 1.7, 0], e: "O" },
    { p: [-1.4, -1.4, 0], e: "C" }, { p: [-1.9, -2.1, 0], e: "C" }, { p: [-1.4, -2.9, 0], e: "N" },
  ];
  const bonds = [
    [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0],
    [1, 6], [6, 7], [7, 8], [8, 2],
    [5, 9],
    [3, 10], [10, 11], [11, 12],
  ];

  atoms.forEach((a) => {
    const m = new THREE.Mesh(atomGeo, new THREE.MeshBasicMaterial({ color: dimAtom(atomColor[a.e] || C.cream), transparent: true, opacity: 0.85 }));
    m.position.set(...a.p);
    g.add(m);
  });

  const bondGeo = new THREE.CylinderGeometry(0.045, 0.045, 1, 10);
  const bondMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(C.violet).multiplyScalar(0.55), transparent: true, opacity: 0.28, depthWrite: false });
  bonds.forEach(([i, j]) => {
    const a = new THREE.Vector3(...atoms[i].p);
    const b = new THREE.Vector3(...atoms[j].p);
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const dir = b.clone().sub(a);
    const len = dir.length();
    const bond = new THREE.Mesh(bondGeo, bondMat);
    bond.scale.y = len;
    bond.position.copy(mid);
    bond.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    g.add(bond);
  });

  g.scale.setScalar(0.001);
  g.position.set(0, 0, 2.4);
  return g;
}

/* --- soma (Amanita muscaria) — the ancient sacrament ---------------------- */
// Per Wasson (and the Khajuraho essay): soma = A. muscaria — vermillion cap,
// white spots, the sacred mushroom at the threshold of the sanctum.
function soma() {
  const g = new THREE.Group();
  g.name = "soma";

  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(0.85, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: C.vermillion, transparent: true, opacity: 0.95 })
  );
  cap.scale.y = 0.62;
  cap.position.y = 0.72;
  g.add(cap);

  const spots = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.09, 10, 10),
    new THREE.MeshBasicMaterial({ color: C.cream, transparent: true, opacity: 0.9 }),
    12
  );
  const d = new THREE.Object3D();
  for (let i = 0; i < 12; i++) {
    const th = Math.random() * Math.PI * 2;
    const ph = Math.random() * Math.PI * 0.45;
    const r = 0.85 * Math.sin(ph);
    d.position.set(Math.cos(th) * r * 0.82, 0.72 + Math.cos(ph) * 0.85 * 0.62 * 0.82, Math.sin(th) * r * 0.82);
    d.scale.setScalar(0.5 + Math.random() * 0.7);
    d.updateMatrix();
    spots.setMatrixAt(i, d.matrix);
  }
  spots.instanceMatrix.needsUpdate = true;
  g.add(spots);

  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.2, 0.32, 1.1, 24),
    new THREE.MeshBasicMaterial({ color: 0xe8d9c0, transparent: true, opacity: 0.9 })
  );
  stem.position.y = 0.05;
  g.add(stem);

  // the veil / annulus the essay reads on the temple sculptures
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.28, 0.04, 10, 32),
    new THREE.MeshBasicMaterial({ color: 0xe8d9c0, transparent: true, opacity: 0.85 })
  );
  ring.position.y = 0.28;
  ring.rotation.x = Math.PI / 2;
  g.add(ring);

  g.scale.setScalar(0.001);
  return g;
}

/* --- build the world ------------------------------------------------------ */
const stars = starfield();
const binduMesh = bindu();
scene.add(binduMesh);

const mand = mandala();
mand.position.set(0, 0, -3);
scene.add(mand);

const ripplesGroup = ripples();
ripplesGroup.position.set(0, 0, -0.2);
scene.add(ripplesGroup);

const net = network(200, 5, C.violet);
net.position.set(0, 0, -0.5);
scene.add(net);

const mol = molecule();
scene.add(mol);

const somaMesh = soma();
somaMesh.position.set(0, -1.6, -0.6);
scene.add(somaMesh);

/* --- content: render chapters + dots ------------------------------------- */
const FALLBACK = {
  chapters: [
    { kicker: "PsyCon Delhi 2027", title: "Two days. Two halls.", lede: "One conversation — an evidence-based forum on psychedelic science, harm reduction and the future of consciousness in the age of AI, at Bharat Mandapam, New Delhi." },
    { kicker: "Day One", title: "The Ancient", lede: "Yoga, meditation, sound healing, breathwork — living traditions." },
    { kicker: "The Five Pillars", title: "Five petals", lede: "One design, held by five pillars:", pillars: PILLARS.map((p) => p.name) },
    { kicker: "Day Two", title: "The New", lede: "From molecules to medicine. Neurotechnology, AI and the psychedelic renaissance." },
    { kicker: "The Union", title: "Medicine meets wisdom", lede: "Where modern medicine meets ancient wisdom — one source, one breath." },
    { kicker: "The Beginning", title: "The Ancient. The New.", lede: "Bharat Mandapam · New Delhi · 2027 — the beginning of something new." },
  ],
};

const story = document.getElementById("story");
const dotsEl = document.getElementById("dots");
const pct = document.getElementById("pct");

let CHAPTERS = FALLBACK.chapters;
let scroll = 0;
let smoothScroll = 0;
let pointerX = 0, pointerY = 0;
let scrollMax = 1;

function renderContent() {
  story.innerHTML = "";
  dotsEl.innerHTML = "";
  CHAPTERS.forEach((ch, i) => {
    const align = i === CHAPTERS.length - 1 ? "panel--center" : (i % 2 === 1 ? "panel--right" : "");
    const sec = document.createElement("section");
    sec.className = "panel " + align;
    sec.dataset.step = i;
    sec.innerHTML =
      '<p class="kicker"></p>' +
      '<h2></h2>' +
      '<p class="lede"></p>';
    sec.querySelector(".kicker").textContent = ch.kicker;
    sec.querySelector("h2").textContent = ch.title;
    sec.querySelector(".lede").textContent = ch.lede;
    if (ch.pillars) {
      const ul = document.createElement("ul");
      ul.className = "pillars";
      ch.pillars.forEach((name, pi) => {
        const li = document.createElement("li");
        const dot = document.createElement("i");
        dot.style.background = PILLARS[pi] ? PILLARS[pi].hex : "#f5f3eb";
        dot.style.color = PILLARS[pi] ? PILLARS[pi].hex : "#f5f3eb";
        const span = document.createElement("span");
        span.textContent = name;
        li.append(dot, span);
        ul.appendChild(li);
      });
      sec.appendChild(ul);
    }
    story.appendChild(sec);

    const dot = document.createElement("i");
    dotsEl.appendChild(dot);
  });
  story.style.height = (CHAPTERS.length * 100) + "vh";
}

function updateScrollMax() {
  scrollMax = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
}

async function loadContent() {
  try {
    const res = await fetch("./content.json", { cache: "no-store" });
    if (!res.ok) throw new Error("bad status");
    const data = await res.json();
    if (data && Array.isArray(data.chapters) && data.chapters.length) CHAPTERS = data.chapters;
  } catch (e) {
    CHAPTERS = FALLBACK.chapters;
  }
  renderContent();
  updateScrollMax();
  start();
}
/* --- input / resize ------------------------------------------------------- */
window.addEventListener("pointermove", (e) => {
  pointerX = (e.clientX / window.innerWidth - 0.5) * 2;
  pointerY = (e.clientY / window.innerHeight - 0.5) * 2;
});

window.addEventListener("resize", () => {
  updateScrollMax();
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
});

/* --- animate -------------------------------------------------------------- */
const clock = new THREE.Clock();
const _waveDir = new THREE.Vector3(0.6, 0.3, 0.7).normalize();
const _cDim = new THREE.Color(C.indigo);
const _cBright = new THREE.Color(C.lime);
const _cWarm = new THREE.Color(C.saffron);
const _cCool = new THREE.Color(C.violet);
const _cCream = new THREE.Color(C.cream);
const _tmpCol = new THREE.Color();

function animate() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  // read scroll directly every frame (robust across browsers)
  scroll = clamp(window.scrollY / scrollMax, 0, 1);
  smoothScroll = lerp(smoothScroll, scroll, 0.08);

  // HUD + dots
  pct.textContent = String(Math.round(scroll * 100)).padStart(2, "0");
  const active = Math.round(scroll * (CHAPTERS.length - 1));
  Array.from(dotsEl.children).forEach((d, i) => d.classList.toggle("on", i === active));

  // chapter curves
  const breathe = 0.5 + 0.5 * Math.sin(t * (Math.PI * 2 / 4.5)); // slow meditative breath
  const binduIn = smooth(0.0, 0.08, smoothScroll);
  const ancient = smooth(0.08, 0.34, smoothScroll);
  const pillars = smooth(0.26, 0.46, smoothScroll);
  const theNew = smooth(0.42, 0.68, smoothScroll);
  const union = smooth(0.66, 0.9, smoothScroll);
  const finale = smooth(0.86, 1.0, smoothScroll);

  // bindu — the single source, always breathing
  const bscale = 0.6 + binduIn * 0.4 + breathe * 0.2 + finale * 0.4;
  binduMesh.scale.setScalar(bscale);
  binduMesh.userData.halo.material.opacity = 0.2 + binduIn * 0.25 + finale * 0.25;
  binduMesh.userData.halo.material.color.lerpColors(_cWarm, _cCream, union);

  // mandala — lotus/yantra blooms with the Ancient
  const mscale = 0.001 + ancient * 6.2 + union * 0.9;
  mand.scale.setScalar(mscale * (1 + breathe * 0.015));
  mand.rotation.z += dt * (0.15 + smoothScroll * 0.25);
  // fade all transparent mandala materials with the ancient bloom, keep at union
  if (!mand.userData.bases) {
    mand.userData.bases = [];
    mand.traverse((o) => {
      if (o.material && o.material.transparent) {
        o.userData.baseOpacity = o.material.opacity;
        o.userData.baseColor = o.material.color ? o.material.color.getHex() : null;
        mand.userData.bases.push(o);
      }
    });
  }
  const mandGlow = clamp(ancient * (1 - smooth(0.5, 0.64, smoothScroll) * 0.7) + union * 0.6, 0, 1);
  mand.userData.bases.forEach((o) => {
    o.material.opacity = o.userData.baseOpacity * mandGlow;
    if (o.userData.baseColor != null && o.material.color) {
      _tmpCol.setHex(o.userData.baseColor);
      o.material.color.lerpColors(_tmpCol, _cCream, union * 0.35);
    }
  });

  // five pillars light up in sequence during the "Five Petals" chapter
  mand.userData.pillars.forEach((pmesh, i) => {
    const seq = smooth(0.26 + i * 0.04, 0.42 + i * 0.04, smoothScroll);
    const glow = clamp(ancient * 0.6 + seq, 0, 1);
    pmesh.material.opacity = pmesh.userData.baseOpacity + glow * 0.75;
    const s = 0.6 + glow * 0.4;
    pmesh.scale.setScalar(s);
    pmesh.rotation.z += dt * 0.05;
  });

  // ripples — the note (ancient, warm) becoming the signal (new, cool)
  const rip = clamp(ancient * 0.8 + theNew * 0.8, 0, 1);
  ripplesGroup.visible = rip > 0.01;
  ripplesGroup.userData.rings.forEach((ring, i) => {
    const ph = ring.userData.phase;
    const cycle = ((t * 0.16 + ph) % 1 + 1) % 1;
    const r = 0.3 + Math.pow(cycle, 1.6) * 4.2;
    ring.geometry.dispose();
    const cg = new THREE.BufferGeometry().setFromPoints((() => {
      const p = [];
      for (let k = 0; k <= 96; k++) {
        const a = (k / 96) * Math.PI * 2;
        p.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0));
      }
      return p;
    })());
    ring.geometry = cg;
    ring.material.opacity = (1 - cycle) * 0.5 * rip;
    ring.material.color.lerpColors(_cWarm, _cCool, clamp(theNew * 1.4, 0, 1));
  });

  // network grows; signal wave travels through nodes
  const { lines, nodes, pts, lineCount, nodeCount, colAttr, nodeCol } = net.userData;
  lines.geometry.setDrawRange(0, Math.floor(lineCount * theNew));
  nodes.geometry.setDrawRange(0, Math.floor(nodeCount * theNew));
  net.rotation.y += dt * 0.08;
  for (let i = 0; i < nodeCount; i++) {
    const p = pts[i];
    const d = p.x * _waveDir.x + p.y * _waveDir.y + p.z * _waveDir.z;
    const w = 0.5 + 0.5 * Math.sin(d * 1.8 - t * 2.4);
    _tmpCol.lerpColors(_cDim, _cBright, w);
    nodeCol[i * 3] = _tmpCol.r;
    nodeCol[i * 3 + 1] = _tmpCol.g;
    nodeCol[i * 3 + 2] = _tmpCol.b;
  }
  colAttr.needsUpdate = true;
  // union: bring the new toward the centre
  net.position.z = lerp(-0.5, -0.1, union);

  // molecule assembles, then joins the centre at union
  const mscale2 = 0.001 + theNew * 1.0 + union * 0.15;
  mol.scale.setScalar(mscale2);
  mol.rotation.y += dt * (0.4 - union * 0.3);
  mol.rotation.z += dt * (0.1 - union * 0.08);
  mol.position.z = lerp(2.4, 0.8, union);

  // soma — rises with the Ancient, yields to the New
  const somaGlow = clamp(smooth(0.1, 0.28, smoothScroll) * (1 - smooth(0.44, 0.58, smoothScroll)), 0, 1);
  somaMesh.scale.setScalar(0.001 + somaGlow * 0.85 * (1 + breathe * 0.05));
  somaMesh.rotation.y += dt * 0.15;
  if (!somaMesh.userData.bases) {
    somaMesh.userData.bases = [];
    somaMesh.traverse((o) => { if (o.material && o.material.transparent) { o.userData.baseOpacity = o.material.opacity; somaMesh.userData.bases.push(o); } });
  }
  somaMesh.userData.bases.forEach((o) => { o.material.opacity = o.userData.baseOpacity * somaGlow; });

  // stars drift
  stars.rotation.y += dt * 0.01;

  // camera dolly + parallax
  const camZ = lerp(16, 6.2, smoothScroll);
  camera.position.z = camZ;
  camera.position.x = pointerX * 0.6;
  camera.position.y = 0.5 + pointerY * 0.4 + Math.sin(t * 0.4) * 0.2;
  camera.lookAt(0, 0, 0);

  // fog eases with scroll; bloom swells at the union
  scene.fog.density = lerp(0.05, 0.03, smoothScroll);
  bloom.strength = lerp(1.25, 1.7, union + finale * 0.3);

  composer.render();
}

let started = false;
function start() {
  if (started) return;
  started = true;
  requestAnimationFrame(rafLoop);
  setInterval(() => { if (performance.now() - lastFrameAt > 250) animate(); }, 250);
}

let lastFrameAt = performance.now();
function rafLoop() {
  lastFrameAt = performance.now();
  animate();
  requestAnimationFrame(rafLoop);
}

// expose for console debugging / headless testing
window.__psycon = { scene, camera, mand, net, mol, somaMesh, binduMesh, ripplesGroup, tick: () => animate() };

loadContent();

