import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import { fileURLToPath } from 'url';

const root = fileURLToPath(new URL('..', import.meta.url));
const app = express();
const server = http.createServer(app);
const io = new Server(server, { maxHttpBufferSize: 1e4, cors: { origin: false } });

// Guest multiplayer: no account, password, login or registration required.
const cleanName = value => String(value || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16) || 'PhantomGuest';
io.use((socket, next) => {
  socket.data.name = cleanName(socket.handshake.auth?.name);
  next();
});

// Rooms support up to four guests. The room code also seeds the shared ghost.
const rooms = new Map();
function send(code) {
  const room = rooms.get(code);
  if (room) io.to(code).emit('players', [...room.members.entries()].map(([id, member]) => [id, member.name, member.state]));
}
function expire(code) {
  setTimeout(() => {
    const room = rooms.get(code);
    if (room && room.members.size === 0) rooms.delete(code);
  }, 60000);
}
function leave(socket) {
  const code = socket.data.room;
  if (!code) return;
  const room = rooms.get(code);
  socket.leave(code);
  socket.data.room = null;
  if (room) {
    room.members.delete(socket.id);
    send(code);
    if (!room.members.size) expire(code);
  }
}

io.on('connection', socket => {
  socket.on('create', (map, reply) => {
    if (typeof reply !== 'function') return;
    leave(socket);
    let code;
    do { code = Math.random().toString(36).slice(2, 8).toUpperCase(); } while (rooms.has(code));
    const safeMap = String(map || 'old').slice(0, 12);
    rooms.set(code, { map: safeMap, members: new Map() });
    reply({ code, map: safeMap });
  });

  socket.on('join', (rawCode, reply) => {
    if (typeof reply !== 'function') return;
    const code = String(rawCode || '').trim().toUpperCase().slice(0, 8);
    const room = rooms.get(code);
    if (!room) return reply({ error: 'Room not found. Check the code.' });
    if (room.members.size >= 4 && !room.members.has(socket.id)) return reply({ error: 'Room is full (maximum 4 players).' });
    leave(socket);
    room.members.set(socket.id, { name: socket.data.name, state: null });
    socket.data.room = code;
    socket.join(code);
    reply({ code, map: room.map, players: room.members.size });
    send(code);
  });

  socket.on('leave', () => leave(socket));
  socket.on('pos', packet => {
    const code = socket.data.room;
    const room = rooms.get(code);
    const member = room?.members.get(socket.id);
    const p = packet?.state;
    if (!member || !Array.isArray(p) || p.length !== 8 || !p.every(Number.isFinite)) return;
    member.state = p;
    // Broadcast the latest state to everyone else in this investigation.
    socket.to(code).emit('players', [...room.members.entries()].map(([id, m]) => [id, m.name, m.state]));
  });

  socket.on('disconnect', () => leave(socket));
});

app.get('/lobby-bg.png', (req, res) => res.sendFile(root + 'lobby-bg.png'));
app.use('/src', express.static(root + 'src'));
app.use('/ghost-assets', express.static(root + 'ghost-assets'));
app.use('/vendor/three-examples', express.static(root + 'node_modules/three/examples/jsm'));
app.use('/vendor/three', express.static(root + 'node_modules/three/build'));
app.use('/vendor/rapier', express.static(root + 'node_modules/@dimforge/rapier3d-compat'));
app.get('/', (req, res) => res.sendFile(root + 'index.html'));
const port = process.env.PORT || 3000;
server.listen(port, () => console.log(`PHANTOM running at http://localhost:${port}`));
