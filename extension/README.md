# Yellow Pad Clipboard

A local-only Chrome extension that records everything you copy on the web, along
with the page it came from.

No build step. No dependencies. No network permissions.

## Load it locally

1. Run `bash scripts/fetch-assets.sh` to download the runtime and model
   (~44MB, kept out of git)
2. Open `chrome://extensions`
3. Turn on **Developer mode** (top right)
4. Click **Load unpacked** and select this `extension/` directory
5. Copy some text on any page, then press ⌘⇧K (Ctrl+Shift+K) or click the toolbar icon

Chrome will warn that the extension can *"read and change all your data on all
websites."* That permission is what allows copy events to be observed on every
page; there is no narrower permission that permits passive capture.

After editing any file, press the reload icon on the extension card. Content
script changes also need a refresh of whatever tab you are testing on.

Run `node scripts/smoke-test.mjs` before reloading. It loads `popup.js` against
a stub DOM and drives a few searches, which catches runtime errors — undefined
references, shadowed bindings — that a syntax check cannot see. The model is
expected to fail there; only the search path matters.

## What gets captured

| Trigger | Covered | How |
| --- | --- | --- |
| Ctrl/Cmd+C, right-click → Copy | yes | `copy` event listener |
| Cut | yes | `cut` event listener |
| "Copy" buttons on docs and code sites | yes | wraps `navigator.clipboard.writeText` in the page's world |
| Older copy buttons | yes | wraps `document.execCommand('copy')` |
| Copies made outside the browser | **no** | a browser extension cannot see the system clipboard |
| `chrome://` pages, the Web Store | **no** | Chrome forbids content scripts there |

Each clip stores the text, the page URL and title, the hostname, a timestamp,
and which mechanism captured it.

## What never gets captured

- Anything selected inside a password field
- Anything copied on a page matching the exclusion list
- Selections shorter than 2 characters or longer than 100,000

Exclusions are checked inside the tab before anything is sent to the extension,
and again in the service worker against both the top-level page and the frame.

## Exclusion patterns

One per line in Settings:

```
bank.com              also covers www.bank.com and any subdomain
*.internal.dev        explicit wildcard
github.com/settings*  path prefixes
```

## Storage

Clips live in `chrome.storage.local`, capped at 5,000 (oldest dropped first).
Export or delete everything from Settings at any time.

## Verifying the privacy claim

- `manifest.json` declares no `host_permissions`, so the service worker cannot
  make cross-origin requests.
- The content security policy sets `connect-src 'self'`.
- There is no analytics, telemetry, or remote endpoint anywhere in `src/`.

Note that a content script running inside a page can technically reach the
network through the page's own context. The manifest alone therefore narrows
what is possible but does not prove absence — reading `src/` does.

## Opening search

- **⌘⇧K** on a Mac, **Ctrl+Shift+K** elsewhere, puts a search box in the
  middle of the current page. Type to search, Enter copies, Esc closes.
  Word search only — the embedding model stays in the toolbar popup.
- The **toolbar icon** is the full history: newest first, hybrid search
  (words + meaning), delete, settings.
- The overlay cannot appear on `chrome://` pages or the Web Store.
- Change the shortcut at `chrome://extensions/shortcuts`.

## Search

Two scorers run together and their results are merged.

**Word matching** splits the query, drops filler words, and matches each term
against the clip text, page title, and hostname independently — so
`error loomlocal` finds text containing "error" that was copied from
loomlocal.com. Clips matching more of the query rank higher; one word that
happens not to appear does not discard an otherwise good hit.

**Semantic matching** embeds every clip with all-MiniLM-L6-v2 (384 dimensions)
and compares them to the embedded query by cosine similarity. Results found
this way but *not* by word matching are tagged `similar`, which makes it easy to
judge whether the model is earning its 23MB.

Both matter: embeddings are poor at exact tokens like `sk_test_51H8xQ2` or
`handler.js:42`, which word matching nails, while meaning-based recall handles
"that thing about the deploy failing". Neither alone is enough.

Vectors are quantized to int8 (512 bytes per clip, ~0.999 self-similarity after
round-trip) and stored inline with the clip.

The model runs entirely inside the extension. `env.allowRemoteModels` is off, so
a missing local file fails loudly rather than silently fetching from
huggingface.co. Inference happens in the popup, since MV3 service workers have
no DOM and are killed unpredictably.

## Known gaps

- Clips are embedded when the popup next opens, not at capture time, so the
  first open after a burst of copying does a short indexing pass.
- The search box cannot appear on `chrome://` pages or the Web Store.
- `chrome.storage.local` is convenient but not indexed; this will want IndexedDB
  once clip counts get large.
- Web terminals that paint to canvas cannot be captured — there is no DOM text
  to read.
