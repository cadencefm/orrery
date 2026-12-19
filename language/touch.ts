import { type Navigation, navigation, type Point, trackpad } from "./navigation.ts";

type Surface = {
  ready(): boolean;
  canNavigate(): boolean;
  releaseNote(): void;
  navigate: Navigation;
  onNote(e: PointerEvent): boolean;
  inspect(e: PointerEvent): void;
  hub(e: PointerEvent): boolean;
  openWheel(): boolean;
  steer(p: Point): void;
  choose(p: Point): void;
  dismiss(): void;
  start(e: PointerEvent, sweep: boolean): void;
  move(e: PointerEvent): void;
  finish(e: PointerEvent): void;
  cancel(): void;
  hint(e: PointerEvent | null): void;
  hold(e: PointerEvent): void;
  play(): void;
  fold(open: boolean): void;
  turn(fraction: number): void;
};
const pt = (e: PointerEvent) => ({ x: e.clientX, y: e.clientY });
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const slop = 8,
  wait = 420;

// Keep a touch provisional until we know whether it is a tap, sweep or
// two-finger gesture. Only the owner of a drag can move or finish it.
export function pointers(canvas: HTMLCanvasElement, detail: HTMLElement, host: Surface) {
  const contacts = new Map<number, Point>();
  let mouse: number | undefined;
  let view: ReturnType<typeof navigation> | undefined;
  const cancelTrackpad = trackpad(
    [canvas, detail],
    () => !contacts.size && mouse === undefined && host.canNavigate(),
    host.navigate,
  );
  let first: PointerEvent | undefined, timer: number | undefined;
  let mode:
    | "detail"
    | "idle"
    | "center"
    | "steer"
    | "pending"
    | "hold"
    | "drag"
    | "pair"
    | "pinch"
    | "turn"
    | "drain" = "idle";
  let span = 0,
    angle = 0,
    turn = 0,
    started = 0,
    swipe = false,
    spread = false;
  function geometry() {
    const [a, b] = contacts.values();
    if (!a || !b) return;
    return {
      span: distance(a, b),
      angle: Math.atan2(b.y - a.y, b.x - a.x),
      center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    };
  }
  function clearTimer() {
    window.clearTimeout(timer);
    if (mode === "hold") host.hint(null);
  }
  function cancel() {
    cancelTrackpad();
    view?.end(true);
    view = undefined;
    clearTimer();
    if (mode === "steer") host.dismiss();
    if (mode === "drag" || mode === "turn" || mouse !== undefined) host.cancel();
    mouse = undefined;
    first = undefined;
    mode = contacts.size ? "drain" : "idle";
  }
  function begin(e: PointerEvent) {
    if (e.pointerType !== "touch" && !host.hub(e) && !host.onNote(e)) {
      if (!contacts.size && mouse === undefined) {
        mouse = e.pointerId;
        canvas.setPointerCapture(e.pointerId);
        host.start(e, false);
      }
      return;
    }
    if (mouse !== undefined) return;
    if (e.currentTarget === detail) {
      if (!contacts.size) {
        mode = "detail";
        first = e;
        started = e.timeStamp;
        contacts.set(e.pointerId, pt(e));
        return;
      }
      e.stopPropagation();
      e.preventDefault();
    }
    canvas.setPointerCapture(e.pointerId);
    contacts.set(e.pointerId, pt(e));
    if (mode === "drain") return;
    if (contacts.size === 1) {
      if (!host.ready()) {
        mode = "drain";
        return;
      }
      mode = host.hub(e) ? "center" : "pending";
      first = e;
      started = e.timeStamp;
      swipe = false;
      timer = window.setTimeout(() => {
        if (mode === "center") {
          mode = host.ready() && host.openWheel() ? "steer" : "drain";
        } else if (mode === "pending") {
          if (host.ready() && host.onNote(e)) {
            mode = "drag";
            host.inspect(e);
            return;
          }
          mode = "hold";
          host.hint(e);
        }
      }, wait);
    } else if (contacts.size === 2) {
      clearTimer();
      if (mode === "steer") {
        cancel();
        return;
      }
      swipe = mode === "drag";
      if (mode === "detail" || !detail.hidden) {
        host.releaseNote();
        if (first) canvas.setPointerCapture(first.pointerId);
      } else if (swipe) host.cancel();
      const pair = geometry();
      if (pair && host.canNavigate()) {
        view = navigation(host.navigate, pair.center);
      } else if (!pair || !host.ready()) {
        mode = "drain";
        return;
      }
      mode = "pair";
      span = pair.span;
      angle = pair.angle;
      turn = 0;
    } else cancel();
  }
  function move(e: PointerEvent) {
    if (e.pointerType !== "touch" && !contacts.has(e.pointerId)) {
      if (!contacts.size && (mouse === undefined || mouse === e.pointerId)) host.move(e);
      return;
    }
    if (!contacts.has(e.pointerId) || mode === "drain" || !first) return;
    contacts.set(e.pointerId, pt(e));
    if (mode === "detail") return;
    if (mode === "steer") {
      host.steer(pt(e));
      return;
    }
    if (mode === "center" && !host.hub(e)) {
      cancel();
      return;
    }
    if (mode === "center") return;
    const pair = geometry();
    if (pair) {
      const delta = pair.angle - angle;
      angle = pair.angle;
      turn += Math.atan2(Math.sin(delta), Math.cos(delta));
      const change = pair.span - span;
      if (Math.abs(change) > 10 || Math.abs(turn) > 0.1) swipe = true;
      if (view) {
        if (view.move(pair.span / Math.max(1, span), span >= 38 ? turn : 0)) swipe = true;
        return;
      }
      if (mode === "pair") {
        if (Math.abs(change) > Math.max(25, span * 0.18)) {
          mode = "pinch";
          spread = change > 0;
        } else if (span >= 45 && Math.abs(turn) > 0.24) mode = "turn";
      }
      if (mode === "turn") host.turn(turn / (2 * Math.PI));
      return;
    }
    if (mode !== "drag") {
      if (distance(pt(first), pt(e)) < slop) return;
      const sweep = mode === "hold";
      clearTimer();
      mode = "drag";
      host.start(first, sweep);
    }
    host.move(e);
  }
  function finish(e: PointerEvent) {
    if (e.pointerType !== "touch" && !contacts.has(e.pointerId)) {
      if (mouse === e.pointerId) {
        mouse = undefined;
        host.finish(e);
      }
      return;
    }
    if (!contacts.has(e.pointerId)) return;
    clearTimer();
    view?.end();
    view = undefined;
    const previous = mode;
    contacts.delete(e.pointerId);
    mode = contacts.size ? "drain" : "idle";
    if (!first || previous === "drain") return;
    const origin = first;
    first = undefined;
    if (previous === "steer") {
      host.choose(pt(e));
      return;
    }
    if (previous === "pending") {
      host.start(origin, false);
      host.finish(origin);
    } else if (previous === "hold") host.hold(origin);
    else if (previous === "drag" || previous === "turn") host.finish(e);
    else if (previous === "pinch") host.fold(spread);
    else if (previous === "pair" && !swipe && e.timeStamp - started < wait) host.play();
  }
  function lost(e: PointerEvent) {
    if (contacts.delete(e.pointerId) || mouse === e.pointerId) cancel();
  }
  // A menu can open beneath a lifting finger. Consume the compatibility
  // click so the same contact cannot also invoke a freshly drawn petal.
  canvas.addEventListener("touchstart", (event) => event.preventDefault(), { passive: false });
  // A first finger can still play a note or tap a satellite. Once a
  // second arrives the sky captures both, even if the detail folds away.
  detail.addEventListener(
    "pointerdown",
    (e) => {
      if (e.pointerType === "touch") begin(e);
    },
    true,
  );
  detail.addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerType === "touch") move(e);
    },
    true,
  );
  detail.addEventListener(
    "pointerup",
    (e) => {
      if (e.pointerType === "touch") finish(e);
    },
    true,
  );
  detail.addEventListener("pointercancel", lost, true);
  detail.addEventListener(
    "touchstart",
    (e) => {
      if (e.touches.length > 1) e.preventDefault();
    },
    { passive: false },
  );
  canvas.onpointerdown = begin;
  canvas.onpointermove = move;
  canvas.onpointerup = finish;
  canvas.onpointercancel = lost;
  canvas.onlostpointercapture = lost;
  window.addEventListener("blur", () => {
    contacts.clear();
    cancel();
  });
  return cancel;
}
