import { type Binding, lex, parseBinding, type Range } from "./phrase.ts";

type Neighbor = { id: string; label: string };
type Focus = {
  id: string;
  title: string;
  text: string;
  instrument: boolean;
  canPatch: boolean;
  signal: string;
  length: number;
  phase: number;
  step: number;
  inputs: Neighbor[];
  uses: Neighbor[];
};
type Host = {
  resize(): void;
  go(id: string): void;
  change(text: string, continuing: boolean): void;
  select(step: number): void;
  switchMode(instrument: boolean): void;
};
function element<T extends HTMLElement>(id: string) {
  const el = document.getElementById(id);
  if (!el) throw Error("Missing " + id);
  return el as T;
}
function ranges(b: Binding) {
  const slots = new Map<number, Range>();
  if (b.base.kind === "pattern")
    b.base.cells.forEach((cell, i) => {
      slots.set(i, cell);
    });
  for (const s of b.steps) if (s.op === "set") slots.set(Number(s.index.text), s.cell);
  return slots;
}
function paint(ink: HTMLElement, text: string, selected: Range | undefined) {
  const bits: Node[] = [];
  let last = 0;
  for (const { text: t, start, end } of lex(text)) {
    const token = document.createElement("span");
    token.textContent = t;
    token.className = t.startsWith("//")
      ? "comment"
      : /^[A-G]|^\d|^-/.test(t)
        ? "note"
        : t === "|" || t === "=" || t === "."
          ? "punctuation"
          : "";
    token.dataset.start = String(start);
    if (selected && start >= selected.start && end <= selected.end) token.classList.add("selected");
    bits.push(document.createTextNode(text.slice(last, start)), token);
    last = end;
  }
  bits.push(document.createTextNode(text.slice(last) + "\n"));
  ink.replaceChildren(...bits);
}

export function sourceLens(host: Host) {
  const panel = element("source-panel"),
    button = element("source-button"),
    input = element<HTMLTextAreaElement>("phrase"),
    ink = element("source-ink"),
    status = element("source-status"),
    nearby = element("source-links");
  let focus: Focus | undefined,
    slots = new Map<number, Range>(),
    lastEdit = 0;
  let pending = false;
  const active = () => !panel.hidden;
  function scroll() {
    ink.scrollTop = input.scrollTop;
    ink.scrollLeft = input.scrollLeft;
  }
  function display() {
    const here = focus;
    if (!here) return;
    slots = here.instrument ? new Map() : ranges(parseBinding(here.text));
    const index = (((here.step - here.phase) % here.length) + here.length) % here.length;
    const selected = slots.get(index);
    paint(ink, here.text, selected);
    scroll();
    input.removeAttribute("aria-invalid");
    status.textContent = here.instrument
      ? here.signal
      : here.length + " steps" + (here.inputs.length ? " · " + (selected ? "Local edit" : "Linked") : "");
  }
  function select() {
    if (!focus || pending) return;
    for (const [i, r] of slots) {
      if (input.selectionStart < r.start || input.selectionStart > r.end) continue;
      const { phase, length } = focus;
      const step = (((i + phase) % length) + length) % length;
      if (i < length && focus.step !== step) {
        focus.step = step;
        host.select(step);
        display();
      }
      break;
    }
  }
  let lit: HTMLElement | null = null;
  function illuminate(step: number) {
    if (!active() || pending || !focus?.text) return;
    const raw =
      step < 0 ? undefined : slots.get((((step - focus.phase) % focus.length) + focus.length) % focus.length);
    if (raw && lit?.isConnected && Number(lit.dataset.start) === raw.start) return;
    lit?.classList.remove("playing");
    lit = raw ? ink.querySelector<HTMLElement>(`[data-start="${raw.start}"]`) : null;
    lit?.classList.add("playing");
  }
  function reset() {
    pending = false;
    lastEdit = 0;
    if (focus?.text) {
      input.value = focus.text;
      display();
    }
  }
  function reveal() {
    if (!focus?.text || pending) return;
    const { step, phase, length } = focus;
    const r = slots.get((((step - phase) % length) + length) % length);
    if (r) input.setSelectionRange(r.start, r.end);
  }
  function links(heading: string, items: Neighbor[]) {
    if (!items.length) return;
    const group = document.createElement("div");
    const tag = document.createElement("small");
    tag.textContent = heading;
    group.append(tag);
    for (const item of items) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = item.label;
      b.onclick = () => {
        if (!pending) host.go(item.id);
        else input.focus();
      };
      group.append(b);
    }
    nearby.append(group);
  }
  function show(next: Focus) {
    const moved = focus?.id !== next.id || focus?.instrument !== next.instrument;
    for (const [id, active] of [
      ["source-instrument", next.instrument],
      ["source-phrase", !next.instrument],
    ] as const) {
      const b = element<HTMLButtonElement>(id);
      b.hidden = !next.canPatch;
      b.setAttribute("aria-pressed", String(active));
      b.onclick = () => {
        if (!pending) host.switchMode(id === "source-instrument");
        else input.focus();
      };
    }
    focus = next;
    if (!active()) return;
    if (moved) {
      lastEdit = 0;
      pending = false;
    }
    element("source-name").textContent = next.title;
    input.setAttribute("aria-label", next.instrument ? "Instrument definition" : "Phrase definition");
    input.hidden = ink.hidden = !next.text;
    nearby.replaceChildren();
    links("From", next.inputs);
    links(next.text ? "Used by" : "Parts", next.uses);
    if (!next.text) {
      status.textContent = "Choose a part to edit its phrase";
      return;
    }
    if (pending) return;
    if (input.value !== next.text || moved) {
      input.value = next.text;
      if (moved) input.scrollTop = input.scrollLeft = 0;
    }
    display();
  }
  function toggle() {
    if (pending) {
      input.focus();
      return;
    }
    panel.hidden = !panel.hidden;
    button.setAttribute("aria-pressed", String(active()));
    document.body.classList.toggle("with-source", active());
    host.resize();
    if (!active()) element("sky").focus({ preventScroll: true });
  }
  function locate(range: Range) {
    if (pending) return;
    if (!document.body.classList.contains("touch")) input.focus({ preventScroll: true });
    input.setSelectionRange(range.start, range.end);
    input.scrollTop = Math.max(
      0,
      (input.value.slice(0, range.start).split("\n").length - 3) *
        parseFloat(getComputedStyle(input).lineHeight),
    );
    scroll();
  }
  input.oninput = () => {
    if (!focus) return;
    const now = performance.now();
    try {
      pending = false;
      host.change(input.value, lastEdit > 0 && now - lastEdit < 850);
      lastEdit = now;
      select();
    } catch (err) {
      pending = true;
      ink.textContent = input.value + "\n";
      input.setAttribute("aria-invalid", "true");
      status.textContent = (err instanceof Error ? err.message : "Invalid phrase") + " · Esc restores";
    }
  };
  input.onblur = () => {
    lastEdit = 0;
  };
  input.onscroll = scroll;
  input.onkeyup = input.onclick = select;
  if (document.body.classList.contains("touch")) element("source-close").textContent = "Done";
  element("source-close").onclick = () => (pending ? reset() : toggle());
  return {
    show,
    active,
    toggle,
    reset,
    reveal,
    illuminate,
    locate,
    unfinished: () => pending,
    offset: () => panel.offsetHeight,
  };
}
