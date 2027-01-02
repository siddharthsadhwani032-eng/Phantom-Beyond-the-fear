import * as THREE from 'three';
import { NAMES } from '../characters/characters.js';
import { MAP } from '../environment/maps.js';

const LEVELS = { Amateur: { hunt: -10, speed: .85, pay: 1 }, Standard: { hunt: 0, speed: 1, pay: 1.5 }, Nightmare: { hunt: 15, speed: 1.15, pay: 3 } };
const SHOP = { crucifix: ['Crucifix (stops 1 hunt)', 150], pills: ['Sanity pill', 50], torch: ['Strong torch', 200] };
const TASKS = { photo: 'Photograph the ghost', emf: 'Read EMF 3 or higher', cold: 'Read below 10 °C', cam: 'Set up the video camera' };

export function createContract({ scene, house, camera, renderer, game, journal, torch, paint }) {
  let data = { money: 100, xp: 0, crucifix: 0, pills: 0, torch: 0, coat: 0 };
  try { Object.assign(data, JSON.parse(localStorage.getItem('phantom.profile'))); } catch {}
  const save = () => { try { localStorage.setItem('phantom.profile', JSON.stringify(data)); } catch {} };
  const tasks = Object.keys(TASKS).sort(() => Math.random() - .5).slice(0, 3);
  let started = false, over = false, crosses = 0, mic;

  const panel = document.createElement('div');
  panel.className = 'row';
  panel.innerHTML = `<b></b><select id="difficulty">${Object.keys(LEVELS).map(n => `<option>${n}</option>`).join('')}</select>
    <select id="coat">${NAMES.map((n, i) => `<option value="${i}">${n}</option>`).join('')}</select>
    ${Object.entries(SHOP).map(([k, [n, cost]]) => `<button data-buy="${k}">${n} $${cost}</button>`).join('')}`;
  document.getElementById('bottom').prepend(panel);
  const coat = panel.querySelector('#coat');
  function refresh() {
    panel.querySelector('b').textContent = `$${data.money}  Level ${1 + Math.floor(data.xp / 500)}  Pills ${data.pills}  Crucifix ${data.crucifix}${data.torch ? '  Torch ✓' : ''}`;
  }
  if (!NAMES[data.coat]) data.coat = 0;
  coat.value = data.coat; paint(data.coat);
  coat.onchange = () => { data.coat = Number(coat.value); paint(data.coat); save(); };
  panel.onclick = e => {
    const key = e.target.dataset.buy;
    if (!key || data.money < SHOP[key][1] || (key === 'torch' && data.torch)) return;
    data.money -= SHOP[key][1]; data[key]++; save(); refresh();
  };
  refresh();

  const goals = document.createElement('div');
  goals.className = 'hud';
  goals.style.cssText = 'position:fixed;left:10px;bottom:80px;white-space:pre-line;font-size:13px;pointer-events:none';
  document.body.append(goals);

  const exit = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.2, .06), new THREE.MeshStandardMaterial({ color: '#5a1f1f', emissive: '#200808' }));
  exit.position.set(MAP.spawn[0] - .3, 1.3, MAP.spawn[1] + 2.41); exit.scale.setScalar(.4); scene.add(exit); house.solids.push(exit);
  exit.userData.item = { label: 'Leave site and finish contract', use: () => {
    if (game.ghost.hunting > 0) return game.tell('The exit is locked!');
    if (!journal.picked) return game.tell('Choose the ghost in your journal first.');
    finish(false);
  } };

  function finish(died) {
    if (over) return;
    over = true;
    const level = LEVELS[panel.querySelector('#difficulty').value];
    const correct = !died && journal.picked === game.ghost.type.name;
    const done = tasks.filter(t => game.done.has(t)).length;
    const pay = died ? 0 : Math.round(((correct ? 200 : 0) + done * 50) * level.pay);
    data.money += pay; data.xp += pay + 25; save();
    journal.end(died ? 'INVESTIGATION FAILED' : correct ? 'GHOST IDENTIFIED' : 'WRONG IDENTIFICATION', `Objectives ${done}/3 completed. Your investigation report is ready.`, { correct, earned: pay, cash: pay, balance: data.money, xp: data.xp, done });
  }

  return {
    finish,
    start() {
      if (started) return;
      started = true; panel.hidden = true;
      const level = LEVELS[panel.querySelector('#difficulty').value];
      game.ghost.type.huntAt += level.hunt; game.ghost.type.speed *= level.speed;
      crosses = data.crucifix; game.addPills(data.pills); data.pills = 0;
      if (data.torch) torch.intensity = 55;
      save();
    },
    update() {
      if (game.ghost.hunting > 0 && crosses) {
        game.ghost.hunting = 0; crosses--; data.crucifix--; save(); game.tell('The crucifix stopped a hunt.');
      }
      goals.textContent = tasks.map(t => `${game.done.has(t) ? '✓' : '○'} ${TASKS[t]}`).join('\n');
    },
    photo() {
      renderer.render(scene, camera);
      journal.addPhoto(renderer.domElement.toDataURL('image/jpeg', .5));
      const figure = game.ghost.figure, target = figure.position.clone().setY(1.2);
      const from = camera.getWorldPosition(new THREE.Vector3()), dist = from.distanceTo(target);
      const screen = target.clone().project(camera);
      const blocked = new THREE.Raycaster(from, target.clone().sub(from).normalize(), 0, dist).intersectObjects(house.solids, false).length;
      const caught = figure.visible && !blocked && dist < 7 && Math.abs(screen.x) < 1 && Math.abs(screen.y) < 1 && screen.z < 1;
      if (caught) game.done.add('photo');
      game.tell(caught ? 'Ghost photographed!' : 'Photo saved');
    },
    talk() {
      const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!Speech) return game.tell('Voice is not supported in this browser. Use Ask.');
      mic?.abort();
      mic = new Speech(); mic.lang = 'en-IN';
      mic.onresult = e => { game.tell('You: ' + e.results[0][0].transcript); setTimeout(() => game.key('KeyR'), 1200); };
      mic.onerror = () => game.tell('Microphone unavailable');
      mic.start(); game.tell('Listening… (Spirit Box on)');
    }
  };
}
