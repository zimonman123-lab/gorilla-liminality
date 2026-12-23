// Your voice, where the browser has no listener of its own: a microphone, and a worker that understands it. It all stays on this device.
export class Ear {
  constructor(snd) { this.snd = snd; this.state = 'off'; this.n = 0; this.w = new Map(); this.said = () => {}; this.talk = () => {}; }
  static get can() { return !!(window.isSecureContext && navigator.mediaDevices?.getUserMedia && window.AudioWorkletNode && window.Worker && window.WebAssembly); }
  // granted, denied, or prompt when nobody has asked yet
  static async may() { try { return (await navigator.permissions.query({ name: 'microphone' })).state; } catch { return 'prompt'; } }
  call(m, t) { return new Promise((a, b) => { m.n = ++this.n; this.w.set(m.n, [a, b]); this.W.postMessage(m, t || []); }); }
  // about thirty megabytes, once
  load() { return this.p ||= (async () => {
    this.W = new Worker(new URL('./ear.worker.js', import.meta.url), { type: 'module' }); this.W.onerror = e => { for (const w of this.w.values()) w[1](new Error(e.message || 'worker')); this.w.clear(); };
    this.W.onmessage = ({ data: d }) => { if (d.k === 'said') this.said(d); else if (d.k === 'talk') this.talk(d.on); else { const w = this.w.get(d.n); this.w.delete(d.n); d.err ? w?.[1](new Error(d.err)) : w?.[0](d); } };
    this.speed = (await this.call({ k: 'load' })).speed; })().catch(e => { this.p = null; throw e; }); }
  // the first time this has to come from a press, because the browser asks. on, no (you said no), none (no microphone) or dead (it will not run here)
  start() { return this.s ||= this.begin().finally(() => { this.s = null; }); }
  async begin() {
    if (this.state === 'on') return 'on'; this.snd.unlock(); this.state = 'asking'; try { this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } }); } catch (e) { return this.state = e?.name === 'NotAllowedError' ? 'no' : 'none'; }
    this.state = 'loading'; const T = this.stream; try { const c = this.snd.ctx; this.mod ||= c.audioWorklet.addModule(new URL('./mic.worklet.js', import.meta.url).href); await Promise.all([this.load(), this.mod]); if (this.stream !== T) return this.state; const src = c.createMediaStreamSource(T), node = new AudioWorkletNode(c, 'mic', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1, channelCountMode: 'explicit' }), off = c.createGain(), ch = new MessageChannel(); off.gain.value = 0; src.connect(node).connect(off).connect(c.destination); node.port.postMessage({ to: ch.port1 }, [ch.port1]); this.W.postMessage({ k: 'mic', rate: c.sampleRate, port: ch.port2 }, [ch.port2]); this.nodes = [src, node, off]; T.getAudioTracks()[0]?.addEventListener('ended', () => this.stop()); this.always(this.wide); return this.state = 'on'; }
    catch (e) { console.warn('ear', e); this.stop(); return this.state = 'dead'; } }
  // listening all the time, or only while you hold the button
  always(on) { this.wide = !!on; this.W?.postMessage({ k: 'open', on: this.wide }); }
  hold(on) { return this.call({ k: 'hold', on }); }
  stop() { for (const t of this.stream?.getTracks() || []) t.stop(); for (const n of this.nodes || []) n.disconnect(); this.stream = this.nodes = null; this.state = 'off'; }
}
