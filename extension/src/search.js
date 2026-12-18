export const PREVIEW_LIMIT = 400;

const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "but", "by", "for", "from", "how",
  "i", "in", "is", "it", "me", "my", "of", "on", "or", "that", "the", "to",
  "was", "what", "when", "where", "which", "with", "you", "your",
]);

export function parseQuery(raw) {
  const normalized = raw.trim().toLowerCase();
  if (!normalized) return { tokens: [], phrase: "" };

  const all = normalized
    .split(/[\s,;!?"']+/)
    .map((word) => word.replace(/^[.\-_/(]+|[.\-_/):]+$/g, ""))
    .filter(Boolean);

  const meaningful = all.filter((word) => !STOP_WORDS.has(word));
  return { tokens: meaningful.length ? meaningful : all, phrase: normalized };
}

const COVERAGE_WEIGHT = 100;

export function scoreClip(clip, tokens, phrase) {
  const text = clip.text.toLowerCase();
  const title = (clip.title ?? "").toLowerCase();
  const host = (clip.host ?? "").toLowerCase();

  let matched = 0;
  let fieldScore = 0;

  for (const token of tokens) {
    const inText = text.includes(token);
    const inTitle = title.includes(token);
    const inHost = host.includes(token);
    if (!inText && !inTitle && !inHost) continue;
    matched += 1;
    if (inText) fieldScore += 3;
    if (inHost) fieldScore += 2;
    if (inTitle) fieldScore += 1;
  }

  if (matched === 0) return null;

  const phraseBonus = phrase && text.includes(phrase) ? 10 : 0;
  return matched * COVERAGE_WEIGHT + fieldScore + phraseBonus;
}

export function rankClips(clips, query, extras = []) {
  const { tokens, phrase } = parseQuery(query);
  if (!tokens.length) {
    return clips.map((clip, index) => ({
      clip,
      score: extras[index]?.score ?? 0,
      semanticOnly: false,
      similarity: extras[index]?.similarity ?? 0,
    }));
  }

  return clips
    .map((clip, index) => {
      const literal = scoreClip(clip, tokens, phrase);
      const extra = extras[index];
      const similarity = extra?.similarity ?? 0;
      const semanticScore = extra?.semanticScore ?? 0;
      if (literal === null && semanticScore === 0) return null;
      return {
        clip,
        score: (literal ?? 0) + semanticScore,
        semanticOnly: literal === null,
        similarity,
      };
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score || b.clip.capturedAt - a.clip.capturedAt);
}

/**
 * Build the preview as text nodes rather than markup. Clip text comes from
 * arbitrary web pages, so it is never interpreted as HTML.
 */
export function renderPreview(target, text, tokens, previewLimit = PREVIEW_LIMIT) {
  target.textContent = "";

  let source = text;
  if (tokens.length && text.length > previewLimit) {
    const lower = text.toLowerCase();
    const firstHit = Math.min(
      ...tokens.map((token) => lower.indexOf(token)).filter((index) => index !== -1)
    );
    if (Number.isFinite(firstHit) && firstHit > 80) {
      source = `…${text.slice(firstHit - 60)}`;
    }
  }
  const preview =
    source.length > previewLimit ? `${source.slice(0, previewLimit)}…` : source;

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
