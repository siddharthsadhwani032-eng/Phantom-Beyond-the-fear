import * as THREE from 'three';
import { createCharacters } from '../characters/characters.js';
import { gadget } from '../environment/furniture.js';

const HANDS = [[.48, 1], [.42, 1], [.5, .95]];
const SPOTS = [-1.25, 1.25, -2.4];

function createMate(scene, lobby) {
  const mate = { beside: new THREE.Group(), body: new THREE.Group(), model: new THREE.Group(), hold: new THREE.Group(), look: -1, item: -1 };
  mate.body.add(mate.model, mate.hold);
  mate.body.visible = false;
  lobby.add(mate.beside);
  scene.add(mate.body);
  const showBeside = createCharacters(mate.beside);
  const showBody = createCharacters(mate.model);
  mate.update = async ([x, y, z, yaw, look, item, on, playing]) => {
    mate.body.visible = !!playing;
    mate.body.position.lerp(new THREE.Vector3(x, y - .87, z), .6);
    mate.body.rotation.y = yaw + Math.PI;
    if (item !== mate.item) {
      mate.item = item;
      mate.hold.clear();
      if (item >= 0) {
        const tool = new THREE.Group();
        gadget(item, tool);
        tool.traverse(o => { if (o.material?.emissive) o.material.emissive.copy(o.material.color).multiplyScalar(.35); });
        tool.scale.setScalar(1.5);
        tool.rotation.y = Math.PI;
        mate.hold.add(tool);
      }
    }
    const [hx, hy] = HANDS[look] || HANDS[0];
    mate.hold.position.set(hx, hy, .12);
    if (look !== mate.look) {
      mate.look = look;
      await Promise.all([showBeside(look), showBody(look)]);
      for (const m of mate.model.children) if (!m.userData.own) {
        m.material = m.material.clone();
        m.material.emissive.set('#1c1c1c');
        m.userData.own = true;
      }
    }
  };
  mate.remove = () => { lobby.remove(mate.beside); scene.remove(mate.body); };
  return mate;
}

const $ = id => document.getElementById(id);
const store = (area, key, value) => { try { value === null ? area.removeItem(key) : area.setItem(key, value); } catch {} };
const read = (area, key) => { try { return area.getItem(key); } catch { return null; } };
const makeScreen = html => {
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;inset:0;z-index:20;background:#07090ff2;display:flex;flex-direction:column;gap:12px;align-items:center;justify-content:center;color:#eee;font: bold 16px Arial,sans-serif;padding:20px;box-sizing:border-box';
  el.innerHTML = html;
  document.body.append(el);
  return el;
};

export function initOnline(scene, player, { lobby: stage, camera, game, inGame }) {
  let guest = read(localStorage, 'phantom.guest');
  if (!guest) {
    guest = `Phantom-${Math.floor(1000 + Math.random() * 9000)}`;
    store(localStorage, 'phantom.guest', guest);
  }
  let socket;
  let room = read(sessionStorage, 'phantom.room');
  const others = new Map();
  const plus = [...document.querySelectorAll('.plus')];
  const panel = makeScreen(`<h1 style="margin:0;color:#f2e8e8;letter-spacing:4px">MULTIPLAYER</h1>
    <p id="guestline" style="margin:0;color:#aaa;font-size:13px"></p>
    <button id="create" class="mpbtn">CREATE ROOM</button>
    <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center"><input id="code" placeholder="6-LETTER ROOM CODE" maxlength="8" autocomplete="off" style="width:190px;text-align:center;text-transform:uppercase"><button id="join" class="mpbtn">JOIN ROOM</button></div>
    <p id="note" style="min-height:20px;color:#ff929f;text-align:center"></p>
    <button id="back" class="mpbtn secondary">BACK TO LOBBY</button>
    <style>.mpbtn{padding:11px 22px;min-width:170px;border:1px solid #ed2544;border-radius:7px;background:#240b13;color:#fff;font-weight:bold;cursor:pointer}.mpbtn.secondary{border-color:#777;background:#151820;min-width:120px}#code{padding:11px;border:1px solid #888;border-radius:7px;background:#11131a;color:white}</style>`);
  panel.hidden = true;
  $('guestline').textContent = `Playing as ${guest} · No account or password required`;

  const note = message => { $('note').textContent = message || ''; };
  const leaveRoom = () => {
    try { socket?.emit('leave'); } catch {}
    room = null;
    store(sessionStorage, 'phantom.room', null);
    store(localStorage, 'phantom.map', null);
    location.reload();
  };
  const entered = res => {
    if (!res) return note('No response from room server.');
    if (res.error) return note(res.error);
    room = res.code;
    store(sessionStorage, 'phantom.room', room);
    store(localStorage, 'phantom.map', res.map || 'old');
    location.reload();
  };

  function connect() {
    const script = document.createElement('script');
    script.src = '/socket.io/socket.io.js';
    script.onload = () => {
      socket = window.io({ auth: { name: guest }, reconnection: true, reconnectionAttempts: 12 });
      socket.on('connect', () => {
        if (room) socket.emit('join', room, res => {
          if (res?.error) { room = null; store(sessionStorage, 'phantom.room', null); note(res.error); }
          else store(localStorage, 'phantom.map', res.map || 'old');
        });
      });
      socket.on('connect_error', () => note('Multiplayer server unavailable. Refresh and try again.'));
      socket.on('players', list => {
        const mates = list.filter(([id]) => id !== socket.id);
        plus.forEach((b, n) => {
          b.textContent = mates[n]?.[1] || '+';
          b.style.fontSize = mates[n] ? '11px' : '';
        });
        const party = $('party');
        if (party) Object.assign(party.style, mates.length ? { top: 'auto', bottom: '56px', transform: 'none' } : { top: '', bottom: '', transform: '' });
        if (party) for (const b of party.querySelectorAll('.slot')) b.style.height = mates.length ? '36px' : '';
        mates.forEach(([id, , state], n) => {
          if (!others.has(id)) others.set(id, createMate(scene, stage));
          const mate = others.get(id);
          mate.beside.position.x = SPOTS[n] ?? 0;
          if (state) mate.update(state).catch(err => console.error('Remote player update:', err));
        });
        for (const [id, mate] of others) if (!mates.some(m => m[0] === id)) { mate.remove(); others.delete(id); }
      });
      setInterval(() => {
        if (!room || !socket?.connected) return;
        const p = player.position();
        let look = 0;
        try { look = JSON.parse(read(localStorage, 'phantom.profile'))?.coat || 0; } catch {}
        socket.emit('pos', { state: [p.x, p.y, p.z, camera.rotation.y, look, ...game.held(), inGame() ? 1 : 0] });
      }, 100);
    };
    script.onerror = () => note('Could not load multiplayer client.');
    document.body.append(script);
  }

  // Connect immediately as a guest; the game is playable without opening this panel.
  connect();
  const side = $('side');
  const add = (label, action) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.onclick = action;
    side.prepend(b);
    return b;
  };
  const quit = add('Quit game', () => location.reload());
  quit.hidden = true;
  const multi = add(room ? `Room ${room} · Leave` : 'Multiplayer', () => {
    if (room) leaveRoom();
    else { panel.hidden = false; note('Create a room or enter a friend’s room code.'); }
  });
  add('Single player', () => { if (room) leaveRoom(); else panel.hidden = true; });
  side.append(quit);
  $('play').addEventListener('click', () => { quit.hidden = false; });
  for (const b of plus) b.onclick = () => { if (!room) panel.hidden = false; };
  $('create').onclick = () => {
    if (!socket?.connected) return note('Connecting to multiplayer server…');
    socket.emit('create', $('map').value, entered);
  };
  $('join').onclick = () => {
    if (!socket?.connected) return note('Connecting to multiplayer server…');
    const code = $('code').value.trim().toUpperCase();
    if (code.length < 4) return note('Enter your friend’s room code.');
    socket.emit('join', code, entered);
  };
  $('back').onclick = () => { panel.hidden = true; note(''); };
  if (room) multi.textContent = `Room ${room} · Leave`;
}
