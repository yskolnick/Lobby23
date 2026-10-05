(() => {
  // Tiny Socket.IO-ish wrapper over a plain WebSocket: emit(type, data, ack) / on(type, fn).
  const socket = (() => {
    const listeners = {};
    const pending = new Map();
    let ws, nextId = 1, backoff = 500;
    const fire = (type, payload) => (listeners[type] || []).forEach((fn) => fn(payload));
    function open() {
      const proto = location.protocol === 'https:' ? 'wss' : 'ws';
      ws = new WebSocket(`${proto}://${location.host}/ws`);
      ws.onopen = () => { backoff = 500; fire('connect'); };
      ws.onmessage = (e) => {
        let msg; try { msg = JSON.parse(e.data); } catch { return; }
        if (msg.type === 'ack') { const cb = pending.get(msg.id); pending.delete(msg.id); if (cb) cb(msg); }
        else fire(msg.type, msg);
      };
      ws.onclose = () => {
        pending.clear();
        fire('disconnect');
        setTimeout(open, backoff);
        backoff = Math.min(backoff * 2, 10000);
      };
    }
    open();
    return {
      on(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
      emit(type, data, ack) {
        if (typeof data === 'function') { ack = data; data = {}; }
        if (!ws || ws.readyState !== WebSocket.OPEN) { if (ack) ack({ ok: false, error: 'Not connected yet.' }); return; }
        const id = nextId++;
        if (ack) pending.set(id, ack);
        ws.send(JSON.stringify({ id, type, ...data }));
      },
    };
  })();
  const $ = (id) => document.getElementById(id);

  const state = { me: '', roomId: null, rooms: [], sound: true };
  try { state.sound = localStorage.getItem('jschmooze-sound') !== 'off'; } catch {}

  const el = {
    name: $('screen-name'), soundToggle: $('sound-toggle'),
    roomList: $('room-list'), randomRoom: $('random-room'), newRoom: $('new-room'),
    chatTitle: $('chat-title'), leave: $('leave-room'), topic: $('topic'),
    messages: $('messages'), composer: $('composer'), input: $('message-input'), send: $('send-btn'),
    peopleCount: $('people-count'), peopleList: $('people-list'),
    dialog: $('room-dialog'), roomForm: $('room-form'), toast: $('toast'),
  };

  // --- door sounds (synthesized, no audio files needed) ---
  let audio;
  function door(opening) {
    if (!state.sound) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const t = audio.currentTime;
      const notes = opening ? [392, 523] : [523, 392];
      notes.forEach((f, i) => {
        const osc = audio.createOscillator();
        const gain = audio.createGain();
        osc.type = 'triangle';
        osc.frequency.value = f;
        gain.gain.setValueAtTime(0.0001, t + i * 0.12);
        gain.gain.exponentialRampToValueAtTime(0.15, t + i * 0.12 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.12 + 0.2);
        osc.connect(gain).connect(audio.destination);
        osc.start(t + i * 0.12);
        osc.stop(t + i * 0.12 + 0.22);
      });
    } catch {}
  }

  function renderSound() { el.soundToggle.textContent = state.sound ? '🔔 On' : '🔕 Off'; }

  let toastTimer;
  function toast(text) {
    el.toast.textContent = text;
    el.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.toast.hidden = true; }, 3000);
  }

  const timeOf = (ts) => new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

  function addLine(build) {
    const nearBottom = el.messages.scrollHeight - el.messages.scrollTop - el.messages.clientHeight < 40;
    const div = document.createElement('div');
    div.className = 'msg';
    build(div);
    el.messages.appendChild(div);
    while (el.messages.childElementCount > 500) el.messages.firstElementChild.remove();
    if (nearBottom) el.messages.scrollTop = el.messages.scrollHeight;
  }

  function addMessage({ from, text, ts }) {
    addLine((div) => {
      if (from === state.me) div.classList.add('mine');
      const time = document.createElement('span');
      time.className = 'time';
      time.textContent = timeOf(ts);
      const who = document.createElement('span');
      who.className = 'who';
      who.textContent = `${from}: `;
      div.append(time, who, document.createTextNode(text));
    });
  }

  function addSystem(text) {
    addLine((div) => { div.classList.add('system'); div.textContent = `*** ${text}`; });
  }

  function renderRooms() {
    el.roomList.replaceChildren(...state.rooms.map((room) => {
      const li = document.createElement('li');
      if (room.id === state.roomId) li.classList.add('active');
      const full = room.count >= room.capacity;
      if (full) li.classList.add('room-full');
      const btn = document.createElement('button');
      btn.type = 'button';
      const name = document.createElement('span');
      name.className = 'room-name';
      name.textContent = room.name;
      if (!room.official) {
        const tag = document.createElement('span');
        tag.className = 'room-tag';
        tag.textContent = 'member';
        name.append(tag);
      }
      const count = document.createElement('span');
      count.className = 'room-count';
      count.textContent = `${room.count}/${room.capacity}`;
      const topic = document.createElement('span');
      topic.className = 'room-topic';
      topic.textContent = room.topic;
      btn.append(name, count, topic);
      btn.addEventListener('click', () => join(room.id));
      li.append(btn);
      return li;
    }));
  }

  function enterRoom(room) {
    state.roomId = room.id;
    el.messages.replaceChildren();
    el.chatTitle.textContent = room.name;
    el.topic.textContent = `Topic: ${room.topic}`;
    el.leave.hidden = false;
    el.input.disabled = false;
    el.send.disabled = false;
    el.input.placeholder = `Say something in ${room.name}…`;
    el.input.focus();
    renderRooms();
  }

  function exitRoom() {
    state.roomId = null;
    el.messages.replaceChildren();
    el.chatTitle.textContent = 'Pick a room to start schmoozing';
    el.topic.textContent = "Rooms are anonymous. Nothing is saved — when you leave, it's gone.";
    el.leave.hidden = true;
    el.input.disabled = true;
    el.send.disabled = true;
    el.input.placeholder = 'Join a room to chat…';
    el.peopleList.replaceChildren();
    el.peopleCount.textContent = '0';
    renderRooms();
  }

  function handleJoin(res) {
    if (!res.ok) return toast(res.error);
    if (res.room.id !== state.roomId) enterRoom(res.room);
  }

  function join(roomId) {
    if (roomId === state.roomId) return;
    socket.emit('join', { roomId }, handleJoin);
  }

  // --- socket events ---
  socket.on('welcome', ({ name }) => { state.me = name; el.name.textContent = name; });
  socket.on('rooms', ({ rooms }) => { state.rooms = rooms; renderRooms(); });

  socket.on('message', (msg) => { if (msg.roomId === state.roomId) addMessage(msg); });
  socket.on('system', ({ roomId, text }) => {
    if (roomId !== state.roomId) return;
    addSystem(text);
    if (/has entered the room\.$/.test(text) && !text.startsWith(`${state.me} `)) door(true);
    if (/has left the room\.$/.test(text)) door(false);
  });
  socket.on('roster', ({ roomId, members }) => {
    if (roomId !== state.roomId) return;
    el.peopleCount.textContent = String(members.length);
    el.peopleList.replaceChildren(...members.map((m) => {
      const li = document.createElement('li');
      li.textContent = m;
      if (m === state.me) li.classList.add('me');
      return li;
    }));
  });

  socket.on('disconnect', () => {
    if (state.roomId) addSystem('Connection lost. Reconnecting…');
    exitRoom();
  });

  // --- UI events ---
  el.composer.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = el.input.value.trim();
    if (!text) return;
    socket.emit('message', { text }, (res) => {
      if (res.ok) el.input.value = '';
      else toast(res.error);
    });
  });

  el.leave.addEventListener('click', () => socket.emit('leave', () => exitRoom()));
  el.randomRoom.addEventListener('click', () => socket.emit('joinRandom', handleJoin));
  el.newRoom.addEventListener('click', () => { el.roomForm.reset(); el.dialog.showModal(); });

  el.dialog.addEventListener('close', () => {
    if (el.dialog.returnValue !== 'create') return;
    const data = new FormData(el.roomForm);
    socket.emit('createRoom', { name: data.get('name'), topic: data.get('topic') }, handleJoin);
  });

  el.name.addEventListener('click', () => {
    const name = prompt('Pick a new screen name (3-16 letters, numbers or _):', state.me);
    if (!name || name === state.me) return;
    socket.emit('setName', { name }, (res) => {
      if (!res.ok) return toast(res.error);
      state.me = res.name;
      el.name.textContent = res.name;
    });
  });

  el.soundToggle.addEventListener('click', () => {
    state.sound = !state.sound;
    try { localStorage.setItem('jschmooze-sound', state.sound ? 'on' : 'off'); } catch {}
    renderSound();
  });

  renderSound();
})();
