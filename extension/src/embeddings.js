import { env, pipeline } from "../vendor/transformers.js";

export const MODEL_ID = "Xenova/all-MiniLM-L6-v2";
export const VECTOR_DIMENSIONS = 384;

/** Long clips are truncated before embedding; the model only reads the first ~256 tokens anyway. */
const MAX_INPUT_CHARS = 2000;

/**
 * Everything is loaded from inside the extension package. Remote models are
 * disabled outright so a missing local file fails loudly instead of silently
 * reaching for huggingface.co — which would both break the no-network promise
 * and fail against the connect-src policy.
 */
env.allowRemoteModels = false;
env.allowLocalModels = true;
env.localModelPath = chrome.runtime.getURL("models/");

const wasmBackend = env.backends?.onnx?.wasm;
if (wasmBackend) {
  wasmBackend.wasmPaths = chrome.runtime.getURL("vendor/");
  // Extension pages are not cross-origin isolated, so SharedArrayBuffer — and
  // therefore multi-threaded ORT — is unavailable.
  wasmBackend.numThreads = 1;
  wasmBackend.proxy = false;
}

let extractorPromise = null;

export function isModelLoaded() {
  return extractorPromise !== null;
}

export function loadModel(onProgress) {
  if (!extractorPromise) {
    extractorPromise = pipeline("feature-extraction", MODEL_ID, {
      device: "wasm",
      dtype: "q8",
      progress_callback: onProgress,
    });
  }
  return extractorPromise;
}

export async function embed(text) {
  const extractor = await loadModel();
  const input = text.length > MAX_INPUT_CHARS ? text.slice(0, MAX_INPUT_CHARS) : text;
  const output = await extractor(input, { pooling: "mean", normalize: true });
  return output.data;
}

/**
 * Store vectors as int8 rather than float32: the model already returns unit
 * vectors, so a single byte per dimension costs almost no accuracy and cuts
 * each clip's footprint from ~8KB of JSON numbers to a 512-character string.
 */
export function packVector(vector) {
  const bytes = new Uint8Array(vector.length);
  for (let i = 0; i < vector.length; i += 1) {
    const scaled = Math.round(vector[i] * 127);
    bytes[i] = Math.max(-127, Math.min(127, scaled)) & 0xff;
  }
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function unpackVector(packed) {
  const binary = atob(packed);
  const vector = new Int8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    vector[i] = (binary.charCodeAt(i) << 24) >> 24;
  }
  return vector;
}

/**
 * Both operands are unit vectors, so the dot product is the cosine similarity.
 * Dividing by 127² undoes the int8 scaling on each side.
 */
export function cosineSimilarity(packedVector, queryVector) {
  const stored = unpackVector(packedVector);
  if (stored.length !== queryVector.length) return 0;
  let dot = 0;
  for (let i = 0; i < stored.length; i += 1) {
    dot += stored[i] * queryVector[i];
  }
  return dot / (127 * 127);
}

export function packQueryVector(vector) {
  const scaled = new Int8Array(vector.length);
  for (let i = 0; i < vector.length; i += 1) {
    scaled[i] = Math.max(-127, Math.min(127, Math.round(vector[i] * 127)));
  }
  return scaled;
}
