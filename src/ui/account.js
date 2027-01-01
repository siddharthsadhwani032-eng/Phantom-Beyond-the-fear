import * as THREE from 'three';

const $ = id => document.getElementById(id);
const store = (area, key, value) => { try { value === null ? area.removeItem(key) : area.setItem(key, value); } catch {} };
const read = (area, key) => { try { return area.getItem(key); } catch { return null; } };
const screen = html => {
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;inset:0;z-index:10;background:#07090ff5;display:flex;flex-direction:column;gap:12px;align-items:center;justify-content:center';
  el.innerHTML = html; document.body.append(el); return el;
};

export function initOnline(scene, player) {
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
        const seen = new Set();
        const mates = list.filter(([id]) => id !== socket.id);
        plus.forEach((b, i) => { b.textContent = mates[i]?.[1] || '+'; b.style.fontSize = mates[i] ? '13px' : ''; });
        for (const [id, , p] of mates) {
          if (!p) continue;
          seen.add(id);
          let body = others.get(id);
          if (!body) {
            body = new THREE.Mesh(new THREE.CapsuleGeometry(.25, 1.1, 6, 12), new THREE.MeshStandardMaterial({ color: '#c99a5b', emissive: '#33200c' }));
            body.position.set(...p); scene.add(body); others.set(id, body);
          }
          body.position.lerp(new THREE.Vector3(...p), .6);
        }
        for (const [id, body] of others) if (!seen.has(id)) { scene.remove(body); others.delete(id); }
      });
      setInterval(() => { const p = player.position(); if (room) socket.emit('pos', [p.x, p.y, p.z]); }, 100);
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
