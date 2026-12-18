/**
 * Smoke test for popup.js: loads the real module against a minimal DOM stub
 * and drives a search. Catches runtime errors (TDZ, undefined refs) that
 * `node --check` cannot see.
 */
const clipsFixture = [
  {
    id: "1",
    text: "TypeError: cannot read property 'id' of undefined\n  at handler.js:42",
    title: "devenv dashboard",
    host: "loomlocal.com",
    url: "https://loomlocal.com/",
    capturedAt: Date.now() - 1000,
  },
  {
    id: "2",
    text: "sk_test_51H8xQ2ExampleKeyValue",
    title: "API keys | Stripe",
    host: "dashboard.stripe.com",
    url: "https://dashboard.stripe.com/apikeys",
    capturedAt: Date.now() - 50000,
  },
];

const listeners = new Map();

function makeEl(id) {
  return {
    id,
    value: "",
    textContent: "",
    hidden: false,
    title: "",
    classList: { add() {}, remove() {} },
    addEventListener(type, fn) {
      listeners.set(`${id}:${type}`, fn);
    },
    appendChild() {},
    querySelector: () => makeEl("child"),
  };
}

const elements = {
  search: makeEl("search"),
  list: makeEl("list"),
  count: makeEl("count"),
  "model-status": makeEl("model-status"),
  "fallback-notice": makeEl("fallback-notice"),
  "open-options": makeEl("open-options"),
  "clip-template": {
    ...makeEl("clip-template"),
    content: { cloneNode: () => ({ querySelector: () => makeEl("node") }) },
  },
};

globalThis.document = {
  getElementById: (id) => elements[id] ?? makeEl(id),
  createElement: (tag) => makeEl(tag),
  createTextNode: (t) => ({ text: t }),
};

globalThis.chrome = {
  runtime: { getURL: (p) => `chrome-extension://test/${p}`, openOptionsPage() {} },
  storage: {
    local: {
      get: async (key) => (key === "clips" ? { clips: clipsFixture } : {}),
      set: async () => {},
    },
  },
};

Object.defineProperty(globalThis, "navigator", {
  value: { clipboard: { writeText: async () => {} } },
  configurable: true,
});

const { parseQuery, scoreClip, rankClips } = await import(
  new URL("../src/search.js", import.meta.url).href
);

const query = parseQuery("error loomlocal");
if (query.tokens.join(" ") !== "error loomlocal") {
  console.log("FAIL: parseQuery tokens", query.tokens);
  process.exit(1);
}
if (scoreClip(clipsFixture[0], query.tokens, query.phrase) === null) {
  console.log("FAIL: scoreClip missed the loomlocal error clip");
  process.exit(1);
}
const ranked = rankClips(clipsFixture, "stripe key");
if (ranked[0]?.clip.id !== "2") {
  console.log("FAIL: rankClips did not put the Stripe key first");
  process.exit(1);
}
console.log("ok   search.js ranking");

const failures = [];
process.on("uncaughtException", (e) => failures.push(e));
process.on("unhandledRejection", (e) => failures.push(e));

await import(
  new URL("../src/popup.js", import.meta.url).href
);
await new Promise((r) => setTimeout(r, 300));

const onInput = listeners.get("search:input");
if (!onInput) {
  console.log("FAIL: search input handler never registered");
  process.exit(1);
}

for (const query of ["error loomlocal", "stripe key", "handler.js", "zzzz nothing"]) {
  elements.search.value = query;
  try {
    onInput();
    console.log(`ok   "${query}" -> ${elements.count.textContent}`);
  } catch (error) {
    console.log(`FAIL "${query}" -> ${error.constructor.name}: ${error.message}`);
    failures.push(error);
  }
}

const real = failures.filter((f) => !/model|wasm|onnx|fetch/i.test(f?.message ?? ""));
if (real.length) {
  console.log("\nRUNTIME ERRORS:");
  for (const f of real) console.log(" ", f.message);
  process.exit(1);
}
console.log("\nno runtime errors in the search path");
