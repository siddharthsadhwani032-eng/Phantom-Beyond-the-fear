import express from 'express';
import http from 'http';
import crypto from 'crypto';
import fs from 'fs';
import { Server } from 'socket.io';
import { fileURLToPath } from 'url';
const root = fileURLToPath(new URL('..', import.meta.url));
const app = express(), server = http.createServer(app), io = new Server(server, { maxHttpBufferSize: 1e4 });
app.set('trust proxy', 1);

// Accounts
const dir = process.env.DATA_DIR || root + 'data', file = dir + '/users.json';
let db = { secret: crypto.randomBytes(32).toString('hex'), users: {} };
try { db = JSON.parse(fs.readFileSync(file)); } catch {}
const users = new Map(Object.entries(db.users)), secret = process.env.SESSION_SECRET || db.secret;
if (!process.env.SESSION_SECRET) console.warn('Set SESSION_SECRET, or logins reset when the server restarts');
const save = () => { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file, JSON.stringify({ secret: db.secret, users: Object.fromEntries(users) })); };
const hash = (password, salt) => crypto.scryptSync(password, salt, 32);
const sign = text => crypto.createHmac('sha256', secret).update(text).digest('hex');
const WEEK = 7 * 24 * 3600 * 1000;
function session(name) {
  const expires = Date.now() + WEEK, body = `${name}.${expires}`;
  return { user: name, expires, token: `${body}.${sign(body)}` };
}
function verify(token) {
  const [name, expires, mac] = String(token).split('.');
  // The signature alone proves the login, so it survives a wiped accounts file
  return mac === sign(`${name}.${expires}`) && Number(expires) > Date.now() ? { user: name, expires: Number(expires) } : null;
}
const tries = new Map();
setInterval(() => tries.clear(), 10 * 60 * 1000);
app.use(express.json({ limit: '2kb' }));
app.post('/api/:action', (req, res) => {
  const count = (tries.get(req.ip) || 0) + 1; tries.set(req.ip, count);
  if (count > 20) return res.status(429).json({ error: 'Too many tries. Wait 10 minutes.' });
  const { name: username, password } = req.body || {};
  if (!/^\w{3,16}$/.test(username) || typeof password !== 'string' || password.length < 6 || password.length > 72)
    return res.status(400).json({ error: 'Name: 3–16 letters or numbers. Password: 6+ characters.' });
  const name = username.toLowerCase(), account = users.get(name);
  if (req.params.action === 'register') {
    if (account) return res.status(409).json({ error: 'That name is taken.' });
    const salt = crypto.randomBytes(16).toString('hex');
    users.set(name, { salt, hash: hash(password, salt).toString('hex') }); save();
  } else if (!account || !crypto.timingSafeEqual(hash(password, account.salt), Buffer.from(account.hash, 'hex')))
    return res.status(401).json({ error: 'Wrong name or password.' });
  res.json(session(name));
});
app.get('/api/me', (req, res) => { const s = verify(req.headers.authorization); s ? res.json(s) : res.status(401).json({}); });

// Rooms of up to 4 players. The page reloads to join, so empty rooms wait a minute.
const rooms = new Map();
io.use((socket, next) => { const s = verify(socket.handshake.auth.token); if (!s) return next(new Error('login')); socket.data.name = s.user; next(); });
const expire = code => setTimeout(() => { if (rooms.get(code)?.members.size === 0) rooms.delete(code); }, 60000);
const send = code => io.to(code).emit('players', [...rooms.get(code).members.values()]);
io.on('connection', socket => {
  socket.on('create', (map, reply) => {
    if (typeof reply !== 'function') return;
    const code = crypto.randomBytes(3).toString('hex').toUpperCase();
    rooms.set(code, { map: String(map).slice(0, 10), members: new Map() }); expire(code);
    reply({ code, map: rooms.get(code).map });
  });
  socket.on('join', (data, reply) => {
    if (typeof reply !== 'function') return;
    const code = String(data).toUpperCase(), room = rooms.get(code);
    if (!room) return reply({ error: 'Room not found' });
    if (room.members.size >= 4 && !room.members.has(socket.id)) return reply({ error: 'Room is full' });
    room.members.set(socket.id, [socket.id, socket.data.name, null]);
    socket.data.room = code; socket.join(code);
    reply({ code, map: room.map }); send(code);
  });
  socket.on('pos', p => {
    const me = rooms.get(socket.data.room)?.members.get(socket.id);
    if (!me || !Array.isArray(p) || p.length !== 8 || !p.every(Number.isFinite)) return;
    me[2] = p; send(socket.data.room);
  });
  socket.on('disconnect', () => {
    const code = socket.data.room, room = rooms.get(code);
    if (!room) return;
    room.members.delete(socket.id); send(code); expire(code);
  });
});

app.use('/src', express.static(root + 'src'));
app.use('/ghost-assets', express.static(root + 'ghost-assets'));
app.use('/vendor/three-examples', express.static(root + 'node_modules/three/examples/jsm'));
app.use('/vendor/three', express.static(root + 'node_modules/three/build'));
app.use('/vendor/rapier', express.static(root + 'node_modules/@dimforge/rapier3d-compat'));
app.get('/', (req, res) => res.sendFile(root + 'index.html'));
const port = process.env.PORT || 3000;
server.listen(port, () => console.log(`PHANTOM running at http://localhost:${port}`));
