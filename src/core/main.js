import * as THREE from 'three';
import RAPIER from 'rapier';
import { settings, initMenu } from '../ui/menu.js';
import { startAudio, setVolume } from '../audio/audio.js';
import { buildHouse } from '../environment/house.js';
import { createPlayer } from '../player/player.js';
import { createGame } from '../equipment/tools.js';
import { createCharacters } from '../characters/characters.js';
import { initOnline } from '../ui/account.js';
import { createContract } from '../missions/contract.js';
import { createJournal } from '../journal/journal.js';

await RAPIER.init();
const touch = matchMedia('(pointer: coarse)').matches;
const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2('#05070c', 0.07);
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 60);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);
const house = buildHouse(scene, world);
house.lamps[0].intensity = 7;
const player = createPlayer(camera, world);
const torch = new THREE.SpotLight('#fff1d6', 30, 14, 0.45, 0.6, 1.8);
torch.position.set(0.2, -0.2, 0); torch.target.position.set(0, 0, -5);
camera.add(torch, torch.target); scene.add(camera);

// Lobby character
const lobby = new THREE.Scene(), view = new THREE.PerspectiveCamera(40, innerWidth / innerHeight);
view.position.set(0, 1.1, 4.5);
// Load the cinematic lobby image as the actual Three.js scene background.
// The renderer canvas is opaque, so a CSS body background alone stays hidden.
const lobbyBackground = new THREE.TextureLoader().load('/lobby-bg.png');
lobbyBackground.colorSpace = THREE.SRGBColorSpace;
lobby.background = lobbyBackground;
const hero = new THREE.Group();
const showCharacter = createCharacters(hero);
const front = new THREE.DirectionalLight('#ffffff', 1.4); front.position.set(1, 2, 4);
lobby.add(hero, front, new THREE.HemisphereLight('#dfe6ff', '#3a2e28', 1.6));

const $ = id => document.getElementById(id);
const menu = $('menu'), play = $('play'), prompt = $('prompt');
let started = false, journal, contract, manualPointerUnlock = false;
const resume = () => { menu.hidden = true; if (!touch) renderer.domElement.requestPointerLock(); };
const pause = () => { menu.hidden = false; play.textContent = 'Resume'; player.keys.clear(); document.exitPointerLock?.(); };
const openJournal = () => { if (!started) return; journal.toggle(); player.keys.clear(); if (journal.el.hidden) resume(); };
const playing = () => started && menu.hidden && journal.el.hidden;
const game = createGame(scene, house, camera, torch, renderer, () => contract.finish(true), openJournal);
journal = createJournal(game.ghost, resume, () => contract.finish(false));
contract = createContract({ scene, house, camera, renderer, game, journal, torch,
  paint: showCharacter });

play.onclick = () => { started = true; contract.start(); startAudio(); resume(); };
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && started && journal.el.hidden) { if (manualPointerUnlock) { manualPointerUnlock = false; } else pause(); } });

const ray = new THREE.Raycaster(); ray.far = 2.2;
function lookedAt() {
  ray.setFromCamera(new THREE.Vector2(), camera);
  const data = ray.intersectObjects(house.solids, false)[0]?.object.userData;
  return data?.door || data?.lamp || data?.item || data?.hide;
}
function act(code) {
  if (code === 'KeyJ') return openJournal();
  if (!playing()) return;
  if (code === 'Escape') return pause();
  if (code === 'KeyQ') { if (document.pointerLockElement) { manualPointerUnlock = true; document.exitPointerLock?.(); } return; }
  if (code === 'KeyE') { if (game.isHidden()) game.toggleHide(null, player); else { const target = lookedAt(); if (target?.capacity) game.toggleHide(target, player); else target?.use?.(player.position()); } }
  else if (code === 'KeyP') contract.photo();
  else game.key(code, player.position());
}
addEventListener('keydown', e => { if (!e.repeat && !['TEXTAREA','INPUT','BUTTON'].includes(e.target.tagName)) act(e.code); });

if (touch) {
  const bar = document.createElement('div');
  bar.style.cssText = 'position:fixed;right:8px;top:8px;width:150px;display:flex;flex-wrap:wrap;gap:6px;justify-content:flex-end;z-index:2';
  for (const [label, code] of [['Menu', 'Escape'], ['✋ Take', 'KeyE'], ['On/Off', 'KeyM'], ['Drop', 'MouseLeft'], ['Ask', 'KeyR'], ['Talk', 'KeyT'], ['Photo', 'KeyP'], ['Watch', 'KeyV'], ['Pill', 'KeyH'], ['Crouch', 'KeyC'], ['Run', 'ShiftLeft']]) {
    const b = document.createElement('button');
    b.textContent = label;
    b.onclick = () => {
      if (code === 'KeyC' || code === 'ShiftLeft') player.keys.has(code) ? player.keys.delete(code) : player.keys.add(code);
      else if (code === 'MouseLeft') game.key('MouseLeft', player.position());
      else act(code);
    };
    bar.append(b);
  }
  bar.className = 'hud';
  document.body.append(bar);
}
// Left half of the screen moves, right half looks
const fingers = new Map(), canvas = renderer.domElement;
canvas.addEventListener('mousedown', e => { if (!touch && e.button === 0 && playing() && document.pointerLockElement === canvas) { e.preventDefault(); game.key('MouseLeft', player.position()); } });
canvas.onclick = () => { if (!touch && playing() && !document.pointerLockElement) canvas.requestPointerLock(); };
canvas.onpointerdown = e => { if (e.pointerType !== 'mouse') fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, move: e.clientX < innerWidth / 2 }); };
canvas.onpointermove = e => {
  const f = fingers.get(e.pointerId);
  if (!f || !playing()) return;
  const dx = e.clientX - f.x, dy = e.clientY - f.y;
  if (f.move) for (const [key, on] of [['KeyW', dy < -20], ['KeyS', dy > 20], ['KeyA', dx < -20], ['KeyD', dx > 20]]) on ? player.keys.add(key) : player.keys.delete(key);
  else { player.look(dx * 2, dy * 2); f.x = e.clientX; f.y = e.clientY; }
};
canvas.onpointerup = canvas.onpointercancel = e => {
  if (fingers.get(e.pointerId)?.move) for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD']) player.keys.delete(k);
  fingers.delete(e.pointerId);
};

function resize() {
  camera.aspect = view.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix(); view.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
}
addEventListener('resize', resize);
initMenu(() => {
  const level = ['Low', 'Medium', 'High', 'Ultra'].indexOf(settings.quality);
  renderer.setPixelRatio(Math.min(devicePixelRatio, [0.75, 1, 1.5, 2][level]));
  resize();
  renderer.shadowMap.enabled = level > 0; torch.castShadow = level > 0;
  scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
  setVolume();
});

initOnline(scene, player, { lobby, camera, game, inGame: () => started });
const STEP = 1 / 60;
let last = performance.now(), pending = 0;
world.timestep = STEP; world.step();
renderer.setAnimationLoop(now => {
  // An error must never stop the loop: show it and keep drawing
  try {
  pending += Math.min((now - last) / 1000, 0.1); last = now;
  while (pending >= STEP) {
    if (playing()) { if (!game.isHidden()) player.update(STEP); house.update(STEP); world.step(); game.update(STEP, player.position(), player.keys.has('KeyC')); contract.update(); }
    pending -= STEP;
  }
  if (!playing()) player.update(1e-6);
  const item = playing() && lookedAt();
  prompt.textContent = playing() && game.isHidden() ? 'HIDDEN — PRESS E TO LEAVE' : playing() && !touch && !document.pointerLockElement ? 'Click to look around' : item ? (item.label || 'Use') + (touch ? '' : ' (E)') : '';
  if (item?.capacity) item.label = 'HIDEEE!!!!! HEREE — PRESS E TO HIDE';
  } catch (err) { pending = 0; report(err); }
  hero.rotation.y = Math.sin(now / 2000) * .4;
  try {
  if (started) { renderer.render(scene, game.view()); game.drawHand(); } else renderer.render(lobby, view);
  } catch (err) { report(err); }
});
