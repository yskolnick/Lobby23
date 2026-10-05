const { test, before, after } = require('node:test');
const assert = require('node:assert');
const { io: connect } = require('socket.io-client');
const { createApp, ROOM_CAPACITY } = require('../server');

let server, url;
const clients = [];

before(async () => {
  ({ server } = createApp());
  await new Promise((r) => server.listen(0, r));
  url = `http://localhost:${server.address().port}`;
});
after(() => { clients.forEach((c) => c.close()); server.close(); });

function client() {
  const c = connect(url, { forceNew: true, transports: ['websocket'] });
  clients.push(c);
  return new Promise((resolve) => c.once('welcome', ({ name }) => { c.name = name; resolve(c); }));
}
const emit = (c, ...args) => new Promise((r) => c.emit(...args, r));
const next = (c, ev) => new Promise((r) => c.once(ev, r));

test('assigns anonymous screen names', async () => {
  const a = await client();
  assert.match(a.name, /^[A-Za-z]+\d+$/);
});

test('join, chat, and leave a room', async () => {
  const a = await client();
  const b = await client();
  assert.ok((await emit(a, 'join', 'music')).ok);
  const entered = next(a, 'system');
  assert.ok((await emit(b, 'join', 'music')).ok);
  assert.equal((await entered).text, `${b.name} has entered the room.`);

  const got = next(a, 'message');
  assert.ok((await emit(b, 'message', '<b>hi</b>')).ok);
  const msg = await got;
  assert.equal(msg.from, b.name);
  assert.equal(msg.text, '<b>hi</b>'); // client renders as text, never HTML

  const left = next(a, 'system');
  await emit(b, 'leave');
  assert.equal((await left).text, `${b.name} has left the room.`);
});

test('user-created rooms disappear when empty', async () => {
  const a = await client();
  const res = await emit(a, 'createRoom', { name: 'Bagel Talk', topic: 'everything bagels' });
  assert.ok(res.ok);
  assert.equal(res.room.official, false);
  const rooms = next(a, 'rooms');
  await emit(a, 'leave');
  assert.ok(!(await rooms).some((r) => r.id === res.room.id));
});

test('rate limits spam', async () => {
  const a = await client();
  await emit(a, 'join', 'random');
  const results = [];
  for (let i = 0; i < 7; i++) results.push(await emit(a, 'message', `msg ${i}`));
  assert.ok(results.some((r) => !r.ok));
});

test('screen names are unique and validated', async () => {
  const a = await client();
  const b = await client();
  assert.equal((await emit(a, 'setName', 'x')).ok, false);
  assert.ok((await emit(a, 'setName', 'Schmoozer')).ok);
  assert.equal((await emit(b, 'setName', 'schmoozer')).ok, false);
});

test(`rooms cap at ${ROOM_CAPACITY}`, async () => {
  const owner = await client();
  const { room } = await emit(owner, 'createRoom', { name: 'Packed House' });
  for (let i = 1; i < ROOM_CAPACITY; i++) assert.ok((await emit(await client(), 'join', room.id)).ok);
  const res = await emit(await client(), 'join', room.id);
  assert.equal(res.ok, false);
});
