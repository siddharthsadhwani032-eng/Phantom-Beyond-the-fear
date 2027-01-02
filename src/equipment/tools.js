import * as THREE from 'three';
import { createGhost, ROOMS, roomOf } from '../ghosts/ghost.js';
import { MAP } from '../environment/maps.js';
import { gadget } from '../environment/furniture.js';
import { createViewModel, setLeds } from './viewmodel.js';
import { click, beep } from '../audio/audio.js';

export function createGame(scene, house, camera, torch, renderer, onDeath, openJournal) {
  const ghost = createGhost(scene, house);
  let sel = 0, sanity = 100, pills = 2, temp = 18, sayTime = 0, writeTime = 12, clock = 0, watching = false, hiddenSpot = null, huntFlicker = 0, lampBase = [];
  lampBase = house.lamps.map(l => l.intensity);
  const inv = [null, null, null];
  const element = (tag, css, parent = document.body) => { const e = document.createElement(tag); e.style.cssText = css; if (parent === document.body) e.className = 'hud'; parent.append(e); return e; };
  const hud = element('div', 'position:fixed;left:10px;top:10px;white-space:pre-line;text-shadow:0 0 4px #000;pointer-events:none');
  const say = element('div', 'position:fixed;top:18%;width:100%;text-align:center;font-size:22px;pointer-events:none');
  const bar = element('div', 'position:fixed;bottom:8px;width:100%;display:flex;gap:6px;justify-content:center;z-index:2');
  const slots = inv.map((_, i) => { const b = element('button', 'width:78px;height:62px;font-size:12px', bar); b.onclick = () => { sel = i; }; return b; });
  element('button', 'width:78px', bar).textContent = 'Journal';
  bar.lastChild.onclick = openJournal;
  const tell = text => { say.style.color = '#eee8dc'; say.style.fontSize = '22px'; say.textContent = text; sayTime = 4; };
  const spiritReply = answer => { say.style.color = '#ff293f'; say.style.fontSize = '20px'; say.style.fontWeight = '700'; say.textContent = 'SPIRIT BOX: ' + answer; sayTime = 3; };
  const spiritPanel = element('form', 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:min(360px,86vw);padding:14px;background:#090b12f2;border:1px solid #a9b9d8;border-radius:10px;box-shadow:0 0 28px #000;z-index:8;display:none;pointer-events:auto');
  spiritPanel.innerHTML = '<div style="font: bold 17px Georgia;color:#e6e1d5;margin-bottom:8px">SPIRIT BOX — ASK A QUESTION</div><input aria-label="Spirit Box question" maxlength="120" placeholder="Type your question..." style="box-sizing:border-box;width:100%;padding:10px;background:#151a25;color:#fff;border:1px solid #7184a5;border-radius:6px;font:14px Georgia"><div style="display:flex;gap:8px;margin-top:9px;justify-content:flex-end"><button type="button" data-close>Close</button><button type="submit">Ask Ghost</button></div>';
  const spiritInput = spiritPanel.querySelector('input');
  spiritPanel.addEventListener('submit', e => {
    e.preventDefault();
    const question = spiritInput.value.trim();
    if (!question) { spiritInput.focus(); return; }
    const p = window.__phantomPlayerPosition;
    const close = p && Math.hypot(p.x - ghost.figure.position.x, p.z - ghost.figure.position.z) < 5;
    const answer = close && ghost.has(1) ? 'YES' : 'NO';
    spiritPanel.style.display = 'none';
    spiritInput.value = '';
    spiritReply(answer);
    click();
  });
  spiritPanel.querySelector('[data-close]').onclick = () => { spiritPanel.style.display = 'none'; };
  const openSpiritBox = () => {
    if (spiritPanel.style.display === 'block') return;
    spiritPanel.style.display = 'block';
    spiritInput.focus();
  };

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
    if (item.id === 0) item.on = true;
    tell(item.name + ' added to slot ' + (slot + 1));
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

  let beepIn = 0;
  const done = new Set();
  const HINTS = ['M: light on/off', 'Lights rise where the ghost touched something', 'Find the cold room', 'Look at doors and switches for prints', 'R: type a question near the ghost', 'B: leave it in the cold room', 'Watch the dots for a shape. B: set it down', 'V: night vision. B: set it down'];
  const keys = element('div', 'position:fixed;left:12px;top:50%;transform:translateY(-50%);width:174px;max-width:22vw;z-index:3;padding:10px 11px;background:linear-gradient(145deg,rgba(5,7,13,.88),rgba(22,8,14,.86));border:1px solid #8c9ab2;border-left:3px solid #b51b35;border-radius:8px;box-shadow:0 8px 26px #0008;color:#eee8dc;font:11px/1.35 Arial,sans-serif;pointer-events:none;backdrop-filter:blur(5px)');
  keys.innerHTML = `<div style="font: bold 12px Georgia,serif;letter-spacing:.14em;color:#ff5268;border-bottom:1px solid #aeb8cc55;padding-bottom:7px;margin-bottom:6px">⌨ KEYBINDS</div>
    <div style="display:grid;grid-template-columns:48px 1fr;gap:5px 7px;align-items:center">
      <b style="color:#fff">W A S D</b><span>Move</span>
      <b style="color:#fff">SHIFT</b><span>Run</span>
      <b style="color:#fff">C</b><span>Crouch / hide</span>
      <b style="color:#fff">E</b><span>Pick up / interact</span>
      <b style="color:#fff">1 – 3</b><span>Inventory slots</span>
      <b style="color:#fff">LMB</b><span>Drop / place item</span>
      <b style="color:#fff">Q</b><span>Unlock mouse pointer</span>
      <b style="color:#fff">M</b><span>Item on / off</span>
      <b style="color:#fff">F</b><span>Flashlight toggle</span>
      <b style="color:#fff">R</b><span>Spirit Box question</span>
      <b style="color:#fff">V</b><span>Watch video camera</span>
      <b style="color:#fff">P</b><span>Take photo</span>
      <b style="color:#fff">J</b><span>Open journal</span>
      <b style="color:#fff">H</b><span>Use sanity pill</span>
      <b style="color:#fff">ESC</b><span>Pause / menu</span>
    </div>`;
  if (matchMedia('(pointer: coarse)').matches) keys.remove();
  const lamp = new THREE.PointLight('#ffd9a0', 5, 5); lamp.position.set(MAP.spawn[0] + 1.3, 2.2, MAP.spawn[1]); scene.add(lamp);
  const hand = createViewModel(renderer, scene);
  return {
    ghost, done, tell, held: () => inv[sel] ? [inv[sel].id, inv[sel].on ? 1 : 0] : [-1, 0], drawHand: () => { if (!watching) hand.draw(); }, addPills: n => { pills += n; },
    view: () => watching ? monitor : camera,
    isHidden: () => !!hiddenSpot,
    toggleHide(spot, player) {
      if (hiddenSpot) { const old = hiddenSpot; hiddenSpot = null; old.occupants.delete('local'); player.setPosition(old.x, .87, old.z + 1.05); player.update(0.001); tell('You left the wardrobe'); return true; }
      if (!spot) return false;
      if (spot.occupants.size >= spot.capacity) { tell('Wardrobe is full (2/2)'); return false; }
      spot.occupants.add('local'); hiddenSpot = spot; player.setPosition(spot.x, .87, spot.z); player.update(0.001); tell('Hidden. Press E to leave'); return true;
    },
    key(code, p) {
      const n = Number(code.replace('Digit', '')), item = inv[sel];
      if (n >= 1 && n <= 3) sel = n - 1;
      if (code === 'MouseLeft') drop(p);
      if (code === 'KeyM' && item) { item.on = !item.on; click(); }
      if (code === 'KeyF') { const f = inv.find(i => i?.id === 0); if (f) f.on = !f.on; }
      if (code === 'KeyR' && item?.id === 4 && !item.on) tell('Press M to switch the Spirit Box on');
      if (code === 'KeyR' && item?.id === 4 && item.on) openSpiritBox();
      if (code === 'KeyV') {
        const cam = items[7];
        watching = !watching && cam.on && (!!placed(cam) || inv[sel] === cam);
        if (watching) { monitor.position.copy(cam.mesh.position).setY(1.2); monitor.rotation.set(0, cam.mesh.rotation.y, 0); }
        else tell('Hold or drop the camera and press M to switch it on.');
      }
      if (code === 'KeyH' && pills) { pills--; sanity = Math.min(100, sanity + 30); tell('Sanity restored'); }
    },
    update(dt, p, crouching) {
      const room = roomOf(p), item = inv[sel], holding = id => item?.id === id && item.on;
      window.__phantomPlayerPosition = p;
      if (ghost.hunting > 0) {
        huntFlicker -= dt;
        if (huntFlicker <= 0) {
          house.lamps.forEach(l => { l.intensity = Math.random() > .48 ? (Math.random() > .5 ? 7 : 2.5) : 0; });
          huntFlicker = .07 + Math.random() * .16;
        }
      } else if (huntFlicker !== 0) { house.lamps.forEach((l, i) => { l.intensity = lampBase[i]; }); huntFlicker = 0; }
      sanity = Math.max(0, sanity - dt * (p.z < MAP.d / 2) * (house.lamps[room].intensity > 0 ? .06 : .25));
      torch.visible = holding(3) || inv.some(i => i?.id === 0 && i.on);
      torch.color.set(holding(3) ? '#8b4dff' : '#fff1d6');
      for (const print of ghost.prints) print.visible = holding(3);
      const caught = ghost.update(dt, p, sanity, (crouching && !torch.visible) || !!hiddenSpot);
      if (caught && !hiddenSpot) return onDeath();
      if (ghost.manifested) { ghost.manifested = false; sanity = Math.max(0, sanity - 8); }

      temp += ((room === ghost.home && p.z < MAP.d / 2 ? (ghost.has(3) ? -4 : 8) : 18) - temp) * Math.min(1, dt * .5);
      const book = items[5].mesh;
      if (placed(items[5]) && ghost.has(2) && roomOf(book.position) === ghost.home && (writeTime -= dt) < 0 && !book.userData.ink) {
        const ink = new THREE.Mesh(new THREE.TorusKnotGeometry(.07, .007, 80, 6), new THREE.MeshBasicMaterial({ color: '#8a0f12' }));
        ink.rotation.x = Math.PI / 2; ink.position.y = .05; ink.scale.z = .1; book.add(ink); book.userData.ink = true;
      }
      clock = (clock + dt) % 12;
      const laser = items[6];
      dots.visible = laser.on && (!!placed(laser) || holding(6));
      if (holding(6)) dots.position.set(p.x, 0, p.z); else dots.position.copy(laser.mesh.position).setY(0);
      shade.visible = dots.visible && ghost.has(5) && roomOf(dots.position) === ghost.home && clock < 3;
      shade.position.set(dots.position.x + clock - 1.5, .9, dots.position.z);
      orbs.rotation.y += dt * .2;
      if (!items[7].on || !(placed(items[7]) || holding(7))) watching = false;
      if (watching && holding(7)) { camera.getWorldPosition(monitor.position); monitor.quaternion.copy(camera.quaternion); }
      renderer.toneMappingExposure = watching ? 4 : 1;

      const level = ghost.emf > 0 && Math.hypot(p.x - ghost.emfAt.x, p.z - ghost.emfAt.z) < 2.5 ? ghost.level : 1;
      if (item?.on && item.id === 1 && level >= 3) done.add('emf');
      if (item?.on && item.id === 2 && temp < 10) done.add('cold');
      if (placed(items[7]) && items[7].on) done.add('cam');
      hand.update(item, level, item?.id === 1 ? `EMF ${level}` : item?.id === 2 ? `${temp.toFixed(1)}°C` : '');
      hand.nightVision(watching, dt);
      const emf = items[1], at = emf.mesh.position;
      setLeds(emf.mesh, !emf.on ? 0 : ghost.emf > 0 && Math.hypot(at.x - ghost.emfAt.x, at.z - ghost.emfAt.z) < 2.5 ? ghost.level : 1);
      const signal = item?.id === 1 && item.on ? level : placed(emf) && emf.on && ghost.emf > 0 && Math.hypot(at.x - ghost.emfAt.x, at.z - ghost.emfAt.z) < 2.5 ? ghost.level : 0;
      beepIn -= dt;
      if (signal > 1 && beepIn < 0) { beep(signal); beepIn = [0, 0, .9, .6, .35, .15][signal]; }
      const reading = !item ? '' : !item.on ? 'OFF' : item.id === 1 ? '●'.repeat(level) + '○'.repeat(5 - level) + `  EMF ${level}` : item.id === 2 ? `${temp.toFixed(1)} °C` : 'ON';
      slots.forEach((b, i) => { b.textContent = (i === sel && inv[i] ? '✋ ' : '') + (inv[i]?.name || String(i + 1)); b.style.borderColor = i === sel ? '#c99a5b' : '#7f93b5'; });
      if ((sayTime -= dt) < 0) say.textContent = '';
      hud.textContent = `${hiddenSpot ? 'HIDDEN — Press E to leave' : `Sanity ${Math.round(sanity)}%  Pills ${pills}`}\n${item ? item.name + ': ' + reading + '\n' + HINTS[item.id] : 'Empty hand'}${item?.id === 4 ? '\n' + (item.on ? 'PRESS R TO TALK (TYPE)' : 'Press M to turn Spirit Box on') : ''}${ghost.hunting > 0 ? '\nHUNT! Find a hiding wardrobe!' : ''}`;
    }
  };
}
