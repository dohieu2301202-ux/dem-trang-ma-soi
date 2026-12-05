// Thoại nhóm WebRTC (mạng lưới ngang hàng, server chỉ chuyển tiếp tín hiệu)
// Luật nghe/nói giống game: ban đêm chỉ bầy sói nói với nhau, người chết nói với người chết,
// người chết nghe được tất cả; ban ngày / phòng chờ ai cũng nói được.
const Voice = (() => {
  let sock = null, ice = [], myId = null, S = null;
  let micStream = null, micTrack = null, micOn = false, deaf = localStorage.getItem('deaf') === '1';
  const peers = new Map(); // id -> { pc, sender, audio, stream, queue, level }
  let actx = null, myAnalyser = null;
  const speaking = new Set();
  let onChange = () => {};
  let team = false; // true = chỉ nói với nhóm (bầy sói)

  const supported = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.RTCPeerConnection);

  // ---- Luật: giọng của a có tới được b không? ----
  function canTalk(a, b) {
    if (!S || !a || !b) return false;
    const ph = S.phase;
    if (ph === 'lobby' || ph === 'end') return true;
    if (!b.alive) return true;                 // người chết nghe tất cả
    if (!a.alive) return false;                // người chết không nói được với người sống
    if (ph === 'reveal') return false;
    if (ph === 'night' || ph === 'witch') return a.role === 'werewolf' && b.role === 'werewolf';
    return true;                               // ngày, bỏ phiếu, thợ săn
  }
  // Kênh nhóm: chỉ Ma Sói còn sống mới có nhóm riêng (vai dân làng là bí mật)
  const teamOK = (me) => !!me && me.alive && me.role === 'werewolf' && S && !['lobby', 'end', 'reveal'].includes(S.phase);
  const canTalkTeam = (b) => !!b && (!b.alive || b.role === 'werewolf');
  const meP = () => S && S.players.find((p) => p.id === myId);
  // Mình (theo thông tin mình biết) — vai của người khác có thể bị ẩn, nên dùng role của chính mình
  const self = () => { const p = meP(); return p ? { ...p, role: S.me.role } : null; };

  function targetLabel() {
    const me = self(); if (!me || !S) return '';
    const ph = S.phase;
    if (ph === 'lobby' || ph === 'end') return 'Cả phòng';
    if (!me.alive) return 'Người chết';
    if (ph === 'reveal') return 'Không ai';
    if (ph === 'night' || ph === 'witch') return me.role === 'werewolf' ? 'Bầy sói' : 'Không ai (đang ngủ)';
    if (team && teamOK(me)) return 'Bầy sói 🔒';
    return 'Cả làng';
  }

  function send(to, data) { sock.emit('rtc', { to, data }); }

  function newPeer(id) {
    const pc = new RTCPeerConnection({ iceServers: ice });
    const peer = { pc, sender: null, audio: null, stream: null, queue: [], level: 0, analyser: null };
    peers.set(id, peer);
    pc.onicecandidate = (e) => e.candidate && send(id, { candidate: e.candidate });
    pc.ontrack = (e) => {
      const stream = e.streams[0] || new MediaStream([e.track]);
      peer.stream = stream;
      if (!peer.audio) { peer.audio = new Audio(); peer.audio.autoplay = true; peer.audio.playsInline = true; }
      peer.audio.srcObject = stream;
      peer.audio.play().catch(() => {});
      try { ensureCtx(); const src = actx.createMediaStreamSource(stream); peer.analyser = actx.createAnalyser(); peer.analyser.fftSize = 512; src.connect(peer.analyser); } catch (err) {}
      route();
    };
    pc.onconnectionstatechange = () => {
      if (['failed', 'closed'].includes(pc.connectionState)) { closePeer(id); setTimeout(() => S && sync(S), 1500); }
    };
    return peer;
  }

  function closePeer(id) {
    const p = peers.get(id); if (!p) return;
    try { p.pc.close(); } catch (e) {}
    if (p.audio) { p.audio.srcObject = null; }
    peers.delete(id); speaking.delete(id);
  }

  async function call(id) {
    const peer = newPeer(id);
    const tr = peer.pc.addTransceiver('audio', { direction: 'sendrecv' });
    peer.sender = tr.sender;
    route();
    const offer = await peer.pc.createOffer();
    await peer.pc.setLocalDescription(offer);
    send(id, { sdp: peer.pc.localDescription });
  }

  async function onSignal({ from, data }) {
    let peer = peers.get(from);
    try {
      if (data.sdp) {
        if (data.sdp.type === 'offer') {
          if (peer && peer.pc.remoteDescription) { closePeer(from); peer = null; } // bên kia kết nối lại
          if (!peer) peer = newPeer(from);
          await peer.pc.setRemoteDescription(data.sdp);
          const tr = peer.pc.getTransceivers()[0];
          if (tr) { tr.direction = 'sendrecv'; peer.sender = tr.sender; }
          route();
          const ans = await peer.pc.createAnswer();
          await peer.pc.setLocalDescription(ans);
          send(from, { sdp: peer.pc.localDescription });
        } else if (peer) {
          await peer.pc.setRemoteDescription(data.sdp);
        }
        for (const c of peer.queue.splice(0)) await peer.pc.addIceCandidate(c).catch(() => {});
      } else if (data.candidate && peer) {
        if (peer.pc.remoteDescription) await peer.pc.addIceCandidate(data.candidate).catch(() => {});
        else peer.queue.push(data.candidate);
      }
    } catch (e) { console.warn('rtc', e); }
  }

  // Đồng bộ kết nối với danh sách người chơi thật đang online
  function sync(state) {
    S = state;
    if (!supported() || !S || !S.me) return;
    myId = S.me.id;
    const want = new Set(S.players.filter((p) => !p.isBot && p.connected && p.id !== myId).map((p) => p.id));
    for (const id of [...peers.keys()]) if (!want.has(id)) closePeer(id);
    for (const id of want) if (!peers.has(id) && myId < id) call(id); // id nhỏ hơn gọi trước
    route();
  }

  // Bật/tắt đường gửi & nhận theo luật hiện tại
  function route() {
    if (!S) return;
    const me = self();
    for (const [id, peer] of peers) {
      const other = S.players.find((p) => p.id === id);
      if (peer.sender) {
        const allow = micOn && micTrack && (team && teamOK(me) ? canTalkTeam(other) : canTalk(me, other));
        const want = allow ? micTrack : null;
        if (peer.sender.track !== want) peer.sender.replaceTrack(want).catch(() => {});
      }
      if (peer.audio) peer.audio.muted = deaf || !(other && (other.alive || !me || !me.alive || S.phase === 'end' || S.phase === 'lobby'));
    }
    onChange();
  }

  function ensureCtx() { if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)(); if (actx.state !== 'running') actx.resume().catch(() => {}); }

  // iPhone: phải để phiên âm thanh ở chế độ "thu + phát", nếu không iOS cắt micro (dù đã cho phép)
  function setSession(type) { try { if (navigator.audioSession) navigator.audioSession.type = type; } catch (e) {} }
  // Phát lại tiếng người khác (iOS chặn tự phát nếu không nằm trong một cú chạm)
  function resumeAudio() {
    ensureCtx();
    for (const p of peers.values()) if (p.audio && p.audio.srcObject && p.audio.paused) p.audio.play().catch(() => {});
  }

  async function toggleMic() {
    if (!supported()) throw new Error('insecure');
    const dead = micTrack && micTrack.readyState === 'ended'; // iOS có thể ngắt micro khi chuyển app / có cuộc gọi
    if (!micStream || dead) {
      if (micStream) micStream.getTracks().forEach((t) => t.stop());
      micStream = null; micTrack = null; myAnalyser = null;
      setSession('play-and-record');
      document.dispatchEvent(new Event('voice-mic'));
      ensureCtx(); // tạo/mở AudioContext ngay trong cú chạm, trước khi chờ quyền micro
      micStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      micTrack = micStream.getAudioTracks()[0];
      micTrack.onended = () => { micOn = false; sock && sock.emit('voice', { mic: false }); route(); };
      try { const src = actx.createMediaStreamSource(micStream); myAnalyser = actx.createAnalyser(); myAnalyser.fftSize = 512; src.connect(myAnalyser); } catch (e) {}
      micOn = false;
    }
    micOn = !micOn;
    micTrack.enabled = micOn;
    sock.emit('voice', { mic: micOn });
    route();
    resumeAudio();
    return micOn;
  }
  function toggleDeaf() { deaf = !deaf; localStorage.setItem('deaf', deaf ? '1' : '0'); route(); return deaf; }

  function stopAll() {
    for (const id of [...peers.keys()]) closePeer(id);
    if (micStream) micStream.getTracks().forEach((t) => t.stop());
    micStream = null; micTrack = null; micOn = false; myAnalyser = null; S = null;
    onChange();
  }

  // Đo âm lượng để hiển thị ai đang nói
  const buf = new Uint8Array(512);
  function level(an) { an.getByteTimeDomainData(buf); let s = 0; for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; s += v * v; } return Math.sqrt(s / buf.length); }
  setInterval(() => {
    const before = [...speaking].join();
    speaking.clear();
    if (myAnalyser && micOn && level(myAnalyser) > 0.03) speaking.add(myId);
    for (const [id, p] of peers) if (p.analyser && p.audio && !p.audio.muted && level(p.analyser) > 0.03) speaking.add(id);
    if ([...speaking].join() !== before) applySpeaking();
  }, 150);
  function applySpeaking() {
    if (window.Scene3D) window.Scene3D.setSpeaking(speaking);
    document.querySelectorAll('.pcard').forEach((el) => el.classList.toggle('speaking', speaking.has(el.dataset.id)));
  }

  return {
    init(socket) { sock = socket; socket.on('rtc', onSignal); },
    setIce(list) { if (list && list.length) ice = list; },
    setTeam(v) { team = !!v; route(); }, teamAvailable: () => teamOK(self()),
    sync, toggleMic, toggleDeaf, stopAll, applySpeaking, targetLabel, supported, resumeAudio,
    get micUsed() { return !!micStream; },
    get peerStates() { return Object.fromEntries([...peers].map(([id, p]) => [id, p.pc.connectionState + (p.sender ? '/tx:' + !!p.sender.track : '')])); },
    get micOn() { return micOn; }, get deaf() { return deaf; },
    set onChange(f) { onChange = f; },
  };
})();
