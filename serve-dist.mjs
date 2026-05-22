import express from 'express';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';

const app = express();
const server = createServer(app);
const port = 3001;
const root = path.dirname(fileURLToPath(import.meta.url));
const distPath = path.join(root, 'dist');
const indexPath = path.join(distPath, 'index.html');

if (!fs.existsSync(indexPath)) {
  console.log('No se encontro dist/index.html. Generando version jugable...');
  const result = spawnSync('npm', ['run', 'build'], {
    cwd: root,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });

  if (result.status !== 0 || !fs.existsSync(indexPath)) {
    console.error('No se pudo generar la version jugable. Usa npm run dev para abrir el modo desarrollo.');
    process.exit(result.status || 1);
  }
}

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

app.use(express.static(distPath));
app.get('*', (_req, res) => {
  res.sendFile(indexPath);
});

server.listen(port, '0.0.0.0', () => {
  console.log(`AutoBattler IA listo en http://localhost:${port}/`);
});
