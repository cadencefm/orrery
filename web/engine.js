import { amplitude, cycleFor, echoTime, feedback, oscillator, Room } from "./compiled/sound.js";

// One render path for the worklet and WAV. Fractional bar time survives tempo changes.
const tau = 2 * Math.PI;
function saw(p, d) {
  let v = 2 * p - 1;
  if (p < d) {
    const t = p / d;
    v -= t + t - t * t - 1;
  } else if (p > 1 - d) {
    const t = (p - 1) / d;
    v -= t * t + t + t + 1;
  }
  return v;
}
export class Engine {
  constructor(rate) {
    this.sr = rate;
    this.voices = Array.from({ length: 64 }, () => ({ live: false, t: 0 }));
    this.echoL = new Float32Array(Math.ceil(rate * echoTime(40)) + 1);
    this.echoR = new Float32Array(Math.ceil(rate * echoTime(40)) + 1);
    this.ptr = 0;
    this.room = new Room(rate);
    this.barUnits = rate * 240;
    this.phase = 0;
    this.previous = -1;
    this.at = 0;
    this.old = -1;
    this.playing = false;
    this.loop = null;
    this.seed = 425;
    this.duck = 0;
    this.l = 0;
    this.r = 0;
    this.gain = 0.92;
    this.gainTarget = 0.92;
    this.song = null;
    this.mutes = [];
    this.clips = [];
    this.cursor = 0;
  }
  get pos() {
    return this.phase / this.barUnits;
  }
  cmd(c) {
    if (c.song) {
      this.song = c.song;
      if (this.pos >= this.song.bars.length) {
        this.phase = 0;
        this.previous = -1;
      }
      this.old = -1;
    }
    if (c.mix) this.song.mix = c.mix;
    if (c.mutes) {
      this.mutes = c.mutes;
      for (const v of this.voices) if (!this.audible(v.lane)) v.tail = 1;
    }
    if (c.gain !== undefined) this.gainTarget = c.gain;
    if (c.loop !== undefined) this.loop = c.loop;
    if (c.seek !== undefined) {
      this.phase = Math.round(c.seek * this.barUnits);
      this.previous = this.phase - 1;
      this.old = -1;
    }
    if (c.play !== undefined) this.playing = c.play;
    if (c.seek !== undefined || c.play === false) {
      for (const v of this.voices) if (v.live) v.tail = 1;
    }
    if (c.clips) {
      this.clips = c.clips;
      this.cursor = 0;
      this.elapsed = 0;
    } else if (c.play === false || c.song) this.clips = [];
  }
  audible(i) {
    return !this.mutes.includes(i);
  }
  hit(h, preview = false) {
    if (!preview && !this.audible(h.i)) return;
    const inst = this.song.mix[h.i] ?? this.song.mix[0];
    const k = inst.patch ? "patch" : inst.sound;
    if (k === 3 && !preview) this.duck = 1;
    if (preview && h.detail) {
      for (const v of this.voices) if (v.live && v.detail && !v.tail) v.tail = 1;
    }
    for (let j = 0; j < h.notes.length; j++) {
      const pitch = h.notes[j];
      let v = this.voices[0];
      for (const candidate of this.voices) {
        if (!candidate.live) {
          v = candidate;
          break;
        }
        if (candidate.t > v.t) v = candidate;
      }
      v.live = true;
      v.detail = preview && h.detail;
      v.lane = h.i;
      v.inst = inst;
      v.t = 0;
      v.k = k;
      v.tail = 0;
      v.gate = (h.len * 240) / this.song.bpm;
      v.step = (440 * 2 ** ((pitch - 69) / 12)) / this.sr;
      v.patch = inst.patch;
      if (v.patch) {
        v.step *= v.patch.tone.ratio;
        v.cycle = cycleFor(v.patch.tone, v.step);
        v.index = h.step ?? 0;
      } else v.cycle = undefined;
      v.pitch = Math.min(2, Math.max(0.6, 2 ** ((pitch - (k === 3 ? 36 : 50)) / 12)));
      v.amp = ((h.velocities?.[j] ?? h.velocity) * (preview ? 0.72 : 1)) / Math.sqrt(h.notes.length);
      v.ph = 0;
      v.ph2 = 0.16;
      v.x = 0;
      v.y = 0;
      v.z = 0;
      v.env = 1;
      v.tone = inst.tone;
      v.decay = inst.decay;
      v.edge = inst.edge;
      v.pan = (j - (h.notes.length - 1) * 0.5) * 0.075;
      v.pl = 0;
      v.pr = 0;
    }
  }
  sample(v, noise) {
    const t = v.t,
      d = v.step,
      k = v.k;
    const m = this.song.mix[v.lane] ?? v.inst;
    v.tone += (m.tone - v.tone) * 0.002;
    v.decay += (m.decay - v.decay) * 0.002;
    v.edge += (m.edge - v.edge) * 0.002;
    const { tone, decay: dec, edge } = v;
    const s = v.ph * tau;
    let level = 0,
      y = 0;
    switch (k) {
      case "patch": {
        level = amplitude(v.patch.envelope, t);
        y = d < 0.48 ? 0.24 * oscillator(v.patch.tone, v.cycle, v.index, t * this.sr * d) : 0;
        break;
      }
      case 0:
      case 7: {
        const attack = Math.min(1, t * 550);
        level =
          attack *
          Math.exp(-t / (0.065 + dec * 0.46)) *
          Math.exp(-Math.max(0, t - v.gate) / (0.072 + dec * 0.32));
        const mod = tone * (2 + edge * 5) * Math.exp(-t * (10 + dec * 3));
        y =
          0.23 *
          (Math.sin(s + mod * Math.sin(s * (k === 0 ? 2 : 3))) +
            0.31 * Math.sin(v.ph2 * tau * 2) +
            0.12 * tone * Math.cos(s * 3));
        break;
      }
      case 1:
      case 6: {
        level =
          Math.min(1, t / (k === 1 ? 0.053 : 0.008)) *
          Math.exp(-Math.max(0, t - v.gate * 1.15) / (0.04 + dec * 0.43)) *
          Math.exp(-t * 0.32);
        const w = saw(v.ph, d) * 0.75 + saw(v.ph2, d) * 0.63 + Math.sin(s) * 0.61;
        v.x += (0.018 + tone * tone * 0.57) * (w - v.x);
        v.y += (0.018 + tone * tone * 0.57) * (v.x - v.y);
        y = 0.15 * Math.tanh((v.y + (k === 6 ? 0.55 * Math.sin(2 * s) : 0)) * (1 + edge * 2));
        break;
      }
      case 2:
      case 8: {
        level =
          Math.min(1, t * 460) *
          Math.exp(-t / (0.16 + 0.56 * dec)) *
          Math.exp(-Math.max(0, t - v.gate) / (0.022 + 0.09 * dec));
        const cutoff = 100 + tone * 270 + tone * tone * 5400 * Math.exp(-t / (0.02 + 0.075 * dec));
        const f = Math.min(0.57, (tau * cutoff) / this.sr);
        const w = saw(v.ph, d) * 0.85 + 0.52 * Math.sin(s);
        v.x += f * v.y;
        v.y += f * (w - v.x - (0.86 - edge * 0.6) * v.y);
        y =
          0.33 * (k === 8 ? Math.sin(v.x * (1 + 4 * edge)) : Math.tanh((1 + edge * 2.8) * v.x)) +
          0.12 * Math.sin(s);
        break;
      }
      case 9: {
        // Three closely spaced palms over a longer noise body.
        const dt = t % 0.011;
        v.x += 0.52 * (noise - v.x);
        v.y += 0.085 * (v.x - v.y);
        const snap = t < 0.033 ? Math.exp(-dt * 340) : 0;
        level = Math.min(1, t * 2600) * Math.exp(-t / (0.076 + 0.12 * dec));
        y = (v.x - v.y) * (0.44 + 0.88 * snap) + 0.09 * Math.sin(1160 * t) * Math.exp(-36 * t);
        break;
      }
      case 10: {
        const a = tau * d * this.sr * t;
        const tine = Math.sin(2.995 * a) * Math.exp(-t * 8) * tone * 1.9;
        level = Math.min(1, t * 320) * Math.exp(-t * 1.33 - Math.max(0, t - v.gate) / 0.18);
        y =
          0.29 *
          (Math.sin(s + tine) + 0.23 * Math.sin(2 * s) + 0.13 * Math.sin(4.01 * a) * Math.exp(-t * 14));
        break;
      }
      case 11: {
        const a = tau * d * this.sr * t;
        level = Math.min(1, t * 1300) * Math.exp(-t / (0.12 + 0.21 * dec) - Math.max(0, t - v.gate) / 0.1);
        y =
          0.39 *
          (Math.sin(a) +
            0.51 * Math.sin(3.98 * a) * Math.exp(-t * 22) +
            0.27 * Math.sin(9.4 * a) * Math.exp(-t * 54));
        break;
      }
      case 3: {
        const pitch = (43 + tone * 18) * v.pitch;
        const fall = 0.012 + tone * 0.038;
        const a =
          tau *
          (pitch * t +
            (60 + 155 * tone) * fall * (1 - Math.exp(-t / fall)) +
            3.5 * (1 - Math.exp(-t / 0.0016)));
        level = Math.min(1, t * 4200) * Math.exp(-t / (0.048 + 0.18 * dec));
        y = 0.58 * Math.tanh((Math.sin(a) + 0.16 * noise * Math.exp(-t * 490)) * (1 + edge * 4.6));
        break;
      }
      case 4: {
        const f = v.pitch * (145 + tone * 198);
        level = Math.min(1, t * 2200) * Math.exp(-t / (0.018 + 0.117 * dec));
        v.x += 0.48 * (noise - v.x);
        y =
          0.29 *
          Math.tanh(
            (1 + edge * 2) *
              (0.54 * Math.sin(tau * t * f) + 0.39 * Math.sin(tau * t * f * 1.58) + 1.1 * (noise - v.x)),
          );
        break;
      }
      case 5: {
        level = Math.min(1, t * 4600) * Math.exp(-t / (0.007 + 0.078 * dec * dec));
        v.x += Math.min(0.96, 0.3 + tone * 0.59) * (noise - v.x);
        const hi = noise - v.x;
        y = hi * (0.23 + tone * 0.15) + 0.068 * edge * (Math.sin(t * 42893) + Math.sin(t * 53269));
        break;
      }
    }
    v.t += 1 / this.sr;
    v.ph += d;
    v.ph -= Math.floor(v.ph);
    v.ph2 += d * (1.004 + 0.009 * edge);
    v.ph2 -= Math.floor(v.ph2);
    if (v.tail) {
      v.tail *= 0.976;
      level *= v.tail;
    }
    if (
      (v.patch ? t >= v.patch.envelope.attack + v.patch.envelope.decay : level < 0.00035 && t > 0.025) ||
      t > 6 ||
      (v.tail && v.tail < 0.0001)
    )
      v.live = false;
    return y * level * v.amp;
  }
  block(left, right, report) {
    if (!this.song) return;
    const { bars, bpm, mix } = this.song;
    const units = this.barUnits,
      len = this.echoL.length,
      delay = Math.floor(this.sr * echoTime(bpm));
    let peakL = 0,
      peakR = 0;
    for (let n = 0; n < left.length; n++) {
      if (this.cursor < this.clips.length) {
        while (this.cursor < this.clips.length && this.clips[this.cursor].delay <= this.elapsed) {
          this.hit(this.clips[this.cursor++], true);
        }
        this.elapsed++;
      }
      if (this.playing) {
        const b = Math.floor(this.phase / units),
          events = bars[b],
          base = b * units;
        if (b !== this.old) {
          this.at = 0;
          while (this.at < events.length && base + events[this.at].t * units <= this.previous) this.at++;
          this.old = b;
        }
        while (this.at < events.length && base + events[this.at].t * units <= this.phase) {
          const h = events[this.at++];
          this.hit(h);
          if (report && this.audible(h.i)) report(h);
        }
        // Integer clock units avoid cumulative drift at integral frame boundaries.
        this.previous = this.phase;
        this.phase += bpm;
        const end = (this.loop?.end ?? bars.length) * units;
        if (this.phase >= end) {
          this.phase -= (this.loop ? this.loop.end - this.loop.start : bars.length) * units;
          this.previous = this.phase - bpm;
          this.old = -1;
        }
      }
      this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
      const noise = this.seed / 2147483648 - 1;
      this.duck *= 1 - 15 / this.sr;
      let l = 0,
        r = 0,
        sl = 0,
        sr = 0,
        room = 0;
      for (let a = 0; a < this.voices.length; a++) {
        const v = this.voices[a];
        if (!v.live) continue;
        const m = mix[v.lane] ?? v.inst,
          amp = this.sample(v, noise) * (v.k === 3 ? 1 : 1 - 0.45 * this.duck);
        const pan = Math.max(0, Math.min(1, m.pan + v.pan));
        v.pl += (Math.sqrt(1 - pan) * m.level - v.pl) * 0.04;
        v.pr += (Math.sqrt(pan) * m.level - v.pr) * 0.04;
        l += amp * v.pl;
        r += amp * v.pr;
        sl += amp * v.pl * m.send;
        sr += amp * v.pr * m.send;
        if (m.room) room += amp * (v.pl + v.pr) * m.room;
      }
      this.room.sample(room);
      l += this.room.left;
      r += this.room.right;
      const i = (this.ptr + len - delay) % len;
      this.l += (this.echoL[i] - this.l) * 0.39;
      this.r += (this.echoR[i] - this.r) * 0.39;
      this.echoL[this.ptr] = sl + this.r * feedback;
      this.echoR[this.ptr] = sr + this.l * feedback;
      this.ptr = (this.ptr + 1) % len;
      this.gain += (this.gainTarget - this.gain) * 0.003;
      l = (l + this.r * 0.84) * this.gain;
      r = (r + this.l * 0.84) * this.gain;
      left[n] = Math.min(1, Math.max(-1, l));
      right[n] = Math.min(1, Math.max(-1, r));
      peakL = Math.max(peakL, Math.abs(l));
      peakR = Math.max(peakR, Math.abs(r));
    }
    this.peakL = peakL;
    this.peakR = peakR;
  }
}
if (typeof AudioWorkletProcessor !== "undefined") {
  class Instrument extends AudioWorkletProcessor {
    constructor() {
      super();
      this.dsp = new Engine(sampleRate);
      this.port.onmessage = (e) => {
        this.revision = e.data.revision ?? this.revision;
        this.dsp.cmd(e.data);
      };
      this.hit = (h) => this.port.postMessage({ hit: h, revision: this.revision });
      this.frames = 0;
      this.a = 0;
      this.b = 0;
    }
    process(_, outputs) {
      const [l, r] = outputs[0];
      this.dsp.block(l, r, this.hit);
      this.a = Math.max(this.a, this.dsp.peakL || 0);
      this.b = Math.max(this.b, this.dsp.peakR || 0);
      this.frames += l.length;
      if (this.frames >= sampleRate / 60) {
        this.port.postMessage({
          revision: this.revision,
          pos: this.dsp.pos,
          peaks: [this.a, this.b],
          playing: this.dsp.playing,
        });
        this.frames = 0;
        this.a = this.b = 0;
      }
      return true;
    }
  }
  registerProcessor("open-score", Instrument);
}
