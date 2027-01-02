import * as THREE from 'three';
// Procedural models built from rounded and turned shapes
export function soft(w, h, d, mat, r = .04) {
  const b = Math.min(r, w / 2.5, h / 2.5, d / 2.5), x = w / 2 - b, y = h / 2 - b, s = new THREE.Shape();
  s.absarc(x, y, .001, 0, Math.PI / 2); s.absarc(-x, y, .001, Math.PI / 2, Math.PI);
  s.absarc(-x, -y, .001, Math.PI, Math.PI * 1.5); s.absarc(x, -y, .001, Math.PI * 1.5, Math.PI * 2);
  const g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * b, bevelThickness: b, bevelSize: b, bevelSegments: 3 });
  g.center();
  return new THREE.Mesh(g, mat);
}
const flat = color => new THREE.MeshStandardMaterial({ color, roughness: .6 });

function kit(g) {
  const add = (mesh, x, y, z) => { mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true; g.add(mesh); return mesh; };
  return {
    add,
    box: (w, h, d, mat, x, y, z, r) => add(soft(w, h, d, mat, r), x, y, z),
    cyl: (top, bottom, h, mat, x, y, z, sides = 16) => add(new THREE.Mesh(new THREE.CylinderGeometry(top, bottom, h, sides), mat), x, y, z),
    ball: (r, mat, x, y, z) => add(new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), mat), x, y, z)
  };
}

export function furniture(type, m, size) {
  const g = new THREE.Group(), { add, box, cyl, ball } = kit(g);
  const legs = (w, d, h, mat) => { for (const x of [-w, w]) for (const z of [-d, d]) cyl(.035, .025, h, mat, x, h / 2, z, 8); };
  const make = {
    sofa() { legs(1, .35, .12, m.wood); box(2.2, .25, .9, m.cloth, 0, .25, 0, .08); box(2.2, .6, .22, m.cloth, 0, .68, -.34, .1);
      for (const x of [-1, 1]) box(.22, .35, .9, m.cloth, x, .52, 0, .1); for (const x of [-.59, 0, .59]) box(.57, .16, .65, m.cloth, x, .46, .1, .07); return [2.25, 1, .9]; },
    table() { const [w, d] = size || [1.4, .8], h = size ? .83 : .72; box(w, .06, d, m.wood, 0, h, 0, .02); legs(w / 2 - .1, d / 2 - .1, h, m.wood); return [w, h + .02, d]; },
    chair() { legs(.18, .18, .45, m.wood); box(.46, .06, .46, m.wood, 0, .47, 0); for (const x of [-.18, .18]) cyl(.025, .025, .55, m.wood, x, .76, -.2); box(.44, .14, .04, m.wood, 0, .96, -.2); return [.5, 1, .5]; },
    bed() { legs(.8, 1, .18, m.wood); box(1.8, .2, 2.2, m.wood, 0, .26, 0); box(1.7, .22, 2.1, m.white, 0, .46, 0, .1); box(1.76, .1, 1.4, m.cloth, 0, .59, .36, .05);
      for (const x of [-.42, .42]) box(.68, .16, .42, m.white, x, .64, -.75, .08); box(1.85, 1.1, .1, m.wood, 0, .65, -1.12, .04); return [1.85, .7, 2.3]; },
    wardrobe() { box(1.2, 2, .6, m.wood, 0, 1.05, 0, .02); box(1.3, .08, .68, m.wood, 0, 2.08, 0); for (const x of [-.29, .29]) box(.54, 1.8, .03, m.wood, x, 1.05, .32, .015); for (const x of [-.06, .06]) ball(.025, m.metal, x, 1.05, .36); return [1.3, 2.1, .65]; },
    counter() { box(3, .82, .65, m.wood, 0, .43, 0, .02); box(3.1, .07, .72, m.stone, 0, .88, 0); for (const x of [-1.1, -.37, .37, 1.1]) { box(.68, .68, .03, m.wood, x, .42, .34); cyl(.012, .012, .2, m.metal, x + .22, .6, .38); }
      add(new THREE.Mesh(new THREE.TorusGeometry(.22, .025, 8, 24), m.metal), .6, .92, 0).rotation.x = Math.PI / 2; cyl(.02, .02, .3, m.metal, .6, 1.05, -.28); return [3.1, .92, .72]; },
    fridge() { box(.8, 1.85, .7, m.white, 0, .93, 0, .08); box(.78, .012, .01, m.dark, 0, 1.3, .355); for (const y of [1.05, 1.55]) cyl(.015, .015, .35, m.metal, .28, y, .38); return [.8, 1.85, .72]; },
    shelf() { for (const x of [-.6, .6]) box(.06, 1.8, .35, m.wood, x, .9, 0); for (let y = .1; y < 1.9; y += .43) { box(1.2, .04, .35, m.wood, 0, y, 0);
      if (y < 1.5) for (let x = -.52; x < .5; x += .08) { const h = .2 + Math.random() * .14; box(.06, h, .22, flat(new THREE.Color().setHSL(Math.random(), .3, .25)), x, y + h / 2 + .02, 0, .008); } } return [1.25, 1.8, .38]; },
    plant() { add(new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [.13, 0], [.2, .34], [.22, .36]].map(p => new THREE.Vector2(...p)), 20), m.stone), 0, 0, 0);
      for (let i = 0; i < 40; i++) { const leaf = ball(.09, m.leaf, (Math.random() - .5) * .4, .45 + Math.random() * .45, (Math.random() - .5) * .4); leaf.scale.set(1, .15, .5); leaf.rotation.set(Math.random(), Math.random() * 3, Math.random()); } return [.45, .9, .45]; },
    tv() { box(1.4, .45, .45, m.wood, 0, .27, 0); box(.3, .1, .2, m.dark, 0, .54, 0); box(1.2, .7, .07, m.dark, 0, .95, 0, .02); return [1.4, 1.3, .45]; },
    tub() { box(1.7, .55, .8, m.white, 0, .32, 0, .2); box(1.45, .04, .58, m.dark, 0, .6, 0, .02); cyl(.02, .02, .25, m.metal, -.75, .72, 0); return [1.7, .65, .8]; },
    tent() { const t = cyl(.02, 1.7, 1.9, m.canvas, 0, .95, 0, 4); t.rotation.y = Math.PI / 4; const flap = cyl(.01, .45, 1.1, m.dark, 0, .53, 1.02, 3); flap.rotation.x = -.55; flap.scale.z = .15; return [2.2, 1.6, 2.2]; },
    tree() { cyl(.14, .24, 2, m.wood, 0, 1, 0, 10); for (let i = 0; i < 4; i++) cyl(.05, 1.3 - i * .24, 1.1, m.leaf, 0, 1.9 + i * .6, 0, 11); return [.5, 2, .5]; },
    log() { cyl(.18, .2, 1.6, m.wood, 0, .19, 0).rotation.z = Math.PI / 2; return [1.6, .38, .38]; },
    picnic() { box(1.8, .07, .8, m.wood, 0, .74, 0); for (const z of [-.65, .65]) box(1.8, .06, .25, m.wood, 0, .45, z); for (const x of [-.7, .7]) { box(.08, .7, .5, m.wood, x, .37, 0); box(.08, .07, 1.5, m.wood, x, .4, 0); } return [1.8, .78, 1.55]; },
    fire() { for (let i = 0; i < 10; i++) ball(.13, m.stone, Math.cos(i * .628) * .55, .08, Math.sin(i * .628) * .55).scale.y = .7;
      for (let i = 0; i < 3; i++) { const l = cyl(.06, .07, .8, m.wood, 0, .14, 0, 8); l.rotation.set(Math.PI / 2, 0, i * 1.05, 'YXZ'); }
      cyl(0, .18, .5, new THREE.MeshBasicMaterial({ color: '#ff8a2a', transparent: true, opacity: .85 }), 0, .4, 0, 7); add(new THREE.PointLight('#ff7a22', 6, 9), 0, .8, 0); return [1.2, .4, 1.2]; }
  };
  return [g, make[type]()];
}

// Detail for the hand-held gear; id matches the equipment list
export function gadget(id, parent) {
  const { box, cyl, ball } = kit(parent);
  const dark = flat('#1b1e24'), metal = new THREE.MeshStandardMaterial({ color: '#9aa0a8', metalness: .9, roughness: .3 });
  const color = flat(['#30343c', '#c9a227', '#d06a2c', '#4a2a70', '#7a2f2f', '#4a2a22', '#2f7a46', '#2f5d7a'][id]);
  const glow = c => new THREE.MeshBasicMaterial({ color: c });
  const tube = (r1, r2, len, mat, z) => { cyl(r1, r2, len, mat, 0, 0, z).rotation.x = -Math.PI / 2; };
  if (id === 0 || id === 3) { tube(.035, .035, .2, color, .03); tube(.055, .04, .07, metal, -.1); tube(.045, .045, .01, glow(id ? '#a060ff' : '#fff6d0'), -.14); return; }
  if (id === 5) { box(.22, .025, .28, color, 0, -.02, 0); box(.2, .03, .26, flat('#d9d4c7'), .008, .005, 0); box(.22, .01, .28, color, 0, .027, 0); return; }
  if (id === 6) { cyl(.11, .12, .05, dark, 0, -.02, 0); ball(.065, color, 0, .02, 0); for (let i = 0; i < 6; i++) ball(.008, glow('#4dff7a'), Math.cos(i) * .05, .06, Math.sin(i) * .05); return; }
  if (id === 2) { box(.09, .08, .22, color, 0, .01, -.02, .03); box(.06, .05, .08, dark, 0, -.03, .08, .02); tube(.025, .03, .04, metal, -.15); return; }
  box(.14, .07, .22, color, 0, 0, 0, .025);
  if (id === 7) { tube(.045, .05, .07, dark, -.14); tube(.03, .03, .01, metal, -.18); box(.08, .01, .08, glow('#24485a'), 0, .042, .03); return; }
  cyl(.006, .006, .12, metal, .05, .06, -.1).rotation.x = -.5;
  if (id === 1) ['#3f3', '#9f3', '#ff3', '#f93', '#f33'].forEach((c, i) => { const led = ball(.01, glow(c), -.05 + i * .025, .042, -.06); led.name = 'led'; led.userData.color = c; });
  else for (let i = 0; i < 4; i++) box(.09, .008, .012, dark, 0, .04, .01 + i * .025);
}
