export const MAX_CLIPS = 5000;
export const MAX_TEXT_LENGTH = 100_000;
export const MIN_TEXT_LENGTH = 2;

/** Window in which an identical copy is treated as the same event, not a new clip. */
export const DEDUPE_WINDOW_MS = 5_000;

export const DEFAULT_SETTINGS = {
  captureEnabled: true,
  blacklist: [
    "accounts.google.com",
    "login.microsoftonline.com",
    "*.onepassword.com",
    "vault.bitwarden.com",
  ],
};

export async function getSettings() {
  const stored = await chrome.storage.local.get("settings");
  return { ...DEFAULT_SETTINGS, ...(stored.settings ?? {}) };
}

export async function saveSettings(settings) {
  await chrome.storage.local.set({ settings });
}

export async function getClips() {
  const stored = await chrome.storage.local.get("clips");
  return stored.clips ?? [];
}

export async function saveClips(clips) {
  await chrome.storage.local.set({ clips });
}

/**
 * Compile one blacklist entry.
 *
 * A bare domain covers its subdomains, so `bank.com` blocks `www.bank.com`
 * without the user having to think about it. Anything containing `*` or `/`
 * is treated as an explicit pattern and matched literally.
 */
function compilePattern(raw) {
  const pattern = raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/+$/, "");
  if (!pattern) return null;

  const hasPath = pattern.includes("/");
  const hasWildcard = pattern.includes("*");

  if (!hasPath && !hasWildcard) {
    return { kind: "domain", value: pattern };
  }

  const source = pattern
    .replace(/[.+?^${}()|[\]\\]/g, "\\$&")
    .replace(/\*/g, ".*");
  return { kind: hasPath ? "hostpath" : "host", regex: new RegExp(`^${source}$`) };
}

export function matchesBlacklist(url, patterns) {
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

export function formatRelativeTime(timestamp) {
  const seconds = Math.floor((Date.now() - timestamp) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.floor(months / 12)}y ago`;
}
