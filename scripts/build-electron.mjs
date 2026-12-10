import esbuild from 'esbuild';
import path from 'node:path';
import fs from 'node:fs';

const root = process.cwd();

async function buildElectron() {
  const outDir = path.join(root, 'dist-electron');
  fs.mkdirSync(path.join(outDir, 'main'), { recursive: true });
  fs.mkdirSync(path.join(outDir, 'preload'), { recursive: true });

  await esbuild.build({
    entryPoints: [path.join(root, 'src/main/index.ts')],
    bundle: true,
    platform: 'node',
    target: 'node22',
    format: 'cjs',
    outfile: path.join(outDir, 'main/index.js'),
    external: ['electron', 'better-sqlite3', 'pdfkit', 'exceljs'],
    sourcemap: false,
    alias: {
      '@shared': path.join(root, 'src/shared'),
      '@main': path.join(root, 'src/main'),
    },
  });

  await esbuild.build({
    entryPoints: [path.join(root, 'src/preload/index.ts')],
    bundle: true,
    platform: 'node',
    target: 'node22',
    format: 'cjs',
    outfile: path.join(outDir, 'preload/index.js'),
    external: ['electron'],
    sourcemap: false,
    alias: {
      '@shared': path.join(root, 'src/shared'),
    },
  });

  console.log('Electron main and preload built successfully.');
}

buildElectron().catch((err) => {
  console.error(err);
  process.exit(1);
});
