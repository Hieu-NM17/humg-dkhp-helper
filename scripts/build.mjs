import { build } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.resolve(rootDir, 'dist');

async function main() {
  fs.rmSync(distDir, { recursive: true, force: true });
  fs.mkdirSync(distDir, { recursive: true });

  // 1. Build dedicated Extension Workspace tab (workspace.html + assets)
  await build({
    configFile: false,
    root: path.resolve(rootDir, 'src/workspace'),
    base: './',
    plugins: [react(), tailwindcss()],
    build: {
      outDir: distDir,
      emptyOutDir: false,
      rollupOptions: {
        input: path.resolve(rootDir, 'src/workspace/index.html'),
        output: {
          entryFileNames: 'workspace.js',
          chunkFileNames: 'workspace-[name].js',
          assetFileNames: 'workspace-[name][extname]',
        },
      },
    },
  });

  const builtWorkspace = path.join(distDir, 'index.html');
  const targetWorkspace = path.join(distDir, 'workspace.html');
  if (fs.existsSync(builtWorkspace)) {
    fs.renameSync(builtWorkspace, targetWorkspace);
  }

  // 2. Build lightweight content script for daotaodaihoc.humg.edu.vn (floating launcher + session bridge)
  await build({
    configFile: false,
    root: rootDir,
    plugins: [react(), tailwindcss()],
    define: {
      'process.env.NODE_ENV': JSON.stringify('production'),
    },
    build: {
      outDir: distDir,
      emptyOutDir: false,
      cssCodeSplit: false,
      lib: {
        entry: path.resolve(rootDir, 'src/content/main.tsx'),
        name: 'HumgDkhpLauncher',
        formats: ['iife'],
        fileName: () => 'content.js',
      },
      rollupOptions: {
        output: {
          extend: true,
        },
      },
    },
  });

  // 3. Build background service worker as ES module
  await build({
    configFile: false,
    root: rootDir,
    define: {
      'process.env.NODE_ENV': JSON.stringify('production'),
    },
    build: {
      outDir: distDir,
      emptyOutDir: false,
      lib: {
        entry: path.resolve(rootDir, 'src/background/index.ts'),
        formats: ['es'],
        fileName: () => 'background.js',
      },
    },
  });

  // 4. Copy manifest.json and icons from public/
  const publicDir = path.resolve(rootDir, 'public');
  copyRecursive(publicDir, distDir);

  console.log('\n✅ Built Chrome Extension (Dedicated Tab) successfully into:', distDir);
}

function copyRecursive(src, dest) {
  if (!fs.existsSync(src)) return;
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      fs.mkdirSync(destPath, { recursive: true });
      copyRecursive(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

main().catch((err) => {
  console.error('❌ Build failed:', err);
  process.exit(1);
});
