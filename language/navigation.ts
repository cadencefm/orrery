export type Point = { x: number; y: number };
type Operation = "zoom" | "curl";
type Gesture = {
  move(amount: number): void;
  end(cancelled: boolean): void;
};
export type Navigation = (operation: Operation, origin: Point) => Gesture | undefined;

// Decide once per contact pair. Rotation is positive clockwise in screen coordinates.
// Scale is logarithmic so a spread and the corresponding pinch retrace the same path.
export function navigation(start: Navigation, origin: Point) {
  let gesture: Gesture | undefined;
  let operation: Operation | undefined;
  const zoomSlop = 0.14,
    turnSlop = 0.14;
  const beyond = (v: number, slop: number) => Math.sign(v) * Math.max(0, Math.abs(v) - slop);
  function move(scale: number, rotation: number) {
    if (!Number.isFinite(scale) || !Number.isFinite(rotation)) return false;
    const zoom = Math.log2(Math.max(0.01, scale));
    if (!operation) {
      if (Math.abs(zoom) <= zoomSlop && Math.abs(rotation) <= turnSlop) return false;
      operation = Math.abs(zoom) / zoomSlop > Math.abs(rotation) / turnSlop ? "zoom" : "curl";
      gesture = start(operation, origin);
    }
    // One full move takes a little under a doubling in span or a 50° turn.
    gesture?.move(operation === "zoom" ? beyond(zoom, zoomSlop) / 0.8 : beyond(rotation, turnSlop) / 0.72);
    return true;
  }
  return { move, end: (cancelled = false) => gesture?.end(cancelled) };
}

// Some trackpads supply a scale through wheel events, others also report rotation.
export function trackpad(elements: HTMLElement[], enabled: () => boolean, start: Navigation) {
  let current: ReturnType<typeof navigation> | undefined;
  let native = false,
    scale = 1,
    timer: number | undefined;
  function finish(cancelled = false) {
    window.clearTimeout(timer);
    current?.end(cancelled);
    current = undefined;
    native = false;
    scale = 1;
  }
  for (const el of elements) {
    el.addEventListener(
      "wheel",
      (e) => {
        if (!e.ctrlKey || (!current && !enabled())) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        if (native) return;
        current ??= navigation(start, { x: e.clientX, y: e.clientY });
        scale *= Math.exp(-e.deltaY * 0.01);
        current.move(scale, 0);
        window.clearTimeout(timer);
        timer = window.setTimeout(() => finish(), 150);
      },
      { capture: true, passive: false },
    );
    el.addEventListener(
      "gesturestart",
      (event) => {
        if (!enabled() || current) return;
        const e = event as MouseEvent;
        e.preventDefault();
        native = true;
        current = navigation(start, { x: e.clientX, y: e.clientY });
      },
      { passive: false },
    );
    el.addEventListener(
      "gesturechange",
      (event) => {
        if (!native) return;
        event.preventDefault();
        const e = event as Event & { scale: number; rotation: number };
        current?.move(e.scale ?? 1, ((e.rotation ?? 0) * Math.PI) / 180);
      },
      { passive: false },
    );
    el.addEventListener(
      "gestureend",
      (event) => {
        if (!native) return;
        event.preventDefault();
        finish();
      },
      { passive: false },
    );
  }
  return () => finish(true);
}

// Keep one path in each direction from the point the fingers landed.
// Each edge chooses its target once. Retracing it restores the same layer,
// even if the transport has moved to a different section.
export function zoomPath<Stop, Edge extends { crossAt: number }>(host: {
  capture(): Stop;
  restore(stop: Stop): void;
  plan(inward: boolean): Edge | undefined;
  enter(edge: Edge): void;
  preview(edge: Edge, progress: number): void;
  settle(cancelled: boolean): void;
}) {
  type Level = { stop: Stop; edge?: Edge; next?: Level };
  const origin = host.capture();
  const inward: Level = { stop: origin },
    outward: Level = { stop: origin };
  let shown = origin;
  function show(level: Level) {
    if (shown !== level.stop) host.restore(level.stop);
    shown = level.stop;
  }
  function move(delta: number) {
    let level = delta > 0 ? inward : outward;
    for (let remaining = Math.abs(delta); remaining > 0; remaining--) {
      if (!level.edge) {
        show(level);
        const edge = host.plan(delta > 0);
        if (!edge) break;
        level.edge = edge;
      }
      const edge = level.edge;
      if (remaining >= edge.crossAt) {
        if (!level.next) {
          show(level);
          host.enter(edge);
          shown = host.capture();
          level.next = { stop: shown };
        }
        level = level.next;
      }
      if (remaining < 1) {
        show(level);
        host.preview(edge, remaining);
        return;
      }
    }
    show(level);
  }
  return {
    move,
    end(cancelled: boolean) {
      if (cancelled) show(inward);
      host.settle(cancelled);
    },
  };
}
