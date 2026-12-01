import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const nginxPort = Number(process.env.NGINX_PORT) || 8080;
const envPort = Number(process.env.PORT);
const PORT =
  envPort && envPort !== nginxPort ? envPort : Number(process.env.DEFAULT_APP_PORT) || 3000;
const HOST = '0.0.0.0';

function isBlockedPath(reqPath) {
  const lower = reqPath.toLowerCase();
  if (
    lower === '/server.js' ||
    lower === '/package.json' ||
    lower === '/package-lock.json' ||
    lower === '/bun.lock' ||
    lower === '/metadata.json' ||
    lower.startsWith('/node_modules/')
  ) {
    return true;
  }
  return lower.split('/').some((seg) => seg.startsWith('.'));
}

function getCacheControl(filePath) {
  const lower = filePath.toLowerCase();
  if (
    lower.endsWith('.html') ||
    lower.endsWith('sw.js') ||
    lower.endsWith('.webmanifest') ||
    lower.endsWith('manifest.json')
  ) {
    return 'no-cache, no-store, must-revalidate';
  }
  if (lower.endsWith('.js') || lower.endsWith('.css')) {
    return 'no-cache, must-revalidate';
  }
  return null;
}

const MIME_TYPES = {
  '.html': 'text/html; charset=UTF-8',
  '.js': 'text/javascript; charset=UTF-8',
  '.mjs': 'text/javascript; charset=UTF-8',
  '.css': 'text/css; charset=UTF-8',
  '.json': 'application/json; charset=UTF-8',
  '.webmanifest': 'application/manifest+json; charset=UTF-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.bin': 'application/octet-stream',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=UTF-8',
  '.woff2': 'font/woff2',
};

async function startWithExpress() {
  const { default: express } = await import('express');
  const app = express();

  app.use((req, res, next) => {
    if (isBlockedPath(req.path)) {
      return res.status(404).send('Not found');
    }
    next();
  });

  app.use(
    express.static(__dirname, {
      dotfiles: 'ignore',
      index: ['index.html'],
      setHeaders: (res, filePath) => {
        const cache = getCacheControl(filePath);
        if (cache) res.setHeader('Cache-Control', cache);
      },
    })
  );

  app.listen(PORT, HOST, () => {
    console.log(`Static games server listening at http://${HOST}:${PORT}`);
  });
}

function startWithBuiltinHttp() {
  const rootPrefix = __dirname.endsWith(path.sep) ? __dirname : __dirname + path.sep;
  const server = http.createServer((req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'text/plain; charset=UTF-8' });
      res.end('Method Not Allowed');
      return;
    }

    let reqUrl;
    try {
      reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    } catch {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=UTF-8' });
      res.end('Bad Request');
      return;
    }

    let decodedPath;
    try {
      decodedPath = decodeURIComponent(reqUrl.pathname);
    } catch {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=UTF-8' });
      res.end('Bad Request');
      return;
    }

    if (isBlockedPath(decodedPath)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=UTF-8' });
      res.end('Not found');
      return;
    }

    const rel = decodedPath.replace(/^\/+/, '');
    let target = path.resolve(__dirname, rel);
    if (target !== __dirname && !target.startsWith(rootPrefix)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=UTF-8' });
      res.end('Forbidden');
      return;
    }

    fs.stat(target, (statErr, stats) => {
      if (statErr) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=UTF-8' });
        res.end('Not found');
        return;
      }

      if (stats.isDirectory()) {
        if (!decodedPath.endsWith('/')) {
          res.writeHead(301, { Location: `${decodedPath}/${reqUrl.search}` });
          res.end();
          return;
        }
        target = path.join(target, 'index.html');
        fs.stat(target, (idxErr, idxStats) => {
          if (idxErr || !idxStats.isFile()) {
            res.writeHead(404, { 'Content-Type': 'text/plain; charset=UTF-8' });
            res.end('Not found');
            return;
          }
          sendFile(target, idxStats);
        });
        return;
      }

      if (!stats.isFile()) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=UTF-8' });
        res.end('Not found');
        return;
      }
      sendFile(target, stats);
    });

    function sendFile(filePath, fileStats) {
      const ext = path.extname(filePath).toLowerCase();
      const headers = {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Content-Length': fileStats.size,
      };
      const cache = getCacheControl(filePath);
      if (cache) headers['Cache-Control'] = cache;
      res.writeHead(200, headers);
      if (req.method === 'HEAD') {
        res.end();
        return;
      }
      fs.createReadStream(filePath).pipe(res);
    }
  });

  server.listen(PORT, HOST, () => {
    console.log(`Static games server (builtin fallback) listening at http://${HOST}:${PORT}`);
  });
}

startWithExpress().catch(() => {
  startWithBuiltinHttp();
});
