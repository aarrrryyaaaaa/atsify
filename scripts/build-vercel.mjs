import { execSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

const root = process.cwd();
const outDir = resolve(root, 'dist');
const landingDir = resolve(root, 'apps/landing');
const appDir = resolve(root, 'apps/app');

function ensureDeps(dir) {
  const localVite = resolve(dir, 'node_modules/.bin/vite');
  const rootVite = resolve(root, 'node_modules/.bin/vite');
  if (!existsSync(localVite) && !existsSync(rootVite)) {
    console.log(`[Atsify Vercel Build] Installing dependencies in ${dir}...`);
    execSync('npm install --no-audit --no-fund', { stdio: 'inherit', cwd: dir });
  }
}

console.log('[Atsify Vercel Build] Cleaning unified dist/...');
rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

ensureDeps(landingDir);
console.log('[Atsify Vercel Build] Building landing page (/)...');
execSync('npm run build', { stdio: 'inherit', cwd: landingDir });

ensureDeps(appDir);
console.log('[Atsify Vercel Build] Building Atsify Web App (/app/)...');
execSync('npm run build', {
  stdio: 'inherit',
  cwd: appDir,
  env: { ...process.env, ATSIFY_BASE: '/app/' },
});

cpSync(resolve(landingDir, 'dist'), outDir, { recursive: true });
mkdirSync(resolve(outDir, 'app'), { recursive: true });
cpSync(resolve(appDir, 'dist'), resolve(outDir, 'app'), { recursive: true });

console.log('[Atsify Vercel Build] Unified dist/ ready (/ and /app/).');
