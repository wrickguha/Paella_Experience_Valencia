import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const srcDir = path.resolve(__dirname, '../../backend/public/frontend');
const distDir = path.resolve(__dirname, '../dist');

if (fs.existsSync(srcDir)) {
  if (!fs.existsSync(distDir)) {
    fs.mkdirSync(distDir, { recursive: true });
  }

  // Recursively copy all files from backend/public/frontend to frontend/dist
  fs.cpSync(srcDir, distDir, { recursive: true, force: true });
  console.log(`Synchronized build output to ${distDir}`);
} else {
  console.warn(`Source build directory does not exist: ${srcDir}`);
}
