import {
  DEDUPE_WINDOW_MS,
  DEFAULT_SETTINGS,
  MAX_CLIPS,
  getClips,
  getSettings,
  matchesBlacklist,
  saveClips,
} from "./lib.js";
import { yellowPadSpotlightBoot } from "./spotlight-boot.js";

/**
 * Clips arrive from independent frames and can overlap, so every write is
 * chained. chrome.storage has no transactions — without this, two copies
 * landing together would read the same array and one would be lost.
 */
let writeQueue = Promise.resolve();

function enqueue(task) {
  writeQueue = writeQueue.then(task).catch((error) => {
    console.error("[Yellow Pad] write failed", error);
  });
  return writeQueue;
}

function flashBadge() {
  chrome.action.setBadgeBackgroundColor({ color: "#2BB5A0" });
  chrome.action.setBadgeText({ text: "+1" });
  setTimeout(() => chrome.action.setBadgeText({ text: "" }), 1200);
}

function makeId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

async function storeClip(message, sender) {
  const settings = await getSettings();
  if (!settings.captureEnabled) {
    console.debug("[Yellow Pad] dropped: capture disabled");
    return;
  }

  // The frame that copied and the page hosting it are both checked, so an
  // excluded page cannot leak through an embedded third-party iframe.
  const pageUrl = sender.tab?.url ?? message.frameUrl;
  const frameUrl = sender.url ?? message.frameUrl;
  for (const candidate of [pageUrl, frameUrl]) {
    if (candidate && matchesBlacklist(candidate, settings.blacklist)) {
      console.debug("[Yellow Pad] dropped: excluded page", candidate);
      return;
    }
  }

  const clips = await getClips();
  const newest = clips[0];
  if (
    newest &&
    newest.text === message.text &&
    message.capturedAt - newest.capturedAt < DEDUPE_WINDOW_MS
  ) {
    console.debug("[Yellow Pad] dropped: duplicate of the previous clip");
    return;
  }

  let host = "";
  try {
    host = new URL(pageUrl).hostname;
  } catch {
    host = "";
  }

  clips.unshift({
    id: makeId(),
    text: message.text,
    source: message.source,
    url: pageUrl ?? "",
    frameUrl: frameUrl !== pageUrl ? frameUrl : undefined,
    title: message.title ?? "",
    host,
    capturedAt: message.capturedAt ?? Date.now(),
  });

  if (clips.length > MAX_CLIPS) clips.length = MAX_CLIPS;
  await saveClips(clips);
  console.debug(`[Yellow Pad] stored clip from ${host}; ${clips.length} total`);
  flashBadge();
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "clip") {
    enqueue(() => storeClip(message, sender)).then(() => sendResponse({ ok: true }));
    return true;
  }

  if (message?.type === "get-clips") {
    getClips().then((clips) => sendResponse({ clips }));
    return true;
  }

  if (message?.type === "open-url" && typeof message.url === "string") {
    try {
      const parsed = new URL(message.url);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        chrome.tabs.create({ url: parsed.href });
      }
    } catch {
      // Ignore malformed stored URLs rather than throwing in the worker.
    }
    sendResponse({ ok: true });
    return false;
  }

  return false;
});

function isRestrictedUrl(url) {
  if (!url) return false;
  return /^(chrome|edge|about|chrome-extension|devtools):/i.test(url)
    || url.startsWith("https://chrome.google.com/webstore")
    || url.startsWith("https://chromewebstore.google.com");
}

function markInjectError(error) {
  const message = error?.message ?? String(error);
  console.error("[Yellow Pad] could not show spotlight", error);
  chrome.action.setBadgeBackgroundColor({ color: "#B4453C" });
  chrome.action.setBadgeText({ text: "!" });
  chrome.action.setTitle({ title: `Yellow Pad: ${message}` });
  setTimeout(() => {
    chrome.action.setBadgeText({ text: "" });
    chrome.action.setTitle({ title: "Yellow Pad Clipboard" });
  }, 4000);
}

/**
 * The in-page overlay cannot be drawn when Chrome policy (or chrome://)
 * forbids scripting. The toolbar popup is an extension page, so it still
 * works — that is the dropdown on blocked sites.
 */
async function openToolbarDropdown() {
  const popup = "src/popup.html";
  await chrome.action.setPopup({ popup });
  try {
    await chrome.action.openPopup();
  } catch {
    await chrome.windows.create({
      url: chrome.runtime.getURL(popup),
      type: "popup",
      width: 500,
      height: 500,
      focused: true,
    });
  } finally {
    await chrome.action.setPopup({ popup: "" });
  }
}

async function toggleSpotlightOnTab(tab) {
  if (!tab?.id || isRestrictedUrl(tab.url)) {
    await openToolbarDropdown();
    return false;
  }

  try {
    await chrome.tabs.sendMessage(tab.id, { type: "toggle-spotlight" });
    return true;
  } catch {
    // Tab has no listener yet (extension was reloaded, or the page was already open).
  }

  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      world: "ISOLATED",
      func: yellowPadSpotlightBoot,
    });
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      world: "ISOLATED",
      func: () => globalThis.__yellowPadSpotlightToggle?.(),
    });
    return true;
  } catch (error) {
    console.warn("[Yellow Pad] in-page overlay blocked, opening toolbar dropdown", error);
    try {
      await openToolbarDropdown();
    } catch (fallbackError) {
      markInjectError(error);
      console.error("[Yellow Pad] fallback failed", fallbackError);
    }
    return false;
  }
}

async function toggleSpotlightOnActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  await toggleSpotlightOnTab(tab);
}

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== "toggle-spotlight") return;
  await toggleSpotlightOnActiveTab();
});

chrome.action.onClicked.addListener(async (tab) => {
  await toggleSpotlightOnTab(tab);
});

chrome.runtime.onInstalled.addListener(async () => {
  const stored = await chrome.storage.local.get("settings");
  if (!stored.settings) {
    await chrome.storage.local.set({ settings: DEFAULT_SETTINGS });
  }
});
