#!/usr/bin/env node
// Zero-dependency static file server for the screensaver.
//   npm start                 → http://localhost:8080
//   PORT=9000 npm start       → another port (HOST=0.0.0.0 to reach it from other machines on your network)
//   node server.js 8081 _site → serve another folder, such as a site built by tools/build-site.mjs
// The page is ES modules and fetches music/*.mp3, so it has to be served over HTTP (file:// will not load it).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.mp4': 'video/mp4',
};

function send(res, code, body, type = 'text/plain; charset=utf-8') {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-cache' });
  res.end(body);
}

export function createServer(root = ROOT) {
  return http.createServer((req, res) => {
    let rel;
    try {
      rel = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    } catch {
      return send(res, 400, 'bad request');
    }
    if (rel.endsWith('/')) rel += 'index.html';
    const file = path.join(root, path.normalize(rel));
    if (!file.startsWith(root + path.sep)) return send(res, 403, 'forbidden');
    fs.stat(file, (err, st) => {
      if (err || !st.isFile()) return send(res, 404, 'not found: ' + rel);
      const type = TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream';
      const head = { 'Content-Type': type, 'Cache-Control': 'no-cache', 'Accept-Ranges': 'bytes' };
      // byte ranges, so audio and video can seek
      const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
      if (m && (m[1] || m[2])) {
        const start = m[1] ? +m[1] : Math.max(0, st.size - +m[2]);
        const end = m[1] && m[2] ? Math.min(+m[2], st.size - 1) : st.size - 1;
        if (start > end || start >= st.size) return send(res, 416, 'range not satisfiable');
        res.writeHead(206, {
          ...head,
          'Content-Range': `bytes ${start}-${end}/${st.size}`,
          'Content-Length': end - start + 1,
        });
        if (req.method === 'HEAD') return res.end();
        return fs.createReadStream(file, { start, end }).pipe(res);
      }
      res.writeHead(200, { ...head, 'Content-Length': st.size });
      if (req.method === 'HEAD') return res.end();
      fs.createReadStream(file).pipe(res);
    });
  });
}

// run directly: node server.js [port] [folder]
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = +(process.argv[2] || process.env.PORT || 8080);
  const host = process.env.HOST || '127.0.0.1',
    dir = path.resolve(process.argv[3] || ROOT);
  createServer(dir).listen(port, host, () => {
    console.log(`NERV screensaver: http://localhost:${port}/` + (dir === ROOT ? '' : `  (serving ${dir})`));
    if (!fs.existsSync(path.join(dir, 'music', 'Decisive Battle.mp3')))
      console.log(
        'Note: music/Decisive Battle.mp3 not found. Put both MP3s in music/ or load them from the settings panel.'
      );
  });
}
