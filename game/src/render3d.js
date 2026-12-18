// LANTERNWARD 3D renderer: a Three.js night-market scene over the unchanged stealth
// logic. The game loop still owns every rule; this module only draws state: stalls,
// crates and bushes as low-poly geometry, vision cones rebuilt each frame from the
// same conePolygon the rules use (so they hug walls exactly), lantern light, a
// following tilted camera, and a DOM HUD with ghost ratings.
import { FIELD, LANTERNS_PER_LEVEL, MAX_STRIKES } from './config.js';
import { conePolygon } from './vision.js';
import { GUARD_CHASE, GUARD_SEARCH, GUARD_SUSPICIOUS } from './guards.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_CAUGHT = 'caught';
export const SCREEN_CLEAR = 'clear';
export const SCREEN_WIN = 'win';

const THREE = globalThis.THREE;

const CONE_RAYS = 28; // conePolygon returns the guard point plus 27 rim points (28 total); 27 truncated the last rim point
const RATING_COLORS = { S: '#ffd76b', A: '#9fe8a8', B: '#8fd0ff', C: '#ffb84d', D: '#ff7a6b' };

let renderer = null;
let scene = null;
let camera = null;
let levelGroup = null;
let builtLevel = null;
let lanternMeshes = [];
let lanternLights = [];
let boatGroup = null;
let boatBaseY = 0;
let playerGroup = null;
let playerLight = null;
let guardViews = [];
let stoneViews = [];
let camTarget = null;
let lastNow = 0;
let hud = null;
let hudCache = {};

function makeGlowTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,214,130,0.95)');
  grad.addColorStop(0.35, 'rgba(255,180,80,0.45)');
  grad.addColorStop(1, 'rgba(255,160,60,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.encoding = THREE.sRGBEncoding;
  return tex;
}

function makeGroundTexture() {
  const c = document.createElement('canvas');
  c.width = FIELD.width;
  c.height = FIELD.height;
  const g = c.getContext('2d');
  g.fillStyle = '#141a2a';
  g.fillRect(0, 0, FIELD.width, FIELD.height);
  for (let row = 0; row < FIELD.rows; row += 1) {
    for (let col = 0; col < FIELD.cols; col += 1) {
      const shade = 17 + ((col * 7 + row * 13) % 8);
      g.fillStyle = `rgb(${shade + 2},${shade + 6},${shade + 17})`;
      g.fillRect(col * FIELD.tile + 1, row * FIELD.tile + 1, FIELD.tile - 2, FIELD.tile - 2);
    }
  }
  g.strokeStyle = 'rgba(120,140,190,0.12)';
  g.lineWidth = 1;
  for (let col = 0; col <= FIELD.cols; col += 1) {
    g.beginPath();
    g.moveTo(col * FIELD.tile, 0);
    g.lineTo(col * FIELD.tile, FIELD.height);
    g.stroke();
  }
  for (let row = 0; row <= FIELD.rows; row += 1) {
    g.beginPath();
    g.moveTo(0, row * FIELD.tile);
    g.lineTo(FIELD.width, row * FIELD.tile);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.encoding = THREE.sRGBEncoding;
  tex.anisotropy = 4;
  return tex;
}

function buildHud() {
  const root = document.createElement('div');
  root.id = 'hud';
  root.innerHTML = `
    <div id="hud-topleft"></div>
    <div id="hud-topright"></div>
    <div id="hud-bottom"></div>
    <div id="hud-vignette"></div>
    <div id="hud-overlay"></div>`;
  document.body.appendChild(root);
  return {
    root,
    topLeft: root.querySelector('#hud-topleft'),
    topRight: root.querySelector('#hud-topright'),
    bottom: root.querySelector('#hud-bottom'),
    vignette: root.querySelector('#hud-vignette'),
    overlay: root.querySelector('#hud-overlay'),
  };
}

function setHudText(el, key, html) {
  if (hudCache[key] !== html) {
    hudCache[key] = html;
    el.innerHTML = html;
  }
}

function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

function initRenderer(canvas) {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.setSize(FIELD.width, FIELD.height, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x070b16);
  scene.fog = new THREE.Fog(0x070b16, 1300, 3000);

  camera = new THREE.PerspectiveCamera(50, FIELD.width / FIELD.height, 1, 6000);
  camTarget = new THREE.Vector3(FIELD.width / 2, 0, FIELD.height / 2);

  scene.add(new THREE.HemisphereLight(0x5a6ea8, 0x14101e, 0.34));

  const moon = new THREE.DirectionalLight(0x9fb4e8, 0.5);
  moon.position.set(FIELD.width / 2 + 520, 980, FIELD.height / 2 - 420);
  moon.target.position.set(FIELD.width / 2, 0, FIELD.height / 2);
  moon.castShadow = true;
  moon.shadow.mapSize.set(2048, 2048);
  moon.shadow.camera.left = -820;
  moon.shadow.camera.right = 820;
  moon.shadow.camera.top = 620;
  moon.shadow.camera.bottom = -620;
  moon.shadow.camera.far = 2600;
  moon.shadow.bias = -0.0006;
  scene.add(moon);
  scene.add(moon.target);

  const moonBall = new THREE.Mesh(
    new THREE.SphereGeometry(46, 20, 14),
    new THREE.MeshBasicMaterial({ color: 0xf4f7ff, toneMapped: false }),
  );
  moonBall.position.set(80, 180, -260);
  scene.add(moonBall);

  const apron = new THREE.Mesh(
    new THREE.PlaneGeometry(5200, 4200),
    new THREE.MeshStandardMaterial({ color: 0x0a0f1e, roughness: 1 }),
  );
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(FIELD.width / 2, -0.6, FIELD.height / 2);
  apron.receiveShadow = true;
  scene.add(apron);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(FIELD.width, FIELD.height),
    new THREE.MeshStandardMaterial({ map: makeGroundTexture(), roughness: 0.96 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(FIELD.width / 2, 0, FIELD.height / 2);
  ground.receiveShadow = true;
  scene.add(ground);

  playerLight = new THREE.PointLight(0xffb45e, 1.3, 300, 1.6);
  scene.add(playerLight);

  for (let i = 0; i < LANTERNS_PER_LEVEL; i += 1) {
    const light = new THREE.PointLight(0xffc46b, 1.05, 220, 1.7);
    scene.add(light);
    lanternLights.push(light);
  }

  hud = buildHud();
}

function tileList(set) {
  return [...set].map((key) => key.split(',').map(Number));
}

function buildStalls(walls) {
  const group = new THREE.Group();
  const bodyGeo = new THREE.BoxGeometry(FIELD.tile, 27, FIELD.tile);
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x54382a, roughness: 0.92 });
  const bodies = new THREE.InstancedMesh(bodyGeo, bodyMat, walls.length);
  const roofGeo = new THREE.ConeGeometry(31, 17, 4);
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, flatShading: true });
  const roofs = new THREE.InstancedMesh(roofGeo, roofMat, walls.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 4, 0));
  const roofColors = [0x6e2f24, 0x5d3a1f, 0x44502f, 0x6b4423, 0x53283a];
  walls.forEach(([col, row], i) => {
    const x = (col + 0.5) * FIELD.tile;
    const z = (row + 0.5) * FIELD.tile;
    m.makeTranslation(x, 13.5, z);
    bodies.setMatrixAt(i, m);
    m.compose(new THREE.Vector3(x, 35.5, z), q, new THREE.Vector3(1, 1, 1));
    roofs.setMatrixAt(i, m);
    roofs.setColorAt(i, new THREE.Color(roofColors[(col * 3 + row * 5) % roofColors.length]));
  });
  bodies.castShadow = true;
  bodies.receiveShadow = true;
  roofs.castShadow = true;
  group.add(bodies);
  group.add(roofs);
  return group;
}

function buildCrates(crates) {
  const geo = new THREE.BoxGeometry(34, 21, 34);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
  const mesh = new THREE.InstancedMesh(geo, mat, crates.length);
  const m = new THREE.Matrix4();
  const tones = [0x7d5c36, 0x6e4f2e, 0x86653e, 0x63482a];
  crates.forEach(([col, row], i) => {
    m.makeTranslation((col + 0.5) * FIELD.tile, 10.5, (row + 0.5) * FIELD.tile);
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, new THREE.Color(tones[(col + row * 2) % tones.length]));
  });
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function buildBushes(bushes) {
  const geo = new THREE.SphereGeometry(16, 7, 6);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true });
  const mesh = new THREE.InstancedMesh(geo, mat, bushes.length * 3);
  const m = new THREE.Matrix4();
  const tones = [0x22492a, 0x285231, 0x1d3f24];
  let i = 0;
  bushes.forEach(([col, row]) => {
    const cx = (col + 0.5) * FIELD.tile;
    const cz = (row + 0.5) * FIELD.tile;
    const blobs = [[-8, 11, -5, 1], [9, 13, 4, 1.12], [0, 16, -9, 0.85]];
    blobs.forEach(([ox, oy, oz, s], j) => {
      m.compose(
        new THREE.Vector3(cx + ox, oy, cz + oz),
        new THREE.Quaternion(),
        new THREE.Vector3(s, s * 0.82, s),
      );
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, new THREE.Color(tones[(col + row + j) % tones.length]));
      i += 1;
    });
  });
  mesh.castShadow = true;
  return mesh;
}

function buildLanternMesh(glowTex) {
  const group = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.OctahedronGeometry(11),
    new THREE.MeshStandardMaterial({
      color: 0xffc46b, emissive: 0xff9d2e, emissiveIntensity: 1.4, roughness: 0.4,
    }),
  );
  body.position.y = 26;
  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(5, 5, 3, 8),
    new THREE.MeshStandardMaterial({ color: 0x5a3a24, roughness: 0.8 }),
  );
  cap.position.y = 36;
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.85,
  }));
  glow.scale.set(74, 74, 1);
  glow.position.y = 26;
  group.add(body);
  group.add(cap);
  group.add(glow);
  return group;
}

function buildBoat() {
  const group = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: 0x7a5230, roughness: 0.85 });
  const hull = new THREE.Mesh(new THREE.CylinderGeometry(15, 7, 78, 6), hullMat);
  hull.rotation.z = Math.PI / 2;
  hull.scale.set(1, 1, 1.7);
  hull.position.y = 6;
  hull.castShadow = true;
  const rim = new THREE.Mesh(new THREE.BoxGeometry(76, 4, 30), hullMat);
  rim.position.y = 12;
  const mast = new THREE.Mesh(
    new THREE.CylinderGeometry(1.6, 1.6, 52, 6),
    new THREE.MeshStandardMaterial({ color: 0x5a3a24, roughness: 0.9 }),
  );
  mast.position.y = 36;
  const sailShape = new THREE.Shape();
  sailShape.moveTo(0, 0);
  sailShape.lineTo(30, 8);
  sailShape.lineTo(0, 40);
  sailShape.closePath();
  const sail = new THREE.Mesh(
    new THREE.ShapeGeometry(sailShape),
    new THREE.MeshStandardMaterial({ color: 0xf2e3c2, side: THREE.DoubleSide, roughness: 0.9 }),
  );
  sail.position.set(2, 18, 0);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(34, 2.4, 8, 36),
    new THREE.MeshBasicMaterial({ color: 0x53e0c8, transparent: true, opacity: 0.75 }),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 2;
  group.add(hull);
  group.add(rim);
  group.add(mast);
  group.add(sail);
  group.add(ring);
  return group;
}

function buildPlayerMesh() {
  const group = new THREE.Group();
  const cloak = new THREE.Mesh(
    new THREE.ConeGeometry(15, 31, 10),
    new THREE.MeshStandardMaterial({ color: 0x2c3a63, roughness: 0.9, flatShading: true }),
  );
  cloak.position.y = 15.5;
  cloak.castShadow = true;
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(7, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xe8c39a, roughness: 0.7 }),
  );
  head.position.y = 33;
  const hood = new THREE.Mesh(
    new THREE.ConeGeometry(8.5, 11, 8),
    new THREE.MeshStandardMaterial({ color: 0x22304f, roughness: 0.9, flatShading: true }),
  );
  hood.position.set(0, 36, -2);
  const lamp = new THREE.Mesh(
    new THREE.BoxGeometry(7, 9, 7),
    new THREE.MeshStandardMaterial({ color: 0xffc46b, emissive: 0xff9d2e, emissiveIntensity: 1.8 }),
  );
  lamp.position.set(11, 17, 9);
  group.add(cloak);
  group.add(head);
  group.add(hood);
  group.add(lamp);
  return group;
}

const GUARD_TUNICS = { normal: 0x6e2626, fast: 0x26506e, lantern: 0x5d4c18 };

function buildGuardMesh(guard) {
  const group = new THREE.Group();
  const tunic = new THREE.Mesh(
    new THREE.CylinderGeometry(9, 12.5, 25, 9),
    new THREE.MeshStandardMaterial({ color: GUARD_TUNICS[guard.type] ?? GUARD_TUNICS.normal, roughness: 0.9 }),
  );
  tunic.position.y = 12.5;
  tunic.castShadow = true;
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(6.6, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xd9a878, roughness: 0.7 }),
  );
  head.position.y = 30;
  const brim = new THREE.Mesh(
    new THREE.CylinderGeometry(11.5, 11.5, 2.4, 10),
    new THREE.MeshStandardMaterial({ color: 0x4a3520, roughness: 0.95 }),
  );
  brim.position.y = 35;
  const crown = new THREE.Mesh(
    new THREE.ConeGeometry(7.5, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0x5a4028, roughness: 0.95, flatShading: true }),
  );
  crown.position.y = 40;
  const spear = new THREE.Group();
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(1.1, 1.1, 44, 5),
    new THREE.MeshStandardMaterial({ color: 0x6e4c34, roughness: 0.9 }),
  );
  shaft.position.y = 22;
  const tip = new THREE.Mesh(
    new THREE.ConeGeometry(2.6, 8, 5),
    new THREE.MeshStandardMaterial({ color: 0xc8ccd4, roughness: 0.35, metalness: 0.6 }),
  );
  tip.position.y = 47;
  spear.add(shaft);
  spear.add(tip);
  spear.position.set(12, 0, 4);
  spear.rotation.z = -0.1;
  group.add(tunic);
  group.add(head);
  group.add(brim);
  group.add(crown);
  group.add(spear);
  if (guard.type === 'lantern') {
    const lamp = new THREE.Mesh(
      new THREE.BoxGeometry(7.5, 9.5, 7.5),
      new THREE.MeshStandardMaterial({ color: 0xffd98a, emissive: 0xffa93e, emissiveIntensity: 2 }),
    );
    lamp.position.set(12, 44, 4);
    group.add(lamp);
  }
  return group;
}

function makeConeView() {
  const positions = new Float32Array(CONE_RAYS * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  const index = [];
  for (let i = 1; i < CONE_RAYS - 1; i += 1) index.push(0, i, i + 1);
  geo.setIndex(index);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xffc233, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return mesh;
}

function makeSuspicionSprite() {
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 96;
  const tex = new THREE.CanvasTexture(c);
  tex.encoding = THREE.sRGBEncoding;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sprite.scale.set(46, 46, 1);
  sprite.position.y = 58;
  sprite.renderOrder = 5;
  return { sprite, canvas: c, tex, bucket: -1, symbol: '' };
}

function drawSuspicion(view, guard) {
  const symbol = guard.state === GUARD_CHASE ? '!' : guard.suspicion >= 0.35 ? '?' : '';
  const bucket = Math.round(guard.suspicion * 20);
  if (view.bucket === bucket && view.symbol === symbol) return;
  view.bucket = bucket;
  view.symbol = symbol;
  const g = view.canvas.getContext('2d');
  g.clearRect(0, 0, 96, 96);
  if (symbol) {
    g.font = 'bold 54px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 8;
    g.strokeStyle = 'rgba(10,12,24,0.9)';
    g.strokeText(symbol, 48, 34);
    g.fillStyle = symbol === '!' ? '#ff5040' : '#ffd76b';
    g.fillText(symbol, 48, 34);
  }
  if (guard.suspicion > 0.02) {
    g.fillStyle = 'rgba(10,12,24,0.75)';
    g.fillRect(18, 70, 60, 9);
    g.fillStyle = guard.suspicion >= 1 ? '#ff5040' : guard.suspicion >= 0.35 ? '#ff9a3c' : '#ffd76b';
    g.fillRect(19, 71, 58 * Math.min(1, guard.suspicion), 7);
  }
  view.tex.needsUpdate = true;
  view.sprite.visible = Boolean(symbol) || guard.suspicion > 0.02;
}

function disposeGroup(group) {
  group.traverse((obj) => {
    if (obj.geometry) obj.geometry.dispose();
    if (obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (mat.map) mat.map.dispose();
        mat.dispose();
      }
    }
  });
}

function buildLevel(state) {
  if (levelGroup) {
    scene.remove(levelGroup);
    // Free GPU buffers from the previous night instead of leaking a full
    // level's geometries/materials on every rebuild.
    disposeGroup(levelGroup);
  }
  levelGroup = new THREE.Group();
  const level = state.level;
  levelGroup.add(buildStalls(tileList(level.walls)));
  levelGroup.add(buildCrates(tileList(level.crates)));
  levelGroup.add(buildBushes(tileList(level.bushes)));

  const water = new THREE.Mesh(
    new THREE.CircleGeometry(96, 26),
    new THREE.MeshStandardMaterial({ color: 0x16405e, roughness: 0.35, metalness: 0.25, emissive: 0x0a2438, emissiveIntensity: 0.7 }),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(level.exit.x, 0.7, level.exit.y);
  water.receiveShadow = true;
  levelGroup.add(water);

  boatGroup = buildBoat();
  boatGroup.position.set(level.exit.x, 0, level.exit.y);
  boatGroup.rotation.y = -0.5;
  boatBaseY = 0;
  levelGroup.add(boatGroup);

  const glowTex = makeGlowTexture();
  lanternMeshes = level.lanterns.map((lantern) => {
    const mesh = buildLanternMesh(glowTex);
    mesh.position.set(lantern.x, 0, lantern.y);
    levelGroup.add(mesh);
    return mesh;
  });

  playerGroup = buildPlayerMesh();
  levelGroup.add(playerGroup);

  guardViews = state.guards.map((guard, i) => {
    const mesh = buildGuardMesh(guard);
    levelGroup.add(mesh);
    const cone = makeConeView();
    cone.position.y = 1.1 + i * 0.06;
    levelGroup.add(cone);
    const suspicion = makeSuspicionSprite();
    mesh.add(suspicion.sprite);
    return { mesh, cone, suspicion };
  });

  stoneViews = [];
  for (let i = 0; i < 6; i += 1) {
    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(4.4, 8, 6),
      new THREE.MeshStandardMaterial({ color: 0xb9bdc7, roughness: 0.6 }),
    );
    ball.visible = false;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(6, 9, 24),
      new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 1.4;
    ring.visible = false;
    ring.renderOrder = 3;
    levelGroup.add(ball);
    levelGroup.add(ring);
    stoneViews.push({ ball, ring });
  }

  scene.add(levelGroup);
  builtLevel = level;
  camTarget.set(state.player.x, 0, state.player.y);
}

const CONE_CALM = new THREE.Color(0xffc233);
const CONE_WARN = new THREE.Color(0xff8a1e);
const CONE_ALERT = new THREE.Color(0xff3524);

function updateCone(view, level, guard, animTime) {
  const points = conePolygon(level, guard);
  const attr = view.cone.geometry.getAttribute('position');
  const count = Math.min(points.length, CONE_RAYS);
  for (let i = 0; i < count; i += 1) {
    attr.setXYZ(i, points[i].x, 0, points[i].y);
  }
  for (let i = count; i < CONE_RAYS; i += 1) {
    attr.setXYZ(i, points[count - 1].x, 0, points[count - 1].y);
  }
  attr.needsUpdate = true;
  const s = Math.min(1, guard.suspicion);
  const color = s < 0.5
    ? CONE_CALM.clone().lerp(CONE_WARN, s * 2)
    : CONE_WARN.clone().lerp(CONE_ALERT, (s - 0.5) * 2);
  view.cone.material.color.copy(color);
  view.cone.material.opacity = guard.state === GUARD_CHASE
    ? 0.5 + Math.sin(animTime * 10) * 0.08
    : 0.3 + s * 0.22;
}

function updateCharacters(state, animTime) {
  const player = state.player;
  const moving = player.noise > 0 || player.sneaking;
  const bob = Math.abs(Math.sin(player.stepPhase * Math.PI)) * 2.2;
  playerGroup.position.set(player.x, moving ? bob : 0, player.y);
  playerGroup.rotation.y = Math.PI / 2 - player.facing;
  playerGroup.scale.set(1.12, player.sneaking ? 0.85 : 1.12, 1.12);
  playerLight.position.set(player.x + 11, 26, player.y + 9);
  playerLight.intensity = 1.25 + Math.sin(animTime * 7.3) * 0.14;

  state.guards.forEach((guard, i) => {
    const view = guardViews[i];
    if (!view) return;
    const gbob = Math.abs(Math.sin(guard.stepPhase * Math.PI)) * 1.7;
    view.mesh.position.set(guard.x, guard.state === GUARD_SEARCH ? 0 : gbob, guard.y);
    view.mesh.rotation.y = Math.PI / 2 - guard.facing;
    updateCone(view, state.level, guard, animTime);
    drawSuspicion(view.suspicion, guard);
  });

  state.level.lanterns.forEach((lantern, i) => {
    const mesh = lanternMeshes[i];
    const light = lanternLights[i];
    if (!mesh) return;
    mesh.visible = !lantern.taken;
    mesh.position.y = Math.sin(animTime * 2 + i * 1.9) * 2.4;
    mesh.rotation.y = animTime * 0.9 + i;
    if (light) {
      light.visible = !lantern.taken;
      light.position.set(lantern.x, 30, lantern.y);
      light.intensity = 0.9 + Math.sin(animTime * 6 + i * 2.2) * 0.14;
    }
  });

  if (boatGroup) {
    boatGroup.position.y = boatBaseY + Math.sin(animTime * 1.6) * 1.5;
    boatGroup.rotation.z = Math.sin(animTime * 1.3) * 0.03;
  }

  const stones = state.stones ?? [];
  stoneViews.forEach((view, i) => {
    const stone = stones[i];
    if (!stone) {
      view.ball.visible = false;
      view.ring.visible = false;
      return;
    }
    if (!stone.landed) {
      const t = Math.min(1, stone.t / stone.dur);
      const x = stone.x + (stone.tx - stone.x) * t;
      const z = stone.y + (stone.ty - stone.y) * t;
      const y = 14 + Math.sin(t * Math.PI) * 42;
      view.ball.visible = true;
      view.ball.position.set(x, y, z);
      view.ring.visible = false;
    } else {
      view.ball.visible = true;
      view.ball.position.set(stone.tx, 4, stone.ty);
      const age = stone.landT;
      view.ring.visible = age < 0.7;
      if (age < 0.7) {
        const scale = 1 + age * 9;
        view.ring.scale.set(scale, scale, 1);
        view.ring.position.x = stone.tx;
        view.ring.position.z = stone.ty;
        view.ring.material.opacity = 0.85 * (1 - age / 0.7);
      }
    }
  });
}

function updateCamera(state, dt, animTime) {
  const desired = new THREE.Vector3();
  if (state.screen === SCREEN_TITLE) {
    desired.set(
      FIELD.width / 2 + Math.sin(animTime * 0.14) * 210,
      0,
      FIELD.height / 2 + Math.cos(animTime * 0.11) * 90,
    );
    camTarget.lerp(desired, Math.min(1, dt * 1.4 + 0.02));
    camera.position.set(camTarget.x, 480, camTarget.z + 680);
  } else {
    desired.set(
      Math.max(230, Math.min(FIELD.width - 230, state.player.x)),
      0,
      Math.max(190, Math.min(FIELD.height - 190, state.player.y)),
    );
    const k = 1 - Math.exp(-dt * 4.2);
    camTarget.lerp(desired, Math.max(k, 0.001));
    camera.position.set(camTarget.x, 610, camTarget.z + 505);
  }
  camera.lookAt(camTarget.x, 0, camTarget.z - 30);
}

function ratingBadge(rating) {
  if (!rating) return '';
  return `<span class="hud-rating" style="color:${RATING_COLORS[rating.letter]}">${rating.letter}</span>`;
}

function updateHud(state) {
  const level = state.level;
  const lanterns = state.player.lanterns;
  const strikesLeft = MAX_STRIKES - state.strikes;
  const strikeMarks = '✦'.repeat(Math.max(0, strikesLeft)) + '✧'.repeat(Math.min(MAX_STRIKES, state.strikes));
  const stones = state.stonesLeft ?? 0;
  const stoneMarks = '●'.repeat(Math.max(0, stones)) + '○'.repeat(Math.max(0, 3 - stones));

  setHudText(hud.topLeft, 'tl', `
    <div class="hud-level">${level.name}</div>
    <div class="hud-row">Lanterns <b>${lanterns}/${LANTERNS_PER_LEVEL}</b> · Stones ${stoneMarks} <span class="hud-key">F</span> throw</div>`);
  setHudText(hud.topRight, 'tr', `
    <div class="hud-row">Strikes ${strikeMarks}</div>
    <div class="hud-row">Time <b>${formatTime(state.time)}</b> · Seen <b>${state.detections ?? 0}</b></div>`);

  const objective = lanterns >= LANTERNS_PER_LEVEL
    ? 'All lanterns stolen — reach the escape boat!'
    : `Steal ${LANTERNS_PER_LEVEL - lanterns} more lantern${LANTERNS_PER_LEVEL - lanterns === 1 ? '' : 's'}, then reach the boat unseen.`;
  setHudText(hud.bottom, 'bt', state.screen === SCREEN_PLAY ? objective : '');
  // Hide the pill entirely off the play screen: with empty text it still
  // rendered as a hollow oval under the Title/Clear/Win panels.
  hud.bottom.style.display = state.screen === SCREEN_PLAY ? '' : 'none';

  const danger = state.screen === SCREEN_PLAY ? (state.danger ?? 0) : 0;
  hud.vignette.style.opacity = String(Math.min(0.62, danger * 0.62));

  let overlay = '';
  if (state.screen === SCREEN_TITLE) {
    overlay = `
      <div class="hud-panel">
        <div class="hud-title">LANTERNWARD</div>
        <div class="hud-sub">Shadows over the Night Market — in 3D</div>
        <p>Slip past the patrols, steal <b>${LANTERNS_PER_LEVEL} lanterns</b> each night,
        and reach the escape boat. Stay out of the cones, hide in bushes,
        and toss a stone to pull a guard away.</p>
        <p class="hud-controls">WASD / arrows move · Shift sneak · Space run · F throw stone<br>
        7 nights · ghost ratings S–D · three strikes and the market closes</p>
        <div class="hud-cta">Click or press Enter to begin</div>
      </div>`;
  } else if (state.screen === SCREEN_CAUGHT) {
    overlay = `
      <div class="hud-panel">
        <div class="hud-big hud-red">Caught!</div>
        <p>The watch lays hands on you. Strikes left: <b>${Math.max(0, strikesLeft)}</b></p>
        <div class="hud-cta">${strikesLeft > 0 ? 'Click or press Enter to try this night again' : 'Click or press Enter to start over'}</div>
      </div>`;
  } else if (state.screen === SCREEN_CLEAR) {
    const rating = state.lastRating;
    overlay = `
      <div class="hud-panel">
        <div class="hud-big">Night cleared</div>
        <div class="hud-ghost">${ratingBadge(rating)}</div>
        <p>${level.name} — ${formatTime(state.time)} · seen ${state.detections ?? 0}× · strikes ${state.levelStrikes ?? 0}</p>
        <p>${rating && rating.letter === 'S' ? 'A true ghost. The market never knew.' : 'The boat slips away into the dark.'}</p>
        <div class="hud-cta">Click or press Enter for the next night</div>
      </div>`;
  } else if (state.screen === SCREEN_WIN) {
    const ratings = state.ratings ?? [];
    const chips = ratings.map((r) => `<span class="hud-chip">${r.level} ${ratingBadge(r)}</span>`).join(' ');
    overlay = `
      <div class="hud-panel">
        <div class="hud-big">You escaped the market!</div>
        <div class="hud-ghost">${ratingBadge(state.overallRating)}</div>
        <p>Total time ${formatTime(state.totalTime)} · strikes ${state.strikes}</p>
        <p>${chips}</p>
        <div class="hud-cta">Click or press Enter to play again</div>
      </div>`;
  }
  setHudText(hud.overlay, 'ov', overlay);
  hud.overlay.style.display = overlay ? 'flex' : 'none';

  const statusEl = document.getElementById('status');
  if (statusEl) {
    const statusText = state.screen === SCREEN_PLAY
      ? `${level.name}. Lanterns ${lanterns} of ${LANTERNS_PER_LEVEL}. ${objective}`
      : state.screen;
    if (hudCache.status !== statusText) {
      hudCache.status = statusText;
      statusEl.textContent = statusText;
    }
  }
}

/** Draw one frame of the game from its logic state. */
export function drawGame(canvas, state) {
  if (!renderer) initRenderer(canvas);
  if (builtLevel !== state.level) buildLevel(state);
  const now = performance.now();
  const dt = lastNow ? Math.min(0.1, (now - lastNow) / 1000) : 1 / 60;
  lastNow = now;
  const animTime = state.totalTime + state.time + (state.screen === SCREEN_TITLE ? now / 1000 : 0);
  updateCharacters(state, animTime);
  updateCamera(state, dt, animTime);
  updateHud(state);
  renderer.render(scene, camera);
}
