import { type Hit, spelling } from "./phrase.ts";
import { dialValue, moveStrength, strength, velocityDial, velocityUnits } from "./rhythm.ts";
import { addVoice, degrees, harmony, level, removeVoice, tune } from "./voicing.ts";

type Host = {
  preview(hit: Hit): void;
  hear(hit: Hit): void;
  commit(hit: Hit | null): void;
  restore(): void;
  dismiss(): void;
  advance(steps: number): void;
  keyNote(key: string): Hit | undefined;
  openSky(p: Point): boolean;
  fold(): boolean;
  focus(step: number, member: number): void;
  outside(e: PointerEvent): void;
  wake(): void;
};
type Point = { x: number; y: number };
const name = (n: number) => spelling(n).replace("#", "♯").replace("b", "♭");
const letter = (n: number) => name((n % 12) + 60).slice(0, -1);
const units = (hit: Hit, i: number) => Math.round(level(hit, i) * 127);
const rise = 23;
function change(delta: number, scale: number) {
  return Math.sign(delta) * Math.max(0, Math.round((Math.abs(delta) - 6) / scale));
}

export function closeup(root: HTMLElement, host: Host) {
  function get(id: string) {
    const node = root.querySelector<HTMLElement>("[data-" + id + "]");
    if (!node) throw Error("Missing note control " + id);
    return node;
  }
  const pad = get("pad"),
    chart = get("chart"),
    reading = get("reading"),
    field = get("field");
  let targets: (Point & { step: number; member: number; here: boolean })[] = [];
  let drift = 0;
  // A wheel stream has no pointer capture. Decide which surface owns it
  // on the first delta, before any of the notes move under the pointer.
  const wheelIdle = 280;
  let wheelTime = -Infinity,
    scrolling = false;
  function releaseWheel() {
    wheelTime = -Infinity;
    scrolling = false;
    drift = 0;
  }
  root.addEventListener("pointerdown", releaseWheel, true);
  window.addEventListener("blur", releaseWheel);
  // The prospective pitch of a rest lives only on this surface.
  let rest = false,
    wasRest = false;
  let step = 0;
  let hit: Hit,
    index = 0,
    origin: Point | undefined,
    initial: Hit,
    preferred: number | undefined;
  let owner: number | undefined;
  let drum: string | undefined;
  let velocityScale = 2.5;
  const velocity = (value: Hit) => (drum ? strength(value) : level(value, index));
  function adjust(value: Hit, pitch: number, delta: number) {
    return drum ? moveStrength(value, delta) : tune(value, index, pitch, delta);
  }
  const current = () => hit.notes[index] ?? 0;
  const visible = () => !root.hidden;
  function draw() {
    root.classList.toggle("rest", rest);
    root.classList.toggle("rhythm", !!drum);
    pad.style.setProperty("--level", String(velocity(hit) * 360) + "deg");
    get("add")
      .querySelector("i")
      ?.replaceChildren(drum && !rest ? "▷" : "+");
    get("close").setAttribute("aria-label", drum ? "Close hit detail" : "Close note detail");
    if (drum) {
      const value = velocityUnits(hit);
      pad.setAttribute(
        "aria-label",
        rest ? "Add " + drum + " hit" : "Drag for velocity, tap to hear " + drum,
      );
      get("add-label").textContent = rest ? "Add hit" : "Hear";
      get("add").removeAttribute("disabled");
      get("remove").textContent = "Erase";
      get("tones").replaceChildren();
      get("pitch").textContent = drum;
      get("velocity").textContent = rest ? "rest" : "vel " + value;
      chart.setAttribute("role", "slider");
      chart.setAttribute("aria-label", "Hit velocity");
      chart.setAttribute("aria-valuemin", "1");
      chart.setAttribute("aria-valuemax", "127");
      chart.setAttribute("aria-valuenow", String(value));
      chart.tabIndex = 0;
      reading.textContent = "Velocity";
      reading.title = "";
      reading.toggleAttribute("disabled", true);
      get("bass").textContent = rest ? "Turn to place a hit" : "Turn to shape the hit";
      chart.innerHTML = velocityDial(value);
    } else {
      for (const a of ["role", "aria-label", "aria-valuemin", "aria-valuemax", "aria-valuenow", "tabindex"])
        chart.removeAttribute(a);
      drawPitch();
    }
    host.wake();
  }
  function drawPitch() {
    const { voices, root: tonic, reading: chord, readings } = harmony(hit.notes, preferred);
    const focus = voices.find((v) => v.index === index);
    const multiple = voices.length > 1;
    pad.setAttribute("aria-label", rest ? "Add " + name(current()) : "Drag pitch and velocity, tap to hear");
    get("add-label").textContent = rest ? "Add note" : "Add voice";
    reading.textContent = rest
      ? "Choose a pitch"
      : chord
        ? letter(tonic) + " " + chord.quality + (readings.length > 1 ? " ↻" : "")
        : multiple
          ? "Intervals above bass"
          : name(current()) + " · intervals";
    reading.toggleAttribute("disabled", readings.length < 2);
    reading.title = readings.length > 1 ? "Try another reading" : "";
    get("bass").textContent = rest
      ? "Tap a degree to play it"
      : multiple
        ? [chord?.inversion, name(voices[0]?.pitch ?? 0) + " in bass"].filter(Boolean).join(" · ")
        : "Tap a degree to add a voice";
    const point = (i: number, r: number) => [
      100 + Math.sin((i * Math.PI) / 6) * r,
      100 - Math.cos((i * Math.PI) / 6) * r,
    ];
    const classes = [...new Set(voices.map((v) => v.interval))].sort((a, b) => a - b);
    let svg = '<circle cx="100" cy="100" r="73" fill="#101b2b" fill-opacity=".72" stroke="#536780"/>';
    if (multiple)
      svg +=
        '<polygon points="' +
        classes.map((i) => point(i, 73).join(",")).join(" ") +
        '" stroke="#91ddcc" fill="#91ddcc16"/>';
    for (let i = 0; i < 12; i++) {
      const [x, y] = point(i, 73),
        voice = voices.find((v) => v.interval === i);
      const color = rest
        ? i === 0
          ? "#f7d69f"
          : "#96b5cc"
        : i === focus?.interval
          ? "#f7d69f"
          : voice
            ? "#9ee1d3"
            : "#617796";
      svg += `<circle cx="${x}" cy="${y}" r="${voice ? 5.5 : 2.5}" fill="${color}"/>`;
      if (multiple && i === voices[0]?.interval)
        svg += `<circle cx="${x}" cy="${y}" r="10" fill="none" stroke="${color}" stroke-width="1.5"/>`;
      const [a, b] = point(i, 91);
      svg += `<text x="${a}" y="${b}" fill="${color}">${voice?.degree ?? degrees[i]}</text>`;
    }
    svg += `<text x="100" y="101" font-size="24" font-weight="600" fill="#ffdfac">${rest ? name(current()) : focus?.degree}</text>`;
    chart.innerHTML = '<svg aria-hidden="true" viewBox="0 0 200 200">' + svg + "</svg>";
    const tones = voices
      .filter((v) => v.index !== index)
      .map((v) => {
        const b = document.createElement("button");
        b.type = "button";
        b.dataset.index = String(v.index);
        b.textContent = name(v.pitch);
        const small = document.createElement("small");
        small.textContent = v.degree ?? "";
        b.append(small);
        return b;
      });
    get("tones").replaceChildren(...tones);
    get("add").toggleAttribute("disabled", voices.length >= 8);
    get("remove").textContent = multiple ? "Remove voice" : "Erase";
    get("pitch").textContent = name(current());
    get("velocity").textContent = rest ? "rest" : "vel " + units(hit, index);
  }
  function shape(curved: boolean) {
    get("shape").textContent = curved ? "Unroll" : "Curl";
    get("fold")
      .querySelector("i")
      ?.replaceChildren(curved ? "⇥" : "↶");
  }
  function open(
    h: Hit,
    voice: number,
    at: number,
    part: string,
    curved: boolean,
    empty: boolean,
    instrument?: string,
  ) {
    drum = instrument;
    root.classList.toggle("long-name", (drum?.length ?? 0) > 7);
    velocityScale = 2.5;
    rest = empty;
    shape(curved);
    if (!visible()) {
      releaseWheel();
      field.style.opacity = "0";
      field.inert = true;
    }
    hit = h;
    index = voice;
    step = at;
    preferred = undefined;
    root.hidden = false;
    get("step").textContent = "Step " + String(step + 1).padStart(2, "0");
    get("back").textContent = "‹ " + part;
    draw();
  }
  type Layout = {
    width: number;
    height: number;
    x: number;
    y: number;
    radius: number;
    left: Point;
    right: Point;
    top: number;
    bottom: number;
    reveal: number;
    points: typeof targets;
    velocityScale: number;
  };
  function place(l: Layout) {
    if (!origin) velocityScale = l.velocityScale;
    targets = l.points;
    const set = (el: HTMLElement, x: number, y: number) => {
      el.style.left = x + "px";
      el.style.top = y + "px";
    };
    root.style.height = l.height + "px";
    field.style.opacity = String(l.reveal);
    field.inert = l.reveal < 0.85;
    field.style.transform = "scale(" + (0.7 + 0.3 * l.reveal) + ")";
    field.style.transformOrigin = l.x + "px " + l.y + "px";
    const held = targets.find((q) => q.here && q.member === index) ?? l;
    set(pad, held.x, held.y);
    const back = get("close"),
      moon = get("moon");
    set(back, l.left.x, l.left.y);
    set(moon, l.right.x, l.right.y);
    back.style.width = back.style.height = l.radius * 2 + "px";
    moon.style.width = moon.style.height = l.radius * 2.65 + "px";
    set(get("locator"), l.x, l.top);
    const gap = Math.min(l.width * 0.27, 119);
    set(get("fold"), l.x, l.bottom);
    set(get("add"), l.x - gap, l.bottom);
    set(get("erase"), l.x + gap, l.bottom);
    for (const el of root.querySelectorAll<HTMLElement>("[data-nudge]"))
      set(el, held.x + Number(el.dataset.nudge) * 46, held.y + 34);
    for (const b of root.querySelectorAll<HTMLElement>("[data-index]")) {
      const pt = l.points.find((q) => q.here && q.member === Number(b.dataset.index));
      if (pt) set(b, pt.x, pt.y);
    }
  }
  function begin(p: Point) {
    wasRest = rest;
    initial = hit;
    origin = p;
  }
  function move(p: Point) {
    if (!origin) return;
    const next = drum
      ? moveStrength(initial, change(origin.y - p.y, velocityScale))
      : adjust(initial, change(origin.y - p.y, rise), change(p.x - origin.x, 2.5));
    preview(next);
  }
  function preview(next: Hit) {
    if (current() === next.notes[index] && velocity(next) === velocity(hit)) return;
    hit = next;
    const returned = current() === initial.notes[index] && velocity(initial) === velocity(hit);
    rest = wasRest && returned;
    draw();
    if (returned) host.restore();
    else host.preview(hit);
  }
  function finish() {
    if (!origin) return;
    origin = undefined;
    owner = undefined;
    if (current() !== initial.notes[index] || velocity(hit) !== velocity(initial)) host.commit(hit);
  }
  function cancel() {
    if (!origin) return;
    origin = undefined;
    owner = undefined;
    hit = initial;
    rest = wasRest;
    host.restore();
    draw();
  }
  function close() {
    if (!visible()) return;
    releaseWheel();
    cancel();
    root.hidden = true;
    host.dismiss();
  }
  function select(i: number) {
    index = i;
    draw();
    host.hear(hit);
  }
  function apply(next: Hit | null, voice = index) {
    if (!next) {
      rest = true;
      index = 0;
      host.commit(null);
      draw();
      return;
    }
    rest = false;
    hit = next;
    index = voice;
    host.commit(hit);
    draw();
    host.hear(hit);
  }
  function nudge(pitch: number, delta: number) {
    const next = adjust(hit, pitch, delta);
    if (rest) {
      hit = next;
      draw();
      return;
    }
    if (next.notes[index] !== current() || velocity(next) !== velocity(hit)) apply(next);
  }
  function key(e: KeyboardEvent) {
    if (!visible()) return false;
    releaseWheel();
    const k = e.key;
    if (k === "Shift") return true;
    if (k === "Escape" || (k === "-" && !e.metaKey && !e.ctrlKey)) {
      if (origin) cancel();
      else close();
      return true;
    }
    if (origin) return true;
    if (e.ctrlKey || e.metaKey || e.altKey) {
      close();
      return false;
    }
    if (k.toLowerCase() === "u") {
      shape(host.fold());
      return true;
    }
    if (k === "[" || k === "]" || (drum && e.target !== chart && (k === "ArrowLeft" || k === "ArrowRight"))) {
      host.advance(k === "[" || k === "ArrowLeft" ? -1 : 1);
      return true;
    }
    const played = host.keyNote(k.toLowerCase());
    if (played) {
      if (drum) {
        if (rest) apply(hit);
        else host.hear(hit);
      } else apply(tune(hit, index, (played.notes[0] ?? current()) - current(), 0));
      return true;
    }
    if (drum && (k === "Delete" || k === "Backspace" || k === ".")) {
      if (!rest) apply(null);
      return true;
    }
    if (drum && e.target === chart && (k === "ArrowLeft" || k === "ArrowRight")) {
      nudge(0, (k === "ArrowRight" ? 1 : -1) * (e.shiftKey ? 8 : 1));
      return true;
    }
    if (drum && (k === "ArrowUp" || k === "ArrowDown")) {
      nudge(0, (k === "ArrowUp" ? 1 : -1) * (e.shiftKey ? 8 : 1));
      return true;
    }
    if (k === "Tab" && drum) {
      (e.target === chart ? pad : chart).focus({ preventScroll: true });
      return true;
    }
    if (k === "Tab" && rest) return true;
    if (k === "Tab") {
      const seq = harmony(hit.notes).voices.map((v) => v.index);
      select(seq[(seq.indexOf(index) + (e.shiftKey ? -1 : 1) + seq.length) % seq.length] ?? 0);
    } else if (k === "ArrowUp" || k === "ArrowDown")
      nudge((k === "ArrowUp" ? 1 : -1) * (e.shiftKey ? 12 : 1), 0);
    else if (k === "ArrowLeft" || k === "ArrowRight")
      nudge(0, (k === "ArrowRight" ? 1 : -1) * (e.shiftKey ? 8 : 1));
    else if (k === "Enter") {
      if (rest) apply(hit);
      else host.hear(hit);
    } else if (k === " ") return false;
    else {
      close();
      return false;
    }
    return true;
  }
  // Capture on the moon itself. The SVG is redrawn as its value changes.
  function dial(e: PointerEvent) {
    const rect = chart.getBoundingClientRect();
    const dx = e.clientX - rect.left - rect.width / 2,
      dy = e.clientY - rect.top - rect.height / 2;
    if (Math.hypot(dx, dy) < rect.width * 0.2 || dy > Math.abs(dx)) return;
    preview(moveStrength(initial, dialValue(dx, dy) - velocityUnits(initial)));
  }
  chart.onpointerdown = (e) => {
    if (!drum || origin || e.button !== 0) return;
    e.preventDefault();
    chart.setPointerCapture(e.pointerId);
    owner = e.pointerId;
    begin(e);
    dial(e);
  };
  chart.onpointermove = (e) => {
    if (e.pointerId === owner) dial(e);
  };
  chart.onpointerup = (e) => {
    if (e.pointerId !== owner) return;
    dial(e);
    const unchanged = velocity(hit) === velocity(initial);
    finish();
    if (unchanged) {
      if (rest) apply(hit);
      else host.hear(hit);
    }
  };
  chart.onpointercancel = chart.onlostpointercapture = (e) => {
    if (e.pointerId === owner) cancel();
  };
  chart.onclick = (e) => {
    if (origin || drum) return;
    const svg = chart.querySelector("svg");
    if (!svg) return;
    const box = svg.getBoundingClientRect(),
      dx = e.clientX - box.x - box.width / 2,
      dy = e.clientY - box.y - box.height / 2;
    if (Math.hypot(dx, dy) < box.width * 0.19) return;
    const interval = (Math.round((6 * Math.atan2(dx, -dy)) / Math.PI) + 12) % 12;
    if (rest) {
      apply(tune(hit, 0, current() + interval <= 127 ? interval : interval - 12, 0));
      return;
    }
    const { voices, root: base } = harmony(hit.notes, preferred);
    const matching = voices.filter((v) => v.interval === interval);
    const voice = matching[(matching.findIndex((v) => v.index === index) + 1) % matching.length];
    if (voice) select(voice.index);
    else if (hit.notes.length < 8) {
      apply(addVoice(hit, index, (base + interval) % 12), hit.notes.length);
    }
  };
  root.onclick = (e) => {
    if (origin || !(e.target instanceof Element)) return;
    const button = e.target.closest("button");
    if (!button) return;
    const d = button.dataset;
    if (d.index !== undefined) select(Number(d.index));
    if ("close" in d) close();
    if ("fold" in d) shape(host.fold());
    if ("prev" in d) host.advance(-1);
    if ("next" in d) host.advance(1);
    if ("reading" in d) {
      const h = harmony(hit.notes, preferred);
      if (h.reading) preferred = h.readings[(h.readings.indexOf(h.reading) + 1) % h.readings.length]?.root;
      draw();
    }
    if ("add" in d && rest) apply(hit);
    else if ("add" in d && drum) host.hear(hit);
    else if ("add" in d && hit.notes.length < 8) apply(addVoice(hit, index), hit.notes.length);
    if ("erase" in d && !rest) apply(drum ? null : removeVoice(hit, index), Math.max(0, index - 1));
    if ("nudge" in d) nudge(0, Number(d.nudge));
  };
  function neighbor(e: MouseEvent) {
    return targets
      .filter((q) => q.step !== step && Math.hypot(e.clientX - q.x, e.clientY - q.y) < 20)
      .sort(
        (a, b) => Math.hypot(e.clientX - a.x, e.clientY - a.y) - Math.hypot(e.clientX - b.x, e.clientY - b.y),
      )[0];
  }
  field.onpointerup = (e) => {
    if (origin || e.target !== field) return;
    const near = neighbor(e);
    if (near) host.focus(near.step, near.member);
    else host.outside(e);
  };
  root.onwheel = (e) => {
    if (!visible() || origin || field.inert || e.ctrlKey || e.metaKey || e.altKey) {
      releaseWheel();
      return;
    }
    const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    if (!delta) return;
    if (e.timeStamp - wheelTime > wheelIdle) {
      scrolling = e.target === field && !neighbor(e) && host.openSky({ x: e.clientX, y: e.clientY });
    }
    wheelTime = e.timeStamp;
    if (!scrolling) return;
    e.preventDefault();
    // Keep the browser's full wheel stream, including momentum.
    if (e.deltaMode !== WheelEvent.DOM_DELTA_PIXEL) {
      drift = 0;
      host.advance(Math.sign(delta) * Math.max(1, Math.round(Math.abs(delta) / 3)));
      return;
    }
    const pixelsPerStep = 54;
    drift += delta;
    // Measure from the nearest step so reversing by a full step always moves one.
    const steps = Math.round(drift / pixelsPerStep);
    drift -= steps * pixelsPerStep;
    if (steps) host.advance(steps);
  };
  pad.onpointerdown = (e) => {
    if (origin || e.button !== 0) return;
    e.preventDefault();
    pad.setPointerCapture(e.pointerId);
    owner = e.pointerId;
    begin(e);
  };
  pad.onpointermove = (e) => {
    if (e.pointerId === owner) move(e);
  };
  pad.onpointerup = (e) => {
    if (e.pointerId === owner) {
      move(e);
      const tap = origin && Math.hypot(e.x - origin.x, e.y - origin.y) < 6;
      finish();
      if (tap) {
        if (rest) apply(hit);
        else host.hear(hit);
      }
    }
  };
  pad.onlostpointercapture = pad.onpointercancel = (e) => {
    if (e.pointerId === owner) cancel();
  };
  window.addEventListener("blur", cancel);
  return {
    open,
    place,
    close,
    cancel,
    shape,
    visible,
    begin,
    move,
    finish,
    key,
    active: () => origin !== undefined,
    voice: () => index,
    anchor: () => hit,
    releaseWheel,
    remember() {
      const selected = { hit, index, step, rest, preferred, drum };
      return (part: string, curved: boolean) => {
        open(selected.hit, selected.index, selected.step, part, curved, selected.rest, selected.drum);
        preferred = selected.preferred;
        if (preferred !== undefined) draw();
      };
    },
    isRest: () => rest,
  };
}
