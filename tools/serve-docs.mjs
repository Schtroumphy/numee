import process from 'node:process';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { ROOT, loadEnv } from './lib/env.mjs';

const DOCS_ROOT = resolve(ROOT, 'docs');
const PORT = Number(loadEnv().DOCS_PORT) || 4000;
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.md': 'text/markdown; charset=utf-8',
};

function send(res, status, body, type = 'text/plain; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type });
  res.end(body);
}

const server = createServer(async (req, res) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
  } catch {
    return send(res, 400, 'Requête invalide.');
  }
  // new URL() normalise « /../ » : on inspecte donc aussi les segments bruts.
  const rawSegments = (req.url ?? '').split('?')[0].split('/');
  if (rawSegments.includes('..') || pathname.includes('\0')) {
    return send(res, 403, 'Accès refusé.');
  }
  let file = resolve(join(DOCS_ROOT, pathname));
  if (file !== DOCS_ROOT && !file.startsWith(DOCS_ROOT + sep)) {
    return send(res, 403, 'Accès refusé.');
  }
  try {
    if ((await stat(file)).isDirectory()) {
      if (!pathname.endsWith('/')) {
        // Dossier sans « / » final : redirection pour que les liens relatifs résolvent bien.
        res.writeHead(301, { Location: `${pathname}/` });
        return res.end();
      }
      file = join(file, 'index.html');
    }
    if (file === join(DOCS_ROOT, 'index.html') && !(await stat(file).catch(() => null))) {
      // Pas de page d'accueil dans docs/ : on renvoie vers l'index des incréments.
      res.writeHead(302, { Location: '/increments/index.html' });
      return res.end();
    }
    const data = await readFile(file);
    send(res, 200, data, MIME[extname(file)] ?? 'application/octet-stream');
  } catch {
    send(res, 404, 'Introuvable.');
  }
});

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`Le port ${PORT} est déjà utilisé. Libérez-le ou définissez DOCS_PORT.`);
  } else {
    console.error(`Impossible de démarrer le serveur : ${error.message}`);
  }
  process.exit(1);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Documentation servie sur http://localhost:${PORT}/ (Ctrl+C pour arrêter)`);
});
