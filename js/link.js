// The wire between friends. Two kinds, and the game cannot tell them apart: the room this page gets from Claude, or browsers talking straight to each other when the game sits on its own web address.
// A link hands out what everybody last said about themselves, and passes on what you say about yourself. Nothing is stored anywhere.
const wait = t => new Promise(r => setTimeout(r, t));
export const FULL = 10;

// what can be used here, once that is known. null: nothing
export async function wires() {
  const C = window.claude; if (C?.use) { const r = await C.use('room').catch(() => null); return r ? { kind: 'claude', open: (w, dead) => viaClaude(r, w, dead) } : null; }
  return window.isSecureContext && window.RTCPeerConnection && self === top ? { kind: 'direct', open: direct } : null;
}

async function viaClaude(ns, word, dead) {
  const r = await ns.join('gl-' + word); let gone = false; const end = e => { if (!gone) { gone = true; dead(e?.code || 'upstream_error'); } }, off = r.onPeers(() => {}, end); let was = null, out = [];
  return { kind: 'claude', get up() { return r.connected(); }, get me() { return r.peers().find(p => p.sameTab)?.peer || null; }, list() { const P = r.peers(); if (P !== was) { was = P; out = P.filter(p => !p.sameTab && p.kind !== 'agent').map(p => [p.peer, p.presence]); } return out; },
    set(o) { r.presence(o).catch(e => { if (e?.code === 'invalid_argument') console.warn('room', e.message); else if (!['upstream_error', 'rate_limited'].includes(e?.code)) end(e); }); }, leave() { gone = true; off(); r.leave().catch(() => {}); } }; }

// no server of ours: public relays introduce the browsers to each other, with the introduction locked by the word itself, and from then on they talk directly
async function direct(word, dead) {
  const { joinRoom } = await import('../lib/direct.js'), relays = window.GL_RELAYS, room = joinRoom({ appId: 'gorilla-liminality', password: 'gl ' + word, identity: 'none', maxUsers: FULL, relayConfig: { warnOnRelayFailure: false, ...(relays ? { urls: relays } : {}) } }, 'gl-' + word);
  const all = new Map(), mine = {}, act = room.makeAction('s'), L = { kind: 'direct', up: true, me: null, voices: new Map(), list: () => [...all], set(o) { for (const k in o) { if (o[k] === null) delete mine[k]; else mine[k] = o[k]; } if (all.size) act.send(o).catch(() => {}); }, leave() { room.leave().catch(() => {}); all.clear(); }, talk: s => room.addStream(s), mute: s => room.removeStream(s) };
  // each packet makes a new object, so whoever reads this can tell at a glance what changed
  act.onMessage((o, { peerId }) => { if (!o || typeof o !== 'object' || Array.isArray(o) || !all.has(peerId)) return; const s = { ...all.get(peerId) }; for (const k in o) if (k.length < 9) { if (o[k] === null) delete s[k]; else s[k] = o[k]; } all.set(peerId, s); });
  room.onPeerJoin(({ peerId }) => { all.set(peerId, {}); act.send(mine, { target: peerId }).catch(() => {}); if (L.stream) room.addStream(L.stream, { target: peerId }).catch(() => {}); }); room.onPeerLeave(({ peerId }) => { all.delete(peerId); L.onvoice?.(peerId, null); }); room.onPeerStream((s, { peerId }) => L.onvoice?.(peerId, s));
  room.onError(e => { if (e.code === 'room-full' && !all.size) dead('full'); else if (e.code === 'peer-connect-failed') L.trouble = true; else if (e.code === 'relay-failed') L.dark = true; }); L.me = (await Promise.race([room.getSelf(), wait(9000).then(() => { throw Object.assign(new Error('slow'), { code: 'upstream_error' }); })])).peerId; return L; }
