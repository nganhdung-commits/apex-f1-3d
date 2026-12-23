import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const assetsDir = path.join(rootDir, 'assets');

if (fs.existsSync(assetsDir)) {
  for (const name of fs.readdirSync(assetsDir)) {
    if (/^(index|three|peerjs|onlineLobby|replayManager)-.+\.(js|css)$/.test(name)) {
      fs.rmSync(path.join(assetsDir, name), { force: true });
    }
  }
}

for (const name of fs.readdirSync(rootDir)) {
  if (/^workbox-.+\.js$/.test(name)) {
    fs.rmSync(path.join(rootDir, name), { force: true });
  }
}
