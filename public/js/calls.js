/* ==========================================================================
   Mamali Messenger — voice & video calls (WebRTC P2P, signalling over WS)
   ========================================================================== */
import { el, fillAvatar, ICONS, toast } from './ui.js';

const ICE_SERVERS = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];

/**
 * deps: { root: HTMLElement, getMe(), getChat(chatId), isOnline(userId), sendWS(payload) }
 */
export function createCallManager({ root, getMe, getChat, isOnline, sendWS }) {
  let call = null;

  // ----- overlay -----
  const remoteVideo = el('video', { class: 'call-remote', autoplay: true, playsinline: true });
  const localVideo = el('video', { class: 'call-local', autoplay: true, playsinline: true, muted: true });
  const avatar = el('span', { class: 'call-avatar' });
  const nameEl = el('strong', { class: 'call-name' });
  const statusEl = el('small', { class: 'call-status' });
  const timerEl = el('small', { class: 'call-timer hidden' });

  const btnMic = el('button', { type: 'button', class: 'call-btn', title: 'قطع/وصل میکروفون', 'aria-label': 'قطع یا وصل میکروفون', html: ICONS.mic });
  const btnCam = el('button', { type: 'button', class: 'call-btn', title: 'قطع/وصل دوربین', 'aria-label': 'قطع یا وصل دوربین', html: ICONS.video });
  const btnAccept = el('button', { type: 'button', class: 'call-btn accept', title: 'پاسخ', 'aria-label': 'پاسخ به تماس', html: ICONS.phone });
  const btnDecline = el('button', { type: 'button', class: 'call-btn decline', title: 'رد تماس', 'aria-label': 'رد تماس', html: ICONS.phoneOff });
  const btnHang = el('button', { type: 'button', class: 'call-btn decline', title: 'پایان تماس', 'aria-label': 'پایان تماس', html: ICONS.phoneOff });

  const controls = el('div', { class: 'call-controls' }, btnMic, btnCam, btnAccept, btnDecline, btnHang);
  const overlay = el(
    'div',
    { class: 'call-overlay hidden', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'تماس' },
    el('div', { class: 'call-stage' }, remoteVideo, localVideo),
    el('div', { class: 'call-top' }, el('div', { class: 'call-peer' }, avatar, el('div', { class: 'call-peer-text' }, nameEl, statusEl, timerEl))),
    controls
  );
  root.append(overlay);

  const iceConfig = () => ({ iceServers: ICE_SERVERS });

  function fmtDuration(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function startTimer() {
    if (!call || call.timer) return;
    call.startedAt = call.startedAt || Date.now();
    timerEl.classList.remove('hidden');
    const tick = () => {
      if (!call) return;
      const sec = Math.floor((Date.now() - call.startedAt) / 1000);
      timerEl.textContent = fmtDuration(sec).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
    };
    tick();
    call.timer = setInterval(tick, 1000);
  }

  function setStatus(text) {
    statusEl.textContent = text;
  }

  function updateButtons() {
    if (!call) {
      overlay.classList.add('hidden');
      return;
    }
    overlay.classList.remove('hidden');
    const incoming = call.state === 'incoming';
    const hasMedia = Boolean(call.localStream);
    btnAccept.classList.toggle('hidden', !incoming);
    btnDecline.classList.toggle('hidden', !incoming);
    btnHang.classList.toggle('hidden', incoming);
    btnMic.classList.toggle('hidden', !hasMedia);
    btnCam.classList.toggle('hidden', !hasMedia || !call.video);
    // Never show an empty local preview before the camera stream is ready.
    localVideo.classList.toggle('hidden', !hasMedia || !call.video);
    btnMic.innerHTML = call.micOn ? ICONS.mic : ICONS.micOff;
    btnCam.innerHTML = call.camOn ? ICONS.video : ICONS.videoOff;
    btnMic.classList.toggle('off', !call.micOn);
    btnCam.classList.toggle('off', !call.camOn);
    overlay.classList.toggle('video-call', Boolean(call.video) && hasMedia);
  }

  function renderPeer() {
    if (!call) return;
    const who = call.peer || { displayName: 'کاربر', username: 'unknown' };
    nameEl.textContent = who.displayName || 'کاربر';
    fillAvatar(avatar, { name: who.displayName, seed: who.username, avatar: who.avatar || '', size: 'xl' });
  }

  function attachLocal(stream) {
    localVideo.srcObject = stream;
    localVideo.classList.toggle('hidden', !call?.video);
  }

  function setupPeer() {
    const pc = new RTCPeerConnection(iceConfig());
    call.pc = pc;
    if (call.localStream) {
      for (const track of call.localStream.getTracks()) pc.addTrack(track, call.localStream);
    }
    pc.onicecandidate = (e) => {
      if (!call || e.candidate == null) return;
      sendWS({ type: 'call:signal', callId: call.callId, signal: { kind: 'candidate', candidate: e.candidate.toJSON() } });
    };
    pc.ontrack = (e) => {
      const [stream] = e.streams;
      if (stream && remoteVideo.srcObject !== stream) remoteVideo.srcObject = stream;
      if (!remoteVideo.srcObject) {
        const fallback = new MediaStream();
        fallback.addTrack(e.track);
        remoteVideo.srcObject = fallback;
      }
      if (call) {
        call.state = 'active';
        setStatus('در حال گفتگو');
        startTimer();
        updateButtons();
      }
    };
    pc.onconnectionstatechange = () => {
      if (!call || call.pc !== pc) return;
      if (pc.connectionState === 'connected') {
        call.state = 'active';
        setStatus('در حال گفتگو');
        startTimer();
        updateButtons();
      } else if (pc.connectionState === 'failed') {
        toast('اتصال تماس برقرار نشد.', 'error');
        endCall(true);
      } else if (pc.connectionState === 'disconnected') {
        setStatus('اتصال ناپایدار است…');
      }
    };
  }

  async function getMedia(video) {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw Object.assign(new Error('unsupported'), { name: 'NotSupportedError' });
    }
    return navigator.mediaDevices.getUserMedia({
      audio: true,
      video: video ? { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' } : false,
    });
  }

  function mediaErrorMessage(err) {
    if (err?.name === 'NotAllowedError' || err?.name === 'SecurityError') {
      return 'دسترسی به میکروفون/دوربین داده نشد. از تنظیمات مرورگر اجازه دهید و دوباره تلاش کنید.';
    }
    if (err?.name === 'NotFoundError' || err?.name === 'DevicesNotFoundError') {
      return 'میکروفون یا دوربین مناسبی پیدا نشد.';
    }
    if (err?.name === 'NotReadableError') return 'میکروفون/دوربین در حال استفاده توسط برنامهٔ دیگری است.';
    if (err?.name === 'NotSupportedError') return 'مرورگر شما از تماس صوتی/تصویری پشتیبانی نمی‌کند یا اتصال امن (HTTPS) برقرار نیست.';
    return 'آماده‌سازی میکروفون/دوربین ناموفق بود.';
  }

  function cleanup(sendEnd = false, reason = 'ended') {
    const current = call;
    if (!current) return;
    call = null;
    if (sendEnd && current.callId) sendWS({ type: 'call:end', callId: current.callId, reason });
    if (current.timer) clearInterval(current.timer);
    if (current.localStream) {
      for (const t of current.localStream.getTracks()) {
        try {
          t.stop();
        } catch {
          /* ignore */
        }
      }
    }
    if (current.pc) {
      try {
        current.pc.onicecandidate = null;
        current.pc.ontrack = null;
        current.pc.onconnectionstatechange = null;
        current.pc.close();
      } catch {
        /* ignore */
      }
    }
    remoteVideo.srcObject = null;
    localVideo.srcObject = null;
    timerEl.classList.add('hidden');
    timerEl.textContent = '';
    overlay.classList.add('hidden');
  }

  function endCall(sendEnd = true, reason = 'ended') {
    cleanup(sendEnd, reason);
  }

  async function start(chat, video) {
    if (!chat || chat.type !== 'direct') return;
    const me = getMe();
    if (!me) return;
    const other = chat.members.find((m) => m.id !== me.id);
    if (!other) return;
    if (call) {
      toast('شما هم‌اکنون در یک تماس هستید.', 'info');
      return;
    }
    if (!isOnline(other.id)) {
      toast('کاربر آفلاین است و در حال حاضر نمی‌توان تماس گرفت.', 'error');
      return;
    }
    const callId = globalThis.crypto?.randomUUID?.() || `c-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
    call = {
      callId,
      chatId: chat.id,
      peerId: other.id,
      peer: other,
      video: Boolean(video),
      role: 'caller',
      state: 'ringing',
      pc: null,
      localStream: null,
      pending: [],
      timer: null,
      micOn: true,
      camOn: true,
    };
    renderPeer();
    setStatus(video ? 'در حال زنگ زدن (تماس تصویری)…' : 'در حال زنگ زدن…');
    overlay.classList.remove('video-call');
    updateButtons();
    let stream;
    try {
      stream = await getMedia(video);
    } catch (err) {
      if (call?.callId === callId) cleanup(false);
      toast(mediaErrorMessage(err), 'error', 5000);
      return;
    }
    if (!call || call.callId !== callId) {
      for (const t of stream.getTracks()) t.stop();
      return;
    }
    call.localStream = stream;
    attachLocal(stream);
    setupPeer();
    updateButtons();
    if (!sendWS({ type: 'call:invite', callId, chatId: chat.id, video: Boolean(video) })) {
      cleanup(false);
      toast('اتصال به سرور برقرار نیست؛ امکان تماس نیست.', 'error');
    }
  }

  async function accept() {
    if (!call || call.state !== 'incoming') return;
    const current = call;
    btnAccept.disabled = true;
    setStatus('در حال آماده‌سازی…');
    let stream;
    try {
      stream = await getMedia(current.video);
    } catch (err) {
      btnAccept.disabled = false;
      if (call !== current) return;
      toast(mediaErrorMessage(err), 'error', 5000);
      cleanup(true, 'error');
      sendWS({ type: 'call:decline', callId: current.callId });
      return;
    }
    btnAccept.disabled = false;
    if (call !== current) {
      for (const t of stream.getTracks()) t.stop();
      return;
    }
    current.localStream = stream;
    attachLocal(stream);
    current.state = 'connecting';
    setStatus('در حال اتصال…');
    setupPeer();
    updateButtons();
    sendWS({ type: 'call:accept', callId: current.callId });
  }

  function decline() {
    if (!call) return;
    if (call.state === 'incoming') sendWS({ type: 'call:decline', callId: call.callId });
    else if (call.role === 'callee') sendWS({ type: 'call:end', callId: call.callId, reason: 'declined' });
    cleanup(false);
  }

  async function flushCandidates() {
    if (!call?.pc || !call.pc.remoteDescription) return;
    const pending = call.pending.splice(0);
    for (const c of pending) {
      try {
        await call.pc.addIceCandidate(c);
      } catch {
        /* ignore stale candidates */
      }
    }
  }

  async function handleSignal(signal) {
    if (!call || !call.pc) return;
    const pc = call.pc;
    try {
      if (signal.kind === 'offer' && call.role === 'callee') {
        await pc.setRemoteDescription({ type: 'offer', sdp: signal.sdp });
        await flushCandidates();
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        sendWS({ type: 'call:signal', callId: call.callId, signal: { kind: 'answer', sdp: pc.localDescription.sdp } });
      } else if (signal.kind === 'answer' && call.role === 'caller') {
        await pc.setRemoteDescription({ type: 'answer', sdp: signal.sdp });
        await flushCandidates();
      } else if (signal.kind === 'candidate' && signal.candidate) {
        if (pc.remoteDescription && pc.remoteDescription.type) await pc.addIceCandidate(signal.candidate);
        else call.pending.push(signal.candidate);
      }
    } catch {
      toast('خطا در برقراری اتصال تماس.', 'error');
      endCall(true, 'error');
    }
  }

  const RING = 'در حال زنگ زدن…';

  function handleEvent(data) {
    switch (data.type) {
      case 'call:incoming': {
        if (call) {
          sendWS({ type: 'call:decline', callId: data.callId });
          return;
        }
        call = {
          callId: data.callId,
          chatId: data.chatId,
          peerId: data.from?.id,
          peer: data.from || { displayName: 'کاربر', username: 'unknown' },
          video: Boolean(data.video),
          role: 'callee',
          state: 'incoming',
          pc: null,
          localStream: null,
          pending: [],
          timer: null,
          micOn: true,
          camOn: true,
        };
        renderPeer();
        setStatus(data.video ? 'تماس تصویری ورودی…' : 'تماس صوتی ورودی…');
        timerEl.classList.add('hidden');
        overlay.classList.remove('video-call');
        updateButtons();
        try {
          navigator.vibrate?.([200, 120, 200]);
        } catch {
          /* ignore */
        }
        return;
      }
      case 'call:ringing':
        if (call && call.callId === data.callId) setStatus(RING);
        return;
      case 'call:accepted': {
        if (!call || call.callId !== data.callId || call.role !== 'caller') return;
        call.state = 'connecting';
        setStatus('در حال اتصال…');
        updateButtons();
        (async () => {
          try {
            const offer = await call.pc.createOffer();
            await call.pc.setLocalDescription(offer);
            sendWS({ type: 'call:signal', callId: call.callId, signal: { kind: 'offer', sdp: call.pc.localDescription.sdp } });
          } catch {
            toast('خطا در برقراری اتصال تماس.', 'error');
            endCall(true, 'error');
          }
        })();
        return;
      }
      case 'call:signal':
        if (call && call.callId === data.callId) handleSignal(data.signal);
        return;
      case 'call:stop-ringing':
        if (call && call.callId === data.callId && call.state === 'incoming') cleanup(false);
        return;
      case 'call:declined':
        if (call && call.callId === data.callId) {
          cleanup(false);
          toast('تماس رد شد.', 'info');
        }
        return;
      case 'call:busy':
        if (call && call.callId === data.callId) {
          cleanup(false);
          toast('کاربر در حال حاضر در تماس دیگری است.', 'info');
        }
        return;
      case 'call:error':
        if (!call || !data.callId || call.callId === data.callId) {
          cleanup(false);
          toast(data.message || 'برقراری تماس ممکن نشد.', 'error');
        }
        return;
      case 'call:ended': {
        if (!call || call.callId !== data.callId) return;
        const wasActive = call.state === 'active' || call.state === 'connecting';
        const role = call.role;
        cleanup(false);
        if (wasActive) toast('تماس پایان یافت.', 'info');
        else if (role === 'caller') toast(data.reason === 'missed' ? 'پاسخی داده نشد.' : 'تماس پایان یافت.', 'info');
        return;
      }
      default:
        return;
    }
  }

  function toggleTrack(kind) {
    if (!call || !call.localStream) return;
    const tracks = kind === 'audio' ? call.localStream.getAudioTracks() : call.localStream.getVideoTracks();
    if (!tracks.length) return;
    const next = !tracks[0].enabled;
    for (const t of tracks) t.enabled = next;
    if (kind === 'audio') call.micOn = next;
    else call.camOn = next;
    updateButtons();
  }

  btnAccept.addEventListener('click', accept);
  btnDecline.addEventListener('click', decline);
  btnHang.addEventListener('click', () => endCall(true, 'ended'));
  btnMic.addEventListener('click', () => toggleTrack('audio'));
  btnCam.addEventListener('click', () => toggleTrack('video'));

  return {
    start,
    handleEvent,
    endAll: (sendEnd) => cleanup(Boolean(sendEnd)),
    handleSocketClose: () => cleanup(false),
    hasActiveCall: () => Boolean(call),
  };
}
