import { Engine } from "./engine.js";

self.onmessage = ({ data }) => {
  const rate = 48000,
    frames = Math.round(((data.song.bars.length * 240) / data.song.bpm) * rate),
    total = frames + rate * 3;
  const dsp = new Engine(rate);
  dsp.cmd({ ...data, play: true });
  const pcm = new DataView(new ArrayBuffer(44 + 4 * total));
  function label(at, s) {
    for (let j = 0; j < s.length; j++) pcm.setUint8(at + j, s.charCodeAt(j));
  }
  function u32(i, x) {
    pcm.setUint32(i, x, true);
  }
  label(0, "RIFF");
  u32(4, 36 + 4 * total);
  label(8, "WAVEfmt ");
  u32(16, 16);
  u32(20, 0x20001);
  u32(24, rate);
  u32(28, rate * 4);
  u32(32, 0x100004);
  label(36, "data");
  u32(40, 4 * total);
  const left = new Float32Array(256),
    right = new Float32Array(256);
  let at = 0;
  for (const end of [frames, total]) {
    while (at < end) {
      const len = Math.min(end - at, 256);
      dsp.block(left.subarray(0, len), right.subarray(0, len));
      for (let j = 0; j < len; j++) {
        const fade = Math.min(1, (total - at) / 12000);
        pcm.setInt16(44 + 4 * at, Math.round(left[j] * 32767 * fade), true);
        pcm.setInt16(46 + 4 * at, Math.round(right[j] * 32767 * fade), true);
        at++;
      }
    }
    dsp.playing = false;
  }
  postMessage(pcm.buffer, [pcm.buffer]);
};
