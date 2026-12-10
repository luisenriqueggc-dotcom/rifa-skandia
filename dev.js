import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { GET, POST } from './api/raffle.js';
import { Readable } from 'node:stream';

const aliases = { '/': '/index.html', '/registro': '/registro.html', '/pantalla': '/pantalla.html', '/control': '/control.html' };
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp' };
const publicDir = resolve('public');

createServer(async (req, res) => {
  try {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    if (pathname === '/api/raffle') {
      const method = req.method;
      if (!['GET', 'POST'].includes(method)) {
        res.writeHead(405).end();
        return;
      }
      const request = new Request(new URL(req.url, 'http://localhost'), {
        method, headers: req.headers,
        ...(method === 'POST' ? { body: Readable.toWeb(req), duplex: 'half' } : {})
      });
      const response = await (method === 'GET' ? GET : POST)(request);
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
      return;
    }
    const path = resolve(publicDir, '.' + (aliases[pathname] ?? pathname));
    const type = types[extname(path)];
    if (!path.startsWith(publicDir + sep) || !type) throw new Error('Archivo no encontrado');
    const data = await readFile(path);
    res.setHeader('Content-Type', type);
    res.end(data);
  } catch {
    res.statusCode = 404;
    res.end('No encontrado');
  }
}).listen(Number(process.env.PORT || 3000), '127.0.0.1', () => {
  console.log(`Electric Night · http://127.0.0.1:${process.env.PORT || 3000}`);
});
