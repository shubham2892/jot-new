/**
 * Top-frame Spotlight overlay. Word search only — the 23MB embedding model
 * stays in the toolbar popup so opening this never stalls the page.
 */
import { applySpotlightStyles, mountSpotlight } from "./spotlight-ui.js";

const HOST_ID = "yellow-pad-spotlight-host";

let host = null;
let open = false;
let ui = null;
let ready = null;
let openedAt = 0;

function isEscape(event) {
  return event.key === "Escape" || event.code === "Escape" || event.keyCode === 27;
}

function onPageKey(event) {
  if (!open) return;
  if (isEscape(event) || event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    event.stopPropagation();
    ui?.handleKey(event);
  }
}

function onPageMouseDown(event) {
  if (!open || !host) return;
  if (Date.now() - openedAt < 250) return;
  if (event.target === host || host.contains(event.target)) return;
  hide();
}

function createHost() {
  document.getElementById(HOST_ID)?.remove();
  const el = document.createElement("div");
  el.id = HOST_ID;
  Object.assign(el.style, {
    display: "none",
    position: "fixed",
    inset: "0",
    width: "100vw",
    height: "100vh",
    zIndex: "2147483646",
    pointerEvents: "none",
    overflow: "visible",
  });
  (document.documentElement ?? document.body).appendChild(el);
  return el;
}

async function ensure() {
  if (ui && host?.isConnected) return ui;
  if (ready) return ready;

  ready = (async () => {
    host = createHost();
    const shadow = host.attachShadow({ mode: "open" });
    applySpotlightStyles(shadow);
    ui = mountSpotlight(shadow, {
      overlay: true,
      onClose: hide,
    });
    return ui;
  })().catch((error) => {
    ready = null;
    ui = null;
    host = null;
    throw error;
  });

  return ready;
}

function setHostOpen(visible) {
  if (!host) return;
  host.style.display = visible ? "block" : "none";
  host.style.pointerEvents = visible ? "auto" : "none";
}

function hide() {
  open = false;
  setHostOpen(false);
  window.removeEventListener("keydown", onPageKey, true);
  document.removeEventListener("mousedown", onPageMouseDown, true);
}

async function show() {
  const controller = await ensure();
  setHostOpen(true);
  open = true;
  openedAt = Date.now();
  window.addEventListener("keydown", onPageKey, true);
  document.addEventListener("mousedown", onPageMouseDown, true);
  await controller.open();
}

export function toggle() {
  if (window !== window.top) return;
  if (open) hide();
  else {
    show().catch((error) => {
      console.error("[Yellow Pad] spotlight failed", error);
    });
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== "toggle-spotlight") return false;
  toggle();
  sendResponse({ ok: true });
  return false;
});
