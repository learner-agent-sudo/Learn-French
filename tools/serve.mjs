// A small local web server for previewing the app: `npm start`, then open the address it prints.
// It serves the app under /Learn-French/, exactly as GitHub Pages does, so broken paths show up early.
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('../site', import.meta.url)));
const port = Number(process.argv[2]) || 4173;
const base = '/Learn-French/';
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg',
  '.txt': 'text/plain; charset=utf-8', '.png': 'image/png', '.webmanifest': 'application/manifest+json',
  '.wasm': 'application/wasm', '.webm': 'video/webm', '.mp4': 'video/mp4', '.webp': 'image/webp',
};

createServer((request, response) => {
  const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
  if (path === '/') return response.writeHead(302, { location: base }).end();
  const file = resolve(join(root, path.slice(base.length) || 'index.html'));
  const inside = path.startsWith(base) && file.startsWith(root + sep);
  if (!inside || !existsSync(file) || statSync(file).isDirectory()) return response.writeHead(404).end('Not found');
  const { size } = statSync(file);
  const [, from, to = size - 1] = /^bytes=(\d+)-(\d+)?$/.exec(request.headers.range ?? '') ?? []; // a film that starts in the middle asks for the rest only
  const part = from === undefined ? { start: 0, end: size - 1 } : { start: Number(from), end: Math.min(Number(to), size - 1) };
  if (part.start >= size && size) return response.writeHead(416, { 'content-range': `bytes */${size}` }).end();
  response.writeHead(from === undefined ? 200 : 206, {
    'content-type': types[extname(file)] ?? 'application/octet-stream', 'content-length': part.end - part.start + 1, 'accept-ranges': 'bytes',
    ...(from !== undefined && { 'content-range': `bytes ${part.start}-${part.end}/${size}` }),
  });
  if (request.method === 'HEAD' || !size) return response.end();
  createReadStream(file, part).pipe(response);
}).listen(port, '127.0.0.1', () => console.log(`Learn French is running at http://127.0.0.1:${port}${base}`));
