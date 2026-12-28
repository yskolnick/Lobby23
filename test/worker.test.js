const { test, before, after } = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// Runs the real Worker in wrangler's local runtime and talks to it over WebSockets.
const PORT = 8799;
const ROOM_CAPACITY = 23;
let wrangler;
const clients = [];
// Fresh storage each run, so kicks and bans from the last run don't carry over.
const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lobby23-test-'));

before(async () => {
  wrangler = spawn('node_modules/.bin/wrangler', ['dev', '--port', String(PORT), '--log-level', 'error', '--persist-to', stateDir, '--var', 'TRUST_TEST_IP:1'], { stdio: ['ignore', 'pipe', 'pipe'] });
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

let ipCounter = 0;
// Each client pretends to come from its own IP unless told otherwise (TRUST_TEST_IP is on in dev).
function client(ip = `10.0.0.${++ipCounter}`) {
  const ws = new WebSocket(`ws://localhost:${PORT}/ws?ip=${ip}`);
  const waiters = {};
  const pending = new Map();
  let nextId = 1;
  ws.onclose = (e) => { c.closed = e.code; };
  ws.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    if (msg.type === 'ack') { const cb = pending.get(msg.id); pending.delete(msg.id); cb && cb(msg); return; }
    const w = waiters[msg.type]; if (w && w.length) w.shift()(msg);
  };
  const c = {
    closed: null,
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
  assert.ok((await a.emit('setName', { name: 'LobbyCat' })).ok);
  assert.equal((await b.emit('setName', { name: 'lobbycat' })).ok, false);
});

test(`rooms cap at ${ROOM_CAPACITY}`, async () => {
  const owner = await client();
  const { room } = await owner.emit('createRoom', { name: 'Packed House' });
  for (let i = 1; i < ROOM_CAPACITY; i++) assert.ok((await (await client()).emit('join', { roomId: room.id })).ok);
  const res = await (await client()).emit('join', { roomId: room.id });
  assert.equal(res.ok, false);
});

test('masks bad words in chat', async () => {
  const a = await client();
  await a.emit('join', { roomId: 'food' });
  const got = a.next('message');
  await a.emit('message', { text: 'this bagel is the SHIT, no bullshit' });
  assert.equal((await got).text, 'this bagel is the S***, no b*******');
  assert.equal((await a.emit('setName', { name: 'ShitLord' })).ok, false);
});

test('IMs go to exactly the two people involved', async () => {
  const a = await client();
  const b = await client();
  const c = await client();
  let cGot = false;
  c.next('im').then(() => { cGot = true; });
  const bGot = b.next('im');
  const aEcho = a.next('im');
  assert.ok((await a.emit('im', { to: b.name.toUpperCase(), text: 'psst' })).ok);
  assert.equal((await bGot).text, 'psst');
  assert.equal((await aEcho).to, b.name);
  assert.equal(cGot, false);
  assert.equal((await a.emit('im', { to: 'NobodyHere123', text: 'hi' })).ok, false);
});

test('three reports from different people kicks someone out of the room', async () => {
  const troll = await client();
  const reporters = [await client(), await client(), await client()];
  for (const c of [troll, ...reporters]) await c.emit('join', { roomId: 'sports' });
  const kicked = troll.next('kicked');
  const r1 = await reporters[0].emit('report', { name: troll.name });
  assert.deepEqual([r1.ok, r1.kicked, r1.reports], [true, false, 1]);
  // a second report from the same person doesn't count twice
  assert.equal((await reporters[0].emit('report', { name: troll.name })).reports, 1);
  await reporters[1].emit('report', { name: troll.name });
  assert.equal((await reporters[2].emit('report', { name: troll.name })).kicked, true);
  assert.equal((await kicked).roomId, 'sports');
  const back = await troll.emit('join', { roomId: 'sports' });
  assert.equal(back.ok, false);
  assert.match(back.error, /kicked/);
  assert.ok((await troll.emit('join', { roomId: 'music' })).ok); // other rooms still fine
});

test('room hosts can kick; three kicks bans the address', async () => {
  const troll = await client('10.9.9.9');
  const hosts = [await client(), await client(), await client()];
  for (let i = 0; i < 3; i++) {
    const { room, host } = await hosts[i].emit('createRoom', { name: `Host Room ${i}` });
    assert.equal(host, true);
    assert.ok((await troll.emit('join', { roomId: room.id })).ok);
    assert.equal((await troll.emit('kick', { name: hosts[i].name })).ok, false); // not the host
    const kicked = troll.next('kicked');
    const banned = i === 2 ? troll.next('banned') : null;
    assert.ok((await hosts[i].emit('kick', { name: troll.name })).ok);
    await kicked;
    if (banned) assert.ok((await banned).until > Date.now());
  }
  // a fresh connection from the banned address is refused
  const again = await new Promise((resolve) => {
    const ws = new WebSocket(`ws://localhost:${PORT}/ws?ip=10.9.9.9`);
    ws.onmessage = (e) => resolve(JSON.parse(e.data).type);
  });
  assert.equal(again, 'banned');
});

test('limits connections per address', async () => {
  for (let i = 0; i < 5; i++) await client('10.7.7.7');
  const sixth = await new Promise((resolve) => {
    const ws = new WebSocket(`ws://localhost:${PORT}/ws?ip=10.7.7.7`);
    ws.onmessage = (e) => resolve(JSON.parse(e.data).type);
  });
  assert.equal(sixth, 'error');
});
