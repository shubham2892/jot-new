import { formatRelativeTime, getClips, saveClips } from "./lib.js";
import { parseQuery, rankClips, renderPreview } from "./search.js";

/**
 * The embedding stack is imported lazily and on purpose. It pulls in a WASM
 * runtime and a 23MB model, and a static import would mean any failure in that
 * layer takes down the whole popup — including plain word search, which needs
 * none of it.
 */
let semantic = null;

const RENDER_LIMIT = 200;

/** How much a perfect semantic match is worth relative to the literal score. */
const SEMANTIC_WEIGHT = 300;
/** Below this cosine, a clip is not related enough to surface on meaning alone. */
const SEMANTIC_THRESHOLD = 0.3;
const BACKFILL_BATCH = 20;

const searchInput = document.getElementById("search");
const listEl = document.getElementById("list");
const countEl = document.getElementById("count");
const statusEl = document.getElementById("model-status");
const template = document.getElementById("clip-template");

let clips = [];
let results = [];
let activeIndex = 0;
let queryVector = null;
let semanticReady = false;

function extrasFor(clip) {
  let similarity = 0;
  if (semantic && queryVector && clip.vec) {
    similarity = semantic.cosineSimilarity(clip.vec, queryVector);
  }
  const semanticScore = similarity >= SEMANTIC_THRESHOLD ? similarity * SEMANTIC_WEIGHT : 0;
  return { similarity, semanticScore };
}

async function copyToClipboard(clip, element) {
  await navigator.clipboard.writeText(clip.text);
  element.classList.add("copied");
  setTimeout(() => element.classList.remove("copied"), 400);
}

async function deleteClip(id) {
  clips = clips.filter((clip) => clip.id !== id);
  await saveClips(clips);
  render();
}

function render() {
  const { tokens } = parseQuery(searchInput.value);
  results = rankClips(
    clips,
    searchInput.value,
    clips.map((clip) => extrasFor(clip))
  );

  if (results.length) {
    activeIndex = Math.min(Math.max(activeIndex, 0), Math.min(results.length, RENDER_LIMIT) - 1);
  } else {
    activeIndex = 0;
  }

  listEl.textContent = "";

  countEl.textContent = tokens.length ? `${results.length} of ${clips.length}` : "";

  if (results.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.textContent = clips.length
      ? "No clip contains those words. Try fewer."
      : "Nothing captured yet. Copy some text on any page, then reopen this.";
    listEl.appendChild(empty);
    return;
  }

  for (const [index, { clip, semanticOnly, similarity }] of results
    .slice(0, RENDER_LIMIT)
    .entries()) {
    const node = template.content.cloneNode(true);
    const article = node.querySelector(".clip");
    if (index === activeIndex) article.classList.add("is-active");

    renderPreview(node.querySelector(".clip-text"), clip.text, tokens);

    const hostEl = node.querySelector(".clip-host");
    hostEl.textContent = clip.host || "unknown source";
    if (clip.title) hostEl.title = `${clip.title}\n${clip.url}`;

    node.querySelector(".clip-time").textContent = formatRelativeTime(clip.capturedAt);

    if (semanticOnly) {
      const tag = node.querySelector(".clip-similar");
      tag.hidden = false;
      tag.title = `Matched on meaning, not words (similarity ${similarity.toFixed(2)})`;
    }

    article.addEventListener("mouseenter", () => {
      activeIndex = index;
      for (const row of listEl.querySelectorAll(".clip")) row.classList.remove("is-active");
      article.classList.add("is-active");
    });
    article.addEventListener("click", () => copyToClipboard(clip, article));
    node.querySelector(".clip-delete").addEventListener("click", (event) => {
      event.stopPropagation();
      deleteClip(clip.id);
    });

    listEl.appendChild(node);
  }

  listEl.querySelector(".is-active")?.scrollIntoView?.({ block: "nearest" });
}

function setStatus(message) {
  statusEl.textContent = message ?? "";
  statusEl.hidden = !message;
}

/**
 * Embed the query, then re-rank. Kept separate from typing so the literal
 * results appear instantly and semantic matches fold in a moment later.
 */
let queryRun = 0;
async function updateQueryVector() {
  const raw = searchInput.value.trim();
  const run = (queryRun += 1);

  if (!raw || !semanticReady) {
    queryVector = null;
    return;
  }

  try {
    const vector = await semantic.embed(raw);
    if (run !== queryRun) return;
    queryVector = semantic.packQueryVector(vector);
    render();
  } catch (error) {
    console.error("[Yellow Pad] query embedding failed", error);
  }
}

/**
 * Clips captured before the model existed have no vector, so they are embedded
 * on the fly. Progress is saved every batch — closing the popup mid-run just
 * means the rest happens next time.
 */
async function backfillEmbeddings() {
  let pending = clips.filter((clip) => !clip.vec);
  if (!pending.length) return;

  setStatus(`Indexing ${pending.length} clips…`);

  for (let i = 0; i < pending.length; i += BACKFILL_BATCH) {
    const batch = pending.slice(i, i + BACKFILL_BATCH);
    for (const clip of batch) {
      try {
        clip.vec = semantic.packVector(await semantic.embed(clip.text));
      } catch (error) {
        console.error("[Yellow Pad] embedding failed for a clip", error);
        clip.vec = undefined;
      }
    }
    await saveClips(clips);
    const done = Math.min(i + BACKFILL_BATCH, pending.length);
    setStatus(`Indexing ${done} of ${pending.length} clips…`);
  }

  setStatus(null);
  render();
}

async function initSemanticSearch() {
  setStatus("Loading search model…");
  try {
    semantic = await import("./embeddings.js");
    await semantic.loadModel();
    semanticReady = true;
    setStatus(null);
    await backfillEmbeddings();
    if (searchInput.value.trim()) await updateQueryVector();
  } catch (error) {
    console.error("[Yellow Pad] semantic search unavailable", error);
    semantic = null;
    semanticReady = false;
    setStatus("Word search only — model failed to load");
  }
}

let queryTimer = null;
searchInput.addEventListener("input", () => {
  activeIndex = 0;
  render();
  clearTimeout(queryTimer);
  queryTimer = setTimeout(updateQueryVector, 200);
});

function isEscape(event) {
  return event.key === "Escape" || event.code === "Escape" || event.keyCode === 27;
}

function closePopup() {
  try {
    window.close();
  } catch {
    // Popup already gone, or the smoke-test stub has no window.
  }
}

searchInput.addEventListener("keydown", (event) => {
  if (isEscape(event)) {
    event.preventDefault();
    closePopup();
    return;
  }

  const visible = Math.min(results.length, RENDER_LIMIT);
  if (!visible) return;

  if (event.key === "ArrowDown") {
    event.preventDefault();
    activeIndex = (activeIndex + 1) % visible;
    render();
  } else if (event.key === "ArrowUp") {
    event.preventDefault();
    activeIndex = (activeIndex - 1 + visible) % visible;
    render();
  } else if (event.key === "Enter") {
    event.preventDefault();
    const current = results[activeIndex];
    const row = listEl.querySelectorAll(".clip")[activeIndex];
    if (current && row) copyToClipboard(current.clip, row);
  }
});

document.getElementById("open-options").addEventListener("click", () => {
  chrome.runtime.openOptionsPage();
});

if (typeof globalThis.addEventListener === "function") {
  globalThis.addEventListener(
    "keydown",
    (event) => {
      if (!isEscape(event)) return;
      event.preventDefault();
      closePopup();
    },
    true
  );
}

// Clips render first and never wait on the model.
getClips()
  .then((stored) => {
    clips = stored;
    render();
    if (clips.length) initSemanticSearch();
  })
  .catch((error) => {
    console.error("[Yellow Pad] could not read clips", error);
    setStatus("Could not read stored clips");
  });
