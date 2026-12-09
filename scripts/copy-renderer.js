// Копирует renderer (index.html, preload.js, renderer.js) в dist/renderer
// после компиляции TS. tsc не копирует не-TS файлы.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const src = path.join(root, 'src', 'renderer');
const dest = path.join(root, 'dist', 'renderer');

fs.mkdirSync(dest, { recursive: true });
for (const file of fs.readdirSync(src)) {
  fs.copyFileSync(path.join(src, file), path.join(dest, file));
  console.log(`copied renderer/${file} → dist/renderer/${file}`);
}