(() => {
  // Tiny Socket.IO-ish wrapper over a plain WebSocket: emit(type, data, ack) / on(type, fn).
  const socket = (() => {
    const listeners = {};
    const pending = new Map();
    let ws, nextId = 1, backoff = 500, stopped = false;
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
        if (stopped) return;
        setTimeout(open, backoff);
        backoff = Math.min(backoff * 2, 10000);
      };
    }
    open();
    return {
      on(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
      stop() { stopped = true; try { ws.close(); } catch {} },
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

  const state = { me: '', roomId: null, rooms: [], sound: true, host: false, ignored: new Set(), ims: new Map(), imWith: null, menuFor: null };
  try { state.sound = localStorage.getItem('jschmooze-sound') !== 'off'; } catch {}

  const el = {
    name: $('screen-name'), soundToggle: $('sound-toggle'),
    roomList: $('room-list'), randomRoom: $('random-room'), newRoom: $('new-room'),
    chatTitle: $('chat-title'), leave: $('leave-room'), topic: $('topic'),
    messages: $('messages'), composer: $('composer'), input: $('message-input'), send: $('send-btn'),
    peopleCount: $('people-count'), peopleList: $('people-list'),
    dialog: $('room-dialog'), roomForm: $('room-form'), toast: $('toast'),
    menu: $('person-menu'),
    imWindow: $('im-window'), imClose: $('im-close'), imTabs: $('im-tabs'), imMessages: $('im-messages'),
    imComposer: $('im-composer'), imInput: $('im-input'),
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

  function addLine(build, box = el.messages) {
    const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
    const div = document.createElement('div');
    div.className = 'msg';
    build(div);
    box.appendChild(div);
    while (box.childElementCount > 500) box.firstElementChild.remove();
    if (nearBottom) box.scrollTop = box.scrollHeight;
  }

  function addMessage({ from, text, ts }) {
    if (state.ignored.has(from.toLowerCase())) return;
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

  function enterRoom(room, host) {
    state.roomId = room.id;
    state.host = !!host;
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
    state.host = false;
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
    if (res.room.id !== state.roomId) enterRoom(res.room, res.host);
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
      else {
        if (state.ignored.has(m.toLowerCase())) li.classList.add('ignored');
        li.addEventListener('click', (e) => openMenu(m, e));
      }
      return li;
    }));
  });

  socket.on('kicked', ({ roomName, reason, cooldownMinutes }) => {
    exitRoom();
    toast(`You were kicked from ${roomName} (${reason}). You can come back in ${cooldownMinutes} minutes.`);
  });
  socket.on('banned', ({ until }) => {
    state.banned = true;
    exitRoom();
    el.chatTitle.textContent = 'Signed off';
    el.topic.textContent = `You've been banned from Jschmooze until ${new Date(until).toLocaleString()}.`;
    socket.stop();
  });
  socket.on('error', ({ text }) => toast(text));

  // --- IMs ---
  function imThread(name) {
    const key = name.toLowerCase();
    if (!state.ims.has(key)) state.ims.set(key, { name, lines: [], unread: 0 });
    return state.ims.get(key);
  }

  function renderIms() {
    const threads = [...state.ims.values()];
    el.imWindow.hidden = threads.length === 0;
    if (!threads.length) return;
    if (!state.imWith || !state.ims.has(state.imWith)) state.imWith = threads[0].name.toLowerCase();
    el.imTabs.replaceChildren(...threads.map((t) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = t.name;
      if (t.name.toLowerCase() === state.imWith) b.classList.add('active');
      if (t.unread) b.classList.add('unread');
      b.addEventListener('click', () => { state.imWith = t.name.toLowerCase(); t.unread = 0; renderIms(); el.imInput.focus(); });
      return b;
    }));
    const active = state.ims.get(state.imWith);
    active.unread = 0;
    el.imMessages.replaceChildren();
    for (const line of active.lines) {
      addLine((div) => {
        if (line.system) { div.classList.add('system'); div.textContent = `*** ${line.text}`; return; }
        div.classList.add(line.from === state.me ? 'mine' : 'theirs');
        const time = document.createElement('span'); time.className = 'time'; time.textContent = timeOf(line.ts);
        const who = document.createElement('span'); who.className = 'who'; who.textContent = `${line.from}: `;
        div.append(time, who, document.createTextNode(line.text));
      }, el.imMessages);
    }
    el.imInput.placeholder = `IM ${active.name}…`;
  }

  function openIm(name) {
    const t = imThread(name);
    state.imWith = name.toLowerCase();
    t.unread = 0;
    renderIms();
    el.imInput.focus();
  }

  socket.on('im', ({ from, to, text, ts }) => {
    const other = from === state.me ? to : from;
    if (from !== state.me && state.ignored.has(from.toLowerCase())) return;
    const t = imThread(other);
    t.lines.push({ from, text, ts });
    if (t.lines.length > 200) t.lines.shift();
    if (other.toLowerCase() !== state.imWith || el.imWindow.hidden) t.unread++;
    if (from !== state.me) door(true);
    renderIms();
  });

  el.imComposer.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = el.imInput.value.trim();
    const t = state.ims.get(state.imWith);
    if (!text || !t) return;
    socket.emit('im', { to: t.name, text }, (res) => {
      if (res.ok) el.imInput.value = '';
      else { t.lines.push({ system: true, text: res.error }); renderIms(); }
    });
  });
  el.imClose.addEventListener('click', () => { state.ims.clear(); state.imWith = null; renderIms(); });

  // --- person menu (IM / ignore / report / kick) ---
  function openMenu(name, event) {
    state.menuFor = name;
    const ignored = state.ignored.has(name.toLowerCase());
    el.menu.querySelector('[data-action="ignore"]').textContent = ignored ? '🙉 Un-ignore' : '🙈 Ignore';
    el.menu.querySelector('[data-action="kick"]').hidden = !state.host;
    el.menu.hidden = false;
    const x = Math.min(event.clientX, window.innerWidth - el.menu.offsetWidth - 8);
    const y = Math.min(event.clientY, window.innerHeight - el.menu.offsetHeight - 8);
    el.menu.style.left = `${x}px`;
    el.menu.style.top = `${y}px`;
    event.stopPropagation();
  }
  document.addEventListener('click', () => { el.menu.hidden = true; });
  el.menu.addEventListener('click', (e) => {
    const action = e.target.dataset.action;
    const name = state.menuFor;
    el.menu.hidden = true;
    if (!action || !name) return;
    if (action === 'im') openIm(name);
    if (action === 'ignore') {
      const key = name.toLowerCase();
      if (state.ignored.has(key)) { state.ignored.delete(key); toast(`You'll see ${name} again.`); }
      else { state.ignored.add(key); toast(`Ignoring ${name}. Their messages and IMs are hidden for you.`); }
      el.peopleList.querySelectorAll('li').forEach((li) => li.classList.toggle('ignored', state.ignored.has(li.textContent.toLowerCase())));
    }
    if (action === 'report') {
      if (!confirm(`Report ${name} for being a jerk? If enough people in the room agree, they get kicked.`)) return;
      socket.emit('report', { name }, (res) => {
        if (!res.ok) return toast(res.error);
        toast(res.kicked ? `${name} has been kicked.` : `Reported. ${res.reports} of ${res.needed} reports needed to kick.`);
      });
    }
    if (action === 'kick') {
      if (!confirm(`Kick ${name} from your room?`)) return;
      socket.emit('kick', { name }, (res) => { if (!res.ok) toast(res.error); });
    }
  });

  socket.on('disconnect', () => {
    if (state.banned) return;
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
