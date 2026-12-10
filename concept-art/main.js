import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

/* ----------------------------------------------------------------------------
   PsyCon concept art — "The Ancient. The New."
   A cluster of Psilocybe cubensis in the wild: the same fungus that the Veda
   came to call soma, and that today carries psilocybin — rendered as a
   cinematic, scroll-driven scene (dogstudio-inspired atmosphere).
   ------------------------------------------------------------------------- */

const C = {
  night: 0x0a0a12,
  fog: 0x0d0b12,
  cap: 0xb98a4a,
  capDark: 0x9c6b33,
  gill: 0x241a14,
  stem: 0xe6dcc8,
  annulus: 0xd9cdb4,
  bruise: 0x5a5f9a,
  bruiseGlow: 0x3f3f7a,
  violet: 0x6a5cff,
  lime: 0xc6f135,
  cream: 0xf5f3eb,
  warm: 0xffb777,
  warmSky: 0xffd9a0,
  cool: 0x6a5cff,
};

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/* --- renderer / scene / camera / composer --------------------------------- */
const mount = document.getElementById("scene");
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
mount.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(C.night);
scene.fog = new THREE.FogExp2(C.fog, 0.04);

const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 200);
camera.position.set(0, 3.4, 14);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.9, 0.65, 0.72);
composer.addPass(bloom);
composer.addPass(new OutputPass());

/* --- lights (dawn: warm key + cool rim) ------------------------------------ */
const ambient = new THREE.AmbientLight(0x1a2430, 0.5);
scene.add(ambient);

const hemi = new THREE.HemisphereLight(C.warmSky, 0x0a0a10, 0.45);
scene.add(hemi);

const key = new THREE.DirectionalLight(C.warm, 2.6);
key.position.set(6, 9, 6);
key.castShadow = true;
key.shadow.mapSize.set(1024, 1024);
key.shadow.camera.near = 1;
key.shadow.camera.far = 40;
key.shadow.camera.left = -7;
key.shadow.camera.right = 7;
key.shadow.camera.top = 7;
key.shadow.camera.bottom = -7;
key.shadow.bias = -0.0005;
key.shadow.normalBias = 0.02;
scene.add(key);

const rim = new THREE.DirectionalLight(C.cool, 0.6);
rim.position.set(-5, 3, -7);
scene.add(rim);

/* --- forest floor ---------------------------------------------------------- */
function ground() {
  const g = new THREE.PlaneGeometry(80, 80, 96, 96);
  g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const d = Math.sqrt(x * x + z * z);
    let y = Math.sin(x * 0.35) * Math.cos(z * 0.3) * 0.5
      + Math.sin(x * 0.12 + z * 0.18) * 0.9
      - d * 0.05;
    pos.setY(i, y);
  }
  g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ color: 0x0b0908, roughness: 0.95, metalness: 0 });
  const mesh = new THREE.Mesh(g, m);
  mesh.receiveShadow = true;
  return mesh;
}
/* --- backlight glow (dawn behind the cluster) ------------------------------ */
function radialTexture(inner, outer) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const ctx = c.getContext("2d");
  const grad = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0, inner);
  grad.addColorStop(1, outer);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

function backlight() {
  const tex = radialTexture("rgba(255,170,90,0.55)", "rgba(255,170,90,0)");
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(36, 36),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
  );
  m.position.set(0, 3.5, -9);
  m.name = "backlight";
  return m;
}

/* --- value-noise / fBm (seeded, dependency-free) --------------------------- */
function hash2(x, y, seed) {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return n - Math.floor(n);
}
function valueNoise(x, y, seed) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, seed), b = hash2(xi + 1, yi, seed);
  const c = hash2(xi, yi + 1, seed), d = hash2(xi + 1, yi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, seed, octaves = 4) {
  let v = 0, amp = 0.5, f = 1, tot = 0;
  for (let i = 0; i < octaves; i++) {
    v += amp * valueNoise(x * f, y * f, seed + i * 17.31);
    tot += amp;
    amp *= 0.5;
    f *= 2.03;
  }
  return v / tot; // ~0..1
}

function bufferGeom(positions, colors, indices) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

/* --- cap: a noisy surface of revolution (organic dome, wavy margin) -------- */
function capGeometry(capR, seed) {
  const capH = capR * 0.62;
  const rSeg = 44, cSeg = 40;
  // normalized profile: [r/capR, y/capH] — broad umbo at center, flaring rim
  const profile = [
    [0.00, 1.00], [0.22, 0.97], [0.48, 0.85], [0.68, 0.66],
    [0.83, 0.42], [0.94, 0.20], [1.00, 0.08],
  ];
  const curve = new THREE.CatmullRomCurve3(
    profile.map(([x, y]) => new THREE.Vector3(x, y, 0)),
    false, "catmullrom", 0.5
  );
  const positions = [], colors = [], indices = [];
  const cCenter = new THREE.Color(0x8a5a28); // darker, umbo
  const cMid = new THREE.Color(0xb98a4a);    // golden
  const cEdge = new THREE.Color(0xd9b878);   // pale margin
  const tmp = new THREE.Color();

  for (let i = 0; i <= rSeg; i++) {
    const t0 = i / rSeg;
    for (let j = 0; j < cSeg; j++) {
      const a0 = (j / cSeg) * Math.PI * 2;
      const nx = t0 * Math.cos(a0), ny = t0 * Math.sin(a0);
      // radial noise (pinch/extend the dome), angular noise (wavy margin),
      // normal noise (surface lumps)
      const radn = -Math.abs(fbm(nx * 1.6, ny * 1.6, seed) - 0.5) * 0.22;
      const t = clamp(t0 * (1 + radn), 0.004, 1);
      const angn = (fbm(nx * 1.6 + 11, ny * 1.6 + 11, seed + 3) - 0.5) * 0.30;
      const a = a0 + angn;
      const pt = curve.getPointAt(t);
      const rr = pt.x * capR;
      const y = pt.y * capH;
      const lump = (fbm(nx * 2 + 23, ny * 2 + 23, seed + 9) - 0.5) * 0.16 * capR * t;
      positions.push(Math.cos(a) * (rr + lump), y, Math.sin(a) * (rr + lump));

      // mottled colour: dark umbo -> golden mid -> pale rim
      tmp.copy(cMid).lerp(cEdge, clamp(t * 1.15, 0, 1));
      if (t < 0.3) tmp.lerp(cCenter, 1 - t / 0.3);
      const mottle = 0.82 + fbm(nx * 3 + 37, ny * 3 + 37, seed + 21) * 0.36;
      tmp.multiplyScalar(mottle);
      colors.push(tmp.r, tmp.g, tmp.b);
    }
  }
  for (let i = 0; i < rSeg; i++) {
    for (let j = 0; j < cSeg; j++) {
      const a = i * cSeg + j;
      const b = i * cSeg + (j + 1) % cSeg;
      const c = (i + 1) * cSeg + j;
      const d = (i + 1) * cSeg + (j + 1) % cSeg;
      indices.push(a, b, c, b, d, c);
    }
  }
  return bufferGeom(positions, colors, indices);
}

/* --- gills: radiating lamellae under the cap ------------------------------- */
function gillsGeometry(innerR, outerR, seed) {
  const seg = 72;
  const positions = [], colors = [], indices = [];
  const dark = new THREE.Color(0x241a14);
  const lam = new THREE.Color(0x4a3a28);
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    const c = Math.cos(a), s = Math.sin(a);
    positions.push(c * innerR, 0, s * innerR);
    positions.push(c * outerR, 0, s * outerR);
    const col = (i % 4 < 2) ? lam : dark;
    colors.push(col.r, col.g, col.b, col.r, col.g, col.b);
  }
  for (let i = 0; i < seg; i++) {
    const a = i * 2, b = i * 2 + 1, c = i * 2 + 2, d = i * 2 + 3;
    indices.push(a, b, c, b, d, c);
  }
  const g = bufferGeom(positions, colors, indices);
  g.rotateX(-Math.PI / 2);
  return g;
}

/* --- stipe: noisy tapered stem with a bulbous base ------------------------- */
function stipeGeometry(height, baseR, topR, seed) {
  const vSeg = 30, rSeg = 24;
  const positions = [], colors = [], indices = [];
  const base = new THREE.Color(0xe6dcc8);
  const top = new THREE.Color(0xf3ead8);
  const tmp = new THREE.Color();
  for (let i = 0; i <= vSeg; i++) {
    const t = i / vSeg;
    let r = lerp(baseR, topR, t) * (1 + (1 - t) * (1 - t) * 0.55);
    r *= 1 + (fbm(Math.cos(t * 5.0) * 1.8, t * 4.0, seed) - 0.5) * 0.14;
    const cx = (fbm(t * 3, 1.0, seed + 5) - 0.5) * 0.06;
    const cz = (fbm(1.0, t * 3, seed + 7) - 0.5) * 0.06;
    const y = t * height;
    for (let j = 0; j < rSeg; j++) {
      const a = (j / rSeg) * Math.PI * 2;
      positions.push(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r);
      tmp.copy(base).lerp(top, t);
      tmp.multiplyScalar(0.9 + fbm(Math.cos(a) * 1.6, t * 3, seed + 11) * 0.2);
      colors.push(tmp.r, tmp.g, tmp.b);
    }
  }
  for (let i = 0; i < vSeg; i++) {
    for (let j = 0; j < rSeg; j++) {
      const a = i * rSeg + j;
      const b = i * rSeg + (j + 1) % rSeg;
      const c = (i + 1) * rSeg + j;
      const d = (i + 1) * rSeg + (j + 1) % rSeg;
      indices.push(a, b, c, b, d, c);
    }
  }
  return bufferGeom(positions, colors, indices);
}

/* --- mushroom builder (Psilocybe cubensis) --------------------------------- */
function cubensis({ capR = 1, stemH = 2, stemR = 0.22, tilt = 0, seed = 0 } = {}) {
  const g = new THREE.Group();
  const capH = capR * 0.62;

  const cap = new THREE.Mesh(
    capGeometry(capR, seed),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0 })
  );
  cap.position.y = stemH;
  cap.castShadow = true;
  g.add(cap);

  const gills = new THREE.Mesh(
    gillsGeometry(stemR * 1.15, capR * 0.95, seed),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide })
  );
  gills.position.y = stemH - capR * 0.04;
  g.add(gills);

  const stem = new THREE.Mesh(
    stipeGeometry(stemH, stemR * 1.5, stemR * 0.82, seed),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.68 })
  );
  stem.castShadow = true;
  g.add(stem);

  // annulus — thin flared veil remnant
  const annulus = new THREE.Mesh(
    new THREE.CylinderGeometry(stemR * 1.05, stemR * 1.5, stemH * 0.14, 24, 1, true),
    new THREE.MeshStandardMaterial({ color: C.annulus, roughness: 0.85, side: THREE.DoubleSide })
  );
  annulus.position.y = stemH * 0.58;
  g.add(annulus);

  // blue bruising at the base — the mark of psilocybin (glows under bloom)
  const bruise = new THREE.Mesh(
    new THREE.CylinderGeometry(stemR * 1.44, stemR * 1.6, stemH * 0.26, 24),
    new THREE.MeshStandardMaterial({
      color: C.bruise, roughness: 0.55,
      emissive: C.bruiseGlow, emissiveIntensity: 0.35,
    })
  );
  bruise.position.y = stemH * 0.12;
  g.add(bruise);

  g.rotation.z = tilt;
  g.userData = { cap, bruise, stemH, capR };
  return g;
}

/* --- the cluster: five main caps (the pillars) + a few smaller ones -------- */
function cluster() {
  const g = new THREE.Group();
  const main = [
    { x: 0, z: 0, capR: 1.05, stemH: 2.3, tilt: 0.04 },
    { x: 1.05, z: -0.45, capR: 0.74, stemH: 1.75, tilt: -0.2 },
    { x: -1.15, z: 0.3, capR: 0.62, stemH: 1.45, tilt: 0.24 },
    { x: -0.4, z: -1.15, capR: 0.88, stemH: 1.95, tilt: -0.07 },
    { x: 0.55, z: 1.05, capR: 0.5, stemH: 1.2, tilt: 0.14 },
  ];
  const back = [
    { x: 1.5, z: 0.8, capR: 0.4, stemH: 0.95, tilt: 0.12 },
    { x: -0.95, z: 1.2, capR: 0.34, stemH: 0.7, tilt: -0.05 },
    { x: -1.7, z: -0.6, capR: 0.3, stemH: 0.6, tilt: -0.1 },
  ];
  let seed = 1;
  const mains = [];
  main.forEach((d) => {
    const m = cubensis({ ...d, seed: seed++ });
    m.position.set(d.x, 0, d.z);
    m.rotation.y = Math.random() * Math.PI * 2;
    m.userData.phase = Math.random() * Math.PI * 2;
    g.add(m);
    mains.push(m);
  });
  back.forEach((d) => {
    const m = cubensis({ ...d, seed: seed++ });
    m.position.set(d.x, 0, d.z);
    m.rotation.y = Math.random() * Math.PI * 2;
    m.userData.phase = Math.random() * Math.PI * 2;
    g.add(m);
  });
  // a couple of pins just breaking the surface
  const pinMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42 });
  [[1.9, 0.4], [-2.0, 0.7], [0.3, 1.7]].forEach(([x, z]) => {
    const p = new THREE.Mesh(capGeometry(0.26, seed++), pinMat);
    p.position.set(x, 0.06, z);
    g.add(p);
  });
  g.userData = { mains };
  return g;
}

/* --- drifting spores -------------------------------------------------------- */
function spores(count = 320) {
  const pos = new Float32Array(count * 3);
  const base = new Float32Array(count * 3);
  const spd = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    base[i * 3] = (Math.random() - 0.5) * 9;
    base[i * 3 + 1] = Math.random() * 5;
    base[i * 3 + 2] = (Math.random() - 0.5) * 9;
    pos[i * 3] = base[i * 3];
    pos[i * 3 + 1] = base[i * 3 + 1];
    pos[i * 3 + 2] = base[i * 3 + 2];
    spd[i] = 0.15 + Math.random() * 0.4;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    color: C.cream, size: 0.05, transparent: true, opacity: 0.55,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const p = new THREE.Points(geo, mat);
  p.userData = { base, spd, count };
  return p;
}
/* --- build the world ------------------------------------------------------ */
scene.add(ground());
scene.add(backlight());
const mushrooms = cluster();
mushrooms.position.y = -0.1;
scene.add(mushrooms);
const sporeField = spores();
sporeField.position.y = 0.4;
scene.add(sporeField);

/* --- content: render chapters + dots ------------------------------------- */
const PILLAR_COLORS = ["#6a5cff", "#2a9d8f", "#ff9933", "#c6f135", "#ffb703"];

const FALLBACK = {
  chapters: [
    { kicker: "PsyCon Delhi 2027", title: "Two days. Two halls.", lede: "One conversation — an evidence-based forum on psychedelic science, harm reduction and the future of consciousness, at Bharat Mandapam, New Delhi." },
    { kicker: "The Ancient · Soma", title: "The Ancient", lede: "A cluster of Psilocybe cubensis in the wild — the same fungus the Veda came to call soma. Golden caps, pale stems, growing where the light barely reaches." },
    { kicker: "The Five Pillars", title: "Five caps", lede: "One design, held by five pillars:", pillars: ["Psychedelic Science", "Harm Reduction & Public Health", "Consciousness & Contemplation", "AI & the Future of Wellbeing", "Law, Policy & Ethics"] },
    { kicker: "The New · Psilocybin", title: "The New", lede: "Blue bruising — the mark of psilocybin. From fungus to medicine, the psychedelic renaissance." },
    { kicker: "The Union", title: "Medicine meets wisdom", lede: "The sacred fungus and the modern molecule are one. Spores rise; the two streams become a single breath." },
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
    sec.innerHTML = '<p class="kicker"></p><h2></h2><p class="lede"></p>';
    sec.querySelector(".kicker").textContent = ch.kicker;
    sec.querySelector("h2").textContent = ch.title;
    sec.querySelector(".lede").textContent = ch.lede;
    if (ch.pillars) {
      const ul = document.createElement("ul");
      ul.className = "pillars";
      ch.pillars.forEach((name, pi) => {
        const li = document.createElement("li");
        const dot = document.createElement("i");
        dot.style.background = PILLAR_COLORS[pi] || "#f5f3eb";
        dot.style.color = PILLAR_COLORS[pi] || "#f5f3eb";
        const span = document.createElement("span");
        span.textContent = name;
        li.append(dot, span);
        ul.appendChild(li);
      });
      sec.appendChild(ul);
    }
    story.appendChild(sec);
    dotsEl.appendChild(document.createElement("i"));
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
const camStart = new THREE.Vector3(0, 3.4, 14);
const camEnd = new THREE.Vector3(0, 1.7, 5.7);
const lookStart = new THREE.Vector3(0, 1.2, 0);
const lookEnd = new THREE.Vector3(0, 1.7, 0);
const _look = new THREE.Vector3();

const bruiseMats = [];
mushrooms.traverse((o) => {
  if (o.userData && o.userData.bruise) bruiseMats.push(o.userData.bruise.material);
});

function animate() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  scroll = clamp(window.scrollY / scrollMax, 0, 1);
  smoothScroll = lerp(smoothScroll, scroll, 0.06);

  pct.textContent = String(Math.round(scroll * 100)).padStart(2, "0");
  const active = Math.round(scroll * (CHAPTERS.length - 1));
  Array.from(dotsEl.children).forEach((d, i) => d.classList.toggle("on", i === active));

  const ancient = smooth(0.06, 0.34, smoothScroll);
  const pillars = smooth(0.28, 0.46, smoothScroll);
  const theNew = smooth(0.44, 0.68, smoothScroll);
  const union = smooth(0.66, 0.9, smoothScroll);
  const finale = smooth(0.86, 1.0, smoothScroll);

  // camera — slow cinematic dolly in, then settle close on the caps
  camera.position.lerpVectors(camStart, camEnd, smoothScroll);
  camera.position.x += pointerX * 0.5 + Math.sin(t * 0.22) * 0.16;
  camera.position.y += pointerY * 0.3 + Math.sin(t * 0.3) * 0.12;
  _look.lerpVectors(lookStart, lookEnd, smoothScroll);
  _look.x += pointerX * 0.2;
  camera.lookAt(_look);

  // light: warm dawn rises with the Ancient, cool psilocybin light with the New
  key.intensity = 1.6 + ancient * 1.2 + finale * 0.3;
  rim.intensity = 0.35 + theNew * 1.7 + union * 0.6;
  rim.color.setHex(theNew > 0.02 ? C.violet : C.cool);

  // blue bruising glows as psilocybin enters the story
  const bruiseIntensity = 0.35 + theNew * 1.9 + union * 1.0;
  bruiseMats.forEach((m) => { m.emissiveIntensity = bruiseIntensity; });

  // spores drift upward, thickening toward the New
  const pa = sporeField.geometry.attributes.position;
  const { base, spd, count } = sporeField.userData;
  for (let i = 0; i < count; i++) {
    pa.setX(i, base[i * 3] + Math.sin(t * 0.4 + i) * 0.25);
    pa.setZ(i, base[i * 3 + 2] + Math.cos(t * 0.35 + i) * 0.25);
    pa.setY(i, ((base[i * 3 + 1] + t * spd[i]) % 5));
  }
  pa.needsUpdate = true;
  sporeField.material.opacity = 0.18 + theNew * 0.3 + union * 0.2 + finale * 0.12;

  // gentle sway on each mushroom
  mushrooms.children.forEach((m) => {
    if (m.isMesh || !m.userData.phase) return;
    m.rotation.x = Math.sin(t * 0.5 + m.userData.phase) * 0.012;
  });

  scene.fog.density = lerp(0.046, 0.02, smoothScroll);
  bloom.strength = 0.8 + union * 0.35;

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

window.__psycon = { scene, camera, mushrooms, sporeField, tick: () => animate() };

loadContent();

