import { getClips, getSettings, saveClips, saveSettings } from "./lib.js";

const captureToggle = document.getElementById("capture-enabled");
const blacklistInput = document.getElementById("blacklist");
const statusEl = document.getElementById("status");
const clipCountEl = document.getElementById("clip-count");

function showStatus(message) {
  statusEl.textContent = message;
  setTimeout(() => {
    statusEl.textContent = "";
  }, 2000);
}

async function load() {
  const settings = await getSettings();
  captureToggle.checked = settings.captureEnabled;
  blacklistInput.value = settings.blacklist.join("\n");
  clipCountEl.textContent = String((await getClips()).length);
}

async function persist(partial) {
  const settings = await getSettings();
  await saveSettings({ ...settings, ...partial });
}

captureToggle.addEventListener("change", async () => {
  await persist({ captureEnabled: captureToggle.checked });
  showStatus(captureToggle.checked ? "Capture on" : "Capture paused");
});

document.getElementById("save").addEventListener("click", async () => {
  const blacklist = blacklistInput.value
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  await persist({ blacklist });
  blacklistInput.value = blacklist.join("\n");
  showStatus("Saved");
});

document.getElementById("export").addEventListener("click", async () => {
  const clips = await getClips();
  const blob = new Blob([JSON.stringify(clips, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `yellow-pad-clips-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  URL.revokeObjectURL(url);
});

document.getElementById("clear").addEventListener("click", async () => {
  const clips = await getClips();
  if (!clips.length) return;
  const confirmed = confirm(
    `Permanently delete all ${clips.length} clips? This cannot be undone.`
  );
  if (!confirmed) return;
  await saveClips([]);
  clipCountEl.textContent = "0";
  showStatus("Deleted");
});

load();
