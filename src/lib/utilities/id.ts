/** Collision-resistant id using Web Crypto (available in browsers and Node 19+). */
export function uid(prefix = ""): string {
  const bytes = new Uint8Array(12);
  globalThis.crypto.getRandomValues(bytes);
  let s = "";
  for (const b of bytes) s += b.toString(36).padStart(2, "0");
  return prefix ? `${prefix}_${s.slice(0, 16)}` : s.slice(0, 16);
}

/** Deterministic FNV-1a hash, used for de-duplication keys. */
export function hash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

export function nowIso() {
  return new Date().toISOString();
}
