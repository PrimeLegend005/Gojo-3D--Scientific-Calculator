import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Calculator } from './calculatorEngine.js';
import { Graph3D } from './graph3D.js';
import { parseNL, listen } from './aiAssistant.js';

/* ---------- renderer, scene, bloom ---------- */
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x05060a);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(renderer), 0.04).texture;
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
camera.position.set(0, 6.5, 24);
const controls = new OrbitControls(camera, canvas);
Object.assign(controls, { enableDamping: true, minDistance: 10, maxDistance: 50, maxPolarAngle: Math.PI * 0.6 });
controls.target.set(0, 4, 0);
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.6, 0.5, 0.9));
composer.addPass(new OutputPass());
const L1 = new THREE.PointLight(0x33ccff, 90, 50), L2 = new THREE.PointLight(0xff44aa, 70, 50);
scene.add(new THREE.AmbientLight(0x6688aa, 0.5), L1, L2);

/* ---------- calculator body ---------- */
const calc = new Calculator();
const root = new THREE.Group(), body = new THREE.Group();
body.rotation.x = -0.3;
root.add(body); scene.add(root);

const W = 6.2, H = 9.4, D = 0.9;
const chassis = new THREE.Mesh(new RoundedBoxGeometry(W, H, D, 6, 0.3), new THREE.MeshPhysicalMaterial({
  color: 0x9cc8ff, roughness: 0.12, transmission: 0.9, thickness: 0.8, ior: 1.45, clearcoat: 1, envMapIntensity: 1.3 }));
const frame = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(W - 0.1, H - 0.1, D - 0.1)),
  new THREE.LineBasicMaterial({ color: new THREE.Color(0x43e0ff).multiplyScalar(2.2) }));
chassis.position.y = frame.position.y = 0.7;
body.add(chassis, frame);

/* ---------- 3D keys ---------- */
// [label, id (inserted text or action), kind]
const LAYOUT = [
  ['DEG', 'deg', 'f'], ['sin', 'sin(', 'f'], ['cos', 'cos(', 'f'], ['tan', 'tan(', 'f'], ['AC', 'AC', 'c'],
  ['log', 'log10(', 'f'], ['ln', 'log(', 'f'], ['√', 'sqrt(', 'f'], ['^', '^', 'o'], ['DEL', 'DEL', 'c'],
  ['x', 'x', 'v'], ['y', 'y', 'v'], ['π', 'pi', 'v'], ['e', 'e', 'v'], ['!', '!', 'o'],
  ['7', '7'], ['8', '8'], ['9', '9'], ['(', '(', 'o'], [')', ')', 'o'],
  ['4', '4'], ['5', '5'], ['6', '6'], ['×', '*', 'o'], ['÷', '/', 'o'],
  ['1', '1'], ['2', '2'], ['3', '3'], ['+', '+', 'o'], ['−', '-', 'o'],
  ['0', '0'], ['.', '.'], [',', ','], ['Ans', 'ans', 'v'], ['=', '=', 'eq'],
];
const COL = { n: 0x1d2733, o: 0x0d4a5c, f: 0x2b2352, v: 0x1c4a3a, c: 0x5a1c28, eq: 0x0b8fa8 };
const KW = 0.95, KH = 0.8, PX = 320 * Math.min(2, Math.max(1, devicePixelRatio)); // hi-DPI label textures
const keys = [], byId = {};

function label(k, text) {
  const c = k.cv, x = c.getContext('2d');
  x.clearRect(0, 0, c.width, c.height);
  x.fillStyle = '#d8f3ff'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = `600 ${c.height * (text.length > 2 ? 0.4 : 0.56)}px system-ui, sans-serif`;
  x.fillText(text, c.width / 2, c.height * 0.53);
  k.tex.needsUpdate = true;
}

LAYOUT.forEach(([text, id, kind = 'n'], i) => {
  const g = new THREE.Group(), z = D / 2 + 0.12;
  g.position.set((i % 5 - 2) * 1.1, 2.65 - ((i / 5) | 0) * 0.95, z);
  const mat = new THREE.MeshPhysicalMaterial({ color: COL[kind], roughness: 0.3, clearcoat: 1, emissive: COL[kind], emissiveIntensity: 0.05 });
  const mesh = new THREE.Mesh(new RoundedBoxGeometry(KW, KH, 0.3, 3, 0.08), mat);
  const cv = Object.assign(document.createElement('canvas'), { width: KW * PX, height: KH * PX });
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const lab = new THREE.Mesh(new THREE.PlaneGeometry(KW, KH), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false }));
  lab.position.z = 0.152;
  g.add(mesh, lab); body.add(g);
  const k = { id, kind, g, mesh, mat, cv, tex, z, p: 0, v: 0, t: 0 };
  mesh.userData.k = k;
  keys.push(k); byId[id] = k;
  label(k, text);
});

/* ---------- holographic display ---------- */
const dc = Object.assign(document.createElement('canvas'), { width: 1280, height: 418 });
const dx = dc.getContext('2d');
const dtex = new THREE.CanvasTexture(dc);
dtex.colorSpace = THREE.SRGBColorSpace; dtex.anisotropy = 8;
const screen = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 1.76), new THREE.MeshBasicMaterial({ map: dtex, toneMapped: false }));
screen.material.color.setScalar(1.8);            // >1 so the text blooms
screen.position.set(0, 4.2, D / 2 + 0.01);
body.add(screen);

const F = s => `${s}px ui-monospace, Menlo, Consolas, monospace`;
function fit(t, px, max) {
  let s = px; dx.font = F(s);
  while (dx.measureText(t).width > max && s > 18) dx.font = F((s -= 4));
}
function drawDisplay() {
  dx.fillStyle = '#031820'; dx.fillRect(0, 0, 1280, 418);
  dx.fillStyle = '#04283a';
  for (let y = 0; y < 418; y += 6) dx.fillRect(0, y, 1280, 1);       // scanlines
  dx.textBaseline = 'alphabetic';
  dx.font = F(34); dx.textAlign = 'left'; dx.fillStyle = '#4de';
  dx.fillText(calc.deg ? 'DEG' : 'RAD', 36, 58);
  dx.textAlign = 'right'; dx.fillStyle = '#6ac'; dx.fillText(calc.note, 1244, 58);
  const e = calc.expr || '0';
  dx.fillStyle = '#9ff'; fit(e, 72, 1200); dx.fillText(e, 1244, 200);
  dx.fillStyle = calc.error ? '#ff6b81' : '#fff'; fit(calc.result, 130, 1200); dx.fillText(calc.result, 1244, 355);
  dtex.needsUpdate = true;
}

/* ---------- 3D graph above the calculator ---------- */
const graph = new Graph3D(root);
graph.group.position.y = 9.6;
function refreshGraph(force) {
  if (!force && !calc.usesVars(calc.expr)) return;
  try { graph.setFunction(calc.compile(calc.expr)); } catch { /* half-typed expression: keep last surface */ }
}
function sync(force) { drawDisplay(); refreshGraph(force); }

/* ---------- audio ---------- */
let actx;
function beep(f) {
  actx ||= new AudioContext();
  if (actx.state === 'suspended') actx.resume();
  const t = actx.currentTime, o = actx.createOscillator(), g = actx.createGain();
  o.type = 'triangle';
  o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f / 3, t + 0.04);
  g.gain.setValueAtTime(0.07, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
  o.connect(g).connect(actx.destination); o.start(t); o.stop(t + 0.07);
}

/* ---------- key actions, raycasting, keyboard sync ---------- */
function act(id) {
  if (id === 'deg') {
    calc.deg = !calc.deg;
    label(byId.deg, calc.deg ? 'DEG' : 'RAD');
    if (!calc.done) calc.result = calc.preview();
  } else if (id === 'AC') calc.clear();
  else if (id === 'DEL') calc.del();
  else if (id === '=') calc.equals();
  else calc.input(id);
  sync(id === '=' || id === 'deg');
}

function press(k) {
  k.t = -0.14; k.v = -1.2;                       // spring target: key sinks, then released
  setTimeout(() => (k.t = 0), 110);
  beep(k.kind === 'eq' ? 1500 : 1000 + Math.random() * 200);
  act(k.id);
}

const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(), meshes = keys.map(k => k.mesh);
let hov = null;
function pick(e) {
  const r = canvas.getBoundingClientRect();
  ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ptr, camera);
  const h = ray.intersectObjects(meshes, false)[0];
  return h ? h.object.userData.k : null;
}
canvas.addEventListener('pointermove', e => { hov = pick(e); canvas.style.cursor = hov ? 'pointer' : 'grab'; });
canvas.addEventListener('pointerleave', () => (hov = null));
canvas.addEventListener('pointerdown', e => {          // capture phase: runs before OrbitControls
  const k = pick(e);
  if (k) { controls.enabled = false; press(k); }
}, true);
['pointerup', 'pointercancel'].forEach(t => addEventListener(t, () => (controls.enabled = true)));

addEventListener('keydown', e => {
  if (/INPUT|BUTTON/.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
  const id = { Enter: '=', Backspace: 'DEL', Escape: 'AC', Delete: 'AC' }[e.key] ?? (e.key.length === 1 ? e.key.toLowerCase() : e.key);
  const k = byId[id];
  if (k) { e.preventDefault(); press(k); }
  else if (/^[\w.,!^()+\-*/%\[\] ]$/.test(e.key)) { calc.input(e.key); sync(false); }
});

/* ---------- AI assistant (typed + voice) ---------- */
const q = document.getElementById('q'), msg = document.getElementById('msg'), mic = document.getElementById('mic');
function runAI(text) {
  const r = parseNL(text);
  if (!r) { msg.textContent = "Couldn't understand that. Try e.g. \"plot x squared minus y squared\"."; return; }
  try {
    calc.setExpr(r.expr);
    if (r.type === 'derivative') {
      const d = calc.derivative(r.expr);
      calc.setExpr(d); calc.note = `d/dx [${r.expr}]`; calc.result = d;
    } else if (r.type === 'eval') calc.equals();
    else calc.result = 'Plotted ▲';
    msg.textContent = `Understood as: ${r.expr}`;
  } catch (e) { calc.result = calc.err(e); calc.error = true; msg.textContent = calc.result; }
  sync(r.type !== 'eval');
}
document.getElementById('go').onclick = () => runAI(q.value);
q.onkeydown = e => e.key === 'Enter' && runAI(q.value);
let rec = null;
mic.onclick = () => {
  if (rec) return rec.stop();
  rec = listen(t => { q.value = t; runAI(t); }, on => { mic.classList.toggle('on', on); if (!on) rec = null; });
  if (!rec) msg.textContent = 'Speech recognition is not supported in this browser (try Chrome or Edge).';
};

/* ---------- resize, loop, disposal ---------- */
let lastFit = 24;
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false); composer.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  const fitD = Math.max(24, 10.5 / camera.aspect);   // keep the calculator fully visible on narrow screens
  camera.position.sub(controls.target).multiplyScalar(fitD / lastFit).add(controls.target);
  lastFit = fitD;
}
addEventListener('resize', resize);

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.033), t = clock.elapsedTime;
  root.position.y = Math.sin(t * 0.8) * 0.12;                       // gentle float
  L1.position.set(Math.cos(t * 0.5) * 9, 4 + Math.sin(t * 0.7) * 3, 8);
  L2.position.set(-Math.cos(t * 0.4) * 9, -2, 7);
  for (const k of keys) {                                            // spring-animated key travel + hover glow
    const lift = k === hov ? 0.04 : 0;
    k.v += ((k.t + lift - k.p) * 420 - k.v * 24) * dt;
    k.p += k.v * dt;
    k.g.position.z = k.z + k.p;
    k.mat.emissiveIntensity += ((k === hov ? 0.55 : 0.05) - k.mat.emissiveIntensity) * 0.25;
  }
  graph.update(dt); controls.update(); composer.render();
});

function dispose() {
  renderer.setAnimationLoop(null);
  scene.traverse(o => {
    o.geometry?.dispose();
    [].concat(o.material || []).forEach(m => { m.map?.dispose(); m.dispose(); });
  });
  composer.dispose(); controls.dispose(); renderer.dispose();
}
addEventListener('pagehide', dispose);

calc.note = 'graph: sin(x)*cos(y)';
graph.setFunction(calc.compile('sin(x)*cos(y)'));
resize(); drawDisplay();
