import * as THREE from 'three';

export const NAMES = ['Flame Dancer', 'Casino Dealer', 'Swordswoman'];
const FILES = ['dancer', 'dealer', 'swordswoman'];

// File layout: vertex count, triangle count, positions, RGBA colours, indices
async function load(file) {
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

const loaded = []; // one download per model, shared by every copy
export function createCharacters(parent) {
  const cache = [];
  let wanted = 0;
  const gap = document.querySelector('#party span');
  if (gap) gap.style.width = 'min(30vw, 300px)'; // room for the model between the slots
  return async index => {
    wanted = index;
    cache[index] ||= (loaded[index] ||= load(FILES[index])).then(source => { const mesh = source.clone(); mesh.visible = false; parent.add(mesh); return mesh; });
    const mesh = await cache[index];
    if (wanted !== index) return;
    for (const child of parent.children) child.visible = child === mesh;
  };
}
