export type Point = { x: number; y: number };
type Operation = "zoom" | "curl";
type Gesture = {
  move(amount: number): void;
  end(cancelled: boolean): void;
};
export type Navigation = (operation: Operation, origin: Point, inward: boolean) => Gesture | undefined;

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
      gesture = start(operation, origin, zoom > 0);
    }
    // One full move takes a little under a doubling in span or a 50° turn.
    gesture?.move(operation === "zoom" ? beyond(zoom, zoomSlop) / 0.68 : beyond(rotation, turnSlop) / 0.72);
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
