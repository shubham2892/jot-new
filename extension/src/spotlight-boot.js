/**
 * Self-contained Spotlight boot. Must not close over module scope so
 * chrome.scripting.executeScript({ func: yellowPadSpotlightBoot }) can inject it.
 */
export function yellowPadSpotlightBoot() {
  if (window !== window.top) return;
  if (
    globalThis.__yellowPadSpotlightReady &&
    typeof globalThis.__yellowPadSpotlightToggle === "function"
  ) {
    return;
  }

  const HOST_ID = "yellow-pad-spotlight-host";
  const RESULT_LIMIT = 60;
  const CSS = "\n:host, :root {\n  color-scheme: light dark;\n  --bg-primary: 240 8% 96%;\n  --bg-secondary: 240 6% 93%;\n  --bg-tertiary: 240 6% 90%;\n  --bg-elevated: 240 10% 99%;\n  --accent: 174 72% 36%;\n  --accent-hover: 174 72% 30%;\n  --text-primary: 240 10% 12%;\n  --text-secondary: 240 6% 38%;\n  --text-muted: 240 5% 50%;\n  --border: 240 8% 86%;\n  --success: 174 50% 32%;\n  --scrim: 240 10% 8%;\n  --scrim-alpha: 0.28;\n  --glow: 174 72% 40%;\n  --shadow: 0 24px 60px -12px hsl(240 20% 20% / 0.22), 0 8px 20px -8px hsl(240 20% 20% / 0.16);\n  --font: \"SF Pro Text\", \"Segoe UI\", system-ui, sans-serif;\n  --mono: ui-monospace, \"SF Mono\", Menlo, monospace;\n}\n\n@media (prefers-color-scheme: dark) {\n  :host, :root {\n    --bg-primary: 240 8% 8%;\n    --bg-secondary: 240 7% 12%;\n    --bg-tertiary: 240 7% 16%;\n    --bg-elevated: 240 8% 11%;\n    --accent: 174 68% 48%;\n    --accent-hover: 174 72% 58%;\n    --text-primary: 240 8% 94%;\n    --text-secondary: 240 6% 64%;\n    --text-muted: 240 5% 48%;\n    --border: 240 6% 20%;\n    --success: 174 50% 46%;\n    --scrim: 240 10% 2%;\n    --scrim-alpha: 0.45;\n    --glow: 174 70% 50%;\n    --shadow: 0 28px 70px -12px hsl(240 40% 2% / 0.7), 0 8px 24px -8px hsl(240 40% 2% / 0.5);\n  }\n}\n\n* { box-sizing: border-box; }\n\n.layer {\n  position: fixed;\n  inset: 0;\n  display: flex;\n  flex-direction: column;\n  align-items: center;\n  padding: 18vh 16px 24px;\n  font-family: var(--font);\n  font-size: 14px;\n  line-height: 1.5;\n  -webkit-font-smoothing: antialiased;\n}\n\n.layer.page {\n  position: relative;\n  inset: auto;\n  min-height: 100vh;\n  padding-top: 14vh;\n}\n\n.scrim {\n  position: absolute;\n  inset: 0;\n  background: hsl(var(--scrim) / var(--scrim-alpha));\n  animation: scrim-in 0.2s ease-out;\n}\n\n@keyframes scrim-in {\n  from { opacity: 0; }\n  to { opacity: 1; }\n}\n\n.spotlight {\n  position: relative;\n  width: min(620px, 100%);\n  display: flex;\n  flex-direction: column;\n  gap: 8px;\n  color: hsl(var(--text-primary));\n}\n\n@keyframes spot-in {\n  from { opacity: 0; transform: translateY(-8px) scale(0.98); }\n  to { opacity: 1; transform: none; }\n}\n\n@keyframes glow-pulse {\n  0%, 100% {\n    box-shadow:\n      0 0 0 1px hsl(var(--glow) / 0.42),\n      0 0 18px hsl(var(--glow) / 0.28),\n      0 0 48px hsl(var(--glow) / 0.16),\n      var(--shadow);\n  }\n  50% {\n    box-shadow:\n      0 0 0 1px hsl(var(--glow) / 0.62),\n      0 0 28px hsl(var(--glow) / 0.42),\n      0 0 72px hsl(var(--glow) / 0.22),\n      var(--shadow);\n  }\n}\n\n.spot-search {\n  display: flex;\n  align-items: center;\n  gap: 13px;\n  padding: 15px 18px;\n  border: 1px solid hsl(var(--glow) / 0.45);\n  border-radius: 14px;\n  background: hsl(var(--bg-elevated));\n  box-shadow:\n    0 0 0 1px hsl(var(--glow) / 0.42),\n    0 0 18px hsl(var(--glow) / 0.28),\n    0 0 48px hsl(var(--glow) / 0.16),\n    var(--shadow);\n  animation:\n    spot-in 0.22s cubic-bezier(0.16, 1, 0.3, 1),\n    glow-pulse 3.2s ease-in-out 0.22s infinite;\n}\n\n.spot-mark {\n  width: 19px;\n  height: 19px;\n  flex-shrink: 0;\n  fill: hsl(var(--accent));\n}\n\n.spot-input {\n  flex: 1;\n  min-width: 0;\n  border: none;\n  background: none;\n  color: hsl(var(--text-primary));\n  font: inherit;\n  font-size: 16.5px;\n  outline: none;\n}\n\n.spot-input::placeholder { color: hsl(var(--text-muted)); }\n\nkbd {\n  display: inline-flex;\n  align-items: center;\n  justify-content: center;\n  min-width: 18px;\n  height: 18px;\n  padding: 0 4px;\n  border: 1px solid hsl(var(--border));\n  border-radius: 5px;\n  background: hsl(var(--bg-tertiary));\n  color: hsl(var(--text-secondary));\n  font-family: inherit;\n  font-size: 10.5px;\n  font-weight: 500;\n}\n\n.esc { font-size: 10px; }\n\n.spot-dropdown {\n  display: flex;\n  flex-direction: column;\n  max-height: min(380px, 56vh);\n  border: 1px solid hsl(var(--glow) / 0.22);\n  border-radius: 14px;\n  background: hsl(var(--bg-elevated));\n  box-shadow:\n    0 0 24px hsl(var(--glow) / 0.12),\n    var(--shadow);\n  overflow: hidden;\n  animation: spot-in 0.18s cubic-bezier(0.16, 1, 0.3, 1);\n}\n\n@media (prefers-reduced-motion: reduce) {\n  .scrim,\n  .spot-search,\n  .spot-dropdown { animation: none; }\n}\n\n.spot-dropdown[hidden] { display: none; }\n\n.spot-results {\n  flex: 1;\n  overflow-y: auto;\n  padding: 6px;\n}\n\n.row {\n  display: block;\n  width: 100%;\n  padding: 9px 12px;\n  border: none;\n  border-radius: 9px;\n  background: none;\n  color: inherit;\n  font: inherit;\n  text-align: left;\n  cursor: pointer;\n  position: relative;\n}\n\n.row + .row { margin-top: 1px; }\n\n.row.is-active,\n.row:hover { background: hsl(var(--accent) / 0.13); }\n\n.row.is-active::before {\n  content: \"\";\n  position: absolute;\n  left: 3px;\n  top: 11px;\n  bottom: 11px;\n  width: 2.5px;\n  border-radius: 2px;\n  background: hsl(var(--accent));\n}\n\n.row-text {\n  font-family: var(--mono);\n  font-size: 12.5px;\n  line-height: 1.5;\n  color: hsl(var(--text-primary));\n  white-space: pre-wrap;\n  overflow-wrap: anywhere;\n  overflow: hidden;\n  display: -webkit-box;\n  -webkit-line-clamp: 2;\n  -webkit-box-orient: vertical;\n}\n\n.row-text mark {\n  padding: 0 1px;\n  border-radius: 3px;\n  background: hsl(var(--accent) / 0.32);\n  color: inherit;\n}\n\n.row-meta {\n  display: flex;\n  align-items: center;\n  gap: 7px;\n  margin-top: 5px;\n  font-size: 11.5px;\n  color: hsl(var(--text-muted));\n}\n\n.row-source {\n  display: inline-flex;\n  align-items: center;\n  gap: 5px;\n  color: hsl(var(--text-secondary));\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n  max-width: 240px;\n}\n\n.source-dot {\n  width: 6px;\n  height: 6px;\n  border-radius: 50%;\n  background: hsl(var(--accent));\n  flex-shrink: 0;\n}\n\n.row-sep { opacity: 0.5; }\n\n.row-empty {\n  padding: 34px 16px;\n  text-align: center;\n  color: hsl(var(--text-muted));\n  font-size: 13px;\n}\n\n.spot-foot {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 12px;\n  padding: 9px 14px;\n  border-top: 1px solid hsl(var(--border));\n  background: hsl(var(--bg-secondary));\n  font-size: 11.5px;\n  color: hsl(var(--text-muted));\n}\n\n.foot-hints { display: flex; gap: 15px; flex-wrap: wrap; }\n.foot-hints span { display: inline-flex; align-items: center; gap: 4px; }\n.foot-meta { display: flex; align-items: center; gap: 6px; white-space: nowrap; }\n.foot-sep { opacity: 0.5; }\n\n.local-dot {\n  width: 6px;\n  height: 6px;\n  border-radius: 50%;\n  background: hsl(var(--success));\n  box-shadow: 0 0 0 3px hsl(var(--success) / 0.16);\n}\n\n.toast {\n  position: fixed;\n  left: 50%;\n  bottom: 26px;\n  transform: translate(-50%, 12px);\n  padding: 9px 16px;\n  border-radius: 10px;\n  background: hsl(var(--text-primary));\n  color: hsl(var(--bg-primary));\n  font-family: var(--font);\n  font-size: 12.5px;\n  font-weight: 500;\n  opacity: 0;\n  pointer-events: none;\n  transition: opacity 0.18s, transform 0.18s;\n  z-index: 2147483647;\n}\n\n.toast.show {\n  opacity: 1;\n  transform: translate(-50%, 0);\n}\n\nbody.palette {\n  margin: 0;\n  background: hsl(var(--bg-primary));\n}\n";
  const STOP_WORDS = new Set([
    "a", "an", "and", "are", "as", "at", "be", "but", "by", "for", "from", "how",
    "i", "in", "is", "it", "me", "my", "of", "on", "or", "that", "the", "to",
    "was", "what", "when", "where", "which", "with", "you", "your",
  ]);

  let host = null;
  let shadow = null;
  let input = null;
  let dropdown = null;
  let resultsEl = null;
  let countEl = null;
  let toast = null;
  let open = false;
  let openedAt = 0;
  let clips = [];
  let results = [];
  let activeIndex = 0;
  let browsing = false;
  let toastTimer = null;

  function parseQuery(raw) {
    const normalized = raw.trim().toLowerCase();
    if (!normalized) return { tokens: [], phrase: "" };
    const all = normalized
      .split(/[\s,;!?"']+/)
      .map((word) => word.replace(/^[.\-_/(]+|[.\-_/):]+$/g, ""))
      .filter(Boolean);
    const meaningful = all.filter((word) => !STOP_WORDS.has(word));
    return { tokens: meaningful.length ? meaningful : all, phrase: normalized };
  }

  function scoreClip(clip, tokens, phrase) {
    const text = clip.text.toLowerCase();
    const title = (clip.title ?? "").toLowerCase();
    const hostName = (clip.host ?? "").toLowerCase();
    let matched = 0;
    let fieldScore = 0;
    for (const token of tokens) {
      const inText = text.includes(token);
      const inTitle = title.includes(token);
      const inHost = hostName.includes(token);
      if (!inText && !inTitle && !inHost) continue;
      matched += 1;
      if (inText) fieldScore += 3;
      if (inHost) fieldScore += 2;
      if (inTitle) fieldScore += 1;
    }
    if (matched === 0) return null;
    return matched * 100 + fieldScore + (phrase && text.includes(phrase) ? 10 : 0);
  }

  function rankClips(list, query) {
    const { tokens, phrase } = parseQuery(query);
    if (!tokens.length) return list.map((clip) => ({ clip }));
    return list
      .map((clip) => {
        const score = scoreClip(clip, tokens, phrase);
        return score === null ? null : { clip, score };
      })
      .filter(Boolean)
      .sort((a, b) => b.score - a.score || b.clip.capturedAt - a.clip.capturedAt);
  }

  function renderPreview(target, text, tokens) {
    target.textContent = "";
    const limit = 220;
    let source = text;
    if (tokens.length && text.length > limit) {
      const lower = text.toLowerCase();
      const firstHit = Math.min(
        ...tokens.map((token) => lower.indexOf(token)).filter((index) => index !== -1)
      );
      if (Number.isFinite(firstHit) && firstHit > 80) source = "…" + text.slice(firstHit - 60);
    }
    const preview = source.length > limit ? source.slice(0, limit) + "…" : source;
    if (!tokens.length) {
      target.textContent = preview;
      return;
    }
    const pattern = new RegExp(
      tokens.map((token) => token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"),
      "gi"
    );
    let cursor = 0;
    for (const match of preview.matchAll(pattern)) {
      if (match.index > cursor) {
        target.appendChild(document.createTextNode(preview.slice(cursor, match.index)));
      }
      const hit = document.createElement("mark");
      hit.textContent = match[0];
      target.appendChild(hit);
      cursor = match.index + match[0].length;
    }
    if (cursor < preview.length) {
      target.appendChild(document.createTextNode(preview.slice(cursor)));
    }
  }

  function formatRelativeTime(timestamp) {
    const seconds = Math.floor((Date.now() - timestamp) / 1000);
    if (seconds < 60) return "just now";
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return minutes + "m ago";
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return hours + "h ago";
    const days = Math.floor(hours / 24);
    if (days < 30) return days + "d ago";
    const months = Math.floor(days / 30);
    if (months < 12) return months + "mo ago";
    return Math.floor(months / 12) + "y ago";
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function jotMark() {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "spot-mark");
    svg.setAttribute("viewBox", "0 0 100 100");
    svg.setAttribute("aria-hidden", "true");
    const circle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    circle.setAttribute("cx", "32");
    circle.setAttribute("cy", "30");
    circle.setAttribute("r", "10");
    const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    rect.setAttribute("x", "54");
    rect.setAttribute("y", "16");
    rect.setAttribute("width", "16");
    rect.setAttribute("height", "68");
    rect.setAttribute("rx", "5");
    svg.append(circle, rect);
    return svg;
  }

  function hint(keys, label) {
    const row = el("span");
    for (const key of keys) row.appendChild(el("kbd", null, key));
    row.appendChild(document.createTextNode(" " + label));
    return row;
  }

  function mount() {
    document.getElementById(HOST_ID)?.remove();
    host = document.createElement("div");
    host.id = HOST_ID;
    Object.assign(host.style, {
      display: "none",
      position: "fixed",
      inset: "0",
      width: "100vw",
      height: "100vh",
      zIndex: "2147483646",
      pointerEvents: "none",
    });
    (document.documentElement || document.body).appendChild(host);

    shadow = host.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = CSS;
    shadow.appendChild(style);

    const layer = document.createElement("div");
    layer.className = "layer";
    const scrim = document.createElement("div");
    scrim.className = "scrim";
    scrim.addEventListener("click", hide);

    const panel = document.createElement("div");
    panel.className = "spotlight";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "Search copied text");

    const search = document.createElement("div");
    search.className = "spot-search";

    input = document.createElement("input");
    input.className = "spot-input";
    input.type = "text";
    input.placeholder = "Search everything you've copied…";
    input.autocomplete = "off";
    input.spellcheck = false;
    const esc = el("kbd", "esc", "esc");
    esc.title = "Close";
    esc.setAttribute("role", "button");
    esc.style.cursor = "pointer";
    esc.addEventListener("click", (event) => {
      event.preventDefault();
      hide();
    });
    search.append(jotMark(), input, esc);

    dropdown = document.createElement("div");
    dropdown.className = "spot-dropdown";
    dropdown.hidden = true;
    resultsEl = document.createElement("div");
    resultsEl.className = "spot-results";
    const foot = el("div", "spot-foot");
    const hints = el("div", "foot-hints");
    hints.append(hint(["↑", "↓"], "navigate"), hint(["↵"], "copy"), hint(["⌘", "↵"], "open source"));
    const meta = el("div", "foot-meta");
    countEl = el("span", null, "0 clips");
    meta.append(el("span", "local-dot"), countEl, el("span", "foot-sep", "·"), el("span", null, "on this device"));
    foot.append(hints, meta);
    dropdown.append(resultsEl, foot);
    panel.append(search, dropdown);
    layer.append(scrim, panel);
    shadow.appendChild(layer);

    toast = document.createElement("div");
    toast.className = "toast";
    toast.textContent = "Copied to clipboard";
    shadow.appendChild(toast);

    input.addEventListener("input", () => {
      activeIndex = 0;
      browsing = Boolean(input.value.trim());
      render();
    });
    input.addEventListener("keydown", onKeyDown);
  }

  function render() {
    const { tokens } = parseQuery(input.value);
    results = rankClips(clips, input.value);
    if (results.length) {
      activeIndex = Math.min(Math.max(activeIndex, 0), results.length - 1);
    } else {
      activeIndex = 0;
    }

    const showList = Boolean(input.value.trim()) || browsing;
    dropdown.hidden = !showList;
    resultsEl.textContent = "";
    countEl.textContent = tokens.length
      ? results.length + " of " + clips.length + " clips"
      : clips.length + (clips.length === 1 ? " clip" : " clips");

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

    results.slice(0, RESULT_LIMIT).forEach((entry, index) => {
      const clip = entry.clip;
      const row = document.createElement("button");
      row.type = "button";
      row.className = "row" + (index === activeIndex ? " is-active" : "");

      const text = document.createElement("div");
      text.className = "row-text";
      renderPreview(text, clip.text, tokens);
      row.appendChild(text);

      const meta = document.createElement("div");
      meta.className = "row-meta";
      const source = document.createElement("span");
      source.className = "row-source";
      const dot = document.createElement("span");
      dot.className = "source-dot";
      source.append(dot, document.createTextNode(clip.host || "unknown source"));
      if (clip.title) source.title = clip.title + "\n" + clip.url;
      const sep = document.createElement("span");
      sep.className = "row-sep";
      sep.textContent = "·";
      const time = document.createElement("span");
      time.textContent = formatRelativeTime(clip.capturedAt);
      meta.append(source, sep, time);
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
    });

    const active = resultsEl.querySelector(".is-active");
    if (active && active.scrollIntoView) active.scrollIntoView({ block: "nearest" });
  }

  function isEscape(event) {
    return event.key === "Escape" || event.code === "Escape" || event.keyCode === 27;
  }

  function onPageKey(event) {
    if (!open) return;
    if (isEscape(event) || event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      event.stopPropagation();
      onKeyDown(event);
    }
  }

  function bindPageKeys(on) {
    const method = on ? "addEventListener" : "removeEventListener";
    window[method]("keydown", onPageKey, true);
  }

  function onKeyDown(event) {
    if (isEscape(event)) {
      event.preventDefault();
      event.stopPropagation();
      hide();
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

  function move(delta) {
    browsing = true;
    if (!results.length) {
      render();
      return;
    }
    activeIndex = (activeIndex + delta + results.length) % results.length;
    render();
  }

  async function copyActive() {
    const current = results[activeIndex];
    if (!current) return;
    globalThis.__yellowPadSuppressCapture = Date.now();
    await navigator.clipboard.writeText(current.clip.text);
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 1300);
  }

  function openActive() {
    const url = results[activeIndex]?.clip.url;
    if (!url) return;
    chrome.runtime.sendMessage({ type: "open-url", url });
    hide();
  }

  function setHostOpen(visible) {
    if (!host) return;
    host.style.display = visible ? "block" : "none";
    host.style.pointerEvents = visible ? "auto" : "none";
  }

  function hide() {
    open = false;
    setHostOpen(false);
    bindPageKeys(false);
  }

  async function show() {
    if (!host) mount();
    setHostOpen(true);
    open = true;
    openedAt = Date.now();
    bindPageKeys(true);
    input.value = "";
    activeIndex = 0;
    browsing = false;
    try {
      const response = await chrome.runtime.sendMessage({ type: "get-clips" });
      clips = response?.clips ?? [];
    } catch (error) {
      console.error("[Yellow Pad] could not read clips", error);
      clips = [];
    }
    render();
    requestAnimationFrame(() => input.focus());
  }

  function toggle() {
    if (open) hide();
    else show();
  }

  try {
    mount();
    globalThis.__yellowPadSpotlightToggle = toggle;
    globalThis.__yellowPadSpotlightReady = true;
  } catch (error) {
    console.error("[Yellow Pad] spotlight init failed", error);
    document.getElementById(HOST_ID)?.remove();
    host = null;
    return;
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type !== "toggle-spotlight") return false;
    toggle();
    sendResponse({ ok: true });
    return false;
  });
}
