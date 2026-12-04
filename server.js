// Đêm Trăng Ma Sói — server game nhiều người chơi (Node.js + Socket.io)
const express = require('express');
const http = require('http');
const path = require('path');
const os = require('os');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server);
app.use(express.static(path.join(__dirname, 'public')));
app.use('/vendor/three', express.static(path.join(__dirname, 'node_modules/three'))); // thư viện 3D

const PORT = process.env.PORT || 3000;
const SPEED = Number(process.env.SPEED || 1); // >1 để chạy thử nhanh
// Máy chủ ICE cho thoại WebRTC. Có thể thêm TURN qua biến môi trường TURN_URL, TURN_USER, TURN_PASS
const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
if (process.env.TURN_URL) ICE.push({ urls: process.env.TURN_URL.split(','), username: process.env.TURN_USER, credential: process.env.TURN_PASS });
const MAX_PLAYERS = 25;
const MIN_PLAYERS = 4;

// ---------------- Vai trò ----------------
const ROLES = {
  villager: { name: 'Dân Làng', team: 'village', icon: '👨‍🌾', desc: 'Không có năng lực đặc biệt. Hãy tìm ra Ma Sói và treo cổ chúng vào ban ngày.' },
  werewolf: { name: 'Ma Sói', team: 'wolves', icon: '🐺', desc: 'Mỗi đêm cùng bầy sói chọn một người để cắn. Thắng khi số sói ≥ số người còn lại.' },
  seer:     { name: 'Tiên Tri', team: 'village', icon: '🔮', desc: 'Mỗi đêm soi một người để biết họ có phải Ma Sói hay không.' },
  doctor:   { name: 'Bác Sĩ', team: 'village', icon: '💉', desc: 'Mỗi đêm bảo vệ một người khỏi sói cắn. Không được bảo vệ cùng một người 2 đêm liên tiếp.' },
  witch:    { name: 'Phù Thủy', team: 'village', icon: '🧪', desc: 'Có 1 bình cứu (cứu người bị sói cắn) và 1 bình độc (giết 1 người). Mỗi bình dùng 1 lần.' },
  hunter:   { name: 'Thợ Săn', team: 'village', icon: '🏹', desc: 'Khi chết, bạn được bắn mang theo một người bất kỳ.' },
  fool:     { name: 'Kẻ Ngốc', team: 'solo', icon: '🤡', desc: 'Bạn thắng một mình nếu bị dân làng treo cổ!' },
};

function buildRoleList(n) {
  const wolves = n >= 21 ? 5 : n >= 17 ? 4 : n >= 13 ? 3 : n >= 8 ? 2 : 1;
  const list = [];
  for (let i = 0; i < wolves; i++) list.push('werewolf');
  list.push('seer');
  if (n >= 5) list.push('doctor');
  if (n >= 6) list.push('hunter');
  if (n >= 7) list.push('witch');
  if (n >= 9) list.push('fool');
  while (list.length < n) list.push('villager');
  return list;
}

const DURATIONS = { night: 35, witch: 15, day: 70, vote: 30, hunter: 15, reveal: 6 };

// ---------------- Tiện ích ----------------
const rooms = new Map();      // code -> room
const tokens = new Map();     // token -> { code, playerId }
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const rid = (len = 6) => Math.random().toString(36).slice(2, 2 + len);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
function makeCode() { let c; do { c = Math.random().toString(36).slice(2, 7).toUpperCase(); } while (rooms.has(c)); return c; }
const clean = (s, max) => String(s || '').replace(/[<>]/g, '').trim().slice(0, max);

const BOT_NAMES = ['Bin', 'Bông', 'Cún', 'Mít', 'Na', 'Tí', 'Tèo', 'Su', 'Bơ', 'Gạo', 'Nấm', 'Kem', 'Sữa', 'Bắp', 'Cốm', 'Đậu', 'Mận', 'Ổi', 'Xoài', 'Chuối', 'Dừa', 'Táo', 'Lê', 'Cam', 'Quýt', 'Hồng'];
const BOT_LINES = ['Tôi thấy hơi nghi ngờ {p} đấy...', 'Tôi là dân làng thật mà!', 'Đêm qua tôi ngủ ngon lắm 😴', '{p} im lặng quá, đáng ngờ!', 'Mọi người bình tĩnh nào.', 'Ai là tiên tri thì lên tiếng đi!', 'Tôi tin {p}.', 'Vote {p} đi các bạn!', 'Hmm... 🤔'];

function randomAvatar() {
  return { skin: Math.floor(Math.random() * 6), hair: Math.floor(Math.random() * 8), hairStyle: Math.floor(Math.random() * 5), shirt: Math.floor(Math.random() * 10), acc: Math.floor(Math.random() * 6), eyes: Math.floor(Math.random() * 4) };
}

// ---------------- Phòng ----------------
function createRoom(isPublic) {
  const code = makeCode();
  const room = { code, isPublic, hostId: null, players: [], phase: 'lobby', day: 0, endsAt: 0, timer: null, botTimers: [], log: [], n: {}, winner: null };
  rooms.set(code, room);
  return room;
}

function addPlayer(room, { name, avatar, isBot, socketId }) {
  const p = { id: rid(8), name, avatar: avatar || randomAvatar(), isBot: !!isBot, socketId: socketId || null, connected: true, alive: true, role: null, lastProtect: null, potions: { heal: true, poison: true }, seerResults: [] };
  room.players.push(p);
  if (!room.hostId && !isBot) room.hostId = p.id;
  return p;
}

const alive = (room) => room.players.filter((p) => p.alive);
const byId = (room, id) => room.players.find((p) => p.id === id);
const isWolf = (p) => p.role === 'werewolf';

function publicPlayer(room, p, viewer) {
  // Vai trò chỉ lộ khi hết ván; người chết cũng không lộ vai (trừ bản thân và đồng đội sói)
  const reveal = room.phase === 'end' || (viewer && (viewer.id === p.id || (isWolf(viewer) && isWolf(p))));
  return { id: p.id, name: p.name, avatar: p.avatar, isBot: p.isBot, connected: p.connected, mic: !!p.mic && p.connected, alive: p.alive, role: reveal ? p.role : null, isHost: room.hostId === p.id };
}

function viewFor(room, viewer) {
  const st = {
    code: room.code, maxPlayers: MAX_PLAYERS, isPublic: room.isPublic, phase: room.phase, day: room.day, endsAt: room.endsAt, hostId: room.hostId, winner: room.winner,
    players: room.players.map((p) => publicPlayer(room, p, viewer)),
    roles: ROLES, roleList: room.phase === 'lobby' ? buildRoleList(Math.max(room.players.length, MIN_PLAYERS)) : room.roleList,
    me: null,
  };
  if (viewer) {
    const a = room.n;
    st.me = { id: viewer.id, role: viewer.role, alive: viewer.alive, potions: viewer.potions, seerResults: viewer.seerResults, lastProtect: viewer.lastProtect, action: null };
    if (room.phase === 'night') {
      if (isWolf(viewer)) { st.me.wolfVotes = a.wolfVotes || {}; st.me.action = (a.wolfVotes || {})[viewer.id] || null; }
      if (viewer.role === 'seer') st.me.action = a.seer || null;
      if (viewer.role === 'doctor') st.me.action = a.protect || null;
    }
    if (room.phase === 'witch' && viewer.role === 'witch' && viewer.alive) {
      st.me.witchVictim = a.victim || null; st.me.witchHeal = !!a.witchHeal; st.me.action = a.witchPoison || null;
    }
    if (room.phase === 'hunter' && room.hunterId === viewer.id) st.me.hunterTurn = true;
  }
  if (room.phase === 'vote' || room.phase === 'day') { st.votes = room.votes || {}; st.skipVotes = room.skipVotes || []; }
  st.hunterId = room.phase === 'hunter' ? room.hunterId : null;
  return st;
}

function broadcast(room) {
  for (const p of room.players) {
    if (p.isBot || !p.socketId) continue;
    io.to(p.socketId).emit('state', viewFor(room, p));
  }
  io.to('spect:' + room.code).emit('state', viewFor(room, null));
  broadcastRoomList();
}

function broadcastRoomList() {
  const list = [...rooms.values()].filter((r) => r.isPublic && r.phase === 'lobby').map((r) => ({ code: r.code, count: r.players.length, max: MAX_PLAYERS, host: (byId(r, r.hostId) || {}).name || '?' }));
  io.to('home').emit('rooms', list);
}

// Gửi tin nhắn: channel = 'public' | 'wolves' | 'dead' | 'system'
function sendChat(room, msg) {
  msg.t = Date.now();
  for (const p of room.players) {
    if (p.isBot || !p.socketId) continue;
    let ok = false;
    if (msg.channel === 'system' || msg.channel === 'public') ok = true;
    else if (msg.channel === 'wolves') ok = isWolf(p) || !p.alive || room.phase === 'end';
    else if (msg.channel === 'dead') ok = !p.alive || room.phase === 'end';
    else if (msg.channel === 'private') ok = msg.to === p.id;
    if (ok) io.to(p.socketId).emit('chat', msg);
  }
}
const sys = (room, text, kind = 'info') => sendChat(room, { channel: 'system', text, kind });
const fx = (room, name, to) => { for (const p of room.players) if (p.socketId && !p.isBot && (!to || to.includes(p.id))) io.to(p.socketId).emit('fx', name); };

// ---------------- Vòng chơi ----------------
function clearTimers(room) { clearTimeout(room.timer); room.botTimers.forEach(clearTimeout); room.botTimers = []; }
function setPhase(room, phase, secs, next) {
  clearTimers(room);
  room.phase = phase;
  room.endsAt = Date.now() + (secs * 1000) / SPEED;
  room.timer = setTimeout(next, (secs * 1000) / SPEED);
  broadcast(room);
  scheduleBots(room);
}

function startGame(room) {
  const humans = room.players;
  room.roleList = buildRoleList(humans.length);
  const roles = shuffle([...room.roleList]);
  humans.forEach((p, i) => { p.role = roles[i]; p.alive = true; p.potions = { heal: true, poison: true }; p.seerResults = []; p.lastProtect = null; });
  room.day = 0; room.winner = null; room.votes = {}; room.skipVotes = [];
  sys(room, '🌕 Trò chơi bắt đầu! Mỗi người đã nhận được vai trò bí mật.', 'big');
  const wolves = room.players.filter(isWolf).map((p) => p.name).join(', ');
  sendChat(room, { channel: 'wolves', from: '🐺', text: `Bầy sói của bạn: ${wolves}. Hãy bàn bạc ở kênh Sói vào ban đêm.`, kind: 'wolf' });
  setPhase(room, 'reveal', DURATIONS.reveal, () => startNight(room));
}

function startNight(room) {
  room.day += 1;
  room.n = { wolfVotes: {}, seer: null, protect: null, victim: null, witchHeal: false, witchPoison: null };
  sys(room, `🌙 Đêm thứ ${room.day} buông xuống. Cả làng chìm vào giấc ngủ...`, 'night');
  fx(room, 'night');
  setPhase(room, 'night', DURATIONS.night, () => endNight(room));
}

function nightDone(room) {
  const a = room.n;
  const al = alive(room);
  const wolvesOk = al.filter(isWolf).every((w) => a.wolfVotes[w.id]);
  const seerOk = !al.some((p) => p.role === 'seer') || a.seer;
  const docOk = !al.some((p) => p.role === 'doctor') || a.protect;
  return wolvesOk && seerOk && docOk;
}

function tally(votes) {
  const c = {};
  Object.values(votes).forEach((t) => { if (t) c[t] = (c[t] || 0) + 1; });
  let max = 0, top = [];
  for (const [k, v] of Object.entries(c)) { if (v > max) { max = v; top = [k]; } else if (v === max) top.push(k); }
  return { counts: c, top, max };
}

function endNight(room) {
  const a = room.n;
  const { top } = tally(a.wolfVotes);
  a.victim = top.length ? pick(top) : null;
  const witchInGame = room.players.some((p) => p.role === 'witch');
  if (witchInGame) {
    const w = room.players.find((p) => p.role === 'witch');
    if (w.alive && (w.potions.heal || w.potions.poison)) {
      setPhase(room, 'witch', DURATIONS.witch, () => resolveNight(room));
      return;
    }
  }
  resolveNight(room);
}

function resolveNight(room) {
  const a = room.n;
  const deaths = [];
  if (a.victim && a.victim !== a.protect && !a.witchHeal) deaths.push({ id: a.victim, cause: 'wolf' });
  if (a.witchPoison && !deaths.some((d) => d.id === a.witchPoison)) deaths.push({ id: a.witchPoison, cause: 'poison' });
  const doc = room.players.find((p) => p.role === 'doctor');
  if (doc) doc.lastProtect = a.protect;
  room.day > 0 && sys(room, `☀️ Trời sáng! Ngày thứ ${room.day} bắt đầu.`, 'day');
  fx(room, 'day');
  if (!deaths.length) sys(room, '✨ Một đêm yên bình — không ai chết cả!', 'good');
  killPlayers(room, deaths, 'night', () => startDay(room));
}

// Hiệu ứng công khai cho mọi người (cách chết, phát bắn...)
const anim = (room, data) => { for (const p of room.players) if (p.socketId && !p.isBot) io.to(p.socketId).emit('anim', data); };

// ids: danh sách id hoặc { id, cause } (cause riêng: 'wolf' | 'poison'); from: người gây ra (vd. Thợ Săn)
function killPlayers(room, ids, cause, next, from) {
  let hunter = null;
  for (const entry of ids) {
    const id = typeof entry === 'string' ? entry : entry.id;
    const how2 = typeof entry === 'string' ? cause : entry.cause;
    const p = byId(room, id);
    if (!p || !p.alive) continue;
    p.alive = false;
    const how = { wolf: 'đã bị Ma Sói cắn chết đêm qua 🐺', poison: 'đã chết vì trúng độc đêm qua ☠️', night: 'được tìm thấy đã chết sáng nay', lynch: 'đã bị dân làng treo cổ', hunter: 'đã bị Thợ Săn bắn chết', leave: 'đã bỏ cuộc' }[how2] || 'đã chết';
    sys(room, `💀 ${p.name} ${how}.`, 'death');
    anim(room, { kind: 'death', cause: how2, target: p.id, from: from || null });
    if (p.role === 'hunter' && cause !== 'leave') hunter = p;
  }
  if (ids.length) fx(room, 'death');
  if (checkWin(room)) return;
  if (hunter) {
    room.hunterId = hunter.id; room.hunterNext = next;
    sys(room, `🏹 ${hunter.name} là Thợ Săn và đang giương cung...`, 'warn');
    setPhase(room, 'hunter', DURATIONS.hunter, () => { sys(room, '🏹 Thợ Săn đã không bắn ai.'); room.hunterId = null; next(); });
    return;
  }
  next();
}

function startDay(room) {
  room.votes = {}; room.skipVotes = [];
  setPhase(room, 'day', DURATIONS.day, () => startVote(room));
}

function startVote(room) {
  room.votes = {};
  sys(room, '⚖️ Đến giờ bỏ phiếu! Chọn người bạn nghi là Ma Sói.', 'warn');
  fx(room, 'vote');
  setPhase(room, 'vote', DURATIONS.vote, () => endVote(room));
}

function endVote(room) {
  const al = alive(room);
  const { top, max } = tally(room.votes);
  const skips = Object.values(room.votes).filter((v) => v === 'skip').length;
  if (top.length === 1 && top[0] !== 'skip' && max > skips) {
    const p = byId(room, top[0]);
    if (p.role === 'fool') {
      p.alive = false;
      anim(room, { kind: 'death', cause: 'fool', target: p.id });
      sys(room, `🤡 ${p.name} bị treo cổ... nhưng đó là Kẻ Ngốc! Kẻ Ngốc chiến thắng!`, 'death');
      return finish(room, 'fool', [p.id]);
    }
    killPlayers(room, [p.id], 'lynch', () => startNight(room));
  } else {
    sys(room, '🤝 Dân làng không thống nhất được — không ai bị treo cổ hôm nay.');
    startNight(room);
  }
  void al;
}

function checkWin(room) {
  const al = alive(room);
  const w = al.filter(isWolf).length;
  const o = al.length - w;
  if (w === 0) { finish(room, 'village'); return true; }
  if (w >= o) { finish(room, 'wolves'); return true; }
  return false;
}

function finish(room, winner, extraIds) {
  clearTimers(room);
  room.phase = 'end'; room.winner = winner; room.endsAt = 0;
  const names = { village: '🏡 DÂN LÀNG chiến thắng!', wolves: '🐺 MA SÓI chiến thắng!', fool: '🤡 KẺ NGỐC chiến thắng!' };
  sys(room, names[winner], 'big');
  sys(room, '📜 Lật bài: ' + room.players.filter((p) => p.role).map((p) => `${p.alive ? '' : '💀'}${p.name} — ${ROLES[p.role].icon} ${ROLES[p.role].name}`).join(' · '));
  const winners = room.players.filter((p) => (winner === 'fool' ? (extraIds || []).includes(p.id) : ROLES[p.role].team === winner)).map((p) => p.id);
  room.winnerIds = winners;
  fx(room, 'win', winners);
  fx(room, 'lose', room.players.filter((p) => !winners.includes(p.id)).map((p) => p.id));
  broadcast(room);
}

function backToLobby(room) {
  clearTimers(room);
  room.players = room.players.filter((p) => p.connected || p.isBot);
  room.players.forEach((p) => { p.alive = true; p.role = null; });
  room.phase = 'lobby'; room.day = 0; room.winner = null; room.endsAt = 0;
  if (!byId(room, room.hostId)) room.hostId = (room.players.find((p) => !p.isBot) || {}).id || null;
  sys(room, '🔄 Đã quay lại phòng chờ.');
  broadcast(room);
}

// ---------------- Hành động ----------------
function doAction(room, p, targetId, kind) {
  if (!p) return;
  const t = targetId ? byId(room, targetId) : null;
  const a = room.n;
  if (room.phase === 'night' && p.alive) {
    if (!t || !t.alive) return;
    if (isWolf(p)) {
      if (isWolf(t)) return;
      a.wolfVotes[p.id] = t.id;
      sendChat(room, { channel: 'wolves', from: '🐺', text: `${p.name} chọn cắn ${t.name}`, kind: 'wolf' });
    } else if (p.role === 'seer') {
      if (a.seer || t.id === p.id) return;
      a.seer = t.id;
      const res = { id: t.id, name: t.name, wolf: isWolf(t), day: room.day };
      p.seerResults.push(res);
      sendChat(room, { channel: 'private', to: p.id, from: '🔮', text: `${t.name} ${res.wolf ? 'LÀ MA SÓI! 🐺' : 'không phải Ma Sói ✅'}`, kind: res.wolf ? 'bad' : 'good' });
    } else if (p.role === 'doctor') {
      if (t.id === p.lastProtect) return;
      a.protect = t.id;
    } else return;
    broadcast(room);
    if (nightDone(room)) { clearTimers(room); room.timer = setTimeout(() => endNight(room), 1500); }
  } else if (room.phase === 'witch' && p.role === 'witch' && p.alive) {
    if (kind === 'heal' && p.potions.heal && a.victim) { p.potions.heal = false; a.witchHeal = true; }
    else if (kind === 'poison' && p.potions.poison && t && t.alive && t.id !== p.id) { p.potions.poison = false; a.witchPoison = t.id; }
    else if (kind === 'done') { clearTimers(room); return resolveNight(room); }
    broadcast(room);
  } else if (room.phase === 'vote' && p.alive) {
    if (kind === 'skip') room.votes[p.id] = 'skip';
    else if (t && t.alive && t.id !== p.id) room.votes[p.id] = t.id;
    else return;
    const name = kind === 'skip' ? 'bỏ qua' : t.name;
    sys(room, `🗳️ ${p.name} bỏ phiếu: ${name}`, 'vote');
    fx(room, 'click');
    broadcast(room);
    if (alive(room).every((x) => room.votes[x.id])) { clearTimers(room); room.timer = setTimeout(() => endVote(room), 1500); }
  } else if (room.phase === 'day' && p.alive && kind === 'skip') {
    if (room.skipVotes.includes(p.id)) return;
    room.skipVotes.push(p.id);
    broadcast(room);
    if (room.skipVotes.length > alive(room).length / 2) { clearTimers(room); startVote(room); }
  } else if (room.phase === 'hunter' && room.hunterId === p.id) {
    if (!t || !t.alive || t.id === p.id) return;
    const next = room.hunterNext; room.hunterId = null; clearTimers(room);
    sys(room, `🏹 Thợ Săn ${p.name} bắn ${t.name}!`, 'warn');
    fx(room, 'shot');
    killPlayers(room, [t.id], 'hunter', next, p.id);
  }
}

// ---------------- Bot ----------------
function scheduleBots(room) {
  const later = (fn, min = 2000, max = 7000) => room.botTimers.push(setTimeout(fn, (min + Math.random() * (max - min)) / SPEED));
  for (const b of room.players.filter((p) => p.isBot)) {
    const others = alive(room).filter((p) => p.id !== b.id);
    if (!others.length) continue;
    if (room.phase === 'night' && b.alive) {
      if (isWolf(b)) {
        const prey = others.filter((p) => !isWolf(p));
        later(() => { const v = Object.values(room.n.wolfVotes)[0]; doAction(room, b, v && Math.random() < 0.8 ? v : pick(prey).id); });
      } else if (['seer', 'doctor'].includes(b.role)) {
        later(() => { const opts = (b.role === 'doctor' ? alive(room) : others).filter((p) => p.id !== b.lastProtect); if (opts.length) doAction(room, b, pick(opts).id); });
      }
    } else if (room.phase === 'witch' && b.role === 'witch' && b.alive) {
      later(() => { if (Math.random() < 0.5) doAction(room, b, null, 'heal'); doAction(room, b, null, 'done'); });
    } else if (room.phase === 'day' && b.alive) {
      if (Math.random() < 0.6) later(() => sendChat(room, { channel: 'public', from: b.name, fromId: b.id, avatar: b.avatar, text: pick(BOT_LINES).replace('{p}', pick(others).name) }), 3000, 30000);
      later(() => doAction(room, b, null, 'skip'), 25000, 60000);
    } else if (room.phase === 'vote' && b.alive) {
      later(() => {
        const leading = tally(room.votes).top.filter((x) => x !== 'skip' && x !== b.id);
        const pool = others.filter((p) => !(isWolf(b) && isWolf(p)));
        const target = leading.length && Math.random() < 0.6 ? leading[0] : (pool.length ? pick(pool).id : null);
        target ? doAction(room, b, target) : doAction(room, b, null, 'skip');
      }, 3000, 20000);
    } else if (room.phase === 'hunter' && room.hunterId === b.id) {
      later(() => doAction(room, b, pick(others).id));
    }
  }
}

// ---------------- Socket ----------------
io.on('connection', (socket) => {
  socket.join('home');
  broadcastRoomList();
  let cur = null; // { room, player }

  const getCur = () => {
    if (!cur) return null;
    const room = rooms.get(cur.code);
    const player = room && byId(room, cur.playerId);
    return room && player ? { room, player } : null;
  };

  function enter(room, player) {
    cur = { code: room.code, playerId: player.id };
    player.socketId = socket.id; player.connected = true;
    const token = rid(16);
    tokens.set(token, cur);
    socket.leave('home');
    socket.emit('joined', { token, code: room.code, ice: ICE });
    broadcast(room);
  }

  socket.on('resume', (token) => {
    const t = tokens.get(token);
    const room = t && rooms.get(t.code);
    const player = room && byId(room, t.playerId);
    if (!player) return socket.emit('resumeFail');
    cur = t; player.socketId = socket.id; player.connected = true;
    socket.leave('home');
    socket.emit('joined', { token, code: room.code, ice: ICE });
    sys(room, `🔌 ${player.name} đã kết nối lại.`);
    broadcast(room);
  });

  socket.on('create', ({ name, avatar, isPublic }) => {
    name = clean(name, 16); if (!name) return socket.emit('err', 'Hãy nhập tên!');
    const room = createRoom(!!isPublic);
    const p = addPlayer(room, { name, avatar, socketId: socket.id });
    enter(room, p);
    sys(room, `🏠 ${name} đã tạo phòng ${room.code}. Mời bạn bè nhập mã này để vào!`);
  });

  socket.on('join', ({ name, avatar, code }) => {
    name = clean(name, 16); if (!name) return socket.emit('err', 'Hãy nhập tên!');
    const room = rooms.get(String(code || '').toUpperCase().trim());
    if (!room) return socket.emit('err', 'Không tìm thấy phòng!');
    if (room.phase !== 'lobby') return socket.emit('err', 'Phòng đang chơi, hãy chờ ván sau.');
    if (room.players.length >= MAX_PLAYERS) return socket.emit('err', 'Phòng đã đầy!');
    if (room.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) return socket.emit('err', 'Tên này đã có người dùng trong phòng.');
    const p = addPlayer(room, { name, avatar, socketId: socket.id });
    enter(room, p);
    sys(room, `👋 ${name} đã vào phòng.`);
    fx(room, 'join');
  });

  socket.on('addBot', () => {
    const c = getCur(); if (!c || c.room.hostId !== c.player.id || c.room.phase !== 'lobby') return;
    if (c.room.players.length >= MAX_PLAYERS) return;
    const used = c.room.players.map((p) => p.name);
    const free = BOT_NAMES.filter((n) => !used.includes('🤖' + n));
    const name = free.length ? pick(free) : pick(BOT_NAMES) + c.room.players.length;
    addPlayer(c.room, { name: '🤖' + name, isBot: true });
    broadcast(c.room);
  });

  socket.on('kick', (id) => {
    const c = getCur(); if (!c || c.room.hostId !== c.player.id || c.room.phase !== 'lobby' || id === c.player.id) return;
    const p = byId(c.room, id); if (!p) return;
    c.room.players = c.room.players.filter((x) => x.id !== id);
    if (p.socketId) io.to(p.socketId).emit('kicked');
    sys(c.room, `🚪 ${p.name} đã bị mời ra khỏi phòng.`);
    broadcast(c.room);
  });

  socket.on('start', () => {
    const c = getCur(); if (!c || c.room.hostId !== c.player.id || c.room.phase !== 'lobby') return;
    if (c.room.players.length < MIN_PLAYERS) return socket.emit('err', `Cần ít nhất ${MIN_PLAYERS} người chơi (có thể thêm bot).`);
    startGame(c.room);
  });

  socket.on('lobby', () => { const c = getCur(); if (c && c.room.hostId === c.player.id && c.room.phase === 'end') backToLobby(c.room); });

  socket.on('action', ({ target, kind } = {}) => { const c = getCur(); if (c) doAction(c.room, c.player, target, kind); });

  socket.on('chat', (msg) => {
    const c = getCur(); if (!c) return;
    const team = typeof msg === 'object' && msg && msg.team; // kênh nhóm (bầy sói)
    let text = clean(typeof msg === 'object' && msg ? msg.text : msg, 200); if (!text) return;
    const { room, player: p } = c;
    let channel = 'public';
    if (room.phase === 'lobby' || room.phase === 'end') channel = 'public';
    else if (!p.alive) channel = 'dead';
    else if (team && isWolf(p) && room.phase !== 'reveal') channel = 'wolves';
    else if (room.phase === 'night' || room.phase === 'witch') { if (!isWolf(p)) return socket.emit('err', 'Ban đêm bạn đang ngủ, không thể nói chuyện! 😴'); channel = 'wolves'; }
    else if (room.phase === 'reveal') return;
    sendChat(room, { channel, from: p.name, fromId: p.id, avatar: p.avatar, text });
  });

  // ---- Thoại: chuyển tiếp tín hiệu WebRTC giữa người chơi trong cùng phòng ----
  socket.on('rtc', ({ to, data } = {}) => {
    const c = getCur(); if (!c) return;
    const t = byId(c.room, to);
    if (t && t.socketId && !t.isBot) io.to(t.socketId).emit('rtc', { from: c.player.id, data });
  });
  socket.on('voice', ({ mic } = {}) => {
    const c = getCur(); if (!c) return;
    c.player.mic = !!mic; broadcast(c.room);
  });

  socket.on('leave', () => {
    const c = getCur(); if (!c) return;
    leaveRoom(c.room, c.player);
    cur = null; socket.join('home'); broadcastRoomList();
  });

  socket.on('disconnect', () => {
    const c = getCur(); if (!c) return;
    c.player.connected = false; c.player.socketId = null; c.player.mic = false;
    if (c.room.phase === 'lobby') {
      setTimeout(() => { if (!c.player.connected && c.room.phase === 'lobby') leaveRoom(c.room, c.player); }, 15000);
    } else sys(c.room, `📴 ${c.player.name} bị mất kết nối.`);
    broadcast(c.room);
  });
});

function leaveRoom(room, p) {
  if (room.phase === 'lobby' || room.phase === 'end') {
    room.players = room.players.filter((x) => x.id !== p.id);
  } else {
    p.connected = false; p.socketId = null;
    if (p.alive) { sys(room, `🚪 ${p.name} đã rời trận.`); killPlayers(room, [p.id], 'leave', () => {}); }
  }
  if (room.hostId === p.id) room.hostId = (room.players.find((x) => !x.isBot && x.connected) || {}).id || null;
  if (!room.players.some((x) => !x.isBot && x.connected)) { clearTimers(room); rooms.delete(room.code); broadcastRoomList(); return; }
  sys(room, `👋 ${p.name} đã rời phòng.`);
  broadcast(room);
}

server.listen(PORT, () => {
  console.log(`\n🌕 Đêm Trăng Ma Sói đang chạy!`);
  console.log(`   Máy này:        http://localhost:${PORT}`);
  for (const ifs of Object.values(os.networkInterfaces())) for (const i of ifs || []) if (i.family === 'IPv4' && !i.internal) console.log(`   Cùng mạng LAN:  http://${i.address}:${PORT}`);
});
