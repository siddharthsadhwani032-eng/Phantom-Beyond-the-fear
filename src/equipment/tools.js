import * as THREE from 'three';
import { createGhost, ROOMS, roomOf } from '../ghosts/ghost.js';
import { MAP } from '../environment/maps.js';
import { gadget } from '../environment/furniture.js';
import { createViewModel, setLeds } from './viewmodel.js';
import { click } from '../audio/audio.js';

export function createGame(scene, house, camera, torch, renderer, onDeath, openJournal) {
  const ghost = createGhost(scene, house);
  let sel = 0, sanity = 100, pills = 2, temp = 18, sayTime = 0, writeTime = 12, clock = 0, watching = false;
  const inv = [null, null, null];
  const element = (tag, css, parent = document.body) => { const e = document.createElement(tag); e.style.cssText = css; if (parent === document.body) e.className = 'hud'; parent.append(e); return e; };
  const hud = element('div', 'position:fixed;left:10px;top:10px;white-space:pre-line;text-shadow:0 0 4px #000;pointer-events:none');
  const say = element('div', 'position:fixed;top:18%;width:100%;text-align:center;font-size:22px;pointer-events:none');
  const bar = element('div', 'position:fixed;bottom:8px;width:100%;display:flex;gap:6px;justify-content:center;z-index:2');
  const slots = inv.map((_, i) => { const b = element('button', 'width:78px;height:62px;font-size:12px', bar); b.onclick = () => { sel = i; }; return b; });
  element('button', 'width:78px', bar).textContent = 'Journal';
  bar.lastChild.onclick = openJournal;
  const tell = text => { say.textContent = text; sayTime = 4; };

  const names = ['Flashlight', 'EMF Reader', 'Thermometer', 'UV Light', 'Spirit Box', 'Writing Book', 'D.O.T.S. Projector', 'Video Camera'];
  const items = names.map((name, i) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(.24, .12, .32), new THREE.MeshBasicMaterial({ visible: false }));
    gadget(i, mesh);
    mesh.position.set(MAP.spawn[0] + 1.7, .91, MAP.spawn[1] - 1.55 + i * .44);
    const item = { id: i, name, mesh, on: false };
    mesh.userData.item = { label: 'Pick up ' + name, use: () => pickup(item) };
    scene.add(mesh); house.solids.push(mesh);
    return item;
  });
  function pickup(item) {
    const slot = inv[sel] ? inv.indexOf(null) : sel;
    if (slot < 0) return tell('Slots full. Drop something first.');
    inv[slot] = item; sel = slot; click();
    scene.remove(item.mesh);
    house.solids.splice(house.solids.indexOf(item.mesh), 1);
  }
  function drop(p) {
    const item = inv[sel];
    if (!item) return;
    item.mesh.position.set(p.x, .05, p.z);
    item.mesh.rotation.y = camera.rotation.y;
    scene.add(item.mesh); house.solids.push(item.mesh);
    inv[sel] = null; writeTime = 12; click();
  }
  const placed = item => item.mesh.parent && item.mesh.position.y < .2;

  const monitor = new THREE.PerspectiveCamera(80, innerWidth / innerHeight, .05, 30);
  monitor.layers.enable(1);
  const cloud = (geometry, color, size) => new THREE.Points(geometry, new THREE.PointsMaterial({ color, size }));
  const scatter = (n, w, h, d) => new THREE.BufferGeometry().setFromPoints(Array.from({ length: n }, () =>
    new THREE.Vector3((Math.random() - .5) * w, Math.random() * h, (Math.random() - .5) * d)));
  const orbs = cloud(scatter(14, 3, 2.2, 2), '#dfefff', .06);
  orbs.position.copy(ROOMS[ghost.home]); orbs.layers.set(1); orbs.visible = ghost.has(6); scene.add(orbs);
  const dots = cloud(scatter(220, 3, 2.4, 3), '#2bff55', .02);
  const shade = cloud(new THREE.CapsuleGeometry(.25, 1.1, 8, 16), '#4dff7a', .035);
  scene.add(dots, shade);

  const done = new Set();
  const hand = createViewModel(renderer, scene);
  return {
    ghost, done, tell, drawHand: () => { if (!watching) hand.draw(); }, addPills: n => { pills += n; },
    view: () => watching ? monitor : camera,
    key(code, p) {
      const n = Number(code.replace('Digit', '')), item = inv[sel];
      if (n >= 1 && n <= 3) sel = n - 1;
      if (code === 'KeyG') drop(p);
      if (code === 'KeyQ' && item) { item.on = !item.on; click(); }
      if (code === 'KeyF') { const f = inv.find(i => i?.id === 0); if (f) f.on = !f.on; }
      if (code === 'KeyR' && item?.id === 4 && item.on) {
        const close = Math.hypot(p.x - ghost.figure.position.x, p.z - ghost.figure.position.z) < 4;
        const words = ['“Behind you.”', '“Leave.”', '“Cold…”', '“Here.”'];
        tell(close && ghost.has(1) && Math.random() < .6 ? words[Math.floor(Math.random() * 4)] : '…static…');
      }
      if (code === 'KeyV') {
        const cam = items[7];
        watching = !watching && !!placed(cam) && cam.on;
        if (watching) { monitor.position.copy(cam.mesh.position).setY(1.2); monitor.rotation.set(0, cam.mesh.rotation.y, 0); }
        else tell('Turn the camera on and drop it, then watch.');
      }
      if (code === 'KeyM' && pills) { pills--; sanity = Math.min(100, sanity + 30); tell('Sanity restored'); }
    },
    update(dt, p, crouching) {
      const room = roomOf(p), item = inv[sel], holding = id => item?.id === id && item.on;
      sanity = Math.max(0, sanity - dt * (house.lamps[room].intensity > 0 ? .06 : .25));
      torch.visible = holding(3) || inv.some(i => i?.id === 0 && i.on);
      torch.color.set(holding(3) ? '#8b4dff' : '#fff1d6');
      for (const print of ghost.prints) print.visible = holding(3);
      if (ghost.update(dt, p, sanity, crouching && !torch.visible)) return onDeath();
      if (ghost.manifested) { ghost.manifested = false; sanity = Math.max(0, sanity - 8); }

      temp += ((room === ghost.home ? (ghost.has(3) ? -4 : 8) : 18) - temp) * Math.min(1, dt * .5);
      const book = items[5].mesh;
      if (placed(items[5]) && ghost.has(2) && roomOf(book.position) === ghost.home && (writeTime -= dt) < 0 && !book.userData.ink) {
        const ink = new THREE.Mesh(new THREE.TorusKnotGeometry(.07, .007, 80, 6), new THREE.MeshBasicMaterial({ color: '#8a0f12' }));
        ink.rotation.x = Math.PI / 2; ink.position.y = .05; ink.scale.z = .1; book.add(ink); book.userData.ink = true;
      }
      clock = (clock + dt) % 12;
      const laser = items[6];
      dots.visible = !!placed(laser) && laser.on;
      dots.position.copy(laser.mesh.position).setY(0);
      shade.visible = dots.visible && ghost.has(5) && roomOf(dots.position) === ghost.home && clock < 3;
      shade.position.set(dots.position.x + clock - 1.5, .9, dots.position.z);
      orbs.rotation.y += dt * .2;
      if (!placed(items[7]) || !items[7].on) watching = false;
      renderer.toneMappingExposure = watching ? 4 : 1;

      const level = ghost.emf > 0 && Math.hypot(p.x - ghost.emfAt.x, p.z - ghost.emfAt.z) < 2.5 ? ghost.level : 1;
      if (item?.on && item.id === 1 && level >= 3) done.add('emf');
      if (item?.on && item.id === 2 && temp < 10) done.add('cold');
      if (placed(items[7]) && items[7].on) done.add('cam');
      hand.update(item, level, item?.id === 1 ? `EMF ${level}` : item?.id === 2 ? `${temp.toFixed(1)}°C` : '');
      hand.nightVision(watching, dt);
      const emf = items[1], at = emf.mesh.position;
      setLeds(emf.mesh, !emf.on ? 0 : ghost.emf > 0 && Math.hypot(at.x - ghost.emfAt.x, at.z - ghost.emfAt.z) < 2.5 ? ghost.level : 1);
      const reading = !item ? '' : !item.on ? 'OFF' : item.id === 1 ? '●'.repeat(level) + '○'.repeat(5 - level) + `  EMF ${level}` : item.id === 2 ? `${temp.toFixed(1)} °C` : 'ON';
      slots.forEach((b, i) => { b.textContent = inv[i]?.name || String(i + 1); b.style.borderColor = i === sel ? '#c99a5b' : '#7f93b5'; });
      if ((sayTime -= dt) < 0) say.textContent = '';
      hud.textContent = `Sanity ${Math.round(sanity)}%  Pills ${pills}\n${item ? item.name + ': ' + reading : 'Empty hand'}${ghost.hunting > 0 ? '\nHUNT! Run, or lights off and crouch' : ''}`;
    }
  };
}
