import { buildOutside } from './outside.js';
import * as THREE from 'three';
import RAPIER from 'rapier';
import { click, creak } from '../audio/audio.js';
import { MAP } from './maps.js';
import { furniture, soft } from './furniture.js';

function surface(base, lines, repeat) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 7000; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * .22})`; g.fillRect(Math.random() * 256, Math.random() * 256, 2, 1 + Math.random() * 5); }
  g.fillStyle = '#0005';
  for (let x = 0; x < 256; x += lines) g.fillRect(x, 0, 2, 256);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(...repeat);
  return new THREE.MeshStandardMaterial({ map, bumpMap: map, roughness: .85 });
}

export function buildHouse(scene, world) {
  const solids = [], doors = [], lamps = [], hideSpots = [];
  const out = MAP.outdoor, W = MAP.w, D = MAP.d, H = out ? 1.4 : 2.8;
  const m = {
    wall: surface(out ? '#4a3726' : '#8b8676', 42, [2, 1]), floor: surface(out ? '#1f2b18' : '#5a4030', out ? 999 : 32, out ? [10, 10] : [4, 4]),
    wood: surface('#4a3022', 999, [1, 1]), cloth: surface('#46564e', 6, [3, 3]), canvas: surface('#55603a', 64, [2, 1]), stone: surface('#6d6a66', 999, [1, 1]),
    white: new THREE.MeshStandardMaterial({ color: '#cfcbc0', roughness: .5 }), metal: new THREE.MeshStandardMaterial({ color: '#8d9096', metalness: .9, roughness: .3 }),
    dark: new THREE.MeshStandardMaterial({ color: '#0d0f13', roughness: .3 }), leaf: new THREE.MeshStandardMaterial({ color: '#1f3a22', roughness: .8 })
  };
  const collide = (w, h, d, x, y, z) => world.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y, z));
  function box(w, h, d, x, y, z, mat, solid = true) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh);
    if (solid) { collide(w, h, d, x, y, z); solids.push(mesh); }
    return mesh;
  }
  // Model plus an unseen block for collisions and line of sight
  function place(type, x, z, turns = 0, size) {
    const [group, [w, h, d]] = furniture(type, m, size);
    group.position.set(x, 0, z); group.rotation.y = turns * Math.PI / 2; scene.add(group);
    const sx = turns % 2 ? d : w, sz = turns % 2 ? w : d;
    collide(sx, h, sz, x, h / 2, z);
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(sx, h, sz), new THREE.MeshBasicMaterial({ visible: false }));
    proxy.position.set(x, h / 2, z); scene.add(proxy); solids.push(proxy);
  }

  box(W + .2, .2, D, 0, -.1, 0, m.floor);
  if (!out) box(W + .2, .2, D, 0, H + .1, 0, m.wall);
  for (const [w, d, x, z] of [[W + .2, .2, 0, -D / 2], [MAP.exit[0] - .7 + (W + .2) / 2, .2, (MAP.exit[0] - .7 - (W + .2) / 2) / 2, D / 2],
    [(W + .2) / 2 - MAP.exit[0] - .7, .2, (MAP.exit[0] + .7 + (W + .2) / 2) / 2, D / 2], [.2, D, -W / 2, 0], [.2, D, W / 2, 0], ...MAP.walls]) {
    box(w, H, d, x, H / 2, z, m.wall);
    box(w + .03, .12, d + .03, x, .06, z, m.wood, false); box(w + .03, .07, d + .03, x, H - .04, z, m.wood, false);
  }

  if (!out) box(1.4, .5, .2, MAP.exit[0], 2.55, D / 2, m.wall); // above the open front door

  for (const [hingeX, z] of MAP.doors) {
    box(1.1, .6, .2, hingeX + .55, 2.5, z, m.wall);
    const pivot = new THREE.Group(); pivot.position.set(hingeX, 0, z); scene.add(pivot);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(1.08, 2.18, .07), m.wood);
    panel.position.set(.55, 1.1, 0); panel.castShadow = panel.receiveShadow = true; pivot.add(panel);
    for (const side of [-.045, .045]) {
      for (const y of [-.5, .5]) { const inset = soft(.75, .75, .02, m.wood); inset.position.set(0, y, side * .85); panel.add(inset); }
      const knob = new THREE.Mesh(new THREE.SphereGeometry(.04), m.metal); knob.position.set(.42, -.05, side * 1.6); panel.add(knob);
    }
    const collider = collide(1.08, 2.18, .07, hingeX + .55, 1.1, z);
    const door = { pivot, collider, target: 0, open: false, side: 1 };
    door.use = player => {
      const dz = player.z - z, near = Math.hypot(player.x - hingeX, dz) < 1.45;
      if (door.open && near && (Math.abs(dz) < .45 || Math.sign(dz) === door.side)) return;
      if (!door.open) door.side = dz > 0 ? -1 : 1;
      door.open = !door.open;
      door.target = door.open ? -door.side * Math.PI / 2 : 0;
      collider.setEnabled(false); creak();
    };
    panel.userData.door = door; solids.push(panel); doors.push(door);
  }

  const wardrobeSpots = MAP.hideSpots || [[-MAP.w / 2 + 1.15, -MAP.d / 2 + 1.15, 0], [MAP.w / 2 - 1.15, -MAP.d / 2 + 1.15, Math.PI]];
  wardrobeSpots.forEach(([x, z, rotation = 0], index) => {
    const wardrobe = new THREE.Group();
    wardrobe.position.set(x, 0, z); wardrobe.rotation.y = rotation;
    const body = new THREE.Mesh(new THREE.BoxGeometry(.92, 2.05, .62), m.wood);
    body.position.y = 1.025; body.castShadow = body.receiveShadow = true; wardrobe.add(body);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(.98, 2.1, .68), m.dark);
    trim.position.y = 1.05; trim.material = m.dark; trim.scale.set(1.01, 1.01, 1.01); wardrobe.add(trim);
    const doorMat = new THREE.MeshStandardMaterial({ color: '#38251d', roughness: .7 });
    const door = new THREE.Mesh(new THREE.BoxGeometry(.84, 1.92, .045), doorMat);
    door.position.set(0, 1.03, .34); wardrobe.add(door);
    const labelCanvas = document.createElement('canvas'); labelCanvas.width = 512; labelCanvas.height = 128;
    const ctx = labelCanvas.getContext('2d');
    ctx.fillStyle = '#c8c0b0'; ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = '#080808'; ctx.font = 'bold 43px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('HIDEEE!!!!! HEREE', 256, 64);
    const labelTexture = new THREE.CanvasTexture(labelCanvas); labelTexture.colorSpace = THREE.SRGBColorSpace;
    const label = new THREE.Mesh(new THREE.PlaneGeometry(.78, .19), new THREE.MeshBasicMaterial({ map: labelTexture }));
    label.position.set(0, 1.04, .368); wardrobe.add(label);
    const handle = new THREE.Mesh(new THREE.SphereGeometry(.035, 10, 8), m.metal); handle.position.set(.32, 1, .38); wardrobe.add(handle);
    scene.add(wardrobe);
    const target = new THREE.Mesh(new THREE.BoxGeometry(.96, 2.1, .72), new THREE.MeshBasicMaterial({ visible: false }));
    target.position.set(x, 1.05, z); target.rotation.y = rotation;
    scene.add(target); solids.push(target);
    const spot = { id: index, x, z, rotation, capacity: 2, occupants: new Set(), target, wardrobe, label: 'HIDEEE!!!!! HEREE — PRESS E TO HIDE' };
    target.userData.hide = spot; hideSpots.push(spot);
  });

  for (const item of MAP.items) place(...item);
  place('table', MAP.spawn[0] + 1.85, MAP.spawn[1], 0, [.8, 3.8]);

  scene.add(new THREE.HemisphereLight('#4a5a80', '#1a1208', out ? .7 : .25));
  if (out) {
    const moon = new THREE.DirectionalLight('#8aa4e0', .6); moon.position.set(-8, 14, 6); scene.add(moon);
    const lake = new THREE.Mesh(new THREE.PlaneGeometry(14, D), new THREE.MeshStandardMaterial({ color: '#0a1a2a', metalness: .9, roughness: .15 }));
    lake.rotation.x = -Math.PI / 2; lake.position.set(-W / 2 - 7.2, 0, 0); scene.add(lake);
  }
  for (const [x, z] of MAP.windows) {
    if (z > 0 && Math.abs(x - MAP.exit[0]) < 1.4) continue;
    box(1.2, 1, .02, x, 1.7, z, new THREE.MeshStandardMaterial({ color: '#14213c', emissive: '#0d1a33', roughness: .05 }), false);
    for (const dx of [-.62, 0, .62]) box(.06, 1.08, .05, x + dx, 1.7, z, m.wood, false);
    for (const y of [1.18, 1.7, 2.22]) box(1.3, .06, .06, x, y, z, m.wood, false);
    const glow = new THREE.PointLight('#6f8fd0', 1.2, 4); glow.position.set(x, 1.8, z * .9); scene.add(glow);
  }

  for (const [x, z, , , sx, sz] of MAP.rooms) {
    const lx = out ? x + .9 : x, ly = out ? 1.9 : 2.5;
    const light = new THREE.PointLight('#ffb866', 0, out ? 10 : 8); light.position.set(lx, ly, z); scene.add(light);
    light.castShadow = !out; light.shadow.bias = -.002; light.shadow.needsUpdate = true;
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(.07, .2, .16, 16, 1, true), new THREE.MeshStandardMaterial({ color: '#2a2a2a', metalness: .7, side: THREE.DoubleSide }));
    shade.position.set(lx, ly + .12, z); scene.add(shade);
    if (out) box(.08, 2.1, .08, lx + .18, 1.05, z, m.wood);
    const plate = box(.12, .18, .04, out ? lx + .18 : sx, 1.3, out ? z + .06 : sz, m.white, false);
    plate.userData.lamp = { use: () => { light.intensity = light.intensity ? 0 : 7; click(); } };
    solids.push(plate); lamps.push(light);
  }

  buildOutside(scene, world);

  function update(dt) {
    for (const l of lamps) l.shadow.autoUpdate = l.intensity > 0;
    for (const d of doors) {
      const diff = d.target - d.pivot.rotation.y;
      if (!diff) continue;
      d.pivot.rotation.y += Math.sign(diff) * Math.min(Math.abs(diff), dt * 2.2);
      if (Math.abs(d.target - d.pivot.rotation.y) < 1e-4) {
        const a = d.pivot.rotation.y = d.target, p = d.pivot.position;
        d.collider.setTranslation({ x: p.x + Math.cos(a) * .55, y: 1.1, z: p.z - Math.sin(a) * .55 });
        d.collider.setRotation({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) });
        d.collider.setEnabled(true);
      }
    }
  }
  return { solids, doors, lamps, hideSpots, update };
}
