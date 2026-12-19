export function player(onBeat, onStrike, onError) {
  let ctx,
    engine,
    ready,
    program,
    mutes = [],
    loop = null,
    playing = false,
    pos = 0,
    revision = 0;
  const send = (o) => engine?.port.postMessage(o);
  async function ensure() {
    if (!ready) {
      ctx = new AudioContext({ latencyHint: "interactive" });
      ready = (async () => {
        await ctx.audioWorklet.addModule("./engine.js");
        engine = new AudioWorkletNode(ctx, "open-score", {
          numberOfInputs: 0,
          numberOfOutputs: 1,
          outputChannelCount: [2],
        });
        engine.port.onmessage = ({ data }) => {
          if (data.revision !== revision) return;
          if (data.hit) {
            if (playing) onStrike(data.hit);
            return;
          }
          if (playing && data.playing) {
            pos = data.pos;
            onBeat(pos);
          }
        };
        engine.onprocessorerror = () => onError("Audio engine interrupted. Reload to restart.");
        engine.connect(ctx.destination);
        send({ song: program, loop, mutes, revision });
      })();
    }
    if (ctx.state !== "running") await ctx.resume();
    await ready;
  }
  function seek(where) {
    pos = where;
    send({ seek: pos, revision: ++revision });
    onBeat(pos);
  }
  function play(where) {
    if (where !== undefined) seek(where);
    playing = true;
    ensure()
      .then(() => {
        if (playing) send({ play: true, seek: pos, revision: ++revision, loop });
      })
      .catch(() => {
        playing = false;
        onError("Audio needs HTTPS or localhost and a browser with AudioWorklet.");
      });
  }
  function preview(events) {
    if (!events.length) return onError("No notes yet. Add hits or connect the missing inputs.");
    const clips = events.map((h) => ({ delay: Math.round(((h.t * 240) / program.bpm) * 48000), ...h }));
    ensure()
      .then(() =>
        send({ clips: clips.map((h) => ({ ...h, delay: Math.round((h.delay * ctx.sampleRate) / 48000) })) }),
      )
      .catch(() => onError("Audio unavailable. Use localhost or HTTPS."));
  }
  return {
    get rate() {
      return ctx?.sampleRate ?? 48000;
    },
    get playing() {
      return playing;
    },
    get pos() {
      return pos;
    },
    publish(p, music, bounds) {
      program = { bars: music.bars, mix: music.mix, bpm: p.bpm };
      mutes = p.nodes.filter((n) => n.mute).map((n) => n.id);
      loop = bounds;
      const reset = pos >= music.bars.length || (loop && (pos < loop.start || pos >= loop.end));
      if (reset) pos = loop?.start ?? 0;
      send({ song: program, loop, mutes, revision: ++revision, ...(reset ? { seek: pos } : {}) });
    },
    setLoop(bounds) {
      loop = bounds;
      send({ loop });
      if (loop && (pos < loop.start || pos >= loop.end)) seek(loop.start);
    },
    play,
    seek,
    stop() {
      playing = false;
      send({ play: false, revision: ++revision });
    },
    preview,
    single(h) {
      preview([{ ...h, t: 0 }]);
    },
    export(done) {
      const worker = new Worker("./render.js", { type: "module" });
      worker.onmessage = ({ data }) => {
        done(new Blob([data], { type: "audio/wav" }));
        worker.terminate();
      };
      worker.onerror = () => {
        onError("Render failed");
        done(null);
        worker.terminate();
      };
      worker.postMessage({ song: program, mutes });
    },
  };
}
