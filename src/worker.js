import { DurableObject } from 'cloudflare:workers';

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

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

function cleanText(value, max) {
  if (typeof value !== 'string') return '';
  // strip control characters and collapse whitespace
  return value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/ws') {
      if (request.headers.get('Upgrade') !== 'websocket') {
        return new Response('Expected a WebSocket', { status: 426 });
      }
      // One Durable Object holds every room, so the room list is global.
      const id = env.CHAT.idFromName('main');
      return env.CHAT.get(id).fetch(request);
    }
    return env.ASSETS.fetch(request);
  },
};

/**
 * Holds all rooms and connections in memory. Nothing is persisted on purpose:
 * when the last person leaves, the conversation is gone.
 */
export class ChatHub extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    /** id -> { id, name, topic, official, members: Map<WebSocket, screenName> } */
    this.rooms = new Map();
    /** lowercased screen name -> WebSocket */
    this.takenNames = new Map();
    /** WebSocket -> { name, roomId, sent: number[] } */
    this.clients = new Map();
    for (const [id, name, topic] of OFFICIAL_ROOMS) {
      this.rooms.set(id, { id, name, topic, official: true, members: new Map() });
    }
  }

  async fetch(request) {
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    server.accept();
    this.onConnect(server);
    server.addEventListener('message', (event) => this.onMessage(server, event.data));
    server.addEventListener('close', () => this.onClose(server));
    server.addEventListener('error', () => this.onClose(server));
    return new Response(null, { status: 101, webSocket: client });
  }

  // --- helpers ---

  send(ws, payload) {
    try { ws.send(JSON.stringify(payload)); } catch {}
  }

  broadcast(roomId, payload) {
    const room = this.rooms.get(roomId);
    if (!room) return;
    for (const ws of room.members.keys()) this.send(ws, payload);
  }

  generateScreenName() {
    for (let i = 0; i < 50; i++) {
      const name = `${pick(ADJECTIVES)}${pick(NOUNS)}${Math.floor(Math.random() * 1000)}`;
      if (!this.takenNames.has(name.toLowerCase())) return name;
    }
    return `Guest${Date.now().toString(36)}`;
  }

  roomSummary(room) {
    return {
      id: room.id,
      name: room.name,
      topic: room.topic,
      official: room.official,
      count: room.members.size,
      capacity: ROOM_CAPACITY,
    };
  }

  roomList() {
    return { type: 'rooms', rooms: [...this.rooms.values()].map((r) => this.roomSummary(r)) };
  }

  broadcastRoomList() {
    const payload = this.roomList();
    for (const ws of this.clients.keys()) this.send(ws, payload);
  }

  sendRoster(room) {
    this.broadcast(room.id, { type: 'roster', roomId: room.id, members: [...room.members.values()] });
  }

  systemMessage(roomId, text) {
    this.broadcast(roomId, { type: 'system', roomId, text, ts: Date.now() });
  }

  leaveCurrentRoom(ws) {
    const me = this.clients.get(ws);
    if (!me || !me.roomId) return;
    const room = this.rooms.get(me.roomId);
    me.roomId = null;
    if (!room) return;
    room.members.delete(ws);
    if (!room.official && room.members.size === 0) {
      this.rooms.delete(room.id); // user-made rooms vanish when the last person leaves
    } else {
      this.systemMessage(room.id, `${me.name} has left the room.`);
      this.sendRoster(room);
    }
  }

  joinRoom(ws, room) {
    const me = this.clients.get(ws);
    if (me.roomId === room.id) return { ok: true, room: this.roomSummary(room) };
    if (room.members.size >= ROOM_CAPACITY) return { ok: false, error: 'That room is full. Try another one!' };
    this.leaveCurrentRoom(ws);
    room.members.set(ws, me.name);
    me.roomId = room.id;
    this.systemMessage(room.id, `${me.name} has entered the room.`);
    this.sendRoster(room);
    return { ok: true, room: this.roomSummary(room) };
  }

  slugify(name) {
    const base = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'room';
    let id = `u-${base}`;
    let n = 2;
    while (this.rooms.has(id)) id = `u-${base}-${n++}`;
    return id;
  }

  // --- connection lifecycle ---

  onConnect(ws) {
    const name = this.generateScreenName();
    this.clients.set(ws, { name, roomId: null, sent: [] });
    this.takenNames.set(name.toLowerCase(), ws);
    this.send(ws, { type: 'welcome', name });
    this.send(ws, this.roomList());
  }

  onClose(ws) {
    const me = this.clients.get(ws);
    if (!me) return;
    this.leaveCurrentRoom(ws);
    this.takenNames.delete(me.name.toLowerCase());
    this.clients.delete(ws);
    this.broadcastRoomList();
  }

  onMessage(ws, raw) {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    if (!msg || typeof msg !== 'object') return;
    const me = this.clients.get(ws);
    if (!me) return;
    const ack = (result) => this.send(ws, { type: 'ack', id: msg.id, ...result });
    const handler = this.handlers[msg.type];
    if (handler) handler.call(this, ws, me, msg, ack);
  }

  handlers = {
    join(ws, me, msg, ack) {
      const room = this.rooms.get(msg.roomId);
      if (!room) return ack({ ok: false, error: 'That room no longer exists.' });
      ack(this.joinRoom(ws, room));
      this.broadcastRoomList();
    },

    joinRandom(ws, me, msg, ack) {
      const options = [...this.rooms.values()].filter(
        (r) => r.id !== me.roomId && r.members.size < ROOM_CAPACITY
      );
      if (options.length === 0) return ack({ ok: false, error: 'No open rooms right now.' });
      ack(this.joinRoom(ws, pick(options)));
      this.broadcastRoomList();
    },

    leave(ws, me, msg, ack) {
      this.leaveCurrentRoom(ws);
      ack({ ok: true });
      this.broadcastRoomList();
    },

    createRoom(ws, me, msg, ack) {
      const name = cleanText(msg.name, MAX_ROOM_NAME_LENGTH);
      const topic = cleanText(msg.topic, MAX_TOPIC_LENGTH) || 'No topic set';
      if (name.length < 3) return ack({ ok: false, error: 'Room name needs at least 3 characters.' });
      const duplicate = [...this.rooms.values()].some((r) => r.name.toLowerCase() === name.toLowerCase());
      if (duplicate) return ack({ ok: false, error: 'A room with that name already exists.' });
      const room = { id: this.slugify(name), name, topic, official: false, members: new Map() };
      this.rooms.set(room.id, room);
      ack(this.joinRoom(ws, room));
      this.broadcastRoomList();
    },

    setName(ws, me, msg, ack) {
      const name = cleanText(msg.name, 16);
      if (!/^[A-Za-z][A-Za-z0-9_]{2,15}$/.test(name)) {
        return ack({ ok: false, error: 'Screen names: 3-16 letters, numbers or _, starting with a letter.' });
      }
      const owner = this.takenNames.get(name.toLowerCase());
      if (owner && owner !== ws) return ack({ ok: false, error: 'That screen name is taken.' });
      const old = me.name;
      this.takenNames.delete(old.toLowerCase());
      this.takenNames.set(name.toLowerCase(), ws);
      me.name = name;
      this.send(ws, { type: 'welcome', name });
      const room = this.rooms.get(me.roomId);
      if (room) {
        room.members.set(ws, name);
        this.systemMessage(room.id, `${old} is now known as ${name}.`);
        this.sendRoster(room);
      }
      ack({ ok: true, name });
    },

    message(ws, me, msg, ack) {
      const room = this.rooms.get(me.roomId);
      if (!room) return ack({ ok: false, error: 'Join a room first.' });
      const text = typeof msg.text === 'string'
        ? msg.text.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').trim().slice(0, MAX_MESSAGE_LENGTH)
        : '';
      if (!text) return ack({ ok: false, error: 'Empty message.' });
      const now = Date.now();
      me.sent = me.sent.filter((t) => now - t < RATE_LIMIT.windowMs);
      if (me.sent.length >= RATE_LIMIT.messages) return ack({ ok: false, error: 'Whoa, slow down there!' });
      me.sent.push(now);
      this.broadcast(room.id, { type: 'message', roomId: room.id, from: me.name, text, ts: now });
      ack({ ok: true });
    },
  };
}
