import { formatRelativeTime, getClips } from "./lib.js";
import { parseQuery, rankClips, renderPreview } from "./search.js";
import { SPOTLIGHT_CSS } from "./spotlight-styles.js";

const RESULT_LIMIT = 60;
const MARK_SVG = `
  <svg class="spot-mark" viewBox="0 0 100 100" aria-hidden="true">
    <circle cx="32" cy="30" r="10"></circle>
    <rect x="54" y="16" width="16" height="68" rx="5"></rect>
  </svg>
`;

export function applySpotlightStyles(root) {
  const style = document.createElement("style");
  style.textContent = SPOTLIGHT_CSS;
  root.appendChild(style);
}

export function mountSpotlight(root, { overlay = true, onClose, onCopy } = {}) {
  const layer = document.createElement("div");
  layer.className = overlay ? "layer" : "layer page";

  if (overlay) {
    const scrim = document.createElement("div");
    scrim.className = "scrim";
    scrim.addEventListener("click", () => controller.close());
    layer.appendChild(scrim);
  }

  const panel = document.createElement("div");
  panel.className = "spotlight";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", "Search copied text");

  const search = document.createElement("div");
  search.className = "spot-search";
  search.innerHTML = MARK_SVG;

  const input = document.createElement("input");
  input.className = "spot-input";
  input.type = "text";
  input.placeholder = "Search everything you've copied…";
  input.autocomplete = "off";
  input.spellcheck = false;
  search.appendChild(input);

  const esc = document.createElement("kbd");
  esc.className = "esc";
  esc.textContent = "esc";
  search.appendChild(esc);

  const dropdown = document.createElement("div");
  dropdown.className = "spot-dropdown";
  dropdown.hidden = true;

  const resultsEl = document.createElement("div");
  resultsEl.className = "spot-results";

  const foot = document.createElement("div");
  foot.className = "spot-foot";
  foot.innerHTML = `
    <div class="foot-hints">
      <span><kbd>↑</kbd><kbd>↓</kbd> navigate</span>
      <span><kbd>↵</kbd> copy</span>
      <span><kbd>⌘</kbd><kbd>↵</kbd> open source</span>
    </div>
    <div class="foot-meta">
      <span class="local-dot"></span>
      <span data-count>0 clips</span>
      <span class="foot-sep">·</span>
      <span>on this device</span>
    </div>
  `;

  dropdown.append(resultsEl, foot);
  panel.append(search, dropdown);
  layer.appendChild(panel);
  root.appendChild(layer);

  const toast = document.createElement("div");
  toast.className = "toast";
  toast.textContent = "Copied to clipboard";
  root.appendChild(toast);

  const countEl = foot.querySelector("[data-count]");
  let clips = [];
  let results = [];
  let activeIndex = 0;
  let browsing = false;
  let toastTimer = null;

  function showToast() {
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 1300);
  }

  function ranked() {
    return rankClips(clips, input.value);
  }

  function render() {
    const { tokens } = parseQuery(input.value);
    results = ranked();
    if (results.length) {
      activeIndex = Math.min(Math.max(activeIndex, 0), results.length - 1);
    } else {
      activeIndex = 0;
    }

    const showList = Boolean(input.value.trim()) || browsing;
    dropdown.hidden = !showList;
    resultsEl.textContent = "";
    countEl.textContent = tokens.length
      ? `${results.length} of ${clips.length} clips`
      : `${clips.length} clip${clips.length === 1 ? "" : "s"}`;

    if (!showList) return;

    if (!results.length) {
      const empty = document.createElement("div");
      empty.className = "row-empty";
      empty.textContent = clips.length
        ? "Nothing matches those words. Try fewer."
        : "Nothing captured yet. Copy some text on any page, then try again.";
      resultsEl.appendChild(empty);
      return;
    }

    for (const [index, { clip }] of results.slice(0, RESULT_LIMIT).entries()) {
      const row = document.createElement("button");
      row.type = "button";
      row.className = `row${index === activeIndex ? " is-active" : ""}`;

      const text = document.createElement("div");
      text.className = "row-text";
      renderPreview(text, clip.text, tokens, 220);
      row.appendChild(text);

      const meta = document.createElement("div");
      meta.className = "row-meta";

      const source = document.createElement("span");
      source.className = "row-source";
      const dot = document.createElement("span");
      dot.className = "source-dot";
      source.append(dot, document.createTextNode(clip.host || "unknown source"));
      if (clip.title) source.title = `${clip.title}\n${clip.url}`;
      meta.appendChild(source);

      const sep = document.createElement("span");
      sep.className = "row-sep";
      sep.textContent = "·";
      const time = document.createElement("span");
      time.textContent = formatRelativeTime(clip.capturedAt);
      meta.append(sep, time);
      row.appendChild(meta);

      row.addEventListener("mouseenter", () => {
        activeIndex = index;
        for (const node of resultsEl.children) node.classList.remove("is-active");
        row.classList.add("is-active");
      });
      row.addEventListener("click", () => {
        activeIndex = index;
        copyActive();
      });

      resultsEl.appendChild(row);
    }

    resultsEl.querySelector(".is-active")?.scrollIntoView?.({ block: "nearest" });
  }

  async function copyActive() {
    const current = results[activeIndex];
    if (!current) return;
    globalThis.__yellowPadSuppressCapture = Date.now();
    await navigator.clipboard.writeText(current.clip.text);
    showToast();
    onCopy?.(current.clip);
  }

  function openActive() {
    const current = results[activeIndex];
    const url = current?.clip.url;
    if (!url) return;
    chrome.runtime.sendMessage({ type: "open-url", url });
    if (overlay) controller.close();
  }

  function move(delta) {
    browsing = true;
    if (!results.length) {
      render();
      return;
    }
    activeIndex = (activeIndex + delta + results.length) % results.length;
    render();
  }

  function onKeyDown(event) {
    if (event.key === "Escape" || event.code === "Escape" || event.keyCode === 27) {
      event.preventDefault();
      event.stopPropagation();
      controller.close();
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      event.stopPropagation();
      move(1);
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      event.stopPropagation();
      move(-1);
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      if (event.metaKey || event.ctrlKey) openActive();
      else copyActive();
    }
  }

  input.addEventListener("input", () => {
    activeIndex = 0;
    browsing = Boolean(input.value.trim());
    render();
  });
  input.addEventListener("keydown", onKeyDown);

  const controller = {
    async open() {
      clips = await getClips();
      input.value = "";
      activeIndex = 0;
      browsing = false;
      render();
      requestAnimationFrame(() => input.focus());
    },
    close() {
      input.blur();
      onClose?.();
    },
    handleKey(event) {
      onKeyDown(event);
    },
    get input() {
      return input;
    },
  };

  return controller;
}
