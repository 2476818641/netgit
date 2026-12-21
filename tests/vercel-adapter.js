import { Readable, Writable } from 'node:stream';
import handler from '../vercel/api/proxy/[...path].js';

export async function runVercel(path, { method = 'GET', body, headers } = {}) {
  const req = Object.assign(Readable.from(body ? [Buffer.from(body)] : [], { objectMode: false }), {
    method, url: `/api/proxy${path}`, headers: { host: 'test.invalid', ...headers }
  });
  const chunks = [];
  const outgoing = new Headers();
  const res = new Writable({ write(chunk, _, done) { chunks.push(chunk); done(); } });
  res.setHeader = (name, values) => {
    for (const value of [values].flat()) outgoing.append(name, value);
  };
  await handler(req, res);
  return new Response(chunks.length ? Buffer.concat(chunks) : null, { status: res.statusCode, headers: outgoing });
}
