import { approach, moonLayout } from "./compiled/targets.js";

export const action = (name, key, run, color, detail) => ({ name, key, run, color, detail });
const symbols = {
  "＋ Part": "＋",
  "＋ Section": "＋",
  "New section": "＋",
  "New blank": "＋",
  "Add note": "＋",
  "Step +": "＋",
  "Step −": "−",
  "Bar +": "＋",
  "Bar −": "−",
  Louder: "＋",
  Softer: "−",
  "Pitch +": "↑",
  "Pitch −": "↓",
  "Open JSON": "↑",
  "Save JSON": "↓",
  "Export WAV": "≈",
  Unroll: "⇥",
  Curl: "↶",
  Slice: "◔",
  Trace: "◎",
  "End trace": "◎",
  "More…": "···",
  "Listen…": "♪",
  "Play here": "▷",
  Hear: "♪",
  "Combine…": "⊕",
  "‹ Back": "‹",
  Reverse: "↶",
  "Repeat linked": "↻",
  Erase: "×",
  Remove: "×",
  Cancel: "×",
  Inherit: "↩",
  "Pull out": "↗",
  Rename: "✎",
  Pin: "◇",
  Unpin: "◆",
  Open: "↗",
};
function element(tag, cls, text) {
  const el = document.createElement(tag);
  el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
}
export function radialMenu(host, report, scene, repaint) {
  const stack = [];
  let buttons = [],
    current = -1,
    layout,
    readout,
    resting,
    steering = false,
    aimed = false,
    armed = false;
  const visible = () => stack.length > 0;
  const trigger = document.getElementById("actions");
  function close() {
    if (!visible()) return;
    stack.length = 0;
    buttons = [];
    current = -1;
    steering = aimed = armed = false;
    host.hidden = true;
    host.classList.remove("steering");
    repaint();
    host.replaceChildren();
    document.body.classList.remove("choosing");
    trigger.setAttribute("aria-expanded", "false");
  }
  function back() {
    if (stack.length < 2) return close();
    stack.pop();
    paint();
  }
  function push(build) {
    stack.push({ build, page: 0 });
    paint();
  }
  function invoke(entry) {
    try {
      entry.run();
    } catch (e) {
      close();
      report(e.message);
    }
  }
  function page(dir) {
    const state = stack.at(-1);
    if (!state?.pages || state.pages === 1) return;
    state.page = (state.page + state.pages + dir) % state.pages;
    paint();
  }
  function select(index, strength = 1, active = true) {
    const target = buttons[index];
    if (current !== index) {
      const prev = buttons[current];
      if (prev) {
        prev.button.style.removeProperty("--growth");
        prev.button.classList.remove("lit");
      }
      current = index;
    }
    armed = !!target && active;
    if (target) {
      target.button.style.setProperty("--growth", String(strength));
      target.button.classList.toggle("lit", armed);
    }
    const message = armed
      ? target.action.detail || target.action.name
      : steering
        ? "Slide toward an action"
        : resting;
    if (readout.textContent !== message) readout.textContent = message;
  }
  function aim(p) {
    if (!visible() || !steering) return;
    const a = approach(layout, layout.targets, p);
    const index = a.index < 0 ? -1 : buttons.findIndex((b) => b.slot === a.index);
    select(index, a.strength, a.armed);
    if (a.index >= 0 && a.armed) aimed = true;
  }
  function begin() {
    if (!visible() || !buttons.length) return false;
    steering = true;
    host.classList.add("steering");
    select(-1);
    aimed = armed = false;
    return true;
  }
  function release(p) {
    if (!steering) return;
    aim(p);
    steering = false;
    host.classList.remove("steering");
    if (armed) invoke(buttons[current].action);
    else if (aimed) close();
    else select(-1);
  }
  function paint() {
    const state = stack.at(-1);
    if (!state) return;
    const { title, caption, items, field, fixed } = state.build();
    const { w, h, planet, neighbors } = scene();
    const small = w < 720 || h < 520;
    const choices = fixed && !small ? items : items.filter(Boolean);
    const limit = small ? (h < 510 ? 6 : 8) : choices.length <= 12 ? 12 : 8;
    state.pages = Math.max(1, Math.ceil(choices.length / limit));
    state.page = Math.min(state.page, state.pages - 1);
    const list = choices.slice(state.page * limit, (state.page + 1) * limit);
    layout = moonLayout(w, h, list.length, planet, neighbors);
    host.style.setProperty("--height", h + "px");
    host.style.setProperty("--x", layout.x + "px");

    const input = host.querySelector("input");
    if (field && input && document.activeElement === input) return;
    host.hidden = false;
    repaint();
    trigger.setAttribute("aria-expanded", "true");
    document.body.classList.add("choosing");
    const wheel = element("div", "wheel");
    wheel.setAttribute("role", "group");
    wheel.setAttribute("aria-label", title);
    wheel.classList.toggle("compact", small);
    wheel.classList.toggle("rows", !!layout.rows);
    const dock = element("div", "orbit-dock");
    resting = caption && caption !== title ? caption + " · " + title : title;
    readout = element("span", "readout", resting);
    readout.setAttribute("aria-live", "polite");
    dock.append(readout);
    if (state.pages > 1) {
      for (const sign of [-1, 1]) {
        const arrow = element("button", "page", sign < 0 ? "‹" : "›");
        arrow.onclick = () => page(sign);
        arrow.setAttribute("aria-label", sign < 0 ? "Previous page" : "Next page");
        dock.append(arrow);
        if (sign < 0) dock.append(element("span", "number", state.page + 1 + " / " + state.pages));
      }
    }
    const retreat = element("button", "retreat", stack.length > 1 ? "‹ Back" : "Close");
    retreat.onclick = back;
    dock.append(retreat);
    wheel.append(dock);
    current = -1;
    buttons = [];
    armed = false;
    if (field) {
      const form = element("form", "naming");
      const name = element("input", "name-field");
      name.value = field.value;
      name.maxLength = 45;
      name.setAttribute("aria-label", "Name");
      form.onsubmit = (e) => {
        e.preventDefault();
        const text = name.value.trim();
        if (!text) return name.focus();
        close();
        field.save(text);
      };
      name.onkeydown = (e) => {
        e.stopPropagation();
        if (e.key === "Escape") back();
      };
      form.append(name, element("button", "save-name", "Save"));
      wheel.append(form);
      host.replaceChildren(wheel);
      name.focus();
      name.select();
      return;
    }
    const used = new Set(list.map((a) => a?.key?.toLowerCase()));
    list.forEach((a, i) => {
      if (!a) return;
      const key = a.key ?? [..."1234567890-="].find((k) => !used.has(k));
      used.add(key.toLowerCase());
      const t = layout.targets[i];
      const button = element("button", "moon");
      button.setAttribute("aria-label", a.name);
      button.setAttribute("aria-keyshortcuts", key);
      button.style.left = t.x + "px";
      button.style.top = t.y + "px";
      if (a.color) button.style.setProperty("--tone", a.color);
      const disc = element("span", "disc");
      disc.append(
        element("span", "sign", symbols[a.name] ?? a.name.slice(0, 1)),
        element("kbd", "shortcut", key === "delete" ? "Del" : key.toUpperCase()),
      );
      const label = element("span", "moon-name", a.name);
      label.style.setProperty("--side", String(t.side));
      const half = Math.min(46, 5 + a.name.length * 3.2);
      label.style.setProperty("--nudge", Math.max(0, half - t.x) - Math.max(0, t.x + half - w) + "px");
      button.append(disc, label);
      const index = buttons.length;
      button.onclick = () => invoke(a);
      button.onfocus = button.onpointerenter = () => {
        if (!steering) select(index);
      };
      button.onblur = button.onpointerleave = () => {
        if (!steering && current === index) select(-1);
      };
      buttons.push({ button, key: key.toLowerCase(), action: a, slot: i });
      wheel.append(button);
    });
    host.replaceChildren(wheel);
  }
  // Only the moons are hit targets. The very same press can return to a
  // note, a transport control or a different menu.
  function outside(e) {
    if (!visible() || host.contains(e.target)) return;
    close();
  }
  document.addEventListener("pointerdown", outside, true);
  window.addEventListener("blur", close);
  function key(k, e) {
    if (!visible() || e.metaKey || e.ctrlKey || e.altKey) return false;
    if (steering) return k !== " ";
    if (k === "escape" || k === "backspace") back();
    else if (k === "q") close();
    else if (k === "[" || k === "]") page(k === "[" ? -1 : 1);
    else if (k.startsWith("arrow") || k === "tab") {
      const dir = k === "arrowleft" || k === "arrowup" || e.shiftKey ? -1 : 1;
      const next =
        current < 0 ? (dir > 0 ? 0 : buttons.length - 1) : (current + dir + buttons.length) % buttons.length;
      buttons[next]?.button.focus({ preventScroll: true });
    } else if (k === "enter") buttons[current]?.button.click();
    else if (k === " ") return false;
    else buttons.find((b) => b.key === k)?.button.click();
    return true;
  }
  return { push, close, back, visible, key, refresh: paint, begin, aim, release, steering: () => steering };
}
