// In-process cache for warm serverless instances. The byte budget counts bodies;
// maxEntries also bounds metadata and zero-length responses.
export default class CacheManager {
  constructor({ maxEntries = 128, maxBytes = 32 * 1024 * 1024, maxItemBytes = 2 * 1024 * 1024 } = {}) {
    this.entries = new Map();
    this.bytes = 0;
    this.maxEntries = maxEntries;
    this.maxBytes = maxBytes;
    this.maxItemBytes = Math.min(maxItemBytes, maxBytes);
  }

  delete(key) {
    const item = this.entries.get(key);
    if (item) this.bytes -= item.size;
    this.entries.delete(key);
  }

  match(key) {
    const item = this.entries.get(key);
    if (!item) return undefined;
    const seconds = Math.floor((item.expires - Date.now()) / 1000);
    if (seconds < 1) {
      this.delete(key);
      return undefined;
    }
    this.entries.delete(key);
    this.entries.set(key, item);
    const response = new Response(item.body, item.init);
    response.headers.set('Cache-Control', `public, max-age=${seconds}`);
    return response;
  }

  canStore(response) {
    const size = Number(response.headers.get('content-length'));
    return Number.isSafeInteger(size) && size > 0 && size <= this.maxItemBytes &&
      !!response.body && !response.headers.has('content-encoding') && this.maxEntries > 0;
  }

  async put(key, response) {
    if (!this.canStore(response)) return;
    const size = Number(response.headers.get('content-length'));
    const ttl = Number(response.headers.get('cache-control')?.match(/max-age=(\d+)/i)?.[1]);
    if (!Number.isSafeInteger(ttl) || ttl <= 0) return;

    // Do not trust Content-Length to bound an arrayBuffer() allocation.
    const expires = Date.now() + ttl * 1000;
    const body = new Uint8Array(size);
    const reader = response.body.getReader();
    let offset = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (offset + value.byteLength > size) {
        void reader.cancel().catch(() => {});
        return;
      }
      body.set(value, offset);
      offset += value.byteLength;
    }
    const now = Date.now();
    if (offset !== size || expires <= now) return;
    for (const [k, item] of this.entries) if (item.expires <= now) this.delete(k);
    this.delete(key);
    while (this.entries.size >= this.maxEntries || this.bytes + size > this.maxBytes) {
      this.delete(this.entries.keys().next().value);
    }
    const init = { status: response.status, statusText: response.statusText, headers: new Headers(response.headers) };
    this.entries.set(key, { init, body, size, expires });
    this.bytes += size;
  }
}
