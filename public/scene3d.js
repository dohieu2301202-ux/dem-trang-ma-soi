// Cảnh 3D: dân làng ngồi quanh đống lửa — xoay 360° hoặc góc nhìn thứ nhất (Three.js)
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const SKINS = ['#ffe0c2', '#f8cfa4', '#e8b086', '#c98e62', '#9c6643', '#6e452b'];
const HAIRS = ['#2b1d16', '#5a3825', '#a0522d', '#e2b65a', '#d9d9d9', '#c0392b', '#6c3ec9', '#2e86c1'];
const SHIRTS = ['#e74c3c', '#3498db', '#2ecc71', '#9b59b6', '#f39c12', '#1abc9c', '#e84393', '#34495e', '#d35400', '#16a085'];

const host = document.getElementById('stage3d');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true });
} catch (e) {
  console.warn('WebGL không khả dụng', e);
  window.Scene3D = null;
  document.body.classList.add('no-webgl');
  throw e;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
host.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 300);
camera.position.set(0, 9, 16);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 1, 0);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI / 2 - 0.06;
controls.minDistance = 4;
controls.maxDistance = 40;
controls.autoRotate = true;
controls.autoRotateSpeed = 0.5;
controls.enablePan = false;
controls.addEventListener('start', () => { controls.autoRotate = false; clearTimeout(controls._t); });
controls.addEventListener('end', () => { controls._t = setTimeout(() => (controls.autoRotate = true), 8000); });

// ---------------- Ánh sáng & bầu trời ----------------
const hemi = new THREE.HemisphereLight(0x8899ff, 0x223311, 0.35);
scene.add(hemi);
const skyLight = new THREE.DirectionalLight(0xaabbff, 0.5);
skyLight.position.set(-20, 30, -15);
skyLight.castShadow = true;
skyLight.shadow.mapSize.set(1024, 1024);
Object.assign(skyLight.shadow.camera, { left: -25, right: 25, top: 25, bottom: -25 });
scene.add(skyLight);

const fireLight = new THREE.PointLight(0xff8a2a, 40, 30, 1.6);
fireLight.position.set(0, 1.4, 0);
fireLight.castShadow = true;
fireLight.shadow.mapSize.set(512, 512);
scene.add(fireLight);

const starGeo = new THREE.BufferGeometry();
const starPos = [];
for (let i = 0; i < 1500; i++) {
  const v = new THREE.Vector3().randomDirection().multiplyScalar(150);
  if (v.y < 5) v.y = Math.abs(v.y) + 5;
  starPos.push(v.x, v.y, v.z);
}
starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.6, sizeAttenuation: true, transparent: true }));
scene.add(stars);

const moon = new THREE.Mesh(new THREE.SphereGeometry(5, 32, 16), new THREE.MeshBasicMaterial({ color: 0xfff6d0 }));
moon.position.set(-60, 70, -90);
scene.add(moon);
const sun = new THREE.Mesh(new THREE.SphereGeometry(6, 32, 16), new THREE.MeshBasicMaterial({ color: 0xffe066 }));
sun.position.set(60, 80, -90);
scene.add(sun);

// ---------------- Mặt đất, cây, nhà ----------------
const groundMat = new THREE.MeshStandardMaterial({ color: 0x2f5a2a, roughness: 1 });
const ground = new THREE.Mesh(new THREE.CircleGeometry(120, 64), groundMat);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);
const clearing = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshStandardMaterial({ color: 0x6b5233, roughness: 1 }));
clearing.rotation.x = -Math.PI / 2;
clearing.position.y = 0.01;
clearing.receiveShadow = true;
scene.add(clearing);

const rnd = (a, b) => a + Math.random() * (b - a);
const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4a2f1c, roughness: 1 });
const leafMats = [0x1e4d2b, 0x25603a, 0x2c6e33].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, flatShading: true }));
const forest = new THREE.Group();
scene.add(forest);
function plantForest(radius) {
  forest.clear();
  for (let i = 0; i < 110; i++) {
    const a = Math.random() * Math.PI * 2, r = rnd(radius + 13, 70);
    const t = new THREE.Group();
    const h = rnd(3, 6);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, h * 0.4, 6), trunkMat);
    trunk.position.y = h * 0.2;
    const leaf1 = new THREE.Mesh(new THREE.ConeGeometry(h * 0.35, h * 0.6, 7), leafMats[i % 3]);
    leaf1.position.y = h * 0.6;
    const leaf2 = new THREE.Mesh(new THREE.ConeGeometry(h * 0.26, h * 0.45, 7), leafMats[(i + 1) % 3]);
    leaf2.position.y = h * 0.9;
    [trunk, leaf1, leaf2].forEach((m) => { m.castShadow = true; t.add(m); });
    t.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    forest.add(t);
  }
  // Vài ngôi nhà nhỏ có cửa sổ sáng đèn
  const wall = new THREE.MeshStandardMaterial({ color: 0x8a5a3b, roughness: 1 });
  const roof = new THREE.MeshStandardMaterial({ color: 0x5b2a1e, roughness: 1, flatShading: true });
  const win = new THREE.MeshBasicMaterial({ color: 0xffc95a });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.4, r = radius + rnd(10, 13);
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(3, 2.2, 2.6), wall);
    body.position.y = 1.1;
    const top = new THREE.Mesh(new THREE.ConeGeometry(2.5, 1.6, 4), roof);
    top.position.y = 3; top.rotation.y = Math.PI / 4;
    const w = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.6), win);
    w.position.set(0, 1.3, 1.31);
    [body, top].forEach((m) => { m.castShadow = true; m.receiveShadow = true; g.add(m); });
    g.add(w);
    g.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    g.lookAt(0, 0, 0);
    forest.add(g);
  }
}

// ---------------- Đống lửa ----------------
const fire = new THREE.Group();
scene.add(fire);
const stoneMat = new THREE.MeshStandardMaterial({ color: 0x777777, roughness: 1, flatShading: true });
for (let i = 0; i < 10; i++) {
  const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28), stoneMat);
  const a = (i / 10) * Math.PI * 2;
  s.position.set(Math.cos(a) * 1.05, 0.15, Math.sin(a) * 1.05);
  s.castShadow = true;
  fire.add(s);
}
const logMat = new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 1 });
for (let i = 0; i < 4; i++) {
  const l = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 1.6, 8), logMat);
  l.rotation.z = Math.PI / 2 - 0.35;
  l.rotation.y = (i / 4) * Math.PI;
  l.position.y = 0.35;
  fire.add(l);
}
const flameMats = [0xffd04a, 0xff8a1e, 0xff4a12].map((c) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
const flames = [];
for (let i = 0; i < 7; i++) {
  const f = new THREE.Mesh(new THREE.ConeGeometry(rnd(0.18, 0.35), rnd(0.8, 1.5), 8), flameMats[i % 3]);
  const a = Math.random() * Math.PI * 2, r = i === 0 ? 0 : rnd(0.1, 0.35);
  f.position.set(Math.cos(a) * r, 0.7, Math.sin(a) * r);
  f.userData = { base: f.scale.clone(), ph: Math.random() * 10, h: f.geometry.parameters.height };
  flames.push(f);
  fire.add(f);
}
// Tàn lửa bay lên
const EMBERS = 70;
const emberGeo = new THREE.BufferGeometry();
const emberPos = new Float32Array(EMBERS * 3);
const emberVel = [];
for (let i = 0; i < EMBERS; i++) { resetEmber(i, true); }
function resetEmber(i, init) {
  emberPos[i * 3] = rnd(-0.3, 0.3); emberPos[i * 3 + 1] = init ? rnd(0.5, 5) : 0.6; emberPos[i * 3 + 2] = rnd(-0.3, 0.3);
  emberVel[i] = { x: rnd(-0.2, 0.2), y: rnd(0.8, 1.8), z: rnd(-0.2, 0.2) };
}
emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
const embers = new THREE.Points(emberGeo, new THREE.PointsMaterial({ color: 0xffa040, size: 0.09, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
fire.add(embers);

// ---------------- Nhân vật ----------------
const chars = new Map(); // id -> { group, body, mats, label, ring, seat, tomb, state }
const charRoot = new THREE.Group();
scene.add(charRoot);
const pickables = [];

function mat(color) { return new THREE.MeshStandardMaterial({ color, roughness: 0.75 }); }

function buildChar(p) {
  const a = p.avatar || {};
  const skin = mat(SKINS[(a.skin || 0) % 6]), hair = mat(HAIRS[(a.hair || 0) % 8]), shirt = mat(SHIRTS[(a.shirt || 0) % 10]);
  const pants = mat('#3b3550'), black = mat('#151515'), white = mat('#ffffff');
  const mats = { skin, hair, shirt, pants };
  const orig = Object.fromEntries(Object.entries(mats).map(([k, m]) => [k, m.color.clone()]));

  const group = new THREE.Group();      // vị trí ghế, hướng về đống lửa (+z = phía trước)
  const body = new THREE.Group();       // phần thân có thể ngã khi chết
  group.add(body);

  // Khúc gỗ làm ghế
  const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.45, 0.5, 10), logMat);
  seat.position.set(0, 0.25, -0.1);
  seat.castShadow = true; seat.receiveShadow = true;
  group.add(seat);

  const add = (geo, m, x, y, z, parent = body) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o; };
  // Chân (ngồi: đùi nằm ngang, cẳng chân thẳng đứng)
  add(new THREE.BoxGeometry(0.22, 0.2, 0.6), pants, -0.15, 0.6, 0.2);
  add(new THREE.BoxGeometry(0.22, 0.2, 0.6), pants, 0.15, 0.6, 0.2);
  add(new THREE.BoxGeometry(0.2, 0.55, 0.22), pants, -0.15, 0.28, 0.45);
  add(new THREE.BoxGeometry(0.2, 0.55, 0.22), pants, 0.15, 0.28, 0.45);
  add(new THREE.BoxGeometry(0.22, 0.1, 0.32), black, -0.15, 0.04, 0.52);
  add(new THREE.BoxGeometry(0.22, 0.1, 0.32), black, 0.15, 0.04, 0.52);
  // Thân & tay
  add(new THREE.CylinderGeometry(0.3, 0.38, 0.8, 12), shirt, 0, 1.08, -0.05);
  const armL = add(new THREE.CylinderGeometry(0.09, 0.09, 0.6, 8), shirt, -0.42, 1.05, 0.08);
  const armR = add(new THREE.CylinderGeometry(0.09, 0.09, 0.6, 8), shirt, 0.42, 1.05, 0.08);
  armL.rotation.x = armR.rotation.x = -0.7;
  add(new THREE.SphereGeometry(0.1, 8, 8), skin, -0.42, 0.82, 0.3);
  add(new THREE.SphereGeometry(0.1, 8, 8), skin, 0.42, 0.82, 0.3);
  // Đầu
  const head = new THREE.Group();
  head.position.set(0, 1.78, -0.03);
  body.add(head);
  add(new THREE.SphereGeometry(0.45, 20, 16), skin, 0, 0, 0, head);
  const hairCap = add(new THREE.SphereGeometry(0.48, 20, 12, 0, Math.PI * 2, 0, Math.PI * (0.38 + ((a.hairStyle || 0) % 3) * 0.06)), hair, 0, 0.02, -0.03, head);
  hairCap.rotation.x = -0.35;
  if ((a.hairStyle || 0) % 5 === 3) add(new THREE.SphereGeometry(0.17, 10, 8), hair, 0, 0.46, -0.12, head);
  if ((a.hairStyle || 0) % 5 === 1) { add(new THREE.BoxGeometry(0.12, 0.6, 0.25), hair, -0.4, -0.2, -0.12, head); add(new THREE.BoxGeometry(0.12, 0.6, 0.25), hair, 0.4, -0.2, -0.12, head); }
  const eyeL = add(new THREE.SphereGeometry(0.06, 8, 8), black, -0.15, 0.04, 0.41, head);
  const eyeR = add(new THREE.SphereGeometry(0.06, 8, 8), black, 0.15, 0.04, 0.41, head);
  add(new THREE.SphereGeometry(0.02, 6, 6), white, -0.13, 0.07, 0.46, head);
  add(new THREE.SphereGeometry(0.02, 6, 6), white, 0.17, 0.07, 0.46, head);
  const mouth = add(new THREE.TorusGeometry(0.07, 0.015, 6, 12, Math.PI), mat('#7a3b2e'), 0, -0.14, 0.42, head);
  mouth.rotation.z = Math.PI;
  // Phụ kiện
  const acc = (a.acc || 0) % 6;
  if (acc === 2) { add(new THREE.ConeGeometry(0.42, 0.6, 12), shirt, 0, 0.55, 0, head); }
  if (acc === 3) { add(new THREE.CylinderGeometry(0.3, 0.3, 0.2, 8, 1, true), mat('#f1c40f'), 0, 0.48, 0, head); }
  if (acc === 1) { add(new THREE.TorusGeometry(0.1, 0.018, 6, 16), black, -0.15, 0.04, 0.44, head); add(new THREE.TorusGeometry(0.1, 0.018, 6, 16), black, 0.15, 0.04, 0.44, head); }
  if (acc === 5) { add(new THREE.SphereGeometry(0.1, 8, 8), mat('#ff7eb6'), 0.32, 0.36, 0.05, head); }

  // Vòng sáng dưới chân (chọn mục tiêu / đang nói / đã chọn)
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.8, 32), new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(0, 0.03, 0.1);
  group.add(ring);

  // Bia mộ khi chết
  const tomb = new THREE.Group();
  const stoneM = new THREE.MeshStandardMaterial({ color: 0x9a9aa6, roughness: 1 });
  const slab = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.9, 0.18), stoneM);
  slab.position.y = 0.45;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.18, 16, 1, false, 0, Math.PI), stoneM);
  cap.rotation.x = Math.PI / 2; cap.rotation.y = Math.PI / 2; cap.position.y = 0.9;
  [slab, cap].forEach((m) => { m.castShadow = true; tomb.add(m); });
  tomb.position.set(0, 0, -0.9);
  tomb.visible = false;
  group.add(tomb);

  // Nhãn tên
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 192;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  label.scale.set(3.2, 1.2, 1);
  label.position.set(0, 3.15, 0);
  label.renderOrder = 10;
  group.add(label);

  group.traverse((o) => { if (o.isMesh) { o.userData.pid = p.id; pickables.push(o); } });
  charRoot.add(group);
  return { group, body, head, mats, orig, ring, tomb, label, canvas, tex, eyes: [eyeL, eyeR], fall: 0, labelKey: '', hop: Math.random() * 10 };
}

function drawLabel(c, p) {
  const key = JSON.stringify([p.idx, p.name, p.roleIcon, p.badges, p.alive, p.me, p.wolf, p.connected]);
  if (key === c.labelKey) return;
  c.labelKey = key;
  const ctx = c.canvas.getContext('2d');
  ctx.clearRect(0, 0, 512, 192);
  ctx.font = '600 44px "Baloo 2", "Segoe UI Emoji", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  // Huy hiệu phía trên
  if (p.badges.length) {
    const t = p.badges.join(' ');
    const w = Math.min(500, ctx.measureText(t).width + 30);
    ctx.fillStyle = 'rgba(224,65,58,.9)';
    roundRect(ctx, 256 - w / 2, 4, w, 62, 26); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillText(t, 256, 38);
  }
  const name = `${p.idx}. ${p.name}${p.roleIcon ? ' ' + p.roleIcon : ''}`;
  ctx.font = '700 46px "Baloo 2", "Segoe UI Emoji", sans-serif';
  const w = Math.min(508, ctx.measureText(name).width + 40);
  ctx.fillStyle = !p.alive ? 'rgba(60,60,70,.85)' : p.wolf ? 'rgba(110,20,25,.9)' : 'rgba(18,16,40,.85)';
  roundRect(ctx, 256 - w / 2, 92, w, 76, 34); ctx.fill();
  ctx.lineWidth = 5; ctx.strokeStyle = p.me ? '#ffd36b' : 'rgba(255,255,255,.25)'; ctx.stroke();
  ctx.fillStyle = p.me ? '#ffd36b' : p.alive ? '#fff' : '#bbb';
  ctx.fillText(name + (p.connected ? '' : ' 📴'), 256, 132, 490);
  c.tex.needsUpdate = true;
}
function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

// ---------------- Trạng thái ----------------
let view = { players: [], phase: 'lobby', myId: null };
let radius = 4, mode = localStorage.getItem('view3d') || 'orbit';
let speaking = new Set();
let night = true;
let mySeat = null;
let yaw = 0, pitch = -0.12;

function layout() {
  const n = Math.max(view.players.length, 4);
  const newR = Math.max(3.4, (n * 1.45) / (Math.PI * 2));
  if (Math.abs(newR - radius) > 0.01 || forest.children.length === 0) {
    radius = newR;
    controls.maxDistance = radius + 9;
    if (mode !== 'fpv') { camera.position.set(0, 5 + radius * 0.35, radius + 6.5); controls.update(); }
    clearing.scale.setScalar(radius + 2.2);
    plantForest(radius);
  }
  view.players.forEach((p, i) => {
    const c = chars.get(p.id);
    const a = (i / view.players.length) * Math.PI * 2 + Math.PI / 2;
    c.group.position.set(Math.cos(a) * radius, 0, Math.sin(a) * radius);
    c.group.lookAt(0, 0, 0);
    c.angle = a;
  });
}

function update(v) {
  const prevIds = view.players.map((p) => p.id).join();
  view = v;
  night = ['lobby', 'night', 'witch', 'reveal'].includes(v.phase);
  // thêm / bớt nhân vật
  const ids = new Set(v.players.map((p) => p.id));
  for (const [id, c] of chars) if (!ids.has(id)) { charRoot.remove(c.group); chars.delete(id); for (let i = pickables.length - 1; i >= 0; i--) if (pickables[i].userData.pid === id) pickables.splice(i, 1); }
  for (const p of v.players) if (!chars.has(p.id)) chars.set(p.id, buildChar(p));
  if (prevIds !== v.players.map((p) => p.id).join()) layout();
  for (const p of v.players) {
    const c = chars.get(p.id);
    c.p = p;
    drawLabel(c, p);
  }
  const me = v.players.find((p) => p.me);
  mySeat = me ? chars.get(me.id) : null;
  applyMode();
}

function setSpeaking(set) { speaking = new Set(set); }

function applyMode() {
  const fpv = mode === 'fpv' && mySeat;
  controls.enabled = !fpv;
  for (const [, c] of chars) c.group.visible = true;
  if (fpv) {
    mySeat.body.visible = false;   // ẩn thân mình trong góc nhìn thứ nhất
    mySeat.label.visible = false;
  } else if (mySeat) { mySeat.body.visible = true; mySeat.label.visible = true; }
  host.classList.toggle('fpv', !!fpv);
}

function setMode(m) {
  const was = mode;
  mode = m; localStorage.setItem('view3d', m);
  if (m === 'fpv' && was !== 'fpv') { yaw = 0; pitch = -0.12; }
  if (m === 'orbit' && was === 'fpv') { camera.position.set(0, 5 + radius * 0.35, radius + 6.5); controls.target.set(0, 1, 0); controls.update(); }
  applyMode();
}

// ---------------- Góc nhìn thứ nhất: kéo để nhìn quanh ----------------
let drag = null;
renderer.domElement.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY }; });
window.addEventListener('pointermove', (e) => {
  hover(e);
  if (!drag || !(mode === 'fpv' && mySeat)) return;
  yaw -= (e.clientX - drag.x) * 0.005;
  pitch = Math.max(-1.2, Math.min(1.0, pitch - (e.clientY - drag.y) * 0.004));
  drag.x = e.clientX; drag.y = e.clientY;
});
window.addEventListener('pointerup', (e) => {
  if (drag && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 6 && e.target === renderer.domElement) click(e);
  drag = null;
});
renderer.domElement.addEventListener('wheel', (e) => {
  if (mode !== 'fpv' || !mySeat) return;
  camera.fov = Math.max(30, Math.min(80, camera.fov + e.deltaY * 0.03));
  camera.updateProjectionMatrix();
}, { passive: true });

// ---------------- Chọn người bằng chuột ----------------
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
function pick(e) {
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(pickables.filter((o) => o.visible && isShown(o)), false)[0];
  return hit ? view.players.find((p) => p.id === hit.object.userData.pid) : null;
}
function isShown(o) { while (o) { if (!o.visible) return false; o = o.parent; } return true; }
let hovered = null;
function hover(e) {
  if (e.target !== renderer.domElement) { hovered = null; return; }
  const p = pick(e);
  hovered = p && p.target ? p.id : null;
  renderer.domElement.style.cursor = hovered ? 'pointer' : mode === 'fpv' ? 'grab' : 'default';
}
function click(e) {
  const p = pick(e);
  if (p && p.target && window.act) window.act(p.id);
}

// ---------------- Vòng lặp vẽ ----------------
const clock = new THREE.Clock();
const dayBg = new THREE.Color(0x8fd3ff), nightBg = new THREE.Color(0x0b0a24);
const tmp = new THREE.Vector3();
let k = night ? 1 : 0; // 1 = đêm
function resize() {
  const w = host.clientWidth, h = host.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(host);

function frame() {
  requestAnimationFrame(frame);
  if (!host.offsetParent) return; // đang ẩn
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;

  // chuyển ngày/đêm mượt
  k += ((night ? 1 : 0) - k) * Math.min(1, dt * 1.5);
  const bg = dayBg.clone().lerp(nightBg, k);
  scene.background = bg;
  scene.fog = scene.fog || new THREE.Fog(bg, 30, 90);
  scene.fog.color.copy(bg);
  stars.material.opacity = k;
  moon.visible = k > 0.3; sun.visible = k < 0.7;
  hemi.intensity = 0.25 + (1 - k) * 0.7;
  hemi.color.set(k > 0.5 ? 0x8899ff : 0xffffff);
  skyLight.intensity = 0.35 + (1 - k) * 1.6;
  skyLight.color.set(k > 0.5 ? 0x8fa2ff : 0xfff1d6);
  groundMat.color.set(k > 0.5 ? 0x234620 : 0x4f8f3e);

  // lửa bập bùng
  const flick = 0.85 + Math.sin(t * 13) * 0.07 + Math.sin(t * 7.3) * 0.06 + Math.random() * 0.05;
  fireLight.intensity = (18 + k * 30) * flick;
  flames.forEach((f, i) => {
    const s = 0.85 + Math.sin(t * (8 + i) + f.userData.ph) * 0.18;
    f.scale.set(1 + Math.sin(t * 6 + i) * 0.1, s, 1 + Math.cos(t * 7 + i) * 0.1);
    f.position.y = 0.45 + (f.userData.h * s) / 2;
    f.rotation.y += dt * (i % 2 ? 1 : -1);
  });
  for (let i = 0; i < EMBERS; i++) {
    emberPos[i * 3] += emberVel[i].x * dt; emberPos[i * 3 + 1] += emberVel[i].y * dt; emberPos[i * 3 + 2] += emberVel[i].z * dt;
    if (emberPos[i * 3 + 1] > 6) resetEmber(i);
  }
  emberGeo.attributes.position.needsUpdate = true;

  // nhân vật
  for (const [id, c] of chars) {
    const p = c.p; if (!p) continue;
    // ngã khi chết (chờ hiệu ứng đánh trúng xong mới ngã)
    const deadNow = !p.alive && performance.now() >= (c.holdUntil || 0);
    if (deadNow !== c.shownDead) {
      c.shownDead = deadNow;
      for (const key of Object.keys(c.mats)) c.mats[key].color.copy(deadNow ? c.orig[key].clone().lerp(new THREE.Color('#777'), 0.75) : c.orig[key]);
      c.tomb.visible = deadNow;
    }
    c.fall += ((deadNow ? 1 : 0) - c.fall) * Math.min(1, dt * 3);
    c.body.rotation.x = -c.fall * 1.45;
    c.body.position.z = -c.fall * 0.3;
    c.body.position.y = -c.fall * 0.3;
    // thở nhẹ / nhún khi nói
    const talking = speaking.has(id);
    c.hop += dt * (talking ? 14 : 2);
    c.head.position.y = 1.78 + (p.alive ? Math.sin(c.hop) * (talking ? 0.05 : 0.015) : 0);
    // nhắm mắt khi ngủ ban đêm (trừ sói đang hoạt động)
    const sleeping = p.alive && (view.phase === 'night' || view.phase === 'witch') && !p.wolf;
    c.eyes.forEach((e) => (e.scale.y = sleeping ? 0.15 : 1));
    // vòng sáng
    let color = null, op = 0;
    if (talking) { color = 0x45dd96; op = 0.9; }
    if (p.target) { color = 0xffd36b; op = 0.45 + Math.sin(t * 5) * 0.25; }
    if (hovered === id) { color = 0xffd36b; op = 1; }
    if (p.selected) { color = 0xe0413a; op = 1; }
    c.ring.material.opacity = op;
    if (color) c.ring.material.color.set(color);
    c.label.position.y = 3.15 - c.fall * 1.6;
  }

  // máy quay
  if (mode === 'fpv' && mySeat) {
    const g = mySeat.group;
    const eye = tmp.set(0, 1.85, 0.1).applyMatrix4(g.matrixWorld);
    camera.position.copy(eye);
    const base = Math.atan2(-g.position.x, -g.position.z); // hướng nhìn về đống lửa
    const dir = new THREE.Vector3(Math.sin(base + yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(base + yaw) * Math.cos(pitch));
    camera.lookAt(eye.clone().add(dir));
  } else {
    controls.update();
  }
  updateEffects(dt);
  if (flashT > 0) {
    flashT = Math.max(0, flashT - dt * 1.2);
    fireLight.color.set(0xff8a2a).lerp(flashColor, flashT);
    fireLight.intensity *= 1 + flashT * 2;
  } else fireLight.color.set(0xff8a2a);
  renderer.render(scene, camera);
}

// ================= Hiệu ứng theo vai trò =================
const effects = [];
const emojiTex = new Map();
function emojiTexture(e) {
  if (emojiTex.has(e)) return emojiTex.get(e);
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.font = '100px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(e, 64, 70);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  emojiTex.set(e, t); return t;
}
function emojiSprite(e, size = 1) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTexture(e), transparent: true, depthWrite: false, depthTest: false }));
  s.scale.set(size, size, 1); s.renderOrder = 20;
  return s;
}
let clawTex = null;
function clawTexture() {
  if (clawTex) return clawTex;
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.strokeStyle = '#ff2a2a'; g.lineCap = 'round'; g.shadowColor = '#ff0000'; g.shadowBlur = 18;
  for (let i = 0; i < 3; i++) {
    g.lineWidth = 18 - i * 2;
    g.beginPath(); g.moveTo(60 + i * 50, 30); g.quadraticCurveTo(90 + i * 50, 128, 70 + i * 50, 226); g.stroke();
  }
  clawTex = new THREE.CanvasTexture(c); clawTex.colorSpace = THREE.SRGBColorSpace;
  return clawTex;
}
function headPos(id, y = 1.8) {
  const c = chars.get(id); if (!c) return null;
  c.group.updateMatrixWorld();
  return new THREE.Vector3(0, y, 0.05).applyMatrix4(c.group.matrixWorld);
}
// Hạt bung ra
function burst(pos, { color = 0xff3030, count = 40, speed = 3, up = 1.5, gravity = -4, size = 0.12, dur = 1.4, rise = false } = {}) {
  const geo = new THREE.BufferGeometry();
  const p = new Float32Array(count * 3), v = [];
  for (let i = 0; i < count; i++) {
    p[i * 3] = pos.x; p[i * 3 + 1] = pos.y; p[i * 3 + 2] = pos.z;
    const d = new THREE.Vector3().randomDirection().multiplyScalar(speed * (0.3 + Math.random() * 0.7));
    if (rise) { d.x *= 0.25; d.z *= 0.25; d.y = Math.abs(d.y) * 0.6 + 0.4; }
    d.y += up * Math.random();
    v.push(d);
  }
  geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const m = new THREE.PointsMaterial({ color, size, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const pts = new THREE.Points(geo, m);
  scene.add(pts);
  addFx(dur, (k, dt) => {
    for (let i = 0; i < count; i++) {
      v[i].y += gravity * dt * (rise ? 0 : 1);
      p[i * 3] += v[i].x * dt; p[i * 3 + 1] += v[i].y * dt; p[i * 3 + 2] += v[i].z * dt;
      if (rise) p[i * 3] += Math.sin(k * 20 + i) * 0.01;
    }
    geo.attributes.position.needsUpdate = true;
    m.opacity = 1 - k;
  }, () => { scene.remove(pts); geo.dispose(); m.dispose(); });
}
function addFx(dur, step, end, delay = 0) { effects.push({ t: -delay, dur, step, end }); }
function updateEffects(dt) {
  for (let i = effects.length - 1; i >= 0; i--) {
    const e = effects[i];
    e.t += dt;
    if (e.t < 0) continue;
    const k = Math.min(1, e.t / e.dur);
    e.step(k, dt);
    if (k >= 1) { e.end && e.end(); effects.splice(i, 1); }
  }
}
function floatSprite(emoji, pos, { size = 1, dur = 2, rise = 1, delay = 0, pop = true } = {}) {
  const s = emojiSprite(emoji, size);
  s.visible = false;
  scene.add(s);
  addFx(dur, (k) => {
    s.visible = true;
    s.position.set(pos.x, pos.y + rise * k, pos.z);
    const sc = size * (pop ? Math.min(1, k * 6) * (1 + Math.sin(Math.min(1, k * 6) * Math.PI) * 0.3) : 1);
    s.scale.set(sc, sc, 1);
    s.material.opacity = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1;
  }, () => scene.remove(s), delay);
  return s;
}
let flashColor = null, flashT = 0;
function fireFlash(color) { flashColor = new THREE.Color(color); flashT = 1; }

// Vật bay từ A đến B theo đường cong
function projectile(obj, from, to, { dur = 0.8, arc = 1.5, onHit, spin = 0, orient = false } = {}) {
  scene.add(obj);
  const mid = from.clone().lerp(to, 0.5); mid.y += arc;
  const curve = new THREE.QuadraticBezierCurve3(from, mid, to);
  addFx(dur, (k) => {
    const pt = curve.getPoint(k);
    obj.position.copy(pt);
    if (orient) obj.lookAt(curve.getPoint(Math.min(1, k + 0.02)));
    if (spin) obj.rotation.z += spin;
  }, () => { scene.remove(obj); onHit && onHit(); });
}

const FX = {
  // Sói cắn chết: sói lao từ bìa rừng tới, vết cào đỏ, máu bắn
  wolf(target) {
    const hp = headPos(target); if (!hp) return;
    const out = hp.clone().setY(0).normalize().multiplyScalar(radius + 9); out.y = 2.5;
    const wolf = emojiSprite('🐺', 1.8);
    projectile(wolf, out, hp.clone().add(new THREE.Vector3(0, 0.3, 0)), { dur: 0.9, arc: 3, onHit: () => {
      const claw = new THREE.Sprite(new THREE.SpriteMaterial({ map: clawTexture(), transparent: true, depthTest: false, depthWrite: false }));
      claw.renderOrder = 21; scene.add(claw); claw.position.copy(hp);
      addFx(1.6, (k) => { const s = 0.5 + Math.min(1, k * 5) * 1.6; claw.scale.set(s, s, 1); claw.material.opacity = k > 0.6 ? 1 - (k - 0.6) / 0.4 : 1; }, () => scene.remove(claw));
      burst(hp, { color: 0xc4001a, count: 60, speed: 3.5, size: 0.14 });
      fireFlash(0xff0000);
    } });
  },
  // Trúng độc: bong bóng xanh tím bốc lên, đầu lâu
  poison(target) {
    const hp = headPos(target, 1); if (!hp) return;
    burst(hp, { color: 0x7dff4a, count: 50, speed: 0.8, rise: true, size: 0.16, dur: 2.4 });
    burst(hp, { color: 0xb34dff, count: 40, speed: 0.6, rise: true, size: 0.2, dur: 2.6 });
    floatSprite('☠️', hp.clone().setY(2.6), { size: 1.2, dur: 2.6, rise: 0.8 });
    fireFlash(0x66ff33);
  },
  // Treo cổ: cột sáng từ trời chiếu xuống, cán cân công lý
  lynch(target) {
    const hp = headPos(target, 0); if (!hp) return;
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.3, 20, 24, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xfff0a0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    beam.position.set(hp.x, 10, hp.z); scene.add(beam);
    addFx(2.8, (k) => { beam.material.opacity = Math.sin(k * Math.PI) * 0.45; }, () => { scene.remove(beam); beam.geometry.dispose(); });
    const gavel = emojiSprite('⚖️', 1.4); scene.add(gavel);
    addFx(1.2, (k) => { const b = Math.abs(Math.sin(k * Math.PI * 2.5)) * (1 - k); gavel.position.set(hp.x, 3.2 + (1 - k) * 4 + b, hp.z); }, () => {
      burst(new THREE.Vector3(hp.x, 0.3, hp.z), { color: 0xcfc6a8, count: 40, speed: 2, up: 0.5, size: 0.1 });
      addFx(1.2, (k) => (gavel.material.opacity = 1 - k), () => scene.remove(gavel));
    });
  },
  // Thợ săn bắn: mũi tên bay thẳng
  hunter(target, from) {
    const to = headPos(target, 1.4); if (!to) return;
    const fr = (from && headPos(from, 1.4)) || to.clone().add(new THREE.Vector3(0, 4, 0));
    const arrow = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.2, 6), new THREE.MeshBasicMaterial({ color: 0x8b5a2b }));
    shaft.rotation.x = Math.PI / 2;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.25, 6), new THREE.MeshBasicMaterial({ color: 0xdddddd }));
    tip.rotation.x = Math.PI / 2; tip.position.z = 0.7;
    const fl = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.2, 3), new THREE.MeshBasicMaterial({ color: 0xff4444 }));
    fl.rotation.x = -Math.PI / 2; fl.position.z = -0.55;
    arrow.add(shaft, tip, fl);
    projectile(arrow, fr, to, { dur: 0.45, arc: 0.3, orient: true, onHit: () => { burst(to, { color: 0xff8a1e, count: 35, speed: 2.5, size: 0.12 }); floatSprite('🏹', to.clone().setY(2.8), { size: 1, dur: 1.5 }); } });
  },
  // Kẻ Ngốc bị treo: pháo giấy
  fool(target) {
    const hp = headPos(target); if (!hp) return;
    [0xff4d4d, 0xffd34d, 0x4dff88, 0x4da6ff, 0xd04dff].forEach((c) => burst(hp, { color: c, count: 25, speed: 4, up: 3, size: 0.16, dur: 2.2 }));
    floatSprite('🤡', hp.clone().setY(2.6), { size: 1.6, dur: 3, rise: 1 });
  },
  leave(target) { const hp = headPos(target, 1); if (hp) burst(hp, { color: 0x999999, count: 30, speed: 1, rise: true, size: 0.2 }); },
  // ---- Riêng tư ban đêm ----
  // Tiên tri: quả cầu tím bay tới, hào quang đỏ (sói) / xanh (dân)
  seer(target, from, isWolf) {
    const to = headPos(target); if (!to) return;
    const fr = (from && headPos(from)) || to.clone().add(new THREE.Vector3(0, 5, 0));
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), new THREE.MeshBasicMaterial({ color: 0xc08bff }));
    const glow = emojiSprite('🔮', 0.8); orb.add(glow);
    projectile(orb, fr, to, { dur: 1, arc: 2, onHit: () => {
      const col = isWolf ? 0xff2a2a : 0x3dff8a;
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 3, 24, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      ring.position.set(to.x, 1.5, to.z); scene.add(ring);
      addFx(3, (k) => { ring.material.opacity = Math.sin(k * Math.PI) * 0.5; ring.rotation.y += 0.05; }, () => scene.remove(ring));
      burst(to, { color: col, count: 40, speed: 1.2, rise: true, size: 0.14, dur: 2 });
      floatSprite(isWolf ? '🐺' : '✅', to.clone().setY(3), { size: 1.2, dur: 3, rise: 0.5 });
    } });
  },
  // Bác sĩ: khiên bong bóng xanh
  shield(target) {
    const hp = headPos(target, 1.1); if (!hp) return;
    const sph = new THREE.Mesh(new THREE.SphereGeometry(1.15, 24, 16), new THREE.MeshBasicMaterial({ color: 0x5ab4ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    sph.position.copy(hp); scene.add(sph);
    addFx(2.6, (k) => { sph.scale.setScalar(Math.min(1, k * 4)); sph.material.opacity = (k > 0.7 ? (1 - k) / 0.3 : 1) * (0.22 + Math.sin(k * 30) * 0.05); }, () => scene.remove(sph));
    floatSprite('🛡️', hp.clone().setY(2.9), { size: 1, dur: 2.4, rise: 0.4 });
  },
  // Phù thủy: cứu (lấp lánh xanh lá) / đầu độc (khói tím)
  heal(target) {
    const hp = headPos(target, 1); if (!hp) return;
    burst(hp, { color: 0x5dff9a, count: 50, speed: 1, rise: true, size: 0.13, dur: 2 });
    floatSprite('💚', hp.clone().setY(2.8), { size: 1, dur: 2.2, rise: 0.6 });
  },
  poisonMark(target) {
    const hp = headPos(target, 1); if (!hp) return;
    burst(hp, { color: 0xa64dff, count: 40, speed: 0.7, rise: true, size: 0.18, dur: 2.2 });
    floatSprite('🧪', hp.clone().setY(2.8), { size: 1, dur: 2.2, rise: 0.5 });
  },
  // Sói chọn mồi (chỉ bầy sói thấy)
  wolfMark(target) {
    const hp = headPos(target); if (!hp) return;
    const claw = new THREE.Sprite(new THREE.SpriteMaterial({ map: clawTexture(), transparent: true, depthTest: false, depthWrite: false }));
    claw.renderOrder = 21; claw.position.copy(hp); scene.add(claw);
    addFx(1.2, (k) => { const s = 1.2 + k * 0.5; claw.scale.set(s, s, 1); claw.material.opacity = 1 - k; }, () => scene.remove(claw));
    burst(hp, { color: 0xff3030, count: 20, speed: 1.5, size: 0.1, dur: 1 });
  },
  // Bỏ phiếu: quả cầu vàng bay từ người bầu tới người bị bầu
  vote(target, from) {
    const to = headPos(target, 2.2); const fr = from && headPos(from, 2.2); if (!to || !fr) return;
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffd36b }));
    projectile(orb, fr, to, { dur: 0.7, arc: 1.5, onHit: () => burst(to, { color: 0xffd36b, count: 18, speed: 1.4, size: 0.09, dur: 0.8 }) });
  },
};
function effect(type, target, from, extra) { try { FX[type] && FX[type](target, from, extra); } catch (e) { console.warn('fx', e); } }

plantForest(radius);
frame();

function hold(id, ms) { const c = chars.get(id); if (c) c.holdUntil = performance.now() + ms; }
window.Scene3D = { update, setMode, setSpeaking, effect, hold, get mode() { return mode; }, hasSeat: () => !!mySeat };
window.dispatchEvent(new Event('scene3d-ready'));
