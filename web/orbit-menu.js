// Menus are built on demand. A page is a function so that returning from a
// sub-menu re-reads the current selection, including edits made while playing.
export const action = (name, key, run, color, detail) => ({ name, key, run, color, detail });

export function radialMenu(host, report) {
  let stack = [],
    anchor,
    buttons = [],
    current = -1;
  const visible = () => stack.length > 0;
  function close() {
    stack = [];
    buttons = [];
    current = -1;
    host.hidden = true;
    host.replaceChildren();
  }
  function back() {
    if (stack.length < 2) return close();
    stack.pop();
    paint();
  }
  function push(build, at) {
    if (!visible()) anchor = at;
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
  function element(tag, cls, text) {
    const el = document.createElement(tag);
    el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
  }
  function paint() {
    const state = stack.at(-1);
    if (!state) return;
    const { title, caption, items, field, fixed } = state.build();
    const small = innerWidth < 720 || innerHeight < 520;
    const choices = fixed && !small ? items : items.filter(Boolean);
    const limit = small ? (innerHeight < 510 ? 6 : 8) : choices.length <= 12 ? 12 : 8;
    state.pages = Math.max(1, Math.ceil(choices.length / limit));
    state.page = Math.min(state.page, state.pages - 1);
    const list = choices.slice(state.page * limit, (state.page + 1) * limit);
    const count = list.length,
      wide = count > 8;
    const rx = small ? Math.min(215, (innerWidth - 118) / 2) : wide ? 274 : count > 5 ? 211 : 184;
    const ry = small ? Math.min(216, (innerHeight - 80) / 2) : wide ? 208 : count > 5 ? 171 : 143;
    const width = field ? 315 : rx * 2 + (small ? 106 : 161),
      height = field ? 204 : ry * 2 + (small ? 60 : 76);
    const scale = Math.min(1, (innerWidth - 12) / width, (innerHeight - 16) / height);
    const bound = (v, extent, max) =>
      Math.min(Math.max(v, (extent * scale) / 2 + 5), max - (extent * scale) / 2 - 5);
    const x = bound((!small && anchor?.x) || innerWidth / 2, width, innerWidth);
    const y = bound((!small && anchor?.y) || innerHeight / 2, height, innerHeight);
    const input = host.querySelector("input");
    if (input && document.activeElement === input) {
      const previous = host.querySelector(".wheel");
      previous.style.setProperty("--scale", scale);
      host.style.setProperty("--x", x + "px");
      host.style.setProperty("--y", y + "px");
      return;
    }
    host.hidden = false;
    host.style.setProperty("--x", x + "px");
    host.style.setProperty("--y", y + "px");
    const wheel = element("div", state.shown ? "wheel steady" : "wheel");
    wheel.style.setProperty("--scale", scale);
    wheel.setAttribute("role", "group");
    wheel.setAttribute("aria-label", title);
    wheel.classList.toggle("compact", small);
    const path = element("div", "orbit-path");
    path.style.width = rx * 2 + "px";
    path.style.height = ry * 2 + "px";
    const hub = element("div", "wheel-hub");
    const center = element("strong", "", title);
    const hint = element("span", "wheel-caption", caption);
    const retreat = element("button", "retreat", stack.length > 1 ? "‹ Back" : "Close");
    retreat.append(element("kbd", "", "Esc"));
    retreat.onclick = back;
    hub.append(hint, center);
    if (state.pages > 1) {
      const pages = element("div", "pages");
      for (const sign of [-1, 1]) {
        const arrow = element("button", "", sign < 0 ? "‹" : "›");
        arrow.onclick = () => page(sign);
        arrow.setAttribute("aria-label", sign < 0 ? "Previous page" : "Next page");
        arrow.title = sign < 0 ? "Previous page [" : "Next page ]";
        pages.append(arrow);
        if (sign < 0) pages.append(element("span", "", state.page + 1 + " / " + state.pages));
      }
      hub.append(pages);
    }
    hub.append(retreat);
    current = -1;
    buttons = [];
    if (field) {
      hub.classList.add("naming");
      const input = element("input", "name-field");
      input.value = field.value;
      input.maxLength = 45;
      input.setAttribute("aria-label", "Name");
      const save = element("button", "save-name", "Save ↵");
      save.onclick = () => {
        const name = input.value.trim();
        if (!name) return input.focus();
        close();
        field.save(name);
      };
      input.onkeydown = (e) => {
        e.stopPropagation();
        if (e.key === "Escape") {
          input.blur();
          back();
        }
        if (e.key === "Enter") save.click();
      };
      center.replaceWith(input, save);
      wheel.append(hub);
      host.replaceChildren(wheel);
      input.focus();
      input.select();
      return;
    }
    wheel.append(path, hub);
    const used = new Set(list.map((a) => a?.key?.toLowerCase()));
    list.forEach((a, i) => {
      if (!a) return;
      const key = a.key ?? [..."1234567890-="].find((k) => !used.has(k));
      used.add(key.toLowerCase());
      const angle = (i * Math.PI * 2) / count;
      const petal = element("button", "petal");
      petal.setAttribute("aria-label", a.name);
      petal.setAttribute("aria-keyshortcuts", key);
      petal.style.setProperty("--dx", Math.sin(angle) * rx + "px");
      petal.style.setProperty("--dy", -Math.cos(angle) * ry + "px");
      if (a.color) petal.style.setProperty("--tone", a.color);
      petal.append(
        element("span", "", a.name),
        element("kbd", "", key === "delete" ? "Del" : key.toUpperCase()),
      );
      petal.onclick = () => invoke(a);
      const show = () => {
        center.textContent = a.detail || title;
        hint.textContent = a.detail && a.detail !== a.name ? a.name : caption;
      };
      const reset = () => {
        center.textContent = title;
        hint.textContent = caption;
      };
      petal.onpointerenter = show;
      petal.onfocus = show;
      petal.onpointerleave = petal.onblur = reset;
      buttons.push({ petal, key: key.toLowerCase() });
      wheel.append(petal);
    });
    host.replaceChildren(wheel);
    state.shown = true;
  }
  host.onpointerdown = (e) => {
    if (e.target === host) close();
  };
  host.oncontextmenu = (e) => {
    e.preventDefault();
    close();
  };
  function key(k, e) {
    if (!visible()) return false;
    if (e.metaKey || e.ctrlKey || e.altKey) return false;
    if (k === "escape" || k === "backspace") back();
    else if (k === "q") close();
    else if (k === "[" || k === "]") page(k === "[" ? -1 : 1);
    else if (k.startsWith("arrow") || k === "tab") {
      const dir = k === "arrowleft" || k === "arrowup" || e.shiftKey ? -1 : 1;
      current =
        current < 0 ? (dir > 0 ? 0 : buttons.length - 1) : (current + buttons.length + dir) % buttons.length;
      buttons[current]?.petal.focus({ preventScroll: true });
    } else if (k === "enter") buttons[current]?.petal.click();
    else if (k === " ") return false;
    else buttons.find((b) => b.key === k)?.petal.click();
    return true;
  }
  return { push, close, back, visible, key, refresh: paint };
}
