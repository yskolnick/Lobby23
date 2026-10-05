const { test, before, after } = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');

// Runs the real Worker in wrangler's local runtime and talks to it over WebSockets.
const PORT = 8799;
const ROOM_CAPACITY = 23;
let wrangler;
const clients = [];

before(async () => {
  wrangler = spawn('node_modules/.bin/wrangler', ['dev', '--port', String(PORT), '--log-level', 'error'], { stdio: ['ignore', 'pipe', 'pipe'] });
  for (let i = 0; i < 120; i++) {
    try {
      const res = await fetch(`http://localhost:${PORT}/`);
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('wrangler dev did not start');
});
after(() => { clients.forEach((c) => c.close()); wrangler.kill('SIGTERM'); });

function client() {
  const ws = new WebSocket(`ws://localhost:${PORT}/ws`);
  const waiters = {};
  const pending = new Map();
  let nextId = 1;
  ws.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    if (msg.type === 'ack') { const cb = pending.get(msg.id); pending.delete(msg.id); cb && cb(msg); return; }
    const w = waiters[msg.type]; if (w && w.length) w.shift()(msg);
  };
  const c = {
    close: () => ws.close(),
    emit: (type, data = {}) => new Promise((resolve) => { const id = nextId++; pending.set(id, resolve); ws.send(JSON.stringify({ id, type, ...data })); }),
    next: (type) => new Promise((resolve) => (waiters[type] = waiters[type] || []).push(resolve)),
  };
  clients.push(c);
  return new Promise(async (resolve) => {
    const welcome = c.next('welcome');
    c.name = (await welcome).name;
    resolve(c);
  });
}

test('assigns anonymous screen names', async () => {
  const a = await client();
  assert.match(a.name, /^[A-Za-z]+\d+$/);
});

test('join, chat, and leave a room', async () => {
  const a = await client();
  const b = await client();
  assert.ok((await a.emit('join', { roomId: 'music' })).ok);
  const entered = a.next('system');
  assert.ok((await b.emit('join', { roomId: 'music' })).ok);
  assert.equal((await entered).text, `${b.name} has entered the room.`);

  const got = a.next('message');
  assert.ok((await b.emit('message', { text: '<b>hi</b>' })).ok);
  const msg = await got;
  assert.equal(msg.from, b.name);
  assert.equal(msg.text, '<b>hi</b>'); // client renders as text, never HTML

  const left = a.next('system');
  await b.emit('leave');
  assert.equal((await left).text, `${b.name} has left the room.`);
});

test('user-created rooms disappear when empty', async () => {
  const a = await client();
  const res = await a.emit('createRoom', { name: 'Bagel Talk', topic: 'everything bagels' });
  assert.ok(res.ok);
  assert.equal(res.room.official, false);
  await a.emit('leave');
  const rooms = await a.next('rooms'); // the broadcast that follows the leave
  assert.ok(!rooms.rooms.some((r) => r.id === res.room.id));
});

test('rate limits spam', async () => {
  const a = await client();
  await a.emit('join', { roomId: 'random' });
  const results = [];
  for (let i = 0; i < 7; i++) results.push(await a.emit('message', { text: `msg ${i}` }));
  assert.ok(results.some((r) => !r.ok));
});

test('screen names are unique and validated', async () => {
  const a = await client();
  const b = await client();
  assert.equal((await a.emit('setName', { name: 'x' })).ok, false);
  assert.ok((await a.emit('setName', { name: 'Schmoozer' })).ok);
  assert.equal((await b.emit('setName', { name: 'schmoozer' })).ok, false);
});

test(`rooms cap at ${ROOM_CAPACITY}`, async () => {
  const owner = await client();
  const { room } = await owner.emit('createRoom', { name: 'Packed House' });
  for (let i = 1; i < ROOM_CAPACITY; i++) assert.ok((await (await client()).emit('join', { roomId: room.id })).ok);
  const res = await (await client()).emit('join', { roomId: room.id });
  assert.equal(res.ok, false);
});
