import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

/* ----------------------------------------------------------------------------
   PsyCon concept art — "The Ancient. The New."
   A scroll-driven Three.js scene: a spore becomes a mandala, a mycelial
   network, a molecule — and finally the union of ancient geometry and the new.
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

/* --- starfield ----------------------------------------------------------- */
function starfield() {
  const n = 900;
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 60;
    pos[i * 3 + 1] = (Math.random() - 0.5) * 40;
    pos[i * 3 + 2] = (Math.random() - 0.5) * 60 - 20;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const m = new THREE.PointsMaterial({
    color: C.cream, size: 0.08, transparent: true, opacity: 0.7,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const p = new THREE.Points(g, m);
  p.name = "stars";
  scene.add(p);
  return p;
}

/* --- mandala (Sri Yantra + lotus) ---------------------------------------- */
function petalShape(len, wid) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(wid, len * 0.3, wid, len * 0.82, 0, len);
  s.bezierCurveTo(-wid, len * 0.82, -wid, len * 0.3, 0, 0);
  return new THREE.ShapeGeometry(s, 10);
}

function petalRing(count, radius, len, wid, color) {
  const geo = petalShape(len, wid);
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide });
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
  return mesh;
}

function mandala() {
  const g = new THREE.Group();
  g.name = "mandala";

  const outer = petalRing(16, 4.4, 1.5, 0.42, C.kesar);
  const inner = petalRing(8, 3.2, 1.2, 0.38, C.marigold);
  g.add(outer, inner);

  // frame circles
  const circle = (r, color, opacity) => {
    const pts = [];
    for (let i = 0; i <= 128; i++) {
      const a = (i / 128) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0));
    }
    const cg = new THREE.BufferGeometry().setFromPoints(pts);
    const cm = new THREE.LineBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending });
    return new THREE.Line(cg, cm);
  };
  g.add(circle(4.9, C.saffron, 0.7), circle(3.6, C.saffron, 0.5));

  // 9 interlocking yantra triangles (4 up, 5 down), nested
  const tri = (size, up, color, opacity) => {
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
    const cm = new THREE.LineBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending });
    return new THREE.Line(cg, cm);
  };
  const sizes = [3.0, 2.7, 2.4, 2.1, 1.85, 1.6, 1.35, 1.1, 0.9];
  sizes.forEach((sz, i) => {
    const up = i % 2 === 0;
    g.add(tri(sz, up, i % 2 === 0 ? C.vermillion : C.saffron, 0.85));
  });

  // bindu (center point)
  const bindu = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 24, 24),
    new THREE.MeshBasicMaterial({ color: C.cream })
  );
  g.add(bindu);

  return g;
}

/* --- mushroom (Soma) ----------------------------------------------------- */
function mushroom() {
  const g = new THREE.Group();
  g.name = "mushroom";

  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(1.1, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: C.kesar })
  );
  cap.scale.y = 0.62;
  cap.position.y = 1.15;
  g.add(cap);

  // spots
  const spots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.12, 12, 12), new THREE.MeshBasicMaterial({ color: C.cream }), 14);
  const d = new THREE.Object3D();
  const spotPos = [];
  for (let i = 0; i < 14; i++) {
    const th = Math.random() * Math.PI * 2;
    const ph = Math.random() * Math.PI * 0.5;
    const r = 1.1 * Math.sin(ph);
    spotPos.push({ th, ph });
    d.position.set(Math.cos(th) * r * 0.92, 1.15 + Math.cos(ph) * 1.1 * 0.62 * 0.92, Math.sin(th) * r * 0.92);
    d.updateMatrix();
    spots.setMatrixAt(i, d.matrix);
  }
  g.add(spots);

  // glowing gills
  const gills = new THREE.Mesh(
    new THREE.ConeGeometry(1.0, 0.7, 48, 1, true),
    new THREE.MeshBasicMaterial({ color: C.lime, transparent: true, opacity: 0.9, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })
  );
  gills.position.y = 1.05;
  gills.rotation.x = Math.PI;
  g.add(gills);

  // stem
  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.5, 1.6, 32),
    new THREE.MeshBasicMaterial({ color: 0xead9b0 })
  );
  stem.position.y = 0.25;
  g.add(stem);

  // ring
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.42, 0.05, 12, 40),
    new THREE.MeshBasicMaterial({ color: 0xead9b0 })
  );
  ring.position.y = 0.72;
  ring.rotation.x = Math.PI / 2;
  g.add(ring);

  g.scale.setScalar(0.001);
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
  // edges within threshold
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

  const nodePos = new Float32Array(count * 3);
  pts.forEach((p, i) => { nodePos[i * 3] = p.x; nodePos[i * 3 + 1] = p.y; nodePos[i * 3 + 2] = p.z; });
  const nodeGeo = new THREE.BufferGeometry();
  nodeGeo.setAttribute("position", new THREE.BufferAttribute(nodePos, 3));
  const nodeMat = new THREE.PointsMaterial({
    color: 0xffffff, size: 0.09, transparent: true, opacity: 0.9,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const nodes = new THREE.Points(nodeGeo, nodeMat);

  const g = new THREE.Group();
  g.name = "network";
  g.add(lines, nodes);
  g.userData = { lines, nodes, lineCount: edges.length * 2, nodeCount: count };
  return g;
}

/* --- molecule (psilocin, stylised) --------------------------------------- */
function molecule() {
  const g = new THREE.Group();
  g.name = "molecule";

  const atomColor = {
    C: C.cream, N: C.peacock, O: C.lime, P: C.saffron,
  };
  const atomGeo = new THREE.SphereGeometry(0.16, 20, 20);
  const atoms = [
    // benzene ring (6)
    { p: [0, 1.0, 0], e: "C" }, { p: [0.866, 0.5, 0], e: "C" }, { p: [0.866, -0.5, 0], e: "C" },
    { p: [0, -1.0, 0], e: "C" }, { p: [-0.866, -0.5, 0], e: "C" }, { p: [-0.866, 0.5, 0], e: "C" },
    // pyrrole ring (fused, right side)
    { p: [1.35, 0.9, 0], e: "C" }, { p: [1.85, 0.3, 0], e: "N" }, { p: [1.55, -0.55, 0], e: "C" },
    // hydroxy (4-position)
    { p: [-0.4, 1.7, 0], e: "O" },
    // ethylamine side chain
    { p: [-1.4, -1.4, 0], e: "C" }, { p: [-1.9, -2.1, 0], e: "C" }, { p: [-1.4, -2.9, 0], e: "N" },
  ];
  const bonds = [
    [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0],       // benzene
    [1, 6], [6, 7], [7, 8], [8, 2],                        // pyrrole
    [5, 9],                                                // hydroxy
    [3, 10], [10, 11], [11, 12],                           // side chain
  ];

  const atomMat = new THREE.MeshBasicMaterial({ color: C.cream });
  const atomMats = {};
  atoms.forEach((a) => {
    const m = new THREE.Mesh(atomGeo, new THREE.MeshBasicMaterial({ color: atomColor[a.e] || C.cream }));
    m.position.set(...a.p);
    g.add(m);
  });

  const bondGeo = new THREE.CylinderGeometry(0.045, 0.045, 1, 10);
  const bondMat = new THREE.MeshBasicMaterial({ color: C.violet, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending });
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

/* --- build the world ------------------------------------------------------ */
const stars = starfield();
const mand = mandala();
mand.position.set(0, 0, -3);
scene.add(mand);

const mush = mushroom();
scene.add(mush);

const net = network(200, 5, C.violet);
net.position.set(0, 0, -0.5);
scene.add(net);

const mol = molecule();
scene.add(mol);

/* --- scroll state --------------------------------------------------------- */
const story = document.getElementById("story");
const pct = document.getElementById("pct");
const dots = Array.from(document.querySelectorAll(".dots i"));

let scroll = 0;
let smoothScroll = 0;
let pointerX = 0, pointerY = 0;
let scrollMax = 1;

function updateScrollMax() {
  scrollMax = Math.max(1, story.scrollHeight - window.innerHeight);
}
updateScrollMax();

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

function animate() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  // read scroll directly every frame (robust across browsers)
  scroll = clamp(window.scrollY / scrollMax, 0, 1);
  smoothScroll = lerp(smoothScroll, scroll, 0.08);

  // HUD
  pct.textContent = String(Math.round(scroll * 100)).padStart(2, "0");
  const active = Math.round(scroll * 4);
  dots.forEach((d, i) => d.classList.toggle("on", i === active));

  // chapter curves
  const bloomMush = smooth(0.02, 0.30, smoothScroll);
  const bloomMand = smooth(0.08, 0.42, smoothScroll);
  const netGrow = smooth(0.38, 0.74, smoothScroll);
  const molGrow = smooth(0.58, 0.88, smoothScroll);
  const union = smooth(0.85, 1.0, smoothScroll);

  // mandala: bloom in ancient, dim in middle, re-brighten at union
  const mandGlow = clamp(bloomMand * (1 - smooth(0.45, 0.65, smoothScroll) * 0.75) + union * 0.7, 0, 1);
  const mscale = 0.001 + bloomMand * 6.2 + union * 1.2;
  mand.scale.setScalar(mscale);
  mand.rotation.z += dt * (0.15 + smoothScroll * 0.25);
  // fade all mandala materials toward mandGlow (relative to their base opacity)
  if (!mand.userData.bases) {
    mand.userData.bases = [];
    mand.traverse((o) => {
      if (o.material && o.material.transparent) {
        o.userData.base = o.material.opacity;
        mand.userData.bases.push(o);
      }
    });
  }
  mand.userData.bases.forEach((o) => { o.material.opacity = o.userData.base * mandGlow; });

  // mushroom growth + gentle float/rotation (a small glowing spore at rest)
  mush.scale.setScalar(0.05 + bloomMush * 1.0);
  mush.rotation.y += dt * 0.3;
  mush.position.y = Math.sin(t * 0.8) * 0.25;

  // network grows
  const { lines, nodes, lineCount, nodeCount } = net.userData;
  lines.geometry.setDrawRange(0, Math.floor(lineCount * netGrow));
  nodes.geometry.setDrawRange(0, Math.floor(nodeCount * netGrow));
  net.rotation.y += dt * 0.08;

  // molecule
  const mscale2 = 0.001 + molGrow * 1.0 + union * 0.2;
  mol.scale.setScalar(mscale2);
  mol.rotation.y += dt * 0.4;
  mol.rotation.z += dt * 0.1;

  // stars drift
  stars.rotation.y += dt * 0.01;

  // camera dolly + parallax
  const camZ = lerp(16, 6.2, smoothScroll);
  camera.position.z = camZ;
  camera.position.x = pointerX * 0.6;
  camera.position.y = 0.5 + pointerY * 0.4 + Math.sin(t * 0.4) * 0.2;
  camera.lookAt(0, 0, 0);

  // fog density eases with scroll (reveal → immerse)
  scene.fog.density = lerp(0.05, 0.03, smoothScroll);

  composer.render();
}

let lastFrameAt = performance.now();
function rafLoop() {
  lastFrameAt = performance.now();
  animate();
  requestAnimationFrame(rafLoop);
}
requestAnimationFrame(rafLoop);

// Safety net: keep animating if rAF is throttled or paused (background tabs,
// low-power modes, some embedded webviews). No-op while rAF is healthy.
setInterval(() => {
  if (performance.now() - lastFrameAt > 250) animate();
}, 250);

// expose for console debugging / headless testing
window.__psycon = { scene, camera, mand, mush, net, mol, tick: () => animate() };
