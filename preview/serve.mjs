#!/usr/bin/env node
/**
 * PorKeat — Profile Preview server (zero dependencies)
 *
 *   node preview/serve.mjs            → http://localhost:4173/preview/
 *   PORT=5000 node preview/serve.mjs  → custom port
 *
 * Serves the repository root statically (so /assets/*.png, /preview/*, /tools/fonts/*
 * resolve exactly like they would on raw.githubusercontent.com) and exposes:
 *
 *   GET /api/readme           → { ok, html, cached, renderedAt, durationMs, source }
 *   GET /api/readme?fresh=1   → bypass the in-memory cache and re-render via GitHub
 *
 * README.md is rendered with GitHub's own Markdown pipeline (`gh api markdown`,
 * GFM mode, context PorKeat/PorKeat) so the preview matches github.com.
 */

import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const README_PATH = path.join(ROOT, 'README.md');
const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || undefined;
const GITHUB_CONTEXT = 'PorKeat/PorKeat';
const GH_TIMEOUT_MS = 30_000;

/* ------------------------------------------------------------------ */
/* MIME types                                                          */
/* ------------------------------------------------------------------ */

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.pdf': 'application/pdf',
};

/* ------------------------------------------------------------------ */
/* GitHub markdown rendering                                           */
/* ------------------------------------------------------------------ */

/**
 * Render markdown text through GitHub's markdown API using the `gh` CLI.
 * @param {string} text raw markdown
 * @returns {Promise<string>} rendered HTML
 */
function renderWithGitHub(text) {
  return new Promise((resolve, reject) => {
    let child;
    try {
      child = spawn('gh', ['api', 'markdown', '--input', '-'], {
        stdio: ['pipe', 'pipe', 'pipe'],
        env: process.env,
      });
    } catch (err) {
      reject(new Error(`Could not start \`gh\`: ${err.message}`));
      return;
    }

    let stdout = '';
    let stderr = '';
    let settled = false;

    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn(value);
    };

    const timer = setTimeout(() => {
      try {
        child.kill('SIGKILL');
      } catch {
        /* ignore */
      }
      finish(reject, new Error(`\`gh api markdown\` timed out after ${GH_TIMEOUT_MS / 1000}s`));
    }, GH_TIMEOUT_MS);

    child.on('error', (err) => {
      if (err.code === 'ENOENT') {
        finish(
          reject,
          new Error(
            '`gh` CLI was not found in PATH. Install GitHub CLI (https://cli.github.com) and run `gh auth login`.'
          )
        );
      } else {
        finish(reject, new Error(`Could not run \`gh\`: ${err.message}`));
      }
    });

    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
    });

    child.on('close', (code) => {
      if (code === 0) {
        finish(resolve, stdout);
      } else {
        const detail = stderr.trim().replace(/^gh:\s*/i, '') || `gh exited with code ${code}`;
        finish(reject, new Error(detail));
      }
    });

    // gh api markdown --input - expects a JSON request body on stdin.
    try {
      child.stdin.on('error', () => {
        /* EPIPE is surfaced through stderr / close */
      });
      child.stdin.end(
        JSON.stringify({
          text,
          mode: 'gfm',
          context: GITHUB_CONTEXT,
        })
      );
    } catch (err) {
      finish(reject, new Error(`Could not send markdown to \`gh\`: ${err.message}`));
    }
  });
}

function hintFor(message) {
  const m = String(message || '').toLowerCase();
  if (m.includes('not found in path')) return 'Install the GitHub CLI, then restart this server.';
  if (m.includes('auth') || m.includes('login') || m.includes('token') || m.includes('http 401')) {
    return 'Run `gh auth login` (as the PorKeat account) in a terminal, then hit Retry.';
  }
  if (m.includes('timed out') || m.includes('network') || m.includes('dial') || m.includes('http 5')) {
    return 'Check your internet connection, then hit Retry.';
  }
  return 'Check `gh auth status` and your network, then hit Retry.';
}

/* ------------------------------------------------------------------ */
/* README cache                                                        */
/* ------------------------------------------------------------------ */

/** @type {{ key: string, html: string, renderedAt: string, durationMs: number, bytes: number, mtime: string } | null} */
let readmeCache = null;

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

async function handleReadmeApi(req, res, url) {
  const fresh = url.searchParams.get('fresh') === '1' || url.searchParams.get('fresh') === 'true';
  let text;
  let stat;
  try {
    [text, stat] = await Promise.all([fsp.readFile(README_PATH, 'utf8'), fsp.stat(README_PATH)]);
  } catch (err) {
    console.error(`[preview] README.md unreadable: ${err.message}`);
    sendJson(res, 500, {
      ok: false,
      error: `Could not read README.md: ${err.message}`,
      hint: 'Make sure README.md exists at the repository root.',
      source: { path: 'README.md' },
    });
    return;
  }

  const source = {
    path: 'README.md',
    bytes: Buffer.byteLength(text),
    mtime: stat.mtime.toISOString(),
  };
  const key = crypto.createHash('sha1').update(text).digest('hex');

  if (!fresh && readmeCache && readmeCache.key === key) {
    sendJson(res, 200, {
      ok: true,
      html: readmeCache.html,
      cached: true,
      renderedAt: readmeCache.renderedAt,
      durationMs: readmeCache.durationMs,
      context: GITHUB_CONTEXT,
      mode: 'gfm',
      source,
    });
    return;
  }

  const started = performance.now();
  try {
    const html = await renderWithGitHub(text);
    const durationMs = Math.round(performance.now() - started);
    const renderedAt = new Date().toISOString();
    readmeCache = { key, html, renderedAt, durationMs, bytes: source.bytes, mtime: source.mtime };
    console.log(`[preview] rendered README.md via GitHub (${durationMs} ms, ${html.length} chars)`);
    sendJson(res, 200, {
      ok: true,
      html,
      cached: false,
      renderedAt,
      durationMs,
      context: GITHUB_CONTEXT,
      mode: 'gfm',
      source,
    });
  } catch (err) {
    const message = err && err.message ? err.message : String(err);
    console.error(`[preview] GitHub markdown render failed: ${message}`);
    sendJson(res, 502, {
      ok: false,
      error: message,
      hint: hintFor(message),
      context: GITHUB_CONTEXT,
      mode: 'gfm',
      source,
    });
  }
}

/* ------------------------------------------------------------------ */
/* Static files                                                        */
/* ------------------------------------------------------------------ */

function safeResolvePath(urlPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    return { error: 400 };
  }
  if (decoded.includes('\0')) return { error: 400 };
  // Normalise to posix-style segments, reject traversal + dotfiles (e.g. /.git, /.github).
  const rel = path.posix.normalize(decoded).replace(/^\/+/, '');
  if (!rel || rel === '.' || rel.startsWith('..')) return { error: 400 };
  const segments = rel.split('/');
  if (segments.some((s) => s.startsWith('.'))) return { error: 404 };
  const absolute = path.resolve(ROOT, rel);
  if (absolute !== ROOT && !absolute.startsWith(ROOT + path.sep)) return { error: 403 };
  return { absolute, rel };
}

async function serveStatic(req, res, url) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method Not Allowed');
    return;
  }

  const pathname = url.pathname;

  if (pathname === '/' || pathname === '/index.html') {
    res.writeHead(302, { Location: '/preview/' });
    res.end();
    return;
  }
  if (pathname === '/preview') {
    res.writeHead(301, { Location: '/preview/' + url.search });
    res.end();
    return;
  }

  const resolved = safeResolvePath(pathname);
  if (resolved.error) {
    res.writeHead(resolved.error, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(resolved.error === 400 ? 'Bad Request' : resolved.error === 403 ? 'Forbidden' : 'Not Found');
    return;
  }

  let filePath = resolved.absolute;
  let stat;
  try {
    stat = await fsp.stat(filePath);
    if (stat.isDirectory()) {
      if (!pathname.endsWith('/')) {
        res.writeHead(301, { Location: encodeURI(pathname + '/') + url.search });
        res.end();
        return;
      }
      filePath = path.join(filePath, 'index.html');
      stat = await fsp.stat(filePath);
    }
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(`Not found: ${pathname}`);
    return;
  }
  if (!stat.isFile()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  const etag = `W/"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;
  if (req.headers['if-none-match'] === etag) {
    res.writeHead(304, { ETag: etag, 'Cache-Control': 'no-cache' });
    res.end();
    return;
  }

  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Content-Length': stat.size,
    'Cache-Control': 'no-cache',
    ETag: etag,
    'Last-Modified': stat.mtime.toUTCString(),
  });
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  const stream = fs.createReadStream(filePath);
  stream.on('error', () => {
    if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end();
  });
  stream.pipe(res);
}

/* ------------------------------------------------------------------ */
/* HTTP server                                                         */
/* ------------------------------------------------------------------ */

const server = http.createServer(async (req, res) => {
  let url;
  try {
    url = new URL(req.url, 'http://localhost');
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad Request');
    return;
  }

  try {
    if (url.pathname === '/api/readme') {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Method Not Allowed');
        return;
      }
      if (req.method === 'HEAD') {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end();
        return;
      }
      await handleReadmeApi(req, res, url);
      return;
    }
    if (url.pathname === '/api/health') {
      sendJson(res, 200, { ok: true, port: PORT, root: ROOT });
      return;
    }
    if (url.pathname.startsWith('/api/')) {
      sendJson(res, 404, { ok: false, error: `Unknown API route: ${url.pathname}` });
      return;
    }
    await serveStatic(req, res, url);
  } catch (err) {
    console.error(`[preview] unhandled error for ${req.method} ${req.url}: ${err && err.stack ? err.stack : err}`);
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    }
    if (!res.writableEnded) res.end('Internal Server Error');
  }
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`[preview] Port ${PORT} is already in use. Try: PORT=${PORT + 1} node preview/serve.mjs`);
  } else {
    console.error(`[preview] Server error: ${err.message}`);
  }
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  const host = HOST || 'localhost';
  console.log(`[preview] PorKeat profile preview  →  http://${host}:${PORT}/preview/`);
  console.log(`[preview] serving repo root ${ROOT}`);
  console.log(`[preview] README API: http://${host}:${PORT}/api/readme  (add ?fresh=1 to re-render)`);
});

function shutdown() {
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 500).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
