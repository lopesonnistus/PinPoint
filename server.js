import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import QRCode from 'qrcode';
import { fileURLToPath } from 'url';
const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', true);
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: false }, pingInterval: 25000, pingTimeout: 20000 });
const rooms = new Map();
app.use('/vendor/three', express.static(path.join(__dirname, 'node_modules/three')));
// Rapier's browser bundle has had different file names across releases; serve whichever exists.
const RAPIER_DIR = path.join(__dirname, 'node_modules/@dimforge/rapier3d-compat');
const RAPIER_FILE = ['rapier.es.js', 'rapier.mjs', 'dist/rapier.mjs', 'dist/rapier.es.js'].map(f => path.join(RAPIER_DIR, f)).find(f => fs.existsSync(f));
if (!RAPIER_FILE) console.error('WARNING: Rapier bundle not found. Run npm install.');
app.get('/vendor/rapier/rapier.es.js', (_req, res) => RAPIER_FILE ? res.type('application/javascript').sendFile(RAPIER_FILE) : res.status(404).end());
app.use(express.static(path.join(__dirname, 'public')));
app.get('/healthz', (_req, res) => res.json({ ok: true, service: 'pinpoint', rooms: rooms.size }));
app.get('/api/session', (req, res) => {
  const room = crypto.randomBytes(5).toString('hex').toUpperCase();
  const secret = crypto.randomBytes(18).toString('base64url');
  const host = req.get('host');
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol).split(',')[0].trim();
  const base = `${proto}://${host}`;
  if (rooms.size > 2000) { const oldest = [...rooms.entries()].sort((a, b) => a[1].lastActivity - b[1].lastActivity)[0]; if (oldest) rooms.delete(oldest[0]); }
  rooms.set(room, { secret, display: null, controller: null, createdAt: Date.now(), lastActivity: Date.now() });
  const controllerUrl = `${base}/controller.html?room=${room}&key=${secret}`;
  QRCode.toDataURL(controllerUrl, { width: 260, margin: 1, errorCorrectionLevel: 'M' })
    .then(qr => res.json({ room, controllerUrl, qr, displayUrl: base }))
    .catch(() => res.status(500).json({ error: 'QR generation failed' }));
});
function safeRoom(room) { return /^[A-F0-9]{10}$/.test(String(room || '').toUpperCase()); }
io.on('connection', socket => {
  socket.on('display:join', ({ room, key } = {}, ack = () => {}) => {
    room = String(room || '').toUpperCase(); const record = rooms.get(room);
    if (!safeRoom(room) || !record || record.secret !== key) return ack({ ok: false, error: 'Invalid or expired session.' });
    if (record.display && record.display !== socket.id) io.to(record.display).emit('session:display-replaced');
    record.display = socket.id; record.lastActivity = Date.now(); socket.join(room); socket.data.role = 'display'; socket.data.room = room;
    ack({ ok: true, connected: !!record.controller });
    if (record.controller) io.to(record.display).emit('controller:status', { connected: true });
  });
  socket.on('controller:join', ({ room, key } = {}, ack = () => {}) => {
    room = String(room || '').toUpperCase(); const record = rooms.get(room);
    if (!safeRoom(room) || !record || record.secret !== key) return ack({ ok: false, error: 'This session is unavailable. Scan a fresh QR code.' });
    if (record.controller && record.controller !== socket.id) io.to(record.controller).emit('controller:replaced');
    record.controller = socket.id; record.lastActivity = Date.now(); socket.join(room); socket.data.role = 'controller'; socket.data.room = room;
    ack({ ok: true, connected: !!record.display });
    if (record.display) io.to(record.display).emit('controller:status', { connected: true });
  });
  socket.on('controller:aim', data => { const r = rooms.get(socket.data.room); if (socket.data.role !== 'controller' || !r?.display) return; r.lastActivity = Date.now(); io.to(r.display).emit('controller:aim', { aim: Math.max(-1, Math.min(1, Number(data?.aim) || 0)), timestamp: Date.now() }); });
  socket.on('controller:throw', data => { const r = rooms.get(socket.data.room); if (socket.data.role !== 'controller' || !r?.display) return; r.lastActivity = Date.now(); io.to(r.display).emit('controller:throw', { power: Math.max(0.12, Math.min(1, Number(data?.power) || 0.35)), aim: Math.max(-1, Math.min(1, Number(data?.aim) || 0)), timestamp: Date.now(), id: crypto.randomUUID() }); });
  socket.on('controller:ping', t => { socket.emit('controller:pong', t); const r=rooms.get(socket.data.room); if(socket.data.role==='controller'&&r?.display) io.to(r.display).emit('controller:ping-received',t); });
  socket.on('controller:latency', data => { const r=rooms.get(socket.data.room); if(socket.data.role==='controller'&&r?.display) io.to(r.display).emit('controller:latency',data); });
  socket.on('disconnect', () => { const r = rooms.get(socket.data.room); if (!r) return; if (r.display === socket.id) { r.display = null; if (r.controller) io.to(r.controller).emit('display:status', { connected: false }); } if (r.controller === socket.id) { r.controller = null; if (r.display) io.to(r.display).emit('controller:status', { connected: false }); } r.lastActivity = Date.now(); });
});
setInterval(() => { const now = Date.now(); for (const [id, room] of rooms) if (now - room.lastActivity > 1000 * 60 * 60) rooms.delete(id); }, 10 * 60 * 1000).unref();
const port = process.env.PORT || 3000;
server.listen(port, '0.0.0.0', () => console.log(`PINPOINT listening on ${port}`));
