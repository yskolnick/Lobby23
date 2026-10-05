import { DurableObject } from 'cloudflare:workers';
import { maskBadWords, containsBadWord } from './badwords.js';

// --- tunables -------------------------------------------------------------
const ROOM_CAPACITY = 23;            // the classic AOL room limit
const MAX_MESSAGE_LENGTH = 300;
const MAX_ROOM_NAME_LENGTH = 40;
const MAX_TOPIC_LENGTH = 80;
const RATE_LIMIT = { messages: 5, windowMs: 5000 };
const MAX_CONNECTIONS_PER_IP = 5;    // a few tabs is fine; a sockpuppet army is not

// Moderation: see docs/MODERATION.md for how these fit together.
const REPORTS_TO_KICK = 3;           // distinct people reporting someone in the same room...
const REPORT_WINDOW_MS = 10 * 60e3;  // ...within this window gets them kicked
const KICK_COOLDOWN_MS = 15 * 60e3;  // kicked = locked out of that room for this long
const STRIKES_TO_BAN = 3;            // kicks (any room) within STRIKE_WINDOW_MS...
const STRIKE_WINDOW_MS = 24 * 3600e3;
const BAN_MS = 24 * 3600e3;          // ...and you're off the whole site for this long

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

function cleanMessage(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').trim().slice(0, MAX_MESSAGE_LENGTH);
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
 * Holds every room and connection. Uses the WebSocket Hibernation API so the
 * object sleeps (and costs nothing) between messages: per-connection state
 * lives in each socket's attachment, and the few things that must outlive a
 * nap (user-made rooms, kicks, bans) live in Durable Object storage.
 * Messages themselves are never stored — when you leave, they're gone.
 */
export class ChatHub extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.env = env;
    /** id -> { id, name, topic, official, hostIp?, members: Map<WebSocket, screenName> } */
    this.rooms = new Map();
    /** lowercased screen name -> WebSocket */
    this.takenNames = new Map();
    /** WebSocket -> { name, roomId, ip, sent: number[] } (mirrored into the attachment) */
    this.clients = new Map();
    /** { kicks: {roomId: {ip: until}}, strikes: {ip: [ts]}, bans: {ip: until}, reports: {roomId: {name: {ip: ts}}} } */
    this.mod = { kicks: {}, strikes: {}, bans: {}, reports: {} };

    ctx.blockConcurrencyWhile(async () => {
      for (const [id, name, topic] of OFFICIAL_ROOMS) {
        this.rooms.set(id, { id, name, topic, official: true, members: new Map() });
      }
      const userRooms = (await ctx.storage.get('userRooms')) || {};
      for (const r of Object.values(userRooms)) {
        this.rooms.set(r.id, { ...r, official: false, members: new Map() });
      }
      this.mod = (await ctx.storage.get('mod')) || this.mod;
      this.pruneMod();
      // Re-attach sockets that survived hibernation.
      for (const ws of ctx.getWebSockets()) {
        const me = ws.deserializeAttachment();
        if (!me) continue;
        this.clients.set(ws, me);
        this.takenNames.set(me.name.toLowerCase(), ws);
        const room = me.roomId && this.rooms.get(me.roomId);
        if (room) room.members.set(ws, me.name);
        else me.roomId = null;
      }
      // Drop user rooms nobody is in anymore.
      for (const room of this.rooms.values()) {
        if (!room.official && room.members.size === 0) this.rooms.delete(room.id);
      }
      await this.saveRooms();
    });
  }

  // --- persistence helpers ---------------------------------------------------

  saveRooms() {
    const userRooms = {};
    for (const r of this.rooms.values()) {
      if (!r.official) userRooms[r.id] = { id: r.id, name: r.name, topic: r.topic, hostIp: r.hostIp };
    }
    return this.ctx.storage.put('userRooms', userRooms);
  }

  saveMod() {
    this.pruneMod();
    return this.ctx.storage.put('mod', this.mod);
  }

  pruneMod() {
    const now = Date.now();
    const m = this.mod;
    for (const ip of Object.keys(m.bans)) if (m.bans[ip] <= now) delete m.bans[ip];
    for (const roomId of Object.keys(m.kicks)) {
      for (const ip of Object.keys(m.kicks[roomId])) if (m.kicks[roomId][ip] <= now) delete m.kicks[roomId][ip];
      if (!Object.keys(m.kicks[roomId]).length) delete m.kicks[roomId];
    }
    for (const ip of Object.keys(m.strikes)) {
      m.strikes[ip] = m.strikes[ip].filter((t) => now - t < STRIKE_WINDOW_MS);
      if (!m.strikes[ip].length) delete m.strikes[ip];
    }
    for (const roomId of Object.keys(m.reports)) {
      for (const name of Object.keys(m.reports[roomId])) {
        const byIp = m.reports[roomId][name];
        for (const ip of Object.keys(byIp)) if (now - byIp[ip] >= REPORT_WINDOW_MS) delete byIp[ip];
        if (!Object.keys(byIp).length) delete m.reports[roomId][name];
      }
      if (!Object.keys(m.reports[roomId]).length) delete m.reports[roomId];
    }
  }

  /** Keep the socket's attachment in sync so state survives hibernation. */
  sync(ws) {
    const me = this.clients.get(ws);
    if (me) ws.serializeAttachment(me);
  }

  // --- connection lifecycle --------------------------------------------------

  clientIp(request) {
    const url = new URL(request.url);
    // Tests run many "people" from one machine; only honour ?ip= when dev config says so.
    if (this.env.TRUST_TEST_IP && url.searchParams.get('ip')) return url.searchParams.get('ip');
    return request.headers.get('CF-Connecting-IP') || '0.0.0.0';
  }

  async fetch(request) {
    const ip = this.clientIp(request);
    this.pruneMod();
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);

    if (this.mod.bans[ip]) {
      this.send(server, { type: 'banned', until: this.mod.bans[ip] });
      server.close(4003, 'banned');
      return new Response(null, { status: 101, webSocket: client });
    }
    const fromSameIp = [...this.clients.values()].filter((c) => c.ip === ip).length;
    if (fromSameIp >= MAX_CONNECTIONS_PER_IP) {
      this.send(server, { type: 'error', text: 'Too many open connections from your network.' });
      server.close(4004, 'too many connections');
      return new Response(null, { status: 101, webSocket: client });
    }

    const name = this.generateScreenName();
    this.clients.set(server, { name, roomId: null, ip, sent: [] });
    this.takenNames.set(name.toLowerCase(), server);
    this.sync(server);
    this.send(server, { type: 'welcome', name });
    this.send(server, this.roomList());
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, raw) {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    if (!msg || typeof msg !== 'object') return;
    const me = this.clients.get(ws);
    if (!me) return;
    const ack = (result) => this.send(ws, { type: 'ack', id: msg.id, ...result });
    const handler = this.handlers[msg.type];
    if (handler) await handler.call(this, ws, me, msg, ack);
  }

  async webSocketClose(ws) { await this.dropClient(ws); }
  async webSocketError(ws) { await this.dropClient(ws); }

  async dropClient(ws) {
    const me = this.clients.get(ws);
    if (!me) return;
    await this.leaveCurrentRoom(ws);
    if (this.takenNames.get(me.name.toLowerCase()) === ws) this.takenNames.delete(me.name.toLowerCase());
    this.clients.delete(ws);
    this.broadcastRoomList();
  }

  // --- messaging helpers -----------------------------------------------------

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

  async leaveCurrentRoom(ws, { silent = false } = {}) {
    const me = this.clients.get(ws);
    if (!me || !me.roomId) return;
    const room = this.rooms.get(me.roomId);
    me.roomId = null;
    this.sync(ws);
    if (!room) return;
    room.members.delete(ws);
    if (!room.official && room.members.size === 0) {
      this.rooms.delete(room.id); // user-made rooms vanish when the last person leaves
      await this.saveRooms();
    } else {
      if (!silent) this.systemMessage(room.id, `${me.name} has left the room.`);
      this.sendRoster(room);
    }
  }

  async joinRoom(ws, room) {
    const me = this.clients.get(ws);
    if (me.roomId === room.id) return { ok: true, room: this.roomSummary(room) };
    const kickedUntil = this.mod.kicks[room.id] && this.mod.kicks[room.id][me.ip];
    if (kickedUntil && kickedUntil > Date.now()) {
      const mins = Math.ceil((kickedUntil - Date.now()) / 60e3);
      return { ok: false, error: `You were kicked from that room. Try again in ${mins} min.` };
    }
    if (room.members.size >= ROOM_CAPACITY) return { ok: false, error: 'That room is full. Try another one!' };
    await this.leaveCurrentRoom(ws);
    room.members.set(ws, me.name);
    me.roomId = room.id;
    this.sync(ws);
    this.systemMessage(room.id, `${me.name} has entered the room.`);
    this.sendRoster(room);
    return { ok: true, room: this.roomSummary(room), host: room.hostIp === me.ip };
  }

  slugify(name) {
    const base = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'room';
    let id = `u-${base}`;
    let n = 2;
    while (this.rooms.has(id)) id = `u-${base}-${n++}`;
    return id;
  }

  /** Returns false if the sender is over the rate limit. */
  allowSend(ws, me) {
    const now = Date.now();
    me.sent = me.sent.filter((t) => now - t < RATE_LIMIT.windowMs);
    if (me.sent.length >= RATE_LIMIT.messages) return false;
    me.sent.push(now);
    this.sync(ws);
    return true;
  }

  /** Find a member of `room` by screen name (case-insensitive). */
  findInRoom(room, name) {
    if (typeof name !== 'string') return null;
    const ws = this.takenNames.get(name.toLowerCase());
    return ws && room.members.has(ws) ? ws : null;
  }

  /** Throw someone out of a room, lock them out of it for a while, and count a strike. */
  async kick(targetWs, room, reason) {
    const target = this.clients.get(targetWs);
    const now = Date.now();
    this.mod.kicks[room.id] = this.mod.kicks[room.id] || {};
    this.mod.kicks[room.id][target.ip] = now + KICK_COOLDOWN_MS;
    this.mod.strikes[target.ip] = [...(this.mod.strikes[target.ip] || []), now];
    if (this.mod.reports[room.id]) delete this.mod.reports[room.id][target.name.toLowerCase()];

    await this.leaveCurrentRoom(targetWs, { silent: true });
    this.systemMessage(room.id, `${target.name} has been kicked from the room (${reason}).`);
    this.send(targetWs, { type: 'kicked', roomId: room.id, roomName: room.name, reason, cooldownMinutes: KICK_COOLDOWN_MS / 60e3 });

    const strikes = this.mod.strikes[target.ip].filter((t) => now - t < STRIKE_WINDOW_MS);
    if (strikes.length >= STRIKES_TO_BAN) {
      this.mod.bans[target.ip] = now + BAN_MS;
      await this.saveMod();
      // Boot every connection from that address.
      for (const [ws, c] of [...this.clients]) {
        if (c.ip !== target.ip) continue;
        this.send(ws, { type: 'banned', until: this.mod.bans[target.ip] });
        try { ws.close(4003, 'banned'); } catch {}
        await this.dropClient(ws);
      }
      return;
    }
    await this.saveMod();
    this.broadcastRoomList();
  }

  // --- message handlers ------------------------------------------------------

  handlers = {
    async join(ws, me, msg, ack) {
      const room = this.rooms.get(msg.roomId);
      if (!room) return ack({ ok: false, error: 'That room no longer exists.' });
      ack(await this.joinRoom(ws, room));
      this.broadcastRoomList();
    },

    async joinRandom(ws, me, msg, ack) {
      const options = [...this.rooms.values()].filter(
        (r) => r.id !== me.roomId && r.members.size < ROOM_CAPACITY
          && !(this.mod.kicks[r.id] && this.mod.kicks[r.id][me.ip] > Date.now())
      );
      if (options.length === 0) return ack({ ok: false, error: 'No open rooms right now.' });
      ack(await this.joinRoom(ws, pick(options)));
      this.broadcastRoomList();
    },

    async leave(ws, me, msg, ack) {
      await this.leaveCurrentRoom(ws);
      ack({ ok: true });
      this.broadcastRoomList();
    },

    async createRoom(ws, me, msg, ack) {
      const name = maskBadWords(cleanText(msg.name, MAX_ROOM_NAME_LENGTH));
      const topic = maskBadWords(cleanText(msg.topic, MAX_TOPIC_LENGTH)) || 'No topic set';
      if (name.length < 3) return ack({ ok: false, error: 'Room name needs at least 3 characters.' });
      const duplicate = [...this.rooms.values()].some((r) => r.name.toLowerCase() === name.toLowerCase());
      if (duplicate) return ack({ ok: false, error: 'A room with that name already exists.' });
      const room = { id: this.slugify(name), name, topic, official: false, hostIp: me.ip, members: new Map() };
      this.rooms.set(room.id, room);
      await this.saveRooms();
      ack(await this.joinRoom(ws, room));
      this.broadcastRoomList();
    },

    setName(ws, me, msg, ack) {
      const name = cleanText(msg.name, 16);
      if (!/^[A-Za-z][A-Za-z0-9_]{2,15}$/.test(name)) {
        return ack({ ok: false, error: 'Screen names: 3-16 letters, numbers or _, starting with a letter.' });
      }
      if (containsBadWord(name)) return ack({ ok: false, error: 'Pick a cleaner screen name.' });
      const owner = this.takenNames.get(name.toLowerCase());
      if (owner && owner !== ws) return ack({ ok: false, error: 'That screen name is taken.' });
      const old = me.name;
      this.takenNames.delete(old.toLowerCase());
      this.takenNames.set(name.toLowerCase(), ws);
      me.name = name;
      this.sync(ws);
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
      const text = maskBadWords(cleanMessage(msg.text));
      if (!text) return ack({ ok: false, error: 'Empty message.' });
      if (!this.allowSend(ws, me)) return ack({ ok: false, error: 'Whoa, slow down there!' });
      this.broadcast(room.id, { type: 'message', roomId: room.id, from: me.name, text, ts: Date.now() });
      ack({ ok: true });
    },

    /** Private message (an "IM") to anyone currently online. */
    im(ws, me, msg, ack) {
      const target = typeof msg.to === 'string' && this.takenNames.get(msg.to.toLowerCase());
      const them = target && this.clients.get(target);
      if (!them) return ack({ ok: false, error: "They're not online anymore." });
      if (target === ws) return ack({ ok: false, error: 'Talking to yourself?' });
      const text = maskBadWords(cleanMessage(msg.text));
      if (!text) return ack({ ok: false, error: 'Empty message.' });
      if (!this.allowSend(ws, me)) return ack({ ok: false, error: 'Whoa, slow down there!' });
      const payload = { type: 'im', from: me.name, to: them.name, text, ts: Date.now() };
      this.send(target, payload);
      this.send(ws, payload);
      ack({ ok: true });
    },

    /** Report someone in your room. Enough distinct reporters and they're kicked. */
    async report(ws, me, msg, ack) {
      const room = this.rooms.get(me.roomId);
      if (!room) return ack({ ok: false, error: 'Join a room first.' });
      const target = this.findInRoom(room, msg.name);
      if (!target || target === ws) return ack({ ok: false, error: "They're not in this room." });
      const them = this.clients.get(target);
      const key = them.name.toLowerCase();
      this.mod.reports[room.id] = this.mod.reports[room.id] || {};
      const byIp = (this.mod.reports[room.id][key] = this.mod.reports[room.id][key] || {});
      byIp[me.ip] = Date.now();
      const count = Object.keys(byIp).length;
      if (count >= REPORTS_TO_KICK) {
        await this.kick(target, room, 'reported by several people');
        return ack({ ok: true, kicked: true });
      }
      await this.saveMod();
      ack({ ok: true, kicked: false, reports: count, needed: REPORTS_TO_KICK });
    },

    /** The person who created a room can kick anyone in it. */
    async kick(ws, me, msg, ack) {
      const room = this.rooms.get(me.roomId);
      if (!room) return ack({ ok: false, error: 'Join a room first.' });
      if (room.official || room.hostIp !== me.ip) return ack({ ok: false, error: 'Only the room host can kick.' });
      const target = this.findInRoom(room, msg.name);
      if (!target || target === ws) return ack({ ok: false, error: "They're not in this room." });
      await this.kick(target, room, 'by the host');
      ack({ ok: true });
    },
  };
}
