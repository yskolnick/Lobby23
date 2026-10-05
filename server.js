const path = require('path');
const http = require('http');
const express = require('express');
const { Server } = require('socket.io');

const ROOM_CAPACITY = 23; // the classic AOL room limit
const MAX_MESSAGE_LENGTH = 300;
const MAX_ROOM_NAME_LENGTH = 40;
const MAX_TOPIC_LENGTH = 80;
const RATE_LIMIT = { messages: 5, windowMs: 5000 };

const OFFICIAL_ROOMS = [
  ['lobby', 'The Lobby', 'Hang out, say hi, find a room'],
  ['nostalgia', '90s Nostalgia', 'Dial-up tones, Tamagotchis & TRL'],
  ['latenight', 'Late Night Talk', "Can't sleep? Neither can we"],
  ['philosophy', 'Deep Thoughts', 'Big questions, no wrong answers'],
  ['sports', 'Sports Talk', 'Scores, trades & hot takes'],
  ['music', 'Music Lounge', 'What are you listening to?'],
  ['movies', 'Movie Buffs', 'Reviews, recs & spoilers (warn first!)'],
  ['food', 'Foodies', 'Pizza vs. bagels and other debates'],
  ['random', 'Totally Random', 'Anything goes (within reason)'],
];

const ADJECTIVES = ['Cool', 'Sly', 'Lazy', 'Fuzzy', 'Cosmic', 'Mellow', 'Witty', 'Shady', 'Spicy', 'Lucky', 'Groovy', 'Sneaky', 'Jazzy', 'Zesty', 'Mystic', 'Rad', 'Funky', 'Sleepy', 'Turbo', 'Neon'];
const NOUNS = ['Surfer', 'Pickle', 'Llama', 'Dude', 'Bagel', 'Wizard', 'Skater', 'Ninja', 'Penguin', 'Rocket', 'Mango', 'Gecko', 'Pretzel', 'Comet', 'Waffle', 'Badger', 'Pixel', 'Yeti', 'Otter', 'Noodle'];

function createApp() {
  const app = express();
  const server = http.createServer(app);
  const io = new Server(server, { maxHttpBufferSize: 1e4 });

  app.use(express.static(path.join(__dirname, 'public')));

  /** id -> { id, name, topic, official, members: Map<socketId, screenName> } */
  const rooms = new Map();
  /** lowercased screen name -> socketId */
  const takenNames = new Map();

  for (const [id, name, topic] of OFFICIAL_ROOMS) {
    rooms.set(id, { id, name, topic, official: true, members: new Map() });
  }

  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  function generateScreenName() {
    for (let i = 0; i < 50; i++) {
      const name = `${pick(ADJECTIVES)}${pick(NOUNS)}${Math.floor(Math.random() * 1000)}`;
      if (!takenNames.has(name.toLowerCase())) return name;
    }
    return `Guest${Date.now().toString(36)}`;
  }

  function cleanText(value, max) {
    if (typeof value !== 'string') return '';
    // strip control characters and collapse whitespace
    return value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
  }

  function roomSummary(room) {
    return {
      id: room.id,
      name: room.name,
      topic: room.topic,
      official: room.official,
      count: room.members.size,
      capacity: ROOM_CAPACITY,
    };
  }

  function broadcastRoomList() {
    io.emit('rooms', [...rooms.values()].map(roomSummary));
  }

  function sendRoster(room) {
    io.to(room.id).emit('roster', { roomId: room.id, members: [...room.members.values()] });
  }

  function systemMessage(roomId, text) {
    io.to(roomId).emit('system', { roomId, text, ts: Date.now() });
  }

  function leaveCurrentRoom(socket) {
    const roomId = socket.data.roomId;
    if (!roomId) return;
    const room = rooms.get(roomId);
    socket.leave(roomId);
    socket.data.roomId = null;
    if (!room) return;
    room.members.delete(socket.id);
    if (!room.official && room.members.size === 0) {
      rooms.delete(room.id); // user-made rooms vanish when the last person leaves
    } else {
      systemMessage(room.id, `${socket.data.name} has left the room.`);
      sendRoster(room);
    }
  }

  function joinRoom(socket, room) {
    if (socket.data.roomId === room.id) return { ok: true, room: roomSummary(room) };
    if (room.members.size >= ROOM_CAPACITY) return { ok: false, error: 'That room is full. Try another one!' };
    leaveCurrentRoom(socket);
    room.members.set(socket.id, socket.data.name);
    socket.join(room.id);
    socket.data.roomId = room.id;
    systemMessage(room.id, `${socket.data.name} has entered the room.`);
    sendRoster(room);
    return { ok: true, room: roomSummary(room) };
  }

  function slugify(name) {
    const base = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'room';
    let id = `u-${base}`;
    let n = 2;
    while (rooms.has(id)) id = `u-${base}-${n++}`;
    return id;
  }

  io.on('connection', (socket) => {
    socket.data.name = generateScreenName();
    socket.data.roomId = null;
    socket.data.sent = [];
    takenNames.set(socket.data.name.toLowerCase(), socket.id);

    socket.emit('welcome', { name: socket.data.name });
    socket.emit('rooms', [...rooms.values()].map(roomSummary));

    socket.on('join', (roomId, ack = () => {}) => {
      if (typeof ack !== 'function') return;
      const room = rooms.get(roomId);
      if (!room) return ack({ ok: false, error: 'That room no longer exists.' });
      const result = joinRoom(socket, room);
      ack(result);
      broadcastRoomList();
    });

    socket.on('joinRandom', (ack = () => {}) => {
      if (typeof ack !== 'function') return;
      const options = [...rooms.values()].filter(
        (r) => r.id !== socket.data.roomId && r.members.size < ROOM_CAPACITY
      );
      if (options.length === 0) return ack({ ok: false, error: 'No open rooms right now.' });
      ack(joinRoom(socket, pick(options)));
      broadcastRoomList();
    });

    socket.on('leave', (ack = () => {}) => {
      leaveCurrentRoom(socket);
      if (typeof ack === 'function') ack({ ok: true });
      broadcastRoomList();
    });

    socket.on('createRoom', (payload, ack = () => {}) => {
      if (typeof ack !== 'function') return;
      const name = cleanText(payload && payload.name, MAX_ROOM_NAME_LENGTH);
      const topic = cleanText(payload && payload.topic, MAX_TOPIC_LENGTH) || 'No topic set';
      if (name.length < 3) return ack({ ok: false, error: 'Room name needs at least 3 characters.' });
      const duplicate = [...rooms.values()].some((r) => r.name.toLowerCase() === name.toLowerCase());
      if (duplicate) return ack({ ok: false, error: 'A room with that name already exists.' });
      const room = { id: slugify(name), name, topic, official: false, members: new Map() };
      rooms.set(room.id, room);
      ack(joinRoom(socket, room));
      broadcastRoomList();
    });

    socket.on('setName', (rawName, ack = () => {}) => {
      if (typeof ack !== 'function') return;
      const name = cleanText(rawName, 16);
      if (!/^[A-Za-z][A-Za-z0-9_]{2,15}$/.test(name)) {
        return ack({ ok: false, error: 'Screen names: 3-16 letters, numbers or _, starting with a letter.' });
      }
      const owner = takenNames.get(name.toLowerCase());
      if (owner && owner !== socket.id) return ack({ ok: false, error: 'That screen name is taken.' });
      const old = socket.data.name;
      takenNames.delete(old.toLowerCase());
      takenNames.set(name.toLowerCase(), socket.id);
      socket.data.name = name;
      socket.emit('welcome', { name });
      const room = rooms.get(socket.data.roomId);
      if (room) {
        room.members.set(socket.id, name);
        systemMessage(room.id, `${old} is now known as ${name}.`);
        sendRoster(room);
      }
      ack({ ok: true, name });
    });

    socket.on('message', (rawText, ack = () => {}) => {
      if (typeof ack !== 'function') return;
      const room = rooms.get(socket.data.roomId);
      if (!room) return ack({ ok: false, error: 'Join a room first.' });
      const text = typeof rawText === 'string' ? rawText.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').trim().slice(0, MAX_MESSAGE_LENGTH) : '';
      if (!text) return ack({ ok: false, error: 'Empty message.' });
      const now = Date.now();
      socket.data.sent = socket.data.sent.filter((t) => now - t < RATE_LIMIT.windowMs);
      if (socket.data.sent.length >= RATE_LIMIT.messages) {
        return ack({ ok: false, error: 'Whoa, slow down there!' });
      }
      socket.data.sent.push(now);
      io.to(room.id).emit('message', { roomId: room.id, from: socket.data.name, text, ts: now });
      ack({ ok: true });
    });

    socket.on('disconnect', () => {
      leaveCurrentRoom(socket);
      takenNames.delete(socket.data.name.toLowerCase());
      broadcastRoomList();
    });
  });

  return { app, server, io, rooms };
}

if (require.main === module) {
  const port = process.env.PORT || 3000;
  const { server } = createApp();
  server.listen(port, () => console.log(`jschmooze is chatting on http://localhost:${port}`));
}

module.exports = { createApp, ROOM_CAPACITY };
