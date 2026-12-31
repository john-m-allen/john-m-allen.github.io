import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const nginxPort = process.env.NGINX_PORT ? Number(process.env.NGINX_PORT) : null;
const envPort = Number(process.env.PORT);
const PORT =
  envPort && envPort !== nginxPort ? envPort : Number(process.env.DEFAULT_APP_PORT) || 3000;
const HOST = '0.0.0.0';

const COMPRESSIBLE_EXTS = new Set([
  '.html', '.js', '.mjs', '.css', '.json', '.webmanifest', '.svg', '.txt', '.wasm', '.glb', '.gltf',
]);

function shouldGzip(req, ext, size) {
  if (!COMPRESSIBLE_EXTS.has(ext) || size < 1024) return false;
  const ae = String(req.headers['accept-encoding'] || '');
  return /\bgzip\b/i.test(ae);
}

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
  if (
    lower.endsWith('.glb') ||
    lower.endsWith('.gltf') ||
    lower.endsWith('.wasm') ||
    lower.endsWith('.woff2') ||
    lower.endsWith('.png') ||
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg') ||
    lower.endsWith('.webp')
  ) {
    return 'public, max-age=604800, stale-while-revalidate=86400';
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

function attachLifecycle(server) {
  let shuttingDown = false;
  const shutdown = () => {
    if (shuttingDown) return;
    shuttingDown = true;
    try {
      if (typeof server.closeIdleConnections === 'function') {
        server.closeIdleConnections();
      }
      if (typeof server.closeAllConnections === 'function') {
        server.closeAllConnections();
      }
      server.close(() => process.exit(0));
      setTimeout(() => process.exit(0), 250).unref();
    } catch {
      process.exit(0);
    }
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
  process.once('SIGHUP', shutdown);
}

function listenWithRetry(server, port, host, label, attempt = 0) {
  if (attempt === 0) {
    attachLifecycle(server);
  }
  return new Promise((resolve, reject) => {
    const onError = (err) => {
      server.removeListener('listening', onListening);
      if (err && err.code === 'EADDRINUSE' && attempt < 40) {
        setTimeout(() => {
          listenWithRetry(server, port, host, label, attempt + 1).then(resolve, reject);
        }, 250);
        return;
      }
      reject(err);
    };
    const onListening = () => {
      server.removeListener('error', onError);
      console.log(`${label} listening at http://${host}:${port}`);
      resolve(server);
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port, host);
  });
}

async function createExpressServer() {
  const { default: express } = await import('express');
  const app = express();

  app.use((req, res, next) => {
    if (isBlockedPath(req.path)) {
      return res.status(404).send('Not found');
    }
    if ((req.method !== 'GET' && req.method !== 'HEAD') || req.headers.range) {
      return next();
    }
    let rel;
    try {
      rel = decodeURIComponent(req.path || '/').replace(/^\/+/, '');
    } catch {
      return next();
    }
    let candidate = path.resolve(__dirname, rel);
    const rootPrefix = __dirname.endsWith(path.sep) ? __dirname : __dirname + path.sep;
    if (candidate !== __dirname && !candidate.startsWith(rootPrefix)) {
      return next();
    }
    fs.stat(candidate, (err, stats) => {
      if (err) return next();
      const target = stats.isDirectory() ? path.join(candidate, 'index.html') : candidate;
      const ext = path.extname(target).toLowerCase();
      if (!shouldGzip(req, ext, stats.isDirectory() ? 2048 : stats.size)) return next();
      fs.stat(target, (tErr, tStats) => {
        if (tErr || !tStats.isFile() || !shouldGzip(req, ext, tStats.size)) return next();
        const cache = getCacheControl(target);
        res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
        res.setHeader('Content-Encoding', 'gzip');
        res.setHeader('Vary', 'Accept-Encoding');
        if (cache) res.setHeader('Cache-Control', cache);
        if (req.method === 'HEAD') return res.status(200).end();
        const gz = zlib.createGzip({ level: ext === '.glb' ? 3 : 6 });
        fs.createReadStream(target).on('error', () => next()).pipe(gz).pipe(res);
      });
    });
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

  app.use((err, _req, res, _next) => {
    const status = err && err.status ? err.status : 400;
    res.status(status).send('Bad Request');
  });

  return { server: http.createServer(app), label: 'Static games server' };
}

function createBuiltinHttpServer() {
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
      const useGzip = !req.headers.range && shouldGzip(req, ext, fileStats.size);
      const headers = {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      };
      if (useGzip) {
        headers['Content-Encoding'] = 'gzip';
        headers['Vary'] = 'Accept-Encoding';
      } else {
        headers['Content-Length'] = fileStats.size;
      }
      const cache = getCacheControl(filePath);
      if (cache) headers['Cache-Control'] = cache;
      res.writeHead(200, headers);
      if (req.method === 'HEAD') {
        res.end();
        return;
      }
      if (useGzip) {
        fs.createReadStream(filePath).pipe(zlib.createGzip({ level: ext === '.glb' ? 3 : 6 })).pipe(res);
      } else {
        fs.createReadStream(filePath).pipe(res);
      }
    }
  });

  return { server, label: 'Static games server (builtin fallback)' };
}

async function start() {
  let target;
  try {
    target = await createExpressServer();
  } catch (err) {
    console.warn(
      'Express unavailable, using built-in HTTP fallback:',
      err && err.message ? err.message : err
    );
    target = createBuiltinHttpServer();
  }
  await listenWithRetry(target.server, PORT, HOST, target.label);
}

start().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
