/**
 * Isolated-world capture. Watches native copy events and relays copies that the
 * page made through the async clipboard API (bridged from main-world.js).
 *
 * The blacklist is checked here as well as in the service worker so that text
 * from an excluded page never leaves the tab in the first place.
 */

const MIN_TEXT_LENGTH = 2;
const MAX_TEXT_LENGTH = 100_000;

let settings = { captureEnabled: true, blacklist: [] };

chrome.storage.local.get("settings").then((stored) => {
  if (stored.settings) settings = { ...settings, ...stored.settings };
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.settings?.newValue) {
    settings = { ...settings, ...changes.settings.newValue };
  }
});

function compilePattern(raw) {
  const pattern = raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/+$/, "");
  if (!pattern) return null;
  const hasPath = pattern.includes("/");
  const hasWildcard = pattern.includes("*");
  if (!hasPath && !hasWildcard) return { kind: "domain", value: pattern };
  const source = pattern
    .replace(/[.+?^${}()|[\]\\]/g, "\\$&")
    .replace(/\*/g, ".*");
  return { kind: hasPath ? "hostpath" : "host", regex: new RegExp(`^${source}$`) };
}

function isBlacklisted(url, patterns) {
  if (!patterns?.length) return false;
  let host;
  let path;
  try {
    const parsed = new URL(url);
    host = parsed.hostname.toLowerCase();
    path = parsed.pathname === "/" ? "" : parsed.pathname.toLowerCase();
  } catch {
    return false;
  }
  const hostPath = host + path;
  for (const raw of patterns) {
    const compiled = compilePattern(raw);
    if (!compiled) continue;
    if (compiled.kind === "domain") {
      if (host === compiled.value || host.endsWith(`.${compiled.value}`)) return true;
    } else if (compiled.kind === "host") {
      if (compiled.regex.test(host)) return true;
    } else if (compiled.regex.test(hostPath)) {
      return true;
    }
  }
  return false;
}

function isPasswordField(element) {
  return (
    element instanceof HTMLInputElement &&
    element.type?.toLowerCase() === "password"
  );
}

/**
 * Read what the user actually selected. Text inputs keep their selection
 * outside the document selection, so they need handling separately.
 */
function readSelection() {
  const active = document.activeElement;

  if (isPasswordField(active)) return null;

  if (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement) {
    const { selectionStart, selectionEnd, value } = active;
    if (
      typeof selectionStart === "number" &&
      typeof selectionEnd === "number" &&
      selectionEnd > selectionStart
    ) {
      return value.slice(selectionStart, selectionEnd);
    }
  }

  const selection = window.getSelection();
  if (selection && !selection.isCollapsed) {
    // A selection anchored inside a password field should never be recorded.
    const anchor = selection.anchorNode;
    const anchorElement =
      anchor?.nodeType === Node.ELEMENT_NODE ? anchor : anchor?.parentElement;
    if (anchorElement?.closest?.('input[type="password"]')) return null;

    const text = selection.toString();
    if (text) return text;
  }

  // Selections inside a shadow root are invisible to document.getSelection(),
  // so web components need to be asked directly.
  const shadowSelection = active?.shadowRoot?.getSelection?.();
  if (shadowSelection && !shadowSelection.isCollapsed) {
    const text = shadowSelection.toString();
    if (text) return text;
  }

  return null;
}

const log = (...args) => console.debug("[Yellow Pad]", ...args);

function submit(text, source) {
  if (
    typeof globalThis.__yellowPadSuppressCapture === "number" &&
    Date.now() - globalThis.__yellowPadSuppressCapture < 1500
  ) {
    return log("skipped: copy originated in the search overlay");
  }
  if (!settings.captureEnabled) return log("skipped: capture disabled in settings");
  if (typeof text !== "string") return log("skipped: no text", source);

  const trimmed = text.trim();
  if (trimmed.length < MIN_TEXT_LENGTH) return log("skipped: too short", trimmed.length);
  if (text.length > MAX_TEXT_LENGTH) return log("skipped: too long", text.length);

  if (isBlacklisted(location.href, settings.blacklist)) {
    return log("skipped: page is on the exclusion list", location.href);
  }

  log(`capturing ${text.length} chars via ${source}`);

  chrome.runtime
    .sendMessage({
      type: "clip",
      text,
      source,
      frameUrl: location.href,
      title: document.title,
      capturedAt: Date.now(),
    })
    .then(() => log("stored"))
    .catch((error) => log("send failed:", error?.message ?? error));
}

function onCopyLike(kind) {
  return (event) => {
    if (event.target?.closest?.("#yellow-pad-spotlight-host")) {
      return log(`${kind} skipped: originated in the search overlay`);
    }
    const text = readSelection();
    if (!text) {
      log(`${kind} fired but no readable selection (password field, or a shadow/canvas selection)`);
      return;
    }
    submit(text, kind);
  };
}

document.addEventListener("copy", onCopyLike("copy-event"), true);
document.addEventListener("cut", onCopyLike("cut-event"), true);

// Copies made by "copy to clipboard" buttons never fire a copy event, so
// main-world.js wraps the clipboard API and forwards the text here.
window.addEventListener("message", (event) => {
  if (event.source !== window) return;
  if (event.origin !== location.origin && event.origin !== "null") return;
  const data = event.data;
  if (!data || data.__yellowPadClip !== true) return;
  submit(data.text, data.source);
});

log("capture active on", location.href);
