import * as THREE from 'three';
import { FBXLoader } from '/vendor/three-examples/loaders/FBXLoader.js';
import { MAP } from '../environment/maps.js';
import { footstep, creak, click } from '../audio/audio.js';

export const EVIDENCE = ['EMF Level 5', 'Spirit Box', 'Ghost Writing', 'Freezing', 'Ultraviolet', 'D.O.T.S.', 'Ghost Orbs'];
// name, evidence ids, hunt speed, hunts below sanity, activity, behaviour
export const GHOSTS = [
  ['Veyra', '013', 1.7, 50, 1, 'Talkative and balanced. Weak when you stay in lit rooms.'],
  ['Hollow', '024', 1.4, 40, 1.5, 'Very active with doors. Slow hunter.'],
  ['Mourner', '056', 1.5, 55, .7, 'Quiet and shy. Hunts early.'],
  ['Cinder', '124', 2.2, 35, 1, 'Fast hunter, but waits for low sanity.'],
  ['Whisperer', '135', 1.6, 45, 1.2, 'Loves to answer questions.'],
  ['Drowned Bride', '146', 1.5, 60, .9, 'Stays near her room. Hunts early.'],
  ['Stalker', '236', 2.0, 45, .8, 'Rarely shows itself, then moves quickly.'],
  ['Knocker', '045', 1.6, 40, 1.8, 'Noisy. Constantly touches things.'],
  ['Pale Child', '256', 1.8, 50, 1.3, 'Plays with lights.'],
  ['Gravebound', '346', 1.3, 65, .8, 'Very slow, hunts very early.'],
  ['Churel', '012', 1.7, 50, 1.1, 'Balanced hunter that often disturbs things.'],
  ['Pishach', '014', 1.9, 45, 1.0, 'Quick in a hunt.'],
  ['Vetala', '015', 1.5, 55, 1.4, 'Restless and active.'],
  ['Brahmarakshas', '016', 1.4, 65, 0.9, 'Slow, but hunts early.'],
  ['Nishi', '023', 1.6, 45, 0.7, 'Stays quiet for long spells.'],
  ['Yakshini', '025', 1.8, 40, 1.2, 'Waits for low sanity, then moves fast.'],
  ['Mohini', '026', 1.5, 55, 1.0, 'Steady and early to hunt.'],
  ['Masan', '036', 1.3, 60, 1.6, 'Touches things constantly. Slow.'],
  ['Kichkandi', '134', 2.0, 35, 0.9, 'Fast, rarely hunts early.'],
  ['Skondhokata', '156', 2.1, 40, 0.8, 'Quiet, then very fast.'],
  ['Daayan', '245', 1.6, 50, 1.5, 'Busy with lights and doors.']
].map(([name, ev, speed, huntAt, activity, info]) => ({ name, ev: [...ev].map(Number), speed, huntAt, activity, info }));

export const ROOMS = MAP.rooms.map(r => new THREE.Vector3(r[0], 0, r[1]));
export const roomOf = p => {
  const inside = MAP.rooms.findIndex(([x, z, w, d]) => Math.abs(p.x - x) <= w && Math.abs(p.z - z) <= d);
  return inside >= 0 ? inside : 0;
};

export function createGhost(scene, house) {
  let code = null;
  try { code = sessionStorage.getItem('phantom.room'); } catch {}
  const seed = code ? parseInt(code, 16) : Math.floor(Math.random() * 1e6); // a room shares one ghost
  const type = GHOSTS[seed % GHOSTS.length];
  const has = id => type.ev.includes(id);
  const home = Math.floor(seed / GHOSTS.length) % ROOMS.length;
  const figure = new THREE.Group();
  // Keep a lightweight fallback until the supplied FBX ghost has loaded.
  const fallback = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: '#8b96a0', transparent: true, opacity: .65 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(.25, .9, 6, 12), skin); body.position.y = .75;
  const head = new THREE.Mesh(new THREE.SphereGeometry(.18, 16, 12), skin); head.position.y = 1.55;
  fallback.add(body, head);
  for (const x of [-.06, .06]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(.025), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
    eye.position.set(x, 1.58, .16); fallback.add(eye);
  }
  figure.add(fallback);
  figure.position.copy(ROOMS[home]); figure.visible = false; scene.add(figure);

  // One shared Granny-style FBX model is used for every ghost manifestation.
  const loader = new FBXLoader();
  loader.setResourcePath('/ghost-assets/');
  loader.load('/ghost-assets/ghost.fbx', model => {
    model.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(model);
    const size = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    const height = Math.max(size.y, 0.001);
    model.scale.setScalar(1.75 / height);
    model.position.set(-center.x * model.scale.x, -bounds.min.y * model.scale.y, -center.z * model.scale.z);
    model.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = true;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const mat of mats) {
        if (mat) { mat.transparent = true; mat.opacity = Math.min(mat.opacity ?? 1, .88); mat.side = THREE.DoubleSide; mat.needsUpdate = true; }
      }
    });
    figure.remove(fallback);
    figure.add(model);
  }, undefined, err => console.error('PHANTOM ghost FBX failed to load:', err));

  const prints = [], goal = ROOMS[home].clone();
  const ghost = { type, has, home, figure, prints, hunting: 0, emf: 0, emfAt: new THREE.Vector3() };
  let next = 6, show = 0, cooldown = 45, step = 0;

  function interact(player) {
    const targets = house.solids.filter(o => (o.userData.door || o.userData.lamp) &&
      o.getWorldPosition(new THREE.Vector3()).setY(0).distanceTo(figure.position) < 4.5);
    const target = targets[Math.floor(Math.random() * targets.length)];
    if (!target) return creak();
    const { door, lamp } = target.userData;
    if (door) door.use(player); else lamp.use();
    target.getWorldPosition(ghost.emfAt);
    ghost.emf = 10;
    ghost.level = has(0) && Math.random() < .5 ? 5 : 2 + Math.floor(Math.random() * ROOMS.length);
    if (has(4)) for (const z of [-.045, .045]) {
      const print = new THREE.Mesh(new THREE.CircleGeometry(.05, 10), new THREE.MeshBasicMaterial({ color: '#7dffb0', side: THREE.DoubleSide }));
      print.position.set(door ? .25 : 0, 0, z); print.visible = false; target.add(print); prints.push(print);
    }
  }

  ghost.update = (dt, player, sanity, hidden) => {
    ghost.emf -= dt; show -= dt; cooldown -= dt; next -= dt;
    const flat = new THREE.Vector3(player.x, 0, player.z), dist = figure.position.distanceTo(flat);
    if (ghost.hunting > 0) {
      ghost.hunting -= dt;
      const seen = !(hidden && dist > 2); // torch off and crouching breaks its sight
      if (seen) goal.copy(flat);
      else if (figure.position.distanceTo(goal) < .3) goal.copy(ROOMS[Math.floor(Math.random() * ROOMS.length)]);
      const move = goal.clone().sub(figure.position);
      figure.position.addScaledVector(move.normalize(), Math.min(type.speed * dt, goal.distanceTo(figure.position)));
      figure.lookAt(flat.x, 0, flat.z);
      figure.visible = Math.sin(ghost.hunting * 17) > -.4;
      step -= dt; if (step < 0) { footstep(true); step = .45; }
      return dist < .55 && ghost.hunting < 17; // caught, after a 3 s grace
    }
    figure.position.lerp(goal, Math.min(1, dt * .4));
    figure.visible = show > 0;
    if (next < 0) {
      next = (6 + Math.random() * 7) / type.activity;
      goal.copy(ROOMS[home]).add(new THREE.Vector3(Math.random() * 3 - 1.5, 0, Math.random() * 2 - 1));
      const roll = Math.random();
      if (roll < .65) interact(player);
      else if (roll < .8) { show = 1.2; ghost.manifested = true; figure.lookAt(flat.x, 0, flat.z); click(); }
      else footstep(false);
    }
    if (cooldown < 0 && sanity < type.huntAt && Math.random() < dt * .08) {
      ghost.hunting = 20; cooldown = 50; creak();
    }
    return false;
  };
  // The ghost lives indoors: it wakes when someone enters and can never leave
  const roam = ghost.update, outside = p => p.z > MAP.d / 2 - .1;
  let entered = false;
  ghost.update = (dt, player, sanity, hidden) => {
    entered ||= !outside(player);
    if (!entered) return false;
    const safe = outside(player);
    const caught = roam(dt, player, safe ? 100 : sanity, hidden || safe);
    figure.position.x = THREE.MathUtils.clamp(figure.position.x, .4 - MAP.w / 2, MAP.w / 2 - .4);
    figure.position.z = THREE.MathUtils.clamp(figure.position.z, .4 - MAP.d / 2, MAP.d / 2 - .6);
    return !safe && caught;
  };
  return ghost;
}
