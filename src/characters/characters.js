import * as THREE from 'three';
import { GLTFLoader } from '/vendor/three-examples/loaders/GLTFLoader.js';

export const NAMES = ['Flame Dancer', 'Casino Dealer', 'Swordswoman', 'Mielsie — Snowberry Sweetheart'];
const FILES = ['dancer', 'dealer', 'swordswoman', 'mielsie'];

// Existing characters use the project's compact binary format.
async function loadBinary(file) {
  const res = await fetch(`/src/characters/${file}.bin`);
  if (!res.ok) throw new Error(`Character file missing: ${file}.bin`);
  const data = await res.arrayBuffer();
  const [nv, nt] = new Uint32Array(data, 0, 2);
  const rgba = new Uint8Array(data, 8 + nv * 12, nv * 4);
  const colors = new Float32Array(nv * 3), tint = new THREE.Color();
  for (let i = 0; i < nv; i++) tint.setRGB(rgba[i * 4] / 255, rgba[i * 4 + 1] / 255, rgba[i * 4 + 2] / 255, THREE.SRGBColorSpace).toArray(colors, i * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(data, 8, nv * 3), 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(data, 8 + nv * 16, nt * 3), 1));
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, side: THREE.DoubleSide }));
}

// Mielsie is supplied as a GLB with its textures embedded in the file.
async function loadMielsie() {
  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync('/src/characters/mielsie.glb');
  const model = gltf.scene;
  const bounds = new THREE.Box3().setFromObject(model);
  const height = Math.max(.001, bounds.max.y - bounds.min.y);
  model.scale.setScalar(1.85 / height);
  const fitted = new THREE.Box3().setFromObject(model);
  model.position.y -= fitted.min.y;
  model.traverse(object => {
    if (object.isMesh) {
      object.castShadow = true;
      object.receiveShadow = true;
      if (Array.isArray(object.material)) object.material.forEach(m => { m.needsUpdate = true; });
      else if (object.material) object.material.needsUpdate = true;
    }
  });
  return model;
}

const loaded = []; // one download per model, shared by every copy
export function createCharacters(parent) {
  const cache = [];
  let wanted = 0;
  const gap = document.querySelector('#party span');
  if (gap) gap.style.width = 'min(30vw, 300px)';
  return async index => {
    if (!Number.isInteger(index) || index < 0 || index >= FILES.length) index = 0;
    wanted = index;
    cache[index] ||= (loaded[index] ||= index === 3 ? loadMielsie() : loadBinary(FILES[index]))
      .then(source => { const model = source.clone(true); model.visible = false; parent.add(model); return model; });
    const model = await cache[index];
    if (wanted !== index) return;
    for (const child of parent.children) child.visible = child === model;
  };
}
