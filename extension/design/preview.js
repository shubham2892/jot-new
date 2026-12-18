/* Interactive design preview. Sample data only — no extension APIs. */

const CLIPS = [
  {
    text: "TypeError: cannot read property 'id' of undefined\n    at handleCheckout (checkout.ts:142)",
    source: "loomlocal.com",
    time: "12m ago",
    similar: false,
  },
  {
    text: "sk_test_51H8xQ2eZvKYlo2CkIm4kPqR7bNvXt3",
    source: "dashboard.stripe.com",
    time: "1h ago",
    similar: false,
  },
  {
    text: "docker compose -f docker-compose.dev.yml up --build --remove-orphans",
    source: "docs.docker.com",
    time: "3h ago",
    similar: false,
  },
  {
    text: 'ALTER TABLE notes ADD COLUMN custom_title text DEFAULT NULL;',
    source: "supabase.com",
    time: "yesterday",
    similar: false,
  },
  {
    text: "The deploy pipeline failed because the staging project was removed —\nreconnect before pushing again.",
    source: "github.com",
    time: "2d ago",
    similar: true,
  },
  {
    text: "postgresql://postgres:[YOUR-PASSWORD]@db.keczswwtxmxltqsphpsx.supabase.co:5432/postgres",
    source: "supabase.com",
    time: "5d ago",
    similar: false,
  },
];

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildText(container, text, query) {
  container.textContent = "";
  const tokens = query
    .toLowerCase()
    .split(/\s+/)
    .filter((token) => token.length > 1);

  if (!tokens.length) {
    container.textContent = text;
    return;
  }

  const pattern = new RegExp(tokens.map(escapeRegExp).join("|"), "gi");
  let cursor = 0;
  for (const match of text.matchAll(pattern)) {
    if (match.index > cursor) {
      container.appendChild(document.createTextNode(text.slice(cursor, match.index)));
    }
    const hit = document.createElement("mark");
    hit.textContent = match[0];
    container.appendChild(hit);
    cursor = match.index + match[0].length;
  }
  if (cursor < text.length) {
    container.appendChild(document.createTextNode(text.slice(cursor)));
  }
}

function buildRow(clip, query, { active = false, interactive = false } = {}) {
  const row = document.createElement(interactive ? "button" : "div");
  row.className = `row${active ? " is-active" : ""}`;
  if (interactive) row.type = "button";

  const text = document.createElement("div");
  text.className = "row-text";
  buildText(text, clip.text, query);
  row.appendChild(text);

  const meta = document.createElement("div");
  meta.className = "row-meta";

  const source = document.createElement("span");
  source.className = "row-source";
  const dot = document.createElement("span");
  dot.className = "source-dot";
  source.append(dot, document.createTextNode(clip.source));
  meta.appendChild(source);

  const sep = document.createElement("span");
  sep.className = "row-sep";
  sep.textContent = "·";
  meta.append(sep, Object.assign(document.createElement("span"), { textContent: clip.time }));

  if (clip.similar) {
    const chip = document.createElement("span");
    chip.className = "chip similar";
    chip.textContent = "similar";
    meta.appendChild(chip);
  }

  row.appendChild(meta);
  return row;
}

/* ---------------- spotlight ---------------- */

const input = document.getElementById("spot-input");
const dropdown = document.getElementById("spot-dropdown");
const resultsEl = document.getElementById("spot-results");
const footCount = document.getElementById("foot-count");
const toast = document.getElementById("toast");
let activeIndex = 0;
let browsing = false;

function filtered() {
  const query = input.value.trim().toLowerCase();
  if (!query) return CLIPS;
  const tokens = query.split(/\s+/).filter(Boolean);
  return CLIPS.filter((clip) => {
    const haystack = `${clip.text} ${clip.source}`.toLowerCase();
    return tokens.some((token) => haystack.includes(token));
  });
}

function renderSpotlight() {
  const query = input.value.trim();
  const rows = filtered();
  const showList = Boolean(query) || browsing;
  dropdown.hidden = !showList;
  activeIndex = Math.min(activeIndex, Math.max(rows.length - 1, 0));
  resultsEl.textContent = "";

  if (!showList) return;

  if (!rows.length) {
    const empty = document.createElement("div");
    empty.className = "row-empty";
    empty.textContent = "Nothing matches yet.";
    resultsEl.appendChild(empty);
    footCount.textContent = "0 clips";
    return;
  }

  rows.forEach((clip, index) => {
    const row = buildRow(clip, query, { active: index === activeIndex, interactive: true });
    row.addEventListener("click", () => {
      activeIndex = index;
      renderSpotlight();
      showToast();
    });
    resultsEl.appendChild(row);
  });

  footCount.textContent = `${rows.length} clip${rows.length === 1 ? "" : "s"}`;
}

let toastTimer = null;
function showToast() {
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 1300);
}

input.addEventListener("input", () => {
  activeIndex = 0;
  browsing = Boolean(input.value.trim());
  renderSpotlight();
});

input.addEventListener("keydown", (event) => {
  if (event.key === "Escape" || event.code === "Escape" || event.keyCode === 27) {
    event.preventDefault();
    input.value = "";
    browsing = false;
    activeIndex = 0;
    renderSpotlight();
    return;
  }
  const rows = filtered();
  if (event.key === "ArrowDown") {
    event.preventDefault();
    browsing = true;
    activeIndex = rows.length ? (activeIndex + 1) % rows.length : 0;
    renderSpotlight();
  } else if (event.key === "ArrowUp") {
    event.preventDefault();
    activeIndex = (activeIndex - 1 + rows.length) % rows.length;
    renderSpotlight();
  } else if (event.key === "Enter") {
    event.preventDefault();
    showToast();
  }
});

/* ---------------- popup ---------------- */

const popupList = document.getElementById("popup-list");
for (const clip of [...CLIPS, ...CLIPS]) {
  popupList.appendChild(buildRow(clip, "", { interactive: true }));
}

/* ---------------- controls ---------------- */

document.getElementById("theme").addEventListener("click", (event) => {
  const isDark = document.documentElement.classList.toggle("dark");
  event.target.textContent = isDark ? "Light" : "Dark";
});

document.getElementById("replay").addEventListener("click", () => {
  const panel = document.getElementById("spotlight");
  panel.style.animation = "none";
  void panel.offsetWidth;
  panel.style.animation = "";
  input.focus();
});

renderSpotlight();
input.focus();
