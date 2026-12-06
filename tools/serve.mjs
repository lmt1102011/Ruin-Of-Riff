// Static asset server. Run: node tools/serve.mjs [port]
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, extname, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const PORT = Number(process.env.PORT || process.argv[2] || 8123);
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
};

const server = createServer(async (req, res) => {
  try {
    let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path === '/') path = '/index.html';
    const full = join(ROOT, normalize(path).replace(/^([/\\])+/, ''));
    if (full !== ROOT && !full.startsWith(ROOT + sep)) {
      res.writeHead(403).end();
      return;
    }
    if (!(await stat(full)).isFile()) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, {
      'Content-Type': MIME[extname(full)] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(await readFile(full));
  } catch (error) {
    if (error.code === 'ENOENT' || error instanceof URIError) {
      res.writeHead(error instanceof URIError ? 400 : 404).end('Not found');
      return;
    }
    console.error('Static server request failed:', error);
    res.writeHead(500).end('Internal server error');
  }
});

server.listen(PORT, () => console.log(`Swordsman static files: http://localhost:${PORT}`));
