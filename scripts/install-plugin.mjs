import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const pluginSrcDir = path.join(rootDir, 'plugin');
const distServerFile = path.join(rootDir, 'dist', 'server', 'index.cjs');
const distUiFile = path.join(rootDir, 'dist', 'ui', 'index.html');

const targetDir = path.join(os.homedir(), '.gemini', 'config', 'plugins', 'workplate');

function copyDirRecursive(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

if (!fs.existsSync(distServerFile)) {
  throw new Error(`Missing built server: ${distServerFile}. Run "npm run build" first.`);
}
if (!fs.existsSync(distUiFile)) {
  throw new Error(`Missing built UI: ${distUiFile}. Run "npm run build" first.`);
}

fs.mkdirSync(targetDir, { recursive: true });
copyDirRecursive(pluginSrcDir, targetDir);

const serverOutDir = path.join(targetDir, 'server');
fs.mkdirSync(serverOutDir, { recursive: true });
fs.copyFileSync(distServerFile, path.join(serverOutDir, 'index.cjs'));
fs.copyFileSync(distUiFile, path.join(serverOutDir, 'app.html'));

console.log(`WorkPlate plugin installed to: ${targetDir}`);
