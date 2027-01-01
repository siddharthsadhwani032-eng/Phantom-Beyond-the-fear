import * as THREE from 'three';
import { createCharacters } from '../characters/characters.js';
import { gadget } from '../environment/furniture.js';

const HANDS = [[.48, 1], [.42, 1], [.5, .95]]; // where each model's hand is
const SPOTS = [-1.25, 1.25, -2.4]; // friends beside you in the lobby

// A friend's character: one copy for the lobby, one in the house with the held item
function createMate(scene, lobby) {
  const mate = { beside: new THREE.Group(), body: new THREE.Group(), model: new THREE.Group(), hold: new THREE.Group(), look: -1, item: -1 };
  mate.body.add(mate.model, mate.hold); mate.body.visible = false;
  lobby.add(mate.beside); scene.add(mate.body);
  const showBeside = createCharacters(mate.beside), showBody = createCharacters(mate.model);
  mate.update = async ([x, y, z, yaw, look, item, on, playing]) => {
    mate.body.visible = !!playing;
    mate.body.position.lerp(new THREE.Vector3(x, y - .87, z), .6);
    mate.body.rotation.y = yaw + Math.PI;
    if (item !== mate.item) {
      mate.item = item; mate.hold.clear();
      if (item >= 0) {
        const tool = new THREE.Group(); gadget(item, tool);
        tool.traverse(o => { if (o.material?.emissive) o.material.emissive.copy(o.material.color).multiplyScalar(.35); });
        tool.scale.setScalar(1.5); tool.rotation.y = Math.PI; mate.hold.add(tool);
      }
    }
    const [hx, hy] = HANDS[look] || HANDS[0];
    mate.hold.position.set(hx, hy, .12);
    if (look !== mate.look) {
      mate.look = look;
      await Promise.all([showBeside(look), showBody(look)]);
      for (const m of mate.model.children) if (!m.userData.own) { m.material = m.material.clone(); m.material.emissive.set('#1c1c1c'); m.userData.own = true; }
    }
  };
  mate.remove = () => { lobby.remove(mate.beside); scene.remove(mate.body); };
  return mate;
}

const $ = id => document.getElementById(id);
const store = (area, key, value) => { try { value === null ? area.removeItem(key) : area.setItem(key, value); } catch {} };
const read = (area, key) => { try { return area.getItem(key); } catch { return null; } };
const screen = html => {
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;inset:0;z-index:10;background:#07090ff5;display:flex;flex-direction:column;gap:12px;align-items:center;justify-content:center';
  el.innerHTML = html; document.body.append(el); return el;
};

export function initOnline(scene, player, { lobby: stage, camera, game, inGame }) {
  const login = screen(`<h1>PHANTOM</h1><input id="user" placeholder="Username" maxlength="16"><input id="pass" type="password" placeholder="Password (6+)" maxlength="64">
    <button data-a="login">Log in</button><button data-a="register">Create account</button><div id="msg"></div>`);
  const lobby = screen(`<h2>Multiplayer (max 4)</h2><button id="create">Create room</button><input id="code" placeholder="Room code" maxlength="6"><button id="join">Join room</button><button id="back">Back</button><div id="note"></div>`);
  lobby.hidden = true;
  let token = read(localStorage, 'phantom.token'), socket;
  let room = read(sessionStorage, 'phantom.room');
  const others = new Map(), plus = [...document.querySelectorAll('.plus')];

  const leaveRoom = () => { store(sessionStorage, 'phantom.room', null); location.reload(); };
  const entered = res => {
    if (res.error) { $('note').textContent = res.error; if (room) leaveRoom(); return; }
    if (res.code === room) return;
    store(sessionStorage, 'phantom.room', res.code);
    store(localStorage, 'phantom.map', res.map);
    location.reload(); // loads the room's map and ghost
  };

  function connect() {
    login.hidden = true;
    const script = document.createElement('script');
    script.src = '/socket.io/socket.io.js';
    script.onload = () => {
      socket = window.io({ auth: { token } });
      socket.on('connect', () => { if (room) socket.emit('join', room, entered); });
      socket.on('players', list => {
        const mates = list.filter(([id]) => id !== socket.id);
        plus.forEach((b, n) => { b.textContent = mates[n]?.[1] || '+'; b.style.fontSize = mates[n] ? '13px' : ''; });
        // With friends in the room the name slots move below the characters
        const party = $('party');
        Object.assign(party.style, mates.length ? { top: 'auto', bottom: '56px', transform: 'none' } : { top: '', bottom: '', transform: '' });
        for (const b of party.querySelectorAll('.slot')) b.style.height = mates.length ? '36px' : '';
        mates.forEach(([id, , state], n) => {
          if (!state) return;
          if (!others.has(id)) others.set(id, createMate(scene, stage));
          const mate = others.get(id);
          mate.beside.position.x = SPOTS[n];
          mate.update(state).catch(report);
        });
        for (const [id, mate] of others) if (!mates.some(m => m[0] === id)) { mate.remove(); others.delete(id); }
      });
      setInterval(() => {
        if (!room) return;
        const p = player.position();
        let look = 0;
        try { look = JSON.parse(read(localStorage, 'phantom.profile'))?.coat || 0; } catch {}
        socket.emit('pos', [p.x, p.y, p.z, camera.rotation.y, look, ...game.held(), inGame() ? 1 : 0]);
      }, 100);
    };
    document.body.append(script);
  }

  login.onclick = async e => {
    const action = e.target.dataset.a;
    if (!action) return;
    try {
      const res = await fetch('/api/' + action, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: $('user').value, password: $('pass').value }) });
      const data = await res.json();
      if (!res.ok) { $('msg').textContent = data.error; return; }
      token = data.token; store(localStorage, 'phantom.token', token); connect();
    } catch { $('msg').textContent = 'Server not reachable. Try again.'; }
  };
  // A saved login under 7 days old opens the game at once; only a rejected one asks again
  if (token && Number(token.split('.')[1]) > Date.now()) {
    connect();
    fetch('/api/me', { headers: { Authorization: token } }).then(res => {
      if (res.status === 401) { store(localStorage, 'phantom.token', null); location.reload(); }
    }).catch(() => {});
  }

  // Mode buttons, room code and Quit
  const side = $('side');
  const add = (text, action) => { const b = document.createElement('button'); b.textContent = text; b.onclick = action; side.prepend(b); return b; };
  const quit = add('Quit game', () => location.reload());
  quit.hidden = true;
  add(room ? `Room ${room} (leave)` : 'Multiplayer', () => room ? leaveRoom() : (lobby.hidden = false));
  add(room ? 'Single player' : 'Single player ✓', () => { if (room) leaveRoom(); });
  side.append(quit);
  $('play').addEventListener('click', () => { quit.hidden = false; });
  for (const b of plus) b.onclick = () => { if (!room) lobby.hidden = false; };
  $('create').onclick = () => socket?.emit('create', $('map').value, entered);
  $('join').onclick = () => socket?.emit('join', $('code').value.trim(), entered);
  $('back').onclick = () => { lobby.hidden = true; };
}
