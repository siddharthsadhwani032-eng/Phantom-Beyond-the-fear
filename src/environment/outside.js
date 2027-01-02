import * as THREE from 'three';
import RAPIER from 'rapier';
import { MAP } from './maps.js';

// The yard in front of the house: exterior model, road and the equipment truck
export function buildOutside(scene, world) {
  const front = MAP.d / 2, door = MAP.exit[0], [sx, sz] = MAP.spawn, cx = sx + .7;
  const mat = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: .9, ...extra });
  const block = (w, h, d, x, y, z, material) => {
    if (material) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
      mesh.position.set(x, y, z); scene.add(mesh);
    }
  };
  const solid = (w, h, d, x, y, z, material) => {
    block(w, h, d, x, y, z, material);
    world.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y, z));
  };
  const half = MAP.w / 2 + 6, depth = 18;
  solid(half * 2, .2, depth, 0, -.12, front + depth / 2, mat('#141c12'));
  block(half * 2, .02, 7, 0, -.01, front + 9, mat('#17181c'));
  for (let x = -half + 1; x < half; x += 3) block(1.4, .02, .14, x, 0, front + 12, mat('#8a8458'));
  // Invisible edges of the yard
  solid(.2, 3, depth, -half, 1.5, front + depth / 2); solid(.2, 3, depth, half, 1.5, front + depth / 2);
  solid(half * 2, 3, .2, 0, 1.5, front + depth);
  for (const side of [-1, 1]) solid(6, 3, .2, side * (half - 3), 1.5, front);

  // Truck, open at the back and facing the front door
  const paint = mat('#3c4650', { metalness: .5, roughness: .5 }), tyre = mat('#0a0a0a');
  block(3.7, .02, 4.9, cx, .01, sz, mat('#2b2d30'));
  solid(.1, 2.6, 4.9, cx - 1.85, 1.3, sz, paint); solid(.1, 2.6, 4.9, cx + 1.85, 1.3, sz, paint);
  solid(3.8, 2.6, .1, cx, 1.3, sz + 2.5, paint);
  block(3.8, .1, 4.9, cx, 2.65, sz, paint);
  solid(3.2, 2, 1.6, cx, 1.2, sz + 3.4, paint);
  block(2.8, .7, .05, cx, 1.75, sz + 4.22, mat('#101c2c', { metalness: .9, roughness: .1 }));
  for (const x of [-1.9, 1.9]) for (const z of [-1.4, 3.3]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(.45, .45, .3, 20), tyre);
    wheel.rotation.z = Math.PI / 2; wheel.position.set(cx + x, .42, sz + z); scene.add(wheel);
  }
  const cabin = new THREE.PointLight('#dbe8ff', 6, 7); cabin.position.set(cx, 2.4, sz); scene.add(cabin);

  // Frame around the open front door
  const wood = mat('#241611');
  block(.14, 2.5, .3, door - .77, 1.25, front + .2, wood); block(.14, 2.5, .3, door + .77, 1.25, front + .2, wood);
  block(1.68, .14, .3, door, 2.45, front + .2, wood);
  const porch = new THREE.PointLight('#ff5a36', 5, 9); porch.position.set(door, 2.3, front + 1.4); scene.add(porch);
  const moon = new THREE.HemisphereLight('#6f86b8', '#14100c', 0); scene.add(moon);

  let house;
  loadHouse(door, front).then(mesh => { house = mesh; scene.add(mesh); }).catch(report);
  // The exterior hides while the camera is inside the house
  scene.onBeforeRender = (renderer, self, camera) => {
    const outside = camera.position.z > front - .2;
    if (house) house.visible = outside;
    moon.intensity = outside ? .8 : 0;
    if (scene.fog) scene.fog.density = outside ? .025 : .07;
  };
}

async function loadHouse(door, front) {
  const res = await fetch('/src/environment/house-exterior.bin');
  if (!res.ok) throw new Error('house-exterior.bin is missing');
  const data = await res.arrayBuffer();
  const [nv, nt] = new Uint32Array(data, 0, 2);
  const points = new Float32Array(data, 8, nv * 3), rgba = new Uint8Array(data, 8 + nv * 12, nv * 4);
  const index = new Uint32Array(data, 8 + nv * 16, nt * 3);
  const scale = 14.5, wide = Math.max(scale, (MAP.w + 3) / .71);
  const linear = Array.from({ length: 256 }, (_, i) => Math.pow(i / 255, 2.2));
  const colors = new Float32Array(nv * 3);
  for (let i = 0; i < nv; i++) {
    const o = i * 3;
    points[o] = (points[o] - .015) * wide + door;
    points[o + 1] = (points[o + 1] - .055) * scale;
    points[o + 2] = (points[o + 2] - .27) * scale + front + .3;
    for (let c = 0; c < 3; c++) colors[o + c] = linear[rgba[i * 4 + c]];
  }
  // Cut the doorway out of the model so that players can walk in
  const inDoorway = v => Math.abs(points[v * 3] - door) < .72 && points[v * 3 + 1] < 2.35 && points[v * 3 + 2] > front - 1;
  const kept = [];
  for (let i = 0; i < index.length; i += 3)
    if (![index[i], index[i + 1], index[i + 2]].some(inDoorway)) kept.push(index[i], index[i + 1], index[i + 2]);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(points, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(kept), 1));
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, color: '#b8b8c4', side: THREE.DoubleSide }));
}
