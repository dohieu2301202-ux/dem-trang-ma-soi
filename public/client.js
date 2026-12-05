// Đêm Trăng Ma Sói — client
const socket = io();
Voice.init(socket);
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let S = null;               // trạng thái từ server
let lastPhase = null;
let myAvatar = JSON.parse(localStorage.getItem('avatar') || 'null') || randomAvatar();
let lastTick = -1;
const seenCards = new Set(); // chỉ chạy hiệu ứng hiện ra cho người mới

// ---------- Chế độ xem: 3D 360° / góc nhìn thứ nhất / lưới ----------
let lastCards3d = null;
let viewMode = localStorage.getItem('viewMode') || 'orbit';
function applyView() {
  const has3d = !!window.Scene3D;
  const eff = has3d ? viewMode : 'grid'; // chưa tải xong 3D thì tạm hiện lưới
  document.body.classList.toggle('view-grid', eff === 'grid');
  document.querySelectorAll('.vbtn').forEach((b) => {
    b.classList.toggle('active', b.dataset.view === eff);
    if (b.dataset.view !== 'grid') b.disabled = !has3d;
  });
  if (has3d && eff !== 'grid') Scene3D.setMode(eff);
  const hint = { orbit: '🖱️ Kéo để xoay 360° · cuộn để phóng to · bấm vào người để chọn', fpv: '🖱️ Kéo để nhìn quanh · cuộn để phóng to · bấm vào người để chọn' }[eff] || '';
  const el = document.getElementById('viewHint'); if (el) el.textContent = hint;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('.vbtn'); if (!b || b.disabled) return;
  viewMode = b.dataset.view; localStorage.setItem('viewMode', viewMode);
  if (viewMode === 'fpv' && window.Scene3D && !Scene3D.hasSeat()) toast('Bạn chưa có chỗ ngồi — đang xem toàn cảnh.');
  applyView(); SFX.play('click');
});
window.addEventListener('scene3d-ready', () => { if (lastCards3d) Scene3D.update(lastCards3d); applyView(); });
setTimeout(applyView, 0);

// ---------- Bầu trời ----------
(function makeStars() {
  const box = $('#stars');
  for (let i = 0; i < 120; i++) {
    const s = document.createElement('i');
    s.style.left = Math.random() * 100 + '%'; s.style.top = Math.random() * 70 + '%';
    s.style.animationDelay = Math.random() * 4 + 's'; s.style.transform = `scale(${0.4 + Math.random()})`;
    box.appendChild(s);
  }
})();

// ---------- Màn hình chính ----------
$('#nameInput').value = localStorage.getItem('name') || '';
const params = new URLSearchParams(location.search);
if (params.get('room')) $('#codeInput').value = params.get('room').toUpperCase();
function drawMyAvatar() { $('#myAvatar').innerHTML = avatarSVG(myAvatar); localStorage.setItem('avatar', JSON.stringify(myAvatar)); }
drawMyAvatar();
$('#rollAvatar').onclick = () => { myAvatar = randomAvatar(); drawMyAvatar(); SFX.play('click'); };
const getName = () => { const n = $('#nameInput').value.trim(); localStorage.setItem('name', n); return n; };
$('#createPublic').onclick = () => socket.emit('create', { name: getName(), avatar: myAvatar, isPublic: true });
$('#createPrivate').onclick = () => socket.emit('create', { name: getName(), avatar: myAvatar, isPublic: false });
$('#joinBtn').onclick = () => socket.emit('join', { name: getName(), avatar: myAvatar, code: $('#codeInput').value });
$('#codeInput').onkeydown = (e) => e.key === 'Enter' && $('#joinBtn').click();
$('#howBtn').onclick = showRules;
// ---------- Mở khóa âm thanh trên điện thoại ----------
// iOS/Android chỉ cho phát tiếng sau một cú chạm thật; iOS còn tắt Web Audio khi gạt nút im lặng,
// nên phát kèm một <audio> im lặng lặp lại để chuyển phiên âm thanh sang chế độ "phát nhạc".
let silentEl = null;
function silentWav() {
  const sr = 8000, n = sr / 2, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
  const w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}
function unlockAudio() {
  // Khi đã dùng micro thì KHÔNG chuyển sang chế độ chỉ-phát nữa: iOS sẽ cắt micro
  if (!Voice.micUsed) {
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
    if (!silentEl) { silentEl = new Audio(silentWav()); silentEl.loop = true; silentEl.setAttribute('playsinline', ''); }
    if (silentEl.paused) silentEl.play().catch(() => {});
  }
  SFX.unlock(); Music.unlock(); Voice.resumeAudio();
}
document.addEventListener('voice-mic', () => { if (silentEl) { silentEl.pause(); silentEl.removeAttribute('src'); silentEl.load(); silentEl = null; } });
['pointerdown', 'touchend', 'click', 'keydown'].forEach((ev) => document.addEventListener(ev, unlockAudio, { capture: true, passive: true }));
document.addEventListener('visibilitychange', () => { if (!document.hidden) { SFX.unlock(); Music.unlock(); } });

// ---------- Nhạc nền ----------
const MOOD_OF = { lobby: 'lobby', reveal: 'night', night: 'night', witch: 'night', day: 'day', hunter: 'day', vote: 'vote', end: 'lobby' };
Music.mood('lobby');
function renderMusic() {
  document.querySelectorAll('.music-btn').forEach((b) => { b.classList.toggle('off', !Music.on); b.textContent = b.textContent.replace(/^🎵|^🔕/, Music.on ? '🎵' : '🔕'); });
  document.querySelectorAll('.music-vol').forEach((r) => { r.value = Music.volume; r.disabled = !Music.on; });
}
document.querySelectorAll('.music-btn').forEach((b) => (b.onclick = () => { const on = Music.toggle(); toast(on ? '🎵 Đã bật nhạc nền' : '🔕 Đã tắt nhạc nền'); renderMusic(); }));
document.querySelectorAll('.music-vol').forEach((r) => (r.oninput = () => { Music.setVolume(Number(r.value)); renderMusic(); }));
renderMusic();

socket.on('rooms', (list) => {
  $('#roomList').innerHTML = list.length ? list.map((r) => `<div class="room-item"><div><b>Phòng ${esc(r.code)}</b><div class="muted">Chủ phòng: ${esc(r.host)}</div></div><div class="room-count">👥 ${r.count}/${r.max || 25}</div><button class="btn small primary" data-code="${esc(r.code)}">Vào</button></div>`).join('') : '<div class="muted">Chưa có phòng công khai nào. Hãy tạo một phòng!</div>';
  $('#roomList').querySelectorAll('button').forEach((b) => (b.onclick = () => socket.emit('join', { name: getName(), avatar: myAvatar, code: b.dataset.code })));
});

// ---------- Kết nối ----------
socket.on('connect', () => { const t = sessionStorage.getItem('token'); if (t) socket.emit('resume', t); });
socket.on('resumeFail', () => sessionStorage.removeItem('token'));
socket.on('joined', ({ token, code, ice }) => {
  Voice.setIce(ice);
  sessionStorage.setItem('token', token);
  history.replaceState(null, '', '?room=' + code);
  $('#messages').innerHTML = '';
  show('game');
});
socket.on('err', toast);
socket.on('kicked', () => { toast('Bạn đã bị mời ra khỏi phòng.'); goHome(); });
socket.on('fx', (name) => {
  SFX.play(name);
  if (name === 'death') document.body.classList.add('shake'), setTimeout(() => document.body.classList.remove('shake'), 600);
});
socket.on('state', (st) => { S = st; Voice.sync(st); render(); detectFx(); });

// ---------- Hiệu ứng theo vai trò ----------
const FX_SOUND = { wolf: 'claw', poison: 'bubble', lynch: 'gavel', hunter: 'shot', fool: 'win', seer: 'magic', shield: 'shield', heal: 'heal', poisonMark: 'bubble', wolfMark: 'claw', vote: 'click' };
const FX_EMOJI = { wolf: '🐺', poison: '☠️', lynch: '⚖️', hunter: '🏹', fool: '🤡', seer: (w) => (w ? '🐺' : '✅'), shield: '🛡️', heal: '💚', poisonMark: '🧪', wolfMark: '🐾', vote: '🗳️', leave: '💨' };
function playFx(type, target, from, extra, quiet) {
  const in3d = window.Scene3D && !document.body.classList.contains('view-grid') && $('#game').classList.contains('active');
  if (in3d) Scene3D.effect(type, target, from, extra);
  else gridFx(type, target, extra);
  if (!quiet && FX_SOUND[type]) SFX.play(FX_SOUND[type]);
}
function gridFx(type, target, extra) {
  const card = document.querySelector(`.pcard[data-id="${target}"]`); if (!card) return;
  const r = card.getBoundingClientRect();
  const e = FX_EMOJI[type]; const d = document.createElement('div');
  d.className = 'fx-pop fx-' + type; d.textContent = typeof e === 'function' ? e(extra) : e;
  d.style.left = r.left + r.width / 2 + 'px'; d.style.top = r.top + r.height / 2 + 'px';
  document.body.appendChild(d); setTimeout(() => d.remove(), 1800);
}
function screenFx(type) { const d = document.createElement('div'); d.className = 'scr-fx scr-' + type; document.body.appendChild(d); setTimeout(() => d.remove(), 1800); }

// Hiệu ứng công khai: cách chết
socket.on('anim', (a) => {
  if (a.kind !== 'death') return;
  const delay = { wolf: 1500, poison: 1500, lynch: 200 }[a.cause] || 0;
  if (window.Scene3D) Scene3D.hold(a.target, delay + (a.cause === 'wolf' ? 950 : a.cause === 'hunter' ? 450 : 400));
  setTimeout(() => {
    playFx(a.cause || 'leave', a.target, a.from);
    if (['wolf', 'poison', 'lynch'].includes(a.cause)) screenFx(a.cause);
  }, delay);
});

// Hiệu ứng riêng tư: so sánh trạng thái mới với trạng thái trước
let prevFx = null;
function detectFx() {
  const m = me(); if (!S || !m) return;
  const key = S.phase + ':' + S.day;
  const cur = { key, wolfVotes: { ...(m.wolfVotes || {}) }, seerN: (m.seerResults || []).length, action: m.action, heal: !!m.witchHeal, votes: { ...(S.votes || {}) } };
  const p = prevFx; prevFx = cur;
  if (!p || p.key !== key) return;
  if (S.phase === 'night') {
    for (const [w, t] of Object.entries(cur.wolfVotes)) if (p.wolfVotes[w] !== t) playFx('wolfMark', t, w);
    if (m.role === 'doctor' && cur.action && cur.action !== p.action) playFx('shield', cur.action, m.id);
  }
  if (m.role === 'seer' && cur.seerN > p.seerN) { const r = m.seerResults[cur.seerN - 1]; playFx('seer', r.id, m.id, r.wolf); }
  if (S.phase === 'witch' && m.role === 'witch') {
    if (cur.heal && !p.heal && m.witchVictim) playFx('heal', m.witchVictim, m.id);
    if (cur.action && cur.action !== p.action) playFx('poisonMark', cur.action, m.id);
  }
  if (S.phase === 'vote') {
    for (const [v, t] of Object.entries(cur.votes)) if (t !== 'skip' && p.votes[v] !== t) playFx('vote', t, v, null, true);
  }
}
socket.on('chat', addMsg);

$('#leaveBtn').onclick = () => { if (confirm('Rời khỏi phòng?')) { socket.emit('leave'); goHome(); } };
$('#muteBtn').onclick = () => { const m = SFX.toggle(); $('#muteBtn').textContent = m ? '🔇' : '🔊'; };
$('#muteBtn').textContent = SFX.muted ? '🔇' : '🔊';

// ---------- Mic & loa ----------
function renderVoice() {
  const mb = $('#micBtn');
  mb.innerHTML = Voice.micOn ? '🎙️<span class="lbl"> Mic bật</span>' : '🎙️<span class="lbl"> Mic tắt</span>';
  mb.classList.toggle('on', Voice.micOn);
  $('#deafBtn').innerHTML = Voice.deaf ? '🔇<span class="lbl"> Loa tắt</span>' : '🎧<span class="lbl"> Loa bật</span>';
  $('#deafBtn').classList.toggle('off', Voice.deaf);
  const to = Voice.micOn ? Voice.targetLabel() : '';
  $('#voiceTo').textContent = to ? '🗣️ Nói với: ' + to : '';
  $('#voiceTo').classList.toggle('blocked', to.startsWith('Không ai'));
}
Voice.onChange = renderVoice;
$('#micBtn').onclick = async () => {
  SFX.unlock();
  const inApp = /FBAN|FBAV|FB_IAB|Instagram|Zalo|Line\/|TikTok|Messenger/i.test(navigator.userAgent);
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  if (inApp) return toast('Trình duyệt trong Zalo/Facebook/Messenger không cho dùng mic. Bấm ⋯ rồi chọn "Mở bằng Safari/Chrome" để nói chuyện.');
  if (!Voice.supported()) return toast(location.protocol !== 'https:' && location.hostname !== 'localhost' ? 'Trình duyệt chặn mic vì trang không dùng HTTPS.' : 'Trình duyệt này không hỗ trợ mic. Hãy mở bằng Safari hoặc Chrome.');
  try { const on = await Voice.toggleMic(); toast(on ? `🎙️ Đã bật mic — đang nói với: ${Voice.targetLabel()}` : '🔇 Đã tắt mic'); }
  catch (e) {
    console.warn('mic', e);
    const n = e && e.name;
    if (n === 'NotAllowedError') toast(ios ? 'Mic bị chặn. Vào Cài đặt › Safari › Micrô (hoặc nút "aA" trên thanh địa chỉ › Cài đặt trang web) và chọn Cho phép, rồi tải lại trang.' : 'Mic bị chặn: bấm biểu tượng ổ khóa cạnh địa chỉ web và cho phép Micro.');
    else if (n === 'NotFoundError') toast('Không tìm thấy micro trên máy.');
    else if (n === 'NotReadableError' || n === 'AbortError') toast('Micro đang bị ứng dụng khác dùng (cuộc gọi, ghi âm...). Tắt ứng dụng đó rồi thử lại.');
    else toast('Không mở được mic: ' + (n || e));
  }
  renderVoice();
};
$('#deafBtn').onclick = () => { const d = Voice.toggleDeaf(); toast(d ? '🔈 Đã tắt loa — bạn không nghe người khác' : '🎧 Đã bật loa'); renderVoice(); };
renderVoice();
$('#chatForm').onsubmit = (e) => { e.preventDefault(); const v = $('#chatInput').value.trim(); if (v) socket.emit('chat', { text: v, team: teamMode && Voice.teamAvailable() }); $('#chatInput').value = ''; };

// ---------- Kênh: Tất cả / Nhóm (dùng chung cho mic và chat) ----------
let teamMode = false;
document.querySelectorAll('.chan').forEach((b) => (b.onclick = () => {
  if (b.disabled) return toast('Chỉ Ma Sói mới có kênh nhóm riêng — vai dân làng là bí mật!');
  teamMode = b.dataset.team === '1';
  Voice.setTeam(teamMode); SFX.play('click');
  toast(teamMode ? '🔒 Mic & chat: chỉ bầy sói nghe thấy' : '📢 Mic & chat: mọi người nghe thấy');
  renderChatState(); renderVoice();
}));

function goHome() { Voice.stopAll(); sessionStorage.removeItem('token'); S = null; lastPhase = null; history.replaceState(null, '', location.pathname); show('home'); setSky('night'); SFX.ambient(null); Music.mood('lobby'); closeOverlay(); }
function show(id) { document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === id)); }
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show'), 3000); }
function setSky(k) { document.body.classList.toggle('night', k === 'night'); document.body.classList.toggle('day', k === 'day'); }

// ---------- Hiển thị ----------
const me = () => S && S.me;
const meP = () => S && S.players.find((p) => p.id === S.me?.id);
const R = (k) => S.roles[k] || { name: '?', icon: '❔' };

function phaseTitle() {
  const d = S.day;
  return {
    lobby: '🏠 Phòng chờ', reveal: '🎴 Nhận vai trò', night: `🌙 Đêm ${d}`, witch: `🧪 Đêm ${d} · Phù Thủy`,
    day: `☀️ Ngày ${d} · Thảo luận`, vote: `⚖️ Ngày ${d} · Bỏ phiếu`, hunter: '🏹 Thợ Săn', end: '🏁 Kết thúc',
  }[S.phase];
}

function render() {
  if (!S) return;
  const phase = S.phase;
  const night = ['night', 'witch', 'reveal', 'lobby'].includes(phase) || (phase === 'hunter' && false);
  setSky(night ? 'night' : 'day');
  if (phase !== lastPhase) onPhaseChange(phase);
  $('#phaseName').textContent = phaseTitle();
  const myRole = S.me?.role ? R(S.me.role) : null;
  $('#roomCode').innerHTML = `Mã phòng: <b>${esc(S.code)}</b> ${S.isPublic ? '· công khai' : '· riêng tư'}` + (myRole ? `<span id="roleChip" title="Vai của bạn">${myRole.icon} ${esc(myRole.name)}</span>` : '');
  renderPlayers();
  renderAction();
  renderRole();
  renderChatState();
}

function onPhaseChange(phase) {
  lastPhase = phase;
  Music.mood(MOOD_OF[phase] || 'lobby');
  if (phase === 'lobby') SFX.ambient(null);
  else if (['night', 'witch', 'reveal'].includes(phase)) SFX.ambient('night');
  else if (phase !== 'end') SFX.ambient('day');
  else SFX.ambient(null);
  if (phase === 'reveal' && me()?.role) showRoleReveal();
  else if (phase === 'end') showEnd();
  else if (phase !== 'reveal') closeOverlay();
  const banner = { night: '🌙 Màn đêm buông xuống', day: '☀️ Bình minh đã lên', vote: '⚖️ Giờ phán xử', witch: '🧪 Phù Thủy thức giấc', hunter: '🏹 Mũi tên cuối cùng' }[phase];
  if (banner) phaseBanner(banner);
}

function phaseBanner(text) {
  const b = document.createElement('div'); b.className = 'phase-banner'; b.textContent = text;
  document.body.appendChild(b); setTimeout(() => b.remove(), 2600);
}

// Người chơi có thể chọn ai?
function canTarget(p) {
  const m = me(), mp = meP();
  if (!m || !mp || !p.alive) return false;
  const role = m.role;
  if (S.phase === 'night' && mp.alive) {
    if (role === 'werewolf') return p.role !== 'werewolf';
    if (role === 'seer') return !m.action && p.id !== m.id;
    if (role === 'doctor') return p.id !== m.lastProtect;
  }
  if (S.phase === 'witch' && role === 'witch' && mp.alive) return m.potions.poison && !m.action && p.id !== m.id;
  if (S.phase === 'vote' && mp.alive) return p.id !== m.id;
  if (S.phase === 'hunter' && m.hunterTurn) return p.id !== m.id;
  return false;
}

function renderPlayers() {
  const m = me();
  const voteCounts = {};
  if (S.phase === 'vote') Object.values(S.votes || {}).forEach((t) => { voteCounts[t] = (voteCounts[t] || 0) + 1; });
  const wolfCounts = {};
  if (m?.wolfVotes) Object.values(m.wolfVotes).forEach((t) => { wolfCounts[t] = (wolfCounts[t] || 0) + 1; });
  const seer = {}; (m?.seerResults || []).forEach((r) => (seer[r.id] = r.wolf));
  const isHost = S.hostId === m?.id;

  $('#players').classList.toggle('many', S.players.length > 16);
  const cards3d = [];
  $('#players').innerHTML = S.players.map((p, i) => {
    const target = canTarget(p);
    const selected = m && m.action === p.id;
    const badges = [];
    if (p.isHost) badges.push('<span class="crown" title="Chủ phòng">👑</span>');
    if (p.mic) badges.push('<span class="micb" title="Đang bật mic">🎙️</span>');
    if (voteCounts[p.id]) badges.push(`<span class="vcount">🗳️ ${voteCounts[p.id]}</span>`);
    if (wolfCounts[p.id]) badges.push(`<span class="vcount wolfv">🐺 ${wolfCounts[p.id]}</span>`);
    if (p.id in seer && !p.role) badges.push(`<span class="seer-mark">${seer[p.id] ? '🐺' : '✅'}</span>`);
    if (S.phase === 'night' && m?.role === 'doctor' && m.action === p.id) badges.push('<span class="seer-mark">🛡️</span>');
    if (S.phase === 'witch' && m?.witchVictim === p.id) badges.push('<span class="seer-mark">🩸</span>');
    cards3d.push({ id: p.id, idx: i + 1, name: p.name, avatar: p.avatar, alive: p.alive, connected: p.connected, me: p.id === m?.id,
      wolf: p.role === 'werewolf', roleIcon: p.role ? R(p.role).icon : '', target, selected: !!selected,
      badges: badges.map((b) => b.replace(/<[^>]+>/g, '').trim()) });
    const roleTag = p.role ? `<div class="ptag" title="${esc(R(p.role).name)}">${R(p.role).icon} ${esc(R(p.role).name)}</div>` : '';
    const voted = S.phase === 'vote' && S.votes?.[p.id] ? `<div class="voted-for">→ ${esc(S.votes[p.id] === 'skip' ? 'bỏ qua' : (S.players.find((x) => x.id === S.votes[p.id]) || {}).name)}</div>` : '';
    const kick = isHost && S.phase === 'lobby' && p.id !== m.id ? `<button class="kick" data-kick="${p.id}" title="Mời ra">✕</button>` : '';
    return `<div class="pcard ${p.alive ? '' : 'dead'} ${target ? 'targetable' : ''} ${selected ? 'selected' : ''} ${p.id === m?.id ? 'me' : ''} ${p.connected ? '' : 'offline'} ${p.role === 'werewolf' ? 'wolf' : ''} ${seenCards.has(p.id) ? '' : 'fresh'}" data-id="${p.id}" style="animation-delay:${Math.min(i, 12) * 0.03}s">
      ${kick}<div class="badges">${badges.join('')}</div>
      <div class="avatar">${avatarSVG(p.avatar, { dead: !p.alive })}${!p.alive ? '<div class="tomb">🪦</div>' : ''}</div>
      <div class="pname">${i + 1}. ${esc(p.name)}${p.id === m?.id ? ' <small>(bạn)</small>' : ''}</div>${roleTag}${voted}
    </div>`;
  }).join('');
  S.players.forEach((p) => seenCards.add(p.id));
  lastCards3d = { players: cards3d, phase: S.phase, myId: m?.id };
  if (window.Scene3D) Scene3D.update(lastCards3d);
  $('#players').querySelectorAll('.pcard.targetable').forEach((el) => (el.onclick = () => act(el.dataset.id)));
  Voice.applySpeaking();
  $('#players').querySelectorAll('[data-kick]').forEach((b) => (b.onclick = (e) => { e.stopPropagation(); socket.emit('kick', b.dataset.kick); }));
}

// Danh sách chọn người (bỏ phiếu, sói cắn, tiên tri soi...): dễ bấm trên điện thoại hơn là chạm vào nhân vật 3D
function pickerHTML(m) {
  const vote = S.phase === 'vote';
  const list = S.players.map((p, i) => ({ p, i })).filter(({ p }) => canTarget(p));
  if (!list.length) return '';
  const counts = {};
  if (vote) Object.values(S.votes || {}).forEach((t) => (counts[t] = (counts[t] || 0) + 1));
  else if (m.wolfVotes) Object.values(m.wolfVotes).forEach((t) => (counts[t] = (counts[t] || 0) + 1));
  const mine = vote ? S.votes?.[m.id] : m.action;
  const seer = {}; (m.seerResults || []).forEach((r) => (seer[r.id] = r.wolf));
  const max = Math.max(0, ...Object.entries(counts).filter(([k]) => k !== 'skip').map(([, v]) => v));
  const items = list.map(({ p, i }) => {
    const c = counts[p.id] || 0;
    const voters = vote ? Object.entries(S.votes || {}).filter(([, t]) => t === p.id).map(([v]) => (S.players.find((x) => x.id === v) || {}).name).filter(Boolean) : [];
    return `<button class="pick ${mine === p.id ? 'on' : ''} ${c && c === max ? 'lead' : ''}" data-pick="${p.id}" title="${esc(voters.join(', '))}">
      <span class="pick-av">${avatarSVG(p.avatar)}</span><span class="pick-name">${i + 1}. ${esc(p.name)}</span>${p.id in seer ? `<span class="pick-mark">${seer[p.id] ? '🐺' : '✅'}</span>` : ''}${c ? `<span class="pick-n">${vote ? '🗳️' : '🐺'} ${c}</span>` : ''}</button>`;
  }).join('');
  const skip = vote ? `<button class="pick skip ${mine === 'skip' ? 'on' : ''}" data-pick="skip"><span class="pick-name">🤐 Bỏ phiếu trắng</span>${counts.skip ? `<span class="pick-n">${counts.skip}</span>` : ''}</button>` : '';
  return `<div class="picker">${items}${skip}</div>`;
}

function act(target, kind) { SFX.play('click'); socket.emit('action', { target, kind }); }

// Bấm chọn trong danh sách: danh sách vẽ lại mỗi khi có phiếu mới, nên ghi nhớ nút lúc chạm xuống
// để cú chạm không bị mất nếu nút bị thay giữa chừng.
let pickDown = null;
const doPick = (id) => (id === 'skip' ? act(null, 'skip') : act(id));
$('#actionBar').addEventListener('pointerdown', (e) => { const b = e.target.closest('[data-pick]'); pickDown = b ? { id: b.dataset.pick, x: e.clientX, y: e.clientY } : null; });
$('#actionBar').addEventListener('pointerup', (e) => {
  const d = pickDown; pickDown = null;
  if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 12) return;
  const b = e.target.closest('[data-pick]');
  if (!b || !b.isConnected || b.dataset.pick === d.id) doPick(d.id);
});

function renderAction() {
  const m = me(), mp = meP(), bar = $('#actionBar');
  if (!m) return;
  const role = m.role, aliveMe = mp?.alive;
  const name = (id) => esc((S.players.find((p) => p.id === id) || {}).name || '?');
  let h = '';
  switch (S.phase) {
    case 'lobby': {
      const n = S.players.length;
      const cnt = {}; S.roleList.forEach((r) => (cnt[r] = (cnt[r] || 0) + 1));
      const chips = Object.entries(cnt).map(([r, k]) => `<span class="chip">${R(r).icon} ${esc(R(r).name)}${k > 1 ? ` <b>×${k}</b>` : ''}</span>`).join('');
      const link = `${location.origin}/?room=${S.code}`;
      h = `<div class="hint">👥 ${n}/${S.maxPlayers} người chơi · cần ít nhất 4. Vai trò dự kiến:</div><div class="chips">${chips}</div>
        <div class="row center"><button class="btn small ghost" id="copyLink">🔗 Sao chép link mời</button>`;
      if (S.hostId === m.id) h += `<button class="btn small" id="addBot">🤖 Thêm bot</button><button class="btn primary" id="startBtn" ${n < 4 ? 'disabled' : ''}>▶ Bắt đầu (${n})</button>`;
      else h += `<span class="muted">Đang chờ chủ phòng bắt đầu...</span>`;
      h += '</div>';
      bar.innerHTML = h; bar._html = null;
      $('#copyLink').onclick = () => { navigator.clipboard?.writeText(link); toast('Đã sao chép: ' + link); };
      if ($('#addBot')) $('#addBot').onclick = () => socket.emit('addBot');
      if ($('#startBtn')) $('#startBtn').onclick = () => socket.emit('start');
      return;
    }
    case 'reveal': h = `<div class="hint big">🎴 Hãy ghi nhớ vai trò của bạn...</div>`; break;
    case 'night':
      if (!aliveMe) h = `<div class="hint">👻 Bạn đã chết — hãy quan sát trong im lặng.</div>`;
      else if (role === 'werewolf') h = `<div class="hint wolfy">🐺 Chọn con mồi đêm nay. Bàn bạc với bầy ở khung chat.${m.action ? ` Bạn chọn: <b>${name(m.action)}</b>` : ''}</div>`;
      else if (role === 'seer') h = `<div class="hint">🔮 ${m.action ? `Bạn đã soi <b>${name(m.action)}</b>. Xem kết quả ở khung chat.` : 'Chọn một người để soi danh tính.'}</div>`;
      else if (role === 'doctor') h = `<div class="hint">💉 ${m.action ? `Bạn bảo vệ <b>${name(m.action)}</b> đêm nay.` : 'Chọn một người để bảo vệ khỏi sói.'}</div>`;
      else h = `<div class="hint">😴 Bạn đang ngủ say... Hãy cầu nguyện mình còn sống tới sáng.</div>`;
      break;
    case 'witch':
      if (role === 'witch' && aliveMe) {
        h = `<div class="hint">🧪 ${m.witchVictim ? `Đêm nay sói đã cắn <b>${name(m.witchVictim)}</b>.` : 'Đêm nay sói không cắn ai.'} ${m.witchHeal ? '— bạn đã cứu ✨' : ''} ${m.action ? `— bạn đầu độc <b>${name(m.action)}</b> ☠️` : ''}</div><div class="row center">`;
        if (m.potions.heal && m.witchVictim && !m.witchHeal) h += `<button class="btn good" id="healBtn">💚 Dùng bình cứu</button>`;
        if (m.potions.poison && !m.action) h += `<span class="muted">☠️ Bấm vào một người để đầu độc</span>`;
        h += `<button class="btn" id="witchDone">✔ Xong</button></div>`;
      } else h = `<div class="hint">🧪 Phù Thủy đang khuấy nồi thuốc...</div>`;
      break;
    case 'day': {
      const al = S.players.filter((p) => p.alive).length;
      h = `<div class="hint">☀️ Hãy thảo luận xem ai là Ma Sói!</div>`;
      if (aliveMe) h += `<div class="row center"><button class="btn small ${S.skipVotes.includes(m.id) ? 'disabled' : ''}" id="skipDay">⏩ Bỏ phiếu sớm (${S.skipVotes.length}/${Math.floor(al / 2) + 1})</button></div>`;
      break;
    }
    case 'vote':
      if (aliveMe) h = `<div class="hint">⚖️ Bạn nghi ai là <b>Ma Sói</b>? Chọn một người để treo cổ — đổi được trước khi hết giờ.</div>`;
      else h = `<div class="hint">👻 Bạn đã chết — chỉ có thể theo dõi cuộc bỏ phiếu.</div>`;
      break;
    case 'hunter':
      h = m.hunterTurn ? `<div class="hint wolfy">🏹 Bạn đã chết! Chọn một người để bắn mang theo.</div>` : `<div class="hint">🏹 ${name(S.hunterId)} đang nhắm bắn...</div>`;
      break;
    case 'end': {
      const t = { village: '🏡 Dân Làng thắng!', wolves: '🐺 Ma Sói thắng!', fool: '🤡 Kẻ Ngốc thắng!' }[S.winner];
      h = `<div class="hint big">${t}</div><div class="row center">${S.hostId === m.id ? '<button class="btn primary" id="againBtn">🔄 Về phòng chờ & chơi lại</button>' : '<span class="muted">Chờ chủ phòng mở ván mới...</span>'}</div>`;
      break;
    }
  }
  h += pickerHTML(m);
  if (bar._html === h) return; // không đổi gì: giữ nguyên để không làm mất cú chạm
  bar._html = h;
  bar.innerHTML = h;
  const on = (id, fn) => $(id) && ($(id).onclick = fn);
  on('#healBtn', () => { act(null, 'heal'); SFX.play('magic'); });
  on('#witchDone', () => act(null, 'done'));
  on('#skipDay', () => act(null, 'skip'));
  on('#againBtn', () => socket.emit('lobby'));
}

// ---------- Điện thoại: ngăn kéo chat ----------
let unread = 0;
function openSheet() { document.body.classList.add('sheet-open'); unread = 0; $('#chatBadge').textContent = ''; const b = $('#messages'); b.scrollTop = b.scrollHeight; }
function closeSheet() { document.body.classList.remove('sheet-open'); $('#chatInput').blur(); }
$('#chatFab').onclick = openSheet;
document.addEventListener('click', (e) => { if (e.target.closest('#roleChip')) openSheet(); });
$('#sheetClose').onclick = closeSheet;
$('#board').addEventListener('pointerdown', () => document.body.classList.contains('sheet-open') && closeSheet());

function renderRole() {
  const m = me(), card = $('#roleCard');
  if (!m?.role) { card.classList.add('hidden'); return; }
  const r = R(m.role);
  let extra = '';
  if (m.role === 'witch') extra = `<div class="potions">💚 Bình cứu: ${m.potions.heal ? 'còn' : 'hết'} · ☠️ Bình độc: ${m.potions.poison ? 'còn' : 'hết'}</div>`;
  if (m.role === 'seer' && m.seerResults.length) extra = `<div class="potions">${m.seerResults.map((x) => `${esc(x.name)}: ${x.wolf ? '🐺' : '✅'}`).join(' · ')}</div>`;
  card.className = `role-card team-${r.team}`;
  card.innerHTML = `<div class="ricon">${r.icon}</div><div><div class="rname">${esc(r.name)} ${m.alive ? '' : '<small>(đã chết)</small>'}</div><div class="rdesc">${esc(r.desc)}</div>${extra}</div>`;
}

function renderChatState() {
  const m = me(), mp = meP();
  let label = '💬 Trò chuyện', dis = false, ph = 'Nhập tin nhắn...';
  if (!['lobby', 'end'].includes(S.phase) && mp) {
    if (!mp.alive) { label = '👻 Kênh người chết'; ph = 'Chỉ người chết nghe thấy bạn...'; }
    else if (['night', 'witch'].includes(S.phase)) { if (m.role === 'werewolf') { label = '🐺 Kênh Ma Sói'; ph = 'Thì thầm với bầy sói...'; } else { label = '😴 Đang ngủ'; dis = true; ph = 'Ban đêm không thể nói chuyện'; } }
    else if (S.phase === 'reveal') { dis = true; }
  }
  const canTeam = Voice.teamAvailable();
  if (!canTeam && teamMode) { teamMode = false; Voice.setTeam(false); }
  const tb = $('#teamBtn');
  tb.textContent = mp && !mp.alive && !['lobby', 'end'].includes(S.phase) ? '👻 Nhóm' : '🐺 Bầy sói';
  tb.classList.toggle('locked', !canTeam);
  tb.disabled = !canTeam;
  tb.title = canTeam ? 'Chỉ bầy sói (và người chết) nghe thấy' : 'Chỉ Ma Sói mới có kênh nhóm riêng';
  document.querySelectorAll('.chan').forEach((b) => b.classList.toggle('active', (b.dataset.team === '1') === teamMode));
  if (teamMode && canTeam && !['night', 'witch'].includes(S.phase)) { label = '🔒 Kênh bầy sói'; ph = 'Thì thầm riêng với bầy sói...'; }
  $('#chatLabel').textContent = label;
  $('#chatInput').disabled = dis; $('#chatInput').placeholder = ph;
}

function addMsg(msg) {
  const box = $('#messages');
  const div = document.createElement('div');
  if (msg.channel === 'system') {
    div.className = 'msg sys ' + (msg.kind || '');
    div.textContent = msg.text;
  } else {
    const tag = { wolves: '<span class="ctag wolf">SÓI</span>', dead: '<span class="ctag dead">MA</span>', private: '<span class="ctag priv">RIÊNG</span>' }[msg.channel] || '';
    const av = msg.avatar ? `<div class="mav">${avatarSVG(msg.avatar)}</div>` : `<div class="mav icon">${esc(msg.from)}</div>`;
    div.className = `msg ${msg.channel} ${msg.kind || ''} ${msg.fromId && msg.fromId === S?.me?.id ? 'mine' : ''}`;
    div.innerHTML = `${av}<div class="mbody">${tag}${msg.avatar ? `<b>${esc(msg.from)}</b>` : ''}<div>${esc(msg.text)}</div></div>`;
    if (msg.channel === 'private' || msg.kind === 'wolf') SFX.play('magic');
  }
  box.appendChild(div);
  while (box.children.length > 250) box.firstChild.remove();
  box.scrollTop = box.scrollHeight;
  if (msg.channel !== 'system' && !document.body.classList.contains('sheet-open')) { unread++; $('#chatBadge').textContent = unread > 99 ? '99+' : unread; }
}

// ---------- Đồng hồ ----------
setInterval(() => {
  if (!S || !S.endsAt) { $('#timer').style.visibility = 'hidden'; return; }
  $('#timer').style.visibility = 'visible';
  const left = Math.max(0, (S.endsAt - Date.now()) / 1000);
  const total = { night: 35, witch: 15, day: 70, vote: 30, hunter: 15, reveal: 6 }[S.phase] || 30;
  const sec = Math.ceil(left);
  $('#timerText').textContent = sec;
  const C = 2 * Math.PI * 17;
  const arc = $('#timerArc');
  arc.style.strokeDasharray = C; arc.style.strokeDashoffset = C * (1 - Math.min(1, left / total));
  $('#timer').classList.toggle('urgent', sec <= 5);
  if (sec <= 5 && sec > 0 && sec !== lastTick) { lastTick = sec; SFX.play('tick'); }
}, 200);

// ---------- Lớp phủ ----------
function openOverlay(html, cls = '') { const o = $('#overlay'); o.className = cls; o.innerHTML = html; }
function closeOverlay() { $('#overlay').className = 'hidden'; $('#overlay').innerHTML = ''; }

function showRoleReveal() {
  const r = R(me().role);
  const mates = S.players.filter((p) => p.role === 'werewolf' && p.id !== me().id).map((p) => esc(p.name));
  openOverlay(`<div class="reveal-wrap"><div class="flip"><div class="face back">🌕</div><div class="face front team-${r.team}">
    <div class="big-icon">${r.icon}</div><h2>${esc(r.name)}</h2><p>${esc(r.desc)}</p>
    ${mates.length ? `<p class="mates">🐺 Đồng bọn: ${mates.join(', ')}</p>` : ''}
  </div></div><div class="muted">Phe: ${r.team === 'wolves' ? 'Ma Sói' : r.team === 'solo' ? 'Một mình' : 'Dân Làng'}</div></div>`, 'show');
  SFX.play('reveal');
  setTimeout(() => $('.flip')?.classList.add('flipped'), 400);
}

function showEnd() {
  const t = { village: ['🏡', 'Dân Làng chiến thắng!'], wolves: ['🐺', 'Ma Sói chiến thắng!'], fool: ['🤡', 'Kẻ Ngốc chiến thắng!'] }[S.winner];
  const list = S.players.map((p) => `<div class="end-p ${p.alive ? '' : 'dead'}"><div class="avatar">${avatarSVG(p.avatar, { dead: !p.alive })}</div><div>${esc(p.name)}</div><small>${R(p.role).icon} ${esc(R(p.role).name)}</small></div>`).join('');
  openOverlay(`<div class="end-box"><div class="end-icon">${t[0]}</div><h2>${t[1]}</h2><div class="end-grid">${list}</div><button class="btn" id="closeEnd">Đóng</button></div>`, 'show');
  confetti(S.winner);
  $('#closeEnd').onclick = closeOverlay;
}

function confetti(w) {
  const colors = w === 'wolves' ? ['#c0392b', '#8e44ad', '#2c3e50'] : ['#f1c40f', '#2ecc71', '#3498db', '#e67e22'];
  for (let i = 0; i < 80; i++) {
    const c = document.createElement('i'); c.className = 'confetti';
    c.style.left = Math.random() * 100 + 'vw'; c.style.background = colors[i % colors.length];
    c.style.animationDuration = 2 + Math.random() * 2 + 's'; c.style.animationDelay = Math.random() * 0.8 + 's';
    document.body.appendChild(c); setTimeout(() => c.remove(), 5000);
  }
}

function showRules() {
  fetchRoles().then((roles) => {
    const rl = Object.values(roles).map((r) => `<div class="rule-role team-${r.team}"><span>${r.icon}</span><div><b>${esc(r.name)}</b><div>${esc(r.desc)}</div></div></div>`).join('');
    openOverlay(`<div class="rules"><h2>📜 Luật chơi</h2>
      <p>Mỗi người nhận một vai trò bí mật. Trò chơi xen kẽ <b>Đêm</b> và <b>Ngày</b>:</p>
      <ul><li>🌙 <b>Đêm:</b> Ma Sói chọn người để cắn; các vai đặc biệt dùng năng lực.</li>
      <li>☀️ <b>Ngày:</b> Công bố người chết, cả làng thảo luận rồi <b>bỏ phiếu</b> treo cổ một người.</li>
      <li>🏆 <b>Dân làng</b> thắng khi diệt hết sói. <b>Ma Sói</b> thắng khi số sói ≥ số người còn lại.</li>
      <li>👻 Người chết vẫn xem được trận đấu và chat với nhau.</li></ul>
      <h3>Vai trò</h3><div class="rule-roles">${rl}</div>
      <button class="btn primary" id="closeRules">Đã hiểu!</button></div>`, 'show');
    $('#closeRules').onclick = closeOverlay;
  });
}
function fetchRoles() {
  if (S) return Promise.resolve(S.roles);
  return Promise.resolve({
    villager: { name: 'Dân Làng', team: 'village', icon: '👨‍🌾', desc: 'Không có năng lực đặc biệt. Tìm và treo cổ Ma Sói.' },
    werewolf: { name: 'Ma Sói', team: 'wolves', icon: '🐺', desc: 'Mỗi đêm cùng bầy cắn một người.' },
    seer: { name: 'Tiên Tri', team: 'village', icon: '🔮', desc: 'Mỗi đêm soi một người xem có phải sói không.' },
    doctor: { name: 'Bác Sĩ', team: 'village', icon: '💉', desc: 'Mỗi đêm bảo vệ một người (không trùng 2 đêm liền).' },
    witch: { name: 'Phù Thủy', team: 'village', icon: '🧪', desc: '1 bình cứu + 1 bình độc, mỗi bình dùng 1 lần.' },
    hunter: { name: 'Thợ Săn', team: 'village', icon: '🏹', desc: 'Khi chết được bắn mang theo một người.' },
    fool: { name: 'Kẻ Ngốc', team: 'solo', icon: '🤡', desc: 'Thắng một mình nếu bị treo cổ.' },
  });
}
